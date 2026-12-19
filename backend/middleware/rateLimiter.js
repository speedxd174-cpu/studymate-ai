// Basic rate limiting: stops one visitor from sending too many requests.
// This protects your AI and search quotas from accidental loops and simple abuse.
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

// Strict limit for the endpoints that cost AI requests and web searches:
// research reports, listing checks and price checks. One shared count.
export function createResearchLimiter({ researchRateLimitPerMinute }) {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: researchRateLimitPerMinute,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: tooManyRequests("You're sending requests very quickly. Wait a minute, then try again."),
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
