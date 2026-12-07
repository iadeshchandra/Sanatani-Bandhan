/**
 * slotGrid.ts — Best-Systems Wave 2, W2.5 (Urban Company): the slot
 * grid shaping for the desk booking form (pure logic, no React).
 * ============================================================================
 * The desk's STANDARD_TIME_SLOTS are "HH:MM AM - HH:MM PM" ranges.
 * This module bands them (Morning / Afternoon / Evening by the slot's
 * start) and counts the bookings already standing on a date+slot —
 * FACTS from the loaded records. There is no per-slot capacity in the
 * desk's model, so no slot is ever labelled "full" here: a slot with
 * bookings shows its count, and the sevadar decides. (The devotee
 * darshan grid on FestivalEventPage has real capacities and already
 * shows full/waitlist states from them.)
 */

export type SlotBand = 'morning' | 'afternoon' | 'evening';

export const SLOT_BAND_ORDER: readonly SlotBand[] = ['morning', 'afternoon', 'evening'];

/** Start minutes from a "08:30 AM - 10:30 AM" style range, or null. */
export function slotStartMinutes(slot: string): number | null {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec((slot || '').trim());
  if (!m) return null;
  let h = parseInt(m[1], 10) % 12;
  if (/pm/i.test(m[3])) h += 12;
  return h * 60 + parseInt(m[2], 10);
}

export function slotBand(slot: string): SlotBand {
  const start = slotStartMinutes(slot);
  if (start === null) return 'morning';
  if (start < 12 * 60) return 'morning';
  if (start < 17 * 60) return 'afternoon';
  return 'evening';
}

export interface SlotGridCell {
  slot: string;
  band: SlotBand;
  /** Bookings already standing on the chosen date for this slot. */
  bookedCount: number;
}

export interface SlotGridBand {
  band: SlotBand;
  cells: SlotGridCell[];
}

export function shapeSlotGrid(
  slots: readonly string[],
  bookings: readonly { bookingDate?: string | null; timeSlot?: string | null; status?: string | null }[],
  dateISO: string
): SlotGridBand[] {
  const counts = new Map<string, number>();
  for (const b of bookings) {
    if ((b.bookingDate || '').slice(0, 10) !== dateISO) continue;
    if ((b.status || '') === 'Cancelled') continue;
    const key = (b.timeSlot || '').trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const byBand = new Map<SlotBand, SlotGridCell[]>();
  for (const slot of slots) {
    const band = slotBand(slot);
    const cell: SlotGridCell = { slot, band, bookedCount: counts.get(slot.trim()) || 0 };
    const list = byBand.get(band) || [];
    list.push(cell);
    byBand.set(band, list);
  }
  return SLOT_BAND_ORDER.filter((band) => byBand.has(band)).map((band) => ({
    band,
    cells: byBand.get(band)!,
  }));
}

/** The next `count` days starting at `fromISO` (inclusive), as ISO days. */
export function dateStrip(fromISO: string, count: number): string[] {
  const [y, m, d] = fromISO.split('-').map(Number);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const dt = new Date(y, (m || 1) - 1, (d || 1) + i);
    const yy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    out.push(`${yy}-${mm}-${dd}`);
  }
  return out;
}
