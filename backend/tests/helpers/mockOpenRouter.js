// TEST HELPER ONLY.
// A tiny stand-in for OpenRouter that runs on this computer during "npm test".
// It lets the tests check how the backend reacts to each kind of reply
// (success, wrong key, missing model, rate limit, slow model, ...) without
// using your real key or your daily quota. The real app never uses this file.

import http from 'node:http';

export const MOCK_KEY = 'test-key';
export const MOCK_REPORT = '# Best programming laptops under Rs. 80,000\n\n## Quick Verdict\n\nThe Acer Aspire 7 is the best pick for most programmers [1].';

const json = (res, status, payload, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(JSON.stringify(payload));
};

const errorBody = (code, message) => ({ error: { code, message } });

const success = (model, content, finishReason = 'stop') => ({
  id: 'gen-test',
  model,
  choices: [{ finish_reason: finishReason, message: { role: 'assistant', content } }],
});

export function startMockOpenRouter() {
  const requests = [];
  // Replies queued by a test for the model "mock/scripted", used in order.
  const scripted = [];

  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      let body = {};
      try { body = JSON.parse(raw); } catch { /* ignore */ }
      requests.push({ method: req.method, url: req.url, headers: req.headers, body });

      if (req.headers.authorization !== `Bearer ${MOCK_KEY}`) {
        return json(res, 401, errorBody(401, 'No auth credentials found'));
      }

      switch (body.model) {
        case 'mock/ok':
          return json(res, 200, success('mock/ok', MOCK_REPORT));
        case 'mock/scripted':
          return json(res, 200, success('mock/scripted', scripted.length > 0 ? scripted.shift() : MOCK_REPORT));
        case 'mock/router':
          // A router replies with the name of the model that really answered.
          return json(res, 200, success('mock/chosen-model:free', MOCK_REPORT));
        case 'mock/thinking':
          return json(res, 200, success('mock/thinking', `<think>private notes</think>\n\n${MOCK_REPORT}`));
        case 'mock/no-credits':
          return json(res, 402, errorBody(402, 'Insufficient credits'));
        case 'mock/blocked':
          return json(res, 403, errorBody(403, 'Input flagged by moderation'));
        case 'mock/missing':
          return json(res, 404, errorBody(404, 'No endpoints found for mock/missing.'));
        case 'mock/invalid-id':
          return json(res, 400, errorBody(400, 'mock/invalid-id is not a valid model ID'));
        case 'mock/rate-limited':
          return json(res, 429, errorBody(429, 'Rate limit exceeded: free-models-per-day'), { 'Retry-After': '30' });
        case 'mock/down':
          return json(res, 503, errorBody(503, 'No available providers'));
        case 'mock/error-in-200':
          return json(res, 200, errorBody(502, 'Provider returned error'));
        case 'mock/empty':
          return json(res, 200, success('mock/empty', ''));
        case 'mock/not-json':
          res.writeHead(200, { 'Content-Type': 'text/html' });
          return res.end('<html>gateway hiccup</html>');
        case 'mock/slow':
          // Answers far too late; the backend should give up first.
          return setTimeout(() => json(res, 200, success('mock/slow', MOCK_REPORT)), 5000).unref();
        default:
          return json(res, 400, errorBody(400, `${body.model} is not a valid model ID`));
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        baseUrl: `http://127.0.0.1:${server.address().port}/api/v1`,
        requests,
        // Queue what "mock/scripted" says next.
        script: (...replies) => { scripted.push(...replies); },
        close: () => new Promise((done) => {
          server.closeAllConnections();
          server.close(done);
        }),
      });
    });
  });
}
