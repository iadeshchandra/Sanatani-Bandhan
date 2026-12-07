/**
 * availabilityCalendar.ts — Best-Systems Wave 2, W2.6 (TTD): the
 * colour-coded availability calendar (pure logic, no React, no Firebase).
 * ============================================================================
 * A month of days, each coloured by the state of the passes and
 * darshan slots the published festival documents honestly carry:
 *
 *   available     — passes/slots with room (or unmetered passes)
 *   filling       — metered places ≥ 75% booked (real counters only)
 *   full          — every metered place booked
 *   not-released  — passes exist but the announced release moment
 *                   has not arrived (the published release calendar)
 *   event         — an event day with no bookable passes
 *   none          — no event covers the day
 *
 * Every figure derives from the anchored public counters
 * (tierCaps/tierSold, slotCaps/slotBooked) — the same numbers the
 * purchase path trusts. An unmetered tier never makes a day "full"
 * and never makes it "filling": without a capacity there is nothing
 * honest to measure.
 */

import { quotasForEvent } from './festivalFairness';
import { passesOpen } from './eventTickets';
import { slotRemaining } from './festival';
import type { FestivalEventDoc } from './festival';

export type DayAvailability =
  | 'available'
  | 'filling'
  | 'full'
  | 'not-released'
  | 'event'
  | 'none';

/** ≥ this share of metered places booked reads as "filling". */
export const FILLING_SHARE = 0.75;

type EventLike = Pick<
  FestivalEventDoc,
  | 'dateISO'
  | 'endDateISO'
  | 'ticketTiers'
  | 'tierCaps'
  | 'tierSold'
  | 'ticketReleaseAtMs'
  | 'darshanSlots'
  | 'slotBooked'
  | 'festivalCancelled'
>;

export function eventAvailability(event: EventLike, nowMs: number): DayAvailability {
  const tiers = event.ticketTiers || [];
  const slots = event.darshanSlots || [];
  if (tiers.length === 0 && slots.length === 0) return 'event';

  if (tiers.length > 0 && !passesOpen(event as FestivalEventDoc, nowMs)) {
    return 'not-released';
  }

  let capacity = 0;
  let remaining = 0;
  for (const q of quotasForEvent(event as FestivalEventDoc)) {
    if (q.capacity !== null && q.remaining !== null) {
      capacity += q.capacity;
      remaining += q.remaining;
    }
  }
  for (const s of slots) {
    capacity += Math.max(0, s.capacity || 0);
    remaining += Math.max(0, slotRemaining(s, event.slotBooked || {}));
  }
  if (capacity <= 0) return 'available'; // unmetered — nothing to measure
  if (remaining <= 0) return 'full';
  const bookedShare = (capacity - remaining) / capacity;
  return bookedShare >= FILLING_SHARE ? 'filling' : 'available';
}

const PRECEDENCE: DayAvailability[] = [
  'available',
  'filling',
  'not-released',
  'full',
  'event',
  'none',
];

function stronger(a: DayAvailability, b: DayAvailability): DayAvailability {
  return PRECEDENCE.indexOf(a) <= PRECEDENCE.indexOf(b) ? a : b;
}

function eachDay(startISO: string, endISO: string): string[] {
  const out: string[] = [];
  const [y, m, d] = startISO.split('-').map(Number);
  const end = (endISO || startISO).slice(0, 10);
  for (let i = 0; i < 62; i++) {
    const dt = new Date(y, (m || 1) - 1, (d || 1) + i);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
    out.push(iso);
    if (iso >= end) break;
  }
  return out;
}

/** Day → availability for every day the given events cover. */
export function availabilityByDay(
  events: readonly EventLike[],
  nowMs: number
): Map<string, DayAvailability> {
  const map = new Map<string, DayAvailability>();
  for (const event of events) {
    if (event.festivalCancelled) continue;
    const state = eventAvailability(event, nowMs);
    for (const day of eachDay((event.dateISO || '').slice(0, 10), (event.endDateISO || '').slice(0, 10))) {
      if (!day) continue;
      const prev = map.get(day);
      map.set(day, prev ? stronger(prev, state) : state);
    }
  }
  return map;
}

export interface CalendarCell {
  iso: string | null; // null = padding outside the month
  day: number | null;
  state: DayAvailability;
}

/** A Monday-first month grid of weeks × 7 cells. */
export function monthGrid(
  year: number,
  month1to12: number,
  byDay: Map<string, DayAvailability>
): CalendarCell[][] {
  const first = new Date(year, month1to12 - 1, 1);
  const daysInMonth = new Date(year, month1to12, 0).getDate();
  // Monday-first offset: JS Sunday = 0 → 6; Monday = 1 → 0.
  const lead = (first.getDay() + 6) % 7;
  const cells: CalendarCell[] = [];
  for (let i = 0; i < lead; i++) cells.push({ iso: null, day: null, state: 'none' });
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month1to12).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ iso, day: d, state: byDay.get(iso) || 'none' });
  }
  while (cells.length % 7 !== 0) cells.push({ iso: null, day: null, state: 'none' });
  const weeks: CalendarCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
