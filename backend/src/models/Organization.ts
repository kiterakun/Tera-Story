import mongoose, { Schema } from 'mongoose';
import { IOrganizationDocument } from '../types/organization.types';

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

const OrganizationSchema = new Schema<IOrganizationDocument>(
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
    type: {
      type: String,
      required: true,
      trim: true,
    },
    worldId: {
      type: Schema.Types.ObjectId,
      ref: 'World',
      required: true,
    },
    playthroughId: {
      type: Schema.Types.ObjectId,
      ref: 'Playthrough',
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['active', 'disbanded', 'hidden'],
      default: 'active',
    },
    goals: {
      type: String,
      default: '',
    },
    structure: {
      type: String,
      default: '',
    },
    dynamicStats: {
      type: [DynamicStatSchema],
      default: [],
    },
    memberIds: [{
      type: Schema.Types.ObjectId,
      ref: 'Character',
    }],
    imageUrl: {
      type: String,
    },
    createdInChapterId: {
      type: String,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Pre-query hooks: exclude archived organizations — but only when the caller
// has not already filtered on `archivedAt`. The archive viewer and restore
// pass `archivedAt: { $ne: null }`; `this.where({ archivedAt: null })` merges
// with overwrite:true and would clobber that, breaking archive/restore.
OrganizationSchema.pre(['find', 'findOne', 'findOneAndUpdate'], function () {
  const filter = this.getFilter() as Record<string, unknown>;
  if (!('archivedAt' in filter)) {
    this.setQuery({ ...filter, archivedAt: null });
  }
});

// Index for fast lookups
OrganizationSchema.index({ playthroughId: 1, archivedAt: 1 });
OrganizationSchema.index({ worldId: 1 });
// Partial unique index: one active organization per name per playthrough
OrganizationSchema.index({ name: 1, playthroughId: 1 }, { unique: true, partialFilterExpression: { archivedAt: null } });

export const Organization = mongoose.model<IOrganizationDocument>('Organization', OrganizationSchema);
