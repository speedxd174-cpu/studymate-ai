// GET /api/health
// A quick way to check that the backend is running and what is switched on.
// It reports only yes/no facts. It never reveals a key.

export function createHealthController({ config, ai, history, gemini, groq, cloudflare, sambanova, cerebras, edenai, pollinations }) {
  return function health(req, res) {
    res.json({
      ok: true,
      status: 'ok',
      service: 'studymate-backend',
      time: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      ai: {
        configured: ai.isConfigured(),
        model: ai.getModel(),
      },
      history: {
        configured: history.isConfigured(),
      },
      webSearch: {
        configured: Boolean(config.search?.enabled),
        provider: config.search?.tavilyApiKey ? 'tavily' : config.search?.serperApiKey ? 'serper' : 'duckduckgo',
      },
      gemini: {
        configured: gemini?.isConfigured() ?? false,
        model: gemini?.getModel() ?? null,
      },
      groq: {
        configured: groq?.isConfigured() ?? false,
        model: groq?.getModel() ?? null,
      },
      cloudflare: {
        configured: cloudflare?.isConfigured() ?? false,
        model: cloudflare?.getModel() ?? null,
      },
      sambanova: {
        configured: sambanova?.isConfigured() ?? false,
        model: sambanova?.getModel() ?? null,
      },
      cerebras: {
        configured: cerebras?.isConfigured() ?? false,
        model: cerebras?.getModel() ?? null,
      },
      edenai: {
        configured: edenai?.isConfigured() ?? false,
        model: edenai?.getModel() ?? null,
      },
      pollinations: {
        configured: pollinations?.isConfigured() ?? false,
        model: pollinations?.getModel() ?? null,
      },
      limits: {
        maxQuestionLength: config.maxQuestionLength,
      },
    });
  };
}
