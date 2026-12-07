export type CharacterStatus = 'active' | 'dead' | 'injured' | 'missing';

export type MovementMode = 'foot' | 'mount' | 'flight' | 'swim' | 'teleport' | 'portal' | 'custom';
export type MovementUnit = 'm' | 'km' | 'thiên lý' | 'dặm' | 'AU' | 'năm ánh sáng' | 'vũ trụ' | 'custom';

export const MOVEMENT_MODES: readonly MovementMode[] = [
  'foot', 'mount', 'flight', 'swim', 'teleport', 'portal', 'custom',
];
export const MOVEMENT_UNITS: readonly MovementUnit[] = [
  'm', 'km', 'thiên lý', 'dặm', 'AU', 'năm ánh sáng', 'vũ trụ', 'custom',
];

/** How a character gets around. `range: 0` = unlimited (within context). */
export interface IMovement {
  mode: MovementMode;
  /** Max travel cost per move; 0 = unlimited (teleport / godlike). */
  range: number;
  unit: MovementUnit;
  /** Multiplier on distance (e.g. flight 0.5). Defaults to 1. */
  costPerKm?: number;
  /** Special condition required for portal/teleport edges (e.g. "portal mở"). */
  conditions?: string;
}

export const DEFAULT_MOVEMENT: IMovement = {
  mode: 'foot',
  range: 10,
  unit: 'km',
  costPerKm: 1,
};

export interface IDynamicStat {
  k: string;   // key — matches world resourceTemplate.key
  v: string | number | boolean; // value
  t: string;   // type — matches resourceTemplate.type
  maxV?: number; // only for 'pool' type — current maximum (e.g. max HP after buffs/debuffs)
  children?: IDynamicStat[]; // only for 'object' type — nested sub-properties
}

export interface ICharacterBase {
  name: string;
  description: string;
  imageUrl?: string;
  role: 'protagonist' | 'npc';
  status: CharacterStatus;
  background: string;    // backstory, origin
  personality: string;   // personality traits
  goals: string;         // motivations, objectives
  appearance: string;    // physical description
}

export interface ICharacter extends ICharacterBase {
  _id: string;
  playthroughId: string;
  worldId: string;
  userId: string;
  createdInChapterId?: string;
  dynamicStats: IDynamicStat[];
  movement?: IMovement;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
