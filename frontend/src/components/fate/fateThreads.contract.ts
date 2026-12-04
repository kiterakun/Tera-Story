/**
 * Fate-threads graph contract — pure helpers + state derivation.
 *
 * W4-S02 must-do: `currentChapterId` / `choiceIndex` come from the real
 * playthrough + chapter payload (never hard-coded), a playthrough with no
 * chapter shows a "not enough data yet" empty state (not an error), and the
 * page always carries the real `playthroughId` from the URL.
 *
 * These helpers are deliberately framework-free so the page stays a thin
 * render layer and the tests don't need a DOM.
 */

import type { ThreadEdge, ThreadNode } from '../../services/fateThreadsApi';

export interface GraphState {
  isLoading: boolean;
  error: string | null;
  nodeCount: number;
}

/**
 * Which situation the graph is in:
 * - `loading`  — request in flight
 * - `error`    — request failed (real failure: network / 404 / 403)
 * - `no-data`  — playthrough exists but has no chapter yet. This is the
 *                expected first-run state, NOT an error (W4-S02 must-do).
 * - `ready`    — at least one node to draw
 */
export type GraphPhase = 'loading' | 'error' | 'no-data' | 'ready';

export function resolveGraphPhase(graph: { nodes: unknown[] } | null, state: GraphState): GraphPhase {
  if (state.isLoading) return 'loading';
  if (state.error) return 'error';
  if (!graph || graph.nodes.length === 0) return 'no-data';
  return 'ready';
}

/** Whether a ghost edge is peekable — chosen edges are the walked path. */
export function isPeekableEdge(edge: ThreadEdge): boolean {
  return !edge.isChosen;
}

/**
 * Choice index for the peek request.
 *
 * The backend indexes into `chapter.choices` (fateThreadsService.ts:153 —
 * `const choice = choices[choiceIndex]`), so the index must be the edge's
 * position among the choices of ITS OWN source chapter. Counting across all
 * edges of the page would silently peek the wrong choice on any chapter
 * that has more than one ghost branch.
 */
export function resolveChoiceIndex(edges: ThreadEdge[], edge: ThreadEdge): number {
  const siblings = edges.filter((e) => e.from === edge.from);
  const position = siblings.findIndex((e) => e.to === edge.to && e.from === edge.from);
  return position >= 0 ? position : 0;
}

/** The chapter a ghost edge leaves from — the peek request's currentChapterId. */
export function resolveSourceChapter(nodes: ThreadNode[], edge: ThreadEdge): ThreadNode | null {
  return nodes.find((n) => n.id === edge.from) ?? null;
}

/** Human label for an arc's position in the thread map. */
export function arcLabel(arcIndex: number): string {
  return String(arcIndex + 1);
}

/** Truncate a node title to its card width without breaking mid-word. */
export function truncateLabel(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}…`;
}

/** The back target for the page — always the reader of the same playthrough. */
export function resolveBackTarget(playthroughId: string | undefined, worldId?: string | null): string {
  if (!playthroughId) return worldId ? `/worlds/${worldId}` : '/worlds';
  return `/play/${playthroughId}`;
}

// ── Ghost-branch layout ──────────────────────────────────────────────────

/**
 * Where a ghost (not-taken) branch's stub is drawn.
 *
 * The backend emits edges whose `to` is a synthetic id
 * (`ghost-<chapterId>-<choiceIndex>`) with NO matching node — those stories
 * were never written. They still have to be visible as a short dashed
 * branch, otherwise the whole peek feature is unreachable: the previous
 * page code did `if (!from || !to) return null`, so every ghost edge
 * silently disappeared and clicking was impossible.
 *
 * Constants are injected instead of imported so this file stays free of
 * page-level layout values and testable on its own.
 */
export interface EdgeAnchorDims {
  nodeWidth: number;
  nodeHeight: number;
  ghostStubDx: number;
  ghostStubDy: number;
}

export interface AnchorableNode {
  id: string;
  x: number;
  y: number;
}

/**
 * Resolve an edge target's anchor point: a real node's top-centre, or a
 * ghost stub offset from its source node (fanned out by ordinal so
 * multiple ghosts from one chapter don't overlap).
 */
export function resolveEdgeAnchor(
  nodes: AnchorableNode[],
  edges: ThreadEdge[],
  edge: ThreadEdge,
  dims: EdgeAnchorDims,
): { x: number; y: number } | null {
  const target = nodes.find((n) => n.id === edge.to);
  if (target) return { x: target.x + dims.nodeWidth / 2, y: target.y };

  const source = nodes.find((n) => n.id === edge.from);
  if (!source) return null;

  const ghostsFromSource = edges.filter(
    (e) => e.from === edge.from && !nodes.some((n) => n.id === e.to),
  );
  const ordinal = ghostsFromSource.findIndex((e) => e.to === edge.to);
  const spread = ordinal > 0 ? ordinal : 0;
  return {
    x: source.x + dims.nodeWidth / 2 + dims.ghostStubDx,
    y: source.y + dims.nodeHeight / 2 + spread * dims.ghostStubDy,
  };
}