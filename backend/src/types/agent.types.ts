import type { IResourceTemplate } from './world.types';

export interface IEntityRef {
  name: string;
  rarity: string;
  status?: string;
  category?: string;
}

export interface ICharacterRef {
  name: string;
  role: 'protagonist' | 'npc';
  status: string;
  /** True when the context agent flagged this character as relevant to the
   *  current scene. The writer prioritizes these when weaving characters in. */
  sceneRelevant?: boolean;
  description: string;
  dynamicStats: Record<string, string | number | boolean>;
  background?: string;
  personality?: string;
  goals?: string;
  appearance?: string;
}

export interface IRelationshipRef {
  characterA: string;
  characterB: string;
  type: string;
  intensity: number;
}

export interface IConsequenceSeedRef {
  description: string;
  impact: string;
  tags: string[];
  triggerChapterIndex: number;
}

export interface ICombatRef {
  combatId: string;
  context: string;
  status: string;
  combatants: Array<{ name: string; side: string; currentHp: number; maxHp: number; defeated: boolean }>;
  availableActions: string[];
  roundCount: number;
}

export interface IOrganizationRef {
  name: string;
  type: string;
  status: string;
  description: string;
  goals: string;
  structure: string;
  dynamicStats: Record<string, string | number | boolean>;
  memberCount: number;
}

export interface ILocationNode {
  id: string;
  name: string;
  type: string;
  description: string;
  status: string;
  /** Estimated area. */
  area: number;
  /** Unit of `area` (e.g. 'km²', 'ha'). */
  areaUnit?: string;
  pos: { x: number; y: number };
  connectedLocationIds: string[];
  dynamicStats?: Record<string, string | number | boolean>;
}

/** A node in the multiverse map (any tier). */
export interface IMapNodeRef {
  id: string;
  name: string;
  tierType: string;
  level: number;
  description: string;
  status: string;
  area?: number;
  areaUnit?: string;
  pos: { x: number; y: number };
  parentId?: string | null;
  neighborIds: string[];
  connectedNodeIds: string[];
  mandatory?: Record<string, unknown>;
  dynamicStats?: Record<string, string | number | boolean>;
}

/** A node reachable by the protagonist's movement, with travel cost. */
export interface IReachableNode {
  id: string;
  name: string;
  tierType: string;
  level: number;
  costKm: number;
  /** 8-point compass direction from the current node. */
  direction: string;
  /** Node-id path (excluding the start) to reach it. */
  path: string[];
}

export interface IWorldSnapshot {
  world: { name: string; genre: string; description: string; totalArea?: number; areaUnit?: string; mapScale?: string };
  /** Multiverse map (new model). Empty for legacy worlds. */
  mapTree: {
    scale?: string;
    nodes: IMapNodeRef[];
    currentNodeId?: string | null;
  };
  /** Movement capability of the protagonist + reachable nodes (multiverse). */
  movement?: {
    mode: string;
    range: number;
    unit: string;
    reachable: IReachableNode[];
  };
  /** Legacy 4-level map (old worlds). */
  map: {
    continents: Array<{
      id: string;
      name: string;
      terrainType: string;
      climate: string;
      dominantCulture: string;
      area: number;
      areaUnit?: string;
      center: { x: number; y: number };
      neighborIds: string[];
    }>;
    currentContinent: {
      id: string;
      name: string;
      terrainType: string;
      area: number;
      areaUnit?: string;
    } | null;
    currentRegion: {
      id: string;
      name: string;
      terrainType: string;
      dangerLevel: number;
      area: number;
      areaUnit?: string;
      center: { x: number; y: number };
      neighborRegionIds: string[];
    } | null;
    adjacentRegions: Array<{ id: string; name: string; terrainType: string; dangerLevel: number; area: number; areaUnit?: string }>;
  };
  geography: {
    currentLocation: ILocationNode | null;
    reachableLocations: ILocationNode[];
    nearbyLocations: ILocationNode[];
    undiscoveredCount: number;
  };
  characters: ICharacterRef[];
  items: IEntityRef[];
  specialItems: IEntityRef[];
  organizations: IOrganizationRef[];
  relationships: IRelationshipRef[];
  matureConsequences: IConsequenceSeedRef[];
  activeCombat: ICombatRef | null;
  templates: {
    resource: IResourceTemplate[];
    locationResource: IResourceTemplate[];
    specialItemCategories: Array<{ category: string; description: string; fields: Array<{ name: string; type: string; options?: string[]; required?: boolean }> }>;
  };
  arc: {
    currentArcId?: string;
    chapterCount: number;
    recentChapters: Array<{ content: string; chapterIndex: number }>;
    bridgeChapter?: { content: string; chapterIndex: number } | null;
    previousArcSummaries: Array<{ title: string; summary?: string; arcIndex: number }>;
  };
  premise?: string;
  directorSettings?: { tone: string; pacing: string; narrativeStyle: string };
  playerChoice: string;
  language: string;
  currentRegionId?: string;
  usage?: { inputTokens: number; outputTokens: number };
}

export interface IContextOutput {
  outline: string;
  filteredContext: string;
  premise?: string;
  directorSettings?: { tone: string; pacing: string; narrativeStyle: string };
  activeCharacters: ICharacterRef[];
  existingItems: IEntityRef[];
  existingSpecialItems: IEntityRef[];
  specialItemTemplateCategories: Array<{ category: string; description: string; fields: Array<{ name: string; type: string; options?: string[]; required?: boolean }> }>;
  currentScene: string;
  relevantPlotPoints: string[];
  resourceTemplates?: IResourceTemplate[];
  locationResourceTemplates?: IResourceTemplate[];
  relationships: IRelationshipRef[];
  matureConsequences: IConsequenceSeedRef[];
  activeCombat: ICombatRef | null;
  organizations?: IOrganizationRef[];
  geography?: {
    currentContinent?: { name: string; description: string; terrainType: string };
    currentRegion?: { name: string; description: string; terrainType: string; dangerLevel: number } | null;
    currentLocation?: { name: string; type: string; description: string; status: string; dynamicStats?: Record<string, string | number | boolean> } | null;
    nearbyLocations?: Array<{ name: string; type: string; description: string; status: string; dynamicStats?: Record<string, string | number | boolean> }>;
  };
  currentRegionId?: string;
  /** Number of chapters in the current arc (so the writer knows arc length). */
  arcChapterCount?: number;
  usage?: { inputTokens: number; outputTokens: number };
}

export interface IWriterOutput {
  content: string;
  choices: import('./story.types').IChoice[];
  newCharacters: Array<{ name: string; description: string; stats?: Record<string, string | number> }>;
  newItems: Array<{ name: string; description: string; rarity?: string }>;
  newSpecialItems: Array<{ name: string; description: string; category: string; rarity?: string }>;
  statUpdates: Array<{ characterName: string; statKey: string; value: string | number }>;
}

export interface ISupportOutput {
  // For world enrichment
  name?: string;
  description?: string;
  genre?: string;
  resourceTemplates?: import('./world.types').IResourceTemplate[];
  locationResourceTemplates?: import('./world.types').IResourceTemplate[];
  // For character enrichment
  characterName?: string;
  characterDescription?: string;
  suggestedStats?: import('./character.types').IDynamicStat[];
  // For choice enrichment
  enrichedChoices?: import('./story.types').IChoice[];
}
