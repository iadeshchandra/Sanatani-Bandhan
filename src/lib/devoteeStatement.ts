/**
 * devoteeStatement.ts — Best-Systems Wave 2, W2.2 (Khatabook):
 * the party-first devotee statement (pure logic, no React, no Firebase).
 * ============================================================================
 * One devotee, one page: what they have given, what stands committed,
 * and the full statement behind both — shaped here so the DevoteeGrid
 * detail, the share text and the tests all read the same numbers.
 *
 * HONESTY RULES:
 *  - Only LIVE treasury rows count (cancelled entries are excluded —
 *    lib/txCancellation; practice rows never count, as everywhere).
 *  - "Given" is the sum of the devotee's Income rows in the ledger.
 *    There is no separate pledge ledger for individuals, so no
 *    "outstanding pledge" figure is shown: recurring commitments are
 *    the devotee's ACTIVE seva subscriptions, stated as what they are
 *    (an amount per period), never netted against giving.
 *  - Receipts issued counts rows that carry a receipt number
 *    (lib/receiptCoverage receiptNumberFor) — the same definition the
 *    coverage law uses.
 */

import { isTxCancelled } from './txCancellation';
import { receiptNumberFor } from './receiptCoverage';

export interface StatementTxLike {
  type?: string;
  amount?: number | null;
  date?: string | null;
  isPractice?: boolean | null;
  cancelledAt?: number | null;
  taxReceiptNumber?: string | null;
  referenceNo?: string | null;
  is80GEligible?: boolean | null;
}

export interface StatementSubscriptionLike {
  status?: string | null;
  amount?: number | null;
  frequency?: string | null;
  devoteeId?: string | null;
}

export interface DevoteeStatement {
  /** Sum of live Income rows, all time. */
  totalGiven: number;
  /** Sum of live Income rows dated in `year`. */
  givenThisYear: number;
  /** Number of live Income rows. */
  giftCount: number;
  /** Live Income rows carrying a receipt number. */
  receiptsIssued: number;
  /** ISO date (yyyy-mm-dd) of the most recent live gift, or null. */
  lastGiftDate: string | null;
  /** Active recurring commitments (stated, never netted). */
  activeCommitments: Array<{ amount: number; interval: string }>;
}

export function shapeDevoteeStatement(
  txs: readonly StatementTxLike[],
  subscriptions: readonly StatementSubscriptionLike[],
  year: number
): DevoteeStatement {
  let totalGiven = 0;
  let givenThisYear = 0;
  let giftCount = 0;
  let receiptsIssued = 0;
  let lastGiftDate: string | null = null;

  for (const tx of txs) {
    if (tx.type !== 'Income') continue;
    if (tx.isPractice === true) continue;
    if (isTxCancelled(tx)) continue;
    const amount = typeof tx.amount === 'number' && Number.isFinite(tx.amount) ? tx.amount : 0;
    totalGiven += amount;
    giftCount += 1;
    if (receiptNumberFor(tx)) receiptsIssued += 1;
    const day = (tx.date || '').slice(0, 10);
    if (day) {
      if (!lastGiftDate || day > lastGiftDate) lastGiftDate = day;
      if (day.slice(0, 4) === String(year)) givenThisYear += amount;
    }
  }

  const activeCommitments = subscriptions
    .filter((s) => (s.status || '') === 'Active')
    .map((s) => ({
      amount: typeof s.amount === 'number' && Number.isFinite(s.amount) ? s.amount : 0,
      interval: (s.frequency || '').trim(),
    }))
    .filter((s) => s.amount > 0);

  return { totalGiven, givenThisYear, giftCount, receiptsIssued, lastGiftDate, activeCommitments };
}

export interface StatementEntryLine {
  date: string;
  label: string;
  amount: number;
  receiptNo: string | null;
}

/**
 * The plain-text statement a human sends (system share sheet). Lines
 * come from the caller's already-shaped entries; this builder owns
 * only the format, so the shared text can never drift from the page.
 */
export function buildStatementText(input: {
  devoteeName: string;
  orgName: string;
  statement: DevoteeStatement;
  entries: readonly StatementEntryLine[];
  formatAmount: (n: number) => string;
  lines: {
    title: string;
    totalGiven: string;
    givenThisYear: string;
    receiptsIssued: string;
    lastGift: string;
    commitments: string;
    perMonth: string;
    perQuarter: string;
    perYear: string;
  };
}): string {
  const { statement: st, formatAmount: fmt, lines } = input;
  const out: string[] = [
    `${input.orgName} — ${lines.title}`,
    input.devoteeName,
    `${lines.totalGiven}: ${fmt(st.totalGiven)}`,
    `${lines.givenThisYear}: ${fmt(st.givenThisYear)}`,
    `${lines.receiptsIssued}: ${st.receiptsIssued} / ${st.giftCount}`,
  ];
  if (st.lastGiftDate) out.push(`${lines.lastGift}: ${st.lastGiftDate}`);
  for (const c of st.activeCommitments) {
    const per =
      c.interval === 'Annually'
        ? lines.perYear
        : c.interval === 'Quarterly'
          ? lines.perQuarter
          : c.interval === 'Monthly'
            ? lines.perMonth
            : '';
    out.push(`${lines.commitments}: ${fmt(c.amount)}${per ? ` ${per}` : ''}`);
  }
  out.push('');
  for (const e of input.entries) {
    out.push(
      `${e.date} · ${e.label} · ${fmt(e.amount)}${e.receiptNo ? ` · ${e.receiptNo}` : ''}`
    );
  }
  return out.join('\n');
}
