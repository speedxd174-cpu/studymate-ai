// Every data request from the website to our backend goes through this file.
// The website never talks to AI providers, search providers or shops
// directly, and it holds no secret keys. The only direct Supabase use is
// login (email + password) in services/supabase.js, with the public
// publishable key.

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

// Research and price checks wait on a web search and an AI model, and free
// AI models can be slow, so those requests are given longer.
const SLOW = 70000;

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
      message: "Can't reach the ShopMate server. Check your internet connection and try again.",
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

// Leaves out empty settings, and adds the AI model only when the shopper
// picked one (without it the backend uses its default chain).
function withChoices(body, selection) {
  const clean = Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined && value !== '' && value !== null));
  if (selection?.provider && selection?.model) {
    clean.provider = selection.provider;
    clean.model = selection.model;
  }
  return clean;
}

// Recommend, compare, or find alternatives.
// details: { mode, query, budget, currency, market, priority }
export function runResearch(details, selection) {
  return request('/api/research', { method: 'POST', body: withChoices(details, selection), timeoutMs: SLOW });
}

// Is this listing suspicious?  details: { url, details, market, currency }
export function checkListing(details, selection) {
  return request('/api/listing-check', { method: 'POST', body: withChoices(details, selection), timeoutMs: SLOW });
}

// One current price for a product, nothing saved.
// product: { name, url, currency, market }
export function priceCheck(product) {
  return request('/api/price-check', { method: 'POST', body: withChoices(product), timeoutMs: SLOW });
}

// The price tracker, when the server keeps it (Supabase connected).
export const getWatchlist = () => request('/api/watchlist');
export const addWatch = (product) => request('/api/watchlist', { method: 'POST', body: withChoices(product) });
export const removeWatch = (id) => request(`/api/watchlist/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const checkWatch = (id) => request(`/api/watchlist/${encodeURIComponent(id)}/check`, { method: 'POST', body: {}, timeoutMs: SLOW });

export const getModels = () => request('/api/models');
export const getHealth = () => request('/api/health', { timeoutMs: 8000 });
export const getHistory = () => request('/api/history');
export const deleteHistoryItem = (id) => request(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const clearHistory = () => request('/api/history', { method: 'DELETE' });
