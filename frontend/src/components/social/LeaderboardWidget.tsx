import { useEffect } from 'react';
import type { FC } from 'react';
import { useLeaderboard } from '../../hooks/useLeaderboard';
import type { LeaderboardType, LeaderboardScope, LeaderboardPeriod } from '../../services/leaderboardApi';
import { Trophy, Medal, Users, Globe } from 'lucide-react';
import { useLanguage, useTranslation } from '../../i18n';
import { cn } from '../../design-system';

type MetricKey = ReturnType<typeof useTranslation>['leaderboard']['types'];

const TYPE_OPTIONS: { value: LeaderboardType; labelKey: keyof MetricKey }[] = [
  { value: 'scenes', labelKey: 'scenes' },
  { value: 'achievements', labelKey: 'achievements' },
  { value: 'streak', labelKey: 'streak' },
  { value: 'cards', labelKey: 'cards' },
];

const TOP_RANK_TEXT: Record<number, string> = {
  1: 'text-rar-legendary',
  2: 'text-ink-2',
  3: 'text-accent',
};

/** Number formatting locale follows the active UI language, not a hardcoded one. */
function numberLocaleFor(language: string): string {
  return language === 'vi' ? 'vi-VN' : 'en-US';
}

/**
 * Leaderboard widget — friends/global × weekly/alltime, plus a metric type tab.
 *
 * Contract notes (see backend leaderboardService):
 * - The backend already decides visibility: `friends` scope ignores privacy
 *   flags, `global` scope only returns users with `showOnLeaderboard`. The UI
 *   must NOT re-filter — it just renders whatever the server returns.
 * - `period` is normalized to `weekly|alltime` before it is sent.
 */
export const LeaderboardWidget: FC = () => {
  const {
    entries,
    myRank,
    type,
    scope,
    period,
    isLoading,
    error,
    fetchLeaderboard,
  } = useLeaderboard();
  const t = useTranslation();
  const language = useLanguage();

  useEffect(() => {
    fetchLeaderboard(type, scope, period);
    // Initial load only — subsequent changes go through the handlers below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTypeChange = (next: LeaderboardType) => {
    if (next === type) return;
    fetchLeaderboard(next, scope, period);
  };

  const handleScopeToggle = (next: LeaderboardScope) => {
    if (next === scope) return;
    fetchLeaderboard(type, next, period);
  };

  const handlePeriodToggle = (next: LeaderboardPeriod) => {
    if (next === period) return;
    fetchLeaderboard(type, scope, next);
  };

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="space-y-3 p-4" aria-hidden="true">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 animate-pulse">
              <div className="h-6 w-6 rounded bg-surface-2" />
              <div className="h-8 w-8 rounded-full bg-surface-2" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3 w-24 rounded bg-surface-2" />
                <div className="h-2 w-16 rounded bg-surface-2" />
              </div>
              <div className="h-4 w-10 rounded bg-surface-2" />
            </div>
          ))}
        </div>
      );
    }

    if (error) {
      const leaderboard = t.leaderboard;
      const message = error in leaderboard && typeof leaderboard[error as keyof typeof leaderboard] === 'string'
        ? (leaderboard[error as keyof typeof leaderboard] as string)
        : error;
      return (
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <p role="alert" className="text-sm text-danger">{message}</p>
          <button
            type="button"
            onClick={() => fetchLeaderboard(type, scope, period)}
            className="mt-3 inline-flex items-center justify-center min-h-[36px] rounded-lg bg-surface-2 px-4 py-1.5 text-xs font-medium text-ink hover:bg-surface transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            {t.common.retry}
          </button>
        </div>
      );
    }

    if (entries.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <Users size={32} className="text-ink-2 mb-2" aria-hidden="true" />
          <p className="text-sm text-ink-2">
            {scope === 'friends' ? t.leaderboard.addFriendsPrompt : t.leaderboard.noData}
          </p>
        </div>
      );
    }

    return (
      <div className="max-h-96 overflow-y-auto">
        {entries.map((entry) => {
          const isMe = myRank > 0 && entry.rank === myRank;
          const displayName = entry.displayName || entry.username;
          const initial = displayName.charAt(0).toUpperCase();

          return (
            <div
              key={entry.userId}
              className={cn(
                'flex items-center gap-3 px-4 py-2.5 border-b border-line/60 last:border-b-0 transition-colors',
                isMe ? 'bg-accent-soft' : 'hover:bg-surface-2',
              )}
            >
              {/* Rank */}
              <div className="flex h-6 w-6 shrink-0 items-center justify-center">
                {entry.rank <= 3 ? (
                  <Medal size={18} className={TOP_RANK_TEXT[entry.rank]} aria-hidden="true" />
                ) : (
                  <span className="text-xs font-bold text-ink-2">{entry.rank}</span>
                )}
              </div>

              {/* Avatar */}
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-bold text-ink-2">
                {entry.avatar ? (
                  <img src={entry.avatar} alt="" className="h-8 w-8 rounded-full object-cover" />
                ) : (
                  <span aria-hidden="true">{initial}</span>
                )}
              </div>

              {/* Name */}
              <div className="flex-1 min-w-0">
                <p className={cn('text-sm font-medium truncate', isMe ? 'text-accent' : 'text-ink')}>
                  {displayName}
                </p>
                <p className="text-xs text-ink-2">{t.leaderboard.level.replace('{level}', String(entry.level))}</p>
              </div>

              {/* Value */}
              <span className={cn('shrink-0 text-sm font-semibold tabular-nums', isMe ? 'text-accent' : 'text-ink')}>
                {entry.value.toLocaleString(numberLocaleFor(language))}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="rounded-2xl border border-line bg-surface overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-line">
        <Trophy size={18} className="text-rar-legendary shrink-0" aria-hidden="true" />
        <h3 className="text-sm font-bold text-ink">{t.leaderboard.title}</h3>
      </div>

      {/* Type tabs */}
      <div role="tablist" aria-label={t.leaderboard.metricLabel} className="flex gap-0.5 px-3 py-2 overflow-x-auto">
        {TYPE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={type === opt.value}
            onClick={() => handleTypeChange(opt.value)}
            className={cn(
              'shrink-0 inline-flex items-center justify-center min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
              type === opt.value ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:text-ink hover:bg-surface-2',
            )}
          >
            {t.leaderboard.types[opt.labelKey]}
          </button>
        ))}
      </div>

      {/* Scope + Period toggles */}
      <div className="flex items-center gap-2 px-4 py-2">
        <div role="group" aria-label={t.leaderboard.scopeLabel} className="flex items-center gap-1">
          <button
            type="button"
            aria-pressed={scope === 'friends'}
            onClick={() => handleScopeToggle('friends')}
            className={cn(
              'inline-flex items-center gap-1.5 min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
              scope === 'friends' ? 'bg-surface-2 text-ink' : 'text-ink-2 hover:text-ink hover:bg-surface-2',
            )}
          >
            <Users size={12} aria-hidden="true" />
            {t.leaderboard.friends}
          </button>
          <button
            type="button"
            aria-pressed={scope === 'global'}
            onClick={() => handleScopeToggle('global')}
            className={cn(
              'inline-flex items-center gap-1.5 min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
              scope === 'global' ? 'bg-surface-2 text-ink' : 'text-ink-2 hover:text-ink hover:bg-surface-2',
            )}
          >
            <Globe size={12} aria-hidden="true" />
            {t.leaderboard.global}
          </button>
        </div>

        <div role="group" aria-label={t.leaderboard.periodLabel} className="flex items-center gap-1 ml-auto">
          <button
            type="button"
            aria-pressed={period === 'weekly'}
            onClick={() => handlePeriodToggle('weekly')}
            className={cn(
              'inline-flex items-center justify-center min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
              period === 'weekly' ? 'bg-surface-2 text-ink' : 'text-ink-2 hover:text-ink hover:bg-surface-2',
            )}
          >
            {t.leaderboard.thisWeek}
          </button>
          <button
            type="button"
            aria-pressed={period === 'alltime'}
            onClick={() => handlePeriodToggle('alltime')}
            className={cn(
              'inline-flex items-center justify-center min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
              period === 'alltime' ? 'bg-surface-2 text-ink' : 'text-ink-2 hover:text-ink hover:bg-surface-2',
            )}
          >
            {t.leaderboard.allTime}
          </button>
        </div>
      </div>

      {/* Content */}
      {renderContent()}

      {/* My rank footer */}
      {myRank > 0 && entries.length > 0 && (
        <div className="border-t border-line px-4 py-2.5 flex items-center gap-3">
          <Trophy size={14} className="text-rar-legendary shrink-0" aria-hidden="true" />
          <span className="text-xs text-ink-2">
            {t.leaderboard.myRank.replace('{rank}', `#${myRank}`)}
          </span>
        </div>
      )}
    </div>
  );
};