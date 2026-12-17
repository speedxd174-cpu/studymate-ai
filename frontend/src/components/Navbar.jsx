import { useEffect, useState } from 'react';
import Logo from './Logo.jsx';
import Icon from './Icon.jsx';

const LINKS = [
  { target: 'top', label: 'Home' },
  { target: 'features', label: 'Features' },
  { target: 'about', label: 'About' },
  { target: 'history', label: 'History' },
  { target: 'privacy', label: 'Privacy' },
];

export default function Navbar({ view, onNavigate, user, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the mobile menu with the Escape key.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const go = (target) => (event) => {
    event.preventDefault();
    setMenuOpen(false);
    onNavigate(target);
  };

  const isCurrent = (target) =>
    (target === 'history' && view === 'history') ||
    (target === 'privacy' && view === 'privacy') ||
    (target === 'top' && view === 'home');

  return (
    <header className="nav">
      <div className="container nav__inner">
        <a className="nav__brand" href="#/" onClick={go('top')}>
          <Logo />
          <span>StudyMate AI</span>
        </a>

        <button
          type="button"
          className="nav__toggle"
          aria-expanded={menuOpen}
          aria-controls="site-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Icon name={menuOpen ? 'x' : 'menu'} size={22} />
          <span className="sr-only">{menuOpen ? 'Close menu' : 'Open menu'}</span>
        </button>

        <nav id="site-menu" className={`nav__menu${menuOpen ? ' is-open' : ''}`} aria-label="Main">
          <ul className="nav__links">
            {LINKS.map((link) => (
              <li key={link.target}>
                <a
                  href={link.target === 'history' ? '#/history' : link.target === 'privacy' ? '#/privacy' : '#/'}
                  onClick={go(link.target)}
                  aria-current={isCurrent(link.target) ? 'page' : undefined}
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          {user ? (
            <>
              <span className="nav__user" title={user.email}>{user.email}</span>
              <button type="button" className="btn btn--quiet btn--compact" onClick={onLogout}>
                Log out
              </button>
            </>
          ) : (
            <button type="button" className="btn btn--quiet btn--compact" onClick={go('auth')}>
              Log in
            </button>
          )}
          <button type="button" className="btn btn--primary btn--compact" onClick={go('ask')}>
            Get Started
          </button>
        </nav>
      </div>
    </header>
  );
}
