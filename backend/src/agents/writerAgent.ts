import { streamText, stepCountIs } from 'ai';
import type { AgentProviderOptions } from '../providers/registry';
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
import { makeResolveEchoTool } from '../tools/resolveEcho';
import { makeUpsertMapNodesTool } from '../tools/upsertMapNodes';
import { makeArchiveEntityTool } from '../tools/archiveEntity';
import { makeCreateOrganizationTool } from '../tools/createOrganization';
import { makeUpdateOrganizationTool } from '../tools/updateOrganization';
import { emit } from '../services/sseManager';
import { Chapter } from '../models/Chapter';
import { extractJson } from '../utils/jsonExtractor';
import { formatDynamicStats, formatResourceTemplates } from '../utils/entityStats';
import { formatMovement } from '../utils/movement';
import { getOpeningPhase, buildOpeningWriterInstruction } from '../services/story/openingPhase';
import { getArcPhase, buildArcEndWriterInstruction } from '../services/story/arcPhase';
import { isNarrativeStyle, buildNarrativeStyleWriterInstruction } from '../services/story/narrativeStyle';
import type { IWorldSnapshot } from '../types/agent.types';
import { buildMapGeographyBlock } from '../services/story/mapTreeRender';

type ChapterChoice = { text: string; type: 'continue' | 'new_arc' | 'custom' };

export interface WriterAgentParams {
  contextOutput: ContextOutput;
  playthroughId: string;
  arcId: string;
  chapterId: string;
  worldId: string;
  userId: string;
  model: LanguageModel;
  /** Reasoning/thinking provider options from user agent settings. */
  providerOptions?: AgentProviderOptions;
  language: string;
  maxSteps?: number;
  /** If true, skip Pass 1 (prose) and only run Pass 2 (tools). Content must already exist in DB. */
  skipPass1?: boolean;
  /** If true, run Pass 1 (prose) only and return before Pass 2 (tools phase runs it separately). */
  proseOnly?: boolean;
  /** Aborts the underlying LLM streams when the client disconnects/cancels. */
  signal?: AbortSignal;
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

/** Overused phrases to avoid, per output language (injected into the writer prompt). */
function clichesFor(language: string): string {
  if (language === 'vi') {
    return '"khóe môi nhếch lên một đường cong", "một luồng khí lạnh chạy dọc sống lưng", "ánh mắt lóe lên tia...", "bất giác", "không khỏi", "trầm giọng nói", "tim đập thình thịch", "siết chặt nắm tay"';
  }
  return '"suddenly", "a chill ran down", "heart pounded", "let out a breath", "narrowed eyes", "clenched fists"';
}

function getWriterSystemPrompt(language: string): string {
  return renderPrompt('writer.prompt.xml', { language, cliches: clichesFor(language) });
}

// ────────────────────────────────────────────────────────────────────────────
// Pass 2 — TOOLS: Read the finished chapter, execute all game-state changes.
// ────────────────────────────────────────────────────────────────────────────

function getToolsSystemPrompt(language: string): string {
  return renderPrompt('writer-tools.prompt.xml', { language });
}

// ────────────────────────────────────────────────────────────────────────────

/** Location graph block for Pass 2 (valid node IDs for travelTo / upsertMapNodes). */
function buildLocationGraphBlock(
  mapTree?: IWorldSnapshot['mapTree'],
  movement?: IWorldSnapshot['movement'],
  travelStatus?: IWorldSnapshot['travelStatus'],
): string {
  return buildMapGeographyBlock(mapTree, movement, {
    heading: '=== LOCATION GRAPH (use these node IDs for travelTo / upsertMapNodes) ===',
    reachableLimit: 0,
    travelStatus,
    footer: `valid node ids: ${(mapTree?.nodes ?? []).map((n) => `${n.id} "${n.name}" (${n.tierType})`).join(', ')}`,
  });
}

/** Geography block for the multiverse model (Pass 1 prose grounding). */
function buildMapTreeBlock(
  mapTree: IWorldSnapshot['mapTree'] | undefined,
  movement: IWorldSnapshot['movement'] | undefined,
  travelStatus?: IWorldSnapshot['travelStatus'],
): string {
  return buildMapGeographyBlock(mapTree, movement, {
    reachableLimit: 12,
    travelStatus,
    footer: 'Respect scale and logic: a mortal acts within a small area; a godlike being may cross planets/worlds only via special means.',
  });
}

/** Max characters of the previous chapter's prose to carry into Pass 1. */
const PREVIOUS_CHAPTER_CHAR_CAP = 6000;

/**
 * The deterministic continuity anchor for Pass 1: the chapter immediately
 * before this one (its TAIL — continuation happens from where it ended) plus
 * the player's chosen action that opens this chapter. Both come straight
 * from the snapshot (no LLM interpretation), and this block is placed ABOVE
 * the context agent's outline/scene beats — the writer follows the outline
 * strongly, so the anchor must outrank it when they conflict.
 *
 * Picks the most recent NON-EMPTY chapter with a lower index than the
 * current one (the current chapter's placeholder has empty content), falling
 * back to the previous arc's bridge chapter. Returns '' when there is no
 * prior chapter and no chosen action.
 */
function buildPreviousChapterBlock(
  snapshot: IWorldSnapshot | undefined,
  currentChapterIndex: number,
): string {
  const arc = snapshot?.arc;
  const chosenText = snapshot?.chosenChoice?.text ?? snapshot?.playerChoice ?? '';
  const chosenType = snapshot?.chosenChoice?.type;
  const chosenDestName = snapshot?.chosenChoice?.travelTo
    ? snapshot.mapTree?.nodes.find((n) => n.id === snapshot.chosenChoice!.travelTo)?.name
    : undefined;

  let prev: { content: string; chapterIndex: number } | undefined;
  if (arc) {
    const candidates = (arc.recentChapters ?? [])
      .filter((c) => c.chapterIndex < currentChapterIndex && typeof c.content === 'string' && c.content.trim().length > 0)
      .sort((a, b) => b.chapterIndex - a.chapterIndex);
    prev = candidates[0];
    if (!prev && arc.bridgeChapter && arc.bridgeChapter.content?.trim()) {
      prev = arc.bridgeChapter;
    }
  }
  if (!prev && !chosenText) return '';

  const lines: string[] = ['=== CONTINUATION ANCHOR (highest priority for how this chapter opens) ==='];
  if (prev) {
    // Keep the TAIL: continuation happens from where the previous chapter
    // ENDED (its cliffhanger), not from its opening. Mirrors combatContext.
    const body = prev.content.length > PREVIOUS_CHAPTER_CHAR_CAP
      ? `…${prev.content.slice(-PREVIOUS_CHAPTER_CHAR_CAP)}`
      : prev.content;
    lines.push(`Previous chapter (Chapter ${prev.chapterIndex + 1} — the one immediately before this):\n${body}`);
  }
  if (chosenText) {
    lines.push(
      `Player's chosen action (verbatim — made at the end of the previous chapter; THIS exact action opens this chapter): "${chosenText}"` +
        (chosenType ? ` [type: ${chosenType}${snapshot?.chosenChoice?.travelMode ? `, travel mode: ${snapshot.chosenChoice.travelMode}` : ''}${chosenDestName ? `, toward ${chosenDestName}` : ''}]` : ''),
    );
  }
  lines.push(
    "CONTINUE SEAMLESSLY from exactly where the previous chapter ended, by ENACTING the chosen action above as this chapter's opening movement. Do NOT repeat, re-describe, or re-tell any event, scene, image, or detail the reader has already seen — move the story forward. If the outline or scene beats below conflict with this anchor, THIS ANCHOR WINS.",
  );
  return lines.join('\n');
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
    arcId,
    chapterId,
    worldId,
    userId,
    model,
    providerOptions,
    language,
    maxSteps = 3,
    skipPass1 = false,
    proseOnly = false,
    signal,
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
        const formattedStats = formatDynamicStats(c.dynamicStats);
        const statsStr = formattedStats ? ` [Stats: ${formattedStats}]` : '';
        const statusTag = c.status && c.status !== 'active' ? ` [STATUS: ${c.status.toUpperCase()}]` : '';
        const relevantTag = c.sceneRelevant ? ' [SCENE-RELEVANT]' : '';
        const movementTag = c.movement ? ` [Movement: ${formatMovement(c.movement)}]` : '';
        const extra: string[] = [];
        if ('background' in c && c.background) extra.push(`Background: ${c.background}`);
        if ('personality' in c && c.personality) extra.push(`Personality: ${c.personality}`);
        if ('goals' in c && c.goals) extra.push(`Goals: ${c.goals}`);
        if ('appearance' in c && c.appearance) extra.push(`Appearance: ${c.appearance}`);
        const extraStr = extra.length > 0 ? `\n  ${extra.join('; ')}` : '';
        return `- ${c.name} (${c.role}${statusTag}${relevantTag}${movementTag}): ${c.description}${statsStr}${extraStr}`;
      }).join('\n')
    : 'No characters yet — you may create new ones.';

  const existingItemsBlock = contextOutput.existingItems.length > 0
    ? contextOutput.existingItems.map(i => {
        const statusTag = i.status && i.status !== 'active' ? ` [STATUS: ${i.status.toUpperCase()}]` : '';
        const desc = i.description ? `: ${i.description}` : '';
        const props = i.properties && Object.keys(i.properties).length > 0
          ? ` [${Object.entries(i.properties).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(', ')}]`
          : '';
        return `- ${i.name} (${i.rarity})${statusTag}${desc}${props}`;
      }).join('\n')
    : 'No items yet.';

  const existingSpecialItemsBlock = contextOutput.existingSpecialItems.length > 0
    ? contextOutput.existingSpecialItems.map(si => {
        const statusTag = si.status && si.status !== 'active' ? ` [STATUS: ${si.status.toUpperCase()}]` : '';
        const desc = si.description ? `: ${si.description}` : '';
        const fields = si.customFields && Object.keys(si.customFields).length > 0
          ? ` [${Object.entries(si.customFields).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(', ')}]`
          : '';
        return `- ${si.name} [${si.category}] (${si.rarity})${statusTag}${desc}${fields}`;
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

  const resourceTemplatesBlock = formatResourceTemplates(contextOutput.resourceTemplates ?? []);

  const organizationTemplatesBlock = contextOutput.organizationTemplates && contextOutput.organizationTemplates.length > 0
    ? contextOutput.organizationTemplates.map((t) => {
        const stats = formatResourceTemplates(t.defaultStats ?? []);
        return `- ${t.type}${t.description ? `: ${t.description}` : ''}\n${stats.split('\n').map((l) => `  ${l}`).join('\n')}`;
      }).join('\n')
    : 'No organization templates defined.';

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // PASS 1 — WRITE the chapter (no tools, pure prose)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  // --- Relationship context ---
  const relationshipsBlock = contextOutput.relationships.length > 0
    ? contextOutput.relationships.map(r => `- ${r.characterA} ↔ ${r.characterB}: ${r.type} (intensity: ${r.intensity})${r.reason ? ` — ${r.reason}` : ''}`).join('\n')
    : 'No established relationships.';

  // --- Mature consequences ---
  const consequencesBlock = contextOutput.matureConsequences.length > 0
    ? contextOutput.matureConsequences.map(c => `- [id:${c.id}] [${c.impact.toUpperCase()}] ${c.description} (planted ch.${c.triggerChapterIndex + 1}, tags: ${c.tags.join(', ')})`).join('\n')
    : 'No mature consequences.';

  // --- Pending echoes (delayed choice consequences; resolve in-story when due) ---
  const pendingEchoes = snapshot?.pendingEchoes ?? [];
  const pendingEchoesBlock = pendingEchoes.length > 0
    ? pendingEchoes.map(e => `- [id:${e.id}] [${e.type.toUpperCase()}] ${e.description} (planted ch.${e.triggerChapterIndex + 1}, comes due around ch.${e.targetChapterIndex + 1})`).join('\n')
    : 'No pending echoes.';

  // --- Active combat ---
  const combatBlock = contextOutput.activeCombat
    ? `ACTIVE COMBAT: ${contextOutput.activeCombat.context}\nCombatants: ${contextOutput.activeCombat.combatants.map(c => `${c.name}(${c.side}) HP:${c.currentHp}/${c.maxHp}${c.defeated ? ' [DEFEATED]' : ''}`).join(', ')}\nRounds played: ${contextOutput.activeCombat.roundCount}\nAvailable actions: ${contextOutput.activeCombat.availableActions.join(', ')}`
    : '';

  // --- Organizations ---
  const organizationsBlock = contextOutput.organizations && contextOutput.organizations.length > 0
    ? contextOutput.organizations.map(o => {
        const statusTag = o.status !== 'active' ? ` [${o.status.toUpperCase()}]` : '';
        return `- ${o.name} (${o.type}${statusTag}): ${o.description}${o.goals ? ` Goals: ${o.goals}` : ''}${o.structure ? ` Structure: ${o.structure}` : ''}${o.memberNames && o.memberNames.length > 0 ? ` [members: ${o.memberNames.join(', ')}]` : ` [${o.memberCount} members]`}`;
      }).join('\n')
    : '';

  // --- Geography (multi-tier map) + location graph (node IDs for travel) ---
  const mapTreeBlock = buildMapTreeBlock(snapshot?.mapTree, snapshot?.movement, snapshot?.travelStatus);
  const geographyBlock = mapTreeBlock;
  const locationGraphBlock = buildLocationGraphBlock(snapshot?.mapTree, snapshot?.movement, snapshot?.travelStatus);

  // --- Scene beats / ending hook / per-character notes (from the context agent) ---
  const sceneBeatsBlock =
    contextOutput.sceneBeats && contextOutput.sceneBeats.length > 0
      ? contextOutput.sceneBeats.map((b, i) => `${i + 1}. ${b}`).join('\n')
      : '';
  const endingHookBlock = contextOutput.endingHook
    ? `=== ENDING HOOK (END HERE — DO NOT RESOLVE) ===\n${contextOutput.endingHook}\nStop the chapter at this unresolved decision point; the player will choose what happens next.\n`
    : '';
  const activeCharacterNotesBlock =
    contextOutput.activeCharacterNotes && contextOutput.activeCharacterNotes.length > 0
      ? contextOutput.activeCharacterNotes
          .map((n) => `- ${n.name}: wants ${n.motivation}; attitude: ${n.attitude}`)
          .join('\n')
      : '';

  // --- Opening phase (chapter 1 only: introduce world + protagonist together) ---
  const currentChapterDoc = await Chapter.findById(chapterId).lean();
  const currentChapterIndex = currentChapterDoc ? currentChapterDoc.chapterIndex : 0;
  const openingPhase = getOpeningPhase(currentChapterIndex);
  const openingInstruction = buildOpeningWriterInstruction(openingPhase, currentChapterIndex);
  // Final recency reminder must match THIS chapter's opening job — the old
  // one told inciting/rising chapters to "introduce the main character" and
  // not open with action, directly contradicting their directives.
  const openingReminder =
    openingPhase === 'opening'
      ? `\n=== REMINDER — THIS IS THE OPENING CHAPTER (INTRODUCE THE WORLD AND THE PROTAGONIST) ===\nDo NOT open with action, a fight, a chase, or tense dialogue — that instinct is OVERRIDDEN here. The FIRST paragraph must ground the reader in the protagonist's ordinary moment (or the player's chosen action, if given) and this world. Reveal who the protagonist is and where/when this is — desires, fears, values, and the basic rules of the world — gradually, through lived experience rather than exposition.\n`
      : '';
  const arcPhase = getArcPhase(contextOutput.arcChapterCount ?? 0);
  const arcEndInstruction = arcPhase === 'ending' ? buildArcEndWriterInstruction(currentChapterIndex + 1) : '';
  // First chapter of a NEW arc (global index > 0 but the current arc has no
  // chapters yet): open by enacting the player's chosen action from the
  // previous arc's final moment, and let the new arc emerge THROUGH it.
  const chosenActionText = snapshot?.chosenChoice?.text ?? snapshot?.playerChoice ?? '';
  const newArcBridgeInstruction =
    currentChapterIndex > 0 && (contextOutput.arcChapterCount ?? 0) === 0
      ? `\n=== NEW ARC — CONTINUE SEAMLESSLY ===\nThis is the first chapter of a new arc. Open by enacting the player's chosen action${chosenActionText ? ` ("${chosenActionText}")` : ''}, continuing directly from the final moment of the previous arc (its final chapter is in the CONTINUATION ANCHOR above). Keep the scene flow, character positions, tone, and unresolved tension of that ending, and let the new arc's setting and theme EMERGE THROUGH the chosen action within this chapter. Do NOT recap or summarize the previous arc, and do NOT restart with a fresh establishing scene — unless the chosen action itself begins a journey to a new place, in which case travel there through the action.\n`
      : '';
  const narrativeStyle = isNarrativeStyle(contextOutput.directorSettings?.narrativeStyle)
    ? contextOutput.directorSettings.narrativeStyle
    : 'balanced';
  const narrativeStyleInstruction = buildNarrativeStyleWriterInstruction(narrativeStyle);
  // The deterministic continuity anchor (previous chapter tail + chosen
  // action) — placed ABOVE the context outline below, because the writer
  // follows the outline strongly and must not let it override the ending of
  // the previous chapter (a common cause of chapters echoing their predecessor).
  const previousChapterBlock = buildPreviousChapterBlock(snapshot, currentChapterIndex);
  // Final-recency continuity reminder for EVERY chapter after the first:
  // without it, the outline/filtered-context in the middle of the prompt is
  // the last strong signal and can pull the opening away from the anchor.
  const continuityReminder =
    currentChapterIndex > 0 && (previousChapterBlock || chosenActionText)
      ? `\n=== REMINDER — CONTINUITY (THIS CHAPTER OPENS FROM THE PREVIOUS CHAPTER'S ENDING) ===\nOpen by ENACTING the player's chosen action in the CONTINUATION ANCHOR, from exactly the previous chapter's final moment. If the outline, scene beats, or filtered context below conflict with that anchor, THE ANCHOR WINS. Do not re-tell, recap, or reset the scene.\n`
      : '';
  console.log(`[Writer] chapterIndex=${currentChapterIndex} openingPhase=${openingPhase ?? 'none'} arcPhase=${arcPhase ?? 'none'} narrativeStyle=${narrativeStyle} prevChapter=${previousChapterBlock ? 'yes' : 'no'}`);

  const cleanProseInstruction = `CRITICAL INSTRUCTION: You must ONLY write the narrative prose of the chapter. Absolutely do NOT output any chapter titles, headings, headers, subtitles, or Markdown headers (e.g., #, ##, ###, "Chapter X: ...", "Chapter 1"). Start directly with the very first sentence of the story.`;

  const writePrompt = `
${openingInstruction ? `${openingInstruction}\n` : ''}${arcEndInstruction ? `${arcEndInstruction}\n` : ''}${newArcBridgeInstruction ? `${newArcBridgeInstruction}\n` : ''}${narrativeStyleInstruction}
Write the next chapter in ${language}.
${previousChapterBlock ? `\n${previousChapterBlock}\n` : ''}
=== STORY CONTEXT ===
${contextOutput.premise ? `Story Premise (player's desired direction): ${contextOutput.premise}\n` : ''}${contextOutput.directorSettings ? `Director Mode — Tone: ${contextOutput.directorSettings.tone}, Pacing: ${contextOutput.directorSettings.pacing}, Narrative Style: ${narrativeStyle}\n` : ''}
Outline: ${contextOutput.outline}
${contextOutput.continuityAnchor ? `Continuity (from context): ${contextOutput.continuityAnchor}\n` : ''}${!previousChapterBlock && snapshot?.playerChoice ? `\nPlayer's Chosen Action (verbatim — this exact action opens the chapter; honor its intent, do not soften or replace it): "${snapshot.playerChoice}"\n` : ''}
Scene: ${contextOutput.currentScene}
${sceneBeatsBlock ? `\nScene Beats (follow in order, do not resolve the dilemma early):\n${sceneBeatsBlock}\n` : ''}
Active Characters: ${existingCharacterNames.join(', ') || 'None specified'}
${sceneRelevantNames.length > 0 ? `Scene-Relevant Characters (prioritize these in this chapter): ${sceneRelevantNames.join(', ')}\n` : ''}${activeCharacterNotesBlock ? `\nActive Character Notes (motivation & attitude this chapter):\n${activeCharacterNotesBlock}\n` : ''}Relevant Plot Points:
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

${combatBlock ? `=== ACTIVE COMBAT ===\n${combatBlock}\n` : ''}${pendingEchoes.length > 0 ? `=== PENDING ECHOES (delayed consequences of earlier choices — pay off the ones that come due in THIS chapter; only foreshadow ones due later) ===\n${pendingEchoesBlock}\n\n` : ''}${endingHookBlock}${openingReminder}
Write the complete chapter now. Use [[char:Name]], [[item:Name:rarity]], [[special:Name:rarity]], [[org:Name]] markup for all entities.
${arcEndInstruction ? `\n=== REMINDER — THIS ARC IS LONG; MOVE TOWARD ITS ENDING ===\n${arcEndInstruction}` : ''}${newArcBridgeInstruction ? `\n=== REMINDER — FIRST CHAPTER OF A NEW ARC ===\n${newArcBridgeInstruction}` : ''}${continuityReminder}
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
      providerOptions,
      abortSignal: signal,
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

    // Save content immediately so the user can start reading. Status stays
    // 'generating' until the WHOLE generation completes (tools + travel) —
    // marking it completed here made snapshot/maturity/arc logic treat a
    // tools-failed chapter as a finished beat.
    await Chapter.findByIdAndUpdate(chapterId, {
      content: chapterContent,
      status: 'generating',
      toolsStatus: 'pending',
    });

    console.log(`[Writer] Pass 1 complete — ${chapterContent.length} chars written, saved to DB`);

    if (proseOnly) {
      // Writing phase ends here — Pass 2 belongs to the tools phase. Running
      // it now as well doubled the tool LLM call and turned tools failures
      // into writing failures (resume rewrote already-saved prose).
      const promptTokens = pass1Usage?.promptTokens || pass1Usage?.inputTokens || 0;
      const completionTokens = pass1Usage?.completionTokens || pass1Usage?.outputTokens || 0;
      return {
        text: chapterContent,
        usage: {
          totalTokens: promptTokens + completionTokens,
          promptTokens,
          completionTokens,
        },
      };
    }
  }
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // PASS 2 — TOOLS: Analyze chapter, update game state, generate choices
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  const choicesTool = makeGenerateChoicesTool(chapterId, playthroughId, worldId);

  const tools = {
    createCharacter: makeCreateCharacterTool(playthroughId, worldId, userId, chapterId, chapterContent),
    createItem: makeCreateItemTool(playthroughId, worldId, userId, chapterId, chapterContent),
    createSpecialItem: makeCreateSpecialItemTool(playthroughId, worldId, userId, chapterId, chapterContent),
    updateItem: makeUpdateItemTool(playthroughId, worldId, userId),
    updateSpecialItem: makeUpdateSpecialItemTool(playthroughId, worldId, userId),
    updateStats: makeUpdateStatsTool(playthroughId, userId),
    updateCharacter: makeUpdateCharacterTool(playthroughId, worldId, userId),
    updateEntityStatus: makeUpdateEntityStatusTool(playthroughId),
    updateRelationship: makeUpdateRelationshipTool(playthroughId, userId),
    plantConsequence: makePlantConsequenceTool(playthroughId, chapterId),
    activateConsequence: makeActivateConsequenceTool(playthroughId, chapterId),
    initiateCombat: makeInitiateCombatTool(playthroughId, chapterId),
    resolveEcho: makeResolveEchoTool(playthroughId, userId, currentChapterIndex),
    summarizeArc: makeSummarizeArcTool({ playthroughId, arcId }),
    generateChoices: choicesTool,
    upsertMapNodes: makeUpsertMapNodesTool({ worldId, playthroughId, chapterId, language, userId }),
    archiveEntity: makeArchiveEntityTool(playthroughId),
    createOrganization: makeCreateOrganizationTool(playthroughId, worldId, userId, chapterId, chapterContent),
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
    upsertMapNodes: 'location:discovered',
    archiveEntity: 'entity:archived',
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

=== RESOURCE TEMPLATES / CHARACTER STATS (keys an NPC may carry; health-like stats are marked HEALTH) ===
${resourceTemplatesBlock}

=== ORGANIZATION TEMPLATES (types an organization may use; stats listed per type) ===
${organizationTemplatesBlock}

${locationGraphBlock ? `\n${locationGraphBlock}\n` : ''}
=== MATURE CONSEQUENCES (mark as activated if woven into this chapter) ===
${consequencesBlock}

=== PENDING ECHOES (delayed consequences of earlier choices — call resolveEcho with its id when its payoff happens in THIS chapter) ===
${pendingEchoesBlock}
${snapshot?.activeCombat ? `\n=== ACTIVE COMBAT (already running from an earlier chapter — do NOT call initiateCombat again; encounter HP is authoritative: do NOT updateStats sheet HP and do NOT mark combatants dead/alive with updateEntityStatus for this fight) ===\nContext: ${snapshot.activeCombat.context}\nCombatants: ${snapshot.activeCombat.combatants.map((c) => `${c.name} (${c.side}) HP:${c.currentHp}/${c.maxHp}${c.defeated ? ' [DEFEATED]' : ''}`).join(', ')}\nRounds played: ${snapshot.activeCombat.roundCount}\nAvailable actions: ${snapshot.activeCombat.availableActions.join(', ')}\n` : ''}
=== INSTRUCTIONS ===
Based on the chapter above:
1. Registration checklist for EVERY creator tool (createCharacter/createItem/createSpecialItem/createOrganization): register ONLY when ALL hold — (a) the entity carries its markup token in the chapter prose ([[char:Name]] / [[item:Name:rarity]] / [[special:Name:rarity]] / [[org:Name]]; item/special rarity must match the token), (b) it is not already in the EXISTING lists above (incl. name variants without diacritics — update the existing record instead), (c) you can justify whyItMatters: recurring role / protagonist gains and will use it / lasting plot impact beyond this scene. Unmarked or incidental mentions stay unregistered prose — the tools REJECT unmarked creations. Per-chapter ceilings (hard caps, NOT quotas — most chapters register 0–1 per kind; spend extra slots only when they genuinely lift the story): ≤3 characters, ≤3 items, ≤2 special items, ≤2 organizations. Common-rarity items/specials may register when they clear the same bar (marked up + justified + within budget) but earn no portrait; significance "key" characters and rare+ items/specials get portraits, "supporting"/common/uncommon creations register without image cost.
1. Create NEW characters only with [[char:]] markup in the prose and not in EXISTING CHARACTERS — never generic background figures, passers-by, or one-scene extras (leave those unmarked in prose too). Set significance: "key" only for recurring/distinctive characters central to upcoming plot; otherwise "supporting". dynamicStats is a SUBSET: send ONLY the stats this character genuinely needs, using the exact template keys above (dot-paths for object children, e.g. "equipment.weapon"). Omitted stats simply do not exist on the NPC — nothing is filled in. For pool stats send a bare number for a fresh, uninjured character (current = cap = that number) or { value, maxV } when entering already hurt. Enum stats MUST pick exactly one listed option. Include background and personality for significant characters.
2. Create NEW items only with [[item:Name:rarity]] markup where the PROTAGONIST gains/possesses it and it will matter beyond this scene (not in EXISTING ITEMS; incidental finds stay unregistered, but a common-rarity item they will rely on later may register). Send properties at creation for traits that are true now (damage, material, durability…).
3. Create NEW special items/abilities only with [[special:Name:rarity]] markup where the protagonist learns/uses it (not in EXISTING SPECIAL ITEMS). Category MUST be one of AVAILABLE SPECIAL ITEM CATEGORIES (copy it from the list; harmless case/diacritic drift resolves to the canonical category). Provide customFields per that category's field definitions — number fields numeric, enum fields one listed option; a required field you omit is default-filled with a warning, while genuinely invalid values are REJECTED with the reason so you can resend corrected.
4. Update stats for characters whose attributes changed. Reference their CURRENT values above and calculate new values based on events. For pool-type stats, you may also update maxV. updateStats may also set a template stat the character does not carry yet (it is added then) — but NEVER update sheet HP after initiating combat in the same chapter: encounter HP is authoritative until the fight ends.
4b. Update character PROFILES with updateCharacter when narrative details changed (level-up demeanor, revealed identity/history, personality/goals shift, new appearance, gained/lost travel capability such as flight/teleport/a mount) — for the protagonist too. A new portrait is generated automatically when appearance/description changes.
4c. Update EXISTING items with updateItem when they are reforged/upgraded (rarity), get a new description/name, or gain properties — do NOT recreate them.
4d. Update EXISTING special items with updateSpecialItem when their power/rank changes (customFields), they change owner, or their description/name/rarity changes — do NOT recreate them.
5. Update entity statuses for any deaths, injuries, destructions, etc. (For items/special-items, updateItem/updateSpecialItem can also set status alongside other edits.)
6. Update relationships with updateRelationship if character dynamics changed (new alliance, betrayal, rivalry, romance, etc.). Also update organizations with updateOrganization when a faction's power, membership, or status shifts.
7. Plant consequence seeds for significant player decisions with delayed effects.
8. Activate any MATURE CONSEQUENCES that were incorporated into this chapter.
9. Initiate combat if a NEW fight scene begins in this chapter (only when there is NO active combat above). You MUST declare currentHp/maxHp for the protagonist AND every enemy: copy them from the EXISTING CHARACTERS sheets above (pool stats read "key=current/cap"; for number-type health stats the cap is the template max). If a combatant has NO health-like stat (marked HEALTH above), estimate currentHp/maxHp from their role, strength and story circumstances — the encounter uses your numbers as-is. Characters created THIS chapter: declare the HP you gave them at creation. After initiateCombat, do NOT updateStats sheet HP for anyone in this fight.
10. Call summarizeArc ONLY if a major story arc concluded (never emit a new_arc choice in the same chapter — pick ONE way to end the arc).
11. Archive entities (characters, items, special items, locations) ONLY when they died, were consumed/destroyed, or will NEVER appear again — never merely because they left the current scene.
12. Update location stats if locations changed (e.g., a town was attacked, corruption spread, population changed).
13. ALWAYS call generateChoices with 3-4 choices for the end of this chapter (unless combat just started and the story continues in combat). Call it LAST — after map/character creation — so travelTo can reference nodes created this chapter by their returned ids.
14. Call resolveEcho for any PENDING ECHO whose delayed consequence came due and paid off in this chapter (pass its id + how it played out).
15. Create NEW organizations only with [[org:Name]] markup. The type MUST match one ORGANIZATION TEMPLATES type exactly (unknown types are REJECTED) and dynamicStats is a subset of THAT type's stats. Update organizations with updateOrganization when power/membership/status shifts.

Call all applicable tools NOW. Do NOT output any text — ONLY tool calls. Work in phases across steps when calls depend on each other: (1) creators first (createCharacter/createItem/createSpecialItem/createOrganization/upsertMapNodes), (2) dependent updates next (updateStats/updateCharacter/updateRelationship/updateOrganization/initiateCombat), (3) generateChoices LAST. You may use follow-up steps to fix any failed tool calls (wrong name, key, or value) before finishing.`.trim();

  // Mark tools as running & notify caller
  await Chapter.findByIdAndUpdate(chapterId, { toolsStatus: 'running' });
  onToolsStart?.();
  console.log(`[Writer] Pass 2 — Running tool calls for chapter=${chapterId}`);

  const toolStream = streamText({
    model,
    providerOptions,
    abortSignal: signal,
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
  // Only a SUCCESSFUL initiateCombat counts — a failed initiation (enemy not
  // found by name, too few combatants) must not suppress choices generation,
  // or the chapter ends with no choices at all.
  const initiatedCombat = toolSteps.some(step =>
    'toolResults' in step &&
    Array.isArray(step.toolResults) &&
    step.toolResults.some((tr) => {
      if (!tr || typeof tr !== 'object' || !('toolName' in tr) || tr.toolName !== 'initiateCombat') {
        return false;
      }
      const result = 'result' in tr ? (tr as { result?: unknown }).result : undefined;
      return (
        typeof result === 'object' &&
        result !== null &&
        (result as { initiated?: unknown }).initiated === true
      );
    })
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
      providerOptions,
      abortSignal: signal,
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
          providerOptions,
          abortSignal: signal,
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
