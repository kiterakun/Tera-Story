/**
 * Narrative style — the single axis that replaces the old danger/romance/comedy
 * sliders in Director Mode. Three mutually-exclusive voices:
 *
 *   - 'storytelling' : plain, flowing, momentum-driven, concrete. Almost no
 *                      abstraction. Maximum accessibility.
 *   - 'deep'         : literary, layered, symbolic. Rich interiority and
 *                      metaphor — but always anchored so the reader never gets
 *                      lost.
 *   - 'balanced'     : storytelling as the base, with measured, deliberate
 *                      depth. Abstraction is used sparingly and always grounded
 *                      in concrete detail. (default)
 *
 * All three share the SAME structure and the SAME clarity guardrail so the
 * prompts stay consistent and never contradict one another. The only difference
 * is the DEGREE of abstraction/depth.
 *
 * Precedence: the OPENING CHAPTER directive (see openingPhase.ts) overrides this
 * voice for the first chapter only — the opening must always stay accessible while
 * it introduces the world and the protagonist.
 */

export type NarrativeStyle = 'storytelling' | 'deep' | 'balanced';

export function isNarrativeStyle(value: unknown): value is NarrativeStyle {
  return value === 'storytelling' || value === 'deep' || value === 'balanced';
}

const STYLE_ESENCE: Record<NarrativeStyle, string> = {
  storytelling:
    'Plain, flowing, propulsive storytelling. Clear concrete images, strong momentum, almost no abstraction. The reader should never stop to decode a sentence.',
  deep:
    'Literary, layered storytelling with real depth: symbolism, motif, and rich interiority. Emotion and theme run beneath the surface — but every abstract or figurative move is anchored to something concrete so the reader is never lost.',
  balanced:
    'Storytelling first, with measured depth woven in. Clear, flowing, propulsive prose; abstraction and metaphor are used sparingly and only to deepen a specific moment, always anchored to concrete detail.',
};

const STYLE_RULES: Record<NarrativeStyle, string[]> = {
  storytelling: [
    'Favour concrete, sensory, easy-to-picture language. If a word might make the reader pause to understand it, replace it with a simpler one.',
    'Keep momentum: every scene should move the reader forward. Do not stall on ornate description.',
    'Use metaphor and symbolism rarely, and only when instantly clear.',
    'Prioritise clarity and pace over literary ornament.',
  ],
  deep: [
    'Let theme, symbol, and recurring motifs surface beneath the action; reward the attentive reader without blocking the casual one.',
    'Use interiority — the protagonist\'s inner life, contradictions, and shifting perceptions — as a primary storytelling tool.',
    'Figurative and abstract language is welcome, but ALWAYS anchor it to a concrete image, sound, or sensation in the same breath so meaning stays clear.',
    'Vary rhythm deliberately: long, flowing passages for reflection; sharp, spare lines for tension.',
  ],
  balanced: [
    'Write with the clarity and momentum of pure storytelling as your default register.',
    'Add depth on purpose: one well-placed insight, symbol, or line of interiority per scene — not more.',
    'When you reach for an abstract or figurative phrase, ground it immediately in something the reader can see, hear, or feel.',
    'Never let depth slow the story to a crawl; clarity and pace come first, depth is the seasoning.',
  ],
};

const CLARITY_GUARDRAIL =
  'Clarity guardrail (applies to every style): the reader must always be able to follow the story on a first read. Depth is welcome; confusion is not. When in doubt, choose the clearer sentence.';

/** Writer (Pass 1) directive — injected at the top of the chapter prompt. */
export function buildNarrativeStyleWriterInstruction(style: NarrativeStyle): string {
  return `
=== NARRATIVE STYLE — ${style.toUpperCase()} (TOP PRIORITY) ===
Voice: ${STYLE_ESENCE[style]}
Rules:
${STYLE_RULES[style].map((r) => `- ${r}`).join('\n')}
- ${CLARITY_GUARDRAIL}
- If an OPENING CHAPTER directive is also present (chapter 1 only), it takes precedence: keep the opening accessible and establishing regardless of this style.
`;
}

/** Context (director) agent directive — shapes the outline and scene. */
export function buildNarrativeStyleContextInstruction(style: NarrativeStyle): string {
  return `
=== NARRATIVE STYLE — ${style.toUpperCase()} ===
Plan the outline, currentScene, and filteredContext to serve this voice:
${STYLE_RULES[style].map((r) => `- ${r}`).join('\n')}
- ${CLARITY_GUARDRAIL}
- If this is an opening chapter, keep the plan establishing and accessible; the opening onboarding takes precedence over this style.
`;
}