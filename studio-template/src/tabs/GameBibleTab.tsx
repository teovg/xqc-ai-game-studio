import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Bold,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Columns2,
  Copy,
  Download,
  EyeOff,
  FileText,
  FolderSync,
  GitCompare,
  Heading2,
  HelpCircle,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListTree,
  Lock,
  Maximize2,
  MessageSquarePlus,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Pencil,
  Plus,
  Quote,
  RefreshCw,
  RotateCcw,
  Rows2,
  Search,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  Table2,
  Tag,
  Trash2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  BibleToStorySyncEntry,
  GameId,
  InlinePromptSegment,
  ReviewQueueAction,
  StudioSimulationDataset,
  SyncedStoryNodeEntry,
} from '../types/studio';
import type { StudioTab } from '../components/TopBar';
import { ResizeHandle, usePersistedPanelWidth } from '../components/ResizeHandle';
import { InlineMediaPrompt } from '../components/InlineMediaPrompt';
import { openMediaLightbox } from '../components/MediaLightbox';
import {
  StudioContextMenu,
  useContextMenu,
  type ContextMenuItem,
} from '../components/StudioContextMenu';
import { useGlobalPaste } from '../hooks/useGlobalPaste';
import { MarkdownSyncModal, type MarkdownConflict } from '../components/MarkdownSyncModal';
import { ValueLinksModal } from '../components/ValueLinksModal';
import type { DesignValueRecord } from '../utils/valueLinks';
import {
  hasStudioLinkDrag,
  readStudioLinkDrag,
  startStudioLinkDrag,
  useWorkspaceLinks,
} from '../utils/workspaceLinks';

export interface GameBibleTabProps {
  dataset: StudioSimulationDataset;
  activeGame: GameId;
  currentTab?: StudioTab;
  darkMode: boolean;
  masterMuted: boolean;
  onJumpToCanvasNode: (nodeId: string) => void;
  onAddToReviewQueue: (item: {
    targetId: string;
    targetName: string;
    tab: 'bible';
    note: string;
    attachments: { name: string; previewUrl?: string }[];
    action: ReviewQueueAction;
  }) => void;
  dockedMode?: boolean;
  onExpandFullPage?: () => void;
  onCloseDocked?: () => void;
  highlightSectionId?: string | null;
  syncedStoryNodes?: SyncedStoryNodeEntry[];
  onSyncBibleToStory?: (entry: BibleToStorySyncEntry) => void;
  onJumpToStoryNode?: (nodeId: string) => void;
  onOpenProjectRules?: () => void;
  activeRulesCount?: number;
}

type DocStatus = 'Draft' | 'Review' | 'Locked';

interface BibleDocProperties {
  status: DocStatus;
  owner: string;
  version: string;
  lastUpdated: string;
}

type CalloutKind = 'locked-rule' | 'open-question' | 'risk';

interface BibleCallout {
  id: string;
  kind: CalloutKind;
  title: string;
  text: string;
}

interface BibleBullet {
  id: string;
  lead?: string;
  text: string;
}

interface BibleTableRow {
  id: string;
  cells: string[];
  statusColumnIndex?: number;
}

interface BibleTable {
  headers: string[];
  alignments: ('left' | 'right')[];
  rows: BibleTableRow[];
}

interface BibleFigure {
  src: string;
  alt: string;
  title: string;
  subtitle: string;
  caption: string;
  contain?: boolean;
  maxHeightClass?: string;
}

interface BibleInsertedMedia {
  id: string;
  name: string;
  size: string;
  previewUrl?: string;
  kind: 'image' | 'video' | 'file';
}

interface BibleAudio {
  title: string;
  subtitle: string;
  src: string;
}

interface BibleDoc {
  id: string;
  slug: string;
  title: string;
  fileName: string;
  parentId?: string | null;
  tags?: string[];
  humanOnly?: boolean;
  properties: BibleDocProperties;
  sections: BibleSection[];
}

interface BibleSection {
  id: string;
  title: string;
  origin: 'Streamer pick' | 'AI pick';
  linkedNodeId: string;
  showCanvasLink?: boolean;
  humanOnly?: boolean;
  summary: string;
  callouts?: BibleCallout[];
  bullets?: BibleBullet[];
  table?: BibleTable;
  figure?: BibleFigure;
  insertedMedia?: BibleInsertedMedia[];
  audio?: BibleAudio;
}

type BibleContextTarget =
  | { kind: 'doc'; docId: string }
  | { kind: 'section'; docId: string; sectionId: string }
  | { kind: 'graph-node'; docId: string };

interface LinkPreviewState {
  docId: string;
  x: number;
  y: number;
}

interface SlashMenuState {
  query: string;
  sectionId: string;
  top: number;
  left: number;
  activeEl: HTMLElement | null;
}

interface VaultSearchResult {
  id: string;
  docId: string;
  docTitle: string;
  sectionId: string;
  sectionTitle: string;
  matchSource: string;
  snippet: string;
}

interface PendingAttachment {
  id: string;
  name: string;
  size: string;
  previewUrl?: string;
  kind: 'image' | 'video' | 'file';
}

interface CitationChip {
  id: string;
  quote: string;
  comment: string;
  sectionId: string;
  sectionLabel: string;
  linkedNodeId: string;
  attachments: { name: string; size?: string; previewUrl?: string }[];
}

interface CiteOverlayState {
  mode: 'pill' | 'popover';
  quote: string;
  sectionId: string;
  sectionLabel: string;
  linkedNodeId: string;
  pillTop: number;
  pillLeft: number;
  popTop: number;
  popLeft: number;
}

interface SessionQueuedNote {
  id: string;
  sectionLabel: string;
  summary: string;
  citationCount: number;
  attachmentCount: number;
  timeLabel: string;
}

interface JumpRailTick {
  id: string;
  targetElId: string;
  sectionId: string;
  label: string;
  isSubBlock?: boolean;
}

const ALLOWED_INLINE_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'BR', 'SPAN', 'H3']);

function sanitizeInlineHtml(raw: string): string {
  if (typeof document === 'undefined') return raw;
  const template = document.createElement('template');
  template.innerHTML = raw;

  const cleanNode = (node: Node): Node => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent || '');
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      const tag = el.tagName.toUpperCase();
      if (ALLOWED_INLINE_TAGS.has(tag)) {
        const safeEl = document.createElement(tag.toLowerCase());
        if (tag === 'H3') {
          safeEl.className = 'text-[15px] font-semibold mt-1 mb-0.5';
        }
        el.childNodes.forEach((child) => safeEl.appendChild(cleanNode(child)));
        return safeEl;
      }
      const frag = document.createDocumentFragment();
      el.childNodes.forEach((child) => frag.appendChild(cleanNode(child)));
      return frag;
    }
    return document.createTextNode('');
  };

  const out = document.createElement('div');
  template.content.childNodes.forEach((child) => out.appendChild(cleanNode(child)));
  return out.innerHTML;
}

function stripHtmlAndWiki(raw: string): string {
  return raw
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, a: string, b?: string) => b || a)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function applyInlineFormatToSelection(
  tagName: 'strong' | 'em' | 'h3',
  container: HTMLElement | null
): boolean {
  if (typeof window === 'undefined' || !container) return false;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  const range = sel.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return false;

  const anchorEl =
    range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
      ? (range.commonAncestorContainer as HTMLElement)
      : range.commonAncestorContainer.parentElement;
  const editableHost = anchorEl?.closest('[contenteditable="true"]') as HTMLElement | null;
  if (!editableHost) return false;

  if (range.collapsed) {
    if (tagName === 'h3') {
      const heading = document.createElement('h3');
      heading.className = 'text-[15px] font-semibold mt-1 mb-0.5';
      heading.textContent = 'Sub-heading';
      range.insertNode(heading);
      const nextRange = document.createRange();
      nextRange.selectNodeContents(heading);
      sel.removeAllRanges();
      sel.addRange(nextRange);
      editableHost.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    return false;
  }

  // Toggle off if selection is already inside the exact same tag
  const existingTag = anchorEl?.closest(tagName);
  if (existingTag && editableHost.contains(existingTag)) {
    const parent = existingTag.parentNode;
    if (parent) {
      const frag = document.createDocumentFragment();
      while (existingTag.firstChild) {
        frag.appendChild(existingTag.firstChild);
      }
      parent.replaceChild(frag, existingTag);
      editableHost.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
  }

  const wrapper = document.createElement(tagName);
  if (tagName === 'h3') {
    wrapper.className = 'text-[15px] font-semibold mt-1 mb-0.5';
  }
  const contents = range.extractContents();
  wrapper.appendChild(contents);
  range.insertNode(wrapper);

  const nextRange = document.createRange();
  nextRange.selectNodeContents(wrapper);
  sel.removeAllRanges();
  sel.addRange(nextRange);
  editableHost.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

function classifyFileKind(file: File): 'image' | 'video' | 'file' {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  return 'file';
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function buildLastLanternSections(dataset: StudioSimulationDataset): BibleSection[] {
  const sbPitch = dataset.storybook.find((s) => s.id === 'sb-pitch');
  const sbArt = dataset.storybook.find((s) => s.id === 'sb-art');
  const sbCast = dataset.storybook.find((s) => s.id === 'sb-cast');
  const sbTowers = dataset.storybook.find((s) => s.id === 'sb-towers');
  const sbLevel1 = dataset.storybook.find((s) => s.id === 'sb-level1');

  const cleanedLevel1Summary = sbLevel1?.summary
    ? sbLevel1.summary
        .replace(
          /traced via SAM 3 for zero collider drift/gi,
          'matched cleanly so roads and build pads line up'
        )
        .replace(/-14\.0?\s*LUFS\s*/gi, 'balanced ')
    : 'Emberfall Road was painted directly from the 20-second flat blockout sketch so tower pads and paths line up cleanly, paired with a 90s orchestral score and punchy combat SFX.';

  return [
    {
      id: 'sec-pitch',
      title: '1. Pitch & Core Loop',
      origin: 'Streamer pick',
      linkedNodeId: sbPitch?.linkedNodeId || 'n-human-1',
      showCanvasLink: true,
      summary:
        sbPitch?.summary ||
        'A dark-night fantasy tower defense where firelit towers hold a winding mountain road against marching Snuffer swarms trying to extinguish the keep’s great brass lantern.',
      bullets: [
        {
          id: 'b-pitch-1',
          lead: 'Defend the beacon:',
          text: 'hold the winding mountain road across 10 stone pads while Snuffer waves advance in the dark.',
        },
        {
          id: 'b-pitch-2',
          lead: 'Firelight is vision:',
          text: 'lit towers carve warm amber pockets out of cold moonlit shadow so incoming threats stay clear at a glance.',
        },
      ],
    },
    {
      id: 'sec-art',
      title: '2. Locked Art Style',
      origin: 'Streamer pick',
      linkedNodeId: sbArt?.linkedNodeId || 'n-emberfall',
      showCanvasLink: true,
      summary:
        sbArt?.summary ||
        'Hand-painted backgrounds with cel-inked defenders and monsters, cold blue-grey stone in moonlight, warm amber pools around up to 28 live fires, and a soft 90s film pass.',
      figure: {
        src: '/assets/last-lantern/concept/01-keyframe-emberfall.png',
        alt: 'Emberfall master lighting keyframe showing moonlit stone bridge and warm lantern firelight',
        title: 'Figure 1 — Master Emberfall Keyframe',
        subtitle: 'Locked Art Style · Lighting & palette reference',
        caption:
          'Figure 1 — Master Emberfall keyframe. Passed as the lighting and palette reference to every level, tower, and enemy.',
        maxHeightClass: 'max-h-[340px]',
      },
    },
    {
      id: 'sec-cast',
      title: '3. Cast & Scale Chart',
      origin: 'AI pick',
      linkedNodeId: sbCast?.linkedNodeId || 'n-roster',
      showCanvasLink: true,
      summary:
        sbCast?.summary ||
        'Scale-locked cast from 1 ft to 7 ft so heroes, tower defenders, and Snuffer waves hold distinct silhouettes during heavy combat.',
      table: {
        headers: ['Unit', 'Role', 'Height', 'Stage', 'Status'],
        alignments: ['left', 'left', 'right', 'left', 'right'],
        rows: [
          {
            id: 'cast-1',
            cells: ['Lamplighter', 'Playable hero', '5.8 ft', 'Act 1–2', 'Locked'],
            statusColumnIndex: 4,
          },
          {
            id: 'cast-2',
            cells: ['Kindle Archer', 'Ranged tower crew', '5.8 ft', 'Act 1–2', 'Locked'],
            statusColumnIndex: 4,
          },
          {
            id: 'cast-3',
            cells: ['Snuffer', 'Swarm grunt', '2.5 ft', 'Level 1', 'Locked'],
            statusColumnIndex: 4,
          },
          {
            id: 'cast-4',
            cells: ['Strawjack', 'Harvest shamble foe', '4.8 ft (1.45 m)', 'Level 2', 'In progress'],
            statusColumnIndex: 4,
          },
          {
            id: 'cast-5',
            cells: ['The Grand Snuffer', 'Act 1 boss', '6.8 ft', 'Level 1 finale', 'Locked'],
            statusColumnIndex: 4,
          },
        ],
      },
      figure: {
        src: '/assets/last-lantern/concept/05-cast-lineup.png',
        alt: 'Full Last Lantern cast height and silhouette chart from 1 ft to 7 ft',
        title: 'Figure 2 — Cast & Scale Chart',
        subtitle: 'Scale-locked hero and Snuffer lineup (1 ft to 7 ft reference grid)',
        caption: 'Figure 2 — Scale-locked hero and Snuffer lineup (1 ft to 7 ft reference grid).',
      },
    },
    {
      id: 'sec-towers',
      title: '4. Towers & Upgrades',
      origin: 'Streamer pick',
      linkedNodeId: sbTowers?.linkedNodeId || 'n-human-2',
      showCanvasLink: true,
      summary:
        sbTowers?.summary ||
        'Place Archer Roost, Bombard, Storm Spire, and Guard Post across 3 upgrade tiers on 10 stone pads, then unlock 7 biome-unique Tier III towers like Beehive, Sun Mirror, Harpoon Gun, and Brass Orrery.',
      table: {
        headers: ['Core tower', 'Combat role', 'Progression', 'Key details'],
        alignments: ['left', 'left', 'left', 'right'],
        rows: [
          {
            id: 'tower-1',
            cells: ['Archer Roost', 'Fast single-target arrows', '3 tiers', '2 archers + brazier'],
          },
          {
            id: 'tower-2',
            cells: ['Bombard', 'Heavy bronze cannon splash', '3 tiers', 'Cannon barrel + fuse'],
          },
          {
            id: 'tower-3',
            cells: ['Storm Spire', 'Chain-lightning anti-swarm', '3 tiers', 'Coil arc + brazier'],
          },
          {
            id: 'tower-4',
            cells: ['Guard Post', 'Wickguard road blockers', '3 tiers', 'Rally flag + 3 guards'],
          },
        ],
      },
      figure: {
        src: '/assets/last-lantern/concept/06-tower-sheet.png',
        alt: 'Core tower progression sheet at 30 degree isometric camera angle',
        title: 'Figure 3 — Core Tower Progression Sheet',
        subtitle: '4 core towers across Tiers I–III sharing the 30° elliptical pad footprint',
        caption: 'Figure 3 — 4 core towers across Tiers I–III sharing the 30° elliptical pad footprint.',
      },
    },
    {
      id: 'sec-level1',
      title: '5. Level 1 & Audio',
      origin: 'AI pick',
      linkedNodeId: sbLevel1?.linkedNodeId || 'n-sketch',
      showCanvasLink: true,
      summary: cleanedLevel1Summary,
      figure: {
        src: '/assets/last-lantern/map-painted.webp',
        alt: 'Painted Level 1 Emberfall Pass map with 10 tower build pads',
        title: 'Figure 4 — Level 1 Emberfall Painted World',
        subtitle: '10 tower build pads matched directly to the 20s blockout sketch',
        caption:
          'Figure 4 — Level 1 Emberfall painted world with 10 build pads matched directly to the blockout sketch.',
      },
      audio: {
        title: 'Emberfall Main Theme',
        subtitle: '90s loopable orchestral theme · bassoon goblins + noble horns',
        src: sbLevel1?.audioPreview || '/assets/last-lantern/audio/music-emberfall.mp3',
      },
    },
  ];
}

function buildSpaceHoopsSections(dataset: StudioSimulationDataset): BibleSection[] {
  const project = dataset.projects.find((p) => p.id === 'space-hoops');
  return [
    {
      id: 'sec-sh-pitch',
      title: '1. Pitch & Core Loop',
      origin: 'Streamer pick',
      linkedNodeId: 'sh-human-1',
      showCanvasLink: true,
      summary:
        project?.tagline ||
        'One-on-one street basketball to 11 against Rook the robot inside a space-station cargo bay — nail the green release to set the ball on fire.',
    },
    {
      id: 'sec-sh-look',
      title: '2. Arena & Visual Look',
      origin: 'Streamer pick',
      linkedNodeId: 'sh-arena',
      showCanvasLink: true,
      summary:
        'Gritty orbital cargo bay half-court with weathered deck paint, warning stripes, exterior hull window, and crisp court lighting so the lines stay easy to read in fast play.',
      figure: {
        src: '/assets/space-hoops/court.jpg',
        alt: 'Space Hoops Cargo Bay half-court arena with regulation 3.05 m rim',
        title: 'Figure 1 — Cargo Bay Court',
        subtitle: 'Regulation 3.05 m rim and preserved 3-point spacing',
        caption: 'Figure 1 — Cargo Bay Court with regulation 3.05 m rim and preserved 3-point spacing.',
        maxHeightClass: 'max-h-[340px]',
      },
    },
    {
      id: 'sec-sh-roster',
      title: '3. Playable Roster',
      origin: 'AI pick',
      linkedNodeId: 'sh-roster',
      showCanvasLink: true,
      summary:
        'Guard #7 faces rival blocker Mech #21 (Rook). Both characters are built from 4-angle reference sheets so crossovers, step-backs, and rim blocks animate smoothly.',
      figure: {
        src: '/assets/space-hoops/mech-views.webp',
        alt: 'Mech #21 four-angle character sheet',
        title: 'Figure 2 — Mech #21 (Rook) Character Sheet',
        subtitle: '4-angle reference sheet · 2.15 m rival blocker',
        caption: 'Figure 2 — Mech #21 (Rook) 4-angle character sheet (2.15 m rival height).',
        contain: true,
      },
    },
    {
      id: 'sec-sh-mechanics',
      title: '4. Shot Timing & Controls',
      origin: 'Streamer pick',
      linkedNodeId: 'sh-human-2',
      showCanvasLink: false,
      summary:
        'Left and right dribble hands bind to Z and C, step-back triggers on X, and Spacebar drives jump shots and dunk arcs. Hitting the green release window ignites the ball’s seams and boosts make probability.',
    },
    {
      id: 'sec-sh-specs',
      title: '5. Asset & Scale Specs',
      origin: 'AI pick',
      linkedNodeId: 'sh-court-sketch',
      showCanvasLink: false,
      summary:
        'Core playable models, court proportions, and approval status synced across the 3D inspector and asset gallery.',
      table: {
        headers: ['Asset', 'Role', 'Scale', 'Notes', 'Status'],
        alignments: ['left', 'left', 'right', 'left', 'right'],
        rows: [
          {
            id: 'sh-spec-1',
            cells: ['Guard #7 (Hero)', 'Playable baller', '1.86 m', 'Ready for play', 'Approved'],
            statusColumnIndex: 4,
          },
          {
            id: 'sh-spec-2',
            cells: ['Mech #21 (Rook)', '1v1 rival blocker', '2.15 m', 'Detailed 3D model', 'Needs look'],
            statusColumnIndex: 4,
          },
          {
            id: 'sh-spec-3',
            cells: ['Cargo Bay Court', 'Space-station arena', '3.05 m rim', 'Weathered floor', 'Approved'],
            statusColumnIndex: 4,
          },
          {
            id: 'sh-spec-4',
            cells: ['Plasma Basketball', 'Regulation ball', '0.24 m', 'Glow seams', 'Approved'],
            statusColumnIndex: 4,
          },
        ],
      },
    },
  ];
}

function buildLastLanternVault(dataset: StudioSimulationDataset): BibleDoc[] {
  const all = buildLastLanternSections(dataset);
  const byId = new Map(all.map((s) => [s.id, s]));
  const pitch = byId.get('sec-pitch')!;
  const art = byId.get('sec-art')!;
  const cast = byId.get('sec-cast')!;
  const towers = byId.get('sec-towers')!;
  const level1 = byId.get('sec-level1')!;

  return [
    {
      id: 'll-overview',
      slug: 'overview',
      title: 'Overview & Core Loop',
      fileName: 'overview.md',
      properties: {
        status: 'Locked',
        owner: 'Creator',
        version: 'v1.4',
        lastUpdated: 'Today',
      },
      sections: [
        {
          ...pitch,
          summary: `${pitch.summary} Visual tone is defined in [[World & Art Style]], defenders and waves in [[Cast & Enemies]], build options in [[Towers & Upgrades]], and the opening map in [[Level 1 & Audio]].`,
          callouts: [
            {
              id: 'co-ll-pitch-1',
              kind: 'locked-rule',
              title: 'Locked Rule — Firelight Readability',
              text: 'Every lit tower must carve a warm amber pool out of moonlit shadow so incoming waves stay clear without brightening the whole night map.',
            },
          ],
        },
      ],
    },
    {
      id: 'll-world-art',
      slug: 'world-art',
      title: 'World & Art Style',
      fileName: 'world-art.md',
      properties: {
        status: 'Locked',
        owner: 'Art Lead',
        version: 'v1.2',
        lastUpdated: 'Today',
      },
      sections: [
        {
          ...art,
          summary: `${art.summary} Guides the look of [[Level 1 & Audio]] and silhouettes across [[Cast & Enemies]].`,
        },
      ],
    },
    {
      id: 'll-cast',
      slug: 'cast-enemies',
      title: 'Cast & Enemies',
      fileName: 'cast-enemies.md',
      properties: {
        status: 'Review',
        owner: 'Character Team',
        version: 'v1.1',
        lastUpdated: 'Yesterday',
      },
      sections: [
        {
          ...cast,
          summary: `${cast.summary} Balanced against [[Towers & Upgrades]] inside [[Level 1 & Audio]].`,
        },
      ],
    },
    {
      id: 'll-towers',
      slug: 'towers-upgrades',
      title: 'Towers & Upgrades',
      fileName: 'towers-upgrades.md',
      properties: {
        status: 'Review',
        owner: 'Systems',
        version: 'v1.0',
        lastUpdated: 'Today',
      },
      sections: [
        {
          ...towers,
          summary: `${towers.summary} Placed along the road pads from [[Level 1 & Audio]] to stop [[Cast & Enemies]].`,
          callouts: [
            {
              id: 'co-ll-towers-1',
              kind: 'open-question',
              title: 'Open Question — Tier III Upgrade Cost',
              text: 'Should biome-unique Tier III towers unlock after Wave 4 or cost a shared ember relic?',
            },
          ],
        },
      ],
    },
    {
      id: 'll-level1',
      slug: 'level1-audio',
      title: 'Level 1 & Audio',
      fileName: 'level1-audio.md',
      properties: {
        status: 'Draft',
        owner: 'Level Design',
        version: 'v0.9',
        lastUpdated: 'Today',
      },
      sections: [
        {
          ...level1,
          summary: `${level1.summary} Uses the lighting rules from [[World & Art Style]] for [[Cast & Enemies]] and [[Towers & Upgrades]].`,
          callouts: [
            {
              id: 'co-ll-l1-1',
              kind: 'risk',
              title: 'Risk — Bridge Chokepoint Crowding',
              text: 'If Snuffer swarms bunch up on the stone bridge, Storm Spire chain lightning may clear the entire wave too fast.',
            },
          ],
        },
      ],
    },
  ];
}

function buildSpaceHoopsVault(dataset: StudioSimulationDataset): BibleDoc[] {
  const all = buildSpaceHoopsSections(dataset);
  const byId = new Map(all.map((s) => [s.id, s]));
  const pitch = byId.get('sec-sh-pitch')!;
  const look = byId.get('sec-sh-look')!;
  const roster = byId.get('sec-sh-roster')!;
  const mechanics = byId.get('sec-sh-mechanics')!;
  const specs = byId.get('sec-sh-specs')!;

  return [
    {
      id: 'sh-overview',
      slug: 'overview',
      title: 'Overview & Core Loop',
      fileName: 'overview.md',
      properties: {
        status: 'Locked',
        owner: 'Creator',
        version: 'v1.3',
        lastUpdated: 'Today',
      },
      sections: [
        {
          ...pitch,
          summary: `${pitch.summary} Set in [[Cargo Bay Arena]] featuring [[Playable Roster]] with timing rules in [[Shot Timing & Controls]].`,
          callouts: [
            {
              id: 'co-sh-pitch-1',
              kind: 'locked-rule',
              title: 'Locked Rule — Green Release Ignition',
              text: 'Hitting the green shot window always ignites the ball seams and guarantees a clean swish animation.',
            },
          ],
        },
      ],
    },
    {
      id: 'sh-arena',
      slug: 'arena-look',
      title: 'Cargo Bay Arena',
      fileName: 'arena-look.md',
      properties: {
        status: 'Locked',
        owner: 'Art Lead',
        version: 'v1.1',
        lastUpdated: 'Today',
      },
      sections: [
        {
          ...look,
          summary: `${look.summary} Proportions match [[Asset & Scale Specs]] for [[Playable Roster]].`,
        },
      ],
    },
    {
      id: 'sh-roster',
      slug: 'roster',
      title: 'Playable Roster',
      fileName: 'roster.md',
      properties: {
        status: 'Review',
        owner: 'Character Team',
        version: 'v1.0',
        lastUpdated: 'Yesterday',
      },
      sections: [
        {
          ...roster,
          summary: `${roster.summary} Played inside [[Cargo Bay Arena]] using dimensions from [[Asset & Scale Specs]].`,
        },
      ],
    },
    {
      id: 'sh-mechanics',
      slug: 'mechanics',
      title: 'Shot Timing & Controls',
      fileName: 'mechanics.md',
      properties: {
        status: 'Review',
        owner: 'Gameplay',
        version: 'v1.2',
        lastUpdated: 'Today',
      },
      sections: [
        {
          ...mechanics,
          summary: `${mechanics.summary} Core match flow lives in [[Overview & Core Loop]] for [[Playable Roster]].`,
          callouts: [
            {
              id: 'co-sh-mech-1',
              kind: 'open-question',
              title: 'Open Question — Step-Back Stamina Cost',
              text: 'Should chaining two step-backs narrow the green release bar to prevent spam?',
            },
          ],
        },
      ],
    },
    {
      id: 'sh-specs',
      slug: 'specs',
      title: 'Asset & Scale Specs',
      fileName: 'specs.md',
      properties: {
        status: 'Locked',
        owner: 'Tech Art',
        version: 'v1.0',
        lastUpdated: 'Today',
      },
      sections: [
        {
          ...specs,
          summary: `${specs.summary} Covers [[Cargo Bay Arena]] and [[Playable Roster]].`,
        },
      ],
    },
  ];
}

function escapeWikiRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderWikiLinkedContent(
  safeHtml: string,
  docs: { id: string; slug: string; title: string }[],
  onOpenDoc: (docId: string, opts?: { split?: boolean }) => void,
  darkMode: boolean,
  onLinkHoverStart?: (docId: string, rect: DOMRect) => void,
  onLinkHoverEnd?: () => void,
  onCreateGhostDoc?: (title: string) => void
): React.ReactNode {
  const parts = safeHtml.split(/(\[\[[^\]]+\]\])/g);
  if (parts.length === 1) {
    return <span dangerouslySetInnerHTML={{ __html: safeHtml }} />;
  }
  return parts.map((part, idx) => {
    const match = part.match(/^\[\[([^|\]]+)(?:\|([^\]]+))?\]\]$/);
    if (!match) {
      return <span key={idx} dangerouslySetInnerHTML={{ __html: part }} />;
    }
    const rawTarget = match[1].trim().replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    const label = (match[2] || rawTarget).trim().replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    const targetDoc = docs.find(
      (d) =>
        d.title.toLowerCase() === rawTarget.toLowerCase() ||
        d.slug.toLowerCase() === rawTarget.toLowerCase()
    );
    if (!targetDoc) {
      // Obsidian-style Ghost Link: click to auto-create the referenced Game Bible page!
      return (
        <button
          key={idx}
          type="button"
          onMouseUp={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onCreateGhostDoc?.(rawTarget);
          }}
          title={`Ghost link — "${rawTarget}" does not exist yet. Click to create this page.`}
          className={`inline-flex items-center gap-1 mx-0.5 px-1.5 py-0 rounded-md text-[0.92em] font-medium align-baseline border border-dashed transition-colors cursor-pointer ${
            darkMode
              ? 'bg-slate-800/60 border-slate-600 text-slate-300 hover:border-indigo-400 hover:text-indigo-200'
              : 'bg-slate-50 border-slate-300 text-slate-600 hover:border-indigo-400 hover:text-indigo-700'
          }`}
        >
          <Plus className="w-2.5 h-2.5 shrink-0 opacity-75" />
          <span>{label}</span>
        </button>
      );
    }
    return (
      <button
        key={idx}
        type="button"
        onMouseUp={(e) => e.stopPropagation()}
        onMouseEnter={(e) => onLinkHoverStart?.(targetDoc.id, e.currentTarget.getBoundingClientRect())}
        onMouseLeave={() => onLinkHoverEnd?.()}
        onClick={(e) => {
          e.stopPropagation();
          onLinkHoverEnd?.();
          onOpenDoc(targetDoc.id, { split: e.ctrlKey || e.metaKey });
        }}
        title={`Open ${targetDoc.title} (${targetDoc.slug}.md) · Ctrl+Click for Split View`}
        className={`inline-flex items-center gap-1 mx-0.5 px-1.5 py-0 rounded-md text-[0.92em] font-medium align-baseline border transition-colors cursor-pointer ${
          darkMode
            ? 'bg-indigo-500/18 border-indigo-400/35 text-indigo-200 hover:bg-indigo-500/30 hover:text-white'
            : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100 hover:text-indigo-900'
        }`}
      >
        <Link2 className="w-2.5 h-2.5 shrink-0 opacity-80" />
        <span>{label}</span>
      </button>
    );
  });
}

interface EditableRichTextProps {
  html: string;
  isEditing: boolean;
  resetKey: string;
  as?: 'p' | 'h2' | 'span';
  className?: string;
  editClassName?: string;
  placeholder?: string;
  docs?: { id: string; slug: string; title: string }[];
  onOpenDoc?: (docId: string, opts?: { split?: boolean }) => void;
  onLinkHoverStart?: (docId: string, rect: DOMRect) => void;
  onLinkHoverEnd?: () => void;
  darkMode?: boolean;
  onFocusBlock?: () => void;
  onSlashCheck?: (query: string | null, el: HTMLElement) => void;
  onCommit: (nextHtml: string) => void;
}

const EditableRichText: React.FC<EditableRichTextProps> = ({
  html,
  isEditing,
  resetKey,
  as = 'p',
  className = '',
  editClassName = '',
  placeholder,
  docs,
  onOpenDoc,
  onLinkHoverStart,
  onLinkHoverEnd,
  darkMode = false,
  onFocusBlock,
  onSlashCheck,
  onCommit,
}) => {
  const elRef = useRef<HTMLElement | null>(null);
  const focusedRef = useRef(false);
  const safeHtml = useMemo(() => sanitizeInlineHtml(html), [html]);

  useEffect(() => {
    if (!isEditing) return;
    if (elRef.current && !focusedRef.current) {
      if (elRef.current.innerHTML !== safeHtml) {
        elRef.current.innerHTML = safeHtml;
      }
    }
  }, [isEditing, resetKey, safeHtml]);

  if (!isEditing) {
    const Tag = as;
    if (docs && onOpenDoc && safeHtml.includes('[[')) {
      return (
        <Tag className={className}>
          {renderWikiLinkedContent(
            safeHtml,
            docs,
            onOpenDoc,
            darkMode,
            onLinkHoverStart,
            onLinkHoverEnd
          )}
        </Tag>
      );
    }
    return (
      <Tag
        className={className}
        dangerouslySetInnerHTML={{ __html: safeHtml }}
      />
    );
  }

  const detectSlashCommand = (el: HTMLElement) => {
    if (!onSlashCheck) return;
    const text = el.textContent || '';
    const match = text.match(/(?:^|\s)\/([a-zA-Z]*)$/);
    if (match) {
      onSlashCheck(match[1], el);
    } else {
      onSlashCheck(null, el);
    }
  };

  const Tag = as;
  return (
    <Tag
      ref={(node: HTMLElement | null) => {
        elRef.current = node;
      }}
      contentEditable
      suppressContentEditableWarning
      data-placeholder={placeholder}
      onFocus={() => {
        focusedRef.current = true;
        onFocusBlock?.();
      }}
      onInput={(e: React.FormEvent<HTMLElement>) => {
        onCommit(e.currentTarget.innerHTML);
        detectSlashCommand(e.currentTarget);
      }}
      onBlur={(e: React.FocusEvent<HTMLElement>) => {
        focusedRef.current = false;
        onCommit(sanitizeInlineHtml(e.currentTarget.innerHTML));
      }}
      className={`${className} ${editClassName} outline-none rounded-md transition-shadow`}
    />
  );
};

export const GameBibleTab: React.FC<GameBibleTabProps> = ({
  dataset,
  activeGame,
  currentTab,
  darkMode,
  masterMuted,
  onJumpToCanvasNode,
  onAddToReviewQueue,
  dockedMode = false,
  onExpandFullPage,
  onCloseDocked,
  highlightSectionId,
  syncedStoryNodes = [],
  onSyncBibleToStory,
  onJumpToStoryNode,
  onOpenProjectRules,
  activeRulesCount = 0,
}) => {
  const hideCanvasLink = currentTab === 'canvas';

  // Obsidian-style Multi-Document Vault per game (docs/game-bible/*.md + [[WikiLinks]] + Backlinks)
  const [vaultByGame, setVaultByGame] = useState<Record<GameId, BibleDoc[]>>(() => ({
    'last-lantern': buildLastLanternVault(dataset),
    'space-hoops': buildSpaceHoopsVault(dataset),
  }));
  const [activeDocIdByGame, setActiveDocIdByGame] = useState<Record<GameId, string>>({
    'last-lantern': 'll-overview',
    'space-hoops': 'sh-overview',
  });
  const [docHistory, setDocHistory] = useState<string[]>([]);
  const [creatingDoc, setCreatingDoc] = useState<boolean>(false);
  const [newDocTitle, setNewDocTitle] = useState<string>('');
  const [renamingDocId, setRenamingDocId] = useState<string | null>(null);
  const [renamingDocDraft, setRenamingDocDraft] = useState<string>('');
  const [linkPickerOpen, setLinkPickerOpen] = useState<boolean>(false);
  const [dockedIndexOpen, setDockedIndexOpen] = useState<boolean>(false);

  // Split View & Per-Pane Document Tabs (up to 4 panes, drag docs/tabs to center or any edge!)
  const [splitDocId, setSplitDocId] = useState<string | null>(null);
  const [splitAxis, setSplitAxis] = useState<'right' | 'down'>('right');
  const [splitPaneMode, setSplitPaneMode] = useState<'preview' | 'markdown'>('preview');
  const [primaryTabsByGame, setPrimaryTabsByGame] = useState<Record<GameId, string[]>>({
    'last-lantern': ['ll-overview'],
    'space-hoops': ['sh-overview'],
  });
  const [extraSplits, setExtraSplits] = useState<
    { id: string; docId: string; tabs: string[]; mode: 'preview' | 'markdown'; axis: 'right' | 'down' }[]
  >([]);
  const [dropHint, setDropHint] = useState<{ pane: string; zone: 'center' | 'left' | 'right' | 'top' | 'bottom' } | null>(null);
  const [draggingDocTab, setDraggingDocTab] = useState<{ docId: string; fromPane?: string } | null>(null);
  const { links: workspaceLinks, linkEndpoints, unlink: unlinkWorkspaceRef } = useWorkspaceLinks(activeGame);
  const [parentIdForNewDoc, setParentIdForNewDoc] = useState<string | null>(null);
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);
  const [markdownSyncOpen, setMarkdownSyncOpen] = useState<boolean>(false);
  const [markdownSyncing, setMarkdownSyncing] = useState<boolean>(false);
  const [markdownConnected, setMarkdownConnected] = useState<boolean>(false);
  const [markdownLastSync, setMarkdownLastSync] = useState<string | null>(null);
  const [markdownSyncSummary, setMarkdownSyncSummary] = useState<string | null>(null);
  const [markdownConflicts, setMarkdownConflicts] = useState<MarkdownConflict[]>([]);
  const [valueLinksOpen, setValueLinksOpen] = useState<boolean>(false);
  const [designValuesByGame, setDesignValuesByGame] = useState<Record<GameId, DesignValueRecord[]>>(() => ({
    'last-lantern': [
      { id: 'v-windup', key: 'lantern_windup_ms', label: 'Enemy Swing Wind-up', owner: 'Combat', type: 'ms', rawValue: '600 ms' },
      { id: 'v-window', key: 'parry_window_ms', label: 'Lantern Parry Window', owner: 'Combat', type: 'ms', rawValue: '200 ms' },
      {
        id: 'v-opens',
        key: 'parry_opens_ms',
        label: 'Parry Window Opens At',
        owner: 'Combat',
        type: 'ms',
        rawValue: '400 ms',
        formula: 'A - B',
        formulaInputs: { A: 'v-windup', B: 'v-window' },
      },
      { id: 'v-oil', key: 'oil_burn_per_sec', label: 'Lantern Oil Drain / s', owner: 'Survival', type: 'number', unit: '/s', rawValue: '1.4' },
      { id: 'v-keylight', key: 'lantern_key_hex', label: 'Lantern Key Light', owner: 'Art', type: 'colour', rawValue: '#FFC56B' },
    ],
    'space-hoops': [
      { id: 'sh-shot', key: 'shot_clock_ms', label: 'Shot Clock Window', owner: 'Rules', type: 'ms', rawValue: '14000 ms' },
      { id: 'sh-release', key: 'perfect_release_ms', label: 'Green Release Window', owner: 'Shooting', type: 'ms', rawValue: '140 ms' },
      {
        id: 'sh-early',
        key: 'release_start_ms',
        label: 'Sweet Spot Start',
        owner: 'Shooting',
        type: 'ms',
        rawValue: '460 ms',
        formula: 'A - B',
        formulaInputs: { A: 'sh-apex', B: 'sh-release' },
      },
      { id: 'sh-apex', key: 'jump_apex_ms', label: 'Jump Shot Apex', owner: 'Shooting', type: 'ms', rawValue: '600 ms' },
      { id: 'sh-rim', key: 'rim_accent_hex', label: 'Rim Highlight Accent', owner: 'Art', type: 'colour', rawValue: '#38BDF8' },
    ],
  }));

  // Global Full-Vault Search
  const [vaultSearchQuery, setVaultSearchQuery] = useState<string>('');

  // Collapsible Sections
  const [collapsedSectionIds, setCollapsedSectionIds] = useState<Record<string, boolean>>({});

  // 300ms Hover Preview card on [[WikiLinks]] & Backlinks
  const [linkPreview, setLinkPreview] = useState<LinkPreviewState | null>(null);
  const linkHoverTimerRef = useRef<number | null>(null);

  // /slash Quick Command Menu while editing
  const [slashMenu, setSlashMenu] = useState<SlashMenuState | null>(null);
  const [slashSelectedIdx, setSlashSelectedIdx] = useState<number>(0);

  // Bidirectional Story Sync inline drafts & feedback
  const [editingStoryNodeId, setEditingStoryNodeId] = useState<string | null>(null);
  const [storySyncDrafts, setStorySyncDrafts] = useState<
    Record<string, { title: string; summary: string; detailsText: string }>
  >({});
  const [pushedStoryNodeIds, setPushedStoryNodeIds] = useState<Record<string, boolean>>({});

  // Interactive Concept Map state (drag nodes, Space+Drag pan, Ctrl+Wheel zoom, search/filter)
  const [mapNodePositionsByGame, setMapNodePositionsByGame] = useState<
    Record<GameId, Record<string, { x: number; y: number }>>
  >({
    'last-lantern': {},
    'space-hoops': {},
  });
  const [mapPan, setMapPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [mapZoom, setMapZoom] = useState<number>(1);
  const [mapSearchQuery, setMapSearchQuery] = useState<string>('');
  const [spaceHeld, setSpaceHeld] = useState<boolean>(false);
  const mapViewportRef = useRef<HTMLDivElement | null>(null);
  const mapDragRef = useRef<
    | {
        mode: 'node';
        docId: string;
        startClientX: number;
        startClientY: number;
        origX: number;
        origY: number;
        moved: boolean;
      }
    | {
        mode: 'pan';
        startClientX: number;
        startClientY: number;
        origPanX: number;
        origPanY: number;
        moved: boolean;
      }
    | null
  >(null);
  const mapSuppressClickRef = useRef<boolean>(false);

  // Context Menu & Copy Toast
  const contextMenu = useContextMenu<BibleContextTarget>();
  const [copyToast, setCopyToast] = useState<string | null>(null);

  // Collapsible AI Direction Chat (minimized by default in docked mode for max reading room!)
  const [dockedChatOpen, setDockedChatOpen] = useState<boolean>(false);
  const [fullChatOpen, setFullChatOpen] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<'doc' | 'map' | 'index'>('doc');
  const [indexStatusFilter, setIndexStatusFilter] = useState<'all' | 'locked' | 'draft'>('all');
  const [indexSearch, setIndexSearch] = useState<string>('');
  const [showRevisionDiff, setShowRevisionDiff] = useState<boolean>(false);
  const baselineSummariesRef = useRef<Record<string, Record<string, string>>>({});
  const [hoveredMapDocId, setHoveredMapDocId] = useState<string | null>(null);

  const vaultDocs = vaultByGame[activeGame];
  const activeDocId = activeDocIdByGame[activeGame] || vaultDocs[0]?.id || '';
  const activeDoc = useMemo(
    () => vaultDocs.find((d) => d.id === activeDocId) ?? vaultDocs[0],
    [vaultDocs, activeDocId]
  );
  const sections = activeDoc.sections;
  const wikiDocRefs = useMemo(
    () => vaultDocs.map((d) => ({ id: d.id, slug: d.slug, title: d.title })),
    [vaultDocs]
  );

  // Automatic Obsidian Backlinks ("Referenced in")
  const backlinks = useMemo(() => {
    const titlePat = new RegExp(`\\[\\[${escapeWikiRegex(activeDoc.title)}(?:\\|[^\\]]+)?\\]\\]`, 'i');
    const slugPat = new RegExp(`\\[\\[${escapeWikiRegex(activeDoc.slug)}(?:\\|[^\\]]+)?\\]\\]`, 'i');
    return vaultDocs.filter((doc) => {
      if (doc.id === activeDoc.id) return false;
      const hay = doc.sections
        .map((s) => `${s.summary} ${(s.bullets || []).map((b) => `${b.lead || ''} ${b.text}`).join(' ')}`)
        .join(' ');
      return titlePat.test(hay) || slugPat.test(hay);
    });
  }, [vaultDocs, activeDoc]);

  // Visual Concept Map graph built dynamically from vault docs & [[WikiLinks]]
  const vaultGraph = useMemo(() => {
    const width = 760;
    const rest = vaultDocs.slice(1);
    const cols = Math.min(3, Math.max(1, rest.length));
    const rows = rest.length > 0 ? Math.ceil(rest.length / cols) : 0;
    const height = rows > 0 ? 286 + (rows - 1) * 204 + 108 : 220;

    const nodes = vaultDocs.map((doc, idx) => {
      let x = width / 2;
      let y = 92;
      if (idx > 0) {
        const rIdx = idx - 1;
        const row = Math.floor(rIdx / cols);
        const col = rIdx % cols;
        const inRow = Math.min(cols, rest.length - row * cols);
        const spacing = inRow >= 3 ? 236 : 260;
        x = width / 2 - ((inRow - 1) * spacing) / 2 + col * spacing;
        y = 286 + row * 204;
      }
      const figureThumb = doc.sections.find((s) => s.figure?.src)?.figure?.src;
      const mediaThumb = doc.sections
        .flatMap((s) => s.insertedMedia || [])
        .find((m) => m.kind === 'image' && m.previewUrl)?.previewUrl;
      const rawSummary = (doc.sections[0]?.summary || '')
        .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, a: string, b?: string) => b || a)
        .replace(/<[^>]+>/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        id: doc.id,
        title: doc.title,
        fileName: doc.fileName,
        sectionCount: doc.sections.length,
        thumbnail: figureThumb || mediaThumb,
        summaryPreview:
          rawSummary.length > 84 ? `${rawSummary.slice(0, 81).trimEnd()}…` : rawSummary,
        x,
        y,
      };
    });

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const edges: { fromId: string; toId: string }[] = [];
    const seenPairs = new Set<string>();
    const connectionCounts = new Map<string, number>();

    for (const srcDoc of vaultDocs) {
      const hay = srcDoc.sections
        .map((s) => `${s.summary} ${(s.bullets || []).map((b) => `${b.lead || ''} ${b.text}`).join(' ')}`)
        .join(' ');
      for (const targetDoc of vaultDocs) {
        if (targetDoc.id === srcDoc.id) continue;
        const titlePat = new RegExp(`\\[\\[${escapeWikiRegex(targetDoc.title)}(?:\\|[^\\]]+)?\\]\\]`, 'i');
        const slugPat = new RegExp(`\\[\\[${escapeWikiRegex(targetDoc.slug)}(?:\\|[^\\]]+)?\\]\\]`, 'i');
        if (titlePat.test(hay) || slugPat.test(hay)) {
          const key = [srcDoc.id, targetDoc.id].sort().join('::');
          if (!seenPairs.has(key)) {
            seenPairs.add(key);
            edges.push({ fromId: srcDoc.id, toId: targetDoc.id });
            connectionCounts.set(srcDoc.id, (connectionCounts.get(srcDoc.id) || 0) + 1);
            connectionCounts.set(targetDoc.id, (connectionCounts.get(targetDoc.id) || 0) + 1);
          }
        }
      }
    }

    return { width, height, nodes, nodeById, edges, connectionCounts };
  }, [vaultDocs]);

  // Layout pane widths (full-page 3-pane resizable layout persisted per game in localStorage)
  const [tocWidth, setTocWidth] = usePersistedPanelWidth(`studio:bible-toc:${activeGame}`, 224, 170, 420);
  const [tocCollapsed, setTocCollapsed] = useState<boolean>(false);
  const [aiPanelWidth, setAiPanelWidth] = usePersistedPanelWidth(`studio:bible-ai:${activeGame}`, 360, 300, 680);

  // Navigation & Scrollspy state
  const [activeSectionId, setActiveSectionId] = useState<string>(sections[0]?.id || 'sec-pitch');
  const [noteSectionId, setNoteSectionId] = useState<string>(sections[0]?.id || 'sec-pitch');
  const [hoveredTickId, setHoveredTickId] = useState<string | null>(null);

  // WYSIWYG Block Editor state
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [focusedSectionId, setFocusedSectionId] = useState<string | null>(null);
  const [editedSectionIdsByGame, setEditedSectionIdsByGame] = useState<Record<GameId, string[]>>({
    'last-lantern': [],
    'space-hoops': [],
  });
  const [bibleEditQueued, setBibleEditQueued] = useState<boolean>(false);

  // T3-Code Highlight-to-Cite state
  const [citeOverlay, setCiteOverlay] = useState<CiteOverlayState | null>(null);
  const [citeComment, setCiteComment] = useState<string>('');
  const [citeFiles, setCiteFiles] = useState<PendingAttachment[]>([]);
  const [citeDragOver, setCiteDragOver] = useState<boolean>(false);

  // Dedicated AI Direction Panel state (Citation Chips + InlineMediaPrompt)
  const [citations, setCitations] = useState<CitationChip[]>([]);
  const [editingCitationId, setEditingCitationId] = useState<string | null>(null);
  const [editingCitationDraft, setEditingCitationDraft] = useState<string>('');
  const [promptSegments, setPromptSegments] = useState<InlinePromptSegment[]>([]);
  const [promptResetKey, setPromptResetKey] = useState<number>(0);
  const [noteSubmitted, setNoteSubmitted] = useState<boolean>(false);
  const [sessionQueueLog, setSessionQueueLog] = useState<SessionQueuedNote[]>([]);

  // Refs
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const docArticleRef = useRef<HTMLElement | null>(null);
  const citeOverlayRef = useRef<HTMLDivElement | null>(null);
  const citeTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const programmaticScrollUntilRef = useRef<number>(0);
  const editorMediaInputRef = useRef<HTMLInputElement | null>(null);
  const citeFileInputRef = useRef<HTMLInputElement | null>(null);
  const panelFileInputRef = useRef<HTMLInputElement | null>(null);
  const timeoutIdsRef = useRef<number[]>([]);
  const objectUrlsRef = useRef<string[]>([]);

  const createTrackedObjectUrl = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    objectUrlsRef.current.push(url);
    return url;
  }, []);

  const scheduleTrackedTimeout = useCallback((fn: () => void, delay: number) => {
    const id = window.setTimeout(() => {
      timeoutIdsRef.current = timeoutIdsRef.current.filter((t) => t !== id);
      fn();
    }, delay);
    timeoutIdsRef.current.push(id);
    return id;
  }, []);

  // Clear pending timers & revoke preview object URLs on unmount
  useEffect(() => {
    return () => {
      for (const id of timeoutIdsRef.current) {
        window.clearTimeout(id);
      }
      timeoutIdsRef.current = [];
      for (const url of objectUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      objectUrlsRef.current = [];
    };
  }, []);

  const editedSectionIds = editedSectionIdsByGame[activeGame] || [];
  const hasBibleEdits = editedSectionIds.length > 0;
  const activeProject = dataset.projects.find((p) => p.id === activeGame);

  const vaultByGameRef = useRef(vaultByGame);
  vaultByGameRef.current = vaultByGame;
  const activeDocIdByGameRef = useRef(activeDocIdByGame);
  activeDocIdByGameRef.current = activeDocIdByGame;

  const handleOpenDoc = useCallback(
    (nextDocId: string, pushHistory = true) => {
      setPrimaryTabsByGame((prev) => {
        const cur = prev[activeGame] ?? [activeDocId];
        if (cur.includes(nextDocId)) return prev;
        return { ...prev, [activeGame]: [...cur, nextDocId] };
      });
      if (nextDocId === activeDocId) return;
      if (pushHistory) {
        setDocHistory((prev) => [...prev.slice(-9), activeDocId]);
      }
      setActiveDocIdByGame((prev) => ({ ...prev, [activeGame]: nextDocId }));
      const nextDoc = vaultByGameRef.current[activeGame].find((d) => d.id === nextDocId);
      const firstSecId = nextDoc?.sections[0]?.id || '';
      setActiveSectionId(firstSecId);
      setNoteSectionId(firstSecId);
      setCiteOverlay(null);
      setLinkPickerOpen(false);
      setDockedIndexOpen(false);
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    },
    [activeGame, activeDocId]
  );

  // F2 keyboard shortcut to rename the active managed Game Bible page
  useEffect(() => {
    if (dockedMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'F2' || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!activeDoc) return;
      e.preventDefault();
      setTocCollapsed(false);
      setRenamingDocId(activeDoc.id);
      setRenamingDocDraft(activeDoc.title);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dockedMode, activeDoc]);

  const handleGoBackDoc = useCallback(() => {
    setDocHistory((prev) => {
      if (prev.length === 0) return prev;
      const targetId = prev[prev.length - 1];
      setActiveDocIdByGame((cur) => ({ ...cur, [activeGame]: targetId }));
      const targetDoc = vaultByGameRef.current[activeGame].find((d) => d.id === targetId);
      const firstSecId = targetDoc?.sections[0]?.id || '';
      setActiveSectionId(firstSecId);
      setNoteSectionId(firstSecId);
      if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0;
      return prev.slice(0, -1);
    });
  }, [activeGame]);

  const handleCreateNewDoc = useCallback(() => {
    const rawTitle = newDocTitle.trim();
    if (!rawTitle) return;
    const slug = rawTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `doc-${Date.now()}`;
    const newId = `${activeGame}-${slug}-${Date.now().toString(36).slice(-3)}`;
    const secId = `sec-${Date.now()}`;
    const newDoc: BibleDoc = {
      id: newId,
      slug,
      title: rawTitle,
      fileName: `${slug}.md`,
      parentId: parentIdForNewDoc,
      tags: ['Core'],
      properties: {
        status: 'Draft',
        owner: 'Creator',
        version: 'v0.1',
        lastUpdated: 'Just now',
      },
      sections: [
        {
          id: secId,
          title: `1. ${rawTitle}`,
          origin: 'Streamer pick',
          linkedNodeId: sections[0]?.linkedNodeId || 'n-human-1',
          showCanvasLink: false,
          summary: `Notes and locked specs for ${rawTitle}. Use [[Overview & Core Loop]] to link back to the main doc.`,
        },
      ],
    };
    setVaultByGame((prev) => ({
      ...prev,
      [activeGame]: [...prev[activeGame], newDoc],
    }));
    setDocHistory((prev) => [...prev.slice(-9), activeDocId]);
    setActiveDocIdByGame((prev) => ({ ...prev, [activeGame]: newId }));
    setActiveSectionId(secId);
    setNoteSectionId(secId);
    setNewDocTitle('');
    setParentIdForNewDoc(null);
    setCreatingDoc(false);
    setIsEditing(true);
    setFocusedSectionId(secId);
    setDockedIndexOpen(false);
  }, [newDocTitle, parentIdForNewDoc, activeGame, sections, activeDocId]);

  const serializeDocToMarkdown = useCallback((doc: BibleDoc) => {
    const visibleSections = doc.sections.filter((s) => !s.humanOnly);
    const mdLines: string[] = [
      `# ${doc.title}`,
      ...(doc.tags && doc.tags.length > 0 ? [`<!-- studio:tags ${JSON.stringify(doc.tags)} -->`] : []),
      `> Status: ${doc.properties.status} · Owner: ${doc.properties.owner} · Version: ${doc.properties.version}`,
      '',
    ];
    visibleSections.forEach((s) => {
      mdLines.push(`## ${s.title}`);
      mdLines.push(stripHtmlAndWiki(s.summary));
      if (s.bullets && s.bullets.length > 0) {
        mdLines.push('');
        s.bullets.forEach((b) =>
          mdLines.push(`- ${b.lead ? `**${b.lead}** ` : ''}${stripHtmlAndWiki(b.text)}`)
        );
      }
      mdLines.push('');
    });
    return mdLines.join('\n');
  }, []);

  const handleToggleDocHumanOnly = useCallback(
    (docId: string) => {
      setVaultByGame((prev) => ({
        ...prev,
        [activeGame]: prev[activeGame].map((d) =>
          d.id === docId ? { ...d, humanOnly: !d.humanOnly } : d
        ),
      }));
    },
    [activeGame]
  );

  const handleSyncMarkdownFiles = useCallback(async () => {
    setMarkdownSyncing(true);
    try {
      const visibleDocs = vaultDocs
        .filter((d) => !d.humanOnly)
        .map((d) => ({
          id: d.id,
          slug: d.slug,
          title: d.title,
          fileName: d.fileName,
          markdown: serializeDocToMarkdown(d),
        }));
      const res = await fetch('/api/studio/markdown/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ docs: visibleDocs }),
      });
      if (!res.ok) throw new Error('offline');
      const data = await res.json();
      setMarkdownConnected(true);
      setMarkdownLastSync(data.lastSyncAt || new Date().toISOString());
      setMarkdownConflicts(Array.isArray(data.conflicts) ? data.conflicts : []);
      const pubCount = Array.isArray(data.published) ? data.published.length : 0;
      const impCount = Array.isArray(data.imported) ? data.imported.length : 0;
      setMarkdownSyncSummary(`${pubCount} published · ${impCount} imported`);
    } catch {
      setMarkdownConnected(false);
      setMarkdownSyncSummary('Local sync available when running npm run dev / Studio.cmd');
    } finally {
      setMarkdownSyncing(false);
    }
  }, [vaultDocs, serializeDocToMarkdown]);

  const handleResolveMarkdownConflict = useCallback(
    async (conflict: MarkdownConflict, choice: 'keep-studio' | 'use-markdown') => {
      try {
        const res = await fetch('/api/studio/markdown/resolve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: conflict.fileName,
            choice,
            studioMarkdown: conflict.studioMarkdown,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        setMarkdownConflicts((prev) => prev.filter((c) => c.fileName !== conflict.fileName));
        setMarkdownLastSync(data.lastSyncAt || new Date().toISOString());
        if (choice === 'use-markdown' && typeof data.markdown === 'string') {
          setVaultByGame((prev) => ({
            ...prev,
            [activeGame]: prev[activeGame].map((doc) => {
              if (doc.id !== conflict.id) return doc;
              const firstSec = doc.sections[0];
              if (!firstSec) return doc;
              return {
                ...doc,
                sections: [{ ...firstSec, summary: data.markdown }, ...doc.sections.slice(1)],
              };
            }),
          }));
        }
      } catch {
        // Ignore offline errors
      }
    },
    [activeGame]
  );

  const activeGameValues = designValuesByGame[activeGame] ?? designValuesByGame['last-lantern'];
  const handleChangeGameValues = useCallback(
    (next: DesignValueRecord[]) => {
      setDesignValuesByGame((prev) => ({ ...prev, [activeGame]: next }));
      void fetch('/api/studio/values', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectId: activeGame, records: next }),
      }).catch(() => {});
    },
    [activeGame]
  );

  const allVaultTags = useMemo(() => {
    const set = new Set<string>(['Core']);
    vaultDocs.forEach((d) => (d.tags ?? []).forEach((t) => set.add(t)));
    return Array.from(set);
  }, [vaultDocs]);

  // Reset scroll & active section ONLY when switching games (never on document edits!)
  useEffect(() => {
    const gameDocs = vaultByGameRef.current[activeGame];
    const targetDocId = activeDocIdByGameRef.current[activeGame] || gameDocs[0]?.id || '';
    const targetDoc = gameDocs.find((d) => d.id === targetDocId) ?? gameDocs[0];
    const firstId = targetDoc?.sections[0]?.id || '';
    setActiveSectionId(firstId);
    setNoteSectionId(firstId);
    setDocHistory([]);
    setCiteOverlay(null);
    setCitations([]);
    setEditingCitationId(null);
    setPromptSegments([]);
    setPromptResetKey((k) => k + 1);
    setLinkPickerOpen(false);
    setViewMode('doc');
    setHoveredMapDocId(null);
    setSplitDocId(null);
    setVaultSearchQuery('');
    setLinkPreview(null);
    setSlashMenu(null);
    setMapPan({ x: 0, y: 0 });
    setMapZoom(1);
    setMapSearchQuery('');
    setEditingStoryNodeId(null);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [activeGame]);

  // Deep-link highlight from Ctrl+K quick-jump: switch to the owning doc & scroll to the section
  useEffect(() => {
    if (!highlightSectionId) return;
    const targetId = highlightSectionId.startsWith('sb-')
      ? 'sec-' + highlightSectionId.slice(3)
      : highlightSectionId;
    const docs = vaultByGameRef.current[activeGame] || [];
    const owningDoc = docs.find((doc) => doc.sections.some((sec) => sec.id === targetId));
    if (!owningDoc) return;

    const currentDocId = activeDocIdByGameRef.current[activeGame];
    if (owningDoc.id !== currentDocId) {
      setDocHistory((prev) => (currentDocId ? [...prev.slice(-9), currentDocId] : prev));
      setActiveDocIdByGame((prev) => ({ ...prev, [activeGame]: owningDoc.id }));
    }
    setFocusedSectionId(targetId);
    setActiveSectionId(targetId);
    setNoteSectionId(targetId);
    setViewMode('doc');

    const timerId = scheduleTrackedTimeout(() => {
      programmaticScrollUntilRef.current = Date.now() + 650;
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 80);
    return () => {
      window.clearTimeout(timerId);
      timeoutIdsRef.current = timeoutIdsRef.current.filter((t) => t !== timerId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightSectionId, activeGame]);

  // Keep AI panel target section dropdown synced with scrollspy unless user has active citations targeting something specific
  useEffect(() => {
    setNoteSectionId(activeSectionId);
  }, [activeSectionId]);

  // Focus textarea when Cite popover opens
  useEffect(() => {
    if (citeOverlay?.mode === 'popover') {
      const id = window.requestAnimationFrame(() => {
        citeTextareaRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [citeOverlay?.mode]);

  // Dismiss Cite overlay on Escape or outside mousedown
  useEffect(() => {
    if (!citeOverlay) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setCiteOverlay(null);
        setCiteComment('');
        setCiteFiles([]);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (citeOverlayRef.current && target && citeOverlayRef.current.contains(target)) {
        return;
      }
      if (citeOverlay.mode === 'pill') {
        setCiteOverlay(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [citeOverlay]);

  // Close floating Cite pill when scrolling the document
  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root || !citeOverlay || citeOverlay.mode !== 'pill') return;
    const onScroll = () => setCiteOverlay(null);
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => root.removeEventListener('scroll', onScroll);
  }, [citeOverlay]);

  // IntersectionObserver scrollspy on scrolling <main> container
  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root || sections.length === 0) return;

    const sectionEls = sections
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (sectionEls.length === 0) return;

    const visibleRatios = new Map<string, number>();

    const pickActiveSection = () => {
      if (Date.now() < programmaticScrollUntilRef.current) return;
      if (root.scrollTop + root.clientHeight >= root.scrollHeight - 24) {
        setActiveSectionId(sections[sections.length - 1].id);
        return;
      }
      if (root.scrollTop <= 12) {
        setActiveSectionId(sections[0].id);
        return;
      }

      const rootRect = root.getBoundingClientRect();
      const probeY = rootRect.top + Math.min(180, rootRect.height * 0.28);
      let bestId: string | null = null;

      for (const el of sectionEls) {
        const rect = el.getBoundingClientRect();
        if (rect.top <= probeY && rect.bottom > rootRect.top + 32) {
          bestId = el.id;
        }
      }

      if (!bestId) {
        let bestRatio = 0;
        for (const item of sections) {
          const r = visibleRatios.get(item.id) ?? 0;
          if (r > bestRatio) {
            bestRatio = r;
            bestId = item.id;
          }
        }
      }

      if (bestId) {
        setActiveSectionId(bestId);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visibleRatios.set(
            entry.target.id,
            entry.isIntersecting ? entry.intersectionRatio : 0
          );
        }
        pickActiveSection();
      },
      {
        root,
        rootMargin: '-8% 0px -55% 0px',
        threshold: [0, 0.1, 0.25, 0.5, 0.75, 1],
      }
    );

    for (const el of sectionEls) {
      observer.observe(el);
    }

    const handleScroll = () => pickActiveSection();
    root.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      observer.disconnect();
      root.removeEventListener('scroll', handleScroll);
    };
  }, [activeGame, sections, dockedMode]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = masterMuted;
    }
  }, [masterMuted]);

  // Build Vertical Jump-Bar ticks (1 primary tick per section + subtle sub-block ticks for tables/figures/audio)
  const jumpRailTicks = useMemo<JumpRailTick[]>(() => {
    const ticks: JumpRailTick[] = [];
    for (const sec of sections) {
      ticks.push({
        id: `tick-${sec.id}`,
        targetElId: sec.id,
        sectionId: sec.id,
        label: sec.title,
        isSubBlock: false,
      });
      if (sec.table) {
        ticks.push({
          id: `tick-${sec.id}-table`,
          targetElId: `${sec.id}-table`,
          sectionId: sec.id,
          label: `${sec.title} · Spec Table`,
          isSubBlock: true,
        });
      }
      if (sec.figure) {
        ticks.push({
          id: `tick-${sec.id}-figure`,
          targetElId: `${sec.id}-figure`,
          sectionId: sec.id,
          label: sec.figure.title,
          isSubBlock: true,
        });
      }
      if (sec.audio) {
        ticks.push({
          id: `tick-${sec.id}-audio`,
          targetElId: `${sec.id}-audio`,
          sectionId: sec.id,
          label: `Audio · ${sec.audio.title}`,
          isSubBlock: true,
        });
      }
    }
    return ticks;
  }, [sections]);

  const handleJumpSection = useCallback((sectionId: string, targetElId?: string) => {
    programmaticScrollUntilRef.current = Date.now() + 650;
    setActiveSectionId(sectionId);
    setNoteSectionId(sectionId);
    const el = document.getElementById(targetElId || sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // Mark a section as edited & synced to docs/game-bible/*.md
  const markSectionEdited = useCallback(
    (sectionId: string) => {
      setBibleEditQueued(false);
      setEditedSectionIdsByGame((prev) => {
        const current = prev[activeGame] || [];
        if (current.includes(sectionId)) return prev;
        return {
          ...prev,
          [activeGame]: [...current, sectionId],
        };
      });
    },
    [activeGame]
  );

  const updateSection = useCallback(
    (sectionId: string, updater: (sec: BibleSection) => BibleSection) => {
      setVaultByGame((prev) => ({
        ...prev,
        [activeGame]: prev[activeGame].map((doc) =>
          doc.id === activeDocId
            ? {
                ...doc,
                properties: {
                  ...doc.properties,
                  lastUpdated: 'Just now',
                },
                sections: doc.sections.map((sec) => (sec.id === sectionId ? updater(sec) : sec)),
              }
            : doc
        ),
      }));
      markSectionEdited(sectionId);
    },
    [activeGame, activeDocId, markSectionEdited]
  );

  // WYSIWYG toolbar actions (safe Selection/Range formatting helpers)
  const targetEditSectionId = focusedSectionId || activeSectionId || sections[0]?.id;

  const handleToolbarCommand = (cmd: 'bold' | 'italic' | 'heading') => {
    const tag = cmd === 'bold' ? 'strong' : cmd === 'italic' ? 'em' : 'h3';
    const applied = applyInlineFormatToSelection(tag, docArticleRef.current);
    if (!applied && cmd === 'heading' && targetEditSectionId) {
      updateSection(targetEditSectionId, (sec) => ({
        ...sec,
        summary: `${sec.summary}<h3>Sub-heading</h3>`,
      }));
      return;
    }
    if (applied && targetEditSectionId) {
      markSectionEdited(targetEditSectionId);
    }
  };

  // Global paste (Ctrl+V) in edit mode attaches pasted images cleanly into the active section
  useGlobalPaste(
    (files) => {
      const imageFiles = files.filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0 || !targetEditSectionId) return;
      const added: BibleInsertedMedia[] = imageFiles.map((file, idx) => ({
        id: `media-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        name: file.name || `pasted-image-${idx + 1}.png`,
        size: formatFileSize(file.size),
        previewUrl: createTrackedObjectUrl(file),
        kind: 'image',
      }));
      updateSection(targetEditSectionId, (sec) => ({
        ...sec,
        insertedMedia: [...(sec.insertedMedia || []), ...added],
      }));
    },
    { enabled: isEditing, allowWhenEditable: true }
  );

  // 300ms Hover Preview handlers for [[WikiLinks]] & Backlinks
  const handleLinkHoverStart = useCallback((docId: string, rect: DOMRect) => {
    if (linkHoverTimerRef.current !== null) {
      window.clearTimeout(linkHoverTimerRef.current);
      linkHoverTimerRef.current = null;
    }
    linkHoverTimerRef.current = window.setTimeout(() => {
      const cardW = 304;
      const cardH = 180;
      const x = Math.max(12, Math.min(window.innerWidth - cardW - 12, rect.left));
      const y =
        rect.bottom + cardH + 16 <= window.innerHeight
          ? rect.bottom + 8
          : Math.max(12, rect.top - cardH - 8);
      setLinkPreview({ docId, x, y });
    }, 300);
  }, []);

  const handleLinkHoverEnd = useCallback(() => {
    if (linkHoverTimerRef.current !== null) {
      window.clearTimeout(linkHoverTimerRef.current);
      linkHoverTimerRef.current = null;
    }
    setLinkPreview(null);
  }, []);

  useEffect(() => {
    return () => {
      if (linkHoverTimerRef.current !== null) {
        window.clearTimeout(linkHoverTimerRef.current);
      }
    };
  }, []);

  // Open doc normally or in Split View on Ctrl+Click / Cmd+Click (full-page mode)
  const handleOpenDocOrSplit = useCallback(
    (docId: string, opts?: { split?: boolean }) => {
      if (opts?.split && !dockedMode) {
        setSplitDocId(docId);
        setViewMode('doc');
        return;
      }
      handleOpenDoc(docId);
    },
    [dockedMode, handleOpenDoc]
  );

  // Spacebar tracking for Space+Drag pan in Concept Map view
  useEffect(() => {
    if (viewMode !== 'map') {
      setSpaceHeld(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setSpaceHeld(true);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceHeld(false);
    };
    const onBlur = () => setSpaceHeld(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [viewMode]);

  // Global Full-Vault Search across titles, summaries, bullets, tables, and synced story nodes
  const vaultSearchResults = useMemo<VaultSearchResult[]>(() => {
    const rawQ = vaultSearchQuery.trim().toLowerCase();
    if (!rawQ) return [];
    const results: VaultSearchResult[] = [];
    const makeSnippet = (text: string) => {
      const clean = stripHtmlAndWiki(text);
      const idx = clean.toLowerCase().indexOf(rawQ);
      if (idx === -1) return clean.slice(0, 96);
      const start = Math.max(0, idx - 28);
      const end = Math.min(clean.length, idx + rawQ.length + 52);
      return `${start > 0 ? '…' : ''}${clean.slice(start, end)}${end < clean.length ? '…' : ''}`;
    };

    for (const doc of vaultDocs) {
      if (doc.title.toLowerCase().includes(rawQ) || doc.fileName.toLowerCase().includes(rawQ)) {
        const firstSec = doc.sections[0];
        results.push({
          id: `sr-doc-${doc.id}`,
          docId: doc.id,
          docTitle: doc.title,
          sectionId: firstSec?.id || '',
          sectionTitle: firstSec?.title || doc.title,
          matchSource: 'Document',
          snippet: makeSnippet(firstSec?.summary || doc.fileName),
        });
      }
      for (const sec of doc.sections) {
        if (sec.title.toLowerCase().includes(rawQ)) {
          results.push({
            id: `sr-sec-${sec.id}`,
            docId: doc.id,
            docTitle: doc.title,
            sectionId: sec.id,
            sectionTitle: sec.title,
            matchSource: 'Section',
            snippet: makeSnippet(sec.summary),
          });
        } else if (stripHtmlAndWiki(sec.summary).toLowerCase().includes(rawQ)) {
          results.push({
            id: `sr-sum-${sec.id}`,
            docId: doc.id,
            docTitle: doc.title,
            sectionId: sec.id,
            sectionTitle: sec.title,
            matchSource: 'Summary',
            snippet: makeSnippet(sec.summary),
          });
        }
        for (const co of sec.callouts || []) {
          const combined = `${co.title} ${co.text}`;
          if (combined.toLowerCase().includes(rawQ)) {
            results.push({
              id: `sr-co-${co.id}`,
              docId: doc.id,
              docTitle: doc.title,
              sectionId: sec.id,
              sectionTitle: sec.title,
              matchSource: 'Callout',
              snippet: makeSnippet(combined),
            });
          }
        }
        for (const b of sec.bullets || []) {
          const combined = `${b.lead || ''} ${b.text}`;
          if (stripHtmlAndWiki(combined).toLowerCase().includes(rawQ)) {
            results.push({
              id: `sr-b-${b.id}`,
              docId: doc.id,
              docTitle: doc.title,
              sectionId: sec.id,
              sectionTitle: sec.title,
              matchSource: 'Bullet',
              snippet: makeSnippet(combined),
            });
          }
        }
        if (sec.table) {
          const tableText = [
            sec.table.headers.join(' '),
            ...sec.table.rows.map((r) => r.cells.join(' · ')),
          ].join(' | ');
          if (tableText.toLowerCase().includes(rawQ)) {
            const matchedRow = sec.table.rows.find((r) =>
              r.cells.some((c) => c.toLowerCase().includes(rawQ))
            );
            results.push({
              id: `sr-tbl-${sec.id}`,
              docId: doc.id,
              docTitle: doc.title,
              sectionId: sec.id,
              sectionTitle: sec.title,
              matchSource: 'Table',
              snippet: makeSnippet(matchedRow ? matchedRow.cells.join(' · ') : tableText),
            });
          }
        }
      }
    }

    const defaultOverviewSecId = activeGame === 'last-lantern' ? 'sec-pitch' : 'sec-sh-pitch';
    for (const node of syncedStoryNodes) {
      const combined = `${node.title} ${node.summary} ${node.details.join(' ')}`;
      if (combined.toLowerCase().includes(rawQ)) {
        const targetSecId = node.bibleSectionId || defaultOverviewSecId;
        const owningDoc =
          vaultDocs.find((d) => d.sections.some((s) => s.id === targetSecId)) ?? vaultDocs[0];
        const owningSec =
          owningDoc?.sections.find((s) => s.id === targetSecId) ?? owningDoc?.sections[0];
        if (owningDoc && owningSec) {
          results.push({
            id: `sr-story-${node.nodeId}`,
            docId: owningDoc.id,
            docTitle: owningDoc.title,
            sectionId: owningSec.id,
            sectionTitle: owningSec.title,
            matchSource: 'Synced Story',
            snippet: makeSnippet(combined),
          });
        }
      }
    }

    return results.slice(0, 20);
  }, [vaultSearchQuery, vaultDocs, syncedStoryNodes, activeGame]);

  const handleSelectSearchResult = useCallback(
    (result: VaultSearchResult) => {
      if (result.docId !== activeDocId) {
        handleOpenDoc(result.docId);
      }
      setViewMode('doc');
      setDockedIndexOpen(false);
      if (result.sectionId) {
        setCollapsedSectionIds((prev) => ({ ...prev, [result.sectionId]: false }));
        scheduleTrackedTimeout(() => handleJumpSection(result.sectionId), 80);
      }
    },
    [activeDocId, handleOpenDoc, handleJumpSection, scheduleTrackedTimeout]
  );

  // Editable Properties updater
  const handleUpdateDocProperties = useCallback(
    (patch: Partial<BibleDocProperties>, targetDocId = activeDocId) => {
      setVaultByGame((prev) => ({
        ...prev,
        [activeGame]: prev[activeGame].map((doc) =>
          doc.id === targetDocId
            ? {
                ...doc,
                properties: {
                  ...doc.properties,
                  ...patch,
                  lastUpdated: patch.lastUpdated ?? 'Just now',
                },
              }
            : doc
        ),
      }));
      if (sections[0]?.id) {
        markSectionEdited(sections[0].id);
      }
    },
    [activeGame, activeDocId, sections, markSectionEdited]
  );

  // Callout block creator
  const handleAddCalloutToSection = useCallback(
    (sectionId: string, kind: CalloutKind = 'locked-rule') => {
      const defaults: Record<CalloutKind, { title: string; text: string }> = {
        'locked-rule': {
          title: 'Locked Rule',
          text: 'Write the non-negotiable design or visual rule here...',
        },
        'open-question': {
          title: 'Open Question',
          text: 'What needs playtesting or a final call before lock?',
        },
        risk: {
          title: 'Risk',
          text: 'Note any gameplay, balance, or visual readability risk to watch.',
        },
      };
      const newCallout: BibleCallout = {
        id: `co-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        kind,
        title: defaults[kind].title,
        text: defaults[kind].text,
      };
      updateSection(sectionId, (sec) => ({
        ...sec,
        callouts: [...(sec.callouts || []), newCallout],
      }));
    },
    [updateSection]
  );

  // Context Menu CRUD actions (Rename, Duplicate, Split View, Copy Link, Queue Note, Delete)
  const showCopyFeedback = useCallback(
    (msg: string) => {
      setCopyToast(msg);
      scheduleTrackedTimeout(() => setCopyToast(null), 2000);
    },
    [scheduleTrackedTimeout]
  );

  const handleCopyWikiLink = useCallback(
    (label: string) => {
      const linkText = `[[${label}]]`;
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(linkText).catch(() => {
          // ignore clipboard permission errors
        });
      }
      showCopyFeedback(`Copied ${linkText}`);
    },
    [showCopyFeedback]
  );

  const handleDuplicateDoc = useCallback(
    (docId: string) => {
      const src = vaultDocs.find((d) => d.id === docId);
      if (!src) return;
      const suffix = Date.now().toString(36).slice(-4);
      const copyTitle = `${src.title} (Copy)`;
      const copySlug = `${src.slug}-copy-${suffix}`;
      const newDoc: BibleDoc = {
        ...src,
        id: `${activeGame}-${copySlug}`,
        slug: copySlug,
        title: copyTitle,
        fileName: `${copySlug}.md`,
        properties: {
          ...src.properties,
          status: 'Draft',
          lastUpdated: 'Just now',
        },
        sections: src.sections.map((s, idx) => ({
          ...s,
          id: `${s.id}-copy-${suffix}-${idx}`,
          bullets: s.bullets?.map((b, bIdx) => ({ ...b, id: `${b.id}-c-${suffix}-${bIdx}` })),
          callouts: s.callouts?.map((c, cIdx) => ({ ...c, id: `${c.id}-c-${suffix}-${cIdx}` })),
        })),
      };
      setVaultByGame((prev) => ({
        ...prev,
        [activeGame]: [...prev[activeGame], newDoc],
      }));
      handleOpenDoc(newDoc.id);
    },
    [vaultDocs, activeGame, handleOpenDoc]
  );

  const handleDeleteDoc = useCallback(
    (docId: string) => {
      if (vaultDocs.length <= 1) return;
      const remaining = vaultDocs.filter((d) => d.id !== docId);
      setVaultByGame((prev) => ({
        ...prev,
        [activeGame]: remaining,
      }));
      if (activeDocId === docId && remaining[0]) {
        setActiveDocIdByGame((prev) => ({ ...prev, [activeGame]: remaining[0].id }));
        const firstSec = remaining[0].sections[0]?.id || '';
        setActiveSectionId(firstSec);
        setNoteSectionId(firstSec);
      }
      if (splitDocId === docId) {
        setSplitDocId(null);
      }
    },
    [vaultDocs, activeGame, activeDocId, splitDocId]
  );

  const handleCreateGhostDoc = useCallback(
    (title: string) => {
      const cleanTitle = title.trim();
      if (!cleanTitle) return;
      const slug =
        cleanTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || `doc-${Date.now().toString(36)}`;
      const newDoc: BibleDoc = {
        id: `ghost-${slug}-${Date.now().toString(36)}`,
        slug,
        title: cleanTitle,
        fileName: `${slug}.md`,
        parentId: activeDoc.id,
        tags: ['Core'],
        properties: {
          status: 'Draft',
          owner: 'Creator',
          version: 'v0.1',
          lastUpdated: 'Just now',
        },
        sections: [
          {
            id: `sec-${Date.now().toString(36)}`,
            title: 'Overview',
            summary: `Created from ghost link inside [[${activeDoc.title}]]. Describe the player goal, rules, or visual look here.`,
            origin: 'Streamer pick',
            linkedNodeId: 'n-human-1',
            bullets: [],
          },
        ],
      };
      setVaultByGame((prev) => ({
        ...prev,
        [activeGame]: [...prev[activeGame], newDoc],
      }));
      handleOpenDoc(newDoc.id);
    },
    [activeGame, activeDoc.id, activeDoc.title, handleOpenDoc]
  );

  const handleCommitRenameDoc = useCallback(
    (docId: string) => {
      const nextTitle = renamingDocDraft.trim();
      setRenamingDocId(null);
      if (!nextTitle) return;
      const existingDoc = vaultByGameRef.current[activeGame].find((d) => d.id === docId);
      const nextSlug =
        nextTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || existingDoc?.slug || 'doc';
      const nextFileName = `${nextSlug}.md`;
      const oldFileName = existingDoc?.fileName;
      setVaultByGame((prev) => ({
        ...prev,
        [activeGame]: prev[activeGame].map((d) =>
          d.id === docId
            ? {
                ...d,
                title: nextTitle,
                slug: nextSlug,
                fileName: nextFileName,
                properties: { ...d.properties, lastUpdated: 'Just now' },
              }
            : d
        ),
      }));
      if (oldFileName && oldFileName !== nextFileName) {
        void fetch('/api/studio/markdown/rename', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ oldFileName, newFileName: nextFileName }),
        }).catch(() => {
          // Demo / offline mode: state already updated cleanly
        });
      }
    },
    [renamingDocDraft, activeGame]
  );

  const handleDuplicateSection = useCallback(
    (docId: string, sectionId: string) => {
      const suffix = Date.now().toString(36).slice(-4);
      setVaultByGame((prev) => ({
        ...prev,
        [activeGame]: prev[activeGame].map((doc) => {
          if (doc.id !== docId) return doc;
          const idx = doc.sections.findIndex((s) => s.id === sectionId);
          if (idx === -1) return doc;
          const src = doc.sections[idx];
          const clone: BibleSection = {
            ...src,
            id: `${src.id}-copy-${suffix}`,
            title: `${src.title} (Copy)`,
            bullets: src.bullets?.map((b, i) => ({ ...b, id: `${b.id}-c-${suffix}-${i}` })),
            callouts: src.callouts?.map((c, i) => ({ ...c, id: `${c.id}-c-${suffix}-${i}` })),
          };
          const nextSections = [...doc.sections];
          nextSections.splice(idx + 1, 0, clone);
          return { ...doc, sections: nextSections };
        }),
      }));
      markSectionEdited(sectionId);
    },
    [activeGame, markSectionEdited]
  );

  const handleDeleteSection = useCallback(
    (docId: string, sectionId: string) => {
      setVaultByGame((prev) => ({
        ...prev,
        [activeGame]: prev[activeGame].map((doc) => {
          if (doc.id !== docId || doc.sections.length <= 1) return doc;
          return {
            ...doc,
            sections: doc.sections.filter((s) => s.id !== sectionId),
          };
        }),
      }));
    },
    [activeGame]
  );

  const handleQueueContextNote = useCallback(
    (doc: BibleDoc, section?: BibleSection) => {
      const targetSec = section ?? doc.sections[0];
      onAddToReviewQueue({
        targetId: targetSec?.linkedNodeId || 'n-human-1',
        targetName: section
          ? `Game Bible · ${doc.title} · ${section.title}`
          : `Game Bible · ${doc.title}`,
        tab: 'bible',
        note: `Review ${section ? `section "${section.title}" in ` : ''}${doc.title} (docs/game-bible/${doc.fileName}).`,
        attachments: [],
        action: 'note',
      });
      showCopyFeedback(`Queued note for ${section ? section.title : doc.title}`);
    },
    [onAddToReviewQueue, showCopyFeedback]
  );

  // Push edited synced story node back to Story & Rules
  const handlePushStorySync = useCallback(
    (entry: SyncedStoryNodeEntry) => {
      const draft = storySyncDrafts[entry.nodeId];
      const nextTitle = (draft?.title ?? entry.title).trim() || entry.title;
      const nextSummary = (draft?.summary ?? entry.summary).trim();
      const nextDetails =
        draft !== undefined
          ? draft.detailsText
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean)
          : entry.details;

      onSyncBibleToStory?.({
        nodeId: entry.nodeId,
        title: nextTitle,
        summary: nextSummary,
        details: nextDetails,
        updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
      setEditingStoryNodeId(null);
      setPushedStoryNodeIds((prev) => ({ ...prev, [entry.nodeId]: true }));
      scheduleTrackedTimeout(() => {
        setPushedStoryNodeIds((prev) => ({ ...prev, [entry.nodeId]: false }));
      }, 2400);
    },
    [storySyncDrafts, onSyncBibleToStory, scheduleTrackedTimeout]
  );

  // /slash Quick Command definitions
  const slashCommands = useMemo(
    () => [
      { id: 'heading', label: '/heading', desc: 'Insert sub-heading block' },
      { id: 'bullet', label: '/bullet', desc: 'Add bullet point to section' },
      { id: 'callout', label: '/callout', desc: 'Insert Locked Rule / Question / Risk callout' },
      { id: 'table', label: '/table', desc: 'Add tuning or spec table row' },
      { id: 'image', label: '/image', desc: 'Attach image or reference media' },
      { id: 'wikilink', label: '/wikilink', desc: 'Link to another Game Bible doc' },
    ],
    []
  );

  const filteredSlashCommands = useMemo(() => {
    if (!slashMenu) return [];
    const q = slashMenu.query.toLowerCase();
    return slashCommands.filter(
      (cmd) => cmd.id.includes(q) || cmd.label.includes(q) || cmd.desc.toLowerCase().includes(q)
    );
  }, [slashMenu, slashCommands]);

  const handleSlashCheck = useCallback((sectionId: string, query: string | null, el: HTMLElement) => {
    if (query === null) {
      setSlashMenu((prev) => (prev && prev.activeEl === el ? null : prev));
      return;
    }
    const rect = el.getBoundingClientRect();
    const top = Math.min(window.innerHeight - 250, rect.bottom + 6);
    const left = Math.max(12, Math.min(window.innerWidth - 260, rect.left));
    setSlashSelectedIdx(0);
    setSlashMenu({ query, sectionId, top, left, activeEl: el });
  }, []);

  const handleAddBulletToSection = useCallback(
    (sectionId: string) => {
      const newId = `b-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      updateSection(sectionId, (sec) => ({
        ...sec,
        bullets: [
          ...(sec.bullets || []),
          {
            id: newId,
            lead: 'New design rule:',
            text: 'Describe gameplay feel, pacing, or visual rule here...',
          },
        ],
      }));
    },
    [updateSection]
  );

  const handleAddTableRowToSection = useCallback(
    (sectionId: string) => {
      const newRowId = `row-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      updateSection(sectionId, (sec) => {
        if (sec.table) {
          const colCount = sec.table.headers.length;
          const defaultCells = sec.table.headers.map((h, idx) => {
            if (idx === colCount - 1 && sec.table?.rows[0]?.statusColumnIndex === idx) {
              return 'In progress';
            }
            return idx === 0 ? 'New item' : `Set ${h.toLowerCase()}`;
          });
          return {
            ...sec,
            table: {
              ...sec.table,
              rows: [
                ...sec.table.rows,
                {
                  id: newRowId,
                  cells: defaultCells,
                  statusColumnIndex: sec.table.rows[0]?.statusColumnIndex,
                },
              ],
            },
          };
        }
        // Create a clean visual key/value tuning table on sections without a table yet
        return {
          ...sec,
          table: {
            headers: ['Parameter', 'Target Value', 'Notes'],
            alignments: ['left', 'left', 'right'],
            rows: [
              {
                id: newRowId,
                cells: ['Tuning key', 'Value', 'Locked for playtest'],
              },
            ],
          },
        };
      });
    },
    [updateSection]
  );

  const handleExecuteSlashCommand = useCallback(
    (cmdId: string) => {
      const activeSlash = slashMenu;
      const secId = activeSlash?.sectionId || targetEditSectionId;
      // Strip the trailing /query from the active editable element before executing
      if (activeSlash?.activeEl) {
        const el = activeSlash.activeEl;
        el.innerHTML = el.innerHTML.replace(/(?:^|\s|&nbsp;)\/[a-zA-Z]*$/, '');
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      setSlashMenu(null);
      if (!secId) return;

      if (cmdId === 'heading') {
        updateSection(secId, (sec) => ({
          ...sec,
          summary: `${sec.summary}<h3>New Sub-heading</h3>`,
        }));
      } else if (cmdId === 'bullet') {
        handleAddBulletToSection(secId);
      } else if (cmdId === 'callout') {
        handleAddCalloutToSection(secId, 'locked-rule');
      } else if (cmdId === 'table') {
        handleAddTableRowToSection(secId);
      } else if (cmdId === 'image') {
        setFocusedSectionId(secId);
        editorMediaInputRef.current?.click();
      } else if (cmdId === 'wikilink') {
        setFocusedSectionId(secId);
        setLinkPickerOpen(true);
      }
    },
    [
      slashMenu,
      targetEditSectionId,
      updateSection,
      handleAddBulletToSection,
      handleAddCalloutToSection,
      handleAddTableRowToSection,
    ]
  );

  // Keyboard navigation for /slash menu
  useEffect(() => {
    if (!slashMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashMenu(null);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashSelectedIdx((i) =>
          filteredSlashCommands.length > 0 ? (i + 1) % filteredSlashCommands.length : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashSelectedIdx((i) =>
          filteredSlashCommands.length > 0
            ? (i - 1 + filteredSlashCommands.length) % filteredSlashCommands.length
            : 0
        );
      } else if (e.key === 'Enter' && filteredSlashCommands.length > 0) {
        e.preventDefault();
        const chosen = filteredSlashCommands[slashSelectedIdx] ?? filteredSlashCommands[0];
        if (chosen) handleExecuteSlashCommand(chosen.id);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [slashMenu, filteredSlashCommands, slashSelectedIdx, handleExecuteSlashCommand]);

  const handleInsertMediaFiles = (files: FileList | null) => {
    if (!files || files.length === 0 || !targetEditSectionId) return;
    const added: BibleInsertedMedia[] = Array.from(files).map((file) => {
      const kind = classifyFileKind(file);
      return {
        id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: file.name,
        size: formatFileSize(file.size),
        previewUrl: kind === 'image' ? createTrackedObjectUrl(file) : undefined,
        kind,
      };
    });
    updateSection(targetEditSectionId, (sec) => ({
      ...sec,
      insertedMedia: [...(sec.insertedMedia || []), ...added],
    }));
  };

  const handleAddNewSection = () => {
    const nextIndex = sections.length + 1;
    const newId = `sec-custom-${Date.now()}`;
    const newSection: BibleSection = {
      id: newId,
      title: `${nextIndex}. New Design Section`,
      origin: 'Streamer pick',
      linkedNodeId: sections[0]?.linkedNodeId || 'n-human-1',
      showCanvasLink: false,
      summary: 'Capture mechanics, tuning goals, or art direction notes here — automatically synced for your AI.',
      bullets: [
        {
          id: `b-${Date.now()}`,
          lead: 'Key pillar:',
          text: 'Click anywhere to edit this block visually.',
        },
      ],
    };
    setVaultByGame((prev) => ({
      ...prev,
      [activeGame]: prev[activeGame].map((doc) =>
        doc.id === activeDocId ? { ...doc, sections: [...doc.sections, newSection] } : doc
      ),
    }));
    markSectionEdited(newId);
    setFocusedSectionId(newId);
    scheduleTrackedTimeout(() => handleJumpSection(newId), 60);
  };

  const handleQueueBibleEditsForAI = () => {
    if (!hasBibleEdits) return;
    // Collect edited sections across ALL vault docs so edits in Doc A are never attributed to Doc B
    const editedDocs = vaultDocs
      .map((doc) => ({
        doc,
        titles: doc.sections
          .filter((s) => editedSectionIds.includes(s.id))
          .map((s) => s.title),
      }))
      .filter((entry) => entry.titles.length > 0);
    const totalEditedSections = editedDocs.reduce((sum, entry) => sum + entry.titles.length, 0);
    const singleDoc = editedDocs.length === 1 ? editedDocs[0].doc : null;
    const firstEditedEntry =
      editedDocs.find((entry) => entry.doc.sections.some((s) => s.id === editedSectionIds[0])) ??
      editedDocs[0];
    const primarySection =
      firstEditedEntry?.doc.sections.find((s) => s.id === editedSectionIds[0]) ||
      firstEditedEntry?.doc.sections[0] ||
      sections[0];
    const docSummary =
      editedDocs
        .map((entry) => `docs/game-bible/${entry.doc.fileName} (${entry.titles.join(', ')})`)
        .join('; ') || `docs/game-bible/${activeDoc.fileName} (${activeDoc.title})`;
    const targetName = singleDoc
      ? `Game Bible · docs/game-bible/${singleDoc.fileName} (${totalEditedSections} section${
          totalEditedSections === 1 ? '' : 's'
        })`
      : `Game Bible · ${editedDocs.length} docs (${totalEditedSections} section${
          totalEditedSections === 1 ? '' : 's'
        })`;
    onAddToReviewQueue({
      targetId: primarySection?.linkedNodeId || 'n-human-1',
      targetName,
      tab: 'bible',
      note: `Synced Game Bible edits to ${docSummary}. Update linked docs, Canvas cards, and downstream tasks to match.`,
      attachments: [],
      action: 'note',
    });
    setBibleEditQueued(true);
    setSessionQueueLog((prev) => [
      {
        id: `log-${Date.now()}`,
        sectionLabel: singleDoc
          ? `docs/game-bible/${singleDoc.fileName}`
          : editedDocs.map((entry) => `docs/game-bible/${entry.doc.fileName}`).join(', '),
        summary: `Queued edits across ${
          editedDocs
            .map((entry) => `${entry.doc.title}: ${entry.titles.join(', ')}`)
            .join('; ') || activeDoc.title
        }`,
        citationCount: 0,
        attachmentCount: 0,
        timeLabel: 'Just now',
      },
      ...prev.slice(0, 4),
    ]);
  };

  // T3-Code Style Highlight-to-Cite mouseup handler
  const handleDocumentMouseUp = (e: React.MouseEvent) => {
    if (isEditing) return;
    if (citeOverlay?.mode === 'popover') return;
    if (citeOverlayRef.current && citeOverlayRef.current.contains(e.target as Node)) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      return;
    }
    const text = sel.toString().replace(/\s+/g, ' ').trim();
    if (text.length < 4) return;

    const articleEl = docArticleRef.current;
    if (!articleEl) return;
    const range = sel.getRangeAt(0);
    if (!articleEl.contains(range.commonAncestorContainer)) return;

    // Resolve enclosing section
    let node: Node | null = range.commonAncestorContainer;
    let foundSectionEl: HTMLElement | null = null;
    while (node && node !== articleEl) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as HTMLElement;
        if (el.tagName === 'SECTION' && el.id) {
          foundSectionEl = el;
          break;
        }
      }
      node = node.parentNode;
    }

    const matchedSection =
      sections.find((s) => s.id === foundSectionEl?.id) ||
      sections.find((s) => s.id === activeSectionId) ||
      sections[0];

    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pillTop = Math.max(12, rect.top - 40);
    const pillLeft = Math.max(64, Math.min(vw - 64, rect.left + rect.width / 2));

    const popWidth = 344;
    const popHeight = 276;
    const spaceBelow = vh - rect.bottom;
    const popTop =
      spaceBelow >= popHeight + 16
        ? rect.bottom + 10
        : Math.max(12, rect.top - popHeight - 10);
    const popLeft = Math.max(14, Math.min(vw - popWidth - 14, rect.left));

    setCiteComment('');
    setCiteFiles([]);
    setCiteOverlay({
      mode: 'pill',
      quote: text.length > 260 ? `${text.slice(0, 257)}…` : text,
      sectionId: matchedSection.id,
      sectionLabel: matchedSection.title,
      linkedNodeId: matchedSection.linkedNodeId,
      pillTop,
      pillLeft,
      popTop,
      popLeft,
    });
  };

  const handleOpenCitePopover = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setCiteOverlay((prev) => (prev ? { ...prev, mode: 'popover' } : null));
  };

  const handleAddCiteFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const next: PendingAttachment[] = Array.from(fileList).map((f) => {
      const kind = classifyFileKind(f);
      return {
        id: `cf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: f.name,
        size: formatFileSize(f.size),
        previewUrl: kind === 'image' ? createTrackedObjectUrl(f) : undefined,
        kind,
      };
    });
    setCiteFiles((prev) => [...prev, ...next]);
  };

  const handleSaveCitation = () => {
    if (!citeOverlay) return;
    const newChip: CitationChip = {
      id: `cite-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      quote: citeOverlay.quote,
      comment: citeComment.trim(),
      sectionId: citeOverlay.sectionId,
      sectionLabel: citeOverlay.sectionLabel,
      linkedNodeId: citeOverlay.linkedNodeId,
      attachments: citeFiles.map((f) => ({
        name: f.name,
        size: f.size,
        previewUrl: f.previewUrl,
      })),
    };

    setCitations((prev) => [...prev, newChip]);
    setNoteSectionId(citeOverlay.sectionId);
    setDockedChatOpen(true);
    setFullChatOpen(true);

    // Attach uploaded files directly into the AI Direction prompt as inline media tokens
    if (citeFiles.length > 0) {
      const addedMedia: InlinePromptSegment[] = citeFiles.map((f) => ({
        type: 'media',
        mediaName: f.name,
        mediaSize: f.size,
        mediaUrl: f.previewUrl,
      }));
      setPromptSegments((prev) => {
        const base = prev.length > 0 ? prev : [{ type: 'text' as const, text: '' }];
        return [...base, ...addedMedia, { type: 'text', text: ' ' }];
      });
    }

    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore selection clear errors
    }
    setCiteOverlay(null);
    setCiteComment('');
    setCiteFiles([]);
  };

  const handleDropPanelFiles = (files: FileList) => {
    const added: InlinePromptSegment[] = Array.from(files).map((f) => {
      const kind = classifyFileKind(f);
      return {
        type: 'media',
        mediaName: f.name,
        mediaSize: formatFileSize(f.size),
        mediaUrl: kind === 'image' ? createTrackedObjectUrl(f) : undefined,
      };
    });
    setPromptSegments((prev) => [...prev, ...added, { type: 'text', text: ' ' }]);
  };

  // Compute readiness of AI Direction composer
  const promptTextOnly = useMemo(() => {
    return promptSegments
      .filter((s) => s.type === 'text')
      .map((s) => s.text || '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }, [promptSegments]);

  const promptMediaSegments = useMemo(
    () => promptSegments.filter((s) => s.type === 'media'),
    [promptSegments]
  );

  const canSubmitDirection =
    citations.length > 0 || promptTextOnly.length > 0 || promptMediaSegments.length > 0;

  const handleQueueDirection = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canSubmitDirection) return;

    const currentSection =
      sections.find((s) => s.id === noteSectionId) ??
      sections.find((s) => s.id === activeSectionId) ??
      sections[0];

    const parts: string[] = [];
    if (citations.length > 0) {
      for (const c of citations) {
        const shortQ = c.quote.length > 140 ? `${c.quote.slice(0, 137)}…` : c.quote;
        parts.push(c.comment ? `“${shortQ}” — ${c.comment}` : `“${shortQ}”`);
      }
    }

    // Build inline prompt representation preserving order
    const inlinePromptStr = promptSegments
      .map((seg) =>
        seg.type === 'media'
          ? `[${seg.mediaName || 'ref'}]`
          : (seg.text || '').trim()
      )
      .filter(Boolean)
      .join(' ')
      .trim();

    if (inlinePromptStr) {
      parts.push(inlinePromptStr);
    }

    // Deduplicate attachments across citations and inline media segments
    const attachmentMap = new Map<string, { name: string; previewUrl?: string }>();
    for (const seg of promptMediaSegments) {
      if (seg.mediaName) {
        attachmentMap.set(seg.mediaName, {
          name: seg.mediaName,
          previewUrl: seg.mediaUrl,
        });
      }
    }
    for (const c of citations) {
      for (const att of c.attachments) {
        if (!attachmentMap.has(att.name)) {
          attachmentMap.set(att.name, {
            name: att.name,
            previewUrl: att.previewUrl,
          });
        }
      }
    }
    const attachments = Array.from(attachmentMap.values());
    const finalNote = parts.join(' | ');

    onAddToReviewQueue({
      targetId: currentSection.linkedNodeId,
      targetName: `Game Bible · ${activeDoc.title} · ${currentSection.title}`,
      tab: 'bible',
      note: `[docs/game-bible/${activeDoc.fileName}] ${finalNote}`,
      attachments,
      action: 'note',
    });

    setSessionQueueLog((prev) => [
      {
        id: `qlog-${Date.now()}`,
        sectionLabel: `${activeDoc.title} · ${currentSection.title}`,
        summary: finalNote,
        citationCount: citations.length,
        attachmentCount: attachments.length,
        timeLabel: 'Just now',
      },
      ...prev.slice(0, 4),
    ]);

    setCitations([]);
    setEditingCitationId(null);
    setPromptSegments([]);
    setPromptResetKey((k) => k + 1);
    setNoteSubmitted(true);
    scheduleTrackedTimeout(() => setNoteSubmitted(false), 2400);
  };

  // Semantic surface & ink classes (Linear / Notion craft + warm Charcoal Dark Mode)
  const sidebarBg = darkMode
    ? 'bg-[#1b1b1b] border-[#353535]'
    : 'bg-[#f8f9fb] border-[#e5e7eb]';
  const docBg = darkMode ? 'bg-[#161616]' : 'bg-[#ffffff]';
  const panelBg = darkMode
    ? 'bg-[#1b1b1b] border-[#353535]'
    : 'bg-[#f9fafb] border-[#e5e7eb]';
  const inkPrimary = darkMode ? 'text-[#efefed]' : 'text-[#111827]';
  const inkBody = darkMode ? 'text-[#d2d2cf]' : 'text-[#374151]';
  const inkSecondary = darkMode ? 'text-[#d2d2cf]' : 'text-[#4b5563]';
  const inkMuted = darkMode ? 'text-[#aaa9a6]' : 'text-[#6b7280]';
  const hairline = darkMode ? 'border-[#353535]' : 'border-[#e5e7eb]';
  const wellBg = darkMode
    ? 'bg-[#222222] border-[#353535]'
    : 'bg-[#f8f9fb] border-[#e5e7eb]';
  const imgFrameRing = darkMode ? 'border-white/10 bg-[#222222]' : 'border-black/10 bg-[#f8f9fb]';
  const editRingCls = darkMode
    ? 'bg-indigo-500/[0.08] ring-1 ring-indigo-400/35 focus:ring-2 focus:ring-indigo-400 px-2 py-1 -mx-2'
    : 'bg-indigo-50/55 ring-1 ring-indigo-300/80 focus:ring-2 focus:ring-indigo-500 px-2 py-1 -mx-2';

  const originBadge = (origin: 'Streamer pick' | 'AI pick') => {
    const cls =
      origin === 'Streamer pick'
        ? darkMode
          ? 'bg-[#282828] text-[#efefed] border-[#3b3b3b]'
          : 'bg-[#f3f4f6] text-[#1f2937] border-[#e5e7eb]'
        : darkMode
          ? 'bg-[#343040] text-[#c7d2fe] border-[#413b55]'
          : 'bg-[#f1f5f9] text-[#334155] border-[#e2e8f0]';
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[12px] font-medium leading-none ${cls}`}
      >
        {origin}
      </span>
    );
  };

  const canvasLinkButton = (nodeId: string, label = 'View on Canvas') => (
    <button
      type="button"
      onClick={() => onJumpToCanvasNode(nodeId)}
      className={`inline-flex items-center gap-1 text-[13px] font-medium rounded px-1.5 py-0.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111827] ${
        darkMode
          ? 'text-slate-300 hover:text-[#f3f4f6] hover:bg-white/5'
          : 'text-[#4b5563] hover:text-[#111827] hover:bg-[#f3f4f6]'
      }`}
    >
      <span>{label}</span>
      <ArrowUpRight className="w-3.5 h-3.5 opacity-80" />
    </button>
  );

  // Citation chips tray (shared between Full Page AI Direction Panel & Docked Drawer quick box)
  const renderCitationChips = (compact = false) => {
    if (citations.length === 0) return null;
    return (
      <div className="space-y-1.5">
        <div className={`flex items-center justify-between text-[11px] font-medium ${inkMuted}`}>
          <span className="inline-flex items-center gap-1">
            <Quote className="w-3 h-3 text-indigo-400" />
            <span>
              Cited passages ({citations.length})
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              setCitations([]);
              setEditingCitationId(null);
            }}
            className={`text-[11px] transition-colors cursor-pointer ${
              darkMode ? 'text-slate-300 hover:text-white' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Clear all
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {citations.map((chip) => {
            const isEditingThis = editingCitationId === chip.id;
            const shortQuote =
              chip.quote.length > (compact ? 28 : 34)
                ? `${chip.quote.slice(0, compact ? 26 : 32)}…`
                : chip.quote;

            return (
              <div key={chip.id} className={isEditingThis ? 'w-full' : 'max-w-full'}>
                <div
                  className={`inline-flex items-center gap-1.5 max-w-full px-2 py-1 rounded-md border text-[12px] transition-colors ${
                    darkMode
                      ? 'bg-[#172033] border-indigo-400/40 text-slate-100 hover:border-indigo-400'
                      : 'bg-indigo-50/85 border-indigo-200 text-indigo-950 hover:border-indigo-400'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isEditingThis) {
                        setEditingCitationId(null);
                      } else {
                        setEditingCitationId(chip.id);
                        setEditingCitationDraft(chip.comment);
                      }
                    }}
                    title={
                      chip.comment
                        ? `“${chip.quote}” — ${chip.comment} (click to edit)`
                        : `“${chip.quote}” (click to add or edit comment)`
                    }
                    className="inline-flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
                  >
                    <Quote className="w-3 h-3 shrink-0 text-indigo-400" />
                    <span className="truncate font-medium">“{shortQuote}”</span>
                    {chip.comment && (
                      <span
                        className={`hidden sm:inline truncate max-w-[110px] text-[11px] ${
                          darkMode ? 'text-indigo-200' : 'text-indigo-700'
                        }`}
                      >
                        · {chip.comment}
                      </span>
                    )}
                    <Pencil className="w-3 h-3 shrink-0 opacity-75" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCitations((prev) => prev.filter((c) => c.id !== chip.id));
                      if (editingCitationId === chip.id) setEditingCitationId(null);
                    }}
                    aria-label="Remove citation"
                    className={`p-0.5 rounded transition-colors cursor-pointer shrink-0 ${
                      darkMode
                        ? 'text-slate-300 hover:text-white hover:bg-white/10'
                        : 'text-indigo-500 hover:text-indigo-900 hover:bg-indigo-100'
                    }`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>

                {isEditingThis && (
                  <div
                    className={`mt-1.5 p-2.5 rounded-lg border space-y-2 ${
                      darkMode
                        ? 'bg-[#0c0f16] border-[#2c3a54]'
                        : 'bg-white border-slate-200 shadow-xs'
                    }`}
                  >
                    <p
                      className={`text-[11.5px] italic border-l-2 border-indigo-400 pl-2 line-clamp-2 ${inkSecondary}`}
                    >
                      “{chip.quote}”
                    </p>
                    <textarea
                      rows={2}
                      value={editingCitationDraft}
                      onChange={(e) => setEditingCitationDraft(e.target.value)}
                      placeholder="Edit your comment for this cited snippet..."
                      className={`w-full rounded-md border px-2 py-1.5 text-[12px] outline-none resize-none ${
                        darkMode
                          ? 'bg-[#141926] border-[#253046] text-slate-100 placeholder:text-slate-400 focus:border-indigo-400'
                          : 'bg-[#f8f9fb] border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500'
                      }`}
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingCitationId(null)}
                        className={`px-2 py-1 rounded text-[11.5px] font-medium cursor-pointer ${
                          darkMode
                            ? 'text-slate-300 hover:bg-white/10'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCitations((prev) =>
                            prev.map((c) =>
                              c.id === chip.id
                                ? { ...c, comment: editingCitationDraft.trim() }
                                : c
                            )
                          );
                          setEditingCitationId(null);
                        }}
                        className="px-2.5 py-1 rounded text-[11.5px] font-medium bg-indigo-600 text-white hover:bg-indigo-500 cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Sticky Notion-style visual formatting toolbar (shown only in Edit mode, zero raw Markdown!)
  const renderFormattingToolbar = () => {
    if (!isEditing) return null;
    const btnCls = `inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
      darkMode
        ? 'text-slate-200 hover:bg-white/10 hover:text-white'
        : 'text-slate-700 hover:bg-slate-200/75 hover:text-slate-950'
    }`;

    return (
      <div
        role="toolbar"
        aria-label="Visual document formatting toolbar"
        className={`sticky top-0 z-20 border-b py-2 flex flex-wrap items-center justify-between gap-2 backdrop-blur-md ${
          !dockedMode && tocCollapsed ? 'pl-28 pr-4' : 'px-4'
        } ${
          darkMode
            ? 'bg-[#111724]/95 border-[#253046]'
            : 'bg-[#f8f9fb]/95 border-[#e5e7eb]'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleToolbarCommand('heading')}
            title="Format selection as sub-heading"
            className={btnCls}
          >
            <Heading2 className="w-3.5 h-3.5" />
            <span>Heading</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleToolbarCommand('bold')}
            title="Bold selected text"
            className={btnCls}
          >
            <Bold className="w-3.5 h-3.5" />
            <span>Bold</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleToolbarCommand('italic')}
            title="Italicize selected text"
            className={btnCls}
          >
            <Italic className="w-3.5 h-3.5" />
            <span>Italic</span>
          </button>

          <span
            className={`mx-1 h-4 w-px ${darkMode ? 'bg-slate-700' : 'bg-slate-300'}`}
          />

          <button
            type="button"
            onClick={() => targetEditSectionId && handleAddBulletToSection(targetEditSectionId)}
            title="Add a bullet point to the active section"
            className={btnCls}
          >
            <List className="w-3.5 h-3.5" />
            <span>Bullet</span>
          </button>
          <button
            type="button"
            onClick={() => targetEditSectionId && handleAddCalloutToSection(targetEditSectionId, 'locked-rule')}
            title="Insert a Locked Rule, Open Question, or Risk callout block"
            className={btnCls}
          >
            <Lock className="w-3.5 h-3.5 text-emerald-500" />
            <span>Callout</span>
          </button>
          <button
            type="button"
            onClick={() => targetEditSectionId && handleAddTableRowToSection(targetEditSectionId)}
            title="Add a tuning or spec row to the active section"
            className={btnCls}
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>+ Add Table Row</span>
          </button>
          <button
            type="button"
            onClick={() => editorMediaInputRef.current?.click()}
            title="Insert image, video, GIF, or reference file (or press Ctrl+V to paste an image)"
            className={btnCls}
          >
            <ImagePlus className="w-3.5 h-3.5" />
            <span>Insert Media</span>
          </button>
          <button
            type="button"
            onClick={handleAddNewSection}
            title="Append a new editable section to this document"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
              darkMode
                ? 'bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30 border border-indigo-400/30'
                : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Section</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setLinkPickerOpen((v) => !v)}
              title="Insert a clickable [[WikiLink]] to another Game Bible document"
              className={btnCls}
            >
              <Link2 className="w-3.5 h-3.5 text-indigo-400" />
              <span>Link Doc</span>
            </button>
            {linkPickerOpen && (
              <div
                className={`absolute left-0 top-full mt-1 z-40 w-[210px] rounded-xl border shadow-xl p-1 flex flex-col gap-0.5 ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-100'
                    : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                {vaultDocs
                  .filter((d) => d.id !== activeDoc.id)
                  .map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => {
                        if (targetEditSectionId) {
                          updateSection(targetEditSectionId, (sec) => ({
                            ...sec,
                            summary: `${sec.summary} [[${doc.title}]]`,
                          }));
                        }
                        setLinkPickerOpen(false);
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-[12px] cursor-pointer ${
                        darkMode ? 'hover:bg-slate-800' : 'hover:bg-indigo-50'
                      }`}
                    >
                      <FileText className="w-3 h-3 shrink-0 text-indigo-400" />
                      <span className="truncate">{doc.title}</span>
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>

        <span className={`hidden xl:inline text-[11px] ${inkMuted}`}>
          Type <kbd className="px-1 py-0.5 rounded border border-current/20 font-mono text-[10px]">/</kbd> for commands · Ctrl+V to paste image
        </span>

        <input
          ref={editorMediaInputRef}
          type="file"
          multiple
          accept="image/*,video/*,.gif,.pdf,.txt,.json,.md,.mp3,.wav"
          className="hidden"
          onChange={(e) => {
            handleInsertMediaFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
    );
  };

  const renderViewModeToggle = (compact = false) => (
    <div
      role="tablist"
      aria-label="Game Bible view mode"
      className={`inline-flex items-center p-0.5 rounded-lg border shrink-0 ${
        darkMode
          ? 'bg-[#141926] border-[#253046]'
          : 'bg-[#f3f4f6] border-[#e5e7eb]'
      }`}
    >
      <button
        type="button"
        role="tab"
        aria-selected={viewMode === 'doc'}
        onClick={() => setViewMode('doc')}
        className={`inline-flex items-center gap-1 rounded-md font-medium transition-colors cursor-pointer ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[12px]'
        } ${
          viewMode === 'doc'
            ? darkMode
              ? 'bg-[#253046] text-white shadow-2xs'
              : 'bg-white text-[#111827] shadow-2xs'
            : darkMode
              ? 'text-slate-400 hover:text-slate-200'
              : 'text-[#6b7280] hover:text-[#111827]'
        }`}
      >
        <FileText className="w-3 h-3" />
        <span>Doc</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={viewMode === 'map'}
        onClick={() => {
          setCiteOverlay(null);
          setViewMode('map');
        }}
        className={`inline-flex items-center gap-1 rounded-md font-medium transition-colors cursor-pointer ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[12px]'
        } ${
          viewMode === 'map'
            ? darkMode
              ? 'bg-indigo-500/30 text-indigo-100 shadow-2xs'
              : 'bg-white text-indigo-700 shadow-2xs'
            : darkMode
              ? 'text-slate-400 hover:text-slate-200'
              : 'text-[#6b7280] hover:text-[#111827]'
        }`}
      >
        <Network className="w-3 h-3" />
        <span>Map</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={viewMode === 'index'}
        onClick={() => {
          setCiteOverlay(null);
          setViewMode('index');
        }}
        className={`inline-flex items-center gap-1 rounded-md font-medium transition-colors cursor-pointer ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[12px]'
        } ${
          viewMode === 'index'
            ? darkMode
              ? 'bg-emerald-500/25 text-emerald-100 shadow-2xs'
              : 'bg-white text-emerald-700 shadow-2xs'
            : darkMode
              ? 'text-slate-400 hover:text-slate-200'
              : 'text-[#6b7280] hover:text-[#111827]'
        }`}
      >
        <Table2 className="w-3 h-3" />
        <span>Index</span>
      </button>
    </div>
  );

  const renderVisualConceptMap = () => {
    const customPositions = mapNodePositionsByGame[activeGame] || {};
    const resolvedNodes = vaultGraph.nodes.map((node) => {
      const custom = customPositions[node.id];
      return custom ? { ...node, x: custom.x, y: custom.y } : node;
    });
    const resolvedById = new Map(resolvedNodes.map((n) => [n.id, n]));

    const trimmedMapQuery = mapSearchQuery.trim().toLowerCase();
    const matchingNodeIds = new Set<string>(
      trimmedMapQuery
        ? resolvedNodes
            .filter(
              (n) =>
                n.title.toLowerCase().includes(trimmedMapQuery) ||
                n.fileName.toLowerCase().includes(trimmedMapQuery) ||
                n.summaryPreview.toLowerCase().includes(trimmedMapQuery)
            )
            .map((n) => n.id)
        : resolvedNodes.map((n) => n.id)
    );

    const activeHoverNeighbors = new Set<string>();
    if (hoveredMapDocId) {
      activeHoverNeighbors.add(hoveredMapDocId);
      for (const edge of vaultGraph.edges) {
        if (edge.fromId === hoveredMapDocId) activeHoverNeighbors.add(edge.toId);
        if (edge.toId === hoveredMapDocId) activeHoverNeighbors.add(edge.fromId);
      }
    }

    const handleMapWheel = (e: React.WheelEvent<HTMLDivElement>) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const viewport = mapViewportRef.current;
      if (!viewport) return;
      const rect = viewport.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      const nextZoom = Math.min(2, Math.max(0.45, Number((mapZoom * factor).toFixed(3))));
      const scaleRatio = nextZoom / mapZoom;
      setMapPan((prev) => ({
        x: cursorX - (cursorX - prev.x) * scaleRatio,
        y: cursorY - (cursorY - prev.y) * scaleRatio,
      }));
      setMapZoom(nextZoom);
    };

    const handleMapPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.button !== 1) return;
      if (!spaceHeld && e.button !== 1 && e.target !== e.currentTarget) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      mapDragRef.current = {
        mode: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: mapPan.x,
        origPanY: mapPan.y,
        moved: false,
      };
    };

    const handleMapNodePointerDown = (
      e: React.PointerEvent<HTMLButtonElement>,
      node: { id: string; x: number; y: number }
    ) => {
      if (e.button !== 0) return;
      if (spaceHeld) {
        // Let Space+Drag pan the whole map even when starting over a node
        e.preventDefault();
        e.stopPropagation();
        mapViewportRef.current?.setPointerCapture(e.pointerId);
        mapDragRef.current = {
          mode: 'pan',
          startClientX: e.clientX,
          startClientY: e.clientY,
          origPanX: mapPan.x,
          origPanY: mapPan.y,
          moved: false,
        };
        return;
      }
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      mapDragRef.current = {
        mode: 'node',
        docId: node.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: node.x,
        origY: node.y,
        moved: false,
      };
    };

    const handleMapPointerMove = (e: React.PointerEvent<HTMLElement>) => {
      const drag = mapDragRef.current;
      if (!drag) return;
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      if (!drag.moved && Math.hypot(dx, dy) > 4) {
        drag.moved = true;
      }
      if (!drag.moved) return;
      if (drag.mode === 'pan') {
        setMapPan({
          x: drag.origPanX + dx,
          y: drag.origPanY + dy,
        });
      } else {
        const nextX = drag.origX + dx / mapZoom;
        const nextY = drag.origY + dy / mapZoom;
        setMapNodePositionsByGame((prev) => ({
          ...prev,
          [activeGame]: {
            ...(prev[activeGame] || {}),
            [drag.docId]: { x: nextX, y: nextY },
          },
        }));
      }
    };

    const handleMapPointerUp = () => {
      if (mapDragRef.current?.moved) {
        mapSuppressClickRef.current = true;
        window.setTimeout(() => {
          mapSuppressClickRef.current = false;
        }, 40);
      }
      mapDragRef.current = null;
    };

    return (
      <section className="py-5 space-y-3" aria-label="Visual Concept Map">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className={`text-[15px] font-semibold tracking-[-0.01em] ${inkPrimary}`}>
              Visual Concept Map · {resolvedNodes.length} docs
            </h2>
            <p className={`text-[12px] ${inkMuted}`}>
              Drag cards to arrange · Space+Drag to pan · Ctrl+Wheel to zoom · Right-click for actions
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={mapSearchQuery}
                onChange={(e) => setMapSearchQuery(e.target.value)}
                placeholder="Filter nodes..."
                aria-label="Filter concept map nodes"
                className={`h-7 pl-7 pr-6 rounded-lg border text-[12px] w-[150px] outline-none transition-colors ${
                  darkMode
                    ? 'bg-[#141926] border-[#253046] text-slate-100 placeholder:text-slate-400 focus:border-indigo-400'
                    : 'bg-white border-[#e5e7eb] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
                }`}
              />
              {mapSearchQuery && (
                <button
                  type="button"
                  onClick={() => setMapSearchQuery('')}
                  aria-label="Clear map filter"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {!dockedMode && (
              <div
                className={`inline-flex items-center rounded-lg border overflow-hidden ${
                  darkMode ? 'bg-[#141926] border-[#253046]' : 'bg-[#f8f9fb] border-[#e5e7eb]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setMapZoom((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))))}
                  title="Zoom out"
                  aria-label="Zoom out"
                  className={`p-1.5 transition-colors cursor-pointer ${
                    darkMode ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className={`px-1.5 text-[11px] font-medium tabular-nums ${inkSecondary}`}>
                  {Math.round(mapZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setMapZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
                  title="Zoom in"
                  aria-label="Zoom in"
                  className={`p-1.5 transition-colors cursor-pointer ${
                    darkMode ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMapPan({ x: 0, y: 0 });
                    setMapZoom(1);
                    setMapNodePositionsByGame((prev) => ({ ...prev, [activeGame]: {} }));
                  }}
                  title="Reset map layout & zoom"
                  aria-label="Reset map layout"
                  className={`p-1.5 border-l transition-colors cursor-pointer ${hairline} ${
                    darkMode ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setViewMode('doc')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[12px] font-medium cursor-pointer transition-colors ${
                darkMode
                  ? 'bg-[#141926] border-[#253046] text-slate-200 hover:bg-[#1e293b]'
                  : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#eceef2]'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Doc</span>
            </button>
          </div>
        </div>

        {dockedMode ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {resolvedNodes
              .filter((n) => matchingNodeIds.has(n.id))
              .map((node) => {
                const isCurrent = node.id === activeDoc.id;
                const linksCount = vaultGraph.connectionCounts.get(node.id) || 0;
                const isOrphan = linksCount === 0;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onContextMenu={(e) =>
                      contextMenu.openMenu(e, { kind: 'graph-node', docId: node.id })
                    }
                    onClick={() => {
                      handleOpenDoc(node.id);
                      setViewMode('doc');
                    }}
                    className={`text-left rounded-xl border overflow-hidden transition-colors cursor-pointer flex flex-col ${
                      isCurrent
                        ? darkMode
                          ? 'bg-[#161e2e] border-indigo-400/70 ring-1 ring-indigo-400/40'
                          : 'bg-indigo-50/40 border-indigo-400 ring-1 ring-indigo-200'
                        : darkMode
                          ? 'bg-[#111623] border-[#253046] hover:border-indigo-400/60'
                          : 'bg-white border-[#e5e7eb] hover:border-indigo-300'
                    }`}
                  >
                    {node.thumbnail ? (
                      <img
                        src={node.thumbnail}
                        alt={node.title}
                        className="w-full h-24 object-cover block"
                      />
                    ) : (
                      <div
                        className={`w-full h-16 flex items-center justify-center ${
                          darkMode ? 'bg-[#182132] text-indigo-300' : 'bg-[#f3f4f6] text-indigo-500'
                        }`}
                      >
                        <FileText className="w-5 h-5 opacity-75" />
                      </div>
                    )}
                    <div className="p-2.5 space-y-1 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className={`text-[12.5px] font-semibold leading-snug truncate ${inkPrimary}`}>
                          {node.title}
                        </div>
                        {isOrphan && (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/40 shrink-0">
                            Orphan
                          </span>
                        )}
                      </div>
                      <div className={`text-[10.5px] ${inkMuted}`}>
                        {node.sectionCount} section{node.sectionCount === 1 ? '' : 's'} · {linksCount} link{linksCount === 1 ? '' : 's'}
                      </div>
                      {node.summaryPreview && (
                        <p className={`text-[11px] leading-snug line-clamp-2 ${inkMuted}`}>
                          {node.summaryPreview}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
          </div>
        ) : (
          <div
            ref={mapViewportRef}
            onWheel={handleMapWheel}
            onPointerDown={handleMapPointerDown}
            onPointerMove={handleMapPointerMove}
            onPointerUp={handleMapPointerUp}
            onPointerCancel={handleMapPointerUp}
            className={`canvas-dot-grid relative rounded-2xl border overflow-hidden select-none ${
              spaceHeld ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
            } ${darkMode ? 'border-[#253046]' : 'border-[#e5e7eb]'}`}
            style={{ height: Math.max(480, vaultGraph.height) }}
          >
            <div
              className="relative origin-top-left"
              style={{
                width: vaultGraph.width,
                height: vaultGraph.height,
                transform: `translate(${mapPan.x}px, ${mapPan.y}px) scale(${mapZoom})`,
              }}
            >
              <svg
                width={vaultGraph.width + 600}
                height={vaultGraph.height + 600}
                viewBox={`-300 -300 ${vaultGraph.width + 600} ${vaultGraph.height + 600}`}
                className="absolute -left-[300px] -top-[300px] pointer-events-none"
                aria-hidden="true"
              >
                {vaultGraph.edges.map((edge) => {
                  const from = resolvedById.get(edge.fromId);
                  const to = resolvedById.get(edge.toId);
                  if (!from || !to) return null;
                  const matchesFilter =
                    !trimmedMapQuery ||
                    (matchingNodeIds.has(edge.fromId) && matchingNodeIds.has(edge.toId));
                  const isHighlighted =
                    matchesFilter &&
                    (!hoveredMapDocId ||
                      edge.fromId === hoveredMapDocId ||
                      edge.toId === hoveredMapDocId);
                  const midX = (from.x + to.x) / 2;
                  const midY = (from.y + to.y) / 2;
                  const curveOffset = Math.abs(from.x - to.x) < 40 ? 28 : 0;
                  const d = `M ${from.x} ${from.y} Q ${midX + curveOffset} ${midY - 26} ${to.x} ${to.y}`;
                  return (
                    <path
                      key={`${edge.fromId}-${edge.toId}`}
                      d={d}
                      fill="none"
                      stroke={
                        isHighlighted
                          ? darkMode
                            ? '#818cf8'
                            : '#4f46e5'
                          : darkMode
                            ? '#334155'
                            : '#cbd5e1'
                      }
                      strokeWidth={hoveredMapDocId && isHighlighted ? 2.5 : 1.75}
                      strokeOpacity={isHighlighted ? 0.9 : 0.25}
                    />
                  );
                })}
              </svg>

              {resolvedNodes.map((node) => {
                const isCurrent = node.id === activeDoc.id;
                const isFilterDimmed = trimmedMapQuery.length > 0 && !matchingNodeIds.has(node.id);
                const isHoverDimmed =
                  hoveredMapDocId !== null && !activeHoverNeighbors.has(node.id);
                const isDimmed = isFilterDimmed || isHoverDimmed;
                const linksCount = vaultGraph.connectionCounts.get(node.id) || 0;
                const isOrphan = linksCount === 0;

                return (
                  <button
                    key={node.id}
                    type="button"
                    onMouseEnter={() => setHoveredMapDocId(node.id)}
                    onMouseLeave={() => setHoveredMapDocId(null)}
                    onFocus={() => setHoveredMapDocId(node.id)}
                    onBlur={() => setHoveredMapDocId(null)}
                    onPointerDown={(e) => handleMapNodePointerDown(e, node)}
                    onPointerMove={handleMapPointerMove}
                    onPointerUp={handleMapPointerUp}
                    onContextMenu={(e) =>
                      contextMenu.openMenu(e, { kind: 'graph-node', docId: node.id })
                    }
                    onClick={(e) => {
                      if (mapSuppressClickRef.current) {
                        e.preventDefault();
                        return;
                      }
                      handleOpenDocOrSplit(node.id, { split: e.ctrlKey || e.metaKey });
                      setViewMode('doc');
                    }}
                    style={{
                      left: node.x - 102,
                      top: node.y - 74,
                      width: 204,
                    }}
                    className={`absolute rounded-xl border text-left overflow-hidden shadow-md transition-opacity transition-colors ${
                      spaceHeld ? 'cursor-grab' : 'cursor-pointer'
                    } ${isDimmed ? 'opacity-30' : 'opacity-100'} ${
                      isCurrent
                        ? darkMode
                          ? 'bg-[#161e2e] border-indigo-400 ring-2 ring-indigo-500/40 z-20'
                          : 'bg-white border-indigo-500 ring-2 ring-indigo-200 z-20'
                        : isOrphan
                          ? darkMode
                            ? 'bg-[#111623] border-amber-500/60 hover:border-amber-400 hover:shadow-lg z-10'
                            : 'bg-white border-amber-400 hover:border-amber-500 hover:shadow-lg z-10'
                          : darkMode
                            ? 'bg-[#111623] border-[#334155] hover:border-indigo-400 hover:shadow-lg z-10'
                            : 'bg-white border-[#d6d3cb] hover:border-indigo-400 hover:shadow-lg z-10'
                    }`}
                  >
                    {node.thumbnail ? (
                      <img
                        src={node.thumbnail}
                        alt={node.title}
                        draggable={false}
                        className="w-full h-[80px] object-cover block pointer-events-none"
                      />
                    ) : (
                      <div
                        className={`w-full h-[54px] flex items-center justify-center ${
                          darkMode ? 'bg-[#1a2436] text-indigo-300' : 'bg-[#f4f5f7] text-indigo-500'
                        }`}
                      >
                        <FileText className="w-5 h-5 opacity-80" />
                      </div>
                    )}
                    <div className="px-2.5 py-2 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <div className={`text-[12px] font-semibold leading-tight truncate ${inkPrimary}`}>
                          {node.title}
                        </div>
                        {isOrphan && (
                          <span
                            title="This doc has no incoming or outgoing [[WikiLinks]] yet"
                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold shrink-0 border ${
                              darkMode
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                : 'bg-amber-50 text-amber-700 border-amber-300'
                            }`}
                          >
                            Orphan
                          </span>
                        )}
                      </div>
                      <div className={`text-[10px] truncate ${inkMuted}`}>
                        {node.sectionCount} sec · {linksCount} link{linksCount === 1 ? '' : 's'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    );
  };

  // Document body (shared between Full Page & Docked Slide-Over Drawer)
  const renderDocumentArticle = () => (
    <article
      ref={docArticleRef}
      onMouseUp={handleDocumentMouseUp}
      className={
        dockedMode
          ? 'mx-auto max-w-full px-4 pr-8 pt-4 pb-10'
          : viewMode === 'map'
            ? 'mx-auto max-w-[920px] px-6 pt-6 pb-16'
            : 'mx-auto max-w-[740px] px-6 pr-10 pt-6 pb-16'
      }
    >
      {/* Document H1 header + Back button + Edit Document toggle + Synced pill */}
      <header className={`pb-4 border-b ${hairline}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              {docHistory.length > 0 && (
                <button
                  type="button"
                  onClick={handleGoBackDoc}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                    darkMode
                      ? 'bg-[#141926] border-[#253046] text-slate-200 hover:bg-[#1e293b]'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#eceef2]'
                  }`}
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>Back</span>
                </button>
              )}
              <span
                className={`text-[11px] font-medium ${inkMuted}`}
                title={`Stored at docs/game-bible/${activeDoc.fileName}`}
              >
                {activeDoc.fileName}
              </span>
            </div>
            <h1
              className={`${
                dockedMode ? 'text-[20px]' : 'text-[26px]'
              } font-semibold tracking-[-0.02em] leading-[1.15] [text-wrap:balance] ${inkPrimary}`}
            >
              {activeDoc.title}
            </h1>
            <p className={`mt-1.5 text-[13px] ${inkMuted}`}>
              {activeGame === 'last-lantern' ? 'The Last Lantern' : 'Space Hoops'} · Vault Doc
              {activeProject ? ` · ${activeProject.engine}` : ''}
              {!isEditing && (
                <span className="ml-2 opacity-85">
                  · Highlight text to cite
                </span>
              )}
            </p>
          </div>

          {!dockedMode && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {renderViewModeToggle()}
              <button
                type="button"
                onClick={() => setShowRevisionDiff((v) => !v)}
                aria-pressed={showRevisionDiff}
                title="Highlight edits made to this document during this session"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                  showRevisionDiff
                    ? darkMode
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-amber-50 border-amber-300 text-amber-800'
                    : darkMode
                      ? 'bg-[#141926] border-[#253046] text-slate-200 hover:bg-[#1e293b]'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#eceef2]'
                }`}
              >
                <GitCompare className="w-3.5 h-3.5" />
                <span>What changed</span>
              </button>
              <button
                type="button"
                onClick={() => handleToggleDocHumanOnly(activeDoc.id)}
                aria-pressed={Boolean(activeDoc.humanOnly)}
                title={
                  activeDoc.humanOnly
                    ? 'Human only: hidden from AI context, exports & Markdown sync'
                    : 'Mark this page Human only (keep private from AI & exports)'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                  activeDoc.humanOnly
                    ? darkMode
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-amber-50 border-amber-300 text-amber-800'
                    : darkMode
                      ? 'bg-[#222222] border-[#353535] text-slate-200 hover:bg-[#303030]'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#eceef2]'
                }`}
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>{activeDoc.humanOnly ? 'Human only' : 'Private'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMarkdownSyncOpen(true);
                  void handleSyncMarkdownFiles();
                }}
                title="Sync Game Bible pages with local .gamestudio/game-bible/*.md files"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                  markdownConflicts.length > 0
                    ? darkMode
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-amber-50 border-amber-300 text-amber-800'
                    : darkMode
                      ? 'bg-[#222222] border-[#353535] text-slate-200 hover:bg-[#303030]'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#eceef2]'
                }`}
              >
                <FolderSync className="w-3.5 h-3.5" />
                <span>Sync .md</span>
                {markdownConflicts.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500 text-slate-950 font-semibold leading-none">
                    {markdownConflicts.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setValueLinksOpen(true)}
                title="Linked design values, formulas (A - B), and engine drift check (studio-values-1)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                  darkMode
                    ? 'bg-[#222222] border-[#353535] text-slate-200 hover:bg-[#303030]'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#eceef2]'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Values</span>
              </button>
              {onOpenProjectRules && (
                <button
                  type="button"
                  onClick={onOpenProjectRules}
                  title="Confirmed Project Rules & Conflict Guard"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                    darkMode
                      ? 'bg-[#222222] border-[#353535] text-emerald-300 hover:bg-[#303030]'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-emerald-700 hover:bg-[#eceef2]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Rules</span>
                  {activeRulesCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-500 font-semibold leading-none tabular-nums">
                      {activeRulesCount}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const md = serializeDocToMarkdown(activeDoc);
                  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
                  const url = URL.createObjectURL(blob);
                  try {
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = activeDoc.fileName.endsWith('.md')
                      ? activeDoc.fileName
                      : `${activeDoc.fileName}.md`;
                    a.style.display = 'none';
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                  } finally {
                    URL.revokeObjectURL(url);
                  }
                }}
                title="Download this Game Bible doc as Markdown (.md) — omits Human-only sections"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                  darkMode
                    ? 'bg-[#222222] border-[#353535] text-slate-200 hover:bg-[#303030]'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#eceef2]'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export .md</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (splitDocId) {
                    setSplitDocId(null);
                  } else {
                    const fallbackDoc =
                      vaultDocs.find((d) => d.id !== activeDoc.id) ?? activeDoc;
                    setSplitDocId(fallbackDoc.id);
                    setSplitAxis('right');
                    setViewMode('doc');
                  }
                }}
                title="Toggle side-by-side or stacked Split View (or Ctrl+Click any [[WikiLink]])"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                  splitDocId
                    ? darkMode
                      ? 'bg-indigo-500/25 border-indigo-400/50 text-indigo-100'
                      : 'bg-indigo-50 border-indigo-300 text-indigo-700'
                    : darkMode
                      ? 'bg-[#222222] border-[#353535] text-slate-200 hover:bg-[#303030]'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#eceef2]'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>Split</span>
              </button>
              {!fullChatOpen && (
                <button
                  type="button"
                  onClick={() => setFullChatOpen(true)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                    darkMode
                      ? 'bg-indigo-500/15 border-indigo-400/35 text-indigo-200 hover:bg-indigo-500/25'
                      : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                  }`}
                >
                  <PanelRightOpen className="w-3.5 h-3.5" />
                  <span>AI Direction</span>
                  {citations.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-indigo-500 text-white leading-none tabular-nums">
                      {citations.length}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCiteOverlay(null);
                  setIsEditing((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12.5px] font-medium transition-colors cursor-pointer ${
                  isEditing
                    ? darkMode
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30'
                      : 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'
                    : darkMode
                      ? 'bg-[#141926] border-[#253046] text-slate-200 hover:bg-[#1e293b] hover:text-white'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827] hover:bg-[#eceef2]'
                }`}
              >
                {isEditing ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Done Editing</span>
                  </>
                ) : (
                  <>
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Document</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Editable Properties Metadata Header (Status, Owner, Version, Last Updated) */}
        <div
          className={`mt-3.5 flex flex-wrap items-center gap-2 text-[12px] ${
            darkMode ? 'text-slate-300' : 'text-slate-600'
          }`}
        >
          <div
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border ${
              darkMode
                ? 'bg-[#141926] border-[#253046]'
                : 'bg-[#f8f9fb] border-[#e5e7eb]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                activeDoc.properties.status === 'Locked'
                  ? 'bg-emerald-500'
                  : activeDoc.properties.status === 'Review'
                    ? 'bg-amber-500'
                    : 'bg-slate-400'
              }`}
            />
            <span className={`text-[11px] font-medium ${inkMuted}`}>Status</span>
            <select
              aria-label="Document status"
              value={activeDoc.properties.status}
              onChange={(e) =>
                handleUpdateDocProperties({ status: e.target.value as DocStatus })
              }
              className={`bg-transparent font-semibold text-[12px] outline-none cursor-pointer rounded px-0.5 dark:bg-slate-900 dark:text-slate-100 ${
                darkMode ? 'bg-slate-900 text-slate-100' : 'text-slate-900'
              }`}
            >
              <option value="Draft" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                Draft
              </option>
              <option value="Review" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                Review
              </option>
              <option value="Locked" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                Locked
              </option>
            </select>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border ${
              darkMode
                ? 'bg-[#141926] border-[#253046]'
                : 'bg-[#f8f9fb] border-[#e5e7eb]'
            }`}
          >
            <span className={`text-[11px] font-medium ${inkMuted}`}>Owner</span>
            {isEditing ? (
              <input
                type="text"
                aria-label="Document owner"
                value={activeDoc.properties.owner}
                onChange={(e) => handleUpdateDocProperties({ owner: e.target.value })}
                className={`w-[92px] bg-transparent font-medium text-[12px] outline-none border-b ${
                  darkMode
                    ? 'border-slate-600 text-slate-100 focus:border-indigo-400'
                    : 'border-slate-300 text-slate-900 focus:border-indigo-500'
                }`}
              />
            ) : (
              <span className={`font-medium ${inkPrimary}`}>{activeDoc.properties.owner}</span>
            )}
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border ${
              darkMode
                ? 'bg-[#141926] border-[#253046]'
                : 'bg-[#f8f9fb] border-[#e5e7eb]'
            }`}
          >
            <span className={`text-[11px] font-medium ${inkMuted}`}>Version</span>
            {isEditing ? (
              <input
                type="text"
                aria-label="Document version"
                value={activeDoc.properties.version}
                onChange={(e) => handleUpdateDocProperties({ version: e.target.value })}
                className={`w-[54px] bg-transparent font-medium text-[12px] tabular-nums outline-none border-b ${
                  darkMode
                    ? 'border-slate-600 text-slate-100 focus:border-indigo-400'
                    : 'border-slate-300 text-slate-900 focus:border-indigo-500'
                }`}
              />
            ) : (
              <span className={`font-medium tabular-nums ${inkPrimary}`}>
                {activeDoc.properties.version}
              </span>
            )}
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border ${
              darkMode
                ? 'bg-[#141926] border-[#253046]'
                : 'bg-[#f8f9fb] border-[#e5e7eb]'
            }`}
          >
            <span className={`text-[11px] font-medium ${inkMuted}`}>Updated</span>
            <span className={`font-medium ${inkPrimary}`}>{activeDoc.properties.lastUpdated}</span>
          </div>
        </div>

        {/* Crisp green status pill + 1-click Queue Bible edits for AI whenever edited */}
        {hasBibleEdits && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[12px] font-medium ${
                darkMode
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
              <span>✓ Synced to docs/game-bible/{activeDoc.fileName}</span>
            </span>

            <button
              type="button"
              onClick={handleQueueBibleEditsForAI}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                bibleEditQueued
                  ? darkMode
                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                    : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : darkMode
                    ? 'bg-indigo-500 text-white hover:bg-indigo-400'
                    : 'bg-[#111827] text-white hover:bg-[#1f2937]'
              }`}
            >
              {bibleEditQueued ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Bible edits queued</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Queue Bible edits for AI</span>
                </>
              )}
            </button>
          </div>
        )}
      </header>

      {/* Sections, Visual Concept Map, or Bases-Style Index View */}
      {viewMode === 'map' ? (
        renderVisualConceptMap()
      ) : viewMode === 'index' ? (
        (() => {
          const q = indexSearch.trim().toLowerCase();
          const filteredDocs = vaultDocs.filter((d) => {
            const st = d.properties.status.toLowerCase();
            if (indexStatusFilter === 'locked' && !st.includes('lock')) return false;
            if (indexStatusFilter === 'draft' && st.includes('lock')) return false;
            if (
              q &&
              !`${d.title} ${d.fileName} ${d.properties.owner} ${d.properties.status}`
                .toLowerCase()
                .includes(q)
            ) {
              return false;
            }
            return true;
          });
          return (
            <section className="py-5 space-y-3" aria-label="Game Bible Index">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className={`text-[15px] font-semibold ${inkPrimary}`}>
                    Vault Index · {filteredDocs.length} doc{filteredDocs.length === 1 ? '' : 's'}
                  </h2>
                  <p className={`text-[12px] ${inkMuted}`}>
                    Filter all Game Bible docs by status, owner, or title — click any row to open
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['all', 'locked', 'draft'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setIndexStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-lg border text-[11.5px] font-medium capitalize cursor-pointer transition-colors ${
                        indexStatusFilter === st
                          ? darkMode
                            ? 'bg-indigo-500/25 border-indigo-400 text-indigo-100'
                            : 'bg-indigo-50 border-indigo-400 text-indigo-800'
                          : darkMode
                          ? 'bg-[#141926] border-[#253046] text-slate-300 hover:text-white'
                          : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:text-[#111827]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      value={indexSearch}
                      onChange={(e) => setIndexSearch(e.target.value)}
                      placeholder="Filter vault..."
                      aria-label="Filter vault index"
                      className={`h-7 pl-7 pr-2.5 rounded-lg border text-[12px] w-[160px] outline-none ${
                        darkMode
                          ? 'bg-[#141926] border-[#253046] text-slate-100 placeholder:text-slate-400'
                          : 'bg-white border-[#e5e7eb] text-[#111827] placeholder:text-slate-400'
                      }`}
                    />
                  </div>
                </div>
              </div>

              <div
                className={`rounded-xl border overflow-hidden ${
                  darkMode ? 'border-[#253046] bg-[#101521]' : 'border-[#e5e7eb] bg-white'
                }`}
              >
                <div
                  className={`grid grid-cols-[2fr_1fr_1fr_80px] gap-3 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider border-b ${
                    darkMode
                      ? 'bg-[#141926] border-[#253046] text-slate-400'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#6b7280]'
                  }`}
                >
                  <span>Document</span>
                  <span>Status</span>
                  <span>Owner</span>
                  <span className="text-right">Sections</span>
                </div>
                {filteredDocs.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      setActiveDocIdByGame((prev) => ({ ...prev, [activeGame]: doc.id }));
                      setViewMode('doc');
                    }}
                    className={`w-full grid grid-cols-[2fr_1fr_1fr_80px] gap-3 px-4 py-2.5 text-left items-center border-b last:border-b-0 transition-colors cursor-pointer ${
                      darkMode
                        ? 'border-[#1f2937] hover:bg-white/5 text-slate-200'
                        : 'border-[#f3f4f6] hover:bg-[#f8f9fb] text-[#111827]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold truncate">{doc.title}</div>
                      <div className={`text-[11px] truncate ${inkMuted}`}>{doc.fileName}</div>
                    </div>
                    <div>
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          doc.properties.status.toLowerCase().includes('lock')
                            ? darkMode
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-emerald-50 text-emerald-700'
                            : darkMode
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {doc.properties.status}
                      </span>
                    </div>
                    <span className={`text-[12px] truncate ${inkSecondary}`}>
                      {doc.properties.owner}
                    </span>
                    <span className={`text-[12px] tabular-nums text-right ${inkMuted}`}>
                      {doc.sections.length}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          );
        })()
      ) : (
      <div>
        {sections.map((section, sectionIdx) => {
          const isLast = sectionIdx === sections.length - 1;
          const isCollapsed = Boolean(collapsedSectionIds[section.id]);
          const docBaselineMap =
            baselineSummariesRef.current[activeDoc.id] ||
            (baselineSummariesRef.current[activeDoc.id] = {});
          if (docBaselineMap[section.id] === undefined) {
            docBaselineMap[section.id] = stripHtmlAndWiki(section.summary);
          }
          const baselineText = docBaselineMap[section.id];
          const currentPlain = stripHtmlAndWiki(section.summary);
          const hasChangedFromBaseline = baselineText !== currentPlain;
          const transclusionMatches = Array.from(
            section.summary.matchAll(/!\[\[([^\]]+)\]\]/g)
          ).map((m) => m[1].trim());
          const transcludedDocs = transclusionMatches
            .map((ref) => {
              const lower = ref.toLowerCase();
              return vaultDocs.find(
                (d) =>
                  d.id.toLowerCase() === lower ||
                  d.title.toLowerCase() === lower ||
                  d.fileName.replace(/\.md$/i, '').toLowerCase() === lower
              );
            })
            .filter(Boolean);
          return (
            <section
              key={section.id}
              id={section.id}
              onClick={() => {
                if (isEditing) setFocusedSectionId(section.id);
              }}
              onContextMenu={(e) =>
                contextMenu.openMenu(e, {
                  kind: 'section',
                  docId: activeDoc.id,
                  sectionId: section.id,
                })
              }
              className={`py-5 ${isLast ? '' : `border-b ${hairline}`}`}
            >
              {/* Section Heading row */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCollapsedSectionIds((prev) => ({
                        ...prev,
                        [section.id]: !prev[section.id],
                      }));
                    }}
                    aria-expanded={!isCollapsed}
                    aria-label={isCollapsed ? `Expand ${section.title}` : `Collapse ${section.title}`}
                    title={isCollapsed ? 'Expand section' : 'Collapse section'}
                    className={`p-1 -ml-1 rounded-md transition-colors cursor-pointer shrink-0 ${
                      darkMode
                        ? 'text-slate-400 hover:text-white hover:bg-white/10'
                        : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                  <EditableRichText
                    as="h2"
                    html={section.title}
                    isEditing={isEditing}
                    resetKey={`${activeGame}-${section.id}-title`}
                    className={`${
                      dockedMode ? 'text-[16px]' : 'text-[18px]'
                    } font-semibold tracking-[-0.015em] leading-[1.25] ${inkPrimary}`}
                    editClassName={editRingCls}
                    onFocusBlock={() => setFocusedSectionId(section.id)}
                    onCommit={(nextTitle) => {
                      const plain = nextTitle.replace(/<[^>]+>/g, '').trim();
                      updateSection(section.id, (sec) => ({
                        ...sec,
                        title: plain || sec.title,
                      }));
                    }}
                  />
                  {originBadge(section.origin)}
                </div>
                {!hideCanvasLink &&
                  section.showCanvasLink !== false &&
                  canvasLinkButton(section.linkedNodeId)}
              </div>

              {isCollapsed ? (
                <p className={`mt-2 pl-6 text-[13px] truncate ${inkMuted}`}>
                  {stripHtmlAndWiki(section.summary)}
                </p>
              ) : (
                <>
              {/* Section summary paragraph */}
              <EditableRichText
                as="p"
                html={section.summary}
                isEditing={isEditing}
                resetKey={`${activeGame}-${activeDoc.id}-${section.id}-summary`}
                docs={wikiDocRefs}
                onOpenDoc={handleOpenDocOrSplit}
                onLinkHoverStart={handleLinkHoverStart}
                onLinkHoverEnd={handleLinkHoverEnd}
                darkMode={darkMode}
                className={`mt-2.5 text-[14px] leading-[1.65] max-w-[68ch] ${inkBody}`}
                editClassName={editRingCls}
                onFocusBlock={() => setFocusedSectionId(section.id)}
                onSlashCheck={(q, el) => handleSlashCheck(section.id, q, el)}
                onCommit={(nextSummary) =>
                  updateSection(section.id, (sec) => ({ ...sec, summary: nextSummary }))
                }
              />

              {/* Revision Diff Block ("What changed" vs initial doc load) */}
              {showRevisionDiff && (
                <div
                  className={`mt-2.5 rounded-lg border px-3 py-2 text-[12px] space-y-1 ${
                    hasChangedFromBaseline
                      ? darkMode
                        ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-100'
                        : 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                      : darkMode
                      ? 'bg-slate-900/50 border-slate-800 text-slate-400'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#6b7280]'
                  }`}
                >
                  {hasChangedFromBaseline ? (
                    <>
                      <div className="text-[10.5px] font-semibold uppercase tracking-wide text-emerald-500">
                        Edited this session
                      </div>
                      <div className="line-through opacity-65 text-[11.5px]">{baselineText}</div>
                      <div className="font-medium text-[12px]">{currentPlain}</div>
                    </>
                  ) : (
                    <span>Unchanged since load</span>
                  )}
                </div>
              )}

              {/* Live Transclusion Preview Cards for ![[doc-slug]] embeds */}
              {transcludedDocs.length > 0 && (
                <div className="mt-3 space-y-2">
                  {transcludedDocs.map((tDoc) =>
                    tDoc ? (
                      <div
                        key={`transclude-${section.id}-${tDoc.id}`}
                        className={`rounded-xl border p-3 flex items-start justify-between gap-3 ${
                          darkMode
                            ? 'bg-indigo-950/25 border-indigo-500/35 text-slate-200'
                            : 'bg-indigo-50/60 border-indigo-200 text-[#111827]'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">
                              Embedded Doc
                            </span>
                            <span className="text-[12.5px] font-semibold truncate">{tDoc.title}</span>
                            <span
                              className={`px-1.5 py-0.2 rounded-full text-[10px] font-medium ${
                                darkMode ? 'bg-slate-800 text-slate-300' : 'bg-white text-[#4b5563]'
                              }`}
                            >
                              {tDoc.properties.status}
                            </span>
                          </div>
                          <p className={`text-[12px] line-clamp-2 ${inkMuted}`}>
                            {stripHtmlAndWiki(tDoc.sections[0]?.summary || '')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDocIdByGame((prev) => ({ ...prev, [activeGame]: tDoc.id }));
                            setViewMode('doc');
                          }}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-medium cursor-pointer"
                        >
                          <span>Open doc</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      </div>
                    ) : null
                  )}
                </div>
              )}

              {/* Styled Callout Blocks (Locked Rule / Open Question / Risk) */}
              {section.callouts && section.callouts.length > 0 && (
                <div className="mt-3.5 space-y-2.5">
                  {section.callouts.map((callout) => {
                    const toneCls =
                      callout.kind === 'locked-rule'
                        ? darkMode
                          ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-100'
                          : 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                        : callout.kind === 'open-question'
                          ? darkMode
                            ? 'bg-indigo-950/35 border-indigo-400/40 text-indigo-100'
                            : 'bg-indigo-50/80 border-indigo-200 text-indigo-950'
                          : darkMode
                            ? 'bg-amber-950/30 border-amber-500/40 text-amber-100'
                            : 'bg-amber-50/85 border-amber-200 text-amber-950';
                    const CalloutIcon =
                      callout.kind === 'locked-rule'
                        ? Lock
                        : callout.kind === 'open-question'
                          ? HelpCircle
                          : AlertTriangle;
                    const iconCls =
                      callout.kind === 'locked-rule'
                        ? 'text-emerald-500'
                        : callout.kind === 'open-question'
                          ? 'text-indigo-400'
                          : 'text-amber-500';
                    const kindLabel =
                      callout.kind === 'locked-rule'
                        ? 'Locked Rule'
                        : callout.kind === 'open-question'
                          ? 'Open Question'
                          : 'Risk';

                    return (
                      <div
                        key={callout.id}
                        className={`rounded-xl border px-3.5 py-2.5 space-y-1.5 ${toneCls}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <CalloutIcon className={`w-4 h-4 shrink-0 ${iconCls}`} />
                            {isEditing ? (
                              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                                <select
                                  aria-label="Callout type"
                                  value={callout.kind}
                                  onChange={(e) => {
                                    const nextKind = e.target.value as CalloutKind;
                                    updateSection(section.id, (sec) => ({
                                      ...sec,
                                      callouts: (sec.callouts || []).map((c) =>
                                        c.id === callout.id ? { ...c, kind: nextKind } : c
                                      ),
                                    }));
                                  }}
                                  className={`h-6 px-1.5 rounded border text-[11.5px] font-semibold outline-none cursor-pointer dark:bg-slate-900 dark:text-slate-100 ${
                                    darkMode
                                      ? 'bg-slate-900 border-slate-700 text-slate-100'
                                      : 'bg-white border-slate-300 text-slate-900'
                                  }`}
                                >
                                  <option value="locked-rule" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                                    Locked Rule
                                  </option>
                                  <option value="open-question" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                                    Open Question
                                  </option>
                                  <option value="risk" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                                    Risk
                                  </option>
                                </select>
                                <input
                                  type="text"
                                  value={callout.title}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    updateSection(section.id, (sec) => ({
                                      ...sec,
                                      callouts: (sec.callouts || []).map((c) =>
                                        c.id === callout.id ? { ...c, title: val } : c
                                      ),
                                    }));
                                  }}
                                  className={`flex-1 min-w-[140px] bg-transparent font-semibold text-[13px] outline-none border-b ${
                                    darkMode
                                      ? 'border-white/20 text-white focus:border-white/50'
                                      : 'border-black/15 text-slate-900 focus:border-black/40'
                                  }`}
                                />
                              </div>
                            ) : (
                              <span className="text-[13px] font-semibold truncate">
                                {callout.title || kindLabel}
                              </span>
                            )}
                          </div>
                          {isEditing && (
                            <button
                              type="button"
                              onClick={() =>
                                updateSection(section.id, (sec) => ({
                                  ...sec,
                                  callouts: (sec.callouts || []).filter(
                                    (c) => c.id !== callout.id
                                  ),
                                }))
                              }
                              aria-label="Remove callout"
                              className="p-1 rounded opacity-75 hover:opacity-100 hover:bg-black/10 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        {isEditing ? (
                          <textarea
                            rows={2}
                            value={callout.text}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateSection(section.id, (sec) => ({
                                ...sec,
                                callouts: (sec.callouts || []).map((c) =>
                                  c.id === callout.id ? { ...c, text: val } : c
                                ),
                              }));
                            }}
                            className={`w-full rounded-md border px-2 py-1 text-[13px] leading-snug outline-none resize-none ${
                              darkMode
                                ? 'bg-slate-950/60 border-white/15 text-slate-100'
                                : 'bg-white/80 border-black/10 text-slate-900'
                            }`}
                          />
                        ) : (
                          <p className="text-[13px] leading-[1.55] opacity-90">{callout.text}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Bullet list (if any or in Edit mode) */}
              {((section.bullets && section.bullets.length > 0) || isEditing) && (
                <div className="mt-3">
                  {section.bullets && section.bullets.length > 0 && (
                    <ul
                      className={`space-y-1.5 text-[14px] leading-[1.6] list-disc pl-5 ${inkBody}`}
                    >
                      {section.bullets.map((bullet) => (
                        <li key={bullet.id} className="group/bullet">
                          <div className="flex items-start gap-2">
                            <div className="flex-1 min-w-0">
                              {bullet.lead && (
                                <>
                                  <EditableRichText
                                    as="span"
                                    html={bullet.lead}
                                    isEditing={isEditing}
                                    resetKey={`${activeGame}-${bullet.id}-lead`}
                                    className={`font-medium ${inkPrimary}`}
                                    editClassName={editRingCls}
                                    onFocusBlock={() => setFocusedSectionId(section.id)}
                                    onCommit={(nextLead) =>
                                      updateSection(section.id, (sec) => ({
                                        ...sec,
                                        bullets: (sec.bullets || []).map((b) =>
                                          b.id === bullet.id ? { ...b, lead: nextLead } : b
                                        ),
                                      }))
                                    }
                                  />{' '}
                                </>
                              )}
                              <EditableRichText
                                as="span"
                                html={bullet.text}
                                isEditing={isEditing}
                                resetKey={`${activeGame}-${activeDoc.id}-${bullet.id}-text`}
                                docs={wikiDocRefs}
                                onOpenDoc={handleOpenDocOrSplit}
                                onLinkHoverStart={handleLinkHoverStart}
                                onLinkHoverEnd={handleLinkHoverEnd}
                                darkMode={darkMode}
                                className={inkBody}
                                editClassName={editRingCls}
                                onFocusBlock={() => setFocusedSectionId(section.id)}
                                onSlashCheck={(q, el) => handleSlashCheck(section.id, q, el)}
                                onCommit={(nextText) =>
                                  updateSection(section.id, (sec) => ({
                                    ...sec,
                                    bullets: (sec.bullets || []).map((b) =>
                                      b.id === bullet.id ? { ...b, text: nextText } : b
                                    ),
                                  }))
                                }
                              />
                            </div>
                            {isEditing && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateSection(section.id, (sec) => ({
                                    ...sec,
                                    bullets: (sec.bullets || []).filter((b) => b.id !== bullet.id),
                                  }))
                                }
                                title="Remove bullet"
                                aria-label="Remove bullet"
                                className={`p-1 rounded opacity-70 hover:opacity-100 cursor-pointer shrink-0 ${
                                  darkMode
                                    ? 'text-slate-300 hover:bg-rose-500/20 hover:text-rose-300'
                                    : 'text-slate-400 hover:bg-rose-50 hover:text-rose-600'
                                }`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  {isEditing && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAddBulletToSection(section.id)}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border border-dashed text-[12px] font-medium transition-colors cursor-pointer ${
                          darkMode
                            ? 'border-slate-700 text-slate-300 hover:border-indigo-400 hover:text-white'
                            : 'border-slate-300 text-slate-600 hover:border-indigo-500 hover:text-slate-900'
                        }`}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add bullet</span>
                      </button>
                      {!section.table && (
                        <button
                          type="button"
                          onClick={() => handleAddTableRowToSection(section.id)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border border-dashed text-[12px] font-medium transition-colors cursor-pointer ${
                            darkMode
                              ? 'border-slate-700 text-slate-300 hover:border-indigo-400 hover:text-white'
                              : 'border-slate-300 text-slate-600 hover:border-indigo-500 hover:text-slate-900'
                          }`}
                        >
                          <Table2 className="w-3 h-3" />
                          <span>Add tuning table</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Live Two-Way Synced Items from Story & Rules */}
              {(() => {
                const defaultOverviewSecId =
                  activeGame === 'last-lantern' ? 'sec-pitch' : 'sec-sh-pitch';
                const sectionSyncedNodes = syncedStoryNodes.filter(
                  (entry) => (entry.bibleSectionId || defaultOverviewSecId) === section.id
                );
                if (sectionSyncedNodes.length === 0) return null;
                return (
                  <div
                    className={`mt-4 rounded-xl border p-3.5 space-y-2.5 ${
                      darkMode
                        ? 'bg-emerald-950/20 border-emerald-500/35'
                        : 'bg-emerald-50/60 border-emerald-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[12px] font-semibold ${
                          darkMode ? 'text-emerald-300' : 'text-emerald-800'
                        }`}
                      >
                        Synced from Story &amp; Rules
                      </span>
                      <span className={`text-[11px] tabular-nums ${inkMuted}`}>
                        {sectionSyncedNodes.length}{' '}
                        {sectionSyncedNodes.length === 1 ? 'loop step' : 'loop steps'}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {sectionSyncedNodes.map((entry) => {
                        const isEditingStory = editingStoryNodeId === entry.nodeId;
                        const draft = storySyncDrafts[entry.nodeId];
                        const displayTitle = draft?.title ?? entry.title;
                        const displaySummary = draft?.summary ?? entry.summary;
                        const displayDetails =
                          draft !== undefined
                            ? draft.detailsText
                                .split('\n')
                                .map((l) => l.trim())
                                .filter(Boolean)
                            : entry.details;
                        const wasPushed = Boolean(pushedStoryNodeIds[entry.nodeId]);

                        return (
                          <div
                            key={entry.nodeId}
                            className={`rounded-lg border p-2.5 space-y-2 ${
                              darkMode
                                ? 'bg-slate-900/80 border-slate-700/80'
                                : 'bg-white border-emerald-200/80'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className={`text-[13px] font-semibold truncate ${inkPrimary}`}>
                                  {displayTitle}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 ${
                                    darkMode
                                      ? 'bg-slate-800 text-slate-200 border border-slate-700'
                                      : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {entry.kind}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className={`text-[10.5px] tabular-nums ${inkMuted}`}>
                                  {entry.updatedAt}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isEditingStory) {
                                      setEditingStoryNodeId(null);
                                    } else {
                                      setStorySyncDrafts((prev) => ({
                                        ...prev,
                                        [entry.nodeId]: prev[entry.nodeId] ?? {
                                          title: entry.title,
                                          summary: entry.summary,
                                          detailsText: entry.details.join('\n'),
                                        },
                                      }));
                                      setEditingStoryNodeId(entry.nodeId);
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                                    darkMode
                                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                                  }`}
                                >
                                  <Pencil className="w-2.5 h-2.5" />
                                  <span>{isEditingStory ? 'Close' : 'Edit'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onJumpToStoryNode?.(entry.nodeId)}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                                    darkMode
                                      ? 'bg-indigo-500/15 border-indigo-400/35 text-indigo-200 hover:bg-indigo-500/25'
                                      : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                                  }`}
                                >
                                  <span>Jump to node in Story ↗</span>
                                </button>
                              </div>
                            </div>

                            {isEditingStory ? (
                              <div className="space-y-2 pt-1">
                                <input
                                  type="text"
                                  value={draft?.title ?? entry.title}
                                  onChange={(e) =>
                                    setStorySyncDrafts((prev) => ({
                                      ...prev,
                                      [entry.nodeId]: {
                                        title: e.target.value,
                                        summary: prev[entry.nodeId]?.summary ?? entry.summary,
                                        detailsText:
                                          prev[entry.nodeId]?.detailsText ??
                                          entry.details.join('\n'),
                                      },
                                    }))
                                  }
                                  placeholder="Node title"
                                  className={`w-full rounded-md border px-2 py-1 text-[12.5px] font-semibold outline-none ${
                                    darkMode
                                      ? 'bg-[#0c0f16] border-[#253046] text-slate-100 focus:border-indigo-400'
                                      : 'bg-[#f8f9fb] border-slate-300 text-slate-900 focus:border-indigo-500'
                                  }`}
                                />
                                <textarea
                                  rows={2}
                                  value={draft?.summary ?? entry.summary}
                                  onChange={(e) =>
                                    setStorySyncDrafts((prev) => ({
                                      ...prev,
                                      [entry.nodeId]: {
                                        title: prev[entry.nodeId]?.title ?? entry.title,
                                        summary: e.target.value,
                                        detailsText:
                                          prev[entry.nodeId]?.detailsText ??
                                          entry.details.join('\n'),
                                      },
                                    }))
                                  }
                                  placeholder="Summary synced to Story & Rules..."
                                  className={`w-full rounded-md border px-2 py-1 text-[12px] outline-none resize-none ${
                                    darkMode
                                      ? 'bg-[#0c0f16] border-[#253046] text-slate-100 focus:border-indigo-400'
                                      : 'bg-[#f8f9fb] border-slate-300 text-slate-900 focus:border-indigo-500'
                                  }`}
                                />
                                <textarea
                                  rows={2}
                                  value={draft?.detailsText ?? entry.details.join('\n')}
                                  onChange={(e) =>
                                    setStorySyncDrafts((prev) => ({
                                      ...prev,
                                      [entry.nodeId]: {
                                        title: prev[entry.nodeId]?.title ?? entry.title,
                                        summary: prev[entry.nodeId]?.summary ?? entry.summary,
                                        detailsText: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder="One rule or detail per line..."
                                  className={`w-full rounded-md border px-2 py-1 text-[12px] outline-none resize-none ${
                                    darkMode
                                      ? 'bg-[#0c0f16] border-[#253046] text-slate-100 focus:border-indigo-400'
                                      : 'bg-[#f8f9fb] border-slate-300 text-slate-900 focus:border-indigo-500'
                                  }`}
                                />
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handlePushStorySync(entry)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11.5px] font-semibold transition-colors cursor-pointer"
                                  >
                                    <RefreshCw className="w-3 h-3" />
                                    <span>Push changes to Story</span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                {displaySummary && (
                                  <p className={`text-[12.5px] leading-snug ${inkBody}`}>
                                    {displaySummary}
                                  </p>
                                )}
                                {displayDetails.length > 0 && (
                                  <ul className={`list-disc pl-4 space-y-0.5 text-[12px] ${inkBody}`}>
                                    {displayDetails.map((d, i) => (
                                      <li key={`${entry.nodeId}-d-${i}`}>{d}</li>
                                    ))}
                                  </ul>
                                )}
                                <div className="flex items-center justify-end gap-2 pt-0.5">
                                  <button
                                    type="button"
                                    onClick={() => handlePushStorySync(entry)}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                                      wasPushed
                                        ? 'bg-emerald-600 text-white'
                                        : darkMode
                                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40 hover:bg-emerald-500/30'
                                          : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                                    }`}
                                  >
                                    {wasPushed ? (
                                      <>
                                        <Check className="w-3 h-3" />
                                        <span>Pushed to Story</span>
                                      </>
                                    ) : (
                                      <>
                                        <RefreshCw className="w-3 h-3" />
                                        <span>Push changes to Story</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </>
                            )}
                            {entry.media && entry.media.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {entry.media.map((m) =>
                                  m.kind === 'image' ? (
                                    <button
                                      key={m.id}
                                      type="button"
                                      onClick={() =>
                                        openMediaLightbox({
                                          src: m.src,
                                          title: m.name,
                                          subtitle: displayTitle,
                                        })
                                      }
                                      className="w-16 h-12 rounded-md overflow-hidden border border-black/10 cursor-zoom-in shrink-0"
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
                                      key={m.id}
                                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] max-w-[180px] ${
                                        darkMode
                                          ? 'bg-slate-800 border-slate-700 text-slate-200'
                                          : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                                      }`}
                                    >
                                      <Paperclip className="w-3 h-3 shrink-0 opacity-75" />
                                      <span className="truncate">{m.name}</span>
                                    </span>
                                  )
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Structured Spec / Tuning Table */}
              {section.table && (
                <div id={`${section.id}-table`} className="mt-4 overflow-x-auto scroll-mt-14">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr className={`border-b ${hairline} ${inkSecondary}`}>
                        {section.table.headers.map((header, hIdx) => (
                          <th
                            key={`${section.id}-h-${hIdx}`}
                            className={`py-2 font-medium ${
                              hIdx < section.table!.headers.length - 1 ? 'pr-4' : ''
                            } ${section.table!.alignments[hIdx] === 'right' ? 'text-right' : ''}`}
                          >
                            {header}
                          </th>
                        ))}
                        {isEditing && <th className="py-2 pl-2 w-8" />}
                      </tr>
                    </thead>
                    <tbody
                      className={`divide-y ${darkMode ? 'divide-[#1f2937]' : 'divide-[#f1f3f5]'}`}
                    >
                      {section.table.rows.map((row) => (
                        <tr key={row.id} className={inkBody}>
                          {row.cells.map((cell, cIdx) => {
                            const isRight = section.table!.alignments[cIdx] === 'right';
                            const isStatus = row.statusColumnIndex === cIdx;
                            const isFirst = cIdx === 0;
                            const isPositiveStatus =
                              cell.toLowerCase() === 'locked' ||
                              cell.toLowerCase() === 'approved';

                            return (
                              <td
                                key={`${row.id}-c-${cIdx}`}
                                className={`py-2 ${
                                  cIdx < row.cells.length - 1 ? 'pr-4' : ''
                                } ${isRight ? 'text-right tabular-nums' : ''} ${
                                  isFirst ? `font-medium ${inkPrimary}` : ''
                                }`}
                              >
                                {isEditing ? (
                                  <input
                                    type="text"
                                    value={cell}
                                    onFocus={() => setFocusedSectionId(section.id)}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      updateSection(section.id, (sec) => {
                                        if (!sec.table) return sec;
                                        return {
                                          ...sec,
                                          table: {
                                            ...sec.table,
                                            rows: sec.table.rows.map((r) =>
                                              r.id === row.id
                                                ? {
                                                    ...r,
                                                    cells: r.cells.map((c, idx) =>
                                                      idx === cIdx ? val : c
                                                    ),
                                                  }
                                                : r
                                            ),
                                          },
                                        };
                                      });
                                    }}
                                    className={`w-full min-w-[72px] rounded px-1.5 py-0.5 text-[12.5px] border outline-none ${
                                      isRight ? 'text-right' : 'text-left'
                                    } ${
                                      darkMode
                                        ? 'bg-[#141926] border-[#2d3b55] text-slate-100 focus:border-indigo-400'
                                        : 'bg-white border-slate-300 text-slate-900 focus:border-indigo-500'
                                    }`}
                                  />
                                ) : isStatus ? (
                                  <span className="inline-flex items-center gap-1.5">
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${
                                        isPositiveStatus ? 'bg-[#10b981]' : 'bg-[#d97706]'
                                      }`}
                                    />
                                    <span>{cell}</span>
                                  </span>
                                ) : (
                                  cell
                                )}
                              </td>
                            );
                          })}
                          {isEditing && (
                            <td className="py-2 pl-2 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  updateSection(section.id, (sec) => {
                                    if (!sec.table) return sec;
                                    return {
                                      ...sec,
                                      table: {
                                        ...sec.table,
                                        rows: sec.table.rows.filter((r) => r.id !== row.id),
                                      },
                                    };
                                  })
                                }
                                title="Delete row"
                                aria-label="Delete table row"
                                className={`p-1 rounded cursor-pointer ${
                                  darkMode
                                    ? 'text-slate-300 hover:bg-rose-500/20 hover:text-rose-300'
                                    : 'text-slate-400 hover:bg-rose-50 hover:text-rose-600'
                                }`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {isEditing && (
                    <button
                      type="button"
                      onClick={() => handleAddTableRowToSection(section.id)}
                      className={`mt-2 inline-flex items-center gap-1 px-2 py-1 rounded-md border border-dashed text-[12px] font-medium transition-colors cursor-pointer ${
                        darkMode
                          ? 'border-slate-700 text-slate-300 hover:border-indigo-400 hover:text-white'
                          : 'border-slate-300 text-slate-600 hover:border-indigo-500 hover:text-slate-900'
                      }`}
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add table row</span>
                    </button>
                  )}
                </div>
              )}

              {/* Primary Figure (opens MediaLightbox on click) */}
              {section.figure && (
                <figure id={`${section.id}-figure`} className="mt-4 scroll-mt-14">
                  <button
                    type="button"
                    onClick={() =>
                      openMediaLightbox({
                        src: section.figure!.src,
                        title: section.figure!.title,
                        subtitle: section.figure!.subtitle,
                      })
                    }
                    title="Click to inspect full resolution"
                    className={`block w-full overflow-hidden rounded-lg border cursor-zoom-in transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111827] ${imgFrameRing}`}
                  >
                    <img
                      src={section.figure.src}
                      alt={section.figure.alt}
                      className={`w-full aspect-[16/9] ${
                        section.figure.maxHeightClass || ''
                      } ${
                        section.figure.contain
                          ? 'object-contain bg-[#f8f9fb]'
                          : 'object-cover'
                      } block`}
                    />
                  </button>
                  <figcaption className={`mt-2 text-[13px] ${inkMuted}`}>
                    <span className="[text-wrap:pretty]">{section.figure.caption}</span>
                  </figcaption>
                </figure>
              )}

              {/* User-inserted visual media blocks from WYSIWYG toolbar */}
              {section.insertedMedia && section.insertedMedia.length > 0 && (
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {section.insertedMedia.map((media) => (
                    <div
                      key={media.id}
                      className={`relative rounded-lg border overflow-hidden ${wellBg}`}
                    >
                      {media.previewUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            openMediaLightbox({
                              src: media.previewUrl,
                              title: media.name,
                              subtitle: `${media.size} · Added to ${section.title}`,
                            })
                          }
                          className="block w-full cursor-zoom-in"
                        >
                          <img
                            src={media.previewUrl}
                            alt={media.name}
                            className="w-full h-36 object-cover block"
                          />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            openMediaLightbox({
                              title: media.name,
                              subtitle: `${media.size} · Reference file attached to ${section.title}`,
                              kind: 'file',
                            })
                          }
                          className={`w-full h-24 flex flex-col items-center justify-center gap-1.5 cursor-pointer ${inkSecondary}`}
                        >
                          <Paperclip className="w-5 h-5 opacity-75" />
                          <span className="text-[12px] font-medium px-3 truncate max-w-full">
                            {media.name}
                          </span>
                        </button>
                      )}
                      <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11.5px]">
                        <span className={`truncate font-medium ${inkPrimary}`}>
                          {media.name}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={inkMuted}>{media.size}</span>
                          {isEditing && (
                            <button
                              type="button"
                              onClick={() =>
                                updateSection(section.id, (sec) => ({
                                  ...sec,
                                  insertedMedia: (sec.insertedMedia || []).filter(
                                    (m) => m.id !== media.id
                                  ),
                                }))
                              }
                              aria-label={`Remove ${media.name}`}
                              className="p-0.5 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Real HTML5 Audio Preview row (Emberfall Main Theme) */}
              {section.audio && (
                <div
                  id={`${section.id}-audio`}
                  className={`mt-5 rounded-lg border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 scroll-mt-14 ${wellBg}`}
                >
                  <div className="min-w-0">
                    <div className={`flex items-center gap-2 text-[13px] font-medium ${inkPrimary}`}>
                      {masterMuted ? (
                        <VolumeX className="w-4 h-4 shrink-0 text-slate-400" />
                      ) : (
                        <Volume2 className="w-4 h-4 shrink-0 text-[#374151] dark:text-[#cbd5e1]" />
                      )}
                      <span className="truncate">{section.audio.title}</span>
                    </div>
                    <p className={`mt-0.5 text-[12px] ${inkMuted}`}>
                      {section.audio.subtitle}
                      {masterMuted ? ' · Master audio muted' : ''}
                    </p>
                  </div>
                  <audio
                    ref={audioRef}
                    controls
                    muted={masterMuted}
                    preload="metadata"
                    src={section.audio.src}
                    className={`h-9 shrink-0 ${dockedMode ? 'w-full' : 'w-full sm:w-[270px]'}`}
                  />
                </div>
              )}
                </>
              )}
            </section>
          );
        })}
      </div>
      )}

      {/* Obsidian-style Backlinks ("Referenced in") Footer */}
      {backlinks.length > 0 && (
        <footer className={`mt-8 pt-4 border-t space-y-2 ${hairline}`}>
          <div className={`flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.04em] ${inkMuted}`}>
            <Link2 className="w-3.5 h-3.5 text-indigo-400" />
            <span>Referenced in ({backlinks.length})</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {backlinks.map((refDoc) => (
              <button
                key={refDoc.id}
                type="button"
                onMouseEnter={(e) =>
                  handleLinkHoverStart(refDoc.id, e.currentTarget.getBoundingClientRect())
                }
                onMouseLeave={handleLinkHoverEnd}
                onClick={(e) => {
                  handleLinkHoverEnd();
                  handleOpenDocOrSplit(refDoc.id, { split: e.ctrlKey || e.metaKey });
                }}
                title={`Open ${refDoc.title} · Ctrl+Click for Split View`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                  darkMode
                    ? 'bg-[#141926] border-[#253046] text-slate-200 hover:border-indigo-400/60 hover:text-white'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-900'
                }`}
              >
                <FileText className="w-3 h-3 text-indigo-400 shrink-0" />
                <span>{refDoc.title}</span>
              </button>
            ))}
          </div>
        </footer>
      )}
    </article>
  );

  // T3-Code Style Vertical Jump-Bar / Section Tick Rail on right margin of scroll pane
  const renderJumpRail = () => (
    <nav
      aria-label="Quick section jump rail"
      className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 flex flex-col items-end gap-1.5 py-2 select-none pointer-events-auto"
    >
      {jumpRailTicks.map((tick) => {
        const isActiveSection = activeSectionId === tick.sectionId;
        const isPrimaryActive = isActiveSection && !tick.isSubBlock;
        const isHovered = hoveredTickId === tick.id;

        return (
          <div key={tick.id} className="relative flex items-center justify-end">
            {/* Crisp hover tooltip */}
            {isHovered && (
              <div
                role="tooltip"
                className={`absolute right-8 whitespace-nowrap px-2.5 py-1 rounded-md border text-[11.5px] font-medium shadow-lg pointer-events-none ${
                  darkMode
                    ? 'bg-[#111827] border-[#334155] text-slate-100'
                    : 'bg-[#111827] border-[#1f2937] text-white'
                }`}
              >
                {tick.label}
              </div>
            )}

            <button
              type="button"
              onMouseEnter={() => setHoveredTickId(tick.id)}
              onMouseLeave={() => setHoveredTickId((cur) => (cur === tick.id ? null : cur))}
              onFocus={() => setHoveredTickId(tick.id)}
              onBlur={() => setHoveredTickId((cur) => (cur === tick.id ? null : cur))}
              onClick={() => handleJumpSection(tick.sectionId, tick.targetElId)}
              aria-label={`Jump to ${tick.label}`}
              className="py-1 pl-2 pr-0.5 flex items-center justify-end cursor-pointer group focus:outline-none"
            >
              <span
                className={`block rounded-full transition-colors transition-transform duration-150 ${
                  isPrimaryActive
                    ? darkMode
                      ? 'w-6 h-[3px] bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.7)]'
                      : 'w-6 h-[3px] bg-indigo-600'
                    : tick.isSubBlock
                      ? isActiveSection
                        ? darkMode
                          ? 'w-3 h-[2px] bg-indigo-300/80 group-hover:w-4 group-hover:bg-white'
                          : 'w-3 h-[2px] bg-indigo-400 group-hover:w-4 group-hover:bg-indigo-700'
                        : darkMode
                          ? 'w-2 h-[2px] bg-slate-500/45 group-hover:w-3.5 group-hover:bg-slate-200'
                          : 'w-2 h-[2px] bg-slate-300 group-hover:w-3.5 group-hover:bg-slate-700'
                      : darkMode
                        ? 'w-3.5 h-[2.5px] bg-slate-400/55 group-hover:w-5 group-hover:bg-white'
                        : 'w-3.5 h-[2.5px] bg-slate-400/70 group-hover:w-5 group-hover:bg-slate-900'
                }`}
              />
            </button>
          </div>
        );
      })}
    </nav>
  );

  // T3-Code Style Highlight-to-Cite floating pill + anchored comment popover
  const renderCiteOverlay = () => {
    if (!citeOverlay) return null;

    if (citeOverlay.mode === 'pill') {
      return (
        <div
          ref={citeOverlayRef}
          style={{
            position: 'fixed',
            top: citeOverlay.pillTop,
            left: citeOverlay.pillLeft,
            transform: 'translateX(-50%)',
          }}
          className="z-[70]"
        >
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onClick={handleOpenCitePopover}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#111827] hover:bg-[#1e293b] text-white border border-slate-700/90 shadow-xl text-[12.5px] font-semibold tracking-[-0.01em] cursor-pointer transition-transform active:scale-95"
          >
            <Quote className="w-3.5 h-3.5 text-indigo-400" />
            <span>Cite</span>
          </button>
        </div>
      );
    }

    return (
      <div
        ref={citeOverlayRef}
        role="dialog"
        aria-label="Cite selected Game Bible passage"
        style={{
          position: 'fixed',
          top: citeOverlay.popTop,
          left: citeOverlay.popLeft,
          width: 344,
        }}
        className={`z-[70] rounded-xl border shadow-2xl overflow-hidden ${
          darkMode
            ? 'bg-[#111724] border-[#2d3b55] text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`px-3 py-2 border-b flex items-center justify-between gap-2 ${
            darkMode ? 'bg-[#0f141e] border-[#1f2937]' : 'bg-[#f8f9fb] border-slate-200'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0 text-[12px] font-semibold">
            <Quote className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
            <span className="truncate">Cite · {citeOverlay.sectionLabel}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setCiteOverlay(null);
              setCiteComment('');
              setCiteFiles([]);
            }}
            aria-label="Close citation popover"
            className={`p-1 rounded-md cursor-pointer ${
              darkMode
                ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-3 space-y-2.5">
          {/* Quoted snippet */}
          <div
            className={`px-2.5 py-2 rounded-lg border-l-2 border-indigo-500 text-[12px] italic leading-[1.45] line-clamp-2 ${
              darkMode
                ? 'bg-[#172033]/80 text-slate-200'
                : 'bg-indigo-50/70 text-slate-700'
            }`}
          >
            “{citeOverlay.quote}”
          </div>

          {/* Optional comment textarea */}
          <textarea
            ref={citeTextareaRef}
            rows={2}
            value={citeComment}
            onChange={(e) => setCiteComment(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                handleSaveCitation();
              }
            }}
            placeholder="Add an optional comment..."
            className={`w-full rounded-lg border px-2.5 py-2 text-[12.5px] leading-[1.45] outline-none resize-none transition-colors ${
              darkMode
                ? 'bg-[#0c0f16] border-[#253046] text-slate-100 placeholder:text-slate-400 focus:border-indigo-400'
                : 'bg-[#f8f9fb] border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500'
            }`}
          />

          {/* Mini dropzone / attach button accepting images, videos, GIFs, or files */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setCiteDragOver(true);
            }}
            onDragLeave={() => setCiteDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setCiteDragOver(false);
              handleAddCiteFiles(e.dataTransfer.files);
            }}
            className={`rounded-lg border border-dashed px-2.5 py-2 transition-colors ${
              citeDragOver
                ? 'border-indigo-400 bg-indigo-500/10'
                : darkMode
                  ? 'border-[#2d3b55] bg-[#0c0f16]/70'
                  : 'border-slate-300 bg-[#f8f9fb]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`inline-flex items-center gap-1.5 text-[11.5px] ${inkMuted}`}>
                <Paperclip className="w-3 h-3 shrink-0" />
                <span>Drop images, videos, GIFs, or files</span>
              </span>
              <button
                type="button"
                onClick={() => citeFileInputRef.current?.click()}
                className={`px-2 py-0.5 rounded text-[11px] font-medium shrink-0 cursor-pointer transition-colors ${
                  darkMode
                    ? 'bg-[#1e293b] text-slate-200 hover:bg-[#334155]'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Attach
              </button>
            </div>

            {citeFiles.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {citeFiles.map((file) => (
                  <span
                    key={file.id}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] font-medium ${
                      darkMode
                        ? 'bg-[#172033] border-[#334155] text-sky-300'
                        : 'bg-white border-slate-200 text-blue-700'
                    }`}
                  >
                    {file.previewUrl && (
                      <img
                        src={file.previewUrl}
                        alt={file.name}
                        className="w-3.5 h-3.5 rounded-[2px] object-cover"
                      />
                    )}
                    <span className="max-w-[130px] truncate">{file.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCiteFiles((prev) => prev.filter((f) => f.id !== file.id))
                      }
                      aria-label={`Remove ${file.name}`}
                      className="opacity-70 hover:opacity-100 cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <input
              ref={citeFileInputRef}
              type="file"
              multiple
              accept="image/*,video/*,.gif,.pdf,.txt,.json,.md,.mp3,.wav"
              className="hidden"
              onChange={(e) => {
                handleAddCiteFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {/* Actions: Cancel + bright Save */}
          <div className="flex items-center justify-end gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                setCiteOverlay(null);
                setCiteComment('');
                setCiteFiles([]);
              }}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                darkMode
                  ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveCitation}
              className="px-3.5 py-1.5 rounded-lg text-[12px] font-semibold bg-indigo-500 hover:bg-indigo-400 text-white shadow-xs transition-colors cursor-pointer"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    );
  };

  // 300ms Hover Preview Card for [[WikiLinks]] & Backlinks
  const renderLinkPreviewCard = () => {
    if (!linkPreview) return null;
    const targetDoc = vaultDocs.find((d) => d.id === linkPreview.docId);
    if (!targetDoc) return null;
    const rawExcerpt = stripHtmlAndWiki(targetDoc.sections[0]?.summary || '');
    const excerpt =
      rawExcerpt.length > 160 ? `${rawExcerpt.slice(0, 157).trimEnd()}…` : rawExcerpt;
    return (
      <div
        role="tooltip"
        style={{ left: linkPreview.x, top: linkPreview.y }}
        className={`fixed z-[80] w-[304px] rounded-xl border p-3 shadow-2xl pointer-events-none space-y-2 ${
          darkMode
            ? 'bg-[#111724] border-[#2d3b55] text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className={`text-[13px] font-semibold leading-tight truncate ${inkPrimary}`}>
              {targetDoc.title}
            </div>
            <div className={`text-[10.5px] truncate ${inkMuted}`}>{targetDoc.fileName}</div>
          </div>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 border ${
              targetDoc.properties.status === 'Locked'
                ? darkMode
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : targetDoc.properties.status === 'Review'
                  ? darkMode
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                  : darkMode
                    ? 'bg-slate-800 text-slate-300 border-slate-700'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            {targetDoc.properties.status}
          </span>
        </div>
        <div className={`flex flex-wrap items-center gap-1.5 text-[10.5px] ${inkMuted}`}>
          <span>{targetDoc.properties.owner}</span>
          <span>·</span>
          <span className="tabular-nums">{targetDoc.properties.version}</span>
          <span>·</span>
          <span>{targetDoc.properties.lastUpdated}</span>
        </div>
        {excerpt && (
          <p className={`text-[12px] leading-snug line-clamp-3 ${inkBody}`}>{excerpt}</p>
        )}
        {!dockedMode && (
          <div className={`pt-1 border-t text-[10.5px] ${hairline} ${inkMuted}`}>
            Click to open · Ctrl+Click for Split View
          </div>
        )}
      </div>
    );
  };

  // /slash Quick Command Menu while editing
  const renderSlashCommandMenu = () => {
    if (!slashMenu || !isEditing || filteredSlashCommands.length === 0) return null;
    return (
      <div
        role="listbox"
        aria-label="Slash commands"
        style={{ left: slashMenu.left, top: slashMenu.top }}
        className={`fixed z-[85] w-[252px] rounded-xl border p-1.5 shadow-2xl space-y-0.5 ${
          darkMode
            ? 'bg-[#111724] border-[#2d3b55] text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className={`px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider ${inkMuted}`}>
          Quick Insert
        </div>
        {filteredSlashCommands.map((cmd, idx) => {
          const active = idx === slashSelectedIdx;
          return (
            <button
              key={cmd.id}
              type="button"
              role="option"
              aria-selected={active}
              onMouseDown={(e) => {
                e.preventDefault();
                handleExecuteSlashCommand(cmd.id);
              }}
              onMouseEnter={() => setSlashSelectedIdx(idx)}
              className={`w-full flex flex-col px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                active
                  ? darkMode
                    ? 'bg-indigo-500/25 text-white'
                    : 'bg-indigo-50 text-indigo-950'
                  : darkMode
                    ? 'text-slate-200 hover:bg-slate-800'
                    : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="text-[12px] font-semibold">{cmd.label}</span>
              <span className={`text-[11px] ${inkMuted}`}>{cmd.desc}</span>
            </button>
          );
        })}
      </div>
    );
  };

  // Global Full-Vault Search Box (used in Sidebar AND Docked Index)
  const renderVaultSearchBox = (compact = false) => (
    <div className="space-y-1.5">
      <div className="relative">
        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        <input
          type="text"
          value={vaultSearchQuery}
          onChange={(e) => setVaultSearchQuery(e.target.value)}
          placeholder="Search all vault docs..."
          aria-label="Search Game Bible vault"
          className={`w-full ${compact ? 'h-7 text-[11.5px]' : 'h-8 text-[12px]'} pl-7 pr-7 rounded-lg border outline-none transition-colors ${
            darkMode
              ? 'bg-[#0c0f16] border-[#253046] text-slate-100 placeholder:text-slate-400 focus:border-indigo-400'
              : 'bg-white border-[#e5e7eb] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
          }`}
        />
        {vaultSearchQuery && (
          <button
            type="button"
            onClick={() => setVaultSearchQuery('')}
            aria-label="Clear vault search"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {vaultSearchQuery.trim().length > 0 && (
        <div
          className={`rounded-lg border max-h-[200px] overflow-y-auto divide-y ${
            darkMode
              ? 'bg-[#0c0f16] border-[#253046] divide-[#1f2937]'
              : 'bg-white border-slate-200 divide-slate-100'
          }`}
        >
          {vaultSearchResults.length === 0 ? (
            <div className={`px-2.5 py-2 text-[11.5px] ${inkMuted}`}>
              No matches for “{vaultSearchQuery.trim()}”
            </div>
          ) : (
            vaultSearchResults.map((res) => (
              <button
                key={res.id}
                type="button"
                onClick={() => handleSelectSearchResult(res)}
                className={`w-full px-2.5 py-2 text-left space-y-0.5 transition-colors cursor-pointer ${
                  darkMode ? 'hover:bg-slate-800/80' : 'hover:bg-indigo-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className={`text-[11.5px] font-semibold truncate ${inkPrimary}`}>
                    {res.docTitle}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-medium shrink-0 ${
                      darkMode ? 'bg-slate-800 text-indigo-300' : 'bg-indigo-50 text-indigo-700'
                    }`}
                  >
                    {res.matchSource}
                  </span>
                </div>
                <div className={`text-[10.5px] truncate ${inkSecondary}`}>{res.sectionTitle}</div>
                <div className={`text-[11px] line-clamp-2 ${inkMuted}`}>{res.snippet}</div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );

  // Secondary Split View Pane (full-page mode only)
  const renderSplitViewPane = () => {
    if (dockedMode || !splitDocId || viewMode !== 'doc') return null;
    const secondaryDoc = vaultDocs.find((d) => d.id === splitDocId) ?? vaultDocs[0];
    if (!secondaryDoc) return null;

    return (
      <div
        aria-label="Split view reference document"
        className={`${
          splitAxis === 'down'
            ? 'w-full h-[44%] min-h-[210px] border-t'
            : 'w-[44%] min-w-[280px] max-w-[560px] h-full border-l'
        } shrink-0 flex flex-col overflow-hidden ${docBg} ${hairline}`}
      >
        <div
          className={`shrink-0 px-3.5 py-2.5 border-b flex items-center justify-between gap-2 ${sidebarBg}`}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {splitAxis === 'down' ? (
              <Rows2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            ) : (
              <Columns2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            )}
            <select
              aria-label="Split view document"
              value={secondaryDoc.id}
              onChange={(e) => setSplitDocId(e.target.value)}
              className={`h-7 px-2 rounded-md border text-[12px] font-semibold min-w-0 flex-1 outline-none cursor-pointer dark:bg-slate-900 dark:text-slate-100 ${
                darkMode
                  ? 'bg-[#222222] border-[#353535] text-slate-100'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              {vaultDocs.map((d) => (
                <option
                  key={d.id}
                  value={d.id}
                  className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                >
                  {d.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setSplitPaneMode((m) => (m === 'preview' ? 'markdown' : 'preview'))}
              title="Toggle Markdown source / Preview in this split pane"
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                splitPaneMode === 'markdown'
                  ? 'bg-indigo-500/20 text-indigo-300'
                  : darkMode
                  ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                  : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              {splitPaneMode === 'markdown' ? 'Preview' : '</> MD'}
            </button>
            <button
              type="button"
              onClick={() => setSplitAxis((a) => (a === 'right' ? 'down' : 'right'))}
              title={splitAxis === 'right' ? 'Stack pane below' : 'Dock pane to right'}
              className={`p-1 rounded-md transition-colors cursor-pointer ${
                darkMode
                  ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                  : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              {splitAxis === 'right' ? <Rows2 className="w-3.5 h-3.5" /> : <Columns2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                const prevPrimary = activeDoc.id;
                handleOpenDoc(secondaryDoc.id);
                setSplitDocId(prevPrimary);
              }}
              title="Swap with primary document"
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                darkMode
                  ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                  : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              Swap
            </button>
            <button
              type="button"
              onClick={() => setSplitDocId(null)}
              aria-label="Close split view"
              title="Close split view"
              className={`p-1 rounded-md transition-colors cursor-pointer ${
                darkMode
                  ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                  : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-5">
          {splitPaneMode === 'markdown' ? (
            <pre
              className={`text-[12px] font-mono-code whitespace-pre-wrap leading-relaxed rounded-lg border p-3.5 ${wellBg} ${inkBody}`}
            >
              {serializeDocToMarkdown(secondaryDoc)}
            </pre>
          ) : (
          <>
          <div className={`pb-3 border-b ${hairline}`}>
            <div className={`text-[11px] font-medium ${inkMuted}`}>{secondaryDoc.fileName}</div>
            <h2 className={`mt-0.5 text-[20px] font-semibold tracking-[-0.02em] ${inkPrimary}`}>
              {secondaryDoc.title}
            </h2>
            <div className={`mt-2 flex flex-wrap items-center gap-1.5 text-[11px] ${inkMuted}`}>
              <span className={`px-1.5 py-0.5 rounded border ${wellBg}`}>
                {secondaryDoc.properties.status}
              </span>
              <span className={`px-1.5 py-0.5 rounded border ${wellBg}`}>
                {secondaryDoc.properties.owner}
              </span>
              <span className={`px-1.5 py-0.5 rounded border tabular-nums ${wellBg}`}>
                {secondaryDoc.properties.version}
              </span>
            </div>
          </div>

          {secondaryDoc.sections.map((sec) => (
            <div key={sec.id} className={`pb-4 border-b last:border-b-0 space-y-2.5 ${hairline}`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className={`text-[15px] font-semibold ${inkPrimary}`}>{sec.title}</h3>
                {originBadge(sec.origin)}
              </div>
              <p className={`text-[13.5px] leading-[1.6] ${inkBody}`}>
                {renderWikiLinkedContent(
                  sanitizeInlineHtml(sec.summary),
                  wikiDocRefs,
                  handleOpenDocOrSplit,
                  darkMode,
                  handleLinkHoverStart,
                  handleLinkHoverEnd,
                  handleCreateGhostDoc
                )}
              </p>
              {sec.callouts && sec.callouts.length > 0 && (
                <div className="space-y-2">
                  {sec.callouts.map((co) => (
                    <div
                      key={co.id}
                      className={`rounded-lg border px-3 py-2 text-[12px] ${
                        co.kind === 'locked-rule'
                          ? darkMode
                            ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-100'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                          : co.kind === 'open-question'
                            ? darkMode
                              ? 'bg-indigo-950/35 border-indigo-400/40 text-indigo-100'
                              : 'bg-indigo-50 border-indigo-200 text-indigo-950'
                            : darkMode
                              ? 'bg-amber-950/30 border-amber-500/40 text-amber-100'
                              : 'bg-amber-50 border-amber-200 text-amber-950'
                      }`}
                    >
                      <div className="font-semibold">{co.title}</div>
                      <div className="mt-0.5 opacity-90">{co.text}</div>
                    </div>
                  ))}
                </div>
              )}
              {sec.bullets && sec.bullets.length > 0 && (
                <ul className={`list-disc pl-5 space-y-1 text-[13px] ${inkBody}`}>
                  {sec.bullets.map((b) => (
                    <li key={b.id}>
                      {b.lead && <strong className={`font-medium ${inkPrimary}`}>{b.lead} </strong>}
                      {stripHtmlAndWiki(b.text)}
                    </li>
                  ))}
                </ul>
              )}
              {sec.figure && (
                <button
                  type="button"
                  onClick={() =>
                    openMediaLightbox({
                      src: sec.figure!.src,
                      title: sec.figure!.title,
                      subtitle: sec.figure!.subtitle,
                    })
                  }
                  className={`block w-full overflow-hidden rounded-lg border cursor-zoom-in ${imgFrameRing}`}
                >
                  <img
                    src={sec.figure.src}
                    alt={sec.figure.alt}
                    className="w-full h-36 object-cover block"
                  />
                </button>
              )}
            </div>
          ))}
          </>
          )}
        </div>
      </div>
    );
  };

  // Context Menu items for sidebar docs, content sections, and concept map nodes
  const contextMenuMeta = useMemo<{ title: string; items: ContextMenuItem[] }>(() => {
    const target = contextMenu.state.target;
    if (!target) return { title: '', items: [] };

    const targetDoc = vaultDocs.find((d) => d.id === target.docId);
    if (!targetDoc) return { title: '', items: [] };

    if (target.kind === 'section') {
      const targetSection = targetDoc.sections.find((s) => s.id === target.sectionId);
      if (!targetSection) return { title: '', items: [] };
      const items: ContextMenuItem[] = [
        {
          id: 'rename-sec',
          label: 'Rename Section',
          icon: <Pencil className="w-3.5 h-3.5" />,
          onSelect: () => {
            setIsEditing(true);
            setFocusedSectionId(targetSection.id);
            setCollapsedSectionIds((prev) => ({ ...prev, [targetSection.id]: false }));
          },
        },
        {
          id: 'dup-sec',
          label: 'Duplicate Section',
          icon: <Copy className="w-3.5 h-3.5" />,
          onSelect: () => handleDuplicateSection(targetDoc.id, targetSection.id),
        },
        ...(!dockedMode
          ? [
              {
                id: 'split-sec',
                label: 'Open in Split View',
                icon: <Columns2 className="w-3.5 h-3.5" />,
                onSelect: () => {
                  setSplitDocId(targetDoc.id);
                  setViewMode('doc');
                },
              },
            ]
          : []),
        {
          id: 'copy-sec-link',
          label: 'Copy Link',
          icon: <Link2 className="w-3.5 h-3.5" />,
          onSelect: () => handleCopyWikiLink(`${targetDoc.title}#${targetSection.title}`),
        },
        {
          id: 'queue-sec-note',
          label: 'Queue Note',
          icon: <MessageSquarePlus className="w-3.5 h-3.5" />,
          onSelect: () => handleQueueContextNote(targetDoc, targetSection),
        },
        {
          id: 'delete-sec',
          label: 'Delete Section',
          icon: <Trash2 className="w-3.5 h-3.5" />,
          danger: true,
          dividerBefore: true,
          disabled: targetDoc.sections.length <= 1,
          onSelect: () => handleDeleteSection(targetDoc.id, targetSection.id),
        },
      ];
      return { title: targetSection.title, items };
    }

    const items: ContextMenuItem[] = [
      {
        id: 'rename-doc',
        label: 'Rename (F2)',
        shortcut: 'F2',
        icon: <Pencil className="w-3.5 h-3.5" />,
        onSelect: () => {
          setRenamingDocId(targetDoc.id);
          setRenamingDocDraft(targetDoc.title);
          if (dockedMode) setDockedIndexOpen(true);
        },
      },
      {
        id: 'dup-doc',
        label: 'Duplicate',
        icon: <Copy className="w-3.5 h-3.5" />,
        onSelect: () => handleDuplicateDoc(targetDoc.id),
      },
      ...(!dockedMode
        ? [
            {
              id: 'split-doc',
              label: 'Open in Split View',
              icon: <Columns2 className="w-3.5 h-3.5" />,
              onSelect: () => {
                setSplitDocId(targetDoc.id);
                setViewMode('doc');
              },
            },
          ]
        : []),
      {
        id: 'copy-doc-link',
        label: 'Copy Link',
        icon: <Link2 className="w-3.5 h-3.5" />,
        onSelect: () => handleCopyWikiLink(targetDoc.title),
      },
      {
        id: 'queue-doc-note',
        label: 'Queue Note',
        icon: <MessageSquarePlus className="w-3.5 h-3.5" />,
        onSelect: () => handleQueueContextNote(targetDoc),
      },
      {
        id: 'delete-doc',
        label: 'Delete',
        icon: <Trash2 className="w-3.5 h-3.5" />,
        danger: true,
        dividerBefore: true,
        disabled: vaultDocs.length <= 1,
        onSelect: () => handleDeleteDoc(targetDoc.id),
      },
    ];
    return { title: targetDoc.title, items };
  }, [
    contextMenu.state.target,
    vaultDocs,
    dockedMode,
    handleDuplicateSection,
    handleCopyWikiLink,
    handleQueueContextNote,
    handleDeleteSection,
    handleDuplicateDoc,
    handleDeleteDoc,
  ]);

  const renderSharedOverlays = () => (
    <>
      {renderCiteOverlay()}
      {renderLinkPreviewCard()}
      {renderSlashCommandMenu()}
      <StudioContextMenu
        open={contextMenu.state.open}
        x={contextMenu.state.x}
        y={contextMenu.state.y}
        items={contextMenuMeta.items}
        title={contextMenuMeta.title}
        onClose={contextMenu.closeMenu}
        darkMode={darkMode}
      />
      {copyToast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[95] px-3 py-1.5 rounded-lg border text-[12px] font-medium shadow-xl ${
            darkMode
              ? 'bg-slate-900 border-slate-700 text-slate-100'
              : 'bg-[#111827] border-slate-800 text-white'
          }`}
        >
          {copyToast}
        </div>
      )}
    </>
  );

  // =========================================================================
  // MODE A: Dockable Slide-Over Drawer Mode (dockedMode === true)
  // =========================================================================
  if (dockedMode) {
    return (
      <div className={`relative flex flex-col h-full w-full min-w-0 overflow-hidden ${docBg}`}>
        {/* Compact Docked Header */}
        <header
          className={`shrink-0 px-3.5 py-2.5 border-b flex items-center justify-between gap-2 ${sidebarBg}`}
        >
          <div className={`flex items-center gap-2 min-w-0 text-[13px] font-semibold ${inkPrimary}`}>
            <FileText className="w-4 h-4 shrink-0 text-indigo-400" />
            <span className="truncate">
              Game Bible ·{' '}
              {activeProject?.name ||
                (activeGame === 'last-lantern' ? 'The Last Lantern' : 'Space Hoops')}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {renderViewModeToggle(true)}
            <button
              type="button"
              onClick={() => setDockedIndexOpen((v) => !v)}
              title="Browse vault docs and page sections"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11.5px] font-medium transition-colors cursor-pointer ${
                dockedIndexOpen
                  ? darkMode
                    ? 'bg-indigo-500/20 border-indigo-400/45 text-indigo-200'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                  : darkMode
                    ? 'bg-[#141926] border-[#253046] text-slate-200 hover:bg-[#1e293b]'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ListTree className="w-3 h-3" />
              <span>Index</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCiteOverlay(null);
                setIsEditing((v) => !v);
              }}
              title={isEditing ? 'Done editing' : 'Edit Game Bible'}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11.5px] font-medium transition-colors cursor-pointer ${
                isEditing
                  ? darkMode
                    ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                    : 'bg-emerald-600 border-emerald-600 text-white'
                  : darkMode
                    ? 'bg-[#141926] border-[#253046] text-slate-200 hover:bg-[#1e293b]'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {isEditing ? <Check className="w-3 h-3" /> : <Pencil className="w-3 h-3" />}
              <span>{isEditing ? 'Done' : 'Edit'}</span>
            </button>

            {onExpandFullPage && (
              <button
                type="button"
                onClick={onExpandFullPage}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11.5px] font-medium transition-colors cursor-pointer ${
                  darkMode
                    ? 'bg-[#141926] border-[#253046] text-slate-200 hover:bg-[#1e293b] hover:text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                }`}
              >
                <span>Full Page ↗</span>
                <Maximize2 className="w-3 h-3 opacity-75" />
              </button>
            )}

            {onCloseDocked && (
              <button
                type="button"
                onClick={onCloseDocked}
                aria-label="Close Game Bible drawer"
                title="Close Game Bible"
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  darkMode
                    ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                    : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* Compact Multi-Doc Vault Pill Strip */}
        <div
          className={`shrink-0 px-3 py-1.5 border-b flex items-center gap-1 overflow-x-auto ${hairline} ${
            darkMode ? 'bg-[#0f141e]/80' : 'bg-[#f8f9fb]'
          }`}
        >
          {vaultDocs.map((doc) => {
            const active = doc.id === activeDoc.id;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => handleOpenDoc(doc.id)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? darkMode
                      ? 'bg-indigo-500/25 text-white border border-indigo-400/45'
                      : 'bg-white text-[#111827] border border-slate-300 shadow-2xs'
                    : darkMode
                      ? 'text-slate-300 hover:bg-white/5 border border-transparent'
                      : 'text-slate-600 hover:bg-white/80 border border-transparent'
                }`}
              >
                <FileText className="w-2.5 h-2.5 opacity-70" />
                <span>{doc.title}</span>
              </button>
            );
          })}
        </div>

        {/* Toggleable Docked Vault & Outline Index */}
        {dockedIndexOpen && (
          <div
            className={`shrink-0 border-b px-3.5 py-2.5 space-y-2.5 max-h-[300px] overflow-y-auto ${hairline} ${
              darkMode ? 'bg-[#111724]' : 'bg-[#fafbfc]'
            }`}
          >
            {renderVaultSearchBox(true)}

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className={`text-[10px] font-semibold uppercase tracking-wider ${inkMuted}`}>
                  Vault Docs ({vaultDocs.length})
                </span>
                <button
                  type="button"
                  onClick={() => setCreatingDoc((v) => !v)}
                  className={`inline-flex items-center gap-0.5 text-[10.5px] font-medium cursor-pointer ${
                    darkMode ? 'text-indigo-300 hover:text-indigo-200' : 'text-indigo-600 hover:text-indigo-800'
                  }`}
                >
                  <Plus className="w-3 h-3" />
                  <span>New Doc</span>
                </button>
              </div>
              {creatingDoc && (
                <div className="flex items-center gap-1 pt-0.5">
                  <input
                    type="text"
                    autoFocus
                    value={newDocTitle}
                    onChange={(e) => setNewDocTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreateNewDoc();
                      if (e.key === 'Escape') setCreatingDoc(false);
                    }}
                    placeholder="Doc title..."
                    className={`flex-1 min-w-0 h-7 px-2 rounded border text-[11.5px] outline-none ${
                      darkMode
                        ? 'bg-[#0c0f16] border-[#253046] text-white'
                        : 'bg-white border-slate-300 text-slate-900'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={handleCreateNewDoc}
                    className="h-7 px-2 rounded bg-indigo-500 text-white text-[11px] font-medium cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 gap-0.5">
                {vaultDocs.map((doc) =>
                  renamingDocId === doc.id ? (
                    <div key={doc.id} className="flex items-center gap-1 px-1 py-0.5">
                      <input
                        type="text"
                        autoFocus
                        value={renamingDocDraft}
                        onChange={(e) => setRenamingDocDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleCommitRenameDoc(doc.id);
                          if (e.key === 'Escape') setRenamingDocId(null);
                        }}
                        onBlur={() => handleCommitRenameDoc(doc.id)}
                        className={`flex-1 min-w-0 h-7 px-2 rounded border text-[12px] outline-none ${
                          darkMode
                            ? 'bg-[#0c0f16] border-indigo-400 text-white'
                            : 'bg-white border-indigo-500 text-slate-900'
                        }`}
                      />
                    </div>
                  ) : (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => handleOpenDoc(doc.id)}
                      onContextMenu={(e) =>
                        contextMenu.openMenu(e, { kind: 'doc', docId: doc.id })
                      }
                      className={`w-full flex items-center justify-between px-2 py-1 rounded text-left text-[12px] cursor-pointer ${
                        doc.id === activeDoc.id
                          ? darkMode
                            ? 'bg-indigo-500/20 text-white font-medium'
                            : 'bg-indigo-50 text-indigo-800 font-medium'
                          : darkMode
                            ? 'text-slate-300 hover:bg-white/5'
                            : 'text-slate-600 hover:bg-slate-200/60'
                      }`}
                    >
                      <span className="truncate">{doc.title}</span>
                      <span className={`text-[10px] shrink-0 ${inkMuted}`}>{doc.fileName}</span>
                    </button>
                  )
                )}
              </div>
            </div>

            <div className={`pt-2 border-t space-y-1 ${hairline}`}>
              <div className={`text-[10px] font-semibold uppercase tracking-wider ${inkMuted}`}>
                On This Page
              </div>
              {sections.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    handleJumpSection(item.id);
                    setDockedIndexOpen(false);
                  }}
                  className={`w-full text-left px-2 py-1 rounded text-[11.5px] cursor-pointer ${
                    activeSectionId === item.id
                      ? darkMode
                        ? 'bg-white/10 text-white font-medium'
                        : 'bg-slate-200/80 text-slate-900 font-medium'
                      : darkMode
                        ? 'text-slate-300 hover:bg-white/5'
                        : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {item.title}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Scrollable Document + Vertical Jump-Bar */}
        <div className="relative flex-1 min-h-0 flex overflow-hidden">
          <main
            ref={scrollContainerRef}
            className={`flex-1 min-w-0 h-full overflow-y-auto overscroll-contain scroll-pt-4 ${docBg}`}
          >
            {renderFormattingToolbar()}
            {renderDocumentArticle()}
          </main>
          {viewMode === 'doc' && renderJumpRail()}
        </div>

        {/* Collapsible Bottom AI Direction Dock (Minimized by default for clean reading!) */}
        {!dockedChatOpen ? (
          <button
            type="button"
            onClick={() => setDockedChatOpen(true)}
            className={`shrink-0 border-t px-3.5 py-2 flex items-center justify-between gap-2 text-[12px] transition-colors cursor-pointer ${panelBg} ${
              darkMode ? 'hover:bg-[#161c2c]' : 'hover:bg-slate-100'
            }`}
          >
            <span className={`inline-flex items-center gap-1.5 font-medium ${inkPrimary}`}>
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
              <span>AI Direction</span>
              {citations.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500 text-white leading-none tabular-nums">
                  {citations.length} cited
                </span>
              )}
            </span>
            <span className={`inline-flex items-center gap-1 text-[11px] ${inkMuted}`}>
              <span>Open chat or highlight to cite</span>
              <ChevronUp className="w-3.5 h-3.5" />
            </span>
          </button>
        ) : (
        <form
          onSubmit={handleQueueDirection}
          className={`shrink-0 border-t px-3.5 py-2.5 space-y-2 ${panelBg}`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <select
                aria-label="Target Game Bible section"
                value={noteSectionId}
                onChange={(e) => setNoteSectionId(e.target.value)}
                className={`h-7 px-2 rounded-md border text-[11.5px] font-medium max-w-[180px] outline-none cursor-pointer dark:bg-slate-900 dark:text-slate-100 ${
                  darkMode
                    ? 'bg-slate-900 border-[#253046] text-slate-100'
                    : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                {sections.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {item.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => panelFileInputRef.current?.click()}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium cursor-pointer transition-colors ${
                  darkMode
                    ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                <Paperclip className="w-3 h-3" />
                <span>Attach</span>
              </button>
              <button
                type="button"
                onClick={() => setDockedChatOpen(false)}
                title="Minimize AI Direction chat"
                aria-label="Minimize AI Direction chat"
                className={`inline-flex items-center gap-0.5 px-1.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                  darkMode
                    ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                    : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {renderCitationChips(true)}

          <InlineMediaPrompt
            key={`docked-prompt-${promptResetKey}`}
            segments={promptSegments}
            onChangeSegments={setPromptSegments}
            onDropFiles={handleDropPanelFiles}
            darkMode={darkMode}
            minHeightClass="min-h-[64px]"
            placeholder="Highlight text above to cite, or type AI direction — drop images, videos, GIFs, or files..."
          />

          <button
            type="submit"
            disabled={!canSubmitDirection}
            className={`w-full h-8 px-3 rounded-lg text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              darkMode
                ? 'bg-indigo-500 text-white hover:bg-indigo-400'
                : 'bg-[#111827] text-white hover:bg-[#1f2937]'
            }`}
          >
            {noteSubmitted ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Queued for AI</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Add to Review Queue</span>
              </>
            )}
          </button>

          <input
            ref={panelFileInputRef}
            type="file"
            multiple
            accept="image/*,video/*,.gif,.pdf,.txt,.json,.md,.mp3,.wav"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) handleDropPanelFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </form>
        )}

        {renderSharedOverlays()}
      </div>
    );
  }

  // =========================================================================
  // MODE B: Full-Page Resizable 3-Pane Layout (TOC | Document + Tick Rail | AI Direction Panel)
  // =========================================================================
  return (
    <div className={`relative flex h-full w-full min-w-0 overflow-hidden ${docBg}`}>
      {/* PANE 1: Left Collapsible & Horizontally Resizable Table of Contents */}
      {!tocCollapsed && (
        <>
          <aside
            aria-label="Game Bible table of contents"
            style={{ width: tocWidth }}
            className={`shrink-0 h-full border-r flex flex-col justify-between px-3.5 py-5 overflow-y-auto overscroll-contain ${sidebarBg}`}
          >
            <div className="min-w-0">
              {/* File header + Collapse button */}
              <div className="px-2 pb-4">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`flex items-center gap-2 text-[13px] font-semibold min-w-0 ${inkPrimary}`}
                  >
                    <FileText className="w-4 h-4 shrink-0 opacity-75" />
                    <span className="truncate">Game Bible</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTocCollapsed(true)}
                    title="Collapse table of contents"
                    aria-label="Collapse table of contents"
                    className={`p-1 rounded-md transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#111827] ${
                      darkMode
                        ? 'text-slate-300 hover:text-white hover:bg-white/10'
                        : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#eceef2]'
                    }`}
                  >
                    <PanelLeftClose className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className={`mt-1.5 flex items-center gap-1.5 text-[12px] ${inkMuted}`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] shrink-0" />
                  <span className="truncate">
                    {hasBibleEdits
                      ? `Synced · docs/game-bible/${activeDoc.fileName}`
                      : 'Synced from Canvas'}
                  </span>
                </div>
              </div>

              <div className={`border-t mb-3 ${hairline}`} />

              {/* Global Full-Vault Search */}
              <div className="mb-3.5">{renderVaultSearchBox(false)}</div>

              {/* Obsidian-style Vault Documents List */}
              <div className="mb-4 space-y-1">
                <div className="flex items-center justify-between px-2 pb-1">
                  <span className={`text-[10.5px] font-semibold uppercase tracking-[0.06em] ${inkMuted}`}>
                    Vault Docs ({vaultDocs.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreatingDoc((v) => !v)}
                    title="Create a new Game Bible document"
                    className={`inline-flex items-center gap-0.5 text-[11px] font-medium cursor-pointer ${
                      darkMode ? 'text-indigo-300 hover:text-indigo-200' : 'text-indigo-600 hover:text-indigo-800'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>New</span>
                  </button>
                </div>

                {creatingDoc && (
                  <div className="px-1 pb-1.5 flex items-center gap-1">
                    <input
                      type="text"
                      autoFocus
                      value={newDocTitle}
                      onChange={(e) => setNewDocTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCreateNewDoc();
                        if (e.key === 'Escape') setCreatingDoc(false);
                      }}
                      placeholder="Doc title..."
                      className={`flex-1 min-w-0 h-7 px-2 rounded border text-[12px] outline-none ${
                        darkMode
                          ? 'bg-[#0c0f16] border-[#253046] text-white'
                          : 'bg-white border-slate-300 text-slate-900'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={handleCreateNewDoc}
                      className="h-7 px-2 rounded bg-indigo-500 text-white text-[11px] font-medium cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                )}

                {allVaultTags.length > 0 && (
                  <div className="px-1.5 pb-1 flex flex-wrap items-center gap-1">
                    {allVaultTags.map((tag) => {
                      const active = selectedTagFilter === tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setSelectedTagFilter((cur) => (cur === tag ? null : tag))}
                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium cursor-pointer transition-colors ${
                            active
                              ? 'bg-indigo-500 text-white'
                              : darkMode
                              ? 'bg-[#222222] text-slate-300 hover:bg-[#303030]'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          <Tag className="w-2.5 h-2.5" />
                          <span>{tag}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <nav aria-label="Vault documents" className="space-y-0.5">
                  {vaultDocs
                    .filter((d) => !selectedTagFilter || (d.tags ?? ['Core']).includes(selectedTagFilter))
                    .map((doc) => {
                    const isDocActive = doc.id === activeDoc.id;
                    const isChild = Boolean(doc.parentId);
                    if (renamingDocId === doc.id) {
                      return (
                        <div key={doc.id} className="px-1 py-0.5">
                          <input
                            type="text"
                            autoFocus
                            value={renamingDocDraft}
                            onChange={(e) => setRenamingDocDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleCommitRenameDoc(doc.id);
                              if (e.key === 'Escape') setRenamingDocId(null);
                            }}
                            onBlur={() => handleCommitRenameDoc(doc.id)}
                            className={`w-full h-7 px-2 rounded border text-[12px] outline-none ${
                              darkMode
                                ? 'bg-[#161616] border-indigo-400 text-white'
                                : 'bg-white border-indigo-500 text-slate-900'
                            }`}
                          />
                        </div>
                      );
                    }
                    return (
                      <div key={doc.id} className={`group/doc flex items-center gap-0.5 ${isChild ? 'pl-4' : ''}`}>
                        <button
                          type="button"
                          draggable={!dockedMode}
                          onDragStart={(e) => {
                            setDraggingDocTab({ docId: doc.id });
                            e.dataTransfer.setData('application/x-bible-doc', JSON.stringify({ docId: doc.id }));
                            startStudioLinkDrag(e, {
                              tab: 'bible',
                              id: doc.id,
                              label: doc.title,
                            });
                          }}
                          onDragEnd={() => {
                            setDraggingDocTab(null);
                            setDropHint(null);
                          }}
                          onClick={(e) =>
                            handleOpenDocOrSplit(doc.id, { split: e.ctrlKey || e.metaKey })
                          }
                          onContextMenu={(e) =>
                            contextMenu.openMenu(e, { kind: 'doc', docId: doc.id })
                          }
                          title="Click to open · Drag onto editor center for tab or edge to split · Drag to Canvas tab to link · F2 to rename"
                          className={`flex-1 min-w-0 flex items-center gap-2 text-left px-2.5 py-1.5 rounded-md text-[12.5px] transition-colors cursor-pointer ${
                            isDocActive
                              ? darkMode
                                ? 'bg-indigo-500/20 text-white font-semibold'
                                : 'bg-indigo-50 text-indigo-800 font-semibold'
                              : darkMode
                                ? 'text-slate-300 hover:text-white hover:bg-white/5'
                                : 'text-[#4b5563] hover:text-[#111827] hover:bg-[#eff1f5]'
                          }`}
                        >
                          <FileText className="w-3.5 h-3.5 shrink-0 opacity-75" />
                          <span className="truncate">{doc.title}</span>
                          {doc.humanOnly && (
                            <span title="Human only (hidden from AI)" className="shrink-0 text-amber-400">
                              <EyeOff className="w-3 h-3" />
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setParentIdForNewDoc(doc.id);
                            setCreatingDoc(true);
                          }}
                          title={`Add sub-page under ${doc.title}`}
                          aria-label={`Add sub-page under ${doc.title}`}
                          className={`opacity-0 group-hover/doc:opacity-100 focus:opacity-100 p-1 rounded cursor-pointer transition-opacity ${
                            darkMode ? 'text-slate-400 hover:bg-white/10 hover:text-white' : 'text-slate-500 hover:bg-slate-200'
                          }`}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </nav>
              </div>

              <div className={`border-t mb-3 ${hairline}`} />

              <div className={`px-2 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] ${inkMuted}`}>
                On This Page
              </div>

              {/* Document outline links */}
              <nav aria-label="Document sections" className="space-y-0.5">
                {sections.map((item) => {
                  const isActive = activeSectionId === item.id;
                  const isEdited = editedSectionIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleJumpSection(item.id)}
                      aria-current={isActive ? 'location' : undefined}
                      className={`w-full flex items-center justify-between gap-1.5 text-left px-2.5 py-1.5 rounded-md text-[13px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#111827] ${
                        isActive
                          ? darkMode
                            ? 'bg-[#1e293b] text-[#f8fafc] font-medium'
                            : 'bg-[#eceef2] text-[#111827] font-medium'
                          : darkMode
                            ? 'text-slate-300 hover:text-[#f1f5f9] hover:bg-white/5'
                            : 'text-[#4b5563] hover:text-[#111827] hover:bg-[#eff1f5]'
                      }`}
                    >
                      <span className="truncate">{item.title}</span>
                      {isEdited && (
                        <span
                          title={`Edited & synced to docs/game-bible/${activeDoc.fileName}`}
                          className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                        />
                      )}
                    </button>
                  );
                })}
              </nav>

              <div className={`border-t my-4 ${hairline}`} />

              {/* 1-click Open Ideas Canvas link */}
              <button
                type="button"
                onClick={() => onJumpToCanvasNode(sections[0]?.linkedNodeId || 'n-human-1')}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-md text-[13px] font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#111827] ${
                  darkMode
                    ? 'text-[#cbd5e1] hover:bg-white/5 hover:text-white'
                    : 'text-[#111827] hover:bg-[#eceef2]'
                }`}
              >
                <span className="truncate">Open Ideas Canvas</span>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-70 shrink-0" />
              </button>
            </div>

            {/* Quiet footer metadata */}
            <div className={`pt-4 border-t px-2 text-[12px] leading-[1.5] ${hairline} ${inkMuted}`}>
              <div>Auto-updated when Canvas picks change</div>
            </div>
          </aside>

          <ResizeHandle
            side="right"
            width={tocWidth}
            minWidth={170}
            maxWidth={340}
            defaultSize={224}
            onResize={setTocWidth}
            darkMode={darkMode}
            ariaLabel="Resize Game Bible table of contents"
          />
        </>
      )}

      {/* PANE 2: Center Editorial Document + Document Tab Strip + 4-Way Drop-to-Split + Jump Rail */}
      <div
        className={`relative flex-1 min-w-[344px] h-full flex ${splitDocId && splitAxis === 'down' ? 'flex-col' : 'flex-row'} overflow-hidden ${docBg}`}
        onDragOver={(e) => {
          const isBibleDrag =
            draggingDocTab !== null ||
            Array.from(e.dataTransfer.types ?? []).includes('application/x-bible-doc');
          const isCrossLink = hasStudioLinkDrag(e);
          if (!isBibleDrag && !isCrossLink) return;
          e.preventDefault();
          if (isBibleDrag) {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
            const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
            let zone: 'center' | 'left' | 'right' | 'top' | 'bottom' = 'center';
            if (relX > 0.76) zone = 'right';
            else if (relX < 0.24) zone = 'left';
            else if (relY > 0.76) zone = 'bottom';
            else if (relY < 0.2) zone = 'top';
            setDropHint({ pane: 'primary', zone });
          } else {
            setDropHint({ pane: 'primary', zone: 'center' });
          }
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setDropHint(null);
          }
        }}
        onDrop={(e) => {
          const biblePayloadRaw = e.dataTransfer.getData('application/x-bible-doc');
          const crossLink = readStudioLinkDrag(e);
          const hint = dropHint;
          setDropHint(null);
          setDraggingDocTab(null);
          if (biblePayloadRaw) {
            e.preventDefault();
            try {
              const { docId: droppedId } = JSON.parse(biblePayloadRaw) as { docId: string };
              if (!droppedId) return;
              if (hint && hint.zone !== 'center') {
                const axis = hint.zone === 'top' || hint.zone === 'bottom' ? 'down' : 'right';
                if (!splitDocId) {
                  setSplitDocId(droppedId);
                  setSplitAxis(axis);
                  setViewMode('doc');
                } else if (extraSplits.length < 2) {
                  setExtraSplits((prev) => [
                    ...prev,
                    { id: `split-${Date.now().toString(36)}`, docId: droppedId, tabs: [droppedId], mode: 'preview', axis },
                  ]);
                } else {
                  setSplitDocId(droppedId);
                  setSplitAxis(axis);
                }
              } else {
                handleOpenDoc(droppedId);
              }
            } catch {
              // ignore
            }
            return;
          }
          if (crossLink && crossLink.tab !== 'bible') {
            e.preventDefault();
            linkEndpoints(crossLink, { tab: 'bible', id: activeDoc.id, label: activeDoc.title });
          }
        }}
      >
        {/* Visual Drop-Zone Highlight Overlay for Drag-to-Tab / 4-Way Split */}
        {dropHint && dropHint.pane === 'primary' && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute z-40 rounded-lg border-2 border-indigo-500 bg-indigo-500/15 transition-all ${
              dropHint.zone === 'right'
                ? 'top-2 bottom-2 right-2 w-[44%]'
                : dropHint.zone === 'left'
                  ? 'top-2 bottom-2 left-2 w-[44%]'
                  : dropHint.zone === 'bottom'
                    ? 'left-2 right-2 bottom-2 h-[42%]'
                    : dropHint.zone === 'top'
                      ? 'left-2 right-2 top-2 h-[42%]'
                      : 'inset-2'
            }`}
          >
            <div className="absolute top-2.5 left-3 px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[11px] font-semibold shadow-sm">
              {dropHint.zone === 'center' ? 'Drop to open tab / link here' : `Drop to split ${dropHint.zone}`}
            </div>
          </div>
        )}

        {/* Compact floating Expand TOC button at top-left when collapsed */}
        {tocCollapsed && (
          <button
            type="button"
            onClick={() => setTocCollapsed(false)}
            title="Expand table of contents"
            aria-label="Expand table of contents"
            className={`absolute top-12 left-4 z-30 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium shadow-xs backdrop-blur-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#111827] ${
              darkMode
                ? 'bg-[#0f141e]/92 border-[#253046] text-[#e2e8f0] hover:bg-[#1e293b] hover:text-white'
                : 'bg-white/95 border-[#e5e7eb] text-[#374151] hover:bg-[#f8f9fb] hover:text-[#111827]'
            }`}
          >
            <PanelLeftOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Contents</span>
          </button>
        )}

        <div className="relative flex-1 min-w-0 h-full flex flex-col overflow-hidden">
          {/* Document Tab Strip (Obsidian/IDE-style multi-tab bar with drag & close) */}
          {!dockedMode && viewMode === 'doc' && (
            <div
              className={`shrink-0 h-9 px-2 border-b flex items-center gap-1 overflow-x-auto ${sidebarBg} ${hairline}`}
              role="tablist"
              aria-label="Open Game Bible document tabs"
            >
              {(primaryTabsByGame[activeGame] ?? [activeDoc.id]).map((tabDocId) => {
                const tabDoc = vaultDocs.find((d) => d.id === tabDocId);
                if (!tabDoc) return null;
                const isTabActive = tabDoc.id === activeDoc.id;
                return (
                  <div
                    key={tabDoc.id}
                    role="tab"
                    aria-selected={isTabActive}
                    draggable
                    onDragStart={(e) => {
                      setDraggingDocTab({ docId: tabDoc.id, fromPane: 'primary' });
                      e.dataTransfer.setData(
                        'application/x-bible-doc',
                        JSON.stringify({ docId: tabDoc.id, fromPane: 'primary' })
                      );
                    }}
                    onDragEnd={() => {
                      setDraggingDocTab(null);
                      setDropHint(null);
                    }}
                    className={`group/tab inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md border text-[11.5px] shrink-0 transition-colors cursor-pointer ${
                      isTabActive
                        ? darkMode
                          ? 'bg-[#1b1b1b] border-indigo-400/50 text-white font-semibold'
                          : 'bg-white border-slate-300 text-slate-900 font-semibold shadow-2xs'
                        : darkMode
                          ? 'bg-transparent border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200'
                          : 'bg-transparent border-transparent text-slate-500 hover:bg-slate-200/60 hover:text-slate-800'
                    }`}
                    onClick={() => handleOpenDoc(tabDoc.id)}
                  >
                    <FileText className="w-3 h-3 opacity-70 shrink-0" />
                    <span className="max-w-[140px] truncate">{tabDoc.title}</span>
                    {(primaryTabsByGame[activeGame]?.length ?? 1) > 1 && (
                      <button
                        type="button"
                        aria-label={`Close ${tabDoc.title} tab`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setPrimaryTabsByGame((prev) => {
                            const cur = prev[activeGame] ?? [activeDoc.id];
                            const next = cur.filter((id) => id !== tabDoc.id);
                            if (next.length === 0) return prev;
                            if (activeDoc.id === tabDoc.id) {
                              handleOpenDoc(next[next.length - 1], false);
                            }
                            return { ...prev, [activeGame]: next };
                          });
                        }}
                        className="p-0.5 rounded opacity-60 hover:opacity-100 hover:bg-white/10 cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                );
              })}
              <button
                type="button"
                title="Open another document tab"
                onClick={() => {
                  const openSet = new Set(primaryTabsByGame[activeGame] ?? [activeDoc.id]);
                  const nextDoc = vaultDocs.find((d) => !openSet.has(d.id));
                  if (nextDoc) {
                    handleOpenDoc(nextDoc.id);
                  } else {
                    setCreatingDoc(true);
                    setTocCollapsed(false);
                  }
                }}
                className={`p-1 rounded-md text-[11px] shrink-0 cursor-pointer ${
                  darkMode ? 'text-slate-400 hover:bg-white/10 hover:text-white' : 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              {/* Cross-Workspace Linked Chips for the active Bible document */}
              {workspaceLinks
                .filter((l) => (l.from.tab === 'bible' && l.from.id === activeDoc.id) || (l.to.tab === 'bible' && l.to.id === activeDoc.id))
                .map((l) => {
                  const peer = l.from.tab === 'bible' && l.from.id === activeDoc.id ? l.to : l.from;
                  return (
                    <span
                      key={l.id}
                      className={`ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-medium shrink-0 ${
                        darkMode
                          ? 'bg-indigo-950/60 border-indigo-500/40 text-indigo-200'
                          : 'bg-indigo-50 border-indigo-200 text-indigo-700'
                      }`}
                    >
                      <Link2 className="w-2.5 h-2.5" />
                      <button
                        type="button"
                        onClick={() => {
                          if (peer.tab === 'canvas') onJumpToCanvasNode(peer.id);
                          else if (peer.tab === 'systems' && onJumpToStoryNode) onJumpToStoryNode(peer.id);
                        }}
                        className="hover:underline cursor-pointer max-w-[120px] truncate"
                      >
                        {peer.label}
                      </button>
                      <button
                        type="button"
                        aria-label={`Unlink ${peer.label}`}
                        onClick={() => unlinkWorkspaceRef(l.id)}
                        className="opacity-65 hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  );
                })}
            </div>
          )}

          <div className="relative flex-1 min-h-0 flex overflow-hidden">
            <main
              ref={scrollContainerRef}
              className={`flex-1 min-w-0 h-full overflow-y-auto overscroll-contain scroll-pt-6 studio-reading-area ${docBg}`}
            >
              {renderFormattingToolbar()}
              {renderDocumentArticle()}
            </main>

            {viewMode === 'doc' && renderJumpRail()}
          </div>
        </div>

        {renderSplitViewPane()}

        {/* Additional 3rd/4th Split Panes from 4-Way Drag-to-Split */}
        {!dockedMode &&
          viewMode === 'doc' &&
          extraSplits.map((pane) => {
            const paneDoc = vaultDocs.find((d) => d.id === pane.docId) ?? vaultDocs[0];
            if (!paneDoc) return null;
            return (
              <div
                key={pane.id}
                className={`w-[30%] min-w-[240px] h-full border-l shrink-0 flex flex-col overflow-hidden ${docBg} ${hairline}`}
              >
                <div className={`shrink-0 px-3 py-2 border-b flex items-center justify-between gap-1.5 ${sidebarBg}`}>
                  <span className={`text-[12px] font-semibold truncate ${inkPrimary}`}>{paneDoc.title}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setExtraSplits((prev) =>
                          prev.map((p) =>
                            p.id === pane.id
                              ? { ...p, mode: p.mode === 'markdown' ? 'preview' : 'markdown' }
                              : p
                          )
                        )
                      }
                      className={`px-1.5 py-0.5 rounded text-[10.5px] font-medium cursor-pointer ${
                        darkMode ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {pane.mode === 'markdown' ? 'Preview' : '</> MD'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Close ${paneDoc.title} split pane`}
                      onClick={() => setExtraSplits((prev) => prev.filter((p) => p.id !== pane.id))}
                      className={`p-1 rounded cursor-pointer ${
                        darkMode ? 'text-slate-300 hover:bg-white/10' : 'text-slate-500 hover:bg-slate-200'
                      }`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 studio-reading-area space-y-3">
                  {pane.mode === 'markdown' ? (
                    <pre className={`text-[11.5px] font-mono-code whitespace-pre-wrap leading-relaxed rounded-lg border p-3 ${wellBg} ${inkBody}`}>
                      {serializeDocToMarkdown(paneDoc)}
                    </pre>
                  ) : (
                    paneDoc.sections.map((sec) => (
                      <div key={sec.id} className={`pb-3 border-b last:border-b-0 ${hairline}`}>
                        <h4 className={`text-[13.5px] font-semibold ${inkPrimary}`}>{sec.title}</h4>
                        <p className={`mt-1 text-[12.5px] leading-relaxed ${inkBody}`}>
                          {sanitizeInlineHtml(sec.summary).replace(/<[^>]+>/g, '')}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
      </div>

      {/* Resize handle between Document and Collapsible AI Direction Chat Panel */}
      {fullChatOpen && (
      <>
      <ResizeHandle
        side="left"
        width={aiPanelWidth}
        minWidth={300}
        maxWidth={540}
        defaultSize={360}
        onResize={setAiPanelWidth}
        darkMode={darkMode}
        ariaLabel="Resize AI Direction panel"
      />

      {/* PANE 3: Dedicated Collapsible AI Direction Chat Panel */}
      <aside
        aria-label="AI Direction chat panel"
        style={{ width: aiPanelWidth }}
        className={`shrink-0 h-full border-l flex flex-col overflow-hidden ${panelBg}`}
      >
        {/* Panel Header */}
        <div className={`shrink-0 px-4 py-3.5 border-b ${hairline}`}>
          <div className="flex items-center justify-between gap-2">
            <div className={`flex items-center gap-2 text-[13.5px] font-semibold ${inkPrimary}`}>
              <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>AI Direction</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                  darkMode
                    ? 'bg-[#172033] text-indigo-200 border border-indigo-400/30'
                    : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                }`}
              >
                <span>{activeDoc.fileName}</span>
              </span>
              <button
                type="button"
                onClick={() => setFullChatOpen(false)}
                title="Minimize AI Direction panel"
                aria-label="Minimize AI Direction panel"
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  darkMode
                    ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                    : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                <PanelRightClose className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <p className={`mt-1 text-[12px] leading-[1.45] ${inkMuted}`}>
            Highlight any passage in the Bible to cite it directly, or drop references below for your AI.
          </p>
        </div>

        {/* Panel Body: Target Section + Citations + Composer + Queued Activity */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 space-y-4">
          <form onSubmit={handleQueueDirection} className="space-y-3.5">
            {/* Section selector */}
            <div className="space-y-1.5">
              <label
                htmlFor="bible-ai-section-select"
                className={`block text-[11.5px] font-medium uppercase tracking-[0.04em] ${inkMuted}`}
              >
                Target section
              </label>
              <select
                id="bible-ai-section-select"
                aria-label="Target Game Bible section"
                value={noteSectionId}
                onChange={(e) => setNoteSectionId(e.target.value)}
                className={`w-full h-9 px-2.5 rounded-lg border text-[12.5px] font-medium outline-none cursor-pointer transition-colors dark:bg-slate-900 dark:text-slate-100 ${
                  darkMode
                    ? 'bg-slate-900 border-[#253046] text-slate-100 focus:border-indigo-400'
                    : 'bg-white border-[#e5e7eb] text-[#111827] hover:border-slate-300 focus:border-indigo-500'
                }`}
              >
                {sections.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                    className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {item.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Highlight-to-Cite Citation Chips */}
            {citations.length > 0 ? (
              renderCitationChips(false)
            ) : (
              <div
                className={`rounded-lg border border-dashed px-3 py-2.5 flex items-start gap-2 text-[12px] leading-[1.45] ${
                  darkMode
                    ? 'border-[#253046] bg-[#141926]/55 text-slate-300'
                    : 'border-slate-200 bg-white/80 text-slate-600'
                }`}
              >
                <Quote className="w-3.5 h-3.5 mt-0.5 shrink-0 text-indigo-400" />
                <span>
                  <strong className={`font-medium ${inkPrimary}`}>Highlight-to-Cite:</strong> select
                  any sentence in the Bible and click <strong className={inkPrimary}>” Cite</strong>{' '}
                  to pin an exact quote chip here.
                </span>
              </div>
            )}

            {/* InlineMediaPrompt composer */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span
                  className={`text-[11.5px] font-medium uppercase tracking-[0.04em] ${inkMuted}`}
                >
                  Direction & references
                </span>
                <button
                  type="button"
                  onClick={() => panelFileInputRef.current?.click()}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11.5px] font-medium transition-colors cursor-pointer ${
                    darkMode
                      ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                      : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                  }`}
                >
                  <Paperclip className="w-3 h-3" />
                  <span>Attach media</span>
                </button>
              </div>

              <InlineMediaPrompt
                key={`panel-prompt-${promptResetKey}`}
                segments={promptSegments}
                onChangeSegments={setPromptSegments}
                onDropFiles={handleDropPanelFiles}
                darkMode={darkMode}
                minHeightClass="min-h-[116px]"
                placeholder="Describe what to change in this spec — drop images, videos, GIFs, or files right where you mention them..."
              />

              <input
                ref={panelFileInputRef}
                type="file"
                multiple
                accept="image/*,video/*,.gif,.pdf,.txt,.json,.md,.mp3,.wav"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) handleDropPanelFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            {/* Primary CTA: + Add to Review Queue */}
            <button
              type="submit"
              disabled={!canSubmitDirection}
              className={`w-full h-9.5 px-3.5 rounded-lg text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                noteSubmitted
                  ? 'bg-emerald-600 text-white'
                  : darkMode
                    ? 'bg-indigo-500 text-white hover:bg-indigo-400'
                    : 'bg-[#111827] text-white hover:bg-[#1f2937]'
              }`}
            >
              {noteSubmitted ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Added to Review Queue</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Add to Review Queue</span>
                </>
              )}
            </button>
          </form>

          {/* Session Queued Notes Feed */}
          {sessionQueueLog.length > 0 && (
            <div className={`pt-4 border-t space-y-2.5 ${hairline}`}>
              <div className="flex items-center justify-between">
                <span
                  className={`text-[11.5px] font-medium uppercase tracking-[0.04em] ${inkMuted}`}
                >
                  Queued this session
                </span>
                <span className={`text-[11px] tabular-nums ${inkMuted}`}>
                  {sessionQueueLog.length}
                </span>
              </div>

              <div className="space-y-2">
                {sessionQueueLog.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-lg border px-3 py-2.5 space-y-1 ${wellBg}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[12px] font-semibold truncate ${inkPrimary}`}>
                        {entry.sectionLabel}
                      </span>
                      <span className={`text-[11px] shrink-0 ${inkMuted}`}>
                        {entry.timeLabel}
                      </span>
                    </div>
                    <p className={`text-[12px] leading-[1.45] line-clamp-3 ${inkBody}`}>
                      {entry.summary}
                    </p>
                    {(entry.citationCount > 0 || entry.attachmentCount > 0) && (
                      <div className={`pt-0.5 flex items-center gap-2 text-[11px] ${inkMuted}`}>
                        {entry.citationCount > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Quote className="w-3 h-3 text-indigo-400" />
                            <span>
                              {entry.citationCount}{' '}
                              {entry.citationCount === 1 ? 'citation' : 'citations'}
                            </span>
                          </span>
                        )}
                        {entry.attachmentCount > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Paperclip className="w-3 h-3" />
                            <span>
                              {entry.attachmentCount}{' '}
                              {entry.attachmentCount === 1 ? 'ref' : 'refs'}
                            </span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Subtle footer status */}
        <div
          className={`shrink-0 px-4 py-2.5 border-t flex items-center justify-between text-[11.5px] ${hairline} ${inkMuted}`}
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Send className="w-3 h-3 shrink-0 opacity-75" />
            <span className="truncate">Synced to Review Queue & Canvas</span>
          </span>
          <span className="tabular-nums shrink-0">
            {citations.length > 0 ? `${citations.length} cited` : 'Ready'}
          </span>
        </div>
      </aside>
      </>
      )}

      {renderSharedOverlays()}
      <MarkdownSyncModal
        open={markdownSyncOpen}
        darkMode={darkMode}
        syncing={markdownSyncing}
        connected={markdownConnected}
        lastSyncAt={markdownLastSync}
        lastSummary={markdownSyncSummary}
        conflicts={markdownConflicts}
        onClose={() => setMarkdownSyncOpen(false)}
        onSyncNow={() => void handleSyncMarkdownFiles()}
        onResolveConflict={(c, choice) => void handleResolveMarkdownConflict(c, choice)}
      />
      <ValueLinksModal
        open={valueLinksOpen}
        darkMode={darkMode}
        projectId={activeGame}
        projectName={activeGame === 'last-lantern' ? 'The Last Lantern' : 'Space Hoops'}
        records={activeGameValues}
        onChangeRecords={handleChangeGameValues}
        onClose={() => setValueLinksOpen(false)}
      />
    </div>
  );
};
