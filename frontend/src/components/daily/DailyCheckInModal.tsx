import { useState, type FC } from 'react';
import { Check, Gift, Flame } from 'lucide-react';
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
    } finally {
      setClaiming(false);
    }
  };

  // Find today's index (0-6) — use first false as "today" if not claimed.
  // Guard: a partial error response can leave the array undefined, and the
  // week grid below maps over it index-by-index.
  const week = status.weekProgress ?? [];
  const todayIndex = week.findIndex((claimed) => !claimed);
  const todayDay = todayIndex >= 0 ? todayIndex : -1;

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

            {/* 7-day grid */}
            <div className="grid grid-cols-7 gap-2 mb-5">
              {t.daily.dayLabels.map((label, i) => {
                const isPast = week[i];
                const isToday = i === todayDay;

                return (
                  <div key={i} className="flex flex-col items-center gap-1">
                    <span className="text-[10px] text-muted font-medium">{label}</span>
                    <div
                      className={`aspect-square w-full rounded-xl flex items-center justify-center text-sm font-bold transition-colors ${
                        isPast
                          ? 'bg-success-soft border border-success text-success'
                          : isToday
                            ? 'bg-rar-legendary/20 border-2 border-rar-legendary text-rar-legendary animate-[pulse_2s_ease-in-out_infinite]'
                            : 'bg-surface border border-line text-muted'
                      }`}
                    >
                      {isPast ? (
                        <Check className="w-4 h-4" />
                      ) : isToday ? (
                        <span className="text-xs">{todayDay + 1}</span>
                      ) : (
                        <Gift className="w-4 h-4 opacity-50" />
                      )}
                    </div>
                  </div>
                );
              })}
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
            ) : todayDay >= 0 ? (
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