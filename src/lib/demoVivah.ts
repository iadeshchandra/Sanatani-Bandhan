/**
 * demoVivah.ts — the device-local Vivah plane for demo workspaces
 * (Audit Batch 1.5).
 * =====================================================================
 * SanataniVivahDesk subscribes to `communities/{wsId}/vivah_profiles`
 * and `communities/{wsId}/vivah_connections` in Firestore. For a demo
 * workspace the read is denied BY THE RULES' OWN DESIGN: the demo
 * branch admits a signed-out visitor or a user whose tenant IS the
 * demo workspace — the anonymous demo user is neither — so the desk
 * landed on its load-error card. (PersonalSadhanaDesk had the same
 * shape and was fixed in Batch 1 via lib/demoSadhana; this is the
 * same pattern for the Vivah desk.)
 *
 * The demo's data plane is the device, so the desk's demo mode runs
 * here: profiles in the desk's EXISTING localStorage cache key
 * (seeded on first open with the same two demo profiles the desk's
 * snapshot-empty branch already used), connections in a sibling key,
 * with save / connect / respond all working locally and offline,
 * exactly as the demo promises. Real workspaces keep the Firestore
 * path untouched.
 *
 * The pure functions here own the plane's logic (seed, parse,
 * upsert, connection map) so it is unit-testable without a DOM.
 */

export interface DemoVivahProfile {
  uid: string;
  name: string;
  gender: string;
  dob: string;
  height: string;
  gotra: string;
  dosha: string;
  profession: string;
  education?: string;
  location: string;
  bio: string;
  photoUrl: string;
  phone?: string;
  updatedAt?: number;
}

export interface DemoVivahConnection {
  id: string;
  fromId: string;
  toId: string;
  status: string; // 'PENDING' | 'ACCEPTED' | 'REJECTED'
  updatedAt: number;
}

/** The profiles key — the SAME key the desk already caches Firestore
 *  snapshots under, so the local plane and the cache never diverge. */
export function demoVivahProfilesKey(workspaceId: string): string {
  return `sb_vivah_profiles_${workspaceId}`;
}

/** The connections key for one demo workspace. */
export function demoVivahConnectionsKey(workspaceId: string): string {
  return `sb_vivah_connections_${workspaceId}`;
}

/** First-open seed: the two demo profiles the desk's snapshot-empty
 *  branch has always shown — one source for both planes now. */
export function seedDemoVivahProfiles(): DemoVivahProfile[] {
  return [
    {
      uid: 'sys-demo-1', name: 'Aarushi Sharma', gender: 'FEMALE', dob: '1995-04-12',
      height: '5\'4"', gotra: 'Bharadwaj', dosha: 'None', profession: 'Software Engineer',
      location: 'Bangalore', bio: 'Looking for a compatible partner.', photoUrl: '',
    },
    {
      uid: 'sys-demo-2', name: 'Vikram Singh', gender: 'MALE', dob: '1992-08-25',
      height: '5\'11"', gotra: 'Kashyap', dosha: 'Manglik', profession: 'Doctor',
      location: 'Delhi', bio: 'Family oriented.', photoUrl: '',
    },
  ];
}

/**
 * Parse stored profiles. Missing, corrupt, wrong-shaped or EMPTY
 * storage falls back to the seed — the same "empty collection shows
 * the demo profiles" behaviour the Firestore path had — so the demo
 * desk can never present a load error for its own local data.
 */
export function loadDemoVivahProfiles(raw: string | null): DemoVivahProfile[] {
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (p): p is DemoVivahProfile =>
            !!p && typeof p === 'object' && typeof (p as DemoVivahProfile).uid === 'string'
        );
        if (valid.length > 0) return valid;
      }
    } catch {
      /* corrupt storage — reseed below */
    }
  }
  return seedDemoVivahProfiles();
}

/** Insert or replace one profile by uid. Pure: returns a new array. */
export function upsertDemoVivahProfile(
  profiles: readonly DemoVivahProfile[],
  profile: DemoVivahProfile
): DemoVivahProfile[] {
  const idx = profiles.findIndex((p) => p.uid === profile.uid);
  if (idx === -1) return [...profiles, profile];
  return profiles.map((p, i) => (i === idx ? profile : p));
}

/** The connection doc id — the desk's sorted-pair join, so a pair
 *  has exactly one connection whichever side created it. */
export function demoVivahConnectionId(a: string, b: string): string {
  return [a, b].sort().join('_');
}

/** Parse stored connections. Missing/corrupt/wrong-shaped reads as
 *  an empty list — a fresh demo simply has no connections yet. */
export function loadDemoVivahConnections(raw: string | null): DemoVivahConnection[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (c): c is DemoVivahConnection =>
        !!c &&
        typeof c === 'object' &&
        typeof (c as DemoVivahConnection).id === 'string' &&
        typeof (c as DemoVivahConnection).fromId === 'string' &&
        typeof (c as DemoVivahConnection).toId === 'string'
    );
  } catch {
    return [];
  }
}

/** Insert or replace one connection by id. Pure: returns a new array. */
export function upsertDemoVivahConnection(
  connections: readonly DemoVivahConnection[],
  connection: DemoVivahConnection
): DemoVivahConnection[] {
  const idx = connections.findIndex((c) => c.id === connection.id);
  if (idx === -1) return [...connections, connection];
  return connections.map((c, i) => (i === idx ? connection : c));
}

/**
 * The desk's connections state shape: a map keyed by the OTHER
 * party's uid, holding only connections that involve `myUid` —
 * exactly what the Firestore subscription built from its snapshot.
 */
export function demoVivahConnectionMap(
  connections: readonly DemoVivahConnection[],
  myUid: string | undefined
): Record<string, DemoVivahConnection> {
  const map: Record<string, DemoVivahConnection> = {};
  for (const c of connections) {
    if (c.fromId === myUid || c.toId === myUid) {
      map[c.fromId === myUid ? c.toId : c.fromId] = c;
    }
  }
  return map;
}
