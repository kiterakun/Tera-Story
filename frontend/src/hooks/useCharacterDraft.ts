import { useCallback, useEffect, useState } from 'react';
import { useDraftStore, type CharacterDraft } from '../stores/draftStore';

export interface CharacterDraftState {
  name: string;
  description: string;
  archetype: string;
  background: string;
  personality: string;
  appearance: string;
}

export const INITIAL_CHARACTER_DRAFT: CharacterDraftState = {
  name: '',
  description: '',
  archetype: '',
  background: '',
  personality: '',
  appearance: '',
};

/**
 * The playthrough + world the form belongs to. Kept out of the draft
 * *state* because it is context, not user input — it is merged into the
 * payload on save so `/drafts` can route restore back to the right
 * reader without guessing.
 */
export interface CharacterDraftContext {
  playthroughId?: string;
  worldId?: string;
}

function draftEntryToState(entry: ReturnType<typeof useDraftStore.getState>['character']): CharacterDraftState | null {
  if (!entry) return null;
  const d = entry.data as Partial<CharacterDraftState>;
  return {
    name: d.name ?? '',
    description: d.description ?? '',
    archetype: d.archetype ?? '',
    background: d.background ?? '',
    personality: d.personality ?? '',
    appearance: d.appearance ?? '',
  };
}

export function useCharacterDraft() {
  const [state, setState] = useState<CharacterDraftState>(INITIAL_CHARACTER_DRAFT);
  const [draftResumed, setDraftResumed] = useState(false);

  const draftEntry = useDraftStore((s) => s.character);
  const setCharacterDraft = useDraftStore((s) => s.setCharacter);
  const clearCharacterDraft = useDraftStore((s) => s.clearCharacter);

  useEffect(() => {
    if (draftEntry && !draftResumed) {
      const restored = draftEntryToState(draftEntry);
      if (restored) {
        setState(restored);
        setDraftResumed(true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
 * Saved draft = the page's live fields plus the context to return to.
 *
 * The field values are passed in explicitly rather than read from the
 * hook's own `state`, which only reflects a resumed draft: syncing the
 * page's keystrokes back into that state re-rendered the page on every
 * character (the hook returns a fresh object each render) and hung the
 * app. Passing the snapshot at save time keeps one direction of data.
 */
const saveDraft = useCallback(
  (fields: Partial<CharacterDraftState>, context?: CharacterDraftContext) => {
    setCharacterDraft({
      name: fields.name ?? '',
      description: fields.description ?? '',
      archetype: fields.archetype ?? '',
      background: fields.background ?? '',
      personality: fields.personality ?? '',
      appearance: fields.appearance ?? '',
      ...(context?.playthroughId ? { playthroughId: context.playthroughId } : {}),
      ...(context?.worldId ? { worldId: context.worldId } : {}),
    } as CharacterDraft);
    return true;
  },
  [setCharacterDraft],
);

  const resumeDraft = useCallback(() => {
    const restored = draftEntryToState(draftEntry);
    if (restored) setState(restored);
    setDraftResumed(true);
  }, [draftEntry]);

  const discardDraft = useCallback(() => {
    clearCharacterDraft();
    setDraftResumed(false);
  }, [clearCharacterDraft]);

  return {
    state,
    setState,
    saveDraft,
    hasPersistedDraft: Boolean(draftEntry) && !draftResumed,
    resumeDraft,
    discardDraft,
  };
}
