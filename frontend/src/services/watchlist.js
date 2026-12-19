// The price tracker's list of products, wherever it is kept.
//
//   'server'   The backend has a database (Supabase). The list is saved
//              there, follows a logged-in shopper between devices, and can
//              be re-checked automatically every day.
//   'browser'  No database. The list is kept in this browser's own storage
//              and prices are checked when the shopper asks.
//
// The Tracker page uses the functions below and does not need to know which
// of the two is in use. A tracked product always looks like:
//   { id, name, url, currency, market, targetPrice, createdAt, lastCheckedAt,
//     points: [{ price, currency, store, url, method, confidence, checkedAt }] }

import { addWatch, checkWatch, getWatchlist, priceCheck, removeWatch } from './api.js';

const STORAGE_KEY = 'shopmate.watchlist';
export const MAX_TRACKED = 25;
const MAX_POINTS = 90;

function readLocal() {
  try {
    const items = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(items) ? items.filter((item) => item && item.id && item.name) : [];
  } catch {
    return [];
  }
}

function writeLocal(items) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

function newId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

// Returns { storage, items, limit }. Never throws: if the server cannot be
// reached, the browser's own list is shown.
export async function loadWatchlist() {
  try {
    const data = await getWatchlist();
    if (data.configured) return { storage: 'server', items: data.items, limit: data.limit || MAX_TRACKED };
  } catch {
    // Fall through to the browser's list.
  }
  return { storage: 'browser', items: readLocal(), limit: MAX_TRACKED };
}

export async function addTracked(storage, product) {
  if (storage === 'server') return (await addWatch(product)).item;

  const items = readLocal();
  if (items.length >= MAX_TRACKED) {
    throw new Error(`You can track up to ${MAX_TRACKED} products. Remove one to add another.`);
  }
  const item = {
    id: newId(),
    name: product.name.trim(),
    url: product.url || '',
    currency: product.currency,
    market: product.market,
    targetPrice: product.targetPrice ? Number(product.targetPrice) : null,
    createdAt: new Date().toISOString(),
    lastCheckedAt: null,
    points: [],
  };
  if (!writeLocal([item, ...items])) {
    throw new Error("This browser won't let ShopMate save the list (private browsing?).");
  }
  return item;
}

export async function removeTracked(storage, id) {
  if (storage === 'server') {
    await removeWatch(id);
    return;
  }
  writeLocal(readLocal().filter((item) => item.id !== id));
}

// Checks the price now. Returns { item, reading }: the updated product and
// what the check found ({ found: false, message } when no price turned up).
export async function checkTracked(storage, product) {
  if (storage === 'server') {
    const data = await checkWatch(product.id);
    return { item: data.item, reading: data.reading };
  }

  const { reading } = await priceCheck({
    name: product.name,
    url: product.url,
    currency: product.currency,
    market: product.market,
  });

  const items = readLocal();
  const stored = items.find((item) => item.id === product.id) || product;
  const updated = { ...stored, lastCheckedAt: reading.checkedAt };
  if (reading.found) {
    const point = {
      price: reading.price,
      currency: reading.currency || stored.currency,
      store: reading.store || '',
      url: reading.url || '',
      method: reading.method,
      confidence: reading.confidence || '',
      checkedAt: reading.checkedAt,
    };
    updated.points = [...(stored.points || []), point].slice(-MAX_POINTS);
  }
  writeLocal(items.map((item) => (item.id === updated.id ? updated : item)));
  return { item: updated, reading };
}
