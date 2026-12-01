/**
 * demoGoshalaHerd.test.ts — Batch 8 (demo coherence).
 * =====================================================================
 * One canonical demo herd feeds both data planes (goshalaStore's
 * Nandi register and seedDemoData's GoshalaCowRecord seed). These pins
 * hold the register's shape so the two planes can never drift into
 * two different herd stories again: 8 animals, the Goshala One names
 * and tags, exactly two milking cows at 9.5 + 8.0 = 17.5 L/day, and
 * mother references that resolve inside the register.
 */
import { DEMO_GOSHALA_HERD, DEMO_HERD_DAILY_MILK_LITERS } from '../demoGoshalaHerd';
import { demoMilkSessionLiters } from '../demoGoshalaHerd';
import { buildSeed } from '../../goshala/goshalaStore';

describe('DEMO_GOSHALA_HERD — the one canonical demo herd', () => {
  it('carries exactly 8 animals', () => {
    expect(DEMO_GOSHALA_HERD).toHaveLength(8);
  });

  it('keeps the Goshala One register: names and GM tags, in order', () => {
    expect(DEMO_GOSHALA_HERD.map((a) => a.name)).toEqual([
      'Kamdhenu',
      'Nandini',
      'Surabhi',
      'Dhenu',
      'Kapila',
      'Vrishabha',
      'Vatsa Gopal',
      'Vatsa Mohan',
    ]);
    expect(DEMO_GOSHALA_HERD.map((a) => a.tagId)).toEqual([
      'GM-0001',
      'GM-0002',
      'GM-0003',
      'GM-0004',
      'GM-0005',
      'GM-0006',
      'GM-0007',
      'GM-0008',
    ]);
    expect(DEMO_GOSHALA_HERD.map((a) => a.id)).toEqual([
      'n_1',
      'n_2',
      'n_3',
      'n_4',
      'n_5',
      'n_6',
      'n_7',
      'n_8',
    ]);
  });

  it('has exactly two milking cows, yielding 9.5 and 8.0 litres', () => {
    const milking = DEMO_GOSHALA_HERD.filter((a) => a.status === 'milking');
    expect(milking.map((a) => a.name)).toEqual(['Kamdhenu', 'Nandini']);
    expect(milking.map((a) => a.dailyMilkLiters)).toEqual([9.5, 8.0]);
    expect(DEMO_HERD_DAILY_MILK_LITERS).toBe(17.5);
    // No non-milking animal yields — GauSevaDesk totals this field.
    expect(
      DEMO_GOSHALA_HERD.filter((a) => a.status !== 'milking' && a.dailyMilkLiters !== 0)
    ).toEqual([]);
  });

  it('resolves every mother reference inside the register', () => {
    const keys = new Set(DEMO_GOSHALA_HERD.map((a) => a.id));
    for (const a of DEMO_GOSHALA_HERD) {
      if (a.motherKey) expect(keys.has(a.motherKey)).toBe(true);
    }
    expect(DEMO_GOSHALA_HERD.find((a) => a.name === 'Vatsa Gopal')?.motherKey).toBe('n_2');
    expect(DEMO_GOSHALA_HERD.find((a) => a.name === 'Vatsa Mohan')?.motherKey).toBe('n_1');
    expect(DEMO_GOSHALA_HERD.find((a) => a.name === 'Kapila')?.motherKey).toBe('n_1');
  });

  it('tells one health story: Kapila under treatment, Surabhi pregnant', () => {
    expect(DEMO_GOSHALA_HERD.find((a) => a.name === 'Kapila')?.healthStatus).toBe('Under Treatment');
    expect(DEMO_GOSHALA_HERD.find((a) => a.name === 'Kapila')?.status).toBe('sick');
    expect(DEMO_GOSHALA_HERD.find((a) => a.name === 'Surabhi')?.healthStatus).toBe('Pregnant');
    expect(DEMO_GOSHALA_HERD.find((a) => a.name === 'Vrishabha')?.gender).toBe('Nandi');
    expect(DEMO_GOSHALA_HERD.filter((a) => a.gender === 'Gomata')).toHaveLength(5);
    expect(DEMO_GOSHALA_HERD.filter((a) => a.gender === 'Calf (Male)')).toHaveLength(2);
  });
});

describe('demoMilkSessionLiters — the recorded yield is the stated yield (Batch 8.1)', () => {
  it('splits sum exactly to the daily yield for every milking cow and seeded day', () => {
    for (const a of DEMO_GOSHALA_HERD.filter((x) => x.dailyMilkLiters > 0)) {
      for (const d of [0, -1, -2]) {
        const s = demoMilkSessionLiters(a.dailyMilkLiters, d);
        expect(Math.round((s.morning + s.evening) * 10)).toBe(Math.round(a.dailyMilkLiters * 10));
      }
    }
  });

  it('is deterministic, with the alternating split pinned', () => {
    expect(demoMilkSessionLiters(9.5, 0)).toEqual({ morning: 4.8, evening: 4.7 });
    expect(demoMilkSessionLiters(9.5, -1)).toEqual({ morning: 4.7, evening: 4.8 });
    expect(demoMilkSessionLiters(8.0, 0)).toEqual({ morning: 4.0, evening: 4.0 });
    expect(demoMilkSessionLiters(8.0, -1)).toEqual({ morning: 3.9, evening: 4.1 });
    expect(demoMilkSessionLiters(9.5, 0)).toEqual(demoMilkSessionLiters(9.5, 0));
  });
});

describe('buildSeed (Goshala One) — milk ledger coherence (Batch 8.1)', () => {
  it('records exactly 17.5 L on each of the three seeded days', () => {
    const seed = buildSeed();
    const byDate = new Map<string, number>();
    for (const m of seed.milk) byDate.set(m.date, (byDate.get(m.date) ?? 0) + m.liters);
    expect(byDate.size).toBe(3);
    for (const total of byDate.values()) expect(Math.round(total * 10)).toBe(175);
  });

  it('produces identical milk figures on every seed — no dice in the dairy', () => {
    const shape = (sd: ReturnType<typeof buildSeed>) =>
      sd.milk.map((m) => `${m.date}|${m.session}|${m.nandiId}|${m.liters}`).sort();
    expect(shape(buildSeed())).toEqual(shape(buildSeed()));
  });
});
