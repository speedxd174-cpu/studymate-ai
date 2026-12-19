// Each browser creates a random anonymous ID and sends it in the "X-Client-Id"
// header. It lets a shopper see their own history and price tracker without
// creating an account.

import { AppError } from '../utils/AppError.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const isUuid = (value) => typeof value === 'string' && UUID_PATTERN.test(value);

// Reads the ID if a valid one was sent. Never fails.
export function readClientId(req, res, next) {
  const value = req.get('x-client-id');
  req.clientId = isUuid(value) ? value.toLowerCase() : null;
  next();
}

// For history and price-tracker routes: an owner ID is required — either a verified account
// ID (set by optionalAuth middleware) or the anonymous browser ID.
export function requireClientId(req, res, next) {
  const id = req.effectiveClientId || req.clientId;
  if (!id) {
    throw new AppError(400, 'MISSING_CLIENT_ID', 'This request is missing its browser ID.', {
      hint: 'History and price-tracker requests must include an "X-Client-Id" header containing a UUID, or a valid login token.',
    });
  }
  req.effectiveClientId = id;
  next();
}
