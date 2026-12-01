/* The camera sound for the showcase's capture moment: a faint focus tick, then a crisp two-part phone shutter
 * ("ka-chik"). Synthesised with the Web Audio API (no audio file), about 120 ms long and quiet.
 *
 * Browsers only allow sound after a real user gesture, and scrolling does not count. So the audio context is created
 * or unlocked on the visitor's first tap, click or key press anywhere on the page. Until then, captures are silent.
 * iOS Safari also needs a buffer started inside that gesture, which unlock() does.
 */
let ctx = null;
let noise = null;
let lastShutter = 0;
let lastFocus = -1;

function context() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC({ latencyHint: 'interactive' });
  // one second of white noise, reused by every click
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

function unlock() {
  const c = context();
  if (!c) return;
  if (c.state === 'suspended') c.resume().catch(() => {});
  const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0); // iOS
  if (c.state !== 'suspended') off();
}
const EVENTS = ['pointerdown', 'touchend', 'keydown', 'click'];
function off() { EVENTS.forEach((e) => removeEventListener(e, unlock, true)); }
EVENTS.forEach((e) => addEventListener(e, unlock, { capture: true, passive: true }));

const ready = () => ctx && ctx.state === 'running' && !document.hidden;

// a short burst of filtered noise: the mechanical part of a click
function burst(t, { freq, q = 1, gain, decay, hp = 900 }) {
  const src = ctx.createBufferSource(); src.buffer = noise;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q;
  const hi = ctx.createBiquadFilter(); hi.type = 'highpass'; hi.frequency.value = hp;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.0012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  src.connect(bp).connect(hi).connect(g).connect(ctx.destination);
  src.start(t, Math.random() * 0.5, decay + 0.02);
}
// a tiny low "body" under the click, so it reads as a device rather than static
function thump(t, { from, to, gain, decay }) {
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + decay);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + decay + 0.02);
}

const log = (kind, at) => { (window.__labSound ||= { log: [] }).log.push({ kind, at }); };

/* the faint autofocus ticks, just before the capture */
export function focus() {
  if (!ready()) return;
  const t = ctx.currentTime + 0.005;
  lastFocus = performance.now();
  burst(t, { freq: 6200, q: 2.2, gain: 0.035, decay: 0.008, hp: 4000 });
  burst(t + 0.038, { freq: 6800, q: 2.2, gain: 0.028, decay: 0.008, hp: 4000 });
  log('focus', performance.now());
}

/* the shutter: two quick mechanical clicks, the second a touch brighter and quieter */
export function shutter() {
  if (!ready()) return;
  const now = performance.now();
  if (now - lastShutter < 450) return; // never stutter on a jittery scroll across the moment
  lastShutter = now;
  const t = ctx.currentTime + 0.005;
  burst(t, { freq: 3200, q: 0.8, gain: 0.55, decay: 0.032 });
  thump(t, { from: 190, to: 70, gain: 0.22, decay: 0.045 });
  burst(t + 0.062, { freq: 4300, q: 0.9, gain: 0.32, decay: 0.026 });
  thump(t + 0.062, { from: 230, to: 90, gain: 0.1, decay: 0.03 });
  log('shutter', now);
}

export const focusedRecently = () => performance.now() - lastFocus < 500;
