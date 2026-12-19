// The top of the website. It keeps track of:
//   - which page is showing (home, price tracker, history, login, privacy)
//   - the request being typed and the report that came back
//   - whether the backend is reachable

import { useCallback, useEffect, useRef, useState } from 'react';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import StatusBanner from './components/StatusBanner.jsx';
import Toasts, { useToasts } from './components/Toast.jsx';
import HomePage from './pages/HomePage.jsx';
import TrackerPage from './pages/TrackerPage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import AuthPage from './pages/AuthPage.jsx';
import PrivacyPage from './pages/PrivacyPage.jsx';
import { checkListing, getHealth, getModels, runResearch } from './services/api.js';
import { loadPrefs, savePrefs } from './services/prefs.js';
import { supabase } from './services/supabase.js';
import { MODES, marketInfo, modeInfo } from './config/markets.js';

const DEFAULT_MAX_LENGTH = 1000;
const MAX_DETAILS_LENGTH = 4000; // pasted listing text
const MIN_LENGTH = 3;

// Pages: "#/tracker", "#/history", "#/auth" and "#/privacy" are separate
// views; everything else is the home page.
const ROUTE_HASHES = { tracker: '#/tracker', history: '#/history', auth: '#/auth', privacy: '#/privacy' };

const readView = () => {
  const hash = window.location.hash;
  return Object.keys(ROUTE_HASHES).find((view) => hash.startsWith(ROUTE_HASHES[view])) || 'home';
};

const scrollBehavior = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

// "A vs B" or one product per line -> how many products were named.
const countProducts = (text) => {
  const split = (pattern) => text.split(pattern).map((name) => name.trim()).filter((name) => name.length >= 2);
  const products = split(/\n|;|\s+(?:vs\.?|versus)\s+/i);
  return (products.length >= 2 ? products : split(/,/)).length;
};

const EMPTY_TEXTS = Object.fromEntries(MODES.map((mode) => [mode.value, '']));

export default function App() {
  const [view, setView] = useState(readView);
  const [backend, setBackend] = useState({ status: 'checking', aiConfigured: null, dailyChecks: false, maxQueryLength: DEFAULT_MAX_LENGTH });
  const [mode, setMode] = useState('recommend');
  const [texts, setTexts] = useState(EMPTY_TEXTS); // what is typed under each mode's tab
  const [listingUrl, setListingUrl] = useState('');
  const [budget, setBudget] = useState('');
  const [prefs, setPrefs] = useState(loadPrefs); // { market, currency }
  const [priority, setPriority] = useState('any');
  const [models, setModels] = useState([]);
  const [selection, setSelection] = useState('auto'); // "auto" or "provider:model"
  const [user, setUser] = useState(null); // logged-in shopper (Supabase Auth)
  const [fieldError, setFieldError] = useState('');
  const [run, setRun] = useState({ status: 'idle' }); // idle | loading | success | error
  const [trackerDraft, setTrackerDraft] = useState(null); // a product name on its way to the tracker

  const inputRef = useRef(null);
  const reportRef = useRef(null);
  const pendingScroll = useRef(null);
  const latestRequest = useRef(0);
  const { toasts, notify, dismiss } = useToasts();

  const text = texts[mode];
  const setText = (value, forMode = mode) => setTexts((current) => ({ ...current, [forMode]: value }));

  // ---- Is the backend running? --------------------------------------------
  const checkBackend = useCallback(async () => {
    try {
      const health = await getHealth();
      setBackend({
        status: 'online',
        aiConfigured: health.ai?.configured ?? null,
        dailyChecks: Boolean(health.priceTracking?.dailyChecks),
        maxQueryLength: health.limits?.maxQueryLength || DEFAULT_MAX_LENGTH,
      });
    } catch {
      setBackend((current) => ({ ...current, status: 'offline' }));
    }
  }, []);

  useEffect(() => {
    checkBackend();
  }, [checkBackend]);

  // Load the verified models this server can actually run (key configured).
  useEffect(() => {
    let cancelled = false;
    getModels()
      .then((data) => { if (!cancelled) setModels(data.models || []); })
      .catch(() => { if (!cancelled) setModels([]); });
    return () => { cancelled = true; };
  }, []);

  // Remember the chosen country and currency on this device.
  useEffect(() => {
    savePrefs(prefs);
  }, [prefs]);

  // ---- Moving around the site ---------------------------------------------
  useEffect(() => {
    const onHashChange = () => setView(readView());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const runPendingScroll = useCallback(() => {
    const target = pendingScroll.current;
    pendingScroll.current = null;
    if (!target) return;

    const behavior = scrollBehavior();
    if (target === 'top') {
      window.scrollTo({ top: 0, behavior });
    } else if (target === 'ask') {
      document.getElementById('ask')?.scrollIntoView({ behavior, block: 'center' });
      inputRef.current?.focus({ preventScroll: true });
    } else {
      document.getElementById(target)?.scrollIntoView({ behavior, block: 'start' });
    }
  }, []);

  // After switching page, scroll to wherever the visitor asked to go.
  useEffect(() => {
    runPendingScroll();
  }, [view, runPendingScroll]);

  const navigate = useCallback((target) => {
    const wantedView = ROUTE_HASHES[target] ? target : 'home';
    pendingScroll.current = wantedView === 'home' ? target : 'top';

    if (wantedView !== readView()) {
      window.location.hash = ROUTE_HASHES[wantedView] || '#/';
    } else {
      runPendingScroll();
    }
  }, [runPendingScroll]);

  // ---- Login session (optional; guests keep working) ------------------------
  useEffect(() => {
    if (!supabase) return undefined;
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) setUser(data?.session?.user ?? null);
    }).catch(() => {});
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => { cancelled = true; listener?.subscription?.unsubscribe(); };
  }, []);

  async function handleLogout() {
    try { await supabase?.auth.signOut(); } catch { /* already signed out */ }
    setUser(null);
    notify('success', 'Logged out');
    navigate('top');
  }

  // ---- Sending a request ---------------------------------------------------
  // request: everything needed to run (and re-run) one piece of research.
  //   { mode, text, url, budget, market, currency, priority }
  async function send(request) {
    if (run.status === 'loading') return;

    const trimmed = request.text.trim();
    const url = (request.url || '').trim();
    const isListing = request.mode === 'listing';
    const maxLength = isListing ? MAX_DETAILS_LENGTH : backend.maxQueryLength;
    const budgetNumber = Number(String(request.budget || '').replace(/[,\s]/g, ''));

    // Check the request in the browser first, so obvious problems get an
    // instant message. The backend checks again; it never trusts the browser.
    let problem = '';
    if (isListing) {
      if (!url && trimmed.length < MIN_LENGTH) problem = "Paste the listing's web address, or its details, first.";
    } else if (trimmed.length === 0) problem = 'Tell ShopMate what you are looking for first.';
    else if (trimmed.length < MIN_LENGTH) problem = 'Add a little more detail so ShopMate can research it.';
    else if (request.mode === 'compare' && countProducts(trimmed) < 2) problem = 'Name at least two products to compare, one per line or separated by "vs".';
    else if (request.mode === 'compare' && countProducts(trimmed) > 5) problem = 'Compare up to five products at a time.';
    if (!problem && trimmed.length > maxLength) problem = `That can be up to ${maxLength} characters. Yours is ${trimmed.length - maxLength} over.`;
    if (!problem && request.mode === 'recommend' && request.budget && !(budgetNumber > 0)) problem = 'The budget must be a number, for example 80000.';

    if (problem) {
      setFieldError(problem);
      inputRef.current?.focus();
      return;
    }

    setFieldError('');
    const requestNumber = ++latestRequest.current;
    const sent = { ...request, text: trimmed, url };
    const label = isListing ? url || trimmed : trimmed;
    setRun({ status: 'loading', mode: request.mode, label, request: sent });
    requestAnimationFrame(() => {
      reportRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    });

    try {
      const selected = models.find((m) => `${m.provider}:${m.id}` === selection);
      const choice = selected ? { provider: selected.provider, model: selected.id } : undefined;
      const result = isListing
        ? await checkListing({ url, details: trimmed, market: request.market, currency: request.currency }, choice)
        : await runResearch({
          mode: request.mode,
          query: trimmed,
          market: request.market,
          currency: request.currency,
          budget: request.mode === 'recommend' && budgetNumber > 0 ? budgetNumber : undefined,
          priority: request.mode === 'recommend' && request.priority !== 'any' ? request.priority : undefined,
        }, choice);

      if (requestNumber !== latestRequest.current) return;
      setRun({ status: 'success', mode: request.mode, label, request: sent, result });
      // A listing check can succeed on its automatic findings alone.
      setBackend((current) => ({ ...current, status: 'online', aiConfigured: result.assessmentError ? current.aiConfigured : true }));
    } catch (error) {
      if (requestNumber !== latestRequest.current) return;
      setRun({ status: 'error', mode: request.mode, label, request: sent, message: error.message, hint: error.hint });
      notify('error', error.message);
      if (error.code === 'NETWORK') {
        setBackend((current) => ({ ...current, status: 'offline' }));
      }
    }
  }

  // The request as the form currently stands.
  const currentRequest = (overrides = {}) => ({
    mode,
    text,
    url: listingUrl,
    budget,
    market: prefs.market,
    currency: prefs.currency,
    priority,
    ...overrides,
  });

  function handleModeChange(next) {
    setMode(next);
    setFieldError('');
  }

  function handleTextChange(value) {
    setText(value);
    if (fieldError) setFieldError('');
  }

  // Choosing a country switches to that country's currency.
  function handleMarketChange(market) {
    setPrefs({ market, currency: marketInfo(market).currency });
  }

  function handleClear() {
    setText('');
    if (mode === 'listing') setListingUrl('');
    if (mode === 'recommend') setBudget('');
    setFieldError('');
    inputRef.current?.focus();
  }

  // An example button fills in the request and sends it straight away.
  function handleExample(example) {
    setMode(example.mode);
    setText(example.text, example.mode);
    if (example.mode === 'listing') setListingUrl('');
    send(currentRequest({ mode: example.mode, text: example.text, url: '', budget: '' }));
  }

  // "Get a recommendation", "Check a listing"...: switch the form and go to it.
  function handleStart(nextMode) {
    handleModeChange(nextMode);
    navigate('ask');
  }

  function handleNewRequest() {
    latestRequest.current += 1;
    setRun({ status: 'idle' });
    setText('');
    setFieldError('');
    navigate('ask');
  }

  // From the History page: put an old request back in the box.
  function handleRunAgain(item) {
    const nextMode = MODES.some((option) => option.value === item.mode) ? item.mode : 'recommend';
    const isAddress = /^https?:\/\//i.test(item.query);
    setMode(nextMode);
    if (nextMode === 'listing' && isAddress) {
      setListingUrl(item.query);
      setText('', nextMode);
    } else {
      setText(item.query, nextMode);
    }
    setFieldError('');
    navigate('ask');
  }

  // From a report: start tracking one of its products.
  function handleTrack(name) {
    setTrackerDraft(name);
    navigate('tracker');
  }

  const clearTrackerDraft = useCallback(() => setTrackerDraft(null), []);

  const formProps = {
    mode,
    onModeChange: handleModeChange,
    text,
    onTextChange: handleTextChange,
    listingUrl,
    onListingUrlChange: (value) => { setListingUrl(value); if (fieldError) setFieldError(''); },
    budget,
    onBudgetChange: (value) => { setBudget(value); if (fieldError) setFieldError(''); },
    currency: prefs.currency,
    onCurrencyChange: (currency) => setPrefs((current) => ({ ...current, currency })),
    market: prefs.market,
    onMarketChange: handleMarketChange,
    priority,
    onPriorityChange: setPriority,
    models,
    selection,
    onSelectionChange: setSelection,
    onSubmit: () => send(currentRequest()),
    onClear: handleClear,
    maxLength: backend.maxQueryLength,
    error: fieldError,
    inputRef,
  };

  // A short status line read out by screen readers.
  const liveStatus =
    run.status === 'loading'
      ? `ShopMate is working on your ${modeInfo(run.mode).noun.toLowerCase()}.`
      : run.status === 'success'
        ? `Your ${modeInfo(run.mode).noun.toLowerCase()} is ready.`
        : run.status === 'error'
          ? `No report this time. ${run.message}`
          : '';

  return (
    <>
      <a className="skip-link" href="#main" onClick={(event) => { event.preventDefault(); document.getElementById('main')?.focus(); }}>
        Skip to main content
      </a>
      <Navbar view={view} onNavigate={navigate} user={user} onLogout={handleLogout} />
      <StatusBanner backend={backend} onRetry={checkBackend} />

      <main id="main" tabIndex={-1}>
        {view === 'tracker' ? (
          <TrackerPage
            notify={notify}
            draft={trackerDraft}
            onDraftUsed={clearTrackerDraft}
            prefs={prefs}
            dailyChecks={backend.dailyChecks}
            onGoResearch={() => handleStart('recommend')}
          />
        ) : view === 'history' ? (
          <HistoryPage notify={notify} onRunAgain={handleRunAgain} onGoResearch={() => navigate('ask')} />
        ) : view === 'auth' ? (
          <AuthPage notify={notify} onSuccess={() => navigate('top')} />
        ) : view === 'privacy' ? (
          <PrivacyPage />
        ) : (
          <HomePage
            formProps={formProps}
            run={run}
            onExample={handleExample}
            onStart={handleStart}
            onNavigate={navigate}
            onRetry={() => send(run.request)}
            onNewRequest={handleNewRequest}
            onTrack={handleTrack}
            notify={notify}
            reportRef={reportRef}
          />
        )}
      </main>

      <Footer onNavigate={navigate} />
      <Toasts toasts={toasts} onDismiss={dismiss} />
      <p className="sr-only" role="status" aria-live="polite">
        {liveStatus}
      </p>
    </>
  );
}
