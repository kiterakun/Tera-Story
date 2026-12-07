import type { IResourceTemplate, ISpecialItemTemplate, IOrganizationTemplate } from '../../types/world.types';
import type { IWorld } from '../../types/world.types';
import type { WorldMapScale } from '../../models/World';

/**
 * A single quick-start world template.
 *
 * One template = one file under `seed/worldTemplates/`. `index.ts` aggregates
 * them into `WORLD_TEMPLATE_LIST` (for the gallery) and `WORLD_TEMPLATES`
 * (keyed by id, for `POST /worlds/from-template/:templateId`).
 *
 * A "complete" template must provide:
 *   - `resourceTemplates`: non-empty (the world-creation flow requires ≥1).
 *   - `locationResourceTemplates`: region/location stats (e.g. danger_level).
 *   - `specialItemTemplates`: 2-3 categories with field definitions.
 *   - `organizationTemplates`: 2-3 factions with default stats.
 * This guarantees a world created from the template is never "missing
 * resources or content".
 */
export interface WorldTemplateData {
  /** Stable kebab-case id used in the URL / API (e.g. "high-fantasy"). */
  id: string;
  /** Display name (English, neutral — the UI localizes the card chrome). */
  name: string;
  /** Short one-sentence summary shown on the template card. */
  description: string;
  genre: IWorld['genre'];
  /** Required world scale — fixes the top tier of the multi-tier map. */
  mapScale: WorldMapScale;
  resourceTemplates: IResourceTemplate[];
  locationResourceTemplates?: IResourceTemplate[];
  specialItemTemplates?: ISpecialItemTemplate[];
  organizationTemplates?: IOrganizationTemplate[];
}

/** Card metadata returned by `GET /worlds/templates` (no full payloads). */
export interface WorldTemplateSummary {
  id: string;
  name: string;
  description: string;
  genre: IWorld['genre'];
  mapScale: WorldMapScale;
  resourceCount: number;
  locationResourceCount: number;
  specialItemCount: number;
  organizationCount: number;
}