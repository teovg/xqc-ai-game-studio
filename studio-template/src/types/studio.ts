// `string & {}` keeps literal autocomplete while allowing additional game ids.
// Record<GameId, T> resolves to the two literal keys plus a string index signature.
export type GameId = 'last-lantern' | 'space-hoops' | (string & {});

export type AssetOriginType =
  | 'playable-build'
  | 'live-gameplay'
  | 'scripted-capture'
  | 'offline-render'
  | 'motion-ref'
  | 'concept-art';

export interface AbDivergenceCheck {
  runA: string;
  runB: string;
  divergence: string;
  passed: boolean;
}

export interface SessionRecapData {
  lastVerifiedAction: string;
  knownIssue: string;
  nextSingleChange: string;
}

export interface GameProjectMeta {
  id: GameId;
  name: string;
  engine: string;
  tagline: string;
  status: string;
  aiSummary: string;
}

export interface KanbanStep {
  label: string;
  done: boolean;
  active?: boolean;
}

export interface KanbanTask {
  id: string;
  gameId: GameId;
  column: 'queued' | 'in_progress' | 'review' | 'done';
  title: string;
  statusBadge: string;
  statusTone: 'neutral' | 'blue' | 'amber' | 'emerald';
  agents: { name: string; role: string; pct: number }[];
  thumbnail?: string;
  userPromptQuote: string; // Exact plain-English direction xQc gave Codex
  codexReplySummary: string; // Plain-English summary of what Codex did / needs from xQc
  steps: KanbanStep[];
  originType?: AssetOriginType;
  abCheck?: AbDivergenceCheck;
  proof?: {
    beforeImage: string;
    afterImage: string;
    beforeLabel: string;
    afterLabel: string;
    metrics: string[];
    summary: string;
    originType?: AssetOriginType;
    abCheck?: AbDivergenceCheck;
  };
}

export interface OfficeWorker {
  id: string;
  name: string;
  role: string;
  room: 'ceo' | 'engineering' | 'lounge' | 'qa';
  status: 'working' | 'needs_boss' | 'idle' | 'qa';
  bubble: string;
  taskId?: string;
  xPct: number;
  yPct: number;
}

export interface ManifestCategory {
  id: string;
  gameId: GameId;
  label: string;
  tab: 'gallery' | 'sounds';
  subcategories: string[];
}

export interface CanvasZoneBookmark {
  id: string;
  label: string;
  x: number;
  y: number;
  openMarks?: number;
}

export interface GameZoneMeta {
  id: string;
  gameId: GameId;
  label: string;
  isCurrentScene?: boolean;
}

export interface InlinePromptSegment {
  type: 'text' | 'media';
  text?: string;
  mediaName?: string;
  mediaSize?: string;
  mediaUrl?: string;
  partId?: string;
  partLabel?: string;
  elementId?: string;
  elementLabel?: string;
  elementPath?: string;
}

export type EntityKind = 'character' | 'vehicle' | 'prop' | 'environment' | 'ui' | 'audio';

export interface LinkedAnimationRef {
  id: string;
  label: string;
  clipName?: string;
  sourcePath?: string;
  previewGlb?: string;
  durationSec?: number;
  frames?: number;
  cue?: string;
}

export interface LinkedSoundRef {
  id: string;
  label: string;
  kind: 'sfx' | 'voice' | 'narration' | 'music' | 'ambience';
  audioPath?: string;
  whereUsed?: string;
  purpose?: string;
  scriptLine?: string;
  version?: string;
}

export interface GalleryAssetItem {
  id: string;
  gameId: GameId;
  name: string;
  entityKind?: EntityKind;
  purpose?: string; // Plain-English "WHAT IT'S FOR"
  category: string; // Data-driven per-game category id
  subcategory?: string; // Auto sub-filter pill
  zoneIds?: string[]; // Game Zones / Levels / Scenes where this asset appears
  linkedAnimations?: LinkedAnimationRef[]; // Manifest-driven animations belonging ONLY to this entity
  linkedSounds?: LinkedSoundRef[]; // Manifest-driven SFX, voice & narration belonging ONLY to this entity
  version: string;
  status: 'approved' | 'needs_look' | 'iterating';
  freshness?: 'up_to_date' | 'updating' | 'outdated';
  source?: 'existing' | 'streamer' | 'ai';
  originType?: AssetOriginType;
  qaBadge: string; // e.g. "4/4 QA · Silhouette OK" or "1.78m · 18.4k tris"
  scaleNote?: string;
  image?: string;
  glbPath?: string; // If present, rendered live with Three.js GLTFLoader!
  rawGlbPath?: string; // Optional v1 raw comparison
  beforeImage?: string;
  afterImage?: string;
  lastPrompt: string; // What xQc asked Codex for this asset
  codexNote: string; // What Codex changed or asks xQc to check
  quickFixes?: string[]; // Legacy optional field (UI must NEVER render rigid preset tweak buttons!)
}

export interface FloatingPromptState {
  targetItemIds: string[];
  targetLabel: string;
  noteText: string;
  attachedRefImage?: string;
  attachedRefName?: string;
  canRevert?: boolean;
  revertLabel?: string;
}

export type CanvasNodeKind =
  | 'human_prompt' // Tariq-style pink handwritten card: xQc speaking directly on canvas
  | 'ai_note' // Tariq-style lavender card with sparkle: Codex responding with ideas & tradeoffs
  | 'concept_card' // Visual concept/reference/option card (can have pink selection ring or red circle markup)
  | 'sketch_to_world' // 20s flat blockout -> 1:1 painted level comparison card
  | 'roster_strip'; // Top compact cast/towers overview strip

export interface CanvasNodeData {
  id: string;
  kind: CanvasNodeKind;
  x: number;
  y: number;
  w: number;
  title?: string;
  subtitle?: string;
  body?: string;
  image?: string;
  secondaryImage?: string; // For sketch_to_world (painted result)
  secondaryLabel?: string;
  badge?: string;
  selectedByBoss?: boolean; // Pink border + "Streamer Pick"
  redCircle?: { cxPct: number; cyPct: number; rPct: number; label?: string };
  crossedOut?: boolean;
  rosterItems?: { name: string; role: string; image: string }[];
  codexActionTag?: string; // e.g. "Synced to Game Bible · Generating Level 1"
}

export interface CanvasEdgeData {
  id: string;
  from: string;
  to: string;
  label?: string;
  tone: 'human' | 'ai' | 'sync';
}

export interface StorybookSection {
  id: string;
  category: 'Pitch' | 'Locked Art Style' | 'Hero & Cast' | 'Core Loop & Towers' | 'Level 1 Map' | 'Audio & Feel';
  title: string;
  origin: 'Streamer Pick' | 'AI Pick';
  summary: string;
  linkedNodeId: string;
  thumbnail?: string;
  audioPreview?: string; // Real .mp3 path!
}

export interface SoundAssetItem {
  id: string;
  gameId: GameId;
  name: string;
  purpose: string;
  category: 'Music' | 'Combat SFX' | 'Ambience' | 'Voice Cast';
  audioPath: string;
  lufs: string; // e.g. "-14.0 LUFS · -6 dB peak"
  version: string;
  freshness: 'up_to_date' | 'updating' | 'outdated';
  whereUsed: string;
}

export interface StoryNodeMediaItem {
  id: string;
  name: string;
  src: string;
  kind: 'image' | 'video' | 'file';
}

export type StoryNodeProdStatus = 'idea' | 'building' | 'in_game';

export interface StoryEntityRef {
  id: string;
  kind: 'asset' | 'sound' | 'animation' | 'bible';
  label: string;
  previewUrl?: string;
  audioPath?: string;
}

export interface StoryGroupZone {
  id: string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tone?: 'neutral' | 'indigo' | 'amber' | 'emerald' | 'rose';
  collapsed?: boolean;
}

export interface BibleToStorySyncEntry {
  nodeId: string;
  title?: string;
  summary?: string;
  details?: string[];
  updatedAt: string;
}

export type ReviewQueueAction =
  | 'note'
  | 'revert'
  | 'rollback'
  | 'approve'
  | 'request-change'
  | 'build-step';

export interface SyncedStoryNodeEntry {
  nodeId: string;
  title: string;
  kind: string;
  summary: string;
  details: string[];
  media?: StoryNodeMediaItem[];
  bibleDocSlug?: string;
  bibleDocTitle?: string;
  bibleSectionId?: string;
  bibleSectionTitle?: string;
  prodStatus?: StoryNodeProdStatus;
  entityRefs?: StoryEntityRef[];
  updatedAt: string;
}

export interface StudioSimulationDataset {
  projects: GameProjectMeta[];
  tasks: KanbanTask[];
  officeWorkers: OfficeWorker[];
  galleryAssets: GalleryAssetItem[];
  canvasNodes: CanvasNodeData[];
  canvasEdges: CanvasEdgeData[];
  storybook: StorybookSection[];
  activeCodexPromptDraft: string;
  codexLiveReply: string;
  manifestCategories?: ManifestCategory[];
  gameZones?: GameZoneMeta[];
  canvasZones?: CanvasZoneBookmark[];
  sounds?: SoundAssetItem[];
  floatingPromptExample?: Record<GameId, FloatingPromptState>;
  inlinePromptExamples?: Record<string, InlinePromptSegment[]>;
  sessionRecap?: Record<GameId, SessionRecapData>;
}
