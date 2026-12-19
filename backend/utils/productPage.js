// Reads the facts a store publishes about a product out of its page's HTML:
// the name, the price, the currency, the seller. Most online stores publish
// these in a machine-readable block ("JSON-LD" structured data, the same
// data search engines read), so no guessing or AI is needed.

const MAX_PRICE = 1e12;

// Turns "Rs. 1,29,999.00", "$1,299.00", "1.299,00 €" or 79999 into a number.
// machine: true is for values from structured data, where a single dot is
// always the decimal point ("1299.500").
export function parsePrice(value, { machine = false } = {}) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 && value < MAX_PRICE ? value : null;
  if (typeof value !== 'string') return null;

  // Keep the first run that looks like a number (digits with , . or spaces).
  const match = value.replace(/\u00a0/g, ' ').match(/\d[\d.,' ]*/);
  if (!match) return null;
  let text = match[0].replace(/[' ]/g, '').replace(/[.,]+$/, '');
  if (!text) return null;

  const dots = (text.match(/\./g) || []).length;
  const commas = (text.match(/,/g) || []).length;

  if (dots > 0 && commas > 0) {
    // Both present: whichever comes last is the decimal mark.
    if (text.lastIndexOf('.') > text.lastIndexOf(',')) text = text.replace(/,/g, '');
    else text = text.replace(/\./g, '').replace(',', '.');
  } else if (commas > 0) {
    // Only commas: "1,299" and "1,29,999" are thousands; "12,50" is decimal.
    if (/^\d{1,3}(,\d{2,3})*,\d{3}$/.test(text)) text = text.replace(/,/g, '');
    else if (commas === 1 && /,\d{1,2}$/.test(text)) text = text.replace(',', '.');
    else text = text.replace(/,/g, '');
  } else if (dots > 1) {
    // "1.299.000": dots as thousands.
    text = text.replace(/\./g, '');
  } else if (dots === 1 && !machine && /^\d{1,3}\.\d{3}$/.test(text)) {
    // "79.999" typed by a person usually means seventy-nine thousand.
    text = text.replace('.', '');
  }

  const number = Number(text);
  return Number.isFinite(number) && number > 0 && number < MAX_PRICE ? number : null;
}

function decodeEntities(text) {
  return String(text ?? '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => codePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/gi, (_, num) => codePoint(Number(num)));
}

function codePoint(code) {
  try {
    return String.fromCodePoint(code);
  } catch {
    return '';
  }
}

const tidy = (text, max = 300) => decodeEntities(text).replace(/\s+/g, ' ').trim().slice(0, max);

const asText = (value) => {
  if (typeof value === 'string') return tidy(value);
  if (typeof value === 'number') return String(value);
  if (value && typeof value === 'object' && typeof value.name === 'string') return tidy(value.name);
  return '';
};

// <meta property="og:title" content="..."> and friends, as a lookup table.
function readMetaTags(html) {
  const meta = {};
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attributes = {};
    for (const [, name, double, single, bare] of tag.matchAll(/([a-z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)) {
      attributes[name.toLowerCase()] = double ?? single ?? bare ?? '';
    }
    const key = (attributes.property || attributes.name || attributes.itemprop || '').toLowerCase();
    if (key && attributes.content !== undefined && meta[key] === undefined) meta[key] = attributes.content;
  }
  return meta;
}

// Every JSON-LD object on the page, flattened (stores nest them in "@graph").
function readJsonLd(html) {
  const nodes = [];
  const visit = (value, depth = 0) => {
    if (!value || depth > 6) return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    if (typeof value !== 'object') return;
    nodes.push(value);
    if (value['@graph']) visit(value['@graph'], depth + 1);
    if (value.mainEntity) visit(value.mainEntity, depth + 1);
  };

  for (const [, body] of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    const text = body.replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '').replace(/^\s*<!--|-->\s*$/g, '').trim();
    if (!text) continue;
    try {
      visit(JSON.parse(text));
    } catch {
      // A store published broken JSON. Skip it.
    }
  }
  return nodes;
}

const isType = (node, wanted) => {
  const type = node?.['@type'];
  return Array.isArray(type) ? type.includes(wanted) : type === wanted;
};

// The cheapest valid offer in a product's "offers" (one offer, a list of
// offers, or an AggregateOffer with a lowPrice).
function readOffer(offers) {
  const list = Array.isArray(offers) ? offers : offers ? [offers] : [];
  let best = null;

  for (const offer of list) {
    if (!offer || typeof offer !== 'object') continue;
    const spec = Array.isArray(offer.priceSpecification) ? offer.priceSpecification[0] : offer.priceSpecification;
    const price = parsePrice(offer.price ?? offer.lowPrice ?? spec?.price, { machine: true });
    if (!price) continue;
    if (!best || price < best.price) {
      best = {
        price,
        currency: asText(offer.priceCurrency ?? spec?.priceCurrency).toUpperCase().slice(0, 3),
        availability: asText(offer.availability).replace(/^https?:\/\/schema\.org\//i, ''),
        seller: asText(offer.seller),
      };
    }
  }
  return best;
}

// The readable words on the page, for the AI to judge (no scripts or tags).
function readVisibleText(html, max = 2500) {
  return tidy(
    html
      .replace(/<(script|style|noscript|svg|template|head)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' '),
    max,
  );
}

// Returns what could be read. Every field is optional:
//   { title, name, brand, price, currency, availability, seller, rating,
//     reviewCount, priceSource: 'structured-data' | 'meta-tags' | null, textSample }
export function extractProductFacts(html) {
  const page = String(html ?? '');
  const meta = readMetaTags(page);
  const facts = { priceSource: null };

  const titleTag = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(page);
  facts.title = tidy(meta['og:title'] || titleTag?.[1] || '', 200);

  const product = readJsonLd(page).find((node) => isType(node, 'Product'));
  if (product) {
    facts.name = asText(product.name);
    facts.brand = asText(product.brand);
    const offer = readOffer(product.offers);
    if (offer) {
      Object.assign(facts, offer);
      facts.priceSource = 'structured-data';
    }
    const rating = product.aggregateRating;
    if (rating && typeof rating === 'object') {
      facts.rating = asText(rating.ratingValue);
      facts.reviewCount = asText(rating.reviewCount ?? rating.ratingCount);
    }
  }

  // Fallback: price tags used by Facebook/Open Graph shops and microdata.
  if (!facts.price) {
    const price = parsePrice(meta['product:price:amount'] ?? meta['og:price:amount'] ?? meta.price, { machine: true });
    if (price) {
      facts.price = price;
      facts.currency = tidy(meta['product:price:currency'] ?? meta['og:price:currency'] ?? meta.pricecurrency ?? '').toUpperCase().slice(0, 3);
      facts.priceSource = 'meta-tags';
    }
  }

  if (!/^[A-Z]{3}$/.test(facts.currency || '')) facts.currency = '';
  facts.textSample = readVisibleText(page);

  // Drop empty fields so callers can test them simply.
  for (const key of Object.keys(facts)) {
    if (facts[key] === '' || facts[key] === undefined) delete facts[key];
  }
  return facts;
}
