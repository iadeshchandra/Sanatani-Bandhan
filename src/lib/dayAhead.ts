/**
 * dayAhead.ts — Best-Systems Wave 2, W2.4 (Prasadom): the day-ahead
 * home view (pure logic, no React, no Firebase).
 * ============================================================================
 * The Organisation home answers "what does tomorrow hold?" from
 * BOOKED FACTS only — the bookings already recorded for tomorrow and
 * the annadanam sponsorships already standing for tomorrow. There is
 * no forecast here: a count in this view is a count of records, and
 * the kitchen line names the sponsored meals as recorded (meal type +
 * the sponsor's own stated devotee count, labelled as such).
 */

export interface DayAheadBookingLike {
  bookingDate?: string | null;
  timeSlot?: string | null;
  poojaName?: string | null;
  devoteeName?: string | null;
  status?: string | null;
}

export interface DayAheadMealLike {
  date?: string | null;
  mealType?: string | null;
  devoteeCountProjected?: number | null;
  sponsorName?: string | null;
  status?: string | null;
}

export interface DayAhead {
  /** The ISO day (yyyy-mm-dd) this view describes. */
  dateISO: string;
  bookings: Array<{
    timeSlot: string;
    poojaName: string;
    devoteeName: string;
    status: string;
  }>;
  /** Bookings still on standby for the day (a fact, shown apart). */
  standbyCount: number;
  meals: Array<{
    mealType: string;
    sponsorName: string;
    /** The sponsor's own stated count — labelled as such in the UI. */
    devoteesSponsoredFor: number;
  }>;
}

export function tomorrowISO(from: Date = new Date()): string {
  const d = new Date(from);
  d.setDate(d.getDate() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function shapeDayAhead(
  bookings: readonly DayAheadBookingLike[],
  meals: readonly DayAheadMealLike[],
  dateISO: string
): DayAhead {
  const dayBookings = bookings
    .filter((b) => (b.bookingDate || '').slice(0, 10) === dateISO)
    .filter((b) => (b.status || '') !== 'Cancelled');

  const confirmed = dayBookings
    .filter((b) => (b.status || '') !== 'Standby')
    .map((b) => ({
      timeSlot: (b.timeSlot || '').trim(),
      poojaName: (b.poojaName || '').trim(),
      devoteeName: (b.devoteeName || '').trim(),
      status: (b.status || '').trim(),
    }))
    .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));

  const dayMeals = meals
    .filter((m) => (m.date || '').slice(0, 10) === dateISO)
    .filter((m) => (m.status || '').toLowerCase() !== 'cancelled')
    .map((m) => ({
      mealType: (m.mealType || '').trim(),
      sponsorName: (m.sponsorName || '').trim(),
      devoteesSponsoredFor:
        typeof m.devoteeCountProjected === 'number' && Number.isFinite(m.devoteeCountProjected)
          ? Math.max(0, Math.round(m.devoteeCountProjected))
          : 0,
    }));

  return {
    dateISO,
    bookings: confirmed,
    standbyCount: dayBookings.length - confirmed.length,
    meals: dayMeals,
  };
}

export function dayAheadIsEmpty(view: DayAhead): boolean {
  return view.bookings.length === 0 && view.standbyCount === 0 && view.meals.length === 0;
}
