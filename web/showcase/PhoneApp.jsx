/* The Cleanse app's real "Personalize" step (step 2 of 4), rebuilt in HTML from the owner's screen recording and
 * screenshots so it stays sharp at any size. Every word, control and colour here is taken from those references:
 *   - Require Before & After Photos: the switch, the Optional/Required badge and the card turning mint.
 *   - "What should your cleaner pay special attention to?": the live camera ("Point at the area to show us"),
 *     the shutter and "Choose from photo library", with the app's own explanation under it.
 *   - SPECIAL INSTRUCTIONS: the field, Add, "Mark as required", and an added instruction with its red remove button.
 *   - The floating "Estimated Total" sheet with Back and Continue.
 * Nothing that is not in the references is drawn inside the phone. (What happens to a photo after it is taken is
 * shown outside the phone, by the website, not as an app screen.)
 *
 * Shown on an iPhone (the app is on the App Store and Google Play): the iOS status bar, Dynamic Island and home
 * indicator are the device's, not the app's. Laid out at the iPhone's real size (393 x 852 points) and scaled as a
 * whole, so proportions never change.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

const EASE = [0.23, 1, 0.32, 1];
export const APP_W = 393; // iPhone 16 Pro, in points
export const APP_H = 852;

const I = {
  back: <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12H4M10 6l-6 6 6 6" /></svg>,
  check: (s = 13) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>,
  sparkles: <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"><path d="M10 3.5 11.6 8a3 3 0 0 0 1.9 1.9L18 11.5l-4.5 1.6a3 3 0 0 0-1.9 1.9L10 19.5l-1.6-4.5a3 3 0 0 0-1.9-1.9L2 11.5l4.5-1.6A3 3 0 0 0 8.4 8z" /><path d="M18.5 2.5v4M16.5 4.5h4M19 16v3M17.5 17.5h3" strokeLinecap="round" /></svg>,
  frame: <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 9V5h4M16 5h4v4M20 15v4h-4M8 19H4v-4" /></svg>,
  gallery: <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><rect x="6" y="3.5" width="14.5" height="12.5" rx="2" /><path d="M3.5 7.5v10a3 3 0 0 0 3 3h10" strokeLinecap="round" /><path d="m8.5 13.5 3.2-3.4 2.3 2.2 1.6-1.4 2.6 2.6" /><circle cx="15.6" cy="7.6" r="1.2" /></svg>,
  clock: <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" strokeLinecap="round" /></svg>,
  x: <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round"><path d="M7 7l10 10M17 7 7 17" /></svg>,
};

export function StatusBar({ dark }) {
  return (
    <div className={`pa-status${dark ? ' is-dark' : ''}`} aria-hidden="true">
      <span className="pa-time">9:41</span>
      <span className="pa-island" />
      <span className="pa-status-r">
        <svg viewBox="0 0 18 12" width="18" height="12"><rect x="0" y="8" width="3" height="4" rx="1" fill="currentColor" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" fill="currentColor" /><rect x="10" y="3" width="3" height="9" rx="1" fill="currentColor" /><rect x="15" y="0" width="3" height="12" rx="1" fill="currentColor" /></svg>
        <svg viewBox="0 0 16 12" width="16" height="12"><path d="M8 11.6 5.6 9.2a3.4 3.4 0 0 1 4.8 0zM3.3 6.9a6.6 6.6 0 0 1 9.4 0l1.4-1.4a8.6 8.6 0 0 0-12.2 0zM.9 4.5a10 10 0 0 1 14.2 0L16 3.6a11.3 11.3 0 0 0-16 0z" fill="currentColor" /></svg>
        <i className="pa-batt"><b /></i>
      </span>
    </div>
  );
}

function Stepper() {
  const steps = ['Property', 'Personalize', 'Schedule', 'Review & Pay'];
  return (
    <div className="pa-steps">
      <div className="pa-steps-head"><b>Personalize</b><span>Step 2 of 4</span></div>
      <ol>
        {steps.map((s, i) => (
          <li key={s} className={i === 0 ? 'is-done' : i === 1 ? 'is-on' : ''}>
            <i>{i === 0 ? I.check(12) : i + 1}</i><span>{s}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* The real "Require Before & After Photos" card, also used on its own (magnified in the showcase's loupe). */
export function BeforeAfterCard({ on }) {
  return (
          <div className={`pa-ba${on ? ' is-on' : ''}`}>
            <span className="pa-ba-emoji" aria-hidden="true">📸</span>
            <div className="pa-ba-text">
              <b>Require Before &amp; After Photos</b>
              <span>When required, cleaners will document their work before and after this booking.</span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.em key={on ? 'r' : 'o'} className={`pa-badge${on ? ' is-req' : ''}`}
                  initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }} transition={{ duration: 0.25, ease: EASE }}>
                  {on ? 'Required' : 'Optional'}
                </motion.em>
              </AnimatePresence>
            </div>
            <span className={`pa-switch${on ? ' is-on' : ''}`}><motion.i layout transition={{ type: 'spring', duration: 0.38, bounce: 0.25 }} /></span>
          </div>
  );
}

/**
 * props:
 *   photosOn      the Before & After switch
 *   at            'top' | 'attention' | 'special'  which part of the step is on screen
 *   shot          a number that changes every time the shutter is pressed (flash)
 *   frozen        the camera holds the frame it just took
 *   bare          the camera view without its hint and shutter (while it fills the screen)
 *   libraryPress  "Choose from photo library" is being pressed
 *   camSrc        what the live camera is pointed at
 *   camVideo      a video in the camera box instead (camFrom: the second it continues from; camHold: keep it paused;
 *                 camRate: its playback speed)
 *   camShotRef    a canvas for the photo just taken: the showcase draws the exact video frame into it, and it shows
 *                 while `frozen`
 *   instr         text typed into the special instructions field
 *   instrAdded    the instruction has been added
 *   typing        the field has focus
 */
// a video in the camera box: the owner's laundry-room recording while the special instruction about the laundry
// cupboard is written, or (stepped showcase) the walk-through of messy rooms the camera is pointed at.
// Muted, inline, looping, no controls; the muted property is set before play so phones allow it.
//   from  the second to continue from (where the last photo was taken), so the live view picks up where it froze
//   hold  keep it paused (while something covers it, or while the photo just taken is shown)
//   rate  playback speed (1 = as recorded)
function CamVideo({ src, from, hold, rate = 1 }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    if (from == null) return;
    try { ref.current.currentTime = from; } catch { /* not seekable yet: it starts from the beginning */ }
  }, [from]);
  useLayoutEffect(() => {
    const v = ref.current;
    v.muted = true; v.defaultMuted = true;
    v.defaultPlaybackRate = rate; v.playbackRate = rate;
    if (hold) v.pause();
    else v.play().catch(() => { /* the poster frame stays; it plays on the next user gesture */ });
  }, [src, hold, rate]);
  return <video ref={ref} className="pa-cam-img pa-cam-vid" src={src} muted autoPlay={!hold} loop playsInline preload="auto"
    disablePictureInPicture disableRemotePlayback aria-hidden="true" tabIndex={-1} />;
}

export default function PhoneApp({ photosOn, at, shot, frozen, bare, libraryPress, camSrc, camVideo, camFrom, camHold, camRate, camShotRef, instr, instrAdded, typing, still }) {
  const body = useRef(null);
  const att = useRef(null);
  const spec = useRef(null);
  const [marks, setMarks] = useState({ attention: 0, special: 0 });
  useLayoutEffect(() => {
    const m = () => setMarks({ attention: att.current.offsetTop - 10, special: spec.current.offsetTop - 276 /* more of the camera box (the laundry video) above, the added note still clear of the Estimated Total sheet */ });
    m();
    document.fonts?.ready.then(m);
  }, []);
  const y = at === 'top' ? 0 : -marks[at];

  return (
    <div className="pa" style={{ width: APP_W, height: APP_H }}>
      <StatusBar />
      <div className="pa-bar"><span className="pa-back">{I.back}</span><b>Personalize</b></div>
      <Stepper />
      <div className="pa-view">
        <motion.div ref={body} className="pa-body" animate={{ y }} transition={{ duration: still ? 0 : 1.1, ease: [0.65, 0, 0.35, 1] }}>
          <h3 className="pa-h">Personalize your clean</h3>
          <p className="pa-sub">Everything here is optional. Add helpful details, then scroll down to find add-on services.</p>

          <BeforeAfterCard on={photosOn} />

          <div className="pa-att" ref={att}>
            <div className="pa-att-head">
              <span className="pa-att-ico">{I.sparkles}</span>
              <div><b>What should your cleaner pay special attention to?</b><span>Optional photos or notes can point out work that may need additional cleaning time.</span></div>
            </div>
            <div className={`pa-cam${frozen ? ' is-frozen' : ''}`}>
              <AnimatePresence initial={false}>
                {camVideo ? (
                  <motion.div key={camVideo} className="pa-cam-fill" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
                    <CamVideo src={camVideo} from={camFrom} hold={camHold} rate={camRate} />
                  </motion.div>
                ) : (
                  <motion.img key={camSrc} src={camSrc} alt="" loading="lazy" className={`pa-cam-img${still ? '' : ' is-live'}`}
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }} />
                )}
              </AnimatePresence>
              {camShotRef && <canvas ref={camShotRef} className="pa-cam-shot" aria-hidden="true" />}
              {!bare && <span className="pa-cam-hint">{I.frame}Point at the area to show us</span>}
              <span className={`pa-shutter${bare ? ' is-bare' : ''}`}><motion.i key={shot} initial={shot ? { scale: 0.78 } : false} animate={{ scale: 1 }} transition={{ duration: 0.45, ease: EASE }} /></span>
              <AnimatePresence>
                {shot > 0 && <motion.span key={shot} className="pa-flash" initial={{ opacity: 0.95 }} animate={{ opacity: 0 }} transition={{ duration: 0.6, ease: 'easeOut' }} />}
              </AnimatePresence>
            </div>
            <motion.div className={`pa-lib${libraryPress ? ' is-press' : ''}`} animate={{ scale: libraryPress ? 0.97 : 1 }} transition={{ duration: 0.16 }}>
              <span className="pa-lib-ico">{I.gallery}</span>Choose from photo library
            </motion.div>
            <p className="pa-fine">Add as many helpful reference photos as you need. Photo notes are optional and can show what needs attention. These become a checklist for the cleaners. Requests are reviewed by an admin to ensure they meet our policy standards.</p>
          </div>

          <p className="pa-label" ref={spec}>SPECIAL INSTRUCTIONS</p>
          <div className="pa-field">
            <div className={`pa-input${typing ? ' is-focus' : ''}`}>
              {instr && !instrAdded ? <span className="pa-typed"><span>{instr}</span>{typing && <i className="pa-caret" />}</span>
                : <span className="pa-ph">{typing && <i className="pa-caret" />}e.g., Pay special attention to the kitchen; avoid be</span>}
            </div>
            <motion.span className="pa-add" animate={{ scale: instrAdded ? [0.9, 1] : 1 }} transition={{ duration: 0.25 }}>Add</motion.span>
          </div>
          <label className="pa-check"><i />Mark as required</label>
          <AnimatePresence initial={false}>
            {instrAdded && (
              <motion.div className="pa-item" initial={{ opacity: 0, height: 0, marginTop: 0 }} animate={{ opacity: 1, height: 'auto', marginTop: 12 }} exit={{ opacity: 0, height: 0, marginTop: 0 }} transition={{ duration: 0.45, ease: EASE }}>
                <div><b>{instr}</b><span>Optional</span></div><em>{I.x}</em>
              </motion.div>
            )}
          </AnimatePresence>
          <hr className="pa-rule" />
          <p className="pa-label">ADD-ON SERVICES</p>
          <div className="pa-addon"><b>Inside Microwave</b><span>Interior deep clean of microwave including turntable and walls</span><em>Est. $20</em><i /></div>
          <div className="pa-addon"><b>Inside Fridge</b><span>Complete interior deep clean of refrigerator, shelves, and drawers</span><em>Est. $30</em><i /></div>
        </motion.div>
      </div>
      <div className="pa-total">
        <small>Estimated Total</small>
        <b>$155.80–$188.60 CAD</b>
        <span>{I.clock}(about 3 hr 48 min–4 hr 36 min)</span>
        <div className="pa-total-btns"><em>Back</em><em className="is-go">Continue</em></div>
      </div>
      <span className="pa-home" aria-hidden="true" />
    </div>
  );
}
