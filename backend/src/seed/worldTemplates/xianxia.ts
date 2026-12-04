import type { WorldTemplateData } from './types';

/**
 * Xianxia — immortal cultivation: spiritual energy, ascending realms, and the
 * long road toward ascension and eternal life. Sects, spiritual roots, and
 * karmic balance shape every choice.
 */
const xianxia: WorldTemplateData = {
  id: 'xianxia',
  name: 'Xianxia',
  description:
    'An immortal-cultivation world of spiritual energy, ascending realms, and the endless pursuit of ascension and eternal life.',
  genre: 'wuxia',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'MP', type: 'pool', min: 0, max: 150, defaultValue: 75, displayFormat: '{v} MP' },
    { key: 'Qi', type: 'pool', min: 0, max: 200, defaultValue: 100, displayFormat: '{v} Qi' },
    { key: 'Cultivation', type: 'text', defaultValue: 'Qi Refining' },
    { key: 'SpiritPower', type: 'number', min: 0, max: 999999, defaultValue: 10 },
    { key: 'Level', type: 'number', min: 1, max: 99, defaultValue: 1 },
    { key: 'Insight', type: 'progress', min: 0, max: 100, defaultValue: 0 },
    { key: 'KarmicDebt', type: 'progress', min: 0, max: 100, defaultValue: 0 },
    { key: 'Alignment', type: 'enum', options: ['Righteous', 'Demonic', 'Neutral'], defaultValue: 'Neutral' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 2 },
    { key: 'population', type: 'number', min: 0, max: 1000000, defaultValue: 5000 },
    { key: 'spiritual_density', type: 'number', min: 0, max: 100, defaultValue: 40 },
    { key: 'turbulence', type: 'progress', min: 0, max: 100, defaultValue: 10 },
  ],
  specialItemTemplates: [
    {
      category: 'Technique',
      description: 'A martial or mystical art channeled through the cultivator\'s qi.',
      fields: [
        { name: 'Style', type: 'enum', options: ['Sword', 'Fist', 'Palm', 'Finger', 'Leg', 'Body'] },
        { name: 'QiCost', type: 'number' },
        { name: 'Rank', type: 'enum', options: ['Mortal', 'Earth', 'Heaven', 'Saint', 'Divine'] },
      ],
    },
    {
      category: 'Spiritual Root',
      description: 'The innate elemental affinity that determines a cultivator\'s talent.',
      fields: [
        { name: 'Element', type: 'enum', options: ['Metal', 'Wood', 'Water', 'Fire', 'Earth', 'Wind', 'Lightning'] },
        { name: 'Purity', type: 'enum', options: ['Impure', 'Normal', 'Pure', 'Heavenly'] },
      ],
    },
    {
      category: 'Cultivation Method',
      description: 'A structured path of breathing and refinement that guides realm advancement.',
      fields: [
        { name: 'Rank', type: 'enum', options: ['Mortal', 'Earth', 'Heaven', 'Saint', 'Divine'] },
        { name: 'Stages', type: 'number' },
        { name: 'Requirement', type: 'text' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'sect',
      description: 'An immortal sect that teaches cultivation arts and guards its mountain.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 60 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 45 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 70 },
      ],
    },
    {
      type: 'clan',
      description: 'A cultivation clan bound by bloodline and inherited techniques.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 50 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 65 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 40 },
      ],
    },
    {
      type: 'demon',
      description: 'A demonic-path faction that embraces ruthless power and forbidden arts.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 30 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 25 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 65 },
      ],
    },
  ],
};

export default xianxia;