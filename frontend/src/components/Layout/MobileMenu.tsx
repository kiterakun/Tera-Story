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
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Menu, X, LayoutGrid, Trophy, Users, Globe, Settings as SettingsIcon, FileText } from 'lucide-react';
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

  const linkClass = (path: string, icon = false) =>
    cn(
      'flex items-center gap-2.5 min-h-[44px] px-4 py-2 rounded-lg text-sm font-medium',
      'transition-colors duration-fast ease-standard',
      isActive(path)
        ? 'bg-accent/10 text-accent'
        : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
      icon && 'w-full',
    );

  // USER-LEVEL ONLY. Context tools live in MobileContextNav.
  const items = [
    { to: '/worlds', icon: Globe, label: t.layout?.worlds ?? 'Worlds' },
    { to: '/gallery', icon: LayoutGrid, label: t.layout?.gallery ?? 'Gallery' },
    { to: '/achievements', icon: Trophy, label: t.layout?.achievements ?? 'Achievements' },
    { to: '/friends', icon: Users, label: t.layout?.friends ?? 'Friends' },
    { to: '/drafts', icon: FileText, label: t.layout?.draftsTitle ?? 'Drafts' },
    { to: '/settings', icon: SettingsIcon, label: t.layout?.settings ?? 'Settings' },
  ];

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t.layout?.openMenu ?? 'Open menu'}
        aria-expanded={open}
        className={cn(
          'md:hidden min-h-[44px] min-w-[44px] rounded-lg p-2',
          'text-ink-2 hover:text-ink hover:bg-surface-2',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          'transition-colors duration-fast ease-standard',
          'inline-flex items-center justify-center',
        )}
      >
        <Menu className="w-5 h-5" aria-hidden="true" />
      </button>

      {open && (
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
            aria-label={t.layout?.mobileMenu ?? 'Mobile menu'}
            className={cn(
              'fixed top-0 right-0 bottom-0 z-50 w-72 max-w-[85vw]',
              'bg-surface border-l border-line shadow-lg',
              'flex flex-col animate-slide-in-right',
            )}
          >
            <div className="flex items-center justify-between px-4 h-16 border-b border-line">
              <span className="font-display text-lg text-ink">
                {t.layout?.mobileMenu ?? 'Menu'}
              </span>
              <button
                type="button"
                onClick={closeMenu}
                aria-label={t.layout?.closeMenu ?? 'Close menu'}
                className="min-h-[44px] min-w-[44px] rounded-lg p-2 text-ink-2 hover:text-ink hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent inline-flex items-center justify-center"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <nav
              aria-label={t.layout?.mobileNavigation ?? 'Mobile navigation'}
              className="flex-1 overflow-y-auto py-2 px-2 space-y-0.5"
            >
              {items.map(({ to, icon: Icon, label }) => (
                <Link key={to} to={to} onClick={closeMenu} className={linkClass(to)}>
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {label}
                </Link>
              ))}
            </nav>

            {user && (
              <div className="border-t border-line p-2">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-2 min-h-[44px] w-full px-4 py-2 rounded-lg text-sm font-medium text-ink-2 hover:bg-surface-2 hover:text-ink transition-colors duration-fast"
                >
                  {t.layout?.logout ?? 'Logout'} ({user.username})
                </button>
              </div>
            )}
          </aside>
        </>
      )}
    </>
  );
}