/* Cleanse Cleaning: Canadian address helpers shared by the booking page and the server.
 *
 *   normalizePostal('l5b-2c9')         -> 'L5B 2C9'   (also accepts 'L5B2C9', 'l5b 2c9', or just the first half 'L5B')
 *   postalKind('L5B 2C9')              -> 'full' | 'fsa' | 'empty' | 'invalid'
 *   parseAddress('10 Queen St, Mississauga, ON L5B 2C9') -> { street, city, province, postal }
 *   areaStatus(cfg, { city, province, postal }) -> { status: 'in' | 'out' | 'unknown', area, reason }
 *   suggestPlaces(cfg, text, { field })        -> local suggestions (service areas, neighbourhoods, postal prefixes)
 *
 * cfg is pricing.json -> wizard.serviceArea. Works in the browser (window.CleanseArea) and in Node (require).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CleanseArea = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Canada Post: no D F I O Q U anywhere; no W or Z as the first letter.
  const FULL = /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z] ?\d[ABCEGHJ-NPRSTV-Z]\d$/;
  const FSA = /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z]$/;
  const IN_TEXT = /\b([ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z])[\s-]?(\d[ABCEGHJ-NPRSTV-Z]\d)?\b/i;

  const PROVINCES = {
    ON: ['ontario', 'ont'], QC: ['quebec', 'québec', 'que'], BC: ['british columbia'], AB: ['alberta', 'alta'],
    MB: ['manitoba', 'man'], SK: ['saskatchewan', 'sask'], NS: ['nova scotia'], NB: ['new brunswick'],
    NL: ['newfoundland and labrador', 'newfoundland'], PE: ['prince edward island', 'pei'],
    NT: ['northwest territories'], NU: ['nunavut'], YT: ['yukon'],
  };

  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  function normalizePostal(value) {
    const raw = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (raw.length === 6) return `${raw.slice(0, 3)} ${raw.slice(3)}`;
    if (raw.length === 3) return raw;
    return String(value || '').toUpperCase().trim();
  }
  function postalKind(value) {
    const v = normalizePostal(value);
    if (!v) return 'empty';
    if (FULL.test(v)) return 'full';
    if (FSA.test(v)) return 'fsa';
    return 'invalid';
  }
  function provinceCode(text) {
    const t = fold(text);
    if (!t) return '';
    for (const [code, names] of Object.entries(PROVINCES)) if (t === code.toLowerCase() || names.includes(t)) return code;
    return '';
  }

  /* ---------- service-area index ---------- */
  const cache = new WeakMap();
  function index(cfg) {
    if (!cfg || typeof cfg !== 'object') cfg = {};
    if (cache.has(cfg)) return cache.get(cfg);
    const places = []; // { name, area, kind }
    for (const area of cfg.areas || []) places.push({ name: area, area, kind: 'area' });
    for (const [area, list] of Object.entries(cfg.neighbourhoods || {})) for (const n of list) places.push({ name: n, area, kind: 'hood' });
    for (const p of places) p.key = fold(p.name);
    const fsa = []; // { prefix, area }
    for (const [area, list] of Object.entries(cfg.fsa || {})) for (const prefix of list) fsa.push({ prefix: prefix.toUpperCase(), area });
    fsa.sort((a, b) => b.prefix.length - a.prefix.length); // most specific first
    const idx = { cfg, places, fsa, byKey: new Map(places.map((p) => [p.key, p])) };
    cache.set(cfg, idx);
    return idx;
  }
  function areaForPostal(cfg, postal) {
    const v = normalizePostal(postal).replace(' ', '');
    if (!v) return '';
    const hit = index(cfg).fsa.find((f) => v.startsWith(f.prefix));
    return hit ? hit.area : '';
  }

  /* small edit distance, for spelling slips like "Missisauga" or "Etobicooke" */
  function distance(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 3;
    const row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let prev = row[0]; row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const tmp = row[j];
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = tmp;
      }
    }
    return row[b.length];
  }
  function matchPlace(cfg, text) {
    const t = fold(text).replace(/^(city of|town of|ville de) /, '');
    if (!t) return null;
    const idx = index(cfg);
    if (idx.byKey.has(t)) return idx.byKey.get(t);
    if (t.length >= 5) {
      let best = null, bestD = 3;
      for (const p of idx.places) { const d = distance(t, p.key); if (d < bestD && d <= (t.length >= 8 ? 2 : 1)) { best = p; bestD = d; } }
      return best;
    }
    return null;
  }

  /* "10 Queen St W, Mississauga, ON L5B 2C9, Canada" -> parts. Anything not recognised stays in street. */
  function parseAddress(text, cfg) {
    let s = String(text || '').replace(/\s+/g, ' ').trim();
    const out = { street: '', city: '', province: '', postal: '' };
    if (!s) return out;
    const pm = s.match(IN_TEXT);
    if (pm && (pm[2] || /,|\s(on|ontario)\b/i.test(s) || s.trim().toUpperCase() === pm[0].toUpperCase())) {
      const candidate = normalizePostal(pm[1] + (pm[2] || ''));
      if (postalKind(candidate) !== 'invalid' && (pm[2] || s.slice(pm.index + pm[0].length).replace(/[\s,]|canada/gi, '') === '')) {
        out.postal = candidate;
        s = (s.slice(0, pm.index) + s.slice(pm.index + pm[0].length)).trim();
      }
    }
    let parts = s.split(',').map((x) => x.trim()).filter(Boolean).filter((x) => !/^canada$/i.test(x));
    // trailing province, possibly glued to the city ("Mississauga ON")
    for (let i = parts.length - 1; i >= 0 && !out.province; i--) {
      const code = provinceCode(parts[i]);
      if (code) { out.province = code; parts.splice(i, 1); break; }
      const m = parts[i].match(/^(.*?)\s+([A-Za-z]{2}|ontario|quebec|québec|alberta|manitoba|saskatchewan)$/i);
      if (m && i > 0 && provinceCode(m[2])) { out.province = provinceCode(m[2]); parts[i] = m[1]; }
    }
    if (parts.length >= 2) {
      out.street = parts[0];
      // the city is the last remaining part (sometimes a neighbourhood sits in between)
      const tail = parts.slice(1);
      const known = tail.map((p) => matchPlace(cfg, p)).filter(Boolean);
      out.city = known.length ? known[known.length - 1].name : tail[tail.length - 1];
    } else if (parts.length === 1) {
      const place = matchPlace(cfg, parts[0]);
      if (place) out.city = place.name;
      else {
        // "200 Bay St Toronto": a known area at the end of a comma-less address
        const words = parts[0].split(' ');
        for (let n = Math.min(3, words.length - 1); n >= 1 && !out.city; n--) {
          const tailPlace = /\d/.test(words.slice(0, -n).join(' ')) && index(cfg).byKey.get(fold(words.slice(-n).join(' ')));
          if (tailPlace) { out.city = tailPlace.name; out.street = words.slice(0, -n).join(' '); }
        }
        if (!out.city) out.street = parts[0];
      }
    }
    return out;
  }

  /* in / out / unknown, without ever rejecting a real GTA address on a guess */
  function areaStatus(cfg, { city = '', province = '', postal = '' } = {}) {
    const prov = String(province || '').toUpperCase();
    const pc = normalizePostal(postal);
    const kind = postalKind(pc);
    if (prov && prov !== 'ON') return { status: 'out', area: '', reason: 'province' };
    if ((kind === 'full' || kind === 'fsa') && !/^[ML]/.test(pc)) return { status: 'out', area: '', reason: 'postal' };
    const fromPostal = kind === 'full' || kind === 'fsa' ? areaForPostal(cfg, pc) : '';
    if (fromPostal) return { status: 'in', area: fromPostal, reason: 'postal' };
    // a real postal code we do not recognise wins over the city name: the team confirms it
    if (kind === 'full' || kind === 'fsa') return { status: 'unknown', area: '', reason: 'postal' };
    const place = matchPlace(cfg, city);
    if (place) return { status: 'in', area: place.area, reason: 'city' };
    return { status: 'unknown', area: '', reason: '' };
  }

  /* ---------- local suggestions ---------- */
  function suggestPlaces(cfg, text, { field = 'street', limit = 6 } = {}) {
    const raw = String(text || '').trim();
    const t = fold(raw);
    if (!t) return [];
    const idx = index(cfg);
    const out = [];
    const seen = new Set();
    const push = (s) => { const k = s.label + '|' + s.detail; if (!seen.has(k)) { seen.add(k); out.push(s); } };

    // a postal code or the start of one
    const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (/^[A-Z]\d[A-Z]?(\d[A-Z]?\d?)?$/.test(compact)) {
      const kind = postalKind(compact);
      if (kind === 'full' || kind === 'fsa') {
        const pc = normalizePostal(compact);
        const area = areaForPostal(cfg, pc);
        const st = areaStatus(cfg, { postal: pc });
        push({ type: 'postal', label: pc, detail: area ? `${area}, ON` : st.status === 'out' ? 'Outside our service area' : 'Ontario', fill: { postal: pc, ...(area ? { city: area, province: 'ON' } : {}) }, status: st.status, area });
      } else {
        for (const f of idx.fsa) {
          if (f.prefix.length === 3 && f.prefix.startsWith(compact)) push({ type: 'postal', label: f.prefix, detail: `${f.area}, ON`, fill: { postal: f.prefix, city: f.area, province: 'ON' }, status: 'in', area: f.area });
          if (out.length >= limit) break;
        }
      }
      if (field === 'postal' || out.length) return out.slice(0, limit);
    }
    if (field === 'postal') return out;

    // a whole address typed or pasted into one box
    if (field === 'street' && raw.includes(',')) {
      const p = parseAddress(raw, cfg);
      if (p.street && (p.city || p.postal)) {
        const st = areaStatus(cfg, p);
        push({ type: 'address', label: p.street, detail: [p.city, [p.province || (st.status === 'in' ? 'ON' : ''), p.postal].filter(Boolean).join(' ')].filter(Boolean).join(', '), fill: { street: p.street, ...(p.city ? { city: p.city } : {}), province: p.province || (st.status === 'in' ? 'ON' : ''), ...(p.postal ? { postal: p.postal } : {}) }, status: st.status, area: st.area });
      }
    }

    // service areas and their neighbourhoods: exact start > word start > contains > close spelling
    const scored = [];
    for (const p of idx.places) {
      let score = 0;
      if (p.key.startsWith(t)) score = 4;
      else if (p.key.split(' ').some((w) => w.startsWith(t))) score = 3;
      else if (t.length >= 3 && p.key.includes(t)) score = 2;
      else if (t.length >= 4 && distance(t, p.key.slice(0, t.length)) <= (t.length >= 7 ? 2 : 1)) score = 1;
      if (score) scored.push({ p, score: score + (p.kind === 'area' ? 0.5 : 0) });
    }
    scored.sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name));
    for (const { p } of scored) {
      push({
        type: p.kind,
        label: p.name,
        detail: p.kind === 'area' ? 'Ontario · in our service area' : `${p.area}, ON · in our service area`,
        fill: { city: p.kind === 'area' ? p.name : p.area, province: 'ON' },
        status: 'in', area: p.area,
      });
      if (out.length >= limit) break;
    }
    return out.slice(0, limit);
  }

  function areaList(cfg) { return (cfg && cfg.areas) || []; }

  return { normalizePostal, postalKind, provinceCode, parseAddress, areaStatus, areaForPostal, matchPlace, suggestPlaces, areaList, FULL, FSA };
});
