/**
 * demoAuditStore.ts — the device-local audit trail for DEMO_
 * workspaces (Audit Batch 1.5).
 * ============================================================================
 * The Security & Audit Log desk reads `auditEvents` from Firestore.
 * For a demo workspace that read is denied BY THE RULES' OWN DESIGN
 * (auditEvents read requires an oversight role; the anonymous demo
 * user holds none), and the recorder skipped DEMO_ workspaces
 * entirely — so the desk showed "Audit stream unavailable" even
 * though the demo session generates real audit-worthy events
 * (vouchers, enrolments, bookings…) whose commit points DO report
 * them through noteAudit.
 *
 * The demo's data plane is the device (every other demo surface is
 * state + local snapshots), so the demo's audit trail lives here:
 * a per-workspace localStorage list of fully hash-chained events,
 * written by an AuditRecorder constructed with `allowDemo` (see
 * auditWriter.ts) and read back by auditStore's fetch functions.
 * The cloud law is unchanged — demo events NEVER reach Firestore;
 * the skip's purpose (no demo noise in the cloud stream) is
 * preserved by routing, not by discarding events that happened.
 *
 * The pure functions here own the trail's logic (parse, chain head,
 * desk slices) so it is unit-testable without a DOM; the storage
 * backend is injected for the same reason.
 */

import type { AuditEvent } from '../../lib/auditChain';
import type { AuditChainHead, AuditStore } from './auditWriter';

/** The localStorage key for one demo workspace's audit trail. */
export function demoAuditStorageKey(workspaceId: string): string {
  return `sb_demo_audit_events_${workspaceId}`;
}

/**
 * Parse a stored trail. Anything unreadable — missing, corrupt,
 * wrong shape — reads as an EMPTY trail, so the demo desk can never
 * present a load error for its own local data. Entries missing the
 * fields the chain math binds (id, workspaceId, numeric seq) are
 * dropped individually.
 */
export function parseDemoAuditEvents(raw: string | null): AuditEvent[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is AuditEvent =>
        !!entry &&
        typeof entry === 'object' &&
        typeof (entry as AuditEvent).id === 'string' &&
        typeof (entry as AuditEvent).workspaceId === 'string' &&
        typeof (entry as AuditEvent).seq === 'number'
    );
  } catch {
    return [];
  }
}

/** The highest-seq event's head, or null for an empty trail —
 *  the exact semantics of the Firestore store's readChainHead. */
export function demoAuditChainHead(
  events: readonly AuditEvent[]
): AuditChainHead | null {
  let head: AuditChainHead | null = null;
  for (const e of events) {
    if (!head || (e.seq ?? -1) > head.seq) head = { seq: e.seq, hash: e.hash };
  }
  return head;
}

const bySeqDesc = (a: AuditEvent, b: AuditEvent) => (b.seq ?? 0) - (a.seq ?? 0);
const bySeqAsc = (a: AuditEvent, b: AuditEvent) => (a.seq ?? 0) - (b.seq ?? 0);

/** The desk's recent-events slice: newest first, capped. */
export function recentDemoAuditEvents(
  events: readonly AuditEvent[],
  max: number
): AuditEvent[] {
  return [...events].sort(bySeqDesc).slice(0, max);
}

/** One record's history: newest first, capped — the local twin of
 *  fetchEntityHistory's equality-filter + client-sort shape. */
export function demoAuditEntityEvents(
  events: readonly AuditEvent[],
  entityType: string,
  entityId: string,
  max: number
): AuditEvent[] {
  return events
    .filter((e) => e.entityType === entityType && e.entityId === entityId)
    .sort(bySeqDesc)
    .slice(0, max);
}

/** The verification slice: genesis upward, capped, truncation
 *  reported — the local twin of fetchChainForVerification. */
export function demoAuditChainSlice(
  events: readonly AuditEvent[],
  cap: number
): { events: AuditEvent[]; truncated: boolean } {
  const sorted = [...events].sort(bySeqAsc);
  return { events: sorted.slice(0, cap), truncated: sorted.length > cap };
}

/** Minimal key/value storage the trail persists through. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface DemoAuditStore extends AuditStore {
  /** Every stored event of one workspace, in append order. */
  listEvents(workspaceId: string): AuditEvent[];
}

/**
 * An AuditStore over a KeyValueStorage. appendEvent re-reads the
 * stored list before appending (the recorder serialises writes per
 * workspace, so this stays consistent on one device). A setItem
 * failure THROWS — the AuditStore contract — so the recorder treats
 * the event as not landed and the chain head does not advance.
 */
export function createDemoAuditStore(storage: KeyValueStorage): DemoAuditStore {
  const readAll = (workspaceId: string): AuditEvent[] =>
    parseDemoAuditEvents(storage.getItem(demoAuditStorageKey(workspaceId)));
  return {
    async readChainHead(workspaceId: string): Promise<AuditChainHead | null> {
      return demoAuditChainHead(readAll(workspaceId));
    },
    async appendEvent(event: AuditEvent): Promise<void> {
      const events = readAll(event.workspaceId);
      events.push(event);
      storage.setItem(
        demoAuditStorageKey(event.workspaceId),
        JSON.stringify(events)
      );
    },
    listEvents(workspaceId: string): AuditEvent[] {
      return readAll(workspaceId);
    },
  };
}

/**
 * The app-wide instance over localStorage. Reads are guarded
 * (storage can be unavailable in hardened/private contexts — the
 * trail then honestly reads as empty); writes are NOT guarded, so a
 * failed append surfaces to the recorder instead of forking the
 * chain silently.
 */
export const localAuditStore: DemoAuditStore = createDemoAuditStore({
  getItem: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    localStorage.setItem(key, value);
  },
});
