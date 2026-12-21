import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type {
  GalleryAssetItem,
  GameId,
  InlinePromptSegment,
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
import { ReviewQueueDrawer, type DrawerQueueItem } from './components/ReviewQueueDrawer';
import { HelpModal, AskCodexPopover } from './components/HelpAndAskModals';
import { MediaLightbox } from './components/MediaLightbox';
import { ResizeHandle } from './components/ResizeHandle';
import { ModuleTour } from './components/ModuleTour';
import { IdeasCanvasTab } from './tabs/IdeasCanvasTab';
import { GameBibleTab } from './tabs/GameBibleTab';
import { GalleryTab } from './tabs/GalleryTab';
import { Model3DInspectorTab } from './tabs/Model3DInspectorTab';
import { UiHudPreviewTab } from './tabs/UiHudPreviewTab';
import { SystemsStoryTab } from './tabs/SystemsStoryTab';
import { AnimationMocapTab } from './tabs/AnimationMocapTab';
import { KanbanOfficeTab } from './tabs/KanbanOfficeTab';
import { SoundsLabTab } from './tabs/SoundsLabTab';
import {
  getPendingGlbCount,
  subscribeGlbQueue,
} from './components/glbThumbnailEngine';
import type { AttachedMedia } from './components/FloatingPromptBox';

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
  const [helpOpen, setHelpOpen] = useState<boolean>(initial.openGuide);
  const [askCodexOpen, setAskCodexOpen] = useState<boolean>(false);
  const [queueDrawerOpen, setQueueDrawerOpen] = useState<boolean>(false);
  const [bibleDrawerOpen, setBibleDrawerOpen] = useState<boolean>(false);
  const [bibleDrawerWidth, setBibleDrawerWidth] = useState<number>(500);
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

  // Sync URL query params cleanly on switch
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('game', activeGame);
    if (helpOpen && url.searchParams.get('tab') === 'welcome') {
      // Preserve ?tab=welcome while the Welcome Guide is open
    } else {
      url.searchParams.set('tab', activeTab);
    }
    if (!helpOpen) {
      url.searchParams.delete('guide');
    }
    window.history.replaceState({}, '', url.toString());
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

  // Global Ctrl+K & Ctrl+Z shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        e.key.toLowerCase() === 'z' &&
        undoToast
      ) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        const isEditable =
          tag === 'input' ||
          tag === 'textarea' ||
          Boolean(target?.isContentEditable);
        if (!isEditable) {
          e.preventDefault();
          handleRunUndo();
        }
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        if (helpOpen) {
          setHelpOpen(false);
          setActiveTab(prevTabBeforeWelcomeRef.current);
        }
        setAskCodexOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undoToast, handleRunUndo, helpOpen]);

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

  const handleAddToReviewQueue = useCallback(
    (entry: {
      targetId?: string;
      targetName: string;
      tab: StudioTab;
      note: string;
      attachments?: AttachedMedia[];
      action?: 'note' | 'revert';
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

  const handleAddBatchToReviewQueue = useCallback(
    (
      entries: {
        targetId?: string;
        targetName: string;
        tab: StudioTab;
        note: string;
        attachments?: AttachedMedia[];
        action?: 'note' | 'revert';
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
        `${idx + 1}. [${item.tab.toUpperCase()}${item.action === 'revert' ? ' · REVERT' : ''}] ${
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
    triggerUndoToast(
      `Sent ${snapshot.length} item${snapshot.length === 1 ? '' : 's'} to Codex · ${activeProject.name}`,
      () => {
        setQueuesByGame((prev) => ({ ...prev, [gameSnapshot]: snapshot }));
        setSentHistory((prev) => prev.filter((rec) => rec.id !== sentRecordId));
      }
    );
  }, [activeGame, activeProject.name, currentQueue, currentRevision, triggerUndoToast]);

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
        onOpenSearch={() => setSearchOpen(true)}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        masterMuted={masterMuted}
        onToggleMasterMute={() => setMasterMuted((v) => !v)}
        smoothPlay={smoothPlay}
        onToggleSmoothPlay={() => setSmoothPlay((v) => !v)}
        askCodexOpen={askCodexOpen}
        onToggleAskCodex={() => setAskCodexOpen((v) => !v)}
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
      />

      {/* Main Active Studio Workspace + Docked Push-Aside Review Queue */}
      <main className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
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
            onInspect3DModel={(asset, options) => {
              setInspected3DAssetId(asset.id);
              setInspectStartInMarkup(options?.startInMarkup ?? true);
              setActiveTab('3d-inspect');
            }}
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
          />
        )}

        {activeTab === 'ui-hud' && (
          <UiHudPreviewTab
            activeGame={activeGame}
            activeProject={activeProject}
            darkMode={darkMode}
            onAddToReviewQueue={handleAddToReviewQueue}
          />
        )}

        {activeTab === 'systems' && (
          <SystemsStoryTab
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
          />
        )}

        {activeTab === 'anim-mocap' && (
          <AnimationMocapTab
            activeGame={activeGame}
            activeProject={activeProject}
            darkMode={darkMode}
            onAddToReviewQueue={handleAddToReviewQueue}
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
          />
        )}
        </div>

        {/* Docked Slide-Over Game Bible Drawer (Right-to-Left beside any workspace!) */}
        {bibleDrawerOpen && activeTab !== 'bible' && (
          <div className="flex h-full shrink-0">
            <ResizeHandle
              side="left"
              width={bibleDrawerWidth}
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
              />
            </div>
          </div>
        )}

        {/* Docked Push-Aside Review Queue Panel (No Backdrop Blur!) */}
        <ReviewQueueDrawer
          open={queueDrawerOpen}
          onClose={() => setQueueDrawerOpen(false)}
          activeProject={activeProject}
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
          otherActiveGameName={otherActiveGameName}
          darkMode={darkMode}
        />
      </main>

      {/* Global Ctrl+K Quick-Jump Palette */}
      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        dataset={dataset}
        activeGame={activeGame}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        onToggleQueue={() => setQueueDrawerOpen((v) => !v)}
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

      {/* Clickable Ask Codex Anything Micro-Popover */}
      <AskCodexPopover
        open={askCodexOpen}
        onClose={() => setAskCodexOpen(false)}
        activeProject={activeProject}
        darkMode={darkMode}
        onQueueQuestion={(q) =>
          handleAddToReviewQueue({
            targetName: 'Ask Codex Question',
            tab: activeTab,
            note: q,
            attachments: [],
            action: 'note',
          })
        }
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
