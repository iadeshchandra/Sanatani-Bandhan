/**
 * phoneRegistry.test.ts — Account Integrity Phase 2 contract.
 * ================================================================
 * Runs the registry service against an in-memory Firestore fake
 * (Map-backed docs; runTransaction executes the callback against a
 * fake transaction, so a conflict throw writes nothing — the same
 * atomicity the real transaction guarantees). Pins the Phase-2 laws:
 *  - normalisePhone yields ONE canonical E.164 per number, across
 *    every accepted written form (BD +880 / IN +91 / intl);
 *  - first saver owns the number; the owner re-claiming refreshes
 *    the card and keeps claimedAt;
 *  - another account's claim throws PhoneClaimConflictError and
 *    leaves the registry untouched;
 *  - demo/anonymous sessions and uid mismatches NEVER claim/release;
 *  - release frees only a number the caller owns;
 *  - lookup fails soft to null (family-link's "not found").
 */
import {
  adminReleasePhone,
  claimPhone,
  isPhoneClaimConflict,
  lookupByPhone,
  normalisePhone,
  PhoneClaimConflictError,
  releasePhone,
  releasePhoneForUid,
  type PhoneRegistryCard,
} from '../phoneRegistry';

/* ------------------------- in-memory Firestore ------------------------ */

const store = new Map<string, Record<string, unknown>>();

interface FakeRef {
  path: string;
}

const snapOf = (ref: FakeRef) => ({
  exists: () => store.has(ref.path),
  data: () => store.get(ref.path),
});

type FakeUser = { uid: string; isAnonymous: boolean } | null;
const g = globalThis as unknown as { __phoneRegUser?: FakeUser };

jest.mock('../../firebase', () => ({
  auth: {
    get currentUser() {
      return (globalThis as unknown as { __phoneRegUser?: FakeUser }).__phoneRegUser ?? null;
    },
  },
  db: {},
}));

jest.mock('firebase/firestore', () => ({
  doc: (_db: unknown, col: string, id: string): FakeRef => ({ path: `${col}/${id}` }),
  getDoc: jest.fn(async (ref: FakeRef) => snapOf(ref)),
  deleteDoc: jest.fn(async (ref: FakeRef) => {
    store.delete(ref.path);
  }),
  runTransaction: jest.fn(async (_db: unknown, cb: (tx: unknown) => Promise<unknown>) => {
    const tx = {
      get: async (ref: FakeRef) => snapOf(ref),
      set: (ref: FakeRef, data: Record<string, unknown>) => {
        store.set(ref.path, { ...data });
      },
    };
    return cb(tx);
  }),
}));

/* ------------------------------- helpers ------------------------------ */

const BD = '+8801712345678';
const card = (name: string, san: string) => ({ displayName: name, universalId: san });

function signIn(uid: string, isAnonymous = false) {
  g.__phoneRegUser = { uid, isAnonymous };
}

beforeEach(() => {
  store.clear();
  g.__phoneRegUser = null;
});

/* ------------------------------ normalise ----------------------------- */

describe('normalisePhone — one canonical E.164', () => {
  it('canonicalises every BD written form to the same +880 number', () => {
    expect(normalisePhone('01712345678')).toBe(BD);
    expect(normalisePhone('+8801712345678')).toBe(BD);
    expect(normalisePhone('8801712345678')).toBe(BD);
    expect(normalisePhone('+880 1712-345678')).toBe(BD);
  });

  it('canonicalises IN forms to +91', () => {
    expect(normalisePhone('9876543210')).toBe('+919876543210');
    expect(normalisePhone('+91 98765 43210')).toBe('+919876543210');
    expect(normalisePhone('09876543210')).toBe('+919876543210');
  });

  it('returns empty for anything not dialable', () => {
    expect(normalisePhone('')).toBe('');
    expect(normalisePhone('123')).toBe('');
    expect(normalisePhone('not a phone')).toBe('');
    expect(normalisePhone(null)).toBe('');
    expect(normalisePhone(undefined)).toBe('');
    expect(normalisePhone(1712345678)).toBe('');
  });
});

/* -------------------------------- claim ------------------------------- */

describe('claimPhone — first saver owns the number', () => {
  it('creates the card for a fresh number', async () => {
    signIn('u1');
    const outcome = await claimPhone('u1', '01712345678', card('Asha', 'SAN-AAAA11'));
    expect(outcome).toBe('claimed');
    const doc = store.get(`phoneRegistry/${BD}`) as unknown as PhoneRegistryCard;
    expect(doc.uid).toBe('u1');
    expect(doc.displayName).toBe('Asha');
    expect(doc.universalId).toBe('SAN-AAAA11');
    expect(doc.claimedAt).toBeGreaterThan(0);
    expect(doc.updatedAt).toBe(doc.claimedAt);
  });

  it('refreshes the card for the owner, preserving claimedAt', async () => {
    signIn('u1');
    await claimPhone('u1', BD, card('Asha', 'SAN-AAAA11'));
    const first = store.get(`phoneRegistry/${BD}`) as unknown as PhoneRegistryCard;
    const outcome = await claimPhone('u1', BD, card('Asha Rani', 'SAN-AAAA11'));
    expect(outcome).toBe('refreshed');
    const after = store.get(`phoneRegistry/${BD}`) as unknown as PhoneRegistryCard;
    expect(after.displayName).toBe('Asha Rani');
    expect(after.claimedAt).toBe(first.claimedAt);
  });

  it('rejects another account with the typed conflict and writes nothing', async () => {
    signIn('u1');
    await claimPhone('u1', BD, card('Asha', 'SAN-AAAA11'));
    const before = { ...store.get(`phoneRegistry/${BD}`) };
    signIn('u2');
    await expect(claimPhone('u2', BD, card('Bimal', 'SAN-BBBB22'))).rejects.toBeInstanceOf(
      PhoneClaimConflictError,
    );
    await expect(claimPhone('u2', BD, card('Bimal', 'SAN-BBBB22'))).rejects.toMatchObject({
      code: 'phone-claim-conflict',
      phone: BD,
    });
    expect(store.get(`phoneRegistry/${BD}`)).toEqual(before);
  });

  it('never claims for an anonymous (demo) session', async () => {
    signIn('demo-uid', true);
    expect(await claimPhone('demo-uid', BD, card('Demo', 'SAN-DEMO00'))).toBe('skipped');
    expect(store.size).toBe(0);
  });

  it('never claims when the session uid differs from the claimant', async () => {
    signIn('someone-else');
    expect(await claimPhone('u1', BD, card('Asha', 'SAN-AAAA11'))).toBe('skipped');
    expect(store.size).toBe(0);
  });

  it('skips silently when signed out or the number is invalid', async () => {
    expect(await claimPhone('u1', BD, card('Asha', 'SAN-AAAA11'))).toBe('skipped');
    signIn('u1');
    expect(await claimPhone('u1', '123', card('Asha', 'SAN-AAAA11'))).toBe('skipped');
    expect(store.size).toBe(0);
  });
});

/* ------------------------------- release ------------------------------ */

describe('releasePhone — only the owner frees a number', () => {
  it('deletes the doc for its owner', async () => {
    signIn('u1');
    await claimPhone('u1', BD, card('Asha', 'SAN-AAAA11'));
    expect(await releasePhone('u1', '01712345678')).toBe(true);
    expect(store.has(`phoneRegistry/${BD}`)).toBe(false);
  });

  it('refuses a non-owner and leaves the doc standing', async () => {
    signIn('u1');
    await claimPhone('u1', BD, card('Asha', 'SAN-AAAA11'));
    signIn('u2');
    expect(await releasePhone('u2', BD)).toBe(false);
    expect(store.has(`phoneRegistry/${BD}`)).toBe(true);
  });

  it('is a no-op for unclaimed numbers and demo sessions', async () => {
    signIn('u1');
    expect(await releasePhone('u1', BD)).toBe(false);
    await claimPhone('u1', BD, card('Asha', 'SAN-AAAA11'));
    signIn('demo-uid', true);
    expect(await releasePhone('demo-uid', BD)).toBe(false);
    expect(store.has(`phoneRegistry/${BD}`)).toBe(true);
  });

  it('releasePhoneForUid frees the profile number before deletion', async () => {
    signIn('u1');
    await claimPhone('u1', BD, card('Asha', 'SAN-AAAA11'));
    await releasePhoneForUid('u1', '01712345678');
    expect(store.has(`phoneRegistry/${BD}`)).toBe(false);
    await expect(releasePhoneForUid('u1', null)).resolves.toBeUndefined();
    await expect(releasePhoneForUid('u1', undefined)).resolves.toBeUndefined();
  });

  it("adminReleasePhone deletes another account's entry (owner desk)", async () => {
    signIn('u1');
    await claimPhone('u1', BD, card('Asha', 'SAN-AAAA11'));
    await adminReleasePhone(BD);
    expect(store.has(`phoneRegistry/${BD}`)).toBe(false);
  });
});

/* ------------------------------- lookup ------------------------------- */

describe('lookupByPhone — family-link reads the card', () => {
  it('finds the owner card from any written form of the number', async () => {
    signIn('u1');
    await claimPhone('u1', BD, card('Asha', 'SAN-AAAA11'));
    signIn('u2');
    const found = await lookupByPhone('01712 345678');
    expect(found?.uid).toBe('u1');
    expect(found?.universalId).toBe('SAN-AAAA11');
    expect(found?.displayName).toBe('Asha');
  });

  it('fails soft to null for unclaimed or invalid numbers', async () => {
    signIn('u2');
    await expect(lookupByPhone(BD)).resolves.toBeNull();
    await expect(lookupByPhone('garbage')).resolves.toBeNull();
    await expect(lookupByPhone('')).resolves.toBeNull();
  });
});

describe('isPhoneClaimConflict', () => {
  it('recognises the typed error and its code-shaped twin', () => {
    expect(isPhoneClaimConflict(new PhoneClaimConflictError(BD))).toBe(true);
    expect(isPhoneClaimConflict({ code: 'phone-claim-conflict' })).toBe(true);
    expect(isPhoneClaimConflict(new Error('nope'))).toBe(false);
    expect(isPhoneClaimConflict(null)).toBe(false);
  });
});
