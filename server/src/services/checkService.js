import { AppError } from '../middleware/AppError.js';
import { Check } from '../models/Check.js';
import { Monitor } from '../models/Monitor.js';
import { compareSchemas } from './compareSchemas.js';
import { fetchSchema } from './fetchSchema.js';

// Keeps documents far below MongoDB's 16 MB limit when an API changes completely.
export const MAX_STORED_CHANGES = 1000;

// IDs of monitors being checked right now. In memory, so it only covers one server process.
const runningChecks = new Set();

export async function runCheck(monitorId) {
  return withLock(monitorId, () => checkMonitor(monitorId, { replaceBaseline: false }));
}

export async function acceptBaseline(monitorId) {
  return withLock(monitorId, async () => {
    const { monitor, check } = await checkMonitor(monitorId, { replaceBaseline: true });
    if (check.result === 'error') {
      throw new AppError(502, 'Could not fetch the API, so the baseline was not changed', {
        reason: check.errorMessage,
      });
    }
    return { monitor, check };
  });
}

async function withLock(monitorId, task) {
  const key = String(monitorId).toLowerCase();
  if (runningChecks.has(key)) {
    throw new AppError(409, 'A check is already running for this monitor');
  }

  runningChecks.add(key);
  try {
    return await task();
  } finally {
    runningChecks.delete(key);
  }
}

async function checkMonitor(monitorId, { replaceBaseline }) {
  const existing = await Monitor.findById(monitorId);
  if (!existing) throw new AppError(404, 'Monitor not found');

  const checkedAt = new Date();
  const { schema, httpStatus, responseTimeMs, errorMessage } = await fetchSchema(existing.url);

  const needsBaseline = replaceBaseline || !existing.baselineSchema;
  const { result, changes } = evaluate(schema, needsBaseline ? schema : existing.baselineSchema);

  const update = { status: result, lastCheckedAt: checkedAt, lastError: errorMessage };
  if (schema) {
    // After an error these stay as they were, so known drift remains visible.
    update.currentChanges = changes;
    if (needsBaseline) update.baselineSchema = schema;
  }

  // Updates only these fields, so an edit made during the fetch is not overwritten.
  const monitor = await Monitor.findByIdAndUpdate(monitorId, update, { returnDocument: 'after' });
  if (!monitor) throw new AppError(404, 'Monitor was deleted during the check');

  const check = await Check.create({
    monitorId: monitor._id,
    checkedAt,
    result,
    httpStatus,
    responseTimeMs,
    changes,
    errorMessage,
  });
  return { monitor, check };
}

function evaluate(schema, baseline) {
  if (!schema) return { result: 'error', changes: [] };

  const changes = compareSchemas(baseline, schema);
  const breaking = changes.filter((change) => change.severity === 'BREAKING');
  const safe = changes.filter((change) => change.severity === 'SAFE');

  return {
    result: getResult(breaking, safe),
    changes: [...breaking, ...safe].slice(0, MAX_STORED_CHANGES),
  };
}

function getResult(breaking, safe) {
  if (breaking.length > 0) return 'breaking_drift';
  if (safe.length > 0) return 'safe_drift';
  return 'healthy';
}
