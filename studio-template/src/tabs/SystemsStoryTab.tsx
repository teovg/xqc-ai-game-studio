import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Backpack,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clipboard,
  Copy,
  CornerDownRight,
  Download,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  GripVertical,
  Hammer,
  HeartPulse,
  Home,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Link2,
  Lock,
  MapPin,
  Maximize2,
  MessageSquarePlus,
  Mic,
  Minus,
  OctagonX,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  Pause,
  Pencil,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Search,
  Signpost,
  Sliders,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Undo2,
  Unlock,
  Upload,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  BibleToStorySyncEntry,
  GameId,
  GameProjectMeta,
  InlinePromptSegment,
  ReviewQueueAction,
  StoryEntityRef,
  StoryGroupZone,
  StoryNodeMediaItem,
  StoryNodeProdStatus,
  SyncedStoryNodeEntry,
} from '../types/studio';
import type { NormalizedStudioDataset } from '../utils/studioAdapters';
import type { StudioTab } from '../components/TopBar';
import type { AttachedMedia } from '../components/FloatingPromptBox';
import { InlineMediaPrompt } from '../components/InlineMediaPrompt';
import { openMediaLightbox } from '../components/MediaLightbox';
import { ResizeHandle } from '../components/ResizeHandle';
import { EconomyMonteCarloPanel } from '../components/EconomyMonteCarloPanel';
import { downloadJsonFile } from '../utils/colorPalette';
import {
  StudioContextMenu,
  useContextMenu,
  type ContextMenuItem,
} from '../components/StudioContextMenu';
import { isEditableTarget, useStudioHistory } from '../hooks/useStudioHistory';
import { useGlobalPaste } from '../hooks/useGlobalPaste';
import { useReviewTriage } from '../hooks/useReviewTriage';

type AddToReviewQueueFn = (entry: {
  targetId?: string;
  targetName: string;
  tab: StudioTab;
  note: string;
  attachments: AttachedMedia[];
  action: ReviewQueueAction;
}) => void;

interface SystemsStoryTabProps {
  activeGame: GameId;
  activeProject: GameProjectMeta;
  darkMode: boolean;
  masterMuted: boolean;
  onAddToReviewQueue: AddToReviewQueueFn;
  onOpenBibleSection?: (sectionId: string) => void;
  onSyncNodeToBible?: (entry: SyncedStoryNodeEntry) => void;
  dataset?: NormalizedStudioDataset;
  syncedBibleUpdates?: BibleToStorySyncEntry[];
  onNavigateToAsset?: (assetId: string) => void;
  onTriggerUndoToast?: (message: string, undo: () => void) => void;
}

type ActiveView = 'story' | 'mechanics';
type SystemsCatFilter =
  | 'all'
  | 'story_beats'
  | 'branching_events'
  | 'endings'
  | 'combat_rules';
type ProdStatusFilter = 'all' | StoryNodeProdStatus;

const LAST_LANTERN_SCENES = [
  'Intro & Opening',
  'Stage 1 · Emberfall',
  'Stage 2 · Marigold Vale',
  'Endings',
] as const;

const SPACE_HOOPS_SCENES = ['Tip-Off & 1v1', 'Overtime', 'Post-Match'] as const;

interface ImpactPiece {
  id: string;
  label: string;
  kind: 'pause' | 'shake' | 'vfx' | 'sfx';
}

interface MechanicRule {
  id: string;
  scene: string;
  when: string;
  then: string;
  audioPath?: string;
  hitPauseMs: number;
  screenShake: number;
  pieces: ImpactPiece[];
  defaultDirection: string;
}

type ArrowWeight = 'normal' | 'bold' | 'huge';
type EdgeRoutingStyle = 'orthogonal' | 'straight' | 'curved';
type LoopIconKey =
  | 'story'
  | 'health'
  | 'food'
  | 'crossroads'
  | 'alert'
  | 'stop'
  | 'loot'
  | 'combat'
  | 'cast'
  | 'home'
  | 'trophy'
  | 'loop';

const ARROW_WEIGHT_SPEC: Record<
  ArrowWeight,
  {
    strokeWidth: number;
    litStrokeWidth: number;
    markerSize: number;
    refX: number;
    trimEnd: number;
    path: string;
  }
> = {
  normal: {
    strokeWidth: 2.5,
    litStrokeWidth: 3.75,
    markerSize: 10,
    refX: 1.5,
    trimEnd: 9.5,
    path: 'M 0 0 L 10 5 L 0 10 z',
  },
  bold: {
    strokeWidth: 4.5,
    litStrokeWidth: 6,
    markerSize: 14,
    refX: 1.5,
    trimEnd: 13.5,
    path: 'M 0 0 L 14 7 L 0 14 z',
  },
  huge: {
    strokeWidth: 7,
    litStrokeWidth: 9,
    markerSize: 18,
    refX: 1.5,
    trimEnd: 17.5,
    path: 'M 0 0 L 18 9 L 0 18 z',
  },
};

const LOOP_ICONS: {
  key: LoopIconKey;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  lightCls: string;
  darkCls: string;
}[] = [
  { key: 'story', label: 'Story', Icon: BookOpen, lightCls: 'bg-indigo-50 text-indigo-700', darkCls: 'bg-indigo-950/70 text-indigo-200' },
  { key: 'health', label: 'Status', Icon: HeartPulse, lightCls: 'bg-rose-50 text-rose-700', darkCls: 'bg-rose-950/70 text-rose-200' },
  { key: 'food', label: 'Supply', Icon: Utensils, lightCls: 'bg-amber-50 text-amber-700', darkCls: 'bg-amber-950/70 text-amber-200' },
  { key: 'crossroads', label: 'Choice', Icon: Signpost, lightCls: 'bg-yellow-50 text-yellow-800', darkCls: 'bg-yellow-950/70 text-yellow-200' },
  { key: 'alert', label: 'Event', Icon: AlertTriangle, lightCls: 'bg-orange-50 text-orange-700', darkCls: 'bg-orange-950/70 text-orange-200' },
  { key: 'stop', label: 'Stop', Icon: OctagonX, lightCls: 'bg-red-50 text-red-700', darkCls: 'bg-red-950/70 text-red-200' },
  { key: 'loot', label: 'Gear', Icon: Backpack, lightCls: 'bg-sky-50 text-sky-700', darkCls: 'bg-sky-950/70 text-sky-200' },
  { key: 'combat', label: 'Action', Icon: Swords, lightCls: 'bg-slate-100 text-slate-800', darkCls: 'bg-slate-800 text-slate-100' },
  { key: 'cast', label: 'Cast', Icon: Users, lightCls: 'bg-violet-50 text-violet-700', darkCls: 'bg-violet-950/70 text-violet-200' },
  { key: 'home', label: 'Base', Icon: Home, lightCls: 'bg-emerald-50 text-emerald-700', darkCls: 'bg-emerald-950/70 text-emerald-200' },
  { key: 'trophy', label: 'Win', Icon: Trophy, lightCls: 'bg-emerald-50 text-emerald-700', darkCls: 'bg-emerald-950/70 text-emerald-200' },
  { key: 'loop', label: 'Loop', Icon: RefreshCw, lightCls: 'bg-cyan-50 text-cyan-700', darkCls: 'bg-cyan-950/70 text-cyan-200' },
];

const PROD_STATUS_ORDER: StoryNodeProdStatus[] = ['idea', 'building', 'in_game'];

const PROD_STATUS_META: Record<
  StoryNodeProdStatus,
  { label: string; lightCls: string; darkCls: string; dotCls: string }
> = {
  idea: {
    label: 'Idea',
    lightCls: 'bg-slate-100 text-slate-700 border-slate-300',
    darkCls: 'bg-slate-800 text-slate-200 border-slate-600',
    dotCls: 'bg-slate-400',
  },
  building: {
    label: 'Building',
    lightCls: 'bg-amber-100 text-amber-900 border-amber-300',
    darkCls: 'bg-amber-950/85 text-amber-200 border-amber-500/60',
    dotCls: 'bg-amber-500',
  },
  in_game: {
    label: 'In Game',
    lightCls: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    darkCls: 'bg-emerald-950/85 text-emerald-200 border-emerald-500/60',
    dotCls: 'bg-emerald-500',
  },
};

type GroupTone = NonNullable<StoryGroupZone['tone']>;

const GROUP_TONES: {
  id: GroupTone;
  label: string;
  swatchCls: string;
  lightFrameCls: string;
  darkFrameCls: string;
  lightHeaderCls: string;
  darkHeaderCls: string;
}[] = [
  {
    id: 'neutral',
    label: 'Neutral',
    swatchCls: 'bg-slate-400',
    lightFrameCls: 'bg-slate-200/35 border-slate-300/90',
    darkFrameCls: 'bg-slate-800/30 border-slate-700/90',
    lightHeaderCls: 'bg-slate-200/80 text-slate-800 border-slate-300/80',
    darkHeaderCls: 'bg-slate-800/90 text-slate-100 border-slate-700/80',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    swatchCls: 'bg-indigo-500',
    lightFrameCls: 'bg-indigo-100/35 border-indigo-300/90',
    darkFrameCls: 'bg-indigo-950/25 border-indigo-500/50',
    lightHeaderCls: 'bg-indigo-100/85 text-indigo-950 border-indigo-300/80',
    darkHeaderCls: 'bg-indigo-950/85 text-indigo-100 border-indigo-500/50',
  },
  {
    id: 'amber',
    label: 'Amber',
    swatchCls: 'bg-amber-500',
    lightFrameCls: 'bg-amber-100/35 border-amber-300/90',
    darkFrameCls: 'bg-amber-950/25 border-amber-500/50',
    lightHeaderCls: 'bg-amber-100/85 text-amber-950 border-amber-300/80',
    darkHeaderCls: 'bg-amber-950/85 text-amber-100 border-amber-500/50',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    swatchCls: 'bg-emerald-500',
    lightFrameCls: 'bg-emerald-100/35 border-emerald-300/90',
    darkFrameCls: 'bg-emerald-950/25 border-emerald-500/50',
    lightHeaderCls: 'bg-emerald-100/85 text-emerald-950 border-emerald-300/80',
    darkHeaderCls: 'bg-emerald-950/85 text-emerald-100 border-emerald-500/50',
  },
  {
    id: 'rose',
    label: 'Rose',
    swatchCls: 'bg-rose-500',
    lightFrameCls: 'bg-rose-100/35 border-rose-300/90',
    darkFrameCls: 'bg-rose-950/25 border-rose-500/50',
    lightHeaderCls: 'bg-rose-100/85 text-rose-950 border-rose-300/80',
    darkHeaderCls: 'bg-rose-950/85 text-rose-100 border-rose-500/50',
  },
];

interface StoryNode {
  id: string;
  kind: string;
  scene: string;
  tone: 'neutral' | 'amber' | 'emerald' | 'rose';
  title: string;
  subtitle: string;
  summary: string;
  details: string[];
  media?: StoryNodeMediaItem[];
  bibleDocSlug?: string;
  bibleDocTitle?: string;
  bibleSectionId?: string;
  bibleSectionTitle?: string;
  bibleExcerpt?: string;
  image: string;
  iconKey?: LoopIconKey;
  x: number;
  y: number;
  defaultDirection: string;
  prodStatus?: StoryNodeProdStatus;
  entityRefs?: StoryEntityRef[];
  childBoardId?: string;
  locked?: boolean;
  syncedFromBibleAt?: string;
}

interface StoryEdge {
  id: string;
  key: string;
  fromId: string;
  toId: string;
  fromPort: 'right' | 'bottom';
  tone?: 'default' | 'amber' | 'emerald' | 'rose';
  dashed?: boolean;
  label?: string;
}

interface StoryBoardData {
  id: string;
  title: string;
  parentNodeId?: string;
  nodes: StoryNode[];
  edges: StoryEdge[];
  groups: StoryGroupZone[];
}

interface StoryGraphState {
  boards: Record<string, StoryBoardData>;
}

interface WalkthroughChoice {
  label: string;
  targetId: string;
  edgeKey: string;
  tone?: 'default' | 'amber' | 'emerald' | 'rose';
}

type StoryContextTarget =
  | { kind: 'node'; nodeId: string }
  | { kind: 'edge'; edgeId: string }
  | { kind: 'group'; groupId: string }
  | { kind: 'canvas'; canvasX: number; canvasY: number };

const NODE_W = 244;
const NODE_H = 224;
const GRID_SNAP = 16;

function snapToGrid(value: number): number {
  return Math.max(16, Math.round(value / GRID_SNAP) * GRID_SNAP);
}

function classifyNodeCategory(
  node: StoryNode
): 'story_beats' | 'branching_events' | 'endings' {
  if (node.tone === 'amber' || node.kind.toLowerCase() === 'event') {
    return 'branching_events';
  }
  if (
    node.tone === 'emerald' ||
    node.tone === 'rose' ||
    node.kind === 'Win' ||
    node.kind === 'Loss'
  ) {
    return 'endings';
  }
  return 'story_beats';
}

function isNodeInsideGroup(node: StoryNode, group: StoryGroupZone): boolean {
  const cx = node.x + NODE_W / 2;
  const cy = node.y + NODE_H / 2;
  return cx >= group.x && cx <= group.x + group.w && cy >= group.y && cy <= group.y + group.h;
}

function nextProdStatus(cur?: StoryNodeProdStatus): StoryNodeProdStatus {
  const idx = PROD_STATUS_ORDER.indexOf(cur ?? 'idea');
  return PROD_STATUS_ORDER[(idx + 1) % PROD_STATUS_ORDER.length];
}

const LAST_LANTERN_RULES: MechanicRule[] = [
  {
    id: 'll-rule-cannon',
    scene: 'Stage 1 · Emberfall',
    when: 'Bombard Cannon hits enemy',
    then: '40ms hit pause · camera punch · ember burst',
    audioPath: '/assets/last-lantern/audio/sfx-cannon.mp3',
    hitPauseMs: 40,
    screenShake: 6,
    pieces: [
      { id: 'p-pause', label: 'Hit Pause', kind: 'pause' },
      { id: 'p-shake', label: 'Shake', kind: 'shake' },
      { id: 'p-sparks', label: 'Sparks', kind: 'vfx' },
      { id: 'p-sfx', label: 'Cannon SFX', kind: 'sfx' },
    ],
    defaultDirection: 'Make the cannon blast punchier with slightly bigger ember sparks.',
  },
  {
    id: 'll-rule-ice',
    scene: 'Stage 2 · Marigold Vale',
    when: 'Ice Wall triggers',
    then: '0.6s slow field · frost flash · shatter sound',
    audioPath: '/assets/last-lantern/audio/sfx-ice-wall.mp3',
    hitPauseMs: 25,
    screenShake: 3,
    pieces: [
      { id: 'p-slow', label: 'Slow Field', kind: 'pause' },
      { id: 'p-rim', label: 'Frost Rim', kind: 'vfx' },
      { id: 'p-sfx', label: 'Ice SFX', kind: 'sfx' },
    ],
    defaultDirection: 'Hold the frost flash a beat longer when enemies hit the ice wall.',
  },
  {
    id: 'll-rule-flame',
    scene: 'Stage 1 · Emberfall',
    when: 'Lantern flame drops below 25%',
    then: 'Music dims · red edge pulse · hearth chime',
    audioPath: '/assets/last-lantern/audio/loop-fire.mp3',
    hitPauseMs: 0,
    screenShake: 2,
    pieces: [
      { id: 'p-duck', label: 'Music Dim', kind: 'pause' },
      { id: 'p-pulse', label: 'Edge Pulse', kind: 'vfx' },
      { id: 'p-sfx', label: 'Hearth Loop', kind: 'sfx' },
    ],
    defaultDirection: 'Make the low-flame warning pulse warmer and less jarring.',
  },
];

const SPACE_HOOPS_RULES: MechanicRule[] = [
  {
    id: 'sh-rule-dunk',
    scene: 'Tip-Off & 1v1',
    when: 'Power Dunk connects on rim',
    then: '55ms hit pause · rim bend · plasma ring',
    hitPauseMs: 55,
    screenShake: 8,
    pieces: [
      { id: 'p-pause', label: 'Hit Pause', kind: 'pause' },
      { id: 'p-shake', label: 'Rim Shake', kind: 'shake' },
      { id: 'p-sparks', label: 'Plasma Ring', kind: 'vfx' },
      { id: 'p-sfx', label: 'Rim Thud', kind: 'sfx' },
    ],
    defaultDirection: 'Add a slightly heavier rim thud and brief camera dip on slam.',
  },
  {
    id: 'sh-rule-shot',
    scene: 'Tip-Off & 1v1',
    when: 'Green-zone Jump Shot releases',
    then: 'Crisp arc trail · seam glow · net swish',
    hitPauseMs: 15,
    screenShake: 2,
    pieces: [
      { id: 'p-arc', label: 'Arc Trail', kind: 'vfx' },
      { id: 'p-glow', label: 'Seam Glow', kind: 'vfx' },
      { id: 'p-sfx', label: 'Net Swish', kind: 'sfx' },
    ],
    defaultDirection: 'Make the green-zone release trail glow brighter toward the hoop.',
  },
  {
    id: 'sh-rule-clock',
    scene: 'Overtime',
    when: 'Shot clock drops under 3 seconds',
    then: 'Court edge pulse · subtle zoom · buzzer cue',
    hitPauseMs: 0,
    screenShake: 4,
    pieces: [
      { id: 'p-pulse', label: 'Edge Pulse', kind: 'vfx' },
      { id: 'p-cam', label: 'Cam Zoom', kind: 'shake' },
      { id: 'p-sfx', label: 'Buzzer Cue', kind: 'sfx' },
    ],
    defaultDirection: 'Tighten the 3-second countdown pulse so it builds clean tension.',
  },
];

const LAST_LANTERN_NODES: StoryNode[] = [
  {
    id: 'll-n1',
    kind: 'Intro',
    scene: 'Intro & Opening',
    tone: 'neutral',
    title: 'Opening · First Flame',
    subtitle: 'Lantern lit at dusk',
    summary: 'Player lights the beacon and gets control within seconds with clear lane sightlines.',
    details: [
      'Brief dusk camera pan straight to the central lantern',
      'Starting gold of 180 unlocks two quick build choices',
      'First enemy telegraph appears on Emberfall Road',
    ],
    bibleDocSlug: 'overview',
    bibleDocTitle: 'Overview & Core Loop',
    bibleSectionId: 'sec-pitch',
    bibleSectionTitle: 'Core Pitch & Loop',
    bibleExcerpt: 'Defend the fading beacon through short escalating waves with readable placement and snappy combat.',
    image: '/assets/last-lantern/concept-keyframe.webp',
    x: 48,
    y: 72,
    defaultDirection: 'Trim the opening pan by 2 seconds so you place your first tower sooner.',
    prodStatus: 'in_game',
    entityRefs: [
      { id: 'snd-emberfall', kind: 'sound', label: 'Emberfall Theme', audioPath: '/assets/last-lantern/audio/music-emberfall.mp3' },
      { id: 'sec-pitch', kind: 'bible', label: 'Core Pitch' },
    ],
  },
  {
    id: 'll-n2',
    kind: 'Stage 1',
    scene: 'Stage 1 · Emberfall',
    tone: 'neutral',
    title: 'Emberfall Road',
    subtitle: 'Four towers · Nights 1–3',
    summary: 'Core build-and-defend loop balancing tower placement, firelight range, and gold pickups.',
    details: [
      'Place archers, barricades, and bombard cannons along 4 pads',
      'Warm light zones buff nearby defenders and reveal raiders',
      'Wave breaks give 8 seconds to upgrade or repair',
    ],
    bibleDocSlug: 'towers-upgrades',
    bibleDocTitle: 'Towers & Upgrades',
    bibleSectionId: 'sec-towers',
    bibleSectionTitle: 'Core Loop & Towers',
    bibleExcerpt: 'Four starter tower archetypes anchor the economy, keeping early choices fast and readable.',
    image: '/assets/last-lantern/map-painted.webp',
    x: 48,
    y: 352,
    defaultDirection: 'Keep starting gold at 180 so two archers and one barricade fit cleanly.',
    prodStatus: 'in_game',
    childBoardId: 'sub-ll-emberfall',
    entityRefs: [
      { id: 'll-archer', kind: 'asset', label: 'Archer Cutout', previewUrl: '/assets/last-lantern/cutout-archer.webp' },
      { id: 'snd-cannon', kind: 'sound', label: 'Cannon Shot', audioPath: '/assets/last-lantern/audio/sfx-cannon.mp3' },
    ],
  },
  {
    id: 'll-n3',
    kind: 'Event',
    scene: 'Stage 1 · Emberfall',
    tone: 'amber',
    title: 'Snuffer Ambush',
    subtitle: 'Wave 5 lantern oil raid',
    summary: 'Mid-run spike where Strawjack raiders leap toward the beacon to steal lantern oil.',
    details: [
      'Strawjack leaps after a clear audio + rim-flash telegraph',
      'Oil stolen drops beacon light radius by 25% until reclaimed',
      'Defeating the raider drops bonus ember shards',
    ],
    bibleDocSlug: 'cast-enemies',
    bibleDocTitle: 'Cast & Enemies',
    bibleSectionId: 'sec-cast',
    bibleSectionTitle: 'Hero & Cast',
    bibleExcerpt: 'Strawjack acts as the Wave 5 threat check, forcing players to watch flanks around the beacon.',
    image: '/assets/last-lantern/cutout-strawjack.webp',
    x: 368,
    y: 72,
    defaultDirection: 'Give Strawjack a louder lantern-steal cue right before leaping.',
    prodStatus: 'building',
    entityRefs: [
      { id: 'll-strawjack', kind: 'asset', label: 'Strawjack Enemy', previewUrl: '/assets/last-lantern/cutout-strawjack.webp' },
      { id: 'snd-fireloop', kind: 'sound', label: 'Hearth Loop', audioPath: '/assets/last-lantern/audio/loop-fire.mp3' },
    ],
  },
  {
    id: 'll-n4',
    kind: 'Stage 2',
    scene: 'Stage 2 · Marigold Vale',
    tone: 'neutral',
    title: 'Marigold Vale',
    subtitle: 'Golden hour · Solar Spire',
    summary: 'Lighting shifts to warm golden hour as long-range lanes and the Solar Spire come online.',
    details: [
      'Dusk transitions cleanly into golden hour at Wave 6',
      'Solar Spire unlocks wide-area slow and burst synergy',
      'Two flanking paths encourage crossfire coverage',
    ],
    bibleDocSlug: 'level1-audio',
    bibleDocTitle: 'Level 1 & Audio',
    bibleSectionId: 'sec-level1',
    bibleSectionTitle: 'Level 1 Map & Audio',
    bibleExcerpt: 'Golden-hour lighting shift signals escalation while reinforcing warm-versus-cool lane contrast.',
    image: '/assets/last-lantern/grade-marigold-after.webp',
    x: 368,
    y: 352,
    defaultDirection: 'Blend dusk into warm gold smoothly right as Wave 6 opens.',
    prodStatus: 'building',
    entityRefs: [
      { id: 'snd-icewall', kind: 'sound', label: 'Ice-Wall SFX', audioPath: '/assets/last-lantern/audio/sfx-ice-wall.mp3' },
      { id: 'sec-level1', kind: 'bible', label: 'Level 1 Map' },
    ],
  },
  {
    id: 'll-n5',
    kind: 'Win',
    scene: 'Endings',
    tone: 'emerald',
    title: 'Dawn Restored',
    subtitle: 'Beacon survives Wave 10',
    summary: 'Victory state celebrating surviving towers with a one-click jump to the next stage.',
    details: [
      'Spotlights surviving towers and highest-impact play',
      'Shows remaining flame %, clears, and best streak',
      'One-click continue straight into Marigold Vale',
    ],
    bibleDocSlug: 'overview',
    bibleDocTitle: 'Overview & Core Loop',
    bibleSectionId: 'sec-pitch',
    bibleSectionTitle: 'Core Pitch & Loop',
    bibleExcerpt: 'Fast, upbeat victory pacing rewards clutch saves and gets players right into the next challenge.',
    image: '/assets/last-lantern/hero.webp',
    x: 688,
    y: 72,
    defaultDirection: 'Spotlight top towers briefly before the Marigold Vale button appears.',
    prodStatus: 'idea',
    entityRefs: [{ id: 'sec-pitch', kind: 'bible', label: 'Core Pitch' }],
  },
  {
    id: 'll-n6',
    kind: 'Loss',
    scene: 'Endings',
    tone: 'rose',
    title: 'Beacon Extinguished',
    subtitle: 'Flame hits 0% · instant retry',
    summary: 'Zero-friction retry flow that keeps the run momentum alive when the flame goes out.',
    details: [
      'Short hit-stop and dimming audio cue mark defeat',
      'Shows what drained the final flame percentage',
      'Instant Retry Wave button skips title screen entirely',
    ],
    bibleDocSlug: 'overview',
    bibleDocTitle: 'Overview & Core Loop',
    bibleSectionId: 'sec-pitch',
    bibleSectionTitle: 'Core Pitch & Loop',
    bibleExcerpt: 'Failures teach clearly in one glance and reset fast so live sessions never stall.',
    image: '/assets/last-lantern/layers-1-painting.webp',
    x: 688,
    y: 352,
    defaultDirection: 'Make Retry Wave 10 instant without returning to the title screen.',
    prodStatus: 'idea',
  },
];

const SPACE_HOOPS_NODES: StoryNode[] = [
  {
    id: 'sh-n1',
    kind: 'Intro',
    scene: 'Tip-Off & 1v1',
    tone: 'neutral',
    title: 'Tunnel Walkout',
    subtitle: 'Cargo Bay hype intro',
    summary: 'Short hype entrance introducing the Cargo Bay court and Mech #21 silhouette.',
    details: [
      'Low tracking shot beneath illuminated bay doors',
      'Brief crowd hum and rim power-up cue',
      'Any input skips cleanly to center tip-off',
    ],
    bibleDocSlug: 'arena-look',
    bibleDocTitle: 'Arena & Look',
    bibleSectionId: 'sec-sh-look',
    bibleSectionTitle: 'Locked Art Style',
    bibleExcerpt: 'High-contrast industrial hangar lights pop the glowing ball and player silhouettes clearly.',
    image: '/assets/space-hoops/court.jpg',
    x: 48,
    y: 72,
    defaultDirection: 'Hold the camera 1 second longer on Mech #21 under the bay doors.',
    prodStatus: 'in_game',
    entityRefs: [
      { id: 'sh-court', kind: 'asset', label: 'Half-Court Arena', previewUrl: '/assets/space-hoops/court.jpg' },
      { id: 'snd-sh-crowd', kind: 'sound', label: 'Dome Ambience', audioPath: '/assets/last-lantern/audio/loop-fire.mp3' },
    ],
  },
  {
    id: 'sh-n2',
    kind: 'Match 1',
    scene: 'Tip-Off & 1v1',
    tone: 'neutral',
    title: 'Rookie Scrimmage',
    subtitle: 'First to 11 · open court',
    summary: 'Forgiving 1v1 opening match that teaches timing, steals, and green-zone releases fast.',
    details: [
      'Wide early green-zone window builds instant confidence',
      'Clear court markers separate 2-point and 3-point arcs',
      'Quick bounce reset after each basket',
    ],
    bibleDocSlug: 'overview',
    bibleDocTitle: 'Overview & Rules',
    bibleSectionId: 'sec-sh-pitch',
    bibleSectionTitle: 'Core Pitch',
    bibleExcerpt: 'Tight 1v1 arcade basketball loop designed for instant rallies and dramatic momentum swings.',
    image: '/assets/space-hoops/guard-views.webp',
    x: 48,
    y: 352,
    defaultDirection: 'Keep the Rookie shot window forgiving for clean early swishes.',
    prodStatus: 'in_game',
    childBoardId: 'sub-sh-scrimmage',
    entityRefs: [{ id: 'sec-sh-pitch', kind: 'bible', label: 'Core Pitch' }],
  },
  {
    id: 'sh-n3',
    kind: 'Event',
    scene: 'Tip-Off & 1v1',
    tone: 'amber',
    title: 'Mech #21 Challenge',
    subtitle: '7 pts · rim armor active',
    summary: 'Escalation twist at 7 points where Mech #21 locks down the paint with armored blocks.',
    details: [
      'Heavy stomp audio + visor flash signal phase shift',
      'Rewards fadeaways, pump fakes, and arc mastery',
      'Charged dunks shatter temporary rim armor',
    ],
    bibleDocSlug: 'roster',
    bibleDocTitle: 'Roster & Matchups',
    bibleSectionId: 'sec-sh-roster',
    bibleSectionTitle: 'Roster',
    bibleExcerpt: 'Mech #21 serves as the signature rival matchup with bold visual tells and physical dunk duels.',
    image: '/assets/space-hoops/mech-views.webp',
    x: 368,
    y: 72,
    defaultDirection: 'Play a heavy metallic stomp cue right when Mech #21 enters at 7 points.',
    prodStatus: 'building',
    entityRefs: [
      { id: 'sh-mech', kind: 'asset', label: 'Mech #21', previewUrl: '/assets/space-hoops/mech-views.webp' },
      { id: 'snd-sh-buzzer', kind: 'sound', label: 'Shot-Clock Horn', audioPath: '/assets/last-lantern/audio/sfx-cannon.mp3' },
    ],
  },
  {
    id: 'sh-n4',
    kind: 'Match 2',
    scene: 'Overtime',
    tone: 'neutral',
    title: 'Zero-G Overtime',
    subtitle: 'Low gravity · charged ball',
    summary: 'High-flying tiebreaker where reduced gravity stretches airtime and charged shots.',
    details: [
      'Extended hang time amplifies power-dunk windows',
      'Shot clock pulse builds under 3 seconds remaining',
      'Plasma trail intensifies on consecutive makes',
    ],
    bibleDocSlug: 'mechanics',
    bibleDocTitle: 'Mechanics & Feel',
    bibleSectionId: 'sec-sh-mechanics',
    bibleSectionTitle: 'Core Mechanics',
    bibleExcerpt: 'Overtime tunes gravity and hit-stop upward to deliver unforgettable highlight finishes.',
    image: '/assets/space-hoops/fixes.jpg',
    x: 368,
    y: 352,
    defaultDirection: 'Boost vertical hang time slightly during overtime dunks.',
    prodStatus: 'building',
  },
  {
    id: 'sh-n5',
    kind: 'Win',
    scene: 'Post-Match',
    tone: 'emerald',
    title: 'Orbital Crown',
    subtitle: 'Win by 2 · highlight reel',
    summary: 'Celebration sequence replaying the winning basket from a crisp sideline angle.',
    details: [
      'Auto-replays final dunk or buzzer-beater shot',
      'Displays rally length, blocks, and accuracy',
      'Instant Next Rival or Rematch trigger',
    ],
    bibleDocSlug: 'specs',
    bibleDocTitle: 'Specs & Rules',
    bibleSectionId: 'sec-sh-specs',
    bibleSectionTitle: 'Match Specs',
    bibleExcerpt: 'Win-by-2 scoring and instant highlight replay close every match on a clear peak.',
    image: '/assets/space-hoops/ballskin_c.webp',
    x: 688,
    y: 72,
    defaultDirection: 'Replay the game-winning shot from the sideline angle automatically.',
    prodStatus: 'idea',
  },
  {
    id: 'sh-n6',
    kind: 'Loss',
    scene: 'Post-Match',
    tone: 'rose',
    title: 'Buzzer Rematch',
    subtitle: 'Instant rematch · zero wait',
    summary: 'One-button jump right back to center court after a close buzzer defeat.',
    details: [
      'Highlights the deciding possession in 2 seconds',
      'Single button restarts tip-off with zero menus',
      'Preserves camera and volume settings',
    ],
    bibleDocSlug: 'specs',
    bibleDocTitle: 'Specs & Rules',
    bibleSectionId: 'sec-sh-specs',
    bibleSectionTitle: 'Match Specs',
    bibleExcerpt: 'Instant rematch keeps competitive tension high without dead lobby downtime.',
    image: '/assets/space-hoops/court.jpg',
    x: 688,
    y: 352,
    defaultDirection: 'Jump straight back to center tip-off on one button press.',
    prodStatus: 'idea',
  },
];

function buildInitialEdges(game: GameId): StoryEdge[] {
  const p = game === 'last-lantern' ? 'll' : 'sh';
  const isLL = game === 'last-lantern';
  return [
    {
      id: `${p}-e1`,
      key: 'n1-n2',
      fromId: `${p}-n1`,
      toId: `${p}-n2`,
      fromPort: 'bottom',
      tone: 'default',
      label: isLL ? 'Start Emberfall Road' : 'Tip off Scrimmage',
    },
    {
      id: `${p}-e2`,
      key: 'n2-n3',
      fromId: `${p}-n2`,
      toId: `${p}-n3`,
      fromPort: 'right',
      tone: 'amber',
      dashed: true,
      label: isLL ? 'Wave 5 ambush' : '7 pts · Rival shift',
    },
    {
      id: `${p}-e3`,
      key: 'n2-n4',
      fromId: `${p}-n2`,
      toId: `${p}-n4`,
      fromPort: 'right',
      tone: 'default',
      label: isLL ? 'Hold lane → Stage 2' : 'Tie game → Overtime',
    },
    {
      id: `${p}-e4`,
      key: 'n3-n4',
      fromId: `${p}-n3`,
      toId: `${p}-n4`,
      fromPort: 'bottom',
      tone: 'default',
      label: isLL ? 'Survive raid' : 'Clear armor',
    },
    {
      id: `${p}-e5`,
      key: 'n4-n5',
      fromId: `${p}-n4`,
      toId: `${p}-n5`,
      fromPort: 'right',
      tone: 'emerald',
      label: isLL ? 'Beacon holds' : 'Win by 2',
    },
    {
      id: `${p}-e6`,
      key: 'n4-n6',
      fromId: `${p}-n4`,
      toId: `${p}-n6`,
      fromPort: 'right',
      tone: 'rose',
      dashed: true,
      label: isLL ? 'Flame 0%' : 'Buzzer loss',
    },
  ];
}

function buildInitialGraphState(game: GameId): StoryGraphState {
  const isLL = game === 'last-lantern';
  const rootNodes = (isLL ? LAST_LANTERN_NODES : SPACE_HOOPS_NODES).map((n) => ({
    ...n,
    details: [...n.details],
    entityRefs: n.entityRefs ? [...n.entityRefs] : [],
    media: n.media ? [...n.media] : [],
  }));
  const rootGroups: StoryGroupZone[] = [
    {
      id: isLL ? 'grp-ll-act1' : 'grp-sh-act1',
      title: isLL ? 'Act 1 · Opening & Emberfall' : 'Opening & Tip-Off',
      x: 24,
      y: 20,
      w: 616,
      h: 584,
      tone: 'indigo',
      collapsed: false,
    },
  ];

  const subBoardId = isLL ? 'sub-ll-emberfall' : 'sub-sh-scrimmage';
  const subBoard: StoryBoardData = isLL
    ? {
        id: subBoardId,
        title: 'Emberfall Road · Wave Flow',
        parentNodeId: 'll-n2',
        groups: [],
        nodes: [
          {
            id: 'll-sub-1',
            kind: 'Step 1',
            scene: 'Stage 1 · Emberfall',
            tone: 'neutral',
            title: 'Place First Defenders',
            subtitle: '180g starting budget',
            summary: 'Player drops an archer tower and barricade near the bridge choke.',
            details: ['Snap preview glows warm gold on valid pads', 'Shows firing arc before clicking'],
            image: '/assets/last-lantern/map-blockout.webp',
            x: 48,
            y: 96,
            defaultDirection: 'Keep valid tower pads bright even at dusk.',
            prodStatus: 'in_game',
          },
          {
            id: 'll-sub-2',
            kind: 'Step 2',
            scene: 'Stage 1 · Emberfall',
            tone: 'amber',
            title: 'Nights 1–2 Skirmish',
            subtitle: 'Wickrats probe left lane',
            summary: 'Light aura reveals stealth flankers as towers earn upgrade gold.',
            details: ['Gold drops pull cleanly toward cursor', 'Short 8s breather between waves'],
            image: '/assets/last-lantern/map-painted.webp',
            x: 368,
            y: 96,
            defaultDirection: 'Make gold magnet radius slightly wider on wave clear.',
            prodStatus: 'building',
          },
          {
            id: 'll-sub-3',
            kind: 'Step 3',
            scene: 'Stage 1 · Emberfall',
            tone: 'emerald',
            title: 'Bombard Unlock',
            subtitle: 'Tier 2 cannon online',
            summary: 'Player upgrades pad #3 to Bombard Cannon ahead of the Wave 5 raid.',
            details: ['Plays heavy cannon test thump on placement'],
            image: '/assets/last-lantern/concept-keyframe.webp',
            x: 688,
            y: 96,
            defaultDirection: 'Highlight the Bombard upgrade icon once gold crosses 120.',
            prodStatus: 'idea',
          },
        ],
        edges: [
          {
            id: 'll-sub-e1',
            key: 'll-sub-1->ll-sub-2',
            fromId: 'll-sub-1',
            toId: 'll-sub-2',
            fromPort: 'right',
            tone: 'default',
            label: 'Start Wave 1',
          },
          {
            id: 'll-sub-e2',
            key: 'll-sub-2->ll-sub-3',
            fromId: 'll-sub-2',
            toId: 'll-sub-3',
            fromPort: 'right',
            tone: 'emerald',
            label: 'Earn 120 gold',
          },
        ],
      }
    : {
        id: subBoardId,
        title: 'Rookie Scrimmage · Drives',
        parentNodeId: 'sh-n2',
        groups: [],
        nodes: [
          {
            id: 'sh-sub-1',
            kind: 'Step 1',
            scene: 'Tip-Off & 1v1',
            tone: 'neutral',
            title: 'Center Tip-Off',
            subtitle: 'First possession check',
            summary: 'Crisp jump timing gives immediate ball control at half-court.',
            details: ['Visual jump ring shrinks cleanly around the ball'],
            image: '/assets/space-hoops/court.jpg',
            x: 48,
            y: 96,
            defaultDirection: 'Keep tip-off timing snappy under 1.5 seconds.',
            prodStatus: 'in_game',
          },
          {
            id: 'sh-sub-2',
            kind: 'Step 2',
            scene: 'Tip-Off & 1v1',
            tone: 'amber',
            title: 'Green-Zone Arc Drill',
            subtitle: '2pt & 3pt release window',
            summary: 'Forgiving green meter rewards rhythm shooting and pump fakes.',
            details: ['Seam trail glows bright cyan on perfect release'],
            image: '/assets/space-hoops/guard-views.webp',
            x: 368,
            y: 96,
            defaultDirection: 'Widen the green release zone slightly for the first 3 shots.',
            prodStatus: 'building',
          },
        ],
        edges: [
          {
            id: 'sh-sub-e1',
            key: 'sh-sub-1->sh-sub-2',
            fromId: 'sh-sub-1',
            toId: 'sh-sub-2',
            fromPort: 'right',
            tone: 'default',
            label: 'Win possession',
          },
        ],
      };

  return {
    boards: {
      root: {
        id: 'root',
        title: 'Root Flow',
        nodes: rootNodes,
        edges: buildInitialEdges(game),
        groups: rootGroups,
      },
      [subBoardId]: subBoard,
    },
  };
}

type PortSide = 'right' | 'bottom' | 'left' | 'top';

function getPortPoint(node: StoryNode, port: PortSide) {
  if (port === 'right') return { x: node.x + NODE_W, y: node.y + NODE_H / 2 };
  if (port === 'left') return { x: node.x, y: node.y + NODE_H / 2 };
  if (port === 'bottom') return { x: node.x + NODE_W / 2, y: node.y + NODE_H };
  return { x: node.x + NODE_W / 2, y: node.y };
}

function getPortOutward(port: PortSide): { x: number; y: number } {
  if (port === 'right') return { x: 1, y: 0 };
  if (port === 'left') return { x: -1, y: 0 };
  if (port === 'bottom') return { x: 0, y: 1 };
  return { x: 0, y: -1 };
}

function chooseEdgePorts(
  fromNode: StoryNode,
  toNode: StoryNode,
  preferredPort: 'right' | 'bottom'
): { startPort: PortSide; endPort: PortSide } {
  const fcx = fromNode.x + NODE_W / 2;
  const fcy = fromNode.y + NODE_H / 2;
  const tcx = toNode.x + NODE_W / 2;
  const tcy = toNode.y + NODE_H / 2;
  const dx = tcx - fcx;
  const dy = tcy - fcy;

  if (Math.abs(dy) >= Math.abs(dx) * 1.15) {
    return dy >= 0
      ? { startPort: 'bottom', endPort: 'top' }
      : { startPort: 'top', endPort: 'bottom' };
  }
  if (Math.abs(dx) >= Math.abs(dy) * 1.15) {
    return dx >= 0
      ? { startPort: 'right', endPort: 'left' }
      : { startPort: 'left', endPort: 'right' };
  }
  if (preferredPort === 'bottom') {
    return dy >= 0
      ? { startPort: 'bottom', endPort: 'top' }
      : { startPort: 'top', endPort: 'bottom' };
  }
  return dx >= 0
    ? { startPort: 'right', endPort: 'left' }
    : { startPort: 'left', endPort: 'right' };
}

function buildRoundedOrthogonalPath(pts: { x: number; y: number }[], radius = 12): string {
  if (pts.length < 2) return '';
  const cleaned: { x: number; y: number }[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = cleaned[cleaned.length - 1];
    if (Math.hypot(pts[i].x - prev.x, pts[i].y - prev.y) > 1) {
      cleaned.push(pts[i]);
    }
  }
  if (cleaned.length < 2) return '';
  let d = `M ${cleaned[0].x} ${cleaned[0].y}`;
  for (let i = 1; i < cleaned.length - 1; i++) {
    const prev = cleaned[i - 1];
    const curr = cleaned[i];
    const next = cleaned[i + 1];
    const len1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const len2 = Math.hypot(next.x - curr.x, next.y - curr.y);
    const r = Math.min(radius, len1 / 2, len2 / 2);
    if (r < 1) {
      d += ` L ${curr.x} ${curr.y}`;
      continue;
    }
    const p1x = curr.x - ((curr.x - prev.x) / len1) * r;
    const p1y = curr.y - ((curr.y - prev.y) / len1) * r;
    const p2x = curr.x + ((next.x - curr.x) / len2) * r;
    const p2y = curr.y + ((next.y - curr.y) / len2) * r;
    d += ` L ${p1x} ${p1y} Q ${curr.x} ${curr.y} ${p2x} ${p2y}`;
  }
  const last = cleaned[cleaned.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

function polylineMidpoint(pts: { x: number; y: number }[]): { x: number; y: number } {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 1) return pts[0];
  let total = 0;
  const segLens: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    const len = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    segLens.push(len);
    total += len;
  }
  const half = total / 2;
  let acc = 0;
  for (let i = 0; i < segLens.length; i++) {
    if (acc + segLens[i] >= half && segLens[i] > 0) {
      const t = (half - acc) / segLens[i];
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * t,
      };
    }
    acc += segLens[i];
  }
  return pts[Math.floor(pts.length / 2)];
}

function buildEdgePathAndMidpoint(
  fromNode: StoryNode,
  toNode: StoryNode,
  preferredPort: 'right' | 'bottom',
  routing: EdgeRoutingStyle,
  trimEnd: number
): { d: string; midX: number; midY: number } {
  const { startPort, endPort } = chooseEdgePorts(fromNode, toNode, preferredPort);
  const start = getPortPoint(fromNode, startPort);
  const rawEnd = getPortPoint(toNode, endPort);

  if (routing === 'straight') {
    const vx = rawEnd.x - start.x;
    const vy = rawEnd.y - start.y;
    const len = Math.max(1, Math.hypot(vx, vy));
    const endX = rawEnd.x - (vx / len) * Math.min(trimEnd, len * 0.45);
    const endY = rawEnd.y - (vy / len) * Math.min(trimEnd, len * 0.45);
    return {
      d: `M ${start.x} ${start.y} L ${endX} ${endY}`,
      midX: (start.x + endX) / 2,
      midY: (start.y + endY) / 2,
    };
  }

  const endDir = getPortOutward(endPort);
  const trimmedEnd = {
    x: rawEnd.x + endDir.x * trimEnd,
    y: rawEnd.y + endDir.y * trimEnd,
  };

  if (routing === 'orthogonal') {
    const isStartHoriz = startPort === 'left' || startPort === 'right';
    const isEndHoriz = endPort === 'left' || endPort === 'right';
    const stub = 22;
    const sDir = getPortOutward(startPort);

    if (isStartHoriz && isEndHoriz) {
      const midX = (start.x + trimmedEnd.x) / 2;
      const forwardOk =
        (startPort === 'right' && rawEnd.x > start.x + 8) ||
        (startPort === 'left' && rawEnd.x < start.x - 8);
      if (forwardOk) {
        const pts = [
          start,
          { x: midX, y: start.y },
          { x: midX, y: trimmedEnd.y },
          trimmedEnd,
        ];
        const mid = polylineMidpoint(pts);
        return { d: buildRoundedOrthogonalPath(pts), midX: mid.x, midY: mid.y };
      }
      const busY = Math.max(fromNode.y, toNode.y) + NODE_H + 32;
      const pts = [
        start,
        { x: start.x + sDir.x * stub, y: start.y },
        { x: start.x + sDir.x * stub, y: busY },
        { x: rawEnd.x + endDir.x * (trimEnd + stub), y: busY },
        { x: rawEnd.x + endDir.x * (trimEnd + stub), y: trimmedEnd.y },
        trimmedEnd,
      ];
      const mid = polylineMidpoint(pts);
      return { d: buildRoundedOrthogonalPath(pts), midX: mid.x, midY: mid.y };
    }

    if (!isStartHoriz && !isEndHoriz) {
      const midY = (start.y + trimmedEnd.y) / 2;
      const pts = [
        start,
        { x: start.x, y: midY },
        { x: trimmedEnd.x, y: midY },
        trimmedEnd,
      ];
      const mid = polylineMidpoint(pts);
      return { d: buildRoundedOrthogonalPath(pts), midX: mid.x, midY: mid.y };
    }

    const pts = [
      start,
      isStartHoriz
        ? { x: trimmedEnd.x, y: start.y }
        : { x: start.x, y: trimmedEnd.y },
      trimmedEnd,
    ];
    const mid = polylineMidpoint(pts);
    return { d: buildRoundedOrthogonalPath(pts), midX: mid.x, midY: mid.y };
  }

  // Smooth cubic Bezier ('curved')
  const isHoriz = startPort === 'left' || startPort === 'right';
  if (!isHoriz) {
    const midY = (start.y + trimmedEnd.y) / 2;
    const midX = 0.125 * start.x + 0.375 * start.x + 0.375 * trimmedEnd.x + 0.125 * trimmedEnd.x;
    return {
      d: `M ${start.x} ${start.y} C ${start.x} ${midY}, ${trimmedEnd.x} ${midY}, ${trimmedEnd.x} ${trimmedEnd.y}`,
      midX,
      midY,
    };
  }
  const ctrl = Math.max(48, Math.abs(trimmedEnd.x - start.x) * 0.45);
  const c1x = startPort === 'right' ? start.x + ctrl : start.x - ctrl;
  const c2x = endPort === 'left' ? trimmedEnd.x - ctrl : trimmedEnd.x + ctrl;
  const midX = 0.125 * start.x + 0.375 * c1x + 0.375 * c2x + 0.125 * trimmedEnd.x;
  const midY = 0.125 * start.y + 0.375 * start.y + 0.375 * trimmedEnd.y + 0.125 * trimmedEnd.y;
  return {
    d: `M ${start.x} ${start.y} C ${c1x} ${start.y}, ${c2x} ${trimmedEnd.y}, ${trimmedEnd.x} ${trimmedEnd.y}`,
    midX,
    midY,
  };
}

function findOpenNodePosition(existing: StoryNode[]): { x: number; y: number } {
  const cols = [48, 368, 688, 1008];
  const rows = [632, 72, 352, 912];
  for (const y of rows) {
    for (const x of cols) {
      const collides = existing.some(
        (n) => Math.abs(n.x - x) < NODE_W - 24 && Math.abs(n.y - y) < NODE_H - 24
      );
      if (!collides) return { x: snapToGrid(x), y: snapToGrid(y) };
    }
  }
  const maxY = existing.reduce((m, n) => Math.max(m, n.y), 352);
  return { x: 48, y: snapToGrid(maxY + NODE_H + 56) };
}

/** Synthesize crisp Web Audio hit-juice SFX fallback when audioPath is absent or blocked. */
function playSynthHitJuice(ctx: AudioContext, rule: MechanicRule, piece?: ImpactPiece) {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.32, now);
  master.connect(ctx.destination);

  const lower = `${rule.when} ${rule.then} ${piece?.label ?? ''}`.toLowerCase();

  if (lower.includes('swish') || lower.includes('shot') || lower.includes('ice')) {
    const bufLen = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, now);
    bp.frequency.exponentialRampToValueAtTime(850, now + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    noise.connect(bp);
    bp.connect(g);
    g.connect(master);
    noise.start(now);

    const chime = ctx.createOscillator();
    const cg = ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(784, now + 0.05);
    cg.gain.setValueAtTime(0.22, now + 0.05);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    chime.connect(cg);
    cg.connect(master);
    chime.start(now + 0.05);
    chime.stop(now + 0.44);
  } else if (lower.includes('buzzer') || lower.includes('clock')) {
    [220, 277.18].forEach((freq) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now);
      g.gain.setValueAtTime(0.25, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(filter);
      filter.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 0.48);
    });
  } else {
    // Punchy impact thud (Dunk / Cannon / Default Hit-Juice)
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    g.gain.setValueAtTime(0.75, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.36);

    const click = ctx.createOscillator();
    const cg = ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(380, now);
    click.frequency.exponentialRampToValueAtTime(180, now + 0.14);
    cg.gain.setValueAtTime(0.25, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    click.connect(cg);
    cg.connect(master);
    click.start(now);
    click.stop(now + 0.18);
  }
}

function buildSegmentsForText(text: string): InlinePromptSegment[] {
  return [{ type: 'text', text }];
}

function serializeSegments(segments: InlinePromptSegment[]): string {
  return segments
    .map((s) => (s.type === 'media' ? `[${s.mediaName}]` : s.text || ''))
    .join('')
    .trim();
}

function buildFallbackLinkOptions(game: GameId): StoryEntityRef[] {
  if (game === 'last-lantern') {
    return [
      { id: 'll-strawjack', kind: 'asset', label: 'Strawjack Enemy', previewUrl: '/assets/last-lantern/cutout-strawjack.webp' },
      { id: 'll-archer', kind: 'asset', label: 'Archer Cutout', previewUrl: '/assets/last-lantern/cutout-archer.webp' },
      { id: 'll-map-l1', kind: 'asset', label: 'Emberfall Map', previewUrl: '/assets/last-lantern/map-painted.webp' },
      { id: 'snd-emberfall', kind: 'sound', label: 'Emberfall Theme', audioPath: '/assets/last-lantern/audio/music-emberfall.mp3' },
      { id: 'snd-cannon', kind: 'sound', label: 'Cannon Shot SFX', audioPath: '/assets/last-lantern/audio/sfx-cannon.mp3' },
      { id: 'snd-icewall', kind: 'sound', label: 'Ice-Wall Crackle', audioPath: '/assets/last-lantern/audio/sfx-ice-wall.mp3' },
      { id: 'snd-fireloop', kind: 'sound', label: 'Hearth Crackle Loop', audioPath: '/assets/last-lantern/audio/loop-fire.mp3' },
      { id: 'sec-pitch', kind: 'bible', label: 'Core Pitch & Loop' },
      { id: 'sec-towers', kind: 'bible', label: 'Core Loop & Towers' },
      { id: 'sec-cast', kind: 'bible', label: 'Hero & Cast' },
      { id: 'sec-level1', kind: 'bible', label: 'Level 1 Map & Audio' },
    ];
  }
  return [
    { id: 'sh-mech', kind: 'asset', label: 'Mech #21', previewUrl: '/assets/space-hoops/mech-views.webp' },
    { id: 'sh-guard', kind: 'asset', label: 'Guard #07', previewUrl: '/assets/space-hoops/guard-views.webp' },
    { id: 'sh-court', kind: 'asset', label: 'Half-Court Arena', previewUrl: '/assets/space-hoops/court.jpg' },
    { id: 'snd-sh-buzzer', kind: 'sound', label: 'Shot-Clock Horn', audioPath: '/assets/last-lantern/audio/sfx-cannon.mp3' },
    { id: 'snd-sh-crowd', kind: 'sound', label: 'Zero-G Dome Ambience', audioPath: '/assets/last-lantern/audio/loop-fire.mp3' },
    { id: 'sec-sh-pitch', kind: 'bible', label: 'Core Pitch' },
    { id: 'sec-sh-roster', kind: 'bible', label: 'Roster & Matchups' },
    { id: 'sec-sh-mechanics', kind: 'bible', label: 'Core Mechanics' },
  ];
}

export const SystemsStoryTab: React.FC<SystemsStoryTabProps> = ({
  activeGame,
  darkMode,
  masterMuted,
  onAddToReviewQueue,
  onOpenBibleSection,
  onSyncNodeToBible,
  dataset,
  syncedBibleUpdates,
  onNavigateToAsset,
  onTriggerUndoToast,
}) => {
  const [activeView, setActiveView] = useState<ActiveView>('story');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [sidebarWidth, setSidebarWidth] = useState<number>(228);
  const [rightPanelWidth, setRightPanelWidth] = useState<number>(364);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sceneFilter, setSceneFilter] = useState<string>('all');
  const [catFilter, setCatFilter] = useState<SystemsCatFilter>('all');
  const [prodStatusFilter, setProdStatusFilter] = useState<ProdStatusFilter>('all');
  const [rules, setRules] = useState<MechanicRule[]>(() =>
    activeGame === 'last-lantern' ? LAST_LANTERN_RULES : SPACE_HOOPS_RULES
  );

  // Toast feedback
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const statusToastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    if (statusToastTimerRef.current !== null) {
      window.clearTimeout(statusToastTimerRef.current);
    }
    setStatusToast(msg);
    statusToastTimerRef.current = window.setTimeout(() => {
      setStatusToast(null);
      statusToastTimerRef.current = null;
    }, 2800);
  }, []);

  // Multi-step Undo/Redo graph state (nodes + edges + groups across root & sub-boards)
  const initialGraphRef = useRef<StoryGraphState | null>(null);
  if (!initialGraphRef.current) {
    initialGraphRef.current = buildInitialGraphState(activeGame);
  }
  const graphHistory = useStudioHistory<StoryGraphState>(initialGraphRef.current, {
    scopeId: 'systems-story-graph',
    maxSteps: 50,
    enabled: activeView === 'story',
    onUndoToast: (label) => showToast(`Undid ${label}`),
    onRedoToast: (label) => showToast(`Redid ${label}`),
  });
  const graphStateRef = useRef<StoryGraphState>(graphHistory.state);
  graphStateRef.current = graphHistory.state;

  // Nested sub-boards breadcrumb path
  const [activeBoardPath, setActiveBoardPath] = useState<string[]>(['root']);

  const resolvedBoardPath = useMemo(() => {
    const valid = activeBoardPath.filter((id) => Boolean(graphHistory.state.boards[id]));
    return valid.length > 0 ? valid : ['root'];
  }, [activeBoardPath, graphHistory.state.boards]);

  const currentBoardId = resolvedBoardPath[resolvedBoardPath.length - 1];
  const currentBoard: StoryBoardData =
    graphHistory.state.boards[currentBoardId] ?? graphHistory.state.boards.root;
  const nodes = currentBoard.nodes;
  const edges = currentBoard.edges;
  const groups = currentBoard.groups;

  const updateCurrentBoard = useCallback(
    (updater: (board: StoryBoardData) => StoryBoardData, commitLabel?: string) => {
      const apply = (prev: StoryGraphState): StoryGraphState => {
        const board = prev.boards[currentBoardId] ?? prev.boards.root;
        if (!board) return prev;
        const nextBoard = updater(board);
        if (nextBoard === board) return prev;
        return {
          boards: {
            ...prev.boards,
            [board.id]: nextBoard,
          },
        };
      };
      if (commitLabel) {
        graphHistory.commit(apply, commitLabel);
      } else {
        graphHistory.setState(apply);
      }
    },
    [currentBoardId, graphHistory]
  );

  // Selection (single + multi-select)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    activeGame === 'last-lantern' ? 'll-n3' : 'sh-n3'
  );
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>(() => [
    activeGame === 'last-lantern' ? 'll-n3' : 'sh-n3',
  ]);
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [showQuickTips, setShowQuickTips] = useState<boolean>(true);

  const selectSingleNode = useCallback((id: string | null) => {
    setSelectedNodeId(id);
    setSelectedNodeIds(id ? [id] : []);
  }, []);

  // Visual gameplay loop controls
  const [arrowWeight, setArrowWeight] = useState<ArrowWeight>('bold');
  const [edgeRouting, setEdgeRouting] = useState<EdgeRoutingStyle>('orthogonal');
  const [zoom, setZoom] = useState<number>(1);
  const [loopFeedbackOpen, setLoopFeedbackOpen] = useState<boolean>(false);
  const [loopSegments, setLoopSegments] = useState<InlinePromptSegment[]>(() =>
    buildSegmentsForText('Adjust the loop steps, icons, or arrow flow here.')
  );
  const [visualPickerOpen, setVisualPickerOpen] = useState<boolean>(false);
  const [expandedNodeId, setExpandedNodeId] = useState<string | null>(null);
  const [stepContentOpen, setStepContentOpen] = useState<boolean>(true);
  const [newDetailDraft, setNewDetailDraft] = useState<string>('');
  const [peekDetailDraft, setPeekDetailDraft] = useState<string>('');
  const [syncedNodeIds, setSyncedNodeIds] = useState<Record<string, boolean>>({});
  const [linkPickerNodeId, setLinkPickerNodeId] = useState<string | null>(null);
  const [linkPickerTab, setLinkPickerTab] = useState<'asset' | 'sound' | 'bible'>('asset');
  const [playingSoundRefId, setPlayingSoundRefId] = useState<string | null>(null);

  // Inline editing states
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editingEdgeId, setEditingEdgeId] = useState<string | null>(null);
  const [edgeLabelDraft, setEdgeLabelDraft] = useState<string>('');
  const edgeEditCancelledRef = useRef<boolean>(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupTitleDraft, setGroupTitleDraft] = useState<string>('');
  const groupEditCancelledRef = useRef<boolean>(false);
  const [tonePickerGroupId, setTonePickerGroupId] = useState<string | null>(null);

  // Mechanics + Piece draft per rule
  const [addingPieceRuleId, setAddingPieceRuleId] = useState<string | null>(null);
  const [newPieceLabel, setNewPieceLabel] = useState<string>('');
  const [newPieceKind, setNewPieceKind] = useState<ImpactPiece['kind']>('vfx');
  const [hitPauseRuleId, setHitPauseRuleId] = useState<string | null>(null);

  // Refs
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const promptContainerRef = useRef<HTMLDivElement | null>(null);
  const nodeFileInputRef = useRef<HTMLInputElement | null>(null);
  const stepMediaInputRef = useRef<HTMLInputElement | null>(null);
  const mediaTargetNodeIdRef = useRef<string | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  // Context menu
  const contextMenu = useContextMenu<StoryContextTarget>();

  // Dragging Story Nodes (supports multi-select + undo snapshot)
  const dragStateRef = useRef<{
    primaryNodeId: string;
    movingNodeIds: string[];
    origPositions: Record<string, { x: number; y: number }>;
    preDragGraph: StoryGraphState;
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);

  // Dragging or resizing StoryGroupZone frames
  const groupDragRef = useRef<{
    mode: 'move' | 'resize';
    groupId: string;
    origGroup: { x: number; y: number; w: number; h: number };
    enclosedOrigPositions: Record<string, { x: number; y: number }>;
    preDragGraph: StoryGraphState;
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);
  const [draggingGroupId, setDraggingGroupId] = useState<string | null>(null);

  // Space+Drag & Middle-click pan
  const [spacePressed, setSpacePressed] = useState<boolean>(false);
  const spacePressedRef = useRef<boolean>(false);
  const panStateRef = useRef<{
    startClientX: number;
    startClientY: number;
    origScrollLeft: number;
    origScrollTop: number;
  } | null>(null);
  const [isPanning, setIsPanning] = useState<boolean>(false);

  // Marquee multi-select box (board coordinates)
  const marqueeRef = useRef<{ startX: number; startY: number } | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  // Minimap viewport scroll tracking
  const [viewportMetrics, setViewportMetrics] = useState({
    scrollLeft: 0,
    scrollTop: 0,
    clientWidth: 800,
    clientHeight: 500,
  });

  // Connectable Node Ports
  const [connectingFrom, setConnectingFrom] = useState<{
    nodeId: string;
    port: 'right' | 'bottom';
    cursorX: number;
    cursorY: number;
    isDragging: boolean;
  } | null>(null);
  const [hoveredTargetNodeId, setHoveredTargetNodeId] = useState<string | null>(null);

  // Interactive "Play from here" walkthrough state + live resource/economy simulation
  const [playNodeId, setPlayNodeId] = useState<string | null>(null);
  const [simResources, setSimResources] = useState<Record<string, number>>((): Record<string, number> =>
    activeGame === 'last-lantern'
      ? { Oil: 80, Health: 100, Scrap: 15 }
      : { Energy: 100, Score: 0, Hype: 50 }
  );
  const [templateMenuOpen, setTemplateMenuOpen] = useState<boolean>(false);
  const [visitedNodeIds, setVisitedNodeIds] = useState<string[]>([]);
  const [activeEdgeKeys, setActiveEdgeKeys] = useState<string[]>([]);

  // Bookmarked moments
  const [bookmarkedNodeIds, setBookmarkedNodeIds] = useState<string[]>([]);

  const [nodeSegmentsMap, setNodeSegmentsMap] = useState<Record<string, InlinePromptSegment[]>>(
    () => {
      const list = activeGame === 'last-lantern' ? LAST_LANTERN_NODES : SPACE_HOOPS_NODES;
      return Object.fromEntries(list.map((n) => [n.id, buildSegmentsForText(n.defaultDirection)]));
    }
  );
  const [ruleSegmentsMap, setRuleSegmentsMap] = useState<Record<string, InlinePromptSegment[]>>(
    () => {
      const list = activeGame === 'last-lantern' ? LAST_LANTERN_RULES : SPACE_HOOPS_RULES;
      return Object.fromEntries(list.map((r) => [r.id, buildSegmentsForText(r.defaultDirection)]));
    }
  );

  const [shakingRuleId, setShakingRuleId] = useState<string | null>(null);
  const [activePieceKey, setActivePieceKey] = useState<string | null>(null);
  const [dictateActive, setDictateActive] = useState<boolean>(false);
  const [monteCarloOpen, setMonteCarloOpen] = useState<boolean>(false);
  const [jumpFeedback, setJumpFeedback] = useState<boolean>(false);
  const [justQueued, setJustQueued] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const chipAudioRef = useRef<HTMLAudioElement | null>(null);
  const synthCtxRef = useRef<AudioContext | null>(null);
  const appliedBibleUpdatesRef = useRef<Record<string, string>>({});

  // Track object URLs safely
  const trackObjectUrl = useCallback((file: File): string => {
    const url = URL.createObjectURL(file);
    objectUrlsRef.current.push(url);
    return url;
  }, []);

  const revokeObjectUrl = useCallback((url: string | undefined) => {
    if (!url || !url.startsWith('blob:')) return;
    URL.revokeObjectURL(url);
    objectUrlsRef.current = objectUrlsRef.current.filter((u) => u !== url);
  }, []);

  // Reset per game switch
  const prevGameRef = useRef<GameId>(activeGame);
  useEffect(() => {
    if (prevGameRef.current === activeGame) return;
    prevGameRef.current = activeGame;
    const nextRules = activeGame === 'last-lantern' ? LAST_LANTERN_RULES : SPACE_HOOPS_RULES;
    const nextGraph = buildInitialGraphState(activeGame);
    const rootNodes = nextGraph.boards.root.nodes;
    setRules(nextRules);
    graphHistory.reset(nextGraph);
    setActiveBoardPath(['root']);
    selectSingleNode(rootNodes[2]?.id ?? null);
    setSelectedRuleId(null);
    setSearchQuery('');
    setSceneFilter('all');
    setCatFilter('all');
    setProdStatusFilter('all');
    setEditingNodeId(null);
    setEditingRuleId(null);
    setEditingEdgeId(null);
    setEditingGroupId(null);
    setLinkPickerNodeId(null);
    setConnectingFrom(null);
    setPlayNodeId(null);
    setVisitedNodeIds([]);
    setActiveEdgeKeys([]);
    setNodeSegmentsMap(
      Object.fromEntries(rootNodes.map((n) => [n.id, buildSegmentsForText(n.defaultDirection)]))
    );
    setRuleSegmentsMap(
      Object.fromEntries(nextRules.map((r) => [r.id, buildSegmentsForText(r.defaultDirection)]))
    );
    setDictateActive(false);
    setJumpFeedback(false);
    setJustQueued(false);
    setLoopFeedbackOpen(false);
    setVisualPickerOpen(false);
    setExpandedNodeId(null);
    setNewDetailDraft('');
    setPeekDetailDraft('');
    setSyncedNodeIds({});
    setZoom(1);
    setPlayingSoundRefId(null);
    appliedBibleUpdatesRef.current = {};
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrlsRef.current = [];
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (chipAudioRef.current) {
      chipAudioRef.current.pause();
      chipAudioRef.current = null;
    }
  }, [activeGame, graphHistory, selectSingleNode]);

  // Bidirectional Game Bible sync: consume incoming syncedBibleUpdates
  useEffect(() => {
    if (!syncedBibleUpdates || syncedBibleUpdates.length === 0) return;
    const freshEntries = syncedBibleUpdates.filter(
      (entry) => appliedBibleUpdatesRef.current[entry.nodeId] !== entry.updatedAt
    );
    if (freshEntries.length === 0) return;

    const currentBoards = graphStateRef.current.boards;
    const matchedIds = new Set<string>();
    for (const board of Object.values(currentBoards)) {
      for (const node of board.nodes) {
        if (freshEntries.some((u) => u.nodeId === node.id)) {
          matchedIds.add(node.id);
        }
      }
    }

    if (matchedIds.size > 0) {
      graphHistory.setState((prev) => {
        let changed = false;
        const nextBoards: Record<string, StoryBoardData> = { ...prev.boards };
        for (const [boardId, board] of Object.entries(prev.boards)) {
          let boardChanged = false;
          const nextNodes = board.nodes.map((node) => {
            const match = freshEntries.find((u) => u.nodeId === node.id);
            if (!match) return node;
            boardChanged = true;
            return {
              ...node,
              title: match.title !== undefined ? match.title : node.title,
              summary: match.summary !== undefined ? match.summary : node.summary,
              details: match.details !== undefined ? [...match.details] : node.details,
              syncedFromBibleAt: match.updatedAt,
            };
          });
          if (boardChanged) {
            changed = true;
            nextBoards[boardId] = { ...board, nodes: nextNodes };
          }
        }
        return changed ? { boards: nextBoards } : prev;
      });
    }

    freshEntries.forEach((entry) => {
      appliedBibleUpdatesRef.current[entry.nodeId] = entry.updatedAt;
    });
    if (matchedIds.size > 0) {
      showToast(
        matchedIds.size === 1
          ? 'Updated card from Game Bible'
          : `Updated ${matchedIds.size} cards from Game Bible`
      );
    }
  }, [syncedBibleUpdates, graphHistory, showToast]);

  // Audio mute reaction + unmount cleanup
  useEffect(() => {
    if (masterMuted) {
      audioRef.current?.pause();
      if (chipAudioRef.current) {
        chipAudioRef.current.pause();
        setPlayingSoundRefId(null);
      }
    }
  }, [masterMuted]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      chipAudioRef.current?.pause();
      if (statusToastTimerRef.current !== null) {
        window.clearTimeout(statusToastTimerRef.current);
      }
      if (synthCtxRef.current) {
        void synthCtxRef.current.close().catch(() => {});
        synthCtxRef.current = null;
      }
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      objectUrlsRef.current = [];
    };
  }, []);

  // Build available entity link options from dataset (with graceful fallback)
  const availableEntityLinks = useMemo<StoryEntityRef[]>(() => {
    if (!dataset) return buildFallbackLinkOptions(activeGame);
    const items: StoryEntityRef[] = [];
    const seen = new Set<string>();
    const push = (ref: StoryEntityRef) => {
      const k = `${ref.kind}:${ref.id}`;
      if (seen.has(k)) return;
      seen.add(k);
      items.push(ref);
    };

    dataset.galleryAssets
      .filter((a) => a.gameId === activeGame)
      .forEach((a) =>
        push({
          id: a.id,
          kind: 'asset',
          label: a.name,
          previewUrl: a.image,
        })
      );

    dataset.sounds
      .filter((s) => s.gameId === activeGame)
      .forEach((s) =>
        push({
          id: s.id,
          kind: 'sound',
          label: s.name,
          audioPath: s.audioPath,
        })
      );

    dataset.storybook.forEach((sec) =>
      push({
        id: sec.id,
        kind: 'bible',
        label: sec.title,
      })
    );

    if (items.length === 0) return buildFallbackLinkOptions(activeGame);
    return items;
  }, [dataset, activeGame]);

  const emitBibleSync = useCallback(
    (node: StoryNode) => {
      onSyncNodeToBible?.({
        nodeId: node.id,
        title: node.title || 'Untitled Event',
        kind: node.kind,
        summary: node.summary,
        details: node.details,
        media: node.media ?? [],
        bibleDocSlug: node.bibleDocSlug,
        bibleDocTitle: node.bibleDocTitle,
        bibleSectionId: node.bibleSectionId,
        bibleSectionTitle: node.bibleSectionTitle,
        prodStatus: node.prodStatus ?? 'idea',
        entityRefs: node.entityRefs ?? [],
        updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
      setSyncedNodeIds((prev) => ({ ...prev, [node.id]: true }));
    },
    [onSyncNodeToBible]
  );

  // Sound chip playback helper
  const getSynthContext = useCallback((): AudioContext | null => {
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

  const handleToggleSoundChip = useCallback(
    (ref: StoryEntityRef) => {
      if (masterMuted) {
        showToast('Audio is muted in the top bar — unmute to preview sounds');
        return;
      }
      if (playingSoundRefId === ref.id) {
        chipAudioRef.current?.pause();
        setPlayingSoundRefId(null);
        return;
      }
      if (chipAudioRef.current) {
        chipAudioRef.current.pause();
        chipAudioRef.current = null;
      }
      if (!ref.audioPath) {
        const ctx = getSynthContext();
        if (ctx) {
          playSynthHitJuice(ctx, LAST_LANTERN_RULES[0]);
        }
        showToast(`Previewed sound: ${ref.label}`);
        return;
      }
      try {
        const audio = new Audio(ref.audioPath);
        audio.volume = 0.55;
        chipAudioRef.current = audio;
        setPlayingSoundRefId(ref.id);
        audio.onended = () => {
          setPlayingSoundRefId((cur) => (cur === ref.id ? null : cur));
        };
        void audio.play().catch(() => {
          setPlayingSoundRefId(null);
          const ctx = getSynthContext();
          if (ctx) playSynthHitJuice(ctx, LAST_LANTERN_RULES[0]);
        });
      } catch {
        setPlayingSoundRefId(null);
      }
    },
    [masterMuted, playingSoundRefId, getSynthContext, showToast]
  );

  const handleClickEntityRef = useCallback(
    (ref: StoryEntityRef) => {
      if (ref.kind === 'sound') {
        handleToggleSoundChip(ref);
      } else if (ref.kind === 'asset') {
        if (onNavigateToAsset) {
          onNavigateToAsset(ref.id);
        } else {
          showToast(`Linked asset: ${ref.label}`);
        }
      } else if (ref.kind === 'bible') {
        if (onOpenBibleSection) {
          onOpenBibleSection(ref.id);
        } else {
          showToast(`Linked Bible section: ${ref.label}`);
        }
      } else {
        showToast(`Linked item: ${ref.label}`);
      }
    },
    [handleToggleSoundChip, onNavigateToAsset, onOpenBibleSection, showToast]
  );

  const handleToggleNodeEntityRef = useCallback(
    (nodeId: string, ref: StoryEntityRef) => {
      const target = nodes.find((n) => n.id === nodeId);
      if (!target) return;
      const existing = target.entityRefs ?? [];
      const has = existing.some((r) => r.id === ref.id && r.kind === ref.kind);
      const nextRefs = has
        ? existing.filter((r) => !(r.id === ref.id && r.kind === ref.kind))
        : [...existing, ref];
      const updatedNode: StoryNode = { ...target, entityRefs: nextRefs };
      updateCurrentBoard(
        (board) => ({
          ...board,
          nodes: board.nodes.map((n) => (n.id === nodeId ? updatedNode : n)),
        }),
        'update linked items'
      );
      emitBibleSync(updatedNode);
    },
    [nodes, updateCurrentBoard, emitBibleSync]
  );

  // Edge connection creation
  const createConnection = useCallback(
    (fromId: string, toId: string, fromPort: 'right' | 'bottom') => {
      if (fromId === toId) return;
      const fromNode = nodes.find((n) => n.id === fromId);
      const toNode = nodes.find((n) => n.id === toId);
      if (!fromNode || !toNode) return;

      const alreadyExists = edges.some((e) => e.fromId === fromId && e.toId === toId);
      if (alreadyExists) {
        showToast(`Already connected: ${fromNode.title || 'Event'} → ${toNode.title || 'Event'}`);
        return;
      }

      const newEdge: StoryEdge = {
        id: `edge-${Date.now()}`,
        key: `${fromId}->${toId}`,
        fromId,
        toId,
        fromPort,
        tone: toNode.tone === 'neutral' ? 'default' : toNode.tone,
        label: `Go to ${toNode.title || 'Event'}`,
      };
      updateCurrentBoard(
        (board) => ({ ...board, edges: [...board.edges, newEdge] }),
        'connect arrow'
      );
      showToast(`Connected "${fromNode.title || 'Event'}" → "${toNode.title || 'Event'}"`);
    },
    [nodes, edges, updateCurrentBoard, showToast]
  );

  // Inline edge label editing
  const startEditingEdge = useCallback((edge: StoryEdge) => {
    edgeEditCancelledRef.current = false;
    setEditingEdgeId(edge.id);
    setEdgeLabelDraft(edge.label ?? '');
  }, []);

  const commitEdgeLabel = useCallback(
    (edgeId: string) => {
      if (edgeEditCancelledRef.current) {
        edgeEditCancelledRef.current = false;
        setEditingEdgeId(null);
        return;
      }
      const nextLabel = edgeLabelDraft.trim();
      updateCurrentBoard(
        (board) => ({
          ...board,
          edges: board.edges.map((e) =>
            e.id === edgeId ? { ...e, label: nextLabel || undefined } : e
          ),
        }),
        'rename arrow'
      );
      setEditingEdgeId(null);
    },
    [edgeLabelDraft, updateCurrentBoard]
  );

  const handleReverseEdge = useCallback(
    (edgeId: string) => {
      updateCurrentBoard(
        (board) => ({
          ...board,
          edges: board.edges.map((e) =>
            e.id === edgeId
              ? { ...e, fromId: e.toId, toId: e.fromId, key: `${e.toId}->${e.fromId}` }
              : e
          ),
        }),
        'reverse arrow'
      );
      showToast('Reversed arrow direction');
    },
    [updateCurrentBoard, showToast]
  );

  const handleRemoveEdge = useCallback(
    (edgeId: string) => {
      updateCurrentBoard(
        (board) => ({ ...board, edges: board.edges.filter((e) => e.id !== edgeId) }),
        'delete arrow'
      );
      showToast('Removed arrow');
      onTriggerUndoToast?.('Removed arrow', () => graphHistory.undo());
    },
    [updateCurrentBoard, showToast, onTriggerUndoToast, graphHistory]
  );

  // Node status, lock, duplicate, delete, sub-board helpers
  const handleSetNodeProdStatus = useCallback(
    (nodeId: string, status: StoryNodeProdStatus, announceUndo = false) => {
      const target = nodes.find((n) => n.id === nodeId);
      if (!target) return;
      const updated: StoryNode = { ...target, prodStatus: status };
      updateCurrentBoard(
        (board) => ({
          ...board,
          nodes: board.nodes.map((n) => (n.id === nodeId ? updated : n)),
        }),
        `mark ${PROD_STATUS_META[status].label}`
      );
      emitBibleSync(updated);
      const msg = `Marked "${updated.title || 'Card'}" as ${PROD_STATUS_META[status].label}`;
      showToast(msg);
      if (announceUndo) {
        onTriggerUndoToast?.(msg, () => graphHistory.undo());
      }
    },
    [nodes, updateCurrentBoard, emitBibleSync, showToast, onTriggerUndoToast, graphHistory]
  );

  const handleToggleNodeLock = useCallback(
    (nodeId: string) => {
      const target = nodes.find((n) => n.id === nodeId);
      if (!target) return;
      const nextLocked = !target.locked;
      const nodeTitle = target.title || 'Card';
      updateCurrentBoard(
        (board) => ({
          ...board,
          nodes: board.nodes.map((n) =>
            n.id === nodeId ? { ...n, locked: nextLocked } : n
          ),
        }),
        'toggle lock'
      );
      showToast(
        nextLocked
          ? `Locked "${nodeTitle}" (Keep as-is)`
          : `Unlocked "${nodeTitle}"`
      );
    },
    [nodes, updateCurrentBoard, showToast]
  );

  const handleDuplicateNodes = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const sourceNodes = nodes.filter((n) => ids.includes(n.id));
      if (sourceNodes.length === 0) return;
      const now = Date.now();
      const idMap = new Map<string, string>();
      const clones: StoryNode[] = sourceNodes.map((n, idx) => {
        const cloneId = `copy-${now}-${idx}`;
        idMap.set(n.id, cloneId);
        return {
          ...n,
          id: cloneId,
          title: `${n.title || 'Step'} (Copy)`,
          x: snapToGrid(n.x + 32),
          y: snapToGrid(n.y + 32),
          locked: false,
          childBoardId: undefined,
          details: [...n.details],
          entityRefs: n.entityRefs ? [...n.entityRefs] : [],
          media: n.media ? [...n.media] : [],
        };
      });
      const clonedEdges: StoryEdge[] = edges
        .filter((e) => idMap.has(e.fromId) && idMap.has(e.toId))
        .map((e, idx) => ({
          ...e,
          id: `edge-copy-${now}-${idx}`,
          fromId: idMap.get(e.fromId)!,
          toId: idMap.get(e.toId)!,
          key: `${idMap.get(e.fromId)!}->${idMap.get(e.toId)!}`,
        }));

      updateCurrentBoard(
        (board) => ({
          ...board,
          nodes: [...board.nodes, ...clones],
          edges: [...board.edges, ...clonedEdges],
        }),
        clones.length === 1 ? 'duplicate card' : `duplicate ${clones.length} cards`
      );
      setNodeSegmentsMap((prev) => {
        const next = { ...prev };
        clones.forEach((c) => {
          next[c.id] = buildSegmentsForText(c.defaultDirection);
        });
        return next;
      });
      setSelectedNodeId(clones[0].id);
      setSelectedNodeIds(clones.map((c) => c.id));
      showToast(clones.length === 1 ? 'Duplicated card' : `Duplicated ${clones.length} cards`);
    },
    [nodes, edges, updateCurrentBoard, showToast]
  );

  const handleDeleteNodes = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const targetSet = new Set(ids);
      const lockedSkipped = nodes.filter((n) => targetSet.has(n.id) && n.locked);
      const deletableIds = new Set(
        nodes.filter((n) => targetSet.has(n.id) && !n.locked).map((n) => n.id)
      );
      if (deletableIds.size === 0) {
        showToast('Locked card kept as-is — unlock first to delete');
        return;
      }
      updateCurrentBoard(
        (board) => ({
          ...board,
          nodes: board.nodes.filter((n) => !deletableIds.has(n.id)),
          edges: board.edges.filter(
            (e) => !deletableIds.has(e.fromId) && !deletableIds.has(e.toId)
          ),
        }),
        deletableIds.size === 1 ? 'delete card' : `delete ${deletableIds.size} cards`
      );
      setSelectedNodeIds((prev) => prev.filter((id) => !deletableIds.has(id)));
      setSelectedNodeId((cur) => (cur && deletableIds.has(cur) ? null : cur));
      if (expandedNodeId && deletableIds.has(expandedNodeId)) setExpandedNodeId(null);
      const msg =
        lockedSkipped.length > 0
          ? `Deleted ${deletableIds.size} card(s) · ${lockedSkipped.length} locked card kept as-is`
          : deletableIds.size === 1
            ? 'Deleted story card'
            : `Deleted ${deletableIds.size} story cards`;
      showToast(msg);
      onTriggerUndoToast?.(msg, () => graphHistory.undo());
    },
    [nodes, updateCurrentBoard, expandedNodeId, showToast, onTriggerUndoToast, graphHistory]
  );

  const handleOpenOrCreateSubBoard = useCallback(
    (nodeId: string) => {
      const node = nodes.find((n) => n.id === nodeId);
      if (!node) return;
      if (node.childBoardId && graphHistory.state.boards[node.childBoardId]) {
        setActiveBoardPath((prev) => [...prev, node.childBoardId!]);
        selectSingleNode(null);
        setExpandedNodeId(null);
        setPlayNodeId(null);
        return;
      }
      const newBoardId = `sub-${node.id}-${Date.now()}`;
      const baseTitle = node.title || 'Step';
      const defaultImg =
        activeGame === 'last-lantern'
          ? '/assets/last-lantern/concept-keyframe.webp'
          : '/assets/space-hoops/court.jpg';
      const n1: StoryNode = {
        id: `${newBoardId}-n1`,
        kind: 'Step 1',
        scene: node.scene,
        tone: 'neutral',
        title: `${baseTitle} · Start`,
        subtitle: 'Entry beat',
        summary: `Opening beat inside ${baseTitle}.`,
        details: ['Describe what triggers this sub-flow'],
        image: node.image || defaultImg,
        x: 64,
        y: 112,
        defaultDirection: `Refine the opening beat of ${baseTitle}.`,
        prodStatus: 'idea',
      };
      const n2: StoryNode = {
        id: `${newBoardId}-n2`,
        kind: 'Step 2',
        scene: node.scene,
        tone: 'emerald',
        title: `${baseTitle} · Outcome`,
        subtitle: 'Exit beat',
        summary: `Result after completing ${baseTitle}.`,
        details: ['Describe what unlocks or changes next'],
        image: defaultImg,
        x: 400,
        y: 112,
        defaultDirection: `Refine the outcome of ${baseTitle}.`,
        prodStatus: 'idea',
      };
      const newBoard: StoryBoardData = {
        id: newBoardId,
        title: baseTitle,
        parentNodeId: node.id,
        groups: [],
        nodes: [n1, n2],
        edges: [
          {
            id: `${newBoardId}-e1`,
            key: `${n1.id}->${n2.id}`,
            fromId: n1.id,
            toId: n2.id,
            fromPort: 'right',
            tone: 'default',
            label: 'Complete',
          },
        ],
      };

      graphHistory.commit((prev) => {
        const cur = prev.boards[currentBoardId] ?? prev.boards.root;
        return {
          boards: {
            ...prev.boards,
            [cur.id]: {
              ...cur,
              nodes: cur.nodes.map((n) =>
                n.id === node.id ? { ...n, childBoardId: newBoardId } : n
              ),
            },
            [newBoardId]: newBoard,
          },
        };
      }, 'create sub-board');
      setActiveBoardPath((prev) => [...prev, newBoardId]);
      selectSingleNode(n1.id);
      setExpandedNodeId(null);
      setPlayNodeId(null);
      showToast(`Created sub-board for "${baseTitle}"`);
    },
    [nodes, graphHistory, activeGame, currentBoardId, selectSingleNode, showToast]
  );

  // StoryGroupZone actions
  const handleAddGroup = useCallback(
    (atPos?: { x: number; y: number }) => {
      const targetNodes =
        !atPos && selectedNodeIds.length > 0
          ? nodes.filter((n) => selectedNodeIds.includes(n.id))
          : [];
      let gx = 48;
      let gy = 48;
      let gw = 340;
      let gh = 300;
      if (targetNodes.length > 0) {
        const minX = Math.min(...targetNodes.map((n) => n.x));
        const minY = Math.min(...targetNodes.map((n) => n.y));
        const maxX = Math.max(...targetNodes.map((n) => n.x + NODE_W));
        const maxY = Math.max(...targetNodes.map((n) => n.y + NODE_H));
        gx = Math.max(16, snapToGrid(minX - 24));
        gy = Math.max(16, snapToGrid(minY - 52));
        gw = Math.max(280, snapToGrid(maxX - gx + 24));
        gh = Math.max(260, snapToGrid(maxY - gy + 24));
      } else if (atPos) {
        gx = snapToGrid(atPos.x);
        gy = snapToGrid(atPos.y);
      } else if (scrollContainerRef.current) {
        const sc = scrollContainerRef.current;
        gx = snapToGrid((sc.scrollLeft + sc.clientWidth / 2) / zoom - 170);
        gy = snapToGrid((sc.scrollTop + sc.clientHeight / 2) / zoom - 150);
      }

      const newGroup: StoryGroupZone = {
        id: `grp-${Date.now()}`,
        title: targetNodes.length > 0 ? 'Grouped Flow' : 'New Group',
        x: gx,
        y: gy,
        w: gw,
        h: gh,
        tone: 'indigo',
        collapsed: false,
      };
      updateCurrentBoard(
        (board) => ({ ...board, groups: [...board.groups, newGroup] }),
        'add group'
      );
      groupEditCancelledRef.current = false;
      setEditingGroupId(newGroup.id);
      setGroupTitleDraft(newGroup.title);
      showToast('Added group frame');
    },
    [selectedNodeIds, nodes, zoom, updateCurrentBoard, showToast]
  );

  const handleToggleGroupCollapse = useCallback(
    (groupId: string) => {
      updateCurrentBoard(
        (board) => ({
          ...board,
          groups: board.groups.map((g) =>
            g.id === groupId ? { ...g, collapsed: !g.collapsed } : g
          ),
        }),
        'toggle group collapse'
      );
    },
    [updateCurrentBoard]
  );

  const handleSetGroupTone = useCallback(
    (groupId: string, tone: GroupTone) => {
      updateCurrentBoard(
        (board) => ({
          ...board,
          groups: board.groups.map((g) => (g.id === groupId ? { ...g, tone } : g)),
        }),
        'change group tone'
      );
      setTonePickerGroupId(null);
    },
    [updateCurrentBoard]
  );

  const handleUngroup = useCallback(
    (groupId: string) => {
      updateCurrentBoard(
        (board) => ({
          ...board,
          groups: board.groups.filter((g) => g.id !== groupId),
        }),
        'ungroup frame'
      );
      showToast('Removed group frame (cards kept)');
      onTriggerUndoToast?.('Removed group frame', () => graphHistory.undo());
    },
    [updateCurrentBoard, showToast, onTriggerUndoToast, graphHistory]
  );

  const commitGroupTitle = useCallback(
    (groupId: string) => {
      if (groupEditCancelledRef.current) {
        groupEditCancelledRef.current = false;
        setEditingGroupId(null);
        return;
      }
      const nextTitle = groupTitleDraft.trim() || 'Untitled Group';
      updateCurrentBoard(
        (board) => ({
          ...board,
          groups: board.groups.map((g) =>
            g.id === groupId ? { ...g, title: nextTitle } : g
          ),
        }),
        'rename group'
      );
      setEditingGroupId(null);
    },
    [groupTitleDraft, updateCurrentBoard]
  );

  // Add node at specific coordinates or open position
  const addStoryNode = useCallback(
    (opts?: { x?: number; y?: number; title?: string; image?: string; media?: StoryNodeMediaItem[]; startEditing?: boolean }) => {
      const defaultScene =
        sceneFilter !== 'all'
          ? sceneFilter
          : activeGame === 'last-lantern'
            ? 'Stage 1 · Emberfall'
            : 'Tip-Off & 1v1';
      const id = `custom-node-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const pos =
        opts?.x !== undefined && opts?.y !== undefined
          ? { x: snapToGrid(opts.x), y: snapToGrid(opts.y) }
          : findOpenNodePosition(nodes);
      const defaultDocTitle =
        activeGame === 'last-lantern' ? 'Overview & Core Loop' : 'Overview & Rules';
      const defaultSecId = activeGame === 'last-lantern' ? 'sec-pitch' : 'sec-sh-pitch';
      const defaultSecTitle =
        activeGame === 'last-lantern' ? 'Core Pitch & Loop' : 'Core Pitch';
      const newNode: StoryNode = {
        id,
        kind: 'Event',
        scene: defaultScene,
        tone: 'amber',
        title: opts?.title ?? '',
        subtitle: 'Drag to position · Connect ports to link',
        summary: 'New step added to the gameplay loop.',
        details: ['Define what happens in this step'],
        media: opts?.media ?? [],
        bibleDocSlug: 'overview',
        bibleDocTitle: defaultDocTitle,
        bibleSectionId: defaultSecId,
        bibleSectionTitle: defaultSecTitle,
        bibleExcerpt: 'Custom gameplay loop step synced live from Story & Rules.',
        image:
          opts?.image ??
          (activeGame === 'last-lantern'
            ? '/assets/last-lantern/concept-keyframe.webp'
            : '/assets/space-hoops/court.jpg'),
        x: pos.x,
        y: pos.y,
        defaultDirection: 'Describe when this event triggers and what happens next.',
        prodStatus: 'idea',
        entityRefs: [],
      };
      updateCurrentBoard(
        (board) => ({ ...board, nodes: [...board.nodes, newNode] }),
        'add story card'
      );
      setNodeSegmentsMap((prev) => ({
        ...prev,
        [id]: buildSegmentsForText(newNode.defaultDirection),
      }));
      selectSingleNode(id);
      if (opts?.startEditing !== false) {
        setEditingNodeId(id);
      }
      setNewDetailDraft('');
      emitBibleSync(newNode);
      return newNode;
    },
    [sceneFilter, activeGame, nodes, updateCurrentBoard, selectSingleNode, emitBibleSync]
  );

  // Global paste (Win+Shift+S / Ctrl+V) -> attach to selected node or spawn at viewport center
  const handleGlobalPasteFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      const items: StoryNodeMediaItem[] = files.map((file, idx) => {
        const url = trackObjectUrl(file);
        const kind: StoryNodeMediaItem['kind'] = file.type.startsWith('image/')
          ? 'image'
          : file.type.startsWith('video/')
            ? 'video'
            : 'file';
        return {
          id: `paste-${Date.now()}-${idx}`,
          name: file.name || `clipboard-${idx + 1}.png`,
          src: url,
          kind,
        };
      });
      const firstImage = items.find((i) => i.kind === 'image');

      if (selectedNodeId) {
        const target = nodes.find((n) => n.id === selectedNodeId);
        if (target) {
          const updated: StoryNode = {
            ...target,
            image: firstImage ? firstImage.src : target.image,
            iconKey: firstImage ? undefined : target.iconKey,
            media: [...(target.media ?? []), ...items],
          };
          updateCurrentBoard(
            (board) => ({
              ...board,
              nodes: board.nodes.map((n) => (n.id === target.id ? updated : n)),
            }),
            'paste media onto card'
          );
          emitBibleSync(updated);
          showToast(`Pasted ${items.length} file(s) onto "${target.title || 'Card'}"`);
          return;
        }
      }

      // No node selected -> spawn at canvas viewport center
      let cx = 240;
      let cy = 180;
      if (scrollContainerRef.current) {
        const sc = scrollContainerRef.current;
        cx = (sc.scrollLeft + sc.clientWidth / 2) / zoom - NODE_W / 2;
        cy = (sc.scrollTop + sc.clientHeight / 2) / zoom - NODE_H / 2;
      }
      addStoryNode({
        x: cx,
        y: cy,
        title: firstImage ? 'Pasted Reference' : 'Pasted Step',
        image: firstImage?.src,
        media: items,
        startEditing: false,
      });
      showToast('Created story card from clipboard image');
    },
    [
      selectedNodeId,
      nodes,
      zoom,
      trackObjectUrl,
      updateCurrentBoard,
      emitBibleSync,
      addStoryNode,
      showToast,
    ]
  );

  useGlobalPaste(handleGlobalPasteFiles, { enabled: activeView === 'story' });

  // Build this step -> Queue (action: 'build-step')
  const handleBuildStepToQueue = useCallback(
    (node: StoryNode) => {
      const label = node.title || 'Untitled Step';
      const refsText =
        node.entityRefs && node.entityRefs.length > 0
          ? ` · Linked: ${node.entityRefs.map((r) => r.label).join(', ')}`
          : '';
      const detailsText =
        node.details.length > 0 ? ` — ${node.details.slice(0, 3).join('; ')}` : '';
      onAddToReviewQueue({
        targetId: node.id,
        targetName: `Build: ${label}`,
        tab: 'systems' as StudioTab,
        note: `Build step "${label}": ${node.summary}${detailsText}${refsText}`,
        attachments: node.iconKey
          ? []
          : [{ name: `${node.id}.webp`, previewUrl: node.image }],
        action: 'build-step',
      });
      showToast(`Queued "${label}" for build`);
      setJustQueued(true);
      window.setTimeout(() => setJustQueued(false), 1800);
    },
    [onAddToReviewQueue, showToast]
  );

  // Collapsed groups hide enclosed nodes
  const collapsedNodeIds = useMemo(() => {
    const hidden = new Set<string>();
    groups.forEach((g) => {
      if (!g.collapsed) return;
      nodes.forEach((n) => {
        if (isNodeInsideGroup(n, g)) hidden.add(n.id);
      });
    });
    return hidden;
  }, [groups, nodes]);

  const visibleNodes = useMemo(
    () => nodes.filter((n) => !collapsedNodeIds.has(n.id)),
    [nodes, collapsedNodeIds]
  );

  // Orphan / dead-end detection for amber warning badge
  const nodeFlowWarnings = useMemo<Record<string, string>>(() => {
    if (nodes.length <= 1) return {};
    const inCount: Record<string, number> = {};
    const outCount: Record<string, number> = {};
    edges.forEach((e) => {
      outCount[e.fromId] = (outCount[e.fromId] ?? 0) + 1;
      inCount[e.toId] = (inCount[e.toId] ?? 0) + 1;
    });
    const map: Record<string, string> = {};
    nodes.forEach((n) => {
      const inc = inCount[n.id] ?? 0;
      const out = outCount[n.id] ?? 0;
      const isEnding =
        n.tone === 'emerald' ||
        n.tone === 'rose' ||
        n.kind === 'Win' ||
        n.kind === 'Loss';
      if (inc === 0 && out === 0) {
        map[n.id] = 'Disconnected card — drag a blue port to connect it';
      } else if (out === 0 && !isEnding) {
        map[n.id] = 'Dead-end step — add an outgoing arrow or mark as ending';
      }
    });
    return map;
  }, [nodes, edges]);

  // Review triage keyboard shortcuts (A approve, R focus prompt, Left/Right cycle nodes)
  const orderedVisibleNodes = useMemo(
    () => [...visibleNodes].sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y)),
    [visibleNodes]
  );

  const cycleNodeSelection = useCallback(
    (dir: 1 | -1) => {
      if (orderedVisibleNodes.length === 0) return;
      const curIdx = orderedVisibleNodes.findIndex((n) => n.id === selectedNodeId);
      const nextIdx =
        curIdx === -1
          ? dir === 1
            ? 0
            : orderedVisibleNodes.length - 1
          : (curIdx + dir + orderedVisibleNodes.length) % orderedVisibleNodes.length;
      const nextNode = orderedVisibleNodes[nextIdx];
      setLoopFeedbackOpen(false);
      selectSingleNode(nextNode.id);
      if (scrollContainerRef.current) {
        const sc = scrollContainerRef.current;
        const targetLeft = Math.max(0, (nextNode.x + NODE_W / 2) * zoom - sc.clientWidth / 2);
        const targetTop = Math.max(0, (nextNode.y + NODE_H / 2) * zoom - sc.clientHeight / 2);
        sc.scrollTo({ left: targetLeft, top: targetTop, behavior: 'smooth' });
      }
    },
    [orderedVisibleNodes, selectedNodeId, selectSingleNode, zoom]
  );

  useReviewTriage({
    enabled:
      activeView === 'story' &&
      !editingNodeId &&
      !editingEdgeId &&
      !editingGroupId &&
      !linkPickerNodeId &&
      !contextMenu.state.open,
    onApprove: () => {
      const targetId = selectedNodeId ?? orderedVisibleNodes[0]?.id;
      if (!targetId) return;
      selectSingleNode(targetId);
      handleSetNodeProdStatus(targetId, 'in_game', true);
    },
    onRequestChange: () => {
      const targetId = selectedNodeId ?? orderedVisibleNodes[0]?.id;
      if (targetId && !selectedNodeId) {
        setLoopFeedbackOpen(false);
        selectSingleNode(targetId);
      }
      requestAnimationFrame(() => {
        const el = promptContainerRef.current?.querySelector<HTMLElement>(
          '[contenteditable="true"], textarea'
        );
        el?.focus();
      });
    },
    onNext: () => cycleNodeSelection(1),
    onPrev: () => cycleNodeSelection(-1),
  });

  // Keyboard shortcuts: Space pan, Ctrl+G group, Ctrl+D duplicate, Delete/Backspace delete, Esc cancel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeView !== 'story') return;

      if (e.key === 'Escape') {
        if (contextMenu.state.open) {
          contextMenu.closeMenu();
          return;
        }
        if (linkPickerNodeId) {
          setLinkPickerNodeId(null);
          return;
        }
        if (tonePickerGroupId) {
          setTonePickerGroupId(null);
          return;
        }
        if (connectingFrom) {
          setConnectingFrom(null);
          setHoveredTargetNodeId(null);
          return;
        }
        if (expandedNodeId) {
          setExpandedNodeId(null);
          return;
        }
        if (playNodeId) {
          setPlayNodeId(null);
          setVisitedNodeIds([]);
          setActiveEdgeKeys([]);
          return;
        }
      }

      if (isEditableTarget(e.target) || isEditableTarget(document.activeElement)) return;

      if (e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (!spacePressedRef.current) {
          spacePressedRef.current = true;
          setSpacePressed(true);
        }
        e.preventDefault();
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'd') {
        if (selectedNodeIds.length > 0) {
          e.preventDefault();
          handleDuplicateNodes(selectedNodeIds);
        }
        return;
      }

      if (mod && key === 'g') {
        e.preventDefault();
        handleAddGroup();
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && !mod && !e.altKey) {
        if (selectedNodeIds.length > 0) {
          e.preventDefault();
          handleDeleteNodes(selectedNodeIds);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spacePressedRef.current = false;
        setSpacePressed(false);
      }
    };

    const onWindowBlur = () => {
      spacePressedRef.current = false;
      setSpacePressed(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [
    activeView,
    contextMenu,
    linkPickerNodeId,
    tonePickerGroupId,
    connectingFrom,
    expandedNodeId,
    playNodeId,
    selectedNodeIds,
    handleDuplicateNodes,
    handleAddGroup,
    handleDeleteNodes,
  ]);

  // Ctrl+Wheel zoom-to-cursor on the canvas scroll container
  useEffect(() => {
    const sc = scrollContainerRef.current;
    if (!sc || activeView !== 'story') return undefined;

    const handleWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const rect = sc.getBoundingClientRect();
      const pointerX = e.clientX - rect.left;
      const pointerY = e.clientY - rect.top;
      const boardX = (sc.scrollLeft + pointerX) / zoom;
      const boardY = (sc.scrollTop + pointerY) / zoom;
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      const nextZoom = Math.max(0.35, Math.min(1.6, Number((zoom + delta).toFixed(2))));
      if (nextZoom === zoom) return;
      setZoom(nextZoom);
      requestAnimationFrame(() => {
        sc.scrollLeft = Math.max(0, boardX * nextZoom - pointerX);
        sc.scrollTop = Math.max(0, boardY * nextZoom - pointerY);
      });
    };

    sc.addEventListener('wheel', handleWheel, { passive: false });
    return () => sc.removeEventListener('wheel', handleWheel);
  }, [activeView, zoom]);

  // Track scroll container metrics for minimap viewport box
  const syncViewportMetrics = useCallback(() => {
    const sc = scrollContainerRef.current;
    if (!sc) return;
    setViewportMetrics({
      scrollLeft: sc.scrollLeft,
      scrollTop: sc.scrollTop,
      clientWidth: sc.clientWidth,
      clientHeight: sc.clientHeight,
    });
  }, []);

  useEffect(() => {
    syncViewportMetrics();
    window.addEventListener('resize', syncViewportMetrics);
    return () => window.removeEventListener('resize', syncViewportMetrics);
  }, [syncViewportMetrics, zoom, sidebarOpen, activeView, resolvedBoardPath]);

  // Global mousemove / mouseup for node drag, group drag/resize, pan, marquee, and port connection
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      // Panning (Space+Drag or Middle-click)
      const pan = panStateRef.current;
      if (pan && scrollContainerRef.current) {
        const sc = scrollContainerRef.current;
        sc.scrollLeft = pan.origScrollLeft - (e.clientX - pan.startClientX);
        sc.scrollTop = pan.origScrollTop - (e.clientY - pan.startClientY);
        syncViewportMetrics();
        return;
      }

      // Marquee selection drag
      const mq = marqueeRef.current;
      if (mq && boardRef.current) {
        const rect = boardRef.current.getBoundingClientRect();
        const curX = (e.clientX - rect.left) / zoom;
        const curY = (e.clientY - rect.top) / zoom;
        const rx = Math.min(mq.startX, curX);
        const ry = Math.min(mq.startY, curY);
        const rw = Math.abs(curX - mq.startX);
        const rh = Math.abs(curY - mq.startY);
        setMarqueeRect({ x: rx, y: ry, w: rw, h: rh });
        const hitIds = visibleNodes
          .filter(
            (n) =>
              n.x < rx + rw &&
              n.x + NODE_W > rx &&
              n.y < ry + rh &&
              n.y + NODE_H > ry
          )
          .map((n) => n.id);
        setSelectedNodeIds(hitIds);
        setSelectedNodeId(hitIds[0] ?? null);
        return;
      }

      // Group drag / resize
      const gd = groupDragRef.current;
      if (gd) {
        const dx = (e.clientX - gd.startClientX) / zoom;
        const dy = (e.clientY - gd.startClientY) / zoom;
        if (!gd.moved && Math.hypot(dx, dy) > 4) {
          gd.moved = true;
          setDraggingGroupId(gd.groupId);
        }
        if (gd.moved) {
          if (gd.mode === 'move') {
            const nextGx = snapToGrid(gd.origGroup.x + dx);
            const nextGy = snapToGrid(gd.origGroup.y + dy);
            const deltaX = nextGx - gd.origGroup.x;
            const deltaY = nextGy - gd.origGroup.y;
            updateCurrentBoard((board) => ({
              ...board,
              groups: board.groups.map((g) =>
                g.id === gd.groupId ? { ...g, x: nextGx, y: nextGy } : g
              ),
              nodes: board.nodes.map((n) => {
                const orig = gd.enclosedOrigPositions[n.id];
                if (!orig || n.locked) return n;
                return {
                  ...n,
                  x: Math.max(16, orig.x + deltaX),
                  y: Math.max(16, orig.y + deltaY),
                };
              }),
            }));
          } else {
            const nextW = Math.max(240, snapToGrid(gd.origGroup.w + dx));
            const nextH = Math.max(140, snapToGrid(gd.origGroup.h + dy));
            updateCurrentBoard((board) => ({
              ...board,
              groups: board.groups.map((g) =>
                g.id === gd.groupId ? { ...g, w: nextW, h: nextH } : g
              ),
            }));
          }
        }
        return;
      }

      // Node drag (single or multi-select)
      const ds = dragStateRef.current;
      if (ds) {
        const dx = (e.clientX - ds.startClientX) / zoom;
        const dy = (e.clientY - ds.startClientY) / zoom;
        if (!ds.moved && Math.hypot(dx, dy) > 4) {
          ds.moved = true;
          setDraggingNodeId(ds.primaryNodeId);
        }
        if (ds.moved) {
          const origPrimary = ds.origPositions[ds.primaryNodeId];
          if (origPrimary) {
            const snappedPrimaryX = snapToGrid(origPrimary.x + dx);
            const snappedPrimaryY = snapToGrid(origPrimary.y + dy);
            const deltaX = snappedPrimaryX - origPrimary.x;
            const deltaY = snappedPrimaryY - origPrimary.y;
            updateCurrentBoard((board) => ({
              ...board,
              nodes: board.nodes.map((n) => {
                const orig = ds.origPositions[n.id];
                if (!orig) return n;
                return {
                  ...n,
                  x: Math.max(16, orig.x + deltaX),
                  y: Math.max(16, orig.y + deltaY),
                };
              }),
            }));
          }
        }
      }

      if (connectingFrom && boardRef.current) {
        const rect = boardRef.current.getBoundingClientRect();
        const cx = (e.clientX - rect.left) / zoom;
        const cy = (e.clientY - rect.top) / zoom;
        setConnectingFrom((prev) => (prev ? { ...prev, cursorX: cx, cursorY: cy } : null));
      }
    };

    const onMouseUp = () => {
      if (panStateRef.current) {
        panStateRef.current = null;
        setIsPanning(false);
      }

      if (marqueeRef.current) {
        marqueeRef.current = null;
        setMarqueeRect(null);
      }

      if (groupDragRef.current) {
        const gd = groupDragRef.current;
        groupDragRef.current = null;
        setDraggingGroupId(null);
        if (gd.moved) {
          const finalState = graphStateRef.current;
          graphHistory.setState(gd.preDragGraph);
          graphHistory.commit(finalState, gd.mode === 'move' ? 'move group' : 'resize group');
        }
      }

      if (dragStateRef.current) {
        const ds = dragStateRef.current;
        dragStateRef.current = null;
        setDraggingNodeId(null);
        if (ds.moved) {
          const finalState = graphStateRef.current;
          graphHistory.setState(ds.preDragGraph);
          graphHistory.commit(
            finalState,
            ds.movingNodeIds.length > 1 ? 'move cards' : 'move card'
          );
        }
      }

      if (connectingFrom && connectingFrom.isDragging) {
        if (hoveredTargetNodeId && hoveredTargetNodeId !== connectingFrom.nodeId) {
          createConnection(connectingFrom.nodeId, hoveredTargetNodeId, connectingFrom.port);
          setConnectingFrom(null);
          setHoveredTargetNodeId(null);
        } else {
          setConnectingFrom((prev) => (prev ? { ...prev, isDragging: false } : null));
        }
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [
    connectingFrom,
    hoveredTargetNodeId,
    zoom,
    visibleNodes,
    updateCurrentBoard,
    graphHistory,
    createConnection,
    syncViewportMetrics,
  ]);

  // Mechanics audio + hit-juice preview
  const playRuleAudio = (rule: MechanicRule, piece?: ImpactPiece) => {
    if (masterMuted) return;

    const fallbackSynth = () => {
      const ctx = getSynthContext();
      if (ctx) {
        playSynthHitJuice(ctx, rule, piece);
      }
    };

    if (!rule.audioPath) {
      fallbackSynth();
      return;
    }

    try {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(rule.audioPath);
      audio.volume = 0.55;
      audioRef.current = audio;
      void audio.play().catch(() => {
        fallbackSynth();
      });
      if (rule.audioPath.includes('loop-fire')) {
        window.setTimeout(() => {
          if (audioRef.current === audio) {
            audio.pause();
          }
        }, 2400);
      }
    } catch {
      fallbackSynth();
    }
  };

  const triggerHitVisual = (rule: MechanicRule, piece?: ImpactPiece) => {
    const key = piece ? `${rule.id}:${piece.id}` : `${rule.id}:full`;
    setActivePieceKey(key);
    const shouldPause = (!piece || piece.kind === 'pause') && rule.hitPauseMs > 0;
    const shouldShake = (!piece || piece.kind === 'shake' || piece.kind === 'pause') && rule.screenShake > 0;

    if (shouldPause) {
      setHitPauseRuleId(rule.id);
      window.setTimeout(
        () => setHitPauseRuleId((cur) => (cur === rule.id ? null : cur)),
        Math.max(120, rule.hitPauseMs * 3)
      );
    }
    if (shouldShake) {
      const delay = shouldPause ? Math.min(180, rule.hitPauseMs) : 0;
      window.setTimeout(() => {
        setShakingRuleId(rule.id);
        window.setTimeout(
          () => setShakingRuleId((cur) => (cur === rule.id ? null : cur)),
          340
        );
      }, delay);
    }
    if (!piece || piece.kind === 'sfx') {
      playRuleAudio(rule, piece);
    }
    window.setTimeout(() => setActivePieceKey((cur) => (cur === key ? null : cur)), 650);
  };

  // Node details & media
  const handleAddNodeDetail = (nodeId: string, overrideText?: string) => {
    const text = (overrideText ?? newDetailDraft).trim();
    if (!text) return;
    const target = nodes.find((n) => n.id === nodeId);
    if (!target) return;
    const updated: StoryNode = { ...target, details: [...target.details, text] };
    updateCurrentBoard(
      (board) => ({
        ...board,
        nodes: board.nodes.map((n) => (n.id === nodeId ? updated : n)),
      }),
      'add step detail'
    );
    if (overrideText !== undefined) setPeekDetailDraft('');
    else setNewDetailDraft('');
    emitBibleSync(updated);
    showToast(`Synced to Game Bible (${updated.bibleDocTitle || 'Overview'})`);
  };

  const handleAddNodeMedia = (nodeId: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const target = nodes.find((n) => n.id === nodeId);
    if (!target) return;
    const added: StoryNodeMediaItem[] = Array.from(files).map((file, idx) => {
      const url = trackObjectUrl(file);
      const kind: StoryNodeMediaItem['kind'] = file.type.startsWith('image/')
        ? 'image'
        : file.type.startsWith('video/')
          ? 'video'
          : 'file';
      return {
        id: `nm-${Date.now()}-${idx}`,
        name: file.name,
        src: url,
        kind,
      };
    });
    const updated: StoryNode = { ...target, media: [...(target.media ?? []), ...added] };
    updateCurrentBoard(
      (board) => ({
        ...board,
        nodes: board.nodes.map((n) => (n.id === nodeId ? updated : n)),
      }),
      'add step media'
    );
    emitBibleSync(updated);
    showToast(`Added media & synced to Game Bible (${updated.bibleDocTitle || 'Overview'})`);
  };

  const handleRemoveNodeMedia = (nodeId: string, mediaId: string) => {
    const target = nodes.find((n) => n.id === nodeId);
    if (!target) return;
    const removed = (target.media ?? []).find((m) => m.id === mediaId);
    if (removed) revokeObjectUrl(removed.src);
    const updated: StoryNode = {
      ...target,
      media: (target.media ?? []).filter((m) => m.id !== mediaId),
    };
    updateCurrentBoard(
      (board) => ({
        ...board,
        nodes: board.nodes.map((n) => (n.id === nodeId ? updated : n)),
      }),
      'remove step media'
    );
    emitBibleSync(updated);
    showToast(`Updated & synced to Game Bible (${updated.bibleDocTitle || 'Overview'})`);
  };

  const handleRemoveNodeDetail = (nodeId: string, idx: number) => {
    const target = nodes.find((n) => n.id === nodeId);
    if (!target) return;
    const updated: StoryNode = {
      ...target,
      details: target.details.filter((_, i) => i !== idx),
    };
    updateCurrentBoard(
      (board) => ({
        ...board,
        nodes: board.nodes.map((n) => (n.id === nodeId ? updated : n)),
      }),
      'remove step detail'
    );
    emitBibleSync(updated);
    showToast(`Updated & synced to Game Bible (${updated.bibleDocTitle || 'Overview'})`);
  };

  // Smart + Add
  const handleAddItem = () => {
    const defaultScene =
      sceneFilter !== 'all'
        ? sceneFilter
        : activeGame === 'last-lantern'
          ? 'Stage 1 · Emberfall'
          : 'Tip-Off & 1v1';

    if (activeView === 'mechanics') {
      const id = `custom-rule-${Date.now()}`;
      const newRule: MechanicRule = {
        id,
        scene: defaultScene,
        when: '',
        then: '',
        hitPauseMs: 35,
        screenShake: 5,
        pieces: [
          { id: 'p-pause', label: 'Hit Pause', kind: 'pause' },
          { id: 'p-vfx', label: 'Burst VFX', kind: 'vfx' },
          { id: 'p-sfx', label: 'Impact SFX', kind: 'sfx' },
        ],
        defaultDirection: 'Tune the timing and feedback so this hit feels crisp in gameplay.',
      };
      setRules((prev) => [...prev, newRule]);
      setRuleSegmentsMap((prev) => ({
        ...prev,
        [id]: buildSegmentsForText(newRule.defaultDirection),
      }));
      setSelectedRuleId(id);
      setEditingRuleId(id);
      return;
    }

    addStoryNode();
  };

  // Mechanics rule duplicate / delete / add piece
  const handleDuplicateRule = (rule: MechanicRule) => {
    const cloneId = `rule-copy-${Date.now()}`;
    const clone: MechanicRule = {
      ...rule,
      id: cloneId,
      when: `${rule.when || 'Custom rule'} (Copy)`,
      pieces: rule.pieces.map((p, idx) => ({ ...p, id: `${p.id}-c${idx}` })),
    };
    setRules((prev) => {
      const idx = prev.findIndex((r) => r.id === rule.id);
      if (idx === -1) return [...prev, clone];
      return [...prev.slice(0, idx + 1), clone, ...prev.slice(idx + 1)];
    });
    setRuleSegmentsMap((prev) => ({
      ...prev,
      [cloneId]: buildSegmentsForText(clone.defaultDirection),
    }));
    setSelectedRuleId(cloneId);
    showToast('Duplicated mechanic rule');
  };

  const handleDeleteRule = (rule: MechanicRule) => {
    const prevRules = rules;
    setRules((cur) => cur.filter((r) => r.id !== rule.id));
    if (selectedRuleId === rule.id) setSelectedRuleId(null);
    const msg = `Deleted rule "${rule.when || 'Custom rule'}"`;
    showToast(msg);
    onTriggerUndoToast?.(msg, () => setRules(prevRules));
  };

  const handleAddPieceToRule = (ruleId: string) => {
    const label = newPieceLabel.trim();
    if (!label) return;
    const newPiece: ImpactPiece = {
      id: `piece-${Date.now()}`,
      label,
      kind: newPieceKind,
    };
    setRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, pieces: [...r.pieces, newPiece] } : r))
    );
    setNewPieceLabel('');
    setAddingPieceRuleId(null);
    showToast(`Added "${label}" piece`);
  };

  const handleRemovePieceFromRule = (ruleId: string, pieceId: string) => {
    setRules((prev) =>
      prev.map((r) =>
        r.id === ruleId ? { ...r, pieces: r.pieces.filter((p) => p.id !== pieceId) } : r
      )
    );
  };

  const selectedNode = selectedNodeId
    ? nodes.find((n) => n.id === selectedNodeId) ?? null
    : null;
  const selectedRule = selectedRuleId
    ? rules.find((r) => r.id === selectedRuleId) ?? null
    : null;

  const playNode = useMemo(
    () => (playNodeId ? nodes.find((n) => n.id === playNodeId) ?? null : null),
    [nodes, playNodeId]
  );

  const walkthroughChoices = useMemo<WalkthroughChoice[]>(() => {
    if (!playNode) return [];
    const outgoing = edges.filter((e) => e.fromId === playNode.id);
    return outgoing
      .map((edge) => {
        const target = nodes.find((n) => n.id === edge.toId);
        if (!target) return null;
        return {
          label: edge.label || `Go to ${target.title || 'Untitled Event'}`,
          targetId: target.id,
          edgeKey: edge.key,
          tone: edge.tone,
        };
      })
      .filter(Boolean) as WalkthroughChoice[];
  }, [playNode, edges, nodes]);

  const handleStartWalkthrough = (startId: string) => {
    setPlayNodeId(startId);
    setVisitedNodeIds([startId]);
    setActiveEdgeKeys([]);
    setSimResources(
      activeGame === 'last-lantern'
        ? { Oil: 80, Health: 100, Scrap: 15 }
        : { Energy: 100, Score: 0, Hype: 50 }
    );
    selectSingleNode(startId);
  };

  const handlePickWalkthroughChoice = (choice: WalkthroughChoice) => {
    setPlayNodeId(choice.targetId);
    selectSingleNode(choice.targetId);
    setVisitedNodeIds((prev) =>
      prev.includes(choice.targetId) ? prev : [...prev, choice.targetId]
    );
    setActiveEdgeKeys((prev) =>
      prev.includes(choice.edgeKey) ? prev : [...prev, choice.edgeKey]
    );
    const targetNode = nodes.find((n) => n.id === choice.targetId);
    const text = `${choice.label} ${targetNode?.title || ''} ${targetNode?.subtitle || ''}`.toLowerCase();
    setSimResources((prev) => {
      const next = { ...prev };
      if (activeGame === 'last-lantern') {
        if (text.includes('refill') || text.includes('camp') || text.includes('shop') || text.includes('reward')) {
          next.Oil = Math.min(100, (next.Oil ?? 80) + 25);
          next.Scrap = (next.Scrap ?? 15) + 10;
        } else if (text.includes('boss') || text.includes('ambush') || text.includes('combat') || text.includes('dark')) {
          next.Oil = Math.max(0, (next.Oil ?? 80) - 20);
          next.Health = Math.max(0, (next.Health ?? 100) - 20);
        } else {
          next.Oil = Math.max(0, (next.Oil ?? 80) - 10);
          next.Scrap = (next.Scrap ?? 15) + 5;
        }
      } else {
        if (text.includes('dunk') || text.includes('score') || text.includes('win')) {
          next.Score = (next.Score ?? 0) + 2;
          next.Hype = Math.min(100, (next.Hype ?? 50) + 15);
          next.Energy = Math.max(0, (next.Energy ?? 100) - 15);
        } else if (text.includes('rest') || text.includes('upgrade') || text.includes('shop')) {
          next.Energy = Math.min(100, (next.Energy ?? 100) + 25);
        } else {
          next.Energy = Math.max(0, (next.Energy ?? 100) - 10);
          next.Hype = Math.min(100, (next.Hype ?? 50) + 5);
        }
      }
      return next;
    });
  };

  const handleCloseWalkthrough = () => {
    setPlayNodeId(null);
    setVisitedNodeIds([]);
    setActiveEdgeKeys([]);
  };

  const fitAllToNodes = useCallback((list: StoryNode[]) => {
    const scroller = scrollContainerRef.current;
    if (!scroller || list.length === 0) {
      setZoom(1);
      return;
    }
    const maxX = Math.max(1040, ...list.map((n) => n.x + NODE_W + 64));
    const maxY = Math.max(640, ...list.map((n) => n.y + NODE_H + 64));
    const availW = Math.max(320, scroller.clientWidth - 40);
    const availH = Math.max(240, scroller.clientHeight - 40);
    const nextZoom = Math.max(0.4, Math.min(1.2, Math.min(availW / maxX, availH / maxY)));
    setZoom(Number(nextZoom.toFixed(2)));
  }, []);

  const handleResetView = useCallback(() => {
    setZoom(1);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
    }
  }, []);

  // Arrange Flow (L->R) topological auto-layout
  const handleArrangeFlowLR = useCallback(() => {
    if (nodes.length === 0) return;
    const inDeg = new Map<string, number>();
    const outAdj = new Map<string, string[]>();
    nodes.forEach((n) => {
      inDeg.set(n.id, 0);
      outAdj.set(n.id, []);
    });
    edges.forEach((e) => {
      if (inDeg.has(e.toId) && outAdj.has(e.fromId)) {
        inDeg.set(e.toId, (inDeg.get(e.toId) ?? 0) + 1);
        outAdj.get(e.fromId)!.push(e.toId);
      }
    });

    const depth = new Map<string, number>();
    const queue: string[] = nodes
      .filter((n) => (inDeg.get(n.id) ?? 0) === 0)
      .sort((a, b) => a.y - b.y)
      .map((n) => n.id);
    if (queue.length === 0) queue.push(nodes[0].id);
    queue.forEach((id) => depth.set(id, 0));

    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const curD = depth.get(cur) ?? 0;
      for (const nxt of outAdj.get(cur) ?? []) {
        if (!depth.has(nxt) || (depth.get(nxt)! < curD + 1 && curD < nodes.length)) {
          depth.set(nxt, curD + 1);
          queue.push(nxt);
        }
      }
    }
    // Any unvisited cycle/orphan nodes get placed by existing x order
    nodes.forEach((n) => {
      if (!depth.has(n.id)) depth.set(n.id, 0);
    });

    const cols = new Map<number, StoryNode[]>();
    nodes.forEach((n) => {
      const d = depth.get(n.id) ?? 0;
      const list = cols.get(d) ?? [];
      list.push(n);
      cols.set(d, list);
    });

    const colSpacing = NODE_W + 96;
    const rowSpacing = NODE_H + 56;
    const posMap = new Map<string, { x: number; y: number }>();

    Array.from(cols.entries())
      .sort((a, b) => a[0] - b[0])
      .forEach(([colIdx, colNodes]) => {
        colNodes
          .sort((a, b) => a.y - b.y)
          .forEach((n, rowIdx) => {
            posMap.set(n.id, {
              x: snapToGrid(48 + colIdx * colSpacing),
              y: snapToGrid(64 + rowIdx * rowSpacing),
            });
          });
      });

    const arranged = nodes.map((n) => {
      if (n.locked) return n;
      const pos = posMap.get(n.id);
      return pos ? { ...n, x: pos.x, y: pos.y } : n;
    });

    updateCurrentBoard((board) => ({ ...board, nodes: arranged }), 'arrange flow L→R');
    fitAllToNodes(arranged);
    showToast('Arranged flow Left → Right — Ctrl+Z to undo');
  }, [nodes, edges, updateCurrentBoard, fitAllToNodes, showToast]);

  const handleArrangeLoop = () => {
    if (nodes.length === 0) return;
    const count = nodes.length;
    const rx = Math.max(310, Math.round(count * 62));
    const ry = Math.max(220, Math.round(count * 44));
    const cx = rx + 64;
    const cy = ry + 64;
    const arranged = nodes.map((n, idx) => {
      if (n.locked) return n;
      const angle = -Math.PI / 2 + (idx / count) * Math.PI * 2;
      return {
        ...n,
        x: snapToGrid(cx + Math.cos(angle) * rx - NODE_W / 2),
        y: snapToGrid(cy + Math.sin(angle) * ry - NODE_H / 2),
      };
    });
    updateCurrentBoard((board) => ({ ...board, nodes: arranged }), 'arrange loop');
    fitAllToNodes(arranged);
    showToast('Arranged as a visual loop — Ctrl+Z to undo');
  };

  const handleClearBoard = () => {
    if (nodes.length === 0 && edges.length === 0 && groups.length === 0) return;
    const lockedNodes = nodes.filter((n) => n.locked);
    updateCurrentBoard(
      (board) => ({
        ...board,
        nodes: lockedNodes,
        edges: [],
        groups: [],
      }),
      'clear board'
    );
    selectSingleNode(null);
    setPlayNodeId(null);
    setConnectingFrom(null);
    const msg =
      lockedNodes.length > 0
        ? `Board cleared (${lockedNodes.length} locked card kept as-is) — Ctrl+Z to undo`
        : 'Board cleared (game files untouched) — Ctrl+Z to undo';
    showToast(msg);
    onTriggerUndoToast?.(msg, () => graphHistory.undo());
  };

  const handleUploadNodeVisual = (nodeId: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    const url = trackObjectUrl(file);
    updateCurrentBoard(
      (board) => ({
        ...board,
        nodes: board.nodes.map((n) =>
          n.id === nodeId ? { ...n, image: url, iconKey: undefined } : n
        ),
      }),
      'change card visual'
    );
    setVisualPickerOpen(false);
    showToast('Updated node screenshot');
  };

  const activeSegments: InlinePromptSegment[] =
    activeView === 'story' && loopFeedbackOpen && !selectedNode
      ? loopSegments
      : activeView === 'story' && selectedNode
        ? nodeSegmentsMap[selectedNode.id] ?? buildSegmentsForText(selectedNode.defaultDirection)
        : activeView === 'mechanics' && selectedRule
          ? ruleSegmentsMap[selectedRule.id] ?? buildSegmentsForText(selectedRule.defaultDirection)
          : [];

  const handleSegmentsChange = (next: InlinePromptSegment[]) => {
    if (activeView === 'story' && loopFeedbackOpen && !selectedNode) {
      setLoopSegments(next);
    } else if (activeView === 'story' && selectedNode) {
      setNodeSegmentsMap((prev) => ({ ...prev, [selectedNode.id]: next }));
    } else if (activeView === 'mechanics' && selectedRule) {
      setRuleSegmentsMap((prev) => ({ ...prev, [selectedRule.id]: next }));
    }
  };

  // URL.createObjectURL preview in handleDropFiles with tracked cleanup
  const handleDropFiles = (files: FileList) => {
    const added: InlinePromptSegment[] = [];
    Array.from(files).forEach((file) => {
      const sizeKb = `${Math.max(1, Math.round(file.size / 1024))} KB`;
      const previewUrl =
        file.type.startsWith('image/') || file.type.startsWith('video/')
          ? trackObjectUrl(file)
          : undefined;
      added.push({
        type: 'media',
        mediaName: file.name,
        mediaSize: sizeKb,
        mediaUrl: previewUrl,
      });
      added.push({ type: 'text', text: ' ' });
    });
    handleSegmentsChange([...activeSegments, ...added]);
  };

  const handleQueueActive = () => {
    const note = serializeSegments(activeSegments);
    if (!note) return;

    const segAttachments: AttachedMedia[] = activeSegments
      .filter((s) => s.type === 'media' && s.mediaName)
      .map((s) => ({ name: s.mediaName!, previewUrl: s.mediaUrl }));

    if (activeView === 'story' && loopFeedbackOpen && !selectedNode) {
      onAddToReviewQueue({
        targetId: `${activeGame}-gameplay-loop`,
        targetName: 'Entire Gameplay Loop',
        tab: 'systems' as StudioTab,
        note: `[Entire Gameplay Loop] ${note}`,
        attachments: segAttachments,
        action: 'note',
      });
    } else if (activeView === 'story' && selectedNode) {
      const label = selectedNode.title || 'Untitled Story Event';
      const bibleHint = selectedNode.bibleDocTitle
        ? ` [Syncs with Game Bible: ${selectedNode.bibleDocTitle}]`
        : '';
      onAddToReviewQueue({
        targetId: selectedNode.id,
        targetName: label,
        tab: 'systems' as StudioTab,
        note: `[${label}] ${note}${bibleHint}`,
        attachments:
          segAttachments.length > 0
            ? segAttachments
            : selectedNode.iconKey
              ? []
              : [{ name: `${selectedNode.id}.webp`, previewUrl: selectedNode.image }],
        action: 'note',
      });
    } else if (activeView === 'mechanics' && selectedRule) {
      const whenLabel = selectedRule.when || 'Custom rule';
      const thenLabel = selectedRule.then || 'Custom reaction';
      onAddToReviewQueue({
        targetId: selectedRule.id,
        targetName: whenLabel,
        tab: 'systems' as StudioTab,
        note: `[When: ${whenLabel} -> ${thenLabel} · Hit-Pause ${selectedRule.hitPauseMs}ms · Shake ${selectedRule.screenShake}] ${note}`,
        attachments: segAttachments,
        action: 'note',
      });
    } else {
      return;
    }

    setJustQueued(true);
    window.setTimeout(() => setJustQueued(false), 1800);
  };

  const handleToggleMarkMoment = (node: StoryNode) => {
    const label = node.title || 'Untitled Event';
    const exists = bookmarkedNodeIds.includes(node.id);
    if (exists) {
      setBookmarkedNodeIds((prev) => prev.filter((id) => id !== node.id));
      showToast(`Removed moment mark from "${label}"`);
    } else {
      setBookmarkedNodeIds((prev) => [...prev, node.id]);
      showToast(`Marked moment "${label}" — press \\ in playtest to jump right here`);
    }
  };

  const handleJumpToMoment = () => {
    if (!selectedNode) return;
    const label = selectedNode.title || 'Untitled Event';
    if (!bookmarkedNodeIds.includes(selectedNode.id)) {
      setBookmarkedNodeIds((prev) => [...prev, selectedNode.id]);
    }
    setJumpFeedback(true);
    showToast(`Playtest jump target set: "${label}" (\\)`);
    window.setTimeout(() => setJumpFeedback(false), 2400);
  };

  // Context menu items builder
  const contextMenuMeta = useMemo<{ title?: string; items: ContextMenuItem[] }>(() => {
    const target = contextMenu.state.target;
    if (!target) return { items: [] };

    if (target.kind === 'node') {
      const node = nodes.find((n) => n.id === target.nodeId);
      if (!node) return { items: [] };
      const hasSub = Boolean(node.childBoardId && graphHistory.state.boards[node.childBoardId]);
      const curStatus = node.prodStatus ?? 'idea';
      return {
        title: node.title || 'Story Card',
        items: [
          {
            id: 'node-edit',
            label: 'Edit',
            icon: <Pencil className="w-3.5 h-3.5" />,
            onSelect: () => {
              setLoopFeedbackOpen(false);
              selectSingleNode(node.id);
              setEditingNodeId(node.id);
            },
          },
          {
            id: 'node-dup',
            label: 'Duplicate',
            icon: <Copy className="w-3.5 h-3.5" />,
            shortcut: 'Ctrl+D',
            onSelect: () => handleDuplicateNodes([node.id]),
          },
          {
            id: 'node-status-idea',
            label: curStatus === 'idea' ? 'Idea (Current)' : 'Idea',
            sectionLabel: 'Change Status',
            dividerBefore: true,
            icon: <span className="w-2 h-2 rounded-full bg-slate-400" />,
            onSelect: () => handleSetNodeProdStatus(node.id, 'idea'),
          },
          {
            id: 'node-status-building',
            label: curStatus === 'building' ? 'Building (Current)' : 'Building',
            icon: <span className="w-2 h-2 rounded-full bg-amber-500" />,
            onSelect: () => handleSetNodeProdStatus(node.id, 'building'),
          },
          {
            id: 'node-status-ingame',
            label: curStatus === 'in_game' ? 'In Game (Current)' : 'In Game',
            icon: <span className="w-2 h-2 rounded-full bg-emerald-500" />,
            shortcut: 'A',
            onSelect: () => handleSetNodeProdStatus(node.id, 'in_game', true),
          },
          {
            id: 'node-subboard',
            label: hasSub ? 'Open Sub-board' : 'Create Sub-board',
            icon: hasSub ? (
              <FolderOpen className="w-3.5 h-3.5" />
            ) : (
              <FolderPlus className="w-3.5 h-3.5" />
            ),
            dividerBefore: true,
            onSelect: () => handleOpenOrCreateSubBoard(node.id),
          },
          {
            id: 'node-lock',
            label: node.locked ? 'Unlock (Allow edits)' : 'Keep as-is (Lock)',
            icon: node.locked ? (
              <Unlock className="w-3.5 h-3.5" />
            ) : (
              <Lock className="w-3.5 h-3.5" />
            ),
            onSelect: () => handleToggleNodeLock(node.id),
          },
          {
            id: 'node-build',
            label: 'Build this step → Queue',
            icon: <Hammer className="w-3.5 h-3.5" />,
            dividerBefore: true,
            onSelect: () => handleBuildStepToQueue(node),
          },
          {
            id: 'node-delete',
            label: node.locked ? 'Delete (Locked)' : 'Delete',
            icon: <Trash2 className="w-3.5 h-3.5" />,
            shortcut: 'Del',
            danger: true,
            disabled: Boolean(node.locked),
            dividerBefore: true,
            onSelect: () => handleDeleteNodes([node.id]),
          },
        ],
      };
    }

    if (target.kind === 'edge') {
      const edge = edges.find((e) => e.id === target.edgeId);
      if (!edge) return { items: [] };
      return {
        title: edge.label || 'Arrow Connection',
        items: [
          {
            id: 'edge-label',
            label: 'Edit label',
            icon: <Pencil className="w-3.5 h-3.5" />,
            onSelect: () => startEditingEdge(edge),
          },
          {
            id: 'edge-reverse',
            label: 'Reverse',
            icon: <ArrowLeftRight className="w-3.5 h-3.5" />,
            onSelect: () => handleReverseEdge(edge.id),
          },
          {
            id: 'edge-delete',
            label: 'Delete',
            icon: <Trash2 className="w-3.5 h-3.5" />,
            danger: true,
            dividerBefore: true,
            onSelect: () => handleRemoveEdge(edge.id),
          },
        ],
      };
    }

    if (target.kind === 'group') {
      const group = groups.find((g) => g.id === target.groupId);
      if (!group) return { items: [] };
      return {
        title: group.title || 'Group Frame',
        items: [
          {
            id: 'grp-rename',
            label: 'Rename',
            icon: <Pencil className="w-3.5 h-3.5" />,
            onSelect: () => {
              groupEditCancelledRef.current = false;
              setEditingGroupId(group.id);
              setGroupTitleDraft(group.title);
            },
          },
          {
            id: 'grp-collapse',
            label: group.collapsed ? 'Expand' : 'Collapse',
            icon: group.collapsed ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            ),
            onSelect: () => handleToggleGroupCollapse(group.id),
          },
          ...GROUP_TONES.map((t, idx) => ({
            id: `grp-tone-${t.id}`,
            label: t.label,
            sectionLabel: idx === 0 ? 'Tone' : undefined,
            dividerBefore: idx === 0,
            icon: <span className={`w-2.5 h-2.5 rounded-full ${t.swatchCls}`} />,
            onSelect: () => handleSetGroupTone(group.id, t.id),
          })),
          {
            id: 'grp-ungroup',
            label: 'Ungroup',
            icon: <Trash2 className="w-3.5 h-3.5" />,
            danger: true,
            dividerBefore: true,
            onSelect: () => handleUngroup(group.id),
          },
        ],
      };
    }

    // Canvas background menu
    return {
      title: currentBoard.title,
      items: [
        {
          id: 'canvas-add-step',
          label: 'Add Step',
          icon: <Plus className="w-3.5 h-3.5" />,
          onSelect: () => {
            setLoopFeedbackOpen(false);
            addStoryNode({ x: target.canvasX - NODE_W / 2, y: target.canvasY - NODE_H / 2 });
          },
        },
        {
          id: 'canvas-add-group',
          label: 'Add Group',
          icon: <FolderPlus className="w-3.5 h-3.5" />,
          shortcut: 'Ctrl+G',
          onSelect: () => handleAddGroup({ x: target.canvasX, y: target.canvasY }),
        },
        {
          id: 'canvas-paste',
          label: 'Paste',
          icon: <Clipboard className="w-3.5 h-3.5" />,
          shortcut: 'Ctrl+V',
          onSelect: () => {
            if (navigator.clipboard?.read) {
              void navigator.clipboard
                .read()
                .then(async (clipItems) => {
                  const pastedFiles: File[] = [];
                  for (const ci of clipItems) {
                    const imgType = ci.types.find((t) => t.startsWith('image/'));
                    if (imgType) {
                      const blob = await ci.getType(imgType);
                      pastedFiles.push(
                        new File([blob], `pasted-${Date.now()}.png`, { type: imgType })
                      );
                    }
                  }
                  if (pastedFiles.length > 0) {
                    handleGlobalPasteFiles(pastedFiles);
                  } else {
                    showToast('No image in clipboard — press Ctrl+V after copying a screenshot');
                  }
                })
                .catch(() => {
                  showToast('Press Ctrl+V on the board to paste a screenshot');
                });
            } else {
              showToast('Press Ctrl+V on the board to paste a screenshot');
            }
          },
        },
        {
          id: 'canvas-arrange-lr',
          label: 'Arrange Flow (L→R)',
          icon: <LayoutGrid className="w-3.5 h-3.5" />,
          dividerBefore: true,
          onSelect: () => handleArrangeFlowLR(),
        },
        {
          id: 'canvas-reset-view',
          label: 'Reset View',
          icon: <Maximize2 className="w-3.5 h-3.5" />,
          onSelect: () => handleResetView(),
        },
      ],
    };
  }, [
    contextMenu.state.target,
    nodes,
    edges,
    groups,
    graphHistory.state.boards,
    currentBoard.title,
    selectSingleNode,
    handleDuplicateNodes,
    handleSetNodeProdStatus,
    handleOpenOrCreateSubBoard,
    handleToggleNodeLock,
    handleBuildStepToQueue,
    handleDeleteNodes,
    startEditingEdge,
    handleReverseEdge,
    handleRemoveEdge,
    handleToggleGroupCollapse,
    handleSetGroupTone,
    handleUngroup,
    addStoryNode,
    handleAddGroup,
    handleGlobalPasteFiles,
    handleArrangeFlowLR,
    handleResetView,
    showToast,
  ]);

  const groundCls = darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#f8f9fb] text-[#111827]';
  const panelCls = darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-[#e5e7eb]';
  const mutedCls = darkMode ? 'text-slate-300' : 'text-[#525c6b]';
  const wellCls = darkMode ? 'bg-slate-800/80 border-slate-700' : 'bg-[#f8f9fb] border-[#e5e7eb]';

  const tonePillCls = (tone: StoryNode['tone']) => {
    if (tone === 'amber') {
      return darkMode
        ? 'bg-slate-950/92 text-amber-300 border-amber-400/70 shadow-xs'
        : 'bg-amber-100/95 text-amber-950 border-amber-300 shadow-xs';
    }
    if (tone === 'emerald') {
      return darkMode
        ? 'bg-slate-950/92 text-emerald-300 border-emerald-400/70 shadow-xs'
        : 'bg-emerald-100/95 text-emerald-950 border-emerald-300 shadow-xs';
    }
    if (tone === 'rose') {
      return darkMode
        ? 'bg-slate-950/92 text-rose-300 border-rose-400/70 shadow-xs'
        : 'bg-rose-100/95 text-rose-950 border-rose-300 shadow-xs';
    }
    return darkMode
      ? 'bg-slate-950/92 text-slate-100 border-slate-600 shadow-xs'
      : 'bg-white/95 text-[#111827] border-[#d1d5db] shadow-xs';
  };

  const hasPromptContent = Boolean(
    activeSegments.some(
      (s) => (s.type === 'text' && (s.text || '').trim().length > 0) || s.type === 'media'
    )
  );

  const showSelectionCard =
    (activeView === 'story' && (selectedNode !== null || loopFeedbackOpen)) ||
    (activeView === 'mechanics' && selectedRule !== null);

  const showRightColumn = showSelectionCard || showQuickTips;
  const arrowSpec = ARROW_WEIGHT_SPEC[arrowWeight];

  const selectedOutgoingEdges = useMemo(
    () => (selectedNode ? edges.filter((e) => e.fromId === selectedNode.id) : []),
    [edges, selectedNode]
  );

  // Dynamic board dimensions
  const boardWidth = useMemo(
    () =>
      Math.max(
        1040,
        ...nodes.map((n) => n.x + NODE_W + 72),
        ...groups.map((g) => g.x + g.w + 72)
      ),
    [nodes, groups]
  );
  const boardHeight = useMemo(
    () =>
      Math.max(
        640,
        ...nodes.map((n) => n.y + NODE_H + 72),
        ...groups.map((g) => g.y + (g.collapsed ? 48 : g.h) + 72)
      ),
    [nodes, groups]
  );

  const isEdgeLit = (edgeKey: string) => activeEdgeKeys.includes(edgeKey);

  // Scenes / Chapters + Categories + Production Status sidebar aggregations
  const sceneChapters = useMemo(() => {
    const baseOrder: string[] =
      activeGame === 'last-lantern' ? [...LAST_LANTERN_SCENES] : [...SPACE_HOOPS_SCENES];
    const extras = new Set<string>();
    nodes.forEach((n) => {
      if (n.scene && !baseOrder.includes(n.scene)) extras.add(n.scene);
    });
    rules.forEach((r) => {
      if (r.scene && !baseOrder.includes(r.scene)) extras.add(r.scene);
    });
    return [...baseOrder, ...Array.from(extras)].map((label) => ({
      label,
      count:
        nodes.filter((n) => n.scene === label).length +
        rules.filter((r) => r.scene === label).length,
    }));
  }, [activeGame, nodes, rules]);

  const sceneNodes = useMemo(
    () => (sceneFilter === 'all' ? nodes : nodes.filter((n) => n.scene === sceneFilter)),
    [nodes, sceneFilter]
  );

  const sceneRules = useMemo(
    () => (sceneFilter === 'all' ? rules : rules.filter((r) => r.scene === sceneFilter)),
    [rules, sceneFilter]
  );

  const categoryCounts = useMemo(() => {
    const storyBeats = sceneNodes.filter((n) => classifyNodeCategory(n) === 'story_beats').length;
    const branchingEvents = sceneNodes.filter(
      (n) => classifyNodeCategory(n) === 'branching_events'
    ).length;
    const endings = sceneNodes.filter((n) => classifyNodeCategory(n) === 'endings').length;
    const combatRules = sceneRules.length;
    return {
      all: sceneNodes.length + combatRules,
      story_beats: storyBeats,
      branching_events: branchingEvents,
      endings,
      combat_rules: combatRules,
    };
  }, [sceneNodes, sceneRules]);

  const prodStatusCounts = useMemo(() => {
    return {
      all: sceneNodes.length,
      idea: sceneNodes.filter((n) => (n.prodStatus ?? 'idea') === 'idea').length,
      building: sceneNodes.filter((n) => n.prodStatus === 'building').length,
      in_game: sceneNodes.filter((n) => n.prodStatus === 'in_game').length,
    };
  }, [sceneNodes]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingNodeIds = useMemo(() => {
    const set = new Set<string>();
    sceneNodes.forEach((n) => {
      if (
        catFilter !== 'all' &&
        catFilter !== 'combat_rules' &&
        classifyNodeCategory(n) !== catFilter
      ) {
        return;
      }
      if (prodStatusFilter !== 'all' && (n.prodStatus ?? 'idea') !== prodStatusFilter) {
        return;
      }
      if (
        normalizedQuery &&
        !`${n.title} ${n.subtitle} ${n.kind} ${n.scene} ${(n.entityRefs ?? [])
          .map((r) => r.label)
          .join(' ')}`
          .toLowerCase()
          .includes(normalizedQuery)
      ) {
        return;
      }
      set.add(n.id);
    });
    return set;
  }, [sceneNodes, catFilter, prodStatusFilter, normalizedQuery]);

  const filteredRules = useMemo(() => {
    return sceneRules.filter((r) => {
      if (
        normalizedQuery &&
        !`${r.when} ${r.then} ${r.scene} ${r.pieces.map((p) => p.label).join(' ')}`
          .toLowerCase()
          .includes(normalizedQuery)
      ) {
        return false;
      }
      return true;
    });
  }, [sceneRules, normalizedQuery]);

  const isStoryFilterActive =
    sceneFilter !== 'all' ||
    normalizedQuery.length > 0 ||
    prodStatusFilter !== 'all' ||
    (catFilter !== 'all' && catFilter !== 'combat_rules');

  const isAnyFilterActive =
    sceneFilter !== 'all' ||
    normalizedQuery.length > 0 ||
    catFilter !== 'all' ||
    prodStatusFilter !== 'all';

  const handleSelectCategory = (cat: SystemsCatFilter) => {
    setCatFilter(cat);
    if (cat === 'combat_rules') {
      setActiveView('mechanics');
    } else if (cat !== 'all') {
      setActiveView('story');
    }
  };

  // Precompute visible edge geometry (path + midpoint)
  const edgeGeometries = useMemo(() => {
    return edges
      .map((edge) => {
        if (collapsedNodeIds.has(edge.fromId) || collapsedNodeIds.has(edge.toId)) {
          return null;
        }
        const fromNode = nodes.find((n) => n.id === edge.fromId);
        const toNode = nodes.find((n) => n.id === edge.toId);
        if (!fromNode || !toNode) return null;
        const geom = buildEdgePathAndMidpoint(
          fromNode,
          toNode,
          edge.fromPort,
          edgeRouting,
          arrowSpec.trimEnd
        );
        return { edge, fromNode, toNode, ...geom };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [edges, nodes, collapsedNodeIds, edgeRouting, arrowSpec.trimEnd]);

  // Minimap click-to-pan handler
  const minimapW = 164;
  const minimapH = 98;
  const handleMinimapPan = (e: React.MouseEvent<HTMLDivElement>) => {
    const sc = scrollContainerRef.current;
    if (!sc) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const targetLeft = relX * boardWidth * zoom - sc.clientWidth / 2;
    const targetTop = relY * boardHeight * zoom - sc.clientHeight / 2;
    sc.scrollTo({
      left: Math.max(0, targetLeft),
      top: Math.max(0, targetTop),
      behavior: 'auto',
    });
    syncViewportMetrics();
  };

  const railBtnCls = (active: boolean) =>
    `w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12px] transition-colors cursor-pointer ${
      active
        ? darkMode
          ? 'bg-slate-800 text-white font-medium ring-1 ring-slate-700'
          : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
        : darkMode
          ? 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
          : 'text-[#4b5563] hover:bg-white/70 hover:text-[#111827]'
    }`;

  return (
    <div className={`h-full w-full flex overflow-hidden ${groundCls}`}>
      <input
        ref={stepMediaInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const targetId = mediaTargetNodeIdRef.current;
          if (targetId) {
            handleAddNodeMedia(targetId, e.target.files);
          }
          e.target.value = '';
        }}
      />
      <style>{`
        @keyframes sys-hit-shake {
          0%, 100% { transform: translate3d(0, 0, 0); }
          20% { transform: translate3d(calc(var(--shake-px, 4px) * -1), 1px, 0); }
          45% { transform: translate3d(var(--shake-px, 4px), -1px, 0); }
          70% { transform: translate3d(calc(var(--shake-px, 4px) * -0.5), 1px, 0); }
        }
        .sys-hit-shaking {
          animation: sys-hit-shake 0.32s cubic-bezier(0.23, 1, 0.32, 1);
        }
        @media (prefers-reduced-motion: reduce) {
          .sys-hit-shaking { animation: none; }
        }
      `}</style>

      {/* COLLAPSIBLE & RESIZABLE LEFT SIDEBAR */}
      {sidebarOpen && (
        <>
          <aside
            aria-label="Story and mechanics navigator"
            style={{ width: sidebarWidth }}
            className={`shrink-0 border-r flex flex-col p-3 select-none overflow-y-auto ${
              darkMode
                ? 'bg-slate-950 border-slate-800 text-slate-200'
                : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827]'
            }`}
          >
            <div className="space-y-3.5">
              {/* Header + Collapse Button */}
              <div className="flex items-center justify-between gap-2 px-1">
                <span
                  className={`text-[12px] font-semibold tracking-[-0.01em] ${
                    darkMode ? 'text-slate-200' : 'text-[#111827]'
                  }`}
                >
                  Story &amp; Rules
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
                <Search className={`w-3.5 h-3.5 shrink-0 ${mutedCls}`} />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search events & rules..."
                  aria-label="Search events and rules"
                  className={`w-full text-[12px] bg-transparent outline-none ${
                    darkMode ? 'placeholder:text-slate-400' : 'placeholder:text-[#6b7280]'
                  }`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className={`${mutedCls} hover:opacity-100 cursor-pointer`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Section 1: Production Status Filter Pills */}
              <div className="space-y-1.5">
                <div
                  className={`px-2 text-[11.5px] font-medium ${
                    darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                  }`}
                >
                  Step Status
                </div>
                <div className="flex flex-wrap gap-1 px-1">
                  {(
                    [
                      { id: 'all', label: 'All', count: prodStatusCounts.all },
                      { id: 'idea', label: 'Idea', count: prodStatusCounts.idea },
                      { id: 'building', label: 'Building', count: prodStatusCounts.building },
                      { id: 'in_game', label: 'In Game', count: prodStatusCounts.in_game },
                    ] as { id: ProdStatusFilter; label: string; count: number }[]
                  ).map((st) => {
                    const active = prodStatusFilter === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setProdStatusFilter(st.id);
                          if (st.id !== 'all') setActiveView('story');
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? darkMode
                              ? 'bg-white text-slate-900 border-white'
                              : 'bg-[#111827] text-white border-[#111827]'
                            : darkMode
                              ? 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                              : 'bg-white border-[#e5e7eb] text-[#374151] hover:border-[#9ca3af]'
                        }`}
                      >
                        {st.id !== 'all' && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${PROD_STATUS_META[st.id].dotCls}`}
                          />
                        )}
                        <span>{st.label}</span>
                        <span className="text-[10px] opacity-75 tabular-nums">{st.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={`h-px ${darkMode ? 'bg-slate-800' : 'bg-[#e5e7eb]'}`} />

              {/* Section 2: Scenes / Chapters */}
              <div className="space-y-1">
                <div
                  className={`px-2 text-[11.5px] font-medium ${
                    darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                  }`}
                >
                  Scenes / Chapters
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
                    <span className={`text-[11px] tabular-nums shrink-0 ${mutedCls}`}>
                      {nodes.length + rules.length}
                    </span>
                  </button>

                  {sceneChapters.map((ch) => (
                    <button
                      key={ch.label}
                      type="button"
                      onClick={() => setSceneFilter(ch.label)}
                      className={railBtnCls(sceneFilter === ch.label)}
                    >
                      <span className="truncate">{ch.label}</span>
                      <span className={`text-[11px] tabular-nums shrink-0 ${mutedCls}`}>
                        {ch.count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className={`h-px ${darkMode ? 'bg-slate-800' : 'bg-[#e5e7eb]'}`} />

              {/* Section 3: Categories */}
              <div className="space-y-1">
                <div
                  className={`px-2 text-[11.5px] font-medium ${
                    darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                  }`}
                >
                  Categories
                </div>
                <div className="space-y-0.5">
                  {(
                    [
                      { id: 'all', label: 'All', count: categoryCounts.all },
                      { id: 'story_beats', label: 'Story Beats', count: categoryCounts.story_beats },
                      {
                        id: 'branching_events',
                        label: 'Branching Events',
                        count: categoryCounts.branching_events,
                      },
                      {
                        id: 'endings',
                        label: 'Win / Loss Endings',
                        count: categoryCounts.endings,
                      },
                      {
                        id: 'combat_rules',
                        label: 'Combat / Hit-Juice Rules',
                        count: categoryCounts.combat_rules,
                      },
                    ] as { id: SystemsCatFilter; label: string; count: number }[]
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleSelectCategory(cat.id)}
                      className={railBtnCls(catFilter === cat.id)}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {cat.id === 'all' && <Layers className="w-3.5 h-3.5 shrink-0 opacity-70" />}
                        <span className="truncate">{cat.label}</span>
                      </span>
                      <span className={`text-[11px] tabular-nums shrink-0 ${mutedCls}`}>
                        {cat.count}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {isAnyFilterActive && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSceneFilter('all');
                    setCatFilter('all');
                    setProdStatusFilter('all');
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${
                    darkMode
                      ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                      : 'border-[#e5e7eb] bg-white text-[#374151] hover:bg-[#f3f4f6] hover:text-[#111827]'
                  }`}
                >
                  Clear filters
                </button>
              )}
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
            ariaLabel="Resize story and rules sidebar"
          />
        </>
      )}

      {/* RIGHT WORKSPACE COLUMN */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* TOP SLIM BAR */}
        <div
          className={`shrink-0 border-b px-4 py-2 flex items-center justify-between gap-3 ${panelCls}`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="Expand story & rules sidebar"
                aria-label="Expand story & rules sidebar"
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
            <div className={`flex items-center p-0.5 rounded-lg border ${wellCls}`}>
              <button
                type="button"
                onClick={() => {
                  setActiveView('story');
                  if (catFilter === 'combat_rules') setCatFilter('all');
                }}
                className={`px-3 py-1 rounded-md text-[12px] transition-colors cursor-pointer whitespace-nowrap ${
                  activeView === 'story'
                    ? darkMode
                      ? 'bg-slate-700 text-white font-medium'
                      : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                    : mutedCls
                }`}
              >
                Story &amp; Events
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveView('mechanics');
                  if (catFilter !== 'all' && catFilter !== 'combat_rules') setCatFilter('all');
                }}
                className={`px-3 py-1 rounded-md text-[12px] transition-colors cursor-pointer whitespace-nowrap ${
                  activeView === 'mechanics'
                    ? darkMode
                      ? 'bg-slate-700 text-white font-medium'
                      : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                    : mutedCls
                }`}
              >
                Mechanics &amp; Hit-Juice
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {connectingFrom && (
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium ${
                  darkMode
                    ? 'bg-sky-950/70 border-sky-500/60 text-sky-200'
                    : 'bg-sky-50 border-sky-300 text-sky-900'
                }`}
              >
                <span>Click any node to connect (Esc to cancel)</span>
                <button
                  type="button"
                  onClick={() => {
                    setConnectingFrom(null);
                    setHoveredTargetNodeId(null);
                  }}
                  className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                  aria-label="Cancel connection"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMonteCarloOpen((v) => !v)}
              aria-pressed={monteCarloOpen}
              title="Machinations.io-style 100-run Monte Carlo economy & resource balance simulator"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                monteCarloOpen
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : darkMode
                    ? 'bg-indigo-500/15 border-indigo-400/40 text-indigo-200 hover:bg-indigo-500/25'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
              }`}
            >
              <span>Monte Carlo Sim</span>
            </button>

            <button
              type="button"
              onClick={() => setDictateActive((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                dictateActive
                  ? darkMode
                    ? 'border-rose-500/70 bg-rose-950/70 text-rose-200'
                    : 'border-rose-300 bg-rose-50 text-rose-700'
                  : darkMode
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:text-white'
                    : 'border-[#e5e7eb] bg-[#f8f9fb] text-[#4b5563] hover:text-[#111827]'
              }`}
            >
              <Mic className="w-3 h-3 shrink-0" />
              <span>
                {dictateActive
                  ? 'Listening in chat…'
                  : 'Dictate in chat → nodes update live'}
              </span>
            </button>

            {activeView === 'story' && (
              <button
                type="button"
                onClick={() => {
                  selectSingleNode(null);
                  setVisualPickerOpen(false);
                  setLoopFeedbackOpen((v) => !v || selectedNodeId !== null);
                  setJustQueued(false);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  loopFeedbackOpen && !selectedNodeId
                    ? darkMode
                      ? 'border-sky-500/70 bg-sky-950/70 text-sky-200'
                      : 'border-sky-300 bg-sky-50 text-sky-900'
                    : darkMode
                      ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                      : 'border-[#e5e7eb] bg-[#f8f9fb] text-[#374151] hover:bg-[#f3f4f6] hover:text-[#111827]'
                }`}
              >
                <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />
                <span>Loop Feedback</span>
              </button>
            )}

            {activeView === 'story' && (
              <button
                type="button"
                onClick={() => handleAddGroup()}
                title="Wrap selected cards in a group frame (Ctrl+G)"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f8f9fb]'
                }`}
              >
                <FolderPlus className="w-3.5 h-3.5 shrink-0" />
                <span>+ Group</span>
              </button>
            )}

            {activeView === 'story' && (
              <button
                type="button"
                onClick={() => {
                  downloadJsonFile(`${activeGame}-story-loop.json`, {
                    gameId: activeGame,
                    boards: graphHistory.state.boards,
                  });
                  showToast('Exported story loop JSON');
                }}
                title="Export this Story & Rules loop as JSON"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-[#d1d5db] bg-white text-[#374151] hover:bg-[#f8f9fb]'
                }`}
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Export</span>
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setLoopFeedbackOpen(false);
                  if (activeView === 'story') {
                    setTemplateMenuOpen((v) => !v);
                  } else {
                    handleAddItem();
                  }
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
                    : 'border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f8f9fb]'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
                {activeView === 'story' && <ChevronDown className="w-3 h-3 opacity-70" />}
              </button>
              {activeView === 'story' && templateMenuOpen && (
                <div
                  className={`absolute right-0 top-full mt-1.5 w-48 rounded-xl border p-1 z-40 shadow-xl ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-100'
                      : 'bg-white border-[#e5e7eb] text-[#111827]'
                  }`}
                >
                  {(
                    [
                      { label: 'Core Step', title: 'New Loop Step' },
                      { label: 'Combat Encounter', title: 'Combat Wave / Encounter' },
                      { label: 'Shop / Upgrade', title: 'Shop & Upgrades' },
                      { label: 'Choice / Branch', title: 'Player Choice / Fork' },
                      { label: 'Boss / Goal', title: 'Boss Fight / Win Goal' },
                      { label: 'Reward / Loot', title: 'Reward & Relic Drop' },
                    ] as const
                  ).map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => {
                        setTemplateMenuOpen(false);
                        addStoryNode({ title: tpl.title, startEditing: true });
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition-colors ${
                        darkMode ? 'hover:bg-slate-800' : 'hover:bg-[#f3f4f6]'
                      }`}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Nested Sub-board Breadcrumb Bar */}
        {activeView === 'story' && resolvedBoardPath.length > 1 && (
          <div
            className={`shrink-0 border-b px-4 py-1.5 flex items-center justify-between gap-3 text-[12px] ${
              darkMode
                ? 'bg-indigo-950/35 border-indigo-500/30 text-indigo-100'
                : 'bg-indigo-50/75 border-indigo-200 text-indigo-950'
            }`}
          >
            <nav aria-label="Sub-board breadcrumbs" className="flex items-center gap-1 min-w-0 overflow-x-auto">
              {resolvedBoardPath.map((bId, idx) => {
                const b = graphHistory.state.boards[bId];
                const isLast = idx === resolvedBoardPath.length - 1;
                return (
                  <React.Fragment key={bId}>
                    {idx > 0 && <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />}
                    <button
                      type="button"
                      disabled={isLast}
                      onClick={() => {
                        setActiveBoardPath(resolvedBoardPath.slice(0, idx + 1));
                        selectSingleNode(null);
                        setExpandedNodeId(null);
                      }}
                      className={`px-1.5 py-0.5 rounded truncate max-w-[200px] transition-colors ${
                        isLast
                          ? 'font-semibold cursor-default'
                          : 'hover:bg-black/10 cursor-pointer underline-offset-2 hover:underline'
                      }`}
                    >
                      {b?.title || 'Flow'}
                    </button>
                  </React.Fragment>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={() => {
                setActiveBoardPath(resolvedBoardPath.slice(0, -1));
                selectSingleNode(null);
                setExpandedNodeId(null);
              }}
              className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-[11.5px] font-medium transition-colors cursor-pointer ${
                darkMode
                  ? 'border-indigo-400/50 bg-indigo-900/60 text-indigo-100 hover:bg-indigo-900'
                  : 'border-indigo-300 bg-white text-indigo-950 hover:bg-indigo-100/70'
              }`}
            >
              <ArrowLeft className="w-3 h-3" />
              <span>Up one level</span>
            </button>
          </div>
        )}

        {monteCarloOpen && (
          <div className="px-4 py-2.5 border-b border-black/10 dark:border-white/10 shrink-0">
            <EconomyMonteCarloPanel
              activeGame={activeGame}
              darkMode={darkMode}
              onQueueBalanceNote={(note) =>
                onAddToReviewQueue({
                  targetId: `mc-balance-${activeGame}`,
                  targetName: `${activeGame === 'space-hoops' ? 'Space Hoops' : 'The Last Lantern'} Economy Balance`,
                  tab: 'systems',
                  note,
                  attachments: [],
                  action: 'request-change',
                })
              }
            />
          </div>
        )}

        {/* Compact Visual Loop Controls Strip (Story view only) */}
        {activeView === 'story' && (
          <div
            className={`shrink-0 border-b px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] ${
              darkMode
                ? 'bg-slate-900/70 border-slate-800 text-slate-300'
                : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#4b5563]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className={mutedCls}>Lines</span>
                <div className={`flex items-center p-0.5 rounded-md border ${wellCls}`}>
                  {(
                    [
                      { id: 'orthogonal', label: 'Clean' },
                      { id: 'straight', label: 'Straight' },
                      { id: 'curved', label: 'Curved' },
                    ] as { id: EdgeRoutingStyle; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEdgeRouting(opt.id)}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        edgeRouting === opt.id
                          ? darkMode
                            ? 'bg-slate-700 text-white'
                            : 'bg-white text-[#111827] shadow-2xs ring-1 ring-[#e5e7eb]'
                          : mutedCls
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <span className={mutedCls}>Arrows</span>
                <div className={`flex items-center p-0.5 rounded-md border ${wellCls}`}>
                  {(
                    [
                      { id: 'normal', label: 'Normal' },
                      { id: 'bold', label: 'Bold' },
                      { id: 'huge', label: 'Huge' },
                    ] as { id: ArrowWeight; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setArrowWeight(opt.id)}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        arrowWeight === opt.id
                          ? darkMode
                            ? 'bg-slate-700 text-white'
                            : 'bg-white text-[#111827] shadow-2xs ring-1 ring-[#e5e7eb]'
                          : mutedCls
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {selectedNodeIds.length > 1 && (
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium ${
                    darkMode
                      ? 'bg-sky-950/70 border-sky-500/50 text-sky-200'
                      : 'bg-sky-50 border-sky-300 text-sky-900'
                  }`}
                >
                  <span>{selectedNodeIds.length} selected</span>
                  <button
                    type="button"
                    onClick={() => handleAddGroup()}
                    className="underline cursor-pointer"
                  >
                    Group
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicateNodes(selectedNodeIds)}
                    className="underline cursor-pointer"
                  >
                    Duplicate
                  </button>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => graphHistory.undo()}
                disabled={!graphHistory.canUndo}
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                  darkMode
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                <Undo2 className="w-3 h-3 shrink-0" />
                <span>Undo</span>
              </button>

              <button
                type="button"
                onClick={() => graphHistory.redo()}
                disabled={!graphHistory.canRedo}
                title="Redo (Ctrl+Shift+Z)"
                aria-label="Redo"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                  darkMode
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                <Redo2 className="w-3 h-3 shrink-0" />
                <span>Redo</span>
              </button>

              <button
                type="button"
                onClick={handleArrangeFlowLR}
                disabled={nodes.length === 0}
                title="Auto-arrange cards Left to Right"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                  darkMode
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                <LayoutGrid className="w-3 h-3 shrink-0" />
                <span>Arrange Flow (L→R)</span>
              </button>

              <button
                type="button"
                onClick={handleArrangeLoop}
                disabled={nodes.length === 0}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                  darkMode
                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                <RefreshCw className="w-3 h-3 shrink-0" />
                <span>Loop</span>
              </button>

              <button
                type="button"
                onClick={handleClearBoard}
                disabled={nodes.length === 0 && edges.length === 0 && groups.length === 0}
                title="Clear board without touching game files (Ctrl+Z to undo)"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap ${
                  darkMode
                    ? 'border-slate-700 bg-slate-800 text-rose-300 hover:bg-rose-950/50 hover:border-rose-500/50'
                    : 'border-[#e5e7eb] bg-white text-rose-700 hover:bg-rose-50 hover:border-rose-200'
                }`}
              >
                <Trash2 className="w-3 h-3 shrink-0" />
                <span>Clear</span>
              </button>
            </div>
          </div>
        )}

        {/* Toast Pill */}
        {statusToast && (
          <div
            role="status"
            aria-live="polite"
            className={`mx-4 mt-2.5 px-3 py-1.5 rounded-lg border text-[11.5px] font-medium flex items-center justify-between gap-2 shrink-0 ${
              darkMode
                ? 'bg-emerald-950/70 border-emerald-600/60 text-emerald-100'
                : 'bg-emerald-50 border-emerald-200 text-emerald-950'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>{statusToast}</span>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {graphHistory.canUndo && (
                <button
                  type="button"
                  onClick={() => graphHistory.undo()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-[11px] font-semibold cursor-pointer"
                >
                  <Undo2 className="w-3 h-3" />
                  <span>Undo</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setStatusToast(null)}
                aria-label="Dismiss status message"
                className="opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* MAIN WORKSPACE + RESIZABLE RIGHT SELECTION COLUMN */}
        <div className="flex-1 min-h-0 flex p-4 overflow-hidden">
          {activeView === 'story' ? (
            <div
              className={`relative flex-1 min-w-0 min-h-0 flex ${showRightColumn ? 'mr-2' : ''}`}
            >
              {/* FULL-WIDTH CLEAN DOT-GRID GRAPH */}
              <div
                ref={scrollContainerRef}
                onScroll={syncViewportMetrics}
                onMouseDown={(e) => {
                  // Middle-click or Space+Left-click pans canvas
                  if (e.button === 1 || (e.button === 0 && spacePressedRef.current)) {
                    e.preventDefault();
                    const sc = scrollContainerRef.current;
                    if (!sc) return;
                    panStateRef.current = {
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origScrollLeft: sc.scrollLeft,
                      origScrollTop: sc.scrollTop,
                    };
                    setIsPanning(true);
                    return;
                  }
                  // Left-click on empty canvas starts marquee selection
                  if (e.button === 0 && boardRef.current) {
                    const targetEl = e.target as HTMLElement;
                    if (
                      targetEl.closest('[data-story-node]') ||
                      targetEl.closest('[data-story-group]') ||
                      targetEl.closest('[data-edge-chip]') ||
                      targetEl.closest('button') ||
                      targetEl.closest('input')
                    ) {
                      return;
                    }
                    const rect = boardRef.current.getBoundingClientRect();
                    const sx = (e.clientX - rect.left) / zoom;
                    const sy = (e.clientY - rect.top) / zoom;
                    marqueeRef.current = { startX: sx, startY: sy };
                    setMarqueeRect({ x: sx, y: sy, w: 0, h: 0 });
                    setLinkPickerNodeId(null);
                    setTonePickerGroupId(null);
                    if (!e.shiftKey) {
                      selectSingleNode(null);
                    }
                  }
                }}
                onContextMenu={(e) => {
                  const targetEl = e.target as HTMLElement;
                  if (
                    targetEl.closest('[data-story-node]') ||
                    targetEl.closest('[data-story-group]') ||
                    targetEl.closest('[data-edge-chip]')
                  ) {
                    return;
                  }
                  const rect = boardRef.current?.getBoundingClientRect();
                  const canvasX = rect ? (e.clientX - rect.left) / zoom : 240;
                  const canvasY = rect ? (e.clientY - rect.top) / zoom : 180;
                  contextMenu.openMenu(e, { kind: 'canvas', canvasX, canvasY });
                }}
                className={`flex-1 min-w-0 min-h-0 overflow-auto rounded-xl border canvas-dot-grid flex p-4 ${
                  isPanning
                    ? 'cursor-grabbing'
                    : spacePressed
                      ? 'cursor-grab'
                      : 'cursor-default'
                } ${
                  darkMode ? 'border-slate-800 bg-slate-950/60' : 'border-[#e5e7eb] bg-[#fafbfc]'
                }`}
              >
                {nodes.length === 0 && groups.length === 0 ? (
                  <div className="m-auto flex flex-col items-center gap-3 text-center px-6 py-8">
                    <p
                      className={`text-[13px] font-medium ${
                        darkMode ? 'text-slate-200' : 'text-[#111827]'
                      }`}
                    >
                      Empty loop board — your game files are untouched.
                    </p>
                    <p className={`text-[12px] max-w-sm ${mutedCls}`}>
                      Dictate your loop in chat, paste a screenshot (Ctrl+V), add cards below, or
                      undo to restore the previous layout.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAddItem}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer ${
                          darkMode
                            ? 'bg-white text-slate-900 hover:bg-slate-200'
                            : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add first card</span>
                      </button>
                      {graphHistory.canUndo && (
                        <button
                          type="button"
                          onClick={() => graphHistory.undo()}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer ${
                            darkMode
                              ? 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
                              : 'border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f3f4f6]'
                          }`}
                        >
                          <Undo2 className="w-3.5 h-3.5" />
                          <span>Undo clear</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    className="relative shrink-0 m-auto"
                    style={{
                      width: `${Math.round(boardWidth * zoom)}px`,
                      height: `${Math.round(boardHeight * zoom)}px`,
                    }}
                  >
                    <div
                      ref={boardRef}
                      className="relative shrink-0"
                      style={{
                        width: `${boardWidth}px`,
                        height: `${boardHeight}px`,
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                      }}
                    >
                      {/* Movable / Collapsible StoryGroupZone Frames */}
                      {groups.map((group) => {
                        const toneDef =
                          GROUP_TONES.find((t) => t.id === (group.tone ?? 'neutral')) ??
                          GROUP_TONES[0];
                        const enclosedNodes = nodes.filter((n) => isNodeInsideGroup(n, group));
                        const isEditingGrp = editingGroupId === group.id;
                        const isDraggingGrp = draggingGroupId === group.id;

                        return (
                          <div
                            key={group.id}
                            data-story-group={group.id}
                            onContextMenu={(e) =>
                              contextMenu.openMenu(e, { kind: 'group', groupId: group.id })
                            }
                            style={{
                              left: `${group.x}px`,
                              top: `${group.y}px`,
                              width: `${group.w}px`,
                              height: group.collapsed ? '44px' : `${group.h}px`,
                            }}
                            className={`absolute rounded-2xl border-2 border-dashed select-none transition-colors ${
                              isDraggingGrp ? 'z-[15] shadow-lg' : 'z-[5]'
                            } ${darkMode ? toneDef.darkFrameCls : toneDef.lightFrameCls}`}
                          >
                            {/* Draggable Group Header */}
                            <div
                              onMouseDown={(e) => {
                                if (e.button !== 0 || spacePressedRef.current) return;
                                const el = e.target as HTMLElement;
                                if (el.closest('button') || el.closest('input')) return;
                                e.stopPropagation();
                                const enclosedOrigPositions: Record<
                                  string,
                                  { x: number; y: number }
                                > = {};
                                enclosedNodes.forEach((n) => {
                                  enclosedOrigPositions[n.id] = { x: n.x, y: n.y };
                                });
                                groupDragRef.current = {
                                  mode: 'move',
                                  groupId: group.id,
                                  origGroup: { x: group.x, y: group.y, w: group.w, h: group.h },
                                  enclosedOrigPositions,
                                  preDragGraph: graphStateRef.current,
                                  startClientX: e.clientX,
                                  startClientY: e.clientY,
                                  moved: false,
                                };
                              }}
                              className={`h-[40px] px-2.5 rounded-t-[14px] ${
                                group.collapsed ? 'rounded-b-[14px]' : 'border-b'
                              } flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing ${
                                darkMode ? toneDef.darkHeaderCls : toneDef.lightHeaderCls
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => handleToggleGroupCollapse(group.id)}
                                  title={group.collapsed ? 'Expand group' : 'Collapse group'}
                                  aria-label={group.collapsed ? 'Expand group' : 'Collapse group'}
                                  className="p-0.5 rounded hover:bg-black/10 cursor-pointer shrink-0"
                                >
                                  {group.collapsed ? (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                </button>

                                {isEditingGrp ? (
                                  <input
                                    autoFocus
                                    value={groupTitleDraft}
                                    onChange={(e) => setGroupTitleDraft(e.target.value)}
                                    onBlur={() => commitGroupTitle(group.id)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.currentTarget.blur();
                                      } else if (e.key === 'Escape') {
                                        groupEditCancelledRef.current = true;
                                        setEditingGroupId(null);
                                      }
                                    }}
                                    className={`flex-1 min-w-0 px-1.5 py-0.5 rounded border text-[12px] font-semibold outline-none ${
                                      darkMode
                                        ? 'bg-slate-900 border-sky-400 text-white'
                                        : 'bg-white border-[#111827] text-[#111827]'
                                    }`}
                                  />
                                ) : (
                                  <span
                                    onDoubleClick={(e) => {
                                      e.stopPropagation();
                                      groupEditCancelledRef.current = false;
                                      setEditingGroupId(group.id);
                                      setGroupTitleDraft(group.title);
                                    }}
                                    title="Double-click to rename group"
                                    className="text-[12px] font-semibold truncate cursor-text"
                                  >
                                    {group.title}
                                  </span>
                                )}

                                <span className="text-[10.5px] opacity-75 tabular-nums shrink-0">
                                  ({enclosedNodes.length}
                                  {group.collapsed ? ' collapsed' : ''})
                                </span>
                              </div>

                              <div className="relative flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setTonePickerGroupId((cur) =>
                                      cur === group.id ? null : group.id
                                    );
                                  }}
                                  title="Change group color"
                                  aria-label="Change group color"
                                  className="p-1 rounded hover:bg-black/10 cursor-pointer flex items-center"
                                >
                                  <span
                                    className={`w-2.5 h-2.5 rounded-full ring-1 ring-black/20 ${toneDef.swatchCls}`}
                                  />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUngroup(group.id)}
                                  title="Ungroup (keeps cards)"
                                  aria-label="Ungroup"
                                  className="p-1 rounded hover:bg-black/10 opacity-70 hover:opacity-100 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>

                                {tonePickerGroupId === group.id && (
                                  <div
                                    onMouseDown={(e) => e.stopPropagation()}
                                    className={`absolute right-0 top-[calc(100%+4px)] z-40 flex items-center gap-1.5 p-1.5 rounded-lg border shadow-lg ${
                                      darkMode
                                        ? 'bg-slate-900 border-slate-700'
                                        : 'bg-white border-slate-200'
                                    }`}
                                  >
                                    {GROUP_TONES.map((t) => (
                                      <button
                                        key={t.id}
                                        type="button"
                                        title={t.label}
                                        aria-label={`Set group tone ${t.label}`}
                                        onClick={() => handleSetGroupTone(group.id, t.id)}
                                        className={`w-4 h-4 rounded-full cursor-pointer transition-transform hover:scale-110 ${t.swatchCls} ${
                                          (group.tone ?? 'neutral') === t.id
                                            ? 'ring-2 ring-offset-1 ring-sky-400'
                                            : ''
                                        }`}
                                      />
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Group Resize Corner Handle */}
                            {!group.collapsed && (
                              <div
                                onMouseDown={(e) => {
                                  if (e.button !== 0 || spacePressedRef.current) return;
                                  e.stopPropagation();
                                  groupDragRef.current = {
                                    mode: 'resize',
                                    groupId: group.id,
                                    origGroup: { x: group.x, y: group.y, w: group.w, h: group.h },
                                    enclosedOrigPositions: {},
                                    preDragGraph: graphStateRef.current,
                                    startClientX: e.clientX,
                                    startClientY: e.clientY,
                                    moved: false,
                                  };
                                }}
                                title="Drag to resize group frame"
                                className="absolute bottom-1 right-1 w-4 h-4 cursor-nwse-resize opacity-45 hover:opacity-100 flex items-end justify-end p-0.5"
                              >
                                <span className="w-2 h-2 border-r-2 border-b-2 border-current rounded-[1px]" />
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* Live Dynamic Bold SVG Arrows + Hit Paths + Connection Preview Wire */}
                      <svg
                        viewBox={`0 0 ${boardWidth} ${boardHeight}`}
                        className="absolute inset-0 w-full h-full pointer-events-none z-[8]"
                        aria-hidden="true"
                      >
                        <defs>
                          {(
                            [
                              { id: 'default', color: darkMode ? '#94a3b8' : '#4b5563' },
                              { id: 'lit', color: darkMode ? '#f8fafc' : '#111827' },
                              { id: 'amber', color: '#f59e0b' },
                              { id: 'emerald', color: '#10b981' },
                              { id: 'rose', color: '#f43f5e' },
                            ] as { id: string; color: string }[]
                          ).map((m) => (
                            <marker
                              key={`${m.id}-${arrowWeight}`}
                              id={`sys-arrow-${m.id}-${arrowWeight}`}
                              markerUnits="userSpaceOnUse"
                              markerWidth={arrowSpec.markerSize}
                              markerHeight={arrowSpec.markerSize}
                              refX={arrowSpec.refX}
                              refY={arrowSpec.markerSize / 2}
                              orient="auto"
                            >
                              <path d={arrowSpec.path} fill={m.color} />
                            </marker>
                          ))}
                        </defs>

                        {edgeGeometries.map(({ edge, fromNode, toNode, d }) => {
                          const lit = isEdgeLit(edge.key);
                          const markerTone =
                            edge.tone === 'amber'
                              ? 'amber'
                              : edge.tone === 'emerald'
                                ? 'emerald'
                                : edge.tone === 'rose'
                                  ? 'rose'
                                  : lit
                                    ? 'lit'
                                    : 'default';
                          const strokeColor =
                            markerTone === 'amber'
                              ? '#f59e0b'
                              : markerTone === 'emerald'
                                ? '#10b981'
                                : markerTone === 'rose'
                                  ? '#f43f5e'
                                  : markerTone === 'lit'
                                    ? darkMode
                                      ? '#f8fafc'
                                      : '#111827'
                                    : darkMode
                                      ? '#94a3b8'
                                      : '#4b5563';

                          const edgeMatchesFilter =
                            !isStoryFilterActive ||
                            (matchingNodeIds.has(fromNode.id) && matchingNodeIds.has(toNode.id));

                          return (
                            <g key={edge.id}>
                              <path
                                d={d}
                                fill="none"
                                stroke={strokeColor}
                                strokeOpacity={edgeMatchesFilter ? 1 : 0.18}
                                strokeWidth={lit ? arrowSpec.litStrokeWidth : arrowSpec.strokeWidth}
                                strokeLinecap="butt"
                                strokeLinejoin="round"
                                strokeDasharray={
                                  edge.dashed && !lit
                                    ? `${Math.max(8, arrowSpec.strokeWidth * 2.2)} ${Math.max(6, arrowSpec.strokeWidth * 1.4)}`
                                    : undefined
                                }
                                markerEnd={`url(#sys-arrow-${markerTone}-${arrowWeight})`}
                              />
                              {/* Interactive invisible hit stroke for right-click & double-click */}
                              <path
                                d={d}
                                fill="none"
                                stroke="transparent"
                                strokeWidth={18}
                                className="pointer-events-auto cursor-pointer"
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  startEditingEdge(edge);
                                }}
                                onContextMenu={(e) =>
                                  contextMenu.openMenu(e, { kind: 'edge', edgeId: edge.id })
                                }
                              />
                            </g>
                          );
                        })}

                        {/* Live Drag-to-Connect Wire */}
                        {connectingFrom &&
                          (() => {
                            const srcNode = nodes.find((n) => n.id === connectingFrom.nodeId);
                            if (!srcNode) return null;
                            const start = getPortPoint(srcNode, connectingFrom.port);
                            const end = { x: connectingFrom.cursorX, y: connectingFrom.cursorY };
                            const midX = (start.x + end.x) / 2;
                            return (
                              <path
                                d={`M ${start.x} ${start.y} C ${midX} ${start.y}, ${midX} ${end.y}, ${end.x} ${end.y}`}
                                fill="none"
                                stroke="#38bdf8"
                                strokeWidth="3.5"
                                strokeDasharray="8 5"
                              />
                            );
                          })()}
                      </svg>

                      {/* Inline Editable Arrow Label Chips */}
                      <div className="absolute inset-0 pointer-events-none z-[18]">
                        {edgeGeometries.map(({ edge, fromNode, toNode, midX, midY }) => {
                          const isEditingThisEdge = editingEdgeId === edge.id;
                          const edgeMatchesFilter =
                            !isStoryFilterActive ||
                            (matchingNodeIds.has(fromNode.id) && matchingNodeIds.has(toNode.id));
                          const isConnectedToSelected =
                            selectedNodeId === edge.fromId || selectedNodeId === edge.toId;

                          if (!isEditingThisEdge && !edge.label && !isConnectedToSelected) {
                            return null;
                          }

                          return (
                            <div
                              key={`lbl-${edge.id}`}
                              data-edge-chip={edge.id}
                              style={{ left: `${midX}px`, top: `${midY}px` }}
                              className={`absolute -translate-x-1/2 -translate-y-1/2 pointer-events-auto ${
                                edgeMatchesFilter ? 'opacity-100' : 'opacity-25'
                              }`}
                              onContextMenu={(e) =>
                                contextMenu.openMenu(e, { kind: 'edge', edgeId: edge.id })
                              }
                            >
                              {isEditingThisEdge ? (
                                <input
                                  autoFocus
                                  value={edgeLabelDraft}
                                  placeholder="Arrow label..."
                                  onClick={(e) => e.stopPropagation()}
                                  onMouseDown={(e) => e.stopPropagation()}
                                  onChange={(e) => setEdgeLabelDraft(e.target.value)}
                                  onBlur={() => commitEdgeLabel(edge.id)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      e.currentTarget.blur();
                                    } else if (e.key === 'Escape') {
                                      e.preventDefault();
                                      edgeEditCancelledRef.current = true;
                                      setEditingEdgeId(null);
                                    }
                                  }}
                                  className={`w-[152px] px-2 py-0.5 rounded-full border text-[11px] font-medium text-center shadow-md outline-none ${
                                    darkMode
                                      ? 'bg-slate-900 border-sky-400 text-white placeholder:text-slate-400'
                                      : 'bg-white border-[#111827] text-[#111827] placeholder:text-[#6b7280]'
                                  }`}
                                />
                              ) : (
                                <div
                                  onDoubleClick={(e) => {
                                    e.stopPropagation();
                                    startEditingEdge(edge);
                                  }}
                                  title="Double-click to edit arrow label (right-click for options)"
                                  className={`group/edge inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-medium shadow-2xs transition-colors cursor-pointer max-w-[168px] ${
                                    darkMode
                                      ? 'bg-slate-900/95 border-slate-700 text-slate-200 hover:border-sky-400'
                                      : 'bg-white/95 border-[#d1d5db] text-[#374151] hover:border-[#111827]'
                                  }`}
                                >
                                  <span className="truncate">
                                    {edge.label || 'Add label'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      startEditingEdge(edge);
                                    }}
                                    aria-label="Edit arrow label"
                                    className="opacity-55 group-hover/edge:opacity-100 cursor-pointer shrink-0"
                                  >
                                    <Pencil className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Marquee Multi-Select Rectangle */}
                      {marqueeRect && (marqueeRect.w > 4 || marqueeRect.h > 4) && (
                        <div
                          style={{
                            left: `${marqueeRect.x}px`,
                            top: `${marqueeRect.y}px`,
                            width: `${marqueeRect.w}px`,
                            height: `${marqueeRect.h}px`,
                          }}
                          className="absolute z-[35] pointer-events-none rounded-md border border-sky-500 bg-sky-400/15"
                        />
                      )}

                      {/* Draggable, Connectable, Inline-Editable Visual Story Nodes */}
                      {visibleNodes.map((node) => {
                        const selected =
                          node.id === selectedNodeId || selectedNodeIds.includes(node.id);
                        const isCurrentPlay = node.id === playNodeId;
                        const isVisited = visitedNodeIds.includes(node.id);
                        const isDragging = draggingNodeId === node.id;
                        const isEditing = editingNodeId === node.id;
                        const isBookmarked = bookmarkedNodeIds.includes(node.id);
                        const isNodeMatch = !isStoryFilterActive || matchingNodeIds.has(node.id);
                        const isConnectTarget =
                          Boolean(connectingFrom) &&
                          connectingFrom?.nodeId !== node.id &&
                          hoveredTargetNodeId === node.id;
                        const flowWarning = nodeFlowWarnings[node.id];
                        const statusKey: StoryNodeProdStatus = node.prodStatus ?? 'idea';
                        const statusMeta = PROD_STATUS_META[statusKey];
                        const childBoard = node.childBoardId
                          ? graphHistory.state.boards[node.childBoardId]
                          : undefined;
                        const entityRefs = node.entityRefs ?? [];

                        return (
                          <div
                            key={node.id}
                            data-story-node={node.id}
                            role="button"
                            tabIndex={0}
                            onContextMenu={(e) => {
                              if (!selectedNodeIds.includes(node.id)) {
                                selectSingleNode(node.id);
                              }
                              contextMenu.openMenu(e, { kind: 'node', nodeId: node.id });
                            }}
                            onMouseDown={(e) => {
                              if (e.button !== 0 || spacePressedRef.current) return;
                              const targetEl = e.target as HTMLElement;
                              if (
                                targetEl.closest('input') ||
                                targetEl.closest('button[data-port]') ||
                                targetEl.closest('button[data-node-action]') ||
                                targetEl.closest('[data-link-popover]')
                              ) {
                                return;
                              }
                              e.stopPropagation();
                              if (node.locked) {
                                showToast(`"${node.title || 'Card'}" is locked (Keep as-is)`);
                                return;
                              }
                              const groupIds = selectedNodeIds.includes(node.id)
                                ? selectedNodeIds
                                : [node.id];
                              const movingIds = groupIds.filter((id) => {
                                const found = nodes.find((n) => n.id === id);
                                return found && !found.locked;
                              });
                              const origPositions: Record<string, { x: number; y: number }> = {};
                              movingIds.forEach((id) => {
                                const found = nodes.find((n) => n.id === id);
                                if (found) origPositions[id] = { x: found.x, y: found.y };
                              });
                              dragStateRef.current = {
                                primaryNodeId: node.id,
                                movingNodeIds: movingIds,
                                origPositions,
                                preDragGraph: graphStateRef.current,
                                startClientX: e.clientX,
                                startClientY: e.clientY,
                                moved: false,
                              };
                            }}
                            onMouseEnter={() => {
                              if (connectingFrom && connectingFrom.nodeId !== node.id) {
                                setHoveredTargetNodeId(node.id);
                              }
                            }}
                            onMouseLeave={() => {
                              if (hoveredTargetNodeId === node.id) {
                                setHoveredTargetNodeId(null);
                              }
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (connectingFrom && connectingFrom.nodeId !== node.id) {
                                createConnection(
                                  connectingFrom.nodeId,
                                  node.id,
                                  connectingFrom.port
                                );
                                setConnectingFrom(null);
                                setHoveredTargetNodeId(null);
                                return;
                              }
                              if (e.shiftKey) {
                                setSelectedNodeIds((prev) =>
                                  prev.includes(node.id)
                                    ? prev.filter((id) => id !== node.id)
                                    : [...prev, node.id]
                                );
                                setSelectedNodeId(node.id);
                                return;
                              }
                              if (selectedNodeId !== node.id) {
                                setVisualPickerOpen(false);
                                setNewDetailDraft('');
                              }
                              setLoopFeedbackOpen(false);
                              selectSingleNode(node.id);
                              setJumpFeedback(false);
                              setJustQueued(false);
                            }}
                            onKeyDown={(e) => {
                              if (isEditing) return;
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                selectSingleNode(node.id);
                              }
                            }}
                            style={{
                              left: `${node.x}px`,
                              top: `${node.y}px`,
                              width: `${NODE_W}px`,
                              height: `${NODE_H}px`,
                            }}
                            className={`group absolute rounded-xl border text-left flex flex-col select-none transition-colors shadow-xs ${
                              isDragging
                                ? 'z-30 cursor-grabbing shadow-xl'
                                : expandedNodeId === node.id || linkPickerNodeId === node.id
                                  ? 'z-30 cursor-default'
                                  : node.locked
                                    ? 'z-10 cursor-pointer'
                                    : 'z-10 cursor-grab'
                            } ${!isNodeMatch ? 'opacity-25 saturate-50' : 'opacity-100'} ${
                              isConnectTarget
                                ? darkMode
                                  ? 'bg-slate-900 border-sky-400 ring-2 ring-sky-400/50'
                                  : 'bg-white border-sky-500 ring-2 ring-sky-500/40'
                                : isCurrentPlay
                                  ? darkMode
                                    ? 'bg-slate-900 border-emerald-400 ring-2 ring-emerald-400/35 shadow-sm'
                                    : 'bg-white border-emerald-600 ring-2 ring-emerald-500/25 shadow-sm'
                                  : isVisited
                                    ? darkMode
                                      ? 'bg-slate-900 border-emerald-500/60'
                                      : 'bg-white border-emerald-500/70'
                                    : selected
                                      ? darkMode
                                        ? 'bg-slate-900 border-white ring-2 ring-white/25'
                                        : 'bg-white border-[#111827] ring-2 ring-[#111827]/15'
                                      : isStoryFilterActive && isNodeMatch
                                        ? darkMode
                                          ? 'bg-slate-900 border-amber-400/75 ring-1 ring-amber-400/40'
                                          : 'bg-white border-amber-500/80 ring-1 ring-amber-400/40'
                                        : darkMode
                                          ? 'bg-slate-900 border-slate-700 hover:border-slate-500'
                                          : 'bg-white border-[#e5e7eb] hover:border-[#9ca3af]'
                            }`}
                          >
                            {/* Card Visual Thumbnail */}
                            <div
                              onDoubleClick={(e) => {
                                if (childBoard) {
                                  e.stopPropagation();
                                  handleOpenOrCreateSubBoard(node.id);
                                }
                              }}
                              title={childBoard ? 'Double-click thumbnail to open sub-board' : undefined}
                              className={`relative h-[96px] w-full shrink-0 overflow-hidden rounded-t-[11px] flex items-center justify-center ${
                                node.iconKey
                                  ? (() => {
                                      const iconDef = LOOP_ICONS.find(
                                        (i) => i.key === node.iconKey
                                      );
                                      return iconDef
                                        ? darkMode
                                          ? iconDef.darkCls
                                          : iconDef.lightCls
                                        : darkMode
                                          ? 'bg-slate-800 text-slate-100'
                                          : 'bg-slate-100 text-slate-800';
                                    })()
                                  : 'bg-slate-800'
                              }`}
                            >
                              {node.iconKey ? (
                                (() => {
                                  const iconDef = LOOP_ICONS.find((i) => i.key === node.iconKey);
                                  const IconComp = iconDef?.Icon ?? RefreshCw;
                                  return <IconComp className="w-10 h-10 pointer-events-none" />;
                                })()
                              ) : (
                                <img
                                  src={node.image}
                                  alt={node.title || 'Story event'}
                                  draggable={false}
                                  className="w-full h-full object-cover pointer-events-none"
                                />
                              )}

                              {/* Top-left Kind + Orphan Warning */}
                              <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                                <span
                                  className={`px-1.5 py-0.5 rounded-md border text-[10px] font-semibold ${tonePillCls(
                                    node.tone
                                  )}`}
                                >
                                  {node.kind}
                                </span>
                                {flowWarning && (
                                  <span
                                    title={flowWarning}
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border border-amber-400/80 bg-amber-950/90 text-amber-300 text-[10px] font-semibold shadow-xs"
                                  >
                                    <span>⚠</span>
                                  </span>
                                )}
                              </div>

                              {/* Top-right Production Status Pill + Lock + Bookmark + Playing */}
                              <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                                {node.locked && (
                                  <button
                                    type="button"
                                    data-node-action="lock"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleNodeLock(node.id);
                                    }}
                                    title="Locked (Keep as-is) — click to unlock"
                                    aria-label="Unlock card"
                                    className="p-1 rounded-md bg-slate-950/85 border border-sky-400/70 text-sky-300 cursor-pointer"
                                  >
                                    <Lock className="w-2.5 h-2.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  data-node-action="status"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSetNodeProdStatus(
                                      node.id,
                                      nextProdStatus(node.prodStatus)
                                    );
                                  }}
                                  title="Click to cycle status (Idea → Building → In Game)"
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[9.5px] font-semibold cursor-pointer transition-colors shadow-xs ${
                                    darkMode ? statusMeta.darkCls : statusMeta.lightCls
                                  }`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotCls}`} />
                                  <span>{statusMeta.label}</span>
                                </button>
                                {isBookmarked && (
                                  <span
                                    title="Bookmarked playtest moment (\)"
                                    className="inline-flex items-center p-1 rounded-full bg-slate-950/85 border border-amber-400/70 text-amber-300 shadow-xs"
                                  >
                                    <Bookmark className="w-2.5 h-2.5 fill-amber-300" />
                                  </span>
                                )}
                                {isCurrentPlay && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[9.5px] font-semibold shadow-xs">
                                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                                    Live
                                  </span>
                                )}
                              </div>

                              {/* Bottom-left Visual Picker + Sub-board Pill */}
                              <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1">
                                <button
                                  type="button"
                                  data-node-action="visual"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLoopFeedbackOpen(false);
                                    selectSingleNode(node.id);
                                    setVisualPickerOpen(true);
                                  }}
                                  title="Change card visual (screenshot or icon)"
                                  aria-label={`Change visual for ${node.title || 'event'}`}
                                  className="p-1 rounded bg-slate-950/75 hover:bg-slate-950/90 text-slate-100 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                >
                                  <ImageIcon className="w-3 h-3" />
                                </button>
                                {childBoard ? (
                                  <button
                                    type="button"
                                    data-node-action="subboard"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenOrCreateSubBoard(node.id);
                                    }}
                                    title={`Open sub-board (${childBoard.nodes.length} steps)`}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-950/90 hover:bg-indigo-900 border border-indigo-400/70 text-indigo-100 text-[9.5px] font-semibold cursor-pointer transition-colors"
                                  >
                                    <span>↳ {childBoard.nodes.length} steps</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    data-node-action="subboard"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenOrCreateSubBoard(node.id);
                                    }}
                                    title="Open or create sub-board inside this step"
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-950/80 hover:bg-indigo-900 text-slate-100 text-[9.5px] font-medium opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                  >
                                    <span>Open sub-board →</span>
                                  </button>
                                )}
                              </div>

                              {/* Bottom-right Synced from Bible badge / Drag grip */}
                              <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1">
                                {node.syncedFromBibleAt && (
                                  <span
                                    title={`Updated from Game Bible at ${node.syncedFromBibleAt}`}
                                    className="px-1.5 py-0.5 rounded bg-sky-950/90 border border-sky-400/60 text-sky-200 text-[9px] font-semibold"
                                  >
                                    Synced from Bible
                                  </span>
                                )}
                                {!node.locked && (
                                  <span
                                    className="p-0.5 rounded bg-slate-950/65 text-slate-200 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
                                    aria-hidden="true"
                                  >
                                    <GripVertical className="w-3 h-3" />
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Card Body: Title, Subtitle, Entity Chips, Details */}
                            <div className="px-2.5 py-2 flex-1 flex flex-col justify-between min-w-0 gap-1">
                              <div className="min-w-0">
                                {isEditing ? (
                                  <input
                                    autoFocus
                                    value={node.title}
                                    placeholder="Name this story event..."
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      updateCurrentBoard((board) => ({
                                        ...board,
                                        nodes: board.nodes.map((n) =>
                                          n.id === node.id ? { ...n, title: val } : n
                                        ),
                                      }));
                                    }}
                                    onBlur={() => {
                                      const finalTitle = node.title.trim() || 'Untitled Event';
                                      const updatedNode: StoryNode = { ...node, title: finalTitle };
                                      updateCurrentBoard(
                                        (board) => ({
                                          ...board,
                                          nodes: board.nodes.map((n) =>
                                            n.id === node.id ? updatedNode : n
                                          ),
                                        }),
                                        'rename card'
                                      );
                                      setEditingNodeId(null);
                                      emitBibleSync(updatedNode);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === 'Escape') {
                                        e.currentTarget.blur();
                                      }
                                    }}
                                    className={`w-full text-[12.5px] font-semibold px-1.5 py-0.5 rounded border outline-none ${
                                      darkMode
                                        ? 'bg-slate-800 border-sky-400 text-white placeholder:text-slate-400'
                                        : 'bg-white border-[#111827] text-[#111827] placeholder:text-[#6b7280]'
                                    }`}
                                  />
                                ) : (
                                  <div className="flex items-center justify-between gap-1 min-w-0">
                                    <h3
                                      onDoubleClick={(e) => {
                                        e.stopPropagation();
                                        setEditingNodeId(node.id);
                                      }}
                                      title="Double-click to rename"
                                      className="text-[12.5px] font-semibold tracking-[-0.01em] truncate"
                                    >
                                      {node.title || 'Untitled Event'}
                                    </h3>
                                    <button
                                      type="button"
                                      data-node-action="rename"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        selectSingleNode(node.id);
                                        setEditingNodeId(node.id);
                                      }}
                                      title="Rename event"
                                      aria-label={`Rename ${node.title || 'event'}`}
                                      className={`p-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shrink-0 ${
                                        darkMode
                                          ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                                          : 'text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827]'
                                      }`}
                                    >
                                      <Pencil className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}
                                <p className={`text-[10.5px] truncate ${mutedCls}`}>
                                  {node.subtitle}
                                </p>
                              </div>

                              {/* Real Entity Chips (@Asset, Sound, @Bible) + + @Link button */}
                              <div className="flex items-center gap-1 overflow-hidden">
                                {entityRefs.slice(0, 2).map((ref) => {
                                  const isPlayingThis =
                                    ref.kind === 'sound' && playingSoundRefId === ref.id;
                                  const chipCls =
                                    ref.kind === 'sound'
                                      ? darkMode
                                        ? 'bg-amber-950/70 border-amber-500/50 text-amber-200 hover:border-amber-400'
                                        : 'bg-amber-50 border-amber-200 text-amber-900 hover:border-amber-400'
                                      : ref.kind === 'bible'
                                        ? darkMode
                                          ? 'bg-violet-950/70 border-violet-500/50 text-violet-200 hover:border-violet-400'
                                          : 'bg-violet-50 border-violet-200 text-violet-900 hover:border-violet-400'
                                        : darkMode
                                          ? 'bg-sky-950/70 border-sky-500/50 text-sky-200 hover:border-sky-400'
                                          : 'bg-sky-50 border-sky-200 text-sky-900 hover:border-sky-400';

                                  return (
                                    <button
                                      key={`${ref.kind}-${ref.id}`}
                                      type="button"
                                      data-node-action="entity-ref"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleClickEntityRef(ref);
                                      }}
                                      title={
                                        ref.kind === 'sound'
                                          ? isPlayingThis
                                            ? `Pause ${ref.label}`
                                            : `Play ${ref.label}`
                                          : `Open ${ref.label}`
                                      }
                                      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[9.5px] font-medium truncate max-w-[92px] transition-colors cursor-pointer ${chipCls}`}
                                    >
                                      {ref.kind === 'sound' ? (
                                        isPlayingThis ? (
                                          <Pause className="w-2.5 h-2.5 shrink-0" />
                                        ) : (
                                          <Play className="w-2.5 h-2.5 fill-current shrink-0" />
                                        )
                                      ) : (
                                        <span className="opacity-75 shrink-0">@</span>
                                      )}
                                      <span className="truncate">{ref.label}</span>
                                    </button>
                                  );
                                })}
                                {entityRefs.length > 2 && (
                                  <span className={`text-[9.5px] font-medium shrink-0 ${mutedCls}`}>
                                    +{entityRefs.length - 2}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  data-node-action="link-picker"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLinkPickerNodeId((cur) =>
                                      cur === node.id ? null : node.id
                                    );
                                  }}
                                  title="Link an asset, sound, or Bible section"
                                  className={`ml-auto shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[9.5px] font-medium transition-colors cursor-pointer ${
                                    linkPickerNodeId === node.id
                                      ? darkMode
                                        ? 'bg-sky-950 border-sky-400 text-sky-200'
                                        : 'bg-sky-50 border-sky-400 text-sky-900'
                                      : darkMode
                                        ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                                        : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#4b5563] hover:text-[#111827]'
                                  }`}
                                >
                                  <Link2 className="w-2.5 h-2.5" />
                                  <span>+@Link</span>
                                </button>
                              </div>

                              {/* Bottom action row: Details peek + Open sub-board */}
                              <div className="flex items-center justify-between gap-1 pt-0.5">
                                {childBoard ? (
                                  <button
                                    type="button"
                                    data-node-action="open-sub"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenOrCreateSubBoard(node.id);
                                    }}
                                    className={`inline-flex items-center gap-0.5 text-[10px] font-semibold cursor-pointer hover:underline ${
                                      darkMode ? 'text-indigo-300' : 'text-indigo-700'
                                    }`}
                                  >
                                    <span>Open sub-board →</span>
                                  </button>
                                ) : (
                                  <span className={`text-[10px] truncate ${mutedCls}`}>
                                    {node.scene}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  data-node-action="expand"
                                  aria-expanded={expandedNodeId === node.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPeekDetailDraft('');
                                    setExpandedNodeId((cur) =>
                                      cur === node.id ? null : node.id
                                    );
                                  }}
                                  title="Unfold or retract step details without hiding other cards"
                                  className={`shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                    expandedNodeId === node.id
                                      ? darkMode
                                        ? 'bg-sky-950/80 border-sky-500/70 text-sky-200'
                                        : 'bg-sky-50 border-sky-300 text-sky-900'
                                      : darkMode
                                        ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                                        : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#f3f4f6]'
                                  }`}
                                >
                                  {node.bibleSectionId && (
                                    <BookOpen className="w-2.5 h-2.5 opacity-80 shrink-0" />
                                  )}
                                  <span>
                                    {expandedNodeId === node.id
                                      ? 'Hide'
                                      : `Details (${node.details.length + (node.media?.length ?? 0)})`}
                                  </span>
                                  {expandedNodeId === node.id ? (
                                    <ChevronUp className="w-2.5 h-2.5 shrink-0" />
                                  ) : (
                                    <ChevronDown className="w-2.5 h-2.5 shrink-0" />
                                  )}
                                </button>
                              </div>
                            </div>

                            {/* Inline +@Link Entity Picker Popover */}
                            {linkPickerNodeId === node.id && (
                              <div
                                data-link-popover="true"
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={(e) => e.stopPropagation()}
                                className={`absolute z-40 w-[264px] rounded-xl border shadow-2xl p-2.5 space-y-2 cursor-default ${
                                  node.y + NODE_H + 240 > boardHeight
                                    ? 'bottom-[calc(100%+8px)]'
                                    : 'top-[calc(100%+8px)]'
                                } ${node.x + 264 > boardWidth ? 'right-0' : 'left-0'} ${
                                  darkMode
                                    ? 'bg-slate-900 border-slate-600 text-slate-100'
                                    : 'bg-white border-[#d1d5db] text-[#111827]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11.5px] font-semibold">
                                    Link game items
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setLinkPickerNodeId(null)}
                                    aria-label="Close link picker"
                                    className="p-0.5 rounded opacity-70 hover:opacity-100 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <div className={`flex items-center p-0.5 rounded-md border ${wellCls}`}>
                                  {(
                                    [
                                      { id: 'asset', label: '@Assets' },
                                      { id: 'sound', label: '▶ Sounds' },
                                      { id: 'bible', label: '@Bible' },
                                    ] as { id: 'asset' | 'sound' | 'bible'; label: string }[]
                                  ).map((t) => (
                                    <button
                                      key={t.id}
                                      type="button"
                                      onClick={() => setLinkPickerTab(t.id)}
                                      className={`flex-1 py-0.5 rounded text-[10.5px] font-medium cursor-pointer transition-colors ${
                                        linkPickerTab === t.id
                                          ? darkMode
                                            ? 'bg-slate-700 text-white'
                                            : 'bg-white text-[#111827] shadow-2xs'
                                          : mutedCls
                                      }`}
                                    >
                                      {t.label}
                                    </button>
                                  ))}
                                </div>
                                <div className="max-h-[156px] overflow-y-auto space-y-1">
                                  {availableEntityLinks
                                    .filter((item) => item.kind === linkPickerTab)
                                    .map((item) => {
                                      const linked = entityRefs.some(
                                        (r) => r.id === item.id && r.kind === item.kind
                                      );
                                      return (
                                        <button
                                          key={`${item.kind}-${item.id}`}
                                          type="button"
                                          onClick={() =>
                                            handleToggleNodeEntityRef(node.id, item)
                                          }
                                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-[11px] font-medium text-left transition-colors cursor-pointer ${
                                            linked
                                              ? darkMode
                                                ? 'bg-sky-950/70 border-sky-500/60 text-sky-100'
                                                : 'bg-sky-50 border-sky-300 text-sky-950'
                                              : darkMode
                                                ? 'bg-slate-950/60 border-slate-800 text-slate-200 hover:bg-slate-800'
                                                : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#f3f4f6]'
                                          }`}
                                        >
                                          <span className="truncate">{item.label}</span>
                                          {linked ? (
                                            <Check className="w-3 h-3 text-sky-500 shrink-0" />
                                          ) : (
                                            <Plus className="w-3 h-3 opacity-60 shrink-0" />
                                          )}
                                        </button>
                                      );
                                    })}
                                </div>
                              </div>
                            )}

                            {/* Non-blocking Floating Step Peek */}
                            {expandedNodeId === node.id && (
                              <div
                                role="dialog"
                                aria-label={`Details for ${node.title || 'event'}`}
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={(e) => e.stopPropagation()}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  handleAddNodeMedia(node.id, e.dataTransfer.files);
                                }}
                                className={`absolute z-40 w-[296px] rounded-xl border shadow-2xl p-3 space-y-2.5 cursor-default ${
                                  node.y + NODE_H + 290 > boardHeight
                                    ? 'bottom-[calc(100%+8px)]'
                                    : 'top-[calc(100%+8px)]'
                                } ${node.x + 296 > boardWidth ? 'right-0' : 'left-0'} ${
                                  darkMode
                                    ? 'bg-slate-900 border-slate-600 text-slate-100'
                                    : 'bg-white border-[#d1d5db] text-[#111827]'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="text-[12.5px] font-semibold truncate">
                                      {node.title || 'Untitled Event'}
                                    </div>
                                    <p className={`text-[11.5px] leading-snug mt-0.5 ${mutedCls}`}>
                                      {node.summary}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedNodeId(null)}
                                    aria-label="Retract details"
                                    title="Retract details"
                                    className={`p-0.5 rounded cursor-pointer shrink-0 ${
                                      darkMode
                                        ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                                        : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                                    }`}
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                {node.details.length > 0 && (
                                  <ul
                                    className={`max-h-[120px] overflow-y-auto space-y-1 text-[11.5px] leading-snug ${
                                      darkMode ? 'text-slate-200' : 'text-[#374151]'
                                    }`}
                                  >
                                    {node.details.map((item, idx) => (
                                      <li
                                        key={`${node.id}-peek-${idx}`}
                                        className="flex items-start gap-1.5"
                                      >
                                        <span className="mt-1.5 w-1 h-1 rounded-full bg-current opacity-55 shrink-0" />
                                        <span className="flex-1 min-w-0">{item}</span>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveNodeDetail(node.id, idx)}
                                          aria-label={`Remove note ${idx + 1}`}
                                          className="opacity-50 hover:opacity-100 cursor-pointer shrink-0 p-0.5"
                                        >
                                          <X className="w-2.5 h-2.5" />
                                        </button>
                                      </li>
                                    ))}
                                  </ul>
                                )}

                                {node.media && node.media.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {node.media.map((m) => (
                                      <div key={m.id} className="relative group/media">
                                        {m.kind === 'image' ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              openMediaLightbox({
                                                src: m.src,
                                                title: m.name,
                                                subtitle: node.title || 'Story Event',
                                              })
                                            }
                                            className="w-14 h-11 rounded-md overflow-hidden border border-black/10 block cursor-zoom-in"
                                            title={`Preview ${m.name}`}
                                          >
                                            <img
                                              src={m.src}
                                              alt={m.name}
                                              className="w-full h-full object-cover"
                                            />
                                          </button>
                                        ) : (
                                          <span
                                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] max-w-[140px] ${
                                              darkMode
                                                ? 'bg-slate-800 border-slate-700 text-slate-200'
                                                : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                                            }`}
                                          >
                                            <Paperclip className="w-2.5 h-2.5 shrink-0" />
                                            <span className="truncate">{m.name}</span>
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveNodeMedia(node.id, m.id)}
                                          aria-label={`Remove ${m.name}`}
                                          className="absolute -top-1 -right-1 p-0.5 rounded-full bg-slate-900 text-white border border-white/30 opacity-0 group-hover/media:opacity-100 cursor-pointer"
                                        >
                                          <X className="w-2 h-2" />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                <div className="flex items-center gap-1.5">
                                  <input
                                    value={peekDetailDraft}
                                    onChange={(e) => setPeekDetailDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleAddNodeDetail(node.id, peekDetailDraft);
                                      }
                                    }}
                                    placeholder="Add text note..."
                                    aria-label="Add text note to this card"
                                    className={`flex-1 min-w-0 rounded-md border px-2 py-1 text-[11px] outline-none ${
                                      darkMode
                                        ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-sky-400'
                                        : 'bg-white border-[#d1d5db] text-[#111827] placeholder:text-[#6b7280] focus:border-[#111827]'
                                    }`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleAddNodeDetail(node.id, peekDetailDraft)}
                                    disabled={!peekDetailDraft.trim()}
                                    aria-label="Add text note"
                                    title="Add text note"
                                    className={`p-1.5 rounded-md border cursor-pointer disabled:opacity-40 shrink-0 ${
                                      darkMode
                                        ? 'bg-slate-800 border-slate-600 text-slate-100 hover:bg-slate-700'
                                        : 'bg-white border-[#d1d5db] text-[#111827] hover:bg-[#f3f4f6]'
                                    }`}
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      mediaTargetNodeIdRef.current = node.id;
                                      stepMediaInputRef.current?.click();
                                    }}
                                    aria-label="Add image or file"
                                    title="Add image or file"
                                    className={`p-1.5 rounded-md border cursor-pointer shrink-0 ${
                                      darkMode
                                        ? 'bg-slate-800 border-slate-600 text-slate-100 hover:bg-slate-700'
                                        : 'bg-white border-[#d1d5db] text-[#111827] hover:bg-[#f3f4f6]'
                                    }`}
                                  >
                                    <ImageIcon className="w-3 h-3" />
                                  </button>
                                </div>

                                {node.bibleSectionId && (
                                  <div
                                    className={`rounded-lg border px-2 py-1.5 flex items-center justify-between gap-2 text-[11px] ${
                                      darkMode
                                        ? 'bg-slate-950/70 border-slate-700 text-slate-200'
                                        : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                                    }`}
                                  >
                                    <span className="inline-flex items-center gap-1 min-w-0 truncate">
                                      <BookOpen className="w-3 h-3 text-emerald-500 shrink-0" />
                                      <span className="truncate">
                                        {node.bibleDocTitle} · {node.bibleSectionTitle}
                                      </span>
                                    </span>
                                    {onOpenBibleSection && (
                                      <button
                                        type="button"
                                        onClick={() => onOpenBibleSection(node.bibleSectionId!)}
                                        className="shrink-0 inline-flex items-center gap-0.5 text-sky-600 dark:text-sky-400 font-semibold hover:underline cursor-pointer"
                                      >
                                        <span>Open Bible</span>
                                        <ExternalLink className="w-2.5 h-2.5" />
                                      </button>
                                    )}
                                  </div>
                                )}

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLoopFeedbackOpen(false);
                                      selectSingleNode(node.id);
                                      setStepContentOpen(true);
                                      setNewDetailDraft('');
                                      setExpandedNodeId(null);
                                    }}
                                    className={`flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer transition-colors ${
                                      darkMode
                                        ? 'bg-slate-800 border-slate-600 text-white hover:bg-slate-700'
                                        : 'bg-[#f8f9fb] border-[#d1d5db] text-[#111827] hover:bg-[#f3f4f6]'
                                    }`}
                                  >
                                    <span>Edit in panel</span>
                                    <ArrowRight className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedNodeId(null)}
                                    className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer transition-colors ${
                                      darkMode
                                        ? 'border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                                        : 'border-[#e5e7eb] text-[#4b5563] hover:bg-[#f3f4f6] hover:text-[#111827]'
                                    }`}
                                  >
                                    <ChevronUp className="w-3 h-3" />
                                    <span>Hide</span>
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Subtle 12px Hover Connection Port: Right Edge */}
                            <button
                              type="button"
                              data-port="right"
                              aria-label={`Connect from ${node.title || 'node'} right port`}
                              title="Drag or click to connect to another node"
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                const p = getPortPoint(node, 'right');
                                setConnectingFrom({
                                  nodeId: node.id,
                                  port: 'right',
                                  cursorX: p.x + 16,
                                  cursorY: p.y,
                                  isDragging: true,
                                });
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (connectingFrom && connectingFrom.nodeId !== node.id) {
                                  createConnection(
                                    connectingFrom.nodeId,
                                    node.id,
                                    connectingFrom.port
                                  );
                                  setConnectingFrom(null);
                                  return;
                                }
                                const p = getPortPoint(node, 'right');
                                setConnectingFrom({
                                  nodeId: node.id,
                                  port: 'right',
                                  cursorX: p.x + 20,
                                  cursorY: p.y,
                                  isDragging: false,
                                });
                              }}
                              className={`absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 transition-transform transition-opacity cursor-crosshair ${
                                connectingFrom?.nodeId === node.id &&
                                connectingFrom.port === 'right'
                                  ? 'opacity-100 scale-125 bg-sky-400 border-white shadow-[0_0_8px_rgba(56,189,248,0.85)]'
                                  : selected || connectingFrom
                                    ? 'opacity-85 bg-sky-500 border-white hover:scale-125'
                                    : 'opacity-0 group-hover:opacity-100 bg-sky-500 border-white hover:scale-125'
                              }`}
                            />

                            {/* Subtle 12px Hover Connection Port: Bottom Edge */}
                            <button
                              type="button"
                              data-port="bottom"
                              aria-label={`Connect from ${node.title || 'node'} bottom port`}
                              title="Drag or click to connect to another node"
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                const p = getPortPoint(node, 'bottom');
                                setConnectingFrom({
                                  nodeId: node.id,
                                  port: 'bottom',
                                  cursorX: p.x,
                                  cursorY: p.y + 16,
                                  isDragging: true,
                                });
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (connectingFrom && connectingFrom.nodeId !== node.id) {
                                  createConnection(
                                    connectingFrom.nodeId,
                                    node.id,
                                    connectingFrom.port
                                  );
                                  setConnectingFrom(null);
                                  return;
                                }
                                const p = getPortPoint(node, 'bottom');
                                setConnectingFrom({
                                  nodeId: node.id,
                                  port: 'bottom',
                                  cursorX: p.x,
                                  cursorY: p.y + 20,
                                  isDragging: false,
                                });
                              }}
                              className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full border-2 transition-transform transition-opacity cursor-crosshair ${
                                connectingFrom?.nodeId === node.id &&
                                connectingFrom.port === 'bottom'
                                  ? 'opacity-100 scale-125 bg-sky-400 border-white shadow-[0_0_8px_rgba(56,189,248,0.85)]'
                                  : selected || connectingFrom
                                    ? 'opacity-85 bg-sky-500 border-white hover:scale-125'
                                    : 'opacity-0 group-hover:opacity-100 bg-sky-500 border-white hover:scale-125'
                              }`}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Interactive Minimap (Click-to-pan) + Bottom-right Zoom & Fit All Bar */}
              {nodes.length > 0 && (
                <div className="absolute bottom-3 right-3 z-20 flex flex-col items-end gap-2">
                  {/* Click-to-pan Minimap */}
                  <div
                    role="region"
                    aria-label="Flow minimap — click to pan"
                    title="Click or drag to pan around the board"
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      handleMinimapPan(e);
                    }}
                    onMouseMove={(e) => {
                      if (e.buttons === 1) {
                        e.stopPropagation();
                        handleMinimapPan(e);
                      }
                    }}
                    style={{ width: minimapW, height: minimapH }}
                    className={`relative rounded-lg border shadow-md overflow-hidden cursor-crosshair select-none ${
                      darkMode
                        ? 'bg-slate-900/92 border-slate-700'
                        : 'bg-white/92 border-[#d1d5db]'
                    }`}
                  >
                    <svg
                      viewBox={`0 0 ${boardWidth} ${boardHeight}`}
                      preserveAspectRatio="none"
                      className="w-full h-full block pointer-events-none"
                    >
                      {groups.map((g) => (
                        <rect
                          key={`mm-g-${g.id}`}
                          x={g.x}
                          y={g.y}
                          width={g.w}
                          height={g.collapsed ? 44 : g.h}
                          rx={18}
                          fill={darkMode ? 'rgba(99,102,241,0.18)' : 'rgba(99,102,241,0.12)'}
                          stroke={darkMode ? 'rgba(129,140,248,0.55)' : 'rgba(99,102,241,0.45)'}
                          strokeWidth={10}
                        />
                      ))}
                      {edgeGeometries.map(({ edge, fromNode, toNode }) => (
                        <line
                          key={`mm-e-${edge.id}`}
                          x1={fromNode.x + NODE_W / 2}
                          y1={fromNode.y + NODE_H / 2}
                          x2={toNode.x + NODE_W / 2}
                          y2={toNode.y + NODE_H / 2}
                          stroke={darkMode ? '#64748b' : '#94a3b8'}
                          strokeWidth={10}
                        />
                      ))}
                      {visibleNodes.map((n) => {
                        const isSel = selectedNodeIds.includes(n.id);
                        const fill = isSel
                          ? '#38bdf8'
                          : n.tone === 'amber'
                            ? '#f59e0b'
                            : n.tone === 'emerald'
                              ? '#10b981'
                              : n.tone === 'rose'
                                ? '#f43f5e'
                                : darkMode
                                  ? '#cbd5e1'
                                  : '#475569';
                        return (
                          <rect
                            key={`mm-n-${n.id}`}
                            x={n.x}
                            y={n.y}
                            width={NODE_W}
                            height={NODE_H}
                            rx={16}
                            fill={fill}
                          />
                        );
                      })}
                      {/* Viewport Indicator */}
                      <rect
                        x={viewportMetrics.scrollLeft / zoom}
                        y={viewportMetrics.scrollTop / zoom}
                        width={Math.min(boardWidth, viewportMetrics.clientWidth / zoom)}
                        height={Math.min(boardHeight, viewportMetrics.clientHeight / zoom)}
                        fill="rgba(56, 189, 248, 0.14)"
                        stroke="#38bdf8"
                        strokeWidth={14}
                      />
                    </svg>
                  </div>

                  {/* Zoom & Fit All Bar */}
                  <div
                    className={`flex items-center gap-0.5 p-1 rounded-lg border shadow-sm text-[11px] font-medium ${
                      darkMode
                        ? 'bg-slate-900/95 border-slate-700 text-slate-200'
                        : 'bg-white/95 border-[#e5e7eb] text-[#111827]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}
                      aria-label="Zoom out"
                      title="Zoom out (Ctrl+Wheel)"
                      className={`p-1 rounded cursor-pointer ${
                        darkMode ? 'hover:bg-slate-800' : 'hover:bg-[#f3f4f6]'
                      }`}
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="px-1.5 tabular-nums min-w-[40px] text-center">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.1).toFixed(2))))}
                      aria-label="Zoom in"
                      title="Zoom in (Ctrl+Wheel)"
                      className={`p-1 rounded cursor-pointer ${
                        darkMode ? 'hover:bg-slate-800' : 'hover:bg-[#f3f4f6]'
                      }`}
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <div
                      className={`w-px h-4 mx-0.5 ${darkMode ? 'bg-slate-700' : 'bg-[#e5e7eb]'}`}
                    />
                    <button
                      type="button"
                      onClick={() => fitAllToNodes(nodes)}
                      title="Fit entire loop into view"
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded cursor-pointer whitespace-nowrap ${
                        darkMode ? 'hover:bg-slate-800' : 'hover:bg-[#f3f4f6]'
                      }`}
                    >
                      <Maximize2 className="w-3 h-3" />
                      <span>Fit All</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Active Filter Readout Pill over Story Graph */}
              {isStoryFilterActive && (
                <div
                  className={`absolute bottom-3 left-3 z-20 flex items-center gap-2 px-2.5 py-1 rounded-full border text-[11px] font-medium shadow-xs ${
                    darkMode
                      ? 'bg-slate-900/95 border-slate-700 text-slate-200'
                      : 'bg-white/95 border-[#e5e7eb] text-[#111827]'
                  }`}
                >
                  <span className="tabular-nums">
                    Highlighting {matchingNodeIds.size} of {nodes.length} nodes
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSceneFilter('all');
                      setCatFilter('all');
                      setProdStatusFilter('all');
                    }}
                    className={`underline underline-offset-2 cursor-pointer ${
                      darkMode
                        ? 'text-amber-300 hover:text-amber-200'
                        : 'text-[#111827] hover:opacity-75'
                    }`}
                  >
                    Clear
                  </button>
                </div>
              )}

              {/* Interactive Floating Choice Preview Card — Anchored TOP-LEFT */}
              {playNode && (
                <div
                  role="dialog"
                  aria-label="Interactive story choice preview"
                  className={`absolute top-3 left-3 z-30 w-[316px] rounded-xl border shadow-xl overflow-hidden ${
                    darkMode
                      ? 'bg-slate-900/96 border-slate-700 text-slate-100'
                      : 'bg-white/98 border-[#e5e7eb] text-[#111827]'
                  }`}
                >
                  <div
                    className={`px-3 py-2 border-b flex items-center justify-between gap-2 ${
                      darkMode ? 'border-slate-800 bg-slate-950/70' : 'border-[#e5e7eb] bg-[#f8f9fb]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Play className="w-3 h-3 fill-emerald-500 text-emerald-500 shrink-0" />
                      <span className="text-[11.5px] font-semibold truncate">
                        {playNode.title || 'Untitled Event'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCloseWalkthrough}
                      title="Close walkthrough (Esc)"
                      aria-label="Close walkthrough"
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] cursor-pointer transition-colors ${
                        darkMode
                          ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                          : 'text-[#525c6b] hover:text-[#111827] hover:bg-[#e5e7eb]/60'
                      }`}
                    >
                      <span>Esc</span>
                      <X className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="p-3 space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={playNode.image}
                        alt={playNode.title || 'Story node'}
                        className="w-11 h-9 rounded-md object-cover border border-black/10 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className={`text-[11.5px] leading-snug ${mutedCls}`}>
                          {playNode.subtitle}
                        </p>
                        <p className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-medium mt-0.5 tabular-nums">
                          Visited {visitedNodeIds.length}/{Math.max(1, nodes.length)} steps ·{' '}
                          {Math.round((visitedNodeIds.length / Math.max(1, nodes.length)) * 100)}% coverage
                        </p>
                      </div>
                    </div>

                    {/* Live Economy / Resource Simulation Counters */}
                    <div
                      className={`rounded-lg border px-2.5 py-2 space-y-1.5 ${
                        darkMode ? 'bg-slate-950/70 border-slate-800' : 'bg-[#f8f9fb] border-[#e5e7eb]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[10px] font-semibold uppercase tracking-wider ${mutedCls}`}>
                          Live Sim Counters
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStartWalkthrough(nodes[0]?.id ?? playNode.id)}
                          className={`text-[10.5px] font-medium hover:underline cursor-pointer ${mutedCls}`}
                        >
                          Reset Run
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(simResources).map(([k, val]) => {
                          const depleted = val <= 0 && k !== 'Score';
                          return (
                            <span
                              key={k}
                              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums border ${
                                depleted
                                  ? 'bg-rose-500/20 border-rose-500/60 text-rose-400'
                                  : darkMode
                                  ? 'bg-slate-900 border-slate-700 text-slate-100'
                                  : 'bg-white border-[#e5e7eb] text-[#111827]'
                              }`}
                            >
                              {k}: {val}
                            </span>
                          );
                        })}
                      </div>
                      {Object.entries(simResources).some(([k, v]) => v <= 0 && k !== 'Score') && (
                        <div className="text-[10.5px] font-medium text-rose-500">
                          Resource hit 0 — dead-end risk on this branch!
                        </div>
                      )}
                    </div>

                    {walkthroughChoices.length > 0 ? (
                      <div className="space-y-1.5">
                        {walkthroughChoices.map((choice) => (
                          <button
                            key={choice.edgeKey}
                            type="button"
                            onClick={() => handlePickWalkthroughChoice(choice)}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium text-left transition-colors cursor-pointer ${
                              choice.tone === 'amber'
                                ? darkMode
                                  ? 'border-amber-500/50 bg-amber-950/60 text-amber-200 hover:bg-amber-900/60'
                                  : 'border-amber-200 bg-amber-50/80 text-amber-950 hover:bg-amber-100/80'
                                : choice.tone === 'emerald'
                                  ? darkMode
                                    ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/60'
                                    : 'border-emerald-200 bg-emerald-50/80 text-emerald-950 hover:bg-emerald-100/80'
                                  : choice.tone === 'rose'
                                    ? darkMode
                                      ? 'border-rose-500/50 bg-rose-950/60 text-rose-200 hover:bg-rose-900/60'
                                      : 'border-rose-200 bg-rose-50/80 text-rose-950 hover:bg-rose-100/80'
                                    : darkMode
                                      ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                                      : 'border-[#e5e7eb] bg-[#f8f9fb] text-[#111827] hover:bg-[#f3f4f6]'
                            }`}
                          >
                            <span className="truncate">{choice.label}</span>
                            <ArrowRight className="w-3 h-3 shrink-0 opacity-75" />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleStartWalkthrough(nodes[0]?.id ?? playNode.id)
                          }
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer transition-colors ${
                            darkMode
                              ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                              : 'border-[#e5e7eb] bg-[#f8f9fb] text-[#111827] hover:bg-[#f3f4f6]'
                          }`}
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Replay from start</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleCloseWalkthrough}
                          className={`px-3 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer ${
                            darkMode
                              ? 'bg-white text-slate-900 hover:bg-slate-200'
                              : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                          }`}
                        >
                          Done
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* CLEAN 2/3-COLUMN GRID OF EDITABLE WHEN -> THEN HIT-JUICE CARDS */
            <div className={`flex-1 min-w-0 overflow-y-auto pr-1 ${showRightColumn ? 'mr-2' : ''}`}>
              {filteredRules.length === 0 ? (
                <div
                  className={`h-52 rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 text-[12.5px] px-4 text-center ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-300'
                      : 'bg-white border-[#d1d5db] text-[#525c6b]'
                  }`}
                >
                  <span>No hit-juice rules match your current filter.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSceneFilter('all');
                      setCatFilter('all');
                    }}
                    className={`px-3 py-1 rounded-lg border text-[11.5px] font-medium cursor-pointer transition-colors ${
                      darkMode
                        ? 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
                        : 'border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f3f4f6]'
                    }`}
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {filteredRules.map((rule) => {
                    const selected = rule.id === selectedRuleId;
                    const shaking = shakingRuleId === rule.id;
                    const hitPausing = hitPauseRuleId === rule.id;
                    const isEditingRule = editingRuleId === rule.id;
                    const isAddingPiece = addingPieceRuleId === rule.id;

                    return (
                      <div
                        key={rule.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          setSelectedRuleId(rule.id);
                          setJustQueued(false);
                        }}
                        onKeyDown={(e) => {
                          if (isEditingRule || isAddingPiece) return;
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedRuleId(rule.id);
                          }
                        }}
                        style={
                          {
                            '--shake-px': `${Math.max(1, rule.screenShake)}px`,
                          } as React.CSSProperties
                        }
                        className={`relative rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors cursor-pointer ${
                          shaking ? 'sys-hit-shaking' : ''
                        } ${
                          hitPausing
                            ? darkMode
                              ? 'ring-2 ring-amber-400 border-amber-400 bg-amber-950/30'
                              : 'ring-2 ring-amber-500 border-amber-500 bg-amber-50/70'
                            : selected
                              ? darkMode
                                ? 'bg-slate-900 border-white ring-1 ring-white'
                                : 'bg-white border-[#111827] ring-1 ring-[#111827] shadow-xs'
                              : darkMode
                                ? 'bg-slate-900 border-slate-800 hover:border-slate-600'
                                : 'bg-white border-[#e5e7eb] hover:border-[#d1d5db]'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-start gap-2">
                            <span
                              className={`mt-0.5 px-1.5 py-0.5 rounded text-[10.5px] font-semibold shrink-0 ${
                                darkMode
                                  ? 'bg-slate-800 text-slate-100 border border-slate-700'
                                  : 'bg-[#f3f4f6] text-[#111827]'
                              }`}
                            >
                              When
                            </span>
                            {isEditingRule ? (
                              <input
                                autoFocus
                                value={rule.when}
                                placeholder="When this happens in-game..."
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setRules((prev) =>
                                    prev.map((r) => (r.id === rule.id ? { ...r, when: val } : r))
                                  );
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') setEditingRuleId(null);
                                }}
                                className={`flex-1 min-w-0 text-[12.5px] font-semibold px-2 py-0.5 rounded border outline-none ${
                                  darkMode
                                    ? 'bg-slate-800 border-sky-400 text-white placeholder:text-slate-400'
                                    : 'bg-white border-[#111827] text-[#111827] placeholder:text-[#6b7280]'
                                }`}
                              />
                            ) : (
                              <div className="flex-1 flex items-start justify-between gap-1.5 min-w-0">
                                <span className="text-[13px] font-semibold leading-snug">
                                  {rule.when || 'Name trigger event...'}
                                </span>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedRuleId(rule.id);
                                      setEditingRuleId(rule.id);
                                    }}
                                    aria-label={`Edit rule ${rule.when}`}
                                    title="Edit When / Then"
                                    className={`p-1 rounded opacity-70 hover:opacity-100 cursor-pointer ${
                                      darkMode
                                        ? 'text-slate-300 hover:bg-slate-800'
                                        : 'text-[#525c6b] hover:bg-[#f3f4f6]'
                                    }`}
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDuplicateRule(rule);
                                    }}
                                    aria-label={`Duplicate rule ${rule.when}`}
                                    title="Duplicate rule"
                                    className={`p-1 rounded opacity-70 hover:opacity-100 cursor-pointer ${
                                      darkMode
                                        ? 'text-slate-300 hover:bg-slate-800'
                                        : 'text-[#525c6b] hover:bg-[#f3f4f6]'
                                    }`}
                                  >
                                    <Copy className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteRule(rule);
                                    }}
                                    aria-label={`Delete rule ${rule.when}`}
                                    title="Delete rule"
                                    className={`p-1 rounded opacity-70 hover:opacity-100 cursor-pointer ${
                                      darkMode
                                        ? 'text-rose-300 hover:bg-rose-950/60'
                                        : 'text-rose-600 hover:bg-rose-50'
                                    }`}
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="flex items-start gap-2">
                            <span
                              className={`mt-0.5 px-1.5 py-0.5 rounded text-[10.5px] font-medium shrink-0 inline-flex items-center gap-0.5 ${
                                darkMode
                                  ? 'bg-slate-800/90 text-slate-200 border border-slate-700'
                                  : 'bg-[#f8f9fb] text-[#374151] border border-[#e5e7eb]'
                              }`}
                            >
                              <ArrowRight className="w-2.5 h-2.5" />
                              Then
                            </span>
                            {isEditingRule ? (
                              <div className="flex-1 flex items-center gap-1.5 min-w-0">
                                <input
                                  value={rule.then}
                                  placeholder="Then trigger hit-pause, VFX, SFX..."
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setRules((prev) =>
                                      prev.map((r) => (r.id === rule.id ? { ...r, then: val } : r))
                                    );
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === 'Escape') {
                                      setEditingRuleId(null);
                                    }
                                  }}
                                  className={`flex-1 min-w-0 text-[12px] px-2 py-0.5 rounded border outline-none ${
                                    darkMode
                                      ? 'bg-slate-800 border-slate-600 text-slate-100 placeholder:text-slate-400 focus:border-sky-400'
                                      : 'bg-white border-[#d1d5db] text-[#111827] placeholder:text-[#6b7280] focus:border-[#111827]'
                                  }`}
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setRules((prev) =>
                                      prev.map((r) =>
                                        r.id === rule.id
                                          ? {
                                              ...r,
                                              when: r.when.trim() || 'Custom gameplay trigger',
                                              then:
                                                r.then.trim() || 'Hit pause · burst VFX · SFX cue',
                                            }
                                          : r
                                      )
                                    );
                                    setEditingRuleId(null);
                                  }}
                                  aria-label="Save rule"
                                  className={`p-1 rounded cursor-pointer shrink-0 ${
                                    darkMode ? 'bg-white text-slate-900' : 'bg-[#111827] text-white'
                                  }`}
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <span className={`text-[12px] leading-snug ${mutedCls}`}>
                                {rule.then || 'Describe reaction...'}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Hit-Pause (ms) & Screen Shake Live Tuning Sliders */}
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`rounded-lg border p-2.5 space-y-2 ${wellCls}`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1 font-medium">
                              <Sliders className="w-3 h-3 opacity-75" />
                              <span>Hit-Pause (ms)</span>
                            </span>
                            <span className="font-semibold tabular-nums">
                              {rule.hitPauseMs} ms
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={150}
                            step={5}
                            value={rule.hitPauseMs}
                            aria-label={`Hit-Pause milliseconds for ${rule.when}`}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setRules((prev) =>
                                prev.map((r) =>
                                  r.id === rule.id ? { ...r, hitPauseMs: val } : r
                                )
                              );
                            }}
                            onMouseUp={() => {
                              if (rule.hitPauseMs > 0) {
                                setHitPauseRuleId(rule.id);
                                window.setTimeout(
                                  () => setHitPauseRuleId((cur) => (cur === rule.id ? null : cur)),
                                  Math.max(120, rule.hitPauseMs * 3)
                                );
                              }
                            }}
                            className="w-full h-1.5 accent-amber-500 cursor-pointer"
                          />

                          <div className="flex items-center justify-between gap-2 text-[11px] pt-0.5">
                            <span className="font-medium">Screen Shake</span>
                            <span className="font-semibold tabular-nums">
                              {rule.screenShake} / 12
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={12}
                            step={1}
                            value={rule.screenShake}
                            aria-label={`Screen Shake intensity for ${rule.when}`}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setRules((prev) =>
                                prev.map((r) =>
                                  r.id === rule.id ? { ...r, screenShake: val } : r
                                )
                              );
                            }}
                            onMouseUp={() => {
                              if (rule.screenShake > 0) {
                                setShakingRuleId(rule.id);
                                window.setTimeout(
                                  () => setShakingRuleId((cur) => (cur === rule.id ? null : cur)),
                                  320
                                );
                              }
                            }}
                            className="w-full h-1.5 accent-rose-500 cursor-pointer"
                          />
                        </div>

                        <div className="space-y-2.5 pt-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {rule.pieces.map((piece) => {
                              const firing = activePieceKey === `${rule.id}:${piece.id}`;
                              return (
                                <span
                                  key={piece.id}
                                  className={`inline-flex items-center rounded-full border text-[11px] font-medium transition-colors ${
                                    firing
                                      ? darkMode
                                        ? 'border-rose-400 bg-rose-500 text-white'
                                        : 'border-[#111827] bg-[#111827] text-white'
                                      : darkMode
                                        ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                                        : 'border-[#e5e7eb] bg-[#f8f9fb] text-[#374151] hover:bg-[#f3f4f6]'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      triggerHitVisual(rule, piece);
                                    }}
                                    className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 cursor-pointer"
                                  >
                                    {piece.kind === 'sfx' && masterMuted ? (
                                      <VolumeX className="w-2.5 h-2.5 text-rose-500" />
                                    ) : piece.kind === 'sfx' ? (
                                      <Volume2 className="w-2.5 h-2.5 opacity-80" />
                                    ) : (
                                      <Play className="w-2.5 h-2.5 fill-current opacity-80" />
                                    )}
                                    <span>{piece.label}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRemovePieceFromRule(rule.id, piece.id);
                                    }}
                                    aria-label={`Remove ${piece.label}`}
                                    className="pr-1.5 pl-0.5 py-0.5 opacity-55 hover:opacity-100 cursor-pointer"
                                  >
                                    <X className="w-2.5 h-2.5" />
                                  </button>
                                </span>
                              );
                            })}

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setAddingPieceRuleId((cur) => (cur === rule.id ? null : rule.id));
                                setNewPieceLabel('');
                              }}
                              className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full border border-dashed text-[11px] font-medium transition-colors cursor-pointer ${
                                darkMode
                                  ? 'border-slate-600 text-slate-300 hover:border-sky-400 hover:text-white'
                                  : 'border-[#cbd5e1] text-[#4b5563] hover:border-[#111827] hover:text-[#111827]'
                              }`}
                            >
                              <Plus className="w-2.5 h-2.5" />
                              <span>Piece</span>
                            </button>
                          </div>

                          {isAddingPiece && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center gap-1.5"
                            >
                              <input
                                autoFocus
                                value={newPieceLabel}
                                onChange={(e) => setNewPieceLabel(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddPieceToRule(rule.id);
                                  } else if (e.key === 'Escape') {
                                    setAddingPieceRuleId(null);
                                  }
                                }}
                                placeholder="e.g. Rim Flash"
                                className={`flex-1 min-w-0 px-2 py-1 rounded-md border text-[11px] outline-none ${
                                  darkMode
                                    ? 'bg-slate-950 border-slate-700 text-white'
                                    : 'bg-white border-[#d1d5db] text-[#111827]'
                                }`}
                              />
                              <select
                                value={newPieceKind}
                                onChange={(e) =>
                                  setNewPieceKind(e.target.value as ImpactPiece['kind'])
                                }
                                aria-label="Piece type"
                                className={`px-1.5 py-1 rounded-md border text-[11px] outline-none ${
                                  darkMode
                                    ? 'bg-slate-950 border-slate-700 text-slate-200'
                                    : 'bg-white border-[#d1d5db] text-[#111827]'
                                }`}
                              >
                                <option value="vfx">VFX</option>
                                <option value="sfx">SFX</option>
                                <option value="shake">Shake</option>
                                <option value="pause">Pause</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => handleAddPieceToRule(rule.id)}
                                disabled={!newPieceLabel.trim()}
                                className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer disabled:opacity-40 ${
                                  darkMode ? 'bg-white text-slate-900' : 'bg-[#111827] text-white'
                                }`}
                              >
                                Add
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              triggerHitVisual(rule);
                            }}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${
                              darkMode
                                ? 'border-slate-600 bg-slate-800 text-white hover:bg-slate-700'
                                : 'border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f8f9fb]'
                            }`}
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Test Full Hit</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* RESIZABLE RIGHT COLUMN: Selection Prompt Card + Dismissible Quick Tips */}
          {showRightColumn && (
            <>
              <ResizeHandle
                side="left"
                width={rightPanelWidth}
                minWidth={300}
                maxWidth={520}
                defaultSize={360}
                onResize={setRightPanelWidth}
                darkMode={darkMode}
                ariaLabel="Resize direction panel"
              />
              <div
                style={{ width: rightPanelWidth }}
                className="ml-2 shrink-0 flex flex-col gap-3 min-h-0 overflow-y-auto"
              >
                {showSelectionCard && (
                  <aside
                    className={`rounded-xl border shadow-xs overflow-hidden shrink-0 ${
                      darkMode
                        ? 'bg-slate-900 border-slate-700 text-slate-100'
                        : 'bg-white border-[#e2e8f0] text-[#111827]'
                    }`}
                    aria-label="Direction note"
                  >
                    <div
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-2 border-b ${
                        darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            darkMode ? 'bg-slate-200' : 'bg-[#111827]'
                          }`}
                        />
                        <span className="text-[12.5px] font-semibold tracking-[-0.01em] truncate">
                          {activeView === 'story' && loopFeedbackOpen && !selectedNode
                            ? 'Entire Gameplay Loop'
                            : activeView === 'story' && selectedNode
                              ? selectedNode.title || 'Untitled Event'
                              : selectedRule?.when || 'Custom Rule'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (activeView === 'story') {
                            selectSingleNode(null);
                            setLoopFeedbackOpen(false);
                            setVisualPickerOpen(false);
                          } else setSelectedRuleId(null);
                        }}
                        title="Close panel"
                        aria-label="Close panel"
                        className={`p-1 rounded-md transition-colors cursor-pointer shrink-0 ${
                          darkMode
                            ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                            : 'text-[#525c6b] hover:text-[#111827] hover:bg-[#f3f4f6]'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="p-3.5 space-y-3">
                      {activeView === 'story' && loopFeedbackOpen && !selectedNode ? (
                        <p className={`text-[11.5px] leading-snug ${mutedCls}`}>
                          Leave notes or drop screenshots for the overall gameplay loop — changes
                          apply in Story &amp; Rules without touching your game files until
                          reviewed.
                        </p>
                      ) : activeView === 'story' && selectedNode ? (
                        <div className="space-y-2.5">
                          <div className="flex items-center gap-2.5">
                            {selectedNode.iconKey ? (
                              <div
                                className={`w-11 h-9 rounded-lg border border-black/10 shrink-0 flex items-center justify-center ${(() => {
                                  const def = LOOP_ICONS.find(
                                    (i) => i.key === selectedNode.iconKey
                                  );
                                  return def
                                    ? darkMode
                                      ? def.darkCls
                                      : def.lightCls
                                    : darkMode
                                      ? 'bg-slate-800 text-slate-100'
                                      : 'bg-slate-100 text-slate-800';
                                })()}`}
                              >
                                {(() => {
                                  const def = LOOP_ICONS.find(
                                    (i) => i.key === selectedNode.iconKey
                                  );
                                  const IconComp = def?.Icon ?? RefreshCw;
                                  return <IconComp className="w-4 h-4" />;
                                })()}
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  openMediaLightbox({
                                    src: selectedNode.image,
                                    title: selectedNode.title || 'Story Event',
                                    subtitle: selectedNode.subtitle,
                                  })
                                }
                                title="Click to inspect image"
                                className="w-11 h-9 rounded-lg overflow-hidden border border-black/10 shrink-0 cursor-zoom-in"
                              >
                                <img
                                  src={selectedNode.image}
                                  alt={selectedNode.title || 'Story Event'}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className={`text-[11.5px] leading-snug truncate ${mutedCls}`}>
                                {selectedNode.subtitle}
                              </div>
                              {selectedNode.syncedFromBibleAt && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-500 mt-0.5">
                                  <BookOpen className="w-2.5 h-2.5" />
                                  <span>Synced from Bible · {selectedNode.syncedFromBibleAt}</span>
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setVisualPickerOpen((v) => !v)}
                              className={`shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                                visualPickerOpen
                                  ? darkMode
                                    ? 'border-sky-500/60 bg-sky-950/70 text-sky-200'
                                    : 'border-sky-300 bg-sky-50 text-sky-900'
                                  : darkMode
                                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                                    : 'border-[#e5e7eb] bg-[#f8f9fb] text-[#374151] hover:bg-[#f3f4f6]'
                              }`}
                            >
                              <ImageIcon className="w-3 h-3 shrink-0" />
                              <span>Visual</span>
                            </button>
                          </div>

                          {/* Production Status 3-way Picker + Keep as-is Lock + Sub-board */}
                          <div className="flex items-center gap-1.5">
                            <div className={`flex-1 flex items-center p-0.5 rounded-lg border ${wellCls}`}>
                              {PROD_STATUS_ORDER.map((st) => {
                                const active = (selectedNode.prodStatus ?? 'idea') === st;
                                const meta = PROD_STATUS_META[st];
                                return (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() =>
                                      handleSetNodeProdStatus(selectedNode.id, st, st === 'in_game')
                                    }
                                    className={`flex-1 inline-flex items-center justify-center gap-1 py-1 rounded-md text-[10.5px] font-medium transition-colors cursor-pointer ${
                                      active
                                        ? darkMode
                                          ? 'bg-slate-700 text-white'
                                          : 'bg-white text-[#111827] shadow-2xs ring-1 ring-[#e5e7eb]'
                                        : mutedCls
                                    }`}
                                  >
                                    <span className={`w-1.5 h-1.5 rounded-full ${meta.dotCls}`} />
                                    <span>{meta.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleToggleNodeLock(selectedNode.id)}
                              title={
                                selectedNode.locked
                                  ? 'Locked (Keep as-is) — click to unlock'
                                  : 'Keep as-is (prevent accidental drag/delete)'
                              }
                              aria-pressed={Boolean(selectedNode.locked)}
                              className={`shrink-0 inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[10.5px] font-medium transition-colors cursor-pointer ${
                                selectedNode.locked
                                  ? darkMode
                                    ? 'border-sky-500/60 bg-sky-950/70 text-sky-200'
                                    : 'border-sky-300 bg-sky-50 text-sky-900'
                                  : darkMode
                                    ? 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                                    : 'border-[#e5e7eb] bg-[#f8f9fb] text-[#4b5563] hover:text-[#111827]'
                              }`}
                            >
                              {selectedNode.locked ? (
                                <Lock className="w-3 h-3" />
                              ) : (
                                <Unlock className="w-3 h-3" />
                              )}
                              <span>{selectedNode.locked ? 'Locked' : 'Keep'}</span>
                            </button>
                          </div>

                          {/* Open / Create Sub-board + Build this step -> Queue */}
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenOrCreateSubBoard(selectedNode.id)}
                              className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                darkMode
                                  ? 'border-indigo-500/50 bg-indigo-950/50 text-indigo-200 hover:bg-indigo-950/80'
                                  : 'border-indigo-200 bg-indigo-50/70 text-indigo-950 hover:bg-indigo-100/80'
                              }`}
                            >
                              <FolderOpen className="w-3 h-3 shrink-0" />
                              <span>
                                {selectedNode.childBoardId &&
                                graphHistory.state.boards[selectedNode.childBoardId]
                                  ? `Open sub-board (${graphHistory.state.boards[selectedNode.childBoardId].nodes.length})`
                                  : 'Create sub-board'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleBuildStepToQueue(selectedNode)}
                              className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                darkMode
                                  ? 'border-emerald-500/60 bg-emerald-950/70 text-emerald-200 hover:bg-emerald-900/70'
                                  : 'border-emerald-300 bg-emerald-50 text-emerald-950 hover:bg-emerald-100'
                              }`}
                            >
                              <Hammer className="w-3 h-3 shrink-0" />
                              <span>Build step → Queue</span>
                            </button>
                          </div>

                          {/* Linked Game Entities (@Asset, Sound, @Bible) */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className={`text-[10.5px] font-medium ${mutedCls}`}>
                                Linked game items
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setLinkPickerNodeId((cur) =>
                                    cur === selectedNode.id ? null : selectedNode.id
                                  )
                                }
                                className={`inline-flex items-center gap-0.5 text-[10.5px] font-semibold cursor-pointer hover:underline ${
                                  darkMode ? 'text-sky-300' : 'text-sky-700'
                                }`}
                              >
                                <Plus className="w-3 h-3" />
                                <span>@Link</span>
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {(selectedNode.entityRefs ?? []).length === 0 ? (
                                <span className={`text-[11px] italic ${mutedCls}`}>
                                  No linked assets, sounds, or Bible sections yet.
                                </span>
                              ) : (
                                (selectedNode.entityRefs ?? []).map((ref) => {
                                  const isPlayingThis =
                                    ref.kind === 'sound' && playingSoundRefId === ref.id;
                                  return (
                                    <span
                                      key={`insp-ref-${ref.kind}-${ref.id}`}
                                      className={`inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full border text-[10.5px] font-medium ${
                                        ref.kind === 'sound'
                                          ? darkMode
                                            ? 'bg-amber-950/60 border-amber-500/50 text-amber-200'
                                            : 'bg-amber-50 border-amber-200 text-amber-900'
                                          : ref.kind === 'bible'
                                            ? darkMode
                                              ? 'bg-violet-950/60 border-violet-500/50 text-violet-200'
                                              : 'bg-violet-50 border-violet-200 text-violet-900'
                                            : darkMode
                                              ? 'bg-sky-950/60 border-sky-500/50 text-sky-200'
                                              : 'bg-sky-50 border-sky-200 text-sky-900'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleClickEntityRef(ref)}
                                        className="inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        {ref.kind === 'sound' ? (
                                          isPlayingThis ? (
                                            <Pause className="w-2.5 h-2.5" />
                                          ) : (
                                            <Play className="w-2.5 h-2.5 fill-current" />
                                          )
                                        ) : (
                                          <span className="opacity-70">@</span>
                                        )}
                                        <span className="truncate max-w-[130px]">{ref.label}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleToggleNodeEntityRef(selectedNode.id, ref)
                                        }
                                        aria-label={`Unlink ${ref.label}`}
                                        className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer"
                                      >
                                        <X className="w-2.5 h-2.5" />
                                      </button>
                                    </span>
                                  );
                                })
                              )}
                            </div>
                          </div>

                          {visualPickerOpen && (
                            <div
                              className={`rounded-lg border p-2.5 space-y-2 ${
                                darkMode
                                  ? 'bg-slate-950/70 border-slate-700'
                                  : 'bg-[#f8f9fb] border-[#e5e7eb]'
                              }`}
                            >
                              <input
                                ref={nodeFileInputRef}
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  handleUploadNodeVisual(selectedNode.id, e.target.files);
                                  e.target.value = '';
                                }}
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => nodeFileInputRef.current?.click()}
                                  className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                                    darkMode
                                      ? 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
                                      : 'border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f3f4f6]'
                                  }`}
                                >
                                  <Upload className="w-3 h-3 shrink-0" />
                                  <span>Upload shot</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const label = selectedNode.title || 'this card';
                                    handleSegmentsChange([
                                      {
                                        type: 'text',
                                        text: `Update visual for ${label} using a real game screenshot, 3D-to-2D render, or clean matching icon.`,
                                      },
                                    ]);
                                    setVisualPickerOpen(false);
                                  }}
                                  className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                                    darkMode
                                      ? 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
                                      : 'border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f3f4f6]'
                                  }`}
                                >
                                  <Sparkles className="w-3 h-3 shrink-0" />
                                  <span>Ask AI</span>
                                </button>
                              </div>
                              <div className="grid grid-cols-4 gap-1">
                                {LOOP_ICONS.map(({ key, label, Icon, lightCls, darkCls }) => {
                                  const active = selectedNode.iconKey === key;
                                  return (
                                    <button
                                      key={key}
                                      type="button"
                                      title={label}
                                      onClick={() => {
                                        updateCurrentBoard(
                                          (board) => ({
                                            ...board,
                                            nodes: board.nodes.map((n) =>
                                              n.id === selectedNode.id
                                                ? { ...n, iconKey: key }
                                                : n
                                            ),
                                          }),
                                          'change card icon'
                                        );
                                        setVisualPickerOpen(false);
                                      }}
                                      className={`flex flex-col items-center gap-0.5 p-1.5 rounded-md border text-[10px] font-medium cursor-pointer transition-colors ${
                                        active
                                          ? 'border-sky-500 ring-1 ring-sky-500/40'
                                          : darkMode
                                            ? 'border-slate-700 hover:border-slate-500'
                                            : 'border-[#e5e7eb] hover:border-[#9ca3af]'
                                      } ${darkMode ? darkCls : lightCls}`}
                                    >
                                      <Icon className="w-3.5 h-3.5" />
                                      <span>{label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {selectedOutgoingEdges.length > 0 && (
                            <div className="space-y-1">
                              <span className={`text-[10.5px] font-medium ${mutedCls}`}>
                                Outgoing arrows
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {selectedOutgoingEdges.map((edge) => {
                                  const tgt = nodes.find((n) => n.id === edge.toId);
                                  return (
                                    <span
                                      key={edge.id}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] ${
                                        darkMode
                                          ? 'border-slate-700 bg-slate-800 text-slate-200'
                                          : 'border-[#e5e7eb] bg-[#f8f9fb] text-[#374151]'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => startEditingEdge(edge)}
                                        title="Click to edit arrow label"
                                        className="truncate max-w-[140px] hover:underline cursor-pointer"
                                      >
                                        → {tgt?.title || 'Card'}
                                        {edge.label ? ` (${edge.label})` : ''}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveEdge(edge.id)}
                                        aria-label={`Remove arrow to ${tgt?.title || 'card'}`}
                                        className="opacity-65 hover:opacity-100 cursor-pointer"
                                      >
                                        <X className="w-2.5 h-2.5" />
                                      </button>
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Collapsible Editable Step Content + Manual Media + Two-Way Synced Game Bible Link */}
                          <div
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.preventDefault();
                              handleAddNodeMedia(selectedNode.id, e.dataTransfer.files);
                            }}
                            className={`rounded-lg border p-2.5 space-y-2 ${
                              darkMode
                                ? 'bg-slate-950/60 border-slate-700/90'
                                : 'bg-[#f8f9fb] border-[#e5e7eb]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setStepContentOpen((v) => !v)}
                                aria-expanded={stepContentOpen}
                                className={`inline-flex items-center gap-1 text-[11.5px] font-semibold cursor-pointer ${
                                  darkMode ? 'text-slate-100 hover:text-white' : 'text-[#111827]'
                                }`}
                              >
                                {stepContentOpen ? (
                                  <ChevronUp className="w-3.5 h-3.5 opacity-75 shrink-0" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 opacity-75 shrink-0" />
                                )}
                                <span>
                                  Inside this step
                                  {!stepContentOpen
                                    ? ` (${selectedNode.details.length + (selectedNode.media?.length ?? 0)})`
                                    : ''}
                                </span>
                              </button>
                              {(selectedNode.bibleSectionId || syncedNodeIds[selectedNode.id]) && (
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium ${
                                    darkMode
                                      ? 'bg-emerald-950/70 border border-emerald-500/40 text-emerald-300'
                                      : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                                  }`}
                                >
                                  <Check className="w-2.5 h-2.5" />
                                  <span>Synced with Bible</span>
                                </span>
                              )}
                            </div>

                            {stepContentOpen && (
                              <>
                                <textarea
                                  rows={2}
                                  value={selectedNode.summary}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    updateCurrentBoard((board) => ({
                                      ...board,
                                      nodes: board.nodes.map((n) =>
                                        n.id === selectedNode.id ? { ...n, summary: val } : n
                                      ),
                                    }));
                                  }}
                                  onBlur={() => emitBibleSync(selectedNode)}
                                  placeholder="Short summary of what happens in this step..."
                                  aria-label="Step summary"
                                  className={`w-full rounded-md border px-2 py-1 text-[11.5px] leading-snug resize-none outline-none ${
                                    darkMode
                                      ? 'bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-sky-400'
                                      : 'bg-white border-[#d1d5db] text-[#111827] placeholder:text-[#6b7280] focus:border-[#111827]'
                                  }`}
                                />

                                {selectedNode.details.length > 0 && (
                                  <ul className="space-y-1">
                                    {selectedNode.details.map((item, idx) => (
                                      <li
                                        key={`${selectedNode.id}-detail-${idx}`}
                                        className={`flex items-start gap-1.5 text-[11.5px] leading-snug ${
                                          darkMode ? 'text-slate-200' : 'text-[#374151]'
                                        }`}
                                      >
                                        <span className="mt-1.5 w-1 h-1 rounded-full bg-current opacity-55 shrink-0" />
                                        <span className="flex-1 min-w-0">{item}</span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleRemoveNodeDetail(selectedNode.id, idx)
                                          }
                                          aria-label={`Remove detail ${idx + 1}`}
                                          className="opacity-55 hover:opacity-100 cursor-pointer shrink-0 p-0.5"
                                        >
                                          <X className="w-2.5 h-2.5" />
                                        </button>
                                      </li>
                                    ))}
                                  </ul>
                                )}

                                {selectedNode.media && selectedNode.media.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {selectedNode.media.map((m) => (
                                      <div key={m.id} className="relative group/insp-media">
                                        {m.kind === 'image' ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              openMediaLightbox({
                                                src: m.src,
                                                title: m.name,
                                                subtitle: selectedNode.title || 'Story Event',
                                              })
                                            }
                                            className="w-16 h-12 rounded-md overflow-hidden border border-black/10 block cursor-zoom-in"
                                            title={`Preview ${m.name}`}
                                          >
                                            <img
                                              src={m.src}
                                              alt={m.name}
                                              className="w-full h-full object-cover"
                                            />
                                          </button>
                                        ) : (
                                          <span
                                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10.5px] max-w-[160px] ${
                                              darkMode
                                                ? 'bg-slate-800 border-slate-700 text-slate-200'
                                                : 'bg-white border-[#e5e7eb] text-[#374151]'
                                            }`}
                                          >
                                            <Paperclip className="w-3 h-3 shrink-0" />
                                            <span className="truncate">{m.name}</span>
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleRemoveNodeMedia(selectedNode.id, m.id)
                                          }
                                          aria-label={`Remove ${m.name}`}
                                          className="absolute -top-1 -right-1 p-0.5 rounded-full bg-slate-900 text-white border border-white/30 opacity-0 group-hover/insp-media:opacity-100 cursor-pointer"
                                        >
                                          <X className="w-2 h-2" />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                <div className="flex items-center gap-1.5">
                                  <input
                                    value={newDetailDraft}
                                    onChange={(e) => setNewDetailDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleAddNodeDetail(selectedNode.id);
                                      }
                                    }}
                                    placeholder="Add step detail or rule..."
                                    aria-label="Add step detail or rule"
                                    className={`flex-1 min-w-0 rounded-md border px-2 py-1 text-[11.5px] outline-none ${
                                      darkMode
                                        ? 'bg-slate-900 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-sky-400'
                                        : 'bg-white border-[#d1d5db] text-[#111827] placeholder:text-[#6b7280] focus:border-[#111827]'
                                    }`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleAddNodeDetail(selectedNode.id)}
                                    disabled={!newDetailDraft.trim()}
                                    aria-label="Add detail"
                                    className={`p-1.5 rounded-md border cursor-pointer disabled:opacity-40 shrink-0 ${
                                      darkMode
                                        ? 'bg-slate-800 border-slate-600 text-slate-100 hover:bg-slate-700'
                                        : 'bg-white border-[#d1d5db] text-[#111827] hover:bg-[#f3f4f6]'
                                    }`}
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    mediaTargetNodeIdRef.current = selectedNode.id;
                                    stepMediaInputRef.current?.click();
                                  }}
                                  className={`w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-dashed text-[11px] font-medium cursor-pointer transition-colors ${
                                    darkMode
                                      ? 'border-slate-600 bg-slate-900/70 text-slate-200 hover:border-sky-400 hover:text-white'
                                      : 'border-[#cbd5e1] bg-white text-[#374151] hover:border-[#111827] hover:text-[#111827]'
                                  }`}
                                >
                                  <Upload className="w-3 h-3 shrink-0" />
                                  <span>Add image / file (or drop / Ctrl+V)</span>
                                </button>
                              </>
                            )}
                          </div>

                          {selectedNode.bibleSectionId && (
                            <div
                              className={`rounded-lg border p-2.5 space-y-1.5 ${
                                darkMode
                                  ? 'bg-sky-950/25 border-sky-500/35'
                                  : 'bg-sky-50/70 border-sky-200'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`inline-flex items-center gap-1 text-[11px] font-semibold min-w-0 truncate ${
                                    darkMode ? 'text-sky-200' : 'text-sky-950'
                                  }`}
                                >
                                  <BookOpen className="w-3 h-3 shrink-0" />
                                  <span className="truncate">
                                    From Game Bible · {selectedNode.bibleDocTitle} /{' '}
                                    {selectedNode.bibleSectionTitle}
                                  </span>
                                </span>
                              </div>
                              {selectedNode.bibleExcerpt && (
                                <p
                                  className={`text-[11.5px] leading-snug ${
                                    darkMode ? 'text-slate-200' : 'text-[#374151]'
                                  }`}
                                >
                                  {selectedNode.bibleExcerpt}
                                </p>
                              )}
                              {onOpenBibleSection && (
                                <button
                                  type="button"
                                  onClick={() => onOpenBibleSection(selectedNode.bibleSectionId!)}
                                  className={`w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11.5px] font-medium cursor-pointer transition-colors ${
                                    darkMode
                                      ? 'bg-slate-900 border-sky-500/50 text-sky-200 hover:bg-slate-800'
                                      : 'bg-white border-sky-300 text-sky-900 hover:bg-sky-50'
                                  }`}
                                >
                                  <BookOpen className="w-3 h-3 shrink-0" />
                                  <span>Open in Bible Drawer</span>
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        selectedRule && (
                          <p className={`text-[11.5px] leading-snug ${mutedCls}`}>
                            → {selectedRule.then || 'Describe reaction...'} · Hit-Pause{' '}
                            {selectedRule.hitPauseMs}ms · Shake {selectedRule.screenShake}/12
                          </p>
                        )
                      )}

                      <div ref={promptContainerRef} className="space-y-1.5">
                        <span
                          className={`text-[12px] font-medium block ${
                            darkMode ? 'text-slate-200' : 'text-[#374151]'
                          }`}
                        >
                          Your direction
                        </span>
                        <InlineMediaPrompt
                          key={
                            activeView === 'story' && loopFeedbackOpen && !selectedNode
                              ? `loop-${activeGame}`
                              : activeView === 'story'
                                ? selectedNode?.id ?? 'story-none'
                                : selectedRule?.id ?? 'rule-none'
                          }
                          segments={activeSegments}
                          onChangeSegments={handleSegmentsChange}
                          onRemoveSegment={(removed) => revokeObjectUrl(removed.mediaUrl)}
                          onDropFiles={handleDropFiles}
                          onSubmit={handleQueueActive}
                          darkMode={darkMode}
                          minHeightClass="min-h-[96px]"
                        />
                      </div>

                      {/* Secondary actions */}
                      {activeView === 'story' && loopFeedbackOpen && !selectedNode ? null : activeView ===
                          'story' && selectedNode ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleJumpToMoment}
                              className={`flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                jumpFeedback
                                  ? darkMode
                                    ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-200'
                                    : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                  : darkMode
                                    ? 'border-slate-700 bg-slate-800/90 hover:bg-slate-800 text-slate-100'
                                    : 'border-[#e5e7eb] bg-[#f8f9fb] hover:bg-[#f3f4f6] text-[#111827]'
                              }`}
                            >
                              <CornerDownRight className="w-3 h-3 opacity-80 shrink-0" />
                              <span>
                                {jumpFeedback ? 'Jump target set (\\)' : 'Jump to moment (\\)'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleMarkMoment(selectedNode)}
                              aria-pressed={bookmarkedNodeIds.includes(selectedNode.id)}
                              title="Bookmark this moment for quick playtest jump"
                              className={`shrink-0 inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                bookmarkedNodeIds.includes(selectedNode.id)
                                  ? darkMode
                                    ? 'border-amber-500/60 bg-amber-950/60 text-amber-200'
                                    : 'border-amber-300 bg-amber-50 text-amber-900'
                                  : darkMode
                                    ? 'border-slate-700 bg-slate-800/90 hover:bg-slate-800 text-slate-200'
                                    : 'border-[#e5e7eb] bg-[#f8f9fb] hover:bg-[#f3f4f6] text-[#111827]'
                              }`}
                            >
                              <Bookmark
                                className={`w-3 h-3 shrink-0 ${
                                  bookmarkedNodeIds.includes(selectedNode.id) ? 'fill-current' : ''
                                }`}
                              />
                              <span>
                                {bookmarkedNodeIds.includes(selectedNode.id)
                                  ? 'Marked'
                                  : 'Mark moment'}
                              </span>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleStartWalkthrough(selectedNode.id)}
                            className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              playNodeId === selectedNode.id
                                ? darkMode
                                  ? 'border-emerald-500/70 bg-emerald-950/70 text-emerald-200'
                                  : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                : darkMode
                                  ? 'border-slate-700 bg-slate-800/90 hover:bg-slate-800 text-slate-100'
                                  : 'border-[#e5e7eb] bg-[#f8f9fb] hover:bg-[#f3f4f6] text-[#111827]'
                            }`}
                          >
                            <Play className="w-3 h-3 fill-current shrink-0" />
                            <span>Play from here</span>
                          </button>
                        </div>
                      ) : (
                        selectedRule && (
                          <button
                            type="button"
                            onClick={() => triggerHitVisual(selectedRule)}
                            className={`w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                              darkMode
                                ? 'border-slate-700 bg-slate-800/90 hover:bg-slate-800 text-slate-100'
                                : 'border-[#e5e7eb] bg-[#f8f9fb] hover:bg-[#f3f4f6] text-[#111827]'
                            }`}
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Preview hit</span>
                          </button>
                        )
                      )}

                      {/* Primary CTA */}
                      <button
                        type="button"
                        onClick={handleQueueActive}
                        disabled={!hasPromptContent}
                        className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg disabled:opacity-45 text-[12px] font-medium shadow-2xs transition-colors cursor-pointer whitespace-nowrap ${
                          darkMode
                            ? 'bg-white hover:bg-slate-200 text-slate-900'
                            : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                        }`}
                      >
                        {justQueued ? (
                          <>
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>Added to Review Queue</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {activeView === 'story' && loopFeedbackOpen && !selectedNode
                                ? 'Add Loop Feedback to Queue'
                                : 'Add to Review Queue'}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </aside>
                )}

                {/* Calm Dismissible Quick Tips Card */}
                {showQuickTips && (
                  <div
                    className={`rounded-xl border p-3.5 space-y-2 shrink-0 ${
                      darkMode
                        ? 'bg-slate-900/70 border-slate-800 text-slate-300'
                        : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#4b5563]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[12px] font-semibold ${
                          darkMode ? 'text-slate-100' : 'text-[#111827]'
                        }`}
                      >
                        Quick tips
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowQuickTips(false)}
                        aria-label="Dismiss quick tips"
                        title="Dismiss"
                        className={`p-0.5 rounded transition-colors cursor-pointer ${
                          darkMode
                            ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                            : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#e5e7eb]/60'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <ul className="space-y-1.5 text-[11.5px] leading-snug list-disc pl-4">
                      <li>Double-click arrow labels to rename, or right-click anywhere for actions</li>
                      <li>Hold Space+Drag or middle-click to pan · Ctrl+Wheel zooms to cursor</li>
                      <li>Press Ctrl+V to paste screenshots · Ctrl+G to group selected cards</li>
                      <li>Triage fast: A marks In Game, R focuses notes, ←/→ cycles cards</li>
                    </ul>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Shared Context Menu for Nodes, Arrows, Groups & Canvas */}
      <StudioContextMenu
        open={contextMenu.state.open}
        x={contextMenu.state.x}
        y={contextMenu.state.y}
        title={contextMenuMeta.title}
        items={contextMenuMeta.items}
        onClose={contextMenu.closeMenu}
        darkMode={darkMode}
      />
    </div>
  );
};
