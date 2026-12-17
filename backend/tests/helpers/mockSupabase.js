// TEST HELPER ONLY.
// A tiny stand-in for Supabase's database API that runs on this computer
// during "npm test". It keeps rows in memory and understands just the few
// requests our history service makes (insert, list, delete). It lets the tests
// check the history rules, such as "one browser cannot see another browser's
// questions", without a real database. The real app never uses this file.

import http from 'node:http';
import { randomUUID } from 'node:crypto';

export const MOCK_SECRET_KEY = 'test-secret-key';

export function startMockSupabase() {
  const rows = [];
  const state = { failNextInsert: false };
  let clock = Date.parse('2026-01-01T00:00:00Z');

  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      const send = (status, payload) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(payload === undefined ? '' : JSON.stringify(payload));
      };

      const url = new URL(req.url, 'http://localhost');
      if (url.pathname !== '/rest/v1/questions') {
        return send(404, { message: `relation "${url.pathname}" does not exist`, code: '42P01' });
      }
      if (req.headers.apikey !== MOCK_SECRET_KEY) {
        return send(401, { message: 'Invalid API key' });
      }

      // Filters look like:  ?client_id=eq.<uuid>&id=eq.<uuid>
      const filters = [];
      for (const [name, value] of url.searchParams) {
        if (value.startsWith('eq.')) filters.push([name, value.slice(3)]);
      }
      const matches = (row) => filters.every(([name, value]) => String(row[name]) === value);
      const columns = (url.searchParams.get('select') || '*').split(',');
      const pick = (row) => (columns[0] === '*' ? row : Object.fromEntries(columns.map((c) => [c, row[c]])));

      if (req.method === 'POST') {
        if (state.failNextInsert) {
          state.failNextInsert = false;
          return send(500, { message: 'simulated database failure', code: 'XX000' });
        }
        const body = JSON.parse(raw);
        clock += 1000;
        const row = { id: randomUUID(), created_at: new Date(clock).toISOString(), ...body };
        rows.push(row);
        return send(201, pick(row));
      }

      if (req.method === 'GET') {
        const limit = Number(url.searchParams.get('limit')) || 1000;
        const found = rows
          .filter(matches)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .slice(0, limit);
        return send(200, found.map(pick));
      }

      if (req.method === 'DELETE') {
        if (filters.length === 0) return send(400, { message: 'DELETE requires a WHERE clause' });
        const removed = rows.filter(matches);
        for (const row of removed) rows.splice(rows.indexOf(row), 1);
        return send(200, removed.map(pick));
      }

      return send(405, { message: 'Method not allowed' });
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        url: `http://127.0.0.1:${server.address().port}`,
        rows,
        failNextInsert: () => { state.failNextInsert = true; },
        close: () => new Promise((done) => {
          server.closeAllConnections();
          server.close(done);
        }),
      });
    });
  });
}
