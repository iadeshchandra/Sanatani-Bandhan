/**
 * accountIntegrity.test.ts — Account Integrity Phase 4.
 * =====================================================================
 * Pins the pure/decision half: integrity-state derivation (honest
 * phone-claim states), the unlink guard (never the last way, never
 * anonymous), the redirect-fallback decision (blocked/webview only —
 * never popup-closed-by-user), redirect-return classification
 * (collision → Phase 3 sheet), and the DPDP erasure plan + executor
 * accounting (order, retain steps named, failures collected, Auth
 * user last). Network calls run against injected fake ops.
 */
jest.mock('../../firebase', () => ({
  auth: { currentUser: null },
  db: {},
  googleProvider: {},
}));
jest.mock('firebase/auth', () => ({
  EmailAuthProvider: { credential: jest.fn() },
  deleteUser: jest.fn(),
  reauthenticateWithCredential: jest.fn(),
  reauthenticateWithPopup: jest.fn(),
  unlink: jest.fn(),
}));
jest.mock('firebase/firestore', () => ({
  collection: jest.fn((...a: unknown[]) => ({ path: a.slice(1).join('/') })),
  collectionGroup: jest.fn((...a: unknown[]) => ({ group: a[1] })),
  deleteDoc: jest.fn(),
  doc: jest.fn((...a: unknown[]) => ({ path: a.slice(1).join('/') })),
  getDocs: jest.fn(async () => ({ empty: true, size: 0, docs: [] })),
  limit: jest.fn((n: number) => ({ limit: n })),
  query: jest.fn((...a: unknown[]) => ({ q: a })),
  updateDoc: jest.fn(),
  where: jest.fn((...a: unknown[]) => ({ where: a })),
}));

import {
  buildErasurePlan,
  canUnlink,
  classifyGoogleReturnError,
  deriveIntegrityState,
  executeErasure,
  shouldFallbackToRedirect,
  type ErasureOps,
} from '../accountIntegrity';

const fakeUser = (over: Record<string, unknown> = {}) =>
  ({
    isAnonymous: false,
    uid: 'uid-1',
    email: 'devotee@example.com',
    emailVerified: true,
    providerData: [{ providerId: 'google.com' }, { providerId: 'password' }],
    ...over,
  }) as never;

describe('deriveIntegrityState — honest states', () => {
  it('anonymous sessions are not real and expose no ways', () => {
    const s = deriveIntegrityState({
      user: fakeUser({ isAnonymous: true }),
      profilePhone: '9876543210',
      universalId: 'SAN-ABC123',
    });
    expect(s.isReal).toBe(false);
    expect(s.ways).toEqual([]);
    expect(s.email).toBe('');
  });

  it('phone claim states: none / invalid / unclaimed / mine / other / unknown', () => {
    const base = { user: fakeUser(), universalId: 'SAN-ABC123' };
    expect(deriveIntegrityState({ ...base }).phoneClaim).toBe('none');
    expect(
      deriveIntegrityState({ ...base, profilePhone: '12' }).phoneClaim,
    ).toBe('invalid');
    expect(
      deriveIntegrityState({ ...base, profilePhone: '9876543210', registryOwnerUid: null })
        .phoneClaim,
    ).toBe('unclaimed');
    expect(
      deriveIntegrityState({ ...base, profilePhone: '9876543210', registryOwnerUid: 'uid-1' })
        .phoneClaim,
    ).toBe('claimed-by-me');
    expect(
      deriveIntegrityState({ ...base, profilePhone: '9876543210', registryOwnerUid: 'uid-2' })
        .phoneClaim,
    ).toBe('claimed-by-other');
    expect(
      deriveIntegrityState({ ...base, profilePhone: '9876543210', registryLookupFailed: true })
        .phoneClaim,
    ).toBe('unknown');
    // Lookup not run yet is unknown, never a guess.
    expect(
      deriveIntegrityState({ ...base, profilePhone: '9876543210' }).phoneClaim,
    ).toBe('unknown');
  });

  it('emailVerified is Firebase\u2019s flag, never inferred', () => {
    expect(deriveIntegrityState({ user: fakeUser() }).emailVerified).toBe(true);
    expect(
      deriveIntegrityState({ user: fakeUser({ emailVerified: false }) }).emailVerified,
    ).toBe(false);
  });
});

describe('canUnlink — the guard', () => {
  it('allows unlinking one of two ways', () => {
    expect(canUnlink(fakeUser(), 'google.com')).toEqual({ ok: true });
    expect(canUnlink(fakeUser(), 'password')).toEqual({ ok: true });
  });
  it('never unlinks the last remaining way', () => {
    const only = fakeUser({ providerData: [{ providerId: 'google.com' }] });
    expect(canUnlink(only, 'google.com')).toEqual({ ok: false, reason: 'last-way' });
  });
  it('refuses anonymous and unlinked providers', () => {
    expect(canUnlink(fakeUser({ isAnonymous: true }), 'google.com')).toEqual({
      ok: false,
      reason: 'not-real',
    });
    expect(canUnlink(null, 'google.com')).toEqual({ ok: false, reason: 'not-real' });
    expect(canUnlink(fakeUser(), 'phone')).toEqual({ ok: false, reason: 'not-linked' });
  });
});

describe('shouldFallbackToRedirect — blocked environments only', () => {
  it('falls back for popup-blocked and webview codes', () => {
    for (const code of [
      'auth/popup-blocked',
      'auth/operation-not-supported-in-this-environment',
      'auth/web-storage-unsupported',
    ]) {
      expect(shouldFallbackToRedirect({ code })).toBe(true);
    }
  });
  it('never falls back when the person closed the popup themselves', () => {
    for (const code of [
      'auth/popup-closed-by-user',
      'auth/cancelled-popup-request',
      'auth/network-request-failed',
      'auth/account-exists-with-different-credential',
    ]) {
      expect(shouldFallbackToRedirect({ code })).toBe(false);
    }
    expect(shouldFallbackToRedirect(null)).toBe(false);
    expect(shouldFallbackToRedirect(new Error('x'))).toBe(false);
  });
});

describe('classifyGoogleReturnError — collision routes to the sheet', () => {
  it('extracts the collision with its pending credential', () => {
    const pending = { providerId: 'google.com' };
    const out = classifyGoogleReturnError({
      code: 'auth/account-exists-with-different-credential',
      customData: { email: 'devotee@example.com' },
      credential: pending,
    });
    expect(out.kind).toBe('collision');
    if (out.kind === 'collision') {
      expect(out.collision.email).toBe('devotee@example.com');
      expect(out.collision.pendingCredential).toBe(pending);
    }
  });
  it('anything else is a plain error', () => {
    expect(classifyGoogleReturnError({ code: 'auth/network-request-failed' }).kind).toBe('error');
  });
});

describe('buildErasurePlan — enumeration and order', () => {
  const plan = buildErasurePlan({ uid: 'uid-1', profilePhone: '9876543210', universalId: 'SAN-ABC123' });
  const ids = plan.map((s) => s.id);

  it('releases the phone first and deletes the Auth user last', () => {
    expect(ids[0]).toBe('release-phone');
    expect(ids[ids.length - 1]).toBe('delete-auth-user');
  });
  it('anonymises the undeletable identity docs instead of deleting them', () => {
    const anon = plan.filter((s) => s.action === 'anonymise').map((s) => s.target);
    expect(anon).toEqual(['users/{uid}', 'sanataniProfiles/{uid}']);
  });
  it('names every retained surface (institution, wallet, chats, professional…)', () => {
    const retained = plan.filter((s) => s.action === 'retain').map((s) => s.id);
    expect(retained).toEqual([
      'retain-institution-records',
      'retain-memberships',
      'retain-wallet',
      'retain-chats',
      'retain-professional',
      'retain-notif-items',
    ]);
  });
  it('omits the phone step when there is no dialable phone', () => {
    const noPhone = buildErasurePlan({ uid: 'uid-1' });
    expect(noPhone.map((s) => s.id)).not.toContain('release-phone');
  });
  it('every step carries confirm-copy', () => {
    for (const s of plan) expect(s.copyKey.length).toBeGreaterThan(0);
  });
});

describe('executeErasure — accounting with fake ops', () => {
  const makeOps = (failIds: Set<string> = new Set()) => {
    const calls: string[] = [];
    const maybeFail = (id: string) => {
      calls.push(id);
      if (failIds.has(id)) throw Object.assign(new Error('denied'), { code: 'permission-denied' });
    };
    const ops: ErasureOps = {
      releasePhone: async () => maybeFail('release-phone'),
      deleteDocAt: async (path) => maybeFail(`doc:${path.join('/')}`),
      deleteQuery: async () => {
        maybeFail('query');
        return 0;
      },
      listQuery: async () => [],
      deleteSubcollection: async (path) => {
        maybeFail(`sub:${path.join('/')}`);
        return 0;
      },
      anonymise: async (path) => maybeFail(`anon:${path.join('/')}`),
      clearLocal: () => maybeFail('clear-local'),
      deleteAuthUser: async () => maybeFail('delete-auth-user'),
    };
    return { ops, calls };
  };

  it('completes every step, retains named, auth deleted last', async () => {
    const { ops, calls } = makeOps();
    const report = await executeErasure(
      { uid: 'uid-1', profilePhone: '9876543210', universalId: 'SAN-ABC123' },
      ops,
    );
    expect(report.failed).toEqual([]);
    expect(report.authDeleted).toBe(true);
    expect(report.retained).toHaveLength(6);
    expect(calls[0]).toBe('release-phone');
    expect(calls[calls.length - 1]).toBe('delete-auth-user');
    // Identity anonymise happens after personal deletes.
    expect(calls.indexOf('anon:users/uid-1')).toBeGreaterThan(
      calls.indexOf('doc:devoteeProfiles/uid-1'),
    );
  });

  it('a failed step is recorded and execution continues to the Auth delete', async () => {
    const { ops } = makeOps(new Set(['doc:devoteeProfiles/uid-1']));
    const report = await executeErasure({ uid: 'uid-1', profilePhone: '9876543210' }, ops);
    expect(report.failed).toEqual([
      { id: 'delete-public-profile', error: 'permission-denied' },
    ]);
    expect(report.authDeleted).toBe(true);
    expect(report.completed).toContain('anonymise-users-doc');
  });

  it('auth-delete failure leaves authDeleted false for an honest retry', async () => {
    const { ops } = makeOps(new Set(['delete-auth-user']));
    const report = await executeErasure({ uid: 'uid-1' }, ops);
    expect(report.authDeleted).toBe(false);
    expect(report.failed.map((f) => f.id)).toContain('delete-auth-user');
  });
});
