/**
 * makerCheckerGuard.contract.test.ts — Maker–Checker Phase 2 ratchet.
 * =====================================================================
 * Design: maker-checker-design.md §4 Phase 2 — "a source-guard test
 * in the deskCountGuard pattern: enumerate direct
 * addTreasuryTransaction call sites that construct type: 'Expense'
 * payloads; assert each is either inside the helper, the approvals
 * executor, the gated desks, or an explicit allowlist with a
 * reason. New ungated expense call sites fail CI."
 *
 * The law this pins (Phase 1 + Phase 2 coverage):
 *   An Expense voucher at/above the workspace threshold posts ONLY
 *   through the maker–checker gate — a desk files it via
 *   lib/fileOrPostPayout (or the Copilot draft path files it), a
 *   DIFFERENT checker approves, and the ApprovalsPanel executor
 *   posts the sealed voucher. The shared writer itself is never
 *   gated (design §3 — five-condition verdict).
 *
 * How the ratchet works:
 *   1. EVERY production file that calls the shared writer is in the
 *      explicit inventory below, with its exact call count. A new
 *      writer call anywhere — income or expense — fails until a
 *      human classifies it here. Coverage can only grow on purpose.
 *   2. Every file that both constructs an Expense payload AND calls
 *      the writer must be classified: GATED (routes through
 *      fileOrPostPayout), EXECUTOR (the approvals applier), COPILOT
 *      (files via draftNeedsApproval), or EXCEPTION with its reason
 *      written down. There is no silent allowlist.
 *   3. Gated desks must actually contain the helper call; removing
 *      the gate from a desk fails even if its writer count is kept.
 *
 * Known limits, stated honestly: this is a source-text guard. A
 * determined client writing Firestore directly is Phase 3's
 * rules-side problem (approvalRequestId + digest in rules), not
 * something a client test can prove.
 */
import * as fs from 'fs';
import * as path from 'path';

const SRC = path.resolve(__dirname, '..', '..');

function productionFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'tests') continue;
      out.push(...productionFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/** Strip block comments and whole-line // comments so prose that
 *  merely mentions the writer is never counted as a call site. */
function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
}

interface FileFacts {
  rel: string;
  text: string;
  writerCalls: number;
  constructsExpense: boolean;
}

const facts: FileFacts[] = productionFiles(SRC).map((full) => {
  const text = stripComments(fs.readFileSync(full, 'utf-8'));
  return {
    rel: path.relative(path.resolve(SRC, '..'), full).split(path.sep).join('/'),
    text,
    writerCalls: (text.match(/addTreasuryTransaction\s*\(/g) || []).length,
    // An Expense payload construction: a literal, either arm of a
    // conditional type, or the Treasury desk's voucherType field.
    constructsExpense:
      /type:\s*(?:'Expense'|[^,\n]*\?\s*'Income'\s*:\s*'Expense'|[^,\n]*\?\s*'Expense'\s*:|voucherType\b)/.test(
        text
      ),
  };
});

const byRel = new Map(facts.map((f) => [f.rel, f]));

/**
 * The complete writer-call inventory: file -> exact call count.
 * Adding a call site anywhere fails the first test until the new
 * site is classified here AND, if it can construct an Expense,
 * routed through the gate or excepted with a reason below.
 */
const WRITER_INVENTORY: Record<string, number> = {
  // Copilot adapter + gated draft committer
  'src/ai/components/AssistantSheet.tsx': 1,
  'src/ai/org/commitDraft.ts': 1,
  // Suite tabs — income, except the three Phase 2 gated tabs
  'src/annakshetra/BhandaraTab.tsx': 1,
  'src/annakshetra/InventoryTab.tsx': 1,
  'src/ashram/ReportsTab.tsx': 1,
  'src/ashram/StaysTab.tsx': 1,
  'src/cashcustody/DepositTab.tsx': 1,
  'src/goshala/SponsorshipTab.tsx': 1,
  'src/goshala/VyayaTab.tsx': 1,
  'src/matha/DakshinaTab.tsx': 1,
  'src/pathshala/FeeTab.tsx': 1,
  'src/sabha/DuesTab.tsx': 1,
  'src/sabha/WelfareTab.tsx': 1,
  'src/samskara/CeremonyTab.tsx': 1,
  'src/satsang/FundTab.tsx': 1,
  'src/tirth/SevaTab.tsx': 1,
  'src/utsav/BudgetTab.tsx': 1,
  'src/utsav/VendorsTab.tsx': 1,
  'src/yoga/FeesTab.tsx': 1,
  // BahiKhata batch import (income lines + opening) and its undo
  'src/bahikhata/commit.ts': 2,
  'src/bahikhata/undo.ts': 2,
  // Desks and panels
  'src/components/common/QuickChandaModal.tsx': 1,
  'src/components/domain2/BhoomiRealEstateDesk.tsx': 1,
  'src/components/domain2/BlindHundiAuditDesk.tsx': 1,
  'src/components/domain2/HundiCountingAuditDesk.tsx': 1,
  'src/components/domain2/NilamDesk.tsx': 1,
  'src/components/domain2/QuickChandaPOS.tsx': 1,
  'src/components/domain2/TreasuryLedgerDesk.tsx': 1,
  'src/components/domain2/VahanFleetDesk.tsx': 2,
  'src/components/domain4/AshramGoshalaGurukulDesk.tsx': 2,
  'src/components/domain4/SmartBhandarProcurementDesk.tsx': 1,
  'src/components/festival/SponsorsStallsPanel.tsx': 1,
  'src/components/festival/TicketSalesPanel.tsx': 2,
  // The approvals executor — the one sanctioned ungated post
  'src/components/org/ApprovalsPanel.tsx': 1,
  // The writer's own home: internal auto-log calls (income only,
  // pinned separately below)
  'src/context/DataContext.tsx': 5,
};

/** Desks/tabs whose Expense path must route through the helper. */
const GATED_DESKS = [
  'src/components/domain2/TreasuryLedgerDesk.tsx',
  'src/components/domain2/VahanFleetDesk.tsx',
  'src/components/domain4/SmartBhandarProcurementDesk.tsx',
  'src/goshala/VyayaTab.tsx',
  'src/utsav/BudgetTab.tsx',
  'src/utsav/VendorsTab.tsx',
  // Phase 2 coverage additions
  'src/annakshetra/InventoryTab.tsx',
  'src/sabha/WelfareTab.tsx',
  'src/satsang/FundTab.tsx',
];

/**
 * Expense-constructing writer callers that are NOT gated, each with
 * the reason on record. Adding to this list is a policy decision a
 * reviewer must see — that visibility is the point of the ratchet.
 */
const EXCEPTIONS: Record<string, string> = {
  'src/components/festival/TicketSalesPanel.tsx':
    'Desk refund of venue cash already received: the Expense reverses ' +
    'income the desk took in, and the pass is stamped refunded in the ' +
    'same flow. Gating it would leave cash handed back with no ledger ' +
    'row if a checker rejected, and the ticket state is coupled to ' +
    'the post. Needs a designed refund-approval flow, not a wiring fix.',
  'src/bahikhata/undo.ts':
    'Compensating reversals of imported donation income / opening ' +
    'balance during batch undo — not payouts. Gating a reversal ' +
    'would break undo exactly-once (design §3(i)).',
  'src/context/DataContext.tsx':
    'The writer definition itself. Its internal auto-log calls are ' +
    'income-only (pinned below); its Expense literals are seed rows, ' +
    'never posts through the writer.',
};

describe('Maker–Checker Phase 2 — the source-guard ratchet', () => {
  it('every writer call site is in the explicit inventory, counts exact', () => {
    const actual: Record<string, number> = {};
    for (const f of facts) {
      if (f.writerCalls > 0) actual[f.rel] = f.writerCalls;
    }
    expect(actual).toEqual(WRITER_INVENTORY);
  });

  it('every Expense-constructing writer caller is gated, the executor, the Copilot path, or an excepted site with a reason', () => {
    const classified = new Set<string>([
      ...GATED_DESKS,
      'src/components/org/ApprovalsPanel.tsx', // executor
      'src/ai/org/commitDraft.ts', // Copilot gated path
      ...Object.keys(EXCEPTIONS),
    ]);
    const offenders = facts
      .filter((f) => f.writerCalls > 0 && f.constructsExpense)
      .map((f) => f.rel)
      .filter((rel) => !classified.has(rel));
    expect(offenders).toEqual([]);
    // And every exception really is an expense-constructing caller —
    // a stale exception that no longer applies must be removed.
    for (const rel of Object.keys(EXCEPTIONS)) {
      const f = byRel.get(rel);
      expect(f).toBeDefined();
      expect(f!.writerCalls).toBeGreaterThan(0);
      expect(f!.constructsExpense).toBe(true);
      expect(EXCEPTIONS[rel].length).toBeGreaterThan(40);
    }
  });

  it('every gated desk actually routes through fileOrPostPayout', () => {
    for (const rel of GATED_DESKS) {
      const f = byRel.get(rel);
      expect(f).toBeDefined();
      expect(f!.text).toContain('fileOrPostPayout({');
      expect(f!.text).toContain("t('org.access.approvals.payoutFiled')");
    }
  });

  it('the helper files above threshold and never posts a held voucher', () => {
    const helper = byRel.get('src/lib/fileOrPostPayout.ts');
    expect(helper).toBeDefined();
    expect(helper!.text).toContain('payoutNeedsApproval(tx, payoutApprovalThreshold(workspace))');
    expect(helper!.text).toContain('approvalService.request(');
    expect(helper!.text).toContain("return 'filed'");
    // The writer is reached only through the desk-supplied post().
    expect(helper!.writerCalls).toBe(0);
  });

  it('the executor posts only the sealed payload of an approved payout', () => {
    const panel = byRel.get('src/components/org/ApprovalsPanel.tsx');
    expect(panel).toBeDefined();
    expect(panel!.text).toContain("r.kind === 'treasury.payout'");
    expect(panel!.text).toContain('(r.payload as unknown as PayoutPayload).tx');
    expect(panel!.writerCalls).toBe(1);
  });

  it('the Copilot path files above threshold instead of posting', () => {
    const commit = byRel.get('src/ai/org/commitDraft.ts');
    expect(commit).toBeDefined();
    expect(commit!.text).toContain('draftNeedsApproval(draft, env.threshold)');
    expect(commit!.text).toContain('services.filePayoutApproval(');
    const sheet = byRel.get('src/ai/components/AssistantSheet.tsx');
    expect(sheet).toBeDefined();
    expect(sheet!.text).toContain('commitCopilotDraft');
  });

  it("DataContext's internal writer calls are income-only auto-logs", () => {
    const dc = byRel.get('src/context/DataContext.tsx');
    expect(dc).toBeDefined();
    const calls = [...dc!.text.matchAll(/addTreasuryTransaction\s*\(/g)];
    expect(calls.length).toBe(5);
    for (const m of calls) {
      const snippet = dc!.text.slice(m.index, (m.index || 0) + 700);
      expect(snippet).toContain("type: 'Income'");
    }
  });
});
