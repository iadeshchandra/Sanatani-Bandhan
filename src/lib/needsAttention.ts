/**
 * needsAttention — the ONE honest computation behind the Organisation
 * home's "Needs your attention" queue (Wave 1, Zoho pattern).
 *
 * Every item is counted on-device from data the app already holds:
 *   - approvals: the maker–checker queue count, passed in by the caller
 *     (it comes from a Firestore read — `usePendingApprovalsCount`).
 *     `null` means UNKNOWN (signed out / demo / read failed) and the
 *     item is omitted entirely — an unknown count is never shown as 0
 *     and never shown as a number.
 *   - standbyBookings / pendingPayments: the bookings list.
 *   - receipts80g: treasury entries whose 80G receipt is still pending
 *     (`is80GPending`, the same predicate the Treasury desk uses).
 *   - lowStock: stores items at or below their reorder level.
 *
 * Deliberately ABSENT: "unreconciled entries". The data model carries
 * no reconciled flag, and `auditVerified` has no earning path (no audit
 * action ever sets it), so any count here would be fabricated. The item
 * joins this list only when a real reconciliation feature exists.
 *
 * Pure and synchronous — unit-tested in __tests__/needsAttention.test.ts.
 */
import { is80GPending } from './treasuryDisplay';

export type AttentionItemId =
  | 'approvals'
  | 'standbyBookings'
  | 'pendingPayments'
  | 'receipts80g'
  | 'lowStock';

export interface AttentionItem {
  id: AttentionItemId;
  count: number;
  /** Desk the item drills into (MODULE_CATALOG id). */
  deskId: string;
}

export interface AttentionInputs {
  /** Maker–checker queue depth; null = unknown (item omitted). */
  pendingApprovals: number | null;
  /** Whether this viewer may decide approvals at all (Trustee/SuperAdmin). */
  canDecideApprovals: boolean;
  bookings: Array<{ status?: string; paymentStatus?: string }>;
  treasury: Array<Parameters<typeof is80GPending>[0]>;
  inventory: Array<{ currentStock: number; minReorderLevel: number }>;
}

/** Stores items at or below their reorder level — the low-stock truth. */
export function countLowStock(
  inventory: Array<{ currentStock: number; minReorderLevel: number }>
): number {
  return inventory.filter(
    (i) =>
      typeof i.currentStock === 'number' &&
      typeof i.minReorderLevel === 'number' &&
      i.minReorderLevel > 0 &&
      i.currentStock <= i.minReorderLevel
  ).length;
}

/**
 * The queue, in decision order. Only items with count > 0 are returned —
 * an empty result is the caller's "all clear" state.
 */
export function computeAttentionItems(input: AttentionInputs): AttentionItem[] {
  const items: AttentionItem[] = [];

  if (input.canDecideApprovals && input.pendingApprovals !== null && input.pendingApprovals > 0) {
    items.push({ id: 'approvals', count: input.pendingApprovals, deskId: 'treasury' });
  }

  const standby = input.bookings.filter((b) => b.status === 'Standby').length;
  if (standby > 0) items.push({ id: 'standbyBookings', count: standby, deskId: 'poojaBooking' });

  const pendingPay = input.bookings.filter(
    (b) => b.paymentStatus === 'Pending' && b.status !== 'Cancelled'
  ).length;
  if (pendingPay > 0) items.push({ id: 'pendingPayments', count: pendingPay, deskId: 'poojaBooking' });

  const receipts = input.treasury.filter((tx) => is80GPending(tx)).length;
  if (receipts > 0) items.push({ id: 'receipts80g', count: receipts, deskId: 'taxReceipts' });

  const lowStock = countLowStock(input.inventory);
  if (lowStock > 0) items.push({ id: 'lowStock', count: lowStock, deskId: 'inventory' });

  return items;
}

/** Total open items across the queue (the section header count). */
export function attentionTotal(items: AttentionItem[]): number {
  return items.reduce((s, i) => s + i.count, 0);
}
