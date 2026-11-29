/**
 * profileCompleteness.test.ts — Account Integrity Phase 1.
 * =====================================================================
 * The completeness checklist is a pure function over plain data, so
 * these tests need no Firestore, no React and no fixtures beyond the
 * shapes the audit established: the SanataniProfile fields (display
 * name / phone / gotra) plus the family-circle contacts list from
 * `emergencyContacts/{uid}`. The laws under test:
 *   - total is always the essential-field count (4), done + missing = total;
 *   - missing comes back in canonical field order, whatever the input;
 *   - a phone counts only when dialable (≥ 7 digits — signup stores raw
 *     free text, so formatting must not matter, but "abc" is not a phone);
 *   - the family-circle field completes on ONE reachable contact phone;
 *   - null / empty input is simply "nothing done yet", never an error.
 */
import {
  computeProfileCompleteness,
  PROFILE_COMPLETENESS_FIELDS,
} from '../profileCompleteness';

const FULL = {
  displayName: 'Asha Rani',
  phone: '+880 1712-345678',
  gotra: 'Kashyapa',
  emergencyContacts: [{ name: 'Ratan', phone: '+880 1811-223344', relation: 'Brother' }],
};

describe('computeProfileCompleteness — the essential-fields checklist', () => {
  it('the field set is exactly the four essentials, in card order', () => {
    expect(PROFILE_COMPLETENESS_FIELDS).toEqual([
      'displayName',
      'phone',
      'gotra',
      'emergencyContact',
    ]);
  });

  it('null / undefined / empty input → nothing done, everything missing, never throws', () => {
    for (const input of [null, undefined, {}]) {
      const r = computeProfileCompleteness(input as never);
      expect(r.total).toBe(4);
      expect(r.done).toBe(0);
      expect(r.complete).toBe(false);
      expect(r.missing).toEqual(['displayName', 'phone', 'gotra', 'emergencyContact']);
    }
  });

  it('a full profile is complete — done = total, missing empty', () => {
    const r = computeProfileCompleteness(FULL);
    expect(r).toEqual({ done: 4, total: 4, missing: [], complete: true });
  });

  it('whitespace-only name and gotra count as missing (trimmed check)', () => {
    const r = computeProfileCompleteness({ ...FULL, displayName: '   ', gotra: ' \t ' });
    expect(r.done).toBe(2);
    expect(r.missing).toEqual(['displayName', 'gotra']);
  });

  it('phone: formatting is forgiven, a non-dialable string is not a phone', () => {
    expect(computeProfileCompleteness({ ...FULL, phone: '01712 345 678' }).missing).not.toContain('phone');
    expect(computeProfileCompleteness({ ...FULL, phone: '+91-98110-12345' }).missing).not.toContain('phone');
    expect(computeProfileCompleteness({ ...FULL, phone: 'call me' }).missing).toContain('phone');
    expect(computeProfileCompleteness({ ...FULL, phone: '12345' }).missing).toContain('phone');
    expect(computeProfileCompleteness({ ...FULL, phone: '' }).missing).toContain('phone');
    expect(computeProfileCompleteness({ ...FULL, phone: undefined }).missing).toContain('phone');
  });

  it('family circle: one reachable contact phone completes the field', () => {
    expect(computeProfileCompleteness({ ...FULL, emergencyContacts: [] }).missing).toContain('emergencyContact');
    expect(computeProfileCompleteness({ ...FULL, emergencyContacts: null }).missing).toContain('emergencyContact');
    expect(computeProfileCompleteness({ ...FULL, emergencyContacts: undefined }).missing).toContain('emergencyContact');
    // A named contact with no dialable phone cannot be called by an SOS.
    expect(
      computeProfileCompleteness({ ...FULL, emergencyContacts: [{ name: 'Ratan', phone: '' }] }).missing,
    ).toContain('emergencyContact');
    // A later entry with a real phone completes it even if an earlier one is blank.
    const r = computeProfileCompleteness({
      ...FULL,
      emergencyContacts: [
        { name: 'Ratan', phone: '' },
        { name: 'Maa', phone: '01811223344' },
      ],
    });
    expect(r.missing).not.toContain('emergencyContact');
    expect(r.complete).toBe(true);
  });

  it('partial profile: done counts what exists, missing keeps canonical order', () => {
    const r = computeProfileCompleteness({ gotra: 'Bharadwaja', displayName: 'Asha' });
    expect(r.done).toBe(2);
    expect(r.total).toBe(4);
    expect(r.complete).toBe(false);
    expect(r.missing).toEqual(['phone', 'emergencyContact']);
  });

  it('extra fields on the input are ignored — only the essentials are scored', () => {
    const r = computeProfileCompleteness({
      ...FULL,
      city: 'Rangpur',
      email: 'asha@example.com',
      kuladevata: '—',
      bloodGroup: 'O+',
    } as never);
    expect(r.total).toBe(4);
    expect(r.complete).toBe(true);
  });
});
