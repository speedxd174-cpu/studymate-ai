// Talks to OpenRouter, the service that connects us to an AI model.
// This is the only file that uses the OpenRouter API key.
//
// Docs: https://openrouter.ai/docs

import { AppError } from '../utils/AppError.js';
import { buildMessages } from '../config/systemPrompt.js';

const KEYS_PAGE = 'https://openrouter.ai/settings/keys';

export function createOpenRouterService(settings) {
  const { apiKey, model, baseUrl, timeoutMs, maxTokens } = settings;

  async function explain({ question, level, subject, searchContext }) {
    if (!apiKey) {
      throw new AppError(503, 'AI_NOT_CONFIGURED', "StudyMate's AI isn't connected yet. Please try again later.", {
        hint: 'OPENROUTER_API_KEY is empty. Add your key to backend/.env, save the file, then restart the backend.',
      });
    }

    let response;
    let data = null;

    try {
      response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'X-Title': 'StudyMate AI',
        },
        body: JSON.stringify({
          model,
          messages: buildMessages({ question, level, subject, searchContext }),
          max_tokens: maxTokens,
          temperature: 0.4,
        }),
        // Give up if OpenRouter has not finished answering in time.
        signal: AbortSignal.timeout(timeoutMs),
      });

      data = await response.json().catch(() => null);
    } catch (error) {
      if (error.name === 'TimeoutError' || error.name === 'AbortError') {
        throw new AppError(504, 'AI_TIMEOUT', 'The AI took too long to answer. Please try again.', {
          hint: `No answer from OpenRouter within ${Math.round(timeoutMs / 1000)} seconds. Free models can be slow at busy times. Try again, or choose a faster model in OPENROUTER_MODEL.`,
        });
      }
      throw new AppError(502, 'AI_UNREACHABLE', "StudyMate couldn't reach the AI service. Please try again.", {
        hint: `Network error while calling OpenRouter (${error.cause?.code || error.message}). Check the internet connection.`,
      });
    }

    // OpenRouter reports problems with an HTTP error status, and sometimes
    // inside a normal "200 OK" reply, so we check both.
    const upstreamError = data?.error || data?.choices?.[0]?.error;
    if (!response.ok || upstreamError) {
      throw explainUpstreamError({
        status: response.ok ? Number(upstreamError?.code) || 502 : response.status,
        detail: upstreamError?.message || '',
        retryAfter: response.headers.get('retry-after'),
        model,
      });
    }

    const choice = data?.choices?.[0];
    const answer = readAnswerText(choice?.message?.content);

    if (!answer) {
      const ranOutOfRoom = choice?.finish_reason === 'length';
      throw new AppError(502, 'AI_EMPTY_RESPONSE', "The AI didn't write an answer this time. Please try again.", {
        hint: ranOutOfRoom
          ? 'The model used its whole token budget before writing an answer. Raise OPENROUTER_MAX_TOKENS or choose a different model.'
          : 'OpenRouter replied without any answer text. This happens when a model is warming up. Try again or choose a different model.',
      });
    }

    return {
      answer,
      // With a router such as "openrouter/free", OpenRouter tells us which
      // model actually answered.
      model: typeof data.model === 'string' && data.model ? data.model : model,
      truncated: choice?.finish_reason === 'length',
    };
  }

  return {
    explain,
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

// Turns an OpenRouter error into (1) a friendly message for the student and
// (2) a precise hint for the developer.
function explainUpstreamError({ status, detail, retryAfter, model }) {
  const said = detail ? ` OpenRouter said: "${detail}"` : '';
  const modelProblem = /not a valid model|model not found|no endpoints|no allowed providers|data policy/i.test(detail);

  if (status === 401) {
    return new AppError(503, 'AI_INVALID_KEY', "StudyMate's AI isn't available right now. Please try again later.", {
      hint: `OpenRouter rejected the API key. Check OPENROUTER_API_KEY in backend/.env: it should start with "sk-or-" and have no spaces or quotes. You can create a new key at ${KEYS_PAGE}.${said}`,
    });
  }

  if (status === 402) {
    return new AppError(503, 'AI_NO_CREDITS', "StudyMate's AI isn't available right now. Please try again later.", {
      hint: `The OpenRouter account or key has no credits for the model "${model}". Use a free model such as "openrouter/free", or add credits.${said}`,
    });
  }

  if (status === 404 || (status === 400 && modelProblem)) {
    const privacyNote = /data policy/i.test(detail)
      ? ' Your OpenRouter privacy settings are blocking this model. Open https://openrouter.ai/settings/privacy and allow the endpoints this model needs, or choose another model.'
      : '';
    return new AppError(503, 'AI_MODEL_UNAVAILABLE', 'The AI model is unavailable right now. Please try again in a moment.', {
      hint: `OpenRouter could not find or serve the model "${model}". Check OPENROUTER_MODEL in backend/.env for typos, or choose another model.${privacyNote}${said}`,
    });
  }

  if (status === 403) {
    return new AppError(422, 'AI_BLOCKED', 'The AI service declined to answer this question. Try rephrasing it.', {
      hint: `OpenRouter refused the request (403): a content filter, guardrail or key permission.${said}`,
    });
  }

  if (status === 408 || status === 504) {
    return new AppError(504, 'AI_TIMEOUT', 'The AI took too long to answer. Please try again.', {
      hint: `OpenRouter reported a timeout from the model "${model}".${said}`,
    });
  }

  if (status === 429) {
    const seconds = Number.parseInt(retryAfter, 10);
    return new AppError(429, 'AI_RATE_LIMITED', 'StudyMate is getting a lot of questions right now. Please wait a minute and try again.', {
      hint: `OpenRouter rate limit reached. Free models have per-minute and per-day request limits on each account.${said}`,
      retryAfterSeconds: Number.isFinite(seconds) && seconds > 0 ? seconds : undefined,
    });
  }

  if (status === 502 || status === 503) {
    return new AppError(503, 'AI_MODEL_UNAVAILABLE', 'The AI model is unavailable right now. Please try again in a moment.', {
      hint: `The model "${model}" is down or overloaded at its provider. Try again shortly, or choose another model in OPENROUTER_MODEL.${said}`,
    });
  }

  return new AppError(502, 'AI_ERROR', 'The AI service had a problem. Please try again.', {
    hint: `OpenRouter returned an unexpected error (status ${status}).${said}`,
  });
}
