/**
 * MobileMenu — hamburger drawer with USER-LEVEL nav only.
 *
 * The old version also rendered Chronicle / Fate Threads links based on
 * `storyStore.currentPlaythrough`, which exposed context-scoped tools
 * outside their context (RISK_REGISTER FE-05/FE-06). That is now handled
 * by `MobileContextNav`, which reads the URL params instead.
 *
 * Keeps: focus trap, Escape, scroll lock, focus restore, arrow-key cycle.
 */

import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Menu, X, LayoutGrid, Trophy, Users, Globe, Compass, Settings as SettingsIcon, FileText } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../i18n';
import { cn, createFocusTrap, type FocusTrap } from '../../design-system';

export function MobileMenu() {
  const t = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();

  const [open, setOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const trapRef = useRef<FocusTrap | null>(null);

  const closeMenu = () => {
    setOpen(false);
    // Restore focus to trigger
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeMenu();
        return;
      }
      // Arrow-key navigation: Up/Down cycle focusable elements inside the drawer.
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const drawer = drawerRef.current;
        if (!drawer) return;
        const items = Array.from(
          drawer.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
        );
        if (items.length === 0) return;
        e.preventDefault();
        const active = document.activeElement as HTMLElement | null;
        const idx = active ? items.indexOf(active) : -1;
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        const next = items[(idx + dir + items.length) % items.length];
        next?.focus();
      }
    };
    document.addEventListener('keydown', handleKey);
    // Lock body scroll while drawer is open (standard scroll-lock pattern).
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Activate focus trap on the drawer (Tab/Shift+Tab cycle inside).
    if (drawerRef.current) {
      trapRef.current = createFocusTrap(drawerRef.current);
      trapRef.current.activate();
    }
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = previousOverflow;
      trapRef.current?.deactivate();
      trapRef.current = null;
    };
  }, [open]);

  const handleLogout = () => {
    logout();
    closeMenu();
    navigate('/login');
  };

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(path + '/');

  const linkClass = (path: string) =>
    cn(
      'relative flex items-center gap-3.5 min-h-[52px] w-full px-3 py-2 overflow-hidden rounded-[var(--radius)] text-[15px] font-medium',
      'transition-colors duration-fast ease-standard',
      'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset',
      isActive(path)
        ? 'bg-accent-soft text-accent font-semibold'
        : 'text-ink-2 hover:bg-surface-2 hover:text-ink focus-visible:bg-surface-2',
    );

  const iconClass = (path: string) =>
    cn(
      'w-9 h-9 shrink-0 rounded-[var(--radius)] flex items-center justify-center',
      isActive(path) ? 'bg-surface text-accent ring-1 ring-accent/30' : 'bg-surface-2 text-ink-2',
    );

  // USER-LEVEL ONLY. Context tools live in MobileContextNav.
  const items = [
    { to: '/worlds', icon: Globe, label: t.layout.worlds },
    { to: '/discover', icon: Compass, label: t.layout.discover },
    { to: '/gallery', icon: LayoutGrid, label: t.layout.gallery },
    { to: '/achievements', icon: Trophy, label: t.layout.achievements },
    { to: '/friends', icon: Users, label: t.layout.friends },
    { to: '/drafts', icon: FileText, label: t.layout.draftsTitle },
    { to: '/settings', icon: SettingsIcon, label: t.layout.settings },
  ];

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t.layout.openMenu}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn(
          'min-[1160px]:hidden min-h-[44px] min-w-[44px] rounded-[var(--radius)] p-2',
          'text-ink-2 hover:text-ink hover:bg-surface-2',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          'transition-colors duration-fast ease-standard',
          'inline-flex items-center justify-center',
        )}
      >
        <Menu className="w-5 h-5" aria-hidden="true" />
      </button>

      {open &&
        createPortal(
          <>
          <div
            className="fixed inset-0 z-40 bg-scrim animate-fade-in"
            onClick={closeMenu}
            aria-hidden="true"
          />
          <aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={t.layout.mobileMenu}
            className={cn(
              'fixed top-0 right-0 bottom-0 z-50 w-[20rem] max-w-[92vw] max-h-[100dvh]',
              'bg-surface border-l border-line shadow-xl',
              'flex flex-col animate-slide-in-right',
            )}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 px-5 py-3.5 border-b border-line bg-surface-2/50">
              <span className="font-display text-xl font-semibold leading-snug text-ink truncate">
                {t.layout.mobileMenu}
              </span>
              <button
                type="button"
                onClick={closeMenu}
                aria-label={t.layout.closeMenu}
                className="min-h-[44px] min-w-[44px] shrink-0 rounded-[var(--radius)] p-2 text-ink-2 hover:text-ink hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent inline-flex items-center justify-center"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <nav
              aria-label={t.layout.mobileNavigation}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3"
            >
              <ul className="space-y-1">
                {items.map(({ to, icon: Icon, label }) => (
                  <li key={to}>
                    {to === '/drafts' && (
                      <div className="mx-3 my-2.5 border-t border-line" aria-hidden="true" />
                    )}
                    <Link
                      to={to}
                      onClick={closeMenu}
                      aria-current={isActive(to) ? 'page' : undefined}
                      className={linkClass(to)}
                    >
                      {isActive(to) && (
                        <span className="absolute inset-y-2 left-0 w-1 rounded-full bg-accent" aria-hidden="true" />
                      )}
                      <span className={iconClass(to)} aria-hidden="true">
                        <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1 leading-snug text-balance">{label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            {user && (
              <div className="shrink-0 border-t border-line bg-surface-2/50 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <div className="flex items-center gap-3 px-3 pb-2.5 min-w-0">
                  <span className="w-10 h-10 shrink-0 rounded-full bg-accent-soft border border-accent/40 flex items-center justify-center text-accent font-display text-base font-semibold" aria-hidden="true">
                    {user.username.charAt(0).toUpperCase()}
                  </span>
                  <p className="min-w-0 truncate font-display text-base font-medium text-ink">{user.username}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center min-h-[44px] w-full px-3.5 py-2.5 rounded-[var(--radius)] text-sm font-medium text-ink-2 hover:bg-surface-2 hover:text-ink transition-colors duration-fast ease-standard focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:bg-surface-2"
                >
                  {t.layout.logout} ({user.username})
                </button>
              </div>
            )}
          </aside>
          </>,
          document.body,
        )}
    </>
  );
}
