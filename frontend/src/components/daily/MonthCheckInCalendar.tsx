import type { FC } from 'react';
import { useTranslation } from '../../i18n';

interface MonthCheckInCalendarProps {
  /** UTC date strings (YYYY-MM-DD) the user has checked in this month. */
  monthCheckIns: string[];
  className?: string;
  showLegend?: boolean;
}

/**
 * Compact current-month check-in calendar (UTC, matching the backend's date
 * strings). Days are marked as checked (success), missed (danger — a past day
 * with no check-in), today (legendary ring), or upcoming (muted).
 */
export const MonthCheckInCalendar: FC<MonthCheckInCalendarProps> = ({
  monthCheckIns,
  className,
  showLegend = true,
}) => {
  const t = useTranslation();

  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth(); // 0-based
  const todayDate = now.getUTCDate();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay(); // 0=Sun
  const checkIns = new Set(monthCheckIns ?? []);
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthLabel = t.daily.monthTitle.replace('{month}', `${month + 1}/${year}`);

  return (
    <div className={className}>
      <p className="text-center text-xs font-semibold text-ink-2 mb-1.5">{monthLabel}</p>
      <div className="grid grid-cols-7 gap-1">
        {t.daily.monthWeekdays.map((label, i) => (
          <span key={`wd-${i}`} className="text-center text-[9px] text-muted font-medium">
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
            <span
              key={dateStr}
              className={`aspect-square w-full rounded-md flex items-center justify-center text-[10px] font-semibold transition-colors ${cls}`}
            >
              {day}
            </span>
          );
        })}
      </div>
      {showLegend && (
        <div className="flex items-center justify-center gap-3 mt-2 text-[9px] text-ink-2">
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
      )}
    </div>
  );
};

export default MonthCheckInCalendar;