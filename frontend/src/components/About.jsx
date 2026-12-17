export default function About() {
  return (
    <section className="section" id="about" aria-labelledby="about-title">
      <div className="container about">
        <div>
          <h2 className="section__title" id="about-title">
            About
          </h2>
          <p className="about__text">
            StudyMate AI is a study assistant built for a hackathon. Students often get stuck on difficult topics and
            unfamiliar terms, with nobody to ask at the moment they need help. StudyMate gives them a patient
            explanation at any hour.
          </p>
        </div>
        <div className="about__facts">
          <div>
            <h3>How it is built</h3>
            <p>
              A React website sends your question to our Node.js server. The server passes it to an AI model through
              OpenRouter and returns the explanation. A Supabase database keeps your history.
            </p>
          </div>
          <div>
            <h3>Your privacy</h3>
            <p>
              No account, name or email. We store your question, the answer and a random ID for your browser. Your
              question is sent to an AI provider to be answered, so leave personal details out of it.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
