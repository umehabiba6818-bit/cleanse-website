'use strict';
/* Booking wizard API (book.html): promo codes, Stripe deposit and wizard bookings.
 *
 *   GET  /api/payments/config            whether card payment is on, publishable key, deposit
 *   GET  /api/address/config             Google Maps browser key for address suggestions (empty = built-in suggestions only)
 *   POST /api/payments/setup-intent      start saving a card (Stripe SetupIntent)
 *   POST /api/payments/card              brand and last 4 digits of the saved card
 *   POST /api/promo                      check a promo code
 *   POST /api/wizard-bookings            validate, recalculate, charge the deposit, save the booking
 *   POST /api/bookings/<ref>/charge-balance   (admin) charge the remaining balance after service (default: total - deposit collected)
 *   POST /api/bookings/<ref>/status           (admin) { status: new | confirmed | completed | cancelled }
 *   POST /api/bookings/<ref>/approve-discount (admin) approve the pending discount ({ amountCents } optional; default = requested)
 *
 * Stripe is called through its HTTPS API with fetch (no SDK). Set STRIPE_SECRET_KEY and
 * STRIPE_PUBLISHABLE_KEY to switch card payment on. STRIPE_API_BASE is only for tests.
 * Set GOOGLE_MAPS_BROWSER_KEY (a browser key restricted to your domain, with the Maps JavaScript API and
 * Places API (New) enabled) to add Google street-address suggestions to the address field.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

module.exports = function createWizard(deps) {
  const {
    db, pricingConfig, pricingEngine, cleanText, badRequest, sendJson, readJson, limitRequest,
    businessToday, hashToken, referenceFor, authorized, root, issueCustomerKey,
  } = deps;
  // Private link to the customer's booking page (live photos and feedback). A fresh key on every response;
  // older keys keep working.
  const accessKey = (bookingId) => { try { return issueCustomerKey ? issueCustomerKey(bookingId) : null; } catch { return null; } };
  const W = pricingConfig.wizard || {};
  const S = W.schedule || {};
  const PAY = { depositCents: 3000, currency: 'cad', cancellationHours: 24, ...(W.payments || {}) };
  const STRIPE_KEY = process.env.STRIPE_SECRET_KEY || '';
  const STRIPE_PK = process.env.STRIPE_PUBLISHABLE_KEY || '';
  const STRIPE_API = (process.env.STRIPE_API_BASE || 'https://api.stripe.com').replace(/\/$/, '');
  const paymentsOn = Boolean(STRIPE_KEY && STRIPE_PK);
  const AREA = require(path.join(root, 'public', 'js', 'service-area.js'));
  const ROOMS = require(path.join(root, 'public', 'js', 'room-plan.js'));
  const SA = W.serviceArea || {};
  const MAPS_KEY = process.env.GOOGLE_MAPS_BROWSER_KEY || '';
  console.log(MAPS_KEY ? 'Address suggestions: Google Places on.' : 'Address suggestions: built-in list only (set GOOGLE_MAPS_BROWSER_KEY to add Google Places).');
  const outsideMessage = () => `Sorry, that address is outside our current service area (${(SA.areas || []).slice(0, 8).join(', ')} and the rest of the GTA). Call ${SA.phone || 'us'} and we'll let you know what we can do.`;
  const catalog = [...(W.packages || []), ...(W.specialty || [])];
  const maxAhead = pricingConfig.booking?.maxDaysAhead || 90;

  /* ---------------------------------------------------------------- promo codes (server only) */
  const promoPath = process.env.CLEANSE_PROMO_PATH || path.join(root, 'config', 'promo-codes.json');
  let promoCodes = [];
  try { promoCodes = JSON.parse(fs.readFileSync(promoPath, 'utf8')).codes || []; } catch { promoCodes = []; }
  function findPromo(code, subtotalCents) {
    const wanted = String(code || '').trim().toUpperCase();
    if (!wanted) return { error: 'Enter a promo code.' };
    const promo = promoCodes.find((p) => String(p.code || '').toUpperCase() === wanted);
    if (!promo || promo.active === false) return { error: "That promo code isn't valid." };
    if (promo.expires && businessToday() > promo.expires) return { error: 'That promo code has expired.' };
    if (promo.minSubtotalCents && subtotalCents !== null && subtotalCents < promo.minSubtotalCents) {
      return { error: `That code needs a subtotal of at least $${(promo.minSubtotalCents / 100).toFixed(2)}.` };
    }
    const percent = Number(promo.percent) || 0;
    const amountCents = Number(promo.amountCents) || 0;
    if (!(percent > 0 && percent <= 100) && !(amountCents > 0)) return { error: "That promo code isn't valid." };
    return {
      promo: {
        code: wanted,
        label: promo.label || (percent ? `${wanted}: ${percent}% off` : `${wanted}: $${(amountCents / 100).toFixed(2)} off`),
        ...(percent ? { percent } : { amountCents }),
      },
    };
  }

  /* ---------------------------------------------------------------- database */
  const added = {
    wizard_json: 'TEXT', service_item: 'TEXT', province: 'TEXT', dates_json: 'TEXT', time_slot: 'TEXT', routine: 'TEXT',
    rooms_json: 'TEXT', before_after: 'INTEGER', instructions_json: 'TEXT', promo_code: 'TEXT', discount_cents: 'INTEGER',
    promo_cents: 'INTEGER', deposit_cents: 'INTEGER', payment_status: 'TEXT', stripe_customer_id: 'TEXT',
    stripe_payment_method_id: 'TEXT', stripe_setup_intent_id: 'TEXT', stripe_payment_intent_id: 'TEXT',
    balance_payment_intent_id: 'TEXT', save_card: 'INTEGER', phone_digits: 'TEXT', extra_services: 'TEXT',
    // pricing formula: requested discounts wait for admin approval before they come off the saved bill
    discount_requested_cents: 'INTEGER', discount_status: 'TEXT', discount_approved_cents: 'INTEGER', loyalty_tier: 'TEXT',
  };
  // the wizard's own columns and indexes, made once at the start (server.js), after the bookings table
  async function setup() {
    await db.exec([
      ...Object.entries(added).map(([c, def]) => `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS ${c} ${def}`),
      'CREATE UNIQUE INDEX IF NOT EXISTS bookings_setup_intent_idx ON bookings(stripe_setup_intent_id) WHERE stripe_setup_intent_id IS NOT NULL',
      'CREATE INDEX IF NOT EXISTS bookings_email_idx ON bookings(email)',
      'CREATE INDEX IF NOT EXISTS bookings_phone_digits_idx ON bookings(phone_digits)',
    ].join(';\n'));
  }

  const insert = db.prepare(`
    INSERT INTO bookings (
      id, created_at, status, request_type, name, email, phone, postal_code, service, preferred_date, preferred_time,
      message, bedrooms, bathrooms, frequency, add_ons, estimated_price, address_line, unit, city, contact_method,
      alternate_date, pricing_type, estimated_hours, subtotal_cents, tax_cents, total_cents, estimate_json, client_key,
      category, photo_count, wizard_json, service_item, province, dates_json, time_slot, routine, rooms_json,
      before_after, instructions_json, promo_code, discount_cents, promo_cents, deposit_cents, payment_status,
      stripe_customer_id, stripe_payment_method_id, stripe_setup_intent_id, stripe_payment_intent_id, save_card, phone_digits,
      extra_services, focus_notes, discount_requested_cents, discount_status, discount_approved_cents, loyalty_tier
    ) VALUES (${new Array(57).fill('?').join(', ')})
  `);
  const findByKey = db.prepare('SELECT id, created_at, request_type, payment_status, estimate_json FROM bookings WHERE client_key = ?');
  const findBySetupIntent = db.prepare('SELECT id FROM bookings WHERE stripe_setup_intent_id = ?');
  const linkUpload = db.prepare('UPDATE uploads SET booking_id = ?, caption = ?, position = ? WHERE id = ? AND token_hash = ? AND booking_id IS NULL');
  // pricing formula: discounts are based on COMPLETED cleans (status set by the admin, see /status below)
  const lastByEmail = db.prepare("SELECT MAX(preferred_date) AS d FROM bookings WHERE email = ? AND status = 'completed' AND preferred_date <= ?");
  const lastByPhone = db.prepare("SELECT MAX(preferred_date) AS d FROM bookings WHERE phone_digits = ? AND status = 'completed' AND preferred_date <= ?");
  const completedFor = db.prepare("SELECT COUNT(*)::int AS n FROM bookings WHERE status = 'completed' AND ((? <> '' AND email = ?) OR (? <> '' AND phone_digits = ?))");
  const setStatus = db.prepare('UPDATE bookings SET status = ? WHERE id = ?');
  const setApproval = db.prepare('UPDATE bookings SET discount_status = ?, discount_approved_cents = ?, subtotal_cents = ?, tax_cents = ?, total_cents = ?, estimated_price = ?, estimate_json = ? WHERE id = ?');
  const findByRefPrefix = db.prepare('SELECT * FROM bookings WHERE id LIKE ?');
  const uploadState = db.prepare('SELECT token_hash, booking_id FROM uploads WHERE id = ?');
  const setUploadRoom = db.prepare('UPDATE uploads SET room = ? WHERE id = ?');
  const setBalance = db.prepare('UPDATE bookings SET balance_payment_intent_id = ?, payment_status = ? WHERE id = ?');

  /* ---------------------------------------------------------------- Stripe (HTTPS API, form-encoded) */
  function formEncode(params, prefix = '', out = new URLSearchParams()) {
    for (const [key, value] of Object.entries(params || {})) {
      if (value === undefined || value === null) continue;
      const name = prefix ? `${prefix}[${key}]` : key;
      if (typeof value === 'object' && !Array.isArray(value)) formEncode(value, name, out);
      else if (Array.isArray(value)) value.forEach((v, i) => out.append(`${name}[${i}]`, String(v)));
      else out.append(name, String(value));
    }
    return out;
  }
  async function stripe(method, endpoint, params, idempotencyKey) {
    const headers = { Authorization: `Bearer ${STRIPE_KEY}`, 'Stripe-Version': '2024-06-20' };
    let body;
    if (method !== 'GET') {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      body = formEncode(params).toString();
      if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
    }
    const res = await fetch(`${STRIPE_API}/v1/${endpoint}`, { method, headers, body, signal: AbortSignal.timeout(20000) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const cardError = json.error?.type === 'card_error';
      // Card problems are shown to the customer; anything else (keys, setup) is logged, not exposed.
      if (!cardError) console.error('Stripe error:', res.status, json.error?.type, json.error?.message);
      const err = new Error(cardError ? (json.error.message || 'Your card was declined.') : 'Card payment is unavailable right now. Please try again shortly.');
      err.stripe = json.error || {};
      err.status = cardError ? 402 : 502;
      throw err;
    }
    return json;
  }

  /* ---------------------------------------------------------------- validation helpers */
  const isISO = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
  const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
  const digits = (v) => String(v || '').replace(/\D/g, '');

  function validateSelections(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw badRequest('Request body must be a JSON object.');
    const item = catalog.find((s) => s.id === data.serviceId);
    if (!item) throw badRequest('Choose a valid service.');

    const p = data.property || {};
    const street = cleanText(p.street ?? '', 'Street address', 160, true);
    const unit = cleanText(p.unit ?? '', 'Unit', 40);
    const city = cleanText(p.city ?? '', 'City', 60, true);
    const province = cleanText(p.province ?? '', 'Province', 2, true).toUpperCase();
    // postal code is optional: a full code, just the first three characters, or blank are all fine
    const postal = AREA.normalizePostal(cleanText(p.postal ?? '', 'Postal code', 10));
    if (street.length < 3) throw badRequest('Enter the street address for the clean.');
    if (!(SA.provinces || ['ON']).includes(province)) throw badRequest('Choose a valid province.');
    if (AREA.postalKind(postal) === 'invalid') throw badRequest('Check the postal code. Canadian postal codes look like M5V 2T6.');
    if (AREA.areaStatus(SA, { city, province, postal }).status === 'out') throw badRequest(outsideMessage());

    const rooms = {};
    for (const r of W.rooms || []) {
      const n = data.rooms?.[r.id];
      if (!Number.isInteger(n) || n < r.min || n > r.max) throw badRequest(`Choose a valid number of ${r.label.toLowerCase()}.`);
      rooms[r.id] = n;
    }

    const rawAddOns = data.addOns ?? [];
    if (!Array.isArray(rawAddOns) || rawAddOns.length > 20) throw badRequest('Choose valid add-ons.');
    const addOns = rawAddOns.map((a) => {
      if (!a || typeof a.id !== 'string') throw badRequest('Choose valid add-ons.');
      return { id: a.id, qty: Number.isInteger(a.qty) ? a.qty : 1 };
    });
    if (new Set(addOns.map((a) => a.id)).size !== addOns.length) throw badRequest('Choose valid add-ons.');

    if (typeof data.beforeAfter !== 'boolean') throw badRequest('Choose whether before and after photos are required.');
    const rawInstr = data.instructions ?? [];
    const maxInstr = W.instructions?.maxCount || 10;
    if (!Array.isArray(rawInstr) || rawInstr.length > maxInstr) throw badRequest(`Add up to ${maxInstr} instructions.`);
    const instructions = rawInstr.map((i) => ({
      text: cleanText(i?.text ?? '', 'Instruction', W.instructions?.maxLength || 200, true),
      required: Boolean(i?.required),
    }));
    // "Additional Instructions (Optional)": free-text notes for the cleaner, saved in focus_notes
    const notes = cleanText(data.notes ?? '', 'Additional instructions', W.instructions?.notesMaxLength || 2000).replace(/\r\n?/g, '\n');

    const rawDates = data.dates;
    const maxDates = S.maxDates || 7;
    if (!Array.isArray(rawDates) || rawDates.length < 1 || rawDates.length > maxDates) throw badRequest(`Choose 1 to ${maxDates} dates.`);
    const today = businessToday();
    const last = addDays(today, maxAhead);
    const dates = [...new Set(rawDates)].sort();
    if (dates.length !== rawDates.length || dates.some((d) => !isISO(d) || d < today || d > last)) throw badRequest('Choose valid dates from today onward.');
    const slot = (S.timeSlots || []).find((t) => t.id === data.slot);
    if (!slot) throw badRequest('Choose a time slot.');
    const routine = (S.routines || []).find((r) => r.id === data.routine);
    if (!routine) throw badRequest('Choose how often you would like the clean.');

    const c = data.contact || {};
    const name = cleanText(c.name ?? '', 'Name', 100, true);
    const email = cleanText(c.email ?? '', 'Email', 254, true).toLowerCase();
    const phone = cleanText(c.phone ?? '', 'Phone', 30, true);
    if (name.length < 2) throw badRequest('Enter your full name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest('Enter a valid email address.');
    if (!/^[+()\d.\-\s]{7,30}$/.test(phone) || digits(phone).length < 10) throw badRequest('Enter a valid phone number.');

    // Reference photos, each filed under one room of this booking (Kitchen, Bedroom 1, Bedroom 2, ...).
    // Their marks and instructions were saved with the photo (PUT /api/uploads/<id>/markup).
    const rawPhotos = data.photos ?? [];
    const maxPhotos = W.photos?.maxCount || 200;
    if (!Array.isArray(rawPhotos) || rawPhotos.length > maxPhotos) throw badRequest(`You can attach up to ${maxPhotos} photos.`);
    const roomIds = new Set([...ROOMS.plan(W.rooms, rooms).map((r) => r.id), ROOMS.GENERAL.id]);
    const photos = rawPhotos.map((ph) => {
      if (!ph || typeof ph.id !== 'string' || typeof ph.token !== 'string' || !/^[0-9a-f-]{36}$/.test(ph.id)) {
        throw badRequest('One of your photos could not be attached. Please remove it and add it again.');
      }
      const room = ph.room === undefined || ph.room === null || ph.room === '' ? null : String(ph.room);
      if (room !== null && !roomIds.has(room)) throw badRequest('One of your photos is filed under a room that is no longer in your booking. Move it to another room or remove it.');
      return { id: ph.id, tokenHash: hashToken(ph.token), room };
    });
    if (new Set(photos.map((ph) => ph.id)).size !== photos.length) throw badRequest('The same photo was attached twice.');

    // Specialty services added to the same booking (all specialty services, plus packages marked addable).
    const rawExtras = data.extras ?? [];
    const maxExtras = W.extras?.maxCount || 8;
    if (!Array.isArray(rawExtras) || rawExtras.length > maxExtras || rawExtras.some((x) => typeof x !== 'string')) throw badRequest(`Add up to ${maxExtras} specialty services.`);
    const addable = new Set([...(W.specialty || []).map((x) => x.id), ...(W.packages || []).filter((x) => x.addable).map((x) => x.id)]);
    if (new Set(rawExtras).size !== rawExtras.length || rawExtras.some((x) => !addable.has(x) || x === item.id)) throw badRequest('Choose valid specialty services.');
    const extras = rawExtras.map((x) => ({ id: x, title: catalog.find((c) => c.id === x).title, pricing: 'quote' }));

    return { item, extras, street, unit, city, province, postal, rooms, addOns, beforeAfter: data.beforeAfter, instructions, notes, dates, slot, routine, name, email, phone, photos };
  }

  /* Cadence and loyalty from the customer's real history (same email or phone), counting COMPLETED cleans only.
   * Gap = days between the new booking date and the most recent completed clean (0-7 = 15%, 8-14 = 10%, 15-30 = 5%). */
  async function returningTier(email, phone, firstDate) {
    const fromEmail = email ? (await lastByEmail.get(email, firstDate))?.d : null;
    const ph = digits(phone).slice(-10);
    const fromPhone = ph.length === 10 ? (await lastByPhone.get(ph, firstDate))?.d : null;
    const lastDate = [fromEmail, fromPhone].filter(Boolean).sort().pop() || null;
    const completed = (await completedFor.get(email || '', email || '', ph.length === 10 ? ph : '', ph))?.n || 0;
    const loyalty = pricingEngine.loyaltyTier(pricingConfig, completed, 0); // referrals are not tracked on the website yet
    if (!lastDate) return { lastDate: null, tier: null, completed, loyalty };
    const gap = daysBetween(lastDate, firstDate);
    const percent = pricingEngine.cadencePercent(pricingConfig, gap);
    const tier = percent ? { ...((S.returning?.tiers || []).find((t) => t.percent === percent) || {}), percent, gap } : null;
    return { lastDate, tier, completed, loyalty };
  }

  function quoteFor(v, promo) {
    if (!v.item.engine) return null;
    try {
      const tier = v.tier;
      const q = pricingEngine.quoteWizard(pricingConfig, {
        service: v.item.engine, rooms: v.rooms, addOns: v.addOns,
        cadencePercent: tier?.percent || 0,
        cadenceLabel: tier ? `Returning customer, ${tier.gap} day${tier.gap === 1 ? '' : 's'} since your last clean (${tier.percent}% off cleaning)` : '',
        loyalty: v.loyalty && v.loyalty.cents > 0 ? v.loyalty : (v.loyalty?.freeCheapestAddOn ? v.loyalty : null),
        coupon: promo,
        approvedDiscountCents: null, // new bookings: discounts stay pending until an admin approves them
      });
      return q.quoteOnly ? null : q;
    } catch (error) {
      if (error instanceof pricingEngine.EstimateError) throw badRequest(error.message);
      throw error;
    }
  }

  /* remaining balance = current booking total - payments already collected (the deposit, once paid) */
  function remainingBalance(b) {
    const collected = b.payment_status === 'deposit_paid' ? (b.deposit_cents || 0) : 0;
    return Math.max(0, (b.total_cents || 0) - collected);
  }

  /* ---------------------------------------------------------------- handlers */
  async function handle(req, res, url) {
    const p = url.pathname;

    if (p === '/api/address/config' && req.method === 'GET') {
      sendJson(res, 200, { googleMapsKey: MAPS_KEY || null, region: 'ca' });
      return true;
    }

    if (p === '/api/payments/config' && req.method === 'GET') {
      sendJson(res, 200, { enabled: paymentsOn, publishableKey: paymentsOn ? STRIPE_PK : null, depositCents: PAY.depositCents, currency: PAY.currency });
      return true;
    }

    if (p === '/api/payments/setup-intent' && req.method === 'POST') {
      if (!paymentsOn) { sendJson(res, 503, { error: 'Card payment is not set up yet.' }); return true; }
      if (!limitRequest(req, 'setup', 20)) { sendJson(res, 429, { error: 'Too many attempts. Please try again in a few minutes.' }); return true; }
      const customer = await stripe('POST', 'customers', { metadata: { source: 'cleanse-booking-wizard' } });
      const intent = await stripe('POST', 'setup_intents', {
        customer: customer.id, usage: 'off_session', automatic_payment_methods: { enabled: true },
        metadata: { source: 'cleanse-booking-wizard' },
      });
      sendJson(res, 201, { clientSecret: intent.client_secret, setupIntentId: intent.id });
      return true;
    }

    if (p === '/api/payments/card' && req.method === 'POST') {
      if (!paymentsOn) { sendJson(res, 503, { error: 'Card payment is not set up yet.' }); return true; }
      const data = await readJson(req);
      const id = typeof data?.setupIntentId === 'string' && /^seti_[A-Za-z0-9]+$/.test(data.setupIntentId) ? data.setupIntentId : '';
      if (!id) throw badRequest('Card not found.');
      const intent = await stripe('GET', `setup_intents/${id}`);
      if (intent.metadata?.source !== 'cleanse-booking-wizard' || intent.status !== 'succeeded' || !intent.payment_method) throw badRequest('Card not found.');
      const pm = await stripe('GET', `payment_methods/${typeof intent.payment_method === 'string' ? intent.payment_method : intent.payment_method.id}`);
      sendJson(res, 200, { brand: pm.card?.brand || pm.type || 'card', last4: pm.card?.last4 || '', wallet: pm.card?.wallet?.type || null });
      return true;
    }

    if (p === '/api/promo' && req.method === 'POST') {
      if (!limitRequest(req, 'promo', 30)) { sendJson(res, 429, { error: 'Too many attempts. Please try again in a few minutes.' }); return true; }
      const data = await readJson(req);
      const code = cleanText(data?.code ?? '', 'Promo code', 40, true);
      const subtotal = Number.isInteger(data?.subtotalCents) ? data.subtotalCents : null;
      const found = findPromo(code, subtotal);
      if (found.error) { sendJson(res, 200, { valid: false, error: found.error }); return true; }
      sendJson(res, 200, { valid: true, promo: found.promo });
      return true;
    }

    if (p === '/api/wizard-bookings' && req.method === 'POST') {
      if (!limitRequest(req)) { sendJson(res, 429, { error: 'Too many requests. Please try again in a few minutes.' }); return true; }
      if (!String(req.headers['content-type'] || '').toLowerCase().includes('application/json')) {
        sendJson(res, 415, { error: 'Submit the booking using JSON.' });
        return true;
      }
      const data = await readJson(req, 256 * 1024); // room-by-room reference photos can be a long list
      const clientKey = typeof data?.clientKey === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(data.clientKey) ? data.clientKey : '';
      if (!clientKey) throw badRequest('Please refresh the page and try again.');
      const existing = await findByKey.get(clientKey);
      if (existing) {
        sendJson(res, 200, { reference: referenceFor(existing.id), access: accessKey(existing.id), duplicate: true, requestType: existing.request_type, paymentStatus: existing.payment_status, createdAt: existing.created_at, quote: existing.estimate_json ? JSON.parse(existing.estimate_json) : null });
        return true;
      }
      if (typeof data.website === 'string' && data.website.trim()) {
        sendJson(res, 201, { reference: referenceFor(crypto.randomUUID()), requestType: 'booking' });
        return true;
      }

      const v = validateSelections(data);
      const firstDate = v.dates[0];
      const { lastDate, tier, loyalty } = await returningTier(v.email, v.phone, firstDate);
      v.tier = tier;
      v.loyalty = loyalty;
      let promo = null;
      if (data.promoCode) {
        const pre = quoteFor(v, null);
        const found = findPromo(data.promoCode, pre ? pre.startingSubtotal : null);
        if (found.error) throw badRequest(found.error);
        promo = found.promo;
      }
      const quote = quoteFor(v, promo);
      const isBooking = Boolean(quote);
      // Check photos before any money moves (they are linked again inside the save transaction).
      for (const photo of v.photos) {
        const row = await uploadState.get(photo.id);
        if (!row || row.booking_id || row.token_hash !== photo.tokenHash) {
          throw badRequest('One of your photos has expired or could not be found. Please remove it and add it again.');
        }
      }
      const requestType = isBooking ? 'booking' : 'quote';
      const depositCents = isBooking ? quote.deposit : 0; // min($30, booking total)

      /* ---- deposit ---- */
      let paymentStatus = isBooking ? 'deposit_not_collected' : 'none';
      let customerId = null, paymentMethodId = null, setupIntentId = null, paymentIntentId = null;
      if (isBooking && paymentsOn) {
        if (data.authorized !== true) throw badRequest('Please accept the payment authorization to continue.');
        setupIntentId = typeof data.setupIntentId === 'string' && /^seti_[A-Za-z0-9]+$/.test(data.setupIntentId) ? data.setupIntentId : '';
        if (!setupIntentId) throw badRequest('Add a card to submit your booking.');
        if (await findBySetupIntent.get(setupIntentId)) throw badRequest('This card was already used for another booking. Please add it again.');
        const intent = await stripe('GET', `setup_intents/${setupIntentId}`);
        if (intent.metadata?.source !== 'cleanse-booking-wizard' || intent.status !== 'succeeded' || !intent.payment_method || !intent.customer) {
          throw badRequest('Your card could not be confirmed. Please add it again.');
        }
        customerId = typeof intent.customer === 'string' ? intent.customer : intent.customer.id;
        paymentMethodId = typeof intent.payment_method === 'string' ? intent.payment_method : intent.payment_method.id;
        await stripe('POST', `customers/${customerId}`, { name: v.name, email: v.email, phone: v.phone });

        if (typeof data.paymentIntentId === 'string' && /^pi_[A-Za-z0-9]+$/.test(data.paymentIntentId)) {
          // Second call after the customer completed card authentication (3-D Secure).
          const pi = await stripe('GET', `payment_intents/${data.paymentIntentId}`);
          if (pi.status !== 'succeeded' || pi.customer !== customerId || pi.amount !== depositCents || pi.metadata?.client_key !== clientKey) {
            throw badRequest('The deposit was not completed. Please try again.');
          }
          paymentIntentId = pi.id;
        } else {
          const pi = await stripe('POST', 'payment_intents', {
            amount: depositCents, currency: PAY.currency, customer: customerId, payment_method: paymentMethodId,
            confirm: true, description: 'Cleanse Cleaning booking deposit',
            receipt_email: v.email, automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
            metadata: { client_key: clientKey, source: 'cleanse-booking-wizard' },
          }, `${clientKey}-deposit`);
          if (pi.status === 'requires_action') {
            sendJson(res, 200, { requiresAction: true, clientSecret: pi.client_secret, paymentIntentId: pi.id });
            return true;
          }
          if (pi.status !== 'succeeded') throw Object.assign(new Error('Your card was declined. Please try another card.'), { status: 402 });
          paymentIntentId = pi.id;
        }
        paymentStatus = 'deposit_paid';
      }

      /* ---- save ---- */
      const id = crypto.randomUUID();
      const createdAt = new Date().toISOString();
      const wizard = {
        serviceId: v.item.id, serviceTitle: v.item.title, extras: v.extras, rooms: v.rooms, addOns: v.addOns, beforeAfter: v.beforeAfter,
        instructions: v.instructions, notes: v.notes, dates: v.dates, slot: v.slot.id, routine: v.routine.id, lastBookingDate: lastDate,
        saveCard: Boolean(data.saveCard), depositCents,
      };
      const otherRooms = Object.entries(v.rooms).filter(([k]) => !['bedrooms', 'bathrooms'].includes(k));
      const message = otherRooms.length ? otherRooms.map(([k, n]) => `${k}: ${n}`).join(', ') : null;
      try {
        await db.transaction(async () => {
          await insert.run(
            id, createdAt, 'new', requestType, v.name, v.email, v.phone, v.postal, v.item.engine || v.item.id, firstDate, v.slot.id,
            message, v.rooms.bedrooms, v.rooms.bathrooms, null, JSON.stringify(v.addOns.map((a) => a.id)),
            quote ? Math.round(quote.subtotal / 100) : null, v.street, v.unit || null, v.city, null,
            v.dates[1] || null, quote ? 'hourly' : null, quote ? quote.hours : null, quote?.subtotal ?? null, quote?.tax ?? null,
            quote?.total ?? null, quote ? JSON.stringify(quote) : null, clientKey,
            null, v.photos.length, JSON.stringify(wizard), v.item.id, v.province, JSON.stringify(v.dates), v.slot.id, v.routine.id,
            JSON.stringify(v.rooms), Number(v.beforeAfter), JSON.stringify(v.instructions), promo?.code || null,
            quote?.discounts?.cadence?.cents ?? null, quote?.discounts?.coupon?.cents ?? null, isBooking ? depositCents : null, paymentStatus,
            customerId, paymentMethodId, setupIntentId, paymentIntentId, Number(Boolean(data.saveCard)), digits(v.phone).slice(-10) || null,
            v.extras.length ? JSON.stringify(v.extras) : null, v.notes || null,
            quote ? quote.requestedDiscount : null, quote ? quote.discountStatus : null, null, v.loyalty?.id || null,
          );
          for (const [position, photo] of v.photos.entries()) {
            if ((await linkUpload.run(id, null, position, photo.id, photo.tokenHash)).changes !== 1) {
              throw badRequest('One of your photos has expired or could not be found. Please remove it and add it again.');
            }
            if (photo.room) await setUploadRoom.run(photo.room, photo.id);
          }
        });
      } catch (error) {
        // The deposit went through but the booking could not be saved: give the money back.
        if (paymentIntentId) {
          await stripe('POST', 'refunds', { payment_intent: paymentIntentId, metadata: { reason: 'booking_not_saved' } }, `${clientKey}-refund`).catch(() => {});
        }
        const dup = /UNIQUE/i.test(error.message) ? await findByKey.get(clientKey) : null;
        if (!dup) throw error;
        sendJson(res, 200, { reference: referenceFor(dup.id), access: accessKey(dup.id), duplicate: true, requestType: dup.request_type, paymentStatus: dup.payment_status });
        return true;
      }
      sendJson(res, 201, {
        reference: referenceFor(id), access: requestType === 'booking' ? accessKey(id) : null, requestType, paymentStatus, createdAt, quote, extras: v.extras,
        depositCents, paymentsEnabled: paymentsOn,
        returning: tier ? { label: tier.label, percent: tier.percent } : null,
      });
      return true;
    }

    // Admin: charge the remaining balance after the clean, using the saved card.
    /* (admin) booking status: completed cleans drive the cadence and loyalty discounts */
    const statusRoute = p.match(/^\/api\/bookings\/(CL-[0-9A-F]{8})\/status$/i);
    if (statusRoute && req.method === 'POST') {
      if (!authorized(req)) { sendJson(res, 401, { error: 'Valid admin token required.' }); return true; }
      const data = await readJson(req);
      const status = String(data?.status || '');
      if (!['new', 'confirmed', 'completed', 'cancelled'].includes(status)) throw badRequest('Status must be new, confirmed, completed or cancelled.');
      const rows = await findByRefPrefix.all(`${statusRoute[1].slice(3).toLowerCase()}%`);
      if (rows.length !== 1) { sendJson(res, 404, { error: 'Booking not found.' }); return true; }
      await setStatus.run(status, rows[0].id);
      sendJson(res, 200, { reference: referenceFor(rows[0].id), status });
      return true;
    }

    /* (admin) approve the requested discount: applied = min(approved amount, starting subtotal), then tax and total */
    const approveRoute = p.match(/^\/api\/bookings\/(CL-[0-9A-F]{8})\/approve-discount$/i);
    if (approveRoute && req.method === 'POST') {
      if (!authorized(req)) { sendJson(res, 401, { error: 'Valid admin token required.' }); return true; }
      const data = await readJson(req);
      const rows = await findByRefPrefix.all(`${approveRoute[1].slice(3).toLowerCase()}%`);
      if (rows.length !== 1) { sendJson(res, 404, { error: 'Booking not found.' }); return true; }
      const b = rows[0];
      if (!b.estimate_json) throw badRequest('This booking has no online price to discount.');
      if (b.balance_payment_intent_id) throw badRequest('The balance for this booking was already charged.');
      const q = JSON.parse(b.estimate_json);
      if (!Number.isInteger(q.startingSubtotal)) throw badRequest('This booking was priced before the current formula; adjust it manually.');
      const amount = data?.amountCents === undefined ? (b.discount_requested_cents || 0) : data.amountCents;
      if (!Number.isInteger(amount) || amount < 0) throw badRequest('Enter the approved discount in cents (0 or more).');
      const applied = Math.min(amount, q.startingSubtotal);
      const taxable = q.startingSubtotal - applied;
      const tax = Math.round(taxable * (q.taxRate || 0));
      Object.assign(q, { appliedDiscount: applied, approvedDiscountCents: applied, discountStatus: 'approved', subtotal: taxable, tax, total: taxable + tax });
      await setApproval.run('approved', applied, taxable, tax, taxable + tax, Math.round(taxable / 100), JSON.stringify(q), b.id);
      const after = { ...b, total_cents: taxable + tax };
      sendJson(res, 200, { reference: referenceFor(b.id), approvedDiscountCents: applied, subtotalCents: taxable, taxCents: tax, totalCents: taxable + tax, balanceDueCents: remainingBalance(after) });
      return true;
    }

    const balance = p.match(/^\/api\/bookings\/(CL-[0-9A-F]{8})\/charge-balance$/i);
    if (balance && req.method === 'POST') {
      if (!authorized(req)) { sendJson(res, 401, { error: 'Valid admin token required.' }); return true; }
      if (!paymentsOn) { sendJson(res, 503, { error: 'Card payment is not set up.' }); return true; }
      const data = await readJson(req);
      const rows = await findByRefPrefix.all(`${balance[1].slice(3).toLowerCase()}%`);
      if (rows.length !== 1) { sendJson(res, 404, { error: 'Booking not found.' }); return true; }
      const b = rows[0];
      if (!b.stripe_customer_id || !b.stripe_payment_method_id) throw badRequest('This booking has no saved card.');
      if (b.balance_payment_intent_id) throw badRequest('The balance for this booking was already charged.');
      // remaining balance = current booking total - payments already collected (unless the admin sends an amount)
      const amount = data?.amountCents === undefined ? remainingBalance(b) : data.amountCents;
      if (!Number.isInteger(amount) || amount < 50 || amount > 500000) throw badRequest('Enter the balance in cents (at least 50).');
      const pi = await stripe('POST', 'payment_intents', {
        amount, currency: PAY.currency, customer: b.stripe_customer_id, payment_method: b.stripe_payment_method_id,
        off_session: true, confirm: true, description: `Cleanse Cleaning balance for ${referenceFor(b.id)}`,
        metadata: { booking: referenceFor(b.id), source: 'cleanse-booking-wizard' },
      }, `${b.id}-balance`);
      await setBalance.run(pi.id, pi.status === 'succeeded' ? 'paid_in_full' : `balance_${pi.status}`, b.id);
      sendJson(res, 200, { reference: referenceFor(b.id), status: pi.status, paymentIntentId: pi.id });
      return true;
    }
    return false;
  }

  return { handle, paymentsOn, setup };
};
