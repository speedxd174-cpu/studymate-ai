// POST /api/listing-check
// "Is this listing suspicious?" The shopper gives a listing's web address,
// its pasted details, or both. We collect evidence with plain rules first
// (see services/listingService.js), then ask the AI to weigh it up.
//
// The reply always shows the automatic findings separately from the AI's
// opinion, so the shopper can see what is a checked fact and what is a
// judgement. If the AI is unavailable (busy, out of quota, not connected),
// the automatic findings are still returned on their own.

import { AppError } from '../utils/AppError.js';
import { MARKETS } from '../config/markets.js';
import { buildListingMessages } from '../config/prompts.js';
import { stricterRisk } from '../utils/listingSignals.js';
import { toSource } from './researchController.js';

// The AI is asked to start its reply with "RISK: HIGH" (or LOW / MEDIUM /
// UNKNOWN). This reads that line and removes it from the report text.
export function readRiskLine(text) {
  const content = String(text || '');
  const match = /^[ \t>*_#-]*RISK\s*(?:LEVEL)?\s*[:-]\s*\**\s*(LOW|MEDIUM|HIGH|UNKNOWN)\b.*$/im.exec(content);
  if (!match) return { risk: 'unknown', report: content.trim() };
  const report = `${content.slice(0, match.index)}${content.slice(match.index + match[0].length)}`.trim();
  return { risk: match[1].toLowerCase(), report };
}

export function createListingController({ config, chain, history, search, listing }) {
  return async function listingCheck(req, res) {
    const { url, details, market, currency, provider, model } = req.validated;
    const deadline = Date.now() + config.requestBudgetMs;

    const inspection = await listing.inspect({ url, details });
    const facts = inspection.page.facts || {};

    // What is being sold, as best we can tell, to look up its usual price.
    const productName = (facts.name || facts.title || (details || '').split('\n')[0] || '').slice(0, 120).trim();
    const place = market !== 'global' ? ` ${MARKETS[market].label}` : '';
    const queries = [];
    if (inspection.registrable && inspection.registrable.includes('.')) {
      queries.push(`${inspection.registrable} reviews`, `is ${inspection.registrable} legit or scam`);
    }
    if (productName) queries.push(`${productName} price${place}`);

    let results = [];
    if (search && queries.length > 0) {
      try {
        results = await search.collect({ queries, shoppingQuery: productName, market, limit: 10 });
      } catch {
        results = [];
      }
    }

    // The automatic findings do not depend on the AI, so an AI outage must
    // not throw them away. Only a mistake in the request itself (HTTP 400,
    // e.g. an unknown model) is still reported as an error.
    let result = null;
    let aiProblem = null;
    try {
      result = await chain.run(
        {
          deadline,
          messages: buildListingMessages({
            url, details, inspection, results, market, currency,
            today: new Date().toISOString().slice(0, 10),
          }),
        },
        { provider, model },
      );
    } catch (error) {
      if (!(error instanceof AppError) || error.status === 400) throw error;
      aiProblem = error;
    }

    const { risk: aiRisk, report } = result ? readRiskLine(result.text) : { risk: 'unknown', report: null };
    const risk = {
      // The level shown on the badge: the stricter of the two views.
      overall: stricterRisk(aiRisk, inspection.automaticRisk),
      ai: result ? aiRisk : null,
      automatic: inspection.automaticRisk,
    };

    const page = {
      read: inspection.page.fetched,
      title: facts.title || '',
      name: facts.name || '',
      price: facts.price ?? null,
      currency: facts.currency || '',
      seller: facts.seller || '',
    };
    const sources = results.map(toSource);
    const query = url || (details || '').slice(0, 200);

    // Only a complete check (with its written assessment) goes into history.
    const ownerId = req.effectiveClientId || req.clientId;
    let saved = null;
    if (result && history.isConfigured() && ownerId) {
      try {
        saved = await history.save({
          clientId: ownerId,
          mode: 'listing',
          query,
          report,
          model: result.model,
          meta: { risk, signals: inspection.signals, page, sources, host: inspection.registrable },
        });
      } catch (error) {
        console.error(`[history] Could not save this listing check: ${error.hint || error.message}`);
      }
    }

    res.json({
      ok: true,
      id: saved?.id ?? null,
      mode: 'listing',
      query,
      url: url || null,
      host: inspection.registrable,
      risk,
      signals: inspection.signals,
      page,
      websiteRegisteredOn: inspection.domain?.registeredOn ?? null,
      report,
      // Set when the AI could not write its assessment; the automatic
      // findings above still stand.
      assessmentError: aiProblem ? { code: aiProblem.code, message: aiProblem.message } : null,
      sources,
      searched: results.length > 0,
      provider: result?.provider ?? null,
      model: result?.model ?? null,
      truncated: Boolean(result?.truncated),
      saved: Boolean(saved),
      createdAt: saved?.createdAt ?? new Date().toISOString(),
    });
  };
}
