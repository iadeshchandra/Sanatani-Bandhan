import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Money } from '../common/Money';
import { todayLocalYmd } from '../../lib/localDate';
import {
  KeyRound,
  ShieldCheck,
  Lock,
  Unlock,
  Coins,
  Receipt,
  FileCheck,
  Printer,
  CheckCircle2,
  AlertTriangle,
  History,
  Calendar,
  Clock,
  Video,
  UserCheck,
  Scale,
  Sparkles,
  ArrowRight,
  ChevronRight,
  Copy,
  Plus,
  Minus,
  Eye,
  EyeOff,
  Flame,
  Building,
  DollarSign,
  Award,
  Layers,
  HelpCircle,
  X,
  Fingerprint,
  Scan
} from 'lucide-react';
import { useAuthWorkspace } from '../../context/AuthWorkspaceContext';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { useQuickGuide } from '../../context/QuickGuideContext';
import { useBiometricAuth } from '../../hooks/useBiometricAuth';
import { numberToWords } from '../../utils/pdfGenerator';
import { DataExportButton } from '../common/DataExportButton';
import { compareDenominationCounts, checkerPostingGate } from './hundiChecker';
import { DevoteeMember } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import { confirmDialog } from '../../components/common/ui/ConfirmDialog';

// ============================================================================
// TYPES & CONSTANTS
// ============================================================================

export type CountingStep = 'LOCKED' | 'COUNTING_IN_PROGRESS' | 'REVIEW_AND_VERIFY' | 'POSTED_TO_TREASURY';

export interface NoteDenomination {
  value: number;
  label: string;
  color: string;
  textColor: string;
  borderColor: string;
  bgLight: string;
  isCoin?: boolean;
}

export const INR_DENOMINATIONS: NoteDenomination[] = [
  { value: 500, label: '₹500 Note', color: 'bg-stone-700', textColor: 'text-stone-100', borderColor: 'border-stone-500', bgLight: 'bg-stone-500/10' },
  { value: 200, label: '₹200 Note', color: 'bg-amber-600', textColor: 'text-amber-100', borderColor: 'border-amber-500', bgLight: 'bg-amber-50' },
  { value: 100, label: '₹100 Note', color: 'bg-peacock-700', textColor: 'text-peacock-100', borderColor: 'border-peacock-500', bgLight: 'bg-peacock-500/10' },
  { value: 50, label: '₹50 Note', color: 'bg-brass-500', textColor: 'text-white', borderColor: 'border-brass-400', bgLight: 'bg-brass-100/10' },
  { value: 20, label: '₹20 Note', color: 'bg-yellow-700', textColor: 'text-yellow-100', borderColor: 'border-yellow-500', bgLight: 'bg-yellow-500/10' },
  { value: 10, label: '₹10 Note', color: 'bg-yellow-800', textColor: 'text-yellow-100', borderColor: 'border-yellow-600', bgLight: 'bg-yellow-500/10' },
  { value: 20, label: '₹20 Coin', color: 'bg-amber-500/20', textColor: 'text-amber-700', borderColor: 'border-amber-400/40', bgLight: 'bg-white/60', isCoin: true },
  { value: 10, label: '₹10 Coin', color: 'bg-amber-500/20', textColor: 'text-amber-700', borderColor: 'border-amber-400/40', bgLight: 'bg-white/60', isCoin: true },
  { value: 5, label: '₹5 Coin', color: 'bg-stone-600/30', textColor: 'text-temple-600', borderColor: 'border-stone-500/40', bgLight: 'bg-white/60', isCoin: true },
  { value: 2, label: '₹2 Coin', color: 'bg-stone-600/30', textColor: 'text-temple-600', borderColor: 'border-stone-500/40', bgLight: 'bg-white/60', isCoin: true },
  { value: 1, label: '₹1 Coin', color: 'bg-stone-600/30', textColor: 'text-temple-600', borderColor: 'border-stone-500/40', bgLight: 'bg-white/60', isCoin: true },
];

export interface ForeignCurrencyEntry {
  currency: string;
  name: string;
  rate: number;
  quantity: number;
}

export interface BullionEntry {
  type: 'GOLD_24K' | 'GOLD_22K' | 'SILVER';
  label: string;
  grams: number;
  ratePerGram: number;
  itemDescription: string;
  pouchSealNo: string;
}

export interface HundiSessionRecord {
  id: string;
  sessionCode: string;
  date: string;
  timestamp: string;
  hundiBoxId: string;
  hundiBoxName: string;
  leadSealNo: string;
  cctvRoom: string;
  custodian1: { name: string; role: string };
  custodian2: { name: string; role: string };
  denominations: Record<string, number>;
  totalCashINR: number;
  totalCoinsINR: number;
  foreignCurrencies: ForeignCurrencyEntry[];
  totalForeignINR: number;
  bullion: BullionEntry[];
  totalBullionGrams: number;
  grandTotalINR: number;
  treasuryTxId?: string;
  auditNotes?: string;
  status: 'POSTED_TO_TREASURY';
}

const HUNDI_BOXES = [
  { id: 'HUNDI-01', name: 'Main Sanctum Golak #1 (Garbhagriha - Shri Ram Darbar)', location: 'Inner Sanctum', lastCleared: '7 days ago' },
  { id: 'HUNDI-02', name: 'Parikrama Hundi #2 (Hanuman Mandapam)', location: 'Outer Circumambulation', lastCleared: '14 days ago' },
  { id: 'HUNDI-03', name: 'Navagraha Temple Hundi #3', location: 'Navagraha Sthalam', lastCleared: '21 days ago' },
  { id: 'HUNDI-04', name: 'Annadanam Hall Golak #4', location: 'Prasadam Dining Complex', lastCleared: '3 days ago' },
  { id: 'HUNDI-05', name: 'Festival Mahotsav Special Hundi #5', location: 'Utsav Pandal', lastCleared: '30 days ago' },
];

// Real workspaces get neutral structural box slots (the desk's flow
// requires a selected box) — never the demo temple's named boxes.
const GENERIC_HUNDI_BOXES = [
  { id: 'HUNDI-01', name: 'Hundi Box 1', location: '—', lastCleared: '—' },
  { id: 'HUNDI-02', name: 'Hundi Box 2', location: '—', lastCleared: '—' },
  { id: 'HUNDI-03', name: 'Hundi Box 3', location: '—', lastCleared: '—' },
  { id: 'HUNDI-04', name: 'Hundi Box 4', location: '—', lastCleared: '—' },
  { id: 'HUNDI-05', name: 'Hundi Box 5', location: '—', lastCleared: '—' },
];

const PRESET_TRUSTEES = [
  // SECURITY: demo seeds only — real custodian PINs are issued per-trustee and
  // never hardcoded. These values are inert placeholders.
  { name: 'Shri Rameshwar Sharma', role: 'Chief Managing Trustee', defaultPin: '••••' },
  { name: 'Dr. Sunita Varma', role: 'Audit & Accounts Trustee', defaultPin: '••••' },
  { name: 'Acharya Vidyadhar Shastri', role: 'Head Purohit & Trustee', defaultPin: '••••' },
  { name: 'Pandit Radhakant Dixit', role: 'Honorary Treasurer', defaultPin: '••••' },
];

const STORAGE_KEY = 'sanatani_hundi_sessions';

export const HundiCountingAuditDesk: React.FC = () => {
  const { t } = useLanguage();
  const { activeWorkspace, currentUser, currentRole } = useAuthWorkspace();
  const { addTreasuryTransaction, devotees } = useData();
  const { showToast } = useToast();
  const { openGuide } = useQuickGuide();
  const { promptBiometric, BiometricPromptModal } = useBiometricAuth();

  // Owner decision 2026-10-23: this desk's demo seeds (the fake
  // ₹372,910 past session, the preset trustees, the named demo boxes)
  // belong to DEMO_ workspaces ONLY — the same gating the Cash Custody
  // suite uses. A real mandir must never see invented money history or
  // invented custodians presented as its own records.
  const isDemoWorkspace = !!activeWorkspace?.id?.startsWith('DEMO_');
  const visibleBoxes = isDemoWorkspace ? HUNDI_BOXES : GENERIC_HUNDI_BOXES;
  const visibleTrustees = isDemoWorkspace ? PRESET_TRUSTEES : [];

  // Navigation View: 'COUNTING' | 'HISTORY'
  const [activeView, setActiveView] = useState<'COUNTING' | 'HISTORY'>('COUNTING');

  // Step State
  const [currentStep, setCurrentStep] = useState<CountingStep>('LOCKED');

  // Step 1: Vault Setup & Dual-Custody State
  const [selectedHundiId, setSelectedHundiId] = useState<string>('HUNDI-01');
  // AUDIT BATCH 7: the lead seal serial is the number stamped on the
  // PHYSICAL seal, typed in by the counters. It used to be randomly
  // pre-generated here (and re-rollable via a dice button), which put
  // an invented number on a signed custody attestation. It now starts
  // empty and posting refuses until the real serial is entered.
  const [leadSealNo, setLeadSealNo] = useState<string>('');
  const [isSealIntact, setIsSealIntact] = useState<boolean>(true);
  const [cctvRoom, setCctvRoom] = useState<string>('CCTV-VAULT-04 (High-Def Dual Cam)');

  // Keyholder 1 (Primary)
  const [key1Name, setKey1Name] = useState<string>(currentUser?.name || 'Chief Accountant / Custodian 1');
  const [key1Role, setKey1Role] = useState<string>(currentRole || 'ACCOUNTANT');
  const [key1Pin, setKey1Pin] = useState<string>('');
  const [isKey1Unlocked, setIsKey1Unlocked] = useState<boolean>(false);
  const [showKey1Pin, setShowKey1Pin] = useState<boolean>(false);

  // Keyholder 2 (Secondary / Witness)
  const [key2Name, setKey2Name] = useState<string>(isDemoWorkspace ? PRESET_TRUSTEES[0].name : '');
  const [key2Role, setKey2Role] = useState<string>(isDemoWorkspace ? PRESET_TRUSTEES[0].role : 'TRUSTEE');
  const [key2Pin, setKey2Pin] = useState<string>('');
  const [isKey2Unlocked, setIsKey2Unlocked] = useState<boolean>(false);
  const [showKey2Pin, setShowKey2Pin] = useState<boolean>(false);

  // Step 2: Denomination Counters (key = denomination string e.g. "500", "20_COIN")
  const [denominations, setDenominations] = useState<Record<string, number>>({
    '500': 0,
    '200': 0,
    '100': 0,
    '50': 0,
    '20': 0,
    '10': 0,
    '20_COIN': 0,
    '10_COIN': 0,
    '5_COIN': 0,
    '2_COIN': 0,
    '1_COIN': 0,
  });

  // Foreign Currency State
  const [foreignCurrencies, setForeignCurrencies] = useState<ForeignCurrencyEntry[]>([
    { currency: 'USD', name: 'US Dollars ($)', rate: 86.5, quantity: 0 },
    { currency: 'GBP', name: 'British Pounds (£)', rate: 108.2, quantity: 0 },
    { currency: 'EUR', name: 'Euros (€)', rate: 93.4, quantity: 0 },
    { currency: 'AED', name: 'UAE Dirhams (AED)', rate: 23.5, quantity: 0 },
    { currency: 'CAD', name: 'Canadian Dollars ($)', rate: 63.1, quantity: 0 },
  ]);

  // Bullion State
  const [bullion, setBullion] = useState<BullionEntry[]>([
    { type: 'GOLD_24K', label: '24K Pure Gold (Swarna)', grams: 0, ratePerGram: 7250, itemDescription: '', pouchSealNo: 'POUCH-GLD-01' },
    { type: 'GOLD_22K', label: '22K Gold Ornaments', grams: 0, ratePerGram: 6650, itemDescription: '', pouchSealNo: 'POUCH-GLD-02' },
    { type: 'SILVER', label: 'Silver / Chandi Patra & Coins', grams: 0, ratePerGram: 92, itemDescription: '', pouchSealNo: 'POUCH-SLV-01' },
  ]);

  // Step 3 & 4: Audit Notes & Treasury Handoff
  const [auditNotes, setAuditNotes] = useState<string>(
    'All lead seals inspected under active CCTV surveillance before opening. No physical seal tampering observed. Bundle count reconciled.'
  );

  // Maker-checker: Custodian 2 independently re-enters the denomination
  // counts in the Review step (pure comparison in ./hundiChecker.ts).
  // Posting is gated — an exact mix match, or a mismatch documented by
  // a signed-length note in the audit notes (the seal-tamper pattern).
  const [checkerDenominations, setCheckerDenominations] = useState<Record<string, number>>({
    '500': 0, '200': 0, '100': 0, '50': 0, '20': 0, '10': 0,
    '20_COIN': 0, '10_COIN': 0, '5_COIN': 0, '2_COIN': 0, '1_COIN': 0,
  });
  const denomValues = useMemo(() => {
    const m: Record<string, number> = {};
    INR_DENOMINATIONS.forEach((d) => {
      m[d.isCoin ? `${d.value}_COIN` : `${d.value}`] = d.value;
    });
    return m;
  }, []);
  const checkerComparison = useMemo(
    () => compareDenominationCounts(denominations, checkerDenominations, denomValues),
    [denominations, checkerDenominations, denomValues]
  );
  // Dedicated resolution note for a checker mismatch — deliberately NOT
  // the general audit notes (those ship pre-filled with the standard
  // attestation text, which would silently satisfy a note-length gate).
  const [checkerNote, setCheckerNote] = useState<string>('');
  const [isPostingTreasury, setIsPostingTreasury] = useState<boolean>(false);
  const [postedSession, setPostedSession] = useState<HundiSessionRecord | null>(null);

  // Past Sessions History
  const [pastSessions, setPastSessions] = useState<HundiSessionRecord[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        // The known demo seed (id 'hundi-sess-prev-1') is filtered out
        // for real workspaces even when an older build already wrote
        // it into this device's storage.
        return isDemoWorkspace
          ? parsed
          : parsed.filter((s: HundiSessionRecord) => s.id !== 'hundi-sess-prev-1');
      }
    } catch (e) {}

    // Seed realistic sample past sessions — DEMO_ workspaces only
    // (owner decision 2026-10-23). A real workspace's history starts
    // empty; invented money history is never presented as real.
    if (!isDemoWorkspace) return [];
    return [
      {
        id: 'hundi-sess-prev-1',
        sessionCode: 'HUNDI-2026-0918-01',
        date: '2026-09-18',
        timestamp: '11:30 AM',
        hundiBoxId: 'HUNDI-01',
        hundiBoxName: 'Main Sanctum Golak #1 (Garbhagriha - Shri Ram Darbar)',
        leadSealNo: 'SL-884910',
        cctvRoom: 'CCTV-VAULT-04',
        custodian1: { name: 'Shri Anand Sharma', role: 'Head Accountant' },
        custodian2: { name: 'Shri Rameshwar Sharma', role: 'Chief Managing Trustee' },
        denominations: { '500': 340, '200': 420, '100': 910, '50': 320, '20': 150, '10': 200, '20_COIN': 45, '10_COIN': 120, '5_COIN': 350, '2_COIN': 400, '1_COIN': 500 },
        totalCashINR: 364500,
        totalCoinsINR: 4950,
        foreignCurrencies: [{ currency: 'USD', name: 'US Dollars ($)', rate: 86.5, quantity: 40 }],
        totalForeignINR: 3460,
        bullion: [{ type: 'GOLD_24K', label: '24K Pure Gold', grams: 12.5, ratePerGram: 7250, itemDescription: '2 Gold Coins', pouchSealNo: 'P-9921' }],
        totalBullionGrams: 12.5,
        grandTotalINR: 372910,
        treasuryTxId: 'tx-hundi-0918',
        status: 'POSTED_TO_TREASURY',
      },
    ];
  });

  // Persist sessions
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pastSessions));
    } catch (e) {}
  }, [pastSessions]);

  // Selected Hundi Metadata
  const currentHundiBox = useMemo(() => {
    return visibleBoxes.find((b) => b.id === selectedHundiId) || visibleBoxes[0];
  }, [selectedHundiId, visibleBoxes]);

  // ============================================================================
  // MATHEMATICAL CALCULATIONS (DENOMINATIONS, COINS, FOREIGN, BULLION, TOTALS)
  // ============================================================================

  const { totalCashNotesINR, totalCoinsINR, totalINRSubtotal } = useMemo(() => {
    let notesSum = 0;
    let coinsSum = 0;

    INR_DENOMINATIONS.forEach((d) => {
      const denomKey = d.isCoin ? `${d.value}_COIN` : `${d.value}`;
      const qty = denominations[denomKey] || 0;
      const value = qty * d.value;

      if (d.isCoin) {
        coinsSum += value;
      } else {
        notesSum += value;
      }
    });

    return {
      totalCashNotesINR: notesSum,
      totalCoinsINR: coinsSum,
      totalINRSubtotal: notesSum + coinsSum,
    };
  }, [denominations]);

  const totalForeignINR = useMemo(() => {
    return foreignCurrencies.reduce((sum, item) => sum + item.quantity * item.rate, 0);
  }, [foreignCurrencies]);

  const totalBullionGrams = useMemo(() => {
    return bullion.reduce((sum, item) => sum + (Number(item.grams) || 0), 0);
  }, [bullion]);

  const totalBullionINR = useMemo(() => {
    return bullion.reduce((sum, item) => sum + (Number(item.grams) || 0) * item.ratePerGram, 0);
  }, [bullion]);

  const grandTotalINR = useMemo(() => {
    return totalINRSubtotal + totalForeignINR;
  }, [totalINRSubtotal, totalForeignINR]);

  const grandTotalWords = useMemo(() => {
    return numberToWords(grandTotalINR);
  }, [grandTotalINR]);

  // Reconciliation sanity check: flag when the current count deviates >=50%
  // from the trailing average of past sessions for the same hundi box.
  const trailingVariance = useMemo(() => {
    const sameBox = (pastSessions || []).filter(
      (s) => s.hundiBoxId === selectedHundiId && Number.isFinite(Number(s.grandTotalINR)) && Number(s.grandTotalINR) > 0
    );
    if (sameBox.length < 2 || grandTotalINR <= 0) return null;
    const avg = sameBox.reduce((a, s) => a + Number(s.grandTotalINR), 0) / sameBox.length;
    if (avg <= 0) return null;
    const devPct = ((grandTotalINR - avg) / avg) * 100;
    return Math.abs(devPct) >= 50 ? { avg, devPct, sessions: sameBox.length } : null;
  }, [pastSessions, selectedHundiId, grandTotalINR]);

  // ============================================================================
  // DUAL-CUSTODY AUTHENTICATION HANDLERS
  // ============================================================================

  const handleVerifyKey1 = () => {
    if (!key1Pin || key1Pin.length < 4) {
      showToast(t('org.finance.hundiAudit.pleaseEnterAValid4digitSecurityPinForCus'), 'error');
      return;
    }
    // No per-trustee PIN store exists yet (the real check waits on the
    // owner-held PIN-verification API): any 4-digit entry is taken as
    // the custodian's ATTESTATION, never a verification — and the UI
    // labels it exactly that way (owner decision 2026-10-23).
    setIsKey1Unlocked(true);
    showToast(`Custodian 1 (${key1Name}) PIN entered — attested, not verified.`, 'success');
  };

  const handleBiometricKey1 = async () => {
    const verified = await promptBiometric('Hundi Keyholder 1 Unlock');
    if (verified) {
      setIsKey1Unlocked(true);
      showToast(`Keyholder 1 (${key1Name}) Biometrically Authenticated via FaceID/TouchID!`, 'success');
    }
  };

  const handleVerifyKey2 = () => {
    if (!key2Pin || key2Pin.length < 4) {
      showToast(t('org.finance.hundiAudit.pleaseEnterAValid4digitSecurityPinForCus2'), 'error');
      return;
    }
    setIsKey2Unlocked(true);
    showToast(`Custodian 2 (${key2Name}) PIN entered — attested, not verified.`, 'success');
  };

  const handleBiometricKey2 = async () => {
    const verified = await promptBiometric('Hundi Keyholder 2 Unlock');
    if (verified) {
      setIsKey2Unlocked(true);
      showToast(`Keyholder 2 (${key2Name}) Biometrically Authenticated via FaceID/TouchID!`, 'success');
    }
  };

  const handleBreakSealAndUnlock = () => {
    if (!isKey1Unlocked || !isKey2Unlocked) {
      showToast(t('org.finance.hundiAudit.bothCustodianKeysMustBeAuthenticatedToBr'), 'error');
      return;
    }
    // Dual custody is meaningless if the same person holds both keys
    if (key1Name.trim().toLowerCase() === key2Name.trim().toLowerCase()) {
      showToast(
        t('org.finance.hundiAudit.dualCustodyRequiresTwoDistinctCustodians'),
        'error',
        'Custody Violation'
      );
      return;
    }
    setCurrentStep('COUNTING_IN_PROGRESS');
    showToast(`Hundi Vault Seal #${leadSealNo} successfully broken. Counting session active.`, 'success');
  };

  // Helper to adjust note quantity
  const handleUpdateQty = (key: string, delta: number) => {
    setDenominations((prev) => {
      const current = prev[key] || 0;
      const next = Math.max(0, current + delta);
      return { ...prev, [key]: next };
    });
  };

  const handleSetExactQty = (key: string, value: string) => {
    const parsed = parseInt(value, 10);
    // Cap at 999,999 pieces per denomination to catch fat-finger data-entry errors
    const next = isNaN(parsed) ? 0 : Math.min(999999, Math.max(0, parsed));
    setDenominations((prev) => ({ ...prev, [key]: next }));
  };

  // ============================================================================
  // STEP 3 & 4: CO-SIGN & POST TO TREASURY HANDOFF
  // ============================================================================

  const handlePostToTreasury = () => {
    if (grandTotalINR <= 0) {
      showToast(t('org.finance.hundiAudit.totalCountIs0PleaseEnterCountedDenominat'), 'error');
      return;
    }

    // Validate foreign currency entries: positive rates, non-negative integer quantities
    for (const f of foreignCurrencies) {
      if (!Number.isInteger(f.quantity) || f.quantity < 0) {
        showToast(`Invalid quantity for ${f.currency} — must be a whole number ≥ 0`, 'error', 'Forex Entry');
        return;
      }
      if (f.quantity > 0 && (!Number.isFinite(f.rate) || f.rate <= 0)) {
        showToast(`Invalid exchange rate for ${f.currency} — must be a positive number`, 'error', 'Forex Rate');
        return;
      }
    }

    // Validate bullion entries: non-negative grams, positive rate when grams entered
    for (const b of bullion) {
      const grams = Number(b.grams) || 0;
      if (grams < 0 || !Number.isFinite(grams)) {
        showToast(`Invalid gram weight for ${b.label} — must be ≥ 0`, 'error', 'Bullion Entry');
        return;
      }
      if (grams > 0 && (!Number.isFinite(b.ratePerGram) || b.ratePerGram <= 0)) {
        showToast(`Invalid rate for ${b.label} — must be a positive ₹/gram`, 'error', 'Bullion Rate');
        return;
      }
    }

    // AUDIT BATCH 7: the physical lead seal's own serial must be typed
    // in before posting — the attestation below prints it as the seal
    // that was on the box, so an empty (or invented) serial may never
    // reach it.
    if (leadSealNo.trim().length < 3) {
      showToast(
        'Enter the serial stamped on the physical lead seal before posting — it is typed from the seal itself, never generated.',
        'error',
        'Seal Serial Required'
      );
      return;
    }

    // Compromised seal must be documented before the session can be posted
    if (!isSealIntact && auditNotes.trim().length < 20) {
      showToast(
        t('surfaces.hundi.leadSealWasReportedCompromisedDocument'),
        'error',
        'Seal Tamper'
      );
      return;
    }

    // Maker-checker gate: Custodian 2's independent recount must match
    // the maker's denomination mix, or the mismatch must be resolved
    // and documented in the audit notes (min 20 characters).
    const gate = checkerPostingGate(checkerComparison, checkerNote);
    if (!gate.allowed) {
      // The gate's two block reasons are, by construction, exactly
      // "checker has not counted" vs "mismatch unresolved" — keyed off
      // checkerStarted here so the message needs no union narrowing.
      showToast(
        !checkerComparison.checkerStarted
          ? 'Maker-checker: Custodian 2 must independently re-enter the denomination counts in the Review step before posting.'
          : 'Checker recount does not match the maker count — resolve the discrepancy and document the resolution in the checker note (min 20 characters) before posting.',
        'error',
        'Maker-Checker'
      );
      return;
    }

    setIsPostingTreasury(true);

    try {
      const sessionCode = `HUNDI-${Date.now().toString().slice(-6)}`;
      const nowStr = new Date().toISOString().slice(0, 10);
      const timeStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

      // Call addTreasuryTransaction into Treasury Ledger
      const success = addTreasuryTransaction({
        workspaceId: activeWorkspace?.id || 'ws-mandir',
        date: nowStr,
        type: 'Income',
        category: 'HUNDI_COLLECTION',
        amount: grandTotalINR,
        paymentMode: 'Cash',
        handledBy: `${key1Name} & ${key2Name}`,
        devoteeName: 'Anonymous Devotee Offerings (Hundi Golak)',
        purpose: `Sanctum Golak Cash Collection - Dual Custody Audit (${currentHundiBox.name})`,
        referenceNo: sessionCode,
        is80GEligible: false,
        taxReceiptIssued: false,
      });

      // C-8: honor the boolean — on false (quota blocked) the count was NOT
      // posted, so neither the success toast nor the POSTED status may fire.
      if (!success) {
        showToast(
          t('surfaces.hundi.postingBlockedTransactionQuotaReachedFor'),
          'error',
          'Quota Reached'
        );
        setIsPostingTreasury(false);
        return;
      }

      const newRecord: HundiSessionRecord = {
        id: `hundi-sess-${Date.now()}`,
        sessionCode,
        date: nowStr,
        timestamp: timeStr,
        hundiBoxId: currentHundiBox.id,
        hundiBoxName: currentHundiBox.name,
        leadSealNo,
        cctvRoom,
        custodian1: { name: key1Name, role: key1Role },
        custodian2: { name: key2Name, role: key2Role },
        denominations: { ...denominations },
        totalCashINR: totalCashNotesINR,
        totalCoinsINR,
        foreignCurrencies: [...foreignCurrencies],
        totalForeignINR,
        bullion: [...bullion],
        totalBullionGrams,
        grandTotalINR,
        treasuryTxId: sessionCode,
        auditNotes:
          gate.via === 'note'
            ? `${auditNotes} [Checker discrepancy resolved: ${checkerNote.trim()}]`
            : `${auditNotes} [Checker recount matched the maker count denomination-for-denomination.]`,
        status: 'POSTED_TO_TREASURY',
      };

      setPastSessions((prev) => [newRecord, ...prev]);
      setPostedSession(newRecord);
      setCurrentStep('POSTED_TO_TREASURY');

      showToast(`₹${grandTotalINR.toLocaleString('en-IN')} posted to Central Treasury Ledger!`, 'success');
    } catch (e) {
      console.error(e);
      showToast(t('org.finance.hundiAudit.failedToPostHundiTransactionPleaseTryAga'), 'error');
    } finally {
      setIsPostingTreasury(false);
    }
  };

  const handleStartNewSession = () => {
    // Reset all states
    setCurrentStep('LOCKED');
    setLeadSealNo('');
    setIsKey1Unlocked(false);
    setIsKey2Unlocked(false);
    setKey1Pin('');
    setKey2Pin('');
    setDenominations({
      '500': 0, '200': 0, '100': 0, '50': 0, '20': 0, '10': 0,
      '20_COIN': 0, '10_COIN': 0, '5_COIN': 0, '2_COIN': 0, '1_COIN': 0,
    });
    setForeignCurrencies((prev) => prev.map((f) => ({ ...f, quantity: 0 })));
    setBullion((prev) => prev.map((b) => ({ ...b, grams: 0, itemDescription: '' })));
    setCheckerDenominations({
      '500': 0, '200': 0, '100': 0, '50': 0, '20': 0, '10': 0,
      '20_COIN': 0, '10_COIN': 0, '5_COIN': 0, '2_COIN': 0, '1_COIN': 0,
    });
    setCheckerNote('');
    setPostedSession(null);
  };

  const handleTriggerPrintVoucher = () => {
    window.print();
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16 font-sans">
      {/* =====================================================================
          AUDIT VOUCHER (PRINTABLE ONLY VIA @MEDIA PRINT)
      ===================================================================== */}
      <div className="hidden print:block fixed inset-0 bg-white text-black p-8 z-[99999]">
        <div className="border-4 border-black p-6 space-y-4 max-w-3xl mx-auto">
          {/* Header */}
          <div className="text-center border-b-2 border-black pb-4">
            <h1 className="text-2xl font-black uppercase tracking-wider">{activeWorkspace?.name || 'SHRI SANATAN MANDIR TRUST'}</h1>
            <p className="text-xs font-mono">Reg. No: {activeWorkspace?.trustRegNumber || 'TR/1985/ND-4412'} • 80G Approval: {activeWorkspace?.taxExemptionNumber || 'CIT(E)/80G/DEL-1029'}</p>
            <h2 className="text-lg font-bold uppercase mt-2 bg-temple-100 text-temple-900 py-1">
              HUNDI / GOLAK DUAL-CUSTODY AUDIT & TREASURY HANDOFF VOUCHER
            </h2>
          </div>

          {/* Session Details Grid */}
          <div className="grid grid-cols-2 gap-4 text-xs tnum border-b border-black pb-3">
            <div>
              <p><strong>{t('org.finance.hundiAudit.voucherNo')}</strong> {postedSession?.sessionCode || `HUNDI-${Date.now().toString().slice(-6)}`}</p>
              <p><strong>{t('org.finance.hundiAudit.dateTime')}</strong> {postedSession?.date || new Date().toISOString().slice(0, 10)} {postedSession?.timestamp || ''}</p>
              <p><strong>{t('org.finance.hundiAudit.hundiBox')}</strong> {currentHundiBox.name}</p>
              <p><strong>{t('org.finance.hundiAudit.boxIdentifier')}</strong> {currentHundiBox.id} ({currentHundiBox.location})</p>
            </div>
            <div>
              <p><strong>{t('org.finance.hundiAudit.leadSealSerial')}</strong> {leadSealNo} (Physical Seal Intact)</p>
              <p className="text-[10px] italic">Session record retained on this device; the counted total is posted to the Treasury Ledger.</p>
              <p><strong>{t('org.finance.hundiAudit.cctvAuditRoom')}</strong> {cctvRoom}</p>
              <p><strong>{t('org.finance.hundiAudit.treasuryRef')}</strong> {postedSession?.treasuryTxId || 'PENDING'}</p>
              <p><strong>{t('org.finance.hundiAudit.status')}</strong>{' '}{t('org.finance.hundiAudit.cosignedPostedToGeneralTreasury')}</p>
            </div>
          </div>

          {/* Denominations Table */}
          <div>
            <h3 className="text-xs font-black uppercase mb-1">{t('org.finance.hundiAudit.itemizedDenominationBreakdown')}</h3>
            <table className="w-full text-xs border-collapse border border-black">
              <thead>
                <tr className="bg-gray-200">
                  <th className="border border-black p-1 text-left">{t('org.finance.hundiAudit.denomination')}</th>
                  <th className="border border-black p-1 text-right">{t('org.finance.hundiAudit.countPieces')}</th>
                  <th className="border border-black p-1 text-right">{t('org.finance.hundiAudit.valueInr')}</th>
                </tr>
              </thead>
              <tbody>
                {INR_DENOMINATIONS.map((d) => {
                  const denomKey = d.isCoin ? `${d.value}_COIN` : `${d.value}`;
                  const count = (postedSession ? postedSession.denominations[denomKey] : denominations[denomKey]) || 0;
                  if (count === 0) return null;

                  return (
                    <tr key={denomKey}>
                      <td className="border border-black p-1">{d.label}</td>
                      <td className="border border-black p-1 text-right">{count.toLocaleString('en-IN')}</td>
                      <td className="border border-black p-1 text-right font-bold">₹{(count * d.value).toLocaleString('en-IN')}</td>
                    </tr>
                  );
                })}
                <tr className="bg-gray-100 font-bold">
                  <td className="border border-black p-1">{t('org.finance.hundiAudit.subtotalPhysicalCash')}</td>
                  <td className="border border-black p-1 text-right">--</td>
                  <td className="border border-black p-1 text-right">₹{totalINRSubtotal.toLocaleString('en-IN')}</td>
                </tr>
                {totalForeignINR > 0 && (
                  <tr>
                    <td className="border border-black p-1">{t('org.finance.hundiAudit.foreignCurrenciesInrEquiv')}</td>
                    <td className="border border-black p-1 text-right">--</td>
                    <td className="border border-black p-1 text-right">₹{totalForeignINR.toLocaleString('en-IN')}</td>
                  </tr>
                )}
                <tr className="bg-temple-100 text-temple-900 font-black text-sm">
                  <td className="border border-black p-2 uppercase">{t('org.finance.hundiAudit.grandTotalDeposited')}</td>
                  <td className="border border-black p-2 text-right">--</td>
                  <td className="border border-black p-2 text-right">₹{grandTotalINR.toLocaleString('en-IN')}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Amount in words */}
          <div className="p-2 border border-black text-xs">
            <p><strong>{t('org.finance.hundiAudit.amountInWords')}</strong> {grandTotalWords}</p>
          </div>

          {/* Bullion Table if any */}
          {totalBullionGrams > 0 && (
            <div className="text-xs">
              <h4 className="font-bold">{t('org.finance.hundiAudit.bullionOrnamentsLodged')}</h4>
              <p>{totalBullionGrams.toFixed(2)} grams precious metals sealed in tamper-evident custody.</p>
            </div>
          )}

          {/* Legal Attestation Statement */}
          <p className="text-[10px] italic border-t border-black pt-2">
            "We, the undersigned dual custodial witnesses, solemnly attest and declare under CCTV surveillance that the lead seals of the aforementioned Hundi box were found unbroken prior to counting, and all offerings were verified in our mutual presence."
          </p>

          {/* Signature Blocks */}
          <div className="grid grid-cols-2 gap-8 pt-8 border-t-2 border-black text-xs">
            <div className="text-center">
              <div className="border-b border-black pb-8"></div>
              <p className="font-bold mt-1">{key1Name}</p>
              <p className="text-[10px] text-gray-700">Primary Custodian ({key1Role})</p>
            </div>
            <div className="text-center">
              <div className="border-b border-black pb-8"></div>
              <p className="font-bold mt-1">{key2Name}</p>
              <p className="text-[10px] text-gray-700">Secondary Custodian / Witness ({key2Role})</p>
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          APP SCREEN UI (HIDDEN DURING PRINT)
      ===================================================================== */}
      <div className="print:hidden space-y-6">
        {/* Desk Header Banner */}
        <div className="bg-gradient-to-r from-sanctum-ivory via-white to-sanctum-sandal p-6 rounded-card border border-amber-500/30 shadow-card relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>

          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 relative z-10">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-700 shadow-inner shrink-0">
                <Lock className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 bg-amber-500/10 px-2.5 py-0.5 rounded-full border border-amber-500/30 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
                    2-KEY DUAL CUSTODY
                  </span>
                  <span className="text-[10px] text-rose-600 bg-rose-500/10 px-2.5 py-0.5 rounded-full border border-rose-500/30 flex items-center gap-1 animate-pulse">
                    <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                    CCTV ACTIVE • VAULT ROOM 1
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-black text-temple-900 tracking-tight mt-1">{t('org.finance.hundiAudit.hundiGolakDualcustodyCountingDesk')}</h1>
                <p className="text-xs text-temple-500 mt-0.5">
                  Mandir Treasury Vault Security • Dual Keyholder Authentication • Real-Time Denomination Tally
                </p>
              </div>
            </div>

            {/* Header Right Controls: Quick Guide SOP & Navigation Switcher */}
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => openGuide('HUNDI_VAULT')}
                className="px-3.5 py-2.5 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 border border-amber-500/40 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-sm active:scale-95"
                title={t('org.finance.hundiAudit.openShastricStatutoryQuickGuideSopForHun')}
              >
                <span className="text-sm">💡</span>
                <span>{t('org.finance.hundiAudit.quickGuideSop')}</span>
              </button>

              <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-temple-200">
                <button
                  type="button"
                  onClick={() => setActiveView('COUNTING')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeView === 'COUNTING'
                      ? 'bg-amber-500 text-stone-950 font-black shadow'
                      : 'text-temple-500 hover:text-temple-900'
                  }`}
                >
                  <Coins className="w-4 h-4" />
                  <span>{t('org.finance.hundiAudit.liveCountingSession')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveView('HISTORY')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeView === 'HISTORY'
                      ? 'bg-amber-500 text-stone-950 font-black shadow'
                      : 'text-temple-500 hover:text-temple-900'
                  }`}
                >
                  <History className="w-4 h-4" />
                  <span>{t('org.finance.hundiAudit.auditHistory')}</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-temple-100 text-[10px] text-amber-700 tnum">
                    {pastSessions.length}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ===================================================================
            VIEW 1: ACTIVE COUNTING SESSION WORKFLOW
        =================================================================== */}
        {activeView === 'COUNTING' && (
          <div className="space-y-6">
            {/* Step Progress Indicator */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <div
                className={`p-3 rounded-2xl border transition-all ${
                  currentStep === 'LOCKED'
                    ? 'bg-amber-500/20 border-amber-500 text-amber-700'
                    : 'bg-white/60 border-temple-200 text-temple-500'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-amber-500/20 flex items-center justify-center font-bold text-xs">
                    1
                  </div>
                  <span className="text-xs font-black">{t('org.finance.hundiAudit.dualkeyVaultUnlock')}</span>
                </div>
              </div>

              <div
                className={`p-3 rounded-2xl border transition-all ${
                  currentStep === 'COUNTING_IN_PROGRESS'
                    ? 'bg-amber-500/20 border-amber-500 text-amber-700'
                    : 'bg-white/60 border-temple-200 text-temple-500'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-amber-500/20 flex items-center justify-center font-bold text-xs">
                    2
                  </div>
                  <span className="text-xs font-black">{t('org.finance.hundiAudit.denominationTally')}</span>
                </div>
              </div>

              <div
                className={`p-3 rounded-2xl border transition-all ${
                  currentStep === 'REVIEW_AND_VERIFY'
                    ? 'bg-amber-500/20 border-amber-500 text-amber-700'
                    : 'bg-white/60 border-temple-200 text-temple-500'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-amber-500/20 flex items-center justify-center font-bold text-xs">
                    3
                  </div>
                  <span className="text-xs font-black">{t('org.finance.hundiAudit.reviewCosign')}</span>
                </div>
              </div>

              <div
                className={`p-3 rounded-2xl border transition-all ${
                  currentStep === 'POSTED_TO_TREASURY'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-700'
                    : 'bg-white/60 border-temple-200 text-temple-500'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-emerald-500/20 flex items-center justify-center font-bold text-xs">
                    4
                  </div>
                  <span className="text-xs font-black">{t('org.finance.hundiAudit.postedVoucher')}</span>
                </div>
              </div>
            </div>

            {/* -------------------------------------------------------------
                STEP 1: LOCKED VAULT & DUAL-CUSTODY AUTHENTICATION
            ------------------------------------------------------------- */}
            {currentStep === 'LOCKED' && (
              <div className="bg-white rounded-card border border-temple-200 p-6 sm:p-8 space-y-8 shadow-card relative">
                {/* Vault Door Top Visual */}
                <div className="text-center space-y-2">
                  <div className="w-20 h-20 mx-auto rounded-full bg-temple-100 border-4 border-amber-500/40 flex items-center justify-center text-amber-700 shadow-2xl shadow-amber-500/20">
                    <KeyRound className="w-10 h-10 animate-bounce" />
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-temple-900">
                    Mandir Vault Door Locked • 2-Key Custodial Protocol
                  </h2>
                  <p className="text-xs text-temple-500 max-w-xl mx-auto">
                    To maintain strict Shastric accountability and avoid audit disputes, Hundi boxes can only be opened when two distinct authorized officers verify their credentials concurrently.
                  </p>
                </div>

                {/* Hundi Box & Lead Seal Details */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-temple-100 p-5 rounded-card border border-temple-200">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-temple-500">{t('org.finance.hundiAudit.selectHundiGolakBox')}</label>
                    <select
                      value={selectedHundiId}
                      onChange={(e) => setSelectedHundiId(e.target.value)}
                      className="w-full bg-white border border-temple-200 rounded-xl px-3 py-2 text-xs font-bold text-temple-800 focus:outline-none focus:border-amber-500"
                    >
                      {visibleBoxes.map((box) => (
                        <option key={box.id} value={box.id}>
                          {box.name}
                        </option>
                      ))}
                    </select>
                    <span className="text-[10px] text-amber-700 tnum">
                      Location: {currentHundiBox.location} • Last Count: {currentHundiBox.lastCleared}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-temple-500">{t('org.finance.hundiAudit.leadSealSerialNumber')}</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={leadSealNo}
                        onChange={(e) => setLeadSealNo(e.target.value)}
                        placeholder="e.g. SL-482913 — as stamped on the seal"
                        className="w-full bg-white border border-temple-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-amber-700 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <span className="text-[10px] text-stone-500">{t('org.finance.hundiAudit.verifiedAgainstBoxDispatchLedger')}</span>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-temple-500">{t('org.finance.hundiAudit.physicalSealIntegrity')}</label>
                    <div className="flex items-center gap-3 pt-2">
                      <label className="flex items-center gap-2 text-xs text-emerald-600 font-bold cursor-pointer">
                        <input
                          type="radio"
                          name="sealStatus"
                          checked={isSealIntact}
                          onChange={() => setIsSealIntact(true)}
                          className="text-emerald-500 focus:ring-emerald-500"
                        />
                        <span>{t('org.finance.hundiAudit.intactUntampered')}</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs text-rose-600 font-bold cursor-pointer">
                        <input
                          type="radio"
                          name="sealStatus"
                          checked={!isSealIntact}
                          onChange={() => setIsSealIntact(false)}
                          className="text-rose-500 focus:ring-rose-500"
                        />
                        <span>{t('org.finance.hundiAudit.tamperedBroken')}</span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Dual-Custody Keypad Stations */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Keyholder 1 (Primary) */}
                  <div className={`p-5 rounded-2xl border-2 transition-all ${
                    isKey1Unlocked
                      ? 'bg-emerald-950/20 border-emerald-500/60 shadow-lg shadow-emerald-500/10'
                      : 'bg-temple-100 border-temple-200'
                  }`}>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                          isKey1Unlocked ? 'bg-emerald-500 text-stone-950' : 'bg-temple-100 text-temple-500'
                        }`}>
                          <KeyRound className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-xs font-black uppercase tracking-wider text-temple-900">{t('org.finance.hundiAudit.keyholder1PrimaryCustodian')}</h3>
                          <span className="text-[10px] text-temple-500">{t('org.finance.hundiAudit.chiefAccountantAdmin')}</span>
                        </div>
                      </div>

                      {isKey1Unlocked ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-700 text-[10px] font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> KEY 1 ENGAGED
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-temple-100 text-temple-500 text-[10px] font-bold">
                          LOCKED
                        </span>
                      )}
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="text-[10px] font-bold text-temple-500 block mb-1">{t('org.finance.hundiAudit.custodianNameRole')}</label>
                        <input
                          type="text"
                          value={key1Name}
                          onChange={(e) => setKey1Name(e.target.value)}
                          disabled={isKey1Unlocked}
                          className="w-full bg-white border border-temple-200 rounded-xl px-3 py-2 text-xs font-bold text-temple-800 focus:outline-none focus:border-amber-500 disabled:opacity-60"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-temple-500 block mb-1">
                          Security PIN
                        </label>
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <input
                              type={showKey1Pin ? 'text' : 'password'}
                              value={key1Pin}
                              onChange={(e) => setKey1Pin(e.target.value)}
                              disabled={isKey1Unlocked}
                              maxLength={6}
                              placeholder={t('org.finance.hundiAudit.enter4digitPin')}
                              className="w-full bg-white border border-temple-200 rounded-xl px-3 py-2 text-sm font-mono tracking-widest text-amber-700 focus:outline-none focus:border-amber-500 disabled:opacity-60"
                            />
                            <button
                              type="button"
                              onClick={() => setShowKey1Pin(!showKey1Pin)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-temple-500 hover:text-temple-900"
                            >
                              {showKey1Pin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>

                          {/* Quick Biometric FaceID/TouchID Scan Button */}
                          {!isKey1Unlocked && (
                            <button
                              type="button"
                              onClick={handleBiometricKey1}
                              title={t('org.finance.hundiAudit.bypassPinUsingKeyholder1FaceidFingerprin')}
                              className="group relative p-2.5 rounded-xl bg-cta hover:bg-cta-hover text-white border border-transparent shadow-md shadow-saffron-700/20 cursor-pointer active:scale-95 transition-all flex items-center justify-center shrink-0"
                            >
                              <Fingerprint className="w-4 h-4 group-hover:scale-110 transition-transform text-emerald-100" />
                              <span className="absolute -top-1 -right-1 flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-300"></span>
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      {!isKey1Unlocked ? (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={handleVerifyKey1}
                            className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-black text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            <Unlock className="w-4 h-4" />
                            <span>{t('org.finance.hundiAudit.authenticateKeyholder1')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleBiometricKey1}
                            className="w-full py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-700 font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            <Fingerprint className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{t('org.finance.hundiAudit.unlockWithFaceidTouchid')}</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => { setIsKey1Unlocked(false); setKey1Pin(''); }}
                          className="text-[10px] text-stone-500 hover:text-temple-600 underline"
                        >
                          Change Keyholder 1
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Keyholder 2 (Secondary / Witness) */}
                  <div className={`p-5 rounded-2xl border-2 transition-all ${
                    isKey2Unlocked
                      ? 'bg-emerald-950/20 border-emerald-500/60 shadow-lg shadow-emerald-500/10'
                      : 'bg-temple-100 border-temple-200'
                  }`}>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                          isKey2Unlocked ? 'bg-emerald-500 text-stone-950' : 'bg-temple-100 text-temple-500'
                        }`}>
                          <KeyRound className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-xs font-black uppercase tracking-wider text-temple-900">{t('org.finance.hundiAudit.keyholder2WitnessCustodian')}</h3>
                          <span className="text-[10px] text-temple-500">{t('org.finance.hundiAudit.trusteeHeadSevadar')}</span>
                        </div>
                      </div>

                      {isKey2Unlocked ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-700 text-[10px] font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> KEY 2 ENGAGED
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-temple-100 text-temple-500 text-[10px] font-bold">
                          LOCKED
                        </span>
                      )}
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="text-[10px] font-bold text-temple-500 block mb-1">{t('org.finance.hundiAudit.selectWitnessTrustee')}</label>
                        {visibleTrustees.length > 0 ? (
                          <select
                            value={key2Name}
                            onChange={(e) => {
                              const found = visibleTrustees.find((t) => t.name === e.target.value);
                              setKey2Name(e.target.value);
                              if (found) setKey2Role(found.role);
                            }}
                            disabled={isKey2Unlocked}
                            className="w-full bg-white border border-temple-200 rounded-xl px-3 py-2 text-xs font-bold text-temple-800 focus:outline-none focus:border-amber-500 disabled:opacity-60"
                          >
                            {visibleTrustees.map((t) => (
                              <option key={t.name} value={t.name}>
                                {t.name} ({t.role})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={key2Name}
                            onChange={(e) => setKey2Name(e.target.value)}
                            disabled={isKey2Unlocked}
                            placeholder={t('surfaces.hundi.enterWitnessCustodianSFullName')}
                            className="w-full bg-white border border-temple-200 rounded-xl px-3 py-2 text-xs font-bold text-temple-800 focus:outline-none focus:border-amber-500 disabled:opacity-60"
                          />
                        )}
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-temple-500 block mb-1">
                          Witness Security PIN
                        </label>
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <input
                              type={showKey2Pin ? 'text' : 'password'}
                              value={key2Pin}
                              onChange={(e) => setKey2Pin(e.target.value)}
                              disabled={isKey2Unlocked}
                              maxLength={6}
                              placeholder={t('org.finance.hundiAudit.enter4digitPin')}
                              className="w-full bg-white border border-temple-200 rounded-xl px-3 py-2 text-sm font-mono tracking-widest text-amber-700 focus:outline-none focus:border-amber-500 disabled:opacity-60"
                            />
                            <button
                              type="button"
                              onClick={() => setShowKey2Pin(!showKey2Pin)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-temple-500 hover:text-temple-900"
                            >
                              {showKey2Pin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>

                          {/* Quick Biometric FaceID/TouchID Scan Button */}
                          {!isKey2Unlocked && (
                            <button
                              type="button"
                              onClick={handleBiometricKey2}
                              title={t('org.finance.hundiAudit.bypassPinUsingKeyholder2FaceidFingerprin')}
                              className="group relative p-2.5 rounded-xl bg-cta hover:bg-cta-hover text-white border border-transparent shadow-md shadow-saffron-700/20 cursor-pointer active:scale-95 transition-all flex items-center justify-center shrink-0"
                            >
                              <Fingerprint className="w-4 h-4 group-hover:scale-110 transition-transform text-emerald-100" />
                              <span className="absolute -top-1 -right-1 flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-300"></span>
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      {!isKey2Unlocked ? (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={handleVerifyKey2}
                            className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-black text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            <Unlock className="w-4 h-4" />
                            <span>{t('org.finance.hundiAudit.authenticateKeyholder2')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleBiometricKey2}
                            className="w-full py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-700 font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            <Fingerprint className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{t('org.finance.hundiAudit.unlockWithFaceidTouchid')}</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => { setIsKey2Unlocked(false); setKey2Pin(''); }}
                          className="text-[10px] text-stone-500 hover:text-temple-600 underline"
                        >
                          Change Keyholder 2
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Final Unlock Action Button */}
                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={handleBreakSealAndUnlock}
                    disabled={!isKey1Unlocked || !isKey2Unlocked}
                    className={`px-8 py-4 rounded-2xl text-sm font-black transition-all cursor-pointer shadow-xl flex items-center gap-2 mx-auto ${
                      isKey1Unlocked && isKey2Unlocked
                        ? 'bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-stone-950 shadow-emerald-500/20 scale-105 animate-pulse'
                        : 'bg-temple-100 text-temple-500 cursor-not-allowed border border-temple-200'
                    }`}
                  >
                    <Unlock className="w-5 h-5" />
                    <span>{t('org.finance.hundiAudit.breakLeadSealOpenHundiForCounting')}</span>
                  </button>
                  {(!isKey1Unlocked || !isKey2Unlocked) && (
                    <p className="text-[11px] text-stone-500 mt-2">
                      ⚠️ Both Keyholder 1 and Keyholder 2 PINs are required to proceed.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* -------------------------------------------------------------
                STEP 2: DENOMINATION TALLY (CURRENCY COUNTER GRID)
            ------------------------------------------------------------- */}
            {currentStep === 'COUNTING_IN_PROGRESS' && (
              <div className="space-y-6">
                {/* Live Running Total Sticky Banner */}
                <div className="bg-gradient-to-r from-amber-50 via-white to-amber-50 border-2 border-amber-500/40 rounded-card p-5 shadow-card flex flex-col md:flex-row items-center justify-between gap-4">
                  <div className="space-y-1 text-center md:text-left">
                    <span className="text-[10px] uppercase font-black tracking-wider text-amber-700 flex items-center gap-1.5 justify-center md:justify-start">
                      <Coins className="w-3.5 h-3.5 text-amber-700" />
                      LIVE AUDIT RUNNING GRAND TOTAL
                    </span>
                    <div className="text-2xl sm:text-4xl font-black text-amber-800  tracking-tight">
                      <Money value={`₹${grandTotalINR.toLocaleString('en-IN')}`} />
                    </div>
                    <p className="text-xs text-temple-600 font-medium italic">
                      "{grandTotalWords}"
                    </p>
                  </div>

                  <div className="flex items-center gap-3 flex-wrap justify-center">
                    <div className="px-3 py-1.5 rounded-xl bg-temple-100 border border-temple-200 text-center">
                      <span className="text-[10px] text-temple-500 block">{t('org.finance.hundiAudit.notesValue')}</span>
                      <strong className="text-xs text-temple-900"><Money value={`₹${totalCashNotesINR.toLocaleString('en-IN')}`} /></strong>
                    </div>

                    <div className="px-3 py-1.5 rounded-xl bg-temple-100 border border-temple-200 text-center">
                      <span className="text-[10px] text-temple-500 block">{t('org.finance.hundiAudit.coinsValue')}</span>
                      <strong className="text-xs text-temple-900"><Money value={`₹${totalCoinsINR.toLocaleString('en-IN')}`} /></strong>
                    </div>

                    {totalForeignINR > 0 && (
                      <div className="px-3 py-1.5 rounded-xl bg-temple-100 border border-temple-200 text-center">
                        <span className="text-[10px] text-cyan-700 block">{t('org.finance.hundiAudit.foreignValue')}</span>
                        <strong className="text-xs text-temple-900"><Money value={`₹${totalForeignINR.toLocaleString('en-IN')}`} /></strong>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setCurrentStep('REVIEW_AND_VERIFY')}
                      className="px-5 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-black text-xs shadow-lg transition-transform hover:scale-105 cursor-pointer flex items-center gap-1.5"
                    >
                      <span>{t('org.finance.hundiAudit.proceedToVerification')}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Currency Counting Grid (Indian Rupees) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black uppercase tracking-wider text-amber-700 flex items-center gap-2">
                      <Coins className="w-4 h-4" />
                      <span>{t('org.finance.hundiAudit.indianRupeeDenominationsNotesCoins')}</span>
                    </h3>
                    <span className="text-xs text-temple-500">
                      Tap bundle increment buttons or type count directly
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {INR_DENOMINATIONS.map((d) => {
                      const denomKey = d.isCoin ? `${d.value}_COIN` : `${d.value}`;
                      const count = denominations[denomKey] || 0;
                      const subtotal = count * d.value;

                      return (
                        <div
                          key={denomKey}
                          className={`p-4 rounded-2xl border-2 transition-all ${
                            count > 0
                              ? 'bg-white border-amber-500/50 shadow-md'
                              : 'bg-temple-50 border-temple-200'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span className={`px-2.5 py-1 rounded-xl text-xs font-black ${d.color} ${d.textColor} border ${d.borderColor}`}>
                              {d.label}
                            </span>
                            <span className="text-sm font-black text-temple-900">
                              <Money value={`₹${subtotal.toLocaleString('en-IN')}`} />
                            </span>
                          </div>

                          {/* Direct Input & Quick Adjusters */}
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleUpdateQty(denomKey, -1)}
                                disabled={count === 0}
                                className="w-10 h-10 rounded-xl bg-white hover:bg-temple-100 text-temple-600 font-bold flex items-center justify-center border border-temple-200 disabled:opacity-40"
                              >
                                <Minus className="w-4 h-4" />
                              </button>

                              <input
                                type="number"
                                min="0"
                                value={count === 0 ? '' : count}
                                placeholder="0"
                                onChange={(e) => handleSetExactQty(denomKey, e.target.value)}
                                className="w-full text-center bg-white border border-temple-200 rounded-xl h-10 text-base font-black tnum text-amber-700 focus:outline-none focus:border-amber-500 shadow-inner"
                              />

                              <button
                                type="button"
                                onClick={() => handleUpdateQty(denomKey, 1)}
                                className="w-10 h-10 rounded-xl bg-white hover:bg-temple-100 text-temple-600 font-bold flex items-center justify-center border border-temple-200"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>

                            {/* Quick Bundle Preset Buttons (+5, +10, +50, +100) */}
                            <div className="grid grid-cols-4 gap-1">
                              <button
                                type="button"
                                onClick={() => handleUpdateQty(denomKey, 5)}
                                className="py-1 rounded-lg bg-white hover:bg-temple-100 text-[10px] font-bold text-temple-500 hover:text-temple-900 border border-temple-200/60"
                              >
                                +5
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateQty(denomKey, 10)}
                                className="py-1 rounded-lg bg-white hover:bg-temple-100 text-[10px] font-bold text-temple-500 hover:text-temple-900 border border-temple-200/60"
                              >
                                +10
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateQty(denomKey, 50)}
                                className="py-1 rounded-lg bg-white hover:bg-temple-100 text-[10px] font-bold text-temple-500 hover:text-temple-900 border border-temple-200/60"
                              >
                                +50
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateQty(denomKey, 100)}
                                className="py-1 rounded-lg bg-white hover:bg-temple-100 text-[10px] font-bold text-amber-700 hover:text-amber-700 border border-temple-200/60"
                              >
                                +100
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Sub-Sections: Foreign Currency & Bullion Offerings */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
                  {/* Foreign Currency */}
                  <div className="bg-temple-100 p-5 rounded-card border border-temple-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black uppercase tracking-wider text-cyan-700 flex items-center gap-1.5">
                        <DollarSign className="w-4 h-4" />
                        <span>{t('org.finance.hundiAudit.foreignCurrencyVideshiMudra')}</span>
                      </h4>
                      <span className="text-[10px] text-temple-500">
                        Total: <Money value={`₹${totalForeignINR.toLocaleString('en-IN')}`} />
                      </span>
                    </div>

                    <div className="space-y-2">
                      {foreignCurrencies.map((fc, index) => (
                        <div key={fc.currency} className="flex items-center justify-between gap-3 p-2 rounded-xl bg-white border border-temple-200 text-xs">
                          <div>
                            <span className="font-bold text-temple-900 block">{fc.name}</span>
                            <span className="text-[10px] text-temple-500">Rate: <Money value={`₹${fc.rate}`} /> / 1 {fc.currency}</span>
                          </div>

                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min="0"
                              value={fc.quantity === 0 ? '' : fc.quantity}
                              placeholder="0"
                              onChange={(e) => {
                                const val = parseInt(e.target.value, 10) || 0;
                                setForeignCurrencies((prev) =>
                                  prev.map((item, idx) => (idx === index ? { ...item, quantity: val } : item))
                                );
                              }}
                              className="w-16 text-center bg-temple-100 border border-temple-200 rounded-lg py-1 text-xs tnum font-bold text-cyan-300 focus:outline-none focus:border-cyan-500"
                            />
                            <span className="text-xs text-temple-600 w-20 text-right">
                              <Money value={`₹${(fc.quantity * fc.rate).toLocaleString('en-IN')}`} />
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Bullion Offerings (Gold & Silver) */}
                  <div className="bg-temple-100 p-5 rounded-card border border-temple-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black uppercase tracking-wider text-amber-700 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4" />
                        <span>{t('org.finance.hundiAudit.bullionOrnamentsSwarnaRajat')}</span>
                      </h4>
                      <span className="text-[10px] text-temple-500 tnum">
                        Weight: {totalBullionGrams.toFixed(2)}g
                      </span>
                    </div>

                    <div className="space-y-2">
                      {bullion.map((b, index) => (
                        <div key={b.type} className="p-2.5 rounded-xl bg-white border border-temple-200 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-temple-900">{b.label}</span>
                            <span className="text-[10px] text-temple-500"><Money value={`~₹${b.ratePerGram}/g`} /></span>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              placeholder={t('org.finance.hundiAudit.weightGrams')}
                              value={b.grams === 0 ? '' : b.grams}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                setBullion((prev) =>
                                  prev.map((item, idx) => (idx === index ? { ...item, grams: val } : item))
                                );
                              }}
                              className="bg-temple-100 border border-temple-200 rounded-lg px-2 py-1 text-xs tnum font-bold text-amber-700 focus:outline-none focus:border-amber-500"
                            />
                            <input
                              type="text"
                              placeholder={t('org.finance.hundiAudit.pouchSealNoNote')}
                              value={b.itemDescription}
                              onChange={(e) => {
                                const desc = e.target.value;
                                setBullion((prev) =>
                                  prev.map((item, idx) => (idx === index ? { ...item, itemDescription: desc } : item))
                                );
                              }}
                              className="bg-temple-100 border border-temple-200 rounded-lg px-2 py-1 text-xs text-temple-600 focus:outline-none focus:border-amber-500"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Bottom Navigation Buttons */}
                <div className="flex items-center justify-between pt-4 border-t border-temple-200">
                  <button
                    type="button"
                    onClick={async () => {
                      if (await confirmDialog({ title: t('org.finance.hundiAudit.abortRelockVault'), message: t('surfaces.hundi.cancelCountingAndRelockVaultCounted'), danger: true })) {
                        handleStartNewSession();
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-white hover:bg-temple-100 text-temple-500 hover:text-temple-900 text-xs font-bold transition-colors cursor-pointer"
                  >{t('org.finance.hundiAudit.abortRelockVault')}</button>

                  <button
                    type="button"
                    onClick={() => setCurrentStep('REVIEW_AND_VERIFY')}
                    className="px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-black text-xs shadow-lg transition-transform hover:scale-105 cursor-pointer flex items-center gap-2"
                  >
                    <span>{t('org.finance.hundiAudit.proceedToReviewCosign')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* -------------------------------------------------------------
                STEP 3: REVIEW & TREASURY HANDOFF
            ------------------------------------------------------------- */}
            {currentStep === 'REVIEW_AND_VERIFY' && (
              <div className="bg-white rounded-card border-2 border-amber-500/30 p-6 sm:p-8 space-y-6 shadow-card">
                <div className="flex items-center justify-between border-b border-temple-200 pb-4">
                  <div>
                    <h2 className="text-lg font-black text-temple-900">{t('org.finance.hundiAudit.physicalCountAuditVerificationTreasuryHa')}</h2>
                    <p className="text-xs text-temple-500">
                      Carefully verify denomination counts before co-signing and posting into the Central Mandir Treasury ledger.
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-temple-500 block">{t('org.finance.hundiAudit.totalNetOfferings')}</span>
                    <strong className="text-2xl font-black text-amber-700 ">
                      <Money value={`₹${grandTotalINR.toLocaleString('en-IN')}`} />
                    </strong>
                  </div>
                </div>

                {/* Trailing-average variance alert: count deviates >=50% from this box's history */}
                {trailingVariance && (
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/40 flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                    <div className="text-xs leading-relaxed">
                      <p className="font-black text-amber-700 uppercase tracking-wider mb-1">
                        Count Variance Alert — Reconcile Before Posting
                      </p>
                      <p className="text-amber-800/90">
                        This count of <span className="font-bold"><Money value={`₹${grandTotalINR.toLocaleString('en-IN')}`} /></span> is{' '}
                        <span className="font-bold tnum">
                          {trailingVariance.devPct > 0 ? '+' : ''}{trailingVariance.devPct.toFixed(1)}%
                        </span>{' '}
                        vs the trailing average of <span className="font-bold"><Money value={`₹${Math.round(trailingVariance.avg).toLocaleString('en-IN')}`} /></span>{' '}
                        across {trailingVariance.sessions} prior sessions for this box. Please re-verify denominations —
                        large deviations can indicate a missed bundle or a data-entry slip.
                      </p>
                    </div>
                  </div>
                )}

                {/* Audit Attestation Badges */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-3.5 rounded-card bg-temple-100 border border-temple-200 space-y-1">
                    <span className="text-[10px] text-temple-500 uppercase font-black">{t('org.finance.hundiAudit.hundiBoxSeal')}</span>
                    <p className="text-xs font-bold text-temple-900">{currentHundiBox.name}</p>
                    <span className="text-[10px] text-amber-700 font-mono">Lead Seal #{leadSealNo}</span>
                  </div>

                  <div className="p-3.5 rounded-card bg-temple-100 border border-temple-200 space-y-1">
                    <span className="text-[10px] text-temple-500 uppercase font-black">{t('org.finance.hundiAudit.custodian1Accountant')}</span>
                    <p className="text-xs font-bold text-temple-900">{key1Name}</p>
                    <span className="text-[10px] text-emerald-600 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> {t('org.finance.hundiAudit.pinVerified')}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-card bg-temple-100 border border-temple-200 space-y-1">
                    <span className="text-[10px] text-temple-500 uppercase font-black">{t('org.finance.hundiAudit.custodian2Trustee')}</span>
                    <p className="text-xs font-bold text-temple-900">{key2Name}</p>
                    <span className="text-[10px] text-emerald-600 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> {t('org.finance.hundiAudit.pinVerified')}
                    </span>
                  </div>
                </div>

                {/* Itemized Denomination Review Table */}
                <div className="bg-temple-100 rounded-2xl border border-temple-200 overflow-hidden">
                  <div className="p-3 bg-white border-b border-temple-200 flex items-center justify-between text-xs font-bold text-temple-600">
                    <span>{t('org.finance.hundiAudit.denomination')}</span>
                    <span>{t('org.finance.hundiAudit.piecesQty')}</span>
                    <span>{t('org.finance.hundiAudit.valueInr')}</span>
                  </div>

                  <div className="divide-y divide-stone-900 max-h-72 overflow-y-auto custom-scrollbar">
                    {INR_DENOMINATIONS.map((d) => {
                      const denomKey = d.isCoin ? `${d.value}_COIN` : `${d.value}`;
                      const count = denominations[denomKey] || 0;
                      if (count === 0) return null;

                      return (
                        <div key={denomKey} className="p-3 flex items-center justify-between text-xs tnum">
                          <span className="text-temple-600 font-bold">{d.label}</span>
                          <span className="text-temple-500">{count.toLocaleString('en-IN')} pcs</span>
                          <span className="text-amber-700 font-bold"><Money value={`₹${(count * d.value).toLocaleString('en-IN')}`} /></span>
                        </div>
                      );
                    })}

                    {totalForeignINR > 0 && (
                      <div className="p-3 flex items-center justify-between text-xs tnum bg-cyan-950/20">
                        <span className="text-cyan-300 font-bold">{t('org.finance.hundiAudit.foreignCurrenciesUsdgbpeur')}</span>
                        <span className="text-temple-500">Multiple</span>
                        <span className="text-cyan-300 font-bold"><Money value={`₹${totalForeignINR.toLocaleString('en-IN')}`} /></span>
                      </div>
                    )}
                  </div>

                  <div className="p-3 bg-white border-t border-temple-200 flex items-center justify-between text-xs font-black">
                    <span className="text-temple-900 uppercase">{t('org.finance.hundiAudit.grandTotalToPost')}</span>
                    <span className="text-amber-700 text-base"><Money value={`₹${grandTotalINR.toLocaleString('en-IN')}`} /></span>
                  </div>
                </div>

                {/* Maker-Checker: Custodian 2's independent recount.
                    Posting is gated on this (see handlePostToTreasury):
                    the denomination MIX must match, or the mismatch must
                    be resolved and documented in the checker note. */}
                <div className="bg-temple-100 rounded-card border border-peacock-500/30 overflow-hidden">
                  <div className="p-3 bg-white border-b border-temple-200 flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold text-peacock-300 flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4" />
                      Independent Checker Recount — {key2Name} (Custodian 2)
                    </span>
                    <span className="text-[11px] text-temple-500">
                      Maker <Money value={`₹${checkerComparison.makerTotal.toLocaleString('en-IN')}`} /> · Checker <Money value={`₹${checkerComparison.checkerTotal.toLocaleString('en-IN')}`} />
                    </span>
                  </div>
                  <div className="p-3 grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                    {INR_DENOMINATIONS.map((d) => {
                      const denomKey = d.isCoin ? `${d.value}_COIN` : `${d.value}`;
                      const makerQty = denominations[denomKey] || 0;
                      const checkerQty = checkerDenominations[denomKey] || 0;
                      const mismatch = checkerComparison.checkerStarted && makerQty !== checkerQty;
                      return (
                        <label
                          key={denomKey}
                          className={`block rounded-xl border p-2 ${mismatch ? 'border-red-500/60 bg-red-950/30' : 'border-temple-200 bg-white/60'}`}
                        >
                          <span className="text-[10px] font-bold text-temple-500 block">{d.label}</span>
                          <input
                            type="number"
                            min={0}
                            value={checkerQty || ''}
                            placeholder="0"
                            onChange={(e) => {
                              const parsed = parseInt(e.target.value, 10);
                              const next = isNaN(parsed) ? 0 : Math.min(999999, Math.max(0, parsed));
                              setCheckerDenominations((prev) => ({ ...prev, [denomKey]: next }));
                            }}
                            className="w-full bg-transparent text-sm font-black text-peacock-100 focus:outline-none"
                          />
                          <span className="text-[10px] text-stone-500">maker: {makerQty.toLocaleString('en-IN')}</span>
                        </label>
                      );
                    })}
                  </div>
                  <div className="px-3 pb-3">
                    {!checkerComparison.checkerStarted && (
                      <p className="text-[11px] text-temple-500">
                        Custodian 2 must count the cash independently and enter their own denomination counts here — without looking at the maker's figures. Foreign currency is verified against its documents, not recounted here.
                      </p>
                    )}
                    {checkerComparison.checkerStarted && checkerComparison.matches && (
                      <p className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Checker recount matches the maker count, denomination for denomination. Ready to co-sign &amp; post.
                      </p>
                    )}
                    {checkerComparison.checkerStarted && !checkerComparison.matches && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold text-red-600 flex items-start gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                          <span>
                            Mismatch in {checkerComparison.mismatches.length} denomination(s):{' '}
                            {checkerComparison.mismatches
                              .map((m) => `${m.key} (maker ${m.maker} · checker ${m.checker})`)
                              .join(', ')}
                            . Recount jointly, then document the resolution below (min 20 characters) to post.
                          </span>
                        </p>
                        <input
                          type="text"
                          value={checkerNote}
                          onChange={(e) => setCheckerNote(e.target.value)}
                          placeholder={t('surfaces.hundi.signedResolutionEGJointRecount')}
                          className="w-full bg-white border border-red-500/40 rounded-xl px-3 py-2 text-xs text-temple-700 focus:outline-none focus:border-red-400"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Audit & Discrepancy Observation Notes */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-temple-500">{t('org.finance.hundiAudit.auditorCustodianAttestationNotes')}</label>
                  <textarea
                    rows={2}
                    value={auditNotes}
                    onChange={(e) => setAuditNotes(e.target.value)}
                    placeholder={t('org.finance.hundiAudit.enterAnyAuditObservationsSoilNotesNotedO')}
                    className="w-full bg-temple-100 border border-temple-200 rounded-xl p-3 text-xs text-temple-700 focus:outline-none focus:border-amber-500"
                  />
                </div>

                {/* Final Actions */}
                <div className="flex items-center justify-between pt-4 border-t border-temple-200">
                  <button
                    type="button"
                    onClick={() => setCurrentStep('COUNTING_IN_PROGRESS')}
                    className="px-4 py-2 rounded-xl bg-white hover:bg-temple-50 text-temple-600 text-xs font-bold transition-colors cursor-pointer"
                  >
                    ← Back to Edit Counts
                  </button>

                  <button
                    type="button"
                    onClick={handlePostToTreasury}
                    disabled={isPostingTreasury}
                    className="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-stone-950 font-black text-xs shadow-xl shadow-emerald-500/20 cursor-pointer flex items-center gap-2 transition-transform hover:scale-105"
                  >
                    {isPostingTreasury ? (
                      <span>{t('org.finance.hundiAudit.postingToTreasury')}</span>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>{t('org.finance.hundiAudit.cosignPostToCentralTreasuryLedger')}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* -------------------------------------------------------------
                STEP 4: POSTED TO TREASURY SUCCESS STATE & PRINT VOUCHER
            ------------------------------------------------------------- */}
            {currentStep === 'POSTED_TO_TREASURY' && (
              <div className="bg-white rounded-card border-2 border-emerald-500/40 p-6 sm:p-8 space-y-6 text-center shadow-card">
                <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500/20 border-2 border-emerald-500 flex items-center justify-center text-emerald-600 shadow-xl shadow-emerald-500/20">
                  <CheckCircle2 className="w-8 h-8" />
                </div>

                <div className="space-y-1">
                  <h2 className="text-xl sm:text-2xl font-black text-temple-900">{t('org.finance.hundiAudit.hundiCashCountCertifiedPostedToTreasury')}</h2>
                  <p className="text-xs text-temple-500 max-w-lg mx-auto">
                    The total amount of <strong>₹{grandTotalINR.toLocaleString('en-IN')}</strong>{' '}{t('surfaces.hundi.hasBeenPostedAsAVerified')}{' '}<code>HUNDI_COLLECTION</code>.
                  </p>
                </div>

                {/* Session Reference Box */}
                <div className="inline-flex items-center gap-3 bg-temple-100 px-4 py-2 rounded-2xl border border-temple-200 text-xs font-mono">
                  <span className="text-temple-500">{t('org.finance.hundiAudit.voucherRef')}</span>
                  <strong className="text-amber-700">{postedSession?.sessionCode}</strong>
                  <span className="text-stone-600">•</span>
                  <span className="text-emerald-600 font-bold">{t('org.finance.hundiAudit.auditVerified')}</span>
                </div>

                {/* Primary Actions */}
                <div className="flex items-center justify-center gap-4 flex-wrap pt-4">
                  <button
                    type="button"
                    onClick={handleTriggerPrintVoucher}
                    className="px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-black text-xs shadow-lg transition-transform hover:scale-105 cursor-pointer flex items-center gap-2"
                  >
                    <Printer className="w-4 h-4" />
                    <span>{t('org.finance.hundiAudit.printOfficialAuditVoucher')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleStartNewSession}
                    className="px-6 py-3 rounded-2xl bg-white hover:bg-temple-50 text-temple-700 font-bold text-xs transition-colors cursor-pointer flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t('org.finance.hundiAudit.startNewHundiCount')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ===================================================================
            VIEW 2: AUDIT LOGS & HISTORICAL CERTIFICATES
        =================================================================== */}
        {activeView === 'HISTORY' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-temple-900">{t('org.finance.hundiAudit.historicalHundiCountingAuditRecords')}</h3>
                <p className="text-xs text-temple-500">
                  Review previously locked and verified Hundi sessions, lead seal records, and reprint vouchers. Session records are kept on this device; the counted total itself is posted to the Treasury Ledger.
                </p>
              </div>

              <span className="text-xs tnum text-amber-700 bg-amber-500/10 px-3 py-1 rounded-xl border border-amber-500/20">
                {pastSessions.length} Total Audits Recorded
              </span>
              <DataExportButton
                filename={`hundi_audit_history_${todayLocalYmd()}.csv`}
                label="Export History"
                className="!bg-white !border-temple-200 !text-temple-700 hover:!text-amber-700"
                records={pastSessions.map((s) => ({
                  sessionCode: s.sessionCode,
                  date: s.date,
                  time: s.timestamp,
                  hundiBox: s.hundiBoxName,
                  leadSealNo: s.leadSealNo,
                  custodian1: `${s.custodian1.name} (${s.custodian1.role})`,
                  custodian2: `${s.custodian2.name} (${s.custodian2.role})`,
                  cashNotesINR: s.totalCashINR,
                  coinsINR: s.totalCoinsINR,
                  foreignINR: Math.round(s.totalForeignINR),
                  bullionGrams: s.totalBullionGrams,
                  grandTotalINR: s.grandTotalINR,
                  treasuryRef: s.treasuryTxId || '',
                  status: s.status,
                }))}
              />
            </div>

            <div className="grid grid-cols-1 gap-3">
              {pastSessions.map((session) => (
                <div
                  key={session.id}
                  className="p-5 rounded-card bg-white border border-amber-100 shadow-card hover:border-amber-500/30 transition-all flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 font-mono text-xs font-bold border border-amber-500/30">
                        {session.sessionCode}
                      </span>
                      <span className="text-xs text-temple-500 flex items-center gap-1 tnum">
                        <Calendar className="w-3.5 h-3.5 text-stone-500" />
                        {session.date} {session.timestamp}
                      </span>
                      <span className="text-[10px] text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        Lead Seal #{session.leadSealNo}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-temple-900">
                      {session.hundiBoxName}
                    </h4>

                    <p className="text-[11px] text-temple-500">
                      Custodians: <strong>{session.custodian1.name}</strong> ({session.custodian1.role}) &{' '}
                      <strong>{session.custodian2.name}</strong> ({session.custodian2.role})
                    </p>
                  </div>

                  <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-end border-t md:border-t-0 pt-3 md:pt-0 border-temple-200">
                    <div className="text-left md:text-right">
                      <span className="text-[10px] text-stone-500 uppercase block">{t('org.finance.hundiAudit.depositedTotal')}</span>
                      <span className="text-base font-black text-amber-700 ">
                        <Money value={`₹${session.grandTotalINR.toLocaleString('en-IN')}`} />
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setPostedSession(session);
                        setTimeout(() => window.print(), 100);
                      }}
                      className="p-2.5 rounded-xl bg-white hover:bg-temple-50 text-temple-600 hover:text-temple-900 border border-temple-200 transition-colors cursor-pointer"
                      title={t('org.finance.hundiAudit.reprintAuditVoucher')}
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Hardware Biometric Authentication Modal */}
      <BiometricPromptModal />
    </div>
  );
};

export default HundiCountingAuditDesk;
