import { useCallback, useState } from 'react';
import { useWorldStore } from '../stores/worldStore';
import { useTranslation } from '../i18n';
import { showSuccess, showError } from '../lib/toast';
import type { World } from '../services/worldApi';
import * as supportApi from '../services/supportApi';
import { useDraftStore } from '../stores/draftStore';
import type { WorldDraftState } from './useWorldDraft';

export function useWorldCreateActions(draft: WorldDraftState) {
  const t = useTranslation();
  const { createWorld } = useWorldStore();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEnrichingWorld, setIsEnrichingWorld] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const handleAiGenerate = useCallback(async () => {
    if (!draft.aiPrompt.trim()) return;
    setIsEnrichingWorld(true);
    setAiError(null);
    try {
      const result = await supportApi.enrichWorld(draft.aiPrompt.trim(), undefined, draft.mapScale);
      // Returns from the API; merge into a fresh draft copy returned
      // to the caller via callback so the wizard can update its state.
      // (Implementation lives in WorldCreatePage which threads the
      // updated state back into useWorldDraft.)
      return result;
    } catch (err) {
      console.error('AI world generation failed:', err);
      setAiError(t.toast.aiWorldGenFailed);
      showError(t.toast.aiWorldGenFailed);
      return null;
    } finally {
      setIsEnrichingWorld(false);
    }
  }, [draft.aiPrompt, draft.mapScale, t.toast.aiWorldGenFailed]);

  const clearAiError = useCallback(() => setAiError(null), []);

  const handleSubmit = useCallback(async (): Promise<{ world: World; customizeMap: boolean } | null> => {
    if (!draft.name.trim()) return null;
    // Mirror the backend rule (all three template kinds ≥1) so a resumed or
    // AI-filled draft never hits a bare 400 with no guidance.
    const specialItemTemplates = draft.specialItemTemplates.filter((t) => t.category.trim());
    const organizationTemplates = draft.organizationTemplates.filter(
      (t) => t.type.trim() && (t.defaultStats?.length ?? 0) > 0,
    );
    const resources = draft.resources.filter((r) => r.key.trim());
    if (resources.length === 0 || specialItemTemplates.length === 0 || organizationTemplates.length === 0) {
      showError(t.toast.worldCreateFailed);
      return null;
    }
    setIsSubmitting(true);
    try {
      const { world: newWorld } = await createWorld({
        name: draft.name,
        description: draft.description,
        genre: draft.genre,
        ...(draft.totalArea ? { totalArea: draft.totalArea } : {}),
        ...(draft.areaUnit ? { areaUnit: draft.areaUnit } : {}),
        mapScale: draft.mapScale,
        resourceTemplates: resources,
        specialItemTemplates,
        organizationTemplates,
      });
      showSuccess(t.toast.worldCreated);
      // The world now exists — drop the persisted form draft so it is not
      // treated as an unfinished draft on /drafts or resumed on next visit.
      useDraftStore.getState().clearWorld();
      // The map (multi-tier node tree) is built in the customiser next.
      return { world: newWorld, customizeMap: true };
    } catch (error) {
      console.error('Failed to create world:', error);
      showError(t.toast.worldCreateFailed);
      return null;
    } finally {
      setIsSubmitting(false);
    }
  }, [draft, createWorld, t.toast.worldCreated, t.toast.worldCreateFailed]);

  return {
    isSubmitting,
    isEnrichingWorld,
    aiError,
    clearAiError,
    handleAiGenerate,
    handleSubmit,
  };
}