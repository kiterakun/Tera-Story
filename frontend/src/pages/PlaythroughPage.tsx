import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useStoryStore } from '../stores/storyStore';
import { useTranslation } from '../i18n';
import { showSuccess, showError } from '../lib/toast';
import { Search, UserRound, Plus, ChevronLeft, Play, BookOpen, Trash2, ChevronRight } from 'lucide-react';
import * as playthroughApi from '../services/playthroughApi';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { Badge, Button, Card, Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle } from '../design-system';
import { getImageUrl } from '../utils/url';

/**
 * /worlds/:worldId/playthroughs/:id — the "info page" shown before pressing
 * Play. Like a film/series detail page, it gives the story premise and a short
 * cast list, not the full stat sheets (those live inside the playthrough).
 *
 * The `id` param is the single source of truth for every action on this page
 * (continue, delete, create character); the store is only a cache of the
 * loaded playthrough. Destructive confirmation uses the shared Modal
 * primitive so it gets a focus trap (W3-S06 must-do).
 */

/** Status badge styles by playthrough status (semantic tokens per theme). */
const STATUS_BADGE: Record<string, { rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'; labelKey: string }> = {
  active: { rarity: 'uncommon', labelKey: 'active' },
  completed: { rarity: 'rare', labelKey: 'completed' },
  paused: { rarity: 'common', labelKey: 'paused' },
};

export default function PlaythroughPage() {
  const t = useTranslation();
  const { worldId, id } = useParams<{ worldId: string; id: string }>();
  const navigate = useNavigate();
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  const currentPlaythrough = useStoryStore((s) => s.currentPlaythrough);
  const characters = useStoryStore((s) => s.characters);
  const arcs = useStoryStore((s) => s.arcs);
  const items = useStoryStore((s) => s.items);
  const specialItems = useStoryStore((s) => s.specialItems);
  const isLoading = useStoryStore((s) => s.isLoading);
  const fetchPlaythrough = useStoryStore((s) => s.fetchPlaythrough);
  const fetchCharacters = useStoryStore((s) => s.fetchCharacters);
  const fetchArcs = useStoryStore((s) => s.fetchArcs);
  const fetchItems = useStoryStore((s) => s.fetchItems);
  const fetchSpecialItems = useStoryStore((s) => s.fetchSpecialItems);

  useEffect(() => {
    if (id) {
      fetchPlaythrough(id);
      fetchCharacters(id);
      fetchArcs(id);
      fetchItems(id);
      fetchSpecialItems(id);
    }
  }, [id, fetchPlaythrough, fetchCharacters, fetchArcs, fetchItems, fetchSpecialItems]);

  const handleDeletePlaythrough = async () => {
    if (!id || !currentPlaythrough) return;
    setIsDeleting(true);
    try {
      await playthroughApi.deletePlaythrough(id);
      showSuccess(t.toast.playthroughDeleted);
      navigate(`/worlds/${worldId}`);
    } catch (err) {
      console.error('Failed to delete playthrough:', err);
      showError(t.toast.playthroughDeleteFailed);
      setIsDeleting(false);
      // Keep the confirmation open so the user can retry or cancel.
    }
  };

  const handleRename = async () => {
    if (!id || !renameValue.trim()) return;
    setIsUpdating(true);
    try {
      await playthroughApi.updatePlaythrough(id, { name: renameValue.trim() });
      await fetchPlaythrough(id);
      showSuccess(t.toast.playthroughUpdated ?? 'Playthrough updated');
      setRenameOpen(false);
    } catch (err) {
      console.error('Failed to rename playthrough:', err);
      showError(t.toast.playthroughUpdateFailed ?? 'Failed to update playthrough');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleStatusChange = async (status: 'active' | 'paused' | 'completed') => {
    if (!id) return;
    setIsUpdating(true);
    try {
      await playthroughApi.updatePlaythrough(id, { status });
      await fetchPlaythrough(id);
      showSuccess(t.toast.playthroughUpdated ?? 'Playthrough updated');
    } catch (err) {
      console.error('Failed to update playthrough status:', err);
      showError(t.toast.playthroughUpdateFailed ?? 'Failed to update playthrough');
    } finally {
      setIsUpdating(false);
    }
  };

  if (isLoading && !currentPlaythrough) {
    return (
      <div className="max-w-7xl mx-auto p-8">
        <LoadingSkeleton variant="playthrough" />
      </div>
    );
  }

  if (!currentPlaythrough) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 text-center pt-24">
        <Card variant="panel" className="p-10">
          <div className="w-16 h-16 rounded-2xl bg-surface-2 flex items-center justify-center mx-auto mb-5">
            <Search size={28} className="text-ink-2" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-display text-ink mb-4">{t.playthrough.notFound}</h2>
          <Button href={`/worlds/${worldId}`} variant="secondary">
            {t.playthrough.backToWorld}
          </Button>
        </Card>
      </div>
    );
  }

  const protagonist = characters.find((c) => c.role === 'protagonist');
  const npcs = characters.filter((c) => c.role === 'npc');
  const cast = protagonist ? [protagonist, ...npcs] : npcs;
  const characterCreateHref = `/worlds/${worldId}/playthroughs/${id}/characters/create`;
  const premise = currentPlaythrough.premise?.trim();
  const statusBadge = STATUS_BADGE[currentPlaythrough.status] ?? STATUS_BADGE.paused!;
  const statusLabel = (t.worldDetail as Record<string, string>)[statusBadge.labelKey] ?? currentPlaythrough.status;

  const premiseLabel = t.playthrough.premise ?? t.worldCreate?.premiseLabel ?? 'Story Premise';
  const castLabel = t.playthrough.currentCharacters ?? t.playthrough.keyNPCs ?? 'Characters';
  const factsLabel = t.playthrough.quickFacts ?? 'At a glance';
  const chaptersLabel = t.playthrough.chapters ?? t.playthrough.storyArcs ?? 'Chapters';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 animate-fade-in">
      <header className="mb-8">
        <Link
          to={`/worlds/${worldId}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-accent transition-colors duration-fast ease-standard focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md mb-3"
        >
          <ChevronLeft size={16} aria-hidden="true" />
          {t.playthrough.backToWorld}
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
          <div className="min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-3xl sm:text-4xl font-display text-ink">{currentPlaythrough.name}</h1>
              <Badge variant="rarity" rarity={statusBadge.rarity} size="sm" shape="square">
                {statusLabel}
              </Badge>
            </div>
            <p className="text-ink-2 mt-1 text-sm">
              {t.playthrough.created} {new Date(currentPlaythrough.createdAt).toLocaleDateString()}
            </p>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            {/* Continue uses the id from the URL, never a store value. */}
            <Button href={`/play/${id}`} variant="primary" leftIcon={<Play className="w-4 h-4" aria-hidden="true" />}>
              {t.playthrough.continueStory}
            </Button>
            {currentPlaythrough.status !== 'completed' && (
              <Button
                variant="secondary"
                onClick={() => handleStatusChange(currentPlaythrough.status === 'paused' ? 'active' : 'paused')}
                disabled={isUpdating}
              >
                {currentPlaythrough.status === 'paused'
                  ? (t.playthrough.resumePlaythrough ?? 'Resume')
                  : (t.playthrough.pausePlaythrough ?? 'Pause')}
              </Button>
            )}
            {currentPlaythrough.status !== 'completed' && (
              <Button
                variant="secondary"
                onClick={() => handleStatusChange('completed')}
                disabled={isUpdating}
              >
                {t.playthrough.completePlaythrough ?? 'Complete'}
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={() => { setRenameValue(currentPlaythrough.name); setRenameOpen(true); }}
              disabled={isUpdating}
            >
              {t.playthrough.renamePlaythrough ?? 'Rename'}
            </Button>
            <Button
              variant="ghost"
              onClick={() => setConfirmOpen(true)}
              disabled={isDeleting}
              className="text-ink-2 hover:text-danger"
              leftIcon={<Trash2 className="w-4 h-4" aria-hidden="true" />}
            >
              {t.playthrough.deletePlaythrough}
            </Button>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_0.65fr] gap-6">
        {/* Left — the short, movie-info style summary. No stat sheets here. */}
        <div className="space-y-6">
          <section aria-labelledby="playthrough-premise">
            <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
              <h2 id="playthrough-premise" className="text-lg font-display text-ink">{premiseLabel}</h2>
              <BookOpen className="w-4 h-4 text-ink-2" aria-hidden="true" />
            </div>
            <Card variant="panel" className="p-6">
              {premise ? (
                <p className="text-ink leading-relaxed font-read whitespace-pre-wrap">{premise}</p>
              ) : (
                <p className="text-ink-2 italic font-read">
                  {t.playthrough.noPremise ?? 'Chưa có tiền đề cho lượt chơi này.'}
                </p>
              )}
            </Card>
          </section>

          <section aria-labelledby="playthrough-cast">
            <div className="flex items-center justify-between border-b border-line pb-3 mb-4">
              <h2 id="playthrough-cast" className="text-lg font-display text-ink">{castLabel}</h2>
              <Link
                to={characterCreateHref}
                className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:text-accent/80 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md"
              >
                <Plus size={16} aria-hidden="true" />
                {t.playthrough.add}
              </Link>
            </div>

            {cast.length > 0 ? (
              <ul role="list" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {cast.map((character) => {
                  const roleLabel = character.role === 'protagonist'
                    ? t.playthrough.protagonist
                    : (t.characterCard?.npc ?? 'NPC');
                  const imageUrl = getImageUrl(character.imageUrl);
                  const detailsHref = `/worlds/${worldId}/playthroughs/${id}/characters/create?edit=${character._id}`;
                  return (
                    <li key={character._id} className="overflow-hidden rounded-xl border border-line bg-surface">
                      <div className="flex items-start gap-3 p-3">
                        {imageUrl ? (
                          <img
                            src={imageUrl}
                            alt={character.name}
                            className="h-16 w-16 shrink-0 rounded-lg object-cover border border-line"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-accent-soft border border-accent/20 text-accent"
                          >
                            <UserRound size={24} />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-ink truncate">{character.name}</span>
                            <span className="text-[10px] uppercase tracking-wider text-ink-2 shrink-0">{roleLabel}</span>
                          </div>
                          {character.description && (
                            <span className="mt-0.5 block text-xs text-ink-2 line-clamp-2">{character.description}</span>
                          )}
                        </div>
                      </div>
                      <Link
                        to={detailsHref}
                        className="flex items-center justify-end gap-1 border-t border-line px-3 py-2 text-xs font-medium text-accent hover:bg-accent/5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent min-h-[44px]"
                      >
                        {t.characterPanel.details}
                        <ChevronRight size={14} aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Card variant="outline" className="p-6 text-center border-dashed">
                <div className="mb-3">
                  <UserRound size={28} className="mx-auto text-ink-2" aria-hidden="true" />
                </div>
                <p className="text-ink-2 mb-3 text-sm">{t.playthrough.noProtagonist}</p>
                <Button href={characterCreateHref} variant="secondary" size="sm">
                  {t.playthrough.createProtagonist}
                </Button>
              </Card>
            )}
          </section>
        </div>

        {/* Right — quick facts + episode-style arc list. */}
        <div className="space-y-6">
          <section aria-labelledby="playthrough-facts">
            <h2 id="playthrough-facts" className="text-lg font-display text-ink border-b border-line pb-3 mb-4">
              {factsLabel}
            </h2>
            <Card variant="panel" className="p-5">
              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-2">{t.playthrough.created}</dt>
                  <dd className="text-ink tabular-nums">{new Date(currentPlaythrough.createdAt).toLocaleDateString()}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-2">{chaptersLabel}</dt>
                  <dd className="text-ink tabular-nums">{arcs.length}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-2">{t.playthrough.inventory}</dt>
                  <dd className="text-ink tabular-nums">{items.length}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-2">{t.playthrough.specialAbilities}</dt>
                  <dd className="text-ink tabular-nums">{specialItems.length}</dd>
                </div>
              </dl>
            </Card>
          </section>

          <section aria-labelledby="playthrough-arcs">
            <h2 id="playthrough-arcs" className="text-lg font-display text-ink border-b border-line pb-3 mb-4">
              {t.playthrough.storyArcs}
            </h2>
            {arcs.length > 0 ? (
              <ol role="list" className="space-y-3">
                {arcs.map((arc, idx) => (
                  <li key={arc._id} className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="flex items-center justify-center w-8 h-8 rounded-lg border border-line shrink-0 text-xs font-bold text-ink-2 bg-surface-2"
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1 rounded-xl border border-line bg-surface p-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-sm text-ink truncate">{arc.title}</h3>
                        <span className="text-[10px] text-ink-2 shrink-0">
                          {arc.status === 'completed' ? t.worldDetail.completed : t.worldDetail.active}
                        </span>
                      </div>
                      {arc.summary && <p className="text-xs text-ink-2 mt-1 line-clamp-2 font-read">{arc.summary}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <Card variant="panel" className="p-6 text-center">
                <div className="mb-3">
                  <BookOpen size={28} className="mx-auto text-ink-2" aria-hidden="true" />
                </div>
                <p className="text-ink-2 font-read text-sm">{t.playthrough.storyNotBegun}</p>
                <div className="mt-4">
                  <Button href={`/play/${id}`} variant="ghost" size="sm">
                    {t.playthrough.startFirstChapter}
                  </Button>
                </div>
              </Card>
            )}
          </section>
        </div>
      </div>

      {/* Rename modal */}
      <Modal
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        title={t.playthrough.renamePlaythrough ?? 'Rename'}
      >
        <ModalHeader>
          <ModalTitle id="playthrough-rename-title">{t.playthrough.renamePlaythrough ?? 'Rename'}</ModalTitle>
        </ModalHeader>
        <ModalBody>
          <input
            type="text"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            placeholder={t.playthrough.namePlaceholder ?? 'Playthrough name'}
            className="w-full bg-surface border border-line rounded-lg px-3 py-2 text-ink placeholder:text-ink-2/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            onKeyDown={(e) => { if (e.key === 'Enter') handleRename(); }}
          />
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" size="sm" onClick={() => setRenameOpen(false)}>
            {t.characterCreate.cancel}
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleRename}
            disabled={!renameValue.trim() || isUpdating}
          >
            {t.characterCreate.forgeCharacter ?? 'Save'}
          </Button>
        </ModalFooter>
      </Modal>

      {/* Delete confirmation — focus trapped (W3-S06 must-do). */}
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t.playthrough.deletePlaythrough}
        description={t.playthrough.deleteConfirmMsg.replace('{name}', currentPlaythrough.name)}
      >
        <ModalHeader>
          <ModalTitle id="playthrough-delete-title">{t.playthrough.deletePlaythrough}</ModalTitle>
        </ModalHeader>
        <ModalBody>
          <p className="text-sm text-ink-2">
            {t.playthrough.deleteConfirmMsg.replace('{name}', currentPlaythrough.name)}
          </p>
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" size="sm" onClick={() => setConfirmOpen(false)}>
            {t.characterCreate.cancel}
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={handleDeletePlaythrough}
            disabled={isDeleting}
            leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
          >
            {t.playthrough.deletePlaythrough}
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  );
}
