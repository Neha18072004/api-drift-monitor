import { AppError } from '../middleware/AppError.js';

const MAX_NAME_LENGTH = 100;
const MAX_URL_LENGTH = 2048;

// Each rule returns an error message, or null when the value is fine.
const RULES = {
  name: (value) => {
    if (typeof value !== 'string' || !value.trim()) return 'Name is required';
    if (value.trim().length > MAX_NAME_LENGTH) {
      return `Name must be at most ${MAX_NAME_LENGTH} characters`;
    }
    return null;
  },
  url: (value) => {
    if (typeof value !== 'string' || !value.trim()) return 'URL is required';
    if (value.length > MAX_URL_LENGTH) return `URL must be at most ${MAX_URL_LENGTH} characters`;
    return null;
  },
  intervalMinutes: (value) =>
    Number.isInteger(value) && value >= 1 ? null : 'Interval must be a whole number, 1 or more',
  isActive: (value) => (typeof value === 'boolean' ? null : 'isActive must be true or false'),
};

export function validateNewMonitor(body) {
  return validate(body, {
    allowed: ['name', 'url', 'intervalMinutes'],
    required: ['name', 'url'],
  });
}

export function validateMonitorUpdate(body) {
  const update = validate(body, { allowed: ['name', 'intervalMinutes', 'isActive'], required: [] });
  if (Object.keys(update).length === 0) {
    throw new AppError(400, 'Provide at least one of: name, intervalMinutes, isActive');
  }
  return update;
}

function validate(body, { allowed, required }) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'Request body must be a JSON object');
  }

  const errors = {};
  for (const field of Object.keys(body)) {
    if (!allowed.includes(field)) errors[field] = 'This field cannot be set';
  }
  for (const field of allowed) {
    if (!(field in body) && !required.includes(field)) continue;
    const message = RULES[field](body[field]);
    if (message) errors[field] = message;
  }

  if (Object.keys(errors).length > 0) throw new AppError(400, 'Validation failed', errors);
  return body;
}
