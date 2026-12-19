// TEST HELPER ONLY.
// A tiny stand-in online shop that runs on this computer during "npm test".
// Its pages publish product data the way real stores do, so the tests can
// check that ShopMate reads a price from a page without visiting the real web.

import http from 'node:http';

const page = (head, body = '<h1>Shop</h1>') => `<!doctype html><html><head>${head}</head><body>${body}</body></html>`;

const PAGES = {
  // A normal product page with structured data ("JSON-LD").
  '/laptop': page(
    `<title>Acer Aspire 7 (2026) | Test Shop</title>
     <script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: 'Acer Aspire 7 A715 (16GB/512GB)',
    brand: { '@type': 'Brand', name: 'Acer' },
    offers: { '@type': 'Offer', price: '78500.00', priceCurrency: 'NPR', availability: 'https://schema.org/InStock', seller: { name: 'Test Shop Pvt. Ltd.' } },
    aggregateRating: { ratingValue: 4.4, reviewCount: 212 },
  })}</script>`,
    '<h1>Acer Aspire 7</h1><p>Free delivery inside the valley. 1 year warranty.</p><script>var secret = "not visible text";</script>',
  ),
  // A page that names a price only in Open Graph meta tags.
  '/phone': page('<title>Phone</title><meta property="og:title" content="Redmi Note 13 Pro"><meta property="product:price:amount" content="34999"><meta property="product:price:currency" content="NPR">'),
  // A page with no machine-readable price at all.
  '/mystery': page('<title>Great deal</title>', '<p>Call us for the price. Payment via Western Union only.</p>'),
};

export function startMockShop() {
  const requests = [];

  const server = http.createServer((req, res) => {
    requests.push(req.url);
    if (req.url === '/moved') {
      res.writeHead(302, { Location: '/laptop' });
      return res.end();
    }
    if (req.url === '/image') {
      res.writeHead(200, { 'Content-Type': 'image/png' });
      return res.end('not really a png');
    }
    const html = PAGES[req.url];
    if (!html) {
      res.writeHead(404, { 'Content-Type': 'text/html' });
      return res.end('<h1>Not found</h1>');
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(html);
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        url: `http://127.0.0.1:${server.address().port}`,
        requests,
        close: () => new Promise((done) => {
          server.closeAllConnections();
          server.close(done);
        }),
      });
    });
  });
}
