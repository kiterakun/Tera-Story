/**
 * ReaderContextDock — the right-hand rail of the Reader.
 *
 * DESIGN.md §3.1 "Reader: 3 cột (rail chương 200 / prose 720 /
 * ContextDock 300) ở 1440". The dock shows *playthrough-scoped* state
 * that only exists while this playthrough is open:
 *
 *   - protagonist + pool stats (HP/MP …)
 *   - NPC / inventory / ability counts (deep lists live in GamePanel)
 *   - Echo chip (delayed consequences, BE-04 arc-based markers)
 *   - Whisper entry (only after `playthrough.lastActiveAt`)
 *
 * Everything reads `playthroughId` from `useParams` — never from a
 * store — so a stale store value can never unlock another playthrough's
 * data (RISK_REGISTER FE-05/FE-06). Focus mode collapses the dock
 * (DESIGN.md §3.1) but never hides the ContextBar.
 */

import { Link, useParams } from 'react-router-dom';
import { Landmark, Radio, Sparkles, Swords, Users } from 'lucide-react';
import { useEchoes, type EchoItem } from '../../hooks/useEchoes';
import { useWhispers } from '../../hooks/useWhispers';
import type { Character, Item, SpecialItem } from '../../types';
import { DynamicStatList } from '../DynamicStatDisplay';
import { Badge, cn } from '../../design-system';
import { useTranslation } from '../../i18n';

/** Pools we surface on the dock. Order is display order. */
const POOL_KEYS = ['HP', 'MP', 'Stamina'] as const;

function poolStats(character: Character) {
  return (character.dynamicStats ?? []).filter(
    (s) => s.t === 'pool' && (POOL_KEYS as readonly string[]).includes(s.k),
  );
}

export interface ReaderContextDockProps {
  protagonist: Character | null;
  npcs: Character[];
  items: Item[];
  specialItems: SpecialItem[];
  /** Whether the playthrough has been away (unlocks whispers). */
  hasLastActiveAt?: boolean;
  /** Called when the user opens the full Echo list. */
  onOpenEchoes?: () => void;
  /** Called when the user opens the whispers modal. */
  onOpenWhispers?: () => void;
  /** Collapsed by focus mode; the ContextBar stays visible regardless. */
  collapsed?: boolean;
  /** Owning world id — lets the dock link back to the world workspace. */
  worldId?: string | null;
  /**
   * Echo timing anchor — backend compares against
   * `playthrough.currentArcIndex` (BE-04), so pass the fetched value.
   */
  currentChapterIndex?: number;
  className?: string;
}

/**
 * Delayed-consequence ("echo") timing.
 *
 * BE-04: `/echoes/upcoming` counts chapters against
 * `playthrough.currentArcIndex`, not against the chapter list, so the
 * chip reuses the same anchor. When the echo is due we show the
 * localised "now" string instead of "in 0 ch".
 */
function echoCountdown(echo: EchoItem, currentChapterIndex: number, template: string, now: string): string {
  const delta = echo.targetChapterIndex - currentChapterIndex;
  if (delta <= 0) return now;
  return template.replace('{count}', String(delta));
}

export function ReaderContextDock({
  protagonist,
  npcs,
  items,
  specialItems,
  hasLastActiveAt = false,
  onOpenEchoes,
  onOpenWhispers,
  collapsed = false,
  worldId = null,
  /**
   * Echo anchor. Backend `/echoes/upcoming` compares against
   * `playthrough.currentArcIndex` (BE-04), so the dock takes the same
   * anchor from the fetched playthrough rather than from the URL.
   */
  currentChapterIndex = 0,
  className,
}: ReaderContextDockProps) {
  const { playthroughId } = useParams<{ playthroughId: string }>();
  const t = useTranslation();

  // Hooks must run regardless: the dock is only mounted inside a playthrough,
  // but keeping the calls unconditional keeps the order stable.
  const { echoes: allEchoes, pendingEchoes } = useEchoes(playthroughId);
  const { data: whispers } = useWhispers(playthroughId);

  const activeEchoes = [...allEchoes, ...pendingEchoes].filter(
    (echo) => echo.status !== 'resolved',
  );
  const nextEcho = activeEchoes
    .slice()
    .sort((a, b) => a.targetChapterIndex - b.targetChapterIndex)[0];
  const unreadWhispers = whispers?.hasNew ? (whispers.whispers?.length ?? 0) : 0;

  if (!playthroughId) return null;

  const dockLabel = t.context?.playthroughTools ?? 'Playthrough tools';
  const pools = protagonist ? poolStats(protagonist) : [];

  return (
    <aside
      aria-label={dockLabel}
      data-testid="reader-context-dock"
      className={cn(
        'hidden xl:flex flex-col w-72 shrink-0 border-l border-line bg-surface-2/40',
        className,
      )}
    >
      {/* Protagonist + pools */}
      <section aria-labelledby="dock-protagonist" className="p-4 border-b border-line">
        <h3
          id="dock-protagonist"
          className="font-display text-xs uppercase tracking-wider text-ink-2 mb-3"
        >
          {t.storyReader.rpgPanel}
        </h3>
        {protagonist ? (
          <>
            <div className="flex items-center gap-2 mb-3">
              <span className="text-sm font-medium text-ink truncate">{protagonist.name}</span>
              <Badge variant="status" status="active" size="sm">
                {t.characterPanel.protagonist}
              </Badge>
            </div>
            {pools.length > 0 ? (
              <DynamicStatList stats={pools} compact />
            ) : (
              <p className="text-xs text-ink-2 italic">{t.characterPanel.noCharacters}</p>
            )}
          </>
        ) : (
          <p className="text-xs text-ink-2 italic">{t.characterPanel.noCharacters}</p>
        )}
      </section>

      {/* Roster counts — deep views live in GamePanel */}
      <section aria-labelledby="dock-roster" className="p-4 border-b border-line space-y-2">
        <h3 id="dock-roster" className="font-display text-xs uppercase tracking-wider text-ink-2">
          {t.characterPanel.storyCharacters}
        </h3>
        <ul className="space-y-1.5">
          <li>
            <Link
              to={worldId ? `/worlds/${worldId}` : '/worlds'}
              className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-sm text-ink-2 hover:text-ink hover:bg-surface transition-colors duration-fast focus:outline-none focus-visible:ring-2 focus-visible:ring-accent min-h-[44px]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {t.context.backToWorld ?? 'Back to world'}
              </span>
            </Link>
          </li>
          <li className="flex items-center justify-between text-sm">
            <span className="inline-flex items-center gap-1.5 text-ink-2">
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              {t.context.characters}
            </span>
            <span className="text-ink tabular-nums">{npcs.length}</span>
          </li>
          <li className="flex items-center justify-between text-sm">
            <span className="inline-flex items-center gap-1.5 text-ink-2">
              <Swords className="w-3.5 h-3.5" aria-hidden="true" />
              {t.context.tools}
            </span>
            <span className="text-ink tabular-nums">
              {items.length + specialItems.length}
            </span>
          </li>
        </ul>
      </section>

      {/* Echo chip — BE-04 arc marker */}
      <section aria-labelledby="dock-echo" className="p-4 border-b border-line">
        <h3 id="dock-echo" className="font-display text-xs uppercase tracking-wider text-ink-2 mb-2">
          {t.echoes.indicatorTitle}
        </h3>
        {nextEcho ? (
          <button
            type="button"
            onClick={onOpenEchoes}
            className="w-full text-left rounded-xl border border-line bg-surface p-3 hover:border-accent/40 transition-colors duration-fast focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span className="flex items-start gap-2">
              <Radio className="w-3.5 h-3.5 mt-0.5 shrink-0 text-accent" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block text-xs text-ink line-clamp-2">{nextEcho.description}</span>
                <span className="block text-[10px] text-ink-2 mt-1">
                  {echoCountdown(nextEcho, currentChapterIndex, t.echoes.inChapters, t.echoes.now)}
                </span>
              </span>
            </span>
          </button>
        ) : (
          <p className="text-xs text-ink-2 italic">{t.echoes.empty}</p>
        )}
      </section>

      {/* Whisper entry — only when the playthrough has been away */}
      <section aria-labelledby="dock-whispers" className="p-4 mt-auto">
        <h3
          id="dock-whispers"
          className="font-display text-xs uppercase tracking-wider text-ink-2 mb-2"
        >
          {t.whispers.title}
        </h3>
        {hasLastActiveAt ? (
          <button
            type="button"
            onClick={onOpenWhispers}
            className="w-full inline-flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink hover:border-accent/40 transition-colors duration-fast focus:outline-none focus-visible:ring-2 focus-visible:ring-accent min-h-[44px]"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 shrink-0 text-accent" aria-hidden="true" />
              <span className="truncate">{t.whispers.continue}</span>
            </span>
            {unreadWhispers > 0 && (
              <span className="ml-auto inline-flex min-w-[20px] items-center justify-center rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-accent-ink tabular-nums">
                  {unreadWhispers}
                </span>
            )}
          </button>
        ) : (
          <p className="text-xs text-ink-2 italic">
            <Link
              to={`/play/${playthroughId}`}
              className="underline decoration-dotted hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
            >
              {t.whispers.empty}
            </Link>
          </p>
        )}
      </section>

      {collapsed && <span className="sr-only">Focus mode — dock collapsed</span>}
    </aside>
  );
}

export default ReaderContextDock;