import type { FC } from 'react';
import { useTranslation } from '../../i18n';
import { cn } from '../../design-system/cn';

interface LevelBadgeProps {
  level: number;
  size?: 'sm' | 'md' | 'lg';
  /** Optional caption shown next to the number (e.g. the level title). */
  title?: string;
  className?: string;
}

const sizeClasses: Record<string, string> = {
  sm: 'w-6 h-6 text-xs',
  md: 'w-8 h-8 text-sm',
  lg: 'w-12 h-12 text-lg',
};

export const LevelBadge: FC<LevelBadgeProps> = ({ level, size = 'md', title, className }) => {
  const t = useTranslation();
  const label = t.common.level.replace('{count}', String(level));

  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span
        className={cn(
          'inline-flex items-center justify-center rounded-full font-display font-semibold tabular-nums',
          'bg-accent text-accent-ink ring-2 ring-inset ring-accent/20 shadow-sm',
          sizeClasses[size],
        )}
        title={title ?? label}
      >
        {level}
      </span>
      {title && <span className="text-sm font-medium text-ink-2">{title}</span>}
    </span>
  );
};
