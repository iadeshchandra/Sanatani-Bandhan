/**
 * demoSadhana.ts — the device-local Daily Sadhana journal for demo
 * workspaces (Audit Batch 1).
 * =====================================================================
 * PersonalSadhanaDesk reads `communities/{wsId}/sadhana_logs` from
 * Firestore. For a demo workspace the read is denied BY THE RULES'
 * OWN DESIGN: the demo branch admits a signed-out visitor or a user
 * whose tenant IS the demo workspace — the anonymous demo user is
 * neither, and there is deliberately no rules change in this batch.
 *
 * The demo's data plane is the device (every other demo surface is
 * state + local snapshots), so the desk's demo mode runs on a
 * localStorage journal keyed by workspace: seeded with a few
 * believable entries relative to "now" on first open, then fully
 * writable — log today's sadhana, like a fellow sadhak's entry —
 * with every action working offline, exactly as the demo promises.
 * Real workspaces keep the Firestore path untouched.
 *
 * Entries carry the SAME shape as the Firestore documents the desk
 * renders ({ uid, userName, japaCount, meditationMins, scriptureRead,
 * isPublic, likes, timestamp }), so demo mode is a drop-in source.
 * The pure functions here own the journal's logic (seed, parse,
 * append, like) so it is unit-testable without a DOM.
 */

export interface DemoSadhanaLog {
  id: string;
  uid: string;
  userName: string;
  japaCount: number;
  meditationMins: number;
  scriptureRead?: string;
  vratFasting?: boolean;
  notes?: string;
  isPublic: boolean;
  likes: string[];
  timestamp: number;
}

const HOUR_MS = 3600000;
const DAY_MS = 86400000;

/** First-open seed: two of the visitor's own recent days and two
 *  public entries from fellow sadhaks, all relative to `now` so the
 *  journal never looks abandoned. */
export function seedDemoSadhanaLogs(
  now: Date,
  myUid: string,
  myName: string
): DemoSadhanaLog[] {
  const t = now.getTime();
  return [
    {
      id: 'demo-sadhana-own-1',
      uid: myUid,
      userName: myName,
      japaCount: 108,
      meditationMins: 20,
      scriptureRead: 'Bhagavad Gita — Chapter 2',
      notes: 'Served prasadam to devotees after morning aarti.',
      isPublic: true,
      likes: [],
      timestamp: t - DAY_MS - 2 * HOUR_MS,
    },
    {
      id: 'demo-sadhana-own-2',
      uid: myUid,
      userName: myName,
      japaCount: 216,
      meditationMins: 30,
      scriptureRead: 'Srimad Bhagavatam — Canto 1',
      isPublic: false,
      likes: [],
      timestamp: t - 3 * DAY_MS - HOUR_MS,
    },
    {
      id: 'demo-sadhana-peer-1',
      uid: 'demo-sadhak-radha',
      userName: 'Radha Devi Dasi',
      japaCount: 1008,
      meditationMins: 45,
      scriptureRead: 'Chaitanya Charitamrita',
      notes: 'Cleaned the temple courtyard before dawn.',
      isPublic: true,
      likes: [],
      timestamp: t - DAY_MS - 5 * HOUR_MS,
    },
    {
      id: 'demo-sadhana-peer-2',
      uid: 'demo-sadhak-gopal',
      userName: 'Gopal Das',
      japaCount: 108,
      meditationMins: 15,
      scriptureRead: 'Ramayana — Ayodhya Kanda',
      isPublic: true,
      likes: [],
      timestamp: t - 2 * DAY_MS - 3 * HOUR_MS,
    },
  ];
}

/**
 * Parse a stored journal. Anything unreadable — missing, corrupt,
 * wrong shape — falls back to the seed, so the demo desk can never
 * present a load error for its own local data.
 */
export function loadDemoSadhanaLogs(
  raw: string | null,
  now: Date,
  myUid: string,
  myName: string
): DemoSadhanaLog[] {
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (entry): entry is DemoSadhanaLog =>
            !!entry &&
            typeof entry === 'object' &&
            typeof (entry as DemoSadhanaLog).id === 'string' &&
            typeof (entry as DemoSadhanaLog).uid === 'string'
        );
      }
    } catch {
      /* corrupt storage — reseed below */
    }
  }
  return seedDemoSadhanaLogs(now, myUid, myName);
}

/** Newest-first append (the journal renders newest first). */
export function appendDemoSadhanaLog(
  logs: readonly DemoSadhanaLog[],
  entry: DemoSadhanaLog
): DemoSadhanaLog[] {
  return [entry, ...logs];
}

/** Toggle one user's like on one entry. Pure: returns a new array. */
export function toggleDemoSadhanaLike(
  logs: readonly DemoSadhanaLog[],
  logId: string,
  uid: string
): DemoSadhanaLog[] {
  return logs.map((log) => {
    if (log.id !== logId) return log;
    const likes = Array.isArray(log.likes) ? log.likes : [];
    return {
      ...log,
      likes: likes.includes(uid)
        ? likes.filter((id) => id !== uid)
        : [...likes, uid],
    };
  });
}

/** The localStorage key for one demo workspace's journal. */
export function demoSadhanaStorageKey(workspaceId: string): string {
  return `sb_demo_sadhana_logs_${workspaceId}`;
}
