// Wires the Express app together: security, JSON parsing, routes, errors.
// Kept separate from server.js so the tests can build an app with test settings.

import express from 'express';
import { createApiRoutes } from './routes/apiRoutes.js';
import { createOpenRouterService } from './services/openrouterService.js';
import { createHistoryService } from './services/historyService.js';
import { createSearchService } from './services/searchService.js';
import { createCors, securityHeaders } from './middleware/security.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';

// overrides.search lets tests inject a stand-in search service, so the test
// run never touches the real web.
export function setupApp(app, config, overrides = {}) {
  const ai = createOpenRouterService(config.openrouter);
  const history = createHistoryService(config.supabase);
  const search = overrides.search ?? createSearchService(config.search);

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

  app.use('/api', createApiRoutes({ config, ai, history, search }));

  app.use(notFoundHandler);
  app.use(createErrorHandler(config));

  return app;
}
