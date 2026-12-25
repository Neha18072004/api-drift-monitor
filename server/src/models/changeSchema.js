import { Schema } from 'mongoose';

// One structural difference. Embedded in both Monitor and Check.
export const changeSchema = new Schema(
  {
    path: { type: String, required: true },
    kind: { type: String, required: true },
    severity: { type: String, enum: ['BREAKING', 'SAFE'], required: true },
    before: { type: String, default: null },
    after: { type: String, default: null },
  },
  { _id: false },
);
