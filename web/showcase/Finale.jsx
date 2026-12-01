/* Lab v5: the iPhone in the page's close. The same device and the same real Personalize screen as the showcase
   (Before & After photos switched on), held still; site.js tilts it as the close arrives and with the pointer. */
import PhoneApp, { APP_W, APP_H } from './PhoneApp.jsx';

export default function Finale({ height }) {
  const s = height / APP_H, pw = APP_W * s;
  const b = 10.5 * s, t = 3.6 * s, r = 55 * s;
  const dw = pw + 2 * b, dh = height + 2 * b;
  return (
    <div className="lc-device" style={{ width: dw, height: dh }}>
      <div className="ax-device" style={{ borderRadius: r + b }}>
        <i className="ax-key is-action" style={{ top: 0.19 * dh, height: 0.04 * dh }} />
        <i className="ax-key is-up" style={{ top: 0.26 * dh, height: 0.075 * dh }} />
        <i className="ax-key is-down" style={{ top: 0.35 * dh, height: 0.075 * dh }} />
        <i className="ax-key is-power" style={{ top: 0.3 * dh, height: 0.11 * dh }} />
        <div className="ax-bezel" style={{ inset: t, borderRadius: r + b - t }}>
          <div className="ax-screen" style={{ inset: b - t, borderRadius: r }}>
            <div style={{ transform: `scale(${s})`, transformOrigin: '0 0' }}>
              <PhoneApp at="top" photosOn bare still camSrc="/images/before-after/gas-stovetop-before.jpg" />
            </div>
            <span className="ax-glare" />
          </div>
        </div>
      </div>
    </div>
  );
}
