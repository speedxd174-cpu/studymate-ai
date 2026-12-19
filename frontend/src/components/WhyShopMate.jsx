import { BRAND } from '../config/brand.js';

const REASONS = [
  {
    title: 'It is not a shop',
    text: `${BRAND.short} has no products of its own and no checkout. Its only job is the research.`,
  },
  {
    title: 'Every price shows its source',
    text: 'Prices in a report carry a numbered link to the page they came from. No source, no price: the report says "price not found" instead of guessing.',
  },
  {
    title: 'It names the trade-offs',
    text: 'Each recommendation comes with its weak point, because every product has one.',
  },
  {
    title: 'It says when it does not know',
    text: 'If live search is unavailable, the report says so at the top. If a listing gives too little to judge, the result is "not enough to judge", never "safe".',
  },
  {
    title: 'No account needed',
    text: 'Open the page and ask. Logging in is optional and only lets your history and tracker follow you between devices.',
  },
];

export default function WhyShopMate() {
  return (
    <section className="section" id="why" aria-labelledby="why-title">
      <div className="container why">
        <div className="why__intro">
          <h2 className="section__title" id="why-title">
            Why trust it?
          </h2>
          <p className="why__statement">You should be able to check everything it tells you.</p>
          <p className="section__lead">
            Shop pages are written to sell. {BRAND.short} is built to be checked: it shows where each fact came from
            and is honest about its limits.
          </p>
        </div>
        <dl className="why__list">
          {REASONS.map((reason) => (
            <div key={reason.title} className="why__item">
              <dt>{reason.title}</dt>
              <dd>{reason.text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
