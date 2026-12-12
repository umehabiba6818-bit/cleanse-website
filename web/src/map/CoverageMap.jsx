/* Cleanse Cleaning: GTA coverage map ("The Network"), the homepage's "Right around the corner" section.
 *
 * A real map (OpenStreetMap geometry, true scale) inside its own sticky section, told in three acts:
 *   1. Arrival   the map develops outward from downtown: municipal outlines ripple out, the lake fills
 *                and its depth lines draw in, the camera settles on Toronto.
 *   2. Growth    scrolling grows the network (the official map's 21 connections, in order). Each arrival
 *                lights its community: marker, territory and counter land together. The camera widens
 *                with the network, so the GTA reveals itself as the coverage grows.
 *   3. Explore   the complete network. Hover a community or its territory, select one for its real
 *                neighbourhoods and postal codes, fly to a region, or check an address against the
 *                booking page's own service-area rules.
 *   4. Tour      left alone, the map keeps moving: the camera flies community to community (pulling back mid-air
 *                on long hops) behind a streak racing along the route, a distance ring opens from downtown, and
 *                a title card changes with every stop. Any interaction hands control back to the visitor; the
 *                tour resumes after a quiet spell, and stops off-screen, when paused, and under reduced motion.
 * Scrolling is native (sticky stage, no scroll-jacking). The network only ever grows: lit communities
 * never go dark again. Under reduced motion the complete map is shown at rest.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, animate, motion, useMotionValue, useScroll, useSpring } from 'framer-motion';
import Counter from './bits/Counter.jsx';
import BlurText from './bits/BlurText.jsx';
import {
  geo, CITIES, ROUTE, REGIONS, REGION_OF, IDS, ORDER, BY_NAME, arc, qPoint, kmFromDowntown, territoryPath, territoryBox,
} from './data.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
// phones and tablets: when the page last scrolled, so small swaps (the tour ticker) wait for the finger to stop
let lastScroll = 0;
if (!fine) addEventListener('scroll', () => { lastScroll = performance.now(); }, { passive: true });
const scrolling = () => !fine && performance.now() - lastScroll < 300;
const EASE = [0.23, 1, 0.32, 1];
const MOVE = [0.77, 0, 0.175, 1];
const DRAWER = [0.32, 0.72, 0, 1];
const NS = 'http://www.w3.org/2000/svg';
const PHONE = '(416) 736-9716';
const TEL = 'tel:+14167369716';

/* the growth timeline: route i draws over one unit, a new one starts every 0.82 units (they overlap: a wave) */
const GAP = 0.82;
const Q = (ROUTE.length - 1) * GAP + 1;
const routeT = (q, i) => Math.min(1, Math.max(0, q - i * GAP));
/* scroll progress through the section -> growth (a little air before the first route and after the last) */
const BUILD_FROM = 0.04, BUILD_TO = 0.84;

const ARCS = ROUTE.map(([a, b]) => arc(a, b));
const ALL_BOX = (() => {
  const xs = IDS.map((id) => CITIES[id].xy[0]), ys = IDS.map((id) => CITIES[id].xy[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
})();
const PRIORITY = [...ORDER].sort((a, b) => (b === 'toronto') - (a === 'toronto') || (CITIES[b].major ? 1 : 0) - (CITIES[a].major ? 1 : 0));
const DIST = Object.fromEntries(IDS.map((id) => [id, kmFromDowntown(id)]));

function useMedia(q) {
  const [m, setM] = useState(() => matchMedia(q).matches);
  useEffect(() => { const mq = matchMedia(q); const on = () => setM(mq.matches); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on); }, [q]);
  return m;
}
const serviceArea = () => window.CLEANSE_PRICING?.wizard?.serviceArea || null;

export default function CoverageMap() {
  const mobile = useMedia('(max-width: 899px)');

  /* ---------- refs to everything that moves every frame ---------- */
  const rootRef = useRef(null), trackRef = useRef(null), stageRef = useRef(null), mapRef = useRef(null), svgRef = useRef(null), panelRef = useRef(null);
  const el = useRef({ terr: {}, marker: {}, label: {}, routes: [], glows: [], shields: [], lakeLabels: [], widths: {}, tip: null, tipDot: null, pulses: null, light: null,
    comet: null, cometGlow: null, cometHead: null, ring: null, ringLabel: null, ringR: 0, ringAng: 0 });
  const view = useRef({ W: 1, H: 1, safe: { x: 0, y: 0, w: 1, h: 1 }, s: 1, vb: [0, 0, 1, 1], sizes: {}, placed: {} });
  const lit = useRef(IDS.map(() => false)); // by ORDER index
  const intent = useRef(() => [-9, -9, 11, 13]);

  /* ---------- state the panel shows ---------- */
  const [phase, setPhase] = useState(still ? 'complete' : 'idle'); // idle -> arriving -> building -> complete
  const [litCount, setLitCount] = useState(still ? IDS.length : 0);
  const [reaching, setReaching] = useState(null);
  const [selected, setSelected] = useState(null);
  const [dir, setDir] = useState(0);
  const [region, setRegion] = useState(null);
  const [hovered, setHovered] = useState(null);
  const [paused, setPaused] = useState(false);
  const [entered, setEntered] = useState(still); // the map has developed (act 1 ran)
  const [found, setFound] = useState(null); // community matched by the address check
  const phaseRef = useRef(phase); phaseRef.current = phase;
  /* act 4, the tour: once the network is complete and the visitor is just watching, the camera flies
     community to community on its own. Any interaction hands control back; it resumes after a quiet spell. */
  const [visible, setVisible] = useState(false);
  const [rest, setRest] = useState(false); // the visitor has been hands-off long enough
  const [stop, setStop] = useState(null); // the community the tour is showing
  const [landed, setLanded] = useState(false); // the camera has arrived there
  const stopRef = useRef(null); stopRef.current = stop;
  const tourIdx = useRef(0);
  const restTimer = useRef(0);
  const lastReal = useRef({ t: 0, x: -1, y: -1 }); // the last pointer move that really moved

  /* ---------- camera: centre (km) and log-zoom on springs. Over-damped: it never overshoots ---------- */
  const springCfg = { stiffness: 70, damping: 22, mass: 1, restDelta: 0.0005 };
  const cx = useSpring(1, springCfg), cy = useSpring(4, springCfg), cz = useSpring(Math.log(20), springCfg);
  const fit = useCallback((box, pad = 1.3, minKm = 16) => {
    const { safe } = view.current;
    let [x0, y0, x1, y1] = box;
    const w = Math.max(minKm, x1 - x0), h = Math.max(minKm, y1 - y0);
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const s = Math.min(safe.w / (w * pad), safe.h / (h * pad), 46);
    return { x: mx, y: my, z: Math.log(s) };
  }, []);
  // mode: undefined = glide there; 'jump' = cut; 'opening' = cut to a little closer (the arrival then settles out)
  const aim = useCallback((mode) => {
    const t = fit(intent.current());
    if (mode === 'opening') { cx.jump(t.x); cy.jump(t.y); cz.jump(t.z + 0.45); return; }
    if (mode === 'jump' || still) { cx.jump(t.x); cy.jump(t.y); cz.jump(t.z); } else { cx.set(t.x); cy.set(t.y); cz.set(t.z); }
  }, [fit, cx, cy, cz]);

  /* ---------- render one frame of the camera ---------- */
  const frame = useRef(0), late = useRef(0);
  const render = useCallback(() => {
    frame.current = 0;
    // phones (2026-12-12, speed): while a finger scrolls the page the camera's frame waits (each frame restyles every
    // marker, label and road on the map, the heaviest work on the page while scrolling); it catches up once the
    // scroll rests, from wherever the camera's springs have got to
    if (scrolling()) { clearTimeout(late.current); late.current = setTimeout(() => { if (!frame.current) frame.current = requestAnimationFrame(render); }, 320); return; }
    const v = view.current, E = el.current;
    const s = Math.exp(cz.get());
    const vbx = cx.get() - (v.safe.x + v.safe.w / 2) / s, vby = cy.get() - (v.safe.y + v.safe.h / 2) / s;
    v.s = s; v.vb = [vbx, vby];
    svgRef.current?.setAttribute('viewBox', `${vbx} ${vby} ${v.W / s} ${v.H / s}`);
    // strokes stay the same width on screen at every zoom. (2026-12-12, speed) Rewritten only when the zoom has moved
    // by more than 0.3%: each write re-laid out the whole drawing, and a pan (the tour's usual move) keeps the zoom
    if (!v.ws || Math.abs(s / v.ws - 1) > 0.003) {
      v.ws = s;
      for (const [k, node] of Object.entries(E.widths)) node.setAttribute('stroke-width', (+node.dataset.px / s).toFixed(4));
      if (E.tipDot) E.tipDot.setAttribute('r', (3.4 / s).toFixed(4));
      if (E.cometHead) E.cometHead.setAttribute('r', (4.2 / s).toFixed(4));
      if (E.pulses) for (const c of E.pulses.childNodes) c.setAttribute('r', (2.6 / s).toFixed(4));
    }
    const toScreen = ([x, y]) => [(x - vbx) * s, (y - vby) * s];
    // markers
    const pts = {};
    for (const id of IDS) {
      const [x, y] = (pts[id] = toScreen(CITIES[id].xy));
      E.marker[id].style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    }
    for (const sh of E.shields) { const [x, y] = toScreen([sh.x, sh.y]); sh.node.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%)`; }
    for (const lk of E.lakeLabels) { const [x, y] = toScreen(lk.xy); lk.node.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%)`; }
    // labels: greedy placement by priority, trying the preferred side first; hidden when nothing fits
    const placed = [];
    const markerBoxes = IDS.map((id) => [pts[id][0] - 7, pts[id][1] - 7, pts[id][0] + 7, pts[id][1] + 7]);
    const hit = (b) => placed.some((p) => b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1])
      || markerBoxes.some((m) => b[0] < m[2] && b[2] > m[0] && b[1] < m[3] && b[3] > m[1]);
    const S = v.safe, bounds = [S.x - 40, S.y - 20, S.x + S.w + 40, S.y + S.h + 20];
    const focus = rootRef.current?.dataset;
    // the home base, the open community and the one under the pointer always keep their names
    const forced = [...new Set([focus?.selected, focus?.hover, focus?.tour, 'toronto'].filter(Boolean))];
    // the distance ring's label sits on top of the ring
    if (E.ringLabel && E.ringR > 0.5) {
      // on the ring, about 9 km along from the community it measures, so it is in the shot with it
      const a = E.ringAng + 9 / Math.max(9, E.ringR);
      const [x, y] = toScreen([CITIES.toronto.xy[0] + Math.cos(a) * E.ringR, CITIES.toronto.xy[1] + Math.sin(a) * E.ringR]);
      E.ringLabel.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%)`;
      placed.push([x - 60, y - 11, x + 60, y + 11]);
    }
    const order = [...forced, ...PRIORITY.filter((id) => !forced.includes(id))];
    for (const id of order) {
      const [x, y] = pts[id];
      const { w = 60, h = 16 } = v.sizes[id] || {};
      const pref = CITIES[id].side;
      const sides = [pref, ...['right', 'left', 'top', 'bottom'].filter((d) => d !== pref)];
      let best = null;
      for (const side of sides) {
        const g = id === 'toronto' ? 14 : 11;
        const b = side === 'right' ? [x + g, y - h / 2, x + g + w, y + h / 2]
          : side === 'left' ? [x - g - w, y - h / 2, x - g, y + h / 2]
          : side === 'top' ? [x - w / 2, y - g - h, x + w / 2, y - g]
          : [x - w / 2, y + g, x + w / 2, y + g + h];
        if (b[0] < bounds[0] || b[2] > bounds[2] || b[1] < bounds[1] || b[3] > bounds[3]) continue;
        if (!hit(b) || forced.includes(id)) { best = { side, b }; break; }
      }
      const node = E.label[id];
      if (best) {
        placed.push(best.b);
        node.style.transform = `translate3d(${best.b[0].toFixed(1)}px,${best.b[1].toFixed(1)}px,0)`;
        if ('hidden' in node.dataset) delete node.dataset.hidden;
      } else if (!('hidden' in node.dataset)) node.dataset.hidden = '';
    }
    for (const sh of E.shields) {
      const [x, y] = toScreen([sh.x, sh.y]);
      const b = [x - 17, y - 9, x + 17, y + 9];
      const off = hit(b);
      if (!off) placed.push(b);
      if (off !== ('hidden' in sh.node.dataset)) { if (off) sh.node.dataset.hidden = ''; else delete sh.node.dataset.hidden; }
    }
    // the hover card rides with its community
    if (E.tip?.dataset.city) {
      const [x, y] = pts[E.tip.dataset.city];
      E.tip.style.transform = `translate3d(${x.toFixed(1)}px,${(y - 16).toFixed(1)}px,0)`;
    }
  }, [cx, cy, cz]);
  const schedule = useCallback(() => { if (!frame.current) frame.current = requestAnimationFrame(render); }, [render]);
  useEffect(() => { const u = [cx.on('change', schedule), cy.on('change', schedule), cz.on('change', schedule)]; return () => u.forEach((f) => f()); }, [cx, cy, cz, schedule]);

  /* ---------- measure the stage and the free part of it (beside the panel / above the sheet) ---------- */
  const measure = useCallback(() => {
    const stage = stageRef.current, panel = panelRef.current;
    if (!stage) return;
    const r = stage.getBoundingClientRect();
    const v = view.current;
    v.W = r.width; v.H = r.height;
    const nav = 84;
    if (mobile) {
      const pr = panel?.getBoundingClientRect();
      const bottom = pr ? Math.max(0, r.bottom - pr.top) + 8 : 160;
      v.safe = { x: 12, y: nav - 8, w: r.width - 24, h: Math.max(160, r.height - bottom - nav + 8) };
    } else {
      const pr = panel?.getBoundingClientRect();
      const left = pr ? pr.right - r.left + 28 : 480;
      v.safe = { x: left, y: nav, w: Math.max(200, r.width - left - 72), h: r.height - nav - 64 };
    }
    for (const id of IDS) { const n = el.current.label[id]; if (n) v.sizes[id] = { w: n.offsetWidth, h: n.offsetHeight }; }
    aim(phaseRef.current === 'idle' ? 'opening' : undefined);
    schedule();
  }, [mobile, aim, schedule]);
  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stageRef.current); if (panelRef.current) ro.observe(panelRef.current);
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [measure]);

  /* ---------- growth: one function sets every route, light and the camera for a growth value q ---------- */
  const growth = useMotionValue(still ? Q : 0);
  const applyGrowth = useCallback((q) => {
    const E = el.current;
    let tip = null, reachingNow = null, count = 1;
    const box = [...CITIES.toronto.xy, ...CITIES.toronto.xy];
    const grow = ([x, y]) => { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); };
    ROUTE.forEach(([, to], i) => {
      const t = routeT(q, i);
      const node = E.routes[i], glow = E.glows[i];
      if (node) { node.style.strokeDashoffset = String(1 - t); glow.style.strokeDashoffset = String(1 - t); }
      if (t > 0) {
        const p = qPoint(ARCS[i].p, t);
        grow(p);
        if (t < 1) { tip = p; reachingNow = to; }
      }
      if (t >= 1) count += 1;
      const on = t >= 1, idx = i + 1;
      if (on !== lit.current[idx]) { lit.current[idx] = on; light(to, on, !still && phaseRef.current !== 'complete'); }
    });
    if (!lit.current[0]) { lit.current[0] = true; light('toronto', true, !still); }
    if (E.tipDot) {
      E.tipDot.style.opacity = tip ? '1' : '0';
      if (tip) { E.tipDot.setAttribute('cx', tip[0].toFixed(3)); E.tipDot.setAttribute('cy', tip[1].toFixed(3)); }
    }
    setLitCount(count);
    setReaching(reachingNow);
    if (q >= Q - 1e-4) {
      if (phaseRef.current !== 'complete') { phaseRef.current = 'complete'; setPhase('complete'); intent.current = () => ALL_BOX; aim(); }
    } else if (phaseRef.current === 'building') {
      intent.current = () => [box[0] - 3, box[1] - 3, box[2] + 3, box[3] + 3];
      aim();
    }
  }, [aim]);
  function light(id, on, arrive) {
    const E = el.current;
    E.marker[id]?.classList.toggle('is-lit', on);
    E.label[id]?.classList.toggle('is-lit', on);
    E.terr[id]?.classList.toggle('is-lit', on);
    if (on && arrive) {
      const m = E.marker[id];
      // restart the arrival: off now, on next frame (reading offsetWidth here forced a layout of the whole page)
      m?.classList.remove('is-arriving'); requestAnimationFrame(() => m?.classList.add('is-arriving'));
      setTimeout(() => m?.classList.remove('is-arriving'), 1000);
    }
  }
  useEffect(() => growth.on('change', applyGrowth), [growth, applyGrowth]);

  /* LAB: the network grows by itself (time, not scroll). Once the map is in view it builds over a few
     seconds, route by route, while the camera widens with it; then the city-to-city tour takes over. */
  const skipping = useRef(false);
  const autoGrow = useCallback(() => {
    skipping.current = true;
    animate(growth, Q, { duration: 5.2, ease: [0.42, 0, 0.18, 1] }).then(() => { skipping.current = false; });
  }, [growth]);
  const finish = useCallback((after) => {
    if (phaseRef.current === 'complete') { after?.(); return; }
    skipping.current = true;
    if (phaseRef.current === 'idle') setEntered(true);
    phaseRef.current = 'building'; setPhase('building');
    const left = Q - growth.get();
    animate(growth, Q, { duration: Math.max(0.6, left / Q * 2.2), ease: MOVE }).then(() => { skipping.current = false; after?.(); });
  }, [growth]);

  /* ---------- act 1: the map develops when the stage comes into view ---------- */
  useEffect(() => {
    if (still) { setEntered(true); applyGrowth(Q); intent.current = () => ALL_BOX; aim('jump'); return undefined; }
    // start a little closer than the opening shot, so arriving reads as the camera settling
    intent.current = () => [-9, -9, 11, 13];
    aim('opening');
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || phaseRef.current !== 'idle') return;
      io.disconnect();
      setEntered(true);
      phaseRef.current = 'building'; setPhase('building');
      aim();
      applyGrowth(growth.get());
      setTimeout(autoGrow, 900); // let the map develop first, then the network races out from downtown
    }, { threshold: 0.3 });
    io.observe(stageRef.current);
    return () => io.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- act 3: pulses travel the finished network (paused off-screen, or by the visitor) ---------- */
  useEffect(() => {
    if (phase !== 'complete' || still) return undefined;
    const g = el.current.pulses;
    if (!g || g.childNodes.length) return undefined;
    ROUTE.forEach((_, i) => {
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('class', 'gx-pulse');
      const a = document.createElementNS(NS, 'animateMotion');
      a.setAttribute('dur', `${Math.max(2.6, ARCS[i].len / 7).toFixed(1)}s`);
      a.setAttribute('repeatCount', 'indefinite');
      a.setAttribute('begin', `${((i * 0.37) % 2.4).toFixed(2)}s`);
      a.setAttribute('keyPoints', i % 2 ? '1;0' : '0;1'); a.setAttribute('keyTimes', '0;1'); a.setAttribute('calcMode', 'linear');
      const mp = document.createElementNS(NS, 'mpath'); mp.setAttribute('href', `#gx-r${i}`);
      a.append(mp); c.append(a); g.append(c);
    });
    view.current.ws = 0; // the next frame sizes the new pulses
    schedule();
    return undefined;
  }, [phase, schedule]);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    let visible = true;
    const sync = () => (visible && !paused ? svg.unpauseAnimations() : svg.pauseAnimations());
    sync();
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }, { threshold: 0 });
    io.observe(stageRef.current);
    return () => io.disconnect();
  }, [paused]);

  /* ---------- the raking light follows the pointer, on a spring (decoration only) ---------- */
  const lx = useSpring(-2000, { stiffness: 90, damping: 24 }), ly = useSpring(-2000, { stiffness: 90, damping: 24 });
  useEffect(() => {
    if (!fine || still) return undefined;
    const paint = () => { const L = el.current.light; if (L) L.style.transform = `translate3d(${lx.get()}px,${ly.get()}px,0)`; };
    const u = [lx.on('change', paint), ly.on('change', paint)];
    return () => u.forEach((f) => f());
  }, [lx, ly]);

  /* ---------- selection, regions and hover drive the camera after the network is complete ---------- */
  useEffect(() => {
    const d = rootRef.current.dataset;
    if (selected) d.selected = selected; else delete d.selected;
    if (hovered) d.hover = hovered; else delete d.hover;
    if (region) d.region = region; else delete d.region;
    const E = el.current;
    if (hovered && hovered === selected) el.current.tip?.classList.remove('is-on');
    const near = new Set([selected, hovered].filter(Boolean));
    E.routes.forEach((r, i) => { const [a, b] = ROUTE[i]; const on = near.has(a) || near.has(b); r.classList.toggle('is-near', on); E.glows[i].classList.toggle('is-near', on); });
    for (const id of IDS) {
      const inRegion = region ? REGION_OF[id].id === region : false;
      E.terr[id]?.classList.toggle('is-hover', id === hovered);
      E.terr[id]?.classList.toggle('is-selected', id === selected);
      E.terr[id]?.classList.toggle('is-region', inRegion);
      E.marker[id]?.classList.toggle('is-selected', id === selected);
      E.marker[id]?.classList.toggle('is-region', inRegion);
      E.marker[id]?.setAttribute('aria-pressed', String(id === selected));
      E.marker[id]?.classList.toggle('is-found', id === found);
    }
    schedule();
  }, [selected, hovered, region, found, schedule]);
  useEffect(() => {
    if (phase !== 'complete') return;
    if (selected) {
      const b = territoryBox(selected), [x, y] = CITIES[selected].xy;
      intent.current = () => [Math.min(b[0], x - 4), Math.min(b[1], y - 4), Math.max(b[2], x + 4), Math.max(b[3], y + 4)];
    } else if (region) {
      const r = REGIONS.find((g) => g.id === region);
      intent.current = () => r.cities.reduce((a, id) => {
        const b = territoryBox(id);
        return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
      }, [Infinity, Infinity, -Infinity, -Infinity]);
    } else intent.current = () => ALL_BOX;
    aim();
  }, [selected, region, phase, aim]);

  // the panel scrolls on its own (phones: a sheet with a capped height); a new community or the overview always opens at
  // its top, so its back button and arrows are never left scrolled out of sight (e.g. after checking an address)
  useEffect(() => { if (panelRef.current) panelRef.current.scrollTop = 0; }, [selected]);

  const select = useCallback((id, how = {}) => {
    const go = () => {
      setDir(how.dir || 0);
      setSelected((cur) => (cur === id && !how.keep ? null : id));
      setRegion(null);
    };
    if (phaseRef.current !== 'complete') finish(go); else go();
  }, [finish]);
  const step = useCallback((delta) => {
    setSelected((cur) => {
      if (!cur) return cur;
      const i = ORDER.indexOf(cur);
      setDir(delta);
      return ORDER[(i + delta + ORDER.length) % ORDER.length];
    });
  }, []);
  const pickRegion = useCallback((id) => {
    const go = () => { setSelected(null); setRegion((cur) => (cur === id ? null : id)); };
    if (phaseRef.current !== 'complete') finish(go); else go();
  }, [finish]);
  const showAll = useCallback(() => { setSelected(null); setRegion(null); setFound(null); }, []);
  const zoom = useCallback((k) => {
    const floor = fit(ALL_BOX).z - 0.35;
    cz.set(Math.min(Math.log(46), Math.max(floor, cz.get() + k)));
  }, [cz, fit]);

  /* ---------- act 4: the tour ---------- */
  // quiet-spell detection: any real interaction stops the tour; it comes back after a few still seconds
  const poke = useCallback(() => {
    setRest(false);
    clearTimeout(restTimer.current);
    const wait = () => {
      restTimer.current = setTimeout(() => {
        // someone typing an address is not idle, even if their hands are still
        if (rootRef.current?.contains(document.activeElement) && document.activeElement.matches('input')) return wait();
        setRest(true);
      }, 4200); // LAB: back to the tour sooner
    };
    wait();
  }, []);
  useEffect(() => {
    if (phase !== 'complete' || still) return undefined;
    clearTimeout(restTimer.current);
    restTimer.current = setTimeout(() => setRest(true), 1100); // LAB: a short beat on the finished network, then fly
    return () => clearTimeout(restTimer.current);
  }, [phase]);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.3 });
    io.observe(stageRef.current);
    return () => io.disconnect();
  }, []);
  // LAB: hovering no longer stops the tour; only a click, a key or a selection does
  const touring = phase === 'complete' && !still && visible && rest && !paused && !selected && !region;

  // where the camera rests on a community: about 20 km across, centred on it (a little lower on phones, under the title card)
  const tourShot = useCallback((id) => {
    const [x, y] = CITIES[id].xy;
    const r = id === 'toronto' ? 8 : 10;
    const t = fit([x - r, y - r, x + r, y + r], 1.15);
    if (mobile) t.y -= 46 / Math.exp(t.z);
    return t;
  }, [fit, mobile]);
  // the leg between two stops: the drawn route when the two are connected, otherwise a fresh arc
  const leg = (a, b) => {
    const i = ROUTE.findIndex(([p, q]) => (p === a && q === b) || (p === b && q === a));
    if (i < 0) return arc(a, b).p;
    const p = ARCS[i].p;
    return ROUTE[i][0] === a ? p : [p[2], p[1], p[0]];
  };
  const comet = (p, e) => {
    const E = el.current;
    if (!E.comet) return;
    if (!p) { E.comet.style.opacity = E.cometGlow.style.opacity = E.cometHead.style.opacity = '0'; return; }
    const tail = 0.28, off = String(tail - e);
    E.comet.style.strokeDashoffset = off; E.cometGlow.style.strokeDashoffset = off;
    const fade = String(Math.min(1, e * 6, (1 - e) * 5));
    E.comet.style.opacity = E.cometGlow.style.opacity = E.cometHead.style.opacity = fade;
    const [hx, hy] = qPoint(p, e);
    E.cometHead.setAttribute('cx', hx.toFixed(3)); E.cometHead.setAttribute('cy', hy.toFixed(3));
  };

  useEffect(() => {
    if (!touring) { setStop(null); setLanded(false); comet(null); return undefined; }
    let alive = true;
    const running = new Set();
    // phones and tablets: the camera holds still while a finger is scrolling the page (each camera frame
    // rewrites the whole map, which competes with the scroll) and carries on the moment scrolling stops
    let held = false, holdT = 0;
    const onScroll = () => {
      if (!held) { held = true; running.forEach((c) => c.pause()); }
      clearTimeout(holdT);
      holdT = setTimeout(() => { held = false; running.forEach((c) => c.play()); }, 240);
    };
    if (!fine) addEventListener('scroll', onScroll, { passive: true });
    const play = (from, to, opts) => new Promise((done) => {
      const c = animate(from, to, { ...opts, onComplete: () => { running.delete(c); done(); } });
      running.add(c);
      if (held) c.pause();
    });
    // a flight: position eases across, zoom pulls back mid-air in proportion to the distance (a van Wijk-style hop)
    const flyTo = (t, path) => {
      const x0 = cx.get(), y0 = cy.get(), z0 = cz.get();
      const km = Math.hypot(t.x - x0, t.y - y0);
      const hop = Math.min(1.05, km / 42);
      if (path) {
        const d = `M${path[0].join(' ')}Q${path[1].join(' ')} ${path[2].join(' ')}`;
        el.current.comet.setAttribute('d', d); el.current.cometGlow.setAttribute('d', d);
      }
      // LAB: the camera banks while it flies (a slight perspective tilt that settles on landing)
      const root = rootRef.current;
      if (km > 3) { root?.classList.add('is-flying'); setTimeout(() => root?.classList.remove('is-flying'), (0.75 + Math.min(1.5, km / 38)) * 1000); }
      return play(0, 1, {
        duration: 1.35 + Math.min(1.5, km / 38), ease: MOVE,
        onUpdate: (e) => {
          cx.jump(x0 + (t.x - x0) * e); cy.jump(y0 + (t.y - y0) * e);
          cz.jump(z0 + (t.z - z0) * e - hop * Math.sin(Math.PI * e));
          if (path) comet(path, e);
        },
      });
    };
    // lingering: a slow push-in and drift, so the picture never freezes
    const linger = (t, seconds, k) => play(0, 1, {
      duration: seconds, ease: 'linear',
      onUpdate: (e) => { cz.jump(t.z + 0.14 * e); cx.jump(t.x + Math.cos(k) * 1.4 * e); cy.jump(t.y + Math.sin(k) * 0.9 * e); },
    });
    (async () => {
      let prev = stopRef.current;
      while (alive) {
        const i = tourIdx.current % ORDER.length;
        const id = ORDER[i];
        // every full lap starts with an establishing shot of the whole network
        if (i === 0 && prev) {
          setStop(null); setLanded(false);
          const whole = fit(ALL_BOX);
          await flyTo(whole, null);
          if (!alive) return;
          await linger(whole, 2.4, 0.6);
          if (!alive) return;
          prev = null;
        }
        setLanded(false); setStop(id);
        await flyTo(tourShot(id), prev && prev !== id ? leg(prev, id) : null);
        if (!alive) return;
        comet(null);
        setLanded(true);
        await linger(tourShot(id), 3.6, i * 2.1);
        if (!alive) return;
        prev = id;
        tourIdx.current = i + 1;
      }
    })();
    return () => { alive = false; removeEventListener('scroll', onScroll); clearTimeout(holdT); running.forEach((c) => c.stop()); comet(null); };
  }, [touring]); // eslint-disable-line react-hooks/exhaustive-deps

  // the tour's community on the map: spotlight, its connections, its label kept, an arrival flash and a living ring
  useEffect(() => {
    const E = el.current, d = rootRef.current.dataset;
    if (stop) d.tour = stop; else delete d.tour;
    for (const id of IDS) {
      const on = id === stop;
      E.terr[id]?.classList.toggle('is-tour', on);
      E.marker[id]?.classList.toggle('is-tour', on);
      E.label[id]?.classList.toggle('is-tour', on);
      E.terr[id]?.classList.toggle('is-landed', on && landed);
      E.marker[id]?.classList.toggle('is-landed', on && landed);
    }
    E.routes.forEach((r, i) => { const on = !!stop && ROUTE[i].includes(stop); r.classList.toggle('is-leg', on); E.glows[i].classList.toggle('is-leg', on); });
    schedule();
  }, [stop, landed, schedule]);

  // the distance ring: centred on downtown, it opens to the distance of the community being shown
  const ringR = useSpring(0, { stiffness: 55, damping: 18, restDelta: 0.01 });
  const ringFor = (landed && stop) || selected;
  useEffect(() => {
    const E = el.current;
    const km = ringFor && ringFor !== 'toronto' ? DIST[ringFor] : 0;
    if (E.ringLabel && km) {
      E.ringLabel.textContent = `${Math.round(km)} km from downtown`;
      const [tx, ty] = CITIES.toronto.xy, [x, y] = CITIES[ringFor].xy;
      E.ringAng = Math.atan2(y - ty, x - tx);
    }
    E.ring?.classList.toggle('is-on', km > 0);
    E.ringLabel?.classList.toggle('is-on', km > 0);
    if (still) ringR.jump(km); else ringR.set(km);
  }, [ringFor, ringR]);
  useEffect(() => ringR.on('change', (r) => {
    const E = el.current;
    E.ringR = Math.max(0, r);
    E.ring?.setAttribute('r', E.ringR.toFixed(3));
    schedule();
  }), [ringR, schedule]);

  /* ---------- hover card: a short delay for the first one, instant for the next (Emil's tooltip rule) ---------- */
  const tipTimer = useRef(0), lastTip = useRef(0);
  const hoverOn = useCallback((id, deliberate) => {
    if (!fine) return;
    // while the tour moves the map, a community sliding under a resting cursor is not a hover
    if (!deliberate && stopRef.current && performance.now() - lastReal.current.t > 160) return;
    clearTimeout(tipTimer.current);
    const instant = performance.now() - lastTip.current < 400;
    const show = () => {
      const tip = el.current.tip;
      tip.dataset.city = id; tip.dataset.instant = instant ? '1' : '';
      tip.querySelector('b').textContent = CITIES[id].full || CITIES[id].name;
      tip.querySelector('span').textContent = `Cleanse Cleaning proudly serves ${CITIES[id].name}.`;
      tip.classList.add('is-on');
      setHovered(id);
    };
    if (instant) show(); else tipTimer.current = setTimeout(show, 90);
  }, [poke]);
  const hoverOff = useCallback(() => {
    clearTimeout(tipTimer.current);
    const tip = el.current.tip;
    if (tip?.classList.contains('is-on')) lastTip.current = performance.now();
    tip?.classList.remove('is-on');
    setHovered(null);
  }, []);

  /* ---------- drag to look around (mouse only: on touch the page must keep scrolling) ---------- */
  const drag = useRef(null);
  const onPointerDown = (e) => {
    if (!fine || e.button !== 0 || phaseRef.current !== 'complete' || e.target.closest('button,a,input,.gx-panel')) return;
    drag.current = { x: e.clientX, y: e.clientY, cx: cx.get(), cy: cy.get(), moved: false, id: e.pointerId };
  };
  const onPointerMove = (e) => {
    const L = lastReal.current;
    if (e.clientX !== L.x || e.clientY !== L.y) { L.t = performance.now(); L.x = e.clientX; L.y = e.clientY; }
    if (fine && !still) {
      const r = mapRef.current.getBoundingClientRect();
      lx.set(e.clientX - r.left - 450); ly.set(e.clientY - r.top - 450);
    }
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    if (!d.moved) { d.moved = true; mapRef.current.setPointerCapture(d.id); mapRef.current.classList.add('is-dragging'); hoverOff(); }
    const s = Math.exp(cz.get());
    const wx = geo.world.x, wy = geo.world.y;
    cx.jump(Math.min(wx + geo.world.w - 20, Math.max(wx + 20, d.cx - dx / s)));
    cy.jump(Math.min(wy + geo.world.h - 20, Math.max(wy + 20, d.cy - dy / s))); // 1:1 with the hand
  };
  const onPointerUp = (e) => {
    const d = drag.current; drag.current = null;
    mapRef.current.classList.remove('is-dragging');
    if (d?.moved) { intent.current = () => { const s = Math.exp(cz.get()); const v = view.current; return [cx.get() - v.safe.w / 2 / s, cy.get() - v.safe.h / 2 / s, cx.get() + v.safe.w / 2 / s, cy.get() + v.safe.h / 2 / s]; }; return; }
    // a plain click on the map: a territory selects its community, open land clears the selection
    const t = e.target.closest?.('[data-terr]');
    if (t) select(t.dataset.terr, { keep: false });
    else if (e.target.closest?.('.gx-svg')) showAll();
  };

  /* ---------- keyboard ---------- */
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input')) return;
      if (!rootRef.current.contains(document.activeElement) && !selected) return;
      if (e.key === 'Escape' && (selected || region)) { showAll(); }
      if (selected && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [selected, region, showAll, step]);

  /* ---------- static geometry (rendered once) ---------- */
  const W = (px, own) => ({ ref: (n) => { if (n) { n.dataset.px = px; el.current.widths[px + ':' + (n.id || n.dataset.k)] = n; view.current.ws = 0; own?.(n); } } }); // a new stroke: the next frame sizes it
  const svg = useMemo(() => (
    <svg ref={svgRef} className="gx-svg" role="img" aria-labelledby="gx-svg-title" preserveAspectRatio="xMinYMin slice">
      <title id="gx-svg-title">Map of the Greater Toronto Area showing the {IDS.length} communities Cleanse Cleaning serves</title>
      <defs>
        <clipPath id="gx-water-clip"><path d={geo.lakes.ontario + geo.lakes.simcoe} clipRule="evenodd" /></clipPath>
      </defs>
      <rect className="gx-land" x={geo.world.x - 400} y={geo.world.y - 400} width={geo.world.w + 800} height={geo.world.h + 800} />
      <g className="gx-terrs" data-k="terrs" {...W(1)}>
        {IDS.map((id, i) => (
          <path key={id} ref={(n) => { if (n) el.current.terr[id] = n; }} className="gx-terr" data-terr={id} d={territoryPath(id)} fillRule="evenodd"
            style={{ '--d': `${Math.round(Math.min(DIST[id], 90) * 9)}ms` }}
            onPointerEnter={() => hoverOn(id)} onPointerLeave={hoverOff} />
        ))}
      </g>
      <g className="gx-rivers" data-k="rivers" {...W(1.1)}>{Object.entries(geo.rivers).map(([n, d]) => <path key={n} d={d} />)}</g>
      <g className="gx-roads" data-k="roads" {...W(1.25)}>{Object.entries(geo.roads).map(([n, d]) => <path key={n} d={d} data-road={n} />)}</g>
      <g className="gx-water">
        <path className="gx-water-fill" d={geo.lakes.ontario + geo.lakes.simcoe} fillRule="evenodd" />
        <g clipPath="url(#gx-water-clip)" className="gx-depth">
          {[26, 14, 6].map((o, i) => (
            <g key={o} className="gx-depth-line" style={{ '--d': `${240 + i * 110}ms` }}>
              <path className="gx-depth-ink" data-k={'di' + o} {...W(2 * o + 1)} d={geo.lakes.ontario + geo.lakes.simcoe} />
              <path className="gx-depth-gap" data-k={'dg' + o} {...W(2 * o - 1)} d={geo.lakes.ontario + geo.lakes.simcoe} />
            </g>
          ))}
        </g>
        <path className="gx-shore" data-k="shore" {...W(1.1)} d={geo.lakes.ontario + geo.lakes.simcoe} />
      </g>
      <g className="gx-routes">
        <circle className="gx-range" data-k="range" {...W(1.2, (n) => { el.current.ring = n; })} cx={CITIES.toronto.xy[0]} cy={CITIES.toronto.xy[1]} r="0" pathLength="360" />
        <g data-k="glows" {...W(5)}>
          {ARCS.map((a, i) => <path key={i} ref={(n) => { if (n) el.current.glows[i] = n; }} className="gx-glow" d={a.d} pathLength="1" />)}
        </g>
        <g data-k="lines" {...W(1.6)}>
          {ARCS.map((a, i) => <path key={i} id={`gx-r${i}`} ref={(n) => { if (n) el.current.routes[i] = n; }} className="gx-route" d={a.d} pathLength="1" />)}
        </g>
        <circle ref={(n) => { el.current.tipDot = n; }} className="gx-tip-dot" r="0.1" />
        {/* the tour's streak: a short bright tail racing along the leg the camera is flying */}
        <path className="gx-comet-glow" data-k="cometglow" {...W(9, (n) => { el.current.cometGlow = n; })} pathLength="1" />
        <path className="gx-comet" data-k="comet" {...W(2.6, (n) => { el.current.comet = n; })} pathLength="1" />
        <circle ref={(n) => { el.current.cometHead = n; }} className="gx-comet-head" r="0.1" />
      </g>
      <g className="gx-pulses" ref={(n) => { el.current.pulses = n; }} />
    </svg>
  ), []); // eslint-disable-line react-hooks/exhaustive-deps

  const overlay = useMemo(() => (
    <div className="gx-overlay">
      <span className="gx-lake" ref={(n) => { if (n) el.current.lakeLabels[0] = { node: n, xy: [6, 38] }; }} aria-hidden="true">Lake Ontario</span>
      <span className="gx-lake is-small" ref={(n) => { if (n) el.current.lakeLabels[1] = { node: n, xy: [-1, -78] }; }} aria-hidden="true">Lake Simcoe</span>
      {geo.shields.filter((s) => ['QEW', '400', '401', '403', '404', '407', '410', '427'].includes(s.ref)).map((s, i) => (
        <span key={s.ref} className="gx-shield" aria-hidden="true" ref={(n) => { if (n) el.current.shields[i] = { node: n, x: s.x, y: s.y }; }}>{s.ref}</span>
      ))}
      {ORDER.map((id) => (
        <span key={'l' + id} className={`gx-label${id === 'toronto' ? ' is-hq' : ''}${CITIES[id].major ? ' is-major' : ''}`} aria-hidden="true"
          ref={(n) => { if (n) el.current.label[id] = n; }}>{CITIES[id].name}</span>
      ))}
      {ORDER.map((id) => (
        <button key={id} type="button" className={`gx-marker${id === 'toronto' ? ' is-hq' : ''}`} data-city={id}
          ref={(n) => { if (n) el.current.marker[id] = n; }}
          style={{ '--d': `${Math.round(Math.min(DIST[id], 90) * 9 + 120)}ms` }}
          aria-label={`${CITIES[id].full || CITIES[id].name}: Cleanse Cleaning proudly serves ${CITIES[id].name}`} aria-pressed="false"
          onPointerEnter={() => hoverOn(id)} onPointerLeave={hoverOff}
          onFocus={() => hoverOn(id, true)} onBlur={hoverOff}
          onClick={() => select(id)}>
          <span className="gx-ring" /><span className="gx-dot" />
        </button>
      ))}
      <span className="gx-range-label" ref={(n) => { el.current.ringLabel = n; }} aria-hidden="true" />
      <div className="gx-tip" ref={(n) => { el.current.tip = n; }} aria-hidden="true"><b /><span /></div>
    </div>
  ), []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- panel ---------- */
  const regionsLit = useMemo(() => {
    const n = ORDER.slice(0, Math.max(1, litCount));
    return Object.fromEntries(REGIONS.map((r) => [r.id, r.cities.filter((c) => n.includes(c)).length]));
  }, [litCount]);
  const header = (
    <header className="gx-head">
      <p className="eyebrow">Local people, sparkling homes</p>
      <h2 className="h2" id="areas-title">Right around the corner, <em>across the GTA.</em></h2>
      <p className="lead">From Toronto to Mississauga and Oakville, Cleanse Cleaning brings trusted home and commercial cleaning to communities across the Greater Toronto Area.</p>
    </header>
  );
  const complete = phase === 'complete';

  return (
    <MotionConfig reducedMotion="user">
      <div ref={rootRef} className={`gx${entered ? ' is-in' : ''}${complete ? ' is-complete' : ''}${still ? ' is-still' : ''}`} data-phase={phase}
        onPointerDownCapture={(e) => { if ((e.pointerType === 'mouse' || e.pointerType === 'pen') && !e.target.closest('.gx-tour')) poke(); }}
        onClickCapture={poke} onKeyDownCapture={poke} onFocusCapture={poke}>
        {mobile && <div className="wrap gx-intro">{header}</div>}
        <div ref={trackRef} className="gx-track">
          <div ref={stageRef} className="gx-stage">
            <div ref={mapRef} className="gx-map" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { drag.current = null; }}>
              {svg}
              <div className="gx-light" ref={(n) => { el.current.light = n; }} aria-hidden="true" />
              {overlay}
            </div>

            <AnimatePresence>
              {stop && <TourCard key="tour" id={stop} landed={landed} onOpen={() => select(stop, { keep: true })} />}
            </AnimatePresence>

            <aside ref={panelRef} className="gx-panel" aria-label="Service area">
              {!mobile && header}
              <AnimatePresence mode="popLayout" initial={false} custom={dir}>
                {selected ? (
                  <Detail key={selected} id={selected} dir={dir} onBack={showAll} onStep={step} found={found === selected} />
                ) : (
                  <motion.div key="overview" className="gx-overview"
                    initial={{ opacity: 0, filter: 'blur(6px)', y: 8 }} animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
                    exit={{ opacity: 0, filter: 'blur(4px)', y: -6, transition: { duration: 0.18, ease: EASE } }} transition={{ duration: 0.34, ease: EASE }}>
                    <div className="gx-readout">
                      <div className="gx-count">
                        <Counter value={litCount} minDigits={2} fontSize="1em" bounce={0} duration={0.55} stagger={0.05} intro={false} />
                        <span className="gx-of">/ {IDS.length}<small>communities</small></span>
                      </div>
                      <div className="gx-now">
                        {complete
                          ? <BlurText key="done" text="Cleanse Cleaning proudly serves communities throughout the Greater Toronto Area." className="gx-message" effect="focus" trigger="load" animateBy="words" delay={28} stepDuration={0.32} />
                          : reaching
                            ? <p className="gx-reaching"><span>Now reaching</span><BlurText key={reaching} text={CITIES[reaching].name} className="gx-reaching-name" effect="focus" trigger="load" animateBy="letters" delay={18} stepDuration={0.26} /></p>
                            : <p className="gx-reaching"><span>{phase === 'idle' ? 'Starting downtown' : 'Connecting the GTA'}</span><b className="gx-reaching-name">Toronto</b></p>}
                      </div>
                    </div>
                    <ul className="gx-regions" aria-label="Regions">
                      {REGIONS.map((r) => (
                        <li key={r.id}>
                          <button type="button" className={`gx-region${region === r.id ? ' is-on' : ''}${stop && REGION_OF[stop].id === r.id ? ' is-tour' : ''}`} aria-pressed={region === r.id} onClick={() => pickRegion(r.id)}>
                            <span className="gx-region-name">{r.name}</span>
                            <span className="gx-region-n">{regionsLit[r.id]}<i>/{r.cities.length}</i></span>
                            <span className="gx-region-bar" aria-hidden="true"><i style={{ transform: `scaleX(${regionsLit[r.id] / r.cities.length})` }} /></span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    <Checker onFound={(id) => { setFound(id); select(id, { keep: true }); }} />
                    <div className="gx-cta">
                      <a className="btn" href="#contact">Ask about your area</a>
                      <a className="btn btn-ghost" href={TEL}>Call {PHONE}</a>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              {mobile && <p className="gx-attrib-in">Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</p>}
            </aside>

            <div className="gx-controls">
              {!complete && !still && <button type="button" className="gx-ctl gx-skip" onClick={() => finish()}>Show all {IDS.length} communities</button>}
              {complete && (selected || region) && <button type="button" className="gx-ctl" onClick={showAll}>Whole GTA</button>}
              {complete && (
                <span className="gx-ctl-group">
                  <button type="button" className="gx-ctl gx-icon" onClick={() => zoom(-0.45)} aria-label="Zoom out">−</button>
                  <button type="button" className="gx-ctl gx-icon" onClick={() => zoom(0.45)} aria-label="Zoom in">+</button>
                </span>
              )}
              {complete && !still && (
                <button type="button" className="gx-ctl gx-icon" onClick={() => { if (paused) setRest(true); setPaused(!paused); }} aria-pressed={paused} aria-label={paused ? 'Play the tour and network pulses' : 'Pause the tour and network pulses'}>
                  {paused ? <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7-4.5z" /></svg> : <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 3.5h2.4v9H4.5zM9.1 3.5h2.4v9H9.1z" /></svg>}
                </button>
              )}
            </div>
            {!mobile && <p className="gx-attrib">Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</p>}
          </div>
        </div>
        <ul className="sr-only" aria-label="Communities we serve">
          {ORDER.map((id) => <li key={id}>{CITIES[id].full || CITIES[id].name}, {REGION_OF[id].name}</li>)}
        </ul>
      </div>
    </MotionConfig>
  );
}

/* ---------- the tour's title card: big editorial type that changes with every stop ----------
 * Lead: the community's name, letters rising out of a mask. Support: the stop number rolls, the region swaps,
 * the coordinates resolve digit by digit, and a ticker cycles through the neighbourhoods we serve there.
 * The old name leaves as one piece (exits are simultaneous); the bar fills while the camera lingers. */
const DWELL = 3.6;
function TourCard({ id, landed, onOpen }) {
  const c = CITIES[id];
  const idx = ORDER.indexOf(id);
  const region = REGION_OF[id].name;
  const cfg = serviceArea();
  const hoods = (cfg?.neighbourhoods?.[c.name] || []).slice(0, 5);
  const ticker = [id === 'toronto' ? 'Home base, downtown' : `${Math.round(DIST[id])} km from downtown`, ...hoods];
  const [lat, lon] = c.ll;
  return (
    <motion.div className="gx-tour" aria-hidden="true"
      initial={{ opacity: 0, y: -10, filter: 'blur(8px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, y: -6, filter: 'blur(6px)', transition: { duration: 0.22, ease: EASE } }} transition={{ duration: 0.5, ease: EASE }}>
      <div className="gx-tour-top">
        <span className="gx-tour-idx">
          <Counter value={idx + 1} minDigits={2} fontSize="1em" bounce={0} duration={0.6} stagger={0.06} intro={false} />
          <i>/ {IDS.length}</i>
        </span>
        <span className="gx-tour-swap">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={region} initial={{ y: '100%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '-100%', opacity: 0 }} transition={{ duration: 0.45, ease: EASE }}>
              {region}
            </motion.span>
          </AnimatePresence>
        </span>
      </div>
      <div className="gx-tour-name">
        <AnimatePresence initial={false}>
          <motion.span key={id} className="gx-tour-word"
            exit={{ opacity: 0, y: -22, filter: 'blur(10px)', transition: { duration: 0.3, ease: EASE } }}>
            {[...c.name].map((ch, i) => (
              <span key={i} className="gx-tour-mask">
                <motion.span initial={{ y: '112%', rotate: 7 }} animate={{ y: '0%', rotate: 0 }}
                  transition={{ duration: 0.72, ease: EASE, delay: 0.14 + i * 0.03 - Math.min(i, 8) * 0.004 }}>
                  {ch === ' ' ? ' ' : ch}
                </motion.span>
              </span>
            ))}
          </motion.span>
        </AnimatePresence>
      </div>
      <Scramble className="gx-tour-coords" text={`${lat.toFixed(4)}° N   ${Math.abs(lon).toFixed(4)}° W`} />
      <Ticker key={id} items={ticker} run={landed} />
      <div className="gx-tour-foot">
        <span className="gx-tour-bar"><i key={id} className={landed ? 'is-run' : ''} style={{ animationDuration: `${DWELL}s` }} /></span>
        <button type="button" tabIndex={-1} className="gx-tour-open" onClick={onOpen}>Explore {c.name} <span aria-hidden="true">→</span></button>
      </div>
    </motion.div>
  );
}

/* digits resolve left to right out of noise (decoration: the real figure is the final text) */
function Scramble({ text, className }) {
  const ref = useRef(null);
  useEffect(() => {
    const n = ref.current;
    if (!n || still) { if (n) n.textContent = text; return undefined; }
    const t0 = performance.now(), dur = 900;
    let raf = 0;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      let out = '';
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        out += /\d/.test(ch) && i / text.length >= p ? String((Math.random() * 10) | 0) : ch;
      }
      n.textContent = out;
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text]);
  return <span ref={ref} className={className}>{text}</span>;
}

/* a one-line ticker: distance first, then the neighbourhoods we serve there, one after another */
function Ticker({ items, run }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!run || items.length < 2) return undefined;
    const t = setInterval(() => { if (!scrolling()) setI((k) => (k + 1) % items.length); }, (DWELL * 1000) / Math.min(items.length, 4));
    return () => clearInterval(t);
  }, [run, items.length]);
  return (
    <p className="gx-tour-ticker">
      <span className="gx-tour-ticker-k">{i === 0 ? 'Distance' : 'Serving'}</span>
      <span className="gx-tour-swap">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={items[i]} initial={{ y: '100%', opacity: 0, filter: 'blur(4px)' }} animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
            exit={{ y: '-100%', opacity: 0, filter: 'blur(4px)' }} transition={{ duration: 0.42, ease: EASE }}>
            {items[i]}
          </motion.span>
        </AnimatePresence>
      </span>
    </p>
  );
}

/* ---------- a community's card: only real data (the booking config's neighbourhoods and postal codes) ---------- */
function Detail({ id, dir, onBack, onStep, found }) {
  const c = CITIES[id];
  const cfg = serviceArea();
  const hoods = cfg?.neighbourhoods?.[c.name] || [];
  const fsa = cfg?.fsa?.[c.name] || [];
  const km = DIST[id];
  const region = REGION_OF[id];
  return (
    <motion.article className="gx-detail" aria-labelledby="gx-detail-title" custom={dir}
      initial={{ opacity: 0, x: dir * 14, filter: 'blur(6px)' }} animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
      exit={{ opacity: 0, x: dir * -10, filter: 'blur(4px)', transition: { duration: 0.18, ease: EASE } }}
      transition={{ duration: 0.34, ease: EASE }}>
      <div className="gx-detail-nav">
        <button type="button" className="gx-back" onClick={onBack}><span aria-hidden="true">←</span> All communities</button>
        <span className="gx-step">
          <button type="button" onClick={() => onStep(-1)} aria-label="Previous community">‹</button>
          <button type="button" onClick={() => onStep(1)} aria-label="Next community">›</button>
        </span>
      </div>
      <p className="gx-kicker">{region.name}</p>
      <h3 id="gx-detail-title">{c.full || c.name}</h3>
      {found && <p className="gx-found-note">Your address is in this service area.</p>}
      <p className="gx-serves">Cleanse Cleaning proudly serves {c.name}.</p>
      <dl className="gx-facts">
        <div><dt>From downtown</dt><dd>{id === 'toronto' ? 'Home base' : `${Math.round(km)} km`}</dd></div>
        <div><dt>Region</dt><dd>{region.name.replace(/^City of /, '')}</dd></div>
      </dl>
      {hoods.length > 0 && (
        <section className="gx-block">
          <h4>Neighbourhoods we serve</h4>
          <ul className="gx-chips">{hoods.map((h) => <li key={h}>{h}</li>)}</ul>
        </section>
      )}
      {fsa.length > 0 && (
        <section className="gx-block">
          <h4>Postal codes</h4>
          <p className="gx-fsa">{fsa.length <= 3 && fsa.every((f) => f.length < 3) ? `Codes starting ${fsa.join(', ')}` : fsa.join(' ')}</p>
        </section>
      )}
      <div className="gx-cta">
        <a className="btn" href="/book.html">Book a clean in {c.name}</a>
        <a className="btn btn-ghost" href={TEL}>Call {PHONE}</a>
      </div>
    </motion.article>
  );
}

/* ---------- address check: the booking page's own rules (service-area.js + the live booking config) ---------- */
function Checker({ onFound }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [result, setResult] = useState(null);
  const area = window.CleanseArea, cfg = serviceArea();
  const ready = Boolean(area && cfg);
  const narrow = useMedia('(max-width: 899px)'); // phones: the full hint does not fit the field, so a short one
  const suggestions = useMemo(() => (ready && text.trim() ? area.suggestPlaces(cfg, text, { field: 'street', limit: 6 }) : []), [ready, text]); // eslint-disable-line react-hooks/exhaustive-deps

  const decide = (s) => {
    let status, areaName, label;
    if (s) { status = s.status; areaName = s.area; label = s.label; }
    else {
      const raw = text.trim();
      if (!raw) return;
      const kind = area.postalKind(raw);
      const parsed = kind === 'full' || kind === 'fsa' ? { postal: area.normalizePostal(raw) } : area.parseAddress(raw, cfg);
      if (!parsed.city && !parsed.postal) { const p = area.matchPlace(cfg, raw); if (p) parsed.city = p.name; }
      const st = area.areaStatus(cfg, parsed);
      status = st.status; areaName = st.area; label = parsed.postal || parsed.city || raw;
    }
    const id = areaName ? BY_NAME[areaName.toLowerCase()] : null;
    setResult({ status: id ? 'in' : status === 'in' ? 'unknown' : status, label, area: areaName, id });
    setOpen(false);
    if (id) onFound(id);
  };
  const onKeyDown = (e) => {
    if (!open || !suggestions.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % suggestions.length); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a - 1 + suggestions.length) % suggestions.length); }
    if (e.key === 'Escape') { setOpen(false); }
  };
  return (
    <form className="gx-check" onSubmit={(e) => { e.preventDefault(); decide(open && active >= 0 ? suggestions[active] : null); }}>
      <label htmlFor="gx-q">Is your address covered?</label>
      <div className="gx-check-row">
        <input id="gx-q" type="text" autoComplete="off" spellCheck="false" placeholder={ready ? (narrow ? 'Postal code or area' : 'Postal code, neighbourhood or city') : 'Loading the service area…'} disabled={!ready}
          role="combobox" aria-expanded={open && suggestions.length > 0} aria-controls="gx-sugg" aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? `gx-s${active}` : undefined}
          value={text} onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1); setResult(null); }}
          onKeyDown={onKeyDown} onBlur={() => setTimeout(() => setOpen(false), 120)} onFocus={() => text && setOpen(true)} />
        <button type="submit" className="gx-go" disabled={!ready || !text.trim()}>Check</button>
        <AnimatePresence>
          {open && suggestions.length > 0 && (
            <motion.ul id="gx-sugg" role="listbox" className="gx-sugg"
              initial={{ opacity: 0, y: -4, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }}
              transition={{ duration: 0.16, ease: EASE }}>
              {suggestions.map((s, i) => (
                <li key={s.label + s.detail} id={`gx-s${i}`} role="option" aria-selected={i === active} className={i === active ? 'is-active' : ''}
                  onMouseDown={(e) => { e.preventDefault(); setText(s.label); decide(s); }}>
                  <b>{s.label}</b><span>{s.detail}</span>
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
      <div className="gx-result" role="status" aria-live="polite">
        <AnimatePresence mode="popLayout" initial={false}>
          {result && (
            <motion.p key={result.status + result.label} className={`is-${result.status}`}
              initial={{ opacity: 0, y: 6, filter: 'blur(4px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={{ duration: 0.3, ease: EASE }}>
              {result.status === 'in' && <>Yes, <b>{result.label}</b> is in our {result.area} service area.</>}
              {result.status === 'out' && <><b>{result.label}</b> is outside our service area for now. <a href={TEL}>Call {PHONE}</a> and we will tell you what we can do.</>}
              {result.status === 'unknown' && <>We could not place <b>{result.label}</b>. Our team can confirm it: <a href={TEL}>call {PHONE}</a>.</>}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </form>
  );
}
