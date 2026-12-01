/**
 * demoGoshalaHerd.ts — ONE canonical demo herd (Batch 8, demo coherence).
 * =====================================================================
 * The demo told two different herd stories: the Goshala One suite
 * (goshalaStore buildSeed) kept a register of 8 animals, while
 * seedDemoData seeded DataContext — the plane GauSevaDesk reads — with
 * a different 6 (and only for the goshala profile, so the Mandir demo's
 * sanctuary desk showed 0). Both planes now map THIS list, so every
 * desk that shows the demo herd shows the same animals, the same tags
 * and the same milk figures.
 *
 * The list is the Goshala One register (it is the richer story: health
 * records, sponsorships and milk logs all reference these ids), carried
 * in a neutral shape each plane maps into its own record type:
 *   · goshalaStore.buildSeed  → Nandi[]        (ids n_1..n_8 kept)
 *   · seedDemoData            → GoshalaCowRecord[] (mandir + goshala)
 *
 * Milk: only the two milking cows yield, at the same litres/day the
 * suite's milk log is built from (9.5 / 8.0) — GauSevaDesk totals
 * dailyMilkLiters, the suite logs the same yields, one number.
 */

export type DemoHerdSex = 'cow' | 'bull' | 'vatsa';
export type DemoHerdStatus =
  | 'milking'
  | 'dry'
  | 'pregnant'
  | 'sick'
  | 'retired'
  | 'vatsa';

export interface DemoHerdAnimal {
  /** Suite-plane id (goshalaStore Nandi id); also the mother reference. */
  id: string;
  name: string;
  /** Ear tag, shared by both planes (GM-0001…). */
  tagId: string;
  breed: string;
  sex: DemoHerdSex;
  ageYears: number;
  source: 'rescued' | 'donated' | 'born' | 'purchased';
  status: DemoHerdStatus;
  motherKey?: string;
  notes?: string;
  addedDate: string;
  /** DataContext-plane gender label (GoshalaCowRecord.gender). */
  gender: 'Gomata' | 'Nandi' | 'Calf (Male)';
  /** DataContext-plane health label (GoshalaCowRecord.healthStatus). */
  healthStatus: 'Lactating' | 'Pregnant' | 'Healthy' | 'Under Treatment' | 'Retired';
  /** Litres/day on BOTH planes; 0 unless the animal is milking. */
  dailyMilkLiters: number;
}

export const DEMO_GOSHALA_HERD: DemoHerdAnimal[] = [
  {
    id: 'n_1', name: 'Kamdhenu', tagId: 'GM-0001', breed: 'Gir',
    sex: 'cow', ageYears: 7, source: 'donated', status: 'milking',
    addedDate: '2021-03-14',
    gender: 'Gomata', healthStatus: 'Lactating', dailyMilkLiters: 9.5,
  },
  {
    id: 'n_2', name: 'Nandini', tagId: 'GM-0002', breed: 'Sahiwal',
    sex: 'cow', ageYears: 6, source: 'donated', status: 'milking',
    addedDate: '2021-06-02',
    gender: 'Gomata', healthStatus: 'Lactating', dailyMilkLiters: 8.0,
  },
  {
    id: 'n_3', name: 'Surabhi', tagId: 'GM-0003', breed: 'Tharparkar',
    sex: 'cow', ageYears: 5, source: 'rescued', status: 'pregnant',
    addedDate: '2022-01-20', notes: 'Rescued from highway — fully recovered',
    gender: 'Gomata', healthStatus: 'Pregnant', dailyMilkLiters: 0,
  },
  {
    id: 'n_4', name: 'Dhenu', tagId: 'GM-0004', breed: 'Gir',
    sex: 'cow', ageYears: 9, source: 'donated', status: 'dry',
    addedDate: '2020-11-05',
    gender: 'Gomata', healthStatus: 'Healthy', dailyMilkLiters: 0,
  },
  {
    id: 'n_5', name: 'Kapila', tagId: 'GM-0005', breed: 'Red Sindhi',
    sex: 'cow', ageYears: 4, source: 'born', status: 'sick',
    motherKey: 'n_1', addedDate: '2022-08-11',
    notes: 'Mild mastitis — under treatment',
    gender: 'Gomata', healthStatus: 'Under Treatment', dailyMilkLiters: 0,
  },
  {
    id: 'n_6', name: 'Vrishabha', tagId: 'GM-0006', breed: 'Gir',
    sex: 'bull', ageYears: 8, source: 'donated', status: 'retired',
    addedDate: '2020-05-30',
    gender: 'Nandi', healthStatus: 'Retired', dailyMilkLiters: 0,
  },
  {
    id: 'n_7', name: 'Vatsa Gopal', tagId: 'GM-0007', breed: 'Sahiwal',
    sex: 'vatsa', ageYears: 1, source: 'born', status: 'vatsa',
    motherKey: 'n_2', addedDate: '2025-09-02',
    gender: 'Calf (Male)', healthStatus: 'Healthy', dailyMilkLiters: 0,
  },
  {
    id: 'n_8', name: 'Vatsa Mohan', tagId: 'GM-0008', breed: 'Gir',
    sex: 'vatsa', ageYears: 0, source: 'born', status: 'vatsa',
    motherKey: 'n_1', addedDate: '2026-04-18',
    gender: 'Calf (Male)', healthStatus: 'Healthy', dailyMilkLiters: 0,
  },
];

/** Total daily milk of the canonical herd (17.5 L — the two milking cows). */
export const DEMO_HERD_DAILY_MILK_LITERS = DEMO_GOSHALA_HERD.reduce(
  (sum, a) => sum + a.dailyMilkLiters,
  0
);

/**
 * Deterministic morning/evening split of one animal's daily yield,
 * in exact tenths: the two sessions always sum to dailyLiters, so a
 * day's recorded yield in the suite equals the herd's stated yield
 * to the decimal. The split alternates by day so the ledger reads
 * like a real register instead of a photocopy. (Batch 8.1 — the
 * suite's generator previously jittered each session with
 * Math.random, so the recorded day total never matched 17.5 L and
 * changed on every fresh seed.)
 */
export function demoMilkSessionLiters(
  dailyLiters: number,
  dayOffset: number
): { morning: number; evening: number } {
  const totalTenths = Math.round(dailyLiters * 10);
  const morningTenths =
    Math.ceil(totalTenths / 2) + (Math.abs(dayOffset) % 2 === 1 ? -1 : 0);
  return {
    morning: morningTenths / 10,
    evening: (totalTenths - morningTenths) / 10,
  };
}
