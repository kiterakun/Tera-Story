/**
 * ExportMenu — PDF / Markdown / ePub download for one playthrough.
 *
 * W4-S05 must-dos: a real menu button with keyboard navigation
 * (Up/Down/Home/End, type-ahead-free, ESC closes), focus returning to the
 * trigger when it closes, and a live region announcing which format is
 * downloading. The payload is exactly the backend's `{ format }` — the
 * three formats it accepts, nothing else.
 *
 * Downloads use a blob + anchor because the endpoint returns binary with
 * `Content-Disposition`; jsdom cannot honour that header, so the filename
 * comes from the chronicle contract rather than from the response.
 */

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { FileDown, Loader2, ChevronDown } from 'lucide-react';
import { showError } from '../lib/toast';
import { exportFileName, EXPORT_FORMATS, type ExportFormat } from './chronicle/chronicle.contract';
import { Button, cn } from '../design-system';
import { useTranslation } from '../i18n';

const API = '/api/v1/playthroughs';

interface ExportMenuProps {
  playthroughId: string;
  playthroughName?: string;
  className?: string;
}

export function ExportMenu({ playthroughId, playthroughName, className }: ExportMenuProps) {
  const t = useTranslation();
  const labels = useMemo(
    (): Record<ExportFormat, string> => ({
      pdf: t.chronicle.exportPdf,
      md: t.chronicle.exportMd,
      epub: t.chronicle.exportEpub,
    }),
    [t.chronicle.exportPdf, t.chronicle.exportMd, t.chronicle.exportEpub],
  );

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const [status, setStatus] = useState('');

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const menuId = useId();

  // Restore focus to the trigger on close — the dropdown must not strand
  // the keyboard at the top of the document.
  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  // Move the active item with the arrow keys and wrap at the ends.
  const onTriggerKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setActiveIndex(e.key === 'ArrowDown' ? 0 : EXPORT_FORMATS.length - 1);
    }
  };

  const onMenuKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case 'Escape':
        e.preventDefault();
        close();
        break;
      case 'ArrowDown':
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % EXPORT_FORMATS.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + EXPORT_FORMATS.length) % EXPORT_FORMATS.length);
        break;
      case 'Home':
        e.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setActiveIndex(EXPORT_FORMATS.length - 1);
        break;
      case 'Tab':
        // Leaving the menu with Tab closes it (focus is caught by the page).
        close(false);
        break;
      default:
        break;
    }
  };

  // Keep DOM focus on the active item so arrow keys are visible.
  useEffect(() => {
    if (!open) return;
    itemRefs.current[activeIndex]?.focus();
  }, [open, activeIndex]);

  // Dismiss on outside pointer, like every other menu in the app.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        menuRef.current && !menuRef.current.contains(e.target as Node) &&
        triggerRef.current && !triggerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const download = useCallback(
    async (format: ExportFormat) => {
      setBusy(format);
      setStatus(labels[format]);
      try {
        const res = await fetch(`${API}/${playthroughId}/export`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ format }),
        });
        if (!res.ok) {
          showError(t.chronicle.exportFailed);
          return;
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = exportFileName(playthroughId, format, playthroughName);
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setStatus(t.chronicle.exportReady.replace('{format}', labels[format]));
      } catch {
        showError(t.chronicle.exportFailed);
      } finally {
        setBusy(null);
      }
    },
    [labels, playthroughId, playthroughName, t.chronicle.exportFailed, t.chronicle.exportReady],
  );

  return (
    <div className={cn('relative', className)} ref={menuRef}>
      <Button
        ref={triggerRef}
        variant="secondary"
        size="sm"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setOpen((v) => !v);
          setActiveIndex(0);
        }}
        onKeyDown={onTriggerKeyDown}
        disabled={busy !== null}
      >
        <FileDown className="h-4 w-4" aria-hidden="true" />
        {t.chronicle.export}
        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={t.chronicle.export}
          className="absolute left-0 top-full z-20 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-surface shadow-lg"
          onKeyDown={onMenuKeyDown}
        >
          {EXPORT_FORMATS.map((fmt, i) => (
            <button
              key={fmt}
              ref={(node) => {
                itemRefs.current[i] = node;
              }}
              type="button"
              role="menuitem"
              tabIndex={i === activeIndex ? 0 : -1}
              aria-current={i === activeIndex}
              onClick={() => {
                void download(fmt);
                close();
              }}
              className={cn(
                'flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors',
                i === activeIndex ? 'bg-surface-2 text-ink' : 'text-ink-2 hover:bg-surface-2',
                busy === fmt && 'opacity-70',
              )}
            >
              {busy === fmt ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <FileDown className="h-4 w-4" aria-hidden="true" />
              )}
              {labels[fmt]}
            </button>
          ))}
        </div>
      )}

      {/* One polite live region for the whole exporter, so each state
          change is announced exactly once instead of once per button. */}
      <p className="sr-only" role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}