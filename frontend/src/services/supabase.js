// Supabase client — used ONLY for student login (email + password).
// It uses the public publishable (anon) key, which is safe in the browser:
// Row Level Security on the database blocks all direct data access, and the
// backend uses the separate secret key on the server only.
//
// No Google/GitHub OAuth is offered here on purpose: login never grants any
// provider access to personal accounts, inboxes, files or contacts.

import { createClient } from '@supabase/supabase-js';

const url = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const supabase = url && anonKey ? createClient(url, anonKey) : null;

export async function getAccessToken() {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || null;
  } catch {
    return null;
  }
}
