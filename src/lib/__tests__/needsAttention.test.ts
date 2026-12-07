/**
 * Wave 1 — the Needs Attention queue computation.
 * Pins the honesty rules: unknown approval counts are omitted (never
 * shown as 0 or a number), only count > 0 items appear, low stock needs
 * a real reorder level, and cancelled bookings never count as pending
 * payments.
 */
import { computeAttentionItems, countLowStock, attentionTotal } from '../needsAttention';

const base = {
  pendingApprovals: null as number | null,
  canDecideApprovals: false,
  bookings: [] as Array<{ status?: string; paymentStatus?: string }>,
  treasury: [] as Array<any>,
  inventory: [] as Array<{ currentStock: number; minReorderLevel: number }>,
};

describe('computeAttentionItems', () => {
  it('empty inputs → empty queue (the all-clear state)', () => {
    expect(computeAttentionItems(base)).toEqual([]);
    expect(attentionTotal([])).toBe(0);
  });

  it('approvals appear only when known AND decidable AND > 0', () => {
    expect(
      computeAttentionItems({ ...base, pendingApprovals: 3, canDecideApprovals: true })
    ).toEqual([{ id: 'approvals', count: 3, deskId: 'treasury' }]);
    // Unknown count → omitted, not zero.
    expect(
      computeAttentionItems({ ...base, pendingApprovals: null, canDecideApprovals: true })
    ).toEqual([]);
    // A priest/accountant never sees the decider queue.
    expect(
      computeAttentionItems({ ...base, pendingApprovals: 3, canDecideApprovals: false })
    ).toEqual([]);
    expect(
      computeAttentionItems({ ...base, pendingApprovals: 0, canDecideApprovals: true })
    ).toEqual([]);
  });

  it('standby bookings and pending payments counted separately; cancelled excluded', () => {
    const items = computeAttentionItems({
      ...base,
      bookings: [
        { status: 'Standby', paymentStatus: 'Paid' },
        { status: 'Standby', paymentStatus: 'Pending' },
        { status: 'Confirmed', paymentStatus: 'Pending' },
        { status: 'Cancelled', paymentStatus: 'Pending' },
        { status: 'Confirmed', paymentStatus: 'Paid' },
      ],
    });
    expect(items).toEqual([
      { id: 'standbyBookings', count: 2, deskId: 'poojaBooking' },
      { id: 'pendingPayments', count: 2, deskId: 'poojaBooking' },
    ]);
    expect(attentionTotal(items)).toBe(4);
  });

  it('80G receipts pending uses the shared is80GPending eligibility rule', () => {
    const items = computeAttentionItems({
      ...base,
      treasury: [
        { type: 'Income', is80GEligible: true, taxReceiptIssued: false },
        { type: 'Income', is80GEligible: true, taxReceiptIssued: true },
        { type: 'Income', is80GEligible: false },
        { type: 'Expense', is80GEligible: true },
        { type: 'Income', is80GEligible: true, taxReceiptNumber: '80G/2026/114' },
      ],
    });
    expect(items).toEqual([{ id: 'receipts80g', count: 1, deskId: 'taxReceipts' }]);
  });

  it('low stock counts items at or below a real reorder level only', () => {
    expect(
      countLowStock([
        { currentStock: 2, minReorderLevel: 5 },
        { currentStock: 5, minReorderLevel: 5 },
        { currentStock: 9, minReorderLevel: 5 },
        { currentStock: 0, minReorderLevel: 0 },
      ])
    ).toBe(2);
    const items = computeAttentionItems({
      ...base,
      inventory: [{ currentStock: 1, minReorderLevel: 4 }],
    });
    expect(items).toEqual([{ id: 'lowStock', count: 1, deskId: 'inventory' }]);
  });
});
