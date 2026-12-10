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
 *
 * Experimental page only (/stepped, via main-stepped.jsx); the live site and the lab's / are not changed. */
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
