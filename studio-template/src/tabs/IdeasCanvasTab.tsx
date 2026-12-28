import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import {
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  FolderOpen,
  Plus,
  Sparkles,
  MousePointer2,
  Hand,
  Pencil,
  Circle,
  Square,
  ArrowUpRight,
  MapPin,
  StickyNote,
  ImagePlus,
  Lightbulb,
  Link2,
  Undo2,
  Redo2,
  Trash2,
  Maximize2,
  Minus,
  Eye,
  BookOpen,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Check,
  GripHorizontal,
  ZoomIn,
  X,
  Contrast,
  MessageSquare,
  Play,
  Pause,
  FileText,
  Film,
  Music,
  Box,
  HelpCircle,
  Copy,
  Lock,
  Unlock,
  LayoutGrid,
  GitBranch,
  ChevronDown,
  ChevronRight,
  Frame,
  PenTool,
  Grid3X3,
  Eraser,
  Clipboard,
  Trophy,
  Send,
  RotateCcw,
  Download,
  Palette,
  Flame,
  Pin,
} from 'lucide-react';
import { extractImagePalette, downloadJsonFile } from '../utils/colorPalette';
import { pinFloatingReference } from '../components/FloatingRefPin';
import { startStudioLinkDrag, useWorkspaceLinks } from '../utils/workspaceLinks';
import { playUiTick } from '../utils/uiSoundTicks';
import type {
  CanvasEdgeData,
  CanvasNodeData,
  GameId,
  GameProjectMeta,
  InlinePromptSegment,
  ReviewQueueAction,
} from '../types/studio';
import type { NormalizedStudioDataset } from '../utils/studioAdapters';
import { FloatingPromptBox, type AttachedMedia } from '../components/FloatingPromptBox';
import { openMediaLightbox } from '../components/MediaLightbox';
import { ResizeHandle } from '../components/ResizeHandle';
import { StudioContextMenu, useContextMenu, type ContextMenuItem } from '../components/StudioContextMenu';
import { useStudioHistory, isEditableTarget } from '../hooks/useStudioHistory';
import { useGlobalPaste } from '../hooks/useGlobalPaste';

type CanvasTool =
  | 'select'
  | 'pan'
  | 'connect'
  | 'section'
  | 'laser'
  | 'pencil'
  | 'circle'
  | 'rect'
  | 'arrow'
  | 'pin';

type DrawTool = 'pencil' | 'circle' | 'rect' | 'arrow' | 'pin';
type SectionTone = 'indigo' | 'rose' | 'emerald' | 'amber' | 'neutral';
type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se';

interface AnimatedSpriteConfig {
  src: string;
  frames: number;
  fps: number;
}

interface BoardNode extends CanvasNodeData {
  customKind?: 'idea_card' | 'sticky_note' | 'image_ref';
  caption?: string;
  userCreated?: boolean;
  imageFit?: 'cover' | 'contain';
  animatedSprite?: AnimatedSpriteConfig;
  mediaKind?: 'image' | 'video' | 'audio' | 'model' | 'file';
  fileSizeLabel?: string;
  isIterationPreview?: boolean;
  aiQuestions?: string[];
  aiSent?: boolean;
  locked?: boolean;
  zIndex?: number;
  h?: number;
  stamp?: '🔥' | '⭐' | '❓' | '⚠';
  humanOnly?: boolean;
  tags?: string[];
}

interface BoardEdge extends CanvasEdgeData {
  userCreated?: boolean;
}

interface CanvasStroke {
  id: string;
  kind: DrawTool;
  points: { x: number; y: number }[];
  color: string;
  pinIndex?: number;
}

interface CanvasSection {
  id: string;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tone: SectionTone;
  collapsed?: boolean;
}

interface SmartGuideLine {
  type: 'v' | 'h';
  pos: number;
  start: number;
  end: number;
  tone: 'magenta' | 'indigo';
}

type CanvasContextTarget =
  | { kind: 'background'; worldX: number; worldY: number }
  | { kind: 'card'; nodeId: string }
  | { kind: 'multi'; nodeIds: string[] }
  | { kind: 'edge'; edgeId: string }
  | { kind: 'section'; sectionId: string };

interface BoardCamera {
  pan: { x: number; y: number };
  scale: number;
}

interface CanvasBoard {
  id: string;
  name: string;
  parentBoardId?: string | null;
  nodes: BoardNode[];
  edges: BoardEdge[];
  strokes: CanvasStroke[];
  sections: CanvasSection[];
  camera?: BoardCamera;
}

interface IdeasCanvasTabProps {
  dataset: NormalizedStudioDataset;
  activeProject: GameProjectMeta;
  highlightNodeId?: string | null;
  masterMuted?: boolean;
  darkMode: boolean;
  reviewQueueCount?: number;
  queueRevision?: number;
  onAddToReviewQueue: (entry: {
    targetId?: string;
    targetName: string;
    tab: 'canvas';
    note: string;
    attachments: AttachedMedia[];
    action: ReviewQueueAction;
  }) => void;
  onCopyQueue?: () => string;
  onOpenReviewQueue?: () => void;
  onOpenGameBible?: () => void;
  pendingPinnedMedia?: { src?: string; title: string; subtitle?: string } | null;
  onConsumePinnedMedia?: () => void;
  onPromoteToBible?: (title: string, summary: string, image?: string) => void;
  onSendToStory?: (title: string, image?: string) => void;
}

const DRAW_TOOLS = new Set<CanvasTool>(['pencil', 'circle', 'rect', 'arrow', 'pin']);

const ZONE_TO_NODE_TARGET: Record<string, { gameId: GameId; nodeId: string }> = {
  'zone-pitch': { gameId: 'last-lantern', nodeId: 'n-human-1' },
  'zone-cast': { gameId: 'last-lantern', nodeId: 'n-roster' },
  'zone-level1': { gameId: 'last-lantern', nodeId: 'n-sketch' },
  'sh-zone-pitch': { gameId: 'space-hoops', nodeId: 'sh-human-1' },
  'sh-zone-roster': { gameId: 'space-hoops', nodeId: 'sh-mech' },
  'sh-zone-fixes': { gameId: 'space-hoops', nodeId: 'sh-court-sketch' },
};

const SPACE_HOOPS_LEGACY_NODE_MAP: Record<string, string> = {
  'n-human-1': 'sh-human-1',
  'n-emberfall': 'sh-arena',
  'n-roster': 'sh-roster',
  'n-human-2': 'sh-human-2',
  'n-sketch': 'sh-court-sketch',
};

function buildInitialBoards(): Record<GameId, CanvasBoard[]> {
  return {
    'last-lantern': [
      {
        id: 'll-world',
        name: '1. World & Mood',
        strokes: [],
        sections: [],
        nodes: [
          {
            id: 'n-human-1',
            kind: 'human_prompt',
            x: 24,
            y: 24,
            w: 320,
            title: 'xQc',
            body: 'I want a moody fantasy tower defense where you protect the last warm lantern from shadow swarms — show me 3 biome vibes & paint Level 1.',
          },
          {
            id: 'n-ai-1',
            kind: 'ai_note',
            x: 396,
            y: 18,
            w: 468,
            title: 'AI Readback · Biome Direction',
            body: 'My read: dark-night warmth vs cold moonlight stone is the core contrast. Pick the mood to lock for Stage 1 and cross out what feels off.',
            aiQuestions: [
              'Open Stage 1 in Emberfall firelight or warm Marigold harvest dusk?',
              'Should tower stone pads sit tighter to the road curves for clearer range reads?',
            ],
          },
          {
            id: 'n-emberfall',
            kind: 'concept_card',
            x: 24,
            y: 228,
            w: 324,
            title: 'Emberfall · Warm firelight',
            subtitle: 'Moonlit mountain pass · 90s hand-drawn cel contrast',
            caption: 'Emberfall · Warm firelight',
            image: '/assets/last-lantern/concept/01-keyframe-emberfall.png',
            selectedByBoss: true,
            redCircle: {
              cxPct: 86,
              cyPct: 48,
              rPct: 12,
              label: 'Lock this lantern glow',
            },
          },
          {
            id: 'n-marigold',
            kind: 'concept_card',
            x: 380,
            y: 228,
            w: 324,
            title: 'Marigold Vale · Harvest dusk',
            subtitle: 'Warm autumn valley · Great contrast for Stage 2',
            caption: 'Marigold Vale · Harvest dusk',
            image: '/assets/last-lantern/concept/02-marigold-vale.png',
          },
          {
            id: 'n-frostspire',
            kind: 'concept_card',
            x: 736,
            y: 228,
            w: 324,
            title: 'Frostspire · Too cold for Stage 1',
            subtitle: 'Glacial summit · Cut from opening biome',
            caption: 'Frostspire · Too cold for Stage 1',
            image: '/assets/last-lantern/concept/04-frostspire-summit.png',
            crossedOut: true,
          },
          {
            id: 'n-ai-opt-1',
            kind: 'ai_note',
            x: 24,
            y: 468,
            w: 324,
            body: 'Warm lantern pools carve vision out of dark stone. Risk: keep enemies rim-lit so dark silhouettes still pop.',
          },
          {
            id: 'n-ai-opt-2',
            kind: 'ai_note',
            x: 380,
            y: 468,
            w: 324,
            body: 'Warm autumn road reads instantly at match size. Risk: feels cozy unless night fog rolls in by wave 4.',
          },
          {
            id: 'n-ai-opt-3',
            kind: 'ai_note',
            x: 736,
            y: 468,
            w: 324,
            body: 'Snow glare flattens firelight warmth. Risk: fights the cozy lantern fantasy for Stage 1.',
          },
          {
            id: 'n-human-2',
            kind: 'human_prompt',
            x: 24,
            y: 620,
            w: 324,
            title: 'xQc',
            body: 'Love Emberfall’s warm firelight vs dark night! Lock that look and paint my 20-second Level 1 road sketch 1:1.',
          },
          {
            id: 'n-sketch',
            kind: 'sketch_to_world',
            x: 396,
            y: 604,
            w: 664,
            title: 'Level 1: Emberfall Road (20s Sketch → 1:1 Painted World)',
            subtitle: 'Road sketch, 10 tower pads, stream & keep beacon painted 1:1 into playable terrain',
            image: '/assets/last-lantern/map-blockout.webp',
            secondaryImage: '/assets/last-lantern/map-painted.webp',
            secondaryLabel: '1:1 Painted World',
            badge: 'Matched 1:1',
            codexActionTag: 'Synced to Game',
          },
          {
            id: 'n-ai-done',
            kind: 'ai_note',
            x: 24,
            y: 794,
            w: 324,
            body: 'Done: Emberfall palette locked and Level 1 road synced 1:1 to playable terrain.',
          },
        ],
        edges: [
          { id: 'll-w-e1', from: 'n-human-1', to: 'n-ai-1', tone: 'human' },
          { id: 'll-w-e2', from: 'n-ai-1', to: 'n-emberfall', tone: 'ai' },
          { id: 'll-w-e3', from: 'n-ai-1', to: 'n-marigold', tone: 'ai' },
          { id: 'll-w-e4', from: 'n-ai-1', to: 'n-frostspire', tone: 'ai' },
          { id: 'll-w-e5', from: 'n-ai-opt-1', to: 'n-human-2', tone: 'human' },
          { id: 'll-w-e6', from: 'n-human-2', to: 'n-sketch', tone: 'sync' },
          { id: 'll-w-e7', from: 'n-sketch', to: 'n-ai-done', tone: 'ai' },
        ],
      },
      {
        id: 'll-hero',
        name: '2. Hero & Enemies',
        strokes: [],
        sections: [],
        nodes: [
          {
            id: 'll-hero-human-1',
            kind: 'human_prompt',
            x: 24,
            y: 24,
            w: 320,
            title: 'xQc',
            body: 'Give Strawjack a creepy hunched scarecrow silhouette that reads cleanly on stream, and pair Lamplighter with a warm brass lantern cloak.',
          },
          {
            id: 'll-hero-ai-critique',
            kind: 'ai_note',
            x: 396,
            y: 18,
            w: 472,
            title: 'AI Critique · Cast & Motion Read',
            body: 'My read: Lamplighter’s upright warm cape contrasts fast against Strawjack’s low hunched stalk, and the 8-frame walk loop holds silhouette clarity.',
            aiQuestions: [
              'Should Strawjack’s coat hem kick wider on stride contact frames 3 & 7?',
              'Keep Lamplighter’s lantern glow warm amber or push brighter gold against night fog?',
            ],
          },
          {
            id: 'n-roster',
            kind: 'concept_card',
            x: 24,
            y: 232,
            w: 344,
            title: 'Lamplighter & Cast · Scale turnaround',
            subtitle: '1 ft to 7 ft cast lineup · Defenders & Snuffer horde',
            caption: 'Lamplighter & Cast · Scale turnaround',
            image: '/assets/last-lantern/concept/05-cast-lineup.png',
            selectedByBoss: true,
          },
          {
            id: 'll-hero-strawjack',
            kind: 'concept_card',
            x: 400,
            y: 232,
            w: 280,
            title: 'Strawjack · 1.45m Act 2 stalker',
            subtitle: 'Ragged cloak + glowing pumpkin-ember silhouette',
            caption: 'Strawjack · 1.45m Act 2 stalker',
            image: '/assets/last-lantern/cutout-strawjack.webp',
            imageFit: 'contain',
          },
          {
            id: 'll-hero-walk',
            kind: 'concept_card',
            x: 712,
            y: 232,
            w: 280,
            title: 'Strawjack · 8-Frame Walk Cycle',
            subtitle: 'Live looping 8-frame sprite strip (walk-cycle.webp)',
            caption: 'PLAYING · Walk cycle (live loop)',
            image: '/assets/last-lantern/walk-cycle.webp',
            animatedSprite: {
              src: '/assets/last-lantern/walk-cycle.webp',
              frames: 8,
              fps: 8,
            },
            selectedByBoss: true,
          },
          {
            id: 'll-hero-human-2',
            kind: 'human_prompt',
            x: 360,
            y: 512,
            w: 432,
            title: 'xQc',
            body: 'Walk loop feels super snappy! Keep that hunch on Strawjack — let’s brighten his eye embers a bit so chat spots him instantly on stream.',
          },
        ],
        edges: [
          { id: 'll-h-e1', from: 'll-hero-human-1', to: 'll-hero-ai-critique', tone: 'human' },
          { id: 'll-h-e2', from: 'll-hero-ai-critique', to: 'n-roster', tone: 'ai' },
          { id: 'll-h-e3', from: 'll-hero-ai-critique', to: 'll-hero-strawjack', tone: 'ai' },
          { id: 'll-h-e4', from: 'll-hero-ai-critique', to: 'll-hero-walk', tone: 'ai' },
          { id: 'll-h-e5', from: 'll-hero-strawjack', to: 'll-hero-human-2', tone: 'human' },
          { id: 'll-h-e6', from: 'll-hero-walk', to: 'll-hero-human-2', tone: 'human' },
        ],
      },
      {
        id: 'll-towers',
        name: '3. Towers & Combat FX',
        strokes: [],
        sections: [],
        nodes: [
          {
            id: 'll-tow-human-1',
            kind: 'human_prompt',
            x: 24,
            y: 24,
            w: 320,
            title: 'xQc',
            body: 'Show all 4 core towers scaling cleanly from Tier I → III plus weird biome-unique Tier III towers unlocked per stage.',
          },
          {
            id: 'll-tow-ai-1',
            kind: 'ai_note',
            x: 396,
            y: 18,
            w: 468,
            title: 'AI Readback · Tower Silhouettes',
            body: 'My read: Archer Roost and Bombard read distinctly at top-down zoom, while the 7 biome uniques add bold late-wave silhouettes.',
            aiQuestions: [
              'Keep Bombard’s chunky brass barrel or push muzzle flash glow wider?',
              'Should the Frost tower slow entire lanes or shatter heavy armor?',
            ],
          },
          {
            id: 'll-tow-levels',
            kind: 'concept_card',
            x: 24,
            y: 228,
            w: 336,
            title: 'Core Towers · Tiers I–III ladder',
            subtitle: 'Archer Roost, Bombard, Storm Spire & Guard Post upgrades',
            caption: 'Core Towers · Tiers I–III upgrade ladder',
            image: '/assets/last-lantern/tower-levels.webp',
            selectedByBoss: true,
          },
          {
            id: 'll-tow-unique',
            kind: 'concept_card',
            x: 392,
            y: 228,
            w: 336,
            title: 'Biome Uniques · 7 Tier III specials',
            subtitle: 'Beehive, Sun Mirror, Frost Obelisk & Orrery concepts',
            caption: 'Biome Uniques · 7 Tier III towers',
            image: '/assets/last-lantern/unique-towers.webp',
          },
          {
            id: 'll-tow-archer',
            kind: 'concept_card',
            x: 760,
            y: 228,
            w: 272,
            title: 'Archer Roost · Tier III cutout',
            subtitle: 'Warm brazier lantern rim for instant pad readability',
            caption: 'Archer Roost · Tier III firelight cutout',
            image: '/assets/last-lantern/cutout-archer.webp',
            imageFit: 'contain',
          },
          {
            id: 'll-tow-human-2',
            kind: 'human_prompt',
            x: 24,
            y: 506,
            w: 364,
            title: 'xQc',
            body: 'I like Archer + Bombard — let’s iterate on the Frost tower',
          },
          {
            id: 'll-tow-fx',
            kind: 'concept_card',
            x: 440,
            y: 492,
            w: 344,
            title: 'Combat Firelight · Pool glow pass',
            subtitle: 'Warm firelight rings pushing enemies out of night shadows',
            caption: 'Combat Firelight · Warm pool pass',
            image: '/assets/last-lantern/layers-3-firelight.webp',
          },
        ],
        edges: [
          { id: 'll-t-e1', from: 'll-tow-human-1', to: 'll-tow-ai-1', tone: 'human' },
          { id: 'll-t-e2', from: 'll-tow-ai-1', to: 'll-tow-levels', tone: 'ai' },
          { id: 'll-t-e3', from: 'll-tow-ai-1', to: 'll-tow-unique', tone: 'ai' },
          { id: 'll-t-e4', from: 'll-tow-ai-1', to: 'll-tow-archer', tone: 'ai' },
          { id: 'll-t-e5', from: 'll-tow-levels', to: 'll-tow-human-2', tone: 'human' },
          { id: 'll-t-e6', from: 'll-tow-unique', to: 'll-tow-human-2', tone: 'human' },
          { id: 'll-t-e7', from: 'll-tow-human-2', to: 'll-tow-fx', tone: 'ai' },
        ],
      },
    ],
    'space-hoops': [
      {
        id: 'sh-court',
        name: '1. Court & Arena',
        strokes: [],
        sections: [],
        nodes: [
          {
            id: 'sh-human-1',
            kind: 'human_prompt',
            x: 24,
            y: 24,
            w: 320,
            title: 'xQc',
            body: '1v1 street basketball to 11 inside an orbital cargo bay — Guard #07 vs Rook the giant mech, green release lights the ball on fire!',
          },
          {
            id: 'sh-ai-1',
            kind: 'ai_note',
            x: 396,
            y: 18,
            w: 468,
            title: 'AI Readback · Orbital Court',
            body: 'My read: locked the 3.05m regulation rim and worn cargo-bay lane paint. Pick the arena lighting pass and backboard contrast to carry into build.',
            aiQuestions: [
              'Swap clear glass backboard for a solid lit panel so the rim pops against space?',
              'Keep the plasma ball ember seams glowing constantly or ignite only on green release?',
            ],
          },
          {
            id: 'sh-arena',
            kind: 'concept_card',
            x: 24,
            y: 228,
            w: 324,
            title: 'Cargo Bay Court · Orbital lighting',
            subtitle: 'Weathered half-court paint · Crisp 3-point & key readability',
            caption: 'Cargo Bay Court · Orbital lighting',
            image: '/assets/space-hoops/court.jpg',
            selectedByBoss: true,
            redCircle: {
              cxPct: 74,
              cyPct: 42,
              rPct: 16,
              label: 'Keep lane line contrast',
            },
          },
          {
            id: 'sh-ball',
            kind: 'concept_card',
            x: 380,
            y: 228,
            w: 324,
            title: 'Plasma Ball · Green-release seams',
            subtitle: '0.24m arcade ball · Ignites on perfect shot timing',
            caption: 'Plasma Ball · Green-release ember seams',
            image: '/assets/space-hoops/ballskin_c.webp',
          },
          {
            id: 'sh-fixes-tile',
            kind: 'concept_card',
            x: 736,
            y: 228,
            w: 324,
            title: 'Solid Backboard · Rim contrast pass',
            subtitle: 'High-contrast lit backboard frame against deep space',
            caption: 'Solid Backboard · Rim contrast pass',
            image: '/assets/space-hoops/fixes.jpg',
          },
          {
            id: 'sh-human-2',
            kind: 'human_prompt',
            x: 24,
            y: 506,
            w: 324,
            title: 'xQc',
            body: 'Swap the see-through backboard for a solid lit panel so the rim pops against space, and crank up the fiery seams on green release!',
          },
          {
            id: 'sh-court-sketch',
            kind: 'sketch_to_world',
            x: 396,
            y: 492,
            w: 664,
            title: 'Orbital Arena Readability Pass (Court Layout → Solid Backboard & Props)',
            subtitle: 'Solid backboard frame + textured court props synced cleanly into playable 1v1 arena',
            image: '/assets/space-hoops/court.jpg',
            secondaryImage: '/assets/space-hoops/fixes.jpg',
            secondaryLabel: 'Solid Backboard Pass',
            badge: 'Matched 1:1',
            codexActionTag: 'Synced to Game',
          },
        ],
        edges: [
          { id: 'sh-c-e1', from: 'sh-human-1', to: 'sh-ai-1', tone: 'human' },
          { id: 'sh-c-e2', from: 'sh-ai-1', to: 'sh-arena', tone: 'ai' },
          { id: 'sh-c-e3', from: 'sh-ai-1', to: 'sh-ball', tone: 'ai' },
          { id: 'sh-c-e4', from: 'sh-ai-1', to: 'sh-fixes-tile', tone: 'ai' },
          { id: 'sh-c-e5', from: 'sh-arena', to: 'sh-human-2', tone: 'human' },
          { id: 'sh-c-e6', from: 'sh-human-2', to: 'sh-court-sketch', tone: 'sync' },
        ],
      },
      {
        id: 'sh-chars',
        name: '2. Characters & Rigs',
        strokes: [],
        sections: [],
        nodes: [
          {
            id: 'sh-chars-human-1',
            kind: 'human_prompt',
            x: 24,
            y: 24,
            w: 320,
            title: 'xQc',
            body: 'Guard #07 needs a fast streetball silhouette and Rook (Mech #21) should tower over the paint with a glowing visor.',
          },
          {
            id: 'sh-chars-ai-1',
            kind: 'ai_note',
            x: 396,
            y: 18,
            w: 468,
            title: 'AI Critique · Fighter Rigs & Contrast',
            body: 'My read: 1.86m Guard #07 vs 2.15m Mech #21 gives instant size contrast on crossovers and rim blocks across all 4 turnaround angles.',
            aiQuestions: [
              'Push Mech #21’s visor glow brighter cyan or hot amber for block telegraphing?',
              'Keep Guard #07’s jersey high-contrast white/crimson for crisp stream clarity?',
            ],
          },
          {
            id: 'sh-mech',
            kind: 'concept_card',
            x: 24,
            y: 228,
            w: 332,
            title: 'Mech #21 (Rook) · 4-view turnaround',
            subtitle: '2.15m heavy rival shot-blocker · Push visor glow for instant read',
            caption: 'Mech #21 (Rook) · 4-view turnaround',
            image: '/assets/space-hoops/mech-views.webp',
            selectedByBoss: true,
          },
          {
            id: 'sh-guard',
            kind: 'concept_card',
            x: 388,
            y: 228,
            w: 332,
            title: 'Guard #07 · 4-view turnaround',
            subtitle: '1.86m crossover & step-back baller · Clean hero silhouette',
            caption: 'Guard #07 · 4-view hero turnaround',
            image: '/assets/space-hoops/guard-views.webp',
            selectedByBoss: true,
          },
          {
            id: 'sh-roster',
            kind: 'concept_card',
            x: 752,
            y: 228,
            w: 312,
            title: 'Before / After · Rig & Arena Polish',
            subtitle: 'Lighting & court readability check with both rigs live',
            caption: 'Before / After · Rig & arena polish',
            image: '/assets/space-hoops/fixes.jpg',
          },
          {
            id: 'sh-chars-human-2',
            kind: 'human_prompt',
            x: 24,
            y: 506,
            w: 452,
            title: 'xQc',
            body: 'Guard #07 turnaround is locked — crank Rook’s visor glow up 30% so his eyes read clearly during dunk blocks!',
          },
        ],
        edges: [
          { id: 'sh-r-e1', from: 'sh-chars-human-1', to: 'sh-chars-ai-1', tone: 'human' },
          { id: 'sh-r-e2', from: 'sh-chars-ai-1', to: 'sh-mech', tone: 'ai' },
          { id: 'sh-r-e3', from: 'sh-chars-ai-1', to: 'sh-guard', tone: 'ai' },
          { id: 'sh-r-e4', from: 'sh-chars-ai-1', to: 'sh-roster', tone: 'ai' },
          { id: 'sh-r-e5', from: 'sh-mech', to: 'sh-chars-human-2', tone: 'human' },
          { id: 'sh-r-e6', from: 'sh-guard', to: 'sh-chars-human-2', tone: 'human' },
        ],
      },
    ],
  };
}

function estimateNodeHeight(node: BoardNode): number {
  if (typeof node.h === 'number' && node.h > 40) return node.h;
  if (node.customKind === 'sticky_note') return 148;
  if (node.customKind === 'idea_card') return 154;
  if (node.customKind === 'image_ref') return Math.round(node.w * 0.625) + 34;
  switch (node.kind) {
    case 'human_prompt': {
      const len = (node.body || '').length;
      return Math.max(114, Math.min(200, 82 + Math.ceil(len / 34) * 20));
    }
    case 'ai_note': {
      const qCount = node.aiQuestions?.length ?? 0;
      if (qCount === 0) {
        return Math.max(88, 44 + Math.ceil((node.body || '').length / 42) * 18);
      }
      return 118 + qCount * 32;
    }
    case 'roster_strip':
      return 146;
    case 'concept_card':
      return Math.round(node.w * 0.625) + 32;
    case 'sketch_to_world':
      return Math.round((node.w / 2) * 0.625) + 84;
    default:
      return 160;
  }
}

function getNodeDisplayName(node: BoardNode): string {
  if (node.customKind === 'sticky_note' || node.kind === 'human_prompt') {
    const snippet = (node.body || '').trim().slice(0, 36);
    return snippet ? `Note "${snippet}"` : 'Pink Note';
  }
  if (node.customKind === 'image_ref') {
    const cap = (node.caption || '').trim();
    return cap ? `${cap} (${node.title || 'media'})` : node.title || 'Media Ref';
  }
  if (node.customKind === 'idea_card') {
    return `Idea "${(node.title || 'Untitled Idea').trim()}"`;
  }
  return node.caption || node.title || node.id;
}

function isNodeInsideSection(node: BoardNode, sec: CanvasSection): boolean {
  const cx = node.x + node.w / 2;
  const cy = node.y + estimateNodeHeight(node) / 2;
  return cx >= sec.x && cx <= sec.x + sec.w && cy >= sec.y && cy <= sec.y + sec.h;
}

const SECTION_TONE_ORDER: SectionTone[] = ['indigo', 'rose', 'emerald', 'amber', 'neutral'];

function getSectionToneClasses(tone: SectionTone, darkMode: boolean): {
  box: string;
  header: string;
  dot: string;
} {
  switch (tone) {
    case 'rose':
      return {
        box: darkMode
          ? 'bg-rose-950/20 border-rose-500/45'
          : 'bg-rose-50/45 border-rose-300/90',
        header: darkMode
          ? 'bg-rose-950/75 text-rose-100 border-rose-500/40'
          : 'bg-rose-100/90 text-rose-900 border-rose-200',
        dot: 'bg-rose-500',
      };
    case 'emerald':
      return {
        box: darkMode
          ? 'bg-emerald-950/20 border-emerald-500/45'
          : 'bg-emerald-50/45 border-emerald-300/90',
        header: darkMode
          ? 'bg-emerald-950/75 text-emerald-100 border-emerald-500/40'
          : 'bg-emerald-100/90 text-emerald-900 border-emerald-200',
        dot: 'bg-emerald-500',
      };
    case 'amber':
      return {
        box: darkMode
          ? 'bg-amber-950/20 border-amber-500/45'
          : 'bg-amber-50/45 border-amber-300/90',
        header: darkMode
          ? 'bg-amber-950/75 text-amber-100 border-amber-500/40'
          : 'bg-amber-100/90 text-amber-900 border-amber-200',
        dot: 'bg-amber-500',
      };
    case 'neutral':
      return {
        box: darkMode
          ? 'bg-slate-900/35 border-slate-600/60'
          : 'bg-stone-200/35 border-stone-400/70',
        header: darkMode
          ? 'bg-slate-800/90 text-slate-100 border-slate-700'
          : 'bg-stone-200/90 text-stone-800 border-stone-300',
        dot: 'bg-slate-500',
      };
    case 'indigo':
    default:
      return {
        box: darkMode
          ? 'bg-indigo-950/25 border-indigo-400/45'
          : 'bg-[#eef0ff]/50 border-[#b8bdf8]',
        header: darkMode
          ? 'bg-indigo-950/80 text-indigo-100 border-indigo-400/40'
          : 'bg-[#e5e8ff]/95 text-[#2e3192] border-[#c8cdfa]',
        dot: 'bg-[#5b5fc7]',
      };
  }
}

type AlignIconKind =
  | 'left'
  | 'center'
  | 'right'
  | 'top'
  | 'middle'
  | 'bottom'
  | 'distH'
  | 'distV';

const AlignIcon: React.FC<{ kind: AlignIconKind }> = ({ kind }) => {
  switch (kind) {
    case 'left':
      return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
          <rect x="2" y="2" width="1.6" height="12" rx="0.8" />
          <rect x="5" y="4" width="9" height="3" rx="1" />
          <rect x="5" y="9" width="6" height="3" rx="1" />
        </svg>
      );
    case 'center':
      return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
          <rect x="7.2" y="2" width="1.6" height="12" rx="0.8" />
          <rect x="3" y="4" width="10" height="3" rx="1" />
          <rect x="4.5" y="9" width="7" height="3" rx="1" />
        </svg>
      );
    case 'right':
      return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
          <rect x="12.4" y="2" width="1.6" height="12" rx="0.8" />
          <rect x="2" y="4" width="9" height="3" rx="1" />
          <rect x="5" y="9" width="6" height="3" rx="1" />
        </svg>
      );
    case 'top':
      return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
          <rect x="2" y="2" width="12" height="1.6" rx="0.8" />
          <rect x="4" y="5" width="3" height="9" rx="1" />
          <rect x="9" y="5" width="3" height="6" rx="1" />
        </svg>
      );
    case 'middle':
      return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
          <rect x="2" y="7.2" width="12" height="1.6" rx="0.8" />
          <rect x="4" y="3" width="3" height="10" rx="1" />
          <rect x="9" y="4.5" width="3" height="7" rx="1" />
        </svg>
      );
    case 'bottom':
      return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
          <rect x="2" y="12.4" width="12" height="1.6" rx="0.8" />
          <rect x="4" y="2" width="3" height="9" rx="1" />
          <rect x="9" y="5" width="3" height="6" rx="1" />
        </svg>
      );
    case 'distH':
      return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
          <rect x="2" y="2" width="1.5" height="12" rx="0.7" />
          <rect x="12.5" y="2" width="1.5" height="12" rx="0.7" />
          <rect x="6" y="4" width="4" height="8" rx="1" />
        </svg>
      );
    case 'distV':
      return (
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
          <rect x="2" y="2" width="12" height="1.5" rx="0.7" />
          <rect x="2" y="12.5" width="12" height="1.5" rx="0.7" />
          <rect x="4" y="6" width="8" height="4" rx="1" />
        </svg>
      );
  }
};

const SKETCH_BRUSHES = [
  { id: 'path', label: 'Path', color: '#d97706', hint: 'Road / lane' },
  { id: 'water', label: 'Water', color: '#0284c7', hint: 'River / moat' },
  { id: 'spawn', label: 'Spawn', color: '#dc2626', hint: 'Enemy entry' },
  { id: 'build', label: 'Build Spot', color: '#16a34a', hint: 'Tower / prop pad' },
  { id: 'goal', label: 'Boss/Goal', color: '#9333ea', hint: 'Keep / objective' },
] as const;

const SKETCH_BG_COLOR = '#1e293b';

// Isolated paintable "Sketch a Level" HTML5 canvas modal
const SketchLevelModal: React.FC<{
  open: boolean;
  darkMode: boolean;
  defaultTitle: string;
  onClose: () => void;
  onSubmit: (payload: { title: string; dataUrl: string; summary: string }) => void;
}> = ({ open, darkMode, defaultTitle, onClose, onSubmit }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef<boolean>(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const snapshotsRef = useRef<ImageData[]>([]);
  const [title, setTitle] = useState<string>(defaultTitle);
  const [brushId, setBrushId] = useState<string>('path');
  const [erasing, setErasing] = useState<boolean>(false);
  const [brushSize, setBrushSize] = useState<number>(22);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [undoCount, setUndoCount] = useState<number>(0);

  const activeBrush = useMemo(
    () => SKETCH_BRUSHES.find((b) => b.id === brushId) ?? SKETCH_BRUSHES[0],
    [brushId]
  );

  const fillBaseTerrain = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.save();
    ctx.fillStyle = SKETCH_BG_COLOR;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }, []);

  useEffect(() => {
    if (!open) return;
    setTitle(defaultTitle);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    fillBaseTerrain(ctx, canvas.width, canvas.height);
    snapshotsRef.current = [];
    setUndoCount(0);
  }, [open, defaultTitle, fillBaseTerrain]);

  const pushSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    snapshotsRef.current = [...snapshotsRef.current.slice(-29), img];
    setUndoCount(snapshotsRef.current.length);
  }, []);

  const handleUndoStroke = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || snapshotsRef.current.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const prev = snapshotsRef.current[snapshotsRef.current.length - 1];
    snapshotsRef.current = snapshotsRef.current.slice(0, -1);
    ctx.putImageData(prev, 0, 0);
    setUndoCount(snapshotsRef.current.length);
  }, []);

  const handleClearCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    pushSnapshot();
    fillBaseTerrain(ctx, canvas.width, canvas.height);
  }, [fillBaseTerrain, pushSnapshot]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !isEditableTarget(e.target)) {
        e.preventDefault();
        e.stopPropagation();
        handleUndoStroke();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose, handleUndoStroke]);

  if (!open) return null;

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  };

  const strokePointsRef = useRef<{ x: number; y: number }[]>([]);
  const holdTimerRef = useRef<number | null>(null);
  const [quickShapeToast, setQuickShapeToast] = useState<string | null>(null);

  const snapQuickShape = useCallback(() => {
    const pts = strokePointsRef.current;
    const canvas = canvasRef.current;
    const snap = snapshotsRef.current[snapshotsRef.current.length - 1];
    if (!canvas || !snap || pts.length < 8) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const first = pts[0];
    const last = pts[pts.length - 1];
    const distEnd = Math.hypot(last.x - first.x, last.y - first.y);
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const bw = maxX - minX;
    const bh = maxY - minY;
    if (bw < 18 && bh < 18) return;

    ctx.putImageData(snap, 0, 0);
    const strokeColor = erasing ? SKETCH_BG_COLOR : activeBrush.color;
    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    let label = 'Straight Line';
    if (distEnd < Math.max(42, Math.hypot(bw, bh) * 0.28) && bw > 24 && bh > 24) {
      // Closed loop -> smooth ellipse / circle
      ctx.beginPath();
      ctx.ellipse((minX + maxX) / 2, (minY + maxY) / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      label = 'QuickShape Circle';
    } else {
      // Open path -> razor-straight line
      ctx.beginPath();
      ctx.moveTo(first.x, first.y);
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }
    ctx.restore();
    playUiTick('snap');
    setQuickShapeToast(`Procreate QuickShape · ${label}`);
    window.setTimeout(() => setQuickShapeToast(null), 1600);
  }, [erasing, activeBrush.color, brushSize]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    pushSnapshot();
    const pt = getCanvasPoint(e);
    drawingRef.current = true;
    lastPtRef.current = pt;
    strokePointsRef.current = [pt];
    if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);

    const strokeColor = erasing ? SKETCH_BG_COLOR : activeBrush.color;
    ctx.save();
    ctx.fillStyle = strokeColor;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, brushSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPtRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    const strokeColor = erasing ? SKETCH_BG_COLOR : activeBrush.color;

    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.restore();

    strokePointsRef.current.push(pt);
    lastPtRef.current = pt;

    // Hold-to-Straighten: pause pointer 360ms at stroke end to snap clean line/circle
    if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      if (drawingRef.current) snapQuickShape();
    }, 360);
  };

  const handlePointerUp = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    drawingRef.current = false;
    lastPtRef.current = null;
    strokePointsRef.current = [];
  };

  const handleExportToAi = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const cleanTitle = title.trim() || defaultTitle;
    onSubmit({
      title: cleanTitle,
      dataUrl,
      summary: 'Flat color blockout (Path, Water, Spawn, Build Spot, Boss/Goal) queued for 1:1 3D level paint.',
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sketch-level-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[920px] rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
          darkMode
            ? 'bg-slate-900 border-slate-700 text-slate-100'
            : 'bg-white border-[#dedbd2] text-[#1c1917]'
        }`}
      >
        {/* Header */}
        <div
          className={`px-4 py-3 border-b flex items-center justify-between gap-3 ${
            darkMode ? 'bg-slate-950 border-slate-800' : 'bg-[#faf9f5] border-[#eae7df]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <PenTool className={`w-4 h-4 shrink-0 ${darkMode ? 'text-indigo-300' : 'text-[#5b5fc7]'}`} />
            <h2 id="sketch-level-modal-title" className="text-[14px] font-semibold whitespace-nowrap">
              Sketch a Level
            </h2>
            {quickShapeToast && (
              <span className="px-2 py-0.5 rounded-full bg-indigo-500 text-white text-[11px] font-semibold">
                {quickShapeToast}
              </span>
            )}
            <span className="hidden md:inline text-[11px] opacity-65">
              Hold 0.35s at end of stroke to QuickShape straighten
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Level sketch title..."
              aria-label="Level sketch title"
              className={`ml-2 flex-1 max-w-[340px] px-2.5 py-1 rounded-lg border text-[12.5px] font-medium outline-none transition-colors ${
                darkMode
                  ? 'bg-slate-900 border-slate-700 text-white focus:border-indigo-400'
                  : 'bg-white border-[#dcd8cd] text-stone-900 focus:border-[#5b5fc7]'
              }`}
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Sketch a Level"
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              darkMode
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-stone-500 hover:text-stone-900 hover:bg-stone-200/70'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Brushes & Controls Bar */}
        <div
          className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-3 ${
            darkMode ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-[#ece9e1]'
          }`}
        >
          {/* 5 Flat Color Brushes + Terrain Eraser */}
          <div className="flex flex-wrap items-center gap-1.5">
            {SKETCH_BRUSHES.map((brush) => {
              const active = !erasing && brushId === brush.id;
              return (
                <button
                  key={brush.id}
                  type="button"
                  onClick={() => {
                    setErasing(false);
                    setBrushId(brush.id);
                  }}
                  title={`${brush.label} — ${brush.hint}`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                    active
                      ? darkMode
                        ? 'bg-slate-800 border-white text-white shadow-xs'
                        : 'bg-stone-900 border-stone-900 text-white shadow-xs'
                      : darkMode
                      ? 'bg-slate-950/60 border-slate-700 text-slate-200 hover:bg-slate-800'
                      : 'bg-[#faf9f5] border-[#e2dfd6] text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0 border border-white/60"
                    style={{ backgroundColor: brush.color }}
                  />
                  <span>{brush.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setErasing((v) => !v)}
              title="Erase back to flat terrain"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                erasing
                  ? 'bg-rose-600 border-rose-600 text-white'
                  : darkMode
                  ? 'bg-slate-950/60 border-slate-700 text-slate-300 hover:bg-slate-800'
                  : 'bg-[#faf9f5] border-[#e2dfd6] text-stone-600 hover:bg-stone-100'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Erase</span>
            </button>
          </div>

          {/* Brush Size + Grid + Undo/Clear */}
          <div className="flex items-center gap-2.5">
            <label className="flex items-center gap-2 text-[11.5px] font-medium">
              <span className={darkMode ? 'text-slate-300' : 'text-stone-600'}>Size</span>
              <input
                type="range"
                min={6}
                max={48}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-20 accent-[#5b5fc7] cursor-pointer"
              />
              <span className="w-7 text-right tabular-nums text-[11px] opacity-80">
                {brushSize}px
              </span>
            </label>

            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              title="Toggle optional gameplay grid overlay"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${
                showGrid
                  ? 'bg-[#5b5fc7] border-[#5b5fc7] text-white'
                  : darkMode
                  ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  : 'border-[#dcd8cd] text-stone-600 hover:bg-stone-100'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              <span>Grid</span>
            </button>

            <button
              type="button"
              onClick={handleUndoStroke}
              disabled={undoCount === 0}
              title="Undo last stroke (Ctrl+Z)"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11.5px] font-medium transition-colors ${
                undoCount === 0
                  ? 'opacity-40 cursor-not-allowed border-transparent'
                  : darkMode
                  ? 'border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer'
                  : 'border-[#dcd8cd] text-stone-700 hover:bg-stone-100 cursor-pointer'
              }`}
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>

            <button
              type="button"
              onClick={handleClearCanvas}
              title="Clear entire sketch"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${
                darkMode
                  ? 'border-slate-700 text-rose-300 hover:bg-rose-950/60'
                  : 'border-[#dcd8cd] text-rose-600 hover:bg-rose-50'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* Paintable HTML5 Canvas Stage */}
        <div className="p-4 bg-slate-950/90 flex items-center justify-center">
          <div className="relative w-full max-w-[800px] aspect-[16/10] rounded-xl overflow-hidden border border-slate-700 shadow-inner">
            <canvas
              ref={canvasRef}
              width={800}
              height={500}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="w-full h-full block touch-none cursor-crosshair"
            />
            {showGrid && (
              <svg
                viewBox="0 0 800 500"
                className="absolute inset-0 w-full h-full pointer-events-none"
                aria-hidden="true"
              >
                {Array.from({ length: 15 }, (_, i) => (
                  <line
                    key={`v-${i}`}
                    x1={(i + 1) * 50}
                    y1={0}
                    x2={(i + 1) * 50}
                    y2={500}
                    stroke="#ffffff"
                    strokeOpacity={0.12}
                    strokeWidth={1}
                  />
                ))}
                {Array.from({ length: 9 }, (_, i) => (
                  <line
                    key={`h-${i}`}
                    x1={0}
                    y1={(i + 1) * 50}
                    x2={800}
                    y2={(i + 1) * 50}
                    stroke="#ffffff"
                    strokeOpacity={0.12}
                    strokeWidth={1}
                  />
                ))}
                <text x={14} y={24} fill="#ffffff" fillOpacity={0.45} fontSize={11} fontWeight={600}>
                  16×10 GAMEPLAY GRID
                </text>
              </svg>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          className={`px-4 py-3 border-t flex flex-wrap items-center justify-between gap-3 ${
            darkMode ? 'bg-slate-950 border-slate-800' : 'bg-[#faf9f5] border-[#eae7df]'
          }`}
        >
          <p className={`text-[12px] ${darkMode ? 'text-slate-400' : 'text-stone-600'}`}>
            Paint roads, water, spawns, tower pads & goal in 20 seconds — AI keeps your layout 1:1.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`px-3 py-1.5 rounded-xl border text-[12.5px] font-medium transition-colors cursor-pointer ${
                darkMode
                  ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                  : 'border-[#dcd8cd] text-stone-700 hover:bg-stone-100'
              }`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleExportToAi}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#5b5fc7] hover:bg-[#4c50b5] text-white text-[12.5px] font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Turn sketch into 3D level → AI</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

function classifyDroppedFile(file: File): 'image' | 'video' | 'audio' | 'model' | 'file' {
  const name = file.name.toLowerCase();
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|avif)$/.test(name)) {
    return 'image';
  }
  if (file.type.startsWith('video/') || /\.(mp4|webm|mov)$/.test(name)) {
    return 'video';
  }
  if (file.type.startsWith('audio/') || /\.(wav|mp3|ogg|m4a)$/.test(name)) {
    return 'audio';
  }
  if (/\.(glb|gltf|fbx|obj)$/.test(name)) {
    return 'model';
  }
  return 'file';
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Isolated live animated 8-frame sprite player so 8 FPS ticks never re-render the entire canvas
const AnimatedSpriteStage: React.FC<{
  config: AnimatedSpriteConfig;
  title: string;
  silhouetteMode: boolean;
  crossedOut?: boolean;
  darkMode: boolean;
  onDoubleClick: (e: React.MouseEvent) => void;
}> = ({ config, title, silhouetteMode, crossedOut, darkMode, onDoubleClick }) => {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (!playing) return;
    const intervalMs = Math.max(60, Math.round(1000 / config.fps));
    const timer = window.setInterval(() => {
      setFrame((f) => (f + 1) % config.frames);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [playing, config.fps, config.frames]);

  return (
    <div
      onDoubleClick={onDoubleClick}
      className={`relative w-full aspect-[16/10] overflow-hidden flex items-center justify-center ${
        darkMode
          ? 'bg-[radial-gradient(circle_at_50%_42%,#242c3e_0%,#111827_72%,#0b101b_100%)]'
          : 'bg-[radial-gradient(circle_at_50%_42%,#fdfbf7_0%,#f2efe7_68%,#e7e2d6_100%)]'
      }`}
    >
      {/* Subtle ground shadow */}
      <div
        className={`absolute bottom-[13%] w-[78px] h-[14px] rounded-full blur-[3px] pointer-events-none ${
          darkMode ? 'bg-black/65' : 'bg-stone-900/20'
        }`}
      />

      {/* Exact 166:207 single-frame aperture cycling through the 8-column walk-cycle.webp strip */}
      <div className="relative h-[86%] aspect-[166/207] overflow-hidden">
        <img
          src={config.src}
          alt={title}
          draggable={false}
          style={{
            width: `${config.frames * 100}%`,
            height: '100%',
            maxWidth: 'none',
            transform: `translateX(-${(frame * 100) / config.frames}%)`,
          }}
          className={`object-fill select-none ${
            crossedOut
              ? 'grayscale-[50%] opacity-60'
              : silhouetteMode
              ? 'brightness-0 contrast-200'
              : ''
          }`}
        />
      </div>

      {/* Live Playing / Pause micro-pill */}
      <button
        type="button"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setPlaying((p) => !p);
        }}
        title={playing ? 'Pause sprite loop' : 'Resume sprite loop'}
        aria-label={playing ? 'Pause walk cycle animation' : 'Play walk cycle animation'}
        className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-950/75 hover:bg-slate-950/90 text-white text-[10px] font-medium backdrop-blur-xs cursor-pointer transition-colors"
      >
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            playing ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
          }`}
        />
        {playing ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
        <span className="tabular-nums">
          {playing ? 'PLAYING' : 'PAUSED'} · F{frame + 1}/{config.frames}
        </span>
      </button>
    </div>
  );
};

export const IdeasCanvasTab: React.FC<IdeasCanvasTabProps> = ({
  activeProject,
  highlightNodeId,
  darkMode,
  onAddToReviewQueue,
  onOpenReviewQueue,
  onOpenGameBible,
  pendingPinnedMedia,
  onConsumePinnedMedia,
  onPromoteToBible,
  onSendToStory,
}) => {
  const gameId: GameId = activeProject.id;
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const minimapSvgRef = useRef<SVGSVGElement | null>(null);

  // Subtle status / undo toast banner
  const [toast, setToast] = useState<{ msg: string; undoable?: boolean } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string, undoable = false) => {
    setToast({ msg, undoable });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), undoable ? 4500 : 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Per-game isolated multi-board state managed by useStudioHistory (Undo/Redo across all mutations)
  const initialBoards = useMemo(() => buildInitialBoards(), []);
  const history = useStudioHistory<Record<GameId, CanvasBoard[]>>(initialBoards, {
    scopeId: 'ideas-canvas',
    maxSteps: 60,
    onUndoToast: (label) => showToast(`Undid ${label}`),
    onRedoToast: (label) => showToast(`Redid ${label}`),
  });
  const boardsByGame = history.state;
  const setBoardsLive = history.setState;
  const commitBoards = history.commit;
  const latestBoardsRef = useRef<Record<GameId, CanvasBoard[]>>(boardsByGame);
  latestBoardsRef.current = boardsByGame;

  const [activeBoardIdByGame, setActiveBoardIdByGame] = useState<Record<GameId, string>>({
    'last-lantern': 'll-world',
    'space-hoops': 'sh-court',
  });

  // Collapsible & Resizable Left Sidebar state
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [sidebarWidth, setSidebarWidth] = useState<number>(232);
  const [showThariqModal, setShowThariqModal] = useState<boolean>(false);
  const [showSketchModal, setShowSketchModal] = useState<boolean>(false);
  const [sidebarSearch, setSidebarSearch] = useState<string>('');
  const [creatingBoard, setCreatingBoard] = useState<boolean>(false);
  const [parentBoardIdForNew, setParentBoardIdForNew] = useState<string | null>(null);
  const [newBoardName, setNewBoardName] = useState<string>('');
  const [renamingBoardId, setRenamingBoardId] = useState<string | null>(null);
  const [renameBoardDraft, setRenameBoardDraft] = useState<string>('');
  const lastDeletedBoardIdRef = useRef<string | null>(null);

  const gameBoards = boardsByGame[gameId] ?? boardsByGame['last-lantern'];
  const activeBoardId =
    activeBoardIdByGame[gameId] && gameBoards.some((b) => b.id === activeBoardIdByGame[gameId])
      ? activeBoardIdByGame[gameId]
      : gameBoards[0]?.id || '';
  const currentBoard = useMemo(
    () => gameBoards.find((b) => b.id === activeBoardId) ?? gameBoards[0],
    [gameBoards, activeBoardId]
  );

  const nodes = currentBoard.nodes;
  const edges = currentBoard.edges;
  const strokes = currentBoard.strokes;
  const sections = currentBoard.sections ?? [];

  const updateCurrentBoardLive = useCallback(
    (updater: (prev: CanvasBoard) => CanvasBoard) => {
      setBoardsLive((prev) => {
        const list = prev[gameId] ?? [];
        const next: Record<GameId, CanvasBoard[]> = {
          ...prev,
          [gameId]: list.map((b) => (b.id === activeBoardId ? updater(b) : b)),
        };
        latestBoardsRef.current = next;
        return next;
      });
    },
    [gameId, activeBoardId, setBoardsLive]
  );

  const commitCurrentBoard = useCallback(
    (updater: (prev: CanvasBoard) => CanvasBoard, label: string) => {
      commitBoards((prev) => {
        const list = prev[gameId] ?? [];
        const next: Record<GameId, CanvasBoard[]> = {
          ...prev,
          [gameId]: list.map((b) => (b.id === activeBoardId ? updater(b) : b)),
        };
        latestBoardsRef.current = next;
        return next;
      }, label);
    },
    [gameId, activeBoardId, commitBoards]
  );

  const commitGestureDelta = useCallback(
    (origin: Record<GameId, CanvasBoard[]> | null, label: string) => {
      if (!origin) return;
      const finalState = latestBoardsRef.current;
      if (Object.is(origin, finalState)) return;
      setBoardsLive(origin);
      commitBoards(finalState, label);
      latestBoardsRef.current = finalState;
    },
    [setBoardsLive, commitBoards]
  );

  const setNodes = useCallback(
    (updater: BoardNode[] | ((prev: BoardNode[]) => BoardNode[]), commitLabel?: string) => {
      const fn = (prev: CanvasBoard): CanvasBoard => ({
        ...prev,
        nodes: typeof updater === 'function' ? updater(prev.nodes) : updater,
      });
      if (commitLabel) {
        commitCurrentBoard(fn, commitLabel);
      } else {
        updateCurrentBoardLive(fn);
      }
    },
    [commitCurrentBoard, updateCurrentBoardLive]
  );

  const setEdges = useCallback(
    (updater: BoardEdge[] | ((prev: BoardEdge[]) => BoardEdge[]), commitLabel?: string) => {
      const fn = (prev: CanvasBoard): CanvasBoard => ({
        ...prev,
        edges: typeof updater === 'function' ? updater(prev.edges) : updater,
      });
      if (commitLabel) {
        commitCurrentBoard(fn, commitLabel);
      } else {
        updateCurrentBoardLive(fn);
      }
    },
    [commitCurrentBoard, updateCurrentBoardLive]
  );

  const setStrokes = useCallback(
    (updater: CanvasStroke[] | ((prev: CanvasStroke[]) => CanvasStroke[]), commitLabel?: string) => {
      const fn = (prev: CanvasBoard): CanvasBoard => ({
        ...prev,
        strokes: typeof updater === 'function' ? updater(prev.strokes) : updater,
      });
      if (commitLabel) {
        commitCurrentBoard(fn, commitLabel);
      } else {
        updateCurrentBoardLive(fn);
      }
    },
    [commitCurrentBoard, updateCurrentBoardLive]
  );

  const setSections = useCallback(
    (
      updater: CanvasSection[] | ((prev: CanvasSection[]) => CanvasSection[]),
      commitLabel?: string
    ) => {
      const fn = (prev: CanvasBoard): CanvasBoard => ({
        ...prev,
        sections: typeof updater === 'function' ? updater(prev.sections ?? []) : updater,
      });
      if (commitLabel) {
        commitCurrentBoard(fn, commitLabel);
      } else {
        updateCurrentBoardLive(fn);
      }
    },
    [commitCurrentBoard, updateCurrentBoardLive]
  );

  const contextMenu = useContextMenu<CanvasContextTarget>();

  const { links: workspaceLinks } = useWorkspaceLinks(activeProject.id);
  const [presentMode, setPresentMode] = useState<boolean>(false);
  const [presentIdx, setPresentIdx] = useState<number>(0);
  const [activeTool, setActiveTool] = useState<CanvasTool>('select');
  const isDrawingToolActive = DRAW_TOOLS.has(activeTool);
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [showPromptBox, setShowPromptBox] = useState<boolean>(false);
  const [showGameplayOverlay, setShowGameplayOverlay] = useState<boolean>(false);
  const [silhouetteMode, setSilhouetteMode] = useState<boolean>(false);
  const [valueCheckMode, setValueCheckMode] = useState<boolean>(false);
  const [laserTrail, setLaserTrail] = useState<{ x: number; y: number }[]>([]);
  const [laserFading, setLaserFading] = useState<boolean>(false);
  const laserActiveRef = useRef<boolean>(false);
  const laserTimerRef = useRef<number | null>(null);
  const [cardPalettes, setCardPalettes] = useState<Record<string, string[]>>({});
  const [copiedSwatchHex, setCopiedSwatchHex] = useState<string | null>(null);
  const [spacePressed, setSpacePressed] = useState<boolean>(false);
  const [isFileDragOver, setIsFileDragOver] = useState<boolean>(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [autoFocusNodeId, setAutoFocusNodeId] = useState<string | null>(null);
  const [smartGuides, setSmartGuides] = useState<SmartGuideLine[]>([]);

  // Connect mode state
  const [connectingFromId, setConnectingFromId] = useState<string | null>(null);
  const [connectCursorWorld, setConnectCursorWorld] = useState<{ x: number; y: number } | null>(
    null
  );
  const [editingEdgeId, setEditingEdgeId] = useState<string | null>(null);

  // Marquee multi-select box & Section Draw box (world coordinates)
  const [marqueeBox, setMarqueeBox] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const marqueeStartRef = useRef<{ x: number; y: number } | null>(null);

  const [sectionDrawBox, setSectionDrawBox] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const sectionDrawStartRef = useRef<{ x: number; y: number } | null>(null);

  // Dragging cards freely (with pre-drag snapshot for 1-step Undo, Alt+Drag clone, Shift axis lock & Smart Guides)
  const nodeDragRef = useRef<{
    ids: string[];
    startClientX: number;
    startClientY: number;
    origins: Record<string, { x: number; y: number }>;
    moved: boolean;
    preDragBoards: Record<GameId, CanvasBoard[]>;
    isAltClone: boolean;
  } | null>(null);

  // Corner resizing selected card
  const cardResizeRef = useRef<{
    nodeId: string;
    corner: ResizeCorner;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    moved: boolean;
    preResizeBoards: Record<GameId, CanvasBoard[]>;
  } | null>(null);

  // Dragging / Resizing a Section frame
  const sectionDragRef = useRef<{
    sectionId: string;
    startClientX: number;
    startClientY: number;
    origSec: { x: number; y: number };
    memberOrigins: Record<string, { x: number; y: number }>;
    moved: boolean;
    preDragBoards: Record<GameId, CanvasBoard[]>;
  } | null>(null);

  const sectionResizeRef = useRef<{
    sectionId: string;
    startClientX: number;
    startClientY: number;
    origW: number;
    origH: number;
    moved: boolean;
    preResizeBoards: Record<GameId, CanvasBoard[]>;
  } | null>(null);

  // Text edit origin snapshot (commits inline text edits cleanly on blur)
  const textEditOriginRef = useRef<{
    boards: Record<GameId, CanvasBoard[]>;
    label: string;
  } | null>(null);

  const beginTextEdit = useCallback((label: string) => {
    if (!textEditOriginRef.current) {
      textEditOriginRef.current = { boards: latestBoardsRef.current, label };
    }
  }, []);

  const endTextEdit = useCallback(() => {
    const origin = textEditOriginRef.current;
    textEditOriginRef.current = null;
    if (origin) {
      commitGestureDelta(origin.boards, origin.label);
    }
  }, [commitGestureDelta]);

  // Internal clipboard for Copy/Paste of canvas cards
  const copiedNodesRef = useRef<BoardNode[]>([]);

  // Drawing stroke ref + pre-stroke history snapshot
  const activeStrokeIdRef = useRef<string | null>(null);
  const strokeOriginRef = useRef<Record<GameId, CanvasBoard[]> | null>(null);

  // Pan / Zoom state + viewport dimensions for accurate dynamic minimap
  const [scale, setScale] = useState<number>(0.9);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 80, y: 56 });
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 1200, h: 800 });
  const panRef = useRef(pan);
  panRef.current = pan;
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const viewportSizeRef = useRef(viewportSize);
  viewportSizeRef.current = viewportSize;
  const isPanningRef = useRef(false);
  const panOriginRef = useRef<{ sx: number; sy: number; px: number; py: number }>({
    sx: 0,
    sy: 0,
    px: 0,
    py: 0,
  });

  // Deduplication ref for pinned media events/props
  const lastPinnedKeyRef = useRef<{ key: string; ts: number } | null>(null);
  const consumedPendingRef = useRef<typeof pendingPinnedMedia>(null);

  // Floating Prompt Box state for selected canvas cards
  const [noteText, setNoteText] = useState<string>('');
  const [attachments, setAttachments] = useState<AttachedMedia[]>([]);
  const [inlineSegments, setInlineSegments] = useState<InlinePromptSegment[]>([]);
  const [justQueuedMsg, setJustQueuedMsg] = useState<string | null>(null);
  const [dockPos, setDockPos] = useState<{ x: number; y: number } | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const [quickAddMenu, setQuickAddMenu] = useState<{
    screenX: number;
    screenY: number;
    worldX: number;
    worldY: number;
  } | null>(null);
  const [branchMenu, setBranchMenu] = useState<{
    nodeId: string;
    dir: 'right' | 'bottom';
  } | null>(null);
  const bgClickStartRef = useRef<{
    clientX: number;
    clientY: number;
    hadSelection: boolean;
  } | null>(null);
  const pendingUploadWorldRef = useRef<{ x: number; y: number } | null>(null);
  const spawnCounterRef = useRef<number>(0);
  const skipNextAutoFitRef = useRef<boolean>(false);
  const mediaObjectUrlsRef = useRef<string[]>([]);

  const createTrackedMediaUrl = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    mediaObjectUrlsRef.current.push(url);
    return url;
  }, []);

  // Revoke tracked media object URLs on unmount
  useEffect(() => {
    return () => {
      for (const url of mediaObjectUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      mediaObjectUrlsRef.current = [];
    };
  }, []);

  const computeBounds = useCallback((list: BoardNode[]) => {
    if (list.length === 0) return { minX: 0, minY: 0, maxX: 980, maxY: 680, w: 980, h: 680 };
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of list) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + n.w);
      maxY = Math.max(maxY, n.y + estimateNodeHeight(n));
    }
    const padMinX = minX - 28;
    const padMinY = minY - 24;
    const padMaxX = maxX + 36;
    const padMaxY = maxY + 38;
    return {
      minX: padMinX,
      minY: padMinY,
      maxX: padMaxX,
      maxY: padMaxY,
      w: Math.max(640, padMaxX - padMinX),
      h: Math.max(460, padMaxY - padMinY),
    };
  }, []);

  const worldBounds = useMemo(() => computeBounds(nodes), [nodes, computeBounds]);

  const worldBoundsRef = useRef(worldBounds);
  worldBoundsRef.current = worldBounds;

  const highlightNodeIdRef = useRef(highlightNodeId);
  highlightNodeIdRef.current = highlightNodeId;

  const fitBounds = useCallback(
    (wb: { minX: number; minY: number; w: number; h: number }, maxScale = 1.0) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const vw = vp.clientWidth || 1200;
      const vh = vp.clientHeight || 820;
      setViewportSize({ w: vw, h: vh });
      const padLeft = 78;
      const padRight = 176;
      const padTop = 64;
      const padBottom = 64;
      const availW = Math.max(320, vw - padLeft - padRight);
      const availH = Math.max(260, vh - padTop - padBottom);
      const s = Math.min(maxScale, Math.max(0.35, Math.min(availW / wb.w, availH / wb.h)));
      const contentW = wb.w * s;
      const contentH = wb.h * s;
      setScale(Number(s.toFixed(2)));
      setPan({
        x: Math.round(padLeft + (availW - contentW) / 2 - wb.minX * s),
        y: Math.round(padTop + Math.max(0, (availH - contentH) / 2) - wb.minY * s),
      });
    },
    []
  );

  const fitAll = useCallback(() => {
    fitBounds(worldBoundsRef.current, 1.0);
  }, [fitBounds]);

  const zoomToSelection = useCallback(() => {
    const selected = nodes.filter((n) => selectedNodeIds.includes(n.id));
    if (selected.length === 0) {
      fitAll();
      return;
    }
    fitBounds(computeBounds(selected), 1.35);
  }, [nodes, selectedNodeIds, computeBounds, fitBounds, fitAll]);

  const resetZoom100 = useCallback(() => {
    const vp = viewportSizeRef.current;
    const curScale = scaleRef.current;
    const curPan = panRef.current;
    const cx = vp.w / 2;
    const cy = vp.h / 2;
    const wx = (cx - curPan.x) / curScale;
    const wy = (cy - curPan.y) / curScale;
    setScale(1);
    setPan({ x: Math.round(cx - wx), y: Math.round(cy - wy) });
  }, []);

  // Measure viewport on resize or sidebar toggle
  useEffect(() => {
    const measure = () => {
      const vp = viewportRef.current;
      if (vp) {
        setViewportSize({ w: vp.clientWidth || 1200, h: vp.clientHeight || 800 });
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [sidebarOpen]);

  // Initial Fit All on game/board change ONLY when highlightNodeId is NOT set and not suppressed
  useEffect(() => {
    setSelectedNodeIds([]);
    setShowPromptBox(false);
    setConnectingFromId(null);
    setEditingEdgeId(null);
    setEditingNoteId(null);

    if (skipNextAutoFitRef.current) {
      skipNextAutoFitRef.current = false;
      return;
    }
    if (highlightNodeIdRef.current) return;

    const list = boardsByGame[gameId] ?? boardsByGame['last-lantern'];
    const board = list.find((b) => b.id === activeBoardId) ?? list[0];
    if (board?.camera) {
      setScale(board.camera.scale);
      setPan(board.camera.pan);
      return;
    }

    const t = window.setTimeout(() => {
      if (!highlightNodeIdRef.current && board) {
        fitBounds(computeBounds(board.nodes));
      }
    }, 30);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, activeBoardId]);

  const buildCanvasSegments = useCallback(
    (node: BoardNode): InlinePromptSegment[] => {
      const segs: InlinePromptSegment[] = [];
      if (node.kind === 'sketch_to_world') {
        segs.push({
          type: 'text',
          text:
            gameId === 'space-hoops'
              ? 'Keep the solid lit backboard contrast on '
              : 'Keep the 1:1 road alignment on ',
        });
        if (node.secondaryImage) {
          segs.push({
            type: 'media',
            mediaName: gameId === 'space-hoops' ? 'arena-fixes.jpg' : 'map-painted.webp',
            mediaSize: '148 KB',
            mediaUrl: node.secondaryImage,
          });
        }
        segs.push({
          type: 'text',
          text:
            gameId === 'space-hoops'
              ? ' and make the orange rim outline pop against the starfield.'
              : ' and widen the stone bridge tower pad by 15%.',
        });
        return segs;
      }
      segs.push({
        type: 'text',
        text: node.redCircle?.label
          ? `Following up on "${node.redCircle.label}" in `
          : 'Refine ',
      });
      if (node.image && (!node.mediaKind || node.mediaKind === 'image')) {
        segs.push({
          type: 'media',
          mediaName: `${(node.caption || node.title || node.id).slice(0, 22)}.webp`,
          mediaSize: '92 KB',
          mediaUrl: node.image,
        });
      } else {
        segs.push({ type: 'text', text: getNodeDisplayName(node) });
      }
      segs.push({
        type: 'text',
        text:
          gameId === 'space-hoops'
            ? ' while keeping Space Hoops arcade court readability.'
            : ' while keeping the locked Emberfall firelight palette.',
      });
      return segs;
    },
    [gameId]
  );

  // Offset X by -160px when opening FloatingPromptBox so focused card is never hidden behind it
  const focusNode = useCallback(
    (node: BoardNode, openPrompt = true) => {
      const vp = viewportRef.current;
      const vw = vp?.clientWidth || 1200;
      const vh = vp?.clientHeight || 820;
      setViewportSize({ w: vw, h: vh });
      const targetScale = 0.94;
      const cx = node.x + node.w / 2;
      const cy = node.y + estimateNodeHeight(node) / 2;
      setScale(targetScale);
      setPan({
        x: Math.round(vw / 2 - (openPrompt ? 150 : 0) - cx * targetScale),
        y: Math.round(vh / 2 - cy * targetScale),
      });
      setSelectedNodeIds([node.id]);
      setShowPromptBox(openPrompt);
      setInlineSegments(buildCanvasSegments(node));
      setNoteText(
        node.redCircle?.label
          ? `Following up on "${node.redCircle.label}": `
          : `Update "${getNodeDisplayName(node)}": `
      );
      setAttachments(
        node.image && (!node.mediaKind || node.mediaKind === 'image')
          ? [{ name: `${node.id}-ref.webp`, previewUrl: node.image }]
          : []
      );
    },
    [buildCanvasSegments]
  );

  // Save current board camera and switch cleanly to another board (camera save does not pollute undo history)
  const handleSelectBoard = useCallback(
    (targetBoardId: string, focusNodeAfter?: BoardNode) => {
      if (targetBoardId === activeBoardId) {
        if (focusNodeAfter) focusNode(focusNodeAfter, false);
        return;
      }
      setBoardsLive((prev) => {
        const list = prev[gameId] ?? [];
        const next: Record<GameId, CanvasBoard[]> = {
          ...prev,
          [gameId]: list.map((b) =>
            b.id === activeBoardId ? { ...b, camera: { pan, scale } } : b
          ),
        };
        latestBoardsRef.current = next;
        return next;
      });
      if (focusNodeAfter) {
        skipNextAutoFitRef.current = true;
      }
      setActiveBoardIdByGame((prev) => ({ ...prev, [gameId]: targetBoardId }));
      if (focusNodeAfter) {
        window.setTimeout(() => focusNode(focusNodeAfter, false), 16);
      }
    },
    [activeBoardId, gameId, pan, scale, focusNode, setBoardsLive]
  );

  // Create a fresh blank named board in the sidebar
  const handleCreateNewBoard = useCallback(() => {
    const trimmed = newBoardName.trim();
    const nextIdx = gameBoards.length + 1;
    const name = trimmed || `${nextIdx}. New Canvas Board`;
    const newId = `board-${gameId}-${Date.now()}`;
    const starterNoteId = `note-${Date.now()}`;
    const freshBoard: CanvasBoard = {
      id: newId,
      name,
      parentBoardId: parentBoardIdForNew,
      nodes: [
        {
          id: starterNoteId,
          kind: 'human_prompt',
          userCreated: true,
          x: 120,
          y: 120,
          w: 320,
          title: 'xQc',
          body: `Kickoff ideas for "${name}" — drop refs, sketch over cards, or write a pink note and click ✦ Ask AI!`,
        },
      ],
      edges: [],
      strokes: [],
      sections: [],
    };
    commitBoards((prev) => {
      const list = prev[gameId] ?? [];
      const next: Record<GameId, CanvasBoard[]> = {
        ...prev,
        [gameId]: [
          ...list.map((b) => (b.id === activeBoardId ? { ...b, camera: { pan, scale } } : b)),
          freshBoard,
        ],
      };
      latestBoardsRef.current = next;
      return next;
    }, 'Create board');
    setActiveBoardIdByGame((prev) => ({ ...prev, [gameId]: newId }));
    setNewBoardName('');
    setParentBoardIdForNew(null);
    setCreatingBoard(false);
    setEditingNoteId(starterNoteId);
  }, [newBoardName, parentBoardIdForNew, gameBoards.length, gameId, activeBoardId, pan, scale, commitBoards]);

  const handleStartRenameBoard = useCallback((board: CanvasBoard) => {
    setRenamingBoardId(board.id);
    setRenameBoardDraft(board.name);
  }, []);

  const handleCommitRenameBoard = useCallback(() => {
    if (!renamingBoardId) return;
    const trimmed = renameBoardDraft.trim();
    const targetId = renamingBoardId;
    setRenamingBoardId(null);
    if (!trimmed) return;
    const existing = gameBoards.find((b) => b.id === targetId);
    if (!existing || existing.name === trimmed) return;
    commitBoards((prev) => {
      const list = prev[gameId] ?? [];
      const next: Record<GameId, CanvasBoard[]> = {
        ...prev,
        [gameId]: list.map((b) => (b.id === targetId ? { ...b, name: trimmed } : b)),
      };
      latestBoardsRef.current = next;
      return next;
    }, 'Rename board');
  }, [renamingBoardId, renameBoardDraft, gameBoards, commitBoards, gameId]);

  const handleDuplicateBoard = useCallback(
    (board: CanvasBoard) => {
      const stamp = Date.now();
      const newId = `board-${gameId}-dup-${stamp}`;
      const idMap = new Map<string, string>();
      const clonedNodes: BoardNode[] = board.nodes.map((n, idx) => {
        const nid = `${n.id}-dup-${stamp}-${idx}`;
        idMap.set(n.id, nid);
        return { ...n, id: nid };
      });
      const clonedEdges: BoardEdge[] = board.edges.map((ed, idx) => ({
        ...ed,
        id: `${ed.id}-dup-${stamp}-${idx}`,
        from: idMap.get(ed.from) ?? ed.from,
        to: idMap.get(ed.to) ?? ed.to,
      }));
      const clonedSections: CanvasSection[] = (board.sections ?? []).map((sec, idx) => ({
        ...sec,
        id: `${sec.id}-dup-${stamp}-${idx}`,
      }));
      const clonedStrokes: CanvasStroke[] = board.strokes.map((st, idx) => ({
        ...st,
        id: `${st.id}-dup-${stamp}-${idx}`,
        points: st.points.map((pt) => ({ ...pt })),
      }));
      const dupBoard: CanvasBoard = {
        id: newId,
        name: `${board.name} (Copy)`,
        nodes: clonedNodes,
        edges: clonedEdges,
        strokes: clonedStrokes,
        sections: clonedSections,
        camera: board.camera ? { pan: { ...board.camera.pan }, scale: board.camera.scale } : undefined,
      };
      commitBoards((prev) => {
        const list = prev[gameId] ?? [];
        const idx = list.findIndex((b) => b.id === board.id);
        const nextList = [...list];
        nextList.splice(idx >= 0 ? idx + 1 : nextList.length, 0, dupBoard);
        const next: Record<GameId, CanvasBoard[]> = { ...prev, [gameId]: nextList };
        latestBoardsRef.current = next;
        return next;
      }, 'Duplicate board');
      setActiveBoardIdByGame((prev) => ({ ...prev, [gameId]: newId }));
      showToast(`Duplicated "${board.name}"`);
    },
    [gameId, commitBoards, showToast]
  );

  const handleDeleteBoard = useCallback(
    (board: CanvasBoard) => {
      if (gameBoards.length <= 1) {
        showToast('Keep at least one board in this project');
        return;
      }
      lastDeletedBoardIdRef.current = board.id;
      const remaining = gameBoards.filter((b) => b.id !== board.id);
      commitBoards((prev) => {
        const list = prev[gameId] ?? [];
        const next: Record<GameId, CanvasBoard[]> = {
          ...prev,
          [gameId]: list.filter((b) => b.id !== board.id),
        };
        latestBoardsRef.current = next;
        return next;
      }, 'Delete board');
      if (activeBoardId === board.id && remaining[0]) {
        setActiveBoardIdByGame((prev) => ({ ...prev, [gameId]: remaining[0].id }));
      }
      showToast(`Deleted "${board.name}"`, true);
    },
    [gameBoards, gameId, activeBoardId, commitBoards, showToast]
  );

  // Jump to node if triggered from Ctrl+K or Game Bible "View on Canvas" (across ANY board!)
  useEffect(() => {
    if (!highlightNodeId) return;
    const zoneTarget = ZONE_TO_NODE_TARGET[highlightNodeId];
    const mappedId =
      zoneTarget && zoneTarget.gameId === gameId
        ? zoneTarget.nodeId
        : gameId === 'space-hoops'
        ? SPACE_HOOPS_LEGACY_NODE_MAP[highlightNodeId] ?? highlightNodeId
        : highlightNodeId;

    const boards = boardsByGame[gameId] ?? boardsByGame['last-lantern'];
    for (const board of boards) {
      const found = board.nodes.find((n) => n.id === mappedId);
      if (found) {
        if (board.id !== activeBoardId) {
          skipNextAutoFitRef.current = true;
          setActiveBoardIdByGame((prev) => ({ ...prev, [gameId]: board.id }));
        }
        focusNode(found, true);
        return;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightNodeId, gameId]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const vp = viewportRef.current;
      if (!vp) return { x: 0, y: 0 };
      const rect = vp.getBoundingClientRect();
      return {
        x: (clientX - rect.left - pan.x) / scale,
        y: (clientY - rect.top - pan.y) / scale,
      };
    },
    [pan, scale]
  );

  const getViewportCenterWorld = useCallback(() => {
    const vp = viewportRef.current;
    const vw = vp?.clientWidth || 1200;
    const vh = vp?.clientHeight || 800;
    spawnCounterRef.current += 1;
    const jitter = ((spawnCounterRef.current % 5) - 2) * 24;
    return {
      x: Math.round((vw / 2 - pan.x) / scale + jitter),
      y: Math.round((vh / 2 - pan.y) / scale + jitter),
    };
  }, [pan, scale]);

  // Spawn helper: Media / Image / Video / Audio / GLB / File cards from File(s)
  const spawnMediaCardsFromFiles = useCallback(
    (files: File[], dropWorldPt?: { x: number; y: number }) => {
      if (files.length === 0) return;
      const basePt = dropWorldPt ?? getViewportCenterWorld();

      files.forEach((file, idx) => {
        const mediaKind = classifyDroppedFile(file);
        const sizeLabel = formatFileSize(file.size);
        const id = `media-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
        const spawnX = Math.round(basePt.x - 144 + idx * 36);
        const spawnY = Math.round(basePt.y - 104 + idx * 32);

        if (mediaKind === 'image') {
          const reader = new FileReader();
          reader.onload = () => {
            const dataUrl = typeof reader.result === 'string' ? reader.result : undefined;
            if (!dataUrl) return;
            const newNode: BoardNode = {
              id,
              kind: 'concept_card',
              customKind: 'image_ref',
              mediaKind: 'image',
              fileSizeLabel: sizeLabel,
              userCreated: true,
              x: spawnX,
              y: spawnY,
              w: 288,
              title: file.name || `ref-${idx + 1}.png`,
              caption: file.name.replace(/\.[^.]+$/, ''),
              image: dataUrl,
            };
            setNodes((prev) => [...prev, newNode], 'Add media card');
            setSelectedNodeIds([id]);
            setShowPromptBox(false);
            setAutoFocusNodeId(id);
            setActiveTool('select');
          };
          reader.readAsDataURL(file);
          return;
        }

        const objectUrl =
          mediaKind === 'video' || mediaKind === 'audio'
            ? createTrackedMediaUrl(file)
            : undefined;
        const newNode: BoardNode = {
          id,
          kind: 'concept_card',
          customKind: 'image_ref',
          mediaKind,
          fileSizeLabel: sizeLabel,
          userCreated: true,
          x: spawnX,
          y: spawnY,
          w: 288,
          title: file.name || `file-${idx + 1}`,
          caption: file.name,
          image: objectUrl,
        };
        setNodes((prev) => [...prev, newNode], 'Add media card');
        setSelectedNodeIds([id]);
        setShowPromptBox(false);
        setAutoFocusNodeId(id);
        setActiveTool('select');
      });
    },
    [getViewportCenterWorld, setNodes, createTrackedMediaUrl]
  );

  // Wire Stage 1A useGlobalPaste for instant Ctrl+V screenshot/image cards on canvas
  useGlobalPaste(
    (files) => {
      spawnMediaCardsFromFiles(files);
      showToast(`Pasted ${files.length} media card${files.length > 1 ? 's' : ''}`);
    },
    { enabled: !showSketchModal && !showThariqModal }
  );

  // Spawn a pinned concept card from pendingPinnedMedia prop or 'studio:pin-to-canvas' window event
  const spawnPinnedConceptCard = useCallback(
    (payload: { src?: string; title: string; subtitle?: string }) => {
      const title = payload.title?.trim() || 'Pinned Reference';
      const dedupeKey = `${title}|${payload.src || ''}`;
      const now = Date.now();
      if (
        lastPinnedKeyRef.current &&
        lastPinnedKeyRef.current.key === dedupeKey &&
        now - lastPinnedKeyRef.current.ts < 600
      ) {
        return;
      }
      lastPinnedKeyRef.current = { key: dedupeKey, ts: now };

      const pt = getViewportCenterWorld();
      const id = `pinned-${now}-${Math.random().toString(36).slice(2, 5)}`;
      const newNode: BoardNode = {
        id,
        kind: 'concept_card',
        customKind: payload.src ? 'image_ref' : 'idea_card',
        mediaKind: payload.src ? 'image' : undefined,
        userCreated: true,
        x: Math.round(pt.x - 160),
        y: Math.round(pt.y - 110),
        w: 320,
        title,
        caption: title,
        subtitle: payload.subtitle || 'Pinned from Studio',
        body: payload.src ? undefined : payload.subtitle || 'Pinned reference from Studio.',
        image: payload.src,
        badge: 'Pinned',
      };
      setNodes((prev) => [...prev, newNode], 'Pin media to canvas');
      setSelectedNodeIds([id]);
      setShowPromptBox(false);
      setActiveTool('select');
      showToast(`Pinned "${title}" to canvas`);
    },
    [getViewportCenterWorld, setNodes, showToast]
  );

  useEffect(() => {
    if (!pendingPinnedMedia) {
      consumedPendingRef.current = null;
      return;
    }
    if (consumedPendingRef.current === pendingPinnedMedia) return;
    consumedPendingRef.current = pendingPinnedMedia;
    spawnPinnedConceptCard(pendingPinnedMedia);
    onConsumePinnedMedia?.();
  }, [pendingPinnedMedia, onConsumePinnedMedia, spawnPinnedConceptCard]);

  useEffect(() => {
    const onPinEvent = (evt: Event) => {
      const detail = (
        evt as CustomEvent<{ title?: string; src?: string; subtitle?: string } | undefined>
      ).detail;
      if (!detail) return;
      spawnPinnedConceptCard({
        title: detail.title || 'Pinned Reference',
        src: detail.src,
        subtitle: detail.subtitle,
      });
    };
    window.addEventListener('studio:pin-to-canvas', onPinEvent);
    return () => window.removeEventListener('studio:pin-to-canvas', onPinEvent);
  }, [spawnPinnedConceptCard]);

  const handlePromoteToBible = useCallback(
    (node: BoardNode) => {
      const title = node.title || node.caption || getNodeDisplayName(node);
      const summary =
        node.subtitle ||
        node.body ||
        `Promoted winner from "${currentBoard.name}" board in ${activeProject.name}.`;
      const image = node.secondaryImage || node.image;
      if (onPromoteToBible) {
        onPromoteToBible(title, summary, image);
      } else {
        onAddToReviewQueue({
          targetId: node.id,
          targetName: title,
          tab: 'canvas',
          note: `Promote Winner → Game Bible: ${title}. ${summary}`,
          attachments: image ? [{ name: `${node.id}.webp`, previewUrl: image }] : [],
          action: 'approve',
        });
      }
      showToast(`Promoted "${title}" → Game Bible`);
    },
    [currentBoard.name, activeProject.name, onPromoteToBible, onAddToReviewQueue, showToast]
  );

  const handleSendToStory = useCallback(
    (node: BoardNode) => {
      const title = node.title || node.caption || getNodeDisplayName(node);
      const image = node.secondaryImage || node.image;
      if (onSendToStory) {
        onSendToStory(title, image);
      } else {
        onAddToReviewQueue({
          targetId: node.id,
          targetName: title,
          tab: 'canvas',
          note: `Send to Story board: "${title}" from "${currentBoard.name}".`,
          attachments: image ? [{ name: `${node.id}.webp`, previewUrl: image }] : [],
          action: 'note',
        });
      }
      showToast(`Sent "${title}" → Story`);
    },
    [currentBoard.name, onSendToStory, onAddToReviewQueue, showToast]
  );

  const handleSubmitSketchToAi = useCallback(
    (payload: { title: string; dataUrl: string; summary: string }) => {
      const pt = getViewportCenterWorld();
      const id = `sketch-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const slug = payload.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'level-sketch';
      const newNode: BoardNode = {
        id,
        kind: 'sketch_to_world',
        userCreated: true,
        x: Math.round(pt.x - 320),
        y: Math.round(pt.y - 160),
        w: 640,
        title: payload.title,
        subtitle: payload.summary,
        image: payload.dataUrl,
        secondaryLabel: '3D Level Paint (Queued for AI)',
        badge: 'Queued 1:1',
        codexActionTag: 'Sent to Review Queue',
      };
      setNodes((prev) => [...prev, newNode], 'Add level sketch');
      onAddToReviewQueue({
        targetId: id,
        targetName: payload.title,
        tab: 'canvas',
        note: `Turn flat level sketch "${payload.title}" into a 1:1 painted 3D playable level matching Path, Water, Spawn, Build Spot, and Boss/Goal regions.`,
        attachments: [{ name: `${slug}.png`, previewUrl: payload.dataUrl }],
        action: 'build-step',
      });
      setSelectedNodeIds([id]);
      setShowSketchModal(false);
      setActiveTool('select');
      showToast(`Queued "${payload.title}" for AI 3D level paint`);
    },
    [getViewportCenterWorld, setNodes, onAddToReviewQueue, showToast]
  );

  // Spawn Idea Card (optionally at an exact world point & connected from a parent node)
  const handleSpawnIdeaCard = (atWorld?: { x: number; y: number }, connectFrom?: BoardNode) => {
    const pt = atWorld ?? getViewportCenterWorld();
    const id = `idea-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const newNode: BoardNode = {
      id,
      kind: 'ai_note',
      customKind: 'idea_card',
      userCreated: true,
      x: Math.round(atWorld ? pt.x : pt.x - 144),
      y: Math.round(atWorld ? pt.y : pt.y - 76),
      w: 288,
      title: '',
      body: '',
    };
    commitCurrentBoard(
      (prev) => ({
        ...prev,
        nodes: [...prev.nodes, newNode],
        edges: connectFrom
          ? [
              ...prev.edges,
              {
                id: `b-edge-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                from: connectFrom.id,
                to: id,
                tone: 'human',
                userCreated: true,
              },
            ]
          : prev.edges,
      }),
      'Add idea card'
    );
    setSelectedNodeIds([id]);
    setShowPromptBox(false);
    setAutoFocusNodeId(id);
    setQuickAddMenu(null);
    setBranchMenu(null);
    setActiveTool('select');
  };

  // Spawn pure Thariq Pink Handwritten Human Note (every pink note IS a direct AI prompt!)
  const handleSpawnPinkNoteAt = useCallback(
    (atWorld?: { x: number; y: number }, connectFrom?: BoardNode) => {
      const pt = atWorld ?? getViewportCenterWorld();
      const id = `sticky-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const newNode: BoardNode = {
        id,
        kind: 'human_prompt',
        customKind: 'sticky_note',
        userCreated: true,
        x: Math.round(atWorld ? pt.x : pt.x - 136),
        y: Math.round(atWorld ? pt.y : pt.y - 70),
        w: 292,
        title: 'xQc',
        body: '',
      };
      commitCurrentBoard(
        (prev) => ({
          ...prev,
          nodes: [...prev.nodes, newNode],
          edges: connectFrom
            ? [
                ...prev.edges,
                {
                  id: `b-edge-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                  from: connectFrom.id,
                  to: id,
                  tone: 'human',
                  userCreated: true,
                },
              ]
            : prev.edges,
        }),
        'Add note'
      );
      setSelectedNodeIds([id]);
      setShowPromptBox(false);
      setEditingNoteId(id);
      setAutoFocusNodeId(id);
      setQuickAddMenu(null);
      setBranchMenu(null);
      setActiveTool('select');
    },
    [getViewportCenterWorld, commitCurrentBoard]
  );

  const handleSpawnPinkNote = useCallback(() => handleSpawnPinkNoteAt(), [handleSpawnPinkNoteAt]);

  const handleSpawnSectionAt = useCallback(
    (atWorld?: { x: number; y: number }, bounds?: { w: number; h: number }) => {
      const pt = atWorld ?? getViewportCenterWorld();
      const w = Math.max(240, Math.round(bounds?.w ?? 460));
      const h = Math.max(180, Math.round(bounds?.h ?? 320));
      const id = `sec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const nextNum = sections.length + 1;
      const newSec: CanvasSection = {
        id,
        title: `Section ${nextNum}`,
        x: Math.round(atWorld ? pt.x : pt.x - w / 2),
        y: Math.round(atWorld ? pt.y : pt.y - h / 2),
        w,
        h,
        tone: SECTION_TONE_ORDER[sections.length % SECTION_TONE_ORDER.length],
        collapsed: false,
      };
      setSections((prev) => [...prev, newSec], 'Add section');
      setEditingSectionId(id);
      setActiveTool('select');
      setQuickAddMenu(null);
    },
    [getViewportCenterWorld, sections.length, setSections]
  );

  const handleGroupIntoSection = useCallback(
    (ids: string[]) => {
      const targets = nodes.filter((n) => ids.includes(n.id));
      if (targets.length === 0) return;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const n of targets) {
        minX = Math.min(minX, n.x);
        minY = Math.min(minY, n.y);
        maxX = Math.max(maxX, n.x + n.w);
        maxY = Math.max(maxY, n.y + estimateNodeHeight(n));
      }
      const id = `sec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const nextNum = sections.length + 1;
      const newSec: CanvasSection = {
        id,
        title: `Group ${nextNum}`,
        x: Math.round(minX - 28),
        y: Math.round(minY - 56),
        w: Math.max(260, Math.round(maxX - minX + 56)),
        h: Math.max(180, Math.round(maxY - minY + 84)),
        tone: SECTION_TONE_ORDER[sections.length % SECTION_TONE_ORDER.length],
        collapsed: false,
      };
      setSections((prev) => [...prev, newSec], 'Group into section');
      setEditingSectionId(id);
      showToast(`Grouped ${targets.length} cards into "${newSec.title}"`);
    },
    [nodes, sections.length, setSections, showToast]
  );

  const handleToggleSectionCollapse = useCallback(
    (secId: string) => {
      setSections(
        (prev) => prev.map((s) => (s.id === secId ? { ...s, collapsed: !s.collapsed } : s)),
        'Toggle section'
      );
    },
    [setSections]
  );

  const handleCycleSectionTone = useCallback(
    (secId: string) => {
      setSections(
        (prev) =>
          prev.map((s) => {
            if (s.id !== secId) return s;
            const nextIdx = (SECTION_TONE_ORDER.indexOf(s.tone) + 1) % SECTION_TONE_ORDER.length;
            return { ...s, tone: SECTION_TONE_ORDER[nextIdx] };
          }),
        'Change section color'
      );
    },
    [setSections]
  );

  const handleDeleteSection = useCallback(
    (secId: string, deleteContainedCards = false) => {
      const targetSec = sections.find((s) => s.id === secId);
      if (!targetSec) return;
      commitCurrentBoard((prev) => {
        const nextSections = (prev.sections ?? []).filter((s) => s.id !== secId);
        if (!deleteContainedCards) {
          return { ...prev, sections: nextSections };
        }
        const delIds = new Set(
          prev.nodes.filter((n) => !n.locked && isNodeInsideSection(n, targetSec)).map((n) => n.id)
        );
        return {
          ...prev,
          sections: nextSections,
          nodes: prev.nodes.filter((n) => !delIds.has(n.id)),
          edges: prev.edges.filter((ed) => !delIds.has(ed.from) && !delIds.has(ed.to)),
        };
      }, deleteContainedCards ? 'Delete section and cards' : 'Delete section');
      if (editingSectionId === secId) setEditingSectionId(null);
    },
    [sections, commitCurrentBoard, editingSectionId]
  );

  const computeBranchCoords = (source: BoardNode, dir: 'right' | 'bottom') => {
    const srcH = estimateNodeHeight(source);
    if (dir === 'right') {
      return { x: Math.round(source.x + source.w + 64), y: Math.round(source.y) };
    }
    return { x: Math.round(source.x), y: Math.round(source.y + srcH + 64) };
  };

  // Run AI response directly from a Pink Note (reads this note + ALL Picks ✓ + Cross-outs ✕ + Marks + linked cards!)
  const handleAskAiFromPinkNote = (source: BoardNode, dir: 'right' | 'bottom' = 'bottom') => {
    const promptBody = (source.body || '').trim() || getNodeDisplayName(source);
    const picked = nodes.filter((n) => n.selectedByBoss && n.id !== source.id);
    const crossed = nodes.filter((n) => n.crossedOut && n.id !== source.id);
    const linkedIds = new Set(
      edges
        .filter((e) => e.from === source.id || e.to === source.id)
        .map((e) => (e.from === source.id ? e.to : e.from))
    );
    const linkedNodes = nodes.filter((n) => linkedIds.has(n.id));

    const parts: string[] = [`Pink note: "${promptBody}"`];
    if (picked.length > 0) {
      parts.push(`Picks (✓): ${picked.map((p) => getNodeDisplayName(p)).join(', ')}`);
    }
    if (crossed.length > 0) {
      parts.push(`Crossed-out (✕): ${crossed.map((c) => getNodeDisplayName(c)).join(', ')}`);
    }
    if (linkedNodes.length > 0) {
      parts.push(`Connected cards: ${linkedNodes.map((c) => getNodeDisplayName(c)).join(', ')}`);
    }
    if (strokes.length > 0) {
      parts.push(`Drawn marks: ${strokes.length}`);
    }

    onAddToReviewQueue({
      targetId: source.id,
      targetName: `${activeProject.name} · ${currentBoard.name}`,
      tab: 'canvas',
      note: `[Canvas Pink Note] ${parts.join(' · ')}`,
      attachments: [
        ...(source.image && (!source.mediaKind || source.mediaKind === 'image')
          ? [{ name: `${source.id}.webp`, previewUrl: source.image }]
          : []),
        ...picked
          .filter((p) => p.image && (!p.mediaKind || p.mediaKind === 'image'))
          .slice(0, 3)
          .map((p) => ({ name: `${p.id}.webp`, previewUrl: p.image })),
      ],
      action: 'note',
    });

    const spawnPt = computeBranchCoords(source, dir);
    const iterId = `ai-reply-${Date.now()}-${Math.random().toString(36).slice(2, 4)}`;
    const pickedRead =
      picked.length > 0
        ? ` keeping ${picked.map((p) => getNodeDisplayName(p)).join(' + ')}`
        : ' reading this board';
    const crossRead =
      crossed.length > 0
        ? `, dropping ${crossed.map((c) => getNodeDisplayName(c)).join(', ')}`
        : '';
    const strokeRead = strokes.length > 0 ? ` + ${strokes.length} drawn mark(s)` : '';

    const replyNode: BoardNode = {
      id: iterId,
      kind: 'ai_note',
      isIterationPreview: true,
      userCreated: true,
      x: spawnPt.x,
      y: spawnPt.y,
      w: 416,
      title: '✦ How I read your note',
      body: `Got it: "${promptBody.slice(0, 110)}${promptBody.length > 110 ? '…' : ''}" —${pickedRead}${crossRead}${strokeRead}. Generating the next row of options linked below.`,
      aiQuestions: [
        'Want 3 safer takes or 1 bold wildcard alongside this direction?',
      ],
    };

    const newEdges: BoardEdge[] = [
      {
        id: `ai-edge-${Date.now()}-${Math.random().toString(36).slice(2, 4)}`,
        from: source.id,
        to: iterId,
        tone: 'ai',
      },
      ...picked.slice(0, 3).map((p, idx) => ({
        id: `ai-pick-edge-${Date.now()}-${idx}`,
        from: p.id,
        to: iterId,
        tone: 'ai' as const,
      })),
    ];

    commitCurrentBoard(
      (prev) => ({
        ...prev,
        nodes: [
          ...prev.nodes.map((n) => (n.id === source.id ? { ...n, aiSent: true } : n)),
          replyNode,
        ],
        edges: [...prev.edges, ...newEdges],
      }),
      'Ask AI'
    );
    setSelectedNodeIds([iterId]);
    setBranchMenu(null);
    setEditingNoteId(null);

    // Gently pan into view if spawned reply sits near bottom edge
    const vp = viewportRef.current;
    if (vp) {
      const vh = vp.clientHeight || 800;
      const vw = vp.clientWidth || 1200;
      const cardBottomScreen = pan.y + (replyNode.y + estimateNodeHeight(replyNode)) * scale;
      if (cardBottomScreen > vh - 80) {
        setPan((prev) => ({
          x: Math.round(vw / 2 - (replyNode.x + replyNode.w / 2) * scale),
          y: Math.round(prev.y - (cardBottomScreen - (vh - 100))),
        }));
      }
    }

    window.setTimeout(() => {
      setNodes((prev) =>
        prev.map((n) => (n.id === source.id ? { ...n, aiSent: false } : n))
      );
    }, 2400);
  };

  // Drag handler for the movable left vertical tool dock
  const handleDockDragStart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const vp = viewportRef.current;
    const dockEl = dockRef.current;
    if (!vp || !dockEl) return;
    const vpRect = vp.getBoundingClientRect();
    const dockRect = dockEl.getBoundingClientRect();
    const origX = dockRect.left - vpRect.left;
    const origY = dockRect.top - vpRect.top;
    const startX = e.clientX;
    const startY = e.clientY;
    document.body.style.cursor = 'grabbing';
    document.body.style.userSelect = 'none';

    const onMove = (ev: MouseEvent) => {
      const nextX = Math.max(
        8,
        Math.min(vpRect.width - dockRect.width - 8, Math.round(origX + (ev.clientX - startX)))
      );
      const nextY = Math.max(
        56,
        Math.min(vpRect.height - dockRect.height - 8, Math.round(origY + (ev.clientY - startY)))
      );
      setDockPos({ x: nextX, y: nextY });
    };

    const onUp = () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Direct In-Canvas Iteration: Comment button on ANY option/image tile -> spawns connected pink note beside it!
  const handleCommentOnTile = (tile: BoardNode) => {
    const id = `comment-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const edgeId = `c-edge-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const tileH = estimateNodeHeight(tile);
    // Check if space to the right is free; if occupied, drop neatly right below
    const rightX = tile.x + tile.w + 34;
    const rightY = tile.y + 12;
    const rightOccupied = nodes.some(
      (n) =>
        n.id !== tile.id &&
        n.x < rightX + 260 &&
        n.x + n.w > rightX &&
        n.y < rightY + 140 &&
        n.y + estimateNodeHeight(n) > rightY
    );
    const spawnX = rightOccupied ? tile.x + 12 : rightX;
    const spawnY = rightOccupied ? tile.y + tileH + 42 : rightY;

    const noteNode: BoardNode = {
      id,
      kind: 'human_prompt',
      customKind: 'sticky_note',
      userCreated: true,
      x: Math.round(spawnX),
      y: Math.round(spawnY),
      w: 292,
      title: 'xQc',
      body: '',
    };
    const linkEdge: BoardEdge = {
      id: edgeId,
      from: tile.id,
      to: id,
      tone: 'human',
      userCreated: true,
    };

    commitCurrentBoard(
      (prev) => ({
        ...prev,
        nodes: [...prev.nodes, noteNode],
        edges: [...prev.edges, linkEdge],
      }),
      'Add comment note'
    );
    setSelectedNodeIds([id]);
    setShowPromptBox(false);
    setEditingNoteId(id);
    setAutoFocusNodeId(id);
    setActiveTool('select');
  };

  // Direct In-Canvas Iteration: Toggle Pick (magenta ring + top-right ✓)
  const handleTogglePick = useCallback(
    (nodeId: string) => {
      setNodes(
        (prev) =>
          prev.map((n) => {
            if (n.id !== nodeId) return n;
            const nextPick = !n.selectedByBoss;
            return {
              ...n,
              selectedByBoss: nextPick,
              crossedOut: nextPick ? false : n.crossedOut,
            };
          }),
        'Toggle pick'
      );
    },
    [setNodes]
  );

  // Direct In-Canvas Iteration: Toggle Cross-out (dimmed + bold crimson SVG X)
  const handleToggleCrossOut = useCallback(
    (nodeId: string) => {
      setNodes(
        (prev) =>
          prev.map((n) => {
            if (n.id !== nodeId) return n;
            const nextCross = !n.crossedOut;
            return {
              ...n,
              crossedOut: nextCross,
              selectedByBoss: nextCross ? false : n.selectedByBoss,
            };
          }),
        'Toggle cross-out'
      );
    },
    [setNodes]
  );

  const handleDeleteNodes = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const targetNodes = nodes.filter((n) => ids.includes(n.id));
      const unlocked = targetNodes.filter((n) => !n.locked);
      if (unlocked.length === 0) {
        if (targetNodes.length > 0) showToast('Card is locked — unlock with Shift+L first');
        return;
      }
      const delSet = new Set(unlocked.map((n) => n.id));
      commitCurrentBoard(
        (prev) => ({
          ...prev,
          nodes: prev.nodes.filter((n) => !delSet.has(n.id)),
          edges: prev.edges.filter((ed) => !delSet.has(ed.from) && !delSet.has(ed.to)),
        }),
        delSet.size > 1 ? `Delete ${delSet.size} cards` : 'Delete card'
      );
      setSelectedNodeIds((prev) => prev.filter((id) => !delSet.has(id)));
      setShowPromptBox(false);
      if (connectingFromId && delSet.has(connectingFromId)) setConnectingFromId(null);
      if (editingNoteId && delSet.has(editingNoteId)) setEditingNoteId(null);
    },
    [nodes, commitCurrentBoard, connectingFromId, editingNoteId, showToast]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      handleDeleteNodes([nodeId]);
    },
    [handleDeleteNodes]
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      setEdges((prev) => prev.filter((ed) => ed.id !== edgeId), 'Delete connection');
      if (editingEdgeId === edgeId) setEditingEdgeId(null);
    },
    [setEdges, editingEdgeId]
  );

  const handleDuplicateNodes = useCallback(
    (ids: string[], offset = { x: 28, y: 28 }) => {
      const targets = nodes.filter((n) => ids.includes(n.id));
      if (targets.length === 0) return;
      const maxZ = nodes.reduce((acc, n, i) => Math.max(acc, n.zIndex ?? i + 1), nodes.length);
      const stamp = Date.now();
      const clones: BoardNode[] = targets.map((n, idx) => ({
        ...n,
        id: `dup-${stamp}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        x: Math.round(n.x + offset.x),
        y: Math.round(n.y + offset.y),
        locked: false,
        userCreated: true,
        zIndex: maxZ + idx + 1,
      }));
      setNodes((prev) => [...prev, ...clones], clones.length > 1 ? 'Duplicate cards' : 'Duplicate card');
      setSelectedNodeIds(clones.map((c) => c.id));
      setShowPromptBox(false);
    },
    [nodes, setNodes]
  );

  const handleToggleLock = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const targets = nodes.filter((n) => ids.includes(n.id));
      if (targets.length === 0) return;
      const shouldLock = targets.some((n) => !n.locked);
      const idSet = new Set(ids);
      setNodes(
        (prev) => prev.map((n) => (idSet.has(n.id) ? { ...n, locked: shouldLock } : n)),
        shouldLock ? 'Lock card' : 'Unlock card'
      );
      showToast(shouldLock ? 'Locked selection' : 'Unlocked selection');
    },
    [nodes, setNodes, showToast]
  );

  const handleChangeZOrder = useCallback(
    (ids: string[], direction: 'front' | 'back') => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      setNodes((prev) => {
        const indexed = prev.map((n, i) => ({ node: n, z: n.zIndex ?? i + 1 }));
        const maxZ = indexed.reduce((m, item) => Math.max(m, item.z), 0);
        if (direction === 'front') {
          let cursor = maxZ + 1;
          return indexed.map(({ node, z }) =>
            idSet.has(node.id) ? { ...node, zIndex: cursor++ } : { ...node, zIndex: z }
          );
        }
        const selectedCount = indexed.filter(({ node }) => idSet.has(node.id)).length;
        let backCursor = 1;
        return indexed.map(({ node, z }) =>
          idSet.has(node.id)
            ? { ...node, zIndex: backCursor++ }
            : { ...node, zIndex: z + selectedCount }
        );
      }, direction === 'front' ? 'Bring to front' : 'Send to back');
    },
    [setNodes]
  );

  const handleAlignNodes = useCallback(
    (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom', ids?: string[]) => {
      const targetIds = ids ?? selectedNodeIds;
      const targets = nodes.filter((n) => targetIds.includes(n.id) && !n.locked);
      if (targets.length < 2) return;

      const minX = Math.min(...targets.map((n) => n.x));
      const maxX = Math.max(...targets.map((n) => n.x + n.w));
      const midX = (minX + maxX) / 2;
      const minY = Math.min(...targets.map((n) => n.y));
      const maxY = Math.max(...targets.map((n) => n.y + estimateNodeHeight(n)));
      const midY = (minY + maxY) / 2;
      const idSet = new Set(targets.map((t) => t.id));

      setNodes(
        (prev) =>
          prev.map((n) => {
            if (!idSet.has(n.id)) return n;
            const nh = estimateNodeHeight(n);
            switch (mode) {
              case 'left':
                return { ...n, x: Math.round(minX) };
              case 'center':
                return { ...n, x: Math.round(midX - n.w / 2) };
              case 'right':
                return { ...n, x: Math.round(maxX - n.w) };
              case 'top':
                return { ...n, y: Math.round(minY) };
              case 'middle':
                return { ...n, y: Math.round(midY - nh / 2) };
              case 'bottom':
                return { ...n, y: Math.round(maxY - nh) };
            }
          }),
        `Align ${mode}`
      );
    },
    [nodes, selectedNodeIds, setNodes]
  );

  const handleDistributeNodes = useCallback(
    (axis: 'h' | 'v', ids?: string[]) => {
      const targetIds = ids ?? selectedNodeIds;
      const targets = nodes.filter((n) => targetIds.includes(n.id) && !n.locked);
      if (targets.length < 3) return;

      const sorted = [...targets].sort((a, b) => (axis === 'h' ? a.x - b.x : a.y - b.y));
      const posMap = new Map<string, { x: number; y: number }>();

      if (axis === 'h') {
        const first = sorted[0];
        const last = sorted[sorted.length - 1];
        const totalSpan = last.x + last.w - first.x;
        const totalW = sorted.reduce((acc, n) => acc + n.w, 0);
        const gap = (totalSpan - totalW) / (sorted.length - 1);
        let cursor = first.x;
        for (const n of sorted) {
          posMap.set(n.id, { x: Math.round(cursor), y: n.y });
          cursor += n.w + gap;
        }
      } else {
        const first = sorted[0];
        const last = sorted[sorted.length - 1];
        const totalSpan = last.y + estimateNodeHeight(last) - first.y;
        const totalH = sorted.reduce((acc, n) => acc + estimateNodeHeight(n), 0);
        const gap = (totalSpan - totalH) / (sorted.length - 1);
        let cursor = first.y;
        for (const n of sorted) {
          posMap.set(n.id, { x: n.x, y: Math.round(cursor) });
          cursor += estimateNodeHeight(n) + gap;
        }
      }

      setNodes(
        (prev) =>
          prev.map((n) => {
            const nextPos = posMap.get(n.id);
            return nextPos ? { ...n, x: nextPos.x, y: nextPos.y } : n;
          }),
        axis === 'h' ? 'Distribute horizontally' : 'Distribute vertically'
      );
    },
    [nodes, selectedNodeIds, setNodes]
  );

  const handleTidyGrid = useCallback(
    (ids?: string[]) => {
      const targetIds = ids ?? selectedNodeIds;
      const targets = nodes.filter((n) => targetIds.includes(n.id) && !n.locked);
      if (targets.length < 2) return;
      const sorted = [...targets].sort((a, b) => (Math.abs(a.y - b.y) > 80 ? a.y - b.y : a.x - b.x));
      const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(sorted.length))));
      const startX = Math.min(...sorted.map((n) => n.x));
      const startY = Math.min(...sorted.map((n) => n.y));
      const gap = 28;
      const posMap = new Map<string, { x: number; y: number }>();

      let rowY = startY;
      for (let i = 0; i < sorted.length; i += cols) {
        const row = sorted.slice(i, i + cols);
        let colX = startX;
        let rowMaxH = 0;
        for (const n of row) {
          posMap.set(n.id, { x: Math.round(colX), y: Math.round(rowY) });
          colX += n.w + gap;
          rowMaxH = Math.max(rowMaxH, estimateNodeHeight(n));
        }
        rowY += rowMaxH + gap;
      }

      setNodes(
        (prev) =>
          prev.map((n) => {
            const p = posMap.get(n.id);
            return p ? { ...n, x: p.x, y: p.y } : n;
          }),
        'Tidy grid'
      );
    },
    [nodes, selectedNodeIds, setNodes]
  );

  const handleMatchHeight = useCallback(
    (ids?: string[]) => {
      const targetIds = ids ?? selectedNodeIds;
      const targets = nodes.filter((n) => targetIds.includes(n.id) && !n.locked);
      if (targets.length < 2) return;
      const heights = targets.map((n) => estimateNodeHeight(n)).sort((a, b) => a - b);
      const targetH = Math.round(heights[Math.floor(heights.length / 2)]);
      setNodes(
        (prev) => prev.map((n) => (targetIds.includes(n.id) && !n.locked ? { ...n, h: targetH } : n)),
        'Match height'
      );
      showToast(`Matched ${targets.length} cards to ${targetH}px height`);
    },
    [nodes, selectedNodeIds, setNodes, showToast]
  );

  const handlePackTight = useCallback(
    (ids?: string[]) => {
      const targetIds = ids ?? selectedNodeIds;
      const targets = nodes.filter((n) => targetIds.includes(n.id) && !n.locked);
      if (targets.length < 2) return;
      const sorted = [...targets].sort((a, b) => a.y - b.y || a.x - b.x);
      const startX = Math.min(...sorted.map((n) => n.x));
      const startY = Math.min(...sorted.map((n) => n.y));
      const gap = 16;
      const maxRowW = Math.max(820, Math.round(Math.sqrt(sorted.length) * 320));
      const posMap = new Map<string, { x: number; y: number }>();
      let curX = startX;
      let curY = startY;
      let rowH = 0;
      for (const n of sorted) {
        if (curX > startX && curX - startX + n.w > maxRowW) {
          curX = startX;
          curY += rowH + gap;
          rowH = 0;
        }
        posMap.set(n.id, { x: Math.round(curX), y: Math.round(curY) });
        curX += n.w + gap;
        rowH = Math.max(rowH, estimateNodeHeight(n));
      }
      setNodes(
        (prev) =>
          prev.map((n) => {
            const p = posMap.get(n.id);
            return p ? { ...n, x: p.x, y: p.y } : n;
          }),
        'Pack tight'
      );
      showToast(`Packed ${targets.length} cards tightly`);
    },
    [nodes, selectedNodeIds, setNodes, showToast]
  );

  const handleToggleCardStamp = useCallback(
    (nodeId: string, stamp: '🔥' | '⭐' | '❓' | '⚠') => {
      setNodes(
        (prev) =>
          prev.map((n) =>
            n.id === nodeId ? { ...n, stamp: n.stamp === stamp ? undefined : stamp } : n
          ),
        'Toggle card stamp'
      );
    },
    [setNodes]
  );

  const handleExtractCardPalette = useCallback(
    async (card: BoardNode) => {
      if (!card.image) return;
      const swatches = await extractImagePalette(card.image, 6);
      if (swatches.length === 0) {
        showToast('Could not sample colors from this card');
        return;
      }
      setCardPalettes((prev) => ({ ...prev, [card.id]: swatches }));
      showToast(`Extracted ${swatches.length} colors from ${getNodeDisplayName(card)}`);
    },
    [showToast]
  );

  const handlePasteAt = useCallback(
    async (worldPt?: { x: number; y: number }) => {
      const targetPt = worldPt ?? getViewportCenterWorld();
      if (copiedNodesRef.current.length > 0) {
        const originals = copiedNodesRef.current;
        const minX = Math.min(...originals.map((n) => n.x));
        const minY = Math.min(...originals.map((n) => n.y));
        const stamp = Date.now();
        const maxZ = nodes.reduce((acc, n, i) => Math.max(acc, n.zIndex ?? i + 1), nodes.length);
        const pasted: BoardNode[] = originals.map((n, idx) => ({
          ...n,
          id: `paste-${stamp}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          x: Math.round(targetPt.x + (n.x - minX)),
          y: Math.round(targetPt.y + (n.y - minY)),
          locked: false,
          userCreated: true,
          zIndex: maxZ + idx + 1,
        }));
        setNodes((prev) => [...prev, ...pasted], 'Paste cards');
        setSelectedNodeIds(pasted.map((p) => p.id));
        showToast(`Pasted ${pasted.length} card${pasted.length > 1 ? 's' : ''}`);
        return;
      }
      try {
        if (navigator.clipboard && 'read' in navigator.clipboard) {
          const items = await navigator.clipboard.read();
          const files: File[] = [];
          for (const item of items) {
            const imgType = item.types.find((t) => t.startsWith('image/'));
            if (imgType) {
              const blob = await item.getType(imgType);
              files.push(new File([blob], `clipboard-${Date.now()}.png`, { type: imgType }));
            }
          }
          if (files.length > 0) {
            spawnMediaCardsFromFiles(files, targetPt);
            return;
          }
        }
        const text = await navigator.clipboard?.readText?.();
        if (text && text.trim()) {
          const id = `sticky-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
          const newNode: BoardNode = {
            id,
            kind: 'human_prompt',
            customKind: 'sticky_note',
            userCreated: true,
            x: Math.round(targetPt.x - 140),
            y: Math.round(targetPt.y - 60),
            w: 292,
            title: 'xQc',
            body: text.trim(),
          };
          setNodes((prev) => [...prev, newNode], 'Paste note');
          setSelectedNodeIds([id]);
          return;
        }
      } catch {
        // Clipboard permission unavailable; prompt user to press Ctrl+V directly.
      }
      showToast('Press Ctrl+V to paste a screenshot or copy a card first');
    },
    [getViewportCenterWorld, nodes, setNodes, spawnMediaCardsFromFiles, showToast]
  );

  const handleStartCardResize = (
    e: React.MouseEvent,
    node: BoardNode,
    corner: ResizeCorner
  ) => {
    if (node.locked) return;
    e.preventDefault();
    e.stopPropagation();
    cardResizeRef.current = {
      nodeId: node.id,
      corner,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: node.x,
      origY: node.y,
      origW: node.w,
      origH: estimateNodeHeight(node),
      moved: false,
      preResizeBoards: latestBoardsRef.current,
    };
  };

  const handleStartSectionDrag = (e: React.MouseEvent, sec: CanvasSection) => {
    if (spacePressed || activeTool === 'pan' || isDrawingToolActive) return;
    e.stopPropagation();
    const memberOrigins: Record<string, { x: number; y: number }> = {};
    for (const n of nodes) {
      if (!n.locked && isNodeInsideSection(n, sec)) {
        memberOrigins[n.id] = { x: n.x, y: n.y };
      }
    }
    sectionDragRef.current = {
      sectionId: sec.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origSec: { x: sec.x, y: sec.y },
      memberOrigins,
      moved: false,
      preDragBoards: latestBoardsRef.current,
    };
  };

  const handleStartSectionResize = (e: React.MouseEvent, sec: CanvasSection) => {
    e.preventDefault();
    e.stopPropagation();
    sectionResizeRef.current = {
      sectionId: sec.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origW: sec.w,
      origH: sec.h,
      moved: false,
      preResizeBoards: latestBoardsRef.current,
    };
  };

  const handleUpdateNodeField = (nodeId: string, patch: Partial<BoardNode>) => {
    setNodes((prev) => prev.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)));
  };

  const handleCreateConnection = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) return;
      const exists = edges.some((e) => e.from === fromId && e.to === toId);
      if (exists) {
        setConnectingFromId(null);
        setConnectCursorWorld(null);
        return;
      }
      const edgeId = `u-edge-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const newEdge: BoardEdge = {
        id: edgeId,
        from: fromId,
        to: toId,
        label: '',
        tone: 'human',
        userCreated: true,
      };
      setEdges((prev) => [...prev, newEdge], 'Connect cards');
      setConnectingFromId(null);
      setConnectCursorWorld(null);
      setEditingEdgeId(edgeId);
      setActiveTool('select');
    },
    [edges, setEdges]
  );

  // Native non-passive wheel listener: Ctrl+Wheel/pinch zooms around cursor; plain wheel pans vertically; Shift+Wheel pans horizontally
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const curScale = scaleRef.current;
      const curPan = panRef.current;

      if (e.ctrlKey || e.metaKey) {
        const rect = vp.getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        const rawFactor = Math.exp(-e.deltaY * 0.0022);
        const factor = Math.min(1.25, Math.max(0.8, rawFactor));
        const nextScale = Number(Math.min(2.2, Math.max(0.25, curScale * factor)).toFixed(3));
        if (nextScale === curScale) return;

        const worldX = (cx - curPan.x) / curScale;
        const worldY = (cy - curPan.y) / curScale;
        const nextPan = {
          x: Math.round((cx - worldX * nextScale) * 10) / 10,
          y: Math.round((cy - worldY * nextScale) * 10) / 10,
        };
        scaleRef.current = nextScale;
        panRef.current = nextPan;
        setScale(nextScale);
        setPan(nextPan);
        return;
      }

      if (e.shiftKey) {
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        const nextPan = { x: Math.round(curPan.x - delta), y: curPan.y };
        panRef.current = nextPan;
        setPan(nextPan);
        return;
      }

      const nextPan = {
        x: Math.round(curPan.x - e.deltaX),
        y: Math.round(curPan.y - e.deltaY),
      };
      panRef.current = nextPan;
      setPan(nextPan);
    };

    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => vp.removeEventListener('wheel', onWheel);
  }, []);

  // Global keyboard shortcuts (ignored in editable inputs): camera, manipulation, tools, delete ANY unlocked card
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showSketchModal) return;
      const editing = isEditableTarget(e.target) || isEditableTarget(document.activeElement);

      if (e.code === 'Space' && !editing) {
        const el = e.target as HTMLElement | null;
        const tag = el?.tagName?.toLowerCase();
        const isInteractive =
          tag === 'button' ||
          tag === 'a' ||
          Boolean(el?.closest('button, a, [role="button"], [role="menuitem"]'));
        if (!isInteractive) {
          e.preventDefault();
          setSpacePressed(true);
          return;
        }
      }

      if (e.key === 'Escape') {
        if (contextMenu.state.open) {
          contextMenu.closeMenu();
          return;
        }
        if (quickAddMenu) {
          setQuickAddMenu(null);
          return;
        }
        if (branchMenu) {
          setBranchMenu(null);
          return;
        }
        if (showThariqModal) {
          setShowThariqModal(false);
          return;
        }
        if (creatingBoard) {
          setCreatingBoard(false);
          setNewBoardName('');
          return;
        }
        if (renamingBoardId) {
          setRenamingBoardId(null);
          return;
        }
        if (editingSectionId) {
          endTextEdit();
          setEditingSectionId(null);
          return;
        }
        if (editingNoteId) {
          endTextEdit();
          setEditingNoteId(null);
          return;
        }
        if (connectingFromId) {
          setConnectingFromId(null);
          setConnectCursorWorld(null);
          setActiveTool('select');
          return;
        }
        if (editingEdgeId) {
          endTextEdit();
          setEditingEdgeId(null);
          return;
        }
        if (activeTool !== 'select') {
          setActiveTool('select');
          return;
        }
        setSelectedNodeIds([]);
        setShowPromptBox(false);
        return;
      }

      if (editing) return;

      const lower = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      // Ctrl/Cmd shortcuts: Duplicate (Ctrl+D), Group into Section (Ctrl+G), Copy (Ctrl+C)
      if (mod && !e.altKey) {
        if (lower === 'd' && selectedNodeIds.length > 0) {
          e.preventDefault();
          handleDuplicateNodes(selectedNodeIds);
          return;
        }
        if (lower === 'g' && selectedNodeIds.length > 0) {
          e.preventDefault();
          handleGroupIntoSection(selectedNodeIds);
          return;
        }
        if (lower === 'c' && selectedNodeIds.length > 0) {
          const picked = nodes.filter((n) => selectedNodeIds.includes(n.id));
          if (picked.length > 0) {
            copiedNodesRef.current = picked.map((n) => ({ ...n }));
            showToast(`Copied ${picked.length} card${picked.length > 1 ? 's' : ''}`);
          }
          return;
        }
        return;
      }

      if (e.altKey) return;

      // Camera shortcuts: Shift+1 Fit All, Shift+2 Zoom to Selection, 0 Reset to 100%
      if (e.shiftKey && (e.code === 'Digit1' || e.key === '!')) {
        e.preventDefault();
        fitAll();
        return;
      }
      if (e.shiftKey && (e.code === 'Digit2' || e.key === '@')) {
        e.preventDefault();
        zoomToSelection();
        return;
      }
      if (!e.shiftKey && (e.code === 'Digit0' || e.key === '0')) {
        e.preventDefault();
        resetZoom100();
        return;
      }

      // Shift+L Lock/Unlock selected cards
      if (e.shiftKey && lower === 'l' && selectedNodeIds.length > 0) {
        e.preventDefault();
        handleToggleLock(selectedNodeIds);
        return;
      }

      // Arrow keys nudge (1px, Shift+Arrow 10px)
      if (
        (e.key === 'ArrowUp' ||
          e.key === 'ArrowDown' ||
          e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight') &&
        selectedNodeIds.length > 0
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const idSet = new Set(selectedNodeIds);
        const hasUnlocked = nodes.some((n) => idSet.has(n.id) && !n.locked);
        if (!hasUnlocked) {
          showToast('Selection is locked — unlock with Shift+L');
          return;
        }
        setNodes(
          (prev) =>
            prev.map((n) =>
              idSet.has(n.id) && !n.locked ? { ...n, x: n.x + dx, y: n.y + dy } : n
            ),
          'Nudge cards'
        );
        return;
      }

      // Delete / Backspace deletes ANY selected unlocked card (including seeded cards!)
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedNodeIds.length > 0) {
        e.preventDefault();
        handleDeleteNodes(selectedNodeIds);
        return;
      }

      if (e.shiftKey) return;

      // Z-order layering: [ Send to Back, ] Bring to Front
      if (e.key === ']' && selectedNodeIds.length > 0) {
        e.preventDefault();
        handleChangeZOrder(selectedNodeIds, 'front');
        return;
      }
      if (e.key === '[' && selectedNodeIds.length > 0) {
        e.preventDefault();
        handleChangeZOrder(selectedNodeIds, 'back');
        return;
      }

      // Single-key tool switching: V Select, H Hand, P Pencil, O Circle, R Rect, A Arrow, N Pin/Note, I Image, L Connector Line, S Section Frame
      switch (lower) {
        case 'v':
          e.preventDefault();
          setConnectingFromId(null);
          setActiveTool('select');
          break;
        case 'h':
          e.preventDefault();
          setConnectingFromId(null);
          setActiveTool('pan');
          break;
        case 'p':
          e.preventDefault();
          setConnectingFromId(null);
          setActiveTool('pencil');
          break;
        case 'o':
          e.preventDefault();
          setConnectingFromId(null);
          setActiveTool('circle');
          break;
        case 'r':
          e.preventDefault();
          setConnectingFromId(null);
          setActiveTool('rect');
          break;
        case 'a':
          e.preventDefault();
          setConnectingFromId(null);
          setActiveTool('arrow');
          break;
        case 'n':
          e.preventDefault();
          setConnectingFromId(null);
          handleSpawnPinkNote();
          break;
        case 'i':
          e.preventDefault();
          pendingUploadWorldRef.current = null;
          fileInputRef.current?.click();
          break;
        case 'l':
          e.preventDefault();
          setConnectingFromId(null);
          setActiveTool('connect');
          break;
        case 's':
          e.preventDefault();
          setConnectingFromId(null);
          setActiveTool('section');
          break;
        case 'k':
          e.preventDefault();
          setConnectingFromId(null);
          setActiveTool((cur) => (cur === 'laser' ? 'select' : 'laser'));
          break;
        case 'g':
          e.preventDefault();
          setValueCheckMode((v) => !v);
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    activeTool,
    branchMenu,
    connectingFromId,
    contextMenu,
    creatingBoard,
    editingEdgeId,
    editingNoteId,
    editingSectionId,
    endTextEdit,
    fitAll,
    handleChangeZOrder,
    handleDeleteNodes,
    handleDuplicateNodes,
    handleGroupIntoSection,
    handleSpawnPinkNote,
    handleToggleLock,
    nodes,
    quickAddMenu,
    renamingBoardId,
    resetZoom100,
    selectedNodeIds,
    setNodes,
    showSketchModal,
    showThariqModal,
    showToast,
    zoomToSelection,
  ]);

  // Cards hidden inside collapsed sections
  const hiddenNodeIds = useMemo(() => {
    const hidden = new Set<string>();
    for (const sec of sections) {
      if (!sec.collapsed) continue;
      for (const n of nodes) {
        if (isNodeInsideSection(n, sec)) hidden.add(n.id);
      }
    }
    return hidden;
  }, [sections, nodes]);

  const visibleNodes = useMemo(
    () => nodes.filter((n) => !hiddenNodeIds.has(n.id)),
    [nodes, hiddenNodeIds]
  );

  // Start dragging a card (supports Alt+Drag clone, Shift+Drag axis lock, Smart Guides, Locked cards)
  const handleNodeMouseDown = (e: React.MouseEvent, node: BoardNode) => {
    if (e.button !== 0) return;
    if (isDrawingToolActive) return;
    if (spacePressed || activeTool === 'pan') return;
    e.stopPropagation();

    if (activeTool === 'connect' || connectingFromId) {
      if (!connectingFromId) {
        setConnectingFromId(node.id);
        setConnectCursorWorld(clientToWorld(e.clientX, e.clientY));
      } else if (connectingFromId !== node.id) {
        handleCreateConnection(connectingFromId, node.id);
      } else {
        setConnectingFromId(null);
        setConnectCursorWorld(null);
      }
      return;
    }

    if (node.locked && !e.altKey) {
      return;
    }

    const baseDragIds = selectedNodeIds.includes(node.id) ? selectedNodeIds : [node.id];
    const preDragBoards = latestBoardsRef.current;

    // Alt+Drag: clone card(s) and drag the freshly created clones!
    if (e.altKey) {
      const sourceNodes = nodes.filter((n) => baseDragIds.includes(n.id));
      if (sourceNodes.length === 0) return;
      const maxZ = nodes.reduce((acc, n, i) => Math.max(acc, n.zIndex ?? i + 1), nodes.length);
      const stamp = Date.now();
      const clones: BoardNode[] = sourceNodes.map((n, idx) => ({
        ...n,
        id: `clone-${stamp}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        locked: false,
        userCreated: true,
        zIndex: maxZ + idx + 1,
      }));
      const cloneIds = clones.map((c) => c.id);
      const origins: Record<string, { x: number; y: number }> = {};
      for (const c of clones) {
        origins[c.id] = { x: c.x, y: c.y };
      }
      setNodes((prev) => [...prev, ...clones]);
      setSelectedNodeIds(cloneIds);
      nodeDragRef.current = {
        ids: cloneIds,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origins,
        moved: false,
        preDragBoards,
        isAltClone: true,
      };
      return;
    }

    const unlockedIds = baseDragIds.filter((id) => {
      const n = nodes.find((x) => x.id === id);
      return Boolean(n && !n.locked);
    });
    if (unlockedIds.length === 0) return;

    const origins: Record<string, { x: number; y: number }> = {};
    for (const id of unlockedIds) {
      const n = nodes.find((x) => x.id === id);
      if (n) origins[id] = { x: n.x, y: n.y };
    }
    nodeDragRef.current = {
      ids: unlockedIds,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origins,
      moved: false,
      preDragBoards,
      isAltClone: false,
    };
  };

  const handleNodeContextMenu = (e: React.MouseEvent, node: BoardNode) => {
    if (selectedNodeIds.length > 1 && selectedNodeIds.includes(node.id)) {
      contextMenu.openMenu(e, { kind: 'multi', nodeIds: selectedNodeIds });
      return;
    }
    setSelectedNodeIds([node.id]);
    contextMenu.openMenu(e, { kind: 'card', nodeId: node.id });
  };

  const handleNodeClick = (e: React.MouseEvent, node: BoardNode) => {
    if (isDrawingToolActive || spacePressed || activeTool === 'pan') return;
    e.stopPropagation();
    if (activeTool === 'connect' || connectingFromId) return;
    if (nodeDragRef.current?.moved) return;

    if (e.shiftKey) {
      setSelectedNodeIds((prev) =>
        prev.includes(node.id) ? prev.filter((id) => id !== node.id) : [...prev, node.id]
      );
      setShowPromptBox(true);
      return;
    }

    setSelectedNodeIds([node.id]);

    // Pink handwritten notes enter inline editing directly on click (unless locked)!
    if ((node.kind === 'human_prompt' || node.customKind === 'sticky_note') && !node.locked) {
      setShowPromptBox(false);
      beginTextEdit('Edit note');
      setEditingNoteId(node.id);
      return;
    }

    setEditingNoteId(null);
    setShowPromptBox(!node.userCreated);
    setInlineSegments(buildCanvasSegments(node));
    setNoteText(
      node.kind === 'sketch_to_world'
        ? gameId === 'space-hoops'
          ? 'Keep the solid backboard frame and make the rim glow pop on green releases.'
          : 'Keep the 1:1 road alignment on Level 1, widen the bridge tower pad by 15%.'
        : node.redCircle?.label
        ? `Adjust "${node.title || 'marked area'}" (${node.redCircle.label}).`
        : `Refine "${getNodeDisplayName(node)}".`
    );
    setAttachments(
      node.image && (!node.mediaKind || node.mediaKind === 'image')
        ? [{ name: `${(node.title || node.id).slice(0, 22)}.webp`, previewUrl: node.image }]
        : []
    );
  };

  // Start drawing on the infinite 4-quadrant SVG layer (z-30 ABOVE cards!)
  const handleDrawLayerMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isDrawingToolActive) return;
    if (e.button !== 0) return;
    if (spacePressed) {
      isPanningRef.current = true;
      panOriginRef.current = { sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
      return;
    }
    e.stopPropagation();
    const pt = clientToWorld(e.clientX, e.clientY);
    const id = `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const drawKind = activeTool as DrawTool;

    if (drawKind === 'pin') {
      activeStrokeIdRef.current = null;
      setStrokes((prev) => {
        const nextPin = prev.filter((s) => s.kind === 'pin').length + 1;
        return [...prev, { id, kind: 'pin', points: [pt], color: '#e11d74', pinIndex: nextPin }];
      }, 'Drop pin');
      return;
    }

    strokeOriginRef.current = latestBoardsRef.current;
    activeStrokeIdRef.current = id;
    setStrokes((prev) => [...prev, { id, kind: drawKind, points: [pt, pt], color: '#e11d74' }]);
  };

  const handleCanvasBackgroundMouseDown = (e: React.MouseEvent) => {
    if (e.button === 2) return;
    if (isDrawingToolActive && !spacePressed) return;

    if (quickAddMenu) setQuickAddMenu(null);
    if (branchMenu) setBranchMenu(null);

    if (editingNoteId) {
      endTextEdit();
      setEditingNoteId(null);
    }

    if (editingSectionId) {
      endTextEdit();
      setEditingSectionId(null);
    }

    if (connectingFromId) {
      setConnectingFromId(null);
      setConnectCursorWorld(null);
      return;
    }

    if (editingEdgeId) {
      endTextEdit();
      setEditingEdgeId(null);
    }

    // Infinite 4-quadrant Pan if Pan tool active, Space held, or middle mouse button
    if (activeTool === 'pan' || spacePressed || e.button === 1) {
      if (e.button === 1) e.preventDefault();
      isPanningRef.current = true;
      panOriginRef.current = { sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
      return;
    }

    // Laser pointer (K): ephemeral glowing trail that fades out after 1.5s (never saved to strokes history)
    if (activeTool === 'laser' && e.button === 0) {
      e.preventDefault();
      if (laserTimerRef.current !== null) {
        window.clearTimeout(laserTimerRef.current);
        laserTimerRef.current = null;
      }
      const pt = clientToWorld(e.clientX, e.clientY);
      laserActiveRef.current = true;
      setLaserFading(false);
      setLaserTrail([pt]);
      return;
    }

    // Section Frame tool (S): drag to draw a section frame (or single-click for default frame)
    if (activeTool === 'section' && e.button === 0) {
      const pt = clientToWorld(e.clientX, e.clientY);
      sectionDrawStartRef.current = pt;
      setSectionDrawBox({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
      return;
    }

    // Select tool on empty canvas -> start Marquee multi-select (or open Quick-Add menu on clean click)
    if (activeTool === 'select' && e.button === 0) {
      const hadSelection = selectedNodeIds.length > 0 || Boolean(editingNoteId);
      bgClickStartRef.current = { clientX: e.clientX, clientY: e.clientY, hadSelection };
      const pt = clientToWorld(e.clientX, e.clientY);
      marqueeStartRef.current = pt;
      setMarqueeBox({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
      if (!e.shiftKey) {
        setSelectedNodeIds([]);
        setShowPromptBox(false);
      }
    }
  };

  const openQuickAddAtClient = useCallback(
    (clientX: number, clientY: number) => {
      const vp = viewportRef.current;
      if (!vp) return;
      const rect = vp.getBoundingClientRect();
      const worldPt = clientToWorld(clientX, clientY);
      const sx = Math.max(76, Math.min(rect.width - 216, clientX - rect.left));
      const sy = Math.max(60, Math.min(rect.height - 178, clientY - rect.top));
      setQuickAddMenu({
        screenX: Math.round(sx),
        screenY: Math.round(sy),
        worldX: Math.round(worldPt.x),
        worldY: Math.round(worldPt.y),
      });
    },
    [clientToWorld]
  );

  const handleCanvasBackgroundDoubleClick = (e: React.MouseEvent) => {
    if (isDrawingToolActive || spacePressed || activeTool === 'pan' || activeTool === 'section') return;
    if (e.target !== e.currentTarget) return;
    openQuickAddAtClient(e.clientX, e.clientY);
  };

  const handleCanvasBackgroundContextMenu = (e: React.MouseEvent) => {
    const worldPt = clientToWorld(e.clientX, e.clientY);
    setQuickAddMenu(null);
    setBranchMenu(null);
    contextMenu.openMenu(e, {
      kind: 'background',
      worldX: Math.round(worldPt.x),
      worldY: Math.round(worldPt.y),
    });
  };

  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    if (laserActiveRef.current) {
      const pt = clientToWorld(e.clientX, e.clientY);
      setLaserTrail((prev) => (prev.length > 90 ? [...prev.slice(-89), pt] : [...prev, pt]));
      return;
    }
    if (connectingFromId) {
      setConnectCursorWorld(clientToWorld(e.clientX, e.clientY));
    }

    if (activeStrokeIdRef.current) {
      const pt = clientToWorld(e.clientX, e.clientY);
      const sid = activeStrokeIdRef.current;
      setStrokes((prev) =>
        prev.map((st) => {
          if (st.id !== sid) return st;
          if (st.kind === 'pencil') {
            return { ...st, points: [...st.points, pt] };
          }
          return { ...st, points: [st.points[0], pt] };
        })
      );
      return;
    }

    // Corner resize selected card
    if (cardResizeRef.current) {
      const rz = cardResizeRef.current;
      const dx = (e.clientX - rz.startClientX) / scale;
      const dy = (e.clientY - rz.startClientY) / scale;
      if (!rz.moved && Math.hypot(dx, dy) < 2) return;
      rz.moved = true;

      let nextX = rz.origX;
      let nextY = rz.origY;
      let nextW = rz.origW;
      let nextH = rz.origH;

      if (rz.corner === 'se' || rz.corner === 'ne') {
        nextW = Math.min(960, Math.max(180, Math.round(rz.origW + dx)));
      } else {
        const clampedW = Math.min(960, Math.max(180, Math.round(rz.origW - dx)));
        nextX = Math.round(rz.origX + (rz.origW - clampedW));
        nextW = clampedW;
      }

      if (rz.corner === 'se' || rz.corner === 'sw') {
        nextH = Math.min(840, Math.max(96, Math.round(rz.origH + dy)));
      } else {
        const clampedH = Math.min(840, Math.max(96, Math.round(rz.origH - dy)));
        nextY = Math.round(rz.origY + (rz.origH - clampedH));
        nextH = clampedH;
      }

      setNodes((prev) =>
        prev.map((n) =>
          n.id === rz.nodeId ? { ...n, x: nextX, y: nextY, w: nextW, h: nextH } : n
        )
      );
      return;
    }

    // Section drag (moves section + contained unlocked cards together)
    if (sectionDragRef.current) {
      const sd = sectionDragRef.current;
      const dxScreen = e.clientX - sd.startClientX;
      const dyScreen = e.clientY - sd.startClientY;
      if (!sd.moved && Math.hypot(dxScreen, dyScreen) < 3) return;
      sd.moved = true;
      const dxWorld = Math.round(dxScreen / scale);
      const dyWorld = Math.round(dyScreen / scale);
      updateCurrentBoardLive((prev) => ({
        ...prev,
        sections: (prev.sections ?? []).map((s) =>
          s.id === sd.sectionId
            ? { ...s, x: sd.origSec.x + dxWorld, y: sd.origSec.y + dyWorld }
            : s
        ),
        nodes: prev.nodes.map((n) => {
          const orig = sd.memberOrigins[n.id];
          if (!orig) return n;
          return { ...n, x: orig.x + dxWorld, y: orig.y + dyWorld };
        }),
      }));
      return;
    }

    // Section resize
    if (sectionResizeRef.current) {
      const sr = sectionResizeRef.current;
      const dx = (e.clientX - sr.startClientX) / scale;
      const dy = (e.clientY - sr.startClientY) / scale;
      if (!sr.moved && Math.hypot(dx, dy) < 2) return;
      sr.moved = true;
      const nextW = Math.max(240, Math.round(sr.origW + dx));
      const nextH = Math.max(160, Math.round(sr.origH + dy));
      setSections((prev) =>
        prev.map((s) => (s.id === sr.sectionId ? { ...s, w: nextW, h: nextH } : s))
      );
      return;
    }

    // Section draw tool (S)
    if (sectionDrawStartRef.current) {
      const pt = clientToWorld(e.clientX, e.clientY);
      const start = sectionDrawStartRef.current;
      setSectionDrawBox({ x1: start.x, y1: start.y, x2: pt.x, y2: pt.y });
      return;
    }

    // Card drag with Shift+Drag axis lock & Smart Guides (Alt disables snapping)
    if (nodeDragRef.current) {
      const drag = nodeDragRef.current;
      const dxScreen = e.clientX - drag.startClientX;
      const dyScreen = e.clientY - drag.startClientY;
      if (!drag.moved && Math.hypot(dxScreen, dyScreen) < 3) return;
      drag.moved = true;
      let dxWorld = dxScreen / scale;
      let dyWorld = dyScreen / scale;

      // Shift+Drag locks movement strictly to horizontal or vertical axis
      if (e.shiftKey) {
        if (Math.abs(dxWorld) >= Math.abs(dyWorld)) {
          dyWorld = 0;
        } else {
          dxWorld = 0;
        }
      }

      const idSet = new Set(drag.ids);
      const activeGuides: SmartGuideLine[] = [];

      // Smart Guides: snap dragged bounding box edges/centers to nearby visible cards (Alt disables snapping)
      if (!e.altKey) {
        let dragMinX = Infinity;
        let dragMinY = Infinity;
        let dragMaxX = -Infinity;
        let dragMaxY = -Infinity;
        for (const id of drag.ids) {
          const n = nodes.find((x) => x.id === id);
          const orig = drag.origins[id];
          if (!n || !orig) continue;
          const nx = orig.x + dxWorld;
          const ny = orig.y + dyWorld;
          dragMinX = Math.min(dragMinX, nx);
          dragMinY = Math.min(dragMinY, ny);
          dragMaxX = Math.max(dragMaxX, nx + n.w);
          dragMaxY = Math.max(dragMaxY, ny + estimateNodeHeight(n));
        }

        if (Number.isFinite(dragMinX)) {
          const threshold = Math.min(14, Math.max(6, 8 / Math.max(scale, 0.4)));
          const dragCx = (dragMinX + dragMaxX) / 2;
          const dragCy = (dragMinY + dragMaxY) / 2;
          const dragXs = [
            { val: dragMinX, isCenter: false },
            { val: dragCx, isCenter: true },
            { val: dragMaxX, isCenter: false },
          ];
          const dragYs = [
            { val: dragMinY, isCenter: false },
            { val: dragCy, isCenter: true },
            { val: dragMaxY, isCenter: false },
          ];

          let bestSnapX: { delta: number; abs: number; line: SmartGuideLine } | null = null;
          let bestSnapY: { delta: number; abs: number; line: SmartGuideLine } | null = null;

          for (const other of visibleNodes) {
            if (idSet.has(other.id)) continue;
            const oh = estimateNodeHeight(other);
            const oLeft = other.x;
            const oCx = other.x + other.w / 2;
            const oRight = other.x + other.w;
            const oTop = other.y;
            const oCy = other.y + oh / 2;
            const oBottom = other.y + oh;

            const targetXs = [
              { val: oLeft, isCenter: false },
              { val: oCx, isCenter: true },
              { val: oRight, isCenter: false },
            ];
            for (const dxCand of dragXs) {
              for (const tx of targetXs) {
                const diff = tx.val - dxCand.val;
                const abs = Math.abs(diff);
                if (abs <= threshold && (!bestSnapX || abs < bestSnapX.abs)) {
                  bestSnapX = {
                    delta: diff,
                    abs,
                    line: {
                      type: 'v',
                      pos: tx.val,
                      start: Math.min(dragMinY, oTop) - 24,
                      end: Math.max(dragMaxY, oBottom) + 24,
                      tone: dxCand.isCenter && tx.isCenter ? 'magenta' : 'indigo',
                    },
                  };
                }
              }
            }

            const targetYs = [
              { val: oTop, isCenter: false },
              { val: oCy, isCenter: true },
              { val: oBottom, isCenter: false },
            ];
            for (const dyCand of dragYs) {
              for (const ty of targetYs) {
                const diff = ty.val - dyCand.val;
                const abs = Math.abs(diff);
                if (abs <= threshold && (!bestSnapY || abs < bestSnapY.abs)) {
                  bestSnapY = {
                    delta: diff,
                    abs,
                    line: {
                      type: 'h',
                      pos: ty.val,
                      start: Math.min(dragMinX, oLeft) - 24,
                      end: Math.max(dragMaxX, oRight) + 24,
                      tone: dyCand.isCenter && ty.isCenter ? 'magenta' : 'indigo',
                    },
                  };
                }
              }
            }
          }

          if (bestSnapX) {
            dxWorld += bestSnapX.delta;
            activeGuides.push(bestSnapX.line);
          }
          if (bestSnapY) {
            dyWorld += bestSnapY.delta;
            activeGuides.push(bestSnapY.line);
          }
        }
      }

      setSmartGuides(activeGuides);
      setNodes((prev) =>
        prev.map((n) => {
          if (!idSet.has(n.id)) return n;
          const orig = drag.origins[n.id];
          if (!orig) return n;
          return {
            ...n,
            x: Math.round(orig.x + dxWorld),
            y: Math.round(orig.y + dyWorld),
          };
        })
      );
      return;
    }

    if (marqueeStartRef.current) {
      const pt = clientToWorld(e.clientX, e.clientY);
      const start = marqueeStartRef.current;
      setMarqueeBox({ x1: start.x, y1: start.y, x2: pt.x, y2: pt.y });
      const minX = Math.min(start.x, pt.x);
      const maxX = Math.max(start.x, pt.x);
      const minY = Math.min(start.y, pt.y);
      const maxY = Math.max(start.y, pt.y);
      if (maxX - minX > 6 || maxY - minY > 6) {
        const hitIds = visibleNodes
          .filter((n) => {
            const nh = estimateNodeHeight(n);
            return n.x < maxX && n.x + n.w > minX && n.y < maxY && n.y + nh > minY;
          })
          .map((n) => n.id);
        setSelectedNodeIds(hitIds);
      }
      return;
    }

    // ZERO pan clamping — infinite 4-quadrant camera pan!
    if (!isPanningRef.current) return;
    setPan({
      x: panOriginRef.current.px + (e.clientX - panOriginRef.current.sx),
      y: panOriginRef.current.py + (e.clientY - panOriginRef.current.sy),
    });
  };

  const handleCanvasMouseUp = (e?: React.MouseEvent) => {
    isPanningRef.current = false;
    setSmartGuides([]);

    if (activeStrokeIdRef.current) {
      activeStrokeIdRef.current = null;
      const origin = strokeOriginRef.current;
      strokeOriginRef.current = null;
      commitGestureDelta(origin, 'Draw mark');
    }

    if (cardResizeRef.current) {
      const rz = cardResizeRef.current;
      cardResizeRef.current = null;
      if (rz.moved) {
        commitGestureDelta(rz.preResizeBoards, 'Resize card');
      }
    }

    if (sectionDragRef.current) {
      const sd = sectionDragRef.current;
      sectionDragRef.current = null;
      if (sd.moved) {
        commitGestureDelta(sd.preDragBoards, 'Move section');
      }
    }

    if (sectionResizeRef.current) {
      const sr = sectionResizeRef.current;
      sectionResizeRef.current = null;
      if (sr.moved) {
        commitGestureDelta(sr.preResizeBoards, 'Resize section');
      }
    }

    if (sectionDrawStartRef.current) {
      const box = sectionDrawBox;
      const start = sectionDrawStartRef.current;
      sectionDrawStartRef.current = null;
      setSectionDrawBox(null);
      const w = box ? Math.abs(box.x2 - box.x1) : 0;
      const h = box ? Math.abs(box.y2 - box.y1) : 0;
      if (w > 40 && h > 40 && box) {
        handleSpawnSectionAt(
          { x: Math.min(box.x1, box.x2), y: Math.min(box.y1, box.y2) },
          { w, h }
        );
      } else {
        handleSpawnSectionAt({ x: start.x, y: start.y }, { w: 460, h: 320 });
      }
      return;
    }

    const bgClick = bgClickStartRef.current;
    bgClickStartRef.current = null;
    if (nodeDragRef.current) {
      const drag = nodeDragRef.current;
      const wasMoved = drag.moved;
      if (wasMoved) {
        commitGestureDelta(
          drag.preDragBoards,
          drag.isAltClone ? 'Clone card' : drag.ids.length > 1 ? 'Move cards' : 'Move card'
        );
      } else if (drag.isAltClone) {
        // Revert unmoved Alt+Click clone so accidental Alt+Clicks never stack duplicates
        setBoardsLive(drag.preDragBoards);
        latestBoardsRef.current = drag.preDragBoards;
      }
      window.setTimeout(() => {
        if (nodeDragRef.current && nodeDragRef.current.moved === wasMoved) {
          nodeDragRef.current = null;
        }
      }, 0);
      if (!wasMoved) {
        nodeDragRef.current = null;
      }
    }
    if (marqueeStartRef.current) {
      marqueeStartRef.current = null;
      setMarqueeBox(null);
    }
    // Clean single click on empty canvas (no drag, nothing already selected) opens Quick-Add menu
    if (
      e &&
      bgClick &&
      !bgClick.hadSelection &&
      Math.hypot(e.clientX - bgClick.clientX, e.clientY - bgClick.clientY) < 5
    ) {
      openQuickAddAtClient(e.clientX, e.clientY);
    }
  };

  const handleViewportDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      setIsFileDragOver(true);
    }
  };

  const handleViewportDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) {
      setIsFileDragOver(false);
    }
  };

  const handleViewportDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsFileDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const pt = clientToWorld(e.clientX, e.clientY);
      spawnMediaCardsFromFiles(Array.from(e.dataTransfer.files), pt);
    }
  };

  // ULTRA-CLEAN THIN SOLID INDIGO BRANCHING ARROWS (parent bottom-center -> child top-center, or side-to-side)
  const edgePaths = useMemo(() => {
    const byId = new Map(visibleNodes.map((n) => [n.id, n]));
    return edges
      .map((edge) => {
        const from = byId.get(edge.from);
        const to = byId.get(edge.to);
        if (!from || !to) return null;

        const fh = estimateNodeHeight(from);
        const th = estimateNodeHeight(to);
        const fCx = from.x + from.w / 2;
        const fCy = from.y + fh / 2;
        const tCx = to.x + to.w / 2;
        const tCy = to.y + th / 2;

        const verticalBelow = to.y >= from.y + fh - 16;
        const verticalAbove = from.y >= to.y + th - 16;

        if (verticalBelow || verticalAbove) {
          const x1 = fCx;
          const y1 = verticalBelow ? from.y + fh + 2 : from.y - 2;
          const x2 = tCx;
          const y2 = verticalBelow ? to.y - 4 : to.y + th + 4;
          const span = Math.max(36, Math.abs(y2 - y1) * 0.5);
          const cy1 = verticalBelow ? y1 + span : y1 - span;
          const cy2 = verticalBelow ? y2 - span : y2 + span;
          return {
            ...edge,
            d: `M ${x1} ${y1} C ${x1} ${cy1}, ${x2} ${cy2}, ${x2} ${y2}`,
            mx: (x1 + x2) / 2,
            my: (y1 + y2) / 2,
          };
        }

        const dx = tCx - fCx;
        const x1 = dx >= 0 ? from.x + from.w + 2 : from.x - 2;
        const y1 = fCy;
        const x2 = dx >= 0 ? to.x - 4 : to.x + to.w + 4;
        const y2 = tCy;
        const span = Math.max(34, Math.abs(x2 - x1) * 0.48);
        const cx1 = dx >= 0 ? x1 + span : x1 - span;
        const cx2 = dx >= 0 ? x2 - span : x2 + span;
        return {
          ...edge,
          d: `M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`,
          mx: (x1 + x2) / 2,
          my: (y1 + y2) / 2,
        };
      })
      .filter(Boolean) as (BoardEdge & { d: string; mx: number; my: number })[];
  }, [visibleNodes, edges]);

  const connectingPreviewLine = useMemo(() => {
    if (!connectingFromId || !connectCursorWorld) return null;
    const from = nodes.find((n) => n.id === connectingFromId);
    if (!from) return null;
    const fh = estimateNodeHeight(from);
    return {
      x1: from.x + from.w / 2,
      y1: from.y + fh / 2,
      x2: connectCursorWorld.x,
      y2: connectCursorWorld.y,
    };
  }, [connectingFromId, connectCursorWorld, nodes]);

  const selectedLabels = useMemo(
    () =>
      selectedNodeIds.map((id) => {
        const n = nodes.find((x) => x.id === id);
        return n ? getNodeDisplayName(n) : id;
      }),
    [selectedNodeIds, nodes]
  );

  const handleQueueSelectedCanvas = () => {
    const serialized = inlineSegments
      .map((s) => (s.type === 'media' ? `[${s.mediaName}]` : s.text || ''))
      .join('')
      .trim();
    const finalNote = serialized || noteText.trim();
    if (!finalNote || selectedLabels.length === 0) return;
    const segAttachments: AttachedMedia[] = inlineSegments
      .filter((s) => s.type === 'media' && s.mediaName)
      .map((s) => ({ name: s.mediaName!, previewUrl: s.mediaUrl }));
    onAddToReviewQueue({
      targetId: selectedNodeIds[0],
      targetName: selectedLabels.join(', '),
      tab: 'canvas',
      note: finalNote,
      attachments: segAttachments.length > 0 ? segAttachments : attachments,
      action: 'note',
    });
    setJustQueuedMsg('Added');
    window.setTimeout(() => setJustQueuedMsg(null), 1500);
  };

  // Filtered boards & card search hits for sidebar
  const sidebarSearchTrim = sidebarSearch.trim().toLowerCase();
  const filteredBoards = useMemo(() => {
    return gameBoards
      .map((board) => {
        if (!sidebarSearchTrim) {
          return { board, matchingNodes: [] as BoardNode[], matchedBoardName: true };
        }
        const matchedBoardName = board.name.toLowerCase().includes(sidebarSearchTrim);
        const matchingNodes = board.nodes.filter((n) => {
          const hay = `${n.title || ''} ${n.caption || ''} ${n.subtitle || ''} ${
            n.body || ''
          }`.toLowerCase();
          return hay.includes(sidebarSearchTrim);
        });
        return { board, matchingNodes, matchedBoardName };
      })
      .filter((entry) => entry.matchedBoardName || entry.matchingNodes.length > 0);
  }, [gameBoards, sidebarSearchTrim]);

  // Dynamic Minimap viewport rectangle in world coordinates
  const minimapViewportRect = useMemo(() => {
    const vx = -pan.x / Math.max(scale, 0.1);
    const vy = -pan.y / Math.max(scale, 0.1);
    const vw = viewportSize.w / Math.max(scale, 0.1);
    const vh = viewportSize.h / Math.max(scale, 0.1);
    return { x: vx, y: vy, w: vw, h: vh };
  }, [pan, scale, viewportSize]);

  const minimapViewBox = useMemo(() => {
    const minX = Math.min(worldBounds.minX, minimapViewportRect.x) - 24;
    const minY = Math.min(worldBounds.minY, minimapViewportRect.y) - 24;
    const maxX = Math.max(worldBounds.maxX, minimapViewportRect.x + minimapViewportRect.w) + 24;
    const maxY = Math.max(worldBounds.maxY, minimapViewportRect.y + minimapViewportRect.h) + 24;
    return {
      minX,
      minY,
      w: Math.max(600, maxX - minX),
      h: Math.max(440, maxY - minY),
    };
  }, [worldBounds, minimapViewportRect]);

  // Interactive Minimap: click anywhere or drag viewport box to pan camera smoothly
  const handleMinimapMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const svg = minimapSvgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const vb = { ...minimapViewBox };
    const curScale = scaleRef.current;
    const vpSize = viewportSizeRef.current;

    const toWorld = (clientX: number, clientY: number) => ({
      x: vb.minX + ((clientX - rect.left) / Math.max(1, rect.width)) * vb.w,
      y: vb.minY + ((clientY - rect.top) / Math.max(1, rect.height)) * vb.h,
    });

    const startWorld = toWorld(e.clientX, e.clientY);
    const vpRect = minimapViewportRect;
    const insideVpBox =
      startWorld.x >= vpRect.x &&
      startWorld.x <= vpRect.x + vpRect.w &&
      startWorld.y >= vpRect.y &&
      startWorld.y <= vpRect.y + vpRect.h;

    const vpCenterX = vpRect.x + vpRect.w / 2;
    const vpCenterY = vpRect.y + vpRect.h / 2;
    const grabOffsetX = insideVpBox ? startWorld.x - vpCenterX : 0;
    const grabOffsetY = insideVpBox ? startWorld.y - vpCenterY : 0;

    const panToClient = (clientX: number, clientY: number) => {
      const wPt = toWorld(clientX, clientY);
      const targetCenterX = wPt.x - grabOffsetX;
      const targetCenterY = wPt.y - grabOffsetY;
      const nextPan = {
        x: Math.round(vpSize.w / 2 - targetCenterX * curScale),
        y: Math.round(vpSize.h / 2 - targetCenterY * curScale),
      };
      panRef.current = nextPan;
      setPan(nextPan);
    };

    if (!insideVpBox) {
      panToClient(e.clientX, e.clientY);
    }

    document.body.style.cursor = 'grabbing';
    document.body.style.userSelect = 'none';

    const onMove = (ev: MouseEvent) => {
      panToClient(ev.clientX, ev.clientY);
    };
    const onUp = () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Context menu items & title for Background, Single Card, Multi-Selection, Edge, and Section
  const { contextMenuItems, contextMenuTitle } = useMemo<{
    contextMenuItems: ContextMenuItem[];
    contextMenuTitle?: string;
  }>(() => {
    const target = contextMenu.state.target;
    if (!target) return { contextMenuItems: [] };

    if (target.kind === 'background') {
      return {
        contextMenuTitle: currentBoard.name,
        contextMenuItems: [
          {
            id: 'bg-new-note',
            label: 'New Note',
            icon: <StickyNote className="w-3.5 h-3.5" />,
            shortcut: 'N',
            onSelect: () => handleSpawnPinkNoteAt({ x: target.worldX, y: target.worldY }),
          },
          {
            id: 'bg-new-section',
            label: 'New Section',
            icon: <Frame className="w-3.5 h-3.5" />,
            shortcut: 'S',
            onSelect: () => handleSpawnSectionAt({ x: target.worldX, y: target.worldY }),
          },
          {
            id: 'bg-paste',
            label: 'Paste',
            icon: <Clipboard className="w-3.5 h-3.5" />,
            shortcut: 'Ctrl+V',
            onSelect: () => {
              void handlePasteAt({ x: target.worldX, y: target.worldY });
            },
          },
          {
            id: 'bg-fit-all',
            label: 'Fit All',
            icon: <Maximize2 className="w-3.5 h-3.5" />,
            shortcut: 'Shift+1',
            dividerBefore: true,
            onSelect: fitAll,
          },
        ],
      };
    }

    if (target.kind === 'card') {
      const card = nodes.find((n) => n.id === target.nodeId);
      if (!card) return { contextMenuItems: [] };
      return {
        contextMenuTitle: getNodeDisplayName(card),
        contextMenuItems: [
          {
            id: 'card-pick',
            label: card.selectedByBoss ? 'Remove Streamer Pick' : 'Streamer Pick',
            icon: <Check className="w-3.5 h-3.5" />,
            onSelect: () => handleTogglePick(card.id),
          },
          {
            id: 'card-cross',
            label: card.crossedOut ? 'Restore Card' : 'Cross Out',
            icon: <X className="w-3.5 h-3.5" />,
            onSelect: () => handleToggleCrossOut(card.id),
          },
          {
            id: 'card-lock',
            label: card.locked ? 'Unlock Card' : 'Lock Card',
            icon: card.locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />,
            shortcut: 'Shift+L',
            onSelect: () => handleToggleLock([card.id]),
          },
          {
            id: 'card-dup',
            label: 'Duplicate',
            icon: <Copy className="w-3.5 h-3.5" />,
            shortcut: 'Ctrl+D',
            dividerBefore: true,
            onSelect: () => handleDuplicateNodes([card.id]),
          },
          {
            id: 'card-front',
            label: 'Bring to Front',
            icon: <ArrowUp className="w-3.5 h-3.5" />,
            shortcut: ']',
            onSelect: () => handleChangeZOrder([card.id], 'front'),
          },
          {
            id: 'card-back',
            label: 'Send to Back',
            icon: <ArrowDown className="w-3.5 h-3.5" />,
            shortcut: '[',
            onSelect: () => handleChangeZOrder([card.id], 'back'),
          },
          {
            id: 'card-promote',
            label: 'Promote Winner → Game Bible',
            icon: <Trophy className="w-3.5 h-3.5" />,
            dividerBefore: true,
            onSelect: () => handlePromoteToBible(card),
          },
          {
            id: 'card-story',
            label: 'Send to Story',
            icon: <GitBranch className="w-3.5 h-3.5" />,
            onSelect: () => handleSendToStory(card),
          },
          ...(card.image && (!card.mediaKind || card.mediaKind === 'image')
            ? [
                {
                  id: 'card-palette',
                  label: 'Extract Color Swatches',
                  icon: <Palette className="w-3.5 h-3.5" />,
                  dividerBefore: true,
                  onSelect: () => {
                    void handleExtractCardPalette(card);
                  },
                },
                {
                  id: 'card-pin-floating',
                  label: 'Pin floating ref',
                  icon: <Pin className="w-3.5 h-3.5" />,
                  onSelect: () => pinFloatingReference(card.image!, getNodeDisplayName(card)),
                },
              ]
            : []),
          {
            id: 'card-stamp-fire',
            sectionLabel: 'Quick Stamp',
            dividerBefore: true,
            label: `${card.stamp === '🔥' ? 'Remove' : 'Stamp'} 🔥 Hot`,
            onSelect: () => handleToggleCardStamp(card.id, '🔥'),
          },
          {
            id: 'card-stamp-star',
            label: `${card.stamp === '⭐' ? 'Remove' : 'Stamp'} ⭐ Hero`,
            onSelect: () => handleToggleCardStamp(card.id, '⭐'),
          },
          {
            id: 'card-stamp-q',
            label: `${card.stamp === '❓' ? 'Remove' : 'Stamp'} ❓ Question`,
            onSelect: () => handleToggleCardStamp(card.id, '❓'),
          },
          {
            id: 'card-stamp-warn',
            label: `${card.stamp === '⚠' ? 'Remove' : 'Stamp'} ⚠ Risk`,
            onSelect: () => handleToggleCardStamp(card.id, '⚠'),
          },
          {
            id: 'card-delete',
            label: 'Delete',
            icon: <Trash2 className="w-3.5 h-3.5" />,
            shortcut: 'Del',
            danger: true,
            disabled: Boolean(card.locked),
            dividerBefore: true,
            onSelect: () => handleDeleteNodes([card.id]),
          },
        ],
      };
    }

    if (target.kind === 'multi') {
      const ids = target.nodeIds;
      const unlockedCount = nodes.filter((n) => ids.includes(n.id) && !n.locked).length;
      return {
        contextMenuTitle: `${ids.length} Cards Selected`,
        contextMenuItems: [
          {
            id: 'm-align-left',
            sectionLabel: 'Align & Distribute',
            label: 'Align Left',
            icon: <AlignIcon kind="left" />,
            disabled: unlockedCount < 2,
            onSelect: () => handleAlignNodes('left', ids),
          },
          {
            id: 'm-align-center',
            label: 'Align Center',
            icon: <AlignIcon kind="center" />,
            disabled: unlockedCount < 2,
            onSelect: () => handleAlignNodes('center', ids),
          },
          {
            id: 'm-align-right',
            label: 'Align Right',
            icon: <AlignIcon kind="right" />,
            disabled: unlockedCount < 2,
            onSelect: () => handleAlignNodes('right', ids),
          },
          {
            id: 'm-align-top',
            label: 'Align Top',
            icon: <AlignIcon kind="top" />,
            disabled: unlockedCount < 2,
            onSelect: () => handleAlignNodes('top', ids),
          },
          {
            id: 'm-align-middle',
            label: 'Align Middle',
            icon: <AlignIcon kind="middle" />,
            disabled: unlockedCount < 2,
            onSelect: () => handleAlignNodes('middle', ids),
          },
          {
            id: 'm-align-bottom',
            label: 'Align Bottom',
            icon: <AlignIcon kind="bottom" />,
            disabled: unlockedCount < 2,
            onSelect: () => handleAlignNodes('bottom', ids),
          },
          {
            id: 'm-dist-h',
            label: 'Distribute Horizontally',
            icon: <AlignIcon kind="distH" />,
            disabled: unlockedCount < 3,
            onSelect: () => handleDistributeNodes('h', ids),
          },
          {
            id: 'm-dist-v',
            label: 'Distribute Vertically',
            icon: <AlignIcon kind="distV" />,
            disabled: unlockedCount < 3,
            onSelect: () => handleDistributeNodes('v', ids),
          },
          {
            id: 'm-tidy',
            label: 'Tidy Grid',
            icon: <LayoutGrid className="w-3.5 h-3.5" />,
            disabled: unlockedCount < 2,
            onSelect: () => handleTidyGrid(ids),
          },
          {
            id: 'm-group',
            label: 'Group into Section',
            icon: <Frame className="w-3.5 h-3.5" />,
            shortcut: 'Ctrl+G',
            dividerBefore: true,
            onSelect: () => handleGroupIntoSection(ids),
          },
          {
            id: 'm-delete',
            label: `Delete All (${ids.length})`,
            icon: <Trash2 className="w-3.5 h-3.5" />,
            shortcut: 'Del',
            danger: true,
            disabled: unlockedCount === 0,
            dividerBefore: true,
            onSelect: () => handleDeleteNodes(ids),
          },
        ],
      };
    }

    if (target.kind === 'edge') {
      const edge = edges.find((ed) => ed.id === target.edgeId);
      if (!edge) return { contextMenuItems: [] };
      return {
        contextMenuTitle: edge.label?.trim() ? `Arrow "${edge.label}"` : 'Connection Arrow',
        contextMenuItems: [
          {
            id: 'edge-edit',
            label: 'Edit label',
            icon: <Pencil className="w-3.5 h-3.5" />,
            onSelect: () => {
              beginTextEdit('Edit arrow label');
              setEditingEdgeId(edge.id);
            },
          },
          {
            id: 'edge-delete',
            label: 'Delete',
            icon: <Trash2 className="w-3.5 h-3.5" />,
            danger: true,
            dividerBefore: true,
            onSelect: () => handleDeleteEdge(edge.id),
          },
        ],
      };
    }

    if (target.kind === 'section') {
      const sec = sections.find((s) => s.id === target.sectionId);
      if (!sec) return { contextMenuItems: [] };
      return {
        contextMenuTitle: sec.title,
        contextMenuItems: [
          {
            id: 'sec-rename',
            label: 'Rename Section',
            icon: <Pencil className="w-3.5 h-3.5" />,
            onSelect: () => {
              beginTextEdit('Rename section');
              setEditingSectionId(sec.id);
            },
          },
          {
            id: 'sec-collapse',
            label: sec.collapsed ? 'Expand Section' : 'Collapse Section',
            icon: sec.collapsed ? (
              <ChevronRight className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            ),
            onSelect: () => handleToggleSectionCollapse(sec.id),
          },
          {
            id: 'sec-delete-frame',
            label: 'Remove Frame Only',
            icon: <Trash2 className="w-3.5 h-3.5" />,
            dividerBefore: true,
            onSelect: () => handleDeleteSection(sec.id, false),
          },
          {
            id: 'sec-delete-all',
            label: 'Delete Section & Cards',
            icon: <Trash2 className="w-3.5 h-3.5" />,
            danger: true,
            onSelect: () => handleDeleteSection(sec.id, true),
          },
        ],
      };
    }

    return { contextMenuItems: [] };
  }, [
    beginTextEdit,
    contextMenu.state.target,
    currentBoard.name,
    edges,
    fitAll,
    handleAlignNodes,
    handleChangeZOrder,
    handleDeleteEdge,
    handleDeleteNodes,
    handleDeleteSection,
    handleDistributeNodes,
    handleDuplicateNodes,
    handleGroupIntoSection,
    handlePasteAt,
    handlePromoteToBible,
    handleSendToStory,
    handleSpawnPinkNoteAt,
    handleSpawnSectionAt,
    handleTidyGrid,
    handleToggleCrossOut,
    handleToggleLock,
    handleTogglePick,
    handleToggleSectionCollapse,
    nodes,
    sections,
  ]);

  const indigoStroke = darkMode ? '#818cf8' : '#5b5fc7';

  // Corner resize handles shown on singly-selected unlocked card
  const renderResizeHandles = (node: BoardNode) => {
    if (node.locked) return null;
    if (selectedNodeIds.length !== 1 || selectedNodeIds[0] !== node.id) return null;
    const handleCls =
      'absolute z-30 w-2.5 h-2.5 rounded-[3px] bg-white border-[1.5px] border-[#5b5fc7] shadow-xs hover:scale-125 transition-transform';
    return (
      <>
        <div
          onMouseDown={(e) => handleStartCardResize(e, node, 'nw')}
          title="Drag corner to resize card"
          className={`${handleCls} -top-1 -left-1 cursor-nwse-resize`}
        />
        <div
          onMouseDown={(e) => handleStartCardResize(e, node, 'ne')}
          title="Drag corner to resize card"
          className={`${handleCls} -top-1 -right-1 cursor-nesw-resize`}
        />
        <div
          onMouseDown={(e) => handleStartCardResize(e, node, 'sw')}
          title="Drag corner to resize card"
          className={`${handleCls} -bottom-1 -left-1 cursor-nesw-resize`}
        />
        <div
          onMouseDown={(e) => handleStartCardResize(e, node, 'se')}
          title="Drag corner to resize card"
          className={`${handleCls} -bottom-1 -right-1 cursor-nwse-resize`}
        />
      </>
    );
  };

  // Subtle lock badge on locked cards
  const renderLockBadge = (node: BoardNode) => {
    if (!node.locked) return null;
    return (
      <button
        type="button"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          handleToggleLock([node.id]);
        }}
        title="Locked card — click or press Shift+L to unlock"
        aria-label="Unlock card"
        className="absolute top-2 left-2 z-30 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-950/85 text-amber-300 text-[10px] font-semibold shadow-sm border border-amber-400/30 cursor-pointer hover:bg-slate-900 transition-colors"
      >
        <Lock className="w-2.5 h-2.5" />
        <span>Locked</span>
      </button>
    );
  };

  // Reusable hover connection ports (●) + `+` quick-branch buttons on right & bottom of EVERY card
  const renderConnectionPorts = (node: BoardNode) => {
    const isSource = connectingFromId === node.id;
    const isSelected = selectedNodeIds.includes(node.id);
    const showPorts = activeTool === 'connect' || Boolean(connectingFromId);
    const portBase = `absolute top-1/2 -translate-y-1/2 z-20 w-3 h-3 rounded-full border-2 border-white shadow-xs transition-transform cursor-crosshair ${
      isSource
        ? 'bg-[#e11d74] scale-125 opacity-100 ring-2 ring-rose-300'
        : showPorts
        ? 'bg-[#5b5fc7] opacity-100 hover:scale-125'
        : 'bg-[#5b5fc7] opacity-0 group-hover:opacity-100 hover:scale-125'
    }`;

    const plusBase = `absolute z-30 w-5 h-5 rounded-full flex items-center justify-center border shadow-xs transition-opacity cursor-pointer ${
      darkMode
        ? 'bg-slate-900 border-indigo-400/70 text-indigo-300 hover:bg-indigo-500 hover:text-white'
        : 'bg-white border-[#5b5fc7]/70 text-[#5b5fc7] hover:bg-[#5b5fc7] hover:text-white'
    } ${
      isSelected || branchMenu?.nodeId === node.id
        ? 'opacity-100 scale-100'
        : 'opacity-0 group-hover:opacity-100 hover:scale-110'
    }`;

    const onPortClick = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!connectingFromId) {
        setConnectingFromId(node.id);
        setConnectCursorWorld(clientToWorld(e.clientX, e.clientY));
      } else if (connectingFromId !== node.id) {
        handleCreateConnection(connectingFromId, node.id);
      } else {
        setConnectingFromId(null);
        setConnectCursorWorld(null);
      }
    };

    const renderBranchPopover = (dir: 'right' | 'bottom') => {
      if (branchMenu?.nodeId !== node.id || branchMenu.dir !== dir) return null;
      const posCls =
        dir === 'right'
          ? 'left-[calc(100%+20px)] top-1/2 -translate-y-1/2'
          : 'top-[calc(100%+20px)] left-1/2 -translate-x-1/2';
      const spawnPt = computeBranchCoords(node, dir);
      return (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className={`absolute ${posCls} z-50 w-[184px] rounded-xl border shadow-xl p-1 flex flex-col gap-0.5 text-left ${
            darkMode
              ? 'bg-slate-900 border-slate-700 text-slate-100'
              : 'bg-white border-[#dedbd2] text-[#1c1917]'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSpawnPinkNoteAt(spawnPt, node)}
            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition-colors ${
              darkMode
                ? 'hover:bg-rose-950/70 text-rose-200'
                : 'hover:bg-[#fff0f6] text-[#9d174d]'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5 shrink-0" />
            <span>Pink Note</span>
          </button>
          <button
            type="button"
            onClick={() => {
              pendingUploadWorldRef.current = spawnPt;
              setBranchMenu(null);
              fileInputRef.current?.click();
            }}
            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition-colors ${
              darkMode
                ? 'hover:bg-indigo-950/60 text-indigo-300'
                : 'hover:bg-[#f4f5ff] text-[#5b5fc7]'
            }`}
          >
            <ImagePlus className="w-3.5 h-3.5 shrink-0" />
            <span>Upload Media</span>
          </button>
        </div>
      );
    };

    return (
      <>
        <button
          type="button"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={onPortClick}
          title={
            connectingFromId
              ? connectingFromId === node.id
                ? 'Cancel connection'
                : `Connect to ${getNodeDisplayName(node)}`
              : `Connect arrow from ${getNodeDisplayName(node)}`
          }
          aria-label={`Connect left port on ${getNodeDisplayName(node)}`}
          className={`${portBase} -left-1.5`}
        />
        {showPorts ? (
          <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={onPortClick}
            title={
              connectingFromId
                ? connectingFromId === node.id
                  ? 'Cancel connection'
                  : `Connect to ${getNodeDisplayName(node)}`
                : `Connect arrow from ${getNodeDisplayName(node)}`
            }
            aria-label={`Connect right port on ${getNodeDisplayName(node)}`}
            className={`${portBase} -right-1.5`}
          />
        ) : (
          <>
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setQuickAddMenu(null);
                setBranchMenu((cur) =>
                  cur?.nodeId === node.id && cur.dir === 'right'
                    ? null
                    : { nodeId: node.id, dir: 'right' }
                );
              }}
              title="Add connected note, idea, or AI branch to the right"
              aria-label={`Branch right from ${getNodeDisplayName(node)}`}
              className={`${plusBase} -right-2.5 top-1/2 -translate-y-1/2`}
            >
              <Plus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setQuickAddMenu(null);
                setBranchMenu((cur) =>
                  cur?.nodeId === node.id && cur.dir === 'bottom'
                    ? null
                    : { nodeId: node.id, dir: 'bottom' }
                );
              }}
              title="Add connected note, idea, or AI branch below"
              aria-label={`Branch down from ${getNodeDisplayName(node)}`}
              className={`${plusBase} left-1/2 -translate-x-1/2 -bottom-2.5`}
            >
              <Plus className="w-3 h-3" />
            </button>
            {renderBranchPopover('right')}
            {renderBranchPopover('bottom')}
          </>
        )}
      </>
    );
  };

  // Hover micro-bar for ANY visual option/image/media tile: ✓ Pick · ✕ Cross-out · 💬 Comment · 🔍 Zoom
  const renderTileHoverBar = (node: BoardNode) => (
    <div
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className={`absolute top-2 right-2 z-20 flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-950/85 text-white shadow-md backdrop-blur-xs border border-white/10 transition-opacity ${
        node.selectedByBoss || node.crossedOut
          ? 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
          : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
      }`}
    >
      <button
        type="button"
        onClick={() => handleTogglePick(node.id)}
        title={node.selectedByBoss ? 'Unpick option' : 'Pick option (✓)'}
        aria-label={node.selectedByBoss ? 'Unpick option' : 'Pick option'}
        className={`p-1 rounded-md transition-colors cursor-pointer ${
          node.selectedByBoss
            ? 'bg-[#e11d74] text-white'
            : 'text-slate-200 hover:bg-white/15 hover:text-white'
        }`}
      >
        <Check className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => handleToggleCrossOut(node.id)}
        title={node.crossedOut ? 'Restore option' : 'Cross out option (✕)'}
        aria-label={node.crossedOut ? 'Restore option' : 'Cross out option'}
        className={`p-1 rounded-md transition-colors cursor-pointer ${
          node.crossedOut
            ? 'bg-red-600 text-white'
            : 'text-slate-200 hover:bg-white/15 hover:text-white'
        }`}
      >
        <X className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => handleCommentOnTile(node)}
        title="Add connected pink note beside this tile"
        aria-label="Comment with pink note"
        className="p-1 rounded-md text-slate-200 hover:bg-[#e11d74]/85 hover:text-white transition-colors cursor-pointer"
      >
        <MessageSquare className="w-3.5 h-3.5" />
      </button>
      {node.image && (!node.mediaKind || node.mediaKind === 'image') && (
        <button
          type="button"
          onClick={() =>
            openMediaLightbox({
              src: node.image,
              title: node.caption || node.title || 'Canvas image',
              subtitle: node.subtitle,
            })
          }
          title="Zoom in lightbox"
          aria-label="Zoom image in lightbox"
          className="p-1 rounded-md text-slate-200 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
      )}
      {!node.locked && (
        <button
          type="button"
          onClick={() => handleDeleteNode(node.id)}
          title="Delete card (Del)"
          aria-label="Delete card"
          className="p-1 rounded-md text-slate-300 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      )}
    </div>
  );

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden">
      {/* Hidden Real File Picker for Drop Media (images, videos, GIFs, audio, 3D models, text) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*,.gif,.mp4,.webm,.glb,.wav,.mp3,.txt,.md,.json"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            spawnMediaCardsFromFiles(
              Array.from(e.target.files),
              pendingUploadWorldRef.current ?? undefined
            );
            pendingUploadWorldRef.current = null;
            e.target.value = '';
          }
        }}
      />

      {/* COLLAPSIBLE & RESIZABLE LEFT SIDEBAR: BOARDS / FOLDERS */}
      {sidebarOpen && (
        <>
        <aside
          aria-label="Canvas boards and folders"
          style={{ width: sidebarWidth }}
          className={`shrink-0 flex flex-col border-r select-none ${
            darkMode
              ? 'bg-slate-950 border-slate-800 text-slate-100'
              : 'bg-[#faf9f5] border-[#e5e2d9] text-[#1c1917]'
          }`}
        >
          {/* Sidebar Header + Collapse */}
          <div
            className={`px-3 pt-3 pb-2 flex items-center justify-between gap-2 border-b ${
              darkMode ? 'border-slate-800/80' : 'border-[#eae7df]'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <FolderOpen
                className={`w-3.5 h-3.5 shrink-0 ${
                  darkMode ? 'text-indigo-400' : 'text-[#5b5fc7]'
                }`}
              />
              <span className="text-[12px] font-semibold tracking-tight truncate">
                {activeProject.name}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              title="Collapse boards sidebar"
              aria-label="Collapse boards sidebar"
              className={`p-1 rounded-lg transition-colors cursor-pointer ${
                darkMode
                  ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                  : 'text-stone-500 hover:text-stone-900 hover:bg-stone-200/70'
              }`}
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>

          {/* Search Boards & Cards */}
          <div className="px-2.5 pt-2.5 pb-1.5">
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] transition-colors ${
                darkMode
                  ? 'bg-slate-900 border-slate-700/90 focus-within:border-indigo-400'
                  : 'bg-white border-[#e2dfd6] focus-within:border-[#5b5fc7]'
              }`}
            >
              <Search
                className={`w-3.5 h-3.5 shrink-0 ${
                  darkMode ? 'text-slate-400' : 'text-stone-400'
                }`}
              />
              <input
                type="text"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="Search boards & cards..."
                aria-label="Search boards and cards"
                className={`w-full bg-transparent outline-none text-[12px] ${
                  darkMode
                    ? 'text-slate-100 placeholder:text-slate-400'
                    : 'text-[#1c1917] placeholder:text-stone-400'
                }`}
              />
              {sidebarSearch && (
                <button
                  type="button"
                  onClick={() => setSidebarSearch('')}
                  aria-label="Clear search"
                  className={`p-0.5 rounded cursor-pointer ${
                    darkMode ? 'text-slate-400 hover:text-white' : 'text-stone-400 hover:text-stone-800'
                  }`}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Boards / Folders List */}
          <div className="flex-1 overflow-y-auto px-2 py-1.5 space-y-1">
            <div
              className={`px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                darkMode ? 'text-slate-400' : 'text-stone-500'
              }`}
            >
              Boards ({gameBoards.length})
            </div>

            {filteredBoards.map(({ board, matchingNodes }) => {
              const isActive = board.id === activeBoardId;
              const pickedCount = board.nodes.filter((n) => n.selectedByBoss).length;
              const isRenaming = renamingBoardId === board.id;
              return (
                <div key={board.id} className="space-y-0.5">
                  {isRenaming ? (
                    <div
                      className={`px-2 py-1.5 rounded-lg border ${
                        darkMode
                          ? 'bg-slate-900 border-indigo-400'
                          : 'bg-white border-[#5b5fc7] shadow-2xs'
                      }`}
                    >
                      <input
                        type="text"
                        autoFocus
                        value={renameBoardDraft}
                        onChange={(e) => setRenameBoardDraft(e.target.value)}
                        onBlur={handleCommitRenameBoard}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleCommitRenameBoard();
                          if (e.key === 'Escape') setRenamingBoardId(null);
                        }}
                        aria-label="Rename board"
                        className={`w-full bg-transparent text-[12px] font-medium outline-none ${
                          darkMode ? 'text-white' : 'text-stone-900'
                        }`}
                      />
                    </div>
                  ) : (
                    <div
                      onClick={() => handleSelectBoard(board.id)}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        handleStartRenameBoard(board);
                      }}
                      title="Click to open · Double-click to rename"
                      className={`group/board w-full flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg text-left text-[12px] transition-colors cursor-pointer ${
                        board.parentBoardId ? 'pl-6' : ''
                      } ${
                        isActive
                          ? darkMode
                            ? 'bg-indigo-500/20 text-white font-semibold border border-indigo-400/40'
                            : 'bg-[#eeeffd] text-[#2e3192] font-semibold border border-[#d6d9ff]'
                          : darkMode
                          ? 'text-slate-300 hover:bg-slate-900 hover:text-white border border-transparent'
                          : 'text-stone-700 hover:bg-stone-200/60 hover:text-stone-950 border border-transparent'
                      }`}
                    >
                      <span className="truncate flex-1">
                        {board.parentBoardId ? '↳ ' : ''}
                        {board.name}
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        <span className="hidden group-hover/board:inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setParentBoardIdForNew(board.id);
                              setCreatingBoard(true);
                            }}
                            title={`Create nested sub-board under ${board.name}`}
                            aria-label={`Add sub-board under ${board.name}`}
                            className={`p-0.5 rounded transition-colors cursor-pointer ${
                              darkMode
                                ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                                : 'text-stone-500 hover:bg-white hover:text-stone-900'
                            }`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDuplicateBoard(board);
                            }}
                            title="Duplicate board"
                            aria-label={`Duplicate ${board.name}`}
                            className={`p-0.5 rounded transition-colors cursor-pointer ${
                              darkMode
                                ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                                : 'text-stone-500 hover:bg-white hover:text-stone-900'
                            }`}
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={gameBoards.length <= 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteBoard(board);
                            }}
                            title={
                              gameBoards.length <= 1
                                ? 'Keep at least one board'
                                : 'Delete board (can Undo)'
                            }
                            aria-label={`Delete ${board.name}`}
                            className={`p-0.5 rounded transition-colors ${
                              gameBoards.length <= 1
                                ? 'opacity-35 cursor-not-allowed'
                                : darkMode
                                ? 'text-slate-400 hover:bg-rose-950/70 hover:text-rose-300 cursor-pointer'
                                : 'text-stone-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer'
                            }`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </span>
                        {pickedCount > 0 && (
                          <span
                            title={`${pickedCount} picked`}
                            className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold tabular-nums leading-none group-hover/board:hidden ${
                              darkMode
                                ? 'bg-rose-500/25 text-rose-200'
                                : 'bg-[#fff0f6] text-[#be185d] border border-[#f5bfd6]'
                            }`}
                          >
                            ✓{pickedCount}
                          </span>
                        )}
                        <span
                          className={`text-[10.5px] tabular-nums group-hover/board:hidden ${
                            isActive
                              ? darkMode
                                ? 'text-indigo-200'
                                : 'text-[#5b5fc7]'
                              : darkMode
                              ? 'text-slate-500'
                              : 'text-stone-400'
                          }`}
                        >
                          {board.nodes.length}
                        </span>
                      </span>
                    </div>
                  )}

                  {/* Show direct card hits when searching */}
                  {sidebarSearchTrim && matchingNodes.length > 0 && (
                    <div className="pl-3 pr-1 space-y-0.5 pb-1">
                      {matchingNodes.slice(0, 4).map((hit) => (
                        <button
                          key={hit.id}
                          type="button"
                          onClick={() => handleSelectBoard(board.id, hit)}
                          className={`w-full text-left px-2 py-1 rounded-md text-[11px] truncate cursor-pointer transition-colors ${
                            darkMode
                              ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                              : 'text-stone-600 hover:bg-stone-200/70 hover:text-stone-900'
                          }`}
                        >
                          ✦ {getNodeDisplayName(hit)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {filteredBoards.length === 0 && (
              <div
                className={`px-2.5 py-3 text-[11.5px] ${
                  darkMode ? 'text-slate-400' : 'text-stone-500'
                }`}
              >
                No matching boards or cards.
              </div>
            )}

            {/* + New Board Inline Creator */}
            <div className="pt-1.5">
              {creatingBoard ? (
                <div
                  className={`p-2 rounded-lg border space-y-1.5 ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700'
                      : 'bg-white border-[#ddd9ce] shadow-2xs'
                  }`}
                >
                  <input
                    type="text"
                    autoFocus
                    value={newBoardName}
                    onChange={(e) => setNewBoardName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreateNewBoard();
                      if (e.key === 'Escape') {
                        setCreatingBoard(false);
                        setNewBoardName('');
                      }
                    }}
                    placeholder="Board name (e.g. Boss Arena)..."
                    className={`w-full bg-transparent text-[12px] outline-none ${
                      darkMode
                        ? 'text-white placeholder:text-slate-400'
                        : 'text-stone-900 placeholder:text-stone-400'
                    }`}
                  />
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingBoard(false);
                        setNewBoardName('');
                      }}
                      className={`px-2 py-0.5 rounded text-[11px] cursor-pointer ${
                        darkMode
                          ? 'text-slate-300 hover:bg-slate-800'
                          : 'text-stone-600 hover:bg-stone-100'
                      }`}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateNewBoard}
                      className="px-2 py-0.5 rounded bg-[#5b5fc7] hover:bg-[#4c50b5] text-white text-[11px] font-medium cursor-pointer"
                    >
                      Create
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setCreatingBoard(true)}
                  className={`w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-dashed text-[12px] font-medium transition-colors cursor-pointer ${
                    darkMode
                      ? 'border-slate-700 text-slate-300 hover:border-indigo-400 hover:text-white hover:bg-slate-900'
                      : 'border-[#d6d2c7] text-stone-600 hover:border-[#5b5fc7] hover:text-[#2e3192] hover:bg-white'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Board</span>
                </button>
              )}
            </div>
          </div>

          {/* Subtle Helpful Reminder Card at Bottom of Sidebar */}
          <div className="p-2.5">
            <div
              className={`rounded-xl border p-2.5 text-[11px] leading-[1.45] ${
                darkMode
                  ? 'bg-indigo-950/45 border-indigo-500/30 text-indigo-100'
                  : 'bg-[#f4f5ff] border-[#d9ddff] text-[#373a6d]'
              }`}
            >
              <div className="flex items-center gap-1 font-semibold mb-1 text-[10.5px]">
                <Sparkles
                  className={`w-3 h-3 shrink-0 ${
                    darkMode ? 'text-indigo-300' : 'text-[#5b5fc7]'
                  }`}
                />
                <span>Got a new idea? Just tell your AI</span>
              </div>
              <p className="opacity-90">
                Mention a new character, scene, or boss in chat — your AI will automatically create
                a named board here and fill it with visual options for you to pick, cross out, drop
                references on, and riff on.
              </p>
            </div>
          </div>
        </aside>
        <ResizeHandle
          side="right"
          width={sidebarWidth}
          minWidth={180}
          maxWidth={360}
          defaultSize={248}
          onResize={setSidebarWidth}
          darkMode={darkMode}
          ariaLabel="Resize boards sidebar"
        />
        </>
      )}

      {/* FULL-WIDTH SPATIAL IDEAS CANVAS (Warm off-white paper dot-grid / Rich slate Dark Mode) */}
      <div
        ref={viewportRef}
        onMouseDown={handleCanvasBackgroundMouseDown}
        onDoubleClick={handleCanvasBackgroundDoubleClick}
        onContextMenu={handleCanvasBackgroundContextMenu}
        onMouseMove={handleCanvasMouseMove}
        onMouseUp={() => {
          if (laserActiveRef.current) {
            laserActiveRef.current = false;
            setLaserFading(true);
            laserTimerRef.current = window.setTimeout(() => {
              setLaserTrail([]);
              setLaserFading(false);
            }, 1500);
          }
          handleCanvasMouseUp();
        }}
        onMouseLeave={() => {
          if (laserActiveRef.current) {
            laserActiveRef.current = false;
            setLaserFading(true);
            laserTimerRef.current = window.setTimeout(() => {
              setLaserTrail([]);
              setLaserFading(false);
            }, 1500);
          }
          handleCanvasMouseUp();
        }}
        onDragOver={handleViewportDragOver}
        onDragLeave={handleViewportDragLeave}
        onDrop={handleViewportDrop}
        style={{
          backgroundColor: darkMode ? '#0d111a' : '#f6f5f0',
          backgroundImage: darkMode
            ? 'radial-gradient(#243044 1.1px, transparent 1.1px)'
            : 'radial-gradient(#d7d4cb 1.05px, transparent 1.05px)',
          backgroundSize: '20px 20px',
        }}
        className={`relative flex-1 min-w-0 h-full overflow-hidden select-none ${
          activeTool === 'pan' || spacePressed
            ? 'cursor-grab active:cursor-grabbing'
            : isDrawingToolActive ||
              activeTool === 'connect' ||
              activeTool === 'section' ||
              Boolean(connectingFromId)
            ? 'cursor-crosshair'
            : 'cursor-default'
        }`}
      >
        {/* Drag-and-Drop Overlay Highlight */}
        {isFileDragOver && (
          <div className="absolute inset-3 z-50 rounded-2xl border-2 border-dashed border-[#5b5fc7] bg-[#5b5fc7]/10 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
            <div className="px-4 py-2 rounded-xl bg-[#111827] text-white text-[13px] font-semibold shadow-lg flex items-center gap-2">
              <ImagePlus className="w-4 h-4 text-indigo-300" />
              <span>Drop images, videos, GIFs, or files anywhere on the board</span>
            </div>
          </div>
        )}

        {/* Top Canvas Bar: Collapsed Sidebar Toggle + Current Board Pill (left) | ✦ Iterate + Queue + Game Bible + Fit All (right) */}
        <div
          className="absolute top-3 left-3.5 right-3.5 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="Open boards sidebar"
                aria-label="Open boards sidebar"
                className={`p-1.5 rounded-xl border shadow-xs transition-colors cursor-pointer ${
                  darkMode
                    ? 'bg-slate-900/95 border-slate-700 text-slate-100 hover:bg-slate-800'
                    : 'bg-white/95 border-[#e4e2da] text-[#1c1917] hover:bg-stone-50'
                }`}
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}

            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border shadow-xs backdrop-blur-sm text-[12px] whitespace-nowrap shrink-0 ${
                darkMode
                  ? 'bg-slate-900/95 border-slate-700 text-slate-100'
                  : 'bg-white/95 border-[#e4e2da] text-[#1c1917]'
              }`}
            >
              <span className="font-semibold whitespace-nowrap">{currentBoard.name}</span>
              <span
                className={`text-[11px] tabular-nums whitespace-nowrap ${
                  darkMode ? 'text-slate-400' : 'text-stone-500'
                }`}
              >
                · {nodes.length} cards
              </span>
              {nodes.some((n) => n.selectedByBoss) && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums leading-none whitespace-nowrap ${
                    darkMode
                      ? 'bg-rose-500/25 text-rose-200'
                      : 'bg-[#fff0f6] text-[#be185d] border border-[#f5bfd6]'
                  }`}
                >
                  ✓ {nodes.filter((n) => n.selectedByBoss).length} picked
                </span>
              )}
              <span
                title="Auto-saved · Your AI sees every pick, note, and mark live on this board"
                className={`inline-flex items-center gap-1 pl-1.5 border-l text-[10.5px] font-medium whitespace-nowrap ${
                  darkMode
                    ? 'border-slate-700 text-emerald-300'
                    : 'border-[#e4e2da] text-emerald-700'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>Live</span>
              </span>
            </div>
          </div>

          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            {/* Undo / Redo history buttons */}
            <div
              className={`flex items-center rounded-xl border shadow-xs p-0.5 ${
                darkMode
                  ? 'bg-slate-900/95 border-slate-700 text-slate-200'
                  : 'bg-white/95 border-[#e4e2da] text-stone-700'
              }`}
            >
              <button
                type="button"
                disabled={!history.canUndo}
                onClick={() => history.undo()}
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
                className={`p-1.5 rounded-lg transition-colors ${
                  history.canUndo
                    ? darkMode
                      ? 'hover:bg-slate-800 cursor-pointer'
                      : 'hover:bg-stone-100 cursor-pointer'
                    : 'opacity-35 cursor-not-allowed'
                }`}
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!history.canRedo}
                onClick={() => history.redo()}
                title="Redo (Ctrl+Shift+Z)"
                aria-label="Redo"
                className={`p-1.5 rounded-lg transition-colors ${
                  history.canRedo
                    ? darkMode
                      ? 'hover:bg-slate-800 cursor-pointer'
                      : 'hover:bg-stone-100 cursor-pointer'
                    : 'opacity-35 cursor-not-allowed'
                }`}
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowSketchModal(true)}
              title="Paint a quick 20-second flat level blockout and send it to AI"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-xs text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                darkMode
                  ? 'bg-indigo-600/90 border-indigo-500 text-white hover:bg-indigo-500'
                  : 'bg-[#5b5fc7] border-[#4c50b5] text-white hover:bg-[#4c50b5]'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>Sketch a Level</span>
            </button>

            {onOpenGameBible && (
              <button
                type="button"
                onClick={onOpenGameBible}
                title="Open visual Game Bible document"
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-xs text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'bg-slate-900/95 border-slate-700 text-slate-100 hover:bg-slate-800'
                    : 'bg-white/95 border-[#e4e2da] text-[#1c1917] hover:bg-stone-50'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 opacity-80" />
                <span>Game Bible →</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setValueCheckMode((v) => !v)}
              aria-pressed={valueCheckMode}
              title="PureRef Value Check / Grayscale (G) — checks contrast on selected cards or whole board"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-xs text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                valueCheckMode
                  ? darkMode
                    ? 'bg-slate-200 border-white text-slate-950'
                    : 'bg-[#1c1917] border-[#1c1917] text-white'
                  : darkMode
                  ? 'bg-slate-900/95 border-slate-700 text-slate-100 hover:bg-slate-800'
                  : 'bg-white/95 border-[#e4e2da] text-stone-700 hover:bg-stone-50'
              }`}
            >
              <Contrast className="w-3.5 h-3.5 opacity-80" />
              <span>Value (G)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                downloadJsonFile(`${gameId}-ideas-board.json`, {
                  boardId: currentBoard.id,
                  boardName: currentBoard.name,
                  nodes,
                  edges,
                  sections,
                  strokes,
                });
                showToast('Exported board JSON');
              }}
              title="Download this Ideas Board as a portable JSON file"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-xs text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                darkMode
                  ? 'bg-slate-900/95 border-slate-700 text-slate-100 hover:bg-slate-800'
                  : 'bg-white/95 border-[#e4e2da] text-stone-700 hover:bg-stone-50'
              }`}
            >
              <Download className="w-3.5 h-3.5 opacity-80" />
              <span>Export</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (nodes.length === 0) return;
                const sorted = [...nodes].sort((a, b) => a.y - b.y || a.x - b.x);
                const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(sorted.length))));
                const gapX = 34;
                const gapY = 34;
                const colX = 80;
                const colWidth = 310;
                const rowHeights: number[] = [];
                sorted.forEach((n, idx) => {
                  const r = Math.floor(idx / cols);
                  const h = n.image ? 260 : 160;
                  rowHeights[r] = Math.max(rowHeights[r] ?? 0, h);
                });
                const packed = sorted.map((n, idx) => {
                  const col = idx % cols;
                  const row = Math.floor(idx / cols);
                  let y = 80;
                  for (let r = 0; r < row; r++) y += (rowHeights[r] ?? 220) + gapY;
                  return { ...n, x: colX + col * (colWidth + gapX), y };
                });
                setNodes(() => packed, 'Tidy Pack board');
                playUiTick('snap');
                showToast('PureRef Tidy Pack — aligned board into a clean grid (Ctrl+Z to undo)');
                window.setTimeout(() => fitAll(), 40);
              }}
              title="PureRef-style 1-click Tidy Pack: neatly align all cards on this board into a clean grid"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-xs text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                darkMode
                  ? 'bg-slate-900/95 border-slate-700 text-slate-100 hover:bg-slate-800'
                  : 'bg-white/95 border-[#e4e2da] text-stone-700 hover:bg-stone-50'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5 opacity-80 text-indigo-400" />
              <span>Tidy Pack</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (nodes.length === 0) return;
                const next = !presentMode;
                setPresentMode(next);
                setPresentIdx(0);
                if (next && viewportRef.current) {
                  const target = nodes[0];
                  const rect = viewportRef.current.getBoundingClientRect();
                  const z = 1.08;
                  const nx = rect.width / 2 - (target.x + (target.w ?? 280) / 2) * z;
                  const ny = rect.height / 2 - (target.y + 110) * z;
                  scaleRef.current = z;
                  panRef.current = { x: nx, y: ny };
                  setScale(z);
                  setPan({ x: nx, y: ny });
                  playUiTick('snap');
                }
              }}
              title="Miro-style Frame-to-Frame Presentation Tour (glide smoothly between cards for stream demos)"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-xs text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                presentMode
                  ? 'bg-indigo-600 border-indigo-500 text-white'
                  : darkMode
                    ? 'bg-slate-900/95 border-slate-700 text-slate-100 hover:bg-slate-800'
                    : 'bg-white/95 border-[#e4e2da] text-stone-700 hover:bg-stone-50'
              }`}
            >
              <Play className="w-3.5 h-3.5 opacity-85" />
              <span>{presentMode ? 'Presenting' : 'Present'}</span>
            </button>

            <button
              type="button"
              onClick={fitAll}
              title="Fit all cards on this board into view (Shift+1)"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-xs text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                darkMode
                  ? 'bg-slate-900/95 border-slate-700 text-slate-100 hover:bg-slate-800'
                  : 'bg-white/95 border-[#e4e2da] text-stone-700 hover:bg-stone-50'
              }`}
            >
              <Maximize2 className="w-3.5 h-3.5 opacity-80" />
              <span>Fit All</span>
            </button>

            <button
              type="button"
              onClick={() => setShowThariqModal(true)}
              title="Watch xQc open Thariq's Canvas demo"
              aria-label="How Thariq from OpenAI uses Canvas"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-xs text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                darkMode
                  ? 'bg-slate-900/90 border-slate-700/90 text-slate-300 hover:text-white hover:bg-slate-800'
                  : 'bg-white/90 border-[#e4e2da] text-stone-600 hover:text-stone-900 hover:bg-stone-50'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5 opacity-80" />
              <span>How Thariq from OpenAI uses Canvas</span>
            </button>
          </div>
        </div>

        {/* Miro-style Frame-to-Frame Presentation HUD Bar */}
        {presentMode && nodes.length > 0 && (
          <div
            role="region"
            aria-label="Canvas Presentation Tour"
            onMouseDown={(e) => e.stopPropagation()}
            className={`absolute bottom-5 left-1/2 -translate-x-1/2 z-40 px-3.5 py-2 rounded-2xl border shadow-2xl flex items-center gap-3 ${
              darkMode
                ? 'bg-[#1b1b1b]/95 border-indigo-400/50 text-slate-100'
                : 'bg-white/95 border-slate-300 text-slate-900'
            }`}
          >
            <span className="text-[11.5px] font-semibold text-indigo-400 tabular-nums">
              Frame {presentIdx + 1} / {nodes.length}
            </span>
            <span className="text-[12px] font-semibold max-w-[220px] truncate">
              {nodes[presentIdx]?.title || nodes[presentIdx]?.caption || 'Board Frame'}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const prev = (presentIdx - 1 + nodes.length) % nodes.length;
                  setPresentIdx(prev);
                  const target = nodes[prev];
                  if (target && viewportRef.current) {
                    const rect = viewportRef.current.getBoundingClientRect();
                    const z = 1.08;
                    const nx = rect.width / 2 - (target.x + (target.w ?? 280) / 2) * z;
                    const ny = rect.height / 2 - (target.y + 110) * z;
                    scaleRef.current = z;
                    panRef.current = { x: nx, y: ny };
                    setScale(z);
                    setPan({ x: nx, y: ny });
                    playUiTick('click');
                  }
                }}
                className="px-2 py-1 rounded-lg border border-black/10 dark:border-white/15 text-[11.5px] font-medium cursor-pointer hover:bg-indigo-500 hover:text-white"
              >
                ← Prev
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = (presentIdx + 1) % nodes.length;
                  setPresentIdx(next);
                  const target = nodes[next];
                  if (target && viewportRef.current) {
                    const rect = viewportRef.current.getBoundingClientRect();
                    const z = 1.08;
                    const nx = rect.width / 2 - (target.x + (target.w ?? 280) / 2) * z;
                    const ny = rect.height / 2 - (target.y + 110) * z;
                    scaleRef.current = z;
                    panRef.current = { x: nx, y: ny };
                    setScale(z);
                    setPan({ x: nx, y: ny });
                    playUiTick('click');
                  }
                }}
                className="px-2 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-[11.5px] font-semibold cursor-pointer"
              >
                Next →
              </button>
              <button
                type="button"
                onClick={() => {
                  setPresentMode(false);
                  fitAll();
                }}
                className="ml-1 px-2 py-1 rounded-lg text-[11.5px] opacity-75 hover:opacity-100 cursor-pointer"
              >
                Exit
              </button>
            </div>
          </div>
        )}

        {/* Floating Multi-Select Align / Distribute / Tidy / Group Toolbar */}
        {selectedNodeIds.length >= 2 && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className={`absolute top-[54px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2 py-1 rounded-xl border shadow-lg backdrop-blur-md ${
              darkMode
                ? 'bg-slate-900/95 border-slate-700 text-slate-100'
                : 'bg-white/95 border-[#dedbd2] text-stone-800'
            }`}
          >
            <span
              className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold tabular-nums ${
                darkMode ? 'bg-indigo-500/25 text-indigo-200' : 'bg-[#eeeffd] text-[#2e3192]'
              }`}
            >
              {selectedNodeIds.length} selected
            </span>
            <div className={`w-px h-4 mx-0.5 ${darkMode ? 'bg-slate-700' : 'bg-[#e4e1d8]'}`} />
            {(
              [
                { id: 'left', title: 'Align Left', icon: 'left' },
                { id: 'center', title: 'Align Horizontal Center', icon: 'center' },
                { id: 'right', title: 'Align Right', icon: 'right' },
                { id: 'top', title: 'Align Top', icon: 'top' },
                { id: 'middle', title: 'Align Vertical Middle', icon: 'middle' },
                { id: 'bottom', title: 'Align Bottom', icon: 'bottom' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => handleAlignNodes(btn.id)}
                title={btn.title}
                aria-label={btn.title}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  darkMode ? 'hover:bg-slate-800 text-slate-200' : 'hover:bg-stone-100 text-stone-700'
                }`}
              >
                <AlignIcon kind={btn.icon} />
              </button>
            ))}
            <div className={`w-px h-4 mx-0.5 ${darkMode ? 'bg-slate-700' : 'bg-[#e4e1d8]'}`} />
            <button
              type="button"
              disabled={selectedNodeIds.length < 3}
              onClick={() => handleDistributeNodes('h')}
              title="Distribute Horizontally (3+ cards)"
              aria-label="Distribute Horizontally"
              className={`p-1.5 rounded-lg transition-colors ${
                selectedNodeIds.length < 3
                  ? 'opacity-35 cursor-not-allowed'
                  : darkMode
                  ? 'hover:bg-slate-800 text-slate-200 cursor-pointer'
                  : 'hover:bg-stone-100 text-stone-700 cursor-pointer'
              }`}
            >
              <AlignIcon kind="distH" />
            </button>
            <button
              type="button"
              disabled={selectedNodeIds.length < 3}
              onClick={() => handleDistributeNodes('v')}
              title="Distribute Vertically (3+ cards)"
              aria-label="Distribute Vertically"
              className={`p-1.5 rounded-lg transition-colors ${
                selectedNodeIds.length < 3
                  ? 'opacity-35 cursor-not-allowed'
                  : darkMode
                  ? 'hover:bg-slate-800 text-slate-200 cursor-pointer'
                  : 'hover:bg-stone-100 text-stone-700 cursor-pointer'
              }`}
            >
              <AlignIcon kind="distV" />
            </button>
            <button
              type="button"
              onClick={() => handleTidyGrid()}
              title="Tidy into neat grid"
              aria-label="Tidy grid"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                darkMode ? 'hover:bg-slate-800 text-slate-200' : 'hover:bg-stone-100 text-stone-700'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Tidy</span>
            </button>
            <button
              type="button"
              onClick={() => handleMatchHeight()}
              title="Normalize selected cards to the same height"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                darkMode ? 'hover:bg-slate-800 text-slate-200' : 'hover:bg-stone-100 text-stone-700'
              }`}
            >
              <span>Match Height</span>
            </button>
            <button
              type="button"
              onClick={() => handlePackTight()}
              title="Pack selected cards tightly with clean 16px gaps"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                darkMode ? 'hover:bg-slate-800 text-slate-200' : 'hover:bg-stone-100 text-stone-700'
              }`}
            >
              <span>Pack Tight</span>
            </button>
            <div className={`w-px h-4 mx-0.5 ${darkMode ? 'bg-slate-700' : 'bg-[#e4e1d8]'}`} />
            <button
              type="button"
              onClick={() => handleGroupIntoSection(selectedNodeIds)}
              title="Group selected cards into a collapsible Section frame (Ctrl+G)"
              aria-label="Group into Section"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                darkMode
                  ? 'bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/35'
                  : 'bg-[#f4f5ff] text-[#373a8a] hover:bg-[#e7e9ff]'
              }`}
            >
              <Frame className="w-3.5 h-3.5" />
              <span>Group</span>
            </button>
            <button
              type="button"
              onClick={() => handleDeleteNodes(selectedNodeIds)}
              title="Delete selected cards (Del)"
              aria-label="Delete selected cards"
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                darkMode
                  ? 'text-rose-300 hover:bg-rose-950/70'
                  : 'text-rose-600 hover:bg-rose-50'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active Mode Hint Pill (Connect / Section / Draw) */}
        {(connectingFromId ||
          activeTool === 'connect' ||
          activeTool === 'section' ||
          isDrawingToolActive) && (
          <div className="absolute top-[56px] left-1/2 -translate-x-1/2 z-40 pointer-events-none px-3 py-1 rounded-full bg-[#111827]/95 border border-slate-700 text-white text-[11px] font-medium shadow-md">
            {connectingFromId
              ? 'Click any card or ● port to finish arrow · Esc to cancel'
              : activeTool === 'connect'
              ? 'Connect mode (L): click card A → card B to link · Esc to exit'
              : activeTool === 'section'
              ? 'Section Frame (S): drag on empty canvas to draw a section · Esc to select'
              : `Drawing (${activeTool}) above cards · Ctrl+Z to undo · Esc to select`}
          </div>
        )}

        {/* Transformed Spatial Canvas Plane */}
        <div
          className="absolute inset-0 origin-top-left"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
          }}
        >
          {/* COLLAPSIBLE SECTION FRAMES LAYER (z-[5] behind edges & cards) */}
          {sections.map((sec) => {
            const toneStyle = getSectionToneClasses(sec.tone, darkMode);
            const memberCount = nodes.filter((n) => isNodeInsideSection(n, sec)).length;
            const isEditingTitle = editingSectionId === sec.id;
            return (
              <div
                key={sec.id}
                style={{
                  left: sec.x,
                  top: sec.y,
                  width: sec.w,
                  height: sec.collapsed ? 42 : sec.h,
                }}
                onContextMenu={(e) => contextMenu.openMenu(e, { kind: 'section', sectionId: sec.id })}
                className={`absolute z-[5] rounded-2xl border-2 border-dashed ${toneStyle.box} transition-colors`}
              >
                {/* Section Header Bar (drag to move section + cards inside!) */}
                <div
                  onMouseDown={(e) => handleStartSectionDrag(e, sec)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    beginTextEdit('Rename section');
                    setEditingSectionId(sec.id);
                  }}
                  className={`h-[38px] px-2.5 flex items-center justify-between gap-2 rounded-t-[14px] ${
                    sec.collapsed ? 'rounded-b-[14px]' : 'border-b'
                  } ${toneStyle.header} cursor-grab active:cursor-grabbing`}
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleSectionCollapse(sec.id);
                      }}
                      title={sec.collapsed ? 'Expand section' : 'Collapse section'}
                      aria-label={sec.collapsed ? 'Expand section' : 'Collapse section'}
                      className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
                    >
                      {sec.collapsed ? (
                        <ChevronRight className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {isEditingTitle ? (
                      <input
                        type="text"
                        autoFocus
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        value={sec.title}
                        onChange={(e) =>
                          setSections((prev) =>
                            prev.map((s) => (s.id === sec.id ? { ...s, title: e.target.value } : s))
                          )
                        }
                        onBlur={() => {
                          endTextEdit();
                          setEditingSectionId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === 'Escape') {
                            endTextEdit();
                            setEditingSectionId(null);
                          }
                        }}
                        aria-label="Section title"
                        className="w-full max-w-[240px] bg-transparent text-[12px] font-semibold outline-none border-b border-current"
                      />
                    ) : (
                      <span className="text-[12px] font-semibold truncate">{sec.title}</span>
                    )}
                    <span className="text-[10.5px] opacity-75 tabular-nums shrink-0">
                      {sec.collapsed
                        ? `· ${memberCount} card${memberCount === 1 ? '' : 's'} hidden`
                        : memberCount > 0
                        ? `· ${memberCount}`
                        : ''}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCycleSectionTone(sec.id);
                      }}
                      title="Switch section color"
                      aria-label="Switch section color"
                      className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <span className={`block w-2.5 h-2.5 rounded-full ${toneStyle.dot}`} />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteSection(sec.id, false);
                      }}
                      title="Remove section frame (keeps cards)"
                      aria-label="Remove section frame"
                      className="p-0.5 rounded opacity-70 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Bottom-Right Resize Handle on expanded section */}
                {!sec.collapsed && (
                  <div
                    onMouseDown={(e) => handleStartSectionResize(e, sec)}
                    title="Drag corner to resize section"
                    className="absolute bottom-1 right-1 w-3.5 h-3.5 rounded-sm cursor-nwse-resize opacity-60 hover:opacity-100 flex items-end justify-end p-0.5"
                  >
                    <span className="w-2 h-2 border-r-2 border-b-2 border-current rounded-br-[2px]" />
                  </div>
                )}
              </div>
            );
          })}

          {/* Section Frame Draw Preview */}
          {sectionDrawBox && (
            <div
              className="absolute pointer-events-none z-20 rounded-2xl border-2 border-dashed border-[#5b5fc7] bg-[#5b5fc7]/10"
              style={{
                left: Math.min(sectionDrawBox.x1, sectionDrawBox.x2),
                top: Math.min(sectionDrawBox.y1, sectionDrawBox.y2),
                width: Math.abs(sectionDrawBox.x2 - sectionDrawBox.x1),
                height: Math.abs(sectionDrawBox.y2 - sectionDrawBox.y1),
              }}
            />
          )}

          {/* INFINITE 4-QUADRANT ULTRA-CLEAN THIN SOLID INDIGO BRANCHING ARROWS */}
          <svg
            width={50000}
            height={50000}
            viewBox="-25000 -25000 50000 50000"
            style={{ left: -25000, top: -25000 }}
            className="absolute pointer-events-none overflow-visible z-10"
          >
            <defs>
              <marker
                id="thariq-arrow"
                viewBox="0 0 10 10"
                refX="8.5"
                refY="5"
                markerWidth="5.5"
                markerHeight="5.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.4 L 9 5 L 0 8.6 z" fill={indigoStroke} />
              </marker>
            </defs>

            {edgePaths.map((edge) => (
              <g key={edge.id}>
                <path
                  d={edge.d}
                  fill="none"
                  stroke={indigoStroke}
                  strokeWidth={1.5}
                  strokeOpacity={0.86}
                  markerEnd="url(#thariq-arrow)"
                />
                {/* Wide transparent hit target for right-click context menu & double-click label edit */}
                <path
                  d={edge.d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                  className="pointer-events-auto cursor-pointer"
                  onContextMenu={(e) => contextMenu.openMenu(e, { kind: 'edge', edgeId: edge.id })}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    beginTextEdit('Edit arrow label');
                    setEditingEdgeId(edge.id);
                  }}
                />
              </g>
            ))}

            {connectingPreviewLine && (
              <line
                x1={connectingPreviewLine.x1}
                y1={connectingPreviewLine.y1}
                x2={connectingPreviewLine.x2}
                y2={connectingPreviewLine.y2}
                stroke={indigoStroke}
                strokeWidth={1.75}
                markerEnd="url(#thariq-arrow)"
              />
            )}
          </svg>

          {/* Canvas Cards (local stacking context z-20 so card zIndex never rises over draw layer z-30) */}
          <div className="absolute inset-0 z-20 pointer-events-none">
          {visibleNodes.map((node, nodeIdx) => {
            const isSelected = selectedNodeIds.includes(node.id);
            const isConnectingSource = connectingFromId === node.id;
            const cardZ = node.zIndex ?? nodeIdx + 1;
            const cursorCls = node.locked
              ? 'cursor-default'
              : 'cursor-grab active:cursor-grabbing';

            // 1. THARIQ PINK HANDWRITTEN PROMPT NOTE (clean — inline ✦ Ask AI right inside the pink block!)
            if (node.kind === 'human_prompt' || node.customKind === 'sticky_note') {
              const isEditing = editingNoteId === node.id;
              return (
                <div
                  key={node.id}
                  onMouseDown={(e) => handleNodeMouseDown(e, node)}
                  onClick={(e) => handleNodeClick(e, node)}
                  onContextMenu={(e) => handleNodeContextMenu(e, node)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (!node.locked) {
                      beginTextEdit('Edit note');
                      setEditingNoteId(node.id);
                    }
                  }}
                  style={{
                    left: node.x,
                    top: node.y,
                    width: node.w,
                    minHeight: node.h,
                    zIndex: cardZ,
                  }}
                  className={`pointer-events-auto group absolute rounded-xl border px-3.5 pt-3 pb-8 shadow-xs transition-colors ${cursorCls} ${
                    darkMode
                      ? 'bg-rose-950/60 border-rose-500/80 text-rose-100'
                      : 'bg-[#fff0f6] border-[#e11d74] text-[#9d174d]'
                  } ${
                    isSelected || isConnectingSource || isEditing
                      ? 'ring-2 ring-[#e11d74]/40 shadow-md'
                      : 'hover:shadow-sm'
                  }`}
                >
                  {renderConnectionPorts(node)}
                  {renderResizeHandles(node)}
                  {renderLockBadge(node)}

                  {!node.locked && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteNode(node.id);
                      }}
                      title="Delete pink note (Del)"
                      aria-label="Delete pink note"
                      className={`absolute top-2 right-2 p-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer ${
                        darkMode
                          ? 'text-rose-300 hover:bg-rose-900/70'
                          : 'text-[#be185d] hover:bg-rose-200/60'
                      }`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}

                  {isEditing ? (
                    <textarea
                      autoFocus
                      onFocus={() => {
                        beginTextEdit('Edit note');
                        if (autoFocusNodeId === node.id) setAutoFocusNodeId(null);
                      }}
                      onBlur={() => {
                        endTextEdit();
                        setEditingNoteId(null);
                      }}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                          e.preventDefault();
                          endTextEdit();
                          handleAskAiFromPinkNote(node, 'bottom');
                        }
                      }}
                      value={node.body || ''}
                      onChange={(e) => handleUpdateNodeField(node.id, { body: e.target.value })}
                      rows={Math.max(3, Math.ceil((node.body || '').length / 32))}
                      placeholder="Write your idea or feedback — then click Ask AI (Ctrl+Enter)..."
                      className={`w-full bg-transparent font-hand italic text-[19px] leading-snug font-semibold outline-none resize-none placeholder:opacity-50 ${
                        darkMode ? 'text-rose-100' : 'text-[#9d174d]'
                      }`}
                    />
                  ) : (
                    <p
                      title={node.locked ? 'Locked note (Shift+L to unlock)' : 'Click to edit note'}
                      className={`font-hand italic text-[19px] leading-snug font-semibold whitespace-pre-wrap min-h-[44px] ${
                        darkMode ? 'text-rose-100' : 'text-[#9d174d]'
                      }`}
                    >
                      {node.body?.trim() ? (
                        node.body
                      ) : (
                        <span className="opacity-50">Click to write note...</span>
                      )}
                    </p>
                  )}

                  {/* Inline ✦ Ask AI button right inside the pink block (sends note + Picks ✓ + Cross-outs ✕ + marks!) */}
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      endTextEdit();
                      handleAskAiFromPinkNote(node, 'bottom');
                    }}
                    title="Ask AI using this note + all Picks (✓), Cross-outs (✕), drawn marks & connected cards (Ctrl+Enter)"
                    className={`absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold shadow-xs transition-colors cursor-pointer ${
                      node.aiSent
                        ? 'opacity-100 bg-emerald-600 text-white'
                        : isEditing || isSelected
                          ? 'opacity-100 bg-[#e11d74] hover:bg-[#be185d] text-white'
                          : 'opacity-70 group-hover:opacity-100 bg-[#e11d74]/14 hover:bg-[#e11d74] text-[#9d174d] hover:text-white dark:bg-rose-500/25 dark:text-rose-100 dark:hover:bg-rose-500'
                    }`}
                  >
                    {node.aiSent ? (
                      <>
                        <Check className="w-2.5 h-2.5" />
                        <span>Asked AI</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>Ask AI</span>
                      </>
                    )}
                  </button>
                </div>
              );
            }

            // 2. USER EDITABLE IDEA CARD
            if (node.customKind === 'idea_card') {
              return (
                <div
                  key={node.id}
                  onMouseDown={(e) => handleNodeMouseDown(e, node)}
                  onClick={(e) => handleNodeClick(e, node)}
                  onContextMenu={(e) => handleNodeContextMenu(e, node)}
                  style={{
                    left: node.x,
                    top: node.y,
                    width: node.w,
                    minHeight: node.h,
                    zIndex: cardZ,
                  }}
                  className={`pointer-events-auto group absolute rounded-xl border px-3.5 py-3 shadow-xs transition-colors ${cursorCls} ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-100'
                      : 'bg-white border-[#dedbd2] text-[#1c1917]'
                  } ${
                    isSelected || isConnectingSource ? 'ring-2 ring-[#5b5fc7]/50 border-[#5b5fc7]' : ''
                  }`}
                >
                  {renderConnectionPorts(node)}
                  {renderResizeHandles(node)}
                  {renderLockBadge(node)}
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wide ${
                        darkMode ? 'text-amber-300' : 'text-amber-700'
                      }`}
                    >
                      <Lightbulb className="w-3 h-3" />
                      <span>Idea Card</span>
                    </span>
                    {!node.locked && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteNode(node.id);
                        }}
                        title="Delete idea card (Del)"
                        aria-label="Delete idea card"
                        className={`p-0.5 rounded cursor-pointer ${
                          darkMode
                            ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                            : 'text-stone-400 hover:text-stone-900 hover:bg-stone-100'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    readOnly={Boolean(node.locked)}
                    autoFocus={autoFocusNodeId === node.id}
                    onFocus={() => {
                      beginTextEdit('Edit idea card');
                      if (autoFocusNodeId === node.id) setAutoFocusNodeId(null);
                    }}
                    onBlur={endTextEdit}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    value={node.title || ''}
                    onChange={(e) => handleUpdateNodeField(node.id, { title: e.target.value })}
                    placeholder="Idea title..."
                    className={`w-full bg-transparent text-[13px] font-semibold outline-none border-b pb-1 mb-1.5 ${
                      darkMode
                        ? 'border-slate-700 text-white placeholder:text-slate-500'
                        : 'border-stone-200 text-stone-900 placeholder:text-stone-400'
                    }`}
                  />
                  <textarea
                    readOnly={Boolean(node.locked)}
                    onFocus={() => beginTextEdit('Edit idea card')}
                    onBlur={endTextEdit}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    value={node.body || ''}
                    onChange={(e) => handleUpdateNodeField(node.id, { body: e.target.value })}
                    rows={3}
                    placeholder="Describe the mechanic, visual vibe, or direction..."
                    className={`w-full bg-transparent text-[12px] leading-[1.45] outline-none resize-none ${
                      darkMode
                        ? 'text-slate-200 placeholder:text-slate-500'
                        : 'text-stone-700 placeholder:text-stone-400'
                    }`}
                  />
                </div>
              );
            }

            // 3. THARIQ SOFT LAVENDER ✦ AI READBACK / CRITIQUE CARD
            if (node.kind === 'ai_note') {
              return (
                <div
                  key={node.id}
                  onMouseDown={(e) => handleNodeMouseDown(e, node)}
                  onClick={(e) => handleNodeClick(e, node)}
                  onContextMenu={(e) => handleNodeContextMenu(e, node)}
                  style={{
                    left: node.x,
                    top: node.y,
                    width: node.w,
                    minHeight: node.h,
                    zIndex: cardZ,
                  }}
                  className={`pointer-events-auto group absolute rounded-xl border px-4 py-3.5 shadow-xs transition-colors ${cursorCls} ${
                    darkMode
                      ? 'bg-indigo-950/60 border-indigo-500/40 text-indigo-50'
                      : 'bg-[#f4f5ff] border-[#d9ddff] text-[#23264d]'
                  } ${
                    isSelected || isConnectingSource
                      ? 'ring-2 ring-[#5b5fc7]/45 border-[#5b5fc7]'
                      : 'hover:border-[#b9c0ff] dark:hover:border-indigo-400/60'
                  }`}
                >
                  {renderConnectionPorts(node)}
                  {renderResizeHandles(node)}
                  {renderLockBadge(node)}
                  {/* Tiny Indigo ✦ Star in Top-Right Corner */}
                  <div className="absolute top-2.5 right-3 flex items-center gap-1.5">
                    {!node.locked && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteNode(node.id);
                        }}
                        title="Delete card (Del)"
                        aria-label="Delete AI note card"
                        className={`p-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer ${
                          darkMode
                            ? 'text-indigo-300 hover:bg-indigo-900/70'
                            : 'text-[#5b5fc7] hover:bg-indigo-100'
                        }`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    <span
                      aria-hidden="true"
                      className={`text-[13px] leading-none font-semibold ${
                        darkMode ? 'text-indigo-300' : 'text-[#5b5fc7]'
                      }`}
                    >
                      ✦
                    </span>
                  </div>

                  {node.isIterationPreview && (
                    <div
                      className={`inline-flex items-center gap-1 text-[10.5px] font-semibold mb-1.5 px-2 py-0.5 rounded-full ${
                        darkMode
                          ? 'bg-indigo-500/25 text-indigo-200'
                          : 'bg-white/90 text-[#4548a8] border border-[#d6d9ff]'
                      }`}
                    >
                      <span>{node.title || '✦ Next Iteration · Queued for AI'}</span>
                    </div>
                  )}

                  <p
                    className={`text-[12.5px] leading-[1.5] pr-5 ${
                      darkMode ? 'text-indigo-100' : 'text-[#2b2e59]'
                    }`}
                  >
                    {node.body}
                  </p>

                  {node.aiQuestions && node.aiQuestions.length > 0 && (
                    <div
                      className={`mt-2.5 pt-2 border-t space-y-1 text-[12px] leading-[1.45] ${
                        darkMode
                          ? 'border-indigo-400/25 text-indigo-200'
                          : 'border-[#dce0ff] text-[#3c4074]'
                      }`}
                    >
                      <div
                        className={`text-[10.5px] font-semibold uppercase tracking-wide ${
                          darkMode ? 'text-indigo-300' : 'text-[#5b5fc7]'
                        }`}
                      >
                        Questions
                      </div>
                      {node.aiQuestions.map((q, idx) => (
                        <div key={idx} className="flex gap-1.5">
                          <span className="font-semibold tabular-nums shrink-0">{idx + 1}.</span>
                          <span>{q}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            // 4. SKETCH A LEVEL / BEFORE-AFTER 1:1 COMPARISON CARD (Preserves Gameplay overlay toggle!)
            if (node.kind === 'sketch_to_world') {
              return (
                <div
                  key={node.id}
                  onMouseDown={(e) => handleNodeMouseDown(e, node)}
                  onClick={(e) => handleNodeClick(e, node)}
                  onContextMenu={(e) => handleNodeContextMenu(e, node)}
                  style={{
                    left: node.x,
                    top: node.y,
                    width: node.w,
                    minHeight: node.h,
                    zIndex: cardZ,
                  }}
                  className={`pointer-events-auto group absolute rounded-2xl border shadow-sm overflow-visible transition-colors ${cursorCls} ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-100'
                      : 'bg-white border-[#e2dfd7] text-[#1c1917]'
                  } ${
                    isSelected || isConnectingSource
                      ? 'border-[#5b5fc7] ring-2 ring-[#5b5fc7]/25'
                      : 'hover:border-[#c9c5ba] dark:hover:border-slate-500'
                  }`}
                >
                  {renderConnectionPorts(node)}
                  {renderResizeHandles(node)}
                  {renderLockBadge(node)}
                  <div className="rounded-2xl overflow-hidden">
                  <div
                    className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 ${
                      darkMode
                        ? 'bg-slate-950/60 border-slate-800'
                        : 'bg-[#faf9f5] border-[#ebe8e0]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`text-[12px] font-semibold truncate ${
                          darkMode ? 'text-slate-100' : 'text-[#1c1917]'
                        }`}
                      >
                        {node.title}
                      </span>
                      {node.badge && (
                        <span
                          className={`inline-flex items-center gap-1 text-[10.5px] font-medium shrink-0 ${
                            darkMode ? 'text-emerald-300' : 'text-emerald-700'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          {node.badge}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowGameplayOverlay((v) => !v);
                        }}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                          showGameplayOverlay
                            ? 'bg-[#5b5fc7] border-[#5b5fc7] text-white'
                            : darkMode
                            ? 'bg-slate-800 border-slate-600 text-slate-100 hover:bg-slate-700'
                            : 'bg-white border-[#dfdcd3] text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        <Eye className="w-3 h-3" />
                        <span>Gameplay overlay</span>
                      </button>
                      {!node.locked && (
                        <button
                          type="button"
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteNode(node.id);
                          }}
                          title="Delete card (Del)"
                          aria-label="Delete sketch card"
                          className={`p-1 rounded-lg transition-colors cursor-pointer ${
                            darkMode
                              ? 'text-slate-400 hover:bg-rose-950/70 hover:text-rose-300'
                              : 'text-stone-400 hover:bg-rose-50 hover:text-rose-600'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 grid grid-cols-2 gap-2.5 relative">
                    <div
                      className={`relative aspect-[16/10] rounded-xl overflow-hidden border ${
                        darkMode
                          ? 'border-slate-700 bg-slate-950'
                          : 'border-[#e5e2d9] bg-stone-100'
                      }`}
                    >
                      {node.image && (
                        <img
                          src={node.image}
                          alt="Before sketch"
                          draggable={false}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            openMediaLightbox({
                              src: node.image,
                              title: `${node.title} (Before)`,
                              subtitle: node.subtitle,
                            });
                          }}
                          className="w-full h-full object-cover"
                        />
                      )}
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/80 text-white text-[10px] font-medium">
                        {gameId === 'space-hoops' ? 'Initial court' : '20s flat sketch'}
                      </span>
                    </div>

                    <div
                      className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full border shadow-xs flex items-center justify-center ${
                        darkMode
                          ? 'bg-slate-800 border-slate-600 text-slate-100'
                          : 'bg-white border-[#e2dfd7] text-stone-800'
                      }`}
                    >
                      <ArrowRight className="w-3 h-3" />
                    </div>

                    <div
                      className={`relative aspect-[16/10] rounded-xl overflow-hidden border ${
                        darkMode ? 'border-slate-700 bg-slate-950' : 'border-[#e5e2d9] bg-slate-900'
                      }`}
                    >
                      {node.secondaryImage ? (
                        <img
                          src={node.secondaryImage}
                          alt={node.secondaryLabel || '1:1 Painted World'}
                          draggable={false}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            openMediaLightbox({
                              src: node.secondaryImage,
                              title: node.secondaryLabel || node.title || 'Painted World',
                              subtitle: node.subtitle,
                            });
                          }}
                          className={`w-full h-full object-cover ${
                            silhouetteMode ? 'grayscale contrast-200 brightness-75' : ''
                          }`}
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-3 text-center bg-gradient-to-br from-indigo-950/90 via-slate-900 to-slate-950 text-slate-200">
                          <Sparkles className="w-5 h-5 text-indigo-300" />
                          <span className="text-[11.5px] font-semibold">
                            Queued for AI 3D Level Paint
                          </span>
                          {onOpenReviewQueue && (
                            <button
                              type="button"
                              onMouseDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenReviewQueue();
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#5b5fc7] hover:bg-[#4c50b5] text-white text-[10.5px] font-medium transition-colors cursor-pointer"
                            >
                              Open Review Queue
                            </button>
                          )}
                        </div>
                      )}
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/80 text-white text-[10px] font-medium">
                        {node.secondaryLabel || '1:1 painted world'}
                      </span>

                      {showGameplayOverlay && (
                        <svg
                          viewBox="0 0 160 100"
                          className="absolute inset-0 w-full h-full pointer-events-none"
                        >
                          <path
                            d="M 10 68 Q 52 62 76 48 T 148 38"
                            fill="none"
                            stroke="#fbbf24"
                            strokeWidth="3"
                            strokeDasharray="6 4"
                          />
                          <circle
                            cx="48"
                            cy="44"
                            r="6"
                            fill="#22c55e"
                            fillOpacity="0.85"
                            stroke="#fff"
                            strokeWidth="1.5"
                          />
                          <circle
                            cx="96"
                            cy="64"
                            r="6"
                            fill="#22c55e"
                            fillOpacity="0.85"
                            stroke="#fff"
                            strokeWidth="1.5"
                          />
                          <circle
                            cx="116"
                            cy="36"
                            r="6"
                            fill="#22c55e"
                            fillOpacity="0.85"
                            stroke="#fff"
                            strokeWidth="1.5"
                          />
                          <rect x="6" y="58" width="26" height="12" rx="3" fill="#ef4444" />
                          <text
                            x="19"
                            y="67"
                            fontSize="6.5"
                            fill="#fff"
                            textAnchor="middle"
                            fontWeight="700"
                          >
                            {gameId === 'space-hoops' ? 'KEY' : 'SPAWN'}
                          </text>
                          <rect x="128" y="24" width="26" height="12" rx="3" fill="#f59e0b" />
                          <text
                            x="141"
                            y="33"
                            fontSize="6.5"
                            fill="#fff"
                            textAnchor="middle"
                            fontWeight="700"
                          >
                            {gameId === 'space-hoops' ? 'RIM' : 'GOAL'}
                          </text>
                        </svg>
                      )}
                    </div>
                  </div>

                  <div
                    className={`px-3.5 py-1.5 border-t flex items-center justify-between text-[11px] ${
                      darkMode
                        ? 'bg-slate-950/60 border-slate-800 text-slate-300'
                        : 'bg-[#faf9f5] border-[#ebe8e0] text-stone-600'
                    }`}
                  >
                    <span className="truncate">{node.subtitle}</span>
                    {node.codexActionTag && (
                      <span
                        className={`font-medium shrink-0 ml-2 ${
                          darkMode ? 'text-emerald-300' : 'text-emerald-700'
                        }`}
                      >
                        {node.codexActionTag}
                      </span>
                    )}
                  </div>
                  </div>
                </div>
              );
            }

            // 5. FRAMELESS EDGE-TO-EDGE OPTION / MEDIA / ANIMATED SPRITE TILE WITH `✦ caption` BELOW
            const isVideo = node.mediaKind === 'video';
            const isNonVisualFile =
              node.mediaKind === 'audio' ||
              node.mediaKind === 'model' ||
              node.mediaKind === 'file';
            const customArtHeight =
              typeof node.h === 'number' && node.h > 80 ? Math.max(72, node.h - 30) : undefined;

            return (
              <div
                key={node.id}
                onMouseDown={(e) => handleNodeMouseDown(e, node)}
                onClick={(e) => handleNodeClick(e, node)}
                onContextMenu={(e) => handleNodeContextMenu(e, node)}
                style={{ left: node.x, top: node.y, width: node.w, zIndex: cardZ }}
                className={`pointer-events-auto group absolute ${cursorCls}`}
              >
                {renderConnectionPorts(node)}
                {renderResizeHandles(node)}
                {renderLockBadge(node)}

                {/* Frameless Edge-to-Edge Artwork Container */}
                <div
                  style={{
                    ...(customArtHeight ? { height: customArtHeight } : {}),
                    ...(valueCheckMode && (selectedNodeIds.length === 0 || isSelected)
                      ? { filter: 'grayscale(1)' }
                      : {}),
                  }}
                  className={`relative rounded-xl overflow-hidden shadow-sm transition-colors ${
                    node.selectedByBoss
                      ? 'ring-[2.5px] ring-[#e11d74] shadow-md'
                      : isSelected || isConnectingSource
                      ? 'ring-2 ring-[#5b5fc7]'
                      : darkMode
                      ? 'ring-1 ring-white/12 hover:ring-white/25'
                      : 'ring-1 ring-black/10 hover:ring-black/20'
                  } ${node.crossedOut ? 'opacity-55' : ''}`}
                >
                  {/* Quick Stamp Badge (click to clear) */}
                  {node.stamp && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleCardStamp(node.id, node.stamp!);
                      }}
                      title="Click to remove stamp"
                      className="absolute top-2 left-2 z-20 px-1.5 py-0.5 rounded-full bg-slate-950/80 text-[13px] leading-none shadow-md cursor-pointer hover:scale-110 transition-transform"
                    >
                      {node.stamp}
                    </button>
                  )}
                  {/* Persistent Magenta ✓ Badge when Picked */}
                  {node.selectedByBoss && (
                    <span
                      title="Picked option"
                      className="absolute top-2 right-2 z-10 w-6 h-6 rounded-full bg-[#e11d74] text-white shadow-md flex items-center justify-center group-hover:opacity-0 transition-opacity pointer-events-none"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                    </span>
                  )}

                  {/* Hover Micro-Bar: ✓ Pick · ✕ Cross-out · 💬 Comment · 🔍 Zoom */}
                  {renderTileHoverBar(node)}

                  {/* Tile Visual Content */}
                  {node.animatedSprite ? (
                    <AnimatedSpriteStage
                      config={node.animatedSprite}
                      title={node.title || 'Animated sprite'}
                      silhouetteMode={silhouetteMode}
                      crossedOut={node.crossedOut}
                      darkMode={darkMode}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        openMediaLightbox({
                          src: node.animatedSprite?.src,
                          title: node.title || 'Walk cycle sprite sheet',
                          subtitle: node.subtitle,
                        });
                      }}
                    />
                  ) : isVideo && node.image ? (
                    <div className="relative aspect-[16/10] bg-black overflow-hidden">
                      <video
                        src={node.image}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/75 text-white text-[10px] font-medium">
                        <Film className="w-3 h-3" />
                        <span>VIDEO</span>
                      </span>
                    </div>
                  ) : isNonVisualFile ? (
                    <div
                      className={`aspect-[16/10] flex flex-col items-center justify-center gap-2 p-4 ${
                        darkMode ? 'bg-slate-900 text-slate-200' : 'bg-white text-stone-800'
                      }`}
                    >
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                          darkMode
                            ? 'bg-indigo-500/20 text-indigo-300'
                            : 'bg-[#f4f5ff] text-[#5b5fc7]'
                        }`}
                      >
                        {node.mediaKind === 'audio' ? (
                          <Music className="w-5 h-5" />
                        ) : node.mediaKind === 'model' ? (
                          <Box className="w-5 h-5" />
                        ) : (
                          <FileText className="w-5 h-5" />
                        )}
                      </div>
                      <div className="text-[12px] font-semibold text-center truncate max-w-full">
                        {node.title}
                      </div>
                      {node.fileSizeLabel && (
                        <div
                          className={`text-[10.5px] ${
                            darkMode ? 'text-slate-400' : 'text-stone-500'
                          }`}
                        >
                          {node.fileSizeLabel}
                        </div>
                      )}
                      {node.mediaKind === 'audio' && node.image && (
                        <audio
                          controls
                          src={node.image}
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          className="w-full h-7 mt-1"
                        />
                      )}
                    </div>
                  ) : (
                    <div
                      className={`relative aspect-[16/10] overflow-hidden ${
                        node.imageFit === 'contain'
                          ? darkMode
                            ? 'bg-slate-900/90 p-2'
                            : 'bg-[#efede6] p-2'
                          : darkMode
                          ? 'bg-slate-900'
                          : 'bg-stone-200/70'
                      }`}
                    >
                      {node.image && (
                        <img
                          src={node.image}
                          alt={node.caption || node.title || 'Option artwork'}
                          draggable={false}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            openMediaLightbox({
                              src: node.image,
                              title: node.caption || node.title || 'Option artwork',
                              subtitle: node.subtitle,
                            });
                          }}
                          className={`w-full h-full ${
                            node.imageFit === 'contain' ? 'object-contain' : 'object-cover'
                          } ${
                            node.crossedOut
                              ? 'grayscale-[50%]'
                              : silhouetteMode
                              ? 'grayscale contrast-200 brightness-75'
                              : ''
                          }`}
                        />
                      )}

                      {/* Subtle Hand-Drawn Red Focus Circle Markup when present */}
                      {node.redCircle && !node.crossedOut && (
                        <svg
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          className="absolute inset-0 w-full h-full pointer-events-none"
                        >
                          <path
                            d={`M ${node.redCircle.cxPct - node.redCircle.rPct} ${node.redCircle.cyPct}
                                C ${node.redCircle.cxPct - node.redCircle.rPct} ${
                              node.redCircle.cyPct - node.redCircle.rPct * 1.25
                            },
                                  ${node.redCircle.cxPct + node.redCircle.rPct * 1.1} ${
                              node.redCircle.cyPct - node.redCircle.rPct * 1.15
                            },
                                  ${node.redCircle.cxPct + node.redCircle.rPct} ${
                              node.redCircle.cyPct + 2
                            }
                                C ${node.redCircle.cxPct + node.redCircle.rPct * 0.95} ${
                              node.redCircle.cyPct + node.redCircle.rPct * 1.25
                            },
                                  ${node.redCircle.cxPct - node.redCircle.rPct * 1.05} ${
                              node.redCircle.cyPct + node.redCircle.rPct * 1.05
                            },
                                  ${node.redCircle.cxPct - node.redCircle.rPct + 3} ${
                              node.redCircle.cyPct - 4
                            }`}
                            fill="rgba(225, 29, 116, 0.08)"
                            stroke="#e11d74"
                            strokeWidth="2.6"
                            strokeLinecap="round"
                          />
                        </svg>
                      )}

                      {/* Thariq-style Bold Crimson SVG ✕ Diagonal Cross */}
                      {node.crossedOut && (
                        <svg
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          className="absolute inset-0 w-full h-full pointer-events-none"
                        >
                          <line
                            x1="10"
                            y1="12"
                            x2="90"
                            y2="88"
                            stroke="#dc2626"
                            strokeWidth="4.2"
                            strokeLinecap="round"
                            strokeOpacity="0.9"
                          />
                          <line
                            x1="90"
                            y1="12"
                            x2="10"
                            y2="88"
                            stroke="#dc2626"
                            strokeWidth="4.2"
                            strokeLinecap="round"
                            strokeOpacity="0.9"
                          />
                        </svg>
                      )}
                    </div>
                  )}
                </div>

                  {/* Extracted Color Swatches Strip (when user clicked Extract Colors) */}
                  {cardPalettes[node.id] && cardPalettes[node.id].length > 0 && (
                    <div
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      className={`mt-1.5 flex items-center gap-1 px-1.5 py-1 rounded-lg border ${
                        darkMode ? 'bg-slate-900/90 border-slate-700' : 'bg-white/95 border-[#e5e2d9]'
                      }`}
                    >
                      {cardPalettes[node.id].map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(hex);
                            setCopiedSwatchHex(hex);
                            window.setTimeout(() => setCopiedSwatchHex(null), 1300);
                            showToast(`Copied ${hex}`);
                          }}
                          title={`Copy ${hex}`}
                          className="h-4 flex-1 rounded border border-black/15 cursor-pointer transition-transform hover:scale-105"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                      {copiedSwatchHex && cardPalettes[node.id].includes(copiedSwatchHex) && (
                        <span className="text-[10px] font-semibold px-1 text-emerald-500">
                          Copied
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setCardPalettes((prev) => {
                            const next = { ...prev };
                            delete next[node.id];
                            return next;
                          })
                        }
                        title="Hide swatches"
                        className="p-0.5 text-slate-400 hover:text-slate-200 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  {/* Clean Muted `✦ caption` Line Below Frameless Artwork */}
                <div className="mt-1.5 px-0.5 flex items-center gap-1.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`text-[11px] shrink-0 ${
                      node.selectedByBoss
                        ? 'text-[#e11d74]'
                        : darkMode
                        ? 'text-indigo-400'
                        : 'text-[#5b5fc7]'
                    }`}
                  >
                    ✦
                  </span>
                  {node.customKind === 'image_ref' ? (
                    <input
                      type="text"
                      readOnly={Boolean(node.locked)}
                      autoFocus={autoFocusNodeId === node.id}
                      onFocus={() => {
                        beginTextEdit('Edit caption');
                        if (autoFocusNodeId === node.id) setAutoFocusNodeId(null);
                      }}
                      onBlur={endTextEdit}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      value={node.caption || ''}
                      onChange={(e) => handleUpdateNodeField(node.id, { caption: e.target.value })}
                      placeholder="Add caption..."
                      className={`w-full bg-transparent text-[11.5px] font-medium outline-none ${
                        darkMode
                          ? 'text-slate-200 placeholder:text-slate-500'
                          : 'text-stone-700 placeholder:text-stone-400'
                      }`}
                    />
                  ) : (
                    <span
                      className={`text-[11.5px] font-medium truncate ${
                        node.crossedOut
                          ? darkMode
                            ? 'line-through text-slate-500'
                            : 'line-through text-stone-400'
                          : darkMode
                          ? 'text-slate-300'
                          : 'text-stone-600'
                      }`}
                    >
                      {node.caption || node.title}
                    </span>
                  )}
                </div>

                {/* Cross-Workspace Drag-to-Link Handle & Existing Linked Bible Badges */}
                {(() => {
                  const cardLinks = workspaceLinks.filter(
                    (l) => (l.from.tab === 'canvas' && l.from.id === node.id) || (l.to.tab === 'canvas' && l.to.id === node.id)
                  );
                  const alwaysShow = Boolean(node.selectedByBoss || isSelected || cardLinks.length > 0);
                  return (
                    <div
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      className={`mt-1.5 flex flex-wrap items-center gap-1 transition-opacity ${
                        alwaysShow ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                      }`}
                    >
                      <span
                        draggable
                        onDragStart={(e) => {
                          e.stopPropagation();
                          startStudioLinkDrag(e, {
                            tab: 'canvas',
                            id: node.id,
                            label: node.title || node.caption || 'Canvas Card',
                            previewUrl: node.image,
                          });
                        }}
                        title="Drag onto the Game Bible or Story & Rules tab in the TopBar to link this card"
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10.5px] font-medium cursor-grab active:cursor-grabbing select-none ${
                          darkMode
                            ? 'bg-indigo-950/60 border-indigo-500/40 text-indigo-200 hover:bg-indigo-900/70'
                            : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                        }`}
                      >
                        <Link2 className="w-2.5 h-2.5 shrink-0" />
                        <span>Drag to Link</span>
                      </span>
                      {cardLinks.map((l) => {
                        const peer = l.from.tab === 'canvas' && l.from.id === node.id ? l.to : l.from;
                        return (
                          <span
                            key={l.id}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium ${
                              darkMode
                                ? 'bg-slate-800 border-slate-600 text-slate-200'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            <BookOpen className="w-2.5 h-2.5 text-rose-400 shrink-0" />
                            <span className="max-w-[110px] truncate">{peer.label}</span>
                          </span>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* Winner Actions on Picked Cards: Promote Winner → Game Bible & Send to Story */}
                {node.selectedByBoss && (
                  <div
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    className="mt-1.5 flex flex-wrap items-center gap-1"
                  >
                    <button
                      type="button"
                      onClick={() => handlePromoteToBible(node)}
                      title="Promote this picked winner to Game Bible"
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10.5px] font-semibold transition-colors cursor-pointer ${
                        darkMode
                          ? 'bg-rose-950/75 border-rose-500/50 text-rose-100 hover:bg-[#e11d74] hover:border-[#e11d74] hover:text-white'
                          : 'bg-[#fff0f6] border-[#f5bfd6] text-[#9d174d] hover:bg-[#e11d74] hover:border-[#e11d74] hover:text-white'
                      }`}
                    >
                      <Trophy className="w-2.5 h-2.5 shrink-0" />
                      <span>Promote Winner → Game Bible</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSendToStory(node)}
                      title="Send this card to the Story board"
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10.5px] font-medium transition-colors cursor-pointer ${
                        darkMode
                          ? 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-indigo-600 hover:border-indigo-500 hover:text-white'
                          : 'bg-white border-[#dfdcd3] text-stone-700 hover:bg-[#5b5fc7] hover:border-[#5b5fc7] hover:text-white'
                      }`}
                    >
                      <Send className="w-2.5 h-2.5 shrink-0" />
                      <span>Send to Story</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          </div>

          {/* SMART GUIDES SNAP LINES OVERLAY (magenta center / indigo edge guides during drag) */}
          {smartGuides.length > 0 && (
            <svg
              width={50000}
              height={50000}
              viewBox="-25000 -25000 50000 50000"
              style={{ left: -25000, top: -25000 }}
              className="absolute pointer-events-none overflow-visible z-[25]"
              aria-hidden="true"
            >
              {smartGuides.map((g, idx) => {
                const stroke = g.tone === 'magenta' ? '#e11d74' : '#5b5fc7';
                const sw = Math.max(1.2, 1.5 / Math.max(scale, 0.35));
                return g.type === 'v' ? (
                  <line
                    key={`sg-v-${idx}`}
                    x1={g.pos}
                    y1={g.start}
                    x2={g.pos}
                    y2={g.end}
                    stroke={stroke}
                    strokeWidth={sw}
                    strokeDasharray={`${5 / Math.max(scale, 0.35)} ${4 / Math.max(scale, 0.35)}`}
                  />
                ) : (
                  <line
                    key={`sg-h-${idx}`}
                    x1={g.start}
                    y1={g.pos}
                    x2={g.end}
                    y2={g.pos}
                    stroke={stroke}
                    strokeWidth={sw}
                    strokeDasharray={`${5 / Math.max(scale, 0.35)} ${4 / Math.max(scale, 0.35)}`}
                  />
                );
              })}
            </svg>
          )}

          {/* Marquee Multi-Select Rectangle */}
          {marqueeBox && (
            <div
              className="absolute pointer-events-none z-30 border border-[#5b5fc7] bg-[#5b5fc7]/12 rounded-sm"
              style={{
                left: Math.min(marqueeBox.x1, marqueeBox.x2),
                top: Math.min(marqueeBox.y1, marqueeBox.y2),
                width: Math.abs(marqueeBox.x2 - marqueeBox.x1),
                height: Math.abs(marqueeBox.y2 - marqueeBox.y1),
              }}
            />
          )}

          {/* Inline arrow labels (on ANY edge when editing or labeled!) */}
          {edgePaths.map((edge) => {
            const isEditing = editingEdgeId === edge.id;
            const hasLabel = Boolean(edge.label && edge.label.trim().length > 0);
            if (!isEditing && !hasLabel) return null;

            return (
              <div
                key={`lbl-${edge.id}`}
                style={{ left: edge.mx, top: edge.my }}
                onMouseDown={(e) => e.stopPropagation()}
                onContextMenu={(e) => contextMenu.openMenu(e, { kind: 'edge', edgeId: edge.id })}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-[22]"
              >
                {isEditing ? (
                  <div
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full border shadow-sm ${
                      darkMode
                        ? 'bg-slate-900 border-indigo-400 text-slate-100'
                        : 'bg-white border-[#5b5fc7] text-stone-900'
                    }`}
                  >
                    <input
                      type="text"
                      autoFocus
                      value={edge.label || ''}
                      onFocus={() => beginTextEdit('Edit arrow label')}
                      onChange={(e) =>
                        setEdges((prev) =>
                          prev.map((ed) =>
                            ed.id === edge.id ? { ...ed, label: e.target.value } : ed
                          )
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') {
                          endTextEdit();
                          setEditingEdgeId(null);
                        }
                      }}
                      onBlur={() => {
                        endTextEdit();
                        setEditingEdgeId(null);
                      }}
                      placeholder="Optional label..."
                      className="w-[120px] bg-transparent text-[10.5px] font-medium outline-none"
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        textEditOriginRef.current = null;
                        handleDeleteEdge(edge.id);
                      }}
                      title="Delete arrow"
                      aria-label="Delete arrow"
                      className="p-0.5 rounded-full text-rose-500 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      beginTextEdit('Edit arrow label');
                      setEditingEdgeId(edge.id);
                    }}
                    title="Click to edit arrow label"
                    className={`group/edge inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-medium cursor-text whitespace-nowrap shadow-2xs ${
                      darkMode
                        ? 'bg-slate-900/95 border-indigo-400/50 text-indigo-200'
                        : 'bg-white/95 border-[#d6d9ff] text-[#4548a8]'
                    }`}
                  >
                    <span>{edge.label}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteEdge(edge.id);
                      }}
                      title="Delete connection"
                      aria-label="Delete connection"
                      className="opacity-0 group-hover/edge:opacity-100 p-0.5 -mr-1 rounded-full hover:bg-rose-500/20 text-rose-500 cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {/* TOP-LEVEL INFINITE 4-QUADRANT SVG DRAWING LAYER: z-30 ABOVE cards! */}
          <svg
            width={50000}
            height={50000}
            viewBox="-25000 -25000 50000 50000"
            onMouseDown={handleDrawLayerMouseDown}
            style={{ left: -25000, top: -25000 }}
            className={`absolute overflow-visible ${
              isDrawingToolActive && !spacePressed
                ? 'z-30 pointer-events-auto cursor-crosshair'
                : 'z-20 pointer-events-none'
            }`}
            aria-label="Canvas drawing annotation layer"
          >
            <defs>
              <marker
                id="canvas-draw-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6.5"
                markerHeight="6.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 9 5 L 0 9 z" fill="#e11d74" />
              </marker>
            </defs>

            {strokes.map((st) => {
              if (st.kind === 'pin' && st.points[0]) {
                const p = st.points[0];
                return (
                  <g key={st.id} style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.35))' }}>
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={13}
                      fill={st.color}
                      stroke="#ffffff"
                      strokeWidth={2.5}
                    />
                    <text
                      x={p.x}
                      y={p.y + 4.5}
                      textAnchor="middle"
                      fontSize={12}
                      fontWeight={700}
                      fill="#ffffff"
                    >
                      {st.pinIndex ?? 1}
                    </text>
                  </g>
                );
              }

              if (st.kind === 'circle' && st.points.length >= 2) {
                const [a, b] = [st.points[0], st.points[st.points.length - 1]];
                return (
                  <ellipse
                    key={st.id}
                    cx={(a.x + b.x) / 2}
                    cy={(a.y + b.y) / 2}
                    rx={Math.max(5, Math.abs(b.x - a.x) / 2)}
                    ry={Math.max(5, Math.abs(b.y - a.y) / 2)}
                    fill="rgba(225, 29, 116, 0.08)"
                    stroke={st.color}
                    strokeWidth={3.2}
                  />
                );
              }

              if (st.kind === 'rect' && st.points.length >= 2) {
                const [a, b] = [st.points[0], st.points[st.points.length - 1]];
                return (
                  <rect
                    key={st.id}
                    x={Math.min(a.x, b.x)}
                    y={Math.min(a.y, b.y)}
                    width={Math.max(6, Math.abs(b.x - a.x))}
                    height={Math.max(6, Math.abs(b.y - a.y))}
                    rx={8}
                    fill="rgba(225, 29, 116, 0.08)"
                    stroke={st.color}
                    strokeWidth={3.2}
                  />
                );
              }

              if (st.kind === 'arrow' && st.points.length >= 2) {
                const [a, b] = [st.points[0], st.points[st.points.length - 1]];
                return (
                  <line
                    key={st.id}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={st.color}
                    strokeWidth={3.4}
                    strokeLinecap="round"
                    markerEnd="url(#canvas-draw-arrow)"
                  />
                );
              }

              if (st.points.length < 2) return null;
              const d = st.points
                .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                .join(' ');
              return (
                <path
                  key={st.id}
                  d={d}
                  fill="none"
                  stroke={st.color}
                  strokeWidth={3.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              );
            })}

            {/* Ephemeral Laser Pointer Trail (auto-fades ~1.5s, never stored in undo history) */}
            {laserTrail.length >= 2 && (
              <path
                d={laserTrail
                  .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                  .join(' ')}
                fill="none"
                stroke="#f43f5e"
                strokeWidth={5}
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{
                  filter: 'drop-shadow(0 0 8px rgba(244,63,94,0.85))',
                  opacity: laserFading ? 0 : 0.92,
                  transition: 'opacity 1.4s ease-out',
                }}
              />
            )}
          </svg>
        </div>

        {/* Click-on-Canvas Quick-Add Menu */}
        {quickAddMenu && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{ left: quickAddMenu.screenX, top: quickAddMenu.screenY }}
            className={`absolute z-40 w-[198px] rounded-xl border shadow-2xl p-1.5 flex flex-col gap-0.5 backdrop-blur-md ${
              darkMode
                ? 'bg-slate-900/95 border-slate-700 text-slate-100'
                : 'bg-white/95 border-[#e3e0d8] text-[#1c1917]'
            }`}
          >
            <div
              className={`px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                darkMode ? 'text-slate-400' : 'text-stone-400'
              }`}
            >
              Add here
            </div>
            <button
              type="button"
              onClick={() =>
                handleSpawnPinkNoteAt({ x: quickAddMenu.worldX, y: quickAddMenu.worldY })
              }
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition-colors ${
                darkMode
                  ? 'hover:bg-rose-950/70 text-rose-200'
                  : 'hover:bg-[#fff0f6] text-[#9d174d]'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5 shrink-0" />
              <span>Pink Note</span>
            </button>
            <button
              type="button"
              onClick={() => {
                pendingUploadWorldRef.current = {
                  x: quickAddMenu.worldX,
                  y: quickAddMenu.worldY,
                };
                setQuickAddMenu(null);
                fileInputRef.current?.click();
              }}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition-colors ${
                darkMode
                  ? 'hover:bg-indigo-950/60 text-indigo-300'
                  : 'hover:bg-[#f4f5ff] text-[#5b5fc7]'
              }`}
            >
              <ImagePlus className="w-3.5 h-3.5 shrink-0" />
              <span>Upload Media</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleSpawnIdeaCard({ x: quickAddMenu.worldX, y: quickAddMenu.worldY })
              }
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition-colors ${
                darkMode ? 'hover:bg-slate-800 text-slate-200' : 'hover:bg-stone-100 text-stone-700'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5 shrink-0" />
              <span>Idea Card</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleSpawnSectionAt({ x: quickAddMenu.worldX, y: quickAddMenu.worldY })
              }
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition-colors ${
                darkMode ? 'hover:bg-slate-800 text-slate-200' : 'hover:bg-stone-100 text-stone-700'
              }`}
            >
              <Frame className="w-3.5 h-3.5 shrink-0" />
              <span>Section Frame</span>
            </button>
          </div>
        )}

        {/* DRAGGABLE VERTICAL LEFT FLOATING ICON TOOLBAR (Double-click grip to snap back left!) */}
        <div
          ref={dockRef}
          onMouseDown={(e) => e.stopPropagation()}
          style={
            dockPos
              ? { left: dockPos.x, top: dockPos.y }
              : { left: 14, top: 68 }
          }
          className={`absolute z-30 flex flex-col items-center gap-0.5 rounded-2xl border p-1.5 shadow-lg backdrop-blur-md ${
            darkMode
              ? 'bg-slate-900/95 border-slate-700 text-slate-100'
              : 'bg-white/95 border-[#e3e0d8] text-[#1c1917]'
          }`}
        >
          {/* Drag Grip Handle */}
          <button
            type="button"
            onMouseDown={handleDockDragStart}
            onDoubleClick={() => setDockPos(null)}
            title="Drag toolbar anywhere · Double-click to snap left"
            aria-label="Drag canvas toolbar"
            className={`w-full h-5 flex items-center justify-center rounded-lg cursor-grab active:cursor-grabbing transition-colors ${
              darkMode
                ? 'text-slate-500 hover:text-slate-200 hover:bg-slate-800'
                : 'text-stone-400 hover:text-stone-700 hover:bg-stone-100'
            }`}
          >
            <GripHorizontal className="w-3.5 h-3.5" />
          </button>

          <div className={`w-5 h-px my-0.5 shrink-0 ${darkMode ? 'bg-slate-700' : 'bg-[#e5e2d9]'}`} />

          {/* Select & Hand (Pan) */}
          {(
            [
              {
                id: 'select',
                title: 'Select (V) — drag cards or click empty canvas to add a note',
                icon: <MousePointer2 className="w-4 h-4" />,
              },
              {
                id: 'pan',
                title: 'Hand / Pan (H) — infinite 4-quadrant pan',
                icon: <Hand className="w-4 h-4" />,
              },
            ] as const
          ).map((tool) => {
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  setConnectingFromId(null);
                  setActiveTool(tool.id);
                }}
                title={tool.title}
                aria-label={tool.title}
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  active
                    ? darkMode
                      ? 'bg-white text-slate-950'
                      : 'bg-[#1c1917] text-white'
                    : darkMode
                    ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950'
                }`}
              >
                {tool.icon}
              </button>
            );
          })}

          <div
            className={`w-5 h-px my-0.5 shrink-0 ${darkMode ? 'bg-slate-700' : 'bg-[#e5e2d9]'}`}
          />

          {/* Drawing Tools: Pencil · Circle · Rect · Arrow · Pin · Laser */}
          {(
            [
              { id: 'pencil', title: 'Pencil (P) — draw freehand above cards', icon: <Pencil className="w-4 h-4" /> },
              { id: 'circle', title: 'Circle (O) — circle details on cards', icon: <Circle className="w-4 h-4" /> },
              { id: 'rect', title: 'Rect (R) — frame region on cards', icon: <Square className="w-4 h-4" /> },
              { id: 'arrow', title: 'Arrow (A) — draw pointer arrow', icon: <ArrowUpRight className="w-4 h-4" /> },
              { id: 'pin', title: 'Pin — drop numbered callout pin', icon: <MapPin className="w-4 h-4" /> },
              { id: 'laser', title: 'Laser Pointer (K) — ephemeral highlight trail that fades in 1.5s', icon: <Flame className="w-4 h-4" /> },
            ] as const
          ).map((tool) => {
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => {
                  setConnectingFromId(null);
                  setActiveTool((cur) => (cur === tool.id ? 'select' : tool.id));
                }}
                title={tool.title}
                aria-label={tool.title}
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#e11d74] text-white'
                    : darkMode
                    ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950'
                }`}
              >
                {tool.icon}
              </button>
            );
          })}

          {/* Clear drawn marks when strokes exist */}
          {strokes.length > 0 && (
            <button
              type="button"
              onClick={() => setStrokes([], 'Clear drawn marks')}
              title="Clear all drawn marks (can Undo)"
              aria-label="Clear all drawn marks"
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                darkMode
                  ? 'text-rose-300 hover:bg-slate-800'
                  : 'text-rose-600 hover:bg-rose-50'
              }`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          <div
            className={`w-5 h-px my-0.5 shrink-0 ${darkMode ? 'bg-slate-700' : 'bg-[#e5e2d9]'}`}
          />

          {/* Creation Tools: Pink Note · Idea Card · Drop Media · Connect · Section Frame · Sketch Level */}
          <button
            type="button"
            onClick={handleSpawnPinkNote}
            title="Note (N) — spawn editable AI Prompt / Personal note"
            aria-label="Add Note"
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              darkMode
                ? 'text-rose-300 hover:bg-slate-800'
                : 'text-[#e11d74] hover:bg-[#fff0f6]'
            }`}
          >
            <StickyNote className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => handleSpawnIdeaCard()}
            title="Idea Card — spawn editable title & description card"
            aria-label="Add Idea Card"
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              darkMode
                ? 'text-amber-300 hover:bg-slate-800'
                : 'text-amber-600 hover:bg-amber-50'
            }`}
          >
            <Lightbulb className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              pendingUploadWorldRef.current = null;
              fileInputRef.current?.click();
            }}
            title="Image / Media (I) — upload images, videos, GIFs, or files (or drag-drop / Ctrl+V)"
            aria-label="Drop images, videos, GIFs, or files"
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              darkMode
                ? 'text-indigo-300 hover:bg-slate-800'
                : 'text-[#5b5fc7] hover:bg-[#f4f5ff]'
            }`}
          >
            <ImagePlus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setConnectingFromId(null);
              setActiveTool((cur) => (cur === 'connect' ? 'select' : 'connect'));
            }}
            title="Connector Line (L) — link any two cards with a clean indigo arrow"
            aria-label="Connect cards with arrow"
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              activeTool === 'connect' || Boolean(connectingFromId)
                ? 'bg-[#5b5fc7] text-white'
                : darkMode
                ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950'
            }`}
          >
            <Link2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setConnectingFromId(null);
              setActiveTool((cur) => (cur === 'section' ? 'select' : 'section'));
            }}
            title="Section Frame (S) — drag to frame a collapsible group of cards"
            aria-label="Section Frame tool"
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              activeTool === 'section'
                ? 'bg-[#5b5fc7] text-white'
                : darkMode
                ? 'text-slate-300 hover:bg-slate-800 hover:text-white'
                : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950'
            }`}
          >
            <Frame className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowSketchModal(true)}
            title="Sketch a Level — paint flat layout blockout and turn it into a 3D level"
            aria-label="Sketch a Level"
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              darkMode
                ? 'text-emerald-300 hover:bg-slate-800'
                : 'text-emerald-700 hover:bg-emerald-50'
            }`}
          >
            <PenTool className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setSilhouetteMode((v) => !v)}
            title="Silhouette readability check"
            aria-label="Toggle silhouette readability check"
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              silhouetteMode
                ? darkMode
                  ? 'bg-white text-slate-950'
                  : 'bg-[#1c1917] text-white'
                : darkMode
                ? 'text-slate-400 hover:bg-slate-800 hover:text-white'
                : 'text-stone-500 hover:bg-stone-100 hover:text-stone-950'
            }`}
          >
            <Contrast className="w-4 h-4" />
          </button>
        </div>

        {/* Bottom-Right Interactive Minimap + Zoom Control */}
        <div
          className="absolute bottom-4 right-4 z-20 flex flex-col items-end gap-1.5"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div
            onDoubleClick={fitAll}
            title="Click or drag viewport box to pan camera · Double-click to Fit All"
            className={`w-[152px] h-[92px] rounded-xl border shadow-sm p-1.5 cursor-grab active:cursor-grabbing overflow-hidden backdrop-blur-sm ${
              darkMode
                ? 'bg-slate-900/95 border-slate-700'
                : 'bg-white/95 border-[#e4e2da]'
            }`}
          >
            <svg
              ref={minimapSvgRef}
              onMouseDown={handleMinimapMouseDown}
              viewBox={`${minimapViewBox.minX} ${minimapViewBox.minY} ${minimapViewBox.w} ${minimapViewBox.h}`}
              className="w-full h-full"
            >
              {sections.map((sec) => (
                <rect
                  key={`mm-sec-${sec.id}`}
                  x={sec.x}
                  y={sec.y}
                  width={sec.w}
                  height={sec.collapsed ? 42 : sec.h}
                  rx={16}
                  fill="#5b5fc7"
                  fillOpacity={0.14}
                  stroke="#5b5fc7"
                  strokeOpacity={0.45}
                  strokeWidth={Math.max(8, minimapViewBox.w * 0.008)}
                />
              ))}
              {visibleNodes.map((n) => {
                const fill =
                  n.kind === 'human_prompt' || n.customKind === 'sticky_note'
                    ? '#e11d74'
                    : n.customKind === 'idea_card'
                    ? '#f59e0b'
                    : n.kind === 'ai_note'
                    ? '#5b5fc7'
                    : n.kind === 'sketch_to_world'
                    ? '#10b981'
                    : n.selectedByBoss
                    ? '#e11d74'
                    : '#64748b';
                return (
                  <rect
                    key={n.id}
                    x={n.x}
                    y={n.y}
                    width={n.w}
                    height={estimateNodeHeight(n)}
                    rx={14}
                    fill={fill}
                    fillOpacity={n.crossedOut ? 0.22 : 0.72}
                  />
                );
              })}
              <rect
                x={minimapViewportRect.x}
                y={minimapViewportRect.y}
                width={minimapViewportRect.w}
                height={minimapViewportRect.h}
                fill={darkMode ? 'rgba(129, 140, 248, 0.16)' : 'rgba(91, 95, 199, 0.12)'}
                stroke={darkMode ? '#818cf8' : '#5b5fc7'}
                strokeWidth={Math.max(10, minimapViewBox.w * 0.012)}
                strokeOpacity={0.9}
                rx={16}
              />
            </svg>
          </div>

          <div
            className={`flex items-center gap-1 border rounded-xl px-1.5 py-1 shadow-xs text-[11px] font-medium backdrop-blur-sm ${
              darkMode
                ? 'bg-slate-900/95 border-slate-700 text-slate-200'
                : 'bg-white/95 border-[#e4e2da] text-stone-700'
            }`}
          >
            <button
              type="button"
              onClick={() => setScale((s) => Number(Math.max(0.25, s - 0.1).toFixed(2)))}
              className={`p-1 rounded-lg cursor-pointer ${
                darkMode ? 'hover:bg-slate-800' : 'hover:bg-stone-100'
              }`}
              title="Zoom out"
              aria-label="Zoom out"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={resetZoom100}
              title="Reset zoom to 100% (0)"
              className={`w-10 text-center tabular-nums rounded px-1 py-0.5 cursor-pointer transition-colors ${
                darkMode ? 'hover:bg-slate-800' : 'hover:bg-stone-100'
              }`}
            >
              {Math.round(scale * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setScale((s) => Number(Math.min(2.2, s + 0.1).toFixed(2)))}
              className={`p-1 rounded-lg cursor-pointer ${
                darkMode ? 'hover:bg-slate-800' : 'hover:bg-stone-100'
              }`}
              title="Zoom in"
              aria-label="Zoom in"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Bottom-Center Action / Undo Toast */}
        {toast && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-950/95 border border-slate-700 text-white text-[12px] font-medium shadow-xl"
          >
            <span>{toast.msg}</span>
            {toast.undoable && history.canUndo && (
              <button
                type="button"
                onClick={() => {
                  const restoreId = lastDeletedBoardIdRef.current;
                  history.undo();
                  if (restoreId) {
                    setActiveBoardIdByGame((prev) => ({ ...prev, [gameId]: restoreId }));
                    lastDeletedBoardIdRef.current = null;
                  }
                }}
                className="px-2 py-0.5 rounded-lg bg-[#5b5fc7] hover:bg-[#4c50b5] text-white text-[11px] font-semibold transition-colors cursor-pointer"
              >
                Undo
              </button>
            )}
          </div>
        )}

        {/* Universal Floating Prompt Box (top-right, never overlaps bottom-right Minimap/Zoom) */}
        {showPromptBox && selectedLabels.length > 0 && (
          <div onMouseDown={(e) => e.stopPropagation()}>
            <FloatingPromptBox
              selectedLabels={selectedLabels}
              noteText={noteText}
              onChangeNoteText={setNoteText}
              attachments={attachments}
              onAddAttachment={(att) => setAttachments((prev) => [...prev, att])}
              onRemoveAttachment={(i) => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
              inlineSegments={inlineSegments}
              onChangeInlineSegments={setInlineSegments}
              onAddToQueue={handleQueueSelectedCanvas}
              canRevert={false}
              onClearSelection={() => {
                setSelectedNodeIds([]);
                setShowPromptBox(false);
              }}
              variant="floating"
              darkMode={darkMode}
              justQueuedMsg={justQueuedMsg}
            />
          </div>
        )}

        {/* Right-Click StudioContextMenu */}
        <StudioContextMenu
          open={contextMenu.state.open}
          x={contextMenu.state.x}
          y={contextMenu.state.y}
          items={contextMenuItems}
          title={contextMenuTitle}
          onClose={contextMenu.closeMenu}
          darkMode={darkMode}
        />
      </div>

      {/* Real Paintable "Sketch a Level" Modal */}
      <SketchLevelModal
        open={showSketchModal}
        darkMode={darkMode}
        defaultTitle={`Level Sketch · ${currentBoard.name}`}
        onClose={() => setShowSketchModal(false)}
        onSubmit={handleSubmitSketchToAi}
      />

      {/* Video-Only "How Thariq from OpenAI uses Canvas" Modal (exact xQc stream iframe) */}
      {showThariqModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="thariq-canvas-modal-title"
          onClick={() => setShowThariqModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/85 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[960px] rounded-2xl border border-slate-800 bg-black shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <h2
                id="thariq-canvas-modal-title"
                className="text-[13px] font-semibold text-white whitespace-nowrap"
              >
                How Thariq from OpenAI uses Canvas
              </h2>
              <button
                type="button"
                onClick={() => setShowThariqModal(false)}
                aria-label="Close video"
                title="Close (Esc)"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative w-full aspect-video bg-black">
              <iframe
                src="https://www.youtube-nocookie.com/embed/XQNxOS3xkVA?start=20245&autoplay=1&rel=0"
                title="How Thariq from OpenAI uses Canvas"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
