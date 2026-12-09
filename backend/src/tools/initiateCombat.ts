import { tool } from 'ai';
import { z } from 'zod';
import { CombatEncounter } from '../models/CombatEncounter';
import { Character } from '../models/Character';
import { World } from '../models/World';
import { initiateCombatOutput, validateToolOutput } from './schemas';
import { resolveHealthStat } from '../utils/entityStats';

/**
 * HP resolution at combat creation.
 *
 * The AI (Writer Pass 2) declares current/max HP for the protagonist and every
 * enemy from the character sheets it was given. The backend then reconciles
 * each declaration with the persisted sheet:
 * - character created BEFORE this chapter with a health stat on sheet: the
 *   sheet wins (current + cap as persisted); a differing declaration is
 *   corrected and reported in `warnings`.
 * - character created IN this chapter: the AI's declaration is trusted
 *   (rounding + floor at 1), but clamped to the template hard ceiling when the
 *   sheet carries a health stat — combat-end sync writes the cap through
 *   `updateStat`, which rejects `maxV` above the ceiling, so an over-ceiling
 *   declaration would lose the entire HP sync.
 * - character with NO health stat on sheet: the AI's declaration is used for
 *   the encounter only. No new sheet statistic is ever invented here; at
 *   combat end the sheet simply receives no HP write.
 * Stats may be `pool` (cap = maxV) or `number`/`progress` (cap = template max).
 */
function sanityHp(
  declared: { currentHp: number; maxHp: number },
  ceiling?: number
): { currentHp: number; maxHp: number } {
  let maxHp = Math.max(1, Math.round(Number(declared.maxHp) || 1));
  if (ceiling !== undefined && Number.isFinite(ceiling) && ceiling >= 1 && maxHp > ceiling) {
    maxHp = Math.max(1, Math.round(ceiling));
  }
  const currentHp = Math.min(maxHp, Math.max(0, Math.round(Number(declared.currentHp) || 0)));
  return { currentHp, maxHp };
}

export function makeInitiateCombatTool(playthroughId: string, chapterId: string) {
  return tool({
    description:
      'Initiate an interactive combat when the story reaches a fight scene. Only call when NO combat is already active (a continuing fight keeps its encounter). You MUST declare currentHp/maxHp for the protagonist and every enemy: copy the values from their character sheets in the EXISTING CHARACTERS block (pool stats read "key=current/cap"; for number-type health stats the cap is the template max). If a combatant has NO health-like stat (Sinh lực/Máu/HP/…), estimate currentHp/maxHp from their role, strength and story circumstances. Enemies must be existing, living characters.',
    inputSchema: z.object({
      context: z.string().describe('Description of the combat scene and circumstances'),
      protagonistHp: z
        .object({
          currentHp: z.number().describe('Protagonist CURRENT HP entering this fight (from their sheet, or estimated if they have no health stat)'),
          maxHp: z.number().positive().max(100000).describe('Protagonist MAXIMUM HP (sheet cap, or estimated)'),
        })
        .describe('Protagonist health entering combat'),
      enemies: z
        .array(
          z.object({
            characterName: z.string().describe('Name of the enemy character (must exist in the story)'),
            currentHp: z.number().describe('This enemy CURRENT HP entering the fight (from their sheet, or estimated from role/strength if they have none)'),
            maxHp: z.number().positive().max(100000).describe('This enemy MAXIMUM HP (sheet cap, or estimated from their strength)'),
          })
        )
        .min(1)
        .describe('List of enemy combatants with their entering HP'),
      availableActions: z
        .array(z.string())
        .min(3)
        .max(6)
        .describe('Available combat actions for the player, e.g. ["Attack", "Defend", "Use special ability", "Flee"]'),
    }),
    execute: async ({ context, protagonistHp, enemies, availableActions }) => {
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

      const warnings: string[] = [];
      const world = await World.findById(protagonist.worldId).select('resourceTemplates').lean();
      const templates = (world?.resourceTemplates ?? []) as Array<{ key: string; type: string; max?: number }>;

      const createdThisChapter = (char: { createdInChapterId?: unknown }): boolean =>
        !!chapterId && !!char.createdInChapterId && char.createdInChapterId.toString() === chapterId;

      const resolveCombatantHp = (
        char: { name: string; dynamicStats?: unknown; createdInChapterId?: unknown },
        declared: { currentHp: number; maxHp: number },
      ): { currentHp: number; maxHp: number } => {
        const sheet = resolveHealthStat(
          (char.dynamicStats ?? []) as Array<{ k: string; v: string | number | boolean; t: string; maxV?: number }>,
          templates,
        );
        // Ceiling for trusted declarations: the health template's hard max.
        const ceiling = sheet
          ? templates.find((t) => t.key === sheet.k)?.max
          : undefined;
        const declaredSan = sanityHp(declared, ceiling);
        if (!sheet) {
          // No health stat on sheet: AI-declared HP drives the encounter only.
          return declaredSan;
        }
        if (createdThisChapter(char)) {
          // Created moments ago in this same chapter by this very agent:
          // trust its declaration (sanity- and ceiling-clamped).
          if (declaredSan.currentHp !== sheet.current || declaredSan.maxHp !== sheet.cap) {
            warnings.push(
              `"${char.name}" was created this chapter: using declared HP ${declaredSan.currentHp}/${declaredSan.maxHp} (sheet currently ${sheet.current}/${sheet.cap}).`,
            );
          }
          return declaredSan;
        }
        // Pre-existing character: the persisted sheet is authoritative.
        if (declaredSan.currentHp !== sheet.current || declaredSan.maxHp !== sheet.cap) {
          warnings.push(
            `"${char.name}" declared HP ${declaredSan.currentHp}/${declaredSan.maxHp} differs from the sheet (${sheet.current}/${sheet.cap}) — using the sheet values.`,
          );
        }
        return { currentHp: Math.max(0, Math.round(sheet.current)), maxHp: Math.max(1, Math.round(sheet.cap)) };
      };

      const resolvedProtagonist = resolveCombatantHp(protagonist, protagonistHp);
      if (resolvedProtagonist.currentHp <= 0) {
        return validateToolOutput({ initiated: false, error: `Protagonist "${protagonist.name}" is down (HP ${resolvedProtagonist.currentHp}) — they cannot start a combat.` }, initiateCombatOutput, 'initiateCombat');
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
          currentHp: resolvedProtagonist.currentHp,
          maxHp: resolvedProtagonist.maxHp,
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
        const resolved = resolveCombatantHp(char, { currentHp: enemy.currentHp, maxHp: enemy.maxHp });
        if (resolved.currentHp <= 0) {
          problems.push(`enemy "${enemy.characterName}" is already down (HP ${resolved.currentHp}) and cannot fight`);
          continue;
        }
        combatants.push({
          characterId: char._id,
          name: char.name,
          side: 'enemy',
          currentHp: resolved.currentHp,
          maxHp: resolved.maxHp,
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
        ...(warnings.length > 0 ? { warnings } : {}),
      }, initiateCombatOutput, 'initiateCombat');
    },
  });
}
