import { streamText } from 'ai';
import type { LanguageModel } from 'ai';
import { z } from 'zod';
import { extractJson } from '../utils/jsonExtractor';
import { renderPrompt } from './prompts/renderPrompt';
import { Chapter } from '../models/Chapter';
import { Arc } from '../models/Arc';
import { Character } from '../models/Character';
import { Item } from '../models/Item';
import { SpecialItem } from '../models/SpecialItem';
import { Playthrough } from '../models/Playthrough';
import { World } from '../models/World';
import { SpecialItemTemplate } from '../models/SpecialItemTemplate';
import { Relationship } from '../models/Relationship';
import { ConsequenceSeed } from '../models/ConsequenceSeed';
import { CombatEncounter } from '../models/CombatEncounter';
import { Organization } from '../models/Organization';
import type { IContextOutput } from '../types/agent.types';
import { Continent } from '../models/Continent';
import { Region } from '../models/Region';
import { Location } from '../models/Location';
import { getOpeningPhase, buildOpeningContextInstruction } from '../services/story/openingPhase';
import { getArcPhase, buildArcEndContextInstruction } from '../services/story/arcPhase';
import { isNarrativeStyle, buildNarrativeStyleContextInstruction } from '../services/story/narrativeStyle';

export interface ContextAgentParams {
  playthroughId: string;
  currentArcId?: string;
  playerChoice: string;
  userId: string;
  model: LanguageModel;
  language: string;
  /** How many recent chapters to load into context (default 5). */
  recentChapterLimit?: number;
}

export type ContextOutput = IContextOutput;

/** Default number of recent chapters from the current arc fed to the context
 *  agent. Overridable per call for tests and for arcs that need more history. */
export const DEFAULT_RECENT_CHAPTER_LIMIT = 5;

function getSystemPrompt(language: string): string {
  return renderPrompt('context.prompt.md', { language });
}

export async function runContextAgent(
  params: ContextAgentParams
): Promise<ContextOutput & { geography?: Record<string, unknown> }> {
  const { playthroughId, currentArcId, playerChoice, model, language } = params;
  const recentChapterLimit = params.recentChapterLimit ?? DEFAULT_RECENT_CHAPTER_LIMIT;

  // 1. Fetch playthrough → world
  const playthrough = await Playthrough.findById(playthroughId).lean();
  if (!playthrough) throw new Error('Playthrough not found');

  const world = await World.findById(playthrough.worldId).lean();
  if (!world) throw new Error('World not found');

  // 2. Fetch all characters, items, special items, relationships, consequences, combat, continents in parallel
  // Explicitly filter archived entities for clarity (pre-hooks also handle this)
  const [characters, items, specialItems, specialItemTemplates, relationships, allConsequences, activeCombatDoc, continents, organizations] = await Promise.all([
    Character.find({ playthroughId, archivedAt: null }).lean(),
    Item.find({ playthroughId, archivedAt: null }).lean(),
    SpecialItem.find({ playthroughId, archivedAt: null }).lean(),
    SpecialItemTemplate.find({ worldId: playthrough.worldId }).lean(),
    Relationship.find({ playthroughId }).lean(),
    ConsequenceSeed.find({ playthroughId, activated: false }).lean(),
    CombatEncounter.findOne({ playthroughId, status: 'active' }).lean(),
    Continent.find({ worldId: playthrough.worldId }).lean(),
    Organization.find({ playthroughId, archivedAt: null }).lean(),
  ]);

  // 2b. Build geography data from player's actual location
  let geography: {
    currentContinent: { name: string; description: string; terrainType: string };
    currentRegion: { name: string; description: string; terrainType: string; dangerLevel: number } | null;
    currentLocation: { name: string; type: string; description: string; status: string; dynamicStats: Record<string, string | number | boolean> } | null;
    nearbyLocations: { name: string; type: string; description: string; status: string; dynamicStats: Record<string, string | number | boolean> }[];
  } | undefined;

  if (playthrough.currentLocationId) {
    // Resolve player's actual geography from currentLocationId
    const currentLocation = await Location.findById(playthrough.currentLocationId).lean();
    if (currentLocation) {
      const currentRegion = await Region.findById(currentLocation.regionId).lean();
      const currentContinent = currentRegion
        ? await Continent.findById(currentRegion.continentId).lean()
        : null;

      // Get playthrough-specific locations in the same region (excluding current)
      const nearbyLocations = await Location.find({
        regionId: currentLocation.regionId,
        playthroughId,
        status: { $in: ['known', 'visited'] },
        _id: { $ne: currentLocation._id },
        archivedAt: null,
      }).lean();

      const locDynStats = (loc: { dynamicStats?: Array<{ k: string; v: string | number | boolean }> }) =>
        Object.fromEntries((loc.dynamicStats || []).map(s => [s.k, s.v]));

      geography = {
        currentContinent: currentContinent
          ? { name: currentContinent.name, description: currentContinent.description, terrainType: currentContinent.terrainType }
          : { name: 'Unknown', description: '', terrainType: 'plains' },
        currentRegion: currentRegion
          ? { name: currentRegion.name, description: currentRegion.description, terrainType: currentRegion.terrainType, dangerLevel: currentRegion.dangerLevel }
          : null,
        currentLocation: { name: currentLocation.name, type: currentLocation.type, description: currentLocation.description, status: currentLocation.status, dynamicStats: locDynStats(currentLocation) },
        nearbyLocations: nearbyLocations.map(l => ({ name: l.name, type: l.type, description: l.description, status: l.status, dynamicStats: locDynStats(l) })),
      };
    }
  } else {
    // Fallback: no currentLocationId set, use first continent/region
    const firstContinent = continents[0];
    if (firstContinent) {
      const continentRegions = await Region.find({ continentId: firstContinent._id }).lean();
      const firstRegion = continentRegions[0];
      let nearbyLocations: { name: string; type: string; description: string; status: string; dynamicStats: Record<string, string | number | boolean> }[] = [];
      if (firstRegion) {
        nearbyLocations = (await Location.find({
          regionId: firstRegion._id,
          playthroughId,
          status: { $in: ['known', 'visited'] },
          archivedAt: null,
        }).lean()).map(l => ({
          name: l.name, type: l.type, description: l.description, status: l.status,
          dynamicStats: Object.fromEntries(((l as { dynamicStats?: Array<{ k: string; v: string | number | boolean }> }).dynamicStats || []).map(s => [s.k, s.v])),
        }));
      }
      geography = {
        currentContinent: { name: firstContinent.name, description: firstContinent.description, terrainType: firstContinent.terrainType },
        currentRegion: firstRegion
          ? { name: firstRegion.name, description: firstRegion.description, terrainType: firstRegion.terrainType, dangerLevel: firstRegion.dangerLevel }
          : null,
        currentLocation: null,
        nearbyLocations,
      };
    }
  }

  // 3. Fetch chapters from current arc.
  // Default (no limit): read the WHOLE arc so the context agent sees the full
  // arc, not just the last few chapters. A per-call `recentChapterLimit` still
  // caps it for tests or when a caller explicitly wants a window.
  let recentChapters: Array<{ content: string; chapterIndex: number }> = [];
  if (currentArcId) {
    if (recentChapterLimit) {
      recentChapters = await Chapter.find({ arcId: currentArcId })
        .sort({ chapterIndex: -1 })
        .limit(recentChapterLimit)
        .select('content chapterIndex')
        .lean();
      // Reverse so they're in chronological order
      recentChapters.reverse();
    } else {
      recentChapters = await Chapter.find({ arcId: currentArcId })
        .sort({ chapterIndex: 1 })
        .select('content chapterIndex')
        .lean();
    }
  }
  const arcChapterCount = recentChapters.length;

  // First chapter of a NEW arc: the current arc has no chapters yet. Pull the
  // final chapter of the previous (completed) arc so the context agent — and
  // therefore the writer — has the actual preceding prose for a seamless,
  // consistent continuation (not just a summary).
  let bridgeChapter: { content: string; chapterIndex: number } | null = null;
  if (arcChapterCount === 0) {
    const prevArc = await Arc.findOne({ playthroughId, status: 'completed' })
      .sort({ arcIndex: -1 })
      .select('_id')
      .lean();
    if (prevArc) {
      const lastCh = await Chapter.findOne({ arcId: prevArc._id })
        .sort({ chapterIndex: -1 })
        .select('content chapterIndex')
        .lean();
      if (lastCh) {
        bridgeChapter = {
          content: lastCh.content ?? '',
          chapterIndex: lastCh.chapterIndex,
        };
      }
    }
  }

  // 4. Fetch previous arcs (summary only)
  const previousArcs = await Arc.find({
    playthroughId,
    status: 'completed',
  })
    .sort({ arcIndex: 1 })
    .select('title summary arcIndex')
    .lean();

  // 5. Build user prompt with ALL world data
  const isColdStart = recentChapters.length === 0 && !bridgeChapter;

  // World info including resource templates AND special item templates
  const worldInfo = [
    `World: ${world.name}`,
    `Genre: ${world.genre}`,
    `Description: ${world.description}`,
    world.resourceTemplates.length > 0
      ? `Resource Templates: ${world.resourceTemplates.map((t) => `${t.key} (${t.type})`).join(', ')}`
      : '',
    specialItemTemplates.length > 0
      ? `Special Item Categories: ${specialItemTemplates.map((t) => `${t.category} — ${t.description}`).join('; ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  // Character info with all dynamic stats + status
  const characterInfo = characters
    .map((c) => {
      const stats = c.dynamicStats
        .map((s) => `${s.k}=${s.v}`)
        .join(', ');
      const statusTag = (c as { status?: string }).status && (c as { status?: string }).status !== 'active' ? ` [STATUS: ${(c as { status?: string }).status!.toUpperCase()}]` : '';
      return `- ${c.name} (${c.role}${statusTag}): ${c.description}${stats ? ` [${stats}]` : ''}`;
    })
    .join('\n');

  // Items info with status
  const itemsInfo =
    items.length > 0
      ? items
          .map((i) => {
            const ownerChar = i.ownerId
              ? characters.find((c) => c._id.toString() === i.ownerId?.toString())
              : null;
            const statusTag = (i as { status?: string }).status && (i as { status?: string }).status !== 'active' ? ` [STATUS: ${(i as { status?: string }).status!.toUpperCase()}]` : '';
            return `- ${i.name} (${i.rarity ?? 'common'}${statusTag}): ${i.description}${ownerChar ? ` [owned by ${ownerChar.name}]` : ''}`;
          })
          .join('\n')
      : 'No items yet.';

  // Special items info with status
  const specialItemsInfo =
    specialItems.length > 0
      ? specialItems
          .map((si) => {
            const ownerChar = si.ownerId
              ? characters.find((c) => c._id.toString() === si.ownerId?.toString())
              : null;
            const statusTag = (si as { status?: string }).status && (si as { status?: string }).status !== 'active' ? ` [STATUS: ${(si as { status?: string }).status!.toUpperCase()}]` : '';
            return `- ${si.name} [${si.category}] (${si.rarity}${statusTag}): ${si.description}${ownerChar ? ` [owned by ${ownerChar.name}]` : ''}`;
          })
          .join('\n')
      : 'No special items yet.';

  const arcSummaries =
    previousArcs.length > 0
      ? previousArcs
          .map(
            (a) =>
              `Arc ${a.arcIndex}: "${a.title}" — ${a.summary || 'No summary'}`
          )
          .join('\n')
      : 'No previous arcs.';

  const chapterTextsParts: string[] = [];
  if (bridgeChapter) {
    chapterTextsParts.push(
      `[End of previous arc — Chapter ${bridgeChapter.chapterIndex + 1}]\n${bridgeChapter.content}`
    );
  }
  if (recentChapters.length > 0) {
    chapterTextsParts.push(
      recentChapters
        .map((ch) => `[Chapter ${ch.chapterIndex}]\n${ch.content}`)
        .join('\n---\n')
    );
  }
  const chapterTexts =
    chapterTextsParts.length > 0
      ? chapterTextsParts.join('\n---\n')
      : 'No chapters yet (beginning of story).';

  // --- Relationship info ---
  const relationshipInfo = relationships.length > 0
    ? relationships.map((r) => {
        const charA = characters.find((c) => c._id.toString() === r.characterA.toString());
        const charB = characters.find((c) => c._id.toString() === r.characterB.toString());
        return `- ${charA?.name || '?'} ↔ ${charB?.name || '?'}: ${r.type} (intensity: ${r.intensity})`;
      }).join('\n')
    : 'No established relationships yet.';

  // --- Mature consequence seeds ---
  const chapterCount = await Chapter.countDocuments({ playthroughId });
  const matureSeeds = allConsequences.filter(
    (s) => chapterCount >= s.triggerChapterIndex + s.minChapterDelay
  );
  const consequencesInfo = matureSeeds.length > 0
    ? matureSeeds.map((s) => `- [${s.impact.toUpperCase()}] ${s.description} (planted in chapter ${s.triggerChapterIndex + 1}, tags: ${s.tags.join(', ')})`).join('\n')
    : 'No mature consequences.';

  // --- Active combat ---
  const combatInfo = activeCombatDoc
    ? `ACTIVE COMBAT: ${activeCombatDoc.context}\nCombatants: ${activeCombatDoc.combatants.map((c) => `${c.name} (${c.side}) HP:${c.currentHp}/${c.maxHp}`).join(', ')}\nRounds played: ${activeCombatDoc.rounds.length}`
    : '';

  let geographyInfo = '';
  if (geography) {
    geographyInfo = [
      '=== GEOGRAPHY ===',
      `Current Continent: ${geography.currentContinent.name} — ${geography.currentContinent.description} (${geography.currentContinent.terrainType})`,
      geography.currentRegion ? `Current Region: ${geography.currentRegion.name} — ${geography.currentRegion.description} (terrain: ${geography.currentRegion.terrainType}, danger: ${geography.currentRegion.dangerLevel})` : null,
      geography.currentLocation ? `Current Location: ${geography.currentLocation.name} (${geography.currentLocation.type}) — ${geography.currentLocation.description} [${geography.currentLocation.status}]` : null,
      geography.nearbyLocations.length > 0 ? `Nearby Locations: ${geography.nearbyLocations.map(l => `${l.name} (${l.type}, ${l.status})`).join(', ')}` : null,
    ].filter(Boolean).join('\n');
  }

  // --- Organizations info ---
  const organizationsInfo = organizations.length > 0
    ? organizations.map((o) => {
        const stats = o.dynamicStats.map((s) => `${s.k}=${s.v}`).join(', ');
        const memberCount = Array.isArray(o.memberIds) ? o.memberIds.length : 0;
        const statusTag = o.status !== 'active' ? ` [STATUS: ${o.status.toUpperCase()}]` : '';
        return `- ${o.name} (${o.type}${statusTag}): ${o.description}${stats ? ` [${stats}]` : ''} [${memberCount} members]`;
      }).join('\n')
    : 'No organizations established yet.';

  // --- Story premise ---
  const premiseInfo = playthrough.premise
    ? `The player has described their desired story direction: "${playthrough.premise}"`
    : '';

  // --- Director mode settings (referenced in userPrompt template below) ---
  const director = playthrough.directorSettings ?? { tone: 'balanced', pacing: 'normal', narrativeStyle: 'balanced' };
  const narrativeStyle = isNarrativeStyle(director.narrativeStyle) ? director.narrativeStyle : 'balanced';
  const directorInfo = `\n=== DIRECTOR MODE ===\nTone: ${director.tone}\nPacing: ${director.pacing}\nNarrative Style: ${narrativeStyle}\nLean into these when crafting the outline and scene.`;
  const directorInstruction = `\n=== DIRECTOR INSTRUCTIONS ===\nTone: ${director.tone === 'whimsical' ? 'Be playful, witty, and slightly absurd; favor humor and irony.' : director.tone === 'serious' ? 'Lean into gravitas, moral stakes, and consequences. Avoid irony or breaking the fourth wall.' : 'Balance gravitas with warmth and humor.'}\nPacing: ${director.pacing === 'fast' ? 'Move the plot forward each chapter with new developments.' : director.pacing === 'slow' ? 'Savor the moment; linger on atmosphere and inner thought.' : 'Balance momentum with breathing room.'}\n${buildNarrativeStyleContextInstruction(narrativeStyle)}`;

  // --- Opening phase outline instructions (gradual onboarding) ---
  // `chapterCount` counts the placeholder chapter that prepareChapterGeneration
  // already created for the chapter being generated, so the 0-based index of
  // that chapter is `chapterCount - 1`. This MUST match writerAgent, which
  // reads `chapter.chapterIndex` (0-based) directly — otherwise the context
  // outline and the written prose would target different opening phases.
  const currentChapterIndex = Math.max(0, chapterCount - 1);
  const openingPhase = getOpeningPhase(currentChapterIndex);
  const openingContextInstruction = buildOpeningContextInstruction(
    openingPhase,
    currentChapterIndex
  );
  const arcPhase = getArcPhase(arcChapterCount);
  const arcEndContextInstruction =
    arcPhase === 'ending' ? buildArcEndContextInstruction(currentChapterIndex + 1) : '';
  console.log(`[Context] chapterCount=${chapterCount} chapterIndex=${currentChapterIndex} openingPhase=${openingPhase ?? 'none'} arcChapters=${arcChapterCount} arcPhase=${arcPhase ?? 'none'}`);

  const userPrompt = `
Language: ${language}
Player's choice: "${playerChoice}"
${premiseInfo ? `\n=== STORY PREMISE ===\n${premiseInfo}\n` : ''}${directorInfo}${directorInstruction}
=== WORLD ===
${worldInfo}

=== CHARACTERS ===
${characterInfo || 'No characters yet.'}

=== RELATIONSHIPS ===
${relationshipInfo}

=== ITEMS (INVENTORY) ===
${itemsInfo}

=== SPECIAL ITEMS (SKILLS / TECHNIQUES / ETC.) ===
${specialItemsInfo}

=== ORGANIZATIONS (FACTIONS / GROUPS) ===
${organizationsInfo}

=== MATURE CONSEQUENCES (Butterfly Effect — incorporate these into the story when appropriate) ===
${consequencesInfo}

${combatInfo ? `=== ACTIVE COMBAT ===\n${combatInfo}\n` : ''}${geographyInfo ? `${geographyInfo}\n` : ''}=== PREVIOUS ARC SUMMARIES ===
${arcSummaries}

=== RECENT CHAPTERS ===
${bridgeChapter ? `The current arc just began and has no chapters yet. The FINAL chapter of the previous arc is included first below — read it carefully and continue the story SEAMLESSLY from exactly where it ended (same scene, mood, character positions, and unresolved tension). Do not recap or restart; flow directly on.\n\n` : ''}${isColdStart ? 'This is the very beginning of the story. No chapters have been written yet.' : chapterTexts}

${openingContextInstruction}

${arcEndContextInstruction}

Based on the player's choice and the FULL story state above (including all items, special items, character stats, relationships, organizations, consequences, and world templates), produce the JSON context for the next chapter writer.
`.trim();

  // 6. Call generateText then parse JSON robustly
  // We use streamText and robust JSON extraction because some providers/models
  // (like reasoning models) ignore stream:false or force SSE streams.
  // Using streamText lets the SDK properly parse chunks, then we await the full text.
  const result = streamText({
    model,
    system: getSystemPrompt(language),
    prompt: userPrompt,
    temperature: 0.3,
  });

  const text = await result.text;
  const usage = await result.usage;

  // Robust input-token count. Some providers (notably OpenAI-compatible /
  // self-hosted) omit `inputTokens`, which would otherwise persist as 0 and
  // make the reader's context meter read 0. Fall back to totalTokens, then to
  // a characters/4 estimate of the actual prompt so the value is never 0.
  const rawInputTokens = usage?.inputTokens ?? usage?.totalTokens ?? 0;
  const estimatedInputTokens = Math.ceil(
    (userPrompt.length + getSystemPrompt(language).length) / 4,
  );
  const inputTokens =
    typeof rawInputTokens === 'number' && rawInputTokens > 0
      ? rawInputTokens
      : estimatedInputTokens;

  // Robust JSON extraction: handles <think> blocks, markdown fences, leading text
  const parsed = extractJson(text);

  // Validate with Zod for safety
  const contextOutputSchema = z.object({
    outline: z.string(),
    filteredContext: z.string(),
    activeCharacters: z.array(z.string()),
    currentScene: z.string(),
    relevantPlotPoints: z.array(z.string()),
    geography: z.object({
      currentContinent: z.string().optional().nullable(),
      currentRegion: z.string().optional().nullable(),
      currentLocation: z.string().optional().nullable(),
      nearbyLocations: z.array(z.string()).optional(),
      travelOptions: z.array(z.string()).optional(),
    }).optional(),
  });

  const validated = contextOutputSchema.parse(parsed);


  // Build full character refs from DB — authoritative source of truth.
  // Include ALL DB characters to prevent missed entities, but mark which
  // ones the context agent flagged as scene-relevant so the writer can
  // prioritize them.
  const llmActiveNames = new Set(validated.activeCharacters);
  const activeCharacterRefs = characters.map((c) => ({
    name: c.name,
    role: c.role as 'protagonist' | 'npc',
    status: (c as { status?: string }).status ?? 'active',
    sceneRelevant: llmActiveNames.has(c.name),
    description: c.description,
    dynamicStats: Object.fromEntries(c.dynamicStats.map((s) => [s.k, s.v])),
    background: (c as { background?: string }).background || '',
    personality: (c as { personality?: string }).personality || '',
    goals: (c as { goals?: string }).goals || '',
    appearance: (c as { appearance?: string }).appearance || '',
  }));

  // Build structured entity refs directly from DB (authoritative, not LLM-summarized)
  const existingItems = items.map((i) => {
    const ownerChar = i.ownerId
      ? characters.find((c) => c._id.toString() === i.ownerId?.toString())
      : null;
    return {
      name: i.name,
      rarity: i.rarity ?? 'common',
      status: (i as { status?: string }).status ?? 'active',
      owner: ownerChar?.name,
    };
  });

  const existingSpecialItems = specialItems.map((si) => {
    const ownerChar = si.ownerId
      ? characters.find((c) => c._id.toString() === si.ownerId?.toString())
      : null;
    return {
      name: si.name,
      rarity: si.rarity ?? 'common',
      status: (si as { status?: string }).status ?? 'active',
      category: si.category,
      owner: ownerChar?.name,
    };
  });

  // Build relationship refs
  const relationshipRefs = relationships.map((r) => {
    const charA = characters.find((c) => c._id.toString() === r.characterA.toString());
    const charB = characters.find((c) => c._id.toString() === r.characterB.toString());
    return {
      characterA: charA?.name || 'Unknown',
      characterB: charB?.name || 'Unknown',
      type: r.type,
      intensity: r.intensity,
    };
  });

  // Build mature consequence refs
  const consequenceRefs = matureSeeds.map((s) => ({
    description: s.description,
    impact: s.impact,
    tags: s.tags,
    triggerChapterIndex: s.triggerChapterIndex,
  }));

  // Build active combat ref
  const activeCombat = activeCombatDoc
    ? {
        combatId: activeCombatDoc._id.toString(),
        context: activeCombatDoc.context,
        status: activeCombatDoc.status,
        combatants: activeCombatDoc.combatants.map((c) => ({
          name: c.name,
          side: c.side,
          currentHp: c.currentHp,
          maxHp: c.maxHp,
          defeated: c.defeated,
        })),
        availableActions: activeCombatDoc.availableActions,
        roundCount: activeCombatDoc.rounds.length,
      }
    : null;

  // Build organization refs from DB
  const organizationRefs = organizations.map((o) => ({
    name: o.name,
    type: o.type,
    status: o.status,
    description: o.description,
    goals: (o as { goals?: string }).goals || '',
    structure: (o as { structure?: string }).structure || '',
    dynamicStats: Object.fromEntries((o.dynamicStats || []).map((s) => [s.k, s.v])),
    memberCount: Array.isArray(o.memberIds) ? o.memberIds.length : 0,
  }));

  return {
    outline: validated.outline ?? '',
    filteredContext: validated.filteredContext ?? '',
    premise: playthrough.premise || undefined,
    directorSettings: playthrough.directorSettings ?? undefined,
    activeCharacters: activeCharacterRefs,
    existingItems,
    existingSpecialItems,
    specialItemTemplateCategories: specialItemTemplates.map((t) => ({
      category: t.category,
      description: t.description,
      fields: (t.fields || []).map((f) => ({
        name: f.name,
        type: f.type,
        ...(f.options && f.options.length > 0 ? { options: f.options } : {}),
        ...(f.required ? { required: f.required } : {}),
      })),
    })),
    resourceTemplates: (world.resourceTemplates || []).map((t) => ({
      key: t.key,
      type: t.type,
      ...(t.min !== undefined ? { min: t.min } : {}),
      ...(t.max !== undefined ? { max: t.max } : {}),
      ...(t.defaultValue !== undefined ? { defaultValue: t.defaultValue } : {}),
      ...(t.options && t.options.length > 0 ? { options: t.options } : {}),
    })),
    locationResourceTemplates: ((world as { locationResourceTemplates?: Array<{ key: string; type: string; min?: number; max?: number; defaultValue?: string | number; options?: string[] }> }).locationResourceTemplates || []).map((t) => ({
      key: t.key,
      type: t.type as 'number' | 'text' | 'progress' | 'enum' | 'pool',
      ...(t.min !== undefined ? { min: t.min } : {}),
      ...(t.max !== undefined ? { max: t.max } : {}),
      ...(t.defaultValue !== undefined ? { defaultValue: t.defaultValue } : {}),
      ...(t.options && t.options.length > 0 ? { options: t.options } : {}),
    })),
    relationships: relationshipRefs,
    matureConsequences: consequenceRefs,
    activeCombat,
    organizations: organizationRefs,
    geography,
    currentRegionId: playthrough.currentLocationId
      ? (await Location.findById(playthrough.currentLocationId).lean())?.regionId?.toString()
      : undefined,
    currentScene: validated.currentScene ?? '',
    relevantPlotPoints: validated.relevantPlotPoints ?? [],
    arcChapterCount,
    usage: { inputTokens, outputTokens: usage?.outputTokens ?? 0 },
  };
}