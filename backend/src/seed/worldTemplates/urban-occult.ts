import type { WorldTemplateData } from './types';

/**
 * Urban Occult — the modern world with a hidden supernatural undercurrent: secret
 * orders, monster hunters, and ancient secrets buried beneath the city.
 */
const urbanOccult: WorldTemplateData = {
  id: 'urban-occult',
  name: 'Urban Occult',
  description:
    'A modern city hiding a supernatural underworld of secret orders, hunters, and buried eldritch secrets.',
  genre: 'modern',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'MP', type: 'pool', min: 0, max: 120, defaultValue: 60, displayFormat: '{v} MP' },
    { key: 'Sanity', type: 'progress', min: 0, max: 100, defaultValue: 80 },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Cash', type: 'number', min: 0, max: 999999, defaultValue: 200, displayFormat: '${v} cash' },
    { key: 'Occult', type: 'progress', min: 0, max: 100, defaultValue: 10 },
    { key: 'Exposure', type: 'progress', min: 0, max: 100, defaultValue: 5 },
    { key: 'Alignment', type: 'enum', options: ['Light', 'Grey', 'Dark'], defaultValue: 'Grey' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 4 },
    { key: 'population', type: 'number', min: 0, max: 10000000, defaultValue: 300000 },
    { key: 'veil', type: 'progress', min: 0, max: 100, defaultValue: 70 },
    { key: 'corruption', type: 'progress', min: 0, max: 100, defaultValue: 35 },
  ],
  specialItemTemplates: [
    {
      category: 'Ritual',
      description: 'A working of hidden power, costly to perform and never safe.',
      fields: [
        { name: 'School', type: 'enum', options: ['Warding', 'Banishing', 'Divination', 'Summoning'] },
        { name: 'ManaCost', type: 'number' },
        { name: 'Risk', type: 'text' },
      ],
    },
    {
      category: 'Artifact',
      description: 'A relic of forgotten origin that bends reality in small ways.',
      fields: [
        { name: 'Origin', type: 'text' },
        { name: 'Power', type: 'number' },
        { name: 'Price', type: 'text' },
      ],
    },
    {
      category: 'Sight',
      description: 'The awakened ability to perceive what hides behind the veil.',
      fields: [
        { name: 'Rank', type: 'enum', options: ['Latent', 'Awakened', 'Adept', 'Master'] },
        { name: 'Clarity', type: 'number' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'order',
      description: 'A secret order that guards forbidden knowledge and the veil.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 50 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 55 },
        { key: 'secrecy', type: 'number', min: 0, max: 100, defaultValue: 80 },
      ],
    },
    {
      type: 'hunters',
      description: 'A band of monster hunters who keep the city\'s nights survivable.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 35 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 30 },
        { key: 'secrecy', type: 'number', min: 0, max: 100, defaultValue: 45 },
      ],
    },
    {
      type: 'cult',
      description: 'A cult feeding the ancient thing that stirs beneath the streets.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 40 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 35 },
        { key: 'secrecy', type: 'number', min: 0, max: 100, defaultValue: 70 },
      ],
    },
  ],
};

export default urbanOccult;