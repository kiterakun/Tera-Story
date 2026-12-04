import type { WorldTemplateData } from './types';

/**
 * Solargen — a hopeful green future of renewable energy, living architecture,
 * and self-sustaining communities where technology and nature grow in harmony.
 */
const solarpunk: WorldTemplateData = {
  id: 'solarpunk',
  name: 'Solarpunk',
  description:
    'A hopeful green future of renewable energy, living architecture, and communities where technology and nature thrive together.',
  genre: 'custom',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'Vitality', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} VIT' },
    { key: 'Solar', type: 'pool', min: 0, max: 120, defaultValue: 60, displayFormat: '{v} SOL' },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Credits', type: 'number', min: 0, max: 999999, defaultValue: 30, displayFormat: '{v} cr' },
    { key: 'Harmony', type: 'progress', min: 0, max: 100, defaultValue: 50 },
    { key: 'Innovation', type: 'number', min: 0, max: 1000, defaultValue: 10 },
    { key: 'Standing', type: 'enum', options: ['Newcomer', 'Contributor', 'Steward'], defaultValue: 'Newcomer' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 1 },
    { key: 'population', type: 'number', min: 0, max: 100000, defaultValue: 1200 },
    { key: 'greenery', type: 'progress', min: 0, max: 100, defaultValue: 70 },
    { key: 'sustainability', type: 'progress', min: 0, max: 100, defaultValue: 75 },
  ],
  specialItemTemplates: [
    {
      category: 'Tech',
      description: 'A clean-energy device that channels sun, wind, or data to useful ends.',
      fields: [
        { name: 'Field', type: 'enum', options: ['Energy', 'Bio', 'Transport', 'Network'] },
        { name: 'Tier', type: 'number' },
        { name: 'Cost', type: 'number' },
      ],
    },
    {
      category: 'Grow',
      description: 'A cultivated organism bred to feed, shelter, or heal a community.',
      fields: [
        { name: 'Species', type: 'text' },
        { name: 'Yield', type: 'number' },
        { name: 'Care', type: 'text' },
      ],
    },
    {
      category: 'Practice',
      description: 'A shared discipline that deepens balance between people and place.',
      fields: [
        { name: 'Kind', type: 'enum', options: ['Meditation', 'Craft', 'Community'] },
        { name: 'Rank', type: 'enum', options: ['Novice', 'Adept', 'Master', 'Elder'] },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'collective',
      description: 'A self-governing commune that pools labor, harvests, and decisions.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 45 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 40 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 15 },
      ],
    },
    {
      type: 'guild',
      description: 'A fellowship of green artisans who share techniques and seeds freely.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 50 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 45 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 20 },
      ],
    },
    {
      type: 'council',
      description: 'A deliberative body that guides the settlement\'s long-term stewardship.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 70 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 60 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 25 },
      ],
    },
  ],
};

export default solarpunk;