/**
 * /gallery — user-level story card collection.
 *
 * Cards come from EVERY playthrough the user has played (the backend
 * endpoint is per-user, not per-playthrough). The page says so explicitly
 * (W4-S03 must-do) so nobody reads the grid as "one run's gallery".
 *
 * Structure follows Design/gallery.html: eyebrow + h1, a rarity tab strip,
 * then the card grid. Cards use a cover-image frame + caption hierarchy
 * (21st.dev bento-grid / item-02, structure only) with a token-only hover
 * lift. The lightbox is the accessible `Modal` primitive (focus trap, ESC,
 * scrim, focus restore) instead of a hand-rolled overlay, and images degrade
 * gracefully — a broken url, a missing url and a missing thumbnail each
 * fall back to a labelled stand-in frame that says it failed visibly.
 *
 * Share is minted per-playthrough through the v1 share token endpoint
 * and produces a `/share/:token` link — the only public route that
 * exists. The legacy gallery endpoint returns a card UUID, not a v1 token,
 * so it must never be used for the public share route (FE-04).
 */

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Image as ImageIcon,
  Search,
  Share2,
  Download,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useGallery } from '../hooks/useGallery';
import { resolveGalleryPhase, hasActiveFilter, filterByKeyword } from '../components/gallery/gallery.contract';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import {
  Spinner,
  Card,
  Badge,
  Button,
  Input,
  Modal,
  ModalBody,
  ModalFooter,
} from '../design-system';
import { createShareToken } from '../services/shareApi';
import type { StoryCard } from '../services/galleryApi';
import { rarityBorderBg, rarityText } from '../design-system/colors';
import { useTranslation, useLanguage } from '../i18n';
import { showSuccess, showError } from '../lib/toast';

const RARITIES = ['all', 'common', 'uncommon', 'rare', 'epic'] as const;
type Rarity = (typeof RARITIES)[number];

type Sort = 'newest' | 'rarity';

/** Shared filter-bar contract — the same pill + field shapes on every page. */
const FILTER_TAB_BASE =
  'inline-flex min-h-[44px] items-center justify-center rounded-full border px-3 py-2 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg';
const SELECT_CLASS =
  'min-h-[44px] rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink focus:border-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg';

function formatDate(iso: string, lang: string): string {
  try {
    return new Date(iso).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US');
  } catch {
    return iso.slice(0, 10);
  }
}

/**
 * Stand-in art for a card whose illustration is missing or failed.
 * `alt` stays in sync with the i18n label, and the icon is decorative.
 * A failed load keeps the `brokenLabel` visible on the frame — never
 * sr-only — so the failure is an affordance, not a silent swap.
 */
function CardArt({
  url,
  alt,
  variantLabel,
  brokenLabel,
  className = '',
}: {
  url: string | undefined;
  alt: string;
  variantLabel: string;
  brokenLabel: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(url) && !failed;

  return (
    <div className={`relative flex items-center justify-center overflow-hidden bg-surface-2 ${className}`}>
      {showImage ? (
        <img
          src={url}
          alt={alt}
          className="h-full w-full object-cover"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="flex flex-col items-center gap-2 p-6 text-center text-ink-2">
          <ImageIcon size={40} aria-hidden="true" />
          <span className="text-sm font-medium text-ink">{variantLabel}</span>
        </div>
      )}
      {failed && (
        <span
          role="status"
          className="absolute bottom-2 left-2 inline-flex max-w-[calc(100%-1rem)] items-center gap-1 rounded-full border border-line bg-surface px-2 py-1 text-xs text-ink-2"
        >
          <ImageIcon size={12} aria-hidden="true" />
          <span className="truncate">{brokenLabel}</span>
        </span>
      )}
    </div>
  );
}

/** One empty-collection card, reused by both "truly empty" render paths. */
function GalleryEmptyState({
  icon: Icon,
  title,
  hint,
  action,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  action?: ReactNode;
}) {
  return (
    <Card variant="panel" className="py-16 text-center">
      <Icon className="mx-auto h-10 w-10 text-ink-2" aria-hidden="true" />
      <p className="mt-4 font-read text-lg text-ink">{title}</p>
      <p className="mt-1 text-sm text-ink-2">{hint}</p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </Card>
  );
}

function CardDetailModal({ card, onClose }: { card: StoryCard | null; onClose: () => void }) {
  const t = useTranslation();
  const lang = useLanguage();
  const [sharing, setSharing] = useState(false);
  const [link, setLink] = useState('');

  const handleShare = useCallback(async () => {
    if (!card) return;
    setSharing(true);
    try {
      // The public snapshot opens the card's playthrough. The legacy
      // /gallery/:cardId/share endpoint returns a card UUID, which the v1
      // /share/:token route cannot resolve, so mint a real playthrough token.
      const share = await createShareToken(card.playthroughId);
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const url = `${origin}/share/${encodeURIComponent(share.token)}`;
      setLink(url);
      await navigator.clipboard.writeText(url);
      showSuccess(t.gallery.shareCopied, t.gallery.shareHint);
    } catch {
      showError(t.gallery.shareFailed, t.gallery.copyFailed);
    } finally {
      setSharing(false);
    }
  }, [card, t.gallery.shareCopied, t.gallery.shareHint, t.gallery.shareFailed, t.gallery.copyFailed]);

  if (!card) return null;

  return (
    <Modal open onClose={onClose} title={card.title} description={t.gallery.overlayTitle} size="lg">
      <ModalBody>
        <div className="grid gap-5 md:grid-cols-2">
          <CardArt
            url={card.imageUrl}
            alt={t.gallery.imageAlt.replace('{title}', card.title)}
            variantLabel={t.gallery.imageFallback}
            brokenLabel={t.gallery.imageBroken}
            className="aspect-[4/3] w-full rounded-lg border border-line"
          />
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="rarity" rarity={card.rarity} shape="pill">
                {t.rarity[card.rarity as Exclude<keyof typeof t.rarity, 'rarity'>] ?? t.gallery.rarityUnknown}
              </Badge>
              <Badge variant="status" status="active" shape="pill" className="bg-surface-2 text-ink-2">
                {t.gallery.cardMeta
                  .replace('{scene}', card.sceneId || '—')
                  .replace('{date}', formatDate(card.unlockedAt, lang))}
              </Badge>
            </div>
            <p className="font-read text-base leading-relaxed text-narration">{card.description}</p>
            {link && (
              <p className="break-all rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink-2">
                {link}
              </p>
            )}
            <p className="text-xs text-ink-2">{t.gallery.multiPlaythroughNote}</p>
          </div>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="ghost" size="sm" onClick={onClose}>
          <X className="h-4 w-4" aria-hidden="true" />
          {t.gallery.overlayClose}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={handleShare}
          disabled={sharing}
        >
          {sharing ? <Spinner size="sm" /> : <Share2 className="h-4 w-4" aria-hidden="true" />}
          {t.gallery.share}
        </Button>
        {card.imageUrl && (
          <Button
            variant="primary"
            size="sm"
            href={card.imageUrl}
            download
            leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
          >
            {t.gallery.download}
          </Button>
        )}
      </ModalFooter>
    </Modal>
  );
}

export default function GalleryPage() {
  const t = useTranslation();
  const [filters, setFilters] = useState<{
    rarity?: string;
    category?: string;
    sort?: string;
    keyword?: string;
  }>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { cards, total, stats, isLoading, error, refetch } = useGallery(filters);
  const phase = resolveGalleryPhase(isLoading, error, cards.length);

  // Client-side keyword filter — the API has no keyword param, so filtering
  // must NOT refetch (that would loop on every keystroke).
  const visibleCards = useMemo(() => filterByKeyword(cards, filters.keyword), [cards, filters.keyword]);
  const filtersActive = hasActiveFilter(filters);

  const setRarity = (rarity: Rarity) =>
    setFilters((f) => ({ ...f, rarity: rarity === 'all' ? undefined : rarity }));
  const setSort = (sort: Sort) => setFilters((f) => ({ ...f, sort }));
  const setKeyword = (keyword: string) => setFilters((f) => ({ ...f, keyword }));

  const clearFilters = () => setFilters({ sort: filters.sort });

  if (phase === 'error') {
    return (
      <div className="p-4 md:p-6">
        <Card variant="panel" className="mx-auto max-w-md py-16 text-center">
          <p className="font-read text-lg text-ink">{t.errors.somethingWentWrong}</p>
          {error && <p className="mt-1 text-sm text-ink-2">{error}</p>}
          <Button variant="primary" size="md" onClick={refetch} className="mt-4">
            {t.gallery.retry}
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6">
      <header className="mb-6">
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-ink-2">
          {t.layout.gallery}
        </p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-ink">{t.gallery.title}</h1>
        <p className="mt-1 text-sm text-narration">{t.gallery.multiPlaythroughNote}</p>
        {stats && (
          <p className="mt-1 text-sm text-ink-2">
            {t.gallery.stats
              .replace('{total}', String(stats.totalCards))
              .replace('{common}', String(stats.byRarity?.common || 0))
              .replace('{uncommon}', String(stats.byRarity?.uncommon || 0))
              .replace('{rare}', String(stats.byRarity?.rare || 0))
              .replace('{epic}', String(stats.byRarity?.epic || 0))}
          </p>
        )}
        {!stats && <p className="mt-1 text-sm text-ink-2">{`${total} ${t.gallery.cards}`}</p>}
      </header>

      {/* Filter bar — rarity tabs + sort + keyword, same 44px pill contract as
          the achievements and friends filter strips. */}
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center">
        <div
          className="flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label={t.gallery.filterLabel}
        >
          {RARITIES.map((r) => {
            const selected = (r === 'all' && !filters.rarity) || filters.rarity === r;
            const count = r === 'all' ? total : (stats?.byRarity?.[r] ?? 0);
            return (
              <button
                key={r}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setRarity(r)}
                className={`${FILTER_TAB_BASE} ${
                  selected
                    ? 'border-accent/50 bg-accent/10 text-accent'
                    : 'border-line bg-surface text-ink-2 hover:bg-surface-2'
                }`}
              >
                {r === 'all'
                  ? `${t.gallery.all} · ${total}`
                  : `${t.rarity[r]} · ${count}`}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 md:ml-auto md:flex-row md:items-center">
          <div className="relative w-full md:w-56">
            <Input
              label={t.gallery.keywordLabel}
              wrapperClassName="[&>label]:sr-only"
              aria-label={t.gallery.keywordLabel}
              type="search"
              value={filters.keyword ?? ''}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={t.gallery.keywordPlaceholder}
              className="pl-9"
            />
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2"
              aria-hidden="true"
            />
          </div>
          <label className="inline-flex min-h-[44px] items-center gap-1.5 text-xs text-ink-2">
            <span className="sr-only">{t.gallery.sortLabel}</span>
            <select
              value={filters.sort ?? 'newest'}
              onChange={(e) => setSort(e.target.value as Sort)}
              aria-label={t.gallery.sortLabel}
              className={SELECT_CLASS}
            >
              <option value="newest">{t.gallery.sortNewest}</option>
              <option value="rarity">{t.gallery.sortRarity}</option>
            </select>
          </label>
        </div>
      </div>

      {phase === 'loading' && (
        <div role="status" aria-label={t.gallery.title} className="space-y-4">
          <div className="flex items-center gap-2 text-sm text-ink-2">
            <Spinner size="md" label="" />
            <span>{t.gallery.title}</span>
          </div>
          <LoadingSkeleton variant="card-grid" count={6} />
        </div>
      )}

      {phase === 'empty' && (
        <GalleryEmptyState
          icon={ImageIcon}
          title={t.gallery.empty}
          hint={t.gallery.emptyHint}
          action={
            <Link
              to="/worlds"
              className="inline-flex min-h-[44px] items-center text-sm font-medium text-accent hover:text-accent/80"
            >
              {t.worldList.title}
            </Link>
          }
        />
      )}

      {phase === 'ready' && visibleCards.length === 0 && filtersActive && (
        <GalleryEmptyState
          icon={ImageIcon}
          title={t.gallery.noMatches}
          hint={t.gallery.noMatchesHint}
          action={
            <Button variant="secondary" size="sm" onClick={clearFilters}>
              {t.gallery.clearFilters}
            </Button>
          }
        />
      )}

      {phase === 'ready' && visibleCards.length === 0 && !filtersActive && (
        <GalleryEmptyState
          icon={ImageIcon}
          title={t.gallery.empty}
          hint={t.gallery.emptyHint}
          action={
            <Link
              to="/worlds"
              className="inline-flex min-h-[44px] items-center text-sm font-medium text-accent hover:text-accent/80"
            >
              {t.worldList.title}
            </Link>
          }
        />
      )}

      {phase === 'ready' && visibleCards.length > 0 && (
        <>
          {/* Grid — 2 cols at 390px, 3 at 768, 4 at 1024, 5 at 1440.
              Cover image + caption frame, with a token-only hover lift. */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {visibleCards.map((card) => (
              <div key={card._id} className="flex flex-col">
                <button
                  type="button"
                  onClick={() => setSelectedId(card._id)}
                  className={`group block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${rarityBorderBg(card.rarity)} overflow-hidden rounded-xl border-2 shadow-sm transition-all duration-fast ease-standard hover:-translate-y-0.5 hover:shadow-md`}
                  aria-label={`${t.gallery.viewCard} — ${card.title}`}
                >
                  <CardArt
                    url={card.thumbnailUrl || card.imageUrl}
                    alt={t.gallery.imageAlt.replace('{title}', card.title)}
                    variantLabel={t.gallery.imageFallback}
                    brokenLabel={t.gallery.imageBroken}
                    className="aspect-[3/4] w-full"
                  />
                  <span className="block bg-surface px-3 py-2">
                    <span className="line-clamp-2 text-sm font-medium text-ink">{card.title}</span>
                    <span className={`mt-1 inline-flex text-xs font-semibold uppercase tracking-wider ${rarityText(card.rarity)}`}>
                      {t.rarity[card.rarity as Exclude<keyof typeof t.rarity, 'rarity'>] ?? t.gallery.rarityUnknown}
                    </span>
                  </span>
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      <CardDetailModal
        card={visibleCards.find((c) => c._id === selectedId) ?? null}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}
