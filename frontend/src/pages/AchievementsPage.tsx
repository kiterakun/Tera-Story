/**
 * /achievements — user-level achievement collection.
 *
 * Locked / in-progress / unlocked / hidden are four DIFFERENT states and
 * the page says which one each card is in (W4-S04 must-do). The unlock
 * bar is a real `role="progressbar"` (rendered by the XPBar-shaped
 * `AchievementBar` below, not a decorative div), and every bar reads
 * "current of target" so a locked card never renders "0/undefined".
 *
 * BE-02 fallback: the user-level SSE channel does not reliably reach the
 * browser, so instead of pretending to be live the page shows the last
 * unlocks from `GET /achievements/recent` and says plainly that it is the
 * latest the server has recorded.
 */

import { useCallback, useMemo, useState } from 'react';
import { Trophy, Lock, HelpCircle } from 'lucide-react';
import { useAchievements } from '../hooks/useAchievements';
import { useRecentAchievements } from '../hooks/useRecentAchievements';
import {
  resolveAchievementPhase,
  resolveLockState,
  resolveProgressPercent,
  resolveLocalizedText,
  isCategoryActive,
  achievementId,
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_STATUSES,
  type AchievementStatus,
  type AchievementCategory,
} from '../components/progression/achievements.contract';
import {
  Badge,
  Button,
  Card,
  Modal,
  ModalBody,
  ModalFooter,
  Spinner,
} from '../design-system';
import { rarityTextBorder, rarityText } from '../design-system/colors';
import type { AchievementWithProgress } from '../services/achievementApi';
import { useTranslation, useLanguage } from '../i18n';

function formatDate(iso: string, lang: string): string {
  try {
    return new Date(iso).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US');
  } catch {
    return iso.slice(0, 10);
  }
}

/** The unlock bar — a real progressbar, not a decorative fill. */
function AchievementBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2 ring-1 ring-inset ring-line"
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
    </div>
  );
}

function AchievementCard({
  achievement,
  onOpen,
}: {
  achievement: AchievementWithProgress;
  onOpen: () => void;
}) {
  const t = useTranslation();
  const lang = useLanguage();
  const state = resolveLockState(achievement);
  const name = resolveLocalizedText(achievement.name, lang);
  const description = resolveLocalizedText(achievement.description, lang);
  const threshold = achievement.unlockCriteria?.threshold;
  const percent = resolveProgressPercent(achievement.progress, threshold);
  const showBar = state === 'in-progress' || state === 'unlocked';

  const rarityStyle = rarityText(achievement.rarity);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={state === 'hidden' ? t.achievements.hidden : `${t.achievements.viewAchievement} — ${name}`}
      className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${
        state === 'unlocked'
          ? 'border-line bg-surface hover:bg-surface-2'
          : state === 'in-progress'
            ? 'border-line bg-surface hover:bg-surface-2'
            : 'border-dashed border-line bg-surface-2/40'
      }`}
    >
      <span
        className={`shrink-0 rounded-lg p-2 ${
          state === 'unlocked' ? 'bg-accent/10 text-accent' : 'bg-surface-2 text-ink-2'
        }`}
      >
        {state === 'hidden' ? (
          <HelpCircle size={20} aria-hidden="true" />
        ) : state === 'locked' ? (
          <Lock size={20} aria-hidden="true" />
        ) : (
          <Trophy size={20} aria-hidden="true" />
        )}
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span
            className={`text-sm font-semibold ${
              state === 'hidden' ? 'text-ink-2 italic' : 'text-ink'
            }`}
          >
            {state === 'hidden' ? t.achievements.hidden : name}
          </span>
          {achievement.xpReward > 0 && (
            <span className={`shrink-0 text-[10px] font-semibold uppercase tracking-wider ${rarityStyle}`}>
              {t.achievements.xpReward.replace('{count}', String(achievement.xpReward))}
            </span>
          )}
        </span>

        {state !== 'hidden' && description && (
          <span className="mt-0.5 line-clamp-2 block text-xs text-narration">{description}</span>
        )}

        {showBar && threshold ? (
          <span className="mt-2 block">
            <AchievementBar
              percent={percent}
              label={t.achievements.progressNow
                .replace('{current}', String(achievement.progress))
                .replace('{target}', String(threshold))
                .replace('{percent}', String(percent))}
            />
            <span className="mt-1 block text-[10px] text-ink-2">
              {t.achievements.inProgressHint
                .replace('{current}', String(achievement.progress))
                .replace('{target}', String(threshold))}
            </span>
          </span>
        ) : (
          <span className="mt-2 flex items-center gap-1 text-[10px] text-ink-2">
            {state === 'hidden' ? (
              t.achievements.hidden
            ) : state === 'unlocked' && achievement.unlockedAt ? (
              t.achievements.unlockedDetail.replace('{date}', formatDate(achievement.unlockedAt, lang))
            ) : (
              <>
                <Lock size={11} aria-hidden="true" />
                {t.achievements.lockedHint}
              </>
            )}
          </span>
        )}
      </span>
    </button>
  );
}

export default function AchievementsPage() {
  const t = useTranslation();
  const lang = useLanguage();
  const [filters, setFilters] = useState<{ category?: string; status?: string }>({});
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const { achievements, stats, isLoading, error, refetch } = useAchievements(filters);
  const { recent, isLoading: recentLoading } = useRecentAchievements();

  const phase = resolveAchievementPhase(isLoading, error, achievements.length);
  const categoryCount = ACHIEVEMENT_CATEGORIES.length;

  const selected = useMemo(
    () => achievements.find((a) => achievementId(a) === selectedKey) ?? null,
    [achievements, selectedKey],
  );

  const setCategory = useCallback(
    (category: string) => setFilters((f) => ({ ...f, category: category === 'all' ? undefined : category })),
    [],
  );
  const setStatus = useCallback(
    (status: string) =>
      setFilters((f) => ({ ...f, status: status === 'all' ? undefined : status })),
    [],
  );

  if (phase === 'error') {
    return (
      <div className="p-4 md:p-6">
        <div className="mx-auto max-w-md py-20 text-center">
          <p className="text-sm text-ink-2">{error}</p>
          <Button variant="primary" size="md" onClick={refetch} className="mt-4">
            {t.achievements.retry}
          </Button>
        </div>
      </div>
    );
  }

  const recentRows = recent.filter((r) => r.name);

  return (
    <div className="p-4 md:p-6">
      <header className="mb-6">
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-ink-2">
          {t.achievements.eyebrow
            .replace('{count}', String(stats?.total ?? achievements.length))
            .replace('{categories}', String(categoryCount))}
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-ink">{t.achievements.title}</h1>
        <p className="mt-1 text-sm text-narration">{t.achievements.subtitle}</p>
        {stats && (
          <p className="mt-1 text-sm text-ink-2">
            {t.achievements.unlockedLabel
              .replace('{unlocked}', String(stats.unlocked))
              .replace('{total}', String(stats.total))
              .replace('{percent}', String(stats.percentComplete))}
          </p>
        )}
      </header>

      {/* Recent unlocks — the honest fallback while the user SSE channel
          cannot reach this page (BE-02). No fake live indicator. Hidden
          while the main list is still loading so the page has exactly one
          loading indicator. */}
      {phase !== 'loading' && (
      <Card variant="panel" className="mb-6 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">{t.achievements.recentTitle}</h2>
          {recentLoading && <Spinner size="sm" label={t.achievements.recentTitle} />}
        </div>
        {recentRows.length === 0 ? (
          <p className="mt-2 text-xs text-ink-2">{t.achievements.recentEmpty}</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-2">
            {recentRows.map((row, i) => (
              <li
                key={row.key ?? `recent-${i}`}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${rarityTextBorder(row.rarity ?? 'common')}`}
              >
                <Trophy size={12} aria-hidden="true" />
                {resolveLocalizedText(row.name ?? undefined, lang)}
                {row.unlockedAt && (
                  <span className="text-ink-2">· {formatDate(row.unlockedAt, lang)}</span>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[11px] text-ink-2">{t.achievements.recentNote}</p>
      </Card>
      )}

      {/* Filters — group tabs (Design/achievements.html) + status select */}
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label={t.achievements.filterLabel}>
          {(['all', ...ACHIEVEMENT_CATEGORIES] as string[]).map((cat) => {
            const selectedTab = isCategoryActive(filters.category, cat);
            const labelKey =
              cat === 'all'
                ? t.achievements.all
                : t.achievements.categories[cat as AchievementCategory] ?? t.achievements.rarityUnknown;
            return (
              <button
                key={cat}
                role="tab"
                type="button"
                aria-selected={selectedTab}
                onClick={() => setCategory(cat)}
                className={`min-h-[36px] rounded-full border px-3 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  selectedTab
                    ? 'border-accent/50 bg-accent/10 text-accent'
                    : 'border-line bg-surface text-ink-2 hover:bg-surface-2'
                }`}
              >
                {labelKey}
              </button>
            );
          })}
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs text-ink-2 md:ml-auto">
          <span className="sr-only">{t.achievements.statusLabel}</span>
          <select
            value={filters.status ?? 'all'}
            onChange={(e) => setStatus(e.target.value)}
            aria-label={t.achievements.statusLabel}
            className="h-9 rounded-lg border border-line bg-surface px-2 text-sm text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {ACHIEVEMENT_STATUSES.map((s: AchievementStatus) => (
              <option key={s} value={s}>
                {s === 'all'
                  ? t.achievements.statusAll
                  : s === 'unlocked'
                    ? t.achievements.unlocked
                    : s === 'locked'
                      ? t.achievements.locked
                      : t.achievements.inProgress}
              </option>
            ))}
          </select>
        </label>
      </div>

      {phase === 'loading' && (
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" label={t.achievements.title} />
        </div>
      )}

      {phase === 'empty' && (
        <Card variant="panel" className="py-16 text-center">
          <Trophy className="mx-auto h-10 w-10 text-ink-2" aria-hidden="true" />
          <p className="mt-4 font-read text-lg text-ink">{t.achievements.empty}</p>
          <p className="mt-1 text-sm text-ink-2">{t.achievements.emptyHint}</p>
        </Card>
      )}

      {phase === 'ready' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {achievements.map((ach) => (
            <AchievementCard key={achievementId(ach)} achievement={ach} onOpen={() => setSelectedKey(achievementId(ach))} />
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelectedKey(null)}
        title={selected ? resolveLocalizedText(selected.name, lang) : ''}
        description={selected ? resolveLocalizedText(selected.description, lang) : ''}
        size="md"
      >
        <ModalBody>
          {selected && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="rarity" rarity={selected.rarity} shape="pill">
                  {t.rarity[selected.rarity as Exclude<keyof typeof t.rarity, 'rarity'>] ?? t.achievements.rarityUnknown}
                </Badge>
                <Badge variant="rarity" rarity="common" shape="square" className="bg-surface-2 text-ink-2">
                  {t.achievements.categories[selected.category as AchievementCategory] ??
                    selected.category ??
                    t.achievements.rarityUnknown}
                </Badge>
                {selected.xpReward > 0 && (
                  <span className="text-xs font-semibold text-accent">
                    {t.achievements.xpReward.replace('{count}', String(selected.xpReward))}
                  </span>
                )}
              </div>

              <p className="font-read text-sm leading-relaxed text-narration">
                {resolveLocalizedText(selected.description, lang)}
              </p>

              {selected.unlockCriteria?.threshold ? (
                <AchievementBar
                  percent={resolveProgressPercent(selected.progress, selected.unlockCriteria.threshold)}
                  label={t.achievements.progressNow
                    .replace('{current}', String(selected.progress))
                    .replace('{target}', String(selected.unlockCriteria.threshold))
                    .replace('{percent}', String(resolveProgressPercent(selected.progress, selected.unlockCriteria.threshold)))}
                />
              ) : null}

              {selected.unlocked && selected.unlockedAt && (
                <p className="text-xs text-ink-2">
                  {t.achievements.unlockedAt.replace('{date}', formatDate(selected.unlockedAt, lang))}
                </p>
              )}
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" size="sm" onClick={() => setSelectedKey(null)}>
            {t.achievements.close}
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  );
}