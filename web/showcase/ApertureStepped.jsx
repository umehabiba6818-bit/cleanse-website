/* Cleanse Cleaning: "Aperture", STEPPED (experimental copy of Aperture.jsx, which is left exactly as it is).
 *
 * 2026-12-07, the app showcase overhaul (the owner: "the transitions move so quickly that visitors miss important
 * parts"; "show the four features"; "make the buttons look like buttons"). The stage, the iPhone and the app screens
 * are unchanged. What changed:
 *   - the story is grouped into the four features the tiles above it name (FEATURES): 01 photos, 02 notes and
 *     instructions, 03 before & after, 04 live markup and corrections. Busy scenes were split so each one shows ONE
 *     thing (13 scenes, was 10), and every scene plays slower (SCENES, ms);
 *   - each scene's words arrive first and its motion follows a beat later (SceneCopy, `lead`), never both at once;
 *   - phones play at the same pace as computers (the 60% tempo and the "hurry" on a second tap are gone). A tap while
 *     a scene plays waits for it to finish, then a short pause, then plays the next one;
 *   - real buttons: Back / Next on every screen size, the four features as buttons with their own progress, "Skip
 *     the demo"; the feature buttons and the tiles' "Watch the demo" cut to a feature with a short fade (cue);
 *   - in feature 04 a label over the phone says whose app is on screen (you, or your cleaner).
 *
 * --- the stepped version's notes ---
 *
 * Same stage, same scenes, same app. Only what moves the story changes:
 *   desktop (mouse / trackpad)  the stage pins and each scroll gesture plays the NEXT scene in full (or the previous one
 *                               when scrolling up). Fast scrolling queues at most one more scene; nothing is skipped.
 *                               At the first or last scene the page simply scrolls on, so the visitor is never held.
 *   touch                       nothing is scrubbed by scrolling; a tap (or a sideways swipe) plays the next scene,
 *                               a back control replays the previous one. Vertical scrolling always leaves the section.
 * See SCENES and useStoryDriver at the end of this file.
 *
 * The camera (2026-11-27): the live camera view is the owner's own video of messy rooms (media/messy-home.mp4), not a
 * still. It plays while the camera waits; on the shutter it stops on the frame on screen, and that same frame is
 * drawn into the camera box inside the phone (the photo just taken), so the pull-back lands on it exactly. When the
 * story moves on, the phone's camera view carries on from that moment; scrolling back lets the camera roll again.
 *
 * --- the original notes ---
 * Cleanse Cleaning: "Aperture" — the app showcase, v3 (lab prototype).
 *
 * The whole story is shot through the app's own camera, on one dark pinned stage:
 *   0 Iris        a circle opens from the light page into the dark stage: a live camera view of a real dirty
 *                 stovetop fills the screen, framed by viewfinder corners, under one line: "Show us what needs attention."
 *   1 Dolly out   the shutter flashes and the camera pulls back: the full-screen view was the camera inside the
 *                 real Cleanse app, on an iPhone. Photos then fan out of "Choose from photo library", counted.
 *   2 Note        one photo becomes a large print; its note writes itself beside it, tied to it by a drawn line.
 *   3 Instruction the special instruction lights up word by word in giant type while the same words are typed
 *                 into the real field on the phone, then added: one note for the whole visit.
 *   4 Proof       a loupe magnifies the real Before & After switch as it turns on, while the whole stage wipes from
 *                 a real before photo to its after.
 *   5 Finale      one sentence with the real photos set inline: what the cleaner already knows before they knock.
 *                 Then the real store links and the existing booking page.
 *
 * Big moves are scrubbed to the scroll (so scrolling back rewinds them); small beats (the flash, the switch,
 * the chapter type) play by themselves when their moment arrives. Inside the phone, only the real app.
 */
import { Fragment, createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, animate, cubicBezier, motion, useMotionTemplate, useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';
import PhoneAppView, { APP_H, APP_W } from './PhoneApp.jsx';
import LAUNDRY from './media/laundry.mp4'; // the owner's laundry-room recording (from Pictures/Laundary recording.mp4)
import MESSY from './media/messy-home.mp4'; // the owner's video of messy rooms (from Pictures/Cleaning_messy_home_areas_95512858.mp4)
import MESSY_POSTER from './media/messy-home-poster.jpg'; // its first frame, shown only until the video can play
const MESSY_RATE = 0.3; // the camera's video plays at 0.3x (the recording moves fast; the owner asked for it slower still, 2026-12-01)
import Counter from './bits/Counter.jsx';
import { focus as focusSound, shutter as shutterSound } from './shutter.js';
import LiveApp, { L, liveSig } from './LiveApp.jsx';
import LiveStage from './LiveStage.jsx';
import TrackApp, { trackSig } from './TrackApp.jsx';
import DayStage from './DayStage.jsx';
import { markNear, useNear } from './near.js';
import './live.css';
import './day.css';

const EASE = [0.23, 1, 0.32, 1];
const APP_STORE = 'https://apps.apple.com/ca/app/cleanse-co/id6759755289';
const PLAY_STORE = 'https://play.google.com/store/apps/details?id=com.magiccleanco.services';
// (the app's other features, listed here until 2026-12-07, are now the "Also in the app" cards under the showcase)
const IMG = (n) => `/images/before-after/${n}.jpg`;
const LIBRARY = [
  { src: IMG('gas-stovetop-before'), alt: 'Gas stovetop with grease around the burners' },
  { src: IMG('shower-tile-before'), alt: 'Shower tiles with soap scum' },
  { src: IMG('oven-before'), alt: 'Oven interior with baked-on grease' },
  { src: IMG('sink-backsplash-before'), alt: 'Sink backsplash with stains' },
  { src: IMG('faucet-before'), alt: 'Faucet with limescale' },
];
const NOTE = 'Grease around the burners. Please deep-clean the grates.';
const INSTRUCTION = 'Cleaning supplies are in the cupboard above the washing machine.';
const WORDS = INSTRUCTION.split(' ');

/* ---------- the timeline (fractions of the pinned track) ---------- */
const T = {
  shot: 0.085, dolly: [0.095, 0.2], bare: 0.17,
  fan: [0.21, 0.31], press: [0.212, 0.25],
  print: [0.335, 0.38], note: [0.385, 0.465], printOut: [0.49, 0.53],
  instrIn: [0.505, 0.53], words: [0.53, 0.61], added: 0.622, instrOut: [0.636, 0.656],
  proofIn: [0.645, 0.672], flip: 0.69, wipe: [0.7, 0.785], proofOut: [0.79, 0.815],
};
const CH = [0, 0.17, 0.335, 0.505, 0.645, 0.81]; // chapter starts (chapter 1's words wait for the dolly to land)

/* The live chapters (track your cleaning live, photo fixes) are inserted after Before & after. The whole scroll track
   (`raw`) is split into three parts: the original story up to the end of Before & after (its own timeline `p`, 0–0.79,
   unchanged), the live part (`q`, 0–1, timings in LiveApp.jsx), and the finale (`p` 0.79–1 again). */
const OLD_CUT = 0.79;
// 2026-12-07: "the day" (the cleaner confirmed, live tracking, private chat and call, arrival; TrackApp.jsx) runs
// between the original story and the live part: A–M is the day (its own timeline `d`), M–B the live part
const A = 0.47, M = 0.65, B = 0.87;
const oldOf = (r) => (r < A ? (r / A) * OLD_CUT : r < B ? OLD_CUT : OLD_CUT + ((r - B) / (1 - B)) * (1 - OLD_CUT));
const rawOfOld = (p) => (p <= OLD_CUT ? (p / OLD_CUT) * A : B + ((p - OLD_CUT) / (1 - OLD_CUT)) * (1 - B));
const dayOf = (r) => (r <= A ? 0 : r >= M ? 1 : (r - A) / (M - A));
const rawOfDay = (d) => A + d * (M - A);
const liveOf = (r) => (r <= M ? 0 : r >= B ? 1 : (r - M) / (B - M));
const rawOfLive = (q) => M + q * (B - M);
/* the app's features, in the order the app is used; `first` is the scene each one opens with */
const FEATURES = [
  { n: '01', name: 'Show us what needs attention', label: 'Photos', short: 'Photos', first: 1 },
  { n: '02', name: 'Notes & special instructions', label: 'Notes', short: 'Notes', first: 3 },
  { n: '03', name: 'Before & after photos', label: 'Before & after', short: 'Proof', first: 5 },
  { n: '04', name: 'Live tracking & updates', label: 'Live tracking', short: 'Live', first: 7 },
  { n: '05', name: 'Live markup & corrections', label: 'Fixes', short: 'Fixes', first: 13 },
];
const OF = ' / 0' + FEATURES.length + ' · ';

/* the phone's pose during the live part, on top of its (neutral) pose at the end of Before & after */
const LPOSE_AT = [0, 0.08, 0.13, 0.35, 0.41, 0.6, 0.66, 0.88, 0.97, 1];
function livePose(v, g, still) {
  const d = g.mobile
    ? { x: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], y: [0, 0, 0, 0, -0.015, -0.015, 0, 0, 0, 0], sc: [1, 1, 0.96, 0.96, 1.05, 1.05, 0.96, 0.96, 1, 1], ry: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], rx: [0, 0, 4, 4, 0, 0, 4, 4, 0, 0] }
    : { x: [0, 0, 0.03, 0.03, 0.05, 0.05, 0.01, 0.01, 0, 0], y: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], sc: [1, 1, 0.97, 0.97, 1.05, 1.05, 0.97, 0.97, 1, 1], ry: [0, 0, -9, -9, 0, 0, -7, -7, 0, 0], rx: [0, 0, 2, 2, 0, 0, 2, 2, 0, 0] };
  return {
    x: kf(v, LPOSE_AT, d.x) * g.W, y: kf(v, LPOSE_AT, d.y) * g.H, scale: kf(v, LPOSE_AT, d.sc),
    rotateY: still ? 0 : kf(v, LPOSE_AT, d.ry), rotateX: still ? 0 : kf(v, LPOSE_AT, d.rx),
  };
}

/* the phone's pose during the day: a slight turn while the cleaner drives, square to you while you chat and call */
const DPOSE_AT = [0, 0.1, 0.3, 0.52, 0.56, 0.86, 0.9, 0.97, 1];
function dayPose(v, g, still) {
  const d = g.mobile
    ? { x: [0, 0, 0, 0, 0, 0, 0, 0, 0], sc: [1, 1, 0.97, 0.97, 1, 1, 0.97, 0.97, 1], ry: [0, 0, 0, 0, 0, 0, 0, 0, 0], rx: [0, 0, 3, 3, 0, 0, 3, 3, 0] }
    : { x: [0, 0, 0.02, 0.02, 0, 0, 0.02, 0.02, 0], sc: [1, 1, 0.98, 0.98, 1.02, 1.02, 0.98, 0.98, 1], ry: [0, 0, -8, -8, 0, 0, -6, -6, 0], rx: [0, 0, 2, 2, 0, 0, 2, 2, 0] };
  return { x: kf(v, DPOSE_AT, d.x) * g.W, scale: kf(v, DPOSE_AT, d.sc), rotateY: still ? 0 : kf(v, DPOSE_AT, d.ry), rotateX: still ? 0 : kf(v, DPOSE_AT, d.rx) };
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (v, [a, b]) => clamp01((v - a) / (b - a));
const io = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a, b, t) => a + (b - a) * t;
function kf(v, stops, vals) {
  if (v <= stops[0]) return vals[0];
  for (let i = 1; i < stops.length; i++) if (v <= stops[i]) return lerp(vals[i - 1], vals[i], io((v - stops[i - 1]) / (stops[i] - stops[i - 1])));
  return vals[vals.length - 1];
}

function useMedia(q) {
  const [m, setM] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => { const l = matchMedia(q); const f = () => setM(l.matches); l.addEventListener('change', f); f(); return () => l.removeEventListener('change', f); }, [q]);
  return m;
}
function useSize(ref) {
  const [s, setS] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setS({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el); return () => ro.disconnect();
  }, [ref]);
  return s;
}

/* ---------- geometry ---------- */
const FOCUS = { cam: 403.6, lib: 532, toggle: 361 }; // measured on the rendered app (iPhone points from the top)
const CAM = { w: 339, h: 196 }; // the camera box, measured (so the full-screen view lands on it exactly, frame for frame)
function geometry(W, H, mobile, pad = 0, wordsH = 0) {
  if (!W || !H) return null;
  // phones: the words live above the phone. Their room is at least what the longest chapter's words measure at this
  // width (`wordsH`, see the sizer in Stage), so a third line or a narrow screen never runs them into the phone.
  // (2026-12-12, a bigger phone) the words' floor is lower and the phone takes all the room between them and the
  // controls at the bottom (`pad`), less a 24 px gap for the "Your app" label above it and a few px of air below
  const top = mobile ? Math.max(Math.min(150, H * 0.2), Math.min(wordsH + 6, H * 0.4)) : 0;
  const GAP = 24, AIR = 8;
  const ph = mobile ? Math.min((H - top - GAP - pad - AIR) / (1 + 21 / APP_H), ((W - 56) * APP_H) / APP_W) : Math.min(H * 0.8, 720);
  const s = ph / APP_H, pw = APP_W * s;
  const b = 10.5 * s, t = 3.6 * s, r = 55 * s;
  const cx = W / 2, cy = mobile ? top + GAP + ph / 2 + b : H / 2;
  const vf = { dy: (FOCUS.cam - APP_H / 2) * s, w: CAM.w * s, h: CAM.h * s };
  const k0 = Math.max(W / vf.w, H / vf.h) * 1.04;
  const card = mobile ? { w: Math.min(124, W * 0.3), h: Math.min(124, W * 0.3) * 1.25 } : { w: Math.min(214, W * 0.15), h: Math.min(214, W * 0.15) * 1.25 };
  // phones: the print (chapter 2) and its note fit between the words and the tap controls
  let print = null;
  if (mobile) {
    const room = H - top - pad, noteH = 104;
    const w = Math.max(120, Math.min(W * 0.7, (room - noteH - 24) / 1.25)), h = w * 1.25;
    const y = Math.min(top + (H - top) * 0.4, H - pad - noteH - 14 - h / 2); // as before when there is room, else higher
    print = { w, h, y: Math.max(top + 8 + h / 2, y) };
  }
  return { W, H, mobile, top, pad, ph, pw, s, b, t, r, dw: pw + 2 * b, dh: ph + 2 * b, cx, cy, vf, k0, card, print };
}
// the phone's pose along the whole track (it holds still while a chapter plays, and moves between chapters)
const POSE_AT = [0, 0.2, 0.235, 0.33, 0.37, 0.49, 0.53, 0.63, 0.67, 0.79, 0.83, 1];
function pose(v, g, still) {
  const d = g.mobile
    // phones (2026-12-12): the phone keeps its full size through the features (it used to shrink to 84-95%)
    ? { x: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], y: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.16, 0.16], ry: [0, 0, -5, -5, 0, 0, 0, 0, 0, 0, 0, 0], rx: [0, 0, 2, 2, 0, 0, 3, 3, 0, 0, 24, 24], sc: [1, 1, 1, 1, 0.9, 0.9, 1, 1, 1, 1, 0.66, 0.66], op: [1, 1, 1, 1, 0.22, 0.22, 1, 1, 1, 1, 0, 0] }
    : { x: [0, 0, 0.01, 0.01, -0.02, -0.02, 0.25, 0.25, 0, 0, 0.25, 0.25], y: [0, 0, 0, 0, 0, 0, 0.035, 0.035, 0, 0, 0, 0], /* special instructions: the phone sits a little lower */ ry: [0, 0, -13, -13, 0, 0, -16, -16, 0, 0, -21, -21], rx: [0, 0, 3, 3, 0, 0, 4, 4, 0, 0, 6, 6], sc: [1, 1, 0.97, 0.97, 0.88, 0.88, 0.92, 0.92, 1, 1, 0.9, 0.9], op: [1, 1, 1, 1, 0.3, 0.3, 1, 1, 1, 1, 1, 1] };
  return {
    x: kf(v, POSE_AT, d.x) * g.W, y: kf(v, POSE_AT, d.y) * g.H, scale: kf(v, POSE_AT, d.sc), opacity: kf(v, POSE_AT, d.op),
    rotateY: still ? 0 : kf(v, POSE_AT, d.ry), rotateX: still ? 0 : kf(v, POSE_AT, d.rx),
  };
}

/* ---------- icons ---------- */
const Ico = {
  frame: <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 9V5h4M16 5h4v4M20 15v4h-4M8 19H4v-4" /></svg>,
  note: <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M5 4h14v11l-5 5H5z" /><path d="M14 20v-5h5M8.5 9h7M8.5 12.5h4" /></svg>,
  house: <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round"><path d="M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5" /><path d="M10 20v-5.5h4V20" /></svg>,
  arrow: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
  apple: <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M16.37 12.63c.02 2.15 1.88 2.87 1.9 2.88-.02.05-.3 1.03-.98 2.04-.59.87-1.2 1.74-2.16 1.76-.94.02-1.24-.57-2.31-.57-1.06 0-1.4.55-2.28.59-.92.04-1.63-.94-2.22-1.8-1.2-1.75-2.12-4.95-.89-7.11.61-1.08 1.7-1.77 2.9-1.79.9-.02 1.74.63 2.3.63.55 0 1.58-.78 2.67-.67.46.02 1.75.19 2.58 1.42-.07.04-1.54.9-1.51 2.62M14.63 5.84c.49-.6.82-1.43.73-2.26-.71.03-1.57.47-2.08 1.06-.46.53-.86 1.38-.75 2.19.79.06 1.61-.4 2.1-.99" /></svg>,
  play: <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M3.3 2.5a1.7 1.7 0 0 0-.3 1v17a1.7 1.7 0 0 0 .3 1L12 12 3.3 2.5zm1.1-.7 9 9 2.7-2.7L5.5 2a1.6 1.6 0 0 0-1.1-.2zm12.8 7.3L14 12l3.2 2.9 3.7-2.1c.9-.5.9-1.2 0-1.7l-3.7-2zm-1.1 6.7-2.7-2.7-9 9a1.6 1.6 0 0 0 1.1-.2l10.6-6.1z" /></svg>,
};

/* TEMPO: a multiplier on the words' timings. Until 2026-12-07 phones used 0.6 (everything 40% faster); the owner found
   it too fast to follow, so it is 1 everywhere now (TAP.tempo). Kept as a context so one number still tunes it. */
const Tempo = createContext(1);
// the app's own screens re-render only when what they show changes (not on every frame of a scene)
const PhoneApp = memo(PhoneAppView);

/* words rising out of a mask (the lead of every chapter) */
// (2026-12-07: words rise over 1.1 s, was 0.9 s, a little further apart: the reference site's pace, 1.25 s)
const REVEAL = [0.16, 1, 0.3, 1];
// phones and tablets (2026-12-12): a headline arrives as one phrase, not word by word (easier to read while scrolling)
const Phrase = createContext(false);
const Rise = memo(function Rise({ text, delay = 0, step = 0.06, className, as: Tag = 'span' }) {
  const k = useContext(Tempo);
  const whole = useContext(Phrase);
  if (whole) {
    return (
      <Tag className={className}>
        <motion.span className="ap-phrase" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: REVEAL, delay: delay * 0.6 }}>{text}</motion.span>
      </Tag>
    );
  }
  const words = text.split(' ');
  return (
    <Tag className={className}>
      {words.map((w, i) => (
        <Fragment key={i}>
          <span className="ap-w"><motion.span initial={{ y: '112%', rotate: 3 }} animate={{ y: '0%', rotate: 0 }} transition={{ duration: 1.1 * k, ease: REVEAL, delay: (delay + Math.pow(i, 0.85) * step) * k }}>{w}</motion.span></span>
          {i < words.length - 1 ? ' ' : ''}
        </Fragment>
      ))}
    </Tag>
  );
});
const Fade = ({ delay = 0, children, className, y = 12 }) => {
  const k = useContext(Tempo);
  return <motion.div className={className} initial={{ opacity: 0, y }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.85 * k, ease: REVEAL, delay: delay * k }}>{children}</motion.div>;
};
// a scene's words leave before the next scene's arrive: a short blur on a computer; phones skip the blur (costly to paint)
const leave = (tap) => (tap ? { opacity: 0, y: -14, transition: { duration: 0.32 } } : { opacity: 0, y: -14, filter: 'blur(5px)', transition: { duration: 0.38 } });

/* ---------- a library photo: fans out of the phone, then (photo 1) becomes the print ---------- */
const LibraryCard = memo(function LibraryCard({ i, sp, gRef, g: _g }) { // g: re-render when the stage is resized
  const near = useNear(); // the photo loads once the visitor heads this way (near.js)
  const calc = (v) => {
    const g = gRef.current; if (!g) return { x: 0, y: 0, scale: 0, rotate: 0, opacity: 0 };
    const { card } = g;
    const from = { x: g.cx + (g.mobile ? 0 : 0.01 * g.W), y: g.cy + (FOCUS.lib - APP_H / 2) * g.s };
    const fanC = g.mobile ? { x: g.cx, y: g.cy + g.ph * 0.2 } : { x: g.W * 0.785, y: g.H * 0.5 };
    const k = i - 2;
    const fan = g.mobile ? { x: fanC.x + k * g.W * 0.165, y: fanC.y + Math.abs(k) * 10, r: k * 8 } : { x: fanC.x + k * g.W * 0.046, y: fanC.y + Math.abs(k) * 16, r: k * 7 };
    const q = seg(v, T.fan);
    const qi = io(clamp01((q - i * 0.12) / 0.46));
    let x = lerp(from.x, fan.x, qi), y = lerp(from.y, fan.y, qi), rotate = lerp(0, fan.r, qi), scale = lerp(0.25, 1, qi), opacity = v < T.fan[0] ? 0 : Math.min(1, qi * 3);
    // the print: photo 1 grows to the centre of the stage; the rest gather behind it and fade
    const pr = io(seg(v, T.print));
    const printC = g.mobile ? { x: g.cx, y: g.print.y } : { x: g.W * 0.575, y: g.H * 0.47 };
    const printW = g.mobile ? g.print.w : Math.min(g.W * 0.27, 420);
    if (pr > 0) {
      x = lerp(x, printC.x, pr); y = lerp(y, printC.y, pr); rotate = lerp(rotate, i === 0 ? -1.5 : k * 2, pr);
      scale = lerp(scale, i === 0 ? printW / card.w : 0.9 * printW / card.w, pr);
      if (i) opacity = lerp(opacity, 0, Math.min(1, pr * 1.6));
    }
    // and it goes back into the phone when the next chapter starts
    const out = io(seg(v, T.printOut));
    if (out > 0) {
      const to = g.mobile ? { x: g.cx, y: g.cy } : { x: g.cx + 0.25 * g.W, y: g.cy };
      x = lerp(x, to.x, out); y = lerp(y, to.y, out); scale = lerp(scale, 0.15, out); opacity = lerp(opacity, 0, out);
    }
    return { x: x - card.w / 2, y: y - card.h / 2, scale, rotate, opacity };
  };
  const x = useTransform(sp, (v) => calc(v).x), y = useTransform(sp, (v) => calc(v).y);
  const scale = useTransform(sp, (v) => calc(v).scale), rotate = useTransform(sp, (v) => calc(v).rotate), opacity = useTransform(sp, (v) => calc(v).opacity);
  const g = gRef.current;
  return (
    <motion.figure className="ap-card" style={{ x, y, scale, rotate, opacity, width: g?.card.w, height: g?.card.h, zIndex: 10 - i }}>
      {near && <img src={LIBRARY[i].src} alt={LIBRARY[i].alt} draggable="false" />}
    </motion.figure>
  );
});

/* ---------- a scene's words and the finale (memoized: they change with the scene, not with every frame) ---------- */
// words first: the kicker, then the title rising word by word, then the body; the scene's motion starts LEAD ms after
const SceneCopy = memo(function SceneCopy({ s, count, rooms, tap }) {
  const S = s == null ? null : SCENES[s];
  const c = S?.copy;
  return (
    <AnimatePresence mode="wait" initial={false}>
      {c && (
        <motion.div key={s} exit={leave(tap)}>
          <Fade className="ap-kick">{S.live && <span className="ap-dot is-live" />}<span><b>{FEATURES[S.f].n}</b>{OF}{FEATURES[S.f].name}</span></Fade>
          <Rise as="h3" className="ap-title" text={c.title} delay={0.1} />
          <Fade className="ap-body" delay={0.45}>{c.body}</Fade>
          {c.count === 'photos' && (
            <Fade className="ap-count" delay={0.65}>
              <Counter value={count} minDigits={2} fontSize="1em" bounce={0} duration={0.45} stagger={0.04} intro={false} />
              <em>reference<br />photos</em>
            </Fade>
          )}
          {c.count === 'rooms' && (
            <Fade className="ap-count" delay={0.65}>
              <Counter value={rooms} minDigits={2} fontSize="1em" bounce={0} duration={0.45} stagger={0.04} intro={false} />
              <em>of 03 rooms<br />fully documented</em>
            </Fade>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
});

const FinaleCopy = memo(function FinaleCopy({ on, k }) {
  const pop = (delay, extra) => ({ type: 'spring', duration: k < 1 ? 0.5 : extra, bounce: k < 1 ? 0.3 : extra === 0.7 ? 0.35 : 0.4, delay: delay * k });
  return (
    <AnimatePresence>
      {on && (
        <motion.div key="fin" exit={{ opacity: 0, transition: { duration: 0.25 * k } }}>
          <Fade className="ap-kick">Before your clean</Fade>
          <p className="ap-fin-t">
            <Rise text="Before they knock, your cleaner has seen" delay={0.05} step={0.035} />{' '}
            <motion.img className="ap-inl" src={LIBRARY[0].src} alt="" initial={{ scale: 0, rotate: -12 }} animate={{ scale: 1, rotate: -4 }} transition={pop(0.45, 0.7)} />{' '}
            <Rise text="the burners," delay={0.5} step={0.035} />{' '}
            <motion.img className="ap-inl" src={LIBRARY[1].src} alt="" initial={{ scale: 0, rotate: 12 }} animate={{ scale: 1, rotate: 5 }} transition={pop(0.62, 0.7)} />{' '}
            <Rise text="the tiles, read" delay={0.66} step={0.035} />{' '}
            <motion.span className="ap-inl is-ico" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={pop(0.78, 0.6)}>{Ico.note}</motion.span>{' '}
            <Rise text="your notes and knows" delay={0.8} step={0.035} />{' '}
            <motion.span className="ap-inl is-ico is-dark" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={pop(0.95, 0.6)}>{Ico.house}</motion.span>{' '}
            <Rise className="ap-em" text="where the supplies are." delay={0.98} step={0.035} />
          </p>
          <Fade className="ap-quote" delay={1.25}>“These become a checklist for the cleaners.” <span>From the Cleanse app</span></Fade>
          <Fade className="ap-cta" delay={1.45}>
            <a className="ap-store" href={APP_STORE} target="_blank" rel="noopener noreferrer" aria-label="Download the Cleanse app on the App Store (opens in a new tab)">{Ico.apple}<span><small>Download on the</small>App Store</span></a>
            <a className="ap-store" href={PLAY_STORE} target="_blank" rel="noopener noreferrer" aria-label="Get the Cleanse app on Google Play (opens in a new tab)">{Ico.play}<span><small>Get it on</small>Google Play</span></a>
            <a className="ap-book" href="/book.html">Book a clean{Ico.arrow}</a>
          </Fade>
        </motion.div>
      )}
    </AnimatePresence>
  );
});

/* a layer at opacity 0 is still drawn and composited; hidden, it costs nothing (2026-12-10, speed: the full-screen camera
   view, the before/after photo and the giant words stay on the stage, invisible, for most of the story) */
const useShown = (op) => useTransform(op, (o) => (o > 0.002 ? 'visible' : 'hidden'));

/* ---------- the stage ---------- */
function Stage({ sp, p, still, mobile, copyScene, finaleOn, who, dsp, d, lsp, q, mode, par, pad = 0 }) {
  const tap = mode === 'tap';
  const k = tap ? TAP.tempo : 1;
  const ref = useRef(null);
  const { w, h } = useSize(ref);
  // phones: the room the words need, measured on every scene's words at once (stacked in one cell, so the tallest
  // counts) at this width and with the real fonts, so the phone always sits below them
  const sizer = useRef(null);
  const [wordsH, setWordsH] = useState(0);
  useLayoutEffect(() => {
    const el = sizer.current; if (!el) return undefined;
    const m = () => setWordsH(el.offsetHeight);
    m(); document.fonts?.ready.then(m);
    const ro = new ResizeObserver(m); ro.observe(el);
    return () => ro.disconnect();
  }, [mobile]);
  const g = useMemo(() => geometry(w, h, mobile, pad, wordsH), [w, h, mobile, pad, wordsH]);
  const gRef = useRef(g); gRef.current = g;
  // nudge every scroll-bound value when the size changes
  useEffect(() => { sp.set(sp.get() + 1e-9); }, [g, sp]);

  /* the camera: its video rolls while the camera waits (only while the stage is on screen). On the shutter it stops
     on the frame on screen, and that exact frame is drawn into the phone's camera box: the photo just taken. */
  const camRef = useRef(null), shotRef = useRef(null);
  const poster = useMemo(() => { const i = new Image(); i.src = MESSY_POSTER; return i; }, []);
  const [seen, setSeen] = useState(false);
  const [shotAt, setShotAt] = useState(null); // the second of the video the last photo was taken at
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const obs = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    obs.observe(el); return () => obs.disconnect();
  }, []);
  // the camera's film (here and in the phone) and the showcase's photos load once the visitor heads this way, from about
  // a screen and a half before the stage, not with the page: on a slow connection the hero film above gets the
  // bandwidth first. The poster covers any wait (2026-12-05, speed; see near.js).
  const near = useNear();
  useEffect(() => {
    const el = ref.current; if (!el || near) return undefined;
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) markNear(); }, { rootMargin: '150% 0px' });
    obs.observe(el); return () => obs.disconnect();
  }, [near]);
  const camLive = p < T.shot;
  const wasLive = useRef(true);
  const hasG = !!g;
  useLayoutEffect(() => {
    const v = camRef.current; if (!v) return;
    v.muted = true; v.defaultMuted = true;
    v.defaultPlaybackRate = MESSY_RATE; v.playbackRate = MESSY_RATE;
    if (camLive) {
      wasLive.current = true;
      if (seen && !still) v.play().catch(() => { /* the frame on screen stays */ }); else v.pause();
      return;
    }
    v.pause();
    if (!wasLive.current) return;
    wasLive.current = false;
    // the photo: exactly what the camera shows at this moment (until the video has a frame, that is its poster)
    const c = shotRef.current; if (!c) return;
    const src = v.readyState >= 2 ? v : poster.complete && poster.naturalWidth ? poster : null;
    if (!src) return;
    const w = v.videoWidth || poster.naturalWidth, h = v.videoHeight || poster.naturalHeight;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    c.getContext('2d').drawImage(src, 0, 0, w, h);
    setShotAt(v.currentTime);
  }, [camLive, seen, still, hasG, poster]);

  const deep = (k) => (v) => v * k;
  const bgX = useTransform(par.x, deep(-12)), bgY = useTransform(par.y, deep(-9));
  const phX = useTransform(par.x, deep(10));
  // the chapter words are centred with translateY(-50%) in CSS; a motion y replaces the transform, so keep it here
  const cpX = useTransform(par.x, deep(5)), cpY = useTransform(par.y, (v) => `calc(-50% + ${(v * 4).toFixed(2)}px)`);
  const app = {
    at: p < CH[3] ? 'attention' : p < CH[4] ? 'special' : 'top',
    bare: p < T.bare, shot: p >= T.shot ? 1 : 0, frozen: p >= T.shot && p < T.fan[0],
    libraryPress: p >= T.press[0] && p < T.press[1],
    instr: INSTRUCTION.slice(0, Math.round(INSTRUCTION.length * seg(p, T.words))),
    typing: p >= T.instrIn[0] && p < T.added, instrAdded: p >= T.added,
    photosOn: p >= T.flip,
  };
  const photosCount = Math.max(1, Math.min(5, Math.ceil(seg(p, T.fan) * 5 / 0.85)));
  const lit = Math.round(WORDS.length * seg(p, T.words));

  /* dolly: the phone is first scaled so its viewfinder fills the screen, then pulls back to its real size */
  const m = useTransform(sp, (v) => (still ? 1 : io(seg(v, T.dolly))));
  const dScale = useTransform(m, (t) => (g ? Math.pow(g.k0, 1 - t) : 1));
  const dY = useTransform(m, (t) => (g ? (g.H / 2 - (g.cy + g.vf.dy)) * (1 - t) : 0));
  // a crisp full-screen copy of the camera view sits over the scaled phone and shrinks exactly onto its viewfinder
  const crisp = useTransform(m, (t) => {
    if (!g) return {};
    const k = Math.pow(g.k0, 1 - t);
    const cyv = g.cy + g.vf.dy + (g.H / 2 - (g.cy + g.vf.dy)) * (1 - t);
    return { w: g.vf.w * k, h: g.vf.h * k, x: g.cx - (g.vf.w * k) / 2, y: cyv - (g.vf.h * k) / 2, r: 12 * g.s * k };
  });
  const cW = useTransform(crisp, (c) => c.w), cH = useTransform(crisp, (c) => c.h), cX = useTransform(crisp, (c) => c.x), cY = useTransform(crisp, (c) => c.y), cR = useTransform(crisp, (c) => c.r);
  const phY = useTransform([dY, par.y], ([a, b]) => a + b * 8);
  // as the crisp view shrinks onto the phone it takes on the phone's pointer drift, so the frozen frame meets the photo
  // in the camera box exactly (still on the opening frame, as before)
  const cDX = useTransform([phX, m], ([x, t]) => x * Math.min(1, t / 0.3));
  const cDY = useTransform([par.y, m], ([y, t]) => y * 8 * Math.min(1, t / 0.3));
  const cOp = useTransform(m, [0.3, 0.62], [1, 0]);
  const veil = useTransform(m, [0, 0.5], [1, 0]);
  const headOp = useTransform(sp, [0.05, 0.1], [1, 0]);
  const headScale = useTransform(sp, [0.05, 0.12], [1, still ? 1 : 1.25]);
  const headBlur = useTransform(sp, [0.05, 0.1], ['blur(0px)', still ? 'blur(0px)' : 'blur(10px)']); // desktop only (a blur is costly on a phone)
  const brackets = useTransform(m, [0, 0.25], [1, 0]);
  const crispVis = useShown(cOp), veilVis = useShown(veil), bracketsVis = useShown(brackets), headVis = useShown(headOp);

  /* the phone's pose */
  const px = useTransform(sp, (v) => (gRef.current ? pose(v, gRef.current, still).x : 0));
  const py = useTransform(sp, (v) => (gRef.current ? pose(v, gRef.current, still).y : 0));
  const ps = useTransform(sp, (v) => (gRef.current ? pose(v, gRef.current, still).scale : 1));
  const po = useTransform(sp, (v) => (gRef.current ? pose(v, gRef.current, still).opacity : 1));
  const prx = useTransform(sp, (v) => (gRef.current ? pose(v, gRef.current, still).rotateX : 0));
  const pry = useTransform(sp, (v) => (gRef.current ? pose(v, gRef.current, still).rotateY : 0));

  /* chapter 2: the note */
  const noteOp = useTransform(sp, (v) => Math.min(seg(v, [0.365, 0.385]), 1 - seg(v, T.printOut)));
  const noteDraw = useTransform(sp, (v) => seg(v, [0.37, 0.4]));
  const noteChars = Math.round(NOTE.length * seg(p, T.note));

  /* chapter 3: the giant instruction */
  const instrOp = useTransform(sp, (v) => Math.min(seg(v, T.instrIn), 1 - seg(v, T.instrOut)));
  const instrY = useTransform(sp, (v) => (still ? 0 : (1 - io(seg(v, T.instrIn))) * 40 - io(seg(v, T.instrOut)) * 40));

  /* chapter 4: proof — the stage wipes from before to after; the loupe magnifies the switch */
  const proofOp = useTransform(sp, (v) => Math.min(seg(v, T.proofIn), lerp(1, 0.22, seg(v, T.proofOut))));
  const wipe = useTransform(sp, (v) => 100 * (1 - io(seg(v, T.wipe))));
  const wipeClip = useMotionTemplate`inset(0 0 0 ${wipe}%)`;
  const wipeLeft = useMotionTemplate`${wipe}%`;
  const wipeLine = useTransform(sp, (v) => (v > T.wipe[0] && v < T.wipe[1] ? 1 : 0));
  const loupeIn = useTransform(sp, (v) => Math.min(io(seg(v, [0.655, 0.69])), 1 - seg(v, T.proofOut)));
  const loupeScale = useTransform(loupeIn, [0, 1], [still ? 1 : 0.6, 1]);
  const loupeDraw = useTransform(sp, (v) => seg(v, [0.672, 0.7]));
  const afterOp = useTransform(sp, (v) => Math.min(seg(v, [0.755, 0.785]), 1 - seg(v, T.proofOut)));
  const beforeOp = useTransform(sp, (v) => 1 - seg(v, [0.715, 0.745]));
  const proofVis = useShown(proofOp), instrVis = useShown(instrOp), noteVis = useShown(noteOp);

  /* the live part: its ground covers the before/after photo, then gives it back (dimmed) for the finale */
  const cover = useTransform([lsp, sp], ([l, o]) => Math.min(seg(l, [0, 0.04]), 1 - seg(o, [0.815, 0.835])));
  const loupeOp = useTransform([loupeIn, dsp], ([a, dd]) => Math.min(a, 1 - seg(dd, [0, 0.03])));
  const loupeVis = useShown(loupeOp);
  // the day: the phone turns a little while the cleaner drives
  const dpx = useTransform(dsp, (v) => (gRef.current ? dayPose(v, gRef.current, still).x : 0));
  const dps = useTransform(dsp, (v) => (gRef.current ? dayPose(v, gRef.current, still).scale : 1));
  const dprx = useTransform(dsp, (v) => (gRef.current ? dayPose(v, gRef.current, still).rotateX : 0));
  const dpry = useTransform(dsp, (v) => (gRef.current ? dayPose(v, gRef.current, still).rotateY : 0));
  const lx = useTransform(lsp, (v) => (gRef.current ? livePose(v, gRef.current, still).x : 0));
  const ly = useTransform(lsp, (v) => (gRef.current ? livePose(v, gRef.current, still).y : 0));
  const ls = useTransform(lsp, (v) => (gRef.current ? livePose(v, gRef.current, still).scale : 1));
  const lrx = useTransform(lsp, (v) => (gRef.current ? livePose(v, gRef.current, still).rotateX : 0));
  const lry = useTransform(lsp, (v) => (gRef.current ? livePose(v, gRef.current, still).rotateY : 0));
  // Personalize steps back as the Active Job screen pushes in over it
  const oldX = useTransform(lsp, (v) => `${-30 * io(seg(v, L.push))}%`);
  const oldDim = useTransform(lsp, (v) => `brightness(${1 - 0.5 * seg(v, L.push)})`);
  const oldShade = useTransform(lsp, (v) => 0.5 * seg(v, L.push)); // the same, as a black layer's opacity (touch)
  const live = q > 0;
  const day = d > 0;
  const roomsDone = Math.floor(L.events.filter((e) => q >= e).length / 2);

  const loupe = g && (g.mobile ? { x: g.W * 0.73, y: g.cy - g.ph * 0.3, r: Math.min(82, g.W * 0.21) } : { x: g.W * 0.8, y: g.H * 0.4, r: Math.min(176, g.W * 0.12) });
  const toggleAt = g && { x: g.cx + (APP_W / 2 - 40) * g.s, y: g.cy + (FOCUS.toggle - APP_H / 2) * g.s };

  return (
    <Tempo.Provider value={k}>
    <Phrase.Provider value={tap}>
    <div className="ap-stagebox" ref={ref}>
      {mobile && (
        <div className="ap-copy is-top aps-sizer" ref={sizer} aria-hidden="true">
          {SCENES.map((S, i) => S.copy && (
            <div key={i}>
              <p className="ap-kick">{S.live && <span className="ap-dot" />}<span><b>{FEATURES[S.f].n}</b>{OF}{FEATURES[S.f].name}</span></p>
              <h3 className="ap-title">{S.copy.title}</h3>
              <p className="ap-body">{S.copy.body}</p>
              {S.copy.count && <div className="ap-count"><span>03</span><em>of 03 rooms<br />fully documented</em></div>}
            </div>
          ))}
        </div>
      )}
      {g && (
        <>
          {/* proof: before → after, the whole stage */}
          <motion.div className="ap-proof" style={{ opacity: proofOp, visibility: proofVis, x: bgX, y: bgY, scale: 1.04 }} aria-hidden="true">
            {near && <img src={IMG('bathroom-before')} alt="" />}
            {near && <motion.img src={IMG('bathroom-after')} alt="" style={{ clipPath: wipeClip }} />}
            <motion.i className="ap-proof-edge" style={{ left: wipeLeft, opacity: wipeLine }} />
            <motion.span className="ap-proof-tag" style={{ opacity: beforeOp }}>Before</motion.span>
            <motion.span className="ap-proof-tag is-a" style={{ opacity: afterOp }}>After ✦</motion.span>
          </motion.div>

          {/* the live chapters: their ground, the live feed and the fix print (LiveStage.jsx) */}
          {/* the day: the night map, the route and the cleaner's marker; the chat and the call set large (DayStage.jsx) */}
          {day && q < 0.2 && <DayStage dsp={dsp} d={d} g={g} lsp={lsp} still={still} />}
          <LiveStage lsp={lsp} q={q} g={g} cover={cover} still={still} />

          {/* the giant instruction (chapter 3) */}
          <motion.div className="ap-instr" style={{ opacity: instrOp, visibility: instrVis, y: instrY, x: cpX, ...(g.mobile ? { top: 74, left: 0, right: 0 } : { left: g.W * 0.055, width: g.W * 0.53 }) }} aria-hidden="true">
            <p className="ap-kick"><b>02</b>{OF}Special instructions</p>
            <p className="ap-instr-t">
              <span className="ap-q">“</span>
              {WORDS.map((w, i) => <Fragment key={i}><span className={i < lit ? 'is-lit' : ''}>{w}</span>{' '}</Fragment>)}
              <span className={`ap-q${lit >= WORDS.length ? ' is-lit' : ''}`}>”</span>
            </p>
            <p className={`ap-instr-tag${app.instrAdded ? ' is-on' : ''}`}><i>{Ico.house}</i>For the whole visit, not one photo</p>
          </motion.div>

          {/* the iPhone: dolly (scroll) > pose (scroll) > device */}
          <motion.div className="ap-dolly" style={{ left: g.cx - g.dw / 2, top: g.cy - g.dh / 2, width: g.dw, height: g.dh, scale: dScale, x: phX, y: phY, transformOrigin: `${g.dw / 2}px ${g.dh / 2 + g.vf.dy}px` }} aria-hidden="true">
            <motion.div className="ap-pose" style={{ x: px, y: py, scale: ps, opacity: po, rotateX: prx, rotateY: pry, transformPerspective: 1900 }}>
              <motion.div className="ap-livepose" style={{ x: lx, y: ly, scale: ls, rotateX: lrx, rotateY: lry, transformPerspective: 1900 }}>
              <motion.div className="ap-daypose" style={{ x: dpx, scale: dps, rotateX: dprx, rotateY: dpry, transformPerspective: 1900 }}>
                {/* whose app is on screen (2026-12-07): the owner asked that the fix be seen arriving in the cleaner's app */}
                <div className="ap-who-row">
                  <AnimatePresence mode="wait" initial={false}>
                    {who && (
                      <motion.span key={who} className={`ap-who is-${who}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.4, ease: REVEAL }}>
                        <i />{WHO[who]}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              <div className="ax-device" style={{ borderRadius: g.r + g.b }}>
                <i className="ax-key is-action" style={{ top: 0.19 * g.dh, height: 0.04 * g.dh }} />
                <i className="ax-key is-up" style={{ top: 0.26 * g.dh, height: 0.075 * g.dh }} />
                <i className="ax-key is-down" style={{ top: 0.35 * g.dh, height: 0.075 * g.dh }} />
                <i className="ax-key is-power" style={{ top: 0.3 * g.dh, height: 0.11 * g.dh }} />
                <div className="ax-bezel" style={{ inset: g.t, borderRadius: g.r + g.b - g.t }}>
                  <div className="ax-screen" style={{ inset: g.b - g.t, borderRadius: g.r }}>
                    <div style={{ transform: `scale(${g.s})`, transformOrigin: '0 0', position: 'relative', width: APP_W, height: APP_H }}>
                      <motion.div style={live ? (tap ? { x: oldX } : { x: oldX, filter: oldDim }) : undefined}>
                        {/* the camera box: the messy-rooms video (held while the full-screen view covers it or the photo
                            just taken shows, then carrying on from that moment); the laundry clip at the instruction */}
                        <PhoneApp {...app} camSrc={LIBRARY[0].src} camVideo={!near ? undefined : app.at === 'special' ? LAUNDRY : MESSY}
                          camFrom={app.at === 'special' ? undefined : shotAt} camHold={app.at === 'special' ? undefined : p < T.fan[0] || day || live || still} camRate={app.at === 'special' ? undefined : MESSY_RATE}
                          camShotRef={shotRef} still={still} />
                        {/* the day: "Today's clean" pushes in over Personalize (and steps back with it when the live screen comes) */}
                        {day && <TrackApp d={d} dsp={dsp} still={still} />}
                        {/* touch: the same dimming as a plain dark layer (a filter on the whole screen repaints it every frame) */}
                        {live && tap && <motion.i className="aps-olddim" style={{ opacity: oldShade }} />}
                      </motion.div>
                      {live && <LiveApp q={q} sq={lsp} still={still} />}
                    </div>
                    <span className="ax-glare" />
                  </div>
                </div>
              </div>
              </motion.div>
              </motion.div>
            </motion.div>
          </motion.div>

          {/* the library photos and the print */}
          {LIBRARY.map((_, i) => <LibraryCard key={i} i={i} sp={sp} gRef={gRef} g={g} />)}

          {/* the note, tied to the print */}
          <motion.div className="ap-note" style={{ opacity: noteOp, visibility: noteVis, ...(g.mobile ? { left: 20, right: 20, top: g.print.y + g.print.h / 2 + 18 } : { left: g.W * 0.745, top: g.H * 0.27, width: g.W * 0.22 }) }} aria-hidden="true">
            <svg className="ap-note-tie" viewBox="0 0 100 100" preserveAspectRatio="none">
              <motion.path d={g.mobile ? 'M50 0 V100' : 'M0 100 C 30 100, 40 30, 100 0'} style={{ pathLength: noteDraw }} />
            </svg>
            <p className="ap-kick"><span className="ap-dot" />Note · on this photo</p>
            <p className="ap-note-t">{NOTE.slice(0, noteChars)}{noteChars < NOTE.length && p > T.note[0] && <i className="ap-caret" />}</p>
          </motion.div>

          {/* the loupe on the Before & After switch */}
          <motion.svg className="ap-tie" width={g.W} height={g.H} style={{ opacity: loupeOp, visibility: loupeVis }} aria-hidden="true">
            <motion.path d={`M${toggleAt.x} ${toggleAt.y} L${loupe.x - loupe.r * 0.92} ${loupe.y + loupe.r * 0.25}`} style={{ pathLength: loupeDraw }} />
            <circle cx={toggleAt.x} cy={toggleAt.y} r="5" />
          </motion.svg>
          <motion.div className="ap-loupe" style={{ left: loupe.x - loupe.r, top: loupe.y - loupe.r, width: loupe.r * 2, height: loupe.r * 2, opacity: loupeOp, visibility: loupeVis, scale: loupeScale }} aria-hidden="true">
            {/* a true magnifier: the same app screen, enlarged around the switch */}
            <div className="ap-loupe-in" style={{ width: APP_W, height: APP_H, transform: `translate(${loupe.r}px, ${loupe.r}px) scale(${(loupe.r * 2) / 240}) translate(-282px, -${FOCUS.toggle}px)` }}>
              <PhoneApp at="top" photosOn={app.photosOn} bare still={still} camSrc={LIBRARY[0].src} />
            </div>
          </motion.div>

          {/* the opening: a dark veil, the crisp camera view, the viewfinder and the line */}
          <motion.div className="ap-crisp" style={{ left: cX, top: cY, width: cW, height: cH, borderRadius: cR, opacity: cOp, visibility: crispVis, x: cDX, y: cDY }} aria-hidden="true">
            <video ref={camRef} className="ap-crisp-vid" src={MESSY} poster={MESSY_POSTER} muted loop playsInline preload={near ? 'auto' : 'none'}
              disablePictureInPicture disableRemotePlayback tabIndex={-1} />
          </motion.div>
          <motion.div className="ap-veil" style={{ opacity: veil, visibility: veilVis }} aria-hidden="true" />
          <motion.div className="ap-brackets" style={{ opacity: brackets, visibility: bracketsVis }} aria-hidden="true">
            <i /><i /><i /><i />
            <span className="ap-hint">{Ico.frame}Point at the area to show us</span>
          </motion.div>
          <motion.div className="ap-open" style={tap ? { opacity: headOp, visibility: headVis, scale: headScale } : { opacity: headOp, visibility: headVis, scale: headScale, filter: headBlur }}>
            <p className="ap-kick is-center">The Cleanse app · <b>01</b>{OF}The camera</p>
            <h3 className="ap-h" id="ax-title"><Rise text="Show us exactly" /><Rise className="ap-h-em" text="what needs attention." delay={0.25} /></h3>
            <p className="ap-open-sub">Take a photo or choose one from your library. Highlight the areas you want your cleaner to focus on.</p>
            <p className="ap-cue">Scroll to take the photo</p>
          </motion.div>
          <AnimatePresence>
            {p >= T.shot && p < T.shot + 0.012 && !still && <motion.div key="flash" className="ap-flash" initial={{ opacity: 0.95 }} animate={{ opacity: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }} />}
          </AnimatePresence>

          {/* the scene's words */}
          <motion.div className={`ap-copy${g.mobile ? ' is-top' : ''}`} style={g.mobile ? { height: g.top } : { width: g.W * 0.3, x: cpX, y: cpY }} aria-hidden="true">
            <SceneCopy s={copyScene} count={p >= T.fan[0] ? photosCount : 1} rooms={roomsDone} tap={tap} />
          </motion.div>

          {/* the finale */}
          <div className={`ap-fin${finaleOn ? ' is-on' : ''}`} style={g.mobile ? {} : { left: g.W * 0.055, width: g.W * 0.56 }}>
            <FinaleCopy on={finaleOn} k={k} />
          </div>
        </>
      )}
    </div>
    </Phrase.Provider>
    </Tempo.Provider>
  );
}

/* ====================================================================================================================
 * STEPPED: the scenes and what moves between them
 * ==================================================================================================================== */

/* Each scene is a resting frame on the original timeline (raw track position r). Moving to the next scene PLAYS the
   original animation between the two frames over `ms`, so every beat the scrubbed version had (the shutter, the fan,
   the typing, the wipe, the live photos, the drawn loop, the retake) still happens, in order, at a pace you can read.

   2026-12-07: grouped into the four features (f: 0–3, the finale -1). Scenes that did several things were split, so
   one gesture shows one thing ("Before & after" became the switch, then the sweep; "Circle it" and "Fixed" became
   draw the loop, write the note, the fix arriving in the cleaner's app, and the retake). Every scene is slower.
     copy   the words for the scene: they arrive first, and the motion follows `lead` ms later (LEAD by default)
     wait   the words wait until the track reaches this point (the camera's pull-back, the finale's phone moving aside)
     who    whose app is on the phone (the label over the phone in the live part) */
const LEAD = 650;
const SCENES = [
  { r: 0, label: 'The camera', f: 0, ms: 0 },
  { r: rawOfOld(0.205), label: 'Snap it', f: 0, ms: 3000, lead: 0, wait: rawOfOld(0.17),
    copy: { title: 'Snap the spot.', body: 'Point your camera at whatever needs extra care and take the photo right in the app.' } },
  { r: rawOfOld(0.322), label: 'Or pick it', f: 0, ms: 3000,
    copy: { title: 'Or pick it.', body: 'Choose from your photo library and add as many reference photos as you need.', count: 'photos' } },
  { r: rawOfOld(0.472), label: 'Photo notes', f: 1, ms: 4400,
    copy: { title: 'Every detail matters. Tell us more.', body: 'Add a note to a photo and it stays with that picture, so your cleaner knows exactly what you mean.' } },
  { r: rawOfOld(0.628), label: 'Special instructions', f: 1, ms: 4800 }, // its words are the giant instruction itself
  { r: rawOfOld(0.6995), label: 'Ask for proof', f: 2, ms: 3000, waitM: rawOfOld(0.656), // phones: its words wait until the giant instruction above the phone has gone (they shared that space)
    copy: { title: 'Ask for proof.', body: 'Switch on Require Before & After Photos and your cleaner documents their work before and after the clean.' } },
  { r: rawOfOld(0.788), label: 'See the difference', f: 2, ms: 3400,
    copy: { title: 'See the difference. Every time.', body: 'The before and the after, from the same spot, so you can see exactly what your clean changed.' } },
  { r: rawOfDay(0.24), label: 'Your cleaner', f: 3, ms: 4400, who: 'you',
    copy: { title: 'Your cleaner, confirmed.', body: "Booking updates arrive the moment they happen, with your cleaner's details right in the app." } },
  { r: rawOfDay(0.52), label: 'Live tracking', f: 3, ms: 5200, live: true, who: 'you',
    copy: { title: 'Watch them arrive.', body: "Follow your cleaner's live location on the map, with an arrival time that updates as they go." } },
  // cleaners cannot message clients: you message the Cleanse team, who pass it on
  { r: rawOfDay(0.7), label: 'Message our team', f: 3, ms: 4800, who: 'you',
    copy: { title: 'Message our team.', body: "Need your cleaner to know something? Message Cleanse in the app and we'll pass it on." } },
  // cleaners and clients never call each other: the call goes to the Cleanse team, who let the cleaner know
  { r: rawOfDay(0.82), label: 'Call our team', f: 3, ms: 3600, who: 'you',
    copy: { title: 'Or call our team.', body: "Call Cleanse and we'll let your cleaner know. We stay in the middle, so your number is never shared." } },
  { r: rawOfDay(0.97), label: 'Arrived', f: 3, ms: 4600, who: 'you',
    copy: { title: 'Arrived, equipment checked.', body: "You're told the moment your cleaner arrives, with their cleaning equipment verified and ready." } },
  { r: rawOfLive(0.33), label: 'Room by room', f: 3, ms: 5600, live: true, who: 'shared',
    copy: { title: 'Room by room, live.', body: "On the day, your cleaner's before and after photos arrive in a shared live gallery that updates while you watch.", count: 'rooms' } },
  { r: rawOfLive(0.553), label: 'Point it out', f: 4, ms: 3800, who: 'you',
    copy: { title: 'Spot something? Mark it.', body: 'Open any photo during the clean and draw around the spot that needs another pass.' } },
  { r: rawOfLive(0.5995), label: 'Say what it needs', f: 4, ms: 2800, who: 'you',
    copy: { title: 'Say what it needs.', body: 'Add a short note, like “Could you clean this area again?”, and send it as a photo fix.' } },
  { r: rawOfLive(0.672), label: 'Sent to your cleaner', f: 4, ms: 3000, who: 'cleaner',
    copy: { title: 'It lands with your cleaner.', body: "The fix appears in your cleaner's app right away, with your marked photo and your note." } },
  { r: rawOfLive(0.79), label: 'Fixed', f: 4, ms: 3800, who: 'cleaner',
    copy: { title: 'Get it fixed.', body: 'Your cleaner fixes the spot and retakes the photo. The updated photo goes live in the room gallery.' } },
  { r: rawOfOld(0.9), label: 'Before your clean', f: -1, ms: 2400, lead: 0, wait: rawOfOld(0.81) }, // the finale
];
const LAST = SCENES.length - 1;
const WHO = { shared: 'Shared live gallery', you: 'Your app', cleaner: "Your cleaner's app" };
// each feature's stretch of the track (for its button's progress line): from the frame before its first scene to its last
const FEATURE_SPAN = FEATURES.map((F, i) => {
  const last = SCENES.reduce((m, s, j) => (s.f === i ? j : m), F.first);
  return { from: SCENES[F.first - 1].r, to: SCENES[last].r };
});
const featureOf = (scene) => (scene === LAST ? FEATURES.length : SCENES[scene].f);
// one curve for every scene: a gentle start and a long settle, close to even in the middle, so the beats inside a
// scene keep their spacing (2026-12-07; it was [0.6, 0.02, 0.2, 1], which rushed the middle of each scene)
const STEP_EASE = [0.42, 0.02, 0.26, 1];
/* TOUCH (phones and tablets). Until 2026-12-07 touch played everything faster (60% of the time) and a second tap hurried
   the scene that was playing; both are gone: the owner found phones rushed. Now:
   - tempo     1: the same pace as a computer
   - ease      the same curve
   - back      going back is a quicker rewind (a rewind is not the moment to read)
   - dwell     after a scene lands, a tap that was made while it played waits this long before the next scene starts
   - hold      reduced motion: the pause after an instant change */
const TAP = { tempo: 1, ease: STEP_EASE, back: 0.5, hold: 380 };
const DWELL = 650;
const CUT = { out: 0.32, in: 0.5 }; // a jump to a feature: the stage fades to black, cuts, and fades back in (seconds)

/* the player: plays one scene at a time; asking for more while a scene plays queues ONE more (never skips) */
function useScenes(still, tap) {
  const rv = useMotionValue(0);
  const pulse = useMotionValue(0); // 0 → 1 → 0 over each step: the "camera breath" (desktop)
  const cut = useMotionValue(0); // the black cut between features (cue)
  const [scene, setScene] = useState(0);
  const at = useRef(0); const busy = useRef(false); const queue = useRef(0); const runs = useRef([]);
  const playing = useRef({ t0: 0, ms: 1 }); // when the current scene started and how long it plays
  const stopAll = () => { runs.current.forEach((a) => a.stop()); runs.current = []; };
  // the black cut of a jump (cue) runs on its own, so a scene starting never freezes it half way
  const cutRun = useRef(null); const cueTok = useRef(0);
  const clearCut = () => { cueTok.current++; cutRun.current?.stop(); cutRun.current = cut.get() > 0 ? animate(cut, 0, { duration: 0.3, ease: 'easeOut' }) : null; };
  const go = useCallback((to, { jump = false, fromCue = false } = {}) => {
    to = Math.max(0, Math.min(LAST, to));
    const from = at.current;
    if (to === from && !busy.current) return;
    stopAll();
    if (!fromCue) clearCut(); // anything else that moves the story cancels a jump in progress
    at.current = to; setScene(to);
    if (still) {
      // reduced motion: the scene changes at once, then holds for a moment so one gesture is still one scene
      const holdMs = tap ? TAP.hold : 700;
      rv.set(SCENES[to].r);
      busy.current = true; playing.current = { t0: performance.now(), ms: holdMs };
      const hold = setTimeout(() => { busy.current = false; queue.current = 0; }, holdMs);
      runs.current = [{ stop: () => clearTimeout(hold) }];
      return;
    }
    const fwd = to > from;
    const span = Math.abs(to - from);
    const one = span === 1 && !jump;
    // one scene forward: its own pace, after its words have started (lead); back: a quicker rewind; a jump: a fast
    // scrub through what lies between
    const lead = one && fwd ? (SCENES[to].lead ?? LEAD) : 0;
    const ms = one ? (fwd ? SCENES[to].ms : SCENES[from].ms * TAP.back) : Math.min(2600, 900 + span * 260);
    busy.current = true;
    playing.current = { t0: performance.now(), ms: ms + lead };
    const finish = () => {
      const q = queue.current; queue.current = 0;
      const next = at.current + q;
      if (!q || next < 0 || next > LAST) { busy.current = false; return; }
      // a step asked for while this scene played: let this one land and be seen, then play it
      const wait = setTimeout(() => { busy.current = false; go(next); }, DWELL);
      runs.current = [{ stop: () => clearTimeout(wait) }];
    };
    const run = animate(rv, SCENES[to].r, { duration: ms / 1000, delay: lead / 1000, ease: tap ? TAP.ease : STEP_EASE, onComplete: finish });
    if (tap) { runs.current = [run]; return; } // touch: no camera breath (it scales the whole stage on every frame)
    const breath = animate(pulse, [0, 1, 0], { duration: Math.max(0.9, ms / 1000), delay: lead / 1000, ease: 'easeInOut', times: [0, 0.35, 1] });
    runs.current = [run, breath];
  }, [rv, pulse, cut, still, tap]);
  // a step forward or back; returns false at either end (then the page is free to scroll on).
  // While a scene plays, one more step can be queued once `queueAfter` (0–1) of it has played; it plays after this one
  // has landed and held for DWELL. Nothing is ever skipped or sped up.
  const step = useCallback((dir, { queueAfter = 0.25 } = {}) => {
    const next = at.current + dir;
    if (busy.current) {
      if (next < 0 || next > LAST) return true; // let the scene that is playing finish before letting go
      const played = (performance.now() - playing.current.t0) / playing.current.ms;
      if (played >= queueAfter) queue.current = dir;
      return true;
    }
    if (next < 0 || next > LAST) return false;
    go(next); return true;
  }, [go]);
  // straight to a scene (a feature button, a tile's "Watch the demo", Replay): a short fade to black, a cut to the
  // frame just before it, a fade back in, then the scene plays at its own pace
  const cue = useCallback((to) => {
    to = Math.max(0, Math.min(LAST, to));
    stopAll(); queue.current = 0;
    if (still || to === 0) { go(to, { jump: true }); return; }
    const tok = ++cueTok.current;
    busy.current = true;
    playing.current = { t0: performance.now(), ms: (CUT.out + CUT.in) * 1000 + SCENES[to].ms };
    cutRun.current?.stop();
    cutRun.current = animate(cut, 1, { duration: CUT.out, ease: 'easeIn', onComplete: () => {
      if (tok !== cueTok.current) return; // cancelled while the stage went dark
      at.current = to - 1; setScene(to - 1); rv.set(SCENES[to - 1].r);
      cutRun.current = animate(cut, 0, { duration: CUT.in, ease: 'easeOut', delay: 0.12 });
      const wait = setTimeout(() => { if (tok !== cueTok.current) return; busy.current = false; go(to, { fromCue: true }); }, 260);
      runs.current = [{ stop: () => clearTimeout(wait) }];
    } });
  }, [cut, go, rv, still]);
  const reset = useCallback(() => { stopAll(); cueTok.current++; cutRun.current?.stop(); cutRun.current = null; queue.current = 0; busy.current = false; at.current = 0; setScene(0); rv.set(0); cut.set(0); }, [rv, cut]);
  const isBusy = useCallback(() => busy.current, []);
  return useMemo(() => ({ rv, pulse, cut, scene, go, step, cue, reset, isBusy, at }), [rv, pulse, cut, scene, go, step, cue, reset, isBusy]);
}

const typingIn = (el) => !!el?.closest?.('input, textarea, select, [contenteditable="true"], .chat-panel');

/* desktop: the stage pins, the wheel plays scenes. Engaged only while the stage fills the screen, entered from above;
   at either end the gesture is handed back to the page, so the visitor always scrolls on. */
function useWheelDriver({ enabled, track, sec, player, still }) {
  const active = useRef(false);
  const [engaged, setEngaged] = useState(false);
  const pl = useRef(player); pl.current = player;
  useEffect(() => {
    if (!enabled) return undefined;
    const lenis = () => window.__lenis;
    const geom = () => {
      const el = track.current; if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, docTop: r.top + scrollY, h: el.offsetHeight, inZone: r.top <= 2 && r.bottom >= innerHeight - 2 };
    };
    const hold = (y) => { const l = lenis(); if (l) l.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y); };
    let engagedAt = 0;
    const setActive = (v) => { active.current = v; setEngaged(v); if (v) engagedAt = performance.now(); };
    let prevTop = geom()?.top ?? 1;
    // the stage only catches the page on the visitor's own scrolling (the wheel, the scroll keys) or after "Watch the
    // demo" (arm). A jump from a link, the scrollbar or a script passes over it (2026-12-07: since the app section moved
    // up under the hero, the nav's Services and How it works lie past the stage, and their jumps were caught in it).
    let lastInput = -1e9, armedUntil = 0;
    const byVisitor = () => {
      const now = performance.now();
      if (now < armedUntil) return true;
      const l = lenis();
      const scripted = !!l && l.isScrolling === 'smooth' && Math.abs(l.targetScroll - l.animatedScroll) < 0.5; // a Lenis scrollTo: its target follows the animation
      return !scripted && now - lastInput < 1600;
    };

    const onScroll = () => {
      const z = geom(); if (!z) return;
      const P = pl.current;
      const crossedDown = prevTop > 2 && z.top <= 2; // arrived from above (or overshot past the pin in one frame)
      if (!active.current && crossedDown && P.at.current < LAST && byVisitor()) {
        setActive(true);
        // hold the page inside the pinned span (stop any glide in flight, pull back an overshoot)
        const minY = z.docTop, maxY = z.docTop + z.h - innerHeight - 2;
        hold(Math.min(maxY, Math.max(minY, scrollY)));
      } else if (active.current && !z.inZone) setActive(false); // left by the scrollbar or a link
      // the visitor went back above the section: next time it plays from the first scene again
      if (z.top > innerHeight && P.at.current !== 0 && !P.isBusy()) P.reset();
      prevTop = z.top;
    };

    let gst = { last: 0, start: 0, acc: 0, fired: false, prev: 0 };
    const onWheel = (e) => {
      lastInput = performance.now();
      if (!active.current || typingIn(e.target) || e.ctrlKey) return;
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      if (Math.abs(e.deltaX) > Math.abs(dy)) return;
      const now = performance.now(), a = Math.abs(dy);
      // a new gesture: a pause in the stream, or a fresh swipe rising out of the trackpad's glide
      if (now - gst.last > 190 || (gst.fired && now - gst.start > 360 && a > gst.prev * 2.2 && a > 14)) gst = { last: now, start: now, acc: 0, fired: false, prev: 0 };
      gst.last = now; gst.prev = a; gst.acc += dy;
      // the scroll that carried the visitor in is absorbed: the first scene is shown, not skipped
      if (now - engagedAt < 650) gst.fired = true;
      if (!gst.fired && Math.abs(gst.acc) >= 22) {
        gst.fired = true;
        const dir = gst.acc > 0 ? 1 : -1;
        if (!pl.current.step(dir, { queueAfter: 0.6 })) { setActive(false); return; } // an end: this gesture scrolls the page on
      }
      e.preventDefault(); e.stopImmediatePropagation(); // the rest of the gesture belongs to the scene
    };
    const skipOut = () => {
      setActive(false);
      const s = sec.current; if (!s) return;
      // to the top of "Also in the app", which rises over the last screen of this section
      const y = Math.round(s.getBoundingClientRect().bottom + scrollY - innerHeight);
      pl.current.go(LAST, { jump: true });
      const l = lenis(); if (l && !still) l.scrollTo(y, { duration: 1.4 }); else scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' });
    };
    const onKey = (e) => {
      const k = e.key;
      if (/^(Arrow(Down|Up)|Page(Down|Up)| )$/.test(k)) lastInput = performance.now();
      if (!active.current || typingIn(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (k === 'Escape') { e.preventDefault(); skipOut(); return; }
      const dir = k === 'ArrowDown' || k === 'ArrowRight' || k === 'PageDown' || (k === ' ' && !e.shiftKey) ? 1 : k === 'ArrowUp' || k === 'ArrowLeft' || k === 'PageUp' || (k === ' ' && e.shiftKey) ? -1 : 0;
      if (!dir) return;
      if (e.target.closest?.('button, a') && k === ' ') return; // space presses a focused control
      if (pl.current.step(dir, { queueAfter: 0.6 })) e.preventDefault(); else setActive(false);
    };
    window.__apSkip = skipOut;
    // "Watch the demo": the scroll that brings the stage in may take hold of it; already there, it takes hold now
    window.__apArm = () => { armedUntil = performance.now() + 2600; const z = geom(); if (z && Math.abs(z.top) <= 4 && !active.current) setActive(true); };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('wheel', onWheel, { passive: false, capture: true });
    addEventListener('keydown', onKey);
    onScroll();
    return () => {
      removeEventListener('scroll', onScroll); removeEventListener('wheel', onWheel, { capture: true }); removeEventListener('keydown', onKey);
      delete window.__apSkip; delete window.__apArm; active.current = false;
    };
  }, [enabled, track, sec, still]);
  return engaged;
}

/* TOUCH (phones and tablets), 2026-12-10: the story is SCROLLED. Until then a phone tapped from scene to scene; the
   owner asked for "a scrollable mobile experience" in the manner of the reference site (creative-gnome-0c87af): the
   stage stays put while the scroll tells the story, each stage arriving in turn.

   The section is as tall as the story. After a short rest on the camera (STRETCH.first), every scene owns a stretch of
   the scroll (stretchOf, in screens: longer scenes get more), and inside its stretch
     0 to dz     the scene's words arrive and nothing moves yet (words first, as on a computer)
     dz to tr    the scene's move, following the scroll, on the same curve as a computer (STEP_EASE)
     tr to 1     a hold: the scene rests, finished, for as long as the visitor reads
   What the stage shows (`u`, in scenes) follows the scroll position through a short damping, and while a scene is
   moving it goes no faster than about half its designed time (minDur): a hard swipe across several scenes plays each
   of them in turn, quicker but whole, instead of skipping them, and the stage catches up a moment after the swipe ends.
   The page itself is never held, slowed or snapped: it scrolls exactly as the finger moves it. */
const STRETCH = { first: 0.3, dz: 0.1, tr: 0.62 };
const stretchOf = (i) => Math.max(0.6, Math.min(0.9, 0.36 + (SCENES[i].ms / 1000) * 0.09));
const TOUCH_SPAN = SCENES.reduce((a, _, i) => a + (i ? stretchOf(i) : STRETCH.first), 0); // screens of scroll for the story
// where each scene's stretch ends, as a fraction of the story's scroll (scene i runs from CUM[i - 1] to CUM[i])
const CUM = SCENES.reduce((c, _, i) => [...c, (i ? c[i - 1] : 0) + (i ? stretchOf(i) : STRETCH.first) / TOUCH_SPAN], []);
const stepEase = cubicBezier(...STEP_EASE);
const minDur = (i) => Math.max(1.1, (SCENES[i].ms / 1000) * 0.5); // seconds: the quickest a scene's move may play
const uOfFrac = (f) => {
  if (f <= CUM[0]) return 0;
  for (let i = 1; i <= LAST; i++) if (f <= CUM[i]) return i - 1 + (f - CUM[i - 1]) / (CUM[i] - CUM[i - 1]);
  return LAST;
};
const fracOfU = (u) => {
  if (u <= 0) return 0;
  const i = Math.min(LAST, Math.floor(u) + 1);
  return CUM[i - 1] + (u - (i - 1)) * (CUM[i] - CUM[i - 1]);
};
const rvOfU = (u) => {
  if (u <= 0) return 0;
  const i = Math.min(LAST, Math.floor(u) + 1);
  const t = clamp01((u - (i - 1) - STRETCH.dz) / (STRETCH.tr - STRETCH.dz));
  return lerp(SCENES[i - 1].r, SCENES[i].r, stepEase(t));
};
// the fastest `u` may travel (scenes per second): slow while a scene moves, quick through its words and its hold. When
// the stage is far behind the scroll it may hurry a little (up to 2.5x going on), so a long swipe is not a long wait;
// going back is a rewind, not a reading, so it is quick
const rateCap = (u, dir, gap) => {
  const i = Math.min(LAST, Math.floor(u) + 1), f = u - (i - 1);
  if (dir < 0) return Math.max(3, 4 * Math.min(3, gap));
  const hurry = Math.min(2.5, Math.max(1, 1 + (gap - 1) * 0.5));
  if (u <= 0 || f < STRETCH.dz - 0.002 || f > STRETCH.tr + 0.002) return 3 * hurry;
  return ((STRETCH.tr - STRETCH.dz) / minDur(i)) * hurry;
};
const holdU = (i) => (i <= 0 ? 0 : i - 1 + STRETCH.tr + 0.1); // a scene at rest, finished, its words on
const startU = (i) => (i <= 0 ? 0 : i - 1 + 0.04); // a scene's words on, its move not started

function useSwipeDriver({ enabled, track, stage, sec, rv, cut, still }) {
  const [scene, setScene] = useState(0);
  const st = useRef({ u: 0, target: 0, scene: 0, raf: 0, last: 0, tok: 0 });
  const nav = useRef(null);
  useEffect(() => {
    if (!enabled) return undefined;
    const S = st.current;
    const geo = () => {
      const el = track.current, sg = stage.current; if (!el || !sg) return null;
      const r = el.getBoundingClientRect(), sh = sg.offsetHeight;
      // `on`: enough of the stage is in sight to watch. Past the story the sheet rises over it (its top is the measure's
      // bottom), so once the sheet covers most of the screen the stage counts as gone: a jump from the menu to Services
      // must not leave it playing all its scenes, unseen, under the sheet
      return { top: r.top, docTop: r.top + scrollY, span: Math.max(1, el.offsetHeight - sh), on: r.top < innerHeight * 0.65 && r.bottom > innerHeight * 0.35 };
    };
    const pick = () => {
      let s = S.scene; const u = S.u;
      while (s < LAST && u >= s + 0.03) s++; // the next scene's words come on a little into its stretch...
      while (s > 0 && (u < s - 1 || u <= 0)) s--; // ...and go back only once it is left behind (no flicker at the edge; at the very start, the camera)
      if (s !== S.scene) { S.scene = s; setScene(s); }
    };
    // reduced motion: no scrubbing, each scene is shown finished as its stretch arrives
    const apply = () => rv.set(still ? SCENES[S.scene].r : rvOfU(S.u));
    const frame = (now) => {
      S.raf = 0;
      const dt = S.last ? Math.min(0.05, (now - S.last) / 1000) : 1 / 60; S.last = now;
      const d = S.target - S.u;
      if (Math.abs(d) < 2e-4) S.u = S.target;
      else {
        let step = d * (1 - Math.exp(-dt * 7));
        const cap = rateCap(S.u, Math.sign(d), Math.abs(d)) * dt;
        if (Math.abs(step) > cap) step = Math.sign(d) * cap;
        S.u += step;
      }
      pick(); apply();
      if (S.u !== S.target) S.raf = requestAnimationFrame(frame); else S.last = 0;
    };
    // (2026-12-10, speed) far from the story the stage is not measured on every scroll (each measure forced a layout of
    // the whole page); an observer says when it is near, and while it is away the story simply rests at its start or end
    let near = true;
    // (2026-12-12) while the stage is on screen the site's chat button steps aside (it sat on the controls); it comes
    // back as soon as the story is left. Toggled only when that changes, on the chat's own box (no page-wide restyle)
    const chat = document.querySelector('.chatbot');
    const tuck = (on) => { if (S.tucked !== on) { S.tucked = on; chat?.classList.toggle('is-tucked', on); } };
    const read = () => {
      if (!near) return;
      const z = geo(); if (!z) return;
      tuck(z.on);
      S.target = uOfFrac(clamp01(-z.top / z.span));
      // off screen (or reduced motion) there is nothing to play: the stage simply takes up the scroll position. The same
      // when it comes back on screen far from where it was left (a menu link, a jump from further down the page): it cuts
      // straight there instead of rewinding through every scene in between
      const jump = !S.wasOn && Math.abs(S.target - S.u) > 1.5;
      S.wasOn = z.on;
      if (still || !z.on || jump) { cancelAnimationFrame(S.raf); S.raf = 0; S.last = 0; S.u = S.target; pick(); apply(); return; }
      if (!S.raf) S.raf = requestAnimationFrame(frame);
    };
    const yOf = (u) => { const z = geo(); return z ? Math.round(z.docTop + fracOfU(u) * z.span) : scrollY; };
    const glide = (y) => scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' });
    // a cut: the stage fades to black, the page jumps (the stage shows the new place at once), it fades back in, then
    // `then` runs (a glide that plays the scene)
    const cutTo = (u, then) => {
      const tok = ++S.tok;
      const land = () => {
        if (tok !== S.tok) return;
        scrollTo({ top: yOf(u), behavior: 'instant' });
        S.target = S.u = u; cancelAnimationFrame(S.raf); S.raf = 0; S.last = 0; pick(); apply();
        if (still) { then?.(); return; }
        animate(cut, 0, { duration: CUT.in, ease: 'easeOut', delay: 0.1 });
        if (then) setTimeout(() => { if (tok === S.tok) then(); }, 420);
      };
      if (still) land(); else animate(cut, 1, { duration: CUT.out, ease: 'easeIn', onComplete: land });
    };
    nav.current = {
      // Next / Back: glide to the next (or previous) scene at rest; the stage plays it on the way
      step: (dir) => { const to = Math.max(0, Math.min(LAST, S.scene + dir)); glide(yOf(holdU(to))); return true; },
      // a feature button: cut to the start of its first scene, then glide through it
      cue: (to) => { to = Math.max(1, Math.min(LAST, to)); cutTo(startU(to), () => glide(yOf(holdU(to)))); },
      // Replay: cut back to the camera
      replay: () => cutTo(0),
      // Skip App Demo (2026-12-12): a short fade, then the page is at Services (#estimate), its heading in focus. It used
      // to glide on to the sheet over the finale, which left the visitor above the Download bar, not at Services
      skip: () => {
        const tok = ++S.tok;
        const go = () => {
          if (tok !== S.tok) return;
          const el = document.getElementById('estimate');
          if (el) {
            el.scrollIntoView({ block: 'start', behavior: 'instant' });
            if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
            // a moment later: until touch-perf.js sees it on screen the section is still marked far (hidden), and a
            // hidden element can't take focus
            setTimeout(() => el.focus({ preventScroll: true }), 150);
          }
          animate(cut, 0, { duration: 0.25, ease: 'easeOut', delay: 0.05 });
        };
        if (still) go(); else animate(cut, 1, { duration: CUT.out, ease: 'easeIn', onComplete: go });
      },
      at: { get current() { return S.scene; } },
    };
    const io = new IntersectionObserver(([e]) => {
      near = e.isIntersecting;
      if (near) { read(); return; }
      S.wasOn = false; tuck(false);
      S.target = S.u = uOfFrac(e.boundingClientRect.top > 0 ? 0 : 1);
      cancelAnimationFrame(S.raf); S.raf = 0; S.last = 0; pick(); apply();
    }, { rootMargin: '50% 0px' });
    if (track.current) io.observe(track.current);
    addEventListener('scroll', read, { passive: true });
    addEventListener('resize', read);
    read();
    return () => { io.disconnect(); removeEventListener('scroll', read); removeEventListener('resize', read); cancelAnimationFrame(S.raf); S.raf = 0; S.tok++; tuck(false); };
  }, [enabled, track, stage, sec, rv, cut, still]);
  return { scene, nav };
}

/* the pointer, for depth (desktop only): springs, so the layers drift rather than follow */
function usePointerDepth(enabled) {
  const tx = useMotionValue(0), ty = useMotionValue(0);
  const x = useSpring(tx, { stiffness: 55, damping: 18, mass: 0.9 }), y = useSpring(ty, { stiffness: 55, damping: 18, mass: 0.9 });
  useEffect(() => {
    if (!enabled) { tx.set(0); ty.set(0); return undefined; }
    const f = (e) => { tx.set((e.clientX / innerWidth) * 2 - 1); ty.set((e.clientY / innerHeight) * 2 - 1); };
    addEventListener('pointermove', f, { passive: true });
    return () => removeEventListener('pointermove', f);
  }, [enabled, tx, ty]);
  return useMemo(() => ({ x, y }), [x, y]);
}

const Chev = ({ d = 'r' }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d === 'r' ? <path d="m9 6 6 6-6 6" /> : d === 'l' ? <path d="m15 6-6 6 6 6" /> : d === 'd' ? <path d="m6 9 6 6 6-6" /> : <path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4" />}
  </svg>
);

/* the controls (2026-12-07): real buttons on every screen size.
   computer  bottom left: Back, then Next (it names what comes next), the scene count and the scroll hint;
             bottom right: "Skip the demo". The wheel and the arrow keys still step as before.
   touch     (2026-12-10, the story is scrolled) bottom: a wide Next that names the next scene and glides the page on to
             it, and Skip, which jumps past the demo. Back is the visitor's own scroll up. */
const nextName = (scene) => (scene === 0 ? 'Take the photo' : SCENES[scene + 1].label);
const Ico2 = { skip: <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M6.5 10l5.5 5.5 5.5-5.5M5 20h14" /></svg> };
const Controls = memo(function Controls({ scene, nav }) {
  const num = (n) => String(n).padStart(2, '0');
  const end = scene === LAST;
  const replay = nav.replay;
  const next = () => (end ? replay() : nav.step(1)); // a computer: a press while a scene plays waits for it, then plays
  const back = () => nav.step(-1);
  return (
    <>
      <p className="sr-only" aria-live="polite">Scene {scene + 1} of {SCENES.length}: {SCENES[scene].label}</p>
          <div className="aps-desk" data-no-tap>
            <span className="aps-meta" aria-hidden="true">
              <span className="aps-count">
                <span className="aps-num"><AnimatePresence mode="popLayout" initial={false}><motion.b key={scene} initial={{ y: '100%', opacity: 0 }} animate={{ y: '0%', opacity: 1 }} exit={{ y: '-100%', opacity: 0 }} transition={{ duration: 0.45, ease: EASE }}>{num(scene + 1)}</motion.b></AnimatePresence></span>
                <i>/ {num(SCENES.length)}</i>
              </span>
              {!end && <span className="aps-hint"><span className="aps-mouse"><i /></span>or scroll</span>}
            </span>
            <button type="button" className="aps-btn is-round" onClick={back} disabled={scene === 0} aria-label="Previous scene"><Chev d="l" /></button>
            <button type="button" className="aps-btn is-next" onClick={next} aria-label={end ? 'Replay the demo' : `Next scene: ${nextName(scene)}`}>
              <span>{end ? 'Replay' : scene === 0 ? 'Start the demo' : 'Next'}</span>{end ? <Chev d="o" /> : <Chev />}
            </button>
          </div>
          {!end && <button type="button" className="aps-skip" data-no-tap onClick={nav.skip}>Skip App Demo<Chev d="d" /></button>}
    </>
  );
});

/* touch (2026-12-12): one slim bar at the bottom instead of a Next button, Skip and five pills (they took 128 px).
   Left: the features as a segmented progress bar, the current one named above it; a tap on a segment cuts to that
   feature. Right: "Skip App Demo", straight to Services. The story itself is scrolled, so there is no Next. */
const TOUCH_BAR = 72; // px the bar keeps clear at the bottom of the stage (48 high, 12 from the edge, 12 of air)
const TouchBar = memo(function TouchBar({ rv, scene, nav }) {
  const cur = featureOf(scene);
  const F = FEATURES[Math.min(FEATURES.length - 1, Math.max(0, cur))]; // the finale counts as past the last feature
  return (
    <div className="aps-mbar" data-no-tap>
      <p className="sr-only" aria-live="polite">Scene {scene + 1} of {SCENES.length}: {SCENES[scene].label}</p>
      <nav className="aps-prog" aria-label="App features in the demo">
        <span className="aps-prog-t" aria-hidden="true"><b>{F.n}</b><i>/ 0{FEATURES.length}</i>{F.label}</span>
        <span className="aps-prog-segs">
          {FEATURES.map((G, i) => (
            <ProgSeg key={G.n} G={G} i={i} rv={rv} state={i === cur ? 'is-on' : i < cur ? 'is-past' : ''} onGo={() => nav.cue(G.first)} />
          ))}
        </span>
      </nav>
      <button type="button" className="aps-skipapp" onClick={nav.skip}><span>Skip App Demo</span>{Ico2.skip}</button>
    </div>
  );
});
function ProgSeg({ G, i, rv, state, onGo }) {
  const span = FEATURE_SPAN[i];
  const fill = useTransform(rv, (v) => clamp01((v - span.from) / (span.to - span.from)));
  return (
    <button type="button" className={`aps-seg ${state}`} onClick={onGo} aria-current={state === 'is-on' ? 'step' : undefined} aria-label={`Feature ${G.n}: ${G.name}`}>
      <i><motion.i style={{ scaleX: fill }} /></i>
    </button>
  );
}

/* the four features as buttons: each shows its own progress and jumps straight to its first scene */
const Hud = memo(function Hud({ rv, scene, nav }) {
  const cur = featureOf(scene);
  return (
    <nav className="ap-hud" aria-label="App features in the demo" data-no-tap>
      {FEATURES.map((F, i) => (
        <HudButton key={F.n} F={F} i={i} rv={rv} state={i === cur ? 'is-on' : i < cur ? 'is-past' : ''} onGo={() => nav.cue(F.first)} />
      ))}
    </nav>
  );
});
function HudButton({ F, i, rv, state, onGo }) {
  const span = FEATURE_SPAN[i];
  const fill = useTransform(rv, (v) => clamp01((v - span.from) / (span.to - span.from)));
  return (
    <button type="button" className={`ap-hud-b ${state}`} onClick={onGo} aria-current={state === 'is-on' ? 'step' : undefined} aria-label={`Feature ${F.n}: ${F.name}`}>
      <b>{F.n}</b><span className="is-long">{F.label}</span><span className="is-short">{F.short}</span>
      <i className="ap-hud-fill"><motion.i style={{ scaleX: fill }} /></i>
    </button>
  );
}

/* Everything the stage decides from the track position while rendering, as one string (2026-12-10, speed). Until then
   the whole stage re-rendered on every frame of a scene (React work on every frame, the main cause of the stutter on
   phones). Now it re-renders only when one of these changes: a flag, a count, a typed letter. Everything that moves
   smoothly follows the motion values (sp, dsp, lsp) without React. Keep it in step with Stage's render (and the
   trackSig / liveSig of TrackApp.jsx and LiveApp.jsx): a value read from p, d, q or r that is missing here would show late. */
function sigOf(r) {
  const p = oldOf(r), d = dayOf(r), q = liveOf(r);
  return [
    +(r > A + 1e-4 && r < B), ...SCENES.filter((S) => S.wait != null).map((S) => +(r >= S.wait - 1e-4)), ...SCENES.filter((S) => S.waitM != null).map((S) => +(r >= S.waitM - 1e-4)),
    p < CH[3] ? 0 : p < CH[4] ? 1 : 2, +(p < T.bare), +(p >= T.shot - 0.006), +(p >= T.shot), +(p < T.shot + 0.012), +(p < T.fan[0]),
    +(p >= T.press[0] && p < T.press[1]), Math.round(INSTRUCTION.length * seg(p, T.words)), Math.round(WORDS.length * seg(p, T.words)),
    +(p >= T.instrIn[0]), +(p >= T.added), +(p >= T.flip), Math.max(1, Math.min(5, Math.ceil((seg(p, T.fan) * 5) / 0.85))),
    Math.round(NOTE.length * seg(p, T.note)), +(p > T.note[0]),
    +(d > 0), +(q > 0), +(q < 0.2), trackSig(d), liveSig(q),
  ].join('|');
}

export default function ApertureStepped() {
  const still = !!useReducedMotion();
  const mobile = useMedia('(max-width: 899px)');
  // the INTERACTION follows the device (a mouse or trackpad on a wide screen steps a scene per gesture; touch scrolls
  // through the story: 'tap' is the touch mode's old name, kept for its CSS hooks); the LAYOUT still follows the width
  const fineWide = useMedia('(hover: hover) and (pointer: fine) and (min-width: 900px)');
  const mode = fineWide ? 'scroll' : 'tap';
  const track = useRef(null); const sec = useRef(null); const stageRef = useRef(null);
  const tap = mode === 'tap';
  const player = useScenes(still, tap);
  const { rv, pulse, cut } = player;
  const engaged = useWheelDriver({ enabled: mode === 'scroll', track, sec, player, still });
  const swipe = useSwipeDriver({ enabled: tap, track, stage: stageRef, sec, rv, cut, still });
  const scene = tap ? swipe.scene : player.scene;
  // what the buttons do: a computer plays scenes; touch glides the page (the stage follows)
  const nav = useMemo(() => (tap
    ? { step: (dir) => swipe.nav.current?.step(dir), cue: (to) => swipe.nav.current?.cue(to), replay: () => swipe.nav.current?.replay(), skip: () => swipe.nav.current?.skip() }
    : { step: (dir) => player.step(dir, { queueAfter: 0 }), cue: player.cue, replay: () => player.cue(1), skip: () => window.__apSkip?.() }), [tap, swipe.nav, player]);
  const par = usePointerDepth(mode === 'scroll' && !still);
  useEffect(() => { window.__aps = { player, mode, nav, scene: () => (tap ? swipe.nav.current?.at.current : player.at.current) }; }, [player, mode, nav, tap, swipe.nav]); // for the lab's own tests

  // the tiles above the stage ("Watch the demo", features.js): bring the stage into view, then cut to that feature
  const pl = useRef(player); pl.current = player;
  useEffect(() => {
    let poll = 0;
    window.__apDemo = (fi) => {
      const el = track.current; const F = FEATURES[fi]; if (!el || !F) return;
      clearInterval(poll);
      const y = Math.round(el.getBoundingClientRect().top + scrollY);
      const l = window.__lenis;
      window.__apArm?.(); // computers: the stage takes hold of the wheel once it arrives
      if (Math.abs(el.getBoundingClientRect().top) > 4) {
        if (l && !still) l.scrollTo(y, { duration: 1.3, easing: (t) => 1 - Math.pow(1 - t, 4), force: true });
        else scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' });
      }
      // start once the stage fills the screen (or after 2.2 s, whatever the scroll did)
      const t0 = performance.now();
      poll = setInterval(() => {
        const top = track.current?.getBoundingClientRect().top ?? 0;
        if (Math.abs(top) <= 4 || performance.now() - t0 > 2200) { clearInterval(poll); pl.current.cue(F.first); }
      }, 80);
    };
    if (tap) window.__apDemo = (fi) => { const F = FEATURES[fi]; if (F) nav.cue(F.first); }; // touch: the cut lands there itself
    return () => { clearInterval(poll); delete window.__apDemo; };
  }, [still, tap, nav]);

  // everything on the stage reads the same timeline as before: spOld/p for the story, lsp/q for the live part
  const spOld = useTransform(rv, oldOf);
  const dsp = useTransform(rv, dayOf);
  const lsp = useTransform(rv, liveOf);
  const [r, setR] = useState(0);
  const sigRef = useRef('');
  useMotionValueEvent(rv, 'change', (v) => { const k = sigOf(v); if (k !== sigRef.current) { sigRef.current = k; setR(v); } });
  const p = oldOf(r), d = dayOf(r), q = liveOf(r);
  const lastP = useRef(0);
  useLayoutEffect(() => {
    const prev = lastP.current; lastP.current = p;
    const f = T.shot - 0.006;
    if (prev < f && p >= f && p < T.shot) focusSound();
    if (prev < T.shot && p >= T.shot && p < T.shot + 0.03) shutterSound();
  }, [p]);
  const lastQ = useRef(0);
  useLayoutEffect(() => {
    const prev = lastQ.current; lastQ.current = q;
    if (prev < L.capture && q >= L.capture && q < L.capture + 0.03) shutterSound();
  }, [q]);
  // what the words show: the scene's own (some wait for the camera to reach a point first), the finale, whose app it is
  const S = SCENES[scene];
  const waitAt = S.wait ?? (tap && mobile ? S.waitM : null);
  const copyScene = waitAt != null && r < waitAt - 1e-4 ? null : scene;
  const finaleOn = scene === LAST && r >= S.wait - 1e-4;
  const who = r > A + 1e-4 && r < B ? S.who ?? null : null;

  // the iris and the hand-off stay scroll moments: the section arriving, and the cards rising over it
  const { scrollYProgress: arrive } = useScroll({ target: track, offset: ['start end', 'start start'] });
  const irisR = useTransform(arrive, (a) => lerp(4, 86, clamp01((a - 0.15) / 0.77)));
  const iris = useMotionTemplate`circle(${irisR}% at 50% 55%)`;
  const { scrollYProgress: hand } = useScroll({ target: track, offset: ['end end', 'end start'] });
  const handS = useSpring(hand, { stiffness: 220, damping: 40, mass: 0.4 });
  const recede = useTransform(handS, [0, 1], [1, 0.9]);
  const recedeR = useTransform(handS, [0, 1], [0, 36]);
  const dim = useTransform(handS, [0, 1], [0, 0.72]);

  // the camera breath on every step: a slight push-in and a deeper vignette that ease back as the scene lands
  const camScale = useTransform(pulse, [0, 1], [1, 1.018]);
  const vig = useTransform(pulse, [0, 1], [0, 0.42]);

  return (
    <MotionConfig reducedMotion="user">
      {/* the stage pins over the measure; one screen after it is the hand-off. Touch: the measure is the whole story */}
      <div className={`ap aps is-${mode}${engaged ? ' is-engaged' : ''}`} ref={sec} style={{ height: mode === 'scroll' ? '250svh' : `${Math.round((2 + TOUCH_SPAN) * 100)}svh` }}>
        <div className="ap-measure" ref={track} style={{ height: mode === 'scroll' ? '150svh' : `${Math.round((1 + TOUCH_SPAN) * 100)}svh` }} aria-hidden="true" />
        <motion.div className="ap-stage" ref={stageRef} style={still ? undefined : { clipPath: iris, scale: recede, borderRadius: recedeR }}>
          <motion.div className="aps-cam" style={still || tap ? undefined : { scale: camScale }}>
            <Stage sp={spOld} p={p} still={still} mobile={mobile} copyScene={copyScene} finaleOn={finaleOn} who={who} dsp={dsp} d={d} lsp={lsp} q={q} mode={mode} par={par} pad={tap && mobile ? TOUCH_BAR : 0} />
          </motion.div>
          {!still && !tap && <motion.div className="aps-vig" style={{ opacity: vig }} aria-hidden="true" />}
          {/* a jump to a feature: a short fade to black and back (cue) */}
          {!still && <motion.div className="ap-cut" style={{ opacity: cut }} aria-hidden="true" />}
          {!still && <motion.div className="ap-dim" style={{ opacity: dim }} aria-hidden="true" />}
          {tap ? <TouchBar rv={rv} scene={scene} nav={nav} /> : <><Hud rv={rv} scene={scene} nav={nav} /><Controls scene={scene} nav={nav} /></>}
        </motion.div>
      </div>
      <div className="sr-only">
        <p>A demo of the Cleanse app in five parts. One: show us what needs attention. Take reference photos with your camera or choose them from your photo library, as many as you need.
          Two: notes and special instructions. Add a note to each photo, and special instructions for the whole visit, such as where the supplies are.
          Three: before and after photos. Require before and after photos, and your cleaner documents every room.
          Four: live tracking and updates. Booking updates arrive as they happen, with your cleaner's details. Follow your cleaner's live location on the map with an updating arrival time, message or call the Cleanse team in the app, and they pass it on to your cleaner (cleaners and clients never contact each other directly, and your number is never shared), and you are told when they arrive, with their cleaning equipment verified. During the clean, before and after photos arrive room by room in a shared live gallery.
          Five: live markup and corrections. Circle a spot on any photo and add a note such as "Could you clean this area again?". It appears in your cleaner's app right away, and their updated photo goes live in the room gallery.</p>
        <p><a href={APP_STORE}>Download the Cleanse app on the App Store</a> <a href={PLAY_STORE}>Get it on Google Play</a> <a href="/book.html">Book a clean</a></p>
      </div>
    </MotionConfig>
  );
}
