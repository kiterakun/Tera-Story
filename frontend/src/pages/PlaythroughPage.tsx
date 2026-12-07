import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useStoryStore } from '../stores/storyStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useTranslation } from '../i18n';
import { showSuccess, showError } from '../lib/toast';
import { Search, UserRound, Plus, Play, BookOpen, Trash2, ChevronRight } from 'lucide-react';
import * as playthroughApi from '../services/playthroughApi';
import { getMapTree, type MapNode } from '../services/mapApi';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { Badge, Button, Card, Input, Modal, ModalBody, ModalFooter } from '../design-system';
import { EntityDetailModal, type EntityData } from '../components/EntityDetailModal';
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

/**
 * Playthrough status is a status, not a rarity. The Badge status palette has
 * active / injured / missing / dead; paused maps to the warning (`injured`)
 * style and completed to the neutral (`missing`) style — the primitive has no
 * dedicated "completed" status kind.
 */
interface StatusBadge {
  status: 'active' | 'injured' | 'missing';
  labelKey: string;
}

const STATUS_BADGE: Record<string, StatusBadge> = {
  active: { status: 'active', labelKey: 'active' },
  paused: { status: 'injured', labelKey: 'paused' },
  completed: { status: 'missing', labelKey: 'completed' },
};
const DEFAULT_STATUS_BADGE: StatusBadge = { status: 'missing', labelKey: 'paused' };

export default function PlaythroughPage() {
  const t = useTranslation();
  const { worldId, id } = useParams<{ worldId: string; id: string }>();
  const navigate = useNavigate();
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [detailsFailed, setDetailsFailed] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  // Character details open in the shared modal (like the game panel) instead
  // of navigating to the create/edit form.
  const [detailEntity, setDetailEntity] = useState<EntityData | null>(null);
  const [mapNodes, setMapNodes] = useState<MapNode[]>([]);
  // Format dates in the active UI language, not the browser default.
  const language = useSettingsStore((s) => s.settings?.language);
  const dateLocale = language === 'vi' ? 'vi-VN' : 'en-US';
  const formatDate = (iso: string) => new Date(iso).toLocaleDateString(dateLocale);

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
    if (!id) return;
    let cancelled = false;
    setLoadFailed(false);
    setDetailsFailed(false);
    void fetchPlaythrough(id).catch((error: unknown) => {
      if (cancelled) return;
      console.error('Failed to load playthrough:', error);
      setLoadFailed(true);
    });
    void Promise.all([
      fetchCharacters(id),
      fetchArcs(id),
      fetchItems(id),
      fetchSpecialItems(id),
    ]).catch((error: unknown) => {
      if (!cancelled) {
        console.error('Failed to load playthrough details:', error);
        setDetailsFailed(true);
      }
    });
    return () => { cancelled = true; };
  }, [id, loadAttempt, fetchPlaythrough, fetchCharacters, fetchArcs, fetchItems, fetchSpecialItems]);

  // Load the multiverse map tree (for the current-location card).
  useEffect(() => {
    if (!worldId) return;
    let cancelled = false;
    setMapFailed(false);
    void getMapTree(worldId, id)
      .then((tree) => { if (!cancelled) setMapNodes(tree.nodes); })
      .catch((error: unknown) => {
        if (!cancelled) {
          console.error('Failed to load map tree:', error);
          setMapFailed(true);
        }
      });
    return () => { cancelled = true; };
  }, [worldId, id, loadAttempt]);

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
      showSuccess(t.toast.playthroughUpdated);
      setRenameOpen(false);
    } catch (err) {
      console.error('Failed to rename playthrough:', err);
      showError(t.toast.playthroughUpdateFailed);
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
      showSuccess(t.toast.playthroughUpdated);
    } catch (err) {
      console.error('Failed to update playthrough status:', err);
      showError(t.toast.playthroughUpdateFailed);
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

  if (loadFailed && !currentPlaythrough) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 text-center pt-24">
        <Card variant="panel" className="p-10">
          <div className="w-16 h-16 rounded-2xl bg-surface-2 flex items-center justify-center mx-auto mb-5">
            <Search size={28} className="text-ink-2" aria-hidden="true" />
          </div>
          <p role="alert" className="text-sm text-danger mb-4">{t.toast.loadFailed}</p>
          <Button variant="secondary" onClick={() => setLoadAttempt((n) => n + 1)}>
            {t.playthrough.retry}
          </Button>
        </Card>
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
  const statusBadge = STATUS_BADGE[currentPlaythrough.status] ?? DEFAULT_STATUS_BADGE;
  const statusLabel = (t.worldDetail as unknown as Record<string, string>)[statusBadge.labelKey] ?? currentPlaythrough.status;

  const premiseLabel = t.playthrough.premise ?? t.worldCreate.premiseLabel;
  const castLabel = t.playthrough.currentCharacters ?? t.playthrough.keyNPCs;
  const factsLabel = t.playthrough.quickFacts;
  const chaptersLabel = t.playthrough.chapters ?? t.playthrough.storyArcs;

  const nodeById = new Map(mapNodes.map((n) => [n._id, n]));
  const currentNode = currentPlaythrough.currentNodeId ? nodeById.get(currentPlaythrough.currentNodeId) : undefined;
  const travel = currentPlaythrough.travelStatus;
  const travelDest = travel?.toNodeId ? nodeById.get(travel.toNodeId) : undefined;
  // Undiscovered places stay unnamed here too (PlayMap masks them) — never
  // leak name/tier/area/description before discovery.
  const displayNodeName = (n: MapNode) =>
    n.status === 'undiscovered' ? t.map.status.undiscovered : n.name;
  const hasMultiverseMap = mapNodes.length > 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 animate-fade-in">
      <header className="mb-8">
        {/* The "back to world" link is owned by PlaythroughContextBar; a
            second one here pointed at a different target (/worlds/:worldId
            vs /worlds) and stacked two "back" links. */}

        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
          <div className="min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-3xl sm:text-4xl font-display text-ink">{currentPlaythrough.name}</h1>
              <Badge variant="status" status={statusBadge.status} size="sm" shape="square">
                {statusLabel}
              </Badge>
            </div>
            {/* "Created" is shown once, in the quick-facts list below. */}
          </div>

          {/* Responsive action cluster: two columns on narrow screens, a
              wrapping row on wider ones. Every action keeps the Button
              primitive's >=44px target. */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end sm:gap-3">
            {/* Continue uses the id from the URL, never a store value. */}
            <Button href={`/play/${id}`} variant="primary" size="sm" leftIcon={<Play className="w-4 h-4" aria-hidden="true" />}>
              {t.playthrough.continueStory}
            </Button>
            {currentPlaythrough.status !== 'completed' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleStatusChange(currentPlaythrough.status === 'paused' ? 'active' : 'paused')}
                disabled={isUpdating}
              >
                {currentPlaythrough.status === 'paused'
                  ? (t.playthrough.resumePlaythrough)
                  : (t.playthrough.pausePlaythrough)}
              </Button>
            )}
            {currentPlaythrough.status !== 'completed' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleStatusChange('completed')}
                disabled={isUpdating}
              >
                {t.playthrough.completePlaythrough}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { setRenameValue(currentPlaythrough.name); setRenameOpen(true); }}
              disabled={isUpdating}
            >
              {t.playthrough.renamePlaythrough}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirmOpen(true)}
              disabled={isDeleting}
              className="col-span-2 text-ink-2 hover:text-danger sm:col-span-1"
              leftIcon={<Trash2 className="w-4 h-4" aria-hidden="true" />}
            >
              {t.playthrough.deletePlaythrough}
            </Button>
          </div>
        </div>
      </header>

      {(detailsFailed || mapFailed) && (
        <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/[0.06] px-4 py-3">
          <p className="text-sm text-danger">{t.toast.loadFailed}</p>
          <Button variant="secondary" size="sm" onClick={() => setLoadAttempt((n) => n + 1)}>
            {t.playthrough.retry}
          </Button>
        </div>
      )}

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
                  {t.playthrough.noPremise}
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
                    : (t.characterCard.npc);
                  const imageUrl = getImageUrl(character.imageUrl);
                  return (
                    <li key={character._id} className="flex flex-col h-36 overflow-hidden rounded-xl border border-line bg-surface">
                      <div className="flex items-start gap-3 p-3 flex-1 min-h-0 overflow-hidden">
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
                            <span className="mt-0.5 text-xs text-ink-2 line-clamp-2">{character.description}</span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDetailEntity({ type: 'character', data: character })}
                        aria-label={`${t.characterPanel.details} — ${character.name}`}
                        className="flex items-center justify-end gap-1 border-t border-line px-3 py-2 text-xs font-medium text-accent hover:bg-accent/5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent min-h-[44px] shrink-0"
                      >
                        {t.characterPanel.details}
                        <ChevronRight size={14} aria-hidden="true" />
                      </button>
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
          {hasMultiverseMap && (currentNode || travelDest) && (
            <section aria-labelledby="playthrough-location">
              <h2 id="playthrough-location" className="text-lg font-display text-ink border-b border-line pb-3 mb-4">
                {t.playthrough.currentLocation}
              </h2>
              <Card variant="panel" className="p-5 space-y-3">
                {travelDest ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-warning/15 text-warning border border-warning/30">
                      {t.playthrough.traveling}
                    </span>
                    <span className="text-sm text-ink">
                      {t.playthrough.travelingTo.replace('{name}', displayNodeName(travelDest))}{' '}
                      {travelDest.status !== 'undiscovered' && (
                        <span className="text-xs text-ink-2">
                          ({t.playthrough.tiers[travelDest.tierType as keyof typeof t.playthrough.tiers] ?? travelDest.tierType})
                        </span>
                      )}
                    </span>
                  </div>
                ) : null}
                {currentNode ? (
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {currentNode.status !== 'undiscovered' && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent-soft text-accent border border-accent">
                          {t.playthrough.tiers[currentNode.tierType as keyof typeof t.playthrough.tiers] ?? currentNode.tierType}
                        </span>
                      )}
                      <span className="text-sm font-medium text-ink">{displayNodeName(currentNode)}</span>
                    </div>
                    {currentNode.status !== 'undiscovered' && currentNode.area ? (
                      <p className="text-xs text-ink-2">
                        {t.playthrough.areaLabel
                          .replace('{area}', String(Math.round(currentNode.area)))
                          .replace('{unit}', currentNode.areaUnit || 'km²')}
                      </p>
                    ) : null}
                    {currentNode.status !== 'undiscovered' && currentNode.description ? (
                      <p className="text-xs text-ink-2 line-clamp-2 font-read">{currentNode.description}</p>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-sm text-ink-2">{t.playthrough.locationUnknown}</p>
                )}
              </Card>
            </section>
          )}
          <section aria-labelledby="playthrough-facts">
            <h2 id="playthrough-facts" className="text-lg font-display text-ink border-b border-line pb-3 mb-4">
              {factsLabel}
            </h2>
            <Card variant="panel" className="p-5">
              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-2">{t.playthrough.created}</dt>
                  <dd className="text-ink tabular-nums">{formatDate(currentPlaythrough.createdAt)}</dd>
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
        title={t.playthrough.renamePlaythrough}
      >
        <ModalBody>
          <Input
            label={t.playthrough.namePlaceholder}
            type="text"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            placeholder={t.playthrough.namePlaceholder}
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
            {t.playthrough.save}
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

      {/* Character details — shared modal (no dedicated detail route exists). */}
      <EntityDetailModal entity={detailEntity} onClose={() => setDetailEntity(null)} />
    </div>
  );
}
