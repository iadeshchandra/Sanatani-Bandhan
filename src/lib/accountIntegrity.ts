/**
 * accountIntegrity.ts — Account Integrity Phase 4 (client build).
 * =====================================================================
 * Self-service completion of the Phase 2/3 machinery, plus the two
 * safety-critical account actions a person must be able to do alone:
 *
 *   1. SEE + COMPLETE their integrity state (sign-in ways, phone claim,
 *      Universal Sanatani ID, email-verified honesty) — derivation is
 *      pure (`deriveIntegrityState`); the phone claim reuses Phase 2.
 *   2. UNLINK a sign-in way — never the last one, never without a
 *      fresh re-authentication (`canUnlink` is the guard).
 *   3. GOOGLE REDIRECT FALLBACK decision (`shouldFallbackToRedirect`)
 *      for popup-blocked / in-app-webview environments. The redirect
 *      itself lives in googleAuth.ts; a collision on return routes
 *      through `classifyGoogleReturnError` into the SAME Phase 3
 *      linking sheet.
 *   4. DPDP ERASURE — an enumerated plan (`buildErasurePlan`) executed
 *      in a safe order (`executeErasure`): release the phone claim,
 *      delete what the rules let the owner delete, anonymise the two
 *      identity docs the rules make undeletable (`users/{uid}` and
 *      `sanataniProfiles/{uid}` are `allow delete: if false`), retain
 *      institution/financial records and say so, delete the Auth user
 *      last. Anything client-side Spark cannot erase is a `retain`
 *      step in the plan — named, never silently promised away.
 *
 * Laws held here:
 *  - Anonymous/demo sessions never unlink, never erase, never see the
 *    controls (every entry point re-checks the live session).
 *  - No new collection, no rules change. Every write below was checked
 *    against firestore.rules at build time; the refused-by-design
 *    writes are enumerated as `retain` steps with their rule cited in
 *    NOTES.md for a follow-up rules touch.
 *  - Erasure is best-effort per step but never silent: the executor
 *    collects every failure and the UI reports the count honestly.
 *    The Auth user is deleted only after the data steps ran, so a
 *    mid-erasure failure never strands data behind a dead login the
 *    person can no longer re-authenticate into… except the final
 *    deleteUser itself, which is why re-authentication happens first.
 */
import {
  EmailAuthProvider,
  deleteUser,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  unlink,
  type User,
} from 'firebase/auth';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  updateDoc,
  where,
  type DocumentReference,
  type Query,
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase';
import { linkedWays, extractCollision, type AccountLinkingCollision } from './accountLinking';
import { normalisePhone, releasePhoneForUid } from './phoneRegistry';

/* ------------------------------------------------------------------ */
/* 1. Integrity state (pure derivation)                                */
/* ------------------------------------------------------------------ */

export type PhoneClaimState =
  | 'none' // no phone on the profile
  | 'invalid' // a phone string that is not dialable
  | 'claimed-by-me'
  | 'claimed-by-other'
  | 'unclaimed' // dialable, nobody owns it — the user can claim it
  | 'unknown'; // lookup failed (offline) — never guess

export interface IntegrityState {
  /** Real (non-anonymous) session — controls exist only then. */
  isReal: boolean;
  email: string;
  /** Firebase's own flag, shown as-is. Google accounts arrive verified;
   *  email accounts only after the verification link. Never inferred. */
  emailVerified: boolean;
  ways: string[];
  phone: string; // canonical E.164 or ''
  phoneClaim: PhoneClaimState;
  universalId: string;
}

export function deriveIntegrityState(input: {
  user: User | null;
  profilePhone?: string | null;
  universalId?: string | null;
  /** Owner uid from the registry lookup; undefined = lookup not run/failed. */
  registryOwnerUid?: string | null;
  registryLookupFailed?: boolean;
}): IntegrityState {
  const { user } = input;
  const isReal = !!user && !user.isAnonymous;
  const phone = normalisePhone(input.profilePhone || '');
  let phoneClaim: PhoneClaimState;
  if (!input.profilePhone || !String(input.profilePhone).trim()) phoneClaim = 'none';
  else if (!phone) phoneClaim = 'invalid';
  else if (input.registryLookupFailed || input.registryOwnerUid === undefined) phoneClaim = 'unknown';
  else if (input.registryOwnerUid === null) phoneClaim = 'unclaimed';
  else if (user && input.registryOwnerUid === user.uid) phoneClaim = 'claimed-by-me';
  else phoneClaim = 'claimed-by-other';
  return {
    isReal,
    email: isReal ? user?.email || '' : '',
    emailVerified: isReal ? !!user?.emailVerified : false,
    ways: isReal ? linkedWays(user) : [],
    phone,
    phoneClaim,
    universalId: input.universalId || '',
  };
}

/* ------------------------------------------------------------------ */
/* 2. Unlink a sign-in way                                             */
/* ------------------------------------------------------------------ */

export type UnlinkRefusal = 'not-real' | 'not-linked' | 'last-way';

export function canUnlink(
  user: User | null,
  providerId: string,
): { ok: true } | { ok: false; reason: UnlinkRefusal } {
  if (!user || user.isAnonymous) return { ok: false, reason: 'not-real' };
  const ways = linkedWays(user);
  if (!ways.includes(providerId)) return { ok: false, reason: 'not-linked' };
  if (ways.length <= 1) return { ok: false, reason: 'last-way' };
  return { ok: true };
}

/** Fresh re-authentication before a sensitive account action. Password
 *  accounts re-enter the password; Google accounts re-run the popup.
 *  Throws the raw Firebase error for the shared friendly mapper. */
export async function reauthenticateCurrent(password?: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw new Error('account-integrity: no real signed-in user to re-authenticate');
  }
  const ways = linkedWays(user);
  if (password && ways.includes('password') && user.email) {
    await reauthenticateWithCredential(
      user,
      EmailAuthProvider.credential(user.email, password),
    );
    return;
  }
  if (ways.includes('google.com')) {
    await reauthenticateWithPopup(user, googleProvider);
    return;
  }
  if (ways.includes('password')) {
    // Password account but no password supplied — the UI must ask.
    throw Object.assign(new Error('password required'), {
      code: 'account-integrity/password-required',
    });
  }
  throw new Error('account-integrity: no re-authentication way available');
}

/** Unlink after the guard + a fresh re-authentication (caller runs
 *  `reauthenticateCurrent` immediately before). Returns remaining ways. */
export async function unlinkSignInWay(providerId: string): Promise<string[]> {
  const user = auth.currentUser;
  const guard = canUnlink(user, providerId);
  if (guard.ok === false) {
    const reason: UnlinkRefusal = guard.reason;
    throw Object.assign(new Error(`account-integrity: unlink refused (${reason})`), {
      code: `account-integrity/unlink-${reason}`,
    });
  }
  const updated = await unlink(user as User, providerId);
  return linkedWays(updated);
}

/* ------------------------------------------------------------------ */
/* 3. Google redirect fallback decision                                */
/* ------------------------------------------------------------------ */

/** Popup failures that mean "this environment cannot do popups" — the
 *  redirect flow can. Deliberately NOT included: popup-closed-by-user
 *  and cancelled-popup-request (the person's own choice; the defects-
 *  batch watchdog already recovers the button) and network errors. */
export const REDIRECT_FALLBACK_CODES: readonly string[] = [
  'auth/popup-blocked',
  'auth/operation-not-supported-in-this-environment',
  'auth/web-storage-unsupported',
];

export function shouldFallbackToRedirect(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const code = String((err as { code?: unknown }).code || '');
  return REDIRECT_FALLBACK_CODES.includes(code);
}

export type GoogleReturnOutcome =
  | { kind: 'none' } // no redirect was pending
  | { kind: 'signed-in'; uid: string }
  | { kind: 'collision'; collision: AccountLinkingCollision }
  | { kind: 'error'; error: unknown };

/** Classify a getRedirectResult rejection: a collision goes to the
 *  Phase 3 sheet exactly like a popup collision; anything else is a
 *  plain friendly error. Pure — unit-tested offline. */
export function classifyGoogleReturnError(err: unknown): GoogleReturnOutcome {
  const collision = extractCollision(err);
  if (collision) return { kind: 'collision', collision };
  return { kind: 'error', error: err };
}

/* ------------------------------------------------------------------ */
/* 4. DPDP erasure — plan + executor                                   */
/* ------------------------------------------------------------------ */

export type ErasureAction = 'delete' | 'anonymise' | 'release' | 'retain' | 'local' | 'auth';

export interface ErasureStep {
  /** Stable id for tests/reporting. */
  id: string;
  action: ErasureAction;
  /** Collection or surface the step touches, for the confirm copy/NOTES. */
  target: string;
  /** Dictionary key suffix under surfaces.accountIntegrity for the
   *  confirm-copy line, or '' when the step is not user-listed. */
  copyKey: string;
}

/**
 * The full enumeration, in execution order. `retain` steps perform no
 * write — they exist so the confirm copy and NOTES name exactly what
 * stays and why. Order law: phone release first (while the profile
 * still knows the number), personal deletes next, identity anonymise
 * after (the SAN id doc must outlive the deletes that reference it),
 * local device data, Auth user last.
 */
export function buildErasurePlan(input: {
  uid: string;
  profilePhone?: string | null;
  universalId?: string | null;
}): ErasureStep[] {
  const steps: ErasureStep[] = [];
  if (input.profilePhone && normalisePhone(input.profilePhone)) {
    steps.push({ id: 'release-phone', action: 'release', target: 'phoneRegistry', copyKey: 'erasePhone' });
  }
  steps.push(
    { id: 'delete-public-profile', action: 'delete', target: 'devoteeProfiles/{uid}', copyKey: 'erasePublicProfile' },
    { id: 'delete-private-self', action: 'delete', target: 'sanataniProfiles/{uid}/private/self', copyKey: 'erasePrivate' },
    { id: 'delete-emergency-contacts', action: 'delete', target: 'emergencyContacts/{uid}', copyKey: 'eraseEmergency' },
    { id: 'delete-family-links', action: 'delete', target: 'familyLinks/{uid}', copyKey: 'eraseFamily' },
    { id: 'delete-follows-blocks-mutes', action: 'delete', target: 'follows+blocks+mutes/{uid}/…', copyKey: 'eraseSocialGraph' },
    { id: 'delete-user-follows', action: 'delete', target: 'user_follows/{uid}', copyKey: 'eraseSocialGraph' },
    { id: 'delete-posts-comments', action: 'delete', target: 'sangamPosts+sangamComments (authorUid)', copyKey: 'erasePosts' },
    { id: 'delete-sadhana-shares', action: 'delete', target: 'sadhanaShares (devoteeUid)', copyKey: 'eraseShares' },
    { id: 'delete-vivah-pool', action: 'delete', target: 'vivahPool (uid)', copyKey: 'eraseVivah' },
    { id: 'delete-vda-alias', action: 'delete', target: 'vdaAliases (uid)', copyKey: 'eraseAlias' },
    { id: 'delete-tirtha', action: 'delete', target: 'tirthaVisits+tirthaYatras/{uid}/…', copyKey: 'eraseTirtha' },
    { id: 'delete-notif-prefs-fcm', action: 'delete', target: 'notifications/{uid}/prefs + users/{uid}/fcmTokens', copyKey: 'eraseNotif' },
    { id: 'delete-file-vault', action: 'delete', target: 'fileVault (ownerUid) + chunks', copyKey: 'eraseFiles' },
    { id: 'delete-own-suggestions', action: 'delete', target: 'suggestions (authorId, no supporters)', copyKey: 'eraseSuggestions' },
    { id: 'delete-circle-memberships', action: 'delete', target: 'sangamCircles/*/members/{uid}', copyKey: 'eraseCircles' },
    { id: 'anonymise-users-doc', action: 'anonymise', target: 'users/{uid}', copyKey: 'eraseAnonymise' },
    { id: 'anonymise-sanatani-profile', action: 'anonymise', target: 'sanataniProfiles/{uid}', copyKey: 'eraseAnonymise' },
    // Retained — named honestly, no write attempted. Each is either an
    // institution/financial record or a rules `delete: if false`.
    { id: 'retain-institution-records', action: 'retain', target: 'treasury/donations/bookings/receipts', copyKey: 'retainInstitution' },
    { id: 'retain-memberships', action: 'retain', target: 'workspaceMembers + joinRequests', copyKey: 'retainMembership' },
    { id: 'retain-wallet', action: 'retain', target: 'wallets/{uid} + walletTransactions', copyKey: 'retainWallet' },
    { id: 'retain-chats', action: 'retain', target: 'chats + chatGroups messages', copyKey: 'retainChats' },
    { id: 'retain-professional', action: 'retain', target: 'purohits/jyotishProfiles/marketplaceProviders', copyKey: 'retainProfessional' },
    { id: 'retain-notif-items', action: 'retain', target: 'notifications/{uid}/items', copyKey: 'retainNotifItems' },
    { id: 'clear-local', action: 'local', target: 'device localStorage (sb_* / sanatani_*)', copyKey: 'eraseLocal' },
    { id: 'delete-auth-user', action: 'auth', target: 'Firebase Auth user', copyKey: 'eraseAuth' },
  );
  return steps;
}

export interface ErasureReport {
  completed: string[];
  failed: { id: string; error: string }[];
  retained: string[];
  authDeleted: boolean;
}

/** Operations the executor needs — injectable so the plan/order/failure
 *  accounting is unit-testable without a Firebase backend. */
export interface ErasureOps {
  releasePhone(uid: string, phone: string): Promise<void>;
  deleteDocAt(path: string[]): Promise<void>;
  deleteQuery(q: Query): Promise<number>;
  listQuery(q: Query): Promise<{ id: string; data: Record<string, unknown> }[]>;
  deleteSubcollection(path: string[]): Promise<number>;
  anonymise(path: string[], fields: Record<string, unknown>): Promise<void>;
  clearLocal(uid: string): void;
  deleteAuthUser(): Promise<void>;
}

const PAGE = 200;

async function deleteQueryReal(q: Query): Promise<number> {
  let total = 0;
  for (;;) {
    const snap = await getDocs(query(q, limit(PAGE)));
    if (snap.empty) return total;
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
      total += 1;
    }
    if (snap.size < PAGE) return total;
  }
}

export const realErasureOps: ErasureOps = {
  async releasePhone(uid, phone) {
    await releasePhoneForUid(uid, phone);
  },
  async deleteDocAt(path) {
    await deleteDoc(doc(db, path[0], ...path.slice(1)));
  },
  deleteQuery: deleteQueryReal,
  async listQuery(q) {
    const snap = await getDocs(query(q, limit(PAGE)));
    return snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }));
  },
  async deleteSubcollection(path) {
    return deleteQueryReal(collection(db, path[0], ...path.slice(1)));
  },
  async anonymise(path, fields) {
    const ref: DocumentReference = doc(db, path[0], ...path.slice(1));
    await updateDoc(ref, fields);
  },
  clearLocal(uid) {
    try {
      const keys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && (k.startsWith('sb_') || k.startsWith('sanatani_') || k.includes(uid))) keys.push(k);
      }
      keys.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      /* storage unavailable — nothing to clear */
    }
  },
  async deleteAuthUser() {
    const user = auth.currentUser;
    if (!user) throw new Error('account-integrity: no auth user to delete');
    await deleteUser(user);
  },
};

/**
 * Execute the plan. Caller MUST have re-authenticated immediately
 * before (deleteUser demands a recent login) and confirmed with the
 * typed confirm. Steps run sequentially; a failed step is recorded
 * and execution continues — partial erasure with an honest report
 * beats an aborted erasure with none. The Auth user is deleted last;
 * if that fails (e.g. stale login), `authDeleted` is false and the
 * person can sign in and retry — the data steps are idempotent.
 */
export async function executeErasure(
  input: { uid: string; profilePhone?: string | null; universalId?: string | null },
  ops: ErasureOps = realErasureOps,
): Promise<ErasureReport> {
  const { uid } = input;
  const plan = buildErasurePlan(input);
  const report: ErasureReport = { completed: [], failed: [], retained: [], authDeleted: false };
  const run = async (step: ErasureStep, fn: () => Promise<void>) => {
    try {
      await fn();
      report.completed.push(step.id);
    } catch (err) {
      report.failed.push({
        id: step.id,
        error: String((err as { code?: unknown })?.code || (err as Error)?.message || err),
      });
    }
  };

  for (const step of plan) {
    switch (step.id) {
      case 'release-phone':
        await run(step, () => ops.releasePhone(uid, input.profilePhone || ''));
        break;
      case 'delete-public-profile':
        await run(step, () => ops.deleteDocAt(['devoteeProfiles', uid]));
        break;
      case 'delete-private-self':
        await run(step, () => ops.deleteDocAt(['sanataniProfiles', uid, 'private', 'self']));
        break;
      case 'delete-emergency-contacts':
        await run(step, () => ops.deleteDocAt(['emergencyContacts', uid]));
        break;
      case 'delete-family-links':
        await run(step, () => ops.deleteDocAt(['familyLinks', uid]));
        break;
      case 'delete-follows-blocks-mutes':
        await run(step, async () => {
          await ops.deleteSubcollection(['follows', uid, 'following']);
          await ops.deleteSubcollection(['blocks', uid, 'blocked']);
          await ops.deleteSubcollection(['mutes', uid, 'muted']);
        });
        break;
      case 'delete-user-follows':
        await run(step, () => ops.deleteDocAt(['user_follows', uid]));
        break;
      case 'delete-posts-comments':
        await run(step, async () => {
          await ops.deleteQuery(query(collection(db, 'sangamPosts'), where('authorUid', '==', uid)));
          await ops.deleteQuery(query(collection(db, 'sangamComments'), where('authorUid', '==', uid)));
        });
        break;
      case 'delete-sadhana-shares':
        await run(step, async () => {
          await ops.deleteQuery(query(collection(db, 'sadhanaShares'), where('devoteeUid', '==', uid)));
        });
        break;
      case 'delete-vivah-pool':
        await run(step, async () => {
          await ops.deleteQuery(query(collection(db, 'vivahPool'), where('uid', '==', uid)));
        });
        break;
      case 'delete-vda-alias':
        await run(step, async () => {
          await ops.deleteQuery(query(collection(db, 'vdaAliases'), where('uid', '==', uid)));
        });
        break;
      case 'delete-tirtha':
        await run(step, async () => {
          await ops.deleteSubcollection(['tirthaVisits', uid, 'visits']);
          await ops.deleteSubcollection(['tirthaYatras', uid, 'yatras']);
        });
        break;
      case 'delete-notif-prefs-fcm':
        await run(step, async () => {
          await ops.deleteDocAt(['notifications', uid, 'prefs']);
          await ops.deleteSubcollection(['users', uid, 'fcmTokens']);
        });
        break;
      case 'delete-file-vault':
        await run(step, async () => {
          // Chunks first (they carry the bytes), then the file docs.
          const files = await ops.listQuery(
            query(collection(db, 'fileVault'), where('ownerUid', '==', uid)),
          );
          for (const f of files) {
            await ops.deleteSubcollection(['fileVault', f.id, 'chunks']);
            await ops.deleteDocAt(['fileVault', f.id]);
          }
        });
        break;
      case 'delete-own-suggestions':
        await run(step, async () => {
          // Rules allow author delete only with zero supporters; the
          // rest are retained and named in NOTES.
          const mine = await ops.listQuery(
            query(collection(db, 'suggestions'), where('authorId', '==', uid)),
          );
          for (const s of mine) {
            if ((s.data as { supporterCount?: number }).supporterCount === 0) {
              await ops.deleteDocAt(['suggestions', s.id]);
            }
          }
        });
        break;
      case 'delete-circle-memberships':
        await run(step, async () => {
          await ops.deleteQuery(
            query(collectionGroup(db, 'members'), where('uid', '==', uid)),
          );
        });
        break;
      case 'anonymise-users-doc':
        await run(step, () =>
          ops.anonymise(['users', uid], {
            email: '',
            displayName: '',
            photoURL: '',
            erasedAt: Date.now(),
          }),
        );
        break;
      case 'anonymise-sanatani-profile':
        await run(step, () =>
          ops.anonymise(['sanataniProfiles', uid], {
            displayName: '',
            email: '',
            phone: '',
            city: '',
            homeRegion: '',
            languages: [],
            vdaAlias: '',
            erasedAt: Date.now(),
          }),
        );
        break;
      case 'clear-local':
        await run(step, async () => ops.clearLocal(uid));
        break;
      case 'delete-auth-user':
        await run(step, async () => {
          await ops.deleteAuthUser();
          report.authDeleted = true;
        });
        break;
      default:
        if (step.action === 'retain') report.retained.push(step.id);
        break;
    }
  }
  return report;
}
