import Logo from './Logo.jsx';

const LINKS = [
  { target: 'top', label: 'Home' },
  { target: 'how-it-works', label: 'How it works' },
  { target: 'features', label: 'Features' },
  { target: 'examples', label: 'Example questions' },
  { target: 'about', label: 'About' },
  { target: 'history', label: 'History' },
  { target: 'privacy', label: 'Privacy' },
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
            StudyMate AI
          </p>
          <p>Ask difficult questions. Get simple explanations.</p>
        </div>
        <nav aria-label="Footer">
          <ul className="footer__links">
            {LINKS.map((link) => (
              <li key={link.target}>
                <a href={link.target === 'history' ? '#/history' : link.target === 'privacy' ? '#/privacy' : '#/'} onClick={go(link.target)}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="container footer__legal">
        <p>
          Explanations are written by AI and can contain mistakes. Check important facts with your textbook or
          teacher.
        </p>
        <p>© {new Date().getFullYear()} StudyMate AI</p>
      </div>
    </footer>
  );
}
