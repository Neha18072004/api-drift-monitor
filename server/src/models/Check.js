import mongoose, { Schema } from 'mongoose';
import { changeSchema } from './changeSchema.js';

export const CHECK_RESULTS = ['healthy', 'safe_drift', 'breaking_drift', 'error'];

const checkSchema = new Schema(
  {
    monitorId: { type: Schema.Types.ObjectId, ref: 'Monitor', required: true },
    checkedAt: { type: Date, required: true, default: Date.now },
    result: { type: String, enum: CHECK_RESULTS, required: true },
    httpStatus: { type: Number, default: null },
    responseTimeMs: { type: Number, default: null },
    changes: { type: [changeSchema], default: [] },
    errorMessage: { type: String, default: null },
  },
  { versionKey: false },
);

// Serves "the newest checks of one monitor", which is how history is read.
checkSchema.index({ monitorId: 1, checkedAt: -1 });

// MongoDB deletes a check 30 days after checkedAt; the TTL sweep runs about once a minute.
checkSchema.index({ checkedAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const Check = mongoose.model('Check', checkSchema);
