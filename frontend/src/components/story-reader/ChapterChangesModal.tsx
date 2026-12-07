import { useEffect, useState } from 'react';
import {
  Users,
  Package,
  Sparkles,
  Building2,
  MapPin,
  ScrollText,
  Loader2,
} from 'lucide-react';
import { Modal, ModalBody, Button } from '../../design-system';
import { api } from '../../services/api';
import { useTranslation } from '../../i18n';

/**
 * ChapterChangesModal — shows a summary of what the given chapter introduced or
 * changed compared to the previous chapter: new characters, items, special
 * items, organizations, and travel (the destination the player moved to).
 *
 * Data comes from GET /api/playthroughs/:playthroughId/chapters/:chapterId/changes.
 */

export interface ChapterChanges {
  chapterIndex: number;
  playerChoice: string;
  newCharacters: Array<{ name: string; description: string; role: string }>;
  newItems: Array<{ name: string; description: string; rarity?: string }>;
  newSpecialItems: Array<{ name: string; description: string; category: string; rarity?: string }>;
  newOrganizations: Array<{ name: string; type?: string; description?: string }>;
  travel: { to: string; toId: string } | null;
}

interface SectionProps {
  title: string;
  icon: typeof Users;
  count: number;
  empty: string;
  children: React.ReactNode;
}
function Section({ title, icon: Icon, count, empty, children }: SectionProps) {
  return (
    <section className="rounded-2xl border border-line/60 bg-bg/40 p-4">
      <div className="flex items-center gap-2 mb-2">
        <Icon className="h-4 w-4 text-rar-legendary" aria-hidden="true" />
        <span className="text-sm font-semibold text-ink">{title}</span>
        <span className="text-xs text-ink-2/50">({count})</span>
      </div>
      {count === 0 ? (
        <p className="text-xs text-ink-2/50">{empty}</p>
      ) : (
        children
      )}
    </section>
  );
}

export interface ChapterChangesModalProps {
  open: boolean;
  onClose: () => void;
  playthroughId: string;
  chapterId: string;
  /** Shown in the modal title, e.g. "Chapter 12". */
  title: string;
}

export function ChapterChangesModal({
  open,
  onClose,
  playthroughId,
  chapterId,
  title,
}: ChapterChangesModalProps) {
  const t = useTranslation();
  const [data, setData] = useState<ChapterChanges | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    Promise.resolve()
      .then(() => {
        if (cancelled) return;
        setLoading(true);
        setError(false);
        return api.get<
          | (ChapterChanges & { status?: 'success'; data?: ChapterChanges })
          | ChapterChanges
        >(`/playthroughs/${playthroughId}/chapters/${chapterId}/changes`);
      })
      .then((resp) => {
        if (cancelled) return;
        const body = resp?.data as
          | (ChapterChanges & { status?: 'success'; data?: ChapterChanges })
          | undefined;
        if (!body) {
          setError(true);
          return;
        }
        // This is a non-v1 route, so it returns the flat ChapterChanges object
        // directly (no { status, data } envelope). Still tolerate an envelope
        // shape in case the route is ever moved under /api/v1.
        const changes =
          body.status === 'success' && body.data ? body.data : (body as ChapterChanges);
        if (Array.isArray(changes.newCharacters)) {
          setData(changes);
        } else {
          setError(true);
        }
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, playthroughId, chapterId, attempt]);

  return (
    <Modal open={open} onClose={onClose} title={title} size="lg">
      <ModalBody className="space-y-3">
        {loading && (
          <div className="flex items-center gap-2 text-sm text-ink-2 py-8 justify-center">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {t.storyReader.changesLoading}
          </div>
        )}

        {!loading && error && (
          <div className="py-6 text-center space-y-3">
            <p className="text-sm text-danger">{t.storyReader.changesLoadFailed}</p>
            <Button variant="secondary" size="sm" onClick={() => setAttempt((n) => n + 1)}>
              {t.storyReader.loadStateRetry}
            </Button>
          </div>
        )}

        {!loading && !error && data && (
          <>
            {data.playerChoice && (
              <p className="text-xs text-ink-2/70">
                <span className="text-ink-2">{t.storyReader.changesChoice}: </span>
                {data.playerChoice}
              </p>
            )}

            <Section
              title={t.storyReader.changesCharacters}
              icon={Users}
              count={data.newCharacters.length}
              empty={t.storyReader.changesNone}
            >
              <ul className="space-y-2" role="list">
                {data.newCharacters.map((c) => (
                  <li key={c.name} className="text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-ink">{c.name}</span>
                      <span className="text-ink-2/50">{c.role}</span>
                    </div>
                    {c.description && <p className="text-ink-2/60 mt-0.5 line-clamp-2">{c.description}</p>}
                  </li>
                ))}
              </ul>
            </Section>

            <Section
              title={t.storyReader.changesItems}
              icon={Package}
              count={data.newItems.length}
              empty={t.storyReader.changesNone}
            >
              <ul className="space-y-1" role="list">
                {data.newItems.map((it) => (
                  <li key={it.name} className="flex items-center justify-between text-xs">
                    <span className="text-ink">{it.name}</span>
                    <span className="text-ink-2/50">{it.rarity}</span>
                  </li>
                ))}
              </ul>
            </Section>

            <Section
              title={t.storyReader.changesSpecialItems}
              icon={Sparkles}
              count={data.newSpecialItems.length}
              empty={t.storyReader.changesNone}
            >
              <ul className="space-y-1" role="list">
                {data.newSpecialItems.map((s) => (
                  <li key={s.name} className="flex items-center justify-between text-xs">
                    <span className="text-ink">{s.name}</span>
                    <span className="text-ink-2/50">{s.category}</span>
                  </li>
                ))}
              </ul>
            </Section>

            <Section
              title={t.storyReader.changesOrganizations}
              icon={Building2}
              count={data.newOrganizations.length}
              empty={t.storyReader.changesNone}
            >
              <ul className="space-y-1" role="list">
                {data.newOrganizations.map((o) => (
                  <li key={o.name} className="flex items-center justify-between text-xs">
                    <span className="text-ink">{o.name}</span>
                    <span className="text-ink-2/50">{o.type}</span>
                  </li>
                ))}
              </ul>
            </Section>

            <Section
              title={t.storyReader.changesTravel}
              icon={MapPin}
              count={data.travel ? 1 : 0}
              empty={t.storyReader.changesNone}
            >
              {data.travel && (
                <p className="text-xs text-ink">
                  {t.storyReader.changesTravelTo.replace('{place}', data.travel.to)}
                </p>
              )}
            </Section>

            <p className="text-[11px] text-ink-2/50 flex items-center gap-1">
              <ScrollText className="h-3 w-3" aria-hidden="true" />
              {t.storyReader.changesHint}
            </p>
          </>
        )}
      </ModalBody>
    </Modal>
  );
}