/**
 * Shared step contract for the world creation wizard (W3-S04).
 *
 * Kept outside `WorldCreateWizard.tsx` so the component file only exports
 * components (react-refresh rule), while the step ids stay a single source
 * of truth for the wizard, its progress bar and tests.
 */

export type WorldCreateStepId = 'basic' | 'resources' | 'special-items' | 'organizations' | 'map';

export const WORLD_CREATE_STEPS: readonly { id: WorldCreateStepId; labelKey: string }[] = [
  { id: 'basic', labelKey: 'basicInfoStep' },
  { id: 'resources', labelKey: 'resourceTemplatesStep' },
  { id: 'special-items', labelKey: 'specialItemsStep' },
  { id: 'organizations', labelKey: 'organizationsStep' },
  { id: 'map', labelKey: 'mapStep' },
];

/** Anchor id for a step section. */
export function sectionId(step: WorldCreateStepId): string {
  return `section-${step}`;
}