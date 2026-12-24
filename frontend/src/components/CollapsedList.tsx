import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from '../i18n';

interface CollapsedListProps {
  /**
   * Label rendered when the list is collapsed (the card title already says
   * what this is; the count is what changes the decision to expand).
   */
  collapsedLabel: string;
  /**
   * Render the fully-expanded content. Receives `expanded` so leaf items can
   * clamp themselves (e.g. description line-clamp) only in collapsed mode.
   */
  children: (expanded: boolean) => React.ReactNode;
  /** Collapsed by default; the user expands to see everything. */
  defaultExpanded?: boolean;
}

/**
 * Long sidebar content (resource / special-item template lists) that would
 * otherwise stretch the world page — shows a one-line summary with a
 * "view details" toggle instead of the full block.
 */
export function CollapsedList({ collapsedLabel, children, defaultExpanded = false }: CollapsedListProps) {
  const t = useTranslation();
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <div>
      {expanded ? (
        <>
          <button
            type="button"
            onClick={() => setExpanded(false)}
            aria-expanded="true"
            className="mb-2 inline-flex min-h-[44px] items-center gap-1 rounded-[var(--radius,var(--radius-sm))] px-2.5 text-xs font-medium text-ink-2 transition-colors hover:text-ink hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            {t.worldDetail.collapse}
          </button>
          {children(true)}
        </>
      ) : (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-expanded="false"
          className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[var(--radius,var(--radius-sm))] px-2.5 py-2 text-left text-sm text-accent transition-colors hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className="truncate">{collapsedLabel}</span>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs">
            {t.worldDetail.viewDetails}
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </button>
      )}
    </div>
  );
}
