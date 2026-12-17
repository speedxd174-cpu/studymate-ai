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
export function setupApp(app, config, overrides = {}) {
  const ai = overrides.ai ?? createOpenRouterService(config.openrouter);
  // Gemini's OpenAI-compatible endpoint speaks the same API shape, so the
  // same service code drives it with different settings.
  const gemini = overrides.gemini ?? createOpenRouterService({
    ...config.gemini,
    timeoutMs: config.openrouter.timeoutMs,
    maxTokens: config.openrouter.maxTokens,
  });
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
    : createOpenRouterService({
      apiKey: 'anonymous',
      model: config.pollinations.model,
      baseUrl: config.pollinations.baseUrl,
      timeoutMs: config.openrouter.timeoutMs,
      maxTokens: config.openrouter.maxTokens,
    }));
  // Extra verified-free providers (OpenAI-compatible shapes). Each is only
  // selectable when its key is configured; see docs/MODEL_CATALOGUE.md.
  const groq = overrides.groq ?? createOpenRouterService({
    ...config.groq,
    timeoutMs: config.openrouter.timeoutMs,
    maxTokens: config.openrouter.maxTokens,
  });
  const cloudflare = overrides.cloudflare ?? createOpenRouterService({
    apiKey: config.cloudflare.apiToken,
    model: config.cloudflare.model,
    baseUrl: `https://api.cloudflare.com/client/v4/accounts/${config.cloudflare.accountId}/ai/v1`,
    timeoutMs: config.openrouter.timeoutMs,
    maxTokens: config.openrouter.maxTokens,
  });
  const sambanova = overrides.sambanova ?? createOpenRouterService({
    ...config.sambanova,
    timeoutMs: config.openrouter.timeoutMs,
    maxTokens: config.openrouter.maxTokens,
  });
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
        : createOpenRouterService({
          ...config.gemini,
          model,
          timeoutMs: config.openrouter.timeoutMs,
          maxTokens: config.openrouter.maxTokens,
        });
    } else if (provider === 'groq' && config.groq.apiKey) {
      service = model === config.groq.model
        ? groq
        : createOpenRouterService({ ...config.groq, model, timeoutMs: config.openrouter.timeoutMs, maxTokens: config.openrouter.maxTokens });
    } else if (provider === 'cloudflare' && config.cloudflare.apiToken && config.cloudflare.accountId) {
      service = model === config.cloudflare.model
        ? cloudflare
        : createOpenRouterService({
          apiKey: config.cloudflare.apiToken,
          model,
          baseUrl: `https://api.cloudflare.com/client/v4/accounts/${config.cloudflare.accountId}/ai/v1`,
          timeoutMs: config.openrouter.timeoutMs,
          maxTokens: config.openrouter.maxTokens,
        });
    } else if (provider === 'sambanova' && config.sambanova.apiKey) {
      service = model === config.sambanova.model
        ? sambanova
        : createOpenRouterService({ ...config.sambanova, model, timeoutMs: config.openrouter.timeoutMs, maxTokens: config.openrouter.maxTokens });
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

  app.use('/api', createApiRoutes({ config, ai, history, search, gemini, groq, cloudflare, sambanova, pollinations, resolveModel, auth }));

  app.use(notFoundHandler);
  app.use(createErrorHandler(config));

  return app;
}
