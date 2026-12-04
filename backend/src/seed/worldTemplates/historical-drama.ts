import type { WorldTemplateData } from './types';

/**
 * Historical Drama — court intrigue, class, and the tides of an age: dynasties,
 * honor, and ambition against a backdrop of upheaval.
 */
const historicalDrama: WorldTemplateData = {
  id: 'historical-drama',
  name: 'Historical Drama',
  description:
    'A drama of dynasties, class, and honor as the tides of an age shift beneath one\'s feet.',
  genre: 'modern',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'Composure', type: 'pool', min: 0, max: 100, defaultValue: 70, displayFormat: '{v} Composure' },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Coin', type: 'number', min: 0, max: 999999, defaultValue: 30, displayFormat: '{v} coin' },
    { key: 'Standing', type: 'number', min: -100, max: 100, defaultValue: 0 },
    { key: 'Health', type: 'progress', min: 0, max: 100, defaultValue: 75 },
    { key: 'Reputation', type: 'enum', options: ['Obscure', 'Respected', 'Renowned'], defaultValue: 'Obscure' },
    { key: 'Faction', type: 'enum', options: ['Crown', 'Clergy', 'Merchant', 'Commoner', 'Military'], defaultValue: 'Commoner' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 3 },
    { key: 'population', type: 'number', min: 0, max: 1000000, defaultValue: 20000 },
    { key: 'prosperity', type: 'progress', min: 0, max: 100, defaultValue: 50 },
    { key: 'unrest', type: 'progress', min: 0, max: 100, defaultValue: 25 },
  ],
  specialItemTemplates: [
    {
      category: 'Art',
      description: 'A cultivated pursuit that earns esteem and opens doors.',
      fields: [
        { name: 'Field', type: 'enum', options: ['Letters', 'Music', 'Painting', 'Strategy'] },
        { name: 'Rank', type: 'enum', options: ['Novice', 'Adept', 'Master', 'Renowned'] },
      ],
    },
    {
      category: 'Title',
      description: 'A rank or honor that carries both privilege and obligation.',
      fields: [
        { name: 'Rank', type: 'text' },
        { name: 'Privilege', type: 'text' },
        { name: 'Duty', type: 'text' },
      ],
    },
    {
      category: 'Connection',
      description: 'A bond to a powerful person, measured in influence and loyalty.',
      fields: [
        { name: 'Person', type: 'text' },
        { name: 'Influence', type: 'number' },
        { name: 'Loyalty', type: 'number' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'court',
      description: 'The royal court, where favor is won and lost by whispers.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 75 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 65 },
        { key: 'reach', type: 'number', min: 0, max: 100, defaultValue: 60 },
      ],
    },
    {
      type: 'house',
      description: 'A noble house bound by lineage, duty, and ancestral honor.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 60 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 55 },
        { key: 'reach', type: 'number', min: 0, max: 100, defaultValue: 45 },
      ],
    },
    {
      type: 'guild',
      description: 'A trade or craft guild that controls its corner of commerce.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 45 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 70 },
        { key: 'reach', type: 'number', min: 0, max: 100, defaultValue: 50 },
      ],
    },
  ],
};

export default historicalDrama;