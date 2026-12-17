import { useEffect } from 'react';
import Icon from './Icon.jsx';

const LEVELS = [
  { value: 'any', label: 'Any level' },
  { value: 'school', label: 'School' },
  { value: 'high-school', label: 'High school' },
  { value: 'university', label: 'University' },
];

const PROVIDER_LABELS = {
  openrouter: 'OpenRouter',
  gemini: 'Google Gemini',
  groq: 'Groq',
  cloudflare: 'Cloudflare',
  sambanova: 'SambaNova',
};

const SUBJECTS = [
  { value: 'general', label: 'General' },
  { value: 'science', label: 'Science' },
  { value: 'math', label: 'Mathematics' },
  { value: 'history', label: 'History' },
  { value: 'geography', label: 'Geography' },
  { value: 'english', label: 'English' },
  { value: 'computer-science', label: 'Computer science' },
  { value: 'other', label: 'Other' },
];

export default function QuestionForm({
  question,
  onQuestionChange,
  onSubmit,
  onClear,
  level,
  onLevelChange,
  models = [],
  selection = 'auto',
  onSelectionChange,
  subject = 'general',
  onSubjectChange,
  loading,
  maxLength,
  error,
  inputRef,
}) {
  const length = question.length;
  const isOver = question.trim().length > maxLength;
  const isNear = !isOver && length >= maxLength * 0.9;

  // Grow the box as the student types, up to a sensible height.
  useEffect(() => {
    const box = inputRef.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${Math.min(box.scrollHeight, 260)}px`;
  }, [question, inputRef]);

  function handleKeyDown(event) {
    // Enter asks the question. Shift + Enter adds a new line.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onSubmit();
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form id="ask" className={`ask${error ? ' has-error' : ''}`} onSubmit={handleSubmit} noValidate>
      <label className="sr-only" htmlFor="question">
        Your question
      </label>
      <textarea
        id="question"
        ref={inputRef}
        className="ask__input"
        rows={2}
        value={question}
        onChange={(event) => onQuestionChange(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Ask anything you want to understand..."
        aria-describedby={`question-help question-count${error ? ' question-error' : ''}`}
        aria-invalid={error ? 'true' : undefined}
        enterKeyHint="send"
        autoComplete="off"
      />

      <div className="ask__meta">
        <p id="question-help">Press Enter to ask. Shift + Enter adds a new line.</p>
        <p
          id="question-count"
          className={`ask__count${isOver ? ' is-over' : ''}${isNear ? ' is-near' : ''}`}
          aria-label={`${length} of ${maxLength} characters used`}
        >
          {length} / {maxLength}
        </p>
      </div>

      {error && (
        <p id="question-error" className="ask__error" role="alert">
          <Icon name="alert" size={18} />
          {error}
        </p>
      )}

      <div className="ask__bar">
        <fieldset className="levels">
          <legend>Explain for</legend>
          <div className="levels__options">
            {LEVELS.map((option) => (
              <label key={option.value} className="levels__option">
                <input
                  type="radio"
                  name="level"
                  value={option.value}
                  checked={level === option.value}
                  onChange={() => onLevelChange(option.value)}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="model-select">
          <span>Subject</span>
          <select
            value={subject}
            onChange={(event) => onSubjectChange?.(event.target.value)}
            disabled={loading}
            aria-label="Subject"
          >
            {SUBJECTS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </label>

        <label className="model-select">
          <span>AI model</span>
          <select
            value={selection}
            onChange={(event) => onSelectionChange?.(event.target.value)}
            disabled={!models.length || loading}
            aria-label="AI model"
          >
            <option value="auto">Auto (recommended)</option>
            {models.map((m) => (
              <option key={`${m.provider}:${m.id}`} value={`${m.provider}:${m.id}`}>
                {(PROVIDER_LABELS[m.provider] || m.provider)} — {m.label}
              </option>
            ))}
          </select>
        </label>

        <div className="ask__actions">
          <button type="button" className="btn btn--quiet" onClick={onClear} disabled={!question || loading}>
            Clear
          </button>
          <button type="submit" className="btn btn--primary" disabled={loading}>
            {loading ? (
              <>
                <span className="spinner" aria-hidden="true" />
                Thinking
              </>
            ) : (
              <>
                <Icon name="sparkle" size={18} />
                Ask AI
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
