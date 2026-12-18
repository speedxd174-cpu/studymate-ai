// Wires the Express app together: security, JSON parsing, routes, errors.
// Kept separate from server.js so the tests can build an app with test settings.

import express from 'express';
import { createApiRoutes } from './routes/apiRoutes.js';
import { createOpenRouterService } from './services/openrouterService.js';
import { createHistoryService } from './services/historyService.js';
import { createSearchService } from './services/searchService.js';
import { createAuthService } from './services/authService.js';
import { createCors, securityHeaders } from './middleware/security.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';

// overrides ({ ai, gemini, pollinations, search, resolveModel }) lets tests
// inject stand-in services, so the test run never touches the real web or
// the real AI providers.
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

export function setupApp(app, config, overrides = {}) {
  const withMeta = (provider, settings) => ({
    ...settings,
    ...PROVIDER_META[provider],
    timeoutMs: config.openrouter.timeoutMs,
    maxTokens: config.openrouter.maxTokens,
  });
  const ai = overrides.ai ?? createOpenRouterService(config.openrouter);
  // Gemini's OpenAI-compatible endpoint speaks the same API shape, so the
  // same service code drives it with different settings.
  const gemini = overrides.gemini ?? createOpenRouterService(withMeta('gemini', config.gemini));
  // Pollinations anonymous tier needs no key; "anonymous" just satisfies the
  // service's key check. The legacy /openai endpoint accepts chat requests.
  // Disabled in tests (like web search) and by default (broken upstream
  // alias, see env.js) unless a test injects its own.
  const pollinations = overrides.pollinations ?? (config.isTest || !config.pollinations.enabled
    ? {
      explain: async () => { throw new Error('Pollinations fallback is disabled in tests.'); },
      isConfigured: () => false,
      getModel: () => null,
    }
    : createOpenRouterService(withMeta('pollinations', {
      apiKey: 'anonymous',
      model: config.pollinations.model,
      baseUrl: config.pollinations.baseUrl,
    })));
  // Extra verified-free providers (OpenAI-compatible shapes). Each is only
  // selectable when its key is configured; see docs/MODEL_CATALOGUE.md.
  const groq = overrides.groq ?? createOpenRouterService(withMeta('groq', config.groq));
  const cloudflare = overrides.cloudflare ?? createOpenRouterService(withMeta('cloudflare', {
    apiKey: config.cloudflare.apiToken,
    model: config.cloudflare.model,
    baseUrl: `https://api.cloudflare.com/client/v4/accounts/${config.cloudflare.accountId}/ai/v1`,
  }));
  const sambanova = overrides.sambanova ?? createOpenRouterService(withMeta('sambanova', config.sambanova));
  const cerebras = overrides.cerebras ?? createOpenRouterService(withMeta('cerebras', config.cerebras));
  const edenai = overrides.edenai ?? createOpenRouterService(withMeta('edenai', config.edenai));
  const history = createHistoryService(config.supabase);
  const search = overrides.search ?? createSearchService(config.search);
  const auth = overrides.auth ?? createAuthService(config.supabase);

  // Builds (and caches) the AI service for an explicit student model choice.
  // Returns null when that provider has no key configured on this server.
  const modelServiceCache = new Map();
  function resolveModel(provider, model) {
    if (overrides.resolveModel) return overrides.resolveModel(provider, model);
    const cacheKey = `${provider}:${model}`;
    if (modelServiceCache.has(cacheKey)) return modelServiceCache.get(cacheKey);

    let service = null;
    if (provider === 'openrouter' && config.openrouter.apiKey) {
      service = model === config.openrouter.model
        ? ai
        : createOpenRouterService({ ...config.openrouter, model });
    } else if (provider === 'gemini' && config.gemini.apiKey) {
      service = model === config.gemini.model
        ? gemini
        : createOpenRouterService({ ...withMeta('gemini', config.gemini), model });
    } else if (provider === 'groq' && config.groq.apiKey) {
      service = model === config.groq.model
        ? groq
        : createOpenRouterService({ ...withMeta('groq', config.groq), model });
    } else if (provider === 'cloudflare' && config.cloudflare.apiToken && config.cloudflare.accountId) {
      service = model === config.cloudflare.model
        ? cloudflare
        : createOpenRouterService({ ...withMeta('cloudflare', {
          apiKey: config.cloudflare.apiToken,
          baseUrl: `https://api.cloudflare.com/client/v4/accounts/${config.cloudflare.accountId}/ai/v1`,
        }), model });
    } else if (provider === 'sambanova' && config.sambanova.apiKey) {
      service = model === config.sambanova.model
        ? sambanova
        : createOpenRouterService({ ...withMeta('sambanova', config.sambanova), model });
    } else if (provider === 'cerebras' && config.cerebras.apiKey) {
      service = model === config.cerebras.model
        ? cerebras
        : createOpenRouterService({ ...withMeta('cerebras', config.cerebras), model });
    } else if (provider === 'edenai' && config.edenai.apiKey) {
      service = model === config.edenai.model
        ? edenai
        : createOpenRouterService({ ...withMeta('edenai', config.edenai), model });
    }
    if (service) modelServiceCache.set(cacheKey, service);
    return service;
  }

  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);

  // Print one line per request in the terminal (never the question itself).
  if (!config.isTest) {
    app.use((req, res, next) => {
      const startedAt = Date.now();
      res.on('finish', () => {
        console.log(`${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - startedAt} ms)`);
      });
      next();
    });
  }

  app.use(securityHeaders);
  app.use(createCors(config));
  // Refuse oversized request bodies. The limit leaves room for the longest
  // allowed question in any language (some characters take up to 4 bytes).
  app.use(express.json({ limit: config.maxQuestionLength * 4 + 2048 }));

  app.get('/', (req, res) => {
    res.json({ ok: true, message: 'StudyMate AI backend is running. Try GET /api/health.' });
  });

  app.use('/api', createApiRoutes({ config, ai, history, search, gemini, groq, cloudflare, sambanova, cerebras, edenai, pollinations, resolveModel, auth }));

  app.use(notFoundHandler);
  app.use(createErrorHandler(config));

  return app;
}
