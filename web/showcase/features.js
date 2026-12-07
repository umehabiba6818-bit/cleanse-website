/* The Cleanse app section (2026-12-07): the four feature tiles and "Also in the app" (markup in public/index.html,
 * styles in features.css).
 *
 *   Photos      load once the visitor is within about one screen of them, so the hero film above keeps the bandwidth
 *               first (the same reasoning as near.js).
 *   Demos       each tile acts out its feature in a few beats, one after another with a pause on each, never two at
 *               once. A demo plays only while its tile is on screen and starts again from its first beat when it
 *               comes back. With reduced motion it holds one finished frame.
 *   Cards       the "Also in the app" cards loop gently while on screen.
 *   Buttons     "Watch the demo" brings the iPhone showcase into view and plays that feature (ApertureStepped.jsx,
 *               window.__apDemo). Before the showcase has loaded, the link still scrolls to it.
 *   Phones      the tiles are one row you swipe through; the bars under it show which tile is in view.
 */
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.querySelector('#personalize');

if (root) {
  /* ---------- photos ---------- */
  const load = (box) => box.querySelectorAll('img[data-src]').forEach((img) => {
    img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
    img.decoding = 'async';
    img.src = img.dataset.src;
    img.removeAttribute('data-src');
  });
  const nearObs = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    load(e.target); nearObs.unobserve(e.target);
  }), { rootMargin: '0px 0px 100% 0px' });
  root.querySelectorAll('.axf, .axs').forEach((el) => nearObs.observe(el));

  /* ---------- the tile demos: beats in order (ms, or 'type' for a line typed out) ---------- */
  const SEQ = {
    cam: [2100, 900, 1000, 1000, 1000, 2800], // live camera · shutter · photo 1 · from the library: photo 2 · photo 3 · hold
    note: [1100, 'type', 700, 3400], // empty field · typing · Add · added to the list
    ba: [1200, 1000, 2600, 1500, 2900], // switch off · switch on · after sweeps in · hold · compare
    fix: [1100, 2000, 'type', 1900, 3200], // the photo · a loop drawn · the note · sent to the cleaner · the updated photo
  };
  const REST = { cam: 5, note: 3, ba: 4, fix: 3 }; // reduced motion: the frame that tells the whole story
  const demos = new Map();
  root.querySelectorAll('[data-demo]').forEach((el) => {
    const kind = el.dataset.demo, beats = SEQ[kind];
    if (!beats) return;
    const typed = el.querySelector('.axd-typed');
    const full = typed?.dataset.typed || '';
    const count = el.querySelector('[data-count]');
    let i = -1, timer = 0, live = false;
    const show = (b) => {
      el.dataset.beat = b;
      if (kind === 'cam') { const n = Math.max(0, Math.min(3, b - 1)); el.dataset.n = n; if (count) count.textContent = n; }
    };
    const next = () => {
      if (!live) return;
      i = (i + 1) % beats.length;
      if (i === 0 && typed) typed.textContent = '';
      show(i);
      const d = beats[i];
      if (d !== 'type') { timer = setTimeout(next, d); return; }
      let n = 0;
      const tick = () => {
        if (!live) return;
        n += 1; typed.textContent = full.slice(0, n);
        timer = n < full.length ? setTimeout(tick, full[n - 1] === ' ' ? 70 : 42) : setTimeout(next, 650);
      };
      timer = setTimeout(tick, 300);
    };
    show(0);
    if (typed) typed.textContent = '';
    demos.set(el, {
      play() { if (live) return; live = true; i = -1; next(); },
      pause() { live = false; clearTimeout(timer); },
      rest() { show(REST[kind]); if (typed) typed.textContent = full; },
    });
  });
  const tileObs = new IntersectionObserver((entries) => entries.forEach((e) => {
    const d = demos.get(e.target); if (!d) return;
    e.target.classList.toggle('is-on', e.isIntersecting);
    if (e.isIntersecting) d.play(); else d.pause();
  }), { threshold: 0.45 });
  demos.forEach((d, el) => { if (still) d.rest(); else tileObs.observe(el); });

  /* ---------- "Also in the app": gentle loops while on screen ---------- */
  if (!still) {
    const cardObs = new IntersectionObserver((entries) => entries.forEach((e) => e.target.classList.toggle('is-on', e.isIntersecting)), { threshold: 0.35 });
    root.querySelectorAll('.axs-card').forEach((c) => cardObs.observe(c));
  }

  /* ---------- "Watch the demo" ---------- */
  root.addEventListener('click', (e) => {
    const a = e.target.closest('[data-app-demo]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    const go = window.__apDemo;
    if (typeof go !== 'function') return; // the showcase is still loading: the link scrolls to it
    e.preventDefault();
    e.stopPropagation(); // Lenis's own anchor scrolling (on window) would take over the scroll to the stage
    go(Number(a.dataset.appDemo) - 1);
  });

  /* ---------- phones: which tile is in view ---------- */
  const row = root.querySelector('.axf-grid');
  const bars = [...root.querySelectorAll('.axf-dots i')];
  if (row && bars.length) {
    const cards = [...row.children];
    const rowObs = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting && e.intersectionRatio > 0.6) bars.forEach((b, i) => b.classList.toggle('is-on', cards[i] === e.target));
    }), { root: row, threshold: [0.6] });
    cards.forEach((c) => rowObs.observe(c));
  }
}
