import { useEffect, useState } from 'react';
import { Spinner } from '../design-system/Spinner';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { useWorldStore } from '../stores/worldStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useTranslation } from '../i18n';
import { showSuccess, showError } from '../lib/toast';
import { Search, BookOpen, Plus, Calendar, Play, Trash2, Share2, Copy, Globe, Lock, Pencil } from 'lucide-react';
import * as playthroughApi from '../services/playthroughApi';
import type { Playthrough } from '../services/playthroughApi';
import { updateWorld, type World, type ResourceTemplate, type SpecialItemTemplate } from '../services/worldApi';
import type { OrganizationTemplate } from '../types/entities';
import { ResourceTemplatesStep } from '../components/world-create/ResourceTemplatesStep';
import { SpecialItemTemplatesStep } from '../components/world-create/SpecialItemTemplatesStep';
import { OrganizationTemplatesStep } from '../components/world-create/OrganizationTemplatesStep';
import {
  createShareToken,
  createWorldShare,
  deleteWorldShare,
  getWorldShare,
  type WorldShareInfo,
} from '../services/shareApi';
import { isShareToken, shareUrlFor } from '../components/share/share.contract';
import { getMapTree, type MapNode } from '../services/mapApi';
import { RetryImageButton } from '../components/RetryImageButton';
import { CollapsedList } from '../components/CollapsedList';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { ResourceTemplateSummary } from '../components/ResourceTemplateSummary';
import { getImageUrl } from '../utils/url';
import { scrollToSection } from '../utils/scrollToSection';
import { Button, Card, cn } from '../design-system';
import { Input, Textarea } from '../design-system';
import { Modal, ModalBody, ModalFooter } from '../design-system';
import { BookplateFallback } from '../components/journal/BookplateFallback';
import '../components/worlds/worlds-hero.css';

/**
 * Status colour comes from the semantic tokens now. The old map used raw
 * green/amber/ink Tailwind palettes, which do not adapt across the five
 * themes (voyage/ink/sky/ember/astra).
 */
const statusStyle: Record<string, string> = {
  active: 'border-success/40 bg-success/10 text-success',
  paused: 'border-warning/40 bg-warning/10 text-warning',
  completed: 'border-line bg-surface-2 text-ink-2',
};

export default function WorldDetailPage() {
  const t = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentWorld, currentWorldTemplates, isLoading, fetchWorld, deleteWorld } = useWorldStore();

  const [playthroughs, setPlaythroughs] = useState<Playthrough[]>([]);
  const [isLoadingPlaythroughs, setIsLoadingPlaythroughs] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [playthroughsError, setPlaythroughsError] = useState(false);
  const [premise, setPremise] = useState('');
  // Spawn branch picker: direct children of the world root(s); null = not
  // loaded yet, [] = no candidates (backend generates the spawn region).
  const [spawnOptions, setSpawnOptions] = useState<Array<{ id: string; label: string }> | null>(null);
  const [spawnNodeId, setSpawnNodeId] = useState('');

  useEffect(() => {
    if (!showCreateModal || !id) return;
    let cancelled = false;
    getMapTree(id)
      .then((tree) => {
        if (cancelled) return;
        const nodes = (tree.nodes ?? []).filter((n) => !n.archivedAt);
        const byId = new Map(nodes.map((n) => [n._id, n]));
        const isRoot = (n: MapNode) => !n.parentId || !byId.has(n.parentId);
        const roots = nodes.filter(isRoot);
        const rootIds = new Set(roots.map((r) => r._id));
        const childrenOf = new Map<string, MapNode[]>();
        for (const n of nodes) {
          if (n.parentId && byId.has(n.parentId)) {
            const arr = childrenOf.get(n.parentId) ?? [];
            arr.push(n);
            childrenOf.set(n.parentId, arr);
          }
        }
        const branchOf = (node: MapNode): string | null => {
          let cur: MapNode = node;
          const seen = new Set<string>();
          while (!rootIds.has(cur._id)) {
            if (seen.has(cur._id)) return null;
            seen.add(cur._id);
            const pid = cur.parentId;
            if (!pid || !byId.has(pid)) return cur._id;
            const parent = byId.get(pid)!;
            if (rootIds.has(parent._id)) return cur._id;
            cur = parent;
          }
          return cur._id;
        };
        const rootNameOf = (node: MapNode): string => {
          let cur = node;
          const seen = new Set<string>();
          while (!isRoot(cur) && cur.parentId && byId.has(cur.parentId) && !seen.has(cur._id)) {
            seen.add(cur._id);
            cur = byId.get(cur.parentId)!;
          }
          return cur.name;
        };
        const dangerOf = (n: MapNode): number => {
          const d = (n.mandatory as { dangerLevel?: unknown } | undefined)?.dangerLevel;
          return typeof d === 'number' && Number.isFinite(d) ? d : 999;
        };
        const regions = nodes
          .filter((n) => n.tierType === 'region')
          .sort((a, b) => dangerOf(a) - dangerOf(b) || a.name.localeCompare(b.name));
        const safestBranch = regions.length > 0 ? branchOf(regions[0]!) : null;

        const candidateIds = new Set<string>();
        for (const r of roots) for (const c of childrenOf.get(r._id) ?? []) candidateIds.add(c._id);
        if (safestBranch) candidateIds.add(safestBranch);
        const options = nodes
          .filter((n) => candidateIds.has(n._id))
          .map((n) => ({
            id: n._id,
            label: rootIds.has(n._id) ? n.name : `${rootNameOf(n)} › ${n.name}`,
          }));
        setSpawnOptions(options);
        setSpawnNodeId((prev) =>
          options.some((o) => o.id === prev)
            ? prev
            : safestBranch && options.some((o) => o.id === safestBranch)
              ? safestBranch
              : (options[0]?.id ?? ''),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setSpawnOptions([]);
          setSpawnNodeId('');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [showCreateModal, id]);
  // Date formatting follows the active UI language (same locale pattern as
  // GalleryPage / AchievementsPage), not the browser's default locale.
  const language = useSettingsStore((s) => s.settings?.language);
  const dateLocale = language === 'vi' ? 'vi-VN' : 'en-US';
  const formatDate = (iso: string) => new Date(iso).toLocaleDateString(dateLocale);
  // Pending destructive confirmations, shown via the shared focus-trapped Modal
  // (replaces the native window.confirm used previously).
  const [pendingDeletePlaythrough, setPendingDeletePlaythrough] = useState<{ id: string; name: string } | null>(null);
  const [confirmDeleteWorld, setConfirmDeleteWorld] = useState(false);
  // Edit-world modal (name / description / genre / area). Backend PUT /worlds/:id
  // returns 409 once the world has playthroughs, so the form is disabled then.
  const [showEditModal, setShowEditModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editGenre, setEditGenre] = useState<World['genre']>('fantasy');
  const [editTotalArea, setEditTotalArea] = useState<number | undefined>(undefined);
  const [editAreaUnit, setEditAreaUnit] = useState('');
  const [editResources, setEditResources] = useState<ResourceTemplate[]>([]);
  const [editSpecialItemTemplates, setEditSpecialItemTemplates] = useState<SpecialItemTemplate[]>([]);
  const [editOrganizationTemplates, setEditOrganizationTemplates] = useState<OrganizationTemplate[]>([]);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  // World sharing (public/discoverable) + per-playthrough share links.
  const [shareInfo, setShareInfo] = useState<WorldShareInfo | null>(null);
  const [isShareBusy, setIsShareBusy] = useState(false);
  const isWorldPublic = shareInfo?.visibility === 'public';
  const worldShareUrl =
    isWorldPublic && shareInfo?.token && isShareToken(shareInfo.token)
      ? shareUrlFor(shareInfo.token, window.location.origin)
      : '';

  // Sections are stacked on one scroll page; the AppHeader segment links
  // (#section-overview / #section-playthroughs) scroll via the hash effect
  // below. No in-page tab state.
  // The world name shown under the header breadcrumb resolves from the
  // store, keyed off the verified URL id — never the playthrough id.

  useEffect(() => {
    if (id) {
      fetchWorld(id).catch(console.error);
      loadPlaythroughs(id);
      getWorldShare(id)
        .then(setShareInfo)
        .catch(() => setShareInfo(null));
    }
  }, [id, fetchWorld]);

  const handleToggleWorldShare = async () => {
    if (!id) return;
    setIsShareBusy(true);
    try {
      const info = isWorldPublic ? await deleteWorldShare(id) : await createWorldShare(id);
      setShareInfo(info);
      showSuccess(isWorldPublic ? t.worldDetail.worldShare.unshared : t.worldDetail.worldShare.shared);
    } catch {
      showError(t.worldDetail.worldShare.shareFailed);
    } finally {
      setIsShareBusy(false);
    }
  };

  const handleCopyWorldLink = async () => {
    if (!worldShareUrl) return;
    try {
      await navigator.clipboard.writeText(worldShareUrl);
      showSuccess(t.worldDetail.worldShare.copied);
    } catch {
      showError(t.worldDetail.worldShare.shareFailed);
    }
  };

  const handleSharePlaythrough = async (ptId: string) => {
    if (!isWorldPublic) {
      showError(t.worldDetail.worldShare.shareFirst);
      return;
    }
    try {
      const { token } = await createShareToken(ptId);
      if (!isShareToken(token)) throw new Error('bad token');
      await navigator.clipboard.writeText(shareUrlFor(token, window.location.origin));
      showSuccess(t.worldDetail.worldShare.playthroughShared);
    } catch {
      showError(t.worldDetail.worldShare.playthroughShareFailed);
    }
  };

  // If the world has no image yet (generation queued/in progress), poll a few
  // times so the freshly generated image appears without a manual refresh.
  // Otherwise the placeholder's "Regenerate" button stays visible and invites
  // duplicate generation clicks (the page never learns the image is ready).
  const worldLoaded = Boolean(currentWorld);
  const worldHasImage = Boolean(currentWorld?.imageUrl);
  useEffect(() => {
    if (!id || !worldLoaded || worldHasImage) return;
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      fetchWorld(id).catch(() => {});
      if (attempts >= 24) clearInterval(timer); // ~2 min, then stop
    }, 5000);
    return () => clearInterval(timer);
  }, [id, worldLoaded, worldHasImage, fetchWorld]);

  // AppHeader segment tabs link to #section-overview / #section-playthroughs.
  // React Router navigates via pushState, so the browser never performs its
  // native anchor jump — this page must scroll itself (regression: the tabs
  // highlighted but the viewport stayed put). `worldLoaded` in the deps makes
  // a deep/cross-page link scroll once the sections render past the loading
  // skeleton; keying on the boolean (not the world object) keeps the image
  // poll above from yanking the viewport back on every refetch.
  useEffect(() => {
    if (!id || !worldLoaded) return;
    const targetId = location.hash.replace('#', '');
    if (targetId !== 'section-overview' && targetId !== 'section-playthroughs') return;
    scrollToSection(targetId);
  }, [id, worldLoaded, location.hash]);

  const loadPlaythroughs = async (worldId: string) => {
    setIsLoadingPlaythroughs(true);
    try {
      const list = await playthroughApi.listPlaythroughs(worldId);
      setPlaythroughs(list);
      setPlaythroughsError(false);
    } catch (error) {
      console.error('Failed to load playthroughs:', error);
      setPlaythroughsError(true);
    } finally {
      setIsLoadingPlaythroughs(false);
    }
  };

  const handleCreatePlaythrough = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !newName.trim()) return;

    setIsCreating(true);
    try {
      const created = await playthroughApi.createPlaythrough(
        id,
        newName.trim(),
        premise.trim() || undefined,
        spawnNodeId || undefined
      );
      setShowCreateModal(false);
      setNewName('');
      setPremise('');
      setSpawnNodeId('');
      setSpawnOptions(null);
      showSuccess(t.toast.playthroughCreated);
      navigate(`/worlds/${id}/playthroughs/${created._id}`);
    } catch (error) {
      console.error('Failed to create playthrough:', error);
      showError(t.toast.playthroughCreateFailed);
      setIsCreating(false);
    }
  };

  const handleDeletePlaythrough = async (ptId: string) => {
    try {
      await playthroughApi.deletePlaythrough(ptId);
      showSuccess(t.toast.playthroughDeleted);
      if (id) loadPlaythroughs(id);
    } catch (err) {
      console.error('Failed to delete playthrough:', err);
      showError(t.toast.playthroughDeleteFailed);
    }
  };

  const handleDelete = async () => {
    if (!currentWorld) return;
    try {
      await deleteWorld(currentWorld._id);
      showSuccess(t.toast.worldDeleted);
      navigate('/worlds');
    } catch (error) {
      console.error('Failed to delete world:', error);
      showError(t.toast.worldDeleteFailed);
    }
  };

  const openEditModal = () => {
    if (!currentWorld) return;
    setEditName(currentWorld.name);
    setEditDescription(currentWorld.description ?? '');
    setEditGenre(currentWorld.genre);
    setEditTotalArea(currentWorld.totalArea);
    setEditAreaUnit(currentWorld.areaUnit || 'km²');
    setEditResources(currentWorld.resourceTemplates ?? []);
    setEditSpecialItemTemplates(
      currentWorldTemplates.map((tpl) => ({
        category: tpl.category,
        description: tpl.description ?? '',
        fields: tpl.fields ?? [],
      })),
    );
    setEditOrganizationTemplates(currentWorld.organizationTemplates ?? []);
    setShowEditModal(true);
  };

  // A world can never be edited back to an empty template kind (mirrors the
  // backend min(1) rule): each kind needs ≥1 named entry, orgs ≥1 stat each.
  const editTemplatesValid =
    editResources.some((r) => r.key.trim().length > 0) &&
    editSpecialItemTemplates.some((tpl) => tpl.category.trim().length > 0) &&
    editOrganizationTemplates.some(
      (tpl) => tpl.type.trim().length > 0 && (tpl.defaultStats?.length ?? 0) > 0,
    );

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentWorld || !editName.trim() || !editTemplatesValid) return;
    setIsSavingEdit(true);
    try {
      const payload: Parameters<typeof updateWorld>[1] = {
        name: editName.trim(),
        description: editDescription,
        genre: editGenre,
        resourceTemplates: editResources,
        organizationTemplates: editOrganizationTemplates.filter(
          (tpl) => tpl.type.trim() && (tpl.defaultStats?.length ?? 0) > 0,
        ),
        specialItemTemplates: editSpecialItemTemplates
          .filter((tpl) => tpl.category.trim())
          .map((tpl) => ({
            category: tpl.category,
            description: tpl.description,
            fields: tpl.fields,
          })) as unknown as SpecialItemTemplate[],
      };
      // Area only meaningful for planet / super-continent scales.
      if (currentWorld.mapScale !== 'multiverse' && currentWorld.mapScale !== 'world') {
        payload.totalArea = editTotalArea;
        payload.areaUnit = editAreaUnit.trim() || 'km²';
      }
      await updateWorld(currentWorld._id, payload);
      await fetchWorld(currentWorld._id);
      setShowEditModal(false);
      showSuccess(t.worldDetail.editWorld.saved);
    } catch {
      showError(t.worldDetail.editWorld.saveFailed);
    } finally {
      setIsSavingEdit(false);
    }
  };

  if (isLoading && !currentWorld) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        <LoadingSkeleton variant="detail" />
      </div>
    );
  }

  if (!currentWorld) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 pt-24 text-center">
        <div className="w-16 h-16 rounded-2xl bg-surface-2 flex items-center justify-center mx-auto mb-5">
          <Search size={28} className="text-ink-2" aria-hidden="true" />
        </div>
        <h2 className="text-2xl font-display text-ink mb-4">{t.worldDetail.worldNotFound}</h2>
        <Link to="/worlds" className="text-sm font-medium text-accent hover:text-accent/80 min-h-[44px] inline-flex items-center">
          {t.worldDetail.returnToWorlds}
        </Link>
      </div>
    );
  }

  const statusLabel: Record<string, string> = {
    active: t.worldDetail.active,
    paused: t.worldDetail.paused,
    completed: t.worldDetail.completed,
  };

  const genreLabels = t.worldTemplates.genres as Record<string, string>;
  const genreLabel = genreLabels[currentWorld.genre] ?? currentWorld.genre;

  const playthroughsPanel = (
    <Card variant="panel" className="p-6 sm:p-7 rounded-[var(--radius-card,var(--radius-lg))]">
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
        <h2 className="text-2xl font-display font-medium text-ink">{t.worldDetail.playthroughs}</h2>
        <Button
          variant="primary"
          leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
          onClick={() => setShowCreateModal(true)}
        >
          {t.worldDetail.startJourney}
        </Button>
      </div>

      {isLoadingPlaythroughs ? (
        <div className="py-8 text-center">
          <Spinner size="lg" className="w-6 h-6 mx-auto text-accent mb-2" />
        </div>
      ) : playthroughsError ? (
        <div role="alert" className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-line bg-surface-2 py-6 text-sm text-danger">
          <span>{t.toast.loadFailed}</span>
          <Button variant="secondary" size="sm" onClick={() => id && loadPlaythroughs(id)}>
            {t.worldList.retry}
          </Button>
        </div>
      ) : playthroughs.length === 0 ? (
        <div className="border border-dashed border-line py-10 text-center rounded-xl">
          <div className="mb-3">
            <BookOpen size={28} className="mx-auto text-ink-2" aria-hidden="true" />
          </div>
          <p className="text-ink-2 text-sm">{t.worldDetail.noPlaythroughsYet}</p>
          <p className="text-ink-2 text-xs mt-1">{t.worldDetail.startJourneyHint}</p>
        </div>
      ) : (
        <ul role="list" className="space-y-3">
          {playthroughs.map(pt => (
            <li
              key={pt._id}
              className="flex items-center gap-2 bg-surface-2 border border-line rounded-xl p-1 hover:border-accent/40 transition-colors duration-fast ease-standard"
            >
              {/* Link and delete button are siblings — never nest an interactive
                  control inside another interactive control. */}
              <Link
                to={`/worlds/${currentWorld._id}/playthroughs/${pt._id}`}
                className="group flex flex-1 min-w-0 items-center justify-between gap-3 p-3 rounded-lg"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-accent-soft border border-accent/20 flex items-center justify-center shrink-0">
                    <Play size={14} className="text-accent" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-ink text-sm font-medium truncate group-hover:text-accent transition-colors">{pt.name}</p>
                    <p className="text-ink-2 text-xs">{formatDate(pt.createdAt)}</p>
                  </div>
                </div>
                <span className={cn(
                  'text-[10px] uppercase tracking-wider font-medium px-2.5 py-1 rounded-lg border shrink-0',
                  statusStyle[pt.status] ?? statusStyle.active,
                )}>
                  {statusLabel[pt.status] || pt.status}
                </span>
              </Link>
              <button
                type="button"
                onClick={() => handleSharePlaythrough(pt._id)}
                disabled={!isWorldPublic}
                aria-disabled={!isWorldPublic}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-ink-2 hover:text-accent hover:bg-accent/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:text-ink-2 disabled:hover:bg-transparent"
                title={isWorldPublic ? t.worldDetail.worldShare.sharePlaythrough : t.worldDetail.worldShare.shareFirst}
                aria-label={`${t.worldDetail.worldShare.sharePlaythrough} — ${pt.name}`}
              >
                <Share2 size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setPendingDeletePlaythrough({ id: pt._id, name: pt.name })}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-ink-2 hover:text-danger hover:bg-danger/10 transition-colors"
                title={t.worldDetail.deletePlaythroughBtn}
                aria-label={`${t.worldDetail.deletePlaythroughBtn} — ${pt.name}`}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );

  const overviewPanel = (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
      {/* Hero + lore */}
      <div className="lg:col-span-2 space-y-6">
        <Card variant="panel" className="overflow-hidden rounded-[var(--radius-card,var(--radius-lg))]">
          <div className="relative w-full bg-surface-2">
            {currentWorld.imageUrl ? (
              // Natural aspect ratio (h-auto) so the whole world image is shown
              // without cropping — the container grows to the image's own size.
              <img src={getImageUrl(currentWorld.imageUrl)} alt={currentWorld.name} className="block w-full h-auto" />
            ) : (
              <div className="relative w-full aspect-[2/1]">
                <BookplateFallback title={currentWorld.name} kicker={genreLabel} />
                <div className="absolute bottom-3 right-3">
                  <RetryImageButton entityType="world" entityId={currentWorld._id} showLabel />
                </div>
              </div>
            )}
            {currentWorld.imageUrl && (
              <div className="absolute bottom-3 right-3">
                <RetryImageButton entityType="world" entityId={currentWorld._id} className="bg-scrim backdrop-blur-sm rounded-lg p-1.5" />
              </div>
            )}
          </div>
          <div className="p-6 sm:p-7">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-5">
              <div>
                <p className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-accent">
                  {t.worldList.eyebrow}
                </p>
                <h2 className="text-2xl sm:text-3xl font-display font-medium text-ink mt-1">
                  {currentWorld.name}
                </h2>
              </div>
              <span className="inline-flex shrink-0 items-center rounded-[var(--radius,var(--radius-sm))] border border-line bg-surface-2 px-2.5 py-1 text-xs font-medium text-ink-2">
                {genreLabel}
              </span>
            </div>
            <p className="text-ink-2 leading-relaxed text-base whitespace-pre-wrap">
              {currentWorld.description || t.worldDetail.noDescription}
            </p>
            {currentWorld.mapScale === 'multiverse' || currentWorld.mapScale === 'world' ? (
              <p className="mt-4 pt-4 border-t border-line text-xs text-ink-2">
                {t.worldDetail.totalAreaLabel}: {t.worldDetail.totalAreaInfinite}
              </p>
            ) : currentWorld.totalArea != null ? (
              <p className="mt-4 pt-4 border-t border-line text-xs text-ink-2 tabular-nums">
                {t.worldDetail.totalAreaLabel}: {Math.round(currentWorld.totalArea).toLocaleString(dateLocale)} {currentWorld.areaUnit || 'km²'}
              </p>
            ) : null}
          </div>
        </Card>

      </div>

      {/* Sidebar — world-level only */}
      <div className="space-y-6">
        <Card variant="panel" className="p-6">
          <h3 className="text-base font-display text-ink border-b border-line pb-4 mb-4 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <Share2 size={16} className="text-accent" aria-hidden="true" />
              {t.worldDetail.worldShare.title}
            </span>
            <span
              className={cn(
                'text-[10px] uppercase tracking-wider font-medium px-2 py-0.5 rounded-lg border shrink-0',
                isWorldPublic
                  ? 'border-success/40 bg-success/10 text-success'
                  : 'border-line bg-surface-2 text-ink-2',
              )}
            >
              {isWorldPublic ? t.worldDetail.worldShare.statusPublic : t.worldDetail.worldShare.statusPrivate}
            </span>
          </h3>
          <p className="text-xs text-ink-2 mb-4 leading-relaxed">{t.worldDetail.worldShare.hint}</p>
          <Button
            variant={isWorldPublic ? 'ghost' : 'primary'}
            size="sm"
            className="w-full"
            onClick={handleToggleWorldShare}
            loading={isShareBusy}
            leftIcon={
              isWorldPublic ? <Lock size={14} aria-hidden="true" /> : <Globe size={14} aria-hidden="true" />
            }
          >
            {isWorldPublic ? t.worldDetail.worldShare.makePrivate : t.worldDetail.worldShare.shareWorld}
          </Button>
          {worldShareUrl && (
            <div className="mt-3">
              <label className="text-xs text-ink-2 mb-1 block">{t.worldDetail.worldShare.linkLabel}</label>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={worldShareUrl}
                  onFocus={(e) => e.target.select()}
                  aria-label={t.worldDetail.worldShare.linkLabel}
                  className="min-h-[44px] w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs text-ink"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleCopyWorldLink}
                  leftIcon={<Copy size={14} aria-hidden="true" />}
                  aria-label={t.worldDetail.worldShare.copyLink}
                />
              </div>
            </div>
          )}
        </Card>

        <Card variant="panel" className="p-6">
          <h3 className="text-base font-display text-ink border-b border-line pb-4 mb-4">{t.worldDetail.worldManagement}</h3>
          <p className="text-xs text-ink-2 mb-5 flex items-center gap-1.5">
            <Calendar size={14} className="text-ink-2" aria-hidden="true" />
            {t.worldDetail.created} {formatDate(currentWorld.createdAt)}
          </p>
          <div className="space-y-2.5">
            <Button
              variant="secondary"
              className="w-full"
              leftIcon={<Pencil size={14} aria-hidden="true" />}
              onClick={openEditModal}
              disabled={playthroughs.length > 0}
            >
              {t.worldDetail.editWorldInfo}
            </Button>
            {playthroughs.length > 0 && (
              <p className="text-xs text-ink-2">{t.worldDetail.editWorld.lockedHint}</p>
            )}
            <Button
              variant="ghost"
              className="w-full text-danger hover:text-danger"
              onClick={() => setConfirmDeleteWorld(true)}
            >
              {t.worldDetail.deleteWorld}
            </Button>
          </div>
        </Card>

        <Card variant="panel" className="p-6">
          <h3 className="text-base font-display text-ink border-b border-line pb-4 mb-4">{t.worldDetail.resourceTemplates}</h3>
          {!currentWorld.resourceTemplates?.length ? (
            <p className="text-sm text-ink-2">{t.worldDetail.noResourcesDefined}</p>
          ) : (
            <CollapsedList
              collapsedLabel={t.worldDetail.resourceTemplates
                .replace('{count}', String(currentWorld.resourceTemplates.length))}
            >
              {() => (
                <ul className="space-y-3">
                  {currentWorld.resourceTemplates?.map((res, i) => (
                    <li key={i} className="bg-surface-2 p-3 rounded-xl border border-line text-sm">
                      <ResourceTemplateSummary template={res} />
                    </li>
                  ))}
                </ul>
              )}
            </CollapsedList>
          )}
        </Card>

        <Card variant="panel" className="p-6">
          <h3 className="text-base font-display text-ink border-b border-line pb-4 mb-4">{t.worldDetail.specialItemTemplates}</h3>
          {currentWorldTemplates.length === 0 ? (
            <p className="text-sm text-ink-2">{t.worldDetail.noSpecialItems}</p>
          ) : (
            <CollapsedList
              collapsedLabel={t.worldDetail.specialItemTemplates
                .replace('{count}', String(currentWorldTemplates.length))}
            >
              {(expanded) => (
                <ul className="space-y-3">
                  {currentWorldTemplates.map((tmpl, i) => (
                    <li key={tmpl._id || i} className="bg-surface-2 p-3 rounded-xl border border-line text-sm">
                      <div className="font-semibold text-ink truncate">{tmpl.category}</div>
                      {tmpl.description && (
                        <p className={cn('text-xs text-ink-2 mt-1', expanded ? 'whitespace-pre-wrap' : 'line-clamp-1')}>
                          {tmpl.description}
                        </p>
                      )}
                      {tmpl.fields && tmpl.fields.length > 0 && (
                        <div className="mt-2">
                          <span className="text-xs text-ink-2">{t.worldDetail.fieldsLabel}</span>
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {tmpl.fields.slice(0, expanded ? tmpl.fields.length : 2).map((f, fi) => (
                              <span key={fi} className="text-[10px] bg-surface text-ink-2 px-2 py-0.5 rounded flex flex-col">
                                <span>{f.name} ({f.type})</span>
                                {f.type === 'enum' && f.options && f.options.length > 0 && (
                                  <span className="text-ink-2 mt-0.5">[{f.options.join(', ')}]</span>
                                )}
                              </span>
                            ))}
                            {!expanded && tmpl.fields.length > 2 && (
                              <span className="text-[10px] text-ink-2 px-1 py-0.5">
                                +{tmpl.fields.length - 2}
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CollapsedList>
          )}
        </Card>
      </div>
    </div>
  );

  return (
    <div className="rb-wrap py-8 sm:py-10">
      <header className="mb-8 border-b border-line pb-6">
        <p className="text-[0.7rem] font-semibold uppercase tracking-[0.2em] text-accent">
          {t.context.inWorld}
        </p>
        <h1 className="text-3xl sm:text-4xl font-display font-medium tracking-tight text-ink mt-1">
          {currentWorld.name}
        </h1>
        <p className="text-ink-2 text-sm mt-2 max-w-2xl leading-relaxed">
          {t.worldDetail.worldSubtitle}
        </p>
      </header>

      <section id="section-overview" className="scroll-mt-[calc(var(--shell-offset)+1rem)]">
        {overviewPanel}
      </section>

      <section id="section-playthroughs" className="mt-10 scroll-mt-[calc(var(--shell-offset)+1rem)]">
        {playthroughsPanel}
      </section>

      {/* Create Playthrough Modal */}
      <Modal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        size="lg"
        title={t.worldDetail.startJourney}
      >
        <ModalBody>
          <form onSubmit={handleCreatePlaythrough} className="space-y-5">
            <Input
              label={t.worldDetail.newPlaythroughName}
              placeholder={t.worldDetail.newPlaythroughPlaceholder}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              autoFocus
              required
            />

            <Textarea
              label={t.worldCreate.premiseLabel}
              placeholder={t.worldCreate.premisePlaceholder}
              rows={3}
              value={premise}
              onChange={(e) => setPremise(e.target.value)}
            />

            {spawnOptions !== null &&
              (spawnOptions.length > 0 ? (
                <div className="space-y-1.5">
                  <label htmlFor="spawn-region" className="block text-sm font-medium text-ink">
                    {t.worldDetail.spawnRegionLabel}
                  </label>
                  <select
                    id="spawn-region"
                    name="spawnNodeId"
                    value={spawnNodeId}
                    onChange={(e) => setSpawnNodeId(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-line bg-bg px-3 py-2 text-base text-ink transition-colors duration-fast ease-standard focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {spawnOptions.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <p className="text-xs text-ink-2">{t.worldDetail.spawnRegionGeneratedHint}</p>
              ))}

            <div className="flex gap-3 justify-end pt-2 border-t border-line">
              <Button
                type="button"
                variant="ghost"
                disabled={isCreating}
                onClick={() => setShowCreateModal(false)}
              >
                {t.eventLog.cancel}
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={isCreating}
                disabled={isCreating || !newName.trim()}
              >
                {t.worldDetail.createPlaythrough}
              </Button>
            </div>
          </form>
        </ModalBody>
      </Modal>

      <Modal
        open={pendingDeletePlaythrough !== null}
        onClose={() => setPendingDeletePlaythrough(null)}
        title={t.worldDetail.deletePlaythroughBtn}
      >
        <ModalBody>
          <p className="text-sm text-ink-2">
            {t.worldDetail.confirmDeletePlaythrough.replace('{name}', pendingDeletePlaythrough?.name ?? '')}
          </p>
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" size="sm" onClick={() => setPendingDeletePlaythrough(null)}>
            {t.eventLog.cancel}
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              if (pendingDeletePlaythrough) void handleDeletePlaythrough(pendingDeletePlaythrough.id);
              setPendingDeletePlaythrough(null);
            }}
          >
            <Trash2 size={14} aria-hidden="true" />
            {t.worldDetail.deletePlaythroughBtn}
          </Button>
        </ModalFooter>
      </Modal>

      <Modal
        open={confirmDeleteWorld}
        onClose={() => setConfirmDeleteWorld(false)}
        title={t.worldDetail.deleteWorld}
      >
        <ModalBody>
          <p className="text-sm text-ink-2">
            {t.worldDetail.confirmDelete.replace('{name}', currentWorld?.name ?? '')}
          </p>
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" size="sm" onClick={() => setConfirmDeleteWorld(false)}>
            {t.eventLog.cancel}
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              setConfirmDeleteWorld(false);
              void handleDelete();
            }}
          >
            <Trash2 size={14} aria-hidden="true" />
            {t.worldDetail.deleteWorld}
          </Button>
        </ModalFooter>
      </Modal>
      <Modal
        open={showEditModal}
        onClose={() => setShowEditModal(false)}
        size="xl"
        title={t.worldDetail.editWorld.title}
      >
        <ModalBody>
          <form onSubmit={handleSaveEdit} className="space-y-5">
            <Input
              label={t.worldCreate.worldName}
              placeholder={t.worldCreate.worldNamePlaceholder}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              autoFocus
              required
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="edit-world-genre" className="text-sm font-medium text-ink">
                {t.worldCreate.genre}
              </label>
              <select
                id="edit-world-genre"
                value={editGenre}
                onChange={(e) => setEditGenre(e.target.value as World['genre'])}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-bg border border-line text-ink transition-colors duration-fast ease-standard focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent"
              >
                <option value="fantasy">{t.worldCreate.genreFantasy}</option>
                <option value="sci-fi">{t.worldCreate.genreSciFi}</option>
                <option value="wuxia">{t.worldCreate.genreWuxia}</option>
                <option value="modern">{t.worldCreate.genreModern}</option>
                <option value="custom">{t.worldCreate.genreCustom}</option>
              </select>
            </div>
            <Textarea
              label={t.worldCreate.description}
              placeholder={t.worldCreate.descriptionPlaceholder}
              rows={3}
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
            />
            {currentWorld?.mapScale !== 'multiverse' && currentWorld?.mapScale !== 'world' && (
              <div className="space-y-4 rounded-xl border border-line bg-surface-2 p-4">
                <h4 className="text-sm font-medium text-ink">{t.worldDetail.editWorld.areaTitle}</h4>
                <Input
                  label={t.worldCreate.totalArea}
                  placeholder={t.worldCreate.totalAreaPlaceholder}
                  type="number"
                  min={0}
                  value={editTotalArea ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setEditTotalArea(raw.trim() === '' ? undefined : Number(raw));
                  }}
                />
                <Input
                  label={t.worldCreate.areaUnit}
                  placeholder={t.worldCreate.areaUnitPlaceholder}
                  value={editAreaUnit}
                  onChange={(e) => setEditAreaUnit(e.target.value)}
                />
              </div>
            )}
            <div className="space-y-6 border-t border-line pt-5">
              <ResourceTemplatesStep resources={editResources} setResources={setEditResources} />
              <SpecialItemTemplatesStep templates={editSpecialItemTemplates} setTemplates={setEditSpecialItemTemplates} />
              <OrganizationTemplatesStep templates={editOrganizationTemplates} setTemplates={setEditOrganizationTemplates} />
            </div>
            <div className="flex gap-3 justify-end pt-2 border-t border-line">
              <Button
                type="button"
                variant="ghost"
                disabled={isSavingEdit}
                onClick={() => setShowEditModal(false)}
              >
                {t.eventLog.cancel}
              </Button>
              {!editTemplatesValid && (
                <p role="alert" className="mr-auto text-xs text-danger self-center">
                  {t.worldCreate.submitBlockedHint}
                </p>
              )}
              <Button
                type="submit"
                variant="primary"
                loading={isSavingEdit}
                disabled={isSavingEdit || !editName.trim() || !editTemplatesValid}
              >
                {t.worldDetail.editWorld.save}
              </Button>
            </div>
          </form>
        </ModalBody>
      </Modal>
    </div>
  );
}
