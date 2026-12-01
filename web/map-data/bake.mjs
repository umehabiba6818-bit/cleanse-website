/* Bake the GTA geography for the homepage coverage map into web/src/map/geo.json.
 *
 * Source: OpenStreetMap (© OpenStreetMap contributors, ODbL), downloaded once into .osm/:
 *   boundaries.json     the 22 service areas' official municipal boundaries (Nominatim lookup)
 *   lake-ontario.json   Lake Ontario, with the Toronto Islands and Hamilton Harbour (Nominatim)
 *   lake-simcoe.json    Lake Simcoe (Nominatim)
 *   roads-rivers.json   400-series highways, QEW, 407 and the Humber, Don, Credit and Rouge rivers (Overpass)
 * Missing files are downloaded again (run: node scripts/bake.mjs).
 *
 * Projection: true local scale (equirectangular at 43.75°N), in kilometres. Nothing is stretched or
 * shortened: Barrie is drawn as far north of Toronto as it really is.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CACHE = path.join(HERE, '.osm');
const UA = 'cleanse-map-bake/1.0';

const SOURCES = {
  'boundaries.json': 'https://nominatim.openstreetmap.org/lookup?osm_ids=R324211,R324212,R324213,R333748,R1954127,R2407259,R2407358,R2407406,R2407500,R2407513,R2408836,R2408837,R2408838,R2414122,R2520672,R2520691,R2989336,R2989344,R2989348,R5412557,R6609999,R7034910&format=json&polygon_geojson=1&polygon_threshold=0.0004',
  'lake-ontario.json': 'https://nominatim.openstreetmap.org/search?q=Lake+Ontario&format=json&limit=1&polygon_geojson=1&polygon_threshold=0.0006',
  'lake-simcoe.json': 'https://nominatim.openstreetmap.org/search?q=Lake+Simcoe&format=json&limit=1&polygon_geojson=1&polygon_threshold=0.0006',
  'roads-rivers.json': ['https://overpass-api.de/api/interpreter', '[out:json][timeout:180];(way["highway"="motorway"]["ref"](43.2,-80.0,44.45,-78.8);way["waterway"="river"]["name"~"^(Humber River|Don River|West Don River|East Don River|Credit River|Rouge River)$"](43.4,-80.0,44.0,-79.0););out tags geom qt;'],
};
async function load(name) {
  const file = path.join(CACHE, name);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(CACHE, { recursive: true });
    const src = SOURCES[name];
    const res = Array.isArray(src)
      ? await fetch(src[0], { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(src[1]) })
      : await fetch(src, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    fs.writeFileSync(file, await res.text());
    await new Promise((r) => setTimeout(r, 1200)); // Nominatim: one request a second
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/* ---------- projection (km) ---------- */
const LAT0 = 43.75, LON0 = -79.4;
const KX = 111.32 * Math.cos(LAT0 * Math.PI / 180), KY = 110.57;
const proj = ([lon, lat]) => [(lon - LON0) * KX, -(lat - LAT0) * KY];
// the drawn world: Hamilton to past Oshawa, Lake Ontario's middle to north of Barrie
const BOX = { x0: proj([-80.75, 0])[0], x1: proj([-77.95, 0])[0], y0: proj([0, 44.85])[1], y1: proj([0, 42.85])[1] };

/* ---------- geometry helpers ---------- */
function simplify(pts, tol) { // Douglas–Peucker; a closed ring is split at its farthest point first
  if (pts.length < 3) return pts;
  const [fx, fy] = pts[0], [lx, ly] = pts[pts.length - 1];
  if (Math.hypot(fx - lx, fy - ly) < 1e-9) {
    let far = 1, best = 0;
    for (let i = 1; i < pts.length - 1; i++) { const d = Math.hypot(pts[i][0] - fx, pts[i][1] - fy); if (d > best) { best = d; far = i; } }
    if (far < 2) return pts;
    return simplify(pts.slice(0, far + 1), tol).concat(simplify(pts.slice(far), tol).slice(1, -1));
  }
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9;
    let max = 0, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L;
      if (d > max) { max = d; idx = i; }
    }
    if (max > tol) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function clipRing(ring, b) { // Sutherland–Hodgman against BOX
  const edges = [
    [(p) => p[0] >= b.x0, (p, q) => [b.x0, p[1] + (q[1] - p[1]) * (b.x0 - p[0]) / (q[0] - p[0])]],
    [(p) => p[0] <= b.x1, (p, q) => [b.x1, p[1] + (q[1] - p[1]) * (b.x1 - p[0]) / (q[0] - p[0])]],
    [(p) => p[1] >= b.y0, (p, q) => [p[0] + (q[0] - p[0]) * (b.y0 - p[1]) / (q[1] - p[1]), b.y0]],
    [(p) => p[1] <= b.y1, (p, q) => [p[0] + (q[0] - p[0]) * (b.y1 - p[1]) / (q[1] - p[1]), b.y1]],
  ];
  let out = ring;
  for (const [inside, cut] of edges) {
    const src = out; out = [];
    for (let i = 0; i < src.length; i++) {
      const p = src[i], q = src[(i + 1) % src.length];
      if (inside(p)) { out.push(p); if (!inside(q)) out.push(cut(p, q)); } else if (inside(q)) out.push(cut(p, q));
    }
    if (!out.length) break;
  }
  return out;
}
const inBox = ([x, y]) => x >= BOX.x0 && x <= BOX.x1 && y >= BOX.y0 && y <= BOX.y1;
const r2 = (n) => Math.round(n * 100) / 100;
const ringPath = (ring) => ring.length < 3 ? '' : `M${ring.map(([x, y]) => `${r2(x)} ${r2(y)}`).join('L')}Z`;
const linePath = (pts) => pts.length < 2 ? '' : `M${pts.map(([x, y]) => `${r2(x)} ${r2(y)}`).join('L')}`;
const area = (ring) => { let s = 0; for (let i = 0; i < ring.length; i++) { const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length]; s += x1 * y2 - x2 * y1; } return Math.abs(s / 2); };
const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);

/* ---------- service-area boundaries ---------- */
const OSM_TO_CITY = {
  324211: 'toronto', 324212: 'vaughan', 324213: 'markham', 333748: 'oshawa', 1954127: 'mississauga', 2407259: 'richmondhill',
  2407358: 'brampton', 2407406: 'newmarket', 2407500: 'oakville', 2407513: 'burlington', 2408836: 'pickering', 2408837: 'ajax',
  2408838: 'whitby', 2414122: 'milton', 2520672: 'scarborough', 2520691: 'etobicoke', 2989336: 'york', 2989344: 'northyork',
  2989348: 'eastyork', 5412557: 'innisfil', 6609999: 'barrie', 7034910: 'hamilton',
};
const territories = {};
for (const e of await load('boundaries.json')) {
  const id = OSM_TO_CITY[e.osm_id];
  if (!id) continue;
  const rings = [];
  let box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const poly of polys(e.geojson)) for (const ring of poly) {
    const pts = simplify(ring.map(proj), 0.06);
    if (pts.length < 3) continue;
    rings.push(ringPath(pts));
    for (const [x, y] of pts) box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
  }
  territories[id] = { d: rings.join(''), box: box.map(r2), km2: Math.round(polys(e.geojson).reduce((s, p) => s + area(p[0].map(proj)), 0)) };
}

/* ---------- lakes (clipped to the drawn world; islands are holes) ---------- */
function lake(geo, tol) {
  const out = [];
  for (const poly of polys(geo)) poly.forEach((ring, i) => {
    let pts = ring.map(proj);
    if (i > 0 && !pts.some(inBox)) return;
    pts = simplify(clipRing(simplify(pts, tol * 0.5), BOX), tol);
    if (pts.length >= 3 && (i === 0 || area(pts) > 0.02)) out.push(ringPath(pts));
  });
  return out.join('');
}
const ontario = lake((await load('lake-ontario.json'))[0].geojson, 0.075);
const simcoe = lake((await load('lake-simcoe.json'))[0].geojson, 0.075);

/* ---------- highways and rivers ---------- */
const ROAD_REF = (ref) => {
  const r = String(ref).split(';')[0].replace(/\s*ETR$/, '').trim();
  return ['QEW', '400', '401', '403', '404', '407', '409', '410', '412', '427'].includes(r) ? r : null;
};
const roads = {}, rivers = {};
for (const e of (await load('roads-rivers.json')).elements) {
  const pts = simplify(e.geometry.map((g) => proj([g.lon, g.lat])), 0.08).filter(inBox);
  if (pts.length < 2) continue;
  if (e.tags.highway) { const ref = ROAD_REF(e.tags.ref); if (ref) (roads[ref] ||= []).push(pts); }
  else (rivers[e.tags.name.replace(/^(West|East) /, '')] ||= []).push(pts);
}
// join way pieces end to end so each road is a few long lines (fewer, cleaner strokes)
function chain(lines) {
  const left = lines.map((l) => l.slice());
  const out = [];
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.15;
  while (left.length) {
    let cur = left.pop(), grew = true;
    while (grew) {
      grew = false;
      for (let i = 0; i < left.length; i++) {
        const l = left[i];
        if (near(cur[cur.length - 1], l[0])) cur = cur.concat(l.slice(1));
        else if (near(cur[cur.length - 1], l[l.length - 1])) cur = cur.concat(l.slice(0, -1).reverse());
        else if (near(cur[0], l[l.length - 1])) cur = l.concat(cur.slice(1));
        else if (near(cur[0], l[0])) cur = l.slice().reverse().concat(cur.slice(1));
        else continue;
        left.splice(i, 1); grew = true; break;
      }
    }
    out.push(simplify(cur, 0.08));
  }
  return out.filter((l) => l.length > 1);
}
const roadOut = {}, shields = [];
for (const [ref, lines] of Object.entries(roads)) {
  const chained = chain(lines);
  roadOut[ref] = chained.map(linePath).join('');
  // one shield per highway, on its longest line, at the point nearest that line's middle
  const longest = chained.reduce((a, b) => (b.length > a.length ? b : a));
  const mid = longest[Math.floor(longest.length * (ref === '400' ? 0.3 : ref === '401' ? 0.62 : 0.5))];
  shields.push({ ref, x: r2(mid[0]), y: r2(mid[1]) });
}
const riverOut = {};
for (const [name, lines] of Object.entries(rivers)) riverOut[name] = chain(lines).map(linePath).join('');

const out = {
  attribution: '© OpenStreetMap contributors',
  projection: { lat0: LAT0, lon0: LON0, kx: r2(KX * 1000) / 1000, ky: KY },
  world: { x: r2(BOX.x0), y: r2(BOX.y0), w: r2(BOX.x1 - BOX.x0), h: r2(BOX.y1 - BOX.y0) },
  lakes: { ontario, simcoe },
  territories, roads: roadOut, shields, rivers: riverOut,
};
const file = path.resolve(HERE, '..', 'src', 'map', 'geo.json');
fs.writeFileSync(file, JSON.stringify(out));
console.log(`geo.json: ${(fs.statSync(file).size / 1024).toFixed(1)} KB · ${Object.keys(territories).length} areas · roads ${Object.keys(roadOut).join(' ')} · rivers ${Object.keys(riverOut).join(', ')}`);
