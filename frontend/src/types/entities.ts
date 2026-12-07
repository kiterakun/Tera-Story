export interface DynamicStat {
  k: string;
  v: number | string | boolean;
  t: string;
  maxV?: number; // only for 'pool' type
  children?: DynamicStat[]; // only for 'object' type — nested sub-properties
}

export type CharacterStatus = 'active' | 'dead' | 'injured' | 'missing';
export type ItemStatus = 'active' | 'destroyed' | 'lost' | 'consumed';
export type SpecialItemStatus = 'active' | 'sealed' | 'lost' | 'consumed';

export type MovementMode = 'foot' | 'mount' | 'flight' | 'swim' | 'teleport' | 'portal' | 'custom';
export type MovementUnit = 'm' | 'km' | 'thiên lý' | 'dặm' | 'AU' | 'năm ánh sáng' | 'vũ trụ' | 'custom';

/** How a character travels between map nodes; drives movement reachability in Play. */
export interface CharacterMovement {
  mode: MovementMode;
  /** Max travel cost per move; 0 = unlimited (teleport / godlike). */
  range: number;
  unit: MovementUnit;
  /** Distance cost multiplier (e.g. flight 0.5). */
  costPerKm?: number;
  /** Special condition required for portal/teleport travel. */
  conditions?: string;
}

export const DEFAULT_MOVEMENT: CharacterMovement = {
  mode: 'foot',
  range: 10,
  unit: 'km',
  costPerKm: 1,
};

export const MOVEMENT_MODES: readonly MovementMode[] = [
  'foot', 'mount', 'flight', 'swim', 'teleport', 'portal', 'custom',
];
export const MOVEMENT_UNITS: readonly MovementUnit[] = [
  'm', 'km', 'thiên lý', 'dặm', 'AU', 'năm ánh sáng', 'vũ trụ', 'custom',
];

export interface Character {
  _id: string;
  name: string;
  description: string;
  imageUrl?: string;
  role: 'protagonist' | 'npc';
  status: CharacterStatus;
  dynamicStats: DynamicStat[];
  /** Travel capability (protagonist: gates reachable map nodes in Play). */
  movement?: CharacterMovement;
  background: string;
  personality: string;
  goals: string;
  appearance: string;
  playthroughId: string;
  worldId: string;
  userId: string;
  createdInChapterId?: string;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Arc { 
  _id: string; 
  title: string; 
  summary?: string; 
  arcIndex: number; 
  status: 'active' | 'completed'; 
}

export interface PlaythroughTravelStatus {
  fromNodeId: string;
  toNodeId: string;
  mode: 'foot' | 'mount' | 'flight' | 'swim' | 'teleport' | 'portal' | 'custom';
}

export interface Playthrough {
  _id: string;
  name: string;
  worldId: string;
  status: 'active' | 'paused' | 'completed';
  premise?: string;
  currentArcIndex: number;
  /** Current map node (multiverse worlds). */
  currentNodeId?: string | null;
  /** Set while the protagonist is on the way to `toNodeId`. */
  travelStatus?: PlaythroughTravelStatus | null;
  /** Updated on every chapter generation; gates the whispers modal. */
  lastActiveAt?: string;
  createdAt: string;
}

export type OrganizationStatus = 'active' | 'disbanded' | 'hidden';

export interface Organization {
  _id: string;
  name: string;
  description: string;
  type: string;
  status: OrganizationStatus;
  goals: string;
  structure: string;
  dynamicStats: DynamicStat[];
  memberIds: string[] | Character[];
  playthroughId: string;
  worldId: string;
  imageUrl?: string;
  archivedAt?: string | null;
  createdAt: string;
}

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface Item {
  _id: string;
  name: string;
  description: string;
  rarity: ItemRarity;
  status: ItemStatus;
  imageUrl?: string;
  ownerId?: string;
  playthroughId: string;
  createdInChapterId?: string;
  properties: Record<string, unknown>;
  archivedAt?: string | null;
  createdAt: string;
}

export interface SpecialItem {
  _id: string;
  name: string;
  description: string;
  category: string;
  rarity: ItemRarity;
  status: SpecialItemStatus;
  imageUrl?: string;
  ownerId?: string;
  playthroughId: string;
  createdInChapterId?: string;
  customFields: Record<string, unknown>;
  archivedAt?: string | null;
  createdAt: string;
}

export interface ConsequenceSeed {
  _id: string;
  description: string;
  triggerChapterIndex: number;
  minChapterDelay: number;
  activated: boolean;
  activatedInChapterId?: string;
  impact: 'minor' | 'major' | 'critical';
  tags: string[];
  createdAt: string;
}

export interface ResourceTemplate {
  key: string;
  type: 'number' | 'text' | 'progress' | 'enum' | 'pool' | 'object';
  min?: number;
  max?: number;
  defaultValue?: string | number;
  displayFormat?: string;
  options?: string[];
  children?: ResourceTemplate[]; // for 'object' type — nested sub-property templates
}

export interface SpecialItemFieldDefinition {
  name: string;
  type: 'text' | 'number' | 'enum';
  options?: string[];
  required?: boolean;
}

export interface SpecialItemTemplate {
  _id?: string;
  worldId?: string;
  category: string;
  description: string;
  fields: SpecialItemFieldDefinition[];
}

export interface OrganizationTemplate {
  type: string;
  description: string;
  defaultStats: ResourceTemplate[];
}

export interface World {
  _id: string;
  name: string;
  description: string;
  genre: 'fantasy' | 'sci-fi' | 'wuxia' | 'modern' | 'custom';
  imageUrl?: string;
  /** Total world surface area (magnitude in `areaUnit`). Auto-generated by the map agent when omitted. */
  totalArea?: number;
  /** Display unit for the area (e.g. 'km²', 'năm ánh sáng', 'AU'). Defaults to 'km²'. */
  areaUnit?: string;
  /** Chosen world scale (required) — fixes the top tier (multiverse|world|planet|super-continent). */
  mapScale: 'multiverse' | 'world' | 'planet' | 'super-continent';
  visibility?: 'private' | 'public';
  shareToken?: string;
  resourceTemplates: ResourceTemplate[];
  locationResourceTemplates: ResourceTemplate[];
  organizationTemplates: OrganizationTemplate[];
  createdAt: string;
  updatedAt: string;
}
