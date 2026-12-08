/**
 * Scrolls the element with `id` into view (sticky-header offset comes from
 * the element's `scroll-mt` class, which scrollIntoView honours).
 *
 * Needed because React Router navigates with history.pushState: writing a
 * `#section-x` hash into the URL never triggers the browser's native anchor
 * jump, so the page that owns the sections must scroll itself.
 * Returns false when the element (or scrollIntoView) is unavailable —
 * e.g. a deep link that arrives while a loading shell is still mounted.
 */
export function scrollToSection(id: string): boolean {
  const el = document.getElementById(id);
  if (!el || typeof el.scrollIntoView !== 'function') return false;
  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
  return true;
}
