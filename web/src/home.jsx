/* Cleanse Cleaning v2: the homepage.
 *
 * Every behaviour of the original homepage is here: the silent hero film playlist, the chat assistant
 * (/api/chat), the app walkthrough, the theme and menu toggles, the scroll progress, the marquee, the rotating
 * hero word, the counters and the bubble background (always on). The original platform scripts
 * render the service cards, the GTA map and the before/after gallery into this page unchanged.
 *
 * Motion: Framer Motion (animate, scroll, inView, stagger) and four React Bits components (RotatingText,
 * CountUp, Magnet, ClickSpark). Emil Kowalski's rules: strong ease-out for entrances, UI under 300 ms, exits
 * faster than entrances, hover motion only with a mouse, only transform / opacity / clip-path animated, and a
 * complete, calm page under reduced motion.
 */
import { createRoot } from 'react-dom/client';
import { animate, inView, scroll, stagger } from 'framer-motion';
import RotatingText from './bits/RotatingText.jsx';
import './bits/RotatingText.css';
import CountUp from './bits/CountUp.jsx';
import Magnet from './bits/Magnet.jsx';
import ClickSpark from './bits/ClickSpark.jsx';
import { html, still, fine, EASE, MOVE, $, $$, curtain } from './shared.js';
import './home.css';
import CoverageMap from './map/CoverageMap.jsx';
import ServiceStudio from './ServiceStudio.jsx'; // LAB: the service studio
import './map/map.css';

const GOLD = '#d9a441';
const WORDS = ['cleaners.', 'home cleaners.', 'office cleaners.', 'move-in cleaners.', 'GTA cleaners.'];
const run = (name, fn) => { try { fn(); } catch (error) { console.error(`v2 homepage (${name}):`, error); } };

/* Wrap an EXISTING element in a React Bits component without re-creating it (its links and listeners stay). */
function wrap(el, render) {
  const host = document.createElement('span');
  host.className = 'v2-island';
  el.before(host);
  createRoot(host).render(render((node) => { if (node && el.parentNode !== node) node.appendChild(el); }));
}
const Spark = ({ keep }) => (
  <ClickSpark sparkColor={GOLD} sparkCount={8} sparkRadius={24} sparkSize={10} duration={420} style={{ width: 'auto', height: 'auto', display: 'inline-block' }}>
    <span ref={keep} style={{ display: 'inline-block' }} />
  </ClickSpark>
);

/* ================================================================== basics (original behaviour) */
function basics() {
  $('#copyright-year').textContent = new Date().getFullYear();

  // theme: same storage key and attribute as the original, so the choice carries across every page
  $('#theme').addEventListener('click', () => {
    const dark = html.dataset.theme ? html.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    html.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('cleanse-theme', html.dataset.theme); } catch { /* storage blocked */ }
  });

  // phone menu
  const toggle = $('#nav-toggle'); const links = $('#primary-links');
  const setMenu = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    links.classList.toggle('open', open);
    html.classList.toggle('menu-open', open);
    if (open && !still) animate($$('a', links), { opacity: [0, 1], y: [14, 0] }, { duration: 0.32, ease: EASE, delay: stagger(0.035) });
  };
  toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  links.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && links.classList.contains('open')) { setMenu(false); toggle.focus(); } });

  // scroll progress
  const prog = $('#prog');
  scroll((v) => { prog.style.transform = `scaleX(${v})`; });
}

/* ================================================================== intro (once per visit) */
// An ink sheet with the Cleanse mark; the wordmark is wiped on like a cloth pass, then the sheet lifts.
function intro() {
  const sheet = $('.intro');
  if (!html.classList.contains('v2-intro') || still || !sheet) { html.classList.remove('v2-intro'); return 0; }
  try { sessionStorage.setItem('v2-intro', '1'); } catch { /* storage blocked: the intro shows again next time */ }
  animate($('.intro-mark', sheet), { opacity: [0, 1], scale: [0.86, 1] }, { duration: 0.6, ease: EASE });
  animate($('.intro-word', sheet), { clipPath: ['inset(0 100% 0 0)', 'inset(0 0% 0 0)'] }, { duration: 0.7, ease: MOVE, delay: 0.15 });
  animate($('.intro-line', sheet), { scaleX: [0, 1] }, { duration: 0.8, ease: MOVE, delay: 0.25 });
  animate(sheet, { clipPath: ['inset(0 0 0% 0)', 'inset(0 0 100% 0)'] }, { duration: 0.75, ease: MOVE, delay: 1.05 })
    .then(() => html.classList.remove('v2-intro'));
  return 1.25; // the hero starts while the sheet lifts
}

/* ================================================================== hero */
function hero(startAt) {
  const section = $('.hero');
  const frame = $('.hero-frame');
  const copy = $('.hero-copy');
  const videos = [$('#hero-video'), $('#hero-video-next'), $('#hero-video-supplies')];
  const narrowHero = matchMedia('(max-width: 760px) and (orientation: portrait)').matches; // LAB: the phone hero has its own film window

  /* the silent film playlist (original logic). It always plays; there is no pause control (owner's choice, 2026-12-04). */
  let busy = false;
  videos.forEach((video, index) => {
    video.addEventListener('ended', async () => {
      if (busy) return;
      busy = true;
      const nextIndex = (index + 1) % videos.length; const next = videos[nextIndex];
      next.currentTime = 0;
      try {
        await next.play();
        next.classList.add('is-active');
        video.classList.remove('is-active');
        setTimeout(() => { video.pause(); video.currentTime = 0; busy = false; }, 950);
      } catch (error) {
        busy = false;
        console.error('Hero video playlist could not play the next clip:', error);
      }
    });
  });
  // clips 2 and 3 are not fetched with the page (index.html marks them preload="none"), so the page and the first clip get
  // the connection to themselves. Each clip starts loading once the one before it has finished loading or is half-way
  // through, well before the switch (2026-12-05, speed).
  videos.forEach((video, index) => {
    const next = videos[(index + 1) % videos.length];
    const warm = () => {
      const loadedTo = video.buffered.length ? video.buffered.end(video.buffered.length - 1) : 0;
      if (!video.duration || (loadedTo < video.duration - 0.5 && video.currentTime < video.duration / 2)) return;
      video.removeEventListener('timeupdate', warm);
      if (next.preload !== 'auto') next.preload = 'auto';
    };
    video.addEventListener('timeupdate', warm);
  });
  // reduced motion (a device setting): the film stays still; otherwise it plays as before
  if (still) videos[0].pause();
  else {
    videos[0].play().catch((error) => console.error('Hero background video could not autoplay:', error));
    // Some phones block autoplay (iPhone Low Power Mode, for one). With no play button, start the film on the first touch.
    addEventListener('pointerdown', () => {
      const v = videos.find((x) => x.classList.contains('is-active')) || videos[0];
      if (v.paused && $('.hero').getBoundingClientRect().bottom > 0) v.play().catch(() => {});
    }, { once: true, passive: true });
  }

  /* clip changes: the next clip is wiped across the glass, left to right, like a squeegee pass */
  if (!still) {
    let current = videos[0];
    new MutationObserver(() => {
      const next = videos.find((v) => v.classList.contains('is-active'));
      if (!next || next === current) return;
      const prev = current; current = next;
      prev.classList.add('is-leaving');
      next.style.zIndex = '1';
      animate(next, { clipPath: ['inset(0 100% 0 0)', 'inset(0 0% 0 0)'] }, { duration: 1.2, ease: MOVE }).then(() => {
        next.style.clipPath = ''; next.style.zIndex = ''; prev.classList.remove('is-leaving');
      });
    }).observe(frame, { subtree: true, attributes: true, attributeFilter: ['class'] });
  }

  /* the rotating word: React Bits RotatingText in Instrument Serif; the headline keeps one height for every word */
  const swap = $('#swap');
  const h1 = $('#hero-title');
  if (still) swap.textContent = WORDS[0];
  else {
    swap.textContent = '';
    createRoot(swap).render(
      <RotatingText texts={WORDS} splitBy="words" rotationInterval={2600} staggerDuration={0.05} staggerFrom="first"
        mainClassName="v2-rotate" elementLevelClassName="v2-rotate-word"
        initial={{ y: '110%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '-110%', opacity: 0 }}
        transition={{ type: 'spring', duration: 0.6, bounce: 0 }} />,
    );
  }
  const lock = () => {
    const probe = h1.cloneNode(true);
    Object.assign(probe.style, { position: 'absolute', visibility: 'hidden', left: '0', top: '0', width: `${h1.getBoundingClientRect().width}px`, minHeight: '0' });
    const slot = probe.querySelector('#swap');
    slot.removeAttribute('id');
    h1.parentNode.append(probe);
    let max = 0;
    for (const w of WORDS) { slot.textContent = w; max = Math.max(max, probe.getBoundingClientRect().height); }
    probe.remove();
    h1.style.minHeight = `${Math.ceil(max)}px`;
  };
  lock();
  document.fonts?.ready.then(lock);
  let rt = 0;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(lock, 150); });

  /* opening: the film settles from a slow push while the headline rises line by line behind a mask */
  const parts = [...copy.children];
  if (!still) {
    parts.forEach((el) => { el.style.opacity = '0'; });
    html.classList.remove('v2-pre');
    animate(frame, { scale: [narrowHero ? 1.025 : 1.08, 1] }, { duration: 2.2, ease: EASE, delay: startAt * 0.4 }); // LAB: phones barely push in
    parts.forEach((el, i) => {
      if (el === h1) {
        el.style.opacity = '1';
        const lines = [$('.hero-line', el), swap];
        lines.forEach((l, j) => {
          l.classList.add('v2-mask');
          animate(l, { y: ['105%', '0%'], opacity: [0, 1] }, { duration: 1, ease: EASE, delay: startAt + 0.12 + j * 0.12 });
        });
        return;
      }
      animate(el, { opacity: [0, 1], y: [18, 0] }, { duration: 0.7, ease: EASE, delay: startAt + (i < 2 ? i * 0.08 : 0.35 + i * 0.07) });
    });
    animate($$('.trust span'), { opacity: [0, 1], x: [-10, 0] }, { duration: 0.5, ease: EASE, delay: stagger(0.07, { startDelay: startAt + 0.8 }) });
  }
  html.classList.remove('v2-pre');

  /* scroll: the full-bleed film recedes into a rounded frame; the copy lifts a little slower than the page */
  if (!still) {
    let tx = 0; let ty = 0; let px = 0; let py = 0; let p = 0; let raf = 0;
    const paint = () => {
      raf = 0;
      px += (tx - px) * 0.08; py += (ty - py) * 0.08;
      const s = narrowHero ? 1 + p * 0.025 : 1.04 + p * 0.06; // LAB: phones keep the whole film frame
      for (const v of videos) v.style.transform = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0) scale(${s.toFixed(4)})`;
      if (Math.abs(tx - px) > 0.1 || Math.abs(ty - py) > 0.1) raf = requestAnimationFrame(paint);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(paint); };
    scroll((v) => {
      p = v;
      const x = (v * 3.2).toFixed(2); const y = (v * 4).toFixed(2); const r = (v * 36).toFixed(1);
      frame.style.clipPath = v > 0.001 ? `inset(${y}vh ${x}vw ${y}vh ${x}vw round ${r}px)` : '';
      copy.style.transform = `translate3d(0, ${(-v * 60).toFixed(1)}px, 0)`;
      section.style.setProperty('--hero-p', v.toFixed(3));
      kick();
    }, { target: section, offset: ['start start', 'end end'] });
    if (fine) {
      section.addEventListener('pointermove', (e) => {
        const r = section.getBoundingClientRect();
        tx = ((e.clientX - r.left) / r.width - 0.5) * -20; ty = ((e.clientY - r.top) / innerHeight - 0.5) * -12; kick();
      });
      section.addEventListener('pointerleave', () => { tx = 0; ty = 0; kick(); });
    }
    kick();
  }

  /* calls to action: React Bits Magnet (with a mouse) and ClickSpark */
  if (!still) {
    $$('.hero-cta .btn').forEach((b, i) => {
      if (!fine) { if (i === 0) wrap(b, (keep) => <Spark keep={keep} />); return; }
      wrap(b, (keep) => (
        <Magnet padding={50} magnetStrength={5} style={{ display: 'inline-block' }}>
          {i === 0 ? <Spark keep={keep} /> : <span ref={keep} style={{ display: 'inline-block' }} />}
        </Magnet>
      ));
    });
    for (const b of [$('#nav-book'), $('#bt-book')]) if (b) wrap(b, (keep) => <Spark keep={keep} />);
  }
}

/* ================================================================== section headings: lines rise from behind a mask */
function headings() {
  if (still) return;
  for (const head of $$('[data-reveal]')) {
    const kids = [...head.children];
    kids.forEach((k) => { k.style.opacity = '0'; });
    inView(head, () => {
      kids.forEach((k, i) => {
        const isH = /^H[1-3]$/.test(k.tagName);
        animate(k, isH
          ? { opacity: [0, 1], y: [36, 0], clipPath: ['inset(0 0 100% 0)', 'inset(0 0 -20% 0)'] }
          : { opacity: [0, 1], y: [14, 0] },
        { duration: isH ? 0.9 : 0.6, ease: EASE, delay: i * 0.09 }).then(() => { k.style.clipPath = ''; });
      });
    }, { amount: 0.3 });
  }
}

/* ================================================================== services (cards rendered by the original book-teaser.js) */
function services() {
  const folded = moreServices();
  if (still) return;
  const shell = $('.bt-shell');
  for (const grid of $$('.bt-grid')) {
    if (folded && grid.id === 'bt-specialty') continue; // LAB: these play their own reveal (moreServices)
    const cards = $$('.bt-card', grid);
    if (!cards.length) continue;
    cards.forEach((c) => { c.style.opacity = '0'; });
    inView(grid, () => {
      const cols = Math.max(1, Math.round(grid.clientWidth / (cards[0].getBoundingClientRect().width || 1)));
      cards.forEach((c, i) => {
        animate(c, { opacity: [0, 1], y: [34, 0] }, { duration: 0.75, ease: EASE, delay: (Math.floor(i / cols) * 0.6 + (i % cols)) * 0.055 });
      });
    }, { amount: 0.12 });
  }
  for (const k of $$('.bt-kicker', shell)) {
    k.style.opacity = '0';
    inView(k, () => { animate(k, { opacity: [0, 1], x: [-12, 0] }, { duration: 0.6, ease: EASE }); }, { amount: 1 });
  }
}

/* ================================================================== LAB: the service studio
 * The homepage first shows only the cleaning packages; the specialty services stay on the page (for search engines
 * and without JavaScript) but folded. "See all services & book" becomes the service studio (ServiceStudio.jsx): it
 * grows into a full-screen catalogue of every service, built from these same cards, where the customer picks one
 * and continues into the existing booking page with it chosen. */
function moreServices() {
  const shell = $('#estimate .bt-shell'), grid = $('#bt-specialty'), btn = $('#bt-book');
  const kicker = grid?.previousElementSibling;
  const cta = btn?.closest('.bt-cta');
  if (!shell || !cta || !kicker?.classList.contains('bt-kicker') || !$('.bt-card', grid)) return false;
  const read = (g, group) => $$('.bt-card', g).map((c, i) => {
    const art = $('.bt-art', c);
    return {
      id: new URL(c.href, location.href).searchParams.get('service'), group, tone: art?.dataset.tone ?? String(i % 4),
      title: $('.bt-title', c)?.textContent.trim() || '', description: $('.bt-desc', c)?.textContent.trim() || '', art: art?.innerHTML || '',
    };
  }).filter((s) => s.id);
  const list = [...read($('#bt-packages'), 'pkg'), ...read(grid, 'spec')];
  const more = document.createElement('div');
  more.className = 'lab-more'; more.id = 'bt-more'; more.hidden = true;
  kicker.before(more); more.append(kicker, grid);
  shell.classList.add('is-folded');
  cta.classList.add('ss-host');
  cta.replaceChildren();
  createRoot(cta).render(<ServiceStudio services={list} fine={fine} still={still} />);
  return true;
}

/* ================================================================== LAB: sparkles on the "after" photos
 * The original Before & After gallery (before-after-gallery.js, unchanged) gets twinkling sparkles on the clean side
 * of every comparison, in the cards and the enlarged view. They use the site's own four-point star and twinkle, sit in
 * one layer clipped to the after side (right of the divider, --p), so dragging reveals and hides them with the clean
 * photo, and a soft shine passes over the after side now and then. Off under reduced motion. */
const GLINTS = [
  [78, 16, 1.15, 0], [62, 34, 0.7, 1.1], [88, 44, 0.9, 0.5], [70, 62, 1.3, 1.8], [92, 76, 0.65, 2.4],
  [56, 82, 0.85, 0.8], [40, 22, 0.75, 2.9], [30, 56, 1, 1.5], [18, 38, 0.6, 3.4], [46, 70, 0.7, 2.1],
];
const STAR = 'M0-6L1.5-1.5 6 0 1.5 1.5 0 6-1.5 1.5-6 0-1.5-1.5Z';
function afterGlints() {
  const root = $('#bag');
  if (!root || still) return;
  const add = (ba) => {
    const layer = $('.bag-layer', ba) || ba;
    if ($('.lab-glints', layer)) return;
    const g = document.createElement('span');
    g.className = 'lab-glints'; g.setAttribute('aria-hidden', 'true');
    g.innerHTML = `<i class="lab-shine"></i>${GLINTS.map(([x, y, s, d]) => `<svg class="lab-glint" viewBox="-7 -7 14 14" style="left:${x}%;top:${y}%;--s:${s};--d:${d}s"><path d="${STAR}"/></svg>`).join('')}`;
    layer.append(g);
  };
  const scan = () => $$('.ba', root).forEach(add);
  scan();
  new MutationObserver(scan).observe(root, { childList: true, subtree: true });
}

/* ================================================================== marquee: a continuous loop that answers the scroll */
function marquee() {
  const track = $('#marq');
  track.innerHTML += track.innerHTML; // original: the content runs twice for a seamless loop
  if (still) return;
  const band = $('.marq');
  let last = scrollY; let vel = 0; let raf = 0; let anim = null; let near = true;
  // (2026-12-10, speed: getAnimations() and a CSS animation's playState both force a whole-page style pass, so the
  // animation is looked up once per approach, never per frame; the skew is written as the band's own transform
  // instead of a CSS variable its children would inherit; the band also rests while off screen)
  new IntersectionObserver(([e]) => { near = e.isIntersecting; if (!near) anim = null; }, { rootMargin: '50% 0px' }).observe(band);
  const tick = () => {
    raf = 0;
    if (!anim) anim = track.getAnimations()[0] || null;
    vel *= 0.9;
    if (anim) anim.playbackRate = Math.max(-4, Math.min(5, 1 + vel * 0.07));
    band.style.transform = `skewX(${Math.max(-6, Math.min(6, -vel * 0.1)).toFixed(2)}deg)`;
    if (Math.abs(vel) > 0.05) raf = requestAnimationFrame(tick);
    else if (anim) anim.playbackRate = 1;
  };
  // the scroll position comes from framer's scroll(), which measures once per frame for every scroll effect on the page
  // (reading scrollY in a scroll event forced an extra layout of the whole page on every frame)
  scroll((_, info) => { const y = info.y.current; vel = y - last; last = y; if (near && !raf) raf = requestAnimationFrame(tick); });
}

/* ================================================================== numbers: React Bits CountUp, counted once in view */
function numbers() {
  const stats = $$('.stat');
  for (const b of $$('.stat b[data-num]')) {
    const to = Number(b.dataset.num); const decimals = Number(b.dataset.dec || 0); const suffix = b.dataset.suffix || '';
    if (still) continue; // the static text already reads 4.9/5, 500+, 2015
    const from = b.dataset.from ? Number(b.dataset.from) : decimals ? 3 : 0;
    b.setAttribute('aria-label', b.textContent.trim());
    b.textContent = '';
    createRoot(b).render(<CountUp from={from} to={to} decimals={decimals || undefined} suffix={suffix} duration={1.9} />);
  }
  if (still) return;
  stats.forEach((s) => { s.style.opacity = '0'; });
  inView($('.stats'), () => {
    animate(stats, { opacity: [0, 1], y: [40, 0] }, { duration: 0.8, ease: EASE, delay: stagger(0.09) });
    animate($$('.stat > span'), { opacity: [0, 1] }, { duration: 0.6, delay: stagger(0.09, { startDelay: 0.4 }) });
  }, { amount: 0.3 });
}

/* ================================================================== our area: the GTA coverage map (map/CoverageMap.jsx) */
function area() {
  const mount = $('#gx-root');
  if (mount) createRoot(mount).render(<CoverageMap />);
}

/* ================================================================== how it works: a sticky counter and a rail that fills */
function how() {
  const list = $('.steps');
  const steps = $$('.step', list);
  const num = $('.how-num');
  const rail = $('.steps-rail i');
  if (still) { steps.forEach((s) => s.classList.add('is-on')); rail.style.transform = 'none'; return; }
  let current = -1;
  scroll((v) => {
    rail.style.transform = `scaleY(${v.toFixed(4)})`;
    const idx = Math.min(steps.length - 1, Math.floor(v * steps.length * 0.999 + 0.15));
    steps.forEach((s, i) => {
      if (i <= idx && !s.classList.contains('is-on')) {
        s.classList.add('is-on');
        animate(s, { opacity: [0.28, 1], y: [24, 0] }, { duration: 0.7, ease: EASE });
      }
    });
    if (idx !== current) {
      const dir = idx > current ? 1 : -1;
      current = idx;
      const next = String(Math.max(0, idx) + 1).padStart(2, '0');
      if (num.textContent !== next) {
        animate(num, { y: ['0%', `${-dir * 60}%`], opacity: [1, 0] }, { duration: 0.14, ease: 'easeIn' }).then(() => {
          num.textContent = next;
          animate(num, { y: [`${dir * 60}%`, '0%'], opacity: [0, 1] }, { duration: 0.3, ease: EASE });
        });
      }
    }
  }, { target: list, offset: ['start 75%', 'end 60%'] });
}

/* ================================================================== promises: a short wave, then each icon draws itself */
function promises() {
  if (still) return;
  const cards = $$('.prom');
  cards.forEach((c) => { c.style.opacity = '0'; });
  inView($('.grid4'), () => {
    animate(cards, { opacity: [0, 1], y: [30, 0] }, { duration: 0.7, ease: EASE, delay: stagger(0.08) });
    cards.forEach((c, i) => {
      for (const path of $$('.ico path, .ico circle', c)) {
        const len = path.getTotalLength?.() || 60;
        path.style.strokeDasharray = `${len}`;
        animate(path, { strokeDashoffset: [len, 0] }, { duration: 1.1, ease: EASE, delay: 0.3 + i * 0.08 });
      }
    });
  }, { amount: 0.25 });
}

/* ================================================================== app walkthrough (original logic) and the phone */
function app() {
  if (!document.getElementById('app-preview')) return; // LAB: the older app band is not on the lab page (the showcase replaces it)
  const slides = [
    { title: '01 / Book your clean', description: 'Pick a service, choose a time and manage multiple properties in just a few taps.' },
    { title: '02 / Follow the journey', description: 'See your cleaner’s arrival on the map and stay in the loop with appointment updates.' },
    { title: '03 / Chat & see the details', description: 'Message your assigned cleaner and view before-and-after photos of your space.' },
    { title: '04 / Payments, all in one place', description: 'Pay securely in the app, revisit your invoices and share a rating after your clean.' },
  ];
  const screens = $$('[data-app-screen]'); const pips = $$('[data-app-pip]');
  const title = $('#app-story-title'); const desc = $('#app-story-description');
  const preview = $('#app-preview'); const play = $('#app-play');
  let index = 0; let paused = still; let visible = false; let timer = 0;
  const set = (i) => {
    const dir = i >= index ? 1 : -1;
    index = (i + slides.length) % slides.length;
    screens.forEach((s, n) => {
      const on = n === index;
      s.classList.toggle('is-active', on);
      s.setAttribute('aria-hidden', String(!on));
      if (on && !still) animate([...s.children], { opacity: [0, 1], y: [dir * 14, 0] }, { duration: 0.45, ease: EASE, delay: stagger(0.05) });
    });
    pips.forEach((p, n) => { const on = n === index; p.classList.toggle('is-active', on); p.setAttribute('aria-pressed', String(on)); });
    title.textContent = slides[index].title;
    desc.textContent = slides[index].description;
    if (!still) animate([title, desc], { opacity: [0, 1], y: [8, 0] }, { duration: 0.3, ease: EASE, delay: stagger(0.04) });
  };
  const control = () => {
    preview.dataset.motion = paused ? 'paused' : 'playing';
    play.setAttribute('aria-pressed', String(paused));
    play.setAttribute('aria-label', paused ? 'Resume automatic app preview' : 'Pause automatic app preview');
    $('#app-play-label').textContent = paused ? 'Preview paused · Play' : 'Preview is playing · Pause';
    $('#app-play-icon').innerHTML = paused ? '<path d="M8 5v14l11-7z"/>' : '<path d="M7 5h4v14H7zM15 5h4v14h-4z"/>';
  };
  const schedule = () => {
    clearInterval(timer);
    if (visible && !paused && !document.hidden) timer = setInterval(() => set(index + 1), 4600);
  };
  $('#app-prev').addEventListener('click', () => { set(index - 1); schedule(); });
  $('#app-next').addEventListener('click', () => { set(index + 1); schedule(); });
  pips.forEach((p) => p.addEventListener('click', () => { set(Number(p.dataset.appPip)); schedule(); }));
  play.addEventListener('click', () => { paused = !paused; control(); schedule(); });
  document.addEventListener('visibilitychange', schedule);
  new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); schedule(); }, { threshold: 0.2 }).observe(preview);
  screens.forEach((s, n) => { s.classList.toggle('is-active', n === 0); s.setAttribute('aria-hidden', String(n !== 0)); });
  control();

  if (still) return;
  /* the phone rises and straightens as the band arrives, the floating notes drift at their own pace */
  const phone = $('.phone', preview);
  const floats = $$('.app-float', preview);
  scroll((v) => {
    const k = Math.min(1, v * 1.6);
    phone.style.setProperty('--rise', `${((1 - k) * 80).toFixed(1)}px`);
    phone.style.setProperty('--tilt', `${((1 - k) * 10).toFixed(2)}deg`);
    floats.forEach((f, i) => f.style.setProperty('--drift', `${((0.5 - v) * (i ? -70 : 90)).toFixed(1)}px`));
  }, { target: preview, offset: ['start end', 'end start'] });
  if (fine) {
    let tx = 0; let ty = 0; let x = 0; let y = 0; let raf = 0;
    const paint = () => {
      raf = 0; x += (tx - x) * 0.1; y += (ty - y) * 0.1;
      phone.style.setProperty('--ry', `${x.toFixed(2)}deg`); phone.style.setProperty('--rx', `${y.toFixed(2)}deg`);
      if (Math.abs(tx - x) > 0.02 || Math.abs(ty - y) > 0.02) raf = requestAnimationFrame(paint);
    };
    preview.addEventListener('pointermove', (e) => {
      const r = preview.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 12; ty = ((e.clientY - r.top) / r.height - 0.5) * -8;
      if (!raf) raf = requestAnimationFrame(paint);
    });
    preview.addEventListener('pointerleave', () => { tx = 0; ty = 0; if (!raf) raf = requestAnimationFrame(paint); });
  }
  const feats = $$('.app-features li');
  feats.forEach((f) => { f.style.opacity = '0'; });
  inView($('.app-features'), () => { animate(feats, { opacity: [0, 1], x: [-12, 0] }, { duration: 0.5, ease: EASE, delay: stagger(0.05) }); }, { amount: 0.4 });
}

/* ================================================================== FAQ: one answer at a time (as before), opening smoothly */
function faq() {
  const items = $$('.faq details');
  if (still) return;
  const body = (d) => d.querySelector('summary + *');
  const close = (d) => {
    const b = body(d);
    d.classList.remove('is-open');
    animate(b, { height: [`${b.offsetHeight}px`, '0px'], opacity: [1, 0] }, { duration: 0.2, ease: EASE })
      .then(() => { d.open = false; b.style.height = ''; b.style.opacity = ''; });
  };
  const open = (d) => {
    d.open = true;
    d.classList.add('is-open');
    const b = body(d);
    const h = b.offsetHeight;
    animate(b, { height: ['0px', `${h}px`], opacity: [0, 1] }, { duration: 0.28, ease: EASE }).then(() => { b.style.height = ''; });
  };
  items.forEach((d) => d.classList.toggle('is-open', d.open));
  for (const d of items) {
    d.querySelector('summary').addEventListener('click', (e) => {
      e.preventDefault();
      if (d.open) { close(d); return; }
      for (const o of items) if (o !== d && o.open) close(o);
      open(d);
    });
  }
  const list = $('.faq');
  items.forEach((d) => { d.style.opacity = '0'; });
  inView(list, () => { animate(items, { opacity: [0, 1], y: [16, 0] }, { duration: 0.55, ease: EASE, delay: stagger(0.06) }); }, { amount: 0.3 });
}

/* ================================================================== contact: the number arrives large */
function contact() {
  if (still) return;
  const box = $('.contact-in');
  const kids = [...box.children];
  kids.forEach((k) => { k.style.opacity = '0'; });
  inView(box, () => {
    kids.forEach((k, i) => {
      animate(k, k.matches('h2') ? { opacity: [0, 1], y: [50, 0], clipPath: ['inset(0 0 100% 0)', 'inset(0 0 -20% 0)'] } : { opacity: [0, 1], y: [16, 0] },
        { duration: k.matches('h2') ? 1 : 0.6, ease: EASE, delay: i * 0.09 }).then(() => { k.style.clipPath = ''; });
    });
  }, { amount: 0.35 });
}

/* ================================================================== navigation: a floating bar, a pill that follows the section */
function nav() {
  const bar = $('#nav');
  const links = $('#primary-links');
  const pill = $('.links-pill', links);
  const anchors = $$('a[href^="#"]', links);
  const ids = anchors.map((a) => a.getAttribute('href').slice(1));
  let currentLink = null;
  const desktop = () => getComputedStyle(links).position !== 'fixed';
  const move = (a, instant) => {
    if (!a || !desktop()) { pill.style.opacity = '0'; return; }
    const r = a.getBoundingClientRect(); const pr = links.getBoundingClientRect();
    pill.style.opacity = '1';
    animate(pill, { x: r.left - pr.left, width: r.width }, instant || still ? { duration: 0 } : { type: 'spring', duration: 0.45, bounce: 0.12 });
  };
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      currentLink = anchors[ids.indexOf(e.target.id)] || null;
      anchors.forEach((l) => l.classList.toggle('is-current', l === currentLink));
      move(currentLink);
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  ids.forEach((id) => { const el = document.getElementById(id); if (el) io.observe(el); });
  // leaving the tracked sections (the hero, the footer): the pill fades away
  new IntersectionObserver((es) => { if (es[0].isIntersecting) { currentLink = null; anchors.forEach((l) => l.classList.remove('is-current')); move(null); } }, { rootMargin: '-45% 0px -50% 0px' }).observe($('#top'));
  if (fine) {
    for (const a of $$('a', links)) a.addEventListener('pointerenter', () => move(a));
    links.addEventListener('pointerleave', () => move(currentLink));
  }
  addEventListener('resize', () => move(currentLink, true));

  // over the film the bar is clear; over the page it turns to frosted porcelain
  inView($('.hero-sticky'), () => { bar.classList.add('on-film'); return () => bar.classList.remove('on-film'); }, { margin: '-80px 0px 0px 0px', amount: 'some' });
  if (still) return;
  let last = scrollY; let hidden = false; let slide = null;
  // (2026-12-10, speed) the position comes from framer's once-a-frame scroll measurement, not scrollY in a scroll event
  scroll((_, info) => {
    const y = info.y.current;
    const hide = y > last + 6 && y > innerHeight && !links.classList.contains('open');
    const show = y < last - 6;
    if (hide && !hidden) { hidden = true; slide?.stop(); slide = animate(bar, { y: '-140%' }, { duration: 0.24, ease: EASE }); }
    // once back, the transform is cleared: a transformed bar would trap the fixed phone menu inside it
    else if (show && hidden) { hidden = false; slide?.stop(); slide = animate(bar, { y: '0%' }, { duration: 0.28, ease: EASE }); slide.then(() => { if (!hidden) bar.style.transform = ''; }); }
    last = y;
  });
  // the phone menu fills the screen from inside the bar: whenever it opens, the bar is put back in place at once (no
  // slide in flight, no transform left), or the menu would open inside the moving bar with the page showing through
  new MutationObserver(() => {
    if (!links.classList.contains('open')) return;
    slide?.stop(); slide = null; hidden = false; bar.style.transform = '';
  }).observe(links, { attributes: true, attributeFilter: ['class'] });
}

/* ================================================================== chat assistant (original logic: /api/chat) */
function chat() {
  const panel = $('#chat-panel'); const toggle = $('#chat-toggle'); const form = $('#chat-form'); const list = $('#chat-messages');
  const setOpen = (open) => {
    if (open === !panel.hidden) return;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      panel.hidden = false;
      if (!still) animate(panel, { opacity: [0, 1], y: [16, 0], scale: [0.97, 1] }, { duration: 0.24, ease: EASE });
      $('#chat-input').focus();
    } else if (still) panel.hidden = true;
    else animate(panel, { opacity: [1, 0], y: [0, 8], scale: [1, 0.98] }, { duration: 0.15, ease: EASE }).then(() => { panel.hidden = true; panel.style.opacity = ''; panel.style.transform = ''; });
  };
  const add = (text, role, state) => {
    const m = document.createElement('div');
    m.className = 'chat-message';
    if (role) m.dataset.role = role;
    if (state) m.dataset.state = state;
    m.textContent = text;
    list.append(m);
    list.scrollTop = list.scrollHeight;
    if (!still) animate(m, { opacity: [0, 1], y: [8, 0] }, { duration: 0.22, ease: EASE });
    return m;
  };
  const typing = () => {
    const t = document.createElement('div');
    t.className = 'chat-message chat-typing';
    t.setAttribute('role', 'status');
    t.setAttribute('aria-label', 'Cleanse assistant is typing');
    t.innerHTML = '<span></span><span></span><span></span>';
    list.append(t);
    list.scrollTop = list.scrollHeight;
    return t;
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /* lab: the assistant (labs/app-showcase/chat-lab) prices with the booking app's own engine and sends back a small
     state, tap-to-answer chips, an estimate card and what "Book this clean" fills into the booking page */
  let chatState = null;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const clearChips = () => $$('.chat-chips', list).forEach((c) => c.remove());
  const showChips = (chips) => {
    clearChips();
    if (!chips?.length) return;
    const row = el('div', 'chat-chips');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Suggested replies');
    for (const c of chips) {
      const b = el('button', 'chat-chip', c);
      b.type = 'button';
      // the price on an add-on chip ("Inside Oven · $41.00") is for reading; the message is the name
      b.addEventListener('click', () => ask(c.split(' · ')[0]));
      row.append(b);
    }
    list.append(row);
    list.scrollTop = list.scrollHeight;
  };
  const book = (b) => {
    try {
      const key = 'cleanse-wizard-v1';
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      const base = saved && saved.v === 1 ? saved : { v: 1 };
      localStorage.setItem(key, JSON.stringify({ ...base, v: 1, view: 'wizard', step: 1, serviceId: b.serviceId, rooms: b.rooms, addOns: b.addOns, extras: [...new Set([...(b.extras || []), ...(base.extras || [])])].filter((id) => id !== b.serviceId) }));
      location.href = '/book.html#step-1';
    } catch { location.href = `/book.html?service=${encodeURIComponent(b.serviceId)}`; }
  };
  const card = (e, result) => {
    const c = el('div', 'chat-est');
    const head = el('div', 'chat-est-head');
    head.append(el('b', '', e.title), el('small', '', e.summary));
    c.append(head);
    const rows = el('div', 'chat-est-rows');
    const row = (label, sub, amount, cls) => {
      const r = el('div', `chat-est-row${cls ? ` ${cls}` : ''}`);
      const l = el('span', '', label);
      if (sub) l.append(el('small', '', sub));
      r.append(l, el('b', '', amount));
      rows.append(r);
    };
    for (const l of e.lines) row(l.label, l.detail, l.amount);
    row('Subtotal', '', e.subtotal, 'is-sub');
    row(e.tax.label, '', e.tax.amount);
    row('Estimated total', `about ${e.hours} of cleaning`, e.total, 'is-total');
    c.append(rows);
    const due = el('div', 'chat-est-due');
    due.append(el('span', '', `${e.deposit} deposit when you book`), el('span', '', `${e.due} after the clean`));
    c.append(due);
    if (e.place?.status === 'in') c.append(el('p', 'chat-est-place', `✓ ${e.place.name} is in our service area`));
    const more = el('details', 'chat-est-more');
    more.append(el('summary', '', 'How this is worked out'));
    for (const n of e.notes) more.append(el('p', '', n));
    c.append(more);
    return c;
  };
  const actionsFor = (result) => {
    if (!result.actions?.length) return null;
    const row = el('div', 'chat-actions');
    for (const a of result.actions) {
      if (a.book && result.book) {
        const b = el('button', 'chat-action', a.label);
        b.type = 'button';
        b.addEventListener('click', () => book(result.book));
        row.append(b);
      } else if (a.href) {
        const l = el('a', 'chat-action', a.label);
        l.href = a.href;
        row.append(l);
      }
    }
    return row.childElementCount ? row : null;
  };
  /* answers arrive as plain text laid out in blocks: a "**Heading**" line, "• " bullets, "1. " steps, blank lines
     between blocks. Drawn as headings and real lists (built with textContent, never as HTML). */
  const rich = (m, text) => {
    m.classList.add('is-rich');
    const inline = (node, line) => {
      line.split(/(\*\*[^*]+\*\*)/).forEach((part) => {
        if (!part) return;
        if (/^\*\*[^*]+\*\*$/.test(part)) node.append(el('strong', '', part.slice(2, -2)));
        else node.append(document.createTextNode(part));
      });
    };
    for (const block of String(text).split(/\n{2,}/)) {
      const lines = block.split('\n').filter((l) => l.trim());
      let list = null;
      for (const line of lines) {
        const b = line.match(/^\s*[•\-]\s+(.*)$/);
        const n = line.match(/^\s*\d+\.\s+(.*)$/);
        if (b || n) {
          const kind = b ? 'ul' : 'ol';
          if (!list || list.tagName.toLowerCase() !== kind) { list = el(kind, 'chat-list'); m.append(list); }
          const li = el('li');
          inline(li, (b || n)[1]);
          list.append(li);
          continue;
        }
        list = null;
        const p = el('p', /^\*\*[^*]+\*\*\s*(\(.*\))?$/.test(line.trim()) ? 'chat-h' : 'chat-p');
        inline(p, line);
        m.append(p);
      }
    }
  };
  const addReply = (result) => {
    const m = el('div', 'chat-message');
    m.dataset.role = 'assistant';
    if (result.estimate) {
      m.classList.add('has-est');
      // the text stays as the message (it is what the history sends back); the card is the visual
      const text = el('span', 'sr-only', result.reply);
      m.append(text, card(result.estimate, result));
    } else rich(m, result.reply);
    const acts = actionsFor(result);
    if (acts) m.append(acts);
    list.append(m);
    if (!still) animate(m, { opacity: [0, 1], y: [8, 0] }, { duration: 0.22, ease: EASE });
    showChips(result.chips);
    // a tall estimate card: keep its top in view rather than jumping to its end
    if (result.estimate) list.scrollTop = Math.max(0, m.offsetTop - 12); else list.scrollTop = list.scrollHeight;
  };
  toggle.addEventListener('click', () => setOpen(panel.hidden));
  toggle.addEventListener('click', () => { if (!list.querySelector('.chat-chips') && !list.querySelector('[data-role="user"]')) showChips(['Get an instant estimate', 'Services we offer', 'What’s included in each clean?', 'Areas you serve', 'Deposit & payment', 'Talk to our team']); }, { once: true });
  $('#chat-close').addEventListener('click', () => { setOpen(false); toggle.focus(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { setOpen(false); toggle.focus(); } });
  const input = $('#chat-input');
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  let busy = false;
  async function ask(text) {
    const send = $('#chat-send');
    if (!text || busy) return;
    busy = true;
    const history = $$('[data-role="user"],[data-role="assistant"]', list).map((m) => ({ role: m.dataset.role, content: m.dataset.text || m.textContent })).slice(-19);
    history.push({ role: 'user', content: text });
    clearChips();
    add(text, 'user');
    const dots = typing(); const sentAt = performance.now();
    input.value = ''; send.disabled = true;
    // a short beat so the reply reads as a reply, not a flash (the old 2 s wait made every tap feel slow)
    const beat = () => wait(Math.max(0, (still ? 0 : 450) - (performance.now() - sentAt)));
    try {
      const response = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: history, state: chatState }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'The chat assistant could not answer right now.');
      if (typeof result.reply !== 'string' || !result.reply.trim()) throw new Error('The chat assistant returned an empty reply. Please try again or call (416) 736-9716.');
      if (result.state) chatState = result.state;
      await beat();
      dots.remove();
      addReply(result);
      const last = [...list.querySelectorAll('[data-role="assistant"]')].pop();
      if (last) last.dataset.text = result.reply;
    } catch (error) {
      await beat();
      dots.remove();
      add(error instanceof TypeError ? 'Could not reach the chat service. Please try again or call (416) 736-9716.' : error.message, null, 'error');
    } finally {
      busy = false;
      send.disabled = false;
      if (!panel.hidden && !matchMedia('(pointer: coarse)').matches) input.focus();
    }
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!input.value.trim() || !form.reportValidity()) return;
    ask(input.value.trim());
  });
}

/* ================================================================== bubbles (original feature, refined): glass rings that pop */
function bubbles() {
  const cv = $('#fx'); const ctx = cv.getContext('2d');
  let W = 0; let H = 0; let list = []; let rings = []; let sparks = []; let rgb = '13,127,133'; let tick = 0; let frame = 0;
  // Always on, with no switch (owner's choice, 2026-12-04). Only a device set to reduce motion keeps them still.
  const paused = still;
  /* 2026-12-10, speed: the canvas sits behind the page, and only a few sections have a see-through ground (How it works,
     the promise, the FAQ, in either theme). Elsewhere every frame was drawn and hidden. The bubbles now float only while
     a see-through section is on screen, and each bubble is a picture drawn once (sprite) instead of gradients on every
     frame. What a visitor sees is unchanged. */
  let showing = 0;
  const clearBg = (el) => { const s = getComputedStyle(el); return s.backgroundImage === 'none' && (s.backgroundColor === 'transparent' || /rgba\(.*,\s*0\)$/.test(s.backgroundColor)); };
  const seen = new Set();
  const watch = new IntersectionObserver((es) => {
    for (const e of es) { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); }
    showing = [...seen].filter(clearBg).length;
    schedule();
  });
  $$('main > section, main > div, .lab-seam > section, .lab-tail > section, body > footer').filter((el) => !el.matches('.lab-seam, .lab-tail')).forEach((el) => watch.observe(el));
  new MutationObserver(() => { showing = [...seen].filter(clearBg).length; schedule(); }).observe(html, { attributes: true, attributeFilter: ['data-theme'] });
  const schedule = () => { if (!paused && !document.hidden && showing && !frame) frame = requestAnimationFrame(draw); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; } else schedule(); });
  // the bubble pictures, one per size and colour, drawn once
  const sprites = new Map(); let dprNow = 1;
  const sprite = (r) => {
    const key = `${Math.round(r * 2)}|${rgb}`;
    let s = sprites.get(key); if (s) return s;
    const R = Math.round(r * 2) / 2, pad = 2, size = Math.ceil((R + pad) * 2 * dprNow);
    s = document.createElement('canvas'); s.width = size; s.height = size;
    const c = s.getContext('2d'); c.scale(dprNow, dprNow);
    const x = R + pad, y = R + pad;
    c.beginPath(); c.arc(x, y, R, 0, 6.283);
    const g = c.createRadialGradient(x - R * 0.35, y - R * 0.35, R * 0.05, x, y, R);
    g.addColorStop(0, 'rgba(255,255,255,.28)'); g.addColorStop(0.6, `rgba(${rgb},.02)`); g.addColorStop(1, `rgba(${rgb},.09)`);
    c.fillStyle = g; c.fill();
    c.lineWidth = 1; c.strokeStyle = `rgba(${rgb},.22)`; c.stroke();
    c.beginPath(); c.arc(x - R * 0.38, y - R * 0.38, R * 0.18, 3.5, 5); c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = Math.max(1, R * 0.06); c.stroke();
    s.off = R + pad; sprites.set(key, s);
    return s;
  };
  const mk = (init) => { const r = 4 + Math.random() ** 2 * 30; return { x: Math.random() * W, y: init ? Math.random() * H : H + r + 10, r, vy: 0.15 + (40 - r) / 90 + Math.random() * 0.3, ph: Math.random() * 6.28, amp: 6 + Math.random() * 20 }; };
  const size = () => {
    // phones: a little lighter (the soft bubbles look the same at 1.5x)
    const dpr = Math.min(devicePixelRatio || 1, fine ? 2 : 1.5); W = innerWidth; H = innerHeight;
    if (dpr !== dprNow) { dprNow = dpr; sprites.clear(); }
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(26, Math.max(10, (W * H) / 50000)));
    while (list.length < n) list.push(mk(true));
    list.length = Math.min(list.length, n);
  };
  const pop = (b) => {
    rings.push({ x: b.dx ?? b.x, y: b.y, r: b.r, a: 0.6 });
    for (let i = 0; i < 6; i++) { const an = Math.random() * 6.28; const sp = 1 + Math.random() * 2.2; sparks.push({ x: b.dx ?? b.x, y: b.y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, l: 1, c: i % 2 ? '217,164,65' : '255,255,255', s: 1.5 + Math.random() * 2.5 }); }
    b.dead = true;
  };
  function draw() {
    frame = 0;
    tick++;
    if (tick % 90 === 1) rgb = getComputedStyle(html).getPropertyValue('--bub').trim() || rgb;
    ctx.clearRect(0, 0, W, H);
    for (const b of list) {
      b.y -= b.vy; b.ph += 0.01;
      const x = b.x + Math.sin(b.ph) * b.amp;
      if (b.y < -b.r - 10 || b.dead) { Object.assign(b, mk(false)); b.dead = false; }
      const s = sprite(b.r);
      ctx.drawImage(s, x - s.off, b.y - s.off, s.width / dprNow, s.height / dprNow);
      b.dx = x;
    }
    rings = rings.filter((r) => r.a > 0.02);
    for (const r of rings) { r.r += 2; r.a *= 0.9; ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 6.283); ctx.strokeStyle = `rgba(${rgb},${r.a})`; ctx.lineWidth = 1.5; ctx.stroke(); }
    sparks = sparks.filter((s) => s.l > 0.03);
    for (const s of sparks) { s.x += s.vx; s.y += s.vy; s.vy += 0.04; s.l *= 0.93; ctx.fillStyle = `rgba(${s.c},${s.l})`; ctx.beginPath(); ctx.arc(s.x, s.y, s.s * s.l + 0.5, 0, 6.283); ctx.fill(); }
    schedule();
  }
  const hit = (x, y, pad) => { for (const b of list) { const dx = (b.dx ?? b.x) - x; const dy = b.y - y; if (dx * dx + dy * dy < (b.r + pad) ** 2) { pop(b); return true; } } return false; };
  addEventListener('pointermove', (e) => { if (paused || still || !showing || e.pointerType === 'touch') return; hit(e.clientX, e.clientY, 4); }, { passive: true });
  addEventListener('pointerdown', (e) => {
    if (paused || still || !showing) return;
    if (!hit(e.clientX, e.clientY, 14)) for (let i = 0; i < 8; i++) { const an = Math.random() * 6.28; const sp = 1 + Math.random() * 2.6; sparks.push({ x: e.clientX, y: e.clientY, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, l: 1, c: i % 2 ? '217,164,65' : '255,255,255', s: 2.4 }); }
  });
  addEventListener('resize', size);
  size();
  schedule();
}

/* ================================================================== start */
run('basics', basics);
run('curtain', curtain);
let startAt = 0;
run('intro', () => { startAt = intro(); });
run('hero', () => hero(startAt));
run('nav', nav);
run('headings', headings);
run('services', services);
run('marquee', marquee);
run('numbers', numbers);
run('area', area);
run('how', how);
run('promises', promises);
run('glints', () => ($('#bag .ba') ? afterGlints() : addEventListener('load', afterGlints, { once: true }))); // LAB: sparkles on the after photos
run('app', app);
run('faq', faq);
run('contact', contact);
run('chat', chat);
run('bubbles', bubbles);
html.classList.remove('v2-pre');
html.classList.add('v2-ready');
