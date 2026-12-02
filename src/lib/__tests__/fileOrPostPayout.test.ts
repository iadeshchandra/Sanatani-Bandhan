/**
 * fileOrPostPayout.test.ts — Maker–Checker Phase 1: the shared
 * desk-layer gate's law.
 * =====================================================================
 * The laws these tests hold:
 *  - An Expense at/above the workspace threshold is FILED (a
 *    'treasury.payout' request carrying buildPayoutPayload(tx), the
 *    caller's summary, the amount and the maker actor) and the
 *    writer is NEVER called — the poster must not be told "posted"
 *    when the expense was held.
 *  - The threshold is the workspace's own: makerCheckerPayoutThreshold
 *    wins when set; the 10,000 default otherwise; >= files (the
 *    boundary itself is gated).
 *  - Income NEVER files, at any amount — it posts through the desk's
 *    writer and the writer's boolean is reported honestly
 *    ('posted' / 'failed').
 *  - DEMO_ workspaces keep the direct flow even above threshold.
 *  - A filing failure PROPAGATES (the desk's own error handling
 *    owns it) — it is never disguised as 'posted' or 'filed'.
 */
jest.mock('../firebase', () => ({ db: {} }));
jest.mock('../../context/data/approvalsStore', () => ({
  approvalService: { request: jest.fn() },
}));

import { approvalService } from '../../context/data/approvalsStore';
import { buildPayoutPayload, payloadDigest } from '../approvals';
import {
  fileOrPostPayout,
  type FileOrPostPayoutInput,
} from '../fileOrPostPayout';

const requestMock = approvalService.request as jest.Mock;

const actor = { uid: 'uid-maker', name: 'Maker Sevak', role: 'Accountant' };

function expense(amount: number, over: Record<string, unknown> = {}) {
  return {
    type: 'Expense',
    category: 'Vehicle Fuel & Maintenance',
    amount,
    vendorName: 'Sharma Fuels',
    ...over,
  };
}

function input(over: Partial<FileOrPostPayoutInput> = {}): FileOrPostPayoutInput {
  return {
    tx: expense(500),
    actor,
    workspace: { name: 'Sri Mandir' },
    workspaceId: 'ws-real-1',
    summary: 'Payout · Vehicle Fuel & Maintenance · ₹500 · Sharma Fuels',
    post: jest.fn(() => true),
    ...over,
  };
}

beforeEach(() => {
  requestMock.mockReset();
  requestMock.mockResolvedValue({ id: 'apr_test' });
});

describe('the gate', () => {
  it('files an expense at the default threshold and never calls the writer', async () => {
    const tx = expense(10000);
    const post = jest.fn(() => true);
    const outcome = await fileOrPostPayout(input({ tx, post }));
    expect(outcome).toBe('filed');
    expect(post).not.toHaveBeenCalled();
    expect(requestMock).toHaveBeenCalledTimes(1);
    const [reqInput, reqActor] = requestMock.mock.calls[0];
    expect(reqInput.workspaceId).toBe('ws-real-1');
    expect(reqInput.workspaceName).toBe('Sri Mandir');
    expect(reqInput.kind).toBe('treasury.payout');
    expect(reqInput.amount).toBe(10000);
    expect(reqInput.summary).toBe(
      'Payout · Vehicle Fuel & Maintenance · ₹500 · Sharma Fuels'
    );
    expect(reqActor).toEqual(actor);
    // The payload is buildPayoutPayload(tx) — the bare voucher, the
    // exact shape the ApprovalsPanel applier hands to the writer.
    expect(reqInput.payload).toEqual(buildPayoutPayload(tx));
    expect(reqInput.payload).toEqual({ tx });
    // And it is digest-sealable by the store's own law.
    expect(payloadDigest(reqInput.payload)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('files an expense above the default threshold', async () => {
    const outcome = await fileOrPostPayout(input({ tx: expense(250000) }));
    expect(outcome).toBe('filed');
    expect(requestMock).toHaveBeenCalledTimes(1);
  });

  it("honours the workspace's own threshold override, both ways", async () => {
    const workspace = { name: 'Sri Mandir', makerCheckerPayoutThreshold: 500 };
    const filed = await fileOrPostPayout(
      input({ tx: expense(750), workspace })
    );
    expect(filed).toBe('filed');

    const post = jest.fn(() => true);
    const posted = await fileOrPostPayout(
      input({ tx: expense(400), workspace, post })
    );
    expect(posted).toBe('posted');
    expect(post).toHaveBeenCalledTimes(1);
    // Only the first call filed.
    expect(requestMock).toHaveBeenCalledTimes(1);
  });

  it('posts an expense below the default threshold via the writer', async () => {
    const post = jest.fn(() => true);
    const outcome = await fileOrPostPayout(input({ tx: expense(9999), post }));
    expect(outcome).toBe('posted');
    expect(post).toHaveBeenCalledTimes(1);
    expect(requestMock).not.toHaveBeenCalled();
  });

  it("reports the writer's refusal honestly as 'failed'", async () => {
    const post = jest.fn(() => false);
    const outcome = await fileOrPostPayout(input({ tx: expense(500), post }));
    expect(outcome).toBe('failed');
    expect(requestMock).not.toHaveBeenCalled();
  });
});

describe('what never files', () => {
  it('income never files, at any amount', async () => {
    const post = jest.fn(() => true);
    const outcome = await fileOrPostPayout(
      input({
        tx: { type: 'Income', category: 'Festival Income', amount: 5000000 },
        post,
      })
    );
    expect(outcome).toBe('posted');
    expect(post).toHaveBeenCalledTimes(1);
    expect(requestMock).not.toHaveBeenCalled();
  });

  it('a DEMO_ workspace keeps the direct flow even above threshold', async () => {
    const post = jest.fn(() => true);
    const outcome = await fileOrPostPayout(
      input({ tx: expense(999999), workspaceId: 'DEMO_ws-mandir', post })
    );
    expect(outcome).toBe('posted');
    expect(post).toHaveBeenCalledTimes(1);
    expect(requestMock).not.toHaveBeenCalled();
  });
});

describe('filing failure', () => {
  it('propagates a filing error instead of disguising it', async () => {
    requestMock.mockRejectedValue(new Error('NOT_MAKER'));
    const post = jest.fn(() => true);
    await expect(
      fileOrPostPayout(input({ tx: expense(50000), post }))
    ).rejects.toThrow('NOT_MAKER');
    expect(post).not.toHaveBeenCalled();
  });
});
