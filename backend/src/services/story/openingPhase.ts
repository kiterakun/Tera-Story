/**
 * Opening roadmap for the first chapters of a story.
 *
 * The reader starts knowing nothing, so the opening eases them in gradually.
 * CRITICAL: every opening chapter has a DISTINCT job — no two consecutive
 * chapters share the same directive. (The previous design mapped chapters 0-1
 * both to "world" and chapters 2-3 both to "character", which made the context
 * agent emit near-identical outlines and the writer re-tell the same chapter.)
 *
 *   - Chapter 1 (index 0): establish the WORLD & setting.
 *   - Chapter 2 (index 1): establish the PROTAGONIST (world is now known).
 *   - Chapter 3 (index 2): the INCITING INCIDENT that launches the plot.
 *   - Chapter 4 (index 3): first RISING ACTION — fallout + a real first choice.
 *   - Chapter 5+ (index >= 4): normal story flow.
 *
 * `chapterIndex` is the 0-based global chapter index within the playthrough.
 * Each instruction explicitly tells the model to CONTINUE from the previous
 * chapter and never re-narrate what the reader has already seen.
 */

export type OpeningPhase = 'world' | 'protagonist' | 'inciting' | 'rising' | null;

export function getOpeningPhase(chapterIndex: number): OpeningPhase {
  if (chapterIndex <= 0) return 'world';
  if (chapterIndex === 1) return 'protagonist';
  if (chapterIndex === 2) return 'inciting';
  if (chapterIndex === 3) return 'rising';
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

  if (phase === 'protagonist') {
    return `
=== TOP PRIORITY — OPENING CHAPTER: ESTABLISH THE PROTAGONIST (CHAPTER ${chapterNumber}) ===
The WORLD is already established (previous chapter). Do NOT re-establish the setting from scratch, and do NOT repeat the same scenes, weather, or daily-routine beats the reader has already seen. This chapter's main job is to reveal WHO the protagonist is. This directive OVERRIDES any general instinct to open with action or a hook.

MANDATORY OPENING PATTERN:
1. Open in a NEW, grounded situation (different from the previous chapter) that lets the protagonist's personality show through action, habit, and small choices.
2. Reveal who they are: their desires, fears, values, and personal stakes.
3. Surface a genuine internal conflict — what they want versus what they need.
4. End by hinting at the inciting incident that will launch the main plot (but do not start it yet).

HARD RULES (do not break):
- Do NOT open mid-action or on a tense exchange. The FIRST paragraph must ground us in the character.
- Keep expanding the world only subtly in the background; the character is the centre now.
- Continue the lived continuity of the story — the reader must feel time has moved forward, not looped back.
`;
  }

  if (phase === 'inciting') {
    return `
=== TOP PRIORITY — OPENING CHAPTER: THE INCITING INCIDENT (CHAPTER ${chapterNumber}) ===
The world and the protagonist are established. Do NOT repeat earlier establishing scenes or re-introduce what the reader already knows. This chapter's main job is the INCITING INCIDENT — the event that disrupts the protagonist's ordinary life and launches the main plot.

MANDATORY PATTERN:
1. Open by building on the small hint planted earlier — let the disruption arrive (a summons, a threat, a discovery, a loss, a stranger with news).
2. Force the protagonist to react; reveal character under pressure.
3. Raise the central story question that will drive the arc.
4. End on a decisive turning point or a choice that cannot be taken back.

HARD RULES (do not break):
- Do NOT re-tell events the reader has already witnessed — advance from them.
- The disruption must be NEW and concrete, not a vague sense that "something is coming".
- Keep the prose clear and propulsive.
`;
  }

  if (phase === 'rising') {
    return `
=== TOP PRIORITY — OPENING CHAPTER: FIRST RISING ACTION (CHAPTER ${chapterNumber}) ===
The inciting incident has already happened. Do NOT re-tell it or the establishing chapters. This chapter's main job is the immediate FALLOUT and the first real obstacle that follows from it.

MANDATORY PATTERN:
1. Open in the direct aftermath of the inciting incident — show consequences, not a recap.
2. Introduce the first genuine obstacle or antagonist pressure the protagonist must face.
3. Present a meaningful choice with real stakes; let the protagonist act on it.
4. End with the situation changed because of that choice.

HARD RULES (do not break):
- Do NOT reset to a calm, ordinary establishing scene — the story is now in motion.
- Do NOT summarize prior events back to the reader; trust that they were there.
- Keep momentum; this chapter should feel like the plot has begun in earnest.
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
This is the very first chapter. The reader knows nothing. Plan "outline", "currentScene", and "filteredContext" to INTRODUCE THE WORLD first:
- Plan a slow, immersive, ESTABLISHING start. Do NOT plan a mid-action or in-media-res opening (no fight, no tense standoff to open on). The scene should begin by grounding the reader in the setting and everyday life.
- Reveal the world's setting, basic rules, and atmosphere organically through a normal activity or a small, low-stakes moment.
- Design a sensory, atmospheric "currentScene" that helps the reader understand the baseline of this world without feeling overwhelmed.
- Hold back the protagonist's full backstory and the main conflict; introduce only ONE new world facet this chapter.
- Set "relevantPlotPoints" to an empty array — the story is still establishing itself.
- Keep the language grounded and accessible, not abstract.
`;
  }

  if (phase === 'protagonist') {
    return `
=== OPENING PHASE — OUTLINE FOR PROTAGONIST INTRODUCTION (CHAPTER ${chapterNumber}) ===
The world is already established. Do NOT plan another world-establishing chapter and do NOT repeat the previous chapter's scenes. Plan this chapter to reveal the PROTAGONIST:
- Plan a grounded opening on the protagonist in a NEW, ordinary situation (different from chapter 1) — do NOT open mid-action or on a tense exchange.
- The outline should centre on the protagonist's personality, motivations, fears, and internal conflict, revealed through action, habit, and dialogue.
- Design a "currentScene" that reveals character in a believable everyday context, clearly moved forward in time from the previous chapter.
- Begin hinting at the inciting incident that will launch the main plot.
- Keep "relevantPlotPoints" minimal — a single early hook is fine.
`;
  }

  if (phase === 'inciting') {
    return `
=== OPENING PHASE — OUTLINE FOR THE INCITING INCIDENT (CHAPTER ${chapterNumber}) ===
The world and protagonist are established. Do NOT repeat earlier establishing beats. Plan this chapter around the INCITING INCIDENT:
- Plan the concrete event that disrupts the protagonist's ordinary life and launches the main plot (build on the small hint planted earlier).
- Design an "outline" and "currentScene" that force a reaction and raise the central story question.
- Set "relevantPlotPoints" to the specific new threads this incident opens.
- End the outline on a decisive turning point.
`;
  }

  if (phase === 'rising') {
    return `
=== OPENING PHASE — OUTLINE FOR FIRST RISING ACTION (CHAPTER ${chapterNumber}) ===
The inciting incident has happened. Do NOT re-tell it. Plan this chapter around its immediate fallout:
- Plan the first real obstacle that follows from the inciting incident, and a meaningful choice with stakes.
- Design a "currentScene" set in the aftermath, with the situation already changed.
- Set "relevantPlotPoints" to the active consequences and the new pressure the protagonist faces.
- Do NOT reset to a calm establishing scene; the story is in motion.
`;
  }

  return '';
}