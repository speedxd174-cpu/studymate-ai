// The top of the website. It keeps track of:
//   - which page is showing (home or history)
//   - the question being typed and the answer that came back
//   - whether the backend is reachable

import { useCallback, useEffect, useRef, useState } from 'react';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import StatusBanner from './components/StatusBanner.jsx';
import Toasts, { useToasts } from './components/Toast.jsx';
import HomePage from './pages/HomePage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import AuthPage from './pages/AuthPage.jsx';
import PrivacyPage from './pages/PrivacyPage.jsx';
import { askQuestion, getHealth, getModels } from './services/api.js';
import { supabase } from './services/supabase.js';

const DEFAULT_MAX_LENGTH = 1000;
const MIN_LENGTH = 3;

// Pages: "#/history", "#/auth" and "#/privacy" are separate views;
// everything else is the home page.
const readView = () => {
  const hash = window.location.hash;
  if (hash.startsWith('#/history')) return 'history';
  if (hash.startsWith('#/auth')) return 'auth';
  if (hash.startsWith('#/privacy')) return 'privacy';
  return 'home';
};

const ROUTE_HASHES = { history: '#/history', auth: '#/auth', privacy: '#/privacy' };

const scrollBehavior = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

export default function App() {
  const [view, setView] = useState(readView);
  const [backend, setBackend] = useState({ status: 'checking', aiConfigured: null, maxQuestionLength: DEFAULT_MAX_LENGTH });
  const [question, setQuestion] = useState('');
  const [level, setLevel] = useState('any');
  const [models, setModels] = useState([]);
  const [selection, setSelection] = useState('auto'); // "auto" or "provider:model"
  const [subject, setSubject] = useState('general');
  const [user, setUser] = useState(null); // logged-in student (Supabase Auth)
  const [fieldError, setFieldError] = useState('');
  const [ask, setAsk] = useState({ status: 'idle' }); // idle | loading | success | error

  const inputRef = useRef(null);
  const answerRef = useRef(null);
  const pendingScroll = useRef(null);
  const latestRequest = useRef(0);
  const { toasts, notify, dismiss } = useToasts();

  // ---- Is the backend running? --------------------------------------------
  const checkBackend = useCallback(async () => {
    try {
      const health = await getHealth();
      setBackend({
        status: 'online',
        aiConfigured: health.ai?.configured ?? null,
        maxQuestionLength: health.limits?.maxQuestionLength || DEFAULT_MAX_LENGTH,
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

  function navigate(target) {
    const wantedView = ROUTE_HASHES[target] ? target : 'home';
    pendingScroll.current = wantedView === 'home' ? target : 'top';

    if (wantedView !== view) {
      window.location.hash = ROUTE_HASHES[wantedView] || '#/';
    } else {
      runPendingScroll();
    }
  }

  // ---- Student login session (optional; guests keep working) ---------------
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

  // ---- Asking a question ---------------------------------------------------
  async function submitQuestion(text = question) {
    if (ask.status === 'loading') return;

    const trimmed = text.trim();
    const maxLength = backend.maxQuestionLength;

    // Check the question in the browser first, so obvious problems get an
    // instant message. The backend checks again; it never trusts the browser.
    let problem = '';
    if (trimmed.length === 0) problem = 'Type a question first.';
    else if (trimmed.length < MIN_LENGTH) problem = 'Add a little more detail so StudyMate can help.';
    else if (trimmed.length > maxLength) problem = `Questions can be up to ${maxLength} characters. Yours is ${trimmed.length - maxLength} over.`;

    if (problem) {
      setFieldError(problem);
      inputRef.current?.focus();
      return;
    }

    setFieldError('');
    const requestNumber = ++latestRequest.current;
    setAsk({ status: 'loading', question: trimmed });
    requestAnimationFrame(() => {
      answerRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    });

    try {
      const selected = models.find((m) => `${m.provider}:${m.id}` === selection);
      const data = await askQuestion(
        trimmed,
        level === 'any' ? undefined : level,
        selected ? { provider: selected.provider, model: selected.id } : undefined,
        subject,
      );
      if (requestNumber !== latestRequest.current) return;
      setAsk({
        status: 'success',
        question: trimmed,
        answer: data.answer,
        provider: data.provider,
        model: data.model,
        saved: data.saved,
        truncated: data.truncated,
      });
      setBackend((current) => ({ ...current, status: 'online', aiConfigured: true }));
    } catch (error) {
      if (requestNumber !== latestRequest.current) return;
      setAsk({ status: 'error', question: trimmed, message: error.message, hint: error.hint });
      notify('error', error.message);
      if (error.code === 'NETWORK' || error.code === 'API_URL_MISSING') {
        setBackend((current) => ({ ...current, status: 'offline' }));
      }
    }
  }

  function handleQuestionChange(value) {
    setQuestion(value);
    if (fieldError) setFieldError('');
  }

  function handleClear() {
    setQuestion('');
    setFieldError('');
    inputRef.current?.focus();
  }

  // An example button fills in the question and asks it straight away.
  function handleExample(example) {
    setQuestion(example);
    submitQuestion(example);
  }

  function handleNewQuestion() {
    latestRequest.current += 1;
    setAsk({ status: 'idle' });
    setQuestion('');
    setFieldError('');
    navigate('ask');
  }

  // From the History page: put an old question back in the box.
  function handleAskAgain(oldQuestion) {
    setQuestion(oldQuestion);
    setFieldError('');
    navigate('ask');
  }

  const formProps = {
    question,
    onQuestionChange: handleQuestionChange,
    onSubmit: () => submitQuestion(),
    onClear: handleClear,
    level,
    onLevelChange: setLevel,
    models,
    selection,
    onSelectionChange: setSelection,
    subject,
    onSubjectChange: setSubject,
    maxLength: backend.maxQuestionLength,
    error: fieldError,
    inputRef,
  };

  // A short status line read out by screen readers.
  const liveStatus =
    ask.status === 'loading'
      ? 'StudyMate is writing your explanation.'
      : ask.status === 'success'
        ? 'Your explanation is ready.'
        : ask.status === 'error'
          ? `No answer this time. ${ask.message}`
          : '';

  return (
    <>
      <a className="skip-link" href="#main" onClick={(event) => { event.preventDefault(); document.getElementById('main')?.focus(); }}>
        Skip to main content
      </a>
      <Navbar view={view} onNavigate={navigate} user={user} onLogout={handleLogout} />
      <StatusBanner backend={backend} onRetry={checkBackend} />

      <main id="main" tabIndex={-1}>
        {view === 'history' ? (
          <HistoryPage notify={notify} onAskAgain={handleAskAgain} onGoAsk={() => navigate('ask')} />
        ) : view === 'auth' ? (
          <AuthPage notify={notify} onSuccess={() => navigate('top')} />
        ) : view === 'privacy' ? (
          <PrivacyPage />
        ) : (
          <HomePage
            formProps={formProps}
            ask={ask}
            onExample={handleExample}
            onRetry={() => submitQuestion(ask.question)}
            onNewQuestion={handleNewQuestion}
            notify={notify}
            answerRef={answerRef}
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
