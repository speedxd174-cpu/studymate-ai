// GET /api/cron/check-prices
// The daily automatic price check. Vercel calls this address on the schedule
// in vercel.json and proves it is Vercel by sending the CRON_SECRET setting
// as "Authorization: Bearer <secret>". Anyone else is refused, so strangers
// cannot spend your AI and search quota.
//
// It re-checks the tracked products that have waited longest, a few at a
// time, and stops before the serverless time limit. Products it does not
// reach are simply first in line on the next run.

import { timingSafeEqual } from 'node:crypto';
import { AppError } from '../utils/AppError.js';

const STALE_AFTER_MS = 20 * 60 * 60 * 1000; // re-check a product at most about once a day
const TIME_BUDGET_MS = 40 * 1000; // stop starting new checks after this long
const CHECK_TIMEOUT_MS = 15 * 1000; // patience for the AI on one background check
const AT_ONCE = 3;

function sameSecret(given, expected) {
  const a = Buffer.from(String(given));
  const b = Buffer.from(String(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createCronController({ config, watchlist, prices }) {
  return async function checkPrices(req, res) {
    const secret = config.cronSecret;
    if (!secret) {
      throw new AppError(503, 'CRON_NOT_CONFIGURED', 'Automatic price checks are not switched on.', {
        hint: 'Set CRON_SECRET (any long random text) in the environment. Vercel then sends it with each scheduled call.',
      });
    }
    const given = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!sameSecret(given, secret)) {
      throw new AppError(401, 'CRON_UNAUTHORIZED', 'This address is for the scheduled price check only.');
    }

    if (!watchlist.isConfigured()) {
      return res.json({ ok: true, configured: false, checked: 0, found: 0, failed: 0, waiting: 0 });
    }

    const startedAt = Date.now();
    const due = (await watchlist.listOldestChecked(60))
      .filter((product) => !product.lastCheckedAt || startedAt - Date.parse(product.lastCheckedAt) > STALE_AFTER_MS)
      // A cap per run keeps one day's checks inside free AI and search quotas.
      .slice(0, config.cronMaxChecks);

    let next = 0;
    let checked = 0;
    let found = 0;
    let failed = 0;

    // A few workers pull products off the list until it is empty or time is up.
    async function worker() {
      while (next < due.length && Date.now() - startedAt < TIME_BUDGET_MS) {
        const product = due[next];
        next += 1;
        try {
          const reading = await prices.check(product, { timeoutMs: CHECK_TIMEOUT_MS });
          await watchlist.record(product.id, reading);
          checked += 1;
          if (reading.found) found += 1;
        } catch (error) {
          failed += 1;
          console.error(`[cron] Price check failed for one product: ${error.code || error.message}`);
        }
      }
    }
    await Promise.all(Array.from({ length: AT_ONCE }, worker));

    res.json({ ok: true, configured: true, checked, found, failed, waiting: due.length - next });
  };
}
