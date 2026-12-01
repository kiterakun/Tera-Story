import { useParams } from 'react-router-dom';
import { useTranslation } from '../i18n';
import { Compass } from 'lucide-react';
import { Button } from '../design-system';
import { WorldMapView } from '../components/map/WorldMapView';
import { PlaythroughMapView } from '../components/map/PlaythroughMapView';
import { resolveMapVariant } from '../components/map/mapVariant.contract';

/**
 * MapPage — the two map surfaces, each on its own route.
 *
 *  `/worlds/:worldId/map`            → Bản đồ thế giới  (world workspace)
 *  `/playthroughs/:playthroughId/map` → Bản đồ lượt chơi (playthrough workspace)
 *
 * The variant comes from the URL only. Rendering `null` when no id is
 * present left the user on a blank page with no way back (FE-12); now the
 * page explains which context is missing and links to a workspace that
 * actually exists.
 */
export default function MapPage() {
  const t = useTranslation();
  const { worldId, playthroughId } = useParams<{ worldId?: string; playthroughId?: string }>();
  const variant = resolveMapVariant({ worldId, playthroughId });

  if (variant === 'world') return <WorldMapView worldId={worldId!} />;
  if (variant === 'playthrough') return <PlaythroughMapView playthroughId={playthroughId!} />;

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <Compass size={48} className="text-ink-2" aria-hidden="true" />
      <h1 className="text-lg font-display text-ink">{t.map.missingContextTitle}</h1>
      <p className="max-w-md text-sm text-ink-2">{t.map.missingContextBody}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button href="/worlds">{t.map.missingContextWorldsAction}</Button>
        <Button variant="secondary" href="/worlds">
          {t.map.backToWorldDetail}
        </Button>
      </div>
    </div>
  );
}