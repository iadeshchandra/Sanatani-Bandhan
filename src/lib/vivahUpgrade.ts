/**
 * vivahUpgrade.ts — the Sanatani Vivah upgrade's pure logic plane.
 * =====================================================================
 * The best-systems matrimony build (research: staging
 * best-systems-research/matrimony.md) extends the EXISTING Vivah data
 * model — `communities/{wsId}/vivah_profiles` + `vivah_connections` —
 * with optional fields. Every rule that matters lives here as a pure
 * function so it is unit-testable without a DOM or Firestore:
 *
 *  - Masking: the desk's masking-until-mutual-connection law, in one
 *    place, reused by the cards, the detail sheet AND the biodata
 *    export (a masked field can never leak through any surface).
 *  - Sagotra: absolute and SILENT — an exclusion computed before any
 *    list is shown, never a stated rejection.
 *  - Preferences-as-shield: a member who falls outside your must-haves
 *    cannot initiate contact with you; the failing criterion is never
 *    revealed to them.
 *  - Screening: profiles carry a review state; pre-existing profiles
 *    (no field) are grandfathered APPROVED so the live pool never
 *    vanishes; new saves enter the desk queue.
 *  - The explained Guna Milan card model: built entirely on the real
 *    Ashtakoot engine (utils/astrology/ashtakoot) — total, all eight
 *    kootas with their underlying values, the named dosha checks with
 *    cancellations noted, and an honest nakshatra-level degradation
 *    when only birth stars are known. No score is ever invented: a
 *    pair that cannot be resolved returns the request state.
 */

import {
  computeAshtakoot,
  birthNakshatra,
  nakshatraIndexFromName,
  rashiIndexFromName,
  ganaOfNakshatra,
  nadiOfNakshatra,
  yoniOfNakshatra,
  varnaOfRashi,
  lordOfRashi,
  bhakootDoshaBetween,
  bhakootCancelledByLords,
  NAKSHATRA_NAMES,
  RASHI_NAMES,
  type AshtakootResult,
} from '../utils/astrology/ashtakoot';

export { NAKSHATRA_NAMES, RASHI_NAMES };

/* ------------------------------------------------------------------ */
/* Extended profile model (all new fields optional — old docs parse)   */
/* ------------------------------------------------------------------ */

export type VivahAttestationKind = 'known-family' | 'gotra' | 'photo';

export interface VivahAttestation {
  kind: VivahAttestationKind;
  /** The desk sevak/admin who performed the check. */
  byUid: string;
  byName: string;
  /** The institution whose desk checked it — badges always name it. */
  institution: string;
  at: number;
}

export type VivahEndorsementStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface VivahEndorsement {
  uid: string;
  name: string;
  note: string;
  status: VivahEndorsementStatus;
  at: number;
}

export interface VivahFragments {
  practice?: string;
  home?: string;
  values?: string;
}

export type VivahFragmentKey = 'practice' | 'home' | 'values';

export interface VivahMustHaves {
  minAge?: number;
  maxAge?: number;
  /** City names, matched case-insensitively as substrings. */
  locations?: string[];
  /** false = only Non-Manglik candidates pass. Default true (any). */
  manglikOk?: boolean;
  /** Education keywords, any-match, case-insensitive substrings. */
  educationKeywords?: string[];
}

export interface VivahPreferences {
  mustHave?: VivahMustHaves;
  niceToHaveNote?: string;
}

export type VivahCreatedFor = 'SELF' | 'SON' | 'DAUGHTER' | 'BROTHER' | 'SISTER' | 'RELATIVE';

export type VivahReviewStatus = 'PENDING' | 'APPROVED' | 'RETURNED';

export interface VivahProfileLike {
  uid: string;
  name?: string;
  gender?: string;
  dob?: string;
  height?: string;
  gotra?: string;
  dosha?: string;
  profession?: string;
  education?: string;
  location?: string;
  bio?: string;
  photoUrl?: string;
  /* Birth & kundli (self-declared from the family kushti, or the
     birth moment used to derive them on-device). */
  birthTime?: string;
  birthPlace?: string;
  nakshatra?: string;
  rashi?: string;
  /* Guardian / authorship. */
  createdFor?: VivahCreatedFor;
  managedByUid?: string;
  managedByName?: string;
  managedByRelation?: string;
  candidateUid?: string;
  /* Fragments (Hinge pattern, family register). */
  fragments?: VivahFragments;
  /* Preferences-as-shield. */
  preferences?: VivahPreferences;
  /* Trust layer. */
  verifications?: VivahAttestation[];
  endorsements?: VivahEndorsement[];
  reviewStatus?: VivahReviewStatus;
  reviewNote?: string;
  openToAlliedInstitutions?: boolean;
  closedAt?: number;
  closedReason?: string;
  updatedAt?: number;
}

/* ------------------------------------------------------------------ */
/* Basics                                                              */
/* ------------------------------------------------------------------ */

export function ageFromDob(dob: string | undefined, now: Date = new Date()): number | null {
  if (!dob) return null;
  const b = new Date(dob + 'T12:00:00');
  if (Number.isNaN(b.getTime())) return null;
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age >= 0 && age < 130 ? age : null;
}

const norm = (s: string | undefined | null) => (s || '').trim().toLowerCase();

/** The sagotra test — one normalised comparison, used everywhere. */
export function isSagotra(a: VivahProfileLike, b: VivahProfileLike): boolean {
  const ga = norm(a.gotra);
  const gb = norm(b.gotra);
  return ga.length > 0 && ga === gb;
}

/** Screening state. A profile with NO reviewStatus predates the
 *  upgrade and is grandfathered APPROVED — the live pool must never
 *  vanish because a field is absent. */
export function reviewStatusOf(p: VivahProfileLike): VivahReviewStatus {
  return p.reviewStatus ?? 'APPROVED';
}

export function isProfileLive(p: VivahProfileLike): boolean {
  return !p.closedAt && reviewStatusOf(p) === 'APPROVED';
}

/** Under review (or returned): the profile may appear only in its
 *  fully-masked essentials form — no fragments, no connect. */
export function isUnderReview(p: VivahProfileLike): boolean {
  const s = reviewStatusOf(p);
  return s === 'PENDING' || s === 'RETURNED';
}

/* ------------------------------------------------------------------ */
/* Masking — the one implementation every surface shares               */
/* ------------------------------------------------------------------ */

export interface VivahMaskedView {
  name: string;
  profession: string;
  location: string;
  education: string;
  photoMasked: boolean;
  revealed: boolean;
}

/**
 * The masking law, pure: until `revealed` (a mutual/accepted
 * connection, or the profile's own operator), the name is reduced to
 * its first letter, profession/location/education are hidden, and the
 * photo stays masked. `hiddenLabel` is the caller's localised
 * "Hidden until connected" string.
 */
export function maskProfileFor(
  p: VivahProfileLike,
  revealed: boolean,
  hiddenLabel: string
): VivahMaskedView {
  if (revealed) {
    return {
      name: p.name || '',
      profession: p.profession || '',
      location: p.location || '',
      education: p.education || '',
      photoMasked: false,
      revealed: true,
    };
  }
  return {
    name: (p.name?.charAt(0) || '') + '********',
    profession: hiddenLabel,
    location: hiddenLabel,
    education: hiddenLabel,
    photoMasked: true,
    revealed: false,
  };
}

/* ------------------------------------------------------------------ */
/* Preferences-as-shield                                               */
/* ------------------------------------------------------------------ */

/**
 * Which of `prefs`' must-haves `candidate` fails — INTERNAL use only
 * (browse filtering by one's own preferences). The shield path below
 * exposes only a boolean, so a blocked member never learns which
 * criterion they failed.
 */
export function mustHaveFailures(
  prefs: VivahPreferences | undefined,
  candidate: VivahProfileLike,
  now: Date = new Date()
): string[] {
  const mh = prefs?.mustHave;
  if (!mh) return [];
  const failures: string[] = [];
  const age = ageFromDob(candidate.dob, now);
  if (mh.minAge !== undefined && (age === null || age < mh.minAge)) failures.push('minAge');
  if (mh.maxAge !== undefined && (age === null || age > mh.maxAge)) failures.push('maxAge');
  if (mh.locations && mh.locations.length > 0) {
    const loc = norm(candidate.location);
    if (!mh.locations.some((l) => loc.includes(norm(l)) && norm(l).length > 0)) failures.push('locations');
  }
  if (mh.manglikOk === false && candidate.dosha && candidate.dosha !== 'None') failures.push('manglik');
  if (mh.educationKeywords && mh.educationKeywords.length > 0) {
    const edu = norm(candidate.education);
    if (!mh.educationKeywords.some((k) => edu.includes(norm(k)) && norm(k).length > 0)) failures.push('education');
  }
  return failures;
}

export function passesMustHaves(
  prefs: VivahPreferences | undefined,
  candidate: VivahProfileLike,
  now: Date = new Date()
): boolean {
  return mustHaveFailures(prefs, candidate, now).length === 0;
}

/**
 * May `viewer` initiate contact with `target`? The shield: if the
 * viewer falls outside the TARGET's must-haves, contact is refused —
 * and the refusal is generic (the desk shows one dignified message;
 * the criterion is never disclosed). Sagotra and non-live targets are
 * refused absolutely. The viewer's OWN preferences do not block here:
 * they filter the viewer's browse list instead.
 */
export function canInitiateContact(
  viewer: VivahProfileLike,
  target: VivahProfileLike,
  now: Date = new Date()
): boolean {
  if (viewer.uid === target.uid) return false;
  if (!isProfileLive(target)) return false;
  if (isSagotra(viewer, target)) return false;
  if (!passesMustHaves(target.preferences, viewer, now)) return false;
  return true;
}

/** Browse visibility for the LIVE pool: live profiles only, sagotra
 *  silently excluded, the viewer's own must-haves silently applied.
 *  Under-review profiles are not in this pool — the desk renders
 *  them separately as masked essentials, and the queue sees all.
 *  Closed profiles are out everywhere. */
export function visibleInBrowse(
  viewer: VivahProfileLike | null,
  target: VivahProfileLike,
  now: Date = new Date()
): boolean {
  if (target.closedAt) return false;
  if (!isProfileLive(target)) return false;
  if (!viewer) return true;
  if (target.uid === viewer.uid) return false;
  if (isSagotra(viewer, target)) return false;
  if (!passesMustHaves(viewer.preferences, target, now)) return false;
  return true;
}

/* ------------------------------------------------------------------ */
/* Trust layer helpers                                                 */
/* ------------------------------------------------------------------ */

export const ATTESTATION_KINDS: VivahAttestationKind[] = ['known-family', 'gotra', 'photo'];

export function attestationOf(p: VivahProfileLike, kind: VivahAttestationKind): VivahAttestation | undefined {
  return (p.verifications || []).find((v) => v.kind === kind);
}

/** Upsert one attestation (one per kind — the latest check stands). */
export function withAttestation(
  p: VivahProfileLike,
  attestation: VivahAttestation
): VivahAttestation[] {
  const rest = (p.verifications || []).filter((v) => v.kind !== attestation.kind);
  return [...rest, attestation];
}

export function approvedEndorsements(p: VivahProfileLike): VivahEndorsement[] {
  return (p.endorsements || []).filter((e) => e.status === 'APPROVED').slice(0, 3);
}

export function pendingEndorsements(p: VivahProfileLike): VivahEndorsement[] {
  return (p.endorsements || []).filter((e) => e.status === 'PENDING');
}

/** Add an endorsement as PENDING (desk reviews before display).
 *  A member may endorse a profile once; re-endorsing updates their note. */
export function withEndorsement(
  p: VivahProfileLike,
  endorsement: VivahEndorsement
): VivahEndorsement[] {
  const rest = (p.endorsements || []).filter((e) => e.uid !== endorsement.uid);
  return [...rest, endorsement];
}

export function withEndorsementStatus(
  p: VivahProfileLike,
  endorserUid: string,
  status: VivahEndorsementStatus
): VivahEndorsement[] {
  return (p.endorsements || []).map((e) => (e.uid === endorserUid ? { ...e, status } : e));
}

/** Dormancy (desk hygiene, display-only): no save in 90+ days. */
export function isDormant(p: VivahProfileLike, now: number = Date.now()): boolean {
  if (!p.updatedAt) return false;
  return now - p.updatedAt > 90 * 24 * 60 * 60 * 1000;
}

/* ------------------------------------------------------------------ */
/* Guardian model                                                      */
/* ------------------------------------------------------------------ */

/** Guardian-managed: created for someone else and still in the
 *  guardian's hands. The guardian may shortlist and note (device-local
 *  private plane) but must never message as the candidate. */
export function isGuardianManaged(p: VivahProfileLike): boolean {
  return !!p.createdFor && p.createdFor !== 'SELF' && !!p.managedByUid && p.managedByUid !== p.candidateUid;
}

/** The operator of a profile in this session: the candidate themself,
 *  or their guardian. A guardian-authored profile often sits under
 *  the GUARDIAN's own uid (they created it while signed in) — the
 *  createdFor/managedBy fields, not the doc id, decide the relation.
 *  Returns 'candidate' | 'guardian' | null. */
export function operatorRelation(
  p: VivahProfileLike,
  userUid: string | undefined
): 'candidate' | 'guardian' | null {
  if (!userUid) return null;
  if (isGuardianManaged(p)) {
    if (p.candidateUid === userUid) return 'candidate';
    if (p.managedByUid === userUid || p.uid === userUid) return 'guardian';
    return null;
  }
  if (p.uid === userUid) return 'candidate';
  if (p.managedByUid === userUid) return 'guardian';
  return null;
}

/** A profile waiting to be claimed by THIS user (hand-over target). */
export function isClaimableBy(p: VivahProfileLike, userUid: string | undefined): boolean {
  return !!userUid && p.candidateUid === userUid && p.uid !== userUid && isGuardianManaged(p);
}

/* ------------------------------------------------------------------ */
/* Fragments                                                           */
/* ------------------------------------------------------------------ */

export const FRAGMENT_KEYS: VivahFragmentKey[] = ['practice', 'home', 'values'];

export function profileFragments(p: VivahProfileLike): Array<{ key: VivahFragmentKey; text: string }> {
  const f = p.fragments || {};
  return FRAGMENT_KEYS
    .map((key) => ({ key, text: (f[key] || '').trim() }))
    .filter((x) => x.text.length > 0);
}

export function hasFragments(p: VivahProfileLike): boolean {
  return profileFragments(p).length > 0;
}

/* ------------------------------------------------------------------ */
/* The explained Guna Milan card model                                 */
/* ------------------------------------------------------------------ */

export interface GunaKootaRow {
  key: 'varna' | 'vashya' | 'tara' | 'yoni' | 'grahaMaitri' | 'gana' | 'bhakoot' | 'nadi';
  score: number;
  max: number;
  /** The two underlying values, for the "values" line (e.g. the two
   *  nakshatras for Tara, the two ganas for Gana). */
  valueA: string;
  valueB: string;
}

export interface GunaDoshaCheck {
  key: 'nadi' | 'bhakoot' | 'manglik';
  present: boolean;
  /** A cancellation applies (named beside the check, never netted
   *  into the score). */
  cancelled: boolean;
  /** The declared values behind a Manglik check (declared data —
   *  the app computes no Mars position). */
  detailA?: string;
  detailB?: string;
}

export interface GunaMilanCard {
  level: 'full' | 'stars' | 'none';
  /** Full: the Ashtakoot total /36. Stars: the four nakshatra-only
   *  kootas /21. None: null — no number is shown at all. */
  total: number | null;
  maxTotal: number;
  rows: GunaKootaRow[];
  doshaChecks: GunaDoshaCheck[];
  starA: string | null;
  starB: string | null;
  rashiA: string | null;
  rashiB: string | null;
}

interface AstroSide {
  nakshatraIndex: number | null;
  rashiIndex: number | null;
}

/** Resolve one side's astro inputs: a full birth moment (date + time)
 *  derives them from the canonical drik engine; otherwise the
 *  profile's self-declared nakshatra/rashi names are resolved. */
function resolveSide(p: VivahProfileLike, tzOffsetMinutes: number): AstroSide {
  if (p.dob && p.birthTime) {
    const b = birthNakshatra(p.dob, p.birthTime, tzOffsetMinutes);
    if (b) return { nakshatraIndex: b.nakshatraIndex, rashiIndex: b.rashiIndex };
  }
  return {
    nakshatraIndex: nakshatraIndexFromName(p.nakshatra),
    rashiIndex: rashiIndexFromName(p.rashi),
  };
}

const starName = (i: number | null) => (i === null ? null : NAKSHATRA_NAMES[i]);
const rashiName = (i: number | null) => (i === null ? null : RASHI_NAMES[i]);

/**
 * Build the explained card for a pair. Directional kootas are written
 * groom-first in the classical tables: when exactly one side is the
 * groom (gender 'MALE'), that side is A. `tzOffsetMinutes` follows
 * the app convention (330 IST default; 360 for Bangladesh).
 */
export function buildGunaMilanCard(
  mine: VivahProfileLike,
  theirs: VivahProfileLike,
  tzOffsetMinutes = 330
): GunaMilanCard {
  const mineIsGroom = (mine.gender || '').toUpperCase() === 'MALE';
  const theirsIsGroom = (theirs.gender || '').toUpperCase() === 'MALE';
  const aProfile = mineIsGroom || !theirsIsGroom ? mine : theirs;
  const bProfile = aProfile === mine ? theirs : mine;

  const A = resolveSide(aProfile, tzOffsetMinutes);
  const B = resolveSide(bProfile, tzOffsetMinutes);

  const base: GunaMilanCard = {
    level: 'none',
    total: null,
    maxTotal: 36,
    rows: [],
    doshaChecks: [],
    starA: starName(A.nakshatraIndex),
    starB: starName(B.nakshatraIndex),
    rashiA: rashiName(A.rashiIndex),
    rashiB: rashiName(B.rashiIndex),
  };

  if (A.nakshatraIndex === null || B.nakshatraIndex === null) return base;

  const manglikCheck: GunaDoshaCheck = {
    key: 'manglik',
    present:
      (aProfile.dosha || 'None') !== 'None' && (bProfile.dosha || 'None') === 'None' ||
      (bProfile.dosha || 'None') !== 'None' && (aProfile.dosha || 'None') === 'None',
    cancelled:
      (aProfile.dosha || 'None') !== 'None' && (bProfile.dosha || 'None') !== 'None',
    detailA: aProfile.dosha || 'None',
    detailB: bProfile.dosha || 'None',
  };

  /* Nakshatra-level (stars) card: Tara, Yoni, Gana, Nadi are pure
     nakshatra functions — score them through the full engine by
     pairing each side with itself for the rashi kootas is NOT done;
     instead the four star kootas are computed directly from the same
     tables via a same-rashi probe and read off individually. */
  if (A.rashiIndex === null || B.rashiIndex === null) {
    // Probe: score the pair with both rashis set to Mesha; only the
    // four nakshatra-determined kootas are read — the rashi kootas of
    // a probe are meaningless and are never shown.
    const probe: AshtakootResult = computeAshtakoot(
      { nakshatraIndex: A.nakshatraIndex, rashiIndex: 0 },
      { nakshatraIndex: B.nakshatraIndex, rashiIndex: 0 }
    );
    const rows: GunaKootaRow[] = [
      { key: 'tara', score: probe.tara, max: 3, valueA: NAKSHATRA_NAMES[A.nakshatraIndex], valueB: NAKSHATRA_NAMES[B.nakshatraIndex] },
      { key: 'yoni', score: probe.yoni, max: 4, valueA: yoniOfNakshatra(A.nakshatraIndex), valueB: yoniOfNakshatra(B.nakshatraIndex) },
      { key: 'gana', score: probe.gana, max: 6, valueA: ganaOfNakshatra(A.nakshatraIndex), valueB: ganaOfNakshatra(B.nakshatraIndex) },
      { key: 'nadi', score: probe.nadi, max: 8, valueA: nadiOfNakshatra(A.nakshatraIndex), valueB: nadiOfNakshatra(B.nakshatraIndex) },
    ];
    return {
      ...base,
      level: 'stars',
      total: rows.reduce((s, r) => s + r.score, 0),
      maxTotal: 21,
      rows,
      doshaChecks: [
        { key: 'nadi', present: probe.nadi === 0, cancelled: false },
        manglikCheck,
      ],
    };
  }

  const r = computeAshtakoot(
    { nakshatraIndex: A.nakshatraIndex, rashiIndex: A.rashiIndex },
    { nakshatraIndex: B.nakshatraIndex, rashiIndex: B.rashiIndex }
  );
  const rows: GunaKootaRow[] = [
    { key: 'varna', score: r.varna, max: 1, valueA: varnaOfRashi(A.rashiIndex), valueB: varnaOfRashi(B.rashiIndex) },
    { key: 'vashya', score: r.vashya, max: 2, valueA: RASHI_NAMES[A.rashiIndex], valueB: RASHI_NAMES[B.rashiIndex] },
    { key: 'tara', score: r.tara, max: 3, valueA: NAKSHATRA_NAMES[A.nakshatraIndex], valueB: NAKSHATRA_NAMES[B.nakshatraIndex] },
    { key: 'yoni', score: r.yoni, max: 4, valueA: yoniOfNakshatra(A.nakshatraIndex), valueB: yoniOfNakshatra(B.nakshatraIndex) },
    { key: 'grahaMaitri', score: r.grahaMaitri, max: 5, valueA: lordOfRashi(A.rashiIndex), valueB: lordOfRashi(B.rashiIndex) },
    { key: 'gana', score: r.gana, max: 6, valueA: ganaOfNakshatra(A.nakshatraIndex), valueB: ganaOfNakshatra(B.nakshatraIndex) },
    { key: 'bhakoot', score: r.bhakoot, max: 7, valueA: RASHI_NAMES[A.rashiIndex], valueB: RASHI_NAMES[B.rashiIndex] },
    { key: 'nadi', score: r.nadi, max: 8, valueA: nadiOfNakshatra(A.nakshatraIndex), valueB: nadiOfNakshatra(B.nakshatraIndex) },
  ];
  const bhakootPresent = bhakootDoshaBetween(A.rashiIndex, B.rashiIndex);
  return {
    ...base,
    level: 'full',
    total: r.total,
    maxTotal: 36,
    rows,
    doshaChecks: [
      { key: 'nadi', present: r.nadi === 0, cancelled: false },
      { key: 'bhakoot', present: bhakootPresent, cancelled: bhakootPresent && bhakootCancelledByLords(A.rashiIndex, B.rashiIndex) },
      manglikCheck,
    ],
  };
}
