/* Cleanse Cleaning: Before & After, "the reveal" (experimental: only the lab's /stepped page uses it).
 *
 * The original gallery (public/js/before-after-gallery.js) and its data (public/js/before-after-data.js) are not
 * changed. This reads the same data (window.CLEANSE_BEFORE_AFTER): the same rooms, the same 12 real photo pairs, their
 * captions, and the before / after descriptions written in their alt text.
 *
 *   The deck      each room is a stack of prints. The front print is the comparison; the next two wait behind it.
 *   The clean     a print that comes to the front shows its BEFORE. A lit edge sweeps across it and leaves the AFTER
 *                 behind (the camera settles as it goes, sparks trail the edge, a shine passes over the clean side),
 *                 then the edge comes back to the middle and the visitor takes over: drag across the photo, tap a
 *                 spot, or use the arrow keys.
 *   Moving on     next sends the print off to the left and the stack moves up; back brings it in again from the left.
 *                 A room change deals a new stack. Thumbnails jump straight to a photo.
 *
 * Only transform and opacity move (the comparison is a sliding window, translateX on two layers, not a clip-path),
 * so it stays smooth on phones, which also get shorter timings. Reduced motion: no sweep, tilt or sparkles; changes
 * are quick crossfades and the edge rests in the middle.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, animate, motion, useInView, useIsPresent, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';

const EASE = [0.23, 1, 0.32, 1]; // arrivals
const DRAWER = [0.32, 0.72, 0, 1]; // the stack moving
const SWEEP = [0.65, 0, 0.35, 1]; // the lit edge crossing the photo

// the frame is 4:5 and most photos are close to it; the two very narrow pairs are framed on what was cleaned
const FOCUS = { 'kitchen-sink': '50% 80%', faucet: '50% 44%' };
const keyOf = (src) => String(src || '').split('/').pop().replace(/-(before|after)\.\w+$/i, '');
const shortTitle = (t) => String(t || '').replace(/ Cleaning$/, '').replace(' Services', '');
// "Glass-top electric stove before cleaning, covered in burnt-on residue and crumbs" -> "Covered in burnt-on residue and crumbs"
function note(alt, kind) {
  const s = String(alt || '');
  const m = s.match(new RegExp(`\\b${kind} cleaning,?\\s*(.+)$`, 'i'));
  const t = (m ? m[1] : s).trim().replace(/^(with|showing|looking)\s+/i, '');
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}
function readRooms() {
  const D = window.CLEANSE_BEFORE_AFTER;
  if (!D) return [];
  return (D.categories || []).map((c) => ({
    id: c.id, title: c.title, short: shortTitle(c.title),
    items: (c.items || []).filter((it) => it.before && it.after).map((it) => {
      const k = keyOf(it.before);
      return { ...it, k, caption: it.caption || shortTitle(c.title), was: note(it.beforeAlt, 'before'), now: note(it.afterAlt, 'after'), focus: FOCUS[k] || '50% 50%' };
    }),
  })).filter((c) => c.items.length || D.showEmptySlots !== false);
}
const loaded = new Set();
function preload(srcs) {
  for (const s of srcs) {
    if (!s || loaded.has(s)) continue;
    loaded.add(s);
    const im = new Image(); im.decoding = 'async'; im.src = s;
  }
}
const mod = (a, n) => ((a % n) + n) % n;
const pad = (n) => String(n).padStart(2, '0');

function useMedia(q) {
  const [m, setM] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => { const l = matchMedia(q); const f = () => setM(l.matches); l.addEventListener('change', f); f(); return () => l.removeEventListener('change', f); }, [q]);
  return m;
}

/* the stack: where a print sits at each depth (0 = front), on a wide screen and on a phone */
const DECK = {
  wide: [{ x: 0, y: 0, scale: 1, rotate: 0 }, { x: 40, y: -30, scale: 0.94, rotate: 3 }, { x: 74, y: -58, scale: 0.88, rotate: 5.5 }, { x: 100, y: -80, scale: 0.83, rotate: 7.5 }],
  narrow: [{ x: 0, y: 0, scale: 1, rotate: 0 }, { x: 16, y: -18, scale: 0.96, rotate: 2 }, { x: 30, y: -34, scale: 0.92, rotate: 4 }, { x: 40, y: -46, scale: 0.89, rotate: 5 }],
};
const SHADE = [0, 0.5, 0.72, 0.85]; // the prints behind sit in shadow
// sparkles on the clean side (x %, y %, size, delay s): the site's four-point star
const GLINTS = [[74, 18, 1.1, 0], [58, 38, 0.7, 1.2], [86, 50, 0.9, 0.5], [66, 70, 1.2, 1.9], [90, 82, 0.65, 2.5], [48, 86, 0.8, 0.9]];
const TIMING = {
  wide: { wait: 0.42, deal: 0.3, go: 1.15, hold: 0.2, back: 0.72, push: 1.06, move: 0.62, out: 0.5 },
  narrow: { wait: 0.24, deal: 0.2, go: 0.8, hold: 0.1, back: 0.46, push: 1.035, move: 0.44, out: 0.34 },
};

const Chev = ({ d }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d === 'l' ? 'm15 6-6 6 6 6' : 'm9 6 6 6-6 6'} />
  </svg>
);
const KNOB = (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6" /></svg>
);

/* one print. Only the front one is a comparison; it follows the shared edge position `p` while it is in front, and
   keeps its own last position once it leaves (so a print never flashes back to "before" on its way out). */
const Card = memo(function Card({ item, depth, p, cam, phase, still, narrow, move, t }) {
  const present = useIsPresent();
  const front = depth === 0;
  const live = front && present;
  const own = useMotionValue(100);
  useLayoutEffect(() => {
    if (!live) return undefined;
    own.set(p.get());
    return p.on('change', (v) => own.set(v));
  }, [live, p, own]);
  const ax = useTransform(own, (v) => `${v}%`);
  const ix = useTransform(own, (v) => `${-v}%`);
  const tagB = useTransform(own, [2, 12], [0, 1]);
  const tagA = useTransform(own, [88, 98], [1, 0]);
  const deck = narrow ? DECK.narrow : DECK.wide;
  const pose = deck[depth];
  const off = narrow ? '-78%' : '-72%';
  const variants = {
    enter: (c) => (still ? { ...pose, opacity: 0 }
      : c.kind === 'deal' || c.kind === 'room' ? { ...pose, y: pose.y + (narrow ? 60 : 96), rotate: pose.rotate - 4, opacity: 0 }
        : front && c.dir < 0 ? { x: off, y: 12, rotate: -9, scale: 0.97, opacity: 0 }
          : { ...deck[3], opacity: 0 }),
    exit: (c) => (still ? { opacity: 0, transition: { duration: 0.15 } }
      : c.kind === 'room' ? { y: narrow ? 28 : 44, scale: 0.96, opacity: 0, transition: { duration: t.out * 0.7, ease: EASE } }
        : front && c.dir > 0 ? { x: off, y: 12, rotate: -9, scale: 0.97, opacity: 0, transition: { duration: t.out, ease: DRAWER } }
          : { ...deck[3], opacity: 0, transition: { duration: t.out * 0.8, ease: EASE } }),
  };
  const dealt = move.kind === 'deal' || move.kind === 'room';
  return (
    <motion.figure
      className={`rv-card${front ? ' is-front' : ''}${live ? ` is-${phase}` : ''}`}
      style={{ zIndex: 10 - depth }}
      variants={variants} custom={move} initial="enter" exit="exit"
      animate={{ ...pose, opacity: 1 }}
      transition={{ duration: still ? 0.2 : t.move, ease: DRAWER, delay: still || !dealt ? 0 : depth * (narrow ? 0.05 : 0.07) }}
      aria-hidden={front ? undefined : 'true'}
    >
      <div className="rv-photo">
        <motion.div className="rv-cam" style={live && !still ? { scale: cam } : undefined}>
          <img className="rv-img" src={item.before} alt={front ? item.beforeAlt || `${item.caption} before cleaning` : ''} style={{ objectPosition: item.focus }} draggable="false" decoding="async" />
          {front && (
            <>
              <motion.div className="rv-aw" style={{ x: ax }}>
                <motion.div className="rv-ai" style={{ x: ix }}>
                  <img className="rv-img" src={item.after} alt={item.afterAlt || `${item.caption} after cleaning`} style={{ objectPosition: item.focus }} draggable="false" decoding="async" />
                  {!still && (
                    <span className="rv-glints" aria-hidden="true">
                      {(narrow ? GLINTS.slice(0, 4) : GLINTS).map(([x, y, s, d], i) => <i key={i} style={{ left: `${x}%`, top: `${y}%`, '--s': s, '--d': `${d}s` }} />)}
                    </span>
                  )}
                  {!still && <i className="rv-sheen" aria-hidden="true" />}
                </motion.div>
              </motion.div>
              <motion.div className="rv-rail" style={{ x: ax }} aria-hidden="true">
                {!still && <i className="rv-glow" />}
                <i className="rv-line" />
                {!still && [0, 1, 2].map((i) => <i key={i} className={`rv-spark s${i}`} />)}
                <span className="rv-knob">{KNOB}</span>
                <span className="rv-hint">Drag</span>
              </motion.div>
            </>
          )}
        </motion.div>
        <motion.i className="rv-shade" initial={false} animate={{ opacity: SHADE[depth] }} transition={{ duration: still ? 0 : t.move, ease: EASE }} />
      </div>
      {front && (
        <>
          <motion.span className="rv-tag is-b" style={{ opacity: tagB }} aria-hidden="true">Before</motion.span>
          <motion.span className="rv-tag is-a" style={{ opacity: tagA }} aria-hidden="true">After</motion.span>
        </>
      )}
    </motion.figure>
  );
});

export default function Reveal() {
  const still = !!useReducedMotion();
  const narrow = useMedia('(max-width: 899px)');
  const fine = useMedia('(hover: hover) and (pointer: fine)');
  const t = narrow ? TIMING.narrow : TIMING.wide;
  const rooms = useMemo(readRooms, []);
  const first = rooms.find((r) => r.items.length);
  const [view, setView] = useState(() => ({ room: first?.id, pos: 0, move: { dir: 1, kind: 'deal' } }));
  const room = rooms.find((r) => r.id === view.room) || first;
  const items = room?.items || [];
  const n = items.length;
  const idx = n ? mod(view.pos, n) : 0;
  const item = items[idx];
  const dir = view.move.dir;

  const p = useMotionValue(100); // where the edge is: 100 = all before, 0 = all after
  const cam = useMotionValue(1);
  const [phase, setPhase] = useState('before'); // before > sweep > clean > free
  const [touched, setTouched] = useState(false);
  const [dragging, setDragging] = useState(false);
  const stageRef = useRef(null); const deckRef = useRef(null); const rangeRef = useRef(null); const stripRef = useRef(null);
  const dealt = useInView(stageRef, { once: true, amount: 0.2 });
  const ready = useInView(deckRef, { once: true, amount: 0.6 });

  /* the clean: before > the edge sweeps to all after > back to the middle */
  const gen = useRef(0); const runs = useRef([]); const timer = useRef(0);
  const halt = useCallback(() => { gen.current += 1; runs.current.forEach((a) => a.stop()); runs.current = []; clearTimeout(timer.current); }, []);
  const sweep = useCallback((kind) => {
    halt();
    const g = gen.current;
    if (still) { p.set(50); cam.set(1); setPhase('free'); return; }
    p.set(100); cam.set(t.push); setPhase('before');
    const wait = t.wait + (kind === 'deal' || kind === 'room' ? t.deal : 0);
    timer.current = setTimeout(() => {
      if (g !== gen.current) return;
      setPhase('sweep');
      runs.current = [
        animate(cam, 1, { duration: t.go + t.hold + t.back, ease: EASE }),
        animate(p, 0, {
          duration: t.go, ease: SWEEP, onComplete: () => {
            if (g !== gen.current) return;
            setPhase('clean');
            runs.current.push(animate(p, 50, { duration: t.back, delay: t.hold, ease: EASE, onComplete: () => { if (g === gen.current) setPhase('free'); } }));
          },
        }),
      ];
    }, wait * 1000);
  }, [halt, still, p, cam, t]);
  // the visitor takes over: whatever is playing stops where it is
  const grab = useCallback(() => {
    halt();
    if (cam.get() !== 1) runs.current = [animate(cam, 1, { duration: 0.3, ease: EASE })];
    setPhase('free'); setTouched(true);
  }, [halt, cam]);

  useLayoutEffect(() => {
    if (!ready) { p.set(still ? 50 : 100); return undefined; }
    sweep(view.move.kind);
    return undefined;
  }, [view.room, view.pos, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => halt(), [halt]);

  /* images: the stack in view and the next two, loaded ahead */
  useEffect(() => {
    if (!n || !dealt) return;
    const near = [0, 1, 2, 3, -1].map((d) => items[mod(idx + d, n)]);
    preload(near.flatMap((it) => [it.before, it.after]));
  }, [dealt, idx, n, items]);
  const warmRoom = (r) => preload(r.items.slice(0, 3).flatMap((it) => [it.before, it.after]));

  /* moving through the photos */
  const step = useCallback((d) => { if (n < 2) return; setView((v) => ({ ...v, pos: v.pos + d, move: { dir: d, kind: 'step' } })); }, [n]);
  const jumpTo = (i) => {
    if (i === idx) return;
    const d = i - idx;
    setView((v) => ({ ...v, pos: v.pos + d, move: { dir: Math.sign(d), kind: Math.abs(d) > 1 ? 'jump' : 'step' } }));
  };
  const pickRoom = (id) => { if (id !== view.room) setView({ room: id, pos: 0, move: { dir: 1, kind: 'room' } }); };

  /* dragging the edge: a mouse drags at once; a finger only once it moves sideways (an upward swipe still scrolls) */
  useEffect(() => {
    const el = deckRef.current;
    if (!el) return undefined;
    let id = null; let started = false; let sx = 0; let sy = 0; let t0 = 0; let rect = null; let spring = null;
    const photo = () => el.querySelector('.rv-card.is-front .rv-photo');
    const at = (e) => Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const down = (e) => {
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const ph = photo(); if (!ph || !ph.contains(e.target)) return;
      rect = ph.getBoundingClientRect(); id = e.pointerId; sx = e.clientX; sy = e.clientY; t0 = performance.now();
      started = e.pointerType === 'mouse';
      if (started) {
        el.setPointerCapture(id); grab(); setDragging(true);
        spring = animate(p, at(e), still ? { duration: 0 } : { type: 'spring', duration: 0.3, bounce: 0 });
        e.preventDefault();
      }
    };
    const moveH = (e) => {
      if (e.pointerId !== id) return;
      if (!started) {
        const dx = Math.abs(e.clientX - sx); const dy = Math.abs(e.clientY - sy);
        if (dx < 6 && dy < 6) return;
        if (dy >= dx) { id = null; return; } // vertical: the page scrolls
        started = true; el.setPointerCapture(id); grab(); setDragging(true);
      }
      spring?.stop(); spring = null;
      e.preventDefault();
      p.set(at(e));
    };
    const up = (e) => {
      if (e.pointerId !== id) return;
      // a tap on the photo: the edge glides to that spot
      if (!started && performance.now() - t0 < 450) { grab(); spring = animate(p, at(e), still ? { duration: 0 } : { type: 'spring', duration: 0.4, bounce: 0 }); }
      id = null; started = false; setDragging(false);
    };
    const cancel = () => { id = null; started = false; setDragging(false); };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', moveH, { passive: false });
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', moveH); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', cancel); };
  }, [p, grab, still]);

  /* the keyboard slider follows the edge (and moves it) */
  useEffect(() => p.on('change', (v) => {
    const r = rangeRef.current; if (!r) return;
    const k = Math.round(v);
    if (document.activeElement !== r) r.value = String(k);
    r.setAttribute('aria-valuetext', `${k}% before, ${100 - k}% after`);
  }), [p]);

  /* depth: the stack leans toward a mouse (springs, so it drifts rather than follows) */
  const tx = useMotionValue(0); const ty = useMotionValue(0);
  const sx = useSpring(tx, { stiffness: 110, damping: 20, mass: 0.7 }); const sy = useSpring(ty, { stiffness: 110, damping: 20, mass: 0.7 });
  const rotY = useTransform(sx, (v) => v * 5); const rotX = useTransform(sy, (v) => v * -4);
  const glowX = useTransform(sx, (v) => v * -26); const glowY = useTransform(sy, (v) => v * -18);
  const tilt = fine && !narrow && !still;
  const onMove = (e) => {
    if (!tilt) return;
    const r = stageRef.current.getBoundingClientRect();
    tx.set(Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)));
    ty.set(Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1)));
  };
  const onLeave = () => { tx.set(0); ty.set(0); };

  /* the notes: the side you can see more of reads brighter */
  const wasOp = useTransform(p, [0, 100], [0.42, 1]);
  const nowOp = useTransform(p, [0, 100], [1, 0.42]);

  // keep the current thumbnail in view without moving the page
  useEffect(() => {
    const s = stripRef.current; const b = s?.children[idx];
    if (!s || !b || s.scrollWidth <= s.clientWidth) return;
    s.scrollTo({ left: b.offsetLeft - (s.clientWidth - b.offsetWidth) / 2, behavior: still ? 'auto' : 'smooth' });
  }, [idx, room?.id, still]);

  if (!room || !item) return <p className="lead">Before and after photos are coming soon. Call (416) 736-9716 to see more of our work.</p>;
  const deck = Array.from({ length: Math.min(3, n) }, (_, d) => ({ pos: view.pos + d, item: items[mod(view.pos + d, n)], depth: d }));
  const swap = { initial: (c) => ({ y: c >= 0 ? '100%' : '-100%', opacity: 0 }), animate: { y: '0%', opacity: 1 }, exit: (c) => ({ y: c >= 0 ? '-100%' : '100%', opacity: 0 }) };

  return (
    <MotionConfig reducedMotion="user">
      <div className="rv-rooms" role="group" aria-label="Choose a room">
        {rooms.map((r) => (r.items.length ? (
          <button key={r.id} type="button" className={`rv-room${r.id === room.id ? ' is-on' : ''}`} aria-pressed={r.id === room.id}
            onClick={() => pickRoom(r.id)} onPointerEnter={() => warmRoom(r)} onFocus={() => warmRoom(r)}>
            {r.id === room.id && <motion.span layoutId="rv-room-pill" className="rv-room-pill" transition={still ? { duration: 0 } : { type: 'spring', duration: 0.42, bounce: 0.12 }} />}
            <span className="rv-room-t">{r.short}</span><span className="rv-room-n">{pad(r.items.length)}</span>
          </button>
        ) : (
          <span key={r.id} className="rv-room is-soon" aria-label={`${r.short}: photos coming soon`}><span className="rv-room-t">{r.short}</span><span className="rv-room-n">Soon</span></span>
        )))}
      </div>

      <div className="rv-stage" ref={stageRef} onPointerMove={onMove} onPointerLeave={onLeave}>
        <motion.i className="rv-halo" style={tilt ? { x: glowX, y: glowY } : undefined} aria-hidden="true" />
        <motion.div ref={deckRef} className={`rv-deck${dragging ? ' is-drag' : ''}${touched ? ' is-touched' : ''}`} style={tilt ? { rotateX: rotX, rotateY: rotY, transformPerspective: 1500 } : undefined}>
          <AnimatePresence initial custom={view.move}>
            {dealt && deck.map((c) => (
              <Card key={`${room.id}:${c.pos}`} item={c.item} depth={c.depth} p={p} cam={cam} phase={phase} still={still} narrow={narrow} move={view.move} t={t} />
            ))}
          </AnimatePresence>
          <input ref={rangeRef} className="rv-range" type="range" min="0" max="100" step="1" defaultValue="50"
            aria-label={`Compare ${item.caption.toLowerCase()} before and after cleaning (${room.title}, photo ${idx + 1} of ${n})`}
            onInput={(e) => { grab(); p.set(Number(e.currentTarget.value)); }} />
          <i className="rv-focus" aria-hidden="true" />
        </motion.div>
      </div>

      <div className="rv-info">
        <div className="rv-meta">
          <span className="rv-idx" aria-hidden="true">
            <span className="rv-idx-n">
              <AnimatePresence mode="popLayout" initial={false} custom={dir}>
                <motion.b key={`${room.id}:${idx}`} custom={dir} variants={swap} initial="initial" animate="animate" exit="exit" transition={{ duration: still ? 0 : 0.42, ease: EASE }}>{pad(idx + 1)}</motion.b>
              </AnimatePresence>
            </span>
            <i>/ {pad(n)}</i>
          </span>
          {n > 1 && (
            <span className="rv-nav">
              <button type="button" className="rv-btn" onClick={() => step(-1)} aria-label="Previous photo"><Chev d="l" /></button>
              <button type="button" className="rv-btn" onClick={() => step(1)} aria-label="Next photo"><Chev d="r" /></button>
            </span>
          )}
        </div>
        <h3 className="rv-cap">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={`${room.id}:${idx}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.18 } }} transition={{ duration: still ? 0 : 0.45, ease: EASE }}>{item.caption}</motion.span>
          </AnimatePresence>
        </h3>
        <dl className="rv-notes">
          <motion.div className="rv-note is-b" style={{ opacity: wasOp }}>
            <dt>Before</dt>
            <dd><AnimatePresence mode="popLayout" initial={false}><motion.span key={`${room.id}:${idx}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: still ? 0 : 0.3 }}>{item.was}</motion.span></AnimatePresence></dd>
          </motion.div>
          <motion.div className="rv-note is-a" style={{ opacity: nowOp }}>
            <dt>After</dt>
            <dd><AnimatePresence mode="popLayout" initial={false}><motion.span key={`${room.id}:${idx}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: still ? 0 : 0.3, delay: still ? 0 : 0.05 }}>{item.now}</motion.span></AnimatePresence></dd>
          </motion.div>
        </dl>
        {n > 1 && (
          <div className="rv-strip" ref={stripRef} role="group" aria-label={`${room.short} photos`}>
            {items.map((it, i) => (
              <button key={it.k} type="button" className={`rv-thumb${i === idx ? ' is-on' : ''}`} onClick={() => jumpTo(i)} aria-label={`Show ${it.caption}`} aria-current={i === idx ? 'true' : undefined}>
                <img src={it.after} alt="" loading="lazy" decoding="async" draggable="false" style={{ objectPosition: it.focus }} />
              </button>
            ))}
          </div>
        )}
        <p className="sr-only" aria-live="polite">{`${room.short}, photo ${idx + 1} of ${n}: ${item.caption}`}</p>
      </div>
    </MotionConfig>
  );
}
