import { Monitor, MONITOR_STATUSES } from '../models/Monitor.js';

export async function getStats(req, res) {
  const groups = await Monitor.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);

  // Start from zero so statuses without monitors are still included.
  const stats = Object.fromEntries(MONITOR_STATUSES.map((status) => [status, 0]));
  for (const { _id: status, count } of groups) stats[status] = count;

  const total = groups.reduce((sum, group) => sum + group.count, 0);
  res.json({ total, ...stats });
}
