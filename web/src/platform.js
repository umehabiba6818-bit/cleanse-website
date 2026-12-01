/* Cleanse Cleaning v2: identity and motion for the original platform pages (booking, my booking, cleaner,
 * admin, privacy, terms). The pages and their scripts are the original ones; this module only adds:
 *   - the page curtain between pages,
 *   - on the booking page (desktop), an editorial panel beside the booking column,
 *   - booking steps that slide in from the direction you move, the services arriving as a wave,
 *   - live pages whose first screen and dialogs arrive smoothly (frequent live updates stay still).
 * Nothing here changes what the pages do. */
import { animate, stagger } from 'framer-motion';
import { html, still, EASE, DRAWER, $, $$, curtain } from './shared.js';
import './platform.css';

const run = (name, fn) => { try { fn(); } catch (error) { console.error(`v2 (${name}):`, error); } };

/* ------------------------------------------------------------------ booking: the editorial panel (desktop) */
function bookingAside() {
  const root = $('#cleanse-booking');
  if (!root) return;
  document.body.classList.add('v2-book');
  const aside = document.createElement('aside');
  aside.className = 'v2-aside';
  aside.setAttribute('aria-hidden', 'true'); // decorative: repeats information the page already gives
  aside.innerHTML = `
    <video muted loop playsinline preload="metadata" disablepictureinpicture disableremoteplayback><source src="/videos/Cleaners_deep_cleaning_luxury_home_0f7e77b2.mp4" type="video/mp4"></video>
    <a class="v2-aside-brand" href="/" tabindex="-1"><img src="/images/cleanse-mark.png" alt="" width="196" height="224"><span>Cleanse <em>Cleaning</em></span></a>
    <a class="v2-aside-rate" href="https://maps.app.goo.gl/KUWFzVF7F9WTmPU48" target="_blank" rel="noopener noreferrer" tabindex="-1"><span>★★★★★</span>500+ five-star reviews</a>
    <h2>GTA’s most trusted <em>cleaners.</em></h2>
    <p>Professional home and office cleaning across Toronto and the GTA. Insured, vetted and easy to book—request your preferred date in minutes.</p>
    <ul><li>Fully insured and vetted</li><li>Serving Toronto and the GTA</li><li>Book online or call our team</li></ul>
    <a class="v2-aside-call" href="tel:+14167369716" tabindex="-1">(416) 736-9716</a>`;
  document.body.prepend(aside);
  const video = $('video', aside);
  const wide = matchMedia('(min-width: 1100px)');
  const sync = () => { if (wide.matches && !still) video.play().catch(() => {}); else video.pause(); };
  wide.addEventListener('change', sync);
  sync();
  if (!still && wide.matches) {
    animate(video, { scale: [1.1, 1] }, { duration: 2, ease: EASE });
    animate([...aside.children].filter((c) => c.tagName !== 'VIDEO'), { opacity: [0, 1], y: [18, 0] }, { duration: 0.8, ease: EASE, delay: stagger(0.07, { startDelay: 0.2 }) });
  }
}

/* ------------------------------------------------------------------ booking: steps slide by direction */
function bookingMotion() {
  const root = $('#cleanse-booking');
  if (!root || still) return;
  let last = null; let firstServices = true;
  const where = () => {
    if (root.dataset.view === 'services') return 0;
    if (root.dataset.view === 'done') return 9;
    const m = ($('.bw-progress-count', root)?.textContent || '').match(/Step (\d)/);
    return m ? Number(m[1]) : 1;
  };
  new MutationObserver(() => {
    const now = where();
    if (now === last) return;
    const dir = last === null ? 0 : now > last ? 1 : -1;
    last = now;
    if (now === 0) {
      const cards = $$('.bw-svc', root);
      if (firstServices && cards.length) {
        animate(cards, { opacity: [0, 1], y: [22, 0] }, { duration: 0.55, ease: EASE, delay: stagger(0.035) });
        const title = $('.bw-appbar-title', root);
        if (title) animate(title, { opacity: [0, 1], y: [18, 0] }, { duration: 0.6, ease: EASE });
      }
      firstServices = false;
      return;
    }
    const body = $('.bw-body', root) || $('.bw-done', root);
    if (!body) return;
    if (now === 9) {
      animate(body, { opacity: [0, 1], y: [22, 0] }, { duration: 0.6, ease: EASE });
      const tick = $('.bw-done-check', root);
      if (tick) animate(tick, { scale: [0.6, 1], opacity: [0, 1] }, { type: 'spring', duration: 0.6, bounce: 0.35, delay: 0.1 });
      return;
    }
    if (dir !== 0) animate(body, { opacity: [0, 1], x: [dir * 36, 0] }, { duration: 0.32, ease: EASE });
    else animate(body, { opacity: [0, 1], y: [14, 0] }, { duration: 0.4, ease: EASE });
    const dot = $('.bw-progress .bw-dots .is-current .bw-dot', root);
    if (dot) animate(dot, { scale: [0.7, 1] }, { type: 'spring', duration: 0.4, bounce: 0.3 });
  }).observe(root, { childList: true });

  // the bottom dock rises in once
  const dock = () => {
    const bar = $('.bw-bar-in');
    if (!bar) return false;
    animate(bar, { y: [40, 0], opacity: [0, 1] }, { duration: 0.5, ease: EASE });
    return true;
  };
  if (!dock()) {
    const mo = new MutationObserver(() => { if (dock()) mo.disconnect(); });
    mo.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => mo.disconnect(), 10000);
  }
}

/* ------------------------------------------------------------------ live pages and dialogs */
function livePages() {
  const main = $('#lv-main');
  if (main && !still) {
    const once = new MutationObserver(() => {
      const cards = $$(':scope > .lv-card, :scope > .lv-back, :scope > .lv-seg, :scope > .lv-jobs, :scope > form, :scope > section', main);
      if (!cards.length || $('.lv-loading', main)) return;
      once.disconnect();
      animate(cards, { opacity: [0, 1], y: [22, 0] }, { duration: 0.55, ease: EASE, delay: stagger(0.06) });
    });
    once.observe(main, { childList: true });
  }
  if (still) return;
  new MutationObserver((records) => {
    for (const r of records) for (const n of r.addedNodes) {
      if (!(n instanceof HTMLElement)) continue;
      const card = n.matches('.lv-modal') ? $('.lv-modal-card', n) : n.matches('.pm-sheet') ? $('.pm-sheet-card', n) : null;
      if (!card) continue;
      const phone = innerWidth <= 640;
      animate(n, { opacity: [0, 1] }, { duration: 0.2, ease: EASE });
      animate(card, phone ? { y: ['24%', '0%'] } : { opacity: [0, 1], y: [18, 0], scale: [0.98, 1] }, { duration: phone ? 0.4 : 0.26, ease: phone ? DRAWER : EASE });
    }
  }).observe(document.body, { childList: true });
}

/* ------------------------------------------------------------------ privacy and terms */
function legal() {
  const main = $('body > main.wrap');
  if (!main || still) return;
  animate([...main.children].slice(0, 6), { opacity: [0, 1], y: [18, 0] }, { duration: 0.6, ease: EASE, delay: stagger(0.05) });
}

run('curtain', curtain);
run('booking panel', bookingAside);
run('booking motion', bookingMotion);
run('live pages', livePages);
run('legal', legal);
html.classList.add('v2-ready');
