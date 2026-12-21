import type {
  CanvasEdgeData,
  CanvasNodeData,
  CanvasZoneBookmark,
  FloatingPromptState,
  GalleryAssetItem,
  GameId,
  GameProjectMeta,
  GameZoneMeta,
  InlinePromptSegment,
  KanbanTask,
  ManifestCategory,
  OfficeWorker,
  SoundAssetItem,
  StorybookSection,
  StudioSimulationDataset,
} from '../types/studio';
import type { ReviewQueueAction } from '../types/studio';

export interface ReviewQueueItem {
  itemId: string;
  targetId?: string;
  targetName: string;
  tab:
    | 'canvas'
    | 'bible'
    | 'gallery'
    | '3d-inspect'
    | 'ui-hud'
    | 'systems'
    | 'anim-mocap'
    | 'kanban'
    | 'sounds';
  note: string;
  attachments: { name: string; previewUrl?: string }[];
  action: ReviewQueueAction;
  createdAt: string;
  versionFrom?: string;
  versionTo?: string;
}

export interface ActiveBatchItem {
  id: string;
  gameId: GameId;
  title: string;
  status: 'in_progress' | 'ready' | 'needs_look';
  workerName: string;
  linkedTaskId?: string;
  updatedAgo: string;
}

export interface SentQueueRecord {
  id: string;
  gameId: GameId;
  revision: number;
  sentAt: string;
  itemCount: number;
  summary: string;
}

export interface NormalizedStudioDataset extends StudioSimulationDataset {
  manifestCategories: ManifestCategory[];
  gameZones: GameZoneMeta[];
  canvasZones: CanvasZoneBookmark[];
  sounds: SoundAssetItem[];
  floatingPromptExample: Record<GameId, FloatingPromptState>;
  inlinePromptExamples: Record<string, InlinePromptSegment[]>;
}

// Safely import Juanca's studioData.ts if present without breaking tsc/vite when absent
const dataModules = import.meta.glob('../data/studioData.ts', {
  eager: true,
}) as Record<string, Record<string, unknown>>;

function isDatasetLike(val: unknown): val is StudioSimulationDataset {
  if (!val || typeof val !== 'object') return false;
  const obj = val as Record<string, unknown>;
  return (
    Array.isArray(obj.projects) &&
    Array.isArray(obj.galleryAssets) &&
    Array.isArray(obj.tasks)
  );
}

function loadRawDataset(): StudioSimulationDataset {
  const mod = Object.values(dataModules)[0];
  if (mod) {
    const preferredKeys = [
      'studioDataset',
      'STUDIO_DATA',
      'studioData',
      'STUDIO_SIMULATION_DATA',
      'studioSimulationData',
      'default',
    ];
    for (const key of preferredKeys) {
      if (isDatasetLike(mod[key])) {
        return mod[key] as StudioSimulationDataset;
      }
    }
    for (const val of Object.values(mod)) {
      if (isDatasetLike(val)) {
        return val;
      }
    }
  }
  return FALLBACK_DATASET;
}

function inferCategoryId(asset: GalleryAssetItem): string {
  const cat = (asset.category || '').toLowerCase();
  if (asset.gameId === 'last-lantern') {
    if (cat.includes('char') || cat.includes('cast') || cat.includes('hero') || cat.includes('enem')) {
      return 'characters';
    }
    if (cat.includes('tower')) {
      return 'towers';
    }
    if (cat.includes('map') || cat.includes('biome') || cat.includes('level') || cat.includes('grade')) {
      return 'maps';
    }
    return asset.category || 'characters';
  } else {
    if (cat.includes('baller') || cat.includes('rival') || cat.includes('char') || cat.includes('mech') || cat.includes('guard')) {
      return 'ballers';
    }
    if (cat.includes('court') || cat.includes('arena') || cat.includes('env')) {
      return 'courts';
    }
    if (cat.includes('hoop') || cat.includes('ball') || cat.includes('prop')) {
      return 'props';
    }
    return asset.category || 'ballers';
  }
}

function inferSubcategory(asset: GalleryAssetItem, normalizedCat: string): string {
  if (asset.subcategory) return asset.subcategory;
  const nameLower = `${asset.name} ${asset.version} ${asset.qaBadge}`.toLowerCase();
  if (asset.gameId === 'last-lantern') {
    if (normalizedCat === 'characters') {
      if (nameLower.includes('strawjack') || nameLower.includes('enemy') || nameLower.includes('boss')) {
        return 'Enemies';
      }
      return 'Heroes';
    }
    if (normalizedCat === 'towers') {
      if (nameLower.includes('unique') || nameLower.includes('biome')) return 'Biome Unique';
      return 'Core Tiers';
    }
    if (normalizedCat === 'maps') {
      if (nameLower.includes('marigold') || nameLower.includes('mire') || nameLower.includes('frost')) {
        return 'Biomes';
      }
      return 'Level 1';
    }
  } else {
    if (normalizedCat === 'ballers') {
      if (nameLower.includes('raw') || nameLower.includes('v1')) return 'Raw v1';
      return 'Rigged v2';
    }
    if (normalizedCat === 'courts') return 'Arenas';
    if (normalizedCat === 'props') return 'Props';
  }
  return 'Core';
}

function inferFreshness(asset: GalleryAssetItem): 'up_to_date' | 'updating' | 'outdated' {
  if (asset.freshness) return asset.freshness;
  if (asset.status === 'approved') return 'up_to_date';
  if (asset.status === 'iterating') return 'updating';
  return 'outdated';
}

function inferPurpose(asset: GalleryAssetItem): string {
  if (asset.purpose) return asset.purpose;
  const text = asset.codexNote || asset.lastPrompt || '';
  if (text.length > 0) {
    const firstSentence = text.split(/[.!—]/)[0]?.trim();
    if (firstSentence && firstSentence.length <= 74) return firstSentence;
    return `${text.slice(0, 68).trim()}…`;
  }
  return asset.glbPath ? 'Interactive 3D game-ready mesh' : 'Painted 2.5D studio game asset';
}

function inferSource(asset: GalleryAssetItem): 'existing' | 'streamer' | 'ai' {
  if (asset.source) return asset.source;
  const v = (asset.version || '').toLowerCase();
  if (v.includes('v1') && asset.status === 'approved') return 'existing';
  return asset.status === 'needs_look' ? 'ai' : 'streamer';
}

function deriveCategories(
  rawCategories: ManifestCategory[] | undefined,
  assets: GalleryAssetItem[]
): ManifestCategory[] {
  if (rawCategories && rawCategories.length > 0) {
    const hasLantern = rawCategories.some((c) => c.gameId === 'last-lantern' && c.tab === 'gallery');
    const hasHoops = rawCategories.some((c) => c.gameId === 'space-hoops' && c.tab === 'gallery');
    if (hasLantern && hasHoops) return rawCategories;
  }

  const lanternAssets = assets.filter((a) => a.gameId === 'last-lantern');
  const hoopsAssets = assets.filter((a) => a.gameId === 'space-hoops');

  const uniqueSubs = (list: GalleryAssetItem[], catId: string, fallback: string[]) => {
    const set = new Set<string>();
    list.filter((a) => a.category === catId).forEach((a) => {
      if (a.subcategory) set.add(a.subcategory);
    });
    return set.size > 0 ? Array.from(set) : fallback;
  };

  return [
    {
      id: 'characters',
      gameId: 'last-lantern',
      label: 'Characters & Cast',
      tab: 'gallery',
      subcategories: uniqueSubs(lanternAssets, 'characters', ['Heroes', 'Enemies']),
    },
    {
      id: 'towers',
      gameId: 'last-lantern',
      label: 'Towers',
      tab: 'gallery',
      subcategories: uniqueSubs(lanternAssets, 'towers', ['Core Tiers', 'Biome Unique']),
    },
    {
      id: 'maps',
      gameId: 'last-lantern',
      label: 'Maps & Biomes',
      tab: 'gallery',
      subcategories: uniqueSubs(lanternAssets, 'maps', ['Level 1', 'Biomes']),
    },
    {
      id: 'ballers',
      gameId: 'space-hoops',
      label: 'Ballers & Rivals',
      tab: 'gallery',
      subcategories: uniqueSubs(hoopsAssets, 'ballers', ['Rigged v2', 'Raw v1']),
    },
    {
      id: 'courts',
      gameId: 'space-hoops',
      label: 'Courts & Arenas',
      tab: 'gallery',
      subcategories: uniqueSubs(hoopsAssets, 'courts', ['Arenas']),
    },
    {
      id: 'props',
      gameId: 'space-hoops',
      label: 'Hoops & Balls',
      tab: 'gallery',
      subcategories: uniqueSubs(hoopsAssets, 'props', ['Props']),
    },
  ];
}

function deriveCanvasZones(
  rawZones: CanvasZoneBookmark[] | undefined,
  nodes: CanvasNodeData[]
): CanvasZoneBookmark[] {
  if (rawZones && rawZones.length > 0) return rawZones;

  const openMarksCount = nodes.filter((n) => Boolean(n.redCircle)).length || 2;
  const sketchNode = nodes.find((n) => n.kind === 'sketch_to_world');
  const rosterNode = nodes.find((n) => n.kind === 'roster_strip');
  const firstPrompt = nodes.find((n) => n.kind === 'human_prompt');

  return [
    {
      id: 'zone-pitch',
      label: '1. Pitch & Mood',
      x: firstPrompt ? Math.max(0, firstPrompt.x - 30) : 20,
      y: firstPrompt ? Math.max(0, firstPrompt.y - 24) : 16,
      openMarks: 1,
    },
    {
      id: 'zone-cast',
      label: '2. Cast & Towers',
      x: rosterNode ? Math.max(0, rosterNode.x - 40) : 520,
      y: rosterNode ? Math.max(0, rosterNode.y - 24) : 16,
      openMarks: Math.max(0, openMarksCount - 1),
    },
    {
      id: 'zone-level1',
      label: '3. Level 1 Sketch → World',
      x: sketchNode ? Math.max(0, sketchNode.x - 40) : 440,
      y: sketchNode ? Math.max(0, sketchNode.y - 30) : 330,
      openMarks: 1,
    },
  ];
}

function deriveSounds(rawSounds: SoundAssetItem[] | undefined): SoundAssetItem[] {
  if (rawSounds && rawSounds.length > 0) return rawSounds;
  return DEFAULT_SOUNDS;
}

function deriveFloatingExamples(
  rawExamples: Record<GameId, FloatingPromptState> | undefined,
  assets: GalleryAssetItem[]
): Record<GameId, FloatingPromptState> {
  if (rawExamples?.['last-lantern'] && rawExamples?.['space-hoops']) {
    return rawExamples;
  }

  const lanternAssets = assets.filter((a) => a.gameId === 'last-lantern');
  const strawjack =
    lanternAssets.find((a) => a.id.includes('straw') || a.name.toLowerCase().includes('straw')) ||
    lanternAssets[0];
  const archer =
    lanternAssets.find(
      (a) => a.id !== strawjack?.id && (a.id.includes('archer') || a.name.toLowerCase().includes('archer'))
    ) || lanternAssets[1];

  const hoopsAssets = assets.filter((a) => a.gameId === 'space-hoops');
  const mech =
    hoopsAssets.find((a) => a.glbPath?.includes('mech.glb') || a.name.toLowerCase().includes('mech')) ||
    hoopsAssets[0];

  const lanternSelected = [strawjack, archer].filter(Boolean) as GalleryAssetItem[];

  return {
    'last-lantern': rawExamples?.['last-lantern'] ?? {
      targetItemIds: lanternSelected.map((a) => a.id),
      targetLabel:
        lanternSelected.length === 2
          ? `2 selected: ${lanternSelected[0].name}, ${lanternSelected[1].name}`
          : lanternSelected[0]?.name || 'Strawjack Enemy (v2)',
      noteText:
        'Remodel the cloak fabric & lantern trim using these refs — no shiny plastic, keep the warm glow readable against dark grass.',
      attachedRefImage: '/assets/last-lantern/concept-keyframe.webp',
      attachedRefName: 'emberfall-mood-ref.webp',
      canRevert: true,
      revertLabel: 'Revert v2 → v1',
    },
    'space-hoops': rawExamples?.['space-hoops'] ?? {
      targetItemIds: mech ? [mech.id] : [],
      targetLabel: mech ? `${mech.name} (${mech.version})` : 'Mech #21 (v2)',
      noteText:
        'Tighten the shoulder armor plating using this turnaround ref — matte scuffed titanium, zero glossy plastic highlights under stadium lights.',
      attachedRefImage: '/assets/space-hoops/mech-views.webp',
      attachedRefName: 'mech-turnaround-ref.webp',
      canRevert: true,
      revertLabel: 'Revert v2 → v1',
    },
  };
}

function deriveGameZones(rawZones: GameZoneMeta[] | undefined): GameZoneMeta[] {
  const hasLantern = rawZones?.some((z) => z.gameId === 'last-lantern');
  const hasHoops = rawZones?.some((z) => z.gameId === 'space-hoops');
  if (rawZones && hasLantern && hasHoops) {
    return rawZones;
  }

  const defaults: GameZoneMeta[] = [
    {
      id: 'zone-marigold-vale',
      gameId: 'last-lantern',
      label: 'Marigold Vale',
      isCurrentScene: true,
    },
    {
      id: 'zone-emberfall-pass',
      gameId: 'last-lantern',
      label: 'Emberfall Pass',
    },
    {
      id: 'zone-frostspire',
      gameId: 'last-lantern',
      label: 'Frostspire Summit',
    },
    {
      id: 'zone-cargo-bay',
      gameId: 'space-hoops',
      label: 'Cargo Bay Court',
      isCurrentScene: true,
    },
    {
      id: 'zone-rig-bay',
      gameId: 'space-hoops',
      label: 'Rig & Backup Bay',
    },
  ];

  if (!rawZones || rawZones.length === 0) return defaults;
  return [
    ...rawZones,
    ...defaults.filter((d) => !rawZones.some((r) => r.gameId === d.gameId)),
  ];
}

function inferAssetZoneIds(asset: GalleryAssetItem, gameZones: GameZoneMeta[]): string[] {
  if (asset.zoneIds && asset.zoneIds.length > 0) return asset.zoneIds;

  const zonesForGame = gameZones.filter((z) => z.gameId === asset.gameId);
  if (zonesForGame.length === 0) return [];

  const currentZone = zonesForGame.find((z) => z.isCurrentScene) ?? zonesForGame[0];
  const findByKeyword = (kw: string) =>
    zonesForGame.find((z) => z.label.toLowerCase().includes(kw) || z.id.toLowerCase().includes(kw));

  const text = `${asset.id} ${asset.name} ${asset.purpose || ''} ${asset.subcategory || ''}`.toLowerCase();
  const matched = new Set<string>();

  if (asset.gameId === 'last-lantern') {
    const marigold = findByKeyword('marigold') ?? currentZone;
    const emberfall = findByKeyword('emberfall') ?? zonesForGame[1] ?? currentZone;
    const frost = findByKeyword('frost') ?? zonesForGame[2] ?? currentZone;

    if (text.includes('marigold') || text.includes('strawjack')) {
      matched.add(marigold.id);
    }
    if (
      text.includes('emberfall') ||
      text.includes('level 1') ||
      text.includes('level1') ||
      text.includes('tower') ||
      text.includes('archer')
    ) {
      matched.add(emberfall.id);
    }
    if (text.includes('cast') || text.includes('hero') || text.includes('archer') || text.includes('tower')) {
      matched.add(marigold.id);
    }
    if (text.includes('frost') || text.includes('unique')) {
      matched.add(frost.id);
    }
    if (matched.size === 0) {
      matched.add(currentZone.id);
    }
  } else {
    const cargoBay = findByKeyword('cargo') ?? findByKeyword('court') ?? currentZone;
    const rigBay = findByKeyword('rig') ?? findByKeyword('backup') ?? zonesForGame[1] ?? currentZone;

    if (text.includes('raw') || text.includes('backup')) {
      matched.add(rigBay.id);
    } else {
      matched.add(cargoBay.id);
    }
  }

  return Array.from(matched);
}

function deriveInlinePromptExamples(
  rawInline: Record<string, InlinePromptSegment[]> | undefined
): Record<string, InlinePromptSegment[]> {
  const defaults: Record<string, InlinePromptSegment[]> = {
    'last-lantern': [
      { type: 'text', text: 'Match the warm firelight from ' },
      {
        type: 'media',
        mediaName: '01-keyframe-emberfall.png',
        mediaSize: '184 KB',
        mediaUrl: '/assets/last-lantern/concept/01-keyframe-emberfall.png',
      },
      { type: 'text', text: ' around the gate lantern and deepen the dusk grass so ' },
      {
        type: 'media',
        mediaName: 'cutout-strawjack.webp',
        mediaSize: '62 KB',
        mediaUrl: '/assets/last-lantern/cutout-strawjack.webp',
      },
      { type: 'text', text: ' pops cleanly with a clear silhouette.' },
    ],
    'space-hoops': [
      { type: 'text', text: 'Tighten the shoulder armor and #21 jersey using ' },
      {
        type: 'media',
        mediaName: 'mech-views.webp',
        mediaSize: '142 KB',
        mediaUrl: '/assets/space-hoops/mech-views.webp',
      },
      { type: 'text', text: ' — remove chest glare and boost visor contrast against ' },
      {
        type: 'media',
        mediaName: 'court.jpg',
        mediaSize: '96 KB',
        mediaUrl: '/assets/space-hoops/court.jpg',
      },
      { type: 'text', text: '.' },
    ],
  };

  if (!rawInline) return defaults;
  return {
    ...defaults,
    ...rawInline,
  };
}

export function getNormalizedStudioData(): NormalizedStudioDataset {
  const raw = loadRawDataset();

  const hasCustomCategories = Boolean(raw.manifestCategories && raw.manifestCategories.length > 0);
  const gameZones = deriveGameZones(raw.gameZones);

  const normalizedAssets: GalleryAssetItem[] = raw.galleryAssets.map((asset) => {
    const normalizedCat = hasCustomCategories ? asset.category : inferCategoryId(asset);
    return {
      ...asset,
      category: normalizedCat,
      subcategory: inferSubcategory(asset, normalizedCat),
      zoneIds: inferAssetZoneIds(asset, gameZones),
      purpose: inferPurpose(asset),
      freshness: inferFreshness(asset),
      source: inferSource(asset),
    };
  });

  const manifestCategories = deriveCategories(raw.manifestCategories, normalizedAssets);
  const canvasZones = deriveCanvasZones(raw.canvasZones, raw.canvasNodes);
  const sounds = deriveSounds(raw.sounds);
  const floatingPromptExample = deriveFloatingExamples(raw.floatingPromptExample, normalizedAssets);
  const inlinePromptExamples = deriveInlinePromptExamples(raw.inlinePromptExamples);

  return {
    ...raw,
    galleryAssets: normalizedAssets,
    manifestCategories,
    gameZones,
    canvasZones,
    sounds,
    floatingPromptExample,
    inlinePromptExamples,
  };
}

export function getInitialReviewQueue(gameId: GameId): ReviewQueueItem[] {
  if (gameId === 'last-lantern') {
    return [
      {
        itemId: 'rq-ll-1',
        targetId: 'll-strawjack',
        targetName: 'Strawjack Enemy + Archer Cutout',
        tab: 'gallery',
        note: 'Tone down glossy highlights on the cloak folds and sharpen rim light so silhouettes pop with crisp contrast.',
        attachments: [
          { name: 'emberfall-mood-ref.webp', previewUrl: '/assets/last-lantern/concept-keyframe.webp' },
        ],
        action: 'note',
        createdAt: '2m ago',
      },
      {
        itemId: 'rq-ll-2',
        targetId: 'node-sketch',
        targetName: 'Level 1 Winding Path Sketch',
        tab: 'canvas',
        note: 'Widen the bridge choke point near the lantern shrine by ~15% so two towers can overlap fire cleanly.',
        attachments: [
          { name: 'map-blockout.webp', previewUrl: '/assets/last-lantern/map-blockout.webp' },
        ],
        action: 'note',
        createdAt: '6m ago',
      },
      {
        itemId: 'rq-ll-3',
        targetId: 'snd-cannon',
        targetName: 'Black-Powder Cannon SFX',
        tab: 'sounds',
        note: 'Add a deeper low-end thump on launch so cannons hit hard without clipping.',
        attachments: [],
        action: 'note',
        createdAt: '11m ago',
      },
    ];
  }
  return [
    {
      itemId: 'rq-sh-1',
      targetId: 'sh-mech',
      targetName: 'Mech #21 (Rigged v2)',
      tab: 'gallery',
      note: 'Match shoulder pauldron chamfer to the turnaround sheet and keep matte titanium roughness.',
      attachments: [
        { name: 'mech-views.webp', previewUrl: '/assets/space-hoops/mech-views.webp' },
      ],
      action: 'note',
      createdAt: '4m ago',
    },
    {
      itemId: 'rq-sh-2',
      targetId: 'sh-court',
      targetName: 'Orbital Half-Court Arena',
      tab: 'gallery',
      note: 'Boost three-point arc emissive contrast slightly for high-speed camera pans.',
      attachments: [],
      action: 'note',
      createdAt: '9m ago',
    },
  ];
}

export function getInitialActiveBatch(): ActiveBatchItem[] {
  return [
    {
      id: 'batch-1',
      gameId: 'last-lantern',
      title: 'Marigold Vale Firelight Color-Grade',
      status: 'needs_look',
      workerName: 'Bot-04 · LookDev',
      linkedTaskId: 'task-marigold-grade',
      updatedAgo: 'Just now',
    },
    {
      id: 'batch-2',
      gameId: 'last-lantern',
      title: 'Lantern Keeper 8-Frame Walk Cycle Cleanup',
      status: 'in_progress',
      workerName: 'Bot-01 · 2D Anim',
      linkedTaskId: 'task-strawjack-walk',
      updatedAgo: '1m ago',
    },
    {
      id: 'batch-3',
      gameId: 'last-lantern',
      title: 'Frostspire Ice-Wall Audio Balance',
      status: 'ready',
      workerName: 'Bot-03 · Audio',
      linkedTaskId: 'task-emberfall-audio',
      updatedAgo: '5m ago',
    },
    {
      id: 'batch-4',
      gameId: 'space-hoops',
      title: 'Mech #21 Weight-Paint & Dunk Rig v2',
      status: 'needs_look',
      workerName: 'Bot-02 · 3D Rig',
      linkedTaskId: 'task-sh-mech-retopo',
      updatedAgo: '2m ago',
    },
  ];
}

export function getInitialSentHistory(): SentQueueRecord[] {
  return [
    {
      id: 'sent-3',
      gameId: 'last-lantern',
      revision: 3,
      sentAt: 'Today · 21:42',
      itemCount: 4,
      summary: 'Marigold firelight grade, Archer silhouette fix, Level 1 road snap, Emberfall theme mix',
    },
    {
      id: 'sent-2',
      gameId: 'last-lantern',
      revision: 2,
      sentAt: 'Today · 20:55',
      itemCount: 3,
      summary: 'Locked warm storybook palette, rejected neon dungeon mood, approved 3 core towers',
    },
    {
      id: 'sent-1',
      gameId: 'space-hoops',
      revision: 1,
      sentAt: 'Today · 19:30',
      itemCount: 2,
      summary: 'Auto-rig Mech #21 + Guard #07 to 1.85m court scale, add holographic half-court lines',
    },
  ];
}

const DEFAULT_SOUNDS: SoundAssetItem[] = [
  {
    id: 'snd-emberfall',
    gameId: 'last-lantern',
    name: 'Emberfall Sanctuary Theme',
    purpose: 'Warm acoustic-folk main loop for village build phase',
    category: 'Music',
    audioPath: '/assets/last-lantern/audio/music-emberfall.mp3',
    lufs: 'Balanced mix · Safe ceiling',
    version: 'v2',
    freshness: 'up_to_date',
    whereUsed: 'Title Screen & Level 1 Build Phase',
  },
  {
    id: 'snd-cannon',
    gameId: 'last-lantern',
    name: 'Black-Powder Cannon Shot',
    purpose: 'Heavy mortar launch punch for Tier-2 Bombard Tower',
    category: 'Combat SFX',
    audioPath: '/assets/last-lantern/audio/sfx-cannon.mp3',
    lufs: 'Balanced mix · Crisp punch',
    version: 'v2',
    freshness: 'outdated',
    whereUsed: 'Bombard Tower Attack Hit-Juice',
  },
  {
    id: 'snd-icewall',
    gameId: 'last-lantern',
    name: 'Frostspire Ice-Wall Crackle',
    purpose: 'Crystalline freeze burst when Frost Tower slows a wave',
    category: 'Combat SFX',
    audioPath: '/assets/last-lantern/audio/sfx-ice-wall.mp3',
    lufs: 'Balanced mix · Crisp punch',
    version: 'v1',
    freshness: 'up_to_date',
    whereUsed: 'Frostspire Biome Unique Tower',
  },
  {
    id: 'snd-fireloop',
    gameId: 'last-lantern',
    name: 'Hearth & Lantern Crackle Loop',
    purpose: 'Seamless cozy fire ambience bed around the central shrine',
    category: 'Ambience',
    audioPath: '/assets/last-lantern/audio/loop-fire.mp3',
    lufs: 'Soft background bed',
    version: 'v2',
    freshness: 'updating',
    whereUsed: 'Marigold Vale Shrine Proximity',
  },
  {
    id: 'snd-narrator',
    gameId: 'last-lantern',
    name: 'Lantern Keeper Intro Cue',
    purpose: 'ElevenLabs voice-cast audition line for wave 1 warning',
    category: 'Voice Cast',
    audioPath: '/assets/last-lantern/audio/music-emberfall.mp3',
    lufs: 'Balanced mix · Voice clarity',
    version: 'v1',
    freshness: 'up_to_date',
    whereUsed: 'Wave 1 Start · Voice Cast Booth',
  },
  {
    id: 'snd-sh-buzzer',
    gameId: 'space-hoops',
    name: 'Orbital Shot-Clock Horn',
    purpose: 'Punchy low-end arena horn when dunk meter hits zero',
    category: 'Combat SFX',
    audioPath: '/assets/last-lantern/audio/sfx-cannon.mp3',
    lufs: 'Balanced mix · Voice clarity',
    version: 'v1',
    freshness: 'up_to_date',
    whereUsed: 'Space Hoops Overtime Buzzer',
  },
  {
    id: 'snd-sh-crowd',
    gameId: 'space-hoops',
    name: 'Zero-G Dome Ambience',
    purpose: 'Subtle stadium hum and thruster resonance loop',
    category: 'Ambience',
    audioPath: '/assets/last-lantern/audio/loop-fire.mp3',
    lufs: 'Soft background bed',
    version: 'v1',
    freshness: 'up_to_date',
    whereUsed: 'Orbital Half-Court Arena',
  },
];

// Clean fallback dataset using verified files in public/assets/* in case Juanca hasn't written studioData.ts yet
const FALLBACK_PROJECTS: GameProjectMeta[] = [
  {
    id: 'last-lantern',
    name: 'The Last Lantern',
    engine: '2.5D',
    tagline: 'Hand-painted storybook tower defense bathed in warm lantern firelight',
    status: 'Playable Slice v0.4',
    aiSummary: 'Level 1 painted 1:1 from xQc blockout; Marigold firelight grade ready for review.',
  },
  {
    id: 'space-hoops',
    name: 'Space Hoops',
    engine: '3D',
    tagline: 'Zero-G 3v3 cyber-mech streetball in a bright orbital arena',
    status: '3D Blockout + Rig v2',
    aiSummary: 'All 6 real .glb meshes auto-scaled to 1.85m court standard and ready for turntable review.',
  },
];

const FALLBACK_ASSETS: GalleryAssetItem[] = [
  // The Last Lantern (8 assets: 3 Characters, 2 Towers, 3 Maps)
  {
    id: 'll-strawjack',
    gameId: 'last-lantern',
    name: 'Strawjack Enemy',
    purpose: 'Fast wave-1 rusher that darts down unlit lane edges',
    category: 'characters',
    subcategory: 'Enemies',
    version: 'v2',
    status: 'needs_look',
    freshness: 'outdated',
    source: 'ai',
    qaBadge: '3/4 QA · Rim light check',
    image: '/assets/last-lantern/cutout-strawjack.webp',
    lastPrompt: 'Make the scarecrow silhouette scarier against dark grass without losing hand-painted brush strokes.',
    codexNote: 'Updated cloak edges and lantern specular; awaiting your check before baking sprite sheet.',
  },
  {
    id: 'll-archer',
    gameId: 'last-lantern',
    name: 'Archer Cutout',
    purpose: 'Core ranged defender perched atop Tier 1–3 watchtowers',
    category: 'characters',
    subcategory: 'Heroes',
    version: 'v2',
    status: 'needs_look',
    freshness: 'updating',
    source: 'streamer',
    qaBadge: '4/4 QA · Silhouette OK',
    image: '/assets/last-lantern/cutout-archer.webp',
    lastPrompt: 'Keep the cloak matte linen, not shiny plastic, with warm rim catchlight.',
    codexNote: 'Re-painting cape folds to matte wool texture.',
  },
  {
    id: 'll-hero',
    gameId: 'last-lantern',
    name: 'Lantern Keeper Hero',
    purpose: 'Playable hero carrying the mobile warmth aura across lanes',
    category: 'characters',
    subcategory: 'Heroes',
    version: 'v2',
    status: 'approved',
    freshness: 'up_to_date',
    source: 'streamer',
    qaBadge: '4/4 QA · Walk cycle OK',
    image: '/assets/last-lantern/hero.webp',
    lastPrompt: 'Keep the lantern glow unmistakable even when zoomed all the way out.',
    codexNote: 'Locked hero rig + 8-frame walk cycle.',
  },
  {
    id: 'll-tower-levels',
    gameId: 'last-lantern',
    name: 'Core Tower Tiers (Lv 1–3)',
    purpose: 'Upgradeable arrow, bombard, and beacon defense structures',
    category: 'towers',
    subcategory: 'Core Tiers',
    version: 'v2',
    status: 'approved',
    freshness: 'up_to_date',
    source: 'streamer',
    qaBadge: '4/4 QA · Footprint OK',
    image: '/assets/last-lantern/tower-levels.webp',
    lastPrompt: 'Each tier must read instantly from top-down camera without hovering tooltips.',
    codexNote: 'Added brass roof trim progression across tiers 1–3.',
  },
  {
    id: 'll-unique-towers',
    gameId: 'last-lantern',
    name: 'Biome Unique Towers',
    purpose: 'Special Frostspire, Mire, and Emberfall unlockable towers',
    category: 'towers',
    subcategory: 'Biome Unique',
    version: 'v1',
    status: 'iterating',
    freshness: 'updating',
    source: 'ai',
    qaBadge: '3/4 QA · Scale check',
    image: '/assets/last-lantern/unique-towers.webp',
    lastPrompt: 'Give each biome one signature tower silhouette that feels like a reward.',
    codexNote: 'Tuning Frostspire crystal bloom under night lighting.',
  },
  {
    id: 'll-map-painted',
    gameId: 'last-lantern',
    name: 'Level 1 · Emberfall Crossing',
    purpose: '1:1 painted lane map snapped directly from xQc sketch blockout',
    category: 'maps',
    subcategory: 'Level 1',
    version: 'v2',
    status: 'approved',
    freshness: 'up_to_date',
    source: 'streamer',
    qaBadge: '4/4 QA · Navmesh 1:1',
    image: '/assets/last-lantern/map-painted.webp',
    lastPrompt: 'Paint straight over my blockout path so tower pads stay in the exact spots.',
    codexNote: 'Colliders and spline path snapped 1:1 to painted road.',
  },
  {
    id: 'll-marigold',
    gameId: 'last-lantern',
    name: 'Marigold Vale Biome',
    purpose: 'Golden twilight harvest valley with warm firelight grade',
    category: 'maps',
    subcategory: 'Biomes',
    version: 'v2',
    status: 'needs_look',
    freshness: 'outdated',
    source: 'ai',
    qaBadge: '4/4 QA · Twitch OK',
    image: '/assets/last-lantern/grade-marigold-after.webp',
    beforeImage: '/assets/last-lantern/grade-marigold-before.webp',
    afterImage: '/assets/last-lantern/grade-marigold-after.webp',
    lastPrompt: 'Warm up the shadows so Marigold Vale glows cozy instead of muddy gray.',
    codexNote: 'Firelight grade pass ready in Kanban Proof Card.',
  },
  {
    id: 'll-frostspire',
    gameId: 'last-lantern',
    name: 'Frostspire Summit Biome',
    purpose: 'Act 3 high-contrast snow ridge lit by amber watchfires',
    category: 'maps',
    subcategory: 'Biomes',
    version: 'v1',
    status: 'approved',
    freshness: 'up_to_date',
    source: 'existing',
    qaBadge: '4/4 QA · Contrast OK',
    image: '/assets/last-lantern/concept/04-frostspire-summit.png',
    lastPrompt: 'Blue twilight snow with warm orange embers so enemy paths stay sharp.',
    codexNote: 'Approved concept keyframe locked in Game Bible.',
  },
  // Space Hoops (6 real .glb models: 4 Ballers & Rivals, 1 Courts, 1 Props)
  {
    id: 'sh-mech',
    gameId: 'space-hoops',
    name: 'Mech #21 (Rigged)',
    purpose: 'Heavy cyber-dunker hero scaled to 1.88m court standard',
    category: 'ballers',
    subcategory: 'Rigged v2',
    version: 'v2',
    status: 'needs_look',
    freshness: 'outdated',
    source: 'streamer',
    qaBadge: '1.88m · Rigged · 4/4 QA',
    glbPath: '/assets/space-hoops/mech.glb',
    rawGlbPath: '/assets/space-hoops/mech-raw.glb',
    lastPrompt: 'Make Mech #21 feel chunky and readable from broadcast cam, matte titanium finish.',
    codexNote: 'Auto-rigged skeleton + cleaned shoulder plates; ready for your look.',
  },
  {
    id: 'sh-guard',
    gameId: 'space-hoops',
    name: 'Guard #07 (Rigged)',
    purpose: 'Agile perimeter point-guard with jet-ankle thruster boots',
    category: 'ballers',
    subcategory: 'Rigged v2',
    version: 'v2',
    status: 'approved',
    freshness: 'up_to_date',
    source: 'streamer',
    qaBadge: '1.78m · Rigged · 4/4 QA',
    glbPath: '/assets/space-hoops/guard.glb',
    rawGlbPath: '/assets/space-hoops/guard-raw.glb',
    lastPrompt: 'Lean athletic silhouette that reads totally different from Mech #21.',
    codexNote: 'Approved rig + dunk idle blend verified in court scale.',
  },
  {
    id: 'sh-mech-raw',
    gameId: 'space-hoops',
    name: 'Mech #21 (Raw Mesh)',
    purpose: 'Original v1 sculpt kept for 1-click revert & silhouette check',
    category: 'ballers',
    subcategory: 'Raw v1',
    version: 'v1',
    status: 'approved',
    freshness: 'up_to_date',
    source: 'existing',
    qaBadge: '1.88m · Raw Base v1',
    glbPath: '/assets/space-hoops/mech-raw.glb',
    lastPrompt: 'Keep raw sculpt archived so we can compare or revert anytime.',
    codexNote: 'Baseline unrigged mesh archived cleanly.',
  },
  {
    id: 'sh-guard-raw',
    gameId: 'space-hoops',
    name: 'Guard #07 (Raw Mesh)',
    purpose: 'Original v1 unrigged guard sculpt for clean comparison',
    category: 'ballers',
    subcategory: 'Raw v1',
    version: 'v1',
    status: 'iterating',
    freshness: 'updating',
    source: 'existing',
    qaBadge: '1.78m · Raw Base v1',
    glbPath: '/assets/space-hoops/guard-raw.glb',
    lastPrompt: 'Retain raw mesh reference while tuning visor bevels.',
    codexNote: 'Checking shoulder bevel diff against v2.',
  },
  {
    id: 'sh-court',
    gameId: 'space-hoops',
    name: 'Orbital Half-Court Arena',
    purpose: 'Main 3v3 playable arena with glowing arc lines & glass backboard',
    category: 'courts',
    subcategory: 'Arenas',
    version: 'v2',
    status: 'approved',
    freshness: 'up_to_date',
    source: 'streamer',
    qaBadge: '15.2m × 14m · 4/4 QA',
    glbPath: '/assets/space-hoops/court.glb',
    lastPrompt: 'Bright clean orbital deck so player silhouettes pop on stream.',
    codexNote: 'Court markings and rim colliders aligned.',
  },
  {
    id: 'sh-ball',
    gameId: 'space-hoops',
    name: 'Plasma Core Basketball',
    purpose: 'High-visibility glowing seam ball tracked across fast passes',
    category: 'props',
    subcategory: 'Props',
    version: 'v2',
    status: 'approved',
    freshness: 'up_to_date',
    source: 'ai',
    qaBadge: '0.24m Ø · Emissive OK',
    glbPath: '/assets/space-hoops/ball.glb',
    lastPrompt: 'Make the seams bright orange so chat never loses the ball during dunks.',
    codexNote: 'Boosted emissive groove visibility at 25% viewport scale.',
  },
];

const FALLBACK_TASKS: KanbanTask[] = [
  {
    id: 'task-marigold-grade',
    gameId: 'last-lantern',
    column: 'review',
    title: 'Marigold Vale Firelight Color-Grade',
    statusBadge: 'Needs Your Look',
    statusTone: 'amber',
    agents: [
      { name: 'Bot-04', role: 'LookDev & Lighting', pct: 100 },
      { name: 'Bot-06', role: 'Twitch Readability QA', pct: 100 },
    ],
    thumbnail: '/assets/last-lantern/grade-marigold-after.webp',
    userPromptQuote:
      '"Marigold Vale looks too washed-out gray right now — warm up the golden lantern light so paths and heroes pop cleanly on stream!"',
    codexReplySummary:
      'Applied warm amber firelight grading + lifted hero/road contrast while keeping twilight shadows clean with crisp contrast.',
    steps: [
      { label: 'Shift shadow tint from flat gray to cool indigo twilight', done: true },
      { label: 'Boost lantern bounce light along main lane & bridge', done: true },
      { label: 'Run clean readability & silhouette check', done: true },
      { label: 'Waiting for Boss approval or tweak note', done: false, active: true },
    ],
    proof: {
      beforeImage: '/assets/last-lantern/grade-marigold-before.webp',
      afterImage: '/assets/last-lantern/grade-marigold-after.webp',
      beforeLabel: 'Before · Flat Gray Pass',
      afterLabel: 'After · Warm Firelight Grade',
      metrics: ['+34% Hero Silhouette Contrast', 'Crisp Contrast Verified', '60 FPS · 0.2ms LUT'],
      summary:
        'Warm amber firelight separates the playable lane from dark foliage without clipping highlights.',
    },
  },
  {
    id: 'task-walk-cycle',
    gameId: 'last-lantern',
    column: 'in_progress',
    title: 'Lantern Keeper 8-Frame Walk Cycle',
    statusBadge: 'In Progress',
    statusTone: 'blue',
    agents: [{ name: 'Bot-01', role: '2D Animation', pct: 72 }],
    thumbnail: '/assets/last-lantern/walk-cycle.webp',
    userPromptQuote: '"Make the lantern bob naturally with each footstep so running feels weighty."',
    codexReplySummary: 'Smoothing frames 5–8 cloak sway and syncing warm point-light bob.',
    steps: [
      { label: 'Block 8-frame contact & passing poses', done: true },
      { label: 'Add secondary cloak follow-through', done: false, active: true },
      { label: 'Export sprite sheet & verify 60 FPS loop', done: false },
    ],
  },
  {
    id: 'task-strawjack-cloak',
    gameId: 'last-lantern',
    column: 'in_progress',
    title: 'Strawjack Matte Cloak & Rim Pass',
    statusBadge: 'In Progress',
    statusTone: 'blue',
    agents: [{ name: 'Bot-02', role: 'Character Art', pct: 48 }],
    thumbnail: '/assets/last-lantern/cutout-strawjack.webp',
    userPromptQuote: '"Kill the shiny plastic look on Strawjack and sharpen the hat outline."',
    codexReplySummary: 'Repainting burlap roughness and rim light against dark meadow tiles.',
    steps: [
      { label: 'Remove glossy specular pass', done: true },
      { label: 'Paint matte linen & straw edge detail', done: false, active: true },
      { label: 'Auto-QA silhouette check vs Level 1 grass', done: false },
    ],
  },
  {
    id: 'task-bridge-choke',
    gameId: 'last-lantern',
    column: 'queued',
    title: 'Widen Level 1 Bridge Choke Point',
    statusBadge: 'Queued',
    statusTone: 'neutral',
    agents: [{ name: 'Bot-05', role: 'Level Design', pct: 0 }],
    thumbnail: '/assets/last-lantern/map-blockout.webp',
    userPromptQuote: '"Give me space for 2 overlapping towers right before the lantern shrine."',
    codexReplySummary: 'Queued next after current paint pass finishes.',
    steps: [
      { label: 'Expand bridge pad collider by 15%', done: false },
      { label: 'Repaint bridge stonework 1:1', done: false },
    ],
  },
  {
    id: 'task-audio-pass',
    gameId: 'last-lantern',
    column: 'done',
    title: 'Balance Emberfall Audio Mix',
    statusBadge: 'Done',
    statusTone: 'emerald',
    agents: [{ name: 'Bot-03', role: 'Audio Lab', pct: 100 }],
    userPromptQuote: '"No sudden volume spikes when 4 cannons fire at once."',
    codexReplySummary: 'Balanced all 4 tracks cleanly with a safe volume ceiling.',
    steps: [
      { label: 'Master music + cannon + ice wall + fire loop', done: true },
      { label: 'Verify balanced volume ceiling in Sounds Lab', done: true },
    ],
  },
  {
    id: 'task-sh-mech-rig',
    gameId: 'space-hoops',
    column: 'review',
    title: 'Mech #21 Weight-Paint & Dunk Rig v2',
    statusBadge: 'Needs Your Look',
    statusTone: 'amber',
    agents: [{ name: 'Bot-02', role: '3D Rigging', pct: 100 }],
    thumbnail: '/assets/space-hoops/mech-views.webp',
    userPromptQuote: '"Fix shoulder clipping during two-handed alley-oop dunk."',
    codexReplySummary: 'Cleaned pauldron joints and verified 1.88m court rim clearance.',
    steps: [
      { label: 'Re-weight upper torso & shoulder armor', done: true },
      { label: 'Verify 360° turntable in 3D Gallery', done: true },
      { label: 'Ready for Boss approval', done: false, active: true },
    ],
    proof: {
      beforeImage: '/assets/space-hoops/fixes.jpg',
      afterImage: '/assets/space-hoops/mech-views.webp',
      beforeLabel: 'Before · Shoulder Clip Notes',
      afterLabel: 'After · Clean v2 Rig',
      metrics: ['0 Joint Clipping', '1.88m Rim Scale OK', '18.4k Tris'],
      summary: 'Shoulder pauldrons pivot cleanly above torso without piercing the chest plate.',
    },
  },
  {
    id: 'task-sh-court',
    gameId: 'space-hoops',
    column: 'done',
    title: 'Orbital Half-Court Colliders & Lines',
    statusBadge: 'Done',
    statusTone: 'emerald',
    agents: [{ name: 'Bot-01', role: '3D Env', pct: 100 }],
    thumbnail: '/assets/space-hoops/court.jpg',
    userPromptQuote: '"Make three-point line glow crisp under bright studio lights."',
    codexReplySummary: 'Baked arena lighting and aligned backboard physics mesh.',
    steps: [
      { label: 'Bake court emissive line contrast', done: true },
      { label: 'Verify ball bounce physics on rim', done: true },
    ],
  },
];

const FALLBACK_WORKERS: OfficeWorker[] = [
  {
    id: 'w-ceo',
    name: 'xQc · CEO',
    role: 'Creative Director',
    room: 'ceo',
    status: 'working',
    bubble: 'Reviewing Marigold Vale grade',
    taskId: 'task-marigold-grade',
    xPct: 16,
    yPct: 18,
  },
  {
    id: 'w-bot01',
    name: 'Bot-01 · Anim',
    role: '2D Animation',
    room: 'engineering',
    status: 'working',
    bubble: 'Walk cycle frames 5–8',
    taskId: 'task-walk-cycle',
    xPct: 68,
    yPct: 14,
  },
  {
    id: 'w-bot02',
    name: 'Bot-02 · Art',
    role: 'Character Art',
    room: 'engineering',
    status: 'working',
    bubble: 'Matte cloak on Strawjack',
    taskId: 'task-strawjack-cloak',
    xPct: 80,
    yPct: 14,
  },
  {
    id: 'w-bot04',
    name: 'Bot-04 · LookDev',
    role: 'Lighting & Grade',
    room: 'engineering',
    status: 'needs_boss',
    bubble: '! Needs look: Firelight grade',
    taskId: 'task-marigold-grade',
    xPct: 88,
    yPct: 33,
  },
  {
    id: 'w-bot06',
    name: 'Bot-06 · QA',
    role: 'Readability QA',
    room: 'qa',
    status: 'qa',
    bubble: 'Clean readability check passed',
    taskId: 'task-marigold-grade',
    xPct: 78,
    yPct: 62,
  },
  {
    id: 'w-bot03',
    name: 'Bot-03 · Audio',
    role: 'Audio Mastering',
    room: 'lounge',
    status: 'idle',
    bubble: 'Coffee break · Audio balance done',
    taskId: 'task-audio-pass',
    xPct: 21,
    yPct: 66,
  },
];

const FALLBACK_CANVAS_NODES: CanvasNodeData[] = [
  {
    id: 'node-boss-pitch',
    kind: 'human_prompt',
    x: 24,
    y: 22,
    w: 256,
    body: 'I want a cozy-dark tower defense where you protect the last warm lantern — hand-painted storybook vibe, NOT generic neon sci-fi!',
  },
  {
    id: 'node-ai-spread',
    kind: 'ai_note',
    x: 312,
    y: 22,
    w: 268,
    title: 'Codex · 3 Visual Directions',
    body: 'Spread below pairs warm ember firelight against twilight blue biomes. Circle what hits right, cross out what feels generic, or sketch Level 1 straight on the board.',
    codexActionTag: 'Live synced to Game Bible',
  },
  {
    id: 'node-roster',
    kind: 'roster_strip',
    x: 610,
    y: 18,
    w: 356,
    title: 'Active Cast & Core Towers',
    rosterItems: [
      { name: 'Lantern Keeper', role: 'Hero', image: '/assets/last-lantern/hero.webp' },
      { name: 'Archer', role: 'Ranged', image: '/assets/last-lantern/cutout-archer.webp' },
      { name: 'Strawjack', role: 'Wave 1', image: '/assets/last-lantern/cutout-strawjack.webp' },
      { name: 'Core Tiers', role: 'Lv 1–3', image: '/assets/last-lantern/tower-levels.webp' },
    ],
  },
  {
    id: 'node-concept-pick',
    kind: 'concept_card',
    x: 24,
    y: 188,
    w: 248,
    title: 'Emberfall Sanctuary · Warm Keyframe',
    subtitle: 'Hand-painted gouache · amber vs twilight',
    image: '/assets/last-lantern/concept-keyframe.webp',
    badge: 'Streamer Pick',
    selectedByBoss: true,
    redCircle: { cxPct: 54, cyPct: 48, rPct: 20, label: 'Keep this glow!' },
  },
  {
    id: 'node-concept-reject',
    kind: 'concept_card',
    x: 294,
    y: 188,
    w: 190,
    title: 'Cold Mire Fog · Rejected',
    subtitle: 'Too muted for Twitch stream',
    image: '/assets/last-lantern/concept/03-mosswater-mire.png',
    badge: 'Crossed Out',
    crossedOut: true,
  },
  {
    id: 'node-boss-followup',
    kind: 'human_prompt',
    x: 24,
    y: 410,
    w: 264,
    body: 'YES lock that warm lantern glow! Here is my 20s Level 1 path sketch — paint it 1:1 and keep both bridge tower spots!',
  },
  {
    id: 'node-sketch',
    kind: 'sketch_to_world',
    x: 508,
    y: 194,
    w: 458,
    title: 'Sketch a Level · 20s Blockout → 1:1 Painted World',
    subtitle: 'Path, bridge & build pads snapped directly to real colliders',
    image: '/assets/last-lantern/map-blockout.webp',
    secondaryImage: '/assets/last-lantern/map-painted.webp',
    secondaryLabel: '1:1 Painted Result',
    badge: '1:1 Synced',
    selectedByBoss: true,
    redCircle: { cxPct: 68, cyPct: 52, rPct: 16, label: 'Widen bridge +15%' },
    codexActionTag: 'Synced to Game Bible · Level 1 Active',
  },
];

const FALLBACK_CANVAS_EDGES: CanvasEdgeData[] = [
  { id: 'e1', from: 'node-boss-pitch', to: 'node-ai-spread', tone: 'human' },
  { id: 'e2', from: 'node-ai-spread', to: 'node-concept-pick', label: 'A · Warm', tone: 'ai' },
  { id: 'e3', from: 'node-ai-spread', to: 'node-concept-reject', label: 'B · Fog', tone: 'ai' },
  { id: 'e4', from: 'node-concept-pick', to: 'node-boss-followup', tone: 'human' },
  { id: 'e5', from: 'node-boss-followup', to: 'node-sketch', label: 'Paint 1:1', tone: 'sync' },
];

const FALLBACK_STORYBOOK: StorybookSection[] = [
  {
    id: 'sb-pitch',
    category: 'Pitch',
    title: 'Protect the Last Warm Lantern',
    origin: 'Streamer Pick',
    summary:
      'Cozy-dark 2.5D tower defense where every tower extends your warm firelight radius against night waves.',
    linkedNodeId: 'node-boss-pitch',
  },
  {
    id: 'sb-style',
    category: 'Locked Art Style',
    title: 'Emberfall Gouache & Firelight',
    origin: 'Streamer Pick',
    summary:
      'Matte hand-painted textures with warm amber pools against deep twilight shadows—zero glossy plastic.',
    linkedNodeId: 'node-concept-pick',
    thumbnail: '/assets/last-lantern/concept-keyframe.webp',
  },
  {
    id: 'sb-cast',
    category: 'Hero & Cast',
    title: 'Lantern Keeper, Archer & Strawjack',
    origin: 'Streamer Pick',
    summary:
      'Clear silhouettes: hero carries mobile light; Strawjack darts along dark flanks.',
    linkedNodeId: 'node-roster',
    thumbnail: '/assets/last-lantern/cast-lineup.webp',
  },
  {
    id: 'sb-towers',
    category: 'Core Loop & Towers',
    title: '3 Upgrade Tiers + Biome Uniques',
    origin: 'AI Pick',
    summary:
      'Watchtower, Bombard, and Frostspire towers upgrade visibly from wood to hammered brass.',
    linkedNodeId: 'node-roster',
    thumbnail: '/assets/last-lantern/tower-levels.webp',
  },
  {
    id: 'sb-map',
    category: 'Level 1 Map',
    title: 'Emberfall Crossing (1:1 Painted)',
    origin: 'Streamer Pick',
    summary:
      'Snapped 1:1 from xQc’s blockout sketch with dual tower pads defending the lantern bridge.',
    linkedNodeId: 'node-sketch',
    thumbnail: '/assets/last-lantern/map-painted.webp',
  },
  {
    id: 'sb-audio',
    category: 'Audio & Feel',
    title: 'Emberfall Folk Loop',
    origin: 'AI Pick',
    summary:
      'Warm acoustic build theme paired with punchy cannon hits and crackling hearth ambience.',
    linkedNodeId: 'node-concept-pick',
    audioPreview: '/assets/last-lantern/audio/music-emberfall.mp3',
  },
];

const FALLBACK_DATASET: StudioSimulationDataset = {
  projects: FALLBACK_PROJECTS,
  tasks: FALLBACK_TASKS,
  officeWorkers: FALLBACK_WORKERS,
  galleryAssets: FALLBACK_ASSETS,
  canvasNodes: FALLBACK_CANVAS_NODES,
  canvasEdges: FALLBACK_CANVAS_EDGES,
  storybook: FALLBACK_STORYBOOK,
  activeCodexPromptDraft:
    'Warm up the Marigold Vale firelight shadows and keep Strawjack cloak matte linen.',
  codexLiveReply:
    'Synced Emberfall style lock to Game Bible · Marigold Vale firelight grade is ready for your look.',
};
