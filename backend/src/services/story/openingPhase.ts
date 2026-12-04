/**
 * Opening roadmap for the first chapters of a story.
 *
 * The reader starts knowing nothing, so the opening eases them in gradually:
 *   - Chapters 0-1 (the first 1-2): introduce the WORLD & setting.
 *   - Chapters 2-3 (the next 1-2): introduce the MAIN CHARACTER.
 *   - Chapter 4+: normal story flow (initiating events onward).
 *
 * `chapterIndex` is the 0-based global chapter index within the playthrough.
 * The boundaries are intentionally soft — the guidance text tells the model to
 * treat them as "roughly the first 1-2 chapters" rather than a hard cut.
 */

export type OpeningPhase = 'world' | 'character' | null;

export function getOpeningPhase(chapterIndex: number): OpeningPhase {
  if (chapterIndex <= 1) return 'world';
  if (chapterIndex <= 3) return 'character';
  return null;
}

/** Guidance injected into the writer (Pass 1) prompt. */
export function buildOpeningWriterInstruction(phase: OpeningPhase, chapterIndex: number): string {
  const chapterNumber = chapterIndex + 1;

  if (phase === 'world') {
    return `
=== TOP PRIORITY — OPENING CHAPTER: ESTABLISH THE WORLD (CHAPTER ${chapterNumber}) ===
The reader knows NOTHING yet. This chapter's main job is to introduce the WORLD and setting — NOT to advance a plot. This directive OVERRIDES any general instinct to open with action or a hook.

MANDATORY OPENING PATTERN:
1. Open on the protagonist in an ordinary, grounded moment of daily life (waking up, a morning routine, walking a familiar street, a simple errand or task).
2. Through their senses and observations, reveal WHERE and WHEN this is and what the world is like — its look, mood, and one or two basic rules of how things work here (magic, technology, society, dangers).
3. Let one small, low-stakes detail hint that something bigger exists — but do NOT escalate or resolve it in this chapter.
4. Keep the protagonist's full backstory and the main conflict for LATER chapters.

HARD RULES (do not break):
- Do NOT open with dialogue, a fight, a chase, or any in-media-res action. The FIRST paragraph must establish setting and character, not plunge the reader into an event.
- Do NOT info-dump lore. Reveal the world gradually, through lived experience and the protagonist's eyes.
- Use plain, warm, accessible language — no obscure or abstract words in this chapter.
- The chapter may feel slower and quieter than a normal chapter. That is intended.
`;
  }

  if (phase === 'character') {
    return `
=== TOP PRIORITY — OPENING CHAPTER: INTRODUCE THE MAIN CHARACTER (CHAPTER ${chapterNumber}) ===
The world is now established. This chapter's main job is to introduce the MAIN CHARACTER. This directive OVERRIDES any general instinct to open with action or a hook.

MANDATORY OPENING PATTERN:
1. Open on the protagonist in a grounded, ordinary situation that lets their personality show through action, habit, and small choices.
2. Reveal who they are: their desires, fears, values, and personal stakes.
3. Surface a genuine internal conflict — what they want versus what they need.
4. End by hinting at the inciting incident that will launch the main plot (but do not start it yet).

HARD RULES (do not break):
- Do NOT open mid-action or on a tense exchange. The FIRST paragraph must ground us in the character and their normal world.
- Keep the prose flowing and easy to follow; deepen emotion without slipping into abstract, hard-to-grasp language.
- Keep expanding the world subtly in the background, but the character is the centre now.
`;
  }

  return '';
}

/** Guidance injected into the context (director) agent prompt. */
export function buildOpeningContextInstruction(phase: OpeningPhase, chapterIndex: number): string {
  const chapterNumber = chapterIndex + 1;

  if (phase === 'world') {
    return `
=== OPENING PHASE — OUTLINE FOR WORLD INTRODUCTION (CHAPTER ${chapterNumber}) ===
This is one of the first chapters (roughly the opening 1-2). The reader knows nothing. Plan "outline", "currentScene", and "filteredContext" to INTRODUCE THE WORLD first:
- Plan a slow, immersive, ESTABLISHING start. Do NOT plan a mid-action or in-media-res opening (no fight, no tense standoff to open on). The scene should begin by grounding the reader in the setting and everyday life.
- Reveal the world's setting, basic rules, and atmosphere organically through a normal activity or a small, low-stakes moment.
- Design a sensory, atmospheric "currentScene" that helps the reader understand the baseline of this world without feeling overwhelmed.
- Hold back the protagonist's full backstory and the main conflict; introduce only ONE new world facet this chapter.
- Set "relevantPlotPoints" to an empty array — the story is still establishing itself.
- Keep the language grounded and accessible, not abstract.
`;
  }

  if (phase === 'character') {
    return `
=== OPENING PHASE — OUTLINE FOR CHARACTER INTRODUCTION (CHAPTER ${chapterNumber}) ===
The world is now established; plan this chapter to INTRODUCE THE MAIN CHARACTER:
- Plan a grounded opening on the protagonist in an ordinary situation — do NOT open mid-action or on a tense exchange.
- The outline should centre on the protagonist's personality, motivations, fears, and internal conflict, revealed through action, habit, and dialogue.
- Design a "currentScene" that reveals character in a believable everyday context.
- Begin hinting at the inciting incident that will launch the main plot.
- Keep "relevantPlotPoints" minimal — a single early hook is fine.
`;
  }

  return '';
}