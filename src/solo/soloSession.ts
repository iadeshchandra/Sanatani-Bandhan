import { doc, getDoc, getDocs, limit, query, collection, setDoc, serverTimestamp, where } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { generateSanataniId, SanataniProfile } from './types';
import { syncPublicProjection } from '../social/devoteeService';
import { claimPhone } from '../lib/phoneRegistry';

/* soloSession — standalone (hook-free) Sanatani profile get-or-mint.
 * =====================================================================
 * Used by SoloContext.ensureProfile AND by the org Header's "My Space"
 * entry (where no SoloProvider is mounted). Single implementation of the
 * mint path so the SAN-XXXXXX spine is identical everywhere.
 */

export interface MintDetails {
  phone?: string;
  city?: string;
  gotra?: string;
  languages?: string[];
  homeRegion?: string;
}

/* ------------------------------------------------------------------ */
/* P0 FIX: Identity continuity hardening (2026-10-16)                  */
/* ------------------------------------------------------------------ */
/* Three layers prevent SAN-XXXXXX churn:                              */
/* 1. Concurrency guard: in-flight mints are shared, never duplicated. */
/* 2. localStorage cache: a minted-but-unsynced profile is reused      */
/*    across reloads instead of minting fresh.                         */
/* 3. Never mint for 'anon': anonymous sessions get a provisional      */
/*    profile with no SAN ID (Firestore rules would deny the write).   */

// In-flight mint promises by uid — StrictMode double-effects and rapid
// remounts share the same promise instead of minting twice.
const inflightMints = new Map<string, Promise<SanataniProfile>>();

const cacheKey = (uid: string) => `sanatani_profile_${uid}`;

function readCachedProfile(uid: string): SanataniProfile | null {
  try {
    const raw = localStorage.getItem(cacheKey(uid));
    if (!raw) return null;
    const p = JSON.parse(raw) as SanataniProfile;
    if (p?.uid === uid && typeof p?.id === 'string' && p.id.startsWith('SAN-')) {
      return p;
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedProfile(uid: string, profile: SanataniProfile): void {
  try {
    localStorage.setItem(cacheKey(uid), JSON.stringify(profile));
  } catch {
    /* storage unavailable — non-fatal */
  }
}

/* ------------------------------------------------------------------ */
/* F3 (Test #3 finding #14): the device demo identity.                 */
/* ------------------------------------------------------------------ */
/* Demo sessions run on ANONYMOUS Firebase users, and signing out     */
/* destroys the anonymous session — the next demo entry mints a NEW   */
/* anonymous uid, so the uid-keyed cache and Firestore doc above both */
/* miss and the visitor's demo pass showed a brand-new SAN ID on      */
/* every sign-out/in (SAN-VW4B8X → SAN-VWSVYW → SAN-E763KN in one     */
/* test sitting). A demo identity is a SAMPLE by definition, so it    */
/* lives on the device only: one localStorage-backed demo profile,    */
/* minted once per device and reused across every demo session. It is */
/* NEVER written to Firestore — the real registry stays clean, and    */
/* anonymous writes there are rules-denied anyway.                    */
const DEMO_PROFILE_KEY = 'sb_demo_sanatani_profile';

function readDemoProfile(): SanataniProfile | null {
  try {
    const raw = localStorage.getItem(DEMO_PROFILE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as SanataniProfile;
    if (typeof p?.id === 'string' && p.id.startsWith('SAN-')) return p;
    return null;
  } catch {
    return null;
  }
}

function writeDemoProfile(profile: SanataniProfile): void {
  try {
    localStorage.setItem(DEMO_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    /* storage unavailable — the demo ID may churn; never fatal */
  }
}

/** True when the live Firebase session is an anonymous (demo) one
 *  AND it is the session this uid belongs to. */
function isAnonymousSessionFor(uid: string): boolean {
  const current = auth.currentUser;
  return !!current && current.isAnonymous && current.uid === uid;
}

export async function fetchSanataniProfile(uid: string): Promise<SanataniProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'sanataniProfiles', uid));
    if (!snap.exists()) return null;
    const profile = { id: snap.id, ...(snap.data() as any) } as SanataniProfile;
    // Gotra lives in the owner-only private subcollection (never public).
    // Merge it client-side so the profile shape is unchanged for callers.
    try {
      const priv = await getDoc(doc(db, 'sanataniProfiles', uid, 'private', 'self'));
      if (priv.exists()) {
        const g = (priv.data() as any).gotra;
        if (g) profile.gotra = g;
      }
    } catch {
      /* private doc unreadable offline — public profile still usable */
    }
    // Batch-0 write-through (organic backfill): every successful self
    // fetch refreshes the public devoteeProfiles projection, so the
    // installed base gains one without a migration script. Best-effort.
    void syncPublicProjection(uid, {
      displayName: profile.displayName,
      sanId: profile.id,
      verificationTier: profile.verificationTier,
    });
    return profile;
  } catch {
    return null; // offline or denied — caller falls back to local mint
  }
}

/**
 * Provisional solo profile for session switching (org / purohit / jyotish
 * → Personal). Mirrors the org Header's "My Space" pattern: the
 * SoloProvider lazy-mints the real SAN-XXXXXX on mount (get-or-create,
 * never duplicates). Works for Firebase users and local demo sessions.
 */
export function provisionalSoloProfile(): SanataniProfile {
  return {
    id: 'SAN-PENDING',
    uid: '__pending__',
    displayName: '',
    languages: [],
    verificationTier: 'REGISTERED',
    roles: {},
    createdAt: Date.now(),
    updatedAt: Date.now(),
  } as SanataniProfile;
}

/**
 * QUEUED #50 (audit D11a): a provisional profile is a PLACEHOLDER for
 * the session switch, never an identity. Surfaces must treat it as
 * "identity still loading" — the audited bug rendered its literal
 * 'SAN-PENDING' id and empty name in the solo header/greeting after
 * returning from an org, until some later navigation re-hydrated the
 * real profile.
 */
export function isProvisionalProfile(
  p: { id?: string; uid?: string } | null | undefined,
): boolean {
  return !p || p.id === 'SAN-PENDING' || p.uid === '__pending__';
}

/**
 * Synchronous read of the locally cached real profile (the continuity
 * cache mintOrFetchSanataniProfile maintains). Lets the solo shell
 * hydrate the user's actual SAN-XXXXXX + name instantly on return
 * while the Firestore refresh verifies it in the background.
 */
export function getCachedSanataniProfile(uid: string): SanataniProfile | null {
  if (!uid || uid === 'anon') return null;
  const cached = readCachedProfile(uid);
  if (cached) return cached;
  // F3 (#14): an anonymous (demo) session's uid changes every
  // sign-in, so its uid-keyed cache always misses — fall back to the
  // device demo profile so the shell hydrates the SAME demo identity.
  if (isAnonymousSessionFor(uid)) {
    const demo = readDemoProfile();
    if (demo) return { ...demo, uid };
  }
  return null;
}

/**
 * Get-or-create the Sanatani profile. Never duplicates: an existing profile
 * is returned as-is. Offline → mints locally, marked unsynced.
 *
 * P0 hardening: concurrent calls for the same uid share one promise;
 * a locally-cached profile is reused if Firestore is unreachable;
 * 'anon' uids never mint (they would fail Firestore rules).
 */
export async function mintOrFetchSanataniProfile(
  uid: string,
  fallbackName = '',
  email = '',
  details: MintDetails = {}
): Promise<SanataniProfile> {
  // Anonymous sessions never get a real SAN ID.
  if (!uid || uid === 'anon') {
    return provisionalSoloProfile();
  }

  // F3 (#14): a live ANONYMOUS Firebase session (the demo) gets the
  // device demo profile instead — get-or-mint once per device, kept
  // in localStorage only, never written to Firestore. The returned
  // copy is re-keyed to THIS session's uid; the stored profile (and
  // its SAN ID) is the device's one demo identity across sessions.
  if (isAnonymousSessionFor(uid)) {
    const existingDemo = readDemoProfile();
    if (existingDemo) {
      // Mirror the main path's name backfill, device-locally.
      const trimmedFallback = (fallbackName || '').trim();
      if (trimmedFallback && !existingDemo.displayName?.trim()) {
        const updated = { ...existingDemo, displayName: trimmedFallback, updatedAt: Date.now() };
        writeDemoProfile(updated);
        return { ...updated, uid };
      }
      return { ...existingDemo, uid };
    }
    const mintedDemo: SanataniProfile = {
      id: generateSanataniId(),
      uid,
      displayName: fallbackName,
      email: email || undefined,
      phone: details.phone || undefined,
      city: details.city || undefined,
      gotra: details.gotra || undefined,
      languages: details.languages || [],
      homeRegion: details.homeRegion || undefined,
      verificationTier: 'REGISTERED',
      roles: {},
      synced: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    writeDemoProfile(mintedDemo);
    return mintedDemo;
  }

  // Concurrency guard: share in-flight mint.
  const inflight = inflightMints.get(uid);
  if (inflight) return inflight;

  const promise = (async (): Promise<SanataniProfile> => {
    // 1. Firestore is the source of truth.
    const existing = await fetchSanataniProfile(uid);
    if (existing) {
      // FIX (2026-10-17): Backfill display name. SoloContext.refresh() mints
      // the profile on mount with no name; the signup form then calls
      // ensureProfile with the user's name, but the existing profile was
      // returned as-is, leaving the name permanently empty. If we have a
      // name now and the stored profile doesn't, update it.
      const trimmedFallback = (fallbackName || '').trim();
      if (trimmedFallback && !existing.displayName?.trim()) {
        const updated = { ...existing, displayName: trimmedFallback, updatedAt: Date.now() };
        writeCachedProfile(uid, updated);
        try {
          await setDoc(
            doc(db, 'sanataniProfiles', uid),
            { displayName: trimmedFallback, updatedAt: serverTimestamp() },
            { merge: true }
          );
          updated.synced = true;
          writeCachedProfile(uid, updated);
          void syncPublicProjection(uid, {
            displayName: trimmedFallback,
            sanId: existing.id,
            verificationTier: existing.verificationTier,
          });
        } catch {
          /* offline — cached copy carries the name for this session */
        }
        return updated;
      }
      writeCachedProfile(uid, existing);
      return existing;
    }

    // 2. No Firestore doc — reuse a locally cached profile if we minted
    //    one before (e.g. the earlier write failed). This prevents ID
    //    churn across reloads when Firestore is unreachable.
    const cached = readCachedProfile(uid);
    if (cached) {
      // FIX (2026-10-17): Backfill display name on the cached copy too.
      const trimmedFallback = (fallbackName || '').trim();
      if (trimmedFallback && !cached.displayName?.trim()) {
        cached.displayName = trimmedFallback;
        cached.updatedAt = Date.now();
      }
      // Best-effort: try to persist the cached profile now.
      try {
        const { gotra: _g, ...publicCached } = cached as any;
        await setDoc(doc(db, 'sanataniProfiles', uid), {
          ...publicCached,
          updatedAt: serverTimestamp(),
        });
        cached.synced = true;
        writeCachedProfile(uid, cached);
        void syncPublicProjection(uid, {
          displayName: cached.displayName,
          sanId: cached.id,
          verificationTier: cached.verificationTier,
        });
      } catch {
        /* still offline — keep using the cached ID */
      }
      return cached;
    }

    // 3. Truly new — mint fresh.
    const minted: SanataniProfile = {
      id: generateSanataniId(),
      uid,
      displayName: fallbackName,
      email: email || undefined,
      phone: details.phone || undefined,
      city: details.city || undefined,
      gotra: details.gotra || undefined,
      languages: details.languages || [],
      homeRegion: details.homeRegion || undefined,
      verificationTier: 'REGISTERED',
      roles: {},
      synced: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    // Best-effort cloud mint with uniqueness loop on the SAN id.
    // Batch-0: the probe queries the PUBLIC projection (devoteeProfiles
    // .sanId) — sanataniProfiles is self-read since F1, so probing it
    // would always be denied; the projection is the public registry.
    let sanataniId = minted.id;
    try {
      for (let attempt = 0; attempt < 8; attempt++) {
        const candidate = generateSanataniId();
        const probe = await getDocs(
          query(collection(db, 'devoteeProfiles'), where('sanId', '==', candidate), limit(1))
        );
        if (probe.empty) {
          sanataniId = candidate;
          break;
        }
      }
    } catch {
      /* uniqueness probe unavailable — the doc-ID (Firebase UID) is already globally unique */
    }
    minted.id = sanataniId;

    // Cache locally FIRST so even if the Firestore write fails, reloads
    // reuse this ID instead of minting fresh.
    writeCachedProfile(uid, minted);

    // The write is ESSENTIAL for identity continuity.
    try {
      // Gotra is sensitive: it NEVER goes in the public profile doc.
      const { gotra, ...publicMint } = minted as any;
      await setDoc(doc(db, 'sanataniProfiles', uid), {
        ...publicMint,
        email: minted.email || null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (gotra) {
        await setDoc(doc(db, 'sanataniProfiles', uid, 'private', 'self'), {
          gotra,
          updatedAt: serverTimestamp(),
        });
      }
      minted.synced = true;
      writeCachedProfile(uid, minted);
      // Account Integrity Phase 2: a fresh mint carrying a phone claims
      // the number best-effort (first saver owns it). Never blocks the
      // mint — a conflict leaves the first owner in place, and an
      // offline failure retries at the first interactive profile save.
      if (minted.phone) {
        void claimPhone(uid, minted.phone, {
          displayName: minted.displayName,
          universalId: minted.id,
        }).catch(() => undefined);
      }
      // Batch-0 write-through: a fresh mint publishes its public
      // projection in the same breath (chat/referral lookups read it).
      void syncPublicProjection(uid, {
        displayName: minted.displayName,
        sanId: minted.id,
        verificationTier: minted.verificationTier,
      });
    } catch (e: any) {
      // Visible error logging with Firestore error code — not just warn.
      console.error('[soloSession] Firestore setDoc FAILED:', {
        code: e?.code || 'unknown',
        message: e?.message || String(e),
        uid,
        docPath: `sanataniProfiles/${uid}`,
      });
      /* offline or denied — localStorage cache keeps the ID stable */
    }
    return minted;
  })();

  inflightMints.set(uid, promise);
  try {
    return await promise;
  } finally {
    inflightMints.delete(uid);
  }
}
