// Finds the CURRENT price of one product. Used by the price tracker.
//
// Two ways, most reliable first:
//
//   1. "page"   The shopper gave us the product's page. We open it and read
//               the price the store itself publishes in its structured data.
//               Exact, and needs no AI.
//   2. "search" No page, or the page would not give up its price. We search
//               the web for the product's price and ask the AI to read one
//               price out of the results. The reply must point at a real
//               search result, which is how we know the AI did not make the
//               number up. This is an estimate and is labelled as one.
//
// A reading looks like:
//   { found: true, price, currency, store, url, method, confidence, note, checkedAt }
//   { found: false, reason, note, checkedAt }

import { CURRENCIES, MARKETS, isCurrency } from '../config/markets.js';
import { buildPriceMessages } from '../config/prompts.js';
import { parsePrice } from '../utils/productPage.js';
import { splitHost } from '../utils/listingSignals.js';

const CONFIDENCE = new Set(['high', 'medium', 'low']);

const storeFromUrl = (address) => {
  try {
    return splitHost(new URL(address).hostname).registrable;
  } catch {
    return '';
  }
};

// Pulls the JSON object out of the AI's reply (models sometimes wrap it in
// a code block or add a sentence around it).
export function readJsonReply(text) {
  const content = String(text || '');
  const start = content.indexOf('{');
  const end = content.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const value = JSON.parse(content.slice(start, end + 1));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

// Is this price actually written in the search result the AI pointed at?
// Compares against every number in the result's title, snippet and price.
export function sourceMentionsPrice(source, price) {
  const text = [source.title, source.snippet, source.price].filter(Boolean).join(' ');
  const tolerance = Math.max(1, price * 0.005);
  for (const [token] of text.matchAll(/\d[\d,.]*/g)) {
    const value = parsePrice(token);
    if (value && Math.abs(value - price) <= tolerance) return true;
  }
  return false;
}

// Checks the AI's answer against the search results it was given. Anything
// that does not hold up becomes "not found" rather than a wrong price.
export function validatePriceReply(reply, { results, currency }) {
  const note = typeof reply?.note === 'string' ? reply.note.trim().slice(0, 160) : '';
  const notFound = (reason) => ({ found: false, reason, note });

  if (!reply || reply.found !== true) return notFound('no_price_in_results');

  const price = parsePrice(typeof reply.price === 'string' ? reply.price : Number(reply.price), { machine: true });
  if (!price) return notFound('no_price_in_results');

  // The price must come from one of the results we supplied.
  const index = Number.parseInt(reply.source, 10);
  const source = Number.isInteger(index) ? results[index - 1] : null;
  if (!source || !sourceMentionsPrice(source, price)) return notFound('unsupported_price');

  const replyCurrency = typeof reply.currency === 'string' ? reply.currency.trim().toUpperCase() : '';
  if (currency && replyCurrency && replyCurrency !== currency) return notFound('different_currency');
  const finalCurrency = currency || (isCurrency(replyCurrency) ? replyCurrency : '');
  if (!finalCurrency) return notFound('unknown_currency');

  return {
    found: true,
    price,
    currency: finalCurrency,
    store: (typeof reply.store === 'string' && reply.store.trim().slice(0, 80)) || source.store || storeFromUrl(source.url),
    url: source.url,
    method: 'search',
    confidence: CONFIDENCE.has(reply.confidence) ? reply.confidence : 'low',
    note,
  };
}

export function createPriceService({ search, chain, listing }) {
  // product: { name, url?, currency?, market? }
  // options: { timeoutMs } lets background checks give up on the AI sooner;
  //          { deadline } is when the whole request must be done.
  async function check({ name, url, currency, market = 'global' }, { timeoutMs, deadline } = {}) {
    const checkedAt = new Date().toISOString();

    // 1. The store's own page.
    if (url && listing) {
      const page = await listing.readPage(url);
      if (page.fetched && page.facts?.price) {
        return {
          found: true,
          price: page.facts.price,
          // The page's currency is the truth for a page price. Without one,
          // assume the currency the shopper chose for this product.
          currency: page.facts.currency || currency || '',
          store: storeFromUrl(page.finalUrl || url),
          url: page.finalUrl || url,
          method: 'page',
          confidence: 'high',
          note: page.facts.name || page.facts.title || '',
          checkedAt,
        };
      }
    }

    // 2. Web search, read by the AI.
    const place = MARKETS[market] && market !== 'global' ? ` ${MARKETS[market].label}` : '';
    const symbol = currency && CURRENCIES[currency] ? ` ${currency}` : '';
    let results = [];
    try {
      results = await search.collect({
        queries: [`${name} price${place}${symbol}`, `buy ${name}${place}`],
        shoppingQuery: name,
        market,
        limit: 10,
      });
    } catch {
      results = [];
    }

    if (results.length === 0) {
      return { found: false, reason: 'no_results', note: '', checkedAt };
    }

    const reply = await chain.run({
      messages: buildPriceMessages({ name, currency, market, results, today: checkedAt.slice(0, 10) }),
      maxTokens: 600,
      temperature: 0,
      timeoutMs,
      deadline,
    });

    return { ...validatePriceReply(readJsonReply(reply.text), { results, currency }), checkedAt };
  }

  return { check };
}

// A sentence for the shopper explaining a reading that found no price.
export function explainNotFound(reason) {
  switch (reason) {
    case 'no_results':
      return "Live web search isn't available right now, so no current price could be found. Add the product's page address for an exact price.";
    case 'different_currency':
      return 'Prices were found, but not in the currency you chose for this product.';
    case 'unsupported_price':
    case 'unknown_currency':
    case 'no_price_in_results':
    default:
      return "No trustworthy price turned up in today's search results. Try again later, or add the product's page address for an exact price.";
  }
}
