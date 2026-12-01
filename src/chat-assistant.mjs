/* Cleanse chat assistant. Answers /api/chat (src/server.js) with instant estimates; developed in labs/app-showcase/chat-lab, live since 2026-11-26.
 *
 * Every price comes from the booking app itself: public/js/pricing-engine.js -> quoteWizard() with config/pricing.json
 * (read on every request, so a pricing edit shows in the chat at once). Nothing here has its own prices.
 *
 * The conversation is stateless on the server: the reply carries a small `state` object, the page sends it back with
 * the next message, and it is checked and cleaned here before use. The page also gets `chips` (tap-to-answer replies),
 * an `estimate` (the breakdown card) and `book` (what the "Book this clean" button fills into the booking app).
 *
 * The reply text alone still reads as a full answer, so the original page (which only shows `reply`) keeps working.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export function createAssistant(root) {
  const engine = require(path.join(root, 'public', 'js', 'pricing-engine.js'));
  const area = require(path.join(root, 'public', 'js', 'service-area.js'));
  const configPath = path.join(root, 'config', 'pricing.json');
  const loadConfig = () => JSON.parse(fs.readFileSync(configPath, 'utf8'));

  /* ------------------------------------------------------------------ words */
  const WORDS = { zero: 0, no: 0, none: 0, a: 1, an: 1, one: 1, single: 1, two: 2, couple: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  const N = String.raw`(\d+(?:\.\d+)?|zero|no|none|a|an|one|single|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)`;
  const num = (s) => (/^\d/.test(s) ? Number(s) : WORDS[String(s).toLowerCase()]);
  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  // engine service id -> booking package id (book.html?service=…)
  const PACKAGE_OF = { standard: 'regular', deep: 'deep', move: 'move', renovation: 'construction', rental: 'airbnb', office: 'commercial', carpet: 'carpet' };
  const SERVICE_WORDS = [
    // order matters: the first match wins (a "move-out deep clean" is a move clean)
    ['renovation', /\b(post[\s-]*(construction|renovation|reno)|after (the )?(construction|renovation|reno|build)|construction (clean|dust)|renovation|reno\b|drywall dust)/],
    ['move', /\b(move[\s-]*(in|out)|moving (in|out|clean)|move clean|end[\s-]of[\s-](lease|tenancy)|vacant (home|unit|condo|apartment|house))/],
    ['rental', /\b(air\s*bnb|short[\s-]*term|vrbo|turn[\s-]*over|guest[\s-]*ready|between guests|rental property)/],
    ['deep', /\b(deep|spring[\s-]*clean|top[\s-]*to[\s-]*bottom|thorough)/],
    ['standard', /\b(regular|standard|basic|maintenance|routine|general clean|normal clean|recurring)/],
    ['office', /\b(commercial|business|retail|salon|clinic|restaurant|warehouse|workplace|store|shop\b|(?<!home\s)office(?!\s*(room|space at home)))/],
    ['carpet', /\b(carpets?|rugs?|shampoo)/],
  ];
  const SPECIALTY_WORDS = [
    ['grout', /\bgrout/], ['windows', /\b(exterior|outside|outdoor)\s+windows?|window washing/], ['gutters', /\bgutters?/],
    ['upholstery', /\b(upholster\w*|sofas?|couch(es)?|sectionals?|armchairs?)/], ['mattress', /\bmattress(es)?/],
    ['bins', /\b(garbage|trash|recycling|green)\s*(bins?|cans?)|\bbins?\b/], ['pressure', /\b(pressure|power)[\s-]*wash\w*|driveway|walkway/],
    ['bbq', /\b(bbq|barbe?cue|grill)/],
  ];
  const ADDON_WORDS = {
    microwave: /\bmicrowaves?/,
    fridge: /\b(fridges?|refrigerators?|freezers?)/,
    oven: /\b(ovens?|stoves?)/,
    cabinets: /\b(cabinets?|cupboards?)/,
    balcony: /\b(balcon(y|ies)|terrace)/,
    laundry: /\blaundry(?!\s*room)|\bwash(,)? dry/,
    pethair: /\b(pet|dog|cat)\s*hair|shedding|heavy pet/,
    smoke: /\b(smok\w*|nicotine|cigarette)/,
  };
  const NAMED_ROOMS = [
    ['dining room', /\bdining\s*(room|area)s?/], ['den', /\bdens?\b/], ['home office', /\b(home office|study)\b/],
    ['basement', /\bbasements?/], ['family room', /\bfamily\s*rooms?/], ['rec room', /\b(rec|recreation|games?|media)\s*rooms?/],
    ['playroom', /\bplay\s*rooms?/], ['sunroom', /\bsun\s*rooms?/], ['laundry room', /\blaundry\s*rooms?/], ['mudroom', /\bmud\s*rooms?/],
    ['home gym', /\bhome gym/], ['loft', /\blofts?\b/], ['hallway', /\b(hallways?|corridors?)/], ['stairs', /\b(stairs|staircases?|stairways?)/],
  ];
  const NEG = String.raw`\b(no|without|remove|drop|skip|minus|take (?:off|out)|exclude|delete|cancel|don'?t (?:need|want)|not)\b[^.,;!?]{0,22}?`;

  /* ------------------------------------------------------------------ state */
  const blank = () => ({ v: 1, topic: null, asking: null, service: null, team: [], rooms: {}, named: {}, addOns: {}, addOnsDone: false, place: null });
  function clean(raw, cfg) {
    const st = blank();
    if (!raw || typeof raw !== 'object' || raw.v !== 1) return st;
    const W = cfg.wizard;
    if (raw.topic === 'quote') st.topic = 'quote';
    if (typeof raw.asking === 'string' && /^(service|size|beds|baths|extras|cabinets|smoke)$/.test(raw.asking)) st.asking = raw.asking;
    if (engine.isFormulaService(cfg, raw.service)) st.service = raw.service;
    const teamIds = new Set([...W.specialty.map((s) => s.id), 'office', 'carpet']);
    if (Array.isArray(raw.team)) st.team = [...new Set(raw.team.filter((id) => teamIds.has(id)))].slice(0, 8);
    for (const r of W.rooms) {
      const n = raw.rooms?.[r.id];
      if (Number.isInteger(n) && n >= 0 && n <= 99) st.rooms[r.id] = n;
    }
    for (const [name] of NAMED_ROOMS) { const n = raw.named?.[name]; if (Number.isInteger(n) && n > 0 && n <= 10) st.named[name] = n; }
    for (const a of W.addOns) {
      const q = raw.addOns?.[a.id];
      if (q === null && (a.unit)) st.addOns[a.id] = null; // quantity still to ask
      else if (Number.isInteger(q) && q >= 1 && q <= (a.maxQty || 1)) st.addOns[a.id] = q;
    }
    st.addOnsDone = raw.addOnsDone === true;
    if (raw.place && typeof raw.place === 'object' && typeof raw.place.name === 'string') {
      st.place = { name: raw.place.name.slice(0, 60), area: String(raw.place.area || '').slice(0, 60), status: ['in', 'out', 'unknown'].includes(raw.place.status) ? raw.place.status : 'unknown' };
    }
    return st;
  }

  /* ------------------------------------------------------------------ reading a message */
  function readRooms(t, asking) {
    const out = {};
    let s = ` ${t} `;
    // "2.5 baths" = 2 full + 1 half
    const frac = s.match(new RegExp(`\\b(\\d+)\\.5\\s*-?\\s*(?:bath(?:room)?s?|washrooms?|ba)\\b`));
    if (frac) { out.bathrooms = Number(frac[1]); out.halfBaths = 1; s = s.replace(frac[0], ' '); }
    const half = s.match(new RegExp(`\\b${N}\\s*-?\\s*(?:half[\\s-]*(?:bath(?:room)?s?|washrooms?)|powder[\\s-]*rooms?)`));
    if (half) { out.halfBaths = num(half[1]); s = s.replace(half[0], ' '); }
    else if (/\b(half[\s-]*bath|powder[\s-]*room)/.test(s) && !new RegExp(`${NEG}(half|powder)`).test(s)) { out.halfBaths = out.halfBaths ?? 1; s = s.replace(/\b(half[\s-]*bath\w*|powder[\s-]*rooms?)/, ' '); }
    if (new RegExp(`${NEG}(half[\\s-]*bath|powder)`).test(t)) out.halfBaths = 0;
    const beds = s.match(new RegExp(`\\b${N}\\s*-?\\s*(?:bed(?:room)?s?|br|bdr?m?s?|bd)\\b`));
    if (beds) out.bedrooms = num(beds[1]);
    else if (/\b(studio|bachelor)\b/.test(s) && !/\bstudios?\s+(space|business)/.test(s)) out.bedrooms = 0;
    const baths = s.match(new RegExp(`\\b${N}\\s*-?\\s*(?:full\\s+)?(?:bath(?:room)?s?|washrooms?|ba|bth|restrooms?)\\b`));
    if (baths) out.bathrooms = num(baths[1]);
    const kit = s.match(new RegExp(`\\b${N}\\s*kitchens?\\b`)); if (kit) out.kitchens = num(kit[1]);
    const liv = s.match(new RegExp(`\\b${N}\\s*(?:living\\s*(?:rooms?|areas?)|lounges?)\\b`)); if (liv) out.livingRooms = num(liv[1]);
    const oth = s.match(new RegExp(`\\b${N}\\s*(?:other|extra|additional|more)\\s*(?:rooms?|areas?|spaces?)\\b`)); if (oth) out.otherRooms = num(oth[1]);
    // "2+1" / "2 + den" (a Toronto condo listing: 2 bedrooms and a den)
    const plus = s.match(/\b(\d)\s*\+\s*(1|den)\b/);
    if (plus && out.bedrooms === undefined) { out.bedrooms = Number(plus[1]); out.den = true; }
    // answers to a direct question: "3 and 2", "3/2", "3x2", "2"
    if (asking === 'size' && out.bedrooms === undefined && out.bathrooms === undefined) {
      const pair = t.match(new RegExp(`^\\s*${N}\\s*(?:and|&|/|x|,|\\s)\\s*${N}\\s*$`));
      if (pair) { out.bedrooms = num(pair[1]); out.bathrooms = num(pair[2]); }
    }
    const lone = t.match(new RegExp(`^\\s*(?:just\\s+|only\\s+)?${N}\\s*\\.?\\s*$`));
    if (lone) {
      if (asking === 'beds' || (asking === 'size' && out.bedrooms === undefined)) out.bedrooms = num(lone[1]);
      else if (asking === 'baths') out.bathrooms = num(lone[1]);
    }
    return out;
  }
  function readNamed(t) {
    const add = {}, remove = [];
    for (const [name, re] of NAMED_ROOMS) {
      const m = t.match(re);
      if (!m) continue;
      if (new RegExp(`${NEG}(?:${re.source.replace(/^\\b/, '')})`).test(t)) { remove.push(name); continue; }
      const count = t.match(new RegExp(`\\b${N}\\s*(?:${re.source.replace(/^\\b/, '')})`));
      add[name] = count ? Math.max(1, num(count[1]) || 1) : 1;
    }
    return { add, remove };
  }
  function readService(t) {
    for (const [id, re] of SERVICE_WORDS) if (re.test(t)) return id;
    return null;
  }
  function readSpecialty(t) { return SPECIALTY_WORDS.filter(([, re]) => re.test(t)).map(([id]) => id); }
  function readAddOns(t, asking) {
    const set = {}, remove = [];
    for (const [id, re] of Object.entries(ADDON_WORDS)) {
      if (!re.test(t)) continue;
      if (new RegExp(`${NEG}(?:the\\s+|inside\\s+|clean(?:ing)?\\s+)*(?:${re.source.replace(/^\\b/, '')})`).test(t)) { remove.push(id); continue; }
      if (id === 'cabinets') {
        const q = t.match(new RegExp(`\\b${N}\\s*(?:kitchen\\s+|bathroom\\s+)?(?:cabinets?|cupboards?)`));
        set[id] = q ? num(q[1]) : null;
      } else if (id === 'smoke') {
        const q = t.match(new RegExp(`\\b${N}\\s*(?:smok\\w*\\s+)?rooms?\\b`));
        set[id] = q && /smok|nicotine|cigarette/.test(t) ? num(q[1]) : null;
      } else set[id] = 1;
    }
    const none = /\b(no|without|skip|zero)\s+(add[\s-]*ons?|extras?)\b|^(no|nope|nah|none|nothing|no thanks?|that'?s (it|all|everything)|all good|i'?m good|skip|nothing else|just that|looks (good|right)|correct|n)\b/.test(t.trim());
    if (asking === 'cabinets' || asking === 'smoke') {
      const q = t.match(new RegExp(`^\\s*${N}\\b`));
      if (q) set[asking] = num(q[1]);
    }
    return { set, remove, none };
  }
  function findPlace(cfg, text, loose) {
    const SA = cfg.wizard.serviceArea;
    const pc = text.match(/\b([ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z])[\s-]?(\d[ABCEGHJ-NPRSTV-Z]\d)?\b/i);
    if (pc && /\d/.test(pc[0])) {
      const postal = area.normalizePostal(pc[0]);
      const s = area.areaStatus(SA, { postal });
      return { name: postal, area: s.area, status: s.status };
    }
    const words = fold(text).replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
    for (let size = 3; size >= 1; size--) {
      for (let i = 0; i + size <= words.length; i++) {
        const phrase = words.slice(i, i + size).join(' ');
        if (phrase.length < 3) continue;
        const m = area.matchPlace(SA, phrase);
        const hit = m && (loose || fold(m.name).replace(/[^a-z0-9' ]+/g, ' ').trim() === phrase) ? m : null;
        if (hit) return { name: hit.name, area: hit.area, status: 'in' };
      }
    }
    if (loose) {
      const m = text.match(/\b(?:serve|service|cover|covered|clean|come to|go to|travel to|work in|available in|in)\s+([A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+){0,2})/);
      if (m && !/^(the|my|a|your|toronto)$/i.test(m[1])) return { name: m[1].trim(), area: '', status: 'out' };
    }
    return null;
  }

  /* ------------------------------------------------------------------ helpers for replies */
  const money = (c) => engine.formatMoney(c, { exact: true });
  const hrs = (h) => { const t = Math.round(h * 60), H = Math.floor(t / 60), M = t % 60; return !H ? `${M} min` : M ? `${H} hr ${M} min` : `${H} hr`; };
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const an = (w) => `${/^[aeiou]/i.test(w) ? 'an' : 'a'} ${w}`;
  const SAY = { standard: 'regular clean', deep: 'deep clean', move: 'move-in / move-out clean', renovation: 'post-construction clean', rental: 'Airbnb turnover clean' };
  const pkg = (cfg, engineId) => cfg.wizard.packages.find((p) => p.engine === engineId);
  const teamTitle = (cfg, id) => (cfg.wizard.specialty.find((s) => s.id === id) || pkg(cfg, id))?.title || id;
  const listJoin = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
  function contact(cfg) { return { phone: cfg.wizard.serviceArea.phone || '(416) 736-9716', email: 'admin@cleansecleaning.ca' }; }

  function roomsFor(cfg, st) {
    const rooms = {};
    for (const r of cfg.wizard.rooms) rooms[r.id] = st.rooms[r.id] ?? r.default;
    const namedTotal = Object.values(st.named).reduce((a, b) => a + b, 0);
    if (st.rooms.otherRooms === undefined) rooms.otherRooms = namedTotal;
    return rooms;
  }
  function limitsProblem(cfg, rooms) {
    for (const r of cfg.wizard.rooms) {
      if (rooms[r.id] > r.max) return { r, over: true };
      if (rooms[r.id] < r.min) return { r, over: false };
    }
    return null;
  }
  function roomSummary(cfg, st, rooms) {
    const parts = [rooms.bedrooms === 0 ? 'Studio' : plural(rooms.bedrooms, 'bedroom'), plural(rooms.bathrooms, 'bathroom')];
    if (rooms.halfBaths) parts.push(plural(rooms.halfBaths, 'half bath'));
    parts.push(plural(rooms.kitchens, 'kitchen'), plural(rooms.livingRooms, 'living room'));
    if (rooms.otherRooms) {
      const names = Object.entries(st.named).map(([n, c]) => (c > 1 ? `${c} × ${n}` : n));
      parts.push(names.length && st.rooms.otherRooms === undefined ? listJoin(names) : plural(rooms.otherRooms, 'other room'));
    }
    return parts;
  }

  const SERVICE_CHIPS = ['Regular clean', 'Deep clean', 'Move-in / move-out', 'Airbnb turnover', 'Post-construction', 'Commercial / office', 'Carpet shampoo'];
  const SIZE_CHIPS = ['Studio, 1 bath', '1 bed, 1 bath', '2 bed, 1 bath', '2 bed, 2 bath', '3 bed, 2 bath', '4 bed, 3 bath'];
  const START_CHIPS = ['Get an instant estimate', 'Services we offer', 'What’s included in each clean?', 'Areas you serve', 'Deposit & payment', 'Talk to our team'];

  const chipName = (a) => a.title.replace(/^Regular /, '').replace(/^Nicotine\/Smoke Residue$/, 'Smoke residue');
  function addOnChips(cfg, st, prefix = '') {
    // the price rides on the chip ("Inside Oven · $41.00"); the parser only reads the add-on's name
    return cfg.wizard.addOns.filter((a) => st.addOns[a.id] === undefined)
      .map((a) => `${prefix}${chipName(a)}${prefix ? '' : ` · ${money(engine.addOnUnitCents(cfg, a.id))}${a.unit ? `/${a.unit}` : ''}`}`);
  }
  function addOnPrices(cfg) {
    return cfg.wizard.addOns.map((a) => `${a.title.replace(/^Regular /, '')}: ${money(engine.addOnUnitCents(cfg, a.id))}${a.unit ? ` per ${a.unit}` : ''}`);
  }

  /* ------------------------------------------------------------------ the estimate */
  function estimate(cfg, st) {
    const rooms = roomsFor(cfg, st);
    const addOns = Object.entries(st.addOns).filter(([, q]) => Number.isInteger(q)).map(([id, qty]) => ({ id, qty }));
    const q = engine.quoteWizard(cfg, { service: st.service, rooms, addOns });
    const p = pkg(cfg, st.service);
    const f = cfg.wizard.formula;
    const roomMath = q.rooms.map((r) => `${r.count} ${r.label.toLowerCase()} × ${r.hoursEach} h`).join(' + ');
    const lines = [{ label: p.title, detail: `${+q.baseHours.toFixed(3)} hr × ${money(q.rate * 100)}/hr`, amount: money(q.laborCents) }];
    for (const a of q.addOns) lines.push({ label: `${a.label}${a.unit ? ` × ${a.qty}` : ''}`, detail: '', amount: money(a.cents) });
    const due = Math.max(0, q.total - q.deposit);
    const cancelH = cfg.wizard.payments?.cancellationHours ?? 24;
    const notes = [
      `Every room is counted: ${roomMath} = ${+q.roomHours.toFixed(3)} h${q.multiplier !== 1 ? `, × ${q.multiplier} for ${an(SAY[st.service])}` : ''}, at ${money(f.hourlyRate * 100)}/hour.`,
      `The ${money(q.deposit)} deposit is part of the price, not extra. It is non-refundable if the booking is cancelled less than ${cancelH} hours before the clean.`,
    ];
    const pendingQty = Object.entries(st.addOns).filter(([, v]) => v === null).map(([id]) => cfg.wizard.addOns.find((a) => a.id === id)?.title);
    if (st.team.length) notes.push(`${listJoin(st.team.map((id) => teamTitle(cfg, id)))} ${st.team.length > 1 ? 'are' : 'is'} quoted by our team and added to the same booking; the deposit does not change.`);
    if (pendingQty.length) notes.push(`${listJoin(pendingQty)} not priced yet: tell me how many.`);
    const card = {
      title: `${p.title} estimate`,
      summary: roomSummary(cfg, st, rooms).join(' · '),
      lines,
      subtotal: money(q.subtotal),
      tax: { label: `${q.taxLabel} (${Math.round(q.taxRate * 100)}%)`, amount: money(q.tax) },
      total: `${money(q.total)} CAD`,
      hours: hrs(q.hours),
      deposit: money(q.deposit),
      due: money(due),
      notes,
      place: st.place,
    };
    const book = {
      serviceId: p.id,
      rooms,
      addOns: Object.fromEntries(addOns.map((a) => [a.id, a.qty])),
      extras: st.team.filter((id) => id !== 'office'),
    };
    const text = [
      `Here’s your estimate for ${an(SAY[st.service])} (${card.summary.toLowerCase()}):`,
      ...lines.map((l) => `• ${l.label}${l.detail ? ` (${l.detail})` : ''}: ${l.amount}`),
      `Subtotal ${card.subtotal} + ${card.tax.label} ${card.tax.amount}`,
      `Estimated total: ${card.total}, about ${card.hours} of cleaning.`,
      `${card.deposit} deposit when you book, then about ${card.due} after the clean.`,
    ].join('\n');
    return { q, card, book, text };
  }

  /* ------------------------------------------------------------------ fixed answers (all from pricing.json) */
  /* Answers are laid out for reading: a "**Heading**" line, "• " bullet lines and "1. " numbered lines are drawn as
     headings and lists by the page (plain text everywhere else still reads fine). */
  const bullets = (items) => items.map((i) => `• ${i}`).join('\n');
  const REGIONS = [
    ['Toronto', ['Toronto', 'North York', 'Scarborough', 'Etobicoke', 'East York', 'York']],
    ['Peel', ['Mississauga', 'Brampton']],
    ['Halton & Hamilton', ['Oakville', 'Burlington', 'Milton', 'Hamilton']],
    ['York Region', ['Vaughan', 'Richmond Hill', 'Markham', 'Newmarket']],
    ['Durham', ['Pickering', 'Ajax', 'Whitby', 'Oshawa']],
    ['Simcoe', ['Barrie', 'Innisfil']],
  ];
  function areaList(cfg) {
    const areas = cfg.wizard.serviceArea.areas;
    const seen = new Set();
    const groups = REGIONS.map(([name, list]) => [name, list.filter((a) => areas.includes(a))]).filter(([, l]) => l.length);
    groups.forEach(([, l]) => l.forEach((a) => seen.add(a)));
    const rest = areas.filter((a) => !seen.has(a));
    if (rest.length) groups.push(['Other', rest]);
    return groups.map(([name, l]) => `**${name}**\n${bullets(l)}`).join('\n\n');
  }
  function answerIncluded(cfg, t, st) {
    const named = readService(t);
    const svc = named || (!readSpecialty(t).length && !/\b(windows?|baseboards?|each|every|all)\b/.test(t) ? st?.service : null);
    if (svc) {
      const p = pkg(cfg, svc);
      const priced = engine.isFormulaService(cfg, svc);
      return `**${p.title}**\n${p.description}\n\n**Included**\n${bullets(p.included)}${priced ? '' : '\n\nThis one is priced by our team for your space.'}`;
    }
    const spec = readSpecialty(t)[0];
    if (spec) { const s = cfg.wizard.specialty.find((x) => x.id === spec); return `**${s.title}**\n${s.description}\n\n• Quoted by our team\n• Can be added to any booking`; }
    if (/\bwindows?\b/.test(t)) return '**Windows**\n• Interior windows: included in Move-In / Move-Out\n• Windows, sills and frames: included in Post-Construction\n• Exterior windows: a specialty service our team quotes (can be added to any booking)';
    if (/\bbaseboards?\b/.test(t)) return '**Baseboards**\n• Included in the Deep Clean\n• Included in Move-In / Move-Out (it has Deep coverage)\n• Not part of a Regular Clean, which covers accessible surfaces and floors';
    const W = cfg.wizard;
    const main = W.packages.filter((p) => engine.isFormulaService(cfg, p.engine)).map((p) => `**${p.title}**\n${bullets(p.included)}`);
    return `Here’s what each clean covers:\n\n${main.join('\n\n')}\n\n**Good to know**\n• Appliance and cabinet interiors are add-ons on every clean\n• Commercial and carpet cleaning are priced by our team`;
  }
  function answerServices(cfg) {
    const W = cfg.wizard;
    const priced = W.packages.filter((p) => engine.isFormulaService(cfg, p.engine)).map((p) => p.title);
    const team = [...W.packages.filter((p) => !engine.isFormulaService(cfg, p.engine)).map((p) => p.title), ...W.specialty.map((s) => s.title)];
    return `**Instant online price**\n${bullets(priced)}\n\n**Quoted by our team**\n${bullets(team)}\n\nWant an estimate? Tap below or tell me the type of clean and your rooms.`;
  }
  function answerArea(cfg, place) {
    const areas = cfg.wizard.serviceArea.areas;
    const c = contact(cfg);
    if (place?.status === 'in') return `✓ Yes, ${place.name}${place.area && place.area !== place.name ? ` (${place.area})` : ''} is in our service area.`;
    if (place?.status === 'out') return `${place.name} isn’t one of the areas we list. Call or text ${c.phone} and the team can tell you if they can make it out.\n\nHere’s where we clean:\n\n${areaList(cfg)}`;
    if (place) return `I couldn’t match ${place.name} to one of our areas. Call or text ${c.phone} and the team will confirm.`;
    return `We serve ${areas.length} communities across the GTA:\n\n${areaList(cfg)}\n\nSend me your city or postal code and I’ll check it.`;
  }
  function answerPayment(cfg) {
    const pay = cfg.wizard.payments || {};
    const dep = money(cfg.wizard.formula.depositCents ?? pay.depositCents ?? 3000);
    return `**Deposit & payment**\n• ${dep} deposit when you book (or the total, if it’s less)\n• The deposit is part of your price, not an extra charge\n• The rest is due after the clean\n• Prices are plus ${cfg.tax.label} (${Math.round(cfg.tax.rate * 100)}%)\n\n**Cancelling**\n• The deposit is non-refundable if you cancel less than ${pay.cancellationHours ?? 24} hours before the clean\n\nOur team confirms every booking and will tell you how they’ll collect the deposit.`;
  }
  function answerCancel(cfg) {
    const pay = cfg.wizard.payments || {}; const c = contact(cfg);
    return `**Changing or cancelling**\n• Call or text ${c.phone}\n• Or email ${c.email}\n\nThe ${money(cfg.wizard.formula.depositCents)} deposit is non-refundable if a booking is cancelled less than ${pay.cancellationHours ?? 24} hours before the scheduled time.`;
  }
  function answerDiscounts(cfg) {
    const f = cfg.wizard.formula;
    const tiers = cfg.wizard.schedule.returning.tiers.map((t) => `${t.percent}% off: last completed clean ${t.minDays === 0 ? `within ${t.maxDays}` : `${t.minDays}–${t.maxDays}`} days before`);
    const loyal = f.loyalty.tiers.filter((t) => t.cents > 0).map((t) => `${t.label}: ${money(t.cents)} off (${t.completed} completed cleans${t.referrals ? `, ${plural(t.referrals, 'referral')}` : ''})${t.freeCheapestAddOn ? ', plus your cheapest add-on free' : ''}`);
    return `**Returning customers** (on the cleaning, not add-ons)\n${bullets(tiers)}\n\n**Loyalty**\n${bullets(loyal)}\n\n**Codes**\n• Referral code: ${money(f.referralCodeCents ?? 2000)} off, if eligible\n• Promo and reward codes can be entered when you book\n\nOur team reviews discounts before they come off the bill.`;
  }
  function answerSchedule(cfg) {
    const S = cfg.wizard.schedule;
    return `**How booking dates work**\n• Pick up to ${S.maxDates} preferred dates, up to ${cfg.booking?.maxDaysAhead || 90} days ahead\n• Choose an arrival window\n• Add a special time request if you need one\n\n**Arrival windows**\n${bullets(S.timeSlots.map((s) => s.label))}\n\nI can’t see the live calendar; the team confirms your date and time after you book. For something urgent, call or text ${contact(cfg).phone}.`;
  }
  function answerRate(cfg) {
    const f = cfg.wizard.formula;
    const rh = f.roomHours;
    const m = f.serviceMultipliers;
    return `Pricing is time-based at ${money(f.hourlyRate * 100)} an hour.\n\n**1. Every room counts**\n• Bedroom: ${rh.bedrooms} h\n• Full bathroom: ${rh.bathrooms} h\n• Half bathroom: ${rh.halfBaths} h\n• Kitchen: ${rh.kitchens} h\n• Living room: ${rh.livingRooms} h\n• Other room or area: ${rh.otherRooms} h\n\n**2. The type of clean adjusts the time**\n• Regular and Airbnb: × ${m.standard}\n• Deep: × ${m.deep}\n• Move-In / Out: × ${m.move}\n• Post-Construction: × ${m.renovation}\n\n**3. Then**\n• Hours × ${money(f.hourlyRate * 100)} = the cleaning price\n• Add-ons are added at their own price\n• Plus ${cfg.tax.label} (${Math.round(cfg.tax.rate * 100)}%)\n\nTell me your rooms and I’ll work out the exact number.`;
  }
  function answerContact(cfg) { const c = contact(cfg); return `**Talk to the Cleanse team**\n• Call or text: ${c.phone}\n• Email: ${c.email}`; }
  function answerAddOns(cfg) { return `**Add-ons** (on any clean)\n${bullets(addOnPrices(cfg))}`; }
  function answerUnknown(cfg) { const c = contact(cfg); return `I don’t have confirmed details on that, and I don’t want to guess. The team can answer:\n• Call or text: ${c.phone}\n• Email: ${c.email}\n\nI can also give you an instant estimate, explain what each clean includes, or check your area.`; }

  /* ------------------------------------------------------------------ intents */
  const INTENT = {
    reset: /\b(start over|new (estimate|quote)|another (estimate|quote|home|place)|reset|clear (it|this)|from scratch)\b/,
    included: /\b(what('?s| is| does| do)?\b.{0,30}\b(include|included|cover|covered|come with|get)\b|difference between|checklist|what do you (do|clean) (in|during|for))/,
    services: /\b(what|which) (services|kinds?|types?)\b|\bservices( do you| you| we)? (offer|have|provide)|what do you (offer|clean|do)\b|^services\??$/,
    area: /\b(areas?|serve|serving|service area|cover|coverage|locations?|where (are|do) you|do you (go|come|travel|work) (to|in)|near me|postal code)\b/,
    payment: /\b(deposit|pay|payment|paying|card|cash|e-?transfer|invoice|charged?)\b/,
    cancel: /\b(cancel\w*|reschedul\w*|refund\w*)/,
    discount: /\b(discounts?|promo|coupons?|deals?|cheaper|save money|loyalty|referral)\b/,
    schedule: /\b(available|availability|when can|time ?slots?|what times?|today|tomorrow|this week|weekend|saturday|sunday|how soon|same[\s-]day|arrival|next week)\b/,
    rate: /\b(hourly|per hour|an hour|rate|how (do|does|is) (you|it|pricing|the price) (price|priced|work|calculated|figured)|how are (prices|you) (priced|calculated))\b/,
    price: /\b(price|prices|pricing|cost|costs|how much|quote|estimate|charge|ballpark|rough idea)\b/,
    addonsInfo: /\b(add[\s-]*ons?|extras)\b/,
    tax: /\b(hst|tax|taxes)\b/,
    book: /\b(book|booking|reserve|schedule (it|a|the|this)|sign me up|let'?s do it)\b/,
    contact: /\b(phone|call|contact|email|talk to|speak (to|with)|human|real person|agent|representative|text you|number)\b/,
    duration: /\b(how long|duration|how many hours|take to clean)\b/,
    greet: /^(hi|hello|hey|hiya|good (morning|afternoon|evening)|yo|greetings)\b[!. ]*$/,
    thanks: /^(thanks|thank you|thx|ty|cheers|great|awesome|perfect|cool|ok thanks)\b/,
    bye: /^(bye|goodbye|see you|that'?s all|no thanks?)\b/,
  };

  /* ------------------------------------------------------------------ next step of an estimate */
  function nextQuestion(cfg, st, lead = '') {
    const pre = lead ? `${lead}\n\n` : '';
    if (!st.service) {
      st.asking = 'service';
      return { reply: `${pre}What type of clean do you need?`, chips: SERVICE_CHIPS };
    }
    const r = st.rooms;
    if (r.bedrooms === undefined && r.bathrooms === undefined) {
      st.asking = 'size';
      return { reply: `${pre}How many bedrooms and bathrooms?`, chips: SIZE_CHIPS };
    }
    if (r.bedrooms === undefined) { st.asking = 'beds'; return { reply: `${pre}And how many bedrooms? (Say “studio” for none.)`, chips: ['Studio', '1', '2', '3', '4', '5'] }; }
    if (r.bathrooms === undefined) { st.asking = 'baths'; return { reply: `${pre}And how many full bathrooms? (Half baths are counted separately.)`, chips: ['1', '2', '3', '4', '2 full baths + 1 half bath'] }; }
    const rooms = roomsFor(cfg, st);
    const bad = limitsProblem(cfg, rooms);
    if (bad) {
      st.asking = null;
      const c = contact(cfg);
      return bad.over
        ? { reply: `${pre}The online estimate covers up to ${bad.r.max} ${bad.r.label.toLowerCase()}. For a bigger space, our team prices it for you: call or text ${c.phone}, or send a request through the booking page.`, chips: ['Change rooms', 'Start a new estimate'], actions: [{ label: 'Request a quote', href: `/book.html?service=${pkg(cfg, st.service).id}` }] }
        : { reply: `${pre}The online estimate needs at least ${bad.r.min} ${bad.r.label.toLowerCase()}. How many are there?`, chips: ['Change rooms', 'Start a new estimate'] };
    }
    if (st.addOns.cabinets === null) { st.asking = 'cabinets'; return { reply: `${pre}How many cabinets should we clean inside? Each is ${money(engine.addOnUnitCents(cfg, 'cabinets'))}.`, chips: ['5', '10', '15', '20'] }; }
    if (st.addOns.smoke === null) { st.asking = 'smoke'; return { reply: `${pre}How many rooms have smoke or nicotine residue? Each is ${money(engine.addOnUnitCents(cfg, 'smoke'))}.`, chips: ['1', '2', '3', '4'] }; }
    if (!st.addOnsDone) {
      st.asking = 'extras';
      const counted = roomSummary(cfg, st, rooms).join(', ').toLowerCase();
      return {
        reply: `${pre}Got it: ${counted}.${Object.keys(st.named).length || st.rooms.halfBaths !== undefined ? '' : ' If there’s a half bath or an extra room (den, dining room, basement), just tell me.'}\n\nAny add-ons? Tap the ones you want, or say “no add-ons”.`,
        chips: ['No add-ons', ...addOnChips(cfg, st)],
      };
    }
    st.asking = null;
    const e = estimate(cfg, st);
    const p = pkg(cfg, st.service);
    const swap = st.service === 'standard' ? 'Switch to a deep clean' : st.service === 'deep' ? 'Switch to a regular clean' : null;
    return {
      reply: `${pre}${e.text}`,
      estimate: e.card,
      book: e.book,
      actions: [{ label: `Book this ${SAY[st.service]}`, book: true }],
      chips: [...addOnChips(cfg, st, 'Add ').slice(0, 3), swap, 'Change rooms', 'What’s included?', 'Start a new estimate'].filter(Boolean),
    };
  }

  /* ------------------------------------------------------------------ main */
  function reply(messages, rawState) {
    const cfg = loadConfig();
    const st = clean(rawState, cfg);
    const raw = String(messages.at(-1)?.content || '').slice(0, 1500);
    const t = fold(raw).replace(/[’`]/g, "'").replace(/½/g, '.5').trim();
    const asked = st.asking;
    const say = (o) => ({ ...o, state: st });
    const back = (text) => (st.topic === 'quote' && asked ? `${text}\n\nBack to your estimate:` : text);
    const complete = () => Boolean(st.service && st.addOnsDone && st.rooms.bedrooms !== undefined && st.rooms.bathrooms !== undefined);

    if (INTENT.reset.test(t)) {
      Object.assign(st, blank(), { topic: 'quote' });
      return say(nextQuestion(cfg, st, 'Sure, let’s start a new estimate.'));
    }
    if (/^back to my estimate$/.test(t) && st.topic === 'quote') return say(nextQuestion(cfg, st));
    if (/^change (the )?rooms$/.test(t)) {
      st.rooms = {}; st.named = {}; st.topic = 'quote'; st.addOnsDone = false;
      return say(nextQuestion(cfg, st, 'No problem.'));
    }
    if (/^get an instant estimate$/.test(t)) {
      st.topic = 'quote';
      return say(nextQuestion(cfg, st, 'Happy to! I use the same pricing as our booking app.'));
    }

    // questions that must not change the estimate ("what's included in a deep clean?")
    if (INTENT.included.test(t) && !/\b(price|cost|how much|quote|estimate)\b/.test(t)) {
      const ans = answerIncluded(cfg, t, st);
      if (st.topic === 'quote' && asked) return say(nextQuestion(cfg, st, back(ans)));
      return say({ reply: ans, chips: complete() ? ['Back to my estimate'] : ['Get an instant estimate', 'Areas you serve'], ...(complete() ? bookParts(cfg, st) : {}) });
    }

    // ---- read everything quote-related in the message
    let touched = false;
    const svc = readService(t);
    const spec = readSpecialty(t);
    const rooms = readRooms(t, asked);
    const named = readNamed(t);
    const add = readAddOns(t, asked);
    const place = findPlace(cfg, raw, INTENT.area.test(t));

    if (svc) {
      if (engine.isFormulaService(cfg, svc)) { if (st.service !== svc) touched = true; st.service = svc; touched = true; }
      else if (!st.team.includes(svc)) { st.team.push(svc); touched = true; }
    }
    for (const id of spec) if (!st.team.includes(id)) { st.team.push(id); touched = true; }
    for (const [k, v] of Object.entries(rooms)) {
      if (k === 'den') { st.named.den = st.named.den || 1; delete st.rooms.otherRooms; touched = true; continue; }
      if (Number.isFinite(v)) { st.rooms[k] = Math.round(v); touched = true; }
    }
    for (const [name, c] of Object.entries(named.add)) { st.named[name] = c; delete st.rooms.otherRooms; touched = true; }
    for (const name of named.remove) { delete st.named[name]; delete st.rooms.otherRooms; touched = true; }
    for (const [id, q] of Object.entries(add.set)) { st.addOns[id] = q === null ? (Number.isInteger(st.addOns[id]) ? st.addOns[id] : null) : Math.max(1, Math.min(q, 50)); touched = true; }
    for (const id of add.remove) { delete st.addOns[id]; touched = true; }
    if (Object.keys(add.set).length || add.remove.length) st.addOnsDone = true;
    if (asked === 'extras' && add.none) { st.addOnsDone = true; touched = true; }
    if (place) st.place = place;
    if (st.rooms.bathrooms !== undefined && st.rooms.bathrooms < 1) delete st.rooms.bathrooms;

    // only commercial / carpet / specialty asked for, with no home clean: our team prices it
    if (!st.service && st.team.length && touched && !Object.keys(rooms).length) {
      const titles = st.team.map((id) => teamTitle(cfg, id));
      const first = st.team[0];
      const c = contact(cfg);
      st.asking = null; st.topic = 'quote';
      return say({
        reply: `${listJoin(titles)} ${st.team.length > 1 ? 'are' : 'is'} priced by our team for your space, so there’s no instant price for ${st.team.length > 1 ? 'them' : 'it'}. Send a quick request with your details (photos help) and we’ll reply with a quote, or call or text ${c.phone}.\n\nIf you also want a home clean, tell me the type and your rooms and I’ll price that part now.`,
        actions: [{ label: 'Request a quote', href: `/book.html?service=${PACKAGE_OF[first] || first}` }],
        chips: ['Add a deep clean', 'Add a regular clean', 'Areas you serve'],
      });
    }

    // ---- the message changed the estimate (or gave a first detail): move it on
    if (touched) {
      st.topic = 'quote';
      let lead = '';
      if (place && place.status === 'in') lead = `Good news: ${place.name} is in our service area.`;
      else if (place && place.status === 'out') lead = `Note: ${place.name} isn’t one of the areas we list, so the team will confirm they can come.`;
      if (svc && !engine.isFormulaService(cfg, svc) && st.service) lead = `${lead ? `${lead} ` : ''}${teamTitle(cfg, svc)} is quoted by our team and added to the same booking.`;
      const out = nextQuestion(cfg, st, lead);
      if (/\b(dogs?|cats?|pets?|puppy|kitten)\b/.test(t) && st.addOns.pethair === undefined && st.asking === 'extras') out.reply += `\n\nWith pets, Heavy Pet Hair (${money(engine.addOnUnitCents(cfg, 'pethair'))}) helps if they shed a lot.`;
      return say(out);
    }

    // ---- a question: answer it, and carry on with an estimate in progress
    const side = sideAnswer(cfg, t, st, place);
    if (side) {
      if (st.topic === 'quote' && asked) return say(nextQuestion(cfg, st, back(side)));
      if (complete()) return say({ reply: side, chips: ['Back to my estimate', 'Start a new estimate'], ...bookParts(cfg, st) });
      return say({ reply: side, chips: place?.status === 'in' || INTENT.price.test(t) ? ['Get an instant estimate'] : START_CHIPS });
    }
    if (st.topic === 'quote' && place) return say(nextQuestion(cfg, st, place.status === 'in' ? `Good news: ${place.name} is in our service area.` : answerArea(cfg, place)));

    if (INTENT.book.test(t) && complete()) return say({ reply: 'Great! Tap the button below: your clean, rooms and add-ons will already be filled in. You’ll add your address and pick your dates.', ...bookParts(cfg, st) });
    if (asked === 'extras' && /^(y|yes|yeah|yep|sure|ok|okay)\b/.test(t)) return say({ reply: 'Which ones? Tap any below, or say “no add-ons”.', chips: ['No add-ons', ...addOnChips(cfg, st)] });
    if (INTENT.price.test(t)) {
      st.topic = 'quote';
      if (complete()) return say(nextQuestion(cfg, st, 'Here it is again:'));
      return say(nextQuestion(cfg, st, 'Happy to work that out with the same pricing as our booking app.'));
    }
    if (st.topic === 'quote' && asked) return say(nextQuestion(cfg, st, 'Sorry, I didn’t catch that.'));

    if (INTENT.greet.test(t)) return say({ reply: '**Welcome to Cleanse Cleaning!** 👋\nHow may I help you? Pick an option below or type your question.', chips: START_CHIPS });
    if (INTENT.thanks.test(t) || INTENT.bye.test(t)) return say({ reply: `You’re welcome! If anything else comes up, I’m here, or call or text ${contact(cfg).phone}.`, chips: complete() ? [] : ['Get an instant estimate'], ...(complete() ? bookParts(cfg, st) : {}) });
    return say({ reply: null, fallback: true, chips: START_CHIPS });
  }

  function bookParts(cfg, st) {
    if (!st.service || !st.addOnsDone) return {};
    const rooms = roomsFor(cfg, st);
    if (limitsProblem(cfg, rooms)) return {};
    const e = estimate(cfg, st);
    return { book: e.book, actions: [{ label: `Book this ${SAY[st.service]}`, book: true }] };
  }

  function sideAnswer(cfg, t, st, place) {
    if (INTENT.cancel.test(t)) return answerCancel(cfg);
    if (INTENT.discount.test(t)) return answerDiscounts(cfg);
    if (INTENT.payment.test(t)) return answerPayment(cfg);
    if (INTENT.tax.test(t)) return `All prices are plus ${cfg.tax.label} at ${Math.round(cfg.tax.rate * 100)}%. The estimate I give you shows it on its own line.`;
    if (INTENT.rate.test(t)) return answerRate(cfg);
    if (INTENT.area.test(t) || (place && !INTENT.price.test(t) && st.topic !== 'quote')) return answerArea(cfg, place);
    if (INTENT.schedule.test(t)) return answerSchedule(cfg);
    if (INTENT.duration.test(t)) {
      if (st.service && st.rooms.bedrooms !== undefined && st.rooms.bathrooms !== undefined && !limitsProblem(cfg, roomsFor(cfg, st))) return `Your ${SAY[st.service]} works out to about ${hrs(estimate(cfg, st).q.hours)} of cleaning. The team confirms the crew and timing.`;
      return 'Time depends on your rooms and the type of clean: about 0.75 h per bedroom, full bathroom and living room, 1 h per kitchen, then adjusted for the clean (a deep clean takes 10% longer). Tell me your rooms and I’ll work it out.';
    }
    if (INTENT.addonsInfo.test(t) && !/\bno\b/.test(t)) return answerAddOns(cfg);
    if (INTENT.services.test(t)) return answerServices(cfg);
    if (INTENT.contact.test(t)) return answerContact(cfg);
    if (INTENT.book.test(t) && st.topic !== 'quote') return 'You can book online in a few minutes: pick your clean, add your rooms and address, choose your dates, and pay the deposit. Want me to work out the price first?';
    return null;
  }

  return { reply, answerUnknown: () => answerUnknown(loadConfig()), contact: () => contact(loadConfig()) };
}
