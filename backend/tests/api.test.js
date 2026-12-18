// Backend tests. Run them with:  npm test   (inside the backend folder)
//
// They start the real Express app with test settings and send it real HTTP
// requests. OpenRouter is replaced by a local stand-in (helpers/mockOpenRouter.js)
// so the tests are fast, free, and never use your API key.

import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { loadConfig } from '../config/env.js';
import { setupApp } from '../setupApp.js';
import { SYSTEM_PROMPT } from '../config/systemPrompt.js';
import { MOCK_ANSWER, MOCK_KEY, startMockOpenRouter } from './helpers/mockOpenRouter.js';
import { MOCK_SECRET_KEY, startMockSupabase } from './helpers/mockSupabase.js';
import { AppError } from '../utils/AppError.js';

const CLIENT_ID = '3f2b8c1e-5d4a-4f6b-9a7c-1e2d3c4b5a69';
const OTHER_CLIENT_ID = '9a1c7e52-0b3d-4e8f-8c6a-7d5e4f3a2b10';
const servers = [];
let mock;
let database;

// Starts a copy of the backend with the given settings and returns its address.
async function startBackend(overrides = {}, providers = {}) {
  const config = loadConfig({
    NODE_ENV: 'test',
    OPENROUTER_API_KEY: MOCK_KEY,
    OPENROUTER_MODEL: 'mock/ok',
    OPENROUTER_BASE_URL: mock.baseUrl,
    ...overrides,
  });
  const app = setupApp(express(), config, providers);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  servers.push(server);
  return `http://127.0.0.1:${server.address().port}`;
}

function ask(baseUrl, body, headers = {}) {
  return fetch(`${baseUrl}/api/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

async function askWithModel(model, extra = {}) {
  const baseUrl = await startBackend({ OPENROUTER_MODEL: model, ...extra });
  const response = await ask(baseUrl, { question: 'What is photosynthesis?' });
  return { response, data: await response.json() };
}

// Starts the backend with stand-in AI providers (for fallback tests).
async function startBackendWithProviders(providers, envOverrides = {}) {
  const config = loadConfig({
    NODE_ENV: 'test',
    OPENROUTER_API_KEY: MOCK_KEY,
    OPENROUTER_MODEL: 'mock/ok',
    OPENROUTER_BASE_URL: mock.baseUrl,
    ...envOverrides,
  });
  const app = setupApp(express(), config, providers);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  servers.push(server);
  return `http://127.0.0.1:${server.address().port}`;
}

// Starts the backend with a stand-in web search service (no real web calls).
async function startBackendWithSearch(search) {
  const config = loadConfig({
    NODE_ENV: 'test',
    OPENROUTER_API_KEY: MOCK_KEY,
    OPENROUTER_MODEL: 'mock/ok',
    OPENROUTER_BASE_URL: mock.baseUrl,
  });
  const app = setupApp(express(), config, { search });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  servers.push(server);
  return `http://127.0.0.1:${server.address().port}`;
}

before(async () => {
  mock = await startMockOpenRouter();
  database = await startMockSupabase();
});

after(async () => {
  await Promise.all(servers.map((server) => new Promise((done) => {
    server.closeAllConnections();
    server.close(done);
  })));
  await mock.close();
  await database.close();
});

describe('GET /api/health', () => {
  test('reports that the backend is running, without revealing the key', async () => {
    const baseUrl = await startBackend();
    const response = await fetch(`${baseUrl}/api/health`);
    const text = await response.text();
    const data = JSON.parse(text);

    assert.equal(response.status, 200);
    assert.equal(data.status, 'ok');
    assert.equal(data.ai.configured, true);
    assert.equal(data.ai.model, 'mock/ok');
    assert.equal(data.history.configured, false);
    assert.equal(data.limits.maxQuestionLength, 1000);
    assert.ok(!text.includes(MOCK_KEY), 'the API key must never appear in a response');
  });

  test('says when the AI key is missing', async () => {
    const baseUrl = await startBackend({ OPENROUTER_API_KEY: '' });
    const data = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.equal(data.ai.configured, false);
  });
});

describe('POST /api/ask: a good question', () => {
  test('returns the AI explanation', async () => {
    const { response, data } = await askWithModel('mock/ok');
    assert.equal(response.status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.answer, MOCK_ANSWER);
    assert.equal(data.model, 'mock/ok');
    assert.equal(data.question, 'What is photosynthesis?');
    assert.equal(data.saved, false);
  });

  test('sends the key, the model and the teacher prompt to OpenRouter', async () => {
    const baseUrl = await startBackend();
    await ask(baseUrl, { question: '  Why is the sky blue?  ', level: 'school' });
    const sent = mock.requests.at(-1);

    assert.equal(sent.url, '/api/v1/chat/completions');
    assert.equal(sent.headers.authorization, `Bearer ${MOCK_KEY}`);
    assert.equal(sent.body.model, 'mock/ok');
    assert.equal(sent.body.messages[0].role, 'system');
    assert.ok(sent.body.messages[0].content.startsWith(SYSTEM_PROMPT));
    assert.equal(sent.body.messages[1].role, 'user');
    assert.match(sent.body.messages[1].content, /^Student level: School student/);
    assert.ok(sent.body.messages[1].content.endsWith('Why is the sky blue?'), 'question is trimmed');
  });

  test('reports which model a router actually used', async () => {
    const { data } = await askWithModel('mock/router');
    assert.equal(data.model, 'mock/chosen-model:free');
  });

  test("removes a model's leaked <think> notes from the answer", async () => {
    const { data } = await askWithModel('mock/thinking');
    assert.equal(data.answer, MOCK_ANSWER);
  });
});

describe('POST /api/ask: invalid input', () => {
  const cases = [
    ['an empty question', { question: '' }, 'EMPTY_QUESTION'],
    ['only spaces', { question: '     ' }, 'EMPTY_QUESTION'],
    ['no question field', {}, 'EMPTY_QUESTION'],
    ['a question that is not text', { question: 42 }, 'INVALID_QUESTION'],
    ['a one-letter question', { question: 'a' }, 'QUESTION_TOO_SHORT'],
    ['a question over the length limit', { question: 'x'.repeat(1001) }, 'QUESTION_TOO_LONG'],
    ['an unknown level', { question: 'What is gravity?', level: 'wizard' }, 'INVALID_LEVEL'],
  ];

  for (const [name, body, code] of cases) {
    test(`rejects ${name}`, async () => {
      const baseUrl = await startBackend();
      const before = mock.requests.length;
      const response = await ask(baseUrl, body);
      const data = await response.json();

      assert.equal(response.status, 400);
      assert.equal(data.ok, false);
      assert.equal(data.error.code, code);
      assert.ok(data.error.message.length > 0);
      assert.equal(mock.requests.length, before, 'no AI request is spent on invalid input');
    });
  }

  test('rejects a body that is not valid JSON', async () => {
    const baseUrl = await startBackend();
    const response = await ask(baseUrl, '{ this is not json');
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, 'INVALID_JSON');
  });

  test('rejects a huge request body', async () => {
    const baseUrl = await startBackend();
    const response = await ask(baseUrl, { question: 'x'.repeat(20000) });
    assert.equal(response.status, 413);
    assert.equal((await response.json()).error.code, 'PAYLOAD_TOO_LARGE');
  });

  test('accepts a question exactly at the length limit', async () => {
    const baseUrl = await startBackend();
    const response = await ask(baseUrl, { question: 'x'.repeat(1000) });
    assert.equal(response.status, 200);
  });
});

describe('POST /api/ask: when the AI service has a problem', () => {
  test('missing API key -> 503 AI_NOT_CONFIGURED, with a setup hint', async () => {
    const { response, data } = await askWithModel('mock/ok', { OPENROUTER_API_KEY: '' });
    assert.equal(response.status, 503);
    assert.equal(data.error.code, 'AI_NOT_CONFIGURED');
    assert.match(data.error.hint, /OPENROUTER_API_KEY/);
  });

  test('wrong API key -> 503 AI_INVALID_KEY', async () => {
    const { response, data } = await askWithModel('mock/ok', { OPENROUTER_API_KEY: 'sk-or-wrong' });
    assert.equal(response.status, 503);
    assert.equal(data.error.code, 'AI_INVALID_KEY');
    assert.ok(!JSON.stringify(data).includes('sk-or-wrong'), 'the key is never echoed back');
  });

  test('no credits -> 503 AI_NO_CREDITS', async () => {
    const { response, data } = await askWithModel('mock/no-credits');
    assert.equal(response.status, 503);
    assert.equal(data.error.code, 'AI_NO_CREDITS');
  });

  test('model not found -> 503 AI_MODEL_UNAVAILABLE', async () => {
    const { response, data } = await askWithModel('mock/missing');
    assert.equal(response.status, 503);
    assert.equal(data.error.code, 'AI_MODEL_UNAVAILABLE');
    assert.match(data.error.hint, /OPENROUTER_MODEL/);
  });

  test('invalid model ID -> 503 AI_MODEL_UNAVAILABLE', async () => {
    const { data } = await askWithModel('mock/invalid-id');
    assert.equal(data.error.code, 'AI_MODEL_UNAVAILABLE');
  });

  test('model provider down -> 503 AI_MODEL_UNAVAILABLE', async () => {
    const { response, data } = await askWithModel('mock/down');
    assert.equal(response.status, 503);
    assert.equal(data.error.code, 'AI_MODEL_UNAVAILABLE');
  });

  test('rate limited by OpenRouter -> 429 AI_RATE_LIMITED with Retry-After', async () => {
    const { response, data } = await askWithModel('mock/rate-limited');
    assert.equal(response.status, 429);
    assert.equal(data.error.code, 'AI_RATE_LIMITED');
    assert.equal(response.headers.get('retry-after'), '30');
  });

  test('content blocked -> 422 AI_BLOCKED', async () => {
    const { response, data } = await askWithModel('mock/blocked');
    assert.equal(response.status, 422);
    assert.equal(data.error.code, 'AI_BLOCKED');
  });

  test('error hidden inside a 200 reply -> 503 AI_MODEL_UNAVAILABLE', async () => {
    const { response, data } = await askWithModel('mock/error-in-200');
    assert.equal(response.status, 503);
    assert.equal(data.error.code, 'AI_MODEL_UNAVAILABLE');
  });

  test('empty answer -> 502 AI_EMPTY_RESPONSE', async () => {
    const { response, data } = await askWithModel('mock/empty');
    assert.equal(response.status, 502);
    assert.equal(data.error.code, 'AI_EMPTY_RESPONSE');
  });

  test('reply that is not JSON -> 502 AI_EMPTY_RESPONSE', async () => {
    const { response, data } = await askWithModel('mock/not-json');
    assert.equal(response.status, 502);
    assert.equal(data.error.code, 'AI_EMPTY_RESPONSE');
  });

  test('slow model -> 504 AI_TIMEOUT after the time limit', async () => {
    const startedAt = Date.now();
    const { response, data } = await askWithModel('mock/slow', { OPENROUTER_TIMEOUT_MS: '300' });
    assert.equal(response.status, 504);
    assert.equal(data.error.code, 'AI_TIMEOUT');
    assert.ok(Date.now() - startedAt < 3000, 'the backend gave up quickly instead of hanging');
  });

  test('AI service unreachable -> 502 AI_UNREACHABLE', async () => {
    const { response, data } = await askWithModel('mock/ok', { OPENROUTER_BASE_URL: 'http://127.0.0.1:9/api/v1' });
    assert.equal(response.status, 502);
    assert.equal(data.error.code, 'AI_UNREACHABLE');
  });

  test('in production, developer hints are not sent to visitors', async () => {
    const noPollinations = {
      explain: async () => { throw new Error('disabled in test'); },
      isConfigured: () => false,
      getModel: () => null,
    };
    const baseUrl = await startBackend(
      { NODE_ENV: 'production', OPENROUTER_API_KEY: '' },
      { pollinations: noPollinations },
    );
    const data = await (await ask(baseUrl, { question: 'What is gravity?' })).json();
    assert.equal(data.error.code, 'AI_NOT_CONFIGURED');
    assert.equal(data.error.hint, undefined);
  });
});

describe('Rate limiting', () => {
  test('blocks a visitor who asks too many questions in a minute', async () => {
    const baseUrl = await startBackend({ ASK_RATE_LIMIT_PER_MINUTE: '2' });
    const first = await ask(baseUrl, { question: 'What is gravity?' });
    const second = await ask(baseUrl, { question: 'What is gravity?' });
    const third = await ask(baseUrl, { question: 'What is gravity?' });

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(third.status, 429);
    assert.equal((await third.json()).error.code, 'TOO_MANY_REQUESTS');
  });
});

describe('CORS (which websites may call the API)', () => {
  test('allows the local frontend by default', async () => {
    const baseUrl = await startBackend();
    const response = await fetch(`${baseUrl}/api/health`, { headers: { Origin: 'http://localhost:5173' } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  });

  test('answers the browser preflight check for an allowed website', async () => {
    const baseUrl = await startBackend({ FRONTEND_URL: 'https://studymate.example.com/' });
    const response = await fetch(`${baseUrl}/api/ask`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://studymate.example.com',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,x-client-id',
      },
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-origin'), 'https://studymate.example.com');
    assert.match(response.headers.get('access-control-allow-headers'), /X-Client-Id/i);
  });

  test('blocks a website that is not on the list', async () => {
    const baseUrl = await startBackend({ FRONTEND_URL: 'https://studymate.example.com' });
    const before = mock.requests.length;
    const response = await ask(baseUrl, { question: 'What is gravity?' }, { Origin: 'https://evil.example.com' });

    assert.equal(response.status, 403);
    assert.equal((await response.json()).error.code, 'CORS_BLOCKED');
    assert.equal(response.headers.get('access-control-allow-origin'), null);
    assert.equal(mock.requests.length, before, 'no AI request is spent');
  });
});

describe('History (database not connected yet)', () => {
  test('GET /api/history says history is switched off, without failing', async () => {
    const baseUrl = await startBackend();
    const response = await fetch(`${baseUrl}/api/history`, { headers: { 'X-Client-Id': CLIENT_ID } });
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.configured, false);
    assert.deepEqual(data.items, []);
  });

  test('history requests need a valid browser ID', async () => {
    const baseUrl = await startBackend();
    const missing = await fetch(`${baseUrl}/api/history`);
    const invalid = await fetch(`${baseUrl}/api/history`, { headers: { 'X-Client-Id': 'not-a-uuid' } });
    assert.equal(missing.status, 400);
    assert.equal(invalid.status, 400);
    assert.equal((await missing.json()).error.code, 'MISSING_CLIENT_ID');
  });

  test('deleting history while it is switched off gives a clear error', async () => {
    const baseUrl = await startBackend();
    const response = await fetch(`${baseUrl}/api/history`, { method: 'DELETE', headers: { 'X-Client-Id': CLIENT_ID } });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error.code, 'HISTORY_NOT_CONFIGURED');
  });
});

describe('History (with a stand-in database)', () => {
  const asClient = (id) => ({ 'X-Client-Id': id });
  const withDatabase = () => startBackend({ SUPABASE_URL: database.url, SUPABASE_SECRET_KEY: MOCK_SECRET_KEY });
  const listFor = async (baseUrl, id) => (await fetch(`${baseUrl}/api/history`, { headers: asClient(id) })).json();

  test('health reports that history is switched on', async () => {
    const baseUrl = await withDatabase();
    const data = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.equal(data.history.configured, true);
  });

  test('saves each answered question and lists the newest first', async () => {
    const baseUrl = await withDatabase();
    database.rows.length = 0;

    const first = await (await ask(baseUrl, { question: 'What is gravity?' }, asClient(CLIENT_ID))).json();
    await ask(baseUrl, { question: 'What is inflation?' }, asClient(CLIENT_ID));

    assert.equal(first.saved, true);
    assert.match(first.id, /^[0-9a-f-]{36}$/);

    const history = await listFor(baseUrl, CLIENT_ID);
    assert.equal(history.configured, true);
    assert.deepEqual(history.items.map((item) => item.question), ['What is inflation?', 'What is gravity?']);
    assert.equal(history.items[0].answer, MOCK_ANSWER);
    assert.equal(history.items[0].model, 'mock/ok');
    assert.ok(history.items[0].createdAt);
    assert.equal(history.items[0].client_id, undefined, 'the browser ID is not echoed back');
  });

  test('a question asked without a browser ID is answered but not saved', async () => {
    const baseUrl = await withDatabase();
    const before = database.rows.length;
    const data = await (await ask(baseUrl, { question: 'What is gravity?' })).json();
    assert.equal(data.ok, true);
    assert.equal(data.saved, false);
    assert.equal(database.rows.length, before);
  });

  test("one browser cannot see or delete another browser's history", async () => {
    const baseUrl = await withDatabase();
    database.rows.length = 0;
    const mine = await (await ask(baseUrl, { question: 'My private question' }, asClient(CLIENT_ID))).json();

    const theirs = await listFor(baseUrl, OTHER_CLIENT_ID);
    assert.deepEqual(theirs.items, []);

    const attempt = await fetch(`${baseUrl}/api/history/${mine.id}`, { method: 'DELETE', headers: asClient(OTHER_CLIENT_ID) });
    assert.equal(attempt.status, 404);
    assert.equal(database.rows.length, 1, 'the row is still there');

    const clearAttempt = await fetch(`${baseUrl}/api/history`, { method: 'DELETE', headers: asClient(OTHER_CLIENT_ID) });
    assert.equal((await clearAttempt.json()).deleted, 0);
    assert.equal(database.rows.length, 1, 'the row is still there');
  });

  test('a browser can delete one of its own questions', async () => {
    const baseUrl = await withDatabase();
    database.rows.length = 0;
    const kept = await (await ask(baseUrl, { question: 'Keep this one' }, asClient(CLIENT_ID))).json();
    const removed = await (await ask(baseUrl, { question: 'Delete this one' }, asClient(CLIENT_ID))).json();

    const response = await fetch(`${baseUrl}/api/history/${removed.id}`, { method: 'DELETE', headers: asClient(CLIENT_ID) });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).deleted, 1);

    const history = await listFor(baseUrl, CLIENT_ID);
    assert.deepEqual(history.items.map((item) => item.id), [kept.id]);
  });

  test('deleting an unknown or malformed ID gives a clear error', async () => {
    const baseUrl = await withDatabase();
    const unknown = await fetch(`${baseUrl}/api/history/${OTHER_CLIENT_ID}`, { method: 'DELETE', headers: asClient(CLIENT_ID) });
    const malformed = await fetch(`${baseUrl}/api/history/not-an-id`, { method: 'DELETE', headers: asClient(CLIENT_ID) });
    assert.equal(unknown.status, 404);
    assert.equal(malformed.status, 400);
  });

  test('a browser can clear all of its own history, and only its own', async () => {
    const baseUrl = await withDatabase();
    database.rows.length = 0;
    await ask(baseUrl, { question: 'Question one' }, asClient(CLIENT_ID));
    await ask(baseUrl, { question: 'Question two' }, asClient(CLIENT_ID));
    await ask(baseUrl, { question: 'Someone else asks' }, asClient(OTHER_CLIENT_ID));

    const response = await fetch(`${baseUrl}/api/history`, { method: 'DELETE', headers: asClient(CLIENT_ID) });
    assert.equal((await response.json()).deleted, 2);
    assert.deepEqual((await listFor(baseUrl, CLIENT_ID)).items, []);
    assert.equal((await listFor(baseUrl, OTHER_CLIENT_ID)).items.length, 1);
  });

  test('if saving fails, the student still gets the answer', async () => {
    const baseUrl = await withDatabase();
    database.failNextInsert();
    const response = await ask(baseUrl, { question: 'What is gravity?' }, asClient(CLIENT_ID));
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.answer, MOCK_ANSWER);
    assert.equal(data.saved, false);
  });

  test('a wrong database key gives a clear history error', async () => {
    const baseUrl = await startBackend({ SUPABASE_URL: database.url, SUPABASE_SECRET_KEY: 'wrong-key' });
    const response = await fetch(`${baseUrl}/api/history`, { headers: asClient(CLIENT_ID) });
    const data = await response.json();
    assert.equal(response.status, 502);
    assert.equal(data.error.code, 'HISTORY_ERROR');
    assert.ok(!JSON.stringify(data).includes('wrong-key'));
  });
});

describe('General', () => {
  test('unknown routes return a JSON 404', async () => {
    const baseUrl = await startBackend();
    const response = await fetch(`${baseUrl}/api/nope`);
    assert.equal(response.status, 404);
    assert.equal((await response.json()).error.code, 'NOT_FOUND');
  });

  test('responses carry basic security headers', async () => {
    const baseUrl = await startBackend();
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-powered-by'), null);
  });
});

describe('Web search', () => {
  test('fresh web results are included in the question sent to the AI', async () => {
    const baseUrl = await startBackendWithSearch({
      search: async (question) => `[1] Big news today\nURL: https://example.com/news\nHeadline about ${question}`,
    });
    const before = mock.requests.length;

    const response = await ask(baseUrl, { question: 'What is the latest news?' });
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.answer, MOCK_ANSWER);

    const sent = mock.requests.slice(before);
    const userMessage = sent.at(-1).body.messages[1].content;
    assert.ok(userMessage.includes('Big news today'));
    assert.ok(userMessage.includes('https://example.com/news'));
    assert.ok(userMessage.includes('## Sources'));
    assert.ok(userMessage.includes('What is the latest news?'));
  });

  test('when search fails, the student still gets an answer', async () => {
    const baseUrl = await startBackendWithSearch({
      search: async () => { throw new Error('search is down'); },
    });

    const response = await ask(baseUrl, { question: 'What is photosynthesis?' });
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.answer, MOCK_ANSWER);
  });
});

describe('Backup AI fallback', () => {
  const failingAi = {
    explain: async () => {
      throw new AppError(429, 'AI_RATE_LIMITED', 'limited');
    },
    isConfigured: () => true,
    getModel: () => 'mock/limited',
  };
  const backupAi = {
    explain: async () => ({ answer: '# Backup answer', model: 'mock/gemini', truncated: false }),
    isConfigured: () => true,
    getModel: () => 'mock/gemini',
  };

  test('when the main AI is rate-limited, the backup AI answers instead', async () => {
    const baseUrl = await startBackendWithProviders({ ai: failingAi, gemini: backupAi });

    const response = await ask(baseUrl, { question: 'What is gravity?' });
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.answer, '# Backup answer');
    assert.equal(data.model, 'mock/gemini');
  });

  test('without a working backup AI, the original error is returned', async () => {
    const stillLimited = {
      explain: async () => { throw new AppError(429, 'AI_RATE_LIMITED', 'limited'); },
      isConfigured: () => true,
      getModel: () => 'mock/pollinations',
    };
    const baseUrl = await startBackendWithProviders({
      ai: failingAi,
      gemini: { ...backupAi, isConfigured: () => false },
      pollinations: stillLimited,
    });

    const response = await ask(baseUrl, { question: 'What is gravity?' });
    const data = await response.json();

    assert.equal(response.status, 429);
    assert.equal(data.error.code, 'AI_RATE_LIMITED');
  });

  test('when main and Gemini fail, the no-key fallback answers', async () => {
    const baseUrl = await startBackendWithProviders({
      ai: failingAi,
      gemini: { ...backupAi, isConfigured: () => false },
      pollinations: {
        explain: async () => ({ answer: '# No-key answer', model: 'mock/pollinations', truncated: false }),
        isConfigured: () => true,
        getModel: () => 'mock/pollinations',
      },
    });

    const response = await ask(baseUrl, { question: 'What is gravity?' });
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.answer, '# No-key answer');
    assert.equal(data.model, 'mock/pollinations');
  });
});

describe('Model selection', () => {
  test('GET /api/models lists verified models for configured providers only', async () => {
    const baseUrl = await startBackend();
    const response = await fetch(`${baseUrl}/api/models`);
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.default.provider, 'openrouter');
    const ids = data.models.map((m) => `${m.provider}:${m.id}`);
    assert.ok(ids.includes('openrouter:openrouter/free'));
    assert.ok(ids.includes('openrouter:z-ai/glm-5.3:free'));
    assert.ok(!ids.some((id) => id.startsWith('gemini:')), 'Gemini hidden until its key is set');
    assert.ok(!ids.some((id) => id.includes('muse-ember')), 'unverified models are never listed');
  });

  test('asking for an unknown model is a clear 400', async () => {
    const baseUrl = await startBackend();
    const response = await ask(baseUrl, { question: 'What is gravity?', provider: 'openrouter', model: 'unknown/model:free' });
    const data = await response.json();
    assert.equal(response.status, 400);
    assert.equal(data.error.code, 'UNKNOWN_MODEL');
  });

  test('provider without model is a clear 400', async () => {
    const baseUrl = await startBackend();
    const response = await ask(baseUrl, { question: 'What is gravity?', provider: 'openrouter' });
    const data = await response.json();
    assert.equal(response.status, 400);
    assert.equal(data.error.code, 'INVALID_MODEL_SELECTION');
  });

  test('a verified model whose provider has no key yet gives 503', async () => {
    const baseUrl = await startBackend();
    const response = await ask(baseUrl, { question: 'What is gravity?', provider: 'gemini', model: 'gemini-4-hydrogen' });
    const data = await response.json();
    assert.equal(response.status, 503);
    assert.equal(data.error.code, 'PROVIDER_NOT_CONFIGURED');
  });

  test('an explicit model choice is used exactly, with no silent fallback', async () => {
    let backupCalled = false;
    const chosen = {
      explain: async () => { throw new AppError(429, 'AI_RATE_LIMITED', 'limited'); },
      isConfigured: () => true,
      getModel: () => 'z-ai/glm-5.3:free',
    };
    const backup = {
      explain: async () => { backupCalled = true; return { answer: '# Backup', model: 'mock/gemini', truncated: false }; },
      isConfigured: () => true,
      getModel: () => 'mock/gemini',
    };
    const baseUrl = await startBackendWithProviders({
      gemini: backup,
      resolveModel: () => chosen,
    });

    const response = await ask(baseUrl, { question: 'What is gravity?', provider: 'openrouter', model: 'z-ai/glm-5.3:free' });
    const data = await response.json();

    assert.equal(response.status, 429);
    assert.equal(data.error.code, 'AI_RATE_LIMITED');
    assert.equal(backupCalled, false);
  });

  test('an explicit model choice answers with that model', async () => {
    const chosen = {
      explain: async () => ({ answer: '# Chosen answer', model: 'z-ai/glm-5.3:free', truncated: false }),
      isConfigured: () => true,
      getModel: () => 'z-ai/glm-5.3:free',
    };
    const baseUrl = await startBackendWithProviders({ resolveModel: () => chosen });

    const response = await ask(baseUrl, { question: 'What is gravity?', provider: 'openrouter', model: 'z-ai/glm-5.3:free' });
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.answer, '# Chosen answer');
    assert.equal(data.model, 'z-ai/glm-5.3:free');
  });

  test('a Cloudflare model ID starting with @ passes validation', async () => {
    const chosen = {
      explain: async () => ({ answer: '# Cloudflare answer', model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', truncated: false }),
      isConfigured: () => true,
      getModel: () => '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    };
    const baseUrl = await startBackendWithProviders({ resolveModel: () => chosen });

    const response = await ask(baseUrl, { question: 'What is gravity?', provider: 'cloudflare', model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast' });
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.answer, '# Cloudflare answer');
    assert.equal(data.provider, 'cloudflare');
  });
});

describe('Subject selection', () => {
  test('a valid subject reaches the AI prompt as educational context', async () => {
    const baseUrl = await startBackend();
    const before = mock.requests.length;
    const response = await ask(baseUrl, { question: 'Why is the sky blue?', subject: 'science' });
    assert.equal(response.status, 200);
    const sent = mock.requests.slice(before);
    assert.ok(sent.at(-1).body.messages[1].content.includes('Subject: Science'));
  });

  test('an unknown subject is a clear 400', async () => {
    const baseUrl = await startBackend();
    const response = await ask(baseUrl, { question: 'Why is the sky blue?', subject: 'astrology' });
    const data = await response.json();
    assert.equal(response.status, 400);
    assert.equal(data.error.code, 'INVALID_SUBJECT');
  });
});

describe('Extra providers in the model list', () => {
  test('Groq, Cloudflare, SambaNova, Cerebras and Eden models appear when their keys are set', async () => {
    const baseUrl = await startBackend({
      GROQ_API_KEY: 'test-groq-key',
      CLOUDFLARE_API_TOKEN: 'test-cf-token',
      CLOUDFLARE_ACCOUNT_ID: 'account-123',
      SAMBANOVA_API_KEY: 'test-samba-key',
      CEREBRAS_API_KEY: 'test-cerebras-key',
      EDENAI_API_KEY: 'test-eden-key',
    });
    const response = await fetch(`${baseUrl}/api/models`);
    const data = await response.json();
    const ids = data.models.map((m) => `${m.provider}:${m.id}`);
    assert.ok(ids.includes('groq:openai/gpt-oss-20b'));
    assert.ok(ids.includes('cloudflare:@cf/meta/llama-3.3-70b-instruct-fp8-fast'));
    assert.ok(ids.includes('sambanova:gpt-oss-120b'));
    assert.ok(ids.includes('cerebras:qwen-3.8-27b'));
    assert.ok(ids.includes('edenai:flexai/gemma-4-31b-it'));
  });
});

describe('Logged-in history ownership', () => {
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';
  const fakeAuth = {
    isConfigured: () => true,
    verifyToken: async (token) => (token === 'user-a-token' ? USER_A : token === 'user-b-token' ? USER_B : null),
  };

  async function startWithDatabaseAndAuth() {
    database.rows.length = 0;
    return startBackendWithProviders(
      { auth: fakeAuth },
      { SUPABASE_URL: database.url, SUPABASE_SECRET_KEY: MOCK_SECRET_KEY },
    );
  }

  test('a logged-in student\'s history is stored under their account, not the browser ID', async () => {
    const baseUrl = await startWithDatabaseAndAuth();

    const asked = await fetch(`${baseUrl}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer user-a-token' },
      body: JSON.stringify({ question: 'Account history question' }),
    });
    const askedData = await asked.json();
    assert.equal(asked.status, 200);
    assert.equal(askedData.saved, true);

    const mine = await (await fetch(`${baseUrl}/api/history`, { headers: { Authorization: 'Bearer user-a-token' } })).json();
    assert.equal(mine.items.length, 1);
    assert.equal(mine.items[0].question, 'Account history question');

    const other = await (await fetch(`${baseUrl}/api/history`, { headers: { Authorization: 'Bearer user-b-token' } })).json();
    assert.deepEqual(other.items, []);
  });

  test('an invalid token falls back to anonymous browser history', async () => {
    const baseUrl = await startWithDatabaseAndAuth();

    const asked = await fetch(`${baseUrl}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer not-a-real-token', 'X-Client-Id': CLIENT_ID },
      body: JSON.stringify({ question: 'Guest history question' }),
    });
    assert.equal(asked.status, 200);

    const guestHistory = await (await fetch(`${baseUrl}/api/history`, { headers: { 'X-Client-Id': CLIENT_ID } })).json();
    assert.equal(guestHistory.items.length, 1);
  });
});
