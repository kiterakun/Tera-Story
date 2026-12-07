/**
 * Build a bounded excerpt of an arc's chapters for summarization prompts.
 *
 * Allocation walks NEWEST chapters first: under a total-char budget the old
 * ascending walk silently dropped the arc's ending (the climax) on long
 * arcs. Chapters are still rendered in chronological order once selected.
 * Each chapter is excerpted head+tail when longer than the per-chapter cap.
 */
export function buildArcExcerpt(
  chapters: Array<{ content?: string; chapterIndex: number }>,
  totalCap = 120_000,
  perChapterCap = 6000,
): string {
  const excerptOf = (raw: string): string =>
    raw.length > perChapterCap
      ? `${raw.slice(0, Math.floor(perChapterCap / 2))}…${raw.slice(-Math.floor(perChapterCap / 2))}`
      : raw;

  const blocks: string[] = [];
  let total = 0;
  for (let i = chapters.length - 1; i >= 0; i--) {
    const ch = chapters[i]!;
    const block = `[Chapter ${ch.chapterIndex + 1}]\n${excerptOf(ch.content ?? '')}`;
    if (total + block.length > totalCap && blocks.length > 0) break;
    blocks.push(block);
    total += block.length;
  }
  blocks.reverse();
  return blocks.join('\n---\n');
}
