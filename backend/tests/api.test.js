// Backend tests. Run them with:  npm test   (inside the backend folder)
//
// They start the real Express app with test settings and send it real HTTP
// requests. The AI provider, the database and the online shop are replaced by
// local stand-ins (tests/helpers/) so the tests are fast, free, and never use
// your API keys or the real web.

import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { loadConfig } from '../config/env.js';
import { setupApp } from '../setupApp.js';
import { SYSTEM_PROMPT } from '../config/prompts.js';
import { MOCK_REPORT, MOCK_KEY, startMockOpenRouter } from './helpers/mockOpenRouter.js';
import { MOCK_SECRET_KEY, startMockSupabase } from './helpers/mockSupabase.js';
import { startMockShop } from './helpers/mockShop.js';
import { AppError } from '../utils/AppError.js';

const CLIENT_ID = '3f2b8c1e-5d4a-4f6b-9a7c-1e2d3c4b5a69';
const OTHER_CLIENT_ID = '9a1c7e52-0b3d-4e8f-8c6a-7d5e4f3a2b10';
const QUERY = 'Best laptop for programming under Rs. 80,000';
const servers = [];
let mock;
let database;
let shop;

// Starts a copy of the backend and returns its address.
//   env        settings, as they would appear in backend/.env
//   stand-ins  replacement services ({ ai, gemini, search, auth, ... })
async function startBackend(env = {}, standIns = {}) {
  const config = loadConfig({
    NODE_ENV: 'test',
    OPENROUTER_API_KEY: MOCK_KEY,
    OPENROUTER_MODEL: 'mock/ok',
    OPENROUTER_BASE_URL: mock.baseUrl,
    ...env,
  });
  const app = setupApp(express(), config, standIns);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  servers.push(server);
  return `http://127.0.0.1:${server.address().port}`;
}

function post(baseUrl, path, body, headers = {}) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

const research = (baseUrl, body, headers) => post(baseUrl, '/api/research', body, headers);

async function researchWithModel(model, env = {}) {
  const baseUrl = await startBackend({ OPENROUTER_MODEL: model, ...env });
  const response = await research(baseUrl, { query: QUERY });
  return { response, data: await response.json() };
}

// A stand-in web search that returns the same results every time.
const SEARCH_RESULTS = [
  { title: 'Acer Aspire 7 price in Nepal', url: 'https://hukut.example/acer-aspire-7', snippet: 'Price in Nepal: Rs. 78,500. Ryzen 5, 16GB RAM.', kind: 'web' },
  { title: 'Best budget laptops 2026', url: 'https://reviews.example/best-budget-laptops', snippet: 'Our picks for students and programmers.', kind: 'web' },
  { title: 'Acer Aspire 7 A715', url: 'https://store.example/a715', snippet: 'Free delivery', kind: 'shopping', store: 'Store Example', price: 'Rs. 79,999' },
];
const fakeSearch = (results = SEARCH_RESULTS) => {
  const calls = [];
  return {
    calls,
    collect: async (plan) => { calls.push(plan); return results; },
    isEnabled: () => true,
    hasShopping: () => true,
  };
};

const lastUserMessage = () => mock.requests.at(-1).body.messages[1].content;

before(async () => {
  mock = await startMockOpenRouter();
  database = await startMockSupabase();
  shop = await startMockShop();
});

after(async () => {
  await Promise.all(servers.map((server) => new Promise((done) => {
    server.closeAllConnections();
    server.close(done);
  })));
  await mock.close();
  await database.close();
  await shop.close();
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
    assert.deepEqual(data.priceTracking, { saved: false, dailyChecks: false });
    assert.equal(data.limits.maxQueryLength, 1000);
    assert.ok(!text.includes(MOCK_KEY), 'the API key must never appear in a response');
  });

  test('says when the AI key is missing', async () => {
    const baseUrl = await startBackend({ OPENROUTER_API_KEY: '' });
    const data = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.equal(data.ai.configured, false);
  });

  test('still honours the older StudyMate setting names', async () => {
    const baseUrl = await startBackend({ MAX_QUESTION_LENGTH: '500' });
    const data = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.equal(data.limits.maxQueryLength, 500);
  });
});

describe('POST /api/research: a good request', () => {
  test('returns the AI report', async () => {
    const { response, data } = await researchWithModel('mock/ok');
    assert.equal(response.status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.report, MOCK_REPORT);
    assert.equal(data.mode, 'recommend');
    assert.equal(data.model, 'mock/ok');
    assert.equal(data.provider, 'openrouter');
    assert.equal(data.query, QUERY);
    assert.equal(data.saved, false);
    assert.deepEqual(data.sources, []);
    assert.equal(data.searched, false);
  });

  test('sends the key, the model and the researcher prompt to the AI', async () => {
    const baseUrl = await startBackend();
    await research(baseUrl, { query: `  ${QUERY}  `, market: 'np', currency: 'NPR', budget: '80,000', priority: 'value' });
    const sent = mock.requests.at(-1);

    assert.equal(sent.url, '/api/v1/chat/completions');
    assert.equal(sent.headers.authorization, `Bearer ${MOCK_KEY}`);
    assert.equal(sent.body.model, 'mock/ok');
    assert.equal(sent.body.messages[0].role, 'system');
    assert.ok(sent.body.messages[0].content.startsWith(SYSTEM_PROMPT));
    assert.match(sent.body.messages[0].content, /## Top Picks/, 'the recommendation layout is included');

    const user = sent.body.messages[1].content;
    assert.equal(sent.body.messages[1].role, 'user');
    assert.match(user, /^Today's date: \d{4}-\d{2}-\d{2}/);
    assert.match(user, /Shopping in: Nepal/);
    assert.match(user, /Currency: NPR/);
    assert.match(user, /Budget: up to Rs\. 80,000 \(NPR\)/);
    assert.match(user, /What matters most: Best value for money/);
    assert.ok(user.endsWith(`Request: ${QUERY}`), 'the request is trimmed');
  });

  test('a budget without a currency uses the currency of the chosen country', async () => {
    const baseUrl = await startBackend();
    await research(baseUrl, { query: 'a good office chair', market: 'in', budget: 15000 });
    assert.match(lastUserMessage(), /Budget: up to ₹15,000 \(INR\)/);
  });

  test('reports which model a router actually used', async () => {
    const { data } = await researchWithModel('mock/router');
    assert.equal(data.model, 'mock/chosen-model:free');
  });

  test("removes a model's leaked <think> notes from the report", async () => {
    const { data } = await researchWithModel('mock/thinking');
    assert.equal(data.report, MOCK_REPORT);
  });
});

describe('POST /api/research: the three modes', () => {
  test('compare lists each product and uses the comparison layout', async () => {
    const baseUrl = await startBackend();
    const response = await research(baseUrl, { mode: 'compare', query: 'MacBook Air M3 vs Dell XPS 13' });
    const data = await response.json();
    const sent = mock.requests.at(-1).body.messages;

    assert.equal(response.status, 200);
    assert.equal(data.mode, 'compare');
    assert.match(sent[0].content, /## Specs Side by Side/);
    assert.ok(sent[1].content.endsWith('Compare these products:\n- MacBook Air M3\n- Dell XPS 13'));
  });

  test('alternatives asks for better options than the named product', async () => {
    const baseUrl = await startBackend();
    const response = await research(baseUrl, { mode: 'alternatives', query: 'Redmi Note 13 Pro' });
    const sent = mock.requests.at(-1).body.messages;

    assert.equal(response.status, 200);
    assert.match(sent[0].content, /## Better Alternatives/);
    assert.ok(sent[1].content.endsWith('Find better alternatives to: Redmi Note 13 Pro'));
  });

  test('compare needs between two and five products', async () => {
    const baseUrl = await startBackend();
    const before = mock.requests.length;
    const one = await research(baseUrl, { mode: 'compare', query: 'MacBook Air M3' });
    const six = await research(baseUrl, { mode: 'compare', query: 'A1\nB2\nC3\nD4\nE5\nF6' });

    assert.equal((await one.json()).error.code, 'NEED_TWO_PRODUCTS');
    assert.equal((await six.json()).error.code, 'TOO_MANY_PRODUCTS');
    assert.equal(mock.requests.length, before, 'no AI request is spent');
  });
});

describe('POST /api/research: invalid input', () => {
  const cases = [
    ['an empty request', { query: '' }, 'EMPTY_QUERY'],
    ['only spaces', { query: '     ' }, 'EMPTY_QUERY'],
    ['no query field', {}, 'EMPTY_QUERY'],
    ['a request that is not text', { query: 42 }, 'INVALID_QUERY'],
    ['a one-letter request', { query: 'a' }, 'QUERY_TOO_SHORT'],
    ['a request over the length limit', { query: 'x'.repeat(1001) }, 'QUERY_TOO_LONG'],
    ['an unknown mode', { query: 'a good phone', mode: 'haggle' }, 'INVALID_MODE'],
    ['an unknown country', { query: 'a good phone', market: 'atlantis' }, 'INVALID_MARKET'],
    ['an unknown currency', { query: 'a good phone', currency: 'GOLD' }, 'INVALID_CURRENCY'],
    ['an unknown priority', { query: 'a good phone', priority: 'shiniest' }, 'INVALID_PRIORITY'],
    ['a budget that is not a number', { query: 'a good phone', budget: 'cheap' }, 'INVALID_BUDGET'],
    ['a negative budget', { query: 'a good phone', budget: -5 }, 'INVALID_BUDGET'],
  ];

  for (const [name, body, code] of cases) {
    test(`rejects ${name}`, async () => {
      const baseUrl = await startBackend();
      const before = mock.requests.length;
      const response = await research(baseUrl, body);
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
    const response = await research(baseUrl, '{ this is not json');
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, 'INVALID_JSON');
  });

  test('rejects a huge request body', async () => {
    const baseUrl = await startBackend();
    const response = await research(baseUrl, { query: 'x'.repeat(60000) });
    assert.equal(response.status, 413);
    assert.equal((await response.json()).error.code, 'PAYLOAD_TOO_LARGE');
  });

  test('accepts a request exactly at the length limit', async () => {
    const baseUrl = await startBackend();
    const response = await research(baseUrl, { query: 'x'.repeat(1000) });
    assert.equal(response.status, 200);
  });
});

describe('POST /api/research: when the AI service has a problem', () => {
  test('missing API key -> 503 AI_NOT_CONFIGURED, with a setup hint', async () => {
    const { response, data } = await researchWithModel('mock/ok', { OPENROUTER_API_KEY: '' });
    assert.equal(response.status, 503);
    assert.equal(data.error.code, 'AI_NOT_CONFIGURED');
    assert.match(data.error.hint, /OPENROUTER_API_KEY/);
  });

  test('wrong API key -> 503 AI_INVALID_KEY', async () => {
    const { response, data } = await researchWithModel('mock/ok', { OPENROUTER_API_KEY: 'sk-or-wrong' });
    assert.equal(response.status, 503);
    assert.equal(data.error.code, 'AI_INVALID_KEY');
    assert.ok(!JSON.stringify(data).includes('sk-or-wrong'), 'the key is never echoed back');
  });

  test('no credits -> 503 AI_NO_CREDITS', async () => {
    const { response, data } = await researchWithModel('mock/no-credits');
    assert.equal(response.status, 503);
    assert.equal(data.error.code, 'AI_NO_CREDITS');
  });

  test('model not found -> 503 AI_MODEL_UNAVAILABLE', async () => {
    const { response, data } = await researchWithModel('mock/missing');
    assert.equal(response.status, 503);
    assert.equal(data.error.code, 'AI_MODEL_UNAVAILABLE');
    assert.match(data.error.hint, /OPENROUTER_MODEL/);
  });

  test('invalid model ID -> 503 AI_MODEL_UNAVAILABLE', async () => {
    const { data } = await researchWithModel('mock/invalid-id');
    assert.equal(data.error.code, 'AI_MODEL_UNAVAILABLE');
  });

  test('model provider down -> 503 AI_MODEL_UNAVAILABLE', async () => {
    const { response, data } = await researchWithModel('mock/down');
    assert.equal(response.status, 503);
    assert.equal(data.error.code, 'AI_MODEL_UNAVAILABLE');
  });

  test('rate limited by the provider -> 429 AI_RATE_LIMITED with Retry-After', async () => {
    const { response, data } = await researchWithModel('mock/rate-limited');
    assert.equal(response.status, 429);
    assert.equal(data.error.code, 'AI_RATE_LIMITED');
    assert.equal(response.headers.get('retry-after'), '30');
  });

  test('content blocked -> 422 AI_BLOCKED', async () => {
    const { response, data } = await researchWithModel('mock/blocked');
    assert.equal(response.status, 422);
    assert.equal(data.error.code, 'AI_BLOCKED');
  });

  test('error hidden inside a 200 reply -> 503 AI_MODEL_UNAVAILABLE', async () => {
    const { response, data } = await researchWithModel('mock/error-in-200');
    assert.equal(response.status, 503);
    assert.equal(data.error.code, 'AI_MODEL_UNAVAILABLE');
  });

  test('empty answer -> 502 AI_EMPTY_RESPONSE', async () => {
    const { response, data } = await researchWithModel('mock/empty');
    assert.equal(response.status, 502);
    assert.equal(data.error.code, 'AI_EMPTY_RESPONSE');
  });

  test('reply that is not JSON -> 502 AI_EMPTY_RESPONSE', async () => {
    const { response, data } = await researchWithModel('mock/not-json');
    assert.equal(response.status, 502);
    assert.equal(data.error.code, 'AI_EMPTY_RESPONSE');
  });

  test('slow model -> 504 AI_TIMEOUT after the time limit', async () => {
    const startedAt = Date.now();
    const { response, data } = await researchWithModel('mock/slow', { OPENROUTER_TIMEOUT_MS: '300' });
    assert.equal(response.status, 504);
    assert.equal(data.error.code, 'AI_TIMEOUT');
    assert.ok(Date.now() - startedAt < 3000, 'the backend gave up quickly instead of hanging');
  });

  test('AI service unreachable -> 502 AI_UNREACHABLE', async () => {
    const { response, data } = await researchWithModel('mock/ok', { OPENROUTER_BASE_URL: 'http://127.0.0.1:9/api/v1' });
    assert.equal(response.status, 502);
    assert.equal(data.error.code, 'AI_UNREACHABLE');
  });

  test('in production, developer hints are not sent to visitors', async () => {
    const baseUrl = await startBackend({ NODE_ENV: 'production', OPENROUTER_API_KEY: '', WEB_SEARCH_ENABLED: 'false', LISTING_READ_PAGES: 'false', LISTING_CHECK_WEBSITE_AGE: 'false' });
    const data = await (await research(baseUrl, { query: QUERY })).json();
    assert.equal(data.error.code, 'AI_NOT_CONFIGURED');
    assert.equal(data.error.hint, undefined);
  });
});

describe('Rate limiting', () => {
  test('blocks a visitor who sends too many requests in a minute', async () => {
    const baseUrl = await startBackend({ RESEARCH_RATE_LIMIT_PER_MINUTE: '2' });
    const first = await research(baseUrl, { query: QUERY });
    const second = await research(baseUrl, { query: QUERY });
    const third = await research(baseUrl, { query: QUERY });

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(third.status, 429);
    assert.equal((await third.json()).error.code, 'TOO_MANY_REQUESTS');
  });

  test('research, listing checks and price checks share one limit', async () => {
    const baseUrl = await startBackend({ RESEARCH_RATE_LIMIT_PER_MINUTE: '2' });
    const before = mock.requests.length;
    await research(baseUrl, { query: QUERY });
    await post(baseUrl, '/api/listing-check', { details: 'iPhone 15 for sale, sealed box' });
    const third = await post(baseUrl, '/api/price-check', { name: 'iPhone 15' });

    assert.equal(third.status, 429);
    assert.equal(mock.requests.length, before + 2);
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
    const baseUrl = await startBackend({ FRONTEND_URL: 'https://shopmate.example.com/' });
    const response = await fetch(`${baseUrl}/api/research`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://shopmate.example.com',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type,x-client-id,authorization',
      },
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-origin'), 'https://shopmate.example.com');
    assert.match(response.headers.get('access-control-allow-headers'), /X-Client-Id/i);
    assert.match(response.headers.get('access-control-allow-headers'), /Authorization/i);
  });

  test('blocks a website that is not on the list', async () => {
    const baseUrl = await startBackend({ FRONTEND_URL: 'https://shopmate.example.com' });
    const before = mock.requests.length;
    const response = await research(baseUrl, { query: QUERY }, { Origin: 'https://evil.example.com' });

    assert.equal(response.status, 403);
    assert.equal((await response.json()).error.code, 'CORS_BLOCKED');
    assert.equal(response.headers.get('access-control-allow-origin'), null);
    assert.equal(mock.requests.length, before, 'no AI request is spent');
  });
});

describe('Web search', () => {
  test('fresh web results are numbered for the AI and returned as sources', async () => {
    const search = fakeSearch();
    const baseUrl = await startBackend({}, { search });

    const response = await research(baseUrl, { query: QUERY, market: 'np' });
    const data = await response.json();
    const user = lastUserMessage();

    assert.equal(response.status, 200);
    assert.equal(data.searched, true);
    assert.deepEqual(data.sources.map((source) => source.url), SEARCH_RESULTS.map((result) => result.url));
    assert.deepEqual(data.sources[2], { title: 'Acer Aspire 7 A715', url: 'https://store.example/a715', store: 'Store Example', price: 'Rs. 79,999', kind: 'shopping' });
    assert.equal(data.sources[0].snippet, undefined, 'raw search text is not passed on');

    assert.ok(user.includes('[1] Acer Aspire 7 price in Nepal\nURL: https://hukut.example/acer-aspire-7'));
    assert.ok(user.includes('[3] Acer Aspire 7 A715\nURL: https://store.example/a715\nStore: Store Example\nListed price: Rs. 79,999'));
    assert.ok(user.endsWith(`Request: ${QUERY}`));

    assert.equal(search.calls[0].market, 'np');
    assert.equal(search.calls[0].queries[0], `${QUERY} Nepal`);
  });

  test('when search fails, the shopper still gets a report that admits it', async () => {
    const baseUrl = await startBackend({}, {
      search: { collect: async () => { throw new Error('search is down'); }, isEnabled: () => true },
    });

    const response = await research(baseUrl, { query: QUERY });
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.report, MOCK_REPORT);
    assert.equal(data.searched, false);
    assert.match(lastUserMessage(), /No live web results were available/);
  });
});

describe('Backup AI fallback', () => {
  const failingAi = {
    chat: async () => { throw new AppError(429, 'AI_RATE_LIMITED', 'limited'); },
    isConfigured: () => true,
    getModel: () => 'mock/limited',
  };
  const backupAi = {
    chat: async () => ({ text: '# Backup report', model: 'mock/gemini', truncated: false }),
    isConfigured: () => true,
    getModel: () => 'mock/gemini',
  };

  test('when the main AI is rate-limited, the backup AI answers instead', async () => {
    const baseUrl = await startBackend({}, { ai: failingAi, gemini: backupAi });
    const response = await research(baseUrl, { query: QUERY });
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.report, '# Backup report');
    assert.equal(data.model, 'mock/gemini');
    assert.equal(data.provider, 'gemini');
  });

  test('without a working backup AI, the original error is returned', async () => {
    const baseUrl = await startBackend({}, {
      ai: failingAi,
      gemini: { ...backupAi, isConfigured: () => false },
      pollinations: { ...failingAi, getModel: () => 'mock/pollinations' },
    });
    const response = await research(baseUrl, { query: QUERY });

    assert.equal(response.status, 429);
    assert.equal((await response.json()).error.code, 'AI_RATE_LIMITED');
  });

  test('when main and Gemini fail, the no-key fallback answers', async () => {
    const baseUrl = await startBackend({}, {
      ai: failingAi,
      gemini: { ...backupAi, isConfigured: () => false },
      pollinations: {
        chat: async () => ({ text: '# No-key report', model: 'mock/pollinations', truncated: false }),
        isConfigured: () => true,
        getModel: () => 'mock/pollinations',
      },
    });
    const data = await (await research(baseUrl, { query: QUERY })).json();

    assert.equal(data.report, '# No-key report');
    assert.equal(data.provider, 'pollinations');
  });

  test('no backup is started when the request is nearly out of time', async () => {
    let backupCalled = false;
    const baseUrl = await startBackend(
      // The main AI gives up after 0.3 s, leaving under 3 s of a 3.2 s budget.
      { OPENROUTER_MODEL: 'mock/slow', OPENROUTER_TIMEOUT_MS: '300', REQUEST_BUDGET_MS: '3200' },
      { gemini: { ...backupAi, chat: async () => { backupCalled = true; return { text: '# Backup', model: 'm', truncated: false }; } } },
    );
    const response = await research(baseUrl, { query: QUERY });

    assert.equal(response.status, 504);
    assert.equal((await response.json()).error.code, 'AI_TIMEOUT');
    assert.equal(backupCalled, false);
  });

  test('every AI attempt is cut off at the end of the request budget', async () => {
    const waits = [];
    const recorder = (name, fails) => ({
      chat: async ({ timeoutMs }) => {
        waits.push([name, timeoutMs]);
        if (fails) throw new AppError(429, 'AI_RATE_LIMITED', 'limited');
        return { text: '# Backup report', model: 'mock/gemini', truncated: false };
      },
      isConfigured: () => true,
      getModel: () => name,
    });
    const baseUrl = await startBackend({ REQUEST_BUDGET_MS: '20000' }, { ai: recorder('main', true), gemini: recorder('backup', false) });
    const response = await research(baseUrl, { query: QUERY });

    assert.equal(response.status, 200);
    assert.deepEqual(waits.map(([name]) => name), ['main', 'backup']);
    for (const [, timeoutMs] of waits) assert.ok(timeoutMs > 15000 && timeoutMs <= 20000, `attempt limited to the time left (${timeoutMs})`);
  });

  test('a refused request is not retried on a backup', async () => {
    let backupCalled = false;
    const baseUrl = await startBackend({}, {
      ai: { ...failingAi, chat: async () => { throw new AppError(422, 'AI_BLOCKED', 'declined'); } },
      gemini: { ...backupAi, chat: async () => { backupCalled = true; return { text: '# Backup', model: 'm', truncated: false }; } },
    });
    const response = await research(baseUrl, { query: QUERY });

    assert.equal(response.status, 422);
    assert.equal(backupCalled, false);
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
    const response = await research(baseUrl, { query: QUERY, provider: 'openrouter', model: 'unknown/model:free' });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, 'UNKNOWN_MODEL');
  });

  test('provider without model is a clear 400', async () => {
    const baseUrl = await startBackend();
    const response = await research(baseUrl, { query: QUERY, provider: 'openrouter' });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, 'INVALID_MODEL_SELECTION');
  });

  test('a verified model whose provider has no key yet gives 503', async () => {
    const baseUrl = await startBackend();
    const response = await research(baseUrl, { query: QUERY, provider: 'gemini', model: 'gemini-4-hydrogen' });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error.code, 'PROVIDER_NOT_CONFIGURED');
  });

  test('an explicit model choice is used exactly, with no silent fallback', async () => {
    let backupCalled = false;
    const chosen = {
      chat: async () => { throw new AppError(429, 'AI_RATE_LIMITED', 'limited'); },
      isConfigured: () => true,
      getModel: () => 'z-ai/glm-5.3:free',
    };
    const backup = {
      chat: async () => { backupCalled = true; return { text: '# Backup', model: 'mock/gemini', truncated: false }; },
      isConfigured: () => true,
      getModel: () => 'mock/gemini',
    };
    const baseUrl = await startBackend({}, { gemini: backup, resolveModel: () => chosen });

    const response = await research(baseUrl, { query: QUERY, provider: 'openrouter', model: 'z-ai/glm-5.3:free' });

    assert.equal(response.status, 429);
    assert.equal((await response.json()).error.code, 'AI_RATE_LIMITED');
    assert.equal(backupCalled, false);
  });

  test('an explicit model choice answers with that model', async () => {
    const chosen = {
      chat: async () => ({ text: '# Chosen report', model: 'z-ai/glm-5.3:free', truncated: false }),
      isConfigured: () => true,
      getModel: () => 'z-ai/glm-5.3:free',
    };
    const baseUrl = await startBackend({}, { resolveModel: () => chosen });
    const data = await (await research(baseUrl, { query: QUERY, provider: 'openrouter', model: 'z-ai/glm-5.3:free' })).json();

    assert.equal(data.report, '# Chosen report');
    assert.equal(data.model, 'z-ai/glm-5.3:free');
  });

  test('the real model picker reaches another model on the same provider', async () => {
    // "z-ai/glm-5.3:free" is in the catalogue but unknown to the stand-in
    // provider, which proves the request really asked for that model.
    const baseUrl = await startBackend();
    const response = await research(baseUrl, { query: QUERY, provider: 'openrouter', model: 'z-ai/glm-5.3:free' });

    assert.equal(mock.requests.at(-1).body.model, 'z-ai/glm-5.3:free');
    assert.equal((await response.json()).error.code, 'AI_MODEL_UNAVAILABLE');
  });

  test('a Cloudflare model ID starting with @ passes validation', async () => {
    const chosen = {
      chat: async () => ({ text: '# Cloudflare report', model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', truncated: false }),
      isConfigured: () => true,
      getModel: () => '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    };
    const baseUrl = await startBackend({}, { resolveModel: () => chosen });
    const data = await (await research(baseUrl, { query: QUERY, provider: 'cloudflare', model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast' })).json();

    assert.equal(data.report, '# Cloudflare report');
    assert.equal(data.provider, 'cloudflare');
  });

  test('Groq, Cloudflare, SambaNova, Cerebras and Eden models appear when their keys are set', async () => {
    const baseUrl = await startBackend({
      GROQ_API_KEY: 'test-groq-key',
      CLOUDFLARE_API_TOKEN: 'test-cf-token',
      CLOUDFLARE_ACCOUNT_ID: 'account-123',
      SAMBANOVA_API_KEY: 'test-samba-key',
      CEREBRAS_API_KEY: 'test-cerebras-key',
      EDENAI_API_KEY: 'test-eden-key',
    });
    const data = await (await fetch(`${baseUrl}/api/models`)).json();
    const ids = data.models.map((m) => `${m.provider}:${m.id}`);
    assert.ok(ids.includes('groq:openai/gpt-oss-20b'));
    assert.ok(ids.includes('cloudflare:@cf/meta/llama-3.3-70b-instruct-fp8-fast'));
    assert.ok(ids.includes('sambanova:gpt-oss-120b'));
    assert.ok(ids.includes('cerebras:qwen-3.8-27b'));
    assert.ok(ids.includes('edenai:flexai/gemma-4-31b-it'));
  });
});

describe('POST /api/listing-check', () => {
  const check = (baseUrl, body, headers) => post(baseUrl, '/api/listing-check', body, headers);

  test('needs a web address or pasted details', async () => {
    const baseUrl = await startBackend();
    const before = mock.requests.length;
    const cases = [
      [{}, 'EMPTY_LISTING'],
      [{ url: '', details: '   ' }, 'EMPTY_LISTING'],
      [{ url: 'not a link' }, 'INVALID_URL'],
      [{ url: 'ftp://files.example.com/x' }, 'INVALID_URL'],
      [{ details: 'x'.repeat(4001) }, 'DETAILS_TOO_LONG'],
      [{ details: 42 }, 'INVALID_DETAILS'],
    ];
    for (const [body, code] of cases) {
      const response = await check(baseUrl, body);
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error.code, code);
    }
    assert.equal(mock.requests.length, before, 'no AI request is spent');
  });

  test('reports automatic warning signs and keeps the stricter risk level', async () => {
    mock.script('RISK: LOW\n\n# Listing check: iPhone 15\n\n## Verdict\n\nNothing alarming in the wording.');
    const baseUrl = await startBackend({ OPENROUTER_MODEL: 'mock/scripted' });

    const response = await check(baseUrl, { url: 'amazon.com.secure-pay.top/iphone-15' });
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.mode, 'listing');
    assert.equal(data.url, 'https://amazon.com.secure-pay.top/iphone-15', 'a missing https:// is added');
    assert.equal(data.host, 'secure-pay.top');
    assert.ok(data.signals.some((signal) => signal.id === 'brand-decoy'));
    assert.deepEqual(data.risk, { overall: 'high', ai: 'low', automatic: 'high' });
    assert.ok(data.report.startsWith('# Listing check: iPhone 15'), 'the RISK line is removed from the report');
    assert.equal(data.page.read, false);

    const user = lastUserMessage();
    assert.match(user, /\[HIGH\] Pretends to be amazon/);
    assert.match(user, /could not be opened automatically/);
    assert.match(mock.requests.at(-1).body.messages[0].content, /RISK: UNKNOWN/);
  });

  test('checks the wording of pasted details', async () => {
    mock.script('RISK: HIGH\n# Listing check: PS5\n## Verdict\nPayment by gift card is a serious warning sign.');
    const baseUrl = await startBackend({ OPENROUTER_MODEL: 'mock/scripted' });

    const data = await (await check(baseUrl, { details: 'PS5 brand new, 80% off! Pay with gift cards only. No refunds.' })).json();

    assert.deepEqual(data.signals.map((signal) => signal.id), ['unsafe-payment', 'huge-discount', 'no-returns']);
    assert.equal(data.risk.overall, 'high');
    assert.equal(data.url, null);
    assert.match(lastUserMessage(), /Details the shopper pasted from the listing:\n"""\nPS5 brand new/);
  });

  test('when the AI is unavailable, the automatic findings are still returned', async () => {
    const baseUrl = await startBackend({ OPENROUTER_MODEL: 'mock/rate-limited', SUPABASE_URL: database.url, SUPABASE_SECRET_KEY: MOCK_SECRET_KEY });
    database.reset();

    const response = await check(baseUrl, { url: 'https://amazon.com.secure-pay.top/x', details: 'Pay with gift cards only.' }, { 'X-Client-Id': CLIENT_ID });
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.report, null);
    assert.deepEqual(data.assessmentError, { code: 'AI_RATE_LIMITED', message: 'ShopMate is getting a lot of requests right now. Please wait a minute and try again.' });
    assert.deepEqual(data.risk, { overall: 'high', ai: null, automatic: 'high' });
    assert.ok(data.signals.some((signal) => signal.id === 'brand-decoy'));
    assert.equal(data.saved, false);
    assert.equal(database.history.length, 0, 'an incomplete check is not saved');
  });

  test('with no AI and no warning signs, the result is "not enough to judge"', async () => {
    const baseUrl = await startBackend({ OPENROUTER_API_KEY: '' });
    const data = await (await check(baseUrl, { details: 'Dell monitor 24 inch, 1 year warranty' })).json();
    assert.deepEqual(data.risk, { overall: 'unknown', ai: null, automatic: 'none' });
    assert.equal(data.assessmentError.code, 'AI_NOT_CONFIGURED');
  });

  test('a mistake in the request itself is still an error', async () => {
    const baseUrl = await startBackend();
    const response = await check(baseUrl, { details: 'Dell monitor 24 inch', provider: 'openrouter', model: 'unknown/model' });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, 'UNKNOWN_MODEL');
  });

  test('a reply without a risk line counts as unknown, never as safe', async () => {
    const baseUrl = await startBackend(); // mock/ok replies with an ordinary report
    const data = await (await check(baseUrl, { details: 'Dell monitor 24 inch, 1 year warranty' })).json();
    assert.deepEqual(data.risk, { overall: 'unknown', ai: 'unknown', automatic: 'none' });
  });

  test('reads the facts a listing page publishes and gives them to the AI', async () => {
    const search = fakeSearch();
    const baseUrl = await startBackend(
      { LISTING_READ_PAGES: 'true', LISTING_ALLOW_PRIVATE_HOSTS: 'true' },
      { search },
    );

    const data = await (await check(baseUrl, { url: `${shop.url}/laptop`, market: 'np' })).json();
    const user = lastUserMessage();

    assert.equal(data.page.read, true);
    assert.equal(data.page.name, 'Acer Aspire 7 A715 (16GB/512GB)');
    assert.equal(data.page.price, 78500);
    assert.equal(data.page.currency, 'NPR');
    assert.equal(data.page.seller, 'Test Shop Pvt. Ltd.');
    assert.match(user, /Listed price: 78500 NPR/);
    assert.match(user, /Seller: Test Shop Pvt\. Ltd\./);
    assert.match(user, /1 year warranty/);
    assert.ok(!user.includes('not visible text'), 'script contents are not read as page text');
    assert.ok(search.calls[0].queries.includes('Acer Aspire 7 A715 (16GB/512GB) price Nepal'), "the product's usual price is looked up");
    assert.equal(data.sources.length, SEARCH_RESULTS.length);
  });

  test('warning words on the page itself are caught', async () => {
    const baseUrl = await startBackend({ LISTING_READ_PAGES: 'true', LISTING_ALLOW_PRIVATE_HOSTS: 'true' });
    const data = await (await check(baseUrl, { url: `${shop.url}/mystery` })).json();
    assert.ok(data.signals.some((signal) => signal.id === 'unsafe-payment'));
    assert.equal(data.page.price, null);
  });

  test('never opens a private address, even when page reading is on', async () => {
    const baseUrl = await startBackend({ LISTING_READ_PAGES: 'true' });
    const before = shop.requests.length;

    const data = await (await check(baseUrl, { url: `${shop.url}/laptop` })).json();

    assert.equal(data.page.read, false);
    assert.equal(shop.requests.length, before, 'the private address was never contacted');
    assert.ok(data.signals.some((signal) => signal.id === 'ip-address'));
  });

  test('a brand-new website is a serious warning sign', async () => {
    const lookups = [];
    const baseUrl = await startBackend({ LISTING_CHECK_WEBSITE_AGE: 'true' }, {
      listingTools: {
        registrationDate: async (domain) => { lookups.push(domain); return new Date(Date.now() - 12 * 24 * 60 * 60 * 1000); },
      },
    });

    const data = await (await check(baseUrl, { url: 'https://www.mega-phone-deals.com/iphone' })).json();

    assert.deepEqual(lookups, ['mega-phone-deals.com']);
    assert.ok(data.signals.some((signal) => signal.id === 'new-website' && signal.severity === 'high'));
    assert.equal(data.risk.automatic, 'high');
    assert.ok(data.websiteRegisteredOn);
    assert.match(lastUserMessage(), /registered only 12 days ago/);
  });

  test('a failed website-age lookup changes nothing', async () => {
    const baseUrl = await startBackend({ LISTING_CHECK_WEBSITE_AGE: 'true' }, {
      listingTools: { registrationDate: async () => { throw new Error('registry is down'); } },
    });
    const response = await check(baseUrl, { url: 'https://www.some-honest-shop.com/item' });
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(data.signals, []);
    assert.equal(data.websiteRegisteredOn, null);
  });
});

describe('POST /api/price-check', () => {
  const priceCheck = (baseUrl, body) => post(baseUrl, '/api/price-check', body);
  const PRODUCT = { name: 'Acer Aspire 7', currency: 'NPR', market: 'np' };

  test('validates the product', async () => {
    const baseUrl = await startBackend();
    const cases = [
      [{}, 'EMPTY_NAME'],
      [{ name: ' ' }, 'EMPTY_NAME'],
      [{ name: 7 }, 'INVALID_NAME'],
      [{ name: 'x'.repeat(201) }, 'NAME_TOO_LONG'],
      [{ name: 'Phone', url: 'javascript:alert(1)' }, 'INVALID_URL'],
      [{ name: 'Phone', targetPrice: 'free' }, 'INVALID_TARGET_PRICE'],
      [{ name: 'Phone', currency: 'XXX' }, 'INVALID_CURRENCY'],
    ];
    for (const [body, code] of cases) {
      const response = await priceCheck(baseUrl, body);
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error.code, code);
    }
  });

  test("reads the exact price from the product's own page, without using the AI", async () => {
    const baseUrl = await startBackend({ LISTING_READ_PAGES: 'true', LISTING_ALLOW_PRIVATE_HOSTS: 'true' });
    const before = mock.requests.length;

    const { reading } = await (await priceCheck(baseUrl, { ...PRODUCT, url: `${shop.url}/laptop` })).json();

    assert.equal(reading.found, true);
    assert.equal(reading.price, 78500);
    assert.equal(reading.currency, 'NPR');
    assert.equal(reading.method, 'page');
    assert.equal(reading.confidence, 'high');
    assert.equal(reading.url, `${shop.url}/laptop`);
    assert.ok(reading.checkedAt);
    assert.equal(mock.requests.length, before, 'no AI request was needed');
  });

  test('reads a price published only in meta tags', async () => {
    const baseUrl = await startBackend({ LISTING_READ_PAGES: 'true', LISTING_ALLOW_PRIVATE_HOSTS: 'true' });
    const { reading } = await (await priceCheck(baseUrl, { name: 'Redmi Note 13 Pro', url: `${shop.url}/phone` })).json();
    assert.deepEqual([reading.price, reading.currency, reading.method], [34999, 'NPR', 'page']);
  });

  test('without a page, the AI reads a price out of the search results', async () => {
    mock.script('```json\n{"found": true, "price": 78500, "currency": "NPR", "store": "Hukut", "source": 1, "confidence": "high", "note": "16GB variant"}\n```');
    const search = fakeSearch();
    const baseUrl = await startBackend({ OPENROUTER_MODEL: 'mock/scripted' }, { search });

    const { reading } = await (await priceCheck(baseUrl, PRODUCT)).json();
    const sent = mock.requests.at(-1).body;

    assert.equal(reading.found, true);
    assert.equal(reading.price, 78500);
    assert.equal(reading.method, 'search');
    assert.equal(reading.store, 'Hukut');
    assert.equal(reading.url, 'https://hukut.example/acer-aspire-7', 'the link comes from the search result, not from the AI');
    assert.equal(sent.temperature, 0);
    assert.match(sent.messages[1].content, /Required currency: NPR/);
    assert.match(sent.messages[1].content, /Product: Acer Aspire 7/);
    assert.equal(search.calls[0].shoppingQuery, 'Acer Aspire 7');
  });

  test('a page with no readable price falls back to search', async () => {
    mock.script('{"found": true, "price": 79999, "currency": "NPR", "source": 3, "confidence": "medium"}');
    const baseUrl = await startBackend(
      { OPENROUTER_MODEL: 'mock/scripted', LISTING_READ_PAGES: 'true', LISTING_ALLOW_PRIVATE_HOSTS: 'true' },
      { search: fakeSearch() },
    );
    const { reading } = await (await priceCheck(baseUrl, { ...PRODUCT, url: `${shop.url}/mystery` })).json();
    assert.deepEqual([reading.price, reading.method, reading.store], [79999, 'search', 'Store Example']);
  });

  test('a price the AI cannot back up with a search result is thrown away', async () => {
    mock.script('{"found": true, "price": 59999, "currency": "NPR", "store": "Hukut", "source": 1, "confidence": "high"}');
    const baseUrl = await startBackend({ OPENROUTER_MODEL: 'mock/scripted' }, { search: fakeSearch() });

    const { reading } = await (await priceCheck(baseUrl, PRODUCT)).json();

    assert.equal(reading.found, false);
    assert.equal(reading.reason, 'unsupported_price');
    assert.equal(reading.price, undefined);
    assert.ok(reading.message.length > 0);
  });

  test('an AI reply that is not the requested JSON counts as "not found"', async () => {
    mock.script('The Acer Aspire 7 costs around Rs. 78,500 in Nepal.');
    const baseUrl = await startBackend({ OPENROUTER_MODEL: 'mock/scripted' }, { search: fakeSearch() });
    const { reading } = await (await priceCheck(baseUrl, PRODUCT)).json();
    assert.equal(reading.found, false);
  });

  test('with no search results, no AI request is spent', async () => {
    const baseUrl = await startBackend(); // web search is off in tests
    const before = mock.requests.length;
    const { reading } = await (await priceCheck(baseUrl, PRODUCT)).json();

    assert.equal(reading.found, false);
    assert.equal(reading.reason, 'no_results');
    assert.equal(mock.requests.length, before);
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
  const withDatabase = (env = {}, standIns = {}) => startBackend({ SUPABASE_URL: database.url, SUPABASE_SECRET_KEY: MOCK_SECRET_KEY, ...env }, standIns);
  const listFor = async (baseUrl, id) => (await fetch(`${baseUrl}/api/history`, { headers: asClient(id) })).json();

  test('health reports that history and saved tracking are switched on', async () => {
    const baseUrl = await withDatabase();
    const data = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.equal(data.history.configured, true);
    assert.deepEqual(data.priceTracking, { saved: true, dailyChecks: false });
  });

  test('saves each report and lists the newest first', async () => {
    const baseUrl = await withDatabase({}, { search: fakeSearch() });
    database.reset();

    const first = await (await research(baseUrl, { query: 'best budget phone', market: 'np' }, asClient(CLIENT_ID))).json();
    await research(baseUrl, { mode: 'compare', query: 'Pixel 9 vs Galaxy S24' }, asClient(CLIENT_ID));

    assert.equal(first.saved, true);
    assert.match(first.id, /^[0-9a-f-]{36}$/);

    const history = await listFor(baseUrl, CLIENT_ID);
    assert.equal(history.configured, true);
    assert.deepEqual(history.items.map((item) => item.query), ['Pixel 9 vs Galaxy S24', 'best budget phone']);
    assert.deepEqual(history.items.map((item) => item.mode), ['compare', 'recommend']);
    assert.equal(history.items[0].report, MOCK_REPORT);
    assert.equal(history.items[0].model, 'mock/ok');
    assert.ok(history.items[0].createdAt);
    assert.equal(history.items[1].meta.market, 'np');
    assert.equal(history.items[1].meta.sources.length, SEARCH_RESULTS.length, 'sources are kept with the report');
    assert.equal(history.items[0].client_id, undefined, 'the browser ID is not echoed back');
  });

  test('a listing check is saved with its risk level and warning signs', async () => {
    mock.script('RISK: MEDIUM\n# Listing check: PS5\n## Verdict\nBe careful.');
    const baseUrl = await withDatabase({ OPENROUTER_MODEL: 'mock/scripted' });
    database.reset();

    await post(baseUrl, '/api/listing-check', { details: 'PS5 brand new. No refunds.' }, asClient(CLIENT_ID));
    const [item] = (await listFor(baseUrl, CLIENT_ID)).items;

    assert.equal(item.mode, 'listing');
    assert.equal(item.query, 'PS5 brand new. No refunds.');
    assert.ok(item.report.startsWith('# Listing check: PS5'));
    assert.deepEqual(item.meta.risk, { overall: 'medium', ai: 'medium', automatic: 'low' });
    assert.equal(item.meta.signals[0].id, 'no-returns');
  });

  test('a request sent without a browser ID is answered but not saved', async () => {
    const baseUrl = await withDatabase();
    const before = database.history.length;
    const data = await (await research(baseUrl, { query: QUERY })).json();
    assert.equal(data.ok, true);
    assert.equal(data.saved, false);
    assert.equal(database.history.length, before);
  });

  test("one shopper cannot see or delete another shopper's history", async () => {
    const baseUrl = await withDatabase();
    database.reset();
    const mine = await (await research(baseUrl, { query: 'My private shopping list' }, asClient(CLIENT_ID))).json();

    const theirs = await listFor(baseUrl, OTHER_CLIENT_ID);
    assert.deepEqual(theirs.items, []);

    const attempt = await fetch(`${baseUrl}/api/history/${mine.id}`, { method: 'DELETE', headers: asClient(OTHER_CLIENT_ID) });
    assert.equal(attempt.status, 404);
    assert.equal(database.history.length, 1, 'the row is still there');

    const clearAttempt = await fetch(`${baseUrl}/api/history`, { method: 'DELETE', headers: asClient(OTHER_CLIENT_ID) });
    assert.equal((await clearAttempt.json()).deleted, 0);
    assert.equal(database.history.length, 1, 'the row is still there');
  });

  test('a shopper can delete one of their own reports', async () => {
    const baseUrl = await withDatabase();
    database.reset();
    const kept = await (await research(baseUrl, { query: 'Keep this one' }, asClient(CLIENT_ID))).json();
    const removed = await (await research(baseUrl, { query: 'Delete this one' }, asClient(CLIENT_ID))).json();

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

  test('a shopper can clear all of their own history, and only their own', async () => {
    const baseUrl = await withDatabase();
    database.reset();
    await research(baseUrl, { query: 'Request one' }, asClient(CLIENT_ID));
    await research(baseUrl, { query: 'Request two' }, asClient(CLIENT_ID));
    await research(baseUrl, { query: 'Someone else asks' }, asClient(OTHER_CLIENT_ID));

    const response = await fetch(`${baseUrl}/api/history`, { method: 'DELETE', headers: asClient(CLIENT_ID) });
    assert.equal((await response.json()).deleted, 2);
    assert.deepEqual((await listFor(baseUrl, CLIENT_ID)).items, []);
    assert.equal((await listFor(baseUrl, OTHER_CLIENT_ID)).items.length, 1);
  });

  test('if saving fails, the shopper still gets the report', async () => {
    const baseUrl = await withDatabase();
    database.failNextInsert();
    const response = await research(baseUrl, { query: QUERY }, asClient(CLIENT_ID));
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.report, MOCK_REPORT);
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

describe('Price tracker (database not connected yet)', () => {
  test('GET /api/watchlist tells the website to keep the list in the browser', async () => {
    const baseUrl = await startBackend();
    const response = await fetch(`${baseUrl}/api/watchlist`, { headers: { 'X-Client-Id': CLIENT_ID } });
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual([data.configured, data.items, data.limit], [false, [], 25]);
  });

  test('saving to the server gives a clear error, and a browser ID is required', async () => {
    const baseUrl = await startBackend();
    const add = await post(baseUrl, '/api/watchlist', { name: 'Acer Aspire 7' }, { 'X-Client-Id': CLIENT_ID });
    const anonymous = await post(baseUrl, '/api/watchlist', { name: 'Acer Aspire 7' });
    assert.equal(add.status, 503);
    assert.equal((await add.json()).error.code, 'WATCHLIST_NOT_CONFIGURED');
    assert.equal((await anonymous.json()).error.code, 'MISSING_CLIENT_ID');
  });
});

describe('Price tracker (with a stand-in database)', () => {
  const asClient = (id) => ({ 'X-Client-Id': id });
  const ENV = { LISTING_READ_PAGES: 'true', LISTING_ALLOW_PRIVATE_HOSTS: 'true' };
  const withDatabase = (env = {}, standIns = {}) => {
    database.reset();
    return startBackend({ SUPABASE_URL: database.url, SUPABASE_SECRET_KEY: MOCK_SECRET_KEY, ...ENV, ...env }, standIns);
  };
  const listFor = async (baseUrl, id) => (await fetch(`${baseUrl}/api/watchlist`, { headers: asClient(id) })).json();
  const add = async (baseUrl, body, id = CLIENT_ID) => (await post(baseUrl, '/api/watchlist', body, asClient(id))).json();
  const checkNow = (baseUrl, itemId, id = CLIENT_ID) => post(baseUrl, `/api/watchlist/${itemId}/check`, {}, asClient(id));

  test('adds a product and lists it', async () => {
    const baseUrl = await withDatabase();
    const response = await post(baseUrl, '/api/watchlist', { name: '  Acer   Aspire 7 ', url: `${shop.url}/laptop`, market: 'np', targetPrice: '75,000' }, asClient(CLIENT_ID));
    const { item } = await response.json();

    assert.equal(response.status, 201);
    assert.equal(item.name, 'Acer Aspire 7');
    assert.equal(item.currency, 'NPR', "defaults to the country's currency");
    assert.equal(item.targetPrice, 75000);
    assert.equal(item.lastCheckedAt, null);
    assert.deepEqual(item.points, []);

    const list = await listFor(baseUrl, CLIENT_ID);
    assert.equal(list.configured, true);
    assert.deepEqual(list.items.map((entry) => entry.id), [item.id]);
    assert.equal(list.items[0].client_id, undefined, 'the owner ID is not echoed back');
  });

  test('checking a price saves a reading, and readings build a history', async () => {
    const baseUrl = await withDatabase();
    const { item } = await add(baseUrl, { name: 'Acer Aspire 7', url: `${shop.url}/laptop`, currency: 'NPR' });

    const first = await (await checkNow(baseUrl, item.id)).json();
    assert.equal(first.reading.found, true);
    assert.equal(first.reading.price, 78500);
    assert.equal(first.item.points.length, 1);
    assert.equal(first.item.points[0].method, 'page');
    assert.ok(first.item.lastCheckedAt);

    const second = await (await checkNow(baseUrl, item.id)).json();
    assert.equal(second.item.points.length, 2);
    assert.ok(second.item.points[0].checkedAt <= second.item.points[1].checkedAt, 'oldest reading first');
    assert.equal(database.points.length, 2);
  });

  test('a check that finds no price records the attempt but no reading', async () => {
    const baseUrl = await withDatabase();
    const { item } = await add(baseUrl, { name: 'Obscure Gadget 3000' });

    const data = await (await checkNow(baseUrl, item.id)).json();

    assert.equal(data.reading.found, false);
    assert.ok(data.reading.message.length > 0);
    assert.deepEqual(data.item.points, []);
    assert.ok(data.item.lastCheckedAt);
  });

  test("one shopper cannot see, check or remove another shopper's products", async () => {
    const baseUrl = await withDatabase();
    const { item } = await add(baseUrl, { name: 'Acer Aspire 7', url: `${shop.url}/laptop` });

    assert.deepEqual((await listFor(baseUrl, OTHER_CLIENT_ID)).items, []);

    const check = await checkNow(baseUrl, item.id, OTHER_CLIENT_ID);
    assert.equal(check.status, 404);
    assert.equal(database.points.length, 0);

    const remove = await fetch(`${baseUrl}/api/watchlist/${item.id}`, { method: 'DELETE', headers: asClient(OTHER_CLIENT_ID) });
    assert.equal(remove.status, 404);
    assert.equal(database.products.length, 1, 'the product is still there');
  });

  test('removing a product removes its price history too', async () => {
    const baseUrl = await withDatabase();
    const { item } = await add(baseUrl, { name: 'Acer Aspire 7', url: `${shop.url}/laptop` });
    await checkNow(baseUrl, item.id);
    assert.equal(database.points.length, 1);

    const response = await fetch(`${baseUrl}/api/watchlist/${item.id}`, { method: 'DELETE', headers: asClient(CLIENT_ID) });
    assert.equal(response.status, 200);
    assert.deepEqual([database.products.length, database.points.length], [0, 0]);

    const malformed = await fetch(`${baseUrl}/api/watchlist/not-an-id`, { method: 'DELETE', headers: asClient(CLIENT_ID) });
    assert.equal(malformed.status, 400);
  });

  test('a shopper can track at most 25 products', async () => {
    const baseUrl = await withDatabase();
    for (let i = 0; i < 25; i += 1) database.products.push({ id: `seed-${i}`, client_id: CLIENT_ID, name: `Product ${i}`, currency: 'USD', market: 'global', created_at: new Date(2026, 0, 1, 0, i).toISOString() });

    const response = await post(baseUrl, '/api/watchlist', { name: 'One too many' }, asClient(CLIENT_ID));
    assert.equal(response.status, 409);
    assert.equal((await response.json()).error.code, 'WATCHLIST_FULL');

    const other = await post(baseUrl, '/api/watchlist', { name: 'Their first' }, asClient(OTHER_CLIENT_ID));
    assert.equal(other.status, 201, "another shopper's list is unaffected");
  });
});

describe('The daily automatic price check', () => {
  const SECRET = 'a-long-random-secret';
  const cron = (baseUrl, secret) => fetch(`${baseUrl}/api/cron/check-prices`, { headers: secret ? { Authorization: `Bearer ${secret}` } : {} });
  const start = (env = {}, standIns = {}) => {
    database.reset();
    return startBackend({
      SUPABASE_URL: database.url, SUPABASE_SECRET_KEY: MOCK_SECRET_KEY, CRON_SECRET: SECRET,
      LISTING_READ_PAGES: 'true', LISTING_ALLOW_PRIVATE_HOSTS: 'true', ...env,
    }, standIns);
  };
  const seed = (name, lastCheckedAt, path = '/laptop') => {
    const row = { id: crypto.randomUUID(), client_id: CLIENT_ID, name, url: `${shop.url}${path}`, currency: 'NPR', market: 'np', target_price: null, last_checked_at: lastCheckedAt, created_at: new Date().toISOString() };
    database.products.push(row);
    return row;
  };
  const hoursAgo = (hours) => new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

  test('refuses to run without a secret configured', async () => {
    const baseUrl = await start({ CRON_SECRET: '' });
    const response = await cron(baseUrl, 'anything');
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error.code, 'CRON_NOT_CONFIGURED');
  });

  test('refuses callers without the right secret', async () => {
    const baseUrl = await start();
    seed('Acer Aspire 7', null);
    for (const secret of [null, 'wrong-secret', `${SECRET}x`]) {
      const response = await cron(baseUrl, secret);
      assert.equal(response.status, 401);
      assert.equal((await response.json()).error.code, 'CRON_UNAUTHORIZED');
    }
    assert.equal(database.points.length, 0, 'nothing was checked');
  });

  test('checks products that are due and skips ones checked recently', async () => {
    const baseUrl = await start();
    const never = seed('Never checked', null);
    const stale = seed('Checked two days ago', hoursAgo(48), '/phone');
    const fresh = seed('Checked an hour ago', hoursAgo(1));

    const response = await cron(baseUrl, SECRET);
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual([data.checked, data.found, data.failed, data.waiting], [2, 2, 0, 0]);
    assert.deepEqual(database.points.map((point) => point.product_id).sort(), [never.id, stale.id].sort());
    assert.equal(database.points.find((point) => point.product_id === stale.id).price, 34999);
    assert.ok(database.products.find((row) => row.id === never.id).last_checked_at);
    assert.equal(database.products.find((row) => row.id === fresh.id).last_checked_at, fresh.last_checked_at);

    const health = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.deepEqual(health.priceTracking, { saved: true, dailyChecks: true });
  });

  test('stops at the per-run cap, longest-waiting products first', async () => {
    const baseUrl = await start({ CRON_MAX_CHECKS: '2' });
    seed('Waited 30 hours', hoursAgo(30));
    const oldest = seed('Waited 90 hours', hoursAgo(90));
    const never = seed('Never checked', null);

    const data = await (await cron(baseUrl, SECRET)).json();

    assert.equal(data.checked, 2);
    assert.deepEqual(database.points.map((point) => point.product_id).sort(), [never.id, oldest.id].sort());
  });

  test('one failing product does not stop the others', async () => {
    const baseUrl = await start({}, {
      prices: {
        check: async (product) => {
          if (product.name === 'Broken') throw new AppError(429, 'AI_RATE_LIMITED', 'limited');
          return { found: true, price: 100, currency: 'NPR', store: 'shop', url: '', method: 'search', confidence: 'low', checkedAt: new Date().toISOString() };
        },
      },
    });
    const broken = seed('Broken', null);
    seed('Fine', null);

    const data = await (await cron(baseUrl, SECRET)).json();

    assert.deepEqual([data.checked, data.failed], [1, 1]);
    assert.equal(database.products.find((row) => row.id === broken.id).last_checked_at, null, 'a failed product is retried next time');
  });

  test('the secret is never treated as a login token', async () => {
    const seen = [];
    const baseUrl = await start({}, {
      auth: { isConfigured: () => true, verifyToken: async (token) => { seen.push(token); return null; } },
    });
    await cron(baseUrl, SECRET);
    assert.deepEqual(seen, []);
  });

  test('without a database there is simply nothing to do', async () => {
    const baseUrl = await startBackend({ CRON_SECRET: SECRET });
    const data = await (await cron(baseUrl, SECRET)).json();
    assert.deepEqual([data.ok, data.configured, data.checked], [true, false, 0]);
  });
});

describe('Logged-in ownership', () => {
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';
  const fakeAuth = {
    isConfigured: () => true,
    verifyToken: async (token) => (token === 'user-a-token' ? USER_A : token === 'user-b-token' ? USER_B : null),
  };
  const as = (token) => ({ Authorization: `Bearer ${token}` });

  async function startWithDatabaseAndAuth() {
    database.reset();
    return startBackend({ SUPABASE_URL: database.url, SUPABASE_SECRET_KEY: MOCK_SECRET_KEY }, { auth: fakeAuth });
  }

  test("a logged-in shopper's history is stored under their account, not the browser ID", async () => {
    const baseUrl = await startWithDatabaseAndAuth();

    const asked = await research(baseUrl, { query: 'Account history request' }, as('user-a-token'));
    assert.equal(asked.status, 200);
    assert.equal((await asked.json()).saved, true);
    assert.equal(database.history[0].client_id, USER_A);

    const mine = await (await fetch(`${baseUrl}/api/history`, { headers: as('user-a-token') })).json();
    assert.equal(mine.items.length, 1);
    assert.equal(mine.items[0].query, 'Account history request');

    const other = await (await fetch(`${baseUrl}/api/history`, { headers: as('user-b-token') })).json();
    assert.deepEqual(other.items, []);
  });

  test("a logged-in shopper's price tracker follows their account", async () => {
    const baseUrl = await startWithDatabaseAndAuth();
    await post(baseUrl, '/api/watchlist', { name: 'Sony WH-1000XM5' }, { ...as('user-a-token'), 'X-Client-Id': CLIENT_ID });

    const mine = await (await fetch(`${baseUrl}/api/watchlist`, { headers: as('user-a-token') })).json();
    const sameBrowserLoggedOut = await (await fetch(`${baseUrl}/api/watchlist`, { headers: { 'X-Client-Id': CLIENT_ID } })).json();
    const other = await (await fetch(`${baseUrl}/api/watchlist`, { headers: as('user-b-token') })).json();

    assert.equal(mine.items.length, 1);
    assert.deepEqual(sameBrowserLoggedOut.items, []);
    assert.deepEqual(other.items, []);
  });

  test('an invalid token falls back to anonymous browser history', async () => {
    const baseUrl = await startWithDatabaseAndAuth();

    const asked = await research(baseUrl, { query: 'Guest history request' }, { ...as('not-a-real-token'), 'X-Client-Id': CLIENT_ID });
    assert.equal(asked.status, 200);

    const guestHistory = await (await fetch(`${baseUrl}/api/history`, { headers: { 'X-Client-Id': CLIENT_ID } })).json();
    assert.equal(guestHistory.items.length, 1);
  });
});

describe('General', () => {
  test('unknown routes return a JSON 404', async () => {
    const baseUrl = await startBackend();
    const response = await fetch(`${baseUrl}/api/nope`);
    assert.equal(response.status, 404);
    assert.equal((await response.json()).error.code, 'NOT_FOUND');
  });

  test('the old StudyMate address is gone', async () => {
    const baseUrl = await startBackend();
    const response = await post(baseUrl, '/api/ask', { question: 'What is photosynthesis?' });
    assert.equal(response.status, 404);
  });

  test('responses carry basic security headers', async () => {
    const baseUrl = await startBackend();
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-powered-by'), null);
  });
});
