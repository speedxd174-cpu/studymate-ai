// The web pages a report was built from, numbered to match the [1], [2]
// citations in its text. These come from the server's own search results.

import { siteName } from '../services/formatReport.js';

export default function SourcesList({ sources = [] }) {
  if (sources.length === 0) return null;

  return (
    <section className="sources" aria-labelledby="sources-title">
      <h3 className="sources__title" id="sources-title">
        Sources checked
      </h3>
      <ol className="sources__list">
        {sources.map((source, index) => (
          <li key={`${source.url}-${index}`}>
            <a href={source.url} target="_blank" rel="noopener noreferrer nofollow">
              {source.title}
            </a>
            <span className="sources__site">
              {source.store || siteName(source.url)}
              {source.price ? `, listed at ${source.price}` : ''}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
