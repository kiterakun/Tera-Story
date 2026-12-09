import type { IWorldSnapshot, ICharacterRef } from '../../types/agent.types';
import type { ICombatEncounterDocument } from '../../models/CombatEncounter';
import { formatDynamicStats, isHealthKey } from '../../utils/entityStats';
import { buildMapGeographyBlock } from './mapTreeRender';

/**
 * Cap the current chapter's prose carried into the combat prompt. Combat begins
 * at the END of the chapter, so when the prose is longer than the cap we keep
 * the TAIL (the part that leads into the fight) rather than the beginning.
 */
const CHAPTER_CONTENT_CHAR_CAP = 6000;

function buildWorldBlock(snapshot: IWorldSnapshot | undefined): string {
  if (!snapshot) return '';
  const w = snapshot.world;
  const lines: string[] = [
    `=== WORLD ===`,
    `Name: ${w.name} | Genre: ${w.genre}`,
    `Description: ${w.description}`,
  ];
  if (snapshot.premise) lines.push(`Story Premise (player's desired direction): ${snapshot.premise}`);
  if (snapshot.directorSettings) {
    lines.push(
      `Director Mode — Tone: ${snapshot.directorSettings.tone}, Pacing: ${snapshot.directorSettings.pacing}, Narrative Style: ${snapshot.directorSettings.narrativeStyle}`,
    );
  }
  return lines.join('\n');
}

function buildArcMemoryBlock(snapshot: IWorldSnapshot | undefined): string {
  if (!snapshot) return '';
  const arc = snapshot.arc;
  const lines: string[] = [];

  // The current (most recent) chapter is provided fresh by buildCurrentChapterBlock,
  // so here we only carry longer-term background: prior arc summaries + bridge.
  if (arc.previousArcSummaries.length > 0) {
    lines.push(
      `Previous arcs: ${arc.previousArcSummaries
        .map((s) => `Arc ${s.arcIndex + 1} "${s.title}"${s.summary ? `: ${s.summary}` : ''}`)
        .join(' | ')}`,
    );
  }
  if (arc.bridgeChapter?.content?.trim()) {
    lines.push(`Previous arc bridge: ${arc.bridgeChapter.content}`);
  }
  if (lines.length === 0) return '';
  return `=== STORY BACKGROUND (previous arcs) ===\n${lines.join('\n')}`;
}

function buildCurrentChapterBlock(currentChapterContent?: string): string {
  if (!currentChapterContent || currentChapterContent.trim().length === 0) return '';
  // Combat starts at the end of the chapter — keep the tail when it is too long.
  const body = currentChapterContent.length > CHAPTER_CONTENT_CHAR_CAP
    ? `…${currentChapterContent.slice(-CHAPTER_CONTENT_CHAR_CAP)}`
    : currentChapterContent;
  return `=== CURRENT CHAPTER (the combat begins at the END of this chapter) ===\n${body}`;
}

/** HP-like stat keys are dropped from profiles: the authoritative live HP is in
 *  COMBAT STATE, and the character-sheet HP is only synced when combat ends.
 *  Uses the shared health-key matcher so number-type health stats (Sinh lực
 *  as `number`) are filtered exactly like pools. */
function isHpKey(k: string): boolean {
  return isHealthKey(k);
}

function buildCharacterLine(c: ICharacterRef): string {
  // Accept both the structured stat array and the legacy flat Record shape.
  const rawStats = c.dynamicStats as unknown;
  const stats = Array.isArray(rawStats)
    ? rawStats.filter((s: { k: string }) => !isHpKey(s.k))
    : Object.fromEntries(Object.entries((rawStats ?? {}) as Record<string, unknown>).filter(([k]) => !isHpKey(k)));
  const formatted = formatDynamicStats(stats as never);
  const statsStr = formatted ? ` [Stats: ${formatted}]` : '';
  const statusTag = c.status && c.status !== 'active' ? ` [STATUS: ${c.status.toUpperCase()}]` : '';
  const extra: string[] = [];
  if (c.background) extra.push(`Background: ${c.background}`);
  if (c.personality) extra.push(`Personality: ${c.personality}`);
  if (c.goals) extra.push(`Goals: ${c.goals}`);
  if (c.appearance) extra.push(`Appearance: ${c.appearance}`);
  const extraStr = extra.length > 0 ? `\n  ${extra.join('; ')}` : '';
  return `- ${c.name} (${c.role}${statusTag}): ${c.description}${statsStr}${extraStr}`;
}

function buildProtagonistBlock(snapshot: IWorldSnapshot | undefined): string {
  if (!snapshot) return '';
  const protagonist = snapshot.characters.find((c) => c.role === 'protagonist');
  if (!protagonist) return '';
  return `=== PROTAGONIST ===\n${buildCharacterLine(protagonist)}`;
}

function buildCombatantsBlock(
  snapshot: IWorldSnapshot | undefined,
  encounter: ICombatEncounterDocument,
): string {
  const lines: string[] = ['=== COMBATANTS (full profiles) ==='];
  for (const combatant of encounter.combatants) {
    const profile = snapshot?.characters.find((c) => c.name === combatant.name);
    const hp = `HP ${combatant.currentHp}/${combatant.maxHp}${combatant.defeated ? ' (DEFEATED)' : ''}`;
    if (profile) {
      lines.push(`${buildCharacterLine(profile)} [${combatant.side} — ${hp}]`);
    } else {
      lines.push(`- ${combatant.name} (${combatant.side}) — ${hp}`);
    }
  }
  return lines.join('\n');
}

function buildItemsBlock(snapshot: IWorldSnapshot | undefined): string {
  if (!snapshot) return '';
  const lines: string[] = ['=== ITEMS ==='];
  if (snapshot.items.length === 0) {
    lines.push('No items.');
  } else {
    for (const i of snapshot.items) {
      const statusTag = i.status && i.status !== 'active' ? ` [STATUS: ${i.status.toUpperCase()}]` : '';
      lines.push(`- ${i.name} (${i.rarity})${statusTag}`);
    }
  }
  return lines.join('\n');
}

function buildSpecialItemsBlock(snapshot: IWorldSnapshot | undefined): string {
  if (!snapshot) return '';
  const lines: string[] = ['=== SPECIAL ITEMS / ABILITIES (usable in combat) ==='];
  if (snapshot.specialItems.length === 0) {
    lines.push('No special items.');
  } else {
    for (const si of snapshot.specialItems) {
      const statusTag = si.status && si.status !== 'active' ? ` [STATUS: ${si.status.toUpperCase()}]` : '';
      lines.push(`- ${si.name} [${si.category}] (${si.rarity})${statusTag}`);
    }
  }
  return lines.join('\n');
}

function buildRelationshipsBlock(snapshot: IWorldSnapshot | undefined): string {
  if (!snapshot || snapshot.relationships.length === 0) return '';
  return `=== RELATIONSHIPS ===\n${snapshot.relationships
    .map((r) => `- ${r.characterA} ↔ ${r.characterB}: ${r.type} (intensity: ${r.intensity})`)
    .join('\n')}`;
}

function buildOrganizationsBlock(snapshot: IWorldSnapshot | undefined): string {
  if (!snapshot || snapshot.organizations.length === 0) return '';
  return `=== ORGANIZATIONS ===\n${snapshot.organizations
    .map((o) => {
      const statusTag = o.status !== 'active' ? ` [${o.status.toUpperCase()}]` : '';
      return `- ${o.name} (${o.type}${statusTag}): ${o.description}${o.goals ? ` Goals: ${o.goals}` : ''} [${o.memberCount} members]`;
    })
    .join('\n')}`;
}

function buildConsequencesBlock(snapshot: IWorldSnapshot | undefined): string {
  if (!snapshot || snapshot.matureConsequences.length === 0) return '';
  return `=== MATURE CONSEQUENCES (may resurface during combat) ===\n${snapshot.matureConsequences
    .map((c) => `- [${c.impact.toUpperCase()}] ${c.description} (tags: ${c.tags.join(', ')})`)
    .join('\n')}`;
}

function buildCombatStateBlock(
  encounter: ICombatEncounterDocument,
  playerAction: string,
): string {
  const playerCombatants = encounter.combatants.filter((c) => c.side === 'player' && !c.defeated);
  const enemyCombatants = encounter.combatants.filter((c) => c.side === 'enemy' && !c.defeated);
  const previousRounds = encounter.rounds.length > 0
    ? encounter.rounds.slice(-3).map((r) => `Round ${r.roundIndex + 1}: ${r.playerAction} → ${r.narrative}`).join('\n')
    : 'First round';

  return [
    `=== COMBAT STATE ===`,
    `Combat Scene: ${encounter.context}`,
    `Round: ${encounter.rounds.length + 1}`,
    ``,
    `Player Side:`,
    playerCombatants.map((c) => `- ${c.name}: HP ${c.currentHp}/${c.maxHp}`).join('\n'),
    ``,
    `Enemy Side:`,
    enemyCombatants.map((c) => `- ${c.name}: HP ${c.currentHp}/${c.maxHp}`).join('\n'),
    ``,
    `Previous Rounds:`,
    previousRounds,
    ``,
    `Player Action: "${playerAction}"`,
  ].join('\n');
}

/**
 * Build a rich, grounded context block for the combat narrator.
 *
 * Reuses the deterministic WorldSnapshot (the same source of truth used by the
 * context agent and the two-pass writer) so combat narration and the choices it
 * generates stay consistent with the world, the characters, their items and
 * abilities, the current location and the broader story — instead of the narrow
 * HP-plus-three-rounds view the narrator used to get.
 */
export function buildCombatContext(
  snapshot: IWorldSnapshot | undefined,
  encounter: ICombatEncounterDocument,
  playerAction: string,
  currentChapterContent?: string,
): string {
  const blocks: string[] = [
    buildWorldBlock(snapshot),
    buildArcMemoryBlock(snapshot),
    buildCurrentChapterBlock(currentChapterContent),
    buildMapGeographyBlock(snapshot?.mapTree, snapshot?.movement, { reachableLimit: 12 }),
    buildProtagonistBlock(snapshot),
    buildCombatantsBlock(snapshot, encounter),
    buildItemsBlock(snapshot),
    buildSpecialItemsBlock(snapshot),
    buildRelationshipsBlock(snapshot),
    buildOrganizationsBlock(snapshot),
    buildConsequencesBlock(snapshot),
    buildCombatStateBlock(encounter, playerAction),
  ];
  return blocks.filter((b) => b && b.trim().length > 0).join('\n\n');
}