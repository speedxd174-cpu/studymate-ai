import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// The font is bundled with the site, so it looks the same even on slow Wi-Fi
// and no visitor data is sent to a font service. Archivo is one family with
// an adjustable width: narrow and heavy for headlines and prices, like a
// shelf label; regular width for reading.
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/archivo/wdth-italic.css';

import './styles/global.css';
import './styles/layout.css';
import './styles/research.css';
import './styles/sections.css';
import './styles/history.css';
import './styles/tracker.css';

import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
