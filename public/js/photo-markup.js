/* Cleanse Cleaning photo markup: the one annotation engine used by the booking wizard (reference photos)
 * and the live booking pages (feedback on the cleaner's photos).
 *
 *   CleanseMarkup.layer(photo, marks)   SVG + numbered badges for a photo's marks (HTML string)
 *   CleanseMarkup.editor(host, opts)    interactive editor: Mark Area, Draw, Highlight, Arrow, comments, zoom
 *   CleanseMarkup.sheet(title)          full-screen panel (phones) / large dialog (desktop)
 *   CleanseMarkup.clean(marks)          marks ready to send to the server
 *
 * The photo itself is never changed. Marks are data: every coordinate is a fraction (0..1) of the photo's width
 * or height, drawn in an SVG layer whose viewBox has the photo's proportions, so marks stay on the same spot
 * at any size, zoom level or device.
 */
(function () {
  'use strict';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rid = () => Math.random().toString(36).slice(2, 10);
  const VBW = 1000;
  const MAX_MARKS = 12;
  const KIND = { ellipse: 'Marked area', path: 'Highlight', pen: 'Drawing', arrow: 'Arrow' };

  /* ---------- drawing the marks ---------- */
  const vbh = (photo) => Math.round(VBW * ((photo?.height && photo?.width) ? photo.height / photo.width : 0.75));
  const pts = (list, H) => (list || []).map(([x, y]) => `${(x * VBW).toFixed(1)},${(y * H).toFixed(1)}`).join(' ');
  function markSvg(m, H) {
    if (m.shape === 'ellipse') {
      const a = `cx="${m.cx * VBW}" cy="${m.cy * H}" rx="${m.rx * VBW}" ry="${m.ry * H}"`;
      return `<g class="pm-mk"><ellipse ${a} class="pm-halo"/><ellipse ${a} class="pm-line pm-fill"/></g>`;
    }
    if (m.shape === 'pen') {
      const p = pts(m.points, H);
      return `<g class="pm-mk"><polyline points="${p}" class="pm-halo pm-round"/><polyline points="${p}" class="pm-line pm-round"/></g>`;
    }
    if (m.shape === 'arrow') {
      const x1 = m.x1 * VBW; const y1 = m.y1 * H; const x2 = m.x2 * VBW; const y2 = m.y2 * H;
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const ux = (x2 - x1) / len; const uy = (y2 - y1) / len;
      const head = Math.min(46, Math.max(22, len * 0.35));
      const bx = x2 - ux * head; const by = y2 - uy * head;
      const w = head * 0.55;
      const poly = `${x2.toFixed(1)},${y2.toFixed(1)} ${(bx - uy * w).toFixed(1)},${(by + ux * w).toFixed(1)} ${(bx + uy * w).toFixed(1)},${(by - ux * w).toFixed(1)}`;
      const line = `x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${(bx + ux * 2).toFixed(1)}" y2="${(by + uy * 2).toFixed(1)}"`;
      return `<g class="pm-mk"><line ${line} class="pm-halo pm-round"/><polygon points="${poly}" class="pm-head-halo"/><line ${line} class="pm-line pm-round"/><polygon points="${poly}" class="pm-head"/></g>`;
    }
    // highlight: see-through fill with a solid outline (a ring masked out of a wider stroke), visible on dark and light surfaces
    const p = pts(m.points, H);
    const w = (m.width || 0.045) * VBW;
    const mid = `pmm${rid()}`;
    return `<g class="pm-mk pm-hl"><mask id="${mid}" maskUnits="userSpaceOnUse" x="-50" y="-50" width="${VBW + 100}" height="${H + 100}"><rect x="-50" y="-50" width="${VBW + 100}" height="${H + 100}" fill="#fff"/><polyline points="${p}" stroke="#000" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/></mask>
      <polyline class="pm-hl-edge" points="${p}" stroke-width="${w + 7}" mask="url(#${mid})"/><polyline class="pm-hl-fill" points="${p}" stroke-width="${w}"/></g>`;
  }
  function badgeAt(m) {
    let x; let y;
    if (m.shape === 'ellipse') { x = m.cx + m.rx * 0.72; y = m.cy - m.ry * 0.72; }
    else if (m.shape === 'arrow') { x = m.x1; y = m.y1; }
    else { [x, y] = m.points?.[0] || [0.5, 0.5]; }
    return [Math.min(0.97, Math.max(0.03, x)), Math.min(0.97, Math.max(0.03, y))];
  }
  function layer(photo, marks) {
    const H = vbh(photo);
    const list = marks || [];
    const svg = `<svg class="pm-ov" viewBox="0 0 ${VBW} ${H}" preserveAspectRatio="none" aria-hidden="true">${list.map((m) => markSvg(m, H)).join('')}</svg>`;
    return svg + list.map((m, i) => { const [x, y] = badgeAt(m); return `<span class="pm-badge" style="left:${x * 100}%;top:${y * 100}%" aria-hidden="true">${i + 1}</span>`; }).join('');
  }
  const kindLabel = (m) => KIND[m.shape] || 'Mark';
  function clean(marks) {
    return (marks || []).map((m) => {
      const comment = String(m.comment || '').trim();
      if (m.shape === 'ellipse') return { shape: 'ellipse', cx: m.cx, cy: m.cy, rx: m.rx, ry: m.ry, comment };
      if (m.shape === 'arrow') return { shape: 'arrow', x1: m.x1, y1: m.y1, x2: m.x2, y2: m.y2, comment };
      if (m.shape === 'pen') return { shape: 'pen', points: m.points, comment };
      return { shape: 'path', points: m.points, width: m.width || 0.045, comment };
    });
  }

  /* ---------- icons ---------- */
  const ic = (d) => `<svg viewBox="0 0 24 24" class="pm-i" aria-hidden="true">${d}</svg>`;
  const ICON = {
    circle: ic('<ellipse cx="12" cy="12" rx="9" ry="7"/>'),
    pen: ic('<path d="M4 20c2-1 3-4 6-5s4 1 6-2 2-6 4-8"/>'),
    highlight: ic('<path d="m14 4 6 6-9 9H5v-6z"/><path d="M4 21h16"/>'),
    arrow: ic('<path d="M5 19 19 5M10 5h9v9"/>'),
    pan: ic('<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>'),
    undo: ic('<path d="M9 7 4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12"/>'),
    zin: ic('<circle cx="11" cy="11" r="7"/><path d="M11 8v6M8 11h6M16 16l5 5"/>'),
    zout: ic('<circle cx="11" cy="11" r="7"/><path d="M8 11h6M16 16l5 5"/>'),
    full: ic('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  };
  const TOOLS = [
    { id: 'circle', label: 'Mark Area', hint: 'Drag on the photo to circle an area, or tap a spot to drop a circle.' },
    { id: 'pen', label: 'Draw', hint: 'Draw freely on the photo with your finger or mouse.' },
    { id: 'highlight', label: 'Highlight', hint: 'Paint over a surface or object to highlight it.' },
    { id: 'arrow', label: 'Arrow', hint: 'Drag from where the arrow starts to the spot it should point at. A tap adds a short arrow.' },
  ];

  /* ---------- editor ---------- */
  function editor(host, opts) {
    const o = {
      submitLabel: 'Save', busyLabel: 'Saving…', noteLabel: 'Instructions for this photo', notePlaceholder: '',
      requireMark: false, requireComment: false, cancelLabel: 'Cancel', ...opts,
    };
    const copy = (list) => (list || []).map((m) => ({ ...m, points: m.points ? m.points.map((p) => [...p]) : undefined }));
    const st = {
      tool: 'circle', marks: copy(o.marks), zoom: 1, busy: false,
      dims: { width: o.photo?.width || null, height: o.photo?.height || null },
    };
    st.open = new Set(st.marks.map((m, i) => (m.comment ? i : -1)).filter((i) => i >= 0));
    const uidHint = `pm-hint-${rid()}`;
    const ar = () => (st.dims.width && st.dims.height ? `${st.dims.width}/${st.dims.height}` : '4/3');
    host.innerHTML = `<div class="pm-editor">
      <div class="pm-tools" role="toolbar" aria-label="Markup tools">
        ${TOOLS.map((t) => `<button type="button" class="pm-tool" data-tool="${t.id}" aria-pressed="${t.id === st.tool}">${ICON[t.id]}<span>${t.label}</span></button>`).join('')}
        <button type="button" class="pm-tool" data-tool="pan" aria-pressed="false" hidden>${ICON.pan}<span>Move</span></button>
        <span class="pm-sep" aria-hidden="true"></span>
        <button type="button" class="pm-tool pm-plain" data-act="undo" aria-label="Undo last mark">${ICON.undo}<span>Undo</span></button>
        <button type="button" class="pm-tool pm-plain" data-act="clear">Clear</button>
        <span class="pm-zoom" role="group" aria-label="Zoom">
          <button type="button" class="pm-tool pm-plain pm-sq" data-zoom="-1" aria-label="Zoom out">${ICON.zout}</button>
          <output class="pm-zoom-val" aria-live="polite">100%</output>
          <button type="button" class="pm-tool pm-plain pm-sq" data-zoom="1" aria-label="Zoom in">${ICON.zin}</button>
          ${document.fullscreenEnabled ? `<button type="button" class="pm-tool pm-plain pm-sq" data-act="full" aria-label="Full screen">${ICON.full}</button>` : ''}
        </span>
      </div>
      <p class="pm-hint" id="${uidHint}">${TOOLS[0].hint}</p>
      <div class="pm-scroll">
        <div class="pm-stage pm-draw is-loading" tabindex="0" role="application" aria-label="Photo. Draw on it to mark an area. Press Enter to add a circle in the middle." aria-describedby="${uidHint}" style="--ar:${ar()}">
          <img alt="${esc(o.alt || 'Photo')}" draggable="false" decoding="async"><div class="pm-layer"></div><span class="pm-spin" aria-hidden="true"></span>
        </div>
      </div>
      <ol class="pm-list" aria-label="Your marks"></ol>
      ${o.rooms ? `<label class="pm-field"><span>Room</span><select class="pm-input" data-room>${o.rooms.map((r) => `<option value="${esc(r.id)}"${r.id === o.room ? ' selected' : ''}>${esc(r.label)}</option>`).join('')}</select></label>` : ''}
      ${o.noteLabel === null ? '' : `<label class="pm-field"><span>${esc(o.noteLabel)} <small>(optional)</small></span>
        <textarea class="pm-input pm-textarea" data-note rows="2" maxlength="1000" placeholder="${esc(o.notePlaceholder)}"></textarea></label>`}
      <p class="pm-error" role="alert"></p>
      <div class="pm-actions">
        ${o.onDelete ? `<button type="button" class="pm-btn pm-btn-danger" data-act="delete">${esc(o.deleteLabel || 'Delete photo')}</button>` : ''}
        <span class="pm-grow"></span>
        ${o.onCancel ? `<button type="button" class="pm-btn pm-btn-ghost" data-act="cancel">${esc(o.cancelLabel)}</button>` : ''}
        <button type="button" class="pm-btn pm-btn-primary" data-act="submit">${esc(o.submitLabel)}</button>
      </div>
    </div>`;
    const ed = host.querySelector('.pm-editor');
    const stage = ed.querySelector('.pm-stage');
    const scroller = ed.querySelector('.pm-scroll');
    const img = stage.querySelector('img');
    const live = stage.querySelector('.pm-layer');
    const list = ed.querySelector('.pm-list');
    const note = ed.querySelector('[data-note]');
    const roomSel = ed.querySelector('[data-room]');
    const err = ed.querySelector('.pm-error');
    if (note) note.value = o.note || '';

    Promise.resolve(typeof o.image === 'function' ? o.image() : o.image).then((src) => {
      img.onload = () => {
        stage.classList.remove('is-loading');
        if (!st.dims.width && img.naturalWidth) { st.dims = { width: img.naturalWidth, height: img.naturalHeight }; stage.style.setProperty('--ar', ar()); paint(); }
      };
      img.onerror = () => { stage.classList.remove('is-loading'); err.textContent = 'This photo could not be shown. Check your connection and try again.'; };
      img.src = src;
    }).catch((e) => { stage.classList.remove('is-loading'); err.textContent = e?.message || 'This photo could not be loaded.'; });

    const state = () => ({ marks: st.marks, note: note ? note.value : '', room: roomSel ? roomSel.value : o.room });
    const changed = () => o.onChange?.(state());
    function paint(preview) { live.innerHTML = layer(st.dims, preview ? [...st.marks, preview] : st.marks); }
    function renderList() {
      list.innerHTML = st.marks.map((m, i) => `<li class="pm-row">
        <span class="pm-num" aria-hidden="true">${i + 1}</span>
        <div class="pm-row-body">
          <div class="pm-row-head"><b>${kindLabel(m)} ${i + 1}</b>
            <button type="button" class="pm-link" data-remove="${i}" aria-label="Remove ${kindLabel(m).toLowerCase()} ${i + 1}">Remove</button></div>
          ${st.open.has(i) || m.comment
            ? `<textarea class="pm-input pm-textarea" data-comment="${i}" rows="2" maxlength="500" aria-label="Comment for mark ${i + 1}" placeholder="${esc(o.commentPlaceholder || 'What should the cleaner know about this spot?')}">${esc(m.comment || '')}</textarea>`
            : `<button type="button" class="pm-btn pm-btn-soft pm-btn-sm" data-addcomment="${i}">+ Add Comment</button>`}
        </div></li>`).join('');
      ed.querySelector('[data-act="undo"]').disabled = !st.marks.length;
      ed.querySelector('[data-act="clear"]').disabled = !st.marks.length;
    }
    function addMark(mark) {
      if (st.marks.length >= MAX_MARKS) { err.textContent = `You can add up to ${MAX_MARKS} marks on one photo.`; paint(); return; }
      st.marks.push(mark);
      err.textContent = '';
      paint(); renderList(); changed();
    }
    function setZoom(z) {
      st.zoom = Math.min(4, Math.max(1, z));
      stage.style.setProperty('--zoom', st.zoom);
      stage.classList.toggle('is-zoomed', st.zoom > 1);
      ed.querySelector('.pm-zoom-val').textContent = `${Math.round(st.zoom * 100)}%`;
      const pan = ed.querySelector('[data-tool="pan"]');
      pan.hidden = st.zoom <= 1;
      if (st.zoom <= 1 && st.tool === 'pan') setTool('circle'); else showHint();
    }
    function showHint() {
      ed.querySelector('.pm-hint').textContent = st.tool === 'pan' ? 'Drag to move around the zoomed photo.'
        : TOOLS.find((t) => t.id === st.tool).hint + (st.zoom > 1 ? ' Use Move to look around.' : '');
    }
    function setTool(id) {
      st.tool = id;
      ed.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === id)));
      stage.dataset.tool = id;
      showHint();
    }
    stage.dataset.tool = st.tool;

    /* drawing with finger, pen or mouse */
    function point(e) {
      const r = stage.getBoundingClientRect();
      return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
    }
    const aspect = () => (st.dims.width && st.dims.height ? st.dims.width / st.dims.height : 4 / 3);
    const thin = (list2, max = 100) => {
      if (list2.length <= max) return list2;
      const step = list2.length / max;
      return Array.from({ length: max }, (_, i) => list2[Math.floor(i * step)]).concat([list2[list2.length - 1]]);
    };
    let drag = null;
    stage.addEventListener('pointerdown', (e) => {
      if (st.tool === 'pan' || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (drag) return; // a second finger does not start another mark
      e.preventDefault();
      stage.setPointerCapture(e.pointerId);
      const p = point(e);
      drag = { id: e.pointerId, start: p, last: p, points: [p] };
    });
    stage.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      e.preventDefault();
      const p = point(e);
      drag.last = p;
      const [x0, y0] = drag.start;
      if (st.tool === 'circle') paint({ shape: 'ellipse', cx: (x0 + p[0]) / 2, cy: (y0 + p[1]) / 2, rx: Math.max(0.006, Math.abs(p[0] - x0) / 2), ry: Math.max(0.006, Math.abs(p[1] - y0) / 2) });
      else if (st.tool === 'arrow') paint({ shape: 'arrow', x1: x0, y1: y0, x2: p[0], y2: p[1] });
      else {
        const q = drag.points[drag.points.length - 1];
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) > (st.tool === 'pen' ? 0.004 : 0.006) / st.zoom) drag.points.push(p);
        paint(st.tool === 'pen' ? { shape: 'pen', points: drag.points } : { shape: 'path', points: drag.points, width: 0.045 });
      }
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      if (e.type === 'pointercancel') { paint(); return; }
      const [x0, y0] = d.start;
      const [x1, y1] = d.last;
      const small = Math.abs(x1 - x0) < 0.03 && Math.abs(y1 - y0) < 0.03;
      if (st.tool === 'circle') {
        const r = 0.08 / Math.sqrt(st.zoom);
        addMark(small
          ? { shape: 'ellipse', cx: x0, cy: y0, rx: r, ry: Math.min(0.5, r * aspect()) }
          : { shape: 'ellipse', cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, rx: Math.max(0.01, Math.abs(x1 - x0) / 2), ry: Math.max(0.01, Math.abs(y1 - y0) / 2) });
      } else if (st.tool === 'arrow') {
        if (small) {
          const dx = 0.14 / st.zoom; const dy = 0.14 * aspect() / st.zoom;
          addMark({ shape: 'arrow', x1: Math.min(1, Math.max(0, x0 + (x0 > 0.5 ? -dx : dx))), y1: Math.min(1, Math.max(0, y0 + (y0 > 0.5 ? -dy : dy))), x2: x0, y2: y0 });
        } else addMark({ shape: 'arrow', x1: x0, y1: y0, x2: x1, y2: y1 });
      } else {
        const list2 = d.points.length > 1 ? d.points : [d.start, [Math.min(1, x0 + 0.02), y0]];
        addMark(st.tool === 'pen' ? { shape: 'pen', points: thin(list2) } : { shape: 'path', points: thin(list2), width: 0.045 });
      }
    };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    stage.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      addMark({ shape: 'ellipse', cx: 0.5, cy: 0.5, rx: 0.12, ry: Math.min(0.5, 0.12 * aspect()) });
    });
    // ctrl + wheel / trackpad pinch zooms the photo, not the page
    scroller.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoom(st.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
    }, { passive: false });

    ed.addEventListener('input', (e) => {
      const i = e.target.dataset.comment;
      if (i !== undefined && st.marks[Number(i)]) st.marks[Number(i)].comment = e.target.value;
      changed();
    });
    ed.addEventListener('change', (e) => { if (e.target === roomSel) changed(); });
    ed.addEventListener('click', async (e) => {
      const t = e.target.closest('button');
      if (!t || t.disabled) return;
      if (t.dataset.tool) { setTool(t.dataset.tool); return; }
      if (t.dataset.zoom) {
        setZoom(st.zoom + Number(t.dataset.zoom) * 0.5);
        return;
      }
      if (t.dataset.addcomment !== undefined) {
        st.open.add(Number(t.dataset.addcomment));
        renderList();
        list.querySelector(`[data-comment="${t.dataset.addcomment}"]`)?.focus();
        return;
      }
      if (t.dataset.remove !== undefined) {
        const i = Number(t.dataset.remove);
        st.marks.splice(i, 1);
        st.open = new Set([...st.open].filter((n) => n !== i).map((n) => (n > i ? n - 1 : n)));
        paint(); renderList(); changed();
        return;
      }
      const act = t.dataset.act;
      if (act === 'undo') { st.marks.pop(); st.open.delete(st.marks.length); paint(); renderList(); changed(); }
      if (act === 'clear') { if (st.marks.length > 2 && !confirm('Remove all marks from this photo?')) return; st.marks = []; st.open.clear(); paint(); renderList(); changed(); }
      if (act === 'full') { try { if (document.fullscreenElement) await document.exitFullscreen(); else await scroller.requestFullscreen(); } catch { /* not allowed */ } }
      if (act === 'cancel') o.onCancel?.();
      if (act === 'delete') {
        if (!confirm(o.deleteConfirm || 'Delete this photo and its marks?')) return;
        await run(t, () => o.onDelete(), 'Deleting…');
      }
      if (act === 'submit') submit(t);
    });
    async function run(btn, fn, busyText) {
      if (st.busy) return;
      st.busy = true;
      err.textContent = '';
      const label = btn.textContent;
      btn.disabled = true;
      btn.textContent = busyText;
      try { await fn(); } catch (error) {
        err.textContent = error?.message || 'Something went wrong. Please try again.';
        btn.textContent = o.retryLabel || 'Try again';
        btn.disabled = false;
        st.busy = false;
        return;
      }
      st.busy = false;
      if (btn.isConnected) { btn.disabled = false; btn.textContent = label; }
    }
    function submit(btn) {
      err.textContent = '';
      if (o.requireMark && !st.marks.length) { err.textContent = 'Use Mark Area, Draw, Highlight or Arrow to show the spot first.'; stage.focus(); return; }
      const s = state();
      if (o.requireComment && !String(s.note || '').trim() && !st.marks.some((m) => String(m.comment || '').trim())) {
        err.textContent = 'Add a comment so your cleaner knows what to do.';
        if (st.marks.length) { st.open.add(0); renderList(); list.querySelector('[data-comment="0"]')?.focus(); } else note?.focus();
        return;
      }
      run(btn, () => o.onSubmit?.({ marks: clean(st.marks), note: String(s.note || '').trim(), room: s.room, width: st.dims.width, height: st.dims.height }), o.busyLabel);
    }
    document.addEventListener('fullscreenchange', () => scroller.classList.toggle('is-full', document.fullscreenElement === scroller));
    paint();
    renderList();
    setZoom(1);
    showHint();
    return { get state() { return state(); }, focus() { stage.focus({ preventScroll: true }); } };
  }

  /* ---------- full-screen panel (used by the booking wizard) ---------- */
  function sheet(title, { onClose } = {}) {
    const back = document.activeElement;
    const wrap = document.createElement('div');
    const id = `pm-s-${rid()}`;
    wrap.className = 'pm-sheet';
    wrap.innerHTML = `<div class="pm-sheet-card" role="dialog" aria-modal="true" aria-labelledby="${id}">
      <header class="pm-sheet-head"><h2 id="${id}" tabindex="-1"></h2><button type="button" class="pm-x" data-close aria-label="Close">×</button></header>
      <div class="pm-sheet-body"></div></div>`;
    document.body.append(wrap);
    document.documentElement.classList.add('pm-locked');
    const s = {
      el: wrap, body: wrap.querySelector('.pm-sheet-body'),
      title(t) { wrap.querySelector('h2').textContent = t; },
      close() {
        if (!wrap.isConnected) return;
        wrap.remove();
        document.removeEventListener('keydown', onKey, true);
        if (!document.querySelector('.pm-sheet')) document.documentElement.classList.remove('pm-locked');
        onClose?.();
        back?.focus?.({ preventScroll: true });
      },
    };
    const onKey = (e) => { if (e.key === 'Escape' && document.querySelector('.pm-sheet:last-of-type') === wrap) { e.stopPropagation(); s.close(); } };
    document.addEventListener('keydown', onKey, true);
    wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) s.close(); });
    s.title(title);
    wrap.querySelector('h2').focus({ preventScroll: true });
    return s;
  }

  window.CleanseMarkup = { layer, editor, sheet, clean, kindLabel, KIND, VBW, MAX_MARKS };
}());
