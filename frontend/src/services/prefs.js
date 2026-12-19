// Remembers the shopper's country and currency on this device, so they are
// not asked again on every visit. Nothing here leaves the browser.

import { MARKETS, CURRENCIES, guessMarket, marketInfo } from '../config/markets.js';

const STORAGE_KEY = 'shopmate.prefs';

export function loadPrefs() {
  let saved = {};
  try {
    saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}') || {};
  } catch {
    saved = {};
  }

  const market = MARKETS.some((item) => item.value === saved.market) ? saved.market : guessMarket();
  const currency = CURRENCIES.some((item) => item.value === saved.currency) ? saved.currency : marketInfo(market).currency;
  return { market, currency };
}

export function savePrefs(prefs) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage can be blocked (for example in private browsing). Carry on.
  }
}
