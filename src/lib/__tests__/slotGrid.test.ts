/**
 * Wave 2 (W2.5) — the desk slot grid shaping.
 * Pins: bands derive from the slot's own start; counts are the day's
 * real non-cancelled bookings; no slot is ever labelled full (the
 * desk model carries no per-slot capacity).
 */
import { slotBand, slotStartMinutes, shapeSlotGrid, dateStrip } from '../slotGrid';

describe('slotBand', () => {
  it('bands by start time', () => {
    expect(slotStartMinutes('08:30 AM - 10:30 AM')).toBe(510);
    expect(slotBand('08:30 AM - 10:30 AM')).toBe('morning');
    expect(slotBand('12:30 PM - 02:30 PM')).toBe('afternoon');
    expect(slotBand('06:00 PM - 08:00 PM')).toBe('evening');
    expect(slotBand('12:00 AM - 01:00 AM')).toBe('morning');
  });

  it('an unparseable slot falls back to morning, never crashes', () => {
    expect(slotStartMinutes('Anytime')).toBeNull();
    expect(slotBand('Anytime')).toBe('morning');
  });
});

describe('shapeSlotGrid', () => {
  const slots = ['08:30 AM - 10:30 AM', '04:00 PM - 06:00 PM', '06:30 PM - 08:30 PM'];
  const bookings = [
    { bookingDate: '2026-12-08', timeSlot: '08:30 AM - 10:30 AM', status: 'Confirmed' },
    { bookingDate: '2026-12-08', timeSlot: '08:30 AM - 10:30 AM', status: 'Standby' },
    { bookingDate: '2026-12-08', timeSlot: '08:30 AM - 10:30 AM', status: 'Cancelled' },
    { bookingDate: '2026-12-09', timeSlot: '04:00 PM - 06:00 PM', status: 'Confirmed' },
  ];

  it('counts the day’s live bookings per slot, banded in order', () => {
    const grid = shapeSlotGrid(slots, bookings, '2026-12-08');
    expect(grid.map((g) => g.band)).toEqual(['morning', 'afternoon', 'evening']);
    expect(grid[0].cells[0]).toEqual({
      slot: '08:30 AM - 10:30 AM',
      band: 'morning',
      bookedCount: 2,
    });
    expect(grid[1].cells[0].bookedCount).toBe(0);
  });
});

describe('dateStrip', () => {
  it('walks forward across a month boundary', () => {
    expect(dateStrip('2026-01-30', 3)).toEqual(['2026-01-30', '2026-01-31', '2026-02-01']);
  });
});
