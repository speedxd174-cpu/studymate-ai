// Reads every setting from environment variables and gives each one a safe
// default. On your computer the values come from backend/.env; on Vercel they
// come from the project's "Environment Variables" page.
//
// Nothing secret is ever written in the code itself.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const backendFolder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Addresses the website uses while you develop on your own computer.
const LOCAL_FRONTEND_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
];

function readText(value, fallback = '') {
  const text = String(value ?? '').trim();
  return text || fallback;
}

function readNumber(value, fallback, { min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
  const number = Number.parseInt(value, 10);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(Math.max(number, min), max);
}

function readOrigins(value) {
  const origins = readText(value)
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return origins.length > 0 ? origins : LOCAL_FRONTEND_ORIGINS;
}

// On Vercel the website and its API share one address, so that address is
// always allowed: the production domain and each deployment's own URL.
// (VERCEL_PROJECT_PRODUCTION_URL is a bare host, e.g. "shopmate-ai.vercel.app".)
function vercelOrigins(env) {
  const origins = [];
  for (const host of [env.VERCEL_PROJECT_PRODUCTION_URL, env.VERCEL_URL]) {
    const text = readText(host).replace(/^https?:\/\//, '').replace(/\/+$/, '');
    if (text) origins.push(`https://${text}`);
  }
  return origins;
}

export function loadConfig(env = process.env) {
  // Load backend/.env, except when a test passes in its own settings.
  if (env === process.env && process.env.NODE_ENV !== 'test') {
    dotenv.config({ path: path.join(backendFolder, '.env'), quiet: true });
  }

  const isTest = env.NODE_ENV === 'test';

  return {
    port: readNumber(env.PORT, 3001, { max: 65535 }),
    isProduction: env.NODE_ENV === 'production',
    isTest,

    // Vercel sits in front of the app as a proxy. Trusting it lets the rate
    // limiter see each visitor's real IP address.
    trustProxy: Boolean(env.VERCEL) || env.TRUST_PROXY === '1',

    // Websites that are allowed to call this API from a browser (CORS).
    allowedOrigins: [...new Set([...readOrigins(env.FRONTEND_URL), ...vercelOrigins(env)])],

    // The older StudyMate names (MAX_QUESTION_LENGTH, ASK_RATE_LIMIT_PER_MINUTE)
    // are still read, so an existing deployment keeps its settings.
    maxQueryLength: readNumber(env.MAX_QUERY_LENGTH ?? env.MAX_QUESTION_LENGTH, 1000, { min: 50, max: 4000 }),
    researchRateLimitPerMinute: readNumber(env.RESEARCH_RATE_LIMIT_PER_MINUTE ?? env.ASK_RATE_LIMIT_PER_MINUTE, 10, { max: 1000 }),

    // How long one request may spend in total on searching and on AI
    // attempts (the main AI, then any backups). Vercel stops a function at
    // 60 seconds (see vercel.json), so we finish, or fail clearly, before that.
    requestBudgetMs: readNumber(env.REQUEST_BUDGET_MS, 55000, { min: 1000, max: 300000 }),

    // The daily automatic price check (see controllers/cronController.js).
    // Vercel sends this secret with each scheduled call; without it the
    // address refuses everyone.
    cronSecret: readText(env.CRON_SECRET),
    cronMaxChecks: readNumber(env.CRON_MAX_CHECKS, 20, { min: 1, max: 60 }),

    openrouter: {
      apiKey: readText(env.OPENROUTER_API_KEY),
      model: readText(env.OPENROUTER_MODEL, 'openrouter/free'),
      baseUrl: readText(env.OPENROUTER_BASE_URL, 'https://openrouter.ai/api/v1').replace(/\/+$/, ''),
      timeoutMs: readNumber(env.OPENROUTER_TIMEOUT_MS, 45000, { min: 100, max: 120000 }),
      // A report with comparison tables needs more room than a short answer.
      maxTokens: readNumber(env.OPENROUTER_MAX_TOKENS, 2200, { min: 100, max: 8000 }),
    },

    // Backup AI provider (Google Gemini free tier, via its OpenAI-compatible
    // endpoint). Used only when the main provider fails (busy, out of quota,
    // empty reply, ...). Get a free key at https://aistudio.google.com/apikey
    gemini: {
      apiKey: readText(env.GEMINI_API_KEY),
      model: readText(env.GEMINI_MODEL, 'gemini-4-hydrogen'),
      baseUrl: readText(env.GEMINI_BASE_URL, 'https://generativelanguage.googleapis.com/v1beta/openai').replace(/\/+$/, ''),
    },

    // Additional verified-free providers (OpenAI-compatible). Each appears in
    // the model picker only when its key is configured here.
    // Groq: free developer tier (GPT-OSS/Qwen models), key at console.groq.com/keys
    groq: {
      apiKey: readText(env.GROQ_API_KEY),
      model: readText(env.GROQ_MODEL, 'openai/gpt-oss-20b'),
      baseUrl: readText(env.GROQ_BASE_URL, 'https://api.groq.com/openai/v1').replace(/\/+$/, ''),
    },

    // Cloudflare Workers AI: 10,000 Neurons/day free allocation. Needs both
    // an account ID and an API token with Workers AI permission.
    cloudflare: {
      apiToken: readText(env.CLOUDFLARE_API_TOKEN),
      accountId: readText(env.CLOUDFLARE_ACCOUNT_ID),
      model: readText(env.CLOUDFLARE_MODEL, '@cf/meta/llama-3.3-70b-instruct-fp8-fast'),
    },

    // SambaNova: free tier while no payment method is linked (20 req/day/model).
    sambanova: {
      apiKey: readText(env.SAMBANOVA_API_KEY),
      model: readText(env.SAMBANOVA_MODEL, 'gpt-oss-120b'),
      baseUrl: readText(env.SAMBANOVA_BASE_URL, 'https://api.sambanova.ai/v1').replace(/\/+$/, ''),
    },

    // Cerebras: $5 free-trial credits for 30 days after adding a verified
    // payment method (no recurring free tier; access pauses when the trial
    // credit expires or runs out). Key at https://cloud.cerebras.ai
    cerebras: {
      apiKey: readText(env.CEREBRAS_API_KEY),
      model: readText(env.CEREBRAS_MODEL, 'qwen-3.8-27b'),
      baseUrl: readText(env.CEREBRAS_BASE_URL, 'https://api.cerebras.ai/v1').replace(/\/+$/, ''),
    },

    // Eden AI: OpenAI-compatible gateway to 1000+ models (provider pricing,
    // 0% markup). Production keys need prepaid credits on the Eden account.
    // Key at https://app.edenai.run/settings/api-keys
    edenai: {
      apiKey: readText(env.EDENAI_API_KEY),
      model: readText(env.EDENAI_MODEL, 'flexai/gemma-4-31b-it'),
      baseUrl: readText(env.EDENAI_BASE_URL, 'https://api.edenai.run/v3').replace(/\/+$/, ''),
    },

    // Last-resort AI (Pollinations anonymous tier): free, no API key or
    // signup needed, but its anonymous model alias is currently broken
    // upstream (verified Dec 2026), so it stays OFF until POLLINATIONS_ENABLED=true
    // is set deliberately. Rate-limited (~1 reply / 45s per network) even then.
    pollinations: {
      enabled: readText(env.POLLINATIONS_ENABLED).toLowerCase() === 'true',
      model: readText(env.POLLINATIONS_MODEL, 'openai'),
      baseUrl: readText(env.POLLINATIONS_BASE_URL, 'https://text.pollinations.ai').replace(/\/+$/, ''),
    },

    supabase: {
      url: readText(env.SUPABASE_URL),
      secretKey: readText(env.SUPABASE_SECRET_KEY),
    },

    // Live web search for current prices, models and store listings.
    // Free DuckDuckGo search by default; a Tavily or Serper key upgrades it
    // (Serper also adds Google Shopping listings with store prices).
    // Off during tests so the test run never touches the real web.
    search: {
      enabled: readText(env.WEB_SEARCH_ENABLED, 'true').toLowerCase() !== 'false' && !isTest,
      tavilyApiKey: readText(env.TAVILY_API_KEY),
      serperApiKey: readText(env.SERPER_API_KEY),
      timeoutMs: readNumber(env.WEB_SEARCH_TIMEOUT_MS, 8000, { min: 1000, max: 30000 }),
      maxResults: readNumber(env.WEB_SEARCH_MAX_RESULTS, 5, { min: 1, max: 10 }),
    },

    // Listing checks and the price tracker open product pages the shopper
    // points at, and ask the public registry how old a shop's website is.
    // Both are off during tests (tests switch them on with stand-ins).
    listing: {
      readPages: readText(env.LISTING_READ_PAGES, 'true').toLowerCase() !== 'false' && (!isTest || env.LISTING_READ_PAGES === 'true'),
      checkDomainAge: readText(env.LISTING_CHECK_WEBSITE_AGE, 'true').toLowerCase() !== 'false' && (!isTest || env.LISTING_CHECK_WEBSITE_AGE === 'true'),
      timeoutMs: readNumber(env.LISTING_TIMEOUT_MS, 8000, { min: 500, max: 20000 }),
      // Test-only: lets the test suite fetch its own stand-in shop on
      // 127.0.0.1. Ignored everywhere else, so real deployments can never
      // be pointed at private addresses.
      allowPrivateHosts: isTest && env.LISTING_ALLOW_PRIVATE_HOSTS === 'true',
    },
  };
}
