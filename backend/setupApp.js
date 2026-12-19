// Wires the Express app together: security, JSON parsing, routes, errors.
// Kept separate from server.js so the tests can build an app with test settings.

import express from 'express';
import { createApiRoutes } from './routes/apiRoutes.js';
import { createAiService } from './services/aiService.js';
import { createAiChain } from './services/aiChain.js';
import { createHistoryService } from './services/historyService.js';
import { createWatchlistService } from './services/watchlistService.js';
import { createSearchService } from './services/searchService.js';
import { createListingService } from './services/listingService.js';
import { createPriceService } from './services/priceService.js';
import { createAuthService } from './services/authService.js';
import { createCors, securityHeaders } from './middleware/security.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { MAX_DETAILS_LENGTH } from './middleware/validate.js';

// Display names for developer hints, so an error names the provider that
// actually failed (the service code itself is shared by every provider).
const PROVIDER_META = {
  openrouter: { providerLabel: 'OpenRouter', keyVar: 'OPENROUTER_API_KEY', keysPage: 'https://openrouter.ai/settings/keys', modelVar: 'OPENROUTER_MODEL' },
  gemini: { providerLabel: 'Google Gemini', keyVar: 'GEMINI_API_KEY', keysPage: 'https://aistudio.google.com/apikey', modelVar: 'GEMINI_MODEL' },
  groq: { providerLabel: 'Groq', keyVar: 'GROQ_API_KEY', keysPage: 'https://console.groq.com/keys', modelVar: 'GROQ_MODEL' },
  cloudflare: { providerLabel: 'Cloudflare Workers AI', keyVar: 'CLOUDFLARE_API_TOKEN', keysPage: 'https://dash.cloudflare.com/?to=/:account/ai', modelVar: 'CLOUDFLARE_MODEL' },
  sambanova: { providerLabel: 'SambaNova', keyVar: 'SAMBANOVA_API_KEY', keysPage: 'https://cloud.sambanova.ai/apis', modelVar: 'SAMBANOVA_MODEL' },
  cerebras: { providerLabel: 'Cerebras', keyVar: 'CEREBRAS_API_KEY', keysPage: 'https://cloud.cerebras.ai', modelVar: 'CEREBRAS_MODEL' },
  edenai: { providerLabel: 'Eden AI', keyVar: 'EDENAI_API_KEY', keysPage: 'https://app.edenai.run/settings/api-keys', modelVar: 'EDENAI_MODEL' },
  pollinations: { providerLabel: 'Pollinations', keyVar: 'POLLINATIONS_ENABLED', keysPage: 'https://pollinations.ai', modelVar: 'POLLINATIONS_MODEL' },
};

// overrides ({ ai, gemini, groq, pollinations, search, listing, auth,
// resolveModel, ... }) lets tests inject stand-in services, so the test run
// never touches the real web or the real AI providers.
export function setupApp(app, config, overrides = {}) {
  const withMeta = (provider, settings) => ({
    ...settings,
    ...PROVIDER_META[provider],
    timeoutMs: config.openrouter.timeoutMs,
    maxTokens: config.openrouter.maxTokens,
  });
  const ai = overrides.ai ?? createAiService(config.openrouter);
  // Gemini's OpenAI-compatible endpoint speaks the same API shape, so the
  // same service code drives it with different settings.
  const gemini = overrides.gemini ?? createAiService(withMeta('gemini', config.gemini));
  // Pollinations anonymous tier needs no key; "anonymous" just satisfies the
  // service's key check. The legacy /openai endpoint accepts chat requests.
  // Disabled in tests (like web search) and by default (broken upstream
  // alias, see env.js) unless a test injects its own.
  const pollinations = overrides.pollinations ?? (config.isTest || !config.pollinations.enabled
    ? {
      chat: async () => { throw new Error('Pollinations fallback is disabled.'); },
      isConfigured: () => false,
      getModel: () => null,
    }
    : createAiService(withMeta('pollinations', {
      apiKey: 'anonymous',
      model: config.pollinations.model,
      baseUrl: config.pollinations.baseUrl,
    })));
  // Extra verified-free providers (OpenAI-compatible shapes). Each is only
  // selectable when its key is configured; see docs/MODEL_CATALOGUE.md.
  const cloudflareSettings = () => withMeta('cloudflare', {
    apiKey: config.cloudflare.apiToken,
    model: config.cloudflare.model,
    baseUrl: `https://api.cloudflare.com/client/v4/accounts/${config.cloudflare.accountId}/ai/v1`,
  });
  const groq = overrides.groq ?? createAiService(withMeta('groq', config.groq));
  const cloudflare = overrides.cloudflare ?? createAiService(cloudflareSettings());
  const sambanova = overrides.sambanova ?? createAiService(withMeta('sambanova', config.sambanova));
  const cerebras = overrides.cerebras ?? createAiService(withMeta('cerebras', config.cerebras));
  const edenai = overrides.edenai ?? createAiService(withMeta('edenai', config.edenai));

  // Builds (and caches) the AI service for an explicit model choice.
  // Returns null when that provider has no key configured on this server.
  const defaults = { openrouter: ai, gemini, groq, cloudflare, sambanova, cerebras, edenai };
  const settingsFor = {
    openrouter: () => config.openrouter.apiKey && config.openrouter,
    gemini: () => config.gemini.apiKey && withMeta('gemini', config.gemini),
    groq: () => config.groq.apiKey && withMeta('groq', config.groq),
    cloudflare: () => config.cloudflare.apiToken && config.cloudflare.accountId && cloudflareSettings(),
    sambanova: () => config.sambanova.apiKey && withMeta('sambanova', config.sambanova),
    cerebras: () => config.cerebras.apiKey && withMeta('cerebras', config.cerebras),
    edenai: () => config.edenai.apiKey && withMeta('edenai', config.edenai),
  };
  const modelServiceCache = new Map();
  function resolveModel(provider, model) {
    if (overrides.resolveModel) return overrides.resolveModel(provider, model);
    const cacheKey = `${provider}:${model}`;
    if (modelServiceCache.has(cacheKey)) return modelServiceCache.get(cacheKey);

    const settings = Object.hasOwn(settingsFor, provider) ? settingsFor[provider]() : null;
    if (!settings) return null;
    const service = model === settings.model ? defaults[provider] : createAiService({ ...settings, model });
    modelServiceCache.set(cacheKey, service);
    return service;
  }

  const chain = createAiChain({ ai, gemini, groq, pollinations, resolveModel });
  const history = createHistoryService(config.supabase);
  const watchlist = createWatchlistService(config.supabase);
  const search = overrides.search ?? createSearchService(config.search);
  const listing = overrides.listing ?? createListingService(config.listing, overrides.listingTools);
  const prices = overrides.prices ?? createPriceService({ search, chain, listing });
  const auth = overrides.auth ?? createAuthService(config.supabase);

  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);

  // Print one line per request in the terminal (never the request's text).
  if (!config.isTest) {
    app.use((req, res, next) => {
      const startedAt = Date.now();
      res.on('finish', () => {
        console.log(`${req.method} ${req.originalUrl.split('?')[0]} -> ${res.statusCode} (${Date.now() - startedAt} ms)`);
      });
      next();
    });
  }

  app.use(securityHeaders);
  app.use(createCors(config));
  // Refuse oversized request bodies. The limit leaves room for the longest
  // allowed text in any language (some characters take up to 4 bytes).
  app.use(express.json({ limit: Math.max(config.maxQueryLength, MAX_DETAILS_LENGTH) * 4 + 4096 }));

  app.get('/', (req, res) => {
    res.json({ ok: true, message: 'ShopMate AI backend is running. Try GET /api/health.' });
  });

  app.use('/api', createApiRoutes({
    config, ai, chain, history, watchlist, search, listing, prices, auth,
    gemini, groq, cloudflare, sambanova, cerebras, edenai, pollinations,
  }));

  app.use(notFoundHandler);
  app.use(createErrorHandler(config));

  return app;
}
