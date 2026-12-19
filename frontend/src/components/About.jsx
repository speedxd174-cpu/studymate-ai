import { BRAND } from '../config/brand.js';

export default function About() {
  return (
    <section className="section" id="about" aria-labelledby="about-title">
      <div className="container about">
        <div>
          <h2 className="section__title" id="about-title">
            About
          </h2>
          <p className="about__text">
            People spend hours deciding what to buy: a dozen tabs, five shops, and reviews that disagree. {BRAND.name}{' '}
            is a shopping researcher built for a hackathon to do that comparing for you and show its working.
          </p>
        </div>
        <div className="about__facts">
          <div>
            <h3>How it is built</h3>
            <p>
              A React website sends your request to our Node.js server. The server searches the web, reads product
              pages you point it at, and passes what it found to an AI model through OpenRouter. A Supabase database
              keeps history and tracked prices.
            </p>
          </div>
          <div>
            <h3>Your privacy</h3>
            <p>
              No account, name or email needed. We store your requests, the reports and a random ID for your browser.
              Your request is sent to an AI provider and a search provider to be answered, so leave personal details
              out of it.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
