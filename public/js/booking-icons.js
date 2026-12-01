/* Cleanse Cleaning booking icons: one reusable component for every illustration and UI icon.
 *
 *   CleanseIcons.service(id)  animated flat isometric illustration for a service card (viewBox 120x120)
 *   CleanseIcons.room(id)     small room icon (bed, bath, halfbath, kitchen, sofa, extra)
 *   CleanseIcons.addon(id)    small add-on icon
 *   CleanseIcons.ui(name)     line icon (pin, clock, camera, calendar, lock, tag, info, sparkle, ...)
 *   CleanseIcons.watch(el)    pause the animations of illustrations inside `el` while they are off-screen
 *
 * Colours and motion live in css/booking-icons.css. Animated parts carry "a-..." classes; elements that
 * need a position keep it on a wrapping <g transform>, so CSS animation never overrides it.
 * To use real artwork later, add the file path as "image" on a service in config/pricing.json
 * (wizard.packages / wizard.specialty); the cards then show the image instead of the drawing.
 */
(function () {
  'use strict';

  /* ---------- isometric helpers (origin = ground centre at 60,78) ---------- */
  const OX = 60, OY = 78, K = 0.866;
  const pt = (x, y, z = 0) => [OX + (x - y) * K, OY + (x + y) * 0.5 - z];
  const poly = (pts, cls) => `<polygon class="${cls}" points="${pts.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ')}"/>`;

  /* A box from (x,y,z) with size w (x), d (y), h (height). pal = palette name. */
  function box(x, y, z, w, d, h, pal) {
    return poly([pt(x + w, y, z), pt(x + w, y + d, z), pt(x + w, y + d, z + h), pt(x + w, y, z + h)], `${pal}-r`)
      + poly([pt(x, y + d, z), pt(x + w, y + d, z), pt(x + w, y + d, z + h), pt(x, y + d, z + h)], `${pal}-l`)
      + poly([pt(x, y, z + h), pt(x + w, y, z + h), pt(x + w, y + d, z + h), pt(x, y + d, z + h)], `${pal}-t`);
  }
  const onRight = (x, y0, y1, z0, z1, cls) => poly([pt(x, y0, z0), pt(x, y1, z0), pt(x, y1, z1), pt(x, y0, z1)], cls);
  const onLeft = (y, x0, x1, z0, z1, cls) => poly([pt(x0, y, z0), pt(x1, y, z0), pt(x1, y, z1), pt(x0, y, z1)], cls);
  const onTop = (z, x0, x1, y0, y1, cls) => poly([pt(x0, y0, z), pt(x1, y0, z), pt(x1, y1, z), pt(x0, y1, z)], cls);

  /* Animated group: cls = animation class, d = delay in seconds. */
  const g = (cls, inner, d = 0) => `<g class="${cls}"${d ? ` style="--d:${d}s"` : ''}>${inner}</g>`;
  const shadow = (rx = 40, ry = 12) => `<ellipse class="ci-shadow" cx="${OX}" cy="${OY + 4}" rx="${rx}" ry="${ry}"/>`;
  const halo = () => `<ellipse class="ci-halo" cx="${OX}" cy="${OY - 18}" rx="46" ry="40"/>`;
  const STAR = 'M0-6L1.5-1.5 6 0 1.5 1.5 0 6-1.5 1.5-6 0-1.5-1.5Z';
  const sparkle = (x, y, s = 1, cls = 'ci-star', d = 0) => `<g transform="translate(${x} ${y}) scale(${s})">${g('a-twinkle', `<path class="${cls}" d="${STAR}"/>`, d)}</g>`;
  const bubble = (x, y, r, d = 0) => g('a-bub', `<circle class="ci-bubble" cx="${x}" cy="${y}" r="${r}"/><circle class="ci-w" cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${Math.max(0.8, r * 0.28)}"/>`, d);
  const wrap = (id, body) => `<svg class="ci ci-${id}" viewBox="0 0 120 120" aria-hidden="true" focusable="false">${halo()}${body}</svg>`;

  /* ---------- the 15 service illustrations ---------- */
  const SERVICES = {
    /* house that gently floats, bubbles rising, a puff from the chimney */
    regular() {
      const w = 34, d = 30, h = 24, x = -17, y = -15, rh = 16, mid = y + d / 2;
      const roofL = poly([pt(x - 2, y + d + 2, h), pt(x + w + 2, y + d + 2, h), pt(x + w + 2, mid, h + rh), pt(x - 2, mid, h + rh)], 'teal-l');
      const gable = poly([pt(x + w, y, h), pt(x + w, y + d, h), pt(x + w, mid, h + rh)], 'white-r');
      const roofEdge = poly([pt(x + w + 2, y + d + 2, h), pt(x + w + 2, mid, h + rh), pt(x + w + 4, mid, h + rh - 1), pt(x + w + 4, y + d + 2, h - 1)], 'teal-r');
      const house = box(x, y, 0, w, d, h, 'white') + gable
        + onLeft(y + d, x + 6, x + 15, 0, 14, 'teal-r') + g('a-win', onLeft(y + d, x + 21, x + 29, 9, 17, 'sky'), 0.4)
        + g('a-win', onRight(x + w, y + 6, y + 13, 9, 16, 'sky'), 1.2) + g('a-win', onRight(x + w, y + 17, y + 24, 9, 16, 'sky'), 2)
        + roofL + roofEdge + box(x + 22, y + 6, h + 6, 5, 5, 12, 'deep');
      const [cx, cy] = pt(x + 24.5, y + 8.5, h + 20);
      return shadow(42, 13) + g('a-float', house)
        + g('a-puff', `<circle class="ci-cloud" cx="${cx.toFixed(1)}" cy="${(cy - 3).toFixed(1)}" r="3.4"/>`) + g('a-puff', `<circle class="ci-cloud" cx="${(cx + 2).toFixed(1)}" cy="${(cy - 3).toFixed(1)}" r="2.6"/>`, 1.4)
        + bubble(18, 46, 5) + bubble(100, 56, 6, 1.1) + bubble(92, 36, 3.5, 2.2) + bubble(28, 66, 3, 0.6)
        + sparkle(26, 24, 1.1) + sparkle(98, 86, 0.9, 'ci-star', 1) + sparkle(14, 88, 0.7, 'ci-star2', 2);
    },
    /* spray bottle: the trigger squeezes and mist puffs out */
    deep() {
      const bottle = '<path class="teal-l" d="M44 56h30l4 12v24a6 6 0 0 1-6 6H46a6 6 0 0 1-6-6V68z"/>'
        + '<path class="teal-r" d="M64 56h10l4 12v24a6 6 0 0 1-6 6h-8z"/>'
        + '<rect class="white-t" x="45" y="72" width="28" height="16" rx="3"/><path class="sun-l" d="M52 80h14" stroke-width="3" stroke-linecap="round"/>'
        + '<rect class="deep-l" x="50" y="46" width="20" height="11" rx="3"/>'
        + '<path class="deep-l" d="M44 34h30a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H50l-6 4z"/>'
        + '<rect class="deep-t" x="76" y="37" width="7" height="6" rx="1.5"/>';
      const mist = [[91, 36, 2.6, 0], [98, 31, 2, 0.15], [97, 42, 2, 0.3], [104, 37, 1.6, 0.45]]
        .map(([x, y, r, d]) => g('a-mist', `<circle class="ci-mist" cx="${x}" cy="${y}" r="${r}"/>`, d)).join('');
      return shadow(26, 8) + g('a-tilt', bottle + g('a-trigger', '<path class="deep-r" d="M58 48l-6 14 4 1 7-15z"/>'))
        + mist + sparkle(102, 22, 1.1, 'ci-star', 0.5) + sparkle(30, 30, 0.9, 'ci-star2', 1.5) + bubble(28, 62, 4, 0.3) + bubble(92, 66, 3, 1.6);
    },
    /* moving boxes and a broom that sweeps, raising a little dust */
    move() {
      const tape = (x, y, z, w, d, h) => onTop(z + h + 0.1, x + w / 2 - 2, x + w / 2 + 2, y, y + d, 'ci-tape') + onLeft(y + d, x + w / 2 - 2, x + w / 2 + 2, z + h - 9, z + h, 'ci-tape');
      const broom = '<path class="deep-l" d="M88 20l-14 64" stroke-width="4" stroke-linecap="round"/>'
        + '<path class="sun-l" d="M66 82l14 4 4 12-24-6z"/><path class="sun-r" d="M70 84l2 10 6 1-1-9z"/>';
      return shadow(42, 13)
        + g('a-sweep', broom)
        + g('a-dust', '<circle class="ci-dust" cx="62" cy="98" r="2.2"/><circle class="ci-dust" cx="56" cy="95" r="1.5"/>')
        + g('a-dust', '<circle class="ci-dust" cx="86" cy="100" r="1.8"/>', 0.9)
        + box(-26, -6, 0, 28, 24, 20, 'sun') + tape(-26, -6, 0, 28, 24, 20)
        + g('a-hop', box(-20, -2, 20, 20, 18, 16, 'sun') + tape(-20, -2, 20, 20, 18, 16))
        + box(6, 6, 0, 18, 16, 14, 'sun') + tape(6, 6, 0, 18, 16, 14)
        + sparkle(30, 22, 1) + sparkle(98, 30, 0.8, 'ci-star2', 1.2) + sparkle(20, 92, 0.7, 'ci-star', 2.1);
    },
    /* arched window catching the light, dust drifting away, hard hat */
    construction() {
      const motes = [[22, 70, 2, 0], [98, 62, 2.4, 0.8], [104, 80, 1.6, 1.6], [18, 52, 1.5, 2.4], [86, 44, 1.4, 1.2]]
        .map(([x, y, r, d]) => g('a-mote', `<circle class="ci-dust" cx="${x}" cy="${y}" r="${r}"/>`, d)).join('');
      return shadow(42, 12)
        + '<path class="white-l" d="M30 92V48a30 30 0 0 1 60 0v44z"/>'
        + '<path class="sky" d="M37 90V49a23 23 0 0 1 46 0v41z"/>'
        + g('a-glint', '<path class="ci-shine" d="M42 82l18-30M48 86l14-24"/>')
        + '<path class="white-t" d="M58 26h4v64h-4zM37 58h46v4H37z"/>'
        + g('a-cloud', '<path class="ci-cloud" d="M44 46a5 5 0 0 1 9-3 4 4 0 0 1 6 4H44z"/>')
        + motes
        + g('a-float', '<path class="sun-l" d="M44 96a22 18 0 0 1 44 0z"/><path class="sun-r" d="M66 78a22 18 0 0 1 22 18H72z"/>'
          + '<path class="sun-t" d="M36 96h56a3 3 0 0 1 0 6H36a3 3 0 0 1 0-6z"/><path class="sun-r" d="M63 78h6v18h-6z"/>')
        + '<path class="deep-l" d="M20 100l18-6" stroke-width="3.5" stroke-linecap="round"/>'
        + sparkle(100, 40, 1, 'ci-star', 0.7);
    },
    /* a made bed: pillows fluff and the towel settles */
    airbnb() {
      return shadow(46, 14)
        + box(-30, -20, 0, 54, 40, 10, 'deep')
        + box(-30, -20, 10, 54, 40, 8, 'white')
        + box(-6, -20, 10.5, 30, 40, 9, 'teal')
        + box(-34, -20, 0, 5, 40, 30, 'deep')
        + g('a-fluff', box(-27, -16, 18, 13, 14, 5, 'white')) + g('a-fluff', box(-27, 2, 18, 13, 14, 5, 'white'), 0.5)
        + box(6, -6, 19.5, 12, 12, 2.5, 'white') + g('a-settle', box(6, -6, 22, 12, 12, 2.5, 'sun'))
        + sparkle(96, 26, 1.1) + sparkle(26, 30, 0.8, 'ci-star2', 1) + sparkle(104, 74, 0.7, 'ci-star', 1.9);
    },
    /* office building whose windows light up one after another */
    commercial() {
      let windows = '';
      let i = 0;
      for (let row = 0; row < 4; row += 1) {
        for (let col = 0; col < 3; col += 1) {
          windows += g('a-win', onLeft(16, -18 + col * 11 + 2, -18 + col * 11 + 9, 10 + row * 13, 18 + row * 13, 'sky'), ((i * 7) % 12) * 0.25);
          windows += g('a-win', onRight(14, -14 + col * 10 + 2, -14 + col * 10 + 8, 10 + row * 13, 18 + row * 13, 'sky'), ((i * 5 + 3) % 12) * 0.25);
          i += 1;
        }
      }
      return shadow(46, 14)
        + box(-18, -14, 0, 32, 30, 62, 'teal') + windows
        + box(-20, -16, 62, 36, 34, 3, 'deep')
        + onLeft(16, -6, 4, 0, 9, 'deep-l')
        + sparkle(100, 28, 1) + sparkle(18, 40, 0.8, 'ci-star2', 1.1) + sparkle(98, 84, 0.7, 'ci-star', 2);
    },
    /* carpet shampoo machine rolling over the rug, foam bubbling */
    carpet() {
      const machine = box(-2, -8, 0, 22, 16, 12, 'teal') + box(0, -6, 12, 18, 12, 10, 'white') + box(4, -3, 22, 10, 6, 3, 'teal')
        + '<path class="deep-l" d="M86 70l6-44" stroke-width="3.5" stroke-linecap="round"/><path class="deep-l" d="M86 28h12" stroke-width="3.5" stroke-linecap="round"/>'
        + '<circle class="deep-t" cx="56" cy="86" r="3.4"/><circle class="deep-t" cx="78" cy="86" r="3.4"/>';
      return shadow(46, 13)
        + onTop(0.5, -36, 30, -26, 22, 'ci-rug') + onTop(0.8, -30, 24, -20, 16, 'ci-rug2')
        + [[34, 80, 6, 0], [44, 84, 7, 0.4], [28, 88, 5, 0.8], [40, 92, 4, 1.2]].map(([x, y, r, d]) => g('a-foam', `<circle class="ci-foam" cx="${x}" cy="${y}" r="${r}"/>`, d)).join('')
        + g('a-roll', machine)
        + bubble(30, 66, 3, 0.5) + bubble(48, 70, 2.4, 1.7)
        + sparkle(26, 34, 1) + sparkle(104, 56, 0.8, 'ci-star2', 1.3);
    },
    /* scrub brush working back and forth over the tiles */
    grout() {
      let tiles = '';
      for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) tiles += onTop(0.5, -33 + i * 22, -13 + i * 22, -33 + j * 22, -13 + j * 22, (i + j) % 2 ? 'white-t' : 'white-r');
      const brush = box(-12, -4, 2, 30, 12, 7, 'teal') + onTop(9.2, -10, 16, -2, 6, 'teal-l') + box(-8, -1, 9, 20, 6, 3, 'sun')
        + '<path class="ci-bristle" d="M44 80l-2 4M50 83l-2 4M56 86l-2 4M62 89l-2 4"/>';
      return shadow(48, 14) + onTop(0.2, -35, 33, -35, 33, 'ci-grout') + tiles
        + g('a-scrub', brush)
        + bubble(30, 54, 5) + bubble(90, 48, 4, 0.9) + bubble(98, 64, 2.5, 1.8) + bubble(70, 60, 2.2, 2.4)
        + sparkle(24, 70, 0.9, 'ci-star', 0.4) + sparkle(100, 88, 1, 'ci-star2', 1.4);
    },
    /* squeegee wiping the glass, a fresh shine following it */
    windows() {
      return shadow(34, 10)
        + '<rect class="deep-l" x="26" y="18" width="62" height="76" rx="5"/>'
        + '<rect class="sky" x="32" y="24" width="23" height="31" rx="2"/><rect class="sky" x="59" y="24" width="23" height="31" rx="2"/>'
        + '<rect class="sky" x="32" y="59" width="23" height="29" rx="2"/><rect class="sky" x="59" y="59" width="23" height="29" rx="2"/>'
        + g('a-glint', '<path class="ci-shine" d="M36 50l14-22M40 52l12-20"/>')
        + g('a-glint', '<path class="ci-shine" d="M63 84l14-22M67 86l12-20"/>', 1.6)
        + '<rect class="deep-t" x="22" y="92" width="70" height="6" rx="2"/>'
        + g('a-wipe', '<path class="deep-l" d="M100 104L78 70" stroke-width="5" stroke-linecap="round"/>'
          + '<path class="teal-l" d="M62 74l26-16 3 5-26 16z"/><path class="teal-r" d="M65 79l26-16 1.4 3-26 16z"/>')
        + sparkle(46, 72, 1, 'ci-star', 0.8) + sparkle(100, 30, 0.9, 'ci-star2', 1.8);
    },
    /* gutter: leaves sway, water drips from the downspout into a rippling puddle */
    gutters() {
      return shadow(40, 11)
        + '<path class="deep-l" d="M10 30l100-8v10L10 40z"/>'
        + '<path class="white-l" d="M14 40h84v12a10 10 0 0 1-10 10H24a10 10 0 0 1-10-10z"/>'
        + '<path class="white-r" d="M14 40h84v5H14z"/>'
        + g('a-sway', '<path class="ci-leaf" d="M30 42c2-8 10-10 14-8-2 7-8 10-14 8z"/>')
        + g('a-sway', '<path class="ci-leaf2" d="M50 44c4-7 12-6 15-3-4 6-11 7-15 3z"/>', 0.7)
        + g('a-sway', '<path class="ci-leaf" d="M72 42c3-6 9-7 12-5-3 6-8 7-12 5z"/>', 1.4)
        + '<rect class="white-r" x="84" y="60" width="10" height="26"/>'
        + g('a-ripple', '<ellipse class="ci-water" cx="89" cy="104" rx="14" ry="3.6"/>')
        + g('a-fall', '<path class="ci-water" d="M89 86c0 4-3 6-3 8a3 3 0 0 0 6 0c0-2-3-4-3-8z"/>')
        + g('a-fall', '<path class="ci-water" d="M89 86c0 4-3 6-3 8a3 3 0 0 0 6 0c0-2-3-4-3-8z"/>', 0.7)
        + g('a-splash', '<circle class="ci-water" cx="80" cy="98" r="1.6"/><circle class="ci-water" cx="98" cy="96" r="1.8"/>')
        + sparkle(22, 82, 1) + sparkle(56, 20, 0.8, 'ci-star2', 1.2);
    },
    /* sofa with cushions that sink and spring back, foam bubbles rising */
    upholstery() {
      return shadow(46, 13)
        + box(-30, -14, 0, 56, 26, 12, 'teal')
        + box(-30, -20, 0, 56, 7, 30, 'teal')
        + box(-36, -20, 0, 7, 32, 20, 'teal') + box(26, -20, 0, 7, 32, 20, 'teal')
        + g('a-fluff', box(-28, -12, 12, 26, 22, 5, 'white')) + g('a-fluff', box(0, -12, 12, 25, 22, 5, 'white'), 0.6)
        + g('a-hop', box(-8, -12, 17, 10, 4, 10, 'sun'))
        + bubble(24, 46, 6) + bubble(98, 42, 4.5, 0.8) + bubble(30, 26, 3, 1.6) + bubble(104, 62, 3, 2.3)
        + sparkle(88, 18, 1, 'ci-star', 0.4) + sparkle(14, 76, 0.8, 'ci-star2', 1.4);
    },
    /* quilted mattress breathing out fresh air */
    mattress() {
      let quilt = '';
      for (let i = 0; i < 4; i += 1) for (let j = 0; j < 3; j += 1) {
        const [cx, cy] = pt(-26 + i * 16, -16 + j * 15, 15);
        quilt += `<circle class="teal-l" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="1.8"/>`;
      }
      return shadow(46, 14)
        + g('a-press', box(-34, -24, 0, 66, 46, 15, 'white') + quilt + onLeft(22, -34, 32, 4, 7, 'teal-l') + onRight(32, -24, 22, 4, 7, 'teal-r'))
        + g('a-air', '<path class="ci-wave" d="M20 34q5-5 10 0t10 0"/>') + g('a-air', '<path class="ci-wave" d="M80 26q5-5 10 0t10 0"/>', 1.3)
        + g('a-air', '<path class="ci-wave" d="M52 22q5-5 10 0t10 0"/>', 2.4)
        + sparkle(30, 18, 1.1) + sparkle(98, 44, 0.9, 'ci-star2', 1) + sparkle(104, 90, 0.8, 'ci-star', 2);
    },
    /* garbage bin whose lid pops open to show it's fresh inside */
    bins() {
      return shadow(32, 10)
        + box(-14, -12, 0, 28, 24, 40, 'teal')
        + onLeft(12, -10, 10, 8, 32, 'teal-r') + onLeft(12, -6, -3, 10, 30, 'teal-l') + onLeft(12, 3, 6, 10, 30, 'teal-l')
        + g('a-lid', box(-16, -14, 40, 32, 28, 5, 'deep') + box(-4, -4, 45, 8, 8, 3, 'deep'))
        + bubble(28, 44, 5) + bubble(94, 38, 4, 0.9) + bubble(100, 58, 2.6, 1.8)
        + sparkle(30, 22, 1.1) + sparkle(96, 82, 1, 'ci-star', 1.2) + sparkle(22, 76, 0.8, 'ci-star2', 2.2);
    },
    /* pressure washer: the machine hums and water jets onto the patio */
    pressure() {
      let pav = '';
      for (let i = 0; i < 2; i += 1) for (let j = 0; j < 3; j += 1) pav += onTop(0.4, 4 + i * 16, 18 + i * 16, -30 + j * 16, -16 + j * 16, (i + j) % 2 ? 'white-t' : 'white-r');
      return shadow(46, 13) + pav
        + g('a-hum', box(-34, -4, 3, 22, 16, 18, 'teal') + box(-32, -2, 21, 18, 12, 4, 'deep')
          + '<circle class="deep-r" cx="25" cy="69" r="4.5"/><circle class="deep-r" cx="41" cy="77" r="4.5"/>')
        + '<path class="ci-hose" d="M48 70c12-6 14 10 26 2"/>'
        + '<path class="deep-l" d="M74 72l14-14" stroke-width="4" stroke-linecap="round"/>'
        + '<path class="ci-spray a-jet" d="M90 56l8 18M90 56l14 12M90 56l4 20"/>'
        + g('a-splash', '<circle class="ci-water" cx="98" cy="80" r="2"/><circle class="ci-water" cx="106" cy="72" r="1.6"/><circle class="ci-water" cx="92" cy="82" r="1.4"/>')
        + sparkle(28, 34, 1) + sparkle(102, 38, 0.8, 'ci-star2', 1.1);
    },
    /* kettle grill: smoke curls up and the lid lifts a little */
    bbq() {
      return shadow(30, 9)
        + '<path class="deep-l" d="M42 76l-8 26M78 76l8 26M60 80v20" stroke-width="3" stroke-linecap="round"/>'
        + '<path class="teal-l" d="M30 60h60a30 22 0 0 1-60 0z"/><path class="teal-r" d="M64 60h26a30 22 0 0 1-26 21z"/>'
        + '<path class="deep-t" d="M28 58h64v4H28z"/>'
        + g('a-ember', '<path class="ci-grate" d="M34 58l4-6M44 58l4-6M54 58l4-6M64 58l4-6M74 58l4-6"/>')
        + g('a-lift', '<path class="teal-t" d="M32 50a28 22 0 0 1 56-4z" transform="rotate(-18 32 50)"/>'
          + '<rect class="deep-t" x="34" y="22" width="12" height="5" rx="2.5" transform="rotate(-18 40 24)"/>')
        + g('a-smoke', '<path class="ci-smoke" d="M66 46c-4-6 4-8 0-14"/>') + g('a-smoke', '<path class="ci-smoke" d="M76 44c-4-6 4-8 0-14"/>', 1.2)
        + '<circle class="deep-t" cx="34" cy="102" r="3.2"/><circle class="deep-t" cx="86" cy="102" r="3.2"/>'
        + sparkle(98, 30, 1) + sparkle(20, 40, 0.8, 'ci-star2', 1.3);
    },
  };

  /* ---------- room icons (24x24 line icons, shown on a tinted tile) ---------- */
  const ROOMS = {
    bed: '<path d="M3 18V8M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="1.6"/>',
    bath: '<path d="M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM6 12V6a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2"/><path d="M9 6h2"/>',
    halfbath: '<path d="M5 9h14v2a7 7 0 0 1-14 0zM9 17l-1 4h8l-1-4M17 9V5a2 2 0 0 1 2-2"/>',
    kitchen: '<rect x="3" y="7" width="18" height="12" rx="2"/><path d="M3 11h18M7 15h.01M12 15h.01M17 15h.01M8 7V4h8v3"/>',
    sofa: '<path d="M4 11V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v3"/><path d="M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5H2zM5 18v2M19 18v2"/>',
    extra: '<path d="M3 11l9-7 9 7M5 10v10h14V10"/><path d="M12 13v5M9.5 15.5h5"/>',
  };

  /* ---------- add-on icons (24x24 line icons) ---------- */
  const ADDONS = {
    microwave: '<rect x="2" y="5" width="20" height="14" rx="2"/><rect x="5" y="8" width="10" height="8" rx="1"/><path d="M18 8v.01M18 11v.01M18 14h.01"/>',
    fridge: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M5 10h14M8 6v2M8 13v3"/>',
    oven: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 8h18M7 5.5h.01M10 5.5h.01"/><rect x="7" y="11" width="10" height="7" rx="1"/>',
    cabinets: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M9.5 11v2M14.5 11v2"/>',
    balcony: '<path d="M3 12h18M3 21h18M5 12v9M9 12v9M13 12v9M17 12v9M21 12v9M7 12V5a5 5 0 0 1 10 0v7"/>',
    laundry: '<rect x="4" y="2" width="16" height="20" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M8 5.5h.01M11 5.5h3"/><path d="M9.5 13.5a3 3 0 0 0 5 0"/>',
    pet: '<circle cx="5.5" cy="10" r="2"/><circle cx="9" cy="5.5" r="2"/><circle cx="15" cy="5.5" r="2"/><circle cx="18.5" cy="10" r="2"/><path d="M12 11c-3 0-5.5 4-5.5 6.5 0 2 1.5 3 3 3 1 0 1.6-.5 2.5-.5s1.5.5 2.5.5c1.5 0 3-1 3-3C17.5 15 15 11 12 11z"/>',
    smoke: '<path d="M2 17h14v4H2zM19 17v4M22 17v4"/><path d="M15 13c0-2 2-2 2-4s-2-2-2-4M19 13c0-2 2-2 2-4s-2-2-2-4"/>',
  };

  /* ---------- UI line icons (24x24) ---------- */
  const UI = {
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    house: '<path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    chevronLeft: '<path d="M15 6l-6 6 6 6"/>',
    chevronRight: '<path d="M9 6l6 6-6 6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    person: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    card: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 16l-5-5-9 9"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    rebook: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    warn: '<path d="M12 3l10 18H2zM12 10v5M12 18h.01"/>',
  };

  const line = (paths, cls = '') => `<svg class="li${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths}</svg>`;

  /* Pause illustrations that are off-screen (saves battery on phones). */
  const observer = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => entries.forEach((e) => e.target.classList.toggle('is-off', !e.isIntersecting)), { rootMargin: '80px' })
    : null;
  function watch(scope) {
    if (!observer || !scope) return;
    scope.querySelectorAll('svg.ci:not([data-watched])').forEach((svg) => { svg.dataset.watched = '1'; observer.observe(svg); });
  }

  window.CleanseIcons = {
    service: (id) => wrap(SERVICES[id] ? id : 'regular', (SERVICES[id] || SERVICES.regular)()),
    room: (id) => line(ROOMS[id] || ROOMS.extra, `li-${ROOMS[id] ? id : 'extra'}`),
    addon: (id) => line(ADDONS[id] || UI.sparkle, `li-${id}`),
    ui: (name) => line(UI[name] || UI.info),
    watch,
    serviceIds: Object.keys(SERVICES),
  };
}());
