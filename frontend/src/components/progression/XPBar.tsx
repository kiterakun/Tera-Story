import type { FC } from 'react';
import { useTranslation } from '../../i18n';
import { prefersReducedMotion } from '../../design-system/motion';

interface XPBarProps {
  currentXp: number;
  xpToNextLevel: number;
  animated?: boolean;
  ariaLabel?: string;
  /** Optional level caption rendered above the track. */
  levelLabel?: string;
  nextLevelLabel?: string;
}

export const XPBar: FC<XPBarProps> = ({
  currentXp,
  xpToNextLevel,
  animated = false,
  ariaLabel,
  levelLabel,
  nextLevelLabel,
}) => {
  const t = useTranslation();
  const pct = xpToNextLevel > 0 ? Math.min(100, Math.max(0, Math.round((currentXp / xpToNextLevel) * 100))) : 100;

  // ARIA progressbar semantics: valueNow is a percentage (0–100), valuemax is 100.
  const valueNow = pct;
  const transitionClass = animated && !prefersReducedMotion() ? motionClass : '';

  const leftCaption = levelLabel ?? t.progression.xpInLevel.replace('{count}', currentXp.toLocaleString());
  const rightCaption = nextLevelLabel ?? t.progression.xpToNext.replace('{count}', xpToNextLevel.toLocaleString());

  return (
    <div className="w-full">
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs text-ink-2 tabular-nums">
        <span className="font-medium text-ink">{leftCaption}</span>
        <span>{rightCaption}</span>
      </div>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-surface-2 ring-1 ring-inset ring-line"
        role="progressbar"
        aria-valuenow={valueNow}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={`${pct}%`}
        aria-label={ariaLabel ?? t.progression.xpProgressLabel}
      >
        <div
          className={`h-full rounded-full bg-accent ${transitionClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="mt-1 text-right text-xs font-medium text-ink-2 tabular-nums">{pct}%</div>
    </div>
  );
};

const motionClass = 'transition-[width] duration-base ease-standard';
