/**
 * fileOrPostPayout.ts — Maker–Checker Phase 1: the shared desk-layer
 * gate for expense vouchers (Blueprint B coverage, beyond the one
 * desk that grew its own branch).
 * =====================================================================
 * The Batch 7 feasibility verdict (maker-checker-design.md) is
 * binding: the shared writer `addTreasuryTransaction` is NEVER gated
 * — callers chain on its ids, the approvals executor posts through
 * it, and a writer-side hold could not retract a desk's success
 * toast. The gate lives where the intent is known: the desk.
 *
 * This helper is TreasuryLedgerDesk's gating branch, extracted
 * verbatim in behaviour so every expense desk shares ONE
 * implementation:
 *
 *   - DEMO_ workspaces keep the direct flow (the desk-layer guard
 *     the original branch carries; the store refuses DEMO_ too).
 *   - An Expense at/above the workspace threshold
 *     (payoutApprovalThreshold + payoutNeedsApproval, the same law)
 *     is FILED via approvalService.request with buildPayoutPayload —
 *     the store seals it with payloadDigest — and the writer is
 *     never called. Outcome: 'filed'. The expense posts only when a
 *     DIFFERENT checker approves it in the ApprovalsPanel, whose
 *     applier hands the sealed voucher to the writer exactly once.
 *   - Everything else (income, below threshold, demo) posts through
 *     the desk's own writer call (`post`), whose boolean is reported
 *     honestly: 'posted' / 'failed'.
 *
 * The desk owns the message: on 'filed' it shows
 * org.access.approvals.payoutFiled INSTEAD of its success message —
 * the poster is never told "posted" when the expense was held.
 * Filing errors (a non-maker role, a failed write) PROPAGATE to the
 * desk's own error handling, exactly as the original branch's throw
 * lands in TreasuryLedgerDesk's catch — a filing failure is never
 * disguised as a post.
 */

import { approvalService } from '../context/data/approvalsStore';
import {
  buildPayoutPayload,
  payoutApprovalThreshold,
  payoutNeedsApproval,
  type ApprovalActor,
} from './approvals';

/** The voucher a desk would post — structurally what the gate reads
 *  (type + amount) plus whatever fields the desk's writer needs. */
export interface PayoutTxLike {
  type: string;
  amount: number;
  [key: string]: unknown;
}

/** The workspace config fields the gate reads (threshold override +
 *  display name for the request doc). */
export interface PayoutWorkspaceLike {
  name?: string | null;
  makerCheckerPayoutThreshold?: number | null;
}

export type FileOrPostPayoutOutcome = 'filed' | 'posted' | 'failed';

export interface FileOrPostPayoutInput {
  /** The voucher exactly as the desk would have posted it. */
  tx: PayoutTxLike;
  /** The maker, built the ApprovalsPanel way (Firebase uid,
   *  resolveActorName, effectiveRole) — the self-approval law
   *  compares this uid against the decider's. */
  actor: ApprovalActor;
  /** The active workspace config (threshold source). */
  workspace: PayoutWorkspaceLike | null | undefined;
  /** The workspace the voucher belongs to (the tx's own id). */
  workspaceId: string;
  /** Approver-facing one-liner, composed by the desk in the house
   *  shape: `Payout · <category> · <amount>[ · <entity>]`. */
  summary: string;
  /**
   * The desk's own writer call — it owns any onId/onSettled
   * callbacks and returns the writer's boolean. Called ONLY when
   * the voucher is not held for approval.
   */
  post: () => boolean;
}

export async function fileOrPostPayout(
  input: FileOrPostPayoutInput
): Promise<FileOrPostPayoutOutcome> {
  const { tx, actor, workspace, workspaceId, summary, post } = input;
  if (
    !workspaceId.startsWith('DEMO_') &&
    payoutNeedsApproval(tx, payoutApprovalThreshold(workspace))
  ) {
    await approvalService.request(
      {
        workspaceId,
        workspaceName: workspace?.name || '',
        kind: 'treasury.payout',
        payload: buildPayoutPayload(
          tx as unknown as Record<string, unknown>
        ) as unknown as Record<string, unknown>,
        summary,
        amount: tx.amount,
      },
      actor
    );
    return 'filed';
  }
  return post() ? 'posted' : 'failed';
}
