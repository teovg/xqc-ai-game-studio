import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Backpack,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  ExternalLink,
  GripVertical,
  HeartPulse,
  Home,
  Image as ImageIcon,
  Layers,
  MapPin,
  Maximize2,
  MessageSquarePlus,
  Mic,
  Minus,
  OctagonX,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Signpost,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Undo2,
  Upload,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  GameId,
  GameProjectMeta,
  InlinePromptSegment,
  StoryNodeMediaItem,
  SyncedStoryNodeEntry,
} from '../types/studio';
import type { StudioTab } from '../components/TopBar';
import type { AttachedMedia } from '../components/FloatingPromptBox';
import { InlineMediaPrompt } from '../components/InlineMediaPrompt';
import { openMediaLightbox } from '../components/MediaLightbox';
import { ResizeHandle } from '../components/ResizeHandle';

type AddToReviewQueueFn = (entry: {
  targetId?: string;
  targetName: string;
  tab: StudioTab;
  note: string;
  attachments: AttachedMedia[];
  action: 'note' | 'revert';
}) => void;

interface SystemsStoryTabProps {
  activeGame: GameId;
  activeProject: GameProjectMeta;
  darkMode: boolean;
  masterMuted: boolean;
  onAddToReviewQueue: AddToReviewQueueFn;
  onOpenBibleSection?: (sectionId: string) => void;
  onSyncNodeToBible?: (entry: SyncedStoryNodeEntry) => void;
}

type ActiveView = 'story' | 'mechanics';
type SystemsCatFilter =
  | 'all'
  | 'story_beats'
  | 'branching_events'
  | 'endings'
  | 'combat_rules';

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

interface WalkthroughChoice {
  label: string;
  targetId: string;
  edgeKey: string;
  tone?: 'default' | 'amber' | 'emerald' | 'rose';
}

const NODE_W = 228;
const NODE_H = 186;
const GRID_SNAP = 16;

function snapToGrid(value: number): number {
  return Math.max(16, Math.round(value / GRID_SNAP) * GRID_SNAP);
}

const LAST_LANTERN_RULES: MechanicRule[] = [
  {
    id: 'll-rule-cannon',
    scene: 'Stage 1 · Emberfall',
    when: 'Bombard Cannon hits enemy',
    then: '40ms hit pause · camera punch · ember burst',
    audioPath: '/assets/last-lantern/audio/sfx-cannon.mp3',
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
    x: 24,
    y: 32,
    defaultDirection: 'Trim the opening pan by 2 seconds so you place your first tower sooner.',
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
    x: 24,
    y: 288,
    defaultDirection: 'Keep starting gold at 180 so two archers and one barricade fit cleanly.',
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
    x: 288,
    y: 32,
    defaultDirection: 'Give Strawjack a louder lantern-steal cue right before leaping.',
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
    x: 288,
    y: 288,
    defaultDirection: 'Blend dusk into warm gold smoothly right as Wave 6 opens.',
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
    x: 552,
    y: 32,
    defaultDirection: 'Spotlight top towers briefly before the Marigold Vale button appears.',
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
    x: 552,
    y: 288,
    defaultDirection: 'Make Retry Wave 10 instant without returning to the title screen.',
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
    bibleExcerpt: 'High-contrast industrial hangar lights pop the glowing ball and player silhouettes on stream.',
    image: '/assets/space-hoops/court.jpg',
    x: 24,
    y: 32,
    defaultDirection: 'Hold the camera 1 second longer on Mech #21 under the bay doors.',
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
    x: 24,
    y: 288,
    defaultDirection: 'Keep the Rookie shot window forgiving for clean early swishes.',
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
    x: 288,
    y: 32,
    defaultDirection: 'Play a heavy metallic stomp cue right when Mech #21 enters at 7 points.',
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
    x: 288,
    y: 288,
    defaultDirection: 'Boost vertical hang time slightly during overtime dunks.',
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
    bibleExcerpt: 'Win-by-2 scoring and instant highlight replay close every match on a stream-worthy peak.',
    image: '/assets/space-hoops/ballskin_c.webp',
    x: 552,
    y: 32,
    defaultDirection: 'Replay the game-winning shot from the sideline angle automatically.',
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
    x: 552,
    y: 288,
    defaultDirection: 'Jump straight back to center tip-off on one button press.',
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
      label: isLL ? 'Start Emberfall Road' : 'Tip off Rookie Scrimmage',
    },
    {
      id: `${p}-e2`,
      key: 'n2-n3',
      fromId: `${p}-n2`,
      toId: `${p}-n3`,
      fromPort: 'right',
      tone: 'amber',
      dashed: true,
      label: isLL ? 'Trigger Snuffer Ambush' : 'Enter Mech #21 Challenge',
    },
    {
      id: `${p}-e3`,
      key: 'n2-n4',
      fromId: `${p}-n2`,
      toId: `${p}-n4`,
      fromPort: 'right',
      tone: 'default',
      label: isLL ? 'Hold main road → Marigold Vale' : 'Go straight → Zero-G Overtime',
    },
    {
      id: `${p}-e4`,
      key: 'n3-n4',
      fromId: `${p}-n3`,
      toId: `${p}-n4`,
      fromPort: 'bottom',
      tone: 'default',
      label: isLL ? 'Survive raid → Marigold Vale' : 'Clear challenge → Zero-G Overtime',
    },
    {
      id: `${p}-e5`,
      key: 'n4-n5',
      fromId: `${p}-n4`,
      toId: `${p}-n5`,
      fromPort: 'right',
      tone: 'emerald',
      label: isLL ? 'Beacon holds → Dawn Restored' : 'Win by 2 → Orbital Crown',
    },
    {
      id: `${p}-e6`,
      key: 'n4-n6',
      fromId: `${p}-n4`,
      toId: `${p}-n6`,
      fromPort: 'right',
      tone: 'rose',
      dashed: true,
      label: isLL ? 'Flame hits 0% → Retry' : 'Buzzer loss → Rematch',
    },
  ];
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

function buildEdgePath(
  fromNode: StoryNode,
  toNode: StoryNode,
  preferredPort: 'right' | 'bottom',
  routing: EdgeRoutingStyle,
  trimEnd: number
): string {
  const { startPort, endPort } = chooseEdgePorts(fromNode, toNode, preferredPort);
  const start = getPortPoint(fromNode, startPort);
  const rawEnd = getPortPoint(toNode, endPort);

  if (routing === 'straight') {
    const vx = rawEnd.x - start.x;
    const vy = rawEnd.y - start.y;
    const len = Math.max(1, Math.hypot(vx, vy));
    const endX = rawEnd.x - (vx / len) * Math.min(trimEnd, len * 0.45);
    const endY = rawEnd.y - (vy / len) * Math.min(trimEnd, len * 0.45);
    return `M ${start.x} ${start.y} L ${endX} ${endY}`;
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
        return buildRoundedOrthogonalPath([
          start,
          { x: midX, y: start.y },
          { x: midX, y: trimmedEnd.y },
          trimmedEnd,
        ]);
      }
      const busY = Math.max(fromNode.y, toNode.y) + NODE_H + 32;
      return buildRoundedOrthogonalPath([
        start,
        { x: start.x + sDir.x * stub, y: start.y },
        { x: start.x + sDir.x * stub, y: busY },
        { x: rawEnd.x + endDir.x * (trimEnd + stub), y: busY },
        { x: rawEnd.x + endDir.x * (trimEnd + stub), y: trimmedEnd.y },
        trimmedEnd,
      ]);
    }

    if (!isStartHoriz && !isEndHoriz) {
      const midY = (start.y + trimmedEnd.y) / 2;
      return buildRoundedOrthogonalPath([
        start,
        { x: start.x, y: midY },
        { x: trimmedEnd.x, y: midY },
        trimmedEnd,
      ]);
    }

    return buildRoundedOrthogonalPath([
      start,
      isStartHoriz
        ? { x: trimmedEnd.x, y: start.y }
        : { x: start.x, y: trimmedEnd.y },
      trimmedEnd,
    ]);
  }

  // Smooth cubic Bezier ('curved')
  const isHoriz = startPort === 'left' || startPort === 'right';
  if (!isHoriz) {
    const midY = (start.y + trimmedEnd.y) / 2;
    return `M ${start.x} ${start.y} C ${start.x} ${midY}, ${trimmedEnd.x} ${midY}, ${trimmedEnd.x} ${trimmedEnd.y}`;
  }
  const ctrl = Math.max(48, Math.abs(trimmedEnd.x - start.x) * 0.45);
  const c1x = startPort === 'right' ? start.x + ctrl : start.x - ctrl;
  const c2x = endPort === 'left' ? trimmedEnd.x - ctrl : trimmedEnd.x + ctrl;
  return `M ${start.x} ${start.y} C ${c1x} ${start.y}, ${c2x} ${trimmedEnd.y}, ${trimmedEnd.x} ${trimmedEnd.y}`;
}

function findOpenNodePosition(existing: StoryNode[]): { x: number; y: number } {
  const cols = [24, 288, 552];
  const rows = [528, 32, 288, 768];
  for (const y of rows) {
    for (const x of cols) {
      const collides = existing.some(
        (n) => Math.abs(n.x - x) < NODE_W - 24 && Math.abs(n.y - y) < NODE_H - 24
      );
      if (!collides) return { x: snapToGrid(x), y: snapToGrid(y) };
    }
  }
  const maxY = existing.reduce((m, n) => Math.max(m, n.y), 288);
  return { x: 32, y: snapToGrid(maxY + NODE_H + 48) };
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

export const SystemsStoryTab: React.FC<SystemsStoryTabProps> = ({
  activeGame,
  darkMode,
  masterMuted,
  onAddToReviewQueue,
  onOpenBibleSection,
  onSyncNodeToBible,
}) => {
  const [activeView, setActiveView] = useState<ActiveView>('story');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [sidebarWidth, setSidebarWidth] = useState<number>(228);
  const [rightPanelWidth, setRightPanelWidth] = useState<number>(360);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sceneFilter, setSceneFilter] = useState<string>('all');
  const [catFilter, setCatFilter] = useState<SystemsCatFilter>('all');
  const [rules, setRules] = useState<MechanicRule[]>(() =>
    activeGame === 'last-lantern' ? LAST_LANTERN_RULES : SPACE_HOOPS_RULES
  );
  const [nodes, setNodes] = useState<StoryNode[]>(() =>
    activeGame === 'last-lantern' ? LAST_LANTERN_NODES : SPACE_HOOPS_NODES
  );
  const [edges, setEdges] = useState<StoryEdge[]>(() => buildInitialEdges(activeGame));

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    activeGame === 'last-lantern' ? 'll-n3' : 'sh-n3'
  );
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [showQuickTips, setShowQuickTips] = useState<boolean>(true);

  // Visual gameplay loop controls: bold attached arrows, routing, zoom & whole-loop feedback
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
  const [undoSnapshot, setUndoSnapshot] = useState<{
    nodes: StoryNode[];
    edges: StoryEdge[];
    label: string;
  } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const nodeFileInputRef = useRef<HTMLInputElement | null>(null);
  const stepMediaInputRef = useRef<HTMLInputElement | null>(null);
  const mediaTargetNodeIdRef = useRef<string | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  // Inline editing for newly added (or renamed) nodes & mechanics rules
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);

  // Dragging Story Nodes (16px grid snap)
  const boardRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    nodeId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);

  // Connectable Node Ports (drag-to-connect or click-port-then-click-target)
  const [connectingFrom, setConnectingFrom] = useState<{
    nodeId: string;
    port: 'right' | 'bottom';
    cursorX: number;
    cursorY: number;
    isDragging: boolean;
  } | null>(null);
  const [hoveredTargetNodeId, setHoveredTargetNodeId] = useState<string | null>(null);

  // Interactive "Play from here" walkthrough state
  const [playNodeId, setPlayNodeId] = useState<string | null>(null);
  const [visitedNodeIds, setVisitedNodeIds] = useState<string[]>([]);
  const [activeEdgeKeys, setActiveEdgeKeys] = useState<string[]>([]);

  // Bookmarked moments & honest toast feedback
  const [bookmarkedNodeIds, setBookmarkedNodeIds] = useState<string[]>([]);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const statusToastTimerRef = useRef<number | null>(null);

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
  const [jumpFeedback, setJumpFeedback] = useState<boolean>(false);
  const [justQueued, setJustQueued] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const synthCtxRef = useRef<AudioContext | null>(null);

  const showToast = (msg: string) => {
    if (statusToastTimerRef.current) {
      window.clearTimeout(statusToastTimerRef.current);
    }
    setStatusToast(msg);
    statusToastTimerRef.current = window.setTimeout(() => {
      setStatusToast(null);
      statusToastTimerRef.current = null;
    }, 2800);
  };

  useEffect(() => {
    const nextRules = activeGame === 'last-lantern' ? LAST_LANTERN_RULES : SPACE_HOOPS_RULES;
    const nextNodes = activeGame === 'last-lantern' ? LAST_LANTERN_NODES : SPACE_HOOPS_NODES;
    setRules(nextRules);
    setNodes(nextNodes);
    setEdges(buildInitialEdges(activeGame));
    setSelectedNodeId(nextNodes[2]?.id ?? null);
    setSelectedRuleId(null);
    setSearchQuery('');
    setSceneFilter('all');
    setCatFilter('all');
    setEditingNodeId(null);
    setEditingRuleId(null);
    setConnectingFrom(null);
    setPlayNodeId(null);
    setVisitedNodeIds([]);
    setActiveEdgeKeys([]);
    setNodeSegmentsMap(
      Object.fromEntries(nextNodes.map((n) => [n.id, buildSegmentsForText(n.defaultDirection)]))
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
    setUndoSnapshot(null);
    setZoom(1);
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrlsRef.current = [];
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
  }, [activeGame]);

  // Ctrl+Z undo for Clear / Arrange Loop when not editing text
  useEffect(() => {
    if (!undoSnapshot) return;
    const onUndoKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        const el = document.activeElement as HTMLElement | null;
        if (
          el &&
          (el.tagName === 'INPUT' ||
            el.tagName === 'TEXTAREA' ||
            el.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        setNodes(undoSnapshot.nodes);
        setEdges(undoSnapshot.edges);
        const restoredLabel = undoSnapshot.label;
        setUndoSnapshot(null);
        showToast(`Undid ${restoredLabel}`);
      }
    };
    window.addEventListener('keydown', onUndoKey);
    return () => window.removeEventListener('keydown', onUndoKey);
  }, [undoSnapshot]); // eslint-disable-line react-hooks/exhaustive-deps

  // Close walkthrough, inline node peek, or cancel pending edge connection on Esc
  useEffect(() => {
    if (!playNodeId && !connectingFrom && !expandedNodeId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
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
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playNodeId, connectingFrom, expandedNodeId]);

  // Global mousemove / mouseup listeners for zoom-safe Story Node dragging (16px snap)
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const ds = dragStateRef.current;
      if (ds) {
        const dx = (e.clientX - ds.startClientX) / zoom;
        const dy = (e.clientY - ds.startClientY) / zoom;
        if (!ds.moved && Math.hypot(dx, dy) > 4) {
          ds.moved = true;
          setDraggingNodeId(ds.nodeId);
        }
        if (ds.moved) {
          const nextX = snapToGrid(ds.origX + dx);
          const nextY = snapToGrid(ds.origY + dy);
          setNodes((prev) =>
            prev.map((n) => (n.id === ds.nodeId ? { ...n, x: nextX, y: nextY } : n))
          );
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
      if (dragStateRef.current) {
        dragStateRef.current = null;
        setDraggingNodeId(null);
      }

      if (connectingFrom && connectingFrom.isDragging) {
        if (hoveredTargetNodeId && hoveredTargetNodeId !== connectingFrom.nodeId) {
          createConnection(connectingFrom.nodeId, hoveredTargetNodeId, connectingFrom.port);
          setConnectingFrom(null);
          setHoveredTargetNodeId(null);
        } else {
          // Released in open space: keep click-to-connect mode active if barely moved, else cancel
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
  }, [connectingFrom, hoveredTargetNodeId, zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (masterMuted && audioRef.current) {
      audioRef.current.pause();
    }
  }, [masterMuted]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      if (statusToastTimerRef.current) {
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

  const createConnection = (
    fromId: string,
    toId: string,
    fromPort: 'right' | 'bottom'
  ) => {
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
      label: `Continue → ${toNode.title || 'Event'}`,
    };
    setEdges((prev) => [...prev, newEdge]);
    showToast(`Connected "${fromNode.title || 'Event'}" → "${toNode.title || 'Event'}"`);
  };

  const getSynthContext = (): AudioContext | null => {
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
  };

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
        setTimeout(() => {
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
    if (!piece || piece.kind === 'shake' || piece.kind === 'pause') {
      setShakingRuleId(rule.id);
      setTimeout(() => setShakingRuleId((cur) => (cur === rule.id ? null : cur)), 340);
    }
    if (!piece || piece.kind === 'sfx') {
      playRuleAudio(rule, piece);
    }
    setTimeout(() => setActivePieceKey((cur) => (cur === key ? null : cur)), 650);
  };

    const emitBibleSync = (node: StoryNode) => {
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
      updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
    setSyncedNodeIds((prev) => ({ ...prev, [node.id]: true }));
  };

  const handleAddNodeDetail = (nodeId: string, overrideText?: string) => {
    const text = (overrideText ?? newDetailDraft).trim();
    if (!text) return;
    const target = nodes.find((n) => n.id === nodeId);
    if (!target) return;
    const updated: StoryNode = { ...target, details: [...target.details, text] };
    setNodes((prev) => prev.map((n) => (n.id === nodeId ? updated : n)));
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
      const url = URL.createObjectURL(file);
      objectUrlsRef.current.push(url);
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
    setNodes((prev) => prev.map((n) => (n.id === nodeId ? updated : n)));
    emitBibleSync(updated);
    showToast(`Added media & synced to Game Bible (${updated.bibleDocTitle || 'Overview'})`);
  };

  const handleRemoveNodeMedia = (nodeId: string, mediaId: string) => {
    const target = nodes.find((n) => n.id === nodeId);
    if (!target) return;
    const updated: StoryNode = {
      ...target,
      media: (target.media ?? []).filter((m) => m.id !== mediaId),
    };
    setNodes((prev) => prev.map((n) => (n.id === nodeId ? updated : n)));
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
    setNodes((prev) => prev.map((n) => (n.id === nodeId ? updated : n)));
    emitBibleSync(updated);
    showToast(`Updated & synced to Game Bible (${updated.bibleDocTitle || 'Overview'})`);
  };

  // Smart + Add: Zero Hardcoded Duplicates + Auto-Focused Inline Editing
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

    const id = `custom-node-${Date.now()}`;
    const pos = findOpenNodePosition(nodes);
    const defaultDocSlug = 'overview';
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
      title: '',
      subtitle: 'Drag to position · Connect ports to link',
      summary: 'New step added to the gameplay loop.',
      details: ['Define what happens in this step'],
      bibleDocSlug: defaultDocSlug,
      bibleDocTitle: defaultDocTitle,
      bibleSectionId: defaultSecId,
      bibleSectionTitle: defaultSecTitle,
      bibleExcerpt: 'Custom gameplay loop step synced live from Story & Rules.',
      image:
        activeGame === 'last-lantern'
          ? '/assets/last-lantern/concept-keyframe.webp'
          : '/assets/space-hoops/court.jpg',
      x: pos.x,
      y: pos.y,
      defaultDirection: 'Describe when this event triggers and what happens next.',
    };
    setNodes((prev) => [...prev, newNode]);
    setNodeSegmentsMap((prev) => ({
      ...prev,
      [id]: buildSegmentsForText(newNode.defaultDirection),
    }));
    setSelectedNodeId(id);
    setEditingNodeId(id);
    setNewDetailDraft('');
    emitBibleSync(newNode);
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

  // Dynamic walkthrough choices built directly from live edges (includes custom connected edges!)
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
    setSelectedNodeId(startId);
  };

  const handlePickWalkthroughChoice = (choice: WalkthroughChoice) => {
    setPlayNodeId(choice.targetId);
    setSelectedNodeId(choice.targetId);
    setVisitedNodeIds((prev) =>
      prev.includes(choice.targetId) ? prev : [...prev, choice.targetId]
    );
    setActiveEdgeKeys((prev) =>
      prev.includes(choice.edgeKey) ? prev : [...prev, choice.edgeKey]
    );
  };

  const handleCloseWalkthrough = () => {
    setPlayNodeId(null);
    setVisitedNodeIds([]);
    setActiveEdgeKeys([]);
  };

  const fitAllToNodes = (list: StoryNode[]) => {
    const scroller = scrollContainerRef.current;
    if (!scroller || list.length === 0) {
      setZoom(1);
      return;
    }
    const maxX = Math.max(960, ...list.map((n) => n.x + NODE_W + 64));
    const maxY = Math.max(528, ...list.map((n) => n.y + NODE_H + 64));
    const availW = Math.max(320, scroller.clientWidth - 40);
    const availH = Math.max(240, scroller.clientHeight - 40);
    const nextZoom = Math.max(0.4, Math.min(1.2, Math.min(availW / maxX, availH / maxY)));
    setZoom(Number(nextZoom.toFixed(2)));
  };

  const handleArrangeLoop = () => {
    if (nodes.length === 0) return;
    setUndoSnapshot({ nodes, edges, label: 'arrange loop' });
    const count = nodes.length;
    const rx = Math.max(290, Math.round(count * 56));
    const ry = Math.max(200, Math.round(count * 38));
    const cx = rx + 64;
    const cy = ry + 48;
    const arranged = nodes.map((n, idx) => {
      const angle = -Math.PI / 2 + (idx / count) * Math.PI * 2;
      return {
        ...n,
        x: snapToGrid(cx + Math.cos(angle) * rx - NODE_W / 2),
        y: snapToGrid(cy + Math.sin(angle) * ry - NODE_H / 2),
      };
    });
    setNodes(arranged);
    fitAllToNodes(arranged);
    showToast('Arranged as a visual loop — Ctrl+Z to undo');
  };

  const handleClearBoard = () => {
    if (nodes.length === 0 && edges.length === 0) return;
    setUndoSnapshot({ nodes, edges, label: 'clear board' });
    setNodes([]);
    setEdges([]);
    setSelectedNodeId(null);
    setPlayNodeId(null);
    setConnectingFrom(null);
    showToast('Board cleared (game files untouched) — Ctrl+Z to undo');
  };

  const handleUndoSnapshot = () => {
    if (!undoSnapshot) return;
    setNodes(undoSnapshot.nodes);
    setEdges(undoSnapshot.edges);
    const label = undoSnapshot.label;
    setUndoSnapshot(null);
    showToast(`Undid ${label}`);
  };

  const handleRemoveEdge = (edgeId: string) => {
    setEdges((prev) => prev.filter((e) => e.id !== edgeId));
    showToast('Removed arrow');
  };

  const handleUploadNodeVisual = (nodeId: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    const url = URL.createObjectURL(file);
    objectUrlsRef.current.push(url);
    setNodes((prev) =>
      prev.map((n) => (n.id === nodeId ? { ...n, image: url, iconKey: undefined } : n))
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

  const handleDropFiles = (files: FileList) => {
    const added: InlinePromptSegment[] = [];
    Array.from(files).forEach((file) => {
      const sizeKb = `${Math.max(1, Math.round(file.size / 1024))} KB`;
      added.push({ type: 'media', mediaName: file.name, mediaSize: sizeKb });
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
        note: `[When: ${whenLabel} -> ${thenLabel}] ${note}`,
        attachments: segAttachments,
        action: 'note',
      });
    } else {
      return;
    }

    setJustQueued(true);
    setTimeout(() => setJustQueued(false), 1800);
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
    setTimeout(() => setJumpFeedback(false), 2400);
  };

  const groundCls = darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#f8f9fb] text-[#111827]';
  const panelCls = darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-[#e5e7eb]';
  const mutedCls = darkMode ? 'text-slate-300' : 'text-[#525c6b]';
  const wellCls = darkMode ? 'bg-slate-800/80 border-slate-700' : 'bg-[#f8f9fb] border-[#e5e7eb]';

  // High-contrast opaque pill surfaces over node thumbnails (NEVER yellow-on-white in Dark Mode!)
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

  // Dynamic board dimensions expanding smoothly when nodes are dragged or added
  const boardWidth = useMemo(
    () => Math.max(960, ...nodes.map((n) => n.x + NODE_W + 48)),
    [nodes]
  );
  const boardHeight = useMemo(
    () => Math.max(528, ...nodes.map((n) => n.y + NODE_H + 56)),
    [nodes]
  );

  const isEdgeLit = (edgeKey: string) => activeEdgeKeys.includes(edgeKey);

  // Scenes / Chapters + Categories sidebar aggregations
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
      if (
        normalizedQuery &&
        !`${n.title} ${n.subtitle} ${n.kind} ${n.scene}`.toLowerCase().includes(normalizedQuery)
      ) {
        return;
      }
      set.add(n.id);
    });
    return set;
  }, [sceneNodes, catFilter, normalizedQuery]);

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
    (catFilter !== 'all' && catFilter !== 'combat_rules');

  const isAnyFilterActive =
    sceneFilter !== 'all' || normalizedQuery.length > 0 || catFilter !== 'all';

  const handleSelectCategory = (cat: SystemsCatFilter) => {
    setCatFilter(cat);
    if (cat === 'combat_rules') {
      setActiveView('mechanics');
    } else if (cat !== 'all') {
      setActiveView('story');
    }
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
          20% { transform: translate3d(-4px, 1px, 0); }
          45% { transform: translate3d(4px, -1px, 0); }
          70% { transform: translate3d(-2px, 1px, 0); }
        }
        .sys-hit-shaking {
          animation: sys-hit-shake 0.32s cubic-bezier(0.23, 1, 0.32, 1);
        }
        @media (prefers-reduced-motion: reduce) {
          .sys-hit-shaking { animation: none; }
        }
      `}</style>

      {/* COLLAPSIBLE & RESIZABLE LEFT SIDEBAR (Search -> Scenes / Chapters -> Categories) */}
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

            {/* Section 1: Scenes / Chapters */}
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
                ? 'Listening in Codex…'
                : 'Dictate in Codex → nodes update live'}
            </span>
          </button>

          {activeView === 'story' && (
            <button
              type="button"
              onClick={() => {
                setSelectedNodeId(null);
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

          <button
            type="button"
            onClick={() => {
              setLoopFeedbackOpen(false);
              handleAddItem();
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              darkMode
                ? 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
                : 'border-[#d1d5db] bg-white text-[#111827] hover:bg-[#f8f9fb]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </div>
      </div>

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
          </div>

          <div className="flex items-center gap-1.5">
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
              <span>Arrange Loop</span>
            </button>

            {undoSnapshot && (
              <button
                type="button"
                onClick={handleUndoSnapshot}
                title={`Undo ${undoSnapshot.label} (Ctrl+Z)`}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'border-sky-500/60 bg-sky-950/70 text-sky-200 hover:bg-sky-900/70'
                    : 'border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100'
                }`}
              >
                <Undo2 className="w-3 h-3 shrink-0" />
                <span>Undo</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleClearBoard}
              disabled={nodes.length === 0 && edges.length === 0}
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

      {/* Honest Moment Bookmark / Connection / Undo Toast Pill */}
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
            {undoSnapshot && (
              <button
                type="button"
                onClick={handleUndoSnapshot}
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
              className={`flex-1 min-w-0 min-h-0 overflow-auto rounded-xl border canvas-dot-grid flex p-4 ${
                darkMode ? 'border-slate-800 bg-slate-950/60' : 'border-[#e5e7eb] bg-[#fafbfc]'
              }`}
            >
              {nodes.length === 0 ? (
                <div className="m-auto flex flex-col items-center gap-3 text-center px-6 py-8">
                  <p className={`text-[13px] font-medium ${darkMode ? 'text-slate-200' : 'text-[#111827]'}`}>
                    Empty loop board — your game files are untouched.
                  </p>
                  <p className={`text-[12px] max-w-sm ${mutedCls}`}>
                    Dictate your loop in Codex, add cards below, or undo to restore the previous layout.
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
                    {undoSnapshot && (
                      <button
                        type="button"
                        onClick={handleUndoSnapshot}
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
                {/* Live Dynamic Bold SVG Arrows + Live Connection Preview Wire */}
                <svg
                  viewBox={`0 0 ${boardWidth} ${boardHeight}`}
                  className="absolute inset-0 w-full h-full pointer-events-none"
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

                  {edges.map((edge) => {
                    const fromNode = nodes.find((n) => n.id === edge.fromId);
                    const toNode = nodes.find((n) => n.id === edge.toId);
                    if (!fromNode || !toNode) return null;
                    const d = buildEdgePath(
                      fromNode,
                      toNode,
                      edge.fromPort,
                      edgeRouting,
                      arrowSpec.trimEnd
                    );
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
                      <path
                        key={edge.id}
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

                {/* Draggable, Connectable, Inline-Editable Visual Story Nodes */}
                {nodes.map((node) => {
                  const selected = node.id === selectedNodeId;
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

                  return (
                    <div
                      key={node.id}
                      role="button"
                      tabIndex={0}
                      onMouseDown={(e) => {
                        const targetEl = e.target as HTMLElement;
                        if (
                          targetEl.closest('input') ||
                          targetEl.closest('button[data-port]') ||
                          targetEl.closest('button[data-node-action]')
                        ) {
                          return;
                        }
                        dragStateRef.current = {
                          nodeId: node.id,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origX: node.x,
                          origY: node.y,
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
                      onClick={() => {
                        if (connectingFrom && connectingFrom.nodeId !== node.id) {
                          createConnection(connectingFrom.nodeId, node.id, connectingFrom.port);
                          setConnectingFrom(null);
                          setHoveredTargetNodeId(null);
                          return;
                        }
                        if (selectedNodeId !== node.id) {
                          setVisualPickerOpen(false);
                          setNewDetailDraft('');
                        }
                        setLoopFeedbackOpen(false);
                        setSelectedNodeId(node.id);
                        setJumpFeedback(false);
                        setJustQueued(false);
                      }}
                      onKeyDown={(e) => {
                        if (isEditing) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedNodeId(node.id);
                        }
                      }}
                      style={{
                        left: `${node.x}px`,
                        top: `${node.y}px`,
                        width: `${NODE_W}px`,
                        height: `${NODE_H}px`,
                      }}
                      className={`group absolute rounded-xl border text-left flex flex-col select-none transition-all shadow-xs ${
                        isDragging
                          ? 'z-30 cursor-grabbing shadow-xl'
                          : expandedNodeId === node.id
                            ? 'z-30 cursor-grab'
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
                      <div
                        className={`relative h-[104px] w-full shrink-0 overflow-hidden rounded-t-[11px] flex items-center justify-center ${
                          node.iconKey
                            ? (() => {
                                const iconDef = LOOP_ICONS.find((i) => i.key === node.iconKey);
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
                            return <IconComp className="w-11 h-11 pointer-events-none" />;
                          })()
                        ) : (
                          <img
                            src={node.image}
                            alt={node.title || 'Story event'}
                            draggable={false}
                            className="w-full h-full object-cover pointer-events-none"
                          />
                        )}
                        <span
                          className={`absolute top-2 left-2 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${tonePillCls(
                            node.tone
                          )}`}
                        >
                          {node.kind}
                        </span>

                        <div className="absolute top-2 right-2 flex items-center gap-1">
                          {isBookmarked && (
                            <span
                              title="Bookmarked playtest moment (\)"
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-slate-950/85 border border-amber-400/70 text-amber-300 text-[9.5px] font-semibold shadow-xs"
                            >
                              <Bookmark className="w-2.5 h-2.5 fill-amber-300" />
                              <span>Marked</span>
                            </span>
                          )}
                          {isCurrentPlay && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-semibold shadow-xs">
                              <span className="w-1.5 h-1.5 rounded-full bg-white" />
                              Now playing
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          data-node-action="visual"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLoopFeedbackOpen(false);
                            setSelectedNodeId(node.id);
                            setVisualPickerOpen(true);
                          }}
                          title="Change card visual (screenshot or icon)"
                          aria-label={`Change visual for ${node.title || 'event'}`}
                          className="absolute bottom-1.5 left-1.5 p-1 rounded bg-slate-950/70 hover:bg-slate-950/90 text-slate-100 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <ImageIcon className="w-3 h-3" />
                        </button>

                        <span
                          className="absolute bottom-1.5 right-1.5 p-0.5 rounded bg-slate-950/65 text-slate-200 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
                          aria-hidden="true"
                        >
                          <GripVertical className="w-3 h-3" />
                        </span>
                      </div>

                      <div className="p-2.5 flex-1 flex flex-col justify-center min-w-0">
                        {isEditing ? (
                          <input
                            autoFocus
                            value={node.title}
                            placeholder="Name this story event..."
                            onChange={(e) => {
                              const val = e.target.value;
                              setNodes((prev) =>
                                prev.map((n) => (n.id === node.id ? { ...n, title: val } : n))
                              );
                            }}
                            onBlur={() => {
                              const finalTitle = node.title.trim() || 'Untitled Event';
                              const updatedNode: StoryNode = { ...node, title: finalTitle };
                              setNodes((prev) =>
                                prev.map((n) => (n.id === node.id ? updatedNode : n))
                              );
                              setEditingNodeId(null);
                              emitBibleSync(updatedNode);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'Escape') {
                                e.currentTarget.blur();
                              }
                            }}
                            className={`w-full text-[13px] font-semibold px-1.5 py-0.5 rounded border outline-none ${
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
                              className="text-[13px] font-semibold tracking-[-0.01em] truncate"
                            >
                              {node.title || 'Untitled Event'}
                            </h3>
                            <button
                              type="button"
                              data-node-action="rename"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedNodeId(node.id);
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
                        <div className="flex items-center justify-between gap-1.5 mt-0.5 min-w-0">
                          <p className={`text-[11px] truncate ${mutedCls}`}>
                            {node.subtitle}
                          </p>
                          <button
                            type="button"
                            data-node-action="expand"
                            aria-expanded={expandedNodeId === node.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setPeekDetailDraft('');
                              setExpandedNodeId((cur) => (cur === node.id ? null : node.id));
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

                      {/* Non-blocking Floating Step Peek (never moves or hides sibling nodes) */}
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

                          {/* Quick manual add: text note OR image/file directly inside peek */}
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
                                setSelectedNodeId(node.id);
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
                            createConnection(connectingFrom.nodeId, node.id, connectingFrom.port);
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
                        className={`absolute -right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 transition-all cursor-crosshair ${
                          connectingFrom?.nodeId === node.id && connectingFrom.port === 'right'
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
                            createConnection(connectingFrom.nodeId, node.id, connectingFrom.port);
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
                        className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full border-2 transition-all cursor-crosshair ${
                          connectingFrom?.nodeId === node.id && connectingFrom.port === 'bottom'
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

            {/* Bottom-right Zoom & Fit All Bar */}
            {nodes.length > 0 && (
              <div
                className={`absolute bottom-3 right-3 z-20 flex items-center gap-0.5 p-1 rounded-lg border shadow-sm text-[11px] font-medium ${
                  darkMode
                    ? 'bg-slate-900/95 border-slate-700 text-slate-200'
                    : 'bg-white/95 border-[#e5e7eb] text-[#111827]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))))}
                  aria-label="Zoom out"
                  title="Zoom out"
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
                  onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
                  aria-label="Zoom in"
                  title="Zoom in"
                  className={`p-1 rounded cursor-pointer ${
                    darkMode ? 'hover:bg-slate-800' : 'hover:bg-[#f3f4f6]'
                  }`}
                >
                  <Plus className="w-3 h-3" />
                </button>
                <div className={`w-px h-4 mx-0.5 ${darkMode ? 'bg-slate-700' : 'bg-[#e5e7eb]'}`} />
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
                  }}
                  className={`underline underline-offset-2 cursor-pointer ${
                    darkMode ? 'text-amber-300 hover:text-amber-200' : 'text-[#111827] hover:opacity-75'
                  }`}
                >
                  Clear
                </button>
              </div>
            )}

            {/* Interactive Floating Choice Preview Card — Anchored TOP-LEFT (top-3 left-3) so it NEVER covers bottom newly added nodes */}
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
                      <p className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-medium mt-0.5">
                        Step {visitedNodeIds.length} active on path
                      </p>
                    </div>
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
                          handleStartWalkthrough(
                            activeGame === 'last-lantern' ? 'll-n1' : 'sh-n1'
                          )
                        }
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer transition-colors ${
                          darkMode
                            ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                            : 'border-[#e5e7eb] bg-[#f8f9fb] text-[#111827] hover:bg-[#f3f4f6]'
                        }`}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Replay from Intro</span>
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
          /* CLEAN 2/3-COLUMN GRID OF EDITABLE WHEN -> THEN CARDS */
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
                const isEditingRule = editingRuleId === rule.id;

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
                      if (isEditingRule) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedRuleId(rule.id);
                      }
                    }}
                    className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors cursor-pointer ${
                      shaking ? 'sys-hit-shaking' : ''
                    } ${
                      selected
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
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedRuleId(rule.id);
                                setEditingRuleId(rule.id);
                              }}
                              aria-label={`Edit rule ${rule.when}`}
                              title="Edit When / Then"
                              className={`p-0.5 rounded opacity-65 hover:opacity-100 cursor-pointer shrink-0 ${
                                darkMode ? 'text-slate-300 hover:bg-slate-800' : 'text-[#525c6b] hover:bg-[#f3f4f6]'
                              }`}
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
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
                                          then: r.then.trim() || 'Hit pause · burst VFX · SFX cue',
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

                    <div className="space-y-2.5 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {rule.pieces.map((piece) => {
                          const firing = activePieceKey === `${rule.id}:${piece.id}`;
                          return (
                            <button
                              key={piece.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                triggerHitVisual(rule, piece);
                              }}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
                                firing
                                  ? darkMode
                                    ? 'border-rose-400 bg-rose-500 text-white'
                                    : 'border-[#111827] bg-[#111827] text-white'
                                  : darkMode
                                    ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                                    : 'border-[#e5e7eb] bg-[#f8f9fb] text-[#374151] hover:bg-[#f3f4f6]'
                              }`}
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
                          );
                        })}
                      </div>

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
                        setSelectedNodeId(null);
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
                      Leave notes or drop screenshots for the overall gameplay loop — changes apply in Story &amp; Rules without touching your game files until reviewed.
                    </p>
                  ) : activeView === 'story' && selectedNode ? (
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2.5">
                        {selectedNode.iconKey ? (
                          <div
                            className={`w-11 h-9 rounded-lg border border-black/10 shrink-0 flex items-center justify-center ${(() => {
                              const def = LOOP_ICONS.find((i) => i.key === selectedNode.iconKey);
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
                              const def = LOOP_ICONS.find((i) => i.key === selectedNode.iconKey);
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
                                    setNodes((prev) =>
                                      prev.map((n) =>
                                        n.id === selectedNode.id ? { ...n, iconKey: key } : n
                                      )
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
                                  <span className="truncate max-w-[140px]">
                                    → {tgt?.title || 'Card'}
                                  </span>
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
                                setNodes((prev) =>
                                  prev.map((n) =>
                                    n.id === selectedNode.id ? { ...n, summary: val } : n
                                  )
                                );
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
                                      onClick={() => handleRemoveNodeDetail(selectedNode.id, idx)}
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
                                      onClick={() => handleRemoveNodeMedia(selectedNode.id, m.id)}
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
                              <span>Add image / file (or drop here)</span>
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
                        → {selectedRule.then || 'Describe reaction...'}
                      </p>
                    )
                  )}

                  <div className="space-y-1.5">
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
                      onDropFiles={handleDropFiles}
                      darkMode={darkMode}
                      minHeightClass="min-h-[104px]"
                    />
                  </div>

                  {/* Secondary actions: Mark moment + Jump to moment (\) + Play from here */}
                  {activeView === 'story' && loopFeedbackOpen && !selectedNode ? null : activeView === 'story' && selectedNode ? (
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
                  <li>Drag cards freely — bold arrows stay locked onto them</li>
                  <li>Use Visual on any card to swap between screenshots and clean icons</li>
                  <li>Toggle Lines (Clean / Straight / Curved), Arrows (Bold / Huge), or Fit All</li>
                  <li>Click Loop Feedback to give notes on the entire loop anytime</li>
                </ul>
              </div>
            )}
            </div>
          </>
        )}
      </div>
      </div>
    </div>
  );
};
