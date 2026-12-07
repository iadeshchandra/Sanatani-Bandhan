/**
 * vivahPrivate.test.ts — the candidate's private room: shortlist and
 * notes are device-local by design (profile docs are readable by the
 * whole tenant, so private working data must never ride on them).
 */

import {
  parseVivahPrivate,
  setPrivateNote,
  toggleShortlist,
  vivahPrivateKey,
  EMPTY_PRIVATE,
} from '../vivahPrivate';

describe('vivahPrivate', () => {
  it('parses stored state and tolerates corruption', () => {
    const parsed = parseVivahPrivate(JSON.stringify({ shortlist: ['a', 'b'], notes: { a: 'met at satsang' } }));
    expect(parsed.shortlist).toEqual(['a', 'b']);
    expect(parsed.notes.a).toBe('met at satsang');
    expect(parseVivahPrivate(null)).toEqual(EMPTY_PRIVATE);
    expect(parseVivahPrivate('{broken')).toEqual(EMPTY_PRIVATE);
    expect(parseVivahPrivate('{"shortlist":[1,2],"notes":{"x":5}}')).toEqual(EMPTY_PRIVATE);
  });

  it('toggles the shortlist without mutating the input', () => {
    const start = { shortlist: [] as string[], notes: {} as Record<string, string> };
    const added = toggleShortlist(start, 'p1');
    expect(added.shortlist).toEqual(['p1']);
    expect(start.shortlist).toEqual([]);
    const removed = toggleShortlist(added, 'p1');
    expect(removed.shortlist).toEqual([]);
  });

  it('sets and clears private notes', () => {
    let s = { shortlist: [] as string[], notes: {} as Record<string, string> };
    s = setPrivateNote(s, 'p1', 'Mother liked the family.');
    expect(s.notes.p1).toBe('Mother liked the family.');
    s = setPrivateNote(s, 'p1', '   ');
    expect(s.notes.p1).toBeUndefined();
  });

  it('keys storage by workspace and operator', () => {
    expect(vivahPrivateKey('ws1', 'u1')).toBe('sb_vivah_private_ws1_u1');
    expect(vivahPrivateKey('ws1', 'u2')).not.toBe(vivahPrivateKey('ws1', 'u1'));
  });
});
