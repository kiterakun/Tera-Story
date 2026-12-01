import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useStoryStore } from '../stores/storyStore';
import { useTranslation } from '../i18n';
import { showSuccess, showError } from '../lib/toast';
import CharacterCard from '../components/CharacterCard';
import { Search, UserRound, Plus, ChevronLeft, Play, BookOpen, Trash2 } from 'lucide-react';
import { getImageUrl } from '../utils/url';
import * as playthroughApi from '../services/playthroughApi';
import { RetryImageButton } from '../components/RetryImageButton';
import { rarityText } from '../design-system/colors';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { Badge, Button, Card, Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle } from '../design-system';

/**
 * /worlds/:worldId/playthroughs/:id — playthrough detail.
 *
 * The `id` param is the single source of truth for every action on this
 * page (continue, delete, create character): the store is only a cache of
 * the loaded playthrough. Destructive confirmation uses the shared
 * Modal primitive so it gets a focus trap (W3-S06 must-do).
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
  const statusBadge = STATUS_BADGE[currentPlaythrough.status] ?? STATUS_BADGE.paused!;
  const statusLabel = (t.worldDetail as Record<string, string>)[statusBadge.labelKey] ?? currentPlaythrough.status;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 animate-fade-in">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <Link
            to={`/worlds/${worldId}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-accent transition-colors duration-fast ease-standard focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md mb-3"
          >
            <ChevronLeft size={16} aria-hidden="true" />
            {t.playthrough.backToWorld}
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl sm:text-4xl font-display text-ink">{currentPlaythrough.name}</h1>
            <Badge variant="rarity" rarity={statusBadge.rarity} size="sm" shape="square">
              {statusLabel}
            </Badge>
          </div>
          <p className="text-ink-2 mt-1 text-sm">
            {t.playthrough.created} {new Date(currentPlaythrough.createdAt).toLocaleDateString()}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 sm:self-start">
          {/* Continue uses the id from the URL, never a store value. */}
          <Button href={`/play/${id}`} variant="primary" leftIcon={<Play className="w-4 h-4" aria-hidden="true" />}>
            {t.playthrough.continueStory}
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-8">
        {/* Left Column: Characters */}
        <div className="lg:col-span-1 space-y-6">
          {/* Protagonist */}
          <section>
            <div className="flex items-center justify-between mb-4 border-b border-line pb-3">
              <h2 className="text-lg font-display text-ink">{t.playthrough.protagonist}</h2>
              {!protagonist && (
                <Link
                  to={`/worlds/${worldId}/playthroughs/${id}/characters/create`}
                  className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:text-accent/80 transition-colors"
                >
                  <Plus size={16} aria-hidden="true" />
                  {t.playthrough.create}
                </Link>
              )}
            </div>

            {protagonist ? (
              <CharacterCard character={protagonist} />
            ) : (
              <Card variant="outline" className="p-6 text-center border-dashed">
                <div className="mb-3">
                  <UserRound size={28} className="mx-auto text-ink-2" aria-hidden="true" />
                </div>
                <p className="text-ink-2 mb-3 text-sm">{t.playthrough.noProtagonist}</p>
                <Button href={`/worlds/${worldId}/playthroughs/${id}/characters/create`} variant="secondary" size="sm">
                  {t.playthrough.createProtagonist}
                </Button>
              </Card>
            )}
          </section>

          {/* NPCs */}
          <section>
            <div className="flex items-center justify-between mb-4 border-b border-line pb-3">
              <h2 className="text-lg font-display text-ink">{t.playthrough.keyNPCs}</h2>
              <Link
                to={`/worlds/${worldId}/playthroughs/${id}/characters/create`}
                className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:text-accent/80 transition-colors"
              >
                <Plus size={16} aria-hidden="true" />
                {t.playthrough.add}
              </Link>
            </div>

            {npcs.length > 0 ? (
              <div className="space-y-3">
                {npcs.map((npc) => (
                  <CharacterCard key={npc._id} character={npc} />
                ))}
              </div>
            ) : (
              <p className="text-ink-2 text-sm italic font-read">{t.playthrough.noNPCs}</p>
            )}
          </section>

          {/* Inventory */}
          <section>
            <div className="flex items-center justify-between mb-4 border-b border-line pb-3">
              <h2 className="text-lg font-display text-ink">{t.playthrough.inventory}</h2>
              <span className="text-xs text-ink-2">
                {items.length} {t.playthrough.itemCount}
              </span>
            </div>
            {items.length > 0 ? (
              <ul role="list" className="space-y-2">
                {items.map((item) => (
                  <li key={item._id} className="rounded-xl border border-line bg-surface p-3 flex items-center gap-3 hover:border-ink-2 transition-colors duration-fast ease-standard">
                    <div className="w-10 h-10 rounded-lg bg-bg border border-line flex items-center justify-center overflow-hidden shrink-0">
                      {item.imageUrl ? (
                        <img src={getImageUrl(item.imageUrl)} alt={item.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="text-xs text-ink-2 font-bold">{item.name.substring(0, 2).toUpperCase()}</span>
                          <RetryImageButton entityType="item" entityId={item._id} />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-ink font-medium truncate">{item.name}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium uppercase tracking-wider bg-surface-2 ${rarityText(item.rarity)}`}>
                          {(t.rarity as Record<string, string>)[item.rarity] || item.rarity}
                        </span>
                      </div>
                      <p className="text-xs text-ink-2 line-clamp-1">{item.description}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-2 text-sm italic font-read">{t.playthrough.noItems}</p>
            )}
          </section>

          {/* Special Items */}
          <section>
            <div className="flex items-center justify-between mb-4 border-b border-line pb-3">
              <h2 className="text-lg font-display text-ink">{t.playthrough.specialAbilities}</h2>
              <span className="text-xs text-ink-2">
                {specialItems.length} {t.playthrough.itemCount}
              </span>
            </div>
            {specialItems.length > 0 ? (
              <ul role="list" className="space-y-2">
                {specialItems.map((si) => (
                  <li key={si._id} className="rounded-xl border border-line bg-surface p-3 hover:border-ink-2 transition-colors duration-fast ease-standard">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm text-ink font-medium">{si.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent/10 text-accent font-medium uppercase tracking-wider">
                        {si.category}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium uppercase tracking-wider bg-surface-2 ${rarityText(si.rarity)}`}>
                        {(t.rarity as Record<string, string>)[si.rarity] || si.rarity}
                      </span>
                    </div>
                    <p className="text-xs text-ink-2 line-clamp-2">{si.description}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-2 text-sm italic font-read">{t.playthrough.noSpecialItems}</p>
            )}
          </section>
        </div>

        {/* Right Column: Arcs */}
        <div className="lg:col-span-2">
          <section>
            <h2 className="text-xl font-display text-ink mb-6 border-b border-line pb-3">
              {t.playthrough.storyArcs}
            </h2>

            {arcs.length > 0 ? (
              <ol role="list" className="space-y-4">
                {arcs.map((arc, idx) => (
                  <li key={arc._id} className="flex gap-4">
                    <div
                      className={
                        'flex items-center justify-center w-10 h-10 rounded-xl border-2 border-line shrink-0 z-10 ' +
                        (arc.status === 'completed'
                          ? 'bg-accent text-accent-ink'
                          : arc.status === 'active'
                            ? 'bg-accent/80 text-accent-ink'
                            : 'bg-surface-2 text-ink-2')
                      }
                      aria-hidden="true"
                    >
                      <span className="text-xs font-bold">{idx + 1}</span>
                    </div>
                    <Card variant="panel" className="flex-1 p-5">
                      <div className="flex justify-between items-start gap-2 mb-2">
                        <h3 className="font-display text-base text-ink">{arc.title}</h3>
                        <span className="text-xs text-ink-2 shrink-0">
                          {arc.status === 'completed' ? t.worldDetail.completed : t.worldDetail.active}
                        </span>
                      </div>
                      <p className="text-ink-2 text-sm font-read">{arc.summary || t.playthrough.storyUnfolds}</p>
                    </Card>
                  </li>
                ))}
              </ol>
            ) : (
              <Card variant="panel" className="p-10 text-center">
                <div className="mb-3">
                  <BookOpen size={28} className="mx-auto text-ink-2" aria-hidden="true" />
                </div>
                <p className="text-ink-2 font-read">{t.playthrough.storyNotBegun}</p>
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