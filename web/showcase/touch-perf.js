/* Touch devices only (phones and tablets; a mouse on a wide screen is untouched): stop doing work nobody can see.
 *
 *   Sections out of view   their CSS loops (the service illustrations, the map's pulses, rings, sparkles) are paused
 *                          and resume as the section comes back, so the phone only animates what is on screen. A
 *                          visitor sees no difference: a loop that was off screen simply carries on where it was.
 *   The hero film          pauses while the hero is out of view and plays again when it returns (unless the visitor
 *                          paused it with the film button).
 *   Far sections           (2026-12-10) a section more than a screen away is not drawn at all (visibility: hidden; it
 *                          keeps its size, so nothing moves). The page held 250 to 360 layers at once, most of them far
 *                          off screen, and the phone rebuilt that list on every frame of a scroll.
 *   While scrolling        (2026-12-10) the service illustrations' little SVG loops hold still under a moving finger
 *                          and carry on when it stops (.ci.is-held; the rule is in stepped.css). (2026-12-12) The
 *                          coverage map too: its glowing areas and rings (CSS) and its moving pulses (SVG animations,
 *                          paused with pauseAnimations) held the map's drawing in a layout on every frame, the
 *                          heaviest part of the page to scroll past on a phone.
 *
 * Loaded by the live showcase bundle (web/showcase/main.jsx, so it runs on the home page). */
const touch = !matchMedia('(hover: hover) and (pointer: fine) and (min-width: 900px)').matches;

if (touch && 'IntersectionObserver' in window) {
  document.documentElement.classList.add('is-touch-perf');
  // the page's top-level blocks: the sections in <main> (and the marquee band between them), the footer; the lab wraps
  // some sections in .lab-seam / .lab-tail, so their sections are watched one by one
  const blocks = [...document.querySelectorAll('main > section, main > div, body > section, body > footer, .lab-seam > section, .lab-tail > section')]
    .filter((el) => !el.matches('.lab-seam, .lab-tail') && !el.closest('.chat-panel'));
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) e.target.classList.toggle('is-offstage', !e.isIntersecting);
  }, { rootMargin: '0px' }); // a loop pauses as soon as its section leaves the screen
  blocks.forEach((el) => io.observe(el));
  const far = new IntersectionObserver((entries) => {
    for (const e of entries) e.target.classList.toggle('is-far', !e.isIntersecting);
  }, { rootMargin: '120% 0px' });
  blocks.forEach((el) => far.observe(el));

  // (2026-12-10) While a finger is scrolling, the small SVG loops in the service illustrations hold still and pick up
  // where they were the moment scrolling stops. Those loops animate SVG shapes, which the phone cannot hand to the
  // GPU: every running loop re-laid out its drawing on every frame, and in the Services section that cost more than
  // the scroll itself.
  // The class goes on each illustration on screen, never on <html>: a class on the root with a `*` rule re-styled
  // the whole page every time it flipped.
  let settle = 0, held = [];
  addEventListener('scroll', () => {
    if (!settle) {
      held = [...document.querySelectorAll('.ci:not(.is-off), .gx-sec:not(.is-offstage)')];
      held.forEach((c) => c.classList.add('is-held'));
      held.forEach((c) => { if (c.matches('.gx-sec')) c.querySelectorAll('svg').forEach((v) => { if (!v.ownerSVGElement) v.pauseAnimations?.(); }); });
    }
    clearTimeout(settle);
    settle = setTimeout(() => {
      settle = 0;
      held.forEach((c) => { c.classList.remove('is-held'); if (c.matches('.gx-sec')) c.querySelectorAll('svg').forEach((v) => { if (!v.ownerSVGElement) v.unpauseAnimations?.(); }); });
      held = [];
    }, 220);
  }, { passive: true });

  const hero = document.getElementById('top');
  const videos = [...document.querySelectorAll('.hero video')];
  const filmBtn = document.querySelector('[data-film-toggle], .hero-film, #film-toggle');
  let pausedByUs = null;
  if (hero && videos.length) {
    new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) {
        const v = videos.find((x) => !x.paused);
        if (v) { v.pause(); pausedByUs = v; }
      } else if (pausedByUs) {
        const userPaused = filmBtn?.getAttribute('aria-pressed') === 'true';
        if (!userPaused) pausedByUs.play().catch(() => {});
        pausedByUs = null;
      }
    }, { rootMargin: '100px 0px' }).observe(hero);
  }
}
