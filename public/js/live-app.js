/* Cleanse Cleaning live booking pages.
 *   <body data-role="customer">  /my-booking.html   the customer's booking page
 *   <body data-role="cleaner">   /crew.html         the cleaner's jobs
 *   <body data-role="admin">     /admin.html        assign cleaners, send links, see every job
 * Engine: live-core.js + photo-markup.js. Server: src/live.js. Rooms: room-plan.js (via the server).
 *
 * Two photo systems on one booking, both filed room by room (Kitchen, Bedroom 1, Bedroom 2, ...):
 *   reference photos   taken by the customer to show what needs attention (marks + instructions)
 *   job photos         Before / After photos taken by the cleaner; the customer can mark them to ask for more work
 */
(function () {
  'use strict';
  const L = window.CleanseLive;
  const M = window.CleanseMarkup;
  const esc = L.esc;
  const role = document.body.dataset.role;
  const team = role !== 'customer';
  const main = document.getElementById('lv-main');
  const STEPS = ['submitted', 'viewed', 'in_progress', 'completed'];
  const STATUS = { submitted: 'Feedback Submitted', viewed: 'Viewed by Cleaner', in_progress: 'Being Addressed', completed: 'Resolved' };
  const PHASE = { before: 'Before Cleaning', after: 'After Cleaning', update: 'Updated photo' };
  let current = null; // { ref, data }
  let liveState = 'connecting';
  let stream = null;

  const enc = encodeURIComponent;
  const $ = (sel, root = document) => root.querySelector(sel);
  const debounce = (fn, ms) => { let t = 0; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const store = {
    get(k, fb) { try { const v = localStorage.getItem(k); return v === null ? fb : JSON.parse(v); } catch { return fb; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* storage blocked */ } },
  };
  const icon = (d) => `<svg viewBox="0 0 24 24" class="lv-i" aria-hidden="true">${d}</svg>`;
  const I = {
    camera: icon('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    images: icon('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 8"/>'),
    back: icon('<path d="m15 18-6-6 6-6"/>'),
    pin: icon('<path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>'),
    cal: icon('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
    person: icon('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
    bell: icon('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
    check: icon('<path d="m5 12 5 5 9-10"/>'),
    chat: icon('<path d="M4 5h16v11H9l-5 4z"/>'),
    mark: icon('<ellipse cx="12" cy="12" rx="9" ry="7"/>'),
    compare: icon('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 3v18"/>'),
    link: icon('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
    note: icon('<path d="M5 4h14v12l-4 4H5z"/><path d="M9 9h6M9 13h4"/>'),
    plus: icon('<path d="M12 5v14M5 12h14"/>'),
  };

  /* ---------- modal dialogs (Esc, backdrop and the phone's back button close them) ---------- */
  const modals = [];
  let ignorePop = 0;
  function openModal(title, { cls = '' } = {}) {
    const back = document.activeElement;
    const wrap = document.createElement('div');
    const id = `lv-m-${L.uid().slice(0, 8)}`;
    wrap.className = `lv-modal ${cls}`;
    wrap.innerHTML = `<div class="lv-modal-card" role="dialog" aria-modal="true" aria-labelledby="${id}">
      <header class="lv-modal-head"><h2 id="${id}" tabindex="-1"></h2><button type="button" class="lv-icon-btn" data-close aria-label="Close">×</button></header>
      <div class="lv-modal-body"></div></div>`;
    document.body.append(wrap);
    document.body.classList.add('lv-locked');
    const m = {
      el: wrap, body: $('.lv-modal-body', wrap), refresh: null, onClose: null,
      title(t) { $('h2', wrap).textContent = t; },
      close(fromPop) {
        const at = modals.indexOf(m);
        if (at < 0) return;
        modals.splice(at, 1);
        wrap.remove();
        if (!modals.length) document.body.classList.remove('lv-locked');
        m.onClose?.();
        if (!fromPop && history.state?.lvModal) { ignorePop += 1; history.back(); }
        back?.focus?.({ preventScroll: true });
      },
    };
    m.title(title);
    wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) m.close(); });
    modals.push(m);
    history.pushState({ lvModal: modals.length }, '');
    $('h2', wrap).focus({ preventScroll: true });
    return m;
  }
  window.addEventListener('popstate', () => {
    if (ignorePop) { ignorePop -= 1; return; }
    modals[modals.length - 1]?.close(true);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modals.length && !document.fullscreenElement) modals[modals.length - 1].close(); });

  /* ---------- rooms ---------- */
  // The booking's rooms (from the server), plus any older area a photo was filed under.
  function roomList(d = current?.data) {
    const list = (d?.rooms || []).map((r) => ({ ...r }));
    const known = new Set(list.map((r) => r.id));
    for (const p of d?.photos || []) if (!known.has(p.area)) { list.push({ id: p.area, label: p.areaLabel }); known.add(p.area); }
    return list;
  }
  function roomGroups(d = current?.data) {
    const groups = new Map(roomList(d).map((r) => [r.id, { id: r.id, label: r.label, before: [], after: [] }]));
    for (const p of d?.photos || []) groups.get(p.area)?.[p.phase === 'before' ? 'before' : 'after'].push(p);
    return groups;
  }
  const photoOrder = () => [...roomGroups().values()].flatMap((g) => [...g.before, ...g.after]);

  /* ---------- shared pieces ---------- */
  const photosById = () => new Map((current?.data.photos || []).map((p) => [p.id, p]));
  const cleanerName = () => current?.data.booking.cleaner?.name || 'your cleaner';
  function stepper(f) {
    const at = STEPS.indexOf(f.status);
    const times = { submitted: f.createdAt, viewed: f.viewedAt, in_progress: f.startedAt, completed: f.completedAt };
    return `<ol class="lv-steps" aria-label="Request status">${STEPS.map((s, i) => `<li class="${i < at ? 'is-done' : i === at ? 'is-now' : ''}"${i === at ? ' aria-current="step"' : ''}>
      <span class="lv-step-dot" aria-hidden="true">${i <= at ? I.check : ''}</span><span class="lv-step-label">${STATUS[s]}</span>
      <span class="lv-step-time">${times[s] ? L.time(times[s]) : ''}</span></li>`).join('')}</ol>`;
  }
  const chip = (status) => `<span class="lv-chip lv-chip-${status}">${STATUS[status] || status}</span>`;
  function liveBar() {
    const text = { live: 'Live', connecting: 'Connecting…', reconnecting: 'Reconnecting…', offline: 'Offline: updates will resume when you reconnect', denied: 'Link no longer valid' }[liveState] || '';
    const alertBtn = L.alerts.permission === 'default'
      ? `<button type="button" class="lv-btn lv-btn-soft lv-btn-sm" data-act="alerts">${I.bell}Turn on alerts</button>`
      : L.alerts.permission === 'granted' ? '<span class="lv-muted lv-small">Alerts on</span>' : '';
    return `<div class="lv-livebar"><span class="lv-live is-${liveState}"><span class="lv-dot" aria-hidden="true"></span>${esc(text)}</span>${alertBtn}</div>`;
  }
  function setLive(s) {
    liveState = s;
    document.querySelectorAll('.lv-livebar').forEach((el) => { el.outerHTML = liveBar(); });
  }
  function eventText(e) {
    const who = e.actor?.name || '';
    switch (e.type) {
      case 'photo.added': return e.feedbackId ? `${who} uploaded an updated photo · ${e.areaLabel || ''}` : `${who} added a ${PHASE[e.phase]?.toLowerCase() || ''} photo · ${e.areaLabel || ''}`;
      case 'photo.removed': return `${who} removed a photo`;
      case 'reference.added': return `${who} added a reference photo · ${e.roomLabel || ''}`;
      case 'reference.updated': return `${who} updated marks and instructions · ${e.roomLabel || ''}`;
      case 'reference.removed': return `${who} deleted a reference photo${e.roomLabel ? ` · ${e.roomLabel}` : ''}`;
      case 'feedback.submitted': return `${who} sent feedback on a ${e.areaLabel || ''} photo`;
      case 'feedback.status': return `${STATUS[e.status] || e.status}${e.status === 'viewed' ? '' : ` · ${who}`}`;
      case 'feedback.message': return `${who}: “${e.text}”`;
      case 'job.started': return `${who} started the cleaning`;
      case 'job.finished': return `${who} finished the cleaning`;
      case 'job.assigned': return e.cleaner ? `${e.cleaner} assigned as your cleaner` : 'Cleaner unassigned';
      default: return e.type;
    }
  }
  function activity(history) {
    if (!history?.length) return '';
    return `<section class="lv-card"><h2 class="lv-h">Activity</h2><ol class="lv-activity">${history.slice(0, 40).map((e) => `<li><time datetime="${esc(e.at)}">${esc(L.dateTime(e.at))}</time><span>${esc(eventText(e))}</span></li>`).join('')}</ol></section>`;
  }
  function feedbackCard(f, photos) {
    const p = photos.get(f.photoId);
    const fresh = team && f.status === 'submitted';
    const text = f.comment || f.marks.find((m) => m.comment)?.comment || '';
    return `<button type="button" class="lv-fb-card${fresh ? ' is-new' : ''}" data-open-fb="${esc(f.id)}">
      <span class="lv-fb-thumb pm-small">${p ? L.stage(p, f.marks, { alt: `${p.areaLabel} photo with markup` }) : ''}</span>
      <span class="lv-fb-info">
        <span class="lv-fb-top">${fresh ? '<span class="lv-new">New</span>' : ''}${chip(f.status)}</span>
        <b>${esc(p?.areaLabel || 'Photo')}${p ? ` · ${esc(p.phase === 'before' ? 'Before' : 'After')} photo` : ''} · ${plural(f.marks.length, 'mark')}</b>
        <span class="lv-fb-text">${esc(text)}</span>
        <span class="lv-small lv-muted">Sent ${esc(L.dateTime(f.createdAt))}${f.messages.length ? ` · ${plural(f.messages.length, 'message')}` : ''}</span>
      </span></button>`;
  }
  function requestsSection(data) {
    const photos = photosById();
    const list = [...data.feedback].sort((a, b) => (a.status === 'completed') - (b.status === 'completed') || b.createdAt.localeCompare(a.createdAt));
    const open = list.filter((f) => f.status !== 'completed').length;
    const heading = role === 'customer' ? 'Your feedback' : 'Customer requests';
    if (!list.length) {
      return `<section class="lv-card" id="lv-requests"><h2 class="lv-h">${heading}</h2><p class="lv-muted">${role === 'customer'
        ? 'Open any Before or After photo below and tap <b>Mark Area</b> to circle a spot and tell your cleaner what needs attention.'
        : 'No requests yet. When the customer marks a photo, it appears here instantly.'}</p></section>`;
    }
    return `<section class="lv-card" id="lv-requests"><h2 class="lv-h">${heading} ${open ? `<span class="lv-count">${open} open</span>` : ''}</h2>
      <div class="lv-fb-list">${list.map((f) => feedbackCard(f, photos)).join('')}</div></section>`;
  }

  /* ---------- cleaner's Before & After gallery, room by room ---------- */
  const roomTab = new Map(); // room id -> 'before' | 'after'
  let roomFilter = 'all';
  function photosSection(data) {
    const fbCount = new Map();
    for (const f of data.feedback) fbCount.set(f.photoId, (fbCount.get(f.photoId) || 0) + 1);
    const groups = [...roomGroups(data).values()];
    const filled = groups.filter((g) => g.before.length + g.after.length);
    if (roomFilter !== 'all' && !filled.some((g) => g.id === roomFilter)) roomFilter = 'all';
    // the team sees every room (so a missing room stands out); the customer sees the rooms that have photos
    const shown = (team ? groups : filled).filter((g) => roomFilter === 'all' || g.id === roomFilter);
    const tile = (p) => `<button type="button" class="lv-tile-btn" data-open-photo="${esc(p.id)}" aria-label="Open ${esc(p.areaLabel)} ${esc(PHASE[p.phase])} photo from ${esc(L.time(p.createdAt))}">
      <span class="lv-tile" data-photo="${esc(p.id)}" data-alt=""><span class="lv-spin" aria-hidden="true"></span></span>
      ${p.phase === 'update' ? '<span class="lv-tile-tag">Updated</span>' : ''}${fbCount.get(p.id) ? `<span class="lv-tile-fb" title="Feedback on this photo">${fbCount.get(p.id)}</span>` : ''}
      <span class="lv-tile-time">${esc(L.time(p.createdAt))}</span></button>`;
    const block = (g) => {
      const tab = roomTab.get(g.id) || (g.after.length ? 'after' : 'before');
      const list = tab === 'after' ? g.after : g.before;
      const add = team ? `<span class="lv-room-add">
          <label class="lv-btn lv-btn-soft lv-btn-sm lv-file">${I.plus}Before<input type="file" accept="image/*" multiple data-room-files="${esc(g.id)}" data-room-phase="before" hidden></label>
          <label class="lv-btn lv-btn-soft lv-btn-sm lv-file">${I.plus}After<input type="file" accept="image/*" multiple data-room-files="${esc(g.id)}" data-room-phase="after" hidden></label></span>` : '';
      return `<div class="lv-room" data-room-block="${esc(g.id)}">
        <div class="lv-room-head"><div><h3>${esc(g.label)}</h3><span class="lv-small lv-muted">${g.before.length} before · ${g.after.length} after</span></div>${add}</div>
        <div class="lv-seg" role="tablist" aria-label="${esc(g.label)} photos">
          <button type="button" role="tab" data-room-tab="${esc(g.id)}" data-tab="before" aria-selected="${tab === 'before'}">Before <span class="lv-seg-n">${g.before.length}</span></button>
          <button type="button" role="tab" data-room-tab="${esc(g.id)}" data-tab="after" aria-selected="${tab === 'after'}">After <span class="lv-seg-n">${g.after.length}</span></button>
        </div>
        ${list.length ? `<div class="lv-tiles">${list.map(tile).join('')}</div>`
          : `<p class="lv-muted lv-small lv-room-empty">${tab === 'before' ? `No before photos of the ${esc(g.label.toLowerCase())} yet.` : `No after photos of the ${esc(g.label.toLowerCase())} yet.`}</p>`}
        ${g.before.length && g.after.length ? `<button type="button" class="lv-btn lv-btn-soft lv-btn-sm" data-compare-area="${esc(g.id)}">${I.compare}Compare before &amp; after</button>` : ''}
      </div>`;
    };
    const count = data.photos.length;
    return `<section class="lv-card" id="lv-photos"><h2 class="lv-h">Before &amp; After photos ${count ? `<span class="lv-count">${count}</span>` : ''}</h2>
      ${count ? `<p class="lv-muted lv-small lv-sub">From ${team ? 'the cleaning team' : esc(cleanerName())}, room by room.${role === 'customer' ? ' Open a photo to see it full size or mark anything that needs another look.' : ''}</p>` : ''}
      ${filled.length > 1 ? `<div class="lv-chips" role="group" aria-label="Show room">
        <button type="button" class="lv-fchip" data-room-filter="all" aria-pressed="${roomFilter === 'all'}">All rooms</button>
        ${filled.map((g) => `<button type="button" class="lv-fchip" data-room-filter="${esc(g.id)}" aria-pressed="${roomFilter === g.id}">${esc(g.label)} <span>${g.before.length + g.after.length}</span></button>`).join('')}</div>` : ''}
      ${count || team ? `<div class="lv-rooms">${shown.map(block).join('')}</div>`
        : `<div class="lv-empty">${I.images}<p>Before and After photos from your cleaner will appear here room by room during the clean, without refreshing the page.</p></div>`}
    </section>`;
  }
  function bookingHead(b) {
    const job = b.job.finishedAt ? `<span class="lv-chip lv-chip-completed">Cleaning finished ${esc(L.time(b.job.finishedAt))}</span>`
      : b.job.startedAt ? `<span class="lv-chip lv-chip-in_progress">Cleaning in progress · started ${esc(L.time(b.job.startedAt))}</span>`
        : `<span class="lv-chip lv-chip-viewed">${b.status === 'cancelled' ? 'Cancelled' : 'Scheduled'}</span>`;
    return `<section class="lv-card lv-head">
      <p class="lv-kicker">Booking ${esc(b.ref)}</p>
      <h1 class="lv-title" tabindex="-1">${esc(b.service || 'Your cleaning')}</h1>
      <div class="lv-meta">
        <span>${I.cal}${esc(L.day(b.date))}${b.slot ? ` · ${esc(b.slot)}` : ''}</span>
        <span>${I.pin}${esc([b.address, b.city].filter(Boolean).join(', '))}</span>
        ${role === 'customer' ? `<span>${I.person}${b.cleaner ? `Your cleaner: <b>${esc(b.cleaner.name)}</b>` : 'Cleaner to be assigned'}</span>`
          : `<span>${I.person}Customer: <b>${esc(role === 'admin' ? b.customerFullName || b.customerName : b.customerName)}</b>${role === 'admin' && b.phone ? ` · <a href="tel:${esc(b.phone)}">${esc(b.phone)}</a>` : ''}</span>`}
      </div>
      <div class="lv-head-status">${job}</div>
      ${liveBar()}
    </section>`;
  }

  /* ---------- customer reference photos, room by room ---------- */
  let refUploader = null;
  let refUploadRef = '';
  let refItems = [];
  function refGroups(data) {
    const groups = new Map((data.rooms || []).map((r) => [r.id, { id: r.id, label: r.label, list: [] }]));
    const other = { id: '', label: 'Other photos', list: [] };
    for (const r of data.references || []) (groups.get(r.room) || other).list.push(r);
    return [...groups.values(), ...(other.list.length ? [other] : [])];
  }
  function refTile(r) {
    const text = r.note || r.marks.find((m) => m.comment)?.comment || '';
    return `<button type="button" class="lv-ref" data-open-ref="${esc(r.id)}" aria-label="Open ${esc(r.roomLabel)} reference photo${r.marks.length ? ` with ${plural(r.marks.length, 'mark')}` : ''}">
      <span class="lv-ref-img pm-small">${L.stage(r, r.marks, { kind: 'references', alt: '' })}</span>
      <span class="lv-ref-meta">${r.marks.length ? `<span class="lv-ref-marks">${I.mark}${r.marks.length}</span>` : ''}${text ? `<span class="lv-ref-text">${esc(text)}</span>` : `<span class="lv-ref-text lv-muted">${role === 'customer' ? 'Tap to mark &amp; add instructions' : 'No instructions'}</span>`}</span>
    </button>`;
  }
  function refsSection(data) {
    const refs = data.references || [];
    const open = role !== 'cleaner' && data.referencesOpen;
    const groups = refGroups(data);
    const heading = role === 'customer' ? 'Your photos for the cleaner' : 'Customer’s reference photos';
    if (team && !refs.length) {
      return `<section class="lv-card" id="lv-refs"><h2 class="lv-h">${heading}</h2><p class="lv-muted">No reference photos. When the customer adds photos with marks and instructions, they appear here room by room, instantly.</p></section>`;
    }
    const shown = role === 'customer' && open ? groups : groups.filter((g) => g.list.length);
    const block = (g) => `<div class="lv-room lv-ref-room" data-ref-room="${esc(g.id)}">
      <div class="lv-room-head"><div><h3>${esc(g.label)}</h3><span class="lv-small lv-muted">${g.list.length ? plural(g.list.length, 'photo') : 'No photos yet'}</span></div>
        ${open && g.id && role === 'customer' ? `<span class="lv-room-add">
          <label class="lv-btn lv-btn-soft lv-btn-sm lv-file">${I.camera}Take a Photo<input type="file" accept="image/*" capture="environment" data-ref-files="${esc(g.id)}" data-single hidden></label>
          <label class="lv-btn lv-btn-soft lv-btn-sm lv-file">${I.images}Upload a Photo<input type="file" accept="image/jpeg,image/png,image/webp,image/*" multiple data-ref-files="${esc(g.id)}" hidden></label></span>` : ''}</div>
      <ul class="lv-queue" data-ref-queue="${esc(g.id)}" aria-live="polite"></ul>
      ${g.list.length ? `<div class="lv-ref-grid">${g.list.map(refTile).join('')}</div>` : ''}
    </div>`;
    const intro = role === 'customer'
      ? (open ? 'Show your cleaner exactly what needs attention: add photos to each room, then circle, draw, highlight or point an arrow, and write an instruction.'
        : 'Your cleaning is finished, so these photos can no longer be changed. To ask for more work, mark one of the cleaner’s photos below.')
      : `${plural(refs.length, 'photo')} from the customer, with their marks and instructions. Tap a photo to see the original and the marked-up version.`;
    return `<section class="lv-card" id="lv-refs"><h2 class="lv-h">${heading} ${refs.length ? `<span class="lv-count">${refs.length}</span>` : ''}</h2>
      <p class="lv-muted lv-small lv-sub">${intro}</p>
      <div class="lv-rooms">${shown.map(block).join('')}</div></section>`;
  }
  function renderRefQueues() {
    document.querySelectorAll('[data-ref-queue]').forEach((ul) => {
      const items = refItems.filter((it) => it.room === ul.dataset.refQueue && it.state !== 'done');
      ul.innerHTML = items.map(queueRow).join('');
    });
  }
  function ensureRefUploader() {
    if (refUploader && refUploadRef === current.ref) return refUploader;
    refUploadRef = current.ref;
    refItems = [];
    refUploader = L.uploader({
      ref: current.ref,
      kind: 'references',
      onChange: (items) => { refItems = items; renderRefQueues(); },
      onUploaded: async (ref, item) => {
        await reload(true);
        if (item.openAfter && ref?.id && !modals.length) openRef(ref.id);
        setTimeout(() => { if (!refUploader.busy) refUploader.clearDone(); }, 3000);
      },
    });
    return refUploader;
  }
  // Reference photo: the customer edits marks, instructions and room; the cleaner and admin see original + markup.
  function openRef(id) {
    const r0 = current.data.references.find((x) => x.id === id);
    if (!r0) return;
    if (role === 'customer' && current.data.referencesOpen) {
      const m = openModal(`${r0.roomLabel} · Mark & add instructions`, { cls: 'lv-modal-wide' });
      const base = `/api/live/bookings/${enc(current.ref)}/references/${enc(id)}`;
      M.editor(m.body, {
        image: () => L.image(current.ref, id, 'references'),
        photo: r0, alt: `${r0.roomLabel} photo`, marks: r0.marks, note: r0.note,
        noteLabel: 'Instructions for your cleaner',
        notePlaceholder: 'e.g. Please pay extra attention to this section. It needs a thorough cleaning.',
        rooms: current.data.rooms, room: r0.room || current.data.rooms[0]?.id,
        submitLabel: 'Save', busyLabel: 'Saving…',
        onCancel: () => m.close(),
        onDelete: async () => {
          await L.retry(() => L.api(`${base}/remove`, { method: 'POST', body: {} }));
          m.close();
          await reload(true);
          L.alerts.show('Photo deleted', '');
        },
        onSubmit: async ({ marks, note, room }) => {
          await L.retry(() => L.api(base, { method: 'PUT', body: { room, marks, note } }));
          m.close();
          await reload(true);
          L.alerts.show('Saved', `${current.data.booking.cleaner ? cleanerName() : 'Your cleaner'} will see your marks and instructions.`);
        },
      });
      return;
    }
    const m = openModal('Reference photo', { cls: 'lv-modal-wide' });
    let pane = 'marked';
    function draw() {
      const r = current.data.references.find((x) => x.id === id);
      if (!r) { m.body.innerHTML = '<p class="lv-muted">This photo was deleted by the customer.</p>'; return; }
      m.title(`${r.roomLabel} · ${role === 'customer' ? 'Your photo' : 'Customer’s reference photo'}`);
      const views = r.marks.length ? `<div class="lv-dual" data-pane="${pane}">
          <div class="lv-seg" role="tablist" aria-label="Photo view">
            <button type="button" role="tab" data-pane-btn="original" aria-selected="${pane === 'original'}">Original photo</button>
            <button type="button" role="tab" data-pane-btn="marked" aria-selected="${pane === 'marked'}">Marked-up version</button></div>
          <figure class="lv-pane lv-pane-original"><figcaption>Original photo</figcaption>${L.stage(r, null, { kind: 'references', alt: 'Original photo', maxh: '52vh', eager: true })}</figure>
          <figure class="lv-pane lv-pane-marked"><figcaption>Marked-up version</figcaption>${L.stage(r, r.marks, { kind: 'references', alt: 'Photo with the customer’s marks', maxh: '52vh', eager: true })}</figure>
        </div>` : L.stage(r, null, { kind: 'references', alt: 'Reference photo', maxh: '60vh', eager: true });
      const notes = r.marks.length ? `<h3 class="lv-h3">Marks</h3><ol class="lv-notes">${r.marks.map((mk, i) => `<li><span class="lv-num" aria-hidden="true">${i + 1}</span><span>${mk.comment ? esc(mk.comment) : `<span class="lv-muted">${esc(M.kindLabel(mk))}</span>`}</span></li>`).join('')}</ol>` : '';
      m.body.innerHTML = `<div class="lv-viewer">${views}${notes}
        ${r.note ? `<p class="lv-overall"><b>${role === 'customer' ? 'Your instructions' : 'Customer instructions'}:</b> ${esc(r.note)}</p>` : (r.marks.length ? '' : '<p class="lv-muted">No marks or instructions on this photo.</p>')}
        <p class="lv-small lv-muted">Added ${esc(L.dateTime(r.createdAt))}${r.updatedAt && r.updatedAt !== r.createdAt ? ` · updated ${esc(L.dateTime(r.updatedAt))}` : ''}</p></div>`;
      L.hydrate(m.body, current.ref);
    }
    m.refresh = draw;
    m.body.addEventListener('click', (e) => {
      const t = e.target.closest('[data-pane-btn]');
      if (t) { pane = t.dataset.paneBtn; draw(); }
    });
    draw();
  }

  /* ---------- photo viewer ---------- */
  function openPhoto(id, list) {
    const m = openModal('Photo', { cls: 'lv-modal-wide' });
    let idx = Math.max(0, list.findIndex((p) => p.id === id));
    let showMarks = true;
    function draw() {
      const photos = photosById();
      const p = photos.get(list[idx]?.id) || list[idx];
      if (!p) { m.close(); return; }
      const fbs = current.data.feedback.filter((f) => f.photoId === p.id);
      const marks = fbs.flatMap((f) => f.marks);
      m.title(`${p.areaLabel} · ${PHASE[p.phase]}`);
      m.body.innerHTML = `<div class="lv-viewer">
        ${L.stage(p, showMarks && marks.length ? marks : null, { alt: `${p.areaLabel} ${PHASE[p.phase]} photo`, maxh: '64vh', eager: true })}
        <div class="lv-viewer-bar">
          <button type="button" class="lv-icon-btn" data-step="-1" aria-label="Previous photo" ${idx === 0 ? 'disabled' : ''}>‹</button>
          <span class="lv-small lv-muted">${idx + 1} of ${list.length} · ${esc(L.dateTime(p.createdAt))}${p.by ? ` · ${esc(p.by)}` : ''}${p.caption ? ` · ${esc(p.caption)}` : ''}</span>
          <button type="button" class="lv-icon-btn" data-step="1" aria-label="Next photo" ${idx >= list.length - 1 ? 'disabled' : ''}>›</button>
        </div>
        <div class="lv-viewer-actions">
          ${role === 'customer' ? `<button type="button" class="lv-btn lv-btn-primary" data-act="markup">${I.mark}Mark Area</button>` : ''}
          ${document.fullscreenEnabled ? '<button type="button" class="lv-btn lv-btn-soft" data-act="full">Full screen</button>' : ''}
          ${marks.length ? `<button type="button" class="lv-btn lv-btn-soft" data-act="togglemarks" aria-pressed="${showMarks}">${showMarks ? 'Hide' : 'Show'} marks</button>` : ''}
          ${team && !fbs.length && !p.feedbackId ? '<button type="button" class="lv-btn lv-btn-ghost" data-act="remove">Remove photo</button>' : ''}
        </div>
        ${fbs.length ? `<div class="lv-fb-list">${fbs.map((f) => feedbackCard(f, photos)).join('')}</div>` : ''}
        <p class="lv-error" role="alert"></p>
      </div>`;
      L.hydrate(m.body, current.ref);
    }
    m.refresh = draw;
    m.body.addEventListener('click', async (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.step) { idx = Math.min(list.length - 1, Math.max(0, idx + Number(t.dataset.step))); draw(); return; }
      if (t.dataset.openFb) { openFeedback(t.dataset.openFb); return; }
      if (t.dataset.act === 'togglemarks') { showMarks = !showMarks; draw(); return; }
      if (t.dataset.act === 'full') { try { await $('.lv-stage', m.body).requestFullscreen(); } catch { /* not allowed */ } return; }
      if (t.dataset.act === 'markup') { startMarkup(m, list[idx]); return; }
      if (t.dataset.act === 'remove') {
        if (!confirm('Remove this photo? The customer will no longer see it.')) return;
        t.disabled = true;
        try {
          await L.api(`/api/live/bookings/${enc(current.ref)}/photos/${list[idx].id}/remove`, { method: 'POST', body: {} });
          m.close();
          reload();
        } catch (error) { $('.lv-error', m.body).textContent = error.message; t.disabled = false; }
      }
    });
    m.body.addEventListener('keydown', (e) => {
      if (e.target.closest('textarea,input')) return;
      if (e.key === 'ArrowLeft' && idx > 0) { idx -= 1; draw(); }
      if (e.key === 'ArrowRight' && idx < list.length - 1) { idx += 1; draw(); }
    });
    draw();
  }
  function startMarkup(m, photo) {
    m.refresh = null; // never redraw over a drawing in progress
    m.title(`Mark Area · ${photo.areaLabel} · ${photo.phase === 'before' ? 'Before' : 'After'}`);
    L.markup(m.body, {
      ref: current.ref,
      photo,
      onCancel: () => m.close(),
      onSubmitted: async (out) => {
        m.close();
        L.alerts.show('Feedback sent', `${cleanerName()} has been notified.`);
        await reload(true);
        openFeedback(out.id);
      },
    });
  }

  /* ---------- feedback request ---------- */
  function openFeedback(id) {
    const m = openModal('Feedback request', { cls: 'lv-modal-wide' });
    let pane = 'marked';
    let showMarks = true;
    let upload = null;
    let markedViewed = false;
    m.body.innerHTML = '<div class="lv-fb-dyn"></div><form class="lv-reply" novalidate><label class="lv-field"><span>Message</span><textarea class="lv-textarea" rows="2" maxlength="1000" placeholder=""></textarea></label><div class="lv-reply-row"><p class="lv-error" role="alert"></p><button type="submit" class="lv-btn lv-btn-soft">Send</button></div></form>';
    const dyn = $('.lv-fb-dyn', m.body);
    const reply = $('.lv-reply', m.body);
    $('textarea', reply).placeholder = role === 'customer' ? `Write to ${cleanerName()}…` : 'Reply to the customer…';
    function draw() {
      const f = current.data.feedback.find((x) => x.id === id);
      if (!f) { dyn.innerHTML = '<p class="lv-muted">This request is no longer available.</p>'; return; }
      const photos = photosById();
      const p = photos.get(f.photoId);
      const ev = f.evidencePhotoId ? photos.get(f.evidencePhotoId) : null;
      m.title(`${p?.areaLabel || 'Photo'} · ${STATUS[f.status]}`);
      const views = team
        ? `<div class="lv-dual" data-pane="${pane}">
            <div class="lv-seg" role="tablist" aria-label="Photo view">
              <button type="button" role="tab" data-pane-btn="original" aria-selected="${pane === 'original'}">Original photo</button>
              <button type="button" role="tab" data-pane-btn="marked" aria-selected="${pane === 'marked'}">Customer's markup</button></div>
            <figure class="lv-pane lv-pane-original"><figcaption>Original photo</figcaption>${p ? L.stage(p, null, { alt: 'Original photo', maxh: '52vh', eager: true }) : ''}</figure>
            <figure class="lv-pane lv-pane-marked"><figcaption>Customer's markup</figcaption>${p ? L.stage(p, f.marks, { alt: 'Photo with the customer’s marks', maxh: '52vh', eager: true }) : ''}</figure>
          </div>`
        : `${p ? L.stage(p, showMarks ? f.marks : null, { alt: 'Your marked photo', maxh: '56vh', eager: true }) : ''}
           <button type="button" class="lv-btn lv-btn-soft lv-btn-sm lv-center" data-act="togglemarks">${showMarks ? 'Hide my marks' : 'Show my marks'}</button>`;
      const notes = `<ol class="lv-notes">${f.marks.map((mk, i) => `<li><span class="lv-num" aria-hidden="true">${i + 1}</span><span>${mk.comment ? esc(mk.comment) : `<span class="lv-muted">${esc(M.kindLabel(mk))}</span>`}</span></li>`).join('')}</ol>
        ${f.comment ? `<p class="lv-overall"><b>${role === 'customer' ? 'Your note' : 'Customer note'}:</b> ${esc(f.comment)}</p>` : ''}`;
      const evidence = ev ? `<div class="lv-evidence"><h3 class="lv-h3">Updated photo${f.completedAt ? ` · ${esc(L.time(f.completedAt))}` : ''}</h3>
          ${f.resolutionNote ? `<p class="lv-overall"><b>${esc(cleanerName())}:</b> ${esc(f.resolutionNote)}</p>` : ''}
          <div class="lv-compare-host"></div></div>`
        : f.status === 'completed' && f.resolutionNote ? `<p class="lv-overall"><b>${role === 'customer' ? esc(cleanerName()) : 'Note'}:</b> ${esc(f.resolutionNote)}</p>` : '';
      let actions = '';
      if (team && f.status !== 'completed') {
        const u = upload;
        actions = `<div class="lv-actions-card">
          <h3 class="lv-h3">Respond</h3>
          ${['submitted', 'viewed'].includes(f.status) ? `<button type="button" class="lv-btn lv-btn-primary" data-act="ack">${I.check}Acknowledge · I'm on it</button>` : ''}
          <label class="lv-btn lv-btn-soft lv-file">${I.camera}${ev ? 'Replace updated photo' : 'Upload updated photo'}<input type="file" accept="image/*" capture="environment" data-evidence hidden></label>
          ${u ? `<p class="lv-small ${u.state === 'failed' ? 'lv-err-text' : 'lv-muted'}">${esc(u.state === 'done' ? 'Updated photo uploaded.' : u.state === 'failed' ? u.error : u.state === 'waiting' ? u.error : `Uploading… ${Math.round((u.progress || 0) * 100)}%`)}</p>` : ''}
          <label class="lv-field"><span>Note to the customer <small>(optional)</small></span><textarea class="lv-textarea" data-note rows="2" maxlength="1000" placeholder="e.g. Re-cleaned the counter and the corner by the sink."></textarea></label>
          <button type="button" class="lv-btn ${ev ? 'lv-btn-primary' : 'lv-btn-soft'}" data-act="complete">${I.check}Mark as resolved${ev ? '' : ' (no photo)'}</button>
          <p class="lv-error" role="alert"></p>
        </div>`;
      }
      const thread = f.messages.length ? `<ol class="lv-thread">${f.messages.map((msg) => `<li class="${(msg.role === role) ? 'is-me' : ''}"><b>${esc(msg.role === 'admin' ? 'Cleanse team' : msg.name || '')}</b><span>${esc(msg.body)}</span><time>${esc(L.dateTime(msg.at))}</time></li>`).join('')}</ol>` : '';
      const keepNote = $('[data-note]', dyn)?.value || '';
      dyn.innerHTML = `${stepper(f)}${views}<h3 class="lv-h3">${role === 'customer' ? 'What you asked for' : 'What the customer asked for'}</h3>${notes}${evidence}${actions}${thread ? `<h3 class="lv-h3">Messages</h3>${thread}` : ''}`;
      if ($('[data-note]', dyn)) $('[data-note]', dyn).value = keepNote;
      if (ev && p) L.compare($('.lv-compare-host', dyn), current.ref, p, ev, { labels: ['Before', 'Updated'], marksA: f.marks });
      L.hydrate(dyn, current.ref);
      if (role === 'cleaner' && f.status === 'submitted' && !markedViewed) {
        markedViewed = true;
        L.api(`/api/live/bookings/${enc(current.ref)}/feedback/${f.id}/status`, { method: 'POST', body: { status: 'viewed' } }).then(() => reload()).catch(() => { markedViewed = false; });
      }
    }
    m.refresh = draw;
    async function setStatus(body, btn) {
      const err = $('.lv-actions-card .lv-error', dyn);
      btn.disabled = true;
      try {
        await L.retry(() => L.api(`/api/live/bookings/${enc(current.ref)}/feedback/${id}/status`, { method: 'POST', body }));
        await reload(true);
      } catch (error) { if (err) err.textContent = error.message; btn.disabled = false; }
    }
    dyn.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.paneBtn) { pane = t.dataset.paneBtn; draw(); return; }
      if (t.dataset.act === 'togglemarks') { showMarks = !showMarks; draw(); return; }
      if (t.dataset.act === 'ack') setStatus({ status: 'in_progress' }, t);
      if (t.dataset.act === 'complete') {
        const f = current.data.feedback.find((x) => x.id === id);
        if (!f.evidencePhotoId && !confirm('Mark as resolved without an updated photo? A photo helps the customer see the result.')) return;
        setStatus({ status: 'completed', evidencePhotoId: f.evidencePhotoId || undefined, note: $('[data-note]', dyn)?.value.trim() || undefined }, t);
      }
    });
    dyn.addEventListener('change', (e) => {
      if (!e.target.matches('[data-evidence]') || !e.target.files?.length) return;
      const f = current.data.feedback.find((x) => x.id === id);
      const p = photosById().get(f.photoId);
      const up = L.uploader({
        ref: current.ref,
        onChange: (items) => { upload = items[0]; draw(); },
        onUploaded: () => reload(true),
      });
      up.add([e.target.files[0]], { phase: 'update', area: p?.area || 'general', feedbackId: f.id });
      e.target.value = '';
    });
    reply.addEventListener('submit', async (e) => {
      e.preventDefault();
      const ta = $('textarea', reply);
      const err = $('.lv-error', reply);
      const body = ta.value.trim();
      if (!body) { err.textContent = 'Write a message first.'; ta.focus(); return; }
      const btn = $('button', reply);
      btn.disabled = true;
      err.textContent = '';
      try {
        await L.retry(() => L.api(`/api/live/bookings/${enc(current.ref)}/feedback/${id}/messages`, { method: 'POST', body: { body } }));
        ta.value = '';
        await reload(true);
      } catch (error) { err.textContent = error.message; }
      btn.disabled = false;
    });
    draw();
  }

  function openCompare(area) {
    const g = roomGroups().get(area);
    if (!g?.before.length || !g.after.length) return;
    const m = openModal(`${g.label} · Before & After`, { cls: 'lv-modal-wide' });
    let a = g.before[0].id;
    let b = g.after[g.after.length - 1].id;
    const pick = (list, sel, name) => (list.length > 1 ? `<div class="lv-pick" role="group" aria-label="${name}">${list.map((p, i) => `<button type="button" class="lv-pick-btn" data-pick="${name}" data-id="${esc(p.id)}" aria-pressed="${p.id === sel}"><span class="lv-tile" data-photo="${esc(p.id)}"></span><span class="lv-small">${name} ${i + 1}</span></button>`).join('')}</div>` : '');
    function draw() {
      const photos = photosById();
      m.body.innerHTML = `<div class="lv-compare-host"></div>${pick(g.before, a, 'Before')}${pick(g.after, b, 'After')}
        <p class="lv-muted lv-small lv-center-text">Drag the slider to compare. Tap a photo below to choose a different one.</p>`;
      L.compare($('.lv-compare-host', m.body), current.ref, photos.get(a), photos.get(b), { labels: ['Before', 'After'] });
      L.hydrate(m.body, current.ref);
    }
    m.body.addEventListener('click', (e) => {
      const t = e.target.closest('[data-pick]');
      if (!t) return;
      if (t.dataset.pick === 'Before') a = t.dataset.id; else b = t.dataset.id;
      draw();
    });
    draw();
  }

  /* ---------- loading and live updates ---------- */
  let loading = null;
  async function fetchDetail() {
    const data = await L.retry(() => L.api(`/api/live/bookings/${enc(current.ref)}`));
    current.data = data;
    return data;
  }
  const reload = (() => {
    const run = async () => {
      if (!current?.ref) { if (team) await renderList(true); return; }
      try {
        await fetchDetail();
        renderPage();
        for (const m of modals) m.refresh?.();
      } catch (error) {
        if (error.status === 401 || error.status === 404) showError(error.message);
      }
    };
    const later = debounce(() => { loading = run(); }, 250);
    return (now) => { if (now) { loading = run(); return loading; } later(); return Promise.resolve(); };
  })();

  function renderPage() {
    if (!current?.data) return;
    const y = window.scrollY;
    if (role === 'customer') renderCustomer(); else renderJob();
    window.scrollTo(0, y);
  }
  function showError(message) {
    main.innerHTML = `<section class="lv-card lv-center-card"><h1 class="lv-title" tabindex="-1">We couldn't open this page</h1><p class="lv-muted">${esc(message)}</p>
      <p class="lv-muted">Call <a href="tel:+14167369716">(416) 736-9716</a> and we'll send you a new link.</p></section>`;
    stream?.stop();
  }

  // Which notifications each person gets.
  const pendingPhotos = { n: 0, area: '' };
  const flushPhotos = debounce(() => {
    if (!pendingPhotos.n) return;
    L.alerts.show(pendingPhotos.n === 1 ? `New photo from ${cleanerName()}` : `${pendingPhotos.n} new photos from ${cleanerName()}`, pendingPhotos.area, {
      tag: 'photos', onOpen: () => document.getElementById('lv-photos')?.scrollIntoView({ behavior: 'smooth' }),
    });
    pendingPhotos.n = 0;
  }, 1500);
  const pendingRefs = { n: 0, room: '', ref: '' };
  const flushRefs = debounce(() => {
    if (!pendingRefs.n) return;
    const ref = pendingRefs.ref;
    L.alerts.show(pendingRefs.n === 1 ? 'New reference photo from the customer' : `${pendingRefs.n} new reference photos from the customer`, pendingRefs.room, {
      tag: 'refs', onOpen: () => { if (current?.ref !== ref) location.hash = `job=${ref}`; setTimeout(() => document.getElementById('lv-refs')?.scrollIntoView({ behavior: 'smooth' }), 600); },
    });
    pendingRefs.n = 0;
  }, 1500);
  function onEvent(e) {
    const mine = e.actor?.role === role;
    if (role === 'customer') {
      if (!mine) {
        if (e.type === 'photo.added' && !e.feedbackId) { pendingPhotos.n += 1; pendingPhotos.area = `${e.areaLabel} · ${PHASE[e.phase]}`; flushPhotos(); }
        if (e.type === 'feedback.status') {
          const who = e.actor?.name || cleanerName();
          const t = { viewed: `${who} has seen your request`, in_progress: `${who} is addressing your request`, completed: `${who} resolved your request` }[e.status];
          if (t) L.alerts.show(t, e.status === 'completed' ? (e.text || 'Tap to see the updated photo.') : STATUS[e.status], { tag: `fb-${e.feedbackId}`, onOpen: () => openFeedback(e.feedbackId) });
        }
        if (e.type === 'feedback.message') L.alerts.show(`Message from ${e.actor?.name || 'your cleaner'}`, e.text, { tag: `msg-${e.feedbackId}`, onOpen: () => openFeedback(e.feedbackId) });
        if (e.type === 'job.started') L.alerts.show('Your cleaning has started', 'Photos will appear here as your cleaner works.');
        if (e.type === 'job.finished') L.alerts.show('Your cleaning is finished', 'Have a look at the After photos.');
        if (e.type === 'job.assigned' && e.cleaner) L.alerts.show(`Your cleaner is ${e.cleaner}`, '');
      }
    } else if (!mine) {
      const open = () => { if (current?.ref !== e.ref) location.hash = `job=${e.ref}`; setTimeout(() => openFeedback(e.feedbackId), current?.ref === e.ref ? 0 : 700); };
      if (e.type === 'feedback.submitted') L.alerts.show(`New request from ${e.actor?.name || 'the customer'}`, `${e.areaLabel}: ${e.text || `${e.marks} area(s) marked`}`, { tag: `fb-${e.feedbackId}`, onOpen: open });
      if (e.type === 'feedback.message' && e.actor?.role === 'customer') L.alerts.show(`Message from ${e.actor.name}`, e.text, { tag: `msg-${e.feedbackId}`, onOpen: open });
      if (e.type === 'reference.added' && e.actor?.role === 'customer') { pendingRefs.n += 1; pendingRefs.room = e.roomLabel || ''; pendingRefs.ref = e.ref; flushRefs(); }
      if (e.type === 'reference.updated' && e.actor?.role === 'customer') {
        L.alerts.show(`Updated instructions · ${e.roomLabel || ''}`, e.text || `${plural(e.marks || 0, 'mark')} on a reference photo`, {
          tag: `ref-${e.photoId}`, onOpen: () => { if (current?.ref !== e.ref) location.hash = `job=${e.ref}`; setTimeout(() => openRef(e.photoId), current?.ref === e.ref ? 0 : 700); },
        });
      }
      if (e.type === 'job.assigned' && role === 'cleaner') L.alerts.show('Job update', e.cleaner ? `${e.ref} assigned to you` : `${e.ref} was reassigned`);
    }
    if (current?.ref && e.ref !== current.ref) { if (team) renderListLater(); return; }
    reload();
    if (team) renderListLater();
  }
  function connect(params) {
    stream?.stop();
    stream = L.stream(params, {
      onEvent,
      onState: (s) => { setLive(s); if (s === 'denied') showError('This link is not valid any more.'); },
      onReady: () => reload(),
    });
  }

  /* ---------- customer page ---------- */
  function renderCustomer() {
    const d = current.data;
    const b = d.booking;
    const started = Boolean(b.job.startedAt);
    main.innerHTML = `${bookingHead(b)}
      <section class="lv-card lv-how"><h2 class="lv-h">How it works</h2>
        <ol class="lv-how-list"><li>Before the clean, add <b>photos for your cleaner</b> to each room and mark exactly what needs attention.</li>
        <li>On the day, your cleaner posts <b>Before</b> and <b>After</b> photos room by room. They appear here on their own.</li>
        <li>See something that needs another look? Open the photo, tap <b>Mark Area</b>, add a comment and <b>Submit Feedback</b>. You'll see each step until it's <b>Resolved</b>, with an updated photo.</li></ol></section>
      ${requestsSection(d)}${started ? photosSection(d) + refsSection(d) : refsSection(d) + photosSection(d)}${activity(d.history)}
      <section class="lv-card"><h2 class="lv-h">Booking details</h2><dl class="lv-dl">
        <div><dt>Reference</dt><dd>${esc(b.ref)}</dd></div>
        <div><dt>Service</dt><dd>${esc(b.service)}</dd></div>
        ${b.totalCents ? `<div><dt>Estimated total</dt><dd>${esc(L.money(b.totalCents))} CAD</dd></div>` : ''}
        ${b.depositCents ? `<div><dt>Deposit</dt><dd>${esc(L.money(b.depositCents))}${b.paymentStatus === 'deposit_paid' ? ' · paid' : ''}</dd></div>` : ''}
        ${b.notes ? `<div><dt>Your instructions</dt><dd class="lv-pre">${esc(b.notes)}</dd></div>` : ''}
      </dl><p class="lv-muted lv-small">Questions? Call <a href="tel:+14167369716">(416) 736-9716</a>.</p></section>`;
    renderRefQueues();
    L.hydrate(main, current.ref);
  }
  async function startCustomer() {
    const params = new URLSearchParams(location.search);
    let ref = (params.get('ref') || '').toUpperCase();
    const keys = store.get('cleanse-booking-access', {}) || {};
    const k = new URLSearchParams(location.hash.slice(1)).get('k');
    if (k) {
      L.token = k;
      if (!ref) { try { ref = (await L.api('/api/live/me')).ref || ''; } catch { ref = ''; } }
      if (ref) { keys[ref] = k; store.set('cleanse-booking-access', keys); }
      history.replaceState(null, '', `${location.pathname}${ref ? `?ref=${enc(ref)}` : ''}`);
    }
    if (!ref) {
      const refs = Object.keys(keys);
      if (refs.length === 1) ref = refs[0];
      else if (refs.length > 1) {
        main.innerHTML = `<section class="lv-card lv-center-card"><h1 class="lv-title" tabindex="-1">Your bookings</h1><div class="lv-stack">${refs.map((r) => `<a class="lv-btn lv-btn-soft" href="?ref=${enc(r)}">Booking ${esc(r)}</a>`).join('')}</div></section>`;
        return;
      }
    }
    if (!ref || !keys[ref]) {
      main.innerHTML = `<section class="lv-card lv-center-card"><h1 class="lv-title" tabindex="-1">Open your booking page</h1>
        <p class="lv-muted">Use the private link from your booking confirmation. You can also call <a href="tel:+14167369716">(416) 736-9716</a> and we'll send it to you.</p>
        <a class="lv-btn lv-btn-primary" href="/book.html">Book a cleaning</a></section>`;
      return;
    }
    L.token = keys[ref];
    current = { ref, data: null };
    main.innerHTML = '<p class="lv-loading">Loading your booking…</p>';
    try {
      await fetchDetail();
    } catch (error) {
      if (error.status === 401) { delete keys[ref]; store.set('cleanse-booking-access', keys); }
      showError(error.message);
      return;
    }
    renderCustomer();
    $('.lv-title', main)?.focus({ preventScroll: true });
    L.alerts.register();
    connect({ ref });
    if (location.hash === '#photos') document.getElementById('lv-refs')?.scrollIntoView();
  }

  /* ---------- cleaner / admin: job view ---------- */
  let uploader = null;
  let uploadRef = '';
  let uploadItems = [];
  const upPrefs = store.get('cleanse-crew-upload', { phase: 'before', area: '' }) || { phase: 'before', area: '' };
  function uploadPanel() {
    const rooms = roomList().filter((r) => (current.data.rooms || []).some((x) => x.id === r.id));
    if (!rooms.some((r) => r.id === upPrefs.area)) upPrefs.area = rooms[0]?.id || 'general';
    const options = rooms.map((r) => `<option value="${esc(r.id)}"${r.id === upPrefs.area ? ' selected' : ''}>${esc(r.label)}</option>`).join('');
    return `<section class="lv-card" id="lv-upload"><h2 class="lv-h">Upload photos</h2>
      <div class="lv-seg lv-seg-lg" role="radiogroup" aria-label="Photo type">
        ${['before', 'after'].map((ph) => `<button type="button" role="radio" data-phase="${ph}" aria-checked="${upPrefs.phase === ph}">${PHASE[ph]}</button>`).join('')}</div>
      <div class="lv-grid2">
        <label class="lv-field"><span>Room</span><select class="lv-input" data-up-area>${options}</select></label>
        <label class="lv-field"><span>Label <small>(optional)</small></span><input class="lv-input" data-caption maxlength="140" placeholder="e.g. Behind the stove"></label>
      </div>
      <div class="lv-upload-btns">
        <label class="lv-btn lv-btn-primary lv-file">${I.camera}Take photo<input type="file" accept="image/*" capture="environment" data-files hidden></label>
        <label class="lv-btn lv-btn-soft lv-file">${I.images}Choose photos<input type="file" accept="image/jpeg,image/png,image/webp,image/*" multiple data-files hidden></label>
      </div>
      <ul class="lv-queue" aria-live="polite"></ul></section>`;
  }
  const roomLabel = (id) => roomList().find((r) => r.id === id)?.label || id;
  function queueRow(it) {
    const pct = Math.round((it.progress || 0) * 100);
    const label = { queued: 'Waiting…', starting: 'Preparing…', preparing: 'Preparing…', uploading: `Uploading ${pct}%`, waiting: it.error, done: 'Uploaded', failed: it.error }[it.state] || it.state;
    return `<li class="lv-q is-${it.state}">${it.thumb ? `<img src="${it.thumb}" alt="">` : '<span class="lv-q-ph"></span>'}
      <div><b>${esc(roomLabel(it.area || it.room))}${it.phase ? ` · ${esc(PHASE[it.phase])}` : ''}</b>
      <span class="lv-small">${esc(label)}</span>${it.state === 'uploading' ? `<span class="lv-bar"><span style="width:${pct}%"></span></span>` : ''}</div>
      ${it.state === 'failed' ? `<button type="button" class="lv-link" data-q-retry="${it.id}">Retry</button><button type="button" class="lv-link" data-q-remove="${it.id}">Remove</button>` : ''}</li>`;
  }
  function renderQueue() {
    const ul = $('#lv-upload .lv-queue', main);
    if (ul) ul.innerHTML = uploadItems.map(queueRow).join('');
  }
  function ensureUploader() {
    if (uploader && uploadRef === current.ref) return uploader;
    uploadRef = current.ref;
    uploadItems = [];
    uploader = L.uploader({
      ref: current.ref,
      onChange: (items) => {
        uploadItems = items;
        renderQueue();
        if (items.length && items.every((i) => i.state === 'done')) setTimeout(() => { if (!uploader.busy) uploader.clearDone(); }, 4000);
      },
      onUploaded: () => reload(),
    });
    return uploader;
  }
  function renderJob() {
    const d = current.data;
    const b = d.booking;
    const rooms = (d.rooms || []).filter((r) => r.id !== 'general').map((r) => r.label).join(', ');
    const jobBtn = b.job.finishedAt ? `<button type="button" class="lv-btn lv-btn-soft" data-job="start">Reopen job</button>`
      : b.job.startedAt ? `<button type="button" class="lv-btn lv-btn-primary" data-job="finish">${I.check}Finish cleaning</button>`
        : `<button type="button" class="lv-btn lv-btn-primary" data-job="start">Start cleaning</button>`;
    main.innerHTML = `<a class="lv-back" href="#">${I.back}All ${role === 'admin' ? 'bookings' : 'jobs'}</a>
      ${bookingHead(b)}
      <section class="lv-card"><div class="lv-jobctl">${jobBtn}<p class="lv-small lv-muted">${b.job.startedAt ? 'The customer sees new photos and can send feedback live.' : 'Starting lets the customer know you have begun.'}</p></div>
        <dl class="lv-dl">
          ${b.accessMethod ? `<div><dt>Access</dt><dd>${esc(b.accessMethod)}${b.accessNotes ? ` · ${esc(b.accessNotes)}` : ''}</dd></div>` : ''}
          ${b.hasPets !== null && b.hasPets !== undefined ? `<div><dt>Pets</dt><dd>${b.hasPets ? 'Yes' : 'No'}</dd></div>` : ''}
          ${rooms ? `<div><dt>Rooms</dt><dd>${esc(rooms)}</dd></div>` : ''}
          ${b.notes ? `<div><dt>Customer instructions</dt><dd class="lv-pre">${esc(b.notes)}</dd></div>` : ''}
          ${role === 'admin' ? `<div><dt>Cleaner</dt><dd>${b.cleaner ? esc(b.cleaner.name) : 'Not assigned'}</dd></div>${b.email ? `<div><dt>Email</dt><dd>${esc(b.email)}</dd></div>` : ''}` : ''}
        </dl></section>
      ${requestsSection(d)}${refsSection(d)}${uploadPanel()}${photosSection(d)}${activity(d.history)}`;
    renderQueue();
    L.hydrate(main, current.ref);
  }

  /* ---------- cleaner / admin: lists ---------- */
  let cleaners = [];
  async function renderList(quiet) {
    if (current?.ref) return;
    if (!quiet) main.innerHTML = '<p class="lv-loading">Loading…</p>';
    let jobs;
    try {
      jobs = (await L.retry(() => L.api('/api/live/jobs'))).jobs;
      if (role === 'admin') cleaners = (await L.api('/api/live/admin/cleaners')).cleaners;
    } catch (error) { if (!quiet) showError(error.message); return; }
    if (current?.ref) return;
    const tab = role === 'admin' && location.hash === '#cleaners' ? 'cleaners' : 'jobs';
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const jobCard = (j) => `<article class="lv-job${j.date === today ? ' is-today' : ''}">
      <a class="lv-job-main" href="#job=${enc(j.ref)}">
        <span class="lv-job-top">${j.date === today ? '<span class="lv-new">Today</span>' : ''}${j.newFeedback ? `<span class="lv-new lv-new-hot">${j.newFeedback} new request${j.newFeedback === 1 ? '' : 's'}</span>` : j.openFeedback ? `<span class="lv-chip lv-chip-in_progress">${j.openFeedback} open</span>` : ''}
          ${j.job.finishedAt ? '<span class="lv-chip lv-chip-completed">Finished</span>' : j.job.startedAt ? '<span class="lv-chip lv-chip-in_progress">In progress</span>' : ''}</span>
        <b>${esc(L.day(j.date))}${j.slot ? ` · ${esc(j.slot)}` : ''}</b>
        <span>${esc(j.service)} · ${esc(j.customerName)} · ${esc(j.ref)}</span>
        <span class="lv-muted">${esc([j.address, j.city].filter(Boolean).join(', '))}</span>
        <span class="lv-small lv-muted">${plural(j.photos, 'job photo')}${j.references ? ` · ${plural(j.references, 'reference photo')} from the customer` : ''}</span></a>
      ${role === 'admin' ? `<div class="lv-job-admin">
        <label class="lv-field lv-field-inline"><span>Cleaner</span><select class="lv-input" data-assign="${esc(j.ref)}"><option value="">Not assigned</option>
          ${cleaners.filter((c) => c.active || c.id === j.cleaner?.id).map((c) => `<option value="${esc(c.id)}"${c.id === j.cleaner?.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <button type="button" class="lv-btn lv-btn-soft lv-btn-sm" data-customer-link="${esc(j.ref)}">${I.link}Customer link</button>
        <p class="lv-small lv-link-out" data-link-out="${esc(j.ref)}"></p></div>` : ''}
    </article>`;
    const tabs = role === 'admin' ? `<div class="lv-seg lv-seg-lg" role="tablist"><a role="tab" href="#" aria-selected="${tab === 'jobs'}">Bookings</a><a role="tab" href="#cleaners" aria-selected="${tab === 'cleaners'}">Cleaners</a></div>` : '';
    let body;
    if (tab === 'cleaners') {
      body = `<section class="lv-card"><h2 class="lv-h">Add a cleaner</h2>
        <form class="lv-grid2" data-add-cleaner novalidate>
          <label class="lv-field"><span>Name</span><input class="lv-input" name="name" maxlength="80" required autocomplete="off"></label>
          <label class="lv-field"><span>Phone <small>(optional)</small></span><input class="lv-input" name="phone" maxlength="30" autocomplete="off"></label>
          <button type="submit" class="lv-btn lv-btn-primary">Add cleaner</button><p class="lv-error" role="alert"></p>
        </form><p class="lv-small lv-link-out" data-link-out="new"></p></section>
        <section class="lv-card"><h2 class="lv-h">Cleaners</h2>${cleaners.length ? `<ul class="lv-people">${cleaners.map((c) => `<li class="${c.active ? '' : 'is-off'}">
          <div><b>${esc(c.name)}</b><span class="lv-small lv-muted">${esc(c.phone || '')}${c.active ? '' : ' · inactive'}</span></div>
          <button type="button" class="lv-btn lv-btn-soft lv-btn-sm" data-cleaner-link="${esc(c.id)}">${I.link}New private link</button>
          <button type="button" class="lv-btn lv-btn-ghost lv-btn-sm" data-cleaner-active="${esc(c.id)}" data-on="${c.active ? '0' : '1'}">${c.active ? 'Deactivate' : 'Activate'}</button>
          <p class="lv-small lv-link-out" data-link-out="${esc(c.id)}"></p></li>`).join('')}</ul>` : '<p class="lv-muted">No cleaners yet.</p>'}</section>`;
    } else {
      body = jobs.length ? `<div class="lv-jobs">${jobs.map(jobCard).join('')}</div>`
        : `<section class="lv-card lv-center-card"><p class="lv-muted">${role === 'admin' ? 'No bookings yet.' : 'No jobs assigned to you yet. New jobs appear here automatically.'}</p></section>`;
    }
    const focusId = document.activeElement?.dataset?.assign;
    const typed = tab === 'cleaners' ? Object.fromEntries([...main.querySelectorAll('[data-add-cleaner] input')].map((i) => [i.name, i.value])) : {};
    main.innerHTML = `<section class="lv-card lv-head"><p class="lv-kicker">${role === 'admin' ? 'Admin' : 'Cleaner'}</p><h1 class="lv-title" tabindex="-1">${role === 'admin' ? 'Live jobs' : `Hi ${esc(store.get('cleanse-crew-name', '') || '')}`.trim()}</h1>${liveBar()}</section>${tabs}${body}`;
    if (focusId) $(`[data-assign="${focusId}"]`, main)?.focus();
    for (const [name, value] of Object.entries(typed)) { const i = $(`[data-add-cleaner] [name="${name}"]`, main); if (i) i.value = value; }
    for (const [where, l] of shownLinks) showLink(where, l.url, l.note, false);
  }
  const renderListLater = debounce(() => renderList(true), 400);
  const shownLinks = new Map(); // links stay on screen when the list refreshes live
  function showLink(where, url, note, select = true) {
    shownLinks.set(where, { url, note });
    const out = $(`[data-link-out="${where}"]`, main);
    if (!out) return;
    out.innerHTML = `<span class="lv-linkbox"><input class="lv-input" readonly value="${esc(url)}" aria-label="Private link"><button type="button" class="lv-btn lv-btn-soft lv-btn-sm" data-copy>Copy</button></span><span class="lv-muted">${esc(note)}</span>`;
    if (select) $('input', out).select();
  }

  /* ---------- clicks shared by all pages ---------- */
  main.addEventListener('click', async (e) => {
    const t = e.target.closest('button, a');
    if (!t) return;
    if (t.dataset.act === 'alerts') {
      const r = await L.alerts.enable();
      setLive(liveState);
      if (r === 'granted') L.alerts.show('Alerts are on', 'You will be notified even when this tab is in the background.');
      return;
    }
    if (t.dataset.openFb) { openFeedback(t.dataset.openFb); return; }
    if (t.dataset.openRef) { openRef(t.dataset.openRef); return; }
    if (t.dataset.openPhoto) { openPhoto(t.dataset.openPhoto, photoOrder()); return; }
    if (t.dataset.roomFilter) { roomFilter = t.dataset.roomFilter; renderPage(); return; }
    if (t.dataset.roomTab) {
      roomTab.set(t.dataset.roomTab, t.dataset.tab);
      renderPage();
      main.querySelector(`[data-room-tab="${CSS.escape(t.dataset.roomTab)}"][data-tab="${t.dataset.tab}"]`)?.focus({ preventScroll: true });
      return;
    }
    if (t.dataset.compareArea) { openCompare(t.dataset.compareArea); return; }
    if (t.dataset.phase) {
      upPrefs.phase = t.dataset.phase;
      store.set('cleanse-crew-upload', upPrefs);
      main.querySelectorAll('[data-phase]').forEach((b) => b.setAttribute('aria-checked', String(b === t)));
      return;
    }
    if (t.dataset.qRetry) { uploader?.retry(t.dataset.qRetry); refUploader?.retry(t.dataset.qRetry); return; }
    if (t.dataset.qRemove) { uploader?.remove(t.dataset.qRemove); refUploader?.remove(t.dataset.qRemove); return; }
    if (t.dataset.job) {
      t.disabled = true;
      try {
        await L.retry(() => L.api(`/api/live/bookings/${enc(current.ref)}/job`, { method: 'POST', body: { action: t.dataset.job } }));
        await reload(true);
      } catch (error) { L.alerts.show('Could not update the job', error.message); t.disabled = false; }
      return;
    }
    if (t.matches('.lv-back')) { e.preventDefault(); location.hash = ''; return; }
    if (t.dataset.copy !== undefined) {
      const input = t.parentElement.querySelector('input');
      try { await navigator.clipboard.writeText(input.value); t.textContent = 'Copied'; } catch { input.select(); }
      return;
    }
    if (t.dataset.customerLink) {
      t.disabled = true;
      try {
        const out = await L.api(`/api/live/bookings/${enc(t.dataset.customerLink)}/customer-link`, { method: 'POST', body: {} });
        showLink(t.dataset.customerLink, `${location.origin}/my-booking.html?ref=${enc(out.ref)}#k=${enc(out.key)}`, 'Send this to the customer. It opens their booking page; older links keep working.');
      } catch (error) { L.alerts.show('Could not create the link', error.message); }
      t.disabled = false;
      return;
    }
    if (t.dataset.cleanerLink) {
      if (!confirm('Create a new private link? The cleaner’s old link will stop working.')) return;
      try {
        const out = await L.api(`/api/live/admin/cleaners/${t.dataset.cleanerLink}/link`, { method: 'POST', body: {} });
        showLink(t.dataset.cleanerLink, `${location.origin}/crew.html#t=${enc(out.key)}`, 'Send this to the cleaner. It is shown only once.');
      } catch (error) { L.alerts.show('Could not create the link', error.message); }
      return;
    }
    if (t.dataset.cleanerActive) {
      try {
        await L.api(`/api/live/admin/cleaners/${t.dataset.cleanerActive}/active`, { method: 'POST', body: { active: t.dataset.on === '1' } });
        renderList(true);
      } catch (error) { L.alerts.show('Could not update the cleaner', error.message); }
    }
  });
  main.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.matches('[data-files]') && t.files?.length) {
      const area = $('[data-up-area]', main)?.value || 'general';
      upPrefs.area = area;
      store.set('cleanse-crew-upload', upPrefs);
      ensureUploader().add([...t.files], { phase: upPrefs.phase, area, caption: $('[data-caption]', main)?.value.trim() || '' });
      t.value = '';
      return;
    }
    if (t.matches('[data-room-files]') && t.files?.length) {
      const area = t.dataset.roomFiles;
      roomTab.set(area, t.dataset.roomPhase);
      ensureUploader().add([...t.files], { phase: t.dataset.roomPhase, area, caption: '' });
      t.value = '';
      document.getElementById('lv-upload')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if (t.matches('[data-ref-files]') && t.files?.length) {
      const room = t.dataset.refFiles;
      const left = (current.data.maxReferences || 200) - (current.data.references?.length || 0) - refItems.filter((i) => !['done', 'failed'].includes(i.state)).length;
      const files = [...t.files].slice(0, Math.max(0, left));
      if (files.length < t.files.length) L.alerts.show('Photo limit reached', `This booking can have up to ${current.data.maxReferences} reference photos.`);
      const added = ensureRefUploader().add(files, { room });
      if (t.hasAttribute('data-single') && added.length === 1) added[0].openAfter = true;
      t.value = '';
      return;
    }
    if (t.matches('[data-up-area]')) { upPrefs.area = t.value; store.set('cleanse-crew-upload', upPrefs); return; }
    if (t.dataset.assign) {
      t.disabled = true;
      try { await L.api(`/api/live/bookings/${enc(t.dataset.assign)}/assign`, { method: 'POST', body: { cleanerId: t.value || null } }); L.alerts.show('Cleaner updated', t.selectedOptions[0]?.textContent || ''); }
      catch (error) { L.alerts.show('Could not assign', error.message); }
      t.disabled = false;
    }
  });
  main.addEventListener('submit', async (e) => {
    if (!e.target.matches('[data-add-cleaner]')) return;
    e.preventDefault();
    const f = e.target;
    const err = $('.lv-error', f);
    err.textContent = '';
    try {
      const out = await L.api('/api/live/admin/cleaners', { method: 'POST', body: { name: f.name.value, phone: f.phone.value } });
      await renderList(true);
      showLink('new', `${location.origin}/crew.html#t=${enc(out.key)}`, `Private link for ${out.cleaner.name}. Send it to them; it is shown only once.`);
    } catch (error) { err.textContent = error.message; }
  });
  window.addEventListener('beforeunload', (e) => { if (uploader?.busy || refUploader?.busy) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- cleaner / admin start and routing ---------- */
  async function route() {
    const m = location.hash.match(/^#job=(CL-[0-9A-F]{8})$/i);
    while (modals.length) modals[modals.length - 1].close(true);
    if (!m) {
      current = null;
      await renderList();
      return;
    }
    current = { ref: m[1].toUpperCase(), data: null };
    main.innerHTML = '<p class="lv-loading">Loading job…</p>';
    try { await fetchDetail(); } catch (error) { showError(error.message); return; }
    renderJob();
    window.scrollTo(0, 0);
    $('.lv-title', main)?.focus({ preventScroll: true });
  }
  async function startTeam() {
    const keyName = role === 'admin' ? 'cleanse-admin-token' : 'cleanse-crew-token';
    const read = () => { try { return (role === 'admin' ? sessionStorage : localStorage).getItem(keyName) || ''; } catch { return ''; } };
    const write = (v) => { try { const s = role === 'admin' ? sessionStorage : localStorage; if (v) s.setItem(keyName, v); else s.removeItem(keyName); } catch { /* storage blocked */ } };
    const t = new URLSearchParams(location.hash.slice(1)).get('t');
    if (t && role === 'cleaner') { write(t); history.replaceState(null, '', location.pathname); }
    L.token = read();
    if (!L.token) {
      if (role === 'admin') return adminLogin();
      main.innerHTML = `<section class="lv-card lv-center-card"><h1 class="lv-title" tabindex="-1">Cleaner jobs</h1><p class="lv-muted">Open the private link the office sent you to see your jobs.</p></section>`;
      return;
    }
    try {
      const me = await L.api('/api/live/me');
      if (me.role !== role) throw Object.assign(new Error('This link is for a different page.'), { status: 401 });
      if (role === 'cleaner') store.set('cleanse-crew-name', String(me.name || '').split(' ')[0]);
    } catch (error) {
      if (error.status === 401) { write(''); if (role === 'admin') return adminLogin('That admin token was not accepted.'); }
      showError(error.message);
      return;
    }
    window.addEventListener('hashchange', route);
    await route();
    L.alerts.register();
    connect({});
  }
  function adminLogin(message = '') {
    main.innerHTML = `<section class="lv-card lv-center-card"><h1 class="lv-title" tabindex="-1">Admin sign in</h1>
      <form class="lv-stack" data-login novalidate><label class="lv-field"><span>Admin token</span><input class="lv-input" type="password" name="token" autocomplete="current-password" required></label>
      <button type="submit" class="lv-btn lv-btn-primary">Sign in</button><p class="lv-error" role="alert">${esc(message)}</p></form></section>`;
    $('[data-login]', main).addEventListener('submit', (e) => {
      e.preventDefault();
      const v = e.target.token.value.trim();
      if (!v) return;
      try { sessionStorage.setItem('cleanse-admin-token', v); } catch { /* storage blocked */ }
      startTeam();
    });
  }

  if (role === 'customer') startCustomer(); else startTeam();
})();
