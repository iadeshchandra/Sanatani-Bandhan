/**
 * Wave 2 (W2.9) — the booking stepper model.
 * Pins: only the two timestamps the record carries are ever shown
 * (createdAt on Booked, updatedAt on the standing stage); standby is
 * a held state at confirmation; cancelled keeps its reason.
 */
import { bookingProgressOf } from '../bookingSteps';

describe('bookingProgressOf', () => {
  it('a confirmed booking stands at Confirmed with honest timestamps', () => {
    const p = bookingProgressOf({ status: 'Confirmed', createdAt: 1000, updatedAt: 2000 });
    expect(p.branch).toBe('flow');
    expect(p.steps.map((s) => s.state)).toEqual(['done', 'current', 'upcoming', 'upcoming']);
    expect(p.steps[0].atMs).toBe(1000);
    expect(p.steps[1].atMs).toBe(2000);
    expect(p.steps[2].atMs).toBeNull();
  });

  it('a completed booking completes the path, stamped by the last update', () => {
    const p = bookingProgressOf({ status: 'Completed', createdAt: 1000, updatedAt: 9000 });
    expect(p.steps.every((s) => s.state === 'done')).toBe(true);
    expect(p.steps[3].atMs).toBe(9000);
  });

  it('standby is a held state at the confirmation step', () => {
    const p = bookingProgressOf({ status: 'Standby', createdAt: 1000 });
    expect(p.branch).toBe('standby');
    expect(p.steps[1].state).toBe('current');
  });

  it('cancelled branches off and keeps its reason', () => {
    const p = bookingProgressOf({
      status: 'Cancelled',
      createdAt: 1000,
      cancellationReason: 'Family emergency',
    });
    expect(p.branch).toBe('cancelled');
    expect(p.cancellationReason).toBe('Family emergency');
    expect(p.steps[0].state).toBe('done');
  });

  it('string timestamps parse; absent ones stay null — never invented', () => {
    const p = bookingProgressOf({ status: 'In-Progress', createdAt: '2026-12-01T10:00:00Z' });
    expect(p.steps[0].atMs).toBe(Date.parse('2026-12-01T10:00:00Z'));
    expect(p.steps[2].atMs).toBeNull();
  });
});
