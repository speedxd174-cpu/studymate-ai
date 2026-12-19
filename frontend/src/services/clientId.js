// A random, anonymous ID for this browser. It lets ShopMate show "your"
// history and price tracker without asking anyone to create an account. It
// contains no personal information: it is just a random number.

const STORAGE_KEY = 'shopmate.clientId';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let cachedId = null;

function createUuid() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();

  // Fallback for older browsers: build a version-4 UUID from random bytes.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function getClientId() {
  if (cachedId) return cachedId;

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored && UUID_PATTERN.test(stored)) {
      cachedId = stored;
      return cachedId;
    }
  } catch {
    // Storage can be blocked (for example in private browsing). Carry on.
  }

  cachedId = createUuid();

  try {
    window.localStorage.setItem(STORAGE_KEY, cachedId);
  } catch {
    // Without storage the ID lasts until the page is closed.
  }

  return cachedId;
}
