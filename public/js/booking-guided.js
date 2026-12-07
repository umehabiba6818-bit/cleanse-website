/* Cleanse Cleaning booking, GUIDED (book.html; developed in labs/app-showcase/booking-guided, live since 2026-11-26).
 *
 * The same booking as the lab's book.html (public/js/booking.js with the lab's changes: add-ons only, the Special Time
 * Request), asked one question at a time on a big, calm screen:
 *   1 rooms  2 the kind of clean  3 extras  4 date & time  5 how often  6 address  7 contact  8 review and book
 * A question with one answer (the clean, how often) moves on by itself; the others have Continue (Skip for extras).
 * Back, the live estimate and Continue sit in a bar at the bottom; the phone's back button goes to the previous question.
 *
 * Unchanged from the booking it is built from: every field, service, price, discount rule, the deposit, the Stripe card
 * flow, validation, the address check, the payload sent to /api/wizard-bookings, saved progress (same localStorage key,
 * so the chat assistant's "Book this clean" still fills it in) and the confirmation page.
 * Prices come from the shared engine (pricing-engine.js -> quoteWizard) and config/pricing.json ("wizard").
 */
(function () {
  'use strict';

  const C = window.CLEANSE_PRICING;
  const P = window.CleansePricing;
  const I = window.CleanseIcons;
  const PH = window.CleansePhotos;
  const M = window.CleanseMarkup;
  const ROOMS = window.CleanseRooms;
  const root = document.getElementById('cleanse-booking');
  if (!root || !C || !P || !I || !PH || !M || !ROOMS || !C.wizard) return;
  const W = C.wizard;

  const STORE = 'cleanse-wizard-v1';
  const LAST = 'cleanse-last-booking';
  const STEPS = ['Property', 'Personalize', 'Schedule', 'Review & Pay'];
  const READY_STEPS = 4;
  const DONE = 'cleanse-wizard-done';
  // After a booking, the confirmation opens as a new page load at this address: Google Ads counts a conversion when an
  // address containing "booking-confirmed" loads (Tag Manager, 2026-12-07). Keep it a full page load, not an in-page change.
  const CONFIRMED_PATH = '/booking-confirmed';
  const ON_CONFIRMED = location.pathname.replace(/\/$/, '') === CONFIRMED_PATH;
  const PAY = { depositCents: 3000, cancellationHours: 24, ...(W.payments || {}) };
  let payCfg = { enabled: false, publishableKey: null, loaded: false };
  const S = W.schedule || { maxDates: 7, timeSlots: [], routines: [], returning: { tiers: [] } };
  const MAX_DATES = S.maxDates || 7;
  const MAX_AHEAD = C.booking?.maxDaysAhead || 90;
  const AREA = window.CleanseArea;
  const SA = W.serviceArea || {};
  // Reference photos: no small fixed limit; this is only a safety ceiling per booking (config wizard.photos.maxCount).
  const MAX_PHOTOS = W.photos?.maxCount || 200;
  const MAX_INSTR = W.instructions?.maxCount || 10;
  const INSTR_LEN = W.instructions?.maxLength || 200;
  const NOTES_LEN = W.instructions?.notesMaxLength || 2000;

  const $ = (sel, el = root) => el.querySelector(sel);
  const $$ = (sel, el = root) => [...el.querySelectorAll(sel)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const store = {
    get(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked */ } },
  };

  const SERVICES = [...W.packages.map((s) => ({ ...s, group: 'packages' })), ...W.specialty.map((s) => ({ ...s, group: 'specialty' }))];
  const serviceById = (id) => SERVICES.find((s) => s.id === id) || null;
  /* Services that can be added to a booking as extras: all specialty services, plus packages marked addable. */
  const ADDABLE = SERVICES.filter((s) => s.group === 'specialty' || s.addable);
  const isAddable = (id) => ADDABLE.some((s) => s.id === id);
  const MAX_EXTRAS = W.extras?.maxCount || 8;
  const addOnById = (id) => (W.addOns || []).find((a) => a.id === id) || null;
  const roomDefaults = () => Object.fromEntries(W.rooms.map((r) => [r.id, r.default]));

  /* Dates are ISO strings (YYYY-MM-DD) in the business time zone. */
  const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const isoToUTC = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const utcToISO = (t) => new Date(t).toISOString().slice(0, 10);
  const addDays = (iso, n) => utcToISO(isoToUTC(iso) + n * 86400000);
  const daysBetween = (a, b) => Math.round((isoToUTC(b) - isoToUTC(a)) / 86400000);
  const TODAY = todayISO();
  const LAST_DAY = addDays(TODAY, MAX_AHEAD);
  const fmtDate = (iso, opts) => new Date(isoToUTC(iso)).toLocaleDateString('en-CA', { timeZone: 'UTC', ...opts });
  const blankProperty = () => ({ street: '', unit: '', city: W.serviceArea?.defaultCity || 'Toronto', province: W.serviceArea?.defaultProvince || 'ON', postal: '' });

  /* ------------------------------------------------------------------ state */
  let state = {
    view: 'guided', step: 1, serviceId: null, property: blankProperty(), rooms: roomDefaults(), checked: '',
    beforeAfter: W.photos?.beforeAfterDefault !== false, photos: [], instructions: [], notes: '', timeRequest: { time: '', note: '' }, requiredNext: false, addOns: {},
    dates: [], slot: null, routine: 'once', calMonth: TODAY.slice(0, 7),
    contact: { name: '', email: '', phone: '' }, promo: null, saveCard: false, authorized: false, card: null, extras: [],
    clientKey: '', submitting: false, done: null,
  };
  (function restore() {
    const saved = store.get(STORE);
    if (!saved || saved.v !== 1) return;
    if (serviceById(saved.serviceId)) state.serviceId = saved.serviceId;
    state.view = 'guided'; // one question at a time; the address (#rooms …) says which
    state.step = Number.isInteger(saved.step) && saved.step >= 1 && saved.step <= 4 ? saved.step : 1;
    const prop = blankProperty();
    for (const key of Object.keys(prop)) if (typeof saved.property?.[key] === 'string') prop[key] = saved.property[key].slice(0, 120);
    state.property = prop;
    const rooms = roomDefaults();
    for (const r of W.rooms) {
      const n = saved.rooms?.[r.id];
      if (Number.isInteger(n) && n >= r.min && n <= r.max) rooms[r.id] = n;
    }
    state.rooms = rooms;
    if (typeof saved.beforeAfter === 'boolean') state.beforeAfter = saved.beforeAfter;
    state.photos = Array.isArray(saved.photos)
      ? saved.photos.filter((p) => p && typeof p.id === 'string' && typeof p.token === 'string').slice(0, MAX_PHOTOS)
        .map((p) => ({
          key: uid(), id: p.id, token: p.token, name: String(p.name || ''), status: 'done', progress: 1, thumb: '',
          oldThumb: typeof p.thumb === 'string' && p.thumb.startsWith('data:image/') ? p.thumb : '',
          room: typeof p.room === 'string' ? p.room : null,
          marks: Array.isArray(p.marks) ? p.marks.slice(0, M.MAX_MARKS) : [],
          note: typeof p.note === 'string' ? p.note.slice(0, 1000) : '',
          width: Number(p.width) || null, height: Number(p.height) || null,
          dirty: Boolean(p.dirty), sync: p.dirty ? 'pending' : 'saved',
        }))
      : [];
    state.instructions = Array.isArray(saved.instructions)
      ? saved.instructions.filter((i) => i && typeof i.text === 'string' && i.text.trim()).slice(0, MAX_INSTR)
        .map((i) => ({ key: uid(), text: i.text.slice(0, INSTR_LEN), required: Boolean(i.required) }))
      : [];
    if (typeof saved.notes === 'string') state.notes = saved.notes.slice(0, NOTES_LEN);
    // LAB: nothing personalised from an earlier visit is carried into a booking the customer can no longer see it in
    state.photos = []; state.instructions = []; state.notes = ''; state.beforeAfter = W.photos?.beforeAfterDefault !== false;
    // LAB: the special time request (step 3)
    if (saved.timeRequest) state.timeRequest = { time: /^\d{2}:\d{2}$/.test(saved.timeRequest.time || '') ? saved.timeRequest.time : '', note: String(saved.timeRequest.note || '').slice(0, 300) };
    const addOns = {};
    for (const [id, qty] of Object.entries(saved.addOns || {})) {
      const def = addOnById(id);
      if (def && Number.isInteger(qty) && qty >= 1 && qty <= (def.maxQty || 1)) addOns[id] = qty;
    }
    state.addOns = addOns;
    state.dates = Array.isArray(saved.dates)
      ? [...new Set(saved.dates.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= TODAY && d <= LAST_DAY))].sort().slice(0, MAX_DATES)
      : [];
    if (S.timeSlots.some((t) => t.id === saved.slot)) state.slot = saved.slot;
    if (S.routines.some((r) => r.id === saved.routine)) state.routine = saved.routine;
    if (state.dates.length) state.calMonth = state.dates[0].slice(0, 7);
    for (const key of ['name', 'email', 'phone']) if (typeof saved.contact?.[key] === 'string') state.contact[key] = saved.contact[key].slice(0, 120);
    if (saved.promo && typeof saved.promo.code === 'string') state.promo = saved.promo;
    if (typeof saved.saveCard === 'boolean') state.saveCard = saved.saveCard;
    if (typeof saved.clientKey === 'string') state.clientKey = saved.clientKey;
    state.extras = Array.isArray(saved.extras) ? [...new Set(saved.extras.filter((id) => isAddable(id) && id !== state.serviceId))].slice(0, MAX_EXTRAS) : [];
  }());
  (function restoreDone() {
    const done = store.get(DONE);
    if (done && typeof done.reference === 'string' && (location.hash === '#done' || ON_CONFIRMED)) { state.done = done; state.view = 'done'; }
  }());
  // the confirmation address with nothing to confirm on this device (opened directly): start a booking instead
  if (ON_CONFIRMED && !state.done) { location.replace('/book.html'); return; }
  let saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => store.set(STORE, {
      v: 1, view: state.view, step: state.step, serviceId: state.serviceId, property: state.property, rooms: state.rooms,
      beforeAfter: state.beforeAfter,
      // thumbnails live in IndexedDB (photoThumbs), so hundreds of photos never fill localStorage
      photos: state.photos.filter((p) => p.status === 'done' && p.id)
        .map(({ id, token, name, room, marks, note, width, height, dirty }) => ({ id, token, name, room, marks, note, width, height, dirty: Boolean(dirty) })),
      instructions: state.instructions.map(({ text, required }) => ({ text, required })),
      notes: state.notes,
      timeRequest: state.timeRequest,
      addOns: state.addOns,
      dates: state.dates, slot: state.slot, routine: state.routine,
      contact: state.contact, promo: state.promo, saveCard: state.saveCard, clientKey: state.clientKey, extras: state.extras,
    }), 120);
  }

  /* ------------------------------------------------------------------ returning-customer savings */
  function lastBookingDate() {
    const d = store.get(LAST)?.date;
    return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
  }
  /* The tier the chosen (earliest) date qualifies for, or null. */
  function eligibleTier() {
    const last = lastBookingDate();
    if (!last || !state.dates.length) return null;
    const gap = daysBetween(last, state.dates[0]);
    return (S.returning?.tiers || []).find((t) => gap >= t.minDays && gap <= t.maxDays) || null;
  }

  /* ------------------------------------------------------------------ estimate */
  function estimate() {
    const svc = serviceById(state.serviceId);
    if (!svc) return null;
    if (!svc.engine) return { kind: 'quote', label: 'Quote on request', note: 'We price this service after reviewing your details.' };
    try {
      const q = P.quoteWizard(C, {
        service: svc.engine,
        bedrooms: state.rooms.bedrooms,
        bathrooms: state.rooms.bathrooms,
        rooms: state.rooms,
        addOns: Object.entries(state.addOns).map(([id, qty]) => ({ id, qty })),
        // preview only: the server checks the gap against the customer's last COMPLETED clean
        cadencePercent: eligibleTier()?.percent || 0,
        cadenceLabel: eligibleTier() ? `Returning customer, ${eligibleTier().window.toLowerCase()} (${eligibleTier().percent}% off cleaning)` : '',
        coupon: state.promo,
      });
      if (q.quoteOnly) return { kind: 'quote', label: 'Custom quote', note: 'Our team prices this service for your space.' };
      return { kind: 'price', q };
    } catch {
      return { kind: 'quote', label: 'Custom quote', note: 'Our team prices this service for your space.' };
    }
  }
  const money = (cents) => P.formatMoney(cents, { exact: true });
  const wholeMoney = (cents) => P.formatMoney(cents);
  function hrs(hours) {
    const total = Math.round(hours * 60);
    const h = Math.floor(total / 60), m = total % 60;
    if (!h) return `${m} min`;
    return m ? `${h} hr ${m} min` : `${h} hr`;
  }

  /* ------------------------------------------------------------------ guided: one question per screen */
  const QS = [
    { id: 'rooms', kick: 'Your home', title: 'How big is your home?', sub: 'Count the rooms you would like cleaned.' },
    { id: 'service', kick: 'Your clean', title: 'What kind of clean?', sub: 'Prices are for your home, before tax.' },
    { id: 'extras', kick: 'Extras', title: 'Anything extra?', sub: "Optional add-ons. Skip if you don't need any." },
    { id: 'when', kick: 'Date & time', title: 'When should we come?', sub: `Choose one date or up to ${MAX_DATES} dates, then an arrival window. All selected dates use the same arrival window.` },
    { id: 'often', kick: 'Routine', title: 'How often?', sub: 'One time, or make it a routine.' },
    { id: 'where', kick: 'Address', title: 'Where is the clean?', sub: "We'll use the full address and postal code to confirm availability." },
    { id: 'you', kick: 'Your details', title: 'How can we reach you?', sub: 'So we can confirm your booking. No account needed.' },
    { id: 'review', kick: 'Review', title: 'Review and book', sub: 'Tap any line to change it.' },
  ];
  const qIndex = (id) => QS.findIndex((q) => q.id === id);
  let qi = 0; // the question on screen
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // the confirmation is its own view (#done)
  function show(view) {
    state.view = view;
    save();
    render();
    window.scrollTo(0, 0);
    $('[data-focus-title]')?.focus({ preventScroll: true });
  }
  // the phone's back button goes to the previous question
  addEventListener('popstate', () => {
    if (location.hash === '#done' && state.done) { state.view = 'done'; render(); return; }
    const i = qIndex(location.hash.slice(1));
    if (state.view === 'done') { state.view = 'guided'; qi = 0; render(); return; }
    if (i >= 0) goQ(i, { push: false });
  });

  /* ================================================================== 1 SERVICE (was the Services page) */
  // A package's live price for THIS home: the same engine and inputs as the summary (rooms and add-ons), before tax.
  // Specialty services keep their existing wording (quoted by the team).
  function priceFor(s) {
    if (!s.engine) return 'Quote on request';
    try {
      const q = P.quoteWizard(C, {
        service: s.engine, bedrooms: state.rooms.bedrooms, bathrooms: state.rooms.bathrooms, rooms: state.rooms,
        addOns: Object.entries(state.addOns).map(([id, qty]) => ({ id, qty })),
      });
      return q.quoteOnly ? 'Custom quote' : `${money(q.startingSubtotal)} before tax`;
    } catch { return 'Custom quote'; }
  }
  function serviceTile(s, i = 0) {
    const on = s.id === state.serviceId;
    const art = s.image ? `<img src="${esc(s.image)}" alt="" loading="lazy">` : I.service(s.icon);
    const pkg = s.group === 'packages';
    return `<button type="button" class="bf-svc${on ? ' is-on' : ''}${pkg ? '' : ' is-sm'}" data-service="${esc(s.id)}" aria-pressed="${on}">
      <span class="bf-svc-art ci-tile" data-tone="${i % 4}" ${s.tint ? `data-tint style="--tint:${esc(s.tint)}"` : ''}>${art}</span>
      <span class="bf-svc-text"><span class="bf-svc-title">${esc(s.title)}</span>${pkg ? `<span class="bf-svc-desc">${esc(s.description)}</span>` : ''}
        <span class="bf-svc-price" data-price-for="${esc(s.id)}">${esc(priceFor(s))}</span></span>
      <span class="bf-tick" aria-hidden="true">${I.ui('check')}</span>
    </button>`;
  }
  // the packages; specialty services one tap further down (a customer can book one on its own)
  let moreServices = false;
  function serviceBody() {
    const svc = serviceById(state.serviceId);
    const open = moreServices || Boolean(svc && svc.group !== 'packages');
    return `<div class="bf-svc-grid gs-svc">${W.packages.map((s, i) => serviceTile(serviceById(s.id), i)).join('')}</div>
      <div class="gs-links">
        <button type="button" class="bf-textbtn" data-action="included">${I.ui('list')}Compare what's included</button>
        ${open ? '' : `<button type="button" class="bf-textbtn" data-action="more-services" aria-expanded="false">${I.ui('sparkle')}Need a specialty service instead?</button>`}
      </div>
      ${open ? `<h3 class="bf-kick">Specialty services <span>· quoted by our team</span></h3>
        <div class="bf-svc-grid is-sm gs-svc-sm">${W.specialty.map((s, i) => serviceTile(serviceById(s.id), i)).join('')}</div>` : ''}`;
  }
  function includedDialogHtml() {
    return `<dialog class="bw-dialog" id="bw-included" aria-labelledby="bw-included-title">
        <div class="bw-dialog-head"><h2 id="bw-included-title">What's included</h2><button type="button" class="bw-icon-btn" data-action="close-dialog" aria-label="Close">${I.ui('close')}</button></div>
        <div class="bw-dialog-body">${W.packages.map((p) => `<section class="bw-inc"><h3>${esc(p.title)}</h3><ul>${(p.included || []).map((i) => `<li>${I.ui('check')}${esc(i)}</li>`).join('')}</ul></section>`).join('')}</div>
      </dialog>`;
  }

  function field(id, label, { value = '', placeholder = '', type = 'text', icon = '', optional = false, attrs = '' } = {}) {
    return `<div class="bw-field" data-field="${id}">
      <label for="bw-${id}">${esc(label)}${optional ? ' <span class="bw-optional">(optional)</span>' : ''}</label>
      <div class="bw-input${icon ? ' has-icon' : ''}">${icon ? I.ui(icon) : ''}<input id="bw-${id}" name="${id}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${attrs} aria-describedby="bw-err-${id}"></div>
      <p class="bw-err" id="bw-err-${id}" role="alert"></p>
    </div>`;
  }

  /* ================================================================== the rooms (the first question) and the address */
  const BIG_ROOMS = ['bedrooms', 'bathrooms'];
  // bedrooms and bathrooms, large; every other space is a compact row underneath
  function roomBig(r) {
    const n = state.rooms[r.id];
    const one = r.label.replace(/s$/, '').toLowerCase();
    return `<div class="gs-room${n > 0 ? ' has-count' : ''}" data-room="${r.id}" data-size="big" data-icon="${r.icon}">
      <span class="gs-room-ico bf-room-ico ic-tile${n > 0 ? '' : ' ic-soft'}">${I.room(r.icon)}</span>
      <span class="gs-room-name" id="bw-room-${r.id}">${esc(r.label)}</span>
      <div class="bw-stepper gs-stepper" role="group" aria-labelledby="bw-room-${r.id}">
        <button type="button" class="bw-step-btn" data-room-delta="-1" aria-label="Remove one ${esc(one)}" ${n <= r.min ? 'disabled' : ''}>${I.ui('minus')}</button>
        <output class="gs-count" aria-live="polite">${n}</output>
        <button type="button" class="bw-step-btn is-add" data-room-delta="1" aria-label="Add one ${esc(one)}" ${n >= r.max ? 'disabled' : ''}>${I.ui('plus')}</button>
      </div>
    </div>`;
  }
  function roomsBody() {
    const big = W.rooms.filter((r) => BIG_ROOMS.includes(r.id));
    const rest = W.rooms.filter((r) => !BIG_ROOMS.includes(r.id));
    return `<div class="gs-rooms-big">${big.map(roomBig).join('')}</div>
      <h3 class="bf-kick gs-rooms-k">Other spaces</h3>
      <div class="bf-rooms gs-rooms-rest">${rest.map((r) => roomCard(r)).join('')}</div>`;
  }
  function whereBody() {
    const p = state.property;
    const provinces = W.serviceArea?.provinces || ['ON'];
    return `<div class="bf-addr gs-form">
        ${field('street', 'Street address', { value: p.street, placeholder: 'Start typing, e.g. 123 Main St', icon: 'pin', attrs: 'autocomplete="address-line1" required' })}
        <div class="bf-row">
          ${field('unit', 'Unit / apt', { value: p.unit, placeholder: 'e.g. Unit 4B', optional: true, attrs: 'autocomplete="address-line2"' })}
          ${field('city', 'City', { value: p.city, placeholder: 'e.g. Mississauga', attrs: 'autocomplete="address-level2" required' })}
        </div>
        <div class="bf-row">
          <div class="bw-field" data-field="province"><label for="bw-province">Province</label><div class="bw-input"><select id="bw-province" name="province" autocomplete="address-level1">${provinces.map((code) => `<option ${code === p.province ? 'selected' : ''}>${esc(code)}</option>`).join('')}</select></div></div>
          ${field('postal', 'Postal code', { value: p.postal, placeholder: 'M5V 2T6', optional: true, attrs: 'autocomplete="postal-code" autocapitalize="characters" maxlength="8"' })}
        </div>
        <p class="bw-check" id="bw-check" role="status">${state.checked && state.checked === addressKey() ? checkMessage() : ''}</p>
        <p class="bf-fine">We'll save this property on this device for faster rebooking.</p>
      </div>`;
  }

  function roomCard(r) {
    const n = state.rooms[r.id];
    const one = r.label.replace(/s$/, '').replace(/Rooms\/Areas$/, 'room or area').toLowerCase();
    return `<div class="bf-room${n > 0 ? ' has-count' : ''}" data-room="${r.id}" data-icon="${r.icon}">
      <span class="bf-room-ico ic-tile${n > 0 ? '' : ' ic-soft'}">${I.room(r.icon)}</span>
      <span class="bf-room-text"><span class="bf-room-name" id="bw-room-${r.id}">${esc(r.label)}</span><span class="bf-room-sub">${esc(r.sub)}</span></span>
      <div class="bw-stepper" role="group" aria-labelledby="bw-room-${r.id}">
        <button type="button" class="bw-step-btn" data-room-delta="-1" aria-label="Remove one ${esc(one)}" ${n <= r.min ? 'disabled' : ''}>${I.ui('minus')}</button>
        <output class="bw-count" aria-live="polite">${n}</output>
        <button type="button" class="bw-step-btn is-add" data-room-delta="1" aria-label="Add one ${esc(one)}" ${n >= r.max ? 'disabled' : ''}>${I.ui('plus')}</button>
      </div>
    </div>`;
  }

  /* ================================================================== extras: the add-on services (in the lab only the add-ons
     stay in booking; photos, notes and instructions are in the Cleanse app), and specialty services to add */
  function specialtyChipsHtml() {
    const addable = ADDABLE.filter((s) => s.id !== state.serviceId);
    return `<h3 class="bf-kick">Add a specialty service <span>· quoted by our team</span></h3>
      <div class="bf-chips" role="group" aria-label="Specialty services to add">${addable.map((s) => {
        const on = state.extras.includes(s.id);
        return `<button type="button" class="bf-chip${on ? ' is-on' : ''}" data-extra-toggle="${esc(s.id)}" aria-pressed="${on}" ${!on && state.extras.length >= MAX_EXTRAS ? 'disabled' : ''}>${on ? I.ui('check') : I.ui('plus')}<span>${esc(s.title)}</span></button>`;
      }).join('')}</div>
      ${state.extras.length ? `<p class="bw-fine">${I.ui('info')}<span>Specialty services are priced by our team after we review your details, and are added to this same booking. Nothing extra is charged online.</span></p>` : ''}`;
  }
  function extrasBody() {
    return `<div class="bw-addons bf-addons">${(W.addOns || []).map(addOnCard).join('')}</div>
      ${serviceById(state.serviceId) ? `<div class="bf-addsvc gs-addsvc" id="bw-combo">${specialtyChipsHtml()}</div>` : ''}`;
  }

  function beforeAfterCard() {
    return `<section class="bw-card bw-ba${state.beforeAfter ? ' is-on' : ''}" id="bw-ba">
      <span class="bw-ba-ico">${I.ui('camera')}</span>
      <div class="bw-ba-text">
        <h3 id="bw-ba-title">Require Before &amp; After Photos</h3>
        <p id="bw-ba-desc">When required, cleaners will document their work before and after this booking.</p>
        <span class="bw-badge">${state.beforeAfter ? 'Required' : 'Not required'}</span>
      </div>
      <button type="button" class="bw-switch" role="switch" aria-checked="${state.beforeAfter}" aria-labelledby="bw-ba-title" aria-describedby="bw-ba-desc" data-action="toggle-ba"><span></span></button>
    </section>`;
  }

  /* ---------- reference photos: one section per room of this booking ---------- */
  const roomPlan = () => [...ROOMS.plan(W.rooms, state.rooms), ROOMS.GENERAL];
  const roomById = (id) => roomPlan().find((r) => r.id === id) || null;
  const orphanPhotos = () => state.photos.filter((p) => !roomById(p.room));
  const ORPHAN = { id: '__orphan', label: 'Photos to move', icon: 'extra' };
  function refsSummary() {
    const n = state.photos.length;
    if (!n) return 'No photos yet. Pick a room below.';
    const rooms = new Set(state.photos.map((p) => p.room)).size;
    const marked = state.photos.filter((p) => p.marks.length || p.note).length;
    const busy = state.photos.filter((p) => p.status === 'queued' || p.status === 'uploading').length;
    return `${n} photo${n === 1 ? '' : 's'} in ${rooms} room${rooms === 1 ? '' : 's'} · ${marked} with marks or instructions${busy ? ` · uploading ${busy}…` : ''}`;
  }
  function tileHtml(p, n, label) {
    const pct = Math.round((p.progress || 0) * 100);
    const ar = p.width && p.height ? `${p.width}/${p.height}` : '4/3';
    const text = p.note || p.marks.find((m) => m.comment)?.comment || '';
    const canOpen = Boolean(p.id || p.blob || p.file);
    return `<li class="bw-rtile is-${p.status}" data-photo="${p.key}">
      <button type="button" class="bw-rtile-open" data-action="ref-open" ${canOpen ? '' : 'disabled'} aria-label="${esc(label)} photo ${n}${p.marks.length ? `, ${p.marks.length} mark${p.marks.length === 1 ? '' : 's'}` : ''}${p.note ? ', with instructions' : ''}. Open to view full size, mark and add instructions">
        <span class="bw-rtile-img" style="--ar:${ar}">${p.thumb ? `<img src="${esc(p.thumb)}" alt="" decoding="async">` : `<span class="bw-photo-ph">${I.ui('image')}</span>`}${p.marks.length ? `<span class="bw-rtile-layer pm-small">${M.layer(p, p.marks)}</span>` : ''}</span>
      </button>
      <span class="bw-rtile-cap">${p.marks.length ? `<span class="bw-rtile-n" aria-hidden="true">${p.marks.length}</span>` : ''}<span class="bw-rtile-txt">${text ? esc(text) : (p.status === 'done' ? 'Tap to mark' : '')}</span></span>
      ${p.status === 'uploading' || p.status === 'queued' ? `<span class="bw-photo-progress" style="--p:${pct}"><span>${p.status === 'queued' ? 'Waiting' : p.error ? esc(p.error) : `${pct}%`}</span></span>` : ''}
      ${p.status === 'error' ? `<span class="bw-photo-error">${esc(p.error)} ${p.blob || p.file ? '<button type="button" data-action="photo-retry">Retry</button>' : ''}</span>` : ''}
      ${p.status === 'done' && p.sync === 'error' ? `<span class="bw-rtile-sync">Marks not saved <button type="button" data-action="photo-retry">Retry</button></span>` : ''}
      ${p.status === 'done' && p.sync === 'saving' ? '<span class="bw-rtile-saving" aria-hidden="true"></span>' : ''}
      <button type="button" class="bw-photo-x" data-action="photo-remove" aria-label="Delete ${esc(label)} photo ${n}">${I.ui('close')}</button>
    </li>`;
  }
  function roomHtml(r, list) {
    const orphan = r.id === ORPHAN.id;
    return `<div class="bw-rroom${list.length ? ' has-photos' : ''}${orphan ? ' is-orphan' : ''}" data-rroom="${esc(r.id)}">
      <div class="bw-rroom-head">
        <span class="bw-rroom-ico ic-tile${list.length ? '' : ' ic-soft'}">${I.room(r.icon || 'extra')}</span>
        <div class="bw-rroom-name"><b>${esc(r.label)}</b><span>${list.length ? `${list.length} photo${list.length === 1 ? '' : 's'}` : 'No photos yet'}</span></div>
        ${orphan ? '' : `<div class="bw-rroom-btns">
          <button type="button" class="bw-rbtn" data-action="ref-camera" data-room="${esc(r.id)}" aria-label="Take a photo of the ${esc(r.label)}">${I.ui('camera')}<span>Take a Photo</span></button>
          <label class="bw-rbtn">${I.ui('image')}<span>Upload a Photo</span><input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/*" multiple data-ref-upload="${esc(r.id)}" aria-label="Upload photos of the ${esc(r.label)}"></label>
        </div>`}
      </div>
      ${orphan ? '<p class="bw-rroom-warn">These photos are filed under rooms that are no longer in your booking. Open each one to choose a room, or delete it.</p>' : ''}
      ${list.length ? `<ul class="bw-rgrid" aria-label="${esc(r.label)} photos">${list.map((p, i) => tileHtml(p, i + 1, r.label)).join('')}</ul>` : ''}
    </div>`;
  }
  function roomsHtml() {
    const orphans = orphanPhotos();
    return roomPlan().map((r) => roomHtml(r, state.photos.filter((p) => p.room === r.id))).join('')
      + (orphans.length ? roomHtml(ORPHAN, orphans) : '');
  }

  function instructionsHtml() {
    return state.instructions.map((i) => `<li class="bw-instr" data-instr="${i.key}">
      <span class="bw-instr-text">${esc(i.text)}</span>
      ${i.required ? '<span class="bw-badge is-strong">Required</span>' : ''}
      <button type="button" class="bw-icon-btn bw-instr-x" data-action="instr-remove" aria-label="Remove instruction: ${esc(i.text)}">${I.ui('close')}</button>
    </li>`).join('');
  }

  function addOnCard(a) {
    const qty = state.addOns[a.id] || 0;
    const on = qty > 0;
    const unitCents = P.addOnUnitCents(C, a.id) || 0; // planned hours x hourly rate
    const price = a.unit ? `${money(unitCents)} per ${esc(a.unit)}` : money(unitCents);
    return `<div class="bw-addon ic-hover${on ? ' is-on' : ''}" data-addon="${a.id}">
      <label class="bw-addon-main">
        <span class="bw-addon-ico ic-tile${on ? '' : ' ic-soft'}">${I.addon(a.icon)}</span>
        <span class="bw-addon-text"><span class="bw-addon-title">${esc(a.title)}</span><span class="bw-addon-desc">${esc(a.description)}</span></span>
        <input type="checkbox" class="bw-check-input" data-addon-toggle ${on ? 'checked' : ''} aria-describedby="bw-addon-price-${a.id}">
        <span class="bw-checkbox" aria-hidden="true">${I.ui('check')}</span>
      </label>
      <div class="bw-addon-foot">
        <span class="bw-addon-price" id="bw-addon-price-${a.id}">${price}</span>
        ${a.unit && on ? `<div class="bw-stepper is-small" role="group" aria-label="Number of ${esc(a.unit)}s">
          <button type="button" class="bw-step-btn" data-addon-delta="-1" aria-label="One fewer ${esc(a.unit)}" ${qty <= 1 ? 'disabled' : ''}>${I.ui('minus')}</button>
          <output class="bw-count" aria-live="polite">${qty}</output>
          <button type="button" class="bw-step-btn is-add" data-addon-delta="1" aria-label="One more ${esc(a.unit)}" ${qty >= a.maxQty ? 'disabled' : ''}>${I.ui('plus')}</button>
        </div>` : ''}
        ${on && a.unit ? `<span class="bw-addon-sum">${money(unitCents * qty)}</span>` : ''}
      </div>
    </div>`;
  }

  /* ---------- reference photos: rendering ---------- */
  function renderPhotos() {
    const host = $('#bw-rlist');
    if (host) host.innerHTML = roomsHtml();
    refreshPhotoBits();
  }
  function renderRoom(id) {
    const r = roomById(id);
    const el = r ? $(`[data-rroom="${CSS.escape(id)}"]`) : null;
    if (!el) { renderPhotos(); return; }
    const focusKey = document.activeElement?.closest?.('[data-photo]')?.dataset.photo;
    const focusAction = document.activeElement?.dataset?.action;
    el.outerHTML = roomHtml(r, state.photos.filter((p) => p.room === id));
    if (focusKey) $(`[data-photo="${focusKey}"] [data-action="${focusAction || 'ref-open'}"]`)?.focus({ preventScroll: true });
    refreshPhotoBits();
  }
  function refreshPhotoBits() {
    const sum = $('#bw-refs-sum');
    if (sum) sum.textContent = refsSummary();
    save();
    if (state.step === 4) updateBar();
  }
  function updateProgress(photo) {
    const ring = $(`[data-photo="${photo.key}"] .bw-photo-progress`);
    if (!ring) return;
    const pct = Math.round((photo.progress || 0) * 100);
    ring.style.setProperty('--p', pct);
    ring.firstElementChild.textContent = `${pct}%`;
  }

  /* thumbnails kept on this device (IndexedDB), so a refresh shows them without downloading every photo again */
  const photoThumbs = (() => {
    let dbp = null;
    const open = () => {
      if (!dbp) {
        dbp = new Promise((resolve, reject) => {
          const r = indexedDB.open('cleanse-booking-photos', 1);
          r.onupgradeneeded = () => r.result.createObjectStore('thumbs');
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        });
      }
      return dbp;
    };
    const run = (mode, fn) => open().then((db) => new Promise((resolve, reject) => {
      const t = db.transaction('thumbs', mode);
      const req = fn(t.objectStore('thumbs'));
      t.oncomplete = () => resolve(req?.result);
      t.onerror = () => reject(t.error);
    }));
    return {
      get: (id) => run('readonly', (st) => st.get(id)).catch(() => null),
      set: (id, v) => run('readwrite', (st) => st.put(v, id)).catch(() => {}),
      del: (id) => run('readwrite', (st) => st.delete(id)).catch(() => {}),
    };
  })();
  async function makeThumb(blob) {
    const bmp = await createImageBitmap(blob);
    const sc = Math.min(1, 320 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * sc);
    c.height = Math.round(bmp.height * sc);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const out = { thumb: c.toDataURL('image/jpeg', 0.72), width: bmp.width, height: bmp.height };
    bmp.close?.();
    return out;
  }
  // full-size image for the editor: the photo still in memory, or the uploaded original (needs the upload token)
  const fullUrls = new Map();
  function photoSrc(p) {
    const key = p.id || p.key;
    if (fullUrls.has(key)) return fullUrls.get(key);
    let pr;
    if (p.blob || p.file) pr = Promise.resolve(URL.createObjectURL(p.blob || p.file));
    else {
      pr = fetch(`/api/uploads/${encodeURIComponent(p.id)}`, { headers: { 'X-Upload-Token': p.token }, cache: 'no-store' }).then((res) => {
        if (res.status === 404) throw new Error('This photo has expired. Please delete it and add it again.');
        if (!res.ok) throw new Error('Could not load this photo. Check your connection and try again.');
        return res.blob();
      }).then((b) => URL.createObjectURL(b));
    }
    pr.catch(() => fullUrls.delete(key));
    fullUrls.set(key, pr);
    return pr;
  }
  // after a refresh: thumbnails from this device, else from the uploaded original; unsaved marks are sent again
  async function restorePhotos() {
    for (const p of state.photos) {
      if (p.thumb || p.status !== 'done') continue;
      let thumb = p.oldThumb || await photoThumbs.get(p.id);
      if (!thumb) {
        try {
          const res = await fetch(`/api/uploads/${encodeURIComponent(p.id)}`, { headers: { 'X-Upload-Token': p.token }, cache: 'no-store' });
          if (res.status === 404) { p.status = 'error'; p.error = 'This photo expired. Delete it and add it again.'; renderRoom(p.room); continue; }
          if (!res.ok) continue;
          const t = await makeThumb(await res.blob());
          thumb = t.thumb;
          if (!p.width) { p.width = t.width; p.height = t.height; }
        } catch { continue; }
      }
      p.thumb = thumb;
      delete p.oldThumb;
      photoThumbs.set(p.id, thumb);
      if (state.step === 2) renderRoom(p.room);
    }
    for (const p of state.photos) if (p.dirty && p.status === 'done') syncMarkup(p);
  }

  /* ---------- reference photos: upload queue (2 at a time, retries when the connection drops) ---------- */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const transient = (e) => e.network || !e.status || e.status >= 500 || e.status === 429;
  let activeUploads = 0;
  function pumpUploads() {
    while (activeUploads < 2) {
      const next = state.photos.find((p) => p.status === 'queued');
      if (!next) break;
      uploadPhoto(next);
    }
  }
  async function uploadPhoto(photo) {
    activeUploads += 1;
    photo.status = 'uploading';
    photo.progress = 0;
    photo.error = '';
    renderRoom(photo.room);
    try {
      if (!photo.blob) {
        const prepared = await PH.prepare(photo.file);
        photo.blob = prepared.blob;
        photo.thumb = prepared.thumb || photo.thumb;
        photo.file = null;
        renderRoom(photo.room);
      }
      let result;
      for (let attempt = 0; ; attempt += 1) {
        try {
          result = await PH.send(photo.blob, photo.name, (v) => { photo.progress = v; updateProgress(photo); });
          break;
        } catch (error) {
          if (!transient(error) || attempt >= 4 || !state.photos.includes(photo)) throw error;
          photo.error = navigator.onLine === false ? 'Offline · will retry' : 'Retrying…';
          updateProgress(photo);
          const ring = $(`[data-photo="${photo.key}"] .bw-photo-progress span`);
          if (ring) ring.textContent = photo.error;
          if (navigator.onLine === false) await new Promise((r) => addEventListener('online', r, { once: true }));
          else await sleep(1500 * 2 ** attempt);
          photo.error = '';
        }
      }
      if (!state.photos.includes(photo)) { PH.discard(result.id, result.token); return; }
      photo.id = result.id;
      photo.token = result.token;
      if (result.width && result.height) { photo.width = result.width; photo.height = result.height; }
      photo.status = 'done';
      photo.progress = 1;
      photo.blob = null; // the original is on the server now; keep memory low for big collections
      if (photo.thumb) photoThumbs.set(photo.id, photo.thumb);
      if (photo.dirty) syncMarkup(photo);
    } catch (error) {
      photo.status = 'error';
      photo.error = error.message || 'Upload failed.';
    } finally {
      activeUploads -= 1;
      if (state.photos.includes(photo)) renderRoom(photo.room);
      pumpUploads();
    }
  }
  function addFiles(files, room) {
    const err = $('#bw-err-photos');
    if (err) err.textContent = '';
    if (!roomById(room)) room = roomPlan()[0].id;
    const problems = [];
    let added = 0;
    for (const file of files) {
      if (state.photos.length >= MAX_PHOTOS) { problems.push(`A booking can have up to ${MAX_PHOTOS} photos.`); break; }
      const looksImage = (file.type || '').startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name || '');
      if (!looksImage) { problems.push(`${file.name} isn't a photo. Please use JPG, PNG or WEBP.`); continue; }
      if (file.size > PH.maxBytes * 4) { problems.push(`${file.name} is too large.`); continue; }
      state.photos.push({
        key: uid(), name: file.name || 'Camera photo', room, file, blob: null, thumb: '', status: 'queued', progress: 0,
        marks: [], note: '', width: null, height: null, dirty: false, sync: 'saved',
      });
      added += 1;
    }
    if (problems.length && err) err.textContent = problems.join(' ');
    renderRoom(room);
    pumpUploads();
    return added;
  }
  function removePhoto(key) {
    const index = state.photos.findIndex((p) => p.key === key);
    if (index < 0) return;
    const [photo] = state.photos.splice(index, 1);
    PH.discard(photo.id, photo.token);
    if (photo.id) photoThumbs.del(photo.id);
    if (roomById(photo.room)) renderRoom(photo.room); else renderPhotos();
  }

  /* ---------- reference photos: marks and instructions, saved on the server with the photo ---------- */
  async function syncMarkup(photo) {
    photo.dirty = true;
    if (photo.status !== 'done' || !photo.id) { photo.sync = 'pending'; save(); return; }
    const rev = (photo.rev = (photo.rev || 0) + 1);
    photo.sync = 'saving';
    if (state.step === 4) updateBar();
    for (let attempt = 0; ; attempt += 1) {
      try {
        const res = await fetch(`/api/uploads/${encodeURIComponent(photo.id)}/markup`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Upload-Token': photo.token },
          body: JSON.stringify({ room: roomById(photo.room) ? photo.room : null, marks: photo.marks, note: photo.note }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw Object.assign(new Error(body.error || 'Your marks could not be saved.'), { status: res.status });
        if (rev === photo.rev) { photo.sync = 'saved'; photo.dirty = false; }
        break;
      } catch (error) {
        if (rev !== photo.rev) return; // a newer save took over
        if (!transient(error) || attempt >= 4) {
          photo.sync = 'error';
          if (error.status === 404) { photo.status = 'error'; photo.error = 'This photo expired. Delete it and add it again.'; }
          break;
        }
        if (navigator.onLine === false) await new Promise((r) => addEventListener('online', r, { once: true }));
        else await sleep(1000 * 2 ** attempt);
      }
    }
    if (state.photos.includes(photo)) renderRoom(photo.room);
  }

  /* ---------- reference photos: full-screen viewer + editor ---------- */
  let photoSheet = null;
  function openPhoto(key) {
    const p = state.photos.find((x) => x.key === key);
    if (!p) return;
    const plan = roomPlan();
    const room = roomById(p.room);
    const n = state.photos.filter((x) => x.room === p.room).indexOf(p) + 1;
    photoSheet = M.sheet(`${room ? room.label : 'Choose a room'} · Photo ${n}`, { onClose: () => { photoSheet = null; } });
    M.editor(photoSheet.body, {
      image: () => photoSrc(p), photo: { width: p.width, height: p.height }, alt: `${room ? room.label : 'Room'} photo ${n}`,
      marks: p.marks, note: p.note, rooms: plan, room: room ? p.room : plan[0].id,
      noteLabel: 'Instructions for this photo',
      notePlaceholder: 'e.g. Please pay extra attention to this section. It needs a thorough cleaning.',
      commentPlaceholder: 'What should the cleaner do here?',
      submitLabel: 'Save', busyLabel: 'Saving…', deleteLabel: 'Delete photo',
      onCancel: () => photoSheet?.close(),
      onDelete: () => { removePhoto(p.key); photoSheet?.close(); },
      onSubmit: ({ marks, note, room: newRoom, width, height }) => {
        const moved = newRoom !== p.room;
        p.marks = marks;
        p.note = note;
        p.room = newRoom;
        if (width && height && !p.width) { p.width = width; p.height = height; }
        photoSheet?.close();
        if (moved) renderPhotos(); else renderRoom(p.room);
        syncMarkup(p);
        $(`[data-photo="${p.key}"] [data-action="ref-open"]`)?.focus();
      },
    });
  }

  /* ---------- Take a Photo: the phone's own camera, or a live camera panel on a computer ---------- */
  let stream = null;
  function stopCamera() {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }
  function takePhoto(room) {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (coarse || !navigator.mediaDevices?.getUserMedia) {
      const input = $('#bw-cam-fallback');
      input.dataset.room = room;
      input.click();
      return;
    }
    openCameraPanel(room);
  }
  async function openCameraPanel(room) {
    const r = roomById(room);
    let taken = 0;
    photoSheet = M.sheet(`Take a Photo · ${r.label}`, { onClose: () => { stopCamera(); photoSheet = null; $(`[data-action="ref-camera"][data-room="${CSS.escape(room)}"]`)?.focus(); } });
    const panel = photoSheet;
    panel.body.innerHTML = `<div class="bw-camsheet">
      <div class="bw-cam" id="bw-cam" data-state="idle">
        <video class="bw-cam-video" playsinline muted aria-label="Camera preview"></video>
        <span class="bw-cam-label">${I.ui('camera')}${esc(r.label)}</span>
        <p class="bw-cam-msg" role="status">Opening camera…</p>
        <button type="button" class="bw-shutter bw-cam-shoot" data-cam="shoot" aria-label="Take photo" disabled><span></span></button>
      </div>
      <p class="bw-camsheet-count" aria-live="polite">Photos go straight into ${esc(r.label)}. Take as many as you like.</p>
      <div class="bw-camsheet-actions">
        <label class="bw-btn-secondary bw-camsheet-up">${I.ui('image')}Upload instead<input type="file" class="sr-only" accept="image/*" multiple data-cam-upload></label>
        <button type="button" class="bw-btn-primary" data-cam="done">Done</button>
      </div></div>`;
    const cam = panel.body.querySelector('.bw-cam');
    const video = panel.body.querySelector('video');
    const msg = panel.body.querySelector('.bw-cam-msg');
    const count = panel.body.querySelector('.bw-camsheet-count');
    const shoot = panel.body.querySelector('[data-cam="shoot"]');
    panel.body.addEventListener('click', async (e) => {
      const t = e.target.closest('[data-cam]');
      if (!t) return;
      if (t.dataset.cam === 'done') { panel.close(); return; }
      if (!video.videoWidth) return;
      const c = document.createElement('canvas');
      c.width = video.videoWidth;
      c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0);
      const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
      if (!blob) return;
      cam.classList.remove('is-flash');
      void cam.offsetWidth;
      cam.classList.add('is-flash');
      if (addFiles([new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' })], room)) {
        taken += 1;
        count.textContent = `${taken} photo${taken === 1 ? '' : 's'} added to ${r.label}. Tap Done when you're finished.`;
      }
    });
    panel.body.addEventListener('change', (e) => {
      if (!e.target.matches('[data-cam-upload]') || !e.target.files?.length) return;
      addFiles([...e.target.files], room);
      panel.close();
    });
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false });
      if (!panel.el.isConnected) { stopCamera(); return; }
      video.srcObject = stream;
      await video.play().catch(() => {});
      cam.dataset.state = 'live';
      msg.textContent = '';
      shoot.disabled = false;
      shoot.focus();
    } catch (error) {
      stopCamera();
      msg.textContent = error?.name === 'NotAllowedError'
        ? 'Camera access was blocked. You can allow it in your browser settings, or upload photos instead.'
        : 'No camera is available. You can upload photos instead.';
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); });

  /* ---------- instructions ---------- */
  function addInstruction() {
    const input = $('#bw-instr');
    const err = $('#bw-err-instr');
    const text = input.value.trim().replace(/\s+/g, ' ');
    err.textContent = '';
    if (!text) { err.textContent = 'Type an instruction first.'; input.focus(); return; }
    if (state.instructions.length >= MAX_INSTR) { err.textContent = `You can add up to ${MAX_INSTR} instructions.`; return; }
    state.instructions.push({ key: uid(), text: text.slice(0, INSTR_LEN), required: state.requiredNext });
    input.value = '';
    $('#bw-instr-list').innerHTML = instructionsHtml();
    input.focus();
    save();
  }

  /* ================================================================== LAB: SPECIAL TIME REQUEST (step 3)
   * Not a module: server.mjs inserts this fragment into its copy of public/js/booking.js, inside the booking script, so
   * it uses the same state, save(), $, esc, I and root.
   *
   * Optional. A customer whose time is not among the arrival windows can ask for a specific arrival time and explain
   * why. It is a request, subject to availability and confirmation by the team. It is saved with the booking in its
   * notes (the booking server already stores them; staff screens show them as "Customer instructions"), so no change
   * to the server is needed. The booking can continue without it. */
  const TREQ_NOTE_LEN = 300;
  const treqOn = () => Boolean(state.timeRequest.time || state.timeRequest.note.trim());
  function treqClock(t) {
    if (!/^\d{2}:\d{2}$/.test(t || '')) return '';
    const [h, m] = t.split(':').map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  }
  function treqSummary() {
    const t = treqClock(state.timeRequest.time), n = state.timeRequest.note.trim();
    return [t ? `Around ${t}` : '', n].filter(Boolean).join(' · ');
  }
  // what the team reads in the booking
  function treqNotes() {
    if (!treqOn()) return '';
    const t = treqClock(state.timeRequest.time), n = state.timeRequest.note.trim();
    return ['Special time request (preferred arrival, subject to availability and confirmation)', t ? `Preferred arrival: around ${t}` : '', n ? `Details: ${n}` : ''].filter(Boolean).join('\n');
  }
  const bookingNotes = () => [state.notes.trim(), treqNotes()].filter(Boolean).join('\n\n').slice(0, NOTES_LEN);
  function treqFootHtml() {
    return treqOn()
      ? `<span class="bw-treq-ok">${I.ui('check')}<span>Request added: ${esc(treqSummary())}</span></span><button type="button" class="bw-link" data-action="treq-clear">Clear</button>`
      : '<span>Optional. You can continue without it.</span>';
  }
  function timeRequestHtml() {
    const r = state.timeRequest;
    return `<section class="bw-treq${treqOn() ? ' is-on' : ''}" id="bw-treq" aria-labelledby="bw-treq-title">
      <div class="bw-treq-head"><span class="bw-treq-ico">${I.ui('clock')}</span><div>
        <h3 class="bw-treq-t" id="bw-treq-title">Special Time Request</h3>
        <p class="bw-treq-sub" id="bw-treq-desc">Not seeing the time you need? Ask for a preferred arrival time. It's a request, subject to availability and confirmation by our team.</p>
      </div></div>
      <div class="bw-treq-row">
        <label class="bw-treq-field"><span>Preferred arrival</span><span class="bw-input"><input type="time" id="bw-treq-time" step="900" value="${esc(r.time)}" aria-describedby="bw-treq-desc"></span></label>
        <label class="bw-treq-field"><span>Your request</span><span class="bw-input"><input type="text" id="bw-treq-note" maxlength="${TREQ_NOTE_LEN}" placeholder="e.g. I would prefer an arrival around 9:30 AM." value="${esc(r.note)}" aria-describedby="bw-treq-desc"></span></label>
      </div>
      <p class="bw-treq-foot" id="bw-treq-foot" aria-live="polite">${treqFootHtml()}</p>
    </section>`;
  }
  function treqRefresh() {
    $('#bw-treq')?.classList.toggle('is-on', treqOn());
    const foot = $('#bw-treq-foot');
    if (foot) foot.innerHTML = treqFootHtml();
  }
  root.addEventListener('input', (event) => {
    const el = event.target;
    if (el.id === 'bw-treq-time') state.timeRequest.time = el.value;
    else if (el.id === 'bw-treq-note') state.timeRequest.note = el.value.slice(0, TREQ_NOTE_LEN);
    else return;
    treqRefresh();
    save();
    updateBar(); // the summary lists the request
  });
  root.addEventListener('click', (event) => {
    if (!event.target.closest('[data-action="treq-clear"]')) return;
    state.timeRequest = { time: '', note: '' };
    save();
    updateBar();
    const box = $('#bw-treq');
    if (box) box.outerHTML = timeRequestHtml();
    $('#bw-treq-time')?.focus();
  });

  /* ================================================================== date & time, and how often */
  function whenBody() {
    return `<div class="bf-when gs-when">
        <div class="bf-when-cal">
          <div class="bw-cal bf-cal" id="bw-cal" aria-label="Choose dates">${calendarHtml()}</div>
          <div class="bw-picked bf-picked" id="bw-picked" aria-live="polite">${pickedHtml()}</div>
        </div>
        <div class="bf-when-side">
          <section aria-labelledby="bw-slot-title">
            <h3 class="bf-kick" id="bw-slot-title">Select a time slot</h3>
            <div class="bw-slots" role="radiogroup" aria-labelledby="bw-slot-title">${S.timeSlots.map((t) => `<button type="button" class="bw-slot" role="radio" aria-checked="${state.slot === t.id}" data-slot="${esc(t.id)}">${esc(t.label)}</button>`).join('')}</div>
          </section>
          <details class="bf-more bf-treq-box"${treqOn() ? ' open' : ''}><summary><span>Not seeing the time you need? <b>Special Time Request</b></span></summary>${timeRequestHtml()}</details>
        </div>
      </div>`;
  }
  function oftenBody() {
    return `<div class="bw-routines gs-routines" role="radiogroup" aria-labelledby="gs-t-often">${S.routines.map((r) => `<button type="button" class="bw-routine" role="radio" aria-checked="${state.routine === r.id}" data-routine="${esc(r.id)}"><b>${esc(r.label)}</b><span>${esc(r.detail)}</span></button>`).join('')}</div>
      <p class="bw-help">Recurring discounts apply when your booking date is within 7/14/30 days of your last booking (Weekly/Bi-weekly/Monthly).</p>
      <details class="bf-more"><summary>Returning customer savings</summary>
        <p class="bw-sub">Pick a booking date to see your recurring discount.</p>
        <div class="bw-savings" id="bw-savings">${savingsHtml()}</div>
      </details>`;
  }

  function calendarHtml() {
    const [y, m] = state.calMonth.split('-').map(Number);
    const first = `${state.calMonth}-01`;
    const startDow = new Date(isoToUTC(first)).getUTCDay();
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const prevOk = state.calMonth > TODAY.slice(0, 7);
    const nextOk = state.calMonth < LAST_DAY.slice(0, 7);
    const full = state.dates.length >= MAX_DATES;
    let cells = '';
    for (let i = 0; i < startDow; i += 1) cells += '<span class="bw-day is-blank" aria-hidden="true"></span>';
    for (let d = 1; d <= days; d += 1) {
      const iso = `${state.calMonth}-${String(d).padStart(2, '0')}`;
      const out = iso < TODAY || iso > LAST_DAY;
      const on = state.dates.includes(iso);
      const label = fmtDate(iso, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
      cells += `<button type="button" class="bw-day${out ? ' is-out' : ''}${iso === TODAY ? ' is-today' : ''}" data-day="${iso}" aria-pressed="${on}" aria-label="${esc(label)}${iso === TODAY ? ', today' : ''}${out ? ', not available' : ''}" ${out || (full && !on) ? 'disabled' : ''}>${d}</button>`;
    }
    return `<div class="bw-cal-head">
        <button type="button" class="bw-icon-btn" data-cal="-1" aria-label="Previous month" ${prevOk ? '' : 'disabled'}>${I.ui('chevronLeft')}</button>
        <h3 class="bw-cal-title" aria-live="polite">${esc(fmtDate(first, { month: 'long', year: 'numeric' }))}</h3>
        <button type="button" class="bw-icon-btn" data-cal="1" aria-label="Next month" ${nextOk ? '' : 'disabled'}>${I.ui('chevronRight')}</button>
      </div>
      <div class="bw-cal-dow" aria-hidden="true"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div>
      <div class="bw-cal-grid">${cells}</div>`;
  }

  function pickedHtml() {
    const n = state.dates.length;
    return `<h3>Selected dates (${n}/${MAX_DATES})</h3>
      <p>${n ? 'Tap a date again to remove it. One booking will use the earliest date that has availability.' : 'Select at least one date. Multiple dates help us find the best opening for you.'}</p>
      ${n ? `<ul class="bw-date-chips">${state.dates.map((d, i) => `<li><button type="button" class="bw-date-chip${i === 0 ? ' is-first' : ''}" data-remove-date="${d}" aria-label="Remove ${esc(fmtDate(d, { weekday: 'long', month: 'long', day: 'numeric' }))}">${esc(fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' }))}${I.ui('close')}</button></li>`).join('')}</ul>` : ''}
      ${n >= MAX_DATES ? `<p class="bw-help">You've picked the maximum of ${MAX_DATES} dates.</p>` : ''}`;
  }

  function savingsHtml() {
    const tier = eligibleTier();
    return (S.returning?.tiers || []).map((t) => {
      const on = tier?.id === t.id;
      const tipId = `bw-tip-${t.id}`;
      return `<div class="bw-saving${on ? ' is-eligible' : ''}">
        <div class="bw-saving-top">${I.ui('tag')}<b>${esc(t.label)}</b>
          <button type="button" class="bw-tip-btn" data-tip="${tipId}" aria-expanded="false" aria-controls="${tipId}" aria-label="About ${esc(t.label)} savings">${I.ui('info')}</button></div>
        <span class="bw-saving-pct">${t.percent}% off</span>
        <span class="bw-saving-win">${esc(t.window)}</span>
        <span class="bw-saving-state">${on ? 'Eligible — pending approval' : 'Not eligible'}</span>
        <p class="bw-tip" id="${tipId}" hidden>Book ${t.minDays}–${t.maxDays} days after your last completed clean to save ${t.percent}% on the cleaning (add-ons not included). We confirm this against your booking history and apply it once approved. ${lastBookingDate() ? `Your last booking on this device was ${esc(fmtDate(lastBookingDate(), { month: 'short', day: 'numeric', year: 'numeric' }))}.` : 'No previous booking was found on this device.'}</p>
      </div>`;
    }).join('');
  }

  function refreshSchedule() {
    // the calendar and the savings are on different questions: refresh whichever is on screen
    const cal = $('#bw-cal'); if (cal) cal.innerHTML = calendarHtml();
    const picked = $('#bw-picked'); if (picked) picked.innerHTML = pickedHtml();
    const sav = $('#bw-savings'); if (sav) sav.innerHTML = savingsHtml();
    save();
    updateBar();
  }
  const scheduleReady = () => state.dates.length > 0 && Boolean(state.slot);

  /* ================================================================== STEP 4: REVIEW & PAY */
  const slotLabel = (id) => S.timeSlots.find((t) => t.id === id)?.label || '';
  const hrs1 = (h) => (Math.round(h * 10) / 10).toFixed(1);
  const isPriced = () => estimate()?.kind === 'price';
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  function contactErrors() {
    const c = state.contact;
    const e = {};
    if (c.name.trim().length < 2) e.name = 'Enter your full name.';
    if (!EMAIL_RE.test(c.email.trim())) e.email = c.email.trim() ? 'Enter a valid email address.' : 'Enter your email address.';
    if (c.phone.replace(/\D/g, '').length < 10) e.phone = c.phone.trim() ? 'Enter a valid phone number.' : 'Enter your phone number.';
    return e;
  }
  const photosPending = () => state.photos.some((p) => p.status === 'uploading' || p.status === 'queued' || (p.status === 'done' && (p.sync === 'saving' || p.sync === 'pending')));
  function submitBlocker() {
    if (state.submitting) return 'Submitting…';
    if (Object.keys(contactErrors()).length) return 'Add your name, email and phone to continue.';
    if (photosPending()) return 'Waiting for your photos to finish uploading.';
    if (state.photos.some((p) => p.status === 'error' || p.sync === 'error')) return 'Some photos did not upload or save. Retry or delete them in Personalize.';
    if (orphanPhotos().length) return 'Some photos are filed under rooms no longer in your booking. Move or delete them in Personalize.';
    if (isPriced() && payCfg.enabled) {
      if (!state.card) return 'Add a card to submit your booking.';
      if (!state.authorized) return 'Please accept the authorization agreement to continue.';
    }
    return '';
  }

  /* ================================================================== your details, and the review (was Step 4, Review & Pay) */
  // what the payment part shows: a quote request (nothing to pay), or promo code and card
  const payKind = () => (!serviceById(state.serviceId) ? 'none' : isPriced() ? 'priced' : 'quote');
  function youBody() {
    return `<div class="bf-contact gs-form">
        ${field('name', 'Full name', { value: state.contact.name, attrs: 'autocomplete="name" required data-contact' })}
        ${field('email', 'Email', { value: state.contact.email, type: 'email', attrs: 'autocomplete="email" inputmode="email" required data-contact' })}
        ${field('phone', 'Phone', { value: state.contact.phone, type: 'tel', attrs: 'autocomplete="tel" inputmode="tel" required data-contact' })}
      </div>`;
  }
  function reviewBody() {
    const kind = payKind();
    return `<div class="gs-review">
        <div class="gs-review-main"><div class="bw-details bf-details" id="bf-details">${detailsHtml()}</div></div>
        <div class="gs-review-side">
          <div class="bw-summary bf-summary" id="bw-summary">${summaryHtml()}</div>
          ${kind === 'priced' ? `<details class="bf-more bf-promo-box"${state.promo ? ' open' : ''}><summary>Have a promo code?</summary><div id="bw-promo">${promoHtml()}</div></details>` : ''}
          ${kind === 'priced' ? `<div class="bf-pay" id="bw-pay" aria-labelledby="bw-pay-title">${paymentHtml()}</div>` : ''}
          ${kind === 'quote' ? `<p class="bw-info">${I.ui('info')}<span>No payment is needed now. We'll review your details and send you a price.</span></p>` : ''}
          <div class="bw-hp" aria-hidden="true"><label>Website <input type="text" name="website" id="bw-website" tabindex="-1" autocomplete="off"></label></div>
          <p class="bw-err bw-submit-err" id="bw-submit-err" role="alert"></p>
        </div>
      </div>`;
  }

  function summaryHtml() {
    const e = estimate();
    const svc = serviceById(state.serviceId);
    if (!svc) {
      return `<h3 id="bw-sum-title">Order Summary</h3>
        <p class="bw-note">Choose a service to see your estimate. It updates as you set your rooms and add-ons.</p>`;
    }
    if (!e || e.kind === 'quote') {
      return `<h3 id="bw-sum-title">Order Summary</h3>
        <div class="bw-sum-row"><span>${esc(svc?.title || '')}</span><b>${esc(e?.label || 'Custom quote')}</b></div>
        ${extraRows()}
        <p class="bw-note">${esc(e?.note || '')} No payment is needed now. We'll review your details and send you a price.</p>`;
    }
    const q = e.q;
    const row = (label, value, cls = '') => `<div class="bw-sum-row ${cls}"><span>${label}</span><b>${value}</b></div>`;
    const due = Math.max(0, q.total - q.deposit);
    const d = q.discounts;
    const pending = [d.cadence, d.seasonal, d.loyalty, d.coupon].filter(Boolean);
    return `<h3 id="bw-sum-title">Order Summary</h3>
      ${row(`${esc(svc.title)}<small class="bw-sum-sub">${+q.baseHours.toFixed(3)} hr × ${money(q.rate * 100)}/hr</small>`, money(q.laborCents))}
      ${q.addOns.map((a) => row(`${esc(a.label)}${a.unit ? ` × ${a.qty}` : ''}`, money(a.cents))).join('')}
      ${q.freeAddOn ? row(`Platinum benefit: free ${esc(q.freeAddOn.label)}`, `−${money(q.freeAddOn.cents)}`, 'is-saving') : ''}
      ${extraRows()}
      <hr>
      ${row('Subtotal', money(q.subtotal))}
      ${row(`${esc(q.taxLabel)} (${Math.round(q.taxRate * 100)}%)`, money(q.tax))}
      <hr>
      <div class="bw-sum-row is-total"><span>Estimated Total<small class="bw-sum-sub">about ${hrs(q.hours)} of cleaning</small></span><b>${money(q.total)} CAD</b></div>
      ${pending.length ? `<div class="bw-pending" role="note">
        <p class="bw-pending-title">${I.ui('tag')}<span>Discounts pending approval</span></p>
        ${pending.map((x) => row(esc(x.label), `−${money(x.cents)}`, 'is-saving')).join('')}
        ${row('Total if approved', `${money(q.ifApproved.total)} CAD`, 'is-approved')}
        <p class="bw-note">Our team reviews discounts before they come off your bill. Your final invoice shows the approved amount.</p>
      </div>` : ''}
      <div class="bw-due">
        <div><span>Due Now (${money(q.deposit)} deposit)</span><b>${money(q.deposit)}</b><small>Deposit</small></div>
        <div><span>Estimated Due After Service</span><b>${money(due)}</b></div>
      </div>
      <p class="bw-warn">${I.ui('info')}<span>The deposit is part of your price, not an extra charge. It is non-refundable if the booking is cancelled less than ${PAY.cancellationHours} hours before the scheduled time.</span></p>
      <p class="bw-note">Time-based estimate: every room is counted and adjusted for the type of clean, at ${money(q.rate * 100)} per hour. We'll review your request and let you know if the time estimate changes.</p>
      ${state.extras.length ? `<p class="bw-note">The estimate above covers your ${esc(svc.title)}. Specialty services are quoted by our team and added to this same booking; the deposit does not change.</p>` : ''}`;
  }
  function extraRows() {
    return state.extras.map(serviceById).filter(Boolean)
      .map((x) => `<div class="bw-sum-row is-extra"><span>+ ${esc(x.title)}</span><b>${esc(extraPrice(x))}</b></div>`).join('');
  }

  function promoHtml() {
    if (state.promo) {
      return `<h3 class="bw-card-title" id="bw-promo-title">Promo code</h3>
        <div class="bw-promo-on">${I.ui('tag')}<span><b>${esc(state.promo.code)}</b> applied — ${esc(state.promo.label)}</span>
        <button type="button" class="bw-link" data-action="promo-remove">Remove</button></div>`;
    }
    return `<h3 class="bw-card-title" id="bw-promo-title">Promo code</h3>
      <div class="bw-instr-row">
        <div class="bw-input"><input id="bw-promo-input" type="text" maxlength="40" autocapitalize="characters" placeholder="Enter code" aria-label="Promo code" aria-describedby="bw-promo-msg"></div>
        <button type="button" class="bw-add-btn" data-action="promo-apply" disabled>Apply</button>
      </div>
      <p class="bw-promo-msg" id="bw-promo-msg" role="status"></p>`;
  }

  function paymentHtml() {
    const head = `<h3 class="bw-card-title" id="bw-pay-title">Payment Method</h3><p class="bw-sub">Select or add a payment card</p>`;
    if (!payCfg.loaded) return `${head}<p class="bw-note">Loading payment options…</p>`;
    if (!payCfg.enabled) {
      const e = estimate();
      const dep = e?.kind === 'price' ? e.q.deposit : PAY.depositCents;
      return `${head}<p class="bw-info">${I.ui('info')}<span>Online card payment isn't switched on yet. Submit your booking and our team will contact you to collect the ${money(dep)} deposit and confirm your date.</span></p>`;
    }
    if (state.card) {
      return `${head}<div class="bw-card-saved">${I.ui('card')}<span><b>${esc(cardName(state.card))}</b>${state.card.last4 ? ` •••• ${esc(state.card.last4)}` : ''}<small>Card added</small></span>
        <button type="button" class="bw-link" data-action="card-change">Change</button></div>
        ${authHtml()}`;
    }
    return `${head}
      <p class="bw-warn">${I.ui('warn')}<span>A card is required to submit your booking with card payment. Please select or add a card below.</span></p>
      <h4 class="bw-h4">Payment Details</h4>
      <p class="bw-label">Card Details</p>
      <div class="bw-stripe" id="bw-stripe"><p class="bw-note">Loading secure card form…</p></div>
      <p class="bw-secure">${I.ui('lock')}Secured by Stripe</p>
      <label class="bw-optcard"><input type="checkbox" id="bw-save-card" ${state.saveCard ? 'checked' : ''}><span class="bw-checkbox" aria-hidden="true">${I.ui('check')}</span><span><b>Save this card for future payments</b></span></label>
      ${authHtml()}
      <button type="button" class="bw-btn-addcard" data-action="add-card" ${state.authorized ? '' : 'disabled'} aria-describedby="bw-auth-msg">${I.ui('card')}Add Card</button>
      <p class="bw-err" id="bw-card-err" role="alert"></p>`;
  }
  function authHtml() {
    return `<label class="bw-optcard"><input type="checkbox" id="bw-auth" ${state.authorized ? 'checked' : ''}><span class="bw-checkbox" aria-hidden="true">${I.ui('check')}</span>
        <span><b>Payment Authorization</b><small>I authorize Cleanse to charge my card for the booking deposit and remaining balance after service completion.</small></span></label>
      <p class="bw-auth-msg" id="bw-auth-msg" ${state.authorized ? 'hidden' : ''}>Please accept the authorization agreement above to continue.</p>`;
  }
  const cardName = (c) => (c.wallet ? `${c.wallet.replace(/_/g, ' ')} ` : '') + (c.brand ? c.brand.charAt(0).toUpperCase() + c.brand.slice(1) : 'Card');

  // the booking at a glance (the live summary): every line takes the customer to the section where it is set
  function roomsText() {
    return W.rooms.filter((r) => state.rooms[r.id] > 0).map((r) => {
      const n = state.rooms[r.id];
      const word = r.id === 'otherRooms' ? (n === 1 ? 'other room/area' : 'other rooms/areas') : (n === 1 ? r.label.replace(/s$/, '') : r.label).toLowerCase();
      return `${n} ${word}`;
    }).join(' · ');
  }
  // the booking at a glance (the review): every line opens the question where it is set
  function detailsHtml() {
    const svc = serviceById(state.serviceId);
    const p = state.property;
    const c = state.contact;
    const names = [svc?.title || '', ...state.extras.map((id) => serviceById(id)?.title).filter(Boolean)].filter(Boolean);
    const addons = Object.entries(state.addOns).map(([id, qty]) => { const a = addOnById(id); return a ? `${a.title}${a.unit ? ` × ${qty}` : ''}` : ''; }).filter(Boolean).join(', ');
    const routine = S.routines.find((r) => r.id === state.routine);
    const when = state.dates.length
      ? `${fmtDate(state.dates[0], { weekday: 'short', month: 'short', day: 'numeric' })}${state.slot ? ` · ${slotLabel(state.slot)}` : ''}${state.dates.length > 1 ? ` (+${state.dates.length - 1} more date${state.dates.length > 2 ? 's' : ''})` : ''}`
      : '';
    const addr = p.street.trim() ? `${p.street}${p.unit ? `, ${p.unit}` : ''}, ${p.city}${p.postal ? ` ${p.postal}` : ''}` : '';
    const who = [c.name.trim(), c.email.trim(), c.phone.trim()].filter(Boolean).join(' · ');
    const row = (q, icon, label, value, empty) => `<button type="button" class="bf-det${value ? '' : ' is-empty'}" data-jump="${q}">
        <span class="bf-det-ico">${I.ui(icon)}</span>
        <span class="bf-det-text"><span class="bw-det-label">${label}</span><span class="bw-det-value">${esc(value || empty)}</span></span>
        <span class="bf-det-go">${value ? 'Edit' : 'Add'}<span class="sr-only"> ${label.toLowerCase()}</span></span>
      </button>`;
    return `<h3 class="sr-only" id="bw-det-title">Booking details</h3>
      ${row('service', 'sparkle', names.length > 1 ? 'Services' : 'Service', names.join(' + '), 'Choose a service')}
      ${row('rooms', 'layers', 'Rooms', roomsText(), 'Set your rooms')}
      ${row('extras', 'plus', 'Add-ons', addons, 'None')}
      ${row('when', 'calendar', 'Date & time', when, 'Pick a date and time')}
      ${treqOn() ? row('when', 'clock', 'Special time request', treqSummary()) : ''}
      ${row('often', 'rebook', 'How often', routine ? `${routine.label} · ${routine.detail}` : '', 'One time')}
      ${row('where', 'pin', 'Property', addr, 'Add your address')}
      ${row('you', 'person', 'Contact', who, 'Add your details')}
      ${state.beforeAfter ? `<p class="bf-det-note">${I.ui('camera')}<span>Before &amp; after photos of your clean</span></p>` : ''}`;
  }

  /* ---------- combined services: main service + specialty extras, all in one booking ---------- */
  const extraPrice = (s) => (s.engine && P.getService(C, s.engine)?.customQuote ? 'Custom quote' : 'Quote on request');
  const artFor = (s) => (s.image ? `<img src="${esc(s.image)}" alt="">` : I.service(s.icon));
  function selectedServicesHtml() {
    const svc = serviceById(state.serviceId);
    if (!svc) return '';
    const extras = state.extras.map(serviceById).filter(Boolean);
    const e = estimate();
    const mainPrice = e?.kind === 'price' ? `${money(e.q.startingSubtotal)} before tax` : (e?.label || '');
    return `<div class="bw-card-head bw-combo-head"><span class="bw-head-ico">${I.ui('sparkle')}</span><div><h3 id="bw-combo-title">Selected Services</h3><p>Combine a cleaning package with specialty services in one booking.</p></div></div>
      <ul class="bw-combo-list">
        <li class="bw-combo-item is-main">
          <span class="bw-combo-art bw-chosen-art ci-tile">${artFor(svc)}</span>
          <span class="bw-combo-text"><span class="bw-chosen-name">${esc(svc.title)}</span><small>${esc(svc.group === 'packages' ? 'Cleaning package' : 'Main service')}${mainPrice ? ` · ${esc(mainPrice)}` : ''}</small></span>
          <button type="button" class="bw-link" data-action="change-service">Change<span class="sr-only"> main service</span></button>
        </li>
        ${extras.map((x) => `<li class="bw-combo-item">
          <span class="bw-combo-art ci-tile">${artFor(x)}</span>
          <span class="bw-combo-text"><b>${esc(x.title)}</b><small>Specialty service · ${esc(extraPrice(x))}</small></span>
          <button type="button" class="bw-icon-btn bw-combo-x" data-extra-remove="${esc(x.id)}" aria-label="Remove ${esc(x.title)}">${I.ui('close')}</button>
        </li>`).join('')}
      </ul>
      <button type="button" class="bw-btn-soft bw-combo-add" data-action="extras-open" ${extras.length >= MAX_EXTRAS ? 'disabled' : ''}>${I.ui('plus')}Add a Specialty Service</button>
      ${extras.length ? '<p class="bw-fine">' + I.ui('info') + '<span>Specialty services are priced by our team after we review your details, and are added to this same booking. Nothing extra is charged online.</span></p>' : ''}`;
  }
  function extrasPickerHtml() {
    const list = ADDABLE.filter((s) => s.id !== state.serviceId);
    return `<div class="bw-dialog-head"><h2 id="bw-extras-title">Add a Specialty Service</h2><button type="button" class="bw-icon-btn" data-action="close-dialog" aria-label="Close">${I.ui('close')}</button></div>
      <p class="bw-extras-sub">Pick one or more. They're booked together with your ${esc(serviceById(state.serviceId)?.title || 'cleaning')}.</p>
      <ul class="bw-extras-grid">${list.map((s, i) => {
        const on = state.extras.includes(s.id);
        return `<li class="bw-extra${on ? ' is-on' : ''}" data-extra="${esc(s.id)}">
          <span class="bw-extra-art ci-tile" data-tone="${i % 4}">${artFor(s)}</span>
          <span class="bw-extra-text"><b>${esc(s.title)}</b><span>${esc(s.description)}</span><small>${I.ui('tag')}${esc(extraPrice(s))}</small></span>
          <button type="button" class="bw-extra-btn" data-extra-toggle="${esc(s.id)}" aria-pressed="${on}" aria-label="${on ? 'Remove' : 'Add'} ${esc(s.title)}">${on ? `${I.ui('check')}Added` : `${I.ui('plus')}Add`}</button>
        </li>`;
      }).join('')}</ul>
      <div class="bw-extras-foot"><span id="bw-extras-count">${state.extras.length} added</span><button type="button" class="bw-btn-primary" data-action="close-dialog">Done</button></div>`;
  }
  // a specialty service added or removed: the service section and the summary follow
  // a specialty service added or removed on the extras question: its chips and the estimate follow
  function refreshCombos() {
    const box = $('#bw-combo');
    if (box) { box.innerHTML = specialtyChipsHtml(); I.watch(box); }
    updateBar();
  }
  function toggleExtra(id, on) {
    if (!isAddable(id) || id === state.serviceId) return;
    const has = state.extras.includes(id);
    if (on === undefined) on = !has;
    if (on && !has && state.extras.length < MAX_EXTRAS) state.extras = [...state.extras, id];
    if (!on) state.extras = state.extras.filter((x) => x !== id);
    save();
  }

  /* ---------- Stripe (loaded only when card payment is switched on) ---------- */
  let stripeJs = null, elements = null, setupIntent = null, stripeLoading = null;
  function loadStripe() {
    if (window.Stripe) return Promise.resolve();
    stripeLoading ||= new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://js.stripe.com/v3/';
      s.onload = resolve;
      s.onerror = () => reject(new Error('The secure card form could not load. Check your connection and try again.'));
      document.head.append(s);
    });
    return stripeLoading;
  }
  async function mountCardForm() {
    const box = $('#bw-stripe');
    if (!box || !payCfg.enabled) return;
    try {
      await loadStripe();
      stripeJs ||= window.Stripe(payCfg.publishableKey);
      if (!setupIntent) {
        const r = await fetch('/api/payments/setup-intent', { method: 'POST' });
        const body = await r.json();
        if (!r.ok) throw new Error(body.error || 'Card payment is unavailable right now.');
        setupIntent = body;
      }
      if (!$('#bw-stripe')) return;
      const css = getComputedStyle(document.documentElement);
      elements = stripeJs.elements({
        clientSecret: setupIntent.clientSecret,
        appearance: {
          theme: 'stripe',
          variables: {
            colorPrimary: css.getPropertyValue('--accent-ink').trim() || '#00727c',
            colorBackground: css.getPropertyValue('--card').trim() || '#ffffff',
            colorText: css.getPropertyValue('--fg').trim() || '#082a33',
            borderRadius: '14px',
            fontFamily: 'Figtree, system-ui, sans-serif',
          },
        },
        fonts: [{ cssSrc: 'https://fonts.googleapis.com/css2?family=Figtree:wght@400;600&display=swap' }],
      });
      box.innerHTML = '';
      elements.create('payment', { layout: 'tabs', wallets: { applePay: 'auto', googlePay: 'auto' } }).mount(box);
    } catch (error) {
      box.innerHTML = `<p class="bw-err">${esc(error.message)}</p>`;
    }
  }
  async function cardSummary(setupIntentId) {
    const r = await fetch('/api/payments/card', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ setupIntentId }) });
    const body = await r.json();
    if (!r.ok) throw new Error(body.error || 'Your card could not be added.');
    return { setupIntentId, ...body };
  }
  async function addCard() {
    const err = $('#bw-card-err');
    err.textContent = '';
    if (!state.authorized) { $('#bw-auth').focus(); return; }
    if (!stripeJs || !elements) { err.textContent = 'The card form is still loading.'; return; }
    const btn = $('[data-action="add-card"]');
    btn.disabled = true;
    btn.classList.add('is-busy');
    try {
      const { error, setupIntent: si } = await stripeJs.confirmSetup({
        elements, redirect: 'if_required',
        confirmParams: { return_url: `${location.origin}${location.pathname}?card=1#review` },
      });
      if (error) throw new Error(error.message || 'Your card could not be added.');
      if (si?.status !== 'succeeded') throw new Error('Your card could not be confirmed. Please try again.');
      state.card = await cardSummary(si.id);
      $('#bw-pay').innerHTML = paymentHtml();
      updateBar();
      $('[data-action="card-change"]')?.focus();
    } catch (error) {
      err.textContent = error.message;
      btn.disabled = !state.authorized;
    } finally {
      btn.classList.remove('is-busy');
    }
  }

  /* ---------- promo ---------- */
  async function applyPromo() {
    const input = $('#bw-promo-input');
    const msg = $('#bw-promo-msg');
    const code = input.value.trim();
    if (!code) return;
    msg.className = 'bw-promo-msg';
    msg.textContent = 'Checking…';
    try {
      const e = estimate();
      const r = await fetch('/api/promo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, subtotalCents: e?.kind === 'price' ? e.q.subtotal : null }) });
      const body = await r.json();
      if (!r.ok || !body.valid) throw new Error(body.error || "That promo code isn't valid.");
      state.promo = body.promo;
      save();
      $('#bw-promo').innerHTML = promoHtml();
      $('#bw-summary').innerHTML = summaryHtml();
      updateBar();
      $('[data-action="promo-remove"]')?.focus();
    } catch (error) {
      msg.className = 'bw-promo-msg is-error';
      msg.textContent = error.message;
    }
  }

  /* ---------- submit ---------- */
  function payload(extra = {}) {
    return {
      clientKey: state.clientKey,
      serviceId: state.serviceId,
      extras: state.extras,
      property: state.property,
      rooms: state.rooms,
      addOns: Object.entries(state.addOns).map(([id, qty]) => ({ id, qty })),
      beforeAfter: state.beforeAfter,
      instructions: state.instructions.map(({ text, required }) => ({ text, required })),
      notes: bookingNotes(), // LAB: plus the special time request
      photos: state.photos.filter((p) => p.status === 'done').map(({ id, token, room }) => ({ id, token, room })),
      dates: state.dates,
      slot: state.slot,
      routine: state.routine,
      contact: { name: state.contact.name.trim(), email: state.contact.email.trim(), phone: state.contact.phone.trim() },
      promoCode: state.promo?.code || '',
      setupIntentId: state.card?.setupIntentId || '',
      authorized: state.authorized,
      saveCard: state.saveCard,
      website: $('#bw-website')?.value || '',
      ...extra,
    };
  }
  async function postBooking(body) {
    const r = await fetch('/api/wizard-bookings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(json.error || 'Something went wrong. Please try again.');
    return json;
  }
  async function submit() {
    const errEl = $('#bw-submit-err');
    errEl.textContent = '';
    const cErr = contactErrors();
    showContactErrors(cErr);
    if (Object.keys(cErr).length) { $(`#bw-${Object.keys(cErr)[0]}`).focus(); return; }
    if (submitBlocker()) return;
    if (!state.clientKey) { state.clientKey = (crypto.randomUUID?.() || `${uid()}${uid()}${uid()}`).replace(/[^A-Za-z0-9-]/g, ''); save(); }
    state.submitting = true;
    updateBar();
    try {
      let result = await postBooking(payload());
      if (result.requiresAction) {
        if (!stripeJs) throw new Error('Card authentication could not start. Please try again.');
        const { error } = await stripeJs.handleNextAction({ clientSecret: result.clientSecret });
        if (error) throw new Error(error.message || 'Card authentication was not completed.');
        result = await postBooking(payload({ paymentIntentId: result.paymentIntentId }));
      }
      finish(result);
    } catch (error) {
      errEl.textContent = error.message;
      errEl.scrollIntoView({ block: 'center' });
    } finally {
      state.submitting = false;
      updateBar();
    }
  }
  function finish(result) {
    const svc = serviceById(state.serviceId);
    const e = estimate();
    const done = {
      reference: result.reference,
      access: typeof result.access === 'string' ? result.access : null,
      requestType: result.requestType,
      paymentStatus: result.paymentStatus,
      serviceTitle: svc?.title || '',
      extraTitles: state.extras.map((id) => serviceById(id)?.title).filter(Boolean),
      address: `${state.property.street}${state.property.unit ? `, ${state.property.unit}` : ''}, ${state.property.city}`,
      dates: state.dates,
      slot: state.slot,
      total: result.quote?.total ?? (e?.kind === 'price' ? e.q.total : null),
      depositCents: result.depositCents ?? result.quote?.deposit ?? (e?.kind === 'price' ? e.q.deposit : 0),
      email: state.contact.email.trim(),
      phone: state.contact.phone.trim(),
    };
    store.set(DONE, done);
    if (done.access) {
      // Private link to the live booking page (photos from the cleaner, feedback). Kept on this device too.
      try {
        const keys = JSON.parse(localStorage.getItem('cleanse-booking-access') || '{}') || {};
        keys[done.reference] = done.access;
        localStorage.setItem('cleanse-booking-access', JSON.stringify(keys));
      } catch { /* storage blocked */ }
    }
    store.set(LAST, {
      serviceId: state.serviceId, extras: state.extras, property: state.property, rooms: state.rooms, addOns: state.addOns,
      beforeAfter: state.beforeAfter, date: state.dates[0], slot: state.slot, routine: state.routine, contact: state.contact,
    });
    try { localStorage.removeItem(STORE); } catch { /* storage blocked */ }
    for (const ph of state.photos) if (ph.id) photoThumbs.del(ph.id); // now part of the booking
    const contact = state.contact;
    state = {
      ...state, step: 1, serviceId: null, property: blankProperty(), rooms: roomDefaults(), checked: '', photos: [], instructions: [], notes: '',
      addOns: {}, extras: [], dates: [], slot: null, routine: 'once', promo: null, authorized: false, card: null, clientKey: '', contact,
      beforeAfter: W.photos?.beforeAfterDefault !== false,
    };
    setupIntent = null;
    elements = null;
    state.done = done;
    state.view = 'done';
    // the confirmation page: a fresh page load at /booking-confirmed, which reopens on the confirmation saved above.
    // replace(): Back from it skips the finished form. If this device cannot save, it shows in place as before.
    if (store.get(DONE)?.reference === done.reference) {
      clearTimeout(saveTimer);
      location.replace(`${CONFIRMED_PATH}?type=${done.requestType === 'quote' ? 'quote' : 'booking'}`);
      return;
    }
    render();
    history.pushState({ view: 'done' }, '', '#done');
    window.scrollTo(0, 0);
    $('[data-focus-title]')?.focus({ preventScroll: true });
  }

  function showContactErrors(errors) {
    for (const id of ['name', 'email', 'phone']) {
      const input = $(`#bw-${id}`);
      if (!input) continue;
      const msg = errors[id] || '';
      $(`#bw-err-${id}`).textContent = msg;
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      input.closest('.bw-field').classList.toggle('is-invalid', Boolean(msg));
    }
  }

  /* ---------- confirmation ---------- */
  function viewDone() {
    const d = state.done;
    const paid = d.paymentStatus === 'deposit_paid';
    const quote = d.requestType === 'quote';
    const title = quote ? 'Quote request received' : paid ? "You're booked in!" : 'Booking request received';
    const lead = quote
      ? "We'll review your details and send you a price."
      : paid
        ? `Your ${money(d.depositCents)} deposit is paid. We'll confirm your exact date and arrival window.`
        : `We'll contact you to confirm your date and collect the ${money(d.depositCents ?? PAY.depositCents)} deposit.`;
    const when = d.dates?.length ? `${fmtDate(d.dates[0], { weekday: 'long', month: 'long', day: 'numeric' })} · ${slotLabel(d.slot)}` : '';
    return `<div class="bw-done">
      <span class="bw-done-check" aria-hidden="true">${I.ui('check')}</span>
      <h1 tabindex="-1" data-focus-title>${esc(title)}</h1>
      <p class="bw-done-lead">${esc(lead)}</p>
      <p class="bw-done-ref">Reference <b>${esc(d.reference)}</b></p>
      <section class="bw-card bw-details">
        <h3>Booking summary</h3>
        <div class="bw-det-row">${I.ui('sparkle')}<div><span class="bw-det-label">${d.extraTitles?.length ? 'Services' : 'Service'}</span><span class="bw-det-value">${esc(d.serviceTitle)}${(d.extraTitles || []).map((t) => `<br>+ ${esc(t)} <small>(quoted by our team)</small>`).join('')}</span></div></div>
        <div class="bw-det-row">${I.ui('pin')}<div><span class="bw-det-label">Property</span><span class="bw-det-value">${esc(d.address)}</span></div></div>
        ${when ? `<div class="bw-det-row">${I.ui('calendar')}<div><span class="bw-det-label">Preferred date</span><span class="bw-det-value">${esc(when)}${d.dates.length > 1 ? ` (+${d.dates.length - 1} backup)` : ''}</span></div></div>` : ''}
        ${d.total !== null && d.total !== undefined ? `<div class="bw-det-row">${I.ui('tag')}<div><span class="bw-det-label">Estimated total</span><span class="bw-det-value">${money(d.total)} CAD${paid ? ` · ${money(d.depositCents)} paid` : ''}</span></div></div>` : ''}
        <div class="bw-det-row">${I.ui('person')}<div><span class="bw-det-label">We'll contact you at</span><span class="bw-det-value">${esc(d.email)} · ${esc(d.phone)}</span></div></div>
      </section>
      ${d.access ? `<section class="bw-card bw-details bw-live-link">
        <h3>Your booking page</h3>
        <p class="bw-live-link-text">On the day, see photos from your cleaner as they work, circle anything that needs another look and send a note straight to them. This private link opens your page; keep it to yourself.</p>
        <a class="bw-btn-primary" href="${esc(liveLink(d))}">${I.ui('camera')}Open my booking page</a>
        <button type="button" class="bw-btn-secondary" data-action="copy-live-link">Copy private link</button>
        <p class="bw-live-link-status" role="status" aria-live="polite"></p>
      </section>` : ''}
      <div class="bw-done-actions">
        ${when ? `<button type="button" class="bw-btn-secondary" data-action="ics">${I.ui('calendar')}Add to calendar</button>` : ''}
        <button type="button" class="bw-btn-primary" data-action="book-another">Book another clean</button>
        <a class="bw-link bw-done-home" href="/">Back to the home page</a>
      </div>
    </div>`;
  }
  function liveLink(d) {
    return `/my-booking.html?ref=${encodeURIComponent(d.reference)}#k=${encodeURIComponent(d.access)}`;
  }
  async function copyLiveLink() {
    const d = state.done;
    const out = $('.bw-live-link-status');
    if (!d?.access) return;
    const link = new URL(liveLink(d), location.href).href;
    try { await navigator.clipboard.writeText(link); if (out) out.textContent = 'Link copied. Save it somewhere safe.'; }
    catch { if (out) out.textContent = link; }
  }
  function downloadIcs() {
    const d = state.done;
    if (!d?.dates?.length) return;
    const m = String(d.slot || '').match(/^(\d+)-(\d+)$/);
    const to24 = (h) => (h < 7 ? h + 12 : h);
    const start = m ? to24(Number(m[1])) : 9;
    const end = m ? to24(Number(m[2])) : 18;
    const day = d.dates[0].replace(/-/g, '');
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const text = (s) => String(s).replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cleanse Cleaning//Booking//EN', 'BEGIN:VEVENT',
      `UID:${d.reference}@cleansecleaning.ca`, `DTSTAMP:${stamp}`,
      `DTSTART;TZID=America/Toronto:${day}T${pad(start)}0000`, `DTEND;TZID=America/Toronto:${day}T${pad(end)}0000`,
      `SUMMARY:${text(`Cleanse Cleaning: ${d.serviceTitle}`)}`, `LOCATION:${text(d.address)}`,
      `DESCRIPTION:${text(`Reference ${d.reference}. Arrival window ${slotLabel(d.slot)}. Pending confirmation by Cleanse Cleaning.`)}`,
      'STATUS:TENTATIVE', 'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = `cleanse-${d.reference}.ics`;
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ================================================================== THE PAGE: one question at a time, on a big calm screen */
  const ARROW_R = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  const BODY = { rooms: roomsBody, service: serviceBody, extras: extrasBody, when: whenBody, often: oftenBody, where: whereBody, you: youBody, review: reviewBody };
  function paneHtml(i) {
    const q = QS[i];
    const last = store.get(LAST);
    const rebook = q.id === 'rooms' && last && serviceById(last.serviceId);
    return `<section class="gs-pane is-${q.id}" data-q="${q.id}" aria-labelledby="gs-t-${q.id}">
        <header class="gs-head">
          <p class="gs-kick"><b>${String(i + 1).padStart(2, '0')}</b> / ${String(QS.length).padStart(2, '0')} <span>· ${esc(q.kick)}</span></p>
          <h1 class="gs-title" id="gs-t-${q.id}" tabindex="-1" data-focus-title>${esc(q.title)}</h1>
          ${q.sub ? `<p class="gs-sub">${esc(q.sub)}</p>` : ''}
          ${rebook ? `<button type="button" class="bw-rebook gs-rebook" data-action="rebook">${I.ui('rebook')}Rebook your last clean</button>` : ''}
        </header>
        <div class="gs-body">${BODY[q.id]()}</div>
      </section>`;
  }
  function estHtml() {
    const e = estimate();
    if (!e) return '<span class="gs-est is-empty" aria-hidden="true"></span>';
    if (e.kind === 'quote') return `<button type="button" class="gs-est" data-action="q-est"><span class="gs-est-k">Your estimate</span><b class="gs-est-v">${esc(e.label)}</b></button>`;
    return `<button type="button" class="gs-est" data-action="q-est" aria-label="Estimated total ${money(e.q.total)} CAD. See the breakdown"><span class="gs-est-k">Estimate · incl. tax</span><b class="gs-est-v">${money(e.q.total)}</b><span class="gs-est-sub">about ${hrs(e.q.hours)}</span></button>`;
  }
  function nextHtml() {
    const id = QS[qi].id;
    if (id === 'review') {
      if (state.submitting) return '<button type="button" class="gs-next is-submit is-busy" disabled>Submitting…</button>';
      return `<button type="button" class="gs-next is-submit${submitBlocker() ? ' is-wait' : ''}" data-action="q-submit">${isPriced() ? 'Submit Booking' : 'Send Quote Request'}</button>`;
    }
    const ready = id === 'service' ? Boolean(serviceById(state.serviceId)) : id === 'when' ? scheduleReady() : true;
    const skip = id === 'extras' && !Object.keys(state.addOns).length && !state.extras.length;
    return `<button type="button" class="gs-next${ready ? '' : ' is-wait'}" data-action="q-next">${skip ? 'Skip' : 'Continue'}${ARROW_R}</button>`;
  }
  function barHtml() {
    return `<div class="gs-bar-in">
        ${qi > 0 ? `<button type="button" class="gs-back" data-action="q-back" aria-label="Back to ${esc(QS[qi - 1].kick.toLowerCase())}">${I.ui('back')}<span>Back</span></button>` : '<span class="gs-back is-none" aria-hidden="true"></span>'}
        ${estHtml()}
        ${nextHtml()}
      </div>
      <p class="gs-hint" id="gs-hint" role="status" aria-live="polite"></p>`;
  }
  function viewGuided() {
    return `<div class="gs-progress" aria-hidden="true"><i id="gs-progress" style="--k:${(qi + 1) / QS.length}"></i></div>
      <div class="gs-stage" id="gs-stage">${paneHtml(qi)}</div>
      ${includedDialogHtml()}
      <dialog class="bw-dialog gs-sum-dlg" id="gs-sum" aria-labelledby="gs-sum-title"></dialog>
      <div class="gs-bar" id="gs-bar" role="region" aria-label="Booking navigation">${barHtml()}</div>`;
  }

  /* ------------------------------------------------------------------ moving between questions */
  // The new question slides in from the side it lies on (forward: from the right) while the old one leaves the other
  // way; both share the screen for a moment so it reads as one move. Reduced motion: an instant swap.
  let moving = null;
  let advanceTimer = 0;
  function goQ(to, { push = true } = {}) {
    to = Math.max(0, Math.min(QS.length - 1, to));
    if (to === qi) return;
    clearTimeout(advanceTimer);
    const dir = to > qi ? 1 : -1;
    const stage = $('#gs-stage');
    moving?.finish();
    [...stage.children].slice(0, -1).forEach((el) => el.remove()); // a pane still leaving from a fast double step
    const old = stage.lastElementChild;
    qi = to;
    state.step = qi + 1;
    save();
    const tmp = document.createElement('div');
    tmp.innerHTML = paneHtml(qi);
    const pane = tmp.firstElementChild;
    stage.append(pane);
    I.watch(pane);
    if (push) history.pushState({ q: qi }, '', `${location.pathname}${location.search}#${QS[qi].id}`);
    $('#gs-progress')?.style.setProperty('--k', String((qi + 1) / QS.length));
    updateBar();
    window.scrollTo(0, 0);
    if (!old || reducedMotion() || !pane.animate) { old?.remove(); afterQ(); return; }
    old.setAttribute('aria-hidden', 'true');
    old.inert = true;
    const dx = Math.min(64, innerWidth * 0.08);
    const outA = old.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-dir * dx}px)` }], { duration: 200, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards' });
    const inA = pane.animate([{ opacity: 0, transform: `translateX(${dir * dx}px)` }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 70, easing: 'cubic-bezier(.23, 1, .32, 1)', fill: 'backwards' });
    moving = { finish() { outA.finish(); inA.finish(); } };
    outA.finished.then(() => old.remove()).catch(() => old.remove());
    inA.finished.then(() => { moving = null; afterQ(); }).catch(() => {});
  }
  // the question is on screen: screen readers hear it; on a computer the first empty field gets the cursor
  function afterQ() {
    const pane = $('#gs-stage')?.lastElementChild;
    if (!pane) return;
    const id = QS[qi].id;
    if (id === 'review') mountCardForm();
    const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
    const firstEmpty = fine && (id === 'where' || id === 'you') ? [...pane.querySelectorAll('input:not([tabindex="-1"])')].find((i) => !i.value) : null;
    (firstEmpty || $('[data-focus-title]', pane))?.focus({ preventScroll: true });
  }
  let hintTimer = 0;
  function hint(text) {
    const box = $('#gs-hint');
    if (!box) return;
    box.textContent = text;
    box.classList.add('is-on');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => box.classList.remove('is-on'), 3200);
    const btn = $('.gs-next');
    if (btn && !reducedMotion() && btn.animate) btn.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(-2px)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
  }
  // Continue: check this question, then the next one
  function nextQ() {
    const id = QS[qi].id;
    if (id === 'service' && !serviceById(state.serviceId)) { hint('Choose a clean to continue.'); $('[data-service]')?.focus(); return; }
    if (id === 'when' && !scheduleReady()) {
      if (!state.dates.length) { hint('Pick at least one date.'); $('.bw-day:not([disabled])')?.focus(); } else { hint('Choose an arrival time.'); $('[data-slot]')?.focus(); }
      return;
    }
    if (id === 'where') {
      splitStreetIfAddress();
      state.property.postal = normalizePostal(state.property.postal);
      const pc = $('#bw-postal');
      if (pc) pc.value = state.property.postal;
      if (!showErrors(propertyErrors())) { hint('Check the address.'); return; }
    }
    if (id === 'you') {
      const e = contactErrors();
      showContactErrors(e);
      if (Object.keys(e).length) { $(`#bw-${Object.keys(e)[0]}`)?.focus(); hint('Add your name, email and phone.'); return; }
    }
    goQ(qi + 1);
  }
  // Submit: anything still missing sends the customer back to that question; otherwise the booking goes out as before
  function submitQ() {
    if (!serviceById(state.serviceId)) { goQ(qIndex('service')); return; }
    if (!scheduleReady()) { goQ(qIndex('when')); return; }
    if (Object.keys(propertyErrors()).length) { goQ(qIndex('where')); return; }
    if (Object.keys(contactErrors()).length) { goQ(qIndex('you')); return; }
    const why = submitBlocker();
    if (why) { hint(why); ($('#bw-auth') || $('#bw-stripe') || $('#bw-pay'))?.focus?.(); return; }
    submit();
  }
  // the estimate in the bar opens its breakdown
  function openEstimate() {
    const dlg = $('#gs-sum');
    if (!dlg) return;
    dlg.innerHTML = `<div class="bw-dialog-head"><h2 id="gs-sum-title">Your estimate</h2><button type="button" class="bw-icon-btn" data-action="close-dialog" aria-label="Close">${I.ui('close')}</button></div>
      <div class="bw-dialog-body bw-summary bf-summary">${summaryHtml()}</div>`;
    dlg.showModal();
  }

  /* ------------------------------------------------------------------ one refresh for everything that depends on a choice */
  function updateBar() {
    if (state.view !== 'guided') return;
    const bar = $('#gs-bar');
    if (bar) {
      const est = $('.gs-est', bar);
      const html = estHtml();
      if (est && est.outerHTML !== html) {
        const total = $('.gs-est-v', bar)?.textContent;
        est.outerHTML = html;
        const v = $('.gs-est-v', bar);
        if (v && total && v.textContent !== total && !reducedMotion() && v.animate) v.animate([{ opacity: 0.4, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.23, 1, .32, 1)' });
      }
      const next = $('.gs-next', bar);
      const nhtml = nextHtml();
      if (next && next.outerHTML !== nhtml) {
        const had = document.activeElement === next;
        next.outerHTML = nhtml;
        if (had) $('.gs-next', bar)?.focus();
      }
      const back = $('.gs-back', bar);
      const bhtml = qi > 0 ? `<button type="button" class="gs-back" data-action="q-back" aria-label="Back to ${esc(QS[qi - 1].kick.toLowerCase())}">${I.ui('back')}<span>Back</span></button>` : '<span class="gs-back is-none" aria-hidden="true"></span>';
      if (back && back.outerHTML !== bhtml) back.outerHTML = bhtml;
    }
    // the review keeps its summary current (promo code, card, contact)
    const sum = $('#bw-summary');
    if (sum) { const html = summaryHtml(); if (sum.dataset.html !== html) { sum.dataset.html = html; sum.innerHTML = html; } }
    const det = $('#bf-details');
    if (det) { const html = detailsHtml(); if (det.dataset.html !== html) { det.dataset.html = html; det.innerHTML = html; } }
    // package prices follow the rooms and add-ons
    $$('[data-price-for]').forEach((el) => { const s = serviceById(el.dataset.priceFor); if (s) { const t = priceFor(s); if (el.textContent !== t) el.textContent = t; } });
  }

  /* ------------------------------------------------------------------ render */
  function render() {
    root.dataset.view = state.view;
    if (state.view === 'done' && state.done) { root.innerHTML = viewDone(); I.watch(root); return; }
    state.view = 'guided';
    root.dataset.view = 'guided';
    root.innerHTML = viewGuided();
    updateBar();
    I.watch(root);
    if (QS[qi].id === 'review') mountCardForm();
  }
  function refreshReview() { updateBar(); }

  /* ------------------------------------------------------------------ property validation */
  // shared with the server (public/js/service-area.js): postal formats, full-address parsing, service-area check
  const normalizePostal = (v) => AREA.normalizePostal(v);
  const areaNow = () => AREA.areaStatus(SA, state.property);
  const addressKey = () => `${state.property.street}|${state.property.city}|${state.property.province}|${state.property.postal}`.toLowerCase();
  function outsideMessage() {
    return `Sorry, that address is outside our current service area. We clean across ${SA.areas?.length ? `${SA.areas.slice(0, 6).join(', ')} and the rest of the GTA` : 'the Greater Toronto Area'}. Call <a href="tel:+14167369716">${esc(SA.phone || '(416) 736-9716')}</a> and we'll let you know what we can do.`;
  }
  function checkMessage() {
    const st = areaNow();
    const pc = state.property.postal.trim();
    if (st.status === 'in') return `${I.ui('check')}<span><b>${esc(st.area)}</b> is in our service area. ${pc ? `We'll confirm availability for <b>${esc(pc)}</b>` : `Add your postal code if you have it; we'll confirm availability`} when we review your request.</span>`;
    return `${I.ui('check')}<span>Address looks complete. We'll confirm availability${pc ? ` for <b>${esc(pc)}</b>` : ''} when we review your request.</span>`;
  }
  function propertyErrors() {
    const p = state.property;
    const errors = {};
    if (p.street.trim().length < 3) errors.street = 'Enter the street address for the clean.';
    if (p.city.trim().length < 2) errors.city = 'Enter the city.';
    // postal code is optional; when given it can be the full code or just the first three characters
    if (AREA.postalKind(p.postal) === 'invalid') errors.postal = 'Check the postal code. Canadian postal codes look like M5V 2T6.';
    else if (areaNow().status === 'out') errors.area = outsideMessage();
    return errors;
  }
  // a whole address typed on one line ("10 Queen St, Mississauga, ON L5B 2C9") is split into the right fields
  function splitStreetIfAddress() {
    const parsed = AREA.parseAddress(state.property.street, SA);
    if (!parsed.street || !(parsed.city || parsed.postal)) return false; // nothing beyond the street was typed
    fillProperty({ street: parsed.street, ...(parsed.city ? { city: parsed.city } : {}), ...(parsed.province ? { province: parsed.province } : {}), ...(parsed.postal ? { postal: parsed.postal } : {}) });
    return true;
  }
  function fillProperty(fill) {
    const p = state.property;
    for (const key of ['street', 'unit', 'city', 'postal']) if (typeof fill[key] === 'string') p[key] = key === 'postal' ? normalizePostal(fill[key]) : fill[key];
    if (fill.province && (SA.provinces || ['ON']).includes(fill.province)) p.province = fill.province;
    for (const key of ['street', 'unit', 'city', 'postal']) { const el = $(`#bw-${key}`); if (el && el.value !== p[key]) el.value = p[key]; }
    const prov = $('#bw-province');
    if (prov) prov.value = p.province;
    save();
    updateBar();
  }
  function showAreaStatus() {
    const box = $('#bw-check');
    if (!box) return;
    const p = state.property;
    const errors = propertyErrors();
    if (errors.area) { box.innerHTML = `${I.ui('info')}<span>${errors.area}</span>`; box.classList.add('is-out'); state.checked = ''; return; }
    box.classList.remove('is-out');
    if (p.street.trim().length >= 3 && !errors.city && !errors.postal) { box.innerHTML = checkMessage(); state.checked = addressKey(); }
    else if (areaNow().status === 'in') box.innerHTML = `${I.ui('check')}<span><b>${esc(areaNow().area)}</b> is in our service area. Now add the street address.</span>`;
    else box.innerHTML = '';
  }
  function showErrors(errors, { focus = true } = {}) {
    const box = $('#bw-check');
    if (box) {
      box.classList.toggle('is-out', Boolean(errors.area));
      if (errors.area) box.innerHTML = `${I.ui('info')}<span>${errors.area}</span>`;
      else if (box.classList.contains('is-out')) box.innerHTML = '';
    }
    for (const id of ['street', 'city', 'postal']) {
      const msg = errors[id] || '';
      const input = $(`#bw-${id}`);
      if (!input) continue;
      $(`#bw-err-${id}`).textContent = msg;
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      input.closest('.bw-field').classList.toggle('is-invalid', Boolean(msg));
    }
    const first = ['street', 'city', 'postal'].find((id) => errors[id]);
    if (first && focus) $(`#bw-${first}`).focus();
    return !first && !errors.area;
  }

  /* ------------------------------------------------------------------ events */
  function replaceCard(el, html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const next = tmp.firstElementChild;
    el.replaceWith(next);
    return next;
  }

  root.addEventListener('click', (event) => {
    const svcBtn = event.target.closest('[data-service]');
    if (svcBtn) {
      // one tap is the answer: the choice shows, then the next question follows by itself
      state.serviceId = svcBtn.dataset.service;
      state.extras = state.extras.filter((id) => id !== state.serviceId);
      save();
      $$('[data-service]').forEach((b) => { const on = b === svcBtn; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
      updateBar();
      clearTimeout(advanceTimer);
      advanceTimer = setTimeout(() => { if (QS[qi].id === 'service') goQ(qi + 1); }, reducedMotion() ? 0 : 300);
      return;
    }
    const delta = event.target.closest('[data-room-delta]');
    if (delta) {
      const card = delta.closest('[data-room]');
      const r = W.rooms.find((x) => x.id === card.dataset.room);
      const n = Math.min(r.max, Math.max(r.min, state.rooms[r.id] + Number(delta.dataset.roomDelta)));
      if (n === state.rooms[r.id]) return;
      state.rooms[r.id] = n;
      save();
      const next = replaceCard(card, card.dataset.size === 'big' ? roomBig(r) : roomCard(r));
      $('.bf-room-ico', next)?.classList.add('ic-kick');
      const again = $(`[data-room-delta="${delta.dataset.roomDelta}"]`, next);
      (again && !again.disabled ? again : $('[data-room-delta]:not([disabled])', next))?.focus();
      updateBar();
      return;
    }
    const aDelta = event.target.closest('[data-addon-delta]');
    if (aDelta) {
      const card = aDelta.closest('[data-addon]');
      const def = addOnById(card.dataset.addon);
      const n = Math.min(def.maxQty, Math.max(1, (state.addOns[def.id] || 1) + Number(aDelta.dataset.addonDelta)));
      state.addOns[def.id] = n;
      save();
      const next = replaceCard(card, addOnCard(def));
      const again = $(`[data-addon-delta="${aDelta.dataset.addonDelta}"]`, next);
      (again && !again.disabled ? again : $('[data-addon-delta]:not([disabled])', next))?.focus();
      updateBar();
      return;
    }
    const day = event.target.closest('[data-day]');
    if (day) {
      const iso = day.dataset.day;
      if (state.dates.includes(iso)) state.dates = state.dates.filter((d) => d !== iso);
      else if (state.dates.length < MAX_DATES && iso >= TODAY && iso <= LAST_DAY) state.dates = [...state.dates, iso].sort();
      refreshSchedule();
      $(`[data-day="${iso}"]`)?.focus();
      return;
    }
    const removeDate = event.target.closest('[data-remove-date]');
    if (removeDate) {
      state.dates = state.dates.filter((d) => d !== removeDate.dataset.removeDate);
      refreshSchedule();
      ($('[data-remove-date]') || $(`[data-day]:not([disabled])`))?.focus();
      return;
    }
    const cal = event.target.closest('[data-cal]');
    if (cal) {
      const [y, m] = state.calMonth.split('-').map(Number);
      const next = new Date(Date.UTC(y, m - 1 + Number(cal.dataset.cal), 1));
      const ym = next.toISOString().slice(0, 7);
      if (ym < TODAY.slice(0, 7) || ym > LAST_DAY.slice(0, 7)) return;
      state.calMonth = ym;
      $('#bw-cal').innerHTML = calendarHtml();
      ($(`[data-cal="${cal.dataset.cal}"]:not([disabled])`) || $('[data-cal]:not([disabled])'))?.focus();
      return;
    }
    const slot = event.target.closest('[data-slot]');
    if (slot) {
      state.slot = slot.dataset.slot;
      $$('[data-slot]').forEach((b) => b.setAttribute('aria-checked', String(b === slot)));
      save();
      updateBar();
      return;
    }
    const routine = event.target.closest('[data-routine]');
    if (routine) {
      state.routine = routine.dataset.routine;
      $$('[data-routine]').forEach((b) => b.setAttribute('aria-checked', String(b === routine)));
      save();
      updateBar(); // the summary shows the routine
      // a tap or click is the answer and moves on; arrow keys only move the choice (Continue moves on)
      if (QS[qi].id === 'often' && event.detail > 0) {
        clearTimeout(advanceTimer);
        advanceTimer = setTimeout(() => { if (QS[qi].id === 'often') goQ(qi + 1); }, reducedMotion() ? 0 : 300);
      }
      return;
    }
    const tip = event.target.closest('[data-tip]');
    if (tip) {
      const box = document.getElementById(tip.dataset.tip);
      const open = box.hidden;
      $$('.bw-tip').forEach((t) => { t.hidden = true; });
      $$('[data-tip]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
      box.hidden = !open;
      tip.setAttribute('aria-expanded', String(open));
      return;
    }
    const xToggle = event.target.closest('[data-extra-toggle]');
    if (xToggle) {
      const id = xToggle.dataset.extraToggle;
      // one tap adds a specialty service to this booking (or takes it off); no dialog
      toggleExtra(id);
      refreshCombos();
      $(`[data-extra-toggle="${CSS.escape(id)}"]`)?.focus();
      return;
    }
    const xRemove = event.target.closest('[data-extra-remove]');
    if (xRemove) {
      toggleExtra(xRemove.dataset.extraRemove, false);
      refreshCombos();
      $('[data-action="extras-open"]')?.focus();
      return;
    }
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    switch (action) {
      case 'extras-open': {
        const dlg = $('#bw-extras');
        dlg.innerHTML = extrasPickerHtml();
        I.watch(dlg);
        dlg.showModal();
        break;
      }
      case 'q-next': nextQ(); break;
      case 'q-back': goQ(qi - 1); break;
      case 'q-submit': submitQ(); break;
      case 'q-est': openEstimate(); break;
      case 'more-services': {
        moreServices = true;
        const body = $('#gs-stage .gs-pane:last-child .gs-body');
        if (body) { body.innerHTML = serviceBody(); I.watch(body); updateBar(); }
        $('.gs-svc-sm .bf-svc')?.focus({ preventScroll: true });
        $('.gs-svc-sm')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' });
        break;
      }
      case 'included': $('#bw-included').showModal(); break;
      case 'close-dialog': event.target.closest('dialog').close(); break;
      case 'check-address': {
        splitStreetIfAddress();
        if (state.property.postal) fillProperty({ postal: state.property.postal });
        const ok = showErrors(propertyErrors());
        state.checked = ok ? addressKey() : '';
        if (ok) $('#bw-check').innerHTML = checkMessage();
        else if (!$('#bw-check').classList.contains('is-out')) $('#bw-check').innerHTML = '';
        break;
      }
      case 'rebook': {
        const last = store.get(LAST);
        if (!last || !serviceById(last.serviceId)) return;
        state.serviceId = last.serviceId;
        if (last.property) state.property = { ...blankProperty(), ...last.property };
        if (last.rooms) state.rooms = { ...roomDefaults(), ...last.rooms };
        if (last.addOns && typeof last.addOns === 'object') {
          state.addOns = Object.fromEntries(Object.entries(last.addOns).filter(([id, n]) => addOnById(id) && Number.isInteger(n) && n >= 1 && n <= addOnById(id).maxQty));
        }
        if (typeof last.beforeAfter === 'boolean') state.beforeAfter = last.beforeAfter;
        if (S.timeSlots.some((t) => t.id === last.slot)) state.slot = last.slot;
        if (S.routines.some((r) => r.id === last.routine)) state.routine = last.routine;
        if (last.contact) for (const key of ['name', 'email', 'phone']) if (typeof last.contact[key] === 'string') state.contact[key] = last.contact[key];
        state.extras = Array.isArray(last.extras) ? last.extras.filter((id) => isAddable(id) && id !== state.serviceId).slice(0, MAX_EXTRAS) : [];
        state.dates = [];
        save();
        // everything from last time is filled in; only the date is new
        qi = qIndex('when');
        history.replaceState({ q: qi }, '', `${location.pathname}#when`);
        render();
        afterQ();
        break;
      }
      case 'promo-apply': applyPromo(); break;
      case 'promo-remove': {
        state.promo = null;
        save();
        $('#bw-promo').innerHTML = promoHtml();
        refreshReview();
        $('#bw-promo-input')?.focus();
        break;
      }
      case 'add-card': addCard(); break;
      case 'card-change': {
        state.card = null;
        setupIntent = null;
        elements = null;
        $('#bw-pay').innerHTML = paymentHtml();
        mountCardForm();
        updateBar();
        break;
      }
      case 'ics': downloadIcs(); break;
      case 'copy-live-link': copyLiveLink(); break;
      case 'book-another': {
        state.done = null;
        try { localStorage.removeItem(DONE); } catch { /* storage blocked */ }
        if (ON_CONFIRMED) { location.assign('/book.html'); break; } // a new booking starts on the booking page
        qi = 0;
        history.replaceState({ q: 0 }, '', `${location.pathname}#rooms`);
        show('guided');
        break;
      }
      case 'toggle-ba': {
        state.beforeAfter = !state.beforeAfter;
        save();
        const next = replaceCard($('#bw-ba'), beforeAfterCard());
        $('[data-action="toggle-ba"]', next).focus();
        break;
      }
      case 'ref-camera': takePhoto(event.target.closest('[data-room]').dataset.room); break;
      case 'ref-open': openPhoto(event.target.closest('[data-photo]').dataset.photo); break;
      case 'photo-remove': {
        const tile = event.target.closest('[data-photo]');
        const photo = state.photos.find((p) => p.key === tile.dataset.photo);
        if (!photo) return;
        if ((photo.marks.length || photo.note) && !confirm('Delete this photo and its marks?')) return;
        const room = photo.room;
        removePhoto(photo.key);
        ($(`[data-rroom="${CSS.escape(room)}"] [data-action="ref-open"]`) || $(`[data-rroom="${CSS.escape(room)}"] [data-action="ref-camera"]`))?.focus();
        break;
      }
      case 'photo-retry': {
        const photo = state.photos.find((p) => p.key === event.target.closest('[data-photo]').dataset.photo);
        if (!photo) return;
        if (photo.status === 'error' && (photo.blob || photo.file)) { photo.status = 'queued'; photo.error = ''; renderRoom(photo.room); pumpUploads(); }
        else if (photo.sync === 'error') syncMarkup(photo);
        break;
      }
      case 'instr-add': addInstruction(); break;
      case 'instr-remove': {
        const key = event.target.closest('[data-instr]').dataset.instr;
        state.instructions = state.instructions.filter((i) => i.key !== key);
        $('#bw-instr-list').innerHTML = instructionsHtml();
        $('#bw-instr').focus();
        save();
        break;
      }
      default: break;
    }
  });

  // the picker updates the Selected Services card (and the review summary) when it closes
  root.addEventListener('close', (event) => {
    if (event.target.id !== 'bw-extras') return;
    refreshCombos();
    $('[data-action="extras-open"]')?.focus();
  }, true);

  // close the dialog when its backdrop is clicked
  root.addEventListener('click', (event) => {
    if (event.target.matches?.('dialog.bw-dialog')) event.target.close();
  });

  root.addEventListener('input', (event) => {
    const el = event.target;
    if (el.id === 'bw-notes') {
      state.notes = el.value.slice(0, NOTES_LEN);
      const count = $('#bw-notes-count');
      if (count) count.textContent = `${state.notes.length} / ${NOTES_LEN}`;
      save();
      return;
    }
    if (el.matches('[data-contact]')) {
      state.contact[el.name] = el.value;
      if (el.closest('.bw-field')?.classList.contains('is-invalid')) {
        const errors = contactErrors();
        showContactErrors(Object.fromEntries(Object.entries(errors).filter(([k]) => k === el.name || $(`#bw-${k}`)?.getAttribute('aria-invalid') === 'true')));
      }
      if (el.name === 'name') { const det = $('.bw-details'); if (det) det.innerHTML = detailsHtml(); }
      save();
      updateBar();
      return;
    }
    if (el.id === 'bw-promo-input') {
      $('[data-action="promo-apply"]').disabled = !el.value.trim();
      const msg = $('#bw-promo-msg');
      if (msg) { msg.textContent = ''; msg.className = 'bw-promo-msg'; }
      return;
    }
    if (!(el.name in state.property)) return;
    state.property[el.name] = el.value;
    if ($('#bw-check') && state.checked && state.checked !== addressKey()) { state.checked = ''; $('#bw-check').innerHTML = ''; }
    if ($('#bw-check')?.classList.contains('is-out')) { $('#bw-check').classList.remove('is-out'); $('#bw-check').innerHTML = ''; } // no messages while typing
    if (el.closest('.bw-field')?.classList.contains('is-invalid')) {
      const errors = propertyErrors();
      showErrors(errors[el.name] ? { [el.name]: errors[el.name] } : {}, { focus: false });
    }
    save();
    updateBar(); // the summary and the smart button follow the address as it is typed
  });
  root.addEventListener('change', (event) => {
    const el = event.target;
    if (el.name === 'province') { state.property.province = el.value; save(); if ($('#bw-check')?.innerHTML) showAreaStatus(); updateBar(); return; }
    if (el.matches('[data-ref-upload]') && el.files?.length) { addFiles([...el.files], el.dataset.refUpload); el.value = ''; return; }
    if (el.id === 'bw-cam-fallback' && el.files?.length) {
      const room = el.dataset.room;
      const files = [...el.files];
      const before = state.photos.length;
      addFiles(files, room);
      el.value = '';
      // one photo from the phone camera: open it straight away to mark the spot
      if (files.length === 1 && state.photos.length === before + 1) openPhoto(state.photos[state.photos.length - 1].key);
      return;
    }
    if (el.id === 'bw-instr-req') { state.requiredNext = el.checked; return; }
    if (el.id === 'bw-save-card') { state.saveCard = el.checked; save(); return; }
    if (el.id === 'bw-auth') {
      state.authorized = el.checked;
      const msg = $('#bw-auth-msg');
      if (msg) msg.hidden = el.checked;
      const add = $('[data-action="add-card"]');
      if (add) add.disabled = !el.checked;
      updateBar();
      return;
    }
    if (el.matches('[data-addon-toggle]')) {
      const card = el.closest('[data-addon]');
      const def = addOnById(card.dataset.addon);
      if (el.checked) state.addOns[def.id] = 1; else delete state.addOns[def.id];
      save();
      const next = replaceCard(card, addOnCard(def));
      $('[data-addon-toggle]', next).focus();
      updateBar();
    }
  });
  root.addEventListener('focusout', (event) => {
    const el = event.target;
    if (el.name === 'postal' && el.value.trim()) {
      el.value = normalizePostal(el.value);
      state.property.postal = el.value;
      save();
    }
    // once the customer leaves an address field: split a one-line address, then say whether we serve the area
    if (['street', 'city', 'postal'].includes(el.name) && el.id === `bw-${el.name}` && state.view === 'guided') {
      if (el.name === 'street') splitStreetIfAddress();
      setTimeout(() => { if (document.activeElement !== el) showAreaStatus(); }, 150);
    }
    // contact fields: show a problem once the customer leaves a filled-in field
    if (el.matches?.('[data-contact]') && el.value.trim()) {
      const msg = contactErrors()[el.name];
      showContactErrors({ ...Object.fromEntries(['name', 'email', 'phone'].filter((k) => k !== el.name && $(`#bw-${k}`)?.getAttribute('aria-invalid') === 'true').map((k) => [k, contactErrors()[k]]).filter(([, v]) => v)), ...(msg ? { [el.name]: msg } : {}) });
    }
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') $('dialog[open]')?.close();
    if (event.key === 'Enter' && event.target.id === 'bw-instr') { event.preventDefault(); addInstruction(); }
    if (event.key === 'Enter' && event.target.id === 'bw-promo-input') { event.preventDefault(); applyPromo(); }
    // arrow keys move between options in the time-slot and routine groups
    const radio = event.target.closest?.('[role="radio"]');
    if (radio && ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      const group = $$('[role="radio"]', radio.closest('[role="radiogroup"]'));
      const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
      const next = group[(group.indexOf(radio) + step + group.length) % group.length];
      next.focus();
      next.click();
    }
  });

  /* address suggestions (Street, City, Postal code) */
  if (window.CleanseSuggest && AREA) {
    window.CleanseSuggest.attach(root, {
      fields: ['street', 'city', 'postal'],
      area: SA,
      onPick(fill, { from, suggestion }) {
        // an area picked from the street box fills the city; the customer then types the street
        const areaOnly = from === 'street' && (suggestion.type === 'area' || suggestion.type === 'hood' || (suggestion.type === 'google' && !fill.street));
        if (areaOnly) fill = { ...fill, street: '' };
        fillProperty(fill);
        showErrors({}, { focus: false });
        showAreaStatus();
        const street = $('#bw-street');
        if (areaOnly && street) { street.placeholder = `Street address in ${state.property.city}`; street.focus(); }
        else if (from === 'street') $('#bw-unit')?.focus();
      },
    });
  }

  // No form submits the booking: Enter in a field answers the question (Continue); Submit is its own button.
  root.addEventListener('submit', (event) => { event.preventDefault(); });
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing) return;
    if (!event.target.matches?.('.gs-form input')) return;
    event.preventDefault();
    nextQ();
  });

  // Lines in the review open the question where they are set.
  root.addEventListener('click', (event) => {
    const jump = event.target.closest('[data-jump]');
    if (!jump) return;
    event.preventDefault();
    const i = qIndex(jump.dataset.jump);
    if (i >= 0) goQ(i);
  });

  /* ------------------------------------------------------------------ start */
  // Links from the home page: ?service=<id> starts with that service chosen.
  // Older service names (from the previous estimator) still work.
  const LEGACY = { standard: 'regular', office: 'commercial', renovation: 'construction', rental: 'airbnb' };
  const params = new URLSearchParams(location.search);
  const wanted = params.get('service');
  if (wanted && serviceById(LEGACY[wanted] || wanted)) {
    state.serviceId = LEGACY[wanted] || wanted;
    state.extras = state.extras.filter((id) => id !== state.serviceId);
    state.view = 'guided';
    state.done = null;
    params.delete('service');
    save();
  } else if (state.view !== 'done') state.view = 'guided';
  // a question in the address (#when …) opens there, e.g. after a refresh or a card check
  const fromHash = qIndex(location.hash.slice(1));
  qi = fromHash >= 0 ? fromHash : 0;
  if (state.view === 'done') history.replaceState({ view: 'done' }, '', ON_CONFIRMED ? `${location.pathname}${location.search}` : '#done');
  else history.replaceState({ q: qi }, '', `${location.pathname}${params.toString() ? `?${params}` : ''}#${QS[qi].id}`);
  render();
  restorePhotos();

  // Whether card payment is switched on (server has Stripe keys). Then finish a card added through a redirect.
  fetch('/api/payments/config').then((r) => r.json()).then(async (cfg) => {
    payCfg = { enabled: Boolean(cfg.enabled && cfg.publishableKey), publishableKey: cfg.publishableKey, loaded: true };
    const params = new URLSearchParams(location.search);
    const returned = params.get('setup_intent');
    if (payCfg.enabled && returned && params.get('redirect_status') === 'succeeded') {
      try { state.card = await cardSummary(returned); } catch { /* card form shows again */ }
      history.replaceState(null, '', `${location.pathname}${location.hash}`);
    }
  }).catch(() => { payCfg = { enabled: false, publishableKey: null, loaded: true }; }).finally(() => {
    if (state.view === 'guided' && QS[qi].id === 'review') {
      const pay = $('#bw-pay');
      if (pay) pay.innerHTML = paymentHtml();
      mountCardForm();
    }
    updateBar();
  });
}());
