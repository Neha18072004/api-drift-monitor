import { AppError } from '../middleware/AppError.js';
import { Check } from '../models/Check.js';
import { Monitor, MONITOR_STATUSES } from '../models/Monitor.js';
import { validateMonitorUpdate, validateNewMonitor } from '../services/monitorValidation.js';
import { assertSafeUrl } from '../services/urlSafety.js';

export async function createMonitor(req, res) {
  const values = validateNewMonitor(req.body);
  await assertSafeUrl(values.url);

  const monitor = await Monitor.create(values);
  res.status(201).json(monitor);
}

export async function listMonitors(req, res) {
  const filter = buildListFilter(req.query);
  // The list view does not need these, and they can be large.
  const monitors = await Monitor.find(filter)
    .select('-baselineSchema -currentChanges')
    .sort({ createdAt: -1, _id: -1 });
  res.json(monitors);
}

export async function getMonitor(req, res) {
  const monitor = await Monitor.findById(req.params.id);
  res.json(requireFound(monitor));
}

export async function updateMonitor(req, res) {
  const update = validateMonitorUpdate(req.body);
  const monitor = await Monitor.findByIdAndUpdate(req.params.id, update, {
    returnDocument: 'after',
    runValidators: true,
  });
  res.json(requireFound(monitor));
}

export async function deleteMonitor(req, res) {
  const monitor = await Monitor.findByIdAndDelete(req.params.id);
  requireFound(monitor);
  await Check.deleteMany({ monitorId: monitor._id });
  res.status(204).end();
}

function requireFound(monitor) {
  if (!monitor) throw new AppError(404, 'Monitor not found');
  return monitor;
}

function buildListFilter({ search, status }) {
  const filter = {};

  if (status) {
    if (!MONITOR_STATUSES.includes(status)) {
      throw new AppError(400, 'Invalid status filter', { allowed: MONITOR_STATUSES });
    }
    filter.status = status;
  }
  if (search) {
    if (typeof search !== 'string') throw new AppError(400, 'Search must be a single value');
    const pattern = { $regex: escapeRegex(search.trim()), $options: 'i' };
    filter.$or = [{ name: pattern }, { url: pattern }];
  }
  return filter;
}

// Users search for plain text, so "." must not mean "any character".
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
