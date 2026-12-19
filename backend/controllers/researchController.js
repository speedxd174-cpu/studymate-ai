// POST /api/research
// Takes a validated shopping request, gathers current web results, asks the
// AI to write a research report, saves it to history when the database is
// switched on, and returns it.
//
// Three modes share this endpoint:
//   recommend     "Best laptop for programming under Rs. 80,000"
//   compare       "MacBook Air M3 vs Dell XPS 13"
//   alternatives  "Something better than the Redmi Note 13"

import { CURRENCIES, MARKETS } from '../config/markets.js';
import { buildResearchMessages } from '../config/prompts.js';

// The web searches worth running for each kind of request.
export function buildSearchPlan({ mode, query, products, market, budget, currency }) {
  const place = market !== 'global' ? ` ${MARKETS[market].label}` : '';
  const year = new Date().getFullYear();

  if (mode === 'compare') {
    return {
      queries: [products.join(' vs '), ...products.slice(0, 3).map((name) => `${name} price${place}`)],
      shoppingQuery: products[0],
    };
  }

  if (mode === 'alternatives') {
    return {
      queries: [`best alternatives to ${query} ${year}`, `${query} vs competitors`, `${query} price${place}`],
      shoppingQuery: query,
    };
  }

  // If the budget was typed into the budget box rather than the sentence,
  // add it to the search so results are in the right price range.
  const limit = budget && !/\d/.test(query) ? ` under ${budget}${currency && CURRENCIES[currency] ? ` ${currency}` : ''}` : '';
  return {
    queries: [`${query}${limit}${place}`, `${query}${limit} ${year} review`, `${query} price${place}`],
    shoppingQuery: `${query}${limit}`,
  };
}

// What the website needs to list a source: never the raw search text.
export const toSource = ({ title, url, store, price, kind }) => ({ title, url, store: store || '', price: price || '', kind: kind || 'web' });

export function createResearchController({ config, chain, history, search }) {
  return async function research(req, res) {
    const { mode, query, products, budget, currency, market, priority, provider, model } = req.validated;
    const deadline = Date.now() + config.requestBudgetMs;

    // Fresh web results first, so the report uses today's prices and models,
    // not the AI's memory. Search failing must never block the report: it
    // just means the report says it had no live results.
    let results = [];
    if (search) {
      try {
        results = await search.collect({ ...buildSearchPlan(req.validated), market, limit: 12 });
      } catch {
        results = [];
      }
    }

    const result = await chain.run(
      {
        deadline,
        messages: buildResearchMessages({
          mode, query, products, budget, currency, market, priority, results,
          today: new Date().toISOString().slice(0, 10),
        }),
      },
      { provider, model },
    );

    const sources = results.map(toSource);

    // Saving is a bonus. If it fails, the shopper still gets their report.
    // Logged-in shoppers' history is owned by their account ID; guests keep
    // using their anonymous browser ID.
    const ownerId = req.effectiveClientId || req.clientId;
    let saved = null;
    if (history.isConfigured() && ownerId) {
      try {
        saved = await history.save({
          clientId: ownerId,
          mode,
          query,
          report: result.text,
          model: result.model,
          meta: { market, currency: currency || null, budget: budget || null, sources },
        });
      } catch (error) {
        console.error(`[history] Could not save this report: ${error.hint || error.message}`);
      }
    }

    res.json({
      ok: true,
      id: saved?.id ?? null,
      mode,
      query,
      report: result.text,
      sources,
      searched: results.length > 0,
      provider: result.provider,
      model: result.model,
      truncated: result.truncated,
      saved: Boolean(saved),
      createdAt: saved?.createdAt ?? new Date().toISOString(),
    });
  };
}
