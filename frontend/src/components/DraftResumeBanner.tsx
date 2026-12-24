/**
 * DraftResumeBanner — small inline banner offering to resume or discard
 * a persisted draft. Used by WorldCreatePage and CharacterCreatePage.
 *
 * Renders nothing when `hasPersistedDraft` is false, so it's safe to
 * mount unconditionally in the page header.
 */

import { useTranslation } from '../i18n';
import { Button } from '../design-system';

export interface DraftResumeBannerProps {
  hasPersistedDraft: boolean;
  onResume: () => void;
  onDiscard: () => void;
}

export function DraftResumeBanner({ hasPersistedDraft, onResume, onDiscard }: DraftResumeBannerProps) {
  const t = useTranslation();
  if (!hasPersistedDraft) return null;

  return (
    <div
      className="mb-6 flex flex-col items-start gap-3 rounded-[var(--radius-card,var(--radius-lg))] border border-accent/30 bg-accent-soft/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
      role="status"
      aria-live="polite"
    >
      <div>
        <p className="font-display text-base font-medium text-ink">
          {t.layout.autosaveTitle}
        </p>
        <p className="text-sm text-ink-2 mt-0.5">
          {t.layout.autosaveBody}
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Button
          variant="ghost"
          size="sm"
          onClick={onDiscard}
          className="text-ink-2 hover:text-ink"
        >
          {t.layout.autosaveDiscard}
        </Button>
        <Button variant="primary" size="sm" onClick={onResume}>
          {t.layout.autosaveResume}
        </Button>
      </div>
    </div>
  );
}
