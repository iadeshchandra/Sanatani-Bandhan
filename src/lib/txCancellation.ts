/**
 * txCancellation.ts — Best-Systems Wave 2, W2.1 (GullySystem):
 * cancel-with-reason, never delete (pure logic, no React, no Firebase).
 * ============================================================================
 * The receipt series law (utils/receiptNumbers + lib/receiptCoverage)
 * keeps every issued number accounted for. Deleting a wrong entry
 * would silently free its number and break that law, so a wrong
 * ledger entry is CANCELLED instead: the row stays, struck through,
 * with the reason, the canceller and the moment recorded — and every
 * total excludes it. (Bahi-Khata compensating rows remain the tool
 * for reversing a *correct* entry's effect; cancellation is for an
 * entry that should never have stood.)
 *
 * A record is cancelled exactly when `cancelledAt` is set. Practice
 * rows are a separate state (lib/practiceMode) and are never
 * cancellable — they were never real.
 */

export interface CancellableTxLike {
  cancelledAt?: number | null;
  cancelledBy?: string | null;
  cancellationReason?: string | null;
  isPractice?: boolean | null;
}

export function isTxCancelled(tx: CancellableTxLike): boolean {
  return typeof tx.cancelledAt === 'number' && tx.cancelledAt > 0;
}

/** A row the desk may offer the cancel action for. */
export function isTxCancellable(tx: CancellableTxLike): boolean {
  return !isTxCancelled(tx) && tx.isPractice !== true;
}

/** The live rows — the only rows any total may count. */
export function liveTxs<T extends CancellableTxLike>(txs: readonly T[]): T[] {
  return txs.filter((tx) => !isTxCancelled(tx));
}

export interface CancellationStamp {
  cancelledAt: number;
  cancelledBy: string;
  cancellationReason: string;
}

/**
 * Build the cancellation stamp for updateTreasuryTransaction.
 * Returns null when the reason is empty — a cancellation without a
 * reason is refused here, at the law, not only in the form.
 */
export function buildCancellation(
  reason: string,
  cancelledBy: string,
  nowMs: number
): CancellationStamp | null {
  const clean = (reason || '').trim();
  if (!clean) return null;
  return {
    cancelledAt: nowMs,
    cancelledBy: (cancelledBy || '').trim(),
    cancellationReason: clean,
  };
}
