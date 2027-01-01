import React, { Suspense, lazy, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type {
  BibleToStorySyncEntry,
  GalleryAssetItem,
  GameId,
  InlinePromptSegment,
  ReviewQueueAction,
  SyncedStoryNodeEntry,
} from './types/studio';
import {
  getNormalizedStudioData,
  getInitialReviewQueue,
  getInitialActiveBatch,
  getInitialSentHistory,
  type ActiveBatchItem,
  type NormalizedStudioDataset,
  type SentQueueRecord,
} from './utils/studioAdapters';
import { TopBar, type StudioTab } from './components/TopBar';
import { CommandPalette } from './components/CommandPalette';
import { ReviewQueueDrawer, getQueueItemCategory, type DrawerQueueItem } from './components/ReviewQueueDrawer';
import { ShortcutSheetModal } from './components/ShortcutSheetModal';
import { TabErrorBoundary } from './components/TabErrorBoundary';
import { FloatingRefPin } from './components/FloatingRefPin';
import { GlobalMiniAudioBar } from './components/GlobalMiniAudioBar';
import { DailiesReviewModal, buildDailiesItems, type DailiesItem } from './components/DailiesReviewModal';
import { createStudioClient, type StudioClient, type StudioLiveStatus } from './utils/studioClient';
import { setGlobalAudioMuted } from './utils/globalAudioBus';
import { hasActiveLocalUndo, isEditableTarget } from './hooks/useStudioHistory';
import { HelpModal, AskAiPopover } from './components/HelpAndAskModals';
import { MediaLightbox } from './components/MediaLightbox';
import { ResizeHandle, usePersistedPanelWidth } from './components/ResizeHandle';
import { ModuleTour } from './components/ModuleTour';
import { ProjectRulesModal, RuleConflictDialog } from './components/ProjectRulesModal';
import { DesignVersionHistoryModal } from './components/DesignVersionHistoryModal';
import {
  detectRuleConflicts,
  loadProjectRules,
  saveProjectRules,
  type ProjectRule,
  type RuleConflictMatch,
} from './utils/projectRules';
import { addWorkspaceLink, type StudioLinkEndpoint } from './utils/workspaceLinks';
import { QuickPeekModal, type QuickPeekPayload } from './components/QuickPeekModal';
import { RadialPieMenu, type PieMenuAction } from './components/RadialPieMenu';
import {
  areUiTicksEnabled,
  playUiTick,
  setUiTicksEnabled,
} from './utils/uiSoundTicks';
import {
  loadStudioMacros,
  saveStudioMacros,
  type StudioMacro,
} from './utils/studioMacros';
import {
  getPendingGlbCount,
  subscribeGlbQueue,
} from './components/glbThumbnailEngine';
import type { AttachedMedia } from './components/FloatingPromptBox';

// Lazy-loaded workspaces so initial load stays lean and Three.js only loads when needed
const IdeasCanvasTab = lazy(() => import('./tabs/IdeasCanvasTab').then((m) => ({ default: m.IdeasCanvasTab })));
const GameBibleTab = lazy(() => import('./tabs/GameBibleTab').then((m) => ({ default: m.GameBibleTab })));
const GalleryTab = lazy(() => import('./tabs/GalleryTab').then((m) => ({ default: m.GalleryTab })));
const Model3DInspectorTab = lazy(() =>
  import('./tabs/Model3DInspectorTab').then((m) => ({ default: m.Model3DInspectorTab }))
);
const UiHudPreviewTab = lazy(() => import('./tabs/UiHudPreviewTab').then((m) => ({ default: m.UiHudPreviewTab })));
const SystemsStoryTab = lazy(() => import('./tabs/SystemsStoryTab').then((m) => ({ default: m.SystemsStoryTab })));
const AnimationMocapTab = lazy(() =>
  import('./tabs/AnimationMocapTab').then((m) => ({ default: m.AnimationMocapTab }))
);
const KanbanOfficeTab = lazy(() => import('./tabs/KanbanOfficeTab').then((m) => ({ default: m.KanbanOfficeTab })));
const SoundsLabTab = lazy(() => import('./tabs/SoundsLabTab').then((m) => ({ default: m.SoundsLabTab })));

declare global {
  interface Window {
    __STUDIO_READY__?: boolean;
  }
}

function parseUrlParams(): {
  game: GameId;
  tab: StudioTab;
  assetId: string | null;
  openGuide: boolean;
} {
  const params = new URLSearchParams(window.location.search);
  const rawGame = params.get('game');
  const rawTab = params.get('tab');
  const rawAsset = params.get('asset');
  const rawGuide = params.get('guide');

  const game: GameId =
    rawGame === 'space-hoops' || rawGame === 'last-lantern'
      ? rawGame
      : 'last-lantern';

  const openGuide = rawTab === 'welcome' || rawGuide === '1' || rawGuide === 'true';

  const tab: StudioTab =
    rawTab === 'canvas' ||
    rawTab === 'bible' ||
    rawTab === 'gallery' ||
    rawTab === '3d-inspect' ||
    rawTab === 'ui-hud' ||
    rawTab === 'systems' ||
    rawTab === 'anim-mocap' ||
    rawTab === 'kanban' ||
    rawTab === 'sounds'
      ? rawTab
      : 'canvas';

  return { game, tab, assetId: rawAsset, openGuide };
}

function buildFallbackDraftForAsset(asset: GalleryAssetItem): InlinePromptSegment[] {
  const mediaUrl =
    asset.image ||
    (asset.gameId === 'space-hoops'
      ? '/assets/space-hoops/mech-views.webp'
      : '/assets/last-lantern/concept/01-keyframe-emberfall.png');
  const mediaName = `${asset.id}.webp`;
  return [
    { type: 'text', text: 'Update ' },
    { type: 'media', mediaName, mediaSize: '112 KB', mediaUrl },
    { type: 'text', text: `: ${asset.lastPrompt}` },
  ];
}

function buildInitialDraftsByAssetId(
  dataset: NormalizedStudioDataset,
  startIn3DInspect: boolean
): Record<string, InlinePromptSegment[]> {
  const drafts: Record<string, InlinePromptSegment[]> = {};
  const lanternPrimaryId =
    dataset.floatingPromptExample['last-lantern']?.targetItemIds?.[0] ?? 'll-marigold-grade';
  const hoopsPrimaryId =
    dataset.floatingPromptExample['space-hoops']?.targetItemIds?.[0] ?? 'sh-mech-v2';

  for (const asset of dataset.galleryAssets) {
    if (asset.id === 'sh-mech-v2') {
      const seeded =
        startIn3DInspect && dataset.inlinePromptExamples['3d-inspect']?.length
          ? dataset.inlinePromptExamples['3d-inspect']
          : dataset.inlinePromptExamples['space-hoops'];
      drafts[asset.id] = seeded?.length
        ? seeded.map((seg) => ({ ...seg }))
        : buildFallbackDraftForAsset(asset);
    } else if (asset.id === hoopsPrimaryId && dataset.inlinePromptExamples['space-hoops']?.length) {
      drafts[asset.id] = dataset.inlinePromptExamples['space-hoops'].map((seg) => ({ ...seg }));
    } else if (
      asset.id === lanternPrimaryId &&
      dataset.inlinePromptExamples['last-lantern']?.length
    ) {
      drafts[asset.id] = dataset.inlinePromptExamples['last-lantern'].map((seg) => ({ ...seg }));
    } else {
      drafts[asset.id] = buildFallbackDraftForAsset(asset);
    }
  }

  return drafts;
}

interface UndoToastState {
  id: number;
  message: string;
  undo: () => void;
}

export default function App() {
  const dataset = useMemo(() => getNormalizedStudioData(), []);
  const initial = useMemo(() => parseUrlParams(), []);

  const [activeGame, setActiveGame] = useState<GameId>(initial.game);
  const [activeTab, setActiveTab] = useState<StudioTab>(initial.tab);
  const [inspected3DAssetId, setInspected3DAssetId] = useState<string>(
    initial.assetId || 'sh-mech-v2'
  );
  const [inspectStartInMarkup, setInspectStartInMarkup] = useState<boolean>(true);
  const [returnToGalleryAssetId, setReturnToGalleryAssetId] = useState<string | null>(null);
  const [draftsByAssetId, setDraftsByAssetId] = useState<Record<string, InlinePromptSegment[]>>(
    () => buildInitialDraftsByAssetId(dataset, initial.tab === '3d-inspect')
  );
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('studio:darkMode') === '1';
    } catch {
      return false;
    }
  });
  const [masterMuted, setMasterMuted] = useState<boolean>(false);
  const [smoothPlay, setSmoothPlay] = useState<boolean>(false);

  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [searchMode, setSearchMode] = useState<'everything' | 'actions'>('everything');
  const [helpOpen, setHelpOpen] = useState<boolean>(initial.openGuide);
  const [askAiOpen, setAskAiOpen] = useState<boolean>(false);
  const [dailiesOpen, setDailiesOpen] = useState<boolean>(false);
  const [rulesModalOpen, setRulesModalOpen] = useState<boolean>(false);
  const [versionHistoryOpen, setVersionHistoryOpen] = useState<boolean>(false);
  const [queueDrawerOpen, setQueueDrawerOpen] = useState<boolean>(false);
  const [bibleDrawerOpen, setBibleDrawerOpen] = useState<boolean>(false);
  const [bibleDrawerWidth, setBibleDrawerWidth] = usePersistedPanelWidth(
    `studio:bible-drawer:${activeGame}`,
    500,
    380,
    760
  );
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [readingScale, setReadingScale] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('studio:readingScale'));
      if ([0.94, 1, 1.12, 1.24].includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 1;
  });
  const [rulesByGame, setRulesByGame] = useState<Record<GameId, ProjectRule[]>>(() => ({
    'last-lantern': loadProjectRules('last-lantern'),
    'space-hoops': loadProjectRules('space-hoops'),
  }));
  const [pendingRuleConflict, setPendingRuleConflict] = useState<{
    conflict: RuleConflictMatch;
    entry: {
      targetId?: string;
      targetName: string;
      tab: StudioTab;
      note: string;
      attachments?: AttachedMedia[];
      action?: ReviewQueueAction;
    };
  } | null>(null);
  const [uiTicksEnabled, setUiTicksEnabledState] = useState<boolean>(() => areUiTicksEnabled());
  const [quickPeekItem, setQuickPeekItem] = useState<QuickPeekPayload | null>(null);
  const [pieMenuState, setPieMenuState] = useState<{ open: boolean; x: number; y: number }>({
    open: false,
    x: 720,
    y: 420,
  });
  const [macrosByGame, setMacrosByGame] = useState<Record<GameId, StudioMacro[]>>(() => ({
    'last-lantern': loadStudioMacros('last-lantern'),
    'space-hoops': loadStudioMacros('space-hoops'),
  }));
  const pointerPosRef = useRef<{ x: number; y: number }>({ x: 720, y: 420 });

  useEffect(() => {
    const track = (e: MouseEvent) => {
      pointerPosRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener('mousemove', track, { passive: true });
    return () => window.removeEventListener('mousemove', track);
  }, []);
  const [liveStatus, setLiveStatus] = useState<StudioLiveStatus>('demo');
  const [assistantName, setAssistantName] = useState<string>('AI');
  const [updateAvailable, setUpdateAvailable] = useState<boolean>(false);
  const [crashSummary, setCrashSummary] = useState<string | null>(null);
  const [tabResetNonce, setTabResetNonce] = useState<number>(0);
  const studioClientRef = useRef<StudioClient | null>(null);
  const [pendingPinnedCanvasMedia, setPendingPinnedCanvasMedia] = useState<{
    title: string;
    src?: string;
  } | null>(null);
  const [syncedBibleUpdatesByGame, setSyncedBibleUpdatesByGame] = useState<
    Record<string, BibleToStorySyncEntry[]>
  >({
    'last-lantern': [],
    'space-hoops': [],
  });
  const [tourOpenNonce, setTourOpenNonce] = useState<number>(0);
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const [infoToast, setInfoToast] = useState<string | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const infoTimerRef = useRef<number | null>(null);
  const prevTabBeforeWelcomeRef = useRef<StudioTab>(initial.tab);

  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [pendingGlbs, setPendingGlbs] = useState<number>(() => getPendingGlbCount());

  // Isolated per-game Review Queues & Revisions (Cross-Project Safe!)
  const [queuesByGame, setQueuesByGame] = useState<Record<GameId, DrawerQueueItem[]>>(() => ({
    'last-lantern': getInitialReviewQueue('last-lantern'),
    'space-hoops': getInitialReviewQueue('space-hoops'),
  }));
  const [revisionsByGame, setRevisionsByGame] = useState<Record<GameId, number>>({
    'last-lantern': 4,
    'space-hoops': 2,
  });
  const [activeBatch] = useState<ActiveBatchItem[]>(() => getInitialActiveBatch());
  const [sentHistory, setSentHistory] = useState<SentQueueRecord[]>(() => getInitialSentHistory());
  const [syncedStoryNodesByGame, setSyncedStoryNodesByGame] = useState<
    Record<GameId, SyncedStoryNodeEntry[]>
  >({
    'last-lantern': [],
    'space-hoops': [],
  });

  const handleSyncStoryNodeToBible = useCallback(
    (entry: SyncedStoryNodeEntry) => {
      setSyncedStoryNodesByGame((prev) => {
        const current = prev[activeGame] ?? [];
        const idx = current.findIndex((item) => item.nodeId === entry.nodeId);
        const next =
          idx >= 0
            ? current.map((item, i) => (i === idx ? entry : item))
            : [...current, entry];
        return { ...prev, [activeGame]: next };
      });
    },
    [activeGame]
  );

  const handleSyncBibleToStory = useCallback(
    (entry: BibleToStorySyncEntry) => {
      setSyncedBibleUpdatesByGame((prev) => {
        const current = prev[activeGame] ?? [];
        const idx = current.findIndex((item) => item.nodeId === entry.nodeId);
        const next =
          idx >= 0
            ? current.map((item, i) => (i === idx ? entry : item))
            : [...current, entry];
        return { ...prev, [activeGame]: next };
      });
    },
    [activeGame]
  );

  const activeProject = useMemo(
    () => dataset.projects.find((p) => p.id === activeGame) ?? dataset.projects[0],
    [dataset.projects, activeGame]
  );

  const inspected3DAsset = useMemo<GalleryAssetItem>(() => {
    const exact = dataset.galleryAssets.find((a) => a.id === inspected3DAssetId);
    if (exact) {
      return exact;
    }
    const gameAsset = dataset.galleryAssets.find((a) => a.gameId === activeGame);
    if (gameAsset) return gameAsset;
    const mechDefault = dataset.galleryAssets.find((a) => a.id === 'sh-mech-v2');
    return mechDefault ?? dataset.galleryAssets[0];
  }, [dataset.galleryAssets, inspected3DAssetId, activeGame]);

  const triggerInfoToast = useCallback((message: string) => {
    if (infoTimerRef.current) window.clearTimeout(infoTimerRef.current);
    setInfoToast(message);
    infoTimerRef.current = window.setTimeout(() => {
      setInfoToast(null);
      infoTimerRef.current = null;
    }, 3200);
  }, []);

  const triggerUndoToast = useCallback((message: string, undo: () => void) => {
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    const id = Date.now();
    setUndoToast({ id, message, undo });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast((cur) => (cur?.id === id ? null : cur));
      undoTimerRef.current = null;
    }, 5000);
  }, []);

  const handleRunUndo = useCallback(() => {
    if (!undoToast) return;
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const fn = undoToast.undo;
    setUndoToast(null);
    fn();
  }, [undoToast]);

  const handleDismissUndo = useCallback(() => {
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoToast(null);
  }, []);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) {
        window.clearTimeout(undoTimerRef.current);
      }
      if (infoTimerRef.current) {
        window.clearTimeout(infoTimerRef.current);
      }
    };
  }, []);

  // Pin-to-Canvas bridge: any tab can dispatch `studio:pin-to-canvas` with { title, src }
  useEffect(() => {
    const onPin = (evt: Event) => {
      const detail = (evt as CustomEvent<{ title?: string; src?: string } | undefined>).detail;
      const title = detail?.title?.trim() || 'media';
      setPendingPinnedCanvasMedia({ title, src: detail?.src });
      prevTabBeforeWelcomeRef.current = 'canvas';
      setHelpOpen(false);
      setActiveTab('canvas');
      triggerInfoToast(`Pinned '${title}' to Canvas`);
    };
    window.addEventListener('studio:pin-to-canvas', onPin);
    return () => window.removeEventListener('studio:pin-to-canvas', onPin);
  }, [triggerInfoToast]);

  // Connect live Studio client (falls back cleanly to demo mode when no local server.mjs is running)
  useEffect(() => {
    const client = createStudioClient({
      onStateChange: (next) => {
        setLiveStatus(next.status);
        setAssistantName(next.assistantName || 'AI');
        setUpdateAvailable(next.updateAvailable);
        if (next.crashSummary) setCrashSummary(next.crashSummary);
      },
    });
    studioClientRef.current = client;
    client.start();
    return () => {
      client.stop();
      studioClientRef.current = null;
    };
  }, []);

  // Keep global audio bus mute state synced with Studio master mute
  useEffect(() => {
    setGlobalAudioMuted(masterMuted);
  }, [masterMuted]);

  // Sync URL query params + browser Back/Forward navigation
  const isPopStateNavRef = useRef(false);
  useEffect(() => {
    const onPopState = () => {
      const parsed = parseUrlParams();
      isPopStateNavRef.current = true;
      setActiveGame(parsed.game);
      setActiveTab(parsed.tab);
      if (parsed.assetId) setInspected3DAssetId(parsed.assetId);
      setHelpOpen(parsed.openGuide);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    const prevGame = url.searchParams.get('game');
    const prevTab = url.searchParams.get('tab');
    url.searchParams.set('game', activeGame);
    if (helpOpen && prevTab === 'welcome') {
      // Preserve ?tab=welcome while the Welcome Guide is open
    } else {
      url.searchParams.set('tab', activeTab);
    }
    if (!helpOpen) {
      url.searchParams.delete('guide');
    }
    try {
      window.sessionStorage.setItem('studio:lastState', JSON.stringify({ game: activeGame, tab: activeTab }));
    } catch {
      // ignore storage errors
    }
    if (isPopStateNavRef.current) {
      isPopStateNavRef.current = false;
      return;
    }
    if (prevGame && prevTab && (prevGame !== activeGame || prevTab !== activeTab)) {
      window.history.pushState({}, '', url.toString());
    } else {
      window.history.replaceState({}, '', url.toString());
    }
  }, [activeGame, activeTab, helpOpen]);

  // Apply Light/Dark class & persist to localStorage
  useEffect(() => {
    document.documentElement.classList.toggle('studio-dark', darkMode);
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem('studio:darkMode', darkMode ? '1' : '0');
    } catch {
      // ignore storage failure
    }
  }, [darkMode]);

  // Sync Reading Size CSS variable (affects Game Bible & Canvas prose, never Game UI preview)
  useEffect(() => {
    document.documentElement.style.setProperty('--studio-read-scale', String(readingScale));
    try {
      window.localStorage.setItem('studio:readingScale', String(readingScale));
    } catch {
      // ignore
    }
  }, [readingScale]);

  const readingSizeLabel =
    readingScale === 0.94
      ? 'Compact (94%)'
      : readingScale === 1.12
        ? 'Comfortable (112%)'
        : readingScale === 1.24
          ? 'Large (124%)'
          : 'Default (100%)';

  const handleCycleReadingSize = useCallback(() => {
    const steps = [1, 1.12, 1.24, 0.94];
    setReadingScale((cur) => steps[(steps.indexOf(cur) + 1) % steps.length]);
  }, []);

  const activeGameRules = rulesByGame[activeGame] ?? [];
  const activeRulesCount = activeGameRules.filter((r) => r.active).length;

  const handleChangeProjectRules = useCallback(
    (next: ProjectRule[]) => {
      setRulesByGame((prev) => ({ ...prev, [activeGame]: next }));
      saveProjectRules(activeGame, next);
    },
    [activeGame]
  );

  const activeMacros = macrosByGame[activeGame] ?? [];

  const handleAddMacro = useCallback(
    (draft: Omit<StudioMacro, 'id'>) => {
      const nextMacro: StudioMacro = { ...draft, id: `macro-${Date.now().toString(36)}` };
      setMacrosByGame((prev) => {
        const next = [nextMacro, ...(prev[activeGame] ?? [])];
        saveStudioMacros(activeGame, next);
        return { ...prev, [activeGame]: next };
      });
      playUiTick('approve', masterMuted);
      triggerInfoToast(`Saved macro "${nextMacro.label}"`);
    },
    [activeGame, masterMuted, triggerInfoToast]
  );

  const handleToggleUiTicks = useCallback(() => {
    setUiTicksEnabledState((prev) => {
      const next = !prev;
      setUiTicksEnabled(next);
      if (next) playUiTick('snap', masterMuted);
      return next;
    });
  }, [masterMuted]);

  const handleLockPaletteRule = useCallback(
    (hexSummary: string, sourceLabel: string) => {
      const rule: ProjectRule = {
        id: `rule-palette-${Date.now().toString(36)}`,
        title: `Color Palette (${sourceLabel})`,
        aliases: ['palette', 'color', 'colors', 'hue', 'tint'],
        value: hexSummary,
        reason: `Locked from ${sourceLabel} via Visual Critique Palette Lock`,
        sourceDocTitle: 'Art Direction',
        active: true,
        updatedAt: 'Just now',
      };
      setRulesByGame((prev) => {
        const next = [rule, ...(prev[activeGame] ?? [])];
        saveProjectRules(activeGame, next);
        return { ...prev, [activeGame]: next };
      });
      triggerInfoToast(`Locked palette rule: ${hexSummary}`);
    },
    [activeGame, triggerInfoToast]
  );

  // Global shortcuts: Ctrl+K, Ctrl+Shift+P, Ctrl+Z, ?, Alt+1..8, Q, B and LIFO Escape
  useEffect(() => {
    const TAB_ORDER: StudioTab[] = [
      'kanban',
      'canvas',
      'bible',
      'gallery',
      'ui-hud',
      'systems',
      'anim-mocap',
      'sounds',
    ];
    const onKeyDown = (e: KeyboardEvent) => {
      const isEditable = isEditableTarget(e.target);
      const mod = e.ctrlKey || e.metaKey;
      const lower = e.key.toLowerCase();

      if (e.altKey && !mod && e.code === 'Space') {
        e.preventDefault();
        playUiTick('click', masterMuted);
        setPieMenuState((prev) => ({
          open: !prev.open,
          x: pointerPosRef.current.x,
          y: pointerPosRef.current.y,
        }));
        return;
      }

      if (mod && e.shiftKey && lower === 'p') {
        e.preventDefault();
        setSearchMode('actions');
        setSearchOpen(true);
        return;
      }

      if (mod && lower === 'k') {
        if (isEditable) return;
        e.preventDefault();
        setSearchMode('everything');
        setSearchOpen((v) => !v);
        return;
      }

      if (mod && !e.shiftKey && !e.altKey && lower === 'z') {
        if (undoToast && !isEditable && !hasActiveLocalUndo()) {
          e.preventDefault();
          handleRunUndo();
        }
        return;
      }

      if (e.altKey && !mod) {
        const match = /^Digit([1-8])$/.exec(e.code);
        if (match) {
          e.preventDefault();
          const tab = TAB_ORDER[Number(match[1]) - 1];
          setHelpOpen(false);
          if (tab === 'bible') setBibleDrawerOpen(false);
          prevTabBeforeWelcomeRef.current = tab;
          setActiveTab(tab);
          setHighlightId(null);
        }
        return;
      }

      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;
        // Strict LIFO: close only the topmost open layer
        if (pieMenuState.open) {
          setPieMenuState((p) => ({ ...p, open: false }));
        } else if (quickPeekItem) {
          setQuickPeekItem(null);
        } else if (pendingRuleConflict) {
          setPendingRuleConflict(null);
        } else if (rulesModalOpen) {
          setRulesModalOpen(false);
        } else if (versionHistoryOpen) {
          setVersionHistoryOpen(false);
        } else if (shortcutsOpen) {
          setShortcutsOpen(false);
        } else if (dailiesOpen) {
          setDailiesOpen(false);
        } else if (searchOpen) {
          setSearchOpen(false);
        } else if (askAiOpen) {
          setAskAiOpen(false);
        } else if (helpOpen) {
          setHelpOpen(false);
          setActiveTab(prevTabBeforeWelcomeRef.current);
        } else if (queueDrawerOpen) {
          setQueueDrawerOpen(false);
        } else if (bibleDrawerOpen) {
          setBibleDrawerOpen(false);
        }
        return;
      }

      if (isEditable || mod || e.altKey) return;

      if (e.code === 'Space' && (activeTab === 'gallery' || activeTab === 'kanban')) {
        const layerOpen =
          shortcutsOpen ||
          dailiesOpen ||
          searchOpen ||
          helpOpen ||
          askAiOpen ||
          rulesModalOpen ||
          versionHistoryOpen ||
          pieMenuState.open ||
          document.querySelector('[role="dialog"], [role="menu"]') !== null;
        if (!layerOpen) {
          e.preventDefault();
          playUiTick('click', masterMuted);
          if (activeTab === 'gallery') {
            const firstAsset =
              dataset.galleryAssets.find((a) => a.id === highlightId) ??
              dataset.galleryAssets.find((a) => a.gameId === activeGame);
            if (firstAsset) {
              setQuickPeekItem({
                id: firstAsset.id,
                title: firstAsset.name,
                subtitle: `${activeProject.name} · ${firstAsset.category}`,
                badge: firstAsset.qaBadge,
                description: firstAsset.lastPrompt,
                image: firstAsset.image,
                tab: 'gallery',
              });
            }
          } else {
            const firstTask =
              dataset.tasks.find((t) => t.id === highlightId) ??
              dataset.tasks.find((t) => t.gameId === activeGame);
            if (firstTask) {
              setQuickPeekItem({
                id: firstTask.id,
                title: firstTask.title,
                subtitle: `${activeProject.name} · ${firstTask.statusBadge}`,
                badge: firstTask.column,
                description: firstTask.userPromptQuote,
                image: firstTask.proof?.afterImage ?? firstTask.thumbnail,
                tab: 'kanban',
              });
            }
          }
          return;
        }
      }

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }

      if (lower === 'q' || lower === 'b') {
        const layerOpen =
          shortcutsOpen ||
          dailiesOpen ||
          searchOpen ||
          helpOpen ||
          askAiOpen ||
          document.querySelector('[role="dialog"], [role="menu"]') !== null;
        if (layerOpen) return;
        if (lower === 'q') {
          e.preventDefault();
          setBibleDrawerOpen(false);
          setQueueDrawerOpen((v) => !v);
        } else if (activeTab !== 'bible') {
          e.preventDefault();
          setQueueDrawerOpen(false);
          setBibleDrawerOpen((v) => !v);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    undoToast,
    handleRunUndo,
    helpOpen,
    shortcutsOpen,
    rulesModalOpen,
    pendingRuleConflict,
    dailiesOpen,
    searchOpen,
    askAiOpen,
    queueDrawerOpen,
    bibleDrawerOpen,
    activeTab,
  ]);

  // Subscribe to offscreen GLB thumbnail queue
  useEffect(() => {
    return subscribeGlbQueue(() => {
      setPendingGlbs(getPendingGlbCount());
    });
  }, []);

  // Deterministic readiness signal for Playwright capture.mjs:
  // Wait for fonts + all DOM <img> elements + zero pending Three.js GLB renders (+ 3D inspector ready)!
  useEffect(() => {
    let cancelled = false;
    window.__STUDIO_READY__ = false;

    const checkReady = async () => {
      try {
        await document.fonts.ready;
      } catch {
        // Ignore font readiness failure
      }
      if (cancelled) return;

      const waitImages = () =>
        new Promise<void>((resolve) => {
          const imgs = Array.from(document.querySelectorAll('img'));
          const pending = imgs.filter((img) => !img.complete);
          if (pending.length === 0) {
            resolve();
            return;
          }
          let left = pending.length;
          const done = () => {
            left -= 1;
            if (left <= 0) resolve();
          };
          pending.forEach((img) => {
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          });
          setTimeout(resolve, 4500);
        });

      // Give React frames to mount tab content & kick off GLB loads
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (cancelled) return;

      // Poll until all GLB offscreen renders settle
      const start = Date.now();
      while (getPendingGlbCount() > 0 && Date.now() - start < 12000) {
        await new Promise((r) => setTimeout(r, 80));
        if (cancelled) return;
      }

      // If on live 3D Inspector or Animation/Mocap tab, wait for [data-3d-ready="true"]
      if (activeTab === '3d-inspect' || activeTab === 'anim-mocap') {
        const inspectStart = Date.now();
        while (
          !document.querySelector('[data-3d-ready="true"]') &&
          Date.now() - inspectStart < 15000
        ) {
          await new Promise((r) => setTimeout(r, 100));
          if (cancelled) return;
        }
      }

      // Wait for all <img> (including newly stamped GLB dataUrls)
      await waitImages();
      if (cancelled) return;

      // Final paint tick
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (!cancelled) {
        window.__STUDIO_READY__ = true;
      }
    };

    checkReady();
    return () => {
      cancelled = true;
    };
  }, [activeGame, activeTab, inspected3DAssetId, pendingGlbs, helpOpen]);

  const currentQueue = queuesByGame[activeGame] || [];
  const currentRevision = revisionsByGame[activeGame] || 1;

  const handleUpdateAssetDraft = useCallback(
    (assetId: string, segments: InlinePromptSegment[]) => {
      setDraftsByAssetId((prev) => ({
        ...prev,
        [assetId]: segments,
      }));
    },
    []
  );

  const commitToReviewQueue = useCallback(
    (entry: {
      targetId?: string;
      targetName: string;
      tab: StudioTab;
      note: string;
      attachments?: AttachedMedia[];
      action?: ReviewQueueAction;
    }) => {
      const newItem: DrawerQueueItem = {
        itemId: `rq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        targetId: entry.targetId,
        targetName: entry.targetName,
        tab: entry.tab,
        note: entry.note,
        attachments: entry.attachments ?? [],
        action: entry.action ?? 'note',
        createdAt: 'Just now',
      };
      setQueuesByGame((prev) => ({
        ...prev,
        [activeGame]: [newItem, ...(prev[activeGame] || [])],
      }));
      setRevisionsByGame((prev) => ({
        ...prev,
        [activeGame]: (prev[activeGame] || 1) + 1,
      }));
      const gameSnapshot = activeGame;
      const actionLabel =
        entry.action === 'revert'
          ? `Queued revert for ${entry.targetName}`
          : entry.action === 'rollback'
          ? `Queued rollback for ${entry.targetName}`
          : `Added ${entry.targetName} to Queue`;
      triggerUndoToast(actionLabel, () => {
        setQueuesByGame((prev) => ({
          ...prev,
          [gameSnapshot]: (prev[gameSnapshot] || []).filter(
            (item) => item.itemId !== newItem.itemId
          ),
        }));
      });
    },
    [activeGame, triggerUndoToast]
  );

  const handleAddToReviewQueue = useCallback(
    (entry: {
      targetId?: string;
      targetName: string;
      tab: StudioTab;
      note: string;
      attachments?: AttachedMedia[];
      action?: ReviewQueueAction;
    }) => {
      const conflicts = detectRuleConflicts(entry.note, rulesByGame[activeGame] ?? []);
      if (conflicts.length > 0) {
        setPendingRuleConflict({ conflict: conflicts[0], entry });
        return;
      }
      commitToReviewQueue(entry);
    },
    [activeGame, rulesByGame, commitToReviewQueue]
  );

  const handleRunMacro = useCallback(
    (macro: StudioMacro) => {
      playUiTick('snap', masterMuted);
      commitToReviewQueue({
        targetId: macro.id,
        targetName: `Macro: ${macro.label}`,
        tab: macro.tab,
        note: macro.prompt,
        attachments: [],
        action: macro.action,
      });
    },
    [masterMuted, commitToReviewQueue]
  );

  const handleDropWorkspaceLink = useCallback(
    (source: StudioLinkEndpoint, targetTab: StudioTab) => {
      const targetEndpoint: StudioLinkEndpoint =
        targetTab === 'bible'
          ? {
              tab: 'bible',
              id: activeGame === 'space-hoops' ? 'sh-overview' : 'll-overview',
              label: `${activeProject.name} · Game Bible`,
            }
          : targetTab === 'systems'
            ? { tab: 'systems', id: 'story-flow', label: 'Story & Rules Flow' }
            : { tab: 'canvas', id: 'n-human-1', label: 'Ideas Canvas' };
      addWorkspaceLink(activeGame, source, targetEndpoint);
      triggerInfoToast(`Linked "${source.label}" ↔ ${targetEndpoint.label}`);
      if (targetTab === 'bible') {
        setBibleDrawerOpen(false);
        setActiveTab('bible');
      } else {
        setActiveTab(targetTab);
      }
    },
    [activeGame, activeProject.name, triggerInfoToast]
  );

  const handleAddBatchToReviewQueue = useCallback(
    (
      entries: {
        targetId?: string;
        targetName: string;
        tab: StudioTab;
        note: string;
        attachments?: AttachedMedia[];
        action?: ReviewQueueAction;
      }[],
      summaryMessage: string
    ) => {
      if (entries.length === 0) return;
      const now = Date.now();
      const newItems: DrawerQueueItem[] = entries.map((entry, idx) => ({
        itemId: `rq-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        targetId: entry.targetId,
        targetName: entry.targetName,
        tab: entry.tab,
        note: entry.note,
        attachments: entry.attachments ?? [],
        action: entry.action ?? 'note',
        createdAt: 'Just now',
      }));
      const gameSnapshot = activeGame;
      setQueuesByGame((prev) => ({
        ...prev,
        [gameSnapshot]: [...newItems, ...(prev[gameSnapshot] || [])],
      }));
      setRevisionsByGame((prev) => ({
        ...prev,
        [gameSnapshot]: (prev[gameSnapshot] || 1) + 1,
      }));
      const addedIds = new Set(newItems.map((x) => x.itemId));
      triggerUndoToast(summaryMessage, () => {
        setQueuesByGame((prev) => ({
          ...prev,
          [gameSnapshot]: (prev[gameSnapshot] || []).filter((item) => !addedIds.has(item.itemId)),
        }));
      });
    },
    [activeGame, triggerUndoToast]
  );

  const handleDuplicateQueueItem = (itemId: string) => {
    setQueuesByGame((prev) => {
      const list = [...(prev[activeGame] || [])];
      const idx = list.findIndex((x) => x.itemId === itemId);
      if (idx < 0) return prev;
      const orig = list[idx];
      const copy: DrawerQueueItem = {
        ...orig,
        itemId: `rq-dup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        targetName: `${orig.targetName} (copy)`,
        createdAt: 'Just now',
      };
      list.splice(idx + 1, 0, copy);
      return { ...prev, [activeGame]: list };
    });
  };

  const handleSplitQueueItem = (itemId: string) => {
    setQueuesByGame((prev) => {
      const list = [...(prev[activeGame] || [])];
      const idx = list.findIndex((x) => x.itemId === itemId);
      if (idx < 0) return prev;
      const orig = list[idx];
      const parts = orig.note.split(/(?<=[.!?])\s+/).filter(Boolean);
      if (parts.length < 2) return prev;
      const firstNote = parts[0];
      const restNote = parts.slice(1).join(' ');
      const updatedFirst: DrawerQueueItem = { ...orig, note: firstNote };
      const splitSecond: DrawerQueueItem = {
        ...orig,
        itemId: `rq-split-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        targetName: `${orig.targetName} (part 2)`,
        note: restNote,
        createdAt: 'Just now',
      };
      list.splice(idx, 1, updatedFirst, splitSecond);
      return { ...prev, [activeGame]: list };
    });
  };

  const handleUpdateQueueNote = (itemId: string, note: string) => {
    setQueuesByGame((prev) => ({
      ...prev,
      [activeGame]: (prev[activeGame] || []).map((item) =>
        item.itemId === itemId ? { ...item, note } : item
      ),
    }));
  };

  const handleMoveQueueItem = (index: number, direction: -1 | 1) => {
    setQueuesByGame((prev) => {
      const list = [...(prev[activeGame] || [])];
      const targetIdx = index + direction;
      if (targetIdx < 0 || targetIdx >= list.length) return prev;
      const [moved] = list.splice(index, 1);
      list.splice(targetIdx, 0, moved);
      return { ...prev, [activeGame]: list };
    });
  };

  const handleReorderQueueItem = (fromIdx: number, toIdx: number) => {
    setQueuesByGame((prev) => {
      const list = [...(prev[activeGame] || [])];
      if (
        fromIdx === toIdx ||
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= list.length ||
        toIdx >= list.length
      ) {
        return prev;
      }
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      return { ...prev, [activeGame]: list };
    });
  };

  const handleClearQueue = () => {
    const gameSnapshot = activeGame;
    const snapshot = queuesByGame[gameSnapshot] || [];
    if (snapshot.length === 0) return;
    setQueuesByGame((prev) => ({ ...prev, [gameSnapshot]: [] }));
    triggerUndoToast(
      `Cleared ${snapshot.length} item${snapshot.length === 1 ? '' : 's'} from Queue`,
      () => {
        setQueuesByGame((prev) => ({
          ...prev,
          [gameSnapshot]: [...snapshot, ...(prev[gameSnapshot] || [])],
        }));
      }
    );
  };

  // Put matched items back at their original positions after an undo
  const restoreQueueOrder = (
    before: DrawerQueueItem[],
    matchedIds: Set<string>,
    current: DrawerQueueItem[]
  ): DrawerQueueItem[] => {
    const currentMap = new Map(current.map((item) => [item.itemId, item]));
    const beforeIds = new Set(before.map((item) => item.itemId));
    const restored = before
      .filter((item) => matchedIds.has(item.itemId) || currentMap.has(item.itemId))
      .map((item) => currentMap.get(item.itemId) ?? item);
    const addedSince = current.filter((item) => !beforeIds.has(item.itemId));
    return [...addedSince, ...restored];
  };

  const handleRemoveQueueCategory = (cat: string) => {
    const gameSnapshot = activeGame;
    const before = queuesByGame[gameSnapshot] || [];
    const matched = before.filter((item) => getQueueItemCategory(item) === cat);
    if (matched.length === 0) return;
    const matchedIds = new Set(matched.map((item) => item.itemId));
    setQueuesByGame((prev) => ({
      ...prev,
      [gameSnapshot]: (prev[gameSnapshot] || []).filter((item) => !matchedIds.has(item.itemId)),
    }));
    triggerUndoToast(`Cleared ${matched.length} ${cat} item${matched.length === 1 ? '' : 's'}`, () => {
      setQueuesByGame((prev) => ({
        ...prev,
        [gameSnapshot]: restoreQueueOrder(before, matchedIds, prev[gameSnapshot] || []),
      }));
    });
  };

  const handleSendQueueCategory = (cat: string) => {
    const gameSnapshot = activeGame;
    const before = queuesByGame[gameSnapshot] || [];
    const matched = before.filter((item) => getQueueItemCategory(item) === cat);
    if (matched.length === 0) return;
    const matchedIds = new Set(matched.map((item) => item.itemId));
    const sentRecordId = `sent-${Date.now()}`;
    const summaryNames =
      matched
        .slice(0, 2)
        .map((i) => i.targetName)
        .join(' · ') + (matched.length > 2 ? ` + ${matched.length - 2} more` : '');
    const newRecord: SentQueueRecord = {
      id: sentRecordId,
      gameId: gameSnapshot,
      revision: currentRevision,
      sentAt: 'Just now',
      itemCount: matched.length,
      summary: `${cat}: ${summaryNames}`,
    };
    setSentHistory((prev) => [newRecord, ...prev]);
    setQueuesByGame((prev) => ({
      ...prev,
      [gameSnapshot]: (prev[gameSnapshot] || []).filter((item) => !matchedIds.has(item.itemId)),
    }));
    setRevisionsByGame((prev) => ({
      ...prev,
      [gameSnapshot]: (prev[gameSnapshot] || 1) + 1,
    }));
    triggerUndoToast(
      `Sent ${matched.length} ${cat} item${matched.length === 1 ? '' : 's'} to ${assistantName} · ${activeProject.name}`,
      () => {
        setQueuesByGame((prev) => ({
          ...prev,
          [gameSnapshot]: restoreQueueOrder(before, matchedIds, prev[gameSnapshot] || []),
        }));
        setSentHistory((prev) => prev.filter((rec) => rec.id !== sentRecordId));
      }
    );
  };

  const handleJumpToQueueItem = (item: DrawerQueueItem) => {
    setHelpOpen(false);
    if (item.tab === 'bible') setBibleDrawerOpen(false);
    if (item.tab === '3d-inspect' && item.targetId) {
      setInspected3DAssetId(item.targetId);
    }
    prevTabBeforeWelcomeRef.current = item.tab;
    setActiveTab(item.tab);
    setHighlightId(item.targetId ?? null);
  };

  const handleRemoveQueueItem = (itemId: string) => {
    const gameSnapshot = activeGame;
    const prevList = queuesByGame[gameSnapshot] || [];
    const removedIdx = prevList.findIndex((item) => item.itemId === itemId);
    const removedItem = removedIdx >= 0 ? prevList[removedIdx] : null;
    setQueuesByGame((prev) => ({
      ...prev,
      [gameSnapshot]: (prev[gameSnapshot] || []).filter((item) => item.itemId !== itemId),
    }));
    if (removedItem) {
      triggerUndoToast(`Removed ${removedItem.targetName}`, () => {
        setQueuesByGame((prev) => {
          const list = [...(prev[gameSnapshot] || [])];
          if (list.some((x) => x.itemId === removedItem.itemId)) return prev;
          const insertAt = Math.min(removedIdx, list.length);
          list.splice(insertAt, 0, removedItem);
          return { ...prev, [gameSnapshot]: list };
        });
      });
    }
  };

  const handleCopyQueue = useCallback(() => {
    const stamp = `[STUDIO_QUEUE projectId=${activeGame} name="${activeProject.name}" rev=${currentRevision}]`;
    const lines = currentQueue.map(
      (item, idx) =>
        `${idx + 1}. [${item.tab.toUpperCase()}${item.action !== 'note' ? ` · ${item.action.toUpperCase()}` : ''}] ${
          item.targetName
        }: ${item.note}${
          item.attachments.length > 0
            ? ` (refs: ${item.attachments.map((a) => a.name).join(', ')})`
            : ''
        }`
    );
    const payload = `${stamp}\n${lines.join('\n')}`;
    try {
      navigator.clipboard?.writeText(payload);
    } catch {
      // Clipboard may be restricted in headless mode
    }
    return payload;
  }, [activeGame, activeProject.name, currentRevision, currentQueue]);

  const handleSendQueue = useCallback(() => {
    const snapshot = [...currentQueue];
    if (snapshot.length === 0) return;
    const gameSnapshot = activeGame;
    const sentRecordId = `sent-${Date.now()}`;
    const summaryNames =
      snapshot
        .slice(0, 2)
        .map((i) => i.targetName)
        .join(' · ') + (snapshot.length > 2 ? ` + ${snapshot.length - 2} more` : '');
    const newRecord: SentQueueRecord = {
      id: sentRecordId,
      gameId: gameSnapshot,
      revision: currentRevision,
      sentAt: 'Just now',
      itemCount: snapshot.length,
      summary: summaryNames,
    };
    setSentHistory((prev) => [newRecord, ...prev]);
    setQueuesByGame((prev) => ({ ...prev, [gameSnapshot]: [] }));
    setRevisionsByGame((prev) => ({
      ...prev,
      [gameSnapshot]: (prev[gameSnapshot] || 1) + 1,
    }));
    void studioClientRef.current?.sendQueue({
      projectId: gameSnapshot,
      revision: currentRevision,
      items: snapshot,
    });
    triggerUndoToast(
      `Sent ${snapshot.length} item${snapshot.length === 1 ? '' : 's'} to ${assistantName} · ${activeProject.name}`,
      () => {
        setQueuesByGame((prev) => ({ ...prev, [gameSnapshot]: snapshot }));
        setSentHistory((prev) => prev.filter((rec) => rec.id !== sentRecordId));
      }
    );
  }, [activeGame, activeProject.name, assistantName, currentQueue, currentRevision, triggerUndoToast]);

  const dailiesCount = useMemo(
    () => buildDailiesItems(dataset, activeGame).length,
    [dataset, activeGame]
  );

  const handleResetLayout = useCallback(() => {
    setBibleDrawerWidth(500);
    setTabResetNonce((n) => n + 1);
    triggerInfoToast('Reset panel layout to defaults');
  }, [triggerInfoToast]);

  const handleDropItemToQueue = useCallback(
    (payload: { targetId?: string; targetName: string; tab: StudioTab; previewUrl?: string }) => {
      handleAddToReviewQueue({
        targetId: payload.targetId,
        targetName: payload.targetName,
        tab: payload.tab,
        note: `Review and refine ${payload.targetName}`,
        attachments: payload.previewUrl ? [{ name: payload.targetName, previewUrl: payload.previewUrl }] : [],
        action: 'note',
      });
    },
    [handleAddToReviewQueue]
  );

  const galleryNeedsLookCount = useMemo(
    () =>
      dataset.galleryAssets.filter(
        (a) =>
          a.gameId === activeGame &&
          (a.status === 'needs_look' || a.freshness === 'outdated')
      ).length,
    [dataset.galleryAssets, activeGame]
  );

  const kanbanReviewCount = useMemo(
    () =>
      dataset.tasks.filter(
        (t) => t.gameId === activeGame && t.column === 'review'
      ).length,
    [dataset.tasks, activeGame]
  );

  const activityByGame = useMemo(() => {
    const out: Record<string, { activeCount: number; readyCount: number; buildNumber?: number }> = {};
    for (const project of dataset.projects) {
      const gameTasks = dataset.tasks.filter((t) => t.gameId === project.id);
      const activeCount = gameTasks.filter(
        (t) => t.column === 'queued' || t.column === 'in_progress'
      ).length;
      const reviewTasks = gameTasks.filter((t) => t.column === 'review').length;
      const readyAssets = dataset.galleryAssets.filter(
        (a) => a.gameId === project.id && a.status === 'approved' && a.freshness !== 'outdated'
      ).length;
      out[project.id] = {
        activeCount,
        readyCount: reviewTasks + readyAssets,
        buildNumber: 14,
      };
    }
    return out;
  }, [dataset.projects, dataset.tasks, dataset.galleryAssets]);

  const otherActiveGameName = useMemo(() => {
    const other = dataset.projects.find((p) => p.id !== activeGame);
    return activeGame === 'space-hoops' && other ? other.name : null;
  }, [dataset.projects, activeGame]);

  return (
    <div
      className={`h-screen w-screen flex flex-col overflow-hidden ${
        darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#f8f9fb] text-[#111827]'
      }`}
    >
      {/* Top Studio Header Bar */}
      <TopBar
        projects={dataset.projects}
        activeGame={activeGame}
        onSelectGame={(game) => {
          setActiveGame(game);
          setHighlightId(null);
          setReturnToGalleryAssetId(null);
          if (activeTab === '3d-inspect') {
            setActiveTab('gallery');
          }
        }}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setHelpOpen(false);
          if (tab === 'bible') setBibleDrawerOpen(false);
          prevTabBeforeWelcomeRef.current = tab;
          setActiveTab(tab);
          setHighlightId(null);
        }}
        onOpenSearch={() => {
          setSearchMode('everything');
          setSearchOpen(true);
        }}
        onDropWorkspaceLink={handleDropWorkspaceLink}
        macros={activeMacros}
        onRunMacro={handleRunMacro}
        onAddMacro={handleAddMacro}
        onOpenPieMenu={(x, y) => {
          playUiTick('click', masterMuted);
          setPieMenuState({ open: true, x, y });
        }}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        masterMuted={masterMuted}
        onToggleMasterMute={() => setMasterMuted((v) => !v)}
        smoothPlay={smoothPlay}
        onToggleSmoothPlay={() => setSmoothPlay((v) => !v)}
        askCodexOpen={askAiOpen}
        onToggleAskCodex={() => setAskAiOpen((v) => !v)}
        assistantName={assistantName}
        dailiesCount={dailiesCount}
        onOpenDailies={() => setDailiesOpen(true)}
        onDropItemToQueue={handleDropItemToQueue}
        updateAvailable={updateAvailable}
        onReloadStudio={() => window.location.reload()}
        reviewQueueCount={currentQueue.length}
        queueOpen={queueDrawerOpen}
        onOpenReviewQueue={() => {
          setBibleDrawerOpen(false);
          setQueueDrawerOpen((v) => !v);
        }}
        bibleDrawerOpen={bibleDrawerOpen && activeTab !== 'bible'}
        onToggleBibleDrawer={() => {
          setQueueDrawerOpen(false);
          setBibleDrawerOpen((v) => !v);
        }}
        onOpenModuleTour={() => setTourOpenNonce((n) => n + 1)}
        onNotifyPlaytest={triggerInfoToast}
        galleryNeedsLookCount={galleryNeedsLookCount}
        kanbanReviewCount={kanbanReviewCount}
        activityByGame={activityByGame}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        liveStatus={liveStatus}
        crashSummary={crashSummary}
      />

      {/* Non-blocking Crash Shield banner */}
      {crashSummary && (
        <div
          role="alert"
          className={`shrink-0 flex items-center gap-3 px-4 py-2 border-b text-[12px] ${
            darkMode
              ? 'bg-rose-950/60 border-rose-800 text-rose-100'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span className="font-semibold shrink-0">Crash Shield</span>
          <span className="min-w-0 flex-1 truncate">{crashSummary}</span>
          <button
            type="button"
            onClick={() => {
              handleAddToReviewQueue({
                targetName: 'Crash fix',
                tab: activeTab,
                note: `Please fix this crash: ${crashSummary}`,
                attachments: [],
                action: 'build-step',
              });
              setCrashSummary(null);
            }}
            className="shrink-0 px-2.5 py-1 rounded-lg bg-[#c2255c] hover:bg-[#a61e4d] text-white text-[11.5px] font-semibold transition-colors cursor-pointer"
          >
            Queue fix
          </button>
          <button
            type="button"
            onClick={() => {
              handleAddToReviewQueue({
                targetName: 'Last working build',
                tab: activeTab,
                note: 'Restore the last working build.',
                attachments: [],
                action: 'rollback',
              });
              setCrashSummary(null);
            }}
            className={`shrink-0 px-2.5 py-1 rounded-lg border text-[11.5px] font-semibold transition-colors cursor-pointer ${
              darkMode
                ? 'bg-slate-900 border-rose-700 text-rose-200 hover:bg-slate-800'
                : 'bg-white border-rose-300 text-rose-800 hover:bg-rose-100'
            }`}
          >
            Restore last working build
          </button>
          <button
            type="button"
            onClick={() => setCrashSummary(null)}
            aria-label="Dismiss crash banner"
            className="shrink-0 p-1 rounded transition-colors cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Active Studio Workspace + Docked Push-Aside Review Queue */}
      <main className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
        <TabErrorBoundary
          tabLabel={activeTab}
          darkMode={darkMode}
          resetKey={`${activeGame}:${activeTab}:${tabResetNonce}`}
          onReset={() => setTabResetNonce((n) => n + 1)}
        >
        <Suspense
          fallback={
            <div
              className={`flex-1 flex items-center justify-center text-[13px] ${
                darkMode ? 'bg-slate-950 text-slate-400' : 'bg-[#f8f9fb] text-slate-500'
              }`}
            >
              Loading workspace…
            </div>
          }
        >
        {activeTab === 'canvas' && (
          <IdeasCanvasTab
            dataset={dataset}
            activeProject={activeProject}
            highlightNodeId={highlightId}
            masterMuted={masterMuted}
            darkMode={darkMode}
            reviewQueueCount={currentQueue.length}
            queueRevision={currentRevision}
            onAddToReviewQueue={handleAddToReviewQueue}
            onCopyQueue={handleCopyQueue}
            onOpenReviewQueue={() => {
              setBibleDrawerOpen(false);
              setQueueDrawerOpen(true);
            }}
            onOpenGameBible={() => {
              setQueueDrawerOpen(false);
              setBibleDrawerOpen((v) => !v);
            }}
            pendingPinnedMedia={pendingPinnedCanvasMedia}
            onConsumePinnedMedia={() => setPendingPinnedCanvasMedia(null)}
            onPromoteToBible={(title, summary, image) => {
              const nowId = `canvas-${Date.now()}`;
              handleSyncStoryNodeToBible({
                nodeId: nowId,
                title,
                kind: 'Canvas Pick',
                summary,
                details: [],
                media: image ? [{ id: `${nowId}-img`, name: title, src: image, kind: 'image' }] : undefined,
                updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              });
              triggerInfoToast(`Promoted "${title}" to Game Bible`);
              setQueueDrawerOpen(false);
              setBibleDrawerOpen(true);
            }}
            onSendToStory={(title, image) => {
              handleAddToReviewQueue({
                targetName: title,
                tab: 'systems',
                note: `Turn canvas concept "${title}" into a Story & Rules step.`,
                attachments: image ? [{ name: title, previewUrl: image }] : [],
                action: 'build-step',
              });
              setActiveTab('systems');
            }}
          />
        )}

        {activeTab === 'bible' && (
          <GameBibleTab
            dataset={dataset}
            activeGame={activeGame}
            currentTab={activeTab}
            darkMode={darkMode}
            masterMuted={masterMuted}
            onJumpToCanvasNode={(nodeId) => {
              setActiveTab('canvas');
              setHighlightId(nodeId);
            }}
            onAddToReviewQueue={handleAddToReviewQueue}
            highlightSectionId={highlightId}
            syncedStoryNodes={syncedStoryNodesByGame[activeGame] ?? []}
            onSyncBibleToStory={handleSyncBibleToStory}
            onJumpToStoryNode={(nodeId) => {
              setActiveTab('systems');
              setHighlightId(nodeId);
            }}
            onOpenProjectRules={() => setRulesModalOpen(true)}
            activeRulesCount={activeRulesCount}
          />
        )}

        {activeTab === 'gallery' && (
          <GalleryTab
            dataset={dataset}
            activeGame={activeGame}
            activeProject={activeProject}
            highlightAssetId={highlightId}
            preferredAssetId={returnToGalleryAssetId}
            draftsByAssetId={draftsByAssetId}
            onUpdateAssetDraft={handleUpdateAssetDraft}
            darkMode={darkMode}
            onAddToReviewQueue={handleAddToReviewQueue}
            onTriggerUndoToast={triggerUndoToast}
            onInspect3DModel={(asset, options) => {
              setInspected3DAssetId(asset.id);
              setInspectStartInMarkup(options?.startInMarkup ?? true);
              setActiveTab('3d-inspect');
            }}
            onLockPaletteRule={handleLockPaletteRule}
          />
        )}

        {activeTab === '3d-inspect' && inspected3DAsset && (
          <Model3DInspectorTab
            dataset={dataset}
            asset={inspected3DAsset}
            draftsByAssetId={draftsByAssetId}
            onUpdateAssetDraft={handleUpdateAssetDraft}
            initialMarkupMode={inspectStartInMarkup}
            darkMode={darkMode}
            onBackToGallery={() => {
              if (inspected3DAsset.gameId !== activeGame) {
                setActiveGame(inspected3DAsset.gameId);
              }
              setReturnToGalleryAssetId(inspected3DAsset.id);
              setActiveTab('gallery');
            }}
            onAddToReviewQueue={handleAddToReviewQueue}
            onSelectAsset={(assetId) => setInspected3DAssetId(assetId)}
            onTriggerUndoToast={triggerUndoToast}
          />
        )}

        {activeTab === 'ui-hud' && (
          <UiHudPreviewTab
            activeGame={activeGame}
            activeProject={activeProject}
            darkMode={darkMode}
            onAddToReviewQueue={handleAddToReviewQueue}
            onTriggerUndoToast={triggerUndoToast}
            onLockPaletteRule={handleLockPaletteRule}
          />
        )}

        {activeTab === 'systems' && (
          <SystemsStoryTab
            dataset={dataset}
            activeGame={activeGame}
            activeProject={activeProject}
            darkMode={darkMode}
            masterMuted={masterMuted}
            onAddToReviewQueue={handleAddToReviewQueue}
            onOpenBibleSection={(sectionId) => {
              setQueueDrawerOpen(false);
              setHighlightId(sectionId);
              setBibleDrawerOpen(true);
            }}
            onSyncNodeToBible={handleSyncStoryNodeToBible}
            syncedBibleUpdates={syncedBibleUpdatesByGame[activeGame] ?? []}
            onNavigateToAsset={(assetId) => {
              setActiveTab('gallery');
              setHighlightId(assetId);
            }}
            onTriggerUndoToast={triggerUndoToast}
          />
        )}

        {activeTab === 'anim-mocap' && (
          <AnimationMocapTab
            activeGame={activeGame}
            activeProject={activeProject}
            darkMode={darkMode}
            onAddToReviewQueue={handleAddToReviewQueue}
            onTriggerUndoToast={triggerUndoToast}
          />
        )}

        {activeTab === 'kanban' && (
          <KanbanOfficeTab
            dataset={dataset}
            activeGame={activeGame}
            highlightTaskId={highlightId}
            darkMode={darkMode}
            onAddToReviewQueue={handleAddToReviewQueue}
            onTriggerUndoToast={triggerUndoToast}
            onJumpToResult={(tab, targetId) => {
              if (tab === 'bible') setBibleDrawerOpen(false);
              setActiveTab(tab);
              setHighlightId(targetId ?? null);
            }}
          />
        )}

        {activeTab === 'sounds' && (
          <SoundsLabTab
            dataset={dataset}
            activeGame={activeGame}
            activeProject={activeProject}
            highlightSoundId={highlightId}
            masterMuted={masterMuted}
            onToggleMasterMute={() => setMasterMuted((v) => !v)}
            darkMode={darkMode}
            onAddToReviewQueue={handleAddToReviewQueue}
            onTriggerUndoToast={triggerUndoToast}
          />
        )}
        </Suspense>
        </TabErrorBoundary>
        </div>

        {/* Docked Slide-Over Game Bible Drawer (Right-to-Left beside any workspace!) */}
        {bibleDrawerOpen && activeTab !== 'bible' && (
          <div className="flex h-full shrink-0">
            <ResizeHandle
              side="left"
              width={bibleDrawerWidth}
              defaultSize={500}
              minWidth={380}
              maxWidth={760}
              onResize={setBibleDrawerWidth}
              darkMode={darkMode}
              ariaLabel="Resize Game Bible drawer"
            />
            <div
              style={{ width: bibleDrawerWidth }}
              className={`max-w-[58vw] shrink-0 h-full flex flex-col border-l shadow-xl overflow-hidden ${
                darkMode ? 'bg-slate-950 border-slate-700' : 'bg-white border-slate-200'
              }`}
            >
              <TabErrorBoundary
                tabLabel="Game Bible"
                darkMode={darkMode}
                resetKey={`bible-drawer:${activeGame}:${tabResetNonce}`}
                onReset={() => setTabResetNonce((n) => n + 1)}
              >
              <Suspense
                fallback={
                  <div className={`flex-1 flex items-center justify-center text-[12px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                    Loading Game Bible…
                  </div>
                }
              >
              <GameBibleTab
                dataset={dataset}
                activeGame={activeGame}
                currentTab={activeTab}
                darkMode={darkMode}
                masterMuted={masterMuted}
                dockedMode
                onCloseDocked={() => setBibleDrawerOpen(false)}
                onExpandFullPage={() => {
                  setBibleDrawerOpen(false);
                  setActiveTab('bible');
                }}
                onJumpToCanvasNode={(nodeId) => {
                  setActiveTab('canvas');
                  setHighlightId(nodeId);
                }}
                onAddToReviewQueue={handleAddToReviewQueue}
                highlightSectionId={highlightId}
                syncedStoryNodes={syncedStoryNodesByGame[activeGame] ?? []}
                onSyncBibleToStory={handleSyncBibleToStory}
                onJumpToStoryNode={(nodeId) => {
                  setBibleDrawerOpen(false);
                  setActiveTab('systems');
                  setHighlightId(nodeId);
                }}
              />
              </Suspense>
              </TabErrorBoundary>
            </div>
          </div>
        )}

        {/* Docked Push-Aside Review Queue Panel (No Backdrop Blur!) */}
        <ReviewQueueDrawer
          open={queueDrawerOpen}
          onClose={() => setQueueDrawerOpen(false)}
          activeProject={activeProject}
          assistantName={assistantName}
          revision={currentRevision}
          items={currentQueue}
          activeBatch={activeBatch}
          sentHistory={sentHistory}
          onUpdateNote={handleUpdateQueueNote}
          onMoveItem={handleMoveQueueItem}
          onRemoveItem={handleRemoveQueueItem}
          onDuplicateItem={handleDuplicateQueueItem}
          onSplitItem={handleSplitQueueItem}
          onCopyQueue={handleCopyQueue}
          onSendQueue={handleSendQueue}
          onJumpToKanban={(taskId) => {
            setActiveTab('kanban');
            if (taskId) setHighlightId(taskId);
          }}
          onAddToReviewQueue={handleAddToReviewQueue}
          onAddBatchToReviewQueue={handleAddBatchToReviewQueue}
          onReorderItem={handleReorderQueueItem}
          onJumpToItem={handleJumpToQueueItem}
          onClearQueue={handleClearQueue}
          onRemoveCategory={handleRemoveQueueCategory}
          onSendCategory={handleSendQueueCategory}
          otherActiveGameName={otherActiveGameName}
          darkMode={darkMode}
        />
      </main>

      {/* Global Ctrl+K / Ctrl+Shift+P Command Palette */}
      <CommandPalette
        key={`cmd-${searchOpen ? searchMode : 'closed'}`}
        open={searchOpen}
        initialMode={searchMode}
        onClose={() => setSearchOpen(false)}
        dataset={dataset}
        activeGame={activeGame}
        darkMode={darkMode}
        assistantName={assistantName}
        onOpenDailies={() => setDailiesOpen(true)}
        onOpenProjectRules={() => setRulesModalOpen(true)}
        onOpenVersionHistory={() => setVersionHistoryOpen(true)}
        activeRulesCount={activeRulesCount}
        readingSizeLabel={readingSizeLabel}
        onCycleReadingSize={handleCycleReadingSize}
        uiTicksEnabled={uiTicksEnabled}
        onToggleUiTicks={handleToggleUiTicks}
        macros={activeMacros}
        onRunMacro={handleRunMacro}
        onQuickPeekItem={(item) => setQuickPeekItem(item)}
        onQueueItemTweak={(item) => {
          handleAddToReviewQueue({
            targetId: item.id,
            targetName: item.label,
            tab: item.tab,
            note: `Review and refine "${item.label}".`,
            attachments: [],
            action: 'request-change',
          });
        }}
        onOpenPieMenu={() =>
          setPieMenuState({ open: true, x: window.innerWidth / 2, y: window.innerHeight / 2 })
        }
        onResetLayout={handleResetLayout}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        onToggleQueue={() => setQueueDrawerOpen((v) => !v)}
        onToggleBibleDrawer={() => {
          if (activeTab === 'bible') return;
          setQueueDrawerOpen(false);
          setBibleDrawerOpen((v) => !v);
        }}
        onToggleMute={() => setMasterMuted((v) => !v)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenWelcome={() => {
          prevTabBeforeWelcomeRef.current = activeTab;
          setHelpOpen(true);
        }}
        onNavigate={({ game, tab, selectId }) => {
          if (game) setActiveGame(game);
          setActiveTab(tab);
          setHighlightId(selectId ?? null);
        }}
      />

      {/* Linear-style Space QuickLook Peek Modal */}
      <QuickPeekModal
        item={quickPeekItem}
        onClose={() => setQuickPeekItem(null)}
        darkMode={darkMode}
        onOpenFull={(item) => {
          setActiveTab(item.tab);
          setHighlightId(item.id);
        }}
        onQueueTweak={(item) => {
          handleAddToReviewQueue({
            targetId: item.id,
            targetName: item.title,
            tab: item.tab,
            note: `Polish "${item.title}" after Quick Peek review.`,
            attachments: item.image ? [{ name: item.title, previewUrl: item.image }] : [],
            action: 'request-change',
          });
        }}
      />

      {/* Blender-style Radial Pie Menu (Alt+Space) */}
      <RadialPieMenu
        open={pieMenuState.open}
        x={pieMenuState.x}
        y={pieMenuState.y}
        title={activeTab.toUpperCase()}
        darkMode={darkMode}
        onClose={() => setPieMenuState((p) => ({ ...p, open: false }))}
        actions={
          [
            {
              id: 'pie-search',
              label: 'Quick Jump',
              onSelect: () => {
                setSearchMode('everything');
                setSearchOpen(true);
              },
            },
            {
              id: 'pie-actions',
              label: 'Actions',
              onSelect: () => {
                setSearchMode('actions');
                setSearchOpen(true);
              },
            },
            {
              id: 'pie-rules',
              label: `Rules (${activeRulesCount})`,
              onSelect: () => setRulesModalOpen(true),
            },
            {
              id: 'pie-dailies',
              label: 'Dailies Reel',
              onSelect: () => setDailiesOpen(true),
            },
            {
              id: 'pie-queue',
              label: 'Review Queue',
              onSelect: () => setQueueDrawerOpen((v) => !v),
            },
            {
              id: 'pie-theme',
              label: darkMode ? 'Light Mode' : 'Charcoal Dark',
              onSelect: () => setDarkMode((v) => !v),
            },
          ] satisfies PieMenuAction[]
        }
      />

      {/* Confirmed Project Rules Manager */}
      <ProjectRulesModal
        open={rulesModalOpen}
        onClose={() => setRulesModalOpen(false)}
        gameName={activeProject.name}
        rules={activeGameRules}
        onChangeRules={handleChangeProjectRules}
        darkMode={darkMode}
      />

      {/* Confirmed Project Rule Conflict Guard */}
      <RuleConflictDialog
        conflict={pendingRuleConflict?.conflict ?? null}
        darkMode={darkMode}
        onFollowRule={(correctedText) => {
          if (!pendingRuleConflict) return;
          const { entry } = pendingRuleConflict;
          setPendingRuleConflict(null);
          commitToReviewQueue({ ...entry, note: correctedText });
        }}
        onAllowOnce={() => {
          if (!pendingRuleConflict) return;
          const { conflict, entry } = pendingRuleConflict;
          setPendingRuleConflict(null);
          commitToReviewQueue({
            ...entry,
            note: `${entry.note} [One-time exception to "${conflict.rule.title} = ${conflict.rule.value}"]`,
          });
        }}
        onCancel={() => setPendingRuleConflict(null)}
      />

      {/* Cross-Tab Dailies Review Reel */}
      <DailiesReviewModal
        open={dailiesOpen}
        onClose={() => setDailiesOpen(false)}
        dataset={dataset}
        activeGame={activeGame}
        darkMode={darkMode}
        assistantName={assistantName}
        onApproveItem={(item: DailiesItem) => {
          handleAddToReviewQueue({
            targetId: item.targetId,
            targetName: item.title,
            tab: item.tab,
            note: `Approved ${item.title} in Dailies review.`,
            attachments: item.image ? [{ name: item.title, previewUrl: item.image }] : [],
            action: 'approve',
          });
        }}
        onRequestChangeItem={(item: DailiesItem, note: string) => {
          handleAddToReviewQueue({
            targetId: item.targetId,
            targetName: item.title,
            tab: item.tab,
            note,
            attachments: item.image ? [{ name: item.title, previewUrl: item.image }] : [],
            action: 'request-change',
          });
        }}
        onOpenInTab={(tab, targetId) => {
          setDailiesOpen(false);
          setHelpOpen(false);
          if (tab === 'bible') setBibleDrawerOpen(false);
          prevTabBeforeWelcomeRef.current = tab;
          setActiveTab(tab);
          setHighlightId(targetId);
        }}
      />

      {/* Keyboard Shortcuts Sheet (?) */}
      <ShortcutSheetModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        activeTab={activeTab}
        darkMode={darkMode}
      />

      {/* Design Version History & Selective Cherry-Pick Restore */}
      <DesignVersionHistoryModal
        open={versionHistoryOpen}
        onClose={() => setVersionHistoryOpen(false)}
        activeGame={activeGame}
        gameTitle={activeProject?.name ?? activeGame}
        currentRules={rulesByGame[activeGame] ?? []}
        currentQueue={queuesByGame[activeGame] ?? []}
        darkMode={darkMode}
        onApplySelectiveRestore={({ restoreRules, restoreQueue, fromName }) => {
          if (restoreRules) {
            saveProjectRules(activeGame, restoreRules);
            setRulesByGame((prev) => ({ ...prev, [activeGame]: restoreRules }));
          }
          if (restoreQueue) {
            setQueuesByGame((prev) => ({ ...prev, [activeGame]: restoreQueue }));
          }
          triggerInfoToast(`Restored selected items from "${fromName}"`);
        }}
      />

      {/* Start Here · Studio & Proven Method Modal */}
      <HelpModal
        open={helpOpen}
        onClose={() => {
          setHelpOpen(false);
          setActiveTab(prevTabBeforeWelcomeRef.current);
        }}
        onSelectTab={(tab) => {
          prevTabBeforeWelcomeRef.current = tab;
          setActiveTab(tab);
          setHighlightId(null);
        }}
        darkMode={darkMode}
      />

      {/* Clickable Ask AI Anything Micro-Popover */}
      <AskAiPopover
        open={askAiOpen}
        onClose={() => setAskAiOpen(false)}
        activeProject={activeProject}
        assistantName={assistantName}
        darkMode={darkMode}
        onQueueQuestion={(q) =>
          handleAddToReviewQueue({
            targetName: `Ask ${assistantName} Question`,
            tab: activeTab,
            note: q,
            attachments: [],
            action: 'note',
          })
        }
      />

      {/* PureRef-style Floating Reference Pin */}
      <FloatingRefPin darkMode={darkMode} />

      {/* Persistent Global Mini-Audio Bar when listening outside Sounds Lab */}
      <GlobalMiniAudioBar
        activeTab={activeTab}
        darkMode={darkMode}
        onJumpToSound={(soundId) => {
          setActiveTab('sounds');
          setHighlightId(soundId);
        }}
      />

      {/* Global Click-to-Preview Lightbox for Images & Attached Files */}
      <MediaLightbox />

      {/* Per-Module First-Visit Product Tour (reopen pill lives cleanly in TopBar) */}
      <ModuleTour
        tab={activeTab}
        darkMode={darkMode}
        manualOpenNonce={tourOpenNonce}
        hideFloatingReopen
        autoShowOnFirstVisit={
          !helpOpen &&
          typeof window !== 'undefined' &&
          !new URLSearchParams(window.location.search).get('notour')
        }
      />

      {/* Top-Center Playtest Info Toast (Never covers bottom toolbars!) */}
      {infoToast && !undoToast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-14 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-3.5 py-2 rounded-xl border shadow-xl text-[12px] ${
            darkMode
              ? 'bg-emerald-950 border-emerald-700 text-emerald-100'
              : 'bg-[#111827] border-slate-800 text-white'
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          <span className="font-medium">{infoToast}</span>
        </div>
      )}

      {/* 5-Second Undo (Ctrl+Z) Toast — Anchored Top-Center (Zero Toolbar Overlap!) */}
      {undoToast && (
        <div
          key={undoToast.id}
          role="status"
          aria-live="polite"
          className={`fixed top-14 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-3.5 py-2 rounded-xl border shadow-xl text-[12px] ${
            darkMode
              ? 'bg-white border-slate-200 text-[#111827]'
              : 'bg-[#111827] border-slate-800 text-white'
          }`}
        >
          <span className="font-medium max-w-[300px] truncate">{undoToast.message}</span>
          <button
            type="button"
            onClick={handleRunUndo}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-semibold transition-colors cursor-pointer shrink-0 ${
              darkMode
                ? 'bg-[#111827] text-white hover:bg-[#1f2937]'
                : 'bg-white text-[#111827] hover:bg-slate-100'
            }`}
          >
            <RotateCcw className="w-3 h-3" />
            <span>Undo (Ctrl+Z)</span>
          </button>
          <button
            type="button"
            onClick={handleDismissUndo}
            aria-label="Dismiss notification"
            className={`p-0.5 rounded transition-colors cursor-pointer shrink-0 ${
              darkMode
                ? 'text-slate-500 hover:text-slate-900'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
