// Saves and loads research history in Supabase (a hosted PostgreSQL database).
//
// History is optional: until SUPABASE_URL and SUPABASE_SECRET_KEY are set,
// isConfigured() returns false and the app simply answers without saving.
//
// Every row carries a "client_id": a random ID created in the shopper's
// browser (or their account ID when logged in). We always filter by it, so
// one shopper can only see and delete the rows they created. No names,
// emails or IP addresses are stored.

import { createClient } from '@supabase/supabase-js';
import { AppError } from '../utils/AppError.js';

const TABLE = 'research_history';
const COLUMNS = 'id, mode, query, report, model, meta, created_at';

// One shared way to open the database, used by history and the watchlist.
export function openDatabase({ url, secretKey }, label) {
  if (!url || !secretKey) return null;
  try {
    return createClient(url, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } catch (error) {
    console.error(`[${label}] Supabase is switched off: ${error.message}. Check SUPABASE_URL in backend/.env.`);
    return null;
  }
}

export function createHistoryService(supabaseConfig) {
  const db = openDatabase(supabaseConfig, 'history');

  function requireDb() {
    if (!db) {
      throw new AppError(503, 'HISTORY_NOT_CONFIGURED', "History isn't switched on yet.", {
        hint: 'Add SUPABASE_URL and SUPABASE_SECRET_KEY to backend/.env, then restart the backend.',
      });
    }
    return db;
  }

  function databaseError(action, error) {
    return new AppError(502, 'HISTORY_ERROR', `ShopMate couldn't ${action} your history. Please try again.`, {
      hint: `Supabase error: ${error.message}${error.code ? ` (code ${error.code})` : ''}. Check that the "${TABLE}" table exists (backend/database/schema.sql) and that the Supabase keys are correct.`,
    });
  }

  const toItem = (row) => ({
    id: row.id,
    mode: row.mode,
    query: row.query,
    report: row.report,
    model: row.model,
    meta: row.meta || {},
    createdAt: row.created_at,
  });

  return {
    isConfigured: () => Boolean(db),

    async save({ clientId, mode, query, report, model, meta = {} }) {
      const { data, error } = await requireDb()
        .from(TABLE)
        .insert({ client_id: clientId, mode, query, report, model, meta })
        .select(COLUMNS)
        .single();
      if (error) throw databaseError('save', error);
      return toItem(data);
    },

    async list(clientId, limit = 50) {
      const { data, error } = await requireDb()
        .from(TABLE)
        .select(COLUMNS)
        .eq('client_id', clientId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw databaseError('load', error);
      return data.map(toItem);
    },

    // Deletes one saved report, but only if it belongs to this shopper.
    async remove(clientId, id) {
      const { data, error } = await requireDb()
        .from(TABLE)
        .delete()
        .eq('id', id)
        .eq('client_id', clientId)
        .select('id');
      if (error) throw databaseError('delete from', error);
      return data.length;
    },

    // Deletes everything this shopper has saved.
    async clear(clientId) {
      const { data, error } = await requireDb()
        .from(TABLE)
        .delete()
        .eq('client_id', clientId)
        .select('id');
      if (error) throw databaseError('clear', error);
      return data.length;
    },
  };
}
