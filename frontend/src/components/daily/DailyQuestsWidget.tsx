import type { FC } from 'react';
import { BookOpen, Swords, Target, Star, CreditCard, Gift } from 'lucide-react';
import type { DailyQuest } from '../../services/dailyApi';
import { useTranslation } from '../../i18n';

interface DailyQuestsWidgetProps {
  quests: DailyQuest[];
  isLoading?: boolean;
  error?: string | null;
  onClaim: (questId: string) => Promise<void>;
}

const questIcons: Record<string, typeof BookOpen> = {
  read_scenes: BookOpen,
  make_choices: Target,
  win_combat: Swords,
  unlock_achievement: Star,
  collect_card: CreditCard,
};




export const DailyQuestsWidget: FC<DailyQuestsWidgetProps> = ({
  quests,
  isLoading = false,
  error = null,
  onClaim,
}) => {
  const t = useTranslation();
  return (
    <div className="bg-surface-2 border border-line rounded-2xl p-4 space-y-3">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Gift className="w-5 h-5 text-rar-legendary shrink-0" />
        <h3 className="text-sm font-semibold text-ink">{t.daily.todayQuests}</h3>
      </div>

      {/* Loading state */}
      {isLoading ? (
        <div className="space-y-3 animate-pulse">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="flex items-center gap-3 bg-surface rounded-lg p-3">
              <div className="w-8 h-8 bg-surface-2 rounded-lg shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3 bg-surface-2 rounded w-2/3" />
                <div className="h-2 bg-surface-2 rounded-full w-full" />
              </div>
              <div className="w-16 h-7 bg-surface-2 rounded-lg shrink-0" />
            </div>
          ))}
        </div>
      ) : error ? (
        /* Error state */
        <div className="text-center py-4">
          <p className="text-danger text-sm">{error}</p>
        </div>
      ) : quests.length === 0 ? (
        /* Empty state — all done */
        <div className="text-center py-6">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Star className="w-5 h-5 text-rar-legendary" />
          </div>
          <p className="text-sm text-ink-2 font-medium">
            {t.daily.allQuestsDone}
          </p>
          <p className="text-xs text-muted mt-1">
            {t.daily.backTomorrow}
          </p>
        </div>
      ) : (
        /* Quest list */
        <div className="space-y-2">
          {quests.map((quest) => {
            const Icon = questIcons[quest.questType] ?? Gift;
            const target = Number.isFinite(quest.target) ? quest.target : 0;
            const progress = Number.isFinite(quest.progress) ? quest.progress : 0;
            const progressPct =
              target > 0
                ? Math.min(100, Math.round((progress / target) * 100))
                : 0;
            const descKey = quest.questType as keyof typeof t.daily.questDesc;
            const desc = t.daily.questDesc[descKey]
              ? t.daily.questDesc[descKey].replace('{count}', String(target))
              : quest.questType;

            return (
              <div
                key={quest._id}
                className="flex items-center gap-3 bg-surface/50 border border-line/50 rounded-lg p-3"
              >
                {/* Icon */}
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${quest.completed ? 'bg-success-soft' : 'bg-surface-2'}`}>
                  <Icon className={`w-4 h-4 ${quest.completed ? 'text-success' : 'text-ink-2'}`} />
                </div>

                {/* Info + Progress */}
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-ink-2 truncate">{desc}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="flex-1 h-1.5 bg-surface-2 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ease-out ${
                          quest.completed
                            ? 'bg-success-soft'
                            : 'bg-gradient-to-r from-rar-legendary to-warning-soft'
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-muted shrink-0">
                      {progress}/{target}
                    </span>
                  </div>
                </div>

                {/* Claim button */}
                <div className="shrink-0">
                  {quest.completed && !quest.claimed ? (
                    <button
                      type="button"
                      onClick={() => onClaim(quest._id)}
                      className="min-h-[36px] px-3 py-1.5 text-xs font-semibold bg-accent text-accent-ink rounded-[var(--radius,var(--radius-sm))] hover:bg-accent/90 transition-colors"
                    >
                      +{quest.xpReward} XP
                    </button>
                  ) : quest.claimed ? (
                    <span className="text-xs text-success font-medium">{t.daily.claimed}</span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
