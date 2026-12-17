import HeroIllustration from './HeroIllustration.jsx';
import QuestionForm from './QuestionForm.jsx';

const QUICK_EXAMPLES = [
  'What is artificial intelligence?',
  'Why is the sky blue?',
  'How does photosynthesis work?',
  'What is inflation?',
];

export default function Hero({ formProps, onExample, loading }) {
  return (
    <section className="hero" id="top">
      <div className="container">
        <div className="hero__grid">
          <div className="hero__copy">
            <h1 className="hero__title">
              <span>Understand Anything.</span> <span>Learn Everything.</span>
            </h1>
            <p className="hero__subtitle">
              Your personal AI study assistant. Ask difficult questions and get simple explanations in seconds.
            </p>
          </div>
          <div className="hero__art">
            <HeroIllustration />
          </div>
        </div>

        <div className="hero__ask">
          <QuestionForm {...formProps} loading={loading} />

          <div className="quick-examples">
            <p id="quick-examples-label">Try one</p>
            <ul aria-labelledby="quick-examples-label">
              {QUICK_EXAMPLES.map((example) => (
                <li key={example}>
                  <button type="button" className="chip" onClick={() => onExample(example)} disabled={loading}>
                    {example}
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
