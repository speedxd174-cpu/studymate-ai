// The price tracker's storage: the products a shopper is watching, and every
// price reading taken for them. Kept in Supabase, in two tables:
//
//   tracked_products   one row per watched product
//   price_points       one row per price reading (the price history)
//
// Like history, this is optional. Without a database the website keeps the
// watchlist in the shopper's own browser instead (see the frontend's
// services/watchlist.js), and only the daily automatic check is unavailable.
//
// Every product row carries the owner's "client_id" and every query filters
// by it, so one shopper can never see or change another's watchlist.

import { AppError } from '../utils/AppError.js';
import { openDatabase } from './historyService.js';

const PRODUCTS = 'tracked_products';
const POINTS = 'price_points';
const PRODUCT_COLUMNS = 'id, name, url, currency, market, target_price, last_checked_at, created_at';
const POINT_COLUMNS = 'id, product_id, price, currency, store, source_url, method, confidence, checked_at';

export const MAX_TRACKED = 25; // products per shopper
const MAX_POINTS = 90; // readings shown per product

export function createWatchlistService(supabaseConfig) {
  const db = openDatabase(supabaseConfig, 'watchlist');

  function requireDb() {
    if (!db) {
      throw new AppError(503, 'WATCHLIST_NOT_CONFIGURED', "Saved price tracking isn't switched on yet.", {
        hint: 'Add SUPABASE_URL and SUPABASE_SECRET_KEY to backend/.env, then restart the backend.',
      });
    }
    return db;
  }

  function databaseError(action, error) {
    return new AppError(502, 'WATCHLIST_ERROR', `ShopMate couldn't ${action} your price tracker. Please try again.`, {
      hint: `Supabase error: ${error.message}${error.code ? ` (code ${error.code})` : ''}. Check that the "${PRODUCTS}" and "${POINTS}" tables exist (backend/database/schema.sql) and that the Supabase keys are correct.`,
    });
  }

  const toPoint = (row) => ({
    price: Number(row.price),
    currency: row.currency,
    store: row.store || '',
    url: row.source_url || '',
    method: row.method,
    confidence: row.confidence || '',
    checkedAt: row.checked_at,
  });

  const toItem = (row, points = []) => ({
    id: row.id,
    name: row.name,
    url: row.url || '',
    currency: row.currency,
    market: row.market,
    targetPrice: row.target_price === null || row.target_price === undefined ? null : Number(row.target_price),
    lastCheckedAt: row.last_checked_at || null,
    createdAt: row.created_at,
    points,
  });

  // The readings for a set of products, oldest first, grouped by product.
  async function pointsFor(productIds) {
    const grouped = new Map(productIds.map((id) => [id, []]));
    if (productIds.length === 0) return grouped;

    const { data, error } = await requireDb()
      .from(POINTS)
      .select(POINT_COLUMNS)
      .in('product_id', productIds)
      .order('checked_at', { ascending: false })
      .limit(productIds.length * MAX_POINTS);
    if (error) throw databaseError('load', error);

    for (const row of data) {
      const list = grouped.get(row.product_id);
      if (list && list.length < MAX_POINTS) list.unshift(toPoint(row));
    }
    return grouped;
  }

  async function findRow(clientId, id) {
    const { data, error } = await requireDb()
      .from(PRODUCTS)
      .select(PRODUCT_COLUMNS)
      .eq('id', id)
      .eq('client_id', clientId)
      .limit(1);
    if (error) throw databaseError('load', error);
    return data[0] || null;
  }

  return {
    isConfigured: () => Boolean(db),

    async list(clientId) {
      const { data, error } = await requireDb()
        .from(PRODUCTS)
        .select(PRODUCT_COLUMNS)
        .eq('client_id', clientId)
        .order('created_at', { ascending: false })
        .limit(MAX_TRACKED);
      if (error) throw databaseError('load', error);

      const points = await pointsFor(data.map((row) => row.id));
      return data.map((row) => toItem(row, points.get(row.id)));
    },

    // One product with its readings, or null when it is not this shopper's.
    async get(clientId, id) {
      const row = await findRow(clientId, id);
      if (!row) return null;
      const points = await pointsFor([row.id]);
      return toItem(row, points.get(row.id));
    },

    async add(clientId, { name, url, currency, market, targetPrice }) {
      const existing = await requireDb().from(PRODUCTS).select('id').eq('client_id', clientId).limit(MAX_TRACKED + 1);
      if (existing.error) throw databaseError('load', existing.error);
      if (existing.data.length >= MAX_TRACKED) {
        throw new AppError(409, 'WATCHLIST_FULL', `You can track up to ${MAX_TRACKED} products. Remove one to add another.`);
      }

      const { data, error } = await requireDb()
        .from(PRODUCTS)
        .insert({
          client_id: clientId,
          name,
          url: url || null,
          currency,
          market,
          target_price: targetPrice ?? null,
        })
        .select(PRODUCT_COLUMNS)
        .single();
      if (error) throw databaseError('save to', error);
      return toItem(data);
    },

    // Deletes a product (its readings go with it), if it is this shopper's.
    async remove(clientId, id) {
      const { data, error } = await requireDb()
        .from(PRODUCTS)
        .delete()
        .eq('id', id)
        .eq('client_id', clientId)
        .select('id');
      if (error) throw databaseError('delete from', error);
      return data.length;
    },

    // Records the outcome of a price check: always the time, and the price
    // when one was found.
    async record(productId, reading) {
      const database = requireDb();

      if (reading.found) {
        const { error } = await database.from(POINTS).insert({
          product_id: productId,
          price: reading.price,
          currency: reading.currency,
          store: reading.store || null,
          source_url: reading.url || null,
          method: reading.method,
          confidence: reading.confidence || null,
          checked_at: reading.checkedAt,
        });
        if (error) throw databaseError('save to', error);
      }

      const { error } = await database
        .from(PRODUCTS)
        .update({ last_checked_at: reading.checkedAt })
        .eq('id', productId);
      if (error) throw databaseError('update', error);
    },

    // For the daily automatic check: the products that have waited longest,
    // across all shoppers. Never-checked products come first.
    async listOldestChecked(limit = 40) {
      const { data, error } = await requireDb()
        .from(PRODUCTS)
        .select(PRODUCT_COLUMNS)
        .order('last_checked_at', { ascending: true, nullsFirst: true })
        .limit(limit);
      if (error) throw databaseError('load', error);
      return data.map((row) => toItem(row));
    },
  };
}
