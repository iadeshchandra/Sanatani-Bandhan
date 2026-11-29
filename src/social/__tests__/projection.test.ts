/**
 * Batch-0 — public projection write-through shaping.
 * The projection (devoteeProfiles) is public-read by design, so the
 * patch mirrored from the private sanataniProfiles doc must carry
 * identity fields ONLY, must satisfy the rules pin shape, and must
 * never be able to clobber the user's social choices.
 */
import { profileDoc, projectionPatch, toDevoteeProfile } from '../types';

describe('projectionPatch (Batch-0 write-through)', () => {
  test('builds an identity-only patch within the rules pin key set', () => {
    const p = projectionPatch({
      uid: 'u1',
      displayName: 'Adesh Chandra',
      sanId: 'SAN-ABC123',
      verificationTier: 'REGISTERED',
    });
    expect(p).not.toBeNull();
    expect(Object.keys(p!).sort()).toEqual(
      ['displayName', 'sanId', 'uid', 'updatedAt', 'verificationTier'].sort(),
    );
    // The merge must never carry social-choice or private fields.
    expect(p).not.toHaveProperty('isPublic');
    expect(p).not.toHaveProperty('bio');
    expect(p).not.toHaveProperty('followerCount');
    expect(p).not.toHaveProperty('followingCount');
    expect(p).not.toHaveProperty('email');
    expect(p).not.toHaveProperty('phone');
    expect(p).not.toHaveProperty('gotra');
    expect(p).not.toHaveProperty('city');
  });

  test('returns null for a blank display name (pin requires 1–80 chars)', () => {
    expect(projectionPatch({ uid: 'u1', displayName: '', sanId: 'SAN-ABC123' })).toBeNull();
    expect(projectionPatch({ uid: 'u1', displayName: '   ', sanId: 'SAN-ABC123' })).toBeNull();
  });

  test('trims and truncates like the projection model does', () => {
    const p = projectionPatch({
      uid: 'u1',
      displayName: `  ${'x'.repeat(120)}  `,
      sanId: 'SAN-ABCDEFGHIJKLMNOP',
      avatarUrl: 'https://example.com/a.png',
      verificationTier: 'REGISTERED',
    });
    expect((p!.displayName as string).length).toBe(80);
    expect((p!.sanId as string).length).toBe(20);
    expect(p!.avatarUrl).toBe('https://example.com/a.png');
  });

  test('omits optional fields when absent (no undefined keys written)', () => {
    const p = projectionPatch({ uid: 'u1', displayName: 'Meera', sanId: 'SAN-XYZ789' });
    expect(p).not.toHaveProperty('avatarUrl');
    expect(p).not.toHaveProperty('verificationTier');
  });
});

describe('profileDoc with verificationTier (F1x pin key)', () => {
  test('emits verificationTier only when provided', () => {
    const withTier = profileDoc({
      uid: 'u1', displayName: 'Meera', sanId: 'SAN-XYZ789',
      isPublic: true, verificationTier: 'REGISTERED',
    });
    expect(withTier.verificationTier).toBe('REGISTERED');
    const without = profileDoc({
      uid: 'u1', displayName: 'Meera', sanId: 'SAN-XYZ789', isPublic: true,
    });
    expect(without).not.toHaveProperty('verificationTier');
  });

  test('toDevoteeProfile round-trips the tier and ignores hostile values', () => {
    const p = toDevoteeProfile('u1', {
      displayName: 'Meera', sanId: 'SAN-XYZ789', verificationTier: 'REGISTERED',
    });
    expect(p.verificationTier).toBe('REGISTERED');
    const hostile = toDevoteeProfile('u1', {
      displayName: 'Meera', sanId: 'SAN-XYZ789', verificationTier: 42,
    });
    expect(hostile.verificationTier).toBeUndefined();
  });
});
