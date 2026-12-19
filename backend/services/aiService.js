// Talks to an AI provider through the OpenAI-compatible "chat completions"
// API. OpenRouter is the main provider; Gemini, Groq, Cloudflare and the
// others speak the same API shape, so this one file drives all of them with
// different settings. This is the only file that uses an AI API key.
//
// Docs: https://openrouter.ai/docs

import { AppError } from '../utils/AppError.js';

const KEYS_PAGE = 'https://openrouter.ai/settings/keys';

export function createAiService(settings) {
  // These labels keep developer hints accurate for whichever provider is
  // answering.
  const {
    apiKey, model, baseUrl, timeoutMs, maxTokens,
    providerLabel = 'OpenRouter',
    keyVar = 'OPENROUTER_API_KEY',
    keysPage = KEYS_PAGE,
    modelVar = 'OPENROUTER_MODEL',
  } = settings;
  const meta = { providerLabel, keyVar, keysPage, modelVar };

  // messages: [{ role, content }]. The optional settings let one request
  // differ from the defaults (a short JSON reply needs fewer tokens and a
  // background price check should give up sooner).
  async function chat({ messages, maxTokens: maxTokensOverride, temperature = 0.3, timeoutMs: timeoutOverride }) {
    if (!apiKey) {
      throw new AppError(503, 'AI_NOT_CONFIGURED', "ShopMate's AI isn't connected yet. Please try again later.", {
        hint: `${keyVar} is empty. Add your key to backend/.env, save the file, then restart the backend.`,
      });
    }

    // A per-request limit can shorten the wait, never lengthen it.
    const waitMs = Math.max(1, Math.min(timeoutOverride || timeoutMs, timeoutMs));
    let response;
    let data = null;

    try {
      response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'X-Title': 'ShopMate AI',
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: maxTokensOverride || maxTokens,
          temperature,
        }),
        // Give up if the provider has not finished answering in time.
        signal: AbortSignal.timeout(waitMs),
      });

      data = await response.json().catch(() => null);
    } catch (error) {
      if (error.name === 'TimeoutError' || error.name === 'AbortError') {
        throw new AppError(504, 'AI_TIMEOUT', 'The AI took too long to answer. Please try again.', {
          hint: `No answer from ${providerLabel} within ${Math.round(waitMs / 1000)} seconds. Free models can be slow at busy times. Try again, or choose a faster model.`,
        });
      }
      throw new AppError(502, 'AI_UNREACHABLE', "ShopMate couldn't reach the AI service. Please try again.", {
        hint: `Network error while calling ${providerLabel} (${error.cause?.code || error.message}). Check the internet connection.`,
      });
    }

    // Providers report problems with an HTTP error status, and sometimes
    // inside a normal "200 OK" reply, so we check both.
    const upstreamError = data?.error || data?.choices?.[0]?.error;
    if (!response.ok || upstreamError) {
      throw explainUpstreamError({
        status: response.ok ? Number(upstreamError?.code) || 502 : response.status,
        detail: upstreamError?.message || '',
        retryAfter: response.headers.get('retry-after'),
        model,
        ...meta,
      });
    }

    const choice = data?.choices?.[0];
    const text = readAnswerText(choice?.message?.content);

    if (!text) {
      const ranOutOfRoom = choice?.finish_reason === 'length';
      throw new AppError(502, 'AI_EMPTY_RESPONSE', "The AI didn't write an answer this time. Please try again.", {
        hint: ranOutOfRoom
          ? 'The model used its whole token budget before writing an answer. Raise OPENROUTER_MAX_TOKENS or choose a different model.'
          : `${providerLabel} replied without any answer text. This happens when a model is warming up. Try again or choose a different model.`,
      });
    }

    return {
      text,
      // With a router such as "openrouter/free", OpenRouter tells us which
      // model actually answered.
      model: typeof data.model === 'string' && data.model ? data.model : model,
      truncated: choice?.finish_reason === 'length',
    };
  }

  return {
    chat,
    isConfigured: () => Boolean(apiKey),
    getModel: () => model,
  };
}

// The answer is normally plain text, but some models send a list of parts.
function readAnswerText(content) {
  let text = '';
  if (typeof content === 'string') {
    text = content;
  } else if (Array.isArray(content)) {
    text = content.map((part) => (typeof part?.text === 'string' ? part.text : '')).join('');
  }
  // Some open models leak their private "thinking" into the answer. Remove it.
  return text.replace(/^\s*<think>[\s\S]*?<\/think>/i, '').trim();
}

// Turns a provider error into (1) a friendly message for the shopper and
// (2) a precise hint for the developer naming the actual provider.
function explainUpstreamError({ status, detail, retryAfter, model, providerLabel = 'OpenRouter', keyVar = 'OPENROUTER_API_KEY', keysPage = KEYS_PAGE, modelVar = 'OPENROUTER_MODEL' }) {
  const said = detail ? ` ${providerLabel} said: "${detail}"` : '';
  const modelProblem = /not a valid model|model not found|no endpoints|no allowed providers|data policy/i.test(detail);

  if (status === 401) {
    const prefixNote = keyVar === 'OPENROUTER_API_KEY' ? ' It should start with "sk-or-".' : '';
    return new AppError(503, 'AI_INVALID_KEY', "ShopMate's AI isn't available right now. Please try again later.", {
      hint: `${providerLabel} rejected the API key. Check ${keyVar} in backend/.env for spaces or quotes.${prefixNote} You can create a new key at ${keysPage}.${said}`,
    });
  }

  if (status === 402) {
    return new AppError(503, 'AI_NO_CREDITS', "ShopMate's AI isn't available right now. Please try again later.", {
      hint: `The ${providerLabel} account or key has no credits for the model "${model}". Use a free model, or add credits.${said}`,
    });
  }

  if (status === 404 || (status === 400 && modelProblem)) {
    const privacyNote = providerLabel === 'OpenRouter' && /data policy/i.test(detail)
      ? ' Your OpenRouter privacy settings are blocking this model. Open https://openrouter.ai/settings/privacy and allow the endpoints this model needs, or choose another model.'
      : '';
    return new AppError(503, 'AI_MODEL_UNAVAILABLE', 'The AI model is unavailable right now. Please try again in a moment.', {
      hint: `${providerLabel} could not find or serve the model "${model}". Check ${modelVar} in backend/.env for typos, or choose another model.${privacyNote}${said}`,
    });
  }

  if (status === 403) {
    return new AppError(422, 'AI_BLOCKED', 'The AI service declined this request. Try rephrasing it.', {
      hint: `${providerLabel} refused the request (403): a content filter, guardrail or key permission.${said}`,
    });
  }

  if (status === 408 || status === 504) {
    return new AppError(504, 'AI_TIMEOUT', 'The AI took too long to answer. Please try again.', {
      hint: `${providerLabel} reported a timeout from the model "${model}".${said}`,
    });
  }

  if (status === 429) {
    const seconds = Number.parseInt(retryAfter, 10);
    return new AppError(429, 'AI_RATE_LIMITED', 'ShopMate is getting a lot of requests right now. Please wait a minute and try again.', {
      hint: `${providerLabel} rate limit reached. Free models have per-minute and per-day request limits on each account.${said}`,
      retryAfterSeconds: Number.isFinite(seconds) && seconds > 0 ? seconds : undefined,
    });
  }

  if (status === 502 || status === 503) {
    return new AppError(503, 'AI_MODEL_UNAVAILABLE', 'The AI model is unavailable right now. Please try again in a moment.', {
      hint: `The model "${model}" is down or overloaded at its provider. Try again shortly, or choose another model.${said}`,
    });
  }

  return new AppError(502, 'AI_ERROR', 'The AI service had a problem. Please try again.', {
    hint: `${providerLabel} returned an unexpected error (status ${status}).${said}`,
  });
}
