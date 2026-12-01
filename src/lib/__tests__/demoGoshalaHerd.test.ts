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
