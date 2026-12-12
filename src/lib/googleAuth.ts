/**
 * googleAuth.ts — shared Google sign-in helper (Membership sprint).
 * =====================================================================
 * Single entry point for "Continue with Google" across PortalLogin
 * (login + signup views) and the purohit signup form.
 *
 * SECURITY (H-11 precedent): a Google sign-in NEVER self-grants a privileged
 * role. The `users/{uid}` doc is created with identity fields only (no
 * `role`/`workspaceId` — the rules forbid clients from writing those).
 * Role resolves to Devotee by default, or Trustee for the recorded creator
 * of a workspace (workspaces/{id}.createdBy), exactly like the email flow.
 *
 * IMPORTANT — Firebase Console prerequisite (cannot be done in code):
 *   Authentication → Sign-in method → Google → Enable.
 * If it is not enabled, signInWithPopup throws `auth/operation-not-allowed`.
 * We surface a clear message AND a console warning pointing at the console.
 */
import { getRedirectResult, signInWithPopup, signInWithRedirect, type User } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, googleProvider, db } from '../firebase';

export interface GoogleAuthResult {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  /** True when we created the users/{uid} identity doc just now. */
  isNewUser: boolean;
}

/**
 * Error WORDS no longer live here (World-Readiness B4): the old
 * English-only message helper's default branch passed the raw SDK
 * message to the screen. Google failures are rendered by the caller
 * through the ONE shared mapper — `friendlyAuthErrorKey` in
 * `src/lib/friendlyAuthError.ts` — in the user's chosen language.
 */

export async function signInWithGoogle(): Promise<GoogleAuthResult> {
  let cred;
  try {
    cred = await signInWithPopup(auth, googleProvider);
  } catch (err: any) {
    if (err?.code === 'auth/operation-not-allowed') {
      // Cannot be fixed in code — the Firebase Console toggle is required.
      console.warn(
        '[GoogleAuth] auth/operation-not-allowed: enable Google sign-in in the ' +
          'Firebase Console → Authentication → Sign-in method → Google. ' +
          'No code change is needed once it is enabled.'
      );
    }
    throw err;
  }

  return finalizeGoogleUser(cred.user);
}

/**
 * Account Integrity Phase 4 — redirect fallback. When the popup cannot
 * open (blocked / in-app webview), the button calls this instead: the
 * intent (which surface asked) is stashed in sessionStorage and the
 * whole page navigates to Google. On return, `GoogleRedirectReturn`
 * (mounted at the app root) consumes the result exactly once; a
 * collision there opens the same Phase 3 linking sheet as a popup
 * collision. The popup path above is untouched.
 */
export const GOOGLE_REDIRECT_INTENT_KEY = 'sb_google_redirect_intent';

export interface GoogleRedirectIntent {
  mode: string;
  at: number;
}

export async function signInWithGoogleRedirect(mode: string): Promise<void> {
  try {
    window.sessionStorage.setItem(
      GOOGLE_REDIRECT_INTENT_KEY,
      JSON.stringify({ mode, at: Date.now() } satisfies GoogleRedirectIntent),
    );
  } catch {
    /* storage unavailable — redirect still works, intent is advisory */
  }
  await signInWithRedirect(auth, googleProvider);
}

export function readGoogleRedirectIntent(): GoogleRedirectIntent | null {
  try {
    const raw = window.sessionStorage.getItem(GOOGLE_REDIRECT_INTENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoogleRedirectIntent>;
    return typeof parsed.mode === 'string'
      ? { mode: parsed.mode, at: typeof parsed.at === 'number' ? parsed.at : 0 }
      : null;
  } catch {
    return null;
  }
}

export function clearGoogleRedirectIntent(): void {
  try {
    window.sessionStorage.removeItem(GOOGLE_REDIRECT_INTENT_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Consume a pending redirect result. Resolves null when no redirect
 * was pending (the normal boot). Throws the raw Firebase error on a
 * failed return — including the Phase 3 collision error, whose
 * pending credential the linking sheet needs.
 */
export async function consumeGoogleRedirectResult(): Promise<GoogleAuthResult | null> {
  const cred = await getRedirectResult(auth);
  if (!cred) return null;
  return finalizeGoogleUser(cred.user);
}

async function finalizeGoogleUser(fbUser: User): Promise<GoogleAuthResult> {
  const uid = fbUser.uid;

  // Identity-only doc. No `role` / `workspaceId` / `membership` keys — the
  // Firestore rules forbid clients from writing privilege or tenant claims
  // (H-11). Role defaults to Devotee in-memory; workspace creators resolve
  // to Trustee via workspaces/{id}.createdBy at login, like email users.
  let isNewUser = false;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        email: fbUser.email || '',
        displayName: fbUser.displayName || '',
        photoURL: fbUser.photoURL || '',
        provider: 'google',
        createdAt: serverTimestamp(),
      });
      isNewUser = true;
    }
  } catch (docErr) {
    // Identity doc write is best-effort (offline / rules hiccup). The auth
    // session itself is valid; the app treats missing docs as new Devotees.
    console.warn('[GoogleAuth] users-doc upsert failed (non-fatal):', docErr);
  }

  return {
    uid,
    email: fbUser.email || '',
    displayName: fbUser.displayName || 'Sanatani Devotee',
    photoURL: fbUser.photoURL || '',
    isNewUser,
  };
}
