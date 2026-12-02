/**
 * phoneRegistry.ts — Account Integrity Phase 2: one phone, one account.
 * =====================================================================
 * The registry is a single Firestore collection, `phoneRegistry/{phone}`,
 * keyed by the phone number in canonical E.164 (see normalisePhone).
 * Each doc is a minimal PUBLIC card written by the number's owner —
 * { uid, displayName, universalId, claimedAt, updatedAt } — so a lookup
 * never needs to read the private profile (`sanataniProfiles` has been
 * self/owner-read only since Batch 0, which is exactly why family-link-
 * by-phone broke and why this registry exists).
 *
 * Laws held here:
 *  - First saver owns the number. A claim is a transaction: absent →
 *    create, mine → refresh the card, another's → PhoneClaimConflictError
 *    and NOTHING is written.
 *  - Demo / anonymous sessions NEVER claim or release: every entry
 *    point re-checks the live Firebase session (a real, non-anonymous
 *    user acting for their own uid) and silently no-ops otherwise.
 *  - Release only ever frees a number the caller actually owns.
 *  - Lookups fail soft to null — "not found" is the honest answer for
 *    an unclaimed, invalid, or unreachable number; never a throw.
 */
import { deleteDoc, doc, getDoc, runTransaction } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { parsePhone } from '../utils/validation';

export const PHONE_REGISTRY_COLLECTION = 'phoneRegistry';

/** The public card stored at phoneRegistry/{phoneE164}. */
export interface PhoneRegistryCard {
  uid: string;
  displayName: string;
  universalId: string;
  /** Epoch millis of the first claim. */
  claimedAt: number;
  /** Epoch millis of the latest claim/refresh. */
  updatedAt: number;
}

/** Typed conflict: the number already belongs to another account. */
export class PhoneClaimConflictError extends Error {
  readonly code = 'phone-claim-conflict' as const;
  /** The contested number, canonical E.164. */
  readonly phone: string;
  constructor(phone: string) {
    super(`Phone number ${phone} is already claimed by another account`);
    this.name = 'PhoneClaimConflictError';
    this.phone = phone;
  }
}

export function isPhoneClaimConflict(err: unknown): err is PhoneClaimConflictError {
  return (
    err instanceof PhoneClaimConflictError ||
    (typeof err === 'object' &&
      err !== null &&
      (err as { code?: unknown }).code === 'phone-claim-conflict')
  );
}

/**
 * Canonical E.164 for a user-typed phone, or '' when the input is not a
 * dialable number. Thin wrapper over the app's one geo-aware parser
 * (utils/validation parsePhone: BD +880 default plan, IN +91, or any
 * full international form) — there is no second normaliser.
 */
export function normalisePhone(input: unknown): string {
  return parsePhone(input).e164;
}

/**
 * True only when the live session is a real (non-anonymous) account
 * acting for `uid` itself. Demo sessions are anonymous Firebase users,
 * so they fail this check by construction.
 */
function isRealSelf(uid: string): boolean {
  const user = auth.currentUser;
  return !!user && !user.isAnonymous && user.uid === uid;
}

function toCard(data: Record<string, unknown> | undefined): PhoneRegistryCard | null {
  if (!data || typeof data.uid !== 'string' || !data.uid) return null;
  return {
    uid: data.uid,
    displayName: typeof data.displayName === 'string' ? data.displayName : '',
    universalId: typeof data.universalId === 'string' ? data.universalId : '',
    claimedAt: typeof data.claimedAt === 'number' ? data.claimedAt : 0,
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 0,
  };
}

export type ClaimOutcome = 'claimed' | 'refreshed' | 'skipped';

/**
 * Claim `rawPhone` for `uid`, transactionally. Resolves 'claimed' for a
 * fresh claim, 'refreshed' when the caller already owned the number
 * (card fields updated, claimedAt preserved), and 'skipped' when the
 * session is not a real self session or the number is not dialable.
 * Throws PhoneClaimConflictError when another account owns the number —
 * in that case nothing is written, and callers must NOT save the phone
 * to the profile.
 */
export async function claimPhone(
  uid: string,
  rawPhone: string,
  card: { displayName: string; universalId: string },
): Promise<ClaimOutcome> {
  const phone = normalisePhone(rawPhone);
  if (!phone || !isRealSelf(uid)) return 'skipped';
  const ref = doc(db, PHONE_REGISTRY_COLLECTION, phone);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();
    if (!snap.exists()) {
      tx.set(ref, {
        uid,
        displayName: card.displayName,
        universalId: card.universalId,
        claimedAt: now,
        updatedAt: now,
      });
      return 'claimed' as const;
    }
    const existing = toCard(snap.data() as Record<string, unknown> | undefined);
    if (existing && existing.uid === uid) {
      tx.set(ref, {
        uid,
        displayName: card.displayName,
        universalId: card.universalId,
        claimedAt: existing.claimedAt || now,
        updatedAt: now,
      });
      return 'refreshed' as const;
    }
    throw new PhoneClaimConflictError(phone);
  });
}

/**
 * Release `rawPhone` if — and only if — it is currently owned by `uid`.
 * Best-effort by contract: resolves true when a doc was deleted, false
 * for every other outcome (not owned, unclaimed, invalid, offline,
 * demo session). Never throws.
 */
export async function releasePhone(uid: string, rawPhone: string): Promise<boolean> {
  const phone = normalisePhone(rawPhone);
  if (!phone || !isRealSelf(uid)) return false;
  try {
    const ref = doc(db, PHONE_REGISTRY_COLLECTION, phone);
    const snap = await getDoc(ref);
    if (!snap.exists()) return false;
    const existing = toCard(snap.data() as Record<string, unknown> | undefined);
    if (!existing || existing.uid !== uid) return false;
    await deleteDoc(ref);
    return true;
  } catch {
    return false;
  }
}

/**
 * Account-deletion hook (Phase 4 erasure will call this): release
 * whatever number `uid`'s profile currently holds, best-effort, before
 * the account goes away. Never throws.
 */
export async function releasePhoneForUid(
  uid: string,
  profilePhone: string | null | undefined,
): Promise<void> {
  if (!profilePhone) return;
  await releasePhone(uid, profilePhone).catch(() => false);
}

/**
 * Look up the owner card for a phone number (any accepted format).
 * Resolves the card, or null when the number is invalid, unclaimed,
 * or unreadable. Never throws — family-link treats null as "not found".
 */
export async function lookupByPhone(rawPhone: string): Promise<PhoneRegistryCard | null> {
  const phone = normalisePhone(rawPhone);
  if (!phone) return null;
  try {
    const snap = await getDoc(doc(db, PHONE_REGISTRY_COLLECTION, phone));
    if (!snap.exists()) return null;
    return toCard(snap.data() as Record<string, unknown> | undefined);
  } catch {
    return null;
  }
}

/**
 * Owner-desk release: delete the registry doc for an exact E.164 id,
 * whoever owns it. The CALLER is responsible for the desk's own gating
 * and confirm step; firestore.rules restrict this delete to the card's
 * owner or SuperAdmin/Owner. Throws on failure so the desk can say so.
 */
export async function adminReleasePhone(phoneE164: string): Promise<void> {
  await deleteDoc(doc(db, PHONE_REGISTRY_COLLECTION, phoneE164));
}
