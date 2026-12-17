// GET /api/health
// A quick way to check that the backend is running and what is switched on.
// It reports only yes/no facts. It never reveals a key.

export function createHealthController({ config, ai, history }) {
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
      limits: {
        maxQuestionLength: config.maxQuestionLength,
      },
    });
  };
}
