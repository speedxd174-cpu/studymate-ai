// Email + password login / sign-up (Supabase Auth).
// Deliberately email-only: no Google/GitHub buttons, no profile access.
// The password is sent only to Supabase Auth over HTTPS and is never stored
// by this app or sent to any AI provider.

import { useState } from 'react';
import { supabase } from '../services/supabase.js';

export default function AuthPage({ notify, onSuccess }) {
  const [mode, setMode] = useState('login'); // login | signup
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);

  if (!supabase) {
    return (
      <section className="auth-page">
        <div className="container container--narrow">
          <article className="panel">
            <h1 className="panel__title">Login is not set up yet</h1>
            <p>
              Accounts are still being connected. You can keep researching as a guest: your price tracker is saved
              in this browser.
            </p>
          </article>
        </div>
      </section>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'signup') {
        const { data, error: err } = await supabase.auth.signUp({ email: email.trim(), password });
        if (err) throw err;
        if (!data.session) {
          setCheckEmail(true);
          return;
        }
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) throw err;
      }
      notify('success', mode === 'signup' ? 'Account created' : 'Logged in');
      onSuccess?.();
    } catch (err) {
      setError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-page">
      <div className="container container--narrow">
        <article className="panel">
          <h1 className="panel__title">{mode === 'signup' ? 'Create your account' : 'Log in'}</h1>
          <p className="panel__note">
            Logging in is optional. An account lets your history and price tracker follow you between devices. We
            never ask for access to your inbox, files, contacts or Google account.
          </p>

          {checkEmail ? (
            <p className="panel__note" role="status">
              Check your email and click the confirmation link, then come back and log in.
            </p>
          ) : (
            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              <label className="field">
                <span>Email address</span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </label>
              <label className="field">
                <span>Password</span>
                <input
                  type="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
              {error && (
                <p className="ask__error" role="alert">
                  {error}
                </p>
              )}
              <button type="submit" className="btn btn--primary" disabled={busy}>
                {busy ? 'Please wait' : mode === 'signup' ? 'Create account' : 'Log in'}
              </button>
              <button
                type="button"
                className="btn btn--quiet"
                onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); }}
              >
                {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Log in'}
              </button>
            </form>
          )}
        </article>
      </div>
    </section>
  );
}
