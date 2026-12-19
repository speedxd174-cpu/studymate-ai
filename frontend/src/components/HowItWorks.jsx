import { BRAND } from '../config/brand.js';

const STEPS = [
  {
    title: 'Say what you need',
    text: 'Describe it the way you would to a friend: what it is for, your budget, your country. Or name products to compare, or paste a listing.',
  },
  {
    title: `${BRAND.short} does the legwork`,
    text: 'It searches the web for current prices, specs and reviews, then hands them to an AI model that has been told to work for the shopper, not the shop.',
  },
  {
    title: 'Read the reasons, then decide',
    text: 'You get a short verdict, a comparison table, the trade-offs, what to watch out for, and numbered links to every source so you can check it yourself.',
  },
];

export default function HowItWorks() {
  return (
    <section className="section" id="how-it-works" aria-labelledby="how-title">
      <div className="container">
        <h2 className="section__title" id="how-title">
          How it works
        </h2>
        <ol className="steps">
          {STEPS.map((step, index) => (
            <li key={step.title} className="steps__item">
              <span className="steps__number" aria-hidden="true">
                {index + 1}
              </span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
