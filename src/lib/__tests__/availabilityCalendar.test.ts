/**
 * Wave 2 (W2.6) — the availability calendar.
 * Pins the honesty rules: "filling"/"full" derive ONLY from metered
 * counters; an unmetered event is never full; a future release reads
 * not-released; a cancelled festival contributes nothing.
 */
import { eventAvailability, availabilityByDay, monthGrid, FILLING_SHARE } from '../availabilityCalendar';

const NOW = Date.parse('2026-12-01T00:00:00Z');

function ev(over: Record<string, unknown>) {
  return {
    dateISO: '2026-12-10',
    endDateISO: '2026-12-10',
    ticketTiers: [],
    darshanSlots: [],
    ...over,
  } as never;
}

describe('eventAvailability', () => {
  it('an event with no passes or slots is an event day only', () => {
    expect(eventAvailability(ev({}), NOW)).toBe('event');
  });

  it('an unmetered tier is available — never full, never filling', () => {
    const e = ev({ ticketTiers: [{ id: 'free', kind: 'free', price: 0, name: { en: 'Free', hi: '', bn: '' } }] });
    expect(eventAvailability(e, NOW)).toBe('available');
  });

  it('a metered tier fully sold reads full; ≥75% sold reads filling', () => {
    const tier = { id: 'spl', kind: 'paid', price: 100, capacity: 100, name: { en: 'Special', hi: '', bn: '' } };
    expect(
      eventAvailability(ev({ ticketTiers: [tier], tierCaps: { spl: 100 }, tierSold: { spl: 100 } }), NOW)
    ).toBe('full');
    expect(
      eventAvailability(
        ev({ ticketTiers: [tier], tierCaps: { spl: 100 }, tierSold: { spl: Math.round(FILLING_SHARE * 100) } }),
        NOW
      )
    ).toBe('filling');
    expect(
      eventAvailability(ev({ ticketTiers: [tier], tierCaps: { spl: 100 }, tierSold: { spl: 10 } }), NOW)
    ).toBe('available');
  });

  it('darshan slots count toward the same honest measure', () => {
    const slot = { id: 's1', capacity: 10, label: { en: 'Morning', hi: '', bn: '' } };
    expect(eventAvailability(ev({ darshanSlots: [slot], slotBooked: { s1: 10 } }), NOW)).toBe('full');
    expect(eventAvailability(ev({ darshanSlots: [slot], slotBooked: { s1: 2 } }), NOW)).toBe('available');
  });

  it('a future release moment reads not-released', () => {
    const tier = { id: 'spl', kind: 'paid', price: 100, name: { en: 'Special', hi: '', bn: '' } };
    const e = ev({ ticketTiers: [tier], ticketReleaseAtMs: NOW + 86400000 });
    expect(eventAvailability(e, NOW)).toBe('not-released');
  });
});

describe('availabilityByDay + monthGrid', () => {
  it('marks covered days and skips cancelled festivals', () => {
    const tier = { id: 'spl', kind: 'paid', price: 100, capacity: 10, name: { en: 'S', hi: '', bn: '' } };
    const byDay = availabilityByDay(
      [
        ev({ ticketTiers: [tier], tierCaps: { spl: 10 }, tierSold: { spl: 10 } }),
        ev({ dateISO: '2026-12-11', endDateISO: '2026-12-11', festivalCancelled: true }),
      ] as never[],
      NOW
    );
    expect(byDay.get('2026-12-10')).toBe('full');
    expect(byDay.has('2026-12-11')).toBe(false);
  });

  it('builds a Monday-first grid with padding', () => {
    const weeks = monthGrid(2026, 12, new Map());
    expect(weeks[0].length).toBe(7);
    // 1 Dec 2026 is a Tuesday → one leading pad cell.
    expect(weeks[0][0].iso).toBeNull();
    expect(weeks[0][1].iso).toBe('2026-12-01');
    const all = weeks.flat();
    expect(all.filter((c) => c.iso).length).toBe(31);
  });
});
