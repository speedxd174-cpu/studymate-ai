// GET /api/models
// The verified models a student can pick, for providers that are actually
// connected on this server. Unconfigured providers are never listed, so the
// picker can never offer a model that would fail for a missing key.

import { listSelectableModels } from '../config/modelCatalogue.js';

export function createModelsController({ config }) {
  return function models(req, res) {
    res.json({
      ok: true,
      default: { provider: 'openrouter', id: config.openrouter.model },
      models: listSelectableModels(config),
    });
  };
}
