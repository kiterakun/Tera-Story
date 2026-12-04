import type { WorldTemplateData } from './types';

/**
 * Fairytale — a whimsical storybook world that is gentle on the surface but has
 * teeth. Wishes carry wonder, curses wait off the path, and the fae always collect
 * their due. Kindness and courage are their own kind of magic.
 */
const fairytale: WorldTemplateData = {
  id: 'fairytale',
  name: 'Fairytale',
  description:
    'A whimsical storybook world, gentle on the surface but with teeth, where curses, fae, and moral lessons await.',
  genre: 'fantasy',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'MP', type: 'pool', min: 0, max: 100, defaultValue: 50, displayFormat: '{v} MP' },
    { key: 'Wonder', type: 'progress', min: 0, max: 100, defaultValue: 10 },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Gold', type: 'number', min: 0, max: 999999, defaultValue: 20, displayFormat: '{v} gold' },
    { key: 'Courage', type: 'number', min: 0, max: 100, defaultValue: 50 },
    { key: 'Heart', type: 'progress', min: 0, max: 100, defaultValue: 60 },
    { key: 'Alignment', type: 'enum', options: ['Good', 'Neutral', 'Trickster'], defaultValue: 'Good' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 1 },
    { key: 'population', type: 'number', min: 0, max: 100000, defaultValue: 400 },
    { key: 'enchantment', type: 'progress', min: 0, max: 100, defaultValue: 50 },
    { key: 'wonder', type: 'progress', min: 0, max: 100, defaultValue: 40 },
  ],
  specialItemTemplates: [
    {
      category: 'Enchantment',
      description: 'A spell spun like a story, shaping the world with storybook magic.',
      fields: [
        { name: 'Element', type: 'enum', options: ['Bloom', 'Frost', 'Starlight', 'Gale', 'Dream', 'Glimmer'] },
        { name: 'ManaCost', type: 'number', required: true },
        { name: 'Manner', type: 'text' },
      ],
    },
    {
      category: 'Skill',
      description: 'A humble gift honed by practice, song, or kinship with beasts.',
      fields: [
        { name: 'Kind', type: 'enum', options: ['Craft', 'Song', 'Beast'], required: true },
        { name: 'Rank', type: 'enum', options: ['Apprentice', 'Journeyman', 'Master', 'Fabled'] },
      ],
    },
    {
      category: 'Charm',
      description: 'A small token of luck or affection that carries a quiet magic.',
      fields: [
        { name: 'Source', type: 'text' },
        { name: 'Duration', type: 'text' },
        { name: 'Price', type: 'text' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'court',
      description: 'The capricious fae court that rules the hidden realm by ancient etiquette.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 65 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 55 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 40 },
      ],
    },
    {
      type: 'guild',
      description: 'A merry fellowship of craftspeople whose wares carry a touch of wonder.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 35 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 50 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 20 },
      ],
    },
    {
      type: 'wild',
      description: 'A mischievous band of goblins and sprites that delights in tricks and trouble.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 25 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 30 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 35 },
      ],
    },
  ],
};

export default fairytale;