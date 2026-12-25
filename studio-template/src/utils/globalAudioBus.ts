export interface GlobalAudioTrack {
  id: string;
  name: string;
  category?: string;
  audioPath?: string;
  gameId?: string;
  duration?: number;
}

export interface GlobalAudioState {
  track: GlobalAudioTrack | null;
  playing: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
}

type GlobalAudioListener = (state: GlobalAudioState) => void;

const listeners = new Set<GlobalAudioListener>();
let audioElement: HTMLAudioElement | null = null;
let loadedSrc: string | undefined;

let state: GlobalAudioState = {
  track: null,
  playing: false,
  currentTime: 0,
  duration: 0,
  volume: 1,
  muted: false,
};

function snapshot(): GlobalAudioState {
  return {
    ...state,
    track: state.track ? { ...state.track } : null,
  };
}

function notify(): void {
  const current = snapshot();
  listeners.forEach((listener) => {
    try {
      listener(current);
    } catch {
      // A broken listener should not break playback for everyone else.
    }
  });
}

function update(patch: Partial<GlobalAudioState>): void {
  state = { ...state, ...patch };
  notify();
}

function ensureAudio(): HTMLAudioElement | null {
  if (audioElement) return audioElement;
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  try {
    const element = new Audio();
    element.preload = 'metadata';
    element.volume = state.volume;
    element.muted = state.muted;
    element.addEventListener('timeupdate', () => {
      if (audioElement !== element) return;
      update({ currentTime: Number.isFinite(element.currentTime) ? element.currentTime : 0 });
    });
    element.addEventListener('loadedmetadata', () => {
      if (audioElement !== element) return;
      const duration = Number.isFinite(element.duration) ? element.duration : 0;
      state = {
        ...state,
        duration,
        track: state.track ? { ...state.track, duration: state.track.duration ?? duration } : state.track,
      };
      notify();
    });
    element.addEventListener('ended', () => {
      if (audioElement !== element) return;
      update({
        playing: false,
        currentTime: Number.isFinite(element.duration) ? element.duration : state.currentTime,
      });
    });
    element.addEventListener('play', () => {
      if (audioElement !== element) return;
      if (!state.playing) update({ playing: true });
    });
    element.addEventListener('pause', () => {
      if (audioElement !== element) return;
      if (state.playing) update({ playing: false });
    });
    element.addEventListener('error', () => {
      if (audioElement !== element) return;
      if (state.playing) update({ playing: false });
    });
    audioElement = element;
    return element;
  } catch {
    return null;
  }
}

function callPlay(element: HTMLAudioElement): void {
  try {
    const result = element.play() as unknown;
    if (result && typeof (result as Promise<void>).catch === 'function') {
      void (result as Promise<void>).catch(() => {
        if (state.playing) update({ playing: false });
      });
    }
  } catch {
    if (state.playing) update({ playing: false });
  }
}

function callPause(element: HTMLAudioElement): void {
  try {
    element.pause();
  } catch {
    // Ignore headless or already-closed media elements.
  }
}

export function playGlobalAudio(
  track: GlobalAudioTrack,
  opts?: { muted?: boolean; startTime?: number }
): void {
  const element = ensureAudio();
  const previousTrackId = state.track?.id;
  const nextTrack: GlobalAudioTrack = { ...track };
  const duration = typeof nextTrack.duration === 'number' && Number.isFinite(nextTrack.duration) ? nextTrack.duration : 0;
  const muted = opts?.muted ?? state.muted;
  const startTime =
    typeof opts?.startTime === 'number' && Number.isFinite(opts.startTime) ? Math.max(0, opts.startTime) : 0;

  state = {
    ...state,
    track: nextTrack,
    playing: true,
    currentTime: startTime,
    duration: duration || (previousTrackId === nextTrack.id ? state.duration : 0),
    muted,
  };

  if (element) {
    try {
      element.muted = muted;
      element.volume = state.volume;
      if (nextTrack.audioPath && loadedSrc !== nextTrack.audioPath) {
        element.src = nextTrack.audioPath;
        loadedSrc = nextTrack.audioPath;
      }
      if (startTime > 0) {
        try {
          element.currentTime = startTime;
        } catch {
          // Seeking before metadata loads can throw in some browsers.
        }
      } else if (loadedSrc === nextTrack.audioPath && previousTrackId !== nextTrack.id) {
        try {
          element.currentTime = 0;
        } catch {
          // Ignore seek failures in headless players.
        }
      }
    } catch {
      // Keep the shared state usable even when the media element misbehaves.
    }
    notify();
    callPlay(element);
    return;
  }

  notify();
}

export function toggleGlobalAudio(): void {
  if (!state.track) return;
  if (state.playing) {
    pauseGlobalAudio();
    return;
  }
  const element = ensureAudio();
  const track = state.track;
  if (element) {
    try {
      if (track.audioPath && loadedSrc !== track.audioPath) {
        element.src = track.audioPath;
        loadedSrc = track.audioPath;
      }
      element.muted = state.muted;
      element.volume = state.volume;
    } catch {
      // Fall through and still flip the shared playback flag below.
    }
  }
  update({ playing: true });
  if (element) callPlay(element);
}

export function pauseGlobalAudio(): void {
  const element = ensureAudio();
  if (element) callPause(element);
  if (state.playing || audioElement) update({ playing: false });
}

export function stopGlobalAudio(): void {
  const element = ensureAudio();
  if (element) {
    callPause(element);
    try {
      element.removeAttribute('src');
    } catch {
      // Ignore players that do not allow clearing the source.
    }
  }
  loadedSrc = undefined;
  state = { ...state, track: null, playing: false, currentTime: 0, duration: 0 };
  notify();
}

export function seekGlobalAudio(sec: number): void {
  if (!Number.isFinite(sec)) return;
  const next = state.duration > 0 ? Math.min(state.duration, Math.max(0, sec)) : Math.max(0, sec);
  const element = ensureAudio();
  if (element) {
    try {
      element.currentTime = next;
    } catch {
      // Ignore seek failures in headless players.
    }
  }
  update({ currentTime: next });
}

export function setGlobalAudioVolume(v: number): void {
  if (!Number.isFinite(v)) return;
  const next = Math.min(1, Math.max(0, v));
  const element = ensureAudio();
  if (element) {
    try {
      element.volume = next;
    } catch {
      // Ignore volume failures in headless players.
    }
  }
  update({ volume: next });
}

export function setGlobalAudioMuted(m: boolean): void {
  const element = ensureAudio();
  if (element) {
    try {
      element.muted = m;
    } catch {
      // Ignore mute failures in headless players.
    }
  }
  update({ muted: m });
}

export function getGlobalAudioState(): GlobalAudioState {
  return snapshot();
}

export function subscribeGlobalAudio(fn: (s: GlobalAudioState) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
