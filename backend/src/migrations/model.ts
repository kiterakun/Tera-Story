import mongoose, { Schema, Document } from 'mongoose';

/**
 * Tracks which migrations have already run. The migration runner records one
 * document per applied migration file so re-running the runner is a no-op.
 */
export interface IMigrationDocument extends Document {
  name: string;
  appliedAt: Date;
}

const MigrationSchema = new Schema<IMigrationDocument>(
  {
    name: { type: String, required: true, unique: true },
    appliedAt: { type: Date, default: Date.now },
  },
  { timestamps: false },
);

export const Migration = mongoose.model<IMigrationDocument>(
  'Migration',
  MigrationSchema,
);