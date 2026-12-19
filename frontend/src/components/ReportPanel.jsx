// Shows what happened after the shopper sent a request: a loading card, the
// report, or an error card.

import { useEffect, useMemo, useState } from 'react';
import Icon from './Icon.jsx';
import ReportBody from './ReportBody.jsx';
import SourcesList from './SourcesList.jsx';
import ListingSummary from './ListingSummary.jsx';
import { copyText } from '../services/clipboard.js';
import { extractProducts, reportForCopying } from '../services/formatReport.js';
import { modeInfo } from '../config/markets.js';

const PROVIDER_LABELS = {
  openrouter: 'OpenRouter',
  gemini: 'Google Gemini',
  groq: 'Groq',
  cloudflare: 'Cloudflare',
  sambanova: 'SambaNova',
  cerebras: 'Cerebras',
  edenai: 'Eden AI',
  pollinations: 'Pollinations',
};

export default function ReportPanel({ run, onRetry, onNewRequest, onTrack, notify, panelRef }) {
  if (run.status === 'idle') return <div ref={panelRef} />;

  return (
    <section ref={panelRef} className="report-panel" aria-label="Report">
      <div className="container container--narrow">
        {run.status === 'loading' && <LoadingCard run={run} />}
        {run.status === 'error' && <ErrorCard run={run} onRetry={onRetry} />}
        {run.status === 'success' && <ReportCard run={run} onRetry={onRetry} onNewRequest={onNewRequest} onTrack={onTrack} notify={notify} />}
      </div>
    </section>
  );
}

function RequestLine({ run }) {
  return (
    <p className="slip__request">
      <span>{modeInfo(run.mode).noun}</span>
      {run.label}
    </p>
  );
}

function LoadingCard({ run }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const doing = run.mode === 'listing'
    ? 'Checking the address, reading the listing and looking up the seller'
    : 'Searching current prices and specs, then writing your report';

  return (
    <article className="slip slip--loading" aria-busy="true">
      <RequestLine run={run} />
      <div className="thinking">
        <span className="thinking__dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <p>
          {doing}
          <span className="thinking__time"> ({seconds}s)</span>
        </p>
      </div>
      <div className="skeleton" aria-hidden="true">
        <span style={{ width: '42%' }} />
        <span style={{ width: '94%' }} />
        <span style={{ width: '88%' }} />
        <span style={{ width: '71%' }} />
      </div>
      {seconds >= 12 && <p className="thinking__note">Free AI models can take up to a minute at busy times.</p>}
    </article>
  );
}

function ErrorCard({ run, onRetry }) {
  return (
    <article className="slip slip--error">
      <RequestLine run={run} />
      <div className="notice notice--error">
        <Icon name="alert" size={22} />
        <div>
          <h2 className="notice__title">No report this time</h2>
          <p>{run.message}</p>
        </div>
      </div>
      {run.hint && (
        <p className="dev-hint">
          <strong>Developer hint:</strong> {run.hint}
        </p>
      )}
      <div className="slip__actions">
        <button type="button" className="btn btn--primary" onClick={onRetry}>
          <Icon name="refresh" size={18} />
          Try again
        </button>
      </div>
    </article>
  );
}

function ReportCard({ run, onRetry, onNewRequest, onTrack, notify }) {
  const [copied, setCopied] = useState(false);
  const { result } = run;
  const isListing = run.mode === 'listing';
  const sources = result.sources || [];
  // A listing check can come back with its automatic findings but no written
  // assessment, when the AI was unavailable.
  const hasReport = Boolean(result.report);

  // Product names found in the report's tables, offered for price tracking.
  const products = useMemo(() => (isListing ? [] : extractProducts(result.report)), [isListing, result.report]);

  // Show "Copied" on the button for a moment.
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    const worked = await copyText(reportForCopying(result.report, sources));
    if (worked) {
      setCopied(true);
      notify('success', 'Report copied');
    } else {
      notify('error', "Couldn't copy automatically. Select the text and copy it by hand.");
    }
  }

  return (
    <article className="slip" aria-labelledby="report-title">
      <RequestLine run={run} />

      {isListing && <ListingSummary result={result} />}

      {hasReport && !result.searched && (
        <p className="slip__note slip__note--warn">
          <Icon name="info" size={18} />
          Live web results weren't available for this {isListing ? 'check' : 'report'}, so it relies on the AI's
          general knowledge. Treat any prices as rough and check them on a store's page.
        </p>
      )}

      {hasReport ? (
        <ReportBody report={result.report} sources={sources} fallbackTitle={isListing ? 'Listing check' : 'Your report'} titleId="report-title" />
      ) : (
        <div className="notice notice--error">
          <Icon name="alert" size={22} />
          <div>
            <h2 className="notice__title" id="report-title">
              The written assessment isn't available
            </h2>
            <p>
              {result.assessmentError?.message} The automatic checks above don't use AI, so they still stand.
            </p>
          </div>
        </div>
      )}

      {result.truncated && (
        <p className="slip__note">
          This report was cut short because it reached the length limit. Ask about fewer products to get the rest.
        </p>
      )}

      {/* Sources are listed only with a report that cites them. */}
      {hasReport && <SourcesList sources={sources} />}

      {products.length > 0 && (
        <div className="track-row">
          <p id="track-label">
            <Icon name="trend" size={18} />
            Track a price
          </p>
          <ul aria-labelledby="track-label">
            {products.map((name) => (
              <li key={name}>
                <button type="button" className="chip" onClick={() => onTrack(name)}>
                  {name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <footer className="slip__footer">
        <p className="slip__meta">
          {hasReport ? (
            <>
              Written by <span className="slip__model">{result.model}</span>
              {result.provider && <> via <span className="slip__model">{PROVIDER_LABELS[result.provider] || result.provider}</span></>}
              {result.saved && ' and saved to your history'}. AI can make mistakes and prices change, so confirm the
              price, the seller and the return terms on the store's page before you pay.
            </>
          ) : (
            'These checks are rule-based. They can miss things, so confirm the seller and the return terms before you pay.'
          )}
        </p>
        <div className="slip__actions">
          {hasReport && (
            <button type="button" className="btn btn--outline" onClick={handleCopy}>
              <Icon name={copied ? 'check' : 'copy'} size={18} />
              {copied ? 'Copied' : 'Copy report'}
            </button>
          )}
          <button type="button" className={hasReport ? 'btn btn--quiet' : 'btn btn--primary'} onClick={onRetry}>
            <Icon name="refresh" size={18} />
            {hasReport ? 'Research again' : 'Try again'}
          </button>
          <button type="button" className="btn btn--quiet" onClick={onNewRequest}>
            <Icon name="plus" size={18} />
            New request
          </button>
        </div>
      </footer>
    </article>
  );
}
