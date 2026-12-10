/**
 * rulesFeaturesKits.test.ts — RULES-PROGRAMME FEATURES pure kits.
 *
 * The laws under test (each mirrors a LIVE firestore.rules block):
 *  - F1 purohitSessions: the session/question create docs carry
 *    EXACTLY the rules' hasOnly keys and are born in the pinned
 *    state; public visibility is exactly hidden==false + a
 *    non-empty answer string.
 *  - F2 sadhanaShares: the share doc is born with nothing shared,
 *    revoked false and an empty note list; a note append grows the
 *    list by EXACTLY one and refuses at the cap / on empty text.
 *  - F6 vivahPool: the pool card carries EXACTLY the 15
 *    VIVAH_POOL_FIELDS, refuses without the profile's own opt-in,
 *    names the verifying institution, and bands age instead of
 *    ever carrying a birth date.
 */
// The pure kits are imported from modules that also carry the
// Firestore I/O — mock the transport away (house pattern, cf.
// campus resubscribeChurn) so only the pure model loads.
jest.mock('firebase/firestore', () => ({
  addDoc: jest.fn(),
  collection: jest.fn(),
  deleteDoc: jest.fn(),
  doc: jest.fn(),
  onSnapshot: jest.fn(),
  orderBy: jest.fn(),
  query: jest.fn(),
  setDoc: jest.fn(),
  updateDoc: jest.fn(),
  where: jest.fn(),
}));
jest.mock('../../firebase', () => ({ db: {} }));

import {
  buildQuestionDoc,
  buildSessionDoc,
  isPubliclyVisible,
  mergeQuestions,
  sessionAcceptsQuestions,
  type SessionQuestion,
} from '../purohitSessions';
import {
  NO_CATEGORIES,
  appendNote,
  buildNote,
  buildShareDoc,
  cleanCategories,
  openedCategories,
} from '../sadhanaShares';
import { POOL_FIELDS, ageBand, alliedCards, buildPoolCard, type PoolCard } from '../vivahPool';
import type { VivahProfileLike } from '../vivahUpgrade';

/* ------------------------------------------------------------------ */
/* F1 — purohitSessions                                                */
/* ------------------------------------------------------------------ */

describe('F1 purohitSessions — create docs match the rules hasOnly', () => {
  it('session doc carries exactly the 8 pinned keys, born announced', () => {
    const doc = buildSessionDoc({
      purohitUid: 'p1',
      purohitName: 'Pandit Ji',
      purohitTier: 'CREDENTIAL_VERIFIED',
      topic: '  Griha Pravesh muhurta  ',
      startsAt: 123,
      now: 999,
    });
    expect(Object.keys(doc).sort()).toEqual(
      ['createdAt', 'purohitName', 'purohitTier', 'purohitUid', 'startsAt', 'state', 'topic', 'updatedAt'].sort(),
    );
    expect(doc.state).toBe('announced');
    expect(doc.topic).toBe('Griha Pravesh muhurta');
    expect(doc.startsAt).toBe(123);
  });

  it('question doc carries exactly the 8 pinned keys, born unanswered + unhidden', () => {
    const doc = buildQuestionDoc({ askerUid: 'd1', askerName: 'A Devotee', text: ' Why? ', now: 5 });
    expect(Object.keys(doc).sort()).toEqual(
      ['answerText', 'answeredAt', 'askerName', 'askerUid', 'createdAt', 'hidden', 'text', 'updatedAt'].sort(),
    );
    expect(doc.answerText).toBeNull();
    expect(doc.answeredAt).toBeNull();
    expect(doc.hidden).toBe(false);
    expect(doc.text).toBe('Why?');
  });

  it('public visibility is exactly: unhidden + non-empty answer string', () => {
    expect(isPubliclyVisible({ hidden: false, answerText: 'Because.' })).toBe(true);
    expect(isPubliclyVisible({ hidden: true, answerText: 'Because.' })).toBe(false);
    expect(isPubliclyVisible({ hidden: false, answerText: '' })).toBe(false);
    expect(isPubliclyVisible({ hidden: false, answerText: null })).toBe(false);
  });

  it('sessions accept questions until closed; merge dedupes by id, newest first', () => {
    expect(sessionAcceptsQuestions({ state: 'announced' })).toBe(true);
    expect(sessionAcceptsQuestions({ state: 'collecting' })).toBe(true);
    expect(sessionAcceptsQuestions({ state: 'closed' })).toBe(false);
    const q = (id: string, createdAt: number): SessionQuestion => ({
      id, askerUid: 'd', askerName: 'D', text: id, answerText: null, answeredAt: null,
      hidden: false, createdAt, updatedAt: createdAt,
    });
    const merged = mergeQuestions([q('a', 1), q('b', 3)], [q('b', 3), q('c', 2)]);
    expect(merged.map((x) => x.id)).toEqual(['b', 'c', 'a']);
  });
});

/* ------------------------------------------------------------------ */
/* F2 — sadhanaShares                                                  */
/* ------------------------------------------------------------------ */

describe('F2 sadhanaShares — consent doc + append-only notes', () => {
  it('share doc carries exactly the 7 pinned keys, born unshared + unrevoked', () => {
    const doc = buildShareDoc({
      devoteeUid: 'd1',
      mentorUid: 'm1',
      categories: { japa: true, vrata: false, sankalpa: true },
      now: 7,
    });
    expect(Object.keys(doc).sort()).toEqual(
      ['ashirvadNotes', 'categories', 'createdAt', 'devoteeUid', 'mentorUid', 'revoked', 'updatedAt'].sort(),
    );
    expect(doc.revoked).toBe(false);
    expect(doc.ashirvadNotes).toEqual([]);
    expect(doc.categories).toEqual({ japa: true, vrata: false, sankalpa: true });
  });

  it('the default is NOTHING shared; categories coerce to strict booleans', () => {
    expect(NO_CATEGORIES).toEqual({ japa: false, vrata: false, sankalpa: false });
    expect(cleanCategories({ japa: true } as never)).toEqual({ japa: true, vrata: false, sankalpa: false });
    expect(cleanCategories(undefined)).toEqual(NO_CATEGORIES);
    expect(openedCategories({ japa: false, vrata: true, sankalpa: true })).toEqual(['vrata', 'sankalpa']);
  });

  it('a note append grows the list by exactly one; cap + empty text refuse', () => {
    const n1 = buildNote('m1', '  Shubham  ', 10);
    expect(n1.text).toBe('Shubham');
    const one = appendNote([], n1);
    expect(one).toHaveLength(1);
    const two = appendNote(one!, buildNote('m1', 'Ashirvad', 11));
    expect(two).toHaveLength(2);
    expect(appendNote(two!, buildNote('m1', '   ', 12))).toBeNull();
    const full = Array.from({ length: 100 }, (_, i) => buildNote('m1', `n${i}`, i));
    expect(appendNote(full, buildNote('m1', 'one more', 101))).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* F6 — vivahPool                                                      */
/* ------------------------------------------------------------------ */

const baseProfile: VivahProfileLike = {
  uid: 'cand1',
  name: 'A Candidate',
  dob: '2000-06-15',
  gotra: 'Kashyapa',
  rashi: 'Mesha',
  nakshatra: 'Ashwini',
  location: 'Kolkata',
  photoUrl: 'https://example.org/p.jpg',
  openToAlliedInstitutions: true,
  verifications: [
    { kind: 'gotra', byUid: 'sevak1', byName: 'Sevak', institution: 'Sri Mandir Trust', at: 1 },
  ],
};

describe('F6 vivahPool — the card is display-safe by construction', () => {
  it('carries exactly the 15 VIVAH_POOL_FIELDS and no contact field', () => {
    const card = buildPoolCard({
      authUid: 'auth1',
      profileId: 'cand1',
      profile: baseProfile,
      workspaceId: 'ws1',
      workspaceName: 'Fallback Org',
      now: Date.UTC(2026, 0, 1),
    });
    expect(card).not.toBeNull();
    expect(Object.keys(card!).sort()).toEqual([...POOL_FIELDS].sort());
    expect(POOL_FIELDS).toHaveLength(15);
    for (const k of Object.keys(card!)) {
      expect(k.toLowerCase()).not.toMatch(/phone|email|contact|whatsapp/);
    }
    expect(card!.uid).toBe('auth1');
    expect(card!.profileId).toBe('cand1');
    expect(card!.openToAlliedInstitutions).toBe(true);
    expect(card!.verifiedByOrgName).toBe('Sri Mandir Trust');
    expect(card!.verifiedByOrgId).toBe('ws1');
    expect(card!.ageBand).toBe('21–25');
  });

  it('refuses without the profile opt-in, a name, or a caller uid', () => {
    const base = {
      authUid: 'auth1',
      profileId: 'cand1',
      workspaceId: 'ws1',
      workspaceName: 'Org',
      now: 1,
    };
    expect(buildPoolCard({ ...base, profile: { ...baseProfile, openToAlliedInstitutions: false } })).toBeNull();
    expect(buildPoolCard({ ...base, profile: { ...baseProfile, openToAlliedInstitutions: undefined } })).toBeNull();
    expect(buildPoolCard({ ...base, profile: { ...baseProfile, name: '  ' } })).toBeNull();
    expect(buildPoolCard({ ...base, authUid: '', profile: baseProfile })).toBeNull();
  });

  it('falls back to the workspace name when no attestation names an institution', () => {
    const card = buildPoolCard({
      authUid: 'auth1',
      profileId: 'cand1',
      profile: { ...baseProfile, verifications: [] },
      workspaceId: 'ws1',
      workspaceName: 'My Temple',
      now: 1,
    });
    expect(card!.verifiedByOrgName).toBe('My Temple');
  });

  it('age bands never expose a birth date', () => {
    expect(ageBand('2000-06-15', new Date(2026, 0, 1))).toBe('21–25');
    expect(ageBand('1990-01-01', new Date(2026, 0, 1))).toBe('36–40');
    expect(ageBand(undefined)).toBe('');
    expect(ageBand('not-a-date')).toBe('');
  });

  it('allied view excludes the viewer’s own institution', () => {
    const card = (sourceWorkspaceId: string, profileId: string): PoolCard => ({
      uid: 'u', profileId, displayName: 'N', ageBand: '', gotra: '', rashi: '',
      nakshatra: '', locationText: '', photoUrl: '', verifiedByOrgId: sourceWorkspaceId,
      verifiedByOrgName: '', sourceWorkspaceId, openToAlliedInstitutions: true,
      createdAt: 0, updatedAt: 0,
    });
    expect(alliedCards([card('ws1', 'a'), card('ws2', 'b')], 'ws1').map((c) => c.profileId)).toEqual(['b']);
  });
});
