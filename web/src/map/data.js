/* The service areas, exactly as the official map (public/js/gta-map.js) has them: the same 22 communities at
 * the same coordinates, and the same 21 connections in the same order (the network grows from downtown).
 * `side` is the preferred label side (the official map's anchor); the label placer tries the others when
 * two labels would collide.
 * Regions are the real administrative regions each community belongs to.
 * Neighbourhoods and postal prefixes are NOT kept here: they come live from the booking config
 * (window.CLEANSE_PRICING.wizard.serviceArea), the same data the booking page checks addresses against. */
import geo from './geo.json';

export { geo };

export const CITIES = {
  toronto: { name: 'Toronto', full: 'Downtown Toronto', ll: [43.6532, -79.3832], side: 'bottom', major: true },
  vaughan: { name: 'Vaughan', ll: [43.8361, -79.4983], side: 'left', major: true },
  oakville: { name: 'Oakville', ll: [43.4675, -79.6877], side: 'right', major: true },
  burlington: { name: 'Burlington', ll: [43.3255, -79.7990], side: 'right' },
  hamilton: { name: 'Hamilton', ll: [43.2557, -79.8711], side: 'bottom' },
  milton: { name: 'Milton', ll: [43.5183, -79.8774], side: 'top' },
  mississauga: { name: 'Mississauga', ll: [43.5890, -79.6441], side: 'left', major: true },
  brampton: { name: 'Brampton', ll: [43.7315, -79.7624], side: 'top', major: true },
  etobicoke: { name: 'Etobicoke', ll: [43.6205, -79.5132], side: 'left' },
  york: { name: 'York', ll: [43.6896, -79.4875], side: 'left' },
  eastyork: { name: 'East York', ll: [43.6911, -79.3279], side: 'right' },
  northyork: { name: 'North York', ll: [43.7615, -79.4111], side: 'left' },
  richmondhill: { name: 'Richmond Hill', ll: [43.8828, -79.4403], side: 'left' },
  markham: { name: 'Markham', ll: [43.8561, -79.3370], side: 'right', major: true },
  scarborough: { name: 'Scarborough', ll: [43.7764, -79.2318], side: 'bottom' },
  pickering: { name: 'Pickering', ll: [43.8384, -79.0868], side: 'bottom' },
  ajax: { name: 'Ajax', ll: [43.8509, -79.0204], side: 'top' },
  whitby: { name: 'Whitby', ll: [43.8975, -78.9429], side: 'top' },
  oshawa: { name: 'Oshawa', ll: [43.8971, -78.8658], side: 'right' },
  newmarket: { name: 'Newmarket', ll: [44.0592, -79.4613], side: 'right' },
  innisfil: { name: 'Innisfil', ll: [44.3001, -79.5500], side: 'right' },
  barrie: { name: 'Barrie', ll: [44.3894, -79.6903], side: 'left' },
};

export const ROUTE = [
  ['toronto', 'vaughan'], ['vaughan', 'oakville'], ['oakville', 'burlington'], ['burlington', 'hamilton'],
  ['burlington', 'milton'], ['oakville', 'mississauga'], ['mississauga', 'brampton'], ['mississauga', 'etobicoke'],
  ['etobicoke', 'york'], ['toronto', 'eastyork'], ['york', 'northyork'], ['northyork', 'richmondhill'],
  ['richmondhill', 'newmarket'], ['newmarket', 'innisfil'], ['innisfil', 'barrie'], ['richmondhill', 'markham'],
  ['eastyork', 'scarborough'], ['scarborough', 'pickering'], ['pickering', 'ajax'], ['ajax', 'whitby'], ['whitby', 'oshawa'],
];

export const REGIONS = [
  { id: 'toronto', name: 'City of Toronto', cities: ['toronto', 'northyork', 'scarborough', 'etobicoke', 'york', 'eastyork'] },
  { id: 'peel', name: 'Peel Region', cities: ['mississauga', 'brampton'] },
  { id: 'halton', name: 'Halton Region', cities: ['oakville', 'burlington', 'milton'] },
  { id: 'hamilton', name: 'City of Hamilton', cities: ['hamilton'] },
  { id: 'york', name: 'York Region', cities: ['vaughan', 'markham', 'richmondhill', 'newmarket'] },
  { id: 'durham', name: 'Durham Region', cities: ['pickering', 'ajax', 'whitby', 'oshawa'] },
  { id: 'simcoe', name: 'Simcoe County', cities: ['barrie', 'innisfil'] },
];
export const REGION_OF = Object.fromEntries(REGIONS.flatMap((r) => r.cities.map((c) => [c, r])));

/* the same projection the geometry was baked in (km, true scale) */
const { lat0, lon0, kx, ky } = geo.projection;
export const proj = ([lat, lon]) => [(lon - lon0) * kx, -(lat - lat0) * ky];
for (const c of Object.values(CITIES)) c.xy = proj(c.ll);

export const IDS = Object.keys(CITIES);
export const ORDER = ['toronto', ...ROUTE.map(([, to]) => to)]; // the order communities light up
export const BY_NAME = Object.fromEntries(IDS.map((id) => [CITIES[id].name.toLowerCase(), id]));

/* straight-line distance from downtown, km (haversine) */
export function kmFromDowntown(id) {
  const [a, b] = [CITIES.toronto.ll, CITIES[id].ll].map(([la, lo]) => [la * Math.PI / 180, lo * Math.PI / 180]);
  const h = Math.sin((b[0] - a[0]) / 2) ** 2 + Math.cos(a[0]) * Math.cos(b[0]) * Math.sin((b[1] - a[1]) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/* a gentle arc between two cities (the official map's bow, in km) */
export function arc(a, b) {
  const [x1, y1] = CITIES[a].xy, [x2, y2] = CITIES[b].xy;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy), bow = Math.min(6, len * 0.14);
  const cx = mx - dy / len * bow, cy = my + dx / len * bow;
  return { d: `M${x1.toFixed(2)} ${y1.toFixed(2)}Q${cx.toFixed(2)} ${cy.toFixed(2)} ${x2.toFixed(2)} ${y2.toFixed(2)}`, p: [[x1, y1], [cx, cy], [x2, y2]], len };
}
export const qPoint = ([p0, p1, p2], t) => {
  const u = 1 - t;
  return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]];
};

/* the old City of Toronto: the amalgamated city with the five former boroughs cut out (even-odd fill) */
export const BOROUGHS = ['etobicoke', 'york', 'eastyork', 'northyork', 'scarborough'];
export function territoryPath(id) {
  if (id === 'toronto') return geo.territories.toronto.d + BOROUGHS.map((b) => geo.territories[b].d).join('');
  return geo.territories[id].d;
}
export function territoryBox(id) {
  // Toronto's box is the old city's, not the whole amalgamated city
  if (id === 'toronto') return [-4.5, -3.5, 9.5, 12.5];
  return geo.territories[id].box;
}
