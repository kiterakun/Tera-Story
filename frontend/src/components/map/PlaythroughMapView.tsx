import { useTranslation } from '../../i18n';
import { Link, useParams } from 'react-router-dom';
import { Compass, Navigation, MapPin, RefreshCw } from 'lucide-react';
import { Spinner } from '../../design-system/Spinner';
import { Button } from '../../design-system';
import { useMapViewState } from '../../hooks/useMapViewState';
import { useStoryStore } from '../../stores/storyStore';
import { LocationCard } from './LocationCard';
import { RegionGroup } from './RegionGroup';
import { HierarchicalMap } from './HierarchicalMap';
import { MapViewToggle } from './MapViewToggle';
import { MapLegend } from './MapLegend';
import { RegionSpatialMap } from './RegionSpatialMap';

interface PlaythroughMapViewProps {
  playthroughId: string;
}

/**
 * PlaythroughMapView — **Bản đồ lượt chơi** (`/playthroughs/:playthroughId/map`).
 *
 * Playthrough-scoped: the locations this run has discovered, the player's
 * current position and the destinations reachable from it. Travel
 * destinations are the pool the writer agent's `generateChoices` tool draws
 * `travelTo` location ids from (backend/src/tools/generateChoices.ts), so
 * listing them here tells the reader where the next chapter can take them.
 */
export function PlaythroughMapView({ playthroughId }: PlaythroughMapViewProps) {
  const t = useTranslation();
  const world = useStoryStore((state) => state.world);
  const { worldId: routeWorldId } = useParams<{ worldId?: string }>();
  const {
    currentContext,
    playthroughLocations,
    locationsByRegion,
    hierarchicalData,
    isLoading,
    error,
    handleRetryPlaythrough,
    viewMode,
    setViewMode,
    expandedId,
    setExpandedId,
    travelDestinations,
    isLoadingTravel,
    travelError,
  } = useMapViewState({ playthroughId });

  if (isLoading && !currentContext && playthroughLocations.length === 0) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center" role="status" aria-live="polite">
        <div className="flex flex-col items-center gap-3 text-ink-2">
          <Spinner size="lg" className="w-10 h-10" />
          <p className="text-sm">{t.map.loading}</p>
        </div>
      </div>
    );
  }

  if (error && !currentContext && playthroughLocations.length === 0) {
    return (
      <div className="flex h-[calc(100vh-4rem)] flex-col items-center justify-center gap-4 text-ink-2">
        <MapPin size={48} className="text-danger" aria-hidden="true" />
        <p className="text-sm text-danger">{error}</p>
        <Button variant="secondary" onClick={handleRetryPlaythrough} leftIcon={<RefreshCw size={16} />}>
          {t.map.retry}
        </Button>
      </div>
    );
  }

  if (!currentContext && playthroughLocations.length === 0) {
    return (
      <div className="flex h-[calc(100vh-4rem)] flex-col items-center justify-center gap-4 text-ink-2 px-4">
        <Compass size={48} className="text-ink-2" aria-hidden="true" />
        <div className="text-center">
          <h2 className="font-display text-ink text-lg mb-2">{t.map.emptyTitle}</h2>
          <p className="text-sm text-ink-2 max-w-md">{t.map.emptySubtitle}</p>
        </div>
        {/* Route back to the reader using the real URL id. */}
        <Button variant="secondary" href={`/play/${playthroughId}`}>
          {t.map.backToPlayScreen}
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-page-x lg:px-page-x-lg py-8 sm:py-12">
      <nav aria-label={t.context.breadcrumb} className="mb-6">
        <Link
          to={routeWorldId ? `/worlds/${routeWorldId}` : `/play/${playthroughId}`}
          className="inline-flex items-center gap-1.5 text-ink-2 hover:text-accent transition-colors duration-fast text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md px-1 py-0.5"
        >
          {routeWorldId ? t.map.backToWorldDetail : t.map.backToPlayScreen}
        </Link>
      </nav>

      <header className="mb-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
        <div>
          <p className="text-xs uppercase tracking-wider text-ink-2 mb-1">{t.map.playthroughMapEyebrow}</p>
          <div className="flex items-center gap-3">
            <Compass size={28} className="text-accent shrink-0" aria-hidden="true" />
            <h1 className="text-2xl sm:text-3xl font-display text-ink font-bold">{t.map.playthroughMapLabel}</h1>
          </div>
          <p className="text-ink-2 mt-2 text-sm">{t.map.subtitle}</p>
        </div>
        <MapViewToggle viewMode={viewMode} onChange={setViewMode} />
      </header>

      {viewMode === '3level' ? (
        <HierarchicalMap data={hierarchicalData} currentLocationId={currentContext?.location?._id} />
      ) : (
        <>
          {currentContext?.location && (
            <section className="mb-8" aria-labelledby="current-location-heading">
              <h2 id="current-location-heading" className="font-display text-ink text-sm mb-3 flex items-center gap-2">
                <Navigation size={14} className="text-accent shrink-0" aria-hidden="true" />
                {t.map.currentLocation}
              </h2>
              {currentContext.region && playthroughLocations.some(
                (l) => (l.region?._id ?? l.regionId) === currentContext.region?._id,
              ) && (
                <div className="mb-4">
                  <RegionSpatialMap
                    regionName={currentContext.region.name}
                    locations={playthroughLocations.filter(
                      (l) => (l.region?._id ?? l.regionId) === currentContext.region?._id,
                    )}
                    currentLocationId={currentContext.location?._id}
                  />
                </div>
              )}
              <LocationCard
                location={currentContext.location}
                isCurrent
                isExpanded
                templates={world?.locationResourceTemplates}
              />

              {travelDestinations.length > 0 && (
                <div className="mt-4">
                  <h3 className="font-display text-ink-2 text-xs mb-2 flex items-center gap-2">
                    <MapPin size={12} className="text-ink-2 shrink-0" aria-hidden="true" />
                    {t.map.travelDestinations}
                  </h3>
                  {/* Destinations are candidates for the next chapter's travel
                      choice — shown read-only: the writer agent decides. */}
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {travelDestinations.map((dest) => (
                      <li
                        key={dest._id}
                        className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
                      >
                        {dest.name}
                        <span className="ml-2 text-[10px] text-ink-2 capitalize">
                          {t.map.types[dest.type as keyof typeof t.map.types] || dest.type}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {!isLoadingTravel && travelDestinations.length === 0 && !travelError && (
                <p className="mt-3 text-xs text-ink-2 italic">{t.map.noTravelDestinations}</p>
              )}
            </section>
          )}

          {locationsByRegion.length > 0 && (
            <section aria-labelledby="discovered-locations-heading">
              <h2 id="discovered-locations-heading" className="font-display text-ink text-sm mb-4 flex items-center gap-2 flex-wrap">
                <MapPin size={14} className="text-ink-2 shrink-0" aria-hidden="true" />
                {t.map.discoveredLocations}
                <span className="text-xs text-ink-2">({playthroughLocations.length})</span>
              </h2>
              <div className="space-y-6">
                {locationsByRegion.map(([regionId, { regionName, continentName, dangerLevel, locations }]) => (
                  <RegionGroup
                    key={regionId}
                    regionName={regionName}
                    continentName={continentName}
                    dangerLevel={dangerLevel}
                    locations={locations}
                    currentLocationId={currentContext?.location?._id}
                    expandedId={expandedId}
                    onToggleLocation={setExpandedId}
                    templates={world?.locationResourceTemplates}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {playthroughLocations.length > 0 && (
        <aside className="mt-8" aria-label={t.map.legendLabel}>
          <MapLegend locations={playthroughLocations} />
        </aside>
      )}
    </div>
  );
}