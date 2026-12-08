/**
 * Opening directive — ONLY the very first chapter (global index 0) gets one.
 *
 * Chapter 1 must introduce BOTH the world/setting AND the protagonist in a
 * single grounded, ordinary moment: the protagonist's small actions reveal
 * who they are while their senses reveal where/when this is and how the
 * world works. From chapter 2 on, there is NO opening directive — the
 * chapter is governed by continuity (the previous chapter's final moment +
 * the player's chosen action), so an opening override can never fight the
 * choice the reader just made.
 *
 * `chapterIndex` is the 0-based global chapter index within the playthrough.
 */

export type OpeningPhase = 'opening' | null;

export function getOpeningPhase(chapterIndex: number): OpeningPhase {
  return chapterIndex === 0 ? 'opening' : null;
}

/** Guidance injected into the writer (Pass 1) prompt. */
export function buildOpeningWriterInstruction(phase: OpeningPhase, chapterIndex: number): string {
  if (phase !== 'opening') return '';

  const chapterNumber = chapterIndex + 1;
  return `
=== TOP PRIORITY — OPENING CHAPTER: INTRODUCE THE WORLD AND THE PROTAGONIST (CHAPTER ${chapterNumber}) ===
The reader knows NOTHING yet. This chapter's job is to introduce BOTH the world and the protagonist — in ONE grounded moment, not two set pieces. This directive OVERRIDES any general instinct to open with action or a hook.
If the player's chosen action is provided for this chapter, open on THAT action/moment and use it as the vehicle for both introductions.

MANDATORY OPENING PATTERN:
1. Open on the protagonist in an ordinary, grounded moment of daily life (waking up, a morning routine, walking a familiar street, a simple errand or task — or the player's chosen action above).
2. Through the protagonist's actions, habits, and small choices, reveal WHO they are: their desires, fears, and values. Character is shown in what they DO, not narrated.
3. Through their senses and observations, reveal WHERE and WHEN this is and what the world is like — its look, mood, and one or two basic rules (magic, technology, society, dangers) — gradually, through lived experience rather than exposition.
4. End by hinting at ONE thing bigger beyond this ordinary moment — a small, low-stakes detail that something larger exists — so the reader's first choice has a springboard. Do NOT escalate or resolve it in this chapter.

HARD RULES (do not break):
- Do NOT open with dialogue, a fight, a chase, or any in-media-res action. The FIRST paragraph must establish setting and character, not plunge the reader into an event.
- Do NOT info-dump lore, and do NOT narrate the protagonist's backstory — reveal only what their present actions show.
- Keep the protagonist's full backstory and the main conflict for LATER chapters.
- Use plain, warm, accessible language — no obscure or abstract words in this chapter.
`;
}

/** Guidance injected into the context (director) agent prompt. */
export function buildOpeningContextInstruction(phase: OpeningPhase, chapterIndex: number): string {
  if (phase !== 'opening') return '';

  const chapterNumber = chapterIndex + 1;
  return `
=== OPENING PHASE — OUTLINE FOR THE FIRST CHAPTER (CHAPTER ${chapterNumber}) ===
This is the very first chapter. The reader knows nothing. Plan "outline", "currentScene", and "filteredContext" to introduce BOTH the world AND the protagonist in a single grounded moment:
- Plan a slow, immersive, ESTABLISHING start anchored on the protagonist in an ordinary moment (or on the player's chosen action, if one is given, used as that moment). Do NOT plan a mid-action or in-media-res opening (no fight, no tense standoff to open on).
- The protagonist's personality, desires, and values should surface through their actions and habits in this moment; the setting, era, and basic world rules should surface through their senses — gradually, not as exposition.
- Design a sensory, atmospheric "currentScene" that grounds the reader in the protagonist's ordinary world and the world's basic rules at the same time.
- End the outline on a small hint that something bigger exists; do NOT escalate or resolve it yet.
- Set "relevantPlotPoints" to an empty array — the story is still establishing itself.
- Keep the language grounded and accessible, not abstract.
`;
}
