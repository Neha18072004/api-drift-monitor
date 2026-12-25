import { AppError } from './AppError.js';

export function notFound(req, res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.path}`));
}

// Express recognises error handlers by their four parameters, so `next` must stay.
export function errorHandler(err, req, res, next) {
  // Part of the response was already sent, so let Express close the connection.
  if (res.headersSent) return next(err);

  const { status, message, details } = toClientError(err);
  // An AppError is raised on purpose (such as a 502), so only unexpected errors are logged.
  if (status >= 500 && !(err instanceof AppError)) console.error(err);

  res.status(status).json({ error: { message, details } });
}

function toClientError(err) {
  if (err instanceof AppError) {
    return { status: err.status, message: err.message, details: err.details };
  }
  if (err.type === 'entity.parse.failed') {
    return { status: 400, message: 'Request body is not valid JSON', details: null };
  }
  // Other 4xx errors raised by Express itself, such as a body that is too large.
  if (err.status >= 400 && err.status < 500) {
    return { status: err.status, message: err.message, details: null };
  }
  return { status: 500, message: 'Internal server error', details: null };
}
