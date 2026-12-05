import mongoose, { Schema, Document } from 'mongoose';

export interface IRegionDocument extends Document {
  continentId: mongoose.Types.ObjectId;
  name: string;
  description: string;
  terrainType: string;
  neighborRegions: mongoose.Types.ObjectId[];
  locations: mongoose.Types.ObjectId[];
  dangerLevel: number;
  resources: string[];
  /** Share of the parent continent's area (Σ across regions = 100). */
  areaPercent: number;
  /** Normalised centre within the continent frame [0,1]. */
  center: { x: number; y: number };
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

const RegionSchema = new Schema<IRegionDocument>(
  {
    continentId: {
      type: Schema.Types.ObjectId,
      ref: 'Continent',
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
    terrainType: {
      type: String,
    },
    neighborRegions: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Region',
      },
    ],
    locations: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Location',
      },
    ],
    dangerLevel: {
      type: Number,
      min: 1,
      max: 10,
      default: 1,
    },
    resources: [{ type: String }],
    areaPercent: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    center: {
      x: { type: Number, min: 0, max: 1, default: 0.5 },
      y: { type: Number, min: 0, max: 1, default: 0.5 },
    },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

RegionSchema.index({ continentId: 1 });

// Soft delete: auto-filter non-deleted documents
RegionSchema.pre(['find', 'findOne', 'findOneAndUpdate', 'countDocuments'], function () {
  const filter = this.getFilter() as Record<string, unknown>;
  if (!('deletedAt' in filter)) {
    this.setQuery({ ...filter, deletedAt: null });
  }
});

export const Region = mongoose.model<IRegionDocument>('Region', RegionSchema);
