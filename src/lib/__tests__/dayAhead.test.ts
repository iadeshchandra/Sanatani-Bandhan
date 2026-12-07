/**
 * Wave 2 (W2.4) — the day-ahead view.
 * Pins: only tomorrow's records, cancelled never counts, standby is
 * shown apart (a fact), and the kitchen line carries the sponsor's
 * own stated count — nothing is forecast.
 */
import { shapeDayAhead, tomorrowISO, dayAheadIsEmpty } from '../dayAhead';

const bookings = [
  { bookingDate: '2026-12-08', timeSlot: '10:00 AM', poojaName: 'Rudrabhishek', devoteeName: 'A', status: 'Confirmed' },
  { bookingDate: '2026-12-08', timeSlot: '08:00 AM', poojaName: 'Abhishek', devoteeName: 'B', status: 'Confirmed' },
  { bookingDate: '2026-12-08', timeSlot: '09:00 AM', poojaName: 'Archana', devoteeName: 'C', status: 'Standby' },
  { bookingDate: '2026-12-08', timeSlot: '07:00 AM', poojaName: 'Suprabhat', devoteeName: 'D', status: 'Cancelled' },
  { bookingDate: '2026-12-07', timeSlot: '08:00 AM', poojaName: 'Today Puja', devoteeName: 'E', status: 'Confirmed' },
];

const meals = [
  { date: '2026-12-08', mealType: 'Mahaprasad Lunch', devoteeCountProjected: 200, sponsorName: 'S1', status: 'planned' },
  { date: '2026-12-08', mealType: 'Bhandara Dinner', devoteeCountProjected: 100, sponsorName: 'S2', status: 'cancelled' },
  { date: '2026-12-09', mealType: 'Mahaprasad Lunch', devoteeCountProjected: 50, sponsorName: 'S3', status: 'planned' },
];

describe('shapeDayAhead', () => {
  it('shapes only the asked day, sorted by slot, cancelled excluded, standby apart', () => {
    const view = shapeDayAhead(bookings, meals, '2026-12-08');
    expect(view.bookings.map((b) => b.poojaName)).toEqual(['Abhishek', 'Rudrabhishek']);
    expect(view.standbyCount).toBe(1);
    expect(view.meals).toEqual([
      { mealType: 'Mahaprasad Lunch', sponsorName: 'S1', devoteesSponsoredFor: 200 },
    ]);
  });

  it('an unbooked day is honestly empty', () => {
    const view = shapeDayAhead(bookings, meals, '2026-12-25');
    expect(dayAheadIsEmpty(view)).toBe(true);
  });
});

describe('tomorrowISO', () => {
  it('rolls over month and year boundaries', () => {
    expect(tomorrowISO(new Date(2026, 11, 31, 12))).toBe('2027-01-01');
    expect(tomorrowISO(new Date(2026, 0, 15, 12))).toBe('2026-01-16');
  });
});
