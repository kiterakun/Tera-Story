/**
 * NavLink — active-route aware link for the shell navigation.
 *
 * Uses React Router's `useMatch`, and converts `:param` segments to
 * match patterns so routes like `/chronicle/:playthroughId` light up
 * correctly (the old implementation compared a literal path and could
 * never match a dynamic route — RISK_REGISTER FE-01).
 *
 * Adds `aria-current="page"` when the link's route matches the current
 * URL. Includes min-h-[44px] to satisfy WCAG 2.1 AA touch target.
 */

import type { ReactNode } from 'react';
import { Link, useMatch } from 'react-router-dom';
import { cn } from '../../design-system';

export interface NavLinkProps {
  /** Route path. `:param` segments are matched dynamically. */
  to: string;
  /** Match the whole path only (no nested routes). */
  exact?: boolean;
  children: ReactNode;
  icon?: ReactNode;
  className?: string;
  onClick?: () => void;
}

/** `/chronicle/:playthroughId` → `/chronicle/:playthroughId` (RR pattern). */
function toMatchPattern(to: string): string {
  return to;
}

export function NavLink({
  to,
  exact = false,
  children,
  icon,
  className,
  onClick,
}: NavLinkProps) {
  const match = useMatch({ path: toMatchPattern(to), end: exact });
  const isActive = !!match;

  return (
    <Link
      to={to}
      onClick={onClick}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg text-sm font-medium',
        'transition-colors duration-fast ease-standard',
        isActive
          ? 'bg-accent/10 text-accent'
          : 'text-ink-2 hover:text-ink hover:bg-surface-2',
        className,
      )}
    >
      {icon}
      {children}
    </Link>
  );
}