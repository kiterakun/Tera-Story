import type { IMapNodeRef, IWorldSnapshot } from '../../types/agent.types';
import { formatDynamicStats } from '../../utils/entityStats';

/**
 * Shared renderer for the multiverse map tree.
 *
 * Used by the context agent and both writer passes so every agent sees the SAME
 * full-map view: the complete hierarchical tree (all branches, all tiers) plus
 * the current position, ancestor chain, same-level neighbours and movement reach.
 *
 * `dynamicStats` / `mandatory` are shown for the FOCUS set only — the current
 * node, every ancestor above it, and every node of the same tier (level) — so
 * the agent understands the state of the places that matter without bloating the
 * prompt with the full stats of every node on the map.
 */

export interface MapTreeRenderOptions {
  /** Max reachable nodes to list in the movement line (0 = unlimited). Default 16. */
  reachableLimit?: number;
  /** Heading line; defaults to a GEOGRAPHY heading built from the scale. */
  heading?: string;
  /** Extra line(s) appended after the tree (e.g. scale-respect note). */
  footer?: string;
  /** Pending travel (declared last chapter, arrives at this chapter's end). */
  travelStatus?: { fromNodeId: string; toNodeId: string; mode: string } | null;
}

type Node = IMapNodeRef;

function areaLabel(n: Node): string {
  if (!n.area || n.area <= 0) return '';
  return `, ${Math.round(n.area)} ${n.areaUnit || 'km²'}`;
}

/** Compact `key=value` list from a node's dynamicStats + mandatory.
 *  Focus nodes also carry their description so the agent knows the place it
 *  is about to write about. */
function statsLabel(n: Node): string {
  const parts: string[] = [];
  if (n.description) {
    const desc = n.description.length > 140 ? `${n.description.slice(0, 140)}…` : n.description;
    parts.push(`“${desc}”`);
  }
  const formattedStats = formatDynamicStats(n.dynamicStats);
  if (formattedStats) parts.push(formattedStats);
  if (n.mandatory) {
    for (const [k, v] of Object.entries(n.mandatory)) {
      if (v !== null && v !== undefined && v !== '') parts.push(`${k}=${v}`);
    }
  }
  return parts.length > 0 ? ` {${parts.join(', ')}}` : '';
}

/** Lifecycle tag for a node — `known` is the unmarked default. */
function statusLabel(n: Node): string {
  return n.status && n.status !== 'known' ? ` [${n.status}]` : '';
}

/** Portal-connected marker so agents know an edge needs special means. */
function portalLabel(n: Node): string {
  return n.portalEdgeIds && n.portalEdgeIds.length > 0 ? ' [portal]' : '';
}

/** Ids of the current node, its ancestors, its siblings + children, and reachable destinations. */
function focusIds(
  nodes: Node[],
  currentId: string | null | undefined,
  reachableIds?: ReadonlySet<string>,
): Set<string> {
  const focus = new Set<string>();
  if (!currentId) return focus;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const current = byId.get(currentId);
  if (!current) return focus;

  focus.add(current.id);
  let cur: Node | undefined = current;
  let guard = 0;
  while (cur?.parentId && guard < 100) {
    focus.add(cur.parentId);
    cur = byId.get(cur.parentId);
    guard += 1;
  }
  // Siblings (same parent) and children — the places the story can plausibly
  // touch next. Previously EVERY same-level node across the multiverse got
  // full stats, bloating prompts on large maps.
  for (const n of nodes) {
    if (n.parentId === current.parentId || n.parentId === current.id) focus.add(n.id);
  }
  if (reachableIds) {
    for (const id of reachableIds) if (byId.has(id)) focus.add(id);
  }
  return focus;
}

/**
 * Render the FULL map tree (every branch, every tier). The current node is
 * marked with `*`, focus nodes (current / ancestors / siblings / children /
 * reachable destinations) carry their dynamicStats + mandatory inline.
 * Undiscovered nodes never carry description/stats (their details are not
 * player-known yet). Orphan subtrees (parent missing from the set) render
 * from their own roots, and a visited guard makes cycles harmless.
 */
export function renderFullMapTree(
  mapTree: IWorldSnapshot['mapTree'],
  reachableIds?: ReadonlySet<string>,
): string {
  const { nodes, currentNodeId } = mapTree;
  if (!nodes || nodes.length === 0) return '';

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const childrenOf = new Map<string, Node[]>();
  for (const n of nodes) {
    const key = n.parentId ?? '__root__';
    const arr = childrenOf.get(key) ?? [];
    arr.push(n);
    childrenOf.set(key, arr);
  }
  const focus = focusIds(nodes, currentNodeId, reachableIds);
  const showStats = (n: Node) =>
    focus.has(n.id) && n.status !== 'undiscovered' ? statsLabel(n) : '';

  const lines: string[] = [];
  const visited = new Set<string>();
  const renderNode = (n: Node, depth: number): void => {
    if (visited.has(n.id)) return; // cycle guard
    visited.add(n.id);
    const indent = '  '.repeat(depth);
    const marker = n.id === currentNodeId ? '* ' : '';
    const stats = showStats(n);
    lines.push(`${indent}${marker}${n.name} (${n.tierType}${areaLabel(n)}) [id:${n.id}]${statusLabel(n)}${portalLabel(n)}${stats}`);
    for (const c of childrenOf.get(n.id) ?? []) renderNode(c, depth + 1);
  };

  // Roots: no parent, or parent missing from this node set (orphan subtrees
  // render recursively from the orphan root instead of vanishing).
  const roots = nodes.filter((n) => !n.parentId || !byId.has(n.parentId));
  const start = roots.length > 0 ? roots : [nodes.reduce((a, b) => (a.level <= b.level ? a : b))];
  for (const r of start) renderNode(r, 0);

  // Anything still unvisited (cycle members) renders flat so nothing hides.
  for (const n of nodes) {
    if (!visited.has(n.id)) {
      visited.add(n.id);
      lines.push(`${n.name} (${n.tierType}${areaLabel(n)}) [id:${n.id}]${statusLabel(n)}${portalLabel(n)}${showStats(n)}`);
    }
  }

  return lines.join('\n');
}

/**
 * Build the shared geography block: current position, ancestor chain, same-level
 * neighbours, movement capability + reachable nodes, then the FULL map tree.
 */
export function buildMapGeographyBlock(
  mapTree: IWorldSnapshot['mapTree'] | undefined,
  movement?: IWorldSnapshot['movement'],
  options: MapTreeRenderOptions = {},
): string {
  if (!mapTree || mapTree.nodes.length === 0) return '';

  const { reachableLimit = 16, heading, footer } = options;
  const lines: string[] = [
    heading ?? `=== GEOGRAPHY (multiverse map — scale: ${mapTree.scale}) ===`,
  ];
  if (mapTree.scale === 'multiverse' || mapTree.scale === 'world') {
    lines.push('Area: infinite (unbounded at the top tier — area is defined per map node).');
  }
  const byId = new Map(mapTree.nodes.map((n) => [n.id, n]));
  const current = mapTree.currentNodeId ? byId.get(mapTree.currentNodeId) : undefined;

  if (current) {
    const where = current.parentId ? ` — in ${byId.get(current.parentId)?.name ?? 'parent'}` : ' (top tier)';
    lines.push(`Current: ${current.name} (${current.tierType}${areaLabel(current)}) [id:${current.id}]${where}`);
  }

  if (options.travelStatus) {
    const from = byId.get(options.travelStatus.fromNodeId);
    const to = byId.get(options.travelStatus.toNodeId);
    lines.push(
      `Traveling: en route from ${from?.name ?? options.travelStatus.fromNodeId} to ${to?.name ?? options.travelStatus.toNodeId} (mode: ${options.travelStatus.mode}). The journey unfolds during THIS chapter; arrival completes at its end — write the protagonist as traveling, not as already arrived.`,
    );
  }

  const related = mapTree.nodes.filter(
    (n) =>
      n.id !== current?.id &&
      (n.parentId === current?.id || (current?.parentId && n.parentId === current.parentId)),
  );
  if (related.length > 0) {
    lines.push(`Nearby (same level): ${related.map((n) => `${n.name} (${n.tierType}${areaLabel(n)}) [id:${n.id}]`).join('; ')}`);
  }

  const chain: string[] = [];
  let cur = current;
  let guard = 0;
  while (cur && guard < 10) {
    chain.unshift(`${cur.name} (${cur.tierType})`);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
    guard += 1;
  }
  if (chain.length > 1) lines.push(`Location in the world: ${chain.join(' → ')}`);

  if (movement) {
    const rangeLabel = movement.range === 0 ? 'unlimited' : `${movement.range} ${movement.unit}`;
    const costLabel = movement.costPerKm !== undefined && movement.costPerKm !== 1 ? `, costPerKm=${movement.costPerKm}` : '';
    const conditionsLabel = movement.conditions ? `, conditions: ${movement.conditions}` : '';
    lines.push(`Travel capability: mode=${movement.mode}, range=${rangeLabel}${costLabel}${conditionsLabel}`);
    const list = reachableLimit > 0 ? movement.reachable.slice(0, reachableLimit) : movement.reachable;
    if (list.length > 0) {
      lines.push(
        `Reachable by movement: ${list
          .map((r) => `${r.name} (${r.tierType}, ${r.costKm}km${r.direction ? ` ${r.direction}` : ''}) [id:${r.id}]`)
          .join(', ')}`,
      );
    } else {
      lines.push('Reachable by movement: none within range (special event / teleport required).');
    }
  }

  lines.push('── FULL MAP TREE ──');
  lines.push(
    renderFullMapTree(
      mapTree,
      movement ? new Set(movement.reachable.map((r) => r.id)) : undefined,
    ),
  );
  if (footer) lines.push(footer);
  return lines.join('\n');
}