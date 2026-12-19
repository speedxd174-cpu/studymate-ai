// Tests for the website's pure helpers: reading a report's Markdown, linking
// citations to real sources, finding product names, formatting prices and
// summarising a price history. No browser needed.
//
// Run with:  npm test   (inside the frontend folder)

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { extractProducts, linkCitations, parseReport, reportForCopying, siteName, toPlainText } from '../src/services/formatReport.js';
import { formatPrice, modeInfo } from '../src/config/markets.js';
import { summarise } from '../src/services/priceHistory.js';

const REPORT = `# Best programming laptops under Rs. 80,000

Intro line.

## Quick Verdict

The **Aster Book 15** is the best pick [1].

## Top Picks

| Product | Price | Key specs |
|---|---|---|
| **Aster Book 15** | Rs. 78,500 [1] | 16GB |
| [Nimbus Pro 14](https://made-up.example) | Rs. 79,999 [3] | 16GB |
| Vega Slim 14 | price not found | 8GB |

## Watch-outs

- Check the variant [2, 3].

## Sources

- [A link the AI wrote itself](https://invented.example)
`;

const SOURCES = [
  { title: 'Aster Book 15', url: 'https://shop.example/aster' },
  { title: 'Review', url: 'https://reviews.example/laptops?page=(2)' },
  { title: 'Nimbus Pro 14', url: 'https://store.example/nimbus' },
];

describe('Reading a report', () => {
  const parsed = parseReport(REPORT);

  test('splits the title, the intro and the sections', () => {
    assert.equal(parsed.title, 'Best programming laptops under Rs. 80,000');
    assert.equal(parsed.intro, 'Intro line.');
    assert.deepEqual(parsed.sections.map((section) => section.heading), ['Quick Verdict', 'Top Picks', 'Watch-outs']);
  });

  test('gives each section the right look', () => {
    assert.deepEqual(parsed.sections.map((section) => section.kind), ['verdict', 'picks', 'warning']);
    const kinds = (heading) => parseReport(`## ${heading}\ntext`).sections[0].kind;
    assert.equal(kinds('Specs Side by Side'), 'table');
    assert.equal(kinds('Prices Across Stores'), 'price');
    assert.equal(kinds('Better Alternatives'), 'swap');
    assert.equal(kinds('Which One To Buy'), 'reason');
    assert.equal(kinds('When The Original Is Still The Right Choice'), 'reason');
    assert.equal(kinds('Red Flags'), 'warning');
    assert.equal(kinds('What Looks Fine'), 'ok');
    assert.equal(kinds('Before You Pay'), 'steps');
    assert.equal(kinds('Delivery'), 'other');
  });

  test("drops a sources list the AI wrote itself (the app shows the real one)", () => {
    assert.ok(!parsed.sections.some((section) => /source/i.test(section.heading)));
  });

  test('a report with no headings still shows as plain text', () => {
    const plain = parseReport('Just a paragraph.\n\nAnd another.');
    assert.equal(plain.title, null);
    assert.equal(plain.intro, 'Just a paragraph.\n\nAnd another.');
    assert.deepEqual(plain.sections, []);
    assert.deepEqual(parseReport(null).sections, []);
  });

  test('a "#" inside a code block is not a heading', () => {
    const parsed2 = parseReport('# Title\n\n```\n# not a heading\n## nor this\n```');
    assert.equal(parsed2.title, 'Title');
    assert.deepEqual(parsed2.sections, []);
  });
});

describe('Linking citations to sources', () => {
  test('turns [1] into a link to source 1', () => {
    assert.equal(linkCitations('Best pick [1].', SOURCES), 'Best pick [1](<https://shop.example/aster>).');
  });

  test('handles several numbers in one bracket, and awkward addresses', () => {
    assert.equal(
      linkCitations('See [2, 3]', SOURCES),
      'See [2](<https://reviews.example/laptops?page=(2)>) [3](<https://store.example/nimbus>)',
    );
  });

  test('leaves numbers alone when there is no such source', () => {
    assert.equal(linkCitations('Odd [9] and [0].', SOURCES), 'Odd [9] and [0].');
    assert.equal(linkCitations('No sources [1].', []), 'No sources [1].');
  });

  test('does not touch links the text already has', () => {
    assert.equal(linkCitations('[1](https://kept.example) and [note]: x', SOURCES), '[1](https://kept.example) and [note]: x');
  });

  test('skips an address that could break out of the link', () => {
    assert.equal(linkCitations('Risky [1]', [{ url: 'https://bad.example/a b>' }]), 'Risky [1]');
  });
});

describe('Finding products to track', () => {
  test('reads product names from the first column, without Markdown or citations', () => {
    assert.deepEqual(extractProducts(REPORT), ['Aster Book 15', 'Nimbus Pro 14', 'Vega Slim 14']);
  });

  test('reads product names from the header of a spec comparison', () => {
    const table = '| Spec | MacBook Air | Dell XPS 13 |\n|---|---|---|\n| Weight | 1.2 kg | 1.2 kg |';
    assert.deepEqual(extractProducts(table), ['MacBook Air', 'Dell XPS 13']);
  });

  test('ignores tables that do not list products, and caps the list', () => {
    assert.deepEqual(extractProducts('| Step | What to do |\n|---|---|\n| 1 | Compare |'), []);
    const many = `| Product | Price |\n|---|---|\n${Array.from({ length: 10 }, (_, i) => `| Item ${i} | 1 |`).join('\n')}`;
    assert.equal(extractProducts(many).length, 6);
    assert.deepEqual(extractProducts(''), []);
  });
});

describe('Copying a report', () => {
  test('removes Markdown symbols and lists the sources', () => {
    const text = reportForCopying('# Title\n\n**Bold** and a [link](https://x.example).\n\n- item', SOURCES.slice(0, 1));
    assert.equal(text, 'TITLE\n\nBold and a link (https://x.example).\n\n- item\n\nSOURCES\n[1] Aster Book 15 - https://shop.example/aster');
  });

  test('keeps table rows readable and drops the ruler line', () => {
    assert.equal(toPlainText('| A | B |\n|---|---|\n| 1 | 2 |'), '| A | B |\n| 1 | 2 |');
    assert.equal(toPlainText('-- not a ruler, just text'), '-- not a ruler, just text');
  });

  test('shows a short site name', () => {
    assert.equal(siteName('https://www.hukut.com/laptops/acer'), 'hukut.com');
    assert.equal(siteName('not a url'), '');
  });
});

describe('Formatting prices', () => {
  test('uses the local way of grouping digits', () => {
    assert.equal(formatPrice(129999, 'NPR'), 'Rs. 1,29,999');
    assert.equal(formatPrice(129999, 'INR'), '₹1,29,999');
    assert.equal(formatPrice(1299.5, 'USD'), '$1,299.5');
    assert.equal(formatPrice(500, 'AED'), 'AED 500');
  });

  test('copes with unknown money and bad numbers', () => {
    assert.equal(formatPrice(100, 'XYZ'), '100 XYZ');
    assert.equal(formatPrice(100, ''), '100');
    assert.equal(formatPrice('abc', 'USD'), '');
  });

  test('an unknown mode falls back to recommending', () => {
    assert.equal(modeInfo('nonsense').value, 'recommend');
    assert.equal(modeInfo('listing').noun, 'Listing check');
  });
});

describe('Summarising a price history', () => {
  const point = (price, currency = 'NPR') => ({ price, currency, checkedAt: '2026-12-18T00:00:00Z' });

  test('reports the latest price, the change and the lowest seen', () => {
    const summary = summarise({ currency: 'NPR', targetPrice: 78000, points: [point(84000), point(80500), point(78500)] });
    assert.equal(summary.latest.price, 78500);
    assert.equal(summary.change, -2000);
    assert.equal(summary.changePercent.toFixed(1), '-2.5');
    assert.equal(summary.lowest.price, 78500);
    assert.equal(summary.targetReached, false);
  });

  test('knows when the target is reached', () => {
    assert.equal(summarise({ currency: 'NPR', targetPrice: 80000, points: [point(78500)] }).targetReached, true);
    assert.equal(summarise({ currency: 'NPR', targetPrice: null, points: [point(78500)] }).targetReached, false);
  });

  test('never compares readings in different currencies', () => {
    const summary = summarise({ currency: 'NPR', targetPrice: 1000, points: [point(78500), point(590, 'USD')] });
    assert.equal(summary.latest.price, 78500);
    assert.equal(summary.points.length, 1);
    assert.equal(summary.targetReached, false);
  });

  test('an empty history is handled', () => {
    const summary = summarise({ currency: 'NPR', targetPrice: 100, points: [] });
    assert.deepEqual([summary.latest, summary.change, summary.targetReached], [null, 0, false]);
    assert.equal(summarise({ currency: 'NPR' }).latest, null);
  });
});
