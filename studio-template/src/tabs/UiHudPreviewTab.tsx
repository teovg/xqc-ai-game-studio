import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  Coins,
  Columns2,
  Compass,
  Copy,
  Crosshair,
  Eye,
  EyeOff,
  Flame,
  Globe,
  Grid2x2,
  Home,
  Layers,
  LayoutGrid,
  Lock,
  MapPin,
  MessageSquarePlus,
  Monitor,
  MousePointer2,
  Move,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  PenTool,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Ruler,
  Search,
  Sliders,
  Square,
  Trash2,
  Trophy,
  Undo2,
  Unlock,
  Users,
  Volume2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type {
  GameId,
  GameProjectMeta,
  InlinePromptSegment,
  ReviewQueueAction,
} from '../types/studio';
import type { StudioTab } from '../components/TopBar';
import type { AttachedMedia } from '../components/FloatingPromptBox';
import { InlineMediaPrompt } from '../components/InlineMediaPrompt';
import { ResizeHandle } from '../components/ResizeHandle';
import {
  StudioContextMenu,
  useContextMenu,
  type ContextMenuItem,
} from '../components/StudioContextMenu';
import {
  VisualCritiqueBar,
  getCritiqueFilter,
  type VisualCritiqueMode,
} from '../components/VisualCritiqueBar';
import { VersionScrubStrip, type VersionOption } from '../components/VersionScrubStrip';
import { useStudioHistory } from '../hooks/useStudioHistory';
import { useGlobalPaste } from '../hooks/useGlobalPaste';
import {
  VISION_SIM_OPTIONS,
  getUiChainFromTarget,
  measureUiElementMetrics,
  measureUiElementRect,
  scanUiElementTree,
  type ScannedUiTree,
  type UiElementMetrics,
  type UiElementNode,
  type UiElementRect,
  type VisionSimMode,
} from '../utils/uiElementTree';

type AddToReviewQueueFn = (entry: {
  targetId?: string;
  targetName: string;
  tab: StudioTab;
  note: string;
  attachments: AttachedMedia[];
  action: ReviewQueueAction;
}) => void;

interface UiHudPreviewTabProps {
  activeGame: GameId;
  activeProject: GameProjectMeta;
  darkMode: boolean;
  onAddToReviewQueue: AddToReviewQueueFn;
  onTriggerUndoToast?: (message: string, undo: () => void) => void;
  onLockPaletteRule?: (hexSummary: string, sourceLabel: string) => void;
}

type UiScreenId =
  | 'll-hud'
  | 'll-wheel'
  | 'll-almanac'
  | 'll-title'
  | 'll-pause'
  | 'll-victory'
  | 'sh-hud'
  | 'sh-select'
  | 'sh-title'
  | 'sh-pause'
  | 'sh-stats';

type UiStateMode = 'normal' | 'low' | 'boss' | 'gamepad';
type StyleVariant = 'current' | 'alt';
type HudDrawTool = 'freehand' | 'circle' | 'rect' | 'arrow' | 'pin';
type PickGranularity = 'component' | 'deep';
type PropagationScope = 'global_consistent' | 'this_screen_only';
type SidebarTab = 'screens' | 'layers';
type AspectRatioMode = '16:9' | '21:9' | '16:10' | '4:3' | '9:16';
type SafeAreaPreset = 'off' | 'tv5' | 'title10' | 'phone';

interface HudHistorySnapshot {
  widgetOffsets: Record<string, WidgetOffset>;
  strokesByScreen: Record<string, DrawnStroke[]>;
}

interface SnapGuideState {
  x?: number;
  y?: number;
  axisLock?: 'x' | 'y';
  snapBypassed?: boolean;
}

interface RedlineSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  dist: number;
  orientation: 'h' | 'v';
}

interface ContextMenuTarget {
  elementId: string;
  widgetId: string;
  label: string;
}

const ASPECT_RATIO_OPTIONS: {
  id: AspectRatioMode;
  label: string;
  subtitle: string;
  aspectClass: string;
  maxWidthOpen: string;
  maxWidthClosed: string;
}[] = [
  {
    id: '16:9',
    label: '16:9',
    subtitle: 'Standard Widescreen',
    aspectClass: 'aspect-[16/9]',
    maxWidthOpen: 'max-w-[900px]',
    maxWidthClosed: 'max-w-[1040px]',
  },
  {
    id: '21:9',
    label: '21:9',
    subtitle: 'Ultrawide',
    aspectClass: 'aspect-[21/9]',
    maxWidthOpen: 'max-w-[1040px]',
    maxWidthClosed: 'max-w-[1160px]',
  },
  {
    id: '16:10',
    label: '16:10',
    subtitle: 'Steam Deck / Laptop',
    aspectClass: 'aspect-[16/10]',
    maxWidthOpen: 'max-w-[820px]',
    maxWidthClosed: 'max-w-[940px]',
  },
  {
    id: '4:3',
    label: '4:3',
    subtitle: 'Tablet (1024×768)',
    aspectClass: 'aspect-[4/3]',
    maxWidthOpen: 'max-w-[740px]',
    maxWidthClosed: 'max-w-[860px]',
  },
  {
    id: '9:16',
    label: '9:16',
    subtitle: 'Portrait / Phone',
    aspectClass: 'aspect-[9/16]',
    maxWidthOpen: 'max-w-[360px]',
    maxWidthClosed: 'max-w-[400px]',
  },
];

const SNAP_THRESHOLD_PX = 7;

type ScreenFlowGroup = 'In-Game HUD' | 'Menus & Overlays' | 'Post-Match / Endgame';

const SCREEN_FLOW_ORDER: ScreenFlowGroup[] = [
  'In-Game HUD',
  'Menus & Overlays',
  'Post-Match / Endgame',
];

interface ScreenDef {
  id: UiScreenId;
  label: string;
  flowGroup: ScreenFlowGroup;
  widgets: { id: string; label: string }[];
  defaultWidgetId: string;
}

interface BackdropOption {
  id: string;
  label: string;
  image?: string;
  cropStyle?: React.CSSProperties;
}

interface StrokePoint {
  x: number;
  y: number;
}

interface DrawnStroke {
  id: string;
  kind: HudDrawTool;
  points: StrokePoint[];
  pinIndex?: number;
  tag?: string;
}

interface WidgetOffset {
  dx: number;
  dy: number;
}

const TEXT_SCALE_STEPS = [1, 1.15, 1.3] as const;

const LAST_LANTERN_SCREENS: ScreenDef[] = [
  {
    id: 'll-hud',
    label: 'In-Game HUD',
    flowGroup: 'In-Game HUD',
    defaultWidgetId: 'tower-panel',
    widgets: [
      { id: 'lantern-health', label: 'Lantern Health & Wave' },
      { id: 'gold-counter', label: 'Gold & Ember Counter' },
      { id: 'tower-panel', label: 'Tower Upgrade Panel' },
      { id: 'build-bar', label: 'Tower Build Bar' },
    ],
  },
  {
    id: 'll-wheel',
    label: 'Tower Build Wheel',
    flowGroup: 'In-Game HUD',
    defaultWidgetId: 'wheel-ring',
    widgets: [
      { id: 'wheel-ring', label: 'Radial Tower Ring' },
      { id: 'wheel-cost', label: 'Build Cost Callout' },
      { id: 'gold-counter', label: 'Gold & Ember Counter' },
    ],
  },
  {
    id: 'll-almanac',
    label: 'Relic & Wave Almanac',
    flowGroup: 'Menus & Overlays',
    defaultWidgetId: 'almanac-sheet',
    widgets: [
      { id: 'almanac-sheet', label: 'Enemy Weakness Sheet' },
      { id: 'almanac-tabs', label: 'Category Tabs' },
      { id: 'almanac-relic', label: 'Equipped Relic Card' },
    ],
  },
  {
    id: 'll-title',
    label: 'Title Screen',
    flowGroup: 'Menus & Overlays',
    defaultWidgetId: 'title-actions',
    widgets: [
      { id: 'title-logo', label: 'Title Lockup' },
      { id: 'title-actions', label: 'Primary Menu Stack' },
      { id: 'title-audio', label: 'Master Volume Strip' },
    ],
  },
  {
    id: 'll-pause',
    label: 'Pause Menu',
    flowGroup: 'Menus & Overlays',
    defaultWidgetId: 'pause-card',
    widgets: [
      { id: 'pause-card', label: 'Pause Action Card' },
      { id: 'pause-audio', label: 'Audio Sliders' },
    ],
  },
  {
    id: 'll-victory',
    label: 'Victory · Beacon Lit',
    flowGroup: 'Post-Match / Endgame',
    defaultWidgetId: 'victory-card',
    widgets: [
      { id: 'victory-card', label: 'Run Summary Panel' },
      { id: 'victory-cta', label: 'Next Biome CTA' },
    ],
  },
];

const SPACE_HOOPS_SCREENS: ScreenDef[] = [
  {
    id: 'sh-hud',
    label: 'Match HUD & Shot Clock',
    flowGroup: 'In-Game HUD',
    defaultWidgetId: 'scoreboard',
    widgets: [
      { id: 'scoreboard', label: 'Scoreboard & Shot Clock' },
      { id: 'stamina-bar', label: 'Stamina & Boost Meter' },
      { id: 'shot-meter', label: 'Shot Timing Meter' },
      { id: 'move-prompts', label: 'Action Prompts' },
    ],
  },
  {
    id: 'sh-select',
    label: 'Player & Mech Select',
    flowGroup: 'Menus & Overlays',
    defaultWidgetId: 'roster-cards',
    widgets: [
      { id: 'roster-cards', label: 'Fighter Cards' },
      { id: 'court-badge', label: 'Arena Selector' },
    ],
  },
  {
    id: 'sh-title',
    label: 'Title Screen',
    flowGroup: 'Menus & Overlays',
    defaultWidgetId: 'sh-title-cta',
    widgets: [
      { id: 'sh-title-logo', label: 'Space Hoops Title' },
      { id: 'sh-title-cta', label: 'Mode Stack' },
      { id: 'sh-title-vol', label: 'Master Volume Strip' },
    ],
  },
  {
    id: 'sh-pause',
    label: 'Pause & Controls',
    flowGroup: 'Menus & Overlays',
    defaultWidgetId: 'sh-pause-card',
    widgets: [
      { id: 'sh-pause-card', label: 'Pause Menu Card' },
      { id: 'sh-controls', label: 'Control Legend' },
    ],
  },
  {
    id: 'sh-stats',
    label: 'Post-Match Stats',
    flowGroup: 'Post-Match / Endgame',
    defaultWidgetId: 'sh-boxscore',
    widgets: [
      { id: 'sh-boxscore', label: 'Match Box Score' },
      { id: 'sh-rematch', label: 'Instant Rematch Bar' },
    ],
  },
];

const LAST_LANTERN_BACKDROPS: BackdropOption[] = [
  { id: 'night', label: 'Night', image: '/assets/last-lantern/layers-5-film.webp' },
  { id: 'day', label: 'Day', image: '/assets/last-lantern/grade-marigold-after.webp' },
  { id: 'dark', label: 'Dark' },
];

const SPACE_HOOPS_BACKDROPS: BackdropOption[] = [
  {
    id: 'court',
    label: 'Court',
    image: '/assets/space-hoops/court.jpg',
    cropStyle: {
      backgroundImage: "url('/assets/space-hoops/court.jpg')",
      backgroundSize: '225% 138%',
      backgroundPosition: '95% 69%',
      backgroundRepeat: 'no-repeat',
    },
  },
  {
    id: 'orbital',
    label: 'Orbital Bay',
    image: '/assets/space-hoops/fixes.jpg',
    cropStyle: {
      backgroundImage: "url('/assets/space-hoops/fixes.jpg')",
      backgroundSize: '226% 274%',
      backgroundPosition: '95% 15%',
      backgroundRepeat: 'no-repeat',
    },
  },
  { id: 'dark', label: 'Dark' },
];

function renderScreenIcon(id: UiScreenId) {
  const cls = 'w-3.5 h-3.5 shrink-0 opacity-75';
  switch (id) {
    case 'll-hud':
    case 'sh-hud':
      return <LayoutGrid className={cls} />;
    case 'll-wheel':
      return <Compass className={cls} />;
    case 'll-almanac':
      return <BookOpen className={cls} />;
    case 'll-title':
    case 'sh-title':
      return <Home className={cls} />;
    case 'll-pause':
    case 'sh-pause':
      return <Pause className={cls} />;
    case 'll-victory':
      return <Trophy className={cls} />;
    case 'sh-select':
      return <Users className={cls} />;
    case 'sh-stats':
      return <BarChart3 className={cls} />;
  }
}

function makeElementChip(node: Pick<UiElementNode, 'id' | 'label' | 'pathLabels'>): InlinePromptSegment {
  const pathStr = node.pathLabels.join(' › ');
  return {
    type: 'media',
    elementId: node.id,
    elementLabel: node.label,
    elementPath: pathStr,
    mediaName: node.label,
  };
}

function getDefaultSegmentsForScreen(game: GameId, screen: ScreenDef): InlinePromptSegment[] {
  if (game === 'last-lantern' && screen.id === 'll-hud') {
    return [
      { type: 'text', text: 'Make ' },
      makeElementChip({
        id: 'tower-upgrade-btn',
        label: 'Upgrade · 120g Button',
        pathLabels: ['Tower Upgrade Panel', 'Action Buttons Row', 'Upgrade · 120g Button'],
      }),
      { type: 'text', text: ' pop harder against the dark backdrop, and bump ' },
      makeElementChip({
        id: 'gold-counter',
        label: 'Gold & Ember Counter',
        pathLabels: ['Gold & Ember Counter'],
      }),
      { type: 'text', text: ' 20% larger so it stays crisp on small screens.' },
    ];
  }
  if (game === 'space-hoops' && screen.id === 'sh-hud') {
    return [
      { type: 'text', text: 'Boost contrast on ' },
      makeElementChip({
        id: 'shot-clock',
        label: 'Shot Clock',
        pathLabels: ['Scoreboard & Shot Clock', 'Shot Clock'],
      }),
      { type: 'text', text: ' during the final 3 seconds, and nudge ' },
      makeElementChip({
        id: 'stamina-bar',
        label: 'Stamina & Boost Meter',
        pathLabels: ['Stamina & Boost Meter'],
      }),
      { type: 'text', text: ' slightly inward.' },
    ];
  }
  const primary =
    screen.widgets.find((w) => w.id === screen.defaultWidgetId) ?? screen.widgets[0];
  return [
    { type: 'text', text: 'Refine ' },
    makeElementChip({
      id: primary.id,
      label: primary.label,
      pathLabels: [primary.label],
    }),
    {
      type: 'text',
      text:
        game === 'last-lantern'
          ? ` on ${screen.label} — keep crisp legibility on small screens and warm firelight contrast.`
          : ` on ${screen.label} — keep high-contrast arcade clarity during fast 1v1 play.`,
    },
  ];
}

function getInitialSelectedIdsForScreen(game: GameId, screen: ScreenDef): string[] {
  if (game === 'last-lantern' && screen.id === 'll-hud') {
    return ['tower-upgrade-btn', 'gold-counter'];
  }
  if (game === 'space-hoops' && screen.id === 'sh-hud') {
    return ['shot-clock', 'stamina-bar'];
  }
  return [screen.defaultWidgetId];
}

function pointsToSvgPath(points: StrokePoint[]): string {
  if (points.length === 0) return '';
  return points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
}

export const UiHudPreviewTab: React.FC<UiHudPreviewTabProps> = ({
  activeGame,
  activeProject,
  darkMode,
  onAddToReviewQueue,
  onTriggerUndoToast,
  onLockPaletteRule,
}) => {
  const screens = activeGame === 'last-lantern' ? LAST_LANTERN_SCREENS : SPACE_HOOPS_SCREENS;
  const backdrops = activeGame === 'last-lantern' ? LAST_LANTERN_BACKDROPS : SPACE_HOOPS_BACKDROPS;

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('screens');
  const [sidebarWidth, setSidebarWidth] = useState<number>(236);
  const [rightPanelWidth, setRightPanelWidth] = useState<number>(364);
  const [screenSearch, setScreenSearch] = useState<string>('');
  const [layerSearch, setLayerSearch] = useState<string>('');
  const [collapsedLayers, setCollapsedLayers] = useState<Record<string, boolean>>({});
  const [activeScreenId, setActiveScreenId] = useState<UiScreenId>(screens[0].id);
  const [backdropId, setBackdropId] = useState<string>(backdrops[0].id);
  const [uiState, setUiState] = useState<UiStateMode>('normal');
  const [styleVariant, setStyleVariant] = useState<StyleVariant>('current');
  const [swipeCompare, setSwipeCompare] = useState<boolean>(false);
  const [mockupCompare, setMockupCompare] = useState<boolean>(false);
  const [swipePct, setSwipePct] = useState<number>(50);
  const [critiqueMode, setCritiqueMode] = useState<VisualCritiqueMode>('normal');
  const [hudVersionId, setHudVersionId] = useState<string>('v3');
  const [hudGhostDiff, setHudGhostDiff] = useState<boolean>(false);
  const hudVersions: VersionOption[] = [
    { id: 'v1', label: 'v1', summary: 'Baseline wireframe HUD layout', timestamp: 'Day 1' },
    { id: 'v2', label: 'v2', summary: 'Refined anchor spacing & bar contrast', timestamp: 'Yesterday' },
    { id: 'v3', label: 'v3', summary: 'Current live HUD polish', timestamp: 'Live' },
  ];
  const [textScaleIdx, setTextScaleIdx] = useState<number>(0);

  // Safe Area & Aspect Ratio popover (Action 5% / Title 10% / Phone 6%/4% + 16:9 / 21:9 / 16:10 / 4:3 / 9:16)
  const [safeAreaOpen, setSafeAreaOpen] = useState<boolean>(false);
  const [safeAreaPreset, setSafeAreaPreset] = useState<SafeAreaPreset>('off');
  const showSafeArea = safeAreaPreset !== 'off';
  const [aspectRatio, setAspectRatio] = useState<AspectRatioMode>('16:9');

  // Smart Parent/Child Element Picker + Multi-Select
  const [pickGranularity, setPickGranularity] = useState<PickGranularity>('component');
  const [ctrlHeld, setCtrlHeld] = useState<boolean>(false);
  const [altHeld, setAltHeld] = useState<boolean>(false);
  const [selectedIdsByScreen, setSelectedIdsByScreen] = useState<Record<string, string[]>>(() => ({
    'll-hud': getInitialSelectedIdsForScreen('last-lantern', LAST_LANTERN_SCREENS[0]),
    'sh-hud': getInitialSelectedIdsForScreen('space-hoops', SPACE_HOOPS_SCREENS[0]),
  }));
  const [activeElementId, setActiveElementId] = useState<string | null>(
    getInitialSelectedIdsForScreen(activeGame, screens[0])[0] ?? screens[0].defaultWidgetId
  );
  const [hoveredChain, setHoveredChain] = useState<string[]>([]);
  const [hoverStepIdx, setHoverStepIdx] = useState<number>(0);
  const [pulsedElementId, setPulsedElementId] = useState<string | null>(null);
  const [propagation, setPropagation] = useState<PropagationScope>('global_consistent');

  // Inspector Tools popover (Size & Readability, Layout Outlines, Color-Vision Simulator)
  const [toolsOpen, setToolsOpen] = useState<boolean>(false);
  const [showReadabilityPanel, setShowReadabilityPanel] = useState<boolean>(false);
  const [showXRay, setShowXRay] = useState<boolean>(false);
  const [visionSim, setVisionSim] = useState<VisionSimMode>('normal');

  // Widget Lock / Hide state (keyed by `${screenId}:${widgetId}`)
  const [lockedWidgets, setLockedWidgets] = useState<Record<string, boolean>>({});
  const [hiddenWidgets, setHiddenWidgets] = useState<Record<string, boolean>>({});

  // Test Hit / State Pulse simulation trigger + Rive-style Live HUD Event state
  const [pulseActive, setPulseActive] = useState<boolean>(false);
  const pulseTimerRef = useRef<number | null>(null);
  const [matrixMode, setMatrixMode] = useState<boolean>(false);
  const [longLabelsMode, setLongLabelsMode] = useState<boolean>(false);
  const [simHp, setSimHp] = useState<number>(84);
  const [simGold, setSimGold] = useState<number>(240);
  const [simCooldownSec, setSimCooldownSec] = useState<number>(0);
  const [simAlertText, setSimAlertText] = useState<string | null>(null);
  const [copiedSwatch, setCopiedSwatch] = useState<string | null>(null);
  const alertTimerRef = useRef<number | null>(null);
  const cooldownTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (alertTimerRef.current !== null) window.clearTimeout(alertTimerRef.current);
      if (cooldownTimerRef.current !== null) window.clearInterval(cooldownTimerRef.current);
    };
  }, []);

  const triggerSimEvent = useCallback(
    (kind: 'hit' | 'heal' | 'gold' | 'skill' | 'alert' | 'reset') => {
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (kind === 'reset') {
        setSimHp(84);
        setSimGold(240);
        setSimCooldownSec(0);
        setSimAlertText(null);
        return;
      }
      if (kind === 'hit') {
        setSimHp((h) => Math.max(0, h - 25));
        if (!reducedMotion) {
          setPulseActive(true);
          if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
          pulseTimerRef.current = window.setTimeout(() => setPulseActive(false), 650);
        }
      } else if (kind === 'heal') {
        setSimHp((h) => Math.min(100, h + 25));
      } else if (kind === 'gold') {
        setSimGold((g) => Math.max(0, g - 50));
      } else if (kind === 'skill') {
        setSimCooldownSec(4);
        if (cooldownTimerRef.current !== null) window.clearInterval(cooldownTimerRef.current);
        cooldownTimerRef.current = window.setInterval(() => {
          setSimCooldownSec((sec) => {
            if (sec <= 1) {
              if (cooldownTimerRef.current !== null) window.clearInterval(cooldownTimerRef.current);
              cooldownTimerRef.current = null;
              return 0;
            }
            return sec - 1;
          });
        }, 1000);
      } else if (kind === 'alert') {
        setSimAlertText(
          longLabelsMode
            ? 'ANCIENT LANTERN RELIC AWAKENED — DEFEND THE HOLLOW MOOR GATE'
            : activeGame === 'last-lantern'
            ? 'WAVE INCOMING — REFILL LANTERN OIL'
            : 'OVERTIME — NEXT DUNK WINS'
        );
        if (alertTimerRef.current !== null) window.clearTimeout(alertTimerRef.current);
        alertTimerRef.current = window.setTimeout(() => setSimAlertText(null), 2600);
      }
    },
    [activeGame, longLabelsMode]
  );

  // Brief status toast (Undo/Redo, Paste, Copy, Revert)
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setStatusToast(null);
      toastTimerRef.current = null;
    }, 2000);
  }, []);

  // Unified Undo/Redo history for BOTH dragged widget positions AND markup strokes
  const hudHistory = useStudioHistory<HudHistorySnapshot>(
    { widgetOffsets: {}, strokesByScreen: {} },
    {
      scopeId: 'ui-hud-preview',
      onUndoToast: (label) => showToast(`Undid ${label}`),
      onRedoToast: (label) => showToast(`Redid ${label}`),
    }
  );
  const widgetOffsets = hudHistory.state.widgetOffsets;
  const strokesByScreen = hudHistory.state.strokesByScreen;

  // Optional Freehand/Shape Markup Draw mode (secondary fallback — starts clean with 0 strokes)
  const [drawToolsExpanded, setDrawToolsExpanded] = useState<boolean>(false);
  const [activeDrawTool, setActiveDrawTool] = useState<HudDrawTool | null>(null);
  const [inProgressStroke, setInProgressStroke] = useState<DrawnStroke | null>(null);

  const [draftsByScreen, setDraftsByScreen] = useState<Record<string, InlinePromptSegment[]>>(
    () => ({
      'll-hud': getDefaultSegmentsForScreen('last-lantern', LAST_LANTERN_SCREENS[0]),
      'sh-hud': getDefaultSegmentsForScreen('space-hoops', SPACE_HOOPS_SCREENS[0]),
    })
  );
  const [queuedNotice, setQueuedNotice] = useState<boolean>(false);
  const [positionQueuedNotice, setPositionQueuedNotice] = useState<boolean>(false);
  const [showQuickTips, setShowQuickTips] = useState<boolean>(true);

  const markupDrawMode = activeDrawTool !== null;
  const compareActive = swipeCompare || mockupCompare;
  const strokes = strokesByScreen[activeScreenId] ?? [];

  // Live in-flight drag offset & magnetic snap guides (committed to hudHistory on pointerUp)
  const [liveDragOffset, setLiveDragOffset] = useState<{
    key: string;
    dx: number;
    dy: number;
  } | null>(null);
  const [draggingWidgetId, setDraggingWidgetId] = useState<string | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuideState | null>(null);

  // Context menu for HUD stage widgets & Layers list items
  const elementContextMenu = useContextMenu<ContextMenuTarget>();

  // Live scanned DOM Parent -> Child tree + measured stage rects
  const [uiTree, setUiTree] = useState<ScannedUiTree>({ roots: [], byId: {}, ordered: [] });
  const [measuredRects, setMeasuredRects] = useState<Record<string, UiElementRect>>({});
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [layoutTick, setLayoutTick] = useState<number>(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const toolsPopoverRef = useRef<HTMLDivElement | null>(null);
  const safeAreaPopoverRef = useRef<HTMLDivElement | null>(null);
  const promptPanelRef = useRef<HTMLDivElement | null>(null);
  const inProgressStrokeRef = useRef<DrawnStroke | null>(null);
  const swipeDragRef = useRef<boolean>(false);
  const widgetDragRef = useRef<{
    widgetId: string;
    widgetLabel: string;
    pickedElementId: string;
    shiftKey: boolean;
    key: string;
    startX: number;
    startY: number;
    origDx: number;
    origDy: number;
    finalDx: number;
    finalDy: number;
    moved: boolean;
    stageWidth: number;
    stageHeight: number;
    origBox: { left: number; top: number; width: number; height: number } | null;
    otherBoxes: { id: string; left: number; top: number; width: number; height: number }[];
  } | null>(null);

  const activeScreen = useMemo(
    () => screens.find((s) => s.id === activeScreenId) ?? screens[0],
    [screens, activeScreenId]
  );

  const activeBackdrop = useMemo(
    () => backdrops.find((b) => b.id === backdropId) ?? backdrops[0],
    [backdrops, backdropId]
  );

  const selectedIds = useMemo(
    () => selectedIdsByScreen[activeScreen.id] ?? [],
    [selectedIdsByScreen, activeScreen.id]
  );

  const effectiveGranularity: PickGranularity = ctrlHeld ? 'deep' : pickGranularity;

  const hoveredElementId = useMemo(() => {
    if (hoveredChain.length === 0 || markupDrawMode || compareActive) return null;
    const clamped = Math.max(0, Math.min(hoveredChain.length - 1, hoverStepIdx));
    return hoveredChain[clamped] ?? null;
  }, [hoveredChain, hoverStepIdx, markupDrawMode, compareActive]);

  const activeNode: UiElementNode | null = useMemo(() => {
    if (activeElementId && uiTree.byId[activeElementId]) return uiTree.byId[activeElementId];
    const lastSel = selectedIds[selectedIds.length - 1];
    if (lastSel && uiTree.byId[lastSel]) return uiTree.byId[lastSel];
    return null;
  }, [activeElementId, selectedIds, uiTree.byId]);

  const selectedWidgetId = activeNode?.widgetId ?? (selectedIds[0] ? uiTree.byId[selectedIds[0]]?.widgetId ?? selectedIds[0] : null);

  const selectedWidget = useMemo(
    () =>
      selectedWidgetId
        ? activeScreen.widgets.find((w) => w.id === selectedWidgetId) ?? null
        : null,
    [activeScreen, selectedWidgetId]
  );

  const promptSegments = useMemo<InlinePromptSegment[]>(() => {
    const saved = draftsByScreen[activeScreen.id];
    if (saved) return saved;
    return getDefaultSegmentsForScreen(activeGame, activeScreen);
  }, [draftsByScreen, activeGame, activeScreen]);

  const setPromptSegments = useCallback(
    (next: InlinePromptSegment[]) => {
      setDraftsByScreen((prev) => ({
        ...prev,
        [activeScreen.id]: next,
      }));
    },
    [activeScreen.id]
  );

  // Keep inline element chips in the prompt cleanly synced with selectedIds
  const syncSelectionAndChips = useCallback(
    (nextIds: string[], focusId?: string | null, replaceOldId?: string) => {
      const deduped = Array.from(new Set(nextIds));
      setSelectedIdsByScreen((prev) => ({
        ...prev,
        [activeScreen.id]: deduped,
      }));
      setActiveElementId(
        focusId !== undefined ? focusId : deduped[deduped.length - 1] ?? null
      );

      setDraftsByScreen((prev) => {
        const current = prev[activeScreen.id] ?? getDefaultSegmentsForScreen(activeGame, activeScreen);
        let updated: InlinePromptSegment[] = [];

        if (replaceOldId && focusId && uiTree.byId[focusId]) {
          let replaced = false;
          for (const seg of current) {
            if (seg.type === 'media' && seg.elementId === replaceOldId) {
              if (!replaced) {
                updated.push(makeElementChip(uiTree.byId[focusId]));
                replaced = true;
              }
            } else if (seg.type === 'media' && seg.elementId && !deduped.includes(seg.elementId)) {
              continue;
            } else {
              updated.push(seg);
            }
          }
          if (!replaced) {
            updated = [makeElementChip(uiTree.byId[focusId]), { type: 'text', text: ' ' }, ...updated];
          }
        } else {
          const existingElementIds = new Set<string>();
          for (const seg of current) {
            if (seg.type === 'media' && seg.elementId) {
              if (deduped.includes(seg.elementId)) {
                updated.push(seg);
                existingElementIds.add(seg.elementId);
              }
            } else {
              updated.push(seg);
            }
          }
          const toAdd = deduped.filter((id) => !existingElementIds.has(id));
          if (toAdd.length > 0) {
            const newChips: InlinePromptSegment[] = toAdd.map((id) => {
              const node = uiTree.byId[id];
              if (node) return makeElementChip(node);
              const w = activeScreen.widgets.find((item) => item.id === id);
              return makeElementChip({
                id,
                label: w?.label ?? id,
                pathLabels: [w?.label ?? id],
              });
            });
            const hasAnyText = updated.some((s) => s.type === 'text' && (s.text || '').trim().length > 0);
            if (!hasAnyText && updated.length === 0) {
              updated = [...newChips, { type: 'text', text: ' ' }];
            } else {
              const last = updated[updated.length - 1];
              const needsSpace =
                last && last.type === 'text' && last.text && !last.text.endsWith(' ');
              updated = [
                ...updated,
                ...(needsSpace ? [{ type: 'text' as const, text: ' ' }] : []),
                ...newChips,
                { type: 'text', text: ' ' },
              ];
            }
          }
        }

        return {
          ...prev,
          [activeScreen.id]: updated,
        };
      });
    },
    [activeGame, activeScreen, uiTree.byId]
  );

  const handleSelectElement = useCallback(
    (elementId: string, multi: boolean) => {
      if (multi) {
        const exists = selectedIds.includes(elementId);
        const next = exists
          ? selectedIds.filter((id) => id !== elementId)
          : [...selectedIds, elementId];
        syncSelectionAndChips(next, exists ? next[next.length - 1] ?? null : elementId);
      } else {
        syncSelectionAndChips([elementId], elementId);
      }
      setQueuedNotice(false);
    },
    [selectedIds, syncSelectionAndChips]
  );

  const handleStepParent = useCallback(() => {
    if (!activeNode?.parentId) return;
    const parentId = activeNode.parentId;
    const next = selectedIds.map((id) => (id === activeNode.id ? parentId : id));
    if (!next.includes(parentId)) next.push(parentId);
    syncSelectionAndChips(next, parentId, activeNode.id);
  }, [activeNode, selectedIds, syncSelectionAndChips]);

  const handleStepChild = useCallback(() => {
    if (!activeNode || activeNode.children.length === 0) return;
    const childId = activeNode.children[0].id;
    const next = selectedIds.map((id) => (id === activeNode.id ? childId : id));
    if (!next.includes(childId)) next.push(childId);
    syncSelectionAndChips(next, childId, activeNode.id);
  }, [activeNode, selectedIds, syncSelectionAndChips]);

  const handlePulseElement = useCallback((elementId: string) => {
    setActiveElementId(elementId);
    setPulsedElementId(elementId);
    setTimeout(() => {
      setPulsedElementId((cur) => (cur === elementId ? null : cur));
    }, 950);
  }, []);

  const handleRemovePromptSegment = useCallback(
    (removed: InlinePromptSegment) => {
      if (removed.elementId) {
        const next = selectedIds.filter((id) => id !== removed.elementId);
        setSelectedIdsByScreen((prev) => ({
          ...prev,
          [activeScreen.id]: next,
        }));
        if (activeElementId === removed.elementId) {
          setActiveElementId(next[next.length - 1] ?? null);
        }
      }
    },
    [selectedIds, activeScreen.id, activeElementId]
  );

  // Global Ctrl+V screenshot paste attaches reference directly into the HUD change prompt box
  useGlobalPaste(
    (files) => {
      const imageFiles = files.filter((f) => f.type.startsWith('image/'));
      const picked = imageFiles.length > 0 ? imageFiles : files;
      if (picked.length === 0) return;

      Promise.all(
        picked.map(
          (file) =>
            new Promise<InlinePromptSegment>((resolve) => {
              const mediaSize = `${Math.max(1, Math.round(file.size / 1024))} KB`;
              const mediaName = file.name || `pasted-hud-ref-${Date.now()}.png`;
              if (file.type.startsWith('image/')) {
                const reader = new FileReader();
                reader.onload = () => {
                  resolve({
                    type: 'media',
                    mediaName,
                    mediaSize,
                    mediaUrl: typeof reader.result === 'string' ? reader.result : undefined,
                  });
                };
                reader.onerror = () => resolve({ type: 'media', mediaName, mediaSize });
                reader.readAsDataURL(file);
              } else {
                resolve({ type: 'media', mediaName, mediaSize });
              }
            })
        )
      ).then((added) => {
        setDraftsByScreen((prev) => {
          const current =
            prev[activeScreen.id] ?? getDefaultSegmentsForScreen(activeGame, activeScreen);
          return {
            ...prev,
            [activeScreen.id]: [...current, ...added, { type: 'text', text: ' ' }],
          };
        });
        showToast(
          `Attached ${added.length} pasted reference ${added.length === 1 ? 'image' : 'images'} to HUD prompt`
        );
      });
    },
    { enabled: true, allowWhenEditable: false }
  );

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const nextScreens = activeGame === 'last-lantern' ? LAST_LANTERN_SCREENS : SPACE_HOOPS_SCREENS;
    const nextBackdrops =
      activeGame === 'last-lantern' ? LAST_LANTERN_BACKDROPS : SPACE_HOOPS_BACKDROPS;
    const initialIds = getInitialSelectedIdsForScreen(activeGame, nextScreens[0]);
    setActiveScreenId(nextScreens[0].id);
    setScreenSearch('');
    setLayerSearch('');
    setBackdropId(nextBackdrops[0].id);
    setUiState('normal');
    setStyleVariant('current');
    setSwipeCompare(false);
    setMockupCompare(false);
    setSwipePct(50);
    setTextScaleIdx(0);
    setActiveDrawTool(null);
    setDrawToolsExpanded(false);
    setInProgressStroke(null);
    inProgressStrokeRef.current = null;
    setHoveredChain([]);
    setActiveElementId(initialIds[0] ?? nextScreens[0].defaultWidgetId);
    setQueuedNotice(false);
    setPositionQueuedNotice(false);
  }, [activeGame]);

  // Close Tools and Safe Area popovers on outside click
  useEffect(() => {
    if (!toolsOpen && !safeAreaOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (toolsOpen && toolsPopoverRef.current && !toolsPopoverRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
      if (
        safeAreaOpen &&
        safeAreaPopoverRef.current &&
        !safeAreaPopoverRef.current.contains(e.target as Node)
      ) {
        setSafeAreaOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [toolsOpen, safeAreaOpen]);

  // Keyboard shortcuts: Ctrl (Deep Select), Alt (Spacing Redlines / Snap Bypass), ArrowUp/Down or [/] (Parent/Child step), Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Control') setCtrlHeld(true);
      if (e.key === 'Alt') setAltHeld(true);

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isEditable =
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        Boolean(target?.isContentEditable);

      if (e.key === 'Escape') {
        if (toolsOpen) {
          setToolsOpen(false);
          return;
        }
        if (safeAreaOpen) {
          setSafeAreaOpen(false);
          return;
        }
        if (activeDrawTool !== null) {
          e.preventDefault();
          setActiveDrawTool(null);
          return;
        }
      }

      if (!isEditable && !markupDrawMode && !compareActive) {
        // Parent / Child stepping during hover OR after click
        if (e.key === 'ArrowUp' || e.key === '[') {
          if (hoveredChain.length > 1) {
            e.preventDefault();
            setHoverStepIdx((idx) => Math.min(hoveredChain.length - 1, idx + 1));
            return;
          }
          if (activeNode?.parentId) {
            e.preventDefault();
            handleStepParent();
            return;
          }
        }
        if (e.key === 'ArrowDown' || e.key === ']') {
          if (hoveredChain.length > 1) {
            e.preventDefault();
            setHoverStepIdx((idx) => Math.max(0, idx - 1));
            return;
          }
          if (activeNode && activeNode.children.length > 0) {
            e.preventDefault();
            handleStepChild();
            return;
          }
        }
        if (e.key.toLowerCase() === 'x' && !e.ctrlKey && !e.metaKey) {
          setShowXRay((v) => !v);
          return;
        }
        if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey) {
          setShowReadabilityPanel((v) => !v);
          return;
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Control') setCtrlHeld(false);
      if (e.key === 'Alt') setAltHeld(false);
    };
    const onBlur = () => {
      setCtrlHeld(false);
      setAltHeld(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    activeDrawTool,
    toolsOpen,
    safeAreaOpen,
    markupDrawMode,
    compareActive,
    hoveredChain,
    activeNode,
    handleStepParent,
    handleStepChild,
  ]);

  // Scan DOM Parent -> Child tree whenever screen / game / state / style changes
  useLayoutEffect(() => {
    const scanned = scanUiElementTree(stageRef.current);
    setUiTree(scanned);
  }, [activeGame, activeScreenId, uiState, styleVariant, compareActive, textScaleIdx, hiddenWidgets]);

  // Re-measure element bounding boxes when layout, selection, hover, offsets, or resize changes
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setLayoutTick((t) => t + 1));
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || compareActive) {
      setMeasuredRects({});
      return;
    }
    const stageRect = stage.getBoundingClientRect();
    setStageSize({ width: stageRect.width, height: stageRect.height });

    const idsToMeasure = new Set<string>();
    for (const id of selectedIds) idsToMeasure.add(id);
    if (hoveredElementId) idsToMeasure.add(hoveredElementId);
    if (showXRay || altHeld) {
      for (const n of uiTree.ordered) idsToMeasure.add(n.id);
    }
    const next: Record<string, UiElementRect> = {};
    idsToMeasure.forEach((id) => {
      const r = measureUiElementRect(stage, id);
      if (r) next[id] = r;
    });
    setMeasuredRects(next);
  }, [
    selectedIds,
    hoveredElementId,
    showXRay,
    altHeld,
    uiTree,
    widgetOffsets,
    liveDragOffset,
    textScaleIdx,
    uiState,
    styleVariant,
    compareActive,
    aspectRatio,
    sidebarOpen,
    sidebarWidth,
    rightPanelWidth,
    hiddenWidgets,
    layoutTick,
  ]);

  const inspectedMetrics: UiElementMetrics | null = useMemo(() => {
    if (!showReadabilityPanel || compareActive) return null;
    const targetId = hoveredElementId || activeNode?.id || selectedIds[selectedIds.length - 1];
    if (!targetId) return null;
    return measureUiElementMetrics(stageRef.current, uiTree.byId[targetId] ?? null);
  }, [
    showReadabilityPanel,
    compareActive,
    hoveredElementId,
    activeNode,
    selectedIds,
    uiTree.byId,
    layoutTick,
    textScaleIdx,
    styleVariant,
    uiState,
  ]);

  // Figma-style Alt+Hover spacing redlines between primary selected element and hovered element / stage edges
  const spacingRedlines = useMemo<RedlineSegment[]>(() => {
    if (!altHeld || draggingWidgetId || markupDrawMode || compareActive) return [];
    const primaryId = activeNode?.id ?? selectedIds[selectedIds.length - 1] ?? null;
    if (!primaryId) return [];
    const a = measuredRects[primaryId];
    if (!a) return [];

    const lines: RedlineSegment[] = [];
    const b =
      hoveredElementId && hoveredElementId !== primaryId
        ? measuredRects[hoveredElementId] ?? null
        : null;

    if (b) {
      const aRight = a.left + a.width;
      const aBottom = a.top + a.height;
      const bRight = b.left + b.width;
      const bBottom = b.top + b.height;

      const overlapYStart = Math.max(a.top, b.top);
      const overlapYEnd = Math.min(aBottom, bBottom);
      const midY =
        overlapYEnd > overlapYStart
          ? (overlapYStart + overlapYEnd) / 2
          : a.top + a.height / 2;

      const overlapXStart = Math.max(a.left, b.left);
      const overlapXEnd = Math.min(aRight, bRight);
      const midX =
        overlapXEnd > overlapXStart
          ? (overlapXStart + overlapXEnd) / 2
          : a.left + a.width / 2;

      // Horizontal gap
      if (b.left >= aRight) {
        const dist = Math.round(b.left - aRight);
        if (dist > 0) lines.push({ x1: aRight, y1: midY, x2: b.left, y2: midY, dist, orientation: 'h' });
      } else if (a.left >= bRight) {
        const dist = Math.round(a.left - bRight);
        if (dist > 0) lines.push({ x1: bRight, y1: midY, x2: a.left, y2: midY, dist, orientation: 'h' });
      } else {
        const leftDiff = Math.round(Math.abs(a.left - b.left));
        if (leftDiff > 0) {
          lines.push({
            x1: Math.min(a.left, b.left),
            y1: a.top + a.height / 2,
            x2: Math.max(a.left, b.left),
            y2: a.top + a.height / 2,
            dist: leftDiff,
            orientation: 'h',
          });
        }
      }

      // Vertical gap
      if (b.top >= aBottom) {
        const dist = Math.round(b.top - aBottom);
        if (dist > 0) lines.push({ x1: midX, y1: aBottom, x2: midX, y2: b.top, dist, orientation: 'v' });
      } else if (a.top >= bBottom) {
        const dist = Math.round(a.top - bBottom);
        if (dist > 0) lines.push({ x1: midX, y1: bBottom, x2: midX, y2: a.top, dist, orientation: 'v' });
      } else {
        const topDiff = Math.round(Math.abs(a.top - b.top));
        if (topDiff > 0) {
          lines.push({
            x1: a.left + a.width / 2,
            y1: Math.min(a.top, b.top),
            x2: a.left + a.width / 2,
            y2: Math.max(a.top, b.top),
            dist: topDiff,
            orientation: 'v',
          });
        }
      }
      return lines;
    }

    // Otherwise show distance from selected element to all 4 stage edges
    if (stageSize.width > 0 && stageSize.height > 0) {
      const cx = a.left + a.width / 2;
      const cy = a.top + a.height / 2;
      const leftDist = Math.round(a.left);
      const rightDist = Math.round(stageSize.width - (a.left + a.width));
      const topDist = Math.round(a.top);
      const bottomDist = Math.round(stageSize.height - (a.top + a.height));
      if (leftDist > 2) lines.push({ x1: 0, y1: cy, x2: a.left, y2: cy, dist: leftDist, orientation: 'h' });
      if (rightDist > 2) lines.push({ x1: a.left + a.width, y1: cy, x2: stageSize.width, y2: cy, dist: rightDist, orientation: 'h' });
      if (topDist > 2) lines.push({ x1: cx, y1: 0, x2: cx, y2: a.top, dist: topDist, orientation: 'v' });
      if (bottomDist > 2) lines.push({ x1: cx, y1: a.top + a.height, x2: cx, y2: stageSize.height, dist: bottomDist, orientation: 'v' });
    }
    return lines;
  }, [
    altHeld,
    draggingWidgetId,
    markupDrawMode,
    compareActive,
    activeNode,
    selectedIds,
    hoveredElementId,
    measuredRects,
    stageSize,
  ]);

  const groupedScreens = useMemo(() => {
    const q = screenSearch.trim().toLowerCase();
    const matching = q
      ? screens.filter((s) =>
          `${s.label} ${s.flowGroup} ${s.widgets.map((w) => w.label).join(' ')}`
            .toLowerCase()
            .includes(q)
        )
      : screens;
    return SCREEN_FLOW_ORDER.map((group) => ({
      group,
      items: matching.filter((s) => s.flowGroup === group),
    })).filter((g) => g.items.length > 0);
  }, [screens, screenSearch]);

  const filteredLayerRoots = useMemo(() => {
    const q = layerSearch.trim().toLowerCase();
    if (!q) return uiTree.roots;
    const filterTree = (nodes: UiElementNode[]): UiElementNode[] => {
      const res: UiElementNode[] = [];
      for (const n of nodes) {
        const filteredKids = filterTree(n.children);
        if (n.label.toLowerCase().includes(q) || filteredKids.length > 0) {
          res.push({ ...n, children: filteredKids });
        }
      }
      return res;
    };
    return filterTree(uiTree.roots);
  }, [uiTree.roots, layerSearch]);

  const textScale = TEXT_SCALE_STEPS[textScaleIdx];
  const altStyleLabel = activeGame === 'last-lantern' ? 'Parchment' : 'Glass';

  const handleSelectScreen = (screen: ScreenDef) => {
    setActiveScreenId(screen.id);
    setHoveredChain([]);
    setSelectedIdsByScreen((prev) => {
      if (prev[screen.id]) return prev;
      return {
        ...prev,
        [screen.id]: getInitialSelectedIdsForScreen(activeGame, screen),
      };
    });
    const nextActive =
      (selectedIdsByScreen[screen.id] ?? getInitialSelectedIdsForScreen(activeGame, screen))[0] ??
      screen.defaultWidgetId;
    setActiveElementId(nextActive);
    setPositionQueuedNotice(false);
    setQueuedNotice(false);
  };

  const toSvgCoords = (e: React.PointerEvent<SVGSVGElement>): StrokePoint => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 1000;
    const y = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 562.5;
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!activeDrawTool) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toSvgCoords(e);
    const id = `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const targetLabel = activeNode?.label ?? selectedWidget?.label ?? activeScreen.label;

    if (activeDrawTool === 'pin') {
      inProgressStrokeRef.current = null;
      setInProgressStroke(null);
      hudHistory.commit((prev) => {
        const existing = prev.strokesByScreen[activeScreenId] ?? [];
        const nextPinNum = existing.filter((s) => s.kind === 'pin').length + 1;
        return {
          ...prev,
          strokesByScreen: {
            ...prev.strokesByScreen,
            [activeScreenId]: [
              ...existing,
              {
                id,
                kind: 'pin',
                points: [pt],
                pinIndex: nextPinNum,
                tag: `Pin #${nextPinNum}: ${targetLabel}`,
              },
            ],
          },
        };
      }, `drop pin on ${targetLabel}`);
      return;
    }

    const nextStroke: DrawnStroke = {
      id,
      kind: activeDrawTool,
      points: [pt, pt],
      tag: `${activeDrawTool}: ${targetLabel}`,
    };
    inProgressStrokeRef.current = nextStroke;
    setInProgressStroke(nextStroke);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!activeDrawTool || !inProgressStrokeRef.current) return;
    const pt = toSvgCoords(e);
    const cur = inProgressStrokeRef.current;
    const updated: DrawnStroke =
      cur.kind === 'freehand'
        ? { ...cur, points: [...cur.points, pt] }
        : { ...cur, points: [cur.points[0], pt] };
    inProgressStrokeRef.current = updated;
    setInProgressStroke(updated);
  };

  const handlePointerUp = () => {
    const finished = inProgressStrokeRef.current;
    if (!finished) return;
    inProgressStrokeRef.current = null;
    setInProgressStroke(null);
    hudHistory.commit(
      (prev) => ({
        ...prev,
        strokesByScreen: {
          ...prev.strokesByScreen,
          [activeScreenId]: [...(prev.strokesByScreen[activeScreenId] ?? []), finished],
        },
      }),
      `draw ${finished.kind} markup`
    );
  };

  const handleDeleteStroke = (strokeId: string) => {
    hudHistory.commit(
      (prev) => ({
        ...prev,
        strokesByScreen: {
          ...prev.strokesByScreen,
          [activeScreenId]: (prev.strokesByScreen[activeScreenId] ?? []).filter(
            (s) => s.id !== strokeId
          ),
        },
      }),
      'remove markup'
    );
  };

  const handleClearScreenStrokes = () => {
    if (strokes.length === 0) return;
    hudHistory.commit(
      (prev) => ({
        ...prev,
        strokesByScreen: {
          ...prev.strokesByScreen,
          [activeScreenId]: [],
        },
      }),
      'clear markups'
    );
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipeDragRef.current && stageRef.current) {
      const rect = stageRef.current.getBoundingClientRect();
      const nextPct = Math.min(
        90,
        Math.max(10, ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100)
      );
      setSwipePct(nextPct);
      return;
    }

    const drag = widgetDragRef.current;
    if (drag) {
      let deltaX = e.clientX - drag.startX;
      let deltaY = e.clientY - drag.startY;
      if (!drag.moved && Math.hypot(deltaX, deltaY) < 5) return;
      if (!drag.moved) {
        drag.moved = true;
        setDraggingWidgetId(drag.widgetId);
        setPositionQueuedNotice(false);
      }

      // Shift locks movement cleanly to X or Y axis
      let axisLock: 'x' | 'y' | undefined;
      if (e.shiftKey) {
        if (Math.abs(deltaX) >= Math.abs(deltaY)) {
          deltaY = 0;
          axisLock = 'x';
        } else {
          deltaX = 0;
          axisLock = 'y';
        }
      }

      let nextDx = Math.max(-280, Math.min(280, drag.origDx + deltaX));
      let nextDy = Math.max(-180, Math.min(180, drag.origDy + deltaY));
      let guideX: number | undefined;
      let guideY: number | undefined;

      // Magnetic snapping to stage center lines, safe area guides, and neighbor widget edges (Alt disables)
      if (!e.altKey && drag.origBox && drag.stageWidth > 0 && drag.stageHeight > 0) {
        const curLeft = drag.origBox.left + (nextDx - drag.origDx);
        const curTop = drag.origBox.top + (nextDy - drag.origDy);
        const w = drag.origBox.width;
        const h = drag.origBox.height;

        const xTargets: number[] = [drag.stageWidth / 2];
        const yTargets: number[] = [drag.stageHeight / 2];
        if (showSafeArea) {
          xTargets.push(drag.stageWidth * 0.05, drag.stageWidth * 0.95);
          yTargets.push(drag.stageHeight * 0.05, drag.stageHeight * 0.95);
        }
        for (const ob of drag.otherBoxes) {
          xTargets.push(ob.left, ob.left + ob.width / 2, ob.left + ob.width);
          yTargets.push(ob.top, ob.top + ob.height / 2, ob.top + ob.height);
        }

        if (axisLock !== 'y') {
          let bestDiffX = SNAP_THRESHOLD_PX + 1;
          let snapAdjustX = 0;
          const myXPoints = [curLeft, curLeft + w / 2, curLeft + w];
          for (const tx of xTargets) {
            for (const mx of myXPoints) {
              const diff = tx - mx;
              if (Math.abs(diff) < Math.abs(bestDiffX) && Math.abs(diff) <= SNAP_THRESHOLD_PX) {
                bestDiffX = diff;
                snapAdjustX = diff;
                guideX = tx;
              }
            }
          }
          if (guideX !== undefined) {
            nextDx = Math.max(-280, Math.min(280, nextDx + snapAdjustX));
          }
        }

        if (axisLock !== 'x') {
          let bestDiffY = SNAP_THRESHOLD_PX + 1;
          let snapAdjustY = 0;
          const myYPoints = [curTop, curTop + h / 2, curTop + h];
          for (const ty of yTargets) {
            for (const my of myYPoints) {
              const diff = ty - my;
              if (Math.abs(diff) < Math.abs(bestDiffY) && Math.abs(diff) <= SNAP_THRESHOLD_PX) {
                bestDiffY = diff;
                snapAdjustY = diff;
                guideY = ty;
              }
            }
          }
          if (guideY !== undefined) {
            nextDy = Math.max(-180, Math.min(180, nextDy + snapAdjustY));
          }
        }
      }

      drag.finalDx = nextDx;
      drag.finalDy = nextDy;
      setLiveDragOffset({ key: drag.key, dx: nextDx, dy: nextDy });
      setSnapGuides(
        guideX !== undefined || guideY !== undefined || axisLock || e.altKey
          ? { x: guideX, y: guideY, axisLock, snapBypassed: e.altKey }
          : null
      );
      return;
    }

    if (markupDrawMode || compareActive) {
      if (hoveredChain.length > 0) setHoveredChain([]);
      return;
    }

    const chain = getUiChainFromTarget(e.target);
    const sameLeaf = chain[0] === hoveredChain[0] && chain.length === hoveredChain.length;
    if (!sameLeaf) {
      setHoveredChain(chain);
      const deepNow = e.ctrlKey || pickGranularity === 'deep';
      setHoverStepIdx(deepNow ? 0 : Math.max(0, chain.length - 1));
    }
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.altKey || hoveredChain.length <= 1 || markupDrawMode || compareActive) return;
    e.preventDefault();
    setHoverStepIdx((idx) =>
      e.deltaY < 0
        ? Math.min(hoveredChain.length - 1, idx + 1)
        : Math.max(0, idx - 1)
    );
  };

  const handleStagePointerUp = () => {
    swipeDragRef.current = false;
    const drag = widgetDragRef.current;
    if (drag) {
      if (drag.moved) {
        const committedDx = drag.finalDx;
        const committedDy = drag.finalDy;
        hudHistory.commit(
          (prev) => ({
            ...prev,
            widgetOffsets: {
              ...prev.widgetOffsets,
              [drag.key]: { dx: committedDx, dy: committedDy },
            },
          }),
          `move ${drag.widgetLabel}`
        );
      } else {
        handleSelectElement(drag.pickedElementId, drag.shiftKey);
      }
      widgetDragRef.current = null;
      setDraggingWidgetId(null);
      setLiveDragOffset(null);
      setSnapGuides(null);
    }
  };

  const startWidgetPointerDown = (
    e: React.PointerEvent<HTMLElement>,
    widgetId: string
  ) => {
    if (e.button !== 0) return;
    if (markupDrawMode || compareActive) return;
    e.stopPropagation();

    const chain = getUiChainFromTarget(e.target);
    let pickedElementId = widgetId;
    if (chain.length > 0) {
      const sameHovered =
        chain[0] === hoveredChain[0] && chain.length === hoveredChain.length;
      if (e.ctrlKey) {
        pickedElementId = chain[0];
      } else if (sameHovered) {
        const clamped = Math.max(0, Math.min(chain.length - 1, hoverStepIdx));
        pickedElementId = chain[clamped];
      } else {
        pickedElementId =
          pickGranularity === 'deep' ? chain[0] : chain[chain.length - 1];
      }
    }

    const key = `${activeScreen.id}:${widgetId}`;
    // Locked widgets can still be clicked/selected, but not dragged
    if (lockedWidgets[key]) {
      handleSelectElement(pickedElementId, e.shiftKey);
      return;
    }

    const existing = widgetOffsets[key] ?? { dx: 0, dy: 0 };
    const widgetLabel =
      activeScreen.widgets.find((w) => w.id === widgetId)?.label ?? widgetId;
    const stageEl = stageRef.current;
    const stageRect = stageEl?.getBoundingClientRect();
    const origBox = measureUiElementRect(stageEl, widgetId);
    const otherBoxes: { id: string; left: number; top: number; width: number; height: number }[] = [];
    if (stageEl) {
      for (const w of activeScreen.widgets) {
        if (w.id === widgetId || hiddenWidgets[`${activeScreen.id}:${w.id}`]) continue;
        const r = measureUiElementRect(stageEl, w.id);
        if (r) otherBoxes.push(r);
      }
    }

    widgetDragRef.current = {
      widgetId,
      widgetLabel,
      pickedElementId,
      shiftKey: e.shiftKey,
      key,
      startX: e.clientX,
      startY: e.clientY,
      origDx: existing.dx,
      origDy: existing.dy,
      finalDx: existing.dx,
      finalDy: existing.dy,
      moved: false,
      stageWidth: stageRect?.width ?? 0,
      stageHeight: stageRect?.height ?? 0,
      origBox,
      otherBoxes,
    };
  };

  const getEffectiveOffset = (key: string): WidgetOffset => {
    if (liveDragOffset && liveDragOffset.key === key) {
      return { dx: liveDragOffset.dx, dy: liveDragOffset.dy };
    }
    return widgetOffsets[key] ?? { dx: 0, dy: 0 };
  };

  const selectedOffsetKey = selectedWidget ? `${activeScreen.id}:${selectedWidget.id}` : null;
  const selectedOffset: WidgetOffset = selectedOffsetKey
    ? getEffectiveOffset(selectedOffsetKey)
    : { dx: 0, dy: 0 };
  const hasMovedSelectedWidget = Math.hypot(selectedOffset.dx, selectedOffset.dy) >= 6;

  const hasAnyMovedOnScreen = useMemo(
    () =>
      activeScreen.widgets.some((w) => {
        const off = widgetOffsets[`${activeScreen.id}:${w.id}`];
        return off ? Math.hypot(off.dx, off.dy) >= 2 : false;
      }),
    [activeScreen, widgetOffsets]
  );

  const handleQueueNewPosition = () => {
    if (!selectedWidget || !hasMovedSelectedWidget) return;
    const horiz =
      Math.abs(selectedOffset.dx) >= 4
        ? `${Math.abs(Math.round(selectedOffset.dx))}px ${selectedOffset.dx > 0 ? 'right' : 'left'}`
        : null;
    const vert =
      Math.abs(selectedOffset.dy) >= 4
        ? `${Math.abs(Math.round(selectedOffset.dy))}px ${selectedOffset.dy > 0 ? 'down' : 'up'}`
        : null;
    const deltaDesc = [horiz, vert].filter(Boolean).join(', ');

    onAddToReviewQueue({
      targetId: `${activeScreen.id}:${selectedWidget.id}:move`,
      targetName: `${selectedWidget.label} · Reposition`,
      tab: 'ui-hud',
      note: `[${activeScreen.label} · Layout Move · ${propagation}] Move "${selectedWidget.label}" ${deltaDesc} from its original spot (Before → Here).`,
      attachments: [],
      action: 'note',
    });
    setPositionQueuedNotice(true);
    setTimeout(() => setPositionQueuedNotice(false), 2200);
  };

  const handleResetWidgetPosition = useCallback(
    (widgetId: string, label?: string) => {
      const key = `${activeScreen.id}:${widgetId}`;
      if (!widgetOffsets[key]) return;
      hudHistory.commit((prev) => {
        const nextOffsets = { ...prev.widgetOffsets };
        delete nextOffsets[key];
        return { ...prev, widgetOffsets: nextOffsets };
      }, `reset ${label ?? widgetId} position`);
      setPositionQueuedNotice(false);
    },
    [activeScreen.id, widgetOffsets, hudHistory]
  );

  const handleResetSelectedPosition = () => {
    if (!selectedWidget) return;
    handleResetWidgetPosition(selectedWidget.id, selectedWidget.label);
  };

  const handleResetAllPositions = () => {
    if (!hasAnyMovedOnScreen) return;
    hudHistory.commit((prev) => {
      const nextOffsets = { ...prev.widgetOffsets };
      for (const w of activeScreen.widgets) {
        delete nextOffsets[`${activeScreen.id}:${w.id}`];
      }
      return { ...prev, widgetOffsets: nextOffsets };
    }, `reset all ${activeScreen.label} positions`);
    setPositionQueuedNotice(false);
    showToast('Reset all HUD positions (Ctrl+Z to undo)');
    onTriggerUndoToast?.(`Reset all ${activeScreen.label} HUD positions`, () => {
      hudHistory.undo();
    });
  };

  const handleTriggerHitPulse = () => {
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    setPulseActive(false);
    requestAnimationFrame(() => {
      setPulseActive(true);
      pulseTimerRef.current = window.setTimeout(() => {
        setPulseActive(false);
        pulseTimerRef.current = null;
      }, 900);
    });
  };

  const handleAddQueue = () => {
    const serializedNote = promptSegments
      .map((seg) => {
        if (seg.type !== 'media') return seg.text || '';
        if (seg.elementId) {
          return `[UI: ${seg.elementPath || seg.elementLabel || seg.elementId}]`;
        }
        return `[${seg.mediaName}${seg.mediaSize ? ` · ${seg.mediaSize}` : ''}]`;
      })
      .join('')
      .trim();

    if (!serializedNote) return;

    const attachments: AttachedMedia[] = promptSegments
      .filter((s) => s.type === 'media' && !s.elementId && s.mediaName)
      .map((s) => ({ name: s.mediaName!, previewUrl: s.mediaUrl }));

    // Silent structured element metadata (clean UI, exact hierarchy & sizing in payload)
    const selectedMeta = selectedIds
      .map((id) => {
        const node = uiTree.byId[id];
        const m = measureUiElementMetrics(stageRef.current, node ?? null);
        return node
          ? `${node.id} (${node.pathLabels.join(' › ')}${
              m
                ? ` · ${m.width}x${m.height}px${m.contrastRatio !== null ? ` · contrast ${m.contrastRatio}:1` : ''}`
                : ''
            })`
          : id;
      })
      .filter(Boolean);

    const targetLabel =
      selectedIds.length > 1
        ? `${selectedIds.length} UI elements · ${activeScreen.label}`
        : activeNode
          ? `${activeNode.label} · ${activeScreen.label}`
          : activeScreen.label;

    const propTag =
      propagation === 'global_consistent' ? 'Scope: All matching screens' : 'Scope: This screen only';

    onAddToReviewQueue({
      targetId: `${activeScreen.id}:${selectedIds.join('+') || 'screen'}`,
      targetName: targetLabel,
      tab: 'ui-hud',
      note: `[${activeScreen.label} · ${
        styleVariant === 'current' ? 'Current' : altStyleLabel
      } · ${uiState} · ${Math.round(textScale * 100)}% text · ${propTag}${
        selectedMeta.length > 0 ? ` · Target UI Elements: ${selectedMeta.join(' | ')}` : ''
      }${
        strokes.length > 0 ? ` · ${strokes.length} markup${strokes.length === 1 ? '' : 's'}` : ''
      }] ${serializedNote}`,
      attachments,
      action: 'note',
    });

    setQueuedNotice(true);
    setTimeout(() => setQueuedNotice(false), 2000);
  };

  // Context menu items for right-clicking HUD elements on stage or in Layers list
  const contextMenuItems = useMemo<ContextMenuItem[]>(() => {
    const target = elementContextMenu.state.target;
    if (!target) return [];
    const widgetKey = `${activeScreen.id}:${target.widgetId}`;
    const isLocked = Boolean(lockedWidgets[widgetKey]);
    const isHidden = Boolean(hiddenWidgets[widgetKey]);
    const offset = widgetOffsets[widgetKey];
    const hasMoved = offset ? Math.hypot(offset.dx, offset.dy) >= 2 : false;

    return [
      {
        id: 'focus-select',
        label: 'Focus / Select Element',
        icon: <Crosshair className="w-3.5 h-3.5" />,
        onSelect: () => {
          handleSelectElement(target.elementId, false);
          handlePulseElement(target.elementId);
        },
      },
      {
        id: 'reset-pos',
        label: 'Reset Element Position',
        icon: <RotateCcw className="w-3.5 h-3.5" />,
        disabled: !hasMoved,
        onSelect: () => handleResetWidgetPosition(target.widgetId, target.label),
      },
      {
        id: 'toggle-lock',
        label: isLocked ? 'Unlock Position' : 'Lock Position',
        icon: isLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />,
        onSelect: () => {
          setLockedWidgets((prev) => ({ ...prev, [widgetKey]: !prev[widgetKey] }));
          showToast(isLocked ? `Unlocked ${target.label}` : `Locked ${target.label}`);
        },
      },
      {
        id: 'toggle-hide',
        label: isHidden ? 'Show Element' : 'Hide Element',
        icon: isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />,
        onSelect: () => {
          setHiddenWidgets((prev) => ({ ...prev, [widgetKey]: !prev[widgetKey] }));
          showToast(isHidden ? `Showing ${target.label}` : `Hidden ${target.label}`);
        },
      },
      {
        id: 'copy-name',
        label: 'Copy Element Name',
        icon: <Copy className="w-3.5 h-3.5" />,
        dividerBefore: true,
        onSelect: () => {
          if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(target.label).catch(() => {});
          }
          showToast(`Copied "${target.label}"`);
        },
      },
      {
        id: 'request-change',
        label: 'Request Change in Prompt',
        icon: <MessageSquarePlus className="w-3.5 h-3.5" />,
        onSelect: () => {
          handleSelectElement(target.elementId, false);
          requestAnimationFrame(() => {
            const editable = promptPanelRef.current?.querySelector<HTMLElement>(
              '[contenteditable="true"], textarea'
            );
            editable?.focus();
          });
        },
      },
      {
        id: 'queue-revert',
        label: 'Queue Revert',
        icon: <RotateCcw className="w-3.5 h-3.5" />,
        danger: true,
        dividerBefore: true,
        onSelect: () => {
          onAddToReviewQueue({
            targetId: `${activeScreen.id}:${target.elementId}:revert`,
            targetName: `${target.label} · Revert`,
            tab: 'ui-hud',
            note: `[${activeScreen.label} · Revert] Revert "${target.label}" back to its previous approved layout and styling.`,
            attachments: [],
            action: 'revert',
          });
          showToast(`Queued revert for ${target.label}`);
        },
      },
    ];
  }, [
    elementContextMenu.state.target,
    activeScreen.id,
    activeScreen.label,
    lockedWidgets,
    hiddenWidgets,
    widgetOffsets,
    handleSelectElement,
    handlePulseElement,
    handleResetWidgetPosition,
    onAddToReviewQueue,
    showToast,
  ]);

  const isGamepad = uiState === 'gamepad';
  const isLow = uiState === 'low';
  const isBoss = uiState === 'boss';

  // Selection outlines are rendered crisply in the dedicated stage overlay for exact parent/child targeting
  const widgetRing = (_id: string) => '';

  const groundCls = darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#f8f9fb] text-[#111827]';
  const panelCls = darkMode ? 'bg-slate-900 border-slate-700' : 'bg-white border-[#e5e7eb]';
  const mutedTextCls = darkMode ? 'text-slate-300' : 'text-[#4b5563]';
  const subtleWellCls = darkMode
    ? 'bg-slate-800 border-slate-700'
    : 'bg-[#f8f9fb] border-[#e5e7eb]';

  const stateOptions: { id: UiStateMode; label: string }[] =
    activeGame === 'last-lantern'
      ? [
          { id: 'normal', label: 'Normal' },
          { id: 'low', label: 'Low' },
          { id: 'boss', label: 'Boss' },
          { id: 'gamepad', label: 'Pad' },
        ]
      : [
          { id: 'normal', label: 'Normal' },
          { id: 'low', label: '3s' },
          { id: 'boss', label: 'OT' },
          { id: 'gamepad', label: 'Pad' },
        ];

  const hasPromptContent = Boolean(
    promptSegments.some(
      (s) => (s.type === 'text' && (s.text || '').trim().length > 0) || s.type === 'media'
    )
  );

  // Reusable wrapper: Drag-to-Reposition Ghost (Before -> Here) + live A-/A+ text scaling + Context Menu + Hit Pulse
  const renderDraggableWidget = (
    widgetId: string,
    renderContent: (isGhost: boolean) => React.ReactNode,
    interactive: boolean
  ) => {
    const key = `${activeScreen.id}:${widgetId}`;
    const offset = getEffectiveOffset(key);
    const moved = Math.hypot(offset.dx, offset.dy) >= 6;
    const isDragging = draggingWidgetId === widgetId;
    const isLocked = Boolean(lockedWidgets[key]);
    const isHidden = Boolean(hiddenWidgets[key]);
    const widgetLabel =
      activeScreen.widgets.find((w) => w.id === widgetId)?.label ?? widgetId;

    // Realistic Hit / State Pulse reaction per widget role (skips motion when reduced motion is preferred)
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const pulseMotionClass = (() => {
      if (!pulseActive) return '';
      if (widgetId === 'lantern-health' || widgetId === 'stamina-bar') {
        return prefersReducedMotion
          ? 'ring-2 ring-rose-400/90 rounded-lg'
          : '-translate-x-1 ring-2 ring-rose-400/90 rounded-lg';
      }
      if (widgetId === 'gold-counter' || widgetId === 'scoreboard') {
        return prefersReducedMotion
          ? 'ring-2 ring-amber-400/90 rounded-xl'
          : 'scale-[1.06] ring-2 ring-amber-400/90 rounded-xl';
      }
      if (widgetId === 'build-bar' || widgetId === 'shot-meter' || widgetId === 'tower-panel') {
        return prefersReducedMotion
          ? 'ring-2 ring-sky-400/80 rounded-xl'
          : 'scale-[1.03] ring-2 ring-sky-400/80 rounded-xl';
      }
      if (widgetId === activeScreen.defaultWidgetId) {
        return prefersReducedMotion
          ? 'ring-2 ring-amber-400/80 rounded-xl'
          : 'scale-[1.03] ring-2 ring-amber-400/80 rounded-xl';
      }
      return '';
    })();

    return (
      <div className="relative inline-block">
        {/* Soft dimmed ghost left in original spot + subtle dotted arrow Before -> Here */}
        {moved && !isHidden && (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none select-none opacity-35 saturate-50 border border-dashed border-amber-300/80 rounded-xl relative"
              style={{ zoom: textScale }}
            >
              {renderContent(true)}
              <span className="absolute -top-2.5 left-2 px-1.5 py-0.5 rounded bg-black/75 text-amber-200 text-[9px] font-semibold tracking-wide">
                Before
              </span>
            </div>

            {/* Subtle dotted arrow connecting original center to moved center */}
            <svg
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 overflow-visible pointer-events-none z-20"
              width="1"
              height="1"
            >
              <line
                x1="0"
                y1="0"
                x2={offset.dx}
                y2={offset.dy}
                stroke="#fbbf24"
                strokeWidth="2"
                strokeDasharray="4 4"
                strokeLinecap="round"
              />
              <circle cx="0" cy="0" r="3" fill="#fbbf24" opacity="0.8" />
              <circle cx={offset.dx} cy={offset.dy} r="3.5" fill="#fbbf24" />
            </svg>

            <div
              aria-hidden="true"
              style={{
                left: `calc(50% + ${offset.dx / 2}px)`,
                top: `calc(50% + ${offset.dy / 2}px)`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-40 px-2 py-0.5 rounded-full bg-[#111827]/95 border border-amber-300/75 text-amber-200 text-[10px] font-medium whitespace-nowrap shadow-md"
            >
              Before → Here
            </div>
          </>
        )}

        {/* Live Pickable & Draggable HUD Component */}
        <div
          data-ui-id={interactive ? widgetId : undefined}
          data-ui-label={interactive ? widgetLabel : undefined}
          data-ui-widget={interactive ? widgetId : undefined}
          onPointerDown={interactive && !isHidden ? (e) => startWidgetPointerDown(e, widgetId) : undefined}
          onContextMenu={
            interactive && !compareActive
              ? (e) => {
                  const chain = getUiChainFromTarget(e.target);
                  const elementId =
                    effectiveGranularity === 'deep' && chain.length > 0 ? chain[0] : widgetId;
                  const node = uiTree.byId[elementId];
                  elementContextMenu.openMenu(e, {
                    elementId,
                    widgetId,
                    label: node?.label ?? widgetLabel,
                  });
                }
              : undefined
          }
          style={{
            transform: moved ? `translate3d(${offset.dx}px, ${offset.dy}px, 0)` : undefined,
          }}
          className={`${moved ? 'absolute inset-0 z-30' : 'relative z-10'} transition-opacity duration-150 ${
            isHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
          } ${
            interactive && !markupDrawMode && !compareActive && !isHidden
              ? isLocked
                ? 'cursor-default'
                : isDragging
                  ? 'cursor-grabbing'
                  : 'cursor-pointer'
              : ''
          }`}
        >
          <div
            style={{ zoom: textScale }}
            className={`transition-transform duration-150 ${pulseMotionClass}`}
          >
            {renderContent(false)}
          </div>
          {interactive && isLocked && !isHidden && !compareActive && (
            <span
              aria-hidden="true"
              className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-slate-900/90 border border-amber-400/70 text-amber-300 flex items-center justify-center shadow-sm pointer-events-none"
            >
              <Lock className="w-2.5 h-2.5" />
            </span>
          )}
        </div>
      </div>
    );
  };

  // Stylized Target HUD Mockup layer for the Target HUD Mockup vs Live HUD curtain compare
  const renderTargetHudMockup = () => {
    const isLantern = activeGame === 'last-lantern';
    const frameTone = isLantern
      ? 'border-amber-300/75 bg-[#1b140d]/80 text-amber-100'
      : 'border-sky-300/75 bg-[#091224]/80 text-sky-100';
    const accentBg = isLantern ? 'bg-amber-400/25 border-amber-300/50' : 'bg-sky-400/25 border-sky-300/50';
    const subTone = isLantern ? 'text-amber-200/80' : 'text-sky-200/80';

    if (activeScreen.id === 'll-hud') {
      return (
        <div className="absolute inset-0 p-4 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div className={`rounded-xl border-2 border-dashed px-3.5 py-2.5 backdrop-blur-xs ${frameTone}`}>
              <div className="flex items-center gap-2.5">
                <div className={`w-7 h-7 rounded-md border flex items-center justify-center ${accentBg}`}>
                  <Flame className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[12px] font-semibold tracking-wide">Lantern Flame · Target</div>
                  <div className="w-[146px] h-2 rounded-full bg-black/40 mt-1 overflow-hidden">
                    <div className="w-[82%] h-full bg-amber-300 rounded-full" />
                  </div>
                </div>
                <div className="pl-2.5 border-l border-amber-300/35">
                  <div className={`text-[9.5px] uppercase tracking-wider ${subTone}`}>Wave</div>
                  <div className="text-[13px] font-bold tabular-nums">6 / 10</div>
                </div>
              </div>
            </div>

            <div className={`rounded-xl border-2 border-dashed px-3.5 py-2.5 backdrop-blur-xs ${frameTone}`}>
              <div className="flex items-center gap-3">
                <div>
                  <div className={`text-[9.5px] uppercase tracking-wider ${subTone}`}>Gold</div>
                  <div className="text-[15px] font-bold tabular-nums">245</div>
                </div>
                <div className="h-6 w-px bg-amber-300/35" />
                <div>
                  <div className={`text-[9.5px] uppercase tracking-wider ${subTone}`}>Embers</div>
                  <div className="text-[15px] font-bold tabular-nums">14</div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end pr-3">
            <div className={`w-[248px] rounded-xl border-2 border-dashed p-3 backdrop-blur-xs ${frameTone}`}>
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] font-semibold">Bombard Cannon</span>
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${accentBg}`}>
                  Target Spec
                </span>
              </div>
              <div className={`text-[11px] mt-1 ${subTone}`}>High-contrast primary upgrade CTA</div>
              <div className="grid grid-cols-2 gap-1.5 mt-2.5">
                <div className="rounded-md py-1.5 text-center text-[11px] font-bold bg-amber-400 text-[#1b120b]">
                  Upgrade · 120g
                </div>
                <div className="rounded-md py-1.5 text-center text-[11px] font-medium border border-amber-300/45">
                  Sell · +75g
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-center">
            <div className={`rounded-xl border-2 border-dashed px-3 py-2 flex items-center gap-2 backdrop-blur-xs ${frameTone}`}>
              {['Archer 60g', 'Bombard 95g', 'Spire 110g', 'Guard 140g'].map((slot, i) => (
                <div key={slot} className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium ${accentBg}`}>
                  [{i + 1}] {slot}
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (activeScreen.id === 'sh-hud') {
      return (
        <div className="absolute inset-0 p-4 flex flex-col justify-between">
          <div className="grid grid-cols-3 items-start gap-3">
            <div className={`justify-self-start rounded-xl border-2 border-dashed px-3 py-2 backdrop-blur-xs ${frameTone}`}>
              <div className="text-[11.5px] font-semibold">Guard #7 · Boost Target</div>
              <div className="w-[126px] h-2 rounded-full bg-black/40 mt-1.5 overflow-hidden">
                <div className="w-[85%] h-full bg-sky-300 rounded-full" />
              </div>
            </div>

            <div className={`justify-self-center rounded-xl border-2 border-dashed px-4 py-2 flex items-center gap-4 backdrop-blur-xs ${frameTone}`}>
              <div className="text-right">
                <div className={`text-[10px] ${subTone}`}>Guard #7</div>
                <div className="text-[20px] font-bold tabular-nums leading-none">14</div>
              </div>
              <div className={`px-3 py-1 rounded-lg border text-center ${accentBg}`}>
                <div className="text-[9.5px] uppercase tracking-wider">Shot Clock</div>
                <div className="text-[16px] font-bold tabular-nums">11.4</div>
              </div>
              <div>
                <div className={`text-[10px] ${subTone}`}>Mech #21</div>
                <div className="text-[20px] font-bold tabular-nums leading-none">12</div>
              </div>
            </div>

            <div />
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className={`rounded-xl border-2 border-dashed px-3 py-2 backdrop-blur-xs ${frameTone}`}>
              <div className="text-[11px] font-semibold">Shot Release · Green Window</div>
              <div className="w-[168px] h-2.5 rounded-full bg-black/40 mt-1.5 relative overflow-hidden">
                <div className="absolute left-[64%] w-[20%] inset-y-0 bg-emerald-300" />
              </div>
            </div>
            <div className={`rounded-xl border-2 border-dashed px-3 py-2 flex items-center gap-2 text-[11px] font-medium backdrop-blur-xs ${frameTone}`}>
              <span className={`px-2 py-0.5 rounded border ${accentBg}`}>Space · Shoot</span>
              <span className={`px-2 py-0.5 rounded border ${accentBg}`}>Shift · Dunk</span>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="absolute inset-0 p-6 flex items-center justify-center">
        <div className={`w-[420px] rounded-2xl border-2 border-dashed p-5 space-y-3 backdrop-blur-xs ${frameTone}`}>
          <div className="flex items-center justify-between">
            <span className="text-[14px] font-semibold">{activeScreen.label} · Target Mockup</span>
            <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${accentBg}`}>
              Approved Spec
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {activeScreen.widgets.map((w) => (
              <div key={w.id} className={`rounded-lg border px-2.5 py-2 text-[11.5px] font-medium ${accentBg}`}>
                {w.label}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  // Renders all HUD screens for a given StyleVariant ('current' or 'alt')
  const renderHudScreens = (variant: StyleVariant, interactive: boolean) => {
    const isAltStyle = variant === 'alt';

    const llCardStyle = isAltStyle
      ? 'bg-[#f3e6cc]/95 text-[#2c1b10] border-[#8b5e34] shadow-[0_6px_20px_rgba(24,14,6,0.45)]'
      : 'bg-[#17120e]/88 text-[#f8f1e5] border-[#d99b4e]/45 shadow-[0_6px_20px_rgba(0,0,0,0.5)] backdrop-blur-sm';

    const llSubText = isAltStyle ? 'text-[#6b4423]' : 'text-[#d8c4a6]';

    const shCardStyle = isAltStyle
      ? 'bg-slate-950/75 text-white border-sky-300/50 backdrop-blur-md shadow-[0_8px_24px_rgba(15,23,42,0.5)]'
      : 'bg-[#0b101b]/90 text-white border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.55)]';

    return (
      <>
        {/* === LAST LANTERN SCREENS === */}
        {activeGame === 'last-lantern' && activeScreen.id === 'll-hud' && (
          <div className="absolute inset-0 p-4 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-3">
              {/* Lantern Health & Wave */}
              {renderDraggableWidget(
                'lantern-health',
                (isGhost) => (
                  <div
                    className={`text-left rounded-lg border px-3 py-2 transition-shadow ${llCardStyle} ${
                      !isGhost && interactive ? widgetRing('lantern-health') : ''
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div
                        data-ui-id="lantern-icon"
                        data-ui-label="Flame Icon"
                        className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                          isLow
                            ? 'bg-red-500/25 text-red-400'
                            : isAltStyle
                              ? 'bg-amber-800/15 text-amber-800'
                              : 'bg-amber-500/20 text-amber-400'
                        }`}
                      >
                        <Flame className="w-4 h-4" />
                      </div>
                      <div
                        data-ui-id="lantern-meter"
                        data-ui-label="Flame Health Meter"
                        className="min-w-0"
                      >
                        <div className="flex items-baseline gap-2">
                          <span className="text-[12.5px] font-semibold">Lantern Flame</span>
                          <span
                            className={`text-[12px] font-semibold tabular-nums ${
                              isLow
                                ? 'text-red-400'
                                : isAltStyle
                                  ? 'text-amber-900'
                                  : 'text-amber-300'
                            }`}
                          >
                            {isLow ? '19%' : '78%'}
                          </span>
                        </div>
                        <div className="w-[136px] h-1.5 rounded-full bg-black/25 mt-1 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isLow ? 'bg-red-500 w-[19%]' : 'bg-amber-400 w-[78%]'
                            }`}
                          />
                        </div>
                      </div>
                      <div
                        data-ui-id="wave-counter"
                        data-ui-label="Wave Counter"
                        className={`pl-2.5 ml-1 border-l ${
                          isAltStyle ? 'border-[#8b5e34]/35' : 'border-white/15'
                        }`}
                      >
                        <div className={`text-[10px] ${llSubText}`}>Wave</div>
                        <div className="text-[13px] font-semibold tabular-nums leading-tight">
                          {isBoss ? '10 / 10' : '6 / 10'}
                        </div>
                      </div>
                    </div>
                  </div>
                ),
                interactive
              )}

              {/* Optional Boss Wave Center Banner */}
              {isBoss && (
                <div
                  data-ui-id="boss-banner"
                  data-ui-label="Boss Health Banner"
                  style={{ zoom: textScale }}
                  onPointerDown={
                    interactive
                      ? (e) => {
                          e.stopPropagation();
                          if (!markupDrawMode && !swipeCompare) {
                            handleSelectElement('boss-banner', e.shiftKey);
                          }
                        }
                      : undefined
                  }
                  className={`rounded-lg border px-3.5 py-2 min-w-[230px] cursor-pointer ${llCardStyle}`}
                >
                  <div className="flex items-center justify-between text-[11.5px] font-semibold">
                    <span>The Grand Snuffer</span>
                    <span className="tabular-nums text-amber-400">2,480 / 3,200</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-black/35 mt-1.5 overflow-hidden">
                    <div className="h-full w-[76%] bg-gradient-to-r from-red-600 to-amber-500 rounded-full" />
                  </div>
                </div>
              )}

              {/* Gold & Ember Counter */}
              {renderDraggableWidget(
                'gold-counter',
                (isGhost) => (
                  <div
                    className={`text-left rounded-lg border px-3 py-2 transition-shadow ${llCardStyle} ${
                      !isGhost && interactive ? widgetRing('gold-counter') : ''
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        data-ui-id="gold-stat"
                        data-ui-label="Gold Counter"
                        className="flex items-center gap-1.5"
                      >
                        <Coins
                          className={`w-4 h-4 ${isAltStyle ? 'text-amber-800' : 'text-amber-400'}`}
                        />
                        <div>
                          <div className={`text-[10px] leading-none ${llSubText}`}>Gold</div>
                          <div className="text-[14px] font-semibold tabular-nums leading-tight mt-0.5">
                            245
                          </div>
                        </div>
                      </div>
                      <div
                        className={`h-6 w-px ${isAltStyle ? 'bg-[#8b5e34]/35' : 'bg-white/15'}`}
                      />
                      <div
                        data-ui-id="embers-stat"
                        data-ui-label="Embers Counter"
                        className="flex items-center gap-1.5"
                      >
                        <Flame
                          className={`w-3.5 h-3.5 ${
                            isAltStyle ? 'text-orange-800' : 'text-orange-400'
                          }`}
                        />
                        <div>
                          <div className={`text-[10px] leading-none ${llSubText}`}>Embers</div>
                          <div className="text-[14px] font-semibold tabular-nums leading-tight mt-0.5">
                            14
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ),
                interactive
              )}
            </div>

            {/* Middle Right: Selected Tower Upgrade Panel */}
            <div className="flex justify-end items-center pr-3">
              {renderDraggableWidget(
                'tower-panel',
                (isGhost) => (
                  <div
                    className={`w-[244px] text-left rounded-xl border p-3 transition-shadow ${llCardStyle} ${
                      !isGhost && interactive ? widgetRing('tower-panel') : ''
                    }`}
                  >
                    <div
                      data-ui-id="tower-header"
                      data-ui-label="Tower Header"
                      className="flex items-center gap-2.5"
                    >
                      <img
                        data-ui-id="tower-icon"
                        data-ui-label="Tower Thumbnail"
                        src="/assets/last-lantern/tower-levels.webp"
                        alt="Bombard Cannon tower"
                        draggable={false}
                        className="w-12 h-12 rounded-lg object-cover object-left border border-black/20 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span
                            data-ui-id="tower-title"
                            data-ui-label="Tower Name"
                            className="text-[12.5px] font-semibold truncate"
                          >
                            Bombard Cannon
                          </span>
                          <span
                            data-ui-id="tower-level"
                            data-ui-label="Level Badge"
                            className={`text-[10.5px] font-medium px-1.5 py-0.5 rounded tabular-nums ${
                              isAltStyle
                                ? 'bg-[#8b5e34]/15 text-[#5b3819]'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            Lv 2
                          </span>
                        </div>
                        <p
                          data-ui-id="tower-stats"
                          data-ui-label="Tower Stats Row"
                          className={`text-[11px] mt-0.5 truncate ${llSubText}`}
                        >
                          Splash · 42 dmg · 1.6s reload
                        </p>
                      </div>
                    </div>

                    <div
                      data-ui-id="tower-actions"
                      data-ui-label="Action Buttons Row"
                      className="grid grid-cols-2 gap-1.5 mt-2.5"
                    >
                      <div
                        role="button"
                        data-ui-id="tower-upgrade-btn"
                        data-ui-label="Upgrade · 120g Button"
                        className={`rounded-md px-2 py-1.5 text-center text-[11px] font-semibold tabular-nums ${
                          isAltStyle
                            ? 'bg-[#3b2618] text-[#f8f1e5]'
                            : 'bg-amber-500 text-[#1b120b]'
                        }`}
                      >
                        {isGamepad ? '(A) Upgrade · 120g' : 'Upgrade · 120g'}
                      </div>
                      <div
                        role="button"
                        data-ui-id="tower-sell-btn"
                        data-ui-label="Sell · +75g Button"
                        className={`rounded-md px-2 py-1.5 text-center text-[11px] font-medium tabular-nums border ${
                          isAltStyle
                            ? 'border-[#8b5e34]/45 text-[#5b3819]'
                            : 'border-white/20 text-[#e8d9c3]'
                        }`}
                      >
                        {isGamepad ? '(X) Sell · +75g' : 'Sell · +75g'}
                      </div>
                    </div>
                  </div>
                ),
                interactive
              )}
            </div>

            {/* Bottom Center: Tower Build Bar */}
            <div className="flex justify-center">
              {renderDraggableWidget(
                'build-bar',
                (isGhost) => (
                  <div
                    className={`rounded-xl border px-2.5 py-2 flex items-center gap-2 transition-shadow ${llCardStyle} ${
                      !isGhost && interactive ? widgetRing('build-bar') : ''
                    }`}
                  >
                    {[
                      {
                        name: 'Archer Roost',
                        cost: '60g',
                        key: isGamepad ? 'LT' : '1',
                        img: '/assets/last-lantern/tower-levels.webp',
                        pos: 'object-left',
                      },
                      {
                        name: 'Bombard',
                        cost: '95g',
                        key: isGamepad ? 'LB' : '2',
                        img: '/assets/last-lantern/tower-levels.webp',
                        pos: 'object-center',
                      },
                      {
                        name: 'Storm Spire',
                        cost: '110g',
                        key: isGamepad ? 'RB' : '3',
                        img: '/assets/last-lantern/unique-towers.webp',
                        pos: 'object-left',
                      },
                      {
                        name: 'Guard Post',
                        cost: '140g',
                        key: isGamepad ? 'RT' : '4',
                        img: '/assets/last-lantern/unique-towers.webp',
                        pos: 'object-right',
                      },
                    ].map((t) => (
                      <div
                        key={t.name}
                        role="button"
                        data-ui-id={`slot-${t.name.toLowerCase().replace(/\s+/g, '-')}`}
                        data-ui-label={`${t.name} Slot`}
                        className={`flex items-center gap-2 px-2 py-1 rounded-lg border ${
                          isAltStyle
                            ? 'bg-[#e8d6b3]/75 border-[#8b5e34]/35'
                            : 'bg-white/6 border-white/12'
                        }`}
                      >
                        <img
                          src={t.img}
                          alt={t.name}
                          draggable={false}
                          className={`w-8 h-8 rounded object-cover ${t.pos} border border-black/20 shrink-0`}
                        />
                        <div className="text-left">
                          <div className="text-[11px] font-medium leading-tight">{t.name}</div>
                          <div className={`text-[10.5px] tabular-nums ${llSubText}`}>
                            {t.cost} · [{t.key}]
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ),
                interactive
              )}
            </div>
          </div>
        )}

        {/* Last Lantern: Tower Build Wheel */}
        {activeGame === 'last-lantern' && activeScreen.id === 'll-wheel' && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            {renderDraggableWidget(
              'wheel-ring',
              (isGhost) => (
                <div
                  className={`relative w-[340px] h-[340px] rounded-full border-2 flex items-center justify-center ${llCardStyle} ${
                    !isGhost && interactive ? widgetRing('wheel-ring') : ''
                  }`}
                >
                  <div
                    data-ui-id="wheel-center"
                    data-ui-label="Build Site Callout"
                    className="text-center px-6 max-w-[196px]"
                  >
                    <div className="text-[13px] font-semibold leading-snug">
                      Build Site · North Bend
                    </div>
                    <div className={`text-[11.5px] mt-0.5 tabular-nums ${llSubText}`}>
                      245 Gold ready
                    </div>
                  </div>
                  {[
                    {
                      id: 'wheel-archer',
                      label: 'Archer · 60g',
                      cls: '-top-4 left-1/2 -translate-x-1/2',
                      img: '/assets/last-lantern/tower-levels.webp',
                    },
                    {
                      id: 'wheel-bombard',
                      label: 'Bombard · 95g',
                      cls: '-right-12 top-1/2 -translate-y-1/2',
                      img: '/assets/last-lantern/tower-levels.webp',
                    },
                    {
                      id: 'wheel-spire',
                      label: 'Spire · 110g',
                      cls: '-bottom-4 left-1/2 -translate-x-1/2',
                      img: '/assets/last-lantern/unique-towers.webp',
                    },
                    {
                      id: 'wheel-guard',
                      label: 'Guard · 140g',
                      cls: '-left-12 top-1/2 -translate-y-1/2',
                      img: '/assets/last-lantern/unique-towers.webp',
                    },
                  ].map((node) => (
                    <div
                      key={node.label}
                      role="button"
                      data-ui-id={node.id}
                      data-ui-label={node.label}
                      className={`absolute ${node.cls} flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border shadow-sm ${
                        isAltStyle
                          ? 'bg-[#f8eed9] border-[#8b5e34]/50 text-[#2c1b10]'
                          : 'bg-[#1f1812] border-amber-400/40 text-white'
                      }`}
                    >
                      <img
                        src={node.img}
                        alt={node.label}
                        draggable={false}
                        className="w-6 h-6 rounded object-cover"
                      />
                      <span className="text-[11px] font-medium tabular-nums whitespace-nowrap">
                        {node.label}
                      </span>
                    </div>
                  ))}
                </div>
              ),
              interactive
            )}
          </div>
        )}

        {/* Last Lantern: Almanac */}
        {activeGame === 'last-lantern' && activeScreen.id === 'll-almanac' && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            {renderDraggableWidget(
              'almanac-sheet',
              (isGhost) => (
                <div
                  className={`w-[560px] rounded-xl border p-4 grid grid-cols-12 gap-3.5 ${llCardStyle} ${
                    !isGhost && interactive ? widgetRing('almanac-sheet') : ''
                  }`}
                >
                  <div
                    data-ui-id="almanac-enemy"
                    data-ui-label="Strawjack Enemy Card"
                    className="col-span-5 space-y-2"
                  >
                    <img
                      src="/assets/last-lantern/cutout-strawjack.webp"
                      alt="Strawjack enemy"
                      draggable={false}
                      className="w-full h-[170px] rounded-lg object-cover border border-black/15"
                    />
                    <div className="text-[12px] font-semibold">Strawjack · Wave 5 Raider</div>
                    <p className={`text-[11px] ${llSubText}`}>
                      Weak to Bombard fire splash. Drops +18 oil on defeat.
                    </p>
                  </div>
                  <div className="col-span-7 flex flex-col justify-between">
                    <div data-ui-id="almanac-lineup" data-ui-label="Cast Lineup Strip">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium mb-2">
                        <BookOpen className="w-3.5 h-3.5 text-amber-500" />
                        <span>Relic &amp; Wave Almanac</span>
                      </div>
                      <img
                        src="/assets/last-lantern/cast-lineup.webp"
                        alt="Cast lineup"
                        draggable={false}
                        className="w-full h-[96px] rounded-lg object-cover border border-black/15"
                      />
                    </div>
                    <div
                      data-ui-id="almanac-relic"
                      data-ui-label="Equipped Relic · Brass Wick"
                      className={`rounded-lg border p-2.5 mt-2 ${
                        isAltStyle
                          ? 'bg-[#e8d6b3]/70 border-[#8b5e34]/35'
                          : 'bg-white/6 border-white/12'
                      }`}
                    >
                      <div className="text-[11.5px] font-semibold">
                        Equipped Relic · Brass Wick
                      </div>
                      <p className={`text-[11px] mt-0.5 ${llSubText}`}>
                        Lantern drains 15% slower during night ambushes.
                      </p>
                    </div>
                  </div>
                </div>
              ),
              interactive
            )}
          </div>
        )}

        {/* Last Lantern: Title Screen */}
        {activeGame === 'last-lantern' && activeScreen.id === 'll-title' && (
          <div className="absolute inset-0 p-7 flex flex-col justify-between">
            <div className="max-w-[340px]">
              {renderDraggableWidget(
                'title-logo',
                (isGhost) => (
                  <div
                    className={`inline-block rounded-xl border px-4 py-3 ${llCardStyle} ${
                      !isGhost && interactive ? widgetRing('title-logo') : ''
                    }`}
                  >
                    <h3
                      data-ui-id="title-heading"
                      data-ui-label="Game Title"
                      className="text-[24px] font-semibold tracking-[-0.02em] leading-none"
                    >
                      The Last Lantern
                    </h3>
                    <p
                      data-ui-id="title-tagline"
                      data-ui-label="Title Tagline"
                      className={`text-[12px] mt-1.5 ${llSubText}`}
                    >
                      Hold the road until dawn breaks.
                    </p>
                  </div>
                ),
                interactive
              )}
            </div>

            <div className="flex items-end justify-between">
              {renderDraggableWidget(
                'title-actions',
                (isGhost) => (
                  <div
                    className={`w-[220px] rounded-xl border p-2.5 space-y-1.5 ${llCardStyle} ${
                      !isGhost && interactive ? widgetRing('title-actions') : ''
                    }`}
                  >
                    <div
                      role="button"
                      data-ui-id="title-continue-btn"
                      data-ui-label="Continue · Night 4 Button"
                      className="px-3 py-2 rounded-lg bg-amber-500 text-[#1b120b] font-semibold text-[12.5px] flex items-center justify-between"
                    >
                      <span>Continue · Night 4</span>
                      <Play className="w-3.5 h-3.5" />
                    </div>
                    <div
                      role="button"
                      data-ui-id="title-newrun-btn"
                      data-ui-label="New Run Button"
                      className="px-3 py-1.5 rounded-lg border border-white/15 text-[12px] font-medium"
                    >
                      New Run
                    </div>
                    <div
                      role="button"
                      data-ui-id="title-options-btn"
                      data-ui-label="Almanac & Options Button"
                      className="px-3 py-1.5 rounded-lg border border-white/15 text-[12px] font-medium"
                    >
                      Almanac &amp; Options
                    </div>
                  </div>
                ),
                interactive
              )}

              {renderDraggableWidget(
                'title-audio',
                (isGhost) => (
                  <div
                    className={`rounded-xl border px-3 py-2 flex items-center gap-2.5 ${llCardStyle} ${
                      !isGhost && interactive ? widgetRing('title-audio') : ''
                    }`}
                  >
                    <Volume2 className="w-4 h-4 text-amber-400" />
                    <span className="text-[11.5px] font-medium">Master Volume</span>
                    <div className="w-20 h-1.5 rounded-full bg-white/20 overflow-hidden">
                      <div className="w-3/4 h-full bg-amber-400 rounded-full" />
                    </div>
                    <span className="text-[11px] tabular-nums">75%</span>
                  </div>
                ),
                interactive
              )}
            </div>
          </div>
        )}

        {/* Last Lantern: Pause Menu */}
        {activeGame === 'last-lantern' && activeScreen.id === 'll-pause' && (
          <div className="absolute inset-0 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-6">
            {renderDraggableWidget(
              'pause-card',
              (isGhost) => (
                <div
                  className={`w-[320px] rounded-xl border p-4 space-y-3 ${llCardStyle} ${
                    !isGhost && interactive ? widgetRing('pause-card') : ''
                  }`}
                >
                  <div
                    data-ui-id="pause-header"
                    data-ui-label="Pause Header"
                    className="flex items-center justify-between"
                  >
                    <span className="text-[15px] font-semibold flex items-center gap-2">
                      <Pause className="w-4 h-4 text-amber-400" />
                      Paused · Wave 6
                    </span>
                    <span className={`text-[11px] ${llSubText}`}>Esc to resume</span>
                  </div>
                  <div className="space-y-1.5">
                    <div
                      role="button"
                      data-ui-id="pause-resume-btn"
                      data-ui-label="Resume Night Button"
                      className="px-3 py-2 rounded-lg bg-amber-500 text-[#1b120b] font-semibold text-[12px] text-center"
                    >
                      Resume Night
                    </div>
                    <div
                      role="button"
                      data-ui-id="pause-restart-btn"
                      data-ui-label="Restart Wave Button"
                      className="px-3 py-1.5 rounded-lg border border-white/15 text-[12px] text-center"
                    >
                      Restart Wave 6
                    </div>
                    <div
                      role="button"
                      data-ui-id="pause-title-btn"
                      data-ui-label="Back to Title Button"
                      className="px-3 py-1.5 rounded-lg border border-white/15 text-[12px] text-center"
                    >
                      Back to Title
                    </div>
                  </div>
                  <div
                    data-ui-id="pause-audio-row"
                    data-ui-label="Master Volume Row"
                    className="pt-2 border-t border-white/15 flex items-center justify-between text-[11.5px] rounded px-1"
                  >
                    <span className="flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-amber-400" />
                      Master Volume
                    </span>
                    <span className="tabular-nums font-semibold">75%</span>
                  </div>
                </div>
              ),
              interactive
            )}
          </div>
        )}

        {/* Last Lantern: Victory */}
        {activeGame === 'last-lantern' && activeScreen.id === 'll-victory' && (
          <div className="absolute inset-0 bg-black/35 flex items-center justify-center p-6">
            {renderDraggableWidget(
              'victory-card',
              (isGhost) => (
                <div
                  className={`w-[420px] rounded-xl border p-5 space-y-3.5 ${llCardStyle} ${
                    !isGhost && interactive ? widgetRing('victory-card') : ''
                  }`}
                >
                  <div
                    data-ui-id="victory-header"
                    data-ui-label="Victory Header"
                    className="flex items-center gap-2.5"
                  >
                    <Trophy className="w-5 h-5 text-amber-400" />
                    <div>
                      <h3 className="text-[16px] font-semibold leading-tight">
                        Victory · Beacon Lit
                      </h3>
                      <p className={`text-[11.5px] ${llSubText}`}>
                        Emberfall Road held until sunrise
                      </p>
                    </div>
                  </div>
                  <div
                    data-ui-id="victory-stats"
                    data-ui-label="Run Stats Grid"
                    className="grid grid-cols-3 gap-2 text-center"
                  >
                    {[
                      { label: 'Waves', val: '10 / 10' },
                      { label: 'Lantern', val: '74%' },
                      { label: 'Towers', val: '11' },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-lg bg-black/20 border border-white/10 py-2"
                      >
                        <div className={`text-[10.5px] ${llSubText}`}>{stat.label}</div>
                        <div className="text-[14px] font-semibold tabular-nums mt-0.5">
                          {stat.val}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div
                    role="button"
                    data-ui-id="victory-cta-btn"
                    data-ui-label="Continue to Marigold Vale CTA"
                    className="px-3.5 py-2 rounded-lg bg-amber-500 text-[#1b120b] font-semibold text-[12px] text-center"
                  >
                    Continue to Marigold Vale
                  </div>
                </div>
              ),
              interactive
            )}
          </div>
        )}

        {/* === SPACE HOOPS SCREENS === */}
        {activeGame === 'space-hoops' && activeScreen.id === 'sh-hud' && (
          <div className="absolute inset-0 p-4 flex flex-col justify-between">
            <div className="grid grid-cols-3 items-start gap-3">
              <div className="justify-self-start">
                {renderDraggableWidget(
                  'stamina-bar',
                  (isGhost) => (
                    <div
                      className={`text-left rounded-lg border px-2.5 py-2 flex items-center gap-2.5 ${shCardStyle} ${
                        !isGhost && interactive ? widgetRing('stamina-bar') : ''
                      }`}
                    >
                      <img
                        data-ui-id="stamina-avatar"
                        data-ui-label="Guard #7 Portrait"
                        src="/assets/space-hoops/guard-views.webp"
                        alt="Guard #7"
                        draggable={false}
                        className="w-8 h-8 rounded-md object-cover border border-white/15 shrink-0"
                      />
                      <div data-ui-id="stamina-meter" data-ui-label="Boost Meter">
                        <div className="text-[11.5px] font-semibold">Guard #7 · Boost</div>
                        <div className="w-[110px] h-1.5 rounded-full bg-white/15 mt-1 overflow-hidden">
                          <div className="h-full w-[82%] bg-sky-400 rounded-full" />
                        </div>
                      </div>
                    </div>
                  ),
                  interactive
                )}
              </div>

              {/* Scoreboard & Shot Clock — dead-center at x=500 */}
              <div className="justify-self-center">
                {renderDraggableWidget(
                  'scoreboard',
                  (isGhost) => (
                    <div
                      className={`rounded-xl border px-4 py-2 flex items-center gap-4 ${shCardStyle} ${
                        !isGhost && interactive ? widgetRing('scoreboard') : ''
                      }`}
                    >
                      <div
                        data-ui-id="score-guard"
                        data-ui-label="Guard #7 Score"
                        className="text-right"
                      >
                        <div className="text-[10px] text-sky-300 whitespace-nowrap">Guard #7</div>
                        <div className="text-[20px] font-bold tabular-nums leading-none mt-0.5">
                          14
                        </div>
                      </div>

                      <div
                        data-ui-id="shot-clock"
                        data-ui-label="Shot Clock"
                        className="px-3 py-1 rounded-lg bg-white/8 border border-white/15 text-center"
                      >
                        <div className="text-[9.5px] text-slate-300 whitespace-nowrap">
                          {isBoss ? 'Overtime' : 'Shot clock'}
                        </div>
                        <div
                          className={`text-[16px] font-bold tabular-nums leading-tight ${
                            isLow ? 'text-red-400' : 'text-amber-300'
                          }`}
                        >
                          {isLow ? '2.8' : '11.4'}
                        </div>
                      </div>

                      <div
                        data-ui-id="score-mech"
                        data-ui-label="Mech #21 Score"
                        className="text-left"
                      >
                        <div className="text-[10px] text-rose-300 whitespace-nowrap">Mech #21</div>
                        <div className="text-[20px] font-bold tabular-nums leading-none mt-0.5">
                          12
                        </div>
                      </div>
                    </div>
                  ),
                  interactive
                )}
              </div>

              <div />
            </div>

            <div className="flex items-end justify-between gap-3">
              {renderDraggableWidget(
                'shot-meter',
                (isGhost) => (
                  <div
                    className={`rounded-xl border px-3 py-2 text-left ${shCardStyle} ${
                      !isGhost && interactive ? widgetRing('shot-meter') : ''
                    }`}
                  >
                    <div
                      data-ui-id="shot-header"
                      data-ui-label="Shot Release Header"
                      className="flex items-center justify-between gap-4 text-[11px]"
                    >
                      <span className="font-medium">Shot Release</span>
                      <span className="text-emerald-400 font-semibold tabular-nums">
                        Green Zone
                      </span>
                    </div>
                    <div
                      data-ui-id="shot-bar"
                      data-ui-label="Green Zone Timing Bar"
                      className="w-[168px] h-2.5 rounded-full bg-white/15 mt-1.5 relative overflow-hidden"
                    >
                      <div className="absolute left-[64%] w-[18%] inset-y-0 bg-emerald-400/85" />
                      <div className="absolute left-[71%] top-0 bottom-0 w-1 bg-white shadow" />
                    </div>
                  </div>
                ),
                interactive
              )}

              {renderDraggableWidget(
                'move-prompts',
                (isGhost) => (
                  <div
                    className={`rounded-xl border px-3 py-2 flex items-center gap-3 ${shCardStyle} ${
                      !isGhost && interactive ? widgetRing('move-prompts') : ''
                    }`}
                  >
                    <img
                      data-ui-id="ball-icon"
                      data-ui-label="Plasma Ball Icon"
                      src="/assets/space-hoops/ballskin_c.webp"
                      alt="Plasma ball"
                      draggable={false}
                      className="w-7 h-7 rounded-full object-cover border border-white/25"
                    />
                    <div className="flex items-center gap-2 text-[11px]">
                      <span
                        role="button"
                        data-ui-id="prompt-shoot"
                        data-ui-label="Shoot Keybind Badge"
                        className="px-1.5 py-0.5 rounded bg-white/12 font-medium"
                      >
                        {isGamepad ? '(X) Shoot' : 'Space · Shoot'}
                      </span>
                      <span
                        role="button"
                        data-ui-id="prompt-dunk"
                        data-ui-label="Dunk Keybind Badge"
                        className="px-1.5 py-0.5 rounded bg-white/12 font-medium"
                      >
                        {isGamepad ? '(RT) Dunk' : 'Shift · Dunk'}
                      </span>
                    </div>
                  </div>
                ),
                interactive
              )}
            </div>
          </div>
        )}

        {/* Space Hoops: Player & Mech Select */}
        {activeGame === 'space-hoops' && activeScreen.id === 'sh-select' && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            {renderDraggableWidget(
              'roster-cards',
              (isGhost) => (
                <div
                  className={`w-[540px] rounded-xl border p-4 grid grid-cols-2 gap-3 ${shCardStyle} ${
                    !isGhost && interactive ? widgetRing('roster-cards') : ''
                  }`}
                >
                  <div
                    role="button"
                    data-ui-id="roster-guard"
                    data-ui-label="Guard #7 Fighter Card"
                    className="rounded-lg border border-sky-400/50 bg-white/5 p-3"
                  >
                    <img
                      src="/assets/space-hoops/guard-views.webp"
                      alt="Guard #7"
                      draggable={false}
                      className="w-full h-[126px] rounded object-cover"
                    />
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[13px] font-semibold">Guard #7</span>
                      <span className="text-[11px] text-sky-300">Speed 92</span>
                    </div>
                  </div>
                  <div
                    role="button"
                    data-ui-id="roster-mech"
                    data-ui-label="Mech #21 Fighter Card"
                    className="rounded-lg border border-white/15 bg-white/5 p-3"
                  >
                    <img
                      src="/assets/space-hoops/mech-views.webp"
                      alt="Mech #21"
                      draggable={false}
                      className="w-full h-[126px] rounded object-cover"
                    />
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[13px] font-semibold">Mech #21 (Rook)</span>
                      <span className="text-[11px] text-amber-300">Block 96</span>
                    </div>
                  </div>
                </div>
              ),
              interactive
            )}
          </div>
        )}

        {/* Space Hoops: Pause & Controls (Menu Card + Crisp Control Legend) */}
        {activeGame === 'space-hoops' && activeScreen.id === 'sh-pause' && (
          <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] flex items-center justify-center gap-4 p-6">
            {renderDraggableWidget(
              'sh-pause-card',
              (isGhost) => (
                <div
                  className={`w-[260px] rounded-xl border p-4 space-y-3 ${shCardStyle} ${
                    !isGhost && interactive ? widgetRing('sh-pause-card') : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[15px] font-semibold flex items-center gap-2">
                      <Pause className="w-4 h-4 text-sky-400" />
                      Match Paused
                    </span>
                    <span className="text-[10.5px] text-slate-300">14–12 · Q2</span>
                  </div>
                  <div className="space-y-1.5">
                    <div
                      role="button"
                      data-ui-id="sh-pause-resume"
                      data-ui-label="Resume Court Button"
                      className="px-3 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold text-[12px] text-center"
                    >
                      Resume Court
                    </div>
                    <div
                      role="button"
                      data-ui-id="sh-pause-restart"
                      data-ui-label="Restart 1v1 Button"
                      className="px-3 py-1.5 rounded-lg border border-white/20 text-[12px] text-center"
                    >
                      Restart 1v1
                    </div>
                    <div
                      role="button"
                      data-ui-id="sh-pause-title"
                      data-ui-label="Back to Title Button"
                      className="px-3 py-1.5 rounded-lg border border-white/20 text-[12px] text-center"
                    >
                      Back to Title
                    </div>
                  </div>
                  <div className="pt-2 border-t border-white/15 flex items-center justify-between text-[11px] text-slate-200">
                    <span className="flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                      Arena SFX
                    </span>
                    <span className="tabular-nums font-semibold">80%</span>
                  </div>
                </div>
              ),
              interactive
            )}

            {renderDraggableWidget(
              'sh-controls',
              (isGhost) => (
                <div
                  className={`w-[290px] rounded-xl border p-4 space-y-2.5 ${shCardStyle} ${
                    !isGhost && interactive ? widgetRing('sh-controls') : ''
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-white/15 pb-2">
                    <span className="text-[13px] font-semibold">Controls Legend</span>
                    <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-medium">
                      {isGamepad ? 'Gamepad' : 'Keyboard'}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-[11.5px]">
                    {[
                      { action: 'Move & Cut', key: isGamepad ? 'L-Stick' : 'W A S D' },
                      { action: 'Left / Right Dribble', key: isGamepad ? 'LB / RB' : 'Z / C' },
                      { action: 'Step-Back Juke', key: isGamepad ? 'B' : 'X' },
                      { action: 'Jump Shot (Green)', key: isGamepad ? 'X (Hold)' : 'Space' },
                      { action: 'Boost / Rim Dunk', key: isGamepad ? 'RT + X' : 'Shift + Space' },
                    ].map((row) => (
                      <div key={row.action} className="flex items-center justify-between gap-3">
                        <span className="text-slate-200">{row.action}</span>
                        <kbd className="px-2 py-0.5 rounded bg-white/12 border border-white/20 text-[10.5px] font-semibold text-white tabular-nums whitespace-nowrap">
                          {row.key}
                        </kbd>
                      </div>
                    ))}
                  </div>
                </div>
              ),
              interactive
            )}
          </div>
        )}

        {/* Space Hoops: Title / Stats */}
        {activeGame === 'space-hoops' &&
          (activeScreen.id === 'sh-title' || activeScreen.id === 'sh-stats') && (
            <div className="absolute inset-0 bg-black/30 flex items-center justify-center p-6">
              {renderDraggableWidget(
                activeScreen.defaultWidgetId,
                (isGhost) => (
                  <div
                    className={`w-[420px] rounded-xl border p-5 space-y-3 ${shCardStyle} ${
                      !isGhost && interactive ? widgetRing(activeScreen.defaultWidgetId) : ''
                    }`}
                  >
                    <h3
                      data-ui-id="sh-modal-title"
                      data-ui-label="Modal Heading"
                      className="text-[18px] font-semibold"
                    >
                      {activeScreen.id === 'sh-title'
                        ? 'Space Hoops · Orbital 1v1'
                        : 'Final · Guard #7 Wins 21–18'}
                    </h3>
                    {activeScreen.id === 'sh-stats' && (
                      <div
                        data-ui-id="sh-modal-stats"
                        data-ui-label="Box Score Stats Row"
                        className="grid grid-cols-3 gap-2 text-center"
                      >
                        {[
                          { label: 'Green Releases', val: '7 / 9' },
                          { label: '3PT Made', val: '4' },
                          { label: 'Rim Blocks', val: '3' },
                        ].map((stat) => (
                          <div
                            key={stat.label}
                            className="rounded-lg bg-white/8 border border-white/15 py-2"
                          >
                            <div className="text-[10px] text-slate-300">{stat.label}</div>
                            <div className="text-[14px] font-semibold tabular-nums mt-0.5">
                              {stat.val}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <div
                        role="button"
                        data-ui-id="sh-modal-primary-btn"
                        data-ui-label={activeScreen.id === 'sh-title' ? 'Quick 1v1 Match Button' : 'Instant Rematch Button'}
                        className="px-3 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold text-[12px] text-center"
                      >
                        {activeScreen.id === 'sh-title' ? 'Quick 1v1 Match' : 'Instant Rematch'}
                      </div>
                      <div
                        role="button"
                        data-ui-id="sh-modal-secondary-btn"
                        data-ui-label={activeScreen.id === 'sh-title' ? 'Shootaround Button' : 'Switch Character Button'}
                        className="px-3 py-2 rounded-lg border border-white/20 text-[12px] text-center"
                      >
                        {activeScreen.id === 'sh-title' ? 'Shootaround' : 'Switch Character'}
                      </div>
                    </div>
                  </div>
                ),
                interactive
              )}
            </div>
          )}
      </>
    );
  };

  const showRightColumn = true;
  const activeToolsCount =
    (showReadabilityPanel ? 1 : 0) + (showXRay ? 1 : 0) + (visionSim !== 'normal' ? 1 : 0);
  const canStepParent = Boolean(activeNode?.parentId);
  const canStepChild = Boolean(activeNode && activeNode.children.length > 0);
  const activeVisionOption = VISION_SIM_OPTIONS.find((v) => v.id === visionSim);
  const activeAspectOption =
    ASPECT_RATIO_OPTIONS.find((opt) => opt.id === aspectRatio) ?? ASPECT_RATIO_OPTIONS[0];
  const allVisibleStrokes = useMemo(
    () => (inProgressStroke ? [...strokes, inProgressStroke] : strokes),
    [strokes, inProgressStroke]
  );

  const renderLayerTreeNodes = (nodes: UiElementNode[]): React.ReactNode =>
    nodes.map((node) => {
      const isSelected = selectedIds.includes(node.id);
      const isFocused = activeNode?.id === node.id;
      const isHovered = hoveredElementId === node.id;
      const hasKids = node.children.length > 0;
      const isCollapsed = Boolean(collapsedLayers[node.id]) && !layerSearch.trim();
      const selIndex = selectedIds.indexOf(node.id);
      const widgetKey = `${activeScreen.id}:${node.widgetId}`;
      const isLocked = Boolean(lockedWidgets[widgetKey]);
      const isHidden = Boolean(hiddenWidgets[widgetKey]);

      return (
        <div key={node.id}>
          <div
            onMouseEnter={() => {
              if (!markupDrawMode && !compareActive) {
                setHoveredChain([node.id]);
                setHoverStepIdx(0);
              }
            }}
            onMouseLeave={() => {
              if (hoveredChain.length === 1 && hoveredChain[0] === node.id) {
                setHoveredChain([]);
              }
            }}
            onContextMenu={(e) =>
              elementContextMenu.openMenu(e, {
                elementId: node.id,
                widgetId: node.widgetId,
                label: node.label,
              })
            }
            style={{ paddingLeft: `${6 + node.depth * 13}px` }}
            className={`group flex items-center gap-1 pr-1.5 py-1 rounded-md text-[11.5px] transition-colors ${
              isHidden ? 'opacity-50' : ''
            } ${
              isSelected
                ? darkMode
                  ? 'bg-amber-500/18 text-amber-200 font-medium ring-1 ring-amber-500/45'
                  : 'bg-amber-50 text-amber-950 font-medium ring-1 ring-amber-300'
                : isHovered
                  ? darkMode
                    ? 'bg-slate-800/80 text-white'
                    : 'bg-white text-[#111827] ring-1 ring-[#e5e7eb]'
                  : darkMode
                    ? 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                    : 'text-[#374151] hover:bg-white/80 hover:text-[#111827]'
            }`}
          >
            {hasKids ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCollapsedLayers((prev) => ({ ...prev, [node.id]: !prev[node.id] }));
                }}
                aria-label={isCollapsed ? `Expand ${node.label}` : `Collapse ${node.label}`}
                className="p-0.5 rounded opacity-70 hover:opacity-100 cursor-pointer shrink-0"
              >
                {isCollapsed ? (
                  <ChevronRight className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
            ) : (
              <span className="w-4 shrink-0 inline-flex items-center justify-center opacity-40">
                <span className="w-1 h-1 rounded-full bg-current" />
              </span>
            )}

            <button
              type="button"
              onClick={(e) => handleSelectElement(node.id, e.shiftKey)}
              title={`${node.pathLabels.join(' › ')} · Click to select, Shift+click for multi-select, right-click for actions`}
              className="flex-1 min-w-0 text-left truncate cursor-pointer"
            >
              {node.label}
            </button>

            {isLocked && node.depth === 0 && (
              <Lock className="w-2.5 h-2.5 shrink-0 opacity-70" aria-label="Locked" />
            )}
            {isHidden && node.depth === 0 && (
              <EyeOff className="w-2.5 h-2.5 shrink-0 opacity-70" aria-label="Hidden" />
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleSelectElement(node.id, true);
              }}
              title={isSelected ? `Remove ${node.label} from selection` : `Add ${node.label} to multi-select`}
              aria-label={isSelected ? `Remove ${node.label}` : `Add ${node.label} to selection`}
              className={`w-4 h-4 rounded flex items-center justify-center shrink-0 text-[9.5px] font-semibold tabular-nums transition-colors cursor-pointer ${
                isSelected
                  ? isFocused
                    ? 'bg-amber-500 text-[#1b120b]'
                    : 'bg-amber-500/80 text-[#1b120b]'
                  : darkMode
                    ? 'border border-slate-700 text-slate-400 opacity-0 group-hover:opacity-100 hover:border-amber-400 hover:text-amber-300'
                    : 'border border-[#d1d5db] text-[#6b7280] opacity-0 group-hover:opacity-100 hover:border-amber-500 hover:text-amber-700'
              }`}
            >
              {isSelected ? (selectedIds.length > 1 ? selIndex + 1 : <Check className="w-2.5 h-2.5" />) : '+'}
            </button>
          </div>

          {hasKids && !isCollapsed && (
            <div className="space-y-0.5 mt-0.5">{renderLayerTreeNodes(node.children)}</div>
          )}
        </div>
      );
    });

  return (
    <div className={`h-full w-full flex overflow-hidden ${groundCls}`}>
      {/* Hidden SVG Color-Vision Simulator Filters (Studio v6 standard) */}
      <svg aria-hidden="true" className="absolute w-0 h-0 pointer-events-none">
        <defs>
          {VISION_SIM_OPTIONS.filter((v) => v.matrix).map((v) => (
            <filter key={v.id} id={`studio-vision-${v.id}`}>
              <feColorMatrix type="matrix" values={v.matrix} />
            </filter>
          ))}
        </defs>
      </svg>

      {/* COLLAPSIBLE & RESIZABLE LEFT RAIL: Screens | Layers (Parent -> Child Element Tree) */}
      {sidebarOpen && (
        <>
        <aside
          style={{ width: sidebarWidth }}
          className={`shrink-0 border-r flex flex-col p-3 select-none overflow-y-auto ${
            darkMode
              ? 'bg-slate-950 border-slate-800 text-slate-200'
              : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827]'
          }`}
          aria-label="Game UI screens and element layers"
        >
          <div className="space-y-3">
            {/* Sidebar Switcher (Screens | Layers) + Collapse Toggle */}
            <div className="flex items-center justify-between gap-1.5">
              <div className={`flex-1 flex items-center p-0.5 rounded-lg border ${subtleWellCls}`}>
                <button
                  type="button"
                  onClick={() => setSidebarTab('screens')}
                  className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                    sidebarTab === 'screens'
                      ? darkMode
                        ? 'bg-slate-700 text-white font-semibold'
                        : 'bg-white text-[#111827] font-semibold shadow-2xs ring-1 ring-[#e5e7eb]'
                      : mutedTextCls
                  }`}
                >
                  <LayoutGrid className="w-3 h-3 shrink-0" />
                  <span>Screens</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarTab('layers')}
                  className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                    sidebarTab === 'layers'
                      ? darkMode
                        ? 'bg-slate-700 text-white font-semibold'
                        : 'bg-white text-[#111827] font-semibold shadow-2xs ring-1 ring-[#e5e7eb]'
                      : mutedTextCls
                  }`}
                >
                  <Layers className="w-3 h-3 shrink-0" />
                  <span>Layers</span>
                  <span className="text-[10px] opacity-75 tabular-nums">{uiTree.ordered.length}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className={`p-1 rounded-md transition-colors cursor-pointer shrink-0 ${
                  darkMode
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                    : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#e5e7eb]/70'
                }`}
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            </div>

            {sidebarTab === 'screens' ? (
              <>
                {/* Compact Search screens... input */}
                <div
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-100 focus-within:border-slate-500'
                      : 'bg-white border-[#e5e7eb] text-[#111827] focus-within:border-[#111827]'
                  }`}
                >
                  <Search className={`w-3.5 h-3.5 shrink-0 ${mutedTextCls}`} />
                  <input
                    value={screenSearch}
                    onChange={(e) => setScreenSearch(e.target.value)}
                    placeholder="Search screens..."
                    aria-label="Search screens"
                    className={`w-full text-[12px] bg-transparent outline-none ${
                      darkMode ? 'placeholder:text-slate-400' : 'placeholder:text-[#6b7280]'
                    }`}
                  />
                  {screenSearch && (
                    <button
                      type="button"
                      onClick={() => setScreenSearch('')}
                      aria-label="Clear screen search"
                      className={`${mutedTextCls} hover:opacity-100 cursor-pointer`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Grouped Screens under Scenes / Flow */}
                <div className="space-y-3">
                  <div
                    className={`px-2 text-[11px] font-medium ${
                      darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                    }`}
                  >
                    Scenes / Flow
                  </div>

                  {groupedScreens.length === 0 ? (
                    <div
                      className={`rounded-lg border border-dashed p-3 text-center space-y-2 ${
                        darkMode
                          ? 'border-slate-800 text-slate-400'
                          : 'border-[#d1d5db] text-[#6b7280]'
                      }`}
                    >
                      <p className="text-[11.5px]">No screens match "{screenSearch}"</p>
                      <button
                        type="button"
                        onClick={() => setScreenSearch('')}
                        className={`px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                          darkMode
                            ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                            : 'border-[#e5e7eb] bg-white text-[#111827] hover:bg-[#f3f4f6]'
                        }`}
                      >
                        Clear search
                      </button>
                    </div>
                  ) : (
                    groupedScreens.map(({ group, items }, gIdx) => (
                      <div key={group} className="space-y-1">
                        {gIdx > 0 && (
                          <div className={`h-px mb-2 ${darkMode ? 'bg-slate-800' : 'bg-[#e5e7eb]'}`} />
                        )}
                        <div className="px-2 flex items-center justify-between gap-2">
                          <span
                            className={`text-[11px] font-semibold tracking-[-0.01em] ${
                              darkMode ? 'text-slate-300' : 'text-[#374151]'
                            }`}
                          >
                            {group}
                          </span>
                          <span className={`text-[10.5px] tabular-nums ${mutedTextCls}`}>
                            {items.length}
                          </span>
                        </div>
                        <div className="space-y-0.5">
                          {items.map((scr) => {
                            const active = scr.id === activeScreen.id;
                            const screenSelCount = (selectedIdsByScreen[scr.id] ?? []).length;
                            const screenStrokeCount = (strokesByScreen[scr.id] ?? []).length;
                            const badgeCount = screenStrokeCount || screenSelCount;
                            return (
                              <button
                                key={scr.id}
                                type="button"
                                onClick={() => handleSelectScreen(scr)}
                                className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] transition-colors cursor-pointer ${
                                  active
                                    ? darkMode
                                      ? 'bg-slate-800 text-white font-medium ring-1 ring-slate-700'
                                      : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                                    : darkMode
                                      ? 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                                      : 'text-[#4b5563] hover:bg-white/70 hover:text-[#111827]'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  {renderScreenIcon(scr.id)}
                                  <span className="truncate">{scr.label}</span>
                                </span>
                                {badgeCount > 0 && (
                                  <span
                                    className={`w-4 h-4 rounded-full text-[9.5px] font-semibold flex items-center justify-center shrink-0 tabular-nums ${
                                      screenStrokeCount > 0
                                        ? darkMode
                                          ? 'bg-rose-500/25 text-rose-300'
                                          : 'bg-rose-100 text-rose-700'
                                        : darkMode
                                          ? 'bg-amber-500/20 text-amber-300'
                                          : 'bg-amber-100 text-amber-800'
                                    }`}
                                  >
                                    {badgeCount}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <>
                {/* Layers Tree Filter */}
                <div
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-100 focus-within:border-slate-500'
                      : 'bg-white border-[#e5e7eb] text-[#111827] focus-within:border-[#111827]'
                  }`}
                >
                  <Search className={`w-3.5 h-3.5 shrink-0 ${mutedTextCls}`} />
                  <input
                    value={layerSearch}
                    onChange={(e) => setLayerSearch(e.target.value)}
                    placeholder="Filter elements..."
                    aria-label="Filter HUD elements"
                    className={`w-full text-[12px] bg-transparent outline-none ${
                      darkMode ? 'placeholder:text-slate-400' : 'placeholder:text-[#6b7280]'
                    }`}
                  />
                  {layerSearch && (
                    <button
                      type="button"
                      onClick={() => setLayerSearch('')}
                      aria-label="Clear element filter"
                      className={`${mutedTextCls} hover:opacity-100 cursor-pointer`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Active screen parent -> child hierarchy */}
                <div className="space-y-2">
                  <div className="px-1.5 flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-medium truncate ${
                        darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                      }`}
                    >
                      {activeScreen.label}
                    </span>
                    {selectedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => syncSelectionAndChips([], null)}
                        className={`text-[10.5px] font-medium hover:underline cursor-pointer shrink-0 ${
                          darkMode ? 'text-amber-300' : 'text-amber-800'
                        }`}
                      >
                        Clear ({selectedIds.length})
                      </button>
                    )}
                  </div>

                  {filteredLayerRoots.length === 0 ? (
                    <div
                      className={`rounded-lg border border-dashed p-3 text-center text-[11.5px] ${
                        darkMode
                          ? 'border-slate-800 text-slate-400'
                          : 'border-[#d1d5db] text-[#6b7280]'
                      }`}
                    >
                      No elements match "{layerSearch}"
                    </div>
                  ) : (
                    <div className="space-y-0.5">{renderLayerTreeNodes(filteredLayerRoots)}</div>
                  )}

                  <p
                    className={`px-1.5 pt-1 text-[10.5px] leading-snug ${
                      darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                    }`}
                  >
                    Click to target · <span className="font-medium">+</span> or{' '}
                    <span className="font-medium">Shift+click</span> to select multiple
                  </p>
                </div>
              </>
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
          ariaLabel="Resize screens sidebar"
        />
        </>
      )}

      {/* CENTER + RIGHT SELECTION COLUMN */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* SINGLE-ROW SLIM TOOLBAR: Expand (when collapsed), Backdrop, State, Style + Swipe, A-/A+, Tools Popover */}
        <div
          className={`relative shrink-0 border-b px-4 py-2 flex items-center justify-between gap-2 ${panelCls}`}
        >
          <div className="flex items-center gap-2.5 min-w-0 overflow-x-auto">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="Expand screens sidebar"
                aria-label="Expand screens sidebar"
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 hover:text-white'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-[#f3f4f6] hover:text-[#111827]'
                }`}
              >
                <PanelLeftOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Screens</span>
              </button>
            )}
            {/* Backdrop */}
            <div className="flex items-center gap-1.5">
              <span className={`text-[11px] font-medium ${mutedTextCls}`}>Backdrop</span>
              <div className={`flex items-center p-0.5 rounded-lg border ${subtleWellCls}`}>
                {backdrops.map((b) => {
                  const active = b.id === activeBackdrop.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBackdropId(b.id)}
                      className={`px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? darkMode
                            ? 'bg-slate-700 text-white font-medium'
                            : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                          : mutedTextCls
                      }`}
                    >
                      {b.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* State */}
            <div className="flex items-center gap-1.5">
              <span className={`text-[11px] font-medium ${mutedTextCls}`}>State</span>
              <div className={`flex items-center p-0.5 rounded-lg border ${subtleWellCls}`}>
                {stateOptions.map((st) => {
                  const active = uiState === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setUiState(st.id)}
                      className={`px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? darkMode
                            ? 'bg-slate-700 text-white font-medium'
                            : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                          : mutedTextCls
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Style + Swipe Compare + Target Mockup vs Live */}
            <div className="flex items-center gap-1.5">
              <span className={`text-[11px] font-medium ${mutedTextCls}`}>Style</span>
              <div className={`flex items-center p-0.5 rounded-lg border ${subtleWellCls}`}>
                <button
                  type="button"
                  onClick={() => {
                    setStyleVariant('current');
                    setSwipeCompare(false);
                    setMockupCompare(false);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                    !compareActive && styleVariant === 'current'
                      ? darkMode
                        ? 'bg-slate-700 text-white font-medium'
                        : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                      : mutedTextCls
                  }`}
                >
                  Current
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStyleVariant('alt');
                    setSwipeCompare(false);
                    setMockupCompare(false);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                    !compareActive && styleVariant === 'alt'
                      ? darkMode
                        ? 'bg-slate-700 text-white font-medium'
                        : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                      : mutedTextCls
                  }`}
                >
                  {altStyleLabel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMockupCompare(false);
                    setSwipeCompare((v) => !v);
                  }}
                  aria-pressed={swipeCompare}
                  title="Swipe to compare styles side by side"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                    swipeCompare
                      ? darkMode
                        ? 'bg-white text-slate-950 font-semibold'
                        : 'bg-[#111827] text-white font-medium'
                      : mutedTextCls
                  }`}
                >
                  <Columns2 className="w-3 h-3" />
                  <span>Swipe</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSwipeCompare(false);
                    setMockupCompare((v) => !v);
                  }}
                  aria-pressed={mockupCompare}
                  title="Compare Target HUD Mockup against the Live HUD"
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                    mockupCompare
                      ? darkMode
                        ? 'bg-amber-400 text-slate-950 font-semibold'
                        : 'bg-amber-500 text-white font-medium'
                      : mutedTextCls
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>Mockup vs Live</span>
                </button>
              </div>
            </div>

            {/* A- / A+ Compact Text-Size Nudge (100% / 115% / 130%) */}
            <div
              className={`flex items-center p-0.5 rounded-lg border ${subtleWellCls}`}
              aria-label="HUD text size"
            >
              <button
                type="button"
                onClick={() => setTextScaleIdx((i) => Math.max(0, i - 1))}
                disabled={textScaleIdx === 0}
                title="Decrease HUD text size"
                className={`px-1.5 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  darkMode ? 'text-slate-100 hover:bg-slate-700' : 'text-[#374151] hover:bg-white'
                }`}
              >
                A-
              </button>
              <span
                className={`px-1.5 text-[11px] font-medium tabular-nums select-none ${
                  darkMode ? 'text-slate-100' : 'text-[#111827]'
                }`}
              >
                {Math.round(textScale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setTextScaleIdx((i) => Math.min(TEXT_SCALE_STEPS.length - 1, i + 1))}
                disabled={textScaleIdx === TEXT_SCALE_STEPS.length - 1}
                title="Increase HUD text size"
                className={`px-1.5 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  darkMode ? 'text-slate-100 hover:bg-slate-700' : 'text-[#374151] hover:bg-white'
                }`}
              >
                A+
              </button>
            </div>

            {/* Test Hit / State Pulse + Figma Alt+Hover Redlines + Live HUD Event Triggers */}
            <button
              type="button"
              onClick={() => setAltHeld((v) => !v)}
              aria-pressed={altHeld}
              title="Toggle Figma-style px Spacing Redlines on hover (or hold Alt)"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                altHeld
                  ? 'bg-rose-500 border-rose-500 text-white'
                  : darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white'
              }`}
            >
              <span>Redlines (Alt)</span>
            </button>
            <button
              type="button"
              onClick={handleTriggerHitPulse}
              title="Trigger a brief hit flash, score pop, and cooldown pulse on the live HUD"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                pulseActive
                  ? darkMode
                    ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                    : 'bg-rose-50 border-rose-300 text-rose-800'
                  : darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white'
              }`}
            >
              <Zap className="w-3 h-3 shrink-0" />
              <span>Test Hit</span>
            </button>

            <div
              role="group"
              aria-label="Live HUD event triggers"
              className={`flex items-center p-0.5 rounded-lg border shrink-0 ${subtleWellCls}`}
            >
              <button
                type="button"
                onClick={() => triggerSimEvent('hit')}
                title="Simulate taking damage (-25 HP)"
                className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  darkMode ? 'text-rose-300 hover:bg-slate-700' : 'text-rose-700 hover:bg-white'
                }`}
              >
                -25 HP
              </button>
              <button
                type="button"
                onClick={() => triggerSimEvent('heal')}
                title="Simulate healing (+25 HP)"
                className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  darkMode ? 'text-emerald-300 hover:bg-slate-700' : 'text-emerald-700 hover:bg-white'
                }`}
              >
                +25
              </button>
              <button
                type="button"
                onClick={() => triggerSimEvent('gold')}
                title="Spend 50 Gold / Points"
                className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  darkMode ? 'text-amber-300 hover:bg-slate-700' : 'text-amber-700 hover:bg-white'
                }`}
              >
                Spend
              </button>
              <button
                type="button"
                onClick={() => triggerSimEvent('skill')}
                title="Trigger ability cooldown"
                className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  darkMode ? 'text-sky-300 hover:bg-slate-700' : 'text-sky-700 hover:bg-white'
                }`}
              >
                Skill
              </button>
              <button
                type="button"
                onClick={() => triggerSimEvent('alert')}
                title="Trigger live alert banner"
                className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  darkMode ? 'text-indigo-300 hover:bg-slate-700' : 'text-indigo-700 hover:bg-white'
                }`}
              >
                Alert
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMatrixMode((v) => !v)}
              aria-pressed={matrixMode}
              title="Preview Normal, Low Health, Boss, and Gamepad states side by side in a 2×2 grid"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                matrixMode
                  ? darkMode
                    ? 'bg-indigo-500/25 border-indigo-400 text-indigo-100'
                    : 'bg-indigo-50 border-indigo-400 text-indigo-800'
                  : darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white'
              }`}
            >
              <Grid2x2 className="w-3 h-3 shrink-0" />
              <span>2×2 Matrix</span>
            </button>

            <button
              type="button"
              onClick={() => setLongLabelsMode((v) => !v)}
              aria-pressed={longLabelsMode}
              title="Stress-test HUD layout with extra-long item names and 999,999 counters"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                longLabelsMode
                  ? darkMode
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-amber-50 border-amber-400 text-amber-800'
                  : darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white'
              }`}
            >
              <span>Long Labels</span>
            </button>

            {/* Undo / Redo + Reset All Positions */}
            <div className={`flex items-center p-0.5 rounded-lg border shrink-0 ${subtleWellCls}`}>
              <button
                type="button"
                onClick={() => hudHistory.undo()}
                disabled={!hudHistory.canUndo}
                title="Undo last layout or markup change (Ctrl+Z)"
                aria-label="Undo"
                className={`p-1 rounded-md transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  darkMode ? 'text-slate-200 hover:bg-slate-700' : 'text-[#374151] hover:bg-white'
                }`}
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => hudHistory.redo()}
                disabled={!hudHistory.canRedo}
                title="Redo layout or markup change (Ctrl+Shift+Z)"
                aria-label="Redo"
                className={`p-1 rounded-md transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  darkMode ? 'text-slate-200 hover:bg-slate-700' : 'text-[#374151] hover:bg-white'
                }`}
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              {hasAnyMovedOnScreen && (
                <>
                  <div className={`w-px h-3.5 mx-0.5 ${darkMode ? 'bg-slate-700' : 'bg-[#e5e7eb]'}`} />
                  <button
                    type="button"
                    onClick={handleResetAllPositions}
                    title="Reset all dragged HUD widget positions on this screen (undoable)"
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      darkMode
                        ? 'text-amber-200 hover:bg-slate-700'
                        : 'text-amber-800 hover:bg-white'
                    }`}
                  >
                    <RotateCcw className="w-3 h-3 shrink-0" />
                    <span>Reset All Positions</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Safe Area & Aspect Popover (TV 5% Safe Area + 16:9 / 21:9 / 16:10) */}
            <div ref={safeAreaPopoverRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setToolsOpen(false);
                  setSafeAreaOpen((v) => !v);
                }}
                aria-expanded={safeAreaOpen}
                title="Preview TV 5% safe area guide and switch screen aspect ratios"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  safeAreaOpen || showSafeArea || aspectRatio !== '16:9'
                    ? darkMode
                      ? 'bg-sky-500/15 border-sky-500/50 text-sky-200'
                      : 'bg-sky-50 border-sky-300 text-sky-900'
                    : darkMode
                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white'
                }`}
              >
                <Monitor className="w-3 h-3 shrink-0" />
                <span>Safe Area &amp; Aspect</span>
                {(showSafeArea || aspectRatio !== '16:9') && (
                  <span className="px-1 rounded-full bg-sky-500/25 text-[9.5px] font-semibold tabular-nums">
                    {aspectRatio}
                  </span>
                )}
              </button>

              {safeAreaOpen && (
                <div
                  className={`absolute right-0 top-full mt-1.5 w-[264px] rounded-xl border shadow-xl p-2.5 space-y-2.5 z-50 ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-100'
                      : 'bg-white border-[#e2e8f0] text-[#111827]'
                  }`}
                >
                  <div className="space-y-1">
                    <span className={`px-1 text-[10.5px] font-semibold uppercase tracking-wider ${mutedTextCls}`}>
                      Safe Area Guide
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'off', label: 'Off' },
                          { id: 'tv5', label: 'Action · 5%' },
                          { id: 'title10', label: 'Title · 10%' },
                          { id: 'phone', label: 'Phone · 6/4%' },
                        ] as const
                      ).map((p) => {
                        const active = safeAreaPreset === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setSafeAreaPreset(p.id)}
                            aria-pressed={active}
                            className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                              active
                                ? darkMode
                                  ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                                  : 'bg-amber-50 text-amber-950 border border-amber-300'
                                : darkMode
                                  ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 border border-transparent'
                                  : 'bg-[#f8f9fb] text-[#374151] hover:bg-[#f3f4f6] border border-transparent'
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className={`h-px ${darkMode ? 'bg-slate-800' : 'bg-[#e5e7eb]'}`} />

                  <div className="space-y-1">
                    <span className={`px-1 text-[10.5px] font-semibold uppercase tracking-wider ${mutedTextCls}`}>
                      Screen Aspect Ratio
                    </span>
                    <div className="space-y-1">
                      {ASPECT_RATIO_OPTIONS.map((opt) => {
                        const active = aspectRatio === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setAspectRatio(opt.id)}
                            className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[11.5px] transition-colors cursor-pointer ${
                              active
                                ? darkMode
                                  ? 'bg-white text-slate-950 font-semibold'
                                  : 'bg-[#111827] text-white font-medium'
                                : darkMode
                                  ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                                  : 'bg-[#f8f9fb] text-[#374151] hover:bg-[#e5e7eb]/70'
                            }`}
                          >
                            <span className="font-semibold tabular-nums">{opt.label}</span>
                            <span className="text-[10.5px] opacity-80">{opt.subtitle}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Inspector Tools Popover (Size & Readability, Element Outlines, Vision Simulator) */}
            <div ref={toolsPopoverRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setSafeAreaOpen(false);
                  setToolsOpen((v) => !v);
                }}
                aria-expanded={toolsOpen}
                title="Live HUD inspection tools: Size & Readability, Element Outlines, Color-Vision"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  toolsOpen || activeToolsCount > 0
                    ? darkMode
                      ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                      : 'bg-amber-50 border-amber-300 text-amber-950'
                    : darkMode
                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white'
                }`}
              >
                <Wrench className="w-3 h-3 shrink-0" />
                <span>Tools</span>
                {activeToolsCount > 0 && (
                  <span className="px-1 rounded-full bg-amber-500 text-[#1b120b] text-[9.5px] font-semibold tabular-nums">
                    {activeToolsCount}
                  </span>
                )}
              </button>

              {toolsOpen && (
                <div
                  className={`absolute right-0 top-full mt-1.5 w-[252px] rounded-xl border shadow-xl p-2.5 space-y-2.5 z-50 ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-100'
                      : 'bg-white border-[#e2e8f0] text-[#111827]'
                  }`}
                >
                  <div className="space-y-1">
                    <span className={`px-1 text-[10.5px] font-semibold uppercase tracking-wider ${mutedTextCls}`}>
                      Live Inspection
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowReadabilityPanel((v) => !v)}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[11.5px] transition-colors cursor-pointer ${
                        showReadabilityPanel
                          ? darkMode
                            ? 'bg-amber-500/20 text-amber-200 font-medium'
                            : 'bg-amber-50 text-amber-950 font-medium'
                          : darkMode
                            ? 'hover:bg-slate-800 text-slate-200'
                            : 'hover:bg-[#f3f4f6] text-[#374151]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Ruler className="w-3.5 h-3.5 shrink-0" />
                        <span>Size &amp; Readability</span>
                      </span>
                      <kbd className="text-[10px] opacity-60">M</kbd>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowXRay((v) => !v)}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[11.5px] transition-colors cursor-pointer ${
                        showXRay
                          ? darkMode
                            ? 'bg-sky-500/20 text-sky-200 font-medium'
                            : 'bg-sky-50 text-sky-950 font-medium'
                          : darkMode
                            ? 'hover:bg-slate-800 text-slate-200'
                            : 'hover:bg-[#f3f4f6] text-[#374151]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Grid2x2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Element Outlines</span>
                      </span>
                      <kbd className="text-[10px] opacity-60">X</kbd>
                    </button>
                  </div>

                  <div className={`h-px ${darkMode ? 'bg-slate-800' : 'bg-[#e5e7eb]'}`} />

                  <div className="space-y-1.5">
                    <span className={`px-1 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider ${mutedTextCls}`}>
                      <Eye className="w-3 h-3" />
                      <span>Vision Simulator</span>
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      {VISION_SIM_OPTIONS.map((opt) => {
                        const active = visionSim === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setVisionSim(opt.id)}
                            className={`px-2 py-1 rounded-md text-[11px] text-left transition-colors cursor-pointer truncate ${
                              active
                                ? darkMode
                                  ? 'bg-white text-slate-950 font-semibold'
                                  : 'bg-[#111827] text-white font-medium'
                                : darkMode
                                  ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
                                  : 'bg-[#f8f9fb] text-[#374151] hover:bg-[#e5e7eb]/70'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div
              className={`text-[11px] font-medium tabular-nums whitespace-nowrap shrink-0 hidden xl:block ${mutedTextCls}`}
            >
              {activeScreen.label}
            </div>
          </div>
        </div>

        {/* STAGE + RESIZABLE RIGHT SELECTION COLUMN */}
        <div className="flex-1 min-h-0 flex p-4 overflow-hidden">
          {/* Live Game Preview Frame + Compact Pick / Draw Dock Directly Below */}
          <main
            className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-2.5 overflow-hidden ${
              showRightColumn ? 'mr-2' : ''
            }`}
          >
            {/* Visual Critique (Value / Squint / Palette Lock) + Version Scrub (v1·v2·v3 + 50% Ghost Onion Diff) */}
            <div className="w-full flex flex-wrap items-center justify-between gap-2 max-w-[1040px]">
              <VisualCritiqueBar
                mode={critiqueMode}
                onChangeMode={setCritiqueMode}
                sampleImageUrl={activeBackdrop.image}
                sampleLabel={`${activeProject.name} HUD`}
                onLockPaletteRule={onLockPaletteRule}
                darkMode={darkMode}
                compact
              />
              <VersionScrubStrip
                versions={hudVersions}
                activeVersionId={hudVersionId}
                onSelectVersion={setHudVersionId}
                ghostDiff={hudGhostDiff}
                onToggleGhostDiff={() => setHudGhostDiff((v) => !v)}
                onRevertToVersion={(ver) => {
                  onAddToReviewQueue({
                    targetId: `hud-${ver.id}`,
                    targetName: `${activeProject.name} HUD (${ver.label})`,
                    tab: 'ui-hud',
                    note: `Revert Game UI HUD layout back to ${ver.label} (${ver.summary}).`,
                    attachments: [],
                    action: 'revert',
                  });
                }}
                darkMode={darkMode}
              />
            </div>

            <div
              ref={stageRef}
              onPointerMove={handleStagePointerMove}
              onPointerUp={handleStagePointerUp}
              onPointerLeave={() => {
                handleStagePointerUp();
                setHoveredChain([]);
              }}
              onWheel={handleStageWheel}
              className={`relative w-full ${
                sidebarOpen ? activeAspectOption.maxWidthOpen : activeAspectOption.maxWidthClosed
              } ${activeAspectOption.aspectClass} rounded-xl overflow-hidden border shadow-sm select-none ${
                darkMode ? 'border-slate-700 bg-slate-900' : 'border-[#d1d5db] bg-[#141720]'
              }`}
            >
              {/* Real Gameplay Backdrop + HUD (with optional Vision Simulator + Visual Critique filter) */}
              <div
                className="absolute inset-0 transition-[filter] duration-150"
                style={{
                  filter:
                    [
                      activeVisionOption?.matrix ? `url(#studio-vision-${activeVisionOption.id})` : '',
                      critiqueMode !== 'normal' ? getCritiqueFilter(critiqueMode) : '',
                      hudVersionId === 'v1'
                        ? 'saturate(0.65) contrast(0.92)'
                        : hudVersionId === 'v2'
                          ? 'saturate(0.88)'
                          : '',
                    ]
                      .filter(Boolean)
                      .join(' ') || undefined,
                }}
              >
                {hudGhostDiff && (
                  <div
                    aria-label="50% Ghost Onion Diff overlay"
                    className="absolute inset-0 z-25 pointer-events-none opacity-50 mix-blend-screen"
                    style={{ transform: 'translate(3px, -2px)' }}
                  >
                    {renderHudScreens('current', false)}
                  </div>
                )}
                {activeBackdrop.cropStyle ? (
                  <div
                    role="img"
                    aria-label={`${activeProject.name} gameplay backdrop`}
                    className="w-full h-full"
                    style={activeBackdrop.cropStyle}
                  />
                ) : activeBackdrop.image ? (
                  <img
                    src={activeBackdrop.image}
                    alt={`${activeProject.name} gameplay backdrop`}
                    draggable={false}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#131823] via-[#1a2030] to-[#0f131c]" />
                )}

                <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/50 pointer-events-none" />

                {(isLow || pulseActive) && (
                  <div
                    className="absolute inset-0 pointer-events-none transition-opacity duration-200"
                    style={{
                      boxShadow: pulseActive
                        ? 'inset 0 0 96px rgba(244, 63, 94, 0.65)'
                        : 'inset 0 0 84px rgba(220, 38, 38, 0.55)',
                    }}
                  />
                )}

                {/* HUD Layer(s): 2x2 State Matrix OR Swipe Compare OR Single Live HUD */}
                {matrixMode ? (
                  <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-1.5 p-2 bg-slate-950/65 z-30">
                    {(
                      [
                        { id: 'normal', label: 'Normal', tint: 'border-slate-600/80' },
                        { id: 'low_health', label: 'Low Health', tint: 'border-rose-500/70' },
                        { id: 'boss', label: 'Boss / Intense', tint: 'border-amber-400/70' },
                        { id: 'gamepad', label: 'Gamepad', tint: 'border-sky-400/70' },
                      ] as const
                    ).map((cell) => (
                      <button
                        key={cell.id}
                        type="button"
                        onClick={() => {
                          setUiState(
                            stateOptions.find((s) => s.id === cell.id)?.id ?? stateOptions[0].id
                          );
                          setMatrixMode(false);
                        }}
                        title={`Open ${cell.label} in full view`}
                        className={`relative rounded-lg overflow-hidden border ${cell.tint} text-left cursor-pointer group`}
                      >
                        {activeBackdrop.image && (
                          <img
                            src={activeBackdrop.image}
                            alt={cell.label}
                            className="absolute inset-0 w-full h-full object-cover opacity-80"
                          />
                        )}
                        {cell.id === 'low_health' && (
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{ boxShadow: 'inset 0 0 36px rgba(220,38,38,0.65)' }}
                          />
                        )}
                        <div className="absolute inset-0 origin-top-left scale-[0.48] w-[208%] h-[208%] pointer-events-none">
                          {renderHudScreens(styleVariant, false)}
                        </div>
                        <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-black/80 text-white text-[10.5px] font-semibold group-hover:bg-indigo-600 transition-colors">
                          {cell.label}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : compareActive ? (
                  <>
                    {/* Left side: Target HUD Mockup (if mockupCompare) OR Current style */}
                    <div
                      className="absolute inset-0 pointer-events-none isolate"
                      style={{ clipPath: `inset(0 ${100 - swipePct}% 0 0)` }}
                    >
                      {mockupCompare ? renderTargetHudMockup() : renderHudScreens('current', false)}
                    </div>

                    {/* Right side: Live HUD (if mockupCompare) OR Alt style */}
                    <div
                      className="absolute inset-0 pointer-events-none isolate"
                      style={{ clipPath: `inset(0 0 0 ${swipePct}%)` }}
                    >
                      {mockupCompare
                        ? renderHudScreens(styleVariant, false)
                        : renderHudScreens('alt', false)}
                    </div>

                    {/* Crisp Curtain Compare Labels + Draggable Divider */}
                    <div className="absolute bottom-3 left-3 pointer-events-none px-2 py-0.5 rounded bg-black/75 text-white text-[10.5px] font-medium z-30">
                      {mockupCompare ? 'Target HUD Mockup' : 'Current'}
                    </div>
                    <div className="absolute bottom-3 right-3 pointer-events-none px-2 py-0.5 rounded bg-black/75 text-white text-[10.5px] font-medium z-30">
                      {mockupCompare ? 'Live HUD' : altStyleLabel}
                    </div>
                    <div
                      style={{ left: `${swipePct}%` }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        swipeDragRef.current = true;
                      }}
                      title={
                        mockupCompare
                          ? 'Drag to compare Target HUD Mockup vs Live HUD'
                          : 'Drag to compare Current vs alternate style'
                      }
                      className="absolute inset-y-0 -translate-x-1/2 w-6 flex items-center justify-center cursor-ew-resize z-40"
                    >
                      <div className="w-0.5 h-full bg-white/95 shadow-xs" />
                      <div className="absolute w-7 h-7 rounded-full bg-white border border-[#d1d5db] shadow-md flex items-center justify-center text-[11px] font-semibold text-[#111827]">
                        ↔
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="absolute inset-0">{renderHudScreens(styleVariant, true)}</div>
                )}

                {/* Live Simulated Event Status Pill + Alert Banner + Long Labels Preview */}
                {!matrixMode && (simHp !== 84 || simGold !== 240 || simCooldownSec > 0 || longLabelsMode) && (
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 pointer-events-auto flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950/85 border border-white/15 text-white text-[11px] font-medium shadow-lg backdrop-blur-xs">
                    <span className={simHp <= 30 ? 'text-rose-400 font-bold' : 'text-emerald-300'}>
                      {longLabelsMode ? 'Health Points:' : 'HP'} {longLabelsMode ? `${simHp},999 / 100,000` : `${simHp}%`}
                    </span>
                    <span className="opacity-40">·</span>
                    <span className="text-amber-300 tabular-nums">
                      {longLabelsMode ? 'Ancient Lantern Gold: 999,999' : `Gold ${simGold}`}
                    </span>
                    {simCooldownSec > 0 && (
                      <>
                        <span className="opacity-40">·</span>
                        <span className="text-sky-300 tabular-nums">Skill {simCooldownSec}s</span>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => triggerSimEvent('reset')}
                      className="ml-1 px-1.5 py-0.2 rounded bg-white/15 hover:bg-white/25 text-[10px] cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                )}

                {simAlertText && !matrixMode && (
                  <div className="absolute top-12 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-4 py-1.5 rounded-xl bg-amber-500/95 text-slate-950 text-[12px] font-bold tracking-wide shadow-xl border border-amber-200 max-w-[85%] text-center">
                    {simAlertText}
                  </div>
                )}
              </div>

              {/* SAFE AREA GUIDE OVERLAY (Action 5% / Title 10% / Phone 6%/4%) */}
              {showSafeArea && (
                <div
                  aria-hidden="true"
                  style={
                    safeAreaPreset === 'title10'
                      ? { inset: '10%' }
                      : safeAreaPreset === 'phone'
                        ? { top: '6%', bottom: '4%', left: '0%', right: '0%' }
                        : { inset: '5%' }
                  }
                  className="absolute border border-dashed border-amber-300/75 rounded-md pointer-events-none z-20"
                >
                  <span className="absolute top-1.5 left-2 px-1.5 py-0.5 rounded bg-black/70 text-amber-200 text-[9.5px] font-medium tracking-wide">
                    {safeAreaPreset === 'title10'
                      ? 'Title 10% Safe Area'
                      : safeAreaPreset === 'phone'
                        ? 'Phone 6% / 4% Safe Area'
                        : 'Action 5% Safe Area'}{' '}
                    · {aspectRatio}
                  </span>
                </div>
              )}

              {/* LIVE PARENT/CHILD SELECTION + ELEMENT OUTLINES + SNAP GUIDES + ALT+HOVER REDLINES */}
              {!compareActive && (
                <div className="absolute inset-0 pointer-events-none z-25">
                  {/* Element Outlines on all discoverable elements */}
                  {showXRay &&
                    uiTree.ordered.map((node) => {
                      const r = measuredRects[node.id];
                      if (!r) return null;
                      return (
                        <div
                          key={`xray-${node.id}`}
                          style={{
                            left: r.left,
                            top: r.top,
                            width: r.width,
                            height: r.height,
                          }}
                          className="absolute border border-dashed border-sky-400/55 rounded-[4px]"
                        />
                      );
                    })}

                  {/* Magnetic Snap Guide Lines while dragging */}
                  {snapGuides?.x !== undefined && (
                    <div
                      style={{ left: snapGuides.x }}
                      className="absolute inset-y-0 w-px bg-fuchsia-400 shadow-[0_0_6px_rgba(232,121,249,0.85)]"
                    />
                  )}
                  {snapGuides?.y !== undefined && (
                    <div
                      style={{ top: snapGuides.y }}
                      className="absolute inset-x-0 h-px bg-fuchsia-400 shadow-[0_0_6px_rgba(232,121,249,0.85)]"
                    />
                  )}
                  {(snapGuides?.axisLock || snapGuides?.snapBypassed) && (
                    <div className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-slate-950/90 border border-fuchsia-400/60 text-fuchsia-200 text-[10px] font-medium shadow-md">
                      {snapGuides.axisLock
                        ? `Axis locked (${snapGuides.axisLock.toUpperCase()})`
                        : 'Snapping off (Alt)'}
                    </div>
                  )}

                  {/* Figma-style Alt+Hover Spacing Redlines */}
                  {spacingRedlines.length > 0 && stageSize.width > 0 && stageSize.height > 0 && (
                    <svg
                      width={stageSize.width}
                      height={stageSize.height}
                      className="absolute inset-0 w-full h-full pointer-events-none"
                    >
                      {spacingRedlines.map((line, i) => {
                        const mx = (line.x1 + line.x2) / 2;
                        const my = (line.y1 + line.y2) / 2;
                        return (
                          <g key={`rl-${i}`}>
                            <line
                              x1={line.x1}
                              y1={line.y1}
                              x2={line.x2}
                              y2={line.y2}
                              stroke="#f43f5e"
                              strokeWidth="1.25"
                            />
                            {line.orientation === 'h' ? (
                              <>
                                <line x1={line.x1} y1={line.y1 - 4} x2={line.x1} y2={line.y1 + 4} stroke="#f43f5e" strokeWidth="1.25" />
                                <line x1={line.x2} y1={line.y2 - 4} x2={line.x2} y2={line.y2 + 4} stroke="#f43f5e" strokeWidth="1.25" />
                              </>
                            ) : (
                              <>
                                <line x1={line.x1 - 4} y1={line.y1} x2={line.x1 + 4} y2={line.y1} stroke="#f43f5e" strokeWidth="1.25" />
                                <line x1={line.x2 - 4} y1={line.y2} x2={line.x2 + 4} y2={line.y2} stroke="#f43f5e" strokeWidth="1.25" />
                              </>
                            )}
                            <rect
                              x={mx - 18}
                              y={my - 8}
                              width="36"
                              height="16"
                              rx="4"
                              fill="#f43f5e"
                            />
                            <text
                              x={mx}
                              y={my + 3.5}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight="700"
                              fill="#ffffff"
                            >
                              {line.dist}px
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  )}

                  {/* Hover dotted outline + clean human label pill */}
                  {hoveredElementId &&
                    !selectedIds.includes(hoveredElementId) &&
                    measuredRects[hoveredElementId] &&
                    (() => {
                      const r = measuredRects[hoveredElementId];
                      const node = uiTree.byId[hoveredElementId];
                      const showBelow = r.top < 30;
                      return (
                        <div
                          style={{
                            left: r.left - 2,
                            top: r.top - 2,
                            width: r.width + 4,
                            height: r.height + 4,
                          }}
                          className="absolute rounded-lg border-2 border-dashed border-sky-400/95 bg-sky-400/8 transition-[left,top,width,height] duration-75"
                        >
                          <div
                            className={`absolute left-0 ${
                              showBelow ? 'top-full mt-1' : 'bottom-full mb-1'
                            } inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#0f172a]/95 border border-sky-400/60 text-white text-[10.5px] font-medium whitespace-nowrap shadow-md`}
                          >
                            <span>{node?.label ?? hoveredElementId}</span>
                            {hoveredChain.length > 1 && (
                              <span className="text-sky-300/85 text-[9.5px] font-normal">
                                ↑/↓ parent·child
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                  {/* Crisp Orange Outlines for all Selected Elements (single or multi-select) */}
                  {selectedIds.map((selId, idx) => {
                    const r = measuredRects[selId];
                    if (!r) return null;
                    const node = uiTree.byId[selId];
                    const isFocused = activeNode?.id === selId;
                    const isPulsing = pulsedElementId === selId;
                    return (
                      <div
                        key={`sel-${selId}`}
                        style={{
                          left: r.left - 2,
                          top: r.top - 2,
                          width: r.width + 4,
                          height: r.height + 4,
                        }}
                        className={`absolute rounded-lg border-2 transition-[left,top,width,height,box-shadow] duration-100 ${
                          isPulsing
                            ? 'border-amber-300 ring-4 ring-amber-400/60 bg-amber-400/15'
                            : isFocused
                              ? 'border-[#f97316] shadow-[0_0_0_2px_rgba(249,115,22,0.28)]'
                              : 'border-amber-400/90 shadow-[0_0_0_1px_rgba(251,191,36,0.22)]'
                        }`}
                      >
                        <div className="absolute -top-2.5 -left-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#f97316] text-white text-[9.5px] font-bold leading-none shadow-sm whitespace-nowrap">
                          {selectedIds.length > 1 && (
                            <span className="tabular-nums">{idx + 1}</span>
                          )}
                          <span className="max-w-[140px] truncate font-semibold">
                            {node?.label ?? selId}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* INTERACTIVE SVG MARKUP OVERLAY (Optional Freehand / Circle / Rect / Arrow / Pin) */}
              <svg
                ref={svgRef}
                viewBox="0 0 1000 562.5"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                className={`absolute inset-0 w-full h-full z-30 ${
                  markupDrawMode ? 'cursor-crosshair pointer-events-auto' : 'pointer-events-none'
                }`}
                aria-label="HUD markup annotation layer"
              >
                <defs>
                  <marker
                    id="hud-markup-arrow"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6.5"
                    markerHeight="6.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 9 5 L 0 9 z" fill="#ef4444" />
                  </marker>
                </defs>
                {allVisibleStrokes.map((stroke) => {
                  const clickDeleteProps = !markupDrawMode
                    ? {
                        className: 'pointer-events-auto cursor-pointer hover:opacity-75',
                        onClick: (e: React.MouseEvent) => {
                          e.stopPropagation();
                          handleDeleteStroke(stroke.id);
                        },
                      }
                    : {};

                  if (stroke.kind === 'pin' && stroke.points[0]) {
                    const p = stroke.points[0];
                    return (
                      <g
                        key={stroke.id}
                        {...clickDeleteProps}
                        style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.55))' }}
                      >
                        <title>Click to remove pin</title>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={14}
                          fill="#ef4444"
                          stroke="#ffffff"
                          strokeWidth="2.5"
                        />
                        <text
                          x={p.x}
                          y={p.y + 4.5}
                          textAnchor="middle"
                          fontSize="13"
                          fontWeight="700"
                          fill="#ffffff"
                        >
                          {stroke.pinIndex ?? 1}
                        </text>
                      </g>
                    );
                  }

                  if (stroke.kind === 'circle' && stroke.points.length >= 2) {
                    const [a, b] = [stroke.points[0], stroke.points[stroke.points.length - 1]];
                    const cx = (a.x + b.x) / 2;
                    const cy = (a.y + b.y) / 2;
                    const rx = Math.max(6, Math.abs(b.x - a.x) / 2);
                    const ry = Math.max(6, Math.abs(b.y - a.y) / 2);
                    return (
                      <ellipse
                        key={stroke.id}
                        cx={cx}
                        cy={cy}
                        rx={rx}
                        ry={ry}
                        fill="rgba(239, 68, 68, 0.08)"
                        stroke="#ef4444"
                        strokeWidth="4.2"
                        style={{ filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.55))' }}
                        {...clickDeleteProps}
                      >
                        <title>Click to remove circle</title>
                      </ellipse>
                    );
                  }

                  if (stroke.kind === 'rect' && stroke.points.length >= 2) {
                    const [a, b] = [stroke.points[0], stroke.points[stroke.points.length - 1]];
                    const x = Math.min(a.x, b.x);
                    const y = Math.min(a.y, b.y);
                    const w = Math.max(8, Math.abs(b.x - a.x));
                    const h = Math.max(8, Math.abs(b.y - a.y));
                    return (
                      <rect
                        key={stroke.id}
                        x={x}
                        y={y}
                        width={w}
                        height={h}
                        rx={8}
                        fill="rgba(239, 68, 68, 0.08)"
                        stroke="#ef4444"
                        strokeWidth="4.2"
                        style={{ filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.55))' }}
                        {...clickDeleteProps}
                      >
                        <title>Click to remove rectangle</title>
                      </rect>
                    );
                  }

                  if (stroke.kind === 'arrow' && stroke.points.length >= 2) {
                    const [a, b] = [stroke.points[0], stroke.points[stroke.points.length - 1]];
                    return (
                      <line
                        key={stroke.id}
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke="#ef4444"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        markerEnd="url(#hud-markup-arrow)"
                        style={{ filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.55))' }}
                        {...clickDeleteProps}
                      >
                        <title>Click to remove arrow</title>
                      </line>
                    );
                  }

                  return (
                    <path
                      key={stroke.id}
                      d={pointsToSvgPath(stroke.points)}
                      fill="none"
                      stroke="#ef4444"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ filter: 'drop-shadow(0 1px 4px rgba(0,0,0,0.55))' }}
                      {...clickDeleteProps}
                    >
                      <title>Click to remove stroke</title>
                    </path>
                  );
                })}
              </svg>

              {markupDrawMode && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 pointer-events-none z-40 px-2.5 py-0.5 rounded-full bg-rose-600/95 text-white text-[10.5px] font-medium shadow-sm">
                  {activeDrawTool === 'pin'
                    ? 'Click anywhere to drop a callout pin · Esc to exit'
                    : `Drag to draw ${activeDrawTool} markup · Ctrl+Z to undo · Esc to exit`}
                </div>
              )}
            </div>

            {/* Plain-English Size & Readability Strip (sits cleanly below the stage so it never covers HUD widgets) */}
            {showReadabilityPanel && inspectedMetrics && !compareActive && (() => {
              const ratio = inspectedMetrics.contrastRatio;
              const readabilityLabel =
                ratio === null
                  ? null
                  : ratio >= 4.5
                    ? 'Easy to read'
                    : ratio >= 3
                      ? 'Okay on large text'
                      : 'Hard to read';
              const isReadableGood = ratio !== null && ratio >= 4.5;
              const fontPx = parseFloat(inspectedMetrics.fontSize) || 0;
              const smallScreenLabel = fontPx >= 11.5 ? 'Crisp on small screens' : 'Small on compact screens';

              return (
                <div
                  className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-3 py-1 rounded-xl border text-[11px] tabular-nums shadow-xs max-w-full ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-200'
                      : 'bg-white border-[#e2e8f0] text-[#111827]'
                  }`}
                >
                  <span className="font-semibold text-[#f97316] truncate max-w-[200px]">
                    {inspectedMetrics.label}
                  </span>
                  <span className={mutedTextCls}>
                    {inspectedMetrics.width} × {inspectedMetrics.height}px
                  </span>
                  <span className={mutedTextCls} title={`Inner padding: ${inspectedMetrics.padding}`}>
                    Clear spacing
                  </span>
                  <span className={mutedTextCls} title={`Text size: ${inspectedMetrics.fontSize}`}>
                    {smallScreenLabel}
                  </span>
                  {readabilityLabel && ratio !== null && (
                    <span
                      title={`Contrast ratio ${ratio}:1`}
                      className={`px-1.5 py-0.5 rounded text-[10.5px] font-semibold leading-none ${
                        isReadableGood
                          ? darkMode
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-emerald-50 text-emerald-700'
                          : darkMode
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {readabilityLabel}
                    </span>
                  )}
                  {inspectedMetrics.smallTargetWarning && (
                    <span
                      title="Under 44px — may feel tight on controller or touch"
                      className="text-amber-600 dark:text-amber-300 font-medium"
                    >
                      Small tap target
                    </span>
                  )}
                </div>
              );
            })()}

            {/* COMPACT PICK / DRAW FLOATING DOCK DIRECTLY BELOW THE 16:9 STAGE */}
            <div
              role="toolbar"
              aria-label="HUD element picker and optional markup dock"
              className="flex flex-wrap items-center justify-center gap-1 max-w-full px-2 py-1.5 rounded-2xl bg-[#111827] border border-slate-700/90 text-slate-200 shadow-lg shrink-0 select-none"
            >
              {/* Primary Pick Mode + Component / Deep (Ctrl) Toggle */}
              <button
                type="button"
                aria-pressed={!markupDrawMode}
                onClick={() => setActiveDrawTool(null)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  !markupDrawMode
                    ? 'bg-[#f97316] text-white shadow-xs'
                    : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <MousePointer2 className="w-3.5 h-3.5" />
                <span>Pick</span>
              </button>

              <div className="flex items-center p-0.5 rounded-full bg-slate-800/90 border border-slate-700/80">
                <button
                  type="button"
                  onClick={() => {
                    setActiveDrawTool(null);
                    setPickGranularity('component');
                  }}
                  title="Smart Component-First selection (snaps to whole HUD widget)"
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    !markupDrawMode && effectiveGranularity === 'component'
                      ? 'bg-slate-200 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Component
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveDrawTool(null);
                    setPickGranularity('deep');
                  }}
                  title="Deep Select child elements directly (or hold Ctrl while clicking)"
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    !markupDrawMode && effectiveGranularity === 'deep'
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Deep <span className="opacity-70 text-[10px]">Ctrl</span>
                </button>
              </div>

              <div className="h-4 w-px bg-slate-700 mx-0.5" aria-hidden="true" />

              {/* Secondary Optional Draw Toggle */}
              <button
                type="button"
                aria-expanded={drawToolsExpanded || markupDrawMode}
                onClick={() => {
                  if (drawToolsExpanded || markupDrawMode) {
                    setDrawToolsExpanded(false);
                    setActiveDrawTool(null);
                  } else {
                    setDrawToolsExpanded(true);
                    setActiveDrawTool('freehand');
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  markupDrawMode
                    ? 'bg-rose-500 text-white shadow-xs'
                    : drawToolsExpanded
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Draw</span>
                {strokes.length > 0 && (
                  <span className="px-1 rounded-full bg-rose-500/30 text-rose-200 text-[10px] tabular-nums">
                    {strokes.length}
                  </span>
                )}
              </button>

              {(drawToolsExpanded || markupDrawMode) && (
                <>
                  {(
                    [
                      { id: 'freehand', label: 'Freehand', icon: <PenTool className="w-3 h-3" /> },
                      { id: 'circle', label: 'Circle', icon: <Circle className="w-3 h-3" /> },
                      { id: 'rect', label: 'Rect', icon: <Square className="w-3 h-3" /> },
                      { id: 'arrow', label: 'Arrow', icon: <ArrowUpRight className="w-3 h-3" /> },
                      { id: 'pin', label: 'Pin', icon: <MapPin className="w-3 h-3" /> },
                    ] as const
                  ).map((tool) => {
                    const active = activeDrawTool === tool.id;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setActiveDrawTool((cur) => (cur === tool.id ? null : tool.id))}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-rose-500 text-white shadow-xs'
                            : 'text-slate-200 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        {tool.icon}
                        <span>{tool.label}</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => hudHistory.undo()}
                    disabled={!hudHistory.canUndo}
                    title="Undo last change (Ctrl+Z)"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium text-slate-200 hover:bg-slate-800 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Undo2 className="w-3 h-3" />
                    <span>Undo</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleClearScreenStrokes}
                    disabled={strokes.length === 0}
                    title="Clear all strokes on this screen (undoable)"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium text-slate-300 hover:bg-slate-800 hover:text-rose-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          </main>

          {/* RESIZABLE RIGHT COLUMN: Human Header + ↑ Parent / ↓ Child + Inline Element Chips + Propagation */}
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
                ariaLabel="Resize UI direction panel"
              />
              <div
                ref={promptPanelRef}
                style={{ width: rightPanelWidth }}
                className="ml-2 shrink-0 flex flex-col gap-3 min-h-0 overflow-y-auto"
              >
                <aside
                  className={`rounded-xl border shadow-xs overflow-hidden shrink-0 ${
                    darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-100'
                      : 'bg-white border-[#e2e8f0] text-[#111827]'
                  }`}
                  aria-label="Direction note"
                >
                  {/* Clean Human Header + Compact ↑ Parent / ↓ Child Stepping */}
                  <div
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-2 border-b ${
                      darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full shrink-0 bg-[#f97316]" />
                      <span className="text-[12.5px] font-semibold tracking-[-0.01em] truncate">
                        {selectedIds.length > 1
                          ? `${selectedIds.length} elements selected`
                          : activeNode?.label ?? activeScreen.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={handleStepParent}
                        disabled={!canStepParent}
                        title="Select parent container (Arrow Up / [)"
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[10.5px] font-medium transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                          darkMode
                            ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                            : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white'
                        }`}
                      >
                        <ArrowUp className="w-3 h-3" />
                        <span>Parent</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleStepChild}
                        disabled={!canStepChild}
                        title="Select child element (Arrow Down / ])"
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[10.5px] font-medium transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                          darkMode
                            ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                            : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white'
                        }`}
                      >
                        <ArrowDown className="w-3 h-3" />
                        <span>Child</span>
                      </button>
                      {selectedIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => syncSelectionAndChips([], null)}
                          title="Clear selected elements"
                          aria-label="Clear selected elements"
                          className={`p-1 rounded-md transition-colors cursor-pointer ${
                            darkMode
                              ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-800'
                              : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                          }`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Widget Color Swatch Readout + 9-Point Anchor Grid + Visual Style Presets */}
                  {activeNode && (
                    <div
                      className={`px-3.5 py-2.5 border-b space-y-2.5 text-[11px] ${
                        darkMode ? 'border-slate-800 bg-slate-900/60' : 'border-[#f3f4f6] bg-[#fafbfc]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={mutedTextCls}>Palette</span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {(activeGame === 'last-lantern'
                            ? ['#17120E', '#D99B4E', '#F8F1E5', '#DC2626']
                            : ['#0F172A', '#38BDF8', '#F59E0B', '#F8FAFC']
                          ).map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => {
                                void navigator.clipboard?.writeText(hex);
                                setCopiedSwatch(hex);
                                window.setTimeout(() => setCopiedSwatch(null), 1300);
                              }}
                              title={`Copy ${hex}`}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-black/15 cursor-pointer text-[10px] font-mono"
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-xs border border-black/20"
                                style={{ backgroundColor: hex }}
                              />
                              <span>{copiedSwatch === hex ? 'Copied' : hex}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* 9-Point Anchor Snap Grid */}
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className={`font-medium ${darkMode ? 'text-slate-200' : 'text-slate-700'}`}>
                            Anchor Snap
                          </div>
                          <div className={`text-[10px] ${mutedTextCls}`}>Nudge widget to 9 screen points</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <div
                            className={`grid grid-cols-3 gap-1 p-1.5 rounded-lg border ${
                              darkMode ? 'bg-slate-950 border-slate-700' : 'bg-white border-slate-200'
                            }`}
                            role="group"
                            aria-label="9-point anchor position grid"
                          >
                            {[
                              { label: 'Top Left', dx: -48, dy: -28 },
                              { label: 'Top Center', dx: 0, dy: -28 },
                              { label: 'Top Right', dx: 48, dy: -28 },
                              { label: 'Middle Left', dx: -48, dy: 0 },
                              { label: 'Default Center', dx: 0, dy: 0 },
                              { label: 'Middle Right', dx: 48, dy: 0 },
                              { label: 'Bottom Left', dx: -48, dy: 28 },
                              { label: 'Bottom Center', dx: 0, dy: 28 },
                              { label: 'Bottom Right', dx: 48, dy: 28 },
                            ].map((pt) => {
                              const curOff = widgetOffsets[`${activeScreen.id}:${activeNode.id}`] ?? { dx: 0, dy: 0 };
                              const activePt = Math.abs(curOff.dx - pt.dx) < 6 && Math.abs(curOff.dy - pt.dy) < 6;
                              return (
                                <button
                                  key={pt.label}
                                  type="button"
                                  title={pt.label}
                                  aria-label={`Snap to ${pt.label}`}
                                  onClick={() => {
                                    const key = `${activeScreen.id}:${activeNode.id}`;
                                    hudHistory.commit(
                                      (prev) => ({
                                        ...prev,
                                        widgetOffsets: {
                                          ...prev.widgetOffsets,
                                          [key]: { dx: pt.dx, dy: pt.dy },
                                        },
                                      }),
                                      `Snap ${activeNode.label} to ${pt.label}`
                                    );
                                  }}
                                  className={`w-3.5 h-3.5 rounded-sm flex items-center justify-center cursor-pointer transition-colors ${
                                    activePt
                                      ? 'bg-indigo-500'
                                      : darkMode
                                      ? 'hover:bg-slate-700'
                                      : 'hover:bg-slate-200'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      activePt ? 'bg-white' : darkMode ? 'bg-slate-500' : 'bg-slate-400'
                                    }`}
                                  />
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Visual Shared Style Cards */}
                      <div className="space-y-1">
                        <span className={`text-[10.5px] font-medium ${mutedTextCls}`}>Shared Style</span>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setStyleVariant('current');
                              setSwipeCompare(false);
                              setMockupCompare(false);
                            }}
                            className={`rounded-lg border p-2 text-left transition-all cursor-pointer ${
                              !compareActive && styleVariant === 'current'
                                ? 'border-indigo-500 ring-1 ring-indigo-500/40'
                                : darkMode
                                ? 'border-slate-700 hover:border-slate-500'
                                : 'border-slate-200 hover:border-slate-300'
                            } ${activeGame === 'last-lantern' ? 'bg-[#1c1612] text-[#f5e7d0]' : 'bg-[#0f172a] text-[#e2e8f0]'}`}
                          >
                            <div className="text-[14px] font-bold leading-none">Aa</div>
                            <div className="text-[10px] mt-1 opacity-80 truncate">Current</div>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setStyleVariant('alt');
                              setSwipeCompare(false);
                              setMockupCompare(false);
                            }}
                            className={`rounded-lg border p-2 text-left transition-all cursor-pointer ${
                              !compareActive && styleVariant === 'alt'
                                ? 'border-indigo-500 ring-1 ring-indigo-500/40'
                                : darkMode
                                ? 'border-slate-700 hover:border-slate-500'
                                : 'border-slate-200 hover:border-slate-300'
                            } ${activeGame === 'last-lantern' ? 'bg-[#f6ecd9] text-[#291f16]' : 'bg-[#1e1b4b] text-[#38bdf8]'}`}
                          >
                            <div className="text-[14px] font-bold leading-none">Aa</div>
                            <div className="text-[10px] mt-1 opacity-80 truncate">{altStyleLabel}</div>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="p-3.5 space-y-3">
                    {/* 1-click Queue New Position banner when widget was dragged */}
                    {hasMovedSelectedWidget && (
                      <div
                        className={`rounded-lg border p-2.5 space-y-2 ${
                          darkMode
                            ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                            : 'bg-amber-50/70 border-amber-200 text-amber-950'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="inline-flex items-center gap-1 font-medium">
                            <Move className="w-3 h-3 shrink-0" />
                            <span>Before → Here</span>
                          </span>
                          <span className="tabular-nums opacity-80">
                            {selectedOffset.dx >= 0 ? '+' : ''}
                            {Math.round(selectedOffset.dx)}px, {selectedOffset.dy >= 0 ? '+' : ''}
                            {Math.round(selectedOffset.dy)}px
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleQueueNewPosition}
                            className={`flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md text-[11.5px] font-medium cursor-pointer transition-colors ${
                              darkMode
                                ? 'bg-white hover:bg-slate-200 text-slate-900'
                                : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                            }`}
                          >
                            {positionQueuedNotice ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Position queued</span>
                              </>
                            ) : (
                              <span>Queue new position</span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={handleResetSelectedPosition}
                            title="Reset widget position"
                            className={`p-1.5 rounded-md border cursor-pointer transition-colors ${
                              darkMode
                                ? 'border-slate-700 bg-slate-800 text-slate-200 hover:text-white'
                                : 'border-[#e5e7eb] bg-white text-[#4b5563] hover:text-[#111827]'
                            }`}
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Your direction + InlineMediaPrompt (clickable UI element chips live inline right inside the chat!) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[12px] font-medium ${
                            darkMode ? 'text-slate-200' : 'text-[#374151]'
                          }`}
                        >
                          Your direction
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSidebarOpen(true);
                            setSidebarTab('layers');
                          }}
                          className={`inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer ${
                            darkMode ? 'text-amber-300' : 'text-amber-800'
                          }`}
                        >
                          <Layers className="w-3 h-3" />
                          <span>Pick from Layers</span>
                        </button>
                      </div>
                      <InlineMediaPrompt
                        key={activeScreen.id}
                        segments={promptSegments}
                        onChangeSegments={setPromptSegments}
                        onRemoveSegment={handleRemovePromptSegment}
                        onChipClick={(seg) => {
                          if (seg.elementId) {
                            handlePulseElement(seg.elementId);
                          }
                        }}
                        placeholder="Click elements on the HUD (Shift+click for multiple) and describe what to change..."
                        darkMode={darkMode}
                        minHeightClass="min-h-[120px]"
                      />
                    </div>

                    {/* Global-Consistent Propagation Scope (Studio v6 default: All matching screens) */}
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[11px] font-medium ${mutedTextCls}`}>Apply to</span>
                      <div className={`flex items-center p-0.5 rounded-lg border ${subtleWellCls}`}>
                        <button
                          type="button"
                          onClick={() => setPropagation('global_consistent')}
                          title="Apply style/pattern changes consistently across all matching screens & menus"
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] transition-colors cursor-pointer whitespace-nowrap ${
                            propagation === 'global_consistent'
                              ? darkMode
                                ? 'bg-slate-700 text-white font-medium'
                                : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                              : mutedTextCls
                          }`}
                        >
                          <Globe className="w-3 h-3 shrink-0" />
                          <span>All matching</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPropagation('this_screen_only')}
                          title="Apply only to this single screen"
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] transition-colors cursor-pointer whitespace-nowrap ${
                            propagation === 'this_screen_only'
                              ? darkMode
                                ? 'bg-slate-700 text-white font-medium'
                                : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                              : mutedTextCls
                          }`}
                        >
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span>This screen</span>
                        </button>
                      </div>
                    </div>

                    {/* Primary #111827 CTA */}
                    <button
                      type="button"
                      onClick={handleAddQueue}
                      disabled={!hasPromptContent}
                      className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg disabled:opacity-45 text-[12px] font-medium shadow-2xs transition-colors cursor-pointer whitespace-nowrap ${
                        darkMode
                          ? 'bg-white hover:bg-slate-200 text-slate-900'
                          : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                      }`}
                    >
                      {queuedNotice ? (
                        <>
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>Added to Review Queue</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5 shrink-0" />
                          <span>Add to Review Queue</span>
                        </>
                      )}
                    </button>
                  </div>
                </aside>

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
                          darkMode ? 'text-slate-200' : 'text-[#111827]'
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
                            ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                            : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#e5e7eb]/60'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[11.5px] leading-relaxed">
                      Drag widgets to snap · Hold <strong>Shift</strong> to lock X/Y axis or{' '}
                      <strong>Alt</strong> to disable snap &amp; measure spacing redlines ·
                      Right-click any HUD element for quick actions · Press <strong>Ctrl+V</strong>{' '}
                      to paste a reference screenshot
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Transient Status Toast (Undo/Redo, Paste, Copy, Revert) */}
      {statusToast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[85] px-3.5 py-1.5 rounded-full border text-[12px] font-medium shadow-lg pointer-events-none ${
            darkMode
              ? 'bg-slate-900/95 border-slate-600 text-slate-100'
              : 'bg-[#111827]/95 border-slate-700 text-white'
          }`}
        >
          {statusToast}
        </div>
      )}

      {/* Right-Click Context Menu for HUD Stage Widgets & Layers List */}
      <StudioContextMenu
        open={elementContextMenu.state.open}
        x={elementContextMenu.state.x}
        y={elementContextMenu.state.y}
        title={elementContextMenu.state.target?.label}
        items={contextMenuItems}
        onClose={elementContextMenu.closeMenu}
        darkMode={darkMode}
      />
    </div>
  );
};
