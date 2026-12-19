// The top of a listing check: the overall risk level, then every automatic
// finding in plain words. Automatic findings are rule-based facts about the
// address and the wording; the AI's written assessment follows underneath.

import Icon from './Icon.jsx';
import { formatPrice } from '../config/markets.js';

export const RISK_LABELS = {
  high: 'High risk',
  medium: 'Some risk',
  low: 'Low risk',
  unknown: 'Not enough to judge',
};

const RISK_SUMMARIES = {
  high: 'There are serious warning signs. Do not pay until you have checked them.',
  medium: 'There are warning signs worth checking before you pay.',
  low: 'No serious warning signs turned up. Still pay in a way that protects you.',
  unknown: "There wasn't enough evidence to judge this listing either way.",
};

const SEVERITY_LABELS = { high: 'Serious', medium: 'Check', low: 'Minor', info: 'Note' };
const SEVERITY_ORDER = ['high', 'medium', 'low', 'info'];

export default function ListingSummary({ result }) {
  const { risk = {}, page = {}, url, host, websiteRegisteredOn } = result;
  const level = RISK_LABELS[risk.overall] ? risk.overall : 'unknown';
  // Most serious findings first.
  const signals = [...(result.signals || [])].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));

  // What the checks were able to look at, so "nothing found" is not
  // mistaken for "everything checked".
  const read = [];
  if (page.read) {
    const facts = [page.name || page.title, page.price ? formatPrice(page.price, page.currency) : '', page.seller ? `sold by ${page.seller}` : '']
      .filter(Boolean)
      .join(', ');
    read.push(facts ? `Read from the page: ${facts}.` : 'The page was opened, but it publishes no product details to read.');
  } else if (url) {
    read.push("The page couldn't be opened automatically (many shops block automated visits), so this check uses the address, any text you pasted, and web search.");
  }
  if (websiteRegisteredOn) {
    read.push(`The website's name was registered on ${new Date(websiteRegisteredOn).toLocaleDateString(undefined, { dateStyle: 'medium' })}.`);
  }

  return (
    <div className={`risk risk--${level}`}>
      <div className="risk__head">
        <p className="risk__level">
          <Icon name={level === 'low' ? 'shield' : level === 'unknown' ? 'info' : 'alert'} size={22} />
          {RISK_LABELS[level]}
        </p>
        <p className="risk__summary">
          {RISK_SUMMARIES[level]}
          {host ? <> Website: <strong>{host}</strong>.</> : null}
        </p>
      </div>

      <div className="risk__checks">
        <h3>Automatic checks</h3>
        {signals.length === 0 ? (
          <p className="risk__none">
            No warning signs in the address or the wording. That alone does not make a listing safe, so read the
            assessment below.
          </p>
        ) : (
          <ul className="signals">
            {signals.map((signal) => (
              <li key={signal.id} className={`signal signal--${signal.severity}`}>
                <span className="signal__level">{SEVERITY_LABELS[signal.severity] || 'Note'}</span>
                <p>
                  <strong>{signal.title}.</strong> {signal.detail}
                </p>
              </li>
            ))}
          </ul>
        )}
        {read.map((line) => (
          <p key={line} className="risk__read">
            {line}
          </p>
        ))}
      </div>
    </div>
  );
}
