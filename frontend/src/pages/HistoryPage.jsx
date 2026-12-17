// The History page: questions this browser has asked before.
// Students can reopen an answer, ask it again, delete one item, or clear all.

import { useCallback, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import AnswerBody from '../components/AnswerBody.jsx';
import { clearHistory, deleteHistoryItem, getHistory } from '../services/api.js';
import { copyText } from '../services/clipboard.js';
import { toPlainText } from '../services/formatAnswer.js';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date);
}

export default function HistoryPage({ notify, onAskAgain, onGoAsk }) {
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
      notify('success', 'Question deleted');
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

  async function handleCopy(answer) {
    const worked = await copyText(toPlainText(answer));
    notify(worked ? 'success' : 'error', worked ? 'Answer copied' : "Couldn't copy automatically. Select the text and copy it by hand.");
  }

  const { status, items, configured } = state;
  const hasItems = status === 'ready' && items.length > 0;

  return (
    <section className="history" aria-labelledby="history-title">
      <div className="container container--narrow">
        <header className="history__head">
          <div>
            <h1 className="history__title" id="history-title">
              Your history
            </h1>
            <p className="section__lead">Questions asked from this browser, newest first.</p>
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
                {items.length === 1 ? 'Delete your saved question?' : `Delete all ${items.length} saved questions?`}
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
          <div className="history__loading" role="status">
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
            <p>Questions will be saved here once the database is connected. You can still ask anything in the meantime.</p>
            {import.meta.env.DEV && (
              <p className="dev-hint">
                <strong>Developer hint:</strong> add SUPABASE_URL and SUPABASE_SECRET_KEY to backend/.env, create the
                table from backend/database/schema.sql, then restart the backend.
              </p>
            )}
            <button type="button" className="btn btn--primary" onClick={onGoAsk}>
              Ask a question
            </button>
          </div>
        )}

        {status === 'ready' && configured && items.length === 0 && (
          <div className="empty">
            <span className="empty__icon">
              <Icon name="clock" size={28} />
            </span>
            <h2>No questions yet</h2>
            <p>Everything you ask will be saved here so you can come back to it.</p>
            <button type="button" className="btn btn--primary" onClick={onGoAsk}>
              Ask your first question
            </button>
          </div>
        )}

        {hasItems && (
          <ul className="history__list">
            {items.map((item) => {
              const isOpen = openId === item.id;
              return (
                <li key={item.id} className={`history-item${isOpen ? ' is-open' : ''}`}>
                  <button
                    type="button"
                    className="history-item__toggle"
                    aria-expanded={isOpen}
                    aria-controls={`history-answer-${item.id}`}
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                  >
                    <span className="history-item__text">
                      <span className="history-item__question">{item.question}</span>
                      <span className="history-item__date">{formatDate(item.createdAt)}</span>
                    </span>
                    <Icon name="chevron" size={20} className="history-item__chevron" />
                  </button>

                  {isOpen && (
                    <div className="history-item__answer" id={`history-answer-${item.id}`}>
                      <AnswerBody answer={item.answer} fallbackTitle="Explanation" />
                      <div className="history-item__actions">
                        <button type="button" className="btn btn--outline btn--compact" onClick={() => handleCopy(item.answer)}>
                          <Icon name="copy" size={16} />
                          Copy answer
                        </button>
                        <button type="button" className="btn btn--quiet btn--compact" onClick={() => onAskAgain(item.question)}>
                          <Icon name="refresh" size={16} />
                          Ask again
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
