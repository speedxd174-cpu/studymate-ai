// Finds current web results for a shopping request, so reports use today's
// prices and models instead of an AI model's old training data.
//
// Search is a bonus: any failure returns an empty list and the report simply
// proceeds without web results (and says so).
//
// Providers, in order:
//   1. Tavily (https://tavily.com) when TAVILY_API_KEY is set — built for AI
//      answers, has a free monthly quota.
//   2. Serper (https://serper.dev) when SERPER_API_KEY is set — Google results
//      as JSON. With Serper, Google Shopping listings (store + price) are
//      added too, which is what makes cross-store price comparison strongest.
//   3. DuckDuckGo Lite HTML search — free, no key needed (may be bot-blocked
//      from some servers; then search simply adds no results).
//
// Every result has the same shape:
//   { title, url, snippet, kind: 'web' | 'shopping', store?, price? }

import { MARKETS } from '../config/markets.js';

function stripTags(html) {
  return html.replace(/<[^>]*>/g, ' ');
}

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => safeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/gi, (_, num) => safeCodePoint(Number(num)));
}

function safeCodePoint(code) {
  try {
    return String.fromCodePoint(code);
  } catch {
    return '';
  }
}

function clean(text) {
  return decodeEntities(stripTags(String(text ?? ''))).replace(/\s+/g, ' ').trim();
}

const isWebUrl = (value) => typeof value === 'string' && /^https?:\/\//i.test(value);

// DuckDuckGo Lite wraps the real address in a redirect link (?uddg=...).
function resultUrl(href) {
  try {
    const url = new URL(href.replace(/&amp;/g, '&'), 'https://lite.duckduckgo.com');
    const target = url.searchParams.get('uddg');
    if (target) {
      try {
        const decoded = decodeURIComponent(target);
        return decoded.startsWith('http') ? decoded : target;
      } catch {
        return target;
      }
    }
    return url.protocol.startsWith('http') ? url.href : '';
  } catch {
    return '';
  }
}

async function searchDuckDuckGo(query, { timeoutMs, maxResults }) {
  const response = await fetch(
    `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`,
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!response.ok) return [];

  const html = await response.text();
  const links = [];
  for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    if (!/result-link/.test(match[1])) continue;
    const href = match[1].match(/href=["']([^"']+)["']/i)?.[1] || '';
    const title = clean(match[2]);
    const url = resultUrl(href);
    if (title && isWebUrl(url)) links.push({ title, url });
    if (links.length >= maxResults) break;
  }

  const snippets = [...html.matchAll(/<td\b[^>]*class=["'][^"']*result-snippet[^"']*["'][^>]*>([\s\S]*?)<\/td>/gi)]
    .map((m) => clean(m[1]));

  return links.map((link, i) => ({ ...link, snippet: snippets[i] || '', kind: 'web' }));
}

async function searchTavily(query, { apiKey, timeoutMs, maxResults }) {
  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: 'basic',
      max_results: maxResults,
      include_answer: false,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) return [];

  const data = await response.json().catch(() => null);
  return (data?.results || [])
    .filter((r) => r?.title && isWebUrl(r?.url))
    .map((r) => ({ title: clean(r.title), url: String(r.url), snippet: clean(r.content), kind: 'web' }));
}

async function searchSerper(query, { apiKey, timeoutMs, maxResults, gl }) {
  const response = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-KEY': apiKey },
    body: JSON.stringify({ q: query, num: maxResults, gl, hl: 'en' }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) return [];

  const data = await response.json().catch(() => null);
  return (data?.organic || [])
    .filter((r) => r?.title && isWebUrl(r?.link))
    .map((r) => ({ title: clean(r.title), url: String(r.link), snippet: clean(r.snippet), kind: 'web' }));
}

// Google Shopping listings through Serper: each has a store name and a price.
async function searchSerperShopping(query, { apiKey, timeoutMs, maxResults, gl }) {
  const response = await fetch('https://google.serper.dev/shopping', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-KEY': apiKey },
    body: JSON.stringify({ q: query, num: maxResults, gl, hl: 'en' }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) return [];

  const data = await response.json().catch(() => null);
  return (data?.shopping || [])
    .filter((r) => r?.title && isWebUrl(r?.link))
    .slice(0, maxResults)
    .map((r) => ({
      title: clean(r.title),
      url: String(r.link),
      snippet: clean([r.delivery, r.rating ? `Rated ${r.rating}${r.ratingCount ? ` (${r.ratingCount} reviews)` : ''}` : ''].filter(Boolean).join('. ')),
      kind: 'shopping',
      store: clean(r.source),
      price: clean(r.price),
    }));
}

export function createSearchService(settings = {}) {
  const {
    enabled = false,
    tavilyApiKey = '',
    serperApiKey = '',
    timeoutMs = 8000,
    maxResults = 5,
  } = settings;

  const provider = tavilyApiKey ? 'tavily' : serperApiKey ? 'serper' : 'duckduckgo';

  async function one(query, gl) {
    try {
      if (tavilyApiKey) return await searchTavily(query, { apiKey: tavilyApiKey, timeoutMs, maxResults });
      if (serperApiKey) return await searchSerper(query, { apiKey: serperApiKey, timeoutMs, maxResults, gl });
      return await searchDuckDuckGo(query, { timeoutMs, maxResults });
    } catch (error) {
      // Never fail the shopper's request because search failed.
      console.error(`[search] Web search failed, carrying on without it (${error.cause?.code || error.name || 'error'}).`);
      return [];
    }
  }

  async function shopping(query, gl) {
    if (!serperApiKey || !query) return [];
    try {
      return await searchSerperShopping(query, { apiKey: serperApiKey, timeoutMs, maxResults, gl });
    } catch (error) {
      console.error(`[search] Shopping search failed, carrying on without it (${error.cause?.code || error.name || 'error'}).`);
      return [];
    }
  }

  // Runs several searches at once and merges them into one de-duplicated
  // list, taking results from each search in turn so no single search
  // crowds out the others.
  //   queries        web searches to run (at most 4 are used)
  //   shoppingQuery  optional product name for store listings with prices
  //   market         a key of MARKETS, used to prefer that country's stores
  //   limit          the most results to return
  async function collect({ queries = [], shoppingQuery = '', market = 'global', limit = 12 } = {}) {
    if (!enabled) return [];
    const gl = MARKETS[market]?.gl || 'us';
    const wanted = [...new Set(queries.map((q) => String(q || '').trim()).filter(Boolean))].slice(0, 4);

    const [storeListings, ...lists] = await Promise.all([
      shopping(shoppingQuery, gl),
      ...wanted.map((query) => one(query, gl)),
    ]);

    return mergeResults([storeListings, ...lists], limit);
  }

  return {
    collect,
    isEnabled: () => Boolean(enabled),
    getProvider: () => provider,
    hasShopping: () => Boolean(enabled && serperApiKey),
  };
}

// Round-robin merge with de-duplication by address.
export function mergeResults(lists, limit = 12) {
  const merged = [];
  const seen = new Set();
  const longest = Math.max(0, ...lists.map((list) => list.length));

  for (let index = 0; index < longest && merged.length < limit; index += 1) {
    for (const list of lists) {
      const result = list[index];
      if (!result || merged.length >= limit) continue;
      const key = result.url.split('#')[0].replace(/\/+$/, '');
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(result);
    }
  }
  return merged;
}
