/**
 * languageCensusBatch3.test.ts — FULL-DICTIONARY CENSUS (Audit Batch 3).
 *
 * Replaces the old "surfaces = 1536" slice pin as the dictionary's guard.
 * The slice pin counted only the core fragments' surfaces buckets; a leaf
 * dropped from any other namespace (org, suites, ritual, professional,
 * devotee, marg) or from any non-core language sailed straight past it.
 *
 * This census statically imports every fragment of every language (the
 * same seven fragments src/i18n/translations.ts deep-merges at runtime),
 * unions their leaf paths, and asserts:
 *   1. EXACT TOTAL: every language carries exactly 7,933 leaves
 *      (Batch 3 closing census, 2026-12-01: 6,714 at batch start
 *      + 280 Solo labels + 911 desk/public-shelf/godmode leaves;
 *      AUDIT BATCH 7 adds 2 — surfaces.yatraCommand.ccSampleBanner
 *      and surfaces.tacticalRadar.simBanner, the permanent SAMPLE /
 *      SIMULATION banners for the two live-mounted simulation
 *      surfaces — taking the total to 7,918. ACCOUNT INTEGRITY
 *      PHASE 2 (2026-12-02) adds 13 — the surfaces.phoneRegistry
 *      bucket (the profile-save conflict message + the GodMode
 *      Phone Registry release tool) — taking the total to 7,931.
 *      MAKER–CHECKER PHASE 1 (2026-12-02) adds 2 — the
 *      toastPostFailed key in suites.goshala.vyaya and
 *      surfaces.vahanFleet (the sibling-suite convention string,
 *      "Treasury posting failed — record kept locally, retry
 *      later.", for the filing-failure path at those two desks) —
 *      taking the total to 7,933).
 *      RULES-PROGRAMME FEATURES (2026-12-10) adds 73 — the
 *      surfaces.rulesFeatures bucket (Ask Purohitji sessions,
 *      sadhana mentor shares, Vivah allied pool) — taking the
 *      total from 8,257 to 8,330.
 *      DEFECTS BATCH (2026-12-11) adds 1 — auth.errGoogleTimeout,
 *      the honest recovery message when the Google popup promise
 *      never settles — taking the total from 8,330 to 8,394.
 *   2. FULL PARITY: every language's leaf-path set is identical to en's.
 *   3. NO EMPTY LEAVES: every value is a non-empty string.
 *
 * Why a dropped leaf MUST fail: dropping a leaf from one language lowers
 * that language's total (1) and breaks its set equality with en (2);
 * dropping it from all ten languages lowers the en total (1). There is
 * no deletion pattern that keeps both assertions green.
 *
 * Maintenance law: when a batch deliberately adds leaves, raise the
 * total here in the same commit and say so in the batch record — the
 * number is a census, not a target.
 */
import { core as enCore } from '../i18n/lang/en/core';
import { core as bnCore } from '../i18n/lang/bn/core';
import { core as hiCore } from '../i18n/lang/hi/core';
import { core as taCore } from '../i18n/lang/ta/core';
import { core as teCore } from '../i18n/lang/te/core';
import { core as mrCore } from '../i18n/lang/mr/core';
import { core as guCore } from '../i18n/lang/gu/core';
import { core as knCore } from '../i18n/lang/kn/core';
import { core as mlCore } from '../i18n/lang/ml/core';
import { core as saCore } from '../i18n/lang/sa/core';
import { professional as enPro } from '../i18n/lang/en/professional';
import { professional as bnPro } from '../i18n/lang/bn/professional';
import { professional as hiPro } from '../i18n/lang/hi/professional';
import { professional as taPro } from '../i18n/lang/ta/professional';
import { professional as tePro } from '../i18n/lang/te/professional';
import { professional as mrPro } from '../i18n/lang/mr/professional';
import { professional as guPro } from '../i18n/lang/gu/professional';
import { professional as knPro } from '../i18n/lang/kn/professional';
import { professional as mlPro } from '../i18n/lang/ml/professional';
import { professional as saPro } from '../i18n/lang/sa/professional';
import { devoteeNs as enDev } from '../i18n/lang/en/devotee';
import { devoteeNs as bnDev } from '../i18n/lang/bn/devotee';
import { devoteeNs as hiDev } from '../i18n/lang/hi/devotee';
import { devoteeNs as taDev } from '../i18n/lang/ta/devotee';
import { devoteeNs as teDev } from '../i18n/lang/te/devotee';
import { devoteeNs as mrDev } from '../i18n/lang/mr/devotee';
import { devoteeNs as guDev } from '../i18n/lang/gu/devotee';
import { devoteeNs as knDev } from '../i18n/lang/kn/devotee';
import { devoteeNs as mlDev } from '../i18n/lang/ml/devotee';
import { devoteeNs as saDev } from '../i18n/lang/sa/devotee';
import { orgNs as enOrg } from '../i18n/lang/en/org';
import { orgNs as bnOrg } from '../i18n/lang/bn/org';
import { orgNs as hiOrg } from '../i18n/lang/hi/org';
import { orgNs as taOrg } from '../i18n/lang/ta/org';
import { orgNs as teOrg } from '../i18n/lang/te/org';
import { orgNs as mrOrg } from '../i18n/lang/mr/org';
import { orgNs as guOrg } from '../i18n/lang/gu/org';
import { orgNs as knOrg } from '../i18n/lang/kn/org';
import { orgNs as mlOrg } from '../i18n/lang/ml/org';
import { orgNs as saOrg } from '../i18n/lang/sa/org';
import { ritual as enRit } from '../i18n/lang/en/ritual';
import { ritual as bnRit } from '../i18n/lang/bn/ritual';
import { ritual as hiRit } from '../i18n/lang/hi/ritual';
import { ritual as taRit } from '../i18n/lang/ta/ritual';
import { ritual as teRit } from '../i18n/lang/te/ritual';
import { ritual as mrRit } from '../i18n/lang/mr/ritual';
import { ritual as guRit } from '../i18n/lang/gu/ritual';
import { ritual as knRit } from '../i18n/lang/kn/ritual';
import { ritual as mlRit } from '../i18n/lang/ml/ritual';
import { ritual as saRit } from '../i18n/lang/sa/ritual';
import { suites as enSui } from '../i18n/lang/en/suites';
import { suites as bnSui } from '../i18n/lang/bn/suites';
import { suites as hiSui } from '../i18n/lang/hi/suites';
import { suites as taSui } from '../i18n/lang/ta/suites';
import { suites as teSui } from '../i18n/lang/te/suites';
import { suites as mrSui } from '../i18n/lang/mr/suites';
import { suites as guSui } from '../i18n/lang/gu/suites';
import { suites as knSui } from '../i18n/lang/kn/suites';
import { suites as mlSui } from '../i18n/lang/ml/suites';
import { suites as saSui } from '../i18n/lang/sa/suites';
import { margNs as enMarg } from '../i18n/lang/en/marg';
import { margNs as bnMarg } from '../i18n/lang/bn/marg';
import { margNs as hiMarg } from '../i18n/lang/hi/marg';
import { margNs as taMarg } from '../i18n/lang/ta/marg';
import { margNs as teMarg } from '../i18n/lang/te/marg';
import { margNs as mrMarg } from '../i18n/lang/mr/marg';
import { margNs as guMarg } from '../i18n/lang/gu/marg';
import { margNs as knMarg } from '../i18n/lang/kn/marg';
import { margNs as mlMarg } from '../i18n/lang/ml/marg';
import { margNs as saMarg } from '../i18n/lang/sa/marg';

const FRAGMENTS: Record<string, unknown[]> = {
  en: [enCore, enPro, enDev, enOrg, enRit, enSui, enMarg],
  bn: [bnCore, bnPro, bnDev, bnOrg, bnRit, bnSui, bnMarg],
  hi: [hiCore, hiPro, hiDev, hiOrg, hiRit, hiSui, hiMarg],
  ta: [taCore, taPro, taDev, taOrg, taRit, taSui, taMarg],
  te: [teCore, tePro, teDev, teOrg, teRit, teSui, teMarg],
  mr: [mrCore, mrPro, mrDev, mrOrg, mrRit, mrSui, mrMarg],
  gu: [guCore, guPro, guDev, guOrg, guRit, guSui, guMarg],
  kn: [knCore, knPro, knDev, knOrg, knRit, knSui, knMarg],
  ml: [mlCore, mlPro, mlDev, mlOrg, mlRit, mlSui, mlMarg],
  sa: [saCore, saPro, saDev, saOrg, saRit, saSui, saMarg],
};

function walk(node: unknown, path: string, out: Map<string, string>) {
  if (typeof node === 'string') { out.set(path, node); return; }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      walk(v, path ? `${path}.${k}` : k, out);
    }
  }
}

const perLang: Record<string, Map<string, string>> = {};
for (const [code, frags] of Object.entries(FRAGMENTS)) {
  const m = new Map<string, string>();
  for (const f of frags) walk(f, '', m);
  perLang[code] = m;
}

describe('full-dictionary census (Batch 3)', () => {
  it('every language carries exactly 8,394 leaves', () => {
    for (const [code, m] of Object.entries(perLang)) {
      expect({ code, leaves: m.size }).toEqual({ code, leaves: 8394 });
    }
  });
  it('every language has the identical leaf-path set as en', () => {
    const enKeys = [...perLang.en.keys()].sort();
    for (const [code, m] of Object.entries(perLang)) {
      expect({ code, keys: [...m.keys()].sort() }).toEqual({ code, keys: enKeys });
    }
  });
  it('no leaf is empty in any language', () => {
    for (const [code, m] of Object.entries(perLang)) {
      for (const [path, v] of m) {
        if (typeof v !== 'string' || v.length === 0) {
          throw new Error(`empty/non-string leaf ${code}:${path}`);
        }
      }
    }
  });
});
