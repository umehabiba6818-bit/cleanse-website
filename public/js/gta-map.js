/* Cleanse Cleaning: animated GTA service-coverage map (home page #areas).
 *
 * Every city is placed from its real latitude/longitude (the empty stretch north of Newmarket is shortened
 * so Barrie and Innisfil fit). Lake Ontario, Lake Simcoe and the main highways (QEW, 401, 407, 400, 404)
 * are drawn from real coordinates too.
 *
 * All 22 service areas are on the map from the start. When the map scrolls into view, a glowing route
 * lights them up one after another (Toronto → Vaughan → Oakville → …). Lit cities and finished routes
 * never disappear; once the network is complete, small dots keep travelling along the routes.
 * Hover, focus or tap a city: "Cleanse Cleaning proudly serves <city>."
 * To add or rename a service area, edit CITIES (and add a step to ROUTE so it gets connected).
 */
(function () {
  'use strict';
  const root = document.getElementById('gta-map');
  if (!root) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg';

  /* name, lat, lon, label offset [dx, dy], text anchor, major (pulses) */
  const CITIES = {
    toronto: { name: 'Toronto', full: 'Downtown Toronto', ll: [43.6532, -79.3832], lab: [0, 40], anchor: 'middle', major: true },
    vaughan: { name: 'Vaughan', ll: [43.8361, -79.4983], lab: [-16, -14], anchor: 'end', major: true },
    oakville: { name: 'Oakville', ll: [43.4675, -79.6877], lab: [16, 8], anchor: 'start', major: true },
    burlington: { name: 'Burlington', ll: [43.3255, -79.7990], lab: [16, 8], anchor: 'start' },
    hamilton: { name: 'Hamilton', ll: [43.2557, -79.8711], lab: [-4, 36], anchor: 'middle' },
    milton: { name: 'Milton', ll: [43.5183, -79.8774], lab: [0, -18], anchor: 'middle' },
    mississauga: { name: 'Mississauga', ll: [43.5890, -79.6441], lab: [-16, 8], anchor: 'end', major: true },
    brampton: { name: 'Brampton', ll: [43.7315, -79.7624], lab: [0, -18], anchor: 'middle', major: true },
    etobicoke: { name: 'Etobicoke', ll: [43.6205, -79.5132], lab: [-14, -12], anchor: 'end' },
    york: { name: 'York', ll: [43.6896, -79.4875], lab: [-16, 8], anchor: 'end' },
    eastyork: { name: 'East York', ll: [43.6911, -79.3279], lab: [16, 8], anchor: 'start' },
    northyork: { name: 'North York', ll: [43.7615, -79.4111], lab: [-14, -12], anchor: 'end' },
    richmondhill: { name: 'Richmond Hill', ll: [43.8828, -79.4403], lab: [-16, -10], anchor: 'end' },
    markham: { name: 'Markham', ll: [43.8561, -79.3370], lab: [16, -10], anchor: 'start', major: true },
    scarborough: { name: 'Scarborough', ll: [43.7764, -79.2318], lab: [6, 40], anchor: 'middle' },
    pickering: { name: 'Pickering', ll: [43.8384, -79.0868], lab: [-4, 36], anchor: 'middle' },
    ajax: { name: 'Ajax', ll: [43.8509, -79.0204], lab: [0, -18], anchor: 'middle' },
    whitby: { name: 'Whitby', ll: [43.8975, -78.9429], lab: [-4, -18], anchor: 'middle' },
    oshawa: { name: 'Oshawa', ll: [43.8971, -78.8658], lab: [16, 10], anchor: 'start' },
    newmarket: { name: 'Newmarket', ll: [44.0592, -79.4613], lab: [16, 8], anchor: 'start' },
    innisfil: { name: 'Innisfil', ll: [44.3001, -79.5500], lab: [16, 8], anchor: 'start' },
    barrie: { name: 'Barrie', ll: [44.3894, -79.6903], lab: [-16, 8], anchor: 'end' },
  };
  /* the order the network builds up: [from, to] — every city is reached once */
  const ROUTE = [
    ['toronto', 'vaughan'], ['vaughan', 'oakville'], ['oakville', 'burlington'], ['burlington', 'hamilton'],
    ['burlington', 'milton'], ['oakville', 'mississauga'], ['mississauga', 'brampton'], ['mississauga', 'etobicoke'],
    ['etobicoke', 'york'], ['toronto', 'eastyork'], ['york', 'northyork'], ['northyork', 'richmondhill'],
    ['richmondhill', 'newmarket'], ['newmarket', 'innisfil'], ['innisfil', 'barrie'], ['richmondhill', 'markham'],
    ['eastyork', 'scarborough'], ['scarborough', 'pickering'], ['pickering', 'ajax'], ['ajax', 'whitby'], ['whitby', 'oshawa'],
  ];

  /* geography (lat, lon) */
  const LAKE_ONTARIO = [[43.262, -79.99], [43.27, -79.92], [43.29, -79.86], [43.30, -79.80], [43.33, -79.77], [43.38, -79.73], [43.43, -79.67], [43.48, -79.62],
    [43.53, -79.59], [43.555, -79.585], [43.585, -79.535], [43.60, -79.48], [43.62, -79.43], [43.633, -79.40], [43.64, -79.37], [43.65, -79.33],
    [43.67, -79.28], [43.70, -79.23], [43.75, -79.15], [43.80, -79.09], [43.815, -79.04], [43.83, -78.98], [43.85, -78.92], [43.86, -78.85], [43.87, -78.76]];
  const LAKE_SIMCOE = [[44.388, -79.70], [44.383, -79.62], [44.36, -79.60], [44.33, -79.57], [44.30, -79.535], [44.26, -79.50], [44.225, -79.45],
    [44.21, -79.40], [44.24, -79.33], [44.30, -79.28], [44.40, -79.26], [44.50, -79.30], [44.50, -79.60], [44.40, -79.62], [44.395, -79.68]];
  const ROADS = {
    qew: [[43.26, -79.90], [43.30, -79.82], [43.36, -79.77], [43.43, -79.71], [43.50, -79.65], [43.57, -79.58], [43.61, -79.52], [43.63, -79.45], [43.638, -79.39]],
    h401: [[43.53, -79.97], [43.56, -79.86], [43.60, -79.76], [43.65, -79.65], [43.70, -79.57], [43.725, -79.50], [43.74, -79.42], [43.76, -79.33], [43.78, -79.23],
      [43.81, -79.14], [43.845, -79.05], [43.875, -78.96], [43.89, -78.84]],
    h407: [[43.37, -79.84], [43.47, -79.78], [43.58, -79.73], [43.69, -79.66], [43.78, -79.56], [43.815, -79.45], [43.84, -79.33], [43.865, -79.19], [43.90, -79.06], [43.95, -78.92]],
    h400: [[43.725, -79.53], [43.80, -79.535], [43.90, -79.55], [44.02, -79.57], [44.15, -79.60], [44.28, -79.64], [44.37, -79.68]],
    h404: [[43.66, -79.36], [43.73, -79.34], [43.80, -79.35], [43.88, -79.38], [43.97, -79.43], [44.06, -79.45]],
  };

  /* ---------- projection ---------- */
  const COS = Math.cos(43.75 * Math.PI / 180);
  const squash = (lat) => (lat > 44.0 ? 44.0 + (lat - 44.0) * 0.45 : lat); // shorten the far north
  const raw = ([lat, lon]) => [lon * COS, -squash(lat)];
  const cityRaw = Object.values(CITIES).map((c) => raw(c.ll));
  const xs = cityRaw.map((p) => p[0]), ys = cityRaw.map((p) => p[1]);
  const W = 1000, PADX = 150, PADY = 80;
  const SC = (W - 2 * PADX) / (Math.max(...xs) - Math.min(...xs));
  const X0 = Math.min(...xs), Y0 = Math.min(...ys);
  const H = Math.round((Math.max(...ys) - Y0) * SC + 2 * PADY + 30);
  const P = (ll) => { const [x, y] = raw(ll); return [+((x - X0) * SC + PADX).toFixed(1), +((y - Y0) * SC + PADY).toFixed(1)]; };
  const line = (pts) => pts.map(P).map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
  const smooth = (pts) => {
    const p = pts.map(P);
    let d = `M${p[0][0]} ${p[0][1]}`;
    for (let i = 1; i < p.length - 1; i += 1) {
      const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2;
      d += `Q${p[i][0]} ${p[i][1]} ${mx.toFixed(1)} ${my.toFixed(1)}`;
    }
    const last = p[p.length - 1];
    return `${d}L${last[0]} ${last[1]}`;
  };
  for (const c of Object.values(CITIES)) c.xy = P(c.ll);

  /* a gentle arc between two cities */
  const arc = (a, b) => {
    const [x1, y1] = CITIES[a].xy, [x2, y2] = CITIES[b].xy;
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy), bow = Math.min(60, len * 0.14);
    return `M${x1} ${y1}Q${(mx - dy / len * bow).toFixed(1)} ${(my + dx / len * bow).toFixed(1)} ${x2} ${y2}`;
  };

  /* ---------- markup ---------- */
  const lake = smooth(LAKE_ONTARIO);
  const lakeEnd = P(LAKE_ONTARIO[LAKE_ONTARIO.length - 1]);
  const lakeStart = P(LAKE_ONTARIO[0]);
  const lakeFill = `${lake}L${W + 40} ${lakeEnd[1]}L${W + 40} ${H + 40}L-40 ${H + 40}L-40 ${lakeStart[1]}Z`;
  const simcoe = `${smooth(LAKE_SIMCOE)}Z`;
  const count = Object.keys(CITIES).length;
  const svg = `<svg class="gta-svg" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="gta-title gta-desc">
    <title id="gta-title">Map of the Greater Toronto Area</title>
    <desc id="gta-desc">Cleanse Cleaning serves ${count} communities: ${Object.values(CITIES).map((c) => c.full || c.name).join(', ')}.</desc>
    <defs>
      <radialGradient id="gta-land" cx="45%" cy="55%" r="75%"><stop offset="0" class="gta-land-a"/><stop offset="1" class="gta-land-b"/></radialGradient>
      <linearGradient id="gta-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="gta-water-a"/><stop offset="1" class="gta-water-b"/></linearGradient>
      <pattern id="gta-grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" class="gta-gridline"/></pattern>
      <filter id="gta-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <rect class="gta-land" width="${W}" height="${H}" fill="url(#gta-land)"/>
    <rect width="${W}" height="${H}" fill="url(#gta-grid)"/>
    <path class="gta-water" d="${lakeFill}" fill="url(#gta-water)"/>
    <path class="gta-shore" d="${lake}"/>
    <path class="gta-water" d="${simcoe}" fill="url(#gta-water)"/><path class="gta-shore" d="${simcoe}"/>
    <ellipse class="gta-island" cx="${P([43.622, -79.385])[0]}" cy="${P([43.622, -79.385])[1]}" rx="14" ry="5"/>
    <text class="gta-water-label" x="${P([43.40, -79.30])[0]}" y="${P([43.40, -79.30])[1]}">Lake Ontario</text>
    <text class="gta-water-label is-small" x="${P([44.36, -79.40])[0]}" y="${P([44.36, -79.40])[1]}">Lake Simcoe</text>
    <g class="gta-roads">${Object.entries(ROADS).map(([id, pts]) => `<path class="gta-road" data-road="${id}" d="${smooth(pts)}"/>`).join('')}</g>
    <g class="gta-road-tags">${[['QEW', [43.37, -79.76]], ['401', [43.765, -79.30]], ['407', [43.60, -79.735]], ['400', [44.10, -79.585]], ['404', [43.93, -79.395]]]
      .map(([t, ll]) => { const [x, y] = P(ll); return `<g transform="translate(${x} ${y})"><rect x="-17" y="-11" width="34" height="22" rx="6"/><text y="5">${t}</text></g>`; }).join('')}</g>
    <g class="gta-routes">${ROUTE.map(([a, b], i) => `<path class="gta-route" id="gta-r${i}" pathLength="1" d="${arc(a, b)}"/>`).join('')}</g>
    <g class="gta-travellers"></g>
    <g class="gta-cities">${Object.entries(CITIES).map(([id, c]) => `<g class="gta-city${c.major ? ' is-major' : ''}" data-city="${id}" transform="translate(${c.xy[0]} ${c.xy[1]})" tabindex="0" role="button" aria-label="${c.full || c.name}: Cleanse Cleaning proudly serves ${c.name}">
        <circle class="gta-hit" r="26"/>
        <circle class="gta-pulse" r="11"/>
        <circle class="gta-halo" r="15"/>
        <circle class="gta-dot" r="${id === 'toronto' ? 9 : 7}"/>
        <text class="gta-label" x="${c.lab[0]}" y="${c.lab[1]}" text-anchor="${c.anchor}">${c.name}</text>
      </g>`).join('')}</g>
  </svg>`;
  root.innerHTML = `<div class="gta-frame">${svg}<div class="gta-tip" role="status" aria-live="polite" hidden></div></div>
    <div class="gta-legend"><span><i class="gta-key-dot"></i>${count} communities served</span><span><i class="gta-key-line"></i>Cleanse Cleaning coverage</span><span class="gta-hint">Hover or tap a city</span></div>`;

  const svgEl = root.querySelector('svg');
  const tip = root.querySelector('.gta-tip');
  const cityEl = (id) => svgEl.querySelector(`[data-city="${id}"]`);
  const travellers = svgEl.querySelector('.gta-travellers');

  /* ---------- the build-up: each step draws a route and lights the next city; nothing is ever removed ---------- */
  function light(id) { cityEl(id)?.classList.add('is-lit', 'is-new'); setTimeout(() => cityEl(id)?.classList.remove('is-new'), 1600); }
  function addTraveller(i, delay) {
    const path = svgEl.querySelector(`#gta-r${i}`);
    const len = path.getTotalLength();
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('r', '4.5');
    dot.setAttribute('class', 'gta-traveller');
    const anim = document.createElementNS(NS, 'animateMotion');
    anim.setAttribute('dur', `${Math.max(2.4, len / 90).toFixed(1)}s`);
    anim.setAttribute('repeatCount', 'indefinite');
    anim.setAttribute('begin', `${delay.toFixed(1)}s`);
    anim.setAttribute('keyPoints', i % 2 ? '1;0' : '0;1');
    anim.setAttribute('keyTimes', '0;1');
    anim.setAttribute('calcMode', 'linear');
    const mpath = document.createElementNS(NS, 'mpath');
    mpath.setAttribute('href', `#gta-r${i}`);
    anim.append(mpath);
    dot.append(anim);
    travellers.append(dot);
  }
  let built = false;
  function build() {
    if (built) return;
    built = true;
    const routes = [...svgEl.querySelectorAll('.gta-route')];
    if (reduce) {
      routes.forEach((r) => r.classList.add('is-drawn'));
      Object.keys(CITIES).forEach((id) => cityEl(id).classList.add('is-lit'));
      svgEl.classList.add('is-complete');
      return;
    }
    light('toronto');
    const STEP = 1100;
    ROUTE.forEach(([, to], i) => {
      setTimeout(() => {
        routes[i].classList.add('is-drawing');
        routes[i].getBoundingClientRect();
        routes[i].classList.add('is-drawn');
        setTimeout(() => light(to), 720);
      }, 600 + i * STEP);
    });
    setTimeout(() => {
      svgEl.classList.add('is-complete');
      // once the network is complete, a few dots keep travelling along it
      const t0 = svgEl.getCurrentTime ? svgEl.getCurrentTime() : 0;
      ROUTE.forEach((_, i) => addTraveller(i, t0 + (i % 7) * 0.45));
    }, 600 + ROUTE.length * STEP + 600);
  }

  /* start when the map scrolls into view; pause everything while it is off-screen */
  new IntersectionObserver((entries) => entries.forEach((e) => {
    svgEl.classList.toggle('is-paused', !e.isIntersecting);
    if (e.isIntersecting) { build(); svgEl.unpauseAnimations?.(); } else svgEl.pauseAnimations?.();
  }), { threshold: 0.25 }).observe(svgEl);

  /* ---------- hover / focus / tap: highlight the city and say so ---------- */
  let active = null;
  function showTip(id) {
    const c = CITIES[id];
    if (active && active !== id) cityEl(active)?.classList.remove('is-active');
    active = id;
    const el = cityEl(id);
    el.classList.add('is-active');
    tip.innerHTML = `<b>${c.full || c.name}</b><span>Cleanse Cleaning proudly serves ${c.name}.</span>`;
    tip.hidden = false;
    const x = c.xy[0] / W * 100, y = c.xy[1] / H * 100;
    tip.style.left = `${Math.min(84, Math.max(16, x))}%`;
    tip.style.top = `${y}%`;
    tip.classList.toggle('is-below', y < 22);
  }
  function hideTip() {
    if (active) cityEl(active)?.classList.remove('is-active');
    active = null;
    tip.hidden = true;
  }
  svgEl.addEventListener('pointerover', (e) => { const g = e.target.closest('.gta-city'); if (g && e.pointerType !== 'touch') showTip(g.dataset.city); });
  svgEl.addEventListener('pointerout', (e) => { const g = e.target.closest('.gta-city'); if (g && !g.contains(e.relatedTarget) && e.pointerType !== 'touch') hideTip(); });
  svgEl.addEventListener('click', (e) => { const g = e.target.closest('.gta-city'); if (g) { if (active === g.dataset.city) hideTip(); else showTip(g.dataset.city); } else hideTip(); });
  svgEl.addEventListener('focusin', (e) => { const g = e.target.closest('.gta-city'); if (g) showTip(g.dataset.city); });
  svgEl.addEventListener('focusout', (e) => { if (!svgEl.contains(e.relatedTarget)) hideTip(); });
  svgEl.addEventListener('keydown', (e) => {
    const g = e.target.closest('.gta-city');
    if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); showTip(g.dataset.city); }
    if (e.key === 'Escape') hideTip();
  });
}());
