import { tool } from 'ai';
import { z } from 'zod';
import { CombatEncounter } from '../models/CombatEncounter';
import { Character } from '../models/Character';
import { initiateCombatOutput, validateToolOutput } from './schemas';
import { findHealthStat } from '../utils/entityStats';

export function makeInitiateCombatTool(playthroughId: string, chapterId: string) {
  return tool({
    description:
      'Initiate an interactive combat encounter when the story reaches a fight scene. Only call when NO combat is already active (a continuing fight keeps its encounter). Enemies must be existing, living characters; each needs a sane maxHp.',
    inputSchema: z.object({
      context: z.string().describe('Description of the combat scene and circumstances'),
      enemies: z
        .array(
          z.object({
            characterName: z.string().describe('Name of the enemy character (must exist in the story)'),
            maxHp: z.number().positive().max(100000).describe('Maximum HP for this enemy based on their strength'),
          })
        )
        .min(1)
        .describe('List of enemy combatants'),
      availableActions: z
        .array(z.string())
        .min(3)
        .max(6)
        .describe('Available combat actions for the player, e.g. ["Attack", "Defend", "Use special ability", "Flee"]'),
    }),
    execute: async ({ context, enemies, availableActions }) => {
      // One active encounter per playthrough, regardless of chapter: a fight
      // continuing into the next chapter must NOT be re-initiated at full HP
      // (scoping the dedupe to this chapter created a second live encounter).
      const existingCombat = await CombatEncounter.findOne({ playthroughId, status: 'active' })
        .sort({ createdAt: -1 })
        .lean();
      if (existingCombat) {
        return validateToolOutput({
          initiated: true,
          combatId: existingCombat._id.toString(),
          combatants: existingCombat.combatants.map((c) => ({ name: c.name, side: c.side, hp: c.currentHp })),
          availableActions: existingCombat.availableActions,
        }, initiateCombatOutput, 'initiateCombat');
      }

      // Resolve protagonist
      const protagonist = await Character.findOne({ playthroughId, role: 'protagonist' }).lean();
      if (!protagonist) return validateToolOutput({ initiated: false, error: 'No protagonist found' }, initiateCombatOutput, 'initiateCombat');

      // Get protagonist HP from dynamic stats (health-key match, else first pool)
      const hpStat = findHealthStat(protagonist.dynamicStats);
      const protagonistHp = hpStat ? Number(hpStat.v) || 100 : 100;
      // The pool's real maximum (maxV) — an injured protagonist must not enter
      // combat with their current HP silently becoming the cap.
      const protagonistMaxHp = hpStat && typeof hpStat.maxV === 'number' && hpStat.maxV > 0
        ? hpStat.maxV
        : protagonistHp;

      if (protagonistHp <= 0) {
        return validateToolOutput({ initiated: false, error: `Protagonist "${protagonist.name}" is down (HP ${protagonistHp}) — they cannot start a combat.` }, initiateCombatOutput, 'initiateCombat');
      }

      // Build combatants
      const combatants: Array<{
        characterId: typeof protagonist._id;
        name: string;
        side: 'player' | 'enemy';
        currentHp: number;
        maxHp: number;
        defeated: boolean;
      }> = [
        {
          characterId: protagonist._id,
          name: protagonist.name,
          side: 'player',
          currentHp: protagonistHp,
          maxHp: protagonistMaxHp,
          defeated: false,
        },
      ];

      // Resolve + validate every enemy up-front: unresolved names, the
      // protagonist themself, duplicates, and dead/missing characters fail
      // the call instead of silently shrinking the encounter (a prose enemy
      // with no combatant row is unkillable).
      const seenEnemyIds = new Set<string>([protagonist._id.toString()]);
      const problems: string[] = [];
      for (const enemy of enemies) {
        const char = await Character.findOne({ playthroughId, name: enemy.characterName }).lean();
        if (!char) {
          problems.push(`enemy "${enemy.characterName}" not found in this story`);
          continue;
        }
        if (char._id.toString() === protagonist._id.toString()) {
          problems.push(`"${enemy.characterName}" is the protagonist — cannot be their own enemy`);
          continue;
        }
        if (seenEnemyIds.has(char._id.toString())) {
          problems.push(`enemy "${enemy.characterName}" listed twice`);
          continue;
        }
        seenEnemyIds.add(char._id.toString());
        if (char.status === 'dead' || char.status === 'missing') {
          problems.push(`enemy "${enemy.characterName}" is ${char.status} and cannot fight`);
          continue;
        }
        const maxHp = Math.max(1, Math.round(enemy.maxHp));
        combatants.push({
          characterId: char._id,
          name: char.name,
          side: 'enemy',
          currentHp: maxHp,
          maxHp,
          defeated: false,
        });
      }
      if (problems.length > 0) {
        return validateToolOutput(
          { initiated: false, error: `Cannot initiate combat: ${problems.join('; ')}` },
          initiateCombatOutput,
          'initiateCombat',
        );
      }

      const encounter = await CombatEncounter.create({
        playthroughId,
        chapterId,
        combatants,
        context,
        availableActions,
        status: 'active',
      });

      return validateToolOutput({
        initiated: true,
        combatId: encounter._id.toString(),
        combatants: combatants.map((c) => ({ name: c.name, side: c.side, hp: c.currentHp })),
        availableActions,
      }, initiateCombatOutput, 'initiateCombat');
    },
  });
}
