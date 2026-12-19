// Small security helpers: response headers and the CORS allow-list.

import cors from 'cors';
import { AppError } from '../utils/AppError.js';

// Headers that make API responses safer by default.
export function securityHeaders(req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'no-store');
  next();
}

// CORS decides which websites may call this API from a browser.
// Only the addresses listed in FRONTEND_URL are allowed.
export function createCors({ allowedOrigins }) {
  const allowed = new Set(allowedOrigins);

  // Step 1: refuse browser requests that come from an unknown website.
  // Requests with no Origin header (for example the tests, curl, or opening
  // /api/health directly) are not cross-site browser calls, so they pass.
  function blockUnknownOrigins(req, res, next) {
    const origin = req.get('origin');
    if (origin && !allowed.has(origin)) {
      throw new AppError(403, 'CORS_BLOCKED', 'This website is not allowed to use the ShopMate API.', {
        hint: `The request came from "${origin}", which is not listed in FRONTEND_URL. Allowed: ${allowedOrigins.join(', ')}.`,
      });
    }
    next();
  }

  // Step 2: add the CORS headers that let the allowed websites read replies.
  const addCorsHeaders = cors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Client-Id', 'Authorization'],
    maxAge: 600,
  });

  return [blockUnknownOrigins, addCorsHeaders];
}
