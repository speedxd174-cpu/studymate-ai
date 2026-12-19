// Every error ends up here and is turned into the same JSON shape:
//
//   { "ok": false, "error": { "code": "...", "message": "..." } }
//
// The message is always safe to show to a shopper. Technical details are
// printed in the backend terminal, never sent to visitors in production.

import { AppError } from '../utils/AppError.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    ok: false,
    error: { code: 'NOT_FOUND', message: `There is no API route at ${req.method} ${req.path}.` },
  });
}

export function createErrorHandler({ isProduction, isTest }) {
  // eslint-disable-next-line no-unused-vars -- Express needs all four arguments
  return function errorHandler(error, req, res, next) {
    if (res.headersSent) return next(error);

    const appError = toAppError(error);

    if (!isTest) {
      const detail = appError.hint ? ` | ${appError.hint}` : '';
      console.error(`[error] ${req.method} ${req.path} -> ${appError.status} ${appError.code}${detail}`);
      if (appError.code === 'INTERNAL_ERROR') console.error(error);
    }

    const body = { ok: false, error: { code: appError.code, message: appError.message } };
    if (!isProduction && appError.hint) body.error.hint = appError.hint;
    if (appError.retryAfterSeconds) res.set('Retry-After', String(appError.retryAfterSeconds));

    res.status(appError.status).json(body);
  };
}

function toAppError(error) {
  if (error instanceof AppError) return error;

  // Errors raised by express.json() while reading the request body.
  if (error?.type === 'entity.parse.failed') {
    return new AppError(400, 'INVALID_JSON', 'The request was not valid JSON.');
  }
  if (error?.type === 'entity.too.large') {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'That request is too large.');
  }

  // Anything else is a bug. Say as little as possible to the visitor.
  return new AppError(500, 'INTERNAL_ERROR', 'Something went wrong on our side. Please try again.');
}
