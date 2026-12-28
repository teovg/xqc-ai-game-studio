import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Layers,
  BookOpen,
  Box,
  Kanban,
  Flame,
  Orbit,
  Sun,
  Moon,
  MessageSquarePlus,
  ListChecks,
  Music,
  Compass,
  LayoutGrid,
  GitBranch,
  Film,
  ChevronDown,
  Play,
  Square,
  Sparkles,
  Volume2,
  VolumeX,
  Keyboard,
  Zap,
  CircleDot,
} from 'lucide-react';
import type { StudioMacro } from '../utils/studioMacros';
import type { GameId, GameProjectMeta } from '../types/studio';
import {
  hasStudioLinkDrag,
  readStudioLinkDrag,
  type StudioLinkEndpoint,
} from '../utils/workspaceLinks';

export type StudioTab =
  | 'canvas'
  | 'bible'
  | 'gallery'
  | '3d-inspect'
  | 'ui-hud'
  | 'systems'
  | 'anim-mocap'
  | 'kanban'
  | 'sounds';

interface TopBarProps {
  projects: GameProjectMeta[];
  activeGame: GameId;
  onSelectGame: (game: GameId) => void;
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  onOpenSearch: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  masterMuted?: boolean;
  onToggleMasterMute?: () => void;
  smoothPlay: boolean;
  onToggleSmoothPlay: () => void;
  askCodexOpen: boolean;
  onToggleAskCodex: () => void;
  reviewQueueCount: number;
  queueOpen?: boolean;
  onOpenReviewQueue: () => void;
  bibleDrawerOpen?: boolean;
  onToggleBibleDrawer?: () => void;
  onOpenModuleTour?: () => void;
  onNotifyPlaytest?: (message: string) => void;
  galleryNeedsLookCount: number;
  kanbanReviewCount: number;
  activityByGame?: Record<string, { activeCount: number; readyCount: number; buildNumber?: number }>;
  onOpenShortcuts?: () => void;
  liveStatus?: 'live' | 'reconnecting' | 'demo';
  crashSummary?: string | null;
  assistantName?: string;
  dailiesCount?: number;
  onOpenDailies?: () => void;
  onDropItemToQueue?: (payload: {
    targetId?: string;
    targetName: string;
    tab: StudioTab;
    previewUrl?: string;
  }) => void;
  onDropWorkspaceLink?: (source: StudioLinkEndpoint, targetTab: StudioTab) => void;
  macros?: StudioMacro[];
  onRunMacro?: (macro: StudioMacro) => void;
  onAddMacro?: (macro: Omit<StudioMacro, 'id'>) => void;
  onOpenPieMenu?: (x: number, y: number) => void;
  updateAvailable?: boolean;
  onReloadStudio?: () => void;
}

const DEFAULT_ACTIVITY = { activeCount: 0, readyCount: 0, buildNumber: 14 };

const GAME_DOT_CLS: Record<string, string> = {
  'last-lantern': 'bg-emerald-500',
  'space-hoops': 'bg-blue-500',
};

export const TopBar: React.FC<TopBarProps> = ({
  projects,
  activeGame,
  onSelectGame,
  activeTab,
  onSelectTab,
  onOpenSearch,
  darkMode,
  onToggleDarkMode,
  masterMuted = false,
  onToggleMasterMute,
  smoothPlay,
  onToggleSmoothPlay,
  askCodexOpen,
  onToggleAskCodex,
  reviewQueueCount,
  queueOpen = false,
  onOpenReviewQueue,
  bibleDrawerOpen = false,
  onToggleBibleDrawer,
  onOpenModuleTour,
  onNotifyPlaytest,
  galleryNeedsLookCount,
  kanbanReviewCount,
  activityByGame,
  onOpenShortcuts,
  liveStatus = 'live',
  crashSummary = null,
  assistantName,
  dailiesCount = 0,
  onOpenDailies,
  onDropItemToQueue,
  onDropWorkspaceLink,
  macros = [],
  onRunMacro,
  onAddMacro,
  onOpenPieMenu,
  updateAvailable = false,
  onReloadStudio,
}) => {
  const aiName = assistantName?.trim() ? assistantName.trim() : 'AI';
  const [queueDragOver, setQueueDragOver] = useState(false);
  const [linkDropTab, setLinkDropTab] = useState<StudioTab | null>(null);
  const [macroMenuOpen, setMacroMenuOpen] = useState(false);
  const [newMacroLabel, setNewMacroLabel] = useState('');
  const [newMacroPrompt, setNewMacroPrompt] = useState('');
  const activeTabBtnRef = useRef<HTMLButtonElement | null>(null);

  // Keep the active workspace tab scrolled into view when the window resizes
  useEffect(() => {
    const keepVisible = () => {
      activeTabBtnRef.current?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    };
    keepVisible();
    window.addEventListener('resize', keepVisible);
    return () => window.removeEventListener('resize', keepVisible);
  }, [activeTab]);
  const [gameRunning, setGameRunning] = useState(false);
  const [playMenuOpen, setPlayMenuOpen] = useState(false);
  const [playMenuPos, setPlayMenuPos] = useState<{ top: number; right: number } | null>(null);
  const playGroupRef = useRef<HTMLDivElement | null>(null);
  const playMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setGameRunning(false);
    setPlayMenuOpen(false);
  }, [activeGame]);

  useEffect(() => {
    if (!playMenuOpen) return;

    const updatePos = () => {
      const rect = playGroupRef.current?.getBoundingClientRect();
      if (!rect) return;
      setPlayMenuPos({
        top: Math.round(rect.bottom + 6),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      });
    };

    updatePos();

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        playGroupRef.current?.contains(target) ||
        playMenuRef.current?.contains(target)
      ) {
        return;
      }
      setPlayMenuOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPlayMenuOpen(false);
    };

    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updatePos);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updatePos);
    };
  }, [playMenuOpen]);

  const activeBuild = (activityByGame?.[activeGame] ?? DEFAULT_ACTIVITY).buildNumber ?? 14;

  const tabs: {
    id: StudioTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    tooltip?: string;
  }[] = [
    {
      id: 'kanban',
      label: 'Tasks',
      icon: <Kanban className="w-3 h-3" />,
      badge: kanbanReviewCount > 0 ? kanbanReviewCount : undefined,
      tooltip: 'Tasks & Pixel Studio Floor',
    },
    {
      id: 'canvas',
      label: 'Canvas',
      icon: <Layers className="w-3 h-3" />,
      tooltip: 'Ideas Canvas · Brainstorm boards & iterate with AI',
    },
    {
      id: 'bible',
      label: 'Game Bible',
      icon: <BookOpen className="w-3 h-3" />,
      tooltip:
        activeTab === 'bible'
          ? 'Living Game Bible (Full Page)'
          : 'Peek & cite your Game Bible beside your workspace',
    },
    {
      id: 'gallery',
      label: 'Assets',
      icon: <Box className="w-3 h-3" />,
      badge: galleryNeedsLookCount > 0 ? galleryNeedsLookCount : undefined,
      tooltip: 'Assets, Characters & 3D/2D Dossier',
    },
    {
      id: 'ui-hud',
      label: 'Game UI',
      icon: <LayoutGrid className="w-3 h-3" />,
      tooltip: 'Game UI & HUD Previewer',
    },
    {
      id: 'systems',
      label: 'Story & Rules',
      icon: <GitBranch className="w-3 h-3" />,
      tooltip: 'Story Flow & Combat/Hit-Juice Rules',
    },
    {
      id: 'anim-mocap',
      label: 'Animations',
      icon: <Film className="w-3 h-3" />,
      tooltip: 'Character Animations & Webcam Mocap',
    },
    {
      id: 'sounds',
      label: 'Sounds',
      icon: <Music className="w-3 h-3" />,
      tooltip: 'Sounds, Music & Voice Lab',
    },
  ];

  const surfaceCls = darkMode
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-[#e5e7eb] text-[#111827]';

  const railBg = darkMode
    ? 'bg-slate-800/80 border-slate-700'
    : 'bg-[#f8f9fb] border-[#e5e7eb]';

  const utilBtnCls = darkMode
    ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
    : 'border-[#e5e7eb] bg-white text-[#4b5563] hover:bg-[#f8f9fb] hover:text-[#111827]';

  return (
    <header
      className={`h-[48px] shrink-0 border-b px-2 flex items-center justify-between gap-1 z-30 select-none overflow-hidden ${surfaceCls}`}
    >
      {/* Left: Brand + Game Switcher */}
      <div className="flex items-center gap-1 min-w-0 shrink-0">
        <div
          className="flex items-center gap-1 shrink-0"
          title="Open Studio · Game Workbench"
        >
          <div
            className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
              darkMode ? 'bg-slate-100 text-slate-900' : 'bg-[#111827] text-white'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
          </div>
          <span className="font-semibold text-[11px] tracking-[-0.015em] whitespace-nowrap">
            Studio
          </span>
        </div>

        <div className={`h-4 w-px shrink-0 ${darkMode ? 'bg-slate-700' : 'bg-[#e5e7eb]'}`} />

        {/* Game Switcher with calm per-game activity dot + count */}
        <div
          className={`flex items-center p-0.5 rounded-lg border shrink-0 ${railBg}`}
          role="tablist"
          aria-label="Game switcher"
        >
          {projects.map((project) => {
            const isActive = project.id === activeGame;
            const isLantern = project.id === 'last-lantern';
            const activity = activityByGame?.[project.id] ?? DEFAULT_ACTIVITY;
            const meta = {
              count: activity.activeCount,
              dotCls: GAME_DOT_CLS[project.id] ?? 'bg-slate-400',
              tooltip: `${activity.activeCount} active task${activity.activeCount === 1 ? '' : 's'} · ${activity.readyCount} ready`,
            };
            return (
              <button
                key={project.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectGame(project.id)}
                title={`${project.name} · ${meta.tooltip}`}
                className={`flex items-center gap-1 px-1.5 py-1 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? darkMode
                      ? 'bg-slate-700 text-white font-medium shadow-2xs'
                      : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                    : darkMode
                    ? 'text-slate-400 hover:text-slate-200'
                    : 'text-[#6b7280] hover:text-[#111827]'
                }`}
              >
                {isLantern ? (
                  <Flame
                    className={`w-3 h-3 shrink-0 ${
                      isActive ? 'text-amber-600' : 'text-[#9ca3af]'
                    }`}
                  />
                ) : (
                  <Orbit
                    className={`w-3 h-3 shrink-0 ${
                      isActive ? 'text-slate-700 dark:text-slate-200' : 'text-[#9ca3af]'
                    }`}
                  />
                )}
                <span>{isLantern ? 'Last Lantern' : 'Space Hoops'}</span>
                <span
                  title={meta.tooltip}
                  className={`inline-flex items-center gap-1 px-1 py-0.5 rounded text-[10.5px] font-medium tabular-nums leading-none ${
                    isActive
                      ? darkMode
                        ? 'bg-slate-800/80 text-slate-200'
                        : 'bg-[#f3f4f6] text-[#374151]'
                      : darkMode
                      ? 'text-slate-400'
                      : 'text-[#6b7280]'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotCls}`} />
                  <span>{meta.count}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Center: 8 Crisp Scannable Primary Tabs */}
      <nav
        className={`flex items-center gap-0.5 p-0.5 rounded-lg border shrink overflow-x-auto max-w-[60vw] ${railBg}`}
        aria-label="Primary workspace views"
      >
        {tabs.map((tab) => {
          const isBibleDocked = tab.id === 'bible' && bibleDrawerOpen && activeTab !== 'bible';
          const isActive =
            activeTab === tab.id || (tab.id === 'gallery' && activeTab === '3d-inspect');
          const supportsLinkDrop =
            onDropWorkspaceLink &&
            (tab.id === 'bible' || tab.id === 'canvas' || tab.id === 'systems');
          const isLinkHover = linkDropTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={isActive ? activeTabBtnRef : undefined}
              type="button"
              title={
                supportsLinkDrop
                  ? `${tab.tooltip} · Drop a dragged link handle here to link`
                  : tab.tooltip
              }
              aria-pressed={isActive || isBibleDocked}
              onDragOver={
                supportsLinkDrop
                  ? (e) => {
                      if (!hasStudioLinkDrag(e)) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'link';
                      if (linkDropTab !== tab.id) setLinkDropTab(tab.id);
                    }
                  : undefined
              }
              onDragLeave={
                supportsLinkDrop
                  ? () => {
                      if (linkDropTab === tab.id) setLinkDropTab(null);
                    }
                  : undefined
              }
              onDrop={
                supportsLinkDrop
                  ? (e) => {
                      const src = readStudioLinkDrag(e);
                      setLinkDropTab(null);
                      if (!src || src.tab === tab.id) return;
                      e.preventDefault();
                      onDropWorkspaceLink(src, tab.id);
                    }
                  : undefined
              }
              onClick={() => {
                if (tab.id === 'bible' && activeTab !== 'bible' && onToggleBibleDrawer) {
                  onToggleBibleDrawer();
                } else {
                  onSelectTab(tab.id);
                }
              }}
              className={`flex items-center gap-1 px-1.5 py-1 rounded-md text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isLinkHover
                  ? 'bg-indigo-500 text-white ring-2 ring-indigo-300 font-semibold'
                  : isActive
                  ? darkMode
                    ? 'bg-slate-700 text-white shadow-2xs font-medium'
                    : 'bg-white text-[#111827] shadow-2xs ring-1 ring-[#e5e7eb] font-medium'
                  : isBibleDocked
                  ? darkMode
                    ? 'bg-indigo-950/80 text-indigo-200 ring-1 ring-indigo-500/60 font-medium'
                    : 'bg-indigo-50 text-indigo-800 ring-1 ring-indigo-300 font-medium'
                  : darkMode
                  ? 'text-slate-400 hover:text-slate-100 hover:bg-slate-700/50'
                  : 'text-[#4b5563] hover:text-[#111827] hover:bg-white/60'
              }`}
            >
              <span
                className={
                  isActive
                    ? darkMode
                      ? 'text-white'
                      : 'text-[#111827]'
                    : isBibleDocked
                    ? darkMode
                      ? 'text-indigo-300'
                      : 'text-indigo-600'
                    : 'text-[#9ca3af]'
                }
              >
                {tab.icon}
              </span>
              <span>{tab.label}</span>
              {isBibleDocked && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0"
                  aria-hidden="true"
                />
              )}
              {tab.badge !== undefined && (
                <span
                  className={`text-[10.5px] font-medium tabular-nums px-1 py-0.5 rounded-full leading-none ${
                    isActive
                      ? darkMode
                        ? 'bg-slate-600 text-slate-100'
                        : 'bg-[#f3f4f6] text-[#111827]'
                      : darkMode
                      ? 'bg-slate-700 text-slate-300'
                      : 'bg-[#e5e7eb]/75 text-[#4b5563]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Play Latest Split Pill + Compact Utility Controls + Tour + Ask + Queue */}
      <div className="flex items-center gap-1 shrink-0">
        {/* Build Status / Play Latest Split Pill + Options Popover */}
        <div
          ref={playGroupRef}
          className={`inline-flex items-stretch rounded-lg border transition-colors shrink-0 ${
            gameRunning
              ? darkMode
                ? 'border-emerald-700/70 bg-emerald-950/60 text-emerald-200'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : darkMode
              ? 'border-slate-700 bg-slate-800 text-slate-100'
              : 'border-[#e5e7eb] bg-white text-[#111827] shadow-2xs'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              const next = !gameRunning;
              setGameRunning(next);
              onNotifyPlaytest?.(
                next
                  ? `Playtest Build #${activeBuild} launched${smoothPlay ? ' · Smooth Play ON' : ''}`
                  : `Playtest Build #${activeBuild} stopped`
              );
            }}
            title={
              gameRunning
                ? `Build #${activeBuild} Running · Click to stop or switch focus`
                : `Build #${activeBuild} Ready to Play · Click to launch playtest`
            }
            className={`flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-l-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              gameRunning
                ? darkMode
                  ? 'hover:bg-emerald-900/70'
                  : 'hover:bg-emerald-100/80'
                : darkMode
                ? 'hover:bg-slate-700'
                : 'hover:bg-[#f8f9fb]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 bg-emerald-500 ${
                gameRunning ? 'animate-pulse' : ''
              }`}
            />
            <span>
              {gameRunning ? `Playing v${activeBuild}` : `Play v${activeBuild}`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setPlayMenuOpen((v) => !v)}
            title={
              smoothPlay
                ? 'Play options · Pause heavy builds while playing is ON'
                : 'Play options · Launch playtest & smooth play settings'
            }
            aria-label="Playtest options"
            aria-haspopup="menu"
            aria-expanded={playMenuOpen}
            className={`relative flex items-center justify-center px-1.5 rounded-r-lg border-l transition-colors cursor-pointer ${
              gameRunning
                ? darkMode
                  ? 'border-emerald-700/60 hover:bg-emerald-900/70'
                  : 'border-emerald-200 hover:bg-emerald-100/80'
                : darkMode
                ? 'border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white'
                : 'border-[#e5e7eb] text-[#6b7280] hover:bg-[#f8f9fb] hover:text-[#111827]'
            }`}
          >
            <ChevronDown
              className={`w-3 h-3 transition-transform ${playMenuOpen ? 'rotate-180' : ''}`}
            />
            {smoothPlay && (
              <span
                className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-500"
                aria-hidden="true"
              />
            )}
          </button>
        </div>

        {/* Playtest Options Popover (fixed-positioned so header stays overflow-safe) */}
        {playMenuOpen && playMenuPos && (
          <div
            ref={playMenuRef}
            role="menu"
            aria-label="Playtest options"
            style={{ top: playMenuPos.top, right: playMenuPos.right }}
            className={`fixed z-50 w-[264px] rounded-xl border shadow-xl p-1.5 select-none ${
              darkMode
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-[#e5e7eb] text-[#111827]'
            }`}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const next = !gameRunning;
                setGameRunning(next);
                setPlayMenuOpen(false);
                onNotifyPlaytest?.(
                  next
                    ? `Playtest Build #${activeBuild} launched${smoothPlay ? ' · Smooth Play ON' : ''}`
                    : `Playtest Build #${activeBuild} stopped`
                );
              }}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-[12px] font-medium transition-colors cursor-pointer ${
                darkMode ? 'hover:bg-slate-800 text-slate-100' : 'hover:bg-[#f8f9fb] text-[#111827]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                    gameRunning
                      ? darkMode
                        ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : darkMode
                      ? 'bg-slate-800 text-slate-200 border border-slate-700'
                      : 'bg-[#f8f9fb] text-[#111827] border border-[#e5e7eb]'
                  }`}
                >
                  {gameRunning ? (
                    <Square className="w-3 h-3 fill-current" />
                  ) : (
                    <Play className="w-3 h-3 fill-current ml-0.5" />
                  )}
                </span>
                <span className="truncate">
                  {gameRunning
                    ? `Stop Playtest (Build #${activeBuild})`
                    : `Launch Playtest (Build #${activeBuild})`}
                </span>
              </span>
            </button>

            <div
              className={`my-1 border-t ${darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'}`}
            />

            <button
              type="button"
              role="switch"
              aria-checked={smoothPlay}
              onClick={onToggleSmoothPlay}
              className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                darkMode ? 'hover:bg-slate-800' : 'hover:bg-[#f8f9fb]'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11.5px] font-medium leading-snug">
                  Pause heavy builds while playing
                </div>
                <div className="text-[10.5px] text-[#6b7280] leading-tight mt-0.5">
                  Smooth Play · keeps frame rate steady
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`text-[10px] font-bold uppercase ${
                    smoothPlay
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : darkMode
                      ? 'text-slate-400'
                      : 'text-slate-500'
                  }`}
                >
                  {smoothPlay ? 'On' : 'Off'}
                </span>
                <span
                  className={`relative inline-flex h-4.5 w-8 shrink-0 items-center rounded-full transition-colors ${
                    smoothPlay
                      ? 'bg-emerald-600'
                      : darkMode
                      ? 'bg-slate-700'
                      : 'bg-[#d1d5db]'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-2xs transition-transform ${
                      smoothPlay ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </div>
            </button>
          </div>
        )}

        {/* Global Ctrl+K Quick-Jump */}
        <button
          type="button"
          onClick={onOpenSearch}
          title="Quick jump to any asset, sound, canvas zone, or task (Ctrl+K)"
          className={`flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${utilBtnCls}`}
        >
          <Search className={`w-3 h-3 ${darkMode ? 'text-slate-300' : 'text-[#9ca3af]'}`} />
          <kbd className={`text-[10.5px] font-medium tabular-nums ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}>
            Ctrl+K
          </kbd>
        </button>

        {/* Master Mute (turns rose when muted so audio state is always obvious) */}
        {onToggleMasterMute && (
          <button
            type="button"
            onClick={onToggleMasterMute}
            aria-pressed={masterMuted}
            title={masterMuted ? 'Audio muted · Click to unmute' : 'Mute all studio audio'}
            aria-label={masterMuted ? 'Unmute all audio' : 'Mute all audio'}
            className={`w-6.5 h-6.5 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              masterMuted
                ? darkMode
                  ? 'border-rose-700 bg-rose-950/70 text-rose-300 hover:bg-rose-900/70'
                  : 'border-rose-300 bg-rose-50 text-rose-600 hover:bg-rose-100'
                : utilBtnCls
            }`}
          >
            {masterMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        )}

        {/* Light / Dark Toggle */}
        <button
          type="button"
          onClick={onToggleDarkMode}
          title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label="Toggle light or dark mode"
          className={`w-6.5 h-6.5 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${utilBtnCls}`}
        >
          {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        {/* Compact Module Tour trigger (lives in TopBar so it never covers any sidebar!) */}
        {onOpenModuleTour && activeTab !== '3d-inspect' && (
          <button
            type="button"
            onClick={onOpenModuleTour}
            title={
              activeTab === 'canvas'
                ? 'Open Thariq Canvas walkthrough'
                : 'Open quick walkthrough for this workspace'
            }
            aria-label={activeTab === 'canvas' ? 'Thariq Canvas Tour' : 'Module Tour'}
            className={`flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shadow-2xs shrink-0 ${utilBtnCls}`}
          >
            <Sparkles className="w-3 h-3 text-indigo-500 shrink-0" />
            <span className="hidden min-[1560px]:inline">Tour</span>
          </button>
        )}

        {onOpenShortcuts && (
          <button
            type="button"
            onClick={onOpenShortcuts}
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts"
            className={`w-6.5 h-6.5 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${utilBtnCls}`}
          >
            <Keyboard className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Blender-style Radial Pie Menu trigger (Alt+Space) */}
        {onOpenPieMenu && (
          <button
            type="button"
            onClick={(e) => onOpenPieMenu(e.clientX, e.clientY + 60)}
            title="Radial Pie Menu for this workspace (Alt+Space)"
            aria-label="Open Radial Pie Menu"
            className={`w-6.5 h-6.5 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${utilBtnCls}`}
          >
            <CircleDot className="w-3.5 h-3.5 text-fuchsia-400" />
          </button>
        )}

        {/* Reaper-style 1-Click Custom Macros popover */}
        {onRunMacro && (
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setMacroMenuOpen((v) => !v)}
              aria-expanded={macroMenuOpen}
              title="1-Click Custom AI Macros (Reaper-style)"
              aria-label="Custom Macros"
              className={`w-6.5 h-6.5 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                macroMenuOpen
                  ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                  : utilBtnCls
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
            </button>
            {macroMenuOpen && (
              <div
                role="dialog"
                aria-label="Custom 1-Click Macros"
                className={`fixed top-13 right-4 z-[85] w-80 rounded-2xl border shadow-2xl p-3 space-y-2 ${
                  darkMode
                    ? 'bg-[#1b1b1b] border-[#353535] text-slate-100'
                    : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold inline-flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    1-Click Custom Macros
                  </span>
                  <button
                    type="button"
                    onClick={() => setMacroMenuOpen(false)}
                    className="text-[11px] opacity-65 hover:opacity-100 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <div className="space-y-1">
                  {macros.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onRunMacro(m);
                        setMacroMenuOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-xl border transition-colors cursor-pointer ${
                        darkMode
                          ? 'bg-[#222222] border-[#353535] hover:border-amber-400/50 hover:bg-[#2a2a2a]'
                          : 'bg-slate-50 border-slate-200 hover:bg-amber-50/70'
                      }`}
                    >
                      <div className="text-[12px] font-semibold">{m.label}</div>
                      <div className={`text-[11px] line-clamp-1 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                        {m.description}
                      </div>
                    </button>
                  ))}
                </div>
                {onAddMacro && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newMacroLabel.trim() || !newMacroPrompt.trim()) return;
                      onAddMacro({
                        label: newMacroLabel.trim(),
                        description: newMacroPrompt.trim().slice(0, 64),
                        tab: activeTab,
                        action: 'request-change',
                        prompt: newMacroPrompt.trim(),
                      });
                      setNewMacroLabel('');
                      setNewMacroPrompt('');
                    }}
                    className="pt-2 border-t border-black/10 dark:border-white/10 space-y-1.5"
                  >
                    <input
                      type="text"
                      value={newMacroLabel}
                      onChange={(e) => setNewMacroLabel(e.target.value)}
                      placeholder="New macro name..."
                      className={`w-full h-7.5 px-2 rounded-lg border text-[11.5px] outline-none ${
                        darkMode
                          ? 'bg-[#161616] border-[#3b3b3b] text-white'
                          : 'bg-white border-slate-200 text-slate-900'
                      }`}
                    />
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newMacroPrompt}
                        onChange={(e) => setNewMacroPrompt(e.target.value)}
                        placeholder="Prompt sent on click..."
                        className={`flex-1 h-7.5 px-2 rounded-lg border text-[11.5px] outline-none ${
                          darkMode
                            ? 'bg-[#161616] border-[#3b3b3b] text-white'
                            : 'bg-white border-slate-200 text-slate-900'
                        }`}
                      />
                      <button
                        type="submit"
                        disabled={!newMacroLabel.trim() || !newMacroPrompt.trim()}
                        className="px-2.5 h-7.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                      >
                        Save
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        )}

        {/* Ask your AI (Clean Neutral Raised Surface) */}
        <button
          type="button"
          onClick={onToggleAskCodex}
          title={`Ask ${aiName} a quick question in plain English`}
          aria-label={`Ask ${aiName}`}
          className={`flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shadow-2xs shrink-0 ${
            askCodexOpen
              ? darkMode
                ? 'border-slate-500 bg-slate-700 text-white'
                : 'border-[#111827] bg-[#f8f9fb] text-[#111827]'
              : darkMode
              ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
              : 'border-[#e5e7eb] bg-white hover:bg-[#f8f9fb] text-[#111827]'
          }`}
        >
          <MessageSquarePlus
            className={`w-3 h-3 shrink-0 ${darkMode ? 'text-slate-300' : 'text-[#4b5563]'}`}
          />
          <span>{`Ask ${aiName}`}</span>
        </button>

        {/* Dailies: every item waiting for your look, across all tabs */}
        {onOpenDailies && (
          <button
            type="button"
            onClick={onOpenDailies}
            title="Review all items waiting for your look across every tab"
            className={`flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${utilBtnCls}`}
          >
            <Film className={`w-3 h-3 shrink-0 ${darkMode ? 'text-slate-300' : 'text-[#4b5563]'}`} />
            <span>Dailies</span>
            {dailiesCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10.5px] font-medium tabular-nums leading-none ${
                  darkMode ? 'bg-slate-700 text-slate-200' : 'bg-[#e5e7eb] text-[#111827]'
                }`}
              >
                {dailiesCount}
              </span>
            )}
          </button>
        )}

        {/* Primary CTA: Docked Review Queue Toggle (drop target for cards dragged from any tab) */}
        <button
          type="button"
          onClick={onOpenReviewQueue}
          aria-pressed={queueOpen}
          title={queueOpen ? 'Close docked Review Queue' : 'Open docked Review Queue beside workspace'}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes('application/x-studio-item')) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            if (!queueDragOver) setQueueDragOver(true);
          }}
          onDragLeave={() => setQueueDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setQueueDragOver(false);
            const raw = e.dataTransfer.getData('application/x-studio-item');
            if (!raw) return;
            try {
              const parsed = JSON.parse(raw) as {
                targetId?: string;
                targetName?: string;
                tab?: string;
                previewUrl?: string;
              };
              if (!parsed.targetName || !parsed.tab) return;
              onDropItemToQueue?.({
                targetId: parsed.targetId,
                targetName: parsed.targetName,
                tab: parsed.tab as StudioTab,
                previewUrl: parsed.previewUrl,
              });
            } catch {
              // ignore malformed drop payloads
            }
          }}
          className={`flex items-center gap-1 px-1.5 py-1 rounded-lg text-[11px] font-medium shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            queueOpen
              ? 'bg-[#c2255c] hover:bg-[#a61e4d] text-white'
              : darkMode
              ? 'bg-white hover:bg-slate-200 text-slate-900'
              : 'bg-[#111827] hover:bg-[#1f2937] text-white'
          } ${queueDragOver ? 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-white' : ''}`}
        >
          <ListChecks className="w-3 h-3 shrink-0 opacity-90" />
          <span>Queue</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10.5px] font-medium tabular-nums leading-none ${
              queueOpen
                ? 'bg-white/20 text-white'
                : darkMode
                ? 'bg-slate-900/15 text-slate-900'
                : 'bg-white/15 text-white'
            }`}
          >
            {reviewQueueCount}
          </span>
        </button>

        {updateAvailable && onReloadStudio && (
          <button
            type="button"
            onClick={onReloadStudio}
            title="Reload the studio to get the latest update"
            className={`flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              darkMode
                ? 'border-indigo-500 bg-indigo-950/70 text-indigo-200 hover:bg-indigo-900/70'
                : 'border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
            }`}
          >
            <span>Reload update</span>
          </button>
        )}

        {/* Live connection status (dot only on narrower screens to keep one row) */}
        <span
          role="status"
          title={
            crashSummary
              ? `Studio needs attention · ${crashSummary}`
              : liveStatus === 'reconnecting'
              ? 'Reconnecting… drafts safe'
              : 'Live · connected'
          }
          className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-full border text-[11px] font-medium leading-none shrink-0 ${
            liveStatus === 'reconnecting'
              ? darkMode
                ? 'border-amber-700 bg-amber-950/60 text-amber-300'
                : 'border-amber-200 bg-amber-50 text-amber-700'
              : darkMode
              ? 'border-emerald-800 bg-emerald-950/50 text-emerald-300'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              liveStatus === 'reconnecting' ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
            }`}
          />
          <span className="hidden min-[1560px]:inline">
            {liveStatus === 'reconnecting' ? 'Reconnecting' : 'Live'}
          </span>
        </span>
      </div>
    </header>
  );
};
