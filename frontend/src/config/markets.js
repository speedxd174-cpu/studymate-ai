// Where the shopper is buying (country) and what money they pay in.
// This mirrors backend/config/markets.js — keep the two lists in step when
// you add a country or a currency. The backend rejects values it does not know.

export const MARKETS = [
  { value: 'global', label: 'Worldwide', currency: 'USD' },
  { value: 'np', label: 'Nepal', currency: 'NPR' },
  { value: 'in', label: 'India', currency: 'INR' },
  { value: 'pk', label: 'Pakistan', currency: 'PKR' },
  { value: 'bd', label: 'Bangladesh', currency: 'BDT' },
  { value: 'lk', label: 'Sri Lanka', currency: 'LKR' },
  { value: 'us', label: 'United States', currency: 'USD' },
  { value: 'gb', label: 'United Kingdom', currency: 'GBP' },
  { value: 'ca', label: 'Canada', currency: 'CAD' },
  { value: 'au', label: 'Australia', currency: 'AUD' },
  { value: 'ae', label: 'United Arab Emirates', currency: 'AED' },
  { value: 'sg', label: 'Singapore', currency: 'SGD' },
  { value: 'eu', label: 'Europe (euro area)', currency: 'EUR' },
];

export const CURRENCIES = [
  { value: 'NPR', label: 'Nepalese rupee', symbol: 'Rs.' },
  { value: 'INR', label: 'Indian rupee', symbol: '₹' },
  { value: 'PKR', label: 'Pakistani rupee', symbol: 'Rs.' },
  { value: 'BDT', label: 'Bangladeshi taka', symbol: '৳' },
  { value: 'LKR', label: 'Sri Lankan rupee', symbol: 'Rs.' },
  { value: 'USD', label: 'US dollar', symbol: '$' },
  { value: 'GBP', label: 'British pound', symbol: '£' },
  { value: 'EUR', label: 'Euro', symbol: '€' },
  { value: 'CAD', label: 'Canadian dollar', symbol: 'C$' },
  { value: 'AUD', label: 'Australian dollar', symbol: 'A$' },
  { value: 'AED', label: 'UAE dirham', symbol: 'AED' },
  { value: 'SGD', label: 'Singapore dollar', symbol: 'S$' },
];

export const PRIORITIES = [
  { value: 'any', label: 'Balanced' },
  { value: 'value', label: 'Best value' },
  { value: 'cheapest', label: 'Lowest price' },
  { value: 'performance', label: 'Performance' },
  { value: 'longevity', label: 'Built to last' },
];

// The four things ShopMate can do. "listing" uses its own backend address;
// the other three are modes of /api/research.
export const MODES = [
  {
    value: 'recommend',
    label: 'Recommend',
    title: 'What should I buy?',
    help: 'Say what you need it for. Add a budget if you have one.',
    placeholder: 'Best laptop for programming under Rs. 80,000',
    action: 'Research',
    busy: 'Researching',
    noun: 'Recommendation',
  },
  {
    value: 'compare',
    label: 'Compare',
    title: 'Which of these is better?',
    help: 'Name two to five products, one per line or separated by "vs".',
    placeholder: 'MacBook Air vs Dell XPS 13',
    action: 'Compare',
    busy: 'Comparing',
    noun: 'Comparison',
  },
  {
    value: 'alternatives',
    label: 'Alternatives',
    title: 'Is there something better?',
    help: 'Name a product you are considering. ShopMate looks for better or cheaper options.',
    placeholder: 'Apple AirPods Pro',
    action: 'Find alternatives',
    busy: 'Searching',
    noun: 'Alternatives',
  },
  {
    value: 'listing',
    label: 'Check a listing',
    title: 'Can I trust this listing?',
    help: "Paste the listing's web address, its text, or both.",
    placeholder: 'Paste what the listing says: product, price, seller, delivery, payment...',
    action: 'Check listing',
    busy: 'Checking',
    noun: 'Listing check',
  },
];

export const modeInfo = (value) => MODES.find((mode) => mode.value === value) || MODES[0];
export const marketInfo = (value) => MARKETS.find((market) => market.value === value) || MARKETS[0];
export const currencyInfo = (value) => CURRENCIES.find((currency) => currency.value === value) || null;

// South Asian prices are written 1,29,999, not 129,999.
const LAKH_GROUPING = new Set(['NPR', 'INR', 'PKR', 'BDT', 'LKR']);

// "Rs. 78,500" / "$1,299.99". Falls back to the bare code for unknown money.
export function formatPrice(amount, currency) {
  const number = Number(amount);
  if (!Number.isFinite(number)) return '';
  const text = number.toLocaleString(LAKH_GROUPING.has(currency) ? 'en-IN' : 'en-US', { maximumFractionDigits: 2 });
  const info = currencyInfo(currency);
  if (!info) return currency ? `${text} ${currency}` : text;
  return /[A-Za-z.]$/.test(info.symbol) ? `${info.symbol} ${text}` : `${info.symbol}${text}`;
}

// A first guess at the shopper's country from their device's time zone, so
// the form starts in the right currency. It stays on the device, and the
// shopper can change it.
const ZONE_MARKETS = [
  [/^Asia\/Kat(h)?mandu$/, 'np'],
  [/^Asia\/(Kolkata|Calcutta)$/, 'in'],
  [/^Asia\/Karachi$/, 'pk'],
  [/^Asia\/Dhaka$/, 'bd'],
  [/^Asia\/Colombo$/, 'lk'],
  [/^Asia\/Dubai$/, 'ae'],
  [/^Asia\/Singapore$/, 'sg'],
  [/^Europe\/(London|Belfast)$/, 'gb'],
  [/^Australia\//, 'au'],
  [/^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|Regina|St_Johns|Montreal)$/, 'ca'],
  [/^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Indiana\/.*|Kentucky\/.*)|Pacific\/Honolulu)$/, 'us'],
  [/^Europe\/(Berlin|Paris|Madrid|Rome|Amsterdam|Brussels|Vienna|Dublin|Lisbon|Helsinki|Athens|Luxembourg)$/, 'eu'],
];

export function guessMarket() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    return ZONE_MARKETS.find(([pattern]) => pattern.test(zone))?.[1] || 'global';
  } catch {
    return 'global';
  }
}
