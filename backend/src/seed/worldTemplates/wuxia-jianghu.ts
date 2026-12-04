import type { WorldTemplateData } from './types';

/**
 * Wuxia Jianghu — the martial world of wandering swordsmen, honor, feuds, and
 * chivalry. Grounded human skill and reputation matter more than mysticism.
 */
const wuxiaJianghu: WorldTemplateData = {
  id: 'wuxia-jianghu',
  name: 'Wuxia Jianghu',
  description:
    'A martial world of wandering swordsmen, honor-bound feuds, and chivalry where skill and reputation rule the jianghu.',
  genre: 'wuxia',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'Stamina', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} STA' },
    { key: 'Qi', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Silver', type: 'number', min: 0, max: 999999, defaultValue: 10, displayFormat: '{v} silver' },
    { key: 'Reputation', type: 'number', min: -100, max: 100, defaultValue: 0 },
    { key: 'Renown', type: 'enum', options: ['Unknown', 'Known', 'Famed', 'Legend'], defaultValue: 'Unknown' },
    { key: 'Wound', type: 'progress', min: 0, max: 100, defaultValue: 0 },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 2 },
    { key: 'population', type: 'number', min: 0, max: 1000000, defaultValue: 2000 },
    { key: 'unrest', type: 'progress', min: 0, max: 100, defaultValue: 20 },
    { key: 'prosperity', type: 'progress', min: 0, max: 100, defaultValue: 50 },
  ],
  specialItemTemplates: [
    {
      category: 'Martial Art',
      description: 'A fighting style honed by discipline and drilled into muscle memory.',
      fields: [
        { name: 'Style', type: 'enum', options: ['Sword', 'Fist', 'Palm', 'Finger', 'Leg', 'Body'] },
        { name: 'Rank', type: 'enum', options: ['Mortal', 'Earth', 'Heaven', 'Saint', 'Divine'] },
        { name: 'StaminaCost', type: 'number' },
      ],
    },
    {
      category: 'Inner Skill',
      description: 'A breathing method that cultivates internal energy for power and healing.',
      fields: [
        { name: 'Element', type: 'enum', options: ['Metal', 'Wood', 'Water', 'Fire', 'Earth'] },
        { name: 'Rank', type: 'enum', options: ['Mortal', 'Earth', 'Heaven', 'Saint', 'Divine'] },
        { name: 'Stages', type: 'number' },
      ],
    },
    {
      category: 'Secret Manual',
      description: 'A coveted text preserving a lost or forbidden martial legacy.',
      fields: [
        { name: 'Origin', type: 'text' },
        { name: 'Rarity', type: 'enum', options: ['Common', 'Rare', 'Legendary'] },
        { name: 'Requirement', type: 'text' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'sect',
      description: 'A martial school or bang that passes down its fighting style.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 55 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 40 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 60 },
      ],
    },
    {
      type: 'guild',
      description: 'A trade guild or escort agency that moves goods and guards caravans.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 45 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 70 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 35 },
      ],
    },
    {
      type: 'alliance',
      description: 'A loose alliance of heroes united by a common cause or common foe.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 65 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 35 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 55 },
      ],
    },
  ],
};

export default wuxiaJianghu;