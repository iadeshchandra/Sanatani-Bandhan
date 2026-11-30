/**
 * localDate.ts — LOCAL calendar-day helpers (Audit Batch 1).
 * =====================================================================
 * The one law: a date the user picks, and the day an entry belongs
 * to, are LOCAL calendar days — never UTC days. The treasury desk
 * initialised its voucher date (and its future-date guard) from
 * `new Date().toISOString().slice(0, 10)`, which is the UTC day: for
 * this app's users (UTC+5:30 / +6) the form defaulted to YESTERDAY
 * from local midnight until ~06:00, and picking the true local today
 * was rejected as "in the future" — a voucher the user believed was
 * dated the 29th was recorded under the 28th.
 *
 * Records store the day as a bare `YYYY-MM-DD` string; every "today"
 * aggregate compares `(tx.date || '').slice(0, 10)` against the local
 * day produced here, so seeds, vouchers and aggregates all attribute
 * the same day to the same entry.
 */

const DAY_MS = 86400000;

/** Local `YYYY-MM-DD` for a Date (its own timezone's calendar day). */
export function localYmd(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Today's local `YYYY-MM-DD`. */
export function todayLocalYmd(now: Date = new Date()): string {
  return localYmd(now);
}

/** Local `YYYY-MM-DD` for the day `n` days before `now` (n ≥ 0). */
export function localYmdDaysAgo(n: number, now: Date = new Date()): string {
  return localYmd(new Date(now.getTime() - n * DAY_MS));
}

/** Local `YYYY-MM-DD` for the day `n` days after `now` (n ≥ 0). */
export function localYmdDaysAhead(n: number, now: Date = new Date()): string {
  return localYmd(new Date(now.getTime() + n * DAY_MS));
}

/**
 * True when a bare `YYYY-MM-DD` (or an ISO timestamp, whose first 10
 * chars are compared) falls after the local today of `now`. Mirrors
 * the ledger's day attribution: string compare over the YMD prefix.
 */
export function isAfterLocalToday(
  ymdOrIso: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!ymdOrIso) return false;
  return ymdOrIso.slice(0, 10) > todayLocalYmd(now);
}
