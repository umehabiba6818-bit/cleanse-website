/* LAB: the service studio. "See all services & book" grows (a shared-layout morph) into a full-screen catalogue of
 * every Cleanse service: the cleaning packages and the specialty services, the same cards, words and illustrations
 * the homepage draws from config/pricing.json (read from the page, so nothing is duplicated). The customer filters,
 * picks one (a ring glides to it, its check draws itself and the tray rises with the choice) and continues into the
 * existing booking page with that service chosen: /book.html?service=<id>, through the site's own ink curtain.
 *
 * Motion: Framer Motion (layoutId morphs, springs, AnimatePresence, staggered entrances, pointer-driven tilt) and the
 * React Bits components already in this project (Magnet on the button, ClickSpark on Continue, CountUp on the count).
 * Escape, the close button or the backdrop closes it, and focus returns to the button. Under reduced motion it opens
 * and closes without movement. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, LayoutGroup, MotionConfig, motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import Magnet from './bits/Magnet.jsx';
import ClickSpark from './bits/ClickSpark.jsx';
import CountUp from './bits/CountUp.jsx';

const EASE = [0.23, 1, 0.32, 1];
const MORPH = { type: 'spring', bounce: 0.16, duration: 0.75 };
const GROUPS = [
  { id: 'pkg', label: 'Cleaning packages', note: 'Instant estimate from your rooms' },
  { id: 'spec', label: 'Specialty services', note: 'Quoted for you by our team' },
];
const Check = ({ draw = true }) => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <motion.path d="m5 12.5 4.5 4.5L19 7.5" initial={draw ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ duration: 0.35, ease: EASE, delay: 0.12 }} />
  </svg>
);
const Arrow = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
const Art = ({ s, className = '' }) => <span className={`ss-art ${className}`} data-tone={s.tone} dangerouslySetInnerHTML={{ __html: s.art }} />;

/* one service: a real button; the illustration tilts toward the pointer, the selection ring glides between cards */
function Card({ s, i, selected, dim, onPick, still, first }) {
  const rx = useMotionValue(0), ry = useMotionValue(0);
  const srx = useSpring(rx, { stiffness: 220, damping: 18 }), sry = useSpring(ry, { stiffness: 220, damping: 18 });
  const glare = useTransform([srx, sry], ([x, y]) => `radial-gradient(60% 60% at ${50 - y * 4}% ${50 + x * 4}%, rgba(255,255,255,.55), transparent 70%)`);
  const move = (e) => {
    if (still || e.pointerType === 'touch') return;
    const r = e.currentTarget.getBoundingClientRect();
    rx.set(((e.clientY - r.top) / r.height - 0.5) * -10);
    ry.set(((e.clientX - r.left) / r.width - 0.5) * 12);
  };
  const leave = () => { rx.set(0); ry.set(0); };
  return (
    <motion.button type="button" layout="position" className={`ss-card${selected ? ' is-on' : ''}`} aria-pressed={selected}
      onClick={() => onPick(s.id)} onPointerMove={move} onPointerLeave={leave}
      initial={{ opacity: 0, y: 40, scale: 0.95, filter: 'blur(8px)' }}
      animate={{ opacity: dim ? 0.55 : 1, y: 0, scale: 1, filter: 'blur(0px)' }}
      exit={{ opacity: 0, scale: 0.94, filter: 'blur(6px)', transition: { duration: 0.18 } }}
      transition={{ duration: 0.7, ease: EASE, delay: first ? 0.28 + Math.pow(i, 0.82) * 0.045 : Math.min(i, 8) * 0.025, opacity: { duration: 0.4 } }}
      whileHover={still ? undefined : { y: -6 }} whileTap={{ scale: 0.97 }}>
      <motion.span className="ss-tilt" style={{ rotateX: srx, rotateY: sry, transformPerspective: 700 }}>
        <Art s={s} />
        <motion.i className="ss-glare" style={{ background: glare }} />
        {selected && <motion.span layoutId="ss-ring" className="ss-ring" transition={{ type: 'spring', bounce: 0.22, duration: 0.55 }} />}
        <AnimatePresence>
          {selected && (
            <motion.span key="tick" className="ss-tick" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0, transition: { duration: 0.15 } }} transition={{ type: 'spring', bounce: 0.5, duration: 0.45 }}>
              <Check />
            </motion.span>
          )}
        </AnimatePresence>
      </motion.span>
      <span className="ss-card-t">{s.title}</span>
      <span className="ss-card-d">{s.description}</span>
    </motion.button>
  );
}

function Sheet({ services, filter, setFilter, picked, setPicked, close, still }) {
  const body = useRef(null);
  const closeBtn = useRef(null);
  const [first, setFirst] = useState(true);
  useEffect(() => { closeBtn.current?.focus({ preventScroll: true }); const t = setTimeout(() => setFirst(false), 1600); return () => clearTimeout(t); }, []);
  useEffect(() => { body.current?.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }); }, [filter, still]);
  const chosen = services.find((s) => s.id === picked);
  const counts = { all: services.length, pkg: services.filter((s) => s.group === 'pkg').length, spec: services.filter((s) => s.group === 'spec').length };
  const tabs = [['all', 'All services', 'All'], ['pkg', 'Cleaning packages', 'Packages'], ['spec', 'Specialty services', 'Specialty']];
  const groups = GROUPS.filter((g) => filter === 'all' || filter === g.id);
  let n = 0;

  return (
    <motion.div className="ss-sheet" layoutId="ss-shell" role="dialog" aria-modal="true" aria-labelledby="ss-title" transition={MORPH} style={{ borderRadius: 30 }}>
      <motion.div className="ss-in" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.16, duration: 0.35 } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
        <header className="ss-head">
          <div>
            <motion.p className="ss-kick" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25, duration: 0.6, ease: EASE }}>
              <span className="ss-dot" />The Cleanse catalogue · <CountUp to={services.length} from={0} duration={1} delay={0.3} /> services
            </motion.p>
            <h2 className="ss-title" id="ss-title">
              {['Every', 'service', 'we', 'offer.'].map((w, i) => (
                <span key={w} className="ss-w"><motion.span initial={{ y: '110%' }} animate={{ y: '0%' }} transition={{ duration: 0.85, ease: EASE, delay: 0.22 + i * 0.05 }}>{w}</motion.span></span>
              ))}{' '}
              <span className="ss-w"><motion.em initial={{ y: '110%' }} animate={{ y: '0%' }} transition={{ duration: 0.85, ease: EASE, delay: 0.46 }}>Pick one to begin.</motion.em></span>
            </h2>
          </div>
          <motion.button ref={closeBtn} type="button" className="ss-x" onClick={close} aria-label="Close the services" whileHover={still ? undefined : { rotate: 90 }} whileTap={{ scale: 0.9 }} transition={{ type: 'spring', bounce: 0.4, duration: 0.4 }}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </motion.button>
        </header>

        <motion.nav className="ss-tabs" aria-label="Filter services" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.36, duration: 0.5, ease: EASE }}>
          {tabs.map(([id, label, short]) => (
            <button key={id} type="button" className={filter === id ? 'is-on' : ''} aria-pressed={filter === id} aria-label={`${label}, ${counts[id]}`} onClick={() => setFilter(id)}>
              {filter === id && <motion.span layoutId="ss-pill" className="ss-pill" transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }} />}
              <span className="ss-tab-l" aria-hidden="true"><span className="is-long">{label}</span><span className="is-short">{short}</span></span><span className="ss-tab-n" aria-hidden="true">{counts[id]}</span>
            </button>
          ))}
        </motion.nav>

        <div className="ss-body" ref={body} data-lenis-prevent>
          <LayoutGroup>
            {groups.map((g) => (
              <section key={g.id} className="ss-group" aria-label={g.label}>
                <motion.h3 layout="position" className="ss-group-h" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: first ? 0.3 : 0, duration: 0.4 }}>
                  <span>{g.label}</span><em>{g.note}</em><i />
                </motion.h3>
                <motion.div layout className="ss-grid">
                  <AnimatePresence mode="popLayout">
                    {services.filter((s) => s.group === g.id).map((s) => (
                      <Card key={s.id} s={s} i={n++} first={first} still={still} selected={picked === s.id} dim={Boolean(picked) && picked !== s.id} onPick={(id) => setPicked(id === picked ? null : id)} />
                    ))}
                  </AnimatePresence>
                </motion.div>
              </section>
            ))}
          </LayoutGroup>
        </div>

        {/* the tray: the choice, and the way into the booking page */}
        <div className="ss-tray-wrap">
          <AnimatePresence mode="wait" initial={false}>
            {chosen ? (
              <motion.div key="tray" className="ss-tray" initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 90, opacity: 0, transition: { duration: 0.2 } }} transition={{ type: 'spring', bounce: 0.25, duration: 0.6 }}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={chosen.id} className="ss-tray-art" initial={{ scale: 0.6, rotate: -10, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={{ type: 'spring', bounce: 0.4, duration: 0.5 }}>
                    <Art s={chosen} />
                  </motion.span>
                </AnimatePresence>
                <div className="ss-tray-t">
                  <small>{chosen.group === 'pkg' ? 'Cleaning package · instant estimate' : 'Specialty service · quoted by our team'}</small>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.b key={chosen.id} initial={{ y: 18, opacity: 0, filter: 'blur(4px)' }} animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }} exit={{ y: -18, opacity: 0, filter: 'blur(4px)' }} transition={{ duration: 0.35, ease: EASE }}>{chosen.title}</motion.b>
                  </AnimatePresence>
                </div>
                <ClickSpark sparkColor="#d9a441" sparkCount={9} sparkRadius={30} sparkSize={11} duration={450} style={{ width: 'auto', height: 'auto', display: 'inline-block' }}>
                  <a className="ss-go" href={`/book.html?service=${encodeURIComponent(chosen.id)}`}>
                    <span>Continue to booking</span><span className="ss-go-a"><Arrow /></span>
                  </a>
                </ClickSpark>
              </motion.div>
            ) : (
              <motion.p key="hint" className="ss-hint" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12, transition: { duration: 0.15 } }} transition={{ duration: 0.4, ease: EASE, delay: 0.5 }}>
                <span className="ss-hint-i" aria-hidden="true"><i /></span>Choose a service to continue to booking.
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function ServiceStudio({ services, fine, still }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const [picked, setPicked] = useState(null);
  const trigger = useRef(null);
  const spec = useMemo(() => services.filter((s) => s.group === 'spec'), [services]);
  const peek = spec.slice(0, 3);

  // while it is open the page underneath stays put (Lenis paused, no scrollbar jump), Escape closes it
  useEffect(() => {
    if (!open) return undefined;
    const root = document.documentElement;
    const gap = innerWidth - root.clientWidth;
    root.style.overflow = 'hidden'; root.style.paddingRight = `${gap}px`;
    window.__lenis?.stop();
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('keydown', key);
    return () => {
      root.style.overflow = ''; root.style.paddingRight = '';
      window.__lenis?.start();
      removeEventListener('keydown', key);
      requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
    };
  }, [open]);

  const button = (
    <motion.button ref={trigger} type="button" className="ss-trigger" layoutId="ss-shell" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}
      style={{ borderRadius: 999 }} transition={MORPH} whileHover={still ? undefined : 'hover'} whileTap={{ scale: 0.96 }} initial={false}>
      <motion.span className="ss-trigger-in" layout="position">
        <span className="ss-trigger-l">See all services &amp; book</span>
        <span className="ss-peek" aria-hidden="true">
          {peek.map((s, i) => (
            <motion.span key={s.id} className="ss-peek-t" variants={{ hover: { x: (i - 1) * 9, y: i === 1 ? -6 : -2, rotate: (i - 1) * 14 } }} style={{ rotate: (i - 1) * 7 }} transition={{ type: 'spring', bounce: 0.45, duration: 0.5 }}>
              <Art s={s} />
            </motion.span>
          ))}
          <motion.b variants={{ hover: { scale: 1.12 } }} transition={{ type: 'spring', bounce: 0.5, duration: 0.4 }}>+{spec.length}</motion.b>
        </span>
      </motion.span>
      {!still && <span className="ss-sheen" aria-hidden="true" />}
    </motion.button>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="ss-cta">
        <div className="ss-slot">
          {/* the button keeps its place while it is open, so the page does not jump */}
          {!open ? (fine && !still ? <Magnet padding={60} magnetStrength={6} style={{ display: 'inline-block' }}>{button}</Magnet> : button) : <span className="ss-ghost" aria-hidden="true" />}
        </div>
        <motion.p className="ss-note" initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 1 }} transition={{ duration: 0.6, ease: EASE, delay: 0.25 }}>
          <span className="ss-note-dot" aria-hidden="true" />Explore our specialty services too.
        </motion.p>
      </div>
      {createPortal(
        <AnimatePresence>
          {open && (
            <div className="ss-layer" key="layer">
              <motion.div className="ss-backdrop" onClick={() => setOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }} transition={{ duration: 0.4 }} />
              <Sheet services={services} filter={filter} setFilter={setFilter} picked={picked} setPicked={setPicked} close={() => setOpen(false)} still={still} />
            </div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </MotionConfig>
  );
}
