import type { WorldTemplateData } from './types';

/**
 * Urban Cultivation — modern-day cultivation: spiritual energy reawakens in the
 * city, hidden masters keep a low profile, and science collides with immortal
 * arts behind a veil of secrecy.
 */
const urbanCultivation: WorldTemplateData = {
  id: 'urban-cultivation',
  name: 'Urban Cultivation',
  description:
    'Modern cultivation where spiritual energy reawakens in the city, hidden masters lie low, and science meets immortal arts in secret.',
  genre: 'wuxia',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'MP', type: 'pool', min: 0, max: 120, defaultValue: 60, displayFormat: '{v} MP' },
    { key: 'Qi', type: 'pool', min: 0, max: 200, defaultValue: 100, displayFormat: '{v} Qi' },
    { key: 'Cultivation', type: 'text', defaultValue: 'Mortal' },
    { key: 'Level', type: 'number', min: 1, max: 99, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 99999, defaultValue: 0 },
    { key: 'Money', type: 'number', min: 0, max: 99999999, defaultValue: 1000, displayFormat: '{v} money' },
    { key: 'Spirit', type: 'progress', min: 0, max: 100, defaultValue: 10 },
    { key: 'Secrecy', type: 'progress', min: 0, max: 100, defaultValue: 80 },
    { key: 'Alignment', type: 'enum', options: ['Righteous', 'Demonic', 'Neutral'], defaultValue: 'Neutral' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 1 },
    { key: 'population', type: 'number', min: 0, max: 50000000, defaultValue: 500000 },
    { key: 'spiritual_density', type: 'number', min: 0, max: 100, defaultValue: 20 },
    { key: 'exposure', type: 'progress', min: 0, max: 100, defaultValue: 5 },
  ],
  specialItemTemplates: [
    {
      category: 'Technique',
      description: 'A cultivation art adapted to modern life, from sword forms to alchemy.',
      fields: [
        { name: 'Style', type: 'enum', options: ['Sword', 'Fist', 'Palm', 'Formations', 'Alchemy'] },
        { name: 'QiCost', type: 'number' },
        { name: 'Rank', type: 'enum', options: ['Mortal', 'Earth', 'Heaven', 'Saint', 'Divine'] },
      ],
    },
    {
      category: 'Talisman',
      description: 'An inscribed paper charm that stores a single potent effect.',
      fields: [
        { name: 'Element', type: 'enum', options: ['Metal', 'Wood', 'Water', 'Fire', 'Earth'] },
        { name: 'Charge', type: 'number' },
        { name: 'Effect', type: 'text' },
      ],
    },
    {
      category: 'Pill',
      description: 'An alchemical pill refined to grant power, healing, or breakthrough.',
      fields: [
        { name: 'Grade', type: 'enum', options: ['Low', 'Mid', 'High', 'Heaven'] },
        { name: 'Effect', type: 'text' },
        { name: 'Toxicity', type: 'number' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'sect',
      description: 'A hidden sect that preserves old cultivation arts away from the world.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 40 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 45 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 55 },
      ],
    },
    {
      type: 'company',
      description: 'A cultivation corporation that blends corporate power with spirit arts.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 60 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 85 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 30 },
      ],
    },
    {
      type: 'bureau',
      description: 'A government bureau that registers and polices espers and cultivators.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 70 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 50 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 60 },
      ],
    },
  ],
};

export default urbanCultivation;