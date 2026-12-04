import type { WorldTemplateData } from './types';

/**
 * Dark Fantasy — a grim, unforgiving world of grey morality where power always
 * exacts a price. Monsters, despair, and corruption gnaw at the edges of a
 * dying age; every blessing hides a curse.
 */
const darkFantasy: WorldTemplateData = {
  id: 'dark-fantasy',
  name: 'Dark Fantasy',
  description:
    'A grim world of grey morality where power exacts a price and monsters and despair press in from every shadow.',
  genre: 'fantasy',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'MP', type: 'pool', min: 0, max: 120, defaultValue: 60, displayFormat: '{v} MP' },
    { key: 'Stamina', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} STA' },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Gold', type: 'number', min: 0, max: 999999, defaultValue: 10, displayFormat: '{v} gold' },
    { key: 'Corruption', type: 'progress', min: 0, max: 100, defaultValue: 0 },
    { key: 'Sanity', type: 'progress', min: 0, max: 100, defaultValue: 100 },
    { key: 'Alignment', type: 'enum', options: ['Good', 'Neutral', 'Evil'], defaultValue: 'Neutral' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 3 },
    { key: 'population', type: 'number', min: 0, max: 100000, defaultValue: 300 },
    { key: 'corruption', type: 'progress', min: 0, max: 100, defaultValue: 10 },
    { key: 'despair', type: 'progress', min: 0, max: 100, defaultValue: 20 },
  ],
  specialItemTemplates: [
    {
      category: 'Forbidden Spell',
      description: 'Banned magic that grants terrible power at a mounting cost.',
      fields: [
        { name: 'Element', type: 'enum', options: ['Fire', 'Frost', 'Lightning', 'Earth', 'Shadow', 'Blood', 'Void'] },
        { name: 'ManaCost', type: 'number', required: true },
        { name: 'Price', type: 'text' },
      ],
    },
    {
      category: 'Cursed Arm',
      description: 'A weapon bound to a hungry spirit that exacts its own toll.',
      fields: [
        { name: 'Weapon', type: 'enum', options: ['Longsword', 'Axe', 'Spear', 'Dagger', 'Warhammer', 'Scythe'] },
        { name: 'Rank', type: 'enum', options: ['Humble', 'Grim', 'Dread', 'Abyssal'] },
        { name: 'StaminaCost', type: 'number' },
      ],
    },
    {
      category: 'Pact',
      description: 'A bargain struck with a dark patron, rich in boon and heavier in cost.',
      fields: [
        { name: 'Patron', type: 'text' },
        { name: 'Boon', type: 'text' },
        { name: 'Cost', type: 'text', required: true },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'order',
      description: 'An ascetic monastic order that scourges corruption through harsh discipline.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 45 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 25 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 50 },
      ],
    },
    {
      type: 'warlord',
      description: 'A brutal strongman whose warbands rule the wastes through fear and iron.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 40 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 35 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 80 },
      ],
    },
    {
      type: 'cult',
      description: 'A shadowy cult feeding the darkness with whispered rites and sacrifice.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 30 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 20 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 25 },
      ],
    },
  ],
};

export default darkFantasy;