// Shows what happened after the student asked: a loading card, the answer
// card, or an error card.

import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import AnswerBody from './AnswerBody.jsx';
import { copyText } from '../services/clipboard.js';
import { toPlainText } from '../services/formatAnswer.js';

const PROVIDER_LABELS = {
  openrouter: 'OpenRouter',
  gemini: 'Google Gemini',
  groq: 'Groq',
  cloudflare: 'Cloudflare',
  sambanova: 'SambaNova',
  pollinations: 'Pollinations',
};

export default function AnswerPanel({ ask, onRetry, onNewQuestion, notify, panelRef }) {
  if (ask.status === 'idle') return <div ref={panelRef} />;

  return (
    <section ref={panelRef} className="answer-panel" aria-label="Answer">
      <div className="container container--narrow">
        {ask.status === 'loading' && <LoadingCard question={ask.question} />}
        {ask.status === 'error' && <ErrorCard ask={ask} onRetry={onRetry} />}
        {ask.status === 'success' && <AnswerCard ask={ask} onRetry={onRetry} onNewQuestion={onNewQuestion} notify={notify} />}
      </div>
    </section>
  );
}

function QuestionLine({ question }) {
  return (
    <p className="answer-card__question">
      <span>You asked</span>
      {question}
    </p>
  );
}

function LoadingCard({ question }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <article className="answer-card answer-card--loading" aria-busy="true">
      <QuestionLine question={question} />
      <div className="thinking">
        <span className="thinking__dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <p>
          StudyMate is writing your explanation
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

function ErrorCard({ ask, onRetry }) {
  return (
    <article className="answer-card answer-card--error">
      <QuestionLine question={ask.question} />
      <div className="notice notice--error">
        <Icon name="alert" size={22} />
        <div>
          <h2 className="notice__title">No answer this time</h2>
          <p>{ask.message}</p>
        </div>
      </div>
      {ask.hint && (
        <p className="dev-hint">
          <strong>Developer hint:</strong> {ask.hint}
        </p>
      )}
      <div className="answer-card__actions">
        <button type="button" className="btn btn--primary" onClick={onRetry}>
          <Icon name="refresh" size={18} />
          Try again
        </button>
      </div>
    </article>
  );
}

function AnswerCard({ ask, onRetry, onNewQuestion, notify }) {
  const [copied, setCopied] = useState(false);

  // Show "Copied" on the button for a moment.
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    const worked = await copyText(toPlainText(ask.answer));
    if (worked) {
      setCopied(true);
      notify('success', 'Answer copied');
    } else {
      notify('error', "Couldn't copy automatically. Select the text and copy it by hand.");
    }
  }

  return (
    <article className="answer-card" aria-labelledby="answer-title">
      <QuestionLine question={ask.question} />

      <AnswerBody answer={ask.answer} fallbackTitle="Your explanation" titleId="answer-title" />

      {ask.truncated && (
        <p className="answer-card__note">
          This answer was cut short because it reached the length limit. Ask a narrower question to get the rest.
        </p>
      )}

      <footer className="answer-card__footer">
        <p className="answer-card__meta">
          Answered by <span className="answer-card__model">{ask.model}</span>
          {ask.provider && <> via <span className="answer-card__model">{PROVIDER_LABELS[ask.provider] || ask.provider}</span></>}
          {ask.saved && ' and saved to your history'}. AI can make mistakes, so check important facts with your
          textbook or teacher.
        </p>
        <div className="answer-card__actions">
          <button type="button" className="btn btn--outline" onClick={handleCopy}>
            <Icon name={copied ? 'check' : 'copy'} size={18} />
            {copied ? 'Copied' : 'Copy answer'}
          </button>
          <button type="button" className="btn btn--quiet" onClick={onRetry} disabled={!ask.question}>
            <Icon name="refresh" size={18} />
            Regenerate
          </button>
          <button type="button" className="btn btn--quiet" onClick={onNewQuestion}>
            <Icon name="plus" size={18} />
            New question
          </button>
        </div>
      </footer>
    </article>
  );
}
