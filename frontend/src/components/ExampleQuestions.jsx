const SUBJECTS = [
  {
    name: 'Science',
    questions: [
      'How does photosynthesis work?',
      'Why is the sky blue?',
      'What is the difference between mitosis and meiosis?',
    ],
  },
  {
    name: 'Maths',
    questions: [
      'What is the Pythagorean theorem and when do I use it?',
      'What is a derivative, in simple words?',
      'How do I solve a quadratic equation?',
    ],
  },
  {
    name: 'Computing',
    questions: ['What is artificial intelligence?', 'How does the internet send data?', 'What is recursion?'],
  },
  {
    name: 'Humanities',
    questions: [
      'What caused World War I?',
      'What is inflation?',
      'What is the difference between a metaphor and a simile?',
    ],
  },
];

export default function ExampleQuestions({ onExample, loading }) {
  return (
    <section className="section section--tinted" id="examples" aria-labelledby="examples-title">
      <div className="container">
        <div className="section__head">
          <h2 className="section__title" id="examples-title">
            Example questions
          </h2>
          <p className="section__lead">Pick one and StudyMate will answer it right away.</p>
        </div>
        <div className="subjects">
          {SUBJECTS.map((subject) => (
            <div key={subject.name} className="subject">
              <h3>{subject.name}</h3>
              <ul>
                {subject.questions.map((question) => (
                  <li key={question}>
                    <button type="button" className="subject__question" onClick={() => onExample(question)} disabled={loading}>
                      {question}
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
