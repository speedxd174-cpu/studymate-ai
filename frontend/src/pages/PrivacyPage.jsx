// Static privacy information page (no data collection of its own).

import { BRAND } from '../config/brand.js';

export default function PrivacyPage() {
  return (
    <section className="privacy-page">
      <div className="container container--narrow">
        <h1 className="page-head__title">Your privacy on {BRAND.name}</h1>

        <h2>What is sent to an AI provider</h2>
        <p>Only what is needed to write your report:</p>
        <ul>
          <li>the text of your request, or the listing details you pasted</li>
          <li>the country, currency, budget and priority you chose (optional)</li>
          <li>the AI model you selected (optional)</li>
          <li>public web search results, and facts read from a listing page you asked about</li>
        </ul>
        <p>
          We never send your name, email address, password, phone number, login tokens, or any private database
          records to an AI provider. AI providers cannot access your inbox, files, contacts, calendar, browser
          history, camera, microphone or location through this website.
        </p>

        <h2>What is sent to other services</h2>
        <ul>
          <li>
            <strong>Web search.</strong> Search phrases built from your request (for example a product name and
            "price") go to a public search provider.
          </li>
          <li>
            <strong>Shop pages.</strong> When you give a listing or product page address, our server opens that one
            page to read what it publishes. The shop sees a visit from our server, not from you.
          </li>
          <li>
            <strong>Website age.</strong> For a listing check, the shop's domain name (for example "example-shop.com")
            is looked up in the public domain registry.
          </li>
        </ul>

        <h2>What we store</h2>
        <ul>
          <li>Your requests and the reports you received, with the model name and time.</li>
          <li>
            Your price tracker: product names, page addresses, target prices and each price reading. If the server
            has no database connected, this list stays in your browser and never reaches us.
          </li>
          <li>
            As a guest, saved rows are tied to a random anonymous ID created in your browser. If you log in with
            email and password, they are tied to your account ID instead, so they work across devices.
          </li>
          <li>Your chosen country and currency are remembered in your browser only.</li>
          <li>You can delete saved reports on the History page and tracked products on the Price tracker page.</li>
        </ul>
        <p>
          Your country is first guessed from your device's time zone, on your device, so the form starts in the right
          currency. The guess is not sent anywhere until you send a request with it.
        </p>

        <h2>How the database is protected</h2>
        <p>
          Data is stored in Supabase PostgreSQL with Row Level Security enabled and no public access policies. Only
          our server (using its secret key, which never reaches your browser) can read or write it, and every query
          is filtered to the person asking. One shopper cannot read another's history or tracker.
        </p>

        <h2>AI providers and their data policies</h2>
        <p>We only enable models whose free tier and data terms we have verified:</p>
        <ul>
          <li>OpenRouter free models are subject to OpenRouter's free-model data policies.</li>
          <li>
            Google Gemini free tier: Google may use free-tier content to improve its products, so do not submit
            personal or sensitive information.
          </li>
        </ul>

        <h2>What {BRAND.short} is not</h2>
        <p>
          {BRAND.short} is a research helper, not a shop, a payment service or a guarantee. Reports can contain
          mistakes and prices change by the hour. A listing check describes warning signs; it cannot prove a seller
          honest or dishonest. Confirm the price, the seller and the return terms on the store's own page before you
          pay, and never type card numbers, passwords or other personal details into a request.
        </p>
      </div>
    </section>
  );
}
