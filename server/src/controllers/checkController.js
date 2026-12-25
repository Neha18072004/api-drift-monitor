import { AppError } from '../middleware/AppError.js';
import { Check } from '../models/Check.js';
import { Monitor } from '../models/Monitor.js';
import { acceptBaseline, runCheck } from '../services/checkService.js';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export async function checkNow(req, res) {
  res.json(await runCheck(req.params.id));
}

export async function acceptMonitorBaseline(req, res) {
  res.json(await acceptBaseline(req.params.id));
}

export async function listChecks(req, res) {
  const page = parsePositiveInt(req.query.page, 'page', 1);
  const limit = Math.min(parsePositiveInt(req.query.limit, 'limit', DEFAULT_LIMIT), MAX_LIMIT);
  const monitorId = req.params.id;

  if (!(await Monitor.exists({ _id: monitorId }))) throw new AppError(404, 'Monitor not found');

  const [checks, total] = await Promise.all([
    Check.find({ monitorId })
      .sort({ checkedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Check.countDocuments({ monitorId }),
  ]);
  res.json({ checks, page, limit, total, totalPages: Math.ceil(total / limit) });
}

function parsePositiveInt(value, name, defaultValue) {
  if (value === undefined) return defaultValue;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1) {
    throw new AppError(400, `${name} must be a whole number, 1 or more`);
  }
  return number;
}
