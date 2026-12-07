/**
 * lib/familyBook.ts — WAVE 3 (W3.8): balances-first family expense book.
 * =====================================================================
 * The Splitwise pattern, honestly scoped: a family records shared
 * expenses on THIS device (the solo store — private by construction,
 * no cross-user reads, no new collection), and the book opens on the
 * netted truth: who owes whom, and the fewest settlements that clear
 * every balance (the classic greedy largest-debtor ↔ largest-creditor
 * matching, which is optimal for this netting problem).
 *
 * Family money only: no lending, no interest, no credit — an expense
 * is something already spent together; a settlement is the family
 * squaring up. All money is integer paise; shares split the total
 * exactly (the remainder is dealt one paise at a time in split order,
 * deterministically, so the book always balances to zero).
 */

export interface FamilyMember {
  id: string;
  name: string;
}

export interface FamilyExpense {
  id: string;
  /** What the money was for. */
  title: string;
  /** Total spent, integer paise (> 0). */
  amountPaise: number;
  /** Member id who paid. */
  paidBy: string;
  /** Member ids the expense is shared between (includes paidBy usually). */
  splitAmong: string[];
  /** Local ISO date (YYYY-MM-DD). */
  dateISO: string;
  /** 'expense' = shared spending; 'settlement' = a settle-up payment
   *  (paidBy paid splitAmong[0] directly; clears a debt). */
  kind: 'expense' | 'settlement';
  createdAt: number;
}

/** Split `amountPaise` equally among `memberIds`, exactly: the first
 *  `amount % n` members (in the given order) carry one extra paise. */
export function splitShares(amountPaise: number, memberIds: readonly string[]): Map<string, number> {
  const shares = new Map<string, number>();
  const n = memberIds.length;
  if (n === 0 || amountPaise <= 0) return shares;
  const base = Math.floor(amountPaise / n);
  const remainder = amountPaise - base * n;
  memberIds.forEach((id, i) => {
    shares.set(id, base + (i < remainder ? 1 : 0));
  });
  return shares;
}

/** Net balance per member: positive = the family owes them (they paid
 *  more than their share); negative = they owe the family. The sum of
 *  all balances is always exactly 0. Settlements count as the payer
 *  covering the receiver's share in full. */
export function computeBalances(
  members: readonly FamilyMember[],
  expenses: readonly FamilyExpense[],
): Map<string, number> {
  const balances = new Map<string, number>();
  for (const m of members) balances.set(m.id, 0);
  const add = (id: string, delta: number) => {
    if (balances.has(id)) balances.set(id, (balances.get(id) ?? 0) + delta);
  };
  for (const e of expenses) {
    if (e.amountPaise <= 0) continue;
    add(e.paidBy, e.amountPaise);
    if (e.kind === 'settlement') {
      const to = e.splitAmong[0];
      if (to) add(to, -e.amountPaise);
    } else {
      for (const [id, share] of splitShares(e.amountPaise, e.splitAmong)) {
        add(id, -share);
      }
    }
  }
  return balances;
}

export interface Settlement {
  fromId: string;
  toId: string;
  amountPaise: number;
}

/** The fewest settlements that zero every balance: repeatedly match
 *  the largest debtor with the largest creditor. Ties break by member
 *  order so the result is deterministic for the same book. */
export function simplifyDebts(
  members: readonly FamilyMember[],
  balances: ReadonlyMap<string, number>,
): Settlement[] {
  const order = new Map(members.map((m, i) => [m.id, i]));
  const work = new Map<string, number>();
  for (const [id, v] of balances) if (v !== 0) work.set(id, v);
  const out: Settlement[] = [];
  for (;;) {
    let debtor: string | null = null;
    let creditor: string | null = null;
    for (const [id, v] of work) {
      if (v < 0 && (debtor === null || v < (work.get(debtor) ?? 0) || (v === work.get(debtor) && (order.get(id) ?? 0) < (order.get(debtor) ?? 0)))) debtor = id;
      if (v > 0 && (creditor === null || v > (work.get(creditor) ?? 0) || (v === work.get(creditor) && (order.get(id) ?? 0) < (order.get(creditor) ?? 0)))) creditor = id;
    }
    if (debtor === null || creditor === null) break;
    const amount = Math.min(-(work.get(debtor) ?? 0), work.get(creditor) ?? 0);
    if (amount <= 0) break;
    out.push({ fromId: debtor, toId: creditor, amountPaise: amount });
    work.set(debtor, (work.get(debtor) ?? 0) + amount);
    work.set(creditor, (work.get(creditor) ?? 0) - amount);
    if (work.get(debtor) === 0) work.delete(debtor);
    if (work.get(creditor) === 0) work.delete(creditor);
  }
  return out;
}

/** Build the settlement expense that records a suggested settle-up. */
export function settlementExpense(
  s: Settlement,
  dateISO: string,
  now: number,
  id: string,
): FamilyExpense {
  return {
    id,
    title: 'Settle up',
    amountPaise: s.amountPaise,
    paidBy: s.fromId,
    splitAmong: [s.toId],
    dateISO,
    kind: 'settlement',
    createdAt: now,
  };
}
