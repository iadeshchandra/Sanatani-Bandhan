/**
 * accountLinking.test.ts — Account Integrity Phase 3.
 * =====================================================================
 * Pins the pure half of the linking flow: collision extraction from
 * thrown auth errors, the link guards, and the provider list. The
 * network calls (fetchSignInMethodsForEmail, linkWithCredential) are
 * deliberately NOT covered here — they run against the live Auth
 * service inside the sheet, fail-soft there, and cannot be exercised
 * without a Firebase backend.
 *
 * The Firebase barrel (src/firebase.ts) is ESM and cannot load under
 * the repo's CommonJS jest transform — the Phase 2 precedent
 * (phoneRegistry.test.ts) mocks it the same way. Only the pure
 * functions are exercised here, so the mock never needs a real user.
 */
jest.mock('../../firebase', () => ({
  auth: { currentUser: null },
}));

import {
  canLink,
  extractCollision,
  isLinkableMethod,
  linkedWays,
  LINKABLE_METHOD_GOOGLE,
  LINKABLE_METHOD_PASSWORD,
} from '../accountLinking';

const fakeUser = (over: Record<string, unknown> = {}) => ({
  isAnonymous: false,
  email: 'devotee@example.com',
  providerData: [],
  ...over,
});

describe('accountLinking — extractCollision', () => {
  it('pulls email + pending credential from a Google collision', () => {
    const pending = { providerId: 'google.com' };
    const err = {
      code: 'auth/account-exists-with-different-credential',
      customData: { email: 'devotee@example.com' },
      credential: pending,
    };
    expect(extractCollision(err)).toEqual({
      email: 'devotee@example.com',
      pendingCredential: pending,
    });
  });

  it('falls back to the caller-known email when the error carries none', () => {
    const err = {
      code: 'auth/account-exists-with-different-credential',
      credential: null,
    };
    expect(extractCollision(err, 'typed@example.com')).toEqual({
      email: 'typed@example.com',
      pendingCredential: null,
    });
  });

  it('returns null for a Google collision with no email anywhere', () => {
    const err = { code: 'auth/account-exists-with-different-credential' };
    expect(extractCollision(err)).toBeNull();
  });

  it('builds an email-already-in-use collision from the typed email', () => {
    const err = { code: 'auth/email-already-in-use' };
    expect(extractCollision(err, 'typed@example.com')).toEqual({
      email: 'typed@example.com',
    });
  });

  it('returns null for email-already-in-use with no known email', () => {
    expect(extractCollision({ code: 'auth/email-already-in-use' })).toBeNull();
  });

  it('returns null for non-collision errors and non-objects', () => {
    expect(extractCollision({ code: 'auth/invalid-credential' })).toBeNull();
    expect(extractCollision({ code: 'auth/wrong-password' })).toBeNull();
    expect(extractCollision(null)).toBeNull();
    expect(extractCollision('auth/email-already-in-use')).toBeNull();
    expect(extractCollision(undefined)).toBeNull();
  });
});

describe('accountLinking — isLinkableMethod', () => {
  it('links password and Google only', () => {
    expect(isLinkableMethod(LINKABLE_METHOD_PASSWORD)).toBe(true);
    expect(isLinkableMethod(LINKABLE_METHOD_GOOGLE)).toBe(true);
    expect(isLinkableMethod('phone')).toBe(false);
    expect(isLinkableMethod('facebook.com')).toBe(false);
    expect(isLinkableMethod('')).toBe(false);
  });
});

describe('accountLinking — canLink', () => {
  it('allows a real user whose email matches (case-insensitive)', () => {
    expect(canLink(fakeUser() as never, 'Devotee@Example.com')).toBe(true);
  });

  it('refuses anonymous sessions — the demo must never link', () => {
    expect(
      canLink(fakeUser({ isAnonymous: true }) as never, 'devotee@example.com'),
    ).toBe(false);
  });

  it('refuses a null user', () => {
    expect(canLink(null, 'devotee@example.com')).toBe(false);
  });

  it('refuses when the signed-in email differs from the collision email', () => {
    expect(canLink(fakeUser() as never, 'someone-else@example.com')).toBe(false);
    expect(canLink(fakeUser({ email: null }) as never, 'devotee@example.com')).toBe(false);
  });
});

describe('accountLinking — linkedWays', () => {
  it('lists provider ids in order, skipping blanks', () => {
    const user = fakeUser({
      providerData: [
        { providerId: 'google.com' },
        { providerId: 'password' },
        { providerId: '' },
        null,
      ],
    });
    expect(linkedWays(user as never)).toEqual(['google.com', 'password']);
  });

  it('returns [] for a null user', () => {
    expect(linkedWays(null)).toEqual([]);
  });
});

describe('accountLinking — redirect-return collisions (Phase 4)', () => {
  it('a getRedirectResult collision carries email + pending credential like a popup one', () => {
    const pending = { providerId: 'google.com' };
    const err = {
      code: 'auth/account-exists-with-different-credential',
      customData: { email: 'devotee@example.com' },
      credential: pending,
    };
    const collision = extractCollision(err);
    expect(collision).toEqual({ email: 'devotee@example.com', pendingCredential: pending });
    // The sheet's guard then demands a fresh sign-in as that email.
    expect(canLink(fakeUser() as never, collision!.email)).toBe(true);
    expect(canLink(fakeUser({ email: 'other@example.com' }) as never, collision!.email)).toBe(false);
  });

  it('accepts the err.email variant some SDK paths use', () => {
    const err = {
      code: 'auth/account-exists-with-different-credential',
      email: 'devotee@example.com',
      credential: null,
    };
    expect(extractCollision(err)).toEqual({
      email: 'devotee@example.com',
      pendingCredential: null,
    });
  });
});
