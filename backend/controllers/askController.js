// POST /api/ask
// Takes a validated question, gets an explanation from the AI model, saves it
// to history when the database is switched on, and returns it.

export function createAskController({ ai, history, search }) {
  return async function ask(req, res) {
    const { question, level } = req.validated;

    // Fresh web results first, so current questions (latest news, dates,
    // recent events) are answered from today's information, not memory.
    // Search failing must never block the answer — it just adds no context.
    let searchContext = '';
    if (search) {
      try {
        searchContext = await search.search(question);
      } catch {
        searchContext = '';
      }
    }

    const result = await ai.explain({ question, level, searchContext });

    // Saving is a bonus. If it fails, the student still gets their answer.
    let saved = null;
    if (history.isConfigured() && req.clientId) {
      try {
        saved = await history.save({
          clientId: req.clientId,
          question,
          answer: result.answer,
          model: result.model,
        });
      } catch (error) {
        console.error(`[history] Could not save this question: ${error.hint || error.message}`);
      }
    }

    res.json({
      ok: true,
      id: saved?.id ?? null,
      question,
      answer: result.answer,
      model: result.model,
      truncated: result.truncated,
      saved: Boolean(saved),
      createdAt: saved?.createdAt ?? new Date().toISOString(),
    });
  };
}
