/* The "On the day" scenes, outside the phone (website illustration, not an app screen), 2026-12-07:
 *   - a night map fills the stage behind the phone: the streets, the cleaner's route drawing itself, their marker
 *     moving along it in step with the phone's map, and home, which lights up on arrival;
 *   - computers and tablets: the chat's messages, the call to the Cleanse team and the verified equipment, set large beside the
 *     phone. On a phone the screen itself tells it.
 */
import { motion, useTransform } from 'framer-motion';
import { D, EQUIP, HOME, MSGS, Ti, carT, routeAt, routeD } from './TrackApp.jsx';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (v, [a, b]) => clamp01((v - a) / (b - a));
const io = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// the map's units (0–100) on the stage: right of the words on a computer, across the screen on a phone
function frame(g) {
  if (g.mobile) { const top = g.top, h = g.H - top - g.pad; return { ox: g.W * 0.06, oy: top + h * 0.06, sx: (g.W * 0.88) / 100, sy: (h * 0.86) / 100 }; }
  return { ox: g.W * 0.4, oy: g.H * 0.12, sx: (g.W * 0.55) / 100, sy: (g.H * 0.76) / 100 };
}
const GRID_V = [-62, -40, -18, 8, 34, 52, 72, 88, 106, 124];
const GRID_H = [-14, 4, 22, 44, 62, 80, 98, 116];

export default function DayStage({ dsp, d, g, lsp, still }) {
  const f = frame(g);
  const X = (u) => f.ox + u * f.sx, Y = (v) => f.oy + v * f.sy;
  // the ground takes over from the before/after photo, and hands over to the live gallery's
  const ground = useTransform([dsp, lsp], ([v, l]) => Math.min(seg(v, [0, 0.06]), 1 - seg(l, [0.02, 0.07])));
  const routeIn = useTransform(dsp, (v) => (still ? 1 : io(seg(v, D.route))));
  const t = useTransform(dsp, carT);
  const cx = useTransform(t, (v) => X(routeAt(v).x)), cy = useTransform(t, (v) => Y(routeAt(v).y));
  // while you chat and call, the map steps back
  const mapDim = useTransform(dsp, (v) => 1 - 0.55 * Math.min(seg(v, D.chatIn), 1 - seg(v, D.chatOut)));
  const arrived = d >= D.arrived;

  // computers: the conversation, the call and the equipment beside the phone
  const side = { left: g.W * 0.665, width: g.W * 0.3 };
  const chatOp = useTransform(dsp, (v) => Math.min(seg(v, [D.chatIn[0] + 0.01, D.chatIn[1]]), 1 - seg(v, D.chatOut)));
  const msgOp = (at) => (v) => seg(v, [at, at + 0.012]);
  const m0 = useTransform(dsp, msgOp(MSGS[0].at)), m1 = useTransform(dsp, msgOp(MSGS[1].at)), m2 = useTransform(dsp, msgOp(MSGS[2].at));
  const mOps = [m0, m1, m2];
  const msgDim = useTransform(dsp, (v) => 1 - 0.78 * Math.min(seg(v, D.callIn), 1 - seg(v, D.callOut)));
  const callOp = useTransform(dsp, (v) => Math.min(seg(v, [D.callIn[0] + 0.01, D.callIn[1]]), 1 - seg(v, D.callOut)));
  const callY = useTransform(callOp, (o) => (still ? 0 : (1 - o) * 16));
  const secs = 1 + Math.floor(6 * seg(d, D.tick));
  const eqOp = useTransform(dsp, (v) => seg(v, D.equip));

  return (
    <motion.div className="ap-day" style={{ opacity: ground }} aria-hidden="true">
      <motion.svg className="ap-day-map" width={g.W} height={g.H} style={{ opacity: mapDim }}>
        {GRID_V.map((u) => <line key={`v${u}`} x1={X(u)} y1="0" x2={X(u)} y2={g.H} />)}
        {GRID_H.map((v) => <line key={`h${v}`} x1="0" y1={Y(v)} x2={g.W} y2={Y(v)} />)}
        <line x1={X(20)} y1={Y(80)} x2={X(58)} y2={Y(26)} />
        <motion.path className="ap-day-route" d={routeD(f.sx, f.sy, f.ox, f.oy)} style={{ opacity: routeIn }} />
        <motion.path className="ap-day-driven" d={routeD(f.sx, f.sy, f.ox, f.oy)} style={{ pathLength: t }} />
        <g className={`ap-day-home${arrived ? ' is-on' : ''}`} transform={`translate(${X(HOME[0])} ${Y(HOME[1])})`}>
          {arrived && !still && <><circle className="ap-day-ring" r="22" /><circle className="ap-day-ring is-2" r="22" /></>}
          <circle r="17" />
        </g>
        <motion.g style={{ x: cx, y: cy, opacity: routeIn }}>
          <circle className="ap-day-glow" r="26" />
          <circle className="ap-day-car" r="10" />
        </motion.g>
      </motion.svg>
      <span className={`ap-day-house${arrived ? ' is-on' : ''}`} style={{ left: X(HOME[0]) - 9, top: Y(HOME[1]) - 9 }}>{Ti.house(18)}</span>
      {!g.mobile && (
        <span className={`ap-day-tag${arrived ? ' is-on' : ''}`} style={{ left: X(HOME[0]) + 26, top: Y(HOME[1]) - 13 }}>{arrived ? 'Arrived' : 'Home'}</span>
      )}

      {!g.mobile && (
        <>
          <motion.div className="ap-dchat" style={{ ...side, top: g.H * 0.5, opacity: chatOp }}>
            <p className="ap-kick"><span className="ap-dot" />Message our team · in the app</p>
            <motion.div style={{ opacity: msgDim }}>
              {MSGS.map((m, i) => <motion.p key={m.text} className={`ap-dmsg${m.me ? ' is-me' : ''}`} style={{ opacity: mOps[i] }}>{m.text}</motion.p>)}
            </motion.div>
          </motion.div>
          <motion.div className="ap-dcall" style={{ left: side.left, width: side.width, top: g.H * 0.38, opacity: callOp, y: callY }}>
            <span className="ap-dcall-ico">{Ti.phone(20)}</span>
            <div><b>Cleanse team · 00:0{secs}</b><span>{Ti.check(12)}We pass it on to your cleaner. Your number is never shared.</span></div>
          </motion.div>
          {/* right of the route's last climb, under home, one chip a line */}
          <motion.div className="ap-dequip" style={{ left: X(HOME[0] - 12), top: Y(HOME[1]) + 44, maxWidth: g.W - X(HOME[0] - 12) - 20, opacity: eqOp }}>
            <p className="ap-kick"><span className="ap-dot" />Equipment verified</p>
            <div>{EQUIP.map((e) => <em key={e}>{Ti.check(12)}{e}</em>)}</div>
          </motion.div>
        </>
      )}
    </motion.div>
  );
}
