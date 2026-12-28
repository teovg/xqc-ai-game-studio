import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Search,
  Check,
  CheckCircle2,
  Music,
  Mic,
  Waves,
  Star,
  Plus,
  X,
  Sparkles,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  MapPin,
  Layers,
  Repeat,
  Zap,
  ArrowLeftRight,
  Upload,
  Copy,
  RotateCcw,
  MessageSquarePlus,
  Sliders,
  Trash2,
  MousePointer2,
} from 'lucide-react';
import type {
  GameId,
  GameProjectMeta,
  ReviewQueueAction,
  SoundAssetItem,
} from '../types/studio';
import type { NormalizedStudioDataset } from '../utils/studioAdapters';
import { FloatingPromptBox, type AttachedMedia } from '../components/FloatingPromptBox';
import { ResizeHandle } from '../components/ResizeHandle';
import { GameStateAudioMixer } from '../components/GameStateAudioMixer';
import { LoudnessBudgetMatrix } from '../components/LoudnessBudgetMatrix';
import {
  playGlobalAudio,
  pauseGlobalAudio,
  stopGlobalAudio,
  subscribeGlobalAudio,
} from '../utils/globalAudioBus';
import {
  decodeWaveformPeaks,
  generateDeterministicWaveform,
} from '../utils/audioWaveform';
import { useReviewTriage } from '../hooks/useReviewTriage';
import {
  StudioContextMenu,
  useContextMenu,
  type ContextMenuItem,
} from '../components/StudioContextMenu';

type SoundCatFilter = 'All' | 'Shortlist' | SoundAssetItem['category'];

interface AbRegion {
  startFrac: number;
  endFrac: number;
}

interface DecodedWaveformEntry {
  peaks: number[];
  durationSec: number;
  decoded: boolean;
}

interface UploadedSoundMeta {
  fileName: string;
  objectUrl: string;
}

interface WaveformDragState {
  soundId: string;
  startX: number;
  startFrac: number;
  moved: boolean;
}

type PitchControlAudio = HTMLAudioElement & {
  preservesPitch?: boolean;
  mozPreservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
};

interface SoundsLabTabProps {
  dataset: NormalizedStudioDataset;
  activeGame: GameId;
  activeProject: GameProjectMeta;
  highlightSoundId?: string | null;
  masterMuted: boolean;
  onToggleMasterMute: () => void;
  darkMode: boolean;
  onAddToReviewQueue: (entry: {
    targetId?: string;
    targetName: string;
    tab: 'sounds';
    note: string;
    attachments: AttachedMedia[];
    action: ReviewQueueAction;
  }) => void;
  onTriggerUndoToast?: (message: string, undo: () => void) => void;
}

const WAVEFORM_BARS = 48;
const LAST_LANTERN_MUSIC_BED = '/assets/last-lantern/audio/music-emberfall.mp3';
const PITCH_PRESETS = [-6, -3, 0, 3, 6] as const;
const ACCEPTED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a'];

/** Dedicated Space Hoops fallback tracks so Last Lantern audio NEVER leaks into Space Hoops. */
const FALLBACK_SPACE_HOOPS_SOUNDS: SoundAssetItem[] = [
  {
    id: 'sh-snd-tipoff-beat',
    gameId: 'space-hoops',
    name: 'Cargo Bay Tip-Off Beat',
    purpose: 'Upbeat synth-bass half-court groove for 1v1 drives and dribbles',
    category: 'Music',
    audioPath: '',
    lufs: 'Music bed',
    version: 'v2',
    freshness: 'up_to_date',
    whereUsed: 'Cargo Bay Court · 1v1 Loop',
  },
  {
    id: 'sh-snd-dunk-slam',
    gameId: 'space-hoops',
    name: 'Power Dunk Rim Slam',
    purpose: 'Heavy steel rim thud + plasma ring burst on Spacebar slam dunks',
    category: 'Combat SFX',
    audioPath: '',
    lufs: 'Balanced volume',
    version: 'v2',
    freshness: 'up_to_date',
    whereUsed: 'Power Dunk · Rim Hit-Juice',
  },
  {
    id: 'sh-snd-green-swish',
    gameId: 'space-hoops',
    name: 'Green-Zone Net Swish',
    purpose: 'Crisp chain-net snap and ignition chime on perfect green shot release',
    category: 'Combat SFX',
    audioPath: '',
    lufs: 'Balanced volume',
    version: 'v1',
    freshness: 'up_to_date',
    whereUsed: 'Jump Shot · Perfect Release',
  },
  {
    id: 'sh-snd-shot-buzzer',
    gameId: 'space-hoops',
    name: 'Shot-Clock Overtime Buzzer',
    purpose: 'Punchy arena horn when the 3-second shot clock expires',
    category: 'Combat SFX',
    audioPath: '',
    lufs: 'Balanced volume',
    version: 'v1',
    freshness: 'outdated',
    whereUsed: 'Overtime · Buzzer Beater',
  },
  {
    id: 'sh-snd-cargo-hum',
    gameId: 'space-hoops',
    name: 'Zero-G Cargo Bay Hum',
    purpose: 'Subtle orbital hull resonance and distant court air-vent ambience',
    category: 'Ambience',
    audioPath: '',
    lufs: 'Background bed',
    version: 'v1',
    freshness: 'up_to_date',
    whereUsed: 'Cargo Bay Arena · Background Bed',
  },
];

function clampNumber(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function semitonesToRate(semitones: number): number {
  return Number(Math.pow(2, semitones / 12).toFixed(2));
}

function formatSemitones(semitones: number): string {
  if (semitones === 0) return '0 st';
  return `${semitones > 0 ? '+' : ''}${semitones} st`;
}

function formatTimeSec(sec: number): string {
  return `${Math.max(0, sec).toFixed(1)}s`;
}

function applyAudioPitchRate(audio: HTMLAudioElement, rate: number): void {
  const media = audio as PitchControlAudio;
  media.preservesPitch = false;
  media.mozPreservesPitch = false;
  media.webkitPreservesPitch = false;
  audio.playbackRate = clampNumber(rate, 0.5, 2.0);
}

function getFallbackDurationSec(snd: SoundAssetItem): number {
  const lower = `${snd.name} ${snd.purpose} ${snd.category}`.toLowerCase();
  if (snd.category === 'Music' || lower.includes('beat') || lower.includes('theme')) return 2.1;
  if (snd.category === 'Ambience' || lower.includes('hum') || lower.includes('loop')) return 2.0;
  if (snd.category === 'Voice Cast') return 1.4;
  return 1.1;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return target.closest('[contenteditable="true"], [contenteditable=""]') !== null;
}

function hasBlockingOverlay(): boolean {
  return document.querySelector('[role="dialog"][aria-modal="true"], [role="menu"]') !== null;
}

function isAcceptedAudioFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  if (ACCEPTED_AUDIO_EXTENSIONS.some((ext) => lower.endsWith(ext))) return true;
  return file.type.startsWith('audio/');
}

function stripFileExtension(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || fileName;
}

/** Translate technical loudness strings into plain creator-friendly badges. */
function getPlainMixBadge(snd: SoundAssetItem): string {
  const raw = (snd.lufs || '').toLowerCase();
  if (
    snd.category === 'Ambience' ||
    raw.includes('ambience') ||
    raw.includes('bed') ||
    raw.includes('-16') ||
    raw.includes('-18')
  ) {
    return 'Background bed';
  }
  if (snd.category === 'Music') {
    return 'Music bed';
  }
  if (snd.category === 'Voice Cast') {
    return 'Voice clear';
  }
  return 'Balanced volume';
}

function parseVersionNumber(ver: string): number {
  const match = ver.match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 1;
}

function getInitialTakes(ver: string): string[] {
  const num = Math.max(1, parseVersionNumber(ver));
  const takes: string[] = [];
  for (let i = 1; i <= num; i++) {
    takes.push(`v${i}`);
  }
  return takes;
}

/** Synthesize crisp Web Audio game SFX / music preview so audio ALWAYS plays cleanly with zero errors. */
function synthesizeGamePreview(
  ctx: AudioContext,
  snd: SoundAssetItem,
  gainValue: number,
  takeVariantOffset: number,
  pitchRate = 1
): { durationMs: number; stop: () => void } {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.max(0.001, gainValue * 0.55), now);
  master.connect(ctx.destination);

  const activeNodes: AudioNode[] = [master];
  const stopCallbacks: (() => void)[] = [];
  const safeRate = clampNumber(pitchRate, 0.5, 2.0);
  const pitchShift = (1 + (takeVariantOffset % 3) * 0.06) * safeRate;
  const timeScale = 1 / safeRate;
  const lower = `${snd.name} ${snd.purpose} ${snd.category}`.toLowerCase();

  let baseDurationMs = 1100;

  if (lower.includes('buzzer') || lower.includes('horn')) {
    baseDurationMs = 1050;
    [196 * pitchShift, 246.94 * pitchShift].forEach((freq) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(980 * safeRate, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.32, now + 0.04 * timeScale);
      g.gain.setValueAtTime(0.28, now + 0.72 * timeScale);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.98 * timeScale);
      osc.connect(filter);
      filter.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 1.0 * timeScale);
      stopCallbacks.push(() => {
        try {
          osc.stop();
        } catch {
          // already stopped
        }
      });
    });
  } else if (
    lower.includes('dunk') ||
    lower.includes('slam') ||
    lower.includes('cannon') ||
    lower.includes('thud')
  ) {
    baseDurationMs = 950;
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(165 * pitchShift, now);
    sub.frequency.exponentialRampToValueAtTime(Math.max(24, 42 * safeRate), now + 0.28 * timeScale);
    subGain.gain.setValueAtTime(0.75, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48 * timeScale);
    sub.connect(subGain);
    subGain.connect(master);
    sub.start(now);
    sub.stop(now + 0.52 * timeScale);

    const ring = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(420 * pitchShift, now);
    ring.frequency.exponentialRampToValueAtTime(310 * pitchShift, now + 0.65 * timeScale);
    ringGain.gain.setValueAtTime(0.26, now);
    ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.75 * timeScale);
    ring.connect(ringGain);
    ringGain.connect(master);
    ring.start(now);
    ring.stop(now + 0.8 * timeScale);

    stopCallbacks.push(() => {
      try {
        sub.stop();
        ring.stop();
      } catch {
        // already stopped
      }
    });
  } else if (lower.includes('swish') || lower.includes('ice') || lower.includes('net')) {
    baseDurationMs = 950;
    const bufLen = Math.max(256, Math.floor(ctx.sampleRate * 0.45 * timeScale));
    const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800 * pitchShift, now);
    bp.frequency.exponentialRampToValueAtTime(900 * safeRate, now + 0.4 * timeScale);
    bp.Q.value = 1.8;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.42, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42 * timeScale);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(master);
    noise.start(now);

    [587.33 * pitchShift, 880 * pitchShift].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const startOffset = (0.1 + idx * 0.08) * timeScale;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      g.gain.setValueAtTime(0.001, now + startOffset);
      g.gain.linearRampToValueAtTime(0.24, now + startOffset + 0.03 * timeScale);
      g.gain.exponentialRampToValueAtTime(0.001, now + (0.72 + idx * 0.08) * timeScale);
      osc.connect(g);
      g.connect(master);
      osc.start(now + startOffset);
      osc.stop(now + (0.8 + idx * 0.08) * timeScale);
      stopCallbacks.push(() => {
        try {
          osc.stop();
        } catch {
          // ignore
        }
      });
    });

    stopCallbacks.push(() => {
      try {
        noise.stop();
      } catch {
        // ignore
      }
    });
  } else if (snd.category === 'Music' || lower.includes('beat') || lower.includes('theme')) {
    baseDurationMs = 2100;
    const notes = [146.83, 174.61, 220, 196, 146.83, 220, 261.63, 220];
    notes.forEach((n, idx) => {
      const t = now + idx * 0.24 * timeScale;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(n * pitchShift, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1200 * safeRate, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.32, t + 0.02 * timeScale);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22 * timeScale);
      osc.connect(filter);
      filter.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.24 * timeScale);
      stopCallbacks.push(() => {
        try {
          osc.stop();
        } catch {
          // ignore
        }
      });
    });
  } else if (snd.category === 'Ambience' || lower.includes('hum') || lower.includes('loop')) {
    baseDurationMs = 2000;
    [110 * pitchShift, 164.81 * pitchShift].forEach((freq) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420 * safeRate, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.35 * timeScale);
      g.gain.setValueAtTime(0.22, now + 1.45 * timeScale);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.95 * timeScale);
      osc.connect(filter);
      filter.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 2.0 * timeScale);
      stopCallbacks.push(() => {
        try {
          osc.stop();
        } catch {
          // ignore
        }
      });
    });
  } else {
    baseDurationMs = 900;
    [440 * pitchShift, 554.37 * pitchShift, 659.25 * pitchShift].forEach((freq, idx) => {
      const t = now + idx * 0.1 * timeScale;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.25, t + 0.02 * timeScale);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55 * timeScale);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.58 * timeScale);
      stopCallbacks.push(() => {
        try {
          osc.stop();
        } catch {
          // ignore
        }
      });
    });
  }

  return {
    durationMs: Math.max(240, Math.round(baseDurationMs * timeScale)),
    stop: () => {
      stopCallbacks.forEach((fn) => fn());
      activeNodes.forEach((node) => {
        try {
          node.disconnect();
        } catch {
          // ignore
        }
      });
    },
  };
}

/** Synthesize a soft background music bed with live gain control when "Play over music" is toggled. */
function synthesizeMusicBed(
  ctx: AudioContext,
  gainValue: number
): { stop: () => void; setGain: (nextGain: number) => void } {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.max(0.0001, gainValue * 0.45), now);
  master.connect(ctx.destination);

  const stops: (() => void)[] = [];
  const chord = [110, 164.81, 220, 261.63];
  chord.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = idx === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.12);
    g.gain.setValueAtTime(0.14, now + 2.2);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.8);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 2.85);
    stops.push(() => {
      try {
        osc.stop();
      } catch {
        // ignore
      }
    });
  });

  return {
    setGain: (nextGain: number) => {
      try {
        master.gain.setTargetAtTime(Math.max(0.0001, nextGain * 0.45), ctx.currentTime, 0.03);
      } catch {
        // ignore
      }
    },
    stop: () => {
      stops.forEach((fn) => fn());
      try {
        master.disconnect();
      } catch {
        // ignore
      }
    },
  };
}

function resolveSoundSceneGroup(snd: SoundAssetItem): string {
  const raw = (snd.whereUsed || '').trim();
  const lower = raw.toLowerCase();

  if (lower.includes('uploaded preview')) {
    return 'Uploaded Previews';
  }

  if (snd.gameId === 'last-lantern') {
    if (lower.includes('emberfall') || lower.includes('level 1')) {
      return 'Level 1 · Emberfall';
    }
    if (lower.includes('marigold') || lower.includes('vale') || lower.includes('level 2')) {
      return 'Marigold Vale';
    }
    if (
      lower.includes('keep') ||
      lower.includes('tower') ||
      lower.includes('brazier') ||
      lower.includes('beacon') ||
      lower.includes('bombard') ||
      lower.includes('frostspire')
    ) {
      return 'Keep & Towers';
    }
  } else if (snd.gameId === 'space-hoops') {
    if (
      lower.includes('overtime') ||
      lower.includes('shot-clock') ||
      lower.includes('shot clock') ||
      lower.includes('buzzer')
    ) {
      return 'Overtime & Shot Clock';
    }
    if (
      lower.includes('cargo bay') ||
      lower.includes('court') ||
      lower.includes('arena') ||
      lower.includes('dunk') ||
      lower.includes('shot meter') ||
      lower.includes('jump shot')
    ) {
      return 'Cargo Bay Court';
    }
  }

  const prefix = raw.split('·')[0]?.trim();
  return prefix || 'General';
}

export const SoundsLabTab: React.FC<SoundsLabTabProps> = ({
  dataset,
  activeGame,
  activeProject,
  highlightSoundId,
  masterMuted,
  onToggleMasterMute,
  darkMode,
  onAddToReviewQueue,
  onTriggerUndoToast,
}) => {
  // Custom sounds generated live or uploaded in session (isolated per game)
  const [generatedSounds, setGeneratedSounds] = useState<SoundAssetItem[]>([]);
  const [uploadedSounds, setUploadedSounds] = useState<SoundAssetItem[]>([]);
  const [uploadedMetaById, setUploadedMetaById] = useState<Record<string, UploadedSoundMeta>>({});
  const [uploadDragOver, setUploadDragOver] = useState<boolean>(false);

  // 100% Per-Game Isolation: NEVER leak Last Lantern sounds into Space Hoops
  const gameSounds = useMemo(() => {
    const fromDataset = dataset.sounds.filter((s) => s.gameId === activeGame);
    const base =
      fromDataset.length > 0
        ? fromDataset
        : activeGame === 'space-hoops'
          ? FALLBACK_SPACE_HOOPS_SOUNDS
          : [];
    const extras = generatedSounds.filter((s) => s.gameId === activeGame);
    const uploads = uploadedSounds.filter((s) => s.gameId === activeGame);
    return [...uploads, ...base, ...extras];
  }, [dataset.sounds, activeGame, generatedSounds, uploadedSounds]);

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [sidebarWidth, setSidebarWidth] = useState<number>(228);
  const [rightPanelWidth, setRightPanelWidth] = useState<number>(380);
  const [sceneFilter, setSceneFilter] = useState<string>('all');
  const [catFilter, setCatFilter] = useState<SoundCatFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [playOverMusic, setPlayOverMusic] = useState<boolean>(false);
  const [musicBedBalancePct, setMusicBedBalancePct] = useState<number>(35);
  const [volumePct, setVolumePct] = useState<number>(80);
  const [hoverToPlay, setHoverToPlay] = useState<boolean>(false);
  const [shortlistedIds, setShortlistedIds] = useState<string[]>(() =>
    gameSounds[0] ? [gameSounds[0].id] : []
  );
  const [approvedIds, setApprovedIds] = useState<string[]>([]);

  // Per-sound real decoded waveforms, A-B regions, loop states, and pitch shift
  const [waveformsById, setWaveformsById] = useState<Record<string, DecodedWaveformEntry>>({});
  const [fxPreset, setFxPreset] = useState<'dry' | 'cave' | 'radio' | 'underwater' | 'far'>('dry');
  const [reverseAudition, setReverseAudition] = useState<boolean>(false);
  const [fadeInSec, setFadeInSec] = useState<number>(0);
  const [fadeOutSec, setFadeOutSec] = useState<number>(0);
  const [waveViewMode, setWaveViewMode] = useState<'wave' | 'spectrum'>('wave');
  const [peakStatus, setPeakStatus] = useState<'idle' | 'clean' | 'loud' | 'clip'>('idle');
  const [spectrumBars, setSpectrumBars] = useState<number[]>(() => Array(16).fill(12));
  const fxSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const decodedBufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const [abRegionById, setAbRegionById] = useState<Record<string, AbRegion | null>>({});
  const [loopEnabledById, setLoopEnabledById] = useState<Record<string, boolean>>({});
  const [pitchSemitonesById, setPitchSemitonesById] = useState<Record<string, number>>({});
  const [rapidFireState, setRapidFireState] = useState<{ soundId: string; shot: number } | null>(
    null
  );

  // Per-sound selectable take versions + live "Generating vX..." feedback
  const [takesBySoundId, setTakesBySoundId] = useState<Record<string, string[]>>({});
  const [activeTakeBySoundId, setActiveTakeBySoundId] = useState<Record<string, string>>({});
  const [generatingLabelById, setGeneratingLabelById] = useState<Record<string, string>>({});

  // Subtle honest audio feedback toast
  const [audioToast, setAudioToast] = useState<string | null>(null);

  // Right-click context menu
  const soundMenu = useContextMenu<SoundAssetItem>();

  // Audio playback & DOM refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bedMusicRef = useRef<HTMLAudioElement | null>(null);
  const synthCtxRef = useRef<AudioContext | null>(null);
  const synthStopRef = useRef<(() => void) | null>(null);
  const synthBedRef = useRef<{ stop: () => void; setGain: (g: number) => void } | null>(null);
  const synthProgressTimerRef = useRef<number | null>(null);
  const synthEndTimerRef = useRef<number | null>(null);
  const audioToastTimerRef = useRef<number | null>(null);
  const takeGenTimersRef = useRef<number[]>([]);
  const rapidFireTimersRef = useRef<number[]>([]);
  const rapidFireCleanupRef = useRef<(() => void)[]>([]);
  const hoverDelayTimerRef = useRef<number | null>(null);
  const playbackSourceRef = useRef<'manual' | 'hover' | null>(null);
  const waveformDragRef = useRef<WaveformDragState | null>(null);
  const decodedUrlsRef = useRef<Set<string>>(new Set());
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const directionPanelRef = useRef<HTMLDivElement | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    gameSounds[0] ? [gameSounds[0].id] : []
  );
  const [focusedSoundId, setFocusedSoundId] = useState<string | null>(
    () => gameSounds[0]?.id ?? null
  );
  const [noteText, setNoteText] = useState<string>(() =>
    gameSounds[0]
      ? `Refine "${gameSounds[0].name}" (${gameSounds[0].whereUsed}) so it sits clearly in the game mix.`
      : ''
  );
  const [attachments, setAttachments] = useState<AttachedMedia[]>([]);
  const [justQueuedMsg, setJustQueuedMsg] = useState<string | null>(null);

  // Live refs so audio event handlers always see latest state
  const playingSoundRef = useRef<SoundAssetItem | null>(null);
  const loopEnabledByIdRef = useRef(loopEnabledById);
  loopEnabledByIdRef.current = loopEnabledById;
  const abRegionByIdRef = useRef(abRegionById);
  abRegionByIdRef.current = abRegionById;
  const pitchSemitonesByIdRef = useRef(pitchSemitonesById);
  pitchSemitonesByIdRef.current = pitchSemitonesById;
  const volumePctRef = useRef(volumePct);
  volumePctRef.current = volumePct;
  const musicBedBalancePctRef = useRef(musicBedBalancePct);
  musicBedBalancePctRef.current = musicBedBalancePct;
  const masterMutedRef = useRef(masterMuted);
  masterMutedRef.current = masterMuted;
  const playOverMusicRef = useRef(playOverMusic);
  playOverMusicRef.current = playOverMusic;

  const showAudioToast = useCallback((msg: string) => {
    if (audioToastTimerRef.current) {
      window.clearTimeout(audioToastTimerRef.current);
    }
    setAudioToast(msg);
    audioToastTimerRef.current = window.setTimeout(() => {
      setAudioToast(null);
      audioToastTimerRef.current = null;
    }, 2400);
  }, []);

  const stopRapidFire = useCallback(() => {
    for (const timerId of rapidFireTimersRef.current) {
      window.clearTimeout(timerId);
    }
    rapidFireTimersRef.current = [];
    for (const cleanup of rapidFireCleanupRef.current) {
      try {
        cleanup();
      } catch {
        // ignore
      }
    }
    rapidFireCleanupRef.current = [];
    setRapidFireState(null);
  }, []);

  const stopAllAudio = useCallback(() => {
    if (hoverDelayTimerRef.current) {
      window.clearTimeout(hoverDelayTimerRef.current);
      hoverDelayTimerRef.current = null;
    }
    if (analyserRafRef.current !== null) {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (fxSourceRef.current) {
      try {
        fxSourceRef.current.stop();
        fxSourceRef.current.disconnect();
      } catch {
        // already stopped
      }
      fxSourceRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (bedMusicRef.current) {
      bedMusicRef.current.pause();
      bedMusicRef.current.currentTime = 0;
    }
    if (synthStopRef.current) {
      synthStopRef.current();
      synthStopRef.current = null;
    }
    if (synthBedRef.current) {
      synthBedRef.current.stop();
      synthBedRef.current = null;
    }
    if (synthProgressTimerRef.current) {
      window.clearInterval(synthProgressTimerRef.current);
      synthProgressTimerRef.current = null;
    }
    if (synthEndTimerRef.current) {
      window.clearTimeout(synthEndTimerRef.current);
      synthEndTimerRef.current = null;
    }
    playingSoundRef.current = null;
    playbackSourceRef.current = null;
    setPlayingId(null);
    setPeakStatus('idle');
  }, []);

  // Sync with GlobalMiniAudioBar so pausing from the bottom bar updates local playing state
  useEffect(() => {
    return subscribeGlobalAudio((gs) => {
      if (!gs.playing && gs.track && playingSoundRef.current?.id === gs.track.id) {
        setPlayingId(null);
      }
    });
  }, []);

  // Build procedural stereo impulse response for Cave / Hall reverb
  const buildReverbImpulse = (ctx: AudioContext, seconds = 1.6, decay = 2.6): AudioBuffer => {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const impulse = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return impulse;
  };

  // Seed deterministic waveforms synchronously & decode real peaks asynchronously
  useEffect(() => {
    let cancelled = false;

    setWaveformsById((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const snd of gameSounds) {
        if (!next[snd.id]) {
          next[snd.id] = {
            peaks: generateDeterministicWaveform(snd.id, WAVEFORM_BARS),
            durationSec: getFallbackDurationSec(snd),
            decoded: false,
          };
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    for (const snd of gameSounds) {
      const path = snd.audioPath?.trim();
      if (!path) continue;
      const key = `${snd.id}::${path}`;
      if (decodedUrlsRef.current.has(key)) continue;
      decodedUrlsRef.current.add(key);

      void decodeWaveformPeaks(path, WAVEFORM_BARS).then((res) => {
        if (cancelled) return;
        if (res.peaks.length === 0) return;
        setWaveformsById((prev) => ({
          ...prev,
          [snd.id]: {
            peaks: res.peaks,
            durationSec: res.durationSec > 0 ? res.durationSec : getFallbackDurationSec(snd),
            decoded: res.durationSec > 0,
          },
        }));
      });
    }

    return () => {
      cancelled = true;
    };
  }, [gameSounds]);

  // Reset per-game state cleanly on game switch
  useEffect(() => {
    stopAllAudio();
    stopRapidFire();
    setSceneFilter('all');
    setCatFilter('All');
    setSearchQuery('');
    const first = gameSounds[0];
    setSelectedIds(first ? [first.id] : []);
    setFocusedSoundId(first?.id ?? null);
    setShortlistedIds((prev) => {
      const hasForGame = prev.some((id) => gameSounds.some((s) => s.id === id));
      return hasForGame ? prev : first ? [...prev, first.id] : prev;
    });
    setNoteText(
      first
        ? `Refine "${first.name}" (${first.whereUsed}) so it sits clearly in the game mix.`
        : ''
    );
    setAttachments([]);
  }, [activeGame]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (masterMuted) {
      stopAllAudio();
      stopRapidFire();
    }
  }, [masterMuted, stopAllAudio, stopRapidFire]);

  // Live volume, music-bed balance, and mute sync
  useEffect(() => {
    const normalized = clampNumber(volumePct / 100, 0, 1);
    const bedNormalized = normalized * clampNumber(musicBedBalancePct / 100, 0, 1);
    const effectiveMuted = masterMuted || volumePct === 0;
    if (audioRef.current) {
      audioRef.current.volume = normalized;
      audioRef.current.muted = effectiveMuted;
    }
    if (bedMusicRef.current) {
      bedMusicRef.current.volume = bedNormalized;
      bedMusicRef.current.muted = effectiveMuted || musicBedBalancePct === 0;
    }
    if (synthBedRef.current) {
      synthBedRef.current.setGain(effectiveMuted ? 0 : bedNormalized);
    }
  }, [volumePct, musicBedBalancePct, masterMuted]);

  // Live pitch/speed update while a track is actively playing
  useEffect(() => {
    if (!playingId || !audioRef.current) return;
    if (audioRef.current.dataset.sndId !== playingId) return;
    const semitones = pitchSemitonesById[playingId] ?? 0;
    applyAudioPitchRate(audioRef.current, semitonesToRate(semitones));
  }, [playingId, pitchSemitonesById]);

  useEffect(() => {
    if (!playOverMusic) {
      if (bedMusicRef.current) {
        bedMusicRef.current.pause();
        bedMusicRef.current.currentTime = 0;
      }
      if (synthBedRef.current) {
        synthBedRef.current.stop();
        synthBedRef.current = null;
      }
    }
  }, [playOverMusic]);

  // Stop hover preview if Hover to Play is disabled
  useEffect(() => {
    if (!hoverToPlay && playbackSourceRef.current === 'hover') {
      stopAllAudio();
    }
  }, [hoverToPlay, stopAllAudio]);

  // Full cleanup on unmount
  useEffect(() => {
    const createdUrls = objectUrlsRef.current;
    return () => {
      stopAllAudio();
      stopRapidFire();
      if (audioToastTimerRef.current) {
        window.clearTimeout(audioToastTimerRef.current);
      }
      for (const id of takeGenTimersRef.current) {
        window.clearTimeout(id);
      }
      takeGenTimersRef.current = [];
      if (synthCtxRef.current) {
        void synthCtxRef.current.close().catch(() => {});
        synthCtxRef.current = null;
      }
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
      createdUrls.clear();
    };
  }, [stopAllAudio, stopRapidFire]);

  useEffect(() => {
    if (highlightSoundId && gameSounds.some((s) => s.id === highlightSoundId)) {
      setSelectedIds([highlightSoundId]);
      setFocusedSoundId(highlightSoundId);
    }
  }, [highlightSoundId, gameSounds]);

  const sceneGroups = useMemo(() => {
    const counts = new Map<string, number>();
    gameSounds.forEach((s) => {
      const group = resolveSoundSceneGroup(s);
      counts.set(group, (counts.get(group) ?? 0) + 1);
    });
    return Array.from(counts.entries()).map(([label, count]) => ({
      id: label,
      label,
      count,
    }));
  }, [gameSounds]);

  const sceneFilteredSounds = useMemo(() => {
    if (sceneFilter === 'all') return gameSounds;
    return gameSounds.filter((s) => resolveSoundSceneGroup(s) === sceneFilter);
  }, [gameSounds, sceneFilter]);

  const filteredSounds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sceneFilteredSounds.filter((s) => {
      if (catFilter === 'Shortlist' && !shortlistedIds.includes(s.id)) return false;
      if (catFilter !== 'All' && catFilter !== 'Shortlist' && s.category !== catFilter) {
        return false;
      }
      if (
        q &&
        !`${s.name} ${s.purpose} ${s.whereUsed} ${s.category} ${resolveSoundSceneGroup(s)}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [sceneFilteredSounds, catFilter, searchQuery, shortlistedIds]);

  const selectedSounds = useMemo(
    () => gameSounds.filter((s) => selectedIds.includes(s.id)),
    [gameSounds, selectedIds]
  );

  const activeFocusId =
    focusedSoundId && filteredSounds.some((s) => s.id === focusedSoundId)
      ? focusedSoundId
      : selectedSounds[0]?.id ?? filteredSounds[0]?.id ?? null;

  const activeSound = useMemo(
    () =>
      filteredSounds.find((s) => s.id === activeFocusId) ??
      gameSounds.find((s) => s.id === activeFocusId) ??
      filteredSounds[0] ??
      null,
    [filteredSounds, gameSounds, activeFocusId]
  );

  const getActiveTakeVersion = useCallback(
    (snd: SoundAssetItem) => activeTakeBySoundId[snd.id] ?? snd.version,
    [activeTakeBySoundId]
  );

  const getSoundTakes = useCallback(
    (snd: SoundAssetItem) => takesBySoundId[snd.id] ?? getInitialTakes(snd.version),
    [takesBySoundId]
  );

  const getSoundDurationSec = useCallback(
    (snd: SoundAssetItem) => waveformsById[snd.id]?.durationSec || getFallbackDurationSec(snd),
    [waveformsById]
  );

  const getSoundPeaks = useCallback(
    (snd: SoundAssetItem) =>
      waveformsById[snd.id]?.peaks ?? generateDeterministicWaveform(snd.id, WAVEFORM_BARS),
    [waveformsById]
  );

  const getAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!synthCtxRef.current || synthCtxRef.current.state === 'closed') {
      synthCtxRef.current = new AudioCtx();
    }
    if (synthCtxRef.current.state === 'suspended') {
      void synthCtxRef.current.resume().catch(() => {});
    }
    return synthCtxRef.current;
  }, []);

  // Play with live Web Audio FX chain (Cave / Radio / Underwater / Far), Reverse, Fade-In/Out & AnalyserNode peak/spectrum
  const playWithWebAudioFx = useCallback(
    async (snd: SoundAssetItem, startFrac = 0) => {
      const ctx = getAudioContext();
      if (!ctx || !snd.audioPath || masterMutedRef.current) return false;
      try {
        let buffer = decodedBufferCacheRef.current.get(snd.audioPath);
        if (!buffer) {
          const resp = await fetch(snd.audioPath);
          if (!resp.ok) return false;
          const arr = await resp.arrayBuffer();
          buffer = await ctx.decodeAudioData(arr);
          decodedBufferCacheRef.current.set(snd.audioPath, buffer);
        }

        // Non-destructively clone & reverse if Reverse toggle is active
        let playBuf = buffer;
        if (reverseAudition) {
          playBuf = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
          for (let ch = 0; ch < buffer.numberOfChannels; ch += 1) {
            const srcData = buffer.getChannelData(ch);
            const dstData = playBuf.getChannelData(ch);
            for (let i = 0; i < srcData.length; i += 1) {
              dstData[i] = srcData[srcData.length - 1 - i];
            }
          }
        }

        const src = ctx.createBufferSource();
        src.buffer = playBuf;
        src.playbackRate.value = semitonesToRate(pitchSemitonesByIdRef.current[snd.id] ?? 0);

        const gainNode = ctx.createGain();
        const normVol = clampNumber(volumePctRef.current / 100, 0, 1);
        const now = ctx.currentTime;
        const startOffset = clampNumber(startFrac * playBuf.duration, 0, Math.max(0, playBuf.duration - 0.05));
        const segDur = Math.max(0.1, (playBuf.duration - startOffset) / src.playbackRate.value);

        if (fadeInSec > 0) {
          gainNode.gain.setValueAtTime(0.001, now);
          gainNode.gain.linearRampToValueAtTime(normVol, now + Math.min(fadeInSec, segDur * 0.5));
        } else {
          gainNode.gain.setValueAtTime(normVol, now);
        }
        if (fadeOutSec > 0 && segDur > 0.15) {
          const foStart = Math.max(now + 0.02, now + segDur - Math.min(fadeOutSec, segDur * 0.5));
          gainNode.gain.setValueAtTime(normVol, foStart);
          gainNode.gain.linearRampToValueAtTime(0.001, now + segDur);
        }

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;

        // Wire FX chain
        if (fxPreset === 'cave') {
          const convolver = ctx.createConvolver();
          convolver.buffer = buildReverbImpulse(ctx, 1.8, 2.4);
          const wetGain = ctx.createGain();
          wetGain.gain.value = 0.45;
          const dryGain = ctx.createGain();
          dryGain.gain.value = 0.72;
          src.connect(dryGain);
          dryGain.connect(gainNode);
          src.connect(convolver);
          convolver.connect(wetGain);
          wetGain.connect(gainNode);
        } else if (fxPreset === 'radio') {
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1400;
          bp.Q.value = 2.2;
          src.connect(bp);
          bp.connect(gainNode);
        } else if (fxPreset === 'underwater') {
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 420;
          lp.Q.value = 1.5;
          src.connect(lp);
          lp.connect(gainNode);
        } else if (fxPreset === 'far') {
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 1800;
          const distGain = ctx.createGain();
          distGain.gain.value = 0.55;
          src.connect(lp);
          lp.connect(distGain);
          distGain.connect(gainNode);
        } else {
          src.connect(gainNode);
        }

        gainNode.connect(analyser);
        analyser.connect(ctx.destination);

        pauseGlobalAudio();
        fxSourceRef.current = src;
        playingSoundRef.current = snd;
        playbackSourceRef.current = 'manual';
        setPlayingId(snd.id);

        const timeData = new Float32Array(analyser.fftSize);
        const freqData = new Uint8Array(analyser.frequencyBinCount);
        const tickMeter = () => {
          if (fxSourceRef.current !== src) return;
          analyser.getFloatTimeDomainData(timeData);
          let peak = 0;
          for (let i = 0; i < timeData.length; i += 1) {
            const abs = Math.abs(timeData[i]);
            if (abs > peak) peak = abs;
          }
          setPeakStatus(peak >= 0.96 ? 'clip' : peak >= 0.72 ? 'loud' : 'clean');
          analyser.getByteFrequencyData(freqData);
          const bins: number[] = [];
          const step = Math.max(1, Math.floor(freqData.length / 16));
          for (let b = 0; b < 16; b += 1) {
            bins.push(Math.max(8, Math.round((freqData[b * step] / 255) * 100)));
          }
          setSpectrumBars(bins);
          analyserRafRef.current = requestAnimationFrame(tickMeter);
        };
        analyserRafRef.current = requestAnimationFrame(tickMeter);

        src.onended = () => {
          if (fxSourceRef.current === src) {
            fxSourceRef.current = null;
            if (analyserRafRef.current !== null) {
              cancelAnimationFrame(analyserRafRef.current);
              analyserRafRef.current = null;
            }
            setPlayingId(null);
            setPeakStatus('idle');
          }
        };
        src.start(0, startOffset);
        return true;
      } catch {
        return false;
      }
    },
    [fadeInSec, fadeOutSec, fxPreset, getAudioContext, reverseAudition]
  );

  const startMusicBed = useCallback(
    (snd: SoundAssetItem, normalized: number) => {
      if (snd.category === 'Music') return;
      const bedGain = normalized * clampNumber(musicBedBalancePctRef.current / 100, 0, 1);
      if (bedGain <= 0) return;

      const gameMusicTrack = gameSounds.find(
        (s) => s.category === 'Music' && s.audioPath && s.audioPath.trim().length > 0
      );
      const bedUrl =
        gameMusicTrack?.audioPath ||
        (activeGame === 'last-lantern' ? LAST_LANTERN_MUSIC_BED : '');

      if (bedUrl) {
        if (!bedMusicRef.current) {
          bedMusicRef.current = new Audio(bedUrl);
          bedMusicRef.current.loop = true;
        } else if (!bedMusicRef.current.src.includes(bedUrl)) {
          bedMusicRef.current.src = bedUrl;
        }
        bedMusicRef.current.volume = bedGain;
        bedMusicRef.current.muted = masterMutedRef.current || volumePctRef.current === 0;
        bedMusicRef.current.currentTime = 0;
        bedMusicRef.current.play().catch(() => {
          const ctx = getAudioContext();
          if (ctx) {
            synthBedRef.current = synthesizeMusicBed(ctx, bedGain);
          }
        });
      } else {
        const ctx = getAudioContext();
        if (ctx) {
          synthBedRef.current = synthesizeMusicBed(ctx, bedGain);
        }
      }
    },
    [gameSounds, activeGame, getAudioContext]
  );

  const triggerSynthFallback = useCallback(
    (
      snd: SoundAssetItem,
      useMusicBed: boolean,
      options?: { startFrac?: number; takeOverride?: string; source?: 'manual' | 'hover'; silentToast?: boolean }
    ) => {
      const normalized = clampNumber(volumePctRef.current / 100, 0, 1);
      const ctx = getAudioContext();
      const activeVer = options?.takeOverride ?? getActiveTakeVersion(snd);
      const variantOffset = Math.max(0, parseVersionNumber(activeVer) - 1);
      const pitchRate = semitonesToRate(pitchSemitonesByIdRef.current[snd.id] ?? 0);
      const region = abRegionByIdRef.current[snd.id];
      const loopOn = Boolean(loopEnabledByIdRef.current[snd.id]);

      const startFrac = clampNumber(
        options?.startFrac ?? (loopOn && region ? region.startFrac : 0),
        0,
        0.95
      );
      const endFrac = loopOn && region ? clampNumber(region.endFrac, startFrac + 0.04, 1) : 1;

      if (!options?.silentToast && options?.source !== 'hover') {
        showAudioToast(`Previewing ${snd.name} (${activeVer})`);
      }

      let fullDurationMs = Math.round(getFallbackDurationSec(snd) * 1000);
      if (ctx && normalized > 0 && !masterMutedRef.current) {
        const res = synthesizeGamePreview(ctx, snd, normalized, variantOffset, pitchRate);
        fullDurationMs = res.durationMs;
        synthStopRef.current = res.stop;

        if (useMusicBed && snd.category !== 'Music') {
          const bedGain = normalized * clampNumber(musicBedBalancePctRef.current / 100, 0, 1);
          if (bedGain > 0) {
            synthBedRef.current = synthesizeMusicBed(ctx, bedGain);
          }
        }
      }

      const spanFrac = Math.max(0.08, endFrac - startFrac);
      const segmentMs = Math.max(180, Math.round(fullDurationMs * spanFrac));

      playingSoundRef.current = snd;
      playbackSourceRef.current = options?.source ?? 'manual';
      setPlayingId(snd.id);
      setProgressMap((prev) => ({ ...prev, [snd.id]: Math.round(startFrac * 100) }));

      const startedAt = Date.now();
      synthProgressTimerRef.current = window.setInterval(() => {
        const elapsed = Date.now() - startedAt;
        const frac = clampNumber(startFrac + (elapsed / segmentMs) * spanFrac, 0, endFrac);
        setProgressMap((prev) => ({ ...prev, [snd.id]: Math.round(frac * 100) }));
      }, 45);

      synthEndTimerRef.current = window.setTimeout(() => {
        const shouldLoop =
          Boolean(loopEnabledByIdRef.current[snd.id]) &&
          playbackSourceRef.current === 'manual' &&
          !masterMutedRef.current;

        if (synthProgressTimerRef.current) {
          window.clearInterval(synthProgressTimerRef.current);
          synthProgressTimerRef.current = null;
        }
        if (synthStopRef.current) {
          synthStopRef.current();
          synthStopRef.current = null;
        }
        if (synthBedRef.current) {
          synthBedRef.current.stop();
          synthBedRef.current = null;
        }

        if (shouldLoop) {
          const curRegion = abRegionByIdRef.current[snd.id];
          triggerSynthFallback(snd, playOverMusicRef.current, {
            startFrac: curRegion ? curRegion.startFrac : 0,
            takeOverride: activeVer,
            source: 'manual',
            silentToast: true,
          });
        } else {
          stopAllAudio();
          setProgressMap((prev) => ({ ...prev, [snd.id]: 0 }));
        }
      }, segmentMs + 40);
    },
    [getAudioContext, getActiveTakeVersion, showAudioToast, stopAllAudio]
  );

  const startSoundPlayback = useCallback(
    (
      snd: SoundAssetItem,
      options?: {
        forceMixOverMusic?: boolean;
        startFrac?: number;
        source?: 'manual' | 'hover';
        takeOverride?: string;
        silentToast?: boolean;
      }
    ) => {
      const useMusicBed = options?.forceMixOverMusic ?? playOverMusicRef.current;
      const source = options?.source ?? 'manual';

      stopAllAudio();
      if (source === 'manual') {
        setFocusedSoundId(snd.id);
      }

      if (masterMutedRef.current) {
        if (source === 'manual') {
          showAudioToast('Audio is muted — click Unmute to listen.');
        }
        return;
      }

      const normalized = clampNumber(volumePctRef.current / 100, 0, 1);

      if (!snd.audioPath || !snd.audioPath.trim()) {
        triggerSynthFallback(snd, useMusicBed, {
          startFrac: options?.startFrac,
          takeOverride: options?.takeOverride,
          source,
          silentToast: options?.silentToast,
        });
        return;
      }

      if (!audioRef.current) {
        const audio = new Audio();
        audio.onloadedmetadata = () => {
          const sid = audio.dataset.sndId;
          if (!sid || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
          setWaveformsById((prev) => {
            const existing = prev[sid];
            if (existing && Math.abs(existing.durationSec - audio.duration) < 0.05) return prev;
            return {
              ...prev,
              [sid]: {
                peaks: existing?.peaks ?? generateDeterministicWaveform(sid, WAVEFORM_BARS),
                durationSec: audio.duration,
                decoded: existing?.decoded ?? false,
              },
            };
          });
        };
        audio.ontimeupdate = () => {
          const sid = audio.dataset.sndId;
          if (!sid || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
          const region = abRegionByIdRef.current[sid];
          const loopOn = Boolean(loopEnabledByIdRef.current[sid]);

          if (loopOn && region && playbackSourceRef.current === 'manual') {
            const startSec = region.startFrac * audio.duration;
            const endSec = region.endFrac * audio.duration;
            if (endSec > startSec + 0.05 && audio.currentTime >= endSec - 0.02) {
              audio.currentTime = startSec;
            }
          }

          const pct = clampNumber(Math.round((audio.currentTime / audio.duration) * 100), 0, 100);
          setProgressMap((prev) => ({ ...prev, [sid]: pct }));
        };
        audio.onended = () => {
          const sid = audio.dataset.sndId;
          if (sid && loopEnabledByIdRef.current[sid] && playbackSourceRef.current === 'manual') {
            const region = abRegionByIdRef.current[sid];
            const restartSec =
              region && Number.isFinite(audio.duration) && audio.duration > 0
                ? region.startFrac * audio.duration
                : 0;
            audio.currentTime = restartSec;
            void audio.play().catch(() => {
              stopAllAudio();
            });
            return;
          }
          stopAllAudio();
          if (sid) {
            setProgressMap((prev) => ({ ...prev, [sid]: 0 }));
          }
        };
        audioRef.current = audio;
      }

      const audio = audioRef.current;
      const prevSrc = audio.getAttribute('src') ?? '';
      if (prevSrc !== snd.audioPath) {
        audio.src = snd.audioPath;
      }
      audio.dataset.sndId = snd.id;
      audio.volume = normalized;
      audio.muted = masterMutedRef.current || volumePctRef.current === 0;

      const rate = semitonesToRate(pitchSemitonesByIdRef.current[snd.id] ?? 0);
      applyAudioPitchRate(audio, rate);

      const region = abRegionByIdRef.current[snd.id];
      const loopOn = Boolean(loopEnabledByIdRef.current[snd.id]);
      const targetFrac =
        options?.startFrac !== undefined
          ? clampNumber(options.startFrac, 0, 0.99)
          : loopOn && region
            ? region.startFrac
            : 0;

      const applySeek = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          audio.currentTime = targetFrac * audio.duration;
        } else {
          audio.currentTime = 0;
        }
      };

      if (audio.readyState >= 1) {
        applySeek();
      } else {
        const onMetaOnce = () => {
          audio.removeEventListener('loadedmetadata', onMetaOnce);
          if (audio.dataset.sndId === snd.id) {
            applySeek();
          }
        };
        audio.addEventListener('loadedmetadata', onMetaOnce);
      }

      playingSoundRef.current = snd;
      playbackSourceRef.current = source;
      setPlayingId(snd.id);
      setProgressMap((prev) => ({ ...prev, [snd.id]: Math.round(targetFrac * 100) }));

      // If Web Audio FX, Reverse, Fade-In/Out, or Spectrum view is active on manual playback, route through Web Audio FX chain
      if (
        source === 'manual' &&
        (fxPreset !== 'dry' || reverseAudition || fadeInSec > 0 || fadeOutSec > 0 || waveViewMode === 'spectrum')
      ) {
        void playWithWebAudioFx(snd, targetFrac).then((ok) => {
          if (!ok) {
            triggerSynthFallback(snd, useMusicBed, {
              startFrac: targetFrac,
              takeOverride: options?.takeOverride,
              source,
              silentToast: options?.silentToast,
            });
          }
        });
        return;
      }

      // Sync manual dry playback to the GlobalMiniAudioBar bus so audio persists across tabs!
      if (source === 'manual') {
        playGlobalAudio(
          {
            id: snd.id,
            name: snd.name,
            category: snd.category,
            audioPath: snd.audioPath,
            gameId: activeGame,
            duration: getSoundDurationSec(snd),
          },
          { muted: masterMutedRef.current, startTime: targetFrac * getSoundDurationSec(snd) }
        );
        setPeakStatus('clean');
        return;
      }

      audio.play().catch(() => {
        triggerSynthFallback(snd, useMusicBed, {
          startFrac: targetFrac,
          takeOverride: options?.takeOverride,
          source,
          silentToast: options?.silentToast,
        });
      });

      if (useMusicBed && snd.category !== 'Music') {
        startMusicBed(snd, normalized);
      }
    },
    [stopAllAudio, showAudioToast, triggerSynthFallback, startMusicBed]
  );

  const togglePlay = useCallback(
    (snd: SoundAssetItem, forceMixOverMusic?: boolean) => {
      if (
        playingId === snd.id &&
        forceMixOverMusic === undefined &&
        playbackSourceRef.current === 'manual'
      ) {
        stopAllAudio();
        stopGlobalAudio();
        return;
      }
      startSoundPlayback(snd, { forceMixOverMusic, source: 'manual' });
    },
    [playingId, stopAllAudio, startSoundPlayback]
  );

  const seekSoundToFrac = useCallback(
    (snd: SoundAssetItem, rawFrac: number) => {
      const frac = clampNumber(rawFrac, 0, 0.99);
      setFocusedSoundId(snd.id);
      setProgressMap((prev) => ({ ...prev, [snd.id]: Math.round(frac * 100) }));

      if (masterMutedRef.current) {
        showAudioToast('Audio is muted — click Unmute to listen.');
        return;
      }

      if (
        playingId === snd.id &&
        audioRef.current &&
        audioRef.current.dataset.sndId === snd.id &&
        Number.isFinite(audioRef.current.duration) &&
        audioRef.current.duration > 0 &&
        snd.audioPath.trim().length > 0
      ) {
        audioRef.current.currentTime = frac * audioRef.current.duration;
        if (audioRef.current.paused) {
          void audioRef.current.play().catch(() => {});
        }
        playbackSourceRef.current = 'manual';
        return;
      }

      startSoundPlayback(snd, { startFrac: frac, source: 'manual', silentToast: true });
    },
    [playingId, showAudioToast, startSoundPlayback]
  );

  // Test Rapid Fire (5x): 5 overlapping shots spaced ~130ms apart with +/-6% random pitch jitter
  const triggerRapidFire = useCallback(
    (snd: SoundAssetItem) => {
      setFocusedSoundId(snd.id);
      if (masterMutedRef.current || volumePctRef.current === 0) {
        showAudioToast('Audio is muted — click Unmute to test Rapid Fire.');
        return;
      }

      stopRapidFire();
      const normalized = clampNumber(volumePctRef.current / 100, 0, 1);
      const baseRate = semitonesToRate(pitchSemitonesByIdRef.current[snd.id] ?? 0);
      const activeVer = getActiveTakeVersion(snd);
      const variantOffset = Math.max(0, parseVersionNumber(activeVer) - 1);
      const region = abRegionByIdRef.current[snd.id];

      showAudioToast(`Rapid Fire 5×: ${snd.name} (±6% pitch jitter)`);

      for (let shotIdx = 0; shotIdx < 5; shotIdx++) {
        const timerId = window.setTimeout(() => {
          rapidFireTimersRef.current = rapidFireTimersRef.current.filter((id) => id !== timerId);
          if (masterMutedRef.current) return;

          setRapidFireState({ soundId: snd.id, shot: shotIdx + 1 });
          const jitter = 1 + (Math.random() * 2 - 1) * 0.06;
          const shotRate = clampNumber(baseRate * jitter, 0.5, 2.0);

          const fireSynthShot = () => {
            const ctx = getAudioContext();
            if (!ctx) return;
            const res = synthesizeGamePreview(ctx, snd, normalized * 0.65, variantOffset, shotRate);
            rapidFireCleanupRef.current.push(res.stop);
          };

          if (snd.audioPath && snd.audioPath.trim().length > 0) {
            const shotAudio = new Audio(snd.audioPath);
            shotAudio.volume = normalized * 0.85;
            applyAudioPitchRate(shotAudio, shotRate);

            const cleanupShot = () => {
              shotAudio.pause();
              shotAudio.src = '';
            };
            rapidFireCleanupRef.current.push(cleanupShot);
            shotAudio.onended = () => {
              rapidFireCleanupRef.current = rapidFireCleanupRef.current.filter(
                (fn) => fn !== cleanupShot
              );
            };

            const startPlayback = () => {
              if (region && Number.isFinite(shotAudio.duration) && shotAudio.duration > 0) {
                shotAudio.currentTime = region.startFrac * shotAudio.duration;
              }
              shotAudio.play().catch(() => {
                fireSynthShot();
              });
            };

            if (shotAudio.readyState >= 1) {
              startPlayback();
            } else {
              shotAudio.addEventListener('loadedmetadata', startPlayback, { once: true });
              // Kick off playback immediately when browser allows before metadata resolves
              shotAudio.play().catch(() => {
                fireSynthShot();
              });
            }
          } else {
            fireSynthShot();
          }

          if (shotIdx === 4) {
            const clearTimer = window.setTimeout(() => {
              setRapidFireState((cur) => (cur?.soundId === snd.id ? null : cur));
            }, 340);
            rapidFireTimersRef.current.push(clearTimer);
          }
        }, shotIdx * 130);

        rapidFireTimersRef.current.push(timerId);
      }
    },
    [stopRapidFire, showAudioToast, getActiveTakeVersion, getAudioContext]
  );

  // Flip v1 <-> v2 at the same timestamp for effortless A/B listening
  const flipTakeV1V2 = useCallback(
    (snd: SoundAssetItem) => {
      setFocusedSoundId(snd.id);
      const currentTakes = getSoundTakes(snd);
      if (!currentTakes.includes('v2')) {
        setTakesBySoundId((prev) => {
          const existing = prev[snd.id] ?? getInitialTakes(snd.version);
          return {
            ...prev,
            [snd.id]: existing.includes('v2') ? existing : [...existing, 'v2'],
          };
        });
      }

      const currentTake = getActiveTakeVersion(snd);
      const nextTake = currentTake === 'v1' ? 'v2' : 'v1';

      let currentFrac = clampNumber((progressMap[snd.id] ?? 0) / 100, 0, 0.95);
      if (
        playingId === snd.id &&
        audioRef.current &&
        audioRef.current.dataset.sndId === snd.id &&
        Number.isFinite(audioRef.current.duration) &&
        audioRef.current.duration > 0
      ) {
        currentFrac = clampNumber(audioRef.current.currentTime / audioRef.current.duration, 0, 0.95);
      }

      setActiveTakeBySoundId((prev) => ({ ...prev, [snd.id]: nextTake }));
      const timestampSec = currentFrac * getSoundDurationSec(snd);
      showAudioToast(`Comparing ${nextTake} at ${formatTimeSec(timestampSec)}`);

      if (!masterMutedRef.current) {
        startSoundPlayback(snd, {
          startFrac: currentFrac,
          takeOverride: nextTake,
          source: 'manual',
          silentToast: true,
        });
      }
    },
    [
      getSoundTakes,
      getActiveTakeVersion,
      progressMap,
      playingId,
      getSoundDurationSec,
      showAudioToast,
      startSoundPlayback,
    ]
  );

  const toggleShortlist = useCallback((id: string) => {
    setShortlistedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const toggleLoop = useCallback(
    (snd: SoundAssetItem) => {
      setFocusedSoundId(snd.id);
      const nextLoop = !loopEnabledByIdRef.current[snd.id];
      setLoopEnabledById((prev) => ({ ...prev, [snd.id]: nextLoop }));
      const hasRegion = Boolean(abRegionByIdRef.current[snd.id]);
      showAudioToast(
        nextLoop
          ? hasRegion
            ? `Loop A–B enabled for ${snd.name}`
            : `Loop enabled for ${snd.name}`
          : `Loop off for ${snd.name}`
      );
    },
    [showAudioToast]
  );

  const approveSound = useCallback(
    (snd: SoundAssetItem) => {
      const wasApproved = approvedIds.includes(snd.id);
      setApprovedIds((prev) =>
        wasApproved ? prev.filter((id) => id !== snd.id) : [...prev, snd.id]
      );
      const message = wasApproved ? `Removed approval on "${snd.name}"` : `Approved "${snd.name}"`;
      if (onTriggerUndoToast) {
        onTriggerUndoToast(message, () => {
          setApprovedIds((prev) =>
            wasApproved
              ? prev.includes(snd.id)
                ? prev
                : [...prev, snd.id]
              : prev.filter((id) => id !== snd.id)
          );
        });
      } else {
        showAudioToast(message);
      }
    },
    [approvedIds, onTriggerUndoToast, showAudioToast]
  );

  const focusDirectionInput = useCallback(() => {
    requestAnimationFrame(() => {
      const container = directionPanelRef.current;
      if (!container) return;
      const field = container.querySelector<HTMLElement>('textarea, [contenteditable="true"]');
      if (field) {
        field.focus();
        if (field instanceof HTMLTextAreaElement) {
          const len = field.value.length;
          field.setSelectionRange(len, len);
        }
        field.scrollIntoView({ block: 'nearest' });
      }
    });
  }, []);

  const focusRequestChange = useCallback(
    (snd: SoundAssetItem) => {
      setFocusedSoundId(snd.id);
      setSelectedIds((prev) => (prev.includes(snd.id) ? prev : [snd.id]));
      setNoteText((prev) =>
        prev.trim().length > 0 && selectedIds.includes(snd.id)
          ? prev
          : `Refine "${snd.name}" (${snd.whereUsed}) so it sits clearly in the game mix.`
      );
      focusDirectionInput();
    },
    [selectedIds, focusDirectionInput]
  );

  const insertAbRangeIntoPrompt = useCallback(
    (snd: SoundAssetItem, region: AbRegion) => {
      const dur = getSoundDurationSec(snd);
      const startSec = region.startFrac * dur;
      const endSec = region.endFrac * dur;
      const chip = `[${formatTimeSec(startSec)}–${formatTimeSec(endSec)}]`;

      setFocusedSoundId(snd.id);
      const alreadySelected = selectedIds.includes(snd.id);
      if (!alreadySelected) {
        setSelectedIds([snd.id]);
      }

      setNoteText((prev) => {
        if (!alreadySelected || prev.trim().length === 0) {
          return `Adjust "${snd.name}" ${chip} — `;
        }
        const trimmed = prev.trimEnd();
        return `${trimmed} ${chip} `;
      });

      showAudioToast(`Inserted ${chip} into direction note`);
      focusDirectionInput();
    },
    [getSoundDurationSec, selectedIds, showAudioToast, focusDirectionInput]
  );

  const handleQueuePitch = useCallback(
    (snd: SoundAssetItem) => {
      const st = pitchSemitonesById[snd.id] ?? 0;
      const rate = semitonesToRate(st);
      const activeVer = getActiveTakeVersion(snd);
      onAddToReviewQueue({
        targetId: snd.id,
        targetName: `${snd.name} (${activeVer})`,
        tab: 'sounds',
        note: `Update pitch/speed of "${snd.name}" to ${formatSemitones(st)} (${rate.toFixed(2)}x playback speed).`,
        attachments: [],
        action: 'request-change',
      });
      showAudioToast(`Queued pitch ${formatSemitones(st)} (${rate.toFixed(2)}x) for ${snd.name}`);
    },
    [pitchSemitonesById, getActiveTakeVersion, onAddToReviewQueue, showAudioToast]
  );

  const revertSingleSound = useCallback(
    (snd: SoundAssetItem) => {
      const activeVer = getActiveTakeVersion(snd);
      onAddToReviewQueue({
        targetId: snd.id,
        targetName: `${snd.name} (Revert ${activeVer} → v1)`,
        tab: 'sounds',
        note: `Revert ${snd.name} back to previous saved version v1.`,
        attachments: [],
        action: 'revert',
      });
      setJustQueuedMsg('Queued revert');
      window.setTimeout(() => setJustQueuedMsg(null), 1500);
      showAudioToast(`Queued revert for ${snd.name}`);
    },
    [getActiveTakeVersion, onAddToReviewQueue, showAudioToast]
  );

  const handleCopySoundName = useCallback(
    (snd: SoundAssetItem) => {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(snd.name).catch(() => {});
      }
      showAudioToast(`Copied "${snd.name}"`);
    },
    [showAudioToast]
  );

  const stepActiveSound = useCallback(
    (delta: 1 | -1) => {
      if (filteredSounds.length === 0) return;
      const curIdx = activeFocusId
        ? filteredSounds.findIndex((s) => s.id === activeFocusId)
        : -1;
      const nextIdx =
        curIdx < 0
          ? delta > 0
            ? 0
            : filteredSounds.length - 1
          : (curIdx + delta + filteredSounds.length) % filteredSounds.length;
      const nextSound = filteredSounds[nextIdx];
      if (!nextSound) return;
      setFocusedSoundId(nextSound.id);
      setSelectedIds([nextSound.id]);
      setNoteText(
        `Refine "${nextSound.name}" (${nextSound.whereUsed}) so it sits clearly in the game mix.`
      );
      requestAnimationFrame(() => {
        document
          .querySelector(`[data-sound-card-id="${nextSound.id}"]`)
          ?.scrollIntoView({ block: 'nearest' });
      });
    },
    [filteredSounds, activeFocusId]
  );

  // Stage 1A Review Triage Hook: A (Approve), R (Focus Direction), Left/Right (Step), Space (Play/Pause)
  useReviewTriage({
    enabled: true,
    onApprove: () => {
      if (activeSound) approveSound(activeSound);
    },
    onRequestChange: () => {
      if (activeSound) focusRequestChange(activeSound);
    },
    onNext: () => stepActiveSound(1),
    onPrev: () => stepActiveSound(-1),
    onQuickLook: () => {
      if (activeSound) togglePlay(activeSound);
    },
  });

  // Complementary audio-triage keys: Up/Down, S (Shortlist), L (Loop), 1/2/3 (Takes), F (Rapid Fire 5x)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableTarget(e.target) || isEditableTarget(document.activeElement)) return;
      if (hasBlockingOverlay()) return;

      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

      if (key === 'ArrowDown') {
        e.preventDefault();
        stepActiveSound(1);
        return;
      }
      if (key === 'ArrowUp') {
        e.preventDefault();
        stepActiveSound(-1);
        return;
      }

      if (!activeSound) return;

      if (key === 's') {
        e.preventDefault();
        toggleShortlist(activeSound.id);
        const wasStarred = shortlistedIds.includes(activeSound.id);
        showAudioToast(
          wasStarred
            ? `Removed "${activeSound.name}" from Shortlist`
            : `Shortlisted "${activeSound.name}"`
        );
        return;
      }

      if (key === 'l') {
        e.preventDefault();
        toggleLoop(activeSound);
        return;
      }

      if (key === 'f') {
        e.preventDefault();
        triggerRapidFire(activeSound);
        return;
      }

      if (key === '1' || key === '2' || key === '3') {
        e.preventDefault();
        const takes = getSoundTakes(activeSound);
        const targetIdx = Number(key) - 1;
        const targetTake = takes[targetIdx];
        if (!targetTake) {
          showAudioToast(
            `${activeSound.name} has ${takes.length} ${takes.length === 1 ? 'take' : 'takes'} — click Another take to add v${targetIdx + 1}`
          );
          return;
        }
        setActiveTakeBySoundId((prev) => ({ ...prev, [activeSound.id]: targetTake }));
        showAudioToast(`Switched ${activeSound.name} to ${targetTake}`);
        if (playingId === activeSound.id && !masterMutedRef.current) {
          const curFrac = clampNumber((progressMap[activeSound.id] ?? 0) / 100, 0, 0.95);
          startSoundPlayback(activeSound, {
            startFrac: curFrac,
            takeOverride: targetTake,
            source: 'manual',
            silentToast: true,
          });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeSound,
    stepActiveSound,
    toggleShortlist,
    shortlistedIds,
    showAudioToast,
    toggleLoop,
    triggerRapidFire,
    getSoundTakes,
    playingId,
    progressMap,
    startSoundPlayback,
  ]);

  // Drag-and-drop & file picker audio upload handler
  const handleAudioFilesUpload = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;
      const validFiles = Array.from(files).filter(isAcceptedAudioFile);
      if (validFiles.length === 0) {
        showAudioToast('Please drop an .mp3, .wav, .ogg, or .m4a audio file.');
        return;
      }

      const defaultCategory: SoundAssetItem['category'] =
        catFilter !== 'All' && catFilter !== 'Shortlist' ? catFilter : 'Combat SFX';

      const createdItems: SoundAssetItem[] = [];
      const createdMeta: Record<string, UploadedSoundMeta> = {};

      validFiles.forEach((file, idx) => {
        const objectUrl = URL.createObjectURL(file);
        objectUrlsRef.current.add(objectUrl);
        const newId = `upload-${activeGame}-${Date.now()}-${idx}`;
        const cleanName = stripFileExtension(file.name);
        const item: SoundAssetItem = {
          id: newId,
          gameId: activeGame,
          name: cleanName,
          purpose: `Uploaded audio preview (${file.name})`,
          category: defaultCategory,
          audioPath: objectUrl,
          lufs: 'Balanced volume',
          version: 'v1',
          freshness: 'up_to_date',
          whereUsed: 'Uploaded preview',
        };
        createdItems.push(item);
        createdMeta[newId] = { fileName: file.name, objectUrl };
      });

      setUploadedSounds((prev) => [...createdItems, ...prev]);
      setUploadedMetaById((prev) => ({ ...prev, ...createdMeta }));

      const primary = createdItems[0];
      if (primary) {
        setSceneFilter('all');
        setCatFilter('All');
        setSearchQuery('');
        setSelectedIds([primary.id]);
        setFocusedSoundId(primary.id);
        setNoteText(`Use uploaded audio "${primary.name}" as reference or replacement in the mix.`);
        setAttachments((prev) => [
          ...prev,
          { name: createdMeta[primary.id].fileName, previewUrl: createdMeta[primary.id].objectUrl },
        ]);
        showAudioToast(
          createdItems.length === 1
            ? `Loaded "${primary.name}" — press Space to play or scrub waveform`
            : `Loaded ${createdItems.length} audio files for preview`
        );
      }
    },
    [activeGame, catFilter, showAudioToast]
  );

  const handleRemoveUploadedSound = useCallback(
    (sndId: string) => {
      if (playingId === sndId) {
        stopAllAudio();
      }
      const meta = uploadedMetaById[sndId];
      if (meta) {
        URL.revokeObjectURL(meta.objectUrl);
        objectUrlsRef.current.delete(meta.objectUrl);
      }
      setUploadedSounds((prev) => prev.filter((s) => s.id !== sndId));
      setUploadedMetaById((prev) => {
        const copy = { ...prev };
        delete copy[sndId];
        return copy;
      });
      setSelectedIds((prev) => prev.filter((id) => id !== sndId));
      setShortlistedIds((prev) => prev.filter((id) => id !== sndId));
      setApprovedIds((prev) => prev.filter((id) => id !== sndId));
    },
    [playingId, stopAllAudio, uploadedMetaById]
  );

  const handleQueueUploadedSound = useCallback(
    (snd: SoundAssetItem) => {
      const meta = uploadedMetaById[snd.id];
      onAddToReviewQueue({
        targetId: snd.id,
        targetName: `${snd.name} (Uploaded audio)`,
        tab: 'sounds',
        note: `Review uploaded audio preview "${meta?.fileName ?? snd.name}" for ${activeProject.name}.`,
        attachments: meta ? [{ name: meta.fileName, previewUrl: meta.objectUrl }] : [],
        action: 'note',
      });
      showAudioToast(`Attached "${snd.name}" to Review Queue`);
    },
    [uploadedMetaById, onAddToReviewQueue, activeProject.name, showAudioToast]
  );

  const handleCardSelect = (e: React.MouseEvent, snd: SoundAssetItem) => {
    setFocusedSoundId(snd.id);
    if (e.shiftKey) {
      setSelectedIds((prev) =>
        prev.includes(snd.id) ? prev.filter((id) => id !== snd.id) : [...prev, snd.id]
      );
    } else {
      setSelectedIds([snd.id]);
      setNoteText(`Refine "${snd.name}" (${snd.whereUsed}) so it sits clearly in the game mix.`);
    }
  };

  const handleToggleCheckbox = (snd: SoundAssetItem) => {
    setFocusedSoundId(snd.id);
    setSelectedIds((prev) =>
      prev.includes(snd.id) ? prev.filter((id) => id !== snd.id) : [...prev, snd.id]
    );
  };

  const handleCardMouseEnter = (snd: SoundAssetItem) => {
    if (!hoverToPlay || masterMutedRef.current || volumePctRef.current === 0) return;
    if (playingId === snd.id && playbackSourceRef.current === 'manual') return;
    if (hoverDelayTimerRef.current) {
      window.clearTimeout(hoverDelayTimerRef.current);
    }
    hoverDelayTimerRef.current = window.setTimeout(() => {
      hoverDelayTimerRef.current = null;
      startSoundPlayback(snd, { source: 'hover', silentToast: true });
    }, 110);
  };

  const handleCardMouseLeave = (snd: SoundAssetItem) => {
    if (hoverDelayTimerRef.current) {
      window.clearTimeout(hoverDelayTimerRef.current);
      hoverDelayTimerRef.current = null;
    }
    if (playbackSourceRef.current === 'hover' && playingId === snd.id) {
      stopAllAudio();
    }
  };

  const handleWaveformPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    snd: SoundAssetItem
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const startFrac = clampNumber((e.clientX - rect.left) / rect.width, 0, 1);
    waveformDragRef.current = {
      soundId: snd.id,
      startX: e.clientX,
      startFrac,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
  };

  const handleWaveformPointerMove = (
    e: React.PointerEvent<HTMLDivElement>,
    snd: SoundAssetItem
  ) => {
    const drag = waveformDragRef.current;
    if (!drag || drag.soundId !== snd.id) return;
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const currFrac = clampNumber((e.clientX - rect.left) / rect.width, 0, 1);
    if (!drag.moved && Math.abs(e.clientX - drag.startX) >= 5) {
      drag.moved = true;
    }
    if (drag.moved) {
      const startFrac = Math.min(drag.startFrac, currFrac);
      const endFrac = Math.max(drag.startFrac, currFrac);
      setAbRegionById((prev) => ({
        ...prev,
        [snd.id]: { startFrac, endFrac },
      }));
    }
  };

  const handleWaveformPointerUp = (
    e: React.PointerEvent<HTMLDivElement>,
    snd: SoundAssetItem
  ) => {
    const drag = waveformDragRef.current;
    if (!drag || drag.soundId !== snd.id) return;
    e.stopPropagation();
    waveformDragRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const endPosFrac =
      rect.width > 0 ? clampNumber((e.clientX - rect.left) / rect.width, 0, 1) : drag.startFrac;

    if (!drag.moved || Math.abs(endPosFrac - drag.startFrac) < 0.03) {
      // Simple click -> scrub immediately
      if (drag.moved) {
        setAbRegionById((prev) => ({ ...prev, [snd.id]: null }));
      }
      seekSoundToFrac(snd, drag.startFrac);
      return;
    }

    const startFrac = Math.min(drag.startFrac, endPosFrac);
    const endFrac = Math.max(drag.startFrac, endPosFrac);
    setAbRegionById((prev) => ({ ...prev, [snd.id]: { startFrac, endFrac } }));
    setFocusedSoundId(snd.id);
    if (playingId === snd.id) {
      seekSoundToFrac(snd, startFrac);
    }
  };

  const handleGenerateAnotherTake = (snd: SoundAssetItem) => {
    if (generatingLabelById[snd.id]) return;
    const currentTakes = getSoundTakes(snd);
    const highestNum = currentTakes.reduce((max, t) => Math.max(max, parseVersionNumber(t)), 1);
    const nextVersion = `v${highestNum + 1}`;

    setFocusedSoundId(snd.id);
    setSelectedIds([snd.id]);
    setGeneratingLabelById((prev) => ({ ...prev, [snd.id]: `Generating ${nextVersion}…` }));

    const takeTimer = window.setTimeout(() => {
      takeGenTimersRef.current = takeGenTimersRef.current.filter((id) => id !== takeTimer);
      setTakesBySoundId((prev) => {
        const list = prev[snd.id] ?? getInitialTakes(snd.version);
        return {
          ...prev,
          [snd.id]: list.includes(nextVersion) ? list : [...list, nextVersion],
        };
      });
      setActiveTakeBySoundId((prev) => ({ ...prev, [snd.id]: nextVersion }));
      setGeneratingLabelById((prev) => {
        const copy = { ...prev };
        delete copy[snd.id];
        return copy;
      });
      showAudioToast(`Ready: ${snd.name} ${nextVersion}`);
    }, 620);
    takeGenTimersRef.current.push(takeTimer);
  };

  const handleGenerateFirstSfx = (targetCategory?: SoundAssetItem['category']) => {
    const category: SoundAssetItem['category'] =
      targetCategory ??
      (catFilter !== 'All' && catFilter !== 'Shortlist' ? catFilter : 'Combat SFX');
    const newId = `gen-${activeGame}-${Date.now()}`;
    const isHoops = activeGame === 'space-hoops';
    const newItem: SoundAssetItem = {
      id: newId,
      gameId: activeGame,
      name:
        category === 'Voice Cast'
          ? isHoops
            ? 'Rook Arena Taunt Line'
            : 'Lantern Keeper Callout'
          : isHoops
            ? 'Zero-G Backboard Clash'
            : 'Torch Ignite Whoosh',
      purpose:
        category === 'Voice Cast'
          ? isHoops
            ? 'Short robot trash-talk line right after a block on Cargo Bay Court'
            : 'Warm narrator callout when a new night wave begins'
          : isHoops
            ? 'Crisp glass-and-steel rim impact for Space Hoops alley-oops'
            : 'Warm flame burst when lighting a new tower brazier',
      category,
      audioPath: '',
      lufs: category === 'Ambience' ? 'Background bed' : 'Balanced volume',
      version: 'v1',
      freshness: 'up_to_date',
      whereUsed:
        sceneFilter !== 'all'
          ? `${sceneFilter} · Live Mix`
          : isHoops
            ? 'Cargo Bay Court · Live Mix'
            : 'Emberfall Pass · Live Mix',
    };
    setGeneratedSounds((prev) => [...prev, newItem]);
    setSelectedIds([newId]);
    setFocusedSoundId(newId);
    setSearchQuery('');
    showAudioToast(`Created "${newItem.name}" — press Space to audition`);
  };

  const handleQueueSound = () => {
    if (!noteText.trim() || selectedSounds.length === 0) return;
    onAddToReviewQueue({
      targetId: selectedSounds[0].id,
      targetName: selectedSounds
        .map((s) => `${s.name} (${getActiveTakeVersion(s)})`)
        .join(', '),
      tab: 'sounds',
      note: noteText.trim(),
      attachments,
      action: 'note',
    });
    setJustQueuedMsg('Added');
    window.setTimeout(() => setJustQueuedMsg(null), 1500);
  };

  const handleRevertSound = () => {
    if (selectedSounds.length === 0) return;
    revertSingleSound(selectedSounds[0]);
  };

  const categories: SoundCatFilter[] = [
    'All',
    'Music',
    'Combat SFX',
    'Ambience',
    'Voice Cast',
    'Shortlist',
  ];

  const getCategoryCount = (cat: SoundCatFilter): number => {
    if (cat === 'All') return sceneFilteredSounds.length;
    if (cat === 'Shortlist') {
      return shortlistedIds.filter((id) => sceneFilteredSounds.some((s) => s.id === id)).length;
    }
    return sceneFilteredSounds.filter((s) => s.category === cat).length;
  };

  const shortlistTotalCount = useMemo(
    () => shortlistedIds.filter((id) => gameSounds.some((s) => s.id === id)).length,
    [shortlistedIds, gameSounds]
  );

  const hasActiveFilter =
    sceneFilter !== 'all' || catFilter !== 'All' || searchQuery.trim().length > 0;

  const railBtnCls = (active: boolean, dimmed = false) =>
    `w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12px] transition-colors cursor-pointer ${
      active
        ? darkMode
          ? 'bg-slate-800 text-white font-medium ring-1 ring-slate-700'
          : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
        : dimmed
          ? darkMode
            ? 'text-slate-500 opacity-65 hover:opacity-100 hover:bg-slate-800/50 hover:text-slate-200'
            : 'text-[#6b7280] opacity-65 hover:opacity-100 hover:bg-white/70 hover:text-[#111827]'
          : darkMode
            ? 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
            : 'text-[#4b5563] hover:bg-white/70 hover:text-[#111827]'
    }`;

  const mutedTextCls = darkMode ? 'text-slate-300' : 'text-[#525c6b]';

  const renderStatusDot = (snd: SoundAssetItem) => {
    const isApproved = approvedIds.includes(snd.id);
    if (isApproved) {
      return (
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10.5px] font-semibold whitespace-nowrap shrink-0 ${
            darkMode
              ? 'bg-emerald-950/70 border-emerald-700/70 text-emerald-300'
              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}
        >
          <CheckCircle2 className="w-3 h-3 shrink-0" />
          <span>Approved</span>
        </span>
      );
    }

    const labelCls = `inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${
      darkMode ? 'text-slate-300' : 'text-[#4b5563]'
    }`;
    if (snd.freshness === 'up_to_date') {
      return (
        <span className={labelCls}>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span>Up to date</span>
        </span>
      );
    }
    if (snd.freshness === 'updating') {
      return (
        <span className={labelCls}>
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
          <span>Updating</span>
        </span>
      );
    }
    return (
      <span className={labelCls}>
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        <span>Needs look</span>
      </span>
    );
  };

  // Context menu items for right-clicked sound card
  const contextMenuItems = useMemo<ContextMenuItem[]>(() => {
    const target = soundMenu.state.target;
    if (!target) return [];
    const isTargetPlaying = playingId === target.id;
    const isTargetShortlisted = shortlistedIds.includes(target.id);
    const isTargetApproved = approvedIds.includes(target.id);
    const activeVer = getActiveTakeVersion(target);

    return [
      {
        id: 'play-pause',
        label: isTargetPlaying ? 'Pause' : 'Play',
        shortcut: 'Space',
        icon: isTargetPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />,
        onSelect: () => togglePlay(target),
      },
      {
        id: 'shortlist',
        label: isTargetShortlisted ? 'Remove from Shortlist' : 'Shortlist',
        shortcut: 'S',
        icon: (
          <Star
            className={`w-3.5 h-3.5 ${isTargetShortlisted ? 'fill-amber-400 text-amber-400' : ''}`}
          />
        ),
        onSelect: () => toggleShortlist(target.id),
      },
      {
        id: 'approve',
        label: isTargetApproved ? 'Remove Approval' : 'Approve',
        shortcut: 'A',
        icon: <CheckCircle2 className="w-3.5 h-3.5" />,
        onSelect: () => approveSound(target),
      },
      {
        id: 'request-change',
        label: 'Request Change',
        shortcut: 'R',
        icon: <MessageSquarePlus className="w-3.5 h-3.5" />,
        onSelect: () => focusRequestChange(target),
      },
      {
        id: 'rapid-fire',
        label: 'Test Rapid Fire 5×',
        shortcut: 'F',
        dividerBefore: true,
        icon: <Zap className="w-3.5 h-3.5" />,
        onSelect: () => triggerRapidFire(target),
      },
      {
        id: 'flip-v1-v2',
        label: 'Flip v1↔v2',
        icon: <ArrowLeftRight className="w-3.5 h-3.5" />,
        onSelect: () => flipTakeV1V2(target),
      },
      {
        id: 'copy-name',
        label: 'Copy Sound Name',
        dividerBefore: true,
        icon: <Copy className="w-3.5 h-3.5" />,
        onSelect: () => handleCopySoundName(target),
      },
      {
        id: 'queue-revert',
        label: activeVer === 'v1' ? 'Queue Revert' : `Queue Revert (${activeVer} → v1)`,
        icon: <RotateCcw className="w-3.5 h-3.5" />,
        onSelect: () => revertSingleSound(target),
      },
    ];
  }, [
    soundMenu.state.target,
    playingId,
    shortlistedIds,
    approvedIds,
    getActiveTakeVersion,
    togglePlay,
    toggleShortlist,
    approveSound,
    focusRequestChange,
    triggerRapidFire,
    flipTakeV1V2,
    handleCopySoundName,
    revertSingleSound,
  ]);

  const activePitchSt = activeSound ? pitchSemitonesById[activeSound.id] ?? 0 : 0;
  const activePitchRate = semitonesToRate(activePitchSt);

  return (
    <div
      className={`flex-1 flex min-h-0 overflow-hidden ${
        darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#f8f9fb] text-[#111827]'
      }`}
    >
      {/* COLLAPSIBLE & RESIZABLE LEFT SIDEBAR (Search -> Scenes / Places -> Categories) */}
      {sidebarOpen && (
        <>
          <aside
            aria-label="Sounds navigation and filters"
            style={{ width: sidebarWidth }}
            className={`shrink-0 border-r flex flex-col p-3 select-none overflow-y-auto ${
              darkMode
                ? 'bg-slate-950 border-slate-800 text-slate-200'
                : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827]'
            }`}
          >
            <div className="space-y-3.5">
              {/* Sidebar Header + Collapse Toggle */}
              <div className="flex items-center justify-between gap-2 px-1">
                <span
                  className={`text-[12px] font-semibold tracking-[-0.01em] ${
                    darkMode ? 'text-slate-200' : 'text-[#111827]'
                  }`}
                >
                  Sounds
                </span>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  title="Collapse sidebar"
                  aria-label="Collapse sidebar"
                  className={`p-1 rounded-md transition-colors cursor-pointer ${
                    darkMode
                      ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                      : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#e5e7eb]/70'
                  }`}
                >
                  <PanelLeftClose className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Top Search Input */}
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-100 focus-within:border-slate-500'
                    : 'bg-white border-[#e5e7eb] text-[#111827] focus-within:border-[#111827]'
                }`}
              >
                <Search className={`w-3.5 h-3.5 shrink-0 ${mutedTextCls}`} />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search sounds..."
                  aria-label="Search sounds"
                  className={`w-full text-[12px] bg-transparent outline-none ${
                    darkMode ? 'placeholder:text-slate-400' : 'placeholder:text-[#6b7280]'
                  }`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear sound search"
                    className={`${mutedTextCls} hover:opacity-100 cursor-pointer`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Section 1: Scenes / Places */}
              <div className="space-y-1">
                <div
                  className={`px-2 text-[11.5px] font-medium ${
                    darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                  }`}
                >
                  Scenes / Places
                </div>
                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => setSceneFilter('all')}
                    className={railBtnCls(sceneFilter === 'all')}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <MapPin className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      <span className="truncate">All scenes</span>
                    </span>
                    <span className={`text-[11px] tabular-nums shrink-0 ${mutedTextCls}`}>
                      {gameSounds.length}
                    </span>
                  </button>

                  {sceneGroups.map((grp) => (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => setSceneFilter(grp.id)}
                      className={railBtnCls(sceneFilter === grp.id)}
                    >
                      <span className="truncate">{grp.label}</span>
                      <span className={`text-[11px] tabular-nums shrink-0 ${mutedTextCls}`}>
                        {grp.count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Clean 1px Hairline Divider */}
              <div className={`h-px ${darkMode ? 'bg-slate-800' : 'bg-[#e5e7eb]'}`} />

              {/* Section 2: Categories */}
              <div className="space-y-1">
                <div
                  className={`px-2 text-[11.5px] font-medium ${
                    darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                  }`}
                >
                  Categories
                </div>
                <div className="space-y-0.5">
                  {categories.map((cat) => {
                    const active = catFilter === cat;
                    const isShortlist = cat === 'Shortlist';
                    const count = getCategoryCount(cat);
                    const isEmptyCategory = cat !== 'All' && count === 0;
                    const label = cat === 'All' ? 'All sounds' : cat;

                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCatFilter(cat)}
                        title={
                          isEmptyCategory
                            ? `No ${cat} tracks in ${activeProject.name} yet`
                            : `Show ${label} (${count})`
                        }
                        className={railBtnCls(active, isEmptyCategory)}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {cat === 'All' && <Layers className="w-3.5 h-3.5 shrink-0 opacity-70" />}
                          {isShortlist && (
                            <Star className="w-3.5 h-3.5 shrink-0 fill-amber-400 text-amber-500" />
                          )}
                          <span className="truncate">{label}</span>
                        </span>
                        <span
                          className={`text-[11px] tabular-nums shrink-0 ${
                            active ? 'opacity-85' : mutedTextCls
                          }`}
                        >
                          {isEmptyCategory ? `(${count})` : count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Clean 1px Hairline Divider */}
              <div className={`h-px ${darkMode ? 'bg-slate-800' : 'bg-[#e5e7eb]'}`} />

              {/* Compact Keyboard Triage Cheat-Sheet */}
              <div
                className={`rounded-lg border p-2.5 space-y-1.5 text-[11px] ${
                  darkMode
                    ? 'bg-slate-900/70 border-slate-800 text-slate-300'
                    : 'bg-white border-[#e5e7eb] text-[#4b5563]'
                }`}
              >
                <div
                  className={`font-semibold text-[11px] ${
                    darkMode ? 'text-slate-200' : 'text-[#111827]'
                  }`}
                >
                  Quick Keys
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10.5px]">
                  <span>
                    <kbd className="font-semibold">Space</kbd> Play
                  </span>
                  <span>
                    <kbd className="font-semibold">↑↓←→</kbd> Step
                  </span>
                  <span>
                    <kbd className="font-semibold">A</kbd> Approve
                  </span>
                  <span>
                    <kbd className="font-semibold">R</kbd> Request
                  </span>
                  <span>
                    <kbd className="font-semibold">S</kbd> Shortlist
                  </span>
                  <span>
                    <kbd className="font-semibold">L</kbd> Loop
                  </span>
                  <span>
                    <kbd className="font-semibold">1/2/3</kbd> Takes
                  </span>
                  <span>
                    <kbd className="font-semibold">F</kbd> Rapid 5×
                  </span>
                </div>
              </div>
            </div>
          </aside>
          <ResizeHandle
            side="right"
            width={sidebarWidth}
            minWidth={180}
            maxWidth={340}
            defaultSize={220}
            onResize={setSidebarWidth}
            darkMode={darkMode}
            ariaLabel="Resize sounds sidebar"
          />
        </>
      )}

      {/* RIGHT MAIN AREA: Top Toolbar + Audition Deck + Sound Cards + Docked Prompt Box */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Top Toolbar: Filters, Shortlist Pill, Hover to Play, Upload, Master Volume */}
        <div
          className={`px-4 py-2 border-b flex items-center justify-between gap-2.5 shrink-0 flex-wrap ${
            darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-[#e5e7eb]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="Expand sounds sidebar"
                aria-label="Expand sounds sidebar"
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer shrink-0 ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 hover:text-white'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#f3f4f6] hover:text-[#111827]'
                }`}
              >
                <PanelLeftOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Filters</span>
              </button>
            )}

            <span
              className={`inline-flex items-center gap-1.5 text-[12.5px] font-semibold ${
                darkMode ? 'text-slate-100' : 'text-[#111827]'
              }`}
            >
              <Waves className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span>Sounds Lab</span>
            </span>

            <span className={`text-[12px] font-medium truncate ${mutedTextCls}`}>
              {filteredSounds.length} {filteredSounds.length === 1 ? 'sound' : 'sounds'}
              {sceneFilter !== 'all' ? ` · ${sceneFilter}` : ''}
              {catFilter !== 'All' ? ` · ${catFilter}` : ''}
            </span>

            {/* Quick Shortlist Filter Pill */}
            <button
              type="button"
              onClick={() => setCatFilter((prev) => (prev === 'Shortlist' ? 'All' : 'Shortlist'))}
              aria-pressed={catFilter === 'Shortlist'}
              title="Toggle Shortlist filter (S to star active sound)"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                catFilter === 'Shortlist'
                  ? darkMode
                    ? 'bg-amber-950/70 border-amber-500/70 text-amber-300'
                    : 'bg-amber-50 border-amber-300 text-amber-800'
                  : darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:text-[#111827]'
              }`}
            >
              <Star
                className={`w-3 h-3 shrink-0 ${
                  catFilter === 'Shortlist' ? 'fill-amber-400 text-amber-400' : 'text-amber-500'
                }`}
              />
              <span>Shortlist</span>
              <span className="tabular-nums opacity-80">({shortlistTotalCount})</span>
            </button>

            {/* Opt-in Hover to Play Toggle Pill */}
            <button
              type="button"
              onClick={() => setHoverToPlay((v) => !v)}
              aria-pressed={hoverToPlay}
              title="Opt-in: hover over any sound card to preview it automatically"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                hoverToPlay
                  ? darkMode
                    ? 'bg-indigo-950/80 border-indigo-500 text-indigo-200'
                    : 'bg-indigo-50 border-indigo-300 text-indigo-800'
                  : darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#4b5563] hover:text-[#111827]'
              }`}
            >
              <MousePointer2 className="w-3 h-3 shrink-0" />
              <span>Hover to Play</span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  hoverToPlay ? 'bg-indigo-500' : darkMode ? 'bg-slate-600' : 'bg-slate-300'
                }`}
              />
            </button>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setSceneFilter('all');
                  setCatFilter('All');
                  setSearchQuery('');
                }}
                className={`text-[11px] font-medium px-2 py-0.5 rounded-md border transition-colors cursor-pointer shrink-0 ${
                  darkMode
                    ? 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                    : 'border-[#e5e7eb] bg-[#f8f9fb] text-[#4b5563] hover:text-[#111827]'
                }`}
              >
                Reset
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {/* Upload Audio Preview Button */}
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              title="Upload .mp3, .wav, .ogg, or .m4a audio for instant waveform preview"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                darkMode
                  ? 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
                  : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827] hover:bg-[#f3f4f6]'
              }`}
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>Upload Audio</span>
            </button>
            <input
              ref={uploadInputRef}
              type="file"
              accept=".mp3,.wav,.ogg,.m4a,audio/mpeg,audio/wav,audio/ogg,audio/mp4"
              multiple
              className="hidden"
              onChange={(e) => {
                handleAudioFilesUpload(e.target.files);
                e.currentTarget.value = '';
              }}
            />

            {/* Local Audio Mute + Volume Control (0–100%) */}
            <div
              className={`flex items-center gap-2 px-2 py-1 rounded-lg border ${
                darkMode
                  ? 'bg-slate-800/80 border-slate-700 text-slate-200'
                  : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827]'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  if (masterMuted && volumePct === 0) {
                    setVolumePct(80);
                  }
                  onToggleMasterMute();
                }}
                aria-pressed={masterMuted}
                title={masterMuted ? 'Unmute Studio audio' : 'Mute Studio audio'}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  masterMuted
                    ? darkMode
                      ? 'border-rose-700/70 bg-rose-950/70 text-rose-200 hover:bg-rose-900/70'
                      : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100/80'
                    : darkMode
                      ? 'border-slate-600 bg-slate-900 text-slate-100 hover:bg-slate-700'
                      : 'border-[#e5e7eb] bg-white text-[#374151] hover:text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                {masterMuted || volumePct === 0 ? (
                  <VolumeX className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{masterMuted ? 'Unmute' : 'Mute'}</span>
              </button>

              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={masterMuted ? 0 : volumePct}
                aria-label="Audio volume"
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setVolumePct(next);
                  if (next > 0 && masterMuted) {
                    onToggleMasterMute();
                  } else if (next === 0 && !masterMuted) {
                    onToggleMasterMute();
                  }
                }}
                className={`w-20 h-1.5 rounded-lg cursor-pointer ${
                  darkMode ? 'accent-rose-400' : 'accent-[#111827]'
                }`}
              />
              <span
                className={`w-8 text-right text-[11px] font-medium tabular-nums ${mutedTextCls}`}
              >
                {masterMuted ? 0 : volumePct}%
              </span>
            </div>
          </div>
        </div>

        {/* Interactive FMOD-style Game-State Audio Mixer Preview (Exploration / Combat / Low HP / Pause + Auto-Ducking) */}
        <GameStateAudioMixer darkMode={darkMode} masterMuted={masterMuted} />

        {/* Wwise / FMOD Voice Budget, -14 LUFS / -6 dB Loudness & Round-Robin Fatigue Audit Matrix */}
        <LoudnessBudgetMatrix
          sounds={gameSounds}
          darkMode={darkMode}
          onQueueNormalize={(summary) =>
            onAddToReviewQueue({
              targetId: `audio-loudness-${activeGame}`,
              targetName: 'Audio Loudness & Round-Robin Audit',
              tab: 'sounds',
              note: summary,
              attachments: [],
              action: 'request-change',
            })
          }
        />

        {/* Active Audition Deck: Pitch/Speed Live Preview, Rapid Fire 5x, Flip v1<->v2, Music-Bed Balance */}
        {activeSound && (
          <div
            className={`px-4 py-2 border-b flex items-center justify-between gap-3 flex-wrap shrink-0 ${
              darkMode
                ? 'bg-slate-900/70 border-slate-800 text-slate-200'
                : 'bg-[#fcfcfd] border-[#e5e7eb] text-[#111827]'
            }`}
          >
            {/* Pitch / Speed Live Preview (-6..+6 st / 0.71x..1.41x) */}
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <span
                className={`inline-flex items-center gap-1 text-[11.5px] font-semibold shrink-0 ${
                  darkMode ? 'text-slate-200' : 'text-[#111827]'
                }`}
              >
                <Sliders className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span>Pitch / Speed</span>
              </span>

              <input
                type="range"
                min={-6}
                max={6}
                step={1}
                value={activePitchSt}
                aria-label={`Pitch and speed for ${activeSound.name}`}
                onChange={(e) => {
                  const nextSt = Number(e.target.value);
                  setPitchSemitonesById((prev) => ({ ...prev, [activeSound.id]: nextSt }));
                }}
                className={`w-24 h-1.5 rounded-lg cursor-pointer ${
                  darkMode ? 'accent-rose-400' : 'accent-[#111827]'
                }`}
              />

              <span
                className={`px-1.5 py-0.5 rounded border text-[10.5px] font-semibold tabular-nums whitespace-nowrap ${
                  activePitchSt !== 0
                    ? darkMode
                      ? 'bg-rose-950/70 border-rose-500/60 text-rose-200'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                    : darkMode
                      ? 'bg-slate-800 border-slate-700 text-slate-200'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                }`}
              >
                {formatSemitones(activePitchSt)} · {activePitchRate.toFixed(2)}x
              </span>

              <div className="hidden sm:inline-flex items-center gap-1">
                {PITCH_PRESETS.map((st) => {
                  const isCurrent = activePitchSt === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        setPitchSemitonesById((prev) => ({ ...prev, [activeSound.id]: st }))
                      }
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium tabular-nums transition-colors cursor-pointer ${
                        isCurrent
                          ? darkMode
                            ? 'bg-rose-600 text-white'
                            : 'bg-[#111827] text-white'
                          : darkMode
                            ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                            : 'bg-[#f3f4f6] text-[#4b5563] hover:bg-[#e5e7eb] hover:text-[#111827]'
                      }`}
                    >
                      {st > 0 ? `+${st}` : st}
                    </button>
                  );
                })}
              </div>

              {activePitchSt !== 0 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setPitchSemitonesById((prev) => ({ ...prev, [activeSound.id]: 0 }))
                    }
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-medium transition-colors cursor-pointer ${
                      darkMode
                        ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                        : 'border-[#e5e7eb] bg-white text-[#374151] hover:bg-[#f3f4f6]'
                    }`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQueuePitch(activeSound)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold transition-colors cursor-pointer ${
                      darkMode
                        ? 'bg-rose-500 hover:bg-rose-600 text-white'
                        : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Queue this pitch</span>
                  </button>
                </>
              )}
            </div>

            {/* Right Audition Controls: Rapid Fire 5x, Flip v1<->v2, Music-Bed Toggle & Balance */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => triggerRapidFire(activeSound)}
                title="Fire 5 rapid overlapping shots with slight pitch variation (F)"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  rapidFireState?.soundId === activeSound.id
                    ? 'bg-rose-500 border-rose-500 text-white'
                    : darkMode
                      ? 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
                      : 'bg-white border-[#e5e7eb] text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {rapidFireState?.soundId === activeSound.id
                    ? `Rapid Fire (${rapidFireState.shot}/5)`
                    : 'Test Rapid Fire (5×)'}
                </span>
                <kbd className="text-[9.5px] opacity-75 ml-0.5">F</kbd>
              </button>

              <button
                type="button"
                onClick={() => {
                  const takes = getSoundTakes(activeSound);
                  const nextTake = takes[Math.floor(Math.random() * takes.length)] ?? activeSound.version;
                  setActiveTakeBySoundId((prev) => ({ ...prev, [activeSound.id]: nextTake }));
                  triggerRapidFire(activeSound);
                  showAudioToast(`Randomizing takes (5×) across ${takes.join('/')} with ±5% pitch/vol`);
                }}
                title="Cycle takes randomly with ±5% pitch & volume variation (FMOD-style anti-repetition check)"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
                    : 'bg-white border-[#e5e7eb] text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                <span>Randomize Takes (5×)</span>
              </button>

              {/* Live Web Audio FX Audition + Reverse + Fade-In/Out + Wave|Spectrum + Peak Status */}
              <div className="w-full pt-1.5 mt-1 border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1 flex-wrap">
                  <span className={`text-[10.5px] font-semibold ${darkMode ? 'text-slate-400' : 'text-[#6b7280]'}`}>
                    Space / FX:
                  </span>
                  {(
                    [
                      { id: 'dry', label: 'Dry' },
                      { id: 'cave', label: 'Cave / Hall' },
                      { id: 'radio', label: 'Radio' },
                      { id: 'underwater', label: 'Underwater' },
                      { id: 'far', label: 'Far' },
                    ] as const
                  ).map((fx) => (
                    <button
                      key={fx.id}
                      type="button"
                      onClick={() => setFxPreset(fx.id)}
                      className={`px-2 py-0.5 rounded-md border text-[10.5px] font-medium cursor-pointer transition-colors ${
                        fxPreset === fx.id
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : darkMode
                          ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                          : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:text-[#111827]'
                      }`}
                    >
                      {fx.label}
                    </button>
                  ))}
                  {fxPreset !== 'dry' && (
                    <button
                      type="button"
                      onClick={() => {
                        const fxNames = {
                          cave: 'Cave / Hall reverb',
                          radio: 'Radio / Walkie filter',
                          underwater: 'Underwater muffled filter',
                          far: 'Far Distance attenuation',
                        };
                        onAddToReviewQueue({
                          targetId: activeSound.id,
                          targetName: activeSound.name,
                          tab: 'sounds',
                          note: `Apply ${fxNames[fxPreset]} feel to "${activeSound.name}"${
                            fadeInSec > 0 || fadeOutSec > 0
                              ? ` (Fade in ${fadeInSec}s, Fade out ${fadeOutSec}s)`
                              : ''
                          }${reverseAudition ? ' (Reversed)' : ''}.`,
                          attachments: [],
                          action: 'request-change',
                        });
                        showAudioToast(`Queued ${fxNames[fxPreset]} for ${activeSound.name}`);
                      }}
                      className="px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-semibold cursor-pointer"
                    >
                      Queue with this FX
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setReverseAudition((v) => !v)}
                    aria-pressed={reverseAudition}
                    title="Audition this audio buffer reversed in memory"
                    className={`px-2 py-0.5 rounded-md border text-[10.5px] font-medium cursor-pointer ${
                      reverseAudition
                        ? 'bg-rose-600 border-rose-500 text-white'
                        : darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-300'
                        : 'bg-white border-[#e5e7eb] text-[#4b5563]'
                    }`}
                  >
                    Reverse
                  </button>

                  <label className="inline-flex items-center gap-1 text-[10.5px]">
                    <span className={darkMode ? 'text-slate-400' : 'text-[#6b7280]'}>In</span>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.1}
                      value={fadeInSec}
                      onChange={(e) => setFadeInSec(Number(e.target.value))}
                      aria-label="Fade in seconds"
                      className="w-12 accent-indigo-500 cursor-pointer"
                    />
                    <span className="tabular-nums w-6">{fadeInSec.toFixed(1)}s</span>
                  </label>
                  <label className="inline-flex items-center gap-1 text-[10.5px]">
                    <span className={darkMode ? 'text-slate-400' : 'text-[#6b7280]'}>Out</span>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.1}
                      value={fadeOutSec}
                      onChange={(e) => setFadeOutSec(Number(e.target.value))}
                      aria-label="Fade out seconds"
                      className="w-12 accent-indigo-500 cursor-pointer"
                    />
                    <span className="tabular-nums w-6">{fadeOutSec.toFixed(1)}s</span>
                  </label>

                  <div
                    className={`inline-flex items-center p-0.5 rounded-md border text-[10.5px] ${
                      darkMode ? 'bg-slate-800 border-slate-700' : 'bg-[#f8f9fb] border-[#e5e7eb]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setWaveViewMode('wave')}
                      className={`px-1.5 py-0.2 rounded cursor-pointer font-medium ${
                        waveViewMode === 'wave'
                          ? darkMode
                            ? 'bg-slate-600 text-white'
                            : 'bg-white text-[#111827] shadow-2xs'
                          : 'opacity-70'
                      }`}
                    >
                      Wave
                    </button>
                    <button
                      type="button"
                      onClick={() => setWaveViewMode('spectrum')}
                      className={`px-1.5 py-0.2 rounded cursor-pointer font-medium ${
                        waveViewMode === 'spectrum'
                          ? darkMode
                            ? 'bg-slate-600 text-white'
                            : 'bg-white text-[#111827] shadow-2xs'
                          : 'opacity-70'
                      }`}
                    >
                      Spectrum
                    </button>
                  </div>

                  {/* Real-Time Plain-English Peak / Clipping Meter */}
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
                      peakStatus === 'clip'
                        ? 'bg-rose-500/20 border-rose-500 text-rose-400'
                        : peakStatus === 'loud'
                        ? 'bg-amber-500/20 border-amber-500 text-amber-400'
                        : peakStatus === 'clean'
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                        : darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-400'
                        : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#6b7280]'
                    }`}
                  >
                    {peakStatus === 'clip'
                      ? 'Too loud — clips'
                      : peakStatus === 'loud'
                      ? 'Loud'
                      : peakStatus === 'clean'
                      ? 'Clean'
                      : 'Meter ready'}
                  </span>
                </div>

                {waveViewMode === 'spectrum' && (
                  <div className="w-full h-10 rounded-lg bg-slate-950/85 border border-slate-800 px-2 py-1.5 flex items-end gap-1">
                    {spectrumBars.map((h, idx) => (
                      <div
                        key={idx}
                        style={{ height: `${Math.max(10, Math.min(100, h))}%` }}
                        className="flex-1 rounded-t bg-gradient-to-t from-indigo-500 via-sky-400 to-emerald-300 transition-[height] duration-75"
                      />
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => flipTakeV1V2(activeSound)}
                title="Instantly flip between v1 and v2 playback at the same timestamp"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
                    : 'bg-white border-[#e5e7eb] text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                <span>Flip v1↔v2</span>
              </button>

              {/* Music-Bed Toggle + Interactive Balance Slider (0%–100%) */}
              <div
                className={`inline-flex items-center gap-2 px-2 py-0.5 rounded-lg border ${
                  playOverMusic
                    ? darkMode
                      ? 'bg-slate-800 border-indigo-500/70 text-slate-100'
                      : 'bg-indigo-50/70 border-indigo-200 text-[#111827]'
                    : darkMode
                      ? 'bg-slate-800/60 border-slate-700 text-slate-300'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#4b5563]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    const next = !playOverMusic;
                    setPlayOverMusic(next);
                    if (playingId === activeSound.id && activeSound.category !== 'Music') {
                      startSoundPlayback(activeSound, {
                        forceMixOverMusic: next,
                        startFrac: clampNumber((progressMap[activeSound.id] ?? 0) / 100, 0, 0.95),
                        source: 'manual',
                        silentToast: true,
                      });
                    }
                  }}
                  aria-pressed={playOverMusic}
                  title="Layer SFX over the game's background music bed"
                  className="inline-flex items-center gap-1 py-0.5 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                >
                  <Music className="w-3 h-3 shrink-0" />
                  <span>Music bed</span>
                </button>

                {playOverMusic && (
                  <>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={musicBedBalancePct}
                      aria-label="Music-bed balance volume"
                      onChange={(e) => setMusicBedBalancePct(Number(e.target.value))}
                      className={`w-16 h-1.5 rounded-lg cursor-pointer ${
                        darkMode ? 'accent-indigo-400' : 'accent-indigo-600'
                      }`}
                    />
                    <span className="w-8 text-right text-[10.5px] font-semibold tabular-nums">
                      {musicBedBalancePct}%
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Subtle Honest Audio Feedback Pill */}
        {audioToast && (
          <div
            role="status"
            aria-live="polite"
            className={`mx-4 mt-2.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-medium flex items-center justify-between gap-2 ${
              darkMode
                ? 'bg-slate-900 border-rose-500/50 text-slate-100'
                : 'bg-rose-50/90 border-rose-200 text-rose-900'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              <span>{audioToast}</span>
            </span>
            <button
              type="button"
              onClick={() => setAudioToast(null)}
              aria-label="Dismiss audio notice"
              className="opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Local Audio Mute Notice if muted */}
        {masterMuted && (
          <div
            className={`mx-4 mt-2.5 px-3 py-2 rounded-xl border text-[12px] flex items-center justify-between ${
              darkMode
                ? 'bg-rose-950/50 border-rose-800/70 text-rose-200'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <span className="flex items-center gap-2 font-medium">
              <VolumeX className={`w-4 h-4 ${darkMode ? 'text-rose-400' : 'text-rose-600'}`} />
              Studio audio is currently muted.
            </span>
            <button
              type="button"
              onClick={() => {
                if (volumePct === 0) setVolumePct(80);
                onToggleMasterMute();
              }}
              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer transition-colors"
            >
              Unmute Audio
            </button>
          </div>
        )}

        {/* Main Content: Audio Drop Zone + Game Sounds Audition Grid + Docked Direction Box */}
        <div className="flex-1 flex p-4 min-h-0 overflow-hidden">
          <div
            className={`flex-1 min-w-0 overflow-y-auto pr-1 space-y-3 ${
              selectedSounds.length > 0 ? 'mr-2' : ''
            }`}
          >
            {/* Compact Drag-and-Drop Audio File Upload Preview Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setUploadDragOver(true);
              }}
              onDragLeave={() => setUploadDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setUploadDragOver(false);
                handleAudioFilesUpload(e.dataTransfer.files);
              }}
              className={`rounded-xl border border-dashed px-3.5 py-2 flex items-center justify-between gap-3 transition-colors ${
                uploadDragOver
                  ? darkMode
                    ? 'bg-indigo-950/40 border-indigo-400 text-indigo-100'
                    : 'bg-indigo-50 border-indigo-500 text-indigo-900'
                  : darkMode
                    ? 'bg-slate-900/50 border-slate-700 text-slate-300'
                    : 'bg-white/80 border-[#d1d5db] text-[#4b5563]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0 text-[11.5px]">
                <Upload className="w-3.5 h-3.5 shrink-0 text-indigo-500" />
                <span className="truncate">
                  Drop <strong className="font-semibold">.mp3, .wav, .ogg, .m4a</strong> here to
                  decode waveform, preview live, or attach to Review Queue
                </span>
              </div>
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer shrink-0 ${
                  darkMode
                    ? 'bg-slate-800 border-slate-600 text-slate-100 hover:bg-slate-700'
                    : 'bg-white border-[#d1d5db] text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                Choose file
              </button>
            </div>

            {filteredSounds.length === 0 ? (
              <div
                className={`h-60 rounded-xl border border-dashed flex flex-col items-center justify-center text-[13px] gap-2.5 px-4 text-center ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-300'
                    : 'bg-white border-[#d1d5db] text-[#525c6b]'
                }`}
              >
                <span className="font-medium">
                  {catFilter === 'Voice Cast'
                    ? `No Voice Cast tracks for ${activeProject.name} yet.`
                    : catFilter === 'Shortlist'
                      ? `No shortlisted sounds in ${activeProject.name} yet — press S on any sound to star it.`
                      : `No ${activeProject.name} sounds match your filter.`}
                </span>
                <div className="flex items-center gap-2 flex-wrap justify-center">
                  <button
                    type="button"
                    onClick={() =>
                      handleGenerateFirstSfx(
                        catFilter !== 'All' && catFilter !== 'Shortlist' ? catFilter : 'Combat SFX'
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold cursor-pointer transition-colors ${
                      darkMode
                        ? 'bg-rose-500 hover:bg-rose-600 text-white'
                        : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {activeGame === 'space-hoops'
                        ? 'Generate first Space Hoops SFX'
                        : `Generate first ${activeProject.name} SFX`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSceneFilter('all');
                      setCatFilter('All');
                      setSearchQuery('');
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer transition-colors ${
                      darkMode
                        ? 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
                        : 'border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f3f4f6]'
                    }`}
                  >
                    Clear filters
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(330px,1fr))] gap-3 pb-3">
                {filteredSounds.map((snd) => {
                  const isSelected = selectedIds.includes(snd.id);
                  const isFocused = activeFocusId === snd.id;
                  const isPlaying = playingId === snd.id;
                  const isShortlisted = shortlistedIds.includes(snd.id);
                  const isLooping = Boolean(loopEnabledById[snd.id]);
                  const abRegion = abRegionById[snd.id] ?? null;
                  const pct = progressMap[snd.id] || 0;
                  const canLayerOverMusic = snd.category !== 'Music';
                  const mixBadge = getPlainMixBadge(snd);
                  const takes = getSoundTakes(snd);
                  const activeTake = getActiveTakeVersion(snd);
                  const generatingText = generatingLabelById[snd.id];
                  const peaks = getSoundPeaks(snd);
                  const durationSec = getSoundDurationSec(snd);
                  const pitchSt = pitchSemitonesById[snd.id] ?? 0;
                  const isUploaded = Boolean(uploadedMetaById[snd.id]);
                  const isRapidFiring = rapidFireState?.soundId === snd.id;

                  const abStartSec = abRegion ? abRegion.startFrac * durationSec : 0;
                  const abEndSec = abRegion ? abRegion.endFrac * durationSec : 0;

                  return (
                    <div
                      key={snd.id}
                      data-sound-card-id={snd.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          'application/x-studio-item',
                          JSON.stringify({
                            targetId: snd.id,
                            targetName: snd.name,
                            tab: 'sounds',
                          })
                        );
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={(e) => handleCardSelect(e, snd)}
                      onContextMenu={(e) => soundMenu.openMenu(e, snd)}
                      onMouseEnter={() => handleCardMouseEnter(snd)}
                      onMouseLeave={() => handleCardMouseLeave(snd)}
                      className={`rounded-xl border p-3.5 transition-colors cursor-pointer space-y-2.5 ${
                        isFocused
                          ? darkMode
                            ? 'bg-slate-900 border-rose-500 ring-2 ring-rose-500 shadow-sm'
                            : 'bg-white border-rose-500 ring-2 ring-rose-500 shadow-xs'
                          : isSelected
                            ? darkMode
                              ? 'bg-slate-900 border-slate-400 ring-1 ring-slate-400'
                              : 'bg-white border-[#111827] ring-1 ring-[#111827] shadow-xs'
                            : darkMode
                              ? 'bg-slate-900 border-slate-800 hover:border-slate-600'
                              : 'bg-white border-[#e5e7eb] hover:border-[#d1d5db]'
                      }`}
                    >
                      {/* Top Row: Checkbox + Title + Take Chips + Status/Approved + Shortlist Star */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <label
                            onClick={(e) => e.stopPropagation()}
                            className="relative mt-0.5 flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleCheckbox(snd)}
                              aria-label={`Select ${snd.name}`}
                              className={`peer appearance-none w-4.5 h-4.5 rounded-[5px] border transition-colors cursor-pointer ${
                                darkMode
                                  ? 'border-slate-500 bg-transparent checked:bg-rose-500 checked:border-rose-500'
                                  : 'border-slate-400 bg-white checked:bg-rose-500 checked:border-rose-500'
                              }`}
                            />
                            <Check className="w-3 h-3 stroke-[2.75] text-white pointer-events-none absolute opacity-0 peer-checked:opacity-100 transition-opacity" />
                          </label>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-nowrap min-w-0">
                              <h3 className="text-[13px] font-semibold truncate">{snd.name}</h3>
                              {/* Selectable Version / Take Chips */}
                              <div className="inline-flex items-center gap-1 shrink-0">
                                {takes.map((ver) => {
                                  const isActiveTake = ver === activeTake;
                                  return (
                                    <button
                                      key={ver}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setActiveTakeBySoundId((prev) => ({
                                          ...prev,
                                          [snd.id]: ver,
                                        }));
                                        setFocusedSoundId(snd.id);
                                      }}
                                      title={`Audition take ${ver}`}
                                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded tabular-nums transition-colors cursor-pointer ${
                                        isActiveTake
                                          ? darkMode
                                            ? 'bg-rose-700 text-white'
                                            : 'bg-[#111827] text-white'
                                          : darkMode
                                            ? 'bg-slate-800 border border-slate-600 text-slate-300 hover:text-white'
                                            : 'bg-[#f3f4f6] border border-[#d1d5db] text-[#374151] hover:text-[#111827]'
                                      }`}
                                    >
                                      {ver}
                                    </button>
                                  );
                                })}
                              </div>
                              {pitchSt !== 0 && (
                                <span
                                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded tabular-nums shrink-0 ${
                                    darkMode
                                      ? 'bg-rose-950/70 text-rose-300'
                                      : 'bg-rose-50 text-rose-700'
                                  }`}
                                >
                                  {formatSemitones(pitchSt)}
                                </span>
                              )}
                            </div>
                            <p className={`text-[11.5px] mt-0.5 line-clamp-1 ${mutedTextCls}`}>
                              {snd.purpose}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {renderStatusDot(snd)}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleShortlist(snd.id);
                            }}
                            title={
                              isShortlisted ? 'Remove from shortlist (S)' : 'Star for shortlist (S)'
                            }
                            aria-label={
                              isShortlisted ? 'Remove from shortlist' : 'Star for shortlist'
                            }
                            aria-pressed={isShortlisted}
                            className={`p-1 rounded-md border transition-colors cursor-pointer ${
                              isShortlisted
                                ? darkMode
                                  ? 'bg-amber-950/60 border-amber-500/60 text-amber-400'
                                  : 'bg-amber-50 border-amber-200 text-amber-500'
                                : darkMode
                                  ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-amber-400'
                                  : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#6b7280] hover:text-amber-500'
                            }`}
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${isShortlisted ? 'fill-amber-400' : ''}`}
                            />
                          </button>
                        </div>
                      </div>

                      {/* Real Decoded Interactive Waveform Deck (Click to Scrub, Drag for A-B) */}
                      <div
                        className={`rounded-xl border p-2.5 space-y-2 ${
                          darkMode
                            ? 'bg-slate-800/80 border-slate-700'
                            : 'bg-[#f8f9fb] border-[#e5e7eb]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              togglePlay(snd);
                            }}
                            title={
                              isPlaying ? 'Pause preview (Space)' : 'Play audio preview (Space)'
                            }
                            aria-label={isPlaying ? `Pause ${snd.name}` : `Play ${snd.name}`}
                            className={`w-8.5 h-8.5 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer shadow-2xs ${
                              isPlaying
                                ? 'bg-rose-500 text-white hover:bg-rose-600'
                                : darkMode
                                  ? 'bg-slate-900 border border-slate-600 text-slate-100 hover:bg-slate-700'
                                  : 'bg-white border border-[#e5e7eb] text-[#111827] hover:border-[#111827]'
                            }`}
                          >
                            {isPlaying ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5 ml-0.5" />
                            )}
                          </button>

                          {/* Interactive 48-Bar Decoded Waveform */}
                          <div
                            role="slider"
                            tabIndex={0}
                            aria-label={`Waveform for ${snd.name}. Click to scrub or drag to select an A to B loop region.`}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={pct}
                            title="Click to scrub · Drag horizontally to select A–B region"
                            onClick={(e) => e.stopPropagation()}
                            onPointerDown={(e) => handleWaveformPointerDown(e, snd)}
                            onPointerMove={(e) => handleWaveformPointerMove(e, snd)}
                            onPointerUp={(e) => handleWaveformPointerUp(e, snd)}
                            onPointerCancel={(e) => handleWaveformPointerUp(e, snd)}
                            className="relative flex-1 h-9 flex items-end gap-[2px] px-1 py-0.5 select-none touch-none cursor-crosshair rounded-md overflow-hidden"
                          >
                            {/* Highlighted A-B Region Overlay */}
                            {abRegion && (
                              <div
                                style={{
                                  left: `${abRegion.startFrac * 100}%`,
                                  width: `${Math.max(2, (abRegion.endFrac - abRegion.startFrac) * 100)}%`,
                                }}
                                className={`pointer-events-none absolute inset-y-0 border-x-2 ${
                                  darkMode
                                    ? 'bg-indigo-500/25 border-indigo-400'
                                    : 'bg-indigo-500/15 border-indigo-500'
                                }`}
                              />
                            )}

                            {/* Playhead Hairline */}
                            {(isPlaying || pct > 0) && (
                              <div
                                style={{ left: `${pct}%` }}
                                className="pointer-events-none absolute inset-y-0 w-[1.5px] bg-rose-500 z-10"
                              />
                            )}

                            {peaks.map((peak, bIdx) => {
                              const barHeight = Math.max(14, Math.round(peak * 100));
                              const barMidFrac = (bIdx + 0.5) / peaks.length;
                              const barPct = barMidFrac * 100;
                              const inAb =
                                abRegion !== null &&
                                barMidFrac >= abRegion.startFrac &&
                                barMidFrac <= abRegion.endFrac;
                              const passed = barPct <= pct && (isPlaying || pct > 0);

                              const barColor = passed
                                ? 'bg-rose-500'
                                : inAb
                                  ? darkMode
                                    ? 'bg-indigo-400'
                                    : 'bg-indigo-500'
                                  : darkMode
                                    ? 'bg-slate-500'
                                    : 'bg-[#cbd5e1]';

                              return (
                                <div
                                  key={bIdx}
                                  style={{ height: `${barHeight}%` }}
                                  className={`relative z-[1] flex-1 rounded-full transition-colors ${barColor}`}
                                />
                              );
                            })}
                          </div>

                          {/* Compact Card Transport Actions: Loop (L), Rapid 5x (F), Flip v1<->v2 */}
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleLoop(snd);
                              }}
                              aria-pressed={isLooping}
                              title={
                                abRegion
                                  ? 'Toggle A–B region loop (L)'
                                  : 'Toggle full clip loop (L)'
                              }
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                isLooping
                                  ? darkMode
                                    ? 'bg-indigo-600 border-indigo-500 text-white'
                                    : 'bg-indigo-600 border-indigo-600 text-white'
                                  : darkMode
                                    ? 'bg-slate-900 border-slate-600 text-slate-300 hover:text-white'
                                    : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:text-[#111827]'
                              }`}
                            >
                              <Repeat className="w-3 h-3" />
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                triggerRapidFire(snd);
                              }}
                              title="Test Rapid Fire 5× (F)"
                              aria-label={`Test Rapid Fire 5x for ${snd.name}`}
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                isRapidFiring
                                  ? 'bg-rose-500 border-rose-500 text-white'
                                  : darkMode
                                    ? 'bg-slate-900 border-slate-600 text-slate-300 hover:text-white'
                                    : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:text-[#111827]'
                              }`}
                            >
                              <Zap className="w-3 h-3" />
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                flipTakeV1V2(snd);
                              }}
                              title="Flip v1↔v2 at current timestamp"
                              aria-label={`Flip v1 and v2 for ${snd.name}`}
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                darkMode
                                  ? 'bg-slate-900 border-slate-600 text-slate-300 hover:text-white'
                                  : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:text-[#111827]'
                              }`}
                            >
                              <ArrowLeftRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {/* Secondary Waveform Strip: A-B Region Controls OR Play Over Music + Duration */}
                        {abRegion ? (
                          <div className="flex items-center justify-between gap-1.5 flex-wrap pt-1 border-t border-black/5 dark:border-white/10">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleLoop(snd);
                                }}
                                aria-pressed={isLooping}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                  isLooping
                                    ? 'bg-indigo-600 border-indigo-600 text-white'
                                    : darkMode
                                      ? 'bg-slate-900 border-slate-600 text-indigo-300 hover:bg-slate-700'
                                      : 'bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-50'
                                }`}
                              >
                                <Repeat className="w-3 h-3" />
                                <span>Loop A–B (L)</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  insertAbRangeIntoPrompt(snd, abRegion);
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold tabular-nums transition-colors cursor-pointer ${
                                  darkMode
                                    ? 'bg-slate-900 border-slate-600 text-slate-100 hover:bg-slate-700'
                                    : 'bg-white border-[#d1d5db] text-[#111827] hover:bg-[#f3f4f6]'
                                }`}
                              >
                                <Plus className="w-3 h-3" />
                                <span>
                                  Insert [{formatTimeSec(abStartSec)}–{formatTimeSec(abEndSec)}]
                                </span>
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setAbRegionById((prev) => ({ ...prev, [snd.id]: null }));
                              }}
                              title="Clear A–B selection"
                              aria-label="Clear A-B selection"
                              className={`p-0.5 rounded transition-colors cursor-pointer ${mutedTextCls} hover:opacity-100`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2 text-[10.5px]">
                            <div className="flex items-center gap-1.5">
                              {canLayerOverMusic && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const next = !playOverMusic;
                                    setPlayOverMusic(next);
                                    if (isPlaying) {
                                      startSoundPlayback(snd, {
                                        forceMixOverMusic: next,
                                        startFrac: clampNumber(pct / 100, 0, 0.95),
                                        source: 'manual',
                                        silentToast: true,
                                      });
                                    }
                                  }}
                                  title={`Layer this sound effect over ${activeProject.name}'s music bed`}
                                  aria-pressed={playOverMusic}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                    playOverMusic
                                      ? darkMode
                                        ? 'bg-white border-white text-slate-900'
                                        : 'bg-[#111827] border-[#111827] text-white'
                                      : darkMode
                                        ? 'bg-slate-900 border-slate-600 text-slate-200 hover:text-white hover:bg-slate-700'
                                        : 'bg-white border-[#e5e7eb] text-[#374151] hover:text-[#111827]'
                                  }`}
                                >
                                  <Music className="w-2.5 h-2.5 shrink-0" />
                                  <span>
                                    {playOverMusic
                                      ? `Over music (${musicBedBalancePct}%)`
                                      : 'Play over music'}
                                  </span>
                                </button>
                              )}
                              <span className={`${mutedTextCls} hidden sm:inline`}>
                                Drag wave for A–B
                              </span>
                            </div>
                            <span className={`tabular-nums font-medium ${mutedTextCls}`}>
                              {formatTimeSec((pct / 100) * durationSec)} /{' '}
                              {formatTimeSec(durationSec)}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Metadata Footer: Human Mix Badge + Where Used + Uploaded/Take Actions */}
                      <div
                        className={`flex items-center justify-between text-[11px] gap-2 ${mutedTextCls}`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0 truncate">
                          {snd.category === 'Voice Cast' ? (
                            <Mic className="w-3 h-3 shrink-0" />
                          ) : snd.category === 'Music' ? (
                            <Waves className="w-3 h-3 shrink-0" />
                          ) : (
                            <Volume2 className="w-3 h-3 shrink-0" />
                          )}
                          <strong
                            className={`font-medium shrink-0 ${
                              darkMode ? 'text-slate-100' : 'text-[#111827]'
                            }`}
                          >
                            {snd.category}
                          </strong>
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-medium shrink-0 ${
                              darkMode
                                ? 'bg-slate-800 border-slate-600 text-slate-200'
                                : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                            }`}
                          >
                            {mixBadge}
                          </span>
                          <span className="truncate">· {snd.whereUsed}</span>
                        </span>

                        <div className="flex items-center gap-1 shrink-0">
                          {isUploaded ? (
                            <>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleQueueUploadedSound(snd);
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                  darkMode
                                    ? 'bg-indigo-950/70 border-indigo-500/60 text-indigo-200 hover:bg-indigo-900/70'
                                    : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                                }`}
                              >
                                <Plus className="w-3 h-3" />
                                <span>Queue upload</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveUploadedSound(snd.id);
                                }}
                                title="Remove uploaded preview"
                                aria-label={`Remove uploaded preview ${snd.name}`}
                                className={`p-1 rounded-md border transition-colors cursor-pointer ${
                                  darkMode
                                    ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-rose-300'
                                    : 'bg-white border-[#e5e7eb] text-[#6b7280] hover:text-rose-600'
                                }`}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={Boolean(generatingText)}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleGenerateAnotherTake(snd);
                              }}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 transition-colors cursor-pointer disabled:opacity-75 ${
                                generatingText
                                  ? darkMode
                                    ? 'bg-rose-950/70 border-rose-500/60 text-rose-200'
                                    : 'bg-rose-50 border-rose-200 text-rose-800'
                                  : darkMode
                                    ? 'bg-slate-800 border-slate-600 text-slate-100 hover:bg-slate-700 hover:border-slate-500'
                                    : 'bg-white border-[#d1d5db] text-[#111827] hover:bg-[#f3f4f6]'
                              }`}
                            >
                              {generatingText ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  <span>{generatingText}</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  <span>Another take</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Universal Selection -> Resizable Docked Floating Prompt Box */}
          {selectedSounds.length > 0 && (
            <>
              <ResizeHandle
                side="left"
                width={rightPanelWidth}
                minWidth={310}
                maxWidth={540}
                defaultSize={360}
                onResize={setRightPanelWidth}
                darkMode={darkMode}
                ariaLabel="Resize sounds direction panel"
              />
              <div
                ref={directionPanelRef}
                style={{ width: rightPanelWidth }}
                className="ml-2 shrink-0 min-h-0 overflow-y-auto [&>aside]:w-full"
              >
                <FloatingPromptBox
                  selectedLabels={selectedSounds.map(
                    (s) => `${s.name} (${getActiveTakeVersion(s)})`
                  )}
                  noteText={noteText}
                  onChangeNoteText={setNoteText}
                  attachments={attachments}
                  onAddAttachment={(att) => setAttachments((prev) => [...prev, att])}
                  onRemoveAttachment={(i) =>
                    setAttachments((prev) => prev.filter((_, idx) => idx !== i))
                  }
                  onAddToQueue={handleQueueSound}
                  canRevert={selectedSounds.some((s) => getActiveTakeVersion(s) !== 'v1')}
                  revertLabel={`Revert ${selectedSounds[0] ? getActiveTakeVersion(selectedSounds[0]) : 'v2'} → v1`}
                  onRevert={handleRevertSound}
                  onClearSelection={() => setSelectedIds([])}
                  variant="docked"
                  darkMode={darkMode}
                  justQueuedMsg={justQueuedMsg}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Right-Click Context Menu */}
      <StudioContextMenu
        open={soundMenu.state.open}
        x={soundMenu.state.x}
        y={soundMenu.state.y}
        title={soundMenu.state.target?.name}
        items={contextMenuItems}
        onClose={soundMenu.closeMenu}
        darkMode={darkMode}
      />
    </div>
  );
};
