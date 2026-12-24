/**
 * /drafts — listing of all locally-stored drafts (world, character, choice).
 *
 * Restore must land the user back in the context the draft came from
 * (W3-S06 must-do): a choice draft goes straight to that playthrough's
 * reader, a character draft to that playthrough's character form. The
 * draft data carries the id — nothing is inferred, so a restored draft
 * can never fall back to `/` or `/worlds`.
 *
 * Deleting a draft asks for confirmation in a focus-trapped modal.
 */

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, FileText, Trash2 } from 'lucide-react';
import { useTranslation } from '../i18n';
import { useDraftStore, type DraftEntry, type Draft } from '../stores/draftStore';
import { Badge, Button, Card, Modal, ModalBody, ModalFooter } from '../design-system';
import '../components/worlds/worlds-hero.css';

/** Extract the playthrough id a draft belongs to, if it carries one. */
function playthroughIdOf(entry: DraftEntry & { id: string }): string | null {
  const d = entry.data as Draft & { playthroughId?: unknown; worldId?: unknown };
  if (typeof d.playthroughId === 'string' && d.playthroughId) return d.playthroughId;
  return null;
}

/** Extract the world id a draft belongs to, if it carries one. */
function worldIdOf(entry: DraftEntry & { id: string }): string | null {
  const d = entry.data as Draft & { playthroughId?: unknown; worldId?: unknown };
  if (typeof d.worldId === 'string' && d.worldId) return d.worldId;
  return null;
}

/** Human-readable summary line for a draft row. */
function describeDraft(entry: DraftEntry & { id: string }, t: ReturnType<typeof useTranslation>): string {
  const d = entry.data as unknown as Record<string, unknown>;
  if (entry.kind === 'world') {
    return (d.name as string) || t.drafts.untitledWorld;
  }
  if (entry.kind === 'character') {
    return (d.name as string) || t.drafts.untitledCharacter;
  }
  return ((d.choice as string) ?? '').slice(0, 80) || t.drafts.emptyChoice;
}

function formatKindLabel(entry: DraftEntry & { id: string }, t: ReturnType<typeof useTranslation>): string {
  switch (entry.kind) {
    case 'world':
      return t.worldCreate.title;
    case 'character':
      return t.characterCreate.title;
    default:
      return t.drafts.choiceDraft;
  }
}

/**
 * Where restoring this draft should take the user.
 *
 * Both ids must come from the draft itself: a draft that lost its
 * context (or predates W3-S06) returns null and the row shows the
 * "no context" note rather than a link to a broken route.
 */
function restoreTarget(entry: DraftEntry & { id: string }): string | null {
  const playthroughId = playthroughIdOf(entry);
  if (!playthroughId) return null;
  if (entry.kind === 'choice') return `/play/${playthroughId}`;
  const worldId = worldIdOf(entry);
  if (!worldId) return null;
  return `/worlds/${worldId}/playthroughs/${playthroughId}/characters/create`;
}

function formatUpdated(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function DraftsPage() {
  const t = useTranslation();
  const world = useDraftStore((s) => s.world);
  const character = useDraftStore((s) => s.character);
  const choices = useDraftStore((s) => s.choices);
  const listAll = useDraftStore((s) => s.listAll);
  const clearWorld = useDraftStore((s) => s.clearWorld);
  const clearCharacter = useDraftStore((s) => s.clearCharacter);
  const clearChoice = useDraftStore((s) => s.clearChoice);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const drafts = useMemo(() => listAll(), [listAll, world, character, choices]);

  const [pendingDiscard, setPendingDiscard] = useState<(DraftEntry & { id: string }) | null>(null);

  const discard = (entry: DraftEntry & { id: string }) => {
    if (entry.kind === 'world') clearWorld();
    else if (entry.kind === 'character') clearCharacter();
    else clearChoice(entry.id);
    setPendingDiscard(null);
  };

  const pendingLabel = useMemo(
    () => (pendingDiscard ? describeDraft(pendingDiscard, t) : ''),
    [pendingDiscard, t],
  );

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 sm:py-12">
      <header className="mb-8 border-b border-line pb-6">
        <p className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-accent">
          {t.worldList.eyebrow}
        </p>
        <h1 className="text-3xl sm:text-4xl font-display font-medium tracking-tight text-ink mt-1">
          {t.drafts.title}
        </h1>
        <p className="text-ink-2 mt-2 text-sm leading-relaxed">{t.drafts.subtitle}</p>
      </header>

      {drafts.length === 0 ? (
        <Card variant="panel" className="p-10 sm:p-12 text-center rounded-[var(--radius-card,var(--radius-lg))]">
          <div className="w-14 h-14 rounded-2xl bg-surface-2 border border-line flex items-center justify-center mx-auto mb-4">
            <FileText className="h-6 w-6 text-ink-2" aria-hidden="true" />
          </div>
          <p className="text-ink-2 text-sm">{t.drafts.empty}</p>
          <Link
            to="/worlds"
            className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline underline-offset-4 min-h-[44px]"
          >
            {t.worldList.title}
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </Card>
      ) : (
        <ul role="list" className="divide-y divide-line border-y border-line">
          {drafts.map((entry) => {
            const target = restoreTarget(entry);
            const label = describeDraft(entry, t);
            return (
              <li
                key={entry.id}
                className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <Badge variant="rarity" rarity="common" size="sm" shape="square">
                    {formatKindLabel(entry, t)}
                  </Badge>
                  <p className="mt-1.5 font-read text-lg text-ink truncate">{label}</p>
                  <p className="mt-0.5 text-xs text-ink-2 tabular-nums">
                    {t.drafts.saved} · {formatUpdated(entry.updatedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPendingDiscard(entry)}
                    aria-label={`${t.layout.autosaveDiscard} — ${label}`}
                    className="text-ink-2 hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  {target ? (
                    <Link
                      to={target}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-[var(--radius,var(--radius-md))] border border-line bg-surface text-sm font-medium text-ink hover:border-accent hover:text-accent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                    >
                      {t.drafts.resume}
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  ) : (
                    <span className="self-center text-xs text-ink-2 px-2">
                      {t.drafts.noContext}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={Boolean(pendingDiscard)}
        onClose={() => setPendingDiscard(null)}
        title={t.drafts.deleteTitle}
        description={t.drafts.deleteConfirm.replace('{name}', pendingLabel)}
      >
        <ModalBody>
          <p className="text-sm text-ink-2">
            {t.drafts.deleteConfirm.replace('{name}', pendingLabel)}
          </p>
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" size="sm" onClick={() => setPendingDiscard(null)}>
            {t.drafts.cancel}
          </Button>
          <Button variant="danger" size="sm" onClick={() => pendingDiscard && discard(pendingDiscard)}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {t.drafts.discard}
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  );
}
