// TEST HELPER ONLY.
// A tiny stand-in for Supabase's database API that runs on this computer
// during "npm test". It keeps rows in memory and understands just the few
// requests our services make (insert, list, update, delete) on the three
// ShopMate tables. It lets the tests check the ownership rules, such as "one
// shopper cannot see another shopper's watchlist", without a real database.
// The real app never uses this file.

import http from 'node:http';
import { randomUUID } from 'node:crypto';

export const MOCK_SECRET_KEY = 'test-secret-key';

// Each table and the column that holds a row's own timestamp.
const TABLES = {
  research_history: 'created_at',
  tracked_products: 'created_at',
  price_points: 'checked_at',
};

export function startMockSupabase() {
  const tables = Object.fromEntries(Object.keys(TABLES).map((name) => [name, []]));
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
      const table = url.pathname.replace('/rest/v1/', '');
      const rows = tables[table];
      if (!url.pathname.startsWith('/rest/v1/') || !rows) {
        return send(404, { message: `relation "${url.pathname}" does not exist`, code: '42P01' });
      }
      if (req.headers.apikey !== MOCK_SECRET_KEY) {
        return send(401, { message: 'Invalid API key' });
      }

      // Filters look like:  ?client_id=eq.<uuid>   or   ?product_id=in.(a,b)
      const filters = [];
      for (const [name, value] of url.searchParams) {
        if (value.startsWith('eq.')) filters.push((row) => String(row[name]) === value.slice(3));
        else if (value.startsWith('in.(')) {
          const wanted = value.slice(4, -1).split(',').map((item) => item.replace(/^"|"$/g, ''));
          filters.push((row) => wanted.includes(String(row[name])));
        }
      }
      const matches = (row) => filters.every((filter) => filter(row));
      const columns = (url.searchParams.get('select') || '*').split(',').map((column) => column.trim());
      const pick = (row) => (columns[0] === '*' ? row : Object.fromEntries(columns.map((c) => [c, row[c] ?? null])));

      if (req.method === 'POST') {
        if (state.failNextInsert) {
          state.failNextInsert = false;
          return send(500, { message: 'simulated database failure', code: 'XX000' });
        }
        const body = JSON.parse(raw);
        clock += 1000;
        const row = { id: randomUUID(), [TABLES[table]]: new Date(clock).toISOString(), ...body };
        rows.push(row);
        return send(201, pick(row));
      }

      if (req.method === 'GET') {
        // order=created_at.desc   or   order=last_checked_at.asc.nullsfirst
        const [column, direction = 'asc', nulls] = (url.searchParams.get('order') || '').split('.');
        const limit = Number(url.searchParams.get('limit')) || 1000;
        const found = rows.filter(matches);
        if (column) {
          const sign = direction === 'desc' ? -1 : 1;
          const nullsFirst = nulls ? nulls === 'nullsfirst' : direction === 'desc';
          found.sort((a, b) => {
            const left = a[column] ?? null;
            const right = b[column] ?? null;
            if (left === null && right === null) return 0;
            if (left === null) return nullsFirst ? -1 : 1;
            if (right === null) return nullsFirst ? 1 : -1;
            return sign * String(left).localeCompare(String(right));
          });
        }
        return send(200, found.slice(0, limit).map(pick));
      }

      if (req.method === 'PATCH') {
        if (filters.length === 0) return send(400, { message: 'UPDATE requires a WHERE clause' });
        const changes = JSON.parse(raw);
        const updated = rows.filter(matches);
        for (const row of updated) Object.assign(row, changes);
        return send(200, updated.map(pick));
      }

      if (req.method === 'DELETE') {
        if (filters.length === 0) return send(400, { message: 'DELETE requires a WHERE clause' });
        const removed = rows.filter(matches);
        for (const row of removed) rows.splice(rows.indexOf(row), 1);
        // The real database deletes a product's price readings with it
        // ("on delete cascade" in schema.sql). Do the same here.
        if (table === 'tracked_products') {
          const gone = new Set(removed.map((row) => row.id));
          tables.price_points = tables.price_points.filter((point) => !gone.has(point.product_id));
        }
        return send(200, removed.map(pick));
      }

      return send(405, { message: 'Method not allowed' });
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        url: `http://127.0.0.1:${server.address().port}`,
        // Live views of the stored rows, for assertions.
        get history() { return tables.research_history; },
        get products() { return tables.tracked_products; },
        get points() { return tables.price_points; },
        reset: () => { for (const name of Object.keys(tables)) tables[name] = []; },
        failNextInsert: () => { state.failNextInsert = true; },
        close: () => new Promise((done) => {
          server.closeAllConnections();
          server.close(done);
        }),
      });
    });
  });
}
