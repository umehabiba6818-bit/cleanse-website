/* Lab v4: the connected site. Page-level motion around the app showcase; the live site is not changed.
 *
 *   Smooth scroll   Lenis, with a mouse or trackpad only (touch keeps the phone's own scrolling), off under reduced motion.
 *                   The scrubbed scenes (the showcase, the hero) glide instead of stepping with each wheel notch.
 *   Sheets          The numbers rise over the showcase's last frame (Aperture.jsx does the stage's side), then the map
 *                   rises over the numbers, which settle back and dim under it. One idea, used at both seams.
 *   Promise         Three real "after" photos are dealt like prints from one stack into a row as the section arrives,
 *                   the same gesture as the showcase's photo library, so the two sections read as one language.
 */
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { scroll } from 'framer-motion';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (t) => 1 - Math.pow(1 - t, 3);

if (fine && !still) {
  const lenis = new Lenis({
    autoRaf: true,
    lerp: 0.1,
    anchors: { offset: -96 },
    allowNestedScroll: true,
    prevent: (node) => !!node.closest?.('.chat-panel, [data-lenis-prevent]'),
  });
  window.__lenis = lenis;
}

/* the map sheet covers the numbers: they settle back and dim */
const seam = document.querySelector('.lab-seam');
if (seam && !still) {
  const sheet = seam.querySelector('.stats-band');
  const inner = sheet?.querySelector('.wrap');
  const map = seam.querySelector('.gx-sec');
  if (sheet && inner && map) {
    let raf = 0;
    const paint = () => {
      raf = 0;
      const k = clamp01(1 - map.getBoundingClientRect().top / Math.max(1, sheet.offsetHeight));
      inner.style.transform = k ? `translate3d(0, ${(-k * 40).toFixed(1)}px, 0) scale(${(1 - k * 0.06).toFixed(4)})` : '';
      inner.style.opacity = k ? (1 - k * 0.7).toFixed(3) : '';
    };
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(paint); }, { passive: true });
    paint();
  }
}

/* the promise: three prints dealt from a stack into a row */
const row = document.querySelector('.pr-photos');
if (row && !still) {
  const figs = [...row.querySelectorAll('.pr-photo')];
  scroll((v) => {
    const e = ease(clamp01(v));
    const w = figs[0].offsetWidth + parseFloat(getComputedStyle(row).columnGap || 0);
    figs.forEach((f, i) => {
      const side = i - 1; // -1, 0, 1
      const x = -side * w * (1 - e) * 0.86;
      const r = side * 7 * (1 - e) + (i === 1 ? -2 * (1 - e) : 0);
      const s = i === 1 ? 1 : 0.9 + 0.1 * e;
      f.style.transform = `translate3d(${x.toFixed(1)}px, ${((1 - e) * 70).toFixed(1)}px, 0) rotate(${r.toFixed(2)}deg) scale(${s.toFixed(4)})`;
    });
  }, { target: row, offset: ['start end', 'center 55%'] });
}

/* v5: "Before you book" holds while the close rises over it as a sheet, and settles back under it */
const tail = document.querySelector('.lab-tail');
if (tail) {
  const faqSec = tail.querySelector('.faq-sec');
  const faqIn = faqSec?.querySelector('.wrap');
  const close = tail.querySelector('.lab-close');
  if (faqSec && faqIn && close) {
    // sticky with its foot in view: a section taller than the screen holds once its last answer is visible
    const pin = () => { faqSec.style.top = `${Math.min(0, innerHeight - faqSec.offsetHeight)}px`; };
    new ResizeObserver(pin).observe(faqSec);
    addEventListener('resize', pin);
    pin();
    if (!still) {
      let raf = 0;
      const paint = () => {
        raf = 0;
        const k = clamp01(1 - close.getBoundingClientRect().top / Math.max(1, innerHeight));
        faqIn.style.transform = k ? `translate3d(0, ${(-k * 50).toFixed(1)}px, 0) scale(${(1 - k * 0.05).toFixed(4)})` : '';
        faqIn.style.opacity = k ? (1 - k * 0.75).toFixed(3) : '';
      };
      addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(paint); }, { passive: true });
      paint();
    }
  }
}

/* v5: the iPhone in the close swings round to face you as the close arrives, then follows the pointer a little */
const tilt = document.querySelector('.lc-tilt');
if (tilt && !still) {
  const wide = innerWidth >= 900;
  let arrive = 0, mx = 0, my = 0, cx = 0, cy = 0, raf = 0;
  const draw = () => {
    raf = 0;
    cx += (mx - cx) * 0.08; cy += (my - cy) * 0.08;
    const e = ease(arrive);
    const ry = (wide ? -38 + 24 * e : -22 + 14 * e) + cx * 6;
    const rx = (wide ? 16 - 10 * e : 10 - 6 * e) - cy * 4;
    const rz = (wide ? 6 - 4 * e : 3 - 3 * e);
    const ty = (1 - e) * (wide ? 140 : 70);
    tilt.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
    if (Math.abs(mx - cx) > 0.001 || Math.abs(my - cy) > 0.001) raf = requestAnimationFrame(draw);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
  scroll((v) => { arrive = clamp01(v); kick(); }, { target: tilt.closest('.lab-close'), offset: ['start end', 'start 15%'] });
  if (fine) {
    const box = tilt.closest('.lab-close');
    box.addEventListener('pointermove', (ev) => {
      const r = box.getBoundingClientRect();
      mx = (ev.clientX - r.left) / r.width * 2 - 1; my = (ev.clientY - r.top) / r.height * 2 - 1; kick();
    });
    box.addEventListener('pointerleave', () => { mx = 0; my = 0; kick(); });
  }
}
