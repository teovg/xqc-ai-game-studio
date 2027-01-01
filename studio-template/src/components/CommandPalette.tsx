import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Layers,
  Box,
  Kanban,
  Music,
  X,
  ArrowRight,
  Compass,
  BookOpen,
  LayoutGrid,
  GitBranch,
  Film,
  Moon,
  Sun,
  ListChecks,
  Sparkles,
  Volume2,
  Keyboard,
  Clock,
  Clapperboard,
  RotateCcw,
  ShieldCheck,
  Type,
  Zap,
  Eye,
  MessageSquarePlus,
  Pin,
  Copy,
  Volume1,
} from 'lucide-react';
import type { StudioMacro } from '../utils/studioMacros';
import type { QuickPeekPayload } from './QuickPeekModal';
import type { GameId } from '../types/studio';
import type { NormalizedStudioDataset } from '../utils/studioAdapters';
import type { StudioTab } from './TopBar';

interface CommandPaletteProps {
  open: boolean;
  initialMode?: 'everything' | 'actions';
  onClose: () => void;
  dataset: NormalizedStudioDataset;
  activeGame?: GameId;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  onToggleQueue?: () => void;
  onOpenWelcome?: () => void;
  onToggleBibleDrawer?: () => void;
  onToggleMute?: () => void;
  onOpenShortcuts?: () => void;
  onOpenDailies?: () => void;
  onResetLayout?: () => void;
  onOpenProjectRules?: () => void;
  onOpenVersionHistory?: () => void;
  activeRulesCount?: number;
  readingSizeLabel?: string;
  onCycleReadingSize?: () => void;
  uiTicksEnabled?: boolean;
  onToggleUiTicks?: () => void;
  macros?: StudioMacro[];
  onRunMacro?: (macro: StudioMacro) => void;
  onQuickPeekItem?: (item: QuickPeekPayload) => void;
  onQueueItemTweak?: (item: { id?: string; label: string; tab: StudioTab }) => void;
  onOpenPieMenu?: () => void;
  assistantName?: string;
  storyNodes?: { id: string; label: string; gameId: GameId }[];
  uiScreens?: { id: string; label: string; gameId: GameId }[];
  onNavigate: (opts: { game?: GameId; tab: StudioTab; selectId?: string }) => void;
}

const RECENT_KEY = 'studio:recent-jumps';
const RECENT_MAX = 5;

function readRecentIds(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string').slice(0, RECENT_MAX);
  } catch {
    return [];
  }
}

function writeRecentIds(ids: string[]): void {
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(ids.slice(0, RECENT_MAX)));
  } catch {
    // ignore storage failure
  }
}

function metaGameId(item: object, fallback: GameId): GameId {
  const g = (item as Record<string, unknown>).gameId;
  return typeof g === 'string' && g.length > 0 ? g : fallback;
}

const DEFAULT_STORY_LABELS: { id: string; label: string }[] = [
  { id: 'story-flow', label: 'Story Flow' },
  { id: 'combat-rules', label: 'Combat Rules' },
  { id: 'hit-feel', label: 'Hit Feel & Juice' },
];

const DEFAULT_UI_LABELS: { id: string; label: string }[] = [
  { id: 'hud-main', label: 'In-game HUD' },
  { id: 'menu-main', label: 'Menus & Pause Screen' },
  { id: 'upgrade-cards', label: 'Upgrade Cards' },
];

interface PaletteItem {
  id: string;
  label: string;
  sublabel: string;
  keywords?: string;
  group:
    | 'Go to'
    | 'Recent'
    | 'Macros'
    | 'Actions'
    | 'Canvas Zones'
    | 'Game Bible'
    | '3D & Assets'
    | 'Kanban Tasks'
    | 'Sounds Lab'
    | 'Story & Rules'
    | 'Game UI'
    | 'Animations';
  game?: GameId;
  tab?: StudioTab;
  targetId?: string;
  previewImage?: string;
  action?: () => void;
  /** For Recent copies: the original item's group/id so icons stay accurate. */
  iconGroup?: PaletteItem['group'];
  iconId?: string;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  initialMode = 'everything',
  onClose,
  dataset,
  activeGame = 'last-lantern',
  darkMode = false,
  onToggleDarkMode,
  onToggleQueue,
  onOpenWelcome,
  onToggleBibleDrawer,
  onToggleMute,
  onOpenShortcuts,
  onOpenDailies,
  onResetLayout,
  onOpenProjectRules,
  onOpenVersionHistory,
  activeRulesCount = 0,
  readingSizeLabel = 'Default (100%)',
  onCycleReadingSize,
  uiTicksEnabled = true,
  onToggleUiTicks,
  macros = [],
  onRunMacro,
  onQuickPeekItem,
  onQueueItemTweak,
  onOpenPieMenu,
  assistantName,
  storyNodes,
  uiScreens,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const [paletteMode, setPaletteMode] = useState<'everything' | 'actions'>(initialMode);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [contextItem, setContextItem] = useState<PaletteItem | null>(null);
  const [showAllGames, setShowAllGames] = useState(false);
  const [recentIds, setRecentIds] = useState<string[]>(() => readRecentIds());
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setSelectedIndex(0);
      setContextItem(null);
    } else {
      setPaletteMode(initialMode);
      setContextItem(null);
      setRecentIds(readRecentIds());
    }
  }, [open, initialMode]);

  const gameName = (id: GameId): string =>
    dataset.projects.find((p) => p.id === id)?.name ??
    (id === 'last-lantern' ? 'The Last Lantern' : id === 'space-hoops' ? 'Space Hoops' : String(id));

  const items = useMemo<PaletteItem[]>(() => {
    const out: PaletteItem[] = [
      // Go to (all 8 Studio tabs, matching TopBar left-to-right order)
      { id: 'tab-kanban', label: 'Tasks (Kanban & Studio Floor)', sublabel: 'Live AI team floor, tasks & before/after review', keywords: 'tasks kanban office bots review', group: 'Go to', tab: 'kanban' },
      { id: 'tab-canvas', label: 'Canvas (Ideas & Boards)', sublabel: 'Multi-board whiteboard · Sketch ideas, pick & iterate with AI', keywords: 'canvas whiteboard sketch sticky thariq boards', group: 'Go to', tab: 'canvas' },
      { id: 'tab-bible', label: 'Game Bible', sublabel: 'Linked multi-doc vault · [[WikiLinks]], WYSIWYG & highlight-to-cite', keywords: 'bible doc plan cite markdown obsidian vault wikilinks', group: 'Go to', tab: 'bible' },
      { id: 'tab-gallery', label: 'Assets & Character Dossier', sublabel: 'Browse 3D models, 2D art, Adjust Look & Compare', keywords: 'assets gallery models characters 3d dossier', group: 'Go to', tab: 'gallery' },
      { id: 'tab-ui-hud', label: 'Game UI & HUD', sublabel: 'Drag HUD widgets, swipe themes, draw markup', keywords: 'game ui hud menu preview', group: 'Go to', tab: 'ui-hud' },
      { id: 'tab-systems', label: 'Story & Rules', sublabel: 'Story flow graph, mechanics rules & hit feel', keywords: 'story rules systems mechanics nodes', group: 'Go to', tab: 'systems' },
      { id: 'tab-mocap', label: 'Animations & Mocap', sublabel: '4-view mocap, multi-range timeline & character moves', keywords: 'animations mocap timeline sprites moves', group: 'Go to', tab: 'anim-mocap' },
      { id: 'tab-sounds', label: 'Sounds Lab', sublabel: 'Music, SFX, Play over music & Voice Cast', keywords: 'sounds audio music sfx voice', group: 'Go to', tab: 'sounds' },
      // Actions (also shown on their own when the query starts with ">")
      {
        id: 'act-dailies',
        label: 'Open Dailies Review Reel',
        sublabel: 'See everything waiting for your look, across every tab',
        keywords: 'dailies review reel needs look waiting all tabs',
        group: 'Actions',
        action: () => onOpenDailies?.(),
      },
      {
        id: 'act-theme',
        label: 'Toggle Light / Dark Theme',
        sublabel: darkMode
          ? 'Switch to light mode · saved automatically'
          : 'Switch to dark mode · saved automatically',
        keywords: 'dark light theme appearance switch mode',
        group: 'Actions',
        action: () => onToggleDarkMode?.(),
      },
      {
        id: 'act-mute',
        label: 'Toggle Master Mute',
        sublabel: 'Mute or unmute all studio audio',
        keywords: 'mute unmute master audio sound volume',
        group: 'Actions',
        action: () => onToggleMute?.(),
      },
      {
        id: 'act-queue',
        label: 'Toggle Review Queue',
        sublabel: 'Dock the Review Queue panel on the right',
        keywords: 'queue drawer review batch send copy open toggle',
        group: 'Actions',
        action: () => onToggleQueue?.(),
      },
      {
        id: 'act-bible-drawer',
        label: 'Open Game Bible Drawer',
        sublabel: 'Peek at your Game Bible beside the current workspace',
        keywords: 'bible drawer peek cite docs open toggle',
        group: 'Actions',
        action: () => onToggleBibleDrawer?.(),
      },
      {
        id: 'act-shortcuts',
        label: 'Open Keyboard Shortcuts (?)',
        sublabel: 'See every shortcut for this workspace',
        keywords: 'keyboard shortcuts keys hotkeys help open',
        group: 'Actions',
        action: () => onOpenShortcuts?.(),
      },
      {
        id: 'act-project-rules',
        label: `Confirmed Project Rules (${activeRulesCount})`,
        sublabel: 'Lock measurements & art decisions — pauses conflicting AI requests',
        keywords: 'rules confirmed conflict guard art standard constraints #core',
        group: 'Actions',
        action: () => onOpenProjectRules?.(),
      },
      {
        id: 'act-version-history',
        label: 'Design Version History & Selective Restore',
        sublabel: 'Save milestones, compare changes, cherry-pick restore, or export portable backup',
        keywords: 'version history milestone snapshot backup export import restore rollback diff',
        group: 'Actions',
        action: () => onOpenVersionHistory?.(),
      },
      {
        id: 'act-reading-size',
        label: `Reading Size · ${readingSizeLabel}`,
        sublabel: 'Cycle prose size in Game Bible & Canvas (keeps Game UI unchanged)',
        keywords: 'reading size font zoom text scale accessibility bigger smaller',
        group: 'Actions',
        action: () => onCycleReadingSize?.(),
      },
      {
        id: 'act-ui-ticks',
        label: `UI Sound Ticks · ${uiTicksEnabled ? 'On' : 'Off'}`,
        sublabel: 'Linear-style subtle haptic audio clicks on approve, snap & actions',
        keywords: 'sound ticks haptic micro audio feedback click linear',
        group: 'Actions',
        action: () => onToggleUiTicks?.(),
      },
      {
        id: 'act-pie-menu',
        label: 'Open Radial Pie Menu (Alt+Space)',
        sublabel: 'Blender-style radial quick actions around cursor for this tab',
        keywords: 'pie radial menu blender quick actions cursor',
        group: 'Actions',
        action: () => onOpenPieMenu?.(),
      },
      ...macros.map((m) => ({
        id: `macro-${m.id}`,
        label: `Run Macro: ${m.label}`,
        sublabel: m.description,
        keywords: `macro custom action reaper ${m.label} ${m.description}`,
        group: 'Macros' as const,
        action: () => onRunMacro?.(m),
      })),
      {
        id: 'act-reset-layout',
        label: 'Reset Panel Layout',
        sublabel: 'Put every panel back in its default spot',
        keywords: 'reset layout panels default restore',
        group: 'Actions',
        action: () => onResetLayout?.(),
      },
      {
        id: 'act-welcome',
        label: 'Welcome & Studio Guide',
        sublabel: 'Overview of all 8 workspaces & keyboard shortcuts',
        keywords: `welcome help guide shortcuts start here ${assistantName ?? ''}`.trim(),
        group: 'Actions',
        action: () => onOpenWelcome?.(),
      },
    ];

    for (const z of dataset.canvasZones) {
      const zoneGame = metaGameId(z, activeGame);
      out.push({
        id: `zone-${zoneGame}-${z.id}`,
        label: z.label,
        sublabel: `Canvas Zone · ${gameName(zoneGame)}`,
        group: 'Canvas Zones',
        game: zoneGame,
        tab: 'canvas',
        targetId: z.id,
      });
    }
    for (const sec of dataset.storybook) {
      const secGame = metaGameId(sec, activeGame);
      out.push({
        id: `sb-${secGame}-${sec.id}`,
        label: sec.title,
        sublabel: `${sec.category} · ${sec.origin}`,
        group: 'Game Bible',
        game: secGame,
        tab: 'bible',
        targetId: sec.id,
      });
    }
    for (const asset of dataset.galleryAssets) {
      out.push({
        id: `asset-${asset.id}`,
        label: asset.name,
        sublabel: `${asset.gameId === 'last-lantern' ? 'The Last Lantern' : 'Space Hoops'} · ${asset.qaBadge}`,
        keywords: `3d model asset ${asset.qaBadge} ${asset.status}`,
        group: '3D & Assets',
        game: asset.gameId,
        tab: 'gallery',
        targetId: asset.id,
        previewImage: asset.image,
      });
    }
    for (const task of dataset.tasks) {
      out.push({
        id: `task-${task.id}`,
        label: task.title.replace(/\s*\(-?\d+(?:\.\d+)?\s*LUFS\)/gi, ''),
        sublabel: `${task.statusBadge} · ${task.gameId === 'last-lantern' ? 'The Last Lantern' : 'Space Hoops'}`,
        group: 'Kanban Tasks',
        game: task.gameId,
        tab: 'kanban',
        targetId: task.id,
      });
    }
    for (const snd of dataset.sounds) {
      out.push({
        id: `snd-${snd.id}`,
        label: snd.name,
        sublabel: `${snd.category} · ${snd.gameId === 'last-lantern' ? 'The Last Lantern' : 'Space Hoops'}`,
        group: 'Sounds Lab',
        game: snd.gameId,
        tab: 'sounds',
        targetId: snd.id,
      });
    }
    const storyList = storyNodes ?? DEFAULT_STORY_LABELS.map((s) => ({ ...s, gameId: activeGame }));
    for (const node of storyList) {
      out.push({
        id: `story-${node.gameId}-${node.id}`,
        label: node.label,
        sublabel: `Story & Rules · ${gameName(node.gameId)}`,
        keywords: 'story rules flow node mechanics',
        group: 'Story & Rules',
        game: node.gameId,
        tab: 'systems',
        targetId: node.id,
      });
    }
    const uiList = uiScreens ?? DEFAULT_UI_LABELS.map((s) => ({ ...s, gameId: activeGame }));
    for (const screen of uiList) {
      out.push({
        id: `ui-${screen.gameId}-${screen.id}`,
        label: screen.label,
        sublabel: `Game UI · ${gameName(screen.gameId)}`,
        keywords: 'ui hud screen menu',
        group: 'Game UI',
        game: screen.gameId,
        tab: 'ui-hud',
        targetId: screen.id,
      });
    }
    for (const asset of dataset.galleryAssets) {
      for (const anim of asset.linkedAnimations ?? []) {
        out.push({
          id: `anim-${asset.id}-${anim.id}`,
          label: anim.label,
          sublabel: `Animation · ${asset.name} · ${gameName(asset.gameId)}`,
          keywords: `animation mocap clip ${anim.clipName ?? ''}`,
          group: 'Animations',
          game: asset.gameId,
          tab: 'anim-mocap',
          targetId: anim.id,
        });
      }
    }
    return out;
  }, [
    dataset,
    darkMode,
    activeGame,
    storyNodes,
    uiScreens,
    onToggleDarkMode,
    onToggleQueue,
    onOpenWelcome,
    onToggleBibleDrawer,
    onToggleMute,
    onOpenShortcuts,
    onOpenDailies,
    onResetLayout,
    onOpenProjectRules,
    onOpenVersionHistory,
    activeRulesCount,
    readingSizeLabel,
    onCycleReadingSize,
    uiTicksEnabled,
    onToggleUiTicks,
    macros,
    onRunMacro,
    onOpenPieMenu,
    assistantName,
  ]);

  const filtered = useMemo(() => {
    const rawQ = query.trim().toLowerCase();
    // Raycast/VS Code style: Actions tab or leading ">" shows only studio actions & macros.
    const actionMode = paletteMode === 'actions' || rawQ.startsWith('>');
    const strippedQ = rawQ.startsWith('>') ? rawQ.slice(1).trim() : rawQ;

    // Unity-style typed search filters: t:3d, t:sfx, t:doc, t:task, t:anim, t:macro, s:review
    const tokens = strippedQ.split(/\s+/).filter(Boolean);
    let typeFilter: string | null = null;
    let statusFilter: string | null = null;
    const textTokens: string[] = [];
    for (const tok of tokens) {
      if (tok.startsWith('t:') && tok.length > 2) typeFilter = tok.slice(2);
      else if (tok.startsWith('s:') && tok.length > 2) statusFilter = tok.slice(2);
      else textTokens.push(tok.startsWith('#') ? tok.slice(1) : tok);
    }
    const q = textTokens.join(' ').trim();

    const matchesTyped = (i: PaletteItem): boolean => {
      if (typeFilter) {
        if ((typeFilter === '3d' || typeFilter === 'asset') && i.group !== '3D & Assets') return false;
        if ((typeFilter === 'sfx' || typeFilter === 'sound') && i.group !== 'Sounds Lab') return false;
        if ((typeFilter === 'doc' || typeFilter === 'bible') && i.group !== 'Game Bible') return false;
        if (typeFilter === 'task' && i.group !== 'Kanban Tasks') return false;
        if (typeFilter === 'anim' && i.group !== 'Animations') return false;
        if (typeFilter === 'macro' && i.group !== 'Macros') return false;
      }
      if (statusFilter) {
        const hay = `${i.sublabel} ${i.keywords ?? ''}`.toLowerCase();
        if (!hay.includes(statusFilter)) return false;
      }
      return true;
    };

    const gameScoped = items.filter(
      (i) => (showAllGames || !i.game || i.game === activeGame) && matchesTyped(i)
    );
    if (actionMode) {
      return gameScoped
        .filter((i) => i.group === 'Actions' || i.group === 'Macros')
        .filter(
          (i) =>
            !q ||
            i.label.toLowerCase().includes(q) ||
            i.sublabel.toLowerCase().includes(q) ||
            i.group.toLowerCase().includes(q) ||
            (i.keywords && i.keywords.toLowerCase().includes(q))
        )
        .slice(0, 24);
    }
    if (!q && !typeFilter && !statusFilter) {
      const recents: PaletteItem[] = [];
      for (const rid of recentIds) {
        const found = gameScoped.find((i) => i.id === rid);
        if (found) {
          recents.push({
            ...found,
            id: `recent-${found.id}`,
            group: 'Recent',
            iconGroup: found.group,
            iconId: found.id,
          });
        }
      }
      return [...recents, ...gameScoped.slice(0, 18)];
    }
    return gameScoped
      .filter(
        (i) =>
          !q ||
          i.label.toLowerCase().includes(q) ||
          i.sublabel.toLowerCase().includes(q) ||
          i.group.toLowerCase().includes(q) ||
          (i.keywords && i.keywords.toLowerCase().includes(q))
      )
      .slice(0, 24);
  }, [items, query, paletteMode, activeGame, showAllGames, recentIds]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, paletteMode, showAllGames]);

  const executeItem = (item: PaletteItem) => {
    const baseId = item.iconId ?? item.id;
    const nextRecent = [baseId, ...recentIds.filter((r) => r !== baseId)].slice(0, RECENT_MAX);
    setRecentIds(nextRecent);
    writeRecentIds(nextRecent);
    if (item.action) {
      item.action();
    } else if (item.tab) {
      onNavigate({
        game: item.game,
        tab: item.tab,
        selectId: item.targetId,
      });
    }
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (contextItem) {
        setContextItem(null);
        return;
      }
      onClose();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (contextItem) {
        setContextItem(null);
      } else {
        const target = filtered[selectedIndex];
        if (target && target.tab) setContextItem(target);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) {
        setSelectedIndex((prev) => (prev + 1) % filtered.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) {
        setSelectedIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[selectedIndex];
      if (target) executeItem(target);
    }
  };

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${selectedIndex}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  if (!open) return null;

  const renderIcon = (item: PaletteItem) => {
    if (item.group === 'Recent' && !item.iconGroup) {
      return <Clock className="w-3.5 h-3.5 text-slate-500" />;
    }
    const grp = item.iconGroup ?? item.group;
    const iid = item.iconId ?? item.id;
    if (grp === 'Macros') {
      return <Zap className="w-3.5 h-3.5 text-amber-400" />;
    }
    if (grp === 'Actions') {
      if (iid === 'act-dailies') return <Clapperboard className="w-3.5 h-3.5 text-rose-500" />;
      if (iid === 'act-project-rules') return <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />;
      if (iid === 'act-reading-size') return <Type className="w-3.5 h-3.5 text-indigo-400" />;
      if (iid === 'act-ui-ticks') return <Volume1 className="w-3.5 h-3.5 text-sky-400" />;
      if (iid === 'act-pie-menu') return <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />;
      if (iid === 'act-reset-layout') return <RotateCcw className="w-3.5 h-3.5 text-amber-600" />;
      if (iid === 'act-theme') return darkMode ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5 text-indigo-500" />;
      if (iid === 'act-queue') return <ListChecks className="w-3.5 h-3.5 text-rose-500" />;
      if (iid === 'act-bible-drawer') return <BookOpen className="w-3.5 h-3.5 text-[#d93870]" />;
      if (iid === 'act-mute') return <Volume2 className="w-3.5 h-3.5 text-violet-500" />;
      if (iid === 'act-shortcuts') return <Keyboard className="w-3.5 h-3.5 text-sky-500" />;
      return <Sparkles className="w-3.5 h-3.5 text-emerald-500" />;
    }
    if (item.tab === 'bible') return <BookOpen className="w-3.5 h-3.5 text-[#d93870]" />;
    if (item.tab === 'ui-hud') return <LayoutGrid className="w-3.5 h-3.5 text-sky-500" />;
    if (item.tab === 'systems') return <GitBranch className="w-3.5 h-3.5 text-amber-500" />;
    if (item.tab === 'anim-mocap') return <Film className="w-3.5 h-3.5 text-purple-500" />;
    if (item.group === 'Canvas Zones' || item.tab === 'canvas') return <Compass className="w-3.5 h-3.5 text-emerald-600" />;
    if (item.group === 'Game Bible') return <Layers className="w-3.5 h-3.5 text-[#d93870]" />;
    if (item.group === '3D & Assets' || item.tab === 'gallery') return <Box className="w-3.5 h-3.5 text-indigo-600" />;
    if (item.group === 'Kanban Tasks' || item.tab === 'kanban') return <Kanban className="w-3.5 h-3.5 text-orange-600" />;
    return <Music className="w-3.5 h-3.5 text-violet-600" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/30 backdrop-blur-[2px] flex items-start justify-center pt-16 px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick Jump Command Palette"
        className={`w-full max-w-xl rounded-2xl shadow-2xl border overflow-hidden ${
          darkMode
            ? 'bg-slate-900 border-slate-700 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div
          className={`flex items-center gap-3 px-4 py-3 border-b ${
            darkMode ? 'border-slate-800' : 'border-slate-200/80'
          }`}
        >
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              paletteMode === 'actions'
                ? 'Search Studio actions...'
                : 'Search tabs, cards, #tags, rules — or type > for actions...'
            }
            className={`w-full text-[13.5px] outline-none bg-transparent ${
              darkMode
                ? 'text-slate-100 placeholder:text-slate-500'
                : 'text-slate-900 placeholder:text-slate-400'
            }`}
          />
          <button
            type="button"
            onClick={() => setShowAllGames((v) => !v)}
            className={`px-2 py-0.5 rounded-md border text-[11.5px] font-medium whitespace-nowrap cursor-pointer ${
              darkMode
                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {showAllGames ? 'All games' : gameName(activeGame)}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quick Jump"
            className={`p-1 rounded-md cursor-pointer ${
              darkMode
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className={`px-4 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 text-[11.5px] ${
            darkMode ? 'border-slate-800 bg-slate-900/60' : 'border-slate-100 bg-slate-50/70'
          }`}
        >
          <div className="flex items-center gap-1 flex-wrap" role="tablist" aria-label="Command palette scope">
            {(['everything', 'actions'] as const).map((m) => {
              const active = paletteMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPaletteMode(m)}
                  className={`px-2.5 py-0.5 rounded-md font-semibold transition-colors cursor-pointer ${
                    active
                      ? darkMode
                        ? 'bg-slate-700 text-white'
                        : 'bg-white text-slate-900 shadow-2xs ring-1 ring-slate-200'
                      : darkMode
                        ? 'text-slate-400 hover:text-slate-200'
                        : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {m === 'everything' ? 'Everything' : 'Actions'}
                </button>
              );
            })}
            {/* Unity-style quick typed filter chips */}
            {paletteMode === 'everything' && (
              <div className="ml-1 flex items-center gap-1 flex-wrap">
                {['t:3d', 't:sfx', 't:doc', 't:task', 't:macro', 's:review'].map((chip) => {
                  const active = query.toLowerCase().includes(chip);
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() =>
                        setQuery((cur) =>
                          cur.toLowerCase().includes(chip)
                            ? cur.replace(new RegExp(chip, 'ig'), '').trim()
                            : `${chip} ${cur}`.trim()
                        )
                      }
                      className={`px-1.5 py-0.5 rounded font-mono-code text-[10px] cursor-pointer transition-colors ${
                        active
                          ? 'bg-indigo-500 text-white font-semibold'
                          : darkMode
                            ? 'bg-slate-800 text-slate-400 hover:text-slate-100'
                            : 'bg-slate-200/70 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <span className={`text-[11px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            Tab · item actions
          </span>
        </div>

        {/* Raycast-style Contextual Action Sub-Menu for highlighted item (Tab) */}
        {contextItem && contextItem.tab && (
          <div
            role="region"
            aria-label="Contextual Item Actions"
            className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${
              darkMode ? 'bg-indigo-950/35 border-indigo-500/40' : 'bg-indigo-50 border-indigo-200'
            }`}
          >
            <span className="text-[12px] font-semibold truncate max-w-[220px]">
              Actions for “{contextItem.label}”
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => executeItem(contextItem)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-500 hover:bg-indigo-400 text-white text-[11px] font-semibold cursor-pointer"
              >
                <ArrowRight className="w-3 h-3" />
                <span>Open</span>
              </button>
              {onQuickPeekItem && (
                <button
                  type="button"
                  onClick={() => {
                    onQuickPeekItem({
                      id: contextItem.targetId ?? contextItem.id,
                      title: contextItem.label,
                      subtitle: contextItem.sublabel,
                      image: contextItem.previewImage,
                      tab: contextItem.tab!,
                    });
                    onClose();
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                    darkMode ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                  }`}
                >
                  <Eye className="w-3 h-3 text-indigo-400" />
                  <span>Quick Peek</span>
                </button>
              )}
              {onQueueItemTweak && (
                <button
                  type="button"
                  onClick={() => {
                    onQueueItemTweak({
                      id: contextItem.targetId,
                      label: contextItem.label,
                      tab: contextItem.tab!,
                    });
                    onClose();
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                    darkMode ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                  }`}
                >
                  <MessageSquarePlus className="w-3 h-3 text-rose-400" />
                  <span>Queue Tweak</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(`[[${contextItem.label}]]`).catch(() => {});
                  setContextItem(null);
                }}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                  darkMode ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <Copy className="w-3 h-3" />
                <span>Copy Ref</span>
              </button>
              {contextItem.previewImage && (
                <button
                  type="button"
                  onClick={() => {
                    import('./FloatingRefPin').then((m) =>
                      m.pinFloatingReference(contextItem.previewImage!, contextItem.label)
                    );
                    onClose();
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer ${
                    darkMode ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                  }`}
                >
                  <Pin className="w-3 h-3 text-amber-400" />
                  <span>Pin Ref</span>
                </button>
              )}
            </div>
          </div>
        )}

        <div ref={listRef} className="max-h-[370px] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className={`py-8 text-center text-[13px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              No matching tabs, actions, assets, sounds, or tasks.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const showGroupHeader = idx === 0 || filtered[idx - 1].group !== item.group;
              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader && (
                    <div
                      className={`px-3 pt-2 pb-0.5 text-[11px] font-bold uppercase tracking-wider ${
                        darkMode ? 'text-slate-400' : 'text-slate-400'
                      }`}
                    >
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    data-idx={idx}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => executeItem(item)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                      isSelected
                        ? darkMode
                          ? 'bg-slate-800 text-white ring-1 ring-slate-600'
                          : 'bg-slate-100 text-slate-900 ring-1 ring-slate-200'
                        : darkMode
                        ? 'text-slate-200 hover:bg-slate-800/70'
                        : 'text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${
                          darkMode
                            ? 'bg-slate-900 border-slate-700'
                            : 'bg-white border-slate-200/90'
                        }`}
                      >
                        {renderIcon(item)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold truncate">{item.label}</div>
                        <div className={`text-[12px] truncate ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                          {item.sublabel}
                        </div>
                      </div>
                    </div>
                    <ArrowRight
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isSelected
                          ? darkMode
                            ? 'text-white'
                            : 'text-slate-700'
                          : 'text-slate-300'
                      }`}
                    />
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div
          className={`px-4 py-2 border-t flex items-center justify-between text-[12px] ${
            darkMode
              ? 'border-slate-800 bg-slate-950/60 text-slate-400'
              : 'border-slate-100 bg-slate-50 text-slate-500'
          }`}
        >
          <span>Use ↑ / ↓ to select · Enter to jump · #tag · &gt; for actions · Esc</span>
          <span>Ctrl+Shift+P</span>
        </div>
      </div>
    </div>
  );
};
