import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Bold,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListTree,
  Maximize2,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Pencil,
  Plus,
  Quote,
  Send,
  Sparkles,
  Table2,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  GameId,
  InlinePromptSegment,
  StudioSimulationDataset,
  SyncedStoryNodeEntry,
} from '../types/studio';
import type { StudioTab } from '../components/TopBar';
import { ResizeHandle } from '../components/ResizeHandle';
import { InlineMediaPrompt } from '../components/InlineMediaPrompt';
import { openMediaLightbox } from '../components/MediaLightbox';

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
    action: 'note' | 'revert';
  }) => void;
  dockedMode?: boolean;
  onExpandFullPage?: () => void;
  onCloseDocked?: () => void;
  highlightSectionId?: string | null;
  syncedStoryNodes?: SyncedStoryNodeEntry[];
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
  sections: BibleSection[];
}

interface BibleSection {
  id: string;
  title: string;
  origin: 'Streamer pick' | 'AI pick';
  linkedNodeId: string;
  showCanvasLink?: boolean;
  summary: string;
  bullets?: BibleBullet[];
  table?: BibleTable;
  figure?: BibleFigure;
  insertedMedia?: BibleInsertedMedia[];
  audio?: BibleAudio;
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
          text: 'lit towers carve warm amber pockets out of cold moonlit shadow so incoming threats stay legible on 1080p streams.',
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
      sections: [
        {
          ...pitch,
          summary: `${pitch.summary} Visual tone is defined in [[World & Art Style]], defenders and waves in [[Cast & Enemies]], build options in [[Towers & Upgrades]], and the opening map in [[Level 1 & Audio]].`,
        },
      ],
    },
    {
      id: 'll-world-art',
      slug: 'world-art',
      title: 'World & Art Style',
      fileName: 'world-art.md',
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
      sections: [
        {
          ...towers,
          summary: `${towers.summary} Placed along the road pads from [[Level 1 & Audio]] to stop [[Cast & Enemies]].`,
        },
      ],
    },
    {
      id: 'll-level1',
      slug: 'level1-audio',
      title: 'Level 1 & Audio',
      fileName: 'level1-audio.md',
      sections: [
        {
          ...level1,
          summary: `${level1.summary} Uses the lighting rules from [[World & Art Style]] for [[Cast & Enemies]] and [[Towers & Upgrades]].`,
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
      sections: [
        {
          ...pitch,
          summary: `${pitch.summary} Set in [[Cargo Bay Arena]] featuring [[Playable Roster]] with timing rules in [[Shot Timing & Controls]].`,
        },
      ],
    },
    {
      id: 'sh-arena',
      slug: 'arena-look',
      title: 'Cargo Bay Arena',
      fileName: 'arena-look.md',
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
      sections: [
        {
          ...mechanics,
          summary: `${mechanics.summary} Core match flow lives in [[Overview & Core Loop]] for [[Playable Roster]].`,
        },
      ],
    },
    {
      id: 'sh-specs',
      slug: 'specs',
      title: 'Asset & Scale Specs',
      fileName: 'specs.md',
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
  onOpenDoc: (docId: string) => void,
  darkMode: boolean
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
      return (
        <span
          key={idx}
          className={`px-1 rounded text-[0.95em] ${
            darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
          }`}
        >
          {label}
        </span>
      );
    }
    return (
      <button
        key={idx}
        type="button"
        onMouseUp={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onOpenDoc(targetDoc.id);
        }}
        title={`Open ${targetDoc.title} (${targetDoc.slug}.md)`}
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
  onOpenDoc?: (docId: string) => void;
  darkMode?: boolean;
  onFocusBlock?: () => void;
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
  darkMode = false,
  onFocusBlock,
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
          {renderWikiLinkedContent(safeHtml, docs, onOpenDoc, darkMode)}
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
  const [linkPickerOpen, setLinkPickerOpen] = useState<boolean>(false);
  const [dockedIndexOpen, setDockedIndexOpen] = useState<boolean>(false);

  // Collapsible AI Direction Chat (minimized by default in docked mode for max reading room!)
  const [dockedChatOpen, setDockedChatOpen] = useState<boolean>(false);
  const [fullChatOpen, setFullChatOpen] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<'doc' | 'map'>('doc');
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

  // Layout pane widths (full-page 3-pane resizable layout)
  const [tocWidth, setTocWidth] = useState<number>(220);
  const [tocCollapsed, setTocCollapsed] = useState<boolean>(false);
  const [aiPanelWidth, setAiPanelWidth] = useState<number>(380);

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
    setCreatingDoc(false);
    setIsEditing(true);
    setFocusedSectionId(secId);
    setDockedIndexOpen(false);
  }, [newDocTitle, activeGame, sections, activeDocId]);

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
                sections: doc.sections.map((sec) => (sec.id === sectionId ? updater(sec) : sec)),
              }
            : doc
        ),
      }));
      markSectionEdited(sectionId);
    },
    [activeGame, activeDocId, markSectionEdited]
  );

  // WYSIWYG toolbar actions (zero raw Markdown syntax!)
  const targetEditSectionId = focusedSectionId || activeSectionId || sections[0]?.id;

  const handleToolbarCommand = (cmd: 'bold' | 'italic' | 'heading') => {
    if (cmd === 'bold') {
      document.execCommand('bold');
    } else if (cmd === 'italic') {
      document.execCommand('italic');
    } else if (cmd === 'heading') {
      document.execCommand('formatBlock', false, 'h3');
    }
    if (targetEditSectionId) {
      markSectionEdited(targetEditSectionId);
    }
  };

  const handleAddBulletToSection = (sectionId: string) => {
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
  };

  const handleAddTableRowToSection = (sectionId: string) => {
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
  };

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

  // Semantic surface & ink classes (Linear / Notion craft + WCAG ≥4.5:1 Dark Mode contrast)
  const sidebarBg = darkMode
    ? 'bg-[#0f141e] border-[#1f2937]'
    : 'bg-[#f8f9fb] border-[#e5e7eb]';
  const docBg = darkMode ? 'bg-[#0c0f16]' : 'bg-[#ffffff]';
  const panelBg = darkMode
    ? 'bg-[#0f141e] border-[#1f2937]'
    : 'bg-[#f9fafb] border-[#e5e7eb]';
  const inkPrimary = darkMode ? 'text-[#f3f4f6]' : 'text-[#111827]';
  const inkBody = darkMode ? 'text-[#cbd5e1]' : 'text-[#374151]';
  const inkSecondary = darkMode ? 'text-slate-300' : 'text-[#4b5563]';
  const inkMuted = darkMode ? 'text-slate-300' : 'text-[#6b7280]';
  const hairline = darkMode ? 'border-[#1f2937]' : 'border-[#e5e7eb]';
  const wellBg = darkMode
    ? 'bg-[#141926] border-[#253046]'
    : 'bg-[#f8f9fb] border-[#e5e7eb]';
  const imgFrameRing = darkMode ? 'border-white/10 bg-[#141926]' : 'border-black/10 bg-[#f8f9fb]';
  const editRingCls = darkMode
    ? 'bg-indigo-500/[0.06] ring-1 ring-indigo-400/35 focus:ring-2 focus:ring-indigo-400 px-2 py-1 -mx-2'
    : 'bg-indigo-50/55 ring-1 ring-indigo-300/80 focus:ring-2 focus:ring-indigo-500 px-2 py-1 -mx-2';

  const originBadge = (origin: 'Streamer pick' | 'AI pick') => {
    const cls =
      origin === 'Streamer pick'
        ? darkMode
          ? 'bg-[#1e293b] text-[#e2e8f0] border-[#334155]'
          : 'bg-[#f3f4f6] text-[#1f2937] border-[#e5e7eb]'
        : darkMode
          ? 'bg-[#172033] text-[#93c5fd] border-[#24344d]'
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
            title="Insert image, video, GIF, or reference file into the active section"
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
    </div>
  );

  const renderVisualConceptMap = () => {
    const activeHoverNeighbors = new Set<string>();
    if (hoveredMapDocId) {
      activeHoverNeighbors.add(hoveredMapDocId);
      for (const edge of vaultGraph.edges) {
        if (edge.fromId === hoveredMapDocId) activeHoverNeighbors.add(edge.toId);
        if (edge.toId === hoveredMapDocId) activeHoverNeighbors.add(edge.fromId);
      }
    }

    return (
      <section className="py-5 space-y-3" aria-label="Visual Concept Map">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className={`text-[15px] font-semibold tracking-[-0.01em] ${inkPrimary}`}>
              Visual Concept Map · {vaultGraph.nodes.length} linked docs
            </h2>
            <p className={`text-[12px] ${inkMuted}`}>
              Hover any card to trace its [[WikiLinks]] · click to jump straight into that visual doc
            </p>
          </div>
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

        {dockedMode ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {vaultGraph.nodes.map((node) => {
              const isCurrent = node.id === activeDoc.id;
              const linksCount = vaultGraph.connectionCounts.get(node.id) || 0;
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => {
                    handleOpenDoc(node.id);
                    setViewMode('doc');
                  }}
                  className={`text-left rounded-xl border overflow-hidden transition-all cursor-pointer flex flex-col ${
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
                    <div className={`text-[12.5px] font-semibold leading-snug ${inkPrimary}`}>
                      {node.title}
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
            className={`canvas-dot-grid rounded-2xl border overflow-x-auto ${
              darkMode ? 'border-[#253046]' : 'border-[#e5e7eb]'
            }`}
          >
            <div
              className="relative mx-auto"
              style={{ width: vaultGraph.width, height: vaultGraph.height }}
            >
              <svg
                width={vaultGraph.width}
                height={vaultGraph.height}
                viewBox={`0 0 ${vaultGraph.width} ${vaultGraph.height}`}
                className="absolute inset-0 pointer-events-none"
                aria-hidden="true"
              >
                {vaultGraph.edges.map((edge) => {
                  const from = vaultGraph.nodeById.get(edge.fromId);
                  const to = vaultGraph.nodeById.get(edge.toId);
                  if (!from || !to) return null;
                  const isHighlighted =
                    !hoveredMapDocId ||
                    edge.fromId === hoveredMapDocId ||
                    edge.toId === hoveredMapDocId;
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
                      strokeOpacity={isHighlighted ? 0.9 : 0.35}
                    />
                  );
                })}
              </svg>

              {vaultGraph.nodes.map((node) => {
                const isCurrent = node.id === activeDoc.id;
                const isDimmed =
                  hoveredMapDocId !== null && !activeHoverNeighbors.has(node.id);
                const linksCount = vaultGraph.connectionCounts.get(node.id) || 0;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onMouseEnter={() => setHoveredMapDocId(node.id)}
                    onMouseLeave={() => setHoveredMapDocId(null)}
                    onFocus={() => setHoveredMapDocId(node.id)}
                    onBlur={() => setHoveredMapDocId(null)}
                    onClick={() => {
                      handleOpenDoc(node.id);
                      setViewMode('doc');
                    }}
                    style={{
                      left: node.x - 102,
                      top: node.y - 74,
                      width: 204,
                    }}
                    className={`absolute rounded-xl border text-left overflow-hidden shadow-md transition-all cursor-pointer ${
                      isDimmed ? 'opacity-40' : 'opacity-100'
                    } ${
                      isCurrent
                        ? darkMode
                          ? 'bg-[#161e2e] border-indigo-400 ring-2 ring-indigo-500/40 z-20'
                          : 'bg-white border-indigo-500 ring-2 ring-indigo-200 z-20'
                        : darkMode
                          ? 'bg-[#111623] border-[#334155] hover:border-indigo-400 hover:shadow-lg z-10'
                          : 'bg-white border-[#d6d3cb] hover:border-indigo-400 hover:shadow-lg z-10'
                    }`}
                  >
                    {node.thumbnail ? (
                      <img
                        src={node.thumbnail}
                        alt={node.title}
                        className="w-full h-[80px] object-cover block"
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
                    <div className="px-2.5 py-2 space-y-0.5">
                      <div className={`text-[12px] font-semibold leading-tight truncate ${inkPrimary}`}>
                        {node.title}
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
            <div className="flex items-center gap-2 shrink-0">
              {renderViewModeToggle()}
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

      {/* Sections or Visual Concept Map */}
      {viewMode === 'map' ? (
        renderVisualConceptMap()
      ) : (
      <div>
        {sections.map((section, sectionIdx) => {
          const isLast = sectionIdx === sections.length - 1;
          return (
            <section
              key={section.id}
              id={section.id}
              onClick={() => {
                if (isEditing) setFocusedSectionId(section.id);
              }}
              className={`py-5 ${isLast ? '' : `border-b ${hairline}`}`}
            >
              {/* Section Heading row */}
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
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

              {/* Section summary paragraph */}
              <EditableRichText
                as="p"
                html={section.summary}
                isEditing={isEditing}
                resetKey={`${activeGame}-${activeDoc.id}-${section.id}-summary`}
                docs={wikiDocRefs}
                onOpenDoc={(id) => handleOpenDoc(id)}
                darkMode={darkMode}
                className={`mt-2.5 text-[14px] leading-[1.65] max-w-[68ch] ${inkBody}`}
                editClassName={editRingCls}
                onFocusBlock={() => setFocusedSectionId(section.id)}
                onCommit={(nextSummary) =>
                  updateSection(section.id, (sec) => ({ ...sec, summary: nextSummary }))
                }
              />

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
                                onOpenDoc={(id) => handleOpenDoc(id)}
                                darkMode={darkMode}
                                className={inkBody}
                                editClassName={editRingCls}
                                onFocusBlock={() => setFocusedSectionId(section.id)}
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
                      {sectionSyncedNodes.map((entry) => (
                        <div
                          key={entry.nodeId}
                          className={`rounded-lg border p-2.5 space-y-1.5 ${
                            darkMode
                              ? 'bg-slate-900/80 border-slate-700/80'
                              : 'bg-white border-emerald-200/80'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className={`text-[13px] font-semibold truncate ${inkPrimary}`}>
                                {entry.title}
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
                            <span className={`text-[10.5px] tabular-nums shrink-0 ${inkMuted}`}>
                              {entry.updatedAt}
                            </span>
                          </div>
                          {entry.summary && (
                            <p className={`text-[12.5px] leading-snug ${inkBody}`}>
                              {entry.summary}
                            </p>
                          )}
                          {entry.details.length > 0 && (
                            <ul className={`list-disc pl-4 space-y-0.5 text-[12px] ${inkBody}`}>
                              {entry.details.map((d, i) => (
                                <li key={`${entry.nodeId}-d-${i}`}>{d}</li>
                              ))}
                            </ul>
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
                                        subtitle: entry.title,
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
                      ))}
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
                onClick={() => handleOpenDoc(refDoc.id)}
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
                className={`block rounded-full transition-all duration-150 ${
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
            className={`shrink-0 border-b px-3.5 py-2.5 space-y-2.5 max-h-[240px] overflow-y-auto ${hairline} ${
              darkMode ? 'bg-[#111724]' : 'bg-[#fafbfc]'
            }`}
          >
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
                {vaultDocs.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => handleOpenDoc(doc.id)}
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
                ))}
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
                className={`h-7 px-2 rounded-md border text-[11.5px] font-medium max-w-[180px] outline-none cursor-pointer ${
                  darkMode
                    ? 'bg-[#141926] border-[#253046] text-slate-100'
                    : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                {sections.map((item) => (
                  <option key={item.id} value={item.id}>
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

        {renderCiteOverlay()}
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

                <nav aria-label="Vault documents" className="space-y-0.5">
                  {vaultDocs.map((doc) => {
                    const isDocActive = doc.id === activeDoc.id;
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => handleOpenDoc(doc.id)}
                        className={`w-full flex items-center gap-2 text-left px-2.5 py-1.5 rounded-md text-[12.5px] transition-colors cursor-pointer ${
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
                      </button>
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
            onResize={setTocWidth}
            darkMode={darkMode}
            ariaLabel="Resize Game Bible table of contents"
          />
        </>
      )}

      {/* PANE 2: Center Editorial Document + Vertical Jump-Bar / Section Tick Rail */}
      <div className={`relative flex-1 min-w-0 h-full flex overflow-hidden ${docBg}`}>
        {/* Compact floating Expand TOC button at top-left when collapsed */}
        {tocCollapsed && (
          <button
            type="button"
            onClick={() => setTocCollapsed(false)}
            title="Expand table of contents"
            aria-label="Expand table of contents"
            className={`absolute top-4 left-4 z-30 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium shadow-xs backdrop-blur-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#111827] ${
              darkMode
                ? 'bg-[#0f141e]/92 border-[#253046] text-[#e2e8f0] hover:bg-[#1e293b] hover:text-white'
                : 'bg-white/95 border-[#e5e7eb] text-[#374151] hover:bg-[#f8f9fb] hover:text-[#111827]'
            }`}
          >
            <PanelLeftOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Contents</span>
          </button>
        )}

        <main
          ref={scrollContainerRef}
          className={`flex-1 min-w-0 h-full overflow-y-auto overscroll-contain scroll-pt-6 ${docBg}`}
        >
          {renderFormattingToolbar()}
          {renderDocumentArticle()}
        </main>

        {viewMode === 'doc' && renderJumpRail()}
      </div>

      {/* Resize handle between Document and Collapsible AI Direction Chat Panel */}
      {fullChatOpen && (
      <>
      <ResizeHandle
        side="left"
        width={aiPanelWidth}
        minWidth={300}
        maxWidth={540}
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
                className={`w-full h-9 px-2.5 rounded-lg border text-[12.5px] font-medium outline-none cursor-pointer transition-colors ${
                  darkMode
                    ? 'bg-[#141926] border-[#253046] text-[#f3f4f6] focus:border-indigo-400'
                    : 'bg-white border-[#e5e7eb] text-[#111827] hover:border-slate-300 focus:border-indigo-500'
                }`}
              >
                {sections.map((item) => (
                  <option key={item.id} value={item.id}>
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

      {renderCiteOverlay()}
    </div>
  );
};
