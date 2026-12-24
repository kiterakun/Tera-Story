import { Spinner } from '../../design-system/Spinner';
import { useTranslation } from '../../i18n';

interface CreationOverlayProps {
  label: string;
}

export function CreationOverlay({ label }: CreationOverlayProps) {
  const t = useTranslation();

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 bg-bg/85 backdrop-blur-sm z-50 flex items-center justify-center p-6 text-center"
    >
      <div className="max-w-sm w-full rounded-[var(--radius-card,var(--radius-lg))] border border-line bg-surface p-8 shadow-xl space-y-5 animate-scale-in">
        <Spinner size="lg" className="w-12 h-12 text-accent mx-auto" />
        <div className="space-y-2">
          <h3 className="text-2xl font-display font-medium text-ink">{label}</h3>
          <p className="text-ink-2 text-sm leading-relaxed">{t.worldCreate.subtitle}</p>
        </div>
      </div>
    </div>
  );
}
