// Vercel serverless entry point: every /api/* request is rewritten here
// (see vercel.json) and handed to the existing Express app in backend/.
// The app itself is unchanged and still runs locally via backend/server.js.
export { default } from '../backend/server.js';
