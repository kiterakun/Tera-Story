import type { IResourceTemplate } from './world.types';
import type { IMovement } from './character.types';

/** One dynamic stat as handed to agents — keeps type/max/children so pools
 *  render as current/maximum and object stats stay nested. */
export interface IStatRef {
  k: string;
  v: string | number | boolean;
  t: string;
  maxV?: number;
  children?: IStatRef[];
}

export interface IEntityRef {
  name: string;
  rarity: string;
  status?: string;
  category?: string;
  description?: string;
  /** Item properties / special-item custom fields (so Pass 2 merges with eyes open). */
  properties?: Record<string, unknown>;
  customFields?: Record<string, unknown>;
}

export interface ICharacterRef {
  name: string;
  role: 'protagonist' | 'npc';
  status: string;
  /** True when the context agent flagged this character as relevant to the
   *  current scene. The writer prioritizes these when weaving characters in. */
  sceneRelevant?: boolean;
  /** Creator-tool significance tier (key entities carry portraits/priority). */
  significance?: 'key' | 'supporting';
  description: string;
  dynamicStats: IStatRef[];
  /** How this character travels (protagonist drives reachability; NPC values inform prose). */
  movement?: IMovement;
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
  /** Latest narrative reason for the current state (from updateRelationship). */
  reason?: string;
}

export interface IConsequenceSeedRef {
  id: string;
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
  dynamicStats: IStatRef[];
  memberCount: number;
  /** Member names (memberships are otherwise write-only for the agents). */
  memberNames?: string[];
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
  portalEdgeIds?: string[];
  mandatory?: Record<string, unknown>;
  dynamicStats?: IStatRef[];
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

/** One end-of-chapter choice as handed to agents (continuity anchor material). */
export interface IChapterChoiceRef {
  text: string;
  type: 'continue' | 'new_arc' | 'custom';
  travelTo?: string;
  travelMode?: string;
}

/** A past chapter as handed to agents — prose PLUS the choices it presented,
 *  so the next chapter can continue from the exact decision point. */
export interface IChapterRef {
  content: string;
  chapterIndex: number;
  choices?: IChapterChoiceRef[];
}

export interface IWorldSnapshot {
  world: { name: string; genre: string; description: string; totalArea?: number; areaUnit?: string; mapScale: string };
  /** Multiverse map: tiered nodes + current position. */
  mapTree: {
    scale: string;
    nodes: IMapNodeRef[];
    currentNodeId?: string | null;
  };
  /** Movement capability of the protagonist + reachable nodes. */
  movement?: {
    mode: string;
    range: number;
    unit: string;
    costPerKm?: number;
    conditions?: string;
    reachable: IReachableNode[];
  };
  /** Pending travel declared by the previous chapter's choice (arrives at this chapter's end). */
  travelStatus?: { fromNodeId: string; toNodeId: string; mode: string } | null;
  characters: ICharacterRef[];
  items: IEntityRef[];
  specialItems: IEntityRef[];
  organizations: IOrganizationRef[];
  relationships: IRelationshipRef[];
  matureConsequences: IConsequenceSeedRef[];
  /** Delayed-choice echoes still pending (planted/approaching) so agents can weave + resolve them in-story. */
  pendingEchoes?: Array<{ id: string; description: string; type: string; targetChapterIndex: number; triggerChapterIndex: number }>;
  activeCombat: ICombatRef | null;
  templates: {
    resource: IResourceTemplate[];
    locationResource: IResourceTemplate[];
    specialItemCategories: Array<{ category: string; description: string; fields: Array<{ name: string; type: string; options?: string[]; required?: boolean }> }>;
    /** Organization type templates (type + its stat defaults) so the writer
     *  can create/update organizations with legal types and stat keys. */
    organizations: Array<{ type: string; description?: string; defaultStats: IResourceTemplate[] }>;
  };
  arc: {
    currentArcId?: string;
    /** Completed chapters across the playthrough (maturity windows only). */
    chapterCount: number;
    /** Global 0-based index of the chapter this snapshot was built FOR. */
    nextChapterIndex?: number;
    recentChapters: IChapterRef[];
    bridgeChapter?: IChapterRef | null;
    previousArcSummaries: Array<{ title: string; summary?: string; arcIndex: number }>;
  };
  premise?: string;
  directorSettings?: { tone: string; pacing: string; narrativeStyle: string };
  playerChoice: string;
  /** The picked choice resolved structurally (type/travel) — the continuity
   *  anchor contract: this exact action opens the chapter being generated. */
  chosenChoice?: IChapterChoiceRef;
  language: string;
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
  sceneBeats?: string[];
  endingHook?: string;
  activeCharacterNotes?: Array<{ name: string; motivation: string; attitude: string }>;
  relevantPlotPoints: string[];
  resourceTemplates?: IResourceTemplate[];
  locationResourceTemplates?: IResourceTemplate[];
  organizationTemplates?: Array<{ type: string; description?: string; defaultStats: IResourceTemplate[] }>;
  relationships: IRelationshipRef[];
  matureConsequences: IConsequenceSeedRef[];
  activeCombat: ICombatRef | null;
  organizations?: IOrganizationRef[];
  /** Number of chapters in the current arc (so the writer knows arc length). */
  arcChapterCount?: number;
  /** Context agent's statement of how this chapter continues the previous one
   *  (final moment → chosen action → opening state). Optional/tolerant. */
  continuityAnchor?: string;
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
