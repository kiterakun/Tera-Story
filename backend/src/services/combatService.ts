import { streamText } from 'ai';
import type { AgentProviderOptions } from '../providers/registry';
import type { LanguageModel } from 'ai';
import { extractJson } from '../utils/jsonExtractor';
import { z } from 'zod';
import { CombatEncounter, ICombatEncounterDocument } from '../models/CombatEncounter';
import { Character } from '../models/Character';
import { updateStat } from './characterService';
import { findHealthStat } from '../utils/entityStats';
import { checkAchievements } from './achievementService';
import { addXp, XP_REWARDS } from './progressionService';
import { emit } from './sseManager';
import { buildCombatContext } from './story/combatContext';
import { invalidateSnapshot } from './story/snapshotCache';
import type { IWorldSnapshot } from '../types/agent.types';

interface CombatActionResult {
  narrative: string;
  encounter: ICombatEncounterDocument;
  stateChanges: Array<{ characterName: string; stat: string; oldValue: number; newValue: number }>;
}

type ChapterChoice = { text: string; type: 'continue' | 'new_arc' | 'custom' };

export async function resolveCombatAction(
  combatId: string,
  playerAction: string,
  userId: string,
  model: LanguageModel,
  language: string,
  snapshot?: IWorldSnapshot,
  currentChapterContent?: string,
  providerOptions?: AgentProviderOptions
): Promise<CombatActionResult> {
  const encounter = await CombatEncounter.findById(combatId);
  if (!encounter) throw new Error('Combat encounter not found');
  if (encounter.status !== 'active') throw new Error('Combat is not active');

  const playerCombatants = encounter.combatants.filter((c) => c.side === 'player' && !c.defeated);
  const enemyCombatants = encounter.combatants.filter((c) => c.side === 'enemy' && !c.defeated);

  if (playerCombatants.length === 0 || enemyCombatants.length === 0) {
    throw new Error('Combat has already ended');
  }

  // Build a rich, grounded combat context from the deterministic WorldSnapshot
  // (world, arc memory, geography, protagonist, combatant profiles, items,
  // special items/abilities, relationships, organizations, consequences) plus
  // the current chapter's prose (so the narrator knows where the fight began)
  // and the live combat state. Falls back to the bare combat state when no
  // snapshot is supplied (e.g. unit tests that exercise the validation branches).
  const combatState = buildCombatContext(snapshot, encounter, playerAction, currentChapterContent);

  // Resolve combat using AI
  const result = streamText({
    model,
    providerOptions,
    system: `You are a combat narrator for an interactive RPG novel. You are given the full story context — the world and its tone, recent story events, the current location and nearby geography, the protagonist and every combatant's profile, the items and special items/abilities in play, relationships, organizations and pending consequences — followed by the live combat state and the player's action. Resolve this combat round.

Respond ONLY with valid JSON matching this schema:
{
  "narrative": "string (2-3 vivid paragraphs describing what happens)",
  "damages": [
    { "target": "character name", "amount": number, "type": "damage|heal" }
  ],
  "newAvailableActions": ["action 1", "action 2", "action 3"],
  "combatEnded": false,
  "endReason": null|"victory"|"defeat"|"fled",
  "choicesForNextChapter": [{"text": "choice 1", "type": "continue"}, {"text": "choice 2", "type": "continue"}]
}

RULES:
- Ground the narrative in the provided context: use the real location and geography, the characters' personalities and goals, and the items/special abilities they actually possess. Do not contradict established facts or the story's tone.
- Damage should be proportional to combatant strength and action quality. A combatant may only be healed up to their maxHp; HP cannot go below 0.
- Only reference characters, items, abilities and locations that appear in the context above — never invent new named entities.
- newAvailableActions: provide 3-4 new context-aware actions for the NEXT round (if combatEnded is false). Tie them to the scene, the combatants' abilities and the surroundings.
- Set combatEnded=true if all enemies are defeated (victory), player HP reaches 0 (defeat), or player successfully flees.
- endReason: "victory" | "defeat" | "fled" | null.
- choicesForNextChapter: MUST provide 3-4 choices IF AND ONLY IF combatEnded is true. Each choice must be a genuinely different path that follows naturally from how the combat ended, reference real characters/locations/consequences where relevant, and carry real stakes — not generic "go left/go right".
- Write the narrative in ${language}`,
    prompt: combatState,
    temperature: 0.7,
  });

  const text = await result.text;
  const parsedRaw = extractJson(text);

  const combatOutputSchema = z.object({
    narrative: z.string(),
    damages: z.array(z.object({
      target: z.string(),
      amount: z.number(),
      type: z.enum(['damage', 'heal'])
    })).optional(),
    newAvailableActions: z.array(z.string()).optional(),
    combatEnded: z.boolean(),
    endReason: z.enum(['victory', 'defeat', 'fled']).nullable(),
    choicesForNextChapter: z.array(z.object({
      text: z.string(),
      type: z.enum(['continue', 'new_arc', 'custom'])
    })).optional()
  });

  const parsed = combatOutputSchema.parse(parsedRaw);

  // Apply damages
  const stateChanges: Array<{ characterName: string; stat: string; oldValue: number; newValue: number }> = [];
  for (const dmg of parsed.damages || []) {
    const combatant = encounter.combatants.find((c) => c.name === dmg.target);
    if (!combatant) continue;

    const oldHp = combatant.currentHp;
    // Clamp: a negative "damage" must not overheal past max, and a negative
    // "heal" must not act as lethal damage.
    const amount = Math.max(0, dmg.amount);
    if (dmg.type === 'damage') {
      combatant.currentHp = Math.max(0, combatant.currentHp - amount);
    } else if (dmg.type === 'heal') {
      combatant.currentHp = Math.min(combatant.maxHp, combatant.currentHp + amount);
    }

    if (combatant.currentHp <= 0) {
      combatant.defeated = true;
    }

    stateChanges.push({
      characterName: dmg.target,
      stat: 'HP',
      oldValue: oldHp,
      newValue: combatant.currentHp,
    });
  }

  // Derive the end state from actual HP — the LLM's combatEnded flag alone
  // can soft-lock the encounter (claims victory while enemies stand, or
  // keeps fighting after a side is wiped). HP wins; only `fled` (unverifiable
  // from HP) is taken from the LLM as-is.
  const playerSide = encounter.combatants.filter((c) => c.side === 'player');
  const enemySide = encounter.combatants.filter((c) => c.side !== 'player');
  const playerDown = playerSide.length > 0 && playerSide.every((c) => c.currentHp <= 0);
  const enemiesDown = enemySide.length > 0 && enemySide.every((c) => c.currentHp <= 0);
  let combatEnded = parsed.combatEnded;
  let endReason = parsed.endReason;
  if (playerDown) {
    combatEnded = true;
    endReason = 'defeat';
  } else if (enemiesDown) {
    combatEnded = true;
    endReason = 'victory';
  } else if (parsed.combatEnded && parsed.endReason !== 'fled') {
    combatEnded = false;
    endReason = null;
  }

  // Update actions if combat continues
  if (!combatEnded && parsed.newAvailableActions && parsed.newAvailableActions.length > 0) {
    encounter.availableActions = parsed.newAvailableActions;
  }

  // Add round
  encounter.rounds.push({
    roundIndex: encounter.rounds.length,
    playerAction,
    narrative: parsed.narrative || '',
    stateChanges,
  });

  // Check combat end — status is set but NOT synced to characters yet
  if (combatEnded) {
    encounter.status = endReason === 'victory' ? 'victory'
      : endReason === 'defeat' ? 'defeat'
      : endReason === 'fled' ? 'fled'
      : 'resolved';
  }

  // Award XP for combat victory — guarded by xpAwarded flag for idempotency.
  // The flag MUST be flipped to true *before* the atomic $set below so it is
  // persisted in the same round-trip; otherwise the DB keeps xpAwarded=false
  // forever and the idempotency guard never engages (double XP on retry).
  const willAwardXp = encounter.status === 'victory' && !encounter.xpAwarded;
  if (willAwardXp) {
    encounter.xpAwarded = true;
  }

  // Atomic save with optimistic concurrency: only update if still active
  // and no other round has been added since we loaded. Prevents lost updates
  // from concurrent combat actions (double-submit / retry).
  const expectedRounds = encounter.rounds.length - 1; // we just pushed one
  const updated = await CombatEncounter.findOneAndUpdate(
    // NOTE: array-length matching needs $size — a 'rounds.length' dot-path
    // filter silently never matches, which made EVERY combat action fail
    // here with "modified by another action".
    { _id: combatId, status: 'active', rounds: { $size: expectedRounds } },
    {
      $set: {
        combatants: encounter.combatants,
        availableActions: encounter.availableActions,
        rounds: encounter.rounds,
        status: encounter.status,
        xpAwarded: encounter.xpAwarded,
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    // Another request modified the encounter first — do not apply HP sync
    // or XP; the caller should retry with fresh state.
    throw new Error('Combat was modified by another action. Please try again.');
  }

  // Sync HP changes to character stats (after successful save)
  if (combatEnded) {
    // Combat is over — drop any cached snapshot for this encounter so memory is
    // freed and a fresh snapshot is built if the chapter is ever resolved again.
    invalidateSnapshot(encounter.playthroughId.toString(), encounter.chapterId.toString());
    for (const combatant of encounter.combatants) {
      if (combatant.side === 'player') {
        const char = await Character.findById(combatant.characterId).lean();
        if (char) {
          const hpStat = findHealthStat(char.dynamicStats);
          if (hpStat) {
            try {
              await updateStat(char._id.toString(), hpStat.k, combatant.currentHp, userId);
            } catch { /* non-fatal */ }
          }
        }
      }
    }
  }

  // Award XP for combat victory — the flag was already persisted as true in
  // the atomic update above, so this only fires on the first winning round.
  if (willAwardXp) {
    try {
      await addXp(userId, XP_REWARDS.combat_win!, 'combat_win', {
        playthroughId: encounter.playthroughId.toString(),
      });
      // Advance the daily win_combat quest (dynamic import avoids a cycle).
      try {
        const { updateQuestProgress } = await import('./dailyService');
        await updateQuestProgress(userId, 'win_combat', 1);
      } catch (qErr) {
        console.error('Failed to update win_combat quest progress:', qErr);
      }
      // Evaluate combat achievements now (previously only on the next chapter).
      try {
        await checkAchievements(userId, {
          type: 'combat_won',
          data: { playthroughId: encounter.playthroughId.toString() },
        });
      } catch (aErr) {
        console.error('Failed to check combat achievements:', aErr);
      }
    } catch (err) {
      console.error('Failed to award combat XP:', err);
    }
  }

  // Append narrative to the chapter that CONTAINS this combat — not whatever
  // chapter happens to be latest (a new chapter may have been generated while
  // combat was active). Atomic $concat avoids races with generation.
  try {
    const { Chapter } = await import('../models/Chapter');
    const targetChapter = await Chapter.findById(encounter.chapterId)
      .select('_id')
      .lean();

    if (targetChapter) {
      const appendedText = `\n\n> **${playerAction}**\n\n${parsed.narrative}`;
      // Merge the narrative append and (if combat ended) the next-chapter
      // choices into a SINGLE atomic update. Choices are only written when
      // the chapter has none yet — never overwrite choices the tools phase
      // already generated for this chapter.
      const addChoices =
        combatEnded &&
        parsed.choicesForNextChapter &&
        parsed.choicesForNextChapter.length > 0;
      await Chapter.findByIdAndUpdate(targetChapter._id, [
        {
          $set: {
            content: { $concat: ['$content', appendedText] },
            ...(addChoices
              ? {
                  choices: {
                    $cond: [
                      { $eq: [{ $size: { $ifNull: ['$choices', []] } }, 0] },
                      parsed.choicesForNextChapter as ChapterChoice[],
                      '$choices',
                    ],
                  },
                }
              : {}),
          },
        },
      ]);
    }
  } catch (err) {
    console.error('Failed to append combat narrative to chapter:', err);
  }

  // Emit SSE event for real-time push notification
  const playthroughId = encounter.playthroughId.toString();
  emit(playthroughId, 'combat:resolved', {
    playthroughId,
    combatId: encounter._id.toString(),
    result: encounter.status,
    combatEnded,
    stateChanges,
  });

  return {
    narrative: parsed.narrative || '',
    encounter,
    stateChanges,
  };
}
