import { inferSchema } from './inferSchema.js';
import { assertSafeUrl } from './urlSafety.js';

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 1024 * 1024;

// Fetches a URL and returns only the structure of its JSON.
// Never throws: a failed request is a normal outcome, described by errorMessage.
export async function fetchSchema(url, { timeoutMs = TIMEOUT_MS, maxBytes = MAX_BYTES } = {}) {
  const startedAt = performance.now();
  const outcome = { schema: null, httpStatus: null, responseTimeMs: null, errorMessage: null };

  try {
    // Checked on every fetch because DNS may have changed since the monitor was created.
    await assertSafeUrl(url);
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      redirect: 'manual', // a redirect could lead to a private address
      signal: AbortSignal.timeout(timeoutMs),
    });
    outcome.httpStatus = response.status;

    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(describeStatus(response.status));
    }
    const text = await readText(response, maxBytes);
    outcome.schema = inferSchema(parseJson(text));
  } catch (err) {
    outcome.errorMessage = describeError(err, timeoutMs);
  }

  outcome.responseTimeMs = Math.round(performance.now() - startedAt);
  return outcome;
}

// Counts bytes while reading, because Content-Length can be missing or wrong.
async function readText(response, maxBytes) {
  const chunks = [];
  let size = 0;

  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    if (size > maxBytes) throw new Error(`Response is larger than ${maxBytes} bytes`);
    chunks.push(chunk);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    // The original message quotes the response, and response values must not be stored.
    throw new Error('Response is not valid JSON');
  }
}

function describeStatus(status) {
  const isRedirect = status >= 300 && status < 400;
  return `API returned HTTP ${status}${isRedirect ? ' (redirects are not followed)' : ''}`;
}

function describeError(err, timeoutMs) {
  if (err.name === 'TimeoutError') return `Request timed out after ${timeoutMs / 1000} seconds`;
  // fetch reports network problems as a TypeError with the real reason in `cause`.
  if (err instanceof TypeError) return `Request failed: ${err.cause?.code ?? 'connection error'}`;
  return err.message;
}
