import { useTranslation } from '../../i18n';
import { Link } from 'react-router-dom';
import { Compass, MapPin, RefreshCw, Settings } from 'lucide-react';
import { Spinner } from '../../design-system/Spinner';
import { Button, Textarea } from '../../design-system';
import { useMapViewState } from '../../hooks/useMapViewState';
import { generateWorldMap } from '../../services/mapApi';
import { showSuccess, showError } from '../../lib/toast';
import { useState } from 'react';
import { ContinentList } from './ContinentList';

interface WorldMapViewProps {
  worldId: string;
}

/**
 * WorldMapView — **Bản đồ thế giới** (`/worlds/:worldId/map`).
 *
 * World-scoped: continents, regions and the region templates (climate,
 * culture, terrain, danger, resources). It never shows a "current
 * location" or travel destinations, because `Location` documents belong to
 * a playthrough — showing either here would invent a player position the
 * backend does not have for a world (DESIGN.md §3; W4-S01 must-not-do).
 */
export function WorldMapView({ worldId }: WorldMapViewProps) {
  const t = useTranslation();
  const { mapData, isLoadingMap, mapError, handleRetryMap } = useMapViewState({ worldId });
  const [isGenerating, setIsGenerating] = useState(false);
  const [mapPrompt, setMapPrompt] = useState('');

  const handleRegenerate = async () => {
    setIsGenerating(true);
    try {
      await generateWorldMap(worldId, 'writer', mapPrompt.trim() || undefined);
      showSuccess(t.map.regenerateSuccess);
      handleRetryMap();
    } catch {
      showError(t.map.regenerateFailed);
    } finally {
      setIsGenerating(false);
    }
  };

  if (isLoadingMap) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center" role="status" aria-live="polite">
        <div className="flex flex-col items-center gap-3 text-ink-2">
          <Spinner size="lg" className="w-10 h-10" />
          <p className="text-sm">{t.map.loadingWorldMap}</p>
        </div>
      </div>
    );
  }

  if (mapError) {
    return (
      <div className="flex h-[calc(100vh-4rem)] flex-col items-center justify-center gap-4 text-ink-2">
        <MapPin size={48} className="text-danger" aria-hidden="true" />
        <p className="text-sm text-danger">{mapError}</p>
        <Button variant="secondary" onClick={handleRetryMap} leftIcon={<RefreshCw size={16} />}>
          {t.map.retry}
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-page-x lg:px-page-x-lg py-8 sm:py-12 animate-fade-in">
      {/* The "back" link uses the real URL param — never history.back(), which
          can leave the user on a browser entry outside the world workspace. */}
      <nav aria-label={t.context.breadcrumb} className="mb-6">
        <Link
          to={`/worlds/${worldId}`}
          className="inline-flex items-center gap-1.5 text-ink-2 hover:text-accent transition-colors duration-fast text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md px-1 py-0.5"
        >
          {t.map.backToWorldDetail}
        </Link>
      </nav>

      <header className="mb-8">
        <p className="text-xs uppercase tracking-wider text-ink-2 mb-1">{t.map.worldMapEyebrow}</p>
        <div className="flex items-center gap-3">
          <Compass size={28} className="text-accent shrink-0" aria-hidden="true" />
          <h1 className="text-2xl sm:text-3xl font-display text-ink font-bold">{t.map.geographicalOutline}</h1>
          <Button
            variant="secondary"
            size="sm"
            className="ml-auto shrink-0"
            href={`/worlds/${worldId}/map/customize`}
            leftIcon={<Settings size={14} />}
            title={t.map.customizeTitle}
          >
            {t.map.customize}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="shrink-0"
            onClick={handleRegenerate}
            loading={isGenerating}
            leftIcon={<RefreshCw size={14} />}
            title={t.map.regenerateHint}
          >
            {isGenerating ? t.map.regenerating : t.map.regenerate}
          </Button>
        </div>
        <p className="text-ink-2 mt-2 text-sm max-w-2xl">{t.map.geographicalOutlineDesc}</p>
        {/* Breadcrumb naming the exact surface being viewed (must-do c). */}
        <p className="mt-3 text-xs text-ink-2">
          <span className="font-medium">{t.map.worldMapLabel}</span>
          <span aria-hidden="true"> · </span>
          <span>{t.map.worldMapScopeNote}</span>
        </p>
      </header>

      {/* AI map prompt — steer the regenerated map (counts, themes, layout). */}
      <div className="mb-6 rounded-2xl border border-line bg-surface p-4 space-y-2">
        <Textarea
          label={t.map.mapPromptLabel}
          rows={2}
          value={mapPrompt}
          onChange={(e) => setMapPrompt(e.target.value)}
          placeholder={t.map.mapPromptPlaceholder}
        />
        <p className="text-xs text-ink-2">{t.map.mapPromptHint}</p>
      </div>

      {/* ContinentList owns the empty state (t.map.noContinentData); do not
          render a second "no regions" message here. */}
      <ContinentList mapData={mapData} />
    </div>
  );
}