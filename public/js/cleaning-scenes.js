/* Cleanse Cleaning: animated SVG cleaning scenes for the estimator cards.
 *
 * window.CleanseScenes.render(kind, { mini }) returns an <svg> string.
 * kinds: mop (regular), sponge (deep), bucket (move in/out), bed (Airbnb),
 *        vacuum (office/carpet), brush (post-renovation).
 * All motion lives in css/estimator.css ("Animated cleaning scenes"). The SVG is
 * decorative (aria-hidden); the card's own text names the service.
 */
(function () {
  'use strict';

  let uid = 0;
  const STAR = 'M0-7L1.8-1.8 7 0 1.8 1.8 0 7-1.8 1.8-7 0-1.8-1.8Z';
  const DROP = 'M0-5.5C3-1.5 3.4 2.6 0 3.4-3.4 2.6-3-1.5 0-5.5Z';

  const defs = (u) => `<defs>
    <linearGradient id="${u}k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sc-sky1)"/><stop offset="1" style="stop-color:var(--sc-sky2)"/></linearGradient>
    <radialGradient id="${u}t" cx=".32" cy=".28" r=".85"><stop offset="0" stop-color="#9ff7f4"/><stop offset=".45" stop-color="#2fd4d9"/><stop offset="1" stop-color="#0a93a0"/></radialGradient>
    <radialGradient id="${u}d" cx=".32" cy=".25" r=".95"><stop offset="0" stop-color="#1d8499"/><stop offset="1" stop-color="#06384a"/></radialGradient>
    <linearGradient id="${u}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cdeff0"/></linearGradient>
    <radialGradient id="${u}h"><stop offset="0" stop-color="#9fb1b6" stop-opacity=".9"/><stop offset=".55" stop-color="#9fb1b6" stop-opacity=".35"/><stop offset="1" stop-color="#9fb1b6" stop-opacity="0"/></radialGradient>
    <radialGradient id="${u}g"><stop offset="0" stop-color="#fffbe6" stop-opacity=".95"/><stop offset="1" stop-color="#fffbe6" stop-opacity="0"/></radialGradient>
  </defs>`;

  /* A small face: two eyes that blink and a soft smile. `light` is for dark surfaces. */
  const face = (x, y, light) => `<g transform="translate(${x} ${y})" class="sc-face${light ? ' is-light' : ''}">
    <g class="sc-blink"><ellipse cx="-6.5" cy="0" rx="2.6" ry="3.2"/><ellipse cx="6.5" cy="0" rx="2.6" ry="3.2"/></g>
    <path d="M-3.4 5.4Q0 8.4 3.4 5.4"/></g>`;

  const spark = (x, y, s, tone, d, extra = '') => `<g transform="translate(${x} ${y}) scale(${s})"><path class="sc-spark ${tone} ${extra}" style="--d:${d}s" d="${STAR}"/></g>`;
  const shadow = (cx, cy, rx) => `<ellipse class="sc-shadow" cx="${cx}" cy="${cy}" rx="${rx}" ry="${Math.round(rx / 7)}"/>`;
  const highlight = (cx, cy, rx, ry) => `<ellipse class="sc-hl" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>`;

  /* ------------------------------------------------------------ the six scenes */
  const SCENES = {
    /* Regular cleaning: a mop gliding side to side, leaving a shine. */
    mop: {
      crop: '100 54 120 116',
      burst: [160, 112],
      back: () => `<ellipse class="sc-shine" cx="160" cy="158" rx="78" ry="5"/>`,
      hero: (u) => `<g class="sc-mop-move">
          ${shadow(160, 161, 36)}
          <g class="sc-mop-tilt">
            <g class="sc-fringe">${Array.from({ length: 8 }, (_, i) => `<rect x="${133 + i * 7}" y="134" width="6" height="${i % 2 ? 22 : 24}" rx="3" fill="${i % 3 === 1 ? '#bdeff1' : `url(#${u}w)`}"/>`).join('')}</g>
            <rect x="156" y="16" width="8" height="94" rx="4" fill="url(#${u}d)"/>
            <rect x="158" y="22" width="2" height="80" rx="1" class="sc-hl"/>
            <circle cx="160" cy="16" r="6" fill="url(#${u}t)"/>
            <rect x="149" y="104" width="22" height="12" rx="4" fill="url(#${u}d)"/>
            <rect x="130" y="111" width="60" height="31" rx="15.5" fill="url(#${u}t)"/>
            ${highlight(146, 118, 10, 3.6)}
            ${face(160, 126)}
          </g>
          ${[[136, 152, 0], [184, 150, 0.7], [150, 156, 1.4], [172, 154, 2.1]].map(([x, y, d], i) => `<g transform="translate(${x} ${y})"><path class="sc-drop${i > 1 ? ' sc-x' : ''}" style="--d:${d}s" d="${DROP}"/></g>`).join('')}
        </g>`,
      front: () => spark(84, 146, 0.9, 'gold', 0) + spark(238, 150, 1.1, 'teal', 1.2) + spark(214, 162, 0.7, 'gold', 2, 'sc-x') + spark(104, 164, 0.6, 'teal', 0.6, 'sc-x'),
    },

    /* Deep cleaning: a sponge scrubbing, with suds and rising bubbles. */
    sponge: {
      crop: '106 82 108 92',
      burst: [160, 122],
      back: () => '',
      hero: (u) => `${shadow(160, 157, 46)}
        <g class="sc-suds">${[[118, 152, 7], [129, 148, 9], [196, 149, 8], [207, 154, 6], [186, 155, 5], [140, 155, 5]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
        <g class="sc-scrub">
          <rect x="116" y="117" width="88" height="37" rx="14" fill="url(#${u}t)"/>
          ${[[130, 146, 2.2], [190, 128, 2.6], [184, 147, 1.8], [128, 128, 1.6], [198, 141, 1.5], [142, 150, 1.2]].map(([x, y, r]) => `<circle class="sc-pore" cx="${x}" cy="${y}" r="${r}"/>`).join('')}
          <rect x="116" y="99" width="88" height="25" rx="11" fill="url(#${u}d)"/>
          <path class="sc-scour" d="M128 104l7 7M142 103l9 9M158 103l9 9M174 103l9 9M190 104l7 7"/>
          ${highlight(138, 105, 12, 3)}
          ${face(160, 137)}
        </g>`,
      front: () => [[112, 128, 7, 0], [148, 120, 5, 0.9], [194, 124, 9, 1.7], [214, 132, 6, 2.6], [132, 132, 4, 3.3, 'sc-x'], [178, 116, 5, 2.2, 'sc-x']].map(([x, y, r, d, x2]) => `<g transform="translate(${x} ${y})"><g class="sc-bubble ${x2 || ''}" style="--d:${d}s"><circle r="${r}"/><circle class="sc-bubble-hl" cx="${-r * 0.35}" cy="${-r * 0.35}" r="${Math.max(1, r * 0.28)}"/></g></g>`).join('')
        + spark(96, 78, 1, 'gold', 0.4) + spark(232, 72, 0.8, 'teal', 1.5) + spark(226, 110, 0.6, 'gold', 2.4, 'sc-x'),
    },

    /* Move in / out: an assistant walking toward an open door with a bucket of supplies. */
    bucket: {
      crop: '114 62 112 108',
      burst: [158, 112],
      back: (u) => `<g class="sc-prop">
          <rect x="226" y="36" width="64" height="128" rx="7" class="sc-wall"/>
          <rect x="232" y="42" width="52" height="122" rx="3" class="sc-doorlight" fill="url(#${u}g)"/>
          <path d="M232 42L262 49V157L232 164Z" fill="url(#${u}w)" class="sc-edge"/>
          <circle cx="256" cy="104" r="2.6" fill="url(#${u}d)"/>
          <rect x="28" y="120" width="50" height="42" rx="4" class="sc-box"/><rect x="50" y="120" width="6" height="42" class="sc-tape"/>
          <rect x="36" y="90" width="36" height="30" rx="4" class="sc-box"/><rect x="51" y="90" width="5" height="30" class="sc-tape"/>
        </g>
        <path class="sc-dashes" d="M92 172H232"/>`,
      hero: (u) => `${shadow(156, 162, 32)}
        <g class="sc-walk">
          <g transform="translate(144 157)"><ellipse class="sc-foot f1" rx="9" ry="5" fill="url(#${u}d)"/></g>
          <g transform="translate(166 157)"><ellipse class="sc-foot f2" rx="9" ry="5" fill="url(#${u}d)"/></g>
          <rect x="130" y="70" width="52" height="88" rx="26" fill="url(#${u}t)"/>
          <rect x="130" y="84" width="52" height="7" class="sc-band"/>
          ${highlight(143, 104, 6, 12)}
          ${face(158, 104)}
          <g class="sc-bucket">
            <rect x="186" y="96" width="11" height="22" rx="3" fill="url(#${u}t)"/><rect x="187" y="89" width="11" height="7" rx="2" fill="url(#${u}d)"/>
            <rect x="200" y="92" width="5" height="26" rx="2.5" fill="url(#${u}d)"/><ellipse cx="202.5" cy="92" rx="5" ry="3.4" fill="#bdeff1"/>
            <path d="M181 113Q195 97 209 113" class="sc-handle"/>
            <path d="M177 114H213L208 151Q195 156 182 151Z" fill="url(#${u}w)" class="sc-edge"/>
            <path d="M179 124H211L210 131H180Z" class="sc-stripe"/>
          </g>
          <path d="M178 106Q188 100 195 104" class="sc-arm"/>
          <circle cx="195" cy="104" r="4.6" fill="url(#${u}t)"/>
        </g>`,
      front: () => spark(246, 58, 1, 'gold', 0) + spark(278, 136, 0.8, 'teal', 1) + spark(214, 50, 0.7, 'gold', 1.8) + spark(270, 80, 0.6, 'teal', 2.5, 'sc-x'),
    },

    /* Airbnb: a guest-ready bed. Pillows are fluffed and towels folded into place. */
    bed: {
      crop: '166 66 126 104',
      burst: [150, 112],
      back: () => `<g class="sc-prop"><rect x="110" y="24" width="64" height="40" rx="5" class="sc-wall"/><path d="M118 56L134 40 146 50 154 44 166 56Z" class="sc-art"/><circle cx="158" cy="34" r="4" class="sc-art-sun"/></g>`,
      hero: (u) => `${shadow(146, 162, 104)}
        <rect x="58" y="144" width="8" height="16" rx="2" fill="url(#${u}d)"/><rect x="222" y="144" width="8" height="16" rx="2" fill="url(#${u}d)"/>
        <rect x="46" y="66" width="20" height="94" rx="9" fill="url(#${u}d)"/>
        <rect x="56" y="134" width="176" height="15" rx="6" fill="url(#${u}d)"/>
        <rect x="60" y="112" width="168" height="26" rx="10" fill="url(#${u}w)" class="sc-edge"/>
        <rect x="104" y="105" width="126" height="36" rx="12" fill="url(#${u}t)"/>
        <rect x="104" y="105" width="20" height="36" rx="10" class="sc-fold"/>
        <g class="sc-pillow p1"><rect x="66" y="92" width="42" height="21" rx="10.5" fill="url(#${u}w)" class="sc-edge"/></g>
        <g class="sc-pillow p2"><rect x="74" y="98" width="30" height="16" rx="8" fill="#9ff7f4" class="sc-edge"/></g>
        <rect x="222" y="100" width="12" height="60" rx="6" fill="url(#${u}d)"/>
        <rect x="176" y="95" width="42" height="10" rx="5" fill="url(#${u}w)" class="sc-edge"/>
        <rect x="178" y="86" width="38" height="9" rx="4.5" fill="#bdeff1" class="sc-edge"/>
        <g class="sc-towel"><rect x="181" y="77" width="32" height="9" rx="4.5" fill="url(#${u}w)" class="sc-edge"/><rect x="181" y="80" width="32" height="2" class="sc-stripe"/></g>
        <g class="sc-helper">
          ${shadow(262, 162, 22)}
          <rect x="244" y="96" width="38" height="64" rx="19" fill="url(#${u}t)"/>
          <rect x="244" y="106" width="38" height="5.5" class="sc-band"/>
          ${highlight(253, 122, 4, 9)}
          ${face(259, 124)}
          <g class="sc-reach"><path d="M246 128Q232 112 219 92" class="sc-arm"/><circle cx="219" cy="92" r="4.4" fill="url(#${u}t)"/></g>
        </g>`,
      front: () => spark(88, 72, 0.9, 'gold', 0) + spark(204, 60, 1, 'teal', 1.1) + spark(142, 84, 0.7, 'gold', 2) + spark(300, 84, 0.6, 'teal', 2.6, 'sc-x'),
    },

    /* Office / commercial: a robot vacuum tidying the floor under a desk. */
    vacuum: {
      crop: '104 110 112 60',
      burst: [160, 140],
      back: () => `<g class="sc-prop">
          <rect x="196" y="84" width="98" height="8" rx="3" class="sc-furn"/>
          <rect x="202" y="92" width="6" height="68" rx="2" class="sc-furn"/><rect x="282" y="92" width="6" height="68" rx="2" class="sc-furn"/>
          <rect x="222" y="44" width="50" height="32" rx="4" class="sc-furn"/><rect x="226" y="48" width="42" height="24" rx="2" class="sc-screen"/>
          <rect x="244" y="76" width="6" height="8" class="sc-furn"/>
          <ellipse cx="56" cy="114" rx="7" ry="15" transform="rotate(-24 56 114)" class="sc-leaf"/><ellipse cx="72" cy="112" rx="7" ry="17" transform="rotate(18 72 112)" class="sc-leaf"/><ellipse cx="64" cy="102" rx="6" ry="17" class="sc-leaf"/>
          <rect x="50" y="126" width="28" height="34" rx="5" class="sc-box"/>
        </g>
        ${[[118, 158, 0.7], [146, 162, 1.15], [178, 157, 1.56], [204, 161, 2.0]].map(([x, y, d]) => `<g transform="translate(${x} ${y})"><circle class="sc-dust" style="--d:${d}s" r="2.6"/><path class="sc-spark teal sc-pop" style="--d:${d}s" transform="scale(.7)" d="${STAR}"/></g>`).join('')}`,
      hero: (u) => `<g class="sc-vac-move">
          ${shadow(160, 158, 46)}
          <g class="sc-vac-wobble">
            <g transform="translate(124 152)"><g class="sc-spin"><path d="M-8 0H8M0-3V3M-6-2.4L6 2.4M-6 2.4L6-2.4" class="sc-bristle"/></g></g>
            <g transform="translate(196 152)"><g class="sc-spin r"><path d="M-8 0H8M0-3V3M-6-2.4L6 2.4M-6 2.4L6-2.4" class="sc-bristle"/></g></g>
            <path d="M120 137v9a40 13 0 0 0 80 0v-9Z" fill="url(#${u}d)"/>
            <ellipse cx="160" cy="137" rx="40" ry="13" fill="url(#${u}t)"/>
            <ellipse cx="160" cy="137" rx="40" ry="13" class="sc-led"/>
            ${highlight(146, 133, 15, 3.6)}
            <ellipse cx="166" cy="135" rx="11" ry="4" class="sc-btn"/><ellipse cx="166" cy="135" rx="4.5" ry="1.6" class="sc-btn-dot"/>
            ${face(160, 146, true)}
          </g>
        </g>`,
      front: () => spark(108, 112, 0.8, 'gold', 0.3, 'sc-x') + spark(220, 120, 0.7, 'teal', 1.4, 'sc-x'),
    },

    /* Post-renovation: a dust brush sweeping. Floating dust turns into sparkles. */
    brush: {
      crop: '104 36 112 126',
      burst: [160, 116],
      back: (u) => `<g class="sc-prop">
          <path d="M240 34L222 162M270 34L288 162" class="sc-ladder"/><path d="M236 62H273M232 92H278M228 122H282M224 150H286" class="sc-ladder r"/>
          <rect x="38" y="126" width="36" height="34" rx="4" fill="url(#${u}w)" class="sc-edge"/><ellipse cx="56" cy="126" rx="18" ry="4" class="sc-lid"/>
          <path d="M44 128v9a3 3 0 0 0 6 0v-9" class="sc-stripe"/>
        </g>
        <ellipse class="sc-haze" cx="160" cy="84" rx="130" ry="70" fill="url(#${u}h)"/>`,
      hero: (u) => `${shadow(160, 160, 42)}
        <g class="sc-puff l"><circle cx="118" cy="155" r="6"/><circle cx="110" cy="152" r="4"/></g>
        <g class="sc-puff r"><circle cx="202" cy="155" r="6"/><circle cx="210" cy="152" r="4"/></g>
        <g class="sc-sweep">
          <rect x="153" y="36" width="14" height="66" rx="7" fill="url(#${u}d)"/>
          <circle cx="160" cy="47" r="3" class="sc-hole"/>
          <rect x="146" y="95" width="28" height="9" rx="3" fill="#9ff7f4"/>
          <rect x="124" y="100" width="72" height="32" rx="14" fill="url(#${u}t)"/>
          ${highlight(141, 108, 10, 3.4)}
          ${face(160, 116)}
          <rect x="120" y="128" width="80" height="27" rx="6" fill="url(#${u}w)" class="sc-edge"/>
          <path d="M129 133v17M137 133v17M145 133v17M153 133v17M161 133v17M169 133v17M177 133v17M185 133v17M193 133v17" class="sc-bristle"/>
        </g>`,
      front: () => [[96, 72, 0], [120, 42, 0.6], [210, 50, 1.2], [234, 96, 1.8], [84, 112, 2.4], [216, 132, 3.0], [184, 28, 3.5, 'sc-x'], [70, 54, 1.5, 'sc-x']].map(([x, y, d, x2]) => `<g transform="translate(${x} ${y})" class="${x2 || ''}"><circle class="sc-mote" style="--d:${d}s" r="3.2"/><path class="sc-spark gold sc-turn" style="--d:${d}s" d="${STAR}"/></g>`).join(''),
    },
  };

  function render(kind, opts = {}) {
    const scene = SCENES[kind] || SCENES.mop;
    const name = SCENES[kind] ? kind : 'mop';
    const mini = Boolean(opts.mini);
    const u = `sc${(uid += 1)}`;
    const [bx, by] = scene.burst;
    const rays = Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4;
      const c = Math.cos(a), s = Math.sin(a);
      return `M${(c * 30).toFixed(1)} ${(s * 30).toFixed(1)}L${(c * 40).toFixed(1)} ${(s * 40).toFixed(1)}`;
    }).join('');
    return `<svg class="sc sc--${name}${mini ? ' sc-mini' : ''}" viewBox="${mini ? scene.crop : '0 0 320 200'}" preserveAspectRatio="xMidYMid ${mini ? 'meet' : 'slice'}" aria-hidden="true" focusable="false">${defs(u)}
      ${mini ? '' : `<rect width="320" height="200" fill="url(#${u}k)"/><circle class="sc-orb" cx="44" cy="40" r="34"/><circle class="sc-orb o2" cx="282" cy="30" r="22"/>`}
      <ellipse class="sc-floor" cx="160" cy="168" rx="${mini ? 100 : 136}" ry="${mini ? 14 : 20}"/>
      ${mini ? '' : scene.back(u)}
      <g class="sc-hover"><g class="sc-hero">${scene.hero(u)}</g></g>
      ${scene.front(u)}
      <g transform="translate(${bx} ${by})" class="sc-burst"><circle class="sc-ring" r="30"/><path class="sc-rays" d="${rays}"/></g>
    </svg>`;
  }

  window.CleanseScenes = { render, kinds: Object.keys(SCENES) };
}());
