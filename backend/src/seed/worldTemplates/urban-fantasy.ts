import type { WorldTemplateData } from './types';

/**
 * Urban Fantasy — magic hidden inside a modern city. Secret societies, supernatural
 * creatures passing as ordinary people, and a Masquerade that is always one slip
 * away from breaking. Keep your cover, manage your heat, know your bloodline.
 */
const urbanFantasy: WorldTemplateData = {
  id: 'urban-fantasy',
  name: 'Urban Fantasy',
  description:
    'Magic hidden in a modern city of secret societies and supernatural beings, where keeping your cover is everything.',
  genre: 'fantasy',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'MP', type: 'pool', min: 0, max: 100, defaultValue: 50, displayFormat: '{v} MP' },
    { key: 'Mana', type: 'number', min: 0, max: 999, defaultValue: 30 },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Cash', type: 'number', min: 0, max: 999999, defaultValue: 200, displayFormat: '${v}' },
    { key: 'Heat', type: 'progress', min: 0, max: 100, defaultValue: 0 },
    { key: 'Cover', type: 'progress', min: 0, max: 100, defaultValue: 100 },
    { key: 'Alignment', type: 'enum', options: ['Good', 'Neutral', 'Evil'], defaultValue: 'Neutral' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 2 },
    { key: 'population', type: 'number', min: 0, max: 1000000, defaultValue: 50000 },
    { key: 'exposure', type: 'progress', min: 0, max: 100, defaultValue: 5 },
    { key: 'prosperity', type: 'progress', min: 0, max: 100, defaultValue: 60 },
  ],
  specialItemTemplates: [
    {
      category: 'Hex',
      description: 'A quick street-level spell that bends a moment in the caster\'s favor.',
      fields: [
        { name: 'Element', type: 'enum', options: ['Fire', 'Frost', 'Lightning', 'Shadow', 'Mind', 'Chance'] },
        { name: 'ManaCost', type: 'number', required: true },
        { name: 'Range', type: 'text' },
      ],
    },
    {
      category: 'Glamour',
      description: 'A woven disguise that reshapes how the mundane world perceives you.',
      fields: [
        { name: 'Mask', type: 'enum', options: ['Social', 'Combat', 'Utility'], required: true },
        { name: 'Duration', type: 'text' },
      ],
    },
    {
      category: 'Bloodline',
      description: 'An inherited supernatural lineage that grants power and draws attention.',
      fields: [
        { name: 'Lineage', type: 'text' },
        { name: 'Rank', type: 'enum', options: ['Distant', 'Latent', 'Awakened', 'Pureborn'] },
        { name: 'Purity', type: 'number' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'coven',
      description: 'A circle of witches who guard their craft and police the Masquerade.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 45 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 40 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 30 },
      ],
    },
    {
      type: 'syndicate',
      description: 'A supernatural crime ring trafficking in charms, blood, and secrets.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 50 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 70 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 45 },
      ],
    },
    {
      type: 'watch',
      description: 'A hunter order that tracks and eliminates threats to the city\'s secret.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 35 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 30 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 65 },
      ],
    },
  ],
};

export default urbanFantasy;