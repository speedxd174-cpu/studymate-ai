// Where the shopper is buying (market) and what money they pay in (currency).
// The website has a matching copy in frontend/src/config/markets.js — keep
// the two lists in step when you add a country or a currency.

// gl = the two-letter country code sent to the search provider so results
// come from that country's stores.
export const MARKETS = {
  global: { label: 'Worldwide', gl: 'us', currency: 'USD' },
  np: { label: 'Nepal', gl: 'np', currency: 'NPR' },
  in: { label: 'India', gl: 'in', currency: 'INR' },
  pk: { label: 'Pakistan', gl: 'pk', currency: 'PKR' },
  bd: { label: 'Bangladesh', gl: 'bd', currency: 'BDT' },
  lk: { label: 'Sri Lanka', gl: 'lk', currency: 'LKR' },
  us: { label: 'United States', gl: 'us', currency: 'USD' },
  gb: { label: 'United Kingdom', gl: 'gb', currency: 'GBP' },
  ca: { label: 'Canada', gl: 'ca', currency: 'CAD' },
  au: { label: 'Australia', gl: 'au', currency: 'AUD' },
  ae: { label: 'United Arab Emirates', gl: 'ae', currency: 'AED' },
  sg: { label: 'Singapore', gl: 'sg', currency: 'SGD' },
  eu: { label: 'Europe (euro area)', gl: 'de', currency: 'EUR' },
};

export const CURRENCIES = {
  NPR: { label: 'Nepalese rupee', symbol: 'Rs.' },
  INR: { label: 'Indian rupee', symbol: '₹' },
  PKR: { label: 'Pakistani rupee', symbol: 'Rs.' },
  BDT: { label: 'Bangladeshi taka', symbol: '৳' },
  LKR: { label: 'Sri Lankan rupee', symbol: 'Rs.' },
  USD: { label: 'US dollar', symbol: '$' },
  GBP: { label: 'British pound', symbol: '£' },
  EUR: { label: 'Euro', symbol: '€' },
  CAD: { label: 'Canadian dollar', symbol: 'C$' },
  AUD: { label: 'Australian dollar', symbol: 'A$' },
  AED: { label: 'UAE dirham', symbol: 'AED' },
  SGD: { label: 'Singapore dollar', symbol: 'S$' },
};

// What matters most to the shopper. Optional.
export const PRIORITIES = {
  value: 'Best value for money',
  cheapest: 'Lowest price that still does the job',
  performance: 'Best performance, even if it costs more',
  longevity: 'Reliability and long life',
};

// The three research modes. (Checking a listing has its own endpoint.)
export const MODES = {
  recommend: 'Recommend products for my needs and budget',
  compare: 'Compare specific products',
  alternatives: 'Find better alternatives to a product',
};

export const isMarket = (value) => typeof value === 'string' && Object.hasOwn(MARKETS, value);
export const isCurrency = (value) => typeof value === 'string' && Object.hasOwn(CURRENCIES, value);

// "Rs. 80,000 (NPR)". The code in brackets removes any doubt about which
// rupee or dollar is meant.
export function formatMoney(amount, currency) {
  const number = Number(amount);
  if (!Number.isFinite(number)) return '';
  const text = number.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const info = CURRENCIES[currency];
  if (!info) return text;
  const gap = /[A-Za-z.]$/.test(info.symbol) ? ' ' : '';
  return `${info.symbol}${gap}${text} (${currency})`;
}
