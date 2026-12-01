/* Shared by the homepage and the platform pages: motion constants and the page curtain.
   Leaving for another page of the site, an ink curtain rises with the Cleanse mark; on arrival it lifts away.
   The curtain is only motion: links still navigate normally if this script never runs. */
import { animate } from 'framer-motion';

export const html = document.documentElement;
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
export const EASE = [0.23, 1, 0.32, 1];      // entrances
export const MOVE = [0.77, 0, 0.175, 1];     // things travelling across the screen
export const DRAWER = [0.32, 0.72, 0, 1];    // sheets
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

function curtainOut(href) {
  const c = document.createElement('div');
  c.className = 'v2-curtain';
  c.innerHTML = '<span class="v2-curtain-mark"><img src="/images/cleanse-mark.png" alt="" width="196" height="224"><b>Cleanse</b></span>';
  document.body.append(c);
  animate(c, { clipPath: ['inset(100% 0 0 0)', 'inset(0% 0 0 0)'] }, { duration: 0.45, ease: MOVE }).then(() => {
    try { sessionStorage.setItem('v2-curtain', '1'); } catch { /* storage blocked: the next page simply skips the lift */ }
    location.assign(href);
  });
  animate(c.firstChild, { opacity: [0, 1], y: [14, 0] }, { duration: 0.3, ease: EASE, delay: 0.2 });
}

export function curtain() {
  if (html.classList.contains('v2-arrive')) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      html.classList.add('v2-arrive-go');
      setTimeout(() => html.classList.remove('v2-arrive', 'v2-arrive-go'), 650);
    }));
  }
  addEventListener('pageshow', (e) => { if (e.persisted) $$('.v2-curtain').forEach((c) => c.remove()); });
  if (still) return;
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin) return;
    const here = location.pathname.replace(/\/index\.html$/, '/');
    const there = url.pathname.replace(/\/index\.html$/, '/');
    if (there === here) return;                       // in-page anchors and same-page links: the browser's own behaviour
    if (!/\.html$|\/$/.test(url.pathname)) return;    // files, API links
    e.preventDefault();
    curtainOut(url.href);
  });
}
