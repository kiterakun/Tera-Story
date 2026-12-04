import { useState, type FC } from 'react';
import { Check, Flame } from 'lucide-react';
import { Spinner } from '../../design-system/Spinner';
import { Modal, ModalBody } from '../../design-system';
import type { DailyStatus, ClaimDailyResponse } from '../../services/dailyApi';
import { useTranslation } from '../../i18n';
import { StreakBadge } from './StreakBadge';

interface DailyCheckInModalProps {
  isOpen: boolean;
  status: DailyStatus;
  isLoading?: boolean;
  error?: string | null;
  onClaim: () => Promise<ClaimDailyResponse>;
  onClose: () => void;
}


export const DailyCheckInModal: FC<DailyCheckInModalProps> = ({
  isOpen,
  status,
  isLoading = false,
  error = null,
  onClaim,
  onClose,
}) => {
  const t = useTranslation();
  const [claiming, setClaiming] = useState(false);
  const [claimedResult, setClaimedResult] = useState<ClaimDailyResponse | null>(null);

  const handleClaim = async () => {
    setClaiming(true);
    try {
      const result = await onClaim();
      setClaimedResult(result);
    } catch {
      // The parent (HubDailyStrip) already surfaced the error via toast and
      // refreshed the status; swallow here so the rejection is not unhandled.
    } finally {
      setClaiming(false);
    }
  };

  // Current-month calendar (UTC, matching the backend's UTC date strings).
  // Guard: a partial error response can leave monthCheckIns undefined.
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth(); // 0-based
  const todayDate = now.getUTCDate();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay(); // 0=Sun
  const checkIns = new Set(status.monthCheckIns ?? []);
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthLabel = t.daily.monthTitle.replace('{month}', `${month + 1}/${year}`);

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title={t.daily.checkInTitle}
      size="md"
      className="max-w-md rounded-2xl animate-scale-in"
    >
      <ModalBody className="p-5">
        {/* Loading state */}
        {isLoading ? (
          <div className="space-y-4 animate-pulse">
            <div className="h-8 bg-surface rounded-lg w-1/3 mx-auto" />
            <div className="grid grid-cols-7 gap-2">
              {[...Array(7)].map((_, i) => (
                <div key={i} className="aspect-square bg-surface rounded-xl" />
              ))}
            </div>
          </div>
        ) : error ? (
          /* Error state */
          <div className="text-center py-6">
            <p className="text-danger text-sm">{error}</p>
            <button
              onClick={onClose}
              className="mt-3 px-4 py-2 text-sm text-ink-2 hover:text-ink-2 border border-line rounded-lg transition-colors"
            >
              {t.common.close}
            </button>
          </div>
        ) : (
          <>
            {/* Streak display */}
            <div className="flex items-center justify-center gap-3 mb-4">
              <StreakBadge streak={status.currentStreak} size="md" />
              <span className="text-xs text-ink-2">
                {t.daily.streakRecord.replace('{count}', String(status.longestStreak))}
              </span>
              {status.streakFreezesAvailable > 0 && (
                <span className="text-xs text-info">
                  {t.daily.streakFreezes.replace('{count}', String(status.streakFreezesAvailable))}
                </span>
              )}
            </div>

            {/* Current-month calendar */}
            <div className="mb-5">
              <p className="text-center text-sm font-semibold text-ink mb-2">{monthLabel}</p>
              <div className="grid grid-cols-7 gap-1.5">
                {t.daily.monthWeekdays.map((label, i) => (
                  <span key={`wd-${i}`} className="text-center text-[10px] text-muted font-medium">
                    {label}
                  </span>
                ))}
                {Array.from({ length: firstWeekday }).map((_, i) => (
                  <span key={`blank-${i}`} />
                ))}
                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const day = i + 1;
                  const dateStr = `${monthPrefix}-${String(day).padStart(2, '0')}`;
                  const isChecked = checkIns.has(dateStr);
                  const isToday = day === todayDate;
                  const isMissed = day < todayDate && !isChecked;

                  const cls = isChecked
                    ? 'bg-success-soft border border-success text-success'
                    : isToday
                      ? 'bg-rar-legendary/20 border-2 border-rar-legendary text-rar-legendary animate-[pulse_2s_ease-in-out_infinite]'
                      : isMissed
                        ? 'bg-danger-soft border border-danger text-danger'
                        : 'bg-surface border border-line text-muted';

                  return (
                    <div
                      key={dateStr}
                      className={`aspect-square w-full rounded-lg flex items-center justify-center text-xs font-semibold transition-colors ${cls}`}
                    >
                      {day}
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-center gap-4 mt-3 text-[10px] text-ink-2">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-success-soft border border-success" />
                  {t.daily.monthLegendChecked}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-danger-soft border border-danger" />
                  {t.daily.monthLegendMissed}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-rar-legendary/20 border border-rar-legendary" />
                  {t.daily.monthLegendToday}
                </span>
              </div>
            </div>

            {/* Claim button / claimed state */}
            {claimedResult ? (
              <div className="text-center space-y-2 animate-[fadeIn_0.5s_ease-out]">
                <div className="flex items-center justify-center gap-2">
                  <Check className="w-6 h-6 text-success" />
                  <span className="text-success font-semibold">{t.daily.claimed}</span>
                </div>
                <p className="text-sm text-ink-2">
                  +{claimedResult.xpEarned} XP
                  {claimedResult.bonus > 0 && (
                    <span className="text-rar-legendary ml-1">{t.daily.bonus.replace('{count}', String(claimedResult.bonus))}</span>
                  )}
                </p>
                <button
                  onClick={onClose}
                  className="mt-3 px-6 py-2 text-sm bg-surface text-ink-2 rounded-lg hover:bg-surface-2 transition-colors"
                >
                  {t.common.close}
                </button>
              </div>
            ) : status.todayClaimed ? (
              <div className="text-center py-3">
                <p className="text-sm font-medium text-success">
                  {t.daily.checkedInToday}
                </p>
              </div>
            ) : true ? (
              <div className="text-center">
                <button
                  onClick={handleClaim}
                  disabled={claiming}
                  className="w-full py-3 bg-rar-legendary text-accent-ink rounded-xl font-bold text-sm hover:bg-warning-soft transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {claiming ? (
                    <>
                      <Spinner size="sm" className="border-2 border-bg border-t-transparent rounded-full" />
                      {t.daily.claiming}
                    </>
                  ) : (
                    <>
                      <Flame className="w-4 h-4" />
                      {t.daily.claimNow}
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="text-center py-3">
                <p className="text-sm text-ink-2">
                  {t.daily.allClaimed}
                </p>
              </div>
            )}
          </>
        )}
      </ModalBody>
    </Modal>
  );
};