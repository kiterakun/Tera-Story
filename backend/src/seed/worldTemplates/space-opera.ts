import type { WorldTemplateData } from './types';

/**
 * Space Opera — a sweeping galactic epic: star empires, mighty fleets, and
 * heroic astronauts carving their names across the void. Grand, romantic,
 * larger-than-life.
 */
const spaceOpera: WorldTemplateData = {
  id: 'space-opera',
  name: 'Space Opera',
  description:
    'A sweeping galactic epic of star empires, grand fleets, and heroic astronauts.',
  genre: 'sci-fi',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'Shield', type: 'pool', min: 0, max: 150, defaultValue: 150, displayFormat: '{v} SHD' },
    { key: 'Energy', type: 'pool', min: 0, max: 100, defaultValue: 50, displayFormat: '{v} EN' },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Credits', type: 'number', min: 0, max: 999999, defaultValue: 250, displayFormat: '{v} cr' },
    { key: 'Reputation', type: 'number', min: -100, max: 100, defaultValue: 0 },
    { key: 'Rank', type: 'enum', options: ['Crew', 'Captain', 'Admiral', 'Legend'], defaultValue: 'Crew' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 2 },
    { key: 'population', type: 'number', min: 0, max: 1000000000, defaultValue: 250000 },
    { key: 'tech_level', type: 'number', min: 1, max: 10, defaultValue: 7 },
    { key: 'control', type: 'progress', min: 0, max: 100, defaultValue: 50 },
  ],
  specialItemTemplates: [
    {
      category: 'Starship Skill',
      description: 'A command discipline mastered aboard a starship, from engines to gunnery.',
      fields: [
        { name: 'System', type: 'enum', options: ['Engine', 'Weapons', 'Shield', 'Navigation'] },
        { name: 'Rank', type: 'enum', options: ['Rookie', 'Officer', 'Ace', 'Legend'] },
        { name: 'EnergyCost', type: 'number' },
      ],
    },
    {
      category: 'Augment',
      description: 'A cybernetic enhancement grafted onto the body to surpass human limits.',
      fields: [
        { name: 'BodyPart', type: 'enum', options: ['Neural', 'Ocular', 'Skeletal', 'Dermal'] },
        { name: 'Tier', type: 'number' },
      ],
    },
    {
      category: 'Alien Tech',
      description: 'Recovered technology of a vanished starfaring species, powerful and strange.',
      fields: [
        { name: 'Origin', type: 'text' },
        { name: 'Charge', type: 'number' },
        { name: 'Quirk', type: 'text' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'federation',
      description: 'A coalition of free worlds bound by charter, fleet, and common defense.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 75 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 70 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 80 },
      ],
    },
    {
      type: 'empire',
      description: 'An authoritarian star dominion ruled by an iron throne and vast armadas.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 85 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 75 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 90 },
      ],
    },
    {
      type: 'guild',
      description: 'A starfarers\' consortium of traders, salvagers, and smugglers.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 40 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 65 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 35 },
      ],
    },
  ],
};

export default spaceOpera;