/**
 * Wave 2 (W2.2) — the party-first devotee statement.
 * Pins the honesty rules: cancelled and practice rows never count;
 * expenses never count as giving; commitments are stated, not netted.
 */
import { shapeDevoteeStatement, buildStatementText } from '../devoteeStatement';

const txs = [
  { type: 'Income', amount: 1100, date: '2026-01-15', taxReceiptNumber: 'SB-80G-2026-0001' },
  { type: 'Income', amount: 500, date: '2025-06-01', referenceNo: 'SB-CHANDA-2025-0009' },
  { type: 'Income', amount: 9999, date: '2026-02-01', cancelledAt: 1735689600000 },
  { type: 'Income', amount: 777, date: '2026-03-01', isPractice: true },
  { type: 'Expense', amount: 400, date: '2026-01-20' },
  { type: 'Income', amount: 250, date: '2026-04-05' },
];

describe('shapeDevoteeStatement', () => {
  it('counts only live income; cancelled, practice and expense rows excluded', () => {
    const st = shapeDevoteeStatement(txs, [], 2026);
    expect(st.totalGiven).toBe(1850);
    expect(st.givenThisYear).toBe(1350);
    expect(st.giftCount).toBe(3);
    expect(st.receiptsIssued).toBe(2);
    expect(st.lastGiftDate).toBe('2026-04-05');
  });

  it('active commitments are listed as stated, never netted against giving', () => {
    const st = shapeDevoteeStatement(
      txs,
      [
        { status: 'Active', amount: 501, frequency: 'Monthly' },
        { status: 'Paused', amount: 100, frequency: 'Monthly' },
        { status: 'Active', amount: 11000, frequency: 'Annually' },
      ],
      2026
    );
    expect(st.activeCommitments).toEqual([
      { amount: 501, interval: 'Monthly' },
      { amount: 11000, interval: 'Annually' },
    ]);
    expect(st.totalGiven).toBe(1850);
  });

  it('an empty ledger shapes to honest zeros', () => {
    const st = shapeDevoteeStatement([], [], 2026);
    expect(st).toEqual({
      totalGiven: 0,
      givenThisYear: 0,
      giftCount: 0,
      receiptsIssued: 0,
      lastGiftDate: null,
      activeCommitments: [],
    });
  });
});

describe('buildStatementText', () => {
  it('renders the same numbers the page shows, one line per entry', () => {
    const st = shapeDevoteeStatement(txs, [], 2026);
    const text = buildStatementText({
      devoteeName: 'Anita Devi',
      orgName: 'Sri Mandir',
      statement: st,
      entries: [
        { date: '2026-04-05', label: 'General Chanda', amount: 250, receiptNo: null },
        { date: '2026-01-15', label: 'Annadanam', amount: 1100, receiptNo: 'SB-80G-2026-0001' },
      ],
      formatAmount: (n) => `₹${n}`,
      lines: {
        title: 'Donation statement',
        totalGiven: 'Total given',
        givenThisYear: 'Given this year',
        receiptsIssued: 'Receipts issued',
        lastGift: 'Last gift',
        commitments: 'Recurring commitment',
        perMonth: '/ month',
        perQuarter: '/ quarter',
        perYear: '/ year',
      },
    });
    expect(text).toContain('Total given: ₹1850');
    expect(text).toContain('Receipts issued: 2 / 3');
    expect(text).toContain('2026-01-15 · Annadanam · ₹1100 · SB-80G-2026-0001');
    expect(text).not.toContain('9999');
  });
});
