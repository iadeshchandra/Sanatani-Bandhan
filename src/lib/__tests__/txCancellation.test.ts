/**
 * Wave 2 (W2.1) — cancel-with-reason, never delete.
 * Pins: cancellation is the cancelledAt stamp and nothing else;
 * practice rows are never cancellable; a reason is required at the
 * law, not only in the form.
 */
import { isTxCancelled, isTxCancellable, liveTxs, buildCancellation } from '../txCancellation';

describe('txCancellation', () => {
  it('a row is cancelled exactly when cancelledAt is a positive epoch', () => {
    expect(isTxCancelled({})).toBe(false);
    expect(isTxCancelled({ cancelledAt: null })).toBe(false);
    expect(isTxCancelled({ cancelledAt: 0 })).toBe(false);
    expect(isTxCancelled({ cancelledAt: 1735689600000 })).toBe(true);
  });

  it('practice rows and already-cancelled rows are not cancellable', () => {
    expect(isTxCancellable({})).toBe(true);
    expect(isTxCancellable({ isPractice: true })).toBe(false);
    expect(isTxCancellable({ cancelledAt: 1735689600000 })).toBe(false);
  });

  it('liveTxs keeps only uncancelled rows, order preserved', () => {
    const rows = [
      { id: 'a' },
      { id: 'b', cancelledAt: 1735689600000 },
      { id: 'c', isPractice: true },
    ];
    expect(liveTxs(rows).map((r) => r.id)).toEqual(['a', 'c']);
  });

  it('buildCancellation refuses an empty reason and trims the stamp', () => {
    expect(buildCancellation('', 'Sevadar', 1000)).toBeNull();
    expect(buildCancellation('   ', 'Sevadar', 1000)).toBeNull();
    expect(buildCancellation('  Wrong amount  ', ' Sevadar ', 1000)).toEqual({
      cancelledAt: 1000,
      cancelledBy: 'Sevadar',
      cancellationReason: 'Wrong amount',
    });
  });
});
