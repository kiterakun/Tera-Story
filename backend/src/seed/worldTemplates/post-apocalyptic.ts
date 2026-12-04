import type { WorldTemplateData } from './types';

/**
 * Post-Apocalyptic — a ravaged wasteland after the fall: scavengers, raiders,
 * and survivors scraping by over scarce resources. Bleak, gritty, hard-won.
 */
const postApocalyptic: WorldTemplateData = {
  id: 'post-apocalyptic',
  name: 'Post-Apocalyptic',
  description:
    'A ravaged wasteland of scavengers, raiders, and survivors clinging to scarce resources.',
  genre: 'sci-fi',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'Hunger', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} food' },
    { key: 'Thirst', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} water' },
    { key: 'Radiation', type: 'progress', min: 0, max: 100, defaultValue: 0 },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Scrap', type: 'number', min: 0, max: 99999, defaultValue: 10 },
    { key: 'Ammo', type: 'number', min: 0, max: 9999, defaultValue: 24 },
    { key: 'Condition', type: 'enum', options: ['Healthy', 'Wounded', 'Critical'], defaultValue: 'Healthy' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 4 },
    { key: 'population', type: 'number', min: 0, max: 1000000, defaultValue: 120 },
    { key: 'contamination', type: 'progress', min: 0, max: 100, defaultValue: 50 },
    { key: 'resources', type: 'number', min: 0, max: 100, defaultValue: 20 },
  ],
  specialItemTemplates: [
    {
      category: 'Perk',
      description: 'A hard-earned trait that sharpens a survivor\'s edge in the wastes.',
      fields: [
        { name: 'Category', type: 'enum', options: ['Combat', 'Survival', 'Tech'] },
        { name: 'Rank', type: 'enum', options: ['Novice', 'Adept', 'Master', 'Legend'] },
        { name: 'Cost', type: 'number' },
      ],
    },
    {
      category: 'Weapon Mod',
      description: 'A salvaged modification bolted onto a jury-rigged weapon.',
      fields: [
        { name: 'Weapon', type: 'enum', options: ['Rifle', 'Pistol', 'Shotgun', 'Melee', 'Bow'] },
        { name: 'Effect', type: 'text' },
        { name: 'Durability', type: 'number' },
      ],
    },
    {
      category: 'Remnant Tech',
      description: 'Pre-fall technology dragged from the ruins, still humming with old power.',
      fields: [
        { name: 'Origin', type: 'text' },
        { name: 'Charge', type: 'number' },
        { name: 'Instability', type: 'text' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'settlement',
      description: 'A fortified survivor town bartering safety and supplies behind its walls.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 45 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 30 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 40 },
      ],
    },
    {
      type: 'raiders',
      description: 'A brutal warband that preys on caravans and weaker holds.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 30 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 20 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 60 },
      ],
    },
    {
      type: 'enclave',
      description: 'A reclusive holdout guarding pre-fall knowledge and advanced tech.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 40 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 55 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 35 },
      ],
    },
  ],
};

export default postApocalyptic;