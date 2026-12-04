import type { WorldTemplateData } from './types';

/**
 * Crime Noir — urban underworld: detectives, underground factions, betrayal, and
 * rain-slick neon. Tense, cynical, morally grey.
 */
const crimeNoir: WorldTemplateData = {
  id: 'crime-noir',
  name: 'Crime Noir',
  description:
    'A rain-slick urban underworld of detectives, syndicates, and betrayal beneath neon lights.',
  genre: 'modern',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'Composure', type: 'pool', min: 0, max: 100, defaultValue: 70, displayFormat: '{v} Composure' },
    { key: 'Stress', type: 'progress', min: 0, max: 100, defaultValue: 20 },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Cash', type: 'number', min: 0, max: 999999, defaultValue: 120, displayFormat: '${v} cash' },
    { key: 'Heat', type: 'number', min: 0, max: 100, defaultValue: 10 },
    { key: 'Trust', type: 'progress', min: 0, max: 100, defaultValue: 40 },
    { key: 'Reputation', type: 'enum', options: ['Nobody', 'Known', 'Marked'], defaultValue: 'Nobody' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 5 },
    { key: 'population', type: 'number', min: 0, max: 10000000, defaultValue: 400000 },
    { key: 'corruption', type: 'progress', min: 0, max: 100, defaultValue: 65 },
    { key: 'police_presence', type: 'number', min: 0, max: 100, defaultValue: 40 },
  ],
  specialItemTemplates: [
    {
      category: 'Skill',
      description: 'A hard-earned talent for surviving the streets.',
      fields: [
        { name: 'Field', type: 'enum', options: ['Stealth', 'Deception', 'Combat', 'Investigation'] },
        { name: 'Rank', type: 'enum', options: ['Novice', 'Adept', 'Master', 'Legend'] },
      ],
    },
    {
      category: 'Gadget',
      description: 'A tool of the trade, useful but potentially incriminating.',
      fields: [
        { name: 'Kind', type: 'text' },
        { name: 'Charge', type: 'number' },
        { name: 'Traceability', type: 'text' },
      ],
    },
    {
      category: 'Leverage',
      description: 'Dirt or a secret held over someone that buys silence or favors.',
      fields: [
        { name: 'Target', type: 'text' },
        { name: 'Weight', type: 'number' },
        { name: 'Risk', type: 'text' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'syndicate',
      description: 'An organized crime ring that runs the city\'s darker trades.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 70 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 75 },
        { key: 'reach', type: 'number', min: 0, max: 100, defaultValue: 60 },
      ],
    },
    {
      type: 'police',
      description: 'A precinct or detective bureau caught between duty and corruption.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 65 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 40 },
        { key: 'reach', type: 'number', min: 0, max: 100, defaultValue: 55 },
      ],
    },
    {
      type: 'family',
      description: 'A crime family bound by blood, honor, and old debts.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 55 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 60 },
        { key: 'reach', type: 'number', min: 0, max: 100, defaultValue: 45 },
      ],
    },
  ],
};

export default crimeNoir;