import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { useTranslation } from '../../i18n';
import { BasicInfoStep } from './BasicInfoStep';
import { ResourceTemplatesStep } from './ResourceTemplatesStep';
import { SpecialItemTemplatesStep } from './SpecialItemTemplatesStep';
import { OrganizationTemplatesStep } from './OrganizationTemplatesStep';
import { WizardProgress } from './WizardProgress';
import { WizardNav } from './WizardNav';
import { WizardSummary } from './WizardSummary';
import { Card, CardBody } from '../../design-system';
import type { ResourceTemplate, World } from '../../services/worldApi';
import type { OrganizationTemplate, SpecialItemTemplate } from '../../types/entities';
import { sectionId, WORLD_CREATE_STEPS, type WorldCreateStepId } from './worldCreate.contract';

export const STEPS = WORLD_CREATE_STEPS;

export interface WizardFormState {
  name: string;
  description: string;
  genre: World['genre'];
  mapScale: World['mapScale'];
  totalArea?: number;
  areaUnit?: string;
  mapPrompt?: string;
  resources: ResourceTemplate[];
  specialItemTemplates: SpecialItemTemplate[];
  organizationTemplates: OrganizationTemplate[];
  aiPrompt: string;
}

interface WorldCreateWizardProps {
  state: WizardFormState;
  setState: Dispatch<SetStateAction<WizardFormState>>;
  aiGenerate: () => void;
  isGenerating: boolean;
  aiError?: string | null;
  onClearAiError?: () => void;
  isSubmitting: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  onSaveDraft: () => void;
}

/**
 * Why the "map" step is last and informational.
 *
 * `worldApi.createWorld` returns the generated `mapData` together with the
 * new world, so the map does not exist until submit. The old wizard listed
 * "map" as step 2 with an empty italic panel — a dead step the user had to
 * click through. It now sits last and explains what happens next, so the
 * flow is basic → resources → special items → organizations → map → submit,
 * and submitting is what actually produces the map.
 */
export function WorldCreateWizard({
  state,
  setState,
  aiGenerate,
  isGenerating,
  aiError,
  onClearAiError,
  isSubmitting,
  onSubmit,
  onCancel,
  onSaveDraft,
}: WorldCreateWizardProps) {
  const t = useTranslation();
  const [activeStep, setActiveStep] = useState<WorldCreateStepId>('basic');
  const [completed, setCompleted] = useState<Set<WorldCreateStepId>>(new Set());

  const stepLabels: Record<WorldCreateStepId, string> = {
    basic: t.worldCreate.basicInfoStep,
    map: t.worldCreate.mapStep,
    resources: t.worldCreate.resourceTemplatesStep,
    'special-items': t.worldCreate.specialItemsStep,
    organizations: t.worldCreate.organizationsStep,
  };

  const steps = STEPS.map((s) => ({ id: s.id, label: stepLabels[s.id] }));

  const currentIdx = STEPS.findIndex((s) => s.id === activeStep);
  const isFinalStep = currentIdx === STEPS.length - 1;
  const isFirstStep = currentIdx === 0;

  const goToStep = (step: WorldCreateStepId) => {
    if (step === activeStep) return;
    if (completed.has(step)) setActiveStep(step);
  };

  const handleNext = () => {
    if (isFinalStep) {
      onSubmit();
      return;
    }
    setCompleted((prev) => new Set(prev).add(activeStep));
    const nextStep = STEPS[currentIdx + 1];
    if (nextStep) setActiveStep(nextStep.id);
  };

  const handleBack = () => {
    if (isFirstStep) return;
    const prev = STEPS[currentIdx - 1];
    if (prev) setActiveStep(prev.id);
  };

  // Validation is per-step so the user learns *what* is missing on the step
  // they are on, instead of a silently disabled "Next". All three template
  // kinds are mandatory (≥1 each, mirroring the backend rule); organization
  // types additionally need ≥1 stat each. Counts ignore blank placeholder
  // rows (e.g. an untitled category row the editor keeps around).
  const basicValid = state.name.trim().length > 0;
  const resourcesValid = state.resources.some((r) => r.key.trim().length > 0);
  const specialItemsValid = state.specialItemTemplates.some((tpl) => tpl.category.trim().length > 0);
  const organizationsValid = state.organizationTemplates.some(
    (tpl) => tpl.type.trim().length > 0 && (tpl.defaultStats?.length ?? 0) > 0,
  );
  const stepError: Partial<Record<WorldCreateStepId, string>> = {
    basic: basicValid ? undefined : t.worldCreate.nameRequired,
    resources: resourcesValid ? undefined : t.worldCreate.noResources,
    'special-items': specialItemsValid ? undefined : t.worldCreate.noSpecialItemsDefined,
    organizations: organizationsValid ? undefined : t.worldCreate.noOrganizations,
  };
  const blockedStep =
    (activeStep === 'basic' && !basicValid) ||
    (activeStep === 'resources' && !resourcesValid) ||
    (activeStep === 'special-items' && !specialItemsValid) ||
    (activeStep === 'organizations' && !organizationsValid);
  const canSubmit = basicValid && resourcesValid && specialItemsValid && organizationsValid;

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[200px_minmax(0,1fr)_280px] xl:grid-cols-[220px_minmax(0,1fr)_310px] items-start">
      {/* Left rail: vertical step list on desktop, horizontal bar below lg */}
      <nav className="lg:sticky lg:top-8">
        <WizardProgress
          steps={steps}
          currentStep={activeStep}
          completed={completed}
          onStepClick={goToStep}
        />
      </nav>

      {/* Center workspace: active step form + validation + nav */}
      <div className="min-w-0 space-y-6">

        {activeStep === 'basic' && (
          <div id={sectionId('basic')}>
            <BasicInfoStep
              name={state.name}
              setName={(v) => setState((s) => ({ ...s, name: typeof v === 'function' ? v(s.name) : v }))}
              description={state.description}
              setDescription={(v) =>
                setState((s) => ({ ...s, description: typeof v === 'function' ? v(s.description) : v }))
              }
              genre={state.genre}
              setGenre={(v) => setState((s) => ({ ...s, genre: typeof v === 'function' ? v(s.genre) : v }))}
              mapScale={state.mapScale}
              setMapScale={(v) => setState((s) => ({ ...s, mapScale: typeof v === 'function' ? v(s.mapScale) : v }))}
              totalArea={state.totalArea}
              setTotalArea={(v) =>
                setState((s) => ({ ...s, totalArea: typeof v === 'function' ? v(s.totalArea) : v }))
              }
              areaUnit={state.areaUnit}
              setAreaUnit={(v) => setState((s) => ({ ...s, areaUnit: typeof v === 'function' ? v(s.areaUnit) : v }))}
              aiPrompt={state.aiPrompt}
              setAiPrompt={(v) => setState((s) => ({ ...s, aiPrompt: typeof v === 'function' ? v(s.aiPrompt) : v }))}
              onAiGenerate={aiGenerate}
              isGenerating={isGenerating}
              errorMessage={aiError}
              onClearError={onClearAiError}
            />
          </div>
        )}

        {activeStep === 'resources' && (
          <div id={sectionId('resources')}>
            <ResourceTemplatesStep
              resources={state.resources}
              setResources={(v) =>
                setState((s) => ({ ...s, resources: typeof v === 'function' ? v(s.resources) : v }))
              }
            />
          </div>
        )}

        {activeStep === 'special-items' && (
          <div id={sectionId('special-items')}>
            <SpecialItemTemplatesStep
              templates={state.specialItemTemplates}
              setTemplates={(v) =>
                setState((s) => ({
                  ...s,
                  specialItemTemplates: typeof v === 'function' ? v(s.specialItemTemplates) : v,
                }))
              }
            />
          </div>
        )}

        {activeStep === 'organizations' && (
          <div id={sectionId('organizations')}>
            <OrganizationTemplatesStep
              templates={state.organizationTemplates}
              setTemplates={(v) =>
                setState((s) => ({
                  ...s,
                  organizationTemplates: typeof v === 'function' ? v(s.organizationTemplates) : v,
                }))
              }
            />
          </div>
        )}

        {activeStep === 'map' && (
          <div id={sectionId('map')}>
            <Card variant="quiet" className="rounded-[var(--radius-card,var(--radius-lg))]">
              <CardBody className="space-y-3 p-6">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center rounded-[var(--radius,var(--radius-sm))] bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
                    {t.worldCreate.mapStep}
                  </span>
                  <h2 className="font-display text-xl font-medium text-ink">
                    {t.worldCreate.mapAutoTitle}
                  </h2>
                </div>
                <p className="text-sm text-ink-2 leading-relaxed">{t.worldCreate.mapAutoHint}</p>
                <p className="text-sm text-ink-2 leading-relaxed">
                  {t.worldCreate.mapAutoSpawnHint}
                </p>
              </CardBody>
            </Card>
          </div>
        )}

        {/* Inline validation for the step the user is actually on. */}
        {stepError[activeStep] && (
          <p role="alert" className="text-sm text-danger">
            {stepError[activeStep]}
          </p>
        )}

        <WizardNav
          onBack={isFirstStep ? onCancel : handleBack}
          onNext={handleNext}
          onSaveDraft={onSaveDraft}
          isNextDisabled={blockedStep}
          isSubmitting={isSubmitting}
          isFinalStep={isFinalStep}
          submitLabel={t.worldCreate.createWorld}
        />
      </div>

      {/* Right rail: live preview summary */}
      <aside className="min-w-0">
        <div className="lg:sticky lg:top-8">
          <WizardSummary
            world={{ name: state.name, description: state.description, genre: state.genre } as World}
            resources={state.resources}
            specialCount={state.specialItemTemplates.length}
            organizationCount={state.organizationTemplates.length}
          />
          {!canSubmit ? (
            <p role="alert" className="mt-3 text-xs text-danger leading-relaxed">
              {t.worldCreate.submitBlockedHint}
            </p>
          ) : (
            <p className="mt-3 text-xs text-ink-2 leading-relaxed">
              {t.worldCreate.templateKindRecommended}
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}