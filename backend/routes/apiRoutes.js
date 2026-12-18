// The list of API addresses (routes) and what handles each one.
//
//   GET    /api/health        is the backend running?
//   GET    /api/models        verified models the student can pick
//   POST   /api/ask           ask a question, get an explanation
//   GET    /api/history       this browser's saved questions
//   DELETE /api/history/:id   delete one saved question
//   DELETE /api/history       delete all of this browser's saved questions

import { Router } from 'express';
import { createAskController } from '../controllers/askController.js';
import { createHealthController } from '../controllers/healthController.js';
import { createModelsController } from '../controllers/modelsController.js';
import { createHistoryController } from '../controllers/historyController.js';
import { createQuestionValidator } from '../middleware/validateQuestion.js';
import { createAskLimiter, createGeneralLimiter } from '../middleware/rateLimiter.js';
import { readClientId, requireClientId } from '../middleware/clientId.js';
import { createOptionalAuth } from '../middleware/optionalAuth.js';

export function createApiRoutes({ config, ai, history, search, gemini, groq, cloudflare, sambanova, cerebras, edenai, pollinations, resolveModel, auth }) {
  const router = Router();

  const ask = createAskController({ ai, history, search, gemini, groq, pollinations, resolveModel });
  const health = createHealthController({ config, ai, history, gemini, groq, cloudflare, sambanova, cerebras, edenai, pollinations });
  const models = createModelsController({ config });
  const historyController = createHistoryController({ history });

  router.use(createGeneralLimiter());
  router.use(readClientId);
  router.use(createOptionalAuth(auth));

  router.get('/health', health);
  router.get('/models', models);

  router.post('/ask', createAskLimiter(config), createQuestionValidator(config), ask);

  router.get('/history', requireClientId, historyController.list);
  router.delete('/history/:id', requireClientId, historyController.remove);
  router.delete('/history', requireClientId, historyController.clear);

  return router;
}
