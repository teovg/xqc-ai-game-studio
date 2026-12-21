export interface WaveformResult {
  peaks: number[];
  durationSec: number;
}

const waveformCache = new Map<string, WaveformResult>();
const inFlight = new Map<string, Promise<WaveformResult>>();

type AudioContextCtor = new () => AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Mulberry32: small, fast, deterministic PRNG returning values in [0, 1). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeBarCount(barCount: number): number {
  return Number.isFinite(barCount) && barCount > 0 ? Math.floor(barCount) : 48;
}

export function generateDeterministicWaveform(seed: string, barCount = 48): number[] {
  const count = normalizeBarCount(barCount);
  const rand = mulberry32(fnv1a(seed));

  const attackEnd = 0.04 + rand() * 0.14; // fraction of the clip spent ramping in
  const decayStart = 0.6 + rand() * 0.3; // fraction where the tail begins
  const baseLevel = 0.45 + rand() * 0.3;
  const wobbleFreq = 1.5 + rand() * 4;
  const wobblePhase = rand() * Math.PI * 2;
  const transientChance = 0.08 + rand() * 0.12;

  const peaks: number[] = [];
  let smoothed = baseLevel;
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    let envelope = 1;
    if (t < attackEnd) envelope = 0.3 + 0.7 * (t / attackEnd);
    else if (t > decayStart) envelope = 1 - 0.75 * ((t - decayStart) / (1 - decayStart));

    const wobble = 0.18 * Math.sin(t * Math.PI * 2 * wobbleFreq + wobblePhase);
    const noise = (rand() - 0.5) * 0.35;
    const transient = rand() < transientChance ? 0.25 + rand() * 0.3 : 0;

    const target = (baseLevel + wobble + noise) * envelope + transient;
    smoothed = smoothed * 0.35 + target * 0.65;
    peaks.push(Number(clamp(smoothed, 0.12, 1).toFixed(3)));
  }
  return peaks;
}

function downsamplePeaks(buffer: AudioBuffer, barCount: number): number[] {
  const channelCount = buffer.numberOfChannels;
  const length = buffer.length;
  if (channelCount === 0 || length === 0) return [];

  const channels: Float32Array[] = [];
  for (let c = 0; c < channelCount; c += 1) channels.push(buffer.getChannelData(c));

  const blockSize = Math.max(1, Math.floor(length / barCount));
  const raw: number[] = [];
  for (let bar = 0; bar < barCount; bar += 1) {
    const start = bar * blockSize;
    const end = bar === barCount - 1 ? length : Math.min(length, start + blockSize);
    let peak = 0;
    for (let i = start; i < end; i += 1) {
      let mixed = 0;
      for (let c = 0; c < channelCount; c += 1) mixed += channels[c][i];
      const amp = Math.abs(mixed / channelCount);
      if (amp > peak) peak = amp;
    }
    raw.push(peak);
  }

  const max = raw.reduce((m, v) => (v > m ? v : m), 0);
  if (max <= 0) return raw.map(() => 0.08);
  return raw.map((v) => Number(clamp(v / max, 0.08, 1).toFixed(3)));
}

async function closeContextSafely(ctx: AudioContext | null): Promise<void> {
  if (!ctx || ctx.state === 'closed') return;
  try {
    await ctx.close();
  } catch {
    // Ignore: some browsers throw if the context is already closing.
  }
}

async function decodeUncached(url: string, barCount: number): Promise<WaveformResult> {
  const fallback = (): WaveformResult => ({
    peaks: generateDeterministicWaveform(url, barCount),
    durationSec: 0,
  });

  const Ctor = getAudioContextCtor();
  if (!Ctor || typeof fetch !== 'function') return fallback();

  let ctx: AudioContext | null = null;
  try {
    const response = await fetch(url);
    if (!response.ok) return fallback();
    const arrayBuffer = await response.arrayBuffer();
    ctx = new Ctor();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const peaks = downsamplePeaks(audioBuffer, barCount);
    if (peaks.length === 0) return fallback();
    return { peaks, durationSec: audioBuffer.duration };
  } catch {
    return fallback();
  } finally {
    await closeContextSafely(ctx);
  }
}

export async function decodeWaveformPeaks(url: string, barCount = 48): Promise<WaveformResult> {
  const count = normalizeBarCount(barCount);
  const cacheKey = `${count}::${url}`;

  const cached = waveformCache.get(cacheKey);
  if (cached) return cached;

  const pending = inFlight.get(cacheKey);
  if (pending) return pending;

  const promise = decodeUncached(url, count)
    .then((result) => {
      // Only cache real decodes so a transient fetch failure can be retried later.
      if (result.durationSec > 0) waveformCache.set(cacheKey, result);
      return result;
    })
    .finally(() => {
      inFlight.delete(cacheKey);
    });
  inFlight.set(cacheKey, promise);
  return promise;
}
