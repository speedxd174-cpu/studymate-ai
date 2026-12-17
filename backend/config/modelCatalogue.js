// Verified model catalogue (evidence: docs/MODEL_CATALOGUE.md).
// Only models listed here can be selected by students, and only when their
// provider has a configured API key. Models from the research list that
// could not be verified live on 2026-12-17 are deliberately excluded
// (e.g. meta/muse-ember-1.1:free, recursive/flint-latest:free and
// z-ai/glm-latest:free were not found in the live OpenRouter API).

const OPENROUTER_FREE_QUOTA = 'Free — account free daily limit applies';
const GEMINI_FREE_QUOTA = 'Free tier — Google daily limits apply';

export const MODEL_CATALOGUE = [
  { provider: 'openrouter', id: 'openrouter/free', label: 'Free Models Router (auto-picks a free model)', quotaNote: OPENROUTER_FREE_QUOTA },
  { provider: 'openrouter', id: 'recursive/flint-v1.1:free', label: 'Recursive Flint 1.1 (free)', quotaNote: OPENROUTER_FREE_QUOTA },
  { provider: 'openrouter', id: 'scaledown/toolcall:free', label: 'ScaleDown Toolcall (free)', quotaNote: OPENROUTER_FREE_QUOTA },
  { provider: 'openrouter', id: 'scaledown/toolcall-fast:free', label: 'ScaleDown Toolcall Fast (free)', quotaNote: OPENROUTER_FREE_QUOTA },
  { provider: 'openrouter', id: 'liquid/lfm-3-1.7b:free', label: 'Liquid LFM3 1.7B (free)', quotaNote: OPENROUTER_FREE_QUOTA },
  { provider: 'openrouter', id: 'z-ai/glm-5.3:free', label: 'Z.ai GLM 5.3 (free)', quotaNote: OPENROUTER_FREE_QUOTA },
  { provider: 'openrouter', id: 'google/gemma-4-26b-a4b-it:free', label: 'Google Gemma 4 26B (free)', quotaNote: OPENROUTER_FREE_QUOTA },
  { provider: 'openrouter', id: 'google/gemma-4-31b-it:free', label: 'Google Gemma 4 31B (free)', quotaNote: OPENROUTER_FREE_QUOTA },
  { provider: 'openrouter', id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', label: 'NVIDIA Nemotron 3 Nano Omni (free)', quotaNote: OPENROUTER_FREE_QUOTA },
  { provider: 'openrouter', id: 'nvidia/nemotron-3-ultra-550b-a55b:free', label: 'NVIDIA Nemotron 3 Ultra (free)', quotaNote: OPENROUTER_FREE_QUOTA },
  { provider: 'openrouter', id: 'nvidia/nemotron-3.5-lightning:free', label: 'NVIDIA Nemotron 3.5 Lightning (free)', quotaNote: OPENROUTER_FREE_QUOTA },
  { provider: 'openrouter', id: 'nvidia/nemotron-3.5-super-vl:free', label: 'NVIDIA Nemotron 3.5 Super VL (free)', quotaNote: OPENROUTER_FREE_QUOTA },
  { provider: 'gemini', id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', quotaNote: GEMINI_FREE_QUOTA },
  { provider: 'gemini', id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', quotaNote: GEMINI_FREE_QUOTA },
];

export function findCatalogueModel(provider, id) {
  return MODEL_CATALOGUE.find((m) => m.provider === provider && m.id === id) || null;
}

// A model is selectable only when its provider has a key configured.
// This is what /api/models returns and what the student picker shows.
export function listSelectableModels(config) {
  return MODEL_CATALOGUE.filter((m) => {
    if (m.provider === 'openrouter') return Boolean(config.openrouter?.apiKey);
    if (m.provider === 'gemini') return Boolean(config.gemini?.apiKey);
    return false;
  });
}
