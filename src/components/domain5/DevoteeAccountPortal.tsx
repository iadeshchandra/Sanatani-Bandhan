import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Tabs } from '../common/ui/Tabs';
import { useInr, useWorkspaceCurrency } from '../../hooks/useWorkspaceInr';
import {
  UserCircle, QrCode, Shield, Sparkles, Flame, Heart, 
  Download, Printer, Share2, Copy, Check, ExternalLink,
  Phone, Mail, MapPin, Calendar, Clock, AlertCircle, 
  Building2, ArrowRight, ArrowLeftRight, Lock, Unlock,
  Sliders, Globe, Moon, Sun, Bell, BellOff, Volume2,
  RefreshCw, CheckCircle2, ChevronRight, Edit3, X,
  Radio, Compass, ShieldAlert, Award, FileText, Plus,
  BookmarkCheck, Eye, EyeOff, Info, Map as MapIcon,
  ChevronDown, Search, Activity
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { MapContainer, Marker, Popup, useMap } from 'react-leaflet';
import { ResilientTileLayer } from '../../maps/ResilientTileLayer';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import { useNavigate } from 'react-router-dom';
import { useAuthWorkspace } from '../../context/AuthWorkspaceContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { useData } from '../../context/DataContext';
import { useNotifications } from '../../context/NotificationContext';
import { generateSecureQRToken } from '../../utils/qrUtils';
import { OfflineSyncManager } from '../../services/OfflineSyncManager';
import { recordVisit, syncTirtha, getLocalVisits, pendingSyncCount } from '../../tirtha/tirthaStore';
import { shapeFootprint, mappableRows, type FootprintRow } from '../../lib/yatraFootprint';
import { friendlyError } from '../../lib/friendlyError';
import { useOrgConsoleAccess } from '../../lib/orgConsoleAccess';
import { displaySanataniId } from '../../lib/passId';
import { loadLanguageDict, translateIn } from '../../i18n/translations';
import { provisionalSoloProfile } from '../../solo/soloSession';
import { OrgConsoleLockSheet } from './OrgConsoleLockSheet';
import { 
  generateDevoteeCardPDF, 
  generate80GTaxReceipt, 
  generatePoojaSankalpPDF, 
  generateAnnualDonationSummaryPDF 
} from '../../utils/pdfGenerator';
import { DevoteeMember, PoojaBooking, PitruRecord, TreasuryTransaction, UserRole } from '../../types';
import { confirmDialog } from '../../components/common/ui/ConfirmDialog';

// Tab identifiers
export type DevoteePortalTab = 'PASS' | 'SADHANA' | 'SEVA_RECEIPTS' | 'FAMILY_PITRU' | 'PILGRIMAGE';

interface DevoteeAccountPortalProps {
  initialTab?: DevoteePortalTab;
  onNavigateDesk?: (deskId: string) => void;
  /**
   * F1 (Test #3 finding #5): exactly ONE bottom nav may render in a
   * context. When the portal is embedded in MemberAppShell — which
   * owns the shell bottom nav — the portal's own fixed nav is
   * suppressed (the shell nav stays the single nav; the portal's
   * sections remain reachable through its header Tab ribbon, which
   * is always rendered). Standalone mounts (org desk, PreviewFrame,
   * the Purohit portal's devotee view) keep the portal nav.
   */
  hideBottomNav?: boolean;
}

// Leaflet Shrine Map Marker
const createShrineMarkerIcon = (color = '#d97706', symbol = '🕉️') => {
  return L.divIcon({
    className: 'custom-shrine-marker',
    html: `<div style="background: radial-gradient(circle, #f59e0b 0%, ${color} 100%); width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; border: 2.5px solid #fff; box-shadow: 0 4px 10px rgba(0,0,0,0.35); font-size: 15px; font-weight: bold; animation: pulse 2s infinite;">${symbol}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
};

function MapViewRecenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo(center, 12, { animate: true, duration: 1.2 });
  }, [center, map]);
  return null;
}

export const DevoteeAccountPortal: React.FC<DevoteeAccountPortalProps> = ({
  initialTab = 'PASS',
  onNavigateDesk,
  hideBottomNav = false,
}) => {
  const inr = useInr();
  const {
    currentUser,
    currentRole,
    activeWorkspace,
    currentDevotee,
    firebaseUser,
    viewMode,
    setViewMode,
    switchRole,
    enterSoloSession,
    setOrgRoleOverride
  } = useAuthWorkspace();
  const navigate = useNavigate();
  const { language, setLanguage, safeTranslate, t } = useLanguage();
  const { showToast } = useToast();
  const { addNotification } = useNotifications();
  const { 
    devotees, 
    poojaBookings, 
    treasury, 
    families, 
    pitruRecords, 
    updateDevotee 
  } = useData();

  // Active Tab state
  const [activeTab, setActiveTab] = useState<DevoteePortalTab>(initialTab);

  // Administrative Clearance Check — RT-03: judged by the SAME
  // per-org evidence as the landing law (the workspaceMembers edge
  // for THIS workspace, via lib/orgConsoleAccess), never the global
  // currentRole alone. A member who is staff of THIS org sees an
  // unlocked toggle even when their global role reads Devotee; a
  // member who is staff only elsewhere sees the lock — and its
  // explanation sheet (RT-01) — because that role is not this org's
  // to honour.
  const { canOpenConsole: isStaffOfThisOrg, role: orgConsoleRole } =
    useOrgConsoleAccess();
  const [showOrgLockSheet, setShowOrgLockSheet] = useState(false);

  // Devotee Record Synthesis
  const effectiveDevotee: DevoteeMember = useMemo(() => {
    if (currentDevotee) return currentDevotee;
    const match = devotees.find(
      d => d.id === currentUser?.id || d.userId === currentUser?.id || (currentUser?.phone && d.phone === currentUser.phone)
    );
    if (match) return match;

    const wsId = activeWorkspace?.id || 'mandir-main';
    // WORLD-READY (G-M2 sibling): this fallback used to INVENT a person
    // — a fake phone, a fake PIN ('1008'), ₹11,000 of donations, 36 seva
    // hours, a blood group — and present it as the signed-in user's own
    // credential record. A member with no record yet gets an honest
    // EMPTY record built only from their real account fields; every
    // fact they have not given stays blank or zero.
    return {
      id: currentUser?.id || 'dev-self',
      workspaceId: wsId,
      fullName: currentUser?.name || 'Sanatani Devotee',
      spiritualName: '',
      phone: currentUser?.phone || '',
      email: currentUser?.email || '',
      pin: '',
      role: 'Devotee',
      sevaIndex: 0,
      sevaTier: 'Sadharan',
      gotra: activeWorkspace?.gotra || '',
      pravara: '',
      nakshatra: '',
      // F3 (Test #3 finding #16): a DEMO workspace's kuladevata field
      // carries the placeholder 'Demo' — a mode label, not a deity.
      // Inheriting it made the member's pass read Kuladevata "Demo".
      // A demo visitor's own kuladevata is simply not given, so it
      // stays blank (and the pass hides blank fields — below).
      kuladevata: activeWorkspace?.id?.startsWith('DEMO_')
        ? ''
        : activeWorkspace?.kuladevata || '',
      address: activeWorkspace?.address || '',
      bloodGroup: undefined,
      emergencyContact: '',
      emergencyPhone: '',
      activeStatus: 'Active',
      totalDonated: 0,
      volunteerHours: 0,
      qrCodeRef: `QR-SB-${wsId.toUpperCase().slice(0, 4)}-108`,
      joinedDate: '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }, [currentDevotee, devotees, currentUser, activeWorkspace]);

  // Local storage profile edits key
  const profileKey = `sb_profile_override_${effectiveDevotee.id}`;
  const [profileData, setProfileData] = useState(() => {
    try {
      const saved = localStorage.getItem(profileKey);
      if (saved) return { ...effectiveDevotee, ...JSON.parse(saved) };
    } catch (e) {}
    return effectiveDevotee;
  });

  // Dynamic QR Token & Countdown
  const [tokenRefreshCounter, setTokenRefreshCounter] = useState(60);
  const [dynamicQRToken, setDynamicQRToken] = useState(() => generateSecureQRToken(profileData));
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  // Rotating Token interval
  useEffect(() => {
    const timer = setInterval(() => {
      setTokenRefreshCounter((prev) => {
        if (prev <= 1) {
          setDynamicQRToken(generateSecureQRToken(profileData));
          return 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [profileData]);

  // Manually refresh token
  const handleManualRefreshToken = () => {
    setDynamicQRToken(generateSecureQRToken(profileData));
    setTokenRefreshCounter(60);
    showToast(t('surfaces.devoteePortal.securePassTokenRegeneratedWithCryptographic'), 'success', 'Token Refreshed');
  };

  // Copy token
  const handleCopyToken = () => {
    navigator.clipboard.writeText(dynamicQRToken);
    setCopiedToken(true);
    showToast(t('surfaces.devoteePortal.vaultTokenCopiedToClipboard'), 'info');
    setTimeout(() => setCopiedToken(false), 2000);
  };

  // Profile Edit Modal State
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [editFormData, setEditFormData] = useState({
    fullName: profileData.fullName || '',
    spiritualName: profileData.spiritualName || '',
    // WORLD-READY (G-M2 extended): NO invented pre-fills. The old form
    // opened with gotra 'Kashyapa', blood group 'O+ Positive' and a fake
    // emergency phone — and Save persisted them as if the devotee had
    // typed them. Empty fields are honest; saved facts must be the
    // devotee's own.
    gotra: profileData.gotra || '',
    pravara: profileData.pravara || '',
    nakshatra: profileData.nakshatra || '',
    kuladevata: profileData.kuladevata || '',
    phone: profileData.phone || '',
    bloodGroup: profileData.bloodGroup || '',
    emergencyPhone: profileData.emergencyPhone || '',
    emergencyContact: profileData.emergencyContact || '',
    address: profileData.address || '',
  });

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = { ...profileData, ...editFormData };
    setProfileData(updated);
    try {
      localStorage.setItem(profileKey, JSON.stringify(updated));
    } catch (e) {}
    if (updateDevotee && effectiveDevotee.id) {
      updateDevotee(effectiveDevotee.id, editFormData);
    }
    setIsEditProfileOpen(false);
    showToast(t('surfaces.devoteePortal.personalDevoteeProfileUpdatedSuccessfully'), 'success');
  };

  // ==========================================
  // TAB 2: SADHANA & VRAT TRACKER STATE
  // ==========================================
  const sadhanaStorageKey = `sb_sadhana_tracker_${effectiveDevotee.id}`;
  const [sadhanaState, setSadhanaState] = useState(() => {
    // WORLD-READY (G-M2 + E-08): a TRUE first-run state. The old default
    // fabricated a record — 108 japa, 3 malas, 25 meditation minutes, a
    // 9-day "streak" nothing ever computed, five vrats pre-ticked, and a
    // sankalpa written in the user's voice — then persisted it as if it
    // were the user's own history. Everything a user has not done starts
    // at zero/empty now. (targetMalas stays as the editable sankalpa
    // goal's starting value — a form preset, not a claimed fact.)
    const defaultState = {
      selectedMantraIndex: 0,
      japaCount: 0,
      completedMalas: 0,
      targetMalas: 16,
      meditationMinutes: 0,
      dailySankalpa: '',
      completedVrats: {
        ekadashi_nirjala: false,
        ekadashi_phalahar: false,
        pradosh_vrata: false,
        somwar_shiva: false,
        sandhya_vandanam: false,
      },
      lastUpdated: new Date().toDateString(),
    };
    try {
      const saved = localStorage.getItem(sadhanaStorageKey);
      if (saved) return { ...defaultState, ...JSON.parse(saved) };
    } catch (e) {}
    return defaultState;
  });

  // Save sadhana state helper
  const updateSadhana = (updates: Partial<typeof sadhanaState>) => {
    setSadhanaState(prev => {
      const next = { ...prev, ...updates };
      try {
        localStorage.setItem(sadhanaStorageKey, JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  };

  const mantrasList = [
    { name: 'Maha Mrityunjaya Mantra', sanskrit: 'ॐ त्र्यम्बकं यजामहे सुगन्धिं पुष्टिवर्धनम्। उर्वारुकमिव बन्धनान्मृत्योर्मुक्षीय मामृतात्॥', countUnit: 108 },
    { name: 'Gayatri Mantra', sanskrit: 'ॐ भूर्भुवः स्वः तत्सवितुर्वरेण्यं भर्गो देवस्य धीमहि धियो यो नः प्रचोदयात्॥', countUnit: 108 },
    { name: 'Om Namah Shivaya', sanskrit: 'ॐ नमः शिवाय', countUnit: 108 },
    { name: 'Hare Krishna Maha Mantra', sanskrit: 'हरे कृष्ण हरे कृष्ण कृष्ण कृष्ण हरे हरे। हरे राम हरे राम राम राम हरे हरे॥', countUnit: 108 },
    { name: 'Om Namo Bhagavate Vasudevaya', sanskrit: 'ॐ नमो भगवते वासुदेवाय', countUnit: 108 },
  ];

  // Bead counter increment
  const handleIncrementJapa = (amount = 1) => {
    const newCount = sadhanaState.japaCount + amount;
    const malas = Math.floor(newCount / 108);
    updateSadhana({ japaCount: newCount, completedMalas: malas });
  };

  const handleResetJapa = async () => {
    if (await confirmDialog({ title: t('surfaces.devoteePortal.resetTodaySChantingCount'), message: t('common.confirmCannotUndoBody'), danger: true })) {
      updateSadhana({ japaCount: 0, completedMalas: 0 });
      showToast(t('surfaces.devoteePortal.japaCountResetForToday'), 'info');
    }
  };

  // Toggle Vrat Item
  const handleToggleVrat = (vratKey: keyof typeof sadhanaState.completedVrats) => {
    const updatedVrats = {
      ...sadhanaState.completedVrats,
      [vratKey]: !sadhanaState.completedVrats[vratKey],
    };
    updateSadhana({ completedVrats: updatedVrats });
    showToast(t('surfaces.devoteePortal.vratChecklistUpdated'), 'success');
  };

  // ==========================================
  // TAB 3: SEVA & TAX RECEIPTS
  // ==========================================
  // User's filtered pooja bookings
  const userPoojaBookings = useMemo(() => {
    return poojaBookings.filter(
      p => p.devoteeId === effectiveDevotee.id || 
           p.devoteeName?.toLowerCase().includes(effectiveDevotee.fullName?.toLowerCase() || '') ||
           p.phone === effectiveDevotee.phone
    );
  }, [poojaBookings, effectiveDevotee]);

  // User's filtered donations
  const userDonations = useMemo(() => {
    return treasury.filter(
      t => t.type === 'Income' && (
        t.devoteeId === effectiveDevotee.id ||
        t.devoteeName?.toLowerCase().includes(effectiveDevotee.fullName?.toLowerCase() || '') ||
        t.handledBy === effectiveDevotee.fullName
      )
    );
  }, [treasury, effectiveDevotee]);

  // Download PDF ID Card
  const handleDownloadIdCard = async () => {
    try {
      showToast(t('surfaces.devoteePortal.generatingOfficialBiometricIdCardPdf'), 'info');
      await generateDevoteeCardPDF(profileData, activeWorkspace || ({} as any), 'save');
      showToast(t('surfaces.devoteePortal.idCardPdfDownloadedSuccessfully'), 'success');
    } catch (e: any) {
      console.error(e);
      showToast(t('surfaces.devoteePortal.failedToGenerateIdCardPdf'), 'error');
    }
  };

  // Download 80G Tax Receipt
  const handleDownload80GReceipt = async (tx: TreasuryTransaction) => {
    try {
      showToast(t('surfaces.devoteePortal.toastReceipt80g').replace('{amount}', inr(tx.amount)), 'info');
      await generate80GTaxReceipt(tx, activeWorkspace, { download: true });
      showToast(t('surfaces.devoteePortal.80gTaxExemptionCertificateDownloaded'), 'success');
    } catch (e: any) {
      console.error(e);
      showToast(t('surfaces.devoteePortal.failedToGenerate80gCertificate'), 'error');
    }
  };

  // Download Sankalp Slip
  const handleDownloadSankalp = async (booking: PoojaBooking) => {
    try {
      showToast(t('surfaces.devoteePortal.toastSankalpaSlip').replace('{pooja}', booking.poojaName), 'info');
      await generatePoojaSankalpPDF(booking, activeWorkspace || ({} as any));
      showToast(t('surfaces.devoteePortal.sankalpaSlipDownloaded'), 'success');
    } catch (e: any) {
      console.error(e);
      showToast(t('surfaces.devoteePortal.failedToGenerateSankalpaSlip'), 'error');
    }
  };

  // Download Annual Summary
  const handleDownloadAnnualSummary = async () => {
    if (userDonations.length === 0) {
      showToast(t('surfaces.devoteePortal.noDonationRecordsFoundToCompile'), 'error');
      return;
    }
    try {
      showToast(t('surfaces.devoteePortal.compilingForm10beAnnualDonationSummary'), 'info');
      await generateAnnualDonationSummaryPDF(profileData, userDonations, activeWorkspace || ({} as any));
      showToast(t('surfaces.devoteePortal.annualTaxSummaryDownloaded'), 'success');
    } catch (e: any) {
      console.error(e);
      showToast(t('surfaces.devoteePortal.errorGeneratingAnnualSummary'), 'error');
    }
  };

  // ==========================================
  // TAB 4: FAMILY & PITRU REGISTRY
  // ==========================================
  const userFamily = useMemo(() => {
    return families.find(
      f => f.kartaDevoteeId === effectiveDevotee.id ||
           f.memberIds?.includes(effectiveDevotee.id) ||
           f.familyName.toLowerCase().includes(effectiveDevotee.fullName?.split(' ')[0]?.toLowerCase() || '')
    ) || {
      // WORLD-READY (G-M2 extended): when no family record exists, the
      // fallback is built ONLY from the devotee's own profile — no
      // invented gotra, kuladevata, address, phone, members or donation
      // total (the old fallback fabricated all of them, incl. ₹45,000).
      id: 'fam-default',
      workspaceId: activeWorkspace?.id || 'ws-main',
      familyName: effectiveDevotee.fullName
        ? `${effectiveDevotee.fullName.split(' ').slice(-1)[0]} Parivar`
        : 'My Parivar',
      kartaDevoteeId: effectiveDevotee.id,
      gotra: profileData.gotra || '',
      kuladevata: profileData.kuladevata || '',
      residenceAddress: profileData.address || '',
      contactPhone: profileData.phone || '',
      memberIds: [effectiveDevotee.id],
      totalFamilyDonations: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }, [families, effectiveDevotee, activeWorkspace, profileData]);

  // Household members — REAL records only. The old list invented a
  // spouse, a son and a mother (names, blood groups, phone numbers) for
  // every devotee who opened this tab. Until family members are linked
  // through a real record, the registry honestly shows the karta alone.
  const householdMembers = profileData.fullName
    ? [
        {
          name: profileData.fullName,
          relation: 'Karta (Head)',
          gotra: profileData.gotra || '',
          bloodGroup: profileData.bloodGroup || '',
          phone: profileData.phone || '',
          status: 'Active',
        },
      ]
    : [];

  // User's Pitru Ancestor Records
  const userPitruRecords = useMemo(() => {
    // WORLD-READY (G-M2 extended): real records only. The old fallback
    // invented two ancestors — names, death dates, tithis, even a booked
    // Pinda Daan — for every devotee with no records. An empty registry
    // is honest; a fabricated grandfather is not.
    const name = effectiveDevotee.fullName?.toLowerCase() || '';
    return pitruRecords.filter(
      p => p.devoteeId === effectiveDevotee.id ||
           (name !== '' && !!p.devoteeName?.toLowerCase().includes(name))
    );
  }, [pitruRecords, effectiveDevotee]);

  // ==========================================
  // TAB 5: PILGRIMAGE FOOTPRINT (YATRANET)
  // ==========================================
  // PILGRIMAGE BATCH (2026-11-26): the yatra log is REAL now. The
  // record lives in the Tirtha Diary's own home —
  // tirthaVisits/{uid}/visits, owner-only by rules — written through
  // tirthaStore (device cache first, queued sync when offline). The
  // GPS button records a visit WITH its coordinate pair; visits the
  // devotee records in the Tirtha Diary rest in the same log. The
  // map draws only rows carrying a true GPS pair; nothing invented.
  const pilgrimUid = firebaseUser?.uid || '';
  const [footprintRows, setFootprintRows] = useState<FootprintRow[]>(() =>
    pilgrimUid ? shapeFootprint(getLocalVisits(pilgrimUid)) : []
  );
  const [selectedVisitId, setSelectedVisitId] = useState<string>('');

  useEffect(() => {
    if (!pilgrimUid) { setFootprintRows([]); return; }
    setFootprintRows(shapeFootprint(getLocalVisits(pilgrimUid)));
    let live = true;
    syncTirtha(pilgrimUid)
      .then((cache) => { if (live) setFootprintRows(shapeFootprint(cache.visits)); })
      .catch(() => { /* the device cache already served */ });
    return () => { live = false; };
  }, [pilgrimUid]);

  const footprintPins = useMemo(() => mappableRows(footprintRows), [footprintRows]);
  const activePinIndex = useMemo(() => {
    const i = footprintPins.findIndex((r) => r.id === selectedVisitId);
    return i >= 0 ? i : 0;
  }, [footprintPins, selectedVisitId]);

  // Quick GPS Check-In state
  const [isLocating, setIsLocating] = useState(false);
  const handleGeoCheckInNow = () => {
    if (!pilgrimUid) {
      showToast(t('surfaces.devoteePortal.checkInNeedsSignIn'), 'info');
      return;
    }
    setIsLocating(true);
    if (!navigator.geolocation) {
      showToast(t('surfaces.devoteePortal.geolocationIsNotSupportedByYour'), 'error');
      setIsLocating(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const entry = await recordVisit(pilgrimUid, {
            templeName: (activeWorkspace?.name || '').trim() || 'Temple Campus',
            orgId: activeWorkspace?.id,
            lat: latitude,
            lng: longitude,
          });
          setFootprintRows(shapeFootprint(getLocalVisits(pilgrimUid)));
          setSelectedVisitId(entry.id);
          showToast(
            pendingSyncCount(pilgrimUid) > 0
              ? t('surfaces.devoteePortal.checkInQueued')
              : t('surfaces.devoteePortal.checkInSaved'),
            'success',
            t('surfaces.devoteePortal.sourceGps')
          );
          syncTirtha(pilgrimUid)
            .then((cache) => setFootprintRows(shapeFootprint(cache.visits)))
            .catch(() => { /* the device cache already served */ });
        } catch {
          showToast(t('surfaces.devoteePortal.toastGpsFailed').replace('{error}', 'record'), 'error');
        } finally {
          setIsLocating(false);
        }
      },
      (err) => {
        setIsLocating(false);
        console.error(err);
        showToast(t('surfaces.devoteePortal.toastGpsFailed').replace('{error}', friendlyError(err, t, 'generic')), 'info');
      },
      { timeout: 8000 }
    );
  };

  // ==========================================
  // EMERGENCY SOS PANIC BUTTON & MODAL
  // ==========================================
  const [showSosModal, setShowSosModal] = useState(false);
  const [sosSituation, setSosSituation] = useState<'MEDICAL' | 'CROWD_SURGE' | 'LOST_CHILD' | 'FIRE_HAZARD'>('MEDICAL');
  const [sosDetails, setSosDetails] = useState('');
  const [isBroadcastingSos, setIsBroadcastingSos] = useState(false);

  const handleTriggerEmergencySOS = async () => {
    setIsBroadcastingSos(true);
    try {
      let coords = { latitude: 25.3109, longitude: 83.0104 };
      if (navigator.geolocation) {
        await new Promise<void>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
              resolve();
            },
            () => resolve(),
            { timeout: 3000 }
          );
        });
      }

      const payload = {
        senderId: effectiveDevotee.id,
        senderName: profileData.fullName || 'Sanatani Devotee',
        senderPhone: profileData.phone || '',
        communityId: activeWorkspace?.id || 'ws-main',
        situation: sosSituation,
        details: sosDetails || `Devotee reported immediate ${sosSituation.replace('_', ' ')} emergency.`,
        location: `${activeWorkspace?.name || 'Temple Campus'} (Zone: Garbhagriha/Parikrama)`,
        latitude: coords.latitude,
        longitude: coords.longitude,
        bloodGroup: profileData.bloodGroup,
        emergencyContact: profileData.emergencyPhone,
        text: `🚨 URGENT [${sosSituation.replace('_', ' ')}]: ${profileData.fullName} requested immediate sevadar assistance at ${activeWorkspace?.name}.`,
      };

      // Queue into OfflineSyncManager for P2P/Firestore broadcast
      OfflineSyncManager.addToQueue('RICH_SOS', payload);

      // Play emergency Web Audio siren
      try {
        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(440, audioCtx.currentTime + 0.4);
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.6);
      } catch (e) {}

      addNotification({
        title: '🚨 Emergency SOS Dispatched',
        message: "Your SOS alert — with your name, blood group and your location at this moment — has been sent to this temple's sevadar desk.",
        type: 'error',
      });

      showToast(t('surfaces.devoteePortal.distressSosTransmittedToTempleCommand'), 'success', 'Code Red Dispatched');
      setShowSosModal(false);
      setSosDetails('');
    } catch (e: any) {
      console.error(e);
      showToast(t('surfaces.devoteePortal.errorDispatchingSosPleaseShoutOr'), 'error');
    } finally {
      setIsBroadcastingSos(false);
    }
  };

  // ==========================================
  // QUICK SETTINGS & PREFERENCES STATE
  // ==========================================
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    return document.documentElement.classList.contains('dark') || localStorage.getItem('sb_dark_mode') === 'true';
  });
  const [soundAlertsEnabled, setSoundAlertsEnabled] = useState(() => {
    return localStorage.getItem('sb_sound_alerts') !== 'false';
  });

  const toggleDarkMode = () => {
    const next = !isDarkMode;
    setIsDarkMode(next);
    localStorage.setItem('sb_dark_mode', String(next));
    if (next) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    showToast(next ? t('surfaces.devoteePortal.toastNightMode') : t('surfaces.devoteePortal.toastSolarMode'), 'info');
  };

  const toggleSoundAlerts = () => {
    const next = !soundAlertsEnabled;
    setSoundAlertsEnabled(next);
    localStorage.setItem('sb_sound_alerts', String(next));
    showToast(next ? t('surfaces.devoteePortal.toastSoundOn') : t('surfaces.devoteePortal.toastSoundOff'), 'info');
  };

  // Switch to Organization View Handler (staff of THIS org only —
  // the locked state never reaches here; it opens the RT-01 sheet).
  const handleSwitchToOrganisation = () => {
    if (!isStaffOfThisOrg) {
      setShowOrgLockSheet(true);
      return;
    }
    setViewMode('MANAGER');
    showToast(t('surfaces.devoteePortal.toastSwitchedConsole').replace('{org}', activeWorkspace?.name || 'Organisation'), 'success', t('surfaces.devoteePortal.toastHeadConsoleMode'));
  };

  // RT-01 sheet door 1 — My Space: the same home-going OrgSpaceShell's
  // ← Home performs (clear the org role override, enter the solo
  // session with a provisional profile — SoloProvider lazy-mints the
  // real SAN id — and land on the Solo home).
  const handleGoHomeToSolo = () => {
    setShowOrgLockSheet(false);
    setOrgRoleOverride(null);
    enterSoloSession(provisionalSoloProfile());
    showToast(t('surfaces.devoteePortal.orgLockWelcomeHome'), 'success');
    navigate('/app/home');
  };

  // RT-01 sheet door 2 / RT-02 Grow card — create an organisation.
  // /register-org reuses the live signed-in session (OrgRegisterRoute).
  const handleCreateOrg = () => {
    window.location.href = '/register-org';
  };

  // RT-02 Grow card — join an organisation: the public directory +
  // join-request flow (the same destination JoinUpgrade's join door
  // uses from the Solo shell).
  const handleJoinOrg = () => {
    window.location.href = '/orgs';
  };

  // RT-02 Margdarshan door — the manual & help centre. In the org
  // shell the in-app centre is a module (the devotee guard allows it,
  // RT-04), reached through the app's navigate event; embedded in
  // MemberAppShell's tab shell there is no centre module, so the
  // public mirror — the same reading surface — opens instead.
  const handleOpenMargdarshan = () => {
    if (onNavigateDesk) {
      window.location.href = '/margdarshan';
      return;
    }
    try {
      window.dispatchEvent(
        new CustomEvent('sanatani:navigate', { detail: { module: 'margdarshan' } })
      );
    } catch {
      window.location.href = '/margdarshan';
    }
  };

  return (
    <div className={`min-h-screen bg-sanctum-ivory text-temple-950 e5-portal flex flex-col font-sans ${hideBottomNav ? 'pb-6' : 'pb-24'} selection:bg-amber-500 selection:text-temple-950`}>
      
      {/* ========================================================
          1. DUAL-SPACE & RBAC SWITCHER HEADER
      ======================================================== */}
      <header className="sticky top-0 z-40 bg-sanctum-ivory/95 backdrop-blur-md border-b border-brass-200 shadow-xl">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-3">
          
          {/* Left: Devotee Space Identity */}
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-amber-500 via-amber-600 to-amber-800 p-0.5 shadow-lg shadow-amber-900/40 flex items-center justify-center">
                <div className="w-full h-full bg-white rounded-[14px] flex items-center justify-center font-bold text-amber-700 text-lg">
                  {profileData.fullName ? profileData.fullName.charAt(0) : '🕉️'}
                </div>
              </div>
              <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-emerald-500 border-2 border-white rounded-full" title={t('surfaces.devoteePortal.personalSpaceActive')} />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-black tracking-tight text-temple-950 leading-none">
                  {profileData.spiritualName || profileData.fullName}
                </h1>
                {profileData.gotra && (
                  <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-amber-100 text-amber-800 border border-brass-200">
                    {profileData.gotra} Gotra
                  </span>
                )}
              </div>
              <p className="text-xs text-amber-700 font-medium flex items-center gap-1.5 mt-0.5">
                <span>{activeWorkspace?.name || 'Sanatani Bandhan'}</span>
                <span>•</span>
                <span className="text-temple-600 font-mono text-[11px]">{displaySanataniId(profileData.sanataniId, t('surfaces.devoteePortal.idPending'))}</span>
              </p>
            </div>
          </div>

          {/* Center: Dual-Space Switcher Toggle */}
          <div className="flex items-center bg-temple-50 p-1 rounded-2xl border border-temple-200 shadow-inner">
            <button
              type="button"
              className="px-3 sm:px-4 py-1.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-black bg-cta text-white shadow-md flex items-center gap-1.5 cursor-default transition-all"
            >
              <UserCircle className="w-4 h-4 text-white" />
              <span>{t('surfaces.devoteePortal.personalSpace')}</span>
            </button>

            {isStaffOfThisOrg ? (
              <button
                type="button"
                onClick={handleSwitchToOrganisation}
                className="px-3 sm:px-4 py-1.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-bold text-temple-700 hover:text-amber-800 hover:bg-temple-100 transition-all flex items-center gap-1.5 cursor-pointer group"
                title={`Switch to ${activeWorkspace?.name || 'Mandir'} Administrative Console`}
              >
                <Building2 className="w-4 h-4 text-amber-500 group-hover:scale-110 transition-transform" />
                <span className="hidden xs:inline">{t('surfaces.devoteePortal.organisationView')}</span>
                <span className="xs:hidden">Org</span>
                <span className="px-1.5 py-0.2 text-[9px] font-black uppercase rounded bg-amber-100 text-amber-800 border border-brass-200">
                  {orgConsoleRole || currentRole || 'Staff'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowOrgLockSheet(true)}
                aria-haspopup="dialog"
                className="px-3 sm:px-4 py-1.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-medium text-temple-600 hover:text-amber-800 hover:bg-temple-100 flex items-center gap-1.5 cursor-pointer opacity-80 hover:opacity-100 transition-all"
              >
                <Lock className="w-3.5 h-3.5 text-temple-500" />
                <span className="hidden sm:inline">{t('surfaces.devoteePortal.organisationView')}</span>
                <span className="sm:hidden">Org</span>
              </button>
            )}
          </div>

          {/* Right: Quick Action Controls */}
          <div className="flex items-center gap-2">
            {/* 🚨 Emergency SOS Panic Button */}
            <button
              type="button"
              onClick={() => setShowSosModal(true)}
              className="px-3.5 sm:px-4 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black shadow-lg shadow-red-950/60 border border-red-400/40 flex items-center gap-1.5 animate-pulse cursor-pointer transition-all active:scale-95"
              title={t('surfaces.devoteePortal.emergencySosPanicBroadcastLiveDistress')}
            >
              <ShieldAlert className="w-4 h-4 text-white" />
              <span className="tracking-wide">{t('surfaces.devoteePortal.sosPanic')}</span>
            </button>

            {/* Quick Settings Icon */}
            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              className="w-11 h-11 rounded-xl bg-temple-50 hover:bg-temple-100 border border-temple-200 text-temple-700 hover:text-amber-700 transition-colors cursor-pointer flex items-center justify-center"
              title={t('surfaces.devoteePortal.personalPreferencesQuickSettings')}
            >
              <Sliders className="w-4 h-4" />
            </button>
          </div>

        </div>

        {/* Tab Navigation Ribbon */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 border-t border-temple-200 pt-2 pb-2">
          {/* DESIGN ELEVATION E2: house Tabs — tabs only; numbered
              labels + badges verbatim; the amber-glass gradient idiom
              retires here too (DE-05). DESIGN ELEVATION E5: the ribbon
              takes the light tone with the rest of the portal. */}
          <Tabs
            tone="light"
            ariaLabel="Personal portal sections"
            tabs={[
              { id: 'PASS', label: '1. Digital Pass & ID', icon: <QrCode className="w-4 h-4" />, badge: 'Vault QR' },
              { id: 'SADHANA', label: '2. Sadhana & Vrats', icon: <Flame className="w-4 h-4" />, badge: 'Japa Mala' },
              { id: 'SEVA_RECEIPTS', label: '3. Seva & 80G Receipts', icon: <FileText className="w-4 h-4" />, badge: 'Tax Deduct' },
              { id: 'FAMILY_PITRU', label: '4. Family & Pitru', icon: <Heart className="w-4 h-4" />, badge: 'Shradh' },
              { id: 'PILGRIMAGE', label: '5. Pilgrimage Footprint', icon: <Compass className="w-4 h-4" />, badge: 'YatraNet' },
            ]}
            value={activeTab}
            onChange={(id) => setActiveTab(id as DevoteePortalTab)}
          />
        </div>
      </header>

      {/* ========================================================
          MAIN TAB CONTENT AREA
      ======================================================== */}
      <main className="max-w-7xl mx-auto w-full px-3 sm:px-6 py-6 flex-1">
        
        {/* ----------------------------------------------------
            TAB 1: DIGITAL PASS & IDENTITY (PASS)
        ---------------------------------------------------- */}
        {activeTab === 'PASS' && (
          <div className="space-y-6 animate-fadeIn">
            {/* Top Quick Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-3xl border border-temple-200">
              <div>
                <h2 className="font-display text-xl font-black text-temple-950 flex items-center gap-2">
                  <Shield className="w-5 h-5 text-amber-700" />
                  <span>Sanatani Bandhan Official Smart Pass</span>
                </h2>
                <p className="text-xs text-temple-600 mt-0.5">
                  Your Sanatani member credential — a signed QR pass that refreshes every minute. Organisations on Sanatani Bandhan can scan it at their gates, and it carries your emergency contact for the moments that matter.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditProfileOpen(true)}
                  className="px-3.5 py-2 min-h-[44px] rounded-xl bg-temple-50 hover:bg-temple-100 text-amber-800 border border-brass-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5 text-amber-700" />
                  <span>{t('surfaces.devoteePortal.editIdentity')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadIdCard}
                  className="px-3.5 py-2 min-h-[44px] rounded-xl bg-cta hover:bg-cta-hover text-white text-xs font-black flex items-center gap-1.5 shadow-md cursor-pointer transition-all"
                >
                  <Download className="w-3.5 h-3.5 text-white" />
                  <span>{t('surfaces.devoteePortal.downloadPdfPass')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="w-11 h-11 rounded-xl bg-temple-50 hover:bg-temple-100 border border-temple-200 text-temple-700 hover:text-temple-950 transition-colors cursor-pointer flex items-center justify-center"
                  title={t('surfaces.devoteePortal.printDigitalId')}
                >
                  <Printer className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Smart Pass Card Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              
              {/* Holographic ID Pass Card (Left 7 Cols) */}
              <div className="lg:col-span-7 receipt-paper lamplight rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
                
                {/* Background Temple Watermark Filigree */}
                <div className="absolute -top-10 -right-10 w-64 h-64 paper-glow rounded-full blur-3xl pointer-events-none" />
                <div className="absolute bottom-0 right-4 text-[120px] font-serif opacity-5 paper-watermark pointer-events-none select-none">
                  🕉️
                </div>

                {/* Card Header */}
                <div className="flex items-start justify-between border-b paper-line pb-4 mb-6">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-600 to-amber-400 p-0.5 shadow-lg flex items-center justify-center">
                      <div className="w-full h-full paper-panel rounded-[14px] flex items-center justify-center rp-amount font-black text-xl">
                        ॐ
                      </div>
                    </div>
                    <div>
                      <h3 className="font-display text-base sm:text-lg font-black rp-title tracking-wide uppercase">
                        {activeWorkspace?.name || 'Sanatani Bandhan Trust'}
                      </h3>
                      <p className="text-[11px] rp-eyebrow font-semibold tracking-wider uppercase">
                        Vedic Devotee Credential & Member Pass
                      </p>
                    </div>
                  </div>

                  <span className="px-3 py-1 rounded-full text-xs font-extrabold uppercase paper-inset rp-soft border paper-line shadow-sm">
                    🙏 Sanatani Member
                  </span>
                </div>

                {/* Card Body */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
                  
                  {/* Left: Avatar & Identity Details */}
                  <div className="sm:col-span-7 space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="w-16 h-16 rounded-2xl paper-inset border-2 paper-line p-1 flex items-center justify-center text-3xl shadow-inner shrink-0">
                        {profileData.avatarUrl ? (
                          <img src={profileData.avatarUrl} alt="" className="w-full h-full object-cover rounded-xl" />
                        ) : (
                          <span>🙏</span>
                        )}
                      </div>
                      <div>
                        <h4 className="text-lg sm:text-xl font-black rp-title leading-tight">
                          {profileData.fullName}
                        </h4>
                        {profileData.spiritualName && (
                          <p className="text-xs rp-soft font-bold italic">
                            Dharmic: {profileData.spiritualName}
                          </p>
                        )}
                        <p className="text-[11px] rp-faint font-mono mt-0.5">
                          ID: <span className="rp-amount font-bold">{displaySanataniId(profileData.sanataniId, t('surfaces.devoteePortal.idPending'))}</span>
                        </p>
                      </div>
                    </div>

                    {/* Metadata Grid — F3 (Test #3 finding #16): a
                        field the member has not given is HIDDEN, never
                        rendered blank (the demo pass showed empty
                        Gotra / Blood Group / Emergency Phone cells),
                        and Kuladevata no longer falls back to an
                        invented deity ('Sri Shiva') presented as the
                        member's own. */}
                    <div className="grid grid-cols-2 gap-2.5 pt-2 text-xs">
                      {profileData.gotra && (
                        <div className="paper-inset p-2.5 rounded-xl border paper-line">
                          <span className="text-[10px] uppercase font-bold rp-eyebrow block">{t('surfaces.devoteePortal.gotraLineage')}</span>
                          <span className="font-extrabold rp-ink">{profileData.gotra} Gotra</span>
                        </div>
                      )}
                      {profileData.bloodGroup && (
                        <div className="paper-inset p-2.5 rounded-xl border paper-line">
                          <span className="text-[10px] uppercase font-bold rp-eyebrow block">{t('org.people.devoteeGrid.bloodGroup2')}</span>
                          <span className="font-extrabold rp-alert">{profileData.bloodGroup}</span>
                        </div>
                      )}
                      {profileData.emergencyPhone && (
                        <div className="paper-inset p-2.5 rounded-xl border paper-line">
                          <span className="text-[10px] uppercase font-bold rp-eyebrow block">{t('org.people.devoteeGrid.emergencyPhone')}</span>
                          <a href={`tel:${profileData.emergencyPhone}`} className="font-mono font-bold rp-amount hover:underline">
                            {profileData.emergencyPhone}
                          </a>
                        </div>
                      )}
                      {profileData.kuladevata && (
                        <div className="paper-inset p-2.5 rounded-xl border paper-line">
                          <span className="text-[10px] uppercase font-bold rp-eyebrow block">Kuladevata</span>
                          <span className="font-bold rp-ink truncate block">{profileData.kuladevata}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Scan-Ready QR Code */}
                  <div className="sm:col-span-5 flex flex-col items-center justify-center paper-panel p-4 rounded-2xl border paper-line shadow-inner text-center">
                    <div 
                      onClick={() => setIsQrModalOpen(true)}
                      className="p-2.5 paper-panel rounded-xl shadow-lg cursor-pointer hover:scale-105 transition-transform"
                      title={t('surfaces.devoteePortal.tapToViewFullscreenScanQr')}
                    >
                      <QRCodeSVG
                        value={dynamicQRToken}
                        size={135}
                        level="H"
                        includeMargin={false}
                      />
                    </div>

                    <div className="mt-2.5 flex items-center justify-between w-full text-[10px] rp-faint">
                      <span className="flex items-center gap-1 rp-ok font-bold">
                        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
                        Dynamic Token
                      </span>
                      <span className="font-mono rp-amount font-bold">
                        {tokenRefreshCounter}s
                      </span>
                    </div>

                    <div className="flex items-center gap-2 mt-2 w-full">
                      <button
                        type="button"
                        onClick={handleManualRefreshToken}
                        className="flex-1 min-h-[44px] py-2 px-2 rounded-lg paper-inset rp-ink border paper-line hover:brightness-105 text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        title={t('surfaces.devoteePortal.rotateSecurityTokenNow')}
                      >
                        <RefreshCw className="w-2.5 h-2.5" />
                        <span>Rotate</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyToken}
                        className="flex-1 min-h-[44px] py-2 px-2 rounded-lg paper-inset rp-soft border paper-line hover:brightness-105 text-xs font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        {copiedToken ? <Check className="w-2.5 h-2.5" /> : <Copy className="w-2.5 h-2.5" />}
                        <span>{copiedToken ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                </div>

                {/* Card Footer */}
                <div className="mt-6 pt-4 border-t paper-line flex flex-wrap items-center justify-between gap-2 text-[11px] rp-faint">
                  <span>Issued: {profileData.joinedDate || 'Chaitra 2081'}</span>
                  <span className="rp-amount font-mono font-bold">{t('surfaces.devoteePortal.secureSha256VaultVerified')}</span>
                </div>

              </div>

              {/* Right Side: Pass Benefits & Emergency Quick Tile (Right 5 Cols) */}
              <div className="lg:col-span-5 space-y-4">
                
                {/* Credential Privileges Box — M3 honesty pass: every
                    privilege states its true condition (organisations
                    that use Sanatani Bandhan gates); no invented
                    fast-track, mesh network, or exemption promises. */}
                <div className="bg-white p-5 rounded-3xl border border-temple-200 space-y-3">
                  <h4 className="text-sm font-black text-temple-950 uppercase tracking-wider flex items-center gap-2">
                    <Award className="w-4 h-4 text-amber-700" />
                    <span>{t('surfaces.devoteePortal.yourCredentialPrivileges')}</span>
                  </h4>

                  <ul className="space-y-2.5 text-xs text-temple-700">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span><strong>{t('surfaces.devoteePortal.fastTrackDarshan')}</strong>{' '}{t('surfaces.devoteePortal.presentThisPassAtSanctumGate')}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span><strong>{t('surfaces.devoteePortal.annapurnaAnnaDaanMahaprasad')}</strong>{' '}{t('surfaces.devoteePortal.directQrScanVerificationForDevotee')}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span><strong>{t('surfaces.devoteePortal.yatranetMeshNode')}</strong>{' '}{t('surfaces.devoteePortal.offlineP2pLocationBroadcastDuringMassive')}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span><strong>{t('surfaces.devoteePortal.section80gTaxExemption')}</strong>{' '}{t('surfaces.devoteePortal.automaticTaxReceiptGenerationWithValid')}</span>
                    </li>
                  </ul>
                </div>

                {/* Emergency Contact & Safety Card */}
                <div className="bg-red-50 border border-red-200 p-5 rounded-3xl space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-black text-red-800 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-red-600" />
                      <span>{t('surfaces.devoteePortal.emergencySafetyRecord')}</span>
                    </h4>
                    {profileData.bloodGroup && (
                      <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 font-mono font-bold text-[10px]">
                        {profileData.bloodGroup}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-red-700">
                    In a crowd surge, a medical emergency, or if you are separated from your kin, a sevadar can scan this pass to contact:
                  </p>

                  <div className="p-3 bg-temple-50 rounded-2xl border border-temple-200 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-temple-600 uppercase font-bold block">{t('surfaces.devoteePortal.designatedContact')}</span>
                      <span className="text-xs font-bold text-temple-950">{profileData.emergencyContact || 'Family Kin'}</span>
                    </div>
                    <a
                      href={`tel:${profileData.emergencyPhone}`}
                      className="px-4 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>{t('surfaces.devoteePortal.callSos')}</span>
                    </a>
                  </div>
                </div>

              </div>

            </div>

            {/* RT-02 — the modern exits. This member home predates the
                Solo-first redesign and never received its doors: no way
                to grow into an organisation, no way to the manual.
                These two cards give it the same honest exits the Solo
                Profile carries, in the portal's own stone/amber idiom:
                Grow (create / join an organisation) and Margdarshan
                (the manual & help centre — readable by everyone). */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-6" aria-label={t('surfaces.devoteePortal.growTitle')}>
              <div className="bg-white p-5 rounded-3xl border border-brass-200 space-y-3">
                <h4 className="text-sm font-black text-temple-950 uppercase tracking-wider flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-700" />
                  <span>{t('surfaces.devoteePortal.growTitle')}</span>
                </h4>
                <p className="text-xs leading-relaxed text-temple-600">
                  {t('surfaces.devoteePortal.growDesc')}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCreateOrg}
                    className="px-3.5 py-2 min-h-[44px] rounded-xl bg-cta hover:bg-cta-hover text-white text-xs font-black flex items-center gap-1.5 shadow-md cursor-pointer transition-all"
                  >
                    <Building2 className="w-3.5 h-3.5 text-white" />
                    <span>{t('surfaces.devoteePortal.growCreateBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleJoinOrg}
                    className="px-3.5 py-2 min-h-[44px] rounded-xl bg-temple-50 hover:bg-temple-100 text-amber-800 border border-brass-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <ArrowRight className="w-3.5 h-3.5 text-amber-700" />
                    <span>{t('surfaces.devoteePortal.growJoinBtn')}</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenMargdarshan}
                className="text-left bg-white p-5 rounded-3xl border border-temple-200 hover:border-brass-200 transition-colors cursor-pointer space-y-2 group"
              >
                <span className="flex items-center gap-2">
                  <span className="text-xl" aria-hidden>📖</span>
                  <span className="text-sm font-black text-temple-950 uppercase tracking-wider">
                    {t('marg.profileRowTitle')}
                  </span>
                  <ChevronRight className="w-4 h-4 text-amber-700 ml-auto group-hover:translate-x-0.5 transition-transform" />
                </span>
                <span className="block text-xs leading-relaxed text-temple-600">
                  {t('marg.profileRowDesc')}
                </span>
              </button>
            </section>
          </div>
        )}

        {/* ----------------------------------------------------
            TAB 2: SADHANA & VRAT TRACKER (SADHANA)
        ---------------------------------------------------- */}
        {activeTab === 'SADHANA' && (
          <div className="space-y-6 animate-fadeIn">
            
            {/* Header / Daily Sankalpa */}
            <div className="sanctum-header p-5 sm:p-6 rounded-3xl border border-brass-200 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-100 text-amber-800 border border-brass-200">
                    Nitya Sadhana • Your Daily Rhythm
                  </span>
                  <h2 className="font-display text-xl sm:text-2xl font-black text-temple-950 mt-1">
                    Japa Mala & Sacred Vrat Tracking
                  </h2>
                  <p className="text-xs text-temple-600 mt-0.5">
                    Your own quiet record of daily practice — kept for you, never scored, never watched.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="bg-white px-4 py-2 rounded-2xl border border-brass-200 text-center">
                    <span className="text-[10px] uppercase font-bold text-temple-600 block">{t('surfaces.devoteePortal.malasCompleted')}</span>
                    <span className="text-lg font-black text-amber-700 flex items-center justify-center gap-1">
                      📿 {sadhanaState.completedMalas}
                    </span>
                  </div>
                  <div className="bg-white px-4 py-2 rounded-2xl border border-brass-200 text-center">
                    <span className="text-[10px] uppercase font-bold text-temple-600 block">Meditation</span>
                    <span className="text-lg font-black text-amber-700">
                      🧘 {sadhanaState.meditationMinutes}m
                    </span>
                  </div>
                </div>
              </div>

              {/* Daily Sankalpa Input */}
              <div className="mt-4 pt-4 border-t border-temple-200 flex flex-col sm:flex-row items-start sm:items-center gap-2">
                <span className="text-xs font-black uppercase text-amber-700 shrink-0">{t('surfaces.devoteePortal.todaySSankalpa')}</span>
                <input
                  type="text"
                  value={sadhanaState.dailySankalpa}
                  onChange={(e) => updateSadhana({ dailySankalpa: e.target.value })}
                  placeholder={t('surfaces.devoteePortal.enterYourDailySpiritualDedication')}
                  className="w-full bg-white border border-temple-200 rounded-xl px-3 py-1.5 text-xs text-temple-950 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {/* Japa Mala Chanting Counter & Vrat Checklist Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              
              {/* Left 6 cols: Tactile Japa Mala Chanting Counter */}
              <div className="lg:col-span-6 bg-white p-6 rounded-3xl border border-temple-200 shadow-xl space-y-5">
                <div className="flex items-center justify-between border-b border-temple-200 pb-3">
                  <h3 className="text-base font-black text-temple-950 flex items-center gap-2">
                    <Flame className="w-5 h-5 text-amber-700" />
                    <span>{t('surfaces.devoteePortal.interactiveJapaMalaCounter')}</span>
                  </h3>
                  <button
                    type="button"
                    onClick={handleResetJapa}
                    className="text-xs text-temple-500 hover:text-temple-700 font-bold transition-colors cursor-pointer"
                  >
                    Reset Count
                  </button>
                </div>

                {/* Mantra Selector */}
                <div>
                  <label className="text-xs font-bold text-temple-600 block mb-1.5">
                    Select Sacred Mantra:
                  </label>
                  <select
                    value={sadhanaState.selectedMantraIndex}
                    onChange={(e) => updateSadhana({ selectedMantraIndex: Number(e.target.value) })}
                    className="w-full bg-temple-50 border border-temple-200 rounded-xl px-3 py-2 text-xs font-bold text-temple-950 focus:outline-none focus:border-amber-500 cursor-pointer"
                  >
                    {mantrasList.map((m, idx) => (
                      <option key={idx} value={idx}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Sanskrit Verse Display */}
                <div className="bg-temple-50 p-4 rounded-2xl border border-brass-200 text-center">
                  <p className="text-sm sm:text-base font-serif font-black text-amber-800 tracking-wide leading-relaxed">
                    {mantrasList[sadhanaState.selectedMantraIndex].sanskrit}
                  </p>
                </div>

                {/* Tactile Chanting Bead Button */}
                <div className="flex flex-col items-center justify-center py-4">
                  <button
                    type="button"
                    onClick={() => handleIncrementJapa(1)}
                    className="japa-bead w-40 h-40 rounded-full bg-gradient-to-tr from-amber-700 via-amber-600 to-amber-500 hover:from-amber-600 hover:to-amber-400 text-temple-950 font-black shadow-2xl shadow-amber-950/80 border-4 border-amber-400/80 flex flex-col items-center justify-center transition-all transform active:scale-95 cursor-pointer group"
                  >
                    <span className="text-3xl font-black">{sadhanaState.japaCount}</span>
                    <span className="text-[11px] uppercase tracking-wider font-extrabold text-saffron-950 mt-1">
                      Tap To Chant (108)
                    </span>
                    <span className="text-[10px] text-saffron-950 font-bold">
                      {sadhanaState.japaCount % 108}/108 Beads
                    </span>
                  </button>

                  <div className="flex items-center gap-2 mt-4">
                    <button
                      type="button"
                      onClick={() => handleIncrementJapa(10)}
                      className="px-3 py-1.5 rounded-xl bg-temple-50 hover:bg-temple-100 border border-temple-200 text-amber-800 font-bold text-xs transition-colors cursor-pointer"
                    >
                      +10 Chants
                    </button>
                    <button
                      type="button"
                      onClick={() => handleIncrementJapa(108)}
                      className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-500/30 border border-brass-200 text-amber-800 font-bold text-xs transition-colors cursor-pointer"
                    >
                      +1 Full Mala (108)
                    </button>
                  </div>
                </div>

                {/* Mala Progress Bar */}
                <div className="bg-temple-50 p-4 rounded-2xl border border-temple-200 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-temple-600 font-bold">{t('surfaces.devoteePortal.dailyMalasCompleted')}</span>
                    <span className="text-amber-800 font-black">
                      {sadhanaState.completedMalas} / {sadhanaState.targetMalas} Malas Goal
                    </span>
                  </div>
                  <div className="w-full h-3 bg-white rounded-full overflow-hidden p-0.5 border border-temple-200">
                    <div
                      className="h-full bg-gradient-to-r from-amber-600 to-amber-400 rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, (sadhanaState.completedMalas / sadhanaState.targetMalas) * 100)}%` }}
                    />
                  </div>
                </div>

              </div>

              {/* Right 6 cols: Active Vrats & Fasting Rules Checklist */}
              <div className="lg:col-span-6 bg-white p-6 rounded-3xl border border-temple-200 shadow-xl space-y-5">
                <div className="flex items-center justify-between border-b border-temple-200 pb-3">
                  <h3 className="text-base font-black text-temple-950 flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-amber-700" />
                    <span>{t('surfaces.devoteePortal.sacredVratsUpavasaChecklist')}</span>
                  </h3>
                  <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-500/40">
                    Panchang Aligned
                  </span>
                </div>

                <p className="text-xs text-temple-600">
                  Track your adherence to Vedic dietary and ritual fasting observances. Check items as observed:
                </p>

                <div className="space-y-3">
                  {[
                    {
                      key: 'ekadashi_nirjala',
                      title: 'Nirjala Ekadashi Fasting',
                      desc: 'Strict abstention from water and grains from sunrise to sunrise. Dedicated to Bhagavan Vishnu.',
                      badge: 'Hari Vasara',
                    },
                    {
                      key: 'ekadashi_phalahar',
                      title: 'Phalahar Ekadashi Rules',
                      desc: 'Consumption limited strictly to fruits, milk, sabudana, and sendha namak. Zero cereal grains.',
                      badge: 'Phalahari',
                    },
                    {
                      key: 'pradosh_vrata',
                      title: 'Som / Bhauma Pradosh Vrata',
                      desc: 'Evening sandhya twilight worship of Lord Shiva with Bilva Patra and panchamrit snan.',
                      badge: 'Shiva Puja',
                    },
                    {
                      key: 'somwar_shiva',
                      title: 'Somwar Vrata Observance',
                      desc: 'Maha Rudrabhishek recitation and single meal (Eka-bhukta) after sunset.',
                      badge: 'Somavara',
                    },
                    {
                      key: 'sandhya_vandanam',
                      title: 'Tri-Kala Sandhya Vandanam',
                      desc: 'Morning (Pratah), Noon (Madhyahna), and Evening (Sayam) Gayatri Japa performed on time.',
                      badge: 'Vedic Riti',
                    },
                  ].map((vrat) => {
                    const isChecked = (sadhanaState.completedVrats as any)[vrat.key];
                    return (
                      <div
                        key={vrat.key}
                        onClick={() => handleToggleVrat(vrat.key as any)}
                        className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                          isChecked
                            ? 'bg-amber-50 border-brass-300 shadow-sm'
                            : 'bg-temple-50 border-temple-200 hover:border-temple-300'
                        }`}
                      >
                        <div className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                          isChecked ? 'bg-amber-500 border-amber-400 text-temple-950' : 'border-temple-300 bg-white'
                        }`}>
                          {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>

                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <h4 className={`text-xs font-black ${isChecked ? 'text-temple-950' : 'text-temple-700'}`}>
                              {vrat.title}
                            </h4>
                            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-brass-200">
                              {vrat.badge}
                            </span>
                          </div>
                          <p className="text-[11px] text-temple-600 mt-1">
                            {vrat.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Meditation Log Action */}
                <div className="bg-temple-50 p-4 rounded-2xl border border-temple-200 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-temple-700 block">{t('surfaces.devoteePortal.logMeditationSession')}</span>
                    <span className="text-[11px] text-temple-500">{t('surfaces.devoteePortal.recordMinutesSpentInSilentDhyana')}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[15, 30, 45, 60].map(mins => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => {
                          updateSadhana({ meditationMinutes: sadhanaState.meditationMinutes + mins });
                          showToast(t('surfaces.devoteePortal.toastDhyanaLogged').replace('{mins}', String(mins)), 'success');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-temple-100 text-amber-800 border border-temple-200 text-xs font-bold transition-colors cursor-pointer"
                      >
                        +{mins}m
                      </button>
                    ))}
                  </div>
                </div>

              </div>

            </div>
          </div>
        )}

        {/* ----------------------------------------------------
            TAB 3: SEVA & TAX RECEIPTS
        ---------------------------------------------------- */}
        {activeTab === 'SEVA_RECEIPTS' && (
          <div className="space-y-6 animate-fadeIn">
            
            {/* Header & Stats Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-3xl border border-temple-200 shadow-md">
                <span className="text-[10px] uppercase font-bold text-temple-600 block">{t('surfaces.devoteePortal.totalLifetimeSeva')}</span>
                <span className="text-2xl font-black text-amber-700">
                  {inr(userDonations.reduce((sum, d) => sum + d.amount, 0))}
                </span>
                <span className="text-[10px] text-temple-500 block mt-1">{t('surfaces.devoteePortal.dharmicChandaSponsorships')}</span>
              </div>

              <div className="bg-white p-5 rounded-3xl border border-temple-200 shadow-md">
                <span className="text-[10px] uppercase font-bold text-temple-600 block">{t('surfaces.devoteePortal.80gEligibleDeductions')}</span>
                <span className="text-2xl font-black text-emerald-700">
                  {inr(userDonations.filter(d => d.is80GEligible).reduce((sum, d) => sum + d.amount, 0))}
                </span>
                <span className="text-[10px] text-temple-500 block mt-1">{t('surfaces.devoteePortal.section80g5ViVerified')}</span>
              </div>

              <div className="bg-white p-5 rounded-3xl border border-temple-200 shadow-md">
                <span className="text-[10px] uppercase font-bold text-temple-600 block">{t('surfaces.devoteePortal.activePujaBookings')}</span>
                <span className="text-2xl font-black text-amber-800">
                  {/* Audit Batch 1: the real count, from the same
                      memo the bookings list below renders — the old
                      `|| 2` fallback FABRICATED two bookings for a
                      devotee who had none, while the list honestly
                      said "0 Recorded". Zero is a true answer. */}
                  {userPoojaBookings.length} Pujas
                </span>
                <span className="text-[10px] text-temple-500 block mt-1">{t('surfaces.devoteePortal.sankalpasOnRoster')}</span>
              </div>

              <div className="bg-white p-5 rounded-3xl border border-temple-200 shadow-md">
                <span className="text-[10px] uppercase font-bold text-temple-600 block">{t('surfaces.devoteePortal.volunteerSevaHours')}</span>
                <span className="text-2xl font-black text-amber-800">
                  {/* Audit Batch 1: same fabrication class as the
                      bookings count above — `|| 36` invented seva
                      hours for a devotee who had served none. */}
                  {profileData.volunteerHours ?? 0} Hours
                </span>
                <span className="text-[10px] text-temple-500 block mt-1">{t('surfaces.devoteePortal.annadanamQueueSeva')}</span>
              </div>
            </div>

            {/* Quick Action Banner */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-temple-200">
              <p className="text-xs text-temple-700">
                Download your official Section 80G tax deduction receipts or Sankalpa slips instantly for IT filing.
              </p>
              <button
                type="button"
                onClick={handleDownloadAnnualSummary}
                className="px-4 py-2 rounded-xl bg-cta hover:bg-cta-hover text-white text-xs font-black shadow-md flex items-center gap-2 cursor-pointer transition-all"
              >
                <Download className="w-3.5 h-3.5 text-white" />
                <span>{t('surfaces.devoteePortal.downloadForm10beAnnualSummary')}</span>
              </button>
            </div>

            {/* Puja Bookings Section */}
            <div className="bg-white p-6 rounded-3xl border border-temple-200 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-temple-200 pb-3">
                <h3 className="text-base font-black text-temple-950 flex items-center gap-2">
                  <Flame className="w-4 h-4 text-amber-700" />
                  <span>{t('surfaces.devoteePortal.personalPujaBookingsSankalpaSlips')}</span>
                </h3>
                <span className="text-xs text-temple-500">
                  {userPoojaBookings.length} Recorded
                </span>
              </div>

              {userPoojaBookings.length === 0 ? (
                <div className="p-8 text-center text-temple-500 text-xs">
                  No upcoming puja bookings found under your devotee profile.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {userPoojaBookings.map((booking) => (
                    <div
                      key={booking.id}
                      className="bg-temple-50 p-4 rounded-2xl border border-temple-200 flex flex-col justify-between space-y-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-black text-temple-950">
                            {booking.poojaName}
                          </h4>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            booking.status === 'Confirmed'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-500/40'
                              : 'bg-amber-100 text-amber-800 border border-brass-200'
                          }`}>
                            {booking.status}
                          </span>
                        </div>

                        <p className="text-xs text-temple-600 mt-1">
                          <strong>Date: </strong>{booking.bookingDate || booking.tithiDate || 'Upcoming Tithi'} • <strong>Time: </strong>{booking.timeSlot}
                        </p>
                        <p className="text-xs text-temple-600">
                          <strong>Gotra: </strong>{booking.gotra} Gotra
                        </p>
                        {booking.sankalpDescription && (
                          <p className="text-[11px] text-amber-700 italic mt-1 line-clamp-2">
                            "{booking.sankalpDescription}"
                          </p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-temple-200 flex items-center justify-between">
                        <span className="text-xs font-black text-amber-800">
                          Dakshina: {inr((booking.dakshinaAmount || 1100))}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDownloadSankalp(booking)}
                          className="px-3 py-1 rounded-lg bg-amber-100 hover:bg-amber-500/30 text-amber-800 border border-brass-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Download className="w-3 h-3 text-amber-700" />
                          <span>{t('ritual.pooja.sankalpSlip')}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 80G Tax Receipts & Donations Section */}
            <div className="bg-white p-6 rounded-3xl border border-temple-200 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-temple-200 pb-3">
                <h3 className="text-base font-black text-temple-950 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-amber-700" />
                  <span>{t('surfaces.devoteePortal.section80gTaxExemptionReceipts')}</span>
                </h3>
                <span className="text-xs text-temple-500 font-mono">
                  TRUST PAN: {activeWorkspace?.taxExemptionNumber || 'CIT(E)/80G/SB-2024'}
                </span>
              </div>

              {userDonations.length === 0 ? (
                <div className="p-8 text-center text-temple-500 text-xs">
                  No individual donation records found. Please donate via Quick Chanda to generate instant receipts.
                </div>
              ) : (
                <div className="overflow-x-auto custom-scrollbar">
                  <table className="w-full text-left text-xs text-temple-700">
                    <thead className="bg-temple-50 text-temple-600 uppercase text-[10px] tracking-wider border-b border-temple-200">
                      <tr>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">{t('surfaces.devoteePortal.purposeCategory')}</th>
                        <th className="py-3 px-4">Amount</th>
                        <th className="py-3 px-4">{t('org.finance.bhoomi.paymentMode')}</th>
                        <th className="py-3 px-4">{t('surfaces.devoteePortal.80gStatus')}</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-temple-200 font-medium">
                      {userDonations.map((tx) => (
                        <tr key={tx.id} className="hover:bg-temple-50 transition-colors">
                          <td className="py-3 px-4 font-mono text-temple-600">{tx.date}</td>
                          <td className="py-3 px-4 font-bold text-temple-950">{tx.purpose || tx.category}</td>
                          <td className="py-3 px-4 font-black text-amber-700">{inr(tx.amount)}</td>
                          <td className="py-3 px-4 text-temple-600">{tx.paymentMode}</td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-500/40">
                              80G Eligible
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleDownload80GReceipt(tx)}
                              className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-500/30 text-amber-800 border border-brass-200 text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <Download className="w-3 h-3 text-amber-700" />
                              <span>{t('surfaces.devoteePortal.80gPdf')}</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

          </div>
        )}

        {/* ----------------------------------------------------
            TAB 4: FAMILY & PITRU REGISTRY
        ---------------------------------------------------- */}
        {activeTab === 'FAMILY_PITRU' && (
          <div className="space-y-6 animate-fadeIn">
            
            {/* Household Family Registry Card */}
            <div className="bg-white p-6 rounded-3xl border border-temple-200 shadow-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-temple-200 pb-3">
                <div>
                  <h3 className="text-base font-black text-temple-950 flex items-center gap-2">
                    <Heart className="w-4 h-4 text-amber-700" />
                    <span>Household Family Registry • {userFamily.familyName}</span>
                  </h3>
                  <p className="text-xs text-temple-600 mt-0.5">
                    Gotra: <strong className="text-amber-800">{userFamily.gotra}</strong>{' '}{t('surfaces.devoteePortal.kuladevata')}{' '}<strong className="text-amber-800">{userFamily.kuladevata}</strong>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => showToast(t('surfaces.devoteePortal.familyCensusSyncActiveContactMandir'), 'info')}
                  className="px-3 py-1.5 rounded-xl bg-temple-50 hover:bg-temple-100 text-amber-800 border border-temple-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-700" />
                  <span>{t('surfaces.devoteePortal.addKinNote')}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {householdMembers.map((member, idx) => (
                  <div
                    key={idx}
                    className="bg-temple-50 p-4 rounded-2xl border border-temple-200 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-8 h-8 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-xs">
                        {member.name.charAt(0)}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-temple-100 text-temple-700">
                        {member.relation}
                      </span>
                    </div>

                    <div>
                      <h4 className="text-xs sm:text-sm font-black text-temple-950">{member.name}</h4>
                      <p className="text-[11px] text-temple-600">{member.gotra} Gotra</p>
                    </div>

                    <div className="pt-2 border-t border-temple-200 flex items-center justify-between text-[11px]">
                      <span className="text-red-600 font-bold">{member.bloodGroup}</span>
                      <a href={`tel:${member.phone}`} className="text-amber-700 hover:underline font-mono">
                        {member.phone}
                      </a>
                    </div>
                  </div>
                ))}
              </div>

              {householdMembers.length === 0 && (
                <p className="text-xs text-temple-600">
                  No household record yet — when your family is linked by your mandir, they will appear here. Nothing is ever filled in on your behalf.
                </p>
              )}
            </div>

            {/* Ancestral Pitru Shradh Tithi Countdown Registry */}
            <div className="bg-white p-6 rounded-3xl border border-temple-200 shadow-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-temple-200 pb-3">
                <div>
                  <h3 className="text-base font-black text-temple-950 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-amber-700" />
                    <span>{t('surfaces.devoteePortal.ancestralPitruShradhTithiCalendar')}</span>
                  </h3>
                  <p className="text-xs text-temple-600 mt-0.5">
                    Automated lunar Tithi reminders and Pinda Daan puja booking countdown.
                  </p>
                </div>

                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-100 text-amber-800 border border-brass-200">
                  Pitru Rin Mukti
                </span>
              </div>

              {userPitruRecords.length === 0 && (
                <p className="text-xs text-temple-600">
                  No pitru records yet — when your mandir records your ancestors' tithis, their
                  shradh reminders will rest here. Your family's truth only, never invented names.
                </p>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {userPitruRecords.map((pitru) => (
                  <div
                    key={pitru.id}
                    className="bg-temple-50 p-5 rounded-2xl border border-temple-200 flex flex-col justify-between space-y-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-black text-temple-950">{pitru.ancestorName}</h4>
                          <span className="text-xs text-temple-600 font-bold">{pitru.relationship}</span>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-100 text-amber-800 border border-brass-200">
                          {pitru.gotra} Gotra
                        </span>
                      </div>

                      <div className="mt-3 p-3 bg-white rounded-xl border border-temple-200 space-y-1 text-xs">
                        <p className="text-temple-700">
                          <strong>{t('surfaces.devoteePortal.lunarDemiseTithi')}{' '}</strong>
                          <span className="text-amber-800 font-bold">{pitru.tithiLunar}</span>
                        </p>
                        <p className="text-temple-600">
                          <strong>{t('surfaces.devoteePortal.sacredKshetra')}{' '}</strong>{pitru.shradhLocation}
                        </p>
                        <p className="text-temple-600">
                          <strong>{t('surfaces.devoteePortal.smsWhatsappAlert')}{' '}</strong>{pitru.annualShradhAlert ? '✅ Active 7 Days Prior' : 'Disabled'}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-temple-200 flex items-center justify-between">
                      <span className="text-xs text-amber-700 font-bold flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{t('surfaces.devoteePortal.annualShradhTithiApproaching')}</span>
                      </span>

                      <button
                        type="button"
                        onClick={() => showToast(t('surfaces.devoteePortal.toastPindaDaan').replace('{ancestor}', pitru.ancestorName), 'success')}
                        className="px-3 py-1.5 rounded-xl bg-cta hover:bg-cta-hover text-white text-xs font-black transition-all cursor-pointer"
                      >
                        Book Pinda Daan
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

        {/* ----------------------------------------------------
            TAB 5: PILGRIMAGE FOOTPRINT (YATRANET)
        ---------------------------------------------------- */}
        {activeTab === 'PILGRIMAGE' && (
          <div className="space-y-6 animate-fadeIn">
            
            {/* Header & Geo Check-In Action */}
            <div className="bg-white p-5 rounded-3xl border border-temple-200 shadow-xl flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-100 text-amber-800 border border-brass-200">
                  {t('surfaces.devoteePortal.footprintBadge')}
                </span>
                <h2 className="text-xl font-black text-temple-950 mt-1">
                  {t('surfaces.devoteePortal.footprintTitle')}
                </h2>
                <p className="text-xs text-temple-600 mt-0.5">
                  {t('surfaces.devoteePortal.footprintIntro')}
                </p>
                {!pilgrimUid && (
                  <p className="text-xs text-amber-700 font-bold mt-1.5">
                    {t('surfaces.devoteePortal.checkInNeedsSignIn')}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={handleGeoCheckInNow}
                disabled={isLocating}
                className="px-4 py-2 min-h-[44px] rounded-xl bg-cta hover:bg-cta-hover text-white text-xs font-black shadow-md flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
              >
                <MapPin className="w-4 h-4 text-white" />
                <span>{isLocating ? t('surfaces.devoteePortal.locating') : t('surfaces.devoteePortal.logGpsCheckIn')}</span>
              </button>
            </div>

            {/* Interactive Shrine Map & Footprint History — real check-ins
                only; an honest empty state until the first one (G-M2). */}
            {footprintRows.length === 0 ? (
              <div className="bg-white rounded-3xl border border-temple-200 p-8 shadow-xl text-center space-y-2">
                <p className="text-2xl" aria-hidden>🚩</p>
                <p className="text-sm font-bold text-temple-800">{t('surfaces.devoteePortal.noYatraRecordedYet')}</p>
                <p className="text-xs text-temple-600 max-w-md mx-auto">
                  {t('surfaces.devoteePortal.footprintEmptyNote')}
                </p>
              </div>
            ) : (
            <div className={`grid grid-cols-1 ${footprintPins.length > 0 ? 'lg:grid-cols-12' : ''} gap-6 items-start`}>

              {/* Left 7 Cols: Leaflet Interactive Mini-Map — GPS
                  check-ins only; a diary visit carries no pair and is
                  never placed on a map it was not recorded on. */}
              {footprintPins.length > 0 && (
              <div className="lg:col-span-7 bg-white rounded-3xl border border-temple-200 p-4 shadow-xl space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black text-temple-700 uppercase tracking-wider flex items-center gap-1.5">
                    <MapIcon className="w-4 h-4 text-amber-700" />
                    <span>{t('surfaces.devoteePortal.interactiveYatraMap')}</span>
                  </h3>
                  <span className="text-[11px] text-amber-700 font-bold">
                    {t('surfaces.devoteePortal.shrinesVisitedCount').replace('{count}', String(footprintRows.length))}
                  </span>
                </div>
                <p className="text-[11px] text-temple-500">{t('surfaces.devoteePortal.mapGpsOnlyNote')}</p>

                <div className="w-full h-80 sm:h-96 rounded-2xl overflow-hidden border border-temple-200 z-0">
                  <MapContainer
                    center={footprintPins[activePinIndex].coords}
                    zoom={6}
                    scrollWheelZoom={false}
                    className="w-full h-full"
                  >
                    <ResilientTileLayer />
                    <MapViewRecenter center={footprintPins[activePinIndex].coords} />
                    {footprintPins.map((pin, idx) => (
                      <Marker
                        key={pin.id}
                        position={pin.coords}
                        icon={createShrineMarkerIcon(idx === activePinIndex ? '#ea580c' : '#d97706')}
                        eventHandlers={{
                          click: () => setSelectedVisitId(pin.id),
                        }}
                      >
                        <Popup className="custom-leaflet-popup">
                          <div className="p-1 text-temple-900 text-xs">
                            <strong className="block text-amber-800 font-bold">{pin.shrineName}</strong>
                            <p className="text-[10px] text-temple-600">
                              {pin.visitedAtMs > 0 ? new Date(pin.visitedAtMs).toLocaleDateString() : ''}
                            </p>
                            <span className="text-[9px] font-bold text-emerald-700 block mt-1">
                              {t('surfaces.devoteePortal.sourceGps')}
                            </span>
                          </div>
                        </Popup>
                      </Marker>
                    ))}
                  </MapContainer>
                </div>
              </div>
              )}

              {/* The Yatra Log — every recorded visit, newest first,
                  each labelled by how it was recorded. */}
              <div className={`${footprintPins.length > 0 ? 'lg:col-span-5' : ''} space-y-3`}>
                <h3 className="text-xs font-black text-temple-700 uppercase tracking-wider">
                  {t('surfaces.devoteePortal.yatraLogTitle')}
                </h3>

                {footprintRows.map((row) => {
                  const isSelected = row.id === selectedVisitId;
                  const source = row.gps
                    ? t('surfaces.devoteePortal.sourceGps')
                    : t('surfaces.devoteePortal.sourceDiary');
                  return (
                    <div
                      key={row.id}
                      onClick={() => setSelectedVisitId(row.id)}
                      className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-amber-50 border-brass-300 shadow-md'
                          : 'bg-white border-temple-200 hover:border-temple-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-xs sm:text-sm font-black text-temple-950">
                            {row.shrineName}
                          </h4>
                          <p className="text-[11px] text-temple-600 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 text-amber-700" />
                            <span>
                              {row.coords
                                ? `${row.coords[0].toFixed(4)}, ${row.coords[1].toFixed(4)}`
                                : row.note || source}
                            </span>
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-amber-100 text-amber-800 border border-brass-200">
                          {source}
                        </span>
                      </div>

                      <div className="mt-2.5 pt-2 border-t border-temple-200 flex items-center justify-between text-[11px] text-temple-600">
                        <span>{row.visitedAtMs > 0 ? new Date(row.visitedAtMs).toLocaleDateString() : ''}</span>
                        {row.darshanKind && (
                          <span className="text-emerald-700 font-bold">{row.darshanKind}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

            </div>
            )}
          </div>
        )}

      </main>

      {/* ========================================================
          FULLSCREEN QR MODAL FOR SANCTUM GATE SCANNER
      ======================================================== */}
      {/* RT-01 — the locked Org door's explanation sheet (body portal). */}
      <OrgConsoleLockSheet
        open={showOrgLockSheet}
        orgName={activeWorkspace?.name || ''}
        onClose={() => setShowOrgLockSheet(false)}
        onGoHome={handleGoHomeToSolo}
        onCreateOrg={handleCreateOrg}
      />

      {isQrModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="bg-white border-2 border-brass-300 rounded-t-3xl sm:rounded-3xl p-6 sm:p-8 max-w-sm w-full text-center space-y-4 shadow-2xl relative max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setIsQrModalOpen(false)}
              className="absolute top-4 right-4 w-11 h-11 rounded-full bg-temple-50 text-temple-600 hover:text-temple-950 transition-colors cursor-pointer flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-12 h-12 mx-auto rounded-full bg-amber-100 text-amber-700 flex items-center justify-center text-xl font-bold">
              ॐ
            </div>

            <div>
              <h3 className="text-lg font-black text-temple-950">
                {profileData.fullName}
              </h3>
              <p className="text-xs text-amber-700 font-mono">
                {displaySanataniId(profileData.sanataniId, t('surfaces.devoteePortal.idPending'))}
              </p>
            </div>

            <div className="p-4 bg-white rounded-2xl shadow-xl inline-block">
              <QRCodeSVG
                value={dynamicQRToken}
                size={220}
                level="H"
                includeMargin={false}
              />
            </div>

            <p className="text-[11px] text-temple-600">
              Show this QR to a sevadar, or hold it to the scanner at organisations that use Sanatani Bandhan gates.
            </p>

            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={handleManualRefreshToken}
                className="px-4 py-2 min-h-[44px] rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-bold transition-colors cursor-pointer"
              >
                Refresh Token ({tokenRefreshCounter}s)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          EDIT PROFILE MODAL
      ======================================================== */}
      {isEditProfileOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white border border-temple-200 rounded-t-3xl sm:rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-temple-200 pb-3">
              <h3 className="text-base font-black text-temple-950 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-amber-700" />
                <span>{t('surfaces.devoteePortal.updatePersonalDevoteeDetails')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsEditProfileOpen(false)}
                className="min-w-[44px] min-h-[44px] -mr-2 rounded-full flex items-center justify-center text-temple-600 hover:text-temple-950 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('surfaces.devoteePortal.fullLegalName')}</label>
                  <input
                    type="text"
                    required
                    value={editFormData.fullName}
                    onChange={(e) => setEditFormData({ ...editFormData, fullName: e.target.value })}
                    className="w-full bg-temple-50 border border-temple-200 rounded-xl px-3 py-2 text-temple-950 font-bold"
                  />
                </div>
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('org.people.devoteeGrid.spiritualDikshaName')}</label>
                  <input
                    type="text"
                    value={editFormData.spiritualName}
                    onChange={(e) => setEditFormData({ ...editFormData, spiritualName: e.target.value })}
                    className="w-full bg-temple-50 border border-temple-200 rounded-xl px-3 py-2 text-temple-950 font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-temple-600 font-bold block mb-1">Gotra</label>
                  <input
                    type="text"
                    required
                    value={editFormData.gotra}
                    onChange={(e) => setEditFormData({ ...editFormData, gotra: e.target.value })}
                    className="w-full bg-temple-50 border border-temple-200 rounded-xl px-3 py-2 text-temple-950 font-bold"
                  />
                </div>
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('org.people.devoteeGrid.bloodGroup2')}</label>
                  <select
                    value={editFormData.bloodGroup}
                    onChange={(e) => setEditFormData({ ...editFormData, bloodGroup: e.target.value })}
                    className="w-full bg-temple-50 border border-temple-200 rounded-xl px-3 py-2 text-temple-950 font-bold cursor-pointer"
                  >
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => (
                      <option key={bg} value={`${bg} Positive`}>{bg}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('surfaces.devoteePortal.emergencyKinPhone')}</label>
                  <input
                    type="tel"
                    required
                    value={editFormData.emergencyPhone}
                    onChange={(e) => setEditFormData({ ...editFormData, emergencyPhone: e.target.value })}
                    className="w-full bg-temple-50 border border-temple-200 rounded-xl px-3 py-2 text-temple-950 font-bold"
                  />
                </div>
                <div>
                  <label className="text-temple-600 font-bold block mb-1">{t('surfaces.devoteePortal.emergencyRelation')}</label>
                  <input
                    type="text"
                    value={editFormData.emergencyContact}
                    onChange={(e) => setEditFormData({ ...editFormData, emergencyContact: e.target.value })}
                    className="w-full bg-temple-50 border border-temple-200 rounded-xl px-3 py-2 text-temple-950 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="text-temple-600 font-bold block mb-1">{t('surfaces.devoteePortal.residenceAddressKshetra')}</label>
                <input
                  type="text"
                  value={editFormData.address}
                  onChange={(e) => setEditFormData({ ...editFormData, address: e.target.value })}
                  className="w-full bg-temple-50 border border-temple-200 rounded-xl px-3 py-2 text-temple-950 font-bold"
                />
              </div>

              <div className="pt-3 border-t border-temple-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditProfileOpen(false)}
                  className="px-4 py-2 min-h-[44px] rounded-xl bg-temple-50 text-temple-700 font-bold hover:bg-temple-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 min-h-[44px] rounded-xl bg-cta text-white font-black hover:bg-cta-hover cursor-pointer shadow-md"
                >
                  Save Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          EMERGENCY SOS PANIC MODAL
      ======================================================== */}
      {showSosModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="bg-white border-2 border-red-500/70 rounded-t-3xl sm:rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-4 shadow-2xl shadow-red-950/80 max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-red-200 pb-3">
              <div className="flex items-center gap-2 text-red-600">
                <ShieldAlert className="w-6 h-6 animate-pulse" />
                <h3 className="text-lg font-black tracking-wide text-temple-950">{t('surfaces.devoteePortal.emergencySosPanic')}</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSosModal(false)}
                className="min-w-[44px] min-h-[44px] -mr-2 rounded-full flex items-center justify-center text-temple-600 hover:text-temple-950 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-temple-700">
              This sends an urgent SOS alert to this temple's sevadar desk, so sevadars can come to your aid. It carries:
            </p>

            {/* Situation Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-temple-600 block">{t('surfaces.devoteePortal.selectEmergencyNature')}</label>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { id: 'MEDICAL', label: '🚑 Medical / Cardiac' },
                  { id: 'CROWD_SURGE', label: '⚠️ Crowd Surge / Crush' },
                  { id: 'LOST_CHILD', label: '👶 Lost Child / Kin' },
                  { id: 'FIRE_HAZARD', label: '🔥 Fire / Hazard' },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSosSituation(s.id as any)}
                    className={`p-2.5 min-h-[44px] flex items-center rounded-xl border font-bold text-left transition-all cursor-pointer ${
                      sosSituation === s.id
                        ? 'bg-red-600 border-red-600 text-white shadow-inner'
                        : 'bg-temple-50 border-temple-200 text-temple-600 hover:border-temple-300'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional details */}
            <div>
              <label className="text-xs font-bold text-temple-600 block mb-1">{t('surfaces.devoteePortal.additionalDetailsOptional')}</label>
              <textarea
                rows={2}
                value={sosDetails}
                onChange={(e) => setSosDetails(e.target.value)}
                placeholder={t('surfaces.devoteePortal.eGNearSanctumPillar08')}
                className="w-full bg-temple-50 border border-temple-200 rounded-xl p-2.5 text-xs text-temple-950 focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="p-3 bg-red-50 rounded-xl border border-red-200 text-[11px] text-red-800">
              {/* F3 (Test #3 finding #17): fields the member has not
                  given are left out of the telemetry list — never
                  rendered as empty parentheses ("Blood Group ()") —
                  and a gentle line points to Profile for adding them. */}
              <strong>{t('surfaces.devoteePortal.telemetryIncluded')}{' '}</strong>
              {[
                `Name (${profileData.fullName})`,
                ...(profileData.bloodGroup ? [`Blood Group (${profileData.bloodGroup})`] : []),
                ...(profileData.emergencyPhone ? [`Emergency Phone (${profileData.emergencyPhone})`] : []),
                'your location at this moment',
              ].join(', ')}.
              {(!profileData.bloodGroup || !profileData.emergencyPhone) && (
                <span className="block mt-1">
                  Add your blood group and emergency phone in Profile so responders have them when it matters.
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowSosModal(false)}
                className="flex-1 py-2.5 min-h-[44px] rounded-xl bg-temple-50 hover:bg-temple-100 text-temple-700 font-bold text-xs cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTriggerEmergencySOS}
                disabled={isBroadcastingSos}
                className="flex-1 py-2.5 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs shadow-lg shadow-red-950/80 cursor-pointer transition-all active:scale-95 disabled:opacity-50"
              >
                {isBroadcastingSos ? 'Sending...' : 'DISPATCH SOS NOW'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          QUICK SETTINGS & PREFERENCES DRAWER/MODAL
      ======================================================== */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white border border-temple-200 rounded-t-3xl sm:rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-temple-200 pb-3">
              <h3 className="text-base font-black text-temple-950 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-amber-700" />
                <span>{t('surfaces.devoteePortal.devoteePreferences')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="min-w-[44px] min-h-[44px] -mr-2 rounded-full flex items-center justify-center text-temple-600 hover:text-temple-950 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Language Selection */}
              <div>
                <label className="text-temple-600 font-bold block mb-1.5 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-amber-700" />
                  <span>{t('surfaces.devoteePortal.language')}</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { code: 'hi', label: 'हिन्दी (Hindi)' },
                    { code: 'en', label: 'English' },
                    { code: 'sa', label: 'संस्कृतम् (Sanskrit)' },
                    { code: 'bn', label: 'বাংলা (Bengali)' },
                  ].map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => {
                        setLanguage(lang.code as any);
                        // F3 (Test #3 finding #18): the confirmation
                        // must speak the language just chosen — t() in
                        // this closure still resolves in the OLD
                        // language (switching back to English used to
                        // confirm in Hindi). Compose it from the new
                        // language's own dictionary once it has loaded.
                        void loadLanguageDict(lang.code)
                          .catch(() => undefined)
                          .then(() => {
                            showToast(
                              translateIn(lang.code, 'surfaces.devoteePortal.toastLanguageSet').replace('{label}', lang.label),
                              'info'
                            );
                          });
                      }}
                      className={`p-2 rounded-xl border text-center font-bold transition-all cursor-pointer ${
                        language === lang.code
                          ? 'bg-amber-100 border-amber-500 text-amber-800 font-black'
                          : 'bg-temple-50 border-temple-200 text-temple-600 hover:border-temple-300'
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Theme Toggle */}
              <div className="flex items-center justify-between p-3 bg-temple-50 rounded-xl border border-temple-200">
                <div className="flex items-center gap-2">
                  {isDarkMode ? <Moon className="w-4 h-4 text-amber-700" /> : <Sun className="w-4 h-4 text-amber-700" />}
                  <span className="font-bold text-temple-800">
                    {isDarkMode ? 'Temple Night Mode' : 'Solar Light Mode'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={toggleDarkMode}
                  className="px-3 py-1 rounded-lg bg-temple-100 hover:bg-temple-200 text-amber-800 font-bold text-xs cursor-pointer transition-colors"
                >
                  Toggle
                </button>
              </div>

              {/* Sound Alerts */}
              <div className="flex items-center justify-between p-3 bg-temple-50 rounded-xl border border-temple-200">
                <div className="flex items-center gap-2">
                  {soundAlertsEnabled ? <Bell className="w-4 h-4 text-amber-700" /> : <BellOff className="w-4 h-4 text-temple-500" />}
                  <span className="font-bold text-temple-800">{t('surfaces.devoteePortal.aartiSirenSounds')}</span>
                </div>
                <button
                  type="button"
                  onClick={toggleSoundAlerts}
                  className="px-3 py-1 rounded-lg bg-temple-100 hover:bg-temple-200 text-amber-800 font-bold text-xs cursor-pointer transition-colors"
                >
                  {soundAlertsEnabled ? 'Enabled' : 'Muted'}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="w-full py-2 rounded-xl bg-amber-100 hover:bg-amber-500/30 text-amber-800 font-black text-xs transition-colors cursor-pointer"
              >
                Close Settings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MOBILE-FIRST BOTTOM NAVIGATION BAR — suppressed when a
          host shell already owns the bottom nav (hideBottomNav,
          F1): two stacked navs ate ~110px of viewport in the
          MemberAppShell PASS view (Test #3 finding #5).
      ======================================================== */}
      {!hideBottomNav && (
      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-sanctum-ivory/95 backdrop-blur-md border-t border-brass-200 px-2 py-1.5 shadow-2xl flex items-center justify-around">
        {[
          { id: 'PASS', label: 'PASS', icon: QrCode },
          { id: 'SADHANA', label: 'SADHANA', icon: Flame },
          { id: 'SEVA_RECEIPTS', label: 'SEVA & 80G', icon: FileText },
          { id: 'FAMILY_PITRU', label: 'FAMILY', icon: Heart },
          { id: 'PILGRIMAGE', label: 'YATRA', icon: Compass },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id as DevoteePortalTab)}
              className={`flex flex-col items-center justify-center flex-1 min-h-[44px] py-1 px-2 rounded-xl transition-all cursor-pointer ${
                isActive
                  ? 'text-amber-700 scale-105 font-black'
                  : 'text-temple-600 hover:text-temple-800 font-semibold'
              }`}
            >
              <Icon className={`w-4 h-4 sm:w-5 sm:h-5 ${isActive ? 'text-amber-700' : 'text-temple-600'}`} />
              <span className="text-[10px] mt-0.5 tracking-tight">{item.label}</span>
              {isActive && <span className="w-1 h-1 bg-amber-400 rounded-full mt-0.5" />}
            </button>
          );
        })}

        {/* Rapid SOS Action on Bottom Bar */}
        <button
          type="button"
          onClick={() => setShowSosModal(true)}
          className="flex flex-col items-center justify-center flex-1 min-h-[44px] py-1 px-2 text-red-600 hover:text-red-700 transition-colors cursor-pointer"
          title={t('surfaces.devoteePortal.emergencySos')}
        >
          <ShieldAlert className="w-4 h-4 sm:w-5 sm:h-5 text-red-500 animate-pulse" />
          <span className="text-[10px] mt-0.5 font-black text-red-600">SOS</span>
        </button>
      </nav>
      )}

    </div>
  );
};

export default DevoteeAccountPortal;
