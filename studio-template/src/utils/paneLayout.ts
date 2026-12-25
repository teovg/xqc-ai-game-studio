export type SplitDirection = 'right' | 'down';
export type PaneViewMode = 'edit' | 'markdown' | 'preview';

export interface SplitPaneLeaf {
  id: number;
  docId: string;
  mode: PaneViewMode;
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
  return { root: { id: 1, docId, mode }, activeId: 1 };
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
  axis: SplitDirection,
  docId?: string,
  mode?: PaneViewMode
): SplitPaneLayout {
  const leaves = getPaneLeaves(layout.root);
  const source = leaves.find((p) => p.id === sourceId);
  if (!source || leaves.length >= MAX_SPLIT_PANES) return layout;
  const nextId = Math.max(...leaves.map((p) => p.id), 0) + 1;
  const nextLeaf: SplitPaneLeaf = {
    id: nextId,
    docId: docId ?? source.docId,
    mode: mode ?? source.mode,
  };
  const nextRoot = replaceNode(layout.root, source, {
    axis,
    ratio: 0.5,
    first: source,
    second: nextLeaf,
  });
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

export function updatePane(
  layout: SplitPaneLayout,
  targetId: number,
  patch: Partial<Pick<SplitPaneLeaf, 'docId' | 'mode'>>
): SplitPaneLayout {
  const leaves = getPaneLeaves(layout.root);
  const target = leaves.find((p) => p.id === targetId);
  if (!target) return layout;
  const nextRoot = replaceNode(layout.root, target, { ...target, ...patch });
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

export interface PaneRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PositionedPane {
  pane: SplitPaneLeaf;
  rect: PaneRect;
}

export interface PositionedDivider {
  path: string;
  axis: SplitDirection;
  rect: PaneRect;
  startCoord: number;
  space: number;
  minSize: number;
  maxSize: number;
}

/**
 * Produces a flat list of pane rectangles keyed by stable pane IDs.
 * Splitting or closing a pane updates CSS rects without remounting React editor trees.
 */
export function computePaneGeometry(
  root: SplitPaneNode,
  available: { width: number; height: number }
): { panes: PositionedPane[]; dividers: PositionedDivider[] } {
  const minSizes = new Map<SplitPaneNode, { width: number; height: number }>();

  function measure(node: SplitPaneNode): { width: number; height: number } {
    let size = { width: 280, height: 190 };
    if (isFork(node)) {
      const a = measure(node.first);
      const b = measure(node.second);
      size =
        node.axis === 'right'
          ? { width: a.width + GUTTER_PX + b.width, height: Math.max(a.height, b.height) }
          : { width: Math.max(a.width, b.width), height: a.height + GUTTER_PX + b.height };
    }
    minSizes.set(node, size);
    return size;
  }

  measure(root);

  const panes: PositionedPane[] = [];
  const dividers: PositionedDivider[] = [];

  function place(node: SplitPaneNode, rect: PaneRect, path: string): void {
    if (!isFork(node)) {
      panes.push({ pane: node, rect });
      return;
    }
    const isHorizontal = node.axis === 'right';
    const dim = isHorizontal ? 'width' : 'height';
    const startKey = isHorizontal ? 'left' : 'top';
    const space = Math.max(100, rect[dim] - GUTTER_PX);
    const minFirst = Math.min(minSizes.get(node.first)?.[dim] ?? 240, space * 0.45);
    const minSecond = Math.min(minSizes.get(node.second)?.[dim] ?? 240, space * 0.45);
    const maxFirst = Math.max(minFirst, space - minSecond);
    const firstSize = Math.max(minFirst, Math.min(maxFirst, Math.round(space * node.ratio)));
    const secondSize = Math.max(80, space - firstSize);
    const edge = rect[startKey] + firstSize;

    dividers.push({
      path,
      axis: node.axis,
      rect: isHorizontal
        ? { left: edge, top: rect.top, width: GUTTER_PX, height: rect.height }
        : { left: rect.left, top: edge, width: rect.width, height: GUTTER_PX },
      startCoord: rect[startKey],
      space,
      minSize: minFirst,
      maxSize: maxFirst,
    });

    const firstRect: PaneRect = isHorizontal
      ? { left: rect.left, top: rect.top, width: firstSize, height: rect.height }
      : { left: rect.left, top: rect.top, width: rect.width, height: firstSize };

    const secondRect: PaneRect = isHorizontal
      ? { left: edge + GUTTER_PX, top: rect.top, width: secondSize, height: rect.height }
      : { left: rect.left, top: edge + GUTTER_PX, width: rect.width, height: secondSize };

    place(node.first, firstRect, `${path}0`);
    place(node.second, secondRect, `${path}1`);
  }

  place(root, { left: 0, top: 0, width: Math.max(320, available.width), height: Math.max(240, available.height) }, '');
  return { panes, dividers };
}
