/**
 * deskCountGuard.test.ts — UI/UX audit D-08 pins.
 *
 * One build told three stories about its own size: the social-share
 * description said "49 desks", the landing page said 66 (four times),
 * and the canonical MODULE_CATALOG holds 72. Counts are the kind of
 * detail a buyer notices.
 *
 * The canonical truth is the catalog in Sidebar.tsx. This guard parses
 * the catalog rows from source (the Sidebar import chain is not
 * jest-loadable in the node env — the orgHeaderLayout constraint) and
 * asserts every user-facing number agrees with it:
 *
 *  - index.html (the og:description everyone shares),
 *  - LandingPage.tsx (JSON-LD line, the stat pair, the prose line,
 *    the footer link),
 *  - README.md (the GitHub face of the product).
 *
 * The AI-discoverability fact set (public/ai-facts.json, llms.txt,
 * llms-full.txt) states no desk count today; the last test keeps it
 * that way unless the count there is added THROUGH this guard.
 */
import * as fs from 'fs';
import * as path from 'path';

const root = path.resolve(__dirname, '..', '..');
const sidebar = fs.readFileSync(path.join(root, 'src/components/common/Sidebar.tsx'), 'utf-8');
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf-8');
const landing = fs.readFileSync(path.join(root, 'src/pages/LandingPage.tsx'), 'utf-8');
// Language Completion Sweep Batch 1 (2026-10-24): landing copy also lives
// in the en dictionary fragment (surfaces.* keys) — the count guard scans
// BOTH homes of the copy so a stale number fails wherever it hides.
const landingDict = fs.readFileSync(path.join(root, 'src/i18n/lang/en/core.ts'), 'utf-8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf-8');

/** Catalog rows: one per `{ id: '…', …, domain: N, …}` line in MODULE_CATALOG. */
function catalogRows(src: string): { id: string; domain: number }[] {
  const start = src.indexOf('export const MODULE_CATALOG');
  const end = src.indexOf('\n];', start);
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  const rows: { id: string; domain: number }[] = [];
  for (const line of src.slice(start, end).split('\n')) {
    const m = line.match(/\{\s*id:\s*'([^']+)'.*domain:\s*(\d+)/);
    if (m) rows.push({ id: m[1], domain: parseInt(m[2], 10) });
  }
  return rows;
}

const rows = catalogRows(sidebar);
const DESK_COUNT = rows.length;
const DOMAIN_COUNT = new Set(rows.map((r) => r.domain)).size;

/** Every "<n> desks" number in a text. */
function deskNumbers(text: string): number[] {
  return [...text.matchAll(/(\d+)\s*desks/gi)].map((m) => parseInt(m[1], 10));
}

describe('D-08 — one desk count, from the catalog', () => {
  it('the catalog itself is the pinned truth (73 desks, 7 domains)', () => {
    // If the catalog legitimately grows/shrinks, update this pin AND
    // every surface below in the same commit — that is the discipline
    // this guard exists to enforce.
    expect(DESK_COUNT).toBe(73);
    expect(DOMAIN_COUNT).toBe(7);
    expect(new Set(rows.map((r) => r.id)).size).toBe(DESK_COUNT); // no duplicate ids
  });

  it('index.html states the catalog count (and no other)', () => {
    expect(indexHtml).toContain(`${DESK_COUNT} desks`);
    expect(deskNumbers(indexHtml).every((n) => n === DESK_COUNT)).toBe(true);
  });

  it('LandingPage states the catalog count everywhere it counts desks', () => {
    const landingCopy = landing + '\n' + landingDict;
    // AUDIT BATCH 7 RE-PIN (justification): the JSON-LD line and the
    // footer "All desks" link no longer carry a frozen literal for
    // this guard to chase — both now DERIVE from MODULE_CATALOG at
    // runtime (the same pattern the trustDesks stat pair already
    // used), so the count cannot drift even if a future editor
    // forgets this guard. The assertions below pin the derivation
    // wiring itself, which is strictly stronger than pinning the
    // literal: remove the wiring and the test fails.
    expect(landing).toContain('${MODULE_CATALOG.length} desks');
    expect(landingDict).toContain('allDesks: "All {n} desks"');
    expect(landing).toContain("t('surfaces.landing.allDesks').replace('{n}', deskCountLabel(language))");
    expect(deskNumbers(landingCopy).every((n) => n === DESK_COUNT)).toBe(true);
    // The stat pair (Design Elevation W1, audit #8): the landing no
    // longer retypes the numbers — it consumes MODULE_CATALOG directly
    // (String(MODULE_CATALOG.length) + a domain count derived from the
    // same rows), so the pair can never drift from the registry again.
    expect(landing).toContain('String(MODULE_CATALOG.length)');
    // AUDIT BATCH 3 (2026-12-01): the stat label moved into the
    // dictionary (surfaces.landing.trustDesks; '{n}' is still filled
    // from the catalog derivation in the page) — pin the wiring in
    // the page AND the label in its dictionary home (both-homes rule).
    expect(landing).toContain("t('surfaces.landing.trustDesks').replace('{n}', String(DESK_DOMAIN_COUNT))");
    expect(landingDict).toContain("trustDesks: 'Desks across {n} domains'");
    expect(landing).not.toContain(`'${DESK_COUNT}', 'Desks across`);
    // The spelled-out prose line follows the same truth.
    expect(landingCopy).toContain('Seventy-three desks');
    expect(landingCopy).not.toContain('Sixty-six');
  });

  it('README states the catalog count', () => {
    expect(deskNumbers(readme).every((n) => n === DESK_COUNT)).toBe(true);
    expect(readme).toContain(`${DESK_COUNT} desks`);
  });

  it('every language fills the footer desk count from the catalog (allDesks carries a {n} slot)', () => {
    // AUDIT BATCH 7: the allDesks leaf in all 10 fragment files holds
    // a '{n}' slot, never a frozen numeral (Bengali previously froze
    // ৭৩ in the leaf itself). If any language re-freezes a number,
    // this fails.
    for (const lang of ['en', 'hi', 'bn', 'gu', 'kn', 'ml', 'mr', 'sa', 'ta', 'te']) {
      const core = fs.readFileSync(path.join(root, `src/i18n/lang/${lang}/core.ts`), 'utf-8');
      const m = core.match(/allDesks:\s*"([^"]*)"/);
      expect(m).not.toBeNull();
      expect(m![1]).toContain('{n}');
      expect(m![1]).not.toMatch(/\d/);
    }
  });

  it('the AI fact set states no desk count (add one only through this guard)', () => {
    for (const f of ['public/ai-facts.json', 'public/llms.txt', 'public/llms-full.txt']) {
      const text = fs.readFileSync(path.join(root, f), 'utf-8');
      expect(deskNumbers(text)).toEqual([]);
    }
  });
});
