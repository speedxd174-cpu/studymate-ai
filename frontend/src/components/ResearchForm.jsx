// The research box: choose what kind of help you want, describe it, and set
// the country, currency and budget that shape the research.

import { useEffect } from 'react';
import Icon from './Icon.jsx';
import { CURRENCIES, MARKETS, MODES, PRIORITIES, modeInfo } from '../config/markets.js';

const PROVIDER_LABELS = {
  openrouter: 'OpenRouter',
  gemini: 'Google Gemini',
  groq: 'Groq',
  cloudflare: 'Cloudflare',
  sambanova: 'SambaNova',
  cerebras: 'Cerebras',
  edenai: 'Eden AI',
};

const MODE_ICONS = { recommend: 'search', compare: 'columns', alternatives: 'swap', listing: 'shield' };

export default function ResearchForm({
  mode,
  onModeChange,
  text,
  onTextChange,
  listingUrl,
  onListingUrlChange,
  budget,
  onBudgetChange,
  currency,
  onCurrencyChange,
  market,
  onMarketChange,
  priority,
  onPriorityChange,
  models = [],
  selection = 'auto',
  onSelectionChange,
  onSubmit,
  onClear,
  loading,
  maxLength,
  error,
  inputRef,
}) {
  const info = modeInfo(mode);
  const isListing = mode === 'listing';
  const limit = isListing ? 4000 : maxLength;
  const length = text.length;
  const isOver = text.trim().length > limit;
  const isNear = !isOver && length >= limit * 0.9;
  const hasInput = Boolean(text || (isListing && listingUrl) || budget);

  // Grow the box as the shopper types, up to a sensible height.
  useEffect(() => {
    const box = inputRef.current;
    if (!box) return;
    box.style.height = 'auto';
    box.style.height = `${Math.min(box.scrollHeight, 260)}px`;
  }, [text, mode, inputRef]);

  function handleKeyDown(event) {
    // Enter sends the request. Shift + Enter adds a new line (needed when
    // listing products to compare, or pasting a listing).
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
      <fieldset className="modes">
        <legend className="sr-only">What do you need?</legend>
        {MODES.map((option) => (
          <label key={option.value} className="modes__option">
            <input
              type="radio"
              name="mode"
              value={option.value}
              checked={mode === option.value}
              onChange={() => onModeChange(option.value)}
              disabled={loading}
            />
            <span>
              <Icon name={MODE_ICONS[option.value]} size={18} />
              {option.label}
            </span>
          </label>
        ))}
      </fieldset>

      <div className="ask__body">
        <p className="ask__title" id="ask-title">
          {info.title} <span id="ask-help">{info.help}</span>
        </p>

        {isListing && (
          <label className="ask__url">
            <span>Listing address</span>
            <input
              type="url"
              inputMode="url"
              value={listingUrl}
              onChange={(event) => onListingUrlChange(event.target.value)}
              placeholder="https://shop.example.com/product/..."
              autoComplete="off"
              spellCheck={false}
              disabled={loading}
            />
          </label>
        )}

        <label className="sr-only" htmlFor="request">
          {isListing ? 'Listing details' : info.title}
        </label>
        <textarea
          id="request"
          ref={inputRef}
          className="ask__input"
          rows={2}
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={info.placeholder}
          aria-describedby={`ask-help request-count${error ? ' request-error' : ''}`}
          aria-invalid={error ? 'true' : undefined}
          enterKeyHint="send"
          autoComplete="off"
        />

        <div className="ask__meta">
          <p>Press Enter to send. Shift + Enter adds a new line.</p>
          <p
            id="request-count"
            className={`ask__count${isOver ? ' is-over' : ''}${isNear ? ' is-near' : ''}`}
            aria-label={`${length} of ${limit} characters used`}
          >
            {length} / {limit}
          </p>
        </div>

        {error && (
          <p id="request-error" className="ask__error" role="alert">
            <Icon name="alert" size={18} />
            {error}
          </p>
        )}
      </div>

      <div className="ask__bar">
        <div className="ask__options">
          {mode === 'recommend' && (
            <label className="field field--budget">
              <span>Budget</span>
              <input
                type="text"
                inputMode="decimal"
                value={budget}
                onChange={(event) => onBudgetChange(event.target.value)}
                placeholder="No limit"
                autoComplete="off"
                disabled={loading}
              />
            </label>
          )}

          <label className="field">
            <span>Currency</span>
            <select value={currency} onChange={(event) => onCurrencyChange(event.target.value)} disabled={loading}>
              {CURRENCIES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.value} ({option.symbol})
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Shopping in</span>
            <select value={market} onChange={(event) => onMarketChange(event.target.value)} disabled={loading}>
              {MARKETS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          {models.length > 0 && (
            <label className="field field--model">
              <span>AI model</span>
              <select value={selection} onChange={(event) => onSelectionChange?.(event.target.value)} disabled={loading}>
                <option value="auto">Auto (recommended)</option>
                {models.map((m) => (
                  <option key={`${m.provider}:${m.id}`} value={`${m.provider}:${m.id}`}>
                    {PROVIDER_LABELS[m.provider] || m.provider}: {m.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {mode === 'recommend' && (
          <fieldset className="pills">
            <legend>What matters most</legend>
            <div className="pills__options">
              {PRIORITIES.map((option) => (
                <label key={option.value} className="pills__option">
                  <input
                    type="radio"
                    name="priority"
                    value={option.value}
                    checked={priority === option.value}
                    onChange={() => onPriorityChange(option.value)}
                    disabled={loading}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div className="ask__actions">
          <button type="button" className="btn btn--quiet" onClick={onClear} disabled={!hasInput || loading}>
            Clear
          </button>
          <button type="submit" className="btn btn--primary" disabled={loading}>
            {loading ? (
              <>
                <span className="spinner" aria-hidden="true" />
                {info.busy}
              </>
            ) : (
              <>
                <Icon name={MODE_ICONS[mode]} size={18} />
                {info.action}
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
