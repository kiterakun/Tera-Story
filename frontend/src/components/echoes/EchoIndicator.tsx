import type { FC } from 'react';
import type { EchoItem } from '../../hooks/useEchoes';
import { Radio, Zap, Clock, ChevronRight } from 'lucide-react';
import { useTranslation } from '../../i18n';

interface EchoIndicatorProps {
  echoes: EchoItem[];
  /**
   * Anchor for the countdown. Backend `/echoes/upcoming` compares against
   * `playthrough.currentArcIndex` (BE-04), so pass the same value —
   * measuring from the chapter list would show a different number.
   */
  currentChapterIndex: number;
  /** Opens the full echo list (mounted by the Reader). */
  onOpenList?: () => void;
}

const echoTypeIcons: Record<string, typeof Radio> = {
  mercy: Radio,
  betrayal: Radio,
  discovery: Zap,
  consequence: Clock,
};

/**
 * Echo list (BE-04: `upcoming` is measured against currentArcIndex).
 */
function countdown(echo: EchoItem, currentChapterIndex: number, template: string, now: string): string {
  const delta = echo.targetChapterIndex - currentChapterIndex;
  if (delta <= 0) return now;
  return template.replace('{count}', String(delta));
}

/**
 * Delayed-consequence chip for the Reader's context dock.
 *
 * Shows up to three unresolved echoes with an "in N chapters / now"
 * marker; tapping opens the full list. Returns null when there is
 * nothing pending, so the dock section stays quiet.
 */
export const EchoIndicator: FC<EchoIndicatorProps> = ({
  echoes,
  currentChapterIndex,
  onOpenList,
}) => {
  const t = useTranslation();
  const relevantEchoes = echoes
    .filter(
      (e) => e.targetChapterIndex <= currentChapterIndex + 5 && e.status !== 'resolved',
    )
    .sort((a, b) => a.targetChapterIndex - b.targetChapterIndex)
    .slice(0, 3);

  if (relevantEchoes.length === 0) return null;

  return (
    <button
      type="button"
      onClick={onOpenList}
      className="w-full text-left rounded-xl border border-line bg-surface p-3 hover:border-accent/40 transition-colors duration-fast focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <span className="block space-y-2">
        {relevantEchoes.map((echo) => {
          const Icon = echoTypeIcons[echo.type] ?? Clock;
          return (
            <span key={echo._id} className="flex items-start gap-2 text-xs">
              <Icon className="w-3 h-3 mt-0.5 shrink-0 text-accent" aria-hidden="true" />
              <span className="flex-1 min-w-0 text-ink line-clamp-2">{echo.description}</span>
              <span className="shrink-0 text-ink-2">
                {echo.status !== 'active'
                  ? countdown(echo, currentChapterIndex, t.echoes.inChapters, t.echoes.now)
                  : ''}
              </span>
            </span>
          );
        })}
        {onOpenList && (
          <span className="flex items-center justify-end gap-1 text-[10px] text-accent">
            {t.echoes.showAll.replace('{count}', String(echoes.length))}
            <ChevronRight className="w-3 h-3" aria-hidden="true" />
          </span>
        )}
      </span>
    </button>
  );
};

export default EchoIndicator;