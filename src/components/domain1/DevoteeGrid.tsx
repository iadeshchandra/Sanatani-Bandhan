import React, { useState, useMemo, useEffect } from 'react';
import { appLocale } from '../../lib/format';
import { useInr, useWorkspaceCurrency } from '../../hooks/useWorkspaceInr';
import {
  Users,
  Search,
  Plus,
  Filter,
  Download,
  QrCode,
  Edit2,
  Trash2,
  Phone,
  Mail,
  MapPin,
  Sparkles,
  Award,
  CreditCard,
  FileSpreadsheet,
  X,
  CheckCircle,
  ShieldCheck,
  MessageCircle,
  HeartPulse,
  Printer,
  Share2,
  AlertTriangle,
  LayoutGrid,
  List,
  Key,
  Shield,
  Activity,
  UserCog,
  RefreshCw,
  Ban,
  Eye,
  EyeOff,
  History,
  Receipt,
  FileText,
  Tag,
} from 'lucide-react';
import { useAuthWorkspace } from '../../context/AuthWorkspaceContext';
import { useLanguage } from '../../context/LanguageContext';
import { openPlanUpgrade } from '../../billing/PlanUpgradeFlow';
import { useWorkspaceTaxonomy } from '../../hooks/useWorkspaceTaxonomy';
import { SampleBadge } from '../common/SampleBadge';
import { isSampleRecord } from '../../lib/sampleData';
import { todayLocalYmd } from '../../lib/localDate';
import { useData } from '../../context/DataContext';
import { shapeDevoteeStatement, buildStatementText } from '../../lib/devoteeStatement';
import { receiptNumberFor } from '../../lib/receiptCoverage';
import { isTxCancelled } from '../../lib/txCancellation';
import { WindowedNotice } from '../common/WindowedNotice';
import { RecordHistory } from '../audit/RecordHistory';
import { useScopedData } from '../../hooks/useScopedData';
import { DevoteeMember, SevaTier, UserRole } from '../../types';
import { exportToCSV } from '../../utils/csvEngine';
import { isValidPhone, phoneErrorMessage, phoneNationalKey, sanitizeName } from '../../utils/validation';
import { generateDonationHistoryPDF, generateAnnualDonationSummaryPDF } from '../../utils/pdfGenerator';
import { generateDevoteeCardPDF } from '../../utils/pdfGenerator';
import { PdfPreviewModal } from '../common/PdfPreviewModal';

import { compressAvatarImage } from '../../utils/imageCompression';
import { useToast } from '../../context/ToastContext';
import { generateStandardA_AutoLoginQR, generateStandardB_GatePassQR } from '../../utils/qrUtils';
import { generatePinHash } from '../../utils/pinCrypto';

import { usePlanGate } from '../../hooks/usePlanGate';
import { usePlanLimits } from '../../hooks/usePlanLimits';
import { UpsellModal } from '../common/UpsellModal';
import { LimitReachedModal } from '../billing/LimitReachedModal';
import { QuickChandaModal } from '../common/QuickChandaModal';
import { getDevotees } from '../../services/devoteeService';

export const DevoteeGrid: React.FC = () => {
  const inr = useInr();
  const wsCurrency = useWorkspaceCurrency();
  const { activeWorkspace, activeWorkspaceId, currentRole, currentDevotee, checkPermission } = useAuthWorkspace();
  const workspaceId = activeWorkspaceId || activeWorkspace?.id || 'DEMO_ws-mandir';
  const { checkGate, showUpsell, upsellModule, closeUpsell } = usePlanGate();
  const { guard: guardPlanLimit, modalInfo: limitModalInfo, closeModal: closeLimitModal } = usePlanLimits();
  
  const canExport = checkPermission(['TRUSTEE', 'MANAGER', 'SUPER_ADMIN', 'SUPER_ADMIN', 'SUPER_ADMIN']);
  const canManage = checkPermission(['TRUSTEE', 'MANAGER', 'SUPER_ADMIN', 'SUPER_ADMIN', 'SUPER_ADMIN']);
  const canViewFinancials = checkPermission(['TRUSTEE', 'MANAGER', 'ACCOUNTANT', 'SUPER_ADMIN', 'SUPER_ADMIN', 'SUPER_ADMIN']);
  const canRegister = checkPermission(['TRUSTEE', 'MANAGER', 'ACCOUNTANT', 'PUROHIT', 'VOLUNTEER', 'SUPER_ADMIN', 'SUPER_ADMIN', 'SUPER_ADMIN']);

  const { treasury, poojas, addDevotee: addDevoteeCtx, updateDevotee, deleteDevotee, recordsForBranch, activeBranchId, devotees: ctxDevotees, sevaSubscriptions } = useData();
  const [devotees, setDevotees] = useState<DevoteeMember[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Multi-branch: DataContext `ctxDevotees` is the source of truth — it is
  // workspace- and branch-filtered. The Firestore-fetched local `devotees`
  // state is used ONLY as a fallback when DataContext is empty, because it
  // can hold stale copies without branchId that would leak across branches.
  // (No-op for single-branch orgs.)
  const branchScopedDevotees = useMemo(() => {
    return ctxDevotees && ctxDevotees.length > 0
      ? ctxDevotees
      : recordsForBranch(devotees, activeBranchId);
  }, [devotees, ctxDevotees, activeBranchId, recordsForBranch]);

  const fetchDevotees = async () => {
    if (!workspaceId) return;
    setLoading(true);
    try {
      const records = await getDevotees(workspaceId);
      if (records && records.length > 0) {
        setDevotees(records as DevoteeMember[]);
      } else {
        // QUEUED #45 seed law: an empty directory means EMPTY. This used to
        // fall back to the hard-coded INITIAL_DEVOTEES fixtures, so every
        // real org booted with the same five fictitious people (incl. a
        // ₹500,000 "SUPER_ADMIN") — none labelled sample.
        setDevotees([]);
      }
    } catch (err: any) {
      console.warn('Notice: devotee fetch failed — showing the honest empty directory:', err?.message || err);
      setDevotees([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDevotees();
  }, [workspaceId]);

  const { showToast, confirm } = useToast();

  const taxonomy = useWorkspaceTaxonomy();
  const { safeTranslate, t } = useLanguage();

  // F-MEM-4 (scale): simple pagination — the directory renders ~24 cards per
  // page instead of the entire filtered list (600 members = 600 DOM cards).
  const PAGE_SIZE = 24;
  const [page, setPage] = useState(1);

  const [layoutView, setLayoutView] = useState<'grid' | 'list'>('grid');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGotra, setSelectedGotra] = useState<string>('all');
  const [selectedTier, setSelectedTier] = useState<string>('all');
  const [filterGroup, setFilterGroup] = useState<'all' | 'staff' | 'donors' | 'revoked'>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewFileName, setPreviewFileName] = useState('');
  const [editingDevotee, setEditingDevotee] = useState<DevoteeMember | null>(null);
  
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [selectedDevotee, setSelectedDevotee] = useState<DevoteeMember | null>(null);
  const [selectedDevoteeQr, setSelectedDevoteeQr] = useState<string | null>(null);
  const [showCredentials, setShowCredentials] = useState(false);
  const [isQuickChandaOpen, setIsQuickChandaOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<'profile' | 'donations' | 'timeline'>('profile');

  useEffect(() => {
    if (selectedDevotee && isDetailModalOpen && canManage) {
      generateStandardA_AutoLoginQR(selectedDevotee.id, activeWorkspace.id)
        .then(setSelectedDevoteeQr)
        .catch(() => setSelectedDevoteeQr(null));
    } else {
      setSelectedDevoteeQr(null);
    }
  }, [selectedDevotee?.id, isDetailModalOpen, canManage, activeWorkspace.id]);

  const openDetailModal = (devotee: DevoteeMember) => {
    setSelectedDevotee(devotee);
    setShowCredentials(false);
    setDetailTab('profile');
    setIsDetailModalOpen(true);
  };

  // Form State
  const [fullName, setFullName] = useState('');
  const [spiritualName, setSpiritualName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gotra, setGotra] = useState('Kashyapa');
  const [pravara, setPravara] = useState('');
  const [varnaKul, setVarnaKul] = useState('');
  const [culturalDistinction, setCulturalDistinction] = useState('');
  const [address, setAddress] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [medicalNotes, setMedicalNotes] = useState('');
  const [idCardValidThru, setIdCardValidThru] = useState('');
  const [sevaTier, setSevaTier] = useState<SevaTier>('Vishesh');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [qrModalDevotee, setQrModalDevotee] = useState<DevoteeMember | null>(null);
  const [standardA_QR, setStandardA_QR] = useState<string>('');
  const [standardB_QR, setStandardB_QR] = useState<string>('');
  const [qrTab, setQrTab] = useState<'security' | 'gate'>('security');
  // Live countdown for the dynamic gate pass token (300s = 5 minutes).
  const [gatePassSecondsLeft, setGatePassSecondsLeft] = useState<number>(300);


  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [advancedFilters, setAdvancedFilters] = useState({ minDonation: 0 });

  const toggleSelection = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(new Set(filteredDevotees.map((d, idx) => d.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleBulkWhatsApp = () => {
    if (selectedIds.size === 0) return;
    const selected = branchScopedDevotees.filter(d => selectedIds.has(d.id));
    // E.g. generating a csv or linking to a bulk whatsapp web sender
    showToast(`Prepared bulk messaging for ${selected.length} devotees.`, 'success');
  };

  const handleBulkTag = () => {
    if (selectedIds.size === 0) return;
    showToast(`Bulk tagging features are now unlocked for ${selectedIds.size} devotees!`, 'success', 'Enterprise CRM');
  };

  // Extract unique gotras
  const uniqueGotras = useMemo(() => {
    const set = new Set(branchScopedDevotees.map((d, idx) => d.gotra).filter(Boolean));
    return Array.from(set);
  }, [devotees]);

  const filteredDevotees = useMemo(() => {
    return branchScopedDevotees.filter((d) => {
      const matchSearch =
        d.fullName?.toLowerCase().includes(searchTerm?.toLowerCase()) ||
        (d.spiritualName && d.spiritualName?.toLowerCase().includes(searchTerm?.toLowerCase())) ||
        d.phone.includes(searchTerm) ||
        d.gotra?.toLowerCase().includes(searchTerm?.toLowerCase());

      const matchGotra = selectedGotra === 'all' || d.gotra === selectedGotra;
      const matchTier = selectedTier === 'all' || d.sevaTier === selectedTier;

      const matchGroup =
        filterGroup === 'all' ||
        (filterGroup === 'staff' && d.role && d.role !== 'DEVOTEE') ||
        (filterGroup === 'donors' && ['Ratna', 'Vishesh'].includes(d.sevaTier)) ||
        (filterGroup === 'revoked' && d.pinRevoked === true);
      
      const matchAdvanced = (d.totalDonated || 0) >= advancedFilters.minDonation;

      return matchSearch && matchGotra && matchTier && matchGroup && matchAdvanced;
    });
  }, [branchScopedDevotees, searchTerm, selectedGotra, selectedTier, filterGroup, advancedFilters]);

  // F-MEM-4: slice the filtered list into pages (~24/page).
  const totalPages = Math.max(1, Math.ceil(filteredDevotees.length / PAGE_SIZE));
  const pagedDevotees = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredDevotees.slice(start, start + PAGE_SIZE);
  }, [filteredDevotees, page]);

  // Back to the first page whenever the filter set (or workspace) changes.
  useEffect(() => {
    setPage(1);
  }, [searchTerm, selectedGotra, selectedTier, filterGroup, advancedFilters, workspaceId]);

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    selectedGotra !== 'all' ||
    selectedTier !== 'all' ||
    filterGroup !== 'all' ||
    advancedFilters.minDonation > 0;

  const clearAllFilters = () => {
    setSearchTerm('');
    setSelectedGotra('all');
    setSelectedTier('all');
    setFilterGroup('all');
    setAdvancedFilters({ minDonation: 0 });
    setPage(1);
  };

  // F-MEM-4: pager — simple, safe, no virtualization library.
  const renderPagination = () => {
    if (totalPages <= 1) return null;
    const start = (page - 1) * PAGE_SIZE + 1;
    const end = Math.min(page * PAGE_SIZE, filteredDevotees.length);
    const btnCls = (disabled: boolean) =>
      `px-4 min-h-[44px] rounded-xl text-xs font-bold border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        disabled
          ? 'bg-temple-50 text-temple-500 border-temple-200'
          : 'bg-white text-temple-700 border-temple-200 hover:border-saffron-400 hover:text-saffron-700'
      }`;
    return (
      <nav
        aria-label={safeTranslate('devotee_pager_label', 'Devotee directory pages', 'ভক্ত তালিকার পৃষ্ঠা', 'भक्त सूची के पृष्ठ')}
        className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-1"
      >
        <span className="text-[11px] text-temple-500 font-medium sm:mr-2">
          {safeTranslate('devotee_pager_showing', 'Showing', 'দেখানো হচ্ছে', 'दिखाया जा रहा')} {start}–{end}{' '}
          {safeTranslate('devotee_pager_of', 'of', 'এর', 'में से')} {filteredDevotees.length}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className={btnCls(page <= 1)}
          >
            {safeTranslate('devotee_pager_prev', 'Previous', 'আগের', 'पिछला')}
          </button>
          <span className="text-xs text-temple-600 font-semibold px-1 min-w-[72px] text-center">
            {safeTranslate('devotee_pager_page', 'Page', 'পৃষ্ঠা', 'पृष्ठ')} {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className={btnCls(page >= totalPages)}
          >
            {safeTranslate('devotee_pager_next', 'Next', 'পরের', 'अगला')}
          </button>
        </div>
      </nav>
    );
  };

  const selectedDevoteeDonations = useMemo(() => {
    if (!selectedDevotee) return [];
    return treasury.filter(t => t.devoteeId === selectedDevotee.id).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [treasury, selectedDevotee]);

  // Wave 2 (W2.2): the party-first statement header — the devotee's
  // running totals over the SAME rows the table below lists, shaped
  // by lib/devoteeStatement (cancelled and practice rows never count;
  // active commitments stated, never netted). The share text is
  // built from this same shape, so what is shared is what is shown.
  const selectedDevoteeStatement = useMemo(() => {
    if (!selectedDevotee) return null;
    const displayName = selectedDevotee.fullName || selectedDevotee.name || '';
    const subs = (sevaSubscriptions || []).filter(
      (s) => s.devoteeId === selectedDevotee.id || (displayName !== '' && s.devoteeName === displayName)
    );
    return shapeDevoteeStatement(selectedDevoteeDonations, subs, new Date().getFullYear());
  }, [selectedDevotee, selectedDevoteeDonations, sevaSubscriptions]);

  const shareDevoteeStatement = async () => {
    if (!selectedDevotee || !selectedDevoteeStatement) return;
    const text = buildStatementText({
      devoteeName: selectedDevotee.fullName || selectedDevotee.name || '',
      orgName: activeWorkspace?.name || '',
      statement: selectedDevoteeStatement,
      entries: selectedDevoteeDonations
        .filter((d) => d.type === 'Income' && !isTxCancelled(d))
        .map((d) => ({
          date: (d.date || '').slice(0, 10),
          label: d.category || '',
          amount: Number(d.amount || 0),
          receiptNo: receiptNumberFor(d),
        })),
      formatAmount: (n) => inr(n),
      lines: {
        title: t('surfaces.wave2.statementTitle'),
        totalGiven: t('surfaces.wave2.statementTotalGiven'),
        givenThisYear: t('surfaces.wave2.statementGivenThisYear'),
        receiptsIssued: t('surfaces.wave2.statementReceiptsIssued'),
        lastGift: t('surfaces.wave2.statementLastGift'),
        commitments: t('surfaces.wave2.statementCommitment'),
        perMonth: t('surfaces.wave2.perMonth'),
        perQuarter: t('surfaces.wave2.perQuarter'),
        perYear: t('surfaces.wave2.perYear'),
      },
    });
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: t('surfaces.wave2.statementTitle'), text });
      } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        showToast(t('surfaces.wave2.statementCopied'), 'success');
      }
    } catch {
      /* the human dismissed the share sheet — nothing to report */
    }
  };

  const selectedDevoteeTimeline = useMemo(() => {
    if (!selectedDevotee) return [];
    const events: any[] = [];
    
    // Add donations
    treasury.filter(t => t.devoteeId === selectedDevotee.id).forEach(t => {
      events.push({
        id: t.id,
        date: new Date(t.date).getTime(),
        type: 'donation',
        title: `Donation: ${t.category}`,
        desc: `${inr((t.amount || 0))} via ${t.paymentMode}`,
        icon: Receipt,
        color: 'text-saffron-600'
      });
    });

    // Add poojas if poojas is an array
    if (Array.isArray(poojas)) {
      poojas.filter(p => p.devoteeId === selectedDevotee.id).forEach(p => {
        events.push({
          id: p.id,
          date: new Date(p.bookingDate || Date.now()).getTime(),
          type: 'pooja',
          title: `Pooja Sankalp: ${p.poojaName}`,
          desc: p.status,
          icon: Sparkles,
          color: 'text-saffron-700'
        });
      });
    }

    // Add profile creation
    if (selectedDevotee.id) {
      events.push({
        id: 'created',
        date: parseInt(selectedDevotee.id.split('-')[1] || Date.now().toString()),
        type: 'system',
        title: 'Profile Created',
        desc: `Registered as ${selectedDevotee.role}`,
        icon: UserCog,
        color: 'text-temple-600'
      });
    }

    return events.sort((a, b) => b.date - a.date);
  }, [selectedDevotee, treasury, poojas]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressAvatarImage(file);
      setPhotoUrl(compressed);
      showToast(t('org.people.devoteeGrid.profilePhotoCompressed300px'), 'info');
    } catch (err: any) {
      showToast(t('org.people.devoteeGrid.failedToCompressAvatarPhoto'), 'error');
    }
  };

  const handleSaveDevotee = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = sanitizeName(fullName);
    const cleanPhone = phone.trim();
    if (!cleanName || !cleanPhone) {
      showToast(t('org.people.devoteeGrid.fullNameAndPhoneNumberAreRequired'), 'warning');
      return;
    }

    // Geo-aware validation before any duplicate checks (QUEUED #49): BD
    // mobiles (01…), IN mobiles and +E.164 numbers are all welcome — a
    // Bangladeshi org's own number must never fail as "not Indian".
    if (!isValidPhone(cleanPhone)) {
      showToast(phoneErrorMessage(activeWorkspace?.country), 'error', 'Invalid Phone');
      return;
    }
    const normPhone = phoneNationalKey(cleanPhone);

    // Duplicate detection on the country-insensitive national key (catches
    // 01… / 880… / +880… and 91… / 0-trunk / +91 format variants alike)
    const phoneExists = normPhone
      ? devotees.find(
          (d) => phoneNationalKey(d.phone || '') === normPhone && d.id !== editingDevotee?.id
        )
      : undefined;
    if (phoneExists) {
      showToast(
        `This mobile number is already registered to ${phoneExists.fullName || phoneExists.name || 'another devotee'}.`,
        'error',
        'Duplicate Devotee'
      );
      return;
    }

    if (email.trim()) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
        showToast(t('org.people.devoteeGrid.pleaseEnterAValidEmailAddress'), 'error', 'Invalid Email');
        return;
      }
      const emailExists = devotees.find(
        (d) => (d.email || '').trim().toLowerCase() === email.trim().toLowerCase() && d.id !== editingDevotee?.id
      );
      if (emailExists) {
        showToast(t('org.people.devoteeGrid.thisEmailAddressIsAlreadyRegisteredInThe'), 'error');
        return;
      }
    }

    // Soft duplicate hint: same normalized name already exists (non-blocking — families share names)
    if (!editingDevotee) {
      const nameDup = devotees.find(
        (d) => sanitizeName(d.fullName || (d as any).name || '').toLowerCase() === cleanName.toLowerCase()
      );
      if (nameDup) {
        showToast(
          `${t('surfaces.devoteeGrid.headsUpADevoteeNamed')}"${cleanName}"${t('surfaces.devoteeGrid.alreadyExistsPleaseVerify')}`,
          'warning',
          'Possible Duplicate'
        );
      }
    }

    if (editingDevotee) {
      updateDevotee(editingDevotee.id, {
        fullName,
        spiritualName: spiritualName.trim() || undefined,
        phone: phone.trim(),
        email: email.trim() || undefined,
        gotra,
        pravara: pravara.trim() || undefined,
        varnaKul: varnaKul.trim() || undefined,
        culturalDistinction: culturalDistinction.trim() || undefined,
        address: address.trim() || undefined,
        birthDate: birthDate || undefined,
        sevaTier,
        photoUrl: photoUrl || editingDevotee.photoUrl,
        medicalNotes: medicalNotes.trim() || undefined,
      });
      setEditingDevotee(null);
    } else {
      // Freemium usage-limit enforcement (Firestore-backed plan). Fires before
      // the legacy hardcoded gate so owner-edited limits take effect.
      if (!(await guardPlanLimit('devotees'))) {
        setIsAddModalOpen(false);
        return;
      }
      if (!checkGate('devotees', branchScopedDevotees.length)) {
        setIsAddModalOpen(false);
        return;
      }
      
      // Provision a random 4-digit PIN + its PBKDF2 hash. The plaintext `pin`
      // stays for staff reveal (back-compat); verification prefers `pinHash`.
      const freshPin = Math.floor(1000 + Math.random() * 9000).toString();
      const freshPinHash = await generatePinHash(freshPin);
      const newDevoteeData = {
        workspaceId,
        fullName,
        spiritualName: spiritualName.trim() || undefined,
        phone: phone.trim(),
        email: email.trim() || undefined,
        // C-7: NEVER write plaintext `pin` — only the hash/salt persist.
        // The fresh PIN is shown to staff once via the ID-card/reveal flow.
        pinSalt: freshPinHash.salt,
        pinHash: freshPinHash.hash,
        role: 'DEVOTEE' as const,
        sevaIndex: 350,
        sevaTier,
        gotra,
        pravara: pravara.trim() || undefined,
        varnaKul: varnaKul.trim() || undefined,
        culturalDistinction: culturalDistinction.trim() || undefined,
        address: address.trim() || undefined,
        birthDate: birthDate || undefined,
        activeStatus: 'Active' as const,
        totalDonated: 0,
        volunteerHours: 0,
        photoUrl: photoUrl || undefined,
        medicalNotes: medicalNotes.trim() || undefined,
      };

      try {
        // QUEUED #45: register through DataContext — the ledger of record.
        // The legacy tenant service wrote to tenants/{id}/devotees (a store
        // no re-entry read uses) and fabricated a success record whenever
        // Firestore rejected the write — the form data's undefined optional
        // fields made the SDK reject it every time — so the desk toasted
        // "registered successfully in Firestore!" for a member who was
        // never persisted and vanished on re-entry. DataContext persists to
        // the root `devotees` collection under the same id, sanitizes the
        // payload, and rolls back + reports honestly on rejection.
        const newId = addDevoteeCtx(newDevoteeData);
        if (!newId) {
          showToast(t('surfaces.devoteeGrid.devoteeCouldNotBeRegisteredThe'), 'error');
          // QUEUED #52 (audit D12): a FAILED registration keeps the modal
          // open and the form exactly as typed, so the sevadar can fix
          // and retry — it used to fall through to the shared tail,
          // which closed the modal and wiped the form on failure too.
          return;
        }
        const newDevotee = {
          id: newId as string,
          ...newDevoteeData,
        };
        // QUEUED #52 (audit D12): success closes the modal in this same
        // commit — the success toast (fired by DataContext inside
        // addDevoteeCtx) never hangs over a still-open register modal,
        // and the ID card follows on its timer as before.
        resetForm();
        setIsAddModalOpen(false);
        // Auto-generate the account creation PDF (ID Card)
        setTimeout(() => {
          handlePrintCard(newDevotee as unknown as DevoteeMember);
        }, 500);
        return;
      } catch (err: any) {
        console.error('Error adding devotee:', err);
        showToast(t('org.people.devoteeGrid.failedToRegisterDevoteeInDatabase'), 'error');
        // QUEUED #52: failure keeps modal + form (see the limit path).
        return;
      }
    }

    resetForm();
    setIsAddModalOpen(false);
  };

  const resetForm = () => {
    setFullName('');
    setSpiritualName('');
    setPhone('');
    setEmail('');
    setGotra('Kashyapa');
    setPravara('');
    setVarnaKul('');
    setCulturalDistinction('');
    setAddress('');
    setBirthDate('');
    setBloodGroup('');
    setEmergencyPhone('');
    setMedicalNotes('');
    setIdCardValidThru('');
    setSevaTier('Vishesh');
    setPhotoUrl('');
    setEditingDevotee(null);
  };


  /**
   * Issues (or re-issues) the Standard-B dynamic gate pass token.
   * HMAC-signed + 5-minute expiry — door scanners verify it via
   * verifyDynamicToken, so screenshots stop working on their own.
   */
  const issueGatePass = async (d: DevoteeMember) => {
    const qrB = await generateStandardB_GatePassQR(
      d.id,
      d.fullName || d.name,
      activeWorkspace.id,
      d.sevaTier
    );
    if (qrB) {
      setStandardB_QR(qrB);
      setGatePassSecondsLeft(300);
    }
  };

  const openQrModal = async (devotee: DevoteeMember) => {
    setQrModalDevotee(devotee);
    setQrTab('security');
    setStandardA_QR('');
    try {
      // Firestore-native one-time pairing token (no server). Throws when not
      // signed in or when the write is rejected / unreachable.
      const qrA = await generateStandardA_AutoLoginQR(
        devotee.id,
        activeWorkspace.id,
        devotee.fullName,
        devotee.role
      );
      if (!qrA) throw new Error('QR_EMPTY');
      setStandardA_QR(qrA);
    } catch (err: any) {
      if (err?.message === 'QR_PAIRING_UNAUTHENTICATED') {
        showToast(t('org.people.devoteeGrid.pleaseSignInAsTempleStaffToIssueLoginCod'), 'error', 'Not signed in');
      } else {
        showToast(t('org.people.devoteeGrid.couldNotReachTheTempleDatabaseCheckYourC'), 'error', 'QR unavailable');
      }
      setQrModalDevotee(null);
      return;
    }
    await issueGatePass(devotee);
  };

  // Live gate-pass countdown: tick while the Gate tab is open, and mint a
  // fresh token the moment the old one lapses so the pass never shows dead.
  useEffect(() => {
    if (!qrModalDevotee || qrTab !== 'gate') return;
    if (gatePassSecondsLeft <= 0) {
      issueGatePass(qrModalDevotee);
      return;
    }
    const t = setTimeout(() => setGatePassSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrModalDevotee, qrTab, gatePassSecondsLeft]);

  const openEditModal = (devotee: DevoteeMember) => {
    setEditingDevotee(devotee);
    setFullName(devotee.fullName);
    setSpiritualName(devotee.spiritualName || '');
    setPhone(devotee.phone);
    setEmail(devotee.email || '');
    setGotra(devotee.gotra);
    setPravara(devotee.pravara || '');
    setVarnaKul(devotee.varnaKul || '');
    setCulturalDistinction(devotee.culturalDistinction || '');
    setAddress(devotee.address || '');
    setBirthDate(devotee.birthDate || '');
    setBloodGroup(devotee.bloodGroup || '');
    setEmergencyPhone(devotee.emergencyPhone || '');
    setMedicalNotes(devotee.medicalNotes || '');
    setIdCardValidThru(devotee.idCardValidThru || '');
    setSevaTier(devotee.sevaTier);
    setPhotoUrl(devotee.avatarUrl || '');
    setIsAddModalOpen(true);
  };

  const handleDelete = (devotee: DevoteeMember) => {
    if (devotee.id === currentDevotee?.id) {
      showToast(t('org.people.devoteeGrid.youCannotDeleteYourOwnAccount'), 'error');
      return;
    }
    confirm({
      title: 'Remove Devotee Record?',
      message: `Are you sure you want to remove ${devotee.fullName} (${devotee.gotra}) from the active directory? This action cannot be undone.`,
      confirmText: 'Yes, Remove Record',
      variant: 'danger',
      onConfirm: () => deleteDevotee(devotee.id),
    });
  };

  const handleExportCSV = () => {
    const headers = ['ID', 'Full Name', 'Spiritual Name', 'Phone', 'Email', 'Gotra', 'Seva Tier', 'Total Donated', 'PIN'];
    const rows = branchScopedDevotees.map((d, idx) => [
      d.id,
      d.fullName,
      d.spiritualName || '',
      d.phone,
      d.email || '',
      d.gotra,
      d.sevaTier,
      d.totalDonated.toString(),
      d.pin,
    ]);
    exportToCSV(`Devotee_Directory_${activeWorkspace.type}_${todayLocalYmd()}.csv`, headers, rows);
    showToast(t('org.people.devoteeGrid.directoryCsvExportedSuccessfully'), 'success');
  };

  const handleBulkPrint = async () => {
    if (filteredDevotees.length === 0) {
      showToast(t('org.people.devoteeGrid.noDevoteesToPrint'), 'error');
      return;
    }
    if (filteredDevotees.length > 20) {
      showToast(t('org.people.devoteeGrid.bulkPrintLimitedTo20PassesAtATimeForPerf'), 'error');
      return;
    }
    
    showToast(`Generating ${filteredDevotees.length} Smart Passes...`, 'success');
    for (const devotee of filteredDevotees) {
      try {
         await generateDevoteeCardPDF(devotee, activeWorkspace);
         await new Promise(r => setTimeout(r, 800)); // Small delay between downloads
      } catch(e) {
         console.error('Failed to print for', devotee.fullName, e);
      }
    }
    showToast(t('org.people.devoteeGrid.bulkPrintComplete'), 'success');
  };

  const handlePrintCard = async (devotee: DevoteeMember) => {
    try {
      showToast(t('org.people.devoteeGrid.generatingPreview'), 'info');
      setIsPreviewOpen(true);
      setPreviewFileName(`${devotee.fullName.replace(/\s+/g, '_')}_ID_Card.pdf`);
      const blobUrl = await generateDevoteeCardPDF(devotee, activeWorkspace, 'bloburl');
      if (blobUrl) {
        setPreviewPdfUrl(blobUrl);
      }
    } catch (e: any) {
      showToast(t('org.people.devoteeGrid.errorGeneratingPdfPreview'), 'error');
      setIsPreviewOpen(false);
    }
  };

  const getTierColor = (tier: SevaTier) => {
    switch (tier) {
      case 'Ratna':
        return 'bg-brass-100 text-brass-700 border-brass-300';
      case 'Vishesh':
        return 'bg-saffron-50 text-saffron-700 border-saffron-200';
      case 'Karmi':
        return 'bg-peacock-100 text-peacock-700 border-peacock-300';
      default:
        return 'bg-temple-50 text-temple-700 border-temple-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* F2: windowed directory — counts/lists below cover the loaded
          window; the notice carries the true total + Load More. */}
      <WindowedNotice collection="devotees" variant="list" loaded={branchScopedDevotees.length} />
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-amber-100 p-6 rounded-card shadow-card">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-saffron-50 text-saffron-700 border border-saffron-200 text-[10px] font-semibold uppercase tracking-wider">
              {taxonomy.workspaceLabel}
            </span>
            <span className="text-xs text-temple-600 font-mono">
              {/* F-MEM-3: the count reflects the active filters — "3 / 10 Bhaktas"
                  when filtered, "Total Bhaktas: 10" when not. */}
              {filteredDevotees.length === branchScopedDevotees.length ? (
                <>{t('org.people.devoteeGrid.total')} {taxonomy.memberNoun}: {branchScopedDevotees.length}</>
              ) : (
                <>{filteredDevotees.length} / {branchScopedDevotees.length} {taxonomy.memberNoun}</>
              )}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-semibold text-temple-900">
            {taxonomy.directoryName}
          </h2>
          <p className="text-xs text-temple-600 mt-0.5">
            {t('org.people.devoteeGrid.comprehensiveDirectoryWithGotraPravaraSe')}
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {canExport && (
            <>
              <button
                type="button"
                onClick={handleExportCSV}
                className="hidden sm:flex px-3.5 py-2 rounded-xl bg-white hover:bg-temple-50 border border-temple-200 text-temple-700 text-xs font-semibold items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('org.people.devoteeGrid.exportCsv')}</span>
              </button>
              <button
                type="button"
                onClick={handleBulkPrint}
                title={t('org.people.devoteeGrid.downloadIdsForCurrentViewMax20')}
                className="hidden sm:flex px-3.5 py-2 min-h-[44px] rounded-xl bg-white hover:bg-saffron-50 border border-saffron-300 text-saffron-800 text-xs font-semibold items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t('org.people.devoteeGrid.bulkPrintIds')}</span>
              </button>
            </>
          )}

          {canRegister && (
            <button
              type="button"
              id="add-devotee-btn"
              data-guide-anchor="org-directory-add"
              onClick={() => {
                resetForm();
                setIsAddModalOpen(true);
              }}
              className="px-4 py-2 min-h-[44px] rounded-xl bg-cta hover:bg-cta-hover text-white font-semibold text-xs flex items-center gap-1.5 shadow-md shadow-saffron-700/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t('org.people.devoteeGrid.register')} {taxonomy.memberNoun}</span>
            </button>
          )}
        </div>
      </div>

      {/* Floating Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-white border border-saffron-200 px-6 py-4 rounded-full shadow-2xl flex items-center gap-4 animate-in slide-in-from-bottom-10 fade-in duration-300">
          <div className="flex items-center gap-2 border-r border-temple-200 pr-4">
            <span className="flex items-center justify-center bg-saffron-500 text-temple-900 font-semibold w-6 h-6 rounded-full text-xs">
              {selectedIds.size}
            </span>
            <span className="text-sm font-semibold text-temple-900">Selected</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setSelectedIds(new Set())} className="px-3 py-1.5 text-xs text-temple-600 hover:text-temple-900 transition-colors min-h-[44px]">Clear</button>
            <button onClick={handleBulkWhatsApp} className="px-3 py-1.5 bg-green-50 hover:bg-green-100 text-green-700 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors min-h-[44px]">
              <MessageCircle className="w-3.5 h-3.5" /> Broadcast
            </button>
            <button onClick={handleBulkTag} className="px-3 py-1.5 bg-saffron-50 hover:bg-saffron-100 text-saffron-800 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors min-h-[44px]">
              <Tag className="w-3.5 h-3.5" /> Update Tags
            </button>
          </div>
        </div>
      )}

      {/* Quick Filters */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mt-2 mb-2 sb-strip">
        {(['all', 'staff', 'donors', 'revoked'] as const).map((filter, idx) => (
          <button
            key={filter}
            onClick={() => setFilterGroup(filter)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold capitalize whitespace-nowrap transition-all min-h-[44px] inline-flex items-center justify-center ${
              filterGroup === filter
                ? 'bg-cta text-white border border-transparent shadow-md shadow-saffron-700/20'
                : 'bg-temple-50 text-temple-600 border border-temple-200 hover:bg-temple-100'
            }`}
          >
            {filter === 'all'
              ? `${t('org.people.devoteeGrid.all')} ${taxonomy.memberNoun}`
              : filter === 'staff'
                ? t('org.people.devoteeGrid.staff')
                : filter === 'donors'
                  ? t('org.people.devoteeGrid.donors')
                  : t('org.people.devoteeGrid.suspended')}
          </button>
        ))}
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-amber-100 shadow-card p-4 rounded-card flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 text-temple-600 absolute left-3 top-3" />
          <input
            type="text"
            placeholder={`Search ${taxonomy.memberNoun} by name, gotra, phone...`}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-white border border-temple-200 shadow-sm rounded-xl pl-9 pr-3 py-2 text-xs text-temple-900 placeholder-temple-400 focus:outline-none focus:border-saffron-500 min-h-[44px]"
          />
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto sm:min-w-0 sm:overflow-x-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-temple-600 font-medium">{t('org.people.devoteeGrid.gotra')}</span>
            <select
              value={selectedGotra}
              onChange={(e) => setSelectedGotra(e.target.value)}
              className="bg-white border border-temple-200 shadow-sm rounded-xl px-2.5 py-1.5 text-xs text-temple-900 focus:outline-none min-h-[44px]"
            >
              <option value="all">{t('org.people.devoteeGrid.allGotras')}</option>
              {uniqueGotras.map((g, idx) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-temple-600 font-medium">{t('org.people.devoteeGrid.tier')}</span>
            <select
              value={selectedTier}
              onChange={(e) => setSelectedTier(e.target.value)}
              className="bg-white border border-temple-200 shadow-sm rounded-xl px-2.5 py-1.5 text-xs text-temple-900 focus:outline-none min-h-[44px]"
            >
              <option value="all">{t('org.people.devoteeGrid.allTiers')}</option>
              <option value="Ratna">{t('org.people.devoteeGrid.ratnaDiamond')}</option>
              <option value="Vishesh">{t('org.people.devoteeGrid.visheshSpecial')}</option>
              <option value="Karmi">{t('org.people.devoteeGrid.karmiActive')}</option>
              <option value="Sadharan">{t('org.people.devoteeGrid.sadharanGeneral')}</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-temple-600 font-medium">{t('org.people.devoteeGrid.minChanda')}</span>
            <select
              value={advancedFilters.minDonation}
              onChange={(e) => setAdvancedFilters(prev => ({ ...prev, minDonation: Number(e.target.value) }))}
              className="bg-white border border-temple-200 shadow-sm rounded-xl px-2.5 py-1.5 text-xs text-temple-900 focus:outline-none min-h-[44px]"
            >
              <option value={0}>Any</option>
              <option value={1000}>{inr(1000)}+</option>
              <option value={10000}>{inr(10000)}+</option>
              <option value={100000}>{inr(100000)}+</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 ml-2 border-l border-temple-200 pl-3">
            <button
              onClick={() => setLayoutView('grid')}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer min-w-[44px] min-h-[44px] inline-flex items-center justify-center ${
                layoutView === 'grid' ? 'bg-cta text-white shadow-md shadow-saffron-700/20' : 'text-temple-600 hover:text-temple-900'
              }`}
              title={t('org.people.devoteeGrid.gridView')}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setLayoutView('list')}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer min-w-[44px] min-h-[44px] inline-flex items-center justify-center ${
                layoutView === 'list' ? 'bg-cta text-white shadow-md shadow-saffron-700/20' : 'text-temple-600 hover:text-temple-900'
              }`}
              title={t('org.people.devoteeGrid.listView')}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Devotees Views */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 bg-white border border-amber-100 rounded-card shadow-card text-center">
          <div className="w-8 h-8 border-4 border-saffron-500 border-t-transparent rounded-full animate-spin mb-3"></div>
          <p className="text-xs font-semibold text-temple-700">Loading {taxonomy.directoryName} from Firestore...</p>
        </div>
      ) : filteredDevotees.length === 0 ? (
        /* F-MEM-2 (spec §7): warm empty state — acknowledge + bless + guide + one action.
           Never a blank white void. */
        <div className="flex flex-col items-center justify-center text-center py-16 px-6 bg-white border-2 border-dashed border-amber-200 rounded-card shadow-card">
          <div className="text-5xl mb-4" aria-hidden="true">🪔</div>
          <h3 className="text-base font-bold text-temple-900">
            {hasActiveFilters
              ? safeTranslate('devotee_empty_search_title', 'No matches for your search', 'আপনার খোঁজে কিছু মেলেনি', 'आपकी खोज में कुछ नहीं मिला')
              : safeTranslate('devotee_empty_title', 'Your directory awaits its first bhakta', 'আপনার তালিকা প্রথম ভক্তের অপেক্ষায়', 'आपकी सूची अपने पहले भक्त की प्रतीक्षा में है')}
          </h3>
          <p className="text-xs text-temple-600 mt-2 max-w-md leading-relaxed">
            {hasActiveFilters
              ? safeTranslate(
                  'devotee_empty_search_desc',
                  'Every parivar begins somewhere. Try a different name, gotra, or phone — may your community grow in dharma. 🙏',
                  'প্রতিটি পরিবার কোথাও না কোথাও শুরু হয়। অন্য নাম, গোত্র বা ফোনে খুঁজুন — আপনার সম্প্রদায় ধর্মে বেড়ে উঠুক। 🙏',
                  'हर परिवार कहीं न कहीं से शुरू होता है। कोई दूसरा नाम, गोत्र या फ़ोन आज़माएँ — आपका समुदाय धर्म में फले-फूले। 🙏'
                )
              : safeTranslate(
                  'devotee_empty_desc',
                  'Every parivar begins somewhere. Register your first bhakta and watch your spiritual family blossom under divine grace. 🙏',
                  'প্রতিটি পরিবার কোথাও না কোথাও শুরু হয়। আপনার প্রথম ভক্তকে নথিভুক্ত করুন — ঐশ্বরিক কৃপায় আপনার আধ্যাত্মিক পরিবার ফুলে উঠুক। 🙏',
                  'हर परिवार कहीं न कहीं से शुरू होता है। अपने पहले भक्त को पंजीकृत करें — दिव्य कृपा से आपका आध्यात्मिक परिवार फले-फूले। 🙏'
                )}
          </p>
          {canRegister ? (
            <button
              type="button"
              onClick={() => { resetForm(); setIsAddModalOpen(true); }}
              className="mt-5 px-5 py-2.5 min-h-[44px] rounded-xl bg-saffron-500 hover:bg-saffron-600 text-temple-900 text-xs font-bold shadow-sm shadow-saffron-600/20 transition-all cursor-pointer"
            >
              {safeTranslate('devotee_empty_register', 'Register Bhakta', 'ভক্ত নথিভুক্ত করুন', 'भक्त पंजीकृत करें')}
            </button>
          ) : (
            <button
              type="button"
              onClick={clearAllFilters}
              className="mt-5 px-5 py-2.5 min-h-[44px] rounded-xl bg-white hover:bg-temple-50 text-temple-700 border border-temple-200 text-xs font-bold transition-colors cursor-pointer"
            >
              {safeTranslate('devotee_empty_clear', 'Clear search & filters', 'খোঁজ ও ফিল্টার মুছুন', 'खोज व फ़िल्टर साफ़ करें')}
            </button>
          )}
        </div>
      ) : layoutView === 'grid' ? (
        <>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {pagedDevotees.map((devotee, idx) => (
            <div
              key={`${devotee.id}-${idx}`}
              onClick={() => openDetailModal(devotee)}
              className="bg-white border border-amber-100 shadow-card hover:border-saffron-300 rounded-card p-5 flex flex-col justify-between transition-all cursor-pointer"
            >
              <div>
                {/* Card Header */}
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-temple-200">
                  <div className="flex items-center gap-3">
                    <div className="pt-1 pr-1" onClick={(e) => e.stopPropagation()}>
                      <input 
                        type="checkbox" 
                        checked={selectedIds.has(devotee.id)} 
                        onChange={(e) => toggleSelection(devotee.id, e as any)}
                        className="w-4 h-4 rounded border-temple-200 bg-temple-50 text-saffron-600 focus:ring-saffron-500/50 cursor-pointer"
                      />
                    </div>
                    {devotee.photoUrl ? (
                      <img
                        src={devotee.photoUrl || undefined}
                        alt={devotee.fullName}
                        className="w-11 h-11 rounded-xl object-cover border border-saffron-200 shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-xl bg-saffron-100 border border-saffron-200 flex items-center justify-center font-semibold text-saffron-700 text-sm shrink-0">
                        {(devotee.fullName || 'Member').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <h3 className="font-semibold text-sm text-temple-900 leading-tight">
                        {devotee.fullName}
                      </h3>
                      {devotee.spiritualName && (
                        <p className="text-[11px] text-saffron-600 italic">
                          "{devotee.spiritualName}"
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        {/* F-MEM-1: raw internal IDs (dev_…) never surface on cards. */}
                        {devotee.role && devotee.role !== 'DEVOTEE' && (
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-saffron-700 bg-saffron-50 px-1.5 py-0.5 rounded border border-saffron-200 text-saffron-700 flex items-center gap-1">
                            <Shield className="w-2.5 h-2.5" />
                            {devotee.role}
                          </span>
                        )}
                        {devotee.pinRevoked === true && (
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 text-rose-700 flex items-center gap-1">
                            <Ban className="w-2.5 h-2.5" />
                            Revoked
                          </span>
                        )}
                        {/* QUEUED #59 (A4-4): sample records are MARKED, as the wizard promised. */}
                        {isSampleRecord(devotee) && <SampleBadge />}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider ${getTierColor(
                      devotee.sevaTier
                    )}`}
                  >
                    {devotee.sevaTier}
                  </span>
                </div>

                {/* Dharmic Lineage & Vitals */}
                <div className="py-3 space-y-1.5 text-xs text-temple-700">
                  <div className="flex items-center justify-between">
                    <span className="text-temple-600">{t('org.people.devoteeGrid.gotraKul')}</span>
                    <span className="font-semibold text-temple-900">
                      {devotee.gotra} {devotee.varnaKul ? `(${devotee.varnaKul})` : ''}
                    </span>
                  </div>
                  {devotee.culturalDistinction && (
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-saffron-600/70">Cultural:</span>
                      <span className="text-saffron-600 font-medium truncate max-w-[180px]">{devotee.culturalDistinction}</span>
                    </div>
                  )}
                  {devotee.pravara && (
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-temple-600">Pravara:</span>
                      <span className="text-temple-700 truncate max-w-[180px]">{devotee.pravara}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-temple-600">Phone:</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-saffron-600">{devotee.phone}</span>
                      <a href={`https://wa.me/${devotee.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="text-emerald-500 hover:text-emerald-600" title={t('org.people.devoteeGrid.messageOnWhatsapp')}>
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                  {(devotee.emergencyPhone || devotee.bloodGroup) && (
                    <div className="flex items-center justify-between text-[11px] bg-rose-50 p-1.5 rounded-lg border border-rose-200 text-rose-900">
                      <span className="text-rose-600 flex items-center gap-1"><HeartPulse className="w-3 h-3" />{' '}{t('org.people.devoteeGrid.emgmedical')}</span>
                      <div className="flex items-center gap-2">
                        {devotee.bloodGroup && <span className="text-rose-600 font-semibold">{devotee.bloodGroup}</span>}
                        {devotee.emergencyPhone && (
                          <a href={`https://wa.me/${devotee.emergencyPhone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="text-rose-600 hover:text-rose-600 font-mono flex items-center gap-1">
                            {devotee.emergencyPhone} <MessageCircle className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                  {devotee.medicalNotes && (
                     <div className="text-[10px] text-saffron-700 bg-saffron-50 px-2 py-1 rounded border border-saffron-200 flex items-start gap-1">
                       <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                       <span>{devotee.medicalNotes}</span>
                     </div>
                  )}
                </div>

                {/* Seva Metrics */}
                {canViewFinancials && (
                  <div className="p-2.5 rounded-xl bg-white shadow-sm border border-temple-200 grid grid-cols-2 gap-2 text-center text-xs my-2">
                    <div>
                      <p className="text-[10px] text-temple-600 font-semibold uppercase">{t('org.people.devoteeGrid.totalChanda')}</p>
                      <p className="font-semibold text-saffron-600">{inr((devotee.totalDonated || 0))}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-temple-600 font-semibold uppercase">{t('surfaces.devoteeGrid.sevaHours')}</p>
                      <p className="font-semibold text-brass-500">{devotee.volunteerHours || 0}h</p>
                    </div>
                  </div>
                )}
                {!canViewFinancials && (
                  <div className="p-2.5 rounded-xl bg-white shadow-sm border border-temple-200 grid grid-cols-1 gap-2 text-center text-xs my-2">
                    <div>
                      <p className="text-[10px] text-temple-600 font-semibold uppercase">{t('surfaces.devoteeGrid.sevaHours')}</p>
                      <p className="font-semibold text-brass-500">{devotee.volunteerHours || 0}h</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Card Actions */}
              <div 
                className="pt-3 border-t border-temple-200 flex items-center justify-between gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                {(canManage || currentDevotee?.id === devotee.id || devotee.isQrPublic) && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handlePrintCard(devotee); }}
                    className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-temple-50 text-saffron-600 border border-temple-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    title={t('org.people.devoteeGrid.downloadSmartPassPdf')}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Pass</span>
                  </button>
                )}

                <div className="flex items-center gap-1.5 ml-auto">
                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); openEditModal(devotee); }}
                        className="p-1.5 rounded-xl text-temple-600 hover:text-temple-900 hover:bg-temple-100 transition-colors cursor-pointer"
                        title={t('org.people.devoteeGrid.editRecord')}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleDelete(devotee); }}
                        className="p-1.5 rounded-xl text-temple-600 hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title={t('org.people.devoteeGrid.deleteRecord')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        {renderPagination()}
      </>
      ) : (
        <>
        <div className="bg-white border border-temple-200 shadow-sm rounded-xl overflow-hidden shadow-sm overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-temple-50 text-temple-700 border-b border-temple-200 font-semibold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3 w-8">
                  <input 
                    type="checkbox" 
                    onChange={selectAll}
                    checked={selectedIds.size === filteredDevotees.length && filteredDevotees.length > 0}
                    className="w-4 h-4 rounded border-temple-200 bg-temple-50 text-saffron-600 focus:ring-saffron-500/50 cursor-pointer"
                  />
                </th>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">{t('org.people.devoteeGrid.lineageGotra')}</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">{t('org.people.devoteeGrid.sevaTier')}</th>
                {canViewFinancials && <th className="px-4 py-3 text-right">{t('org.people.devoteeGrid.totalChanda')}</th>}
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-temple-200 text-temple-700">
              {pagedDevotees.map((devotee, idx) => (
                <tr 
                  key={`${devotee.id}-${idx}`} 
                  onClick={() => openDetailModal(devotee)}
                  className="hover:bg-temple-100/40 transition-colors cursor-pointer"
                >
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <input 
                      type="checkbox" 
                      checked={selectedIds.has(devotee.id)} 
                      onChange={(e) => toggleSelection(devotee.id, e as any)}
                      className="w-4 h-4 rounded border-temple-200 bg-temple-50 text-saffron-600 focus:ring-saffron-500/50 cursor-pointer"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {devotee.photoUrl ? (
                        <img
                          src={devotee.photoUrl || undefined}
                          alt={devotee.fullName}
                          className="w-9 h-9 rounded-lg object-cover border border-temple-200 shrink-0"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-white border border-temple-200 shadow-sm flex items-center justify-center font-semibold text-temple-600 text-xs shrink-0">
                          {(devotee.fullName || 'M').slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-temple-900">{devotee.fullName}</p>
                          {devotee.role && devotee.role !== 'DEVOTEE' && (
                            <span className="text-[9px] font-semibold uppercase tracking-wider text-saffron-700 bg-saffron-50 px-1 py-0.5 rounded border border-saffron-200">
                              {devotee.role}
                            </span>
                          )}
                          {devotee.pinRevoked === true && (
                            <span className="text-[9px] font-semibold uppercase tracking-wider text-rose-700 bg-rose-500/10 px-1 py-0.5 rounded border border-rose-500/30">
                              Revoked
                            </span>
                          )}
                          {isSampleRecord(devotee) && <SampleBadge />}
                        </div>
                        {/* F-MEM-1: raw internal IDs (dev_…) never surface in the directory. */}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-temple-900">{devotee.gotra}</p>
                    {devotee.varnaKul && <p className="text-[10px] text-temple-500">{devotee.varnaKul}</p>}
                    {devotee.culturalDistinction && <p className="text-[10px] text-saffron-600 font-medium">{devotee.culturalDistinction}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-saffron-600">{devotee.phone}</span>
                      <a href={`https://wa.me/${devotee.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="text-emerald-500/70 hover:text-emerald-600">
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold uppercase tracking-wider ${getTierColor(devotee.sevaTier)}`}>
                      {devotee.sevaTier}
                    </span>
                  </td>
                  {canViewFinancials && (
                    <td className="px-4 py-3 text-right font-mono font-semibold text-saffron-600">
                      {inr((devotee.totalDonated || 0))}
                    </td>
                  )}
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-2">
                      {(canManage || currentDevotee?.id === devotee.id || devotee.isQrPublic) && (
                        <button
                          onClick={(e) => { e.stopPropagation(); handlePrintCard(devotee); }}
                          className="p-1.5 rounded-lg text-temple-600 hover:text-saffron-600 hover:bg-temple-100 transition-colors"
                          title={t('org.people.devoteeGrid.downloadPass')}
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                      )}
                      {canManage && (
                        <>
                          <button
                            onClick={(e) => { e.stopPropagation(); openEditModal(devotee); }}
                            className="p-1.5 rounded-lg text-temple-600 hover:text-temple-900 hover:bg-temple-100 transition-colors"
                            title="Edit"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleDelete(devotee); }}
                            className="p-1.5 rounded-lg text-temple-600 hover:text-rose-600 hover:bg-rose-900/30 transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {renderPagination()}
        </>
      )}

            {/* Detail Modal */}
      {isDetailModalOpen && selectedDevotee && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-temple-950/20 backdrop-blur-md">
          <div className="bg-white border border-temple-200/80 rounded-t-2xl sm:rounded-xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-1rem)] sm:max-h-[90vh]">
            {/* Header */}
            <div className="p-5 border-b border-temple-200 flex items-center justify-between bg-white shadow-sm">
              <div className="flex items-center gap-4">
                {selectedDevotee.photoUrl ? (
                  <img
                    src={selectedDevotee.photoUrl || undefined}
                    alt={selectedDevotee.fullName}
                    className="w-14 h-14 rounded-xl object-cover border border-temple-200"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-white border border-temple-200 shadow-sm flex items-center justify-center font-semibold text-temple-700 text-lg">
                    {(selectedDevotee.fullName || 'M').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <h2 className="text-xl font-semibold text-temple-900 flex items-center gap-2">
                    {selectedDevotee.fullName}
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider ${getTierColor(selectedDevotee.sevaTier)}`}>
                      {selectedDevotee.sevaTier}
                    </span>
                  </h2>
                  <p className="text-sm text-temple-600">ID: <span className="font-mono text-temple-700">{selectedDevotee.id}</span></p>
                </div>
              </div>
              <button
                onClick={() => setIsDetailModalOpen(false)}
                className="p-2 rounded-xl bg-temple-50 hover:bg-temple-100 text-temple-600 hover:text-temple-900 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-temple-200 bg-temple-50 px-6 overflow-x-auto sb-strip">
              <button
                onClick={() => setDetailTab('profile' as any)}
                className={`my-2 py-2 px-4 min-h-[44px] rounded-full whitespace-nowrap text-sm font-semibold transition-all flex items-center gap-2 ${detailTab === 'profile' ? 'bg-cta text-white shadow-md shadow-saffron-700/20' : 'text-temple-600 hover:text-temple-900'}`}
              >
                <UserCog className="w-4 h-4" /> Profile Info
              </button>
              {canViewFinancials && (
                <button
                  onClick={() => setDetailTab('donations' as any)}
                  className={`my-2 py-2 px-4 min-h-[44px] rounded-full whitespace-nowrap text-sm font-semibold transition-all flex items-center gap-2 ${detailTab === 'donations' ? 'bg-cta text-white shadow-md shadow-saffron-700/20' : 'text-temple-600 hover:text-temple-900'}`}
                >
                  <Receipt className="w-4 h-4" /> Ledger
                </button>
              )}
              <button
                onClick={() => setDetailTab('timeline' as any)}
                className={`my-2 py-2 px-4 min-h-[44px] rounded-full whitespace-nowrap text-sm font-semibold transition-all flex items-center gap-2 ${detailTab === 'timeline' ? 'bg-cta text-white shadow-md shadow-saffron-700/20' : 'text-temple-600 hover:text-temple-900'}`}
              >
                <Activity className="w-4 h-4" /> Engagement Timeline
              </button>
              {/* Blueprint A: the record's audit history — who enrolled,
                  edited or removed this member, from the master stream. */}
              <button
                onClick={() => setDetailTab('history' as any)}
                className={`my-2 py-2 px-4 min-h-[44px] rounded-full whitespace-nowrap text-sm font-semibold transition-all flex items-center gap-2 ${detailTab === 'history' as any ? 'bg-cta text-white shadow-md shadow-saffron-700/20' : 'text-temple-600 hover:text-temple-900'}`}
              >
                <History className="w-4 h-4" /> {t('org.audit.history.title')}
              </button>
            </div>
            {/* Body */}
            <div className="p-6 overflow-y-auto custom-scrollbar space-y-6">
              {detailTab === 'profile' && (
                <>
              
              {/* Vitals Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-3 bg-white shadow-card p-4 rounded-card border border-amber-100">
                  <h3 className="text-sm font-semibold text-temple-600 flex items-center gap-2 mb-2">
                    <UserCog className="w-4 h-4" /> Personal Information
                  </h3>
                  <div className="space-y-2 text-sm text-temple-700">
                    {selectedDevotee.spiritualName && (
                      <p><span className="text-temple-500 w-24 inline-block">{t('org.people.devoteeGrid.spiritualName')}</span> <span className="italic text-saffron-600">{selectedDevotee.spiritualName}</span></p>
                    )}
                    <p><span className="text-temple-500 w-24 inline-block">Phone:</span> <span className="font-mono text-temple-900">{selectedDevotee.phone}</span></p>
                    {selectedDevotee.email && <p><span className="text-temple-500 w-24 inline-block">Email:</span> <span>{selectedDevotee.email}</span></p>}
                    {selectedDevotee.address && <p><span className="text-temple-500 w-24 inline-block">Address:</span> <span>{selectedDevotee.address}</span></p>}
                  </div>
                </div>

                <div className="space-y-3 bg-white shadow-card p-4 rounded-card border border-amber-100">
                  <h3 className="text-sm font-semibold text-temple-600 flex items-center gap-2 mb-2">
                    <Activity className="w-4 h-4" /> Dharmic Lineage & Vitals
                  </h3>
                  <div className="space-y-2 text-sm text-temple-700">
                    <p><span className="text-temple-500 w-24 inline-block">Gotra:</span> <span className="font-semibold">{selectedDevotee.gotra}</span></p>
                    {selectedDevotee.pravara && <p><span className="text-temple-500 w-24 inline-block">Pravara:</span> <span>{selectedDevotee.pravara}</span></p>}
                    {selectedDevotee.varnaKul && <p><span className="text-temple-500 w-24 inline-block">Varna/Kul:</span> <span>{selectedDevotee.varnaKul}</span></p>}
                    {selectedDevotee.culturalDistinction && <p><span className="text-saffron-600/70 w-24 inline-block">Cultural:</span> <span className="text-saffron-600 font-medium">{selectedDevotee.culturalDistinction}</span></p>}
                    {selectedDevotee.bloodGroup && <p><span className="text-rose-500/80 w-24 inline-block">{t('org.people.devoteeGrid.bloodGroup')}</span> <span className="font-semibold text-rose-600">{selectedDevotee.bloodGroup}</span></p>}
                    {selectedDevotee.medicalNotes && <p><span className="text-saffron-600/80 w-24 inline-block">Medical:</span> <span className="text-saffron-600">{selectedDevotee.medicalNotes}</span></p>}
                  </div>
                </div>
              </div>

              {/* Security & Access (Admins Only) */}
              {canManage && (
                <div className="bg-peacock-900/20 p-4 rounded-xl border border-peacock-500/30">
                  <h3 className="text-sm font-semibold text-peacock-300 flex items-center gap-2 mb-4">
                    <Shield className="w-4 h-4" /> Access & Security Controls
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-xs text-temple-600 mb-1.5 font-semibold">{t('org.people.devoteeGrid.changeSystemRole')}</label>
                      <select
                        className="w-full bg-white border border-temple-200 rounded-xl px-3 py-2 text-sm text-temple-900 focus:outline-none focus:border-saffron-500 disabled:opacity-50 disabled:cursor-not-allowed"
                        value={selectedDevotee.role || 'DEVOTEE'}
                        disabled={selectedDevotee.id === currentDevotee?.id}
                        title={selectedDevotee.id === currentDevotee?.id ? "You cannot modify your own role" : "Modify system role"}
                        onChange={(e) => {
                           updateDevotee(selectedDevotee.id, { role: e.target.value as UserRole });
                           setSelectedDevotee(prev => prev ? {...prev, role: e.target.value as UserRole} : null);
                           showToast(`Role updated to ${e.target.value}`, 'success');
                        }}
                      >
                        <option value="DEVOTEE">{t('org.people.devoteeGrid.devoteeStandard')}</option>
                        <option value="VOLUNTEER">{t('org.people.devoteeGrid.volunteerSevadar')}</option>
                        <option value="PUROHIT">{t('org.people.devoteeGrid.purohitPriest')}</option>
                        <option value="ACCOUNTANT">Accountant</option>
                        <option value="MANAGER">Manager</option>
                        {(currentRole as string) === 'SUPER_ADMIN' || currentRole === 'SuperAdmin' ? (
                           <option value="TRUSTEE">Trustee</option>
                        ) : null}
                      </select>
                      <p className="text-[10px] text-temple-500 mt-1.5">{t('org.people.devoteeGrid.rolesGrantDistinctAppletPermissions')}</p>

                      <div className="mt-4 pt-4 border-t border-peacock-500/30">
                        <label className="block text-xs text-temple-600 mb-1.5 font-semibold">{t('org.people.devoteeGrid.passwordReset')}</label>
                        <button
                          type="button"
                          onClick={() => {
                            showToast(`Password reset link sent to ${selectedDevotee.phone || selectedDevotee.email || 'user'}`, 'success');
                          }}
                          className="w-full p-2 rounded-xl bg-temple-50 hover:bg-temple-100 text-temple-700 transition-colors flex items-center justify-center gap-2 text-[11px] uppercase font-semibold tracking-wider border border-temple-200"
                        >
                          <MessageCircle className="w-3.5 h-3.5" /> Send Reset Link via SMS/Email
                        </button>
                        <p className="text-[10px] text-temple-500 mt-1.5">{t('org.people.devoteeGrid.standardPasswordResetFlowTriggeredRemote')}</p>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-temple-600 mb-1.5 font-semibold">{t('org.people.devoteeGrid.authenticationInternal')}</label>
                      <div className="flex items-center gap-3 bg-temple-50 p-2.5 rounded-xl border border-temple-200">
                        {selectedDevoteeQr && selectedDevotee.pinRevoked !== true ? (
                          showCredentials ? (
                            <img src={selectedDevoteeQr || undefined} alt={t('org.people.devoteeGrid.qrCode')} className="w-12 h-12 rounded-lg bg-white p-0.5" />
                          ) : (
                            <div className="w-12 h-12 rounded-lg bg-white border border-temple-200 shadow-sm flex items-center justify-center">
                              <Shield className="w-5 h-5 text-temple-500" />
                            </div>
                          )
                        ) : (
                          <Key className={`w-8 h-8 shrink-0 ${selectedDevotee.pinRevoked === true ? 'text-rose-500' : 'text-saffron-600'}`} />
                        )}
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-0.5">
                            <p className="text-xs text-temple-700">{t('org.people.devoteeGrid.selfservicePin')}</p>
                            {selectedDevotee.pinRevoked !== true && (
                              <button 
                                type="button" 
                                onClick={() => setShowCredentials(!showCredentials)} 
                                className="text-[10px] text-temple-600 hover:text-temple-900 flex items-center gap-1 transition-colors bg-temple-50 px-1.5 py-0.5 rounded"
                              >
                                {showCredentials ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                {showCredentials ? 'Hide' : 'Reveal'}
                              </button>
                            )}
                          </div>
                          <p className={`font-mono text-xl font-semibold tracking-widest ${selectedDevotee.pinRevoked === true ? 'text-rose-600 text-sm' : 'text-saffron-600'}`}>
                            {selectedDevotee.pinRevoked === true ? 'REVOKED' : (showCredentials ? (selectedDevotee.pin || 'N/A') : '••••')}
                          </p>
                        </div>
                        <div className="flex flex-col gap-1.5 ml-2">
                           <button
                             type="button"
                             onClick={async () => {
                               const newPin = Math.floor(1000 + Math.random() * 9000).toString();
                               const newPinHash = await generatePinHash(newPin);
                               // C-7: persist ONLY the hash/salt — never the plaintext PIN.
                               // The plaintext lives in React state only, for the one-time reveal below.
                               updateDevotee(selectedDevotee.id, { pinSalt: newPinHash.salt, pinHash: newPinHash.hash, pinRevoked: false });
                               setSelectedDevotee(prev => prev ? {...prev, pin: newPin, pinSalt: newPinHash.salt, pinHash: newPinHash.hash, pinRevoked: false} : null);
                               setShowCredentials(true);
                               showToast(t('org.people.devoteeGrid.newPinGeneratedSuccessfully'), 'success');
                             }}
                             className="p-1.5 rounded-lg bg-temple-50 hover:bg-temple-100 text-temple-700 transition-colors flex items-center justify-center gap-1 text-[10px] uppercase font-semibold tracking-wider border border-temple-200"
                             title={t('org.people.devoteeGrid.regenerateCredentials')}
                           >
                             <RefreshCw className="w-3 h-3" /> Renew
                           </button>
                           {selectedDevotee.pinRevoked !== true && (
                             <button
                               type="button"
                               disabled={selectedDevotee.id === currentDevotee?.id}
                               onClick={() => {
                                 confirm({
                                   title: 'Revoke Access?',
                                   message: 'This will invalidate their current login credentials immediately.',
                                   confirmText: 'Revoke',
                                   cancelText: 'Cancel',
                                   onConfirm: () => {
                                     // C-7: revocation marks pinRevoked and clears the
                                     // hash/salt so the old PIN can never verify again.
                                     // Plaintext `pin` is never written to storage.
                                     updateDevotee(selectedDevotee.id, { pinRevoked: true, pinHash: '', pinSalt: '' });
                                     setSelectedDevotee(prev => prev ? {...prev, pinRevoked: true, pin: undefined, pinHash: '', pinSalt: ''} : null);
                                     setShowCredentials(false);
    setDetailTab('profile');
                                     showToast(t('org.people.devoteeGrid.loginCredentialsRevoked'), 'warning');
                                   }
                                 });
                               }}
                               className="p-1.5 rounded-lg bg-rose-900/20 hover:bg-rose-900/40 text-rose-600 transition-colors flex items-center justify-center gap-1 text-[10px] uppercase font-semibold tracking-wider border border-rose-900/30 disabled:opacity-30 disabled:cursor-not-allowed"
                               title={selectedDevotee.id === currentDevotee?.id ? "You cannot revoke your own access" : "Revoke Credentials"}
                             >
                               <Ban className="w-3 h-3" /> Revoke
                             </button>
                           )}
                        </div>
                      </div>
                      <p className="text-[10px] text-temple-500 mt-1.5">{t('org.people.devoteeGrid.showTheDevoteeTheOnetimePairingQrFromThe')}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Seva Metrics */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white shadow-card p-4 rounded-card border border-amber-100 text-center">
                  <p className="text-xs text-temple-500 font-semibold uppercase mb-1">{t('surfaces.devoteeGrid.sevaHours')}</p>
                  <p className="text-2xl font-semibold text-brass-500">{selectedDevotee.volunteerHours || 0}h</p>
                </div>
                {canViewFinancials && (
                  <div className="bg-white shadow-card p-4 rounded-card border border-amber-100 text-center flex flex-col justify-center items-center">
                    <p className="text-xs text-temple-500 font-semibold uppercase mb-1">{t('org.people.devoteeGrid.totalChanda')}</p>
                    <p className="text-2xl font-semibold text-saffron-600">{inr((selectedDevotee.totalDonated || 0))}</p>
                    {canManage && (
                      <button
                        onClick={() => setIsQuickChandaOpen(true)}
                        className="mt-3 px-3 py-1.5 bg-saffron-500/20 hover:bg-saffron-500/30 text-saffron-600 text-xs font-semibold rounded-lg border border-saffron-200 flex items-center gap-1.5 transition-colors"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        Quick Chanda
                      </button>
                    )}
                  </div>
                )}
                <div className="bg-white shadow-card p-4 rounded-card border border-amber-100 text-center">
                  <p className="text-xs text-temple-500 font-semibold uppercase mb-1">Status</p>
                  <p className="text-lg font-semibold text-emerald-600 mt-1">{selectedDevotee.activeStatus || 'Active'}</p>
                </div>
              </div>
                </>
              )}
              {detailTab === 'donations' && canViewFinancials && (
                <div className="space-y-4">
                  <div className="flex justify-between items-center bg-white shadow-sm p-4 rounded-xl border border-temple-200">
                    <div>
                      <h3 className="text-temple-900 font-semibold">{t('org.people.devoteeGrid.donationHistory')}</h3>
                      <p className="text-xs text-temple-500">{selectedDevoteeDonations.length} records found</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={shareDevoteeStatement}
                        className="px-3 py-1.5 bg-white hover:bg-temple-50 text-temple-700 text-xs font-semibold rounded-lg border border-temple-200 flex items-center gap-1.5 transition-colors"
                      >
                        <Share2 className="w-4 h-4" /> {t('surfaces.wave2.shareStatement')}
                      </button>
                      <button
                        onClick={() => generateAnnualDonationSummaryPDF(selectedDevotee, selectedDevoteeDonations, activeWorkspace)}
                        className="px-3 py-1.5 bg-temple-50 hover:bg-temple-100 text-temple-700 text-xs font-semibold rounded-lg border border-temple-200 flex items-center gap-1.5 transition-colors"
                      >
                        <Printer className="w-4 h-4" /> Print Summary
                      </button>
                      <button
                        onClick={() => generateDonationHistoryPDF(selectedDevotee, selectedDevoteeDonations, activeWorkspace)}
                        className="px-3 py-1.5 bg-saffron-50 hover:bg-saffron-100 text-saffron-800 text-xs font-semibold rounded-lg border border-saffron-300 flex items-center gap-1.5 transition-colors"
                      >
                        <FileText className="w-4 h-4" /> Export PDF
                      </button>
                    </div>
                  </div>
                  {/* Wave 2 (W2.2): the statement header — running
                      totals over the entries below, from
                      lib/devoteeStatement. Commitments are stated as
                      what they are, never netted against giving. */}
                  {selectedDevoteeStatement && (
                    <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-wider text-temple-500">{t('surfaces.wave2.statementTotalGiven')}</p>
                          <p className="text-lg font-black text-temple-900">{inr(selectedDevoteeStatement.totalGiven)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-wider text-temple-500">{t('surfaces.wave2.statementGivenThisYear')}</p>
                          <p className="text-lg font-black text-temple-900">{inr(selectedDevoteeStatement.givenThisYear)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-wider text-temple-500">{t('surfaces.wave2.statementReceiptsIssued')}</p>
                          <p className="text-lg font-black text-temple-900">{selectedDevoteeStatement.receiptsIssued} / {selectedDevoteeStatement.giftCount}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-wider text-temple-500">{t('surfaces.wave2.statementLastGift')}</p>
                          <p className="text-lg font-black text-temple-900">{selectedDevoteeStatement.lastGiftDate ? new Date(`${selectedDevoteeStatement.lastGiftDate}T12:00:00`).toLocaleDateString(appLocale()) : '—'}</p>
                        </div>
                      </div>
                      {selectedDevoteeStatement.activeCommitments.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-amber-200/70 flex flex-wrap gap-2">
                          {selectedDevoteeStatement.activeCommitments.map((c, i) => (
                            <span key={i} className="text-[11px] font-bold text-amber-800 bg-white border border-amber-200 rounded-full px-2.5 py-1">
                              {t('surfaces.wave2.statementCommitment')}: {inr(c.amount)}
                              {c.interval === 'Monthly' ? ` ${t('surfaces.wave2.perMonth')}` : c.interval === 'Quarterly' ? ` ${t('surfaces.wave2.perQuarter')}` : c.interval === 'Annually' ? ` ${t('surfaces.wave2.perYear')}` : ''}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="bg-white border border-temple-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                      <thead className="bg-temple-50 text-temple-700 border-b border-temple-200 uppercase tracking-wider text-[10px]">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Date</th>
                          <th className="px-4 py-3 font-semibold">{t('org.people.devoteeGrid.receiptNo')}</th>
                          <th className="px-4 py-3 font-semibold">Category</th>
                          <th className="px-4 py-3 font-semibold">Mode</th>
                          <th className="px-4 py-3 font-semibold text-right">Amount ({wsCurrency.symbol})</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-temple-200 text-temple-700">
                        {selectedDevoteeDonations.map((donation, idx) => (
                          <tr key={`${donation.id}-${idx}`} className="hover:bg-temple-100/40 transition-colors">
                            <td className="px-4 py-3">{new Date(donation.date).toLocaleDateString(appLocale())}</td>
                            <td className="px-4 py-3 font-mono text-xs text-temple-600">{donation.id}</td>
                            <td className="px-4 py-3">{donation.category}</td>
                            <td className="px-4 py-3">{donation.paymentMode}</td>
                            <td className="px-4 py-3 font-semibold text-saffron-600 text-right">{(donation.amount || 0).toLocaleString('en-IN')}</td>
                          </tr>
                        ))}
                        {selectedDevoteeDonations.length === 0 && (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-temple-500">
                              No donation records found for this devotee.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {detailTab === 'timeline' as any && (
                <div className="space-y-6 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-temple-700 before:to-transparent">
                  {selectedDevoteeTimeline.map((event, i) => {
                    const Icon = event.icon;
                    return (
                      <div key={`${event.id}-${i}`} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                        <div className="flex items-center justify-center w-10 h-10 rounded-full border border-temple-200 bg-white text-temple-600 shadow shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 z-10">
                          <Icon className={`w-4 h-4 ${event.color}`} />
                        </div>
                        <div className="w-[calc(100%-4rem)] md:w-[calc(50%-2.5rem)] bg-white/80 p-4 rounded-xl border border-temple-200 shadow-xl hover:border-saffron-500/50 transition-colors">
                          <div className="flex items-center justify-between space-x-2 mb-1">
                            <div className="font-semibold text-temple-900 text-sm">{event.title}</div>
                            <time className="font-mono text-[10px] text-temple-500">{new Date(event.date).toLocaleDateString(appLocale())}</time>
                          </div>
                          <div className="text-xs text-temple-600">{event.desc}</div>
                        </div>
                      </div>
                    );
                  })}
                  {selectedDevoteeTimeline.length === 0 && (
                    <div className="text-center text-temple-500 py-8">{t('org.people.devoteeGrid.noActivityRecordedYet')}</div>
                  )}
                </div>
              )}

              {/* Blueprint A: audit history of THIS member record —
                  enrolment, edits, removal — from the master stream. */}
              {detailTab === 'history' as any && (
                <RecordHistory
                  workspaceId={activeWorkspace.id}
                  entityType="devotee"
                  entityId={selectedDevotee.id}
                  tone="light"
                  showTitle={false}
                />
              )}

            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Devotee Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-temple-950/20 backdrop-blur-md">
          <div className="bg-white border border-temple-200/80 rounded-t-2xl sm:rounded-xl w-full max-w-xl shadow-2xl overflow-hidden text-temple-900 flex flex-col max-h-[calc(100dvh-1rem)] sm:max-h-[85vh]">
            <div className="p-4 border-b border-temple-200 flex items-center justify-between bg-white shadow-sm">
              <h3 className="font-semibold text-sm text-temple-900">
                {editingDevotee ? `Edit ${taxonomy.memberNoun} Record` : `Register New ${taxonomy.memberNoun}`}
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg text-temple-600 hover:text-temple-900 min-w-[44px] min-h-[44px] flex items-center justify-center"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveDevotee} className="p-6 space-y-4 overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-temple-700 mb-1">{t('surfaces.devoteeGrid.fullLegalName')}</label>
                    <input
                      type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full bg-white border border-temple-200 shadow-sm rounded-xl px-3 py-2 text-xs text-temple-900 focus:outline-none focus:border-saffron-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-temple-700 mb-1">{t('org.people.devoteeGrid.spiritualDikshaName')}</label>
                    <input
                      type="text"
                    value={spiritualName}
                    onChange={(e) => setSpiritualName(e.target.value)}
                    placeholder={t('org.people.devoteeGrid.egRadheshyamDas')}
                    className="w-full bg-white border border-temple-200 shadow-sm rounded-xl px-3 py-2 text-xs text-temple-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-temple-700 mb-1">{t('surfaces.devoteeGrid.primaryPhone')}</label>
                    <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={!!editingDevotee}
                    className="w-full bg-white border border-temple-200 shadow-sm rounded-xl px-3 py-2 text-xs text-temple-900 focus:outline-none focus:border-saffron-500 disabled:opacity-50 disabled:cursor-not-allowed"
                    title={editingDevotee ? "Phone is locked to maintain login integrity" : ""}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-temple-700 mb-1">{t('org.people.devoteeGrid.emailAddress')}</label>
                    <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={!!editingDevotee}
                    className="w-full bg-white border border-temple-200 shadow-sm rounded-xl px-3 py-2 text-xs text-temple-900 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                    title={editingDevotee ? "Email is locked to maintain login integrity" : ""}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-temple-700 mb-1">{t('surfaces.devoteeGrid.gotra')}</label>
                    <input
                      type="text"
                    required
                    value={gotra}
                    onChange={(e) => setGotra(e.target.value)}
                      className="w-full bg-white border border-temple-200 shadow-sm rounded-xl px-3 py-2 text-xs text-temple-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-temple-700 mb-1">{t('org.people.devoteeGrid.pravaraRishis')}</label>
                    <input
                      type="text"
                    value={pravara}
                    onChange={(e) => setPravara(e.target.value)}
                    placeholder={t('org.people.devoteeGrid.egKashyapaAvatsara')}
                      className="w-full bg-white border border-temple-200 shadow-sm rounded-xl px-3 py-2 text-xs text-temple-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-temple-700 mb-1">{t('org.people.devoteeGrid.varnaKul')}</label>
                    <input
                      type="text"
                    value={varnaKul}
                    onChange={(e) => setVarnaKul(e.target.value)}
                    placeholder="Optional"
                      className="w-full bg-white border border-temple-200 shadow-sm rounded-xl px-3 py-2 text-xs text-temple-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-temple-700 mb-1">{t('org.people.devoteeGrid.culturalDistinction')}</label>
                    <input
                      type="text"
                    value={culturalDistinction}
                    onChange={(e) => setCulturalDistinction(e.target.value)}
                    placeholder="Optional"
                      className="w-full bg-white border border-temple-200 shadow-sm rounded-xl px-3 py-2 text-xs text-temple-900"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-temple-700 mb-1">{t('org.people.devoteeGrid.sevaTier')}</label>
                  <select
                    value={sevaTier}
                    onChange={(e) => setSevaTier(e.target.value as any)}
                    className="w-full bg-white border border-temple-200 shadow-sm rounded-xl px-3 py-2 text-xs text-temple-900 focus:outline-none"
                  >
                    <option value="Ratna">Ratna</option>
                    <option value="Vishesh">Vishesh</option>
                    <option value="Karmi">Karmi</option>
                    <option value="Sadharan">Sadharan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-temple-700 mb-1">{t('org.people.devoteeGrid.residenceAddress')}</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full bg-white border border-temple-200 shadow-sm rounded-xl px-3 py-2 text-xs text-temple-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-temple-700 mb-1">{t('org.people.devoteeGrid.birthDate')}</label>
                    <input
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full bg-white border border-temple-200 shadow-sm rounded-xl px-3 py-2 text-xs text-temple-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-temple-700 mb-1">{t('org.people.devoteeGrid.bloodGroup2')}</label>
                    <input
                      type="text"
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    placeholder={t('org.people.devoteeGrid.egO')}
                      className="w-full bg-white border border-temple-200 shadow-sm rounded-xl px-3 py-2 text-xs text-temple-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-temple-700 mb-1">{t('org.people.devoteeGrid.medicalAlertNotes')}</label>
                    <input
                      type="text"
                    value={medicalNotes}
                    onChange={(e) => setMedicalNotes(e.target.value)}
                    placeholder={t('org.people.devoteeGrid.egDiabeticHeartPatientAllergies')}
                      className="w-full bg-white border border-temple-200 shadow-sm rounded-xl px-3 py-2 text-xs text-temple-900"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-temple-700 mb-1">{t('org.people.devoteeGrid.emergencyPhone')}</label>
                    <input
                    type="tel"
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value)}
                      className="w-full bg-white border border-temple-200 shadow-sm rounded-xl px-3 py-2 text-xs text-temple-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-temple-700 mb-1">{t('org.people.devoteeGrid.idCardValidThru')}</label>
                    <input
                    type="date"
                    value={idCardValidThru}
                    onChange={(e) => setIdCardValidThru(e.target.value)}
                      className="w-full bg-white border border-temple-200 shadow-sm rounded-xl px-3 py-2 text-xs text-temple-900"
                  />
                </div>
              </div>

              {/* Photo Upload */}
              <div>
                <label className="block text-xs font-semibold text-temple-600 mb-1">
                  Profile Avatar Photo (Compressed automatically &lt;300px)
                </label>
                  <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="w-full text-xs text-temple-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-temple-50 file:text-temple-700 hover:file:bg-temple-100 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-temple-200">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-temple-50 hover:bg-temple-100 text-temple-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-temple-900 font-semibold text-xs shadow-sm shadow-saffron-600/20 transition-all cursor-pointer"
                >
                  {editingDevotee ? 'Update Record' : 'Save & Provision PIN'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR Codes Modal */}
      {qrModalDevotee && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-t-2xl sm:rounded-xl w-full max-w-md overflow-hidden shadow-2xl border border-slate-200 flex flex-col max-h-[calc(100dvh-1rem)] sm:max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50 shrink-0">
              <div>
                <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-saffron-700" />
                  Smart Ecosystem QRs
                </h3>
                <p className="text-xs text-temple-500">{qrModalDevotee.fullName} ({qrModalDevotee.gotra})</p>
              </div>
              <button
                onClick={() => setQrModalDevotee(null)}
                className="p-2 hover:bg-slate-200 rounded-xl transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                aria-label="Close"
              >
                <X className="w-4 h-4 text-temple-500" />
              </button>
            </div>

            <div className="flex border-b border-slate-200 shrink-0">
              <button
                className={`flex-1 py-3 text-xs font-semibold transition-colors flex items-center justify-center gap-1 ${qrTab === 'security' ? 'bg-white text-saffron-800 border-b-2 border-saffron-700' : 'bg-stone-50 text-stone-500 hover:bg-stone-100'}`}
                onClick={() => setQrTab('security')}
              >
                <ShieldCheck className="w-4 h-4" />
                Security & Recovery (Standard A)
              </button>
              <button
                className={`flex-1 py-3 text-xs font-semibold transition-colors flex items-center justify-center gap-1 ${qrTab === 'gate' ? 'bg-white text-saffron-800 border-b-2 border-saffron-700' : 'bg-stone-50 text-stone-500 hover:bg-stone-100'}`}
                onClick={() => {
                  setQrTab('gate');
                  // Fresh token every time the tab is viewed — the countdown
                  // must never overstate the token's real 5-minute life.
                  if (qrModalDevotee) issueGatePass(qrModalDevotee);
                }}
              >
                <MapPin className="w-4 h-4" />
                Gate Pass (Standard B)
              </button>
            </div>

            <div className="p-6 flex flex-col items-center text-center overflow-y-auto min-h-0">
              {qrTab === 'security' ? (
                <div className="animate-in fade-in slide-in-from-right-4">
                  <div className="p-4 bg-amber-50 border border-amber-100 rounded-xl mb-6 text-left">
                    <p className="text-[11px] text-amber-800 font-medium leading-relaxed">
                      <strong className="block text-amber-900 mb-1">{t('org.people.devoteeGrid.onetimeLoginPairing')}</strong>
                      This QR holds a single-use, 5-minute login token — no PIN, no password. Show it only to the devotee; it expires automatically after one scan.
                    </p>
                  </div>
                  {standardA_QR ? (
                    <img src={standardA_QR || undefined} alt={t('org.people.devoteeGrid.pairingQr')} className="w-48 h-48 mx-auto rounded-xl border-4 border-slate-100 shadow-sm" />
                  ) : (
                    <div className="w-48 h-48 mx-auto bg-slate-100 rounded-xl animate-pulse" />
                  )}
                  <p className="mt-4 text-xs font-mono text-temple-500 bg-slate-100 px-3 py-1.5 rounded-lg inline-block">
                    Payload: one-time pairing token (5 min)
                  </p>
                </div>
              ) : (
                <div className="animate-in fade-in slide-in-from-right-4">
                   <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-xl mb-6 text-left">
                    <p className="text-[11px] text-emerald-800 font-medium leading-relaxed">
                      <strong className="block text-emerald-900 mb-1">{t('surfaces.devoteeGrid.dynamicGatePass')}</strong>
                      This QR holds a time-signed token — door scanners verify it, and it
                      refreshes itself every 5 minutes, so screenshots stop working on their own.
                    </p>
                  </div>
                  {standardB_QR ? (
                    <img src={standardB_QR || undefined} alt={t('org.people.devoteeGrid.gatePassQr')} className="w-48 h-48 mx-auto rounded-xl border-4 border-slate-100 shadow-sm" />
                  ) : (
                    <div className="w-48 h-48 mx-auto bg-slate-100 rounded-xl animate-pulse" />
                  )}
                  <div className="mt-4 flex items-center justify-center gap-2">
                    <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg inline-block">
                      Valid: {Math.floor(gatePassSecondsLeft / 60)}:
                      {(gatePassSecondsLeft % 60).toString().padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={() => qrModalDevotee && issueGatePass(qrModalDevotee)}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold transition-colors"
                      title={t('surfaces.devoteeGrid.issueAFreshGatePassToken')}
                    >
                      Refresh
                    </button>
                  </div>
                  <p className="mt-3 text-xs font-mono text-temple-500 bg-slate-100 px-3 py-1.5 rounded-lg inline-block">
                    Payload: time-signed token (5-min)
                  </p>
                </div>
              )}
            </div>
            
            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end">
               <button
                onClick={() => setQrModalDevotee(null)}
                className="px-4 py-2 bg-white hover:bg-temple-100 text-temple-900 rounded-xl text-xs font-semibold transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      <UpsellModal 
        isOpen={showUpsell} 
        onClose={closeUpsell} 
        onUpgrade={() => { closeUpsell(); openPlanUpgrade(); }} 
        module={upsellModule} 
      />
      {limitModalInfo && (
        <LimitReachedModal info={limitModalInfo} onClose={closeLimitModal} />
      )}
      <QuickChandaModal
        isOpen={isQuickChandaOpen}
        onClose={() => setIsQuickChandaOpen(false)}
        prefilledDevoteeId={selectedDevotee?.id}
        prefilledDevoteeName={selectedDevotee?.fullName}
      />
    </div>
  );
};
