import { useEffect, useState } from 'react';
import Logo from './Logo.jsx';
import Icon from './Icon.jsx';
import { BRAND } from '../config/brand.js';

const LINKS = [
  { target: 'top', label: 'Research', href: '#/' },
  { target: 'tracker', label: 'Price tracker', href: '#/tracker' },
  { target: 'history', label: 'History', href: '#/history' },
  { target: 'how-it-works', label: 'How it works', href: '#/' },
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

  const isCurrent = (target) => target === view || (target === 'top' && view === 'home');

  return (
    <header className="nav">
      <div className="container nav__inner">
        <a className="nav__brand" href="#/" onClick={go('top')}>
          <Logo />
          <span>{BRAND.name}</span>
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
                <a href={link.href} onClick={go(link.target)} aria-current={isCurrent(link.target) ? 'page' : undefined}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="nav__account">
            {user ? (
              <>
                <span className="nav__user" title={user.email}>{user.email}</span>
                <button type="button" className="btn btn--quiet btn--compact" onClick={onLogout}>
                  Log out
                </button>
              </>
            ) : (
              <button type="button" className="btn btn--outline btn--compact" onClick={go('auth')}>
                Log in
              </button>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
