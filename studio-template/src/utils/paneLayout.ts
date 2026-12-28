export type SplitDirection = 'right' | 'down';
export type SplitEdge = 'left' | 'right' | 'up' | 'down';
export type PaneViewMode = 'edit' | 'markdown' | 'preview';

export interface PaneTab {
  docId: string;
  mode: PaneViewMode;
}

export interface PaneTabDrag {
  docId: string;
  fromPaneId?: number;
}

export interface SplitPaneLeaf {
  id: number;
  docId: string;
  mode: PaneViewMode;
  tabs: PaneTab[];
}

export interface SplitPaneFork {
  axis: SplitDirection;
  ratio: number;
  first: SplitPaneNode;
  second: SplitPaneNode;
}

export type SplitPaneNode = SplitPaneLeaf | SplitPaneFork;

export interface SplitPaneLayout {
  root: SplitPaneNode;
  activeId: number;
}

export const MAX_SPLIT_PANES = 4;
const GUTTER_PX = 7;

export function isFork(node: SplitPaneNode): node is SplitPaneFork {
  return 'axis' in node;
}

export function createInitialLayout(docId: string, mode: PaneViewMode = 'edit'): SplitPaneLayout {
  return { root: { id: 1, docId, mode, tabs: [{ docId, mode }] }, activeId: 1 };
}

export function getPaneLeaves(node: SplitPaneNode): SplitPaneLeaf[] {
  return isFork(node) ? [...getPaneLeaves(node.first), ...getPaneLeaves(node.second)] : [node];
}

function replaceNode(
  root: SplitPaneNode,
  target: SplitPaneNode,
  replacement: SplitPaneNode | null
): SplitPaneNode | null {
  if (root === target) return replacement;
  if (!isFork(root)) return root;
  const first = replaceNode(root.first, target, replacement);
  const second = replaceNode(root.second, target, replacement);
  if (!first || !second) return first ?? second;
  if (first === root.first && second === root.second) return root;
  return { ...root, first, second };
}

export function splitPane(
  layout: SplitPaneLayout,
  sourceId: number,
  edge: SplitEdge,
  docId?: string,
  mode?: PaneViewMode
): SplitPaneLayout {
  const leaves = getPaneLeaves(layout.root);
  const source = leaves.find((p) => p.id === sourceId);
  if (!source || leaves.length >= MAX_SPLIT_PANES) return layout;
  const nextId = Math.max(...leaves.map((p) => p.id), 0) + 1;
  const targetDoc = docId ?? source.docId;
  const targetMode = mode ?? source.mode;
  const nextLeaf: SplitPaneLeaf = {
    id: nextId,
    docId: targetDoc,
    mode: targetMode,
    tabs: [{ docId: targetDoc, mode: targetMode }],
  };
  const axis: SplitDirection = edge === 'left' || edge === 'right' ? 'right' : 'down';
  const [first, second] = edge === 'left' || edge === 'up' ? [nextLeaf, source] : [source, nextLeaf];
  const nextRoot = replaceNode(layout.root, source, { axis, ratio: 0.5, first, second });
  return nextRoot ? { root: nextRoot, activeId: nextId } : layout;
}

export function closePane(layout: SplitPaneLayout, targetId: number): SplitPaneLayout {
  const leaves = getPaneLeaves(layout.root);
  const idx = leaves.findIndex((p) => p.id === targetId);
  if (idx < 0 || leaves.length <= 1) return layout;
  const nextRoot = replaceNode(layout.root, leaves[idx], null);
  if (!nextRoot) return layout;
  const fallback = leaves[idx - 1] ?? leaves[idx + 1] ?? leaves[0];
  return {
    root: nextRoot,
    activeId: layout.activeId === targetId ? fallback.id : layout.activeId,
  };
}

export function openTabInPane(
  layout: SplitPaneLayout,
  paneId: number,
  docId: string,
  mode?: PaneViewMode,
  keepExisting = true
): SplitPaneLayout {
  const leaves = getPaneLeaves(layout.root);
  const pane = leaves.find((p) => p.id === paneId);
  if (!pane) return layout;
  const existing = pane.tabs.find((t) => t.docId === docId);
  const nextMode = mode ?? existing?.mode ?? pane.mode;
  let tabs: PaneTab[];
  if (existing) {
    tabs = pane.tabs.map((t) => (t.docId === docId ? { ...t, mode: nextMode } : t));
  } else if (keepExisting) {
    tabs = [...pane.tabs, { docId, mode: nextMode }];
  } else {
    tabs = pane.tabs.map((t) => (t.docId === pane.docId ? { docId, mode: nextMode } : t));
  }
  const nextRoot = replaceNode(layout.root, pane, { ...pane, docId, mode: nextMode, tabs });
  return nextRoot ? { root: nextRoot, activeId: paneId } : layout;
}

export function closeTabInPane(layout: SplitPaneLayout, paneId: number, docId: string): SplitPaneLayout {
  const leaves = getPaneLeaves(layout.root);
  const pane = leaves.find((p) => p.id === paneId);
  if (!pane || !pane.tabs.some((t) => t.docId === docId)) return layout;
  if (pane.tabs.length <= 1) return closePane(layout, paneId);
  const idx = pane.tabs.findIndex((t) => t.docId === docId);
  const tabs = pane.tabs.filter((t) => t.docId !== docId);
  const nextActive = pane.docId === docId ? (tabs[idx] ?? tabs[idx - 1]) : tabs.find((t) => t.docId === pane.docId) ?? tabs[0];
  const nextRoot = replaceNode(layout.root, pane, {
    ...pane,
    docId: nextActive.docId,
    mode: nextActive.mode,
    tabs,
  });
  return nextRoot ? { ...layout, root: nextRoot } : layout;
}

export function placeTab(
  layout: SplitPaneLayout,
  drag: PaneTabDrag,
  targetPaneId: number,
  edge?: SplitEdge
): SplitPaneLayout {
  const leaves = getPaneLeaves(layout.root);
  const target = leaves.find((p) => p.id === targetPaneId);
  const source = drag.fromPaneId !== undefined ? leaves.find((p) => p.id === drag.fromPaneId) : undefined;
  if (!target) return layout;
  const movingMode = source?.tabs.find((t) => t.docId === drag.docId)?.mode ?? target.mode;
  const samePane = source && source.id === target.id;
  const removeFromSource = Boolean(source && (!samePane || (edge && source.tabs.length > 1)));

  if (edge) {
    if (leaves.length >= MAX_SPLIT_PANES) return layout;
    const split = splitPane(layout, targetPaneId, edge, drag.docId, movingMode);
    return removeFromSource && source ? closeTabInPane(split, source.id, drag.docId) : split;
  }

  let next = openTabInPane(layout, targetPaneId, drag.docId, movingMode, true);
  if (removeFromSource && source) {
    next = closeTabInPane(next, source.id, drag.docId);
  }
  return next;
}

export function updatePane(
  layout: SplitPaneLayout,
  targetId: number,
  patch: Partial<Pick<SplitPaneLeaf, 'docId' | 'mode'>>
): SplitPaneLayout {
  const leaves = getPaneLeaves(layout.root);
  const target = leaves.find((p) => p.id === targetId);
  if (!target) return layout;
  const nextDocId = patch.docId ?? target.docId;
  const nextMode = patch.mode ?? target.mode;
  const hasDoc = target.tabs.some((t) => t.docId === nextDocId);
  const tabs = hasDoc
    ? target.tabs.map((t) => (t.docId === nextDocId ? { ...t, mode: nextMode } : t))
    : [...target.tabs, { docId: nextDocId, mode: nextMode }];
  const nextRoot = replaceNode(layout.root, target, {
    ...target,
    docId: nextDocId,
    mode: nextMode,
    tabs,
  });
  return nextRoot ? { ...layout, root: nextRoot } : layout;
}

export function resizePaneAtPath(layout: SplitPaneLayout, path: string, ratio: number): SplitPaneLayout {
  const clamped = Math.max(0.22, Math.min(0.78, Number(ratio.toFixed(3))));
  let node: SplitPaneNode = layout.root;
  for (const ch of path) {
    if (!isFork(node)) return layout;
    node = ch === '0' ? node.first : node.second;
  }
  if (!isFork(node) || node.ratio === clamped) return layout;
  const nextRoot = replaceNode(layout.root, node, { ...node, ratio: clamped });
  return nextRoot ? { ...layout, root: nextRoot } : layout;
}
