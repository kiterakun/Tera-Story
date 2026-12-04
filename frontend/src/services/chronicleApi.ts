import { api } from './api';

export interface ArcSummary {
  arcId: string;
  title: string;
  summary: string;
  sceneCount: number;
  keyScenes: Array<{
    sceneId: string;
    title: string;
    thumbnailUrl?: string;
  }>;
}

export interface ChronicleStats {
  totalScenes?: number;
  totalChoices?: number;
  totalCombats?: number;
  totalPlayTimeMinutes?: number;
  completionPercent?: number;
}

export interface ChronicleData {
  playthroughName: string;
  worldId: string;
  status: string;
  chronicle: {
    generatedAt: string;
    arcSummaries: ArcSummary[];
    stats: ChronicleStats;
  } | null;
  completedAt: string | null;
}

export async function fetchChronicle(playthroughId: string, forceRegenerate?: boolean) {
  const res = await api.get<{ status: string; data: ChronicleData }>(
    `/playthroughs/${playthroughId}/chronicle`,
    { params: forceRegenerate ? { forceRegenerate: 'true' } : undefined }
  );
  return res.data;
}
