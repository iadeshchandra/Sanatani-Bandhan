/**
 * Wave 1 — StatusChip tone map + one-tap flow logic.
 * Pins: colour is reserved for status (one map for every desk), and a
 * one-tap advance exists only while the flow has a next status —
 * terminal states (Completed) and off-flow states (Cancelled) can
 * never be advanced by a tap.
 */
import { statusToneFor, nextInFlow } from '../StatusChip';

const FLOW = ['Pending', 'Confirmed', 'In-Progress', 'Completed'] as const;

describe('statusToneFor', () => {
  it('maps the booking workflow onto the restrained Chip tones', () => {
    expect(statusToneFor('Pending')).toBe('amber');
    expect(statusToneFor('Standby')).toBe('amber');
    expect(statusToneFor('Confirmed')).toBe('emerald');
    expect(statusToneFor('In-Progress')).toBe('peacock');
    expect(statusToneFor('Completed')).toBe('stone');
    expect(statusToneFor('Cancelled')).toBe('rose');
  });

  it('unknown statuses stay neutral — never an invented colour', () => {
    expect(statusToneFor('SomethingElse')).toBe('neutral');
    expect(statusToneFor('')).toBe('neutral');
  });
});

describe('nextInFlow', () => {
  it('advances one step at a time', () => {
    expect(nextInFlow('Pending', FLOW)).toBe('Confirmed');
    expect(nextInFlow('Confirmed', FLOW)).toBe('In-Progress');
    expect(nextInFlow('In-Progress', FLOW)).toBe('Completed');
  });

  it('terminal and off-flow statuses have no tap-advance', () => {
    expect(nextInFlow('Completed', FLOW)).toBeNull();
    expect(nextInFlow('Cancelled', FLOW)).toBeNull();
    expect(nextInFlow('Standby', FLOW)).toBeNull();
  });
});
