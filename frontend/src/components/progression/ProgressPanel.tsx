import type { FC } from 'react';
import { LevelBadge } from './LevelBadge';
import { XPBar } from './XPBar';
import { useProgression } from '../../hooks/useProgression';
import { useTranslation } from '../../i18n';
import { Swords, BookOpen, MousePointerClick, Trophy, Flag } from 'lucide-react';
import '../journal/journal.css';

export const ProgressPanel: FC = () => {
  const { progress, isLoading, error } = useProgression();
  const t = useTranslation();

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-12 rd-control bg-surface-2" />
        <div className="h-4 w-3/4 rounded bg-surface-2" />
        <div className="grid grid-cols-2 gap-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-16 rd-control bg-surface-2" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !progress) {
    return (
      <div className="py-8 text-center text-sm text-ink-2">
        <p>{t.progression.noProgressionData}</p>
      </div>
    );
  }

  const stats = [
    { icon: BookOpen, label: t.progression.scenesCompleted, value: progress.totalScenesCompleted },
    { icon: MousePointerClick, label: t.progression.choicesMade, value: progress.totalChoicesMade },
    { icon: Swords, label: t.progression.combatWon, value: progress.totalCombatWon },
    { icon: Trophy, label: t.progression.achievements, value: progress.totalAchievementsUnlocked },
    { icon: Flag, label: t.progression.playthroughs, value: progress.totalPlaythroughsCompleted },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3.5">
        <LevelBadge level={progress.level} size="lg" />
        <div className="min-w-0">
          <p className="truncate font-display text-xl font-medium text-ink">{progress.levelTitle}</p>
          <p className="text-sm text-ink-2 tabular-nums">
            {t.common.level.replace('{count}', String(progress.level))}
          </p>
        </div>
      </div>

      <XPBar currentXp={progress.xpProgress} xpToNextLevel={progress.xpToNextLevel} animated />

      <div className="grid grid-cols-2 gap-3">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="flex items-center gap-3 rd-control border border-line bg-surface-2/60 p-3.5"
          >
            <stat.icon className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-display text-lg font-medium leading-tight text-ink tabular-nums">
                {(stat.value ?? 0).toLocaleString()}
              </p>
              <p className="truncate text-xs text-ink-2">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      {(progress.recentXpHistory?.length ?? 0) > 0 && (
        <div className="border-t border-line pt-4">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-widest text-ink-2">
            {t.progression.recentActivity}
          </p>
          <div className="divide-y divide-line">
            {progress.recentXpHistory.map((entry, i) => (
              <div key={i} className="flex items-center justify-between py-1.5 text-xs text-ink tabular-nums">
                <span className="font-medium text-accent">
                  {t.achievements.xpReward.replace('{count}', String(entry.amount))}
                </span>
                <span className="text-ink-2">{new Date(entry.timestamp).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
