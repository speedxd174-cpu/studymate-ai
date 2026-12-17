// Finds current web results for a question, so answers can include fresh
// facts (latest news, dates, recent events) that a model's training data
// does not know. Search is a bonus: any failure returns an empty string and
// the answer simply proceeds without web results (study questions still work).
//
// Providers, in order:
//   1. Tavily (https://tavily.com) when TAVILY_API_KEY is set — built for AI
//      answers, has a free monthly quota.
//   2. Serper (https://serper.dev) when SERPER_API_KEY is set — Google results
//      as JSON, free trial quota.
//   3. DuckDuckGo Lite HTML search — free, no key needed (may be bot-blocked
//      from some servers; then search simply adds no context).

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
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/gi, (_, num) => String.fromCodePoint(Number(num)));
}

function clean(text) {
  return decodeEntities(stripTags(text)).replace(/\s+/g, ' ').trim();
}

function formatResults(results) {
  return results
    .map((r, i) => `[${i + 1}] ${r.title}\nURL: ${r.url}\n${r.snippet.slice(0, 400)}`)
    .join('\n\n');
}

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

async function searchDuckDuckGo(question, { timeoutMs, maxResults }) {
  const response = await fetch(
    `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(question)}`,
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  if (!response.ok) return '';

  const html = await response.text();
  const links = [];
  for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    if (!/result-link/.test(match[1])) continue;
    const href = match[1].match(/href=["']([^"']+)["']/i)?.[1] || '';
    const title = clean(match[2]);
    const url = resultUrl(href);
    if (title && url) links.push({ title, url });
    if (links.length >= maxResults) break;
  }

  const snippets = [...html.matchAll(/<td\b[^>]*class=["'][^"']*result-snippet[^"']*["'][^>]*>([\s\S]*?)<\/td>/gi)]
    .map((m) => clean(m[1]));

  return formatResults(links.map((link, i) => ({ ...link, snippet: snippets[i] || '' })));
}

async function searchTavily(question, { apiKey, timeoutMs, maxResults }) {
  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query: question,
      search_depth: 'basic',
      max_results: maxResults,
      include_answer: false,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) return '';

  const data = await response.json().catch(() => null);
  const results = (data?.results || [])
    .filter((r) => r?.title && r?.url)
    .map((r) => ({ title: clean(String(r.title)), url: String(r.url), snippet: clean(String(r.content || '')) }));
  return formatResults(results);
}

async function searchSerper(question, { apiKey, timeoutMs, maxResults }) {
  const response = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-KEY': apiKey },
    body: JSON.stringify({ q: question, num: maxResults, gl: 'us', hl: 'en' }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) return '';

  const data = await response.json().catch(() => null);
  const results = (data?.organic || [])
    .filter((r) => r?.title && r?.link)
    .map((r) => ({ title: clean(String(r.title)), url: String(r.link), snippet: clean(String(r.snippet || '')) }));
  return formatResults(results);
}

export function createSearchService(settings = {}) {
  const {
    enabled = false,
    tavilyApiKey = '',
    serperApiKey = '',
    timeoutMs = 8000,
    maxResults = 5,
  } = settings;

  async function search(question) {
    if (!enabled || !question) return '';
    try {
      const text = tavilyApiKey
        ? await searchTavily(question, { apiKey: tavilyApiKey, timeoutMs, maxResults })
        : serperApiKey
          ? await searchSerper(question, { apiKey: serperApiKey, timeoutMs, maxResults })
          : await searchDuckDuckGo(question, { timeoutMs, maxResults });
      return text || '';
    } catch (error) {
      // Never fail the student's question because search failed.
      console.error(`[search] Web search failed, answering without it (${error.cause?.code || error.name || 'error'}).`);
      return '';
    }
  }

  return { search, isEnabled: () => Boolean(enabled) };
}
