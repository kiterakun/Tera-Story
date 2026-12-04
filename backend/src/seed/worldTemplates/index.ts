import type { WorldTemplateData, WorldTemplateSummary } from './types';

// Fantasy
import highFantasy from './high-fantasy';
import darkFantasy from './dark-fantasy';
import urbanFantasy from './urban-fantasy';
import fairytale from './fairytale';
// Sci-Fi
import spaceOpera from './space-opera';
import cyberpunk from './cyberpunk';
import postApocalyptic from './post-apocalyptic';
import spaceFrontier from './space-frontier';
// Wuxia
import xianxia from './xianxia';
import wuxiaJianghu from './wuxia-jianghu';
import xuanhuan from './xuanhuan';
import urbanCultivation from './urban-cultivation';
// Modern
import modernCity from './modern-city';
import crimeNoir from './crime-noir';
import urbanOccult from './urban-occult';
import historicalDrama from './historical-drama';
// Custom
import steampunk from './steampunk';
import solarpunk from './solarpunk';
import cosmicHorror from './cosmic-horror';
import mysteryDetective from './mystery-detective';

export type { WorldTemplateData, WorldTemplateSummary } from './types';

/**
 * Ordered gallery of every quick-start world template.
 * The order groups templates by genre (fantasy → sci-fi → wuxia → modern → custom).
 */
export const WORLD_TEMPLATE_LIST: WorldTemplateData[] = [
  highFantasy,
  darkFantasy,
  urbanFantasy,
  fairytale,
  spaceOpera,
  cyberpunk,
  postApocalyptic,
  spaceFrontier,
  xianxia,
  wuxiaJianghu,
  xuanhuan,
  urbanCultivation,
  modernCity,
  crimeNoir,
  urbanOccult,
  historicalDrama,
  steampunk,
  solarpunk,
  cosmicHorror,
  mysteryDetective,
];

/** Lookup by id for `POST /worlds/from-template/:templateId`. */
export const WORLD_TEMPLATES: Record<string, WorldTemplateData> = Object.fromEntries(
  WORLD_TEMPLATE_LIST.map((tpl) => [tpl.id, tpl]),
);