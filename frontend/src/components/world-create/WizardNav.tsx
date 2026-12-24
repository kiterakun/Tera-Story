import type { ReactNode } from 'react';
import { useTranslation } from '../../i18n';
import { Button } from '../../design-system';

interface WizardNavProps {
  onBack?: () => void;
  onNext?: () => void;
  onSaveDraft?: () => void;
  isNextDisabled?: boolean;
  isSubmitting?: boolean;
  nextLabel?: string;
  submitLabel?: string;
  isFinalStep?: boolean;
  children?: ReactNode;
}

export function WizardNav({
  onBack,
  onNext,
  onSaveDraft,
  isNextDisabled = false,
  isSubmitting = false,
  submitLabel,
  isFinalStep = false,
  children,
}: WizardNavProps) {
  const t = useTranslation();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-5 mt-2 border-t border-line">
      <div className="flex flex-wrap items-center gap-2">
        {onBack && (
          <Button variant="ghost" onClick={onBack} disabled={isSubmitting}>
            {t.worldCreate.back}
          </Button>
        )}
        {onSaveDraft && (
          <Button variant="ghost" onClick={onSaveDraft} disabled={isSubmitting}>
            {t.worldCreate.saveDraft}
          </Button>
        )}
        {children}
      </div>

      <div className="flex items-center gap-3">
        {onNext && !isFinalStep && (
          <Button variant="primary" onClick={onNext} disabled={isNextDisabled || isSubmitting} loading={isSubmitting}>
            {t.worldCreate.next}
          </Button>
        )}
        {onNext && isFinalStep && (
          <Button variant="primary" onClick={onNext} disabled={isNextDisabled || isSubmitting} loading={isSubmitting}>
            {submitLabel ?? t.worldCreate.createWorld}
          </Button>
        )}
      </div>
    </div>
  );
}