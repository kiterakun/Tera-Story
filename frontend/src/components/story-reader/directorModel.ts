/**
 * Shared types, constants, and API helpers for the Director mode panel
 * and the GamePanel's Director tab. Kept in a separate file so React
 * Fast Refresh works cleanly on the .tsx component.
 */

import { api } from '../../services/api';

export type Tone = 'serious' | 'balanced' | 'whimsical';
export type Pacing = 'slow' | 'normal' | 'fast';
export type NarrativeStyle = 'storytelling' | 'deep' | 'balanced';

export interface DirectorSettings {
  tone: Tone;
  pacing: Pacing;
  narrativeStyle: NarrativeStyle;
}

export const DEFAULT_DIRECTOR: DirectorSettings = {
  tone: 'balanced',
  pacing: 'normal',
  narrativeStyle: 'balanced',
};

// Path relative to the axios `api` baseURL (…/api). Using the shared client —
// not raw `fetch` — so a 401 transparently refreshes the access token and
// retries instead of surfacing "Không tải được cài đặt đạo diễn".
const DIRECTOR_API = '/v1/playthroughs';

interface DirectorEnvelope {
  status?: string;
  data?: { director?: DirectorSettings };
}

export async function fetchDirector(playthroughId: string): Promise<DirectorSettings> {
  const { data } = await api.get<DirectorEnvelope>(`${DIRECTOR_API}/${playthroughId}/director`);
  if (data?.status === 'success' && data.data?.director) return data.data.director;
  // Malformed envelope: throw so the panel shows its load-error state instead
  // of silently substituting defaults that a later Save would write back over
  // the user's real director settings.
  throw new Error('Malformed director response');
}

export async function putDirector(
  playthroughId: string,
  partial: Partial<DirectorSettings>,
): Promise<DirectorSettings | null> {
  const { data } = await api.put<DirectorEnvelope>(
    `${DIRECTOR_API}/${playthroughId}/director`,
    partial,
  );
  if (data?.status === 'success' && data.data?.director) return data.data.director;
  return null;
}
