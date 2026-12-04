import type { WorldTemplateData } from './types';

/**
 * Space Frontier — hard science fiction on a colony outpost: mining, alien
 * survival, and field science at the edge of charted space. Grounded, tense,
 * resourceful.
 */
const spaceFrontier: WorldTemplateData = {
  id: 'space-frontier',
  name: 'Space Frontier',
  description:
    'A hard sci-fi colony outpost of mining, alien survival, and field science at the edge of charted space.',
  genre: 'sci-fi',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'O2', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} O2' },
    { key: 'Energy', type: 'pool', min: 0, max: 100, defaultValue: 60, displayFormat: '{v} kW' },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Credits', type: 'number', min: 0, max: 999999, defaultValue: 200, displayFormat: '{v} cr' },
    { key: 'Morale', type: 'progress', min: 0, max: 100, defaultValue: 60 },
    { key: 'Research', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Suit', type: 'enum', options: ['Sealed', 'Damaged', 'Breached'], defaultValue: 'Sealed' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 3 },
    { key: 'population', type: 'number', min: 0, max: 100000, defaultValue: 200 },
    { key: 'habitability', type: 'progress', min: 0, max: 100, defaultValue: 25 },
    { key: 'resources', type: 'number', min: 0, max: 100, defaultValue: 40 },
  ],
  specialItemTemplates: [
    {
      category: 'Suit Upgrade',
      description: 'A modular enhancement fitted to an environment suit for alien worlds.',
      fields: [
        { name: 'System', type: 'enum', options: ['LifeSupport', 'Propulsion', 'Sensors', 'Armor'] },
        { name: 'Tier', type: 'number' },
        { name: 'PowerDraw', type: 'number' },
      ],
    },
    {
      category: 'Protocol',
      description: 'A scientific field procedure refined for survey and survival work.',
      fields: [
        { name: 'Field', type: 'enum', options: ['Botany', 'Geology', 'Medicine', 'Engineering'] },
        { name: 'Rank', type: 'enum', options: ['Novice', 'Adept', 'Expert', 'Master'] },
      ],
    },
    {
      category: 'Xeno Sample',
      description: 'A specimen of alien life or matter recovered from the frontier.',
      fields: [
        { name: 'Origin', type: 'text' },
        { name: 'Hazard', type: 'enum', options: ['Inert', 'Toxic', 'Biohazard', 'Unstable'] },
        { name: 'Value', type: 'number' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'colony',
      description: 'A civilian settlement struggling to terraform and hold the frontier.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 40 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 30 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 25 },
      ],
    },
    {
      type: 'company',
      description: 'An extraction conglomerate strip-mining the outpost for profit.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 60 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 75 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 45 },
      ],
    },
    {
      type: 'science',
      description: 'A research division cataloguing xenology and pushing the frontier\'s limits.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 45 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 50 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 20 },
      ],
    },
  ],
};

export default spaceFrontier;