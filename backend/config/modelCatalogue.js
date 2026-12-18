// Verified model catalogue (evidence: docs/MODEL_CATALOGUE.md).
// Only models listed here can be selected by students, and only when their
// provider has a configured API key. Models from the research list that
// could not be verified live on 2026-12-17 are deliberately excluded
// (e.g. meta/muse-ember-1.1:free, recursive/flint-latest:free and
// z-ai/glm-latest:free were not found in the live OpenRouter API).

const OPENROUTER_FREE_QUOTA = 'Free — account free daily limit applies';
const GEMINI_FREE_QUOTA = 'Free tier — Google daily limits apply';
const CEREBRAS_TRIAL_QUOTA = 'Trial only: $5 credits expire after 30 days (payment method required)';
const edenQuota = (input, output) => `Eden credits: $${input} in / $${output} out per 1M tokens`; // provider pricing, 0% markup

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
  { provider: 'groq', id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B (Groq)', quotaNote: 'Groq free plan: 100 requests/day' },
  { provider: 'groq', id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B (Groq)', quotaNote: 'Groq free plan: 100 requests/day' },
  { provider: 'groq', id: 'openai/gpt-oss-safeguard-20b', label: 'GPT-OSS Safeguard 20B (Groq, preview)', quotaNote: 'Groq free plan: 100 requests/day' },
  { provider: 'groq', id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B (Groq, preview)', quotaNote: 'Groq free plan: 100 requests/day' },
  { provider: 'cloudflare', id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', label: 'Llama 3.3 70B (Cloudflare)', quotaNote: 'Free: 10,000 Neurons/day shared allocation' },
  { provider: 'cloudflare', id: '@cf/meta/llama-3.1-8b-instruct', label: 'Llama 3.1 8B (Cloudflare)', quotaNote: 'Free: 10,000 Neurons/day shared allocation' },
  { provider: 'cloudflare', id: '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b', label: 'DeepSeek R1 Distill Qwen 32B (Cloudflare)', quotaNote: 'Free: 10,000 Neurons/day shared allocation' },
  { provider: 'sambanova', id: 'gpt-oss-120b', label: 'GPT-OSS 120B (SambaNova)', quotaNote: 'Free tier: 20 requests/day' },
  { provider: 'sambanova', id: 'gemma-4-31B-it', label: 'Gemma 4 31B (SambaNova)', quotaNote: 'Free tier: 20 requests/day' },
  { provider: 'cerebras', id: 'qwen-3.8-27b', label: 'Qwen 3.8 27B (Cerebras)', quotaNote: CEREBRAS_TRIAL_QUOTA },
  { provider: 'cerebras', id: 'gpt-oss-120b', label: 'GPT-OSS 120B (Cerebras)', quotaNote: CEREBRAS_TRIAL_QUOTA },
  { provider: 'cerebras', id: 'inkling-2-small', label: 'Inkling 2 Small (Cerebras, evaluation)', quotaNote: CEREBRAS_TRIAL_QUOTA },
  { provider: 'edenai', id: 'flexai/gemma-4-31b-it', label: 'Gemma 4 31B (Eden AI)', quotaNote: edenQuota('0.10', '0.34') },
  { provider: 'edenai', id: 'openai/gpt-4o-mini', label: 'GPT-4o Mini (Eden AI)', quotaNote: edenQuota('0.15', '0.60') },
  { provider: 'edenai', id: 'mistral/mistral-small-latest', label: 'Mistral Small Latest (Eden AI)', quotaNote: edenQuota('0.15', '0.60') },
  { provider: 'edenai', id: 'google/gemini-flash-latest', label: 'Gemini Flash Latest (Eden AI)', quotaNote: edenQuota('1.50', '7.50') },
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
    if (m.provider === 'groq') return Boolean(config.groq?.apiKey);
    if (m.provider === 'cloudflare') return Boolean(config.cloudflare?.apiToken && config.cloudflare?.accountId);
    if (m.provider === 'sambanova') return Boolean(config.sambanova?.apiKey);
    if (m.provider === 'cerebras') return Boolean(config.cerebras?.apiKey);
    if (m.provider === 'edenai') return Boolean(config.edenai?.apiKey);
    return false;
  });
}
