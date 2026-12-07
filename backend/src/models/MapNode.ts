import mongoose, { Schema, Document } from 'mongoose';
import { IDynamicStat } from '../types/character.types';

/** The tier types, ordered top → bottom. `super-continent` shares the planet level. */
export type MapTierType = 'multiverse' | 'world' | 'planet' | 'super-continent' | 'region' | 'location';

export const MAP_TIER_ORDER: MapTierType[] = ['multiverse', 'world', 'planet', 'super-continent', 'region', 'location'];

/** Absolute tier level (0 = top … 4 = location). `super-continent` is at the planet level (2). */
const TIER_LEVEL: Record<MapTierType, number> = {
  multiverse: 0,
  world: 1,
  planet: 2,
  'super-continent': 2,
  region: 3,
  location: 4,
};

export function tierLevel(tier: MapTierType): number {
  return TIER_LEVEL[tier];
}

/** Node lifecycle status. `traveling` = the protagonist is on the way (still at `fromNodeId`). */
export type MapNodeStatus = 'undiscovered' | 'known' | 'visited' | 'cleared' | 'traveling';

export interface IMapNodeDocument extends Document {
  worldId: mongoose.Types.ObjectId;
  /** Parent node (null for the top tier of a world). */
  parentId: mongoose.Types.ObjectId | null;
  /** Set for playthrough-scoped nodes; null/undefined for world-level nodes. */
  playthroughId?: mongoose.Types.ObjectId | null;
  /** Depth as an absolute tier index (0 = multiverse … 4 = location). */
  level: number;
  tierType: MapTierType;
  name: string;
  description: string;
  /** Estimated area (magnitude in `areaUnit`). Optional — top tiers are unbounded. */
  area?: number;
  areaUnit: string;
  /** Normalised centre/position within the parent frame [0,1]. */
  pos: { x: number; y: number };
  /** Symmetric adjacency (same tier). */
  neighbors: mongoose.Types.ObjectId[];
  /** Travel graph edges (any tier), optionally weighted. */
  connectedNodeIds: mongoose.Types.ObjectId[];
  /** Edges (subset of connectedNodeIds) that require a special event / teleport-portal mode. */
  portalEdgeIds: mongoose.Types.ObjectId[];
  status: MapNodeStatus;
  /** Locked mandatory metrics for this tier (agent must NOT recreate). */
  mandatory: Record<string, unknown>;
  /** User/AI custom metrics (agent only writes these). */
  dynamicStats: IDynamicStat[];
  /** Chapter that created this node (for idempotent tools-phase cleanup). */
  createdInChapterId?: mongoose.Types.ObjectId | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

const DynamicStatSchema = new Schema(
  {
    k: { type: String, required: true },
    v: { type: Schema.Types.Mixed },
    t: { type: String, required: true },
    maxV: { type: Number },
    children: { type: [Schema.Types.Mixed], default: undefined },
  },
  { _id: false }
);

const MapNodeSchema = new Schema<IMapNodeDocument>(
  {
    worldId: {
      type: Schema.Types.ObjectId,
      ref: 'World',
      required: true,
    },
    parentId: {
      type: Schema.Types.ObjectId,
      ref: 'MapNode',
      default: null,
    },
    playthroughId: {
      type: Schema.Types.ObjectId,
      ref: 'Playthrough',
      required: false,
    },
    level: {
      type: Number,
      required: true,
      min: 0,
    },
    tierType: {
      type: String,
      enum: MAP_TIER_ORDER,
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    area: {
      type: Number,
      min: 0,
    },
    areaUnit: {
      type: String,
      default: 'km²',
    },
    pos: {
      x: { type: Number, min: 0, max: 1, default: 0.5 },
      y: { type: Number, min: 0, max: 1, default: 0.5 },
    },
    neighbors: [
      {
        type: Schema.Types.ObjectId,
        ref: 'MapNode',
      },
    ],
    connectedNodeIds: [
      {
        type: Schema.Types.ObjectId,
        ref: 'MapNode',
      },
    ],
    portalEdgeIds: [
      {
        type: Schema.Types.ObjectId,
        ref: 'MapNode',
      },
    ],
    status: {
      type: String,
      enum: ['undiscovered', 'known', 'visited', 'cleared', 'traveling'],
      // World geography starts undiscovered; playthrough-scoped creation
      // (spawn / in-story) explicitly defaults to 'known' in mapAgent.
      default: 'undiscovered',
    },
    mandatory: {
      type: Schema.Types.Mixed,
      default: {},
    },
    dynamicStats: {
      type: [DynamicStatSchema],
      default: [],
    },
    createdInChapterId: {
      type: Schema.Types.ObjectId,
      ref: 'Chapter',
      default: null,
    },
    archivedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

MapNodeSchema.index({ worldId: 1, parentId: 1 });
MapNodeSchema.index({ worldId: 1, level: 1 });
MapNodeSchema.index({ playthroughId: 1 });
// Partial unique index: one active node per name per parent per playthrough scope, within a world.
MapNodeSchema.index(
  { worldId: 1, parentId: 1, playthroughId: 1, name: 1 },
  { unique: true, partialFilterExpression: { archivedAt: null, deletedAt: null } }
);

// Soft delete: auto-filter non-deleted and non-archived documents.
MapNodeSchema.pre(['find', 'findOne', 'findOneAndUpdate', 'countDocuments'], function () {
  const filter = this.getFilter() as Record<string, unknown>;
  if (!('deletedAt' in filter)) {
    this.setQuery({ ...filter, deletedAt: null });
  }
  if (!('archivedAt' in filter)) {
    const currentFilter = this.getFilter() as Record<string, unknown>;
    this.setQuery({ ...currentFilter, archivedAt: null });
  }
});

export const MapNode = mongoose.model<IMapNodeDocument>('MapNode', MapNodeSchema);

/**
 * Scope filter for the map nodes visible in one playthrough: world-level
 * nodes (`playthroughId` null — which in Mongo also matches documents where
 * the field is absent) plus that playthrough's own nodes. Other
 * playthroughs' nodes must never leak into a snapshot, a travel graph, or
 * the map customiser. With no playthroughId it returns world-level only.
 */
export function visibleMapNodeFilter(worldId: string, playthroughId?: string | null) {
  if (!playthroughId) return { worldId, playthroughId: null };
  return { worldId, $or: [{ playthroughId: null }, { playthroughId }] };
}