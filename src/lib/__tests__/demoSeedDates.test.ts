/**
 * demoSeedDates.test.ts — Audit Batch 1 pins.
 * =====================================================================
 * The Purohit portal's seed gigs carried hard-coded 2026 dates; the
 * calendar passed them and the demo offered work in the past, plus
 * an "ACTIVE" contract that had already ended. The law now: seed
 * windows are generated relative to today, contract status is
 * derived from the window, and stored seed rows that slip stale are
 * re-dated — while anything the user has acted on stays untouched.
 */

import {
  buildSeedContractWindow,
  buildSeedGigDates,
  refreshSeedContractWindows,
  refreshSeedGigDates,
} from '../demoSeedDates';
import { localYmd } from '../localDate';

const NOW = new Date(2026, 10, 29, 10, 0); // 29 Nov 2026, local

describe('buildSeedGigDates — always near-future, authored spacing', () => {
  it('produces +6/+13/+19/+36 days from today', () => {
    expect(buildSeedGigDates(NOW)).toEqual([
      '2026-12-05',
      '2026-12-12',
      '2026-12-18',
      '2027-01-04',
    ]);
  });

  it('never produces a past date, whatever "today" is', () => {
    for (const probe of [new Date(2026, 0, 1), new Date(2027, 6, 15), NOW]) {
      const dates = buildSeedGigDates(probe);
      const today = localYmd(probe);
      expect(dates.every((d) => d > today)).toBe(true);
      expect(dates).toEqual([...dates].sort());
    }
  });
});

describe('refreshSeedGigDates — stored seeds re-date, history stays', () => {
  const base = { title: 'Katha', status: 'OPEN' };

  it('re-dates an OPEN seed gig whose date has passed', () => {
    const gigs = [{ ...base, id: 'gig-01', date: '2026-10-05' }];
    expect(refreshSeedGigDates(gigs, NOW)[0].date).toBe('2026-12-05');
  });

  it('leaves an OPEN seed gig that is still upcoming', () => {
    const gigs = [{ ...base, id: 'gig-02', date: '2026-12-20' }];
    expect(refreshSeedGigDates(gigs, NOW)[0].date).toBe('2026-12-20');
  });

  it('never resurrects an accepted gig — its past date is history', () => {
    const gigs = [{ ...base, id: 'gig-01', date: '2026-10-05', status: 'ACCEPTED' }];
    expect(refreshSeedGigDates(gigs, NOW)[0].date).toBe('2026-10-05');
  });

  it('never touches user-created gigs', () => {
    const gigs = [{ ...base, id: 'gig-user-9', date: '2026-10-05' }];
    expect(refreshSeedGigDates(gigs, NOW)[0].date).toBe('2026-10-05');
  });
});

describe('seed contracts — status is derived from the window', () => {
  it('ct-01 is ACTIVE with today inside its window', () => {
    const w = buildSeedContractWindow('ct-01', NOW)!;
    expect(w.status).toBe('ACTIVE');
    expect(w.startDate < '2026-11-29').toBe(true);
    expect(w.endDate > '2026-11-29').toBe(true);
  });

  it('ct-02 is UPCOMING with a future start', () => {
    const w = buildSeedContractWindow('ct-02', NOW)!;
    expect(w.status).toBe('UPCOMING');
    expect(w.startDate > '2026-11-29').toBe(true);
    expect(w.endDate > w.startDate).toBe(true);
  });

  it('unknown ids have no seed window', () => {
    expect(buildSeedContractWindow('ct-user-1', NOW)).toBeNull();
  });

  it('repairs the audited contradiction: ACTIVE but already ended', () => {
    const contracts = [
      { id: 'ct-01', startDate: '2026-07-15', endDate: '2026-10-15', status: 'ACTIVE' },
    ];
    const fixed = refreshSeedContractWindows(contracts, NOW)[0];
    expect(fixed.status).toBe('ACTIVE');
    expect(fixed.endDate > '2026-11-29').toBe(true);
  });

  it('repairs an UPCOMING contract whose window has already begun', () => {
    const contracts = [
      { id: 'ct-02', startDate: '2026-11-01', endDate: '2027-04-30', status: 'UPCOMING' },
    ];
    const fixed = refreshSeedContractWindows(contracts, NOW)[0];
    expect(fixed.startDate > '2026-11-29').toBe(true);
    expect(fixed.status).toBe('UPCOMING');
  });

  it('leaves consistent and terminal contracts untouched', () => {
    const ok = { id: 'ct-01', startDate: '2026-09-12', endDate: '2026-12-14', status: 'ACTIVE' };
    expect(refreshSeedContractWindows([ok], NOW)[0]).toBe(ok);
    const done = { id: 'ct-01', startDate: '2026-07-15', endDate: '2026-10-15', status: 'COMPLETED' };
    expect(refreshSeedContractWindows([done], NOW)[0]).toBe(done);
  });
});
