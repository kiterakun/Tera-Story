import { streamText } from 'ai';
import type { AgentProviderOptions } from '../providers/registry';
import type { LanguageModel } from 'ai';
import { z } from 'zod';
import { extractJson } from '../utils/jsonExtractor';
import { formatDynamicStats } from '../utils/entityStats';
import { renderPrompt } from './prompts/renderPrompt';
import type { IContextOutput } from '../types/agent.types';
import type { IWorldSnapshot } from '../types/agent.types';
import { buildWorldSnapshot } from '../services/story/worldSnapshot';
import { formatMovement } from '../utils/movement';
import { getOpeningPhase, buildOpeningContextInstruction } from '../services/story/openingPhase';
import { getArcPhase, buildArcEndContextInstruction } from '../services/story/arcPhase';
import { isNarrativeStyle, buildNarrativeStyleContextInstruction } from '../services/story/narrativeStyle';
import { buildMapGeographyBlock } from '../services/story/mapTreeRender';

export interface ContextAgentParams {
  playthroughId: string;
  currentArcId?: string;
  playerChoice: string;
  /** The picked choice resolved structurally; forwarded to the snapshot builder. */
  chosenChoice?: { type?: 'continue' | 'new_arc' | 'custom'; travelTo?: string; travelMode?: string };
  userId: string;
  model: LanguageModel;
  /** Reasoning/thinking provider options from user agent settings. */
  providerOptions?: AgentProviderOptions;
  language: string;
  /** How many recent chapters to load into context (default: whole arc). */
  recentChapterLimit?: number;
  /** Pre-built deterministic snapshot. When omitted, one is built from the DB. */
  snapshot?: IWorldSnapshot;
  /** Aborts the LLM stream when the client disconnects/cancels. */
  signal?: AbortSignal;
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
): Promise<ContextOutput> {
  const { playerChoice, model, providerOptions, language, signal } = params;

  const snapshot =
    params.snapshot ??
    (await buildWorldSnapshot({
      playthroughId: params.playthroughId,
      playerChoice,
      language,
      recentChapterLimit: params.recentChapterLimit,
      arcId: params.currentArcId,
      chosenChoice: params.chosenChoice,
    }));

  const { world, characters, items, specialItems, organizations, relationships, matureConsequences, activeCombat, arc } = snapshot;
  const arcChapterCount = arc.recentChapters.length;
  const chapterCount = arc.chapterCount;

  // ── World info ──
  const worldInfo = [
    `World: ${world.name}`,
    `Genre: ${world.genre}`,
    `Description: ${world.description}`,
    world.mapScale === 'multiverse' || world.mapScale === 'world'
      ? `Total area: infinite (unbounded at the top tier — area is defined per map node)`
      : world.totalArea
        ? `Total area: ${world.totalArea} ${world.areaUnit || 'km²'}`
        : '',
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
      const stats = formatDynamicStats(c.dynamicStats);
      const statusTag = c.status && c.status !== 'active' ? ` [STATUS: ${c.status.toUpperCase()}]` : '';
      const profile: string[] = [];
      if (c.background) profile.push(`Background: ${c.background}`);
      if (c.personality) profile.push(`Personality: ${c.personality}`);
      if (c.goals) profile.push(`Goals: ${c.goals}`);
      if (c.appearance) profile.push(`Appearance: ${c.appearance}`);
      const profileStr = profile.length > 0 ? ` (${profile.join('; ')})` : '';
      const movementStr = c.movement ? ` [Movement: ${formatMovement(c.movement)}]` : '';
      return `- ${c.name} (${c.role}${statusTag}${movementStr}): ${c.description}${stats ? ` [${stats}]` : ''}${profileStr}`;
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
      ? relationships.map((r) => `- ${r.characterA} ↔ ${r.characterB}: ${r.type} (intensity: ${r.intensity})${r.reason ? ` — ${r.reason}` : ''}`).join('\n')
      : 'No established relationships yet.';

  const consequencesInfo =
    matureConsequences.length > 0
      ? matureConsequences.map((s) => `- [id:${s.id}] [${s.impact.toUpperCase()}] ${s.description} (planted in chapter ${s.triggerChapterIndex + 1}, tags: ${s.tags.join(', ')})`).join('\n')
      : 'No mature consequences.';

  const pendingEchoes = snapshot.pendingEchoes ?? [];
  const echoesInfo =
    pendingEchoes.length > 0
      ? pendingEchoes
          .map((e) => `- [${e.type.toUpperCase()}] ${e.description} (planted in chapter ${e.triggerChapterIndex + 1}, comes due around chapter ${e.targetChapterIndex + 1})`)
          .join('\n')
      : 'No pending echoes.';

  const combatInfo = activeCombat
    ? `ACTIVE COMBAT: ${activeCombat.context}\nCombatants: ${activeCombat.combatants.map((c) => `${c.name} (${c.side}) HP:${c.currentHp}/${c.maxHp}${c.defeated ? ' [DEFEATED]' : ''}`).join(', ')}\nRounds played: ${activeCombat.roundCount}\nAvailable actions: ${activeCombat.availableActions.join(', ')}`
    : '';

  const geographyInfo = buildGeographyInfo(snapshot);

  const organizationsInfo =
    organizations.length > 0
      ? organizations.map((o) => {
          const stats = formatDynamicStats(o.dynamicStats);
          const statusTag = o.status !== 'active' ? ` [STATUS: ${o.status.toUpperCase()}]` : '';
          const goalsStr = o.goals ? ` Goals: ${o.goals}.` : '';
          const structureStr = o.structure ? ` Structure: ${o.structure}.` : '';
          const membersStr = o.memberNames && o.memberNames.length > 0 ? ` [members: ${o.memberNames.join(', ')}]` : ` [${o.memberCount} members]`;
          return `- ${o.name} (${o.type}${statusTag}): ${o.description}${goalsStr}${structureStr}${stats ? ` [${stats}]` : ''}${membersStr}`;
        }).join('\n')
      : 'No organizations established yet.';

  const premiseInfo = snapshot.premise ? `The player has described their desired story direction: "${snapshot.premise}"` : '';

  const director = snapshot.directorSettings ?? { tone: 'balanced', pacing: 'normal', narrativeStyle: 'balanced' };
  const narrativeStyle = isNarrativeStyle(director.narrativeStyle) ? director.narrativeStyle : 'balanced';
  const directorInfo = `\n=== DIRECTOR MODE ===\nTone: ${director.tone}\nPacing: ${director.pacing}\nNarrative Style: ${narrativeStyle}\nLean into these when crafting the outline and scene.`;
  const directorInstruction = `\n=== DIRECTOR INSTRUCTIONS ===\nTone: ${director.tone === 'whimsical' ? 'Be playful, witty, and slightly absurd; favor humor and irony.' : director.tone === 'serious' ? 'Lean into gravitas, moral stakes, and consequences. Avoid irony or breaking the fourth wall.' : 'Balance gravitas with warmth and humor.'}\nPacing: ${director.pacing === 'fast' ? 'Move the plot forward each chapter with new developments.' : director.pacing === 'slow' ? 'Savor the moment; linger on atmosphere and inner thought.' : 'Balance momentum with breathing room.'}\n${buildNarrativeStyleContextInstruction(narrativeStyle)}`;

  // The snapshot knows which chapter is being generated (nextChapterIndex).
  // Deriving it as chapterCount-1 here made context plan the PREVIOUS
  // opening job while the writer (real chapter index) executed the next one.
  const currentChapterIndex = arc.nextChapterIndex ?? Math.max(0, chapterCount - 1);
  const openingPhase = getOpeningPhase(currentChapterIndex);
  const openingContextInstruction = buildOpeningContextInstruction(openingPhase, currentChapterIndex);
  const arcPhase = getArcPhase(arcChapterCount);
  const arcEndContextInstruction = arcPhase === 'ending' ? buildArcEndContextInstruction(currentChapterIndex + 1) : '';

  // ── Continuation anchor (deterministic, highest priority) ──
  // Built from the snapshot (previous chapter tail + the structured chosen
  // choice) and placed at the TOP of the prompt so the context agent plans
  // the opening as the enactment of this exact action — not as a fresh,
  // freely-invented scene that the writer then obeys over the previous
  // chapter's ending.
  const chosenChoice = snapshot.chosenChoice;
  const prevChapterRef =
    arc.bridgeChapter ??
    [...arc.recentChapters]
      .filter((c) => c.chapterIndex < currentChapterIndex)
      .sort((a, b) => b.chapterIndex - a.chapterIndex)[0];
  const chosenDestName = chosenChoice?.travelTo
    ? snapshot.mapTree.nodes.find((n) => n.id === chosenChoice.travelTo)?.name
    : undefined;
  const continuationAnchor =
    prevChapterRef || playerChoice
      ? [
          '=== CONTINUATION ANCHOR — HIGHEST PRIORITY FOR THIS CHAPTER\'S OPENING ===',
          prevChapterRef
            ? `Previous chapter: Chapter ${prevChapterRef.chapterIndex + 1}${arc.bridgeChapter && arc.recentChapters.length === 0 ? ' — the FINAL chapter of the previous arc' : ''}. Its final moment is the launchpad for this chapter (full text in RECENT CHAPTERS below; here is its tail):\n${prevChapterRef.content.slice(-3000)}`
            : 'No previous chapter (this is the opening chapter).',
          `Player's chosen action (verbatim — this exact action opens the chapter): "${snapshot.playerChoice || playerChoice}"`,
          chosenChoice?.type
            ? `Choice type: ${chosenChoice.type}${chosenChoice.travelMode ? ` (travel mode: ${chosenChoice.travelMode})` : ''}${chosenDestName ? ` toward ${chosenDestName}` : ''}.`
            : '',
          'DIRECTIVE: "currentScene", "sceneBeats[0]" and the opening of "outline" MUST enact this chosen action as the immediate continuation of the previous chapter\'s final moment. No recap, no time-skip, and no fresh establishing scene unless the chosen action itself implies one. Also fill "continuityAnchor" with one short statement: final moment → chosen action → opening state.',
        ]
          .filter(Boolean)
          .join('\n')
      : '';
  console.log(`[Context] chapterCount=${chapterCount} chapterIndex=${currentChapterIndex} openingPhase=${openingPhase ?? 'none'} arcChapters=${arcChapterCount} arcPhase=${arcPhase ?? 'none'}`);

  const isColdStart = arc.recentChapters.length === 0 && !arc.bridgeChapter;
  const chapterTextsParts: string[] = [];
  if (arc.bridgeChapter) {
    chapterTextsParts.push(`[End of previous arc — Chapter ${arc.bridgeChapter.chapterIndex + 1}]\n${arc.bridgeChapter.content}`);
  }
  if (arc.recentChapters.length > 0) {
    chapterTextsParts.push(arc.recentChapters.map((ch) => `[Chapter ${ch.chapterIndex + 1}]\n${ch.content}`).join('\n---\n'));
  }
  const chapterTexts = chapterTextsParts.length > 0 ? chapterTextsParts.join('\n---\n') : 'No chapters yet (beginning of story).';

  const arcSummaries =
    arc.previousArcSummaries.length > 0
      ? arc.previousArcSummaries.map((a) => `Arc ${a.arcIndex}: "${a.title}" — ${a.summary || 'No summary'}`).join('\n')
      : 'No previous arcs.';

  const userPrompt = `
Language: ${language}
${continuationAnchor ? `${continuationAnchor}\n` : ''}Player's choice: "${playerChoice}"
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

=== PENDING ECHOES (delayed consequences of earlier choices — when one comes due in this chapter, weave its payoff in naturally) ===
${echoesInfo}

${combatInfo ? `=== ACTIVE COMBAT ===\n${combatInfo}\n` : ''}${geographyInfo ? `${geographyInfo}\n` : ''}=== PREVIOUS ARC SUMMARIES ===
${arcSummaries}

=== RECENT CHAPTERS ===
${arc.bridgeChapter ? `The current arc just began and has no chapters yet. The FINAL chapter of the previous arc is included first below — read it carefully and continue the story SEAMLESSLY from exactly where it ended.\n\n` : ''}${isColdStart ? 'This is the very beginning of the story. No chapters have been written yet.' : chapterTexts}

${openingContextInstruction}

${arcEndContextInstruction}

Based on the player's choice and the FULL story state above, produce the JSON context for the next chapter writer. Your "currentScene" and "sceneBeats[0]" MUST enact the CONTINUATION ANCHOR's chosen action from the previous chapter's final moment.
`.trim();

  const result = streamText({
    model,
    providerOptions,
    abortSignal: signal,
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

  // Tolerant per-field parsing: one malformed field (e.g. relevantPlotPoints
  // as a bare string) must not fail the whole context phase after retries —
  // the retry loop re-runs the identical prompt with no repair feedback.
  const contextOutputSchema = z.object({
    outline: z.string().catch(''),
    filteredContext: z.string().catch(''),
    activeCharacters: z.array(z.string()).catch([]),
    activeCharacterNotes: z
      .array(z.object({ name: z.string().catch(''), motivation: z.string().catch(''), attitude: z.string().catch('') }))
      .catch([]),
    currentScene: z.string().catch(''),
    sceneBeats: z.array(z.string()).catch([]),
    endingHook: z.string().catch(''),
    continuityAnchor: z.string().catch(''),
    relevantPlotPoints: z
      .union([z.array(z.string()), z.string()])
      .transform((v) => (Array.isArray(v) ? v : v ? [v] : []))
      .catch([]),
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
    organizationTemplates: snapshot.templates.organizations,
    relationships,
    matureConsequences,
    activeCombat,
    organizations,
    currentScene: validated.currentScene ?? '',
    sceneBeats: validated.sceneBeats ?? [],
    endingHook: validated.endingHook ?? '',
    continuityAnchor: validated.continuityAnchor ?? '',
    activeCharacterNotes: validated.activeCharacterNotes ?? [],
    relevantPlotPoints: validated.relevantPlotPoints ?? [],
    arcChapterCount,
    usage: { inputTokens, outputTokens: usage?.outputTokens ?? 0 },
  };
}

/** Compact geography block for the context prompt (full multi-tier MapNode tree). */
function buildGeographyInfo(snapshot: IWorldSnapshot): string {
  return buildMapGeographyBlock(snapshot.mapTree, snapshot.movement, {
    travelStatus: snapshot.travelStatus,
  });
}