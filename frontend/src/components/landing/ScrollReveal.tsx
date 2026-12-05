import type { ReactNode } from 'react';
import { useInView } from '../../hooks/useInView';
import { cn } from '../../design-system';

/** Stagger delays (Tailwind transition-delay utilities). */
const DELAY_CLASS = {
  0: 'delay-0',
  75: 'delay-75',
  100: 'delay-100',
  150: 'delay-150',
  200: 'delay-200',
  300: 'delay-300',
} as const;

export interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  /** Stagger delay in ms (maps to a Tailwind delay-* class). */
  delay?: keyof typeof DELAY_CLASS;
}

/**
 * ScrollReveal — fade + rise its children the first time they scroll into view.
 *
 * Motion is CSS-only (opacity/transform transition); the trigger is an
 * IntersectionObserver. Respects prefers-reduced-motion: the global CSS guard
 * in index.css collapses the transition, and `motion-reduce:transition-none`
 * removes it entirely, so reduced-motion users see content immediately.
 */
export function ScrollReveal({ children, className, delay = 0 }: ScrollRevealProps) {
  const { ref, inView } = useInView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={cn(
        'transition-all duration-slow ease-standard will-change-transform motion-reduce:transition-none',
        inView ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0',
        DELAY_CLASS[delay],
        className,
      )}
    >
      {children}
    </div>
  );
}