import mongoose, { Schema, Document } from 'mongoose';
import { IDynamicStat } from '../types/character.types';

const DynamicStatSchema = new Schema(
  {
    k: { type: String, required: true },
    v: { type: Schema.Types.Mixed },
    t: { type: String, required: true },
    maxV: { type: Number },
    children: { type: [Schema.Types.Mixed], default: undefined }, // for 'object' type
  },
  { _id: false }
);

export interface ILocationDocument extends Document {
  regionId: mongoose.Types.ObjectId;
  playthroughId: mongoose.Types.ObjectId;
  name: string;
  description: string;
  type: 'town' | 'dungeon' | 'wilderness' | 'ruin' | 'sanctuary' | 'crossroad';
  discoveredAt: number;
  status: 'undiscovered' | 'known' | 'visited' | 'cleared';
  connectedLocations: mongoose.Types.ObjectId[];
  /** Estimated area of the location. */
  area: number;
  /** Display unit for this location's area (e.g. 'km²', 'ha'). */
  areaUnit: string;
  /** Normalised position within the region frame [0,1]. */
  pos: { x: number; y: number };
  dynamicStats: IDynamicStat[];
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

const LocationSchema = new Schema<ILocationDocument>(
  {
    regionId: {
      type: Schema.Types.ObjectId,
      ref: 'Region',
      required: true,
    },
    playthroughId: {
      type: Schema.Types.ObjectId,
      ref: 'Playthrough',
      required: false,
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
    type: {
      type: String,
      enum: ['town', 'dungeon', 'wilderness', 'ruin', 'sanctuary', 'crossroad'],
    },
    discoveredAt: {
      type: Number,
    },
    status: {
      type: String,
      enum: ['undiscovered', 'known', 'visited', 'cleared'],
      default: 'undiscovered',
    },
    connectedLocations: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Location',
      },
    ],
    area: {
      type: Number,
      min: 0,
      default: 0,
    },
    areaUnit: {
      type: String,
      default: 'km²',
    },
    pos: {
      x: { type: Number, min: 0, max: 1, default: 0.5 },
      y: { type: Number, min: 0, max: 1, default: 0.5 },
    },
    dynamicStats: {
      type: [DynamicStatSchema],
      default: [],
    },
    archivedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

LocationSchema.index({ regionId: 1, playthroughId: 1 });
// Partial unique index: one active location per name per playthrough
LocationSchema.index({ playthroughId: 1, name: 1 }, { unique: true, partialFilterExpression: { archivedAt: null, deletedAt: null } });

// Soft delete: auto-filter non-deleted and non-archived documents
LocationSchema.pre(['find', 'findOne', 'findOneAndUpdate', 'countDocuments'], function () {
  const filter = this.getFilter() as Record<string, unknown>;
  if (!('deletedAt' in filter)) {
    this.setQuery({ ...filter, deletedAt: null });
  }
  if (!('archivedAt' in filter)) {
    const currentFilter = this.getFilter() as Record<string, unknown>;
    this.setQuery({ ...currentFilter, archivedAt: null });
  }
});

export const Location = mongoose.model<ILocationDocument>('Location', LocationSchema);
