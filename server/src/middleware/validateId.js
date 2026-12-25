import mongoose from 'mongoose';
import { AppError } from './AppError.js';

// Runs through router.param('id', ...) before any handler with :id in its path.
export function validateId(req, res, next, id) {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw new AppError(400, 'Invalid monitor ID');
  }
  next();
}
