// POST /api/ask
// Takes a validated question, gets an explanation from the AI model, saves it
// to history when the database is switched on, and returns it.

import { AppError } from '../utils/AppError.js';
import { findCatalogueModel } from '../config/modelCatalogue.js';

// Provider failures that are worth retrying on a backup AI (Gemini, then
// the no-key Pollinations fallback).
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

export function createAskController({ ai, history, search, gemini, groq, pollinations, resolveModel }) {
  return async function ask(req, res) {
    const { question, level, subject, provider, model } = req.validated;

    // Fresh web results first, so current questions (latest news, dates,
    // recent events) are answered from today's information, not memory.
    // Search failing must never block the answer — it just adds no context.
    let searchContext = '';
    if (search) {
      try {
        searchContext = await search.search(question);
      } catch {
        searchContext = '';
      }
    }

    let result;
    let usedProvider = 'openrouter';
    if (provider || model) {
      // Explicit student choice: use exactly that model. Never silently
      // switch to a different provider when it fails — show the error so
      // the student can pick another verified model.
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
      result = await service.explain({ question, level, subject, searchContext });
      usedProvider = provider;
    } else {
      // Auto mode: default provider, with the documented backup chain.
      try {
        result = await ai.explain({ question, level, subject, searchContext });
      } catch (firstError) {
        if (!FALLBACK_CODES.has(firstError.code)) throw firstError;
        let error = firstError;
        if (gemini?.isConfigured()) {
          try {
            result = await gemini.explain({ question, level, subject, searchContext });
            usedProvider = 'gemini';
          } catch (geminiError) {
            error = geminiError;
          }
        }
        if (!result && groq?.isConfigured() && FALLBACK_CODES.has(error.code)) {
          try {
            result = await groq.explain({ question, level, subject, searchContext });
            usedProvider = 'groq';
          } catch (groqError) {
            error = groqError;
          }
        }
        if (!result && pollinations?.isConfigured() && FALLBACK_CODES.has(error.code)) {
          try {
            result = await pollinations.explain({ question, level, subject, searchContext });
            usedProvider = 'pollinations';
          } catch {
            // Last-resort failed too: surface the original, more meaningful error.
          }
        }
        if (!result) throw error;
      }
    }

    // Saving is a bonus. If it fails, the student still gets their answer.
    // Logged-in students' history is owned by their account ID; guests keep
    // using their anonymous browser ID.
    const ownerId = req.effectiveClientId || req.clientId;
    let saved = null;
    if (history.isConfigured() && ownerId) {
      try {
        saved = await history.save({
          clientId: ownerId,
          question,
          answer: result.answer,
          model: result.model,
        });
      } catch (error) {
        console.error(`[history] Could not save this question: ${error.hint || error.message}`);
      }
    }

    res.json({
      ok: true,
      id: saved?.id ?? null,
      question,
      answer: result.answer,
      provider: usedProvider,
      model: result.model,
      truncated: result.truncated,
      saved: Boolean(saved),
      createdAt: saved?.createdAt ?? new Date().toISOString(),
    });
  };
}
