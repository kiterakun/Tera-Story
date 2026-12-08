import { hierarchy, tree } from 'd3';
import type { MapNode } from '../../services/mapApi';

/** Fixed compact-card geometry — the tidy-tree layout depends on uniform
 *  card sizes, so all detail beyond this lives in the detail modal. */
export const MAP_CARD_WIDTH = 232;
export const MAP_CARD_HEIGHT = 124;
const GAP_X = 56;
const GAP_Y = 24;
const GAP_BETWEEN_ROOTS = 72;

export interface MapTreeModel {
  byId: Map<string, MapNode>;
  /** Visible children per node (fog-frontier applied: an undiscovered node is
   *  shown masked, its whole subtree is pruned). */
  childrenOf: Map<string, string[]>;
  /** Visible parent per node (null for roots — incl. orphans whose parent is
   *  absent from the scoped node set). */
  parentOf: Map<string, string | null>;
  roots: string[];
  /** Undiscovered = masked frontier node (its descendants are not visible). */
  isMasked: (id: string) => boolean;
}

function sortChildren(children: MapNode[]): MapNode[] {
  return [...children].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
}

/**
 * Build the visible forest for the overview canvas from the flat scoped node
 * list. When `maskUndiscovered` is on (playthrough view), undiscovered nodes
 * render as masked fog cards and their names/descriptions never leak — but
 * traversal continues through them into any discovered subtree below: every
 * ancestor of a discovered node stays in the tree (masked), so the current
 * location (spawn is `known` under undiscovered world skeleton) is always
 * reachable. Undiscovered branches with NO discovered descendant end at the
 * first undiscovered node (frontier leaf). With masking off (world
 * customiser, author view) every node shows with its real name.
 */
export function buildMapTreeModel(
  nodes: MapNode[],
  options?: { maskUndiscovered?: boolean },
): MapTreeModel {
  const maskUndiscovered = options?.maskUndiscovered ?? true;
  const byId = new Map(nodes.map((n) => [n._id, n]));
  const allChildren = new Map<string, MapNode[]>();
  for (const n of nodes) {
    if (n.parentId && byId.has(n.parentId)) {
      const arr = allChildren.get(n.parentId) ?? [];
      arr.push(n);
      allChildren.set(n.parentId, arr);
    }
  }
  for (const [k, v] of allChildren) allChildren.set(k, sortChildren(v));

  // Subtrees containing at least one discovered node (self included).
  const discoveredSubtreeCache = new Map<string, boolean>();
  const subtreeHasDiscovered = (id: string, seen: Set<string>): boolean => {
    const cached = discoveredSubtreeCache.get(id);
    if (cached !== undefined) return cached;
    if (seen.has(id)) return false;
    seen.add(id);
    const node = byId.get(id);
    const result =
      (node !== undefined && node.status !== 'undiscovered') ||
      (allChildren.get(id) ?? []).some((k) => subtreeHasDiscovered(k._id, seen));
    discoveredSubtreeCache.set(id, result);
    return result;
  };

  const childrenOf = new Map<string, string[]>();
  const parentOf = new Map<string, string | null>();
  const roots: string[] = [];

  const visit = (node: MapNode, parentId: string | null, seen: Set<string>) => {
    if (seen.has(node._id)) return;
    seen.add(node._id);
    parentOf.set(node._id, parentId);
    if (parentId === null) roots.push(node._id);
    const kids = allChildren.get(node._id) ?? [];
    const visibleKids =
      maskUndiscovered && node.status === 'undiscovered'
        ? kids.filter((k) => subtreeHasDiscovered(k._id, new Set()))
        : kids;
    childrenOf.set(
      node._id,
      visibleKids.map((k) => k._id),
    );
    for (const kid of visibleKids) visit(kid, node._id, seen);
  };

  const rootNodes = sortChildren(nodes.filter((n) => !n.parentId || !byId.has(n.parentId)));
  const seen = new Set<string>();
  for (const r of rootNodes) visit(r, null, seen);

  return {
    byId,
    childrenOf,
    parentOf,
    roots,
    isMasked: (id) => maskUndiscovered && byId.get(id)?.status === 'undiscovered',
  };
}

/** Ancestor ids of `id` (nearest first, excluding the node itself), cycle-safe. */
export function ancestorsOf(model: MapTreeModel, id: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>([id]);
  let cur = model.parentOf.get(id) ?? null;
  while (cur && !seen.has(cur)) {
    out.push(cur);
    seen.add(cur);
    cur = model.parentOf.get(cur) ?? null;
  }
  return out;
}

/**
 * Default collapsed set for first view: expand the path from a root to the
 * current node (ancestors + the node itself) and collapse every other
 * subtree. Without a locatable current node, only roots stay open.
 */
export function defaultCollapsedIds(model: MapTreeModel, currentNodeId: string | null): Set<string> {
  const withChildren = [...model.childrenOf.entries()].filter(([, kids]) => kids.length > 0).map(([id]) => id);
  if (!currentNodeId || !model.byId.has(currentNodeId) || !model.parentOf.has(currentNodeId)) {
    const roots = new Set(model.roots);
    return new Set(withChildren.filter((id) => !roots.has(id)));
  }
  const open = new Set([currentNodeId, ...ancestorsOf(model, currentNodeId)]);
  return new Set(withChildren.filter((id) => !open.has(id)));
}

/** Number of visible descendants pruned when `id` is collapsed. */
function countDescendants(model: MapTreeModel, id: string): number {
  let count = 0;
  const stack = [...(model.childrenOf.get(id) ?? [])];
  const seen = new Set<string>([id]);
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (seen.has(cur)) continue;
    seen.add(cur);
    count++;
    stack.push(...(model.childrenOf.get(cur) ?? []));
  }
  return count;
}

export interface MapLayoutResult {
  model: MapTreeModel;
  /** Nodes actually rendered (after fog-frontier + collapse pruning). */
  visible: Array<{ node: MapNode; depth: number }>;
  positions: Map<string, { x: number; y: number }>;
  links: Array<{ source: string; target: string }>;
  /** Per-node count of descendants hidden by its own collapsed state. */
  hiddenDescendantCount: Map<string, number>;
}

interface NestedNode {
  id: string;
  children: NestedNode[];
}

function toNested(model: MapTreeModel, id: string, collapsed: ReadonlySet<string>, seen: Set<string>): NestedNode {
  if (seen.has(id)) return { id, children: [] };
  seen.add(id);
  const kids = collapsed.has(id) ? [] : (model.childrenOf.get(id) ?? []);
  return { id, children: kids.map((k) => toNested(model, k, collapsed, seen)) };
}

/**
 * Lay out the visible forest as a horizontal tidy tree (roots left,
 * descendants right). Each root gets its own `d3.tree` layout; roots are
 * stacked vertically so the whole forest fits one viewport via fitView.
 */
export function layoutMapTree(
  nodes: MapNode[],
  collapsed: ReadonlySet<string>,
  options?: { maskUndiscovered?: boolean },
): MapLayoutResult {
  const model = buildMapTreeModel(nodes, options);
  const positions = new Map<string, { x: number; y: number }>();
  const visible: Array<{ node: MapNode; depth: number }> = [];
  const links: Array<{ source: string; target: string }> = [];
  const hiddenDescendantCount = new Map<string, number>();

  let yOffset = 0;
  for (const rootId of model.roots) {
    const nested = toNested(model, rootId, collapsed, new Set());
    const root = hierarchy<NestedNode>(nested, (d) => d.children);
    const layout = tree<NestedNode>().nodeSize([MAP_CARD_HEIGHT + GAP_Y, MAP_CARD_WIDTH + GAP_X]);
    const pointRoot = layout(root);

    let minX = Infinity;
    let maxX = -Infinity;
    pointRoot.each((d) => {
      minX = Math.min(minX, d.x);
      maxX = Math.max(maxX, d.x);
    });

    pointRoot.each((d) => {
      const node = model.byId.get(d.data.id);
      if (!node) return;
      visible.push({ node, depth: d.depth });
      positions.set(d.data.id, {
        x: d.y,
        y: d.x - minX + yOffset,
      });
      if (d.parent) links.push({ source: d.parent.data.id, target: d.data.id });
    });

    yOffset += maxX - minX + GAP_BETWEEN_ROOTS;
  }

  for (const { node } of visible) {
    if (collapsed.has(node._id)) {
      hiddenDescendantCount.set(node._id, countDescendants(model, node._id));
    }
  }

  return { model, visible, positions, links, hiddenDescendantCount };
}
