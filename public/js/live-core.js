/* Cleanse Cleaning live feedback: shared browser engine for the customer, cleaner and admin pages.
 *
 *   CleanseLive.api(path, opts)                  fetch with the viewer's private key; clear errors; JSON in and out
 *   CleanseLive.stream(params, handlers)         live updates (Server-Sent Events over fetch) with resume and reconnect
 *   CleanseLive.image(ref, photoId, kind)        private photo -> object URL (cached); kind 'photos' (job) or 'references' (customer)
 *   CleanseLive.stage(photo, marks, opts)        HTML for a photo with its markup layer (marks are stored 0..1 of the image)
 *   CleanseLive.hydrate(root, ref)               load every photo placeholder inside root
 *   CleanseLive.markup(host, opts)               feedback on a job photo: the shared editor (photo-markup.js) + Submit Feedback
 *   CleanseLive.compare(host, ref, a, b, opts)   before/after slider
 *   CleanseLive.uploader(opts)                   cleaner photo queue: resize, upload with progress, retry, safe duplicates
 *   CleanseLive.alerts                           in-page toasts + system notifications + title badge
 */
(function () {
  'use strict';
  const Live = { token: null };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`).slice(0, 40);
  Live.esc = esc;
  Live.uid = uid;

  /* ---------- API ---------- */
  async function api(path, { method = 'GET', body, headers = {}, signal, raw = false } = {}) {
    const h = { ...headers };
    if (Live.token) h.Authorization = `Bearer ${Live.token}`;
    let payload = body;
    if (body !== undefined && !(body instanceof Blob)) { h['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    let res;
    try {
      res = await fetch(path, { method, headers: h, body: payload, signal, cache: 'no-store' });
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      throw Object.assign(new Error(navigator.onLine === false ? 'You are offline. We will try again when you are back online.' : 'Could not reach Cleanse Cleaning. Check your connection and try again.'), { network: true });
    }
    if (raw && res.ok) return res;
    let data = {};
    try { data = await res.json(); } catch { /* not JSON */ }
    if (!res.ok) throw Object.assign(new Error(data.error || `Something went wrong (${res.status}). Please try again.`), { status: res.status });
    return data;
  }
  /** Retry network failures and server errors (never 4xx): 1s, 3s, 7s. */
  async function retry(fn, tries = 4) {
    for (let i = 0; ; i += 1) {
      try { return await fn(); } catch (error) {
        const transient = error.network || error.status >= 500 || error.status === 429;
        if (!transient || i >= tries - 1) throw error;
        if (navigator.onLine === false) await new Promise((r) => window.addEventListener('online', r, { once: true }));
        else await sleep(1000 * (2 ** (i + 1) - 1));
      }
    }
  }
  Live.api = api;
  Live.retry = retry;

  /* ---------- live updates ---------- */
  function stream(params, { onEvent, onState, onReady } = {}) {
    let lastId = 0;
    let stopped = false;
    let controller = null;
    let attempt = 0;
    let timer = 0;
    let watchdog = 0;
    let state = '';
    const qs = new URLSearchParams(params || {}).toString();
    const setState = (s) => { if (s !== state) { state = s; onState?.(s); } };
    const kick = () => { clearTimeout(watchdog); watchdog = setTimeout(() => controller?.abort(), 50000); };
    function handleBlock(block) {
      let event = 'message';
      let data = '';
      let id = '';
      for (const line of block.split('\n')) {
        if (!line || line.startsWith(':')) continue;
        const i = line.indexOf(':');
        const field = i < 0 ? line : line.slice(0, i);
        const value = i < 0 ? '' : line.slice(i + 1).replace(/^ /, '');
        if (field === 'event') event = value; else if (field === 'data') data += (data ? '\n' : '') + value; else if (field === 'id') id = value;
      }
      if (event === 'ready') {
        attempt = 0;
        setState('live');
        try { const d = JSON.parse(data); if (!lastId) lastId = d.lastEventId || 0; } catch { /* ignore */ }
        onReady?.();
      } else if (event === 'live' && data) {
        if (id) lastId = Math.max(lastId, Number(id) || 0);
        try { onEvent?.(JSON.parse(data)); } catch (error) { console.error(error); }
      }
    }
    async function connect() {
      clearTimeout(timer);
      if (stopped) return;
      controller?.abort();
      controller = new AbortController();
      setState(state === 'live' || state === 'offline' ? 'reconnecting' : 'connecting');
      try {
        const headers = { Accept: 'text/event-stream', Authorization: `Bearer ${Live.token}` };
        if (lastId) headers['Last-Event-ID'] = String(lastId);
        const res = await fetch(`/api/live/stream${qs ? `?${qs}` : ''}`, { headers, signal: controller.signal, cache: 'no-store' });
        if (res.status === 401 || res.status === 403 || res.status === 404) { stopped = true; setState('denied'); return; }
        if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
        kick();
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          kick();
          buffer += value.replace(/\r\n?/g, '\n');
          let at;
          while ((at = buffer.indexOf('\n\n')) >= 0) { handleBlock(buffer.slice(0, at)); buffer = buffer.slice(at + 2); }
        }
      } catch { /* reconnect below */ }
      clearTimeout(watchdog);
      if (stopped) return;
      setState(navigator.onLine === false ? 'offline' : 'reconnecting');
      attempt += 1;
      timer = setTimeout(connect, Math.min(30000, 1000 * 2 ** Math.min(attempt, 5)) * (0.75 + Math.random() / 2));
    }
    const online = () => { attempt = 0; connect(); };
    const visible = () => { if (document.visibilityState === 'visible' && state !== 'live' && !stopped) online(); };
    window.addEventListener('online', online);
    window.addEventListener('offline', () => setState('offline'));
    document.addEventListener('visibilitychange', visible);
    connect();
    return {
      stop() { stopped = true; clearTimeout(timer); clearTimeout(watchdog); controller?.abort(); window.removeEventListener('online', online); document.removeEventListener('visibilitychange', visible); },
      get state() { return state; },
    };
  }
  Live.stream = stream;

  /* ---------- private photos ---------- */
  const images = new Map();
  function image(ref, id, kind = 'photos') {
    const key = `${ref}/${kind}/${id}`;
    if (!images.has(key)) {
      const p = retry(() => api(`/api/live/bookings/${encodeURIComponent(ref)}/${kind}/${id}`, { raw: true }), 3)
        .then((res) => res.blob())
        .then((blob) => URL.createObjectURL(blob));
      p.catch(() => images.delete(key));
      images.set(key, p);
    }
    return images.get(key);
  }
  Live.image = image;
  // Photos load when they come near the screen, so a booking with hundreds of photos stays quick.
  const lazy = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { lazy.unobserve(e.target); e.target._lvLoad?.(); }
  }, { rootMargin: '400px 0px' }) : null;
  function hydrate(root, ref) {
    for (const holder of root.querySelectorAll('[data-photo]:not([data-loaded])')) {
      holder.dataset.loaded = '1';
      holder.classList.add('is-loading');
      holder._lvLoad = () => load(holder, ref);
      if (lazy && holder.dataset.lazy !== 'no') lazy.observe(holder); else load(holder, ref);
    }
  }
  function load(holder, ref) {
    {
      const id = holder.dataset.photo;
      image(ref, id, holder.dataset.kind || 'photos').then((src) => {
        let img = holder.querySelector('img');
        if (!img) { img = document.createElement('img'); img.alt = holder.dataset.alt || ''; img.decoding = 'async'; holder.prepend(img); }
        img.onload = () => {
          holder.classList.remove('is-loading');
          if (!holder.style.getPropertyValue('--ar') && img.naturalWidth) holder.style.setProperty('--ar', `${img.naturalWidth}/${img.naturalHeight}`);
        };
        img.src = src;
      }).catch((error) => {
        holder.classList.remove('is-loading');
        holder.classList.add('is-error');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lv-img-retry';
        btn.textContent = error.status === 404 ? 'Photo unavailable' : 'Could not load · Retry';
        btn.disabled = error.status === 404;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          btn.remove();
          holder.classList.remove('is-error');
          delete holder.dataset.loaded;
          hydrate(holder.parentElement || holder, ref);
        });
        holder.append(btn);
      });
    }
  }
  Live.hydrate = hydrate;

  /* ---------- markup layer (drawn by photo-markup.js) ---------- */
  const M = window.CleanseMarkup;
  const layer = (photo, marks) => M.layer(photo, marks);
  /** A photo with an optional markup layer, sized to the photo's shape so marks stay on the same spot at any size. */
  function stage(photo, marks, { cls = '', alt = '', maxh = '', kind = '', eager = false } = {}) {
    const ar = photo.width && photo.height ? `--ar:${photo.width}/${photo.height};` : '';
    return `<div class="lv-stage ${cls}" data-photo="${esc(photo.id)}"${kind ? ` data-kind="${kind}"` : ''}${eager ? ' data-lazy="no"' : ''} data-alt="${esc(alt)}" style="${ar}${maxh ? `--maxh:${maxh};` : ''}">
      ${marks && marks.length ? `<div class="lv-layer">${layer(photo, marks)}</div>` : ''}<span class="lv-spin" aria-hidden="true"></span></div>`;
  }
  Live.stage = stage;
  Live.layer = layer;

  /* ---------- feedback on a job photo: shared editor + Submit Feedback ---------- */
  function markup(host, { ref, photo, onSubmitted, onCancel }) {
    const draftKey = `cleanse-markup:${ref}:${photo.id}`;
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(draftKey) || 'null'); } catch { draft = null; }
    const clientKey = draft?.clientKey || uid();
    const save = (s) => { try { localStorage.setItem(draftKey, JSON.stringify({ marks: s.marks, comment: s.note, clientKey })); } catch { /* storage blocked */ } };
    return M.editor(host, {
      image: () => image(ref, photo.id),
      photo,
      alt: `${photo.areaLabel} photo`,
      marks: draft?.marks || [],
      note: draft?.comment || '',
      noteLabel: 'Anything else for your cleaner?',
      notePlaceholder: 'For example: This section does not look properly cleaned. Could you clean it again?',
      commentPlaceholder: 'What needs attention here? e.g. This area has not been cleaned properly.',
      submitLabel: 'Submit Feedback',
      busyLabel: 'Sending…',
      requireMark: true,
      requireComment: true,
      onChange: save,
      onCancel,
      onSubmit: async ({ marks, note }) => {
        const body = { clientKey, photoId: photo.id, comment: note, marks };
        try {
          const out = await retry(() => api(`/api/live/bookings/${encodeURIComponent(ref)}/feedback`, { method: 'POST', body }));
          try { localStorage.removeItem(draftKey); } catch { /* storage blocked */ }
          onSubmitted?.(out);
        } catch (error) {
          throw new Error(`${error.message} Your marks are saved on this device.`);
        }
      },
    });
  }
  Live.markup = markup;

  /* ---------- before / after slider ---------- */
  function compare(host, ref, a, b, { labels = ['Before', 'After'], marksA = null } = {}) {
    host.innerHTML = `<div class="lv-compare" style="--pos:50%;${a.width && a.height ? `--ar:${a.width}/${a.height};` : ''}">
      <div class="lv-compare-a">${stage(a, marksA, { alt: labels[0], eager: true })}</div>
      <div class="lv-compare-b">${stage(b, null, { alt: labels[1], eager: true })}</div>
      <span class="lv-compare-tag lv-compare-tag-a">${esc(labels[0])}</span><span class="lv-compare-tag lv-compare-tag-b">${esc(labels[1])}</span>
      <span class="lv-compare-bar" aria-hidden="true"><span></span></span>
      <input class="lv-compare-range" type="range" min="0" max="100" value="50" aria-label="Slide to compare ${esc(labels[0])} and ${esc(labels[1])}">
    </div>`;
    const box = host.querySelector('.lv-compare');
    box.querySelector('input').addEventListener('input', (e) => box.style.setProperty('--pos', `${e.target.value}%`));
    hydrate(host, ref);
  }
  Live.compare = compare;

  /* ---------- cleaner uploads ---------- */
  function uploader({ ref, onChange, onUploaded, kind = 'photos' }) {
    const items = [];
    let active = 0;
    const MAX_PARALLEL = 2;
    const changed = () => onChange?.(items.slice());
    function send(item) {
      return new Promise((resolve, reject) => {
        const params = kind === 'references' ? new URLSearchParams({ room: item.room }) : new URLSearchParams({ phase: item.phase, area: item.area });
        if (item.caption) params.set('caption', item.caption);
        if (item.feedbackId) params.set('feedback', item.feedbackId);
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `/api/live/bookings/${encodeURIComponent(ref)}/${kind}?${params}`);
        xhr.setRequestHeader('Authorization', `Bearer ${Live.token}`);
        xhr.setRequestHeader('Content-Type', item.blob.type || 'image/jpeg');
        xhr.setRequestHeader('X-Client-Key', item.clientKey);
        xhr.timeout = 120000;
        xhr.upload.onprogress = (e) => { if (e.lengthComputable) { item.progress = e.loaded / e.total; changed(); } };
        xhr.onload = () => {
          let body = {};
          try { body = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
          if (xhr.status === 200 || xhr.status === 201) resolve(body);
          else reject(Object.assign(new Error(body.error || `Upload failed (${xhr.status}).`), { status: xhr.status }));
        };
        xhr.onerror = () => reject(Object.assign(new Error('Connection lost during upload.'), { network: true }));
        xhr.ontimeout = () => reject(Object.assign(new Error('The upload took too long.'), { network: true }));
        xhr.send(item.blob);
      });
    }
    async function run(item) {
      active += 1;
      try {
        if (!item.blob) {
          item.state = 'preparing'; changed();
          const prepared = window.CleansePhotos ? await window.CleansePhotos.prepare(item.file) : { blob: item.file, thumb: '' };
          item.blob = prepared.blob;
          item.thumb = prepared.thumb || '';
        }
        for (;;) {
          item.state = 'uploading'; item.progress = 0; item.error = ''; changed();
          try {
            const out = await send(item);
            item.state = 'done'; item.photo = out.photo || out.reference; changed();
            onUploaded?.(item.photo, item);
            break;
          } catch (error) {
            const transient = error.network || error.status >= 500 || error.status === 429 || error.status === 0;
            if (transient && item.attempts < 4) {
              item.attempts += 1;
              item.state = 'waiting';
              item.error = navigator.onLine === false ? 'Offline. Will upload when you are back online.' : `${error.message} Retrying…`;
              changed();
              if (navigator.onLine === false) await new Promise((r) => window.addEventListener('online', r, { once: true }));
              else await sleep(2000 * item.attempts);
              continue;
            }
            item.state = 'failed'; item.error = error.message; changed();
            break;
          }
        }
      } catch (error) {
        item.state = 'failed'; item.error = error.message || 'Could not read this photo.'; changed();
      } finally {
        active -= 1;
        pump();
      }
    }
    function pump() {
      while (active < MAX_PARALLEL) {
        const next = items.find((i) => i.state === 'queued');
        if (!next) break;
        next.state = 'starting';
        run(next);
      }
    }
    return {
      add(files, meta) {
        const added = [];
        for (const file of files) {
          const item = { id: uid(), file, name: file.name || 'photo', ...meta, clientKey: uid(), state: 'queued', progress: 0, attempts: 0, error: '', thumb: '' };
          items.push(item);
          added.push(item);
        }
        changed();
        pump();
        return added;
      },
      retry(id) { const it = items.find((i) => i.id === id); if (it && it.state === 'failed') { it.state = 'queued'; it.attempts = 0; changed(); pump(); } },
      remove(id) { const at = items.findIndex((i) => i.id === id); if (at >= 0 && ['failed', 'done'].includes(items[at].state)) { items.splice(at, 1); changed(); } },
      clearDone() { for (let i = items.length - 1; i >= 0; i -= 1) if (items[i].state === 'done') items.splice(i, 1); changed(); },
      get items() { return items.slice(); },
      get busy() { return items.some((i) => !['done', 'failed'].includes(i.state)); },
    };
  }
  Live.uploader = uploader;

  /* ---------- alerts ---------- */
  const alerts = (() => {
    let region = null;
    let unseen = 0;
    const baseTitle = document.title;
    let swReg = null;
    function ensureRegion() {
      if (region) return region;
      region = document.createElement('div');
      region.className = 'lv-toasts';
      region.setAttribute('role', 'status');
      region.setAttribute('aria-live', 'polite');
      document.body.append(region);
      return region;
    }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { unseen = 0; document.title = baseTitle; } });
    const supported = () => 'Notification' in window;
    async function register() {
      if (!('serviceWorker' in navigator)) return null;
      try { swReg = await navigator.serviceWorker.register('/live-sw.js', { scope: location.pathname }); } catch { swReg = null; }
      return swReg;
    }
    return {
      supported,
      get permission() { return supported() ? Notification.permission : 'unsupported'; },
      async enable() {
        if (!supported()) return 'unsupported';
        await register();
        return Notification.requestPermission();
      },
      register,
      show(title, body, { tag = '', onOpen } = {}) {
        const r = ensureRegion();
        const t = document.createElement('div');
        t.className = 'lv-toast';
        t.innerHTML = `<b>${esc(title)}</b>${body ? `<span>${esc(body)}</span>` : ''}${onOpen ? '<button type="button" class="lv-link">View</button>' : ''}<button type="button" class="lv-toast-x" aria-label="Dismiss">×</button>`;
        t.querySelector('.lv-toast-x').addEventListener('click', () => t.remove());
        if (onOpen) t.querySelector('.lv-link').addEventListener('click', () => { t.remove(); onOpen(); });
        r.append(t);
        while (r.children.length > 4) r.firstChild.remove();
        setTimeout(() => t.classList.add('is-out'), 9000);
        setTimeout(() => t.remove(), 9600);
        try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(document.hidden ? [120, 60, 120] : 60); } catch { /* not allowed */ }
        if (document.hidden) {
          unseen += 1;
          document.title = `(${unseen}) ${baseTitle}`;
          if (supported() && Notification.permission === 'granted') {
            const opts = { body, tag: tag || undefined, icon: '/images/cleanse-mark.png', badge: '/images/cleanse-mark.png', data: { url: location.href } };
            (swReg ? Promise.resolve(swReg) : navigator.serviceWorker?.getRegistration(location.pathname) || Promise.resolve(null))
              .then((reg) => (reg ? reg.showNotification(title, opts) : new Notification(title, opts)))
              .catch(() => { try { new Notification(title, opts); } catch { /* unsupported here */ } });
          }
        }
      },
    };
  })();
  Live.alerts = alerts;

  /* ---------- formatting ---------- */
  Live.time = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
  Live.dateTime = (iso) => (iso ? new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
  Live.day = (ymd) => {
    if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '';
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  };
  Live.money = (cents) => (cents === null || cents === undefined ? '' : (cents / 100).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' }));

  window.CleanseLive = Live;
})();
