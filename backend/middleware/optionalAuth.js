// Optional login: if the shopper sent a Supabase access token, verify it
// and use their account ID as the owner of their history and price tracker. Guests are unaffected.
// Sets req.userId and req.effectiveClientId (user ID wins over browser ID).
// Never fails the request — an invalid/expired token just means "guest".

export function createOptionalAuth(authService) {
  return async function optionalAuth(req, res, next) {
    req.userId = null;
    const header = req.get('authorization') || '';
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (match && authService?.isConfigured()) {
      try {
        req.userId = await authService.verifyToken(match[1].trim());
      } catch {
        req.userId = null;
      }
    }
    req.effectiveClientId = req.userId || req.clientId || null;
    next();
  };
}
