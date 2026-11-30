/**
 * localDate.test.ts — Audit Batch 1 pins.
 * =====================================================================
 * The treasury desk took its voucher day from
 * `new Date().toISOString().slice(0, 10)` — the UTC day. In Dhaka
 * (+06) at 04:15 on 29 Nov, UTC is still 28 Nov: the form defaulted
 * to yesterday and the future-date guard rejected the true today.
 * These pins hold the replacement law: the day is the LOCAL
 * calendar day, computed from the Date's own timezone fields, so
 * the same instant yields the same answer on any machine.
 */

import {
  isAfterLocalToday,
  localYmd,
  localYmdDaysAgo,
  localYmdDaysAhead,
  todayLocalYmd,
} from '../localDate';

describe('localYmd — the day is the local calendar day', () => {
  it('formats with zero padding', () => {
    expect(localYmd(new Date(2026, 0, 5, 12, 0))).toBe('2026-01-05');
    expect(localYmd(new Date(2026, 10, 29, 12, 0))).toBe('2026-11-29');
  });

  it('uses the local day even when the UTC day differs', () => {
    // 00:30 local on 29 Nov: in any timezone ahead of UTC the UTC
    // instant is still 28 Nov — toISOString would say the 28th.
    const earlyMorning = new Date(2026, 10, 29, 0, 30);
    expect(localYmd(earlyMorning)).toBe('2026-11-29');
    // 23:30 local on 28 Nov: behind-UTC timezones are already on
    // the 29th in UTC — toISOString would say the 29th.
    const lateNight = new Date(2026, 10, 28, 23, 30);
    expect(localYmd(lateNight)).toBe('2026-11-28');
  });

  it('todayLocalYmd matches localYmd of the same instant', () => {
    const now = new Date(2026, 10, 29, 4, 15);
    expect(todayLocalYmd(now)).toBe(localYmd(now));
  });
});

describe('relative days — seed and voucher days move with today', () => {
  const now = new Date(2026, 10, 29, 4, 15); // 29 Nov 2026, local

  it('days ago walks back over month boundaries', () => {
    expect(localYmdDaysAgo(0, now)).toBe('2026-11-29');
    expect(localYmdDaysAgo(1, now)).toBe('2026-11-28');
    expect(localYmdDaysAgo(29, now)).toBe('2026-10-31');
  });

  it('days ahead walks forward over month boundaries', () => {
    expect(localYmdDaysAhead(0, now)).toBe('2026-11-29');
    expect(localYmdDaysAhead(2, now)).toBe('2026-12-01');
    expect(localYmdDaysAhead(36, now)).toBe('2027-01-04');
  });
});

describe('isAfterLocalToday — the future-date guard, on local days', () => {
  const now = new Date(2026, 10, 29, 4, 15);

  it('today and yesterday are never "future"', () => {
    expect(isAfterLocalToday('2026-11-29', now)).toBe(false);
    expect(isAfterLocalToday('2026-11-28', now)).toBe(false);
  });

  it('tomorrow is future; ISO timestamps compare by their YMD prefix', () => {
    expect(isAfterLocalToday('2026-11-30', now)).toBe(true);
    expect(isAfterLocalToday('2026-11-29T22:15:00.000Z', now)).toBe(false);
    expect(isAfterLocalToday('2026-11-30T00:00:00.000Z', now)).toBe(true);
  });

  it('empty input is not future', () => {
    expect(isAfterLocalToday('', now)).toBe(false);
    expect(isAfterLocalToday(null, now)).toBe(false);
    expect(isAfterLocalToday(undefined, now)).toBe(false);
  });
});
