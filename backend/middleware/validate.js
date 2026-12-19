// Checks every request before we spend a web search or an AI request on it.
// The website checks too, for instant feedback, but the backend never trusts
// the browser.

import { AppError } from '../utils/AppError.js';
import { CURRENCIES, MARKETS, MODES, PRIORITIES, isCurrency, isMarket } from '../config/markets.js';

const MIN_QUERY_LENGTH = 3;
export const MAX_DETAILS_LENGTH = 4000; // pasted listing text
export const MAX_URL_LENGTH = 2000;
const MAX_NAME_LENGTH = 200;
const MAX_AMOUNT = 1e10;

const isBlank = (value) => value === undefined || value === null || value === '';

// Removes invisible control characters, then spaces at both ends.
const tidy = (text) => text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();

function readQuery(value, maxLength) {
  if (value === undefined || value === null) {
    throw new AppError(400, 'EMPTY_QUERY', 'Tell ShopMate what you are looking for first.');
  }
  if (typeof value !== 'string') {
    throw new AppError(400, 'INVALID_QUERY', 'The request must be text.');
  }
  const query = tidy(value);
  if (query.length === 0) {
    throw new AppError(400, 'EMPTY_QUERY', 'Tell ShopMate what you are looking for first.');
  }
  if (query.length < MIN_QUERY_LENGTH) {
    throw new AppError(400, 'QUERY_TOO_SHORT', 'Add a little more detail so ShopMate can research it.');
  }
  if (query.length > maxLength) {
    throw new AppError(400, 'QUERY_TOO_LONG', `Requests can be up to ${maxLength} characters. Yours has ${query.length}.`);
  }
  return query;
}

// One of a fixed list of choices, or undefined when left out.
function readChoice(value, choices, code, label) {
  if (isBlank(value)) return undefined;
  if (typeof value !== 'string' || !Object.hasOwn(choices, value)) {
    throw new AppError(400, code, `${label} must be one of: ${Object.keys(choices).join(', ')}.`);
  }
  return value;
}

// A positive amount of money, or undefined when left out. Accepts 80000,
// "80000" and "80,000".
function readAmount(value, code, label) {
  if (isBlank(value)) return undefined;
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value.replace(/[,\s]/g, '')) : NaN;
  if (!Number.isFinite(number) || number <= 0 || number > MAX_AMOUNT) {
    throw new AppError(400, code, `${label} must be a number greater than zero.`);
  }
  return number;
}

// A web address, or undefined when left out. Only http(s) links are accepted.
function readUrl(value) {
  if (isBlank(value)) return undefined;
  const invalid = () => new AppError(400, 'INVALID_URL', 'That does not look like a web address. It should start with https://');
  if (typeof value !== 'string') throw invalid();

  let text = value.trim();
  if (text.length > MAX_URL_LENGTH) throw invalid();
  // People often paste "www.shop.com/item" without the https:// part.
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text) && /^[^\s/]+\.[^\s/]+/.test(text)) text = `https://${text}`;

  try {
    const url = new URL(text);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw invalid();
    if (!url.hostname.includes('.') && !url.hostname.includes(':')) throw invalid();
    return url.href;
  } catch {
    throw invalid();
  }
}

// Optional AI provider/model selection (both or neither; the AI chain checks
// the pair against the verified catalogue).
function readSelectionField(value) {
  if (isBlank(value)) return undefined;
  if (typeof value !== 'string') {
    throw new AppError(400, 'INVALID_MODEL_SELECTION', 'AI provider and model must be text.');
  }
  const trimmed = value.trim();
  // Cloudflare model IDs start with "@cf/", so allow a leading "@" too.
  if (trimmed.length > 100 || !/^[A-Za-z0-9@][A-Za-z0-9._\-/:@~]*$/.test(trimmed)) {
    throw new AppError(400, 'INVALID_MODEL_SELECTION', 'AI provider and model must be text.');
  }
  return trimmed;
}

// The settings every kind of request shares.
function readShared(body) {
  const market = readChoice(body.market, MARKETS, 'INVALID_MARKET', 'Country') || 'global';
  const currency = readChoice(body.currency, CURRENCIES, 'INVALID_CURRENCY', 'Currency');
  return {
    market,
    currency,
    provider: readSelectionField(body.provider),
    model: readSelectionField(body.model),
  };
}

// "MacBook Air M3 vs Dell XPS 13" or one product per line -> a list of names.
export function splitProducts(text) {
  const split = (pattern) => text
    .split(pattern)
    // Drop list markers such as "- " or "1. " from the start of a line.
    .map((name) => name.replace(/^\s*(?:[-*•]\s+|\d{1,2}[.)]\s+)/, '').trim())
    .filter((name) => name.length >= 2);

  const products = split(/\n|;|\s+(?:vs\.?|versus)\s+/i);
  // "iPhone 15, Galaxy S24" on one line: fall back to commas.
  return products.length >= 2 ? products : split(/,/);
}

// POST /api/research
export function createResearchValidator({ maxQueryLength }) {
  return function validateResearch(req, res, next) {
    const body = req.body ?? {};
    const query = readQuery(body.query, maxQueryLength);
    const mode = readChoice(body.mode, MODES, 'INVALID_MODE', 'Mode') || 'recommend';
    const shared = readShared(body);

    let products;
    if (mode === 'compare') {
      products = [...new Set(splitProducts(query))];
      if (products.length < 2) {
        throw new AppError(400, 'NEED_TWO_PRODUCTS', 'Name at least two products to compare, one per line or separated by "vs".');
      }
      if (products.length > 5) {
        throw new AppError(400, 'TOO_MANY_PRODUCTS', 'Compare up to five products at a time.');
      }
    }

    const budget = readAmount(body.budget, 'INVALID_BUDGET', 'Budget');

    req.validated = {
      ...shared,
      // A budget without a currency would be meaningless, so fall back to
      // the currency of the chosen country.
      currency: shared.currency || (budget ? MARKETS[shared.market].currency : undefined),
      mode,
      query,
      products,
      budget,
      priority: readChoice(body.priority, PRIORITIES, 'INVALID_PRIORITY', 'Priority'),
    };
    next();
  };
}

// POST /api/listing-check
export function validateListing(req, res, next) {
  const body = req.body ?? {};
  const url = readUrl(body.url);

  let details;
  if (!isBlank(body.details)) {
    if (typeof body.details !== 'string') {
      throw new AppError(400, 'INVALID_DETAILS', 'The listing details must be text.');
    }
    details = tidy(body.details);
    if (details.length > MAX_DETAILS_LENGTH) {
      throw new AppError(400, 'DETAILS_TOO_LONG', `Listing details can be up to ${MAX_DETAILS_LENGTH} characters. Yours has ${details.length}.`);
    }
  }

  if (!url && !details) {
    throw new AppError(400, 'EMPTY_LISTING', 'Paste the listing\'s web address, or its details, first.');
  }

  req.validated = { ...readShared(body), url, details: details || undefined };
  next();
}

// A product to track or price-check: POST /api/price-check, POST /api/watchlist
export function validateProduct(req, res, next) {
  const body = req.body ?? {};

  if (isBlank(body.name)) {
    throw new AppError(400, 'EMPTY_NAME', 'Give the product a name first.');
  }
  if (typeof body.name !== 'string') {
    throw new AppError(400, 'INVALID_NAME', 'The product name must be text.');
  }
  const name = tidy(body.name).replace(/\s+/g, ' ');
  if (name.length < 2) {
    throw new AppError(400, 'EMPTY_NAME', 'Give the product a name first.');
  }
  if (name.length > MAX_NAME_LENGTH) {
    throw new AppError(400, 'NAME_TOO_LONG', `Product names can be up to ${MAX_NAME_LENGTH} characters.`);
  }

  const market = readChoice(body.market, MARKETS, 'INVALID_MARKET', 'Country') || 'global';
  const currency = readChoice(body.currency, CURRENCIES, 'INVALID_CURRENCY', 'Currency') || MARKETS[market].currency;

  req.validated = {
    name,
    url: readUrl(body.url),
    market,
    currency,
    targetPrice: readAmount(body.targetPrice, 'INVALID_TARGET_PRICE', 'Target price'),
  };
  next();
}

export { isCurrency, isMarket };
