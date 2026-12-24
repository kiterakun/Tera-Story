/**
 * UserMenu — avatar + dropdown with full menu keyboard semantics.
 *
 * Implements WAI-ARIA menu pattern:
 * - Button with aria-haspopup="menu" + aria-expanded toggles dropdown
 * - Dropdown panel role="menu" with role="menuitem" children
 * - ArrowDown/ArrowUp cycle focus between menuitems
 * - Home/End jump to first/last menuitem
 * - Escape closes (focus returns to trigger)
 * - Outside-click closes
 */

import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, Settings as SettingsIcon, FileText, LogOut } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../i18n';
import { cn } from '../../design-system';

export function UserMenu() {
  const t = useTranslation();
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Outside-click + ESC + arrow-key navigation
  useEffect(() => {
    if (!open) return;

    const handleClick = (e: MouseEvent) => {
      const menu = menuRef.current;
      const trigger = triggerRef.current;
      const target = e.target as Node;
      if (menu && menu.contains(target)) return;
      if (trigger && trigger.contains(target)) return;
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      const items = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
      if (!items || items.length === 0) return;

      switch (e.key) {
        case 'Escape':
          e.preventDefault();
          // Focus the trigger first (synchronously) so focus doesn't
          // get lost when the menu unmounts.
          triggerRef.current?.focus();
          setOpen(false);
          return;
        case 'ArrowDown':
        case 'ArrowUp':
        case 'Home':
        case 'End': {
          e.preventDefault();
          const currentIndex = Array.from(items).findIndex((el) => el === document.activeElement);
          let nextIndex = currentIndex;
          if (e.key === 'ArrowDown') nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
          if (e.key === 'ArrowUp') nextIndex = currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
          if (e.key === 'Home') nextIndex = 0;
          if (e.key === 'End') nextIndex = items.length - 1;
          items[nextIndex]?.focus();
          return;
        }
      }
    };

    // Focus first menuitem when menu opens
    const items = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
    items?.[0]?.focus();

    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (!user) return null;

  const handleLogout = () => {
    logout();
    setOpen(false);
    navigate('/login');
  };

  return (
    <nav aria-label={t.layout.userMenu} className="relative hidden md:block">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t.layout.accountMenu} (${user.username})`}
        className={cn(
          'min-h-[44px] inline-flex items-center gap-2 rounded-[var(--radius)] px-2 py-1.5',
          'text-ink-2 hover:text-ink hover:bg-surface-2 data-[state=open]:bg-surface-2 data-[state=open]:text-ink',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          'transition-colors duration-fast ease-standard',
        )}
        data-state={open ? 'open' : 'closed'}
      >
        <span className="w-9 h-9 shrink-0 rounded-full bg-accent-soft border border-accent/40 flex items-center justify-center text-accent font-display text-sm font-semibold" aria-hidden="true">
          {user.username.charAt(0).toUpperCase()}
        </span>
        <ChevronDown className={`w-4 h-4 shrink-0 transition-transform duration-fast ease-standard ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={t.layout.accountMenu}
          className="absolute right-0 top-full mt-2 w-64 max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain rounded-[var(--radius-card,1rem)] bg-surface border border-line shadow-xl p-2 animate-scale-in z-50"
        >
          <div className="flex items-center gap-3 px-3 py-2.5 mb-1 border-b border-line">
            <span className="w-10 h-10 shrink-0 rounded-full bg-accent-soft border border-accent/40 flex items-center justify-center text-accent font-display text-base font-semibold" aria-hidden="true">
              {user.username.charAt(0).toUpperCase()}
            </span>
            <p className="min-w-0 text-base font-display font-medium text-ink truncate">{user.username}</p>
          </div>
          <Link
            to="/settings"
            role="menuitem"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 min-h-[44px] px-3 py-2.5 rounded-[var(--radius)] text-sm text-ink-2 hover:text-ink hover:bg-surface-2 transition-colors duration-fast ease-standard focus:bg-surface-2 focus:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <SettingsIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">{t.layout.settings}</span>
          </Link>
          <Link
            to="/drafts"
            role="menuitem"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 min-h-[44px] px-3 py-2.5 rounded-[var(--radius)] text-sm text-ink-2 hover:text-ink hover:bg-surface-2 transition-colors duration-fast ease-standard focus:bg-surface-2 focus:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">{t.layout.draftsTitle}</span>
          </Link>
          <div className="my-1.5 border-t border-line" aria-hidden="true" />
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            onClick={handleLogout}
            className="flex items-center gap-3 min-h-[44px] w-full text-left px-3 py-2.5 rounded-[var(--radius)] text-sm text-ink-2 hover:text-ink hover:bg-surface-2 transition-colors duration-fast ease-standard focus:bg-surface-2 focus:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">{t.layout.logout}</span>
          </button>
        </div>
      )}
    </nav>
  );
}
