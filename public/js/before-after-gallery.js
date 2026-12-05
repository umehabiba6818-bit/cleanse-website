/* Cleanse Cleaning: Before & After gallery (home page #before-after).
 *
 * ONE frame per category (Kitchen, Bathroom, Bedroom, Living Room, Other). Inside each frame the
 * category's own photo pairs rotate with the left/right arrows; categories never mix or share position.
 * Every frame keeps the original compare behaviour: drag anywhere on the photo (mouse, or a sideways
 * swipe; vertical swipes still scroll the page), arrow keys on the focused slider, Before/After tags,
 * caption pill, and the one-time "peek" wiggle when the frame first scrolls into view.
 * The expand button opens the same comparison in a large viewer with the same controls.
 * Photos come from js/before-after-data.js.
 */
(function () {
  'use strict';
  const DATA = window.CLEANSE_BEFORE_AFTER;
  const root = document.getElementById('bag');
  if (!DATA || !root) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const svg = (d, w = 2.4) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const KNOB = svg('M9 6l-6 6 6 6M15 6l6 6-6 6');
  const PREV = svg('M15 6l-6 6 6 6');
  const NEXT = svg('M9 6l6 6-6 6');
  const EXPAND = svg('M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7', 2.2);
  const CLOSE = svg('M6 6l12 12M18 6L6 18');
  const CAMERA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';

  const categories = (DATA.categories || []).filter((c) => (c.items || []).length || DATA.showEmptySlots !== false);
  const short = (cat) => cat.title.replace(/ Cleaning$/, '').replace(' Services', '');

  /* ---------- markup: one frame per category ---------- */
  function compareHtml(cat, prefix) {
    const items = cat.items || [];
    const many = items.length > 1;
    return `<div class="ba bag-ba" style="--p:50%" data-cat="${esc(cat.id)}">
        <div class="bag-layer">
          <div class="bag-after"><img class="ba-photo" alt="" decoding="async" draggable="false"></div>
          <div class="before"><img class="ba-photo" alt="" decoding="async" draggable="false"></div>
        </div>
        <span class="tag l">Before</span><span class="tag r">After</span>
        <div class="line"></div>
        <div class="knob">${KNOB}</div>
        <input type="range" min="0" max="100" value="50" aria-valuetext="50% before, 50% after">
        <button type="button" class="bag-btn bag-zoom" data-zoom aria-label="Enlarge ${esc(cat.title.toLowerCase())} photo">${prefix === 'lb' ? CLOSE : EXPAND}</button>
        ${many ? `<button type="button" class="bag-btn bag-arrow bag-prev" data-step="-1" aria-label="Previous ${esc(cat.title.toLowerCase())} photo">${PREV}</button>
        <button type="button" class="bag-btn bag-arrow bag-next" data-step="1" aria-label="Next ${esc(cat.title.toLowerCase())} photo">${NEXT}</button>` : ''}
        <div class="bag-foot">
          <span class="ba-caption bag-caption"></span>
          ${many ? `<span class="bag-dots" aria-hidden="true">${items.map(() => '<i></i>').join('')}</span>` : ''}
        </div>
      </div>`;
  }
  function frameHtml(cat) {
    const items = cat.items || [];
    const body = items.length ? compareHtml(cat, 'card')
      : `<div class="bag-slot"><span class="bag-slot-ico">${CAMERA}</span><b>${esc(cat.title)}</b><span>Before &amp; after photos coming soon</span></div>`;
    return `<section class="bag-cat" id="bag-${esc(cat.id)}" data-cat="${esc(cat.id)}" aria-labelledby="bag-h-${esc(cat.id)}">
      <header class="bag-head">
        <h3 id="bag-h-${esc(cat.id)}">${esc(cat.title)}</h3>
        <span class="bag-pos" aria-live="polite">${items.length ? `1 / ${items.length}` : 'Coming soon'}</span>
      </header>
      ${body}
    </section>`;
  }
  root.innerHTML = `<div class="ba-cases bag-cases" role="group" aria-label="Jump to a cleaning category">
      ${categories.map((c, i) => `<button class="ba-case" type="button" data-bag-jump="${esc(c.id)}" aria-pressed="${i === 0}">${esc(short(c))}</button>`).join('')}
    </div>
    <div class="bag-grid">${categories.map(frameHtml).join('')}</div>
    <dialog class="bag-lb" id="bag-lb" aria-label="Enlarged before and after photo"></dialog>`;

  /* ---------- compare slider (same behaviour as the original single slider) ---------- */
  function attachCompare(ba) {
    const range = ba.querySelector('input[type="range"]');
    let pointer = null, dragStarted = false, startX = 0, startY = 0;
    const setP = (v) => {
      ba.style.setProperty('--p', `${v}%`);
      range.value = v;
      range.setAttribute('aria-valuetext', `${v}% before, ${100 - v}% after`);
    };
    const fromPointer = (event) => {
      const b = ba.getBoundingClientRect();
      setP(Math.round(Math.min(100, Math.max(0, (event.clientX - b.left) / b.width * 100))));
    };
    ba.addEventListener('pointerdown', (event) => {
      if (event.target.closest('button')) return; // arrows / zoom are buttons, not drags
      if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
      pointer = event.pointerId; dragStarted = event.pointerType === 'mouse';
      startX = event.clientX; startY = event.clientY;
      ba.setPointerCapture(event.pointerId);
      if (dragStarted) fromPointer(event);
    });
    ba.addEventListener('pointermove', (event) => {
      if (pointer !== event.pointerId) return;
      if (!dragStarted) {
        const dx = Math.abs(event.clientX - startX), dy = Math.abs(event.clientY - startY);
        if (dx < 6 && dy < 6) return;
        if (dy >= dx) { pointer = null; return; }
        dragStarted = true;
      }
      if (dragStarted) { event.preventDefault(); fromPointer(event); }
    }, { passive: false });
    ba.addEventListener('pointerup', (event) => {
      if (pointer !== event.pointerId) return;
      if (dragStarted) fromPointer(event);
      pointer = null; dragStarted = false;
    });
    ba.addEventListener('pointercancel', () => { pointer = null; dragStarted = false; });
    range.addEventListener('input', () => setP(range.value));
    ba.setP = setP;
    ba.peek = () => {
      if (reduce) return;
      const t0 = performance.now();
      (function t(n) {
        const k = (n - t0) / 2600;
        if (k >= 1) { setP(50); return; }
        setP(Math.round(50 + 38 * Math.sin(k * Math.PI * 2) * (1 - k * 0.4)));
        requestAnimationFrame(t);
      }(t0));
    };
  }

  /* ---------- show photo pair i of a category inside a frame, with a smooth slide/fade ---------- */
  const state = Object.fromEntries(categories.map((c) => [c.id, 0]));
  const catById = (id) => categories.find((c) => c.id === id);
  const preload = (src) => { if (src) { const im = new Image(); im.decoding = 'async'; im.src = src; } };

  async function show(ba, catId, index, dir = 0) {
    const cat = catById(catId);
    const items = cat.items || [];
    if (!items.length) return;
    const i = (index + items.length) % items.length;
    const item = items[i];
    const layer = ba.querySelector('.bag-layer');
    const [afterImg, beforeImg] = ba.querySelectorAll('.bag-layer img');
    const animate = dir && !reduce;
    if (animate) {
      layer.style.setProperty('--dir', dir);
      layer.classList.remove('is-in');
      layer.classList.add('is-out');
      await new Promise((r) => setTimeout(r, 220));
    }
    afterImg.src = item.after; afterImg.alt = item.afterAlt || `${cat.title} after cleaning`;
    beforeImg.src = item.before; beforeImg.alt = item.beforeAlt || `${cat.title} before cleaning`;
    await Promise.all([afterImg, beforeImg].map((im) => (im.decode ? im.decode().catch(() => {}) : null)));
    const name = item.caption || short(cat);
    ba.querySelector('.bag-caption').textContent = items.length > 1 ? `${name} · ${i + 1} / ${items.length}` : name;
    ba.querySelector('input[type="range"]').setAttribute('aria-label', `Compare ${name.toLowerCase()} before and after cleaning (${cat.title}, photo ${i + 1} of ${items.length})`);
    ba.querySelectorAll('.bag-dots i').forEach((dot, k) => dot.classList.toggle('is-on', k === i));
    ba.setP(50);
    if (animate) {
      layer.classList.remove('is-out');
      layer.classList.add('is-in');
    }
    // neighbours load in the background so the next click is instant
    preload(items[(i + 1) % items.length]?.before); preload(items[(i + 1) % items.length]?.after);
    preload(items[(i - 1 + items.length) % items.length]?.before); preload(items[(i - 1 + items.length) % items.length]?.after);
    return i;
  }

  async function step(catId, dir) {
    const cat = catById(catId);
    const n = (cat.items || []).length;
    if (n < 2) return;
    state[catId] = (state[catId] + dir + n) % n;
    const frame = document.getElementById(`bag-${catId}`);
    frame.querySelector('.bag-pos').textContent = `${state[catId] + 1} / ${n}`;
    const tasks = [show(frame.querySelector('.bag-ba'), catId, state[catId], dir)];
    if (lb.open && lb.dataset.cat === catId) tasks.push(show(lb.querySelector('.bag-ba'), catId, state[catId], dir));
    await Promise.all(tasks);
  }

  // each frame fetches its photos when it comes within about two screens of view, not with the page, so the top of the
  // page loads first on a slow connection (2026-12-05, speed)
  root.querySelectorAll('.bag-cat .bag-ba').forEach((ba) => {
    attachCompare(ba);
    let started = false;
    const start = () => { if (!started) { started = true; show(ba, ba.dataset.cat, state[ba.dataset.cat]); } };
    new IntersectionObserver((entries, o) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      o.disconnect();
      start();
    }, { rootMargin: '200% 0px' }).observe(ba);
  });

  /* ---------- lightbox: the same comparison, larger ---------- */
  const lb = root.querySelector('#bag-lb');
  let lastFocus = null;
  function openLightbox(catId, trigger) {
    if (lb.open) lb.close();
    const cat = catById(catId);
    lb.dataset.cat = catId;
    lb.innerHTML = `<div class="bag-lb-head"><h3>${esc(cat.title)}</h3><button type="button" class="bag-lb-close" data-close aria-label="Close enlarged photo">${CLOSE}</button></div>${compareHtml(cat, 'lb')}`;
    const ba = lb.querySelector('.bag-ba');
    ba.querySelector('[data-zoom]').remove();
    attachCompare(ba);
    lastFocus = trigger || document.activeElement;
    lb.showModal();
    show(ba, catId, state[catId]).then(() => {
      const im = ba.querySelector('.bag-after img');
      if (im.naturalWidth) ba.style.setProperty('--ar', `${im.naturalWidth} / ${im.naturalHeight}`);
    });
    lb.querySelector('[data-close]').focus();
  }
  lb.addEventListener('close', () => { lb.innerHTML = ''; lastFocus?.focus?.(); });
  lb.addEventListener('click', (event) => {
    if (event.target === lb || event.target.closest('[data-close]')) lb.close();
  });

  /* ---------- clicks: arrows step within the category, expand opens the viewer ---------- */
  root.addEventListener('click', (event) => {
    const stepBtn = event.target.closest('[data-step]');
    if (stepBtn) {
      const catId = stepBtn.closest('.bag-ba').dataset.cat;
      step(catId, Number(stepBtn.dataset.step));
      return;
    }
    const zoom = event.target.closest('[data-zoom]');
    if (zoom) openLightbox(zoom.closest('.bag-ba').dataset.cat, zoom);
  });
  // in the viewer, keyboard left/right (outside the slider) also changes photo
  lb.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); lb.close(); return; }
    if (event.target.matches('input[type="range"]')) return;
    if (event.key === 'ArrowRight') { event.preventDefault(); step(lb.dataset.cat, 1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); step(lb.dataset.cat, -1); }
  });

  /* ---------- first view of each frame: the divider gives a small peek ---------- */
  root.querySelectorAll('.bag-cat .bag-ba').forEach((ba) => {
    new IntersectionObserver((entries, o) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      o.disconnect();
      ba.peek();
    }), { threshold: 0.5 }).observe(ba);
  });

  /* ---------- category buttons jump to their frame; the active one follows the scroll ---------- */
  const jumps = [...root.querySelectorAll('[data-bag-jump]')];
  const setActive = (id) => jumps.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.bagJump === id)));
  jumps.forEach((b) => b.addEventListener('click', () => {
    setActive(b.dataset.bagJump);
    const frame = document.getElementById(`bag-${b.dataset.bagJump}`);
    frame?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    frame?.classList.remove('is-flash'); void frame?.offsetWidth; frame?.classList.add('is-flash');
  }));
  const watcher = new IntersectionObserver((entries) => {
    const seen = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
    if (seen) setActive(seen.target.dataset.cat);
  }, { rootMargin: '-40% 0px -50% 0px' });
  root.querySelectorAll('.bag-cat').forEach((f) => watcher.observe(f));
}());
