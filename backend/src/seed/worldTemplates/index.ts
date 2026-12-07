import type { WorldTemplateData } from './types';

export type { WorldTemplateData, WorldTemplateSummary } from './types';

/**
 * Ordered gallery of every quick-start world template.
 *
 * The built-in template catalogue is temporarily empty — new templates will
 * be added here as one file per template under this folder (each conforming
 * to `WorldTemplateData`, including a required `mapScale`), then imported
 * and registered in `WORLD_TEMPLATE_LIST` below.
 */
export const WORLD_TEMPLATE_LIST: WorldTemplateData[] = [];

/** Lookup by id for `POST /worlds/from-template/:templateId`. */
export const WORLD_TEMPLATES: Record<string, WorldTemplateData> = Object.fromEntries(
  WORLD_TEMPLATE_LIST.map((tpl) => [tpl.id, tpl]),
);
