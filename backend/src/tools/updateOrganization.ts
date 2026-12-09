import { tool } from 'ai';
import { z } from 'zod';
import { Organization } from '../models/Organization';
import { Character } from '../models/Character';
import { World } from '../models/World';
import { updateOrganizationOutput, validateToolOutput } from './schemas';
import { mergeAiStatsWithTemplates } from '../utils/statMerge';
import { DEFAULT_ORGANIZATION_STATS } from '../utils/entityStats';
import type { IDynamicStat } from '../types/character.types';

function resolveStatByPath(stats: IDynamicStat[], keyPath: string): IDynamicStat | undefined {
  let current: IDynamicStat[] | undefined = stats;
  let found: IDynamicStat | undefined;
  for (const part of keyPath.split('.')) {
    found = current?.find((s) => s.k === part);
    if (!found) return undefined;
    current = found.children;
  }
  return found;
}

export function makeUpdateOrganizationTool(playthroughId: string) {
  return tool({
    description:
      'Update an organization: its narrative profile (description/goals/structure/type), template stats, status, or membership. Unknown stat keys are rejected (never invented); unresolved member names are reported as errors.',
    inputSchema: z.object({
      organizationName: z.string().describe('Name of the organization to update'),
      description: z.string().optional().describe('Updated short description'),
      goals: z.string().optional().describe('Updated goals/motivations'),
      structure: z.string().optional().describe('Updated structure (hierarchy, leadership, ranks)'),
      type: z.string().optional().describe('Updated organization type'),
      updates: z
        .array(
          z.object({
            key: z.string().describe('The stat key to update (dot notation for object children)'),
            value: z
              .union([z.string(), z.number()])
              .describe('The new value'),
            maxV: z
              .number()
              .optional()
              .describe('New current maximum/cap (only for pool type stats); value is clamped to it'),
          })
        )
        .optional()
        .describe('Array of stat updates to apply'),
      status: z.enum(['active', 'disbanded', 'hidden']).optional().describe('New status for the organization'),
      addMember: z.string().optional().describe('Name of character to add as member'),
      removeMember: z.string().optional().describe('Name of character to remove from members'),
    }),
    execute: async ({ organizationName, description, goals, structure, type, updates, status, addMember, removeMember }) => {
      const organization = await Organization.findOne({
        playthroughId,
        name: organizationName,
        archivedAt: null,
      });

      if (!organization) {
        return validateToolOutput(
          { updated: false, error: `Organization "${organizationName}" not found` },
          updateOrganizationOutput,
          'updateOrganization'
        );
      }

      const hasAnyChange =
        description !== undefined || goals !== undefined || structure !== undefined || type !== undefined ||
        (updates !== undefined && updates.length > 0) ||
        status !== undefined || addMember !== undefined || removeMember !== undefined;
      if (!hasAnyChange) {
        return validateToolOutput(
          { updated: false, error: 'No fields provided to update' },
          updateOrganizationOutput,
          'updateOrganization'
        );
      }

      const errors: string[] = [];
      let applied = false;

      // Type change is validated FIRST and atomically: an unknown type rejects
      // the whole call before any sibling field is touched (otherwise a
      // description/goals edit would silently save alongside the bad type).
      // When the world defines organization templates, the new type must match
      // one of them; the stat merge below uses the NEW type's template.
      const world = await World.findById(organization.worldId)
        .select('organizationTemplates')
        .lean();
      const orgTemplates = (world?.organizationTemplates ?? []) as Array<{
        type: string;
        defaultStats?: Array<{ key: string; type: string }>;
      }>;
      let effectiveType = organization.type;
      if (type !== undefined && type !== organization.type) {
        if (orgTemplates.length > 0 && !orgTemplates.some((t) => t.type === type)) {
          return validateToolOutput(
            { updated: false, error: `Cannot change type to "${type}": no organization template matches it. Available types: ${orgTemplates.map((t) => t.type).join(', ')}.` },
            updateOrganizationOutput,
            'updateOrganization'
          );
        }
        organization.type = type;
        effectiveType = type;
        applied = true;
      }

      if (description !== undefined) { organization.description = description; applied = true; }
      if (goals !== undefined) { organization.goals = goals; applied = true; }
      if (structure !== undefined) { organization.structure = structure; applied = true; }
      if (status !== undefined) { organization.status = status; applied = true; }

      // Stats: merge through the template-aware helper (dot paths, clamps,
      // enum checks). Unknown keys are ERRORS now — previously they invented
      // permanent junk stats (typos and dot-keys became top-level stats).
      // `appliedKeys` (actually-written keys) decides success — comparing
      // counts against warnings wrongly failed calls where one key was
      // unknown but another was merely clamped.
      if (updates && updates.length > 0) {
        const matched = orgTemplates.find((t) => t.type === effectiveType);
        const templates = (matched?.defaultStats ?? DEFAULT_ORGANIZATION_STATS) as Array<{ key: string; type: string }>;

        const flat: Record<string, string | number> = {};
        const maxVByKey = new Map<string, number>();
        for (const u of updates) {
          flat[u.key] = u.value;
          if (u.maxV !== undefined) maxVByKey.set(u.key, u.maxV);
        }
        const { warnings, appliedKeys } = mergeAiStatsWithTemplates(
          organization.dynamicStats as IDynamicStat[],
          templates,
          flat,
        );
        errors.push(...warnings);
        let appliedAnyMaxV = false;

        for (const [key, maxV] of maxVByKey) {
          const stat = resolveStatByPath(organization.dynamicStats as IDynamicStat[], key);
          if (!stat) continue; // already reported as unknown by the merge
          if (stat.t !== 'pool') {
            errors.push(`Stat "${key}" is not a pool — maxV ignored.`);
            continue;
          }
          if (!Number.isFinite(maxV) || maxV < 0) {
            errors.push(`maxV for "${key}" must be a finite number >= 0.`);
            continue;
          }
          stat.maxV = maxV;
          if (typeof stat.v === 'number' && stat.v > maxV) stat.v = maxV;
          appliedAnyMaxV = true;
        }
        if (appliedKeys.length > 0 || appliedAnyMaxV) applied = true;
      }

      // Membership: unresolved or dead/missing characters are errors, not
      // silent no-ops dressed as success.
      if (addMember) {
        const character = await Character.findOne({
          playthroughId,
          name: addMember,
          archivedAt: null,
        }).lean();
        if (!character) {
          errors.push(`Cannot add member "${addMember}": character not found.`);
        } else if (character.status === 'dead' || character.status === 'missing') {
          errors.push(`Cannot add "${addMember}" as a member: they are ${character.status}.`);
        } else {
          const charId = character._id.toString();
          const isAlreadyMember = organization.memberIds.some((id) => id.toString() === charId);
          if (!isAlreadyMember) {
            organization.memberIds.push(character._id);
            applied = true;
          } else {
            errors.push(`"${addMember}" is already a member.`);
          }
        }
      }

      if (removeMember) {
        const character = await Character.findOne({
          playthroughId,
          name: removeMember,
          archivedAt: null,
        }).lean();
        if (!character) {
          errors.push(`Cannot remove member "${removeMember}": character not found.`);
        } else if (!organization.memberIds.some((id) => id.toString() === character._id.toString())) {
          errors.push(`"${removeMember}" is not a member of "${organizationName}".`);
        } else {
          organization.memberIds = organization.memberIds.filter(
            (id) => id.toString() !== character._id.toString()
          );
          applied = true;
        }
      }

      if (!applied) {
        return validateToolOutput(
          { updated: false, error: errors.join('; ') || 'No changes could be applied' },
          updateOrganizationOutput,
          'updateOrganization'
        );
      }

      organization.markModified('dynamicStats');
      await organization.save();

      if (errors.length > 0) {
        return validateToolOutput(
          { updated: true, organizationName, errors },
          updateOrganizationOutput,
          'updateOrganization'
        );
      }
      return validateToolOutput(
        { updated: true, organizationName },
        updateOrganizationOutput,
        'updateOrganization'
      );
    },
  });
}
