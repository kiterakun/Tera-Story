import type { WorldTemplateData } from './types';

/**
 * High Fantasy — a classic secondary-world epic: kingdoms, magic, monsters,
 * and a slowly awakening ancient evil. Balanced, approachable, swashbuckling.
 */
const highFantasy: WorldTemplateData = {
  id: 'high-fantasy',
  name: 'High Fantasy',
  description:
    'A classic secondary-world epic of kingdoms, wizards, and a slowly awakening ancient evil.',
  genre: 'fantasy',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'MP', type: 'pool', min: 0, max: 120, defaultValue: 60, displayFormat: '{v} MP' },
    { key: 'Stamina', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} STA' },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Gold', type: 'number', min: 0, max: 999999, defaultValue: 25, displayFormat: '{v} gold' },
    { key: 'Renown', type: 'number', min: -100, max: 100, defaultValue: 0 },
    { key: 'Alignment', type: 'enum', options: ['Good', 'Neutral', 'Evil'], defaultValue: 'Good' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 1 },
    { key: 'population', type: 'number', min: 0, max: 100000, defaultValue: 500 },
    { key: 'prosperity', type: 'progress', min: 0, max: 100, defaultValue: 50 },
    { key: 'corruption', type: 'progress', min: 0, max: 100, defaultValue: 0 },
  ],
  specialItemTemplates: [
    {
      category: 'Spell',
      description: 'Hedge wizardry and battle magic that spellcasters learn and cast.',
      fields: [
        { name: 'Element', type: 'enum', options: ['Fire', 'Frost', 'Lightning', 'Earth', 'Gale', 'Light', 'Shadow'] },
        { name: 'ManaCost', type: 'number' },
        { name: 'School', type: 'enum', options: ['Evocation', 'Abjuration', 'Divination', 'Enchantment'], required: true },
        { name: 'Incantation', type: 'text' },
      ],
    },
    {
      category: 'Martial Art',
      description: 'Weapon forms and battle techniques honed through training.',
      fields: [
        { name: 'Weapon', type: 'enum', options: ['Longsword', 'Bow', 'Spear', 'Axe', 'Dagger', 'Warhammer'] },
        { name: 'Rank', type: 'enum', options: ['Novice', 'Adept', 'Master', 'Grandmaster'] },
        { name: 'StaminaCost', type: 'number' },
      ],
    },
    {
      category: 'Blessing',
      description: 'A boon granted by a god, dragon, or ancient pact.',
      fields: [
        { name: 'Source', type: 'text' },
        { name: 'Duration', type: 'text' },
        { name: 'Price', type: 'text' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'guild',
      description: 'A chartered adventurers\' guild that brokers quests and bounties.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 40 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 50 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 30 },
      ],
    },
    {
      type: 'kingdom',
      description: 'A feudal crown realm with knights, levies, and court intrigue.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 70 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 60 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 75 },
      ],
    },
    {
      type: 'cult',
      description: 'A shadowy order worshipping the stirring ancient evil.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 25 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 30 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 20 },
      ],
    },
  ],
};

export default highFantasy;