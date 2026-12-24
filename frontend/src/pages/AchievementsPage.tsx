/**
 * /achievements — user-level achievement ledger.
 *
 * Clearly distinguishes four states (locked / in-progress / unlocked / hidden)
 * with both text and semantic tokens, never leaks hidden names or descriptions,
 * and shows honest server-recorded recent unlocks (BE-02).
 */

import { useCallback, useMemo, useState } from 'react';
import { Trophy, Lock, HelpCircle, CheckCircle2 } from 'lucide-react';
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
import { rarityText } from '../design-system/colors';
import type { AchievementWithProgress } from '../services/achievementApi';
import { useTranslation, useLanguage } from '../i18n';
import '../components/journal/journal.css';

const FILTER_TAB_BASE =
  'inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 py-2 text-xs font-medium transition-colors duration-fast ease-standard focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg';
const SELECT_CLASS =
  'min-h-[44px] rd-control border border-line bg-surface px-3.5 py-2 text-base text-ink focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg sm:text-sm';

function formatDate(iso: string, lang: string): string {
  try {
    return new Date(iso).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US');
  } catch {
    return iso.slice(0, 10);
  }
}

function displayProgress(
  unlocked: boolean,
  progress: number,
  threshold?: number,
): { current: number; percent: number } {
  if (unlocked) {
    return { current: threshold ? Math.max(progress, threshold) : progress, percent: 100 };
  }
  return { current: progress, percent: resolveProgressPercent(progress, threshold) };
}

/** Real 0–100 ARIA progressbar for in-progress and unlocked cards. */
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
      <div className="h-full rounded-full bg-accent transition-[width] duration-base ease-standard" style={{ width: `${percent}%` }} />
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
  const { current, percent } = displayProgress(state === 'unlocked', achievement.progress, threshold);
  const showBar = state === 'in-progress' || state === 'unlocked';

  const stateClass =
    state === 'unlocked'
      ? 'border-success/40 bg-surface'
      : state === 'in-progress'
        ? 'border-accent/40 bg-surface'
        : 'border-dashed border-line bg-surface/65';
  const iconClass =
    state === 'unlocked'
      ? 'bg-success-soft text-success'
      : state === 'in-progress'
        ? 'bg-accent-soft text-accent'
        : 'bg-surface-2 text-ink-2';

  return (
    <Card
      variant="interactive"
      onClick={onOpen}
      aria-label={state === 'hidden' ? t.achievements.hidden : `${t.achievements.viewAchievement} — ${name}`}
      className={`rd-card flex h-full items-start gap-3.5 p-4 sm:p-5 ${stateClass}`}
    >
      <span className={`shrink-0 rd-control p-2.5 ${iconClass}`}>
        {state === 'hidden' ? (
          <HelpCircle size={19} aria-hidden="true" />
        ) : state === 'locked' ? (
          <Lock size={19} aria-hidden="true" />
        ) : (
          <Trophy size={19} aria-hidden="true" />
        )}
      </span>

      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-start justify-between gap-2">
          <span
            className={`font-display text-base font-medium leading-snug ${
              state === 'hidden' ? 'italic text-ink-2' : 'text-ink'
            }`}
          >
            {state === 'hidden' ? t.achievements.hidden : name}
          </span>
          {achievement.xpReward > 0 && (
            <span className={`shrink-0 text-xs font-semibold uppercase tracking-wider tabular-nums ${rarityText(achievement.rarity)}`}>
              {t.achievements.xpReward.replace('{count}', String(achievement.xpReward))}
            </span>
          )}
        </span>

        {state !== 'hidden' && description && (
          <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-narration">
            {description}
          </span>
        )}

        {showBar && threshold ? (
          <span className="mt-3 block">
            <AchievementBar
              percent={percent}
              label={t.achievements.progressNow
                .replace('{current}', String(current))
                .replace('{target}', String(threshold))
                .replace('{percent}', String(percent))}
            />
            <span className="mt-1.5 flex items-center justify-between gap-2 text-xs text-ink-2 tabular-nums">
              <span>
                {t.achievements.inProgressHint
                  .replace('{current}', String(current))
                  .replace('{target}', String(threshold))}
              </span>
              {state === 'unlocked' && (
                <CheckCircle2 size={13} className="shrink-0 text-success" aria-hidden="true" />
              )}
            </span>
          </span>
        ) : (
          <span className="mt-3 flex items-center gap-1.5 text-xs text-ink-2 tabular-nums">
            {state === 'hidden' ? (
              t.achievements.hidden
            ) : state === 'unlocked' && achievement.unlockedAt ? (
              <>
                <CheckCircle2 size={13} className="shrink-0 text-success" aria-hidden="true" />
                <span>
                  {t.achievements.unlockedDetail.replace('{date}', formatDate(achievement.unlockedAt, lang))}
                </span>
              </>
            ) : (
              <>
                <Lock size={12} className="shrink-0" aria-hidden="true" />
                <span>{t.achievements.lockedHint}</span>
              </>
            )}
          </span>
        )}
      </span>
    </Card>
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
  const selectedState = selected ? resolveLockState(selected) : null;
  const selectedHidden = selectedState === 'hidden';
  const selectedProgress = selected
    ? displayProgress(selected.unlocked, selected.progress, selected.unlockCriteria?.threshold)
    : null;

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
      <div className="mx-auto max-w-[1232px] px-4 py-12 sm:px-6 lg:px-8">
        <Card variant="panel" className="mx-auto max-w-md rd-card py-14 text-center">
          <p className="font-display text-xl text-ink">{t.errors.somethingWentWrong}</p>
          {error && <p className="mt-2 text-sm text-ink-2">{error}</p>}
          <Button variant="primary" size="md" onClick={refetch} className="mt-6">
            {t.achievements.retry}
          </Button>
        </Card>
      </div>
    );
  }

  const recentRows = recent.filter((r) => r.name);

  return (
    <div className="mx-auto max-w-[1232px] px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <header className="mb-8 border-b border-line pb-7">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent tabular-nums">
          {t.achievements.eyebrow
            .replace('{count}', String(stats?.total ?? achievements.length))
            .replace('{categories}', String(categoryCount))}
        </p>
        <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-ink sm:text-5xl">
          {t.achievements.title}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-narration sm:text-base">
          {t.achievements.subtitle}
        </p>

        {stats && (
          <div className="mt-5 max-w-md">
            <p className="text-sm font-medium text-ink-2 tabular-nums">
              {t.achievements.unlockedLabel
                .replace('{unlocked}', String(stats.unlocked))
                .replace('{total}', String(stats.total))
                .replace('{percent}', String(stats.percentComplete))}
            </p>
            <div
              aria-hidden="true"
              className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-2 ring-1 ring-inset ring-line"
            >
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-base ease-standard"
                style={{ width: `${Math.min(100, Math.max(0, stats.percentComplete))}%` }}
              />
            </div>
          </div>
        )}
      </header>

      {/* Recent unlocks — honest server-recorded ledger (BE-02), hidden while
          the main list is loading so there is only one loading spinner. */}
      {phase !== 'loading' && (
        <Card variant="quiet" className="mb-8 rd-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-medium text-ink">
              {t.achievements.recentTitle}
            </h2>
            {recentLoading && <Spinner size="sm" label={t.achievements.recentTitle} />}
          </div>
          {recentRows.length === 0 ? (
            <p className="mt-2.5 text-xs text-ink-2">{t.achievements.recentEmpty}</p>
          ) : (
            <ul className="mt-3 flex flex-wrap items-center gap-2.5">
              {recentRows.map((row, i) => (
                <li key={row.key ?? `recent-${i}`} className="inline-flex items-center gap-1.5">
                  <Badge
                    variant="rarity"
                    rarity={row.rarity ?? 'common'}
                    shape="pill"
                    size="md"
                    icon={<Trophy size={12} aria-hidden="true" />}
                  >
                    {resolveLocalizedText(row.name ?? undefined, lang)}
                  </Badge>
                  {row.unlockedAt && (
                    <span className="text-xs text-ink-2 tabular-nums">
                      · {formatDate(row.unlockedAt, lang)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-ink-2">{t.achievements.recentNote}</p>
        </Card>
      )}

      {/* Filters — category tabs + status selector */}
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label={t.achievements.filterLabel}
        >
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
                className={`${FILTER_TAB_BASE} ${
                  selectedTab
                    ? 'border-accent bg-accent-soft text-accent'
                    : 'border-line bg-surface text-ink-2 hover:border-ink-2 hover:text-ink'
                }`}
              >
                {labelKey}
              </button>
            );
          })}
        </div>

        <label className="inline-flex min-h-[44px] items-center gap-1.5 text-xs text-ink-2">
          <span className="sr-only">{t.achievements.statusLabel}</span>
          <select
            value={filters.status ?? 'all'}
            onChange={(e) => setStatus(e.target.value)}
            aria-label={t.achievements.statusLabel}
            className={SELECT_CLASS}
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
        <Card variant="quiet" className="rd-card py-16 text-center">
          <Trophy className="mx-auto h-10 w-10 text-ink-2" aria-hidden="true" />
          <p className="mt-4 font-display text-xl text-ink">{t.achievements.empty}</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-2">{t.achievements.emptyHint}</p>
        </Card>
      )}

      {phase === 'ready' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {achievements.map((ach) => (
            <AchievementCard
              key={achievementId(ach)}
              achievement={ach}
              onOpen={() => setSelectedKey(achievementId(ach))}
            />
          ))}
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelectedKey(null)}
        title={
          selected
            ? selectedHidden
              ? t.achievements.hidden
              : resolveLocalizedText(selected.name, lang)
            : ''
        }
        description={
          selected
            ? selectedHidden
              ? t.achievements.hidden
              : resolveLocalizedText(selected.description, lang)
            : ''
        }
        size="md"
      >
        <ModalBody>
          {selected && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="rarity" rarity={selected.rarity} shape="pill" size="md">
                  {t.rarity[selected.rarity as Exclude<keyof typeof t.rarity, 'rarity'>] ?? t.achievements.rarityUnknown}
                </Badge>
                <Badge variant="rarity" rarity="common" shape="square" size="md" className="bg-surface-2 text-ink-2">
                  {t.achievements.categories[selected.category as AchievementCategory] ??
                    selected.category ??
                    t.achievements.rarityUnknown}
                </Badge>
                {selected.xpReward > 0 && (
                  <span className="text-xs font-semibold text-accent tabular-nums">
                    {t.achievements.xpReward.replace('{count}', String(selected.xpReward))}
                  </span>
                )}
              </div>

              <p className="font-read text-base leading-relaxed text-narration">
                {selectedHidden
                  ? t.achievements.hidden
                  : resolveLocalizedText(selected.description, lang)}
              </p>

              {!selectedHidden && selected.unlockCriteria?.threshold ? (
                <div>
                  <AchievementBar
                    percent={selectedProgress?.percent ?? 0}
                    label={t.achievements.progressNow
                      .replace('{current}', String(selectedProgress?.current ?? selected.progress))
                      .replace('{target}', String(selected.unlockCriteria.threshold))
                      .replace('{percent}', String(selectedProgress?.percent ?? 0))}
                  />
                  <p className="mt-1.5 text-xs text-ink-2 tabular-nums">
                    {t.achievements.inProgressHint
                      .replace('{current}', String(selectedProgress?.current ?? selected.progress))
                      .replace('{target}', String(selected.unlockCriteria.threshold))}
                  </p>
                </div>
              ) : null}

              {selected.unlocked && selected.unlockedAt && (
                <p className="border-t border-line pt-3 text-xs text-ink-2 tabular-nums">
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
