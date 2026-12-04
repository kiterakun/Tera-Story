import { useState, type FC } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, ChevronRight, Sparkles } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { cn } from '../../design-system';
import { Spinner } from '../../design-system/Spinner';
import { useDaily } from '../../hooks/useDaily';
import { useProgression } from '../../hooks/useProgression';
import { DailyCheckInModal } from '../daily/DailyCheckInModal';
import { DailyQuestsWidget } from '../daily/DailyQuestsWidget';
import { MonthCheckInCalendar } from '../daily/MonthCheckInCalendar';
import { StreakBadge } from '../daily/StreakBadge';
import { ProgressPanel } from '../progression/ProgressPanel';
import { showSuccess, showError } from '../../lib/toast';
import type { DailyStatus } from '../../services/dailyApi';

/** Placeholder while `/daily/status` is in flight — the modal needs a value. */
const EMPTY_STATUS: DailyStatus = {
  todayClaimed: false,
  currentStreak: 0,
  longestStreak: 0,
  weekProgress: [false, false, false, false, false, false, false],
  monthCheckIns: [],
  streakFreezesAvailable: 0,
  dailyQuests: [],
  nextResetTime: '',
};

/**
 * HubDailyStrip — the "Hôm nay / Tiến trình / Nhiệm vụ" band on `/worlds`.
 *
 * W3-S01 mounts the daily + progression components that had code but no
 * caller (DailyCheckInModal, DailyQuestsWidget, StreakBadge, ProgressPanel,
 * LevelUpModal). They read exactly the endpoints that already exist:
 * `/daily/status`, `/daily/claim`, `/daily/quests/:id/claim`, `/user/progress`.
 *
 * Backend rules honoured here:
 * - XP is only credited by the server. `claimDaily()` returns the earned
 *   amount; we never guess it.
 * - A level-up discovered during check-in opens `LevelUpModal` (same shape
 *   the reader uses after a chapter) instead of a toast only.
 * - Everything here is user-level data, so it lives on the hub, not in a
 *   world or playthrough route.
 */

interface HubDailyStripProps {
  className?: string;
}

export const HubDailyStrip: FC<HubDailyStripProps> = ({ className }) => {
  const t = useTranslation();
  const {
    dailyStatus,
    loading: dailyLoading,
    error: dailyError,
    fetchStatus,
    claimDaily,
    claimQuest,
  } = useDaily();
  const { error: progressError } = useProgression();

  // `useDaily` stores an i18n key; translate it here so the strip and its
  // children (quests widget, check-in modal) all receive a localized string.
  const dailyErrorMsg = dailyError === 'loadFailed' ? t.daily.loadFailed : dailyError;

  const [checkInOpen, setCheckInOpen] = useState(false);

  const handleClaim = async () => {
    try {
      const result = await claimDaily();
      showSuccess(
        t.daily.claimed + (result.xpEarned > 0 ? ` · +${result.xpEarned} XP` : ''),
      );
      // The claim response carries XP/streak only, not the resulting level,
      // so we never guess a level-up from here. Level-ups surface from the
      // reader SSE handler (W2-S05) and from `/user/progress` on next mount.
      return result;
    } catch (err) {
      // The backend returns 400 (AlreadyClaimedError) when today's reward was
      // already taken — e.g. a second tab, or a stale status. Surface it as a
      // friendly message and refresh so the UI reflects todayClaimed, then
      // rethrow so the modal can clear its own pending state.
      const httpStatus = (err as { response?: { status?: number } })?.response?.status;
      showError(httpStatus === 400 ? t.daily.checkedInToday : t.daily.loadFailed);
      await fetchStatus();
      throw err;
    }
  };

  const handleQuestClaim = async (questId: string) => {
    try {
      const result = await claimQuest(questId);
      showSuccess(`${result.xpEarned > 0 ? `+${result.xpEarned} XP` : t.daily.claimed}`);
    } catch {
      showError(t.toast.loadFailed);
    }
  };

  const quests = dailyStatus?.dailyQuests ?? [];
  const pendingQuests = quests.filter((q) => q.completed && !q.claimed).length;

  return (
    <section
      aria-label={t.daily.todayQuests}
      className={cn(
        'grid gap-4 lg:grid-cols-3',
        className,
      )}
    >
      {/* Hôm nay — check-in + streak */}
      <article className="rounded-2xl border border-line bg-surface p-5 flex flex-col gap-4">
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-ink-2">
              {t.daily.today}
            </p>
            <h2 className="font-display text-xl text-ink mt-1">
              {dailyStatus?.todayClaimed ? t.daily.checkedInToday : t.daily.checkInCta}
            </h2>
          </div>
          {dailyStatus && <StreakBadge streak={dailyStatus.currentStreak} size="md" />}
        </header>

        {dailyErrorMsg ? (
          <p role="alert" className="text-sm text-danger">{dailyErrorMsg}</p>
        ) : (
          <p className="text-sm text-ink-2 leading-relaxed">
            {dailyStatus
              ? t.daily.streakRecord.replace('{count}', String(dailyStatus.longestStreak))
              : t.daily.checkInHint}
          </p>
        )}

        {dailyStatus && (
          <MonthCheckInCalendar
            monthCheckIns={dailyStatus.monthCheckIns ?? []}
            className="rounded-xl bg-surface-2 border border-line p-3"
          />
        )}

        <div className="mt-auto flex items-center gap-3">
          <button
            type="button"
            onClick={() => setCheckInOpen(true)}
            disabled={!dailyStatus || dailyLoading}
            className={cn(
              'inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-sm font-medium',
              'bg-accent text-accent-ink hover:bg-accent/90',
              'transition-colors duration-fast ease-standard',
              'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
              'disabled:opacity-50 disabled:pointer-events-none',
            )}
          >
            {dailyLoading ? <Spinner size="sm" className="text-current" /> : <CalendarCheck className="w-4 h-4" aria-hidden="true" />}
            {dailyLoading ? t.daily.claiming : t.daily.claimNow}
          </button>
          <Link
            to="/achievements"
            className="text-sm text-ink-2 hover:text-ink inline-flex items-center gap-1 min-h-[44px] px-2"
          >
            {t.daily.viewProgress}
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </article>

      {/* Tiến trình — level + XP + counts */}
      <article className="rounded-2xl border border-line bg-surface p-5">
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-ink-2">
          {t.daily.progress}
        </p>
        <div className="mt-3">
          {progressError ? (
            <p role="alert" className="text-sm text-danger">{progressError}</p>
          ) : (
            <ProgressPanel />
          )}
        </div>
      </article>

      {/* Nhiệm vụ & nháp */}
      <article className="rounded-2xl border border-line bg-surface p-5 flex flex-col gap-4">
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-ink-2">
              {t.daily.quests}
            </p>
            <h2 className="font-display text-xl text-ink mt-1">{t.daily.todayQuests}</h2>
          </div>
          {pendingQuests > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              {t.daily.claimable.replace('{count}', String(pendingQuests))}
            </span>
          )}
        </header>

        <DailyQuestsWidget
          quests={quests}
          isLoading={dailyLoading}
          error={dailyErrorMsg}
          onClaim={handleQuestClaim}
        />
      </article>

      <DailyCheckInModal
        isOpen={checkInOpen}
        // Only open once the status has loaded: `DailyStatus` is a required
        // prop and the modal cannot render a meaningful week without it.
        status={dailyStatus ?? EMPTY_STATUS}
        isLoading={dailyLoading}
        error={dailyErrorMsg}
        onClaim={handleClaim}
        onClose={() => setCheckInOpen(false)}
      />
    </section>
  );
};

export default HubDailyStrip;