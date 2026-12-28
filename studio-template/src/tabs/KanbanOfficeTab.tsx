import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Users,
  X,
  CheckCircle2,
  Circle,
  Flame,
  RotateCcw,
  Plus,
  Pencil,
  SmilePlus,
  Maximize2,
  Minimize2,
  Columns2,
  SlidersHorizontal,
  AlertCircle,
  Check,
  Clock,
  Copy,
  Eye,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  Play,
  Pause,
  Volume2,
  Music,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  History,
  GitCompare,
  Search,
  Inbox,
  Lock,
  Unlock,
  Bell,
  BellOff,
  Sparkles,
  GripVertical,
  CheckSquare,
  Square,
  MessageSquarePlus,
  ArrowRight,
  Zap,
} from 'lucide-react';
import type {
  AbDivergenceCheck,
  GameId,
  InlinePromptSegment,
  KanbanTask,
  OfficeWorker,
  ReviewQueueAction,
  SessionRecapData,
  SoundAssetItem,
} from '../types/studio';
import type { NormalizedStudioDataset } from '../utils/studioAdapters';
import type { AttachedMedia } from '../components/FloatingPromptBox';
import type { StudioTab } from '../components/TopBar';
import { InlineMediaPrompt } from '../components/InlineMediaPrompt';
import { openMediaLightbox } from '../components/MediaLightbox';
import { ResizeHandle } from '../components/ResizeHandle';
import {
  StudioContextMenu,
  useContextMenu,
  type ContextMenuItem,
} from '../components/StudioContextMenu';
import { useReviewTriage } from '../hooks/useReviewTriage';
import { getOriginBadgeMeta, resolveTaskOrigin } from '../utils/originBadges';
import { SpeedTriageModal } from '../components/SpeedTriageModal';
import { BuildMilestonesStrip } from '../components/BuildMilestonesStrip';

interface KanbanOfficeTabProps {
  dataset: NormalizedStudioDataset;
  activeGame: GameId;
  highlightTaskId?: string | null;
  darkMode: boolean;
  onAddToReviewQueue: (entry: {
    targetId?: string;
    targetName: string;
    tab: 'kanban';
    note: string;
    attachments: AttachedMedia[];
    action: ReviewQueueAction;
  }) => void;
  onTriggerUndoToast?: (message: string, undo: () => void) => void;
  onJumpToResult?: (tab: StudioTab, targetId?: string) => void;
  initialInboxOpen?: boolean;
}

const COLUMNS: {
  id: KanbanTask['column'];
  label: string;
  dot: string;
  defaultBadge: string;
  defaultTone: KanbanTask['statusTone'];
}[] = [
  { id: 'queued', label: 'Queued', dot: 'bg-slate-400', defaultBadge: 'Queued', defaultTone: 'neutral' },
  { id: 'in_progress', label: 'In progress', dot: 'bg-blue-500', defaultBadge: 'In progress', defaultTone: 'blue' },
  { id: 'review', label: 'Ready for review', dot: 'bg-amber-500', defaultBadge: 'Ready for review', defaultTone: 'amber' },
  { id: 'done', label: 'Done', dot: 'bg-emerald-500', defaultBadge: 'Approved', defaultTone: 'emerald' },
];

const ROOM_ZONES: {
  id: OfficeWorker['room'];
  label: string;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}[] = [
  { id: 'ceo', label: 'CEO', xPct: 2, yPct: 3, wPct: 38, hPct: 44 },
  { id: 'engineering', label: 'Engineering', xPct: 44, yPct: 3, wPct: 54, hPct: 56 },
  { id: 'lounge', label: 'Lounge', xPct: 2, yPct: 54, wPct: 38, hPct: 43 },
  { id: 'qa', label: 'QA', xPct: 44, yPct: 62, wPct: 54, hPct: 35 },
];

type ProofPassNumber = 1 | 2 | 3;

const PROOF_PASS_META: Record<
  ProofPassNumber,
  { label: string; short: string; filter: string; note: string }
> = {
  1: {
    label: 'Pass 1',
    short: 'Blockout',
    filter: 'brightness(0.91) contrast(0.93) saturate(0.84)',
    note: 'First engine blockout and base light placement',
  },
  2: {
    label: 'Pass 2',
    short: 'Materials',
    filter: 'brightness(0.96) contrast(0.97) saturate(0.94)',
    note: 'Material polish, shadows, and bounce light',
  },
  3: {
    label: 'Pass 3',
    short: 'Final',
    filter: 'none',
    note: 'Latest engine render matched to target frame',
  },
};

type KanbanContextTarget =
  | { kind: 'task'; taskId: string }
  | { kind: 'worker'; workerId: string };

function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return target.closest('[contenteditable="true"], [contenteditable=""]') !== null;
}

function playSoftOfficeChime(ctxRef: React.MutableRefObject<AudioContext | null>): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctxRef.current || ctxRef.current.state === 'closed') {
      ctxRef.current = new AudioCtx();
    }
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const notes = [659.25, 880.0]; // Soft E5 -> A5 chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const start = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.09, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.34);
    });
  } catch {
    // Web Audio unavailable or blocked by autoplay policy
  }
}

/** Strip technical loudness jargon such as "(-14 LUFS)" from any displayed label or bubble. */
function stripAudioJargon(text: string): string {
  return text
    .replace(/\s*\([^)]*LUFS[^)]*\)/gi, '')
    .replace(/\s*-?\d+(?:\.\d+)?\s*LUFS\b/gi, '')
    .replace(/\s*·\s*-?\d+(?:\.\d+)?\s*dB(?:\s*peak)?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

interface DiffZone {
  id: string;
  xPct: number;
  yPct: number;
  rPct: number;
  tone: 'amber' | 'emerald';
  label: string;
}

const FALLBACK_DIFF_ZONES: DiffZone[] = [
  { id: 'z1', xPct: 36, yPct: 44, rPct: 16, tone: 'amber', label: 'Warm lift' },
  { id: 'z2', xPct: 68, yPct: 56, rPct: 14, tone: 'emerald', label: 'Contrast' },
];

/**
 * Live luminance-difference mask + glowing amber/emerald focus rings over changed regions,
 * scaling dynamically with the intensity slider (10..100).
 */
const DiffHeatmapOverlay: React.FC<{
  beforeSrc: string;
  afterSrc: string;
  intensity: number;
}> = ({ beforeSrc, afterSrc, intensity }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zones, setZones] = useState<DiffZone[]>(FALLBACK_DIFF_ZONES);

  useEffect(() => {
    let cancelled = false;
    const imgA = new Image();
    const imgB = new Image();
    imgA.crossOrigin = 'anonymous';
    imgB.crossOrigin = 'anonymous';

    let loaded = 0;
    const onLoad = () => {
      loaded += 1;
      if (loaded < 2 || cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = 320;
      const h = Math.max(
        120,
        Math.round((imgA.naturalHeight / Math.max(1, imgA.naturalWidth)) * w)
      );
      canvas.width = w;
      canvas.height = h;

      const tmpA = document.createElement('canvas');
      tmpA.width = w;
      tmpA.height = h;
      const ctxA = tmpA.getContext('2d');
      ctxA?.drawImage(imgA, 0, 0, w, h);

      const tmpB = document.createElement('canvas');
      tmpB.width = w;
      tmpB.height = h;
      const ctxB = tmpB.getContext('2d');
      ctxB?.drawImage(imgB, 0, 0, w, h);

      if (!ctxA || !ctxB) return;

      try {
        const dataA = ctxA.getImageData(0, 0, w, h).data;
        const dataB = ctxB.getImageData(0, 0, w, h).data;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const out = ctx.createImageData(w, h);

        // Scale threshold & alpha smoothly with intensity (10..100)
        const factor = Math.max(0.1, Math.min(1, intensity / 100));
        const threshold = Math.round(34 - factor * 24); // 32 down to 10

        // Coarse 6x4 grid to detect top changed callout zones
        const cols = 6;
        const rows = 4;
        const cellDiff = new Float32Array(cols * rows);
        const cellWarm = new Float32Array(cols * rows);
        const cellCount = new Float32Array(cols * rows);

        for (let y = 0; y < h; y++) {
          const gy = Math.min(rows - 1, Math.floor((y / h) * rows));
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const dR = dataB[idx] - dataA[idx];
            const dG = dataB[idx + 1] - dataA[idx + 1];
            const dB = dataB[idx + 2] - dataA[idx + 2];
            const lumA = 0.299 * dataA[idx] + 0.587 * dataA[idx + 1] + 0.114 * dataA[idx + 2];
            const lumB = 0.299 * dataB[idx] + 0.587 * dataB[idx + 1] + 0.114 * dataB[idx + 2];
            const diff = (Math.abs(dR) + Math.abs(dG) + Math.abs(dB)) / 3 + Math.abs(lumB - lumA) * 0.45;

            const gx = Math.min(cols - 1, Math.floor((x / w) * cols));
            const cellIdx = gy * cols + gx;
            cellDiff[cellIdx] += diff;
            cellWarm[cellIdx] += dR - dB;
            cellCount[cellIdx] += 1;

            if (diff > threshold) {
              const norm = Math.min(1, (diff - threshold) / 68);
              const isWarmShift = dR >= dB;
              if (isWarmShift) {
                // Crisp amber luminance highlight
                out.data[idx] = 245;
                out.data[idx + 1] = Math.round(158 + (1 - norm) * 45);
                out.data[idx + 2] = 11;
              } else {
                // Crisp emerald contrast shift
                out.data[idx] = 16;
                out.data[idx + 1] = 185;
                out.data[idx + 2] = 129;
              }
              out.data[idx + 3] = Math.min(235, Math.round((55 + norm * 165) * factor));
            } else {
              // Subtle dim veil on unchanged pixels when intensity is high
              out.data[idx] = 15;
              out.data[idx + 1] = 23;
              out.data[idx + 2] = 42;
              out.data[idx + 3] = Math.round(40 * factor);
            }
          }
        }
        ctx.putImageData(out, 0, 0);

        const ranked: { gx: number; gy: number; score: number; warm: number }[] = [];
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const ci = r * cols + c;
            const avg = cellDiff[ci] / Math.max(1, cellCount[ci]);
            if (avg > 8) {
              ranked.push({
                gx: c,
                gy: r,
                score: avg,
                warm: cellWarm[ci] / Math.max(1, cellCount[ci]),
              });
            }
          }
        }
        ranked.sort((a, b) => b.score - a.score);

        const picked: typeof ranked = [];
        for (const item of ranked) {
          if (picked.length >= 3) break;
          const tooClose = picked.some(
            (p) => Math.abs(p.gx - item.gx) <= 1 && Math.abs(p.gy - item.gy) <= 1
          );
          if (!tooClose) picked.push(item);
        }

        if (picked.length > 0 && !cancelled) {
          setZones(
            picked.map((p, i) => ({
              id: `dz-${i}`,
              xPct: Math.round(((p.gx + 0.5) / cols) * 100),
              yPct: Math.round(((p.gy + 0.5) / rows) * 100),
              rPct: i === 0 ? 17 : 13,
              tone: p.warm >= 0 ? 'amber' : 'emerald',
              label: p.warm >= 0 ? 'Warm shift' : 'Contrast',
            }))
          );
        }
      } catch {
        // Fallback if canvas tainted
        if (!cancelled) setZones(FALLBACK_DIFF_ZONES);
      }
    };

    imgA.onload = onLoad;
    imgB.onload = onLoad;
    imgA.src = beforeSrc;
    imgB.src = afterSrc;

    return () => {
      cancelled = true;
    };
  }, [beforeSrc, afterSrc, intensity]);

  const opacityFactor = Math.max(0.25, Math.min(1, intensity / 100));
  const ringScale = 0.85 + (intensity / 100) * 0.25;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      <canvas
        ref={canvasRef}
        style={{ opacity: opacityFactor }}
        className="absolute inset-0 w-full h-full object-contain mix-blend-screen"
      />
      {/* Glowing amber & emerald focus rings + callout markers over changed regions */}
      {zones.map((z, idx) => {
        const isAmber = z.tone === 'amber';
        return (
          <div
            key={z.id}
            style={{
              left: `${z.xPct}%`,
              top: `${z.yPct}%`,
              width: `${z.rPct * 2}%`,
              height: `${z.rPct * 2.4}%`,
              opacity: opacityFactor,
              transform: `translate(-50%, -50%) scale(${ringScale})`,
            }}
            className={`absolute rounded-full border-2 transition-transform duration-150 ${
              isAmber
                ? 'border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.85),inset_0_0_10px_rgba(251,191,36,0.35)]'
                : 'border-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.85),inset_0_0_10px_rgba(52,211,153,0.35)]'
            }`}
          >
            <span
              className={`absolute -top-2.5 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded text-[8.5px] font-bold tracking-tight whitespace-nowrap shadow-sm ${
                isAmber
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-emerald-400 text-slate-950'
              }`}
            >
              {idx + 1} · {z.label}
            </span>
          </div>
        );
      })}
    </div>
  );
};

interface DerivedWorkerView {
  worker: OfficeWorker;
  bubble: string;
  status: OfficeWorker['status'];
  taskId?: string;
}

/**
 * Derive 100% per-game isolated worker speech bubbles and task links directly from the active game's tasks.
 * Never leaks Last Lantern bubbles into Space Hoops (or vice versa).
 */
function buildPerGameWorkerViews(
  workers: OfficeWorker[],
  gameTasks: KanbanTask[],
  activeGame: GameId
): DerivedWorkerView[] {
  const reviewTask = gameTasks.find((t) => t.column === 'review');
  const inProgressTasks = gameTasks.filter((t) => t.column === 'in_progress');
  const queuedTask = gameTasks.find((t) => t.column === 'queued');
  const doneTasks = gameTasks.filter((t) => t.column === 'done');

  const spaceHoopsIdleBubbles = [
    'Reviewing Mech #21 joints...',
    'Polishing Cargo Bay Court...',
    'Tuning dunk rim bounce...',
    'Balancing 1v1 shot arc...',
    '! Mech #21 ready for look',
    'Coffee break · court lights next',
    'Playtesting 1v1 jump blocks...',
    'Checking buzzer & swish SFX...',
  ];

  const lastLanternFallbackBubbles = [
    'Reviewing active build...',
    'Polishing world lighting...',
    'Refining character motion...',
    'Softening shadow pass...',
    'Waiting on boss check...',
    'Coffee break · next task queued',
    'Playtesting wave balance...',
    'Checking game audio mix...',
  ];

  return workers.map((w, idx) => {
    // 1. Find a task in the active game explicitly assigned to this bot (by prefix e.g. "Bot-04")
    const botToken = w.name.split('·')[0].trim().toLowerCase();
    const matchedTask = gameTasks.find((t) =>
      t.agents.some((a) => botToken.includes(a.name.toLowerCase()) || a.name.toLowerCase().includes(botToken))
    );

    // 2. CEO / Boss slot always reflects the top review item or top active item of the active game
    if (w.room === 'ceo') {
      const focusTask = reviewTask ?? inProgressTasks[0] ?? doneTasks[0];
      const bubble = focusTask
        ? focusTask.column === 'review'
          ? `Reviewing ${stripAudioJargon(focusTask.title)}...`
          : `Checking ${stripAudioJargon(focusTask.title)}...`
        : activeGame === 'space-hoops'
          ? 'Reviewing Space Hoops court...'
          : 'Reviewing studio board...';
      return {
        worker: w,
        bubble: stripAudioJargon(bubble),
        status: reviewTask ? 'working' : 'idle',
        taskId: focusTask?.id,
      };
    }

    // 3. If the worker is directly assigned to an active-game task, build bubble directly from that task
    if (matchedTask) {
      const cleanTitle = stripAudioJargon(matchedTask.title);
      if (matchedTask.column === 'review') {
        return {
          worker: w,
          bubble: `! ${cleanTitle} ready`,
          status: 'needs_boss',
          taskId: matchedTask.id,
        };
      }
      if (matchedTask.column === 'in_progress') {
        return {
          worker: w,
          bubble: `Working on ${cleanTitle}...`,
          status: 'working',
          taskId: matchedTask.id,
        };
      }
      if (matchedTask.column === 'queued') {
        return {
          worker: w,
          bubble: `Up next · ${cleanTitle}`,
          status: 'idle',
          taskId: matchedTask.id,
        };
      }
      return {
        worker: w,
        bubble: `Verified ${cleanTitle}`,
        status: w.room === 'qa' ? 'qa' : 'working',
        taskId: matchedTask.id,
      };
    }

    // 4. Lounge worker reflects queued task for this game if one exists
    if (w.room === 'lounge') {
      if (queuedTask) {
        return {
          worker: w,
          bubble: `Coffee break · ${stripAudioJargon(queuedTask.title)}`,
          status: 'idle',
          taskId: queuedTask.id,
        };
      }
      return {
        worker: w,
        bubble:
          activeGame === 'space-hoops'
            ? 'Coffee break · next court prop'
            : 'Coffee break · ready for queue',
        status: 'idle',
        taskId: doneTasks[0]?.id,
      };
    }

    // 5. Fallback strictly scoped to activeGame — NEVER uses w.bubble directly from Last Lantern when on Space Hoops
    const taskFallback =
      gameTasks[idx % Math.max(1, gameTasks.length)] ?? reviewTask ?? doneTasks[0];
    const fallbackBubble =
      activeGame === 'space-hoops'
        ? spaceHoopsIdleBubbles[idx % spaceHoopsIdleBubbles.length]
        : taskFallback
          ? `${w.room === 'qa' ? 'Testing' : 'Polishing'} ${stripAudioJargon(taskFallback.title)}...`
          : lastLanternFallbackBubbles[idx % lastLanternFallbackBubbles.length];

    return {
      worker: w,
      bubble: stripAudioJargon(fallbackBubble),
      status: w.room === 'qa' ? 'qa' : 'working',
      taskId: taskFallback?.id,
    };
  });
}

const AUDIO_PREVIEW_BARS = [34, 62, 86, 48, 92, 68, 80, 52, 74, 90, 58, 42];

interface TaskResultTarget {
  kind: 'audio' | 'visual';
  tab: StudioTab;
  targetId?: string;
  ctaLabel: string;
  previewImage?: string;
  previewCaption: string;
}

function resolveTaskResultTarget(
  task: KanbanTask,
  dataset: NormalizedStudioDataset
): TaskResultTarget {
  const haystack = `${task.id} ${task.title} ${task.agents.map((a) => a.role).join(' ')}`.toLowerCase();
  const gameAssets = dataset.galleryAssets.filter((a) => a.gameId === task.gameId);

  const findAsset = (matcher: (a: (typeof gameAssets)[number]) => boolean) =>
    gameAssets.find(matcher);

  if (
    haystack.includes('audio') ||
    haystack.includes('music') ||
    haystack.includes('sfx') ||
    haystack.includes('sound') ||
    haystack.includes('voice')
  ) {
    return {
      kind: 'audio',
      tab: 'sounds',
      ctaLabel: 'Open in Sounds Lab →',
      previewCaption: 'Play finished tracks right here or open Sounds Lab for full mix controls.',
    };
  }

  if (
    haystack.includes('shot-meter') ||
    haystack.includes('shot meter') ||
    haystack.includes('hud') ||
    haystack.includes('game ui')
  ) {
    return {
      kind: 'visual',
      tab: 'ui-hud',
      targetId: task.id,
      ctaLabel: 'Open in Game UI →',
      previewImage: task.thumbnail || gameAssets[0]?.image,
      previewCaption: 'Interactive HUD & shot-meter overlay preview.',
    };
  }

  if (
    haystack.includes('walk') ||
    haystack.includes('crossover') ||
    haystack.includes('anim') ||
    haystack.includes('mocap') ||
    haystack.includes('cycle')
  ) {
    const matched =
      findAsset((a) => haystack.includes('strawjack') && a.id.includes('strawjack')) ??
      findAsset((a) => haystack.includes('guard') && a.id.includes('guard')) ??
      findAsset((a) => haystack.includes('mech') && a.id.includes('mech'));
    return {
      kind: 'visual',
      tab: 'anim-mocap',
      targetId: matched?.id ?? task.id,
      ctaLabel: 'Open in Animations →',
      previewImage: task.thumbnail || matched?.image,
      previewCaption: 'Inspect motion timing, foot-locking, and live loop playback.',
    };
  }

  if (
    haystack.includes('canvas') ||
    haystack.includes('sketch') ||
    haystack.includes('moodboard') ||
    haystack.includes('concept')
  ) {
    return {
      kind: 'visual',
      tab: 'canvas',
      targetId: task.id,
      ctaLabel: 'View on Canvas →',
      previewImage: task.thumbnail || gameAssets[0]?.image,
      previewCaption: 'View concept spread and annotations on the Ideas Canvas.',
    };
  }

  const matchedAsset =
    findAsset((a) => haystack.includes('marigold') && a.id.includes('marigold')) ??
    findAsset((a) => (haystack.includes('firelight') || haystack.includes('film')) && a.id.includes('keyframe')) ??
    findAsset((a) => haystack.includes('emberfall-map') && a.id.includes('map')) ??
    findAsset((a) => haystack.includes('map') && a.id.includes('map')) ??
    findAsset((a) => haystack.includes('unique') && a.id.includes('unique')) ??
    findAsset((a) => haystack.includes('tower') && a.category === 'towers') ??
    findAsset((a) => (haystack.includes('mech') || haystack.includes('rook')) && a.id === 'sh-mech-v2') ??
    findAsset((a) => haystack.includes('court') && a.id === 'sh-court') ??
    findAsset((a) => haystack.includes('guard') && a.id === 'sh-guard-v2') ??
    findAsset((a) => haystack.includes('ball') && a.id === 'sh-ball') ??
    gameAssets[0];

  return {
    kind: 'visual',
    tab: 'gallery',
    targetId: matchedAsset?.id,
    ctaLabel: 'Inspect in Assets →',
    previewImage: task.proof?.afterImage || task.thumbnail || matchedAsset?.image,
    previewCaption:
      matchedAsset?.purpose || 'Inspect full resolution artwork, versions, and 3D turnaround.',
  };
}

function synthesizeTrackFallback(
  ctx: AudioContext,
  track: SoundAssetItem
): { durationMs: number; stop: () => void } {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.24, now);
  master.connect(ctx.destination);

  const stopFns: (() => void)[] = [];
  const lower = `${track.name} ${track.category} ${track.purpose}`.toLowerCase();

  const playTone = (
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    offset: number,
    dur: number,
    gain: number
  ) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now + offset);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + offset + dur);
    g.gain.setValueAtTime(0.001, now + offset);
    g.gain.linearRampToValueAtTime(gain, now + offset + Math.min(0.03, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(now + offset);
    osc.stop(now + offset + dur + 0.02);
    stopFns.push(() => {
      try {
        osc.stop();
      } catch {
        // already stopped
      }
    });
  };

  let durationMs = 1200;
  if (lower.includes('cannon') || lower.includes('horn') || lower.includes('buzzer')) {
    playTone('triangle', 150, 42, 0, 0.48, 0.9);
    playTone('sawtooth', 98, 38, 0.02, 0.36, 0.35);
    durationMs = 900;
  } else if (lower.includes('ice') || lower.includes('swish')) {
    playTone('sine', 780, 1320, 0, 0.22, 0.45);
    playTone('triangle', 1180, 1680, 0.14, 0.26, 0.35);
    durationMs = 850;
  } else if (track.category === 'Music') {
    [261.6, 329.6, 392.0, 493.9, 523.2].forEach((freq, i) => {
      playTone('triangle', freq, freq, i * 0.2, 0.32, 0.32);
    });
    durationMs = 1500;
  } else {
    playTone('sine', 136, 152, 0, 1.05, 0.3);
    playTone('triangle', 272, 258, 0.12, 0.85, 0.16);
    durationMs = 1300;
  }

  return {
    durationMs,
    stop: () => {
      stopFns.forEach((fn) => fn());
      try {
        master.disconnect();
      } catch {
        // ignore
      }
    },
  };
}

export const KanbanOfficeTab: React.FC<KanbanOfficeTabProps> = ({
  dataset,
  activeGame,
  highlightTaskId,
  darkMode,
  onAddToReviewQueue,
  onTriggerUndoToast,
  onJumpToResult,
  initialInboxOpen = false,
}) => {
  const [tasks, setTasks] = useState<KanbanTask[]>(dataset.tasks);
  const [workers, setWorkers] = useState<OfficeWorker[]>(dataset.officeWorkers);

  const gameTasks = useMemo(
    () => tasks.filter((t) => t.gameId === activeGame),
    [tasks, activeGame]
  );

  const getDefaultTaskId = (g: GameId, list: KanbanTask[]) => {
    const filtered = list.filter((t) => t.gameId === g);
    const marigold = filtered.find((t) => t.title.toLowerCase().includes('marigold'));
    if (marigold) return marigold.id;
    const rev = filtered.find((t) => t.column === 'review');
    return rev?.id ?? filtered[0]?.id ?? null;
  };

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(() =>
    getDefaultTaskId(activeGame, dataset.tasks)
  );
  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(() =>
    getDefaultTaskId(activeGame, dataset.tasks)
  );
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [hoveredTaskId, setHoveredTaskId] = useState<string | null>(null);
  const [drawerWidth, setDrawerWidth] = useState<number>(420);
  const [boardHeightPct, setBoardHeightPct] = useState<number>(54);
  const stackRef = useRef<HTMLDivElement | null>(null);
  const drawerFollowUpWrapRef = useRef<HTMLDivElement | null>(null);
  const inboxTweakInputRef = useRef<HTMLInputElement | null>(null);
  const curtainContainerRef = useRef<HTMLDivElement | null>(null);
  const isDraggingCurtainRef = useRef<boolean>(false);

  // Search & Filter bar state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | KanbanTask['column']>('all');
  const [agentFilter, setAgentFilter] = useState<string | null>(null);
  const [roomFilter, setRoomFilter] = useState<OfficeWorker['room'] | null>(null);

  // Drag-and-drop + Incomplete-steps guard state
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    column: KanbanTask['column'];
    beforeTaskId: string | null;
  } | null>(null);
  const [pendingIncompleteMove, setPendingIncompleteMove] = useState<{
    taskId: string;
    beforeTaskId: string | null;
  } | null>(null);

  // Context menu state for task cards and Pixel Office worker robots
  const {
    state: contextMenuState,
    openMenu: openContextMenu,
    closeMenu: closeContextMenu,
  } = useContextMenu<KanbanContextTarget>();

  // Inline audio preview playback state for audio tasks inside Detail Drawer
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeHtmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeSynthStopRef = useRef<(() => void) | null>(null);
  const audioEndTimerRef = useRef<number | null>(null);

  const stopPreviewAudio = useCallback(() => {
    if (audioEndTimerRef.current !== null) {
      window.clearTimeout(audioEndTimerRef.current);
      audioEndTimerRef.current = null;
    }
    if (activeHtmlAudioRef.current) {
      activeHtmlAudioRef.current.pause();
      activeHtmlAudioRef.current.currentTime = 0;
      activeHtmlAudioRef.current = null;
    }
    if (activeSynthStopRef.current) {
      activeSynthStopRef.current();
      activeSynthStopRef.current = null;
    }
    setPlayingTrackId(null);
  }, []);

  useEffect(() => {
    return () => {
      stopPreviewAudio();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopPreviewAudio]);

  const handleToggleTrackPlay = useCallback(
    (track: SoundAssetItem) => {
      if (playingTrackId === track.id) {
        stopPreviewAudio();
        return;
      }
      stopPreviewAudio();

      const playSynthFallback = () => {
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (!AudioCtx) {
            setPlayingTrackId(null);
            return;
          }
          if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
            audioCtxRef.current = new AudioCtx();
          }
          const ctx = audioCtxRef.current;
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
          }
          const synth = synthesizeTrackFallback(ctx, track);
          activeSynthStopRef.current = synth.stop;
          setPlayingTrackId(track.id);
          audioEndTimerRef.current = window.setTimeout(() => {
            stopPreviewAudio();
          }, synth.durationMs);
        } catch {
          setPlayingTrackId(null);
        }
      };

      if (track.audioPath) {
        const audio = new Audio(track.audioPath);
        activeHtmlAudioRef.current = audio;
        setPlayingTrackId(track.id);
        audio.onended = () => stopPreviewAudio();
        audio.onerror = () => {
          activeHtmlAudioRef.current = null;
          playSynthFallback();
        };
        audio.play().catch(() => {
          activeHtmlAudioRef.current = null;
          playSynthFallback();
        });
      } else {
        playSynthFallback();
      }
    },
    [playingTrackId, stopPreviewAudio]
  );

  // Visual Forensics + Target vs Engine (Pass N) state inside Detail Drawer
  const [compareMode, setCompareMode] = useState<'side_by_side' | 'slider'>('slider');
  const [sliderPct, setSliderPct] = useState<number>(52);
  const [highlightChanges, setHighlightChanges] = useState<boolean>(false);
  const [diffIntensity, setDiffIntensity] = useState<number>(78);
  const [selectedPassByTaskId, setSelectedPassByTaskId] = useState<Record<string, ProofPassNumber>>(
    {}
  );
  const [compareLeftPassByTaskId, setCompareLeftPassByTaskId] = useState<
    Record<string, ProofPassNumber>
  >({});
  const [waitingOnByTaskId, setWaitingOnByTaskId] = useState<Record<string, string>>({});
  const [checklistsByTaskId, setChecklistsByTaskId] = useState<
    Record<string, { id: string; text: string; done: boolean }[]>
  >({});
  const [newStepDraft, setNewStepDraft] = useState<string>('');
  const [speedTriageOpen, setSpeedTriageOpen] = useState<boolean>(false);
  const [stepsLogOpen, setStepsLogOpen] = useState<boolean>(true);
  const [snoozeToast, setSnoozeToast] = useState<string | null>(null);
  const [lockedPassByTaskId, setLockedPassByTaskId] = useState<
    Record<string, ProofPassNumber | null>
  >({});

  // Per-task isolated follow-up drafts keyed strictly by task.id (zero bleed between cards!)
  const [draftsByTaskId, setDraftsByTaskId] = useState<Record<string, InlinePromptSegment[]>>({});
  const [confirmingRevert, setConfirmingRevert] = useState<boolean>(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [wrapUpCopied, setWrapUpCopied] = useState<boolean>(false);

  // Review Inbox Stepper overlay state
  const [inboxOpen, setInboxOpen] = useState<boolean>(initialInboxOpen);
  const [inboxIndex, setInboxIndex] = useState<number>(0);
  const [inboxTweakOpen, setInboxTweakOpen] = useState<boolean>(false);
  const [inboxTweakText, setInboxTweakText] = useState<string>('');

  // Collapsible Last Session Recap (strictly non-intrusive: collapsed by default)
  const [sessionRecapOpen, setSessionRecapOpen] = useState<boolean>(false);

  // Pixel Office interactive controls
  const [officeExpanded, setOfficeExpanded] = useState<boolean>(false);
  const [chimeEnabled, setChimeEnabled] = useState<boolean>(false);
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>(
    dataset.officeWorkers[4]?.id ?? dataset.officeWorkers[0]?.id ?? ''
  );
  const [renamingWorker, setRenamingWorker] = useState<boolean>(false);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [emotePanelOpen, setEmotePanelOpen] = useState<boolean>(false);
  const [workerEmotes, setWorkerEmotes] = useState<Record<string, string>>({});
  const [workerCheers, setWorkerCheers] = useState<Record<string, string>>({});
  const [workerDropPopups, setWorkerDropPopups] = useState<
    Record<string, { imageUrl: string; fileName: string }>
  >({});
  const [dragOverWorkerId, setDragOverWorkerId] = useState<string | null>(null);

  useEffect(() => {
    const nextDefault = getDefaultTaskId(activeGame, tasks);
    setSelectedTaskId(nextDefault);
    setFocusedTaskId(nextDefault);
    setSelectedTaskIds([]);
    setSearchQuery('');
    setStatusFilter('all');
    setAgentFilter(null);
    setRoomFilter(null);
    setPendingIncompleteMove(null);
    setHighlightChanges(false);
    setConfirmingRevert(false);
    setInboxOpen(false);
    setInboxIndex(0);
    setInboxTweakOpen(false);
    setInboxTweakText('');
  }, [activeGame]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (highlightTaskId) {
      setSelectedTaskId(highlightTaskId);
      setFocusedTaskId(highlightTaskId);
    }
  }, [highlightTaskId]);

  const selectedTask = useMemo(
    () => gameTasks.find((t) => t.id === selectedTaskId) ?? null,
    [gameTasks, selectedTaskId]
  );

  // Cleanly reset transient UI confirmation/copy states on every task switch
  useEffect(() => {
    setWrapUpCopied(false);
    setConfirmingRevert(false);
    setActionFeedback(null);
    stopPreviewAudio();
  }, [selectedTask?.id, stopPreviewAudio]);

  const selectedTaskResult = useMemo(
    () => (selectedTask ? resolveTaskResultTarget(selectedTask, dataset) : null),
    [selectedTask, dataset]
  );

  const gameAudioTracks = useMemo(
    () => dataset.sounds.filter((s) => s.gameId === activeGame).slice(0, 4),
    [dataset.sounds, activeGame]
  );

  const activeFollowUpSegments: InlinePromptSegment[] = selectedTask
    ? draftsByTaskId[selectedTask.id] ?? []
    : [];

  const handleChangeFollowUpSegments = (next: InlinePromptSegment[]) => {
    if (!selectedTask) return;
    setDraftsByTaskId((prev) => ({
      ...prev,
      [selectedTask.id]: next,
    }));
  };

  const inProgressTasks = useMemo(
    () => gameTasks.filter((t) => t.column === 'in_progress'),
    [gameTasks]
  );

  const getTaskElapsedMinutes = (task: KanbanTask): number | null => {
    if (task.column !== 'in_progress') return null;
    if (task.id === 'task-emberfall-firelight') return 18;
    if (inProgressTasks[0]?.id === task.id) return 18;
    return null;
  };

  const hasFirstFrameWip = (task: KanbanTask): boolean => {
    if (task.column !== 'in_progress') return false;
    if (task.id === 'task-strawjack-walk') return true;
    const lower = task.title.toLowerCase();
    if (lower.includes('walk') || lower.includes('cycle') || lower.includes('sprite')) {
      return true;
    }
    return inProgressTasks.length > 1 && inProgressTasks[1]?.id === task.id;
  };

  const handleCopyWrapUpNote = (task: KanbanTask) => {
    const note = `Wrap up & checkpoint "${stripAudioJargon(task.title)}": save current progress cleanly, verify what works right now, and leave a short plain-English summary of what remains.`;
    try {
      navigator.clipboard?.writeText(note);
    } catch {
      // Clipboard may be restricted in headless mode
    }
    setWrapUpCopied(true);
    setTimeout(() => setWrapUpCopied(false), 2200);
  };

  const reviewInboxTasks = useMemo(
    () => gameTasks.filter((t) => t.column === 'review'),
    [gameTasks]
  );

  const safeInboxIndex =
    reviewInboxTasks.length > 0 ? Math.min(inboxIndex, reviewInboxTasks.length - 1) : 0;
  const activeInboxTask = reviewInboxTasks[safeInboxIndex] ?? null;

  const selectedWorker = useMemo(
    () => workers.find((w) => w.id === selectedWorkerId) ?? workers[0],
    [workers, selectedWorkerId]
  );

  const workerViews = useMemo(
    () => buildPerGameWorkerViews(workers, gameTasks, activeGame),
    [workers, gameTasks, activeGame]
  );

  // Chime notification when needs_boss count rises while Chime is ON
  const needsBossCount = useMemo(
    () => workerViews.filter((v) => v.status === 'needs_boss').length,
    [workerViews]
  );
  const prevNeedsBossCountRef = useRef<number>(needsBossCount);
  useEffect(() => {
    if (chimeEnabled && needsBossCount > prevNeedsBossCountRef.current) {
      playSoftOfficeChime(audioCtxRef);
    }
    prevNeedsBossCountRef.current = needsBossCount;
  }, [chimeEnabled, needsBossCount]);

  const handleToggleChime = useCallback(() => {
    setChimeEnabled((prev) => {
      const next = !prev;
      if (next) playSoftOfficeChime(audioCtxRef);
      return next;
    });
  }, []);

  // Room -> related task IDs map (driven by workerViews + agent matching + column fallback)
  const roomTaskIdsByRoom = useMemo(() => {
    const map: Record<OfficeWorker['room'], Set<string>> = {
      ceo: new Set<string>(),
      engineering: new Set<string>(),
      lounge: new Set<string>(),
      qa: new Set<string>(),
    };
    workerViews.forEach((view) => {
      const room = view.worker.room;
      if (view.taskId) map[room].add(view.taskId);
      const botToken = view.worker.name.split('·')[0].trim().toLowerCase();
      gameTasks.forEach((t) => {
        if (
          t.agents.some(
            (a) =>
              botToken.includes(a.name.toLowerCase()) ||
              a.name.toLowerCase().includes(botToken)
          )
        ) {
          map[room].add(t.id);
        }
      });
    });
    // Ensure every room always surfaces relevant tasks even if no direct worker link matched
    if (map.ceo.size === 0) {
      gameTasks.filter((t) => t.column === 'review').forEach((t) => map.ceo.add(t.id));
    }
    if (map.engineering.size === 0) {
      gameTasks.filter((t) => t.column === 'in_progress').forEach((t) => map.engineering.add(t.id));
    }
    if (map.lounge.size === 0) {
      gameTasks.filter((t) => t.column === 'queued').forEach((t) => map.lounge.add(t.id));
    }
    if (map.qa.size === 0) {
      gameTasks
        .filter((t) => t.column === 'done' || t.column === 'review')
        .forEach((t) => map.qa.add(t.id));
    }
    return map;
  }, [workerViews, gameTasks]);

  const uniqueAgentNames = useMemo(() => {
    const set = new Set<string>();
    gameTasks.forEach((t) => t.agents.forEach((a) => set.add(a.name)));
    return Array.from(set);
  }, [gameTasks]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || statusFilter !== 'all' || agentFilter || roomFilter
  );

  const clearAllFilters = useCallback(() => {
    setSearchQuery('');
    setStatusFilter('all');
    setAgentFilter(null);
    setRoomFilter(null);
  }, []);

  const filteredGameTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return gameTasks.filter((task) => {
      if (statusFilter !== 'all' && task.column !== statusFilter) return false;
      if (roomFilter && !roomTaskIdsByRoom[roomFilter].has(task.id)) return false;
      if (agentFilter) {
        const af = agentFilter.toLowerCase();
        const matchesAgent = task.agents.some(
          (a) => a.name.toLowerCase().includes(af) || af.includes(a.name.toLowerCase())
        );
        if (!matchesAgent) return false;
      }
      if (q) {
        const hay = [
          stripAudioJargon(task.title),
          stripAudioJargon(task.userPromptQuote),
          ...task.agents.map((a) => `${a.name} ${a.role}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [gameTasks, searchQuery, statusFilter, agentFilter, roomFilter, roomTaskIdsByRoom]);

  // Flat column-ordered list of visible tasks for Linear-style J/K navigation
  const orderedVisibleTasks = useMemo(() => {
    const out: KanbanTask[] = [];
    COLUMNS.forEach((col) => {
      filteredGameTasks.forEach((t) => {
        if (t.column === col.id) out.push(t);
      });
    });
    return out;
  }, [filteredGameTasks]);

  const executeTaskMove = useCallback(
    (
      taskId: string,
      targetColumn: KanbanTask['column'],
      beforeTaskId: string | null,
      forceCompleteSteps = false
    ) => {
      const colMeta = COLUMNS.find((c) => c.id === targetColumn);
      if (!colMeta) return;
      let prevSnapshot: KanbanTask[] | null = null;
      let movedTitle = '';
      let columnChanged = false;

      setTasks((prev) => {
        const moving = prev.find((t) => t.id === taskId);
        if (!moving) return prev;
        prevSnapshot = prev.map((t) => ({ ...t, steps: t.steps.map((s) => ({ ...s })) }));
        movedTitle = stripAudioJargon(moving.title);
        columnChanged = moving.column !== targetColumn;

        const updated: KanbanTask = {
          ...moving,
          column: targetColumn,
          statusBadge: columnChanged ? colMeta.defaultBadge : moving.statusBadge,
          statusTone: columnChanged ? colMeta.defaultTone : moving.statusTone,
          steps:
            targetColumn === 'done' && forceCompleteSteps
              ? moving.steps.map((s) => ({ ...s, done: true, active: false }))
              : moving.steps,
        };

        const without = prev.filter((t) => t.id !== taskId);
        if (beforeTaskId) {
          const insertIdx = without.findIndex((t) => t.id === beforeTaskId);
          if (insertIdx >= 0) {
            return [...without.slice(0, insertIdx), updated, ...without.slice(insertIdx)];
          }
        }
        return [...without, updated];
      });

      if (prevSnapshot && movedTitle) {
        const restore = prevSnapshot;
        const msg = columnChanged
          ? `Moved "${movedTitle}" to ${colMeta.label}`
          : `Reordered "${movedTitle}"`;
        onTriggerUndoToast?.(msg, () => {
          setTasks(restore);
        });
      }
    },
    [onTriggerUndoToast]
  );

  const requestMoveTask = useCallback(
    (taskId: string, targetColumn: KanbanTask['column'], beforeTaskId: string | null = null) => {
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;
      if (
        targetColumn === 'done' &&
        task.column !== 'done' &&
        task.steps.some((s) => !s.done)
      ) {
        setPendingIncompleteMove({ taskId, beforeTaskId });
        return;
      }
      executeTaskMove(taskId, targetColumn, beforeTaskId, targetColumn === 'done');
    },
    [tasks, executeTaskMove]
  );

  const confirmPendingIncompleteMove = useCallback(() => {
    if (!pendingIncompleteMove) return;
    const { taskId, beforeTaskId } = pendingIncompleteMove;
    setPendingIncompleteMove(null);
    executeTaskMove(taskId, 'done', beforeTaskId, true);
  }, [pendingIncompleteMove, executeTaskMove]);

  const toggleTaskSelection = useCallback((taskId: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  }, []);

  const handleApproveTask = useCallback(
    (task: KanbanTask) => {
      if (task.column === 'queued' || task.column === 'in_progress') return;
      const prevSnapshot: KanbanTask = {
        ...task,
        steps: task.steps.map((s) => ({ ...s })),
      };
      setTasks((prev) =>
        prev.map((t) =>
          t.id === task.id
            ? {
                ...t,
                column: 'done',
                statusBadge: 'Approved',
                statusTone: 'emerald',
                steps: t.steps.map((s) => ({ ...s, done: true, active: false })),
              }
            : t
        )
      );
      setActionFeedback('Approved and moved to Done');
      setTimeout(() => setActionFeedback(null), 2200);
      onTriggerUndoToast?.(`Approved "${stripAudioJargon(task.title)}"`, () => {
        setTasks((prev) => prev.map((t) => (t.id === prevSnapshot.id ? prevSnapshot : t)));
      });
    },
    [onTriggerUndoToast]
  );

  const handleBulkMoveToDone = useCallback(() => {
    if (selectedTaskIds.length === 0) return;
    const idSet = new Set(selectedTaskIds);
    const snapshot = tasks.map((t) => ({ ...t, steps: t.steps.map((s) => ({ ...s })) }));
    setTasks((prev) =>
      prev.map((t) =>
        idSet.has(t.id)
          ? {
              ...t,
              column: 'done',
              statusBadge: 'Approved',
              statusTone: 'emerald',
              steps: t.steps.map((s) => ({ ...s, done: true, active: false })),
            }
          : t
      )
    );
    const count = selectedTaskIds.length;
    setSelectedTaskIds([]);
    onTriggerUndoToast?.(`Moved ${count} tasks to Done`, () => {
      setTasks(snapshot);
    });
  }, [selectedTaskIds, tasks, onTriggerUndoToast]);

  const handleBulkRequestChanges = useCallback(() => {
    if (selectedTaskIds.length === 0) return;
    const picked = gameTasks.filter((t) => selectedTaskIds.includes(t.id));
    picked.forEach((t) => {
      onAddToReviewQueue({
        targetId: t.id,
        targetName: stripAudioJargon(t.title),
        tab: 'kanban',
        note: `Request changes on "${stripAudioJargon(t.title)}"`,
        attachments: t.proof?.afterImage
          ? [{ name: `${t.id}-proof.webp`, previewUrl: t.proof.afterImage }]
          : [],
        action: 'request-change',
      });
    });
    setSelectedTaskIds([]);
    setActionFeedback(`Queued change requests for ${picked.length} tasks`);
    setTimeout(() => setActionFeedback(null), 2400);
  }, [selectedTaskIds, gameTasks, onAddToReviewQueue]);

  const focusDrawerRequestChange = useCallback((task: KanbanTask) => {
    setSelectedTaskId(task.id);
    setFocusedTaskId(task.id);
    window.setTimeout(() => {
      const container = drawerFollowUpWrapRef.current;
      if (!container) return;
      const editable = container.querySelector<HTMLElement>(
        'textarea, input, [contenteditable="true"]'
      );
      editable?.focus();
    }, 40);
  }, []);

  const handleJumpTaskResult = useCallback(
    (task: KanbanTask) => {
      const target = resolveTaskResultTarget(task, dataset);
      onJumpToResult?.(target.tab, target.targetId);
    },
    [dataset, onJumpToResult]
  );

  // Active review task for Stage 1A useReviewTriage (Review Inbox OR focused/selected review card)
  const focusedBoardTask = useMemo(
    () =>
      orderedVisibleTasks.find((t) => t.id === focusedTaskId) ??
      (selectedTask && orderedVisibleTasks.some((t) => t.id === selectedTask.id)
        ? selectedTask
        : null),
    [orderedVisibleTasks, focusedTaskId, selectedTask]
  );

  const activeTriageReviewTask = useMemo(() => {
    if (inboxOpen) return activeInboxTask;
    if (focusedBoardTask?.column === 'review') return focusedBoardTask;
    if (selectedTask?.column === 'review') return selectedTask;
    return null;
  }, [inboxOpen, activeInboxTask, focusedBoardTask, selectedTask]);

  useReviewTriage({
    enabled: !renamingWorker && !confirmingRevert && (inboxOpen || Boolean(activeTriageReviewTask)),
    onApprove: () => {
      if (!activeTriageReviewTask) return;
      handleApproveTask(activeTriageReviewTask);
      if (inboxOpen) {
        setInboxTweakOpen(false);
        setInboxTweakText('');
      }
    },
    onRequestChange: () => {
      if (!activeTriageReviewTask) return;
      if (inboxOpen) {
        setInboxTweakOpen(true);
        window.setTimeout(() => inboxTweakInputRef.current?.focus(), 20);
      } else {
        focusDrawerRequestChange(activeTriageReviewTask);
      }
    },
    onNext: () => {
      if (reviewInboxTasks.length <= 1) return;
      if (inboxOpen) {
        setInboxIndex((i) => (i + 1) % reviewInboxTasks.length);
        setInboxTweakOpen(false);
        setInboxTweakText('');
      } else if (activeTriageReviewTask) {
        const curIdx = reviewInboxTasks.findIndex((t) => t.id === activeTriageReviewTask.id);
        const nextTask = reviewInboxTasks[(curIdx + 1) % reviewInboxTasks.length];
        if (nextTask) {
          setFocusedTaskId(nextTask.id);
          setSelectedTaskId(nextTask.id);
        }
      }
    },
    onPrev: () => {
      if (reviewInboxTasks.length <= 1) return;
      if (inboxOpen) {
        setInboxIndex((i) => (i - 1 + reviewInboxTasks.length) % reviewInboxTasks.length);
        setInboxTweakOpen(false);
        setInboxTweakText('');
      } else if (activeTriageReviewTask) {
        const curIdx = reviewInboxTasks.findIndex((t) => t.id === activeTriageReviewTask.id);
        const prevTask =
          reviewInboxTasks[(curIdx - 1 + reviewInboxTasks.length) % reviewInboxTasks.length];
        if (prevTask) {
          setFocusedTaskId(prevTask.id);
          setSelectedTaskId(prevTask.id);
        }
      }
    },
    onQuickLook: () => {
      if (!activeTriageReviewTask) return;
      const src = activeTriageReviewTask.proof?.afterImage || activeTriageReviewTask.thumbnail;
      if (src) {
        openMediaLightbox({
          src,
          title: stripAudioJargon(activeTriageReviewTask.title),
          subtitle: stripAudioJargon(activeTriageReviewTask.codexReplySummary),
        });
      }
    },
  });

  // Linear-style keyboard navigation (I, J, K, Enter, X, O, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableEventTarget(e.target) || isEditableEventTarget(document.activeElement)) {
        if (e.key === 'Escape' && inboxTweakOpen) {
          setInboxTweakOpen(false);
        }
        return;
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"], [role="menu"]')) {
        return;
      }

      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

      if (key === 'i') {
        e.preventDefault();
        setInboxOpen((prev) => {
          const next = !prev;
          if (next) {
            setInboxIndex(0);
            setInboxTweakOpen(false);
            setInboxTweakText('');
          }
          return next;
        });
        return;
      }

      if (key === 'o') {
        const target = inboxOpen ? activeInboxTask : focusedBoardTask ?? selectedTask;
        if (target) {
          e.preventDefault();
          handleJumpTaskResult(target);
        }
        return;
      }

      if (key === 's' && inboxOpen && activeInboxTask) {
        e.preventDefault();
        setTasks((prev) => {
          const idx = prev.findIndex((t) => t.id === activeInboxTask.id);
          if (idx === -1) return prev;
          const next = [...prev];
          const [moved] = next.splice(idx, 1);
          next.push(moved);
          return next;
        });
        setInboxTweakOpen(false);
        setInboxTweakText('');
        setSnoozeToast(`Snoozed "${stripAudioJargon(activeInboxTask.title)}" to end of inbox`);
        window.setTimeout(() => setSnoozeToast(null), 1800);
        return;
      }

      if (key === 'Escape') {
        if (inboxTweakOpen) {
          setInboxTweakOpen(false);
        } else if (inboxOpen) {
          setInboxOpen(false);
        } else if (pendingIncompleteMove) {
          setPendingIncompleteMove(null);
        } else if (selectedTaskIds.length > 0) {
          setSelectedTaskIds([]);
        }
        return;
      }

      if (inboxOpen) return;

      if (key === 'j' || key === 'k') {
        if (orderedVisibleTasks.length === 0) return;
        e.preventDefault();
        const curIdx = orderedVisibleTasks.findIndex((t) => t.id === focusedTaskId);
        let nextIdx: number;
        if (curIdx === -1) {
          nextIdx = key === 'j' ? 0 : orderedVisibleTasks.length - 1;
        } else {
          nextIdx =
            key === 'j'
              ? (curIdx + 1) % orderedVisibleTasks.length
              : (curIdx - 1 + orderedVisibleTasks.length) % orderedVisibleTasks.length;
        }
        setFocusedTaskId(orderedVisibleTasks[nextIdx].id);
        return;
      }

      if (key === 'Enter' && focusedTaskId) {
        const target = orderedVisibleTasks.find((t) => t.id === focusedTaskId);
        if (target) {
          e.preventDefault();
          setSelectedTaskId(target.id);
        }
        return;
      }

      if (key === 'x' && focusedTaskId) {
        if (orderedVisibleTasks.some((t) => t.id === focusedTaskId)) {
          e.preventDefault();
          toggleTaskSelection(focusedTaskId);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    inboxOpen,
    inboxTweakOpen,
    activeInboxTask,
    focusedBoardTask,
    selectedTask,
    focusedTaskId,
    orderedVisibleTasks,
    pendingIncompleteMove,
    selectedTaskIds.length,
    handleJumpTaskResult,
    toggleTaskSelection,
  ]);

  const handleSubmitInboxTweak = (task: KanbanTask) => {
    const note = inboxTweakText.trim();
    if (!note) return;
    onAddToReviewQueue({
      targetId: task.id,
      targetName: stripAudioJargon(task.title),
      tab: 'kanban',
      note,
      attachments: task.proof?.afterImage
        ? [{ name: `${task.id}-proof.webp`, previewUrl: task.proof.afterImage }]
        : [],
      action: 'request-change',
    });
    setInboxTweakText('');
    setInboxTweakOpen(false);
    setActionFeedback('Change request added to queue');
    setTimeout(() => setActionFeedback(null), 2200);
  };

  const hasFollowUpContent = activeFollowUpSegments.some(
    (s) => (s.type === 'text' && (s.text || '').trim().length > 0) || s.type === 'media'
  );

  const handleQueueFollowUp = (task: KanbanTask, isRevert = false) => {
    const taskSegments = draftsByTaskId[task.id] ?? [];
    const serialized = taskSegments
      .map((s) => (s.type === 'media' ? `[${s.mediaName}]` : s.text || ''))
      .join('')
      .trim();
    const cleanTitle = stripAudioJargon(task.title);
    const note = isRevert
      ? `Revert "${cleanTitle}" back to the Before version.`
      : serialized || `Follow up on "${cleanTitle}"`;
    const segAttachments: AttachedMedia[] = taskSegments
      .filter((s) => s.type === 'media' && s.mediaName)
      .map((s) => ({ name: s.mediaName!, previewUrl: s.mediaUrl }));

    onAddToReviewQueue({
      targetId: task.id,
      targetName: isRevert ? `${cleanTitle} (Revert)` : cleanTitle,
      tab: 'kanban',
      note,
      attachments:
        segAttachments.length > 0
          ? segAttachments
          : task.proof?.afterImage
            ? [{ name: `${task.id}-proof.webp`, previewUrl: task.proof.afterImage }]
            : [],
      action: isRevert ? 'revert' : 'note',
    });
    setDraftsByTaskId((prev) => ({ ...prev, [task.id]: [] }));
    setConfirmingRevert(false);
    setActionFeedback(isRevert ? 'Revert queued' : 'Added to Review Queue');
    setTimeout(() => setActionFeedback(null), 2200);
  };

  const handleTriggerWorkerCheer = useCallback((workerId: string) => {
    const cheers = ['Let’s go!', 'Nice!', 'Locked in!', 'GG!'];
    const msg = cheers[Math.floor(Math.random() * cheers.length)];
    setWorkerCheers((prev) => ({ ...prev, [workerId]: msg }));
    window.setTimeout(() => {
      setWorkerCheers((prev) => {
        if (!prev[workerId]) return prev;
        const copy = { ...prev };
        delete copy[workerId];
        return copy;
      });
    }, 3200);
  }, []);

  const handleDropEmoteOnWorker = (workerId: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const imageUrl = reader.result;
        setWorkerEmotes((prev) => ({ ...prev, [workerId]: imageUrl }));
        setWorkerDropPopups((prev) => ({
          ...prev,
          [workerId]: { imageUrl, fileName: file.name || 'visual-ref.png' },
        }));
        window.setTimeout(() => {
          setWorkerDropPopups((prev) => {
            if (prev[workerId]?.imageUrl !== imageUrl) return prev;
            const copy = { ...prev };
            delete copy[workerId];
            return copy;
          });
        }, 9000);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleQueueWorkerVisualDirection = useCallback(
    (worker: OfficeWorker, imageUrl: string, fileName: string) => {
      const view = workerViews.find((v) => v.worker.id === worker.id);
      const linkedTask = view?.taskId ? gameTasks.find((t) => t.id === view.taskId) : null;
      onAddToReviewQueue({
        targetId: linkedTask?.id ?? worker.id,
        targetName: linkedTask ? stripAudioJargon(linkedTask.title) : worker.name,
        tab: 'kanban',
        note: `Visual direction dropped onto ${worker.name}: match look from "${fileName}".`,
        attachments: [{ name: fileName, previewUrl: imageUrl }],
        action: 'note',
      });
      setWorkerDropPopups((prev) => {
        const copy = { ...prev };
        delete copy[worker.id];
        return copy;
      });
      handleTriggerWorkerCheer(worker.id);
    },
    [workerViews, gameTasks, onAddToReviewQueue, handleTriggerWorkerCheer]
  );

  // Target vs Engine (Pass N) lock toggle with Undo toast
  const handleTogglePassLock = useCallback(
    (task: KanbanTask, passNum: ProofPassNumber) => {
      const prevLocked = lockedPassByTaskId[task.id] ?? null;
      const nextLocked: ProofPassNumber | null = prevLocked === passNum ? null : passNum;
      setLockedPassByTaskId((prev) => ({ ...prev, [task.id]: nextLocked }));
      const cleanTitle = stripAudioJargon(task.title);
      onTriggerUndoToast?.(
        nextLocked
          ? `Locked Engine Pass ${nextLocked} for "${cleanTitle}"`
          : `Unlocked visual pass for "${cleanTitle}"`,
        () => {
          setLockedPassByTaskId((prev) => ({ ...prev, [task.id]: prevLocked }));
        }
      );
    },
    [lockedPassByTaskId, onTriggerUndoToast]
  );

  const updateCurtainFromClientX = useCallback((clientX: number) => {
    const el = curtainContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.round(Math.max(5, Math.min(95, ((clientX - rect.left) / rect.width) * 100)));
    setSliderPct(pct);
  }, []);

  // Context menu items for right-click on Kanban task cards & Pixel Office worker robots
  const contextMenuTitle = useMemo(() => {
    const target = contextMenuState.target;
    if (!target) return undefined;
    if (target.kind === 'task') {
      const task = gameTasks.find((t) => t.id === target.taskId);
      return task ? stripAudioJargon(task.title) : 'Task actions';
    }
    const worker = workers.find((w) => w.id === target.workerId);
    return worker ? worker.name : 'Worker actions';
  }, [contextMenuState.target, gameTasks, workers]);

  const contextMenuItems = useMemo<ContextMenuItem[]>(() => {
    const target = contextMenuState.target;
    if (!target) return [];

    if (target.kind === 'task') {
      const task = gameTasks.find((t) => t.id === target.taskId);
      if (!task) return [];
      const isMultiSelected = selectedTaskIds.includes(task.id);
      const items: ContextMenuItem[] = [
        {
          id: 'open-details',
          label: 'Open Details',
          shortcut: 'Enter',
          icon: <Eye className="w-3.5 h-3.5" />,
          onSelect: () => {
            setSelectedTaskId(task.id);
            setFocusedTaskId(task.id);
          },
        },
        {
          id: 'approve-done',
          label: 'Approve & Move to Done',
          shortcut: 'A',
          icon: <Check className="w-3.5 h-3.5" />,
          disabled: task.column === 'done',
          onSelect: () => {
            if (task.column === 'review') {
              handleApproveTask(task);
            } else {
              requestMoveTask(task.id, 'done', null);
            }
          },
        },
        {
          id: 'request-change',
          label: 'Request Change',
          shortcut: 'R',
          icon: <MessageSquarePlus className="w-3.5 h-3.5" />,
          onSelect: () => focusDrawerRequestChange(task),
        },
        {
          id: 'open-result',
          label: 'Open Result Tab',
          shortcut: 'O',
          icon: <ArrowUpRight className="w-3.5 h-3.5" />,
          onSelect: () => handleJumpTaskResult(task),
        },
        {
          id: 'toggle-select',
          label: isMultiSelected ? 'Remove from Selection' : 'Toggle Select',
          shortcut: 'X',
          icon: isMultiSelected ? (
            <CheckSquare className="w-3.5 h-3.5" />
          ) : (
            <Square className="w-3.5 h-3.5" />
          ),
          onSelect: () => toggleTaskSelection(task.id),
        },
        ...COLUMNS.map((col, idx) => ({
          id: `move-${col.id}`,
          label: `Move to ${col.label}`,
          icon: <ArrowRight className="w-3.5 h-3.5" />,
          disabled: task.column === col.id,
          dividerBefore: idx === 0,
          sectionLabel: idx === 0 ? 'Move to Column' : undefined,
          onSelect: () => requestMoveTask(task.id, col.id, null),
        })),
        {
          id: 'queue-revert',
          label: 'Queue Revert',
          icon: <RotateCcw className="w-3.5 h-3.5" />,
          danger: true,
          dividerBefore: true,
          onSelect: () => handleQueueFollowUp(task, true),
        },
      ];
      return items;
    }

    const worker = workers.find((w) => w.id === target.workerId);
    if (!worker) return [];
    const botToken = worker.name.split('·')[0].trim();
    const roomLabel = ROOM_ZONES.find((r) => r.id === worker.room)?.label ?? worker.room;
    const view = workerViews.find((v) => v.worker.id === worker.id);
    const linkedTask = view?.taskId ? gameTasks.find((t) => t.id === view.taskId) : null;

    return [
      {
        id: 'filter-worker',
        label: `Filter Tasks by ${botToken}`,
        icon: <Search className="w-3.5 h-3.5" />,
        onSelect: () => {
          setAgentFilter((prev) => (prev === botToken ? null : botToken));
          setRoomFilter(null);
        },
      },
      {
        id: 'send-quick-note',
        label: 'Send Quick Note to Queue',
        icon: <MessageSquarePlus className="w-3.5 h-3.5" />,
        onSelect: () => {
          onAddToReviewQueue({
            targetId: linkedTask?.id ?? worker.id,
            targetName: linkedTask ? stripAudioJargon(linkedTask.title) : worker.name,
            tab: 'kanban',
            note: `Quick check-in for ${worker.name}: share latest visual update when ready.`,
            attachments: [],
            action: 'note',
          });
          setActionFeedback(`Note queued for ${worker.name}`);
          setTimeout(() => setActionFeedback(null), 2200);
        },
      },
      {
        id: 'trigger-cheer',
        label: 'Trigger Cheer Emote',
        icon: <Sparkles className="w-3.5 h-3.5" />,
        onSelect: () => handleTriggerWorkerCheer(worker.id),
      },
      {
        id: 'focus-room',
        label: `Focus ${roomLabel} Room`,
        icon: <Users className="w-3.5 h-3.5" />,
        dividerBefore: true,
        onSelect: () => {
          setSelectedWorkerId(worker.id);
          setRoomFilter((prev) => (prev === worker.room ? null : worker.room));
          setAgentFilter(null);
        },
      },
    ];
  }, [
    contextMenuState.target,
    gameTasks,
    selectedTaskIds,
    workers,
    workerViews,
    handleApproveTask,
    requestMoveTask,
    focusDrawerRequestChange,
    handleJumpTaskResult,
    toggleTaskSelection,
    handleTriggerWorkerCheer,
    onAddToReviewQueue,
  ]);

  const handleSaveRename = () => {
    const trimmed = renameDraft.trim();
    if (trimmed && selectedWorker) {
      setWorkers((prev) =>
        prev.map((w) => (w.id === selectedWorker.id ? { ...w, name: trimmed } : w))
      );
    }
    setRenamingWorker(false);
  };

  const getStatusDotCls = (tone: KanbanTask['statusTone']) => {
    switch (tone) {
      case 'amber':
        return 'bg-amber-500';
      case 'blue':
        return 'bg-blue-500';
      case 'emerald':
        return 'bg-emerald-500';
      default:
        return 'bg-slate-400';
    }
  };

  const presetEmotes =
    activeGame === 'space-hoops'
      ? [
          { label: 'Mech #21', img: '/assets/space-hoops/mech-views.webp' },
          { label: 'Guard #7', img: '/assets/space-hoops/guard-views.webp' },
          { label: 'Court', img: '/assets/space-hoops/court.jpg' },
        ]
      : [
          { label: 'Hero', img: '/assets/last-lantern/hero.webp' },
          { label: 'Strawjack', img: '/assets/last-lantern/cutout-strawjack.webp' },
          { label: 'Archer', img: '/assets/last-lantern/cutout-archer.webp' },
        ];

  const secondaryBtnCls = darkMode
    ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100'
    : 'border-[#e5e7eb] bg-white hover:bg-[#f8f9fb] text-[#374151]';

  const mutedTextCls = darkMode ? 'text-slate-300' : 'text-[#525c6b]';

  const isNotReadyForApproval = Boolean(
    selectedTask && (selectedTask.column === 'queued' || selectedTask.column === 'in_progress')
  );

  const activeSessionRecap: SessionRecapData = useMemo(() => {
    const configured = dataset.sessionRecap?.[activeGame];
    if (configured) return configured;
    const latestDone = gameTasks.find((t) => t.column === 'done');
    const latestReview = gameTasks.find((t) => t.column === 'review');
    const latestWip = gameTasks.find((t) => t.column === 'in_progress');
    return {
      lastVerifiedAction: latestDone
        ? `Verified "${stripAudioJargon(latestDone.title)}" in playable build`
        : 'Initial studio slice verified in-engine',
      knownIssue: latestWip
        ? `"${stripAudioJargon(latestWip.title)}" still finishing verification`
        : 'No blocking defects logged',
      nextSingleChange: latestReview
        ? `Review & approve "${stripAudioJargon(latestReview.title)}" before starting next slice`
        : 'Pick the next queued card to start',
    };
  }, [dataset.sessionRecap, activeGame, gameTasks]);

  const renderOriginPill = (task: KanbanTask) => {
    const meta = getOriginBadgeMeta(resolveTaskOrigin(task));
    return (
      <span
        title={meta.tooltip}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap shrink-0 ${
          darkMode ? meta.darkCls : meta.lightCls
        }`}
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotCls}`} />
        <span>{meta.label}</span>
      </span>
    );
  };

  const getTaskAbCheck = (task: KanbanTask): AbDivergenceCheck | null => {
    if (task.column !== 'done') return null;
    return task.proof?.abCheck ?? task.abCheck ?? null;
  };

  const renderAbCheckRow = (ab: AbDivergenceCheck) => (
    <div
      className={`rounded-lg border px-2.5 py-2 space-y-1.5 ${
        darkMode
          ? 'bg-slate-950/70 border-slate-700/80 text-slate-200'
          : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
          <GitCompare className="w-3 h-3 text-emerald-500 shrink-0" />
          <span>A/B Check</span>
        </span>
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold tabular-nums ${
            ab.passed
              ? darkMode
                ? 'bg-emerald-950/70 border-emerald-700/70 text-emerald-200'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : darkMode
                ? 'bg-amber-950/70 border-amber-700/70 text-amber-200'
                : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              ab.passed ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
          <span>{ab.divergence}</span>
        </span>
      </div>
      <div className="grid grid-cols-1 gap-1 text-[11px] leading-snug">
        <div className="flex items-baseline gap-1.5 min-w-0">
          <span
            className={`text-[10px] font-semibold uppercase tracking-wide shrink-0 ${
              darkMode ? 'text-emerald-300' : 'text-emerald-800'
            }`}
          >
            Run A
          </span>
          <span className={`truncate ${darkMode ? 'text-slate-300' : 'text-[#374151]'}`}>
            {ab.runA}
          </span>
        </div>
        <div className="flex items-baseline gap-1.5 min-w-0">
          <span
            className={`text-[10px] font-semibold uppercase tracking-wide shrink-0 ${
              darkMode ? 'text-sky-300' : 'text-sky-800'
            }`}
          >
            Run B
          </span>
          <span className={`truncate ${darkMode ? 'text-slate-300' : 'text-[#374151]'}`}>
            {ab.runB}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden">
      {/* LEFT / CENTER STACK: Playable Build Milestones + Resizable Top Kanban + Bottom Pixel Office */}
      <div ref={stackRef} className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        <BuildMilestonesStrip
          activeGame={activeGame}
          darkMode={darkMode}
          onRollbackBuild={(milestone) => {
            onAddToReviewQueue({
              targetId: `build-${milestone.buildNumber}`,
              targetName: `${milestone.label} Rollback`,
              tab: 'kanban',
              note: `Rollback playable build to ${milestone.label} (${milestone.fpsP95} FPS p95 — ${milestone.summary}).`,
              attachments: [{ name: `${milestone.label}.png`, previewUrl: milestone.screenshot }],
              action: 'rollback',
            });
          }}
        />
        {/* TOP: Clean 4-Column Kanban */}
        {!officeExpanded && (
          <section
            style={{ height: `${boardHeightPct}%` }}
            className={`shrink-0 p-3 flex flex-col min-h-0 ${
              darkMode
                ? 'bg-slate-950'
                : 'bg-[#f8f9fb]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2 px-0.5 shrink-0 flex-wrap">
              <div className="flex items-baseline gap-2 min-w-0">
                <h2
                  className={`text-[13px] font-semibold shrink-0 ${
                    darkMode ? 'text-slate-100' : 'text-[#111827]'
                  }`}
                >
                  Studio task board
                </h2>
                <span className={`text-[11px] truncate ${mutedTextCls}`}>
                  J/K navigate · Enter inspect · X select · I inbox
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSpeedTriageOpen(true)}
                  title="Linear-style keyboard Speed Triage (J/K navigate · A approve · R revise · D drop)"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                    darkMode
                      ? 'bg-amber-500/15 border-amber-400/40 text-amber-200 hover:bg-amber-500/25'
                      : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  <Zap className="w-3 h-3" />
                  <span>Speed Triage</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInboxOpen((v) => {
                      const next = !v;
                      if (next) {
                        setInboxIndex(0);
                        setInboxTweakOpen(false);
                        setInboxTweakText('');
                      }
                      return next;
                    });
                  }}
                  aria-pressed={inboxOpen}
                  title="Toggle Review Inbox triage queue (I)"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                    inboxOpen
                      ? darkMode
                        ? 'bg-amber-400 border-amber-400 text-slate-950'
                        : 'bg-[#111827] border-[#111827] text-white'
                      : reviewInboxTasks.length > 0
                        ? darkMode
                          ? 'bg-amber-950/70 hover:bg-amber-900/70 border-amber-700/70 text-amber-200'
                          : 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900'
                        : secondaryBtnCls
                  }`}
                >
                  <Inbox className="w-3 h-3 shrink-0" />
                  <span>Review Inbox</span>
                  <span className="tabular-nums font-semibold">({reviewInboxTasks.length})</span>
                  <kbd
                    className={`px-1 rounded text-[9.5px] font-mono ${
                      inboxOpen
                        ? 'bg-black/15'
                        : darkMode
                          ? 'bg-slate-800 text-slate-300'
                          : 'bg-white/80 text-slate-600'
                    }`}
                  >
                    I
                  </kbd>
                </button>

                <button
                  type="button"
                  onClick={() => setSessionRecapOpen((v) => !v)}
                  aria-expanded={sessionRecapOpen}
                  title="Toggle Last Session Recap (Last Verified Action, Known Issue, Next Single Change)"
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                    sessionRecapOpen
                      ? darkMode
                        ? 'bg-slate-800 border-slate-500 text-white'
                        : 'bg-white border-[#111827] text-[#111827] shadow-2xs'
                      : secondaryBtnCls
                  }`}
                >
                  <History className="w-3 h-3 opacity-80 shrink-0" />
                  <span>Last Session Recap</span>
                  {sessionRecapOpen ? (
                    <ChevronUp className="w-3 h-3 opacity-75 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3 h-3 opacity-75 shrink-0" />
                  )}
                </button>
              </div>
            </div>

            {/* Compact Search & Filter Bar */}
            <div className="flex items-center gap-1.5 mb-2 flex-wrap shrink-0">
              <div
                className={`relative flex items-center flex-1 min-w-[160px] max-w-[260px] rounded-lg border px-2 py-1 ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-100'
                    : 'bg-white border-[#e5e7eb] text-[#111827]'
                }`}
              >
                <Search className={`w-3 h-3 shrink-0 mr-1.5 ${mutedTextCls}`} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tasks, notes, workers..."
                  aria-label="Search Kanban tasks"
                  className="w-full bg-transparent text-[11px] outline-none placeholder:opacity-65"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className={`p-0.5 rounded cursor-pointer ${mutedTextCls}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Status / column filter pills */}
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`px-2 py-0.5 rounded-md border text-[10.5px] font-medium transition-colors cursor-pointer ${
                    statusFilter === 'all'
                      ? darkMode
                        ? 'bg-white border-white text-slate-900'
                        : 'bg-[#111827] border-[#111827] text-white'
                      : secondaryBtnCls
                  }`}
                >
                  All
                </button>
                {COLUMNS.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => setStatusFilter((prev) => (prev === col.id ? 'all' : col.id))}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-medium transition-colors cursor-pointer ${
                      statusFilter === col.id
                        ? darkMode
                          ? 'bg-white border-white text-slate-900'
                          : 'bg-[#111827] border-[#111827] text-white'
                        : secondaryBtnCls
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${col.dot}`} />
                    <span>{col.label}</span>
                  </button>
                ))}
              </div>

              {/* Agent filter chip / selector */}
              {uniqueAgentNames.length > 0 && (
                <select
                  value={agentFilter ?? ''}
                  onChange={(e) => setAgentFilter(e.target.value || null)}
                  aria-label="Filter by worker"
                  className={`px-2 py-0.5 rounded-md border text-[10.5px] font-medium outline-none cursor-pointer ${
                    agentFilter
                      ? darkMode
                        ? 'bg-indigo-950/70 border-indigo-500 text-indigo-200'
                        : 'bg-indigo-50 border-indigo-300 text-indigo-900'
                      : secondaryBtnCls
                  }`}
                >
                  <option value="">All workers</option>
                  {uniqueAgentNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              )}

              {/* Active room filter chip */}
              {roomFilter && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-medium ${
                    darkMode
                      ? 'bg-amber-950/70 border-amber-500/60 text-amber-200'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  <span>
                    Room: {ROOM_ZONES.find((r) => r.id === roomFilter)?.label ?? roomFilter}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRoomFilter(null)}
                    aria-label="Clear room filter"
                    className="hover:opacity-75 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-medium transition-colors cursor-pointer ${
                    darkMode
                      ? 'border-slate-600 bg-slate-800 hover:bg-slate-700 text-slate-200'
                      : 'border-[#d1d5db] bg-white hover:bg-[#f3f4f6] text-[#374151]'
                  }`}
                >
                  <X className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              )}

              {hasActiveFilters && (
                <span className={`text-[10.5px] tabular-nums ml-auto ${mutedTextCls}`}>
                  {filteredGameTasks.length} of {gameTasks.length}
                </span>
              )}
            </div>

            {/* Inline Incomplete-Steps Guard Confirmation Banner */}
            {pendingIncompleteMove && (
              <div
                role="alert"
                className={`mb-2 px-3 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 shrink-0 ${
                  darkMode
                    ? 'bg-amber-950/60 border-amber-600/70 text-amber-100'
                    : 'bg-amber-50 border-amber-300 text-amber-950'
                }`}
              >
                <div className="flex items-center gap-2 text-[11.5px] font-medium">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>
                    Some steps aren&apos;t checked off yet — move to Done anyway?
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={confirmPendingIncompleteMove}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                      darkMode
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                        : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                    }`}
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingIncompleteMove(null)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${secondaryBtnCls}`}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {sessionRecapOpen && (
              <div
                className={`mb-2 px-2.5 py-2 rounded-lg border grid grid-cols-1 md:grid-cols-3 gap-2.5 shrink-0 ${
                  darkMode
                    ? 'bg-slate-900/90 border-slate-700 text-slate-200'
                    : 'bg-white border-[#e5e7eb] text-[#111827] shadow-2xs'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span className={darkMode ? 'text-emerald-300' : 'text-emerald-800'}>
                      Last Verified Action
                    </span>
                  </div>
                  <p className={`text-[11px] leading-snug line-clamp-2 ${mutedTextCls}`}>
                    {activeSessionRecap.lastVerifiedAction}
                  </p>
                </div>

                <div
                  className={`min-w-0 space-y-0.5 md:pl-2.5 md:border-l ${
                    darkMode ? 'md:border-slate-800' : 'md:border-[#e5e7eb]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                    <span className={darkMode ? 'text-amber-300' : 'text-amber-900'}>
                      Known Issue
                    </span>
                  </div>
                  <p className={`text-[11px] leading-snug line-clamp-2 ${mutedTextCls}`}>
                    {activeSessionRecap.knownIssue}
                  </p>
                </div>

                <div
                  className={`min-w-0 space-y-0.5 md:pl-2.5 md:border-l ${
                    darkMode ? 'md:border-slate-800' : 'md:border-[#e5e7eb]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
                    <span className={darkMode ? 'text-sky-300' : 'text-sky-800'}>
                      Next Single Change
                    </span>
                  </div>
                  <p className={`text-[11px] leading-snug line-clamp-2 ${mutedTextCls}`}>
                    {activeSessionRecap.nextSingleChange}
                  </p>
                </div>
              </div>
            )}

            <div className="relative flex-1 grid grid-cols-4 gap-2.5 min-h-0">
              {COLUMNS.map((col) => {
                const colTasks = filteredGameTasks.filter((t) => t.column === col.id);
                const isColumnDropHover =
                  draggingTaskId !== null && dropTarget?.column === col.id;
                const isDimmedByFilter = statusFilter !== 'all' && statusFilter !== col.id;

                return (
                  <div
                    key={col.id}
                    onDragOver={(e) => {
                      if (!draggingTaskId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (
                        dropTarget?.column !== col.id ||
                        (colTasks.length === 0 && dropTarget.beforeTaskId !== null)
                      ) {
                        setDropTarget({ column: col.id, beforeTaskId: null });
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const draggedId =
                        e.dataTransfer.getData('application/x-kanban-task') || draggingTaskId;
                      const beforeId =
                        dropTarget?.column === col.id ? dropTarget.beforeTaskId : null;
                      setDraggingTaskId(null);
                      setDropTarget(null);
                      if (draggedId) {
                        requestMoveTask(draggedId, col.id, beforeId);
                      }
                    }}
                    className={`rounded-xl border flex flex-col min-h-0 overflow-hidden transition-colors ${
                      isColumnDropHover
                        ? darkMode
                          ? 'bg-slate-800/80 border-indigo-400 ring-1 ring-indigo-400/50'
                          : 'bg-indigo-50/50 border-indigo-400 ring-1 ring-indigo-400/40'
                        : darkMode
                          ? 'bg-slate-900/70 border-slate-800'
                          : 'bg-[#f3f4f6]/65 border-[#e5e7eb]'
                    } ${isDimmedByFilter ? 'opacity-45' : ''}`}
                  >
                    <div
                      className={`px-2.5 py-2 flex items-center justify-between border-b shrink-0 ${
                        darkMode ? 'border-slate-800' : 'border-[#e5e7eb]/80'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${col.dot}`} />
                        <span className="text-[12px] font-semibold truncate">{col.label}</span>
                      </div>
                      <span className={`text-[11px] font-medium tabular-nums ${mutedTextCls}`}>
                        {colTasks.length}
                      </span>
                    </div>

                    <div className="flex-1 overflow-y-auto p-2 space-y-2">
                      {colTasks.map((task, idx) => {
                        const isSelected = task.id === selectedTaskId;
                        const isFocused = task.id === focusedTaskId;
                        const isMultiSelected = selectedTaskIds.includes(task.id);
                        const isDragging = draggingTaskId === task.id;
                        const showDropLineBefore =
                          draggingTaskId !== null &&
                          draggingTaskId !== task.id &&
                          dropTarget?.column === col.id &&
                          dropTarget.beforeTaskId === task.id;
                        const elapsedMin = getTaskElapsedMinutes(task);
                        const isFirstFrame = hasFirstFrameWip(task);
                        const cleanTitle = stripAudioJargon(task.title);

                        return (
                          <React.Fragment key={task.id}>
                            {showDropLineBefore && (
                              <div className="h-1 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.75)] my-0.5" />
                            )}
                            <div
                              role="button"
                              tabIndex={0}
                              draggable
                              onDragStart={(e) => {
                                e.dataTransfer.setData('application/x-kanban-task', task.id);
                                e.dataTransfer.effectAllowed = 'move';
                                setDraggingTaskId(task.id);
                              }}
                              onDragEnd={() => {
                                setDraggingTaskId(null);
                                setDropTarget(null);
                              }}
                              onDragOver={(e) => {
                                if (!draggingTaskId || draggingTaskId === task.id) return;
                                e.preventDefault();
                                e.stopPropagation();
                                const rect = e.currentTarget.getBoundingClientRect();
                                const isUpperHalf = e.clientY < rect.top + rect.height / 2;
                                const nextTask = colTasks[idx + 1];
                                const beforeId = isUpperHalf ? task.id : nextTask?.id ?? null;
                                if (
                                  dropTarget?.column !== col.id ||
                                  dropTarget.beforeTaskId !== beforeId
                                ) {
                                  setDropTarget({ column: col.id, beforeTaskId: beforeId });
                                }
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                const draggedId =
                                  e.dataTransfer.getData('application/x-kanban-task') ||
                                  draggingTaskId;
                                const beforeId =
                                  dropTarget?.column === col.id ? dropTarget.beforeTaskId : null;
                                setDraggingTaskId(null);
                                setDropTarget(null);
                                if (draggedId && draggedId !== task.id) {
                                  requestMoveTask(draggedId, col.id, beforeId);
                                }
                              }}
                              onClick={() => {
                                setSelectedTaskId(task.id);
                                setFocusedTaskId(task.id);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedTaskId(task.id);
                                  setFocusedTaskId(task.id);
                                }
                              }}
                              onContextMenu={(e) =>
                                openContextMenu(e, { kind: 'task', taskId: task.id })
                              }
                              onMouseEnter={() => setHoveredTaskId(task.id)}
                              onMouseLeave={() => setHoveredTaskId(null)}
                              className={`w-full text-left rounded-lg border p-2.5 transition-colors cursor-pointer space-y-2 select-none ${
                                isDragging ? 'opacity-45' : ''
                              } ${
                                isMultiSelected
                                  ? darkMode
                                    ? 'bg-indigo-950/60 border-indigo-400 ring-1 ring-indigo-400'
                                    : 'bg-indigo-50/70 border-indigo-500 ring-1 ring-indigo-500'
                                  : isSelected
                                    ? darkMode
                                      ? 'bg-slate-800 border-white ring-1 ring-white'
                                      : 'bg-white border-[#111827] ring-1 ring-[#111827] shadow-2xs'
                                    : isFocused
                                      ? darkMode
                                        ? 'bg-slate-800/80 border-sky-400 ring-1 ring-sky-400/70'
                                        : 'bg-white border-sky-500 ring-1 ring-sky-500/60'
                                      : darkMode
                                        ? 'bg-slate-900 border-slate-800 hover:border-slate-600'
                                        : 'bg-white border-[#e5e7eb] hover:border-[#d1d5db]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-1.5">
                                <div className="flex items-start gap-1.5 min-w-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleTaskSelection(task.id);
                                    }}
                                    title="Select task (X)"
                                    aria-label={
                                      isMultiSelected
                                        ? `Deselect ${cleanTitle}`
                                        : `Select ${cleanTitle}`
                                    }
                                    className={`mt-0.5 shrink-0 cursor-pointer transition-colors ${
                                      isMultiSelected
                                        ? 'text-indigo-500'
                                        : darkMode
                                          ? 'text-slate-600 hover:text-slate-300'
                                          : 'text-slate-300 hover:text-slate-600'
                                    }`}
                                  >
                                    {isMultiSelected ? (
                                      <CheckSquare className="w-3.5 h-3.5" />
                                    ) : (
                                      <Square className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <div
                                    className={`text-[12px] font-semibold leading-snug line-clamp-2 ${
                                      darkMode ? 'text-slate-100' : 'text-[#111827]'
                                    }`}
                                  >
                                    {cleanTitle}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {elapsedMin !== null && elapsedMin > 15 && (
                                    <span
                                      title={`Running for ${elapsedMin} minutes · Open drawer to copy "Wrap up & checkpoint"`}
                                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[10px] font-medium tabular-nums shrink-0 ${
                                        darkMode
                                          ? 'bg-amber-950/60 border-amber-700/60 text-amber-300'
                                          : 'bg-amber-50 border-amber-200 text-amber-800'
                                      }`}
                                    >
                                      <Clock className="w-2.5 h-2.5" />
                                      <span>{elapsedMin}m</span>
                                    </span>
                                  )}
                                  <GripVertical
                                    className={`w-3 h-3 opacity-35 shrink-0 ${mutedTextCls}`}
                                  />
                                </div>
                              </div>

                              {isFirstFrame && (
                                <div className="flex items-center">
                                  <span
                                    title="Early verified preview published while the full batch finishes"
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium ${
                                      darkMode
                                        ? 'bg-slate-800 border-slate-700 text-emerald-300'
                                        : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                                    }`}
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                    <Eye className={`w-2.5 h-2.5 shrink-0 ${mutedTextCls}`} />
                                    <span>Early preview</span>
                                  </span>
                                </div>
                              )}

                              <div className="flex items-center gap-1 flex-wrap">
                                {renderOriginPill(task)}
                                {lockedPassByTaskId[task.id] && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9.5px] font-semibold whitespace-nowrap ${
                                      darkMode
                                        ? 'bg-indigo-950/70 border-indigo-600/70 text-indigo-200'
                                        : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                                    }`}
                                  >
                                    <Lock className="w-2.5 h-2.5 shrink-0" />
                                    <span>Pass {lockedPassByTaskId[task.id]}</span>
                                  </span>
                                )}
                                {(() => {
                                  const ab = getTaskAbCheck(task);
                                  if (!ab) return null;
                                  return (
                                    <span
                                      title={`A/B Check — Run A: ${ab.runA} | Run B: ${ab.runB}`}
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9.5px] font-medium whitespace-nowrap ${
                                        ab.passed
                                          ? darkMode
                                            ? 'bg-emerald-950/60 border-emerald-800/70 text-emerald-200'
                                            : 'bg-emerald-50 border-emerald-200/90 text-emerald-800'
                                          : darkMode
                                            ? 'bg-amber-950/60 border-amber-800/70 text-amber-200'
                                            : 'bg-amber-50 border-amber-200/90 text-amber-900'
                                      }`}
                                    >
                                      <GitCompare className="w-2.5 h-2.5 shrink-0" />
                                      <span>A/B · {ab.divergence}</span>
                                    </span>
                                  );
                                })()}
                              </div>

                              <div
                                className={`flex items-center justify-between gap-1.5 text-[11px] ${
                                  darkMode ? 'text-slate-300' : 'text-[#4b5563]'
                                }`}
                              >
                                <span className="inline-flex items-center gap-1.5 truncate">
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${getStatusDotCls(
                                      task.statusTone
                                    )}`}
                                  />
                                  <span className="truncate">
                                    {stripAudioJargon(task.statusBadge)}
                                  </span>
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 shrink-0 tabular-nums ${mutedTextCls}`}
                                >
                                  <Users className="w-3 h-3" />
                                  <span>{task.agents.length}</span>
                                </span>
                              </div>
                            </div>
                          </React.Fragment>
                        );
                      })}

                      {draggingTaskId !== null &&
                        dropTarget?.column === col.id &&
                        dropTarget.beforeTaskId === null && (
                          <div className="h-1 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.75)] my-0.5" />
                        )}

                      {colTasks.length === 0 && (
                        <div
                          className={`py-6 text-center text-[11px] rounded-lg border border-dashed ${
                            darkMode
                              ? 'border-slate-800 text-slate-500'
                              : 'border-[#d1d5db] text-slate-400'
                          }`}
                        >
                          {hasActiveFilters ? 'No matching tasks' : 'Drop a card here'}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Floating Bulk Actions Bar when >= 2 tasks selected */}
              {selectedTaskIds.length >= 2 && (
                <div
                  role="toolbar"
                  aria-label="Bulk task actions"
                  className={`absolute bottom-2 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-xl border shadow-xl ${
                    darkMode
                      ? 'bg-slate-900 border-slate-600 text-slate-100'
                      : 'bg-[#111827] border-slate-700 text-white'
                  }`}
                >
                  <span className="text-[11.5px] font-semibold tabular-nums pr-1 border-r border-slate-600">
                    {selectedTaskIds.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={handleBulkMoveToDone}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    <Check className="w-3 h-3" />
                    <span>Move to Done</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleBulkRequestChanges}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3 h-3" />
                    <span>Request Changes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTaskIds([])}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear Selection</span>
                  </button>
                </div>
              )}
            </div>
          </section>
        )}

        {!officeExpanded && (
          <ResizeHandle
            orientation="vertical"
            edge="bottom"
            height={boardHeightPct}
            minHeight={22}
            maxHeight={78}
            defaultSize={56}
            scalePxToValue={() =>
              stackRef.current?.clientHeight ? 100 / stackRef.current.clientHeight : 0.14
            }
            onResize={setBoardHeightPct}
            darkMode={darkMode}
            ariaLabel="Resize task board and Pixel Studio Floor"
          />
        )}

        {/* BOTTOM (or 100% expanded): Pixel Studio Floor Office */}
        <section
          className={`flex-1 flex flex-col min-h-0 overflow-hidden ${
            darkMode ? 'bg-slate-900' : 'bg-white'
          }`}
        >
          {/* Office Control Header */}
          <div
            className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 shrink-0 flex-wrap ${
              darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
            }`}
          >
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[12.5px] font-semibold">Pixel Studio Floor</span>
              <span className={`text-[11px] ${mutedTextCls}`}>
                Click a room to filter · Right-click a worker
              </span>
              {selectedWorker && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-medium ${
                    darkMode
                      ? 'bg-amber-950/60 border-amber-500/50 text-amber-200'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span>Selected: {selectedWorker.name}</span>
                </span>
              )}
              {roomFilter && (
                <button
                  type="button"
                  onClick={() => setRoomFilter(null)}
                  title="Clear room filter"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-medium transition-colors cursor-pointer ${
                    darkMode
                      ? 'bg-indigo-950/70 border-indigo-500/70 text-indigo-200 hover:bg-indigo-900/70'
                      : 'bg-indigo-50 border-indigo-300 text-indigo-900 hover:bg-indigo-100'
                  }`}
                >
                  <span>
                    Filtered: {ROOM_ZONES.find((r) => r.id === roomFilter)?.label ?? roomFilter}
                  </span>
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
              {reviewInboxTasks.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setInboxIndex(0);
                    setInboxTweakOpen(false);
                    setInboxTweakText('');
                    setInboxOpen(true);
                  }}
                  title="Open Review Inbox to approve or tweak waiting items (I)"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium tabular-nums transition-colors cursor-pointer ${
                    darkMode
                      ? 'bg-amber-950/70 hover:bg-amber-900/70 border-amber-700/70 text-amber-200'
                      : 'bg-amber-50 hover:bg-amber-100 border-amber-200 hover:border-amber-300 text-amber-900'
                  }`}
                >
                  <AlertCircle className="w-3 h-3 text-amber-500" />
                  <span>{reviewInboxTasks.length} waiting</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Chime ON/OFF Toggle */}
              <button
                type="button"
                onClick={handleToggleChime}
                aria-pressed={chimeEnabled}
                title={
                  chimeEnabled
                    ? 'Soft alert chime is ON for waiting reviews'
                    : 'Soft alert chime is OFF — click to enable'
                }
                className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                  chimeEnabled
                    ? darkMode
                      ? 'bg-emerald-950/70 border-emerald-600 text-emerald-200'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : secondaryBtnCls
                }`}
              >
                {chimeEnabled ? (
                  <>
                    <Bell className="w-3 h-3 text-emerald-500" />
                    <span>Chime ON</span>
                  </>
                ) : (
                  <>
                    <BellOff className="w-3 h-3 opacity-70" />
                    <span>Chime OFF</span>
                  </>
                )}
              </button>

              {/* Rename Worker */}
              {renamingWorker ? (
                <div
                  className={`flex items-center gap-1 border rounded-lg px-1.5 py-0.5 ${
                    darkMode
                      ? 'bg-slate-800 border-slate-600'
                      : 'bg-[#f8f9fb] border-[#e5e7eb]'
                  }`}
                >
                  <input
                    autoFocus
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveRename();
                      if (e.key === 'Escape') setRenamingWorker(false);
                    }}
                    aria-label="Worker display name"
                    className={`w-32 text-[11px] px-1.5 py-0.5 rounded border outline-none ${
                      darkMode
                        ? 'bg-slate-900 border-slate-600 text-slate-100'
                        : 'bg-white border-[#d1d5db] text-[#111827]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={handleSaveRename}
                    aria-label="Save worker name"
                    className={`p-0.5 rounded cursor-pointer ${
                      darkMode ? 'bg-white text-slate-900' : 'bg-[#111827] text-white'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setRenameDraft(selectedWorker?.name ?? '');
                    setRenamingWorker(true);
                  }}
                  title={`Rename selected worker (${selectedWorker?.name ?? 'Worker'})`}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${secondaryBtnCls}`}
                >
                  <Pencil className="w-3 h-3 opacity-75" />
                  <span>Rename worker</span>
                </button>
              )}

              {/* Drop Emote on Face */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setEmotePanelOpen((v) => !v)}
                  title="Drop any emote or image onto a robot worker's face screen"
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                    emotePanelOpen
                      ? darkMode
                        ? 'border-white bg-white text-slate-900'
                        : 'border-[#111827] bg-[#111827] text-white'
                      : secondaryBtnCls
                  }`}
                >
                  <SmilePlus className="w-3 h-3" />
                  <span>Drop emote on face</span>
                </button>

                {emotePanelOpen && selectedWorker && (
                  <div
                    className={`absolute right-0 top-8 z-30 w-56 rounded-xl border shadow-xl p-2.5 space-y-2 text-[11.5px] ${
                      darkMode
                        ? 'bg-slate-900 border-slate-700 text-slate-100'
                        : 'bg-white border-[#e5e7eb] text-[#111827]'
                    }`}
                  >
                    <div className="font-semibold">Face screen · {selectedWorker.name}</div>
                    <p className={`text-[11px] ${mutedTextCls}`}>
                      Drag an image onto any worker below, or pick one:
                    </p>
                    <div className="flex gap-1.5">
                      {presetEmotes.map((em) => (
                        <button
                          key={em.label}
                          type="button"
                          onClick={() => {
                            setWorkerEmotes((prev) => ({
                              ...prev,
                              [selectedWorker.id]: em.img,
                            }));
                            setEmotePanelOpen(false);
                          }}
                          className={`flex-1 flex flex-col items-center gap-1 p-1 rounded-lg border cursor-pointer ${
                            darkMode
                              ? 'border-slate-700 hover:border-white bg-slate-800'
                              : 'border-[#e5e7eb] hover:border-[#111827]'
                          }`}
                        >
                          <img
                            src={em.img}
                            alt={em.label}
                            className="w-7 h-7 rounded object-contain bg-slate-900/10"
                          />
                          <span className="text-[10px] truncate max-w-full">{em.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Honest Expand / Collapse Label */}
              <button
                type="button"
                onClick={() => setOfficeExpanded((v) => !v)}
                title={
                  officeExpanded
                    ? 'Collapse office back to split Kanban view'
                    : 'Expand office to full view'
                }
                className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${secondaryBtnCls}`}
              >
                {officeExpanded ? (
                  <>
                    <Minimize2 className="w-3 h-3 opacity-75" />
                    <span>Collapse</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3 h-3 opacity-75" />
                    <span>Expand</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Pixel-Art Office Stage with Clickable Room Zones + 8 Zero-Overlap Worker Bubbles */}
          <div className="flex-1 min-h-0 bg-[#191f28] flex items-center justify-center p-2 overflow-hidden">
            <div className="relative h-full max-w-full aspect-[16/9] rounded-xl overflow-hidden shadow-inner border border-slate-700/60 select-none">
              <img
                src="/assets/studio-office.jpg"
                alt="Pixel-Art Studio Floor Office"
                className="w-full h-full object-cover block"
              />

              {/* Clickable Room Zones (CEO, Engineering, Lounge, QA) to Filter Kanban Board */}
              {ROOM_ZONES.map((zone) => {
                const isRoomActive = roomFilter === zone.id;
                const roomTaskCount = roomTaskIdsByRoom[zone.id].size;
                return (
                  <button
                    key={zone.id}
                    type="button"
                    onClick={() => setRoomFilter((prev) => (prev === zone.id ? null : zone.id))}
                    aria-pressed={isRoomActive}
                    title={
                      isRoomActive
                        ? `Clear ${zone.label} room filter`
                        : `Filter Kanban board to ${zone.label} room tasks (${roomTaskCount})`
                    }
                    style={{
                      left: `${zone.xPct}%`,
                      top: `${zone.yPct}%`,
                      width: `${zone.wPct}%`,
                      height: `${zone.hPct}%`,
                    }}
                    className={`absolute rounded-lg border transition-colors cursor-pointer group ${
                      isRoomActive
                        ? 'border-amber-400 bg-amber-400/15 ring-2 ring-amber-400/60 z-[5]'
                        : 'border-transparent hover:border-white/35 hover:bg-white/5 z-[4]'
                    }`}
                  >
                    <span
                      className={`absolute top-1 left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-semibold tracking-tight transition-colors ${
                        isRoomActive
                          ? 'bg-amber-400 text-slate-950 shadow-sm'
                          : 'bg-slate-950/75 text-slate-200 group-hover:bg-slate-900'
                      }`}
                    >
                      <span>{zone.label}</span>
                      <span className="opacity-75 tabular-nums">· {roomTaskCount}</span>
                    </span>
                  </button>
                );
              })}

              {/* Zero-Overlap Worker Status Bubbles (100% Per-Game Isolated + Visible Selected Worker Ring) */}
              {(() => {
                const roomSlots: Record<OfficeWorker['room'], { x: number; y: number }[]> = {
                  ceo: [{ x: 20, y: 24 }],
                  engineering: [
                    { x: 64, y: 18 },
                    { x: 87, y: 18 },
                    { x: 64, y: 46 },
                    { x: 87, y: 46 },
                  ],
                  lounge: [{ x: 20, y: 84 }],
                  qa: [
                    { x: 64, y: 85 },
                    { x: 87, y: 85 },
                  ],
                };
                const roomIdx: Record<OfficeWorker['room'], number> = {
                  ceo: 0,
                  engineering: 0,
                  lounge: 0,
                  qa: 0,
                };

                const placed = workerViews.map((view) => {
                  const w = view.worker;
                  const slots = roomSlots[w.room] || [];
                  const idx = roomIdx[w.room] || 0;
                  roomIdx[w.room] = idx + 1;
                  const slot = slots[idx] || {
                    x: Math.min(Math.max(w.xPct, 14), 86),
                    y: Math.min(Math.max(w.yPct, 14), 86),
                  };
                  return { view, x: slot.x, y: slot.y };
                });

                return placed.map(({ view, x, y }) => {
                  const { worker: w, bubble, status, taskId } = view;
                  const isHighlighted =
                    (hoveredTaskId && taskId === hoveredTaskId) ||
                    (selectedTaskId && taskId === selectedTaskId);
                  const isSelectedWorker = w.id === selectedWorkerId;
                  const isDragOver = dragOverWorkerId === w.id;
                  const customEmote = workerEmotes[w.id];
                  const cheerText = workerCheers[w.id];
                  const dropPopup = workerDropPopups[w.id];

                  return (
                    <div
                      key={w.id}
                      style={{ left: `${x}%`, top: `${y}%` }}
                      onDragOver={(e) => {
                        if (e.dataTransfer.types.includes('Files')) {
                          e.preventDefault();
                          e.stopPropagation();
                          if (dragOverWorkerId !== w.id) setDragOverWorkerId(w.id);
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverWorkerId === w.id) setDragOverWorkerId(null);
                      }}
                      onDrop={(e) => {
                        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                          e.preventDefault();
                          e.stopPropagation();
                          setDragOverWorkerId(null);
                          handleDropEmoteOnWorker(w.id, e.dataTransfer.files);
                        }
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedWorkerId(w.id);
                        if (taskId && gameTasks.some((t) => t.id === taskId)) {
                          setSelectedTaskId(taskId);
                          setFocusedTaskId(taskId);
                        }
                      }}
                      onContextMenu={(e) =>
                        openContextMenu(e, { kind: 'worker', workerId: w.id })
                      }
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelectedWorker}
                      aria-label={`${w.name}: ${bubble}`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedWorkerId(w.id);
                        }
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-transform ${
                        dropPopup
                          ? 'z-40 scale-[1.06]'
                          : isSelectedWorker
                            ? 'z-30 scale-[1.06]'
                            : isHighlighted
                              ? 'z-20 scale-[1.03]'
                              : 'z-10 hover:z-20'
                      }`}
                    >
                      {/* Temporary Cheer Emote Bubble */}
                      {cheerText && !dropPopup && (
                        <div className="absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-indigo-500 text-white text-[9px] font-bold whitespace-nowrap shadow-lg pointer-events-none flex items-center gap-1 animate-bounce">
                          <Sparkles className="w-2.5 h-2.5" />
                          <span>{cheerText}</span>
                        </div>
                      )}

                      {/* Temporary Dropped-Image Emote Bubble with Queue as Visual Direction */}
                      {dropPopup && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 w-44 rounded-xl border border-indigo-400 bg-slate-900/95 text-white p-2 shadow-2xl space-y-1.5 z-50"
                        >
                          <div className="flex items-center gap-1.5">
                            <img
                              src={dropPopup.imageUrl}
                              alt={dropPopup.fileName}
                              className="w-9 h-9 rounded-md object-cover border border-slate-600 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-[9.5px] font-bold text-indigo-300 truncate">
                                New look dropped!
                              </div>
                              <div className="text-[8.5px] text-slate-300 truncate">
                                {dropPopup.fileName}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setWorkerDropPopups((prev) => {
                                  const copy = { ...prev };
                                  delete copy[w.id];
                                  return copy;
                                })
                              }
                              aria-label="Dismiss dropped image"
                              className="p-0.5 rounded text-slate-400 hover:text-white cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleQueueWorkerVisualDirection(
                                w,
                                dropPopup.imageUrl,
                                dropPopup.fileName
                              )
                            }
                            className="w-full py-1 px-2 rounded-md bg-indigo-500 hover:bg-indigo-400 text-white text-[9.5px] font-semibold transition-colors cursor-pointer"
                          >
                            Queue as visual direction
                          </button>
                        </div>
                      )}

                      {/* Bright Glowing Selection Ring + Name Badge when Selected */}
                      {isSelectedWorker && !cheerText && !dropPopup && (
                        <div className="absolute -top-5 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded-full bg-amber-400 text-slate-950 text-[8.5px] font-bold tracking-tight whitespace-nowrap shadow-md pointer-events-none flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-950 animate-pulse" />
                          <span>{w.name}</span>
                        </div>
                      )}

                      <div
                        className={`flex items-center gap-1.5 px-2 py-0.5 rounded-lg border shadow-md backdrop-blur-sm max-w-[148px] transition-shadow ${
                          isDragOver
                            ? 'bg-indigo-50 border-indigo-500 border-dashed text-indigo-950 ring-2 ring-indigo-400'
                            : isSelectedWorker
                              ? 'bg-white border-amber-400 text-[#111827] ring-2 ring-amber-400 shadow-[0_0_0_4px_rgba(251,191,36,0.35),0_0_20px_rgba(251,191,36,0.65)]'
                              : status === 'needs_boss'
                                ? 'bg-amber-50/96 border-amber-400 text-amber-950 ring-2 ring-amber-400/40'
                                : isHighlighted
                                  ? 'bg-white/98 border-slate-500 text-[#111827] ring-2 ring-slate-400/35'
                                  : 'bg-white/94 border-slate-300/90 text-slate-800'
                        }`}
                      >
                        {customEmote ? (
                          <img
                            src={customEmote}
                            alt={w.name}
                            className="w-4.5 h-4.5 rounded object-cover border border-slate-300 shrink-0"
                          />
                        ) : (
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              status === 'needs_boss'
                                ? 'bg-amber-500'
                                : status === 'qa'
                                  ? 'bg-emerald-500'
                                  : status === 'idle'
                                    ? 'bg-slate-400'
                                    : 'bg-blue-500'
                            }`}
                          />
                        )}
                        <div className="min-w-0 leading-tight">
                          <div className="text-[9px] font-semibold truncate">{w.name}</div>
                          <div className="text-[8.5px] opacity-85 truncate">{bubble}</div>
                        </div>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </section>
      </div>

      {/* RESIZABLE RIGHT SLIDE-OVER DETAIL DRAWER */}
      {selectedTask && (
        <>
          <ResizeHandle
            side="left"
            width={drawerWidth}
            minWidth={340}
            maxWidth={600}
            defaultSize={420}
            onResize={setDrawerWidth}
            darkMode={darkMode}
            ariaLabel="Resize task detail drawer"
          />
          <aside
            style={{ width: drawerWidth }}
            className={`shrink-0 h-full border-l flex flex-col min-h-0 z-20 ${
              darkMode
                ? 'bg-slate-900 border-slate-800 text-slate-100'
                : 'bg-white border-[#e5e7eb] text-[#111827]'
            }`}
          >
          {/* Drawer Header */}
          <div
            className={`px-4 py-3 border-b flex items-start justify-between gap-2 shrink-0 ${
              darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
            }`}
          >
            <div className="min-w-0">
              <div className={`flex items-center gap-2 mb-1 text-[11.5px] ${mutedTextCls}`}>
                <span
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    darkMode ? 'text-slate-100' : 'text-[#111827]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${getStatusDotCls(selectedTask.statusTone)}`}
                  />
                  <span>{stripAudioJargon(selectedTask.statusBadge)}</span>
                </span>
                <span className="opacity-60">·</span>
                <span className="tabular-nums">
                  {selectedTask.agents.length}{' '}
                  {selectedTask.agents.length === 1 ? 'worker' : 'workers'}
                </span>
                {(() => {
                  const elapsed = getTaskElapsedMinutes(selectedTask);
                  if (!elapsed || elapsed <= 15) return null;
                  return (
                    <>
                      <span className="opacity-60">·</span>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10.5px] font-medium tabular-nums ${
                          darkMode
                            ? 'bg-amber-950/60 border-amber-700/60 text-amber-300'
                            : 'bg-amber-50 border-amber-200 text-amber-800'
                        }`}
                      >
                        <Clock className="w-2.5 h-2.5" />
                        <span>{elapsed}m</span>
                      </span>
                    </>
                  );
                })()}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-[14.5px] font-semibold tracking-[-0.015em] leading-snug">
                  {stripAudioJargon(selectedTask.title)}
                </h3>
                {renderOriginPill(selectedTask)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedTaskId(null)}
              title="Close detail drawer"
              aria-label="Close detail drawer"
              className={`p-1 rounded-md cursor-pointer shrink-0 transition-colors ${
                darkMode
                  ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                  : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
            {/* Active Workers Row */}
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11.5px]">
              {selectedTask.agents.map((ag) => {
                const statusLabel = ag.pct >= 100 ? 'Done' : ag.pct >= 30 ? 'Working' : 'Queued';
                const dotCls =
                  ag.pct >= 100 ? 'bg-emerald-500' : ag.pct >= 30 ? 'bg-blue-500' : 'bg-slate-400';
                return (
                  <div key={ag.name} className="inline-flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${dotCls}`} />
                    <span
                      className={`font-medium ${darkMode ? 'text-slate-100' : 'text-[#111827]'}`}
                    >
                      {ag.name}
                    </span>
                    <span className="opacity-50">·</span>
                    <span className={darkMode ? 'text-slate-300' : 'text-[#4b5563]'}>
                      {ag.role}
                    </span>
                    <span className="opacity-50">·</span>
                    <span className={`font-medium ${mutedTextCls}`}>{statusLabel}</span>
                  </div>
                );
              })}
            </div>

            {/* Long-Running Task Elapsed Heads-Up (>15m) + Clean Wrapping Wrap Up & Checkpoint Row */}
            {(() => {
              const elapsed = getTaskElapsedMinutes(selectedTask);
              if (!elapsed || elapsed <= 15) return null;
              return (
                <div
                  className={`rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 ${
                    darkMode
                      ? 'bg-amber-950/40 border-amber-800/60 text-amber-200'
                      : 'bg-amber-50/75 border-amber-200/90 text-amber-950'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[11.5px] leading-snug">
                    <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>
                      Running <strong className="tabular-nums font-semibold">{elapsed}m</strong> ·
                      checkpoint ready
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyWrapUpNote(selectedTask)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      wrapUpCopied
                        ? darkMode
                          ? 'bg-emerald-950 border-emerald-700 text-emerald-300'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : darkMode
                          ? 'bg-slate-900 border-slate-600 hover:bg-slate-800 text-slate-100'
                          : 'bg-white border-amber-300 hover:bg-amber-100/60 text-[#111827] shadow-2xs'
                    }`}
                  >
                    {wrapUpCopied ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-500 shrink-0" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3 opacity-75 shrink-0" />
                        <span>Copy &quot;Wrap up &amp; checkpoint&quot;</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })()}

            {/* First-Frame WIP Verified Early Preview */}
            {hasFirstFrameWip(selectedTask) && selectedTask.thumbnail && (
              <div
                className={`rounded-lg border p-2.5 flex items-center gap-3 ${
                  darkMode
                    ? 'bg-slate-800/70 border-slate-700'
                    : 'bg-[#f8f9fb] border-[#e5e7eb]'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    openMediaLightbox({
                      src: selectedTask.thumbnail,
                      title: `${stripAudioJargon(selectedTask.title)} · Early preview`,
                      subtitle: 'First verified frame while full batch finishes',
                    })
                  }
                  className={`relative w-16 h-12 rounded-md overflow-hidden border shrink-0 cursor-zoom-in group ${
                    darkMode ? 'bg-slate-900 border-slate-700' : 'bg-white border-[#e5e7eb]'
                  }`}
                >
                  <img
                    src={selectedTask.thumbnail}
                    alt={`${selectedTask.title} early preview`}
                    className="w-full h-full object-contain"
                  />
                  <span className="absolute inset-0 bg-black/0 group-hover:bg-black/30 flex items-center justify-center transition-colors">
                    <ZoomIn className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100" />
                  </span>
                </button>
                <div className="min-w-0 space-y-0.5">
                  <div
                    className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                      darkMode ? 'text-slate-100' : 'text-[#111827]'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span>Early preview ready</span>
                  </div>
                  <p className={`text-[11px] leading-snug ${mutedTextCls}`}>
                    First look is ready while the rest of the walk cycle finishes.
                  </p>
                </div>
              </div>
            )}

            {/* Streamer Note */}
            <div
              className={`rounded-lg border px-3 py-2.5 ${
                darkMode
                  ? 'bg-slate-800/70 border-slate-700'
                  : 'bg-[#f8f9fb] border-[#e5e7eb]'
              }`}
            >
              <div className={`text-[12px] font-medium mb-1 ${mutedTextCls}`}>Streamer note</div>
              <p
                className={`text-[12.5px] leading-[1.5] ${
                  darkMode ? 'text-slate-100' : 'text-[#111827]'
                }`}
              >
                {stripAudioJargon(selectedTask.userPromptQuote)}
              </p>
              {/* Waiting on dependency pill (editable inline for queued/in-progress items) */}
              <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                <span className={`text-[11px] font-medium ${mutedTextCls}`}>Waiting on:</span>
                {waitingOnByTaskId[selectedTask.id] ? (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                      darkMode
                        ? 'bg-amber-950/60 border-amber-500/50 text-amber-200'
                        : 'bg-amber-50 border-amber-300 text-amber-800'
                    }`}
                  >
                    <span>{waitingOnByTaskId[selectedTask.id]}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setWaitingOnByTaskId((prev) => {
                          const next = { ...prev };
                          delete next[selectedTask.id];
                          return next;
                        })
                      }
                      aria-label="Clear dependency"
                      className="hover:opacity-100 opacity-75 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const dep =
                        tasks.find((t) => t.id !== selectedTask.id && t.column !== 'done')?.title ||
                        'Art pass approval';
                      setWaitingOnByTaskId((prev) => ({
                        ...prev,
                        [selectedTask.id]: stripAudioJargon(dep).slice(0, 32),
                      }));
                    }}
                    className={`px-2 py-0.5 rounded-full border text-[10.5px] font-medium cursor-pointer transition-colors ${secondaryBtnCls}`}
                  >
                    + Mark waiting on…
                  </button>
                )}
              </div>
            </div>

            {/* Interactive Step Checklist (- [ ]) + Resume Next Step in AI Queue */}
            {(() => {
              const steps = checklistsByTaskId[selectedTask.id] ?? [
                { id: `${selectedTask.id}-s1`, text: 'Verify visual silhouette & scale in scene', done: selectedTask.column === 'done' || selectedTask.column === 'review' },
                { id: `${selectedTask.id}-s2`, text: 'Run quick playtest feel & hitbox check', done: selectedTask.column === 'done' },
                { id: `${selectedTask.id}-s3`, text: 'Capture before/after proof frame', done: selectedTask.column === 'done' },
              ];
              const doneCount = steps.filter((s) => s.done).length;
              const nextUnchecked = steps.find((s) => !s.done);
              const updateSteps = (next: { id: string; text: string; done: boolean }[]) =>
                setChecklistsByTaskId((prev) => ({ ...prev, [selectedTask.id]: next }));
              return (
                <div
                  className={`rounded-xl border p-3 space-y-2 ${
                    darkMode ? 'bg-slate-800/50 border-slate-700' : 'bg-white border-[#e5e7eb]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <CheckSquare className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                      <span className={`text-[12px] font-semibold ${darkMode ? 'text-slate-100' : 'text-[#111827]'}`}>
                        Step checklist
                      </span>
                      <span className={`text-[11px] tabular-nums ${mutedTextCls}`}>
                        {doneCount}/{steps.length}
                      </span>
                    </div>
                    {nextUnchecked && (
                      <button
                        type="button"
                        onClick={() => {
                          onAddToReviewQueue({
                            targetId: selectedTask.id,
                            targetName: stripAudioJargon(selectedTask.title),
                            tab: 'kanban',
                            note: `Resume task "${stripAudioJargon(selectedTask.title)}" — next unchecked step: ${nextUnchecked.text}`,
                            attachments: [],
                            action: 'request-change',
                          });
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                          darkMode
                            ? 'bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/35'
                            : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                        }`}
                      >
                        <ArrowRight className="w-3 h-3" />
                        <span>Resume next step</span>
                      </button>
                    )}
                  </div>
                  <div className="space-y-1">
                    {steps.map((step) => (
                      <div key={step.id} className="group/step flex items-center gap-2 text-[12px]">
                        <button
                          type="button"
                          onClick={() =>
                            updateSteps(
                              steps.map((s) => (s.id === step.id ? { ...s, done: !s.done } : s))
                            )
                          }
                          aria-label={step.done ? `Mark "${step.text}" incomplete` : `Mark "${step.text}" done`}
                          className="shrink-0 cursor-pointer text-indigo-400 hover:text-indigo-300"
                        >
                          {step.done ? <CheckSquare className="w-3.5 h-3.5 text-emerald-500" /> : <Square className="w-3.5 h-3.5" />}
                        </button>
                        <span
                          className={`flex-1 min-w-0 leading-snug ${
                            step.done
                              ? `line-through ${mutedTextCls}`
                              : darkMode
                                ? 'text-slate-200'
                                : 'text-[#1f2937]'
                          }`}
                        >
                          {step.text}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove step ${step.text}`}
                          onClick={() => updateSteps(steps.filter((s) => s.id !== step.id))}
                          className="opacity-0 group-hover/step:opacity-100 p-0.5 text-slate-400 hover:text-red-400 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = newStepDraft.trim().replace(/^-\s*\[\s*\]\s*/, '');
                      if (!clean) return;
                      updateSteps([...steps, { id: `step-${Date.now().toString(36)}`, text: clean, done: false }]);
                      setNewStepDraft('');
                    }}
                    className="flex items-center gap-1.5 pt-1"
                  >
                    <input
                      type="text"
                      value={newStepDraft}
                      onChange={(e) => setNewStepDraft(e.target.value)}
                      placeholder="- [ ] Add step..."
                      className={`flex-1 h-7 px-2 rounded-md border text-[11.5px] outline-none ${
                        darkMode
                          ? 'bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500'
                          : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827] placeholder:text-slate-400'
                      }`}
                    />
                    <button
                      type="submit"
                      disabled={!newStepDraft.trim()}
                      className={`h-7 px-2 rounded-md border text-[11px] font-medium cursor-pointer disabled:opacity-40 ${secondaryBtnCls}`}
                    >
                      Add
                    </button>
                  </form>
                </div>
              );
            })()}

            {/* Before & After Proof */}
            {selectedTask.proof && (
              <div
                className={`pt-3.5 border-t space-y-2.5 ${
                  darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <h4
                    className={`text-[12.5px] font-semibold whitespace-nowrap ${
                      darkMode ? 'text-slate-100' : 'text-[#111827]'
                    }`}
                  >
                    Before &amp; after proof
                  </h4>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setHighlightChanges((v) => !v)}
                      aria-pressed={highlightChanges}
                      title="Highlight what changed between Before and After"
                      className={`flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        highlightChanges
                          ? darkMode
                            ? 'bg-amber-400 border-amber-400 text-slate-950'
                            : 'bg-[#111827] border-[#111827] text-white'
                          : secondaryBtnCls
                      }`}
                    >
                      <Flame className="w-3 h-3" />
                      <span>Highlight changes</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setCompareMode((m) => (m === 'side_by_side' ? 'slider' : 'side_by_side'))
                      }
                      title="Switch between side-by-side and split slider"
                      aria-label="Toggle compare layout"
                      className={`p-1 rounded-md border cursor-pointer transition-colors ${secondaryBtnCls}`}
                    >
                      {compareMode === 'side_by_side' ? (
                        <SlidersHorizontal className="w-3 h-3" />
                      ) : (
                        <Columns2 className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Flexible Version Stack Compare (choose Left & Right Pass independently) */}
                <div className="flex items-center justify-between gap-2 text-[11px] flex-wrap">
                  <div className="inline-flex items-center gap-1">
                    <span className={mutedTextCls}>Left:</span>
                    {([1, 2, 3] as ProofPassNumber[]).map((p) => {
                      const activeLeft = (compareLeftPassByTaskId[selectedTask.id] ?? 1) === p;
                      return (
                        <button
                          key={`left-${p}`}
                          type="button"
                          onClick={() =>
                            setCompareLeftPassByTaskId((prev) => ({
                              ...prev,
                              [selectedTask.id]: p,
                            }))
                          }
                          className={`px-1.5 py-0.5 rounded border text-[10.5px] font-medium cursor-pointer ${
                            activeLeft
                              ? darkMode
                                ? 'bg-indigo-500/30 border-indigo-400 text-indigo-100'
                                : 'bg-indigo-50 border-indigo-400 text-indigo-800'
                              : secondaryBtnCls
                          }`}
                        >
                          Pass {p}
                        </button>
                      );
                    })}
                  </div>
                  <div className="inline-flex items-center gap-1">
                    <span className={mutedTextCls}>Right:</span>
                    {([1, 2, 3] as ProofPassNumber[]).map((p) => {
                      const activeRight = (selectedPassByTaskId[selectedTask.id] ?? 3) === p;
                      return (
                        <button
                          key={`right-${p}`}
                          type="button"
                          onClick={() =>
                            setSelectedPassByTaskId((prev) => ({
                              ...prev,
                              [selectedTask.id]: p,
                            }))
                          }
                          className={`px-1.5 py-0.5 rounded border text-[10.5px] font-medium cursor-pointer ${
                            activeRight
                              ? darkMode
                                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                                : 'bg-emerald-50 border-emerald-400 text-emerald-800'
                              : secondaryBtnCls
                          }`}
                        >
                          Pass {p}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {compareMode === 'side_by_side' ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          openMediaLightbox({
                            src: selectedTask.proof!.beforeImage,
                            title: `${stripAudioJargon(selectedTask.title)} · Before`,
                            subtitle: selectedTask.proof!.beforeLabel || 'Before update',
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openMediaLightbox({
                              src: selectedTask.proof!.beforeImage,
                              title: `${stripAudioJargon(selectedTask.title)} · Before`,
                              subtitle: selectedTask.proof!.beforeLabel || 'Before update',
                            });
                          }
                        }}
                        title="Click to zoom Before image"
                        className={`relative aspect-[16/10] rounded-lg overflow-hidden bg-slate-900 border cursor-zoom-in group ${
                          darkMode ? 'border-slate-700' : 'border-[#e5e7eb]'
                        }`}
                      >
                        <img
                          src={selectedTask.proof.beforeImage}
                          alt="Before"
                          className="w-full h-full object-contain"
                        />
                        <span className="absolute bottom-1.5 right-1.5 p-1 rounded bg-slate-950/75 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                          <ZoomIn className="w-3 h-3" />
                        </span>
                      </div>
                      <div className={`text-[11px] font-medium ${mutedTextCls}`}>Before</div>
                    </div>

                    <div className="space-y-1">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          openMediaLightbox({
                            src: selectedTask.proof!.afterImage,
                            title: `${stripAudioJargon(selectedTask.title)} · After`,
                            subtitle: selectedTask.proof!.summary,
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openMediaLightbox({
                              src: selectedTask.proof!.afterImage,
                              title: `${stripAudioJargon(selectedTask.title)} · After`,
                              subtitle: selectedTask.proof!.summary,
                            });
                          }
                        }}
                        title="Click to zoom After image"
                        className={`relative aspect-[16/10] rounded-lg overflow-hidden bg-slate-900 border cursor-zoom-in group ${
                          highlightChanges
                            ? 'border-amber-400 ring-1 ring-amber-400/50'
                            : darkMode
                              ? 'border-slate-600'
                              : 'border-[#111827]/30'
                        }`}
                      >
                        <img
                          src={selectedTask.proof.afterImage}
                          alt="After"
                          className="w-full h-full object-contain"
                        />
                        {highlightChanges && (
                          <DiffHeatmapOverlay
                            beforeSrc={selectedTask.proof.beforeImage}
                            afterSrc={selectedTask.proof.afterImage}
                            intensity={diffIntensity}
                          />
                        )}
                        <span className="absolute bottom-1.5 right-1.5 p-1 rounded bg-slate-950/75 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                          <ZoomIn className="w-3 h-3" />
                        </span>
                      </div>
                      <div
                        className={`text-[11px] font-medium ${
                          darkMode ? 'text-slate-100' : 'text-[#111827]'
                        }`}
                      >
                        After
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        openMediaLightbox({
                          src: selectedTask.proof!.afterImage,
                          title: `${stripAudioJargon(selectedTask.title)} · After`,
                          subtitle: selectedTask.proof!.summary,
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openMediaLightbox({
                            src: selectedTask.proof!.afterImage,
                            title: `${stripAudioJargon(selectedTask.title)} · After`,
                            subtitle: selectedTask.proof!.summary,
                          });
                        }
                      }}
                      title="Click to open full-size preview"
                      className={`relative aspect-[16/10] rounded-lg overflow-hidden bg-slate-900 border cursor-zoom-in group ${
                        highlightChanges
                          ? 'border-amber-400 ring-1 ring-amber-400/50'
                          : darkMode
                            ? 'border-slate-700'
                            : 'border-[#e5e7eb]'
                      }`}
                    >
                      <img
                        src={selectedTask.proof.afterImage}
                        alt="After"
                        className="w-full h-full object-contain"
                      />
                      <div
                        className="absolute inset-0 overflow-hidden"
                        style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
                      >
                        <img
                          src={selectedTask.proof.beforeImage}
                          alt="Before"
                          className="w-full h-full object-contain"
                        />
                      </div>
                      {highlightChanges && (
                        <DiffHeatmapOverlay
                          beforeSrc={selectedTask.proof.beforeImage}
                          afterSrc={selectedTask.proof.afterImage}
                          intensity={diffIntensity}
                        />
                      )}
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-white shadow"
                        style={{ left: `${sliderPct}%` }}
                      />
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#111827]/85 text-white text-[10px] font-medium">
                        Before
                      </span>
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-emerald-700/90 text-white text-[10px] font-medium">
                        After
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={sliderPct}
                      aria-label="Before and after split position"
                      onChange={(e) => setSliderPct(Number(e.target.value))}
                      className={`w-full cursor-pointer ${
                        darkMode ? 'accent-white' : 'accent-[#111827]'
                      }`}
                    />
                  </div>
                )}

                {highlightChanges && (
                  <div
                    className={`px-2.5 py-2 rounded-lg border space-y-1.5 text-[11px] ${
                      darkMode
                        ? 'bg-slate-800/80 border-slate-700 text-slate-200'
                        : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">Highlight intensity</span>
                      <span className="tabular-nums font-semibold">{diffIntensity}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={diffIntensity}
                      aria-label="Highlight changes intensity"
                      onChange={(e) => setDiffIntensity(Number(e.target.value))}
                      className="w-full h-1.5 accent-amber-500 cursor-pointer"
                    />
                    <div className={`flex items-center gap-3 text-[10.5px] ${mutedTextCls}`}>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                        Warm lift
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        Contrast shift
                      </span>
                    </div>
                  </div>
                )}

                {/* Plain Human Outcome Pills (Max 2) + Compact 1-Click Inspect Result Link */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTask.proof.metrics.slice(0, 2).map((m) => (
                      <span
                        key={m}
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                          darkMode
                            ? 'bg-slate-800 border-slate-700 text-slate-200'
                            : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                        }`}
                      >
                        {stripAudioJargon(m)}
                      </span>
                    ))}
                  </div>
                  {selectedTaskResult && (
                    <button
                      type="button"
                      onClick={() =>
                        onJumpToResult?.(selectedTaskResult.tab, selectedTaskResult.targetId)
                      }
                      title={selectedTaskResult.ctaLabel}
                      className={`inline-flex items-center gap-1 text-[11.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap hover:underline ${
                        darkMode
                          ? 'text-indigo-300 hover:text-indigo-200'
                          : 'text-indigo-600 hover:text-indigo-800'
                      }`}
                    >
                      <span>Inspect result →</span>
                    </button>
                  )}
                </div>

                {(() => {
                  const ab = getTaskAbCheck(selectedTask);
                  return ab ? renderAbCheckRow(ab) : null;
                })()}
              </div>
            )}

            {/* Direct Result Preview + 1-Click Jump whenever a task has NO Before/After proof */}
            {!selectedTask.proof && selectedTaskResult && (
              <div
                className={`pt-3.5 border-t space-y-2.5 ${
                  darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h4
                    className={`text-[12.5px] font-semibold ${
                      darkMode ? 'text-slate-100' : 'text-[#111827]'
                    }`}
                  >
                    What was created · Inspect result
                  </h4>
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10.5px] font-medium whitespace-nowrap ${
                      selectedTask.column === 'done'
                        ? darkMode
                          ? 'bg-emerald-950/60 border-emerald-800/70 text-emerald-300'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : darkMode
                          ? 'bg-slate-800 border-slate-700 text-slate-300'
                          : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#4b5563]'
                    }`}
                  >
                    {selectedTask.column === 'done' ? 'Finished result' : 'Live preview'}
                  </span>
                </div>

                {selectedTaskResult.kind === 'audio' ? (
                  <div className="space-y-2">
                    <div className="space-y-1.5">
                      {gameAudioTracks.map((track) => {
                        const isPlaying = playingTrackId === track.id;
                        return (
                          <div
                            key={track.id}
                            className={`rounded-lg border px-2.5 py-2 flex items-center gap-2.5 transition-colors ${
                              isPlaying
                                ? darkMode
                                  ? 'bg-slate-800 border-emerald-500/70'
                                  : 'bg-emerald-50/50 border-emerald-400'
                                : darkMode
                                  ? 'bg-slate-800/60 border-slate-700/80'
                                  : 'bg-[#f8f9fb] border-[#e5e7eb]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleTrackPlay(track)}
                              aria-label={isPlaying ? `Pause ${track.name}` : `Play ${track.name}`}
                              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                isPlaying
                                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                  : darkMode
                                    ? 'bg-white text-slate-900 hover:bg-slate-200'
                                    : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                              }`}
                            >
                              {isPlaying ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5 translate-x-[0.5px]" />
                              )}
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`text-[12px] font-semibold truncate ${
                                    darkMode ? 'text-slate-100' : 'text-[#111827]'
                                  }`}
                                >
                                  {track.name}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9.5px] font-medium shrink-0 ${
                                    darkMode
                                      ? 'bg-slate-900 text-slate-300 border border-slate-700'
                                      : 'bg-white text-[#4b5563] border border-[#e5e7eb]'
                                  }`}
                                >
                                  {track.category === 'Music' ? (
                                    <Music className="w-2.5 h-2.5" />
                                  ) : (
                                    <Volume2 className="w-2.5 h-2.5" />
                                  )}
                                  <span>{track.category}</span>
                                </span>
                              </div>
                              <div className={`text-[10.5px] truncate ${mutedTextCls}`}>
                                {stripAudioJargon(track.purpose)}
                              </div>
                            </div>

                            <div className="flex items-end gap-[2px] h-4 w-12 shrink-0">
                              {AUDIO_PREVIEW_BARS.map((h, i) => (
                                <span
                                  key={i}
                                  style={{
                                    height: `${Math.max(22, isPlaying ? ((h + i * 19) % 100) : h)}%`,
                                  }}
                                  className={`flex-1 rounded-full transition-[height,background-color] duration-150 ${
                                    isPlaying
                                      ? 'bg-emerald-500 animate-pulse'
                                      : darkMode
                                        ? 'bg-slate-600'
                                        : 'bg-[#cbd5e1]'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => onJumpToResult?.('sounds')}
                      className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer shadow-2xs ${
                        darkMode
                          ? 'bg-indigo-500 hover:bg-indigo-400 text-white'
                          : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                      }`}
                    >
                      <Volume2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Open in Sounds Lab →</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {selectedTaskResult.previewImage && (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          openMediaLightbox({
                            src: selectedTaskResult.previewImage!,
                            title: stripAudioJargon(selectedTask.title),
                            subtitle: stripAudioJargon(selectedTask.codexReplySummary),
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openMediaLightbox({
                              src: selectedTaskResult.previewImage!,
                              title: stripAudioJargon(selectedTask.title),
                              subtitle: stripAudioJargon(selectedTask.codexReplySummary),
                            });
                          }
                        }}
                        title="Click to zoom full result preview"
                        className={`relative aspect-[16/10] w-full rounded-lg overflow-hidden border cursor-zoom-in group ${
                          darkMode
                            ? 'bg-slate-950 border-slate-700'
                            : 'bg-[#f8f9fb] border-[#e5e7eb]'
                        }`}
                      >
                        <img
                          src={selectedTaskResult.previewImage}
                          alt={stripAudioJargon(selectedTask.title)}
                          className="w-full h-full object-contain"
                        />
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950/80 text-white text-[10.5px] font-medium opacity-85 group-hover:opacity-100 transition-opacity">
                          <ZoomIn className="w-3 h-3" />
                          <span>Zoom</span>
                        </span>
                      </div>
                    )}

                    <p className={`text-[11.5px] leading-snug ${mutedTextCls}`}>
                      {selectedTaskResult.previewCaption}
                    </p>

                    <button
                      type="button"
                      onClick={() =>
                        onJumpToResult?.(selectedTaskResult.tab, selectedTaskResult.targetId)
                      }
                      className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer shadow-2xs ${
                        darkMode
                          ? 'bg-indigo-500 hover:bg-indigo-400 text-white'
                          : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                      }`}
                    >
                      <span>{selectedTaskResult.ctaLabel}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  </div>
                )}

                {(() => {
                  const ab = getTaskAbCheck(selectedTask);
                  return ab ? renderAbCheckRow(ab) : null;
                })()}
              </div>
            )}

            {/* What your AI did + Collapsible Steps taken activity log */}
            <div
              className={`pt-3.5 border-t space-y-2 ${
                darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h4
                  className={`text-[13px] font-semibold ${
                    darkMode ? 'text-slate-100' : 'text-[#111827]'
                  }`}
                >
                  What your AI did
                </h4>
                <button
                  type="button"
                  onClick={() => setStepsLogOpen((v) => !v)}
                  className={`text-[11px] font-medium cursor-pointer hover:underline ${mutedTextCls}`}
                >
                  {stepsLogOpen
                    ? `Hide steps (${selectedTask.steps.length})`
                    : `Steps taken (${selectedTask.steps.length})`}
                </button>
              </div>
              <p
                className={`text-[12.5px] leading-[1.5] ${
                  darkMode ? 'text-slate-300' : 'text-[#4b5563]'
                }`}
              >
                {stripAudioJargon(selectedTask.codexReplySummary)}
              </p>
              {stepsLogOpen && (
              <div className="space-y-1.5 pt-0.5">
                {selectedTask.steps.map((step, i) => (
                  <div key={i} className="flex items-start gap-2 text-[12px] leading-snug">
                    {step.done ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <Circle
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                          step.active ? 'text-amber-500' : 'text-slate-400'
                        }`}
                      />
                    )}
                    <span
                      className={
                        step.done
                          ? mutedTextCls
                          : darkMode
                            ? 'font-medium text-slate-100'
                            : 'font-medium text-[#111827]'
                      }
                    >
                      {stripAudioJargon(step.label)}
                    </span>
                  </div>
                ))}
              </div>
              )}
            </div>
          </div>

          {/* Drawer Sticky Footer: Keyed Inline Media Prompt + State-Honest Actions + Inline Revert Confirmation */}
          <div
            className={`p-3.5 border-t space-y-2.5 shrink-0 ${
              darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-[#e5e7eb]'
            }`}
          >
            {actionFeedback && (
              <div
                className={`px-2.5 py-1 rounded-md border text-[11.5px] font-medium text-center ${
                  darkMode
                    ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                {actionFeedback}
              </div>
            )}

            <InlineMediaPrompt
              key={selectedTask.id}
              segments={activeFollowUpSegments}
              onChangeSegments={handleChangeFollowUpSegments}
              placeholder={`Add a note for "${stripAudioJargon(selectedTask.title)}" or drop an image, video, GIF, or file...`}
              darkMode={darkMode}
              minHeightClass="min-h-[68px]"
            />

            {/* Inline Revert Confirmation Bar */}
            {confirmingRevert ? (
              <div
                role="alertdialog"
                aria-label="Confirm revert to Before"
                className={`rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${
                  darkMode
                    ? 'bg-rose-950/50 border-rose-700/70 text-rose-100'
                    : 'bg-rose-50 border-rose-200 text-rose-950'
                }`}
              >
                <span className="text-[12px] font-semibold">Revert to Before?</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleQueueFollowUp(selectedTask, true)}
                    className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11.5px] font-semibold cursor-pointer transition-colors"
                  >
                    Yes, queue revert
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingRevert(false)}
                    className={`px-2.5 py-1 rounded-md border text-[11.5px] font-medium cursor-pointer transition-colors ${secondaryBtnCls}`}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                {isNotReadyForApproval ? (
                  <>
                    {/* For queued/in_progress tasks: Promote Queue note as PRIMARY */}
                    <button
                      type="button"
                      onClick={() => handleQueueFollowUp(selectedTask, false)}
                      disabled={!hasFollowUpContent}
                      className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-medium shadow-2xs transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                        darkMode
                          ? 'bg-white hover:bg-slate-200 text-slate-900'
                          : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Queue note</span>
                    </button>

                    {/* DISABLED Approve with explicit honest tooltip */}
                    <button
                      type="button"
                      disabled
                      title="Not ready for approval yet"
                      className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-[12px] font-medium opacity-45 cursor-not-allowed whitespace-nowrap ${
                        darkMode
                          ? 'border-slate-700 bg-slate-800 text-slate-400'
                          : 'border-[#e5e7eb] bg-[#f8f9fb] text-[#6b7280]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleApproveTask(selectedTask)}
                      className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-[12px] font-medium shadow-2xs transition-colors cursor-pointer ${
                        darkMode
                          ? 'bg-white hover:bg-slate-200 text-slate-900'
                          : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleQueueFollowUp(selectedTask, false)}
                      disabled={!hasFollowUpContent}
                      className={`flex items-center justify-center gap-1 px-3 py-2 rounded-lg border disabled:opacity-40 text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${secondaryBtnCls}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Queue note</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setConfirmingRevert(true)}
                  title="Revert back to Before version"
                  className={`flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${secondaryBtnCls}`}
                >
                  <RotateCcw className="w-3.5 h-3.5 opacity-75" />
                  <span>Revert</span>
                </button>
              </div>
            )}
          </div>
          </aside>
        </>
      )}

      {/* Focused Review Inbox Stepper Overlay (Approve · Tweak · Inspect · Next →) */}
      {inboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setInboxOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Review Inbox"
            className={`w-full max-w-[680px] rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
              darkMode
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-[#e5e7eb] text-[#111827]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Stepper Header */}
            <div
              className={`px-5 py-3 border-b flex items-center justify-between gap-3 ${
                darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                <h3 className="text-[14px] font-semibold tracking-[-0.015em]">Review Inbox</h3>
                {reviewInboxTasks.length > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-medium tabular-nums ${
                      darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-200'
                        : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                    }`}
                  >
                    {safeInboxIndex + 1} of {reviewInboxTasks.length} Ready
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {reviewInboxTasks.length > 1 && (
                  <div className="flex items-center gap-1 mr-1">
                    <button
                      type="button"
                      onClick={() => {
                        setInboxIndex(
                          (i) => (i - 1 + reviewInboxTasks.length) % reviewInboxTasks.length
                        );
                        setInboxTweakOpen(false);
                        setInboxTweakText('');
                      }}
                      title="Previous item (←)"
                      aria-label="Previous waiting item"
                      className={`p-1 rounded-md border transition-colors cursor-pointer ${secondaryBtnCls}`}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInboxIndex((i) => (i + 1) % reviewInboxTasks.length);
                        setInboxTweakOpen(false);
                        setInboxTweakText('');
                      }}
                      title="Next item (→)"
                      aria-label="Next waiting item"
                      className={`p-1 rounded-md border transition-colors cursor-pointer ${secondaryBtnCls}`}
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setInboxOpen(false)}
                  aria-label="Close Review Inbox"
                  className={`p-1 rounded-md cursor-pointer transition-colors ${
                    darkMode
                      ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                      : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Stepper Content */}
            {activeInboxTask ? (
              <>
                <div className="p-5 space-y-4 overflow-y-auto max-h-[70vh]">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-[16px] font-semibold tracking-[-0.015em]">
                        {stripAudioJargon(activeInboxTask.title)}
                      </h4>
                      {renderOriginPill(activeInboxTask)}
                    </div>
                    <p className={`text-[12px] mt-0.5 ${mutedTextCls}`}>
                      {stripAudioJargon(activeInboxTask.codexReplySummary)}
                    </p>
                  </div>

                  {activeInboxTask.proof ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            openMediaLightbox({
                              src: activeInboxTask.proof!.beforeImage,
                              title: `${stripAudioJargon(activeInboxTask.title)} · Before`,
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openMediaLightbox({
                                src: activeInboxTask.proof!.beforeImage,
                                title: `${stripAudioJargon(activeInboxTask.title)} · Before`,
                              });
                            }
                          }}
                          className="relative aspect-[16/10] rounded-xl overflow-hidden bg-slate-900 border border-slate-700/50 cursor-zoom-in"
                        >
                          <img
                            src={activeInboxTask.proof.beforeImage}
                            alt="Before"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className={`text-[11px] font-medium ${mutedTextCls}`}>Before</div>
                      </div>
                      <div className="space-y-1">
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            openMediaLightbox({
                              src: activeInboxTask.proof!.afterImage,
                              title: `${stripAudioJargon(activeInboxTask.title)} · After`,
                              subtitle: activeInboxTask.proof!.summary,
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              openMediaLightbox({
                                src: activeInboxTask.proof!.afterImage,
                                title: `${stripAudioJargon(activeInboxTask.title)} · After`,
                                subtitle: activeInboxTask.proof!.summary,
                              });
                            }
                          }}
                          className="relative aspect-[16/10] rounded-xl overflow-hidden bg-slate-900 border border-slate-600 cursor-zoom-in"
                        >
                          <img
                            src={activeInboxTask.proof.afterImage}
                            alt="After"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div
                          className={`text-[11px] font-medium ${
                            darkMode ? 'text-slate-100' : 'text-[#111827]'
                          }`}
                        >
                          After
                        </div>
                      </div>
                    </div>
                  ) : activeInboxTask.thumbnail ? (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        openMediaLightbox({
                          src: activeInboxTask.thumbnail,
                          title: stripAudioJargon(activeInboxTask.title),
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openMediaLightbox({
                            src: activeInboxTask.thumbnail,
                            title: stripAudioJargon(activeInboxTask.title),
                          });
                        }
                      }}
                      className={`aspect-[16/9] rounded-xl overflow-hidden border flex items-center justify-center cursor-zoom-in ${
                        darkMode
                          ? 'bg-slate-950 border-slate-800'
                          : 'bg-[#f8f9fb] border-[#e5e7eb]'
                      }`}
                    >
                      <img
                        src={activeInboxTask.thumbnail}
                        alt={activeInboxTask.title}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : null}

                  <div
                    className={`rounded-xl border px-3.5 py-2.5 ${
                      darkMode
                        ? 'bg-slate-800/70 border-slate-700'
                        : 'bg-[#f8f9fb] border-[#e5e7eb]'
                    }`}
                  >
                    <div className={`text-[11px] font-medium mb-0.5 ${mutedTextCls}`}>
                      Your direction
                    </div>
                    <p className="text-[12.5px] leading-relaxed">
                      {stripAudioJargon(activeInboxTask.userPromptQuote)}
                    </p>
                  </div>

                  {inboxTweakOpen && (
                    <div className="flex items-center gap-2">
                      <input
                        autoFocus
                        value={inboxTweakText}
                        onChange={(e) => setInboxTweakText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSubmitInboxTweak(activeInboxTask);
                        }}
                        placeholder="Describe what to tweak in plain English..."
                        className={`flex-1 px-3 py-2 rounded-lg border text-[12.5px] outline-none ${
                          darkMode
                            ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-400'
                            : 'bg-white border-[#d1d5db] text-[#111827] focus:border-[#111827]'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => handleSubmitInboxTweak(activeInboxTask)}
                        disabled={!inboxTweakText.trim()}
                        className={`px-3 py-2 rounded-lg text-[12px] font-medium disabled:opacity-40 cursor-pointer shrink-0 ${
                          darkMode
                            ? 'bg-white text-slate-900 hover:bg-slate-200'
                            : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                        }`}
                      >
                        Queue tweak
                      </button>
                    </div>
                  )}
                </div>

                {/* Stepper Action Bar: Approve · Tweak · Inspect · Next → */}
                <div
                  className={`px-5 py-3 border-t flex flex-wrap items-center justify-between gap-2 ${
                    darkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-[#f8f9fb] border-[#e5e7eb]'
                  }`}
                >
                  <span className={`text-[11px] ${mutedTextCls}`}>
                    {snoozeToast || '← / → step · A approve · S snooze'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTasks((prev) => {
                          const idx = prev.findIndex((t) => t.id === activeInboxTask.id);
                          if (idx === -1) return prev;
                          const next = [...prev];
                          const [moved] = next.splice(idx, 1);
                          next.push(moved);
                          return next;
                        });
                        setInboxTweakOpen(false);
                        setInboxTweakText('');
                        setSnoozeToast(
                          `Snoozed "${stripAudioJargon(activeInboxTask.title)}" to end of inbox`
                        );
                        window.setTimeout(() => setSnoozeToast(null), 1800);
                      }}
                      title="Move to the end of your review inbox for later (S)"
                      className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${secondaryBtnCls}`}
                    >
                      <span>Snooze (S)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleApproveTask(activeInboxTask);
                        setInboxTweakOpen(false);
                        setInboxTweakText('');
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[12px] font-medium shadow-2xs transition-colors cursor-pointer ${
                        darkMode
                          ? 'bg-white text-slate-900 hover:bg-slate-200'
                          : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setInboxTweakOpen((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                        inboxTweakOpen
                          ? darkMode
                            ? 'border-white bg-slate-800 text-white'
                            : 'border-[#111827] bg-white text-[#111827]'
                          : secondaryBtnCls
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Tweak</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTaskId(activeInboxTask.id);
                        setInboxOpen(false);
                      }}
                      className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${secondaryBtnCls}`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Inspect</span>
                    </button>

                    <button
                      type="button"
                      disabled={reviewInboxTasks.length <= 1}
                      title={
                        reviewInboxTasks.length > 1
                          ? 'Step to next waiting item'
                          : 'Only 1 item waiting right now'
                      }
                      onClick={() => {
                        setInboxIndex((i) => (i + 1) % reviewInboxTasks.length);
                        setInboxTweakOpen(false);
                        setInboxTweakText('');
                      }}
                      className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg border text-[12px] font-medium transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer ${secondaryBtnCls}`}
                    >
                      <span>Next →</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="p-8 text-center space-y-3">
                <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-[14px] font-semibold">All caught up</h4>
                  <p className={`text-[12px] ${mutedTextCls}`}>
                    No items waiting for review right now.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInboxOpen(false)}
                  className={`px-4 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer ${
                    darkMode ? 'bg-white text-slate-900' : 'bg-[#111827] text-white'
                  }`}
                >
                  Back to board
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      <SpeedTriageModal
        open={speedTriageOpen}
        onClose={() => setSpeedTriageOpen(false)}
        tasks={gameTasks}
        darkMode={darkMode}
        onApproveTask={(task) => {
          setTasks((prev) =>
            prev.map((t) =>
              t.id === task.id ? { ...t, column: 'done', statusBadge: 'Approved', statusTone: 'emerald' } : t
            )
          );
          onAddToReviewQueue({
            targetId: task.id,
            targetName: stripAudioJargon(task.title),
            tab: 'kanban',
            note: `Approved "${stripAudioJargon(task.title)}" in Speed Triage.`,
            attachments: [],
            action: 'approve',
          });
        }}
        onReviseTask={(task, note) => {
          onAddToReviewQueue({
            targetId: task.id,
            targetName: stripAudioJargon(task.title),
            tab: 'kanban',
            note,
            attachments: [],
            action: 'request-change',
          });
        }}
        onDropTask={(task) => {
          const snapshot = tasks;
          setTasks((prev) => prev.filter((t) => t.id !== task.id));
          onTriggerUndoToast?.(`Dropped "${stripAudioJargon(task.title)}"`, () => setTasks(snapshot));
        }}
      />
    </div>
  );
};
