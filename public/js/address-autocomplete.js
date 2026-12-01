/* Cleanse Cleaning: address suggestions for the booking page (Street, City and Postal code fields).
 *
 * Suggestions appear as the customer types, Google-Maps style:
 *   - built-in: our service areas, their neighbourhoods, postal-code prefixes, and a whole address typed on one line
 *     (no external service needed; always on)
 *   - Google: real Canadian street addresses from Google Places (New), biased to the GTA. Only when the server has a
 *     GOOGLE_MAPS_BROWSER_KEY (see GET /api/address/config). If Google fails for any reason the built-in list still works.
 *
 * CleanseSuggest.attach(rootElement, { fields: ['street','city','postal'], area: cfg, onPick(fill, meta) })
 * The fields are found by id (#bw-street etc.) at event time, so the page can re-render freely.
 */
(function () {
  'use strict';
  const A = window.CleanseArea;
  const GTA_BOUNDS = { north: 44.62, south: 42.95, east: -78.55, west: -80.25 };
  let mapsKey = null, configLoaded = null, googleReady = null, token = null, cfgRef = {};

  function loadConfig() {
    if (!configLoaded) {
      configLoaded = fetch('/api/address/config', { headers: { Accept: 'application/json' } })
        .then((r) => (r.ok ? r.json() : {})).then((j) => { mapsKey = j.googleMapsKey || null; }).catch(() => { mapsKey = null; });
    }
    return configLoaded;
  }
  function loadGoogle() {
    if (googleReady) return googleReady;
    googleReady = loadConfig().then(() => {
      if (!mapsKey) return null;
      if (window.google?.maps?.importLibrary) return window.google.maps.importLibrary('places');
      return new Promise((resolve, reject) => {
        const cb = `__cleanseMaps${Date.now()}`;
        window[cb] = () => { delete window[cb]; resolve(window.google.maps.importLibrary('places')); };
        const s = document.createElement('script');
        s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(mapsKey)}&v=weekly&loading=async&libraries=places&region=CA&language=en&callback=${cb}`;
        s.async = true;
        s.onerror = () => reject(new Error('Google Maps did not load'));
        document.head.appendChild(s);
      });
    }).catch((err) => { console.warn('Address suggestions: using built-in list only.', err?.message || err); return null; });
    return googleReady;
  }
  async function googleSuggest(text) {
    const places = await loadGoogle();
    if (!places || text.trim().length < 3) return [];
    try {
      if (!token) token = new places.AutocompleteSessionToken();
      const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: text, includedRegionCodes: ['ca'], locationBias: GTA_BOUNDS, sessionToken: token, language: 'en-CA', region: 'ca',
      });
      return (suggestions || []).map((s) => s.placePrediction).filter(Boolean).slice(0, 5).map((p) => ({
        type: 'google', label: p.mainText?.text || p.text?.text || '', detail: p.secondaryText?.text || '', prediction: p,
      }));
    } catch (err) {
      console.warn('Google address suggestions unavailable:', err?.message || err);
      return [];
    }
  }
  async function googleDetails(prediction) {
    const place = prediction.toPlace();
    await place.fetchFields({ fields: ['addressComponents', 'formattedAddress'] });
    token = null; // a pick ends the billing session
    const get = (type, short) => { const c = (place.addressComponents || []).find((x) => x.types.includes(type)); return c ? (short ? c.shortText : c.longText) : ''; };
    // a picked city / neighbourhood has no route: fill the city and leave the street for the customer
    // short street form ("Queen St W") = what the customer saw in the list and what Canada Post uses
    const street = [get('street_number'), get('route', true)].filter(Boolean).join(' ');
    const unit = get('subpremise');
    // Toronto districts that are their own service areas (North York, Etobicoke, Scarborough…) win over "Toronto"
    const district = [get('sublocality_level_1'), get('sublocality')].find((d) => d && A.matchPlace(cfgRef, d)?.kind === 'area');
    const city = district || get('locality') || get('sublocality_level_1') || get('sublocality') || get('neighborhood') || get('postal_town') || get('administrative_area_level_3');
    const postal = get('postal_code');
    return { street, ...(unit ? { unit } : {}), ...(city ? { city } : {}), province: get('administrative_area_level_1', true) || 'ON', ...(postal ? { postal } : {}), formatted: place.formattedAddress || '' };
  }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.4"/></svg>';
  const AREA_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21h18M5 21V9l7-5 7 5v12"/><path d="M10 21v-6h4v6"/></svg>';
  const MAIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>';

  function attach(root, opts) {
    const fields = opts.fields || ['street', 'city', 'postal'];
    const cfg = opts.area || {};
    cfgRef = cfg;
    let list = null, items = [], active = -1, input = null, seq = 0, gTimer = 0;

    const ids = new Set(fields.map((f) => `bw-${f}`));
    const isField = (el) => el && el.tagName === 'INPUT' && ids.has(el.id);
    const fieldOf = (el) => el.id.slice(3);

    function close() {
      if (list) list.remove();
      if (input) { input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
      list = null; items = []; active = -1;
    }
    function prime(el) {
      if (el.getAttribute('role') === 'combobox') return;
      el.setAttribute('role', 'combobox');
      el.setAttribute('aria-autocomplete', 'list');
      el.setAttribute('aria-expanded', 'false');
      el.setAttribute('aria-controls', `${el.id}-suggest`);
      el.setAttribute('autocomplete', 'off'); // our list replaces the browser's own dropdown
    }
    function render(el, results, query) {
      close();
      input = el;
      if (!results.length) return;
      items = results;
      list = document.createElement('ul');
      list.className = 'bw-suggest';
      list.id = `${el.id}-suggest`;
      list.setAttribute('role', 'listbox');
      list.setAttribute('aria-label', 'Suggested locations');
      list.innerHTML = results.map((s, i) => {
        const ico = s.type === 'postal' ? MAIL : s.type === 'area' || s.type === 'hood' ? AREA_ICO : PIN;
        const badge = s.status === 'in' ? '<span class="bw-suggest-tag">Service area</span>' : s.status === 'out' ? '<span class="bw-suggest-tag is-out">Outside area</span>' : '';
        return `<li role="option" id="${el.id}-opt-${i}" class="bw-suggest-item${s.status === 'out' ? ' is-out' : ''}" data-i="${i}" aria-selected="false">
          <span class="bw-suggest-ico">${ico}</span><span class="bw-suggest-text"><b>${highlight(s.label, query)}</b>${s.detail ? `<small>${esc(s.detail)}</small>` : ''}</span>${badge}</li>`;
      }).join('') + (results.some((s) => s.type === 'google') ? '<li class="bw-suggest-foot" aria-hidden="true">Powered by Google</li>' : '');
      el.closest('.bw-input').appendChild(list);
      el.setAttribute('aria-expanded', 'true');
      // keep the whole list visible above the fixed Continue bar (mainly on phones); the guided booking's bar is .gs-bar
      const bar = document.querySelector('.gs-bar-in') || document.querySelector('.bw-bar-in') || document.querySelector('.bw-bar');
      const limit = (bar ? bar.getBoundingClientRect().top : innerHeight) - 8;
      const lr = list.getBoundingClientRect();
      if (lr.bottom > limit) {
        const room = el.getBoundingClientRect().top - 72; // never scroll the field itself out of view
        const by = Math.min(lr.bottom - limit, Math.max(0, room));
        if (by > 0) window.scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
    }
    function highlight(label, query) {
      const q = String(query || '').trim();
      const i = q ? label.toLowerCase().indexOf(q.toLowerCase()) : -1;
      return i < 0 ? esc(label) : `${esc(label.slice(0, i))}<mark>${esc(label.slice(i, i + q.length))}</mark>${esc(label.slice(i + q.length))}`;
    }
    function move(step) {
      if (!list || !items.length) return;
      active = (active + step + items.length) % items.length;
      list.querySelectorAll('[role="option"]').forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
      const li = list.querySelector(`#${input.id}-opt-${active}`);
      input.setAttribute('aria-activedescendant', li.id);
      li.scrollIntoView({ block: 'nearest' });
    }
    async function pick(i) {
      const s = items[i];
      const el = input;
      if (!s || !el) return;
      close();
      let fill = s.fill || {};
      if (s.type === 'google') {
        try { fill = await googleDetails(s.prediction); } catch (err) { console.warn('Google place details failed:', err?.message || err); fill = A.parseAddress(`${s.label}, ${s.detail}`, cfg); }
      }
      opts.onPick?.(fill, { from: fieldOf(el), suggestion: s });
    }
    async function update(el) {
      const field = fieldOf(el);
      const text = el.value;
      const my = ++seq;
      const local = A.suggestPlaces(cfg, text, { field, limit: field === 'street' ? 4 : 6 });
      render(el, local, text);
      clearTimeout(gTimer);
      if (field !== 'street' || text.trim().length < 3) return;
      gTimer = setTimeout(async () => {
        const google = await googleSuggest(text);
        if (my !== seq || document.activeElement !== el || !google.length) return;
        // Google street addresses first, then our areas
        const merged = [...google.map((g) => ({ ...g, status: statusFor(g) })), ...local.filter((l) => l.type !== 'address').slice(0, 2)];
        render(el, merged, text);
      }, 200);
    }
    function statusFor(g) {
      const parts = String(g.detail || '').split(',').map((x) => x.trim());
      const prov = parts.map((p) => A.provinceCode(p.split(' ')[0])).find(Boolean) || '';
      const city = parts.find((p) => A.matchPlace(cfg, p)) || '';
      return A.areaStatus(cfg, { city, province: prov }).status;
    }

    root.addEventListener('focusin', (e) => { if (isField(e.target)) { prime(e.target); if (fieldOf(e.target) === 'street') loadGoogle(); } });
    root.addEventListener('input', (e) => { if (isField(e.target)) { prime(e.target); update(e.target); } });
    root.addEventListener('keydown', (e) => {
      if (!isField(e.target)) return;
      if (e.key === 'ArrowDown') { if (!list) update(e.target); else move(1); e.preventDefault(); }
      else if (e.key === 'ArrowUp' && list) { move(-1); e.preventDefault(); }
      else if (e.key === 'Enter' && list && active >= 0) { e.preventDefault(); e.stopPropagation(); pick(active); }
      else if (e.key === 'Escape' && list) { e.stopPropagation(); close(); }
      else if (e.key === 'Tab') close();
    }, true);
    root.addEventListener('focusout', (e) => { if (isField(e.target)) setTimeout(() => { if (!list || document.activeElement !== input) close(); }, 120); });
    // mousedown keeps focus in the input; click picks
    root.addEventListener('mousedown', (e) => { if (e.target.closest?.('.bw-suggest')) e.preventDefault(); });
    root.addEventListener('click', (e) => { const li = e.target.closest?.('.bw-suggest-item'); if (li) pick(Number(li.dataset.i)); });
    return { close, preload: loadConfig };
  }

  window.CleanseSuggest = { attach };
})();
