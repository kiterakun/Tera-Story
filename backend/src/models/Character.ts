import mongoose, { Schema, Document } from 'mongoose';
import { IDynamicStat } from '../types/character.types';

export interface ICharacterDocument extends Document {
  name: string;
  description: string;
  imageUrl?: string;
  role: 'protagonist' | 'npc';
  /** Creator-tool significance gate: key entities get portraits and roster
   *  priority; supporting ones register without image spend. Undefined for
   *  user-created characters and legacy rows. */
  significance?: 'key' | 'supporting';
  status: 'active' | 'dead' | 'injured' | 'missing';
  playthroughId: mongoose.Types.ObjectId;
  worldId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  createdInChapterId?: mongoose.Types.ObjectId;
  dynamicStats: IDynamicStat[];
  /** How this character travels between map nodes (movement capability). */
  movement?: import('../types/character.types').IMovement;
  background: string;
  personality: string;
  goals: string;
  appearance: string;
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
    children: { type: [Schema.Types.Mixed], default: undefined }, // for 'object' type
  },
  { _id: false }
);

const CharacterSchema = new Schema<ICharacterDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    imageUrl: {
      type: String,
    },
    role: {
      type: String,
      enum: ['protagonist', 'npc'],
      required: true,
    },
    significance: {
      type: String,
      enum: ['key', 'supporting'],
    },
    status: {
      type: String,
      enum: ['active', 'dead', 'injured', 'missing'],
      default: 'active',
    },
    playthroughId: {
      type: Schema.Types.ObjectId,
      ref: 'Playthrough',
      required: true,
    },
    worldId: {
      type: Schema.Types.ObjectId,
      ref: 'World',
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdInChapterId: {
      type: Schema.Types.ObjectId,
      ref: 'Chapter',
    },
    dynamicStats: {
      type: [DynamicStatSchema],
      default: [],
    },
    movement: {
      mode: { type: String, enum: ['foot', 'mount', 'flight', 'swim', 'teleport', 'portal', 'custom'] },
      range: { type: Number, min: 0 },
      unit: { type: String },
      costPerKm: { type: Number, min: 0 },
      conditions: { type: String },
    },
    background: {
      type: String,
      default: '',
    },
    personality: {
      type: String,
      default: '',
    },
    goals: {
      type: String,
      default: '',
    },
    appearance: {
      type: String,
      default: '',
    },
    archivedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Indexes
CharacterSchema.index({ playthroughId: 1, role: 1 });
CharacterSchema.index({ 'dynamicStats.k': 1, 'dynamicStats.v': 1 });
// Partial unique index: one active character per name per playthrough
CharacterSchema.index({ playthroughId: 1, name: 1 }, { unique: true, partialFilterExpression: { archivedAt: null, deletedAt: null } });

// Soft delete: auto-filter non-deleted and non-archived documents
CharacterSchema.pre(['find', 'findOne', 'findOneAndUpdate', 'countDocuments'], function () {
  const filter = this.getFilter() as Record<string, unknown>;
  if (!('deletedAt' in filter)) {
    this.setQuery({ ...filter, deletedAt: null });
  }
  if (!('archivedAt' in filter)) {
    const currentFilter = this.getFilter() as Record<string, unknown>;
    this.setQuery({ ...currentFilter, archivedAt: null });
  }
});

export const Character = mongoose.model<ICharacterDocument>('Character', CharacterSchema);
