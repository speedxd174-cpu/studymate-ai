// Tests for the small building blocks, each on its own: reading prices,
// reading product pages, the listing warning-sign rules, the safe page
// fetcher and the checks on AI-read prices. No AI and no web involved.
//
// Run with:  npm test   (inside the backend folder)

import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { extractProductFacts, parsePrice } from '../utils/productPage.js';
import { analyzeText, analyzeUrl, riskFromSignals, splitHost, stricterRisk } from '../utils/listingSignals.js';
import { guardedLookup, isPublicAddress, parsePublicUrl, safeFetchPage } from '../utils/safeFetch.js';
import { readJsonReply, sourceMentionsPrice, validatePriceReply } from '../services/priceService.js';
import { ageSignal } from '../services/listingService.js';
import { mergeResults } from '../services/searchService.js';
import { readRiskLine } from '../controllers/listingController.js';
import { buildSearchPlan } from '../controllers/researchController.js';
import { splitProducts } from '../middleware/validate.js';
import { formatMoney } from '../config/markets.js';
import { startMockShop } from './helpers/mockShop.js';

describe('Reading prices', () => {
  const cases = [
    ['Rs. 79,999', 79999],
    ['Rs. 1,29,999.00', 129999], // Indian/Nepali digit grouping
    ['$1,299.99', 1299.99],
    ['1.299,00 €', 1299],
    ['12,50', 12.5],
    ['NPR 78500', 78500],
    ['79.999', 79999], // typed by a person: thousands
    ['1.299.000', 1299000],
    [78500, 78500],
  ];
  for (const [input, expected] of cases) {
    test(`${JSON.stringify(input)} is ${expected}`, () => {
      assert.equal(parsePrice(input), expected);
    });
  }

  test('structured data treats a single dot as the decimal point', () => {
    assert.equal(parsePrice('78500.00', { machine: true }), 78500);
    assert.equal(parsePrice('19.999', { machine: true }), 19.999);
  });

  test('things that are not prices give nothing', () => {
    for (const input of ['', 'call for price', null, undefined, 0, -5, Number.NaN, {}, '0']) {
      assert.equal(parsePrice(input), null);
    }
  });
});

describe('Reading a product page', () => {
  const ld = (data) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

  test('reads name, price, currency and seller from structured data', () => {
    const facts = extractProductFacts(`<html><head><title>Laptop | Shop</title>${ld({
      '@type': 'Product',
      name: 'Acer Aspire 7',
      brand: { name: 'Acer' },
      offers: { '@type': 'Offer', price: '78500.00', priceCurrency: 'npr', availability: 'https://schema.org/InStock', seller: { name: 'Shop Ltd' } },
      aggregateRating: { ratingValue: 4.4, reviewCount: 212 },
    })}</head><body><p>Free delivery</p></body></html>`);

    assert.equal(facts.name, 'Acer Aspire 7');
    assert.equal(facts.brand, 'Acer');
    assert.equal(facts.price, 78500);
    assert.equal(facts.currency, 'NPR');
    assert.equal(facts.seller, 'Shop Ltd');
    assert.equal(facts.availability, 'InStock');
    assert.equal(facts.rating, '4.4');
    assert.equal(facts.priceSource, 'structured-data');
    assert.equal(facts.title, 'Laptop | Shop');
  });

  test('finds the product inside an @graph and takes the cheapest offer', () => {
    const facts = extractProductFacts(ld({
      '@graph': [
        { '@type': 'WebSite', name: 'Shop' },
        { '@type': ['Product', 'Thing'], name: 'Phone', offers: [{ price: 520, priceCurrency: 'USD' }, { price: 499, priceCurrency: 'USD' }] },
      ],
    }));
    assert.equal(facts.name, 'Phone');
    assert.equal(facts.price, 499);
  });

  test('uses lowPrice from an AggregateOffer', () => {
    const facts = extractProductFacts(ld({ '@type': 'Product', name: 'TV', offers: { '@type': 'AggregateOffer', lowPrice: '45000', highPrice: '52000', priceCurrency: 'INR' } }));
    assert.equal(facts.price, 45000);
    assert.equal(facts.currency, 'INR');
  });

  test('falls back to price meta tags', () => {
    const facts = extractProductFacts('<meta property="og:title" content="Redmi Note 13"><meta content="34999" property="product:price:amount"><meta property=\'product:price:currency\' content=\'NPR\'>');
    assert.equal(facts.title, 'Redmi Note 13');
    assert.equal(facts.price, 34999);
    assert.equal(facts.currency, 'NPR');
    assert.equal(facts.priceSource, 'meta-tags');
  });

  test('broken structured data and missing prices do not crash it', () => {
    const facts = extractProductFacts('<title>Deal &amp; Steal</title><script type="application/ld+json">{ not json }</script><p>Call us</p>');
    assert.equal(facts.title, 'Deal & Steal');
    assert.equal(facts.price, undefined);
    assert.equal(facts.priceSource, null);
    assert.equal(extractProductFacts(null).price, undefined);
  });

  test('the text sample leaves out scripts and styles', () => {
    const facts = extractProductFacts('<body><style>.a{color:red}</style><h1>Big Sale</h1><script>var hidden = 1;</script><p>Only today</p></body>');
    assert.equal(facts.textSample, 'Big Sale Only today');
  });
});

describe('Listing warning signs: the web address', () => {
  const ids = (address) => analyzeUrl(address).signals.map((signal) => signal.id);

  test("a shop's own address raises nothing", () => {
    for (const address of ['https://www.amazon.in/dp/B0C123', 'https://www.daraz.com.np/products/x.html', 'https://samsung.daraz.com.np/x', 'https://shop.lenovo.com/np', 'https://www.hukut.com/laptop']) {
      assert.deepEqual(ids(address), [], address);
    }
  });

  test('a real brand name used as a decoy in front is a serious sign', () => {
    const result = analyzeUrl('https://amazon.com.secure-pay.top/checkout');
    assert.equal(result.registrable, 'secure-pay.top');
    assert.ok(result.signals.some((signal) => signal.id === 'brand-decoy' && signal.severity === 'high'));
    assert.equal(riskFromSignals(result.signals), 'high');
  });

  test('look-alike characters and near-misses are caught', () => {
    assert.ok(ids('https://amaz0n-deals.shop/p').includes('brand-lookalike'));
    assert.ok(ids('https://flipkrat.com/item').includes('brand-near-miss'));
    assert.ok(ids('https://apple-store-nepal.com/').includes('brand-mention'));
  });

  test('ordinary words near a brand name are left alone', () => {
    assert.deepEqual(ids('https://the-shoppe.com/'), []);
    assert.deepEqual(ids('https://pineapple.com/'), []);
  });

  test('no https, raw numbers, short links and cheap endings are flagged', () => {
    assert.ok(ids('http://example-store.com/').includes('no-https'));
    assert.ok(ids('http://203.0.113.9/shop').includes('ip-address'));
    assert.ok(ids('https://bit.ly/3abc').includes('short-link'));
    assert.ok(ids('https://best-cheap-laptops-sale-online.xyz/').includes('cheap-ending'));
  });

  test('splits two-part endings correctly', () => {
    assert.equal(splitHost('www.shop.daraz.com.np').registrable, 'daraz.com.np');
    assert.equal(splitHost('www.amazon.co.uk').name, 'amazon');
    assert.equal(splitHost('store.example.com').registrable, 'example.com');
  });

  test('something that is not an address gives no signals', () => {
    assert.deepEqual(analyzeUrl('not a url').signals, []);
  });
});

describe('Listing warning signs: the wording', () => {
  const ids = (text) => analyzeText(text).map((signal) => signal.id);

  test('unsafe payments, counterfeit words and huge discounts are flagged', () => {
    const found = ids('iPhone 15 master copy, 85% OFF today only! Payment via USDT or gift cards. WhatsApp us. No refunds.');
    assert.deepEqual(found, ['unsafe-payment', 'counterfeit-words', 'huge-discount', 'chat-app-deal', 'pressure', 'no-returns']);
  });

  test('a product that merely mentions crypto or gift cards is not flagged', () => {
    assert.deepEqual(ids('Ledger hardware wallet. Supports bitcoin and other crypto. Gift cards available in store.'), []);
  });

  test('refurbished stock is noted, not counted as a risk', () => {
    const signals = analyzeText('Refurbished ThinkPad T480, grade A');
    assert.equal(signals[0].id, 'not-new');
    assert.equal(riskFromSignals(signals), 'none');
  });

  test('risk levels combine sensibly', () => {
    const signal = (severity) => ({ severity });
    assert.equal(riskFromSignals([]), 'none');
    assert.equal(riskFromSignals([signal('low')]), 'low');
    assert.equal(riskFromSignals([signal('medium')]), 'medium');
    assert.equal(riskFromSignals([signal('low'), signal('low'), signal('low')]), 'medium');
    assert.equal(riskFromSignals([signal('high')]), 'high');
    assert.equal(stricterRisk('low', 'high'), 'high');
    assert.equal(stricterRisk('unknown', 'none'), 'unknown');
    assert.equal(stricterRisk('unknown', 'low'), 'low');
    assert.equal(stricterRisk('medium', 'none'), 'medium');
  });

  test('website age: new is serious, young is moderate, old is reassuring', () => {
    const now = new Date('2026-12-18T00:00:00Z');
    assert.equal(ageSignal(new Date('2026-11-30T00:00:00Z'), now).severity, 'high');
    assert.match(ageSignal(new Date('2026-11-30T00:00:00Z'), now).detail, /18 days ago/);
    assert.equal(ageSignal(new Date('2026-05-01T00:00:00Z'), now).severity, 'medium');
    assert.equal(ageSignal(new Date('2014-03-01T00:00:00Z'), now).severity, 'info');
    assert.equal(ageSignal(new Date('2027-03-01T00:00:00Z'), now), null);
  });
});

describe("Reading the AI's risk line", () => {
  test('takes the level and removes the line from the report', () => {
    const { risk, report } = readRiskLine('RISK: HIGH\n\n# Listing check: iPhone\n\n## Verdict\nLooks bad.');
    assert.equal(risk, 'high');
    assert.ok(report.startsWith('# Listing check: iPhone'));
    assert.ok(!report.includes('RISK:'));
  });

  test('copes with decoration around the line', () => {
    assert.equal(readRiskLine('**RISK: Medium**\n# Listing check').risk, 'medium');
    assert.equal(readRiskLine('# Listing check\n\nRisk level: LOW\n\n## Verdict').risk, 'low');
  });

  test('no line means unknown, and the report is untouched', () => {
    const { risk, report } = readRiskLine('# Listing check\n\nThe risk here is hard to judge.');
    assert.equal(risk, 'unknown');
    assert.equal(report, '# Listing check\n\nThe risk here is hard to judge.');
  });
});

describe('The safe page fetcher', () => {
  let shop;
  before(async () => { shop = await startMockShop(); });
  after(async () => { await shop.close(); });

  test('knows private addresses from public ones', () => {
    for (const address of ['127.0.0.1', '10.1.2.3', '172.16.0.9', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1', 'not-an-ip']) {
      assert.equal(isPublicAddress(address), false, address);
    }
    for (const address of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) {
      assert.equal(isPublicAddress(address), true, address);
    }
  });

  test('refuses addresses that are not ordinary public websites', () => {
    for (const address of [
      'http://localhost/admin', 'http://127.0.0.1/', 'http://[::1]/', 'http://192.168.1.1/router', 'http://169.254.169.254/latest/meta-data/',
      'https://example.com:8443/', 'ftp://example.com/file', 'file:///etc/passwd', 'https://user:pass@example.com/', 'http://intranet/', 'javascript:alert(1)', '',
    ]) {
      assert.equal(parsePublicUrl(address), null, address);
    }
    assert.equal(parsePublicUrl('https://www.example.com/product?id=1').hostname, 'www.example.com');
  });

  test('a host name that resolves to this computer is refused at connection time', async () => {
    const error = await new Promise((resolve) => { guardedLookup('localhost', {}, (problem) => resolve(problem)); });
    assert.equal(error.code, 'EBLOCKED');
  });

  test('never contacts a private address', async () => {
    const before = shop.requests.length;
    const result = await safeFetchPage(`${shop.url}/laptop`);
    assert.deepEqual(result, { ok: false, reason: 'blocked_address' });
    assert.equal(shop.requests.length, before, 'no request reached the server');
  });

  test('fetches a page, follows a redirect, and reports failures (test-only private access)', async () => {
    const allow = { allowPrivateHosts: true };
    const ok = await safeFetchPage(`${shop.url}/laptop`, allow);
    assert.equal(ok.ok, true);
    assert.ok(ok.html.includes('Acer Aspire 7'));

    const moved = await safeFetchPage(`${shop.url}/moved`, allow);
    assert.equal(moved.ok, true);
    assert.ok(moved.finalUrl.endsWith('/laptop'));

    assert.deepEqual(await safeFetchPage(`${shop.url}/nope`, allow), { ok: false, reason: 'http_404' });
    assert.deepEqual(await safeFetchPage(`${shop.url}/image`, allow), { ok: false, reason: 'not_html' });
    assert.deepEqual(await safeFetchPage('http://127.0.0.1:9/', allow), { ok: false, reason: 'network' });
  });

  test('cuts off a page that is too long instead of loading it all', async () => {
    const result = await safeFetchPage(`${shop.url}/laptop`, { allowPrivateHosts: true, maxBytes: 200 });
    assert.equal(result.ok, true);
    assert.equal(Buffer.byteLength(result.html), 200);
  });
});

describe('Checking a price the AI read from search results', () => {
  const results = [
    { title: 'Acer Aspire 7 - Hukut', url: 'https://hukut.example/acer-aspire-7', snippet: 'Price in Nepal: Rs. 78,500. 16GB RAM.', kind: 'web' },
    { title: 'Acer Aspire 7 review', url: 'https://blog.example/review', snippet: 'A solid laptop for students.', kind: 'web' },
    { title: 'Acer Aspire 7', url: 'https://store.example/a7', snippet: '', kind: 'shopping', store: 'Store Example', price: '$649.00' },
  ];

  test('accepts a price that is written in the result it cites', () => {
    const reading = validatePriceReply({ found: true, price: 78500, currency: 'NPR', store: 'Hukut', source: 1, confidence: 'high' }, { results, currency: 'NPR' });
    assert.equal(reading.found, true);
    assert.equal(reading.price, 78500);
    assert.equal(reading.url, 'https://hukut.example/acer-aspire-7');
    assert.equal(reading.method, 'search');
    assert.equal(reading.confidence, 'high');
  });

  test('rejects a price that the cited result does not contain', () => {
    const reading = validatePriceReply({ found: true, price: 69999, currency: 'NPR', source: 2 }, { results, currency: 'NPR' });
    assert.deepEqual([reading.found, reading.reason], [false, 'unsupported_price']);
  });

  test('rejects a source that does not exist, the wrong currency, and nonsense', () => {
    assert.equal(validatePriceReply({ found: true, price: 78500, currency: 'NPR', source: 9 }, { results, currency: 'NPR' }).reason, 'unsupported_price');
    assert.equal(validatePriceReply({ found: true, price: 649, currency: 'USD', source: 3 }, { results, currency: 'NPR' }).reason, 'different_currency');
    assert.equal(validatePriceReply({ found: true, price: 'lots', source: 1 }, { results, currency: 'NPR' }).reason, 'no_price_in_results');
    assert.equal(validatePriceReply({ found: false, note: 'no prices listed' }, { results, currency: 'NPR' }).note, 'no prices listed');
    assert.equal(validatePriceReply(null, { results, currency: 'NPR' }).found, false);
  });

  test('uses the store name from a shopping listing and a default confidence', () => {
    const reading = validatePriceReply({ found: true, price: 649, currency: 'USD', source: 3 }, { results, currency: 'USD' });
    assert.equal(reading.store, 'Store Example');
    assert.equal(reading.confidence, 'low');
  });

  test('finds the price among other numbers in a result', () => {
    assert.equal(sourceMentionsPrice(results[0], 78500), true);
    assert.equal(sourceMentionsPrice(results[0], 16), true); // the "16GB" - which is why a source number is also required
    assert.equal(sourceMentionsPrice(results[0], 80000), false);
    assert.equal(sourceMentionsPrice(results[2], 649), true);
  });

  test('pulls the JSON object out of a chatty reply', () => {
    assert.deepEqual(readJsonReply('Sure! ```json\n{"found": true, "price": 5}\n``` Hope that helps.'), { found: true, price: 5 });
    assert.equal(readJsonReply('I could not find a price.'), null);
    assert.equal(readJsonReply('{ broken'), null);
  });
});

describe('Small helpers', () => {
  test('merges search results in turn and drops duplicates', () => {
    const a = [{ url: 'https://a.example/1' }, { url: 'https://a.example/2' }];
    const b = [{ url: 'https://b.example/1' }, { url: 'https://a.example/1#reviews' }, { url: 'https://b.example/3' }];
    assert.deepEqual(mergeResults([a, b], 10).map((r) => r.url), ['https://a.example/1', 'https://b.example/1', 'https://a.example/2', 'https://b.example/3']);
    assert.equal(mergeResults([a, b], 2).length, 2);
    assert.deepEqual(mergeResults([], 5), []);
  });

  test('splits a comparison into product names', () => {
    assert.deepEqual(splitProducts('MacBook Air M3 vs Dell XPS 13 vs. HP Spectre x360'), ['MacBook Air M3', 'Dell XPS 13', 'HP Spectre x360']);
    assert.deepEqual(splitProducts('1. iPhone 15\n2) Galaxy S24\n- Pixel 9'), ['iPhone 15', 'Galaxy S24', 'Pixel 9']);
    assert.deepEqual(splitProducts('iPhone 15, Galaxy S24'), ['iPhone 15', 'Galaxy S24']);
    assert.deepEqual(splitProducts('3M tape'), ['3M tape']);
  });

  test('plans searches for each kind of research', () => {
    const recommend = buildSearchPlan({ mode: 'recommend', query: 'best laptop for programming', market: 'np', budget: 80000, currency: 'NPR' });
    assert.equal(recommend.queries[0], 'best laptop for programming under 80000 NPR Nepal');
    const typedBudget = buildSearchPlan({ mode: 'recommend', query: 'best laptop under Rs. 80,000', market: 'global', budget: 80000, currency: 'NPR' });
    assert.equal(typedBudget.queries[0], 'best laptop under Rs. 80,000');
    const compare = buildSearchPlan({ mode: 'compare', query: 'A vs B', products: ['Pixel 9', 'Galaxy S24'], market: 'in' });
    assert.deepEqual(compare.queries, ['Pixel 9 vs Galaxy S24', 'Pixel 9 price India', 'Galaxy S24 price India']);
    const alternatives = buildSearchPlan({ mode: 'alternatives', query: 'Redmi Note 13', market: 'global' });
    assert.ok(alternatives.queries[0].startsWith('best alternatives to Redmi Note 13'));
  });

  test('writes money with its currency code', () => {
    assert.equal(formatMoney(80000, 'NPR'), 'Rs. 80,000 (NPR)');
    assert.equal(formatMoney(1299.5, 'USD'), '$1,299.5 (USD)');
    assert.equal(formatMoney(500, 'AED'), 'AED 500 (AED)');
  });
});
