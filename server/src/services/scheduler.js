import { Monitor } from '../models/Monitor.js';
import { runCheck } from './checkService.js';

const POLL_INTERVAL_MS = 30_000;

// Timers drift by a few milliseconds. Without this, a 1-minute monitor could look
// "not quite due" and wait for the next poll, running every 90 seconds instead of 60.
const TOLERANCE_MS = 1000;

export function startScheduler() {
  pollSafely();
  return setInterval(pollSafely, POLL_INTERVAL_MS);
}

async function pollSafely() {
  try {
    await runDueChecks();
  } catch (err) {
    console.error('Scheduler could not load monitors:', err.message);
  }
}

export async function runDueChecks(now = new Date()) {
  const monitors = await Monitor.find({ isActive: true }).select('lastCheckedAt intervalMinutes');
  const dueMonitors = monitors.filter((monitor) => isDue(monitor, now));

  // allSettled lets every check finish even if another one fails.
  const results = await Promise.allSettled(dueMonitors.map((monitor) => runCheck(monitor.id)));
  results.forEach((result, index) => logFailure(result, dueMonitors[index].id));
}

export function isDue({ lastCheckedAt, intervalMinutes }, now) {
  if (!lastCheckedAt) return true;
  const elapsedMs = now - lastCheckedAt;
  return elapsedMs + TOLERANCE_MS >= intervalMinutes * 60_000;
}

function logFailure(result, monitorId) {
  // 409 means a check was already running and 404 that the monitor was just deleted.
  if (result.status === 'fulfilled' || [404, 409].includes(result.reason.status)) return;
  console.error(`Check failed for monitor ${monitorId}:`, result.reason);
}
