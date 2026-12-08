/**
 * Build a bounded excerpt of an arc's chapters for summarization prompts.
 *
 * Allocation walks NEWEST chapters first: under a total-char budget the old
 * ascending walk silently dropped the arc's ending (the climax) on long
 * arcs. Chapters are still rendered in chronological order once selected.
 * Each chapter is excerpted head+tail when longer than the per-chapter cap.
 * The choices presented at each chapter's end are appended verbatim so the
 * summary preserves the arc's decision points — above all the FINAL
 * chapter's ending options, which are where the next arc/chapter launches.
 */
export function buildArcExcerpt(
  chapters: Array<{
    content?: string;
    chapterIndex: number;
    choices?: Array<{ text: string; type?: string }>;
  }>,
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
    const choicesLine = ch.choices && ch.choices.length > 0
      ? `\n[Choices presented at this chapter's end: ${ch.choices.map((c) => `"${c.text}" (${c.type ?? 'continue'})`).join('; ')}]`
      : '';
    const block = `[Chapter ${ch.chapterIndex + 1}]\n${excerptOf(ch.content ?? '')}${choicesLine}`;
    if (total + block.length > totalCap && blocks.length > 0) break;
    blocks.push(block);
    total += block.length;
  }
  blocks.reverse();
  return blocks.join('\n---\n');
}
