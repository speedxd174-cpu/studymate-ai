// The History page: reports and listing checks this shopper has run before.
// They can reopen one, run it again, delete one item, or clear all.

import { useCallback, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import ReportBody from '../components/ReportBody.jsx';
import SourcesList from '../components/SourcesList.jsx';
import ListingSummary, { RISK_LABELS } from '../components/ListingSummary.jsx';
import { clearHistory, deleteHistoryItem, getHistory } from '../services/api.js';
import { copyText } from '../services/clipboard.js';
import { reportForCopying } from '../services/formatReport.js';
import { modeInfo } from '../config/markets.js';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date);
}

const isWebAddress = (text) => /^https?:\/\//i.test(text || '');

export default function HistoryPage({ notify, onRunAgain, onGoResearch }) {
  const [state, setState] = useState({ status: 'loading', items: [], configured: true });
  const [openId, setOpenId] = useState(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setState((current) => ({ ...current, status: 'loading' }));
    try {
      const data = await getHistory();
      setState({ status: 'ready', items: data.items, configured: data.configured });
    } catch (error) {
      setState({ status: 'error', items: [], configured: true, message: error.message, hint: error.hint });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleDelete(id) {
    setBusy(true);
    try {
      await deleteHistoryItem(id);
      setState((current) => ({ ...current, items: current.items.filter((item) => item.id !== id) }));
      notify('success', 'Report deleted');
    } catch (error) {
      notify('error', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleClearAll() {
    setBusy(true);
    try {
      await clearHistory();
      setState((current) => ({ ...current, items: [] }));
      setConfirmingClear(false);
      notify('success', 'History cleared');
    } catch (error) {
      notify('error', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy(item) {
    const worked = await copyText(reportForCopying(item.report, item.meta?.sources));
    notify(worked ? 'success' : 'error', worked ? 'Report copied' : "Couldn't copy automatically. Select the text and copy it by hand.");
  }

  const { status, items, configured } = state;
  const hasItems = status === 'ready' && items.length > 0;

  return (
    <section className="history" aria-labelledby="history-title">
      <div className="container container--narrow">
        <header className="page-head">
          <div>
            <h1 className="page-head__title" id="history-title">
              Your history
            </h1>
            <p className="section__lead">Reports and listing checks you have run, newest first.</p>
          </div>

          {hasItems && !confirmingClear && (
            <button type="button" className="btn btn--outline btn--danger" onClick={() => setConfirmingClear(true)}>
              <Icon name="trash" size={18} />
              Clear history
            </button>
          )}
        </header>

        {confirmingClear && (
          <div className="notice notice--error confirm" role="alertdialog" aria-labelledby="confirm-title">
            <Icon name="alert" size={22} />
            <div>
              <h2 className="notice__title" id="confirm-title">
                {items.length === 1 ? 'Delete your saved report?' : `Delete all ${items.length} saved reports?`}
              </h2>
              <p>This can't be undone.</p>
              <div className="confirm__actions">
                <button type="button" className="btn btn--danger-solid" onClick={handleClearAll} disabled={busy}>
                  Delete everything
                </button>
                <button type="button" className="btn btn--quiet" onClick={() => setConfirmingClear(false)} disabled={busy}>
                  Keep my history
                </button>
              </div>
            </div>
          </div>
        )}

        {status === 'loading' && (
          <div role="status">
            <span className="sr-only">Loading your history</span>
            <div className="skeleton skeleton--rows" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="empty">
            <div className="notice notice--error">
              <Icon name="alert" size={22} />
              <div>
                <h2 className="notice__title">Your history didn't load</h2>
                <p>{state.message}</p>
              </div>
            </div>
            {state.hint && (
              <p className="dev-hint">
                <strong>Developer hint:</strong> {state.hint}
              </p>
            )}
            <button type="button" className="btn btn--primary" onClick={load}>
              <Icon name="refresh" size={18} />
              Try again
            </button>
          </div>
        )}

        {status === 'ready' && !configured && (
          <div className="empty">
            <span className="empty__icon">
              <Icon name="clock" size={28} />
            </span>
            <h2>History isn't switched on yet</h2>
            <p>Reports will be saved here once the database is connected. Everything else works in the meantime.</p>
            {import.meta.env.DEV && (
              <p className="dev-hint">
                <strong>Developer hint:</strong> add SUPABASE_URL and SUPABASE_SECRET_KEY to backend/.env, create the
                tables from backend/database/schema.sql, then restart the backend.
              </p>
            )}
            <button type="button" className="btn btn--primary" onClick={onGoResearch}>
              Start researching
            </button>
          </div>
        )}

        {status === 'ready' && configured && items.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Icon name="clock" size={28} />
            </span>
            <h2>No reports yet</h2>
            <p>Every report and listing check you run is saved here so you can come back to it.</p>
            <button type="button" className="btn btn--primary" onClick={onGoResearch}>
              Run your first research
            </button>
          </div>
        )}

        {hasItems && (
          <ul className="history__list">
            {items.map((item) => {
              const isOpen = openId === item.id;
              const isListing = item.mode === 'listing';
              const meta = item.meta || {};
              const riskLevel = isListing && RISK_LABELS[meta.risk?.overall] ? meta.risk.overall : null;

              return (
                <li key={item.id} className={`history-item${isOpen ? ' is-open' : ''}`}>
                  <button
                    type="button"
                    className="history-item__toggle"
                    aria-expanded={isOpen}
                    aria-controls={`history-report-${item.id}`}
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                  >
                    <span className="history-item__text">
                      <span className="history-item__query">{item.query}</span>
                      <span className="history-item__date">
                        <span className="history-item__mode">{modeInfo(item.mode).noun}</span>
                        {riskLevel && <span className={`history-item__risk history-item__risk--${riskLevel}`}>{RISK_LABELS[riskLevel]}</span>}
                        {formatDate(item.createdAt)}
                      </span>
                    </span>
                    <Icon name="chevron" size={20} className="history-item__chevron" />
                  </button>

                  {isOpen && (
                    <div className="history-item__report" id={`history-report-${item.id}`}>
                      {isListing && meta.risk && (
                        <ListingSummary
                          result={{
                            risk: meta.risk,
                            signals: meta.signals,
                            page: meta.page,
                            host: meta.host,
                            url: isWebAddress(item.query) ? item.query : null,
                          }}
                        />
                      )}
                      <ReportBody report={item.report} sources={meta.sources} fallbackTitle={isListing ? 'Listing check' : 'Report'} />
                      <SourcesList sources={meta.sources} />
                      <div className="history-item__actions">
                        <button type="button" className="btn btn--outline btn--compact" onClick={() => handleCopy(item)}>
                          <Icon name="copy" size={16} />
                          Copy report
                        </button>
                        <button type="button" className="btn btn--quiet btn--compact" onClick={() => onRunAgain(item)}>
                          <Icon name="refresh" size={16} />
                          Research again
                        </button>
                        <button
                          type="button"
                          className="btn btn--quiet btn--compact btn--danger"
                          onClick={() => handleDelete(item.id)}
                          disabled={busy}
                        >
                          <Icon name="trash" size={16} />
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
