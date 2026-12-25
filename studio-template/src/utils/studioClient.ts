export type StudioLiveStatus = 'live' | 'reconnecting' | 'demo';

export interface StudioClientState {
  status: StudioLiveStatus;
  assistantName: string;
  updateAvailable: boolean;
  latestReleaseId: string | null;
  crashSummary: string | null;
}

export interface StudioClientHandlers {
  onStateChange: (s: StudioClientState) => void;
  onQueueAck?: (payload: unknown) => void;
  onPatch?: (payload: unknown) => void;
}

export interface StudioClient {
  start: () => void;
  stop: () => void;
  sendQueue: (payload: unknown) => Promise<boolean>;
}

const INITIAL_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 15000;
const HEALTH_TIMEOUT_MS = 1500;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readString(record: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value;
  }
  return null;
}

function parseEventData(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

export function createStudioClient(handlers: StudioClientHandlers): StudioClient {
  let clientState: StudioClientState = {
    status: 'demo',
    assistantName: 'AI',
    updateAvailable: false,
    latestReleaseId: null,
    crashSummary: null,
  };
  let started = false;
  let stopped = false;
  let source: EventSource | null = null;
  let reconnectTimer: number | null = null;
  let backoffMs = INITIAL_BACKOFF_MS;
  let healthController: AbortController | null = null;
  let pageHideAttached = false;

  const emit = () => {
    handlers.onStateChange({ ...clientState });
  };

  const setState = (patch: Partial<StudioClientState>) => {
    clientState = { ...clientState, ...patch };
    emit();
  };

  const clearReconnectTimer = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const closeSource = () => {
    if (!source) return;
    try {
      source.close();
    } catch {
      // Closing an already-closed stream should never break cleanup.
    }
    source = null;
  };

  const handlePageHide = () => {
    stop();
  };

  function stop(): void {
    stopped = true;
    started = false;
    clearReconnectTimer();
    closeSource();
    if (healthController) {
      try {
        healthController.abort();
      } catch {
        // Ignore an abort that arrives after the probe already finished.
      }
      healthController = null;
    }
    if (pageHideAttached && typeof window !== 'undefined') {
      window.removeEventListener('pagehide', handlePageHide);
      pageHideAttached = false;
    }
  }

  const scheduleReconnect = () => {
    if (stopped || !started || reconnectTimer !== null) return;
    const delay = backoffMs;
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      if (!stopped && started) openStream();
    }, delay);
    backoffMs = Math.min(MAX_BACKOFF_MS, backoffMs * 2);
  };

  const handleStreamDrop = () => {
    closeSource();
    if (stopped || !started) return;
    if (clientState.status !== 'reconnecting') {
      setState({ status: 'reconnecting' });
    }
    scheduleReconnect();
  };

  const openStream = () => {
    if (stopped || !started || typeof EventSource === 'undefined') return;
    closeSource();
    let stream: EventSource;
    try {
      stream = new EventSource('/api/events');
    } catch {
      if (clientState.status !== 'reconnecting') setState({ status: 'reconnecting' });
      scheduleReconnect();
      return;
    }
    source = stream;

    stream.onopen = () => {
      if (source !== stream || stopped) return;
      backoffMs = INITIAL_BACKOFF_MS;
      if (clientState.status !== 'live') setState({ status: 'live' });
    };
    stream.onerror = () => {
      if (source !== stream) return;
      handleStreamDrop();
    };

    stream.addEventListener('hello', (event) => {
      if (source !== stream || stopped) return;
      const data = parseEventData((event as MessageEvent<string>).data ?? '');
      backoffMs = INITIAL_BACKOFF_MS;
      const patch: Partial<StudioClientState> = { status: 'live' };
      if (isRecord(data)) {
        const assistantName = readString(data, 'assistantName', 'assistant_name', 'name');
        if (assistantName) patch.assistantName = assistantName;
        const releaseId = readString(data, 'releaseId', 'latestReleaseId', 'latest_release_id', 'id');
        if (releaseId) patch.latestReleaseId = releaseId;
      }
      setState(patch);
    });

    stream.addEventListener('release-update', (event) => {
      if (source !== stream || stopped) return;
      const data = parseEventData((event as MessageEvent<string>).data ?? '');
      const patch: Partial<StudioClientState> = { updateAvailable: true };
      if (isRecord(data)) {
        const releaseId = readString(data, 'releaseId', 'latestReleaseId', 'latest_release_id', 'id');
        if (releaseId) patch.latestReleaseId = releaseId;
      }
      setState(patch);
    });

    stream.addEventListener('crash', (event) => {
      if (source !== stream || stopped) return;
      const data = parseEventData((event as MessageEvent<string>).data ?? '');
      let crashSummary = 'The studio ran into a problem.';
      if (typeof data === 'string' && data.trim()) {
        crashSummary = data;
      } else if (isRecord(data)) {
        crashSummary =
          readString(data, 'message', 'summary', 'error', 'detail') ?? crashSummary;
      }
      setState({ crashSummary });
    });

    stream.addEventListener('queue-ack', (event) => {
      if (source !== stream || stopped) return;
      handlers.onQueueAck?.(parseEventData((event as MessageEvent<string>).data ?? ''));
    });

    stream.addEventListener('patch', (event) => {
      if (source !== stream || stopped) return;
      handlers.onPatch?.(parseEventData((event as MessageEvent<string>).data ?? ''));
    });
  };

  const start = (): void => {
    if (started) return;
    started = true;
    stopped = false;
    backoffMs = INITIAL_BACKOFF_MS;

    if (typeof window !== 'undefined' && !pageHideAttached) {
      window.addEventListener('pagehide', handlePageHide);
      pageHideAttached = true;
    }

    void (async () => {
      if (typeof fetch !== 'function') {
        if (!stopped) setState({ status: 'demo' });
        return;
      }
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      healthController = controller;
      const timer =
        controller && typeof window !== 'undefined'
          ? window.setTimeout(() => {
              try {
                controller.abort();
              } catch {
                // Ignore a late abort after the probe has already settled.
              }
            }, HEALTH_TIMEOUT_MS)
          : null;
      try {
        const response = await fetch('/api/health', {
          signal: controller?.signal,
          headers: { Accept: 'application/json' },
        });
        if (timer !== null) window.clearTimeout(timer);
        if (healthController === controller) healthController = null;
        if (stopped || !started) return;
        if (!response.ok) {
          setState({ status: 'demo' });
          return;
        }
        openStream();
      } catch {
        if (timer !== null && typeof window !== 'undefined') window.clearTimeout(timer);
        if (healthController === controller) healthController = null;
        if (stopped || !started) return;
        setState({ status: 'demo' });
      }
    })();
  };

  const sendQueue = async (payload: unknown): Promise<boolean> => {
    if (stopped || !started || !source || clientState.status !== 'live') return false;
    if (typeof fetch !== 'function') return false;
    try {
      const response = await fetch('/api/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload ?? null),
      });
      return response.ok;
    } catch {
      return false;
    }
  };

  return { start, stop, sendQueue };
}
