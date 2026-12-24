import { Link } from 'react-router-dom';
import { BrandMark } from './BrandMark';
import { cn } from '../../design-system';
import './journal.css';

export interface BookBrandProps {
  to?: string;
  label?: string;
  className?: string;
}

/**
 * Single book branding mark shared across public journal screens
 * (Login, Register, Share). Avoids repeating logo + wordmark + heading.
 */
export function BookBrand({ to = '/', label = 'Tera-Story', className }: BookBrandProps) {
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex min-h-[44px] items-center gap-2.5 rounded-lg font-display text-xl font-medium tracking-tight text-ink',
        'transition-colors duration-fast ease-standard hover:text-accent',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg',
        className,
      )}
    >
      <BrandMark />
      <span>{label}</span>
    </Link>
  );
}
