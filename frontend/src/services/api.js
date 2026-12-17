// Every data request from the website to our backend goes through this file.
// The website never talks to AI providers directly, and it holds no secret
// keys. The only direct Supabase use is student login (email + password) in
// services/supabase.js, with the public publishable key.

import { getClientId } from './clientId.js';
import { getAccessToken } from './supabase.js';

// Where the backend lives.
// - On your computer: http://localhost:3001 (automatic).
// - On the internet: the address in VITE_API_URL (set when deploying).
const configuredUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
export const API_BASE_URL = configuredUrl || (import.meta.env.DEV ? 'http://localhost:3001' : '');

export class ApiError extends Error {
  constructor({ message, code = 'UNKNOWN', status = 0, hint }) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.hint = hint; // developer detail, only sent by the backend outside production
  }
}

async function request(path, { method = 'GET', body, timeoutMs = 15000 } = {}) {
  // An empty API_BASE_URL means the API is served from this same website
  // (the deployed setup: vercel.json sends /api/* to the backend function).
  // Locally API_BASE_URL is never empty — development uses localhost:3001.

  // Stop waiting if the server takes too long.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    const token = await getAccessToken();
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        'X-Client-Id': getClientId(),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new ApiError({ code: 'TIMEOUT', message: 'That took too long. Please try again.' });
    }
    throw new ApiError({
      code: 'NETWORK',
      message: "Can't reach the StudyMate server. Check your internet connection and try again.",
      hint: import.meta.env.DEV
        ? `Is the backend running? Open a terminal in the "backend" folder and run "npm run dev". The website expects it at ${API_BASE_URL}.`
        : undefined,
    });
  } finally {
    clearTimeout(timer);
  }

  const data = await response.json().catch(() => null);

  if (!response.ok || !data?.ok) {
    throw new ApiError({
      status: response.status,
      code: data?.error?.code,
      message: data?.error?.message || 'Something went wrong. Please try again.',
      hint: data?.error?.hint,
    });
  }

  return data;
}

// Ask the AI a question. Free AI models can be slow, so we wait longer here.
// selection ({ provider, model }) is sent only when the student picked a
// specific model; without it the backend uses its default chain.
export function askQuestion(question, level, selection, subject) {
  const body = { question, level };
  if (subject && subject !== 'general') body.subject = subject;
  if (selection?.provider && selection?.model) {
    body.provider = selection.provider;
    body.model = selection.model;
  }
  return request('/api/ask', { method: 'POST', body, timeoutMs: 70000 });
}

export const getModels = () => request('/api/models');

export const getHealth = () => request('/api/health', { timeoutMs: 8000 });
export const getHistory = () => request('/api/history');
export const deleteHistoryItem = (id) => request(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const clearHistory = () => request('/api/history', { method: 'DELETE' });
