import type { WorldTemplateData } from './types';

/**
 * Modern City — everyday urban life: work, relationships, opportunity, and the
 * pressures of keeping it all together. Grounded, relatable, quietly hopeful.
 */
const modernCity: WorldTemplateData = {
  id: 'modern-city',
  name: 'Modern City',
  description:
    'An everyday urban drama of careers, relationships, and chasing opportunity under modern pressure.',
  genre: 'modern',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'Energy', type: 'pool', min: 0, max: 100, defaultValue: 80, displayFormat: '{v} Energy' },
    { key: 'Stress', type: 'progress', min: 0, max: 100, defaultValue: 10 },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Money', type: 'number', min: 0, max: 999999, defaultValue: 500, displayFormat: '${v}' },
    { key: 'Career', type: 'number', min: 0, max: 100, defaultValue: 20 },
    { key: 'Happiness', type: 'progress', min: 0, max: 100, defaultValue: 60 },
    { key: 'Social', type: 'enum', options: ['Loner', 'Connected', 'Popular'], defaultValue: 'Connected' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 2 },
    { key: 'population', type: 'number', min: 0, max: 10000000, defaultValue: 250000 },
    { key: 'cost_of_living', type: 'number', min: 0, max: 100, defaultValue: 50 },
    { key: 'opportunity', type: 'progress', min: 0, max: 100, defaultValue: 55 },
  ],
  specialItemTemplates: [
    {
      category: 'Skill',
      description: 'A practical talent honed through study and repetition.',
      fields: [
        { name: 'Field', type: 'enum', options: ['Tech', 'Art', 'Business', 'Craft'] },
        { name: 'Rank', type: 'enum', options: ['Beginner', 'Pro', 'Expert', 'Master'] },
      ],
    },
    {
      category: 'Certification',
      description: 'A credential that opens doors and proves competence.',
      fields: [
        { name: 'Field', type: 'text' },
        { name: 'Tier', type: 'number' },
        { name: 'Validity', type: 'text' },
      ],
    },
    {
      category: 'SideHustle',
      description: 'Extra income squeezed in around the day job.',
      fields: [
        { name: 'Kind', type: 'text' },
        { name: 'Income', type: 'number' },
        { name: 'Hours', type: 'number' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'company',
      description: 'A corporation or firm that pays the bills and demands loyalty.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 60 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 70 },
        { key: 'reach', type: 'number', min: 0, max: 100, defaultValue: 50 },
      ],
    },
    {
      type: 'community',
      description: 'A neighborhood or local community that offers belonging and support.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 30 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 25 },
        { key: 'reach', type: 'number', min: 0, max: 100, defaultValue: 40 },
      ],
    },
    {
      type: 'network',
      description: 'A web of personal contacts traded for favors and opportunity.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 45 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 35 },
        { key: 'reach', type: 'number', min: 0, max: 100, defaultValue: 65 },
      ],
    },
  ],
};

export default modernCity;