import type { WorldTemplateData } from './types';

/**
 * Steampunk — an industrial-empire age of brass gears, hissing boilers, mad
 * inventions, and airships drifting over smog-choked cities. Ingenuity and
 * pressure drive every contraption, and standing with the great powers opens doors.
 */
const steampunk: WorldTemplateData = {
  id: 'steampunk',
  name: 'Steampunk',
  description:
    'An industrial empire of brass gears, hissing boilers, mad inventions, and airships above smog-choked streets.',
  genre: 'custom',
  resourceTemplates: [
    { key: 'HP', type: 'pool', min: 0, max: 100, defaultValue: 100, displayFormat: '{v} HP' },
    { key: 'Guard', type: 'pool', min: 0, max: 60, defaultValue: 60, displayFormat: '{v} GRD' },
    { key: 'Steam', type: 'pool', min: 0, max: 120, defaultValue: 60, displayFormat: '{v} STM' },
    { key: 'Level', type: 'number', min: 1, max: 50, defaultValue: 1 },
    { key: 'Experience', type: 'number', min: 0, max: 9999, defaultValue: 0 },
    { key: 'Crowns', type: 'number', min: 0, max: 999999, defaultValue: 25, displayFormat: '{v} crowns' },
    { key: 'Ingenuity', type: 'number', min: 0, max: 1000, defaultValue: 10 },
    { key: 'Pressure', type: 'progress', min: 0, max: 100, defaultValue: 0 },
    { key: 'Standing', type: 'enum', options: ['Unknown', 'Noted', 'Renowned'], defaultValue: 'Unknown' },
  ],
  locationResourceTemplates: [
    { key: 'danger_level', type: 'number', min: 0, max: 10, defaultValue: 1 },
    { key: 'population', type: 'number', min: 0, max: 100000, defaultValue: 800 },
    { key: 'industry', type: 'number', min: 0, max: 100, defaultValue: 50 },
    { key: 'smog', type: 'progress', min: 0, max: 100, defaultValue: 40 },
  ],
  specialItemTemplates: [
    {
      category: 'Gadget',
      description: 'A clockwork contraption built from gears, valves, and pressure gauges.',
      fields: [
        { name: 'System', type: 'enum', options: ['Boiler', 'Armor', 'Optics', 'Propulsion'] },
        { name: 'Tier', type: 'number' },
        { name: 'SteamCost', type: 'number' },
      ],
    },
    {
      category: 'Blueprint',
      description: 'An engineer\'s schematic that unlocks a new invention when followed.',
      fields: [
        { name: 'Field', type: 'enum', options: ['Engineering', 'Chemistry', 'Aeronautics'] },
        { name: 'Complexity', type: 'number' },
      ],
    },
    {
      category: 'Elixir',
      description: 'A bottled draught of dubious chemistry with volatile side effects.',
      fields: [
        { name: 'Effect', type: 'text' },
        { name: 'Duration', type: 'text' },
        { name: 'SideEffect', type: 'text' },
      ],
    },
  ],
  organizationTemplates: [
    {
      type: 'guild',
      description: 'A chartered society of engineers who license inventions and settle disputes.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 40 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 50 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 30 },
      ],
    },
    {
      type: 'company',
      description: 'A sprawling industrial firm whose factories and airships dominate trade.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 70 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 80 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 55 },
      ],
    },
    {
      type: 'society',
      description: 'A salon of aristocrats who fund bold ventures and pull strings from the shadows.',
      defaultStats: [
        { key: 'influence', type: 'number', min: 0, max: 100, defaultValue: 65 },
        { key: 'wealth', type: 'number', min: 0, max: 100, defaultValue: 70 },
        { key: 'military', type: 'number', min: 0, max: 100, defaultValue: 20 },
      ],
    },
  ],
};

export default steampunk;