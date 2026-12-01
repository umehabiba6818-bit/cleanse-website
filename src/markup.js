'use strict';
/* Photo markup shared by the server: validation of customer annotations and image dimensions.
 * Annotations are stored as data next to the untouched original photo. Every coordinate is a fraction (0..1)
 * of the photo's width or height, so the marks land on the same spot at any display size.
 *
 *   ellipse  { cx, cy, rx, ry }        "Mark Area" circle
 *   path     { points: [[x,y]], width } "Highlight" (wide see-through stroke)
 *   pen      { points: [[x,y]] }        "Draw" (thin freehand line)
 *   arrow    { x1, y1, x2, y2 }         "Arrow" from (x1,y1) pointing at (x2,y2)
 * Each mark can carry a written comment.
 */
const MARK_LIMITS = { marks: 12, markComment: 500, note: 1000, pathPoints: 150 };

function createMarkup(badRequest) {
  const unit = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
  const round = (v) => Math.round(v * 10000) / 10000;
  function text(value, field, max) {
    const t = typeof value === 'string' ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim() : '';
    if (t.length > max) throw badRequest(`${field} must be ${max} characters or fewer.`);
    return t;
  }
  function points(m, what) {
    const pts = Array.isArray(m.points) ? m.points : [];
    if (pts.length < 2 || pts.length > MARK_LIMITS.pathPoints || !pts.every((p) => Array.isArray(p) && p.length === 2 && unit(p[0]) && unit(p[1]))) {
      throw badRequest(`One of the ${what} is not valid. Please draw it again.`);
    }
    return pts.map(([x, y]) => [round(x), round(y)]);
  }
  /** Clean list of marks ({ shape, data, comment }) or a 400 error. */
  function cleanMarks(list, { required = true } = {}) {
    if (list === undefined || list === null) list = [];
    if (!Array.isArray(list)) throw badRequest('The marks on this photo are not valid.');
    if (required && !list.length) throw badRequest('Mark at least one area on the photo.');
    if (list.length > MARK_LIMITS.marks) throw badRequest(`You can add up to ${MARK_LIMITS.marks} marks on one photo.`);
    return list.map((m, i) => {
      const comment = text(m?.comment, `Comment ${i + 1}`, MARK_LIMITS.markComment);
      if (m?.shape === 'ellipse') {
        const { cx, cy, rx, ry } = m;
        if (![cx, cy, rx, ry].every(unit) || rx < 0.005 || ry < 0.005) throw badRequest('One of the marked areas is not valid. Please draw it again.');
        return { shape: 'ellipse', data: { cx: round(cx), cy: round(cy), rx: round(rx), ry: round(ry) }, comment };
      }
      if (m?.shape === 'path') {
        const width = typeof m.width === 'number' && m.width > 0.005 && m.width <= 0.2 ? round(m.width) : 0.045;
        return { shape: 'path', data: { points: points(m, 'highlighted areas'), width }, comment };
      }
      if (m?.shape === 'pen') return { shape: 'pen', data: { points: points(m, 'drawings') }, comment };
      if (m?.shape === 'arrow') {
        const { x1, y1, x2, y2 } = m;
        if (![x1, y1, x2, y2].every(unit) || Math.hypot(x2 - x1, y2 - y1) < 0.01) throw badRequest('One of the arrows is not valid. Please draw it again.');
        return { shape: 'arrow', data: { x1: round(x1), y1: round(y1), x2: round(x2), y2: round(y2) }, comment };
      }
      throw badRequest('Unknown mark type.');
    });
  }
  /** Marks as the browser receives them. */
  const marksOut = (clean) => clean.map((m) => ({ shape: m.shape, ...m.data, comment: m.comment || '' }));
  return { cleanMarks, marksOut, text, MARK_LIMITS };
}

/** Width and height read from the image header (JPEG, PNG, WebP). */
function imageSize(buf, mime) {
  try {
    if (mime === 'image/png') return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    if (mime === 'image/webp') {
      const kind = buf.toString('ascii', 12, 16);
      if (kind === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
      if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 }; }
      if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
    if (mime === 'image/jpeg') {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) { i += 1; continue; }
        const marker = buf[i + 1];
        if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
        const len = buf.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        }
        i += 2 + len;
      }
    }
  } catch { /* fall through */ }
  return { width: null, height: null };
}

module.exports = { createMarkup, imageSize, MARK_LIMITS };
