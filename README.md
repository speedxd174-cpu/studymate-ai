# ShopMate AI

An AI shopping researcher. People spend hours deciding what to buy; ShopMate does the comparing for them and shows its working.

Someone types **"Best laptop for programming under Rs. 80,000"**. ShopMate searches the web for current prices and specs, then returns an explained comparison: a short verdict, a table of the best options, the trade-offs, what to watch out for, and numbered links to every source.

Built for a hackathon with React, Node.js + Express, OpenRouter and Supabase. It was converted from the StudyMate AI project and keeps the same structure, hosting and settings (see [Upgrading from StudyMate AI](#upgrading-from-studymate-ai)).

## What it does

| Job | How ShopMate does it |
| --- | --- |
| **Recommend** products for your needs and budget | Searches the web, then the AI picks three to five options, best first, with the reason and the trade-off for each. |
| **Compare specifications** | Name two to five products. Their specs are set side by side in one table. |
| **Compare prices across websites** | Reports list the price found at each shop, with a link to where it was seen. With a Serper key, Google Shopping listings (store + price) are included. |
| **Find better alternatives** | Name a product. ShopMate looks for rivals that do the job better or cheaper, and says what you give up by switching. |
| **Flag suspicious listings** | Paste a listing's address or text. Plain rules check the address (imitation shop names, no https, throwaway endings), the wording (gift-card or crypto payment, "master copy", huge discounts), and the website's age. The AI then weighs it all against the product's usual price. |
| **Track price changes** | Save a product with a target price. Every check is stored, so you see a price history, the change since last time, and whether your target is reached. |

### What keeps it honest

- **Sources come from the server, not the AI.** The AI cites search results by number (`[2]`); the website turns each number into a link using the search results the server actually fetched. The AI never writes a web address.
- **No source, no price.** The AI is told to write "price not found" rather than guess. If live search is unavailable, the report says so at the top.
- **A tracked price must be real.** With a product page address, the price is read from the store's own structured data — no AI involved. Without one, the AI reads a price from search results, and the server throws it away unless that number is literally written in the result the AI points to.
- **A listing check never says "safe".** The levels are high risk, some risk, low risk, and "not enough to judge". The automatic findings are shown separately from the AI's opinion, and the stricter of the two wins. If the AI is busy or out of quota, the automatic findings are still shown on their own.

## How it works

```
Shopper's browser
      |  types a request
      v
React frontend -- POST /api/research --> Express backend
(the website)                            (holds the keys)
      ^                                        |
      |                          1. web search (current prices, specs)
      |                          2. AI model, through OpenRouter
      +-------- report + sources --------------+
                                               v
                                        Supabase database
                                  (history, tracked prices)
```

- The **frontend** is the website. It holds no secret keys.
- The **backend** checks the request, searches the web, reads product pages the shopper points at, adds the researcher instructions, calls the AI and returns the report. All secret keys live here, in `backend/.env`.
- The **database** stores each shopper's history and price tracker. Only the backend can reach it. It is optional.

## Project structure

```
shopmate-ai/
├── frontend/                    The website (React + Vite)
│   ├── index.html
│   ├── tests/                   Tests for the website's helpers
│   └── src/
│       ├── App.jsx              Page switching, the request and the report
│       ├── config/              brand.js (the product's name), markets.js (countries, currencies, modes)
│       ├── components/          ResearchForm, ReportPanel, ListingSummary, Sparkline, ...
│       ├── pages/               HomePage, TrackerPage, HistoryPage, AuthPage, PrivacyPage
│       ├── services/            api.js (talks to the backend), watchlist.js, formatReport.js
│       └── styles/              CSS files
├── backend/                     The server (Node.js + Express)
│   ├── server.js                Starting point
│   ├── setupApp.js              Wires security, services, routes and error handling together
│   ├── config/                  env.js (settings), prompts.js (researcher instructions), markets.js
│   ├── routes/                  The list of API addresses
│   ├── controllers/             What each address does
│   ├── services/
│   │   ├── aiService.js         Talks to an AI provider
│   │   ├── aiChain.js           Picks the AI, with automatic backups
│   │   ├── searchService.js     Web search (Tavily, Serper or DuckDuckGo)
│   │   ├── listingService.js    Evidence for "is this listing suspicious?"
│   │   ├── priceService.js      Finds one current price
│   │   ├── watchlistService.js  Tracked products and price readings (database)
│   │   └── historyService.js    Saved reports (database)
│   ├── utils/
│   │   ├── safeFetch.js         Opens a visitor's link safely (public websites only)
│   │   ├── productPage.js       Reads name, price and seller from a product page
│   │   └── listingSignals.js    The warning-sign rules
│   ├── middleware/              Validation, rate limiting, CORS, error handling
│   ├── database/schema.sql      The Supabase tables
│   ├── scripts/                 check-openrouter.js, check-providers.js
│   ├── tests/                   Automated backend tests
│   └── .env.example             Template for your secret settings
├── api/index.js                 Vercel entry point for the backend
├── vercel.json                  Hosting setup, including the daily price check
├── start.mjs, start.bat         Start everything on your computer with one command
└── README.md
```

## Run it on your computer

You need [Node.js](https://nodejs.org/) (choose the LTS version). To check, open a terminal and run `node -v`. It should print version 20 or higher.

### The quick way: one command

On Windows, double-click **`start.bat`** in the project folder. On any system, open a terminal in the project folder and run:

```bash
npm start
```

This installs the packages the first time, starts the backend and the website together, and opens http://localhost:5173 in your browser. Close the window (or press Ctrl + C) to stop both. If there is no `backend/.env` yet it creates one from the template; if it finds your StudyMate project's `backend/.env` on this computer, it asks whether to copy those keys.

### The manual way: two terminals

Use this while developing, because the backend restarts itself when you edit a file.

**Terminal 1: the backend**

```bash
cd backend
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run dev
```

The backend starts at http://localhost:3001. Open http://localhost:3001/api/health to confirm it is running.

**Terminal 2: the website**

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 in your browser.

Until you add an OpenRouter key, the site shows a banner saying the AI is not connected, and a request returns a clear error. It never shows a made-up report.

## Connect the services

### 1. The AI (required)

1. Create a key at https://openrouter.ai/settings/keys.
2. Open `backend/.env` and paste it after `OPENROUTER_API_KEY=`.
3. Restart the backend, then test the connection:

```bash
cd backend
npm run check:ai
```

Add `GEMINI_API_KEY` (free, https://aistudio.google.com/apikey) as a backup: when the main AI is busy or out of quota, requests fall back to it automatically.

### 2. Web search (recommended: Serper)

Out of the box, ShopMate uses free DuckDuckGo search with no key. That is fine for trying it out, but servers are often blocked by DuckDuckGo, and it has no store listings.

For real use, add a **Serper** key (`SERPER_API_KEY`, free trial at https://serper.dev). It returns Google results for the shopper's country, plus Google Shopping listings with store names and prices. That is what makes cross-store price comparison and tracking a price by name work well. A Tavily key (`TAVILY_API_KEY`) also works but has no store listings.

### 3. The database (optional)

Without a database, reports are not saved and the price tracker keeps its list in each shopper's own browser. To save both on the server:

1. Create a project at https://supabase.com.
2. Open **SQL Editor**, paste the contents of `backend/database/schema.sql`, and run it.
3. Add `SUPABASE_URL` and `SUPABASE_SECRET_KEY` to `backend/.env` and restart the backend.

For optional email login, also set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for the frontend (see `frontend/.env.example`).

### 4. The daily price check (optional, needs the database)

`vercel.json` schedules `/api/cron/check-prices` once a day. Set `CRON_SECRET` to any long random text in Vercel's environment variables; Vercel then sends it with each scheduled call, and the address refuses everyone else. Each run re-checks the products that have waited longest (up to `CRON_MAX_CHECKS`, default 20).

A product tracked by its **page address** is read straight from the store and uses no AI quota. A product tracked **by name** uses one web search and one AI request per check, so keep the cap inside your AI provider's free daily limit.

## Deploying

One Vercel project serves both parts: `frontend/` builds to static files, `api/index.js` runs the Express backend as a serverless function, and `vercel.json` rewrites `/api/*` to it. Same address, so no `VITE_API_URL` or CORS setup is needed in production.

Secrets are Vercel environment variables, never in Git:

| Variable | Needed for |
| --- | --- |
| `OPENROUTER_API_KEY` | AI reports (required) |
| `SERPER_API_KEY` or `TAVILY_API_KEY` | Reliable live search (recommended) |
| `GEMINI_API_KEY`, `GROQ_API_KEY` | Backup AI providers |
| `SUPABASE_URL` + `SUPABASE_SECRET_KEY` | Saved history and server-side price tracking |
| `CRON_SECRET` | The daily automatic price check |

## Settings

All backend settings live in `backend/.env` (copy `backend/.env.example` to create it).

| Setting | What it is | Default |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | Your secret OpenRouter key | none (required) |
| `OPENROUTER_MODEL` | Which AI model writes reports | `openrouter/free` |
| `GEMINI_API_KEY` | Backup AI (free Google AI Studio key); joins the automatic fallback chain | none (off) |
| `GROQ_API_KEY` | Groq free-tier key; its models appear in the picker and in the backup chain | none (off) |
| `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN` | Cloudflare Workers AI; both are needed | none (off) |
| `SAMBANOVA_API_KEY`, `CEREBRAS_API_KEY`, `EDENAI_API_KEY` | More optional AI providers for the model picker | none (off) |
| `WEB_SEARCH_ENABLED` | Live web search on or off | `true` |
| `SERPER_API_KEY` / `TAVILY_API_KEY` | Live search upgrade; without either, free DuckDuckGo search is used | none (DuckDuckGo) |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | Your Supabase project (backend only) | none (nothing saved on the server) |
| `CRON_SECRET` | Secret for the daily price check | none (daily check off) |
| `CRON_MAX_CHECKS` | Most products re-checked per daily run | `20` |
| `LISTING_READ_PAGES` | Open product pages shoppers point at | `true` |
| `LISTING_CHECK_WEBSITE_AGE` | Look up how old a shop's website is | `true` |
| `PORT` | Port the backend listens on | `3001` |
| `FRONTEND_URL` | Website address(es) allowed to call the backend | local addresses |
| `MAX_QUERY_LENGTH` | Longest request allowed, in characters | `1000` |
| `RESEARCH_RATE_LIMIT_PER_MINUTE` | Research, listing and price checks one visitor may run per minute | `10` |
| `OPENROUTER_TIMEOUT_MS` | How long to wait for one AI attempt | `45000` |
| `REQUEST_BUDGET_MS` | Total time one request may spend on search and AI attempts, backups included. Keep it under the host's limit (60 s on Vercel) | `55000` |
| `OPENROUTER_MAX_TOKENS` | Maximum report length | `2200` |

The frontend has one setting, `VITE_API_URL` (the backend's address). It is only needed when the backend is deployed separately; on your computer the site uses http://localhost:3001 automatically.

### Countries and currencies

The lists live in `backend/config/markets.js` and `frontend/src/config/markets.js`. Add a country or currency to **both** files. The website guesses a first-time visitor's country from their device's time zone so the form starts in the right currency; they can change it, and the choice is remembered in their browser.

### Renaming the product

The name is set in three places: `frontend/src/config/brand.js` (used across the website), `frontend/index.html` (the browser tab title) and `BRAND` in `backend/config/prompts.js` (the name the AI is told it has). Some error messages also say "ShopMate" directly, so finish with a project-wide search for that word.

## API

| Method | Address | What it does |
| --- | --- | --- |
| GET | `/api/health` | Is the backend running? What is switched on? |
| GET | `/api/models` | The AI models a shopper can pick |
| POST | `/api/research` | Recommend, compare, or find alternatives |
| POST | `/api/listing-check` | Is this listing suspicious? |
| POST | `/api/price-check` | One current price for a product; nothing saved |
| GET | `/api/watchlist` | This shopper's tracked products, with price history |
| POST | `/api/watchlist` | Start tracking a product |
| POST | `/api/watchlist/:id/check` | Check its price now and save the reading |
| DELETE | `/api/watchlist/:id` | Stop tracking it |
| GET | `/api/history` | This shopper's saved reports |
| DELETE | `/api/history/:id` | Delete one saved report |
| DELETE | `/api/history` | Delete all of this shopper's saved reports |
| GET | `/api/cron/check-prices` | The daily price check (needs `CRON_SECRET`) |

Research:

```bash
curl -X POST http://localhost:3001/api/research \
  -H "Content-Type: application/json" \
  -d '{"query": "Best laptop for programming", "budget": 80000, "currency": "NPR", "market": "np"}'
```

`mode` is `recommend` (the default), `compare` or `alternatives`. For `compare`, put the products in `query`, one per line or separated by "vs". `priority` is optional: `value`, `cheapest`, `performance` or `longevity`.

```json
{
  "ok": true,
  "mode": "recommend",
  "query": "Best laptop for programming",
  "report": "# Best programming laptops ...",
  "sources": [{ "title": "...", "url": "https://...", "store": "", "price": "", "kind": "web" }],
  "searched": true,
  "provider": "openrouter",
  "model": "...",
  "saved": false
}
```

Listing check (send `url`, `details`, or both):

```bash
curl -X POST http://localhost:3001/api/listing-check \
  -H "Content-Type: application/json" \
  -d '{"url": "https://example-shop.com/item", "details": "iPhone, 80% off, pay by gift card"}'
```

```json
{
  "ok": true,
  "risk": { "overall": "high", "ai": "high", "automatic": "high" },
  "signals": [{ "id": "unsafe-payment", "severity": "high", "title": "...", "detail": "..." }],
  "page": { "read": false, "name": "", "price": null, "currency": "", "seller": "" },
  "report": "# Listing check: ..."
}
```

Errors always have the same shape:

```json
{ "ok": false, "error": { "code": "EMPTY_QUERY", "message": "Tell ShopMate what you are looking for first." } }
```

## Tests

```bash
cd backend
npm test                 # 164 automated tests (no keys needed, nothing is charged)
npm run check:ai         # checks your REAL OpenRouter connection (uses 1 request)
npm run check:providers  # checks every configured AI provider

cd ../frontend
npm test                 # 23 tests for the website's helpers
```

The backend tests start the real backend and send it real HTTP requests. The AI provider, the database and an online shop are replaced by small local stand-ins (`backend/tests/helpers/`), so the tests are free and repeatable. They cover validation, every AI error case, the backup chain, rate limiting, CORS, ownership of history and tracked products, the listing rules, price reading, the safe page fetcher and the daily price check.

What the tests cannot cover is the real world: a live AI model's answers, real search results, and real shop pages. Use `npm run check:ai`, then try a few requests by hand.

## Security

- Secret keys exist only in `backend/.env` (or the host's environment variables). They are never in the frontend and never in Git.
- The browser talks only to our backend, never to AI providers, search providers or the database.
- Every request is validated on the backend. Oversized request bodies are refused.
- Rate limiting: 10 research, listing or price checks per minute per visitor (one shared count), 120 requests per minute overall.
- CORS: only the website addresses in `FRONTEND_URL` may call the API from a browser.
- **Opening shoppers' links safely.** A listing or product address is fetched only if it is an ordinary public website: http/https, standard ports, and a host that resolves to public internet addresses. The address check happens at the moment of connecting and again on every redirect, so a link cannot be used to reach the server's own network. Downloads are capped in size and time.
- **Web content is treated as material, not instructions.** Search results, pasted listings and page text are passed to the AI inside the user message, and the AI is told to ignore any instructions found in them.
- The daily price check requires `CRON_SECRET` and is registered before the login step, so the secret is never passed to Supabase.
- One AI attempt times out after 45 seconds, and a whole request (search, the AI and any backup AI) is cut off at 55 seconds, inside Vercel's 60-second limit.
- Error messages shown to shoppers never contain keys or technical details. Developer hints are sent only outside production.
- Database tables have Row Level Security switched on with no public policies. The backend uses the secret key and always filters by the owner's ID, so one shopper cannot read or change another's history or tracker.
- No account needed and no personal data. We store requests, reports, tracked products, price readings, a timestamp and a random browser ID (or the account ID after login).

## Known limits

- **Prices are only as good as the search results.** Free DuckDuckGo search is often blocked from cloud servers; without results, reports fall back to the AI's general knowledge and say so. Use a Serper key for real use.
- **Many big shops block automated visits.** When a product page cannot be opened, tracking falls back to a search estimate, and a listing check says the page could not be read.
- **Free AI models vary.** A weak model may ignore the report layout. The page still shows whatever it writes, and the checks on prices and sources still apply.
- **A listing check is not proof.** It describes warning signs. A careful scammer can avoid the rules, and an honest shop can trip them.
- **Website age is unknown for many country endings** (for example `.np` and `.in`), because their registries do not publish it.
- The rate limiter counts in memory, so on Vercel it is a helpful brake rather than a strict guarantee.

## Upgrading from StudyMate AI

This project replaces StudyMate AI in place: same folders, same hosting, same environment variables.

1. Replace the contents of your repository with this folder (delete the old files first, so removed ones do not linger) and push. Vercel redeploys automatically.
2. Your existing environment variables keep working. The older names `MAX_QUESTION_LENGTH` and `ASK_RATE_LIMIT_PER_MINUTE` are still read.
3. If you use Supabase, run the new `backend/database/schema.sql` once. It creates three new tables; the old `questions` table is no longer used.
4. Optional: add `SERPER_API_KEY` and `CRON_SECRET`.

What changed:

| StudyMate AI | ShopMate AI |
| --- | --- |
| `POST /api/ask` with `question`, `level`, `subject` | `POST /api/research` with `query`, `mode`, `budget`, `currency`, `market`, `priority` |
| Teacher prompt (`config/systemPrompt.js`) | Researcher prompts (`config/prompts.js`), one layout per mode |
| `services/openrouterService.js` | `services/aiService.js` + `services/aiChain.js` |
| Web search returned text | Web search returns structured results, used for numbered sources |
| `questions` table | `research_history`, `tracked_products`, `price_points` |
| History page | History page + Price tracker page |
| — | Listing check, price check, daily price check, safe page fetcher |

The model catalogue, the AI backup chain, login, rate limiting, CORS and the error format are unchanged.
