import type { WorldTemplateData } from './types';

/**
 * Mystery Detective — a fog-veiled city of crimes, clues, and tense
 * interrogations. Composure and focus carry the investigator, while stress
 * mounts and reputation grows with every case cracked.
 */
const mysteryDetective: WorldTemplateData = {
  id: 'mystery-detective',
  name: 'Mystery Detective',
  description:
    'A fog-veiled city of crimes and clues, where sharp deduction and calm nerves crack cases under mounting pressure.',
  genre: 'custom',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'Composure', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} CMP' },
    { key: 'Focus', type: 'pool', min: 0, max: 80, defaultValue: 80, displayFormat: '{v} FOC' },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Fee', type: 'number', min: 0, max: 999999, defaultValue: 40, displayFormat: '{v} fee' },
    { key: 'Clues', type: 'number', min: 0, max: 1000, defaultValue: 0 },
    { key: 'Stress', type: 'progress', min: 0, max: 100, defaultValue: 0 },
    { key: 'Reputation', type: 'enum', options: ['Rookie', 'Detective', 'Inspector', 'Legend'], defaultValue: 'Rookie' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 2 },
    { key: 'population', type: 'number', min: 0, max: 100000, defaultValue: 5000 },
    { key: 'crime', type: 'progress', min: 0, max: 100, defaultValue: 40 },
    { key: 'cooperation', type: 'progress', min: 0, max: 100, defaultValue: 35 },
  ],
  specialItemTemplates: [
    {
      category: 'Skill',
      description: 'A honed investigative discipline brought to bear on a case.',
      fields: [
        { name: 'Field', type: 'enum', options: ['Deduction', 'Forensics', 'Interrogation', 'Surveillance'] },
        { name: 'Rank', type: 'enum', options: ['Novice', 'Adept', 'Expert', 'Master'] },
      ],
    },
    {
      category: 'Gadget',
      description: 'A field tool of the trade, reliable only as far as its charge holds.',
      fields: [
        { name: 'Kind', type: 'text' },
        { name: 'Charge', type: 'number' },
        { name: 'Reliability', type: 'number' },
      ],
    },
    {
      category: 'Lead',
      description: 'A thread of information that pulls the investigation in a new direction.',
      fields: [
        { name: 'Source', type: 'text' },
        { name: 'Weight', type: 'number' },
        { name: 'Risk', type: 'text' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'police',
      description: 'The city constabulary, bound by procedure and wary of outside help.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 70 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 50 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 60 },
      ],
    },
    {
      type: 'agency',
      description: 'A private detective office that takes the cases the police will not.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 45 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 40 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 20 },
      ],
    },
    {
      type: 'underworld',
      description: 'The shadow syndicate that trades in secrets, contraband, and favors.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 60 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 70 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 50 },
      ],
    },
  ],
};

export default mysteryDetective;