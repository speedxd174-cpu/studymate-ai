// The Price tracker page: products the shopper is watching, each with its
// latest price, how it has moved, and a small chart of every reading.

import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import Sparkline from '../components/Sparkline.jsx';
import { CURRENCIES, MARKETS, formatPrice } from '../config/markets.js';
import { addTracked, checkTracked, loadWatchlist, removeTracked } from '../services/watchlist.js';
import { summarise } from '../services/priceHistory.js';
import { siteName } from '../services/formatReport.js';
import { BRAND } from '../config/brand.js';

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

// "3 hours ago", "yesterday"
function timeAgo(value) {
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return '';
  const minutes = Math.round((then - Date.now()) / 60000);
  if (Math.abs(minutes) < 1) return 'just now';
  if (Math.abs(minutes) < 60) return relative.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relative.format(hours, 'hour');
  return relative.format(Math.round(hours / 24), 'day');
}

// "www.shop.com/item" -> "https://www.shop.com/item"
const withScheme = (address) => {
  const text = address.trim();
  return text && !/^[a-z][a-z0-9+.-]*:/i.test(text) ? `https://${text}` : text;
};

const EMPTY_FORM = { name: '', url: '', targetPrice: '' };

export default function TrackerPage({ notify, draft, onDraftUsed, prefs, dailyChecks, onGoResearch }) {
  const [state, setState] = useState({ status: 'loading', storage: 'browser', items: [], limit: 25 });
  const [form, setForm] = useState(EMPTY_FORM);
  const [currency, setCurrency] = useState(prefs.currency);
  const [market, setMarket] = useState(prefs.market);
  const [formError, setFormError] = useState('');
  const [adding, setAdding] = useState(false);
  const [checking, setChecking] = useState({}); // { [id]: true } while a check runs
  const [messages, setMessages] = useState({}); // { [id]: "why no price was found" }
  const [checkingAll, setCheckingAll] = useState(false);
  const nameRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    loadWatchlist().then((data) => {
      if (!cancelled) setState({ status: 'ready', ...data });
    });
    return () => { cancelled = true; };
  }, []);

  // Arriving from a report's "Track a price" button: fill in the name.
  useEffect(() => {
    if (!draft) return;
    setForm((current) => ({ ...current, name: draft }));
    setFormError('');
    onDraftUsed();
    nameRef.current?.focus();
  }, [draft, onDraftUsed]);

  const replaceItem = useCallback((item) => {
    setState((current) => ({ ...current, items: current.items.map((entry) => (entry.id === item.id ? item : entry)) }));
  }, []);

  // Checks one product's price now. Returns true if the check itself worked
  // (whether or not a price turned up).
  const runCheck = useCallback(async (item, storage, { quiet = false } = {}) => {
    setChecking((current) => ({ ...current, [item.id]: true }));
    try {
      const { item: updated, reading } = await checkTracked(storage, item);
      replaceItem(updated);
      setMessages((current) => ({ ...current, [item.id]: reading.found ? '' : reading.message }));
      if (!quiet) {
        notify(reading.found ? 'success' : 'error', reading.found ? `${item.name}: ${formatPrice(reading.price, reading.currency || item.currency)}` : `No price found for ${item.name}`);
      }
      return true;
    } catch (error) {
      notify('error', error.message);
      return false;
    } finally {
      setChecking((current) => ({ ...current, [item.id]: false }));
    }
  }, [notify, replaceItem]);

  async function handleAdd(event) {
    event.preventDefault();
    const name = form.name.trim().replace(/\s+/g, ' ');
    const target = form.targetPrice.replace(/[,\s]/g, '');

    if (name.length < 2) return setFormError('Give the product a name first.');
    if (target && !(Number(target) > 0)) return setFormError('The target price must be a number greater than zero.');
    if (state.items.length >= state.limit) return setFormError(`You can track up to ${state.limit} products. Remove one to add another.`);

    setFormError('');
    setAdding(true);
    try {
      const item = await addTracked(state.storage, {
        name,
        url: withScheme(form.url),
        currency,
        market,
        targetPrice: target ? Number(target) : undefined,
      });
      setState((current) => ({ ...current, items: [item, ...current.items] }));
      setForm(EMPTY_FORM);
      // Take the first reading straight away, so the list is never empty of prices.
      runCheck(item, state.storage);
    } catch (error) {
      setFormError(error.message);
    } finally {
      setAdding(false);
    }
    return undefined;
  }

  async function handleRemove(item) {
    try {
      await removeTracked(state.storage, item.id);
      setState((current) => ({ ...current, items: current.items.filter((entry) => entry.id !== item.id) }));
      notify('success', `Stopped tracking ${item.name}`);
    } catch (error) {
      notify('error', error.message);
    }
  }

  // One at a time, stopping at the first failure (usually the per-minute limit).
  async function handleCheckAll() {
    setCheckingAll(true);
    let done = 0;
    for (const item of state.items) {
      const worked = await runCheck(item, state.storage, { quiet: true });
      if (!worked) break;
      done += 1;
    }
    setCheckingAll(false);
    if (done > 0) notify('success', done === state.items.length ? 'All prices checked' : `Checked ${done} of ${state.items.length}. Try the rest in a minute.`);
  }

  const { status, items, storage } = state;
  const busy = checkingAll || Object.values(checking).some(Boolean);

  return (
    <section className="tracker" aria-labelledby="tracker-title">
      <div className="container container--narrow">
        <header className="page-head">
          <div>
            <h1 className="page-head__title" id="tracker-title">
              Price tracker
            </h1>
            <p className="section__lead">
              Save a product and its price is recorded every time it is checked, so you can tell a real drop from the
              usual price.
            </p>
          </div>
          {items.length > 1 && (
            <button type="button" className="btn btn--outline" onClick={handleCheckAll} disabled={busy}>
              <Icon name="refresh" size={18} />
              {checkingAll ? 'Checking' : 'Check all prices'}
            </button>
          )}
        </header>

        <form className="track-form" onSubmit={handleAdd} noValidate>
          <h2 className="track-form__title">Track a product</h2>
          <div className="track-form__grid">
            <label className="field field--wide">
              <span>Product</span>
              <input
                ref={nameRef}
                type="text"
                value={form.name}
                onChange={(event) => { setForm({ ...form, name: event.target.value }); setFormError(''); }}
                placeholder="Acer Aspire 7 (16GB, 512GB)"
                maxLength={200}
                autoComplete="off"
              />
            </label>
            <label className="field field--wide">
              <span>Product page address (optional)</span>
              <input
                type="url"
                inputMode="url"
                value={form.url}
                onChange={(event) => setForm({ ...form, url: event.target.value })}
                placeholder="https://shop.example.com/product/..."
                autoComplete="off"
                spellCheck={false}
              />
            </label>
            <label className="field">
              <span>Target price (optional)</span>
              <input
                type="text"
                inputMode="decimal"
                value={form.targetPrice}
                onChange={(event) => { setForm({ ...form, targetPrice: event.target.value }); setFormError(''); }}
                placeholder="75,000"
                autoComplete="off"
              />
            </label>
            <label className="field">
              <span>Currency</span>
              <select value={currency} onChange={(event) => setCurrency(event.target.value)}>
                {CURRENCIES.map((option) => (
                  <option key={option.value} value={option.value}>{option.value} ({option.symbol})</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Shopping in</span>
              <select value={market} onChange={(event) => setMarket(event.target.value)}>
                {MARKETS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <button type="submit" className="btn btn--primary" disabled={adding}>
              <Icon name="plus" size={18} />
              Track price
            </button>
          </div>
          {formError && (
            <p className="ask__error" role="alert">
              <Icon name="alert" size={18} />
              {formError}
            </p>
          )}
          <p className="track-form__hint">
            With the product's page address, the exact price is read from the store's own page. Without it,{' '}
            {BRAND.short} estimates the price from web search and links to where it found it.
          </p>
        </form>

        {status === 'loading' && (
          <div role="status">
            <span className="sr-only">Loading your tracked products</span>
            <div className="skeleton skeleton--rows" aria-hidden="true">
              <span />
              <span />
            </div>
          </div>
        )}

        {status === 'ready' && items.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Icon name="trend" size={28} />
            </span>
            <h2>Nothing tracked yet</h2>
            <p>
              Add a product above, or run a recommendation and press "Track a price" under the report to pick one of
              its suggestions.
            </p>
            <button type="button" className="btn btn--outline" onClick={onGoResearch}>
              Get a recommendation
            </button>
          </div>
        )}

        {status === 'ready' && items.length > 0 && (
          <>
            <ul className="tracked">
              {items.map((item) => (
                <TrackedProduct
                  key={item.id}
                  item={item}
                  checking={Boolean(checking[item.id])}
                  message={messages[item.id]}
                  disabled={busy}
                  onCheck={() => runCheck(item, storage)}
                  onRemove={() => handleRemove(item)}
                />
              ))}
            </ul>
            <p className="tracker__storage">
              {storage === 'server'
                ? dailyChecks
                  ? 'Your list is saved on the server and every product is re-checked about once a day.'
                  : 'Your list is saved on the server. Prices are checked when you press "Check now".'
                : 'Your list is saved in this browser only. Prices are checked when you press "Check now".'}
            </p>
          </>
        )}
      </div>
    </section>
  );
}

function TrackedProduct({ item, checking, message, disabled, onCheck, onRemove }) {
  const { points, latest, previous, lowest, change, changePercent, targetReached } = summarise(item);
  const money = (amount) => formatPrice(amount, item.currency);

  let movement = null;
  if (latest && previous) {
    if (change < 0) movement = { tone: 'down', icon: 'down', text: `Down ${money(-change)} (${Math.abs(changePercent).toFixed(1)}%) since the last check` };
    else if (change > 0) movement = { tone: 'up', icon: 'up', text: `Up ${money(change)} (${changePercent.toFixed(1)}%) since the last check` };
    else movement = { tone: 'flat', icon: null, text: 'No change since the last check' };
  }

  return (
    <li className={`tracked__item${targetReached ? ' is-reached' : ''}`}>
      <div className="tracked__main">
        <h3 className="tracked__name">
          {item.url ? (
            <a href={item.url} target="_blank" rel="noopener noreferrer nofollow">
              {item.name}
            </a>
          ) : (
            item.name
          )}
        </h3>

        {latest ? (
          <>
            <p className="tracked__price">{money(latest.price)}</p>
            {movement && (
              <p className={`tracked__move tracked__move--${movement.tone}`}>
                {movement.icon && <Icon name={movement.icon} size={16} />}
                {movement.text}
              </p>
            )}
            <p className="tracked__source">
              {latest.method === 'page' ? 'Read from the store page' : 'Estimate from web search'}
              {latest.store ? `, ${latest.store}` : latest.url ? `, ${siteName(latest.url)}` : ''}
              {latest.method === 'search' && latest.url && (
                <>
                  {' '}
                  <a href={latest.url} target="_blank" rel="noopener noreferrer nofollow">
                    See where
                  </a>
                </>
              )}
            </p>
          </>
        ) : (
          <p className="tracked__waiting">{checking ? 'Taking the first reading' : 'No price reading yet'}</p>
        )}

        {message && !checking && <p className="tracked__message">{message}</p>}

        <p className="tracked__meta">
          {item.targetPrice ? (
            <span className={targetReached ? 'tracked__target is-reached' : 'tracked__target'}>
              <Icon name={targetReached ? 'check' : 'target'} size={16} />
              {targetReached
                ? `At or below your target of ${money(item.targetPrice)}`
                : latest
                  ? `${money(latest.price - item.targetPrice)} above your target of ${money(item.targetPrice)}`
                  : `Target ${money(item.targetPrice)}`}
            </span>
          ) : null}
          {lowest && points.length > 1 && <span>Lowest seen {money(lowest.price)}</span>}
          {item.lastCheckedAt && <span>Checked {timeAgo(item.lastCheckedAt)}</span>}
        </p>
      </div>

      <div className="tracked__side">
        {points.length > 1 ? (
          <figure className="tracked__chart">
            <Sparkline prices={points.map((point) => point.price)} />
            <figcaption>{points.length} readings</figcaption>
          </figure>
        ) : (
          latest && <p className="tracked__chart-empty">Check again later to start a price history.</p>
        )}
        <div className="tracked__actions">
          <button type="button" className="btn btn--outline btn--compact" onClick={onCheck} disabled={disabled}>
            {checking ? <span className="spinner spinner--ink" aria-hidden="true" /> : <Icon name="refresh" size={16} />}
            {checking ? 'Checking' : 'Check now'}
          </button>
          <button type="button" className="btn btn--quiet btn--compact btn--danger" onClick={onRemove} disabled={disabled}>
            <Icon name="trash" size={16} />
            Remove
          </button>
        </div>
      </div>
    </li>
  );
}
