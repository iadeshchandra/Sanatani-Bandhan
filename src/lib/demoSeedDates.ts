/**
 * demoSeedDates.ts — demo marketplace seeds that never go stale
 * (Audit Batch 1).
 * =====================================================================
 * The Purohit portal's seed gigs hard-coded calendar dates
 * (2026-10-05 … 2026-11-04). The day the calendar passed them, the
 * demo began offering "open" work in the past — and an "ACTIVE"
 * contract that had already ended. Demo seeds must be RELATIVE:
 * generated from "today" at seed time, with the same spacing the
 * authored set had, so the marketplace always shows live-looking
 * near-future work whenever a visitor opens it.
 *
 * Stored copies are the second half of the trap: the portal persists
 * its gigs/contracts to localStorage, so a visitor's device keeps the
 * OLD absolute dates forever. The refresh helpers re-date stored
 * SEED rows (known ids) whose window has slipped into the past —
 * without touching rows the user has acted on (an accepted gig is
 * history and stays history).
 */

import { localYmd, localYmdDaysAgo, localYmdDaysAhead } from './localDate';

/** Seed gig ids, in portal order (PurohitPortalUnified SEED_GIGS). */
export const SEED_GIG_IDS = ['gig-01', 'gig-02', 'gig-03', 'gig-04'] as const;

/** Days-from-today for each seed gig — the authored spacing
 *  (Oct 5 / 12 / 18, Nov 4 against a late-September authoring day). */
export const SEED_GIG_DAY_OFFSETS: Record<string, number> = {
  'gig-01': 6,
  'gig-02': 13,
  'gig-03': 19,
  'gig-04': 36,
};

/** The four seed-gig dates for a given "today". */
export function buildSeedGigDates(now: Date = new Date()): string[] {
  return SEED_GIG_IDS.map((id) => localYmdDaysAhead(SEED_GIG_DAY_OFFSETS[id], now));
}

interface DatableGig {
  id: string;
  date: string;
  status: string;
}

/**
 * Re-date stored seed gigs that are still OPEN but whose date has
 * passed. Accepted / completed / user-created rows are returned
 * untouched — only untouched seed offers move, and they move to the
 * same relative offset a fresh seed would use.
 */
export function refreshSeedGigDates<T extends DatableGig>(
  gigs: readonly T[],
  now: Date = new Date()
): T[] {
  const today = localYmd(now);
  return gigs.map((gig) => {
    const offset = SEED_GIG_DAY_OFFSETS[gig.id];
    if (offset === undefined) return gig;
    if (gig.status !== 'OPEN') return gig;
    if (!gig.date || gig.date.slice(0, 10) >= today) return gig;
    return { ...gig, date: localYmdDaysAhead(offset, now) };
  });
}

export interface SeedContractWindow {
  startDate: string;
  endDate: string;
  status: 'ACTIVE' | 'UPCOMING';
}

/**
 * The two seed contracts' windows for a given "today", with the
 * status the window implies: ct-01 is a 3-month engagement already
 * running (started ~11 weeks ago, ~2 weeks left); ct-02 is a
 * 6-month engagement starting in a few days. The authored set had
 * ct-01 "ACTIVE" with an end date already past — a contradiction
 * this builder cannot produce, because the status is DERIVED from
 * the window.
 */
export function buildSeedContractWindow(
  contractId: string,
  now: Date = new Date()
): SeedContractWindow | null {
  const today = localYmd(now);
  if (contractId === 'ct-01') {
    const startDate = localYmdDaysAgo(77, now);
    const endDate = localYmdDaysAhead(15, now);
    return { startDate, endDate, status: 'ACTIVE' };
  }
  if (contractId === 'ct-02') {
    const startDate = localYmdDaysAhead(3, now);
    const endDate = localYmdDaysAhead(184, now);
    return { startDate, endDate, status: startDate > today ? 'UPCOMING' : 'ACTIVE' };
  }
  return null;
}

interface DatableContract {
  id: string;
  startDate: string;
  endDate: string;
  status: string;
}

/**
 * Re-window stored seed contracts whose dates have slipped out of
 * agreement with their status (an "ACTIVE" contract that already
 * ended, an "UPCOMING" one whose window has begun). Contracts in a
 * terminal state (COMPLETED / CANCELLED / EXPIRED) are history and
 * stay untouched, as are user-created contracts.
 */
export function refreshSeedContractWindows<T extends DatableContract>(
  contracts: readonly T[],
  now: Date = new Date()
): T[] {
  const today = localYmd(now);
  return contracts.map((contract) => {
    const window = buildSeedContractWindow(contract.id, now);
    if (!window) return contract;
    if (
      contract.status === 'COMPLETED' ||
      contract.status === 'CANCELLED' ||
      contract.status === 'EXPIRED'
    ) {
      return contract;
    }
    const stale =
      contract.endDate.slice(0, 10) < today ||
      (contract.status === 'UPCOMING' && contract.startDate.slice(0, 10) <= today) ||
      (contract.status === 'ACTIVE' && contract.startDate.slice(0, 10) > today);
    if (!stale) return contract;
    return { ...contract, ...window };
  });
}
