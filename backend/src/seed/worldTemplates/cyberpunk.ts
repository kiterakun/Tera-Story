import type { WorldTemplateData } from './types';

/**
 * Cyberpunk — a neon-soaked corporate nightmare: hackers, implants, and street
 * gangs in a rain-slicked megacity. Tense, stylish, body-versus-soul.
 */
const cyberpunk: WorldTemplateData = {
  id: 'cyberpunk',
  name: 'Cyberpunk',
  description:
    'A neon-soaked corporate nightmare of hackers, implants, and rain-slicked streets.',
  genre: 'sci-fi',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'CyberHP', type: 'pool', min: 0, max: 100, defaultValue: 50, displayFormat: '{v} C-HP' },
    { key: 'Energy', type: 'pool', min: 0, max: 100, defaultValue: 50, displayFormat: '{v} EN' },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Credits', type: 'number', min: 0, max: 999999, defaultValue: 100, displayFormat: '{v} cr' },
    { key: 'Heat', type: 'number', min: 0, max: 100, defaultValue: 0 },
    { key: 'Humanity', type: 'progress', min: 0, max: 100, defaultValue: 100 },
    { key: 'Reputation', type: 'enum', options: ['Unknown', 'Street', 'Legend'], defaultValue: 'Unknown' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 3 },
    { key: 'population', type: 'number', min: 0, max: 50000000, defaultValue: 2000000 },
    { key: 'surveillance', type: 'progress', min: 0, max: 100, defaultValue: 60 },
    { key: 'decay', type: 'progress', min: 0, max: 100, defaultValue: 40 },
  ],
  specialItemTemplates: [
    {
      category: 'Implant',
      description: 'Surgically installed chrome that rewires flesh into something more.',
      fields: [
        { name: 'BodyPart', type: 'enum', options: ['Neural', 'Ocular', 'Skeletal', 'Dermal', 'Cardiovascular'] },
        { name: 'Tier', type: 'number' },
        { name: 'EnergyCost', type: 'number' },
      ],
    },
    {
      category: 'Program',
      description: 'A combat or utility daemon jacked straight into the nervous system.',
      fields: [
        { name: 'ProgramType', type: 'enum', options: ['Offensive', 'Defensive', 'Utility', 'Stealth'] },
        { name: 'MemoryUsage', type: 'number' },
      ],
    },
    {
      category: 'Drug',
      description: 'Street chemistry that bends perception, then takes its terrible price.',
      fields: [
        { name: 'Effect', type: 'text' },
        { name: 'Duration', type: 'text' },
        { name: 'Crash', type: 'text' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'corp',
      description: 'A megacorporation whose arcologies and private armies own the city.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 90 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 95 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 80 },
      ],
    },
    {
      type: 'gang',
      description: 'A territorial street crew ruling the blocks the corps forgot.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 35 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 25 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 45 },
      ],
    },
    {
      type: 'netrunner',
      description: 'A shadow collective of hackers haunting the deep net and its backdoors.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 50 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 40 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 30 },
      ],
    },
  ],
};

export default cyberpunk;