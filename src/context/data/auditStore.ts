/**
 * auditStore.ts — Firestore adapter for the master audit stream
 * (policy in ./auditWriter.ts, chain math in src/lib/auditChain.ts).
 *
 * Writes use the data layer's own mechanism: a direct `setDoc` on
 * the persistence-enabled Firestore client (multi-tab IndexedDB
 * persistence queues it offline, exactly like every other DataContext
 * write), payload through stripUndefinedDeep (#45 law). The document
 * additionally carries `serverAt` (serverTimestamp) — the
 * server-resolved commit time beside the device `createdAt` that the
 * hash binds (research §2: log offline-queued actions with BOTH
 * device creation time and server sync time).
 *
 * Rules contract (prepared with this batch, owner-approved flow):
 * auditEvents — create by a workspace member with
 * actorUid == request.auth.uid (no impersonation); update/delete
 * NEVER (append-only); read by finance/oversight roles of the
 * workspace (demoPublicRead for demo sandboxes).
 *
 * Query shapes avoid composite-index requirements where possible:
 * entity history uses equality filters only (Firestore serves
 * multi-equality from single-field indexes) and sorts client-side;
 * workspace/desk reads try (workspaceId + seq) ordering and fall
 * back to an equality scan + client sort when the composite index
 * has not been built yet, so the desk degrades honestly instead of
 * erroring.
 *
 * Batch 1.5: DEMO_ workspaces never touch this Firestore path at
 * all. Their reads are denied by the rules' design (oversight-role
 * read; the anonymous demo user holds none) and their events belong
 * to the device-local trail (./demoAuditStore.ts) — the recorder
 * facade below routes DEMO_ reports there, and the fetch functions
 * serve DEMO_ reads from there, so the desk shows the demo's real
 * events instead of an unavailable-stream error.
 */

import {
  collection,
  doc,
  getDocs,
  limit as fsLimit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { AuditEvent, AuditEventInput } from '../../lib/auditChain';
import { stripUndefinedDeep } from './firestoreDoc';
import {
  AuditRecorder,
  type AuditChainHead,
  type AuditStore,
} from './auditWriter';
import {
  demoAuditChainSlice,
  demoAuditEntityEvents,
  localAuditStore,
  recentDemoAuditEvents,
} from './demoAuditStore';

const COLLECTION = 'auditEvents';

/** Cap for one verification pass — disclosed to the caller so the
 *  desk can say exactly how much of the chain was verified. */
export const VERIFY_CAP = 5000;

export const firestoreAuditStore: AuditStore = {
  async readChainHead(workspaceId: string): Promise<AuditChainHead | null> {
    try {
      const snap = await getDocs(
        query(
          collection(db, COLLECTION),
          where('workspaceId', '==', workspaceId),
          orderBy('seq', 'desc'),
          fsLimit(1)
        )
      );
      if (snap.empty) return null;
      const d = snap.docs[0].data() as AuditEvent;
      return { seq: d.seq, hash: d.hash };
    } catch {
      // Composite index not built yet (or offline with an empty
      // cache): fall back to an equality scan for the max seq.
      const snap = await getDocs(
        query(collection(db, COLLECTION), where('workspaceId', '==', workspaceId))
      );
      let head: AuditChainHead | null = null;
      snap.forEach((docSnap) => {
        const d = docSnap.data() as AuditEvent;
        if (!head || (d.seq ?? -1) > head.seq) head = { seq: d.seq, hash: d.hash };
      });
      return head;
    }
  },

  async appendEvent(event: AuditEvent): Promise<void> {
    await setDoc(
      doc(db, COLLECTION, event.id),
      stripUndefinedDeep({ ...event, serverAt: serverTimestamp() })
    );
  },
};

const firestoreAuditRecorder = new AuditRecorder(firestoreAuditStore);

/** Batch 1.5: the demo recorder — allowDemo, backed ONLY by the
 *  device-local store, so demo events are chained and kept on the
 *  device and never reach Firestore. */
const demoAuditRecorder = new AuditRecorder(localAuditStore, {
  allowDemo: true,
});

/**
 * The session-wide recorder singleton the commit points report to.
 * Batch 1.5: a thin routing facade — DEMO_ reports go to the demo
 * recorder (device-local trail); every other workspace keeps the
 * Firestore recorder. Call sites use only record() and
 * setAssistedByProvider(); the provider is forwarded to both
 * recorders so assisted-mode stamping covers demo commits too.
 */
export const auditRecorder = {
  record(input: AuditEventInput): void {
    if (input.workspaceId && input.workspaceId.startsWith('DEMO_')) {
      demoAuditRecorder.record(input);
    } else {
      firestoreAuditRecorder.record(input);
    }
  },
  setAssistedByProvider(
    provider:
      | ((input: AuditEventInput) => { uid: string; name: string } | null)
      | null
  ): void {
    firestoreAuditRecorder.setAssistedByProvider(provider);
    demoAuditRecorder.setAssistedByProvider(provider);
  },
};

function toEvent(docSnap: { id: string; data: () => unknown }): AuditEvent {
  return { ...(docSnap.data() as AuditEvent), id: docSnap.id };
}

const bySeqDesc = (a: AuditEvent, b: AuditEvent) => (b.seq ?? 0) - (a.seq ?? 0);
const bySeqAsc = (a: AuditEvent, b: AuditEvent) => (a.seq ?? 0) - (b.seq ?? 0);

/**
 * The audit events of ONE record (entity history), newest first.
 * Equality-only filters (workspace + type + id) so no composite
 * index is required; sorted by seq client-side.
 */
export async function fetchEntityHistory(
  workspaceId: string,
  entityType: string,
  entityId: string,
  max = 100
): Promise<AuditEvent[]> {
  // Batch 1.5: demo history lives in the device-local trail.
  if (workspaceId.startsWith('DEMO_')) {
    return demoAuditEntityEvents(
      localAuditStore.listEvents(workspaceId),
      entityType,
      entityId,
      max
    );
  }
  const snap = await getDocs(
    query(
      collection(db, COLLECTION),
      where('workspaceId', '==', workspaceId),
      where('entityType', '==', entityType),
      where('entityId', '==', entityId)
    )
  );
  const events: AuditEvent[] = [];
  snap.forEach((d) => events.push(toEvent(d)));
  events.sort(bySeqDesc);
  return events.slice(0, max);
}

/**
 * The workspace's recent events for the forensic desk, newest first.
 * Tries the ordered query; falls back to an equality scan + client
 * sort when the (workspaceId, seq) composite index is absent.
 */
export async function fetchWorkspaceEvents(
  workspaceId: string,
  max = 300
): Promise<AuditEvent[]> {
  // Batch 1.5: the demo desk reads the device-local trail — the
  // Firestore read is denied to the demo user by the rules' design.
  if (workspaceId.startsWith('DEMO_')) {
    return recentDemoAuditEvents(localAuditStore.listEvents(workspaceId), max);
  }
  try {
    const snap = await getDocs(
      query(
        collection(db, COLLECTION),
        where('workspaceId', '==', workspaceId),
        orderBy('seq', 'desc'),
        fsLimit(max)
      )
    );
    const events: AuditEvent[] = [];
    snap.forEach((d) => events.push(toEvent(d)));
    return events;
  } catch {
    const snap = await getDocs(
      query(collection(db, COLLECTION), where('workspaceId', '==', workspaceId))
    );
    const events: AuditEvent[] = [];
    snap.forEach((d) => events.push(toEvent(d)));
    events.sort(bySeqDesc);
    return events.slice(0, max);
  }
}

export interface ChainFetch {
  events: AuditEvent[];
  /** True when the workspace holds more events than the cap — the
   *  verification covered the earliest `events.length` only. */
  truncated: boolean;
}

/**
 * The chain from GENESIS upward (ascending seq), capped — the
 * verification input. Truncation is reported, never silent.
 */
export async function fetchChainForVerification(
  workspaceId: string,
  cap = VERIFY_CAP
): Promise<ChainFetch> {
  // Batch 1.5: the demo chain verifies from the device-local trail —
  // the events carry the same hash chain (auditChain math), so
  // verification is as meaningful locally as in the cloud stream.
  if (workspaceId.startsWith('DEMO_')) {
    return demoAuditChainSlice(localAuditStore.listEvents(workspaceId), cap);
  }
  let events: AuditEvent[] = [];
  try {
    const snap = await getDocs(
      query(
        collection(db, COLLECTION),
        where('workspaceId', '==', workspaceId),
        orderBy('seq', 'asc'),
        fsLimit(cap + 1)
      )
    );
    snap.forEach((d) => events.push(toEvent(d)));
  } catch {
    const snap = await getDocs(
      query(collection(db, COLLECTION), where('workspaceId', '==', workspaceId))
    );
    snap.forEach((d) => events.push(toEvent(d)));
    events.sort(bySeqAsc);
  }
  const truncated = events.length > cap;
  return { events: events.slice(0, cap), truncated };
}
