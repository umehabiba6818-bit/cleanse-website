/* The showcase bundle for the home page (index.html loads it as /v3/showcase.js): the stepped iPhone showcase
   (ApertureStepped.jsx; desktop: one scene per scroll gesture, touch: the scenes follow the scroll), the Before & After
   section as "the reveal" (Reveal.jsx) and the closing phone (Finale.jsx). */
import { createRoot } from 'react-dom/client';
import ApertureStepped from './ApertureStepped.jsx';
import Finale from './Finale.jsx';
import Reveal from './Reveal.jsx';
import './showcase.css';
import './aperture.css';
import './stepped.css';
import './reveal.css';
import './site.css';
import './site.js';
import './touch-perf.js'; // touch devices: nothing animates off screen

const mount = document.getElementById('ax-root');
if (mount) createRoot(mount).render(<ApertureStepped />);

// the intro's feature buttons (index.html, .ax-go): each cuts the story to its feature; before the story is ready they
// simply bring it into view
for (const b of document.querySelectorAll('[data-ax-go]')) {
  b.addEventListener('click', () => {
    if (window.__apDemo) window.__apDemo(+b.dataset.axGo);
    else mount?.scrollIntoView({ behavior: 'smooth' });
  });
}

const reveal = document.getElementById('rv-root');
if (reveal) createRoot(reveal).render(<Reveal />);

const close = document.getElementById('lc-phone');
if (close) createRoot(close).render(<Finale height={innerWidth < 900 ? 470 : 640} />);
