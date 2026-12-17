import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Fonts are bundled with the site, so it looks the same even on slow Wi-Fi
// and no visitor data is sent to a font service.
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource-variable/atkinson-hyperlegible-next';

import './styles/global.css';
import './styles/layout.css';
import './styles/ask.css';
import './styles/sections.css';
import './styles/history.css';

import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
