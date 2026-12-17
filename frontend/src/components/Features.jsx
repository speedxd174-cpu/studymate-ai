import Icon from './Icon.jsx';

const FEATURES = [
  {
    icon: 'chat',
    title: 'Plain-language explanations',
    text: 'Hard topics rewritten in simple words, with each technical term explained as it comes up.',
  },
  {
    icon: 'layers',
    title: 'Answers with structure',
    text: 'Every answer is organised: a simple explanation, key points, a real-life example and a summary.',
  },
  {
    icon: 'sliders',
    title: 'Matched to your level',
    text: 'Choose school, high school or university and the explanation adjusts to fit.',
  },
  {
    icon: 'clock',
    title: 'Your history, saved',
    text: 'Come back to earlier questions and answers whenever you need them, and delete them when you are done.',
  },
  {
    icon: 'copy',
    title: 'Copy to your notes',
    text: 'One button copies an explanation as clean text, ready to paste into your notes.',
  },
  {
    icon: 'phone',
    title: 'Works on your phone',
    text: 'The same experience on a laptop in class or a phone on the bus.',
  },
];

export default function Features() {
  return (
    <section className="section section--tinted" id="features" aria-labelledby="features-title">
      <div className="container">
        <div className="section__head">
          <h2 className="section__title" id="features-title">
            Features
          </h2>
          <p className="section__lead">Everything on this page exists to get you from confused to clear.</p>
        </div>
        <ul className="features">
          {FEATURES.map((feature) => (
            <li key={feature.title} className="feature">
              <span className="feature__icon">
                <Icon name={feature.icon} size={22} />
              </span>
              <h3>{feature.title}</h3>
              <p>{feature.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
