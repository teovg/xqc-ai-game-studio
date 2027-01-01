import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Search,
  Check,
  Box,
  Layers,
  Loader2,
  RotateCw,
  RotateCcw,
  X,
  MapPin,
  Sliders,
  Plus,
  Columns2,
  Lightbulb,
  ZoomIn,
  Pencil,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  Sparkles,
  Eye,
  Pin,
  ArrowUpDown,
  Ruler,
  Contrast,
  LayoutGrid,
  Grid3X3,
  Square,
  MessageSquarePlus,
  Star,
  Link2,
} from 'lucide-react';
import { ResizeHandle } from '../components/ResizeHandle';
import {
  VisualCritiqueBar,
  getCritiqueFilter,
  type VisualCritiqueMode,
} from '../components/VisualCritiqueBar';
import { PixelReliefModal } from '../components/PixelReliefModal';
import { pinFloatingReference } from '../components/FloatingRefPin';
import type {
  GalleryAssetItem,
  GameId,
  GameProjectMeta,
  InlinePromptSegment,
  ReviewQueueAction,
} from '../types/studio';
import type { NormalizedStudioDataset } from '../utils/studioAdapters';
import {
  getGlbSnapshot,
  getCachedGlbSnapshot,
  type GlbRenderResult,
} from '../components/glbThumbnailEngine';
import { InteractiveGlbStage } from '../components/InteractiveGlbStage';
import { FloatingPromptBox, type AttachedMedia } from '../components/FloatingPromptBox';
import { openMediaLightbox } from '../components/MediaLightbox';
import { getOriginBadgeMeta, resolveAssetOrigin } from '../utils/originBadges';
import { useReviewTriage } from '../hooks/useReviewTriage';
import {
  StudioContextMenu,
  useContextMenu,
  type ContextMenuItem,
} from '../components/StudioContextMenu';

type StatusChipFilter = 'all' | 'needs_review' | 'updating' | 'up_to_date' | 'existing';
type SortMode = 'default' | 'name_asc' | 'needs_look' | 'newest_version';
type GridDensity = 'compact' | 'standard' | 'large';

function parseVersionNumber(version: string): number {
  const match = version.match(/(\d+(?:\.\d+)?)/);
  return match ? parseFloat(match[1]) : 0;
}

function isSharedModularAsset(asset: GalleryAssetItem): boolean {
  const name = asset.name.trim();
  if (/^sm[._\s-]/i.test(name)) return true;
  const hay = `${asset.name} ${asset.subcategory || ''} ${asset.category || ''} ${asset.purpose || ''}`.toLowerCase();
  return hay.includes('sm.') || hay.includes('shared modular') || hay.includes('modular');
}

interface GalleryTabProps {
  dataset: NormalizedStudioDataset;
  activeGame: GameId;
  activeProject: GameProjectMeta;
  highlightAssetId?: string | null;
  preferredAssetId?: string | null;
  draftsByAssetId: Record<string, InlinePromptSegment[]>;
  onUpdateAssetDraft: (assetId: string, segments: InlinePromptSegment[]) => void;
  darkMode: boolean;
  onAddToReviewQueue: (entry: {
    targetId?: string;
    targetName: string;
    tab: 'gallery';
    note: string;
    attachments: AttachedMedia[];
    action: ReviewQueueAction;
  }) => void;
  onInspect3DModel?: (asset: GalleryAssetItem, options?: { startInMarkup?: boolean }) => void;
  onTriggerUndoToast?: (message: string, undo: () => void) => void;
  onLockPaletteRule?: (hexSummary: string, sourceLabel: string) => void;
}

const GlbCardThumbnail: React.FC<{
  glbPath: string;
  alt: string;
  onOpenOrbit: () => void;
  hideOrbitBtn?: boolean;
  onPreviewZoom?: (dataUrl: string) => void;
  darkMode?: boolean;
  enableHoverScrub?: boolean;
  silhouetteFilter?: string;
}> = ({
  glbPath,
  alt,
  onOpenOrbit,
  hideOrbitBtn = false,
  onPreviewZoom,
  darkMode = false,
  enableHoverScrub = false,
  silhouetteFilter,
}) => {
  const [render, setRender] = useState<GlbRenderResult | undefined>(() =>
    getCachedGlbSnapshot(glbPath)
  );
  const [failed, setFailed] = useState(false);
  const [scrubPct, setScrubPct] = useState<number | null>(null);
  const [liveScrub, setLiveScrub] = useState(false);

  useEffect(() => {
    let alive = true;
    const cached = getCachedGlbSnapshot(glbPath);
    if (cached) {
      setRender(cached);
      return;
    }
    getGlbSnapshot(glbPath)
      .then((res) => {
        if (alive) setRender(res);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [glbPath]);

  const scrubDeg = scrubPct !== null ? Math.round(scrubPct * 360) : 0;
  const scrubRotY = scrubPct !== null ? (scrubPct - 0.5) * Math.PI * 2 : 0;
  const tiltDeg = scrubPct !== null ? (scrubPct - 0.5) * 26 : 0;

  return (
    <div
      onMouseMove={
        enableHoverScrub
          ? (e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width <= 0) return;
              const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              setScrubPct(pct);
            }
          : undefined
      }
      onMouseLeave={
        enableHoverScrub
          ? () => {
              setScrubPct(null);
              setLiveScrub(false);
            }
          : undefined
      }
      className={`relative w-full h-full studio-3d-backdrop flex items-center justify-center overflow-hidden ${
        darkMode ? 'bg-slate-800/90' : ''
      }`}
    >
      {enableHoverScrub && liveScrub ? (
        <div className="w-full h-full" style={silhouetteFilter ? { filter: silhouetteFilter } : undefined}>
          <InteractiveGlbStage
            glbPath={glbPath}
            hideHud={true}
            darkMode={darkMode}
            cameraPreset="front"
            rotYOffset={scrubRotY}
          />
        </div>
      ) : render ? (
        <img
          src={render.dataUrl}
          alt={alt}
          style={{
            transform:
              enableHoverScrub && scrubPct !== null
                ? `perspective(680px) rotateY(${tiltDeg.toFixed(1)}deg) scale(1.03)`
                : undefined,
            filter: silhouetteFilter,
          }}
          className="w-full h-full object-contain p-1 select-none transition-transform duration-75"
        />
      ) : failed ? (
        <div className="text-[11px] text-rose-500 font-medium">3D preview unavailable</div>
      ) : (
        <div
          className={`flex items-center gap-1.5 text-[11px] ${
            darkMode ? 'text-slate-400' : 'text-[#6b7280]'
          }`}
        >
          <Loader2
            className={`w-3.5 h-3.5 animate-spin ${darkMode ? 'text-slate-300' : 'text-[#4b5563]'}`}
          />
          <span>Loading 3D…</span>
        </div>
      )}

      {/* Hover-Scrub 360° Indicator & Lightweight Live 3D Toggle */}
      {enableHoverScrub && scrubPct !== null && (
        <>
          <div className="pointer-events-none absolute inset-x-2 top-8 flex items-center justify-center">
            <span
              className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold tabular-nums shadow-xs ${
                darkMode
                  ? 'bg-slate-950/85 text-slate-100 border border-slate-700'
                  : 'bg-[#111827]/80 text-white'
              }`}
            >
              360° · {scrubDeg}°
            </span>
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-black/15">
            <div
              className="h-full bg-indigo-500 transition-transform duration-75 origin-left"
              style={{ width: `${Math.max(4, Math.round(scrubPct * 100))}%` }}
            />
          </div>
        </>
      )}

      {/* Subtle Zoom Preview Button */}
      {render && onPreviewZoom && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPreviewZoom(render.dataUrl);
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          title={`Zoom preview of ${alt}`}
          aria-label={`Zoom preview of ${alt}`}
          className={`absolute bottom-1.5 left-1.5 p-1 rounded-md border opacity-0 group-hover:opacity-100 focus:opacity-100 shadow-2xs transition-opacity cursor-pointer ${
            darkMode
              ? 'bg-slate-900/90 border-slate-700 text-slate-200 hover:bg-white hover:text-slate-900'
              : 'bg-white/90 border-[#e5e7eb] text-[#374151] hover:bg-[#111827] hover:text-white'
          }`}
        >
          <ZoomIn className="w-3 h-3" />
        </button>
      )}

      {/* Lightweight Live 360° Preview Toggle + 3D Orbit Button */}
      {!hideOrbitBtn && (
        <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1">
          {enableHoverScrub && render && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLiveScrub((v) => !v);
              }}
              onDoubleClick={(e) => e.stopPropagation()}
              title={liveScrub ? 'Switch back to fast thumbnail' : 'Turn on live 360° hover spin'}
              className={`px-1.5 py-0.5 rounded-md border text-[9.5px] font-semibold shadow-2xs transition-opacity cursor-pointer ${
                liveScrub
                  ? 'bg-indigo-600 border-indigo-500 text-white opacity-100'
                  : darkMode
                  ? 'opacity-0 group-hover:opacity-100 bg-slate-900/90 border-slate-700 text-slate-200 hover:bg-slate-800'
                  : 'opacity-0 group-hover:opacity-100 bg-white/90 border-[#e5e7eb] text-[#374151] hover:bg-[#f3f4f6]'
              }`}
            >
              {liveScrub ? 'Live 360°' : '360°'}
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenOrbit();
            }}
            onDoubleClick={(e) => e.stopPropagation()}
            title="Spin & mark up in 3D"
            className={`flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium shadow-2xs transition-colors cursor-pointer ${
              darkMode
                ? 'bg-slate-900/90 opacity-90 group-hover:opacity-100 hover:bg-white hover:text-slate-900 border-slate-700 text-slate-100'
                : 'bg-white/90 opacity-85 group-hover:opacity-100 hover:bg-[#111827] hover:text-white border-[#e5e7eb] text-[#111827]'
            }`}
          >
            <RotateCw className="w-2.5 h-2.5" />
            <span>3D Orbit</span>
          </button>
        </div>
      )}
    </div>
  );
};

export const GalleryTab: React.FC<GalleryTabProps> = ({
  dataset,
  activeGame,
  activeProject,
  highlightAssetId,
  preferredAssetId,
  draftsByAssetId,
  onUpdateAssetDraft,
  darkMode,
  onAddToReviewQueue,
  onInspect3DModel,
  onTriggerUndoToast,
  onLockPaletteRule,
}) => {
  const gameAssets = useMemo(
    () => dataset.galleryAssets.filter((a) => a.gameId === activeGame),
    [dataset.galleryAssets, activeGame]
  );

  const gameZones = useMemo(
    () => dataset.gameZones.filter((z) => z.gameId === activeGame),
    [dataset.gameZones, activeGame]
  );

  const currentSceneZone = useMemo(
    () => gameZones.find((z) => z.isCurrentScene) ?? gameZones[0],
    [gameZones]
  );

  const gameCategories = useMemo(
    () =>
      dataset.manifestCategories.filter(
        (c) => c.gameId === activeGame && c.tab === 'gallery'
      ),
    [dataset.manifestCategories, activeGame]
  );

  const [activeZoneId, setActiveZoneId] = useState<string>('all');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [activeSubcategory, setActiveSubcategory] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<StatusChipFilter>('all');
  const [sharedModularOnly, setSharedModularOnly] = useState<boolean>(false);
  const [shortlistOnly, setShortlistOnly] = useState<boolean>(false);
  const [shortlistedIds, setShortlistedIds] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem(`studio-gallery-shortlist-${activeGame}`);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [gridDensity, setGridDensity] = useState<GridDensity>('standard');
  const [critiqueMode, setCritiqueMode] = useState<VisualCritiqueMode>('normal');
  const [cardSize, setCardSize] = useState<number>(210);
  const [whereUsedAsset, setWhereUsedAsset] = useState<GalleryAssetItem | null>(null);
  const [whatsNewExpanded, setWhatsNewExpanded] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [sidebarWidth, setSidebarWidth] = useState<number>(228);
  const [directionWidth, setDirectionWidth] = useState<number>(380);
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    dataset.manifestCategories
      .filter((c) => c.tab === 'gallery')
      .forEach((c) => {
        const hasSubs =
          c.subcategories.length > 0 &&
          !(c.subcategories.length === 1 && c.subcategories[0] === c.label);
        if (hasSubs) {
          initial[c.id] = true;
        }
      });
    return initial;
  });

  // Local status overrides (for A approve + undo toast)
  const [statusOverrides, setStatusOverrides] = useState<
    Record<string, GalleryAssetItem['status']>
  >({});

  // Universal Multi-Selection + Inline Media Segments (persisted in App.tsx)
  const defaultPromptExample = dataset.floatingPromptExample[activeGame];
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (preferredAssetId && gameAssets.some((a) => a.id === preferredAssetId)) {
      return [preferredAssetId];
    }
    return defaultPromptExample?.targetItemIds ?? (gameAssets[0] ? [gameAssets[0].id] : []);
  });
  const [noteText, setNoteText] = useState<string>(defaultPromptExample?.noteText ?? '');
  const [attachments, setAttachments] = useState<AttachedMedia[]>(
    defaultPromptExample?.attachedRefImage
      ? [
          {
            name: defaultPromptExample.attachedRefName || 'reference.webp',
            previewUrl: defaultPromptExample.attachedRefImage,
          },
        ]
      : []
  );
  const prevGameRef = useRef<GameId>(activeGame);
  const directionPanelRef = useRef<HTMLDivElement | null>(null);
  const gridScrollRef = useRef<HTMLDivElement | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);

  const [justQueuedMsg, setJustQueuedMsg] = useState<string | null>(null);
  const [orbitModalAsset, setOrbitModalAsset] = useState<GalleryAssetItem | null>(null);
  const [quickLookAssetId, setQuickLookAssetId] = useState<string | null>(null);
  const [quickLookShow2D, setQuickLookShow2D] = useState<boolean>(false);
  const [compareModalOpen, setCompareModalOpen] = useState<boolean>(false);
  const [pixelReliefOpen, setPixelReliefOpen] = useState<boolean>(false);
  const [compareLive3DSync, setCompareLive3DSync] = useState<boolean>(false);
  const [compareSyncYawDeg, setCompareSyncYawDeg] = useState<number>(0);
  const [compareSyncPreset, setCompareSyncPreset] = useState<'game' | 'side' | 'front' | 'orbit'>(
    'front'
  );
  const [compareZoom, setCompareZoom] = useState<number>(1);
  const [comparePan, setComparePan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [compareShowRuler, setCompareShowRuler] = useState<boolean>(false);
  const [compareSilhouette, setCompareSilhouette] = useState<boolean>(false);
  const [compareSilhouetteLightBg, setCompareSilhouetteLightBg] = useState<boolean>(true);
  const [showQuickTips, setShowQuickTips] = useState<boolean>(true);

  // Marquee drag selection state
  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    active: boolean;
  } | null>(null);

  // Context menu for asset cards
  const { state: ctxMenu, openMenu: openCtxMenu, closeMenu: closeCtxMenu } =
    useContextMenu<GalleryAssetItem>();

  // Redesign Look: compact Pick & Tune Look card (collapsed by default!)
  const [redesignLookOpen, setRedesignLookOpen] = useState<boolean>(false);
  const [lookFirelightOn, setLookFirelightOn] = useState<boolean>(true);
  const [lookFilmPassOn, setLookFilmPassOn] = useState<boolean>(true);
  const [lookFixesOn, setLookFixesOn] = useState<boolean>(true);
  const [lookWarmth, setLookWarmth] = useState<number>(68);
  const [lookContrast, setLookContrast] = useState<number>(58);
  const [lookQueuedFeedback, setLookQueuedFeedback] = useState<boolean>(false);

  // Reset filters & pre-populate showcase selection ONLY when switching games
  useEffect(() => {
    if (prevGameRef.current === activeGame) return;
    prevGameRef.current = activeGame;
    setActiveZoneId('all');
    setActiveCategory('all');
    setActiveSubcategory('All');
    setStatusFilter('all');
    setSharedModularOnly(false);
    setShortlistOnly(false);
    setWhereUsedAsset(null);
    try {
      const raw = sessionStorage.getItem(`studio-gallery-shortlist-${activeGame}`);
      setShortlistedIds(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      setShortlistedIds([]);
    }
    setSortMode('default');
    setSearchQuery('');
    setCompareModalOpen(false);
    setQuickLookAssetId(null);
    setCompareLive3DSync(false);
    setCompareShowRuler(false);
    setCompareSilhouette(false);
    setCompareZoom(1);
    setComparePan({ x: 0, y: 0 });
    setRedesignLookOpen(false);
    setLookQueuedFeedback(false);
    const ex = dataset.floatingPromptExample[activeGame];
    if (preferredAssetId && gameAssets.some((a) => a.id === preferredAssetId)) {
      setSelectedIds([preferredAssetId]);
    } else {
      setSelectedIds(ex?.targetItemIds ?? (gameAssets[0] ? [gameAssets[0].id] : []));
    }
    setNoteText(ex?.noteText ?? '');
    setAttachments(
      ex?.attachedRefImage
        ? [{ name: ex.attachedRefName || 'reference.webp', previewUrl: ex.attachedRefImage }]
        : []
    );
  }, [activeGame, dataset.floatingPromptExample, gameAssets, preferredAssetId]);

  // Support Ctrl+K jump directly to an asset (without overwriting its persisted draft)
  useEffect(() => {
    if (!highlightAssetId) return;
    const found = gameAssets.find((a) => a.id === highlightAssetId);
    if (found) {
      setActiveZoneId('all');
      setActiveCategory('all');
      setActiveSubcategory('All');
      setStatusFilter('all');
      setSharedModularOnly(false);
      setShortlistOnly(false);
      setSelectedIds([found.id]);
      setNoteText(found.lastPrompt);
    }
  }, [highlightAssetId, gameAssets]);

  const getEffectiveStatus = useCallback(
    (asset: GalleryAssetItem): GalleryAssetItem['status'] =>
      statusOverrides[asset.id] ?? asset.status,
    [statusOverrides]
  );

  const isAssetApprovedOverride = useCallback(
    (asset: GalleryAssetItem): boolean => statusOverrides[asset.id] === 'approved',
    [statusOverrides]
  );

  const isAssetNeedsReview = useCallback(
    (asset: GalleryAssetItem): boolean => {
      if (isAssetApprovedOverride(asset)) return false;
      return getEffectiveStatus(asset) === 'needs_look' || asset.freshness === 'outdated';
    },
    [getEffectiveStatus, isAssetApprovedOverride]
  );

  const isAssetUpdating = useCallback(
    (asset: GalleryAssetItem): boolean => {
      if (isAssetApprovedOverride(asset)) return false;
      return getEffectiveStatus(asset) === 'iterating' || asset.freshness === 'updating';
    },
    [getEffectiveStatus, isAssetApprovedOverride]
  );

  const isAssetUpToDate = useCallback(
    (asset: GalleryAssetItem): boolean =>
      isAssetApprovedOverride(asset) || asset.freshness === 'up_to_date',
    [isAssetApprovedOverride]
  );

  const buildSegmentsForAsset = (asset: GalleryAssetItem): InlinePromptSegment[] => {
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
  };

  // Base assets filtered by Zone
  const zoneFilteredAssets = useMemo(() => {
    if (activeZoneId === 'all') return gameAssets;
    return gameAssets.filter((a) => a.zoneIds?.includes(activeZoneId));
  }, [gameAssets, activeZoneId]);

  const currentSceneCount = useMemo(() => {
    if (!currentSceneZone) return 0;
    return gameAssets.filter((a) => a.zoneIds?.includes(currentSceneZone.id)).length;
  }, [gameAssets, currentSceneZone]);

  // Base scope for status & SM. counts (respects active scene, category, and subcategory)
  const scopedBaseAssets = useMemo(
    () =>
      zoneFilteredAssets.filter((a) => {
        if (activeCategory !== 'all' && a.category !== activeCategory) return false;
        if (activeSubcategory !== 'All' && a.subcategory !== activeSubcategory) return false;
        return true;
      }),
    [zoneFilteredAssets, activeCategory, activeSubcategory]
  );

  const sharedModularCount = useMemo(
    () => scopedBaseAssets.filter(isSharedModularAsset).length,
    [scopedBaseAssets]
  );

  // Counts for Status Chips
  const statusCounts = useMemo(() => {
    const base = sharedModularOnly
      ? scopedBaseAssets.filter(isSharedModularAsset)
      : scopedBaseAssets;
    return {
      all: base.length,
      needs_review: base.filter(isAssetNeedsReview).length,
      updating: base.filter(isAssetUpdating).length,
      up_to_date: base.filter(isAssetUpToDate).length,
      existing: base.filter((a) => a.source === 'existing').length,
    };
  }, [scopedBaseAssets, sharedModularOnly, isAssetNeedsReview, isAssetUpdating, isAssetUpToDate]);

  const toggleShortlist = useCallback(
    (assetId: string) => {
      setShortlistedIds((prev) => {
        const next = prev.includes(assetId)
          ? prev.filter((id) => id !== assetId)
          : [...prev, assetId];
        try {
          sessionStorage.setItem(`studio-gallery-shortlist-${activeGame}`, JSON.stringify(next));
        } catch {
          // Ignore storage errors in restricted contexts.
        }
        return next;
      });
    },
    [activeGame]
  );

  const getAssetReferences = useCallback(
    (asset: GalleryAssetItem) => {
      const needleName = asset.name.toLowerCase();
      const needleShort = asset.name.split(/\s+/)[0]?.toLowerCase() ?? '';
      const matchesText = (txt?: string) => {
        if (!txt) return false;
        const lower = txt.toLowerCase();
        return (
          lower.includes(needleName) ||
          lower.includes(asset.id.toLowerCase()) ||
          (needleShort.length >= 4 && lower.includes(needleShort))
        );
      };

      const scenes = gameZones.filter(
        (z) => asset.zoneIds?.includes(z.id) || matchesText(z.label)
      );
      const bibleDocs = dataset.storybook.filter((s) =>
        matchesText(`${s.title} ${s.summary || ''} ${s.category || ''}`)
      );
      const tasks = dataset.tasks.filter(
        (t) =>
          t.gameId === activeGame &&
          matchesText(`${t.title} ${t.userPromptQuote || ''} ${t.codexReplySummary || ''}`)
      );
      const sounds = dataset.sounds.filter(
        (s) =>
          s.gameId === activeGame &&
          matchesText(`${s.name} ${s.purpose || ''} ${s.whereUsed || ''}`)
      );
      const linkedAnims = asset.linkedAnimations ?? [];
      const linkedSounds = asset.linkedSounds ?? [];
      const total =
        scenes.length +
        bibleDocs.length +
        tasks.length +
        sounds.length +
        linkedAnims.length +
        linkedSounds.length;

      return { scenes, bibleDocs, tasks, sounds, linkedAnims, linkedSounds, total };
    },
    [activeGame, dataset.sounds, dataset.storybook, dataset.tasks, gameZones]
  );

  // Filtered + Sorted assets
  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = scopedBaseAssets.filter((a) => {
      if (sharedModularOnly && !isSharedModularAsset(a)) return false;
      if (shortlistOnly && !shortlistedIds.includes(a.id)) return false;
      if (statusFilter === 'needs_review' && !isAssetNeedsReview(a)) return false;
      if (statusFilter === 'updating' && !isAssetUpdating(a)) return false;
      if (statusFilter === 'up_to_date' && !isAssetUpToDate(a)) return false;
      if (statusFilter === 'existing' && a.source !== 'existing') return false;
      if (
        q &&
        !`${a.name} ${a.purpose || ''} ${a.subcategory || ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (sortMode === 'name_asc') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortMode === 'needs_look') {
      const rank = (item: GalleryAssetItem) =>
        isAssetNeedsReview(item) ? 0 : isAssetUpdating(item) ? 1 : 2;
      return [...list].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
    }
    if (sortMode === 'newest_version') {
      return [...list].sort(
        (a, b) =>
          parseVersionNumber(b.version) - parseVersionNumber(a.version) ||
          a.name.localeCompare(b.name)
      );
    }
    return list;
  }, [
    scopedBaseAssets,
    sharedModularOnly,
    shortlistOnly,
    shortlistedIds,
    statusFilter,
    searchQuery,
    sortMode,
    isAssetNeedsReview,
    isAssetUpdating,
    isAssetUpToDate,
  ]);

  // Collapsible What's New strip items
  const whatsNewItems = useMemo(() => {
    const recent = gameAssets.filter(
      (a) => parseVersionNumber(a.version) > 1 || isAssetUpdating(a) || isAssetNeedsReview(a)
    );
    const pool = recent.length > 0 ? recent : gameAssets;
    return [...pool]
      .sort(
        (a, b) =>
          parseVersionNumber(b.version) - parseVersionNumber(a.version) ||
          (isAssetNeedsReview(a) ? -1 : 0) - (isAssetNeedsReview(b) ? -1 : 0)
      )
      .slice(0, 6);
  }, [gameAssets, isAssetUpdating, isAssetNeedsReview]);

  const selectedAssets = useMemo(
    () => gameAssets.filter((a) => selectedIds.includes(a.id)),
    [gameAssets, selectedIds]
  );

  const selectedLabels = useMemo(
    () => selectedAssets.map((a) => a.name),
    [selectedAssets]
  );

  const primaryAssetId = selectedIds[0] ?? selectedAssets[0]?.id ?? null;
  const primarySelectedAsset = useMemo(
    () =>
      primaryAssetId
        ? gameAssets.find((a) => a.id === primaryAssetId) ?? selectedAssets[0] ?? null
        : null,
    [gameAssets, primaryAssetId, selectedAssets]
  );

  const quickLookAsset = useMemo(
    () => (quickLookAssetId ? gameAssets.find((a) => a.id === quickLookAssetId) ?? null : null),
    [quickLookAssetId, gameAssets]
  );

  useEffect(() => {
    setQuickLookShow2D(false);
  }, [quickLookAssetId]);

  const inlineSegments = useMemo<InlinePromptSegment[]>(() => {
    if (primaryAssetId && draftsByAssetId[primaryAssetId] !== undefined) {
      return draftsByAssetId[primaryAssetId];
    }
    if (primarySelectedAsset) {
      return buildSegmentsForAsset(primarySelectedAsset);
    }
    return dataset.inlinePromptExamples[activeGame] ?? [];
  }, [
    primaryAssetId,
    draftsByAssetId,
    primarySelectedAsset,
    dataset.inlinePromptExamples,
    activeGame,
  ]);

  const handleChangeInlineSegments = (next: InlinePromptSegment[]) => {
    if (!primaryAssetId) return;
    onUpdateAssetDraft(primaryAssetId, next);
  };

  const handleInspectAsset = (asset: GalleryAssetItem, startInMarkup = false) => {
    if (onInspect3DModel) {
      if (startInMarkup && primaryAssetId && primaryAssetId !== asset.id) {
        onUpdateAssetDraft(asset.id, inlineSegments);
      }
      onInspect3DModel(asset, { startInMarkup });
    } else if (asset.glbPath) {
      setOrbitModalAsset(asset);
    }
  };

  const selectSingleAsset = useCallback((asset: GalleryAssetItem) => {
    setSelectedIds([asset.id]);
    setNoteText(asset.lastPrompt);
    if (asset.image) {
      setAttachments([{ name: `${asset.id}-ref.webp`, previewUrl: asset.image }]);
    } else if (asset.gameId === 'space-hoops') {
      setAttachments([
        {
          name: 'mech-turnaround-ref.webp',
          previewUrl: '/assets/space-hoops/mech-views.webp',
        },
      ]);
    }
  }, []);

  const toggleAssetSelection = (asset: GalleryAssetItem) => {
    setSelectedIds((prev) =>
      prev.includes(asset.id) ? prev.filter((id) => id !== asset.id) : [...prev, asset.id]
    );
  };

  const handleCardClick = (e: React.MouseEvent, asset: GalleryAssetItem) => {
    if (suppressNextClickRef.current) return;
    if (e.shiftKey) {
      toggleAssetSelection(asset);
    } else {
      selectSingleAsset(asset);
    }
  };

  // Triage actions: Approve (A), Request Change (R), Step Prev/Next (←/→), Pin to Canvas
  const approveAsset = useCallback(
    (asset: GalleryAssetItem) => {
      const prevOverride = statusOverrides[asset.id];
      setStatusOverrides((curr) => ({ ...curr, [asset.id]: 'approved' }));
      onTriggerUndoToast?.(`Approved ${asset.name}`, () => {
        setStatusOverrides((curr) => {
          const next = { ...curr };
          if (prevOverride === undefined) {
            delete next[asset.id];
          } else {
            next[asset.id] = prevOverride;
          }
          return next;
        });
      });
    },
    [statusOverrides, onTriggerUndoToast]
  );

  const approveMultipleAssets = useCallback(
    (assets: GalleryAssetItem[]) => {
      if (assets.length === 0) return;
      const prevSnapshot: Record<string, GalleryAssetItem['status'] | undefined> = {};
      assets.forEach((a) => {
        prevSnapshot[a.id] = statusOverrides[a.id];
      });
      setStatusOverrides((curr) => {
        const next = { ...curr };
        assets.forEach((a) => {
          next[a.id] = 'approved';
        });
        return next;
      });
      onTriggerUndoToast?.(`Approved ${assets.length} assets`, () => {
        setStatusOverrides((curr) => {
          const next = { ...curr };
          Object.entries(prevSnapshot).forEach(([id, val]) => {
            if (val === undefined) delete next[id];
            else next[id] = val;
          });
          return next;
        });
      });
    },
    [statusOverrides, onTriggerUndoToast]
  );

  const focusDirectionBox = useCallback(() => {
    requestAnimationFrame(() => {
      const container = directionPanelRef.current;
      if (!container) return;
      const editable = container.querySelector<HTMLElement>(
        '[contenteditable="true"], textarea'
      );
      if (editable) {
        editable.focus();
        editable.scrollIntoView({ block: 'nearest' });
      }
    });
  }, []);

  const focusRequestChange = useCallback(
    (asset: GalleryAssetItem) => {
      setQuickLookAssetId(null);
      if (!selectedIds.includes(asset.id)) {
        selectSingleAsset(asset);
      }
      focusDirectionBox();
    },
    [selectedIds, selectSingleAsset, focusDirectionBox]
  );

  const stepSelection = useCallback(
    (delta: 1 | -1, syncQuickLook = false) => {
      if (filteredAssets.length === 0) return;
      const anchorId = syncQuickLook ? quickLookAssetId ?? primaryAssetId : primaryAssetId;
      const curIdx = anchorId ? filteredAssets.findIndex((a) => a.id === anchorId) : -1;
      const nextIdx =
        curIdx < 0
          ? delta > 0
            ? 0
            : filteredAssets.length - 1
          : (curIdx + delta + filteredAssets.length) % filteredAssets.length;
      const nextAsset = filteredAssets[nextIdx];
      if (!nextAsset) return;
      selectSingleAsset(nextAsset);
      if (syncQuickLook) {
        setQuickLookAssetId(nextAsset.id);
      }
      requestAnimationFrame(() => {
        document
          .querySelector(`[data-asset-card-id="${nextAsset.id}"]`)
          ?.scrollIntoView({ block: 'nearest' });
      });
    },
    [filteredAssets, quickLookAssetId, primaryAssetId, selectSingleAsset]
  );

  const pinAssetToCanvas = useCallback(
    (asset: GalleryAssetItem) => {
      const cachedThumb = asset.glbPath ? getCachedGlbSnapshot(asset.glbPath)?.dataUrl : undefined;
      window.dispatchEvent(
        new CustomEvent('studio:pin-to-canvas', {
          detail: {
            src: asset.image || cachedThumb || '',
            title: asset.name,
            subtitle: asset.purpose,
          },
        })
      );
      onTriggerUndoToast?.(`Pinned ${asset.name} to Canvas`, () => {});
    },
    [onTriggerUndoToast]
  );

  // Stage 1A Review Triage Shortcuts: A (Approve), R (Request Change), ←/→ (Step), Space (Quick-Look)
  useReviewTriage({
    enabled: !compareModalOpen && !orbitModalAsset && !quickLookAsset,
    onApprove: () => {
      if (primarySelectedAsset) approveAsset(primarySelectedAsset);
    },
    onRequestChange: () => {
      const target = primarySelectedAsset ?? filteredAssets[0];
      if (target) focusRequestChange(target);
    },
    onNext: () => stepSelection(1),
    onPrev: () => stepSelection(-1),
    onQuickLook: () => {
      const target = primarySelectedAsset ?? filteredAssets[0];
      if (target) {
        if (!selectedIds.includes(target.id)) selectSingleAsset(target);
        setQuickLookAssetId(target.id);
      }
    },
  });

  // Quick-Look Modal Keyboard Listener (useReviewTriage pauses while dialog is open)
  useEffect(() => {
    if (!quickLookAsset) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable) {
          return;
        }
      }
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key === 'Escape' || key === ' ' || key === 'Spacebar') {
        e.preventDefault();
        e.stopPropagation();
        setQuickLookAssetId(null);
      } else if (key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        stepSelection(1, true);
      } else if (key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        stepSelection(-1, true);
      } else if (key === 'a') {
        e.preventDefault();
        e.stopPropagation();
        approveAsset(quickLookAsset);
      } else if (key === 'r') {
        e.preventDefault();
        e.stopPropagation();
        focusRequestChange(quickLookAsset);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [quickLookAsset, stepSelection, approveAsset, focusRequestChange]);

  // Enter opens Inspector; Esc closes Compare or Orbit modal
  useEffect(() => {
    const isEditable = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (compareModalOpen) {
          e.preventDefault();
          setCompareModalOpen(false);
          return;
        }
        if (orbitModalAsset) {
          e.preventDefault();
          setOrbitModalAsset(null);
          return;
        }
      }

      if (compareModalOpen || orbitModalAsset || quickLookAsset) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditable(e.target)) return;

      if (e.key === 'Enter' && primarySelectedAsset) {
        const target = e.target as HTMLElement | null;
        if (target && target.tagName.toLowerCase() === 'button') return;
        e.preventDefault();
        handleInspectAsset(primarySelectedAsset, !primarySelectedAsset.glbPath);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primarySelectedAsset, compareModalOpen, orbitModalAsset, quickLookAsset]);

  // Marquee drag multi-select handler on grid background
  const handleGridMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (target.closest('button, input, select, textarea, a, [role="menu"]')) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const additive = e.shiftKey;
    const initialIds = additive ? [...selectedIds] : [];
    let didActivate = false;

    const handleMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!didActivate && Math.hypot(dx, dy) < 6) return;
      didActivate = true;
      setMarquee({
        startX,
        startY,
        curX: ev.clientX,
        curY: ev.clientY,
        active: true,
      });

      const left = Math.min(startX, ev.clientX);
      const right = Math.max(startX, ev.clientX);
      const top = Math.min(startY, ev.clientY);
      const bottom = Math.max(startY, ev.clientY);

      const container = gridScrollRef.current;
      if (!container) return;
      const cards = container.querySelectorAll<HTMLElement>('[data-asset-card-id]');
      const hitIds: string[] = [];
      cards.forEach((card) => {
        const rect = card.getBoundingClientRect();
        const intersects =
          rect.right >= left && rect.left <= right && rect.bottom >= top && rect.top <= bottom;
        if (intersects) {
          const id = card.getAttribute('data-asset-card-id');
          if (id) hitIds.push(id);
        }
      });

      const merged = additive ? Array.from(new Set([...initialIds, ...hitIds])) : hitIds;
      setSelectedIds(merged);
    };

    const handleUp = () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
      if (didActivate) {
        suppressNextClickRef.current = true;
        requestAnimationFrame(() => {
          suppressNextClickRef.current = false;
        });
      }
      setMarquee(null);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
  };

  const handleAddQueue = () => {
    const serialized = inlineSegments
      .map((s) => (s.type === 'media' ? `[${s.mediaName}]` : s.text || ''))
      .join('')
      .trim();
    const finalNote = serialized || noteText.trim();
    if (!finalNote || selectedAssets.length === 0) return;

    const segAttachments: AttachedMedia[] = inlineSegments
      .filter((s) => s.type === 'media' && s.mediaName)
      .map((s) => ({ name: s.mediaName!, previewUrl: s.mediaUrl }));

    onAddToReviewQueue({
      targetId: selectedAssets[0].id,
      targetName: selectedAssets.map((a) => a.name).join(', '),
      tab: 'gallery',
      note: finalNote,
      attachments: segAttachments.length > 0 ? segAttachments : attachments,
      action: 'note',
    });
    setJustQueuedMsg('Added');
    setTimeout(() => setJustQueuedMsg(null), 1600);
  };

  const handleRevertAsset = useCallback(
    (asset: GalleryAssetItem) => {
      onAddToReviewQueue({
        targetId: asset.id,
        targetName: `${asset.name} (Revert ${asset.version} → v1)`,
        tab: 'gallery',
        note: `Revert ${asset.name} from ${asset.version} back to v1 cleanly.`,
        attachments: [],
        action: 'revert',
      });
      setJustQueuedMsg('Queued revert');
      setTimeout(() => setJustQueuedMsg(null), 1600);
    },
    [onAddToReviewQueue]
  );

  const handleRevert = () => {
    if (selectedAssets.length === 0) return;
    handleRevertAsset(selectedAssets[0]);
  };

  // Context menu items for right-clicked asset card
  const contextMenuItems = useMemo<ContextMenuItem[]>(() => {
    const target = ctxMenu.target;
    if (!target) return [];
    const canCompare = gameAssets.length >= 2;
    const canRevertTarget = target.version !== 'v1' || Boolean(target.rawGlbPath);

    const items: ContextMenuItem[] = [
      {
        id: 'quick-look',
        label: 'Quick-Look',
        shortcut: 'Space',
        icon: <Eye className="w-3.5 h-3.5" />,
        onSelect: () => {
          if (!selectedIds.includes(target.id)) selectSingleAsset(target);
          setQuickLookAssetId(target.id);
        },
      },
      {
        id: 'approve',
        label: 'Approve',
        shortcut: 'A',
        icon: <Check className="w-3.5 h-3.5" />,
        onSelect: () => approveAsset(target),
      },
      {
        id: 'request-change',
        label: 'Request Change',
        shortcut: 'R',
        icon: <MessageSquarePlus className="w-3.5 h-3.5" />,
        onSelect: () => focusRequestChange(target),
      },
    ];

    if (target.glbPath) {
      items.push({
        id: 'inspect-3d',
        label: 'Inspect in 3D',
        icon: <Box className="w-3.5 h-3.5" />,
        dividerBefore: true,
        onSelect: () => handleInspectAsset(target, false),
      });
    }

    items.push(
      {
        id: 'compare-with',
        label: 'Compare with...',
        icon: <Columns2 className="w-3.5 h-3.5" />,
        dividerBefore: !target.glbPath,
        disabled: !canCompare,
        onSelect: () => {
          const otherSelected = selectedIds.find((id) => id !== target.id);
          const fallbackOther =
            filteredAssets.find((a) => a.id !== target.id)?.id ??
            gameAssets.find((a) => a.id !== target.id)?.id;
          const partnerId = otherSelected ?? fallbackOther;
          if (partnerId) {
            setSelectedIds([partnerId, target.id]);
            setCompareModalOpen(true);
          }
        },
      },
      {
        id: 'pin-to-canvas',
        label: 'Pin to Canvas',
        icon: <Pin className="w-3.5 h-3.5" />,
        onSelect: () => pinAssetToCanvas(target),
      },
      {
        id: 'pin-floating-ref',
        label: 'Pin floating ref',
        icon: <ZoomIn className="w-3.5 h-3.5" />,
        disabled: !target.image && !getCachedGlbSnapshot(target.glbPath ?? '')?.dataUrl,
        onSelect: () => {
          const src = target.image || getCachedGlbSnapshot(target.glbPath ?? '')?.dataUrl;
          if (src) pinFloatingReference(src, target.name);
        },
      },
      {
        id: 'where-used',
        label: 'Where used…',
        icon: <Link2 className="w-3.5 h-3.5" />,
        onSelect: () => setWhereUsedAsset(target),
      },
      {
        id: 'toggle-shortlist',
        label: shortlistedIds.includes(target.id) ? 'Remove from Shortlist' : 'Add to Shortlist',
        icon: <Star className="w-3.5 h-3.5" />,
        onSelect: () => toggleShortlist(target.id),
      },
      {
        id: 'queue-revert',
        label: 'Queue Revert',
        icon: <RotateCcw className="w-3.5 h-3.5" />,
        dividerBefore: true,
        danger: true,
        disabled: !canRevertTarget,
        onSelect: () => handleRevertAsset(target),
      }
    );

    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    ctxMenu.target,
    gameAssets,
    filteredAssets,
    selectedIds,
    selectSingleAsset,
    approveAsset,
    focusRequestChange,
    pinAssetToCanvas,
    handleRevertAsset,
    shortlistedIds,
    toggleShortlist,
  ]);

  const renderCardDot = (asset: GalleryAssetItem) => {
    const dotTextCls = darkMode ? 'text-slate-300' : 'text-[#4b5563]';
    if (isAssetApprovedOverride(asset)) {
      return (
        <span
          className={`inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${dotTextCls}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span>Approved</span>
        </span>
      );
    }
    if (isAssetNeedsReview(asset)) {
      return (
        <span
          className={`inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${dotTextCls}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          <span>Needs look</span>
        </span>
      );
    }
    if (isAssetUpdating(asset)) {
      return (
        <span
          className={`inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${dotTextCls}`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
          <span>Updating</span>
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${dotTextCls}`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        <span>Up to date</span>
      </span>
    );
  };

  const isCutoutLike = (asset: GalleryAssetItem) => {
    const img = (asset.image || '').toLowerCase();
    return (
      img.includes('cutout') ||
      img.includes('hero') ||
      img.includes('tower') ||
      img.includes('cast')
    );
  };

  const renderOriginBadge = (asset: GalleryAssetItem) => {
    const meta = getOriginBadgeMeta(resolveAssetOrigin(asset));
    return (
      <span
        title={meta.tooltip}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap shrink-0 ${
          darkMode ? meta.darkCls : meta.lightCls
        }`}
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotCls}`} />
        <span>{meta.label}</span>
      </span>
    );
  };

  const activeLookPreview = useMemo(() => {
    if (activeGame === 'last-lantern') {
      if (lookFirelightOn && lookFilmPassOn) {
        return {
          image: '/assets/last-lantern/layers-5-film.webp',
          stackLabel: 'Base Painting + Firelight + Film Look',
          tradeoff: 'Warm 90s firelight and deep night shadows so enemies stand out clearly.',
        };
      }
      if (lookFirelightOn) {
        return {
          image: '/assets/last-lantern/layers-3-firelight.webp',
          stackLabel: 'Base Painting + Firelight',
          tradeoff: 'Flickering tower fires light up the path without the film finish.',
        };
      }
      return {
        image: '/assets/last-lantern/layers-1-painting.webp',
        stackLabel: 'Base Painting',
        tradeoff: 'Bright painted map with softer night atmosphere.',
      };
    }
    if (lookFixesOn) {
      return {
        image: '/assets/space-hoops/fixes.jpg',
        stackLabel: 'Base Court + Lighting Polish',
        tradeoff: 'Sharper court lines and tuned floor lighting.',
      };
    }
    return {
      image: '/assets/space-hoops/court.jpg',
      stackLabel: 'Base Court',
      tradeoff: 'Clean station court with softer mid-court bounce.',
    };
  }, [activeGame, lookFirelightOn, lookFilmPassOn, lookFixesOn]);

  const handleQueueLookChoice = () => {
    const warmthLabel = activeGame === 'last-lantern' ? 'Firelight warmth' : 'Rim glow';
    const contrastLabel = activeGame === 'last-lantern' ? 'Shadow depth' : 'Arena contrast';
    onAddToReviewQueue({
      targetId: `look-${activeGame}`,
      targetName: `Scene look · ${activeLookPreview.stackLabel}`,
      tab: 'gallery',
      note: `Apply look "${activeLookPreview.stackLabel}" (${warmthLabel}: ${lookWarmth}%, ${contrastLabel}: ${lookContrast}%).`,
      attachments: [
        {
          name: activeLookPreview.image.split('/').pop() || 'look-dev.webp',
          previewUrl: activeLookPreview.image,
        },
      ],
      action: 'note',
    });
    setLookQueuedFeedback(true);
    setTimeout(() => setLookQueuedFeedback(false), 2000);
  };

  const allLabel = activeGame === 'space-hoops' ? 'All 3D models' : 'All assets';

  const markupTargetAsset =
    selectedAssets.find((a) => Boolean(a.glbPath)) ||
    selectedAssets[0] ||
    gameAssets.find((a) => Boolean(a.glbPath));

  const railBtnCls = (active: boolean) =>
    `w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12px] transition-colors cursor-pointer ${
      active
        ? darkMode
          ? 'bg-slate-800 text-white font-medium'
          : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
        : darkMode
        ? 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
        : 'text-[#4b5563] hover:bg-white/70 hover:text-[#111827]'
    }`;

  const isCharacterEntity = (asset: GalleryAssetItem) =>
    asset.category === 'characters' || asset.category === 'ballers';

  const toggleCategoryExpand = (catId: string) => {
    setExpandedCategoryIds((prev) => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  };

  const hasActiveSidebarFilter =
    activeZoneId !== 'all' ||
    activeCategory !== 'all' ||
    activeSubcategory !== 'All' ||
    searchQuery.trim().length > 0;

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden">
      {/* LEFT COLLAPSIBLE & RESIZABLE SIDEBAR: Search at Very Top -> Scenes / Places -> Multi-Expand Categories */}
      {!sidebarCollapsed && (
        <>
          <aside
            aria-label="Gallery filters and search"
            style={{ width: sidebarWidth }}
            className={`shrink-0 border-r flex flex-col p-3 select-none overflow-y-auto ${
              darkMode
                ? 'bg-slate-950 border-slate-800 text-slate-200'
                : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827]'
            }`}
          >
          <div className="space-y-4">
            {/* 1. Search assets... at VERY TOP + Collapse Sidebar button at top-right corner */}
            <div className="flex items-center gap-1.5">
              <div
                className={`flex-1 min-w-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-200 focus-within:border-slate-500'
                    : 'bg-white border-[#e5e7eb] text-[#111827] focus-within:border-[#111827]'
                }`}
              >
                <Search className="w-3.5 h-3.5 text-[#9ca3af] shrink-0" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search assets..."
                  aria-label="Search assets"
                  className="w-full min-w-0 text-[12px] bg-transparent outline-none placeholder:text-[#9ca3af]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="text-[#9ca3af] hover:text-[#374151] dark:hover:text-slate-200 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                  darkMode
                    ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                    : 'bg-white border-[#e5e7eb] text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 2. Scenes / Places */}
            <div className="space-y-1.5">
              <div className={`px-2 text-[12px] font-medium ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}>Scenes / Places</div>

              {/* Prominent 1-click "In Current Scene" filter */}
              {currentSceneZone && (
                <button
                  type="button"
                  onClick={() => setActiveZoneId(currentSceneZone.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                    activeZoneId === currentSceneZone.id
                      ? darkMode
                        ? 'bg-slate-800 border-slate-600 text-white'
                        : 'bg-white border-[#111827] text-[#111827] shadow-2xs'
                      : darkMode
                      ? 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-700'
                      : 'bg-white border-[#e5e7eb] text-[#111827] hover:border-[#d1d5db]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium truncate">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      <span className="truncate">In Current Scene</span>
                    </span>
                    <span className={`text-[11px] font-medium tabular-nums ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}>
                      {currentSceneCount}
                    </span>
                  </div>
                  <div className={`mt-0.5 pl-3.5 text-[11px] truncate flex items-center gap-1 ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}>
                    <MapPin className="w-2.5 h-2.5 shrink-0 opacity-75" />
                    <span className="truncate">{currentSceneZone.label}</span>
                  </div>
                </button>
              )}

              <div className="space-y-0.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setActiveZoneId('all')}
                  className={railBtnCls(activeZoneId === 'all')}
                >
                  <span className="truncate">All scenes</span>
                  <span className={`text-[11px] tabular-nums ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}>
                    {gameAssets.length}
                  </span>
                </button>

                {gameZones
                  .filter((z) => !currentSceneZone || z.id !== currentSceneZone.id)
                  .map((zone) => {
                    const count = gameAssets.filter((a) => a.zoneIds?.includes(zone.id)).length;
                    const isSelectedZone = activeZoneId === zone.id;
                    return (
                      <button
                        key={zone.id}
                        type="button"
                        onClick={() => setActiveZoneId(zone.id)}
                        className={railBtnCls(isSelectedZone)}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <span className="truncate">{zone.label}</span>
                        </span>
                        <span className={`text-[11px] tabular-nums ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}>{count}</span>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Clean 1px Hairline Divider */}
            <div className={`h-px ${darkMode ? 'bg-slate-800' : 'bg-[#e5e7eb]'}`} />

            {/* 3. Categories (with nested subcategories directly beneath active category) */}
            <div className="space-y-1">
              <div className={`px-2 text-[12px] font-medium mb-1 ${darkMode ? 'text-slate-300' : 'text-[#6b7280]'}`}>Categories</div>

              <button
                type="button"
                onClick={() => {
                  setActiveCategory('all');
                  setActiveSubcategory('All');
                }}
                className={railBtnCls(activeCategory === 'all')}
              >
                <span className="flex items-center gap-2 truncate">
                  {activeGame === 'space-hoops' ? (
                    <Box className="w-3.5 h-3.5 shrink-0 text-[#6b7280]" />
                  ) : (
                    <Layers className="w-3.5 h-3.5 shrink-0 text-[#6b7280]" />
                  )}
                  <span className="truncate">{allLabel}</span>
                </span>
                <span className="text-[11px] tabular-nums text-[#6b7280]">
                  {zoneFilteredAssets.length}
                </span>
              </button>

              {gameCategories.map((cat) => {
                const catAssets = zoneFilteredAssets.filter((a) => a.category === cat.id);
                const count = catAssets.length;
                const active = activeCategory === cat.id;
                const hasSubs =
                  cat.subcategories.length > 0 &&
                  !(cat.subcategories.length === 1 && cat.subcategories[0] === cat.label);
                const isExpanded = hasSubs && Boolean(expandedCategoryIds[cat.id]);

                return (
                  <div key={cat.id} className="space-y-0.5">
                    <div
                      className={`w-full flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg text-[12px] transition-colors ${
                        active
                          ? darkMode
                            ? 'bg-slate-800 text-white font-medium'
                            : 'bg-white text-[#111827] font-medium shadow-2xs ring-1 ring-[#e5e7eb]'
                          : darkMode
                          ? 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                          : 'text-[#4b5563] hover:bg-white/70 hover:text-[#111827]'
                      }`}
                    >
                      {hasSubs ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCategoryExpand(cat.id);
                          }}
                          aria-expanded={isExpanded}
                          aria-label={
                            isExpanded
                              ? `Collapse ${cat.label} subcategories`
                              : `Expand ${cat.label} subcategories`
                          }
                          title={isExpanded ? 'Collapse subcategories' : 'Expand subcategories'}
                          className={`p-0.5 rounded transition-colors cursor-pointer shrink-0 ${
                            darkMode
                              ? 'text-slate-400 hover:text-white hover:bg-slate-700/70'
                              : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#e5e7eb]/70'
                          }`}
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>
                      ) : (
                        <span className="w-4 shrink-0" />
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (active && hasSubs) {
                            toggleCategoryExpand(cat.id);
                          } else {
                            setActiveCategory(cat.id);
                            setActiveSubcategory('All');
                            if (hasSubs && !isExpanded) {
                              setExpandedCategoryIds((prev) => ({
                                ...prev,
                                [cat.id]: true,
                              }));
                            }
                          }
                        }}
                        className="flex-1 min-w-0 flex items-center justify-between gap-2 py-0.5 pr-1 text-left cursor-pointer"
                      >
                        <span className="truncate">{cat.label}</span>
                        <span className="text-[11px] tabular-nums text-[#6b7280] shrink-0">
                          {count}
                        </span>
                      </button>
                    </div>

                    {isExpanded && (
                      <div
                        className={`ml-3.5 pl-2.5 py-0.5 border-l space-y-0.5 ${
                          darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCategory(cat.id);
                            setActiveSubcategory('All');
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-md text-[11.5px] transition-colors cursor-pointer ${
                            active && activeSubcategory === 'All'
                              ? darkMode
                                ? 'bg-slate-800/90 text-white font-medium'
                                : 'bg-[#eceef2] text-[#111827] font-medium'
                              : darkMode
                              ? 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                              : 'text-[#6b7280] hover:bg-white hover:text-[#111827]'
                          }`}
                        >
                          <span className="truncate">All</span>
                          <span className="text-[10.5px] tabular-nums text-[#6b7280]">{count}</span>
                        </button>
                        {cat.subcategories.map((sub) => {
                          const subCount = catAssets.filter((a) => a.subcategory === sub).length;
                          const subActive = active && activeSubcategory === sub;
                          return (
                            <button
                              key={sub}
                              type="button"
                              onClick={() => {
                                if (subActive) {
                                  setActiveSubcategory('All');
                                } else {
                                  setActiveCategory(cat.id);
                                  setActiveSubcategory(sub);
                                }
                              }}
                              className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-md text-[11.5px] transition-colors cursor-pointer ${
                                subActive
                                  ? darkMode
                                    ? 'bg-slate-800/90 text-white font-medium'
                                    : 'bg-[#eceef2] text-[#111827] font-medium'
                                  : darkMode
                                  ? 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                                  : 'text-[#6b7280] hover:bg-white hover:text-[#111827]'
                              }`}
                            >
                              <span className="truncate">{sub}</span>
                              <span className="text-[10.5px] tabular-nums text-[#6b7280]">
                                {subCount}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          </aside>
          <ResizeHandle
            side="right"
            width={sidebarWidth}
            minWidth={180}
            maxWidth={360}
            defaultSize={228}
            onResize={setSidebarWidth}
            darkMode={darkMode}
            ariaLabel="Resize filters sidebar"
          />
        </>
      )}

      {/* RIGHT MAIN AREA: Clean Single-Row Status Bar + Grid + Docked Prompt Box */}
      <div
        className={`flex-1 flex flex-col min-w-0 min-h-0 ${
          darkMode ? 'bg-slate-950' : 'bg-white'
        }`}
      >
        {/* Ultra-Clean Single-Row Top Bar: (Expand Sidebar Pill if collapsed) + Status Pills on left | Adjust Look + Compare (N) on right */}
        <div
          className={`px-4 py-2.5 border-b shrink-0 flex items-center justify-between gap-3 ${
            darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-[#e5e7eb]'
          }`}
        >
          {/* Left: Compact Expand Pill (when collapsed) + Status Pills + Shared Modular (SM.) Chip */}
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            {sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                title="Expand filters & search sidebar"
                aria-label="Expand filters & search sidebar"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 mr-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 hover:text-white'
                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white hover:text-[#111827]'
                }`}
              >
                <PanelLeftOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Filters</span>
                {hasActiveSidebarFilter && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                )}
              </button>
            )}

            {(
              [
                { id: 'all', label: 'All', count: statusCounts.all },
                { id: 'needs_review', label: 'Needs review', count: statusCounts.needs_review },
                { id: 'updating', label: 'Updating', count: statusCounts.updating },
                { id: 'up_to_date', label: 'Up to date', count: statusCounts.up_to_date },
                { id: 'existing', label: 'Existing', count: statusCounts.existing },
              ] as { id: StatusChipFilter; label: string; count: number }[]
            ).map((chip) => {
              const active = statusFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setStatusFilter(chip.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? darkMode
                        ? 'bg-slate-800 border-slate-500 text-white'
                        : 'bg-[#f3f4f6] border-[#111827] text-[#111827]'
                      : darkMode
                      ? 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                      : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:bg-[#f8f9fb] hover:text-[#111827]'
                  }`}
                >
                  <span>{chip.label}</span>
                  <span className="text-[11px] tabular-nums text-[#6b7280]">{chip.count}</span>
                </button>
              );
            })}

            {/* Shared Modular (SM.) filter chip */}
            <button
              type="button"
              onClick={() => setSharedModularOnly((v) => !v)}
              aria-pressed={sharedModularOnly}
              title="Show only Shared Modular (SM.) reusable pieces"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                sharedModularOnly
                  ? darkMode
                    ? 'bg-indigo-950/80 border-indigo-400 text-indigo-200'
                    : 'bg-indigo-50 border-indigo-600 text-indigo-800'
                  : darkMode
                  ? 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                  : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:bg-[#f8f9fb] hover:text-[#111827]'
              }`}
            >
              <span
                className={`px-1 py-0.2 rounded text-[9.5px] font-bold tracking-tight ${
                  sharedModularOnly
                    ? darkMode
                      ? 'bg-indigo-500/30 text-indigo-200'
                      : 'bg-indigo-600 text-white'
                    : darkMode
                    ? 'bg-slate-800 text-slate-300'
                    : 'bg-[#f3f4f6] text-[#374151]'
                }`}
              >
                SM.
              </span>
              <span>Shared Modular</span>
              <span className="text-[11px] tabular-nums opacity-75">{sharedModularCount}</span>
            </button>

            {/* Shortlist (favorites) filter chip */}
            <button
              type="button"
              onClick={() => setShortlistOnly((v) => !v)}
              aria-pressed={shortlistOnly}
              title="Show only shortlisted favorites"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                shortlistOnly
                  ? darkMode
                    ? 'bg-amber-950/70 border-amber-400 text-amber-200'
                    : 'bg-amber-50 border-amber-500 text-amber-800'
                  : darkMode
                  ? 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                  : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:bg-[#f8f9fb] hover:text-[#111827]'
              }`}
            >
              <Star
                className={`w-3 h-3 shrink-0 ${
                  shortlistOnly ? 'fill-amber-400 text-amber-400' : ''
                }`}
              />
              <span>Shortlist</span>
              <span className="text-[11px] tabular-nums opacity-75">
                {shortlistedIds.filter((id) => gameAssets.some((a) => a.id === id)).length}
              </span>
            </button>
          </div>

          {/* Right: Sort Dropdown + Grid Density + Adjust Look + Compare (N) */}
          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
            {/* Sort dropdown */}
            <label
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11.5px] font-medium transition-colors ${
                darkMode
                  ? 'bg-slate-800 border-slate-700 text-slate-200'
                  : 'bg-white border-[#e5e7eb] text-[#374151]'
              }`}
            >
              <ArrowUpDown className="w-3 h-3 shrink-0 opacity-75" />
              <select
                aria-label="Sort assets"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className={`bg-transparent outline-none cursor-pointer text-[11.5px] font-medium ${
                  darkMode ? 'text-slate-100' : 'text-[#111827]'
                }`}
              >
                <option value="default" className={darkMode ? 'bg-slate-900' : 'bg-white'}>
                  Default
                </option>
                <option value="name_asc" className={darkMode ? 'bg-slate-900' : 'bg-white'}>
                  Name A–Z
                </option>
                <option value="needs_look" className={darkMode ? 'bg-slate-900' : 'bg-white'}>
                  Needs Look First
                </option>
                <option value="newest_version" className={darkMode ? 'bg-slate-900' : 'bg-white'}>
                  Newest Version
                </option>
              </select>
            </label>

            {/* Grid Density Toggle + Continuous Card Size Slider */}
            <div
              role="group"
              aria-label="Grid density"
              className={`inline-flex items-center rounded-lg border p-0.5 ${
                darkMode
                  ? 'bg-slate-900 border-slate-700'
                  : 'bg-[#f8f9fb] border-[#e5e7eb]'
              }`}
            >
              {(
                [
                  { id: 'compact', label: 'Compact', size: 156, icon: <Grid3X3 className="w-3 h-3" /> },
                  { id: 'standard', label: 'Standard', size: 210, icon: <LayoutGrid className="w-3 h-3" /> },
                  { id: 'large', label: 'Large', size: 280, icon: <Square className="w-3 h-3" /> },
                ] as { id: GridDensity; label: string; size: number; icon: React.ReactNode }[]
              ).map((d) => {
                const active = gridDensity === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setGridDensity(d.id);
                      setCardSize(d.size);
                    }}
                    title={`${d.label} grid`}
                    aria-label={`${d.label} grid`}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      active
                        ? darkMode
                          ? 'bg-slate-700 text-white'
                          : 'bg-white text-[#111827] shadow-2xs'
                        : darkMode
                        ? 'text-slate-400 hover:text-slate-200'
                        : 'text-[#6b7280] hover:text-[#111827]'
                    }`}
                  >
                    {d.icon}
                    <span className="hidden xl:inline">{d.label}</span>
                  </button>
                );
              })}
              <input
                type="range"
                min={150}
                max={340}
                step={6}
                value={cardSize}
                aria-label="Card thumbnail size"
                title={`Card width: ${cardSize}px`}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setCardSize(val);
                  setGridDensity(val < 185 ? 'compact' : val > 250 ? 'large' : 'standard');
                }}
                className="w-16 mx-1.5 accent-indigo-500 cursor-pointer hidden md:block"
              />
            </div>

            <VisualCritiqueBar
              mode={critiqueMode}
              onChangeMode={setCritiqueMode}
              sampleImageUrl={
                selectedAssets[0]?.image ??
                dataset.galleryAssets.find((a) => a.gameId === activeGame && a.image)?.image
              }
              sampleLabel={selectedAssets[0]?.name ?? activeProject.name}
              onLockPaletteRule={onLockPaletteRule}
              darkMode={darkMode}
              compact
            />

            <button
              type="button"
              onClick={() => setRedesignLookOpen((v) => !v)}
              title="Try lighting styles before asking AI to update"
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                redesignLookOpen
                  ? darkMode
                    ? 'bg-white border-white text-slate-900'
                    : 'bg-[#111827] border-[#111827] text-white'
                  : darkMode
                  ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f8f9fb] hover:text-[#111827]'
              }`}
            >
              <Sliders className="w-3 h-3 shrink-0" />
              <span>Adjust Look</span>
            </button>

            <button
              type="button"
              onClick={() => setPixelReliefOpen(true)}
              title="Convert a 2D image into palette-snapped pixel art or an extruded 3D relief (.glb) locally"
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                darkMode
                  ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                  : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f8f9fb] hover:text-[#111827]'
              }`}
            >
              <Box className="w-3 h-3 shrink-0" />
              <span>2D → 3D</span>
            </button>

            <button
              type="button"
              disabled={selectedAssets.length < 2 || selectedAssets.length > 4}
              onClick={() => {
                if (selectedAssets.length >= 2 && selectedAssets.length <= 4) {
                  setCompareModalOpen(true);
                }
              }}
              title={
                selectedAssets.length < 2
                  ? 'Select 2–4 items (checkbox, drag box, or Shift+Click) to compare side by side'
                  : selectedAssets.length > 4
                  ? 'Select 2–4 items to compare'
                  : 'Compare selected items side by side at real scale'
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums shadow-2xs ${
                selectedAssets.length < 2 || selectedAssets.length > 4
                  ? darkMode
                    ? 'bg-slate-800/70 text-slate-500 border border-slate-800 cursor-not-allowed'
                    : 'bg-[#f8f9fb] text-[#9ca3af] border border-[#e5e7eb] cursor-not-allowed'
                  : darkMode
                  ? 'bg-white text-slate-900 hover:bg-slate-200 cursor-pointer'
                  : 'bg-[#111827] text-white hover:bg-[#1f2937] cursor-pointer'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5 shrink-0" />
              <span>Compare ({selectedAssets.length})</span>
            </button>
          </div>
        </div>

        {/* Grid + Resizable Docked Direction Prompt Box */}
        <div
          className={`flex-1 flex min-h-0 overflow-hidden ${
            darkMode ? 'bg-slate-950' : 'bg-[#f8f9fb]'
          }`}
        >
          {/* Scannable Thumbnail Grid (+ Collapsible What's New Strip + Pick & Tune Look Card + Marquee Drag) */}
          <div
            ref={gridScrollRef}
            onMouseDown={handleGridMouseDown}
            style={{
              filter: critiqueMode !== 'normal' ? getCritiqueFilter(critiqueMode) : undefined,
            }}
            className="relative flex-1 overflow-y-auto p-4 pr-3 space-y-3 select-none transition-[filter] duration-150"
          >
            {/* Collapsible What's New Strip */}
            {whatsNewItems.length > 0 && (
              <section
                aria-label="What's new in gallery"
                className={`rounded-xl border overflow-hidden transition-colors ${
                  darkMode
                    ? 'bg-slate-900/90 border-slate-800 text-slate-100'
                    : 'bg-white border-[#e5e7eb] text-[#111827] shadow-2xs'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setWhatsNewExpanded((v) => !v)}
                  aria-expanded={whatsNewExpanded}
                  className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                    darkMode ? 'hover:bg-slate-800/60' : 'hover:bg-[#f8f9fb]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="text-[12px] font-semibold">What&apos;s New</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10.5px] font-semibold tabular-nums ${
                        darkMode
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {whatsNewItems.length}
                    </span>
                    {!whatsNewExpanded && whatsNewItems[0] && (
                      <span
                        className={`text-[11.5px] truncate ${
                          darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                        }`}
                      >
                        Latest: {whatsNewItems[0].name} ({whatsNewItems[0].version})
                        {whatsNewItems[0].codexNote ? ` — ${whatsNewItems[0].codexNote}` : ''}
                      </span>
                    )}
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-medium shrink-0 ${
                      darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                    }`}
                  >
                    <span>{whatsNewExpanded ? 'Hide' : 'Show'}</span>
                    {whatsNewExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </span>
                </button>

                {whatsNewExpanded && (
                  <div
                    className={`px-3 pb-3 pt-2 border-t grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 ${
                      darkMode ? 'border-slate-800' : 'border-[#f3f4f6]'
                    }`}
                  >
                    {whatsNewItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveZoneId('all');
                          setActiveCategory('all');
                          setActiveSubcategory('All');
                          setStatusFilter('all');
                          setSharedModularOnly(false);
                          selectSingleAsset(item);
                          requestAnimationFrame(() => {
                            document
                              .querySelector(`[data-asset-card-id="${item.id}"]`)
                              ?.scrollIntoView({ block: 'nearest' });
                          });
                        }}
                        className={`text-left p-2 rounded-lg border transition-colors cursor-pointer ${
                          selectedIds.includes(item.id)
                            ? darkMode
                              ? 'bg-slate-800 border-slate-500'
                              : 'bg-[#f3f4f6] border-[#111827]'
                            : darkMode
                            ? 'bg-slate-950/60 border-slate-800 hover:border-slate-600'
                            : 'bg-[#f8f9fb] border-[#e5e7eb] hover:border-[#cbd5e1]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11.5px] font-semibold truncate">{item.name}</span>
                          <span className="px-1.5 py-0.5 rounded bg-[#111827]/80 text-white text-[9.5px] font-medium tabular-nums shrink-0">
                            {item.version}
                          </span>
                        </div>
                        <p
                          className={`text-[10.5px] mt-0.5 line-clamp-1 ${
                            darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                          }`}
                        >
                          {item.codexNote || item.purpose}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}
            {redesignLookOpen && (
              <section
                className={`rounded-xl border p-3 ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-100'
                    : 'bg-white border-[#e5e7eb] text-[#111827] shadow-2xs'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[12.5px] font-semibold">
                      Adjust Look
                    </span>
                    <span
                      className={`text-[11px] truncate ${
                        darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                      }`}
                    >
                      Preview lighting styles before asking AI to update
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRedesignLookOpen(false)}
                    aria-label="Close Adjust Look"
                    className={`p-1 rounded-md cursor-pointer transition-colors ${
                      darkMode
                        ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                        : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-[220px_1fr] gap-3 items-start">
                  {/* Live Cumulative Frame Preview */}
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() =>
                        openMediaLightbox({
                          src: activeLookPreview.image,
                          title: activeLookPreview.stackLabel,
                          subtitle: activeLookPreview.tradeoff,
                        })
                      }
                      title="Click to inspect full look preview"
                      className={`group/look relative block w-full aspect-[16/10] rounded-lg overflow-hidden border bg-slate-900 cursor-zoom-in ${
                        darkMode ? 'border-slate-700' : 'border-[#e5e7eb]'
                      }`}
                    >
                      <img
                        src={activeLookPreview.image}
                        alt={activeLookPreview.stackLabel}
                        style={{
                          filter: `saturate(${0.82 + lookWarmth * 0.0045}) contrast(${
                            0.88 + lookContrast * 0.0035
                          })`,
                        }}
                        className="w-full h-full object-cover transition-opacity"
                      />
                      <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#111827]/80 text-white text-[10px] font-medium">
                        {activeLookPreview.stackLabel}
                      </span>
                      <span className="absolute top-1.5 right-1.5 p-1 rounded bg-[#111827]/75 text-white opacity-0 group-hover/look:opacity-100 transition-opacity">
                        <ZoomIn className="w-3 h-3" />
                      </span>
                    </button>
                  </div>

                  {/* Cumulative Layer Toggles + Sliders + Queue Action */}
                  <div className="space-y-2.5 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {activeGame === 'last-lantern' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setLookFirelightOn(false);
                              setLookFilmPassOn(false);
                            }}
                            title="Reset layers back to Base Painting"
                            className={`px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                              !lookFirelightOn && !lookFilmPassOn
                                ? darkMode
                                  ? 'bg-white border-white text-slate-900'
                                  : 'bg-[#111827] border-[#111827] text-white'
                                : darkMode
                                ? 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                                : 'bg-[#f3f4f6] border-[#d1d5db] text-[#111827] hover:bg-[#e5e7eb]'
                            }`}
                          >
                            Base Painting
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = !lookFirelightOn;
                              setLookFirelightOn(next);
                              if (!next) setLookFilmPassOn(false);
                            }}
                            className={`px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                              lookFirelightOn
                                ? darkMode
                                  ? 'bg-white border-white text-slate-900'
                                  : 'bg-[#111827] border-[#111827] text-white'
                                : darkMode
                                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                                : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:bg-[#f8f9fb]'
                            }`}
                          >
                            +Firelight
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = !lookFilmPassOn;
                              setLookFilmPassOn(next);
                              if (next) setLookFirelightOn(true);
                            }}
                            className={`px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                              lookFilmPassOn
                                ? darkMode
                                  ? 'bg-white border-white text-slate-900'
                                  : 'bg-[#111827] border-[#111827] text-white'
                                : darkMode
                                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                                : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:bg-[#f8f9fb]'
                            }`}
                          >
                            +Film Pass
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setLookFixesOn(false)}
                            title="Reset layers back to Base Court"
                            className={`px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                              !lookFixesOn
                                ? darkMode
                                  ? 'bg-white border-white text-slate-900'
                                  : 'bg-[#111827] border-[#111827] text-white'
                                : darkMode
                                ? 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                                : 'bg-[#f3f4f6] border-[#d1d5db] text-[#111827] hover:bg-[#e5e7eb]'
                            }`}
                          >
                            Base Court
                          </button>
                          <button
                            type="button"
                            onClick={() => setLookFixesOn((v) => !v)}
                            className={`px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                              lookFixesOn
                                ? darkMode
                                  ? 'bg-white border-white text-slate-900'
                                  : 'bg-[#111827] border-[#111827] text-white'
                                : darkMode
                                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                                : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:bg-[#f8f9fb]'
                            }`}
                          >
                            +Polish &amp; Fixes
                          </button>
                        </>
                      )}
                    </div>

                    <p
                      className={`text-[11.5px] leading-snug ${
                        darkMode ? 'text-slate-300' : 'text-[#4b5563]'
                      }`}
                    >
                      {activeLookPreview.tradeoff}
                    </p>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1 block">
                        <div
                          className={`flex items-center justify-between text-[10.5px] ${
                            darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                          }`}
                        >
                          <span>
                            {activeGame === 'last-lantern' ? 'Firelight warmth' : 'Court rim glow'}
                          </span>
                          <span
                            className={`font-medium tabular-nums ${
                              darkMode ? 'text-slate-200' : 'text-[#111827]'
                            }`}
                          >
                            {lookWarmth}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={20}
                          max={100}
                          value={lookWarmth}
                          onChange={(e) => setLookWarmth(Number(e.target.value))}
                          className={`w-full cursor-pointer ${
                            darkMode ? 'accent-white' : 'accent-[#111827]'
                          }`}
                        />
                      </label>

                      <label className="space-y-1 block">
                        <div
                          className={`flex items-center justify-between text-[10.5px] ${
                            darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                          }`}
                        >
                          <span>
                            {activeGame === 'last-lantern' ? 'Shadow depth' : 'Arena contrast'}
                          </span>
                          <span
                            className={`font-medium tabular-nums ${
                              darkMode ? 'text-slate-200' : 'text-[#111827]'
                            }`}
                          >
                            {lookContrast}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={20}
                          max={100}
                          value={lookContrast}
                          onChange={(e) => setLookContrast(Number(e.target.value))}
                          className={`w-full cursor-pointer ${
                            darkMode ? 'accent-white' : 'accent-[#111827]'
                          }`}
                        />
                      </label>
                    </div>

                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        onClick={handleQueueLookChoice}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                          lookQueuedFeedback
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                            : darkMode
                            ? 'bg-white hover:bg-slate-200 text-slate-900'
                            : 'bg-[#111827] hover:bg-[#1f2937] text-white'
                        }`}
                      >
                        {lookQueuedFeedback ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Added to Review Queue</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            <span>Add Choice to Queue</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {filteredAssets.length === 0 ? (
              <div
                className={`h-56 rounded-xl border border-dashed flex flex-col items-center justify-center text-[13px] gap-1.5 ${
                  darkMode
                    ? 'border-slate-700 bg-slate-900 text-slate-300'
                    : 'border-[#d1d5db] bg-white text-[#4b5563]'
                }`}
              >
                <span>No assets match your active filter.</span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveZoneId('all');
                    setActiveCategory('all');
                    setActiveSubcategory('All');
                    setStatusFilter('all');
                    setSharedModularOnly(false);
                    setShortlistOnly(false);
                    setSearchQuery('');
                  }}
                  className={`font-medium text-[12px] underline cursor-pointer ${
                    darkMode ? 'text-white' : 'text-[#111827]'
                  }`}
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div
                style={{
                  gridTemplateColumns: `repeat(auto-fill, minmax(${cardSize}px, 1fr))`,
                }}
                className={`grid pb-14 ${
                  cardSize < 185 ? 'gap-2' : cardSize > 250 ? 'gap-4' : 'gap-3'
                }`}
              >
                {filteredAssets.map((asset) => {
                  const isSelected = selectedIds.includes(asset.id);
                  const isModular = isSharedModularAsset(asset);
                  const isStarred = shortlistedIds.includes(asset.id);
                  const refCount = getAssetReferences(asset).total;
                  const thumbHeightPx = Math.round(Math.max(92, Math.min(200, cardSize * 0.58)));
                  return (
                    <div
                      key={asset.id}
                      data-asset-card-id={asset.id}
                      draggable
                      onDragStart={(e) => {
                        const previewUrl =
                          asset.image || getCachedGlbSnapshot(asset.glbPath ?? '')?.dataUrl;
                        e.dataTransfer.setData(
                          'application/x-studio-item',
                          JSON.stringify({
                            targetId: asset.id,
                            targetName: asset.name,
                            tab: 'gallery',
                            previewUrl,
                          })
                        );
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={(e) => handleCardClick(e, asset)}
                      onDoubleClick={() => handleInspectAsset(asset, !asset.glbPath)}
                      onContextMenu={(e) => openCtxMenu(e, asset)}
                      className={`group rounded-xl border overflow-hidden transition-colors cursor-pointer flex flex-col ${
                        isSelected
                          ? darkMode
                            ? 'bg-slate-900 border-white ring-1 ring-white'
                            : 'bg-white border-[#111827] ring-1 ring-[#111827] shadow-xs'
                          : darkMode
                          ? 'bg-slate-900 border-slate-800 hover:border-slate-600'
                          : 'bg-white border-[#e5e7eb] hover:border-[#d1d5db]'
                      }`}
                    >
                      {/* Thumbnail Stage */}
                      <div
                        style={{ height: thumbHeightPx }}
                        className={`relative w-full border-b overflow-hidden shrink-0 ${
                          darkMode
                            ? 'bg-slate-800 border-slate-800'
                            : 'bg-[#f8f9fb] border-[#e5e7eb]'
                        }`}
                      >
                        {asset.glbPath && asset.id !== 'sh-court' ? (
                          <GlbCardThumbnail
                            glbPath={asset.glbPath}
                            alt={asset.name}
                            darkMode={darkMode}
                            enableHoverScrub={true}
                            onOpenOrbit={() => handleInspectAsset(asset)}
                            onPreviewZoom={(url) =>
                              openMediaLightbox({
                                src: url,
                                title: asset.name,
                                subtitle: `${asset.version} · ${asset.purpose || '3D model'}`,
                              })
                            }
                          />
                        ) : asset.image ? (
                          <div className="relative w-full h-full">
                            <img
                              src={asset.image}
                              alt={asset.name}
                              className={`w-full h-full ${
                                isCutoutLike(asset)
                                  ? darkMode
                                    ? 'object-contain bg-slate-800/80 p-1.5'
                                    : 'object-contain bg-[#f8f9fb] p-1.5'
                                  : 'object-cover'
                              }`}
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openMediaLightbox({
                                  src: asset.image,
                                  title: asset.name,
                                  subtitle: `${asset.version} · ${asset.purpose || ''}`,
                                });
                              }}
                              onDoubleClick={(e) => e.stopPropagation()}
                              title={`Zoom preview of ${asset.name}`}
                              aria-label={`Zoom preview of ${asset.name}`}
                              className={`absolute bottom-1.5 left-1.5 p-1 rounded-md border opacity-0 group-hover:opacity-100 focus:opacity-100 shadow-2xs transition-opacity cursor-pointer ${
                                darkMode
                                  ? 'bg-slate-900/90 border-slate-700 text-slate-200 hover:bg-white hover:text-slate-900'
                                  : 'bg-white/90 border-[#e5e7eb] text-[#374151] hover:bg-[#111827] hover:text-white'
                              }`}
                            >
                              <ZoomIn className="w-3 h-3" />
                            </button>
                            {asset.glbPath && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleInspectAsset(asset);
                                }}
                                onDoubleClick={(e) => e.stopPropagation()}
                                title="Spin & mark up in 3D"
                                className={`absolute bottom-1.5 right-1.5 flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium shadow-2xs transition-colors cursor-pointer ${
                                  darkMode
                                    ? 'bg-slate-900/90 opacity-90 group-hover:opacity-100 hover:bg-white hover:text-slate-900 border-slate-700 text-slate-100'
                                    : 'bg-white/90 opacity-85 group-hover:opacity-100 hover:bg-[#111827] hover:text-white border-[#e5e7eb] text-[#111827]'
                                }`}
                              >
                                <RotateCw className="w-2.5 h-2.5" />
                                <span>3D Orbit</span>
                              </button>
                            )}
                          </div>
                        ) : null}

                        {/* Top-Left Multi-Select Checkbox + Shortlist Star */}
                        <div className="absolute top-2 left-2 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleAssetSelection(asset);
                            }}
                            onDoubleClick={(e) => e.stopPropagation()}
                            aria-label={
                              isSelected ? `Deselect ${asset.name}` : `Select ${asset.name}`
                            }
                            aria-pressed={isSelected}
                            title={
                              isSelected
                                ? 'Click to deselect from multi-select'
                                : 'Click to add to multi-select'
                            }
                            className={`w-4.5 h-4.5 rounded-[5px] border flex items-center justify-center transition-colors cursor-pointer ${
                              isSelected
                                ? darkMode
                                  ? 'bg-white border-white text-slate-900'
                                  : 'bg-[#111827] border-[#111827] text-white'
                                : darkMode
                                ? 'bg-slate-900/85 border-slate-600 text-transparent hover:border-slate-300'
                                : 'bg-white/90 border-[#d1d5db] text-transparent group-hover:border-[#6b7280] hover:border-[#111827]'
                            }`}
                          >
                            <Check className="w-3 h-3 stroke-[2.5]" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleShortlist(asset.id);
                            }}
                            onDoubleClick={(e) => e.stopPropagation()}
                            aria-label={
                              isStarred
                                ? `Remove ${asset.name} from shortlist`
                                : `Add ${asset.name} to shortlist`
                            }
                            aria-pressed={isStarred}
                            title={isStarred ? 'In Shortlist' : 'Add to Shortlist'}
                            className={`w-5 h-5 rounded-[5px] border flex items-center justify-center transition-opacity cursor-pointer ${
                              isStarred
                                ? 'opacity-100 bg-amber-500/90 border-amber-400 text-white'
                                : darkMode
                                ? 'opacity-0 group-hover:opacity-100 focus:opacity-100 bg-slate-900/85 border-slate-600 text-slate-300 hover:text-amber-300'
                                : 'opacity-0 group-hover:opacity-100 focus:opacity-100 bg-white/90 border-[#d1d5db] text-[#6b7280] hover:text-amber-500'
                            }`}
                          >
                            <Star className={`w-3 h-3 ${isStarred ? 'fill-white' : ''}`} />
                          </button>
                        </div>

                        {/* Top-Right Badges: Shared Modular (SM.) + Version Tag */}
                        <div className="absolute top-2 right-2 flex items-center gap-1">
                          {isModular && (
                            <span
                              title="Shared Modular reusable asset"
                              className="px-1.5 py-0.5 rounded bg-indigo-600/90 text-white text-[9.5px] font-bold tracking-tight"
                            >
                              SM.
                            </span>
                          )}
                          <span className="px-1.5 py-0.5 rounded bg-[#111827]/80 text-white text-[10px] font-medium tabular-nums">
                            {asset.version}
                          </span>
                        </div>
                      </div>

                      {/* Card Body: Clean Name, 1-line Purpose, Entity Dossier Signifier + Single Status Pill */}
                      <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <h3
                            className={`text-[12.5px] font-semibold leading-tight truncate ${
                              darkMode ? 'text-slate-100' : 'text-[#111827]'
                            }`}
                          >
                            {asset.name}
                          </h3>
                          <p
                            className={`text-[11px] leading-snug mt-0.5 line-clamp-1 ${
                              darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                            }`}
                          >
                            {asset.purpose}
                          </p>
                          <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                            {isCharacterEntity(asset) && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleInspectAsset(asset, !asset.glbPath);
                                }}
                                onDoubleClick={(e) => e.stopPropagation()}
                                title={`Open ${asset.name} all-in-one Dossier (Model, Animations, Sounds & Scene)`}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium transition-colors cursor-pointer ${
                                  darkMode
                                    ? 'bg-indigo-950/60 border-indigo-800/70 text-indigo-300 hover:bg-indigo-900/70 hover:text-white'
                                    : 'bg-indigo-50/80 border-indigo-200/80 text-indigo-700 hover:bg-indigo-100 hover:text-indigo-900'
                                }`}
                              >
                                <Sparkles className="w-2.5 h-2.5 shrink-0" />
                                <span>Model · Anim · Audio</span>
                              </button>
                            )}
                            {refCount > 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setWhereUsedAsset(asset);
                                }}
                                onDoubleClick={(e) => e.stopPropagation()}
                                title={`See ${refCount} places using ${asset.name}`}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium transition-colors cursor-pointer ${
                                  darkMode
                                    ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
                                    : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#4b5563] hover:border-[#9ca3af] hover:text-[#111827]'
                                }`}
                              >
                                <Link2 className="w-2.5 h-2.5 shrink-0" />
                                <span className="tabular-nums">Used in {refCount}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <div
                          className={`pt-1.5 border-t flex items-center justify-between gap-2 ${
                            darkMode ? 'border-slate-800' : 'border-[#f3f4f6]'
                          }`}
                        >
                          {renderOriginBadge(asset)}
                          {renderCardDot(asset)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Floating Bulk Actions Bar when >= 2 assets selected */}
            {selectedAssets.length >= 2 && (
              <div className="sticky bottom-2 z-30 flex justify-center pointer-events-none">
                <div
                  role="toolbar"
                  aria-label="Bulk asset actions"
                  className={`pointer-events-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border shadow-xl ${
                    darkMode
                      ? 'bg-slate-900/95 border-slate-700 text-slate-100'
                      : 'bg-[#111827] border-[#1f2937] text-white'
                  }`}
                >
                  <span className="px-2 py-0.5 rounded-md bg-white/15 text-[11.5px] font-semibold tabular-nums">
                    {selectedAssets.length} selected
                  </span>
                  <div className="w-px h-4 bg-white/15 mx-0.5" />
                  <button
                    type="button"
                    onClick={() => approveMultipleAssets(selectedAssets)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Approve All</span>
                  </button>
                  <button
                    type="button"
                    onClick={focusDirectionBox}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/12 hover:bg-white/20 text-white text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    <span>Queue Note for All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompareModalOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/12 hover:bg-white/20 text-white text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    <span>
                      {selectedAssets.length > 4 ? 'Compare First 4' : 'Compare Selected'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    aria-label="Clear selection"
                    title="Clear selection"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Resizable Docked Direction Box + Calm Dismissible Quick Tips */}
          {(selectedLabels.length > 0 || showQuickTips) && (
            <>
              <ResizeHandle
                side="left"
                width={directionWidth}
                minWidth={310}
                maxWidth={540}
                defaultSize={380}
                onResize={setDirectionWidth}
                darkMode={darkMode}
                ariaLabel="Resize direction panel"
              />
              <div
                ref={directionPanelRef}
                style={{ width: directionWidth }}
                className="shrink-0 flex flex-col gap-3 min-h-0 overflow-y-auto p-4 pl-2.5"
              >
                <FloatingPromptBox
                  key={primaryAssetId ?? activeGame}
                  selectedLabels={selectedLabels}
                  noteText={noteText}
                  onChangeNoteText={setNoteText}
                  attachments={attachments}
                  onAddAttachment={(att) => setAttachments((prev) => [...prev, att])}
                  onRemoveAttachment={(i) => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
                  inlineSegments={inlineSegments}
                  onChangeInlineSegments={handleChangeInlineSegments}
                  onOpenMarkup={
                    markupTargetAsset && onInspect3DModel
                      ? () => handleInspectAsset(markupTargetAsset, true)
                      : undefined
                  }
                  markupLabel={
                    markupTargetAsset?.glbPath
                      ? 'Open Dossier & Draw / Circle (3D)'
                      : 'Open Dossier & Draw / Circle'
                  }
                  onAddToQueue={handleAddQueue}
                  onSubmit={handleAddQueue}
                  canRevert={selectedAssets.some((a) => a.version !== 'v1' || Boolean(a.rawGlbPath))}
                  revertLabel="Revert to v1"
                  onRevert={handleRevert}
                  onClearSelection={() => setSelectedIds([])}
                  variant="docked"
                  darkMode={darkMode}
                  justQueuedMsg={justQueuedMsg}
                />

                {showQuickTips && (
                  <div
                    className={`rounded-xl border p-3 space-y-2 ${
                      darkMode
                        ? 'bg-slate-900/80 border-slate-800 text-slate-300'
                        : 'bg-white border-[#e5e7eb] text-[#4b5563]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`flex items-center gap-1.5 text-[12px] font-semibold ${
                          darkMode ? 'text-slate-100' : 'text-[#111827]'
                        }`}
                      >
                        <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Quick tips</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowQuickTips(false)}
                        aria-label="Dismiss quick tips"
                        className={`p-0.5 rounded cursor-pointer transition-colors ${
                          darkMode
                            ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                            : 'text-[#9ca3af] hover:text-[#111827] hover:bg-[#f3f4f6]'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[11.5px] leading-[1.55]">
                      {activeGame === 'space-hoops'
                        ? 'Press Space for Quick-Look, A to Approve, R to Request Change, ←/→ to step · Drag across the grid or Shift+Click to multi-select · Right-click any card for actions'
                        : 'Press Space for Quick-Look, A to Approve, R to Request Change, ←/→ to step · Drag across the grid or Shift+Click to multi-select · Right-click any card for actions'}
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Marquee Selection Overlay */}
      {marquee?.active && (
        <div
          className={`fixed pointer-events-none z-40 rounded-sm border ${
            darkMode
              ? 'border-indigo-400 bg-indigo-500/20'
              : 'border-indigo-600 bg-indigo-500/15'
          }`}
          style={{
            left: Math.min(marquee.startX, marquee.curX),
            top: Math.min(marquee.startY, marquee.curY),
            width: Math.abs(marquee.curX - marquee.startX),
            height: Math.abs(marquee.curY - marquee.startY),
          }}
        />
      )}

      {/* Quick-Look Modal (Space): HD image or Live InteractiveGlbStage with ←/→/A/R/Esc */}
      {quickLookAsset && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Quick-Look ${quickLookAsset.name}`}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-6"
          onClick={() => setQuickLookAssetId(null)}
        >
          <div
            className={`w-full max-w-4xl h-[78vh] max-h-[680px] rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
              darkMode
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-[#e5e7eb] text-[#111827]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div
              className={`px-4 py-3 border-b flex items-center justify-between gap-3 ${
                darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
              }`}
            >
              <div className="min-w-0 flex items-center gap-2.5 flex-wrap">
                <h3 className="text-[14px] font-semibold truncate">{quickLookAsset.name}</h3>
                <span className="px-1.5 py-0.5 rounded bg-[#111827]/85 text-white text-[10.5px] font-medium tabular-nums">
                  {quickLookAsset.version}
                </span>
                {isSharedModularAsset(quickLookAsset) && (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">
                    SM.
                  </span>
                )}
                {renderOriginBadge(quickLookAsset)}
                {renderCardDot(quickLookAsset)}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {quickLookAsset.glbPath && quickLookAsset.image && (
                  <button
                    type="button"
                    onClick={() => setQuickLookShow2D((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${
                      darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                        : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white'
                    }`}
                  >
                    {quickLookShow2D ? 'Switch to Live 3D' : 'Show 2D Shot'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setQuickLookAssetId(null)}
                  aria-label="Close Quick-Look"
                  className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                    darkMode
                      ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                      : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Stage */}
            <div
              className={`relative flex-1 min-h-0 p-4 flex items-center justify-center overflow-hidden ${
                darkMode ? 'bg-slate-950' : 'bg-[#f8f9fb]'
              }`}
            >
              {quickLookAsset.glbPath && !quickLookShow2D ? (
                <InteractiveGlbStage
                  glbPath={quickLookAsset.glbPath}
                  label={quickLookAsset.purpose || quickLookAsset.name}
                  darkMode={darkMode}
                />
              ) : quickLookAsset.image ? (
                <img
                  src={quickLookAsset.image}
                  alt={quickLookAsset.name}
                  className="max-h-full max-w-full object-contain rounded-lg select-none"
                />
              ) : (
                <div className="text-[12.5px] text-slate-400">No preview available</div>
              )}
            </div>

            {/* Footer Info + Triage Controls */}
            <div
              className={`px-4 py-3 border-t flex items-center justify-between gap-3 flex-wrap ${
                darkMode ? 'border-slate-800 bg-slate-900' : 'border-[#e5e7eb] bg-white'
              }`}
            >
              <div className="min-w-0 flex-1">
                <p
                  className={`text-[12px] truncate ${
                    darkMode ? 'text-slate-200' : 'text-[#111827]'
                  }`}
                >
                  {quickLookAsset.purpose || quickLookAsset.codexNote}
                </p>
                <p
                  className={`text-[11px] truncate ${
                    darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                  }`}
                >
                  {quickLookAsset.scaleNote || quickLookAsset.qaBadge} · Keys: ←/→ step · A approve · R request change · Esc close
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => stepSelection(-1, true)}
                  title="Previous asset (←)"
                  aria-label="Previous asset"
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                    darkMode
                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                      : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f3f4f6]'
                  }`}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-[11.5px] font-medium tabular-nums px-1 text-[#6b7280]">
                  {Math.max(1, filteredAssets.findIndex((a) => a.id === quickLookAsset.id) + 1)} /{' '}
                  {Math.max(1, filteredAssets.length)}
                </span>
                <button
                  type="button"
                  onClick={() => stepSelection(1, true)}
                  title="Next asset (→)"
                  aria-label="Next asset"
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                    darkMode
                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                      : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f3f4f6]'
                  }`}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => approveAsset(quickLookAsset)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[12px] font-medium transition-colors cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Approve (A)</span>
                </button>
                <button
                  type="button"
                  onClick={() => focusRequestChange(quickLookAsset)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                    darkMode
                      ? 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
                      : 'bg-white border-[#e5e7eb] text-[#111827] hover:bg-[#f3f4f6]'
                  }`}
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>Request Change (R)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = quickLookAsset;
                    setQuickLookAssetId(null);
                    handleInspectAsset(target, !target.glbPath);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                    darkMode
                      ? 'bg-white text-slate-900 hover:bg-slate-200'
                      : 'bg-[#111827] text-white hover:bg-[#1f2937]'
                  }`}
                >
                  {quickLookAsset.glbPath ? (
                    <>
                      <Box className="w-3.5 h-3.5" />
                      <span>Open 3D Dossier</span>
                    </>
                  ) : (
                    <>
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Open Markup</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upgraded Real-Scale Multi-Asset Compare Modal (2–4 selected items) */}
      {compareModalOpen && selectedAssets.length >= 2 && (() => {
        const compareList = selectedAssets.slice(0, 4);
        const hasAnyGlb = compareList.some((a) => Boolean(a.glbPath) && a.id !== 'sh-court');
        const hasAny2D = compareList.some((a) => !a.glbPath || a.id === 'sh-court');
        const silhouetteFilter = compareSilhouette
          ? compareSilhouetteLightBg
            ? 'brightness(0)'
            : 'brightness(0) invert(1)'
          : undefined;

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Side-by-side scale compare"
            className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-6"
            onClick={() => setCompareModalOpen(false)}
          >
            <div
              className={`w-full max-w-5xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
                darkMode
                  ? 'bg-slate-900 border-slate-700 text-slate-100'
                  : 'bg-white border-[#e5e7eb] text-[#111827]'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div
                className={`px-4 py-3 border-b flex items-center justify-between gap-3 flex-wrap ${
                  darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
                }`}
              >
                <div>
                  <h3 className="text-[14px] font-semibold">
                    Side-by-side scale compare ({compareList.length})
                  </h3>
                  <p className="text-[11.5px] text-[#6b7280]">
                    Check proportions, silhouette readability, and style consistency on one baseline.
                  </p>
                </div>

                {/* Compare Mode Toggles: Live 3D Sync, 1.7m Human Ruler, Silhouette Check */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setCompareLive3DSync((v) => !v)}
                    aria-pressed={compareLive3DSync}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${
                      compareLive3DSync
                        ? darkMode
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-[#111827] border-[#111827] text-white'
                        : darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                        : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f3f4f6]'
                    }`}
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>{hasAnyGlb ? 'Live 3D Sync' : 'Synced Zoom & Pan'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCompareShowRuler((v) => !v)}
                    aria-pressed={compareShowRuler}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${
                      compareShowRuler
                        ? darkMode
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-[#111827] border-[#111827] text-white'
                        : darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                        : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f3f4f6]'
                    }`}
                  >
                    <Ruler className="w-3.5 h-3.5" />
                    <span>1.7m Human Ruler</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCompareSilhouette((v) => !v)}
                    aria-pressed={compareSilhouette}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${
                      compareSilhouette
                        ? darkMode
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-[#111827] border-[#111827] text-white'
                        : darkMode
                        ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                        : 'bg-white border-[#e5e7eb] text-[#374151] hover:bg-[#f3f4f6]'
                    }`}
                  >
                    <Contrast className="w-3.5 h-3.5" />
                    <span>Silhouette Check</span>
                  </button>

                  {compareSilhouette && (
                    <button
                      type="button"
                      onClick={() => setCompareSilhouetteLightBg((v) => !v)}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                        darkMode
                          ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                          : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151] hover:bg-white'
                      }`}
                    >
                      {compareSilhouetteLightBg ? 'Light Bg' : 'Dark Bg'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setCompareModalOpen(false)}
                    aria-label="Close scale comparison"
                    className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                      darkMode
                        ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                        : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Synced Controls Sub-bar (when Live 3D Sync / Synced Zoom & Pan is enabled) */}
              {compareLive3DSync && (
                <div
                  className={`px-4 py-2 border-b flex items-center justify-between gap-4 flex-wrap text-[11.5px] ${
                    darkMode
                      ? 'bg-slate-950/70 border-slate-800 text-slate-200'
                      : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#374151]'
                  }`}
                >
                  {hasAnyGlb && (
                    <div className="flex items-center gap-3 flex-wrap">
                      <label className="inline-flex items-center gap-2">
                        <span className="font-medium whitespace-nowrap">Synced 360° Angle</span>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          value={compareSyncYawDeg}
                          onChange={(e) => setCompareSyncYawDeg(Number(e.target.value))}
                          className={`w-36 cursor-pointer ${
                            darkMode ? 'accent-indigo-400' : 'accent-[#111827]'
                          }`}
                        />
                        <span className="tabular-nums w-10 text-right">{compareSyncYawDeg}°</span>
                      </label>
                      <div className="inline-flex items-center gap-1">
                        {(['front', 'side', 'game', 'orbit'] as const).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setCompareSyncPreset(preset)}
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                              compareSyncPreset === preset
                                ? darkMode
                                  ? 'bg-white border-white text-slate-900'
                                  : 'bg-[#111827] border-[#111827] text-white'
                                : darkMode
                                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                                : 'bg-white border-[#e5e7eb] text-[#4b5563] hover:bg-[#f3f4f6]'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {hasAny2D && (
                    <div className="flex items-center gap-3 flex-wrap">
                      <label className="inline-flex items-center gap-2">
                        <span className="font-medium whitespace-nowrap">Synced 2D Zoom</span>
                        <input
                          type="range"
                          min={100}
                          max={250}
                          value={Math.round(compareZoom * 100)}
                          onChange={(e) => setCompareZoom(Number(e.target.value) / 100)}
                          className={`w-28 cursor-pointer ${
                            darkMode ? 'accent-indigo-400' : 'accent-[#111827]'
                          }`}
                        />
                        <span className="tabular-nums w-10 text-right">
                          {Math.round(compareZoom * 100)}%
                        </span>
                      </label>
                      <span className="text-[11px] opacity-75">Drag any 2D pane to pan together</span>
                      {(compareZoom !== 1 || comparePan.x !== 0 || comparePan.y !== 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            setCompareZoom(1);
                            setComparePan({ x: 0, y: 0 });
                          }}
                          className="underline font-medium cursor-pointer"
                        >
                          Reset view
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Compare Grid */}
              <div className="p-4">
                <div
                  className={`grid gap-3 ${
                    compareList.length === 2
                      ? 'grid-cols-2'
                      : compareList.length === 3
                      ? 'grid-cols-3'
                      : 'grid-cols-4'
                  }`}
                >
                  {compareList.map((asset) => {
                    const isGlbItem = Boolean(asset.glbPath) && asset.id !== 'sh-court';
                    const stageBgCls = compareSilhouette
                      ? compareSilhouetteLightBg
                        ? 'bg-slate-100'
                        : 'bg-slate-950'
                      : darkMode
                      ? 'bg-slate-950'
                      : 'bg-[#f8f9fb]';

                    return (
                      <div
                        key={asset.id}
                        className={`group rounded-xl border overflow-hidden flex flex-col ${
                          darkMode
                            ? 'bg-slate-950 border-slate-800'
                            : 'bg-[#f8f9fb] border-[#e5e7eb]'
                        }`}
                      >
                        <div
                          onMouseDown={
                            !isGlbItem && compareLive3DSync
                              ? (e) => {
                                  if ((e.target as HTMLElement).closest('button')) return;
                                  e.preventDefault();
                                  const startX = e.clientX;
                                  const startY = e.clientY;
                                  const origPan = { ...comparePan };
                                  const onMove = (ev: MouseEvent) => {
                                    setComparePan({
                                      x: origPan.x + (ev.clientX - startX),
                                      y: origPan.y + (ev.clientY - startY),
                                    });
                                  };
                                  const onUp = () => {
                                    window.removeEventListener('mousemove', onMove);
                                    window.removeEventListener('mouseup', onUp);
                                  };
                                  window.addEventListener('mousemove', onMove);
                                  window.addEventListener('mouseup', onUp);
                                }
                              : undefined
                          }
                          className={`relative h-[250px] flex items-end justify-center p-3 border-b border-dashed overflow-hidden ${stageBgCls} ${
                            darkMode ? 'border-slate-700' : 'border-[#cbd5e1]'
                          } ${!isGlbItem && compareLive3DSync ? 'cursor-grab active:cursor-grabbing' : ''}`}
                        >
                          {isGlbItem && compareLive3DSync && asset.glbPath ? (
                            <div
                              className="w-full h-full"
                              style={silhouetteFilter ? { filter: silhouetteFilter } : undefined}
                            >
                              <InteractiveGlbStage
                                glbPath={asset.glbPath}
                                hideHud={true}
                                darkMode={darkMode}
                                cameraPreset={compareSyncPreset}
                                rotYOffset={(compareSyncYawDeg * Math.PI) / 180}
                              />
                            </div>
                          ) : isGlbItem && asset.glbPath ? (
                            <GlbCardThumbnail
                              glbPath={asset.glbPath}
                              alt={asset.name}
                              hideOrbitBtn={true}
                              darkMode={darkMode}
                              silhouetteFilter={silhouetteFilter}
                              onOpenOrbit={() => {
                                setCompareModalOpen(false);
                                handleInspectAsset(asset);
                              }}
                              onPreviewZoom={(url) =>
                                openMediaLightbox({
                                  src: url,
                                  title: asset.name,
                                  subtitle: `${asset.version} · ${asset.scaleNote || asset.purpose || ''}`,
                                })
                              }
                            />
                          ) : asset.image ? (
                            <>
                              <img
                                src={asset.image}
                                alt={asset.name}
                                draggable={false}
                                onClick={
                                  !compareLive3DSync
                                    ? () =>
                                        openMediaLightbox({
                                          src: asset.image,
                                          title: asset.name,
                                          subtitle: `${asset.version} · ${asset.scaleNote || asset.purpose || ''}`,
                                        })
                                    : undefined
                                }
                                style={{
                                  transform: compareLive3DSync
                                    ? `translate(${comparePan.x}px, ${comparePan.y}px) scale(${compareZoom})`
                                    : undefined,
                                  filter: silhouetteFilter,
                                }}
                                className={`max-h-full max-w-full object-contain select-none transition-transform duration-75 ${
                                  compareLive3DSync ? '' : 'cursor-zoom-in'
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  openMediaLightbox({
                                    src: asset.image,
                                    title: asset.name,
                                    subtitle: `${asset.version} · ${asset.scaleNote || asset.purpose || ''}`,
                                  })
                                }
                                title={`Zoom preview of ${asset.name}`}
                                aria-label={`Zoom preview of ${asset.name}`}
                                className={`absolute bottom-2 left-2 p-1 rounded-md border opacity-0 group-hover:opacity-100 focus:opacity-100 shadow-2xs transition-opacity cursor-pointer ${
                                  darkMode
                                    ? 'bg-slate-900/90 border-slate-700 text-slate-200 hover:bg-white hover:text-slate-900'
                                    : 'bg-white/90 border-[#e5e7eb] text-[#374151] hover:bg-[#111827] hover:text-white'
                                }`}
                              >
                                <ZoomIn className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : null}

                          {/* 1.7m Human Ruler Scale Overlay */}
                          {compareShowRuler && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-y-3 left-2 flex items-end gap-1.5 z-10"
                            >
                              <div className="relative h-[76%] w-px bg-amber-500/90 flex flex-col justify-between">
                                <span className="absolute -top-0.5 left-1.5 px-1 py-0.2 rounded bg-amber-500 text-slate-950 text-[9px] font-bold tabular-nums whitespace-nowrap">
                                  1.7m
                                </span>
                                <span className="w-2 h-px bg-amber-500" />
                                <span className="relative w-1.5 h-px bg-amber-500/80">
                                  <span className="absolute left-2 -top-1.5 text-[8.5px] font-semibold tabular-nums text-amber-500">
                                    0.85m
                                  </span>
                                </span>
                                <span className="w-2 h-px bg-amber-500" />
                              </div>
                              {/* Minimal human reference silhouette */}
                              <svg
                                viewBox="0 0 24 64"
                                className="h-[76%] w-4 text-amber-500/45 shrink-0"
                                fill="currentColor"
                              >
                                <circle cx="12" cy="7" r="5" />
                                <rect x="7" y="14" width="10" height="22" rx="4" />
                                <rect x="7" y="36" width="4" height="26" rx="2" />
                                <rect x="13" y="36" width="4" height="26" rx="2" />
                              </svg>
                            </div>
                          )}

                          <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-[#111827]/80 text-white text-[10px] font-medium tabular-nums">
                            {asset.version}
                          </span>
                        </div>

                        <div
                          className={`p-3 space-y-1.5 ${
                            darkMode ? 'bg-slate-900 text-slate-100' : 'bg-white text-[#111827]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12.5px] font-semibold truncate">{asset.name}</span>
                            {renderCardDot(asset)}
                          </div>
                          <div className="flex items-center gap-1.5">
                            {renderOriginBadge(asset)}
                            {isSharedModularAsset(asset) && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-600/90 text-white text-[9.5px] font-bold">
                                SM.
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-[11px] line-clamp-1 ${
                              darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                            }`}
                          >
                            {asset.scaleNote || asset.purpose}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setCompareModalOpen(false);
                              handleInspectAsset(asset, !asset.glbPath);
                            }}
                            className={`inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer pt-0.5 ${
                              darkMode ? 'text-slate-200' : 'text-[#111827]'
                            }`}
                          >
                            {asset.glbPath ? (
                              <>
                                <RotateCw className="w-3 h-3" />
                                <span>Open 3D view</span>
                              </>
                            ) : (
                              <>
                                <Pencil className="w-3 h-3" />
                                <span>Open Markup</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Fallback 3D Orbit Modal (only used if parent didn't pass onInspect3DModel) */}
      {orbitModalAsset?.glbPath && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`3D Viewer ${orbitModalAsset.name}`}
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-6"
          onClick={() => setOrbitModalAsset(null)}
        >
          <div
            className={`w-full max-w-3xl h-[520px] rounded-xl border shadow-2xl overflow-hidden flex flex-col ${
              darkMode
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-[#e5e7eb] text-[#111827]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`px-4 py-2.5 border-b flex items-center justify-between ${
                darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
              }`}
            >
              <div>
                <h3 className="text-[13.5px] font-semibold">
                  {orbitModalAsset.name} ({orbitModalAsset.version})
                </h3>
                <p
                  className={`text-[11.5px] ${darkMode ? 'text-slate-400' : 'text-[#6b7280]'}`}
                >
                  {orbitModalAsset.purpose}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOrbitModalAsset(null)}
                aria-label="Close 3D viewer"
                className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                  darkMode
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                    : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 p-3">
              <InteractiveGlbStage
                glbPath={orbitModalAsset.glbPath}
                label={orbitModalAsset.purpose || orbitModalAsset.name}
                darkMode={darkMode}
              />
            </div>
          </div>
        </div>
      )}

      {/* Visual "Where Used" Reference Viewer Modal */}
      {whereUsedAsset && (() => {
        const refs = getAssetReferences(whereUsedAsset);
        const sections = [
          {
            title: 'Scenes & Zones',
            items: refs.scenes.map((z) => ({
              id: z.id,
              label: z.label,
              sub: z.isCurrentScene ? 'Current scene' : 'Game scene',
            })),
          },
          {
            title: 'Game Bible Docs',
            items: refs.bibleDocs.map((d) => ({
              id: d.id,
              label: d.title,
              sub: `${d.category} · ${d.origin}`,
            })),
          },
          {
            title: 'Tasks',
            items: refs.tasks.map((t) => ({
              id: t.id,
              label: t.title,
              sub: t.statusBadge || t.column,
            })),
          },
          {
            title: 'Linked Animations',
            items: refs.linkedAnims.map((a) => ({ id: a.id, label: a.label, sub: a.cue || 'Animation clip' })),
          },
          {
            title: 'Linked Sounds',
            items: [
              ...refs.linkedSounds.map((s) => ({ id: s.id, label: s.label, sub: s.whereUsed || s.kind })),
              ...refs.sounds.map((s) => ({ id: s.id, label: s.name, sub: s.whereUsed || s.category })),
            ],
          },
        ].filter((sec) => sec.items.length > 0);

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Where ${whereUsedAsset.name} is used`}
            className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-6"
            onClick={() => setWhereUsedAsset(null)}
          >
            <div
              className={`w-full max-w-lg rounded-xl border shadow-2xl overflow-hidden flex flex-col max-h-[80vh] ${
                darkMode
                  ? 'bg-slate-900 border-slate-700 text-slate-100'
                  : 'bg-white border-[#e5e7eb] text-[#111827]'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                  darkMode ? 'border-slate-800' : 'border-[#e5e7eb]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Link2 className="w-4 h-4 text-indigo-500 shrink-0" />
                    <h3 className="text-[13.5px] font-semibold truncate">
                      Where “{whereUsedAsset.name}” is used
                    </h3>
                  </div>
                  <p className={`text-[11px] mt-0.5 ${darkMode ? 'text-slate-400' : 'text-[#6b7280]'}`}>
                    {refs.total} reference{refs.total === 1 ? '' : 's'} across this game project
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWhereUsedAsset(null)}
                  aria-label="Close Where Used dialog"
                  className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                    darkMode
                      ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                      : 'text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6]'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 overflow-y-auto space-y-3">
                {sections.length === 0 ? (
                  <div
                    className={`rounded-lg border border-dashed p-5 text-center text-[12px] ${
                      darkMode ? 'border-slate-700 text-slate-400' : 'border-[#d1d5db] text-[#6b7280]'
                    }`}
                  >
                    Not linked to a specific scene, doc, or sound yet.
                  </div>
                ) : (
                  sections.map((sec) => (
                    <div key={sec.title} className="space-y-1.5">
                      <div
                        className={`text-[10.5px] font-semibold uppercase tracking-wide ${
                          darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                        }`}
                      >
                        {sec.title} ({sec.items.length})
                      </div>
                      <div className="space-y-1">
                        {sec.items.map((refItem) => (
                          <div
                            key={refItem.id}
                            className={`px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 text-[12px] ${
                              darkMode
                                ? 'bg-slate-800/70 border-slate-700/80 text-slate-200'
                                : 'bg-[#f8f9fb] border-[#e5e7eb] text-[#111827]'
                            }`}
                          >
                            <span className="font-medium truncate">{refItem.label}</span>
                            <span
                              className={`text-[11px] truncate max-w-[45%] ${
                                darkMode ? 'text-slate-400' : 'text-[#6b7280]'
                              }`}
                            >
                              {refItem.sub}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div
                className={`px-4 py-2.5 border-t flex items-center justify-between gap-2 ${
                  darkMode ? 'border-slate-800 bg-slate-900/70' : 'border-[#e5e7eb] bg-[#f8f9fb]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onAddToReviewQueue({
                      targetId: whereUsedAsset.id,
                      targetName: whereUsedAsset.name,
                      tab: 'gallery',
                      note: `Update ${whereUsedAsset.name} consistently across all ${refs.total} places where it appears.`,
                      attachments: whereUsedAsset.image
                        ? [{ name: `${whereUsedAsset.id}.webp`, previewUrl: whereUsedAsset.image }]
                        : [],
                      action: 'request-change',
                    });
                    setWhereUsedAsset(null);
                    setJustQueuedMsg(`Queued cross-scene check for ${whereUsedAsset.name}`);
                    setTimeout(() => setJustQueuedMsg(null), 1800);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11.5px] font-medium transition-colors cursor-pointer"
                >
                  Queue update across all places
                </button>
                <button
                  type="button"
                  onClick={() => setWhereUsedAsset(null)}
                  className={`px-3 py-1.5 rounded-lg border text-[11.5px] font-medium cursor-pointer transition-colors ${
                    darkMode
                      ? 'border-slate-700 text-slate-200 hover:bg-slate-800'
                      : 'border-[#d1d5db] text-[#374151] hover:bg-white'
                  }`}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 2D -> Pixel Art & 3D Relief (.glb) Local Converter */}
      <PixelReliefModal
        open={pixelReliefOpen}
        onClose={() => setPixelReliefOpen(false)}
        initialImageUrl={
          selectedAssets[0]?.image ??
          dataset.galleryAssets.find((a) => a.gameId === activeGame && a.image)?.image
        }
        initialName={selectedAssets[0]?.name ?? activeProject.name}
        darkMode={darkMode}
      />

      {/* Right-Click Context Menu for Asset Cards */}
      <StudioContextMenu
        open={ctxMenu.open}
        x={ctxMenu.x}
        y={ctxMenu.y}
        items={contextMenuItems}
        onClose={closeCtxMenu}
        darkMode={darkMode}
        title={ctxMenu.target?.name}
      />
    </div>
  );
};
