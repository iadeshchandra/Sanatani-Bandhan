/**
 * wave3Kits.test.ts — BEST-SYSTEMS WAVE 3 pure kits.
 *
 * The laws under test:
 *  - chat kit (W3.3): reply snapshots truncate honestly; reaction
 *    entries round-trip; summaries count people, never name them;
 *    pins cap at 3 and a no-op pin returns the SAME list reference
 *    (the service relies on it to skip a doomed write).
 *  - family book (W3.8): shares split a total EXACTLY (paise-perfect,
 *    remainder dealt in order); balances always net to zero;
 *    settlements recorded through the book clear every balance; the
 *    greedy simplification uses the fewest settlements.
 *  - saved lists (W3.11): the default list always exists; toggling a
 *    place is its own inverse; duplicate list names are refused.
 *  - tithi eve (W3.9): an observance surfaces the evening before
 *    exactly when the engine says tomorrow is the anniversary.
 */
import {
  MAX_PINNED,
  REACTION_EMOJIS,
  applyPin,
  buildPinSnapshot,
  buildReplySnapshot,
  hasReacted,
  isPinned,
  parseReactionEntry,
  reactionEntry,
  removePin,
  summarizeReactions,
  toggleReactionList,
} from '../../chat/chatKit';

interface PinInput {
  id: string;
  text: string;
}
import {
  computeBalances,
  settlementExpense,
  simplifyDebts,
  splitShares,
  type FamilyExpense,
  type FamilyMember,
} from '../familyBook';
import {
  createList,
  isSaved,
  loadSavedLists,
  toggleSavedPlace,
  totalSaved,
} from '../savedLists';
import {
  nextTithiAnniversary,
  tithiEveObservances,
  type UserSamskara,
} from '../panjikaIntelligence';

/* The suite runs in the node environment — install the same minimal
 * in-memory localStorage stub the other lib suites use. */
const memStore = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => memStore.get(k) ?? null,
  setItem: (k: string, v: string) => void memStore.set(k, String(v)),
  removeItem: (k: string) => void memStore.delete(k),
  clear: () => memStore.clear(),
  key: () => null,
  length: 0,
} as Storage;

/* ------------------------------- chat kit ------------------------------ */

const pinInput = (id: string): PinInput => ({ id, text: `msg ${id}` });

describe('wave3 chat kit — reply + reactions', () => {
  it('reply snapshot truncates long text to the quote cap', () => {
    const snap = buildReplySnapshot({ id: 'm1', text: 'x'.repeat(500) }, 'Didi');
    expect(snap.messageId).toBe('m1');
    expect(snap.senderName).toBe('Didi');
    expect(snap.text.length).toBe(140);
  });

  it('reply snapshot collapses whitespace and keeps short text whole', () => {
    const snap = buildReplySnapshot({ id: 'm2', text: '  jai\n  shri  ' }, 'Didi');
    expect(snap.text).toBe('jai shri');
  });

  it('reaction entries round-trip and toggle per person', () => {
    const e = reactionEntry('🙏', 'uid-1');
    expect(parseReactionEntry(e)).toEqual({ emoji: '🙏', uid: 'uid-1' });
    let list = toggleReactionList(undefined, '🙏', 'uid-1');
    expect(list).toEqual([e]);
    list = toggleReactionList(list, '🙏', 'uid-2');
    expect(list).toHaveLength(2);
    list = toggleReactionList(list, '🙏', 'uid-1');
    expect(list).toEqual([reactionEntry('🙏', 'uid-2')]);
    expect(hasReacted(list, '🙏', 'uid-2')).toBe(true);
    expect(hasReacted(list, '🙏', 'uid-1')).toBe(false);
  });

  it('summaries count without naming, in palette order', () => {
    const list = [
      reactionEntry('😊', 'a'),
      reactionEntry('🙏', 'a'),
      reactionEntry('🙏', 'b'),
      reactionEntry('🙏', 'me'),
    ];
    const s = summarizeReactions(list, 'me');
    expect(s.map((r) => r.emoji)).toEqual(['🙏', '😊']);
    expect(s[0]).toEqual({ emoji: '🙏', count: 3, mine: true });
    expect(s[1]).toEqual({ emoji: '😊', count: 1, mine: false });
    expect(REACTION_EMOJIS).toContain('🪔');
  });
});

describe('wave3 chat kit — pins', () => {
  it('pins cap at MAX_PINNED and no-ops keep the same reference', () => {
    let pins = applyPin(undefined, buildPinSnapshot(pinInput('a'), 'A', 'me', 1));
    pins = applyPin(pins, buildPinSnapshot(pinInput('b'), 'A', 'me', 2));
    pins = applyPin(pins, buildPinSnapshot(pinInput('c'), 'A', 'me', 3));
    expect(pins).toHaveLength(MAX_PINNED);
    const same = applyPin(pins, buildPinSnapshot(pinInput('d'), 'A', 'me', 4));
    expect(same).toBe(pins); // cap reached — no write should happen
    const dup = applyPin(pins, buildPinSnapshot(pinInput('a'), 'A', 'me', 5));
    expect(dup).toBe(pins); // already pinned — no write either
    expect(isPinned(pins, 'b')).toBe(true);
    expect(removePin(pins, 'b').map((p) => p.messageId)).toEqual(['a', 'c']);
  });
});

/* ------------------------------ family book ---------------------------- */

const MEMBERS: FamilyMember[] = [
  { id: 'ma', name: 'Ma' },
  { id: 'baba', name: 'Baba' },
  { id: 'ami', name: 'Ami' },
];

const expense = (partial: Partial<FamilyExpense>): FamilyExpense => ({
  id: 'e1',
  title: 'Test',
  amountPaise: 0,
  paidBy: 'ma',
  splitAmong: ['ma', 'baba', 'ami'],
  dateISO: '2026-12-01',
  kind: 'expense',
  createdAt: 1,
  ...partial,
});

describe('wave3 family book — shares + balances', () => {
  it('splits exactly, remainder dealt a paise at a time in order', () => {
    const shares = splitShares(100, ['a', 'b', 'c']);
    expect([...shares.values()]).toEqual([34, 33, 33]);
    expect([...shares.values()].reduce((x, y) => x + y, 0)).toBe(100);
    expect(splitShares(0, ['a']).size).toBe(0);
    expect(splitShares(50, []).size).toBe(0);
  });

  it('balances net to zero and name the right debtor/creditor', () => {
    const expenses = [
      expense({ id: 'e1', amountPaise: 9000, paidBy: 'ma' }), // 3000 each
      expense({ id: 'e2', amountPaise: 1200, paidBy: 'ami', splitAmong: ['ami', 'baba'] }),
    ];
    const bal = computeBalances(MEMBERS, expenses);
    expect([...bal.values()].reduce((x, y) => x + y, 0)).toBe(0);
    expect(bal.get('ma')).toBe(6000); // paid 9000, share 3000
    expect(bal.get('ami')).toBe(-2400); // share 3000+600, paid 1200
    expect(bal.get('baba')).toBe(-3600); // share 3000+600
  });

  it('simplification is minimal and recording it settles the book', () => {
    const expenses = [
      expense({ id: 'e1', amountPaise: 9000, paidBy: 'ma' }),
      expense({ id: 'e2', amountPaise: 1200, paidBy: 'ami', splitAmong: ['ami', 'baba'] }),
    ];
    const bal = computeBalances(MEMBERS, expenses);
    const plan = simplifyDebts(MEMBERS, bal);
    // Two debtors, one creditor → exactly two settlements.
    expect(plan).toHaveLength(2);
    expect(plan[0]).toEqual({ fromId: 'baba', toId: 'ma', amountPaise: 3600 });
    expect(plan[1]).toEqual({ fromId: 'ami', toId: 'ma', amountPaise: 2400 });
    const settled = [
      ...expenses,
      ...plan.map((s, i) => settlementExpense(s, '2026-12-07', 10 + i, `s${i}`)),
    ];
    const after = computeBalances(MEMBERS, settled);
    expect([...after.values()]).toEqual([0, 0, 0]);
  });
});

/* ------------------------------ saved lists ---------------------------- */

describe('wave3 saved lists', () => {
  beforeEach(() => memStore.clear());

  it('the default list always exists', () => {
    const lists = loadSavedLists();
    expect(lists).toHaveLength(1);
    expect(lists[0].name).toBe('Want to visit');
    expect(totalSaved(lists)).toBe(0);
  });

  it('toggling a place is its own inverse', () => {
    let lists = loadSavedLists();
    const place = { key: 'org:1', name: 'Mandir', area: 'Pirganj', kind: 'org' };
    lists = toggleSavedPlace(lists, 'default', place, 100);
    expect(isSaved(lists, 'default', 'org:1')).toBe(true);
    expect(loadSavedLists()[0].places[0].savedAt).toBe(100);
    lists = toggleSavedPlace(lists, 'default', place, 200);
    expect(isSaved(lists, 'default', 'org:1')).toBe(false);
  });

  it('duplicate list names are refused, new lists persist', () => {
    let lists = createList('Family yatra', 5);
    expect(lists.map((l) => l.name)).toContain('Family yatra');
    lists = createList('family yatra', 6);
    expect(lists.filter((l) => l.name.toLowerCase() === 'family yatra')).toHaveLength(1);
    expect(loadSavedLists().map((l) => l.name)).toContain('Family yatra');
  });
});

/* ------------------------------- tithi eve ----------------------------- */

describe('wave3 tithi eve', () => {
  it('surfaces exactly the observances whose anniversary is tomorrow', () => {
    // A samskara dated today: its NEXT anniversary is a year away, so
    // it must NOT appear on today's eve list; and asking from the day
    // before a known anniversary must surface it. Build from the
    // engine itself: pick a samskara whose original date is tomorrow's
    // calendar date last year — its tithi anniversary this year is
    // engine-decided, so instead assert the invariant directly: for a
    // fixed samskara, eve(today) is non-empty iff next == tomorrow.
    const s: UserSamskara = {
      id: 's1',
      kind: 'janma',
      tithiIndex: 10,
      paksha: 'Shukla',
      label: 'Birth tithi',
      dateISO: '1990-05-01',
      person: 'Ma',
    };
    const today = '2026-12-07';
    const next = nextTithiAnniversary(s, today);
    const eve = tithiEveObservances([s], today);
    if (next === '2026-12-08') {
      expect(eve).toHaveLength(1);
      expect(eve[0].samskara.person).toBe('Ma');
    } else {
      expect(eve).toHaveLength(0);
    }
    // One day before the anniversary (whenever it is), the eve list
    // must contain it — the evening-before promise.
    if (next) {
      const dayBefore = new Date(next + 'T12:00:00');
      dayBefore.setDate(dayBefore.getDate() - 1);
      const iso = `${dayBefore.getFullYear()}-${String(dayBefore.getMonth() + 1).padStart(2, '0')}-${String(dayBefore.getDate()).padStart(2, '0')}`;
      expect(tithiEveObservances([s], iso).map((o) => o.samskara.id)).toEqual(['s1']);
    }
  });
});
