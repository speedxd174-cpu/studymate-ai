// ShopMate AI backend: the starting point.
//
// On your computer:  npm run dev   (starts on http://localhost:3001)
// On Vercel:         Vercel imports the exported app and runs it for you.

import express from 'express';
import { loadConfig } from './config/env.js';
import { setupApp } from './setupApp.js';

const config = loadConfig();
const app = setupApp(express(), config);

export default app;

// Vercel sets the VERCEL variable and starts the app itself, so we only open
// a port when running on a normal computer.
if (!process.env.VERCEL) {
  app.listen(config.port, (error) => {
    // Express calls this function both when the server starts and when it
    // fails to start. A failure arrives as "error".
    if (error) {
      if (error.code === 'EADDRINUSE') {
        console.error(`Port ${config.port} is already in use. Close the other terminal that is running the backend, or set a different PORT in backend/.env.`);
      } else {
        console.error(`The backend could not start: ${error.message}`);
      }
      process.exit(1);
    }

    const yes = (value) => (value ? 'yes' : 'NO');
    console.log('');
    console.log(`ShopMate AI backend is running at http://localhost:${config.port}`);
    console.log(`  Health check:        http://localhost:${config.port}/api/health`);
    console.log(`  OpenRouter key set:  ${yes(config.openrouter.apiKey)}`);
    console.log(`  AI model:            ${config.openrouter.model}`);
    console.log(`  Supabase set:        ${yes(config.supabase.url && config.supabase.secretKey)}  (history + saved price tracking)`);
    console.log(`  Web search:          ${config.search.enabled ? (config.search.tavilyApiKey ? 'Tavily' : config.search.serperApiKey ? 'Serper (with store listings)' : 'DuckDuckGo (free)') : 'off'}`);
    console.log(`  Allowed websites:    ${config.allowedOrigins.join(', ')}`);
    if (!config.openrouter.apiKey) {
      console.log('');
      console.log('  Next step: add OPENROUTER_API_KEY to backend/.env (see README.md).');
    }
    console.log('');
  });
}
