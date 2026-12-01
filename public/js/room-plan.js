/* Cleanse Cleaning room plan: turns the rooms chosen in the booking into named photo sections.
 * Used by the booking wizard, the live booking pages and the server (src/live.js, src/wizard.js).
 *
 *   CleanseRooms.plan(roomConfig, counts)  -> [{ id: 'bedroom-2', label: 'Bedroom 2', kind: 'bedrooms', n: 2, icon }]
 *   CleanseRooms.GENERAL                   -> the "whole home" section for hallways, entrance and stairs
 *   CleanseRooms.label(id, plan)           -> display name for a room id (also older area ids)
 *
 * Room ids never change once a booking is made: "bedroom-2" is always the second bedroom, whatever else changes.
 * A room type with one room is shown without a number ("Kitchen"); with more than one, every room is numbered
 * ("Bedroom 1", "Bedroom 2"). Counts always come from the booking; nothing here is fixed.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CleanseRooms = api;
}(typeof self !== 'undefined' ? self : this, () => {
  'use strict';

  // Photo section name for each room type in config/pricing.json -> wizard.rooms.
  const KINDS = {
    kitchens: { key: 'kitchen', label: 'Kitchen' },
    bedrooms: { key: 'bedroom', label: 'Bedroom' },
    bathrooms: { key: 'bathroom', label: 'Bathroom' },
    halfBaths: { key: 'halfbath', label: 'Half Bath' },
    livingRooms: { key: 'living', label: 'Living Room' },
    otherRooms: { key: 'other', label: 'Other Area' },
  };
  // Order of the sections (room types not listed here follow, in the order of the config).
  const ORDER = ['kitchens', 'bedrooms', 'bathrooms', 'halfBaths', 'livingRooms', 'otherRooms'];
  const GENERAL = { id: 'general', label: 'Whole Home & Hallways', kind: 'general', n: 1, icon: 'extra' };
  // Areas used by photos taken before rooms were numbered.
  const LEGACY = {
    kitchen: 'Kitchen', bathroom: 'Bathroom', bedroom: 'Bedroom', living: 'Living Room', dining: 'Dining Room',
    entrance: 'Entrance / Hallway', laundry: 'Laundry', office: 'Office', stairs: 'Stairs', balcony: 'Balcony', other: 'Other',
  };

  function kindOf(r) {
    if (KINDS[r.id]) return KINDS[r.id];
    const key = String(r.id || 'room').toLowerCase().replace(/[^a-z]/g, '').replace(/s$/, '') || 'room';
    const label = String(r.label || r.id || 'Room').replace(/\/.*$/, '').replace(/s$/, '').trim() || 'Room';
    return { key, label };
  }

  function plan(roomConfig, counts) {
    const list = Array.isArray(roomConfig) ? roomConfig : [];
    const sorted = [...list].sort((a, b) => {
      const ia = ORDER.indexOf(a.id); const ib = ORDER.indexOf(b.id);
      return (ia < 0 ? 99 + list.indexOf(a) : ia) - (ib < 0 ? 99 + list.indexOf(b) : ib);
    });
    const out = [];
    for (const r of sorted) {
      const total = Math.max(0, Math.min(50, Math.floor(Number(counts?.[r.id]) || 0)));
      const { key, label } = kindOf(r);
      for (let n = 1; n <= total; n += 1) {
        out.push({ id: `${key}-${n}`, label: total === 1 ? label : `${label} ${n}`, kind: r.id, n, icon: r.icon || 'extra' });
      }
    }
    return out;
  }

  function label(id, roomPlan) {
    const hit = (roomPlan || []).find((r) => r.id === id);
    if (hit) return hit.label;
    if (id === GENERAL.id) return GENERAL.label;
    if (LEGACY[id]) return LEGACY[id];
    const m = /^([a-z]+)-(\d+)$/.exec(String(id || ''));
    if (m) {
      const kind = Object.values(KINDS).find((k) => k.key === m[1]);
      return `${kind ? kind.label : m[1].charAt(0).toUpperCase() + m[1].slice(1)} ${m[2]}`;
    }
    return 'Other photos';
  }

  const isRoomId = (id) => typeof id === 'string' && (/^[a-z]{2,20}-\d{1,2}$/.test(id) || id === GENERAL.id);

  return { plan, label, isRoomId, GENERAL, LEGACY, KINDS };
}));
