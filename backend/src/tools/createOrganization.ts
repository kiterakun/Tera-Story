import { tool } from 'ai';
import { z } from 'zod';
import { Organization } from '../models/Organization';
import { World } from '../models/World';
import { initializeOrganizationDynamicStats } from '../services/organizationService';
import { queueImageGeneration } from '../services/imageService';
import { createOrganizationOutput, validateToolOutput } from './schemas';
import { mergeAiStatsWithTemplates } from '../utils/statMerge';
import { DEFAULT_ORGANIZATION_STATS, validateEntityStats } from '../utils/entityStats';
import { findNormalizedDuplicate, hasMarkupEvidence } from './markupEvidence';

/** Hard per-chapter ceiling (not a quota — most chapters found 0–1 factions). */
export const MAX_NEW_ORGANIZATIONS_PER_CHAPTER = 2;

export function makeCreateOrganizationTool(
  playthroughId: string,
  worldId: string,
  userId: string,
  chapterId?: string,
  chapterText?: string
) {
  return tool({
    description: 'Create a new organization (faction, guild, kingdom, cult, etc.) in the story world. Organizations can have members (characters) and dynamic stats. GATES: the prose MUST contain an [[org:Name]] markup token, you MUST justify whyItMatters, and at most 2 new organizations per chapter. Use only when the story introduces a new faction or group that will matter beyond this scene.',
    inputSchema: z.object({
      name: z.string().describe('The organization name'),
      description: z.string().describe('A brief description of the organization'),
      type: z.string().describe('Type of organization (e.g., guild, kingdom, cult, faction, corporation, order)'),
      goals: z.string().optional().describe('The organization\'s goals and motivations'),
      structure: z.string().optional().describe('Organizational structure (hierarchy, leadership, ranks)'),
      dynamicStats: z.record(z.string(), z.union([z.string(), z.number()])).optional().describe(
        'An object mapping stat keys to values. For object type stats, use dot notation for nested children. For pool stats, the value is the CURRENT value; its current maximum starts at the template defaultValue (the template max is a hard ceiling, not the starting cap).'
      ),
      whyItMatters: z.string().min(12).describe('Short justification: how will this organization shape upcoming plot beyond this scene?'),
    }),
    execute: async ({ name, description, type, goals, structure, dynamicStats: aiStats }) => {
      // Gate 1 — markup evidence.
      if (chapterText !== undefined && !hasMarkupEvidence(chapterText, 'org', name)) {
        return validateToolOutput(
          { error: `Rejected: no [[org:${name}]] markup token in the chapter prose. Only marked organizations are registered.` },
          createOrganizationOutput,
          'createOrganization',
        );
      }

      // Gate 2 — normalized duplicate returns the existing organization.
      const candidates = await Organization.find({ playthroughId, archivedAt: null }).select('name status').lean();
      const duplicate = findNormalizedDuplicate(candidates, name);
      if (duplicate) {
        return validateToolOutput(
          {
            organizationId: duplicate._id.toString(),
            name: duplicate.name,
            status: duplicate.status,
          },
          createOrganizationOutput,
          'createOrganization',
        );
      }

      // Gate 3 — per-chapter budget.
      if (chapterId) {
        const createdThisChapter = await Organization.countDocuments({ playthroughId, createdInChapterId: chapterId });
        if (createdThisChapter >= MAX_NEW_ORGANIZATIONS_PER_CHAPTER) {
          return validateToolOutput(
            { error: `Rejected: already created ${createdThisChapter} new organizations this chapter (max ${MAX_NEW_ORGANIZATIONS_PER_CHAPTER}).` },
            createOrganizationOutput,
            'createOrganization',
          );
        }
      }

      // Get default stats from world organization templates
      const defaultStats = await initializeOrganizationDynamicStats(worldId, type);

      // Merge AI-provided values with defaults (dot-notation + template clamps).
      let warnings: string[] = [];
      if (aiStats && Object.keys(aiStats).length > 0) {
        const world = await World.findById(worldId).select('organizationTemplates').lean();
        const orgTemplates = world?.organizationTemplates ?? [];
        const matched = orgTemplates.find((t) => t.type === type) ?? orgTemplates[0];
        warnings = mergeAiStatsWithTemplates(
          defaultStats,
          (matched?.defaultStats ?? DEFAULT_ORGANIZATION_STATS) as Array<{ key: string; type: string }>,
          aiStats,
        ).warnings;
      }
      validateEntityStats(defaultStats, 'organization', name);

      const organization = await Organization.create({
        name,
        description,
        type,
        playthroughId,
        worldId,
        userId,
        goals: goals || '',
        structure: structure || '',
        dynamicStats: defaultStats,
        ...(chapterId ? { createdInChapterId: chapterId } : {}),
      });

      // Fire-and-forget image generation. `category` carries the org type
      // (guild/kingdom/cult/...) so the crest prompt can name its subject.
      queueImageGeneration(
        { name, description, category: type },
        'organization',
        organization._id.toString(),
        worldId,
        userId
      );

      return validateToolOutput({
        organizationId: organization._id.toString(),
        name,
        ...(warnings.length > 0 ? { warnings } : {}),
      }, createOrganizationOutput, 'createOrganization');
    },
  });
}
