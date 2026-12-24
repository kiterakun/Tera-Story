import { useCallback, useEffect, useState } from 'react';
import { Trash2, ScrollText, ChevronRight, ArrowLeft } from 'lucide-react';
import { useLanguage, useTranslation } from '../i18n';
import { listEvents, deleteEvent, deleteAllEvents, type EventLogEntry } from '../services/storyApi';
import { Spinner } from '../design-system/Spinner';
import { Button, Drawer, DrawerBody, Modal, ModalBody, ModalFooter } from '../design-system';
import { showError, showSuccess } from '../lib/toast';

interface EventLogPanelProps {
  playthroughId: string;
  isOpen: boolean;
  onClose: () => void;
}

const SEVERITY_FILTERS = [
  { key: 'all', color: 'text-ink-2' },
  { key: 'error', color: 'text-danger' },
  { key: 'warning', color: 'text-warning' },
  { key: 'info', color: 'text-info' },
  { key: 'success', color: 'text-success' },
] as const;

function severityDotClass(severity: string): string {
  switch (severity) {
    case 'error': return 'bg-danger-soft';
    case 'warning': return 'bg-warning-soft';
    case 'success': return 'bg-success-soft';
    default: return 'bg-info-soft';
  }
}

function formatDate(iso: string, language: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(language === 'vi' ? 'vi-VN' : 'en-US');
  } catch {
    return iso;
  }
}

export function EventLogPanel({ playthroughId, isOpen, onClose }: EventLogPanelProps) {
  const t = useTranslation();
  const language = useLanguage();
  const [events, setEvents] = useState<EventLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'error' | 'warning' | 'info' | 'success'>('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loaded, setLoaded] = useState(false);
  // Pending delete confirmation (single event or all), shown in a focus-trapped
  // Modal instead of the native window.confirm.
  const [pendingDelete, setPendingDelete] = useState<{ id: string } | 'all' | null>(null);

  const load = useCallback(async (p: number, f: typeof filter) => {
    setLoading(true);
    try {
      const res = await listEvents(playthroughId, { page: p, limit: 50, severity: f === 'all' ? undefined : f });
      setEvents(res.events);
      setTotalPages(res.totalPages);
      setTotal(res.total);
      setPage(res.page);
      setLoaded(true);
    } catch (err) {
      console.error('Failed to load events:', err);
      showError(t.eventLog.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [playthroughId, t]);

  // Reset loaded state when playthroughId changes — forces reload of new playthrough's events
  useEffect(() => {
    setLoaded(false);
    setEvents([]);
    setTotal(0);
    setTotalPages(1);
    setPage(1);
  }, [playthroughId]);

  // Load on mount — the panel is conditionally rendered by the parent
  // (isOpen check), so we load once when it mounts.
  useEffect(() => {
    if (isOpen && !loaded) {
      load(1, filter);
    }
  }, [isOpen, loaded, filter, load]);

  if (!isOpen) return null;

  const handleFilterChange = (f: typeof filter) => {
    setFilter(f);
    load(1, f);
  };

  const handleDelete = async (eventId: string) => {
    try {
      await deleteEvent(eventId);
      setEvents((prev) => prev.filter((e) => e._id !== eventId));
      setTotal((prev) => Math.max(0, prev - 1));
      showSuccess(t.eventLog.deleted);
    } catch (err) {
      console.error('Failed to delete event:', err);
      showError(t.eventLog.deleteFailed);
    }
  };

  const handleDeleteAll = async () => {
    try {
      const res = await deleteAllEvents(playthroughId);
      setEvents([]);
      setTotal(0);
      setTotalPages(1);
      showSuccess(`${t.eventLog.deleted} (${res.deletedCount})`);
    } catch (err) {
      console.error('Failed to delete all events:', err);
      showError(t.eventLog.deleteFailed);
    }
  };

  const confirmPendingDelete = () => {
    if (pendingDelete === 'all') {
      void handleDeleteAll();
    } else if (pendingDelete) {
      void handleDelete(pendingDelete.id);
    }
    setPendingDelete(null);
  };

  const eventTypeLabel = (type: string): string => {
    const types = (t.eventLog?.types ?? {}) as Record<string, string>;
    return types[type] ?? type;
  };

  return (
    <>
      {/*
        Drawer owns the WAI-ARIA dialog contract: role="dialog", aria-modal,
        labelled title, focus trap, ESC dismiss, focus restore and scroll lock.
        It also strips its slide animation for prefers-reduced-motion.
      */}
      <Drawer
        open={isOpen}
        onClose={onClose}
        title={t.eventLog.title}
        side="right"
        width="md"
      >
        <DrawerBody className="flex flex-col gap-4 overflow-hidden px-4 py-4 sm:px-5">
          <div className="flex items-center gap-2 text-xs font-sans shrink-0">
            <ScrollText size={16} className="text-accent" aria-hidden="true" />
            {total > 0 && <span className="rounded-full bg-accent-soft text-accent px-2.5 py-1 font-medium tabular-nums">{total}</span>}
          </div>

          {/* Filters */}
          <div className="flex items-center gap-1.5 border-b border-line pb-3 overflow-x-auto shrink-0">
            {SEVERITY_FILTERS.map((f) => {
              const labelKey = f.key === 'all' ? 'filterAll' : f.key === 'error' ? 'filterErrors' : f.key === 'warning' ? 'filterWarnings' : f.key === 'success' ? 'filterSuccess' : 'filterInfo';
              const label = t.eventLog[labelKey] ?? f.key;
              const active = filter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => handleFilterChange(f.key)}
                  aria-pressed={active}
                  className={`min-h-[44px] px-3.5 rounded-full text-xs font-sans font-medium transition-colors duration-fast motion-reduce:transition-none whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    active
                      ? 'bg-accent-soft text-accent'
                      : `${f.color} hover:text-ink hover:bg-surface-2`
                  }`}
                >
                  {label}
                </button>
              );
            })}
            <div className="flex-1" />
            {events.length > 0 && (
              <button
                type="button"
                onClick={() => setPendingDelete('all')}
                className="inline-flex items-center gap-1 min-h-[44px] px-2.5 rounded-lg text-xs font-sans text-danger hover:text-ink hover:bg-danger-soft transition-colors duration-fast motion-reduce:transition-none whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Trash2 size={14} aria-hidden="true" />
                {t.eventLog.deleteAll}
              </button>
            )}
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto">
            {loading && events.length === 0 ? (
              <div className="flex items-center justify-center py-12">
                <Spinner size="md" className="w-5 h-5 text-accent" />
              </div>
            ) : events.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 text-center px-6 rounded-[var(--radius-card)] border border-dashed border-line bg-surface">
                <ScrollText size={32} className="text-ink-2 mb-3" aria-hidden="true" />
                <p className="font-display text-base text-ink">{t.eventLog.empty}</p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {events.map((ev) => (
                  <li
                    key={ev._id}
                    className="group flex items-start gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-3.5 py-3.5 hover:bg-surface-2 transition-colors duration-fast motion-reduce:transition-none"
                  >
                    <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${severityDotClass(ev.severity)}`} aria-hidden="true" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-sans font-medium text-ink leading-snug">{ev.title}</p>
                      {ev.description && (
                        <p className="text-xs font-sans text-ink-2 mt-1 leading-relaxed break-words">{ev.description}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-2">
                        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-sans font-medium text-accent uppercase tracking-wide">
                          {eventTypeLabel(ev.type)}
                        </span>
                        <span className="text-[11px] font-sans text-ink-2">
                          {formatDate(ev.createdAt, language)}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingDelete({ id: ev._id })}
                      className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg text-ink-2 hover:text-danger hover:bg-danger-soft transition-colors duration-fast motion-reduce:transition-none shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      aria-label={t.eventLog.delete}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-line pt-2 shrink-0">
              <button
                type="button"
                onClick={() => load(Math.max(1, page - 1), filter)}
                disabled={page <= 1 || loading}
                className="inline-flex items-center gap-1 min-h-[44px] px-2 rounded-lg text-xs font-sans text-ink-2 hover:text-ink hover:bg-surface-2 disabled:opacity-50 transition-colors duration-fast motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                {t.eventLog.prev}
              </button>
              <span className="text-xs font-sans text-ink-2 tabular-nums">{page} / {totalPages}</span>
              <button
                type="button"
                onClick={() => load(Math.min(totalPages, page + 1), filter)}
                disabled={page >= totalPages || loading}
                className="inline-flex items-center gap-1 min-h-[44px] px-2 rounded-lg text-xs font-sans text-ink-2 hover:text-ink hover:bg-surface-2 disabled:opacity-50 transition-colors duration-fast motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {t.eventLog.loadMore} <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          )}
        </DrawerBody>
      </Drawer>

      <Modal
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title={pendingDelete === 'all' ? t.eventLog.deleteAll : t.eventLog.delete}
      >
        <ModalBody>
          <p className="text-sm text-ink-2">
            {pendingDelete === 'all' ? t.eventLog.confirmDeleteAll : t.eventLog.confirmDelete}
          </p>
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" size="sm" onClick={() => setPendingDelete(null)}>
            {t.eventLog.cancel}
          </Button>
          <Button variant="danger" size="sm" onClick={confirmPendingDelete}>
            <Trash2 size={14} aria-hidden="true" />
            {t.eventLog.delete}
          </Button>
        </ModalFooter>
      </Modal>
    </>
  );
}
