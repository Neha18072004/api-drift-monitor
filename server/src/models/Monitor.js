import mongoose, { Schema } from 'mongoose';
import { changeSchema } from './changeSchema.js';

export const MONITOR_STATUSES = ['pending', 'healthy', 'safe_drift', 'breaking_drift', 'error'];

const monitorSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    intervalMinutes: { type: Number, min: 1, default: 5 },
    isActive: { type: Boolean, default: true },
    // Mixed because the structure is recursive. See services/inferSchema.js for its shape.
    baselineSchema: { type: Schema.Types.Mixed, default: null },
    status: { type: String, enum: MONITOR_STATUSES, default: 'pending' },
    currentChanges: { type: [changeSchema], default: [] },
    lastCheckedAt: { type: Date, default: null },
    lastError: { type: String, default: null },
  },
  { timestamps: true, versionKey: false },
);

export const Monitor = mongoose.model('Monitor', monitorSchema);
