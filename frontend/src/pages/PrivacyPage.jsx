// Static privacy information page (no data collection of its own).

export default function PrivacyPage() {
  return (
    <section className="privacy-page">
      <div className="container container--narrow">
        <h1 className="answer-body__title">Your privacy on StudyMate AI</h1>

        <h2>What is sent to an AI provider</h2>
        <p>Only what is needed to answer your question:</p>
        <ul>
          <li>your question text</li>
          <li>the education level and subject you selected (optional)</li>
          <li>the AI model/provider you selected (optional)</li>
          <li>public web-search results, when the question needs current facts</li>
        </ul>
        <p>
          We never send your name, email address, password, phone number, login tokens, or any private database
          records to an AI provider. AI providers cannot access your Gmail inbox, Google Drive, Contacts,
          Calendar, browser history, files, camera, microphone or location through this website.
        </p>

        <h2>What we store</h2>
        <ul>
          <li>Your questions and the answers you received, with the model name and time.</li>
          <li>
            As a guest, rows are tied to a random anonymous ID created in your browser (stored only in your
            browser). If you log in with email + password, rows are tied to your account ID instead, so your
            history works across devices.
          </li>
          <li>You can see and delete your saved questions any time on the History page.</li>
        </ul>

        <h2>How the database is protected</h2>
        <p>
          History is stored in Supabase PostgreSQL with Row Level Security enabled and no public access
          policies. Only our server (using its secret key, which never reaches your browser) can read or write
          it, and every query is filtered to the requesting student — one student cannot read another
          student&apos;s history.
        </p>

        <h2>AI providers and their data policies</h2>
        <p>We only enable models whose free tier and data terms we have verified (see the model list on the home page):</p>
        <ul>
          <li>OpenRouter free models — subject to OpenRouter&apos;s free-model data policies.</li>
          <li>Google Gemini free tier — Google may use free-tier content to improve its products; do not submit personal or sensitive information.</li>
          <li>Web search results come from public search providers (Serper/Google results).</li>
        </ul>
        <p>
          StudyMate is an educational helper. AI answers can contain mistakes — always check important facts
          with your textbook or teacher, and never type personal or confidential information into a question.
        </p>
      </div>
    </section>
  );
}
