/**
 * approvalStages.ts — Best-Systems Wave 2, W2.3 (Salesforce Path):
 * the maker-checker lifecycle as stages (pure logic, no React).
 * ============================================================================
 * The approval engine (lib/approvals + approvalService) owns the
 * state; this module only NAMES the stage a request stands at, so
 * the ApprovalsPanel stage bar, the list rows and the tests all read
 * one definition:
 *
 *   Filed → Awaiting decision → Approved → Applied
 *
 * Terminal branches are honest states, not hidden ones: a rejected
 * request ends at "Rejected", a cancelled one at "Cancelled", and an
 * approved request whose apply FAILED stands at "Approved" with the
 * failure visible (the panel's retry path) — never silently "done".
 */

import type { ApprovalRequestDoc } from './approvals';

export type ApprovalStageId =
  | 'filed'
  | 'awaiting'
  | 'approved'
  | 'applied'
  | 'rejected'
  | 'cancelled';

export interface ApprovalStage {
  id: ApprovalStageId;
  /** Index on the happy path (filed 0 … applied 3); terminals reuse
   *  the index of the stage they branched from. */
  index: number;
  state: 'done' | 'current' | 'upcoming' | 'terminal-bad' | 'terminal-neutral';
}

/** The happy-path stage ids in order. */
export const APPROVAL_PATH: readonly ApprovalStageId[] = [
  'filed',
  'awaiting',
  'approved',
  'applied',
];

export function approvalStageOf(
  req: Pick<ApprovalRequestDoc, 'status' | 'appliedAt'>
): ApprovalStage {
  if (req.status === 'PENDING') {
    return { id: 'awaiting', index: 1, state: 'current' };
  }
  if (req.status === 'REJECTED') {
    return { id: 'rejected', index: 1, state: 'terminal-bad' };
  }
  if (req.status === 'CANCELLED') {
    return { id: 'cancelled', index: 1, state: 'terminal-neutral' };
  }
  // APPROVED
  if (req.appliedAt != null) {
    return { id: 'applied', index: 3, state: 'done' };
  }
  return { id: 'approved', index: 2, state: 'current' };
}

/** The four path stages with their display states for one request. */
export function approvalStageBar(
  req: Pick<ApprovalRequestDoc, 'status' | 'appliedAt'>
): Array<{ id: ApprovalStageId; state: ApprovalStage['state'] }> {
  const stage = approvalStageOf(req);
  return APPROVAL_PATH.map((id, i) => {
    if (stage.id === 'rejected' || stage.id === 'cancelled') {
      // The path stops where it branched: earlier stages are done,
      // the branch stage carries the terminal state, later stages
      // never happened.
      if (i < stage.index) return { id, state: 'done' as const };
      if (i === stage.index) return { id, state: stage.state };
      return { id, state: 'upcoming' as const };
    }
    if (i < stage.index) return { id, state: 'done' as const };
    if (i === stage.index) {
      return { id, state: stage.id === 'applied' ? ('done' as const) : ('current' as const) };
    }
    return { id, state: 'upcoming' as const };
  });
}
