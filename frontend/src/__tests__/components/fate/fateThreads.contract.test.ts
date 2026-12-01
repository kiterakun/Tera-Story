import { describe, expect, it } from 'vitest';
import {
  resolveGraphPhase,
  resolveChoiceIndex,
  resolveSourceChapter,
  resolveBackTarget,
  arcLabel,
  truncateLabel,
  isPeekableEdge,
} from '../../../components/fate/fateThreads.contract';
import type { ThreadEdge, ThreadNode } from '../../../services/fateThreadsApi';

/**
 * W4-S02 acceptance — the graph must distinguish "no data yet" (a first-run
 * playthrough) from a real failure, and every peek request must carry the
 * chapter id + choice index taken from the live payload.
 */

function node(id: string, chapterId: string, chapterIndex: number): ThreadNode {
  return {
    id,
    chapterId,
    chapterIndex,
    arcId: 'arc-1',
    arcIndex: 0,
    title: `Chapter ${chapterIndex}`,
    summary: '…',
    isCurrentPath: true,
    depth: chapterIndex,
    isCompleted: true,
  };
}

function edge(from: string, to: string, isChosen: boolean): ThreadEdge {
  return { from, to, choiceText: 'go left', choiceType: 'continue', isChosen, arcIndex: 0 };
}

const CHAPTERS = [node('n0', 'ch-0', 0), node('n1', 'ch-1', 1), node('n2', 'ch-2', 2)];

describe('resolveGraphPhase', () => {
  it('reports loading while the request is in flight', () => {
    expect(
      resolveGraphPhase({ nodes: [] }, { isLoading: true, error: null, nodeCount: 0 }),
    ).toBe('loading');
  });

  it('reports a real error when the request failed', () => {
    expect(
      resolveGraphPhase(null, { isLoading: false, error: 'Failed to load', nodeCount: 0 }),
    ).toBe('error');
  });

  it('reports no-data (not error) for a playthrough with no chapters yet', () => {
    // The first-run state: backend returns 200 with an empty graph.
    expect(
      resolveGraphPhase({ nodes: [] }, { isLoading: false, error: null, nodeCount: 0 }),
    ).toBe('no-data');
    expect(
      resolveGraphPhase(null, { isLoading: false, error: null, nodeCount: 0 }),
    ).toBe('no-data');
  });

  it('reports ready once at least one node exists', () => {
    expect(
      resolveGraphPhase({ nodes: [node('n0', 'ch-0', 0)] }, { isLoading: false, error: null, nodeCount: 1 }),
    ).toBe('ready');
  });

  it('prefers the error phase over no-data when both look applicable', () => {
    const phase = resolveGraphPhase({ nodes: [] }, { isLoading: false, error: 'boom', nodeCount: 0 });
    expect(phase).toBe('error');
  });
});

describe('peek request resolution (no hard-coded values)', () => {
  const edges = [
    edge('n0', 'n1', true),
    edge('n0', 'ghost-n0-1', false),
    edge('n0', 'ghost-n0-2', false),
    edge('n1', 'ghost-n1-0', false),
  ];

  it('derives choiceIndex from the edge position among its own chapter choices', () => {
    // Backend: `const choice = choices[choiceIndex]` — index into the source
    // chapter's choice array, not into the page's whole edge list. The chosen
    // edge is one of that chapter's choices too, so it holds an index.
    expect(resolveChoiceIndex(edges, edges[0]!)).toBe(0);
    expect(resolveChoiceIndex(edges, edges[1]!)).toBe(1);
    expect(resolveChoiceIndex(edges, edges[2]!)).toBe(2);
    expect(resolveChoiceIndex(edges, edges[3]!)).toBe(0);
  });

  it('derives currentChapterId from the edge source node', () => {
    expect(resolveSourceChapter(CHAPTERS, edges[1]!)?.chapterId).toBe('ch-0');
    expect(resolveSourceChapter(CHAPTERS, edges[3]!)?.chapterId).toBe('ch-1');
  });

  it('returns null when the source node is missing instead of guessing', () => {
    expect(resolveSourceChapter(CHAPTERS, edge('missing', 'ghost-1', false))).toBeNull();
  });

  it('never peeks the chosen path', () => {
    expect(isPeekableEdge(edges[0]!)).toBe(false);
    expect(isPeekableEdge(edges[1]!)).toBe(true);
  });
});

describe('back target (FE-02 — never navigate(-1) alone)', () => {
  it('goes back to the reader of the same playthrough', () => {
    expect(resolveBackTarget('pt-1')).toBe('/play/pt-1');
  });

  it('falls back to the world when the playthrough id is absent', () => {
    expect(resolveBackTarget(undefined, 'w-1')).toBe('/worlds/w-1');
    expect(resolveBackTarget(undefined)).toBe('/worlds');
  });

  it('never returns a bare -1 or an empty path', () => {
    expect(resolveBackTarget('pt-1')).not.toBe('');
    expect(resolveBackTarget(undefined)).not.toBe('/');
  });
});

describe('labels', () => {
  it('renders arc labels 1-based', () => {
    expect(arcLabel(0)).toBe('1');
    expect(arcLabel(4)).toBe('5');
  });

  it('truncates long node titles without splitting mid-word', () => {
    const long = 'A'.repeat(40);
    const short = truncateLabel(long, 28);
    expect(short.length).toBeLessThanOrEqual(29);
    expect(short.endsWith('…')).toBe(true);
    expect(truncateLabel('short', 28)).toBe('short');
  });
});