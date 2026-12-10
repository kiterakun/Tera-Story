import { streamText } from 'ai';
import type { AgentProviderOptions } from '../providers/registry';
import type { LanguageModel } from 'ai';
import { extractJson } from '../utils/jsonExtractor';
import { renderPrompt } from './prompts/renderPrompt';
import { IResourceTemplate } from '../types/world.types';
import { IDynamicStat } from '../types/character.types';

interface EnrichWorldResult {
  name: string;
  description: string;
  genre: string;
  /** Suggested world scale (multiverse | world | planet | super-continent). */
  mapScale?: string;
  /** Total world surface area (magnitude; Earth surface ≈ 510.1M is the average baseline). */
  totalArea?: number;
  /** Display unit for the area (e.g. 'km²', 'năm ánh sáng', 'AU'). */
  areaUnit?: string;
  resourceTemplates: IResourceTemplate[];
  specialItemTemplates?: Array<{
    category: string;
    description: string;
    fields: Array<{ name: string; type: 'text' | 'number' | 'enum'; options?: string[]; required?: boolean }>;
  }>;
  organizationTemplates?: Array<{
    type: string;
    description?: string;
    defaultStats: IResourceTemplate[];
  }>;
}

interface EnrichCharacterResult {
  characterName: string;
  characterDescription: string;
  suggestedStats: IDynamicStat[];
  background?: string;
  personality?: string;
  goals?: string;
  appearance?: string;
}

export async function enrichWorld(
  description: string,
  model: LanguageModel,
  language: string,
  mapScale?: string,
  providerOptions?: AgentProviderOptions
): Promise<EnrichWorldResult> {
  const system = renderPrompt('support-world.prompt.md', {
    language,
    mapScale: mapScale || 'not chosen yet (you must suggest the most fitting one)',
  });

  const runOnce = async (prompt: string): Promise<EnrichWorldResult> => {
    const result = streamText({
      model,
      providerOptions,
      system,
      prompt,
      temperature: 0.7,
    });
    const text = await result.text;
    return extractJson<EnrichWorldResult>(text);
  };

  // The user edits/trims the result in the wizard, so AI generation must be
  // ABUNDANT, not merely valid. The prompt targets a rich world (8–12
  // character stats, 6–8 special categories with 3–5 fields each, 5–7 org
  // types with 3–4 stats each; place-level stats are intentionally NOT
  // generated here — map nodes carry agent-authored dynamicStats via
  // upsertMapNodes since locationResourceTemplates was dropped from world
  // creation). This completeness gate
  // uses the same generous floors — a reply that is merely non-empty but
  // sparse (e.g. 2 stats / 1 category / 1 org type) triggers ONE corrective
  // regeneration instead of handing the wizard a thin world. The backend
  // schema floor remains ≥1 per kind; these floors are generation quality,
  // not validity.
  const RICH_FLOORS = {
    resources: 8,
    specialCategories: 6,
    specialFieldsPerCategory: 3,
    organizationTypes: 5,
    organizationStatsPerType: 3,
  } as const;

  const isRichEnough = (r: EnrichWorldResult): boolean =>
    Array.isArray(r.resourceTemplates) && r.resourceTemplates.length >= RICH_FLOORS.resources &&
    Array.isArray(r.specialItemTemplates) && r.specialItemTemplates.length >= RICH_FLOORS.specialCategories &&
    r.specialItemTemplates.every((t) => Array.isArray(t.fields) && t.fields.length >= RICH_FLOORS.specialFieldsPerCategory) &&
    Array.isArray(r.organizationTemplates) && r.organizationTemplates.length >= RICH_FLOORS.organizationTypes &&
    r.organizationTemplates.every((t) => Array.isArray(t.defaultStats) && t.defaultStats.length >= RICH_FLOORS.organizationStatsPerType);

  const shortfalls: string[] = [];
  const collectShortfalls = (r: EnrichWorldResult): string[] => {
    const out: string[] = [];
    const count = (v: unknown): number => (Array.isArray(v) ? v.length : 0);
    if (count(r.resourceTemplates) < RICH_FLOORS.resources) {
      out.push(`resourceTemplates: got ${count(r.resourceTemplates)}, need ${RICH_FLOORS.resources}–12 distinct character stats spanning body, power, mind, wealth, reputation, danger and world-specific systems (include a health-like stat)`);
    }
    if (count(r.specialItemTemplates) < RICH_FLOORS.specialCategories) {
      out.push(`specialItemTemplates: got ${count(r.specialItemTemplates)}, need ${RICH_FLOORS.specialCategories}–8 thematically distinct categories`);
    } else if (Array.isArray(r.specialItemTemplates) && r.specialItemTemplates.some((t) => !Array.isArray(t.fields) || t.fields.length < RICH_FLOORS.specialFieldsPerCategory)) {
      out.push(`specialItemTemplates.fields: every category needs ${RICH_FLOORS.specialFieldsPerCategory}–5 differentiated fields`);
    }
    if (count(r.organizationTemplates) < RICH_FLOORS.organizationTypes) {
      out.push(`organizationTemplates: got ${count(r.organizationTemplates)}, need ${RICH_FLOORS.organizationTypes}–7 types spanning the power landscape`);
    } else if (Array.isArray(r.organizationTemplates) && r.organizationTemplates.some((t) => !Array.isArray(t.defaultStats) || t.defaultStats.length < RICH_FLOORS.organizationStatsPerType)) {
      out.push(`organizationTemplates.defaultStats: every type needs ${RICH_FLOORS.organizationStatsPerType}–4 stats`);
    }
    return out;
  };

  const first = await runOnce(description);
  if (isRichEnough(first)) return first;

  shortfalls.push(...collectShortfalls(first));

  const second = await runOnce(
    `${description}\n\n=== CORRECTION REQUIRED — GENERATE A RICHER WORLD ===\nThe previous answer was too sparse. Shortfalls: ${shortfalls.join('; ')}. Regenerate the FULL world JSON at the SAME generous depth as your instructions in every kind — do not merely patch the listed arrays with one or two token entries, and do not return an empty array for any kind. The user will trim what they don't want; your job is abundance with distinct, non-duplicated entries that make the world feel alive.`,
  );
  return second;
}

export async function enrichCharacter(
  description: string,
  worldContext: string,
  model: LanguageModel,
  language: string,
  providerOptions?: AgentProviderOptions
): Promise<EnrichCharacterResult> {
  const result = streamText({
    model,
    providerOptions,
    system: renderPrompt('support-character.prompt.md', { language }),
    prompt: worldContext
      ? `Character idea: ${description}\n\n=== WORLD CONTEXT (LOOSE reference only — match the genre/tone, do NOT tie the character to specific places, factions, events, or lore) ===\n${worldContext}`
      : `Character idea: ${description}`,
    temperature: 0.7,
  });

  const text = await result.text;
  return extractJson<EnrichCharacterResult>(text);
}

export async function enrichChoices(
  context: string,
  model: LanguageModel,
  language: string,
  providerOptions?: AgentProviderOptions
): Promise<string[]> {
  const result = streamText({
    model,
    providerOptions,
    system: `You are a story continuation expert. Given the current story context, suggest 3 engaging choices for the reader. Respond ONLY with a valid JSON array of strings, e.g. ["choice 1", "choice 2", "choice 3"]. Language: ${language}`,
    prompt: context,
    temperature: 0.7,
  });

  const text = await result.text;
  return extractJson<string[]>(text);
}

export interface EnrichCustomChoiceResult {
  enrichedChoice: string;
  warnings: string[];
  isValid: boolean;
  suggestions: string[];
}

export async function enrichCustomChoice(
  customChoice: string,
  storyContext: string,
  worldContext: string,
  model: LanguageModel,
  language: string,
  providerOptions?: AgentProviderOptions
): Promise<EnrichCustomChoiceResult> {
  const result = streamText({
    model,
    providerOptions,
    system: `You are a story consistency expert and creative writing advisor. The user has written a custom choice for their interactive story. Your job is to:
1. Evaluate if this choice is logically consistent with the story so far and world rules.
2. If it breaks story logic, world rules, or character consistency, set isValid=false and explain WHY in warnings[].
3. Provide an enriched/improved version of the choice that fits better narratively.
4. Suggest 2-3 alternative choices the user might consider.

Respond ONLY with valid JSON matching this schema:
{
  "enrichedChoice": "string (improved version of user's choice)",
  "warnings": ["string (each warning about why the choice might break story logic)"],
  "isValid": true/false,
  "suggestions": ["string (alternative choice 1)", "string (alternative choice 2)"]
}

World context: ${worldContext}
Language: ${language}`,
    prompt: `User's custom choice: "${customChoice}"\n\nRecent story context:\n${storyContext}`,
    temperature: 0.7,
  });

  const text = await result.text;
  return extractJson<EnrichCustomChoiceResult>(text);
}

export interface GenerateWhispersResult {
  whispers: Array<{
    type: 'rumor' | 'letter' | 'diary' | 'news';
    content: string;
    relatedEntityType?: 'character' | 'location' | 'item' | 'arc';
    relatedEntityId?: string;
    attribution?: string;
  }>;
}

/**
 * Generate whispers for a playthrough when user returns after extended absence.
 * Called by the whispers API route after verifying the user was away > 24h.
 */
export async function generateWhispers(
  playthroughContext: string,
  daysAway: number,
  model: LanguageModel,
  language: string,
  providerOptions?: AgentProviderOptions
): Promise<GenerateWhispersResult> {
  const result = streamText({
    model,
    providerOptions,
    system: `You are a world storyteller for an interactive RPG novel. The player has been away for ${daysAway} day(s). Generate 3-5 short "whispers" — world news, rumors, letters, or diary entries about what happened in the world during their absence.

Whisper types:
- rumor: Hearsay from villagers or travelers (curious, mysterious tone)
- letter: A message from a known NPC (personal, urgent tone)
- diary: A diary entry from someone affected by events (reflective, nostalgic tone)
- news: A public announcement or news bulletin (informative, impactful tone)

Rules:
- Whispers MUST be consistent with the existing story context
- Each whisper should feel like the world continued without the player
- Include subtle hooks that make the player curious about what they missed
- Do NOT resolve major plot points — only hint at developments

Respond ONLY with valid JSON matching this schema:
{
  "whispers": [
    {
      "type": "rumor",
      "content": "string (50-500 characters, vivid and engaging)",
      "relatedEntityType": "character"|"location"|"item"|"arc",
      "relatedEntityId": "string (if mentioned in context)",
      "attribution": "string (NPC name or source, for rumor/letter types)"
    }
  ]
}

Language: ${language}`,
    prompt: playthroughContext,
    temperature: 0.9,
  });

  const text = await result.text;
  return extractJson<GenerateWhispersResult>(text);
}
