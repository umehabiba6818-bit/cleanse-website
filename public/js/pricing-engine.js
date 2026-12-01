/*
 * Cleanse Cleaning pricing engine.
 * Shared by the browser estimator and the Node server (src/server.js), so the estimate a
 * customer sees is exactly the estimate that is saved with their request.
 * All money is calculated in cents. Business numbers live in config/pricing.json.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CleansePricing = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  class EstimateError extends Error {}

  const roundTo = (value, step) => Math.round(value / step) * step;
  const cents = (dollars) => Math.round(dollars * 100);

  function getService(config, id) {
    return config.services.find((service) => service.id === id) || null;
  }

  function getFrequency(config, value) {
    return config.frequencies.find((frequency) => frequency.value === String(value)) || null;
  }

  const categories = (config) => config.categories || [];
  function getCategory(config, id) {
    return categories(config).find((category) => category.id === id) || null;
  }
  /* Room limits for a category (office uses rooms/washrooms with wider limits). */
  function roomLimits(config, categoryId) {
    const category = getCategory(config, categoryId);
    return {
      bedrooms: { ...config.rooms.bedrooms, ...(category?.rooms?.bedrooms || {}) },
      bathrooms: { ...config.rooms.bathrooms, ...(category?.rooms?.bathrooms || {}) },
    };
  }
  function sizeOptions(config, categoryId) {
    const category = getCategory(config, categoryId);
    return (category && config.propertySizes?.[category.sizeSet]) || [];
  }
  /* Which frequencies a selection may use. */
  function allowedFrequencies(config, selection) {
    const service = getService(config, selection.service);
    if (!service || !service.recurring) return [config.frequencies[0]];
    if (selection.service === 'office' && selection.plan === 'recurring') return config.frequencies.slice(1);
    if (selection.service === 'office' && selection.plan === 'once') return [config.frequencies[0]];
    return config.frequencies;
  }
  /* Rooms are not collected for commercial post-renovation projects. */
  const roomsApply = (selection) => !(selection.category === 'renovation' && selection.propertyKind === 'commercial');

  /* Validate raw selections. Throws EstimateError with a customer-friendly message. */
  function normalize(config, input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new EstimateError('Please refresh your estimate and try again.');
    }
    const service = getService(config, input.service);
    if (!service) throw new EstimateError('Choose a valid cleaning service.');

    // Category (property type). Older requests without one are mapped from the service.
    let categoryId = input.category ?? null;
    if (categories(config).length) {
      if (categoryId === null) categoryId = categories(config).find((c) => c.cleaningTypes.some((t) => t.service === service.id))?.id ?? null;
      const category = getCategory(config, categoryId);
      if (!category) throw new EstimateError('Choose what type of property needs cleaning.');
      if (!category.cleaningTypes.some((t) => t.service === service.id)) {
        throw new EstimateError('Choose a cleaning type that matches your property.');
      }
    }
    let plan = null;
    if (service.id === 'office') {
      plan = input.plan === 'once' ? 'once' : input.plan === 'recurring' ? 'recurring' : (String(input.frequency ?? '1') === '1' ? 'once' : 'recurring');
    }
    let propertyKind = null;
    if (getCategory(config, categoryId)?.askPropertyKind) {
      propertyKind = input.propertyKind === 'commercial' ? 'commercial' : 'residential';
    }
    const partial = { category: categoryId, service: service.id, plan, propertyKind };

    const limits = roomLimits(config, categoryId);
    let bedrooms = Number(input.bedrooms ?? limits.bedrooms.default);
    let bathrooms = Number(input.bathrooms ?? limits.bathrooms.default);
    if (!roomsApply(partial)) {
      bedrooms = limits.bedrooms.default;
      bathrooms = limits.bathrooms.default;
    }
    if (!Number.isInteger(bedrooms) || bedrooms < limits.bedrooms.min || bedrooms > limits.bedrooms.max) {
      throw new EstimateError(`${limits.bedrooms.label || 'Bedrooms'} must be between ${limits.bedrooms.min} and ${limits.bedrooms.max}.`);
    }
    if (!Number.isInteger(bathrooms) || bathrooms < limits.bathrooms.min || bathrooms > limits.bathrooms.max) {
      throw new EstimateError(`${limits.bathrooms.label || 'Bathrooms'} must be between ${limits.bathrooms.min} and ${limits.bathrooms.max}.`);
    }

    const sizes = sizeOptions(config, categoryId);
    const size = input.size ? sizes.find((s) => s.id === input.size) : null;
    if (input.size && !size) throw new EstimateError('Choose a valid property size.');
    let squareFeet = input.squareFeet === undefined || input.squareFeet === null || input.squareFeet === '' ? null : Number(input.squareFeet);
    if (squareFeet !== null && (!Number.isInteger(squareFeet) || squareFeet < 50 || squareFeet > 500000)) {
      throw new EstimateError('Square footage should be a whole number between 50 and 500,000.');
    }
    let floors = null;
    if (getCategory(config, categoryId)?.askFloors) {
      const f = config.floors || { min: 1, max: 10, default: 1 };
      floors = Number(input.floors ?? f.default);
      if (!Number.isInteger(floors) || floors < f.min || floors > f.max) {
        throw new EstimateError(`Floors must be between ${f.min} and ${f.max}.`);
      }
    }

    const allowed = allowedFrequencies(config, partial);
    let frequency = getFrequency(config, input.frequency ?? allowed[0].value);
    if (!frequency) throw new EstimateError('Choose a valid cleaning schedule.');
    if (!allowed.includes(frequency)) frequency = allowed.find((f) => f.value === '.9') || allowed[0];

    const rawAddOns = input.addOns ?? [];
    if (!Array.isArray(rawAddOns) || rawAddOns.length > config.addOns.length) {
      throw new EstimateError('Choose valid cleaning add-ons.');
    }
    const addOnIds = [...new Set(rawAddOns)];
    if (addOnIds.length !== rawAddOns.length || addOnIds.some((id) => !config.addOns.some((a) => a.id === id))) {
      throw new EstimateError('Choose valid cleaning add-ons.');
    }
    const pricingType = input.pricingType ?? 'hourly';
    if (!['hourly', 'flat'].includes(pricingType)) throw new EstimateError('Choose a valid pricing option.');

    const forcedQuote = service.customQuote || !roomsApply(partial);
    return {
      category: categoryId,
      service: service.id,
      plan,
      propertyKind,
      bedrooms,
      bathrooms,
      size: size ? size.id : null,
      squareFeet,
      floors,
      frequency: frequency.value,
      // keep add-ons in configured order so the breakdown is stable
      addOns: config.addOns.filter((a) => addOnIds.includes(a.id)).map((a) => a.id),
      pricingType: forcedQuote ? 'flat' : pricingType,
    };
  }

  /* Produce the full estimate for validated selections. */
  function calculate(config, selections) {
    const value = normalize(config, selections);
    const service = getService(config, value.service);
    const frequency = getFrequency(config, value.frequency);
    const { duration } = config;
    const rate = config.hourlyRatePerCleaner;
    const crew = config.crew.cleaners;

    // Commercial post-renovation projects have no room-based rule, so they are quoted by the team.
    const customQuote = Boolean(service.customQuote) || !roomsApply(value);
    const quoteOnly = customQuote || value.pricingType === 'flat';
    const sizeOption = sizeOptions(config, value.category).find((s) => s.id === value.size) || null;
    const sizeHours = Number(sizeOption?.extraCleanerHours) || 0;

    const cleanerHours = service.baseHours
      + value.bedrooms * duration.perBedroomHours
      + value.bathrooms * duration.perBathroomHours
      + sizeHours;
    const onSiteHours = Math.max(duration.minimumOnSiteHours, roundTo(cleanerHours / crew, duration.roundToHours));

    const addOns = value.addOns.map((id) => {
      const addOn = config.addOns.find((a) => a.id === id);
      const priced = Number.isFinite(addOn.minutes) && addOn.minutes > 0;
      return {
        id,
        label: addOn.label,
        minutes: priced ? addOn.minutes : null,
        cents: priced && !quoteOnly ? cents((addOn.minutes / 60) * rate) : null,
      };
    });
    const addOnMinutes = addOns.reduce((sum, a) => sum + (a.minutes || 0), 0);
    const addOnsPending = addOns.some((a) => a.minutes === null);
    const durationHours = onSiteHours + addOnMinutes / 60 / crew;

    const category = getCategory(config, value.category);
    const cleaningType = category?.cleaningTypes.find((t) => t.service === value.service && (!t.plan || t.plan === value.plan));
    const result = {
      category: value.category,
      categoryLabel: category?.label || null,
      service: value.service,
      serviceLabel: cleaningType?.label || service.label,
      plan: value.plan,
      propertyKind: value.propertyKind,
      roomsApply: roomsApply(value),
      bedrooms: roomsApply(value) ? value.bedrooms : null,
      bathrooms: roomsApply(value) ? value.bathrooms : null,
      size: value.size,
      sizeLabel: sizeOption?.label || null,
      sizeHours,
      squareFeet: value.squareFeet,
      floors: value.floors,
      frequency: value.frequency,
      frequencyLabel: frequency.label,
      pricingType: value.pricingType,
      addOns,
      addOnsPending,
      customQuote,
      quoteOnly,
      crew: customQuote ? null : crew,
      ratePerCleanerHour: rate,
      onSiteHours: customQuote ? null : onSiteHours,
      durationHours: customQuote ? null : durationHours,
      cleanerHours: customQuote ? null : onSiteHours * crew + addOnMinutes / 60,
      laborCents: null,
      addOnCents: null,
      discount: null,
      subtotalCents: null,
      tax: { rate: config.tax?.rate ?? null, label: config.tax?.label || 'tax', cents: null },
      totalCents: null,
      currency: config.currency,
    };
    if (quoteOnly) return result;

    result.laborCents = cents(onSiteHours * crew * rate);
    result.addOnCents = addOns.reduce((sum, a) => sum + (a.cents || 0), 0);
    const beforeDiscount = result.laborCents + result.addOnCents;

    const multiplier = Number(frequency.value);
    if (config.recurringDiscounts?.enabled && service.recurring && multiplier < 1) {
      const percent = Math.round((1 - multiplier) * 100);
      result.discount = {
        label: `${frequency.label} rate`,
        percent,
        cents: Math.round(beforeDiscount * (1 - multiplier)),
      };
    }
    result.subtotalCents = beforeDiscount - (result.discount?.cents || 0);
    if (Number.isFinite(result.tax.rate)) {
      result.tax.cents = Math.round(result.subtotalCents * result.tax.rate);
      result.totalCents = result.subtotalCents + result.tax.cents;
    }
    return result;
  }

  function formatMoney(centsValue, { exact = false } = {}) {
    if (centsValue === null || centsValue === undefined) return '';
    const dollars = centsValue / 100;
    const whole = Number.isInteger(dollars) && !exact;
    return '$' + dollars.toLocaleString('en-CA', {
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    });
  }

  function formatHours(hours) {
    if (hours === null || hours === undefined) return '';
    const totalMinutes = Math.round(hours * 60);
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    if (!h) return `${m} min`;
    return m ? `${h} h ${m} min` : `${h} h`;
  }

  /* ======================================================================================
   * Cleanse Cleaning pricing formula (booking page, server and chat assistant all call this).
   * Numbers: config.wizard.formula. Money in cents.
   *
   * 1. Residential cleaning (Regular, Deep, Move-In/Out, Post-Renovation, Airbnb)
   *    Room hours  = bedrooms x .75 + full baths x .75 + half baths x .40 + kitchens x 1 + living rooms x .75 + other x .75
   *    Base hours  = room hours x service multiplier (1 / 1 / 1.10 / 1.25 / 1.35)
   *    B (base)    = base hours x hourly rate            (never multiplied by the number of cleaners)
   * 2. Add-ons     = planned hours x hourly rate x quantity (quantity only for cabinets and smoke residue, 1-50)
   *    A           = all add-ons; multipliers never apply to add-ons
   * 3/4. Discounts and totals
   *    F           = Platinum free add-on (cheapest selected add-on), else 0
   *    Starting subtotal = B + A - F
   *    Cadence     = B x c                (returning customer, base price only)
   *    Seasonal    = (start - cadence) x s (off by default)
   *    Loyalty     = min(L, after seasonal)
   *    Coupon      = percentage of the tax-inclusive discounted total, or a fixed amount (e.g. $20 referral code)
   *    Requested discount = cadence + seasonal + loyalty + coupon
   *    Saved bill: applied discount = 0 until an admin approves it, then min(approved amount, starting subtotal)
   *    Taxable subtotal = starting subtotal - applied discount; tax = taxable x rate; total = taxable + tax
   * 5. Deposit = min($30, total); balance = total - payments collected.
   * ====================================================================================== */
  const RESIDENTIAL_ROOMS = ['bedrooms', 'bathrooms', 'halfBaths', 'kitchens', 'livingRooms', 'otherRooms'];

  function wizardRate(config) {
    return Number(config.wizard?.formula?.hourlyRate) || Number(config.hourlyRatePerCleaner) || 0;
  }
  /* price of one unit of an add-on: planned hours x hourly rate */
  function addOnUnitCents(config, id) {
    const f = config.wizard?.formula || {};
    const def = (config.wizard?.addOns || []).find((a) => a.id === id);
    const hours = Number(f.addOnHours?.[id] ?? def?.hoursEach);
    return Number.isFinite(hours) ? Math.round(hours * wizardRate(config) * 100) : null;
  }
  function isFormulaService(config, service) {
    return Number.isFinite(Number(config.wizard?.formula?.serviceMultipliers?.[service]));
  }
  /* returning-customer cadence: days since the most recent completed clean -> percent */
  function cadencePercent(config, gapDays) {
    if (!Number.isFinite(gapDays) || gapDays < 0) return 0;
    const tiers = config.wizard?.formula?.cadence?.tiers || [];
    return tiers.find((t) => gapDays >= t.minDays && gapDays <= t.maxDays)?.percent || 0;
  }
  /* loyalty: the highest tier meeting both requirements */
  function loyaltyTier(config, completed = 0, referrals = 0) {
    const tiers = config.wizard?.formula?.loyalty?.tiers || [];
    return tiers.filter((t) => completed >= t.completed && referrals >= t.referrals).sort((a, b) => b.cents - a.cents || b.completed - a.completed)[0] || null;
  }
  function deposit(config, totalCents) {
    const d = Number(config.wizard?.formula?.depositCents ?? config.wizard?.payments?.depositCents ?? 3000);
    return Math.max(0, Math.min(d, Math.max(0, totalCents)));
  }

  /* selections: { service (engine id), rooms: {bedrooms, bathrooms, halfBaths, kitchens, livingRooms, otherRooms},
   *   addOns: [{id, qty}], cadencePercent, cadenceLabel, loyalty: {id, label, cents, freeCheapestAddOn},
   *   coupon: {code, label, percent} | {code, label, amountCents}, approvedDiscountCents (null = pending) }
   * Commercial, Carpet and specialty services return { quoteOnly: true }. */
  function quoteWizard(config, selections) {
    const w = config.wizard || {};
    const f = w.formula || {};
    const service = selections.service;
    if (!isFormulaService(config, service)) return { quoteOnly: true };
    const rate = wizardRate(config);

    // A. room hours (every room counts, including the first kitchen and living room)
    const roomsIn = { ...(selections.rooms || {}) };
    if (selections.bedrooms !== undefined && roomsIn.bedrooms === undefined) roomsIn.bedrooms = selections.bedrooms;
    if (selections.bathrooms !== undefined && roomsIn.bathrooms === undefined) roomsIn.bathrooms = selections.bathrooms;
    const roomLines = [];
    let roomHours = 0;
    for (const id of RESIDENTIAL_ROOMS) {
      const def = (w.rooms || []).find((r) => r.id === id);
      const n = Math.round(Number(roomsIn[id]) || 0);
      if (def && (n < def.min || n > def.max)) throw new EstimateError(`Choose ${def.min} to ${def.max} ${def.label.toLowerCase()}.`);
      const each = Number(f.roomHours?.[id]) || 0;
      roomHours += n * each;
      if (n) roomLines.push({ id, label: def?.label || id, count: n, hoursEach: each, hours: n * each });
    }
    roomHours = Math.round(roomHours * 1e6) / 1e6;

    // B. service multiplier (raises time, not the rate)
    const multiplier = Number(f.serviceMultipliers[service]);
    const baseHours = Math.round(roomHours * multiplier * 1e6) / 1e6;
    const B = Math.round(baseHours * rate * 100);

    // 2. add-ons: planned hours x rate x supported quantity
    const qtyIds = f.quantityAddOns || [];
    const maxQ = Number(f.maxQuantity) || 50;
    const lines = [];
    let addOnHours = 0;
    for (const pick of selections.addOns || []) {
      const def = (w.addOns || []).find((a) => a.id === pick.id);
      if (!def) throw new EstimateError(`Unknown add-on: ${pick.id}`);
      const qty = qtyIds.includes(def.id) ? Math.round(Number(pick.qty) || 1) : 1;
      if (qty < 1 || qty > (qtyIds.includes(def.id) ? maxQ : 1)) throw new EstimateError(`Invalid quantity for ${def.title}`);
      const hoursEach = Number(f.addOnHours?.[def.id] ?? def.hoursEach) || 0;
      const unitCents = Math.round(hoursEach * rate * 100);
      lines.push({ id: def.id, label: def.title, qty, unit: def.unit || null, hoursEach, unitCents, cents: Math.round(hoursEach * rate * qty * 100) });
      addOnHours += hoursEach * qty;
    }
    const A = lines.reduce((sum, l) => sum + l.cents, 0);

    // Platinum: the cheapest selected add-on is excluded from the subtotal (not a pending discount)
    let freeAddOn = null;
    if (selections.loyalty?.freeCheapestAddOn && lines.length) {
      const cheapest = lines.reduce((m, l) => (l.unitCents < m.unitCents ? l : m), lines[0]);
      freeAddOn = { id: cheapest.id, label: cheapest.label, cents: cheapest.unitCents };
    }
    const F = freeAddOn ? freeAddOn.cents : 0;
    const start = B + A - F;

    // 3. discounts (requested; the saved bill applies them only after admin approval)
    const c = Math.max(0, Math.min(100, Number(selections.cadencePercent ?? selections.discountPercent) || 0));
    const cadence = c > 0 ? { percent: c, label: selections.cadenceLabel || selections.discountLabel || `Returning customer (${c}% off cleaning)`, cents: Math.round(B * c / 100) } : null;
    const afterCadence = start - (cadence?.cents || 0);
    const s = f.seasonal?.enabled ? Math.max(0, Math.min(100, Number(f.seasonal.percent) || 0)) : 0;
    const seasonal = s > 0 ? { percent: s, label: f.seasonal.label || `Seasonal discount (${s}% off)`, cents: Math.round(afterCadence * s / 100) } : null;
    const afterSeasonal = afterCadence - (seasonal?.cents || 0);
    const L = Math.max(0, Math.round(Number(selections.loyalty?.cents) || 0));
    const loyalty = L > 0 ? { id: selections.loyalty.id || '', label: selections.loyalty.label ? `${selections.loyalty.label} loyalty` : 'Loyalty', cents: Math.min(L, Math.max(0, afterSeasonal)) } : null;
    const afterLoyalty = afterSeasonal - (loyalty?.cents || 0);
    const taxRate = typeof config.tax?.rate === 'number' && config.tax?.enabled !== false ? config.tax.rate : 0;
    let coupon = null;
    const cp = selections.coupon || selections.promo;
    if (cp && typeof cp === 'object') {
      const pct = Number(cp.percent);
      const cents = pct > 0 && pct <= 100
        ? Math.round(Math.round(Math.max(0, afterLoyalty) * (1 + taxRate)) * pct / 100) // % of the tax-inclusive discounted total
        : Number(cp.amountCents) > 0 ? Math.round(Number(cp.amountCents)) : 0;
      if (cents > 0) coupon = { code: String(cp.code || ''), label: String(cp.label || cp.code || 'Coupon'), percent: pct > 0 ? pct : null, cents };
    }
    const requested = [cadence, seasonal, loyalty, coupon].reduce((sum, d) => sum + (d?.cents || 0), 0);

    // 4. totals: estimate (if every requested discount is approved) and the saved bill (approval controls)
    const totals = (discount) => {
      const applied = Math.max(0, Math.min(discount, start));
      const taxable = start - applied;
      const tax = Math.round(taxable * taxRate);
      return { appliedDiscount: applied, taxable, tax, total: taxable + tax };
    };
    const approved = selections.approvedDiscountCents;
    const bill = totals(approved === null || approved === undefined ? 0 : Math.max(0, Math.round(Number(approved) || 0)));
    const ifApproved = totals(requested);
    const hours = Math.round((baseHours + addOnHours) * 100) / 100;

    return {
      quoteOnly: false,
      service,
      serviceLabel: (w.packages || []).find((p) => p.engine === service)?.title || service,
      rate,
      rooms: roomLines,
      roomHours,
      multiplier,
      baseHours,
      laborCents: B,
      addOns: lines,
      addOnCents: A,
      addOnHours,
      freeAddOn,
      startingSubtotal: start,
      discounts: { cadence, seasonal, loyalty, coupon },
      discount: cadence, // kept for older readers of estimate_json
      promo: coupon,
      requestedDiscount: requested,
      discountStatus: requested > 0 ? (approved === null || approved === undefined ? 'pending' : 'approved') : 'none',
      approvedDiscountCents: approved === null || approved === undefined ? null : bill.appliedDiscount,
      ifApproved,
      appliedDiscount: bill.appliedDiscount,
      subtotal: bill.taxable,
      tax: bill.tax,
      taxLabel: config.tax?.label || 'Tax',
      taxRate,
      total: bill.total,
      deposit: deposit(config, bill.total),
      hours,
      currency: 'CAD',
    };
  }

  return {
    EstimateError, normalize, calculate, getService, getFrequency, getCategory, roomLimits, sizeOptions,
    allowedFrequencies, formatMoney, formatHours, quoteWizard, addOnUnitCents, cadencePercent, loyaltyTier, deposit, wizardRate, isFormulaService,
  };
}));
