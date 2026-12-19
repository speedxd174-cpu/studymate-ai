// GET /api/health
// A quick way to check that the backend is running and what is switched on.
// It reports only yes/no facts. It never reveals a key.

export function createHealthController({ config, ai, history, watchlist, search, listing, gemini, groq, cloudflare, sambanova, cerebras, edenai, pollinations }) {
  const provider = (service) => ({
    configured: service?.isConfigured() ?? false,
    model: service?.getModel() ?? null,
  });

  return function health(req, res) {
    res.json({
      ok: true,
      status: 'ok',
      service: 'shopmate-backend',
      time: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      ai: provider(ai),
      history: {
        configured: history.isConfigured(),
      },
      // Saved price tracking needs the database; the daily automatic check
      // also needs CRON_SECRET.
      priceTracking: {
        saved: watchlist.isConfigured(),
        dailyChecks: Boolean(watchlist.isConfigured() && config.cronSecret),
      },
      webSearch: {
        configured: Boolean(search?.isEnabled?.() ?? config.search?.enabled),
        provider: config.search?.tavilyApiKey ? 'tavily' : config.search?.serperApiKey ? 'serper' : 'duckduckgo',
        storeListings: Boolean(search?.hasShopping?.()),
      },
      listingCheck: {
        readsPages: Boolean(listing?.canReadPages?.()),
      },
      gemini: provider(gemini),
      groq: provider(groq),
      cloudflare: provider(cloudflare),
      sambanova: provider(sambanova),
      cerebras: provider(cerebras),
      edenai: provider(edenai),
      pollinations: provider(pollinations),
      limits: {
        maxQueryLength: config.maxQueryLength,
      },
    });
  };
}
