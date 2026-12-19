# Model catalogue — verification record (2026-12-17)

Every model below was checked against its **official provider documentation**
(docs/pricing/rate-limit pages) and, for OpenRouter, against the live
`GET https://openrouter.ai/api/v1/models` API. Nothing is enabled in the
website unless it is in **Verified Free** *and* its provider key is configured
in server environment variables. `/api/models` only ever lists those.

## Verified Free — selectable in the website

### OpenRouter (key configured ✅, live)

Free models confirmed in the live API with $0 pricing on 2026-12-17:

| Model ID | Context |
|---|---|
| `openrouter/free` (router — auto-picks a free model) | 200K |
| `recursive/flint-v1.1:free` | 262K |
| `scaledown/toolcall:free` | 1M |
| `scaledown/toolcall-fast:free` | 100K |
| `liquid/lfm-3-1.7b:free` | 262K |
| `z-ai/glm-5.3:free` | 1M |
| `google/gemma-4-26b-a4b-it:free` | 262K |
| `google/gemma-4-31b-it:free` | 262K |
| `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free` | 256K |
| `nvidia/nemotron-3-ultra-550b-a55b:free` | 1M |
| `nvidia/nemotron-3.5-lightning:free` | 1M |
| `nvidia/nemotron-3.5-super-vl:free` | 1M |

Free-tier account limits (OpenRouter docs): 20 requests/min; **50 requests/day**
with no credits purchased, **1,000/day** after ≥$10 credits purchased.
Not found in the live API (excluded): `meta/muse-ember-1.1:free`,
`recursive/flint-latest:free`, `z-ai/glm-latest:free`.

### Google Gemini (slot ready, key not yet added)

| Model ID | Free tier | Notes |
|---|---|---|
| `gemini-4-hydrogen` | Free of charge (input/output) | Default backup model in code |
| `gemini-3.5-flash-lite` | Free of charge | Official replacement for deprecated `gemini-2.5-flash` |
| `gemma-4-26b-a4b-it`, `gemma-4-31b-it` | Free-hosted on Gemini API | Native API confirmed; OpenAI-compatible endpoint **unverified** — not selectable yet |

Privacy: on the **free** tier Google may use submitted content to improve
products (human reviewers may read it; identifiers are disconnected).
Do not send personal information. Requires a Google Account (AI Studio);
no card needed for free tier. Numeric free limits are shown in the
AI Studio dashboard (not published per-model).

## Verified Free — official free tier exists, not yet connected

### Groq (`https://api.groq.com/openai/v1`, OpenAI-compatible)

Recurring free-plan rate limits (no card needed for Free plan):

| Model ID | Free limits | Status |
|---|---|---|
| `openai/gpt-oss-20b` | 10 RPM, 100 RPD, 8K TPM, 200K TPD | Production |
| `openai/gpt-oss-120b` | 10 RPM, 100 RPD, 8K TPM, 200K TPD | Production |
| `openai/gpt-oss-safeguard-20b` | 3 RPM, 100 RPD, 2K TPM, 200K TPD | Preview |
| `qwen/qwen3.8-27b` | 10 RPM, 100 RPD, 8K TPM, 200K TPD | Preview |

- `llama-3.3-70b-versatile` and `llama-3.1-8b-instant` are **no longer free**:
  Enterprise-only since 2026-08-16. Do not offer them as free.
- Signup: the login page offers "Continue with email" (email code/link only,
  no Google/GitHub profile access) as well as Google/GitHub buttons.
- Privacy: customer data not retained by default (max 30 days only for
  abuse/reliability investigation, opt-out available, Zero Data Retention
  option); contractually not used for training unless permitted.

### Cloudflare Workers AI (`https://api.cloudflare.com/client/v4/accounts/{id}/ai/v1`)

10,000 Neurons/day free allocation, resets daily 00:00 UTC, no payment
method required for the free allocation. Standard inference: zero retention,
no training on customer content.

| Model ID | Neurons / 1M tokens (in/out) |
|---|---|
| `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | 26,668 / 204,805 |
| `@cf/meta/llama-3.1-8b-instruct` (and `-fp8-fast` variant) | 25,608 / 75,147 |
| `@cf/deepseek-ai/deepseek-r1-distill-qwen-32b` | 45,170 / 443,756 |

`@cf/qwen/qwen2.5-72b-instruct` does **not** exist in the catalogue.
Signup: email + password supported (social login optional).

### SambaNova (`https://api.sambanova.ai/v1`, OpenAI-compatible)

Recurring free tier when **no payment method is linked** (linking one moves
you to Developer tier). All models are Preview (evaluation only).

| Model ID | Free tier |
|---|---|
| `gemma-4-31B-it` (exact casing) | 20 RPM, **20 RPD**, 200K TPD |
| `gpt-oss-120b` | 20 RPM, **20 RPD**, 200K TPD |

### Synap (`https://synap402.com/v1`, OpenAI-compatible)

`qwen3-coder-30b` only is free: day 1 = 100K tokens + 50 requests, then
**30K tokens + 25 requests/day** recurring, no card. Zero data retention,
never trained on. Coding-focused model; signup via Google or email link.

## Free Trial / Limited — not enabled

| Provider | Situation |
|---|---|
| NVIDIA NIM (`minimaxai/minimax-m3.1-flash` confirmed) | Free Developer Program access for prototyping/research only; fixed credit amount **unverified**; `bigcode/starcoder2-15b` is legacy completions-only; `google/gemma-3-12b-it` / `gemma-3-4b-it` **not found** in current catalogues; `fastino/gliner2-pii` is a specialized PII extractor, not a chat model |
| Cerebras (`inkling-2-small`, `gpt-oss-120b`, `qwen-3.8-27b` confirmed) | **No recurring free tier.** $5 trial credits / 30 days, and a **verified payment method is required** to activate even the trial |
| Z.AI (`GLM-4.7-Flash`, `GLM-4.5-Flash`, `GLM-4.6V-Flash`) | Listed as "Free" on pricing, but exact lowercase API IDs and any numeric caps are **unverified** — do not enable until confirmed in the Z.AI console. API inputs/outputs are not used for training (Singapore processing) |

## Paid / unavailable as free — do not enable

| Provider / model | Why |
|---|---|
| DeepInfra (all 4 models) | No free tier; card or prepay required to start (all IDs confirmed, OpenAI-compatible, zero retention) |
| Mistral (`mistral-small-latest`, `codestral-latest`) | Free mode includes **no API usage** (402 until prepaid credits); `codestral-latest` retires 2026-12-31 |
| Groq `llama-3.3-70b-versatile`, `llama-3.1-8b-instant` | Enterprise-only since 2026-08-16 |
| Gemini `gemini-4-carbon`, `gemini-4-neon` | Free tier not available (paid only) |
| Gemini `gemini-2.5-flash` | Deprecated; requests reroute to `gemini-3.5-flash-lite` |
| Gemini `gemini-flash-latest`, `gemini-flash-lite-latest` | Aliases unverifiable in official docs — pin stable IDs instead |
| OpenCode Zen free models (`big-pickle`, `tidepool-alpha-free`, `iceman-free`, `deepseek-v4.1-flash-free`, …) | **Locked to the OpenCode app**: generic API clients get HTTP 403 even with a Console key; several also collect data to improve the model during the free period. Not usable from this website |
| Pollinations anonymous (`text.pollinations.ai`) | No signup, but anonymous model alias currently **broken upstream** (verified Dec 2026: invalid-model errors / 1-reply-per-45s-per-network limit). Code path exists, disabled by default (`POLLINATIONS_ENABLED`) |

## Privacy rules enforced by this codebase

- Only the shopper's request (or pasted listing details), country, currency,
  budget, optional provider/model choice, facts read from a listing page and
  public web-search snippets are sent to AI/search providers. No names,
  emails, passwords, tokens, IP addresses or database records are sent.
- Strict selection: when a shopper picks a specific model, that exact model
  is used; on failure the shopper gets a clear error and can pick another —
  the request is **never silently sent to a different provider**. The
  automatic backup chain only applies to "Auto" mode.
- API keys live only in server environment variables (Vercel), never in
  frontend code or Git.
- History and price-tracker rows are visible only to the owner that created them
  (`client_id` filter + Supabase Row Level Security with no public policies).
