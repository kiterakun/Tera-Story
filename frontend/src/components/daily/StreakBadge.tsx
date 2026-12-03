import type { FC } from 'react';
import { Flame } from 'lucide-react';
import { useTranslation } from '../../i18n';

interface StreakBadgeProps {
  streak: number;
  size?: 'sm' | 'md';
}

const sizeClasses: Record<string, string> = {
  sm: 'text-xs px-1.5 py-0.5 gap-0.5',
  md: 'text-sm px-2 py-1 gap-1',
};

const iconSizes: Record<string, number> = {
  sm: 12,
  md: 14,
};

function streakColor(streak: number): string {
  if (streak >= 90) return 'bg-highlight-soft text-highlight ring-2 ring-highlight shadow-glow';
  if (streak >= 30) return 'bg-danger-soft text-danger';
  if (streak >= 7) return 'bg-warning-soft text-warning';
  return 'bg-ink-700 text-ink-300';
}

export const StreakBadge: FC<StreakBadgeProps> = ({ streak, size = 'md' }) => {
  const t = useTranslation();
  return (
    <span
      className={`inline-flex items-center rounded-full font-semibold ${sizeClasses[size]} ${streakColor(streak)}`}
      title={t.daily.streakTitle.replace('{count}', String(streak))}
    >
      <Flame className="shrink-0" size={iconSizes[size]} />
      {streak}
    </span>
  );
};
