/* The live chapters, outside the phone (website illustration, not app screens):
 *   - the ground that takes over from the before/after photo;
 *   - the live feed: each photo the cleaner takes leaves the phone and lands on a pile beside it, room by room;
 *   - the fix print: the marked photo (with the customer's loop) leaves the phone, and the cleaner's retake develops
 *     over it, top to bottom, while the loop fades.
 * Desktop and tablet only; on a phone the screen itself tells it.
 */
import { motion, useTransform } from 'framer-motion';
import { FIX, L, MARK_D, ROOMS } from './LiveApp.jsx';
import { useNear } from './near.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (v, [a, b]) => clamp01((v - a) / (b - a));
const io = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

const FEED = ROOMS.flatMap((r) => [{ src: r.before, label: `${r.name} · Before Photo 1` }, { src: r.after, label: `${r.name} · After Photo 1` }]);
const LAND = 0.03; // how long a photo takes to fly from the phone to the pile
const ROT = [-5, 3, -2, 4, -3, 2];

function FeedCard({ i, lsp, g, from }) {
  const e = L.events[i];
  const calc = (v) => {
    const t = io(seg(v, [e, e + LAND]));
    let d = 0; for (let j = i + 1; j < FEED.length; j++) d += io(seg(v, [L.events[j], L.events[j] + LAND]));
    const pile = { x: g.W * 0.79, y: g.H * 0.47 };
    let x = lerp(from.x, pile.x, t), y = lerp(from.y, pile.y - 8, t) + d * 22, s = lerp(0.3, 1, t) * Math.pow(0.93, d);
    let o = v < e ? 0 : Math.min(1, t * 4) * clamp01(1 - (d - 1.6) / 1.2);
    // the pile goes back into the phone as the next chapter starts
    const out = io(seg(v, [0.352, 0.392]));
    if (out > 0) { x = lerp(x, from.x, out); y = lerp(y, from.y, out); s = lerp(s, 0.2, out); o = lerp(o, 0, out); }
    return { x: x - g.card.w / 2, y: y - g.card.h / 2, s, o, r: lerp(0, ROT[i], t) };
  };
  const x = useTransform(lsp, (v) => calc(v).x), y = useTransform(lsp, (v) => calc(v).y);
  const scale = useTransform(lsp, (v) => calc(v).s), opacity = useTransform(lsp, (v) => calc(v).o), rotate = useTransform(lsp, (v) => calc(v).r);
  const live = useTransform(lsp, (v) => (v >= e && (i === FEED.length - 1 || v < L.events[i + 1]) ? 1 : 0));
  const near = useNear(); // the photo loads once the visitor heads for the showcase (near.js)
  return (
    <motion.figure className="ap-card ap-feed" style={{ x, y, scale, opacity, rotate, width: g.card.w, height: g.card.h, zIndex: 10 + i }}>
      {near && <img src={FEED[i].src} alt="" draggable="false" />}
      <figcaption><motion.i style={{ opacity: live }} />{FEED[i].label}</figcaption>
    </motion.figure>
  );
}

export default function LiveStage({ lsp, q, g, cover, still }) {
  const from = { x: g.cx + g.W * 0.03, y: g.cy };
  /* the fix print */
  const pw = Math.min(g.W * 0.19, 290), ph = (pw * FIX.h) / FIX.w;
  const at = { x: g.W * 0.785, y: g.H * 0.45 };
  const fly = (v) => io(seg(v, [L.card - 0.004, L.card + 0.04]));
  const leave = (v) => io(seg(v, [0.9, 0.96]));
  const px = useTransform(lsp, (v) => lerp(from.x, at.x, fly(v)) - pw / 2);
  const py = useTransform(lsp, (v) => lerp(from.y, at.y, fly(v)) - ph / 2 + leave(v) * 40);
  const ps = useTransform(lsp, (v) => lerp(0.3, 1, fly(v)));
  const pr = useTransform(lsp, (v) => lerp(0, -2.5, fly(v)));
  const pOp = useTransform(lsp, (v) => (v < L.card - 0.004 ? 0 : Math.min(1, fly(v) * 3)) * (1 - leave(v)));
  const dev = useTransform(lsp, (v) => `inset(0 0 ${100 * (1 - io(seg(v, L.swap)))}% 0)`);
  const devEdge = useTransform(lsp, (v) => `${100 * io(seg(v, L.swap))}%`);
  const devEdgeOp = useTransform(lsp, (v) => (v > L.swap[0] && v < L.swap[1] ? 1 : 0));
  const ring = useTransform(lsp, (v) => 1 - seg(v, [L.swap[0] + 0.006, L.swap[1] - 0.004]));
  const noteOp = useTransform(lsp, (v) => seg(v, [L.card + 0.03, L.card + 0.05]) * (1 - leave(v)));
  const fixed = q >= L.updated;
  const near = useNear(); // the fix photos load once the visitor heads for the showcase (near.js)

  return (
    <>
      <motion.div className="ap-lg" style={{ opacity: cover }} aria-hidden="true" />
      {!g.mobile && (
        <div aria-hidden="true">
          {FEED.map((_, i) => <FeedCard key={i} i={i} lsp={lsp} g={g} from={from} />)}
          <motion.figure className="ap-card ap-fixprint" style={{ x: px, y: py, scale: ps, rotate: pr, opacity: pOp, width: pw, height: ph }}>
            {near && <img src={FIX.src} alt="" draggable="false" />}
            <svg viewBox={`0 0 ${FIX.w} ${FIX.h}`} preserveAspectRatio="none"><motion.path d={MARK_D} style={{ opacity: ring }} /></svg>
            {near && <motion.img className="ap-fix-dev" src={FIX.retake} alt="" draggable="false" style={{ clipPath: dev }} />}
            {!still && <motion.i className="ap-fix-edge" style={{ top: devEdge, opacity: devEdgeOp }} />}
            <figcaption className={fixed ? 'is-ok' : ''}><i />{fixed ? 'Photo updated' : 'Fix requested'}</figcaption>
          </motion.figure>
          <motion.div className="ap-fixnote" style={{ opacity: noteOp, left: at.x - pw / 2 - 10, top: at.y + ph / 2 + 30, width: pw + 80 }}>
            <p className="ap-kick"><span className={`ap-dot ${fixed ? '' : 'is-red'}`} />{FIX.label} · Markup</p>
            <p className="ap-fixnote-t">“{FIX.note}”</p>
          </motion.div>
        </div>
      )}
    </>
  );
}
