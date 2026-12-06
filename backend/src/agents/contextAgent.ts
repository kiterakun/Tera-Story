import { streamText } from 'ai';
import type { LanguageModel } from 'ai';
import { z } from 'zod';
import { extractJson } from '../utils/jsonExtractor';
import { renderPrompt } from './prompts/renderPrompt';
import type { IContextOutput } from '../types/agent.types';
import type { IWorldSnapshot } from '../types/agent.types';
import { buildWorldSnapshot } from '../services/story/worldSnapshot';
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
  /** How many recent chapters to load into context (default: whole arc). */
  recentChapterLimit?: number;
  /** Pre-built deterministic snapshot. When omitted, one is built from the DB. */
  snapshot?: IWorldSnapshot;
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
  const { playerChoice, model, language } = params;

  const snapshot =
    params.snapshot ??
    (await buildWorldSnapshot({
      playthroughId: params.playthroughId,
      playerChoice,
      language,
      recentChapterLimit: params.recentChapterLimit,
    }));

  const { world, geography, characters, items, specialItems, organizations, relationships, matureConsequences, activeCombat, arc } = snapshot;
  const arcChapterCount = arc.recentChapters.length;
  const chapterCount = arc.chapterCount;

  // ── World info ──
  const worldInfo = [
    `World: ${world.name}`,
    `Genre: ${world.genre}`,
    `Description: ${world.description}`,
    world.totalArea ? `Total area: ${world.totalArea} ${world.areaUnit || 'km²'}` : '',
    snapshot.templates.resource.length > 0
      ? `Resource Templates: ${snapshot.templates.resource.map((t) => `${t.key} (${t.type})`).join(', ')}`
      : '',
    snapshot.templates.specialItemCategories.length > 0
      ? `Special Item Categories: ${snapshot.templates.specialItemCategories.map((t) => `${t.category} — ${t.description}`).join('; ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const characterInfo = characters
    .map((c) => {
      const stats = Object.entries(c.dynamicStats).map(([k, v]) => `${k}=${v}`).join(', ');
      const statusTag = c.status && c.status !== 'active' ? ` [STATUS: ${c.status.toUpperCase()}]` : '';
      return `- ${c.name} (${c.role}${statusTag}): ${c.description}${stats ? ` [${stats}]` : ''}`;
    })
    .join('\n');

  const itemsInfo =
    items.length > 0
      ? items
          .map((i) => {
            const statusTag = i.status && i.status !== 'active' ? ` [STATUS: ${i.status.toUpperCase()}]` : '';
            return `- ${i.name} (${i.rarity ?? 'common'}${statusTag})`;
          })
          .join('\n')
      : 'No items yet.';

  const specialItemsInfo =
    specialItems.length > 0
      ? specialItems
          .map((si) => {
            const statusTag = si.status && si.status !== 'active' ? ` [STATUS: ${si.status.toUpperCase()}]` : '';
            return `- ${si.name} [${si.category}] (${si.rarity}${statusTag})`;
          })
          .join('\n')
      : 'No special items yet.';

  const relationshipInfo =
    relationships.length > 0
      ? relationships.map((r) => `- ${r.characterA} ↔ ${r.characterB}: ${r.type} (intensity: ${r.intensity})`).join('\n')
      : 'No established relationships yet.';

  const consequencesInfo =
    matureConsequences.length > 0
      ? matureConsequences.map((s) => `- [${s.impact.toUpperCase()}] ${s.description} (planted in chapter ${s.triggerChapterIndex + 1}, tags: ${s.tags.join(', ')})`).join('\n')
      : 'No mature consequences.';

  const combatInfo = activeCombat
    ? `ACTIVE COMBAT: ${activeCombat.context}\nCombatants: ${activeCombat.combatants.map((c) => `${c.name} (${c.side}) HP:${c.currentHp}/${c.maxHp}`).join(', ')}\nRounds played: ${activeCombat.roundCount}`
    : '';

  const geographyInfo = buildGeographyInfo(snapshot);

  const organizationsInfo =
    organizations.length > 0
      ? organizations.map((o) => {
          const stats = Object.entries(o.dynamicStats).map(([k, v]) => `${k}=${v}`).join(', ');
          const statusTag = o.status !== 'active' ? ` [STATUS: ${o.status.toUpperCase()}]` : '';
          return `- ${o.name} (${o.type}${statusTag}): ${o.description}${stats ? ` [${stats}]` : ''} [${o.memberCount} members]`;
        }).join('\n')
      : 'No organizations established yet.';

  const premiseInfo = snapshot.premise ? `The player has described their desired story direction: "${snapshot.premise}"` : '';

  const director = snapshot.directorSettings ?? { tone: 'balanced', pacing: 'normal', narrativeStyle: 'balanced' };
  const narrativeStyle = isNarrativeStyle(director.narrativeStyle) ? director.narrativeStyle : 'balanced';
  const directorInfo = `\n=== DIRECTOR MODE ===\nTone: ${director.tone}\nPacing: ${director.pacing}\nNarrative Style: ${narrativeStyle}\nLean into these when crafting the outline and scene.`;
  const directorInstruction = `\n=== DIRECTOR INSTRUCTIONS ===\nTone: ${director.tone === 'whimsical' ? 'Be playful, witty, and slightly absurd; favor humor and irony.' : director.tone === 'serious' ? 'Lean into gravitas, moral stakes, and consequences. Avoid irony or breaking the fourth wall.' : 'Balance gravitas with warmth and humor.'}\nPacing: ${director.pacing === 'fast' ? 'Move the plot forward each chapter with new developments.' : director.pacing === 'slow' ? 'Savor the moment; linger on atmosphere and inner thought.' : 'Balance momentum with breathing room.'}\n${buildNarrativeStyleContextInstruction(narrativeStyle)}`;

  const currentChapterIndex = Math.max(0, chapterCount - 1);
  const openingPhase = getOpeningPhase(currentChapterIndex);
  const openingContextInstruction = buildOpeningContextInstruction(openingPhase, currentChapterIndex);
  const arcPhase = getArcPhase(arcChapterCount);
  const arcEndContextInstruction = arcPhase === 'ending' ? buildArcEndContextInstruction(currentChapterIndex + 1) : '';
  console.log(`[Context] chapterCount=${chapterCount} chapterIndex=${currentChapterIndex} openingPhase=${openingPhase ?? 'none'} arcChapters=${arcChapterCount} arcPhase=${arcPhase ?? 'none'}`);

  const isColdStart = arc.recentChapters.length === 0 && !arc.bridgeChapter;
  const chapterTextsParts: string[] = [];
  if (arc.bridgeChapter) {
    chapterTextsParts.push(`[End of previous arc — Chapter ${arc.bridgeChapter.chapterIndex + 1}]\n${arc.bridgeChapter.content}`);
  }
  if (arc.recentChapters.length > 0) {
    chapterTextsParts.push(arc.recentChapters.map((ch) => `[Chapter ${ch.chapterIndex}]\n${ch.content}`).join('\n---\n'));
  }
  const chapterTexts = chapterTextsParts.length > 0 ? chapterTextsParts.join('\n---\n') : 'No chapters yet (beginning of story).';

  const arcSummaries =
    arc.previousArcSummaries.length > 0
      ? arc.previousArcSummaries.map((a) => `Arc ${a.arcIndex}: "${a.title}" — ${a.summary || 'No summary'}`).join('\n')
      : 'No previous arcs.';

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
${arc.bridgeChapter ? `The current arc just began and has no chapters yet. The FINAL chapter of the previous arc is included first below — read it carefully and continue the story SEAMLESSLY from exactly where it ended.\n\n` : ''}${isColdStart ? 'This is the very beginning of the story. No chapters have been written yet.' : chapterTexts}

${openingContextInstruction}

${arcEndContextInstruction}

Based on the player's choice and the FULL story state above, produce the JSON context for the next chapter writer.
`.trim();

  const result = streamText({
    model,
    system: getSystemPrompt(language),
    prompt: userPrompt,
    temperature: 0.3,
  });

  const text = await result.text;
  const usage = await result.usage;

  const rawInputTokens = usage?.inputTokens ?? usage?.totalTokens ?? 0;
  const estimatedInputTokens = Math.ceil((userPrompt.length + getSystemPrompt(language).length) / 4);
  const inputTokens =
    typeof rawInputTokens === 'number' && rawInputTokens > 0 ? rawInputTokens : estimatedInputTokens;

  const parsed = extractJson(text);

  const contextOutputSchema = z.object({
    outline: z.string(),
    filteredContext: z.string(),
    activeCharacters: z.array(z.string()),
    currentScene: z.string(),
    relevantPlotPoints: z.array(z.string()),
    geography: z
      .object({
        currentContinent: z.string().optional().nullable(),
        currentRegion: z.string().optional().nullable(),
        currentLocation: z.string().optional().nullable(),
        nearbyLocations: z.array(z.string()).optional(),
        travelOptions: z.array(z.string()).optional(),
      })
      .optional(),
  });

  const validated = contextOutputSchema.parse(parsed);

  const llmActiveNames = new Set(validated.activeCharacters);
  const activeCharacterRefs = characters.map((c) => ({
    ...c,
    sceneRelevant: llmActiveNames.has(c.name),
  }));

  return {
    outline: validated.outline ?? '',
    filteredContext: validated.filteredContext ?? '',
    premise: snapshot.premise,
    directorSettings: snapshot.directorSettings,
    activeCharacters: activeCharacterRefs,
    existingItems: items,
    existingSpecialItems: specialItems,
    specialItemTemplateCategories: snapshot.templates.specialItemCategories,
    resourceTemplates: snapshot.templates.resource,
    locationResourceTemplates: snapshot.templates.locationResource,
    relationships,
    matureConsequences,
    activeCombat,
    organizations,
    geography: geography as unknown as Record<string, unknown>,
    currentRegionId: snapshot.currentRegionId,
    currentScene: validated.currentScene ?? '',
    relevantPlotPoints: validated.relevantPlotPoints ?? [],
    arcChapterCount,
    usage: { inputTokens, outputTokens: usage?.outputTokens ?? 0 },
  };
}

/** Compact geography block for the context prompt (L0/L1/L2/L3). */
function buildGeographyInfo(snapshot: IWorldSnapshot): string {
  const { map, geography, mapTree, movement } = snapshot;

  // Multiverse model takes precedence when present.
  if (mapTree && mapTree.nodes.length > 0) {
    const lines: string[] = [`=== GEOGRAPHY (multiverse — scale: ${mapTree.scale ?? '?'}) ===`];
    const byId = new Map(mapTree.nodes.map((n) => [n.id, n]));
    const current = mapTree.currentNodeId ? byId.get(mapTree.currentNodeId) : undefined;
    const describe = (n: (typeof mapTree.nodes)[number]): string => {
      const area = n.area ? `, ${Math.round(n.area)} ${n.areaUnit || 'km²'}` : '';
      return `${n.name} (${n.tierType}${area}) [id:${n.id}]`;
    };
    if (current) lines.push(`Current: ${describe(current)}`);
    const chain: string[] = [];
    let cur = current;
    let guard = 0;
    while (cur && guard < 10) {
      chain.unshift(`${cur.name} (${cur.tierType})`);
      cur = cur.parentId ? byId.get(cur.parentId) : undefined;
      guard += 1;
    }
    if (chain.length > 1) lines.push(`Location in the world: ${chain.join(' → ')}`);
    const related = mapTree.nodes.filter(
      (n) => n.id !== current?.id && (n.parentId === current?.id || (current?.parentId && n.parentId === current.parentId)),
    );
    if (related.length > 0) lines.push(`Nearby (same level): ${related.map(describe).join(', ')}`);
    if (movement) {
      lines.push(`Travel capability: mode=${movement.mode}, range=${movement.range} ${movement.unit}`);
      if (movement.reachable.length > 0) {
        lines.push(
          `Reachable by movement: ${movement.reachable
            .slice(0, 16)
            .map((r) => `${r.name} (${r.tierType}, ${r.costKm}km ${r.direction}) [id:${r.id}]`)
            .join(', ')}`,
        );
      } else {
        lines.push('Reachable by movement: none within range (special event / teleport required).');
      }
    }
    lines.push(`World map: ${mapTree.nodes.filter((n) => !n.parentId).map(describe).join(', ')}`);
    return lines.join('\n');
  }

  const unit = snapshot.world.areaUnit || 'km²';
  const lines: string[] = ['=== GEOGRAPHY ==='];
  if (map.currentContinent) {
    lines.push(`Current Continent: ${map.currentContinent.name} (${map.currentContinent.area} ${map.currentContinent.areaUnit || unit})`);
  }
  if (map.currentRegion) {
    lines.push(`Current Region: ${map.currentRegion.name} — terrain: ${map.currentRegion.terrainType}, danger: ${map.currentRegion.dangerLevel}, ${map.currentRegion.area} ${map.currentRegion.areaUnit || unit}`);
  }
  if (geography.currentLocation) {
    const l = geography.currentLocation;
    lines.push(`Current Location: ${l.name} (${l.type}) — ${l.description} [${l.status}] (${l.area} ${l.areaUnit || unit})`);
  }
  if (geography.reachableLocations.length > 0) {
    lines.push(`Reachable: ${geography.reachableLocations.map((l) => `${l.name} (${l.type}) [id:${l.id}]`).join(', ')}`);
  }
  if (geography.nearbyLocations.length > 0) {
    lines.push(`Nearby (same region): ${geography.nearbyLocations.map((l) => `${l.name} (${l.type}, ${l.status})`).join(', ')}`);
  }
  if (map.adjacentRegions.length > 0) {
    lines.push(`Adjacent Regions: ${map.adjacentRegions.map((r) => `${r.name} (danger ${r.dangerLevel})`).join(', ')}`);
  }
  if (map.continents.length > 0) {
    lines.push(`World Map: ${map.continents.map((c) => `${c.name} (${c.area} ${c.areaUnit || unit})`).join(', ')}`);
  }
  if (geography.undiscoveredCount > 0) {
    lines.push(`There are ${geography.undiscoveredCount} undiscovered location(s) in this region.`);
  }
  return lines.join('\n');
}