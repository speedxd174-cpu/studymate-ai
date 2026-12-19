// Verifies Supabase Auth access tokens on the server.
// Shoppers may log in with email + password (Supabase Auth email only — no
// OAuth profile access). Guests keep working with their anonymous browser
// ID. A verified user ID replaces the browser ID as the owner, so history
// and the price tracker follow the shopper across devices. Never throws.

import { createClient } from '@supabase/supabase-js';

export function createAuthService(supabaseConfig) {
  let client = null;

  const isConfigured = () => Boolean(supabaseConfig?.url && supabaseConfig?.secretKey);

  function getClient() {
    if (!isConfigured()) return null;
    client ??= createClient(supabaseConfig.url, supabaseConfig.secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    return client;
  }

  return {
    isConfigured,
    async verifyToken(token) {
      const supabase = getClient();
      if (!supabase || !token) return null;
      try {
        const { data, error } = await supabase.auth.getUser(token);
        return error ? null : (data?.user?.id || null);
      } catch {
        return null;
      }
    },
  };
}
