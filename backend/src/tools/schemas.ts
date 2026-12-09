import { z } from 'zod';

// ────────────────────────────────────────────────────────────
// Output validation schemas for tool return values.
// Non-blocking: logs errors but does not crash the agent flow.
// ────────────────────────────────────────────────────────────

export function validateToolOutput<T>(
  result: T,
  schema: z.ZodSchema<T>,
  toolName: string,
): T {
  const parsed = schema.safeParse(result);
  if (!parsed.success) {
    console.error(
      `[${toolName}] Output validation failed:`,
      JSON.stringify(parsed.error.issues),
    );
  }
  return result;
}

// ── Character ──

/** Partial movement capability patch (missing fields keep current/default values). */
export const movementPatchSchema = z.object({
  mode: z.enum(['foot', 'mount', 'flight', 'swim', 'teleport', 'portal', 'custom']).optional(),
  range: z.number().min(0).optional().describe('Max travel cost per move in `unit`; 0 = unlimited (teleport/godlike)'),
  unit: z.enum(['m', 'km', 'thiên lý', 'dặm', 'AU', 'năm ánh sáng', 'vũ trụ', 'custom']).optional(),
  costPerKm: z.number().positive().optional().describe('Distance cost multiplier (e.g. flight 0.5); defaults to 1'),
  conditions: z.string().optional().describe('Special condition required for portal/teleport travel (e.g. "portal is open")'),
});

export const createCharacterOutput = z.union([
  z.object({
    characterId: z.string(),
    name: z.string(),
    status: z.string().optional(),
    warnings: z.array(z.string()).optional(),
  }),
  z.object({ error: z.string() }),
]);

// ── Item ──

export const createItemOutput = z.union([
  z.object({
    itemId: z.string(),
    name: z.string(),
    status: z.string().optional(),
    warnings: z.array(z.string()).optional(),
  }),
  z.object({ error: z.string() }),
]);

// ── SpecialItem ──

export const createSpecialItemOutput = z.union([
  z.object({
    specialItemId: z.string(),
    name: z.string(),
    category: z.string(),
    templateMatched: z.boolean(),
    status: z.string().optional(),
    warnings: z.array(z.string()).optional(),
  }),
  z.object({ error: z.string() }),
]);

// ── Item (full update) ──

export const updateItemOutput = z.discriminatedUnion('updated', [
  z.object({
    updated: z.literal(true),
    itemName: z.string(),
    updatedFields: z.array(z.string()),
    imageRegenerating: z.boolean(),
  }),
  z.object({ updated: z.literal(false), error: z.string() }),
]);

// ── SpecialItem (full update) ──

export const updateSpecialItemOutput = z.discriminatedUnion('updated', [
  z.object({
    updated: z.literal(true),
    specialItemName: z.string(),
    updatedFields: z.array(z.string()),
    imageRegenerating: z.boolean(),
  }),
  z.object({ updated: z.literal(false), error: z.string() }),
]);

// ── Stats ──

export const updateStatsOutput = z.discriminatedUnion('updated', [
  z.object({ updated: z.literal(true), errors: z.array(z.string()).optional() }),
  z.object({ updated: z.literal(false), error: z.string() }),
]);

// ── Character (full profile update) ──

export const updateCharacterOutput = z.discriminatedUnion('updated', [
  z.object({
    updated: z.literal(true),
    characterName: z.string(),
    updatedFields: z.array(z.string()),
    imageRegenerating: z.boolean(),
  }),
  z.object({ updated: z.literal(false), error: z.string() }),
]);

// ── Echoes ──

export const resolveEchoOutput = z.discriminatedUnion('resolved', [
  z.object({ resolved: z.literal(true), echoId: z.string() }),
  z.object({ resolved: z.literal(false), error: z.string() }),
]);

// ── Combat ──

export const initiateCombatOutput = z.discriminatedUnion('initiated', [
  z.object({
    initiated: z.literal(true),
    combatId: z.string(),
    combatants: z.array(
      z.object({
        name: z.string(),
        side: z.enum(['player', 'enemy']),
        hp: z.number(),
      }),
    ),
    availableActions: z.array(z.string()),
    warnings: z.array(z.string()).optional(),
  }),
  z.object({ initiated: z.literal(false), error: z.string() }),
]);

// ── Choices ──

export const generateChoicesOutput = z.object({
  choices: z.array(
    z.object({
      text: z.string(),
      type: z.enum(['continue', 'new_arc', 'custom']),
      travelTo: z.string().optional(),
      travelMode: z
        .enum(['foot', 'mount', 'flight', 'swim', 'teleport', 'portal', 'custom'])
        .optional(),
    }),
  ),
  warnings: z.array(z.string()).optional(),
});

// ── Consequence ──

export const plantConsequenceOutput = z.discriminatedUnion('planted', [
  z.object({
    planted: z.literal(true),
    description: z.string(),
    minChapterDelay: z.number(),
    impact: z.enum(['minor', 'major', 'critical']),
  }),
  z.object({ planted: z.literal(false), error: z.string() }),
]);

export const activateConsequenceOutput = z.discriminatedUnion('activated', [
  z.object({
    activated: z.literal(true),
    description: z.string(),
    impact: z.enum(['minor', 'major', 'critical']),
  }),
  z.object({ activated: z.literal(false), error: z.string() }),
]);

// ── Arc ──

export const summarizeArcOutput = z.discriminatedUnion('summarized', [
  z.object({ summarized: z.literal(true), arcId: z.string(), newArcId: z.string().optional() }),
  z.object({ summarized: z.literal(false), error: z.string() }),
]);

// ── Entity Status ──

export const updateEntityStatusOutput = z.discriminatedUnion('updated', [
  z.object({
    updated: z.literal(true),
    entityType: z.enum(['character', 'item', 'special-item']),
    entityName: z.string(),
    newStatus: z.string(),
    reason: z.string().optional(),
  }),
  z.object({ updated: z.literal(false), error: z.string() }),
]);

// ── Relationship ──

export const updateRelationshipOutput = z.discriminatedUnion('updated', [
  z.object({
    updated: z.literal(true),
    characterA: z.string(),
    characterB: z.string(),
    type: z.enum([
      'ally',
      'enemy',
      'romantic',
      'mentor',
      'rival',
      'neutral',
      'family',
    ]),
    intensity: z.number(),
  }),
  z.object({ updated: z.literal(false), error: z.string() }),
]);

// ── Archive ──

export const archiveEntityOutput = z.discriminatedUnion('archived', [
  z.object({
    archived: z.literal(true),
    entityType: z.string(),
    entityName: z.string(),
    reason: z.string().optional(),
  }),
  z.object({ archived: z.literal(false), error: z.string() }),
]);

// ── Organization ──

export const createOrganizationOutput = z.union([
  z.object({
    organizationId: z.string(),
    name: z.string(),
    status: z.string().optional(),
    warnings: z.array(z.string()).optional(),
  }),
  z.object({ error: z.string() }),
]);

export const updateOrganizationOutput = z.discriminatedUnion('updated', [
  z.object({ updated: z.literal(true), organizationName: z.string(), errors: z.array(z.string()).optional() }),
  z.object({ updated: z.literal(false), error: z.string() }),
]);
