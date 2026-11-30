/**
 * demoSadhana.test.ts — Audit Batch 1 pins.
 * =====================================================================
 * Daily Sadhana read Firestore directly; in a demo workspace the
 * rules deny that read to the anonymous demo user, so the desk
 * showed an access error with a retry that could never succeed.
 * The demo desk now runs on a device-local journal. These pins hold
 * the journal's logic: a believable relative seed in the desk's own
 * document shape, corruption-proof loading, and working
 * append/like mutations.
 */

import {
  appendDemoSadhanaLog,
  demoSadhanaStorageKey,
  loadDemoSadhanaLogs,
  seedDemoSadhanaLogs,
  toggleDemoSadhanaLike,
  type DemoSadhanaLog,
} from '../demoSadhana';

const NOW = new Date(2026, 10, 29, 6, 0);
const ME = 'user-trustee';

describe('seedDemoSadhanaLogs — first open is alive, never an error', () => {
  const seed = seedDemoSadhanaLogs(NOW, ME, 'Demo Trustee');

  it('contains the visitor\'s own entries and public peer entries', () => {
    expect(seed.filter((l) => l.uid === ME).length).toBeGreaterThanOrEqual(2);
    expect(seed.some((l) => l.uid !== ME && l.isPublic)).toBe(true);
  });

  it('is stamped relative to now (nothing looks abandoned)', () => {
    const t = NOW.getTime();
    for (const log of seed) {
      expect(log.timestamp).toBeLessThanOrEqual(t);
      expect(t - log.timestamp).toBeLessThanOrEqual(4 * 86400000);
    }
  });

  it('carries the desk\'s document shape (uid, meditationMins, likes)', () => {
    for (const log of seed) {
      expect(typeof log.japaCount).toBe('number');
      expect(typeof log.meditationMins).toBe('number');
      expect(Array.isArray(log.likes)).toBe(true);
    }
  });
});

describe('loadDemoSadhanaLogs — local data can never fail to load', () => {
  it('missing storage seeds', () => {
    expect(loadDemoSadhanaLogs(null, NOW, ME, 'Me').length).toBeGreaterThan(0);
  });

  it('corrupt storage reseeds instead of throwing', () => {
    expect(() => loadDemoSadhanaLogs('{not json', NOW, ME, 'Me')).not.toThrow();
    expect(loadDemoSadhanaLogs('{not json', NOW, ME, 'Me').length).toBeGreaterThan(0);
    expect(loadDemoSadhanaLogs('"a string"', NOW, ME, 'Me').length).toBeGreaterThan(0);
  });

  it('a stored journal round-trips and malformed rows are dropped', () => {
    const stored: DemoSadhanaLog[] = [
      {
        id: 'x1', uid: ME, userName: 'Me',
        japaCount: 108, meditationMins: 10,
        isPublic: true, likes: [], timestamp: NOW.getTime(),
      },
    ];
    const raw = JSON.stringify([...stored, { nope: true }, null, 'junk']);
    const loaded = loadDemoSadhanaLogs(raw, NOW, ME, 'Me');
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe('x1');
  });
});

describe('journal mutations — the demo actions actually work', () => {
  const seed = seedDemoSadhanaLogs(NOW, ME, 'Demo Trustee');

  it('append puts the new entry first', () => {
    const entry: DemoSadhanaLog = {
      id: 'new-1', uid: ME, userName: 'Demo Trustee',
      japaCount: 108, meditationMins: 0,
      isPublic: true, likes: [], timestamp: NOW.getTime(),
    };
    const next = appendDemoSadhanaLog(seed, entry);
    expect(next[0].id).toBe('new-1');
    expect(next).toHaveLength(seed.length + 1);
  });

  it('like toggles on and off for one user only', () => {
    const target = seed.find((l) => l.uid !== ME)!;
    const liked = toggleDemoSadhanaLike(seed, target.id, ME);
    expect(liked.find((l) => l.id === target.id)!.likes).toContain(ME);
    const unliked = toggleDemoSadhanaLike(liked, target.id, ME);
    expect(unliked.find((l) => l.id === target.id)!.likes).not.toContain(ME);
    // Untouched rows keep their identity (no accidental rewrites).
    expect(unliked.find((l) => l.id !== target.id)).toBe(
      seed.find((l) => l.id !== target.id)
    );
  });
});

describe('demoSadhanaStorageKey — one journal per demo workspace', () => {
  it('is workspace-scoped', () => {
    expect(demoSadhanaStorageKey('DEMO_MANDIR_1')).not.toBe(
      demoSadhanaStorageKey('DEMO_GOSHALA_2')
    );
    expect(demoSadhanaStorageKey('DEMO_MANDIR_1')).toContain('DEMO_MANDIR_1');
  });
});
