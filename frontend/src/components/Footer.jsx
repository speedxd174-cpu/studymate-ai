import Logo from './Logo.jsx';
import { BRAND } from '../config/brand.js';

const LINKS = [
  { target: 'top', label: 'Research', href: '#/' },
  { target: 'tracker', label: 'Price tracker', href: '#/tracker' },
  { target: 'history', label: 'History', href: '#/history' },
  { target: 'how-it-works', label: 'How it works', href: '#/' },
  { target: 'what-it-does', label: 'What it does', href: '#/' },
  { target: 'examples', label: 'Examples', href: '#/' },
  { target: 'about', label: 'About', href: '#/' },
  { target: 'privacy', label: 'Privacy', href: '#/privacy' },
];

export default function Footer({ onNavigate }) {
  const go = (target) => (event) => {
    event.preventDefault();
    onNavigate(target);
  };

  return (
    <footer className="footer">
      <div className="container footer__inner">
        <div className="footer__brand">
          <p className="footer__logo">
            <Logo size={28} />
            {BRAND.name}
          </p>
          <p>{BRAND.tagline}</p>
        </div>
        <nav aria-label="Footer">
          <ul className="footer__links">
            {LINKS.map((link) => (
              <li key={link.target}>
                <a href={link.href} onClick={go(link.target)}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="container footer__legal">
        <p>
          Reports are written by AI from live web results and can contain mistakes. Prices change: confirm the price,
          the seller and the return terms on the store's own page before you pay.
        </p>
        <p>© {new Date().getFullYear()} {BRAND.name}</p>
      </div>
    </footer>
  );
}
