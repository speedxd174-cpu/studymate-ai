const STEPS = [
  {
    title: 'Ask your question',
    text: 'Type anything from class, homework or your own curiosity. A full sentence works best.',
  },
  {
    title: 'StudyMate works it out',
    text: 'Your question goes to an AI model that has been told to teach in plain language.',
  },
  {
    title: 'Read a clear explanation',
    text: 'You get the idea in simple words, the key points, a real-life example and a short summary.',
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
