import HeroIllustration from './HeroIllustration.jsx';
import ResearchForm from './ResearchForm.jsx';
import { BRAND } from '../config/brand.js';

// One example for each kind of help, so a visitor can see all four at work.
const QUICK_EXAMPLES = [
  { mode: 'recommend', text: 'Best laptop for programming under Rs. 80,000' },
  { mode: 'compare', text: 'MacBook Air vs Dell XPS 13' },
  { mode: 'alternatives', text: 'Apple AirPods Pro' },
  { mode: 'recommend', text: 'Quiet washing machine for a family of four' },
];

export default function Hero({ formProps, onExample, loading }) {
  return (
    <section className="hero" id="top">
      <div className="container">
        <div className="hero__grid">
          <div className="hero__copy">
            <h1 className="hero__title">
              <span>Compare everything.</span> <span>Buy once.</span>
            </h1>
            <p className="hero__subtitle">
              Tell {BRAND.short} what you need and what you can spend. It searches current prices and specs across
              shops, then explains which option fits and why.
            </p>
          </div>
          <div className="hero__art">
            <HeroIllustration />
          </div>
        </div>

        <div className="hero__ask">
          <ResearchForm {...formProps} loading={loading} />

          <div className="quick-examples">
            <p id="quick-examples-label">Try one</p>
            <ul aria-labelledby="quick-examples-label">
              {QUICK_EXAMPLES.map((example) => (
                <li key={example.text}>
                  <button type="button" className="chip" onClick={() => onExample(example)} disabled={loading}>
                    {example.text}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
