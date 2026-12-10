/**
 * lib/vivahPool.ts — RULES-FEATURES (F6) the cross-institution Vivah pool.
 * =====================================================================
 * A Vivah profile owner may publish a discovery card to `vivahPool`
 * so candidates from ALLIED institutions can be found across the
 * ecosystem. The card is display-safe BY CONSTRUCTION: the live rules
 * pin the document to exactly the 15 VIVAH_POOL_FIELDS, and no
 * contact field (phone, email, anything) can ever be stored there.
 * Connecting still flows through the candidate's HOME institution,
 * exactly as local Vivah connections do today.
 *
 * Consent: the profile's own `openToAlliedInstitutions` flag is the
 * consent — no flag, no publish (buildPoolCard refuses). Publish and
 * update are owner-only under the rules (uid == caller, doc id ==
 * profileId); unpublishing DELETES the doc.
 *
 * The write shape mirrors the LIVE firestore.rules `vivahPool` block
 * byte-for-byte: hasOnly VIVAH_POOL_FIELDS, born with the flag true,
 * displayName 1–80.
 */
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';
import { ageFromDob, type VivahProfileLike } from './vivahUpgrade';

/* ------------------------------------------------------------------ */
/* Pure model                                                          */
/* ------------------------------------------------------------------ */

/** The 15 storable fields — the rules' VIVAH_POOL_FIELDS(), in order. */
export const POOL_FIELDS = [
  'uid',
  'profileId',
  'displayName',
  'ageBand',
  'gotra',
  'rashi',
  'nakshatra',
  'locationText',
  'photoUrl',
  'verifiedByOrgId',
  'verifiedByOrgName',
  'sourceWorkspaceId',
  'openToAlliedInstitutions',
  'createdAt',
  'updatedAt',
] as const;

export interface PoolCard {
  uid: string;
  profileId: string;
  displayName: string;
  ageBand: string;
  gotra: string;
  rashi: string;
  nakshatra: string;
  locationText: string;
  photoUrl: string;
  verifiedByOrgId: string;
  verifiedByOrgName: string;
  sourceWorkspaceId: string;
  openToAlliedInstitutions: boolean;
  createdAt: number;
  updatedAt: number;
}

/** Age band for the card — a band, never a birth date. */
export function ageBand(dob: string | undefined, now: Date = new Date()): string {
  const age = ageFromDob(dob, now);
  if (age === null) return '';
  if (age < 21) return '18–20';
  if (age <= 25) return '21–25';
  if (age <= 30) return '26–30';
  if (age <= 35) return '31–35';
  if (age <= 40) return '36–40';
  if (age <= 45) return '41–45';
  return '46+';
}

/**
 * Build the exact pool document for a profile. Returns null when
 * publishing would break the contract:
 * - the profile has NOT opted in (openToAlliedInstitutions !== true)
 * - there is no display name (the rules require 1–80 chars)
 * - no caller uid (the rules pin the doc's uid to the caller)
 *
 * `uid` (the caller's Firebase auth uid) and `profileId` (the Vivah
 * profile's own doc id) are passed separately on purpose: the rules
 * pin each one independently, and this app does not assume a devotee
 * id always equals the auth uid.
 */
export function buildPoolCard(input: {
  authUid: string;
  profileId: string;
  profile: VivahProfileLike;
  workspaceId: string;
  workspaceName: string;
  now: number;
  existingCreatedAt?: number;
}): Record<string, unknown> | null {
  const { profile } = input;
  if (profile.openToAlliedInstitutions !== true) return null;
  if (!input.authUid || !input.profileId) return null;
  const displayName = (profile.name || '').trim().slice(0, 80);
  if (!displayName) return null;
  const attestation = profile.verifications?.[0];
  return {
    uid: input.authUid,
    profileId: input.profileId,
    displayName,
    ageBand: ageBand(profile.dob, new Date(input.now)),
    gotra: profile.gotra || '',
    rashi: profile.rashi || '',
    nakshatra: profile.nakshatra || '',
    locationText: profile.location || '',
    photoUrl: profile.photoUrl || '',
    verifiedByOrgId: input.workspaceId,
    verifiedByOrgName: attestation?.institution || input.workspaceName || '',
    sourceWorkspaceId: input.workspaceId,
    openToAlliedInstitutions: true,
    createdAt: input.existingCreatedAt ?? input.now,
    updatedAt: input.now,
  };
}

export function toPoolCard(data: Record<string, unknown>): PoolCard {
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const num = (v: unknown) => (typeof v === 'number' ? v : 0);
  return {
    uid: str(data.uid),
    profileId: str(data.profileId),
    displayName: str(data.displayName),
    ageBand: str(data.ageBand),
    gotra: str(data.gotra),
    rashi: str(data.rashi),
    nakshatra: str(data.nakshatra),
    locationText: str(data.locationText),
    photoUrl: str(data.photoUrl),
    verifiedByOrgId: str(data.verifiedByOrgId),
    verifiedByOrgName: str(data.verifiedByOrgName),
    sourceWorkspaceId: str(data.sourceWorkspaceId),
    openToAlliedInstitutions: data.openToAlliedInstitutions === true,
    createdAt: num(data.createdAt),
    updatedAt: num(data.updatedAt),
  };
}

/** Pool cards from OTHER institutions (the allied view). */
export function alliedCards(cards: readonly PoolCard[], workspaceId: string): PoolCard[] {
  return cards.filter((c) => c.sourceWorkspaceId !== workspaceId);
}

/* ------------------------------------------------------------------ */
/* Firestore I/O                                                       */
/* ------------------------------------------------------------------ */

const poolCol = () => collection(db, 'vivahPool');
const poolDoc = (profileId: string) => doc(db, 'vivahPool', profileId);

/** Publish (or refresh) my pool card. Owner-only under the rules. */
export async function publishPoolCard(card: Record<string, unknown>): Promise<void> {
  await setDoc(poolDoc(String(card.profileId)), card);
}

/** Unpublish = delete the doc (the brief's law; a flag-false doc
 *  would linger unreadable, a deleted one is simply gone). */
export async function unpublishPoolCard(profileId: string): Promise<void> {
  await deleteDoc(poolDoc(profileId));
}

/**
 * The allied pool. The openToAlliedInstitutions == true constraint is
 * REQUIRED: the read rule grants real accounts access only to
 * opted-in cards, so the constraint makes the list provable.
 */
export function subscribePool(cb: (cards: PoolCard[]) => void): Unsubscribe {
  const q = query(poolCol(), where('openToAlliedInstitutions', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => toPoolCard(d.data() as Record<string, unknown>));
      list.sort((a, b) => b.updatedAt - a.updatedAt);
      cb(list);
    },
    (err) => {
      console.warn('[vivahPool] subscribePool error:', err);
      cb([]);
    },
  );
}

/** My own pool card (drives the published state in the profile tab). */
export function subscribeOwnPoolCard(
  profileId: string,
  cb: (card: PoolCard | null) => void,
): Unsubscribe {
  return onSnapshot(
    poolDoc(profileId),
    (snap) => {
      cb(snap.exists() ? toPoolCard(snap.data() as Record<string, unknown>) : null);
    },
    (err) => {
      console.warn('[vivahPool] subscribeOwnPoolCard error:', err);
      cb(null);
    },
  );
}
