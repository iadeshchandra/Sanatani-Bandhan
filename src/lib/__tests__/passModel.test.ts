/**
 * Wave 2 (W2.13) — one pass model for every booking.
 * Pins: both kinds shape into one view from the records' own facts;
 * sorting is upcoming-first with undated passes last among upcoming.
 */
import { passFromEventTicket, passFromPoojaBooking, sortPassViews, type PassView } from '../passModel';

describe('pass shaping', () => {
  it('shapes an event ticket from its own facts', () => {
    const p = passFromEventTicket(
      { id: 't1', tierName: 'Special Entry', qty: 2, paymentState: 'paid-wallet' },
      'Durga Puja',
      '2026-12-10'
    );
    expect(p).toMatchObject({ kind: 'event', title: 'Durga Puja', dateISO: '2026-12-10', detail: 'Special Entry · ×2' });
  });

  it('shapes a pooja booking from its own facts', () => {
    const p = passFromPoojaBooking({
      id: 'b1',
      poojaName: 'Rudrabhishek',
      bookingDate: '2026-12-08',
      timeSlot: '08:30 AM - 10:30 AM',
      status: 'Confirmed',
    });
    expect(p).toMatchObject({ kind: 'pooja', title: 'Rudrabhishek', detail: '08:30 AM - 10:30 AM', status: 'Confirmed' });
  });
});

describe('sortPassViews', () => {
  const today = new Date(2026, 11, 7, 0, 0, 0).getTime(); // 7 Dec 2026, local midnight
  const mk = (id: string, dateISO: string | null): PassView => ({
    kind: 'pooja',
    id,
    title: id,
    dateISO,
    startMs: dateISO ? new Date(`${dateISO}T12:00:00`).getTime() : null,
    detail: '',
    status: 'Confirmed',
  });

  it('upcoming first (soonest first), undated last among them, then past', () => {
    const sorted = sortPassViews(
      [mk('past', '2026-12-01'), mk('later', '2026-12-20'), mk('soon', '2026-12-09'), mk('undated', null)],
      today
    );
    expect(sorted.map((p) => p.id)).toEqual(['soon', 'later', 'undated', 'past']);
  });
});
