/**
 * Button — primary UI primitive.
 *
 * Variants: primary | secondary | ghost | danger | gold
 * Sizes:    sm | md | lg   (all ≥ 44px touch target on md/lg)
 *
 * Features: loading state, disabled, polymorphic `as` for buttons/anchors.
 *
 * Colors come from the new soft-material tokens (Design/DESIGN.md §1.2):
 * `accent` for primary, `surface`/`line` for secondary, `--rar-legendary`
 * for gold. No glow shadows — lift only (DESIGN.md §1.4).
 *
 * Replaces 17+ duplicate primary button patterns across the codebase.
 */

import { forwardRef, type ButtonHTMLAttributes, type AnchorHTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';
import { Spinner } from './Spinner';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';
export type ButtonSize = 'sm' | 'md' | 'lg';

const BASE =
  'inline-flex items-center justify-center gap-2 font-medium rounded-lg ' +
  'transition-all duration-fast ease-standard ' +
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ' +
  'focus-visible:ring-offset-bg ' +
  'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none ' +
  'select-none max-w-full text-center leading-snug [overflow-wrap:anywhere]';

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-accent-ink border border-accent hover:bg-accent/90 shadow-sm ' +
    'active:translate-y-px',
  secondary:
    'bg-surface text-ink border border-line hover:bg-surface-2 ' +
    'active:translate-y-px',
  ghost:
    'bg-transparent text-ink-2 hover:bg-surface-2 hover:text-ink ' +
    'active:translate-y-px',
  danger:
    'bg-danger text-danger-ink hover:bg-danger/90 shadow-sm ' +
    'active:translate-y-px',
  gold:
    'bg-rar-legendary text-accent-ink hover:bg-rar-legendary/90 shadow-sm ' +
    'active:translate-y-px',
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: 'py-1.5 px-3 text-sm min-h-[44px] min-w-[44px]',
  md: 'min-h-11 py-2 px-5 text-sm min-w-[44px]',
  lg: 'min-h-12 py-2 px-6 text-base min-w-[48px]',
};

export interface CommonButtonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  /** Render as an anchor when an href is provided */
  href?: string;
  /** Forward className for layout overrides (color override discouraged) */
  className?: string;
  children?: ReactNode;
}

export type ButtonProps = CommonButtonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof CommonButtonProps> &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof CommonButtonProps>;

export const Button = forwardRef<HTMLButtonElement | HTMLAnchorElement, ButtonProps>(
  function Button(
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      disabled,
      leftIcon,
      rightIcon,
      href,
      className,
      children,
      type,
      ...rest
    },
    ref,
  ) {
    const classes = cn(BASE, VARIANT_CLASS[variant], SIZE_CLASS[size], className);

    const content = (
      <>
        {loading ? (
          <Spinner size={size === 'lg' ? 'md' : 'sm'} className="text-current" />
        ) : (
          leftIcon && <span className="shrink-0 inline-flex">{leftIcon}</span>
        )}
        {children && <span className={loading ? 'opacity-0' : ''}>{children}</span>}
        {!loading && rightIcon && <span className="shrink-0 inline-flex">{rightIcon}</span>}
      </>
    );

    if (href) {
      return (
        <a
          ref={ref as React.Ref<HTMLAnchorElement>}
          href={disabled || loading ? undefined : href}
          aria-disabled={disabled || loading || undefined}
          aria-busy={loading || undefined}
          className={classes}
          {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)}
        >
          {content}
        </a>
      );
    }

    return (
      <button
        ref={ref as React.Ref<HTMLButtonElement>}
        type={type ?? 'button'}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={classes}
        {...(rest as ButtonHTMLAttributes<HTMLButtonElement>)}
      >
        {content}
      </button>
    );
  },
);
