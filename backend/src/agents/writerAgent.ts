import { streamText, stepCountIs } from 'ai';
import type { LanguageModel } from 'ai';
import { z } from 'zod';
import type { ContextOutput } from './contextAgent';
import { renderPrompt } from './prompts/renderPrompt';
import { makeCreateCharacterTool } from '../tools/createCharacter';
import { makeCreateItemTool } from '../tools/createItem';
import { makeCreateSpecialItemTool } from '../tools/createSpecialItem';
import { makeUpdateItemTool } from '../tools/updateItem';
import { makeUpdateSpecialItemTool } from '../tools/updateSpecialItem';
import { makeUpdateStatsTool } from '../tools/updateStats';
import { makeUpdateCharacterTool } from '../tools/updateCharacter';
import { makeUpdateEntityStatusTool } from '../tools/updateEntityStatus';
import { makeSummarizeArcTool } from '../tools/summarizeArc';
import { makeGenerateChoicesTool } from '../tools/generateChoices';
import { makeUpdateRelationshipTool } from '../tools/updateRelationship';
import { makePlantConsequenceTool, makeActivateConsequenceTool } from '../tools/plantConsequence';
import { makeInitiateCombatTool } from '../tools/initiateCombat';
import { makeDiscoverLocationTool } from '../tools/discoverLocation';
import { makeDiscoverNodeTool } from '../tools/discoverNode';
import { makeUpsertMapNodesTool } from '../tools/upsertMapNodes';
import { makeArchiveEntityTool } from '../tools/archiveEntity';
import { makeUpdateLocationStatsTool } from '../tools/updateLocationStats';
import { makeCreateOrganizationTool } from '../tools/createOrganization';
import { makeUpdateOrganizationTool } from '../tools/updateOrganization';
import { emit } from '../services/sseManager';
import { Chapter } from '../models/Chapter';
import { extractJson } from '../utils/jsonExtractor';
import { getOpeningPhase, buildOpeningWriterInstruction } from '../services/story/openingPhase';
import { getArcPhase, buildArcEndWriterInstruction } from '../services/story/arcPhase';
import { isNarrativeStyle, buildNarrativeStyleWriterInstruction } from '../services/story/narrativeStyle';
import type { IWorldSnapshot, ILocationNode } from '../types/agent.types';

type ChapterChoice = { text: string; type: 'continue' | 'new_arc' | 'custom' };

export interface WriterAgentParams {
  contextOutput: ContextOutput;
  playthroughId: string;
  arcId: string;
  chapterId: string;
  worldId: string;
  userId: string;
  model: LanguageModel;
  language: string;
  maxSteps?: number;
  /** If true, skip Pass 1 (prose) and only run Pass 2 (tools). Content must already exist in DB. */
  skipPass1?: boolean;
  /** Optional callback for each text token during Pass 1 streaming */
  onToken?: (token: string) => void;
  /** Called when Pass 2 (tools) starts */
  onToolsStart?: () => void;
  /** Called when Pass 2 (tools) completes */
  onToolsComplete?: () => void;
  /** Optional callback to log every tool call for audit/event log */
  onToolCall?: (toolName: string, result: unknown) => void;
  /** Pre-built deterministic snapshot (shared with the context agent). */
  snapshot?: IWorldSnapshot;
}

// ────────────────────────────────────────────────────────────────────────────
// Pass 1 — WRITE: Pure prose, no tools. Lean prompt focused on storytelling.
// ────────────────────────────────────────────────────────────────────────────

function getWriterSystemPrompt(language: string): string {
  return renderPrompt('writer.prompt.xml', { language });
}

// ────────────────────────────────────────────────────────────────────────────
// Pass 2 — TOOLS: Read the finished chapter, execute all game-state changes.
// ────────────────────────────────────────────────────────────────────────────

function getToolsSystemPrompt(language: string): string {
  return renderPrompt('writer-tools.prompt.xml', { language });
}

// ────────────────────────────────────────────────────────────────────────────

function locLine(l: ILocationNode, unit: string): string {
  return `${l.name} (${l.type}, ${l.status}, ${Math.round(l.area)} ${l.areaUnit || unit}) [id:${l.id}]`;
}

/** Geography block for Pass 1 (prose grounding). */
function buildGeographyBlock(
  geo: IWorldSnapshot['geography'] | undefined,
  map: IWorldSnapshot['map'] | undefined,
  unit: string,
): string {
  if (!geo && !map) return '';
  const lines: string[] = ['=== GEOGRAPHY (ground the scene in these real places) ==='];
  if (map?.currentContinent) lines.push(`Continent: ${map.currentContinent.name} (${Math.round(map.currentContinent.area)} ${map.currentContinent.areaUnit || unit})`);
  if (map?.currentRegion) lines.push(`Region: ${map.currentRegion.name} — terrain ${map.currentRegion.terrainType}, danger ${map.currentRegion.dangerLevel}, ${Math.round(map.currentRegion.area)} ${map.currentRegion.areaUnit || unit}`);
  if (geo?.currentLocation) lines.push(`Current Location: ${locLine(geo.currentLocation, unit)}`);
  if (geo && geo.reachableLocations.length > 0) lines.push(`Reachable now: ${geo.reachableLocations.map((l) => locLine(l, unit)).join('; ')}`);
  if (geo && geo.nearbyLocations.length > 0) lines.push(`Nearby (same region): ${geo.nearbyLocations.map((l) => locLine(l, unit)).join('; ')}`);
  if (map && map.adjacentRegions.length > 0) lines.push(`Adjacent regions: ${map.adjacentRegions.map((r) => `${r.name} (danger ${r.dangerLevel})`).join(', ')}`);
  return lines.join('\n');
}

/** Location graph block for Pass 2 (valid IDs for travelTo / connectedTo). */
function buildLocationGraphBlock(
  geo: IWorldSnapshot['geography'] | undefined,
  map: IWorldSnapshot['map'] | undefined,
  mapTree?: IWorldSnapshot['mapTree'],
  movement?: IWorldSnapshot['movement'],
): string {
  // Multiverse model: node ids from any tier + movement-reachable nodes.
  if (mapTree && mapTree.nodes.length > 0) {
    const lines: string[] = ['=== LOCATION GRAPH (use these node IDs for travelTo / connectedTo) ==='];
    lines.push(`scale: ${mapTree.scale ?? '?'}; currentNodeId: ${mapTree.currentNodeId ?? 'none'}`);
    if (movement) {
      lines.push(`movement: mode=${movement.mode}, range=${movement.range} ${movement.unit}`);
      if (movement.reachable.length > 0) {
        lines.push(
          `reachableByMovement: ${movement.reachable
            .map((r) => `${r.id} "${r.name}" (${r.tierType}, ${r.costKm}km ${r.direction})`)
            .join(', ')}`,
        );
      } else {
        lines.push('reachableByMovement: none within range (special event / teleport may be required).');
      }
    }
    lines.push(`nodes: ${mapTree.nodes.map((n) => `${n.id} "${n.name}" (${n.tierType})`).join(', ')}`);
    return lines.join('\n');
  }

  if (!geo && !map) return '';
  const lines: string[] = ['=== LOCATION GRAPH (use these IDs for travelTo / connectedTo) ==='];
  if (geo?.currentLocation) lines.push(`current: ${geo.currentLocation.id} "${geo.currentLocation.name}"`);
  if (geo && geo.reachableLocations.length > 0) {
    lines.push(`reachable: ${geo.reachableLocations.map((l) => `${l.id} "${l.name}"`).join(', ')}`);
  }
  if (map?.currentRegion) lines.push(`currentRegionId: ${map.currentRegion.id}`);
  if (map && map.adjacentRegions.length > 0) {
    lines.push(`adjacentRegionIds: ${map.adjacentRegions.map((r) => `${r.id} "${r.name}"`).join(', ')}`);
  }
  if (geo && geo.undiscoveredCount > 0) lines.push(`note: ${geo.undiscoveredCount} undiscovered location(s) exist in this region.`);
  return lines.join('\n');
}

/** Geography block for the multiverse model (Pass 1 prose grounding). */
function buildMapTreeBlock(
  mapTree: IWorldSnapshot['mapTree'] | undefined,
  movement: IWorldSnapshot['movement'] | undefined,
): string {
  if (!mapTree || mapTree.nodes.length === 0) return '';
  const lines: string[] = [`=== GEOGRAPHY (multiverse map — scale: ${mapTree.scale ?? '?'}) ===`];
  const byId = new Map(mapTree.nodes.map((n) => [n.id, n]));
  const current = mapTree.currentNodeId ? byId.get(mapTree.currentNodeId) : undefined;

  const describe = (n: (typeof mapTree.nodes)[number]): string => {
    const area = n.area ? `, ${Math.round(n.area)} ${n.areaUnit || 'km²'}` : '';
    return `${n.name} (${n.tierType}${area}) [id:${n.id}]`;
  };

  if (current) {
    lines.push(`Current: ${describe(current)}${current.parentId ? ` — in ${byId.get(current.parentId)?.name ?? 'parent'}` : ' (top tier)'}`);
  }
  // Siblings / children of the current node (same parent or direct children).
  const related = mapTree.nodes.filter(
    (n) =>
      n.id !== current?.id &&
      (n.parentId === current?.id || (current?.parentId && n.parentId === current.parentId)),
  );
  if (related.length > 0) lines.push(`Nearby (same level): ${related.map(describe).join('; ')}`);
  // A compact ancestor chain for scale awareness.
  const chain: string[] = [];
  let cur = current;
  let guard = 0;
  while (cur && guard < 10) {
    chain.unshift(`${cur.name} (${cur.tierType})`);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
    guard += 1;
  }
  if (chain.length > 1) lines.push(`Location in the world: ${chain.join(' → ')}`);

  if (movement) {
    lines.push(`Travel capability: mode=${movement.mode}, range=${movement.range} ${movement.unit}`);
    if (movement.reachable.length > 0) {
      const top = movement.reachable.slice(0, 12);
      lines.push(`Can travel to: ${top.map((r) => `${r.name} (${r.tierType}, ${r.costKm}km ${r.direction})`).join('; ')}`);
    }
  }
  lines.push('Respect scale and logic: a mortal acts within a small area; a godlike being may cross planets/worlds only via special means.');
  return lines.join('\n');
}

/** Max characters of the previous chapter's prose to carry into Pass 1. */
const PREVIOUS_CHAPTER_CHAR_CAP = 6000;

/**
 * The chapter immediately before the one being written, so Pass 1 can continue
 * seamlessly instead of re-telling events the reader has already seen. Picks the
 * most recent NON-EMPTY chapter with a lower index than the current one (the
 * current chapter's placeholder has empty content), falling back to the previous
 * arc's bridge chapter. Returns '' when there is no prior chapter.
 */
function buildPreviousChapterBlock(
  snapshot: IWorldSnapshot | undefined,
  currentChapterIndex: number,
): string {
  const arc = snapshot?.arc;
  if (!arc) return '';

  const candidates = (arc.recentChapters ?? [])
    .filter((c) => c.chapterIndex < currentChapterIndex && typeof c.content === 'string' && c.content.trim().length > 0)
    .sort((a, b) => b.chapterIndex - a.chapterIndex);
  let prev = candidates[0];

  if (!prev && arc.bridgeChapter && arc.bridgeChapter.content?.trim()) {
    prev = arc.bridgeChapter;
  }
  if (!prev) return '';

  const body = prev.content.length > PREVIOUS_CHAPTER_CHAR_CAP
    ? `${prev.content.slice(0, PREVIOUS_CHAPTER_CHAR_CAP)}…`
    : prev.content;

  return `=== PREVIOUS CHAPTER (Chapter ${prev.chapterIndex + 1} — the one immediately before this) ===
${body}

CONTINUE SEAMLESSLY from exactly where it ended. Do NOT repeat, re-describe, or re-tell any event, scene, image, or detail the reader has already seen — move the story forward.`;
}

// ────────────────────────────────────────────────────────────────────────────

export async function runWriterAgent(
  params: WriterAgentParams
): Promise<{ 
  text: string;
  usage?: {
    totalTokens: number;
    promptTokens: number;
    completionTokens: number;
  };
}> {
  const {
    contextOutput,
    playthroughId,
    chapterId,
    worldId,
    userId,
    model,
    language,
    maxSteps = 1,
    skipPass1 = false,
    onToken,
    onToolsStart,
    onToolsComplete,
    onToolCall,
    snapshot,
  } = params;

  // ── Shared context blocks ──

  const existingCharacters = contextOutput.activeCharacters;
  // Scene-relevant characters (flagged by the context agent) first, so the
  // writer prioritizes them while still seeing the full roster.
  const orderedCharacters = [...existingCharacters].sort(
    (a, b) => (b.sceneRelevant ? 1 : 0) - (a.sceneRelevant ? 1 : 0)
  );
  const sceneRelevantNames = existingCharacters
    .filter((c) => c.sceneRelevant)
    .map((c) => c.name);
  const existingCharacterNames = orderedCharacters.map(c => c.name);

  const existingCharactersBlock = orderedCharacters.length > 0
    ? orderedCharacters.map(c => {
        const statsStr = Object.entries(c.dynamicStats).length > 0
          ? ` [Stats: ${Object.entries(c.dynamicStats).map(([k, v]) => `${k}=${v}`).join(', ')}]`
          : '';
        const statusTag = c.status && c.status !== 'active' ? ` [STATUS: ${c.status.toUpperCase()}]` : '';
        const relevantTag = c.sceneRelevant ? ' [SCENE-RELEVANT]' : '';
        const extra: string[] = [];
        if ('background' in c && c.background) extra.push(`Background: ${c.background}`);
        if ('personality' in c && c.personality) extra.push(`Personality: ${c.personality}`);
        if ('goals' in c && c.goals) extra.push(`Goals: ${c.goals}`);
        if ('appearance' in c && c.appearance) extra.push(`Appearance: ${c.appearance}`);
        const extraStr = extra.length > 0 ? `\n  ${extra.join('; ')}` : '';
        return `- ${c.name} (${c.role}${statusTag}${relevantTag}): ${c.description}${statsStr}${extraStr}`;
      }).join('\n')
    : 'No characters yet — you may create new ones.';

  const existingItemsBlock = contextOutput.existingItems.length > 0
    ? contextOutput.existingItems.map(i => {
        const statusTag = i.status && i.status !== 'active' ? ` [STATUS: ${i.status.toUpperCase()}]` : '';
        return `- ${i.name} (${i.rarity})${statusTag}`;
      }).join('\n')
    : 'No items yet.';

  const existingSpecialItemsBlock = contextOutput.existingSpecialItems.length > 0
    ? contextOutput.existingSpecialItems.map(si => {
        const statusTag = si.status && si.status !== 'active' ? ` [STATUS: ${si.status.toUpperCase()}]` : '';
        return `- ${si.name} [${si.category}] (${si.rarity})${statusTag}`;
      }).join('\n')
    : 'No special items yet.';

  const templateCategoriesBlock = contextOutput.specialItemTemplateCategories.length > 0
    ? contextOutput.specialItemTemplateCategories.map(t => {
        const fieldsDesc = t.fields.length > 0
          ? `\n    Fields: ${t.fields.map(f => {
              let desc = `${f.name} (${f.type}`;
              if (f.options && f.options.length > 0) desc += `, options: ${f.options.join('|')}`;
              if (f.required) desc += ', required';
              desc += ')';
              return desc;
            }).join(', ')}`
          : '';
        return `- ${t.category}: ${t.description}${fieldsDesc}`;
      }).join('\n')
    : 'No special item categories defined.';

  const resourceTemplatesBlock = contextOutput.resourceTemplates && contextOutput.resourceTemplates.length > 0
    ? contextOutput.resourceTemplates.map(rt => {
        let desc = `- ${rt.key} (${rt.type}`;
        if (rt.min !== undefined) desc += `, min: ${rt.min}`;
        if (rt.max !== undefined) desc += `, max: ${rt.max}`;
        if (rt.defaultValue !== undefined) desc += `, default: ${rt.defaultValue}`;
        if (rt.options && rt.options.length > 0) desc += `, options: ${rt.options.join('|')}`;
        desc += ')';
        return desc;
      }).join('\n')
    : 'No resource templates defined.';

  const locationResourceTemplatesBlock = contextOutput.locationResourceTemplates && contextOutput.locationResourceTemplates.length > 0
    ? contextOutput.locationResourceTemplates.map(rt => {
        let desc = `- ${rt.key} (${rt.type}`;
        if (rt.min !== undefined) desc += `, min: ${rt.min}`;
        if (rt.max !== undefined) desc += `, max: ${rt.max}`;
        if (rt.defaultValue !== undefined) desc += `, default: ${rt.defaultValue}`;
        if (rt.options && rt.options.length > 0) desc += `, options: ${rt.options.join('|')}`;
        desc += ')';
        return desc;
      }).join('\n')
    : 'No location resource templates defined.';

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // PASS 1 — WRITE the chapter (no tools, pure prose)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  // --- Relationship context ---
  const relationshipsBlock = contextOutput.relationships.length > 0
    ? contextOutput.relationships.map(r => `- ${r.characterA} ↔ ${r.characterB}: ${r.type} (intensity: ${r.intensity})`).join('\n')
    : 'No established relationships.';

  // --- Mature consequences ---
  const consequencesBlock = contextOutput.matureConsequences.length > 0
    ? contextOutput.matureConsequences.map(c => `- [${c.impact.toUpperCase()}] ${c.description} (planted ch.${c.triggerChapterIndex + 1}, tags: ${c.tags.join(', ')})`).join('\n')
    : 'No mature consequences.';

  // --- Active combat ---
  const combatBlock = contextOutput.activeCombat
    ? `ACTIVE COMBAT: ${contextOutput.activeCombat.context}\nCombatants: ${contextOutput.activeCombat.combatants.map(c => `${c.name}(${c.side}) HP:${c.currentHp}/${c.maxHp}`).join(', ')}`
    : '';

  // --- Organizations ---
  const organizationsBlock = contextOutput.organizations && contextOutput.organizations.length > 0
    ? contextOutput.organizations.map(o => {
        const statusTag = o.status !== 'active' ? ` [${o.status.toUpperCase()}]` : '';
        return `- ${o.name} (${o.type}${statusTag}): ${o.description}${o.goals ? ` Goals: ${o.goals}` : ''} [${o.memberCount} members]`;
      }).join('\n')
    : '';

  // --- Geography (L0/L1/L2/L3) + location graph (IDs for travel) ---
  const geo = snapshot?.geography;
  const mapInfo = snapshot?.map;
  const areaUnit = snapshot?.world.areaUnit || 'km²';
  const mapTreeBlock = buildMapTreeBlock(snapshot?.mapTree, snapshot?.movement);
  const geographyBlock = mapTreeBlock || buildGeographyBlock(geo, mapInfo, areaUnit);
  const locationGraphBlock = buildLocationGraphBlock(geo, mapInfo, snapshot?.mapTree, snapshot?.movement);

  // --- Opening phase (gradual onboarding across the first chapters) ---
  const currentChapterDoc = await Chapter.findById(chapterId).lean();
  const currentChapterIndex = currentChapterDoc ? currentChapterDoc.chapterIndex : 0;
  const openingPhase = getOpeningPhase(currentChapterIndex);
  const openingInstruction = buildOpeningWriterInstruction(openingPhase, currentChapterIndex);
  const arcPhase = getArcPhase(contextOutput.arcChapterCount ?? 0);
  const arcEndInstruction = arcPhase === 'ending' ? buildArcEndWriterInstruction(currentChapterIndex + 1) : '';
  // First chapter of a NEW arc (global index > 0 but the current arc has no
  // chapters yet): continue seamlessly from the previous arc's ending.
  const newArcBridgeInstruction =
    currentChapterIndex > 0 && (contextOutput.arcChapterCount ?? 0) === 0
      ? `\n=== NEW ARC — CONTINUE SEAMLESSLY ===\nThis is the first chapter of a new arc. Continue DIRECTLY from the end of the previous arc (its final chapter is reflected in the context above). Keep the same scene flow, character positions, tone, and unresolved tension. Do NOT recap, summarize, or restart — pick up exactly where it left off.\n`
      : '';
  const narrativeStyle = isNarrativeStyle(contextOutput.directorSettings?.narrativeStyle)
    ? contextOutput.directorSettings.narrativeStyle
    : 'balanced';
  const narrativeStyleInstruction = buildNarrativeStyleWriterInstruction(narrativeStyle);
  // The prose of the chapter immediately before this one — grounds continuity so
  // the writer continues instead of re-telling the same events (a common cause of
  // chapters 2-3 echoing chapter 1).
  const previousChapterBlock = buildPreviousChapterBlock(snapshot, currentChapterIndex);
  console.log(`[Writer] chapterIndex=${currentChapterIndex} openingPhase=${openingPhase ?? 'none'} arcPhase=${arcPhase ?? 'none'} narrativeStyle=${narrativeStyle} prevChapter=${previousChapterBlock ? 'yes' : 'no'}`);

  const cleanProseInstruction = `CRITICAL INSTRUCTION: You must ONLY write the narrative prose of the chapter. Absolutely do NOT output any chapter titles, headings, headers, subtitles, or Markdown headers (e.g., #, ##, ###, "Chapter X: ...", "Chapter 1"). Start directly with the very first sentence of the story.`;

  const writePrompt = `
${openingInstruction ? `${openingInstruction}\n` : ''}${arcEndInstruction ? `${arcEndInstruction}\n` : ''}${newArcBridgeInstruction ? `${newArcBridgeInstruction}\n` : ''}${narrativeStyleInstruction}
Write the next chapter in ${language}.
${previousChapterBlock ? `\n${previousChapterBlock}\n` : ''}
=== STORY CONTEXT ===
${contextOutput.premise ? `Story Premise (player's desired direction): ${contextOutput.premise}\n` : ''}${contextOutput.directorSettings ? `Director Mode — Tone: ${contextOutput.directorSettings.tone}, Pacing: ${contextOutput.directorSettings.pacing}, Narrative Style: ${narrativeStyle}\n` : ''}
Outline: ${contextOutput.outline}

Scene: ${contextOutput.currentScene}

Active Characters: ${existingCharacterNames.join(', ') || 'None specified'}
${sceneRelevantNames.length > 0 ? `Scene-Relevant Characters (prioritize these in this chapter): ${sceneRelevantNames.join(', ')}\n` : ''}
Relevant Plot Points:
${contextOutput.relevantPlotPoints.map((p) => `- ${p}`).join('\n') || '- None'}

Filtered Context:
${contextOutput.filteredContext}

=== EXISTING CHARACTERS ===
${existingCharactersBlock}

=== CHARACTER RELATIONSHIPS ===
${relationshipsBlock}

=== EXISTING ITEMS (USE EXACT rarity in [[item:Name:rarity]] markup) ===
${existingItemsBlock}

=== EXISTING SPECIAL ITEMS (USE EXACT rarity in [[special:Name:rarity]] markup) ===
${existingSpecialItemsBlock}

${organizationsBlock ? `=== ORGANIZATIONS (use [[org:Name]] markup) ===\n${organizationsBlock}\n\n` : ''}${geographyBlock ? `${geographyBlock}\n\n` : ''}=== MATURE CONSEQUENCES (Butterfly Effect — weave these in when it fits naturally) ===
${consequencesBlock}

${combatBlock ? `=== ACTIVE COMBAT ===\n${combatBlock}\n` : ''}${openingPhase ? `\n=== REMINDER — THIS IS AN OPENING CHAPTER (${openingPhase === 'world' ? 'INTRODUCE THE WORLD' : 'INTRODUCE THE MAIN CHARACTER'}) ===\nDo NOT open with action, a fight, a chase, or tense dialogue — that instinct is OVERRIDDEN here. The FIRST paragraph must ground the reader in ${openingPhase === 'world' ? 'the setting and a quiet moment of everyday life in this world' : 'the protagonist and their ordinary world'}. Reveal ${openingPhase === 'world' ? 'where and when this is and the basic rules of the world' : 'who the protagonist is — their desires, fears, and values'} gradually, through lived experience rather than exposition.\n` : ''}
Write the complete chapter now. Use [[char:Name]], [[item:Name:rarity]], [[special:Name:rarity]], [[org:Name]] markup for all entities.
${arcEndInstruction ? `\n=== REMINDER — THIS ARC IS LONG; MOVE TOWARD ITS ENDING ===\n${arcEndInstruction}` : ''}${newArcBridgeInstruction ? `\n=== REMINDER — FIRST CHAPTER OF A NEW ARC ===\n${newArcBridgeInstruction}` : ''}
${cleanProseInstruction}`.trim();

  let chapterContent: string;
  let pass1Usage: { promptTokens?: number; inputTokens?: number; completionTokens?: number; outputTokens?: number } | null = null;

  if (skipPass1) {
    // Pass 1 skipped — read existing content from DB
    const existing = await Chapter.findById(chapterId).lean();
    if (!existing || !existing.content) {
      throw new Error('Cannot skip Pass 1: chapter has no content');
    }
    chapterContent = existing.content;
    console.log(`[Writer] Pass 1 SKIPPED — using existing content (${chapterContent.length} chars)`);
  } else {
    console.log(`[Writer] Pass 1 — Writing chapter content for chapter=${chapterId}`);

    const writeStream = streamText({
      model,
      system: getWriterSystemPrompt(language),
      prompt: writePrompt,
    });

    // If onToken callback exists, iterate token stream for SSE
    if (onToken) {
      const chunks: string[] = [];
      for await (const chunk of writeStream.textStream) {
        chunks.push(chunk);
        onToken(chunk);
      }
      chapterContent = chunks.join('');
    } else {
      chapterContent = await writeStream.text;
    }

    pass1Usage = await writeStream.usage;

    // Save content immediately so the user can start reading
    await Chapter.findByIdAndUpdate(chapterId, {
      content: chapterContent,
      status: 'completed',
      toolsStatus: 'pending',
    });

    console.log(`[Writer] Pass 1 complete — ${chapterContent.length} chars written, saved to DB`);
  }
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // PASS 2 — TOOLS: Analyze chapter, update game state, generate choices
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  const choicesTool = makeGenerateChoicesTool(chapterId);

  const regionIdForDiscover = contextOutput.currentRegionId ?? snapshot?.currentRegionId;

  const tools = {
    createCharacter: makeCreateCharacterTool(playthroughId, worldId, userId, chapterId),
    createItem: makeCreateItemTool(playthroughId, worldId, userId, chapterId),
    createSpecialItem: makeCreateSpecialItemTool(playthroughId, worldId, userId, chapterId),
    updateItem: makeUpdateItemTool(playthroughId, worldId, userId),
    updateSpecialItem: makeUpdateSpecialItemTool(playthroughId, worldId, userId),
    updateStats: makeUpdateStatsTool(playthroughId, userId),
    updateCharacter: makeUpdateCharacterTool(playthroughId, worldId, userId),
    updateEntityStatus: makeUpdateEntityStatusTool(playthroughId),
    updateRelationship: makeUpdateRelationshipTool(playthroughId),
    plantConsequence: makePlantConsequenceTool(playthroughId, chapterId),
    activateConsequence: makeActivateConsequenceTool(playthroughId, chapterId),
    initiateCombat: makeInitiateCombatTool(playthroughId, chapterId),
    summarizeArc: makeSummarizeArcTool(),
    generateChoices: choicesTool,
    discoverLocation: makeDiscoverLocationTool({ playthroughId, regionId: regionIdForDiscover, worldId }),
    discoverNode: makeDiscoverNodeTool({ worldId, playthroughId, chapterId, parentId: snapshot?.mapTree?.currentNodeId ?? null }),
    upsertMapNodes: makeUpsertMapNodesTool({ worldId, playthroughId, chapterId }),
    archiveEntity: makeArchiveEntityTool(playthroughId),
    updateLocationStats: makeUpdateLocationStatsTool(playthroughId),
    createOrganization: makeCreateOrganizationTool(playthroughId, worldId, userId, chapterId),
    updateOrganization: makeUpdateOrganizationTool(playthroughId),
  };

  const TOOL_SSE_EVENTS: Record<string, string> = {
    createCharacter: 'character:created',
    createItem: 'item:created',
    createSpecialItem: 'special_item:created',
    updateItem: 'item:updated',
    updateSpecialItem: 'special_item:updated',
    updateStats: 'stats:updated',
    updateCharacter: 'character:updated',
    updateEntityStatus: 'entity:updated',
    updateRelationship: 'relationship:updated',
    initiateCombat: 'combat:initiated',
    discoverLocation: 'location:discovered',
    discoverNode: 'location:discovered',
    upsertMapNodes: 'location:discovered',
    archiveEntity: 'entity:archived',
    updateLocationStats: 'location_stats:updated',
    createOrganization: 'organization:created',
    updateOrganization: 'organization:updated',
  };

  const toolsPrompt = `
Analyze the following chapter and call ALL necessary tools to update the game state.
Language: ${language}. ALL tool arguments must be in ${language}.

=== CHAPTER CONTENT ===
${chapterContent}

=== EXISTING CHARACTERS (DO NOT recreate these — they already exist) ===
${existingCharactersBlock}

=== CHARACTER RELATIONSHIPS (current state — update if changed) ===
${relationshipsBlock}

=== EXISTING ITEMS (DO NOT recreate these) ===
${existingItemsBlock}

=== EXISTING SPECIAL ITEMS (DO NOT recreate these) ===
${existingSpecialItemsBlock}

=== AVAILABLE SPECIAL ITEM CATEGORIES (MUST use one when calling createSpecialItem) ===
${templateCategoriesBlock}

=== RESOURCE TEMPLATES / CHARACTER STATS (MUST provide dynamicStats when calling createCharacter) ===
${resourceTemplatesBlock}

=== LOCATION RESOURCE TEMPLATES (use when calling updateLocationStats or discoverLocation) ===
${locationResourceTemplatesBlock}
${locationGraphBlock ? `\n${locationGraphBlock}\n` : ''}
=== MATURE CONSEQUENCES (mark as activated if woven into this chapter) ===
${consequencesBlock}

=== INSTRUCTIONS ===
Based on the chapter above:
1. Create any NEW characters that appeared (not in EXISTING CHARACTERS). Provide dynamicStats with values meaningful to their role. If a stat has options, you MUST choose exactly one of those options. Include background and personality for significant characters.
2. Create any NEW items that appeared (not in EXISTING ITEMS).
3. Create any NEW special items/abilities (not in EXISTING SPECIAL ITEMS). Category MUST match AVAILABLE SPECIAL ITEM CATEGORIES. If a custom field has options, you MUST choose exactly one of those options.
4. Update stats for characters whose attributes changed. Reference their CURRENT values above and calculate new values based on events. For pool-type stats, you may also update maxV.
4b. Update character PROFILES with updateCharacter when narrative details changed (level-up demeanor, revealed identity/history, personality/goals shift, new appearance) — for the protagonist too. A new portrait is generated automatically when appearance/description changes.
4c. Update EXISTING items with updateItem when they change hands (ownerName), are reforged/upgraded (rarity), get a new description/name, or gain properties — do NOT recreate them.
4d. Update EXISTING special items with updateSpecialItem when their power/rank changes (customFields), they change owner, or their description/name/rarity changes — do NOT recreate them.
5. Update entity statuses for any deaths, injuries, destructions, etc. (For items/special-items, updateItem/updateSpecialItem can also set status alongside other edits.)
6. Update relationships with updateRelationship if character dynamics changed (new alliance, betrayal, rivalry, romance, etc.). Also update organizations with updateOrganization when a faction's power, membership, or status shifts.
7. Plant consequence seeds for significant player decisions with delayed effects.
8. Activate any MATURE CONSEQUENCES that were incorporated into this chapter.
9. Initiate combat if a fight scene begins in this chapter.
10. Call summarizeArc ONLY if a major story arc concluded.
11. Archive entities (characters, items, special items, locations) that have died, been consumed, destroyed, or are no longer relevant to the story.
12. Update location stats if locations changed (e.g., a town was attacked, corruption spread, population changed).

Call all applicable tools NOW in ONE step. Do NOT output any text — ONLY tool calls.`.trim();

  // Mark tools as running & notify caller
  await Chapter.findByIdAndUpdate(chapterId, { toolsStatus: 'running' });
  onToolsStart?.();
  console.log(`[Writer] Pass 2 — Running tool calls for chapter=${chapterId}`);

  const toolStream = streamText({
    model,
    system: getToolsSystemPrompt(language),
    prompt: toolsPrompt,
    tools,
    stopWhen: stepCountIs(maxSteps),
  });

  // Wait for all tool calls to complete
  const toolSteps = await toolStream.steps;
  for (const step of toolSteps) {
    if (!('toolResults' in step) || !Array.isArray(step.toolResults)) continue;

    for (const toolResult of step.toolResults) {
      if (
        typeof toolResult !== 'object' ||
        toolResult === null ||
        !('toolName' in toolResult) ||
        typeof toolResult.toolName !== 'string'
      ) {
        continue;
      }

      const eventName = TOOL_SSE_EVENTS[toolResult.toolName];
      if (eventName) {
        emit(playthroughId, eventName, {
          playthroughId,
          tool: toolResult.toolName,
          result: 'result' in toolResult ? toolResult.result : undefined,
        });
      }
      if (onToolCall) {
        onToolCall(
          toolResult.toolName,
          'result' in toolResult ? toolResult.result : undefined
        );
      }
    }
  }

  const pass2Usage = await toolStream.usage;

  // Detect whether combat is active so we know if choices are expected.
  const initiatedCombat = toolSteps.some(step =>
    'toolResults' in step &&
    Array.isArray(step.toolResults) &&
    step.toolResults.some(
      (tr) =>
        tr &&
        typeof tr === 'object' &&
        'toolName' in tr &&
        tr.toolName === 'initiateCombat'
    )
  );
  const hasActiveCombat = !!contextOutput.activeCombat || initiatedCombat;

  // Verify choices were actually generated; retry/fallback if not.
  let chapterAfterTools = await Chapter.findById(chapterId).lean();
  let choices = chapterAfterTools?.choices || [];
  let retryUsage:
    | { promptTokens?: number; inputTokens?: number; completionTokens?: number; outputTokens?: number }
    | undefined;

  if (!hasActiveCombat && choices.length === 0) {
    console.log(`[Writer] generateChoices missing after Pass 2 — retrying for chapter=${chapterId}`);

    const retryPrompt = `
Based on the completed chapter below, call generateChoices with 3-4 meaningful choices for the reader.
Language: ${language}. ALL choices must be in ${language}.

=== CHAPTER CONTENT ===
${chapterContent}

Do NOT output any text — ONLY call generateChoices.`.trim();

    const retryStream = streamText({
      model,
      system: getToolsSystemPrompt(language),
      prompt: retryPrompt,
      tools: { generateChoices: choicesTool },
      stopWhen: stepCountIs(1),
    });

    await retryStream.steps;
    retryUsage = await retryStream.usage;

    chapterAfterTools = await Chapter.findById(chapterId).lean();
    choices = chapterAfterTools?.choices || [];
  }

  if (!hasActiveCombat && choices.length === 0) {
    // Final best-effort: for arbitrary (non en/vi) languages, ask the LLM to
    // produce choices in the exact target language before falling back. This
    // avoids English-with-a-language-tag placeholders for languages the static
    // fallback does not cover.
    let llmChoices: ChapterChoice[] = [];
    let langChoiceUsage:
      | { promptTokens?: number; inputTokens?: number; completionTokens?: number; outputTokens?: number }
      | undefined;
    if (language !== 'en' && language !== 'vi') {
      try {
        const langPrompt = `
Based on the completed chapter below, produce 3-4 meaningful choices for the reader.
Write the choices in ${language}.
Respond ONLY with a JSON array of objects: [{"text": "string", "type": "continue" | "new_arc" | "custom"}].

=== CHAPTER CONTENT ===
${chapterContent}`.trim();

        const langStream = streamText({
          model,
          system: getToolsSystemPrompt(language),
          prompt: langPrompt,
        });
        const langRaw = extractJson(await langStream.text);
        const parsedLang = z
          .array(
            z.object({
              text: z.string(),
              type: z.enum(['continue', 'new_arc', 'custom']).default('continue'),
            })
          )
          .parse(langRaw);
        llmChoices = parsedLang.filter((c) => c.text.trim().length > 0);
        langChoiceUsage = (await langStream.usage) as typeof langChoiceUsage;
      } catch (err) {
        console.warn(`[Writer] Language-specific choice generation failed for "${language}":`, err);
      }
    }

    if (llmChoices.length > 0) {
      await Chapter.findByIdAndUpdate(chapterId, { choices: llmChoices });
      choices = llmChoices;
      retryUsage = langChoiceUsage;
    }
  }

  if (!hasActiveCombat && choices.length === 0) {
    console.log(`[Writer] generateChoices still missing — writing fallback choices for chapter=${chapterId}`);

    // Static fallback for en/vi. Unknown languages should have been handled by
    // the LLM attempt above; if it still failed, fall back to English rather
    // than emitting a broken placeholder.
    const fallbackChoices = language === 'vi'
      ? [
          { text: 'Tiếp tục câu chuyện', type: 'continue' as const },
          { text: 'Khám phá xung quanh', type: 'custom' as const },
          { text: 'Nghỉ ngơi và hồi phục', type: 'custom' as const },
        ]
      : [
          { text: 'Continue the story', type: 'continue' as const },
          { text: 'Explore the surroundings', type: 'custom' as const },
          { text: 'Rest and recover', type: 'custom' as const },
        ];

    await Chapter.findByIdAndUpdate(chapterId, { choices: fallbackChoices });
    choices = fallbackChoices;
  }

  // Mark tools as completed & notify caller
  await Chapter.findByIdAndUpdate(chapterId, { toolsStatus: 'completed' });
  onToolsComplete?.();

  console.log(`[Writer] Pass 2 complete — choices=${choices.length} for chapter=${chapterId}`);

  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;

  const p1Usage = pass1Usage;
  if (p1Usage) {
    totalPromptTokens += p1Usage.promptTokens || p1Usage.inputTokens || 0;
    totalCompletionTokens += p1Usage.completionTokens || p1Usage.outputTokens || 0;
  }

  const p2Usage = pass2Usage as { promptTokens?: number; inputTokens?: number; completionTokens?: number; outputTokens?: number } | undefined;
  if (p2Usage) {
    totalPromptTokens += p2Usage.promptTokens || p2Usage.inputTokens || 0;
    totalCompletionTokens += p2Usage.completionTokens || p2Usage.outputTokens || 0;
  }

  if (retryUsage) {
    totalPromptTokens += retryUsage.promptTokens || retryUsage.inputTokens || 0;
    totalCompletionTokens += retryUsage.completionTokens || retryUsage.outputTokens || 0;
  }

  const totalTokens = totalPromptTokens + totalCompletionTokens;

  return {
    text: chapterContent,
    usage: {
      totalTokens,
      promptTokens: totalPromptTokens,
      completionTokens: totalCompletionTokens,
    },
  };
}
