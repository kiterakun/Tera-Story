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
=== OPENING PHASE — WORLD INTRODUCTION (CHAPTER ${chapterNumber}) ===
This is one of the first chapters (roughly the opening 1-2). The reader knows NOTHING yet. Your FIRST job is to make them understand and feel the world before any plot kicks off.

CRITICAL — HOW TO OPEN THIS CHAPTER:
- Do NOT begin in the middle of an action, a fight, or a tense conversation. Do NOT open with a dramatic in-media-res hook. Instead, open by grounding the reader in the setting: where (and when) this is, what the world looks and feels like, and what ordinary life is like here.
- Anchor everything to the protagonist's senses and a small, relatable everyday moment (waking up, a morning routine, walking a familiar street, a simple task) so the world is introduced through lived experience, not a lecture.
- Reveal the world's basic rules, tone, and a little of its history/culture organically — one facet at a time. Never dump lore or terminology; the reader must never feel overwhelmed.
- Keep the protagonist's full backstory and the main conflict for later chapters; show only what this moment needs.
- Use clear, warm, accessible language (this is not the chapter for obscure or abstract words).
- End on a small, intriguing hook that makes the reader want to understand this world more — but the bulk of the chapter must be establishing, not action.
`;
  }

  if (phase === 'character') {
    return `
=== OPENING PHASE — CHARACTER INTRODUCTION (CHAPTER ${chapterNumber}) ===
The world is now established; this chapter shifts focus to the MAIN CHARACTER.

CRITICAL — HOW TO OPEN THIS CHAPTER:
- Do NOT drop the reader into mid-action or a tense exchange. Open on the protagonist in a grounded situation that lets their personality show.
- Reveal who they are through action, habit, and dialogue: their desires, fears, values, and personal stakes.
- Surface a genuine internal conflict — what they want versus what they need.
- Keep the prose flowing and easy to follow; deepen emotional layers without slipping into abstract, hard-to-grasp language.
- Keep expanding the world subtly in the background, but the character is the centre now.
- End on a moment that hints at the inciting incident to come.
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