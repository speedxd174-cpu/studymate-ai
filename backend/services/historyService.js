// Saves and loads question history in Supabase (a hosted PostgreSQL database).
// This is the only file that uses the Supabase secret key.
//
// History is optional: until SUPABASE_URL and SUPABASE_SECRET_KEY are set,
// isConfigured() returns false and the app simply answers without saving.
//
// Every row carries a "client_id": a random ID created in the student's
// browser. We always filter by it, so one browser can only see and delete the
// rows it created. No names, emails or IP addresses are stored.

import { createClient } from '@supabase/supabase-js';
import { AppError } from '../utils/AppError.js';

const TABLE = 'questions';
const COLUMNS = 'id, question, answer, model, created_at';

export function createHistoryService({ url, secretKey }) {
  let db = null;

  if (url && secretKey) {
    try {
      db = createClient(url, secretKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    } catch (error) {
      console.error(`[history] Supabase is switched off: ${error.message}. Check SUPABASE_URL in backend/.env.`);
    }
  }

  function requireDb() {
    if (!db) {
      throw new AppError(503, 'HISTORY_NOT_CONFIGURED', "History isn't switched on yet.", {
        hint: 'Add SUPABASE_URL and SUPABASE_SECRET_KEY to backend/.env, then restart the backend.',
      });
    }
    return db;
  }

  function databaseError(action, error) {
    return new AppError(502, 'HISTORY_ERROR', `StudyMate couldn't ${action} your history. Please try again.`, {
      hint: `Supabase error: ${error.message}${error.code ? ` (code ${error.code})` : ''}. Check that the "questions" table exists (backend/database/schema.sql) and that the Supabase keys are correct.`,
    });
  }

  const toItem = (row) => ({
    id: row.id,
    question: row.question,
    answer: row.answer,
    model: row.model,
    createdAt: row.created_at,
  });

  return {
    isConfigured: () => Boolean(db),

    async save({ clientId, question, answer, model }) {
      const { data, error } = await requireDb()
        .from(TABLE)
        .insert({ client_id: clientId, question, answer, model })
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

    // Deletes one saved question, but only if it belongs to this browser.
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

    // Deletes everything this browser has saved.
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
