import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { ErrorBoundary } from '../common/ErrorBoundary';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { KpiCardSkeleton, TableSkeleton } from '../common/DeskSkeletons';
import { EmptyState } from '../common/EmptyState';
import { Button, Chip, DeskHero, Modal, StatusChip, StickySummaryBar } from '../common/ui';
import { isTxCancelled, isTxCancellable, buildCancellation } from '../../lib/txCancellation';
import { Segmented } from '../common/ui/Segmented';
import { OfflineSevakStatus } from '../common/OfflineSevakStatus';
import { DataExportButton } from '../common/DataExportButton';
import { formatDateIST } from '../../utils/format';
import { Money } from '../common/Money';
import {
  resolveWorkspaceCurrency,
  formatWorkspaceAmount,
  org80GStatus,
  eightyGReceiptGate,
} from '../../lib/treasuryDisplay';
import { SampleBadge } from '../common/SampleBadge';
import { PracticeBadge } from '../common/PracticeBadge';
import { isSampleRecord } from '../../lib/sampleData';
import { workspaceRegistry } from '../../lib/workspaceRegistry';
import {
  fireSuggestion,
  milestoneFired,
  markMilestone,
  usePendingSuggestions,
  enableModule,
} from '../../suggestions/store';
import { SuggestionCard, ModuleUpsellCard } from '../../suggestions/cards';
import {
  Landmark,
  Plus,
  Search,
  Filter,
  Download,
  Receipt,
  FileSpreadsheet,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
  Image as ImageIcon,
  X,
  CheckCircle2,
  Calendar,
  Layers,
  FileText,
  Printer,
  ChevronDown,
  Building,
  CreditCard,
  AlertCircle,
  Sparkles,
  Lock,
  TrendingUp,
} from 'lucide-react';
import { useAuthWorkspace } from '../../context/AuthWorkspaceContext';
import { useMembership } from '../../context/MembershipContext';
import { OrgRequestLedger, canViewOrgLedger } from '../../chat/OrgRequestLedger';
import { useData } from '../../context/DataContext';
import { WindowedNotice } from '../common/WindowedNotice';
import { TreasuryTransaction } from '../../types';
import { generateTaxReceiptPDF, generateTreasuryLedgerPDF } from '../../utils/pdfGenerator';
import { receiptCoverageFor } from '../../lib/receiptCoverage';
import { RecordHistory } from '../audit/RecordHistory';
import { ApprovalsPanel } from '../org/ApprovalsPanel';
import { fileOrPostPayout } from '../../lib/fileOrPostPayout';
import { resolveActorName } from '../../bahikhata/bahikhataStore';
import { consumeDeskPanel, DESK_PANEL_EVENT } from '../../lib/deskPanel';
import { printThermalReceipt } from '../../utils/printUtils';
import { useToast } from '../../context/ToastContext';
import { compressExpenseMemo } from '../../utils/imageCompression';
import { MemberSearchSelect } from '../common/MemberSearchSelect';
import { getTransactions } from '../../services/treasuryService';
import { todayLocalYmd } from '../../lib/localDate';
import { GuideButton } from '../suchana/GuideButton';
import { AuditTrailView } from '../treasury/AuditTrailDesk';
import { BahiKhataDesk } from '../../bahikhata/BahiKhataDesk';
import { useLanguage } from '../../context/LanguageContext';
import { CHART } from '../../lib/designTokens';

interface TreasuryLedgerDeskProps {
  onOpenQuickPay?: () => void;
  onNavigate?: (module: string) => void;
}

type FundType = 'Unrestricted' | 'Restricted';

interface FundDefinition {
  id: string;
  name: string;
  type: FundType;
  description: string;
  keywords: string[];
}

const TRUST_FUNDS: FundDefinition[] = [
  {
    id: 'general',
    name: 'General Trust Fund',
    type: 'Unrestricted',
    description: 'Unrestricted general donations, temple hundi, operational expenses & administrative overhead',
    keywords: ['general', 'chanda', 'pranami', 'hundi', 'maintenance', 'utility', 'utilities', 'office', 'admin'],
  },
  {
    id: 'annadanam',
    name: 'Annadanam & Prasad Fund',
    type: 'Restricted',
    description: 'Earmarked solely for prasad preparation, community meals, grains, and bhandara seva',
    keywords: ['annadanam', 'prasad', 'bhandara', 'catering', 'food', 'groceries', 'ration', 'bhog'],
  },
  {
    id: 'nirman',
    name: 'Mandir Nirman & Capital Fund',
    type: 'Restricted',
    description: 'Earmarked for sanctum construction, stone carving, architecture, land, and temple renovation',
    keywords: ['nirman', 'mandir nirman', 'construction', 'renovation', 'building', 'stone', 'capital', 'expansion'],
  },
  {
    id: 'gauseva',
    name: 'Gau Seva & Gaushala Fund',
    type: 'Restricted',
    description: 'Earmarked for sacred cow protection, fodder, veterinary care, and gaushala shelter',
    keywords: ['gau', 'cow', 'gaushala', 'grass', 'fodder', 'veterinary'],
  },
  {
    id: 'puja_utsav',
    name: 'Pooja & Utsav Seva Fund',
    type: 'Restricted',
    description: 'Earmarked for special festival celebrations, floral decorations, yajnas, and priest honorariums',
    keywords: ['utsav', 'festival', 'pooja', 'puja', 'yajna', 'dakshina', 'purohit', 'flower', 'decor', 'setup', 'durga'],
  },
];

/* E1: donut palette is the CHART token palette (gold, peacock,
   brass, kumkum, peacock-light) — no private rainbow hex. */
const DONUT_COLORS = CHART.donut;

const CHART_TOOLTIP_STYLE = {
  backgroundColor: CHART.tooltipBg,
  border: `1px solid ${CHART.tooltipBorder}`,
  borderRadius: '12px',
  fontSize: '12px',
  color: CHART.tooltipText,
};

interface FundCardProps {
  fund: FundDefinition;
  income: number;
  expense: number;
  net: number;
  isSelected: boolean;
  onSelect: (id: string) => void;
  /** QUEUED #51: amounts render in the workspace's operating currency. */
  formatAmount: (n: number) => string;
}

/** Memoized presentational fund card — re-renders only when its own fund data or selection changes. */
const FundCard: React.FC<FundCardProps> = React.memo(({ fund, income, expense, net, isSelected, onSelect, formatAmount }) => {
  const { t } = useLanguage();
  return (
    <button
      type="button"
      onClick={() => onSelect(isSelected ? 'all' : fund.id)}
      className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
        isSelected
          ? 'bg-sanctum-sandal border-saffron-600 shadow-card ring-1 ring-saffron-600/50'
          : 'bg-sanctum-sandal/70 border-stone-200 hover:border-stone-200'
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-1 mb-1">
          <span
            className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded ${
              fund.type === 'Unrestricted'
                ? 'bg-peacock-100 text-peacock-700 border border-peacock-300'
                : 'bg-emerald-100 text-emerald-700 border border-emerald-300'
            }`}
          >
            {fund.type}
          </span>
          {isSelected && <span className="text-[10px] font-bold text-saffron-800">Active</span>}
        </div>
        <p className="font-bold text-xs text-temple-900 line-clamp-1">{fund.name}</p>
        <p className="text-[10px] text-temple-600 mt-0.5 line-clamp-1">{fund.description}</p>
      </div>

      <div className="mt-3 pt-2 border-t border-stone-200">
        <div className="flex justify-between text-[11px]">
          <span className="text-temple-600">{t('org.finance.treasury.netCorpus')}</span>
          <span className={`font-bold ${net >= 0 ? 'text-amber-700' : 'text-rose-600'}`}>
            <Money value={formatAmount(net)} />
          </span>
        </div>
        <div className="flex justify-between text-[10px] text-temple-600 mt-0.5">
          <span className="text-emerald-600">+{formatAmount(income)}</span>
          <span className="text-rose-600">-{formatAmount(expense)}</span>
        </div>
      </div>
    </button>
  );
});

export const TreasuryLedgerDesk: React.FC<TreasuryLedgerDeskProps> = ({ onOpenQuickPay, onNavigate }) => {
  const { activeWorkspace, activeWorkspaceId, updateWorkspaceDetails, checkPermission, firebaseUser, effectiveRole } = useAuthWorkspace();
  const workspaceId = activeWorkspaceId || activeWorkspace?.id || 'DEMO_ws-mandir';

  // P2P request ledger (trustee/accountant only) — role from the membership edge.
  const { myMemberships } = useMembership();
  const myOrgRole = myMemberships.find((m) => m.workspaceId === workspaceId)?.role || '';
  const [p2pLedgerOpen, setP2pLedgerOpen] = useState(false);
  const [showBahiKhata, setShowBahiKhata] = useState(false);
  // D-06: the Sidebar's Bahi-Khata door deep-links here. The door
  // records a consume-once panel request (lib/deskPanel) BEFORE
  // navigating and fires DESK_PANEL_EVENT for the already-mounted
  // case; both paths land in openBahiKhataFromDoor, which honours
  // the same Auditor exclusion as the hero door below (the panel is
  // a write/review surface — Auditors never get it auto-opened).
  const bahiKhataPanelRef = useRef<HTMLDivElement | null>(null);
  const openBahiKhataFromDoor = useCallback(() => {
    if (effectiveRole !== 'Auditor') {
      setShowBahiKhata(true);
      requestAnimationFrame(() => {
        bahiKhataPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [effectiveRole]);
  useEffect(() => {
    if (consumeDeskPanel('treasury') === 'bahikhata') openBahiKhataFromDoor();
    const onPanel = (e: Event) => {
      const detail = (e as CustomEvent).detail as { desk?: string; panel?: string } | undefined;
      if (detail?.desk === 'treasury' && detail?.panel === 'bahikhata') openBahiKhataFromDoor();
    };
    window.addEventListener(DESK_PANEL_EVENT, onPanel);
    return () => window.removeEventListener(DESK_PANEL_EVENT, onPanel);
  }, [openBahiKhataFromDoor]);
  // F-TREAS-1: overflow menu for the secondary actions (toolbar shows ≤4).
  const [showMoreActions, setShowMoreActions] = useState(false);
  // Wave 2 (W2.1): cancel-with-reason — the entry being cancelled and
  // the reason being written for it. The row is never deleted; the
  // cancellation stamp + reason stay on the record forever.
  const [cancelTx, setCancelTx] = useState<TreasuryTransaction | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  // FIX BATCH F3 — More-menu dismissal that no ancestor can trap.
  // The menu's only dismissal used to be its fixed transparent
  // backdrop: a `position: fixed` element is trapped by any
  // backdrop-filter / transform / filter ancestor (the fixed-overlay
  // ancestor trap this codebase has hit before), so at narrow widths
  // the backdrop could shrink to a strip and outside taps never
  // reached it — and Escape had no handler at all (Full-App Test #2,
  // F3). While the menu is open, dismissal now ALSO lives on
  // document-level listeners scoped by these refs: Escape closes
  // (and returns focus to the trigger); a pointer-down anywhere
  // outside the menu AND the trigger closes. Pointer-downs inside
  // either are ignored, so item clicks and the trigger's own toggle
  // behave exactly as before; the backdrop stays as a third path.
  const moreActionsBtnRef = useRef<HTMLButtonElement | null>(null);
  const moreActionsMenuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!showMoreActions) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setShowMoreActions(false);
      moreActionsBtnRef.current?.focus();
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (moreActionsMenuRef.current?.contains(target)) return;
      if (moreActionsBtnRef.current?.contains(target)) return;
      setShowMoreActions(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [showMoreActions]);
  const { t, safeTranslate } = useLanguage();
  const { donations, addTreasuryTransaction, addDevotee, recordsForBranch, activeBranchId, collectionWindows, treasuryExactTotals, updateTreasuryTransaction } = useData();
  const { showToast } = useToast();
  // QUEUED #51 (D10a): every amount/label in this desk renders in the
  // workspace's OWN operating currency (Settings → Operating Currency) —
  // a BDT org must never see ₹ here. Resolved once from AuthWorkspace.
  const wsCurrency = resolveWorkspaceCurrency(activeWorkspace);
  const fmtAmount = (n: number) => formatWorkspaceAmount(n, wsCurrency);
  // QUEUED #51 (D10b): the org half of the 80G gate — marking + official
  // certificates are possible only when the org is registered AND a real
  // identifier (URN / Reg. No) is on file.
  const org80G = org80GStatus(activeWorkspace);
  const canMark80G = org80G.officialCapable;
  const { suggestions: sevaSuggestions, dismiss: dismissSevaSuggestion } = usePendingSuggestions(workspaceId);

  // Suggestion-trigger availability: "already in this org's working
  // set" (registry native or adopted). Since the 2026-10-23 redesign
  // every desk is present, so this no longer decides whether a desk
  // EXISTS — only whether a suggestion about it is still worth firing.
  const isModuleAvailable = (id: string) => {
    if (!activeWorkspace) return true;
    const natives = workspaceRegistry[activeWorkspace.type] || [];
    const enabled = activeWorkspace.enabledModules || [];
    return natives.includes(id) || enabled.includes(id);
  };

  const handleOpenSuggestion = (moduleId: string) => {
    if (!activeWorkspace) return;
    // Module-system redesign (2026-10-23): nothing is installed any
    // more — the desk is already present. Acting on a suggestion
    // records the adoption (workspace state — Trustee+ only, the V1
    // RBAC law this handler always carried) and opens the desk.
    if (!checkPermission(['TRUSTEE', 'SuperAdmin'])) {
      showToast(t('surfaces.treasury.onlyTrusteesCanAdoptNewDesks'), 'error', 'Permission Denied');
      return;
    }
    enableModule(activeWorkspace.enabledModules, moduleId, updateWorkspaceDetails, workspaceId);
    window.dispatchEvent(
      new CustomEvent('sanatani:navigate', { detail: { module: moduleId } })
    );
  };

  // Seva Suggestions — trigger (b): donation volume milestone. When recorded
  // donations cross 25, Donor Care & Win-Back becomes genuinely useful.
  // Fires once per workspace; sticky-dismissed suggestions never re-fire.
  useEffect(() => {
    const count = (donations || []).length;
    if (count >= 25 && !milestoneFired(workspaceId, 'donation-volume-25')) {
      markMilestone(workspaceId, 'donation-volume-25');
      fireSuggestion(
        workspaceId,
        'donorCare',
        {
          en: `${count} donations recorded — Donor Care & Win-Back thanks first-time donors and brings lapsed ones back.`,
          hi: `${count} दान दर्ज — डोनर केयर पहली बार के दाताओं को धन्यवाद देता है और छूटे हुओं को वापस लाता है।`,
          bn: `${count}টি অনুদান নথিভুক্ত — ডোনার কেয়ার প্রথমবারের দাতাদের ধন্যবাদ জানায় ও হারানোদের ফিরিয়ে আনে।`,
        },
        isModuleAvailable
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [(donations || []).length, workspaceId]);

  const [treasury, setTreasury] = useState<TreasuryTransaction[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchTransactions = async () => {
    if (!workspaceId) return;
    setLoading(true);
    try {
      const records = await getTransactions(workspaceId);
      if (records && records.length > 0) {
        setTreasury(records as TreasuryTransaction[]);
      } else {
        // QUEUED #45 seed law: an empty legacy store means EMPTY. This used
        // to fall back to the hard-coded INITIAL_TREASURY fixtures, so every
        // real org "hydrated" six fictitious Aug-2026 vouchers (NET ₹97,600)
        // on first interaction. Empty means empty.
        setTreasury([]);
      }
    } catch (err: any) {
      console.warn('Notice: treasury fetch failed — showing the honest empty ledger:', err?.message || err);
      setTreasury([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions();
  }, [workspaceId]);

  // Combine treasury and donations ensuring no missing records.
  // Multi-branch: DataContext `donations` is the single source of truth — it
  // is workspace- and branch-filtered and carries the correct branchId. The
  // Firestore-fetched local `treasury` state is used ONLY as a fallback when
  // DataContext is empty, because it can hold stale copies without branchId
  // that would otherwise leak across branches.
  const allLedgerRecords = useMemo(() => {
    const source =
      donations && donations.length > 0
        ? donations
        : recordsForBranch(treasury || [], activeBranchId);
    return [...source].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [treasury, donations, activeBranchId, recordsForBranch]);

  // Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'Income' | 'Expense'>('all');
  const [selectedFundId, setSelectedFundId] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Date-range validation: an inverted range (start > end) is flagged and ignored by the filter.
  const dateRangeInvalid = Boolean(startDate && endDate && startDate > endDate);
  const prevInvalidRef = useRef(false);
  useEffect(() => {
    if (dateRangeInvalid && !prevInvalidRef.current) {
      showToast(t('org.finance.treasury.startDateIsAfterTheEndDateTheDateFilterI'), 'warning', 'Date Range');
    }
    prevInvalidRef.current = dateRangeInvalid;
  }, [dateRangeInvalid, showToast]);

  // Reset every filter back to its default
  const resetFilters = () => {
    setSelectedFundId('all');
    setSelectedCategory('all');
    setFilterType('all');
    setStartDate('');
    setEndDate('');
    setSearchTerm('');
  };

  const hasActiveFilters =
    filterType !== 'all' ||
    selectedFundId !== 'all' ||
    selectedCategory !== 'all' ||
    Boolean(startDate) ||
    Boolean(endDate) ||
    Boolean(searchTerm.trim());

  // Modals State
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [selectedMemoUrl, setSelectedMemoUrl] = useState<string | null>(null);
  // Blueprint A: per-record history (master audit stream) for one voucher.
  const [historyTxId, setHistoryTxId] = useState<string | null>(null);

  // New Voucher Form State
  const [voucherType, setVoucherType] = useState<'Income' | 'Expense'>('Expense');
  // Audit Batch 1: the voucher day is the LOCAL day. toISOString()
  // is UTC — from local midnight to ~06:00 (+5:30/+6) it defaulted
  // the form to yesterday, so a voucher "for today" was recorded
  // under yesterday's date (the audit's 29→28 shift).
  const [voucherDate, setVoucherDate] = useState(() => todayLocalYmd());
  // Audit Batch 1: honest pending state while a voucher's write
  // settles — the Post button waits, and success is only celebrated
  // from DataContext's onSettled callback.
  const [postingVoucher, setPostingVoucher] = useState(false);
  const [voucherAmount, setVoucherAmount] = useState<number | ''>('');
  const [voucherCategory, setVoucherCategory] = useState('Utilities & Maintenance');
  const [voucherFundId, setVoucherFundId] = useState('general');
  const [voucherEntityName, setVoucherEntityName] = useState('');
  const [voucherPaymentMode, setVoucherPaymentMode] = useState('Bank Transfer (NEFT/RTGS)');
  const [voucherRefNo, setVoucherRefNo] = useState('');
  const [voucherPurpose, setVoucherPurpose] = useState('');
  const [voucherHandledBy, setVoucherHandledBy] = useState((activeWorkspace as any)?.custodianName || 'Treasury Sevadar');
  const [voucherIs80G, setVoucherIs80G] = useState(false);
  const [voucherMemoUrl, setVoucherMemoUrl] = useState('');
  const [isUploadingMemo, setIsUploadingMemo] = useState(false);
  // Pillar 4 — Audit Trail view toggle (trustee/accountant-only trail)
  const [showAuditTrail, setShowAuditTrail] = useState(false);

  // Categorize a transaction into a Fund
  const getTransactionFund = (tx: TreasuryTransaction): FundDefinition => {
    const text = `${tx.category || ''} ${tx.purpose || ''} ${tx.eventName || ''}`.toLowerCase();

    for (const fund of TRUST_FUNDS) {
      if (fund.id === 'general') continue;
      if (fund.keywords.some((kw) => text.includes(kw))) {
        return fund;
      }
    }
    return TRUST_FUNDS[0]; // Default to General Fund
  };

  // Top-Level Financial KPIs
  const financialKPIs = useMemo(() => {
    // F2: in large-organisation (windowed) mode with a successful
    // server aggregation, the headline KPIs are EXACT full-ledger
    // totals — not sums over the loaded window. Otherwise they are
    // computed from the loaded records and WindowedNotice labels them.
    if (collectionWindows.treasury.windowed && treasuryExactTotals) {
      return {
        totalIncome: treasuryExactTotals.totalIncome,
        totalExpense: treasuryExactTotals.totalExpense,
        netBalance: treasuryExactTotals.totalIncome - treasuryExactTotals.totalExpense,
      };
    }
    let income = 0;
    let expense = 0;

    for (const tx of allLedgerRecords) {
      // Blueprint D: practice rows are visible in this desk's list
      // (badged) but never in its totals — the same law the
      // aggregates fold enforces everywhere else.
      if (tx.isPractice) continue;
      // Wave 2 (W2.1): a cancelled entry stays visible in the list
      // (struck through, with its reason) but never counts as money.
      if (isTxCancelled(tx)) continue;
      if (tx.type === 'Income') {
        income += Number(tx.amount || 0);
      } else if (tx.type === 'Expense') {
        expense += Number(tx.amount || 0);
      }
    }

    return {
      totalIncome: income,
      totalExpense: expense,
      netBalance: income - expense,
    };
  }, [allLedgerRecords, collectionWindows.treasury.windowed, treasuryExactTotals]);

  // Clean Dashboard D3 — the Day Band's three day/week sums (NEW
  // COMPUTATIONS, spec §3.3): Collections Today, Expenses Today and
  // This Week Net over the desk's own ledger records, using the Day
  // Band day-filter pattern (D1, Role Home): the record's ISO day
  // ((tx.date || '').slice(0, 10)) against the local calendar day;
  // the week is the last 7 days including today. Practice rows never
  // count (the desk's totals law, as in financialKPIs above). Unlike
  // the headline KPIs these sums have no server exact-totals rescue,
  // so in windowed mode the band cards carry the honesty pill — a
  // windowed sum is never presented as exact.
  const dayFigures = useMemo(() => {
    const ymd = (d: Date) => {
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${d.getFullYear()}-${m}-${day}`;
    };
    const today = ymd(new Date());
    const weekStartDate = new Date();
    weekStartDate.setDate(weekStartDate.getDate() - 6);
    const weekStart = ymd(weekStartDate);
    let collectionsToday = 0;
    let collectionsTodayCount = 0;
    let expensesToday = 0;
    let expensesTodayCount = 0;
    let weekIncome = 0;
    let weekExpense = 0;
    let weekEntries = 0;
    for (const tx of allLedgerRecords) {
      if (tx.isPractice) continue;
      if (isTxCancelled(tx)) continue;
      const day = (tx.date || '').slice(0, 10);
      const amount = Number(tx.amount || 0);
      if (day === today) {
        if (tx.type === 'Income') {
          collectionsToday += amount;
          collectionsTodayCount += 1;
        } else if (tx.type === 'Expense') {
          expensesToday += amount;
          expensesTodayCount += 1;
        }
      }
      if (day >= weekStart && day <= today) {
        if (tx.type === 'Income') {
          weekIncome += amount;
          weekEntries += 1;
        } else if (tx.type === 'Expense') {
          weekExpense += amount;
          weekEntries += 1;
        }
      }
    }
    return {
      collectionsToday,
      collectionsTodayCount,
      expensesToday,
      expensesTodayCount,
      weekNet: weekIncome - weekExpense,
      weekEntries,
    };
  }, [allLedgerRecords]);
  const bandWindowed = collectionWindows.treasury.windowed;

  // Fund Segregation Breakdown (Restricted vs. Unrestricted)
  const fundBreakdown = useMemo(() => {
    const map = new Map<string, { fund: FundDefinition; income: number; expense: number; net: number }>();

    for (const f of TRUST_FUNDS) {
      map.set(f.id, { fund: f, income: 0, expense: 0, net: 0 });
    }

    for (const tx of allLedgerRecords) {
      if (tx.isPractice) continue;
      const fund = getTransactionFund(tx);
      const entry = map.get(fund.id);
      if (entry) {
        if (tx.type === 'Income') {
          entry.income += Number(tx.amount || 0);
        } else {
          entry.expense += Number(tx.amount || 0);
        }
        entry.net = entry.income - entry.expense;
      }
    }

    let unrestrictedNet = 0;
    let restrictedNet = 0;

    map.forEach((val) => {
      if (val.fund.type === 'Unrestricted') {
        unrestrictedNet += val.net;
      } else {
        restrictedNet += val.net;
      }
    });

    return {
      funds: Array.from(map.values()),
      unrestrictedNet,
      restrictedNet,
    };
  }, [allLedgerRecords]);

  // Filtered transactions list
  const filteredTransactions = useMemo(() => {
    return allLedgerRecords.filter((tx) => {
      // Type filter
      if (filterType !== 'all' && tx.type !== filterType) return false;

      // Date range filter (ignored when the range is inverted)
      if (!dateRangeInvalid) {
        if (startDate && tx.date < startDate) return false;
        if (endDate && tx.date > endDate) return false;
      }

      // Fund filter
      if (selectedFundId !== 'all') {
        const txFund = getTransactionFund(tx);
        if (txFund.id !== selectedFundId) return false;
      }

      // Category filter
      if (selectedCategory !== 'all' && tx.category !== selectedCategory) return false;

      // Search query filter
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const categoryMatch = tx.category?.toLowerCase().includes(q);
        const entityMatch =
          tx.devoteeName?.toLowerCase().includes(q) ||
          tx.vendorName?.toLowerCase().includes(q);
        const purposeMatch = tx.purpose?.toLowerCase().includes(q);
        const refMatch = (tx.referenceNo || tx.id || tx.taxReceiptNumber)?.toLowerCase().includes(q);
        const custodyMatch = tx.handledBy?.toLowerCase().includes(q);

        if (!categoryMatch && !entityMatch && !purposeMatch && !refMatch && !custodyMatch) {
          return false;
        }
      }

      return true;
    });
  }, [allLedgerRecords, filterType, dateRangeInvalid, startDate, endDate, selectedFundId, selectedCategory, searchTerm]);

  // Wave 1 (Khatabook/Sheets + Tally patterns): the sticky totals strip
  // describes the FILTERED list — the entries actually on screen — and
  // follows the desk's totals law (practice rows never count, exactly
  // as financialKPIs above). Tapping a headline total drills into its
  // entries: the type filter narrows the list and the view scrolls to
  // it, so a total and its entries can never drift apart.
  const filteredTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filteredTransactions) {
      if (tx.isPractice) continue;
      if (isTxCancelled(tx)) continue;
      if (tx.type === 'Income') income += Number(tx.amount || 0);
      else if (tx.type === 'Expense') expense += Number(tx.amount || 0);
    }
    return { income, expense, net: income - expense };
  }, [filteredTransactions]);

  const drillToType = (type: 'Income' | 'Expense') => {
    setFilterType(type);
    requestAnimationFrame(() => {
      document
        .getElementById('treasury-ledger-totals')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  // Wave 1 (Tally Alt+C pattern): mint a missing donor from inside the
  // voucher form — a real member record (the BulkImportDesk minimal
  // shape), selected immediately. Donors only: a payee/vendor is not a
  // member and keeps the free-text path. A quota refusal (demo) leaves
  // the typed name untouched and says so.
  const handleCreateDonorOnFly = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed || !activeWorkspace?.id) return;
    try {
      const res: unknown = await (addDevotee as any)({
        workspaceId: activeWorkspace.id,
        fullName: trimmed,
        phone: '',
        email: '',
        role: 'DEVOTEE',
        sevaIndex: 300,
        sevaTier: 'Vishesh',
        gotra: '',
        address: '',
        activeStatus: 'Active',
        totalDonated: 0,
        volunteerHours: 0,
      });
      if (res === false) {
        showToast(t('surfaces.common.memberAddFailed'), 'error');
        return;
      }
      setVoucherEntityName(trimmed);
      showToast(t('surfaces.common.memberAdded'), 'success');
    } catch {
      /* the typed name still saves with the voucher as free text */
    }
  };

  // Unique categories for filtering
  const availableCategories = useMemo(() => {
    return Array.from(new Set(allLedgerRecords.map((t) => t.category).filter(Boolean)));
  }, [allLedgerRecords]);

  // Monthly Income vs Expense — last 8 calendar months for the analytics section
  const monthlyFlow = useMemo(() => {
    const buckets: { key: string; label: string; income: number; expense: number }[] = [];
    const now = new Date();
    for (let i = 7; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: d.toLocaleString('en-IN', { month: 'short', year: '2-digit' }),
        income: 0,
        expense: 0,
      });
    }
    for (const tx of allLedgerRecords) {
      if (tx.isPractice) continue;
      const monthKey = (tx.date || '').slice(0, 7); // YYYY-MM
      const bucket = buckets.find((b) => b.key === monthKey);
      if (!bucket) continue;
      if (tx.type === 'Income') bucket.income += Number(tx.amount || 0);
      else if (tx.type === 'Expense') bucket.expense += Number(tx.amount || 0);
    }
    return buckets;
  }, [allLedgerRecords]);

  // Trust-fund income mix for the donut chart (reuses the fundBreakdown segregation logic)
  const fundDonutData = useMemo(() => {
    return fundBreakdown.funds
      .filter((f) => f.income > 0)
      .map((f) => ({ name: f.fund.name, value: f.income }));
  }, [fundBreakdown]);
  const fundDonutTotal = fundDonutData.reduce((sum, d) => sum + d.value, 0);

  // 1. Export to Tally Prime CSV
  const handleExportTallyCSV = () => {
    const headers = [
      'Date',
      'Voucher Type',
      'Ledger Name',
      'Debit',
      'Credit',
      'Narration',
      'Voucher No',
      'Payment Mode',
    ];

    const rows = filteredTransactions.map((tx) => {
      const dateFormatted = tx.date ? tx.date.split('T')[0] : '';
      const voucherType = tx.type === 'Income' ? 'Receipt' : 'Payment';
      const ledgerName = tx.category || (tx.type === 'Income' ? 'Donation Account' : 'General Expenses');
      const debit = tx.type === 'Expense' ? Number(tx.amount || 0).toFixed(2) : '';
      const credit = tx.type === 'Income' ? Number(tx.amount || 0).toFixed(2) : '';
      const entity = tx.devoteeName || tx.vendorName || 'Counter Cashier';
      const narration = `"${(tx.purpose || tx.category || '').replace(/"/g, '""')} - ${entity.replace(/"/g, '""')} [Mode: ${tx.paymentMode || 'Cash'}]"`;
      const voucherNo = `"${(tx.taxReceiptNumber || tx.referenceNo || tx.id).replace(/"/g, '""')}"`;

      return [
        dateFormatted,
        voucherType,
        `"${ledgerName.replace(/"/g, '""')}"`,
        debit,
        credit,
        narration,
        voucherNo,
        `"${tx.paymentMode || ''}"`,
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `Tally_Prime_Ledger_${activeWorkspace.name?.replace(/\s+/g, '_') || 'Trust'}_${todayLocalYmd()}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast(t('org.finance.treasury.tallyPrimeColumnarCsvExportedForChartere'), 'success', 'CA & Tally Export');
  };

  // 2. Export Statement via jsPDF
  const handleExportPDF = async () => {
    try {
      showToast(t('org.finance.treasury.generatingOfficialTreasuryLedgerStatemen'), 'info');
      await generateTreasuryLedgerPDF(
        filteredTransactions,
        activeWorkspace,
        `Treasury & Fund Statement (${filterType === 'all' ? 'Consolidated' : filterType})`
      );
      showToast(t('org.finance.treasury.treasuryStatementPdfDownloadedSuccessful'), 'success');
    } catch (err) {
      console.error(err);
      showToast(t('org.finance.treasury.errorGeneratingLedgerPdf'), 'error');
    }
  };

  // 3. Export Standard Audited CSV
  const handleExportStandardCSV = () => {
    const headers = [
      'Transaction ID',
      'Date',
      'Type',
      'Fund Segregation',
      'Ledger Head',
      'Amount (INR)',
      'Entity (Donor / Vendor)',
      'Payment Mode',
      'Handled By',
      'Purpose / Sankalp',
      '80G Tax Exemption',
    ];

    const rows = filteredTransactions.map((tx) => {
      const fund = getTransactionFund(tx);
      return [
        `"${tx.id}"`,
        `"${tx.date}"`,
        `"${tx.type}"`,
        `"${fund.name} (${fund.type})"`,
        `"${tx.category}"`,
        tx.amount.toString(),
        `"${tx.devoteeName || tx.vendorName || ''}"`,
        `"${tx.paymentMode}"`,
        `"${tx.handledBy}"`,
        `"${(tx.purpose || '').replace(/"/g, '""')}"`,
        tx.is80GEligible ? 'YES' : 'NO',
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Treasury_Ledger_Audited_${todayLocalYmd()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast(t('org.finance.treasury.auditedDoubleentryCsvDownloaded'), 'success');
  };

  // Memo upload compression
  const handleMemoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsUploadingMemo(true);
      const compressed = await compressExpenseMemo(file);
      setVoucherMemoUrl(compressed);
      showToast(t('org.finance.treasury.voucherReceiptMemoCompressedAndAttached'), 'info');
    } catch (err) {
      console.error(err);
      showToast(t('org.finance.treasury.failedToCompressReceiptImage'), 'error');
    } finally {
      setIsUploadingMemo(false);
    }
  };

  // Save Voucher Entry
  const handleSaveVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(voucherAmount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      showToast(t('org.finance.treasury.pleaseSpecifyAValidTransactionAmount'), 'warning');
      return;
    }
    // Sanity cap: a single manual voucher above the cap is almost certainly a data-entry error
    if (numAmount > 100000000) {
      showToast(`Amount exceeds the ${fmtAmount(100000000)} single-voucher sanity cap — please verify the figure`, 'error', 'Amount Too Large');
      return;
    }
    // Block future-dated vouchers: the ledger must reflect settled transactions only
    // (Audit Batch 1: compared on LOCAL days — the UTC string here
    // rejected the true local today as "future" every early morning.)
    const todayStr = todayLocalYmd();
    if (voucherDate > todayStr) {
      showToast(t('org.finance.treasury.voucherDateCannotBeInTheFuture'), 'error', 'Invalid Date');
      return;
    }
    if (!voucherDate || Number.isNaN(new Date(voucherDate).getTime())) {
      showToast(t('org.finance.treasury.pleaseSelectAValidVoucherDate'), 'warning', 'Invalid Date');
      return;
    }

    // Duplicate-voucher guard: same amount + category + date posted within the last 10 minutes
    const nowMs = Date.now();
    const dupe = (allLedgerRecords || []).find((t) => {
      if (t.type !== voucherType || t.category !== voucherCategory) return false;
      if (Number(t.amount) !== numAmount) return false;
      if ((t.date || '').slice(0, 10) !== voucherDate) return false;
      const rawTs = typeof t.createdAt === 'number' ? t.createdAt : Date.parse(String(t.createdAt ?? ''));
      return Number.isFinite(rawTs) && nowMs - rawTs >= 0 && nowMs - rawTs < 10 * 60 * 1000;
    });
    if (dupe) {
      showToast(
        t('org.finance.treasury.headsUpAnIdenticalVoucherWasPostedInTheL'),
        'warning',
        'Possible Duplicate'
      );
    }

    const txId = `tx_${Date.now()}`;
    const newTx: any = {
      id: txId,
      workspaceId,
      date: voucherDate,
      type: voucherType,
      category: voucherCategory,
      amount: numAmount,
      handledBy: voucherHandledBy.trim() || 'Treasury Sevadar',
      devoteeName: voucherType === 'Income' ? voucherEntityName.trim() : undefined,
      vendorName: voucherType === 'Expense' ? voucherEntityName.trim() : undefined,
      paymentMode: voucherPaymentMode,
      referenceNo: voucherRefNo.trim() || undefined,
      purpose: voucherPurpose.trim() || `${voucherCategory} Transaction`,
      // QUEUED #51: eligibility is only MARKED when the org can stand
      // behind an official certificate (canMark80G); the form toggle is
      // disabled otherwise. taxReceiptNumber is deliberately left
      // undefined — DataContext assigns the next number in the real,
      // gap-detectable SB-80G sequence. Never a timestamp fabrication.
      is80GEligible: voucherType === 'Income' ? voucherIs80G && canMark80G : false,
      taxReceiptIssued: voucherType === 'Income' && voucherIs80G && canMark80G,
      taxReceiptNumber: undefined,
      memoImageUrl: voucherMemoUrl || undefined,
      auditVerified: false,
    };

    try {
      // Blueprint B maker–checker: an EXPENSE (payout) at or above
      // the workspace threshold never posts on one pair of eyes.
      // The voucher is filed as a PENDING approvalRequests record;
      // a DIFFERENT finance/oversight member approves it in the
      // ApprovalsPanel, and only then does it commit — through
      // this same canonical path (the panel's applier calls
      // addTreasuryTransaction with the approved payload).
      // Maker–Checker Phase 1: the branch lives in the shared
      // desk-layer helper (lib/fileOrPostPayout) — this desk, the
      // extraction source, now calls it with its own post path
      // below, behaviour unchanged.
      const postVoucher = (): boolean => {

        // C-8: addTreasuryTransaction returns false when the module quota blocks
        // the write — never inject the voucher locally in that case, or the
        // ledger would show money that was never persisted.
        //
        // Audit Batch 1: this desk no longer keeps a private copy of the
        // voucher at all. It used to inject one (under a DIFFERENT id
        // than DataContext's row), so after a cloud rollback the phantom
        // copy could resurface through the desk's fallback list.
        // DataContext is the one ledger; this desk renders it. And the
        // success celebration now waits for onSettled — the write's
        // actual outcome — instead of firing on the synchronous return.
        // On failure DataContext has already shown the one honest error
        // and rolled the row back; the form simply stays open.
        setPostingVoucher(true);
        const posted = addTreasuryTransaction(newTx, undefined, (ok) => {
          setPostingVoucher(false);
          if (!ok) return;
          showToast(
            `${voucherType === 'Income' ? 'Receipt' : 'Payment'} Voucher recorded on the General Ledger!`,
            'success',
            'Voucher Posted'
          );

          // Seva Suggestions — trigger (c): the first basic "Hundi Collection"
          // voucher is the moment the full dual-custody Hundi Audit desk earns
          // its place. Fires once per workspace.
          if (
            voucherCategory === 'Hundi Collection' &&
            !milestoneFired(workspaceId, 'first-hundi-collection')
          ) {
            markMilestone(workspaceId, 'first-hundi-collection');
            fireSuggestion(
              workspaceId,
              'hundi-audit',
              {
                en: 'You recorded a hundi collection — the Hundi & Golak Dual Audit desk opens it with two custodians and a tamper-proof count.',
                hi: 'आपने हुंडी संग्रह दर्ज किया — हुंडी एवं गोलक दोहरी अंकेक्षण डेस्क इसे दो संरक्षकों और छेड़छाड़-रहित गिनती के साथ खोलता है।',
                bn: 'আপনি হুন্ডি সংগ্রহ নথিভুক্ত করেছেন — হুন্ডি ও গোলক দ্বৈত নিরীক্ষা ডেস্ক দুই তত্ত্বাবধায়ক ও কারচুপি-মুক্ত গণনায় এটি খোলে।',
              },
              isModuleAvailable
            );
          }
          setShowVoucherModal(false);
          // Reset form
          setVoucherAmount('');
          setVoucherEntityName('');
          setVoucherPurpose('');
          setVoucherRefNo('');
          setVoucherMemoUrl('');
        });
        if (!posted) {
          setPostingVoucher(false);
          showToast(
            t('org.finance.treasury.voucherNotRecordedTransactionQuotaReache'),
            'error',
            'Quota Reached'
          );
          return;
        }
        return posted;
      };
      const outcome = await fileOrPostPayout({
        tx: newTx,
        actor: {
          uid: firebaseUser?.uid || '',
          name: resolveActorName([firebaseUser?.displayName], firebaseUser?.email || ''),
          role: (effectiveRole as string) || '',
        },
        workspace: activeWorkspace as any,
        workspaceId,
        summary: `Payout · ${voucherCategory} · ${fmtAmount(numAmount)}${voucherEntityName ? ` · ${voucherEntityName}` : ''}`,
        post: postVoucher,
      });
      if (outcome === 'filed') {
        showToast(t('org.access.approvals.payoutFiled'), 'success');
        setShowVoucherModal(false);
        setVoucherAmount('');
        setVoucherEntityName('');
        setVoucherPurpose('');
        setVoucherRefNo('');
        setVoucherMemoUrl('');
        return;
      }
      // 'posted': postVoucher's onSettled owns the success
      // celebration + form reset. 'failed': postVoucher already
      // showed the quota toast and the form stays open.
    } catch (err) {
      console.error(err);
      setPostingVoucher(false);
      showToast(t('org.finance.treasury.failedToSaveVoucherToLedger'), 'error');
    }
  };

  return (
    <ErrorBoundary moduleName="Treasury Ledger">
      <div className="space-y-6">
        {/* VIBE B2 — the offline sevak strip: treasury writes queue on
            this device; its real state, in the user's language. */}
        <OfflineSevakStatus variant="bar" />
        {/* Top Header — E3 (DE-01): the dark-brown gradient band retires;
            the desk hero is the shared sanctum DeskHero. Clean Dashboard
            D3 slimming (spec §3.3): the marketing paragraph leaves the
            hero (it belongs on the public page, not in a working desk);
            title + chips stay, and the toolbar collapses to New Voucher
            + Bahi-Khata Seva + More actions — POS Chanda, Audit Trail
            and Print Statement move into the More menu below, handlers
            and labels unchanged. */}
        <div className="relative">
        <DeskHero
          titleAs="h2"
          title={t('org.finance.treasury.treasuryFundBalanceSheet')}
          chips={
            <>
              <Chip tone="emerald">
                <Landmark className="w-3.5 h-3.5 text-emerald-600" />
                {t('org.finance.treasury.doubleentryTreasuryLedger')}
              </Chip>
              <Chip tone="stone" className="tnum">
                {t('org.finance.treasury.charitableTrustAccountingStandard')}
              </Chip>
            </>
          }
          actions={
            <>
            <GuideButton moduleId="treasury" className="!text-amber-700 hover:!text-amber-800 hover:!bg-amber-100" />

            {/* New Voucher Entry — primary (hidden for the read-only
                Auditor role: Blueprint B — the Auditor watches the
                ledger, never writes it) */}
            {effectiveRole !== 'Auditor' && (
            <Button
              id="new-voucher-entry-btn"
              onClick={() => {
                setVoucherType('Expense');
                setShowVoucherModal(true);
              }}
              className="active:scale-95"
            >
              <Plus className="w-4 h-4 text-white" />
              <span>{t('org.finance.treasury.newVoucherEntry')}</span>
            </Button>
            )}

            {/* Bahi-Khata Seva door — paper dan-khata digitization with
                trustee/accountant review before anything lands here. */}
            {effectiveRole !== 'Auditor' && (
            <Button
              variant={showBahiKhata ? 'primary' : 'secondary'}
              onClick={() => setShowBahiKhata((v) => !v)}
              aria-expanded={showBahiKhata}
              className="active:scale-95"
            >
              <span>{t('surfaces.treasury.bahiKhataSeva')}</span>
            </Button>
            )}

            {/* Overflow — secondary actions (F-TREAS-1: ≤4 visible).
                Clean Dashboard D3: POS Chanda, Audit Trail and Print
                Statement live in this menu now (first three items). */}
            <div className="relative">
              <button
                ref={moreActionsBtnRef}
                type="button"
                onClick={() => setShowMoreActions((v) => !v)}
                aria-expanded={showMoreActions}
                aria-haspopup="menu"
                className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-stone-50 border border-stone-300 text-temple-700 hover:text-temple-900 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer min-h-[44px]"
              >
                <ChevronDown className={`w-4 h-4 transition-transform ${showMoreActions ? 'rotate-180' : ''}`} />
                <span>{safeTranslate('treasury_more_actions', 'More actions', 'আরও', 'अधिक')}</span>
              </button>
            </div>
            </>
          }
        />

          {/* D3 repair (found in verification): the More menu used
              to render INSIDE DeskHero, whose root clips overflow
              (overflow-hidden) — every item past the first was cut
              off and unclickable (pre-existing in the hero-actions
              mount; the D3 collapse routes three more actions into
              this menu, so it must work). The menu now mounts as
              the hero wrapper's child — same block, same handlers,
              same classes; it drops from the hero's bottom-right,
              clear of the clipping ancestor. */}
          {showMoreActions && (
            <>
              <button
                type="button"
                aria-hidden
                tabIndex={-1}
                onClick={() => setShowMoreActions(false)}
                className="fixed inset-0 z-40 cursor-default bg-transparent"
              />
              <div
                ref={moreActionsMenuRef}
                role="menu"
                aria-label={safeTranslate('treasury_more_actions', 'More actions', 'আরও', 'अधिक')}
                className="absolute right-0 z-50 mt-2 w-60 rounded-2xl border border-stone-200 bg-white p-1.5 shadow-2xl"
              >
                {/* Quick Chanda (POS) — D3: moved from the hero toolbar;
                    same parent callback, same render condition. */}
                {onOpenQuickPay && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { setShowMoreActions(false); onOpenQuickPay(); }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 min-h-[44px] text-left text-xs font-bold text-emerald-800 hover:bg-emerald-50 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{t('org.finance.treasury.posChanda')}</span>
                  </button>
                )}

                {/* Pillar 4 — Audit Trail toggle — D3: moved from the hero
                    toolbar; same state, dynamic label, title and
                    aria-expanded. */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setShowMoreActions(false); setShowAuditTrail((v) => !v); }}
                  aria-expanded={showAuditTrail}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 min-h-[44px] text-left text-xs font-bold text-emerald-800 hover:bg-emerald-50 transition-colors cursor-pointer"
                  title={safeTranslate(
                    'treasury_audit_trail_title',
                    'Open the tamper-evident audit trail — every rupee\u2019s journey',
                    'টেম্পার-প্রমাণ অডিট ট্রেইল খুলুন — প্রতিটি টাকার যাত্রা',
                    'छेड़छाड़-रहित ऑडिट ट्रेल खोलें — हर रुपये की यात्रा'
                  )}
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {showAuditTrail
                      ? safeTranslate('treasury_close_audit_trail', 'Close Audit Trail', 'অডিট ট্রেইল বন্ধ করুন', 'ऑडिट ट्रेल बंद करें')
                      : safeTranslate('treasury_audit_trail', 'Audit Trail', 'অডিট ট্রেইল', 'ऑडिट ट्रेल')}
                  </span>
                </button>

                {/* Statement PDF — D3: moved from the hero toolbar;
                    same export handler and title. */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setShowMoreActions(false); handleExportPDF(); }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 min-h-[44px] text-left text-xs font-bold text-amber-800 hover:bg-amber-50 transition-colors cursor-pointer"
                  title={t('org.finance.treasury.printAuditedStatementPdf')}
                >
                  <Printer className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{t('org.finance.treasury.printStatementPdf')}</span>
                </button>

                {/* Hundi & Golak Dual Audit Desk — direct navigation once it is
                    in the org's working set; until then an in-context
                    cross-link card that opens it (and adopts it). */}
                {onNavigate &&
                  (isModuleAvailable('hundi-audit') ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setShowMoreActions(false); onNavigate('hundi-audit'); }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 min-h-[44px] text-left text-xs font-bold text-amber-800 hover:bg-amber-50 transition-colors cursor-pointer"
                      title={t('org.finance.treasury.openHundiGolakDualcustodyVaultCountingDe')}
                    >
                      <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>{t('org.finance.treasury.hundiVaultDesk')}</span>
                    </button>
                  ) : (
                    <div className="px-1.5 py-1">
                      <ModuleUpsellCard moduleId="hundi-audit" compact onOpen={handleOpenSuggestion} />
                    </div>
                  ))}

                {/* Tally CSV Export */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setShowMoreActions(false); handleExportTallyCSV(); }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 min-h-[44px] text-left text-xs font-bold text-peacock-800 hover:bg-peacock-100/40 transition-colors cursor-pointer"
                  title={t('org.finance.treasury.downloadFormattedColumnarCsvForTallyPrim')}
                >
                  <FileSpreadsheet className="w-4 h-4 text-peacock-600 shrink-0" />
                  <span>{t('org.finance.treasury.exportToTallyCsv')}</span>
                </button>

                {/* Standard CSV */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setShowMoreActions(false); handleExportStandardCSV(); }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 min-h-[44px] text-left text-xs font-bold text-temple-700 hover:bg-stone-100 transition-colors cursor-pointer"
                  title={t('org.finance.treasury.exportAllRowsToCsv')}
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{t('org.finance.treasury.fullCsv')}</span>
                </button>

                {/* P2P Request Ledger — trustee/accountant only */}
                {canViewOrgLedger(myOrgRole) && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => { setShowMoreActions(false); setP2pLedgerOpen(true); }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 min-h-[44px] text-left text-xs font-bold text-teal-800 hover:bg-teal-50 transition-colors cursor-pointer"
                    title={safeTranslate(
                      'treasury_p2p_title',
                      'Open the organisation\u2019s P2P money-request ledger',
                      'সংগঠনের P2P অর্থ-অনুরোধ খতিয়ান খুলুন',
                      'संगठन का P2P धन-अनुरोध खाता खोलें'
                    )}
                  >
                    <Receipt className="w-4 h-4 text-teal-600 shrink-0" />
                    <span>{safeTranslate('treasury_p2p_requests', 'P2P Requests', 'P2P অনুরোধ', 'P2P अनुरोध')}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Pillar 4 — Audit Trail (trustee/accountant-only; devotees see the Transparency tab inside) */}
        {showAuditTrail && (
          <div className="space-y-3">
            <AuditTrailView />
          </div>
        )}

        {/* Seva Suggestions — contextual cards fired by treasury triggers */}
        {sevaSuggestions.length > 0 && (
          <div className="space-y-3" aria-live="polite">
            {sevaSuggestions.map((s) => (
              <SuggestionCard
                key={s.key}
                suggestion={s}
                onOpen={handleOpenSuggestion}
                onDismiss={dismissSevaSuggestion}
              />
            ))}
          </div>
        )}

        {/* Bahi-Khata Seva (donors) — toggled from the header door,
            or opened directly by the Sidebar door (D-06). */}
        {showBahiKhata && (
          <div ref={bahiKhataPanelRef}>
            <BahiKhataDesk targets={['donors']} />
          </div>
        )}

        {/* Zone B — the Day Band (Clean Dashboard D3, spec §3.3): four
            glance cards directly under the hero. The F-TREAS-1 hero
            figure block retires — its Net Available figure becomes
            card 1 with the computation unchanged (financialKPIs, exact
            totals under windowing) and its reconciled sub-line kept;
            cards 2–4 are the day/week sums (dayFigures above). Card
            anatomy per spec §2.1 in the D1 band's class vocabulary;
            figures render through the desk's own fmtAmount path with
            tabular digits (.tnum). The day/week cards carry the
            windowed-honesty pill when the loaded window is partial —
            those sums have no exact-totals rescue. */}
        <WindowedNotice collection="treasury" variant="totals" loaded={allLedgerRecords.length} className="mb-4" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 anim-stagger">
          <div
            style={{ '--i': 0 } as React.CSSProperties}
            className="bg-white p-4 rounded-card shadow-card border border-amber-100"
          >
            <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('org.finance.treasury.netAvailableTreasury')}</span>
            <div className="flex items-end justify-between mt-1">
              <span className="text-2xl font-black text-temple-900 tnum">{fmtAmount(financialKPIs.netBalance)}</span>
            </div>
            <p className="text-[10px] text-temple-600 mt-1">
              {t('org.finance.treasury.reconciledAcrossBankCashUpiLedgers')}
            </p>
          </div>
          <div
            style={{ '--i': 1 } as React.CSSProperties}
            className="bg-white p-4 rounded-card shadow-card border border-amber-100"
          >
            <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.collectionsToday')}</span>
            <div className="flex items-end justify-between mt-1 gap-2">
              <span className="text-2xl font-black text-temple-900 tnum">{fmtAmount(dayFigures.collectionsToday)}</span>
              <span className="flex flex-col items-end gap-1 shrink-0">
                <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.5 rounded">
                  {dayFigures.collectionsTodayCount} entries
                </span>
                {bandWindowed && (
                  <span className="text-[10px] text-amber-700 font-bold bg-amber-50 px-1.5 py-0.5 rounded">
                    {safeTranslate('kpi_treasury_partial', 'Loaded window only', 'শুধু লোড করা অংশ', 'केवल लोड किया भाग')}
                  </span>
                )}
              </span>
            </div>
          </div>
          <div
            style={{ '--i': 2 } as React.CSSProperties}
            className="bg-white p-4 rounded-card shadow-card border border-amber-100"
          >
            <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.expensesToday')}</span>
            <div className="flex items-end justify-between mt-1 gap-2">
              <span className="text-2xl font-black text-temple-900 tnum">{fmtAmount(dayFigures.expensesToday)}</span>
              <span className="flex flex-col items-end gap-1 shrink-0">
                <span className="text-[10px] text-rose-600 font-bold bg-rose-50 px-1.5 py-0.5 rounded">
                  {dayFigures.expensesTodayCount} entries
                </span>
                {bandWindowed && (
                  <span className="text-[10px] text-amber-700 font-bold bg-amber-50 px-1.5 py-0.5 rounded">
                    {safeTranslate('kpi_treasury_partial', 'Loaded window only', 'শুধু লোড করা অংশ', 'केवल लोड किया भाग')}
                  </span>
                )}
              </span>
            </div>
          </div>
          <div
            style={{ '--i': 3 } as React.CSSProperties}
            className="bg-white p-4 rounded-card shadow-card border border-amber-100"
          >
            <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.treasury.thisWeekNet')}</span>
            <div className="flex items-end justify-between mt-1 gap-2">
              <span className="text-2xl font-black text-temple-900 tnum">{fmtAmount(dayFigures.weekNet)}</span>
              <span className="flex flex-col items-end gap-1 shrink-0">
                <span className="text-[10px] text-temple-600 font-bold bg-temple-100 px-1.5 py-0.5 rounded">
                  {dayFigures.weekEntries} entries · 7 days
                </span>
                {bandWindowed && (
                  <span className="text-[10px] text-amber-700 font-bold bg-amber-50 px-1.5 py-0.5 rounded">
                    {safeTranslate('kpi_treasury_partial', 'Loaded window only', 'শুধু লোড করা অংশ', 'केवल लोड किया भाग')}
                  </span>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Blueprint B — maker–checker queue (renders only when
            there is something for this member to decide, file or
            retry; DEMO workspaces never see it). */}
        <ApprovalsPanel />

        {/* Quiet secondary row — inflow / outflow, demoted (F-TREAS-1).
            Wave 1 (Tally drill-down): both totals are buttons — a tap
            narrows the ledger to that type and scrolls to the entries
            behind the total. */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => drillToType('Income')}
            className="rounded-card border border-amber-100 bg-white px-4 py-3 shadow-card text-left cursor-pointer transition-colors hover:border-emerald-300"
          >
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-temple-500">
              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-500/70" />
              <span className="truncate">{t('org.finance.treasury.totalIncomeInflow')}</span>
            </div>
            <p className="mt-1 text-lg sm:text-xl font-bold text-temple-800">
              + {fmtAmount(financialKPIs.totalIncome)}
            </p>
            <p className="text-[10px] text-temple-500 mt-0.5 truncate">
              {t('org.finance.treasury.pranamiSevaAnnadanamHundiCollections')}
            </p>
            <p className="text-[10px] text-saffron-700 font-bold mt-1">{t('surfaces.treasury.seeEntries')}</p>
          </button>
          <button
            type="button"
            onClick={() => drillToType('Expense')}
            className="rounded-card border border-amber-100 bg-white px-4 py-3 shadow-card text-left cursor-pointer transition-colors hover:border-rose-300"
          >
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-temple-500">
              <ArrowUpRight className="w-3.5 h-3.5 text-rose-500/70" />
              <span className="truncate">{t('org.finance.treasury.totalExpensesOutflow')}</span>
            </div>
            <p className="mt-1 text-lg sm:text-xl font-bold text-temple-800">
              - {fmtAmount(financialKPIs.totalExpense)}
            </p>
            <p className="text-[10px] text-temple-500 mt-0.5 truncate">
              {t('org.finance.treasury.sevadarHonorariumGheeUtilitiesMaintenanc')}
            </p>
            <p className="text-[10px] text-saffron-700 font-bold mt-1">{t('surfaces.treasury.seeEntries')}</p>
          </button>
        </div>

        {/* TREASURY FLOW ANALYTICS — 8-month Income vs Expense + Trust-fund income mix.
            Clean Dashboard D3 (Zone C promotion, spec §3.3): this section
            moves to directly under the stat cards (band + all-time
            inflow/outflow row), above Fund Segregation — same components,
            same data, new position only. */}
        {!loading &&
          (allLedgerRecords.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title={t('org.finance.treasury.noTreasuryRecordsYet')}
              description={t('vibe.sevakTreasuryFirstDesc')}
              actionLabel={t('vibe.sevakPostFirstVoucher')}
              onAction={() => setShowVoucherModal(true)}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Monthly Income vs Expense */}
              <div className="lg:col-span-2 bg-white border border-amber-100 rounded-card p-5 shadow-card">
                <div className="flex items-center gap-2 mb-1">
                  <TrendingUp className="w-5 h-5 text-amber-700" />
                  <div>
                    <h3 className="text-sm font-bold text-temple-900">{t('org.finance.treasury.treasuryFlowAnalytics')}</h3>
                    <p className="text-[11px] text-temple-600">
                      Monthly Income vs Expense · Last 8 months
                    </p>
                  </div>
                </div>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={monthlyFlow} margin={{ top: 12, right: 10, left: 0, bottom: 0 }}>
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fill: CHART.axisTickWarm, fontWeight: 700 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: CHART.axisTickWarm, fontWeight: 700 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => (v >= 1000 ? `${wsCurrency.symbol}${(v / 1000).toFixed(0)}k` : `${wsCurrency.symbol}${v}`)}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                      contentStyle={CHART_TOOLTIP_STYLE}
                      formatter={(value: any) => fmtAmount(Number(value))}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="income" name="Income" fill={CHART.positive} radius={[4, 4, 0, 0]} maxBarSize={28} />
                    <Bar dataKey="expense" name="Expense" fill={CHART.urgent} radius={[4, 4, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Trust-fund income mix donut */}
              <div className="bg-white border border-amber-100 rounded-card p-5 shadow-card flex flex-col">
                <div className="flex items-center gap-2 mb-3">
                  <Layers className="w-5 h-5 text-amber-700" />
                  <div>
                    <h3 className="text-sm font-bold text-temple-900">{t('org.finance.treasury.incomeByTrustFund')}</h3>
                    <p className="text-[11px] text-temple-600">{t('org.finance.treasury.donormandateSegmentation')}</p>
                  </div>
                </div>
                {fundDonutData.length > 0 ? (
                  <>
                    <ResponsiveContainer width="100%" height={190}>
                      <PieChart>
                        <Pie
                          data={fundDonutData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius="58%"
                          outerRadius="88%"
                          paddingAngle={2}
                          strokeWidth={0}
                        >
                          {fundDonutData.map((entry, i) => (
                            <Cell
                              key={entry.name}
                              fill={DONUT_COLORS[i % DONUT_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={CHART_TOOLTIP_STYLE}
                          formatter={(value: any, name: any) => [fmtAmount(Number(value)), String(name)]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <ul className="mt-2 space-y-1.5">
                      {fundDonutData.map((entry, i) => (
                        <li key={entry.name} className="flex items-center gap-2 text-[11px]">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: DONUT_COLORS[i % DONUT_COLORS.length] }}
                          />
                          <span className="text-temple-700 truncate flex-1">{entry.name}</span>
                          <span className="tnum font-bold text-temple-900">
                            {fundDonutTotal > 0 ? ((entry.value / fundDonutTotal) * 100).toFixed(1) : '0.0'}%
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 pt-2 border-t border-stone-200 text-[11px] text-temple-600 flex justify-between">
                      <span>{t('org.finance.treasury.totalInflow')}</span>
                      <span className="font-bold text-amber-700"><Money value={fmtAmount(fundDonutTotal)} /></span>
                    </p>
                  </>
                ) : (
                  <div className="flex-1 flex items-center">
                    <EmptyState
                      icon={Layers}
                      title={t('org.finance.treasury.noFundInflowsYet')}
                      description={t('vibe.sevakFundInflowsDesc')}
                    />
                  </div>
                )}
              </div>
            </div>
          ))}

        {/* FUND SEGREGATION: Restricted vs. Unrestricted Funds */}
        <div className="bg-white border border-amber-100 rounded-card p-5 shadow-card space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-stone-200">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-amber-700" />
              <div>
                <h3 className="text-sm font-bold text-temple-900">
                  {t('org.finance.treasury.trustFundSegregationRestrictedVsUnrestri')}
                </h3>
                <p className="text-[11px] text-temple-600">
                  {t('org.finance.treasury.statutoryAdherenceToDonorMandatesUnderTh')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <div className="px-3 py-1 rounded-lg bg-sanctum-sandal border border-brass-200">
                <span className="text-temple-600 mr-1.5">{t('org.finance.treasury.unrestrictedCorpus')}</span>
                <span className="font-bold text-amber-700">
                  <Money value={fmtAmount(fundBreakdown.unrestrictedNet)} />
                </span>
              </div>
              <div className="px-3 py-1 rounded-lg bg-sanctum-sandal border border-brass-200">
                <span className="text-temple-600 mr-1.5">{t('org.finance.treasury.restrictedEarmarked')}</span>
                <span className="font-bold text-emerald-600">
                  <Money value={fmtAmount(fundBreakdown.restrictedNet)} />
                </span>
              </div>
            </div>
          </div>

          {/* Fund Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
            {fundBreakdown.funds.map((entry) => (
              <FundCard
                key={entry.fund.id}
                fund={entry.fund}
                income={entry.income}
                expense={entry.expense}
                net={entry.net}
                isSelected={selectedFundId === entry.fund.id}
                onSelect={setSelectedFundId}
                formatAmount={fmtAmount}
              />
            ))}
          </div>
        </div>

        {/* Filters & Search Toolbar */}
        <div className="bg-white border border-amber-100 p-4 rounded-card shadow-card space-y-3">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-temple-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={t('org.finance.treasury.searchByVoucherIdCategoryDonorVendorCust')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-white border border-stone-300 rounded-xl pl-10 pr-4 py-2 text-xs sm:text-sm text-temple-900 placeholder-temple-500 focus:outline-none focus:border-amber-500 font-medium"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-temple-600 hover:text-temple-800"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Date Range Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-white border border-stone-300 rounded-xl px-2.5 py-1.5 text-xs text-temple-700">
                <Calendar className="w-3.5 h-3.5 text-amber-700" />
                <span className="text-temple-600 text-[11px]">From:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="bg-transparent text-temple-900 text-xs focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 bg-white border border-stone-300 rounded-xl px-2.5 py-1.5 text-xs text-temple-700">
                <Calendar className="w-3.5 h-3.5 text-amber-700" />
                <span className="text-temple-600 text-[11px]">To:</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="bg-transparent text-temple-900 text-xs focus:outline-none"
                />
              </div>

              {(startDate || endDate) && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setStartDate('');
                    setEndDate('');
                  }}
                >
                  Clear Dates
                </Button>
              )}

              {dateRangeInvalid && (
                <p className="text-[11px] text-rose-600 font-semibold flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{t('surfaces.treasury.startDateIsAfterEndDate')}</span>
                </p>
              )}
            </div>
          </div>

          {/* Quick Filter Tabs: Transaction Type & Category */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200">
            <div className="flex flex-wrap items-center gap-2">
              {/* Type Switcher */}
              {/* ONE SYSTEM DS-2: the switcher is the house Segmented (dark,
                  dense class); the selected option is the one saffron
                  pill — Receipts/Payments keep their data colours in
                  the ledger rows themselves, not in the selection. */}
              <Segmented
                tone="dark"
                size="sm"
                ariaLabel="Voucher type filter"
                options={[
                  { id: 'all', label: 'All Vouchers' },
                  { id: 'Income', label: 'Receipts (Income)' },
                  { id: 'Expense', label: 'Payments (Expense)' },
                ]}
                value={filterType}
                onChange={(id) => setFilterType(id as 'all' | 'Income' | 'Expense')}
              />

              {/* Category Dropdown */}
              <div className="relative">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="bg-white border border-stone-300 text-temple-800 text-xs rounded-xl px-3 py-1.5 focus:outline-none focus:border-amber-500"
                >
                  <option value="all">{t('surfaces.treasury.allLedgerHeads')}</option>
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {/* Reset All Filters button */}
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={resetFilters}>
                  Reset All Filters
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="text-xs text-temple-600">
                Showing <span className="font-bold text-amber-700">{filteredTransactions.length}</span> of{' '}
                {allLedgerRecords.length} entries
              </div>
              <DataExportButton
                filename="Treasury_Ledger_Filtered"
                headers={[
                  'Date',
                  'Voucher / Ref ID',
                  'Type',
                  'Ledger Head',
                  'Fund',
                  'Amount (INR)',
                  'Entity (Donor / Payee)',
                  'Payment Mode',
                  'Handled By',
                  'Purpose',
                ]}
                rows={filteredTransactions.map((tx) => {
                  const fund = getTransactionFund(tx);
                  return [
                    tx.date ? tx.date.split('T')[0] : '',
                    tx.taxReceiptNumber || tx.referenceNo || tx.id,
                    tx.type,
                    tx.category || 'General Ledger',
                    `${fund.name} (${fund.type})`,
                    Number(tx.amount || 0).toFixed(2),
                    tx.devoteeName || tx.vendorName || '',
                    tx.paymentMode || 'Cash',
                    tx.handledBy || 'Admin',
                    tx.purpose || '',
                  ];
                })}
                label="Export Filtered CSV"
              />
            </div>
          </div>
        </div>

        {/* Wave 1: sticky totals strip for the list below — pinned
            while the ledger scrolls; its figures describe the filtered
            entries on screen (practice rows excluded, the desk's totals
            law). Also the drill-down scroll target. */}
        {!loading && filteredTransactions.length > 0 && (
            <StickySummaryBar
              id="treasury-ledger-totals"
              items={[
                { label: t('surfaces.treasury.entriesShown'), value: String(filteredTransactions.length) },
                {
                  label: t('org.finance.treasury.totalIncomeInflow'),
                  value: `+ ${fmtAmount(filteredTotals.income)}`,
                  tone: 'positive',
                },
                {
                  label: t('org.finance.treasury.totalExpensesOutflow'),
                  value: `- ${fmtAmount(filteredTotals.expense)}`,
                  tone: 'negative',
                },
                {
                  label: t('surfaces.treasury.netShown'),
                  value: fmtAmount(filteredTotals.net),
                  tone: filteredTotals.net >= 0 ? 'positive' : 'negative',
                },
              ]}
            />
        )}

        {/* HIGH-DENSITY PROFESSIONAL DATA TABLE */}
        {loading ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <KpiCardSkeleton />
              <KpiCardSkeleton />
              <KpiCardSkeleton />
            </div>
            <TableSkeleton rows={8} />
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="bg-white border border-amber-100 rounded-card p-6 shadow-card">
            <EmptyState
              icon={Receipt}
              title={hasActiveFilters ? t('vibe.sevakNoMatchTitle') : t('org.finance.treasury.noTreasuryRecordsYet')}
              description={
                hasActiveFilters
                  ? t('vibe.sevakNoMatchDesc')
                  : t('vibe.sevakTreasuryFirstDesc')
              }
              actionLabel={hasActiveFilters ? 'Reset All Filters' : t('vibe.sevakPostFirstVoucher')}
              onAction={hasActiveFilters ? resetFilters : () => setShowVoucherModal(true)}
            />
          </div>
        ) : (
          <div className="bg-white border border-stone-200 rounded-3xl shadow-xl overflow-hidden">
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-xs text-temple-800">
              <thead className="bg-sanctum-sandal text-temple-600 border-b border-stone-200 text-[11px] uppercase tracking-wider font-extrabold">
                <tr>
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-3">{t('org.finance.treasury.voucherRefId')}</th>
                  <th className="py-3.5 px-3">Type</th>
                  <th className="py-3.5 px-3">{t('org.finance.treasury.ledgerHeadFund')}</th>
                  <th className="py-3.5 px-3">{t('org.finance.bhoomi.paymentMode')}</th>
                  <th className="py-3.5 px-3">{t('org.finance.treasury.entityDonorPayee')}</th>
                  <th className="py-3.5 px-4 text-right">Amount ({wsCurrency.symbol})</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 font-medium">
                {filteredTransactions.map((tx, idx) => {
                    const isIncome = tx.type === 'Income';
                    const cancelled = isTxCancelled(tx);
                    const fund = getTransactionFund(tx);
                    const entityName = tx.devoteeName || tx.vendorName || '-';

                    return (
                      <tr
                        key={`${tx.id}-${idx}`}
                        className={`hover:bg-stone-100/40 transition-colors ${cancelled ? 'opacity-60' : ''}`}
                      >
                        {/* Date */}
                        <td className="py-3 px-4 tnum text-temple-700 whitespace-nowrap">
                          {formatDateIST(tx.date)}
                          {/* Audit Batch 1: a row whose cloud write
                              has not settled yet says so, in place —
                              the ledger never presents a pending row
                              as confirmed money. */}
                          {(tx as any)._pendingSync && (
                            <p className="text-[9px] font-sans font-bold text-amber-700 mt-0.5">
                              Saving…
                            </p>
                          )}
                        </td>

                        {/* Voucher / Ref ID */}
                        <td className="py-3 px-3 whitespace-nowrap font-mono">
                          <p className="font-bold text-amber-700">
                            {tx.taxReceiptNumber || tx.referenceNo || tx.id}
                          </p>
                          <p className="text-[10px] text-temple-500">{tx.id}</p>
                          {/* Blueprint A — receipt coverage, stated
                              honestly per row: a donor-attached income
                              record with no number is a legacy gap
                              (never silently back-filled); an income
                              record with no donor is anonymous and
                              honestly carries no receipt. */}
                          {isIncome && receiptCoverageFor(tx) === 'missing' && (
                            <p className="text-[9px] font-sans font-bold text-amber-700 mt-0.5">
                              {t('org.audit.receipts.noReceiptNo')}
                            </p>
                          )}
                          {isIncome && receiptCoverageFor(tx) === 'anonymous' && (
                            <p className="text-[9px] font-sans text-temple-500 mt-0.5">
                              {t('org.audit.receipts.anonymousNoReceipt')}
                            </p>
                          )}
                        </td>

                        {/* Transaction Type Badge */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wide border ${
                              isIncome
                                ? 'bg-emerald-100 text-emerald-600 border-emerald-300'
                                : 'bg-rose-100 text-rose-600 border-rose-300'
                            }`}
                          >
                            {isIncome ? 'Receipt' : 'Payment'}
                          </span>
                        </td>

                        {/* Ledger Head (Category) & Fund Tag */}
                        <td className="py-3 px-3">
                          <p className="font-bold text-temple-900">{tx.category || 'General Ledger'}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${
                                fund.type === 'Unrestricted'
                                  ? 'bg-blue-500/15 text-sky-700 border-sky-200'
                                  : 'bg-emerald-100 text-emerald-700 border-emerald-300'
                              }`}
                            >
                              {fund.name}
                            </span>
                            <span className="text-[10px] text-temple-600 truncate max-w-[160px]">
                              {tx.purpose}
                            </span>
                          </div>
                        </td>

                        {/* Payment Mode */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-stone-100 text-temple-700 text-[11px] font-mono border border-stone-200">
                            {tx.paymentMode || 'Cash'}
                          </span>
                        </td>

                        {/* Entity (Donor / Vendor / Payee) */}
                        <td className="py-3 px-3">
                          <p className="font-bold text-temple-900 truncate max-w-[180px]">
                            {entityName}
                          </p>
                          {/* QUEUED #59 (A4-4): seeded vouchers are MARKED sample. */}
                          {isSampleRecord(tx) && <SampleBadge className="mt-1" />}
                          {tx.isPractice && <PracticeBadge className="mt-1 ml-1" />}
                          <p className="text-[10px] text-temple-600">
                            Handled by: <span className="text-temple-700">{tx.handledBy || 'Admin'}</span>
                          </p>
                        </td>

                        {/* Amount: Green for Income, Red for Expense */}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span
                            className={`font-black text-sm sm:text-base ${
                              isIncome ? 'text-emerald-600' : 'text-rose-600'
                            } ${cancelled ? 'line-through' : ''}`}
                          >
                            <Money value={`${isIncome ? '+' : '-'} ${fmtAmount(tx.amount || 0)}`} />
                          </span>
                          {/* Wave 2 (W2.1): a cancelled entry keeps its
                              place in the ledger — struck through, with
                              the reason on the record — and never
                              counts in any total. */}
                          {cancelled && (
                            <div className="mt-1 space-y-0.5">
                              <StatusChip status="Cancelled" />
                              {tx.cancellationReason && (
                                <p className="text-[10px] text-temple-600 whitespace-normal max-w-[200px] ml-auto">
                                  {tx.cancellationReason}
                                </p>
                              )}
                            </div>
                          )}
                          {tx.is80GEligible && eightyGReceiptGate(tx, activeWorkspace).mode === 'official' && (
                            <div className="text-[9px] text-amber-700 mt-0.5">
                              80G Tax Deductible
                            </div>
                          )}
                          {tx.is80GEligible && eightyGReceiptGate(tx, activeWorkspace).mode === 'sample' && (
                            <div className="text-[9px] text-temple-600 mt-0.5">
                              80G marked · SAMPLE receipt only
                            </div>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Memo Image thumbnail if attached */}
                            {tx.memoImageUrl && (
                              <button
                                type="button"
                                onClick={() => setSelectedMemoUrl(tx.memoImageUrl!)}
                                className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-100 text-temple-700 hover:text-amber-700 transition-colors"
                                title={t('org.finance.treasury.viewAttachedPaymentMemo')}
                              >
                                <ImageIcon className="w-3.5 h-3.5 text-amber-700" />
                              </button>
                            )}

                            {/* Record history — Blueprint A master audit stream */}
                            <Button
                              variant="secondary"
                              tone="dark"
                              size="sm"
                              onClick={() => setHistoryTxId(tx.id)}
                              title={t('org.audit.history.title')}
                            >
                              <span>{t('org.audit.history.button')}</span>
                            </Button>

                            {/* Wave 2 (W2.1): cancel-with-reason — the
                                only correction path for a settled entry.
                                Practice rows are excluded (they are
                                removed from the Practice desk, not
                                cancelled as money). */}
                            {isTxCancellable(tx) && (
                              <Button
                                variant="secondary"
                                tone="dark"
                                size="sm"
                                onClick={() => {
                                  setCancelTx(tx);
                                  setCancelReason('');
                                }}
                                title={t('surfaces.wave2.cancelEntryHint')}
                              >
                                <span>{t('surfaces.wave2.cancelEntry')}</span>
                              </Button>
                            )}

                            {/* Thermal print slip */}
                            <Button
                              variant="secondary"
                              tone="dark"
                              size="sm"
                              onClick={async () => {
                                try {
                                  await printThermalReceipt(tx, activeWorkspace);
                                  showToast(t('org.finance.treasury.thermalVoucherSlipDispatched'), 'info');
                                } catch (e) {
                                  showToast(t('org.finance.treasury.printError'), 'error');
                                }
                              }}
                              title={t('org.finance.treasury.print80mmCounterVoucher')}
                            >
                              <span>Slip</span>
                            </Button>

                            {/* 80G receipt — QUEUED #51 gate: an OFFICIAL
                                certificate action exists only when the
                                voucher is eligible AND the org is registered
                                with a real identifier. Otherwise the action
                                is a clearly-labelled SAMPLE preview. */}
                            {isIncome && (() => {
                              const gate = eightyGReceiptGate(tx, activeWorkspace);
                              const official = gate.mode === 'official';
                              return (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={async () => {
                                    try {
                                      showToast(
                                        official
                                          ? 'Compiling 80G Certificate...'
                                          : 'Compiling SAMPLE preview — not a valid 80G certificate...',
                                        'info'
                                      );
                                      await generateTaxReceiptPDF(tx, activeWorkspace);
                                      showToast(
                                        official ? '80G Certificate downloaded' : 'SAMPLE preview downloaded — not a valid 80G certificate',
                                        'success'
                                      );
                                    } catch (e) {
                                      showToast(t('org.finance.treasury.failedToGeneratePdf'), 'error');
                                    }
                                  }}
                                  title={gate.explanation}
                                >
                                  <Receipt className="w-3.5 h-3.5" />
                                  <span>{gate.actionLabel}</span>
                                </Button>
                              );
                            })()}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
        )}

        {/* ATTACHED MEMO MODAL */}
        {selectedMemoUrl && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-temple-950/85 backdrop-blur-md">
            <div className="bg-white border border-stone-200 rounded-t-3xl sm:rounded-2xl max-w-md w-full p-4 text-temple-900 shadow-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-2 border-b border-stone-200 mb-3">
                <h4 className="font-bold text-xs">{t('org.finance.treasury.attachedPaymentMemoVoucherPhoto')}</h4>
                <button
                  type="button"
                  onClick={() => setSelectedMemoUrl(null)}
                  className="text-temple-600 hover:text-temple-900"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <img
                src={selectedMemoUrl || undefined}
                alt={t('org.finance.treasury.paymentMemo')}
                className="rounded-xl w-full max-h-96 object-contain border border-stone-200"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        )}

        {/* Wave 2 (W2.1): CANCEL ENTRY MODAL — a reason is required
            (the law lives in lib/txCancellation.buildCancellation, not
            only in this form). The entry is stamped, never deleted. */}
        <Modal
          isOpen={!!cancelTx}
          onClose={() => setCancelTx(null)}
          title={t('surfaces.wave2.cancelEntryTitle')}
          subtitle={cancelTx ? `${cancelTx.category || ''} · ${fmtAmount(cancelTx.amount || 0)}` : undefined}
          size="sm"
          footer={
            <div className="flex gap-2 justify-end">
              <Button variant="ghost" size="sm" onClick={() => setCancelTx(null)}>
                {t('surfaces.wave2.keepEntry')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!buildCancellation(cancelReason, 'x', 1)}
                onClick={() => {
                  if (!cancelTx) return;
                  const stamp = buildCancellation(
                    cancelReason,
                    resolveActorName([firebaseUser?.displayName], firebaseUser?.email || ''),
                    Date.now()
                  );
                  if (!stamp) return;
                  updateTreasuryTransaction(cancelTx.id, stamp);
                  setCancelTx(null);
                  setCancelReason('');
                  showToast(t('surfaces.wave2.entryCancelled'), 'success');
                }}
              >
                {t('surfaces.wave2.confirmCancelEntry')}
              </Button>
            </div>
          }
        >
          <p className="text-sm text-temple-700 mb-3">{t('surfaces.wave2.cancelEntryExplain')}</p>
          <label className="block text-xs font-bold text-temple-700 mb-1">
            {t('surfaces.wave2.cancelReasonLabel')}
          </label>
          <textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            rows={3}
            className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-temple-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
            placeholder={t('surfaces.wave2.cancelReasonPlaceholder')}
          />
        </Modal>

        {/* RECORD HISTORY MODAL — Blueprint A: who did what to this
            voucher, from the hash-chained audit stream. */}
        {historyTxId && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-temple-950/85 backdrop-blur-md">
            <div className="bg-white border border-stone-200 rounded-t-3xl sm:rounded-2xl max-w-md w-full p-4 text-temple-900 shadow-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-2 border-b border-stone-200 mb-3">
                <h4 className="font-bold text-xs">{t('org.audit.history.title')}</h4>
                <button
                  type="button"
                  onClick={() => setHistoryTxId(null)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-temple-600 hover:text-temple-900"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <RecordHistory
                workspaceId={activeWorkspace.id}
                entityType="treasury"
                entityId={historyTxId}
                showTitle={false}
              />
            </div>
          </div>
        )}

        {/* NEW VOUCHER ENTRY MODAL */}
        {showVoucherModal && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-temple-950/85 backdrop-blur-md animate-in fade-in">
            <div className="bg-white border border-amber-300 rounded-t-3xl sm:rounded-3xl w-full max-w-xl shadow-2xl p-6 text-temple-800 max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] overflow-y-auto custom-scrollbar">
              {/* Modal Header */}
              <div className="flex items-center justify-between pb-3 border-b border-stone-200 mb-4">
                <div>
                  <h3 className="text-xl font-extrabold text-amber-700 flex items-center gap-2">
                    <Landmark className="w-5 h-5 text-amber-700" />
                    New General Ledger Voucher Entry
                  </h3>
                  <p className="text-xs text-temple-600 mt-0.5">
                    Log disbursements, priest honorariums, vendor bills, or manual receipts — every entry carries its maker and a hash-chained audit trail.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowVoucherModal(false)}
                  className="p-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-temple-600 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveVoucher} className="space-y-4">
                {/* Voucher Type Selector */}
                <div>
                  <label className="block text-xs font-bold text-temple-700 uppercase mb-1.5">
                    Voucher Type *
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setVoucherType('Expense');
                        setVoucherCategory('Utilities & Maintenance');
                      }}
                      className={`py-2.5 px-3 min-h-[44px] rounded-xl text-xs font-extrabold transition-all border ${
                        voucherType === 'Expense'
                          ? 'bg-cta text-white border-transparent shadow-md shadow-saffron-700/20'
                          : 'bg-white text-temple-600 border-stone-200 hover:border-saffron-400'
                      }`}
                    >
                      Payment Voucher (Expense Outflow)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVoucherType('Income');
                        setVoucherCategory('Chanda / General Donation');
                      }}
                      className={`py-2.5 px-3 min-h-[44px] rounded-xl text-xs font-extrabold transition-all border ${
                        voucherType === 'Income'
                          ? 'bg-cta text-white border-transparent shadow-md shadow-saffron-700/20'
                          : 'bg-white text-temple-600 border-stone-200 hover:border-saffron-400'
                      }`}
                    >
                      Receipt Voucher (Income Inflow)
                    </button>
                  </div>
                </div>

                {/* Amount & Date */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-temple-700 uppercase mb-1">
                      Amount ({wsCurrency.symbol}) *
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      step="0.01"
                      placeholder="0.00"
                      value={voucherAmount}
                      onChange={(e) => setVoucherAmount(e.target.value ? Number(e.target.value) : '')}
                      className="w-full bg-white border border-stone-300 rounded-xl px-3.5 py-2 text-base tnum font-bold text-amber-700 focus:outline-none focus:border-amber-500"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-temple-700 uppercase mb-1">
                      Voucher Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={voucherDate}
                      onChange={(e) => setVoucherDate(e.target.value)}
                      className="w-full bg-white border border-stone-300 rounded-xl px-3.5 py-2 text-sm text-temple-800 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                {/* Ledger Head & Fund Segregation */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-temple-700 uppercase mb-1">
                      Ledger Head / Category *
                    </label>
                    <select
                      value={voucherCategory}
                      onChange={(e) => setVoucherCategory(e.target.value)}
                      className="w-full bg-white border border-stone-300 rounded-xl px-3 py-2 text-xs text-temple-800 focus:outline-none focus:border-amber-500"
                    >
                      {voucherType === 'Expense' ? (
                        <>
                          <option value="Staff / Priest Honorarium">{t('org.finance.treasury.staffPriestPurohitHonorarium')}</option>
                          <option value="Utilities & Maintenance">{t('org.finance.treasury.utilitiesElectricityTempleWater')}</option>
                          <option value="Groceries & Mandir Supplies">{t('org.finance.treasury.groceriesGheeSamagri')}</option>
                          <option value="Flower & Decoration Seva">{t('org.finance.treasury.flowerGarlandSanctumDecor')}</option>
                          <option value="Prasadam & Annadanam Kitchen">{t('org.finance.treasury.prasadamAnnadanamKitchenExpenses')}</option>
                          <option value="Gaushala Maintenance">{t('org.finance.treasury.gaushalaFodderPurchases')}</option>
                          <option value="Mandir Construction & Civil Work">{t('org.finance.treasury.mandirConstructionCivilWork')}</option>
                          <option value="Legal & Audit Professional Fees">{t('org.finance.treasury.legalTrustAuditProfessionalFees')}</option>
                          <option value="Miscellaneous Temple Expense">{t('org.finance.treasury.miscellaneousTempleExpense')}</option>
                        </>
                      ) : (
                        <>
                          <option value="Chanda / General Donation">{t('org.finance.treasury.chandaGeneralDonation')}</option>
                          <option value="Annadanam Sponsorship">{t('org.finance.treasury.annadanamSponsorship')}</option>
                          <option value="Mandir Nirman Fund">{t('org.finance.treasury.mandirNirmanFund')}</option>
                          <option value="Gau Seva Nidhi">{t('org.finance.treasury.gauSevaNidhi')}</option>
                          <option value="Pooja Dakshina">{t('org.finance.treasury.poojaDakshina')}</option>
                          <option value="Hundi Collection">{t('org.finance.treasury.hundiGolakCollection')}</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-temple-700 uppercase mb-1">
                      Fund Allocation Tag
                    </label>
                    <select
                      value={voucherFundId}
                      onChange={(e) => setVoucherFundId(e.target.value)}
                      className="w-full bg-white border border-stone-300 rounded-xl px-3 py-2 text-xs text-temple-800 focus:outline-none focus:border-amber-500"
                    >
                      {TRUST_FUNDS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name} ({f.type})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Entity (Donor / Vendor Name) */}
                <div>
                  <label className="block text-xs font-bold text-temple-700 uppercase mb-1">
                    {voucherType === 'Expense' ? 'Payee / Vendor Name *' : 'Devotee / Donor Name *'}
                  </label>
                  <MemberSearchSelect
                    value={voucherEntityName}
                    onChange={(name) => setVoucherEntityName(name)}
                    onCreateNew={voucherType === 'Income' ? handleCreateDonorOnFly : undefined}
                    placeholder={
                      voucherType === 'Expense'
                        ? 'Vendor or Payee (e.g. Ramesh Purohit, Shiv Florist)'
                        : 'Donor Name'
                    }
                  />
                </div>

                {/* Payment Mode & Ref / UTR */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-temple-700 uppercase mb-1">
                      Payment Mode *
                    </label>
                    <select
                      value={voucherPaymentMode}
                      onChange={(e) => setVoucherPaymentMode(e.target.value)}
                      className="w-full bg-white border border-stone-300 rounded-xl px-3 py-2 text-xs text-temple-800 focus:outline-none focus:border-amber-500"
                    >
                      <option value="Bank Transfer (NEFT/RTGS)">{t('org.finance.treasury.bankTransferNeftrtgs')}</option>
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Cheque">Cheque</option>
                      <option value="Demand Draft">{t('org.finance.treasury.demandDraft')}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-temple-700 uppercase mb-1">
                      Cheque / UTR / Voucher Ref No
                    </label>
                    <input
                      type="text"
                      placeholder={t('org.finance.treasury.egUtr123456Chq00123')}
                      value={voucherRefNo}
                      onChange={(e) => setVoucherRefNo(e.target.value)}
                      className="w-full bg-white border border-stone-300 rounded-xl px-3 py-2 text-xs text-temple-800 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                {/* Purpose / Narration */}
                <div>
                  <label className="block text-xs font-bold text-temple-700 uppercase mb-1">
                    Narration / Purpose *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={t('org.finance.treasury.specificPurposeForCaAuditTrailAndTallyNa')}
                    value={voucherPurpose}
                    onChange={(e) => setVoucherPurpose(e.target.value)}
                    className="w-full bg-white border border-stone-300 rounded-xl px-3 py-2 text-xs text-temple-800 focus:outline-none focus:border-amber-500"
                  />
                </div>

                {/* Custody Handled By */}
                <div>
                  <label className="block text-xs font-bold text-temple-700 uppercase mb-1">
                    Custody (Handled By)
                  </label>
                  <input
                    type="text"
                    required
                    value={voucherHandledBy}
                    onChange={(e) => setVoucherHandledBy(e.target.value)}
                    className="w-full bg-white border border-stone-300 rounded-xl px-3 py-2 text-xs text-temple-800 focus:outline-none focus:border-amber-500"
                  />
                </div>

                {/* 80G Tax Exemption Toggle (For Incomes) — QUEUED #51:
                    marking is possible only when the org can issue an
                    official certificate; otherwise the toggle is disabled
                    with the honest reason instead of a silent fiction. */}
                {voucherType === 'Income' && (
                  <div className="pt-2 border-t border-stone-200">
                    <label className={`flex items-center gap-2 text-xs ${canMark80G ? 'text-temple-700 cursor-pointer' : 'text-temple-500 cursor-not-allowed'}`}>
                      <input
                        type="checkbox"
                        checked={voucherIs80G && canMark80G}
                        disabled={!canMark80G}
                        onChange={(e) => setVoucherIs80G(e.target.checked)}
                        className="rounded bg-white border-stone-200 text-amber-600 focus:ring-0 disabled:opacity-40"
                      />
                      <span className="font-semibold text-amber-700">
                        Mark as Section 80G(5)(vi) Tax Exemption Eligible
                      </span>
                    </label>
                    {!canMark80G && (
                      <p className="text-[11px] text-temple-600 mt-1.5 leading-relaxed">
                        {org80G.reason === 'not-registered'
                          ? 'Unavailable: this organisation is not 80G-registered, so its receipts are SAMPLE only. Add the registration in Settings → Legal & Compliance to enable official 80G marking.'
                          : 'Unavailable: the 80G registration is saved without a URN / registration number. Add it in Settings → Legal & Compliance to enable official 80G marking.'}
                      </p>
                    )}
                  </div>
                )}

                {/* Voucher Memo Photo Attachment */}
                <div className="pt-2 border-t border-stone-200">
                  <label className="block text-xs font-bold text-temple-600 mb-1">
                    Attach Bill / Invoice / Voucher Photo (Compressed locally)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleMemoUpload}
                    className="w-full text-xs text-temple-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-stone-100 file:text-temple-700 hover:file:bg-stone-100 cursor-pointer"
                  />
                  {voucherMemoUrl && (
                    <p className="text-[11px] text-emerald-600 mt-1 flex items-center gap-1 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Voucher photo compressed and attached
                    </p>
                  )}
                </div>

                {/* Modal Actions */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-200">
                  <Button variant="secondary" onClick={() => setShowVoucherModal(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={postingVoucher}>
                    {postingVoucher ? 'Saving…' : 'Post Voucher to General Ledger'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Org P2P request ledger (trustee/accountant only) */}
      <OrgRequestLedger
        orgId={workspaceId}
        orgName={activeWorkspace?.name || 'Organisation'}
        role={myOrgRole}
        isOpen={p2pLedgerOpen}
        onClose={() => setP2pLedgerOpen(false)}
      />
    </ErrorBoundary>
  );
};
