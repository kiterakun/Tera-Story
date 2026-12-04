/**
 * Arc maturity guidance.
 *
 * An arc that runs too long starts to feel aimless and bloats the context the
 * writer must carry. Once an arc reaches ARC_END_THRESHOLD chapters, the writer
 * is nudged to start resolving open threads and steer toward a climax so the
 * arc can conclude soon (the reader can then summarize it, shrinking context).
 *
 * `chaptersInArc` is the number of chapters already written in the CURRENT arc.
 */

export type ArcPhase = 'ending' | null;

export const ARC_END_THRESHOLD = 30;

export function getArcPhase(chaptersInArc: number): ArcPhase {
  return chaptersInArc >= ARC_END_THRESHOLD ? 'ending' : null;
}

/** Guidance injected into the writer (Pass 1) prompt. */
export function buildArcEndWriterInstruction(chapterNumber: number): string {
  return `
=== ARC ENDING — BRING THIS ARC TO A HEAD (CHAPTER ${chapterNumber}) ===
This arc has run long. Start converging the story now:
- Begin resolving the arc's central conflict and open plot threads; do not introduce major NEW threads.
- Push toward a climax or decisive turning point within the next 1-3 chapters.
- Give the arc a clear sense of progress toward closure so it can be summarized and a new arc can begin.
- Keep the prose flowing and grounded; do not rush or skip the emotional payoff.
`;
}

/** Guidance injected into the context (director) agent prompt. */
export function buildArcEndContextInstruction(chapterNumber: number): string {
  return `
=== ARC ENDING — OUTLINE FOR CONVERGENCE (CHAPTER ${chapterNumber}) ===
This arc is long; plan this chapter to move the story toward the arc's conclusion:
- Prioritize resolving the central conflict and tying up open threads over opening new ones.
- Design "outline" and "currentScene" to build toward a climax or decisive turning point within 1-3 chapters.
- Keep "relevantPlotPoints" focused on threads that will be resolved as the arc closes.
`;
}