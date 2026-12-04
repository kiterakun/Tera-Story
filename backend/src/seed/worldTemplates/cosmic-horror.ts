import type { WorldTemplateData } from './types';

/**
 * Cosmic Horror — a bleak tale of unknowable ancient entities, forbidden
 * knowledge, and eroding sanity. Every revelation is a burden, and the line
 * between the real and the unthinkable grows thin.
 */
const cosmicHorror: WorldTemplateData = {
  id: 'cosmic-horror',
  name: 'Cosmic Horror',
  description:
    'A bleak tale of unknowable ancient entities, forbidden knowledge, and a sanity worn thin by every revelation.',
  genre: 'custom',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'Sanity', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} SAN' },
    { key: 'Resolve', type: 'pool', min: 0, max: 80, defaultValue: 80, displayFormat: '{v} RES' },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Insight', type: 'progress', min: 0, max: 100, defaultValue: 10 },
    { key: 'Dread', type: 'progress', min: 0, max: 100, defaultValue: 0 },
    { key: 'Corruption', type: 'progress', min: 0, max: 100, defaultValue: 0 },
    { key: 'Condition', type: 'enum', options: ['Steady', 'Shaken', 'Breaking'], defaultValue: 'Steady' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 2 },
    { key: 'population', type: 'number', min: 0, max: 100000, defaultValue: 300 },
    { key: 'dread', type: 'progress', min: 0, max: 100, defaultValue: 20 },
    { key: 'reality', type: 'progress', min: 0, max: 100, defaultValue: 90 },
  ],
  specialItemTemplates: [
    {
      category: 'Ritual',
      description: 'A forbidden rite that bargains with forces no mind can hold.',
      fields: [
        { name: 'School', type: 'enum', options: ['Invocation', 'Binding', 'Warding', 'Scrying'] },
        { name: 'SanityCost', type: 'number' },
        { name: 'Risk', type: 'text' },
      ],
    },
    {
      category: 'Relic',
      description: 'An artifact predating humanity, humming with impossible power.',
      fields: [
        { name: 'Origin', type: 'text' },
        { name: 'Power', type: 'number' },
        { name: 'Price', type: 'text' },
      ],
    },
    {
      category: 'Affliction',
      description: 'A creeping taint of body and soul that worsens the longer it festers.',
      fields: [
        { name: 'Stage', type: 'enum', options: ['Latent', 'Manifest', 'Consuming'] },
        { name: 'Effect', type: 'text' },
        { name: 'Resistance', type: 'number' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'cult',
      description: 'A secretive congregation that welcomes the coming of the ancient ones.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 30 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 25 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 20 },
      ],
    },
    {
      type: 'order',
      description: 'A wary brotherhood that hunts horrors and seals forbidden knowledge away.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 45 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 35 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 50 },
      ],
    },
    {
      type: 'survivors',
      description: 'A ragged band of the sane, barricaded together against the encroaching dark.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 20 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 15 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 30 },
      ],
    },
  ],
};

export default cosmicHorror;