/**
 * demoAuditStore.test.ts — Audit Batch 1.5 pins.
 * =====================================================================
 * The audit desk read `auditEvents` from Firestore; in a demo
 * workspace the rules deny that read (oversight-role only) and the
 * recorder skipped DEMO_ entirely, so the desk showed "Audit stream
 * unavailable" for a session that generates real audit events.
 * Demo events now chain into a device-local trail. These pins hold:
 *   - the trail's parse is corruption-proof (empty, never an error);
 *   - append/readChainHead semantics match the Firestore store, so
 *     the recorder's chain continues across sessions;
 *   - the desk slices (recent / entity / verification) sort and cap
 *     exactly like their Firestore twins;
 *   - an allowDemo recorder lands DEMO_ events in the local trail
 *     with a verifiable hash chain, while a DEFAULT recorder still
 *     skips them (the cloud law is untouched).
 */
import {
  createDemoAuditStore,
  demoAuditChainHead,
  demoAuditChainSlice,
  demoAuditEntityEvents,
  demoAuditStorageKey,
  parseDemoAuditEvents,
  recentDemoAuditEvents,
  type KeyValueStorage,
} from '../demoAuditStore';
import { AuditRecorder } from '../auditWriter';
import {
  verifyAuditChain,
  type AuditEvent,
  type AuditEventInput,
} from '../../../lib/auditChain';

const WS = 'DEMO_ws-mandir';
const NOW = 1_700_000_000_000;

function memStorage(): KeyValueStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => (map.has(k) ? (map.get(k) as string) : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

function ev(over: Partial<AuditEvent> = {}): AuditEvent {
  return {
    id: 'aud-1',
    workspaceId: WS,
    actorUid: 'uid-demo',
    actorName: 'Demo Trustee',
    actorRole: 'Trustee',
    action: 'treasury.created',
    entityType: 'treasury',
    entityId: 'tx-1',
    summaryKey: 'org.audit.history.treasuryIncome',
    seq: 0,
    prevHash: '',
    hash: 'h0',
    createdAt: NOW,
    ...over,
  };
}

describe('parseDemoAuditEvents — corruption-proof', () => {
  it('reads missing/corrupt/wrong-shaped storage as an empty trail', () => {
    expect(parseDemoAuditEvents(null)).toEqual([]);
    expect(parseDemoAuditEvents('{broken')).toEqual([]);
    expect(parseDemoAuditEvents('{"x":1}')).toEqual([]);
  });

  it('drops entries missing the chain-bound fields, keeps valid ones', () => {
    const raw = JSON.stringify([ev(), { id: 'x' }, null, ev({ id: 'aud-2', seq: 1 })]);
    expect(parseDemoAuditEvents(raw).map((e) => e.id)).toEqual(['aud-1', 'aud-2']);
  });
});

describe('demoAuditChainHead', () => {
  it('is null for an empty trail and the max-seq head otherwise', () => {
    expect(demoAuditChainHead([])).toBeNull();
    expect(
      demoAuditChainHead([ev({ seq: 3, hash: 'h3' }), ev({ seq: 7, hash: 'h7' }), ev({ seq: 5, hash: 'h5' })])
    ).toEqual({ seq: 7, hash: 'h7' });
  });
});

describe('desk slices', () => {
  const events = [
    ev({ id: 'a', seq: 0 }),
    ev({ id: 'b', seq: 1, entityId: 'tx-2' }),
    ev({ id: 'c', seq: 2 }),
    ev({ id: 'd', seq: 3, entityType: 'devotee', entityId: 'dev-1' }),
  ];

  it('recent events are newest-first and capped', () => {
    expect(recentDemoAuditEvents(events, 2).map((e) => e.id)).toEqual(['d', 'c']);
    expect(recentDemoAuditEvents(events, 300)).toHaveLength(4);
  });

  it('entity history filters by type + id, newest first', () => {
    expect(demoAuditEntityEvents(events, 'treasury', 'tx-1', 100).map((e) => e.id)).toEqual(['c', 'a']);
    expect(demoAuditEntityEvents(events, 'treasury', 'nope', 100)).toEqual([]);
  });

  it('the verification slice is genesis-upward with truncation reported', () => {
    const full = demoAuditChainSlice(events, 5000);
    expect(full.events.map((e) => e.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(full.truncated).toBe(false);
    const capped = demoAuditChainSlice(events, 2);
    expect(capped.events.map((e) => e.id)).toEqual(['a', 'b']);
    expect(capped.truncated).toBe(true);
  });
});

describe('createDemoAuditStore', () => {
  it('appends per workspace and reads the chain head back', async () => {
    const storage = memStorage();
    const store = createDemoAuditStore(storage);
    expect(await store.readChainHead(WS)).toBeNull();
    await store.appendEvent(ev({ seq: 0, hash: 'h0' }));
    await store.appendEvent(ev({ id: 'aud-2', seq: 1, hash: 'h1', prevHash: 'h0' }));
    expect(await store.readChainHead(WS)).toEqual({ seq: 1, hash: 'h1' });
    expect(store.listEvents(WS)).toHaveLength(2);
    expect(store.listEvents('DEMO_ws-goshala')).toEqual([]);
    expect(storage.map.has(demoAuditStorageKey(WS))).toBe(true);
  });

  it('a setItem failure throws (the AuditStore contract — no silent fork)', async () => {
    const failing: KeyValueStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    const store = createDemoAuditStore(failing);
    await expect(store.appendEvent(ev())).rejects.toThrow('quota');
  });
});

describe('recorder routing — the Batch 1.5 law', () => {
  const report = (over: Partial<AuditEventInput> = {}): AuditEventInput => ({
    workspaceId: WS,
    actorUid: 'uid-demo',
    actorName: 'Demo Trustee',
    actorRole: 'Trustee',
    action: 'treasury.created',
    entityType: 'treasury',
    entityId: 'tx-1',
    summaryKey: 'org.audit.history.treasuryIncome',
    amount: 101,
    ...over,
  });

  it('a DEFAULT recorder still skips DEMO_ workspaces entirely', async () => {
    const store = createDemoAuditStore(memStorage());
    const recorder = new AuditRecorder(store, { now: () => NOW, log: () => {} });
    recorder.record(report());
    await recorder.flush();
    expect(store.listEvents(WS)).toEqual([]);
  });

  it('an allowDemo recorder chains DEMO_ events locally — and the chain verifies', async () => {
    const store = createDemoAuditStore(memStorage());
    let n = 0;
    const recorder = new AuditRecorder(store, {
      now: () => NOW,
      makeId: () => `aud-demo-${n++}`,
      log: () => {},
      allowDemo: true,
    });
    recorder.record(report());
    recorder.record(report({ entityId: 'tx-2', action: 'devotee.created', entityType: 'devotee' }));
    await recorder.flush();
    const events = store.listEvents(WS);
    expect(events).toHaveLength(2);
    expect(events.map((e) => e.seq)).toEqual([0, 1]);
    expect(events[1].prevHash).toBe(events[0].hash);
    expect(verifyAuditChain(events).ok).toBe(true);
    expect(recorder.getHead(WS)).toEqual({ seq: 1, hash: events[1].hash });
  });

  it('a fresh allowDemo session primes from the stored trail and continues the chain', async () => {
    const storage = memStorage();
    const store = createDemoAuditStore(storage);
    let n = 0;
    const opts = {
      now: () => NOW,
      makeId: () => `aud-demo-${n++}`,
      log: () => {},
      allowDemo: true,
    };
    const first = new AuditRecorder(store, opts);
    first.record(report());
    await first.flush();

    const second = new AuditRecorder(store, opts);
    second.record(report({ entityId: 'tx-9' }));
    await second.flush();
    const events = store.listEvents(WS);
    expect(events.map((e) => e.seq)).toEqual([0, 1]);
    expect(verifyAuditChain(events).ok).toBe(true);
  });
});
