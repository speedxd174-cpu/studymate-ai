const REASONS = [
  {
    title: 'It explains the why',
    text: 'Answers walk through the reasoning, so the idea sticks instead of giving you a line to memorise.',
  },
  {
    title: 'No account needed',
    text: 'Open the page and ask. StudyMate never asks for your name or email.',
  },
  {
    title: 'It is told to be honest',
    text: 'StudyMate is instructed never to invent facts or sources, and to ask you when a question is unclear.',
  },
  {
    title: 'Any subject',
    text: 'Science, maths, history, economics, programming, languages. If you can study it, you can ask about it.',
  },
];

export default function WhyStudyMate() {
  return (
    <section className="section" id="why" aria-labelledby="why-title">
      <div className="container why">
        <div className="why__intro">
          <h2 className="section__title" id="why-title">
            Why StudyMate AI?
          </h2>
          <p className="why__statement">Built for understanding, not memorising.</p>
          <p className="section__lead">
            Textbooks are written by experts for other experts. StudyMate starts from where you are and builds up
            from there.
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
