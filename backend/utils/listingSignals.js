// Automatic warning-sign checks for a shop listing. These are plain rules —
// no AI — so the same listing always gives the same result and every warning
// can be explained in one sentence.
//
// A "signal" is one finding:
//   { id, severity: 'high' | 'medium' | 'low' | 'info', title, detail }
//
// A signal is a reason to look closer, not a verdict. Honest shops trip some
// of these rules, and a careful scammer can avoid all of them.

// Well-known shops and brands that fake stores like to imitate.
const BRANDS = [
  'amazon', 'flipkart', 'daraz', 'ebay', 'walmart', 'aliexpress', 'alibaba', 'bestbuy', 'myntra',
  'meesho', 'snapdeal', 'etsy', 'temu', 'shein', 'lazada', 'shopee', 'jumia', 'croma', 'newegg',
  'costco', 'ikea', 'samsung', 'xiaomi', 'oneplus', 'lenovo', 'adidas', 'nike', 'apple',
];

// Web address endings that are very cheap and often used by short-lived shops.
const CHEAP_ENDINGS = new Set(['top', 'xyz', 'icu', 'click', 'buzz', 'cyou', 'cfd', 'sbs', 'vip', 'rest', 'monster', 'quest', 'bond']);

const LINK_SHORTENERS = new Set(['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'cutt.ly', 'rb.gy', 'shorturl.at', 'ow.ly', 'rebrand.ly', 'tiny.cc']);

// Second-level endings such as "co.uk" or "com.np", where the shop's own
// name is one step further left.
const SECOND_LEVEL = new Set(['co', 'com', 'net', 'org', 'gov', 'edu', 'ac']);

// "www.shop.daraz.com.np" -> { registrable: "daraz.com.np", name: "daraz" }
export function splitHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  const labels = host.split('.').filter(Boolean);
  // A single word, or a raw number address (IPv4 or IPv6), has no parts to split.
  if (labels.length < 2 || /^\d+(\.\d+){3}$/.test(host) || host.includes(':')) {
    return { host, registrable: host, name: labels.length < 2 ? labels[0] || '' : host, ending: '', subdomain: '' };
  }

  const ending = labels.at(-1);
  const twoLevel = labels.length >= 3 && ending.length === 2 && SECOND_LEVEL.has(labels.at(-2));
  const keep = twoLevel ? 3 : 2;
  return {
    host,
    registrable: labels.slice(-keep).join('.'),
    name: labels.at(-keep),
    ending,
    subdomain: labels.slice(0, -keep).join('.'),
  };
}

// Characters that look alike: "amaz0n", "arnazon", "fIipkart".
const unmask = (text) => text
  .replace(/0/g, 'o').replace(/1/g, 'l').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't')
  .replace(/rn/g, 'm').replace(/vv/g, 'w');

// How many small typing slips turn one word into the other: a wrong, missing
// or extra letter, or two neighbouring letters swapped ("flipkrat").
function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i += 1) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, rows[i - 2][j - 2] + 1);
      }
      rows[i][j] = best;
    }
  }
  return rows[a.length][b.length];
}

// Ordinary words that happen to sit one letter from a brand name.
const NOT_A_MISSPELLING = new Set(['shoppe']);

// Does the address borrow a well-known shop's name without being that shop?
// Returns the most serious finding, or null.
function findBrandSignal({ name, nameWords, subWords, subdomain, registrable }) {
  let mention = null;
  let near = null;

  for (const brand of BRANDS) {
    // "amazon.com.secure-pay.top": the real name is used as a decoy up front.
    if (new RegExp(`(^|\\.)${brand}\\.(com|net|org|in|co|np|uk|us)(\\.|$)`).test(subdomain)) {
      return {
        id: 'brand-decoy',
        severity: 'high',
        title: `Pretends to be ${brand}`,
        detail: `The address starts like ${brand}'s, but the website is really "${registrable}". This is a common trick on fake shop pages.`,
      };
    }

    const words = [name, ...nameWords];

    // "amaz0n", "arnazon": look-alike characters are deliberate.
    const disguised = words.find((word) => word !== brand && unmask(word) === brand);
    if (disguised) {
      return {
        id: 'brand-lookalike',
        severity: 'high',
        title: `Imitates the name ${brand}`,
        detail: `"${disguised}" swaps in look-alike characters to read like "${brand}". Imitation shops do this to borrow a real shop's trust.`,
      };
    }

    // One letter away from a long brand name: "flipkrat", "amazom".
    if (!near && brand.length >= 6) {
      const close = words.find((word) => word !== brand && !NOT_A_MISSPELLING.has(word) && editDistance(word, brand) === 1);
      if (close) {
        near = {
          id: 'brand-near-miss',
          severity: 'medium',
          title: `Very close to the name ${brand}`,
          detail: `"${close}" is one letter away from "${brand}". If you meant to shop at ${brand}, this is not its address.`,
        };
      }
    }

    if (!mention && [...nameWords, ...subWords].includes(brand)) {
      mention = {
        id: 'brand-mention',
        severity: 'medium',
        title: `Uses the name "${brand}" but is not ${brand}'s own site`,
        detail: `The website is "${registrable}". It may be a genuine reseller or an imitation, so check that it is an authorised seller before paying.`,
      };
    }
  }

  return near || mention;
}

export function analyzeUrl(address) {
  const signals = [];
  let url;
  try {
    url = new URL(address);
  } catch {
    return { host: '', registrable: '', signals };
  }

  const parts = splitHost(url.hostname);
  const { host, registrable, name, ending, subdomain } = parts;
  const isIp = /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':');

  if (url.protocol !== 'https:') {
    signals.push({
      id: 'no-https',
      severity: 'medium',
      title: 'No secure connection',
      detail: 'The address starts with http:// instead of https://, so anything you type (card numbers, passwords) is sent unprotected. Genuine shops use https.',
    });
  }

  if (isIp) {
    signals.push({
      id: 'ip-address',
      severity: 'high',
      title: 'Numbers instead of a shop name',
      detail: `The address is a raw number (${host}) rather than a named website. Real shops do not sell from addresses like this.`,
    });
    return { host, registrable: host, signals };
  }

  if (LINK_SHORTENERS.has(registrable)) {
    signals.push({
      id: 'short-link',
      severity: 'medium',
      title: 'Shortened link',
      detail: `${registrable} hides where the link really goes. Open it, then check the address of the page you land on.`,
    });
  }

  if (host.split('.').some((label) => label.startsWith('xn--'))) {
    signals.push({
      id: 'lookalike-letters',
      severity: 'medium',
      title: 'Unusual letters in the address',
      detail: 'The address uses non-English characters, which can be used to imitate a well-known name letter for letter. Compare it carefully with the real shop\'s address.',
    });
  }

  // The words that make up the address, e.g. "amazon-deals.shop" -> amazon, deals.
  const nameWords = name.split('-').filter(Boolean);
  const subWords = subdomain.split(/[.-]/).filter(Boolean);
  const brandSignal = BRANDS.includes(name) ? null : findBrandSignal({ name, nameWords, subWords, subdomain, registrable });
  if (brandSignal) signals.push(brandSignal);

  if (CHEAP_ENDINGS.has(ending)) {
    signals.push({
      id: 'cheap-ending',
      severity: 'low',
      title: `Address ends in .${ending}`,
      detail: `Addresses ending in .${ending} cost very little, so short-lived shops use them a lot. Plenty of honest sites do too. Look for other signs.`,
    });
  }

  if (!name.startsWith('xn--') && ((name.match(/-/g) || []).length >= 3 || name.length > 30)) {
    signals.push({
      id: 'long-name',
      severity: 'low',
      title: 'Long, keyword-stuffed address',
      detail: `"${registrable}" strings several words together. Throwaway shops often pick names like this.`,
    });
  }

  return { host, registrable, signals };
}

// Phrases in the listing text that deserve a second look.
const TEXT_RULES = [
  {
    id: 'unsafe-payment',
    severity: 'high',
    // Either a payment method that is never safe for shopping, or a request
    // to pay/send money by gift card, crypto or bank wire.
    pattern: /\b(western union|moneygram|zelle|cash ?app|friends (?:and|&) family)\b|\b(?:pay(?:ment|ments|ing)?|send|transfer|accept(?:s|ed)?|deposit)\b[^.\n]{0,40}?\b(gift ?cards?|bitcoin|btc|usdt|crypto(?:currency)?|wire transfer)\b/i,
    title: 'Asks for a payment you cannot get back',
    detail: (found) => `The listing mentions paying by "${found}". Payments like this have no buyer protection, so the money is gone if the item never arrives.`,
  },
  {
    id: 'counterfeit-words',
    severity: 'high',
    pattern: /\b(replica|first copy|master copy|mirror copy|1:1 (?:copy|quality)|aaa\+? quality|super copy)\b/i,
    title: 'Words used for counterfeit goods',
    detail: (found) => `"${found}" is how sellers describe imitation products. This is unlikely to be the genuine item.`,
  },
  {
    id: 'huge-discount',
    severity: 'medium',
    pattern: /\b([7-9]\d\s?% ?(?:off|discount))\b/i,
    title: 'Very large discount',
    detail: (found) => `"${found}" is far beyond a normal sale. Check the usual price elsewhere before trusting it.`,
  },
  {
    id: 'chat-app-deal',
    severity: 'low',
    pattern: /\b(whats ?app|telegram|viber|dm (?:me|us)|inbox (?:me|us))\b/i,
    title: 'Orders through a chat app',
    detail: (found) => `The listing points to "${found}". Small shops often sell this way, but a deal made in a chat has no checkout protection. Prefer paying on delivery.`,
  },
  {
    id: 'pressure',
    severity: 'low',
    pattern: /\b(only \d+ left|today only|last chance|hurry|limited time|ends (?:tonight|today|in \d+)|selling fast|act now)\b/i,
    title: 'Pressure to buy quickly',
    detail: (found) => `"${found}" pushes you to decide fast. Take the time to compare anyway.`,
  },
  {
    id: 'no-returns',
    severity: 'low',
    pattern: /\b(no (?:refunds?|returns?|exchanges?|warranty)|all sales (?:are )?final|non[- ]?refundable)\b/i,
    title: 'No returns or refunds',
    detail: (found) => `The listing says "${found}". If the item is faulty or not as described, you may have no way back.`,
  },
  {
    id: 'not-new',
    severity: 'info',
    pattern: /\b(refurbished|renewed|open[- ]box|pre[- ]?owned|second[- ]hand)\b/i,
    title: 'Not a brand-new item',
    detail: (found) => `The listing says "${found}". That is fine if the price reflects it. Compare it with other ${found.toLowerCase()} prices, not with new ones.`,
  },
];

export function analyzeText(text) {
  const content = String(text || '');
  const signals = [];
  for (const rule of TEXT_RULES) {
    const match = rule.pattern.exec(content);
    if (!match) continue;
    // The specific words that tripped the rule (a capture group), tidied.
    const found = (match.slice(1).find(Boolean) || match[0]).replace(/\s+/g, ' ').trim();
    signals.push({ id: rule.id, severity: rule.severity, title: rule.title, detail: rule.detail(found) });
  }
  return signals;
}

// The overall level the automatic checks point to.
//   'high'    at least one serious warning sign
//   'medium'  at least one moderate sign, or three minor ones
//   'low'     only minor signs
//   'none'    nothing found (which is not the same as "safe")
export function riskFromSignals(signals = []) {
  const count = (severity) => signals.filter((signal) => signal.severity === severity).length;
  if (count('high') > 0 || count('medium') >= 3) return 'high';
  if (count('medium') > 0 || count('low') >= 3) return 'medium';
  if (count('low') > 0) return 'low';
  return 'none';
}

const RISK_ORDER = ['none', 'unknown', 'low', 'medium', 'high'];

// The stricter of two levels. An automatic 'none' never overrides the AI's
// view, and an AI 'unknown' never hides an automatic warning.
export function stricterRisk(a, b) {
  return RISK_ORDER.indexOf(a) >= RISK_ORDER.indexOf(b) ? a : b;
}
