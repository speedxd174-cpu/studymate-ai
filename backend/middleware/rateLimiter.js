// Basic rate limiting: stops one visitor from sending too many requests.
// This protects your OpenRouter quota from accidental loops and simple abuse.
//
// Note: counts are kept in memory. That is fine for a hackathon. On Vercel,
// several copies of the backend can run at once and each keeps its own count,
// so treat this as a helpful brake, not a strict guarantee.

import { rateLimit } from 'express-rate-limit';

function tooManyRequests(message) {
  return (req, res) => {
    res.status(429).json({
      ok: false,
      error: { code: 'TOO_MANY_REQUESTS', message },
    });
  };
}

// Strict limit for the endpoint that costs AI requests.
export function createAskLimiter({ askRateLimitPerMinute }) {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: askRateLimitPerMinute,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: tooManyRequests("You're asking questions very quickly. Wait a minute, then try again."),
  });
}

// Looser limit for everything else under /api.
export function createGeneralLimiter() {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: tooManyRequests('Too many requests. Wait a minute, then try again.'),
  });
}
