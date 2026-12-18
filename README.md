# StudyMate AI

Your personal AI study assistant. A student types an academic question and gets a simple, clear, structured explanation written by an AI model.

Built for a hackathon with React, Node.js + Express, OpenRouter and Supabase.

## How it works

```
Student's browser
      |  types a question
      v
React frontend -- POST /api/ask --> Express backend --> OpenRouter --> AI model
(the website)                       (holds the keys)
      ^                                   |
      +------ explanation comes back -----+
                                          v
                                   Supabase database
                                   (question history)
```

- The **frontend** is the website. It holds no secret keys.
- The **backend** checks the question, adds the teacher instructions, calls the AI through OpenRouter and returns the answer. All secret keys live here, in `backend/.env`.
- The **database** stores each browser's question history. Only the backend can reach it.

## Live deployment

- **Website:** https://studymate-ai-iota-seven.vercel.app
- **GitHub:** https://github.com/speedxd174-cpu/studymate-ai — every push to `main` deploys automatically.
- One Vercel project serves both parts: `frontend/` builds to static files, `api/index.js` runs the Express backend as a serverless function, and `vercel.json` rewrites `/api/*` to it — same address, so no `VITE_API_URL` or CORS setup is needed in production.
- Secrets are Vercel environment variables (never in Git): `OPENROUTER_API_KEY` is required for AI answers; `SUPABASE_URL` + `SUPABASE_SECRET_KEY` turn on saved history; `SERPER_API_KEY` turns on live web search so answers can include current news and events, with a Sources section. (Without a search key, free DuckDuckGo search is tried; answers still work if search is unavailable.) `GEMINI_API_KEY` (free Google AI Studio key) is a backup AI: if the main AI is busy or its free daily quota is used up, questions automatically fall back to Gemini.
- Before answering, the backend searches the web (Serper → Google results) and gives the top results to the AI model, so latest-news questions use today's information instead of training-data memory.

## Project structure

```
studymate-ai/
├── frontend/                  The website (React + Vite)
│   ├── index.html
│   └── src/
│       ├── App.jsx            Page switching, question and answer state
│       ├── main.jsx           Starts React, loads fonts and styles
│       ├── components/        Navbar, Hero, QuestionForm, AnswerPanel, ...
│       ├── pages/             HomePage, HistoryPage
│       ├── services/          api.js (talks to the backend), clipboard, formatting
│       └── styles/            CSS files
├── backend/                   The server (Node.js + Express)
│   ├── server.js              Starting point
│   ├── setupApp.js            Wires security, routes and error handling together
│   ├── config/                env.js (settings), systemPrompt.js (teacher prompt)
│   ├── routes/                The list of API addresses
│   ├── controllers/           What each address does
│   ├── services/              openrouterService.js (AI), historyService.js (database)
│   ├── middleware/            Validation, rate limiting, CORS, error handling
│   ├── database/schema.sql    The Supabase table
│   ├── scripts/               check-openrouter.js (tests your real AI connection)
│   ├── tests/                 Automated backend tests
│   └── .env.example           Template for your secret settings
├── .gitignore
└── README.md
```

## Run it on your computer

You need [Node.js](https://nodejs.org/) (choose the LTS version). To check, open a terminal and run `node -v`. It should print version 20 or higher.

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

Until you add an OpenRouter key, the site shows a banner saying the AI is not connected, and asking a question returns a clear error. It never shows a fake answer.

## Connect the AI (OpenRouter)

1. Create a key at https://openrouter.ai/settings/keys.
2. Open `backend/.env` and paste it after `OPENROUTER_API_KEY=`.
3. Stop the backend (Ctrl + C) and start it again (`npm run dev`).
4. Test the connection:

```bash
cd backend
npm run check:ai
```

This sends one real question to OpenRouter and prints the answer, then confirms that a wrong key and a missing model are reported clearly.

## Settings

All backend settings live in `backend/.env` (copy `backend/.env.example` to create it).

| Setting | What it is | Default |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | Your secret OpenRouter key | none (required) |
| `OPENROUTER_MODEL` | Which AI model answers | `openrouter/free` |
| `GEMINI_API_KEY` | Backup AI (free Google AI Studio key); joins the automatic fallback chain | none (off) |
| `GROQ_API_KEY` | Groq free-tier key; its models appear in the picker and in the backup chain | none (off) |
| `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN` | Cloudflare Workers AI (free daily Neurons); both are needed | none (off) |
| `SAMBANOVA_API_KEY` | SambaNova free-tier key (20 requests/day/model, no payment method linked) | none (off) |
| `CEREBRAS_API_KEY` | Cerebras key — $5 trial credits for 30 days after adding a payment method, then pay-as-you-go | none (off) |
| `EDENAI_API_KEY` | Eden AI gateway key (1000+ models, OpenAI-compatible) — production keys need prepaid Eden credits | none (off) |
| `SERPER_API_KEY` / `TAVILY_API_KEY` | Live web search upgrade; without either, free DuckDuckGo search is used | none (DuckDuckGo) |
| `SUPABASE_URL` | Your Supabase project URL | none (history off) |
| `SUPABASE_SECRET_KEY` | Your Supabase secret key (backend only) | none (history off) |
| `PORT` | Port the backend listens on | `3001` |
| `FRONTEND_URL` | Website address(es) allowed to call the backend | local addresses |
| `MAX_QUESTION_LENGTH` | Longest question allowed, in characters | `1000` |
| `ASK_RATE_LIMIT_PER_MINUTE` | Questions one visitor may ask per minute | `10` |
| `OPENROUTER_TIMEOUT_MS` | How long to wait for the AI | `45000` |
| `OPENROUTER_MAX_TOKENS` | Maximum answer length | `1500` |

The frontend has one setting, `VITE_API_URL` (the backend's address). It is only needed when deploying; on your computer the site uses http://localhost:3001 automatically.

## API

| Method | Address | What it does |
| --- | --- | --- |
| GET | `/api/health` | Is the backend running? What is switched on? |
| POST | `/api/ask` | Ask a question, get an explanation |
| GET | `/api/history` | This browser's saved questions |
| DELETE | `/api/history/:id` | Delete one saved question |
| DELETE | `/api/history` | Delete all of this browser's saved questions |

Example:

```bash
curl -X POST http://localhost:3001/api/ask \
  -H "Content-Type: application/json" \
  -d '{"question": "What is artificial intelligence?"}'
```

Success:

```json
{ "ok": true, "question": "...", "answer": "# Artificial Intelligence ...", "model": "...", "saved": false }
```

Error (always the same shape):

```json
{ "ok": false, "error": { "code": "EMPTY_QUESTION", "message": "Type a question first." } }
```

## Tests

```bash
cd backend
npm test             # automated tests (no key needed, nothing is charged)
npm run check:ai     # checks your REAL OpenRouter connection (uses 1 request)
npm run check:providers  # checks every configured AI provider; unconfigured ones are SKIPPED with where to get a free key
```

`npm test` starts the real backend and sends it real HTTP requests. OpenRouter and Supabase are replaced by small local stand-ins so the tests are free and repeatable. They cover validation, every AI error case, timeouts, rate limiting, CORS and the history rules.

## Security

- Secret keys exist only in `backend/.env` (or the host's environment variables). They are never in the frontend and never in Git: `.gitignore` excludes every `.env` file.
- The browser talks only to our backend, never to OpenRouter or Supabase.
- Every question is validated on the backend (type, empty, too short, too long). Oversized request bodies are refused.
- Rate limiting: 10 questions per minute per visitor, 120 requests per minute overall.
- CORS: only the website addresses in `FRONTEND_URL` may call the API from a browser.
- AI requests time out after 45 seconds.
- Error messages shown to students never contain keys or technical details. Developer hints are sent only outside production.
- History: the Supabase table has Row Level Security switched on with no public policies, so the public key cannot read or write it. The backend uses the secret key and always filters by the browser's random anonymous ID.
- No accounts and no personal data. We store the question, the answer, the model name, a timestamp and a random browser ID.

## Status

| Phase | Status |
| --- | --- |
| 1 Planning | Done |
| 2 Frontend | Done |
| 3 Backend | Done |
| 4 OpenRouter | Code done. Needs your API key, then a real connection test |
| 5 Supabase | Code done. Needs your Supabase project, then real database tests |
| 6 Integration | Pending phases 4 and 5 |
| 7 Security and testing | Automated tests pass. Real-service tests pending |
| 8 Deployment | Done — live at https://studymate-ai-iota-seven.vercel.app (add `OPENROUTER_API_KEY` in Vercel to enable AI answers) |
| 9 Presentation | Not started |
