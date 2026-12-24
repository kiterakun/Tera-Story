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
    <ol
      className="flex items-center gap-2 overflow-x-auto pb-2 lg:flex-col lg:items-stretch lg:gap-1 lg:overflow-visible lg:pb-0"
      aria-label={t.worldCreate.wizardProgress}
    >
      {steps.map((step, idx) => {
        const isCurrent = step.id === currentStep;
        const isComplete = completed.has(step.id);
        const canClick = Boolean(onStepClick) && (isComplete || step.id === currentStep);
        return (
          <li key={step.id} className="shrink-0 lg:shrink">
            <button
              type="button"
              disabled={!canClick}
              onClick={() => canClick && onStepClick?.(step.id)}
              aria-current={isCurrent ? 'step' : undefined}
              className={cn(
                'flex items-center gap-3 w-auto lg:w-full px-3.5 py-2.5 min-h-[44px] text-left text-sm transition-colors duration-fast ease-standard rounded-[var(--radius,var(--radius-md))] border',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
                isCurrent
                  ? 'bg-accent-soft text-accent border-accent/40 font-semibold'
                  : isComplete
                    ? 'bg-surface text-ink border-line hover:border-accent/40 hover:text-accent cursor-pointer font-medium'
                    : 'bg-transparent text-ink-2 border-transparent lg:border-transparent font-normal',
                !canClick && 'opacity-70 cursor-not-allowed',
              )}
            >
              <span
                className={cn(
                  'inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold tabular-nums shrink-0',
                  isCurrent
                    ? 'bg-accent text-accent-ink'
                    : isComplete
                      ? 'bg-success-soft text-success border border-success/40'
                      : 'bg-surface-2 text-ink-2 border border-line',
                )}
                aria-hidden="true"
              >
                {isComplete ? <Check size={12} /> : idx + 1}
              </span>
              <span className="truncate">{step.label}</span>
              <span className="ml-auto hidden lg:inline text-[0.7rem] tabular-nums text-ink-2">
                {idx + 1}/{steps.length}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
