// Ready-made requests, grouped by the kind of help they ask for.

import { BRAND } from '../config/brand.js';

const GROUPS = [
  {
    name: 'Recommend',
    mode: 'recommend',
    requests: [
      'Best laptop for programming under Rs. 80,000',
      'A phone with a great camera and two-day battery',
      'Quiet washing machine for a family of four',
    ],
  },
  {
    name: 'Compare',
    mode: 'compare',
    requests: ['MacBook Air vs Dell XPS 13', 'Kindle Paperwhite vs Kobo Clara', 'PlayStation 5 vs Xbox Series X'],
  },
  {
    name: 'Alternatives',
    mode: 'alternatives',
    requests: ['Apple AirPods Pro', 'Dyson V15 vacuum cleaner', 'Apple iPad Air'],
  },
  {
    name: 'Check a listing',
    mode: 'listing',
    requests: [
      'iPhone Pro Max, brand new, 80% off today only. Payment by gift card or USDT. WhatsApp to order. No refunds.',
      'Refurbished ThinkPad T14, grade A, 6 month seller warranty, cash on delivery available.',
    ],
  },
];

export default function Examples({ onExample, loading }) {
  return (
    <section className="section section--tinted" id="examples" aria-labelledby="examples-title">
      <div className="container">
        <div className="section__head">
          <h2 className="section__title" id="examples-title">
            Examples
          </h2>
          <p className="section__lead">Pick one and {BRAND.short} starts on it right away.</p>
        </div>
        <div className="examples">
          {GROUPS.map((group) => (
            <div key={group.name} className="examples__group">
              <h3>{group.name}</h3>
              <ul>
                {group.requests.map((request) => (
                  <li key={request}>
                    <button
                      type="button"
                      className="examples__request"
                      onClick={() => onExample({ mode: group.mode, text: request })}
                      disabled={loading}
                    >
                      {request}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
