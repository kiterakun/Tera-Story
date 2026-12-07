import { useState, useCallback, useEffect } from 'react';
import * as archiveApi from '../services/archiveApi';
import type { ArchivedEntities } from '../services/archiveApi';
import { useStoryStore } from '../stores/storyStore';
import { useTranslation } from '../i18n';

export function useArchive(playthroughId: string) {
  const t = useTranslation();
  const [archived, setArchived] = useState<ArchivedEntities | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset archived data when playthroughId changes — prevents stale cross-playthrough data
  useEffect(() => {
    setArchived(null);
    setError(null);
  }, [playthroughId]);

  const fetchArchived = useCallback(async () => {
    if (!playthroughId) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await archiveApi.getArchivedEntities(playthroughId);
      setArchived(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.playthrough.archiveFetchFailed);
    } finally {
      setIsLoading(false);
    }
  }, [playthroughId, t.playthrough.archiveFetchFailed]);

  const restoreEntity = useCallback(
    async (entityType: 'character' | 'item' | 'special-item' | 'location' | 'organization', entityId: string) => {
      try {
        await archiveApi.restoreEntity(playthroughId, entityType, entityId);
        // Refresh archived list after restore
        await fetchArchived();
        // The main tabs read from the story store — refetch there too, or a
        // restored entity stays invisible until a full reload.
        const store = useStoryStore.getState();
        const worldIdValue: unknown = store.currentPlaythrough?.worldId;
        const worldIdStr =
          typeof worldIdValue === 'string'
            ? worldIdValue
            : (worldIdValue as { _id?: string } | null | undefined)?._id;
        await Promise.allSettled([
          store.fetchCharacters(playthroughId),
          store.fetchItems(playthroughId),
          store.fetchSpecialItems(playthroughId),
          ...(worldIdStr ? [store.fetchOrganizations(worldIdStr, playthroughId)] : []),
        ]);
      } catch (err) {
        setError(err instanceof Error ? err.message : t.playthrough.archiveRestoreFailed);
      }
    },
    [playthroughId, fetchArchived, t.playthrough.archiveRestoreFailed]
  );

  return {
    archived,
    isLoading,
    error,
    fetchArchived,
    restoreEntity,
  };
}
