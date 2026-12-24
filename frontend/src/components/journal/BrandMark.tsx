/**
 * Brand identifiers for the app shell and mobile drawer.
 *
 * The mark reuses the landing page's red book emblem (BookOpen + four-point
 * star) and paints it with `currentColor`, so each theme tints it with its
 * own accent instead of the legacy bitmap.
 */

import { BookOpen } from 'lucide-react';
import { cn } from '../../design-system';

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center text-accent',
        className,
      )}
    >
      <BookOpen className="h-7 w-7" strokeWidth={1.55} />
      <svg
        viewBox="0 0 24 24"
        className="absolute -top-1.5 right-0.5 h-2.5 w-2.5 fill-current"
        aria-hidden="true"
      >
        <path d="M12 2l1.9 6.1L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9z" />
      </svg>
    </span>
  );
}

export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'font-display text-lg font-medium leading-none tracking-[-0.035em] text-ink transition-colors duration-fast ease-standard group-hover:text-accent sm:text-xl',
        className,
      )}
    >
      Tera-Story
    </span>
  );
}
