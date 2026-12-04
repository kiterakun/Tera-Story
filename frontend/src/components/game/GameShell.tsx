import {
  X,
  UserRound,
  Users,
  Network,
  MapPin,
  Package,
  Sparkles,
  Archive,
  Landmark,
  Sliders,
} from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { useTranslation } from '../../i18n';
import { createFocusTrap } from '../../design-system/focusTrap';

export type GameTab =
  | 'character'
  | 'companions'
  | 'relationships'
  | 'map'
  | 'inventory'
  | 'abilities'
  | 'organizations'
  | 'archive'
  | 'director';

const TABS: { id: GameTab; icon: typeof UserRound; labelKey: string }[] = [
  { id: 'character', icon: UserRound, labelKey: 'protagonist' },
  { id: 'companions', icon: Users, labelKey: 'companions' },
  { id: 'relationships', icon: Network, labelKey: 'relationships' },
  { id: 'map', icon: MapPin, labelKey: 'map' },
  { id: 'inventory', icon: Package, labelKey: 'inventory' },
  { id: 'abilities', icon: Sparkles, labelKey: 'specialItems' },
  { id: 'organizations', icon: Landmark, labelKey: 'organizations' },
  { id: 'archive', icon: Archive, labelKey: 'archive' },
  { id: 'director', icon: Sliders, labelKey: 'directorTab' },
];

interface GameShellProps {
  activeTab: GameTab;
  onTabChange: (tab: GameTab) => void;
  onClose: () => void;
  t: ReturnType<typeof useTranslation>;
  children: ReactNode;
}

export function GameShell({ activeTab, onTabChange, onClose, t, children }: GameShellProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [focusedIndex, setFocusedIndex] = useState(() =>
    Math.max(0, TABS.findIndex((tab) => tab.id === activeTab)),
  );

  // Roving tabindex + arrow keys: a role="tablist" must be operable as a
  // composite widget, not as nine unrelated tab stops.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setFocusedIndex(Math.max(0, TABS.findIndex((tab) => tab.id === activeTab)));
  }, [activeTab]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const handleTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    let next = focusedIndex;
    switch (e.key) {
      case 'ArrowRight':
        next = (focusedIndex + 1) % TABS.length;
        break;
      case 'ArrowLeft':
        next = (focusedIndex - 1 + TABS.length) % TABS.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = TABS.length - 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    setFocusedIndex(next);
    tabRefs.current[next]?.focus();
    const target = TABS[next];
    if (target) onTabChange(target.id);
  };
  // Keep the latest onClose without re-running the trap effect (inline arrows
  // from the parent would otherwise steal focus on every re-render).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const getTabLabel = (tab: (typeof TABS)[number]) => {
    if (tab.id === 'director') {
      return t.layout.directorTab;
    }
    const key = tab.labelKey as keyof typeof t.characterPanel;
    return t.characterPanel[key] || tab.labelKey;
  };

  // Focus trap + ESC + scroll lock — the shell declares role="dialog", so it
  // must behave like one (WAI-ARIA dialog pattern).
  useEffect(() => {
    if (!panelRef.current) return;
    const trap = createFocusTrap(panelRef.current);
    trap.activate();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      trap.deactivate();
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.playthrough.gameMenu}
      ref={panelRef}
    >
      <div className="absolute inset-0 bg-scrim backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div className="relative bg-surface border border-line rounded-2xl shadow-[var(--shadow-2)] w-full max-w-4xl h-[90vh] md:h-auto max-h-[90vh] md:max-h-[85vh] flex flex-col overflow-hidden animate-fade-in">
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-line shrink-0">
          <h2 className="font-display text-base sm:text-lg text-ink">{t.playthrough.gameMenu}</h2>
          <button onClick={onClose} className="w-11 h-11 rounded-lg text-ink-2 hover:text-ink hover:bg-surface-2 flex items-center justify-center transition-colors" aria-label={t.layout.closeGamePanel}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-hidden">
          <div className="w-full md:w-48 border-b md:border-b-0 md:border-r border-line bg-surface-2 p-2 shrink-0 flex md:flex-col overflow-x-auto md:overflow-y-auto gap-1.5 md:gap-0 scrollbar-none" role="tablist" aria-label={t.playthrough.gameTabs}>
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => { tabRefs.current[TABS.indexOf(tab)] = el; }}
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-selected={isActive}
                  aria-controls={`panel-${tab.id}`}
                  tabIndex={TABS.indexOf(tab) === focusedIndex ? 0 : -1}
                  onKeyDown={handleTabKey}
                  onFocus={() => setFocusedIndex(TABS.indexOf(tab))}
                  onClick={() => onTabChange(tab.id)}
                  className={`flex items-center gap-2 px-3 py-2 md:py-2.5 rounded-lg text-xs md:text-sm font-medium transition-colors shrink-0 md:w-full min-h-[44px] ${isActive ? 'bg-accent-soft text-accent border border-accent/20' : 'text-ink-2 hover:text-ink hover:bg-surface-2'}`}
                >
                  <Icon size={16} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">{getTabLabel(tab)}</span>
                </button>
              );
            })}
          </div>
          {/* Only the active panel is rendered; the tabpanel is labelled by
              the active tab (inactive tabs intentionally omit aria-controls
              since their panel does not exist in the DOM). */}
          <div
            className="flex-1 overflow-y-auto p-4 md:p-6"
            role="tabpanel"
            id={`panel-${activeTab}`}
            aria-labelledby={`tab-${activeTab}`}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}