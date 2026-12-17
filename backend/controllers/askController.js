// POST /api/ask
// Takes a validated question, gets an explanation from the AI model, saves it
// to history when the database is switched on, and returns it.

export function createAskController({ ai, history }) {
  return async function ask(req, res) {
    const { question, level } = req.validated;

    const result = await ai.explain({ question, level });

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
