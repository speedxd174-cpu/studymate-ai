// The list of API addresses (routes) and what handles each one.
//
//   GET    /api/health               is the backend running? what is switched on?
//   GET    /api/models               verified AI models the shopper can pick
//   POST   /api/research             recommend, compare or find alternatives
//   POST   /api/listing-check        is this listing suspicious?
//   POST   /api/price-check          one current price, nothing saved
//   GET    /api/watchlist            this shopper's tracked products
//   POST   /api/watchlist            start tracking a product
//   DELETE /api/watchlist/:id        stop tracking one
//   POST   /api/watchlist/:id/check  check its price now
//   GET    /api/history              this shopper's saved reports
//   DELETE /api/history/:id          delete one saved report
//   DELETE /api/history              delete all of this shopper's saved reports
//   GET    /api/cron/check-prices    the daily automatic price check (Vercel only)

import { Router } from 'express';
import { createResearchController } from '../controllers/researchController.js';
import { createListingController } from '../controllers/listingController.js';
import { createWatchlistController } from '../controllers/watchlistController.js';
import { createCronController } from '../controllers/cronController.js';
import { createHealthController } from '../controllers/healthController.js';
import { createModelsController } from '../controllers/modelsController.js';
import { createHistoryController } from '../controllers/historyController.js';
import { createResearchValidator, validateListing, validateProduct } from '../middleware/validate.js';
import { createResearchLimiter, createGeneralLimiter } from '../middleware/rateLimiter.js';
import { readClientId, requireClientId } from '../middleware/clientId.js';
import { createOptionalAuth } from '../middleware/optionalAuth.js';

export function createApiRoutes({ config, ai, chain, history, watchlist, search, listing, prices, auth, gemini, groq, cloudflare, sambanova, cerebras, edenai, pollinations }) {
  const router = Router();

  const research = createResearchController({ config, chain, history, search });
  const listingCheck = createListingController({ config, chain, history, search, listing });
  const tracker = createWatchlistController({ config, watchlist, prices });
  const cron = createCronController({ config, watchlist, prices });
  const health = createHealthController({ config, ai, history, watchlist, search, listing, gemini, groq, cloudflare, sambanova, cerebras, edenai, pollinations });
  const models = createModelsController({ config });
  const historyController = createHistoryController({ history });

  router.use(createGeneralLimiter());

  // The scheduled check carries its own secret in the Authorization header.
  // It is registered BEFORE the login step below so that secret is never
  // mistaken for a shopper's login token and passed on to Supabase.
  router.get('/cron/check-prices', cron);

  router.use(readClientId);
  router.use(createOptionalAuth(auth));

  router.get('/health', health);
  router.get('/models', models);

  // One shared limiter: these are the routes that spend AI requests.
  const costly = createResearchLimiter(config);
  router.post('/research', costly, createResearchValidator(config), research);
  router.post('/listing-check', costly, validateListing, listingCheck);
  router.post('/price-check', costly, validateProduct, tracker.priceCheck);

  router.get('/watchlist', requireClientId, tracker.list);
  router.post('/watchlist', requireClientId, validateProduct, tracker.add);
  router.delete('/watchlist/:id', requireClientId, tracker.remove);
  router.post('/watchlist/:id/check', costly, requireClientId, tracker.check);

  router.get('/history', requireClientId, historyController.list);
  router.delete('/history/:id', requireClientId, historyController.remove);
  router.delete('/history', requireClientId, historyController.clear);

  return router;
}
