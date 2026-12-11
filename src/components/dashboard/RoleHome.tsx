import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../firebase';
import { useInr, useWorkspaceCurrency } from '../../hooks/useWorkspaceInr';
import {
  Users,
  Landmark,
  Flame,
  Heart,
  Sparkles,
  CalendarDays,
  ArrowUpRight,
  Receipt,
  FileSpreadsheet,
  QrCode,
  Volume2,
  ChevronRight,
  Coins,
  ShieldCheck,
  GitBranch,
  Clock,
  CheckCircle2,
  AlertCircle,
  ClipboardList,
  UserCheck,
  Bell,
  Wallet,
  Package,
  Sunrise,
} from 'lucide-react';
import { appLocale } from '../../lib/format';
import { useAuthWorkspace } from '../../context/AuthWorkspaceContext';
import { useLanguage } from '../../context/LanguageContext';
import { useWorkspaceTaxonomy } from '../../hooks/useWorkspaceTaxonomy';
import { useData } from '../../context/DataContext';
import { WindowedNotice } from '../common/WindowedNotice';
import { Button } from '../common/ui/Button';
import { Chip } from '../common/ui/Chip';
import { resolveHerdCount } from '../../lib/herdCount';
import { is80GPending } from '../../lib/treasuryDisplay';
import { computeAttentionItems, attentionTotal } from '../../lib/needsAttention';
import { isTxCancelled } from '../../lib/txCancellation';
import { shapeDayAhead, tomorrowISO, dayAheadIsEmpty } from '../../lib/dayAhead';
import { isDemoWorkspaceId } from '../../lib/workspaceKind';

/**
 * Batch 8 (Batch 1.5 residue): is a demo workspace's seed still in
 * flight? On a first-ever demo entry the Net Treasury card briefly
 * rendered a mid-hydration sum (₹97,540) before settling on the true
 * seeded figure — the isDataLoading gate covers the initial payload,
 * not the seeding window. While the workspace's seed flag is set but
 * NO treasury rows for it have landed in state yet, the only honest
 * render is the skeleton: the seeded set is known to be coming, and
 * any figure printed now would be a partial-stage sum. Once any row
 * lands (or the flag is absent — an unseeded/real workspace), the
 * card renders its true figure as before.
 */
function demoSeedPending(workspaceId: string | undefined, treasuryRowCount: number): boolean {
  if (!isDemoWorkspaceId(workspaceId) || treasuryRowCount > 0) return false;
  try {
    return !!localStorage.getItem(`sb_demo_seeded_v3_${workspaceId}`);
  } catch {
    return false;
  }
}
import { useToast } from '../../context/ToastContext';
import { CountUp } from '../common/ui/CountUp';
import { MODULE_CATALOG } from '../common/Sidebar';
import { isModuleAllowed, workspaceRegistry } from '../../lib/workspaceRegistry';
import { ROLE_MIGRATION_MAP, type PoojaBooking, type SevadarDutyShift, type UserRole } from '../../types';
import { getRecommendations, localizeText } from '../../suggestions/recommend';
import { getUpcomingFestival } from '../../suggestions/festivals';
import { getModuleCopy } from '../../suggestions/moduleCopy';
import { enableModule, isSuggestionDismissed, dismissSuggestion } from '../../suggestions/store';
import { recordDeskVisit } from '../common/ui/deskHistory';
import { useMembership } from '../../context/MembershipContext';
import { effectiveDeskScope } from '../../lib/membershipAccess';
import { isDeskOpenableFor } from '../../lib/deskDirectory';
import { UtsavReadinessCard, LunarClosingCard } from '../panjika/IntelligenceCards';
import { WeekShape } from './WeekShape';

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

/** Local-timezone YYYY-MM-DD (matches the ISO date strings on records). */
export function todayISO(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function normalizeRole(role: UserRole | string | null | undefined): UserRole {
  if (!role) return 'Devotee';
  return (ROLE_MIGRATION_MAP[role] || role) as UserRole;
}

/**
 * Live count of PENDING approval requests for this workspace — the
 * maker–checker queue (Blueprint B) the TrusteeHome "Needs your
 * attention" section speaks for. Mirrors ApprovalsPanel's read
 * exactly (same collection, same equality-only query, same DEMO skip)
 * and fails quiet: any error or signed-out state reads as null
 * ("unknown"), and the card simply doesn't render — the home never
 * invents a number. Returns null until the first snapshot lands.
 */
export function usePendingApprovalsCount(
  workspaceId: string | undefined,
  uid: string | undefined
): number | null {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (!workspaceId || workspaceId.startsWith('DEMO_') || !uid) {
      setCount(null);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'approvalRequests'), where('workspaceId', '==', workspaceId)),
      (snap) =>
        setCount(
          snap.docs.filter((d) => (d.data() as any)?.status === 'PENDING').length
        ),
      () => setCount(null)
    );
    return () => unsub();
  }, [workspaceId, uid]);
  return count;
}

interface ActionCardProps {
  icon: React.ElementType;
  title: string;
  subtitle?: string;
  value?: React.ReactNode;
  badge?: string;
  badgeTone?: 'amber' | 'emerald' | 'rose' | 'peacock' | 'slate';
  onClick?: () => void;
}

const badgeTones: Record<string, string> = {
  amber: 'bg-amber-50 text-amber-700 border border-amber-100',
  emerald: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
  rose: 'bg-rose-50 text-rose-700 border border-rose-100',
  peacock: 'bg-peacock-100 text-peacock-900 border border-peacock-300',
  slate: 'bg-temple-100 text-temple-600 border border-temple-200',
};

/** Big tappable work card — the 3-action surface building block. */
export const ActionCard: React.FC<ActionCardProps> = ({
  icon: Icon,
  title,
  subtitle,
  value,
  badge,
  badgeTone = 'slate',
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full text-left bg-white p-4 rounded-card shadow-card border border-amber-100 hover:border-saffron-300 hover:shadow transition-all cursor-pointer group min-h-[44px]"
  >
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-saffron-500/10 border border-saffron-500/20 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
          <Icon className="w-5 h-5 text-saffron-600" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-temple-900 truncate">{title}</p>
          {subtitle && <p className="text-[11px] text-temple-600 truncate mt-0.5">{subtitle}</p>}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {value && <span className="text-xl font-black text-temple-900">{value}</span>}
        {badge && (
          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${badgeTones[badgeTone]}`}>
            {badge}
          </span>
        )}
        <ChevronRight className="w-4 h-4 text-temple-300 group-hover:text-saffron-500 group-hover:translate-x-0.5 transition-all" />
      </div>
    </div>
  </button>
);

export const RoleSectionTitle: React.FC<{ icon: React.ElementType; title: string; hint?: string }> = ({
  icon: Icon,
  title,
  hint,
}) => (
  <div className="flex items-center justify-between">
    <h2 className="text-xs font-bold uppercase tracking-widest text-temple-600 flex items-center gap-2">
      <Icon className="w-3.5 h-3.5 text-saffron-500" />
      {title}
    </h2>
    {hint && <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{hint}</span>}
  </div>
);

/* ------------------------------------------------------------------ */
/* ShlokaCard — the sacred soul. Rendered for EVERY role, identical.   */
/* ------------------------------------------------------------------ */

/**
 * Clean up IAST transliteration for UI display. The avagraha (') before
 * "stv" in "saṅgo'stv" renders as a garbled apostrophe in most UI fonts;
 * joining it reads cleanly. (Source data in DataContext is untouched.)
 */
const cleanTransliteration = (s: string): string => s.replace(/'stv/g, 'stv');

export const ShlokaCard: React.FC = () => {
  const { shlokas } = useData();
  const { language, t } = useLanguage();
  const { showToast } = useToast();
  const [currentShlokaIndex, setCurrentShlokaIndex] = useState(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    const diff =
      now.getTime() - start.getTime() +
      (start.getTimezoneOffset() - now.getTimezoneOffset()) * 60 * 1000;
    const oneDay = 1000 * 60 * 60 * 24;
    const dayOfYear = Math.floor(diff / oneDay);
    return dayOfYear % Math.max(shlokas.length, 1);
  });
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  const currentShloka = shlokas[currentShlokaIndex % shlokas.length] || shlokas[0];
  if (!currentShloka) return null;

  const getShlokaMeaning = () => {
    if (language === 'hi') return currentShloka.hindiMeaning;
    if (language === 'bn') return currentShloka.bengaliMeaning;
    return currentShloka.englishMeaning;
  };

  const handleNextShloka = () => {
    setCurrentShlokaIndex((prev) => (prev + 1) % shlokas.length);
  };

  const handlePlayShlokaAudio = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(currentShloka.sanskrit);
      utterance.rate = 0.85;
      utterance.pitch = 1.0;
      utterance.onstart = () => setIsPlayingAudio(true);
      utterance.onend = () => setIsPlayingAudio(false);
      utterance.onerror = () => setIsPlayingAudio(false);
      window.speechSynthesis.speak(utterance);
      showToast(t('surfaces.roleHome.recitingSacredSanskritShloka'), 'info');
    } else {
      showToast(t('devotee.feed.toastAudioUnsupported'), 'warning');
    }
  };

  return (
    <div className="rounded-card bg-white border border-amber-100 shadow-card flex flex-col anim-fade-up">
      <div className="px-4 py-3 border-b border-temple-100 flex items-center justify-between bg-temple-50/50">
        <h2 className="text-xs font-bold uppercase tracking-widest text-temple-600 flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-saffron-500" />
          Daily Vedic Wisdom
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePlayShlokaAudio}
            className={`px-3 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 transition-all cursor-pointer min-h-[36px] ${
              isPlayingAudio
                ? 'bg-saffron-500/20 text-saffron-800 animate-pulse'
                : 'bg-white hover:bg-temple-50 text-temple-600 border border-temple-200'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Listen</span>
          </button>
          <button
            type="button"
            onClick={handleNextShloka}
            className="px-3 py-1.5 rounded-lg bg-saffron-500/10 hover:bg-saffron-500/20 text-saffron-800 font-bold text-[10px] flex items-center gap-1 transition-colors cursor-pointer min-h-[36px]"
          >
            <span className="hidden sm:inline">{t('surfaces.roleHome.nextShloka')}</span>
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>
      </div>
      <div className="p-4 sm:p-5 flex flex-col gap-3">
        <p className="font-serif text-lg sm:text-xl font-semibold text-temple-800 leading-relaxed whitespace-pre-line text-center sm:text-left">
          {currentShloka.sanskrit}
        </p>
        <p className="text-[11px] font-mono text-temple-600 italic text-center sm:text-left">
          {cleanTransliteration(currentShloka.transliteration)}
        </p>
        <div className="pt-3 mt-1 border-t border-temple-100 text-xs text-temple-600 leading-relaxed">
          <span className="font-bold text-peacock-700 uppercase tracking-wider mr-2">Meaning:</span>
          {getShlokaMeaning()}
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* KpiGrid — the 4 executive KPI cards (shared by Trustee + default).  */
/* ------------------------------------------------------------------ */

export const KpiGrid: React.FC<{ onNavigate: (id: string) => void }> = ({ onNavigate }) => {
  const { t } = useLanguage();
  const { activeWorkspace, checkPermission } = useAuthWorkspace();
  const { safeTranslate } = useLanguage();
  const { devotees, treasury, poojaBookings, cows, gurukulStudents, collectionWindows, treasuryExactTotals, isDataLoading } = useData();

  const orgTypeKey = (activeWorkspace.type || 'Mandir').toLowerCase();
  const isGurukulLike = ['gurukul', 'vidyalaya', 'pathshala'].includes(orgTypeKey);
  const isGoshalaLike = orgTypeKey === 'goshala';
  const isMandirLike = ['mandir', 'kashikshetra', 'tirth'].includes(orgTypeKey);
  const showSankalpKpi = !isGurukulLike;
  const showGauSevaKpi = isGoshalaLike || isMandirLike;

  // Branch-aware: KPIs follow the active branch filter via matchesActiveBranch
  // (treasury/devotees/poojaBookings are already branch-filtered in context).
  const windowedIncome = treasury
    .filter((tx) => tx.type === 'Income' && !isTxCancelled(tx))
    .reduce((acc, curr) => acc + curr.amount, 0);
  const windowedExpense = treasury
    .filter((tx) => tx.type === 'Expense' && !isTxCancelled(tx))
    .reduce((acc, curr) => acc + curr.amount, 0);
  // QUEUED #59 (A4-7): mirror TreasuryLedgerDesk's honesty rule — in
  // windowed mode the loaded array is only a window, so the KPI reads
  // the exact server totals when they exist; the pill below then says
  // which of the two the number really is. (Previously the windowed
  // sum wore an unconditional "Synced" pill while the desk showed
  // different, exact figures.)
  const treasuryWindowed = collectionWindows.treasury.windowed;
  const useExactTotals = treasuryWindowed && treasuryExactTotals != null;
  const totalIncome = useExactTotals ? treasuryExactTotals.totalIncome : windowedIncome;
  const totalExpense = useExactTotals ? treasuryExactTotals.totalExpense : windowedExpense;
  const netBalance = totalIncome - totalExpense;
  const treasuryIsPartial = treasuryWindowed && !useExactTotals;

  return (
    // Clean Dashboard D1: phone grid is 2-across (was grid-cols-1) —
    // the Day Band grid law (spec §2.2). KpiGrid now serves DefaultHome
    // only (TrusteeHome carries TrusteeDayBand below); its card set is
    // unchanged. At ~163px columns the figure/pill row wraps instead of
    // overflowing (measured on the live demo DOM, 2026-11-09).
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 shrink-0 anim-stagger">
      {checkPermission(['TRUSTEE', 'ACCOUNTANT', 'MANAGER', 'VOLUNTEER', 'SUPER_ADMIN']) && (
        <div
          onClick={() => onNavigate('devotee-grid')}
          style={{ '--i': 0 } as React.CSSProperties}
          className="bg-white p-4 rounded-card shadow-card border border-amber-100 cursor-pointer hover:border-peacock-300 transition-colors group"
        >
          {/* F-DASH-4: the card carries the org's own directory name — Goshala's
              nav says "Gau Sevak Directory", so the KPI does too. */}
          <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">
            {isGoshalaLike
              ? safeTranslate('kpi_gau_sevak_directory', 'Gau Sevak Directory', 'গো সেবক তালিকা', 'गौ सेवक सूची')
              : safeTranslate('kpi_devotee_directory', 'Devotee Directory', 'ভক্ত তালিকা', 'भक्त सूची')}
          </span>
          <div className="flex items-end justify-between mt-1">
            {/* QUEUED #59 (A4-7): the count is the probed server total
                under windowing (DashboardHome's rule), and the old
                "KYC 100%" pill is GONE — no member record carries a KYC
                field, so the percentage was invented. */}
            <span className="text-2xl font-bold text-temple-900"><CountUp value={collectionWindows.devotees.total ?? devotees.length} /></span>
          </div>
        </div>
      )}
      {checkPermission(['TRUSTEE', 'ACCOUNTANT', 'MANAGER', 'SUPER_ADMIN']) && (
        <div
          onClick={() => onNavigate('treasury-ledger')}
          style={{ '--i': 1 } as React.CSSProperties}
          className="bg-white p-4 rounded-card shadow-card border border-amber-100 cursor-pointer hover:border-emerald-300 transition-colors group"
        >
          <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.netTreasuryFund')}</span>
          <div className="flex items-end justify-between mt-1">
            {isDataLoading || demoSeedPending(activeWorkspace.id, treasury.length) ? (
              // Batch 1.5: hold the figure (and its provenance pill) at a
              // neutral placeholder until the initial payload resolves —
              // a mid-hydration sum is not the ledger's figure.
              // Batch 8: the same hold covers the demo seeding window.
              <span className="inline-block h-7 w-24 rounded bg-temple-100 animate-pulse" aria-hidden />
            ) : (
              <>
                <span className="text-2xl font-bold text-temple-900">
                  <CountUp value={netBalance} format={(n) => `${activeWorkspace.currencySymbol} ${Math.round(n).toLocaleString('en-IN')}`} />
                </span>
                {treasuryIsPartial ? (
                  <span className="text-[10px] text-amber-700 font-bold bg-amber-50 px-1.5 py-0.5 rounded">
                    {safeTranslate('kpi_treasury_partial', 'Loaded window only', 'শুধু লোড করা অংশ', 'केवल लोड किया भाग')}
                  </span>
                ) : (
                  <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.5 rounded">
                    {safeTranslate('kpi_treasury_full', 'Full ledger', 'সম্পূর্ণ খাতা', 'पूरा खाता')}
                  </span>
                )}
              </>
            )}
          </div>
        </div>
      )}
      {isGurukulLike ? (
        checkPermission(['TRUSTEE', 'MANAGER', 'VOLUNTEER', 'SUPER_ADMIN']) && (
          <div
            onClick={() => onNavigate('gurukulAcademy')}
            style={{ '--i': 2 } as React.CSSProperties}
            className="bg-white p-4 rounded-card shadow-card border border-amber-100 cursor-pointer hover:border-amber-300 transition-colors group"
          >
            <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.shishyaStudents')}</span>
            <div className="flex items-end justify-between mt-1">
              <span className="text-2xl font-bold text-temple-900"><CountUp value={gurukulStudents.length} /></span>
              <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-1.5 py-0.5 rounded">{t('surfaces.roleHome.brahmacharis')}</span>
            </div>
          </div>
        )
      ) : (
        showSankalpKpi && checkPermission(['TRUSTEE', 'ACCOUNTANT', 'MANAGER', 'PUROHIT', 'SUPER_ADMIN']) && (
          <div
            onClick={() => onNavigate('pooja-booking')}
            style={{ '--i': 2 } as React.CSSProperties}
            className="bg-white p-4 rounded-card shadow-card border border-amber-100 cursor-pointer hover:border-rose-300 transition-colors group"
          >
            <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.reservedSankalps')}</span>
            <div className="flex items-end justify-between mt-1">
              <span className="text-2xl font-bold text-temple-900"><CountUp value={collectionWindows.puja_bookings.total ?? poojaBookings.length} /></span>
              {/* F-DASH-5: a red "Active" pill on a zero count reads as an alert.
                  Zero-states stay quiet and neutral. */}
              {poojaBookings.length > 0 ? (
                <span className="text-[10px] text-rose-600 font-bold bg-rose-50 px-1.5 py-0.5 rounded">Active</span>
              ) : (
                <span className="text-[10px] text-temple-600 font-bold bg-temple-100 px-1.5 py-0.5 rounded">
                  {safeTranslate('kpi_sankalp_none_yet', 'None yet', 'এখনও নেই', 'अभी कोई नहीं')}
                </span>
              )}
            </div>
          </div>
        )
      )}
      {showGauSevaKpi && checkPermission(['TRUSTEE', 'MANAGER', 'VOLUNTEER', 'SUPER_ADMIN']) && (
        <div
          onClick={() => onNavigate('gau-seva-goshala')}
          style={{ '--i': 3 } as React.CSSProperties}
          className="bg-white p-4 rounded-card shadow-card border border-amber-100 cursor-pointer hover:border-saffron-300 transition-colors group"
        >
          <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.gauSevaUnits')}</span>
          <div className="flex items-end justify-between mt-1">
            {/* QUEUED #59 (A4-1): same herd resolver as the Command
                Center — the suite store is the register of record. */}
            <span className="text-2xl font-bold text-temple-900"><CountUp value={resolveHerdCount(activeWorkspace.id, { legacyCowCount: cows.length })} /></span>
            <span className="text-[10px] text-saffron-600 font-bold bg-saffron-50 px-1.5 py-0.5 rounded">Gomata</span>
          </div>
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* TrusteeDayBand — Clean Dashboard D1: the Day Band (Trustee home).   */
/* Four glance cards opening the Trustee work surface, directly under  */
/* Zone A: (1) Collections Today with yesterday beneath, (2) the Net   */
/* Treasury Fund, (3) Awaiting Your Decision — the maker–checker       */
/* queue's glance form; the wide amber banner in the attention section */
/* below stays as its detail — and (4) the org-aware seva slot         */
/* (Shishyas / Gau Seva units / Reserved Sankalps, the KpiGrid         */
/* variants; ONE slot per org type per spec §3.1 — for Mandir the      */
/* displaced bookings total still rides the Zone A hero chip). The     */
/* Devotee Directory card does NOT enter the band (spec §3.1); it      */
/* stays in KpiGrid, which now serves DefaultHome only. Every sum      */
/* inherits the windowed-honesty rule: a partial treasury window is    */
/* labelled, never exact-presented.                                    */
/* ------------------------------------------------------------------ */

export const TrusteeDayBand: React.FC<{
  onNavigate: (id: string) => void;
  approvalsAwaiting: number;
  standbyCount: number;
}> = ({ onNavigate, approvalsAwaiting, standbyCount }) => {
  const { t, safeTranslate } = useLanguage();
  const { activeWorkspace, checkPermission } = useAuthWorkspace();
  const { treasury, poojaBookings, cows, gurukulStudents, collectionWindows, treasuryExactTotals, isDataLoading } = useData();

  const orgTypeKey = (activeWorkspace.type || 'Mandir').toLowerCase();
  const isGurukulLike = ['gurukul', 'vidyalaya', 'pathshala'].includes(orgTypeKey);
  const isGoshalaLike = orgTypeKey === 'goshala';
  const isMandirLike = ['mandir', 'kashikshetra', 'tirth'].includes(orgTypeKey);
  const showGauSevaKpi = isGoshalaLike || isMandirLike;

  // Net treasury fund — KpiGrid's exact computation and honesty rule
  // (QUEUED #59 A4-7): exact server totals under windowing when they
  // exist; the pill says which of the two the number really is.
  const windowedIncome = treasury
    .filter((tx) => tx.type === 'Income' && !isTxCancelled(tx))
    .reduce((acc, curr) => acc + curr.amount, 0);
  const windowedExpense = treasury
    .filter((tx) => tx.type === 'Expense' && !isTxCancelled(tx))
    .reduce((acc, curr) => acc + curr.amount, 0);
  const treasuryWindowed = collectionWindows.treasury.windowed;
  const useExactTotals = treasuryWindowed && treasuryExactTotals != null;
  const totalIncome = useExactTotals ? treasuryExactTotals.totalIncome : windowedIncome;
  const totalExpense = useExactTotals ? treasuryExactTotals.totalExpense : windowedExpense;
  const netBalance = totalIncome - totalExpense;
  const treasuryIsPartial = treasuryWindowed && !useExactTotals;

  // Today / yesterday collections — AccountantHome's day filter
  // ((tx.date || '').slice(0, 10) === iso); yesterday = today − 1.
  // Both sums read the loaded treasury window, so a partial window
  // carries the Net card's honesty pill here too.
  const today = todayISO();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = todayISO(yesterdayDate);
  const todaysIncome = treasury.filter(
    (tx) => tx.type === 'Income' && !isTxCancelled(tx) && (tx.date || '').slice(0, 10) === today
  );
  const collectionsToday = todaysIncome.reduce((a, c) => a + (c.amount || 0), 0);
  const collectionsYesterday = treasury
    .filter((tx) => tx.type === 'Income' && !isTxCancelled(tx) && (tx.date || '').slice(0, 10) === yesterday)
    .reduce((a, c) => a + (c.amount || 0), 0);

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 shrink-0 anim-stagger">
      {checkPermission(['TRUSTEE', 'ACCOUNTANT', 'MANAGER', 'SUPER_ADMIN']) && (
        <div
          onClick={() => onNavigate('treasury-ledger')}
          style={{ '--i': 0 } as React.CSSProperties}
          className="bg-white p-4 rounded-card shadow-card border border-amber-100 cursor-pointer hover:border-emerald-300 transition-colors group"
        >
          <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.collectionsToday')}</span>
          <div className="flex items-end justify-between mt-1 gap-2">
            <span className="text-2xl font-black text-temple-900 tnum">
              <CountUp value={collectionsToday} format={(n) => `${activeWorkspace.currencySymbol} ${Math.round(n).toLocaleString('en-IN')}`} />
            </span>
            <span className="flex flex-col items-end gap-1 shrink-0">
              <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.5 rounded">
                {todaysIncome.length} entries
              </span>
              {treasuryIsPartial && (
                <span className="text-[10px] text-amber-700 font-bold bg-amber-50 px-1.5 py-0.5 rounded">
                  {safeTranslate('kpi_treasury_partial', 'Loaded window only', 'শুধু লোড করা অংশ', 'केवल लोड किया भाग')}
                </span>
              )}
            </span>
          </div>
          <p className="text-[10px] text-temple-600 mt-1">
            {t('surfaces.roleHome.yesterdayAmount').replace('{amount}', `${activeWorkspace.currencySymbol} ${Math.round(collectionsYesterday).toLocaleString('en-IN')}`)}
          </p>
        </div>
      )}
      {checkPermission(['TRUSTEE', 'ACCOUNTANT', 'MANAGER', 'SUPER_ADMIN']) && (
        <div
          onClick={() => onNavigate('treasury-ledger')}
          style={{ '--i': 1 } as React.CSSProperties}
          className="bg-white p-4 rounded-card shadow-card border border-amber-100 cursor-pointer hover:border-emerald-300 transition-colors group"
        >
          <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.netTreasuryFund')}</span>
          <div className="flex items-end justify-between mt-1">
            {isDataLoading || demoSeedPending(activeWorkspace.id, treasury.length) ? (
              // Batch 1.5: same hydration gate as KpiGrid above — no
              // figure (or provenance pill) until the payload resolves.
              // Batch 8: the same hold covers the demo seeding window.
              <span className="inline-block h-7 w-24 rounded bg-temple-100 animate-pulse" aria-hidden />
            ) : (
              <>
                <span className="text-2xl font-black text-temple-900 tnum">
                  <CountUp value={netBalance} format={(n) => `${activeWorkspace.currencySymbol} ${Math.round(n).toLocaleString('en-IN')}`} />
                </span>
                {treasuryIsPartial ? (
                  <span className="text-[10px] text-amber-700 font-bold bg-amber-50 px-1.5 py-0.5 rounded">
                    {safeTranslate('kpi_treasury_partial', 'Loaded window only', 'শুধু লোড করা অংশ', 'केवल लोड किया भाग')}
                  </span>
                ) : (
                  <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.5 rounded">
                    {safeTranslate('kpi_treasury_full', 'Full ledger', 'সম্পূর্ণ খাতা', 'पूरा खाता')}
                  </span>
                )}
              </>
            )}
          </div>
        </div>
      )}
      {checkPermission(['TRUSTEE', 'SUPER_ADMIN']) && (
        <div
          onClick={() => onNavigate('treasury')}
          style={{ '--i': 2 } as React.CSSProperties}
          className="bg-white p-4 rounded-card shadow-card border border-amber-100 cursor-pointer hover:border-amber-300 transition-colors group"
        >
          <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.awaitingYourDecision')}</span>
          <div className="flex items-end justify-between mt-1">
            {/* Batch 8: ONE truth — standby bookings ARE decisions
                awaiting the trustee, so the headline counts them too.
                It previously showed approvalsAwaiting alone (0 in the
                demo) directly over its own "1 standby bookings" line. */}
            <span className="text-2xl font-black text-temple-900 tnum"><CountUp value={approvalsAwaiting + standbyCount} /></span>
          </div>
          <p className="text-[10px] text-temple-600 mt-1">
            {t('surfaces.roleHome.standbyBookingsCount').replace('{count}', String(standbyCount))}
          </p>
        </div>
      )}
      {isGurukulLike ? (
        checkPermission(['TRUSTEE', 'MANAGER', 'VOLUNTEER', 'SUPER_ADMIN']) && (
          <div
            onClick={() => onNavigate('gurukulAcademy')}
            style={{ '--i': 3 } as React.CSSProperties}
            className="bg-white p-4 rounded-card shadow-card border border-amber-100 cursor-pointer hover:border-amber-300 transition-colors group"
          >
            <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.shishyaStudents')}</span>
            <div className="flex items-end justify-between mt-1">
              <span className="text-2xl font-black text-temple-900 tnum"><CountUp value={gurukulStudents.length} /></span>
              <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-1.5 py-0.5 rounded">{t('surfaces.roleHome.brahmacharis')}</span>
            </div>
          </div>
        )
      ) : showGauSevaKpi ? (
        checkPermission(['TRUSTEE', 'MANAGER', 'VOLUNTEER', 'SUPER_ADMIN']) && (
          <div
            onClick={() => onNavigate('gau-seva-goshala')}
            style={{ '--i': 3 } as React.CSSProperties}
            className="bg-white p-4 rounded-card shadow-card border border-amber-100 cursor-pointer hover:border-saffron-300 transition-colors group"
          >
            <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.gauSevaUnits')}</span>
            <div className="flex items-end justify-between mt-1">
              <span className="text-2xl font-black text-temple-900 tnum"><CountUp value={resolveHerdCount(activeWorkspace.id, { legacyCowCount: cows.length })} /></span>
              <span className="text-[10px] text-saffron-600 font-bold bg-saffron-50 px-1.5 py-0.5 rounded">Gomata</span>
            </div>
          </div>
        )
      ) : (
        checkPermission(['TRUSTEE', 'ACCOUNTANT', 'MANAGER', 'PUROHIT', 'SUPER_ADMIN']) && (
          <div
            onClick={() => onNavigate('pooja-booking')}
            style={{ '--i': 3 } as React.CSSProperties}
            className="bg-white p-4 rounded-card shadow-card border border-amber-100 cursor-pointer hover:border-rose-300 transition-colors group"
          >
            <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.reservedSankalps')}</span>
            <div className="flex items-end justify-between mt-1">
              <span className="text-2xl font-black text-temple-900 tnum"><CountUp value={collectionWindows.puja_bookings.total ?? poojaBookings.length} /></span>
              {/* F-DASH-5: a red "Active" pill on a zero count reads as an alert.
                  Zero-states stay quiet and neutral. */}
              {poojaBookings.length > 0 ? (
                <span className="text-[10px] text-rose-600 font-bold bg-rose-50 px-1.5 py-0.5 rounded">Active</span>
              ) : (
                <span className="text-[10px] text-temple-600 font-bold bg-temple-100 px-1.5 py-0.5 rounded">
                  {safeTranslate('kpi_sankalp_none_yet', 'None yet', 'এখনও নেই', 'अभी कोई नहीं')}
                </span>
              )}
            </div>
          </div>
        )
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* BranchComparisonPanel — consolidated view only, invisible otherwise. */
/* ------------------------------------------------------------------ */

export const BranchComparisonPanel: React.FC = () => {
  const { activeWorkspace, checkPermission } = useAuthWorkspace();
  const {
    branches: branchList,
    isMultiBranch,
    activeBranchId,
    setActiveBranchId,
    recordsForBranch,
    isBranchAccessible,
    treasury,
    devotees,
    poojaBookings,
  } = useData();

  if (!isMultiBranch || activeBranchId !== 'ALL') return null;
  if (!checkPermission(['Trustee', 'SuperAdmin'])) return null;
  // Per-branch RBAC: only compare branches this member may see.
  const visible = branchList.filter((b) => isBranchAccessible(b.id));
  if (visible.length === 0) return null;

  return (
    <div className="rounded-card bg-white border border-amber-100 shadow-card overflow-hidden">
      <div className="px-4 py-3 border-b border-temple-100 bg-temple-50/50 flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-widest text-temple-600 flex items-center gap-2">
          <GitBranch className="w-3.5 h-3.5 text-saffron-500" />
          Branch comparison
        </h2>
        <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">
          Tap a branch to focus
        </span>
      </div>
      <div className="divide-y divide-temple-100">
        {visible.map((b) => {
          const bTx = recordsForBranch(treasury, b.id);
          const bIncome = bTx.filter((t) => t.type === 'Income' && !isTxCancelled(t)).reduce((a, c) => a + c.amount, 0);
          const bExpense = bTx.filter((t) => t.type === 'Expense' && !isTxCancelled(t)).reduce((a, c) => a + c.amount, 0);
          const bDevotees = recordsForBranch(devotees, b.id).length;
          const bBookings = recordsForBranch(poojaBookings, b.id).length;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => setActiveBranchId(b.id)}
              className="w-full px-4 py-3 flex items-center gap-3 hover:bg-saffron-50/50 transition-colors cursor-pointer text-left"
            >
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-temple-900 truncate">
                  {b.name}
                  {b.isMain && (
                    <span className="ml-1.5 text-[10px] font-black uppercase tracking-wider text-saffron-600">Main</span>
                  )}
                </span>
                {b.city && <span className="block text-[11px] text-temple-600">{b.city}</span>}
              </span>
              <span className="text-right shrink-0">
                <span className="block text-sm font-bold text-emerald-700">
                  {activeWorkspace.currencySymbol} {Math.round(bIncome - bExpense).toLocaleString('en-IN')}
                </span>
                <span className="block text-[10px] text-temple-600">{bDevotees} members · {bBookings} bookings</span>
              </span>
              <ArrowUpRight className="w-4 h-4 text-temple-300 shrink-0" />
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* DiscoverGrid / ActionHub / RecentTreasury — default home sections.  */
/* ------------------------------------------------------------------ */

export const DiscoverGrid: React.FC<{ onNavigate: (id: string) => void }> = ({ onNavigate }) => {
  const { activeWorkspace, checkPermission, updateWorkspaceDetails, effectiveRole, firebaseUser } = useAuthWorkspace();
  const { myMemberships } = useMembership();
  const { t, currentLang } = useLanguage();
  const { devotees, donations } = useData();
  const [dismissTick, setDismissTick] = useState(0);

  // The caller's desk scope (Blueprint B) — the Discover pool obeys
  // the same narrowing as the Sidebar, palette and directory.
  const myDeskScope = useMemo(() => {
    const edge = activeWorkspace
      ? myMemberships.find(
          (m: any) => m.workspaceId === activeWorkspace.id && m.uid === firebaseUser?.uid
        )
      : undefined;
    return effectiveDeskScope(edge as any, Date.now(), {
      creatorUid: activeWorkspace?.createdBy,
    });
  }, [myMemberships, activeWorkspace, firebaseUser]);

  // Seva Suggestions: top recommendations (with one-tap open) lead;
  // available desks fill the rest. No more pure-random wall.
  // Module-system redesign (2026-10-23): the pool's role test is the
  // CANONICAL openability predicate (lib/deskDirectory — role ∧ scope
  // ∧ family ∧ branches), replacing this grid's hand-copied role lists
  // (the #56 residual: the lists had drifted from deskVisibility and
  // could feature desks outside the Auditor's read set).
  const { recommended, rest } = useMemo(() => {
    const access = { role: effectiveRole, checkPermission, deskScope: myDeskScope };
    const available = MODULE_CATALOG.filter((m) => {
      if (['dashboard', 'devotees', 'treasury', 'poojaBooking', 'goshala', 'appStore', 'masterSettings', 'spiritualSettings'].includes(m.id)) return false;
      if (!isModuleAllowed(activeWorkspace, m.id)) return false;
      return isDeskOpenableFor(activeWorkspace, m, access);
    });
    const openableIds = new Set(available.map((m) => m.id));

    let recommended: { moduleId: string; reason: string }[] = [];
    if (activeWorkspace) {
      const natives = workspaceRegistry[activeWorkspace.type] || [];
      const enabled = activeWorkspace.enabledModules || [];
      const festival = getUpcomingFestival(new Date(), 45);
      recommended = getRecommendations({
        orgType: activeWorkspace.type,
        nativeModules: natives,
        enabledModules: enabled,
        devoteeCount: (devotees || []).length,
        donationCount: (donations || []).length,
        daysToFestival: festival ? festival.daysAway : null,
        festivalName: festival ? { en: festival.name, hi: festival.hi, bn: festival.bn } : null,
        recentDeskIds: [],
        lang: currentLang,
      })
        .filter((r) => openableIds.has(r.moduleId))
        .filter((r) => !isSuggestionDismissed(activeWorkspace.id, `rec:${r.moduleId}`))
        .slice(0, 2)
        .map((r) => ({ moduleId: r.moduleId, reason: localizeText(r.reason, currentLang) }));
    }

    const recIds = new Set(recommended.map((r) => r.moduleId));
    const pool = available.filter((m) => !recIds.has(m.id));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return { recommended, rest: pool.slice(0, Math.max(0, 6 - recommended.length)) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkspace?.id, (devotees || []).length, (donations || []).length, currentLang, dismissTick, effectiveRole, myDeskScope]);

  const handleOpen = (moduleId: string) => {
    if (!activeWorkspace) return;
    // Module-system redesign (2026-10-23): the desk is already
    // present — opening records the adoption when the caller is
    // Trustee+ (workspace state) and navigates. No gate, no toast:
    // the recommendation was already filtered to desks this caller
    // may open.
    if (checkPermission(['TRUSTEE', 'SuperAdmin'])) {
      enableModule(activeWorkspace.enabledModules, moduleId, updateWorkspaceDetails, activeWorkspace.id);
    }
    recordDeskVisit(moduleId, activeWorkspace.id || null).catch(() => {});
    onNavigate(moduleId);
  };

  const handleDismissRec = (moduleId: string) => {
    if (!activeWorkspace) return;
    dismissSuggestion(activeWorkspace.id, `rec:${moduleId}`);
    setDismissTick((v) => v + 1);
  };

  const featuredModules = rest;
  if (featuredModules.length === 0 && recommended.length === 0) return null;
  return (
    <div className="rounded-card bg-white border border-amber-100 shadow-card flex flex-col overflow-hidden">
      <div className="px-5 py-4 border-b border-temple-100 flex items-center justify-between bg-sanctum-sandal">
        <div>
          <h2 className="text-sm font-bold text-temple-800">{t('surfaces.roleHome.discoverWorkspaceFeatures')}</h2>
          <p className="text-[10px] text-temple-600 mt-0.5">{t('surfaces.roleHome.recommendedForYourInstitutionEveryDesk')}</p>
        </div>
        <button
          onClick={() => onNavigate('desk-directory')}
          className="text-[10px] font-bold text-peacock-700 hover:text-peacock-900 bg-peacock-100/50 hover:bg-peacock-100 px-3 py-1.5 rounded-lg transition-colors cursor-pointer min-h-[44px]"
        >
          All Desks
        </button>
      </div>
      <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {recommended.map((rec) => {
          const mod = MODULE_CATALOG.find((m) => m.id === rec.moduleId);
          if (!mod) return null;
          const Icon = mod.icon;
          return (
            <div
              key={`rec-${rec.moduleId}`}
              className="group p-4 rounded-xl border border-saffron-200 bg-amber-50/60 transition-all flex gap-3 items-start relative"
            >
              <button
                type="button"
                onClick={() => handleDismissRec(rec.moduleId)}
                aria-label={`Dismiss ${mod.name} suggestion`}
                className="absolute top-2 right-2 w-6 h-6 rounded-md flex items-center justify-center text-temple-600 hover:text-temple-600 hover:bg-temple-200/60 transition-all text-sm leading-none"
              >
                ×
              </button>
              <div className="w-10 h-10 rounded-lg bg-white border border-amber-200 shadow-sm flex items-center justify-center shrink-0 text-amber-600">
                <Icon className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0 pr-4">
                <h3 className="text-sm font-bold text-temple-800 truncate mb-0.5">{mod.name}</h3>
                <p className="text-[11px] text-amber-700 font-medium leading-snug mb-1">{rec.reason}</p>
                <p className="text-[11px] text-temple-600 leading-snug mb-2">{getModuleCopy(rec.moduleId, currentLang)}</p>
                <Button
                  onClick={() => handleOpen(rec.moduleId)}
                  className="uppercase tracking-wider px-3"
                >
                  Open
                </Button>
              </div>
            </div>
          );
        })}
        {featuredModules.map((mod) => {
          const Icon = mod.icon;
          return (
            <div
              key={mod.id}
              onClick={() => onNavigate(mod.id)}
              className="group p-4 rounded-xl border border-temple-100 hover:border-peacock-300 bg-temple-50/50 hover:bg-peacock-100/40 transition-all cursor-pointer flex gap-3 items-start"
            >
              <div className="w-10 h-10 rounded-lg bg-white border border-temple-200 shadow-sm flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform group-hover:border-peacock-300 group-hover:text-peacock-700 text-temple-600">
                <Icon className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-bold text-temple-800 group-hover:text-peacock-900 truncate mb-1">
                  {t(mod.id) !== mod.id ? t(mod.id) : mod.name}
                </h3>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-medium text-temple-600 truncate">{mod.domainTitle}</span>
                  {mod.badge && (
                    <Chip tone="peacock" className="shrink-0">{mod.badge}</Chip>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const ActionHub: React.FC<{
  onNavigate: (id: string) => void;
  onOpenQuickPay: () => void;
  onOpenMySpace?: () => void;
}> = ({ onNavigate, onOpenQuickPay, onOpenMySpace }) => {
  const { t } = useLanguage();
  const { checkPermission } = useAuthWorkspace();
  const { memberNoun } = useWorkspaceTaxonomy();

  return (
    <div className="bg-white rounded-card p-5 border border-amber-100 shadow-card">
      <h3 className="font-bold text-xs text-temple-800 uppercase tracking-wide mb-1">{t('surfaces.roleHome.dharmicActionHub')}</h3>
      <p className="text-[10px] text-temple-600 mb-4">{t('surfaces.roleHome.fastWorkflowsAmpPassGeneration')}</p>
      <div className="space-y-2">
        <button
          type="button"
          onClick={onOpenQuickPay}
          className="w-full p-2.5 rounded-lg bg-cta hover:bg-cta-hover text-white font-bold text-[11px] flex items-center justify-between transition-colors shadow-sm cursor-pointer min-h-[44px]"
        >
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4" />
            <span>{t('surfaces.roleHome.logChandaDakshina')}</span>
          </div>
          <ChevronRight className="w-3 h-3" />
        </button>
        {onOpenMySpace && (
          <button
            type="button"
            onClick={onOpenMySpace}
            className="w-full p-2.5 rounded-lg bg-temple-50 hover:bg-temple-100 text-temple-700 font-semibold text-[11px] flex items-center justify-between border border-temple-200 transition-colors cursor-pointer min-h-[44px]"
          >
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-peacock-700" />
              <span>My {memberNoun} Smart Card</span>
            </div>
            <ChevronRight className="w-3 h-3 text-temple-600" />
          </button>
        )}
        {checkPermission(['SUPER_ADMIN', 'MANAGER', 'TRUSTEE']) && (
          <button
            type="button"
            onClick={() => onNavigate('dharmic-assistant')}
            className="w-full p-2.5 rounded-lg bg-saffron-500/10 hover:bg-saffron-500/20 text-saffron-900 font-semibold text-[11px] flex items-center justify-between border border-saffron-500/30 transition-colors cursor-pointer group min-h-[44px]"
          >
            <div className="flex items-center gap-2">
              <span className="font-serif font-bold text-saffron-700 text-sm">ॐ</span>
              <span>{t('surfaces.roleHome.dharmicAiAssistantOnDeviceAi')}</span>
            </div>
            <Sparkles className="w-3.5 h-3.5 text-saffron-600 group-hover:scale-110 transition-transform" />
          </button>
        )}
        {checkPermission(['TRUSTEE', 'ACCOUNTANT', 'MANAGER', 'PUROHIT', 'SUPER_ADMIN']) && (
          <button
            type="button"
            onClick={() => onNavigate('pooja-booking')}
            className="w-full p-2.5 rounded-lg bg-temple-50 hover:bg-temple-100 text-temple-700 font-semibold text-[11px] flex items-center justify-between border border-temple-200 transition-colors cursor-pointer min-h-[44px]"
          >
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-rose-500" />
              <span>{t('surfaces.roleHome.reserveSacredSankalp')}</span>
            </div>
            <ChevronRight className="w-3 h-3 text-temple-600" />
          </button>
        )}
        {checkPermission(['TRUSTEE', 'ACCOUNTANT', 'MANAGER', 'SUPER_ADMIN']) && (
          <button
            type="button"
            onClick={() => onNavigate('universal-csv')}
            className="w-full p-2.5 rounded-lg bg-temple-50 hover:bg-temple-100 text-temple-700 font-semibold text-[11px] flex items-center justify-between border border-temple-200 transition-colors cursor-pointer min-h-[44px]"
          >
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
              <span>Bulk CSV {memberNoun} Ingestion</span>
            </div>
            <ChevronRight className="w-3 h-3 text-temple-600" />
          </button>
        )}
        {checkPermission(['TRUSTEE', 'MANAGER', 'SUPER_ADMIN']) && (
          <button
            type="button"
            onClick={() => onNavigate('whatsapp-broadcaster')}
            className="w-full p-2.5 rounded-lg bg-temple-50 hover:bg-temple-100 text-temple-700 font-semibold text-[11px] flex items-center justify-between border border-temple-200 transition-colors cursor-pointer min-h-[44px]"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-saffron-600" />
              <span>{t('surfaces.roleHome.whatsappSandeshEngine')}</span>
            </div>
            <ChevronRight className="w-3 h-3 text-temple-600" />
          </button>
        )}
      </div>
    </div>
  );
};

export const RecentTreasury: React.FC<{ onNavigate: (id: string) => void }> = ({ onNavigate }) => {
  const { t } = useLanguage();
  const inr = useInr();
  const { activeWorkspace, checkPermission } = useAuthWorkspace();
  const { treasury } = useData();
  void activeWorkspace;
  if (!checkPermission(['TRUSTEE', 'ACCOUNTANT', 'MANAGER', 'SUPER_ADMIN'])) return null;
  return (
    <div className="bg-white rounded-card p-5 border border-amber-100 shadow-card flex-1">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-bold text-xs text-temple-800 uppercase tracking-wide mb-1">{t('surfaces.roleHome.recentTreasury')}</h3>
          <p className="text-[10px] text-temple-600">{t('surfaces.roleHome.doubleEntryAuditVerified')}</p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('treasury-ledger')}
          className="text-[10px] font-bold text-peacock-700 hover:text-peacock-900 flex items-center gap-0.5 bg-peacock-100 px-2 py-1 rounded min-h-[36px]"
        >
          <span>Full</span>
          <ArrowUpRight className="w-3 h-3" />
        </button>
      </div>
      <div className="divide-y divide-temple-100">
        {treasury.slice(0, 5).map((tx, idx) => (
          <div key={`${tx.id}-${idx}`} className="py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-[10px] shrink-0 ${
                  tx.type === 'Income'
                    ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                    : 'bg-rose-50 text-rose-600 border border-rose-100'
                }`}
              >
                {tx.type === 'Income' ? '+' : '-'}
              </div>
              <div className="min-w-0">
                <p className="font-bold text-[11px] text-temple-800 truncate">{tx.category || 'General'}</p>
                <p className="text-[9px] text-temple-600 truncate">{tx.devoteeName || tx.purpose}</p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className={`font-black text-xs ${tx.type === 'Income' ? 'text-emerald-600' : 'text-rose-600'}`}>
                {tx.type === 'Income' ? '+' : '-'} {inr((tx.amount || 0))}
              </p>
              <p className="text-[9px] text-temple-600 font-mono mt-0.5">{tx.date ? new Date(tx.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* PriestHome — today's pujas, check-in, darshan, festivals.           */
/* ------------------------------------------------------------------ */

const statusTone: Record<string, string> = {
  Confirmed: 'bg-amber-50 text-amber-700 border border-amber-200',
  Completed: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  Standby: 'bg-temple-100 text-temple-600 border border-temple-200',
  Cancelled: 'bg-rose-50 text-rose-600 border border-rose-200',
};

/* ------------------------------------------------------------------ */
/* GlanceBandCard — Clean Dashboard D6: the Day Band card anatomy in  */
/* its glance-only form. Trustee (D1) and Accountant (D1) band cards  */
/* navigate; the Priest and Sevadar bands only LOOK — the homes' own  */
/* buttons below keep their jobs — so this card carries no onClick,   */
/* no cursor, no hover state, and adds zero interactive elements.     */
/* Every surface class is one the Day Band already uses (bg-white,    */
/* border-temple-200, temple-600 label, temple-900 figure), so the    */
/* Sandhya remap layer in index.css already covers them all.          */
/* ------------------------------------------------------------------ */

const GlanceBandCard: React.FC<{
  index: number;
  label: string;
  figure: React.ReactNode;
  sub?: string;
}> = ({ index, label, figure, sub }) => (
  <div
    style={{ '--i': index } as React.CSSProperties}
    className="bg-white p-4 rounded-card shadow-card border border-amber-100"
  >
    <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{label}</span>
    <div className="flex items-end justify-between mt-1">
      <span className="text-2xl font-black text-temple-900 tnum">{figure}</span>
    </div>
    {sub != null && <p className="text-[10px] text-temple-600 mt-1 truncate">{sub}</p>}
  </div>
);

/* ------------------------------------------------------------------ */
/* PriestDayBand — Clean Dashboard D6: the Day Band grammar at the    */
/* head of PriestHome, completing the set Trustee (D1) and            */
/* Accountant (D1) opened. Four glance cards over the SAME            */
/* todaysBookings array (and the same nextBooking) the home already   */
/* computes — no second filter, no new data. Counting rule, stated    */
/* for honesty: Cancelled bookings count NOWHERE in this band — a     */
/* cancelled puja is not part of today. Card 1's figure is therefore  */
/* the non-Cancelled total, and its sub-line says how many of those   */
/* stand completed.                                                   */
/* ------------------------------------------------------------------ */

export const PriestDayBand: React.FC<{
  todaysBookings: PoojaBooking[];
  nextBooking?: PoojaBooking;
}> = ({ todaysBookings, nextBooking }) => {
  const { t } = useLanguage();
  const active = todaysBookings.filter((b) => b.status !== 'Cancelled');
  const completedCount = active.filter((b) => b.status === 'Completed').length;
  const standbyCount = active.filter((b) => b.status === 'Standby').length;
  const devoteeCount = new Set(active.map((b) => b.devoteeName)).size;

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 shrink-0 anim-stagger">
      <GlanceBandCard
        index={0}
        label={t('surfaces.roleHome.todaySPujas')}
        figure={<CountUp value={active.length} />}
        sub={t('surfaces.roleHome.completedCount').replace('{count}', String(completedCount))}
      />
      <GlanceBandCard
        index={1}
        label={t('surfaces.roleHome.nextPuja')}
        figure={nextBooking?.timeSlot || '—'}
        sub={nextBooking ? nextBooking.poojaName : t('surfaces.roleHome.allDoneForToday')}
      />
      <GlanceBandCard
        index={2}
        label={t('surfaces.roleHome.standby')}
        figure={<CountUp value={standbyCount} />}
        sub={t('surfaces.roleHome.awaitingConfirmation')}
      />
      <GlanceBandCard
        index={3}
        label={t('surfaces.roleHome.devoteesToday')}
        figure={<CountUp value={devoteeCount} />}
        sub={t('surfaces.roleHome.expectedToday')}
      />
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* SevadarDayBand — Clean Dashboard D6: the same grammar at the head  */
/* of SevadarHome, over the todaysShifts / myShifts values the home   */
/* already computes. Card 1 counts MY shifts; when I have none, its   */
/* sub-line honestly reports the team roster size instead of letting  */
/* a borrowed number wear my name. Card 4 is a word, not a number —   */
/* my own attendance state — and shiftTiming text is shown verbatim,  */
/* never parsed into invented times.                                  */
/* ------------------------------------------------------------------ */

export const SevadarDayBand: React.FC<{
  todaysShifts: SevadarDutyShift[];
  myShifts: SevadarDutyShift[];
}> = ({ todaysShifts, myShifts }) => {
  const { t } = useLanguage();
  const teamCount = new Set(todaysShifts.map((s) => s.sevadarName)).size;
  const presentCount = todaysShifts.filter((s) => s.attended).length;
  const iAmPresent = myShifts.some((s) => s.attended);
  const firstMine = myShifts[0];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 shrink-0 anim-stagger">
      <GlanceBandCard
        index={0}
        label={t('surfaces.roleHome.myShifts')}
        figure={<CountUp value={myShifts.length} />}
        sub={
          firstMine
            ? `${firstMine.role} · ${firstMine.shiftTiming}`
            : t('surfaces.roleHome.onTeamRoster').replace('{count}', String(todaysShifts.length))
        }
      />
      <GlanceBandCard
        index={1}
        label={t('surfaces.roleHome.teamToday')}
        figure={<CountUp value={todaysShifts.length} />}
        sub={t('surfaces.roleHome.sevadarsOnRoster').replace('{count}', String(teamCount))}
      />
      <GlanceBandCard
        index={2}
        label={t('surfaces.roleHome.present')}
        figure={<CountUp value={presentCount} />}
        sub={t('surfaces.roleHome.checkedInSoFar')}
      />
      <GlanceBandCard
        index={3}
        label={t('surfaces.roleHome.myStatus')}
        figure={iAmPresent ? t('surfaces.roleHome.present') : t('surfaces.roleHome.notYet')}
        sub={iAmPresent ? t('surfaces.roleHome.sevaRecorded') : t('surfaces.roleHome.checkInBelow')}
      />
    </div>
  );
};

export const PriestHome: React.FC<{ onNavigate: (id: string) => void }> = ({ onNavigate }) => {
  const { t } = useLanguage();
  const { poojaBookings, updatePoojaStatus } = useData();
  const { showToast } = useToast();
  const today = todayISO();

  const todaysBookings = useMemo(
    () =>
      poojaBookings
        .filter((b) => (b.bookingDate || b.tithiDate || '').slice(0, 10) === today)
        .sort((a, b) => (a.timeSlot || '').localeCompare(b.timeSlot || '')),
    [poojaBookings, today]
  );
  const nextBooking = todaysBookings.find((b) => b.status === 'Confirmed' || b.status === 'Standby');

  const handleCheckIn = (id: string, name: string) => {
    updatePoojaStatus(id, 'Completed');
    showToast(`Puja for ${name} marked complete.`, 'success');
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Clean Dashboard D6: the Priest Day Band opens the surface,
          above the Today's Pujas title — glance only. */}
      <PriestDayBand todaysBookings={todaysBookings} nextBooking={nextBooking} />
      {/* Wave 1: the shared Needs Attention queue (standby bookings and
          pending payments are this home's working queue). */}
      <NeedsAttentionPanel onNavigate={onNavigate} />
      <RoleSectionTitle icon={Flame} title={t('surfaces.roleHome.todaySPujas')} hint={`${todaysBookings.length} booking${todaysBookings.length === 1 ? '' : 's'}`} />

      {nextBooking ? (
        <div className="rounded-xl bg-cta p-5 text-white shadow-lg shadow-saffron-700/20 anim-fade-up">
          <p className="text-[10px] font-black uppercase tracking-widest text-white/80 mb-1">{t('surfaces.roleHome.nextBooking')}</p>
          <p className="text-xl font-black">{nextBooking.poojaName}</p>
          <p className="text-sm text-white/90 mt-1">
            {nextBooking.devoteeName} · {nextBooking.timeSlot || 'Time TBD'}
            {nextBooking.gotra ? ` · ${nextBooking.gotra} gotra` : ''}
          </p>
          <div className="flex flex-wrap gap-2 mt-4">
            <button
              type="button"
              onClick={() => handleCheckIn(nextBooking.id, nextBooking.devoteeName)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-orange-700 text-sm font-black shadow cursor-pointer min-h-[44px] pressable"
            >
              <CheckCircle2 className="w-4 h-4" /> Check in — mark complete
            </button>
            <button
              type="button"
              onClick={() => onNavigate('poojaBooking')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-bold border border-white/30 cursor-pointer min-h-[44px]"
            >
              Open Rituals Hub
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-card bg-white border border-amber-100 p-5 text-center">
          <Flame className="w-8 h-8 text-temple-300 mx-auto mb-2" />
          <p className="text-sm font-bold text-temple-700">{t('surfaces.roleHome.noPujasBookedForToday')}</p>
          <p className="text-[11px] text-temple-600 mt-1">{t('surfaces.roleHome.newSankalpsAppearHereTheMoment')}</p>
          <button
            type="button"
            onClick={() => onNavigate('poojaBooking')}
            className="mt-3 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cta hover:bg-cta-hover text-white text-sm font-bold cursor-pointer min-h-[44px]"
          >
            Open Rituals Hub
          </button>
        </div>
      )}

      {todaysBookings.length > 1 && (
        <div className="rounded-card bg-white border border-amber-100 shadow-card overflow-hidden">
          <div className="divide-y divide-temple-100">
            {todaysBookings.map((b) => (
              <div key={b.id} className="px-4 py-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-temple-900 truncate">{b.poojaName}</p>
                  <p className="text-[11px] text-temple-600 truncate">
                    {b.devoteeName} · {b.timeSlot || 'Time TBD'}
                  </p>
                </div>
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${statusTone[b.status] || statusTone.Standby}`}>
                  {b.status}
                </span>
                {b.status !== 'Completed' && b.status !== 'Cancelled' && (
                  <button
                    type="button"
                    onClick={() => handleCheckIn(b.id, b.devoteeName)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold border border-emerald-200 cursor-pointer min-h-[36px]"
                  >
                    Check in
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <ActionCard
          icon={UserCheck}
          title={t('surfaces.roleHome.darshanGateCheckIn')}
          subtitle={t('surfaces.roleHome.todaySGateDesk')}
          onClick={() => onNavigate('gate-command')}
        />
        <ActionCard
          icon={CalendarDays}
          title={t('surfaces.roleHome.festivalCalendar')}
          subtitle={t('surfaces.roleHome.utsavsMuhuratsGatePasses')}
          onClick={() => onNavigate('utsavPanjika')}
        />
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* AccountantHome — collections, 80G, quick chanda, tally/audit.       */
/* ------------------------------------------------------------------ */

export const AccountantHome: React.FC<{ onNavigate: (id: string) => void; onOpenQuickPay: () => void }> = ({
  onNavigate,
  onOpenQuickPay,
}) => {
  const { t } = useLanguage();
  const { activeWorkspace } = useAuthWorkspace();
  const { treasury, collectionWindows } = useData();
  const { safeTranslate } = useLanguage();
  const today = todayISO();

  const todaysIncome = useMemo(
    () => treasury.filter((tx) => tx.type === 'Income' && !isTxCancelled(tx) && (tx.date || '').slice(0, 10) === today),
    [treasury, today]
  );
  const todaysTotal = todaysIncome.reduce((a, c) => a + (c.amount || 0), 0);

  // This week's collections (last 7 days incl. today) — the "your day"
  // home's week view. Computed from the same loaded treasury window
  // as today's figure; when the window is partial the card says so
  // (the KpiGrid honesty pattern), never presenting a windowed sum
  // as the exact week.
  const weekStartISO = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return todayISO(d);
  }, []);
  const weekIncome = useMemo(
    () =>
      treasury.filter((tx) => {
        const day = (tx.date || '').slice(0, 10);
        return tx.type === 'Income' && day >= weekStartISO && day <= today;
      }),
    [treasury, weekStartISO, today]
  );
  const weekTotal = weekIncome.reduce((a, c) => a + (c.amount || 0), 0);
  const treasuryWindowed = !!(collectionWindows as any)?.treasury?.windowed;

  // Clean Dashboard D1: yesterday's collections (the Today card's
  // sub-line) and today's / yesterday's expenses (the new Expenses
  // Today card) — the same day filter as today's collections, read
  // from the same loaded window, so the windowed pill covers them too.
  const yesterdayISO = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return todayISO(d);
  }, []);
  const collectionsYesterday = useMemo(
    () =>
      treasury
        .filter((tx) => tx.type === 'Income' && (tx.date || '').slice(0, 10) === yesterdayISO)
        .reduce((a, c) => a + (c.amount || 0), 0),
    [treasury, yesterdayISO]
  );
  const todaysExpenses = useMemo(
    () => treasury.filter((tx) => tx.type === 'Expense' && (tx.date || '').slice(0, 10) === today),
    [treasury, today]
  );
  const todaysExpenseTotal = todaysExpenses.reduce((a, c) => a + (c.amount || 0), 0);
  const expensesYesterday = useMemo(
    () =>
      treasury
        .filter((tx) => tx.type === 'Expense' && (tx.date || '').slice(0, 10) === yesterdayISO)
        .reduce((a, c) => a + (c.amount || 0), 0),
    [treasury, yesterdayISO]
  );
  const pending80G = useMemo(
    () => treasury.filter((tx) => is80GPending(tx)),
    [treasury]
  );
  const pending80GTotal = pending80G.reduce((a, c) => a + (c.amount || 0), 0);

  return (
    <div className="flex flex-col gap-4">
      <RoleSectionTitle icon={Wallet} title={t('surfaces.roleHome.todaySBooks')} hint={today} />

      {/* Clean Dashboard D1: the Accountant Day Band — one 4-card grid
          in spec §3.2 order (Collections Today, Expenses Today,
          Collections This Week, 80G Receipts Pending). The week card
          moves in from its full-width row; every figure keeps its
          computation, target and pills and gains the band's tabular
          figures. The today cards carry the windowed-honesty pill
          beside the entries pill, exactly as the week card always did. */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 anim-stagger">
        <div
          onClick={() => onNavigate('treasury-ledger')}
          style={{ '--i': 0 } as React.CSSProperties}
          className="bg-white p-4 rounded-card shadow-card border border-amber-100 cursor-pointer hover:border-emerald-300 transition-colors"
        >
          <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.collectionsToday')}</span>
          <div className="flex items-end justify-between mt-1 gap-2">
            <span className="text-2xl font-black text-temple-900 tnum">
              <CountUp value={todaysTotal} format={(n) => `${activeWorkspace.currencySymbol} ${Math.round(n).toLocaleString('en-IN')}`} />
            </span>
            <span className="flex flex-col items-end gap-1 shrink-0">
              <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.5 rounded">
                {todaysIncome.length} entries
              </span>
              {treasuryWindowed && (
                <span className="text-[10px] text-temple-600 font-bold bg-temple-100 px-1.5 py-0.5 rounded">
                  {safeTranslate('kpi_treasury_partial', 'Loaded window')}
                </span>
              )}
            </span>
          </div>
          <p className="text-[10px] text-temple-600 mt-1">
            {t('surfaces.roleHome.yesterdayAmount').replace('{amount}', `${activeWorkspace.currencySymbol} ${Math.round(collectionsYesterday).toLocaleString('en-IN')}`)}
          </p>
        </div>
        <div
          onClick={() => onNavigate('treasury-ledger')}
          style={{ '--i': 1 } as React.CSSProperties}
          className="bg-white p-4 rounded-card shadow-card border border-amber-100 cursor-pointer hover:border-rose-300 transition-colors"
        >
          <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.expensesToday')}</span>
          <div className="flex items-end justify-between mt-1 gap-2">
            <span className="text-2xl font-black text-temple-900 tnum">
              <CountUp value={todaysExpenseTotal} format={(n) => `${activeWorkspace.currencySymbol} ${Math.round(n).toLocaleString('en-IN')}`} />
            </span>
            <span className="flex flex-col items-end gap-1 shrink-0">
              <span className="text-[10px] text-rose-600 font-bold bg-rose-50 px-1.5 py-0.5 rounded">
                {todaysExpenses.length} entries
              </span>
              {treasuryWindowed && (
                <span className="text-[10px] text-temple-600 font-bold bg-temple-100 px-1.5 py-0.5 rounded">
                  {safeTranslate('kpi_treasury_partial', 'Loaded window')}
                </span>
              )}
            </span>
          </div>
          <p className="text-[10px] text-temple-600 mt-1">
            {t('surfaces.roleHome.yesterdayAmount').replace('{amount}', `${activeWorkspace.currencySymbol} ${Math.round(expensesYesterday).toLocaleString('en-IN')}`)}
          </p>
        </div>
        <div
          onClick={() => onNavigate('treasury-ledger')}
          style={{ '--i': 2 } as React.CSSProperties}
          className="bg-white p-4 rounded-card shadow-card border border-amber-100 cursor-pointer hover:border-emerald-300 transition-colors"
        >
          <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.collectionsThisWeek')}</span>
          <div className="flex flex-wrap items-end justify-between mt-1 gap-x-2 gap-y-1">
            <span className="text-2xl font-black text-temple-900 tnum">
              <CountUp value={weekTotal} format={(n) => `${activeWorkspace.currencySymbol} ${Math.round(n).toLocaleString('en-IN')}`} />
            </span>
            <span className="flex items-center gap-1.5">
              {treasuryWindowed && (
                <span className="text-[10px] text-temple-600 font-bold bg-temple-100 px-1.5 py-0.5 rounded">
                  {safeTranslate('kpi_treasury_partial', 'Loaded window')}
                </span>
              )}
              <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.5 rounded">
                {weekIncome.length} entries · 7 days
              </span>
            </span>
          </div>
        </div>
        <div
          onClick={() => onNavigate('taxReceipts')}
          style={{ '--i': 3 } as React.CSSProperties}
          className="bg-white p-4 rounded-card shadow-card border border-amber-100 cursor-pointer hover:border-amber-300 transition-colors"
        >
          <span className="text-[10px] font-bold text-temple-600 uppercase tracking-widest">{t('surfaces.roleHome.80gReceiptsPending')}</span>
          <div className="flex items-end justify-between mt-1">
            <span className="text-2xl font-black text-temple-900 tnum"><CountUp value={pending80G.length} /></span>
            <span className="text-[10px] text-amber-600 font-bold bg-amber-50 px-1.5 py-0.5 rounded">
              {activeWorkspace.currencySymbol} {Math.round(pending80GTotal).toLocaleString('en-IN')} awaiting
            </span>
          </div>
        </div>
      </div>

      {/* Clean Dashboard D2: the Week Shape — Zone C directly under
          the Day Band (income bars with each day's expense behind). */}
      <WeekShape variant="incomeExpense" />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onOpenQuickPay}
          className="w-full p-4 rounded-xl bg-cta hover:bg-cta-hover text-white font-bold text-sm flex items-center justify-between transition-colors shadow-md shadow-saffron-700/20 cursor-pointer min-h-[56px] pressable"
        >
          <span className="flex items-center gap-2.5">
            <Coins className="w-5 h-5" />
            <span className="text-left">{t('org.people.devoteeGrid.quickChanda')}<span className="block text-[11px] font-medium text-white/80">{t('surfaces.roleHome.logADonationIn2Taps')}</span></span>
          </span>
          <ChevronRight className="w-4 h-4" />
        </button>
        <ActionCard
          icon={Receipt}
          title={t('suites.seva.catalog.taxReceipts.name')}
          subtitle={pending80G.length > 0 ? `${pending80G.length} receipts to issue` : 'All receipts issued'}
          badge={pending80G.length > 0 ? 'Action needed' : undefined}
          badgeTone="amber"
          onClick={() => onNavigate('taxReceipts')}
        />
        <ActionCard
          icon={FileSpreadsheet}
          title={t('surfaces.roleHome.tallyPrimeExport')}
          subtitle={t('surfaces.roleHome.ledgerTallyXml')}
          onClick={() => onNavigate('tally-export')}
        />
        <ActionCard
          icon={Landmark}
          title={t('suites.seva.catalog.treasury.name')}
          subtitle={t('surfaces.roleHome.doubleEntryBooks')}
          onClick={() => onNavigate('treasury-ledger')}
        />
      </div>
      {/* Wave 1: the shared Needs Attention queue (pending payments,
          80G receipts and low stock are this home's working queue). */}
      <NeedsAttentionPanel onNavigate={onNavigate} />
      <LunarClosingCard onOpenTreasury={() => onNavigate('treasury-ledger')} />
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* NeedsAttentionPanel — the shared "Needs your attention" queue       */
/* (Wave 1, Zoho pattern). One computation (lib/needsAttention) for    */
/* every Organisation home: approvals awaiting a decider (Trustee/     */
/* SuperAdmin only, and only when the count is KNOWN — the hook fails  */
/* quiet to null and the item vanishes rather than guessing), standby  */
/* bookings, pending payments, 80G receipts pending, low stock. Each   */
/* row drills into the desk that clears it. "Unreconciled entries" is  */
/* deliberately absent: no reconciled flag exists in the data model    */
/* and auditVerified has no earning path, so the count would be        */
/* fabricated.                                                         */
/* ------------------------------------------------------------------ */

export const NeedsAttentionPanel: React.FC<{ onNavigate: (id: string) => void }> = ({
  onNavigate,
}) => {
  const { t } = useLanguage();
  const { poojaBookings, treasury, inventory_items } = useData();
  const { activeWorkspace, firebaseUser, checkPermission } = useAuthWorkspace();
  const pendingApprovals = usePendingApprovalsCount(activeWorkspace?.id, firebaseUser?.uid);
  const canDecide = checkPermission(['TRUSTEE', 'SuperAdmin']);

  const items = useMemo(
    () =>
      computeAttentionItems({
        pendingApprovals,
        canDecideApprovals: canDecide,
        bookings: poojaBookings,
        treasury,
        inventory: inventory_items,
      }),
    [pendingApprovals, canDecide, poojaBookings, treasury, inventory_items]
  );
  const total = attentionTotal(items);
  const item = (id: string) => items.find((i) => i.id === id);
  const approvals = item('approvals');
  const standby = item('standbyBookings');
  const pendingPay = item('pendingPayments');
  const receipts80g = item('receipts80g');
  const lowStock = item('lowStock');

  return (
    <>
      <RoleSectionTitle
        icon={Bell}
        title={t('surfaces.roleHome.needsYourAttention')}
        hint={total > 0 ? `${total} open` : 'All clear'}
      />
      {total === 0 ? (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-center gap-3">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
          <p className="text-sm font-bold text-emerald-800">{t('surfaces.roleHome.everythingIsSettledNoPendingApprovals')}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {approvals && (
            <button
              type="button"
              onClick={() => onNavigate(approvals.deskId)}
              className="w-full rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-center gap-3 text-left cursor-pointer hover:border-amber-300 transition-colors min-h-[44px]"
            >
              <span className="w-10 h-10 rounded-lg bg-white border border-amber-200 shadow-sm flex items-center justify-center shrink-0">
                <ClipboardList className="w-5 h-5 text-amber-600" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-amber-900">
                  {approvals.count} approval{approvals.count === 1 ? '' : 's'} awaiting your decision
                </span>
                <span className="block text-[11px] text-amber-700 font-medium">
                  Maker–checker queue — review and decide in the Treasury
                </span>
              </span>
              <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-1 rounded shrink-0">
                Decide
              </span>
            </button>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {standby && (
              <ActionCard
                icon={Clock}
                title={t('surfaces.roleHome.standbyBookings')}
                value={standby.count}
                badge="Review"
                badgeTone="amber"
                onClick={() => onNavigate(standby.deskId)}
              />
            )}
            {pendingPay && (
              <ActionCard
                icon={AlertCircle}
                title={t('surfaces.roleHome.paymentsPending')}
                value={pendingPay.count}
                badge="Follow up"
                badgeTone="rose"
                onClick={() => onNavigate(pendingPay.deskId)}
              />
            )}
            {receipts80g && (
              <ActionCard
                icon={Receipt}
                title="80G receipts pending"
                value={receipts80g.count}
                badge="Issue"
                badgeTone="amber"
                onClick={() => onNavigate(receipts80g.deskId)}
              />
            )}
            {lowStock && (
              <ActionCard
                icon={Package}
                title={t('surfaces.needsAttention.lowStock')}
                value={lowStock.count}
                badge={t('surfaces.needsAttention.restock')}
                badgeTone="amber"
                onClick={() => onNavigate(lowStock.deskId)}
              />
            )}
          </div>
        </div>
      )}
    </>
  );
};

/* ------------------------------------------------------------------ */
/* DayAheadCard — Wave 2 (W2.4, Prasadom): tomorrow on the home.       */
/* Booked facts only: tomorrow's confirmed bookings, the standby      */
/* count standing apart, and the annadanam already sponsored for      */
/* tomorrow (the sponsor's own stated count, labelled as such).       */
/* Renders nothing when tomorrow holds nothing — no forecast, ever.   */
/* ------------------------------------------------------------------ */

const DayAheadCard: React.FC = () => {
  const { t } = useLanguage();
  const { poojaBookings, annadanamList } = useData();
  const view = useMemo(
    () => shapeDayAhead(poojaBookings, annadanamList || [], tomorrowISO()),
    [poojaBookings, annadanamList]
  );
  if (dayAheadIsEmpty(view)) return null;
  const dateLabel = new Date(`${view.dateISO}T12:00:00`).toLocaleDateString(appLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return (
    <section className="rounded-card bg-white border border-amber-100 shadow-card p-4">
      <div className="flex items-center gap-2 mb-1">
        <Sunrise className="w-4 h-4 text-amber-600" />
        <h3 className="text-sm font-black text-temple-900">{t('surfaces.wave2.dayAheadTitle')}</h3>
      </div>
      <p className="text-[11px] text-temple-500 mb-3">
        {t('surfaces.wave2.dayAheadFor')} {dateLabel}
      </p>
      {view.bookings.length > 0 && (
        <ul className="space-y-1.5">
          {view.bookings.slice(0, 6).map((b, i) => (
            <li key={i} className="flex items-baseline gap-2 text-sm">
              <span className="text-[11px] font-bold text-amber-700 whitespace-nowrap">{b.timeSlot}</span>
              <span className="font-bold text-temple-900 truncate">{b.poojaName}</span>
              {b.devoteeName && <span className="text-temple-500 text-xs truncate">· {b.devoteeName}</span>}
            </li>
          ))}
          {view.bookings.length > 6 && (
            <li className="text-[11px] text-temple-500">
              +{view.bookings.length - 6} {t('surfaces.wave2.dayAheadMore')}
            </li>
          )}
        </ul>
      )}
      {view.standbyCount > 0 && (
        <p className="mt-2 text-[11px] font-bold text-amber-700">
          {view.standbyCount} {t('surfaces.wave2.dayAheadStandby')}
        </p>
      )}
      {view.meals.length > 0 && (
        <div className="mt-3 pt-3 border-t border-amber-100">
          <p className="text-[10px] font-black uppercase tracking-wider text-temple-500 mb-1.5">
            {t('surfaces.wave2.dayAheadKitchen')}
          </p>
          <ul className="space-y-1">
            {view.meals.map((m, i) => (
              <li key={i} className="text-sm text-temple-800">
                <span className="font-bold">{m.mealType}</span>
                {m.sponsorName && <span className="text-temple-500 text-xs"> · {m.sponsorName}</span>}
                {m.devoteesSponsoredFor > 0 && (
                  <span className="text-temple-500 text-xs">
                    {' '}· {m.devoteesSponsoredFor} {t('surfaces.wave2.dayAheadSponsoredFor')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* TrusteeHome — KPIs, branches, approvals, donor alerts.              */
/* ------------------------------------------------------------------ */

export const TrusteeHome: React.FC<{ onNavigate: (id: string) => void; onOpenQuickPay: () => void }> = ({
  onNavigate,
}) => {
  const { t } = useLanguage();
  const { treasury, poojaBookings, donations, annadanamList } = useData();
  const { activeWorkspace, firebaseUser, checkPermission } = useAuthWorkspace();

  // Maker–checker queue (Blueprint B): approval requests awaiting a
  // decider. Counted live from the same read ApprovalsPanel uses;
  // null = unknown (signed out / demo / read failed) and never
  // renders as a number. Trustee+ only — the queue is theirs to clear.
  const pendingApprovals = usePendingApprovalsCount(
    activeWorkspace?.id,
    firebaseUser?.uid
  );
  const approvalsAwaiting =
    checkPermission(['TRUSTEE', 'SuperAdmin']) && pendingApprovals !== null
      ? pendingApprovals
      : 0;

  const standbyBookings = useMemo(
    () => poojaBookings.filter((b) => b.status === 'Standby'),
    [poojaBookings]
  );
  // (Pending payments + 80G-pending counts moved into the shared
  // NeedsAttentionPanel computation — lib/needsAttention.)

  // Donors whose last gift is 180+ days old — genuine win-back candidates.
  // (donations here are income-side treasury transactions.)
  const lapsedDonors = useMemo(() => {
    const lastByDonor = new Map<string, string>();
    donations.forEach((d) => {
      const key = d.devoteeName || '';
      if (!key) return;
      const prev = lastByDonor.get(key);
      if (!prev || (d.date || '') > prev) lastByDonor.set(key, d.date || '');
    });
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 180);
    const cutoffISO = todayISO(cutoff);
    return [...lastByDonor.entries()]
      .filter(([, date]) => date !== '' && date < cutoffISO)
      .map(([name]) => name)
      .slice(0, 3);
  }, [donations]);

  return (
    <div className="flex flex-col gap-4">
      {/* F2: attention figures below derive from the loaded treasury
          window in large-organisation mode — labelled, never exact-
          presented. Renders nothing when fully synced. */}
      <WindowedNotice collection="treasury" variant="totals" loaded={treasury.length} />
      {/* Clean Dashboard D1: the Day Band opens the Trustee surface;
          KpiGrid remains the DefaultHome body. */}
      <TrusteeDayBand onNavigate={onNavigate} approvalsAwaiting={approvalsAwaiting} standbyCount={standbyBookings.length} />
      {/* Clean Dashboard D2: the Week Shape — Zone C directly under
          the Day Band (7-day collections, hand-rolled SVG). */}
      <WeekShape variant="income" />
      <UtsavReadinessCard onPlan={() => onNavigate('utsav-one')} />
      <BranchComparisonPanel />

      {/* Wave 1: the shared Needs Attention queue (this panel began
          life as this home's inline section; it now serves every
          Organisation home from one computation). */}
      <NeedsAttentionPanel onNavigate={onNavigate} />

      {/* Wave 2 (W2.4): tomorrow, from booked facts. */}
      <DayAheadCard />

      {lapsedDonors.length > 0 && (
        <>
          <RoleSectionTitle icon={Heart} title={t('surfaces.roleHome.donorCare')} hint="Win-back" />
          <div className="rounded-card bg-white border border-amber-100 shadow-card p-4">
            <p className="text-sm font-bold text-temple-800">
              {lapsedDonors.length} donor{lapsedDonors.length === 1 ? '' : 's'} quiet for 6+ months
            </p>
            <p className="text-[11px] text-temple-600 mt-1 truncate">
              {lapsedDonors.join(' · ')}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('donorCare')}
              className="mt-3 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-sm font-bold cursor-pointer min-h-[44px]"
            >
              <Heart className="w-4 h-4" /> Open Donor Care
            </button>
          </div>
        </>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* SevadarHome — my shifts, check-in, assigned tasks.                  */
/* ------------------------------------------------------------------ */

export const SevadarHome: React.FC<{ onNavigate: (id: string) => void }> = ({ onNavigate }) => {
  const { t } = useLanguage();
  const { currentUser } = useAuthWorkspace();
  const { shifts } = useData();
  const today = todayISO();

  const todaysShifts = useMemo(
    () => shifts.filter((s) => (s.date || '').slice(0, 10) === today),
    [shifts, today]
  );
  const myName = (currentUser?.name || '').toLowerCase();
  const myShifts = useMemo(
    () =>
      todaysShifts.filter((s) =>
        myName && s.sevadarName ? s.sevadarName.toLowerCase().includes(myName.split(' ')[0]) : false
      ),
    [todaysShifts, myName]
  );
  const displayShifts = myShifts.length > 0 ? myShifts : todaysShifts;

  return (
    <div className="flex flex-col gap-4">
      {/* Clean Dashboard D6: the Sevadar Day Band opens the surface,
          above the check-in button — glance only. */}
      <SevadarDayBand todaysShifts={todaysShifts} myShifts={myShifts} />
      <RoleSectionTitle icon={ClipboardList} title={t('surfaces.roleHome.mySevaToday')} hint={today} />

      <button
        type="button"
        onClick={() => onNavigate('sevadar-roster')}
        className="w-full p-5 rounded-xl bg-cta hover:bg-cta-hover text-white font-bold text-sm flex items-center justify-between transition-colors shadow-lg shadow-saffron-700/20 cursor-pointer min-h-[64px] pressable anim-fade-up"
      >
        <span className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center">
            <UserCheck className="w-6 h-6" />
          </span>
          <span className="text-left">
            Check in for seva
            <span className="block text-[11px] font-medium text-white/75">{t('surfaces.roleHome.markYourAttendanceInTheRoster')}</span>
          </span>
        </span>
        <ChevronRight className="w-5 h-5" />
      </button>

      {displayShifts.length === 0 ? (
        <div className="rounded-card bg-white border border-amber-100 p-5 text-center">
          <ClipboardList className="w-8 h-8 text-temple-300 mx-auto mb-2" />
          <p className="text-sm font-bold text-temple-700">{t('surfaces.roleHome.noShiftsAssignedForToday')}</p>
          <p className="text-[11px] text-temple-600 mt-1">{t('surfaces.roleHome.restWellSevaSchedulesAppearHere')}</p>
        </div>
      ) : (
        <div className="rounded-card bg-white border border-amber-100 shadow-card overflow-hidden">
          <div className="px-4 py-3 border-b border-temple-100 bg-temple-50/50">
            <p className="text-[10px] font-black uppercase tracking-widest text-temple-600">
              {myShifts.length > 0 ? 'Your shifts' : "Today's roster"} · {displayShifts.length}
            </p>
          </div>
          <div className="divide-y divide-temple-100">
            {displayShifts.map((s) => (
              <div key={s.id} className="px-4 py-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-temple-900 truncate">{s.role}</p>
                  <p className="text-[11px] text-temple-600 truncate">
                    {s.sevadarName} · {s.shiftTiming}
                  </p>
                </div>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                    s.attended
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
                >
                  {s.attended ? 'Present' : 'Scheduled'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <ActionCard
          icon={Users}
          title={t('surfaces.roleHome.sevadarRoster')}
          subtitle={t('surfaces.roleHome.fullScheduleAttendance')}
          onClick={() => onNavigate('sevadar-roster')}
        />
        <ActionCard
          icon={ShieldCheck}
          title={t('surfaces.roleHome.crisisCommand')}
          subtitle={t('surfaces.roleHome.sosIncidentDesk')}
          onClick={() => onNavigate('crisis-command')}
        />
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* DefaultHome — the full dashboard body (roles without a custom home) */
/* ------------------------------------------------------------------ */

export const DefaultHome: React.FC<{
  onNavigate: (id: string) => void;
  onOpenQuickPay: () => void;
  onOpenMySpace?: () => void;
}> = ({ onNavigate, onOpenQuickPay, onOpenMySpace }) => (
  <>
    <KpiGrid onNavigate={onNavigate} />
    <BranchComparisonPanel />
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <section className="lg:col-span-2 flex flex-col gap-6">
        <DiscoverGrid onNavigate={onNavigate} />
      </section>
      <section className="flex flex-col gap-6">
        <ActionHub onNavigate={onNavigate} onOpenQuickPay={onOpenQuickPay} onOpenMySpace={onOpenMySpace} />
        <RecentTreasury onNavigate={onNavigate} />
      </section>
    </div>
  </>
);

/* ------------------------------------------------------------------ */
/* DevoteeHome — the devotee-context org dashboard (F3, Test #3       */
/* findings #22/#24; OWNER DECISION 2026-11-28: "Devotee sees only a  */
/* limited view, not the full treasury"). A devotee-context session   */
/* never sees Net Treasury or any org money total here — only their    */
/* own relationship with the org (their portal: giving, bookings,      */
/* membership, events). Trustee/staff homes are unchanged.             */
/* ------------------------------------------------------------------ */

export const DevoteeHome: React.FC<{ onNavigate: (id: string) => void }> = ({ onNavigate }) => {
  const { safeTranslate } = useLanguage();
  const { activeWorkspace } = useAuthWorkspace();
  const orgName = activeWorkspace?.name || 'this organisation';
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <section className="lg:col-span-2 flex flex-col gap-6">
        <div className="bg-white rounded-card p-5 border border-amber-100 shadow-card">
          <h3 className="font-bold text-sm text-temple-900">
            {safeTranslate('devotee_home_title', 'Your member view', 'আপনার সদস্য দৃশ্য', 'आपका सदस्य दृश्य')}
          </h3>
          <p className="text-xs text-temple-600 leading-relaxed mt-1.5">
            {safeTranslate(
              'devotee_home_body',
              `You are a member of ${orgName}. Your own giving, bookings, passes and membership live in your personal portal. The organisation's treasury and staff desks are cared for by its trustees and team — they are not part of the member view.`,
              `আপনি ${orgName}-এর একজন সদস্য। আপনার নিজের দান, বুকিং, পাস ও সদস্যতা আপনার ব্যক্তিগত পোর্টালে থাকে। সংগঠনের কোষাগার ও কর্মীদের ডেস্ক এর ট্রাস্টি ও দল দেখাশোনা করেন — সেগুলো সদস্য দৃশ্যের অংশ নয়।`,
              `आप ${orgName} के सदस्य हैं। आपका अपना दान, बुकिंग, पास व सदस्यता आपके व्यक्तिगत पोर्टल में है। संगठन का कोषागार व स्टाफ़ डेस्क इसके ट्रस्टी व दल संभालते हैं — वे सदस्य दृश्य का हिस्सा नहीं हैं।`
            )}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('devotee-portal')}
            className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-xl bg-cta hover:bg-cta-hover text-white text-xs font-bold transition-colors cursor-pointer"
          >
            {safeTranslate('devotee_home_open_portal', 'Open my personal portal', 'আমার ব্যক্তিগত পোর্টাল খুলুন', 'मेरा व्यक्तिगत पोर्टल खोलें')}
          </button>
        </div>
        <DiscoverGrid onNavigate={onNavigate} />
      </section>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* RoleHomeSwitch — picks the work surface; sacred header stays above. */
/* ------------------------------------------------------------------ */

export const RoleHomeSwitch: React.FC<{
  onNavigate: (id: string) => void;
  onOpenQuickPay: () => void;
  onOpenMySpace?: () => void;
}> = ({ onNavigate, onOpenQuickPay, onOpenMySpace }) => {
  // F3 (#22/#24): the switch used to read currentRole — the GLOBAL
  // role — while the AppContent guard and every checkPermission gate
  // inside these homes read effectiveRole, the PER-ORG role. Two
  // sources meant the home a session landed on could disagree with
  // the gates inside it ("figures differ by session/role without
  // explanation"). The switch now reads the same effectiveRole as
  // everything else, and a Devotee effective role gets the limited
  // member home above — so no path (deep link, role preview, a
  // resolution race) can put org money totals in front of a
  // devotee-context session. AppContent's portal-forcing guard for
  // resolved Devotees is unchanged and still fires first in the
  // normal flow.
  const { effectiveRole } = useAuthWorkspace();
  const role = normalizeRole(effectiveRole);

  switch (role) {
    case 'Priest':
      return <PriestHome onNavigate={onNavigate} />;
    case 'Accountant':
      return <AccountantHome onNavigate={onNavigate} onOpenQuickPay={onOpenQuickPay} />;
    case 'Trustee':
    case 'SuperAdmin':
      return <TrusteeHome onNavigate={onNavigate} onOpenQuickPay={onOpenQuickPay} />;
    case 'Sevadar':
      return <SevadarHome onNavigate={onNavigate} />;
    case 'Devotee':
      return <DevoteeHome onNavigate={onNavigate} />;
    default:
      // CSO and any future role fall back to the full dashboard.
      return <DefaultHome onNavigate={onNavigate} onOpenQuickPay={onOpenQuickPay} onOpenMySpace={onOpenMySpace} />;
  }
};
