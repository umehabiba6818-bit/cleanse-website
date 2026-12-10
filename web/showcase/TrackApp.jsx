/* The Cleanse app on the day of the clean (2026-12-07), for the showcase's "On the day" scenes: the customer's
 * "Today's clean" screen, in the app's own light theme (the same type, colours and step dots as Personalize):
 *   - booking updates as notifications (confirmed, on the way, arrived) and a four-step status: Confirmed, On the way,
 *     Arrived, Cleaning;
 *   - the cleaner's card, with a "Message our team" button;
 *   - live location on a map: the route, the cleaner's marker moving along it, the arrival time counting down;
 *   - the chat, with the Cleanse team, who pass messages on to the cleaner;
 *   - a call to the Cleanse team, who let the cleaner know (2026-12-07, the owner: cleaners and clients have no direct
 *     link and never call each other; Cleanse is always in the middle);
 *   - arrival, with the cleaning equipment verified.
 * The owner listed these features (live location tracking, in-app chat, calling and messaging, verified
 * equipment, cleaner information and booking updates); there are no screenshots of these screens yet, so they follow
 * the style of the screens we do have. Swap in the real layout when screenshots arrive.
 *
 * Laid out at the iPhone's real size (393 x 852 points), like PhoneApp and LiveApp, and driven by the day track `d`.
 */
import { AnimatePresence, motion, useTransform } from 'framer-motion';
import { APP_H, APP_W, StatusBar } from './PhoneApp.jsx';

const EASE = [0.23, 1, 0.32, 1];
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (v, [a, b]) => clamp01((v - a) / (b - a));
const io = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* the day track (fractions of its own part of the story) */
export const D = {
  push: [0.02, 0.1], // the "Today's clean" screen pushes in over Personalize
  confirmed: 0.11, card: [0.13, 0.2], // booking confirmed; the cleaner's card rises
  onway: 0.26, route: [0.27, 0.34], drive1: [0.32, 0.5], // on the way: the route draws, the marker drives
  chatIn: [0.54, 0.585], m1: 0.595, type: [0.61, 0.645], m2: 0.652, m3: 0.685, // the private chat
  callTap: [0.703, 0.713], callIn: [0.715, 0.75], tick: [0.75, 0.81], // the private call
  callOut: [0.835, 0.86], chatOut: [0.852, 0.885], drive2: [0.875, 0.93], arrived: 0.93, equip: [0.94, 0.965],
};
// the chat is with the Cleanse team, never the cleaner (the owner, 2026-12-07: cleaners cannot message clients)
export const MSGS = [
  { at: D.m1, me: false, text: 'Hi! Your cleaner is about 4 minutes away. Anything we can pass on?' },
  { at: D.m2, me: true, text: 'Yes please, they can park in the driveway.' },
  { at: D.m3, me: false, text: "Done! We've let your cleaner know." },
];
export const EQUIP = ['Vacuum', 'Mop', 'Supplies'];

/* the route, in map units (0–100 across, 0–100 down), shared by the phone's map and the stage's */
export const ROUTE = [[8, 88], [8, 62], [34, 62], [46, 44], [72, 44], [72, 22], [88, 22]];
export const HOME = ROUTE[ROUTE.length - 1];
const LENS = ROUTE.slice(1).map(([x, y], i) => Math.hypot(x - ROUTE[i][0], y - ROUTE[i][1]));
const TOTAL = LENS.reduce((a, b) => a + b, 0);
export function routeAt(t) {
  let left = clamp01(t) * TOTAL;
  for (let i = 0; i < LENS.length; i++) {
    if (left <= LENS[i] || i === LENS.length - 1) {
      const k = LENS[i] ? Math.min(1, left / LENS[i]) : 0;
      const [x0, y0] = ROUTE[i], [x1, y1] = ROUTE[i + 1];
      return { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k };
    }
    left -= LENS[i];
  }
  return { x: HOME[0], y: HOME[1] };
}
// how far along the route the cleaner is: most of the way before the chat, the rest after the call
export const carT = (d) => 0.72 * io(seg(d, D.drive1)) + 0.28 * io(seg(d, D.drive2));
export const etaOf = (d) => Math.max(1, Math.round(14 * (1 - carT(d))));
export const routeD = (sx, sy, ox = 0, oy = 0) => ROUTE.map(([x, y], i) => `${i ? 'L' : 'M'}${(ox + x * sx).toFixed(1)} ${(oy + y * sy).toFixed(1)}`).join(' ');

export const Ti = {
  back: <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5-7 7 7 7" /></svg>,
  chat: (s = 20) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round"><path d="M4 5.5h16v10.5H9.5L5 19.5V16H4z" /></svg>,
  phone: (s = 20) => <svg viewBox="0 0 24 24" width={s} height={s} fill="currentColor"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" /></svg>,
  lock: (s = 12) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></svg>,
  check: (s = 12) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>,
  person: (s = 26) => <svg viewBox="0 0 24 24" width={s} height={s} fill="currentColor"><circle cx="12" cy="8.2" r="4.2" /><path d="M3.8 20.5c.9-4.3 4.2-6.6 8.2-6.6s7.3 2.3 8.2 6.6z" /></svg>,
  house: (s = 16) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round"><path d="M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5" /></svg>,
  nav: (s = 16) => <svg viewBox="0 0 24 24" width={s} height={s} fill="currentColor"><path d="M12 2.5 19.5 21 12 16.8 4.5 21z" /></svg>,
  send: <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" /></svg>,
  mute: <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M4 4l16 16" /></svg>,
  speaker: <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round"><path d="M4 9.5h4l5-4v13l-5-4H4z" /><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11" /></svg>,
  clock: (s = 14) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>,
};

/* the phone's map, in points */
const MAP = { top: 170, h: 460, sx: 3.93, sy: 4.1, oy: 14 };
const STREETS_V = [8, 34, 52, 72, 88];
const STREETS_H = [22, 44, 62, 80];
const STEPS = ['Confirmed', 'On the way', 'Arrived', 'Cleaning'];
const NOTES = [
  { key: 'c', from: D.confirmed, to: 0.245, title: 'Booking confirmed', text: 'Your cleaner is assigned for today at 10:00 AM.' },
  { key: 'w', from: D.onway, to: 0.45, title: 'Your cleaner is on the way', text: 'Arriving in about 14 min. Follow along live.' },
  { key: 'a', from: D.arrived, to: 2, title: 'Your cleaner has arrived', text: 'Equipment checked and ready. Your clean is starting.' },
];

/* Everything this screen (and DayStage.jsx) decides from `d` while rendering, as one string (2026-12-10, speed). The
   showcase re-renders only when this changes, not on every frame; the moving parts follow `dsp` on their own. Keep it in
   step with the render below: a value read from `d` that is missing here would show late. */
export const trackSig = (d) => {
  const note = NOTES.find((n) => d >= n.from && d < n.to);
  return [
    d >= D.arrived ? 2 : d >= D.onway ? 1 : 0, etaOf(d), note ? note.key : '', Math.round(MSGS[1].text.length * seg(d, D.type)),
    +(d >= D.type[0] && d < D.m2), +(d >= D.m2 + 0.012 && d < D.m3), +(d >= D.chatIn[0] - 0.014 && d < D.chatIn[0]),
    1 + Math.floor(6 * seg(d, D.tick)), +(d >= D.callTap[0] && d < D.callTap[1]), +(d >= D.chatIn[0] && d < D.chatOut[1]),
    +(d >= D.callIn[0] && d < D.callOut[1]), +(d >= D.card[0]), +(d >= D.equip[0]), MSGS.filter((m) => d >= m.at).length,
    +(d >= D.m2 - 0.008 && d < D.m2),
  ].join(',');
};

export default function TrackApp({ d, dsp, still }) {
  const x = useTransform(dsp, (v) => `${100 * (1 - io(seg(v, D.push)))}%`);
  // the cleaner's marker and the line already driven
  const t = useTransform(dsp, carT);
  const mx = useTransform(t, (v) => routeAt(v).x * MAP.sx - 17);
  const my = useTransform(t, (v) => MAP.oy + routeAt(v).y * MAP.sy - 17);
  const routeIn = useTransform(dsp, (v) => (still ? 1 : io(seg(v, D.route))));
  const chatY = useTransform(dsp, (v) => `${100 * (1 - io(seg(v, D.chatIn)) + io(seg(v, D.chatOut)))}%`);
  const callY = useTransform(dsp, (v) => `${100 * (1 - io(seg(v, D.callIn)) + io(seg(v, D.callOut)))}%`);
  const step = d >= D.arrived ? 2 : d >= D.onway ? 1 : 0;
  const onway = d >= D.onway && d < D.arrived, arrived = d >= D.arrived;
  const eta = etaOf(d);
  const note = NOTES.find((n) => d >= n.from && d < n.to);
  const chars = Math.round(MSGS[1].text.length * seg(d, D.type));
  const typing = d >= D.type[0] && d < D.m2;
  const teamTyping = d >= D.m2 + 0.012 && d < D.m3;
  const teamPress = d >= D.chatIn[0] - 0.014 && d < D.chatIn[0];
  const secs = 1 + Math.floor(6 * seg(d, D.tick));
  const callPress = d >= D.callTap[0] && d < D.callTap[1];
  const chatOpen = d >= D.chatIn[0] && d < D.chatOut[1];
  const callOpen = d >= D.callIn[0] && d < D.callOut[1];

  return (
    <motion.div className="ta" style={{ width: APP_W, height: APP_H, x }} aria-hidden="true">
      <StatusBar />
      <div className="pa-bar"><span className="pa-back ta-back">{Ti.back}</span><b>Today's clean</b></div>
      <ol className="ta-steps">
        {STEPS.map((s, i) => (
          <li key={s} className={i < step ? 'is-done' : i === step ? 'is-on' : ''}>
            {i > 0 && <span className={`ta-step-l${i <= step ? ' is-on' : ''}`} />}
            <i>{i < step ? Ti.check(11) : i + 1}</i><span>{s}</span>
          </li>
        ))}
      </ol>

      {/* the map: streets, the route, home and the cleaner's live position */}
      <div className="ta-map" style={{ top: MAP.top, height: MAP.h }}>
        <svg width={APP_W} height={MAP.h} viewBox={`0 0 ${APP_W} ${MAP.h}`}>
          <rect x="196" y="250" width="70" height="56" rx="6" className="ta-park" />
          <rect x="40" y="110" width="78" height="66" rx="6" className="ta-park" />
          <rect x="300" y="300" width="80" height="120" rx="8" className="ta-water" />
          {STREETS_V.map((u) => <line key={`v${u}`} x1={u * MAP.sx} y1="0" x2={u * MAP.sx} y2={MAP.h} className="ta-road" />)}
          {STREETS_H.map((v) => <line key={`h${v}`} x1="0" y1={MAP.oy + v * MAP.sy} x2={APP_W} y2={MAP.oy + v * MAP.sy} className="ta-road" />)}
          <line x1={20 * MAP.sx} y1={MAP.oy + 80 * MAP.sy} x2={58 * MAP.sx} y2={MAP.oy + 26 * MAP.sy} className="ta-road" />
          <motion.path d={routeD(MAP.sx, MAP.sy, 0, MAP.oy)} className="ta-route" style={{ pathLength: routeIn }} />
          <motion.path d={routeD(MAP.sx, MAP.sy, 0, MAP.oy)} className="ta-driven" style={{ pathLength: t }} />
        </svg>
        <span className={`ta-home${arrived ? ' is-on' : ''}`} style={{ left: HOME[0] * MAP.sx - 17, top: MAP.oy + HOME[1] * MAP.sy - 17 }}>{Ti.house(16)}</span>
        <motion.span className={`ta-car${onway ? ' is-moving' : ''}`} style={{ x: mx, y: my, opacity: routeIn }}>{Ti.nav(15)}</motion.span>
        <div className={`ta-eta${onway ? ' is-live' : arrived ? ' is-ok' : ''}`}>
          <i />{arrived ? 'Arrived' : onway ? <>Arriving in <b>{eta} min</b></> : 'Today · 10:00 AM'}
        </div>
      </div>

      {/* the cleaner's card */}
      <motion.div className="ta-sheet" initial={false} animate={{ y: d >= D.card[0] || still ? 0 : 120, opacity: d >= D.card[0] || still ? 1 : 0 }} transition={{ duration: still ? 0 : 0.6, ease: EASE }}>
        <i className="ta-grab" />
        <div className="ta-who">
          <span className="ta-av">{Ti.person(26)}<i className="ta-av-ok">{Ti.check(9)}</i></span>
          <div className="ta-who-t">
            <b>Your cleaner</b>
            <span>{arrived ? 'Arrived at your home' : onway ? `On the way · ${eta} min away` : 'Assigned to your booking · Today, 10:00 AM'}</span>
          </div>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          {d >= D.equip[0] ? (
            <motion.div key="eq" className="ta-row is-equip" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: EASE }}>
              <b>Equipment verified</b>
              <span className="ta-chips">{EQUIP.map((e, i) => <motion.em key={e} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35, ease: EASE, delay: still ? 0 : 0.12 + i * 0.12 }}>{Ti.check(10)}{e}</motion.em>)}</span>
            </motion.div>
          ) : (
            <motion.div key="up" className="ta-row" exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
              <span className="ta-live-dot" /><span className="ta-row-t">Booking updates are on.</span>
              {/* messages go to the Cleanse team, who pass them on to the cleaner */}
              <motion.span className="ta-teambtn" animate={{ scale: teamPress ? 0.92 : 1 }} transition={{ duration: 0.16 }}>{Ti.chat(15)}Message our team</motion.span>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* booking updates: a notification drops in from the top */}
      <AnimatePresence>
        {note && (
          <motion.div key={note.key} className="ta-note" initial={{ y: -110, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -110, opacity: 0 }} transition={{ duration: still ? 0 : 0.55, ease: EASE }}>
            <span className="ta-note-ico">C</span>
            <div><p><b>Cleanse</b><small>now</small></p><b>{note.title}</b><span>{note.text}</span></div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* the private chat */}
      <motion.div className="ta-chat" style={{ y: chatY, visibility: chatOpen ? 'visible' : 'hidden' }}>
        <div className="ta-chat-h">
          <span className="ta-av is-sm is-brand">C</span>
          <div><b>Cleanse team</b><span>{Ti.lock(11)}We pass it on to your cleaner</span></div>
          {/* calls go to the Cleanse team too, never to the cleaner */}
          <motion.span className="ta-round is-call" animate={{ scale: callPress ? 0.86 : 1 }} transition={{ duration: 0.16 }}>{Ti.phone(18)}</motion.span>
        </div>
        <div className="ta-msgs">
          <p className="ta-day">Today</p>
          <AnimatePresence initial={false}>
            {MSGS.filter((m) => d >= m.at).map((m) => (
              <motion.p key={m.text} className={`ta-msg${m.me ? ' is-me' : ''}`} initial={{ opacity: 0, y: 12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: still ? 0 : 0.4, ease: EASE }}>{m.text}</motion.p>
            ))}
            {teamTyping && <motion.p key="dots" className="ta-msg ta-dots" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}><i /><i /><i /></motion.p>}
          </AnimatePresence>
        </div>
        <div className="ta-input">
          <span className={`ta-field${typing ? ' is-focus' : ''}`}>{typing && chars ? MSGS[1].text.slice(0, chars) : <em>Message</em>}{typing && <i className="la-caret" />}</span>
          <motion.span className="ta-send" animate={{ scale: d >= D.m2 - 0.008 && d < D.m2 ? 0.86 : 1 }} transition={{ duration: 0.16 }}>{Ti.send}</motion.span>
        </div>
      </motion.div>

      {/* the call: to the Cleanse team, who pass it on to the cleaner */}
      <motion.div className="ta-call" style={{ y: callY, visibility: callOpen ? 'visible' : 'hidden' }}>
        <p className="ta-call-k">{Ti.phone(12)}Calling Cleanse</p>
        <span className="ta-call-av is-brand">C<i /><i /></span>
        <b className="ta-call-n">Cleanse team</b>
        <span className="ta-call-t">00:0{secs}</span>
        <span className="ta-call-chip">{Ti.check(12)}We'll let your cleaner know</span>
        <div className="ta-call-btns">
          <span><i>{Ti.mute}</i>Mute</span>
          <span><i>{Ti.speaker}</i>Speaker</span>
          <span className="is-end"><i>{Ti.phone(26)}</i>End</span>
        </div>
      </motion.div>
      <span className="pa-home" />
    </motion.div>
  );
}
