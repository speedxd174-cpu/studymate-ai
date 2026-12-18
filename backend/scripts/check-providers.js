// Checks every REAL AI provider connection that is configured. Run it with:
//
//   npm run check:providers        (inside the backend folder)
//
// For each provider whose key is present in backend/.env it sends ONE short
// question (so it uses one request from that provider's free allowance) and
// reports PASS/FAIL. Providers without a key are reported as SKIP with the
// page where a free key can be created. Keys are never printed.
//
// To check only OpenRouter (with its wrong-key and wrong-model checks), use:
//   npm run check:ai

import { loadConfig } from '../config/env.js';
import { createOpenRouterService } from '../services/openrouterService.js';

const config = loadConfig();
const timeoutMs = config.openrouter.timeoutMs;
const maxTokens = config.openrouter.maxTokens;

const providers = [
  {
    name: 'OpenRouter',
    configured: Boolean(config.openrouter.apiKey),
    model: config.openrouter.model,
    service: () => createOpenRouterService(config.openrouter),
    keysPage: 'https://openrouter.ai/settings/keys',
    keyHint: 'OPENROUTER_API_KEY',
  },
  {
    name: 'Google Gemini (backup)',
    configured: Boolean(config.gemini.apiKey),
    model: config.gemini.model,
    service: () => createOpenRouterService({ ...config.gemini, timeoutMs, maxTokens, providerLabel: 'Google Gemini', keyVar: 'GEMINI_API_KEY', keysPage: 'https://aistudio.google.com/apikey', modelVar: 'GEMINI_MODEL' }),
    keysPage: 'https://aistudio.google.com/apikey',
    keyHint: 'GEMINI_API_KEY',
  },
  {
    name: 'Groq',
    configured: Boolean(config.groq.apiKey),
    model: config.groq.model,
    service: () => createOpenRouterService({ ...config.groq, timeoutMs, maxTokens, providerLabel: 'Groq', keyVar: 'GROQ_API_KEY', keysPage: 'https://console.groq.com/keys', modelVar: 'GROQ_MODEL' }),
    keysPage: 'https://console.groq.com/keys',
    keyHint: 'GROQ_API_KEY',
  },
  {
    name: 'Cloudflare Workers AI',
    configured: Boolean(config.cloudflare.apiToken && config.cloudflare.accountId),
    model: config.cloudflare.model,
    service: () => createOpenRouterService({
      apiKey: config.cloudflare.apiToken,
      model: config.cloudflare.model,
      baseUrl: `https://api.cloudflare.com/client/v4/accounts/${config.cloudflare.accountId}/ai/v1`,
      timeoutMs,
      maxTokens,
      providerLabel: 'Cloudflare Workers AI',
      keyVar: 'CLOUDFLARE_API_TOKEN',
      modelVar: 'CLOUDFLARE_MODEL',
      keysPage: 'https://dash.cloudflare.com/?to=/:account/ai',
    }),
    keysPage: 'https://dash.cloudflare.com/?to=/:account/ai',
    keyHint: 'CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID',
  },
  {
    name: 'SambaNova',
    configured: Boolean(config.sambanova.apiKey),
    model: config.sambanova.model,
    service: () => createOpenRouterService({ ...config.sambanova, timeoutMs, maxTokens, providerLabel: 'SambaNova', keyVar: 'SAMBANOVA_API_KEY', keysPage: 'https://cloud.sambanova.ai/apis', modelVar: 'SAMBANOVA_MODEL' }),
    keysPage: 'https://cloud.sambanova.ai/apis',
    keyHint: 'SAMBANOVA_API_KEY',
  },
  {
    name: 'Cerebras',
    configured: Boolean(config.cerebras.apiKey),
    model: config.cerebras.model,
    service: () => createOpenRouterService({ ...config.cerebras, timeoutMs, maxTokens, providerLabel: 'Cerebras', keyVar: 'CEREBRAS_API_KEY', keysPage: 'https://cloud.cerebras.ai', modelVar: 'CEREBRAS_MODEL' }),
    keysPage: 'https://cloud.cerebras.ai',
    keyHint: 'CEREBRAS_API_KEY',
  },
  {
    name: 'Eden AI',
    configured: Boolean(config.edenai.apiKey),
    model: config.edenai.model,
    service: () => createOpenRouterService({ ...config.edenai, timeoutMs, maxTokens, providerLabel: 'Eden AI', keyVar: 'EDENAI_API_KEY', keysPage: 'https://app.edenai.run/settings/api-keys', modelVar: 'EDENAI_MODEL' }),
    keysPage: 'https://app.edenai.run/settings/api-keys',
    keyHint: 'EDENAI_API_KEY',
  },
];

let failures = 0;
let tested = 0;

console.log('');
console.log('StudyMate AI: AI provider connection check');
console.log('------------------------------------------');

for (const provider of providers) {
  if (!provider.configured) {
    console.log(`  SKIP  ${provider.name}: no key yet. Add ${provider.keyHint} to backend/.env (free key: ${provider.keysPage})`);
    continue;
  }
  tested += 1;
  process.stdout.write(`  ...   ${provider.name} (${provider.model}): asking one short question...`);
  try {
    const startedAt = Date.now();
    const result = await provider.service().explain({
      question: 'In two short sentences, what is photosynthesis?',
    });
    const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`\r  PASS  ${provider.name}: real answer in ${seconds} s from "${result.model}".`);
  } catch (error) {
    failures += 1;
    console.log(`\r  FAIL  ${provider.name}: ${error.code}: ${error.hint || error.message}`);
  }
}

console.log('');
if (tested === 0) {
  console.log('No provider keys configured yet, so nothing was tested.');
  console.log('Add at least OPENROUTER_API_KEY to backend/.env (see backend/.env.example), then run this again.');
} else if (failures === 0) {
  console.log(`All ${tested} configured provider(s) work. Their models will appear in GET /api/models and in the student picker.`);
} else {
  console.log(`${failures} of ${tested} configured provider(s) failed. Check the key(s) in backend/.env and run this again.`);
}
console.log('');

process.exit(failures === 0 ? 0 : 1);
