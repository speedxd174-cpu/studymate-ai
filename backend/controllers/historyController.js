// History routes. Every action is limited to the browser that made the request
// (see middleware/clientId.js).

import { AppError } from '../utils/AppError.js';
import { isUuid } from '../middleware/clientId.js';

export function createHistoryController({ history }) {
  return {
    // GET /api/history
    async list(req, res) {
      if (!history.isConfigured()) {
        // Not an error: the app works without a database, it just has no history.
        return res.json({ ok: true, configured: false, items: [] });
      }
      const items = await history.list(req.clientId);
      res.json({ ok: true, configured: true, items });
    },

    // DELETE /api/history/:id
    async remove(req, res) {
      if (!isUuid(req.params.id)) {
        throw new AppError(400, 'INVALID_ID', 'That history item does not exist.');
      }
      const deleted = await history.remove(req.clientId, req.params.id);
      if (deleted === 0) {
        throw new AppError(404, 'HISTORY_ITEM_NOT_FOUND', 'That history item does not exist.');
      }
      res.json({ ok: true, deleted });
    },

    // DELETE /api/history
    async clear(req, res) {
      const deleted = await history.clear(req.clientId);
      res.json({ ok: true, deleted });
    },
  };
}
