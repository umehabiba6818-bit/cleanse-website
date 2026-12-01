'use strict';
/* Live Cleaning Feedback & Photo Markup.
 *
 * Who can see what (no passwords; each person gets a private link, and only a hash of each key is stored):
 *   customer  /my-booking.html?ref=CL-XXXXXXXX#k=<key>   one booking (the key is created when the booking is made, or by the admin)
 *   cleaner   /crew.html#t=<key>                          the bookings assigned to that cleaner (created by the admin)
 *   admin     /admin.html with the ADMIN_TOKEN            everything
 * Every request sends the key as "Authorization: Bearer <key>".
 *
 *   GET  /api/live/config                                   photo areas, statuses, limits
 *   GET  /api/live/me                                       who the key belongs to
 *   GET  /api/live/jobs                                     cleaner: assigned jobs · admin: recent bookings
 *   GET  /api/live/bookings/<ref>                           booking, job state, photos, feedback and history for that viewer
 *   POST /api/live/bookings/<ref>/job                       (cleaner, admin) { action: start | finish }
 *   POST /api/live/bookings/<ref>/photos?phase=&area=&caption=&feedback=   (cleaner, admin) raw JPG/PNG/WEBP body, X-Client-Key for safe retries
 *   GET  /api/live/bookings/<ref>/photos/<id>               the original image
 *   POST /api/live/bookings/<ref>/photos/<id>/remove        (cleaner, admin) hide a photo uploaded by mistake (kept on disk for the record)
 *   POST /api/live/bookings/<ref>/feedback                  (customer, admin) { photoId, marks:[...], comment, clientKey }
 *   POST /api/live/bookings/<ref>/feedback/<id>/status      (cleaner, admin) { status: viewed | in_progress | completed, evidencePhotoId?, note? }
 *   POST /api/live/bookings/<ref>/feedback/<id>/messages    { body }  a reply on one feedback request
 *   Customer reference photos (taken before the clean to show what needs attention; kept apart from job photos):
 *   GET  /api/live/bookings/<ref>/references/<id>           the original image (customer, cleaner, admin)
 *   POST /api/live/bookings/<ref>/references?room=          (customer, admin) raw JPG/PNG/WEBP body, X-Client-Key for safe retries
 *   PUT  /api/live/bookings/<ref>/references/<id>           (customer, admin) { room, marks:[...], note }  edit markup / move room
 *   POST /api/live/bookings/<ref>/references/<id>/remove    (customer, admin) delete from the booking (file kept for the record)
 *   Reference photos can be changed until the cleaner finishes the job.
 *
 * Rooms: every photo (reference or job) is filed under one room of the booking, built from the rooms chosen when
 * booking (public/js/room-plan.js): kitchen-1 "Kitchen", bedroom-1 "Bedroom 1", bedroom-2 "Bedroom 2", ... plus
 * "general" (whole home, hallways). Bedroom 2 is always bedroom-2, so photos never move between rooms by themselves.
 *   GET  /api/live/stream?ref=<ref>                         Server-Sent Events: live updates (resume with Last-Event-ID)
 *   Admin only:
 *   GET  /api/live/admin/cleaners · POST /api/live/admin/cleaners { name, phone }
 *   POST /api/live/admin/cleaners/<id>/link                 new private link (the old one stops working)
 *   POST /api/live/admin/cleaners/<id>/active               { active: true | false }
 *   POST /api/live/bookings/<ref>/assign                    { cleanerId | null }
 *   POST /api/live/bookings/<ref>/customer-link             new customer link ({ revokeOthers: true } turns off older links)
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOMS = require(path.join(__dirname, '..', 'public', 'js', 'room-plan.js'));

const PHASES = ['before', 'after', 'update'];
const STATUSES = ['submitted', 'viewed', 'in_progress', 'completed'];
const STATUS_LABELS = { submitted: 'Feedback Submitted', viewed: 'Viewed by Cleaner', in_progress: 'Being Addressed', completed: 'Resolved' };
const LIMITS = { photosPerBooking: 300, maxBytes: 10 * 1024 * 1024, marks: 12, markComment: 500, comment: 1000, message: 1000, pathPoints: 150, caption: 140, note: 1000 };

module.exports = function createLive(deps) {
  const {
    db, sendJson, readJson, readBinary, badRequest, limitRequest, authorized, hashToken, referenceFor,
    sniffImage, imageTypes, uploadsDir, pricingConfig, markup, imageSize,
  } = deps;
  const W = pricingConfig.wizard || {};
  const serviceTitles = Object.fromEntries([...(W.packages || []), ...(W.specialty || [])].map((s) => [s.id, s.title]));
  const slotLabels = Object.fromEntries((W.schedule?.timeSlots || []).map((s) => [s.id, s.label]));
  const maxReferences = W.photos?.maxCount || 200;
  const photoDir = path.join(uploadsDir, 'live');
  fs.mkdirSync(photoDir, { recursive: true });

  /* ---------- storage (additive only) ---------- */
  const cols = new Set(db.prepare('PRAGMA table_info(bookings)').all().map((c) => c.name));
  for (const [c, def] of Object.entries({ cleaner_id: 'TEXT', job_started_at: 'TEXT', job_finished_at: 'TEXT' })) {
    if (!cols.has(c)) db.exec(`ALTER TABLE bookings ADD COLUMN ${c} ${def}`);
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS cleaners (
      id TEXT PRIMARY KEY, created_at TEXT NOT NULL, name TEXT NOT NULL, phone TEXT,
      token_hash TEXT NOT NULL UNIQUE, active INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS booking_access (
      id INTEGER PRIMARY KEY AUTOINCREMENT, booking_id TEXT NOT NULL REFERENCES bookings(id),
      token_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, revoked_at TEXT
    );
    CREATE INDEX IF NOT EXISTS booking_access_booking_idx ON booking_access(booking_id);
    CREATE TABLE IF NOT EXISTS job_photos (
      id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id), created_at TEXT NOT NULL,
      phase TEXT NOT NULL, area TEXT NOT NULL, caption TEXT, file_name TEXT NOT NULL, mime TEXT NOT NULL,
      size INTEGER NOT NULL, width INTEGER, height INTEGER, uploaded_by_role TEXT NOT NULL, uploaded_by_id TEXT,
      uploaded_by_name TEXT, feedback_id TEXT, client_key TEXT UNIQUE, removed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS job_photos_booking_idx ON job_photos(booking_id, created_at);
    CREATE TABLE IF NOT EXISTS feedback (
      id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id), photo_id TEXT NOT NULL REFERENCES job_photos(id),
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'submitted', comment TEXT,
      author_role TEXT NOT NULL, client_key TEXT UNIQUE, viewed_at TEXT, started_at TEXT, completed_at TEXT,
      evidence_photo_id TEXT REFERENCES job_photos(id), resolution_note TEXT
    );
    CREATE INDEX IF NOT EXISTS feedback_booking_idx ON feedback(booking_id, created_at);
    CREATE TABLE IF NOT EXISTS feedback_marks (
      id INTEGER PRIMARY KEY AUTOINCREMENT, feedback_id TEXT NOT NULL REFERENCES feedback(id),
      position INTEGER NOT NULL, shape TEXT NOT NULL, data TEXT NOT NULL, comment TEXT
    );
    CREATE INDEX IF NOT EXISTS feedback_marks_idx ON feedback_marks(feedback_id, position);
    CREATE TABLE IF NOT EXISTS feedback_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT, feedback_id TEXT NOT NULL REFERENCES feedback(id), created_at TEXT NOT NULL,
      author_role TEXT NOT NULL, author_name TEXT, body TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS live_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, booking_id TEXT NOT NULL, created_at TEXT NOT NULL, type TEXT NOT NULL,
      actor_role TEXT, actor_name TEXT, audience TEXT NOT NULL DEFAULT 'all', data TEXT
    );
    CREATE INDEX IF NOT EXISTS live_events_booking_idx ON live_events(booking_id, id);
  `);

  const q = {
    bookingByPrefix: db.prepare('SELECT * FROM bookings WHERE id LIKE ?'),
    bookingById: db.prepare('SELECT * FROM bookings WHERE id = ?'),
    cleanerByHash: db.prepare('SELECT * FROM cleaners WHERE token_hash = ?'),
    cleanerById: db.prepare('SELECT * FROM cleaners WHERE id = ?'),
    cleaners: db.prepare('SELECT id, created_at, name, phone, active FROM cleaners ORDER BY active DESC, name'),
    insertCleaner: db.prepare('INSERT INTO cleaners (id, created_at, name, phone, token_hash) VALUES (?, ?, ?, ?, ?)'),
    cleanerToken: db.prepare('UPDATE cleaners SET token_hash = ? WHERE id = ?'),
    cleanerActive: db.prepare('UPDATE cleaners SET active = ? WHERE id = ?'),
    accessByHash: db.prepare('SELECT * FROM booking_access WHERE token_hash = ? AND revoked_at IS NULL'),
    insertAccess: db.prepare('INSERT INTO booking_access (booking_id, token_hash, created_at) VALUES (?, ?, ?)'),
    revokeAccess: db.prepare('UPDATE booking_access SET revoked_at = ? WHERE booking_id = ? AND revoked_at IS NULL'),
    assign: db.prepare('UPDATE bookings SET cleaner_id = ? WHERE id = ?'),
    jobStart: db.prepare('UPDATE bookings SET job_started_at = COALESCE(job_started_at, ?), job_finished_at = NULL WHERE id = ?'),
    jobFinish: db.prepare('UPDATE bookings SET job_finished_at = ? WHERE id = ?'),
    jobsForCleaner: db.prepare(`SELECT * FROM bookings WHERE cleaner_id = ? AND status != 'cancelled' ORDER BY preferred_date DESC, created_at DESC LIMIT 100`),
    recentJobs: db.prepare('SELECT * FROM bookings ORDER BY created_at DESC LIMIT ?'),
    photos: db.prepare('SELECT * FROM job_photos WHERE booking_id = ? AND removed_at IS NULL ORDER BY created_at'),
    photo: db.prepare('SELECT * FROM job_photos WHERE id = ? AND booking_id = ?'),
    photoByKey: db.prepare('SELECT * FROM job_photos WHERE client_key = ?'),
    photoCount: db.prepare('SELECT COUNT(*) AS n FROM job_photos WHERE booking_id = ?'),
    insertPhoto: db.prepare(`INSERT INTO job_photos (id, booking_id, created_at, phase, area, caption, file_name, mime, size, width, height,
      uploaded_by_role, uploaded_by_id, uploaded_by_name, feedback_id, client_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    removePhoto: db.prepare('UPDATE job_photos SET removed_at = ? WHERE id = ?'),
    photoInUse: db.prepare('SELECT COUNT(*) AS n FROM feedback WHERE photo_id = ? OR evidence_photo_id = ?'),
    feedbackList: db.prepare('SELECT * FROM feedback WHERE booking_id = ? ORDER BY created_at'),
    feedback: db.prepare('SELECT * FROM feedback WHERE id = ? AND booking_id = ?'),
    feedbackByKey: db.prepare('SELECT * FROM feedback WHERE client_key = ?'),
    insertFeedback: db.prepare(`INSERT INTO feedback (id, booking_id, photo_id, created_at, updated_at, status, comment, author_role, client_key)
      VALUES (?, ?, ?, ?, ?, 'submitted', ?, ?, ?)`),
    insertMark: db.prepare('INSERT INTO feedback_marks (feedback_id, position, shape, data, comment) VALUES (?, ?, ?, ?, ?)'),
    marks: db.prepare('SELECT feedback_id, position, shape, data, comment FROM feedback_marks WHERE feedback_id IN (SELECT id FROM feedback WHERE booking_id = ?) ORDER BY feedback_id, position'),
    messages: db.prepare('SELECT * FROM feedback_messages WHERE feedback_id IN (SELECT id FROM feedback WHERE booking_id = ?) ORDER BY id'),
    insertMessage: db.prepare('INSERT INTO feedback_messages (feedback_id, created_at, author_role, author_name, body) VALUES (?, ?, ?, ?, ?)'),
    setViewed: db.prepare(`UPDATE feedback SET status = 'viewed', viewed_at = ?, updated_at = ? WHERE id = ? AND status = 'submitted'`),
    setStarted: db.prepare(`UPDATE feedback SET status = 'in_progress', started_at = ?, viewed_at = COALESCE(viewed_at, ?), updated_at = ? WHERE id = ? AND status IN ('submitted', 'viewed')`),
    setCompleted: db.prepare(`UPDATE feedback SET status = 'completed', completed_at = ?, started_at = COALESCE(started_at, ?), viewed_at = COALESCE(viewed_at, ?),
      evidence_photo_id = COALESCE(?, evidence_photo_id), resolution_note = COALESCE(?, resolution_note), updated_at = ? WHERE id = ? AND status != 'completed'`),
    linkEvidence: db.prepare('UPDATE feedback SET evidence_photo_id = ?, updated_at = ? WHERE id = ?'),
    insertEvent: db.prepare('INSERT INTO live_events (booking_id, created_at, type, actor_role, actor_name, audience, data) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    events: db.prepare('SELECT * FROM live_events WHERE booking_id = ? ORDER BY id DESC LIMIT 200'),
    eventsAfterBooking: db.prepare('SELECT * FROM live_events WHERE booking_id = ? AND id > ? ORDER BY id LIMIT 500'),
    eventsAfterCleaner: db.prepare('SELECT * FROM live_events WHERE id > ? AND booking_id IN (SELECT id FROM bookings WHERE cleaner_id = ?) ORDER BY id LIMIT 500'),
    eventsAfterAll: db.prepare('SELECT * FROM live_events WHERE id > ? ORDER BY id LIMIT 500'),
    lastEventId: db.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM live_events'),
    openFeedbackCounts: db.prepare(`SELECT booking_id, SUM(status != 'completed') AS open, SUM(status = 'submitted') AS fresh FROM feedback GROUP BY booking_id`),
    photoCounts: db.prepare('SELECT booking_id, COUNT(*) AS n FROM job_photos WHERE removed_at IS NULL GROUP BY booking_id'),
    refs: db.prepare('SELECT * FROM uploads WHERE booking_id = ? AND removed_at IS NULL ORDER BY position, created_at'),
    ref: db.prepare('SELECT * FROM uploads WHERE id = ? AND booking_id = ?'),
    refByKey: db.prepare('SELECT * FROM uploads WHERE client_key = ?'),
    refCount: db.prepare('SELECT COUNT(*) AS n, COALESCE(MAX(position), -1) AS last FROM uploads WHERE booking_id = ? AND removed_at IS NULL'),
    refCounts: db.prepare('SELECT booking_id, COUNT(*) AS n FROM uploads WHERE booking_id IS NOT NULL AND removed_at IS NULL GROUP BY booking_id'),
    insertRef: db.prepare(`INSERT INTO uploads (id, created_at, booking_id, token_hash, mime, size, file_name, original_name, position, room, width, height,
      client_key, added_by, marks_json, markup_updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, '[]', ?)`),
    updateRef: db.prepare('UPDATE uploads SET room = ?, marks_json = ?, note = ?, markup_updated_at = ? WHERE id = ? AND booking_id = ?'),
    removeRef: db.prepare('UPDATE uploads SET removed_at = ? WHERE id = ? AND booking_id = ?'),
  };

  const now = () => new Date().toISOString();
  const newKey = (prefix) => `${prefix}_${crypto.randomBytes(24).toString('base64url')}`;
  const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';
  const json = (s, fallback) => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };
  /* Rooms of a booking: from the rooms chosen in the booking wizard. Older bookings stored only bedrooms and
   * bathrooms; every home also has a kitchen and a living room. */
  function roomCounts(b) {
    const r = json(b.rooms_json, null);
    if (r && typeof r === 'object') return r;
    return { bedrooms: b.bedrooms ?? 1, bathrooms: b.bathrooms ?? 1, kitchens: 1, livingRooms: 1 };
  }
  const roomsFor = (b) => [...ROOMS.plan(W.rooms, roomCounts(b)), ROOMS.GENERAL].map(({ id, label, kind, icon }) => ({ id, label, kind, icon }));
  const referencesOpen = (b) => b.status !== 'cancelled' && b.status !== 'completed' && !b.job_finished_at;
  function cleanStr(value, field, max, required = false) {
    const text = typeof value === 'string' ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim() : '';
    if (required && !text) throw badRequest(`${field} is required.`);
    if (text.length > max) throw badRequest(`${field} must be ${max} characters or fewer.`);
    return text;
  }
  function denied(res, status = 404, error = 'Booking not found, or this link does not give access to it.') {
    sendJson(res, status, { error });
    return true;
  }

  /* ---------- who is asking ---------- */
  function identify(req) {
    if (authorized(req)) return { role: 'admin', id: 'admin', name: 'Cleanse team' };
    const header = String(req.headers.authorization || '');
    const key = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!key || key.length > 200) return null;
    const hash = hashToken(key);
    if (key.startsWith('cr_')) {
      const c = q.cleanerByHash.get(hash);
      return c && c.active ? { role: 'cleaner', id: c.id, name: c.name } : null;
    }
    if (key.startsWith('cu_')) {
      const a = q.accessByHash.get(hash);
      if (!a) return null;
      const b = q.bookingById.get(a.booking_id);
      return b ? { role: 'customer', id: a.booking_id, bookingId: a.booking_id, name: firstName(b.name) || 'Customer' } : null;
    }
    return null;
  }
  function findBooking(ref) {
    const m = String(ref || '').match(/^CL-([0-9A-F]{8})$/i);
    if (!m) return null;
    const rows = q.bookingByPrefix.all(`${m[1].toLowerCase()}%`);
    return rows.length === 1 ? rows[0] : null;
  }
  function canAccess(who, b) {
    if (!who || !b) return false;
    if (who.role === 'admin') return true;
    if (who.role === 'cleaner') return b.cleaner_id === who.id;
    if (who.role === 'customer') return b.id === who.bookingId;
    return false;
  }
  /** A new private customer link for a booking (used by the booking wizard and the admin). */
  function issueCustomerKey(bookingId) {
    const key = newKey('cu');
    q.insertAccess.run(bookingId, hashToken(key), now());
    return key;
  }

  /* ---------- live events (Server-Sent Events) ---------- */
  const subscribers = new Set();
  const audienceFor = { customer: ['all', 'customer'], cleaner: ['all', 'cleaner'], admin: ['all', 'customer', 'cleaner', 'admin'] };
  function eventOut(row) {
    return {
      id: row.id, ref: referenceFor(row.booking_id), type: row.type, at: row.created_at,
      actor: { role: row.actor_role, name: row.actor_name }, ...json(row.data, {}),
    };
  }
  function visibleTo(sub, row) {
    if (!audienceFor[sub.who.role].includes(row.audience)) return false;
    if (sub.who.role === 'admin') return !sub.bookingId || sub.bookingId === row.booking_id;
    if (sub.who.role === 'customer') return row.booking_id === sub.who.bookingId;
    // cleaner: only bookings assigned to them right now (and still an active cleaner)
    const c = q.cleanerById.get(sub.who.id);
    if (!c || !c.active) return false;
    const b = q.bookingById.get(row.booking_id);
    return Boolean(b && b.cleaner_id === sub.who.id && (!sub.bookingId || sub.bookingId === row.booking_id));
  }
  function publish(bookingId, type, who, data = {}, audience = 'all') {
    const actorName = who.role === 'customer' ? who.name : who.role === 'cleaner' ? firstName(who.name) : 'Cleanse team';
    const info = q.insertEvent.run(bookingId, now(), type, who.role, actorName, audience, JSON.stringify(data));
    const row = { id: Number(info.lastInsertRowid), booking_id: bookingId, created_at: now(), type, actor_role: who.role, actor_name: actorName, audience, data: JSON.stringify(data) };
    for (const sub of subscribers) {
      try { if (visibleTo(sub, row)) sub.send(row); } catch { /* a closed connection is removed on its close event */ }
    }
  }
  function openStream(req, res, who, bookingId) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive',
      'X-Accel-Buffering': 'no', 'X-Content-Type-Options': 'nosniff',
    });
    req.socket.setKeepAlive(true);
    req.socket.setNoDelay(true);
    const sub = {
      who, bookingId,
      send(row) { res.write(`id: ${row.id}\nevent: live\ndata: ${JSON.stringify(eventOut(row))}\n\n`); },
    };
    res.write(`retry: 3000\n: connected\n\n`);
    const after = Number(req.headers['last-event-id'] || new URL(req.url, 'http://x').searchParams.get('after') || 0);
    if (Number.isFinite(after) && after > 0) {
      const rows = who.role === 'customer' ? q.eventsAfterBooking.all(who.bookingId, after)
        : who.role === 'cleaner' ? q.eventsAfterCleaner.all(after, who.id)
          : bookingId ? q.eventsAfterBooking.all(bookingId, after) : q.eventsAfterAll.all(after);
      for (const row of rows) if (visibleTo(sub, row)) sub.send(row);
    }
    res.write(`event: ready\ndata: ${JSON.stringify({ lastEventId: q.lastEventId.get().id })}\n\n`);
    subscribers.add(sub);
    const beat = setInterval(() => res.write(`: ping ${Date.now()}\n\n`), 20000);
    const close = () => { clearInterval(beat); subscribers.delete(sub); };
    req.on('close', close);
    res.on('error', close);
    sub.end = () => { close(); res.end(); };
  }
  function closeAll() { for (const sub of [...subscribers]) sub.end?.(); }

  /* ---------- what each viewer receives ---------- */
  function photoOut(p, plan) {
    return {
      id: p.id, phase: p.phase, area: p.area, areaLabel: ROOMS.label(p.area, plan), caption: p.caption || '',
      width: p.width, height: p.height, createdAt: p.created_at, by: firstName(p.uploaded_by_name), feedbackId: p.feedback_id || null,
    };
  }
  function refOut(u, plan) {
    const marks = json(u.marks_json, []);
    return {
      id: u.id, room: u.room || null, roomLabel: u.room ? ROOMS.label(u.room, plan) : 'Other photos', note: u.note || '',
      marks: Array.isArray(marks) ? markup.marksOut(marks) : [], width: u.width, height: u.height,
      createdAt: u.created_at, updatedAt: u.markup_updated_at || u.created_at, addedBy: u.added_by || 'customer',
    };
  }
  function bookingOut(b, who) {
    const cleaner = b.cleaner_id ? q.cleanerById.get(b.cleaner_id) : null;
    const base = {
      ref: referenceFor(b.id), service: serviceTitles[b.service_item] || serviceTitles[b.service] || b.service, date: b.preferred_date,
      slot: slotLabels[b.preferred_time] || b.preferred_time, status: b.status, requestType: b.request_type,
      address: [b.address_line, b.unit].filter(Boolean).join(', '), city: b.city || '',
      job: { startedAt: b.job_started_at || null, finishedAt: b.job_finished_at || null },
      cleaner: cleaner ? { name: who.role === 'admin' ? cleaner.name : firstName(cleaner.name), id: who.role === 'admin' ? cleaner.id : undefined } : null,
      customerName: firstName(b.name),
      notes: b.focus_notes || '',
    };
    if (who.role === 'cleaner' || who.role === 'admin') {
      Object.assign(base, { accessMethod: b.access_method || '', accessNotes: b.access_notes || '', hasPets: b.has_pets === null ? null : Boolean(b.has_pets), rooms: json(b.rooms_json, null), addOns: json(b.add_ons, []) });
    }
    if (who.role === 'customer' || who.role === 'admin') {
      Object.assign(base, { totalCents: b.total_cents, depositCents: b.deposit_cents, paymentStatus: b.payment_status });
    }
    if (who.role === 'admin') Object.assign(base, { customerFullName: b.name, email: b.email, phone: b.phone });
    return base;
  }
  function detail(b, who) {
    const marks = q.marks.all(b.id);
    const messages = q.messages.all(b.id);
    const feedback = q.feedbackList.all(b.id).map((f) => ({
      id: f.id, photoId: f.photo_id, status: f.status, statusLabel: STATUS_LABELS[f.status], comment: f.comment || '',
      createdAt: f.created_at, updatedAt: f.updated_at, viewedAt: f.viewed_at, startedAt: f.started_at, completedAt: f.completed_at,
      evidencePhotoId: f.evidence_photo_id, resolutionNote: f.resolution_note || '',
      marks: marks.filter((m) => m.feedback_id === f.id).map((m) => ({ shape: m.shape, ...json(m.data, {}), comment: m.comment || '' })),
      messages: messages.filter((m) => m.feedback_id === f.id).map((m) => ({ at: m.created_at, role: m.author_role, name: m.author_name, body: m.body })),
    }));
    const history = q.events.all(b.id).filter((e) => audienceFor[who.role].includes(e.audience)).map(eventOut);
    const plan = roomsFor(b);
    return {
      booking: bookingOut(b, who), rooms: plan, photos: q.photos.all(b.id).map((p) => photoOut(p, plan)), feedback, history,
      references: q.refs.all(b.id).map((u) => refOut(u, plan)), referencesOpen: referencesOpen(b), maxReferences,
      viewer: { role: who.role, name: who.role === 'cleaner' ? firstName(who.name) : who.name },
    };
  }
  function jobSummary(b, counts, photoCounts, refCounts) {
    const c = counts.get(b.id) || {};
    const cleaner = b.cleaner_id ? q.cleanerById.get(b.cleaner_id) : null;
    return {
      ref: referenceFor(b.id), service: serviceTitles[b.service_item] || serviceTitles[b.service] || b.service, date: b.preferred_date, slot: slotLabels[b.preferred_time] || b.preferred_time,
      address: [b.address_line, b.unit].filter(Boolean).join(', '), city: b.city || '', status: b.status, requestType: b.request_type,
      customerName: firstName(b.name), cleaner: cleaner ? { id: cleaner.id, name: cleaner.name } : null,
      job: { startedAt: b.job_started_at || null, finishedAt: b.job_finished_at || null },
      openFeedback: Number(c.open || 0), newFeedback: Number(c.fresh || 0), photos: photoCounts.get(b.id) || 0,
      references: refCounts?.get(b.id) || 0,
    };
  }

  /* ---------- routes ---------- */
  async function handle(req, res, url) {
    const p = url.pathname;
    if (!p.startsWith('/api/live/')) return false;

    if (p === '/api/live/config' && req.method === 'GET') {
      sendJson(res, 200, { phases: PHASES, statuses: STATUSES.map((id) => ({ id, label: STATUS_LABELS[id] })), limits: { ...LIMITS, references: maxReferences } });
      return true;
    }

    const who = identify(req);
    if (!who) {
      sendJson(res, 401, { error: 'This link is not valid any more. Ask Cleanse Cleaning for a new one.' });
      return true;
    }

    if (p === '/api/live/me' && req.method === 'GET') {
      const out = { role: who.role, name: who.role === 'cleaner' ? who.name : who.name };
      if (who.role === 'customer') out.ref = referenceFor(who.bookingId);
      sendJson(res, 200, out);
      return true;
    }

    if (p === '/api/live/stream' && req.method === 'GET') {
      const ref = url.searchParams.get('ref');
      let bookingId = null;
      if (ref) {
        const b = findBooking(ref);
        if (!canAccess(who, b)) return denied(res);
        bookingId = b.id;
      }
      openStream(req, res, who, bookingId);
      return true;
    }

    if (p === '/api/live/jobs' && req.method === 'GET') {
      if (who.role === 'customer') return denied(res, 403, 'Not available.');
      const counts = new Map(q.openFeedbackCounts.all().map((r) => [r.booking_id, r]));
      const photoCounts = new Map(q.photoCounts.all().map((r) => [r.booking_id, Number(r.n)]));
      const refCounts = new Map(q.refCounts.all().map((r) => [r.booking_id, Number(r.n)]));
      const rows = who.role === 'cleaner' ? q.jobsForCleaner.all(who.id) : q.recentJobs.all(Math.min(200, Number(url.searchParams.get('limit')) || 100));
      sendJson(res, 200, { jobs: rows.map((b) => jobSummary(b, counts, photoCounts, refCounts)) });
      return true;
    }

    /* admin: cleaners */
    if (p.startsWith('/api/live/admin/')) {
      if (who.role !== 'admin') return denied(res, 403, 'Admin only.');
      if (p === '/api/live/admin/cleaners' && req.method === 'GET') {
        sendJson(res, 200, { cleaners: q.cleaners.all().map((c) => ({ ...c, active: Boolean(c.active) })) });
        return true;
      }
      if (p === '/api/live/admin/cleaners' && req.method === 'POST') {
        const data = await readJson(req);
        const name = cleanStr(data?.name, 'Name', 80, true);
        const phone = cleanStr(data?.phone, 'Phone', 30);
        const id = crypto.randomUUID();
        const key = newKey('cr');
        q.insertCleaner.run(id, now(), name, phone || null, hashToken(key));
        sendJson(res, 201, { cleaner: { id, name, phone, active: true }, key });
        return true;
      }
      const cm = p.match(/^\/api\/live\/admin\/cleaners\/([0-9a-f-]{36})\/(link|active)$/);
      if (cm && req.method === 'POST') {
        const c = q.cleanerById.get(cm[1]);
        if (!c) return denied(res, 404, 'Cleaner not found.');
        if (cm[2] === 'link') {
          const key = newKey('cr');
          q.cleanerToken.run(hashToken(key), c.id);
          sendJson(res, 200, { id: c.id, key });
        } else {
          const data = await readJson(req);
          q.cleanerActive.run(data?.active ? 1 : 0, c.id);
          sendJson(res, 200, { id: c.id, active: Boolean(data?.active) });
        }
        return true;
      }
      return denied(res, 404, 'Not found.');
    }

    const m = p.match(/^\/api\/live\/bookings\/(CL-[0-9A-F]{8})(\/.*)?$/i);
    if (!m) return denied(res, 404, 'Not found.');
    const b = findBooking(m[1]);
    if (!canAccess(who, b)) return denied(res);
    const rest = m[2] || '';

    if (!rest && req.method === 'GET') {
      sendJson(res, 200, detail(b, who));
      return true;
    }

    /* admin: assignment and customer links */
    if (rest === '/assign' && req.method === 'POST') {
      if (who.role !== 'admin') return denied(res, 403, 'Admin only.');
      const data = await readJson(req);
      const cleanerId = data?.cleanerId || null;
      let cleaner = null;
      if (cleanerId) {
        cleaner = q.cleanerById.get(String(cleanerId));
        if (!cleaner || !cleaner.active) throw badRequest('Choose an active cleaner.');
      }
      q.assign.run(cleaner ? cleaner.id : null, b.id);
      publish(b.id, 'job.assigned', who, { cleaner: cleaner ? firstName(cleaner.name) : null });
      sendJson(res, 200, { ref: referenceFor(b.id), cleaner: cleaner ? { id: cleaner.id, name: cleaner.name } : null });
      return true;
    }
    if (rest === '/customer-link' && req.method === 'POST') {
      if (who.role !== 'admin') return denied(res, 403, 'Admin only.');
      const data = await readJson(req).catch(() => ({}));
      if (data?.revokeOthers) q.revokeAccess.run(now(), b.id);
      sendJson(res, 201, { ref: referenceFor(b.id), key: issueCustomerKey(b.id) });
      return true;
    }

    /* job start / finish */
    if (rest === '/job' && req.method === 'POST') {
      if (who.role === 'customer') return denied(res, 403, 'Only the cleaning team can do this.');
      const data = await readJson(req);
      if (data?.action === 'start') { q.jobStart.run(now(), b.id); publish(b.id, 'job.started', who); }
      else if (data?.action === 'finish') { q.jobFinish.run(now(), b.id); publish(b.id, 'job.finished', who); }
      else throw badRequest('Action must be start or finish.');
      sendJson(res, 200, { job: bookingOut(q.bookingById.get(b.id), who).job });
      return true;
    }

    /* photos */
    if (rest === '/photos' && req.method === 'POST') {
      if (who.role === 'customer') return denied(res, 403, 'Only the cleaning team can upload job photos.');
      if (b.status === 'cancelled') throw badRequest('This booking is cancelled.');
      const clientKey = String(req.headers['x-client-key'] || '');
      if (clientKey && !/^[A-Za-z0-9-]{16,64}$/.test(clientKey)) throw badRequest('Invalid upload key.');
      const existing = clientKey ? q.photoByKey.get(clientKey) : null;
      if (existing) {
        req.resume();
        if (existing.booking_id !== b.id) return denied(res, 409, 'Upload key already used.');
        sendJson(res, 200, { photo: photoOut(existing, roomsFor(b)), duplicate: true });
        return true;
      }
      if (!limitRequest(req, 'live-upload', 400)) { req.resume(); sendJson(res, 429, { error: 'Too many uploads in a short time. Please wait a few minutes.' }); return true; }
      const declared = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!imageTypes[declared]) { req.resume(); sendJson(res, 415, { error: 'Please upload JPG, PNG or WEBP photos.' }); return true; }
      const phase = String(url.searchParams.get('phase') || '');
      let area = String(url.searchParams.get('area') || '');
      if (!PHASES.includes(phase)) { req.resume(); throw badRequest('Choose Before Cleaning or After Cleaning.'); }
      const caption = cleanStr(url.searchParams.get('caption') || '', 'Caption', LIMITS.caption);
      const feedbackId = url.searchParams.get('feedback') || null;
      const forFeedback = feedbackId ? q.feedback.get(feedbackId, b.id) : null;
      if (feedbackId && !forFeedback) { req.resume(); throw badRequest('That feedback request was not found.'); }
      // An updated photo always belongs to the same room as the photo the customer marked.
      if (forFeedback) area = q.photo.get(forFeedback.photo_id, b.id)?.area || area;
      else if (!roomsFor(b).some((r) => r.id === area)) { req.resume(); throw badRequest('Choose the room this photo shows.'); }
      if (q.photoCount.get(b.id).n >= LIMITS.photosPerBooking) { req.resume(); throw badRequest('This booking has reached the photo limit.'); }
      const buffer = await readBinary(req, LIMITS.maxBytes);
      if (buffer.length < 100) throw badRequest('That photo looks empty. Please take it again.');
      const mime = sniffImage(buffer);
      if (!mime) throw badRequest('That file is not a JPG, PNG or WEBP photo.');
      const { width, height } = imageSize(buffer, mime);
      const id = crypto.randomUUID();
      const fileName = `${id}.${imageTypes[mime]}`;
      await fs.promises.writeFile(path.join(photoDir, fileName), buffer, { flag: 'wx' });
      try {
        q.insertPhoto.run(id, b.id, now(), phase, area, caption || null, fileName, mime, buffer.length, width, height,
          who.role, who.id, who.name, feedbackId, clientKey || null);
      } catch (error) {
        await fs.promises.rm(path.join(photoDir, fileName), { force: true });
        const dup = clientKey && /UNIQUE/i.test(error.message) ? q.photoByKey.get(clientKey) : null;
        if (!dup) throw error;
        sendJson(res, 200, { photo: photoOut(dup, roomsFor(b)), duplicate: true });
        return true;
      }
      if (feedbackId) q.linkEvidence.run(id, now(), feedbackId);
      const photo = photoOut(q.photo.get(id, b.id), roomsFor(b));
      publish(b.id, 'photo.added', who, { photoId: id, phase, area, areaLabel: photo.areaLabel, feedbackId });
      sendJson(res, 201, { photo });
      return true;
    }
    const pm = rest.match(/^\/photos\/([0-9a-f-]{36})(\/remove)?$/);
    if (pm && !pm[2] && (req.method === 'GET' || req.method === 'HEAD')) {
      const ph = q.photo.get(pm[1], b.id);
      const file = ph && path.join(photoDir, ph.file_name);
      if (!ph || (ph.removed_at && who.role === 'customer') || !fs.existsSync(file)) return denied(res, 404, 'Photo not found.');
      res.writeHead(200, {
        'Content-Type': ph.mime, 'Content-Length': ph.size, 'Cache-Control': 'private, max-age=86400, immutable',
        'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'", 'Vary': 'Authorization',
      });
      if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).pipe(res);
      return true;
    }
    if (pm && pm[2] && req.method === 'POST') {
      if (who.role === 'customer') return denied(res, 403, 'Only the cleaning team can remove job photos.');
      const ph = q.photo.get(pm[1], b.id);
      if (!ph || ph.removed_at) return denied(res, 404, 'Photo not found.');
      if (q.photoInUse.get(ph.id, ph.id).n) throw badRequest('This photo is part of a feedback request, so it is kept.');
      q.removePhoto.run(now(), ph.id);
      publish(b.id, 'photo.removed', who, { photoId: ph.id });
      sendJson(res, 200, { removed: true });
      return true;
    }

    /* customer reference photos */
    if (rest === '/references' && req.method === 'POST') {
      if (who.role === 'cleaner') { req.resume(); return denied(res, 403, 'Reference photos come from the customer. Upload job photos instead.'); }
      if (!referencesOpen(b)) { req.resume(); throw badRequest('This booking can no longer be changed. Use feedback on the cleaner’s photos instead.'); }
      const clientKey = String(req.headers['x-client-key'] || '');
      if (clientKey && !/^[A-Za-z0-9-]{16,64}$/.test(clientKey)) { req.resume(); throw badRequest('Invalid upload key.'); }
      const existing = clientKey ? q.refByKey.get(clientKey) : null;
      if (existing) {
        req.resume();
        if (existing.booking_id !== b.id) return denied(res, 409, 'Upload key already used.');
        sendJson(res, 200, { reference: refOut(existing, roomsFor(b)), duplicate: true });
        return true;
      }
      if (!limitRequest(req, 'live-ref-upload', 400)) { req.resume(); sendJson(res, 429, { error: 'Too many uploads in a short time. Please wait a few minutes.' }); return true; }
      const declared = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!imageTypes[declared]) { req.resume(); sendJson(res, 415, { error: 'Please upload JPG, PNG or WEBP photos.' }); return true; }
      const plan = roomsFor(b);
      const room = String(url.searchParams.get('room') || '');
      if (!plan.some((r) => r.id === room)) { req.resume(); throw badRequest('Choose the room this photo shows.'); }
      const count = q.refCount.get(b.id);
      if (count.n >= maxReferences) { req.resume(); throw badRequest(`This booking already has ${maxReferences} reference photos. Delete some to add more.`); }
      const buffer = await readBinary(req, LIMITS.maxBytes);
      if (buffer.length < 100) throw badRequest('That photo looks empty. Please choose another.');
      const mime = sniffImage(buffer);
      if (!mime) throw badRequest('That file is not a JPG, PNG or WEBP photo.');
      const { width, height } = imageSize(buffer, mime);
      const id = crypto.randomUUID();
      const fileName = `${id}.${imageTypes[mime]}`;
      await fs.promises.writeFile(path.join(uploadsDir, fileName), buffer, { flag: 'wx' });
      const at = now();
      try {
        q.insertRef.run(id, at, b.id, hashToken(crypto.randomBytes(24).toString('base64url')), mime, buffer.length, fileName,
          count.last + 1, room, width, height, clientKey || null, who.role, at);
      } catch (error) {
        await fs.promises.rm(path.join(uploadsDir, fileName), { force: true });
        const dup = clientKey && /UNIQUE/i.test(error.message) ? q.refByKey.get(clientKey) : null;
        if (!dup) throw error;
        sendJson(res, 200, { reference: refOut(dup, plan), duplicate: true });
        return true;
      }
      const ref = refOut(q.ref.get(id, b.id), plan);
      publish(b.id, 'reference.added', who, { photoId: id, room, roomLabel: ref.roomLabel });
      sendJson(res, 201, { reference: ref });
      return true;
    }
    const rm = rest.match(/^\/references\/([0-9a-f-]{36})(\/remove)?$/);
    if (rm && !rm[2] && (req.method === 'GET' || req.method === 'HEAD')) {
      const u = q.ref.get(rm[1], b.id);
      const file = u && path.join(uploadsDir, u.file_name);
      if (!u || (u.removed_at && who.role !== 'admin') || !fs.existsSync(file)) return denied(res, 404, 'Photo not found.');
      res.writeHead(200, {
        'Content-Type': u.mime, 'Content-Length': u.size, 'Cache-Control': 'private, max-age=86400, immutable',
        'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'", 'Vary': 'Authorization',
      });
      if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).pipe(res);
      return true;
    }
    if (rm && ((!rm[2] && req.method === 'PUT') || (rm[2] && req.method === 'POST'))) {
      if (who.role === 'cleaner') { req.resume(); return denied(res, 403, 'Only the customer can change their reference photos.'); }
      const u = q.ref.get(rm[1], b.id);
      if (!u || u.removed_at) { req.resume(); return denied(res, 404, 'Photo not found.'); }
      if (!referencesOpen(b)) { req.resume(); throw badRequest('This booking can no longer be changed. Use feedback on the cleaner’s photos instead.'); }
      const plan = roomsFor(b);
      if (rm[2]) {
        req.resume();
        q.removeRef.run(now(), u.id, b.id);
        publish(b.id, 'reference.removed', who, { photoId: u.id, roomLabel: u.room ? ROOMS.label(u.room, plan) : '' });
        sendJson(res, 200, { removed: true });
        return true;
      }
      const data = await readJson(req, 128 * 1024);
      const room = String(data?.room || '');
      if (!plan.some((r) => r.id === room)) throw badRequest('Choose the room this photo shows.');
      const marks = markup.cleanMarks(data?.marks, { required: false });
      const note = markup.text(data?.note, 'Instructions', LIMITS.note);
      const at = now();
      q.updateRef.run(room, JSON.stringify(marks), note || null, at, u.id, b.id);
      const ref = refOut(q.ref.get(u.id, b.id), plan);
      publish(b.id, 'reference.updated', who, { photoId: u.id, room, roomLabel: ref.roomLabel, marks: marks.length, text: (note || marks.find((mk) => mk.comment)?.comment || '').slice(0, 140) });
      sendJson(res, 200, { reference: ref });
      return true;
    }

    /* feedback */
    if (rest === '/feedback' && req.method === 'POST') {
      if (who.role === 'cleaner') return denied(res, 403, 'Customers send feedback; reply on the request instead.');
      if (b.status === 'cancelled') throw badRequest('This booking is cancelled.');
      if (!limitRequest(req, 'live-feedback', 120)) { sendJson(res, 429, { error: 'Too many requests in a short time. Please wait a few minutes.' }); return true; }
      const data = await readJson(req, 128 * 1024);
      const clientKey = typeof data?.clientKey === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(data.clientKey) ? data.clientKey : '';
      if (!clientKey) throw badRequest('Please refresh the page and try again.');
      const dup = q.feedbackByKey.get(clientKey);
      if (dup) {
        if (dup.booking_id !== b.id) return denied(res, 409, 'Request key already used.');
        sendJson(res, 200, { id: dup.id, status: dup.status, duplicate: true });
        return true;
      }
      const photo = q.photo.get(String(data.photoId || ''), b.id);
      if (!photo || photo.removed_at) throw badRequest('That photo is no longer available.');
      const marks = markup.cleanMarks(data.marks, { required: true });
      const comment = cleanStr(data.comment, 'Comment', LIMITS.comment);
      if (!comment && !marks.some((mk) => mk.comment)) throw badRequest('Add a comment so your cleaner knows what to do.');
      const id = crypto.randomUUID();
      const at = now();
      db.exec('BEGIN IMMEDIATE');
      try {
        q.insertFeedback.run(id, b.id, photo.id, at, at, comment || null, who.role, clientKey);
        marks.forEach((mk, i) => q.insertMark.run(id, i, mk.shape, JSON.stringify(mk.data), mk.comment || null));
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        const again = /UNIQUE/i.test(error.message) ? q.feedbackByKey.get(clientKey) : null;
        if (!again) throw error;
        sendJson(res, 200, { id: again.id, status: again.status, duplicate: true });
        return true;
      }
      publish(b.id, 'feedback.submitted', who, {
        feedbackId: id, photoId: photo.id, areaLabel: ROOMS.label(photo.area, roomsFor(b)), phase: photo.phase, marks: marks.length,
        text: (comment || marks.find((mk) => mk.comment)?.comment || '').slice(0, 140),
      });
      sendJson(res, 201, { id, status: 'submitted' });
      return true;
    }
    const fm = rest.match(/^\/feedback\/([0-9a-f-]{36})\/(status|messages)$/);
    if (fm && req.method === 'POST') {
      const f = q.feedback.get(fm[1], b.id);
      if (!f) return denied(res, 404, 'Feedback request not found.');
      const data = await readJson(req);
      if (fm[2] === 'messages') {
        const body = cleanStr(data?.body, 'Message', LIMITS.message, true);
        const name = who.role === 'cleaner' ? firstName(who.name) : who.name;
        q.insertMessage.run(f.id, now(), who.role, name, body);
        publish(b.id, 'feedback.message', who, { feedbackId: f.id, text: body.slice(0, 140) });
        sendJson(res, 201, { ok: true });
        return true;
      }
      if (who.role === 'customer') return denied(res, 403, 'Only the cleaning team can change the status.');
      const status = String(data?.status || '');
      const at = now();
      let changed = 0;
      if (status === 'viewed') {
        if (who.role !== 'cleaner') { sendJson(res, 200, { status: f.status, changed: false }); return true; }
        changed = q.setViewed.run(at, at, f.id).changes;
      } else if (status === 'in_progress') {
        changed = q.setStarted.run(at, at, at, f.id).changes;
      } else if (status === 'completed') {
        let evidence = null;
        if (data?.evidencePhotoId) {
          const ph = q.photo.get(String(data.evidencePhotoId), b.id);
          if (!ph || ph.removed_at) throw badRequest('The updated photo was not found. Please upload it again.');
          evidence = ph.id;
        }
        const note = cleanStr(data?.note, 'Note', LIMITS.message) || null;
        changed = q.setCompleted.run(at, at, at, evidence, note, at, f.id).changes;
      } else {
        throw badRequest('Status must be viewed, in_progress or completed.');
      }
      const fresh = q.feedback.get(f.id, b.id);
      if (changed) {
        publish(b.id, 'feedback.status', who, {
          feedbackId: f.id, status: fresh.status, statusLabel: STATUS_LABELS[fresh.status],
          evidencePhotoId: fresh.evidence_photo_id || null, text: fresh.status === 'completed' ? (fresh.resolution_note || '').slice(0, 140) : '',
        });
      }
      sendJson(res, 200, { status: fresh.status, statusLabel: STATUS_LABELS[fresh.status], changed: Boolean(changed) });
      return true;
    }

    sendJson(res, 405, { error: 'Method not allowed.' });
    return true;
  }

  return { handle, issueCustomerKey, closeAll };
};
