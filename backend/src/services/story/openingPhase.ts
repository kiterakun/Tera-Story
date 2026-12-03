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
This is one of the first chapters (roughly the opening 1-2). The reader knows nothing yet, so ground them in the WORLD before anything else:
- Reveal the world's rules, geography, culture, and tone organically through the protagonist's senses and small everyday routines.
- Prioritize a clear, flowing, accessible narrative voice over dense literary language. Favour concrete, easy-to-picture images over abstract or obscure words.
- Introduce ONE new facet of the world at a time. Do NOT dump lore or terminology — the reader must never feel overwhelmed.
- Keep the protagonist's full backstory for later; show only what this moment requires.
- Close on a small, intriguing hook that makes the reader want to understand this world more.
`;
  }

  if (phase === 'character') {
    return `
=== OPENING PHASE — CHARACTER INTRODUCTION (CHAPTER ${chapterNumber}) ===
The world is now established; shift the focus to the MAIN CHARACTER:
- Reveal the protagonist's personality, desires, fears, and personal stakes through action and dialogue.
- Surface genuine internal conflict — what they want versus what they need.
- Keep the prose flowing and easy to follow; deepen emotional layers without slipping into abstract, hard-to-grasp language.
- Continue expanding the world subtly in the background, but the character is the centre now.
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
This is one of the first chapters (roughly the opening 1-2). Plan "outline", "currentScene", and "filteredContext" to INTRODUCE THE WORLD first:
- The outline must plan a slow, immersive start: reveal the world's setting, rules, and atmosphere organically through a normal activity or a small, compelling incident.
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
- The outline should centre on the protagonist's personality, motivations, fears, and internal conflict.
- Design a "currentScene" that reveals character through action, dialogue, and choice.
- Begin hinting at the inciting incident that will launch the main plot.
- Keep "relevantPlotPoints" minimal — a single early hook is fine.
`;
  }

  return '';
}