// A strip under the navigation that appears only when something needs
// attention: the server can't be reached, or the AI isn't connected yet.

import Icon from './Icon.jsx';
import { API_BASE_URL } from '../services/api.js';

const isDev = import.meta.env.DEV;

export default function StatusBanner({ backend, onRetry }) {
  let title = null;
  let detail = null;

  if (backend.status === 'offline') {
    title = "Can't reach the StudyMate server.";
    if (!API_BASE_URL) {
      detail = 'This site has not been connected to its server yet (VITE_API_URL is not set).';
    } else if (isDev) {
      detail = `Start the backend: open a terminal in the "backend" folder and run "npm run dev". The website looks for it at ${API_BASE_URL}.`;
    } else {
      detail = 'Check your internet connection, then try again.';
    }
  } else if (backend.status === 'online' && backend.aiConfigured === false) {
    title = "The AI isn't connected yet.";
    detail = isDev
      ? 'Add your OpenRouter key to backend/.env (OPENROUTER_API_KEY=...), save the file, and restart the backend.'
      : 'StudyMate is still being set up. Please check back soon.';
  }

  if (!title) return null;

  return (
    <div className="status-banner" role="status">
      <div className="container status-banner__inner">
        <Icon name="info" size={20} />
        <p>
          <strong>{title}</strong> {detail}
        </p>
        <button type="button" className="btn btn--outline btn--compact" onClick={onRetry}>
          Check again
        </button>
      </div>
    </div>
  );
}
