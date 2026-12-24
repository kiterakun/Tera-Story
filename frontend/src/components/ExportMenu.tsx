/**
 * ExportMenu — PDF / Markdown / ePub download for one playthrough.
 *
 * Accessible menu button with full keyboard navigation (ArrowUp/ArrowDown/Home/End,
 * Escape closes + restores focus to trigger) and polite live-region announcements.
 */

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { FileDown, Loader2, ChevronDown } from 'lucide-react';
import { showError } from '../lib/toast';
import { exportFileName, EXPORT_FORMATS, type ExportFormat } from './chronicle/chronicle.contract';
import { Button, cn } from '../design-system';
import { useTranslation } from '../i18n';
import { api } from '../services/api';
import '../components/journal/journal.css';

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

  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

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
        close(false);
        break;
      default:
        break;
    }
  };

  useEffect(() => {
    if (!open) return;
    itemRefs.current[activeIndex]?.focus();
  }, [open, activeIndex]);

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
        const res = await api.post(
          `/v1/playthroughs/${playthroughId}/export`,
          { format },
          { responseType: 'blob' },
        );
        const blob = res.data as Blob;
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
    <div className={cn('relative inline-block', className)} ref={menuRef}>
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
        className="rd-control"
      >
        <FileDown className="h-4 w-4" aria-hidden="true" />
        {t.chronicle.export}
        <ChevronDown
          className={cn('h-3.5 w-3.5 transition-transform duration-fast', open && 'rotate-180')}
          aria-hidden="true"
        />
      </Button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={t.chronicle.export}
          className="absolute left-0 top-full z-20 mt-2 w-60 overflow-hidden rd-card border border-line bg-surface py-1 shadow-lg"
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
                'flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors duration-fast',
                i === activeIndex ? 'bg-accent-soft text-accent font-medium' : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
                busy === fmt && 'opacity-70',
              )}
            >
              {busy === fmt ? (
                <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <FileDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{labels[fmt]}</span>
            </button>
          ))}
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
