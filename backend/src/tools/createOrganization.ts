import { tool } from 'ai';
import { z } from 'zod';
import { Organization } from '../models/Organization';
import { World } from '../models/World';
import { buildSubsetStatsFromRecord } from '../services/characterService';
import { queueImageGeneration } from '../services/imageService';
import { createOrganizationOutput, validateToolOutput } from './schemas';
import { validateEntityStats } from '../utils/entityStats';
import { findNormalizedDuplicate, hasMarkupEvidence } from './markupEvidence';

/** Pool value shape: bare number = full strength (v = maxV), or {value,maxV}. */
const aiStatValueSchema = z.union([
  z.string(),
  z.number(),
  z.object({ value: z.union([z.string(), z.number()]), maxV: z.number().optional() }),
]);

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
      dynamicStats: z.record(z.string(), aiStatValueSchema).optional().describe(
        'OPTIONAL SUBSET of stat keys -> values from this organization TYPE template (see ORGANIZATION TEMPLATES). Only keys you send are stored; omit the rest. Dot notation for object children. For pools send a bare number (full strength) or { value, maxV }.'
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

      // Resolve the world templates for this organization TYPE. When the
      // world defines organization templates, the type MUST match one of
      // them — reject instead of silently borrowing another type's stats.
      const world = await World.findById(worldId).select('organizationTemplates').lean();
      const orgTemplates = (world?.organizationTemplates ?? []) as Array<{
        type: string;
        defaultStats?: Array<{ key: string; type: string }>;
      }>;

      let matched: { type: string; defaultStats?: Array<{ key: string; type: string }> } | undefined;
      if (orgTemplates.length > 0) {
        matched = orgTemplates.find((t) => t.type === type);
        if (!matched) {
          return validateToolOutput(
            { error: `Rejected: no organization template matches type "${type}". Copy the type EXACTLY from ORGANIZATION TEMPLATES. Available types: ${orgTemplates.map((t) => t.type).join(', ')}.` },
            createOrganizationOutput,
            'createOrganization',
          );
        }
      }

      // SUBSET build against the matched type template (or no template at
      // all): only keys the AI sent are stored, validated/clamped.
      const { stats: subsetStats, warnings } = buildSubsetStatsFromRecord(
        (matched?.defaultStats ?? []) as never,
        (aiStats ?? null) as Record<string, unknown> | null,
      );
      validateEntityStats(subsetStats, 'organization', name);

      const organization = await Organization.create({
        name,
        description,
        type,
        playthroughId,
        worldId,
        userId,
        goals: goals || '',
        structure: structure || '',
        dynamicStats: subsetStats,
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
