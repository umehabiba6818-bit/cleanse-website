/* Cleanse Cleaning photo uploads (shared helper for the booking wizard).
 * Same contract as the existing estimator: POST /api/uploads with the raw image,
 * DELETE /api/uploads/<id> with the X-Upload-Token header.
 *
 *   CleansePhotos.prepare(fileOrBlob) -> { blob, thumb }   resize to max 2560 px JPEG (removes location data)
 *   CleansePhotos.send(blob, name, onProgress) -> { id, token }
 *   CleansePhotos.discard(id, token)
 */
(function () {
  'use strict';
  const C = window.CLEANSE_PRICING || {};
  const MAX_BYTES = C.photos?.maxBytes || 10 * 1024 * 1024;
  const ALLOWED = /^image\/(jpeg|png|webp)$/;

  async function prepare(file) {
    const okType = ALLOWED.test(file.type) || (!file.type && /\.(jpe?g|png|webp)$/i.test(file.name || ''));
    let bitmap = null;
    try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { bitmap = null; }
    if (!bitmap) {
      if (!okType) throw new Error('Please use a JPG, PNG or WEBP photo.');
      if (file.size > MAX_BYTES) throw new Error('This photo is over 10 MB.');
      return { blob: file, thumb: '' };
    }
    const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
    const t = document.createElement('canvas');
    const ts = Math.min(1, 320 / Math.max(canvas.width, canvas.height));
    t.width = Math.round(canvas.width * ts);
    t.height = Math.round(canvas.height * ts);
    t.getContext('2d').drawImage(canvas, 0, 0, t.width, t.height);
    const thumb = t.toDataURL('image/jpeg', 0.72);
    if (!blob || blob.size > MAX_BYTES) {
      if (okType && file.size <= MAX_BYTES) return { blob: file, thumb };
      throw new Error('This photo is too large. Please choose one under 10 MB.');
    }
    return { blob, thumb };
  }

  function send(blob, name, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/uploads');
      xhr.setRequestHeader('Content-Type', blob.type || 'image/jpeg');
      xhr.setRequestHeader('X-File-Name', encodeURIComponent(String(name || 'photo').slice(0, 120)));
      xhr.upload.onprogress = (event) => { if (event.lengthComputable && onProgress) onProgress(event.loaded / event.total); };
      xhr.onload = () => {
        let body = {};
        try { body = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
        if (xhr.status === 201 && body.id && body.token) resolve(body);
        else reject(Object.assign(new Error(body.error || 'Upload failed. Please try again.'), { status: xhr.status }));
      };
      // status 0 / network: worth retrying when the connection is back
      xhr.onerror = () => reject(Object.assign(new Error('Upload failed. Check your connection.'), { network: true, status: 0 }));
      xhr.send(blob);
    });
  }

  function discard(id, token) {
    if (!id || !token) return;
    fetch(`/api/uploads/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { 'X-Upload-Token': token } }).catch(() => {});
  }

  window.CleansePhotos = { prepare, send, discard, maxBytes: MAX_BYTES, maxCount: C.photos?.maxCount || 8 };
}());
