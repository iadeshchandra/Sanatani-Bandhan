/**
 * accountLinking.ts — Account Integrity Phase 3 (client build).
 * =====================================================================
 * Email-collision LINKING, client-side only. When a person signs in a
 * second way with an email that already has an account made the first
 * way, Firebase throws `auth/account-exists-with-different-credential`
 * (Google popup) or `auth/email-already-in-use` (email sign-up) — and
 * until now the app showed only a dead-end banner. This module is the
 * shared logic behind the one sheet (`AccountLinkingSheet`) that
 * finishes the job:
 *
 *   1. extract the collision (email + the pending credential, if the
 *      error carried one),
 *   2. ask Firebase which ways the email already has
 *      (`fetchSignInMethodsForEmail`),
 *   3. after the user signs in with the EXISTING way (fresh, inside the
 *      sheet) and explicitly confirms, link the other way with
 *      `linkWithCredential`.
 *
 * Safety (standing, non-negotiable):
 * - Anonymous/demo sessions NEVER link (`canLink` refuses them — the
 *   whole demo runs on anonymous sessions).
 * - The signed-in user's email must match the collision email — never
 *   link across different emails.
 * - The pending credential alone never links anything: a fresh sign-in
 *   with the existing provider always comes first, so
 *   `auth/requires-recent-login` cannot arise.
 * - No Firestore, no new collection, no rules change: this is Firebase
 *   Auth API work only.
 *
 * Console assumption (flagged in NOTES.md, not verifiable in code): the
 * flow only triggers under the SAVED setting Authentication → Settings →
 * User account linking = "Link accounts that use the same email". Under
 * "Create multiple accounts…" the collision error never fires.
 */
import {
  EmailAuthProvider,
  fetchSignInMethodsForEmail,
  linkWithCredential,
  type AuthCredential,
  type User,
} from 'firebase/auth';
import { auth } from '../firebase';

/** The collision the sheet works from. `password` travels in memory only
 *  (signup direction: the password the user just typed) and is cleared
 *  on close / link / decline — never persisted, never logged. */
export interface AccountLinkingCollision {
  email: string;
  /** The credential that collided (Google popup), if the error carried one. */
  pendingCredential?: AuthCredential | null;
  /** Signup direction only: the password just typed in the form. */
  password?: string;
}

/** Sign-in methods Firebase reports for an email. Only these two can be
 *  linked by the sheet; anything else falls back to the plain message. */
export const LINKABLE_METHOD_PASSWORD = 'password';
export const LINKABLE_METHOD_GOOGLE = 'google.com';

export function isLinkableMethod(method: string): boolean {
  return method === LINKABLE_METHOD_PASSWORD || method === LINKABLE_METHOD_GOOGLE;
}

/** Pull a linkable collision out of a thrown auth error, or null when the
 *  error is not a collision. `emailFallback` is the email the caller
 *  already knows (the typed email on sign-up — the email-already-in-use
 *  error carries no email itself). */
export function extractCollision(
  err: unknown,
  emailFallback?: string,
): AccountLinkingCollision | null {
  if (typeof err !== 'object' || err === null) return null;
  const code = String((err as { code?: unknown }).code || '');
  if (code === 'auth/account-exists-with-different-credential') {
    const customData = (err as { customData?: { email?: unknown } }).customData;
    const email =
      (typeof customData?.email === 'string' && customData.email) ||
      (typeof (err as { email?: unknown }).email === 'string' &&
        (err as { email: string }).email) ||
      emailFallback ||
      '';
    if (!email) return null;
    const pendingCredential =
      ((err as { credential?: AuthCredential | null }).credential as
        | AuthCredential
        | null
        | undefined) ?? null;
    return { email, pendingCredential };
  }
  if (code === 'auth/email-already-in-use') {
    const email = emailFallback || '';
    if (!email) return null;
    return { email };
  }
  return null;
}

/** Which ways this email already signs in with. Fail-soft: on any failure
 *  the sheet shows the plain fallback message instead of a dead end. */
export async function fetchExistingMethods(email: string): Promise<string[]> {
  try {
    return await fetchSignInMethodsForEmail(auth, email);
  } catch {
    return [];
  }
}

/** May this user be linked to this email? Real session only, and the
 *  signed-in email must be the collision email. */
export function canLink(user: User | null, email: string): boolean {
  if (!user || user.isAnonymous) return false;
  if (!user.email || !email) return false;
  return user.email.toLowerCase() === email.toLowerCase();
}

/** Link the pending credential (Google direction) to the freshly signed-in
 *  user. Throws when there is no real signed-in user. */
export async function linkPendingCredential(
  pendingCredential: AuthCredential,
): Promise<User> {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw new Error('account-linking: no real signed-in user to link to');
  }
  const linked = await linkWithCredential(user, pendingCredential);
  return linked.user;
}

/** Link an email+password credential (signup direction) to the freshly
 *  signed-in user. Throws when there is no real signed-in user. */
export async function linkEmailPassword(
  email: string,
  password: string,
): Promise<User> {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw new Error('account-linking: no real signed-in user to link to');
  }
  const credential = EmailAuthProvider.credential(email, password);
  const linked = await linkWithCredential(user, credential);
  return linked.user;
}

/** The ways an account can sign in, from the Auth user's provider list —
 *  the read-only row on the Profile tab. Unknown provider ids pass
 *  through untouched (shown as-is, never hidden). */
export function linkedWays(user: User | null): string[] {
  if (!user) return [];
  return (user.providerData || [])
    .map((p) => p?.providerId)
    .filter((id): id is string => typeof id === 'string' && id.length > 0);
}
