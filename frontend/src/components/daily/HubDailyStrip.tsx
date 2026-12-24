import { useState, type FC } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, ChevronRight, ClipboardCheck, Sparkles } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { cn, Modal, ModalBody, ModalFooter } from '../../design-system';
import { useDaily } from '../../hooks/useDaily';
import { useProgression } from '../../hooks/useProgression';
import { DailyCheckInModal } from './DailyCheckInModal';
import { DailyQuestsWidget } from './DailyQuestsWidget';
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

interface HubDailyStripProps {
  className?: string;
}

/**
 * HubDailyStrip — restrained 3-button activity bar on `/worlds`.
 *
 * Replaces three heavy cards with three clean action controls (Check-in,
 * Level/XP, Quests) that surface real user data and open their respective
 * detail modals (`DailyCheckInModal`, `ProgressPanel`, `DailyQuestsWidget`).
 */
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
  const {
    progress,
    isLoading: progressLoading,
    error: progressError,
  } = useProgression();

  const dailyErrorMsg = dailyError === 'loadFailed' ? t.daily.loadFailed : dailyError;

  const [checkInOpen, setCheckInOpen] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const [questsOpen, setQuestsOpen] = useState(false);

  const handleClaim = async () => {
    try {
      const result = await claimDaily();
      showSuccess(
        t.daily.claimed + (result.xpEarned > 0 ? ` · +${result.xpEarned} XP` : ''),
      );
      return result;
    } catch (err) {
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
  const completedQuests = quests.filter((q) => q.completed).length;
  const pendingQuests = quests.filter((q) => q.completed && !q.claimed).length;

  const checkInSubtext = dailyErrorMsg
    ? dailyErrorMsg
    : dailyLoading && !dailyStatus
      ? t.daily.loading
      : dailyStatus?.todayClaimed
        ? t.daily.checkedInToday
        : dailyStatus
          ? t.daily.streakDays.replace('{count}', String(dailyStatus.currentStreak))
          : t.daily.claimNow;

  const levelTitleText = progress
    ? t.common.level.replace('{count}', String(progress.level))
    : t.daily.progress;

  const progressSubtext = progressError
    ? t.toast.loadFailed
    : progressLoading && !progress
      ? t.daily.loading
      : progress
        ? t.daily.xpRatio
            .replace('{current}', progress.xpProgress.toLocaleString())
            .replace('{next}', progress.xpToNextLevel.toLocaleString())
        : t.daily.viewProgress;

  const questsSubtext = dailyErrorMsg
    ? dailyErrorMsg
    : dailyLoading && !dailyStatus
      ? t.daily.loading
      : quests.length > 0
        ? pendingQuests > 0
          ? `${t.daily.questsProgress
              .replace('{done}', String(completedQuests))
              .replace('{total}', String(quests.length))} · ${t.daily.claimable.replace('{count}', String(pendingQuests))}`
          : t.daily.questsProgress
              .replace('{done}', String(completedQuests))
              .replace('{total}', String(quests.length))
        : t.daily.noQuests;

  return (
    <section
      aria-label={t.daily.stripAriaLabel}
      className={cn('rb-daily-strip', className)}
    >
      {/* 1. Check-in */}
      <button
        type="button"
        onClick={() => setCheckInOpen(true)}
        className="rb-daily-btn group focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
      >
        <CalendarCheck
          className="w-6 h-6 shrink-0 text-accent"
          strokeWidth={1.65}
          aria-hidden="true"
        />
        <span className="min-w-0">
          <span className="block text-[0.95rem] font-semibold text-ink group-hover:text-accent transition-colors leading-snug">
            {t.daily.checkInShort}
            {dailyStatus && !dailyStatus.todayClaimed && <span className="sr-only"> {t.daily.claimNow}</span>}
          </span>
          <span
            role={dailyErrorMsg ? 'alert' : undefined}
            className={cn(
              'block text-xs sm:text-[0.84rem] mt-0.5 tabular-nums [overflow-wrap:anywhere]',
              dailyErrorMsg ? 'text-danger' : 'text-ink-2',
            )}
          >
            {checkInSubtext}
          </span>
        </span>
        <ChevronRight
          className="rb-daily-chevron w-4 h-4 shrink-0 ml-auto text-ink-2 group-hover:text-accent transition-colors"
          aria-hidden="true"
        />
      </button>

      {/* 2. Level / Progression */}
      <button
        type="button"
        onClick={() => setProgressOpen(true)}
        className="rb-daily-btn group focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
      >
        <Sparkles
          className="w-6 h-6 shrink-0 text-accent"
          strokeWidth={1.65}
          aria-hidden="true"
        />
        <span className="min-w-0">
          <span className="block text-[0.95rem] font-semibold text-ink group-hover:text-accent transition-colors leading-snug tabular-nums">
            {levelTitleText}
            {progress?.levelTitle && <span className="sr-only"> {progress.levelTitle}</span>}
          </span>
          <span
            role={progressError ? 'alert' : undefined}
            className={cn(
              'block text-xs sm:text-[0.84rem] mt-0.5 tabular-nums [overflow-wrap:anywhere]',
              progressError ? 'text-danger' : 'text-ink-2',
            )}
          >
            {progressSubtext}
          </span>
        </span>
        <ChevronRight
          className="rb-daily-chevron w-4 h-4 shrink-0 ml-auto text-ink-2 group-hover:text-accent transition-colors"
          aria-hidden="true"
        />
      </button>

      {/* 3. Daily Quests */}
      <button
        type="button"
        onClick={() => setQuestsOpen(true)}
        className="rb-daily-btn group focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
      >
        <ClipboardCheck
          className="w-6 h-6 shrink-0 text-accent"
          strokeWidth={1.65}
          aria-hidden="true"
        />
        <span className="min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[0.95rem] font-semibold text-ink group-hover:text-accent transition-colors leading-snug">
            <span>{t.daily.questShort}</span>
            {pendingQuests > 0 && (
              <span
                className="inline-block w-2 h-2 rounded-full bg-accent shrink-0"
                aria-hidden="true"
              />
            )}
          </span>
          <span
            role={dailyErrorMsg ? 'alert' : undefined}
            className={cn(
              'block text-xs sm:text-[0.84rem] mt-0.5 tabular-nums [overflow-wrap:anywhere]',
              dailyErrorMsg ? 'text-danger' : 'text-ink-2',
            )}
          >
            {questsSubtext}
          </span>
        </span>
        <ChevronRight
          className="rb-daily-chevron w-4 h-4 shrink-0 ml-auto text-ink-2 group-hover:text-accent transition-colors"
          aria-hidden="true"
        />
      </button>

      {/* Check-in modal (calendar + streak + claim) */}
      <DailyCheckInModal
        isOpen={checkInOpen}
        status={dailyStatus ?? EMPTY_STATUS}
        isLoading={dailyLoading}
        error={dailyErrorMsg}
        onClaim={handleClaim}
        onClose={() => setCheckInOpen(false)}
      />

      {/* Progression modal */}
      <Modal
        open={progressOpen}
        onClose={() => setProgressOpen(false)}
        title={t.daily.levelProgressTitle}
        size="md"
      >
        <ModalBody>
          {progressError ? (
            <p role="alert" className="text-sm text-danger py-4">
              {t.toast.loadFailed}
            </p>
          ) : (
            <ProgressPanel />
          )}
        </ModalBody>
        <ModalFooter>
          <Link
            to="/achievements"
            onClick={() => setProgressOpen(false)}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 text-sm font-medium text-accent hover:underline underline-offset-4"
          >
            {t.daily.viewProgress}
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </ModalFooter>
      </Modal>

      {/* Quests modal */}
      <Modal
        open={questsOpen}
        onClose={() => setQuestsOpen(false)}
        title={t.daily.todayQuests}
        size="md"
      >
        <ModalBody>
          <DailyQuestsWidget
            quests={quests}
            isLoading={dailyLoading}
            error={dailyErrorMsg}
            onClaim={handleQuestClaim}
          />
        </ModalBody>
      </Modal>
    </section>
  );
};

export default HubDailyStrip;
