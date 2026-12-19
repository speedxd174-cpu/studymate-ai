// Decides WHICH AI answers a request.
//
//   - The shopper picked a model: use exactly that model. If it fails, show
//     the error so they can pick another. Never switch silently.
//   - Auto (the default): the main provider answers; if it is busy, out of
//     quota or broken, the backups are tried in order: Gemini, Groq, then the
//     no-key Pollinations fallback.
//
// Research reports, listing checks and price checks all go through here, so
// they share the same backup behaviour.

import { AppError } from '../utils/AppError.js';
import { findCatalogueModel } from '../config/modelCatalogue.js';

// Provider failures that are worth retrying on a backup AI.
// Content refusals (AI_BLOCKED) are deliberately not retried.
const FALLBACK_CODES = new Set([
  'AI_NOT_CONFIGURED',
  'AI_INVALID_KEY',
  'AI_NO_CREDITS',
  'AI_RATE_LIMITED',
  'AI_TIMEOUT',
  'AI_EMPTY_RESPONSE',
  'AI_MODEL_UNAVAILABLE',
  'AI_UNREACHABLE',
  'AI_ERROR',
]);

// Not worth starting an AI attempt with less time left than this.
const MIN_ATTEMPT_MS = 3000;

export function createAiChain({ ai, gemini, groq, pollinations, resolveModel }) {
  // request: { messages, maxTokens?, temperature?, timeoutMs?, deadline? }
  //   deadline (a clock time in ms) is when the whole request must be done.
  //   Every attempt is cut off there, and no backup is started without
  //   enough time left to be useful.
  // choice:  { provider, model } when the shopper picked a model, else empty.
  async function run({ deadline, ...request }, { provider, model } = {}) {
    const timeLeft = () => (deadline ? deadline - Date.now() : Infinity);
    const chat = (service) => {
      const left = timeLeft();
      return service.chat(left === Infinity ? request : { ...request, timeoutMs: Math.max(1, Math.min(request.timeoutMs || Infinity, left)) });
    };

    if (provider || model) {
      if (!provider || !model) {
        throw new AppError(400, 'INVALID_MODEL_SELECTION', 'Choose both an AI provider and a model, or leave the model on Auto.');
      }
      if (!findCatalogueModel(provider, model)) {
        throw new AppError(400, 'UNKNOWN_MODEL', 'That AI model is not available. Please pick one from the model list.');
      }
      const service = resolveModel?.(provider, model);
      if (!service) {
        throw new AppError(503, 'PROVIDER_NOT_CONFIGURED', 'That AI provider is not connected yet. Please choose another model.');
      }
      const result = await chat(service);
      return { ...result, provider };
    }

    try {
      const result = await chat(ai);
      return { ...result, provider: 'openrouter' };
    } catch (firstError) {
      if (!FALLBACK_CODES.has(firstError.code)) throw firstError;
      let error = firstError;

      const backups = [
        ['gemini', gemini],
        ['groq', groq],
        ['pollinations', pollinations],
      ];
      for (const [name, service] of backups) {
        if (!service?.isConfigured() || !FALLBACK_CODES.has(error.code)) continue;
        if (timeLeft() < MIN_ATTEMPT_MS) break; // out of time: report the last real error
        try {
          const result = await chat(service);
          return { ...result, provider: name };
        } catch (backupError) {
          // Keep the most meaningful error: a named provider's failure beats
          // the last-resort fallback's.
          if (name !== 'pollinations') error = backupError;
        }
      }
      throw error;
    }
  }

  return { run };
}
