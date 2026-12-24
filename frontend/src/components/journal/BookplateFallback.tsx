import { BookOpen } from 'lucide-react';
import { cn } from '../../design-system';
import './journal.css';

export interface BookplateFallbackProps {
  title: string;
  kicker?: string;
  className?: string;
}

/**
 * Typographic bookplate fallback when a world, chronicle, or card lacks cover
 * artwork (DESIGN.md: "Nếu thiếu minh họa phù hợp, dùng tên tác phẩm được dàn
 * trang với dấu sách").
 */
export function BookplateFallback({ title, kicker, className }: BookplateFallbackProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('rd-bookplate h-full w-full p-5 sm:p-6', className)}
    >
      <div className="relative z-10 flex items-center justify-between gap-2 text-xs text-ink-2">
        <span className="inline-flex items-center gap-1.5 font-medium uppercase tracking-widest text-accent">
          <BookOpen className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
          {kicker && <span className="truncate max-w-[16ch]">{kicker}</span>}
        </span>
        <span className="h-px flex-1 bg-line/80" />
      </div>
      <div className="relative z-10 pt-2">
        <p className="font-display text-lg sm:text-xl italic leading-snug text-ink line-clamp-2">
          {title}
        </p>
      </div>
    </div>
  );
}
