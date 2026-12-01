/*
 * Cleanse Cleaning: guided estimator & booking request.
 * One question per screen; each property type (category) has its own journey.
 * Pricing comes from window.CLEANSE_PRICING (config/pricing.json) and the shared engine in
 * pricing-engine.js. The server recalculates everything on submit.
 */
(() => {
  'use strict';

  const C = window.CLEANSE_PRICING;
  const P = window.CleansePricing;
  const root = document.getElementById('booker');
  if (!root) return;
  if (!C || !P || !Array.isArray(C.categories)) {
    root.innerHTML = '<p class="bk-noscript">The estimator could not load. Please refresh the page, or call (416) 736-9716 for a quote.</p>';
    return;
  }

  /* ================================================================== setup */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const STORE = 'cleanse-booking-v3';
  const DONE_STORE = 'cleanse-booking-done-v3';
  const PHONE_DISPLAY = '(416) 736-9716';
  const PHONE_LINK = 'tel:+14167369716';
  const PHOTO_MAX = C.photos?.maxCount || 8;
  const PHOTO_BYTES = C.photos?.maxBytes || 10 * 1024 * 1024;

  const form = $('#bk-form');
  const stage = $('#bk-stage');
  const ticket = $('#bk-ticket');
  const nextBtn = $('#bk-next');
  const nextLabel = $('#bk-next-label');
  const backBtn = $('#bk-back');
  const doneEl = $('#bk-done');
  const liveEl = $('#bk-live');

  const CHAPTER = {
    category: 0, kind: 0, bedrooms: 0, bathrooms: 0, size: 0, floors: 0,
    service: 1, focus: 1, photos: 1, rhythm: 1,
    time: 2,
    summary: 3, contact: 3, address: 3,
  };
  const AUTO_ADVANCE = new Set(['category', 'kind', 'service', 'rhythm', 'size']);
  const CITIES = ['Toronto', 'Mississauga', 'Oakville', 'Brampton', 'Vaughan', 'Markham', 'Richmond Hill',
    'Burlington', 'Pickering', 'Ajax', 'Whitby', 'Oshawa', 'Milton', 'Etobicoke', 'Scarborough', 'North York',
    'East York', 'York', 'Newmarket', 'Aurora', 'Caledon', 'Halton Hills', 'King City', 'Stouffville'];
  const ACCESS_LABELS = { home: "I'll be there", lockbox: 'Key or lockbox', concierge: 'Concierge / front desk', other: 'Something else' };
  const CONTACT_LABELS = { email: 'Email', phone: 'Phone call', text: 'Text message' };
  const SERVICE_TO_CATEGORY = { standard: 'home', deep: 'home', move: 'home', carpet: 'home', rental: 'airbnb', office: 'office', renovation: 'renovation' };

  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const ICONS = {
    standard: 'M12 2l2.2 6.3L20.5 10l-6.3 1.7L12 18l-2.2-6.3L3.5 10l6.3-1.7z',
    deep: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
    move: 'M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9',
    rental: 'M8 15a4 4 0 1 1 3.5-6H21v3h-2v2h-3v-2h-4.5A4 4 0 0 1 8 15z',
    renovation: 'M14 4l6 6-3 3-6-6zM11 7L4 14l3 3 7-7',
    office: 'M5 21V4h9v17M14 9h5v12M8 8h3M8 12h3M8 16h3',
    'office-once': 'M8 3v3M16 3v3M4 7h16v13H4zM9 14l2 2 4-4',
    carpet: 'M4 5h16v11H4zM2 19h20M8 16l-2 3m10-3 2 3M7 9h10M7 12h6',
    home: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6',
    kitchen: 'M4 3h16v18H4zM4 8h16M8 5.5h.01M12 5.5h.01M8 12h8v5H8z',
    bathrooms: 'M4 12h16v3a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM6 12V5a2 2 0 0 1 4 0M7 20l-1 2m11-2 1 2',
    floors: 'M3 20h18M5 20V9l7-5 7 5v11M9 20v-5h6v5',
    dusting: 'M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5zM18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z',
    windows: 'M4 3h16v18H4zM12 3v18M4 12h16',
    baseboards: 'M3 4v16h18M7 16h14M7 12v8',
    living: 'M4 18v-6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v6M2 18h20M4 14h16M6 18v2m12-2v2',
    fridge: 'M6 2h12v20H6zM6 10h12M9 5v2M9 13v3',
    oven: 'M4 3h16v18H4zM4 8h16M8 5.5h.01M12 5.5h.01M8 12h8v5H8z',
    laundry: 'M4 2h16v20H4zM4 6h16M7 4h.01M12 9a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
    other: 'M4 4h16v12H8l-4 4zM8 9h8M8 12h5',
  };
  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (c) => P.formatMoney(c);
  const hoursText = (h) => P.formatHours(h);
  const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
  const store = {
    get(key) { try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; } },
    set(key, value) { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ } },
    del(key) { try { sessionStorage.removeItem(key); } catch { /* storage blocked */ } },
  };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
    : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''));
  const fmtSqft = (n) => `${Number(n).toLocaleString('en-CA')} sq ft`;

  /* ---------------------------------------------------------- dates (business time zone) */
  const isoToday = () => new Intl.DateTimeFormat('en-CA', {
    timeZone: C.timezone || 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
  const toDate = (iso) => new Date(`${iso}T00:00:00Z`);
  const toIso = (date) => date.toISOString().slice(0, 10);
  const addDays = (iso, n) => { const d = toDate(iso); d.setUTCDate(d.getUTCDate() + n); return toIso(d); };
  const fmtDate = (iso, opts = { weekday: 'short', month: 'short', day: 'numeric' }) => (iso
    ? new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'UTC' }).format(toDate(iso)) : '');
  const fmtLongDate = (iso) => fmtDate(iso, { weekday: 'long', month: 'long', day: 'numeric' });
  const fmtClock = (hours) => {
    const total = Math.round(hours * 60);
    let h = Math.floor(total / 60) % 24;
    const m = total % 60;
    const suffix = h >= 12 ? 'pm' : 'am';
    h = h % 12 || 12;
    return m ? `${h}:${String(m).padStart(2, '0')} ${suffix}` : `${h} ${suffix}`;
  };
  const clockToHours = (value) => {
    const m = /^(\d{2}):(\d{2})$/.exec(value || '');
    return m ? Number(m[1]) + Number(m[2]) / 60 : null;
  };
  const TODAY = isoToday();
  const LAST_DAY = addDays(TODAY, C.booking?.maxDaysAhead || 90);

  /* ================================================================== state */
  const blankDetails = () => ({
    name: '', email: '', phone: '', contactMethod: 'phone', addressLine: '', unit: '', city: '', postalCode: '',
    accessMethod: '', accessNotes: '', hasPets: '', preferredDate: '', alternateDate: '', preferredTime: '', message: '',
    focusNotes: '', checkoutTime: '', checkinTime: '',
  });
  const blankSelection = () => ({
    category: null, service: null, plan: null, propertyKind: null, bedrooms: null, bathrooms: null,
    size: null, squareFeet: null, floors: null, frequency: '1', addOns: [], pricingType: 'hourly',
  });
  const state = {
    step: 'category', visited: ['category'], sel: blankSelection(), focus: [], d: blankDetails(), photos: [], clientKey: '',
  };
  let est = null;
  let calMode = 'preferred';
  let calMonth = TODAY.slice(0, 7);
  let calFocus = '';
  let submitting = false;
  let lastPointer = 0;
  let autoTimer = 0;

  const category = () => P.getCategory(C, state.sel.category);
  const service = () => P.getService(C, state.sel.service);
  const limits = () => P.roomLimits(C, state.sel.category);
  const isOffice = () => state.sel.category === 'office';
  const isAirbnb = () => Boolean(category()?.turnoverTimes);
  const roomsApply = () => !(state.sel.category === 'renovation' && state.sel.propertyKind === 'commercial');
  const isQuote = () => Boolean(est?.quoteOnly);
  const cleaningTypes = () => (category()?.cleaningTypes || []).map((t) => {
    const svc = P.getService(C, t.service);
    return {
      key: `${t.service}|${t.plan || ''}`, service: t.service, plan: t.plan || null,
      label: t.label || svc.label, short: t.short || svc.short, description: t.description || svc.description,
      quote: svc.customQuote, icon: t.plan === 'once' ? 'office-once' : t.service,
    };
  });
  const focusOptions = () => (C.focusAreas || [])
    .filter((f) => !f.categories || f.categories.includes(state.sel.category))
    .map((f) => ({ ...f, label: (isOffice() && f.officeLabel) || f.label }));

  /* Coerce selections into a valid combination for the chosen category. */
  function settle() {
    const s = state.sel;
    if (!s.category) { est = null; return; }
    const cat = category();
    const types = cleaningTypes();
    if (!types.some((t) => t.service === s.service && (t.plan || null) === (s.service === 'office' ? s.plan : null))) {
      s.service = types[0].service;
      s.plan = types[0].plan;
    }
    if (s.service !== 'office') s.plan = null;
    const lim = limits();
    if (!Number.isInteger(s.bedrooms) || s.bedrooms < lim.bedrooms.min || s.bedrooms > lim.bedrooms.max) s.bedrooms = lim.bedrooms.default;
    if (!Number.isInteger(s.bathrooms) || s.bathrooms < lim.bathrooms.min || s.bathrooms > lim.bathrooms.max) s.bathrooms = lim.bathrooms.default;
    if (cat.askPropertyKind) s.propertyKind = s.propertyKind === 'commercial' ? 'commercial' : 'residential'; else s.propertyKind = null;
    if (cat.askFloors) { const f = C.floors; if (!Number.isInteger(s.floors) || s.floors < f.min || s.floors > f.max) s.floors = f.default; } else s.floors = null;
    if (s.size && !P.sizeOptions(C, s.category).some((o) => o.id === s.size)) s.size = null;
    const allowed = P.allowedFrequencies(C, s);
    if (!allowed.some((f) => f.value === s.frequency)) s.frequency = (allowed.find((f) => f.value === '.9') || allowed[0]).value;
    const focusIds = focusOptions().map((f) => f.id);
    state.focus = state.focus.filter((id) => focusIds.includes(id));
    const addOnsFromFocus = focusOptions().filter((f) => f.addOn && state.focus.includes(f.id)).map((f) => f.addOn);
    s.addOns = C.addOns.filter((a) => addOnsFromFocus.includes(a.id)).map((a) => a.id);
    try {
      est = P.calculate(C, { ...s });
    } catch {
      Object.assign(s, { ...blankSelection(), category: s.category });
      settle();
    }
  }

  /* Steps for the current journey. */
  function activeSteps() {
    const cat = category();
    if (!cat) return ['category'];
    const steps = ['category'];
    if (cat.id === 'office') steps.push('size', 'bedrooms', 'bathrooms');
    else {
      if (cat.askPropertyKind) steps.push('kind');
      if (roomsApply()) steps.push('bedrooms', 'bathrooms');
      steps.push('size');
      if (cat.askFloors) steps.push('floors');
    }
    if (cat.cleaningTypes.length > 1) steps.push('service');
    steps.push('focus', 'photos');
    if (P.allowedFrequencies(C, state.sel).length > 1) steps.push('rhythm');
    steps.push('time', 'summary', 'contact', 'address');
    return steps;
  }
  const stepIndex = (id = state.step) => activeSteps().indexOf(id);

  /* ---------------------------------------------------------- persistence */
  function serializablePhotos() {
    return state.photos.filter((p) => p.status === 'done').map(({ key, id, token, caption, thumb, name }) => ({ key, id, token, caption, thumb, name }));
  }
  let saveTimer;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => store.set(STORE, {
      v: 3, step: state.step, visited: state.visited, sel: state.sel, focus: state.focus, d: state.d,
      photos: serializablePhotos(), clientKey: state.clientKey,
    }), 150);
  }

  function restore() {
    const saved = store.get(STORE);
    if (saved && saved.v === 3) {
      state.sel = { ...blankSelection(), ...(saved.sel || {}) };
      if (!P.getCategory(C, state.sel.category)) state.sel = blankSelection();
      state.focus = Array.isArray(saved.focus) ? saved.focus.filter((f) => typeof f === 'string') : [];
      const d = blankDetails();
      for (const key of Object.keys(d)) if (typeof saved.d?.[key] === 'string') d[key] = saved.d[key];
      if (d.preferredDate && (d.preferredDate < TODAY || d.preferredDate > LAST_DAY)) d.preferredDate = '';
      if (d.alternateDate && (d.alternateDate < TODAY || d.alternateDate > LAST_DAY || d.alternateDate === d.preferredDate)) d.alternateDate = '';
      state.d = d;
      state.photos = Array.isArray(saved.photos)
        ? saved.photos.filter((p) => p && typeof p.id === 'string' && typeof p.token === 'string').slice(0, PHOTO_MAX)
          .map((p) => ({ ...p, caption: String(p.caption || ''), status: 'done', progress: 1 }))
        : [];
      state.visited = Array.isArray(saved.visited) ? saved.visited.filter((id) => id in CHAPTER) : ['category'];
      state.step = saved.step in CHAPTER ? saved.step : 'category';
      state.clientKey = typeof saved.clientKey === 'string' ? saved.clientKey : '';
    }
    const params = new URLSearchParams(location.search);
    const shared = params.get('est');
    if (shared) {
      const sel = decodeShare(shared);
      if (sel) {
        state.sel = sel;
        state.focus = [];
        settle();
        state.visited = activeSteps().slice(0, activeSteps().indexOf('summary') + 1);
        state.step = 'summary';
        state.clientKey = '';
      }
      params.delete('est');
      const query = params.toString();
      history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}#estimate`);
      requestAnimationFrame(() => document.getElementById('estimate')?.scrollIntoView({ block: 'start' }));
    }
  }

  /* ---------------------------------------------------------- share links (selections only, no personal data) */
  function encodeShare() {
    const s = state.sel;
    const json = JSON.stringify([s.category, s.service, s.plan, s.propertyKind, s.bedrooms, s.bathrooms, s.size, s.squareFeet, s.floors, s.frequency, s.pricingType]);
    return btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeShare(text) {
    try {
      const arr = JSON.parse(atob(text.replace(/-/g, '+').replace(/_/g, '/')));
      if (!Array.isArray(arr) || arr.length !== 11) return null;
      const [cat, svc, plan, propertyKind, bedrooms, bathrooms, size, squareFeet, floors, frequency, pricingType] = arr;
      const value = P.normalize(C, { category: cat, service: svc, plan, propertyKind, bedrooms, bathrooms, size, squareFeet, floors, frequency, addOns: [], pricingType });
      return { ...blankSelection(), ...value, pricingType: pricingType === 'flat' ? 'flat' : 'hourly' };
    } catch {
      return null;
    }
  }

  /* ================================================================== build static option lists */
  /* Animated cleaning scenes (js/cleaning-scenes.js). Falls back to the photos/icons if it is missing. */
  const SCENES = window.CleanseScenes || null;
  const CATEGORY_SCENE = { home: 'mop', airbnb: 'bed', office: 'vacuum', renovation: 'brush' };
  const SERVICE_SCENE = { standard: 'mop', deep: 'sponge', move: 'bucket', carpet: 'vacuum', rental: 'bed', office: 'vacuum', renovation: 'brush' };
  const sceneObserver = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => entries.forEach((e) => e.target.classList.toggle('is-off', !e.isIntersecting)))
    : null;
  function watchScenes(container) {
    if (sceneObserver && container) $$('.sc', container).forEach((el) => sceneObserver.observe(el));
  }

  function buildCategories() {
    $('#bk-cats').innerHTML = C.categories.map((cat, i) => `
      <label class="bk-cat" style="--i:${i}">
        <input type="radio" name="category" value="${esc(cat.id)}">
        <span class="bk-cat-body">
          ${SCENES ? `<span class="bk-cat-media is-scene">${SCENES.render(CATEGORY_SCENE[cat.id] || 'mop')}</span>` : `<span class="bk-cat-media"><img src="${esc(cat.image)}" alt="${esc(cat.imageAlt || '')}" loading="lazy" decoding="async" width="880" height="660"></span>`}
          <span class="bk-cat-text">
            <span class="bk-cat-name">${esc(cat.label)}</span>
            <span class="bk-cat-short">${esc(cat.description || cat.short)}</span>
          </span>
          <span class="bk-cat-check">${CHECK}</span>
        </span>
      </label>`).join('');
    watchScenes($('#bk-cats'));
    $$('[data-icon]', form).forEach((el) => { el.innerHTML = svg(ICONS[el.dataset.icon] || ICONS.home); });
    $('#bk-cities').innerHTML = CITIES.map((c) => `<option value="${esc(c)}"></option>`).join('');
    $('#bk-windows').innerHTML = C.arrivalWindows.map((w) => `<label class="bk-window"><input type="radio" name="preferredTime" value="${esc(w.value)}"><span class="bk-window-body"><b>${esc(w.label)}</b><small>${esc(w.detail || '')}</small></span></label>`).join('');
    $('#bk-drop-meta').textContent = `JPG, PNG or WEBP · up to ${PHOTO_MAX} photos · ${Math.round(PHOTO_BYTES / 1048576)} MB each`;
  }

  /* Option lists that depend on the category are rebuilt when it changes. */
  let builtFor = '';
  function buildCategoryOptions() {
    const sig = `${state.sel.category}|${state.sel.service}|${state.sel.plan}`;
    if (builtFor === sig) return;
    builtFor = sig;
    const types = cleaningTypes();
    $('#bk-services').innerHTML = types.map((t) => `
      <label class="bk-svc">
        <input type="radio" name="service" value="${esc(t.key)}">
        <span class="bk-svc-body">
          ${SCENES ? `<span class="bk-svc-ico is-scene">${SCENES.render(SERVICE_SCENE[t.service] || 'mop', { mini: true })}</span>` : `<span class="bk-svc-ico">${svg(ICONS[t.icon] || ICONS.standard)}</span>`}
          <span class="bk-svc-name">${esc(t.label)}</span>
          <span class="bk-svc-short">${esc(t.short)}</span>
          ${t.quote ? '<span class="bk-svc-tag">Custom quote</span>' : ''}
          <span class="bk-svc-check">${CHECK}</span>
          <span class="bk-svc-desc">${esc(t.description)}</span>
        </span>
      </label>`).join('');
    watchScenes($('#bk-services'));

    $('#bk-sizes').innerHTML = P.sizeOptions(C, state.sel.category).map((o) => `
      <label class="bk-choice"><input type="radio" name="size" value="${esc(o.id)}"><span class="bk-choice-body"><span class="bk-size-glyph" data-size="${esc(o.id)}" aria-hidden="true"><i></i></span><b>${esc(o.label)}</b><small>${esc(o.detail || '')}</small></span></label>`).join('');

    const discounts = C.recurringDiscounts?.enabled;
    $('#bk-frequencies').innerHTML = P.allowedFrequencies(C, state.sel).map((f) => {
      const pct = Math.round((1 - Number(f.value)) * 100);
      return `<label class="bk-choice"><input type="radio" name="frequency" value="${esc(f.value)}"><span class="bk-choice-body"><b>${esc(f.label)}</b><small>${esc(f.detail || '')}</small>${discounts && pct > 0 ? `<span class="bk-save">Save ${pct}%</span>` : ''}</span></label>`;
    }).join('');

    $('#bk-focus').innerHTML = focusOptions().map((f) => {
      const addOn = f.addOn && C.addOns.find((a) => a.id === f.addOn);
      const priced = addOn && Number.isFinite(addOn.minutes) && addOn.minutes > 0;
      const tag = addOn ? (priced ? `Extra · +${money(Math.round((addOn.minutes / 60) * C.hourlyRatePerCleaner * 100))}` : 'Extra task · priced by our team') : '';
      return `<label class="bk-fcard"><input type="checkbox" name="focus" value="${esc(f.id)}"><span class="bk-fcard-body"><span class="bk-fcard-ico">${svg(ICONS[f.id] || ICONS.other)}</span><span class="bk-fcard-name">${esc(f.label)}</span>${tag ? `<span class="bk-fcard-tag">${esc(tag)}</span>` : ''}<span class="bk-fcard-check">${CHECK}</span></span></label>`;
    }).join('');
  }

  /* Reflect state into controls. */
  function syncInputs() {
    const s = state.sel;
    const d = state.d;
    $$('input[name="category"]', form).forEach((i) => { i.checked = i.value === s.category; });
    $$('input[name="propertyKind"]', form).forEach((i) => { i.checked = i.value === s.propertyKind; });
    $$('input[name="service"]', form).forEach((i) => { i.checked = i.value === `${s.service}|${s.plan || ''}`; });
    $$('input[name="size"]', form).forEach((i) => { i.checked = i.value === s.size; });
    $$('input[name="frequency"]', form).forEach((i) => { i.checked = i.value === s.frequency; });
    $$('input[name="focus"]', form).forEach((i) => { i.checked = state.focus.includes(i.value); });
    $$('input[name="pricingType"]', form).forEach((i) => { i.checked = i.value === (est?.customQuote ? 'flat' : s.pricingType); });
    const sqft = $('#bk-sqft');
    if (document.activeElement !== sqft) sqft.value = s.squareFeet ? Number(s.squareFeet).toLocaleString('en-CA') : '';
    for (const name of ['name', 'email', 'phone', 'addressLine', 'unit', 'city', 'postalCode', 'accessNotes', 'message', 'focusNotes', 'checkoutTime', 'checkinTime']) {
      const input = form.elements.namedItem(name);
      if (input && input.value !== d[name]) input.value = d[name];
    }
    for (const name of ['contactMethod', 'accessMethod', 'hasPets', 'preferredTime']) {
      $$(`input[name="${name}"]`, form).forEach((i) => { i.checked = i.value === d[name]; });
    }
  }

  /* ================================================================== odometer */
  function setOdometer(el, text) {
    if (!/\d/.test(text)) {
      el.classList.add('is-text');
      el.textContent = text;
      el.dataset.sig = '';
      return;
    }
    el.classList.remove('is-text');
    const chars = [...text];
    const sig = chars.map((c) => (/\d/.test(c) ? 'd' : c)).join('');
    let fresh = false;
    if (el.dataset.sig !== sig) {
      fresh = true;
      el.dataset.sig = sig;
      el.innerHTML = chars.map((c) => (/\d/.test(c)
        ? `<span class="bk-odo-col"><span class="bk-odo-strip">${'0123456789'.split('').map((n) => `<span>${n}</span>`).join('')}</span></span>`
        : `<span class="bk-odo-sym">${esc(c)}</span>`)).join('');
    }
    const strips = $$('.bk-odo-strip', el);
    const digits = chars.filter((c) => /\d/.test(c));
    const apply = () => strips.forEach((strip, i) => { strip.style.transform = `translateY(${-Number(digits[i])}em)`; });
    if (fresh && !reduceMotion.matches) {
      strips.forEach((strip) => { strip.style.transform = 'translateY(0)'; });
      void el.offsetWidth;
      requestAnimationFrame(apply);
    } else apply();
  }

  /* ================================================================== floor plan */
  function layoutRooms() {
    const s = state.sel;
    const rooms = [];
    const add = (key, kind, label, short, x, y, w, h) => rooms.push({ key, kind, label, short, x, y, w, h });
    if (!roomsApply()) {
      add('open', 'living', 'Commercial space', 'Space', 0, 0, 100, 100);
      return rooms;
    }
    const office = isOffice();
    const beds = s.bedrooms;
    const baths = s.bathrooms;
    const L = 38;
    const hasBaths = baths > 0;
    if (beds === 0) {
      add('living', 'living', 'Studio living', 'Living', 0, 0, 100, hasBaths ? 56 : 100);
      add('kitchen', 'kitchen', 'Kitchen', 'Kit.', 0, hasBaths ? 56 : 60, L, hasBaths ? 44 : 40);
    } else {
      add('living', 'living', office ? 'Open area' : 'Living', office ? 'Open' : 'Living', 0, 0, L, 58);
      add('kitchen', 'kitchen', office ? 'Kitchenette' : 'Kitchen', 'Kit.', 0, 58, L, 42);
      const shown = Math.min(beds, 12);
      const rows = shown <= 3 ? 1 : shown <= 8 ? 2 : 3;
      const cols = Math.ceil(shown / rows);
      const zone = { x: L, y: 0, w: 100 - L, h: hasBaths ? 64 : 100 };
      let n = 0;
      for (let r = 0; r < rows; r += 1) {
        const inRow = r < rows - 1 ? cols : shown - cols * (rows - 1);
        for (let c = 0; c < inRow; c += 1) {
          n += 1;
          const more = n === shown && beds > shown;
          const label = more ? `+${beds - shown + 1} more` : (office ? `Room ${n}` : `Bed ${n}`);
          add(`bed${n}`, 'bed', label, more ? `+${beds - shown + 1}` : (office ? `R${n}` : `B${n}`),
            zone.x + (zone.w / inRow) * c, zone.y + (zone.h / rows) * r, zone.w / inRow, zone.h / rows);
        }
      }
    }
    if (hasBaths) {
      const zone = beds === 0 ? { x: L, y: 56, w: 100 - L, h: 44 } : { x: L, y: 64, w: 100 - L, h: 36 };
      const shown = Math.min(baths, 5);
      for (let i = 0; i < shown; i += 1) {
        const w = zone.w / shown;
        const more = i === shown - 1 && baths > shown;
        add(`bath${i + 1}`, 'bath', more ? `+${baths - shown + 1}` : (office ? 'Washroom' : `Bath ${i + 1}`), more ? `+${baths - shown + 1}` : (office ? 'WC' : `Ba${i + 1}`), zone.x + w * i, zone.y, w, zone.h);
      }
    }
    return rooms;
  }

  function renderPlan(planEl) {
    let inner = $('.bk-plan-inner', planEl);
    if (!inner) {
      inner = document.createElement('div');
      inner.className = 'bk-plan-inner';
      planEl.append(inner);
      const tag = document.createElement('span');
      tag.className = 'bk-plan-tag';
      planEl.append(tag);
    }
    const s = state.sel;
    const rooms = layoutRooms();
    const existing = new Map($$('.bk-room:not(.is-leaving)', inner).map((n) => [n.dataset.key, n]));
    const badges = {
      kitchen: ['Inside oven', 'Inside fridge'].filter((id) => s.addOns.includes(id)).map((id) => (id === 'Inside oven' ? 'Oven' : 'Fridge')),
      bath1: s.addOns.includes('Laundry fold') ? ['Laundry'] : [],
    };
    const firstRender = !inner.children.length;
    for (const room of rooms) {
      let node = existing.get(room.key);
      if (!node) {
        node = document.createElement('div');
        node.className = 'bk-room';
        node.dataset.key = room.key;
        node.innerHTML = '<div class="bk-room-box"><span class="bk-room-name"></span><span class="bk-room-badges"></span></div>';
        if (!firstRender) {
          node.classList.add('is-new');
          setTimeout(() => node.classList.remove('is-new'), 700);
        }
        inner.append(node);
      }
      existing.delete(room.key);
      node.dataset.kind = room.kind;
      Object.assign(node.style, { left: `${room.x}%`, top: `${room.y}%`, width: `${room.w}%`, height: `${room.h}%` });
      const name = room.w < 15 ? room.short : room.label;
      const nameEl = $('.bk-room-name', node);
      if (nameEl.textContent !== name) nameEl.textContent = name;
      const badgeHtml = (badges[room.key] || []).map((b) => `<span>${esc(b)}</span>`).join('');
      const badgeEl = $('.bk-room-badges', node);
      if (badgeEl.innerHTML !== badgeHtml) badgeEl.innerHTML = badgeHtml;
    }
    existing.forEach((node) => {
      node.classList.add('is-leaving');
      setTimeout(() => node.remove(), 380);
    });
    planEl.classList.toggle('has-windows', s.addOns.includes('Interior windows'));
    planEl.dataset.quote = String(Boolean(est?.customQuote));
    const tagText = [s.floors > 1 ? `${s.floors} floors` : '', s.squareFeet ? fmtSqft(s.squareFeet) : ''].filter(Boolean).join(' · ');
    const tagEl = $('.bk-plan-tag', planEl);
    tagEl.textContent = tagText;
    tagEl.hidden = !tagText;
  }

  function sweepPlans() {
    if (reduceMotion.matches) return;
    $$('[data-plan]', root).forEach((plan) => {
      plan.classList.remove('is-sweeping');
      void plan.offsetWidth;
      plan.classList.add('is-sweeping');
      setTimeout(() => plan.classList.remove('is-sweeping'), 1050);
    });
  }

  /* ================================================================== crew lanes */
  function renderCrew() {
    const el = $('#bk-crew');
    if (est.customQuote) {
      el.dataset.sig = '';
      el.innerHTML = '<p class="bk-crew-quote">Crew size and time are planned by our team once they review your space.</p>';
      return;
    }
    const scale = Math.max(6, Math.ceil(est.durationHours + 0.5));
    const sig = `${est.crew}-${scale}`;
    if (el.dataset.sig !== sig) {
      el.dataset.sig = sig;
      el.innerHTML = `
        <div class="bk-crew-head"><b id="bk-crew-title"></b><span id="bk-crew-sub"></span></div>
        ${Array.from({ length: est.crew }, (_, i) => `<div class="bk-lane"><span class="bk-avatar" style="animation-delay:${i * 80}ms">${i + 1}</span><span class="bk-lane-track" style="--hour:${100 / scale}%"><span class="bk-lane-fill"></span></span></div>`).join('')}
        <div class="bk-crew-axis"><span>0 h</span><span>${scale / 2} h</span><span>${scale} h</span></div>`;
    }
    $('#bk-crew-title', el).textContent = `${plural(est.crew, 'cleaner')} · ${hoursText(est.durationHours)}`;
    $('#bk-crew-sub', el).textContent = `${est.cleanerHours} cleaner-hours`;
    const width = `${Math.min(100, (est.durationHours / scale) * 100)}%`;
    requestAnimationFrame(() => $$('.bk-lane-fill', el).forEach((fill) => fill.style.setProperty('--w', width)));
  }

  /* ================================================================== receipt */
  const roomsText = (e = est) => {
    if (!e.roomsApply) return e.propertyKind === 'commercial' ? 'Commercial space' : '';
    if (e.category === 'office') return `${plural(e.bedrooms, 'room')} · ${plural(e.bathrooms, 'washroom')}`;
    return `${e.bedrooms === 0 ? 'Studio' : `${e.bedrooms} bed`} · ${e.bathrooms} bath`;
  };
  const sizeText = (e = est) => [e.sizeLabel && e.size !== 'unsure' ? e.sizeLabel : '', e.squareFeet ? fmtSqft(e.squareFeet) : ''].filter(Boolean).join(' · ');
  const taxPercent = (e) => `${Math.round(e.tax.rate * 1000) / 10}%`;

  function linesFor(e, extra = {}) {
    const rows = [];
    rows.push({ key: 'cat', label: 'Property', value: e.categoryLabel || '' });
    if (roomsText(e)) rows.push({ key: 'rooms', label: e.category === 'office' ? 'Space' : 'Rooms', value: roomsText(e) });
    if (sizeText(e)) rows.push({ key: 'size', label: 'Size', value: sizeText(e) });
    if (e.floors) rows.push({ key: 'floors', label: 'Floors', value: String(e.floors) });
    rows.push({ key: 'svc', label: 'Cleaning', value: e.serviceLabel });
    const svc = P.getService(C, e.service);
    rows.push({ key: 'freq', label: 'Schedule', value: svc?.recurring && e.frequency !== '1' ? `${e.frequencyLabel} · per visit` : e.frequencyLabel });
    if (extra.focus) rows.push({ key: 'focus', label: 'Focus areas', value: extra.focus });
    if (extra.photos) rows.push({ key: 'photos', label: 'Photos', value: extra.photos });
    if (!e.customQuote) rows.push({ key: 'crew', label: 'Crew & time', value: `${plural(e.crew, 'cleaner')} × ${hoursText(e.onSiteHours)}` });
    if (e.quoteOnly) {
      e.addOns.forEach((a) => rows.push({ key: `a-${a.id}`, label: a.label, value: 'Included in quote', pending: true }));
      rows.push({ key: 'price', label: 'Price', value: e.customQuote ? 'Custom quote from our team' : 'Flat rate from our team', pending: true });
      return rows;
    }
    rows.push({ key: 'labor', label: 'Cleaning labour', sub: `${e.onSiteHours * e.crew} cleaner-hours × ${money(e.ratePerCleanerHour * 100)}`, value: money(e.laborCents), cls: 'is-first-price' });
    e.addOns.forEach((a) => rows.push({
      key: `a-${a.id}`, label: a.label, sub: a.minutes ? `${a.minutes} cleaner-min` : '',
      value: a.cents === null ? 'Priced by our team' : money(a.cents), pending: a.cents === null,
    }));
    if (e.discount) rows.push({ key: 'disc', label: 'Recurring savings', sub: `${e.discount.label} · ${e.discount.percent}% off`, value: `−${money(e.discount.cents)}`, cls: 'is-discount' });
    if (Number.isFinite(e.tax.rate)) {
      rows.push({ key: 'sub', label: 'Subtotal', value: money(e.subtotalCents), cls: 'is-sub' });
      rows.push({ key: 'tax', label: `${e.tax.label} (${taxPercent(e)})`, value: money(e.tax.cents) });
    } else {
      rows.push({ key: 'tax', label: 'Tax', value: 'Plus applicable tax', pending: true });
    }
    return rows;
  }

  function renderLinesInto(container, e, extra = {}, flash = true) {
    const prev = container._values || {};
    const next = {};
    container.innerHTML = linesFor(e, extra).map((r) => {
      next[r.key] = r.value;
      const changed = flash && prev[r.key] !== undefined && prev[r.key] !== r.value;
      return `<div class="bk-line ${r.cls || ''} ${changed ? 'is-flash' : ''}"><span>${esc(r.label)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span><b class="${r.pending ? 'is-pending' : ''}">${esc(r.value)}</b></div>`;
    }).join('');
    container._values = next;
  }

  const extrasNow = () => ({
    focus: state.focus.length ? plural(state.focus.length, 'area') : '',
    photos: state.photos.filter((p) => p.status === 'done').length ? plural(state.photos.filter((p) => p.status === 'done').length, 'photo') : '',
  });
  const totalDisplay = (e = est) => {
    if (e.quoteOnly) return e.customQuote ? 'Custom quote' : 'Flat-rate quote';
    return money(e.totalCents ?? e.subtotalCents);
  };
  const totalLabel = (e = est) => {
    if (e.quoteOnly) return 'Price';
    return Number.isFinite(e.tax.rate) ? `Estimated total · incl. ${e.tax.label}` : 'Estimated total · before tax';
  };

  /* ================================================================== ticket & peek */
  function renderTicket() {
    const live = Boolean(est);
    $('#bk-ticket-empty').hidden = live;
    $('#bk-ticket-live').hidden = !live;
    if (!live) {
      $('#bk-ticket-service').textContent = '';
      $('#bk-peek-label').textContent = 'Estimate';
      $('#bk-peek-total').textContent = '—';
      $('#bk-peek-meta').textContent = 'Choose your property type to start';
      return;
    }
    $('#bk-ticket-service').textContent = est.serviceLabel;
    renderCrew();
    $$('[data-lines]', root).forEach((c) => renderLinesInto(c, est, extrasNow()));
    $$('[data-plan]', root).forEach(renderPlan);
    const display = totalDisplay();
    setOdometer($('#bk-odo'), display);
    $('#bk-total-label').textContent = totalLabel();
    $('#bk-total-sr').textContent = est.quoteOnly ? display : `${display} ${totalLabel()}`;
    let note;
    if (est.customQuote) note = 'Our team reviews your details and photos, then sends your quote.';
    else if (est.quoteOnly) note = 'You asked for a flat rate. Our team will send a fixed price.';
    else {
      note = service().recurring && est.frequency !== '1' ? `Per visit, ${est.frequencyLabel.toLowerCase()}.` : 'For one visit.';
      if (est.addOnsPending) note += ' Extra tasks are priced by our team.';
    }
    $('#bk-total-note').textContent = note;
    $('#bk-peek-label').textContent = est.quoteOnly ? 'Your request' : 'Estimate';
    $('#bk-peek-total').textContent = display;
    $('#bk-peek-meta').textContent = est.customQuote
      ? `${est.categoryLabel} · ${est.serviceLabel}`
      : `${est.serviceLabel} · ${plural(est.crew, 'cleaner')} · ${hoursText(est.durationHours)}`;
  }

  /* ================================================================== copy that adapts to the journey */
  function renderCopy() {
    const cat = category();
    const office = isOffice();
    const quote = isQuote();
    const set = (sel, text) => { const el = $(sel); if (el && el.textContent !== text) el.textContent = text; };
    set('#bk-h-bedrooms', office ? 'How many rooms or offices?' : 'How many bedrooms does your property have?');
    set('#bk-h-bathrooms', office ? 'How many washrooms?' : 'How many bathrooms?');
    set('#bk-h-size', office ? 'How big is your office?' : cat?.id === 'renovation' ? 'How big is the project?' : 'How big is your property?');
    set('#bk-h-service', office ? 'What kind of office cleaning do you need?' : isAirbnb() ? 'What kind of clean does your rental need?' : 'What kind of cleaning do you need?');
    set('#bk-h-time', isAirbnb() ? 'When is the turnover?' : quote ? 'Any timing in mind?' : 'When would you like us?');
    set('#bk-h-summary', quote ? "Here's your quote request" : "Here's your cleaning plan");
    set('#bk-cal-mode-label', isAirbnb() ? 'Turnover date' : 'Preferred date');

    const assist = (id, html) => { const el = $(`[data-assist="${id}"]`, form); if (el && el.innerHTML !== html) el.innerHTML = html; };
    if (!est) return;
    const crewLine = est.customQuote ? '' : ` We'd plan <b>${plural(est.crew, 'cleaner')} for about ${hoursText(est.onSiteHours)}</b>.`;
    assist('kind', 'Homes get an instant estimate. Commercial spaces are priced by our team after they see the details.');
    assist('bedrooms', office ? 'Count private offices, meeting rooms and other closed rooms.' : `Bedrooms change your crew time the most.${crewLine}`);
    assist('bathrooms', office ? 'Include every washroom our team should clean.' : `Each bathroom adds a little time.${crewLine}`);
    assist('size', cat?.id === 'renovation' ? 'A rough idea is fine. Photos on a later step help even more.' : 'A rough idea is fine. If you know the square footage, add it and we\'ll pick the size for you.');
    assist('floors', 'Construction dust settles on every level, so each floor needs its own pass.');
    assist('service', office ? 'Office cleaning is priced by our team for your space. Pick the schedule that suits you.' : `Not sure? A regular clean keeps a lived-in space fresh; a deep clean catches up on the details.`);
    assist('rhythm', C.recurringDiscounts?.enabled
      ? 'Repeat visits are discounted automatically, and the saving shows in your estimate.'
      : office ? 'Choose how often your workplace needs us.' : 'Your estimate is the price per visit. Choose a repeat schedule and our team will set up the recurring visits with you.');
    assist('time', isAirbnb()
      ? 'Pick the turnover date and add your guest times. We\'ll check that the clean fits between them.'
      : quote ? 'Optional for quotes. If you already have a date in mind, pick it here.'
        : 'This is a <b>preferred</b> date, not a reserved slot. Our team confirms availability with you. A backup date makes it easier to fit you in.');
    let summary;
    if (est.customQuote) summary = `Thanks! ${esc(est.categoryLabel)} cleaning is priced for each space, so our team will review everything and send a <b>custom quote</b>.`;
    else if (est.quoteOnly) summary = 'You\'ve asked for a <b>flat-rate quote</b>. Our team will send you a fixed price.';
    else summary = `That's <b>${esc(totalDisplay())}</b> for ${plural(est.crew, 'cleaner')} for about ${hoursText(est.durationHours)}${Number.isFinite(est.tax.rate) ? `, including ${esc(est.tax.label)}` : ', plus tax'}. Everything below can be changed.`;
    assist('summary', summary);
    assist('contact', 'We\'ll use these details only to follow up on this request.');
    assist('address', 'Last step. Your address helps us plan travel and confirm we cover your area.');
  }

  function renderMath() {
    const list = $('#bk-math');
    if (!est) return;
    const svc = service();
    const d = C.duration;
    const s = state.sel;
    if (est.customQuote) {
      list.innerHTML = `<li>${esc(est.categoryLabel)} ${est.category === 'renovation' ? 'commercial projects aren\'t' : 'cleaning isn\'t'} priced by the hour online. Our team prices it for your space.</li>`;
      return;
    }
    const raw = svc.baseHours + s.bedrooms * d.perBedroomHours + s.bathrooms * d.perBathroomHours + (est.sizeHours || 0);
    const r = (n) => Math.round(n * 100) / 100;
    const items = [
      `A ${esc(svc.label.toLowerCase())} starts at <b>${r(svc.baseHours)} cleaner-hours</b>.`,
      `Each bedroom adds ${d.perBedroomHours} h: ${s.bedrooms} × ${d.perBedroomHours} = <b>${r(s.bedrooms * d.perBedroomHours)} h</b>.`,
      `Each bathroom adds ${d.perBathroomHours} h: ${s.bathrooms} × ${d.perBathroomHours} = <b>${r(s.bathrooms * d.perBathroomHours)} h</b>.`,
    ];
    if (est.sizeHours) items.push(`${esc(est.sizeLabel)} property: <b>+${est.sizeHours} h</b>.`);
    items.push(`Shared across ${plural(est.crew, 'cleaner')} and rounded to the nearest ${d.roundToHours === 0.5 ? 'half hour' : `${d.roundToHours} h`} (minimum ${d.minimumOnSiteHours} h): ${r(raw)} ÷ ${est.crew} → <b>${hoursText(est.onSiteHours)} on site</b>.`);
    if (!est.quoteOnly) {
      items.push(`${est.crew} × ${est.onSiteHours} h × ${money(est.ratePerCleanerHour * 100)} per cleaner-hour = <b>${money(est.laborCents)}</b>.`);
      if (est.discount) items.push(`${esc(est.discount.label)}: ${est.discount.percent}% off = <b>−${money(est.discount.cents)}</b>.`);
      if (Number.isFinite(est.tax.rate)) items.push(`${esc(est.tax.label)} at ${taxPercent(est)} = <b>${money(est.tax.cents)}</b>.`);
    }
    if (est.addOnsPending) items.push('Extra tasks you picked (like inside the oven) are priced by our team when they confirm.');
    if (est.size && !est.sizeHours) items.push('Property size and photos help our team confirm the final time; they don\'t change this online estimate.');
    list.innerHTML = items.map((i) => `<li>${i}</li>`).join('');
  }

  function renderCounters() {
    if (!state.sel.category) return;
    const lim = limits();
    const office = isOffice();
    const counters = {
      bedrooms: { value: state.sel.bedrooms, min: lim.bedrooms.min, max: lim.bedrooms.max, one: office ? 'room' : 'bedroom' },
      bathrooms: { value: state.sel.bathrooms, min: lim.bathrooms.min, max: lim.bathrooms.max, one: office ? 'washroom' : 'bathroom' },
      floors: { value: state.sel.floors ?? C.floors.default, min: C.floors.min, max: C.floors.max, one: 'floor' },
    };
    for (const [key, c] of Object.entries(counters)) {
      const out = $(`#bk-count-${key}`);
      const text = key === 'bedrooms' && c.value === 0 && !office ? 'Studio' : String(c.value);
      const prev = Number(out.dataset.value);
      if (out.dataset.text !== text) {
        out.classList.remove('is-up', 'is-down');
        out.innerHTML = `<span class="${/\d/.test(text) ? '' : 'is-word'}">${text}</span>`;
        if (out.dataset.text !== undefined && !Number.isNaN(prev)) {
          void out.offsetWidth;
          out.classList.add(c.value > prev ? 'is-up' : 'is-down');
        }
        out.dataset.text = text;
        out.dataset.value = String(c.value);
      }
      $$(`.bk-round[data-room="${key}"]`, form).forEach((btn) => {
        const down = Number(btn.dataset.delta) < 0;
        btn.disabled = down ? c.value <= c.min : c.value >= c.max;
        btn.setAttribute('aria-label', `${down ? 'One fewer' : 'One more'} ${c.one}`);
      });
      const cap = $(`#bk-cap-${key}`);
      if (cap) {
        const word = c.value === 1 ? c.one : `${c.one}s`;
        cap.textContent = key === 'bedrooms' && c.value === 0 && !office ? 'Studio or open-concept space' : word;
      }
    }
    // floors illustration
    const stack = $('#bk-stack');
    const floors = state.sel.floors ?? 1;
    if (stack.childElementCount !== floors) {
      stack.innerHTML = Array.from({ length: floors }, (_, i) => `<i style="--n:${i}"></i>`).reverse().join('');
    }
  }

  function renderRequirements() {
    const quote = isQuote();
    $('#bk-address-opt').hidden = !quote;
    $('#bk-window-opt').hidden = !quote;
    $('#bk-pricing-block').hidden = !est || est.customQuote;
    $$('input[name="pricingType"]', form).forEach((i) => { i.checked = i.value === (est?.customQuote ? 'flat' : state.sel.pricingType); });
    $('#bk-window-block').hidden = isAirbnb();
    $('#bk-turnover-block').hidden = !isAirbnb();
  }

  /* ================================================================== trail, rail and nav */
  function chipText(id) {
    const d = state.d;
    const s = state.sel;
    if (!est && id !== 'category') return '';
    switch (id) {
      case 'category': return category()?.label || '';
      case 'kind': return s.propertyKind === 'commercial' ? 'Commercial space' : 'Home or condo';
      case 'bedrooms': return isOffice() ? plural(s.bedrooms, 'room') : (s.bedrooms === 0 ? 'Studio' : plural(s.bedrooms, 'bedroom'));
      case 'bathrooms': return isOffice() ? plural(s.bathrooms, 'washroom') : plural(s.bathrooms, 'bathroom');
      case 'size': return sizeText() || (s.size === 'unsure' ? 'Size not sure' : '');
      case 'floors': return plural(s.floors, 'floor');
      case 'service': return est.serviceLabel;
      case 'focus': return state.focus.length ? `${plural(state.focus.length, 'focus area')}` : (d.focusNotes ? 'Special requests' : 'No focus areas');
      case 'photos': { const n = state.photos.filter((p) => p.status === 'done').length; return n ? plural(n, 'photo') : 'No photos'; }
      case 'rhythm': return est.frequencyLabel;
      case 'time': {
        if (!d.preferredDate) return isQuote() ? 'Flexible timing' : '';
        const w = C.arrivalWindows.find((x) => x.value === d.preferredTime);
        return `${fmtDate(d.preferredDate)}${!isAirbnb() && w ? ` · ${w.label}` : ''}`;
      }
      case 'summary': return est.quoteOnly ? 'Quote request' : `${totalDisplay()} estimate`;
      case 'contact': return d.name.trim().split(/\s+/)[0] || '';
      default: return '';
    }
  }

  function renderTrail() {
    const trail = $('#bk-trail');
    const steps = activeSteps().filter((id) => id !== 'address' && id !== state.step && state.visited.includes(id));
    const chips = steps.map((id) => ({ id, text: chipText(id) })).filter((c) => c.text);
    if (!chips.length) {
      const hint = '<span class="bk-chip-hint">Your answers collect here as you go. Tap one to change it.</span>';
      if (trail.innerHTML !== hint) { trail.innerHTML = hint; trail.dataset.sig = ''; }
      return;
    }
    const sig = chips.map((c) => `${c.id}:${c.text}`).join('|');
    if (trail.dataset.sig === sig) return;
    const known = new Set((trail.dataset.ids || '').split(',').filter(Boolean));
    trail.dataset.sig = sig;
    trail.dataset.ids = chips.map((c) => c.id).join(',');
    trail.innerHTML = chips.map((c) => `<button type="button" class="bk-chip" data-goto="${c.id}" style="${known.has(c.id) ? 'animation:none' : ''}" aria-label="Change: ${esc(c.text)}">${esc(c.text)}</button>`).join('');
  }

  function renderNav() {
    const steps = activeSteps();
    const i = Math.max(0, stepIndex());
    const current = steps[i];
    backBtn.hidden = i <= 0;
    const total = state.sel.category ? steps.length : null;
    $('#bk-step-count').textContent = total ? `Step ${i + 1} of ${total}` : '';
    $$('[data-step-num]', form).forEach((el) => { el.textContent = total ? `Step ${i + 1} of ${total}` : ''; });
    const pending = state.photos.filter((p) => p.status === 'uploading').length;
    const labels = {
      category: state.sel.category ? 'Continue' : 'Choose a property type',
      focus: state.focus.length || state.d.focusNotes.trim() ? 'Continue' : 'Skip for now',
      photos: pending ? 'Continue (uploads keep going)' : state.photos.length ? 'Continue' : 'Skip photos',
      time: 'See my cleaning plan',
      summary: isQuote() ? 'Request my quote' : 'Book this clean',
      address: isQuote() ? 'Send quote request' : 'Send booking request',
    };
    if (!submitting) nextLabel.textContent = labels[current] || 'Continue';
    nextBtn.dataset.final = String(current === 'address');
    root.dataset.ready = String(Boolean(state.sel.category));
    nextBtn.disabled = submitting || (current === 'category' && !state.sel.category);

    const curChapter = CHAPTER[current];
    $$('#bk-rail li').forEach((li) => {
      const chapter = Number(li.dataset.chapter);
      const inChapter = steps.filter((id) => CHAPTER[id] === chapter);
      const pos = inChapter.indexOf(current);
      let fill = 0;
      if (!state.sel.category) fill = 0;
      else if (chapter < curChapter) fill = 100;
      else if (chapter === curChapter) fill = ((pos + 1) / inChapter.length) * 100;
      li.querySelector('i').style.setProperty('--fill', `${fill}%`);
      li.classList.toggle('is-current', chapter === curChapter);
      li.classList.toggle('is-done', chapter < curChapter);
      if (chapter === curChapter) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
  }

  /* ================================================================== announcements */
  let announceTimer;
  let lastAnnounced = '';
  function announce() {
    if (!est) return;
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      const text = est.quoteOnly
        ? `${est.serviceLabel}: ${totalDisplay()} requested.`
        : `Estimate updated: ${totalDisplay()} ${Number.isFinite(est.tax.rate) ? `including ${est.tax.label}` : 'before tax'}. ${plural(est.crew, 'cleaner')}, about ${hoursText(est.durationHours)}.`;
      if (text !== lastAnnounced) { lastAnnounced = text; liveEl.textContent = text; }
    }, 800);
  }

  /* ================================================================== main update */
  function update({ quiet = false } = {}) {
    settle();
    buildCategoryOptions();
    syncInputs();
    renderCounters();
    renderRequirements();
    renderTicket();
    renderCopy();
    renderMath();
    renderTrail();
    renderNav();
    renderFinish();
    renderGap();
    renderPhotoMeta();
    if (state.step === 'summary') renderSummary();
    root.dataset.category = state.sel.category || '';
    save();
    if (!quiet) announce();
  }

  function setCategory(id) {
    if (!P.getCategory(C, id)) return;
    const changed = state.sel.category !== id;
    if (changed) {
      const keep = state.sel.pricingType;
      state.sel = { ...blankSelection(), category: id, pricingType: keep };
      state.visited = ['category']; // a new journey starts its own answer trail
      builtFor = '';
      sweepPlans();
    }
    update();
  }

  /* ================================================================== navigation */
  function goTo(id, { focus = true, scroll = true } = {}) {
    clearTimeout(autoTimer);
    const steps = activeSteps();
    const target = steps.includes(id) ? id : steps[0];
    const prev = stepIndex();
    form.dataset.dir = reduceMotion.matches ? '' : (steps.indexOf(target) >= prev ? 'fwd' : 'back');
    state.step = target;
    if (!state.visited.includes(target)) state.visited.push(target);
    $$('.bk-step', form).forEach((section) => { section.hidden = section.dataset.step !== target; });
    if (target === 'address' && !state.clientKey) state.clientKey = uuid();
    if (target === 'time') {
      calMonth = (state.d.preferredDate || TODAY).slice(0, 7);
      calFocus = state.d.preferredDate || '';
      renderCalendar();
    }
    $('#bk-alert').hidden = true;
    update({ quiet: true });
    if (focus) $(`.bk-step[data-step="${target}"] .bk-q`, form)?.focus({ preventScroll: true });
    if (scroll) {
      const top = stage.getBoundingClientRect().top;
      if (top < 0 || top > innerHeight * 0.6) stage.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
    }
  }

  function next() {
    const steps = activeSteps();
    const current = state.step;
    if (current === 'address') { submit(); return; }
    if (!validateStep(current)) return;
    const i = steps.indexOf(current);
    goTo(steps[Math.min(i + 1, steps.length - 1)]);
  }
  function back() {
    const steps = activeSteps();
    const i = stepIndex();
    if (i > 0) goTo(steps[i - 1]);
  }
  /* Single-choice screens move on by themselves after a pointer selection. */
  function maybeAutoAdvance(step) {
    if (!AUTO_ADVANCE.has(step) || state.step !== step) return;
    if (performance.now() - lastPointer > 900) return;
    if (step === 'size' && state.sel.squareFeet) return;
    clearTimeout(autoTimer);
    autoTimer = setTimeout(() => { if (state.step === step) next(); }, reduceMotion.matches ? 120 : 420);
  }

  /* ================================================================== validation */
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const PHONE_RE = /^[+()\d.\-\s]{7,30}$/;
  const CA_POSTAL_RE = /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z][ -]?\d[ABCEGHJ-NPRSTV-Z]\d$/i;
  const GENERIC_POSTAL_RE = /^[\p{L}\p{N} -]{3,20}$/u;
  const FIELDS = {
    name: { input: '#bk-name', err: '#bk-err-name' },
    email: { input: '#bk-email', err: '#bk-err-email' },
    phone: { input: '#bk-phone', err: '#bk-err-phone' },
    addressLine: { input: '#bk-address', err: '#bk-err-address' },
    postalCode: { input: '#bk-postal', err: '#bk-err-postal' },
    squareFeet: { input: '#bk-sqft', err: '#bk-err-sqft' },
    preferredDate: { input: null, err: '#bk-err-date' },
    preferredTime: { input: null, err: '#bk-err-window' },
  };
  function fieldError(name) {
    const d = state.d;
    const v = (d[name] || '').trim();
    switch (name) {
      case 'name': return v.length >= 2 ? '' : 'Enter your full name.';
      case 'email': return EMAIL_RE.test(v) ? '' : (v ? 'That email doesn\'t look complete. Check for a typo.' : 'Enter your email address.');
      case 'phone':
        if (!v) return 'Enter a phone number so our team can reach you.';
        return PHONE_RE.test(v) && v.replace(/\D/g, '').length >= 7 ? '' : 'Enter a valid phone number.';
      case 'addressLine': return isQuote() || v.length >= 4 ? '' : 'Enter the street address for the clean.';
      case 'postalCode': return GENERIC_POSTAL_RE.test(v) ? '' : (v ? 'Enter a valid postal code, like M5V 2T6.' : 'Enter the postal code for the clean.');
      case 'squareFeet': {
        const raw = $('#bk-sqft').value.replace(/[,\s]/g, '');
        if (!raw) return '';
        const n = Number(raw);
        return Number.isInteger(n) && n >= 50 && n <= 500000 ? '' : 'Enter square footage as a number, like 1400.';
      }
      case 'preferredDate': return isQuote() || d.preferredDate ? '' : (isAirbnb() ? 'Pick the turnover date on the calendar.' : 'Pick a preferred date on the calendar.');
      case 'preferredTime': return isQuote() || isAirbnb() || d.preferredTime ? '' : 'Choose an arrival window.';
      default: return '';
    }
  }
  const STEP_FIELDS = { size: ['squareFeet'], contact: ['name', 'email', 'phone'], address: ['addressLine', 'postalCode'], time: ['preferredDate', 'preferredTime'] };

  function showFieldError(name, message) {
    const f = FIELDS[name];
    $(f.err).textContent = message;
    if (f.input) {
      const input = $(f.input);
      input.setAttribute('aria-invalid', String(Boolean(message)));
      if (message) input.classList.remove('is-valid');
    }
  }

  function validateStep(id) {
    if (id === 'category' && !state.sel.category) return false;
    let first = null;
    for (const name of STEP_FIELDS[id] || []) {
      const message = fieldError(name);
      showFieldError(name, message);
      if (message && !first) first = name;
    }
    if (first) {
      const f = FIELDS[first];
      const target = f.input ? $(f.input) : (first === 'preferredDate' ? $('.bk-day[tabindex="0"]', form) : $('input[name="preferredTime"]', form));
      target?.focus();
      return false;
    }
    return true;
  }

  function liveValidate(name) {
    const f = FIELDS[name];
    if (!f || !f.input) return;
    const message = fieldError(name);
    if (!message) showFieldError(name, '');
    $(f.input).classList.toggle('is-valid', !message && Boolean((state.d[name] ?? $(f.input).value).trim()));
  }

  /* ================================================================== postal code */
  function formatPostal(value) {
    const compact = value.toUpperCase().replace(/\s+/g, '');
    return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(compact) ? `${compact.slice(0, 3)} ${compact.slice(3)}` : value.toUpperCase();
  }
  function renderPostalHint() {
    const hint = $('#bk-postal-hint');
    const v = state.d.postalCode.trim();
    let text = '';
    let tone = '';
    if (CA_POSTAL_RE.test(v)) {
      const letter = v[0].toUpperCase();
      if (letter === 'M') { text = 'Toronto postal code. You\'re in our home city.'; tone = 'good'; }
      else if (letter === 'L') { text = 'Greater Toronto Area postal region. Our team will confirm coverage for your street.'; tone = 'good'; }
      else { text = 'This looks outside the GTA. You can still send your request, and our team will let you know if we can reach you.'; tone = 'warn'; }
    }
    hint.textContent = text;
    hint.dataset.tone = tone;
  }

  /* ================================================================== calendar */
  function renderCalendar() {
    const grid = $('#bk-cal-grid');
    const [y, m] = calMonth.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    $('#bk-cal-title').textContent = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first);
    $('#bk-cal-prev').disabled = calMonth <= TODAY.slice(0, 7);
    $('#bk-cal-next').disabled = calMonth >= LAST_DAY.slice(0, 7);
    if (!calFocus || calFocus.slice(0, 7) !== calMonth) {
      const candidates = [state.d.preferredDate, state.d.alternateDate].filter((d) => d && d.startsWith(calMonth));
      calFocus = candidates[0] || (TODAY.startsWith(calMonth) ? TODAY : `${calMonth}-01`);
      if (calFocus < TODAY) calFocus = TODAY;
    }
    const dows = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    let html = dows.map((d) => `<span class="bk-cal-dow" aria-hidden="true">${d}</span>`).join('');
    html += '<span aria-hidden="true"></span>'.repeat(first.getUTCDay());
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = `${calMonth}-${String(day).padStart(2, '0')}`;
      const disabled = iso < TODAY || iso > LAST_DAY;
      const pref = iso === state.d.preferredDate;
      const alt = iso === state.d.alternateDate;
      const cls = ['bk-day', iso === TODAY ? 'is-today' : '', pref ? 'is-preferred' : '', alt ? 'is-alternate' : ''].join(' ');
      const label = `${fmtLongDate(iso)}${iso === TODAY ? ', today' : ''}${pref ? ', your chosen date' : ''}${alt ? ', your backup date' : ''}`;
      html += `<button type="button" class="${cls}" data-date="${iso}" aria-label="${esc(label)}" aria-pressed="${pref || alt}" tabindex="${iso === calFocus ? 0 : -1}" ${disabled ? 'disabled' : ''}>${day}</button>`;
    }
    grid.innerHTML = html;
    const picked = [];
    const prefLabel = isAirbnb() ? 'Turnover' : 'Preferred';
    if (state.d.preferredDate) picked.push(`<span class="bk-picked">${prefLabel} · <b>${esc(fmtDate(state.d.preferredDate))}</b><button type="button" data-clear-date="preferredDate" aria-label="Clear ${prefLabel.toLowerCase()} date">×</button></span>`);
    if (state.d.alternateDate) picked.push(`<span class="bk-picked">Backup · <b>${esc(fmtDate(state.d.alternateDate))}</b><button type="button" data-clear-date="alternateDate" aria-label="Clear backup date">×</button></span>`);
    $('#bk-cal-picked').innerHTML = picked.join('');
    $$('input[name="calMode"]', form).forEach((i) => { i.checked = i.value === calMode; });
  }

  function pickDate(iso) {
    if (iso < TODAY || iso > LAST_DAY) return;
    if (calMode === 'alternate') {
      if (iso === state.d.preferredDate) return;
      state.d.alternateDate = state.d.alternateDate === iso ? '' : iso;
    } else {
      state.d.preferredDate = iso;
      if (state.d.alternateDate === iso) state.d.alternateDate = '';
      showFieldError('preferredDate', '');
      if (!state.d.alternateDate && !isAirbnb()) calMode = 'alternate';
    }
    calFocus = iso;
    renderCalendar();
    $(`.bk-day[data-date="${iso}"]`, form)?.focus();
    update();
  }

  function moveCalendarFocus(iso) {
    const target = iso < TODAY ? TODAY : iso > LAST_DAY ? LAST_DAY : iso;
    calFocus = target;
    if (target.slice(0, 7) !== calMonth) calMonth = target.slice(0, 7);
    renderCalendar();
    $(`.bk-day[data-date="${target}"]`, form)?.focus();
  }

  function renderFinish() {
    const el = $('#bk-finish');
    const w = C.arrivalWindows.find((x) => x.value === state.d.preferredTime);
    if (!est || !w || est.customQuote || !Number.isFinite(w.startHour) || !est.durationHours) { el.textContent = ''; return; }
    el.innerHTML = `Arriving ${fmtClock(w.startHour)}–${fmtClock(w.endHour)}, your crew would wrap up around <b>${fmtClock(w.startHour + est.durationHours)}–${fmtClock(w.endHour + est.durationHours)}</b> (about ${hoursText(est.durationHours)} on site).`;
  }

  /* Airbnb: does the clean fit between checkout and the next check-in? */
  function renderGap() {
    const el = $('#bk-gap');
    const out = clockToHours(state.d.checkoutTime);
    const inn = clockToHours(state.d.checkinTime);
    if (!isAirbnb() || out === null || inn === null || !est) { el.innerHTML = ''; el.dataset.tone = ''; return; }
    let gap = inn - out;
    if (gap <= 0) gap += 24;
    const need = est.durationHours || 0;
    const window = `Between <b>${fmtClock(out)}</b> checkout and <b>${fmtClock(inn)}</b> check-in${inn <= out ? ' the next day' : ''} there ${gap === 1 ? 'is' : 'are'} <b>${hoursText(gap)}</b>.`;
    if (!need) { el.innerHTML = window; el.dataset.tone = ''; return; }
    const spare = gap - need;
    let verdict;
    let tone;
    if (spare >= 1) { verdict = `Your crew needs about ${hoursText(need)}, so that fits comfortably.`; tone = 'good'; }
    else if (spare >= 0) { verdict = `Your crew needs about ${hoursText(need)}. That fits, but it's tight, so we'll plan arrival right at checkout.`; tone = 'warn'; }
    else { verdict = `Your crew needs about ${hoursText(need)}, which is longer than the gap. Our team will talk through options with you.`; tone = 'bad'; }
    el.innerHTML = `<span class="bk-gap-bar" aria-hidden="true"><i style="--w:${Math.min(100, (need / gap) * 100)}%"></i></span><span>${window} ${verdict}</span>`;
    el.dataset.tone = tone;
  }

  /* ================================================================== photos */
  const ALLOWED_TYPES = /^image\/(jpeg|png|webp)$/;
  const photoNeeded = () => {
    const s = state.sel;
    return s.category === 'renovation' || ['deep', 'move'].includes(s.service) || s.size === 'large'
      || (s.squareFeet && s.squareFeet > (isOffice() ? 5000 : 2000));
  };

  function renderPhotoMeta() {
    const rec = $('#bk-photo-recommend');
    const needed = Boolean(state.sel.category) && photoNeeded();
    rec.hidden = !needed;
    if (needed) {
      const why = state.sel.category === 'renovation' ? 'post-renovation projects'
        : state.sel.service === 'move' ? 'move-in and move-out cleans'
          : state.sel.service === 'deep' ? 'deep cleans' : 'larger properties';
      rec.textContent = `Strongly recommended for ${why}. Photos help us plan the right crew and give you a more accurate price.`;
    }
    const done = state.photos.filter((p) => p.status === 'done').length;
    const uploading = state.photos.filter((p) => p.status === 'uploading').length;
    const failed = state.photos.filter((p) => p.status === 'error').length;
    const parts = [];
    if (done) parts.push(`${plural(done, 'photo')} added`);
    if (uploading) parts.push(`${uploading} uploading…`);
    if (failed) parts.push(`${failed} didn't upload`);
    $('#bk-photo-status').textContent = parts.join(' · ');
    $('#bk-drop').classList.toggle('is-full', state.photos.length >= PHOTO_MAX);
  }

  function photoItemHtml(p) {
    const ring = p.status === 'uploading'
      ? `<span class="bk-ph-progress" style="--p:${Math.round((p.progress || 0) * 100)}"><span>${Math.round((p.progress || 0) * 100)}%</span></span>` : '';
    const err = p.status === 'error'
      ? `<span class="bk-ph-error"><span>${esc(p.error || 'Upload failed')}</span>${p.blob || p.file ? '<button type="button" class="bk-ph-retry" data-retry>Try again</button>' : ''}</span>` : '';
    return `
      <li class="bk-ph" data-key="${esc(p.key)}" data-status="${esc(p.status)}">
        <div class="bk-ph-media">
          ${p.thumb ? `<img src="${esc(p.thumb)}" alt="${esc(p.caption || `Photo ${p.name || ''}`)}">` : '<span class="bk-ph-placeholder" aria-hidden="true"></span>'}
          ${ring}${err}
          ${p.status === 'done' ? `<span class="bk-ph-ok" aria-hidden="true">${CHECK}</span>` : ''}
          <div class="bk-ph-tools">
            <button type="button" data-replace aria-label="Replace this photo" title="Replace">↻</button>
            <button type="button" data-remove aria-label="Remove this photo" title="Remove">×</button>
          </div>
        </div>
        <label class="sr-only" for="bk-cap-${esc(p.key)}">Description for this photo</label>
        <input class="bk-ph-caption" id="bk-cap-${esc(p.key)}" data-caption type="text" maxlength="200" placeholder="Add a description (optional)" value="${esc(p.caption || '')}">
      </li>`;
  }

  function renderPhotos() {
    const list = $('#bk-photos');
    const keys = state.photos.map((p) => p.key).join(',');
    if (list.dataset.keys !== keys || list.dataset.statuses !== state.photos.map((p) => p.status).join(',')) {
      const focused = document.activeElement?.dataset?.caption !== undefined ? document.activeElement.id : null;
      list.innerHTML = state.photos.map(photoItemHtml).join('');
      list.dataset.keys = keys;
      list.dataset.statuses = state.photos.map((p) => p.status).join(',');
      if (focused) document.getElementById(focused)?.focus();
    }
    renderPhotoMeta();
    renderNav();
  }

  function updatePhotoProgress(photo) {
    const ring = $(`.bk-ph[data-key="${photo.key}"] .bk-ph-progress`);
    if (!ring) return;
    const pct = Math.round((photo.progress || 0) * 100);
    ring.style.setProperty('--p', pct);
    ring.firstElementChild.textContent = `${pct}%`;
  }

  /* Re-encode to JPEG (max 2560 px): smaller uploads and location metadata is removed. */
  async function preparePhoto(file) {
    const okType = ALLOWED_TYPES.test(file.type) || (!file.type && /\.(jpe?g|png|webp)$/i.test(file.name));
    let bitmap = null;
    try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { bitmap = null; }
    if (!bitmap) {
      if (!okType) throw new Error('Please use a JPG, PNG or WEBP photo.');
      if (file.size > PHOTO_BYTES) throw new Error('This photo is over 10 MB.');
      return { blob: file, thumb: '' };
    }
    const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
    const t = document.createElement('canvas');
    const ts = Math.min(1, 360 / Math.max(canvas.width, canvas.height));
    t.width = Math.round(canvas.width * ts);
    t.height = Math.round(canvas.height * ts);
    t.getContext('2d').drawImage(canvas, 0, 0, t.width, t.height);
    const thumb = t.toDataURL('image/jpeg', 0.72);
    bitmap.close?.();
    if (!blob || blob.size > PHOTO_BYTES) {
      if (okType && file.size <= PHOTO_BYTES) return { blob: file, thumb };
      throw new Error('This photo is too large. Please choose one under 10 MB.');
    }
    return { blob, thumb };
  }

  function sendPhoto(photo) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/uploads');
      xhr.setRequestHeader('Content-Type', photo.blob.type || 'image/jpeg');
      xhr.setRequestHeader('X-File-Name', encodeURIComponent((photo.name || 'photo').slice(0, 120)));
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) { photo.progress = event.loaded / event.total; updatePhotoProgress(photo); }
      };
      xhr.onload = () => {
        let body = {};
        try { body = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
        if (xhr.status === 201 && body.id && body.token) resolve(body);
        else reject(new Error(body.error || 'Upload failed. Please try again.'));
      };
      xhr.onerror = () => reject(new Error('Upload failed. Check your connection.'));
      xhr.send(photo.blob);
    });
  }

  async function uploadPhoto(photo) {
    photo.status = 'uploading';
    photo.progress = 0;
    photo.error = '';
    renderPhotos();
    photo.promise = (async () => {
      try {
        if (!photo.blob) {
          const prepared = await preparePhoto(photo.file);
          photo.blob = prepared.blob;
          photo.thumb = prepared.thumb || photo.thumb;
          photo.file = null;
          renderPhotos();
        }
        const result = await sendPhoto(photo);
        photo.id = result.id;
        photo.token = result.token;
        photo.status = 'done';
        photo.progress = 1;
        photo.blob = null;
      } catch (error) {
        photo.status = 'error';
        photo.error = error.message;
      }
      renderPhotos();
      update({ quiet: true });
    })();
    return photo.promise;
  }

  function addFiles(fileList, { replaceKey = null } = {}) {
    const files = [...fileList];
    const errEl = $('#bk-err-photos');
    errEl.textContent = '';
    if (!files.length) return;
    let room = PHOTO_MAX - state.photos.length + (replaceKey ? 1 : 0);
    const rejected = [];
    for (const file of files) {
      if (room <= 0) { rejected.push(`You can add up to ${PHOTO_MAX} photos.`); break; }
      const looksImage = file.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
      if (!looksImage) { rejected.push(`${file.name} isn't a photo. Please use JPG, PNG or WEBP.`); continue; }
      if (file.size > PHOTO_BYTES * 4) { rejected.push(`${file.name} is too large.`); continue; }
      const photo = { key: uuid().slice(0, 8), name: file.name, file, blob: null, caption: '', thumb: '', status: 'uploading', progress: 0 };
      if (replaceKey) {
        const index = state.photos.findIndex((p) => p.key === replaceKey);
        if (index >= 0) {
          const [old] = state.photos.splice(index, 1, photo);
          photo.caption = old.caption;
          discardRemote(old);
        } else state.photos.push(photo);
        replaceKey = null;
      } else state.photos.push(photo);
      room -= 1;
      uploadPhoto(photo);
    }
    if (rejected.length) errEl.textContent = rejected.join(' ');
    renderPhotos();
  }

  function discardRemote(photo) {
    if (!photo.id || !photo.token) return;
    fetch(`/api/uploads/${photo.id}`, { method: 'DELETE', headers: { 'X-Upload-Token': photo.token } }).catch(() => {});
  }

  function removePhoto(key) {
    const index = state.photos.findIndex((p) => p.key === key);
    if (index < 0) return;
    const [photo] = state.photos.splice(index, 1);
    discardRemote(photo);
    renderPhotos();
    update({ quiet: true });
    const items = $$('.bk-ph');
    (items[Math.min(index, items.length - 1)]?.querySelector('[data-remove]') || $('#bk-file'))?.focus();
  }

  /* ================================================================== summary */
  function renderSummary() {
    if (!est) return;
    const d = state.d;
    const s = state.sel;
    const w = C.arrivalWindows.find((x) => x.value === d.preferredTime);
    const li = (text) => (text ? `<li>${text}</li>` : '');
    const firstOf = (chapter) => activeSteps().find((id) => CHAPTER[id] === chapter);
    const card = (title, step, items, extraClass = '') => `
      <div class="bk-sum ${extraClass}">
        <div class="bk-sum-head"><p>${title}</p><button type="button" class="bk-link" data-goto="${step}" aria-label="Edit ${title.toLowerCase()}">Edit</button></div>
        <ul>${items.join('')}</ul>
      </div>`;
    const focusLabels = focusOptions().filter((f) => state.focus.includes(f.id)).map((f) => f.label);
    const done = state.photos.filter((p) => p.status === 'done');
    const thumbs = done.slice(0, 6).map((p) => (p.thumb ? `<img src="${esc(p.thumb)}" alt="">` : '<span class="bk-sum-thumb"></span>')).join('');
    const timing = isAirbnb()
      ? [li(d.preferredDate ? `<b>${esc(fmtLongDate(d.preferredDate))}</b>` : 'Turnover date not chosen'),
        li(d.checkoutTime ? `Checkout ${esc(fmtClock(clockToHours(d.checkoutTime)))}` : ''),
        li(d.checkinTime ? `Next check-in ${esc(fmtClock(clockToHours(d.checkinTime)))}` : '')]
      : [li(d.preferredDate ? `<b>${esc(fmtLongDate(d.preferredDate))}</b>` : 'No date yet, timing is flexible'),
        li(w ? `${esc(w.label)} · ${esc(w.detail || '')}` : ''),
        li(d.alternateDate ? `Backup: ${esc(fmtLongDate(d.alternateDate))}` : '')];
    $('#bk-summary').innerHTML = [
      card('Your space', firstOf(0) === 'category' ? (activeSteps()[1] || 'category') : firstOf(0), [
        li(`<b>${esc(est.categoryLabel)}</b>`), li(esc(roomsText())), li(esc(sizeText())),
        li(s.floors ? esc(plural(s.floors, 'floor')) : ''),
      ]),
      card('Your clean', activeSteps().includes('service') ? 'service' : 'focus', [
        li(`<b>${esc(est.serviceLabel)}</b>`), li(esc(est.frequencyLabel)),
      ]),
      card('Focus areas', 'focus', [
        li(focusLabels.length ? esc(focusLabels.join(', ')) : 'No specific focus areas'),
        li(d.focusNotes.trim() ? `“${esc(d.focusNotes.trim().slice(0, 140))}${d.focusNotes.trim().length > 140 ? '…' : ''}”` : ''),
      ]),
      card('Photos', 'photos', [
        li(done.length ? `<span class="bk-sum-thumbs">${thumbs}</span>` : 'No photos added'),
        li(done.length ? esc(plural(done.length, 'photo')) : ''),
      ]),
      card('Timing', 'time', [...timing, li('<span class="bk-opt">Preferred timing, confirmed by our team</span>')], 'bk-sum--wide'),
    ].join('');
  }

  /* ================================================================== submission */
  const SERVER_FIELD_STEPS = [
    [/phone/i, 'contact', 'phone'], [/email/i, 'contact', 'email'], [/name/i, 'contact', 'name'],
    [/street address/i, 'address', 'addressLine'], [/postal/i, 'address', 'postalCode'],
    [/date/i, 'time', 'preferredDate'], [/arrival window/i, 'time', 'preferredTime'],
  ];

  function setBusy(busy, label = 'Sending your request…') {
    submitting = busy;
    nextBtn.disabled = busy;
    nextBtn.setAttribute('aria-busy', String(busy));
    backBtn.disabled = busy;
    if (busy) nextLabel.textContent = label;
    else renderNav();
  }
  function showAlert(message) {
    const alert = $('#bk-alert');
    alert.textContent = message;
    alert.hidden = false;
  }

  async function submit() {
    if (submitting) return;
    for (const step of ['contact', 'address', 'time']) {
      if (!activeSteps().includes(step)) continue;
      const bad = (STEP_FIELDS[step] || []).find((name) => fieldError(name));
      if (bad) { goTo(step); validateStep(step); return; }
    }
    // Wait for photos still uploading, then make sure none failed.
    const pending = state.photos.filter((p) => p.status === 'uploading');
    if (pending.length) {
      setBusy(true, `Finishing ${plural(pending.length, 'photo')}…`);
      await Promise.all(pending.map((p) => p.promise));
      setBusy(false);
    }
    if (state.photos.some((p) => p.status !== 'done')) {
      showAlert('One of your photos didn\'t upload. Go back to the photos step to try again or remove it.');
      return;
    }
    if (!state.clientKey) state.clientKey = uuid();
    const d = state.d;
    const s = state.sel;
    const payload = {
      clientKey: state.clientKey,
      requestType: isQuote() ? 'quote' : 'booking',
      service: s.service,
      name: d.name.trim(),
      email: d.email.trim(),
      phone: d.phone.trim(),
      contactMethod: d.contactMethod,
      addressLine: d.addressLine.trim(),
      unit: d.unit.trim(),
      city: d.city.trim(),
      postalCode: formatPostal(d.postalCode.trim()),
      accessMethod: d.accessMethod,
      accessNotes: d.accessNotes.trim(),
      hasPets: d.hasPets ? d.hasPets === 'yes' : null,
      preferredDate: d.preferredDate,
      alternateDate: isAirbnb() ? '' : d.alternateDate,
      preferredTime: isAirbnb() ? (d.preferredDate ? 'flexible' : '') : d.preferredTime,
      checkoutTime: isAirbnb() ? d.checkoutTime : '',
      checkinTime: isAirbnb() ? d.checkinTime : '',
      message: d.message.trim(),
      focusAreas: state.focus,
      focusNotes: d.focusNotes.trim(),
      photos: state.photos.map((p) => ({ id: p.id, token: p.token, caption: p.caption.trim() })),
      website: $('#bk-website').value,
      estimate: { ...s },
    };
    setBusy(true);
    $('#bk-alert').hidden = true;
    const started = performance.now();
    try {
      const response = await fetch('/api/bookings', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      let result = {};
      try { result = await response.json(); } catch { /* non-JSON */ }
      if (!response.ok) {
        const error = new Error(result.error || (response.status === 429
          ? `You've sent several requests in a short time. Please wait a few minutes, or call ${PHONE_DISPLAY}.`
          : `We couldn't send your request. Please try again, or call ${PHONE_DISPLAY}.`));
        error.status = response.status;
        throw error;
      }
      const wait = 700 - (performance.now() - started);
      if (wait > 0 && !reduceMotion.matches) await new Promise((r) => setTimeout(r, wait));
      const done = {
        reference: result.reference,
        requestType: result.requestType || payload.requestType,
        createdAt: result.createdAt || new Date().toISOString(),
        estimate: result.estimate || est,
        firstName: payload.name.split(/\s+/)[0],
        email: payload.email,
        phone: payload.phone,
        contactMethod: payload.contactMethod,
        preferredDate: payload.preferredDate,
        alternateDate: payload.alternateDate,
        preferredTime: payload.preferredTime,
        checkoutTime: payload.checkoutTime,
        checkinTime: payload.checkinTime,
        photoCount: payload.photos.length,
        focus: focusOptions().filter((f) => state.focus.includes(f.id)).map((f) => f.label),
      };
      store.set(DONE_STORE, done);
      const keep = blankDetails();
      for (const key of ['name', 'email', 'phone', 'contactMethod', 'addressLine', 'unit', 'city', 'postalCode', 'accessMethod', 'accessNotes', 'hasPets']) keep[key] = d[key];
      state.d = keep;
      state.photos = [];
      state.focus = [];
      state.clientKey = '';
      state.step = 'category';
      state.visited = ['category'];
      store.set(STORE, { v: 3, step: 'category', visited: ['category'], sel: state.sel, focus: [], d: state.d, photos: [], clientKey: '' });
      setBusy(false);
      showDone(done, { animate: true });
    } catch (error) {
      setBusy(false);
      if (error instanceof TypeError) {
        showAlert(`We couldn't reach our booking service. Check your connection and try again. Your answers are saved on this page. You can also call ${PHONE_DISPLAY}.`);
        return;
      }
      if (/photo/i.test(error.message)) {
        goTo('photos');
        $('#bk-err-photos').textContent = error.message;
        return;
      }
      const match = error.status === 400 && SERVER_FIELD_STEPS.find(([re]) => re.test(error.message));
      if (match) {
        const [, step, field] = match;
        goTo(step);
        showFieldError(field, error.message);
        return;
      }
      showAlert(error.message);
    }
  }

  /* ================================================================== confirmation */
  function showDone(info, { animate = false } = {}) {
    const quote = info.requestType === 'quote';
    const e = info.estimate;
    const w = C.arrivalWindows.find((x) => x.value === info.preferredTime);
    const reach = info.contactMethod === 'phone' && info.phone ? `call you at <b>${esc(info.phone)}</b>`
      : info.contactMethod === 'text' && info.phone ? `text you at <b>${esc(info.phone)}</b>`
        : `email you at <b>${esc(info.email)}</b>`;
    const bubbles = animate && !reduceMotion.matches
      ? Array.from({ length: 14 }, (_, i) => {
        const angle = (i / 14) * Math.PI * 2;
        const dist = 60 + (i % 3) * 28;
        return `<i style="--s:${8 + (i % 4) * 5}px;--x:${Math.round(Math.cos(angle) * dist)}px;--y:${Math.round(Math.sin(angle) * dist - 30)}px;--d:${0.45 + (i % 5) * 0.06}s"></i>`;
      }).join('') : '';
    let day = 'Timing to be arranged with you';
    if (info.preferredDate) {
      day = esc(fmtLongDate(info.preferredDate));
      if (info.checkoutTime) day += ` · after ${esc(fmtClock(clockToHours(info.checkoutTime)))} checkout`;
      else if (w && info.preferredTime !== 'flexible') day += ` · ${esc(w.label.toLowerCase())}`;
      if (info.alternateDate) day += ` (backup ${esc(fmtDate(info.alternateDate))})`;
    }
    const extra = {
      focus: info.focus?.length ? plural(info.focus.length, 'area') : '',
      photos: info.photoCount ? plural(info.photoCount, 'photo') : '',
    };
    doneEl.innerHTML = `
      <div class="bk-done-hero">
        <div class="bk-check" aria-hidden="true"><svg viewBox="0 0 84 84"><circle cx="42" cy="42" r="39"/><path d="M26 43l11 11 21-23"/></svg><div class="bk-bubbles">${bubbles}</div></div>
        <span class="bk-status">Received · awaiting confirmation</span>
        <h3 id="bk-done-title">${quote ? 'Quote request' : 'Booking request'} received${info.firstName ? `, ${esc(info.firstName)}` : ''}.</h3>
        <p class="bk-done-lead">It's with our team now${info.photoCount ? `, along with your ${plural(info.photoCount, 'photo')}` : ''}. This isn't a confirmed appointment yet. We'll ${reach} to confirm ${quote ? 'your price' : 'the time and final price'}. Nothing is charged online.</p>
        <div class="bk-ref"><span><small>Your reference</small><b id="bk-ref-code">${esc(info.reference)}</b></span><button type="button" class="bk-btn-quiet" data-copy-ref>Copy</button></div>
        <ol class="bk-next-steps">
          <li class="is-done"><i>✓</i><div><b>Request received</b><span>Saved ${esc(new Date(info.createdAt).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' }))}</span></div></li>
          <li><i>2</i><div><b>Our team reviews it</b><span>We check your details${info.photoCount ? ', photos' : ''} and the timing you asked for.</span></div></li>
          <li><i>3</i><div><b>We confirm with you</b><span>${quote ? 'You get your quote before anything is booked.' : 'You get the confirmed time and price before anything is final.'}</span></div></li>
          <li><i>4</i><div><b>Cleaning day</b><span>${day}</span></div></li>
        </ol>
        <div class="bk-done-actions">
          <button type="button" class="bk-btn-quiet" data-print>Print or save</button>
          <button type="button" class="bk-btn-quiet" data-new>Start a new request</button>
          <a class="bk-btn-quiet" href="${PHONE_LINK}">Questions? ${PHONE_DISPLAY}</a>
        </div>
      </div>
      <div class="bk-done-card">
        <h4>${quote ? 'What you asked for' : 'Your estimate'}</h4>
        <div class="bk-lines" id="bk-done-lines"></div>
        <div class="bk-total"><p class="bk-total-label">${esc(totalLabel(e))}</p><p class="bk-total-num">${esc(totalDisplay(e))}</p></div>
        <p class="bk-ticket-fine">Estimate only. Our team confirms the final price.</p>
      </div>`;
    renderLinesInto($('#bk-done-lines', doneEl), e, extra, false);
    root.dataset.mode = 'done';
    doneEl.hidden = false;
    document.documentElement.classList.remove('bk-in-view');
    setTicketExpanded(false);
    if (animate) {
      doneEl.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
      doneEl.focus({ preventScroll: true });
      liveEl.textContent = `${quote ? 'Quote' : 'Booking'} request received. Reference ${info.reference}. Awaiting confirmation from our team.`;
    }
  }

  function startNew() {
    store.del(DONE_STORE);
    root.dataset.mode = '';
    doneEl.hidden = true;
    doneEl.innerHTML = '';
    calMode = 'preferred';
    state.sel = blankSelection();
    builtFor = '';
    renderPhotos();
    goTo('category');
  }

  /* ================================================================== mobile sheet */
  let scrim = null;
  function setTicketExpanded(open) {
    ticket.dataset.expanded = String(open);
    $('#bk-peek').setAttribute('aria-expanded', String(open));
    $('#bk-peek-cta').textContent = open ? 'Hide' : 'Details';
    if (open && !scrim) {
      scrim = document.createElement('div');
      scrim.className = 'bk-scrim';
      scrim.addEventListener('click', () => setTicketExpanded(false));
      root.insertBefore(scrim, ticket); // same stacking context as the ticket
    } else if (!open && scrim) {
      scrim.remove();
      scrim = null;
    }
  }

  /* ================================================================== events */
  function bindEvents() {
    form.addEventListener('submit', (event) => { event.preventDefault(); next(); });
    backBtn.addEventListener('click', back);
    form.addEventListener('pointerdown', () => { lastPointer = performance.now(); }, { passive: true });
    // Tapping the option that is already selected fires no "change", but should still move on.
    form.addEventListener('click', (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || input.type !== 'radio' || !input.checked) return;
      const stepId = input.closest('.bk-step')?.dataset.step;
      if (stepId) maybeAutoAdvance(stepId);
    });

    form.addEventListener('change', (event) => {
      const t = event.target;
      switch (t.name) {
        case 'category': setCategory(t.value); maybeAutoAdvance('category'); break;
        case 'propertyKind': state.sel.propertyKind = t.value; sweepPlans(); update(); maybeAutoAdvance('kind'); break;
        case 'service': {
          const [svc, plan] = t.value.split('|');
          state.sel.service = svc;
          state.sel.plan = plan || null;
          builtFor = '';
          sweepPlans();
          update();
          maybeAutoAdvance('service');
          break;
        }
        case 'size': state.sel.size = t.value; update(); maybeAutoAdvance('size'); break;
        case 'frequency': state.sel.frequency = t.value; update(); maybeAutoAdvance('rhythm'); break;
        case 'focus': {
          const set = new Set(state.focus);
          if (t.checked) set.add(t.value); else set.delete(t.value);
          state.focus = focusOptions().filter((f) => set.has(f.id)).map((f) => f.id);
          if (t.value === 'other' && t.checked) setTimeout(() => $('#bk-focus-notes').focus(), 60);
          update();
          break;
        }
        case 'pricingType': state.sel.pricingType = t.value; update(); break;
        case 'calMode': calMode = t.value; renderCalendar(); break;
        case 'contactMethod': case 'accessMethod': case 'hasPets': case 'preferredTime':
          state.d[t.name] = t.value;
          if (t.name === 'preferredTime') showFieldError('preferredTime', '');
          update({ quiet: true });
          break;
        default: break;
      }
    });

    form.addEventListener('input', (event) => {
      const t = event.target;
      if (t.dataset.caption !== undefined) {
        const photo = state.photos.find((p) => `bk-cap-${p.key}` === t.id);
        if (photo) { photo.caption = t.value; save(); }
        return;
      }
      if (t.name === 'squareFeet') {
        const n = Number(t.value.replace(/[,\s]/g, ''));
        state.sel.squareFeet = Number.isInteger(n) && n >= 50 && n <= 500000 ? n : null;
        // Pick the matching size automatically.
        if (state.sel.squareFeet) {
          const match = P.sizeOptions(C, state.sel.category).find((o) => o.id !== 'unsure' && (o.maxSqft === null || o.maxSqft === undefined || state.sel.squareFeet <= o.maxSqft));
          if (match) state.sel.size = match.id;
        }
        if (!fieldError('squareFeet')) showFieldError('squareFeet', '');
        update();
        return;
      }
      if (!(t.name in state.d) || t.type === 'radio') return;
      state.d[t.name] = t.value;
      if (t.name === 'postalCode') renderPostalHint();
      if (t.name === 'checkoutTime' || t.name === 'checkinTime') renderGap();
      if (t.name === 'focusNotes') { $('#bk-focus-count').textContent = t.value.length > 800 ? `${1000 - t.value.length} characters left` : ''; renderNav(); }
      liveValidate(t.name);
      save();
    });

    form.addEventListener('focusout', (event) => {
      const t = event.target;
      if (!(t.name in FIELDS) || !t.value) return;
      if (t.name === 'postalCode') {
        const formatted = formatPostal(t.value.trim());
        if (formatted !== t.value) { t.value = formatted; state.d.postalCode = formatted; save(); }
        renderPostalHint();
      }
      if (t.name === 'squareFeet' && state.sel.squareFeet) t.value = state.sel.squareFeet.toLocaleString('en-CA');
      showFieldError(t.name, fieldError(t.name));
      liveValidate(t.name);
    });

    form.addEventListener('click', (event) => {
      const stepper = event.target.closest('.bk-round[data-room]');
      if (stepper) {
        const key = stepper.dataset.room;
        const lim = key === 'floors' ? C.floors : limits()[key];
        const current = state.sel[key] ?? lim.default;
        state.sel[key] = Math.max(lim.min, Math.min(lim.max, current + Number(stepper.dataset.delta)));
        update();
        return;
      }
      const day = event.target.closest('.bk-day');
      if (day && !day.disabled) { pickDate(day.dataset.date); return; }
      const clear = event.target.closest('[data-clear-date]');
      if (clear) {
        state.d[clear.dataset.clearDate] = '';
        if (clear.dataset.clearDate === 'preferredDate') calMode = 'preferred';
        renderCalendar();
        update({ quiet: true });
        return;
      }
      const ph = event.target.closest('.bk-ph');
      if (ph) {
        if (event.target.closest('[data-remove]')) { removePhoto(ph.dataset.key); return; }
        if (event.target.closest('[data-replace]')) { const input = $('#bk-replace'); input.dataset.key = ph.dataset.key; input.click(); return; }
        if (event.target.closest('[data-retry]')) { const photo = state.photos.find((p) => p.key === ph.dataset.key); if (photo) uploadPhoto(photo); return; }
      }
      const go = event.target.closest('[data-goto]');
      if (go) goTo(go.dataset.goto);
    });

    $('#bk-trail').addEventListener('click', (event) => {
      const chip = event.target.closest('[data-goto]');
      if (chip) goTo(chip.dataset.goto);
    });

    // Photos: file pickers, camera, drag and drop, replace.
    $('#bk-file').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
    $('#bk-camera').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
    $('#bk-replace').addEventListener('change', (e) => { addFiles(e.target.files, { replaceKey: e.target.dataset.key }); e.target.value = ''; });
    const drop = $('#bk-drop');
    let dragDepth = 0;
    drop.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth += 1; drop.classList.add('is-over'); });
    drop.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    drop.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) drop.classList.remove('is-over'); });
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      dragDepth = 0;
      drop.classList.remove('is-over');
      addFiles(e.dataTransfer.files);
    });

    // cursor-following glow on cards
    stage.addEventListener('pointermove', (event) => {
      const body = event.target.closest?.('.bk-svc-body, .bk-cat-body, .bk-fcard-body');
      if (!body || event.pointerType === 'touch') return;
      const r = body.getBoundingClientRect();
      body.style.setProperty('--mx', `${event.clientX - r.left}px`);
      body.style.setProperty('--my', `${event.clientY - r.top}px`);
    }, { passive: true });

    $('#bk-cal-prev').addEventListener('click', () => {
      const [y, m] = calMonth.split('-').map(Number);
      calMonth = toIso(new Date(Date.UTC(y, m - 2, 1))).slice(0, 7);
      calFocus = '';
      renderCalendar();
    });
    $('#bk-cal-next').addEventListener('click', () => {
      const [y, m] = calMonth.split('-').map(Number);
      calMonth = toIso(new Date(Date.UTC(y, m, 1))).slice(0, 7);
      calFocus = '';
      renderCalendar();
    });
    $('#bk-cal-grid').addEventListener('keydown', (event) => {
      const day = event.target.closest('.bk-day');
      if (!day) return;
      const iso = day.dataset.date;
      const dow = toDate(iso).getUTCDay();
      const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -dow, End: 6 - dow };
      let target = null;
      if (event.key in moves) target = addDays(iso, moves[event.key]);
      else if (event.key === 'PageUp' || event.key === 'PageDown') {
        const d = toDate(iso);
        d.setUTCMonth(d.getUTCMonth() + (event.key === 'PageUp' ? -1 : 1));
        target = toIso(d);
      }
      if (target) { event.preventDefault(); moveCalendarFocus(target); }
    });

    $('#bk-share').addEventListener('click', async () => {
      const url = `${location.origin}${location.pathname}?est=${encodeShare()}#estimate`;
      const status = $('#bk-share-status');
      const field = $('#bk-share-field');
      try {
        await navigator.clipboard.writeText(url);
        status.textContent = 'Link copied. It shares your selections, not your personal details.';
        field.hidden = true;
      } catch {
        field.hidden = false;
        field.value = url;
        field.select();
        status.textContent = 'Copy this link:';
      }
    });

    $('#bk-peek').addEventListener('click', () => setTicketExpanded(ticket.dataset.expanded !== 'true'));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && ticket.dataset.expanded === 'true') { setTicketExpanded(false); $('#bk-peek').focus(); }
    });

    doneEl.addEventListener('click', async (event) => {
      if (event.target.closest('[data-print]')) window.print();
      if (event.target.closest('[data-new]')) startNew();
      const copy = event.target.closest('[data-copy-ref]');
      if (copy) {
        try {
          await navigator.clipboard.writeText($('#bk-ref-code').textContent);
          copy.textContent = 'Copied';
        } catch {
          const range = document.createRange();
          range.selectNodeContents($('#bk-ref-code'));
          getSelection().removeAllRanges();
          getSelection().addRange(range);
          copy.textContent = 'Selected';
        }
        setTimeout(() => { copy.textContent = 'Copy'; }, 1800);
      }
    });

    // Service links elsewhere on the page start the matching journey.
    $$('[data-quote-service]').forEach((link) => link.addEventListener('click', (event) => {
      const svcId = link.dataset.quoteService;
      const catId = SERVICE_TO_CATEGORY[svcId];
      if (!catId) return;
      event.preventDefault();
      if (root.dataset.mode === 'done') startNew();
      setCategory(catId);
      const type = cleaningTypes().find((t) => t.service === svcId);
      if (type) { state.sel.service = type.service; state.sel.plan = type.plan; builtFor = ''; }
      update();
      goTo(activeSteps()[1], { focus: false, scroll: false });
      document.getElementById('estimate').scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
      setTimeout(() => $(`.bk-step[data-step="${state.step}"] .bk-q`)?.focus({ preventScroll: true }), reduceMotion.matches ? 0 : 600);
    }));

    // Keep step buttons above the mobile estimate bar.
    const peek = $('#bk-peek');
    new ResizeObserver(() => {
      document.documentElement.style.setProperty('--bk-peek-h', `${peek.offsetHeight + (parseFloat(getComputedStyle(ticket).paddingBottom) || 0)}px`);
    }).observe(peek);

    new IntersectionObserver((entries) => {
      const visible = entries.some((e) => e.isIntersecting) && root.dataset.mode !== 'done';
      document.documentElement.classList.toggle('bk-in-view', visible);
      if (!visible) setTicketExpanded(false);
    }, { rootMargin: '0px 0px -25% 0px' }).observe(stage);
  }

  /* ================================================================== init */
  buildCategories();
  restore();
  settle();
  buildCategoryOptions();
  bindEvents();
  renderPostalHint();
  renderPhotos();
  if (!activeSteps().includes(state.step)) state.step = 'category';
  goTo(state.step, { focus: false, scroll: false });
  form.dataset.dir = '';
  const done = store.get(DONE_STORE);
  if (done && done.reference && done.estimate) showDone(done);

  window.CleanseEstimator = {
    get estimate() { return est; },
    get state() { return state; },
  };
})();
