/* Experimental entry: the same page as main.jsx, with the stepped showcase (ApertureStepped.jsx): desktop scroll
   plays one scene per gesture, touch taps through the scenes. Served by the lab at /stepped; / is unchanged.
   Also only here: the Before & After section as "the reveal" (Reveal.jsx), from the same photos and data. */
import { createRoot } from 'react-dom/client';
import ApertureStepped from './ApertureStepped.jsx';
import Finale from './Finale.jsx';
import Reveal from './Reveal.jsx';
import './showcase.css';
import './aperture.css';
import './stepped.css';
import './reveal.css';
import './site.css';
import './features.css'; // the app section's intro, feature tiles and "Also in the app" (2026-12-07)
import './site.js';
import './features.js';
import './touch-perf.js'; // touch devices: nothing animates off screen

const mount = document.getElementById('ax-root');
if (mount) createRoot(mount).render(<ApertureStepped />);

const reveal = document.getElementById('rv-root');
if (reveal) createRoot(reveal).render(<Reveal />);

const close = document.getElementById('lc-phone');
if (close) createRoot(close).render(<Finale height={innerWidth < 900 ? 470 : 640} />);
