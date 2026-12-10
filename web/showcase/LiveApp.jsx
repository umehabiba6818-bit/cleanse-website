/* The Cleanse app's "Active Job" screen, rebuilt in HTML from the owner's two screenshots (dark theme), for the
 * showcase's live-tracking and photo-fix chapters. Wording, layout and colours follow those screenshots:
 *   - the header ("Active Job", Minimize) and the four-step job stepper;
 *   - the red banner ("… assigned photo fix remains", "Review next fix");
 *   - "Live photo fixes" ("Shared live gallery · updates while this screen is open") with a fix card:
 *     "Kitchen · After Photo 1 · Markup", Fix Requested / Your correction, the note, "Review required · open the current
 *     marked photo", "1 marked area on the original photo", "View full marked photo", Start fix, Unable,
 *     Capture after photo; and once retaken: "Photo Updated · Awaiting Optional Review", "Submitted and closed fixes ·
 *     retained for your records" and "The retake is already live in the room gallery. Review is optional; it does not
 *     hold up completion.";
 *   - "Job Photos" ("Capture approved customer-request evidence first, then 1 before + 1 after photo for every room.")
 *     and the "rooms fully documented" count.
 * Not in the screenshots, so kept minimal: the room rows under Job Photos and the full-photo markup view (the photo,
 * the drawn mark, the note and its button). The photos are the project's own (public/images/before-after).
 *
 * Laid out at the iPhone's real size (393 x 852 points), like PhoneApp, and driven by the live track progress `q`.
 */
import { AnimatePresence, motion, useTransform } from 'framer-motion';
import { APP_H, APP_W, StatusBar } from './PhoneApp.jsx';

const EASE = [0.23, 1, 0.32, 1];
const IMG = (n) => `/images/before-after/${n}.jpg`;

/* the live track (fractions of its own part of the scroll) */
export const L = {
  push: [0.02, 0.09], // the Active Job screen pushes in over Personalize
  steps: 0.11, // the job moves on to its last stage
  events: [0.15, 0.182, 0.214, 0.246, 0.278, 0.31], // a photo arrives: kitchen, bathroom, bedroom (before, after)
  tap: [0.392, 0.408], open: [0.4, 0.44], // the kitchen's after photo is opened
  draw: [0.455, 0.545], marked: 0.55, type: [0.556, 0.6], send: [0.6, 0.612], close: [0.612, 0.645],
  card: 0.638, start: [0.684, 0.696], capture: 0.73, swap: [0.73, 0.765], updated: 0.775,
};

export const ROOMS = [
  { name: 'Kitchen', before: IMG('kitchen-before'), after: IMG('kitchen-sink-before') },
  { name: 'Bathroom', before: IMG('bathroom-before'), after: IMG('bathroom-after') },
  { name: 'Bedroom', before: IMG('bedroom-before'), after: IMG('bedroom-after') },
];
// the photo that gets marked: the counter and the tap are done, the basin is not. The retake is the real after photo.
export const FIX = { src: IMG('kitchen-sink-before'), retake: IMG('kitchen-sink-after'), w: 309, h: 418, label: 'Kitchen · After Photo 1', note: 'Could you clean this area again?' }; // 2026-12-07: the owner's wording

/* the drawn loop, in the photo's own pixels (the lower 418 px of a 309 x 748 photo): a slightly uneven, overshooting
   circle around the stained basin, the way a finger draws one */
export function markPoint(t) {
  const a = -2.25 + t * 1.12 * 2 * Math.PI;
  const k = 1 + 0.045 * Math.sin(2.6 * a + 0.7) + 0.08 * t;
  const rx = 96 * k, ry = 64 * k, rot = -0.1;
  const x0 = rx * Math.cos(a), y0 = ry * Math.sin(a);
  return { x: 156 + x0 * Math.cos(rot) - y0 * Math.sin(rot), y: 268 + x0 * Math.sin(rot) + y0 * Math.cos(rot) };
}
export const MARK_D = Array.from({ length: 97 }, (_, i) => { const p = markPoint(i / 96); return `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`; }).join(' ');

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (v, [a, b]) => clamp01((v - a) / (b - a));
const io = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const I = {
  min: <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7.5v8M8.5 12.5 12 16l3.5-3.5" /></svg>,
  check: (s = 13) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>,
  frame: <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 9V5h4M16 5h4v4M20 15v4h-4M8 19H4v-4" /></svg>,
  refresh: <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 4v4.5h-4.5" /></svg>,
  expand: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5M4 4l6 6M20 4l-6 6M4 20l6-6M20 20l-6-6" /></svg>,
  close: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>,
  chat: <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor"><path d="M12 3C6.5 3 2 6.9 2 11.7c0 2.6 1.3 4.9 3.4 6.5L4.6 22l4.3-2.2c1 .3 2 .4 3.1.4 5.5 0 10-3.9 10-8.6S17.5 3 12 3z" /><circle cx="7.6" cy="11.7" r="1.4" fill="#12b886" /><circle cx="12" cy="11.7" r="1.4" fill="#12b886" /><circle cx="16.4" cy="11.7" r="1.4" fill="#12b886" /></svg>,
};

/* the marked photo: the picture, cropped to its lower part, with the drawn loop over it */
function Marked({ src, draw = 1, drawOp = 1, className = '' }) {
  return (
    <span className={`la-mk ${className}`}>
      <img src={src} alt="" draggable="false" />
      <svg viewBox={`0 0 ${FIX.w} ${FIX.h}`} preserveAspectRatio="none" aria-hidden="true"><motion.path d={MARK_D} style={{ pathLength: draw, opacity: drawOp }} /></svg>
    </span>
  );
}

function Stepper({ done }) {
  return (
    <div className="la-steps" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className="la-step">
          {i > 0 && <i className={`la-step-l${i <= done ? ' is-on' : ''}`} />}
          <b className={i < done ? 'is-done' : i === done ? 'is-on' : ''}>{i < done && I.check(12)}</b>
        </span>
      ))}
    </div>
  );
}

/* Everything this screen (and LiveStage.jsx) decides from `q` while rendering, as one string (2026-12-10, speed). The
   showcase re-renders only when this changes, not on every frame; the moving parts follow `sq` on their own. Keep it in
   step with the render below: a value read from `q` that is missing here would show late. */
export const liveSig = (q) => [
  L.events.filter((e) => q >= e).length, +(q >= L.card), +(q >= L.updated), +(q >= L.capture), +(q >= L.steps),
  Math.round(FIX.note.length * seg(q, L.type)), +(q >= L.open[0] && q < L.close[1]), +(q >= L.start[0]),
  +(q >= L.start[0] && q < L.start[1]), +(q >= L.capture - 0.012 && q < L.capture), +(q >= L.tap[0] && q < L.tap[1]),
  +(q >= L.marked), +(q >= L.type[0] && q < L.send[1]), +(q >= L.send[0] && q < L.send[1]),
].join(',');

export default function LiveApp({ q, sq, still }) {
  /* the screen pushes in from the right, like any forward step in the app */
  const x = useTransform(sq, (v) => `${100 * (1 - io(seg(v, L.push)))}%`);
  const arrived = L.events.filter((e) => q >= e).length;
  const requested = q >= L.card, fixed = q >= L.updated, retaken = q >= L.capture;
  const rooms = ROOMS.filter((_, i) => arrived >= i * 2 + 2).length;

  /* the full-photo view: it opens from the kitchen's after photo, the loop is drawn with a finger, the note is typed */
  // the view goes dark first, then its contents arrive (and leave first when it closes): never two screens at once
  const vOp = useTransform(sq, (v) => Math.min(seg(v, [L.open[0], L.open[0] + 0.014]), 1 - seg(v, [L.close[1] - 0.014, L.close[1]])));
  const vIn = useTransform(sq, (v) => Math.min(seg(v, [L.open[0] + 0.01, L.open[1]]), 1 - seg(v, [L.close[0], L.close[1] - 0.012])));
  const vScale = useTransform(sq, (v) => (still ? 1 : 0.86 + 0.14 * io(seg(v, L.open)) - 0.1 * io(seg(v, L.close))));
  const draw = useTransform(sq, (v) => seg(v, L.draw));
  const drawOp = useTransform(draw, (t) => (t > 0.004 ? 1 : 0));
  const BOX = 361 / FIX.w; // the photo box is 361 points wide
  const fx = useTransform(draw, (t) => markPoint(t).x * BOX - 23);
  const fy = useTransform(draw, (t) => markPoint(t).y * BOX - 23);
  const fOp = useTransform(sq, (v) => Math.min(seg(v, [L.draw[0] - 0.012, L.draw[0]]), 1 - seg(v, [L.draw[1], L.draw[1] + 0.012])));
  const fScale = useTransform(sq, (v) => 1.25 - 0.25 * seg(v, [L.draw[0] - 0.012, L.draw[0]]) + 0.2 * seg(v, [L.draw[1], L.draw[1] + 0.012]));
  const chars = Math.round(FIX.note.length * seg(q, L.type));
  const viewer = q >= L.open[0] && q < L.close[1];

  const thumb = (i, kind) => (i === 0 && kind === 'after' && retaken ? FIX.retake : ROOMS[i][kind]);

  return (
    <motion.div className="la" style={{ width: APP_W, height: APP_H, x }} aria-hidden="true">
      <StatusBar dark />
      <div className="la-head"><b>Active Job</b><span className="la-min">{I.min}Minimize</span></div>
      <Stepper done={q >= L.steps ? 3 : 2} />
      <div className="la-body">
        <AnimatePresence initial={false}>
          {requested && !fixed && (
            <motion.div key="banner" className="la-banner" initial={{ opacity: 0, height: 0, marginBottom: 0 }} animate={{ opacity: 1, height: 'auto', marginBottom: 12 }} exit={{ opacity: 0, height: 0, marginBottom: 0 }} transition={{ duration: 0.45, ease: EASE }}>
              <div><b>1 assigned photo fix remains</b><span>Review each marked photo and submit its linked retake before completing your work.</span><u>Review next fix</u></div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="la-live">
          <div className="la-live-h">
            <span className="la-ico">{I.frame}</span>
            <div><b>Live photo fixes</b><span>Shared live gallery · updates while this screen is open</span></div>
            <motion.span className="la-ico is-r" animate={{ rotate: (arrived + (requested ? 1 : 0) + (fixed ? 1 : 0)) * 360 }} transition={{ duration: still ? 0 : 0.7, ease: EASE }}>{I.refresh}</motion.span>
          </div>
          <AnimatePresence initial={false}>
            {requested && (
              <motion.div key="fix" className={`la-fix${fixed ? ' is-done' : ''}`} initial={{ opacity: 0, height: 0, marginTop: 0 }} animate={{ opacity: 1, height: 'auto', marginTop: 14 }} exit={{ opacity: 0, height: 0, marginTop: 0 }} transition={{ duration: 0.5, ease: EASE }}>
                <div className="la-fix-in">
                  <AnimatePresence initial={false}>
                    {fixed && <motion.p key="closed" className="la-fix-k" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.4, ease: EASE }}>Submitted and closed fixes · retained for your records</motion.p>}
                  </AnimatePresence>
                  <b className="la-fix-t">{FIX.label} · Markup</b>
                  <div className="la-fix-row">
                    <span className="la-thumb">
                      <AnimatePresence initial={false}>
                        {retaken
                          ? <motion.img key="r" src={FIX.retake} alt="" initial={{ opacity: 0, scale: 1.08 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6, ease: EASE }} />
                          : <motion.span key="m" className="la-thumb-m" exit={{ opacity: 0 }} transition={{ duration: 0.3 }}><Marked src={FIX.src} /></motion.span>}
                      </AnimatePresence>
                      <AnimatePresence>{retaken && !still && <motion.i key="flash" className="la-flash" initial={{ opacity: 0.95 }} animate={{ opacity: 0 }} transition={{ duration: 0.6, ease: 'easeOut' }} />}</AnimatePresence>
                    </span>
                    <div className="la-fix-s">
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.b key={fixed ? 'u' : 'r'} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3, ease: EASE }}>
                          {fixed ? 'Photo Updated · Awaiting Optional Review' : 'Fix Requested'}
                        </motion.b>
                      </AnimatePresence>
                      <span>Your correction</span>
                    </div>
                    <i className={`la-dot${fixed ? ' is-ok' : ''}`} />
                  </div>
                  <p className="la-note">{FIX.note}</p>
                  {!fixed && <p className="la-fine">Review required · open the current marked photo<br />1 marked area on the original photo</p>}
                  <p className="la-view">{I.expand}View full marked photo</p>
                  <AnimatePresence initial={false}>
                    {fixed ? (
                      <motion.p key="ok" className="la-ok" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} transition={{ duration: 0.4, ease: EASE, delay: 0.1 }}>The retake is already live in the room gallery. Review is optional; it does not hold up completion.</motion.p>
                    ) : (
                      <motion.div key="btns" className="la-btns" exit={{ opacity: 0, height: 0, marginTop: 0 }} transition={{ duration: 0.35, ease: EASE }}>
                        <motion.span className={`la-btn is-mint${q >= L.start[0] ? ' is-on' : ''}`} animate={{ scale: q >= L.start[0] && q < L.start[1] ? 0.94 : 1 }} transition={{ duration: 0.16 }}>Start fix</motion.span>
                        <span className="la-btn is-line">Unable</span>
                        <motion.span className="la-btn is-mint is-wide" animate={{ scale: q >= L.capture - 0.012 && q < L.capture ? 0.97 : 1 }} transition={{ duration: 0.16 }}>Capture after photo</motion.span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <h4 className="la-h">Job Photos</h4>
        <p className="la-sub">Capture approved customer-request evidence first, then 1 before + 1 after photo for every room.</p>
        <div className={`la-sum${rooms === ROOMS.length ? ' is-all' : ''}`}>
          <i>{I.check(14)}</i>
          <div><b>{rooms}/{ROOMS.length} rooms fully documented</b>{rooms === ROOMS.length && <span>All required evidence is complete.</span>}</div>
        </div>
        {ROOMS.map((r, i) => (
          <div key={r.name} className="la-room">
            <b>{r.name}</b>
            {['before', 'after'].map((k, j) => {
              const on = arrived > i * 2 + j;
              const press = i === 0 && k === 'after' && q >= L.tap[0] && q < L.tap[1];
              return (
                <motion.span key={k} className={`la-slot${on ? ' is-on' : ''}`} animate={{ scale: press ? 0.9 : 1 }} transition={{ duration: 0.16 }}>
                  <AnimatePresence initial={false}>
                    {on && <motion.img key={thumb(i, k)} src={thumb(i, k)} alt="" initial={{ opacity: 0, scale: 1.25 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: still ? 0 : 0.55, ease: EASE }} />}
                  </AnimatePresence>
                  <em>{k === 'before' ? 'Before' : 'After'}{on && I.check(10)}</em>
                </motion.span>
              );
            })}
          </div>
        ))}
      </div>
      <span className="la-chat">{I.chat}</span>

      {/* the full marked photo: draw around the spot, say what it needs */}
      <motion.div className="la-viewer" style={{ opacity: vOp, visibility: viewer ? 'visible' : 'hidden' }}>
       <motion.div style={{ opacity: vIn, scale: vScale, transformOrigin: '50% 70%' }}>
        <div className="la-viewer-h"><span className="la-x">{I.close}</span><b>{FIX.label}</b></div>
        <div className="la-photo">
          <Marked src={FIX.src} draw={draw} drawOp={drawOp} className="is-big" />
          <motion.span className="la-finger" style={{ x: fx, y: fy, opacity: fOp, scale: fScale }} />
        </div>
        <p className={`la-count${q >= L.marked ? ' is-on' : ''}`}>1 marked area on the original photo</p>
        <div className={`la-input${q >= L.type[0] && q < L.send[1] ? ' is-focus' : ''}`}>
          {chars ? <span>{FIX.note.slice(0, chars)}</span> : null}
          {q >= L.type[0] && q < L.send[1] && <i className="la-caret" />}
        </div>
        <motion.span className="la-send" animate={{ scale: q >= L.send[0] && q < L.send[1] ? 0.96 : 1 }} transition={{ duration: 0.16 }}>Request fix</motion.span>
       </motion.div>
      </motion.div>
      <span className="pa-home la-home" />
    </motion.div>
  );
}
