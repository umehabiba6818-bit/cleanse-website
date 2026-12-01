/* Home page "Book a clean" section: draws the service cards from config/pricing.json (wizard.packages
 * and wizard.specialty). Each card opens the booking wizard with that service chosen. */
(function () {
  'use strict';
  const C = window.CLEANSE_PRICING;
  const I = window.CleanseIcons;
  if (!C?.wizard || !I) return;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const card = (s, i) => `<a class="bt-card" href="/book.html?service=${encodeURIComponent(s.id)}">
      <span class="bt-art ci-tile" data-tone="${i % 4}" ${s.tint ? `data-tint style="--tint:${esc(s.tint)}"` : ''}>${s.image ? `<img src="${esc(s.image)}" alt="" loading="lazy">` : I.service(s.icon)}</span>
      <span class="bt-title">${esc(s.title)}</span>
      <span class="bt-desc">${esc(s.description)}</span>
    </a>`;
  for (const [id, list] of [['bt-packages', C.wizard.packages || []], ['bt-specialty', C.wizard.specialty || []]]) {
    const grid = document.getElementById(id);
    if (!grid) continue;
    grid.style.setProperty('--n', list.length);
    grid.innerHTML = list.map(card).join('');
  }
  const section = document.getElementById('estimate');
  I.watch(section);

  // Light reflection follows the cursor across the glass (same idea as the site's .tilt cards), with a gentle tilt.
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  section?.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const art = e.target.closest?.('.bt-art');
    if (!art) return;
    const r = art.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    art.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
    art.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`);
    if (!reduce.matches) art.style.transform = `perspective(700px) rotateX(${((0.5 - y) * 8).toFixed(2)}deg) rotateY(${((x - 0.5) * 9).toFixed(2)}deg)`;
  });
  section?.addEventListener('pointerout', (e) => {
    const art = e.target.closest?.('.bt-art');
    if (art && !art.contains(e.relatedTarget)) art.style.transform = '';
  });
}());
