/**
 * Wave 2 (W2.3) — the maker-checker stage model.
 * Pins: an approved-but-unapplied request stands at Approved (never
 * silently "done"); terminals branch honestly off the path.
 */
import { approvalStageOf, approvalStageBar } from '../approvalStages';

describe('approvalStageOf', () => {
  it('pending stands at Awaiting decision', () => {
    expect(approvalStageOf({ status: 'PENDING' })).toEqual({
      id: 'awaiting',
      index: 1,
      state: 'current',
    });
  });

  it('approved + applied is the end of the path', () => {
    expect(approvalStageOf({ status: 'APPROVED', appliedAt: 123 }).id).toBe('applied');
  });

  it('approved but NOT applied stands at Approved — the failure stays visible', () => {
    expect(approvalStageOf({ status: 'APPROVED', appliedAt: undefined })).toEqual({
      id: 'approved',
      index: 2,
      state: 'current',
    });
    expect(approvalStageOf({ status: 'APPROVED', appliedAt: null as unknown as undefined }).id).toBe(
      'approved'
    );
  });

  it('rejected and cancelled are terminals', () => {
    expect(approvalStageOf({ status: 'REJECTED' }).state).toBe('terminal-bad');
    expect(approvalStageOf({ status: 'CANCELLED' }).state).toBe('terminal-neutral');
  });
});

describe('approvalStageBar', () => {
  it('marks the path up to the current stage', () => {
    expect(approvalStageBar({ status: 'PENDING' })).toEqual([
      { id: 'filed', state: 'done' },
      { id: 'awaiting', state: 'current' },
      { id: 'approved', state: 'upcoming' },
      { id: 'applied', state: 'upcoming' },
    ]);
  });

  it('a rejected request stops the path at the branch', () => {
    expect(approvalStageBar({ status: 'REJECTED' })).toEqual([
      { id: 'filed', state: 'done' },
      { id: 'awaiting', state: 'terminal-bad' },
      { id: 'approved', state: 'upcoming' },
      { id: 'applied', state: 'upcoming' },
    ]);
  });

  it('an applied request completes every stage', () => {
    expect(
      approvalStageBar({ status: 'APPROVED', appliedAt: 5 }).every((s) => s.state === 'done')
    ).toBe(true);
  });
});
