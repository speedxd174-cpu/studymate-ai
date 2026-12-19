// The price tracker's routes.
//
//   POST   /api/price-check          one price reading, nothing saved
//   GET    /api/watchlist            this shopper's tracked products
//   POST   /api/watchlist            start tracking a product
//   DELETE /api/watchlist/:id        stop tracking one
//   POST   /api/watchlist/:id/check  check its price now and save the reading
//
// The first route needs no database: the website uses it when the watchlist
// lives in the shopper's browser. The rest need Supabase and are limited to
// the owner that made the request (see middleware/clientId.js).

import { AppError } from '../utils/AppError.js';
import { isUuid } from '../middleware/clientId.js';
import { explainNotFound } from '../services/priceService.js';
import { MAX_TRACKED } from '../services/watchlistService.js';

// Adds a sentence for the shopper when no price was found.
const describe = (reading) => (reading.found ? reading : { ...reading, message: explainNotFound(reading.reason) });

export function createWatchlistController({ config, watchlist, prices }) {
  const ownerOf = (req) => req.effectiveClientId || req.clientId;
  const deadline = () => ({ deadline: Date.now() + config.requestBudgetMs });

  return {
    // POST /api/price-check
    async priceCheck(req, res) {
      const reading = await prices.check(req.validated, deadline());
      res.json({ ok: true, reading: describe(reading) });
    },

    // GET /api/watchlist
    async list(req, res) {
      if (!watchlist.isConfigured()) {
        // Not an error: the website keeps the watchlist in the browser instead.
        return res.json({ ok: true, configured: false, items: [], limit: MAX_TRACKED });
      }
      const items = await watchlist.list(ownerOf(req));
      res.json({ ok: true, configured: true, items, limit: MAX_TRACKED });
    },

    // POST /api/watchlist
    async add(req, res) {
      const item = await watchlist.add(ownerOf(req), req.validated);
      res.status(201).json({ ok: true, item });
    },

    // DELETE /api/watchlist/:id
    async remove(req, res) {
      if (!isUuid(req.params.id)) {
        throw new AppError(400, 'INVALID_ID', 'That tracked product does not exist.');
      }
      const deleted = await watchlist.remove(ownerOf(req), req.params.id);
      if (deleted === 0) {
        throw new AppError(404, 'TRACKED_PRODUCT_NOT_FOUND', 'That tracked product does not exist.');
      }
      res.json({ ok: true, deleted });
    },

    // POST /api/watchlist/:id/check
    async check(req, res) {
      if (!isUuid(req.params.id)) {
        throw new AppError(400, 'INVALID_ID', 'That tracked product does not exist.');
      }
      const owner = ownerOf(req);
      const product = await watchlist.get(owner, req.params.id);
      if (!product) {
        throw new AppError(404, 'TRACKED_PRODUCT_NOT_FOUND', 'That tracked product does not exist.');
      }

      const reading = await prices.check(product, deadline());
      await watchlist.record(product.id, reading);

      res.json({ ok: true, reading: describe(reading), item: await watchlist.get(owner, product.id) });
    },
  };
}
