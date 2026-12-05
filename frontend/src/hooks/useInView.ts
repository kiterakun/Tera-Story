import { useEffect, useRef, useState } from 'react';

interface UseInViewOptions {
  /** Stop observing after the first intersection (default: true). */
  once?: boolean;
  /** IntersectionObserver rootMargin (default: reveal a little before entry). */
  rootMargin?: string;
  /** IntersectionObserver threshold (default: 0.15). */
  threshold?: number;
}

/**
 * useInView — observe an element and report when it enters the viewport.
 *
 * Degrades gracefully: when `IntersectionObserver` is unavailable (e.g. jsdom
 * in tests, or very old browsers) it reports `inView = true` immediately so
 * content is never stuck hidden.
 */
export function useInView<T extends Element>(options: UseInViewOptions = {}) {
  const { once = true, rootMargin = '0px 0px -10% 0px', threshold = 0.15 } = options;
  const ref = useRef<T | null>(null);
  // When IntersectionObserver is unavailable (jsdom, very old browsers) start
  // visible so content is never stuck hidden — no setState-in-effect needed.
  const [inView, setInView] = useState(
    () => typeof IntersectionObserver === 'undefined',
  );

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            if (once) observer.unobserve(entry.target);
          } else if (!once) {
            setInView(false);
          }
        }
      },
      { rootMargin, threshold },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [once, rootMargin, threshold]);

  return { ref, inView };
}