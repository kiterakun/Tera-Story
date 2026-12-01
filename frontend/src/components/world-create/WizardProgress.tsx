import { Check } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { cn } from '../../design-system/cn';
import type { WorldCreateStepId as WizardStepId } from './worldCreate.contract';

interface WizardProgressProps {
  steps: { id: WizardStepId; label: string }[];
  currentStep: WizardStepId;
  completed: Set<WizardStepId>;
  onStepClick?: (step: WizardStepId) => void;
}

export function WizardProgress({ steps, currentStep, completed, onStepClick }: WizardProgressProps) {
  const t = useTranslation();

  return (
    <ol className="flex items-center gap-2 overflow-x-auto pb-2" aria-label={t.worldCreate.wizardProgress}>
      {steps.map((step, idx) => {
        const isCurrent = step.id === currentStep;
        const isComplete = completed.has(step.id);
        const canClick = Boolean(onStepClick) && (isComplete || step.id === currentStep);
        return (
          <li key={step.id} className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!canClick}
              onClick={() => canClick && onStepClick?.(step.id)}
              aria-current={isCurrent ? 'step' : undefined}
              className={cn(
                'flex items-center gap-2 px-3 py-1.5 min-h-[36px] rounded-full text-xs font-medium transition-colors duration-fast ease-standard',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                isCurrent
                  ? 'bg-accent/10 text-accent border border-accent/40'
                  : isComplete
                    ? 'bg-success/10 text-success border border-success/30 cursor-pointer'
                    : 'text-ink-2 border border-line',
                !canClick && 'cursor-not-allowed',
              )}
            >
              <span
                className={cn(
                  'inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold',
                  isCurrent
                    ? 'bg-accent text-accent-ink'
                    : isComplete
                      ? 'bg-success text-accent-ink'
                      : 'bg-surface-2 text-ink-2',
                )}
                aria-hidden="true"
              >
                {isComplete ? <Check size={10} /> : idx + 1}
              </span>
              <span>{step.label}</span>
            </button>
            {idx < steps.length - 1 && <span className="w-6 h-px bg-line" aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}