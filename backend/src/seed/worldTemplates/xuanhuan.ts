import type { WorldTemplateData } from './types';

/**
 * Xuanhuan — a sweeping epic of diverse races, empires, gods, and bloodlines
 * where overwhelming power and hard rules shape the fate of the world.
 */
const xuanhuan: WorldTemplateData = {
  id: 'xuanhuan',
  name: 'Xuanhuan',
  description:
    'An epic of diverse races, empires, and gods where bloodline power and absolute rules decide the fate of all.',
  genre: 'wuxia',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'MP', type: 'pool', min: 0, max: 150, defaultValue: 75, displayFormat: '{v} MP' },
    { key: 'BattlePower', type: 'number', min: 0, max: 9999999, defaultValue: 100 },
    { key: 'Level', type: 'number', min: 1, max: 100, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 99999, defaultValue: 0 },
    { key: 'Gold', type: 'number', min: 0, max: 99999999, defaultValue: 50, displayFormat: '{v} gold' },
    { key: 'Bloodline', type: 'progress', min: 0, max: 100, defaultValue: 0 },
    { key: 'Fame', type: 'number', min: 0, max: 100, defaultValue: 0 },
    { key: 'Alignment', type: 'enum', options: ['Order', 'Chaos', 'Balance'], defaultValue: 'Balance' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 3 },
    { key: 'population', type: 'number', min: 0, max: 10000000, defaultValue: 20000 },
    { key: 'mana', type: 'progress', min: 0, max: 100, defaultValue: 50 },
    { key: 'war', type: 'progress', min: 0, max: 100, defaultValue: 15 },
  ],
  specialItemTemplates: [
    {
      category: 'Battle Art',
      description: 'A devastating combat discipline drawn from a particular school.',
      fields: [
        { name: 'School', type: 'enum', options: ['Blade', 'Flame', 'Storm', 'Earth', 'Void'] },
        { name: 'Rank', type: 'enum', options: ['Mortal', 'Earth', 'Heaven', 'Saint', 'Divine'] },
        { name: 'Cost', type: 'number' },
      ],
    },
    {
      category: 'Bloodline',
      description: 'An inherited ancestral power that awakens as the bearer grows.',
      fields: [
        { name: 'Lineage', type: 'text' },
        { name: 'Rank', type: 'enum', options: ['Mortal', 'Earth', 'Heaven', 'Saint', 'Divine'] },
        { name: 'Awakening', type: 'number' },
      ],
    },
    {
      category: 'Relic',
      description: 'An ancient artifact of immense power, often burdened by a curse.',
      fields: [
        { name: 'Origin', type: 'text' },
        { name: 'Power', type: 'number' },
        { name: 'Curse', type: 'text' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'empire',
      description: 'A vast imperial power that commands armies, law, and territory.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 80 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 70 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 85 },
      ],
    },
    {
      type: 'tribe',
      description: 'A clan-tribe of a distinct race, fierce and bound by ancestral custom.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 45 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 35 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 65 },
      ],
    },
    {
      type: 'church',
      description: 'A divine church that wields faith, miracles, and political weight.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 70 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 60 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 40 },
      ],
    },
  ],
};

export default xuanhuan;