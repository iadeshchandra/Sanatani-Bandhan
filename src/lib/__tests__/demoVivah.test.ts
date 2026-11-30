/**
 * demoVivah.test.ts — Audit Batch 1.5 pins.
 * =====================================================================
 * SanataniVivahDesk read Firestore directly; in a demo workspace the
 * rules deny that read to the anonymous demo user, so the desk showed
 * its load-error card. The demo desk now runs on a device-local
 * plane. These pins hold the plane's logic: the desk's own two seed
 * profiles, corruption-proof loading, working profile/connection
 * mutations, and the connections map in the desk's state shape.
 */

import {
  demoVivahConnectionId,
  demoVivahConnectionMap,
  demoVivahConnectionsKey,
  demoVivahProfilesKey,
  loadDemoVivahConnections,
  loadDemoVivahProfiles,
  seedDemoVivahProfiles,
  upsertDemoVivahConnection,
  upsertDemoVivahProfile,
  type DemoVivahConnection,
} from '../demoVivah';

describe('storage keys — the profiles key is the desk\u2019s existing cache key', () => {
  it('profiles key matches the desk cache convention', () => {
    expect(demoVivahProfilesKey('DEMO_ws-mandir')).toBe('sb_vivah_profiles_DEMO_ws-mandir');
    expect(demoVivahConnectionsKey('DEMO_ws-mandir')).toBe('sb_vivah_connections_DEMO_ws-mandir');
  });
});

describe('loadDemoVivahProfiles — first open is alive, never an error', () => {
  it('seeds the desk\u2019s two demo profiles when storage is empty', () => {
    const seed = loadDemoVivahProfiles(null);
    expect(seed).toEqual(seedDemoVivahProfiles());
    expect(seed.map((p) => p.uid)).toEqual(['sys-demo-1', 'sys-demo-2']);
  });

  it('reseeds on corrupt or wrong-shaped storage', () => {
    expect(loadDemoVivahProfiles('{not json')).toEqual(seedDemoVivahProfiles());
    expect(loadDemoVivahProfiles('{"a":1}')).toEqual(seedDemoVivahProfiles());
    expect(loadDemoVivahProfiles('[]')).toEqual(seedDemoVivahProfiles());
    expect(loadDemoVivahProfiles('[{"name":"no uid"}]')).toEqual(seedDemoVivahProfiles());
  });

  it('returns stored profiles untouched when they are valid', () => {
    const stored = [{ ...seedDemoVivahProfiles()[0], name: 'Kept Name' }];
    expect(loadDemoVivahProfiles(JSON.stringify(stored))).toEqual(stored);
  });
});

describe('upsertDemoVivahProfile', () => {
  it('appends a new profile and replaces an existing one by uid', () => {
    const seed = seedDemoVivahProfiles();
    const mine = { ...seed[0], uid: 'me-1', name: 'My Name' };
    const added = upsertDemoVivahProfile(seed, mine);
    expect(added).toHaveLength(3);
    const renamed = upsertDemoVivahProfile(added, { ...mine, name: 'Renamed' });
    expect(renamed).toHaveLength(3);
    expect(renamed.find((p) => p.uid === 'me-1')?.name).toBe('Renamed');
    // pure: the seed array is not mutated
    expect(seed).toHaveLength(2);
  });
});

describe('demo connections', () => {
  const conn = (over: Partial<DemoVivahConnection> = {}): DemoVivahConnection => ({
    id: demoVivahConnectionId('me-1', 'sys-demo-1'),
    fromId: 'me-1',
    toId: 'sys-demo-1',
    status: 'PENDING',
    updatedAt: 1000,
    ...over,
  });

  it('connection id is symmetric — one doc per pair, either direction', () => {
    expect(demoVivahConnectionId('b-user', 'a-user')).toBe(demoVivahConnectionId('a-user', 'b-user'));
    expect(demoVivahConnectionId('b-user', 'a-user')).toBe('a-user_b-user');
  });

  it('loadDemoVivahConnections reads missing/corrupt storage as an empty list', () => {
    expect(loadDemoVivahConnections(null)).toEqual([]);
    expect(loadDemoVivahConnections('nope{')).toEqual([]);
    expect(loadDemoVivahConnections('[{"id":1}]')).toEqual([]);
    expect(loadDemoVivahConnections(JSON.stringify([conn()]))).toEqual([conn()]);
  });

  it('upsert replaces by id (a response updates the same connection)', () => {
    const sent = upsertDemoVivahConnection([], conn());
    const accepted = upsertDemoVivahConnection(sent, conn({ status: 'ACCEPTED', updatedAt: 2000 }));
    expect(accepted).toHaveLength(1);
    expect(accepted[0].status).toBe('ACCEPTED');
  });

  it('the map holds only my connections, keyed by the other party', () => {
    const theirs = conn({
      id: demoVivahConnectionId('other-1', 'other-2'),
      fromId: 'other-1',
      toId: 'other-2',
    });
    const incoming = conn({
      id: demoVivahConnectionId('sys-demo-2', 'me-1'),
      fromId: 'sys-demo-2',
      toId: 'me-1',
    });
    const map = demoVivahConnectionMap([conn(), theirs, incoming], 'me-1');
    expect(Object.keys(map).sort()).toEqual(['sys-demo-1', 'sys-demo-2']);
    expect(map['sys-demo-2'].fromId).toBe('sys-demo-2');
  });
});
