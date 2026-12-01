/**
 * Gallery presentation contract — pure helpers + phase derivation.
 *
 * Kept separate from `useGallery` on purpose: page tests mock the hook
 * module (it does I/O), and an auto-mock turns every export of a mocked
 * module into `vi.fn()`. A `resolveGraphPhase`-style helper living in the
 * same file would come back `undefined` under that mock and the page would
 * silently render the wrong state. Contract helpers stay pure and
 * unmocked, exactly like `fateThreads.contract.ts`.
 */

export type GalleryPhase = 'loading' | 'error' | 'empty' | 'ready';

/**
 * Four gallery states:
 * - loading: first fetch in flight (must not look like "you have nothing")
 * - error:   fetch genuinely failed (retry offered)
 * - empty:   fetch succeeded and there really are no cards
 * - ready:   cards to show
 */
export function resolveGalleryPhase(
  isLoading: boolean,
  error: string | null,
  cardCount: number,
): GalleryPhase {
  if (isLoading) return 'loading';
  if (error) return 'error';
  if (cardCount === 0) return 'empty';
  return 'ready';
}

/** Whether the active keyword/filter excludes every card that arrived. */
export function hasActiveFilter(filters: {
  keyword?: string;
  rarity?: string;
  category?: string;
}): boolean {
  const keyword = filters.keyword?.trim() ?? '';
  return Boolean(keyword || filters.rarity || filters.category);
}

/** Filter the arrivals by keyword (title) — client-side, no refetch. */
export function filterByKeyword<T extends { title: string }>(
  cards: T[],
  keyword: string | undefined,
): T[] {
  const needle = keyword?.trim().toLowerCase() ?? '';
  if (!needle) return cards;
  return cards.filter((c) => c.title.toLowerCase().includes(needle));
}