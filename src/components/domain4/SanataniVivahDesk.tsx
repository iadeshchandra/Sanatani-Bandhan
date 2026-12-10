import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { doc, collection, onSnapshot, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import { 
  Heart, ShieldCheck, Lock, MapPin, Briefcase, Star, Search, Filter,
  MessageCircle, UserCircle, CheckCircle2, AlertTriangle, Loader2,
  Image as ImageIcon, X, Clock, UserPlus, EyeOff, Send
} from 'lucide-react';
import { useAuthWorkspace } from '../../context/AuthWorkspaceContext';
import { DirectMessageChat } from '../common/DirectMessageChat';
import { useLanguage } from '../../context/LanguageContext';
import { friendlyError } from '../../lib/friendlyError';
import { useNotifications } from '../../context/NotificationContext';
import { usePlanGate } from '../../hooks/usePlanGate';
import { isDemoWorkspaceId } from '../../lib/workspaceKind';
import {
  demoVivahConnectionId,
  demoVivahConnectionMap,
  demoVivahConnectionsKey,
  demoVivahProfilesKey,
  loadDemoVivahConnections,
  loadDemoVivahProfiles,
  removeDemoVivahProfile,
  seedDemoVivahProfiles,
  upsertDemoVivahConnection,
  upsertDemoVivahProfile,
} from '../../lib/demoVivah';
import {
  NAKSHATRA_NAMES,
  RASHI_NAMES,
  ageFromDob,
  approvedEndorsements,
  buildGunaMilanCard,
  canInitiateContact,
  hasFragments,
  isClaimableBy,
  isDormant,
  isGuardianManaged,
  isProfileLive,
  isUnderReview,
  operatorRelation,
  pendingEndorsements,
  profileFragments,
  reviewStatusOf,
  visibleInBrowse,
  withAttestation,
  withEndorsement,
  withEndorsementStatus,
  type VivahAttestationKind,
  type VivahFragmentKey,
  type VivahProfileLike,
} from '../../lib/vivahUpgrade';
import {
  loadVivahPrivate,
  saveVivahPrivate,
  loadVivahDeskSettings,
  saveVivahDeskSettings,
  toggleShortlist,
  setPrivateNote,
  type VivahPrivateState,
} from '../../lib/vivahPrivate';
import { openVivahaPlanning } from '../../lib/vivahCeremonyBridge';
import {
  alliedCards,
  buildPoolCard,
  publishPoolCard,
  subscribeOwnPoolCard,
  subscribePool,
  unpublishPoolCard,
  type PoolCard,
} from '../../lib/vivahPool';
import { generateVivahBiodataPDF } from '../../lib/vivahBiodataPdf';
import { VerificationBadges, EndorsementsBlock, GunaMilanCardView, ATTESTATION_LABEL_KEY } from './VivahUpgradePanels';

const VU = 'surfaces.vivahUpgrade';

export default function SanataniVivahDesk({ isOnline = navigator.onLine }: { isOnline?: boolean }) {
  const { currentDevotee, activeWorkspace, effectiveRole, checkPermission, firebaseUser } = useAuthWorkspace();
  const { addNotification } = useNotifications();
  const { t, language } = useLanguage();
  const { checkGate } = usePlanGate();

  const currentUser = currentDevotee;
  const workspaceId = activeWorkspace?.id;

  const [loading, setLoading] = useState(true);
  // D-02: a failed read ends loading with an honest error state —
  // never a permanent spinner. retryNonce re-runs the subscriptions.
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [activeTab, setActiveTab] = useState('BROWSE'); // 'BROWSE' | 'MATCHES' | 'MY_PROFILE'
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{message: string, type: 'success'|'error'|'offline'} | null>(null);

  const [profiles, setProfiles] = useState<any[]>(() => {
    try {
      const cached = localStorage.getItem(`sb_vivah_profiles_${workspaceId}`);
      return cached ? JSON.parse(cached) : [];
    } catch { return []; }
  });
  const [connections, setConnections] = useState<Record<string, any>>({});
  
  const myProfile = useMemo(() => profiles.find(p => p.uid === currentUser?.id), [profiles, currentUser]);

  const [filterCity, setFilterCity] = useState('');
  const [filterGotra, setFilterGotra] = useState('');
  const [filterEducation, setFilterEducation] = useState('');
  const [selectedProfile, setSelectedProfile] = useState<any>(null);
  const [activeChatProfile, setActiveChatProfile] = useState<any>(null);

  const [profileForm, setProfileForm] = useState({
    name: currentUser?.name || currentUser?.fullName || '',
    gender: 'MALE',
    dob: '',
    height: '',
    gotra: '',
    dosha: 'None',
    profession: '',
    education: '',
    location: '',
    bio: '',
    photoUrl: ''
  });

  /* ---- Vivah upgrade state ---- */
  const isDemo = !!workspaceId && isDemoWorkspaceId(workspaceId);
  const isDeskAdmin = isDemo || effectiveRole === 'Trustee' || effectiveRole === 'SuperAdmin' || checkPermission(['TRUSTEE', 'SuperAdmin']);
  // The profile this session operates: my own, or one I guard.
  const operatedProfile = useMemo(
    () => profiles.find(p => operatorRelation(p as VivahProfileLike, currentUser?.id) !== null) || null,
    [profiles, currentUser]
  );
  const myRelation = operatedProfile ? operatorRelation(operatedProfile as VivahProfileLike, currentUser?.id) : null;
  const iAmGuardian = myRelation === 'guardian';

  const [privateState, setPrivateState] = useState<VivahPrivateState>({ shortlist: [], notes: {} });
  const [sevakName, setSevakName] = useState('');
  const [connectTarget, setConnectTarget] = useState<any>(null);
  const [connectFragment, setConnectFragment] = useState<VivahFragmentKey | ''>('');
  const [connectNote, setConnectNote] = useState('');
  const [showMilan, setShowMilan] = useState(false);
  const [returnNote, setReturnNote] = useState('');
  const [verifyTargetUid, setVerifyTargetUid] = useState('');
  const [formExtras, setFormExtras] = useState({
    birthTime: '', birthPlace: '', nakshatra: '', rashi: '',
    createdFor: 'SELF', managedByName: '', managedByRelation: '', candidateUid: '',
    fragPractice: '', fragHome: '', fragValues: '',
    prefMinAge: '', prefMaxAge: '', prefLocations: '', prefEducation: '', prefManglikOk: true, prefNiceToHave: '',
    openToAlliedInstitutions: false,
  });

  /* RULES-FEATURES (F6): the cross-institution pool. A REAL
   * (non-anonymous) account is required by the read rule; demo
   * workspaces never touch the pool at all. */
  const realAccount = !!firebaseUser && !firebaseUser.isAnonymous;
  const [poolCards, setPoolCards] = useState<PoolCard[]>([]);
  const [myPoolCard, setMyPoolCard] = useState<PoolCard | null>(null);
  const [poolBusy, setPoolBusy] = useState(false);

  useEffect(() => {
    if (!realAccount || isDemo) return;
    return subscribePool(setPoolCards);
  }, [realAccount, isDemo]);

  useEffect(() => {
    if (!realAccount || isDemo || !operatedProfile?.uid) return;
    return subscribeOwnPoolCard(operatedProfile.uid, setMyPoolCard);
  }, [realAccount, isDemo, operatedProfile?.uid]);

  const doPublishPool = async () => {
    if (!operatedProfile || !firebaseUser || !workspaceId || poolBusy) return;
    const card = buildPoolCard({
      authUid: firebaseUser.uid,
      profileId: operatedProfile.uid,
      profile: operatedProfile as VivahProfileLike,
      workspaceId,
      workspaceName: activeWorkspace?.name || '',
      now: Date.now(),
      existingCreatedAt: myPoolCard?.createdAt,
    });
    if (!card) {
      showToast(t('surfaces.rulesFeatures.publishNeedsFlag'), 'error');
      return;
    }
    setPoolBusy(true);
    try {
      await publishPoolCard(card);
      showToast(t('surfaces.rulesFeatures.publishedToast'), 'success');
    } catch {
      showToast(t('surfaces.rulesFeatures.poolFailed'), 'error');
    } finally {
      setPoolBusy(false);
    }
  };

  const doUnpublishPool = async () => {
    if (!operatedProfile || poolBusy) return;
    setPoolBusy(true);
    try {
      await unpublishPoolCard(operatedProfile.uid);
      showToast(t('surfaces.rulesFeatures.unpublishedToast'), 'success');
    } catch {
      showToast(t('surfaces.rulesFeatures.poolFailed'), 'error');
    } finally {
      setPoolBusy(false);
    }
  };

  useEffect(() => {
    if (workspaceId && currentUser?.id) {
      setPrivateState(loadVivahPrivate(workspaceId, currentUser.id));
      setSevakName(loadVivahDeskSettings(workspaceId).sevakName || '');
    }
  }, [workspaceId, currentUser?.id]);

  const updatePrivate = (next: VivahPrivateState) => {
    setPrivateState(next);
    if (workspaceId && currentUser?.id) saveVivahPrivate(workspaceId, currentUser.id, next);
  };

  const showToast = (message: string, type: 'success'|'error'|'offline' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    if (myProfile) {
      setProfileForm({
        name: myProfile.name || '',
        gender: myProfile.gender || 'MALE',
        dob: myProfile.dob || '',
        height: myProfile.height || '',
        gotra: myProfile.gotra || '',
        dosha: myProfile.dosha || 'None',
        profession: myProfile.profession || '',
        education: myProfile.education || '',
        location: myProfile.location || '',
        bio: myProfile.bio || '',
        photoUrl: myProfile.photoUrl || ''
      });
    }
    const src: any = operatedProfile || myProfile;
    if (src) {
      setFormExtras({
        birthTime: src.birthTime || '', birthPlace: src.birthPlace || '',
        nakshatra: src.nakshatra || '', rashi: src.rashi || '',
        createdFor: src.createdFor || 'SELF',
        managedByName: src.managedByName || '', managedByRelation: src.managedByRelation || '',
        candidateUid: src.candidateUid || '',
        fragPractice: src.fragments?.practice || '', fragHome: src.fragments?.home || '', fragValues: src.fragments?.values || '',
        prefMinAge: src.preferences?.mustHave?.minAge?.toString() || '',
        prefMaxAge: src.preferences?.mustHave?.maxAge?.toString() || '',
        prefLocations: (src.preferences?.mustHave?.locations || []).join(', '),
        prefEducation: (src.preferences?.mustHave?.educationKeywords || []).join(', '),
        prefManglikOk: src.preferences?.mustHave?.manglikOk !== false,
        prefNiceToHave: src.preferences?.niceToHaveNote || '',
        openToAlliedInstitutions: !!src.openToAlliedInstitutions,
      });
    }
  }, [myProfile, operatedProfile]);

  useEffect(() => {
    if (!workspaceId) { setLoading(false); return; }

    // Batch 1.5 (mirrors PersonalSadhanaDesk / lib/demoSadhana): in a
    // DEMO_ workspace the communities read is denied by the rules' own
    // design, so the desk runs on its device-local plane
    // (lib/demoVivah) and never subscribes to Firestore.
    if (isDemoWorkspaceId(workspaceId)) {
      try {
        const storedProfiles = loadDemoVivahProfiles(localStorage.getItem(demoVivahProfilesKey(workspaceId)));
        setProfiles(storedProfiles);
        localStorage.setItem(demoVivahProfilesKey(workspaceId), JSON.stringify(storedProfiles));
        setConnections(demoVivahConnectionMap(
          loadDemoVivahConnections(localStorage.getItem(demoVivahConnectionsKey(workspaceId))),
          currentUser?.id
        ));
      } catch {
        setProfiles(seedDemoVivahProfiles());
      }
      setLoadError(null);
      setLoading(false);
      return;
    }

    // Load Profiles
    const profRef = collection(db, `communities/${workspaceId}/vivah_profiles`);
    const unsubProf = onSnapshot(profRef, snap => {
      if (!snap.empty) {
        const p = snap.docs.map(d => ({ uid: d.id, ...d.data() }));
        setProfiles(p);
        localStorage.setItem(`sb_vivah_profiles_${workspaceId}`, JSON.stringify(p));
      } else {
        // Seed demo profiles (lib/demoVivah — one source for both planes)
        setProfiles(seedDemoVivahProfiles());
      }
      setLoadError(null);
      setLoading(false);
    }, (err) => {
      // D-02 root cause: this callback used to ONLY console.warn, so
      // any denied/failed read left `loading` true forever — a lone
      // spinner, no message, no way out. An errored read now ENDS
      // loading with an honest error state (DeskLoadGuard backstops
      // every other desk the same way).
      console.warn("Firebase SanataniVivahDesk sync:", err.message);
      setLoadError(t('surfaces.vivahDesk.loadErrorMsg'));
      setLoading(false);
    });

    // Load Connections (Bidirectional)
    const connRef = collection(db, `communities/${workspaceId}/vivah_connections`);
    const unsubConn = onSnapshot(connRef, snap => {
      const connMap: any = {};
      snap.forEach(d => {
        const data = d.data();
        if (data.fromId === currentUser?.id || data.toId === currentUser?.id) {
          const otherId = data.fromId === currentUser?.id ? data.toId : data.fromId;
          connMap[otherId] = data; // store the full connection object
        }
      });
      setConnections(connMap);
    }, (err) => console.warn("Firebase SanataniVivahDesk sync:", err.message));

    return () => { unsubProf(); unsubConn(); };
  }, [workspaceId, currentUser?.id, retryNonce]);

  /** The upgrade fields, built from the extended form state. */
  const buildExtras = () => {
    const splitList = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean);
    const extras: any = {
      birthTime: formExtras.birthTime || '',
      birthPlace: formExtras.birthPlace.trim(),
      nakshatra: formExtras.nakshatra || '',
      rashi: formExtras.rashi || '',
      createdFor: formExtras.createdFor,
      fragments: {
        practice: formExtras.fragPractice.trim(),
        home: formExtras.fragHome.trim(),
        values: formExtras.fragValues.trim(),
      },
      preferences: {
        mustHave: {
          ...(formExtras.prefMinAge ? { minAge: Number(formExtras.prefMinAge) } : {}),
          ...(formExtras.prefMaxAge ? { maxAge: Number(formExtras.prefMaxAge) } : {}),
          locations: splitList(formExtras.prefLocations),
          educationKeywords: splitList(formExtras.prefEducation),
          manglikOk: formExtras.prefManglikOk,
        },
        niceToHaveNote: formExtras.prefNiceToHave.trim(),
      },
      openToAlliedInstitutions: formExtras.openToAlliedInstitutions,
      // Screening (upgrade item 7): every save enters the desk queue
      // before the profile is fully visible — unless the saver IS the
      // desk. Until approval, only masked essentials show.
      reviewStatus: isDeskAdmin ? 'APPROVED' : 'PENDING',
    };
    if (formExtras.createdFor !== 'SELF') {
      extras.managedByUid = currentUser?.id || '';
      extras.managedByName = formExtras.managedByName.trim() || currentUser?.name || '';
      extras.managedByRelation = formExtras.managedByRelation.trim();
      extras.candidateUid = formExtras.candidateUid.trim();
    }
    return extras;
  };

  /** Patch one profile document on whichever plane is active. */
  const patchProfile = async (profileUid: string, patch: Record<string, any>) => {
    if (workspaceId && isDemoWorkspaceId(workspaceId)) {
      setProfiles((prev) => {
        const target = prev.find(p => p.uid === profileUid);
        if (!target) return prev;
        const next = upsertDemoVivahProfile(prev, { ...target, ...patch });
        try { localStorage.setItem(demoVivahProfilesKey(workspaceId), JSON.stringify(next)); } catch { /* in-memory copy still applies */ }
        return next;
      });
      return;
    }
    const batch = writeBatch(db);
    batch.set(doc(db, `communities/${workspaceId}/vivah_profiles/${profileUid}`), patch, { merge: true });
    await batch.commit();
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileForm.gotra.trim()) return showToast(t('surfaces.vivahDesk.gotraRequired'), 'error');

    setSubmitting(true);
    try {
      const extras = buildExtras();
      // Batch 1.5: demo profiles live on the device-local plane — the
      // local save IS the durable write, so the success toast is true.
      if (workspaceId && isDemoWorkspaceId(workspaceId)) {
        const existing: any = profiles.find(p => p.uid === currentUser?.id) || {};
        const mine = { ...existing, uid: currentUser?.id || '', ...profileForm, ...extras, updatedAt: Date.now() };
        setProfiles((prev) => {
          const next = upsertDemoVivahProfile(prev, mine);
          try { localStorage.setItem(demoVivahProfilesKey(workspaceId), JSON.stringify(next)); } catch { /* in-memory copy still applies */ }
          return next;
        });
        showToast(t('surfaces.vivahDesk.profileUpdated'), 'success');
        setActiveTab('BROWSE');
        return;
      }
      const batch = writeBatch(db);
      const docRef = doc(db, `communities/${workspaceId}/vivah_profiles/${currentUser?.id}`);
      batch.set(docRef, {
        uid: currentUser?.id,
        ...profileForm,
        ...extras,
        updatedAt: Date.now()
      }, { merge: true });

      await batch.commit();
      showToast(t('surfaces.vivahDesk.profileUpdated'), 'success');
      setActiveTab('BROWSE');
    } catch (err: any) {
      console.error(err);
      showToast(friendlyError(err, t, 'save'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConnect = async (targetUid: string, fragment?: { key: VivahFragmentKey; text: string; note: string }) => {
    if (!checkGate('devotees', 10)) return; // Requires standard plan to connect
    if (!operatedProfile) return showToast(t('surfaces.vivahDesk.createProfileFirst'), 'error');
    // Guardian law: a guardian shortlists and notes — sending the
    // interest is the candidate's own step.
    if (iAmGuardian) return showToast(t(`${VU}.guardianConnectNote`), 'error');
    // Preferences-as-shield + sagotra: one generic, dignified refusal.
    // The failing criterion is never disclosed to the sender.
    const target = profiles.find(p => p.uid === targetUid);
    if (target && !canInitiateContact(operatedProfile as VivahProfileLike, target as VivahProfileLike)) {
      return showToast(t(`${VU}.shieldBlocked`), 'error');
    }
    // Batch 1.5: demo connections live on the device-local plane and
    // work offline, exactly as the demo promises — no internet gate.
    if (workspaceId && isDemoWorkspaceId(workspaceId)) {
      const conn = {
        id: demoVivahConnectionId(currentUser?.id || '', targetUid),
        fromId: currentUser?.id || '',
        toId: targetUid,
        status: 'PENDING',
        updatedAt: Date.now(),
        ...(fragment ? { fragmentKey: fragment.key, fragmentText: fragment.text, fragmentNote: fragment.note } : {}),
      };
      const stored = upsertDemoVivahConnection(
        loadDemoVivahConnections(localStorage.getItem(demoVivahConnectionsKey(workspaceId))),
        conn
      );
      try { localStorage.setItem(demoVivahConnectionsKey(workspaceId), JSON.stringify(stored)); } catch { /* in-memory map below still applies */ }
      setConnections(demoVivahConnectionMap(stored, currentUser?.id));
      showToast(t('surfaces.vivahDesk.connectionSent'), 'success');
      return;
    }
    if (!isOnline) return showToast(t('surfaces.vivahDesk.connectionNeedsInternet'), 'offline');
    
    try {
      const batch = writeBatch(db);
      const connId = [currentUser?.id, targetUid].sort().join('_');
      const docRef = doc(db, `communities/${workspaceId}/vivah_connections/${connId}`);
      
      batch.set(docRef, {
        fromId: currentUser?.id,
        toId: targetUid,
        status: 'PENDING',
        updatedAt: Date.now(),
        ...(fragment ? { fragmentKey: fragment.key, fragmentText: fragment.text, fragmentNote: fragment.note } : {})
      });
      
      await batch.commit();
      showToast(t('surfaces.vivahDesk.connectionSent'), 'success');
    } catch (err: any) {
      console.error(err);
      showToast(friendlyError(err, t, 'save'), 'error');
    }
  };

  const handleConnectionResponse = async (targetUid: string, action: 'ACCEPTED' | 'REJECTED' | 'FAMILIES_AGREED') => {
    // Batch 1.5: demo responses settle on the device-local plane.
    if (workspaceId && isDemoWorkspaceId(workspaceId)) {
      const stored = loadDemoVivahConnections(localStorage.getItem(demoVivahConnectionsKey(workspaceId)));
      const existing = stored.find((c) => c.id === demoVivahConnectionId(currentUser?.id || '', targetUid));
      if (existing) {
        const next = upsertDemoVivahConnection(stored, { ...existing, status: action, updatedAt: Date.now() });
        try { localStorage.setItem(demoVivahConnectionsKey(workspaceId), JSON.stringify(next)); } catch { /* in-memory map below still applies */ }
        setConnections(demoVivahConnectionMap(next, currentUser?.id));
      }
      showToast(action === 'ACCEPTED' ? t('surfaces.vivahDesk.requestAccepted') : action === 'FAMILIES_AGREED' ? t(`${VU}.familiesAgreed`) : t('surfaces.vivahDesk.requestRejected'), 'success');
      return;
    }
    try {
      const batch = writeBatch(db);
      const connId = [currentUser?.id, targetUid].sort().join('_');
      const docRef = doc(db, `communities/${workspaceId}/vivah_connections/${connId}`);

      batch.update(docRef, {
        status: action,
        updatedAt: Date.now()
      });

      await batch.commit();
      showToast(action === 'ACCEPTED' ? t('surfaces.vivahDesk.requestAccepted') : action === 'FAMILIES_AGREED' ? t(`${VU}.familiesAgreed`) : t('surfaces.vivahDesk.requestRejected'), 'success');
    } catch (err: any) {
      console.error(err);
      showToast(friendlyError(err, t, 'save'), 'error');
    }
  };

  /* ---- Vivah upgrade handlers ---- */

  const handleEndorse = async (profile: any, note: string) => {
    if (!currentUser?.id) return;
    if (operatorRelation(profile as VivahProfileLike, currentUser.id) !== null) {
      return showToast(t(`${VU}.endorseOwnError`), 'error');
    }
    try {
      await patchProfile(profile.uid, {
        endorsements: withEndorsement(profile as VivahProfileLike, {
          uid: currentUser.id,
          name: currentUser?.name || currentUser?.fullName || '',
          note,
          status: 'PENDING',
          at: Date.now(),
        }),
      });
      showToast(t(`${VU}.endorseSent`), 'success');
    } catch (err: any) {
      showToast(friendlyError(err, t, 'save'), 'error');
    }
  };

  const handleAttest = async (profile: any, kind: VivahAttestationKind) => {
    try {
      await patchProfile(profile.uid, {
        verifications: withAttestation(profile as VivahProfileLike, {
          kind,
          byUid: currentUser?.id || '',
          byName: sevakName || currentUser?.name || currentUser?.fullName || '',
          institution: activeWorkspace?.name || '',
          at: Date.now(),
        }),
      });
      showToast(t(`${VU}.attestationDoneToast`).replace('{check}', t(ATTESTATION_LABEL_KEY[kind])).replace('{name}', profile.name || ''), 'success');
    } catch (err: any) {
      showToast(friendlyError(err, t, 'save'), 'error');
    }
  };

  const handleReview = async (profile: any, approve: boolean) => {
    try {
      await patchProfile(profile.uid, approve
        ? { reviewStatus: 'APPROVED', reviewNote: '' }
        : { reviewStatus: 'RETURNED', reviewNote: returnNote.trim() });
      setReturnNote('');
      showToast(approve ? t(`${VU}.profileApprovedToast`) : t(`${VU}.profileReturnedToast`), 'success');
    } catch (err: any) {
      showToast(friendlyError(err, t, 'save'), 'error');
    }
  };

  const handleEndorsementReview = async (profile: any, endorserUid: string, approve: boolean) => {
    try {
      await patchProfile(profile.uid, {
        endorsements: withEndorsementStatus(profile as VivahProfileLike, endorserUid, approve ? 'APPROVED' : 'REJECTED'),
      });
    } catch (err: any) {
      showToast(friendlyError(err, t, 'save'), 'error');
    }
  };

  const handleCloseProfile = async (profile: any) => {
    try {
      await patchProfile(profile.uid, { closedAt: Date.now(), closedReason: 'married' });
      showToast(t(`${VU}.profileClosedToast`), 'success');
    } catch (err: any) {
      showToast(friendlyError(err, t, 'save'), 'error');
    }
  };

  /** Hand-over: the candidate claims a guardian-managed profile.
   *  A fresh doc opens under the candidate's own uid (theirs alone
   *  from now on); the guardian's copy is retired. */
  const handleClaimProfile = async (profile: any) => {
    if (!currentUser?.id || !workspaceId) return;
    const claimed: any = {
      ...profile,
      uid: currentUser.id,
      createdFor: 'SELF',
      managedByUid: '', managedByName: '', managedByRelation: '', candidateUid: '',
      reviewStatus: 'PENDING',
      updatedAt: Date.now(),
    };
    try {
      if (isDemoWorkspaceId(workspaceId)) {
        setProfiles((prev) => {
          const next = upsertDemoVivahProfile(removeDemoVivahProfile(prev, profile.uid), claimed);
          try { localStorage.setItem(demoVivahProfilesKey(workspaceId), JSON.stringify(next)); } catch { /* in-memory copy still applies */ }
          return next;
        });
      } else {
        const batch = writeBatch(db);
        batch.set(doc(db, `communities/${workspaceId}/vivah_profiles/${currentUser.id}`), claimed, { merge: true });
        batch.delete(doc(db, `communities/${workspaceId}/vivah_profiles/${profile.uid}`));
        await batch.commit();
      }
      showToast(t(`${VU}.claimDoneToast`), 'success');
      setActiveTab('MY_PROFILE');
    } catch (err: any) {
      showToast(friendlyError(err, t, 'save'), 'error');
    }
  };

  /** The ceremony bridge: families agreed → a Vivaha planning record
   *  opens in this workspace's Samskara One (device-local, like the
   *  suite itself). */
  const handleOpenVivahaPlanning = async (targetProfile: any, conn: any) => {
    if (!workspaceId || !operatedProfile) return;
    const result = openVivahaPlanning(
      workspaceId,
      { name: operatedProfile.name || '', gotra: operatedProfile.gotra, gender: operatedProfile.gender },
      { name: targetProfile.name || '', gotra: targetProfile.gotra, gender: targetProfile.gender },
      activeWorkspace?.name
    );
    if (!result) return showToast(t('surfaces.vivahDesk.loadErrorMsg'), 'error');
    // Mark the connection so the button settles into "Open Samskara One".
    try {
      if (isDemoWorkspaceId(workspaceId)) {
        const stored = loadDemoVivahConnections(localStorage.getItem(demoVivahConnectionsKey(workspaceId)));
        const existing = stored.find((c) => c.id === demoVivahConnectionId(currentUser?.id || '', targetProfile.uid));
        if (existing) {
          const next = upsertDemoVivahConnection(stored, { ...existing, vivahaPlanOpenedAt: Date.now(), updatedAt: Date.now() });
          try { localStorage.setItem(demoVivahConnectionsKey(workspaceId), JSON.stringify(next)); } catch { /* in-memory map still applies */ }
          setConnections(demoVivahConnectionMap(next, currentUser?.id));
        }
      } else {
        const batch = writeBatch(db);
        const connId = [currentUser?.id, targetProfile.uid].sort().join('_');
        batch.update(doc(db, `communities/${workspaceId}/vivah_connections/${connId}`), { vivahaPlanOpenedAt: Date.now(), updatedAt: Date.now() });
        await batch.commit();
      }
    } catch { /* the plan itself is open — the marker is bookkeeping */ }
    showToast(t(`${VU}.vivahPlanningOpened`), 'success');
  };

  const openSamskaraOne = () => {
    try {
      window.dispatchEvent(new CustomEvent('sanatani:navigate', { detail: { module: 'samskara-one' } }));
    } catch { /* non-DOM environment */ }
  };

  const handleShareBiodata = async (profile: any, revealed: boolean) => {
    try {
      const milan = revealed && operatedProfile && profile.uid !== operatedProfile.uid
        ? buildGunaMilanCard(operatedProfile as VivahProfileLike, profile as VivahProfileLike)
        : null;
      const pdf = await generateVivahBiodataPDF(profile as VivahProfileLike, {
        revealed,
        institutionName: activeWorkspace?.name,
        milan,
        milanPartnerName: revealed && milan ? (operatedProfile?.name || '') : undefined,
        hiddenLabel: t('surfaces.vivahDesk.hiddenUntilConnected'),
      });
      pdf.save(`vivah-biodata-${(profile.name || 'profile').replace(/\s+/g, '-').toLowerCase()}.pdf`);
      showToast(t(`${VU}.biodataReady`), 'success');
    } catch (err: any) {
      console.error(err);
      showToast(t(`${VU}.biodataFailed`), 'error');
    }
  };

  const retryLoad = () => {
    setLoadError(null);
    setLoading(true);
    setRetryNonce((n) => n + 1);
  };
  const backToCommandCenter = () => {
    try {
      window.dispatchEvent(new CustomEvent('sanatani:navigate', { detail: { module: 'dashboard' } }));
    } catch { /* non-DOM environment */ }
  };

  if (loadError) return (
    <div className="p-10 flex flex-col items-center text-center" role="alert">
      <div className="text-4xl mb-3" aria-hidden>🪔</div>
      <h2 className="text-lg font-black text-gray-900 mb-1">{t('surfaces.vivahDesk.deskLoadFailed')}</h2>
      <p className="text-sm text-gray-500 font-medium max-w-md mb-5">{loadError}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={retryLoad} className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold transition-colors min-h-[44px]">{t('surfaces.vivahDesk.tryAgain')}</button>
        <button type="button" onClick={backToCommandCenter} className="px-5 py-2.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 text-sm font-bold transition-colors min-h-[44px]">{t('surfaces.vivahDesk.backToCommandCenter')}</button>
      </div>
    </div>
  );

  if (loading) return <div className="flex justify-center p-20 text-rose-600"><Loader2 size={40} className="animate-spin" /></div>;

  const pendingRequests = Object.values(connections).filter(c => c.toId === currentUser?.id && c.status === 'PENDING');

  return (
    <div className="space-y-8 fade-in pb-12">
      {toast && createPortal(
        <div className={`fixed top-6 left-1/2 transform -translate-x-1/2 z-[10000] px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-4 animate-in slide-in-from-top-4 ${toast.type === 'error' ? 'bg-red-900' : toast.type === 'offline' ? 'bg-saffron-900' : 'bg-cta'} text-white`}>
           <div className={`p-2 rounded-full shrink-0 ${toast.type === 'error' ? 'bg-red-500/20 text-red-300' : toast.type === 'offline' ? 'bg-saffron-500/20 text-saffron-300' : 'bg-white/20 text-white'}`}>
             {toast.type === 'error' ? <AlertTriangle size={20}/> : <CheckCircle2 size={20}/>}
           </div>
           <div>
             <p className={`text-xs font-black uppercase tracking-widest mb-0.5 ${toast.type === 'error' ? 'text-red-300' : toast.type === 'offline' ? 'text-saffron-300' : 'text-white/85'}`}>{toast.type === 'error' ? t('surfaces.vivahDesk.toastError') : toast.type === 'offline' ? t('surfaces.vivahDesk.toastOffline') : t('surfaces.vivahDesk.toastSuccess')}</p>
             <p className="text-sm font-bold">{toast.message}</p>
           </div>
        </div>, document.body
      )}

      {/* Hero Header */}
      <div className="bg-gradient-to-br from-sanctum-ivory via-white to-sanctum-sandal p-8 sm:p-12 rounded-3xl shadow-2xl relative overflow-hidden text-temple-900 border border-amber-200 min-h-[200px] flex flex-col justify-center">
        <div className="absolute -right-20 -top-20 opacity-5 pointer-events-none transform rotate-12">
           <Heart size={400} className="text-rose-600"/>
        </div>
        <div className="relative z-10 max-w-2xl">
          <span className="text-[10px] font-black uppercase tracking-widest bg-rose-100 text-rose-700 px-3 py-1 rounded-full border border-rose-200 mb-4 inline-block">
            {t('surfaces.vivahDesk.badgeMatrimony')}
          </span>
          <h2 className="text-3xl sm:text-4xl font-black mb-3 tracking-tight leading-tight">{t('surfaces.vivahDesk.heroTitle')}</h2>
          <p className="text-sm font-medium text-temple-600 leading-relaxed max-w-xl">
            {t('surfaces.vivahDesk.heroBody')}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 bg-white p-2 rounded-2xl border border-temple-200 shadow-sm">
        <div className="flex w-full sm:w-auto bg-temple-100/80 p-1.5 rounded-xl overflow-x-auto scrollbar-hide">
          <button onClick={() => setActiveTab('BROWSE')} className={`flex-1 sm:w-40 py-3 rounded-lg text-[10px] font-black tracking-widest uppercase transition-all flex items-center justify-center gap-2 whitespace-nowrap px-4 ${activeTab === 'BROWSE' ? 'bg-white text-temple-900 shadow-md border border-temple-100' : 'text-temple-500 hover:text-temple-800'}`}>
            <Search size={14}/> {t('surfaces.vivahDesk.tabBrowse')}
          </button>
          <button onClick={() => setActiveTab('MATCHES')} className={`flex-1 sm:w-40 py-3 rounded-lg text-[10px] font-black tracking-widest uppercase transition-all flex items-center justify-center gap-2 whitespace-nowrap px-4 relative ${activeTab === 'MATCHES' ? 'bg-white text-temple-900 shadow-md border border-temple-100' : 'text-temple-500 hover:text-temple-800'}`}>
            <UserPlus size={14}/> {t('surfaces.vivahDesk.tabConnections')}
            {pendingRequests.length > 0 && (
              <span className="absolute -top-1 -right-1 bg-rose-600 text-white w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black shadow-sm">{pendingRequests.length}</span>
            )}
          </button>
          <button onClick={() => setActiveTab('MY_PROFILE')} className={`flex-1 sm:w-40 py-3 rounded-lg text-[10px] font-black tracking-widest uppercase transition-all flex items-center justify-center gap-2 whitespace-nowrap px-4 ${activeTab === 'MY_PROFILE' ? 'bg-white text-temple-900 shadow-md border border-temple-100' : 'text-temple-500 hover:text-temple-800'}`}>
            <UserCircle size={14}/> {t('surfaces.vivahDesk.tabMyProfile')}
          </button>
          {isDeskAdmin && (
            <button onClick={() => setActiveTab('DESK')} className={`flex-1 sm:w-40 py-3 rounded-lg text-[10px] font-black tracking-widest uppercase transition-all flex items-center justify-center gap-2 whitespace-nowrap px-4 relative ${activeTab === 'DESK' ? 'bg-white text-temple-900 shadow-md border border-temple-100' : 'text-temple-500 hover:text-temple-800'}`}>
              <ShieldCheck size={14}/> {t(`${VU}.deskTab`)}
              {profiles.filter(p => isUnderReview(p as VivahProfileLike)).length > 0 && (
                <span className="absolute -top-1 -right-1 bg-amber-600 text-white w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black shadow-sm">{profiles.filter(p => isUnderReview(p as VivahProfileLike)).length}</span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Tab Contents */}
      {activeTab === 'MY_PROFILE' && (
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Hand-over claim banner (upgrade item 4): a profile a
              guardian created for ME is waiting to become mine. */}
          {profiles.filter(p => isClaimableBy(p as VivahProfileLike, currentUser?.id)).map(p => (
            <div key={p.uid} className="bg-rose-50 border border-rose-200 rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4 animate-in fade-in">
              <div className="flex-1">
                <h4 className="text-base font-black text-temple-900">{t(`${VU}.claimBannerTitle`)}</h4>
                <p className="text-xs font-medium text-temple-600 mt-1 leading-relaxed">
                  {t(`${VU}.claimBannerBody`).replace('{name}', p.managedByName || '')}
                </p>
              </div>
              <button type="button" onClick={() => handleClaimProfile(p)} className="px-6 py-3.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black uppercase tracking-widest shrink-0">
                {t(`${VU}.claimAction`)}
              </button>
            </div>
          ))}

          {/* Screening state of my own profile (upgrade item 7). */}
          {operatedProfile && reviewStatusOf(operatedProfile as VivahProfileLike) === 'PENDING' && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl px-5 py-4">
              <p className="text-xs font-bold text-amber-800 leading-relaxed">{t(`${VU}.underReviewBanner`)}</p>
            </div>
          )}
          {operatedProfile && reviewStatusOf(operatedProfile as VivahProfileLike) === 'RETURNED' && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl px-5 py-4">
              <p className="text-xs font-bold text-rose-800 leading-relaxed">{t(`${VU}.returnedBanner`).replace('{note}', operatedProfile.reviewNote || '')}</p>
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="bg-white p-6 sm:p-10 rounded-3xl border border-temple-200 shadow-sm space-y-8 animate-in fade-in">
            <div>
              <h3 className="text-xl font-black text-temple-900 border-b border-temple-100 pb-2 mb-6">{t('surfaces.vivahDesk.formIdentityTitle')}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t('surfaces.vivahDesk.fullName')}</label>
                  <input type="text" required value={profileForm.name} onChange={e=>setProfileForm({...profileForm, name: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t('surfaces.vivahDesk.gender')}</label>
                  <select value={profileForm.gender} onChange={e=>setProfileForm({...profileForm, gender: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all">
                    <option value="MALE">{t('surfaces.vivahDesk.male')}</option>
                    <option value="FEMALE">{t('surfaces.vivahDesk.female')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-rose-600 uppercase tracking-widest mb-2">{t('surfaces.vivahDesk.gotraLabel')}</label>
                  <input type="text" required placeholder={t('surfaces.vivahDesk.gotraPlaceholder')} value={profileForm.gotra} onChange={e=>setProfileForm({...profileForm, gotra: e.target.value})} className="w-full p-4 bg-rose-50 border border-rose-200 rounded-xl text-sm font-bold outline-none focus:border-rose-500 transition-all" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t('surfaces.vivahDesk.doshaLabel')}</label>
                  <select value={profileForm.dosha} onChange={e=>setProfileForm({...profileForm, dosha: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all">
                    <option value="None">{t('surfaces.vivahDesk.doshaNone')}</option>
                    <option value="Manglik">{t('surfaces.vivahDesk.doshaManglik')}</option>
                    <option value="Purna Manglik">{t('surfaces.vivahDesk.doshaPurna')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t('surfaces.vivahDesk.dob')}</label>
                  <input type="date" required value={profileForm.dob} onChange={e=>setProfileForm({...profileForm, dob: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t('surfaces.vivahDesk.heightLabel')}</label>
                  <input type="text" required placeholder={t('surfaces.vivahDesk.heightPlaceholder')} value={profileForm.height} onChange={e=>setProfileForm({...profileForm, height: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-xl font-black text-temple-900 border-b border-temple-100 pb-2 mb-6">{t('surfaces.vivahDesk.formBackgroundTitle')}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t('surfaces.vivahDesk.professionLabel')}</label>
                  <input type="text" required value={profileForm.profession} onChange={e=>setProfileForm({...profileForm, profession: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t('surfaces.vivahDesk.educationLabel')}</label>
                  <input type="text" required placeholder={t('surfaces.vivahDesk.educationPlaceholder')} value={profileForm.education} onChange={e=>setProfileForm({...profileForm, education: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t('surfaces.vivahDesk.locationLabel')}</label>
                  <input type="text" required value={profileForm.location} onChange={e=>setProfileForm({...profileForm, location: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t('surfaces.vivahDesk.aboutLabel')}</label>
                  <textarea rows={4} required placeholder={t('surfaces.vivahDesk.aboutPlaceholder')} value={profileForm.bio} onChange={e=>setProfileForm({...profileForm, bio: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all resize-none" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t('surfaces.vivahDesk.photoLabel')}</label>
                  <div className="flex gap-4 items-center">
                    {profileForm.photoUrl ? (
                      <img src={profileForm.photoUrl || undefined} alt="Avatar" className="w-20 h-20 rounded-2xl object-cover shadow-sm border border-temple-200" />
                    ) : (
                      <div className="w-20 h-20 bg-temple-100 rounded-2xl border border-temple-200 border-dashed flex items-center justify-center text-temple-500">
                        <ImageIcon size={24}/>
                      </div>
                    )}
                    <input 
                      type="file" 
                      accept="image/*"
                      onChange={async (e) => {
                        if (e.target.files && e.target.files[0]) {
                          try {
                            const { compressAvatarImage } = await import('../../utils/imageCompression');
                            const compressed = await compressAvatarImage(e.target.files[0]);
                            setProfileForm({ ...profileForm, photoUrl: compressed });
                          } catch (err) {
                            showToast(t('surfaces.vivahDesk.imageCompressFailed'), 'error');
                          }
                        }
                      }} 
                      className="text-xs font-bold text-temple-500 file:mr-4 file:py-3 file:px-6 file:rounded-xl file:border-0 file:text-[10px] file:font-black file:uppercase file:tracking-widest file:bg-temple-100 file:text-temple-700 hover:file:bg-temple-200 transition-all cursor-pointer" 
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Birth & Kundli (upgrade item 2 inputs). Nakshatra/rashi
                are taken from the family's own kundli — never
                "computed" from an unverified chart here — and the
                milan card derives them from birth date+time when both
                profiles carry those. */}
            <div>
              <h3 className="text-xl font-black text-temple-900 border-b border-temple-100 pb-2 mb-6">{t(`${VU}.birthSectionTitle`)}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t(`${VU}.birthTimeLabel`)}</label>
                  <input type="time" value={formExtras.birthTime} onChange={e=>setFormExtras({...formExtras, birthTime: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t(`${VU}.birthPlaceLabel`)}</label>
                  <input type="text" value={formExtras.birthPlace} onChange={e=>setFormExtras({...formExtras, birthPlace: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t(`${VU}.nakshatraLabel`)}</label>
                  <select value={formExtras.nakshatra} onChange={e=>setFormExtras({...formExtras, nakshatra: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all">
                    <option value="">{t(`${VU}.selectPlaceholder`)}</option>
                    {NAKSHATRA_NAMES.map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t(`${VU}.rashiLabel`)}</label>
                  <select value={formExtras.rashi} onChange={e=>setFormExtras({...formExtras, rashi: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all">
                    <option value="">{t(`${VU}.selectPlaceholder`)}</option>
                    {RASHI_NAMES.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
              </div>
              <p className="text-[11px] font-medium text-temple-400 mt-3">{t(`${VU}.kundliPrivacyNote`)}</p>
            </div>

            {/* Who manages this profile (upgrade item 4). */}
            <div>
              <h3 className="text-xl font-black text-temple-900 border-b border-temple-100 pb-2 mb-6">{t(`${VU}.formManagedTitle`)}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t(`${VU}.createdForLabel`)}</label>
                  <select value={formExtras.createdFor} onChange={e=>setFormExtras({...formExtras, createdFor: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all">
                    <option value="SELF">{t(`${VU}.createdFor_self`)}</option>
                    <option value="SON">{t(`${VU}.createdFor_son`)}</option>
                    <option value="DAUGHTER">{t(`${VU}.createdFor_daughter`)}</option>
                    <option value="BROTHER">{t(`${VU}.createdFor_brother`)}</option>
                    <option value="SISTER">{t(`${VU}.createdFor_sister`)}</option>
                    <option value="RELATIVE">{t(`${VU}.createdFor_relative`)}</option>
                  </select>
                </div>
                {formExtras.createdFor !== 'SELF' && (
                  <>
                    <div>
                      <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t(`${VU}.guardianNameLabel`)}</label>
                      <input type="text" value={formExtras.managedByName} onChange={e=>setFormExtras({...formExtras, managedByName: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t(`${VU}.guardianRelationLabel`)}</label>
                      <input type="text" value={formExtras.managedByRelation} onChange={e=>setFormExtras({...formExtras, managedByRelation: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t(`${VU}.candidateIdLabel`)}</label>
                      <input type="text" value={formExtras.candidateUid} onChange={e=>setFormExtras({...formExtras, candidateUid: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                    </div>
                  </>
                )}
              </div>
              {formExtras.createdFor !== 'SELF' && (
                <p className="text-[11px] font-medium text-temple-400 mt-3">{t(`${VU}.candidateIdHint`)}</p>
              )}
            </div>

            {/* Fragments — three short answers in the family register. */}
            <div>
              <h3 className="text-xl font-black text-temple-900 border-b border-temple-100 pb-2 mb-6">{t(`${VU}.formFragmentsTitle`)}</h3>
              <div className="space-y-5">
                {([['fragPractice', 'practice'], ['fragHome', 'home'], ['fragValues', 'values']] as const).map(([field, key]) => (
                  <div key={field}>
                    <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t(`${VU}.fragment_${key}`)}</label>
                    <textarea rows={2} value={formExtras[field]} onChange={e=>setFormExtras({...formExtras, [field]: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                  </div>
                ))}
              </div>
            </div>

            {/* Preferences — must-haves are also a shield (item 6). */}
            <div>
              <h3 className="text-xl font-black text-temple-900 border-b border-temple-100 pb-2 mb-6">{t(`${VU}.prefsTitle`)}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t(`${VU}.prefMinAge`)}</label>
                  <input type="number" min={18} max={90} value={formExtras.prefMinAge} onChange={e=>setFormExtras({...formExtras, prefMinAge: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t(`${VU}.prefMaxAge`)}</label>
                  <input type="number" min={18} max={99} value={formExtras.prefMaxAge} onChange={e=>setFormExtras({...formExtras, prefMaxAge: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t(`${VU}.prefLocations`)}</label>
                  <input type="text" value={formExtras.prefLocations} onChange={e=>setFormExtras({...formExtras, prefLocations: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t(`${VU}.prefEducation`)}</label>
                  <input type="text" value={formExtras.prefEducation} onChange={e=>setFormExtras({...formExtras, prefEducation: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                </div>
                <label className="flex items-center gap-3 text-sm font-bold text-temple-700 cursor-pointer">
                  <input type="checkbox" checked={formExtras.prefManglikOk} onChange={e=>setFormExtras({...formExtras, prefManglikOk: e.target.checked})} className="w-5 h-5 accent-amber-600" />
                  {t(`${VU}.prefManglikOk`)}
                </label>
                <div>
                  <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t(`${VU}.prefNiceToHave`)}</label>
                  <input type="text" value={formExtras.prefNiceToHave} onChange={e=>setFormExtras({...formExtras, prefNiceToHave: e.target.value})} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500 transition-all" />
                </div>
              </div>
              <p className="text-[11px] font-medium text-temple-400 mt-3">{t(`${VU}.prefsShieldNote`)}</p>
            </div>

            {/* Allied-institution discovery opt-in (item 9/14). */}
            <div className="bg-temple-50 border border-temple-200 rounded-2xl p-5">
              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" checked={formExtras.openToAlliedInstitutions} onChange={e=>setFormExtras({...formExtras, openToAlliedInstitutions: e.target.checked})} className="w-5 h-5 accent-amber-600 mt-0.5" />
                <span>
                  <span className="block text-sm font-black text-temple-800">{t(`${VU}.alliedLabel`)}</span>
                  <span className="block text-[11px] font-medium text-temple-500 mt-1 leading-relaxed">{t(`${VU}.alliedHint`)}</span>
                </span>
              </label>
            </div>

            <button type="submit" disabled={submitting} className="w-full py-5 bg-cta hover:bg-cta-hover text-white rounded-2xl text-sm font-black uppercase tracking-widest shadow-xl transition-all flex justify-center items-center gap-2">
              {submitting ? <Loader2 size={18} className="animate-spin"/> : <CheckCircle2 size={18}/>} {t('surfaces.vivahDesk.saveProfile')}
            </button>
          </form>

          {/* My own biodata + close-profile (items 3 & 16). */}
          {operatedProfile && (
            <div className="flex flex-col sm:flex-row gap-3">
              <button type="button" onClick={() => handleShareBiodata(operatedProfile, true)} className="flex-1 py-4 bg-white hover:bg-temple-50 text-temple-800 border border-temple-300 rounded-2xl text-xs font-black uppercase tracking-widest transition-colors">
                {t(`${VU}.shareBiodata`)}
              </button>
              {!operatedProfile.closedAt && (
                <button type="button" onClick={() => handleCloseProfile(operatedProfile)} className="flex-1 py-4 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-2xl text-xs font-black uppercase tracking-widest transition-colors">
                  {t(`${VU}.closeProfileMarried`)}
                </button>
              )}
            </div>
          )}

          {/* RULES-FEATURES (F6): publish to the allied-institutions
              pool. The profile's own openToAlliedInstitutions flag is
              the consent — no flag, no publish, and the panel says so.
              Only the candidate publishes their own card; a guardian
              sees the honest note instead. Demo never writes. */}
          {operatedProfile && !isDemo && (
            <div className="bg-temple-50 border border-temple-200 rounded-2xl p-5 space-y-3">
              <h4 className="text-sm font-black text-temple-800">{t('surfaces.rulesFeatures.poolPublishTitle')}</h4>
              {myRelation === 'guardian' ? (
                <p className="text-[11px] font-medium text-temple-500 leading-relaxed">{t('surfaces.rulesFeatures.publishNeedsCandidate')}</p>
              ) : !operatedProfile.openToAlliedInstitutions ? (
                <p className="text-[11px] font-medium text-temple-500 leading-relaxed">{t('surfaces.rulesFeatures.publishNeedsFlag')}</p>
              ) : myPoolCard ? (
                <>
                  <p className="text-[11px] font-bold text-emerald-700 flex items-center gap-1.5">
                    <ShieldCheck size={12} /> {t('surfaces.rulesFeatures.publishedTag')}
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <button type="button" onClick={() => void doPublishPool()} disabled={poolBusy} className="flex-1 py-3.5 bg-white hover:bg-temple-100 text-temple-800 border border-temple-300 rounded-2xl text-xs font-black uppercase tracking-widest transition-colors disabled:opacity-50">
                      {t('surfaces.rulesFeatures.republishBtn')}
                    </button>
                    <button type="button" onClick={() => void doUnpublishPool()} disabled={poolBusy} className="flex-1 py-3.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-2xl text-xs font-black uppercase tracking-widest transition-colors disabled:opacity-50">
                      {t('surfaces.rulesFeatures.unpublishBtn')}
                    </button>
                  </div>
                </>
              ) : (
                <button type="button" onClick={() => void doPublishPool()} disabled={poolBusy} className="w-full py-4 bg-cta hover:bg-cta-hover text-white rounded-2xl text-xs font-black uppercase tracking-widest shadow-md transition-all disabled:opacity-50">
                  {t('surfaces.rulesFeatures.publishBtn')}
                </button>
              )}
              <p className="text-[11px] font-medium text-temple-400 leading-relaxed">{t('surfaces.rulesFeatures.poolIntro')}</p>
            </div>
          )}
        </div>
      )}

      {/* DESK TAB — trust & mediation layer (items 1, 5, 7, 11, 16). */}
      {activeTab === 'DESK' && isDeskAdmin && (
        <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in">
          <div className="bg-white rounded-3xl border border-temple-200 shadow-sm p-6 sm:p-8 space-y-6">
            <h3 className="text-xl font-black text-temple-900">{t(`${VU}.deskTitle`)}</h3>
            <div>
              <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-2">{t(`${VU}.deskSevakLabel`)}</label>
              <input
                type="text"
                value={sevakName}
                onChange={(e) => { setSevakName(e.target.value); if (workspaceId) saveVivahDeskSettings(workspaceId, { sevakName: e.target.value }); }}
                placeholder={t(`${VU}.deskSevakPlaceholder`)}
                className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500"
              />
            </div>
          </div>

          {/* Screening queue */}
          <div className="bg-white rounded-3xl border border-temple-200 shadow-sm p-6 sm:p-8 space-y-4">
            <h4 className="text-sm font-black uppercase tracking-widest text-temple-700">{t(`${VU}.deskQueueTitle`)}</h4>
            {profiles.filter(p => isUnderReview(p as VivahProfileLike)).length === 0 ? (
              <p className="text-xs font-medium text-temple-500 italic">{t(`${VU}.deskQueueEmpty`)}</p>
            ) : profiles.filter(p => isUnderReview(p as VivahProfileLike)).map(p => (
              <div key={p.uid} className="border border-temple-100 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-black text-temple-900">{p.name} <span className="text-temple-400 font-bold">· {p.gotra} · {p.location || ''}</span></p>
                  <span className="text-[9px] font-black uppercase tracking-widest bg-amber-100 text-amber-800 px-2 py-1 rounded border border-amber-200">{reviewStatusOf(p as VivahProfileLike)}</span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input type="text" value={returnNote} onChange={(e) => setReturnNote(e.target.value)} placeholder={t(`${VU}.deskReturnPlaceholder`)} className="flex-1 p-3 bg-temple-50 border border-temple-200 rounded-xl text-xs font-bold outline-none focus:border-temple-500" />
                  <button type="button" onClick={() => handleReview(p, true)} className="px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black uppercase tracking-widest">{t(`${VU}.deskApprove`)}</button>
                  <button type="button" onClick={() => handleReview(p, false)} className="px-5 py-3 bg-temple-100 hover:bg-temple-200 text-temple-700 rounded-xl text-[10px] font-black uppercase tracking-widest">{t(`${VU}.deskReturn`)}</button>
                </div>
              </div>
            ))}
          </div>

          {/* Verification checks */}
          <div className="bg-white rounded-3xl border border-temple-200 shadow-sm p-6 sm:p-8 space-y-4">
            <h4 className="text-sm font-black uppercase tracking-widest text-temple-700">{t(`${VU}.deskVerifyTitle`)}</h4>
            <p className="text-[11px] font-medium text-temple-500 leading-relaxed">{t(`${VU}.deskVerifyHint`)}</p>
            <select value={verifyTargetUid} onChange={(e) => setVerifyTargetUid(e.target.value)} className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500">
              <option value="">{t(`${VU}.selectPlaceholder`)}</option>
              {profiles.filter(p => isProfileLive(p as VivahProfileLike)).map(p => <option key={p.uid} value={p.uid}>{p.name} — {p.gotra}</option>)}
            </select>
            {(() => {
              const target = profiles.find(p => p.uid === verifyTargetUid);
              if (!target) return null;
              return (
                <div className="space-y-3">
                  <VerificationBadges profile={target as VivahProfileLike} detail />
                  <div className="flex flex-wrap gap-2">
                    {(['known-family', 'gotra', 'photo'] as VivahAttestationKind[]).map(kind => (
                      <button key={kind} type="button" onClick={() => handleAttest(target, kind)} className="px-4 py-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-[10px] font-black uppercase tracking-widest">
                        {t(ATTESTATION_LABEL_KEY[kind])}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Endorsement approvals */}
          <div className="bg-white rounded-3xl border border-temple-200 shadow-sm p-6 sm:p-8 space-y-4">
            <h4 className="text-sm font-black uppercase tracking-widest text-temple-700">{t(`${VU}.deskEndorsementsTitle`)}</h4>
            {profiles.flatMap(p => pendingEndorsements(p as VivahProfileLike).map(e => ({ p, e }))).length === 0 ? (
              <p className="text-xs font-medium text-temple-500 italic">{t(`${VU}.deskQueueEmpty`)}</p>
            ) : profiles.flatMap(p => pendingEndorsements(p as VivahProfileLike).map(e => ({ p, e }))).map(({ p, e }) => (
              <div key={`${p.uid}-${e.uid}`} className="border border-temple-100 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1">
                  <p className="text-sm font-bold text-temple-800">“{e.note}”</p>
                  <p className="text-[11px] font-bold text-temple-500 mt-0.5">{e.name} → {p.name}</p>
                </div>
                <button type="button" onClick={() => handleEndorsementReview(p, e.uid, true)} className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-black uppercase tracking-widest">{t(`${VU}.deskApprove`)}</button>
                <button type="button" onClick={() => handleEndorsementReview(p, e.uid, false)} className="px-4 py-2.5 bg-temple-100 hover:bg-temple-200 text-temple-700 rounded-xl text-[10px] font-black uppercase tracking-widest">{t('surfaces.vivahDesk.decline')}</button>
              </div>
            ))}
          </div>

          {/* Activity hygiene — display only, no nudges (item 16). */}
          <div className="bg-white rounded-3xl border border-temple-200 shadow-sm p-6 sm:p-8 space-y-4">
            <h4 className="text-sm font-black uppercase tracking-widest text-temple-700">{t(`${VU}.deskDormantTitle`)}</h4>
            {profiles.filter(p => isProfileLive(p as VivahProfileLike) && isDormant(p as VivahProfileLike)).length === 0 ? (
              <p className="text-xs font-medium text-temple-500 italic">{t(`${VU}.deskQueueEmpty`)}</p>
            ) : profiles.filter(p => isProfileLive(p as VivahProfileLike) && isDormant(p as VivahProfileLike)).map(p => (
              <p key={p.uid} className="text-sm font-bold text-temple-700">{p.name} <span className="text-temple-400">· {p.gotra}</span></p>
            ))}
            <h4 className="text-sm font-black uppercase tracking-widest text-temple-700 pt-2">{t(`${VU}.deskClosedTitle`)}</h4>
            {profiles.filter(p => !!(p as VivahProfileLike).closedAt).length === 0 ? (
              <p className="text-xs font-medium text-temple-500 italic">{t(`${VU}.deskQueueEmpty`)}</p>
            ) : profiles.filter(p => !!(p as VivahProfileLike).closedAt).map(p => (
              <p key={p.uid} className="text-sm font-bold text-temple-700">{p.name} <span className="text-temple-400">· {p.gotra}</span></p>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'BROWSE' && (
        <div className="space-y-6">
          {!myProfile && (
            <div className="bg-saffron-50 border border-saffron-200 p-6 rounded-2xl flex flex-col sm:flex-row items-center justify-between shadow-sm gap-4 animate-in fade-in">
              <div className="flex items-center gap-3 text-saffron-900">
                <AlertTriangle size={24} className="shrink-0 text-saffron-600"/>
                <div>
                  <h4 className="text-sm font-black">{t('surfaces.vivahDesk.actionRequiredTitle')}</h4>
                  <p className="text-xs font-medium text-saffron-700 mt-1">{t('surfaces.vivahDesk.actionRequiredBody')}</p>
                </div>
              </div>
              <button onClick={() => setActiveTab('MY_PROFILE')} className="px-6 py-3 bg-saffron-600 hover:bg-saffron-700 transition-colors text-temple-900 text-xs font-black uppercase tracking-widest rounded-xl shadow-md shrink-0 w-full sm:w-auto">
                {t('surfaces.vivahDesk.setUpProfile')}
              </button>
            </div>
          )}

          <div className="bg-temple-50 p-4 rounded-2xl border border-temple-200 shadow-inner mb-6 flex flex-wrap gap-4 items-end animate-in fade-in">
            <div className="flex-1 min-w-[150px]">
              <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-1.5"><Filter size={10} className="inline mr-1"/> {t('surfaces.vivahDesk.filterCity')}</label>
              <input type="text" placeholder={t('surfaces.vivahDesk.allCities')} value={filterCity} onChange={e=>setFilterCity(e.target.value)} className="w-full p-3 bg-white border border-temple-200 rounded-xl text-xs font-bold outline-none focus:border-temple-500 transition-all" />
            </div>
            <div className="flex-1 min-w-[150px]">
              <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-1.5"><Filter size={10} className="inline mr-1"/> {t('surfaces.vivahDesk.filterGotra')}</label>
              <input type="text" placeholder={t('surfaces.vivahDesk.allGotras')} value={filterGotra} onChange={e=>setFilterGotra(e.target.value)} className="w-full p-3 bg-white border border-temple-200 rounded-xl text-xs font-bold outline-none focus:border-temple-500 transition-all" />
            </div>
            <div className="flex-1 min-w-[150px]">
              <label className="block text-[10px] font-black text-temple-500 uppercase tracking-widest mb-1.5"><Filter size={10} className="inline mr-1"/> {t('surfaces.vivahDesk.filterEducation')}</label>
              <input type="text" placeholder={t('surfaces.vivahDesk.allDegrees')} value={filterEducation} onChange={e=>setFilterEducation(e.target.value)} className="w-full p-3 bg-white border border-temple-200 rounded-xl text-xs font-bold outline-none focus:border-temple-500 transition-all" />
            </div>
          </div>

          {operatedProfile?.preferences?.mustHave && (
            <p className="text-[11px] font-bold text-temple-500 flex items-center gap-1.5">
              <ShieldCheck size={12} className="text-emerald-600" /> {t(`${VU}.mustHavesApplied`)}
            </p>
          )}

          {/* My shortlist — device-local and private (upgrade item 9:
              the candidate's private room). Notes live only here. */}
          {privateState.shortlist.length > 0 && (
            <div className="bg-white rounded-3xl border border-amber-200 shadow-sm p-5 space-y-3">
              <h4 className="text-xs font-black uppercase tracking-widest text-temple-700">{t(`${VU}.shortlistTitle`)}</h4>
              <p className="text-[11px] font-medium text-temple-400">{t(`${VU}.privateRoomNote`)}</p>
              {privateState.shortlist.map(uid => {
                const p = profiles.find(x => x.uid === uid);
                if (!p) return null;
                const conn = connections[uid];
                const revealed = conn?.status === 'ACCEPTED' || conn?.status === 'FAMILIES_AGREED';
                return (
                  <div key={uid} className="flex flex-col sm:flex-row sm:items-center gap-3 border border-temple-100 rounded-2xl p-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-black text-temple-900 truncate">{revealed ? p.name : (p.name?.charAt(0) + '********')}</p>
                      <p className="text-[11px] font-bold text-temple-500">{t('surfaces.vivahDesk.gotraWord')}: {p.gotra}</p>
                    </div>
                    <input
                      type="text"
                      defaultValue={privateState.notes[uid] || ''}
                      onBlur={(e) => updatePrivate(setPrivateNote(privateState, uid, e.target.value))}
                      placeholder={t(`${VU}.privateNotePlaceholder`)}
                      className="flex-1 p-2.5 bg-temple-50 border border-temple-200 rounded-xl text-xs font-bold outline-none focus:border-temple-500"
                    />
                    <button type="button" onClick={() => updatePrivate(toggleShortlist(privateState, uid))} className="px-3 py-2.5 bg-temple-100 hover:bg-temple-200 text-temple-700 rounded-xl text-[10px] font-black uppercase tracking-widest shrink-0">
                      {t(`${VU}.shortlisted`)} ✕
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 animate-in fade-in">
            {profiles
              // Upgrade visibility law (lib/vivahUpgrade.visibleInBrowse):
              // live profiles only; sagotra silently excluded; my own
              // must-haves silently applied.
              .filter(p => visibleInBrowse(operatedProfile as VivahProfileLike | null, p as VivahProfileLike))
              // Advanced Filters
              .filter(p => !filterCity || p.location?.toLowerCase().includes(filterCity.toLowerCase()))
              .filter(p => !filterGotra || p.gotra?.toLowerCase().includes(filterGotra.toLowerCase()))
              .filter(p => !filterEducation || p.education?.toLowerCase().includes(filterEducation.toLowerCase()))
              .map((profile, idx) => {
                const conn = connections[profile.uid];
                const status = conn?.status;
                const isConnected = status === 'ACCEPTED';
                
                // Privacy Masking Engine
                const maskedName = isConnected ? profile.name : (profile.name?.charAt(0) + '********');
                const maskedProfession = isConnected ? profile.profession : t('surfaces.vivahDesk.hiddenUntilConnected');
                const maskedLocation = isConnected ? profile.location : t('surfaces.vivahDesk.hiddenUntilConnected');

                return (
                  <div key={`${profile.uid}-${idx}`} onClick={() => { setSelectedProfile(profile); setShowMilan(false); }} className="bg-white rounded-3xl border border-temple-200 shadow-sm overflow-hidden flex flex-col group relative cursor-pointer hover:border-rose-200 transition-colors">
                    
                    {/* Privacy Badge overlay */}
                    {!isConnected && (
                      <div className="absolute top-3 right-3 z-20 bg-white/80 backdrop-blur-md px-3 py-1.5 rounded-lg text-[9px] font-black text-temple-900 flex items-center gap-1.5 shadow-xl">
                        <EyeOff size={12} className="text-rose-600"/> {t('surfaces.vivahDesk.privacyMasked')}
                      </div>
                    )}
                    
                    <div className="h-56 bg-temple-100 relative overflow-hidden">
                      {profile.photoUrl ? (
                        <img 
                          src={profile.photoUrl || undefined} 
                          alt="Profile" 
                          className={`w-full h-full object-cover transition-transform duration-700 ${!isConnected ? 'blur-2xl grayscale opacity-60' : 'group-hover:scale-105'}`}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-temple-50 to-temple-200">
                          <UserCircle size={64} className="text-temple-600"/>
                        </div>
                      )}
                      {isConnected && (
                        <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest text-emerald-800 flex items-center gap-1 shadow-sm z-10">
                          <ShieldCheck size={12} className="text-emerald-600"/> {t('surfaces.vivahDesk.connectedBadge')}
                        </div>
                      )}
                    </div>
                    
                    <div className="p-6 flex-1 flex flex-col">
                      <div className="flex justify-between items-start mb-2">
                        <h3 className="text-xl font-black text-temple-900 tracking-tight">{maskedName}</h3>
                        <button
                          type="button"
                          aria-label={t(`${VU}.shortlist`)}
                          onClick={(e) => { e.stopPropagation(); updatePrivate(toggleShortlist(privateState, profile.uid)); }}
                          className={`shrink-0 px-2.5 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest border transition-colors ${privateState.shortlist.includes(profile.uid) ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-white text-temple-500 border-temple-200 hover:bg-temple-50'}`}
                        >
                          {privateState.shortlist.includes(profile.uid) ? t(`${VU}.shortlisted`) : t(`${VU}.shortlist`)}
                        </button>
                      </div>
                      <div className="mb-3 space-y-1.5">
                        <VerificationBadges profile={profile as VivahProfileLike} />
                        {approvedEndorsements(profile as VivahProfileLike).length > 0 && (
                          <p className="text-[10px] font-bold text-amber-700">
                            {t(`${VU}.endorsedByLine`).replace('{names}', approvedEndorsements(profile as VivahProfileLike).map(e => e.name).join(', '))}
                          </p>
                        )}
                        {isGuardianManaged(profile as VivahProfileLike) && (
                          <p className="text-[10px] font-bold text-temple-500">
                            {t(`${VU}.managedByLabel`).replace('{relation}', profile.managedByRelation || '').replace('{name}', profile.managedByName || '')}
                          </p>
                        )}
                      </div>
                      <p className="text-xs font-bold text-temple-500 mb-5 flex items-center gap-1.5">
                        <span>{profile.dob || t('surfaces.vivahDesk.ageNa')}</span> 
                        <span className="w-1 h-1 rounded-full bg-temple-300"></span> 
                        <span>{profile.height || t('surfaces.vivahDesk.heightNa')}</span>
                      </p>
                      
                      <div className="space-y-3 mb-6 flex-1">
                        <div className="flex items-center gap-2.5 text-sm text-temple-700">
                          <Star size={16} className="text-rose-500 shrink-0"/> 
                          <span className="font-bold">{t('surfaces.vivahDesk.gotraWord')}: <span className="text-temple-900">{profile.gotra}</span></span>
                        </div>
                        {profile.dosha && profile.dosha !== 'None' && (
                          <div className="flex items-center gap-2.5 text-xs text-rose-700 bg-rose-50 p-2 rounded-xl border border-rose-100">
                            <ShieldCheck size={14} className="shrink-0"/> 
                            <span className="font-black">{profile.dosha}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-2.5 text-sm text-temple-700">
                          <Briefcase size={16} className="text-temple-500 shrink-0"/> 
                          <span className={isConnected ? 'font-bold' : 'font-medium text-temple-500 italic'}>{maskedProfession}</span>
                        </div>
                        <div className="flex items-center gap-2.5 text-sm text-temple-700">
                          <MapPin size={16} className="text-temple-500 shrink-0"/> 
                          <span className={isConnected ? 'font-bold' : 'font-medium text-temple-500 italic'}>{maskedLocation}</span>
                        </div>
                      </div>
                      
                      <button
                        onClick={(e) => { e.stopPropagation(); if (status) return; if (hasFragments(profile as VivahProfileLike)) { setConnectTarget(profile); setConnectFragment(''); setConnectNote(''); } else { handleConnect(profile.uid); } }}
                        disabled={status === 'PENDING' || status === 'REJECTED'}
                        className={`w-full py-4 rounded-xl text-xs font-black uppercase tracking-widest transition-all border flex items-center justify-center gap-2 
                          ${status === 'PENDING' ? 'bg-temple-100 text-temple-500 border-temple-200 cursor-not-allowed' 
                          : status === 'ACCEPTED' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                          : 'bg-cta hover:bg-cta-hover text-white border-transparent shadow-md hover:shadow-xl hover:-translate-y-0.5'}`}
                      >
                        {status === 'PENDING' ? <Clock size={16}/> : status === 'ACCEPTED' ? <MessageCircle size={16}/> : <UserPlus size={16}/>}
                        {status === 'PENDING' ? t('surfaces.vivahDesk.requestPending') : status === 'ACCEPTED' ? t('surfaces.vivahDesk.chatAvailable') : t('surfaces.vivahDesk.connect')}
                      </button>
                    </div>
                  </div>
                );
              })}
              
              {profiles.filter(p => p.uid !== currentUser?.id).length === 0 && (
                <div className="col-span-full py-24 text-center bg-white rounded-3xl border border-dashed border-temple-300">
                  <Search size={48} className="mx-auto mb-4 opacity-20 text-temple-600"/>
                  <p className="text-lg font-black text-temple-900 mb-1">{t('surfaces.vivahDesk.noProfilesTitle')}</p>
                  <p className="text-xs font-bold text-temple-500">{t('surfaces.vivahDesk.noProfilesBody')}</p>
                </div>
              )}
          </div>

          {/* Under-review essentials: a profile in the desk queue
              shows ONLY masked essentials (report item 7) — no photo,
              no fragments, no connect. Sagotra still excludes silently. */}
          {profiles.filter(p => isUnderReview(p as VivahProfileLike) && p.uid !== operatedProfile?.uid && !(operatedProfile && operatedProfile.gotra && p.gotra?.toLowerCase() === operatedProfile.gotra?.toLowerCase())).length > 0 && (
            <div className="space-y-2">
              {profiles
                .filter(p => isUnderReview(p as VivahProfileLike) && p.uid !== operatedProfile?.uid && !(operatedProfile && operatedProfile.gotra && p.gotra?.toLowerCase() === operatedProfile.gotra?.toLowerCase()))
                .map(p => (
                  <div key={p.uid} className="bg-white rounded-2xl border border-dashed border-amber-300 px-5 py-3.5 flex items-center justify-between gap-3">
                    <p className="text-sm font-black text-temple-700">
                      {(p.name?.charAt(0) || '') + '********'}
                      <span className="ml-2 text-[11px] font-bold text-temple-400">{t('surfaces.vivahDesk.gotraWord')}: {p.gotra}</span>
                    </p>
                    <span className="text-[9px] font-black uppercase tracking-widest bg-amber-100 text-amber-800 px-2 py-1 rounded border border-amber-200 shrink-0">{t(`${VU}.underReviewChip`)}</span>
                  </div>
                ))}
            </div>
          )}

          {/* RULES-FEATURES (F6): the allied-institutions pool —
              discovery cards other institutions' candidates chose to
              publish. The card carries NO contact path by
              construction; connecting flows through the candidate's
              home institution, exactly as local connections do.
              Real accounts only (the read rule); demo never reads. */}
          {!isDemo && (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-black text-temple-900">{t('surfaces.rulesFeatures.poolTitle')}</h3>
                <p className="text-xs font-medium text-temple-500 mt-1 leading-relaxed">{t('surfaces.rulesFeatures.poolIntro')}</p>
              </div>
              {!realAccount ? (
                <p className="text-xs font-bold text-temple-500 bg-white border border-dashed border-temple-300 rounded-2xl px-5 py-4">{t('surfaces.rulesFeatures.poolSignIn')}</p>
              ) : alliedCards(poolCards, workspaceId || '').length === 0 ? (
                <p className="text-xs font-bold text-temple-500 bg-white border border-dashed border-temple-300 rounded-2xl px-5 py-4">{t('surfaces.rulesFeatures.poolEmpty')}</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {alliedCards(poolCards, workspaceId || '').map((card) => (
                    <div key={card.profileId} className="bg-white rounded-3xl border border-temple-200 shadow-sm overflow-hidden flex flex-col">
                      <div className="h-48 bg-temple-100 relative overflow-hidden">
                        {card.photoUrl ? (
                          <img src={card.photoUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-temple-50 to-temple-200">
                            <UserCircle size={56} className="text-temple-600" />
                          </div>
                        )}
                      </div>
                      <div className="p-5 flex-1 flex flex-col gap-2">
                        <h4 className="text-lg font-black text-temple-900 tracking-tight">{card.displayName}</h4>
                        <div className="space-y-1.5 text-sm text-temple-700">
                          {card.ageBand && (
                            <p className="font-bold">{card.ageBand}</p>
                          )}
                          {card.gotra && (
                            <p className="flex items-center gap-2"><Star size={14} className="text-rose-500 shrink-0" /> <span className="font-bold">{t('surfaces.vivahDesk.gotraWord')}: <span className="text-temple-900">{card.gotra}</span></span></p>
                          )}
                          {(card.rashi || card.nakshatra) && (
                            <p className="text-xs font-bold text-temple-500">{[card.rashi, card.nakshatra].filter(Boolean).join(' · ')}</p>
                          )}
                          {card.locationText && (
                            <p className="flex items-center gap-2"><MapPin size={14} className="text-temple-500 shrink-0" /> <span className="font-bold">{card.locationText}</span></p>
                          )}
                        </div>
                        {card.verifiedByOrgName && (
                          <p className="text-[10px] font-bold text-emerald-700 flex items-center gap-1 mt-auto pt-2">
                            <ShieldCheck size={12} className="shrink-0" />
                            {t('surfaces.rulesFeatures.verifiedBy').replace('{name}', card.verifiedByOrgName)}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'MATCHES' && (
        <div className="max-w-4xl mx-auto space-y-6">
          <h3 className="text-xl font-black text-temple-900 mb-4 flex items-center gap-2"><UserPlus className="text-temple-700"/> {t('surfaces.vivahDesk.connectionRequests')}</h3>
          
          {Object.entries(connections).length === 0 ? (
            <div className="bg-white p-12 text-center rounded-3xl border border-temple-200 shadow-sm">
              <UserPlus size={48} className="mx-auto mb-4 opacity-20 text-temple-600"/>
              <p className="text-base font-black text-temple-900">{t('surfaces.vivahDesk.noConnectionsTitle')}</p>
              <p className="text-xs font-bold text-temple-500 mt-1">{t('surfaces.vivahDesk.noConnectionsBody')}</p>
            </div>
          ) : (
            <div className="space-y-4">
              {Object.entries(connections).map(([targetId, conn]: [string, any]) => {
                const targetProfile = profiles.find(p => p.uid === targetId);
                if (!targetProfile) return null;

                const isIncoming = conn.toId === currentUser?.id;
                const status = conn.status; // 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'FAMILIES_AGREED'
                const revealed = status === 'ACCEPTED' || status === 'FAMILIES_AGREED';

                return (
                  <div key={targetId} className="bg-white p-5 sm:p-6 rounded-3xl border border-temple-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-6">
                    <div className="flex items-center gap-4 w-full sm:w-auto">
                      <div className="w-16 h-16 rounded-2xl bg-temple-100 overflow-hidden shrink-0">
                        {targetProfile.photoUrl && revealed ? (
                          <img src={targetProfile.photoUrl || undefined} className="w-full h-full object-cover"/>
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-temple-200"><UserCircle size={32} className="text-temple-500"/></div>
                        )}
                      </div>
                      <div>
                        <h4 className="font-black text-temple-900 text-lg">{revealed ? targetProfile.name : (targetProfile.name.charAt(0) + '********')}</h4>
                        <p className="text-xs font-bold text-temple-500 mt-0.5">{t('surfaces.vivahDesk.gotraLocationLine').replace('{gotra}', targetProfile.gotra || '').replace('{location}', targetProfile.location || '')}</p>

                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {status === 'PENDING' && isIncoming && <span className="text-[9px] font-black uppercase tracking-widest bg-saffron-100 text-saffron-800 px-2 py-1 rounded border border-saffron-200">{t('surfaces.vivahDesk.receivedRequest')}</span>}
                          {status === 'PENDING' && !isIncoming && <span className="text-[9px] font-black uppercase tracking-widest bg-temple-100 text-temple-600 px-2 py-1 rounded border border-temple-200">{t('surfaces.vivahDesk.sentRequest')}</span>}
                          {status === 'ACCEPTED' && <span className="text-[9px] font-black uppercase tracking-widest bg-emerald-100 text-emerald-800 px-2 py-1 rounded border border-emerald-200">{t('surfaces.vivahDesk.connectedWord')}</span>}
                          {status === 'FAMILIES_AGREED' && <span className="text-[9px] font-black uppercase tracking-widest bg-rose-100 text-rose-800 px-2 py-1 rounded border border-rose-200">{t(`${VU}.familiesAgreedBadge`)}</span>}
                        </div>
                        {conn.fragmentNote && (
                          <p className="text-[11px] font-medium text-temple-600 italic mt-2 max-w-sm">
                            {isIncoming ? t(`${VU}.receivedFragmentNote`) : t(`${VU}.fragmentInterestLabel`)} “{conn.fragmentNote}”
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
                      {status === 'PENDING' && isIncoming && (
                        <>
                          <button onClick={() => handleConnectionResponse(targetId, 'ACCEPTED')} className="flex-1 sm:flex-none py-3 px-6 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-widest rounded-xl transition-colors">{t('surfaces.vivahDesk.accept')}</button>
                          <button onClick={() => handleConnectionResponse(targetId, 'REJECTED')} className="flex-1 sm:flex-none py-3 px-6 bg-temple-100 hover:bg-temple-200 text-temple-700 text-xs font-black uppercase tracking-widest rounded-xl transition-colors">{t('surfaces.vivahDesk.decline')}</button>
                        </>
                      )}
                      {revealed && iAmGuardian && (
                        <p className="text-[11px] font-bold text-temple-500 max-w-[220px]">{t(`${VU}.guardianChatNote`)}</p>
                      )}
                      {revealed && !iAmGuardian && (
                         <button onClick={() => setActiveChatProfile(targetProfile)} className="w-full sm:w-auto py-3 px-6 bg-cta hover:bg-cta-hover text-white text-xs font-black uppercase tracking-widest rounded-xl transition-colors flex items-center justify-center gap-2">
                           <MessageCircle size={16}/> {t('surfaces.vivahDesk.message')}
                         </button>
                      )}
                      {status === 'ACCEPTED' && (
                        <button onClick={() => handleConnectionResponse(targetId, 'FAMILIES_AGREED')} className="w-full sm:w-auto py-3 px-6 bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-widest rounded-xl transition-colors">
                          {t(`${VU}.familiesAgreed`)}
                        </button>
                      )}
                      {status === 'FAMILIES_AGREED' && !conn.vivahaPlanOpenedAt && (
                        <button onClick={() => handleOpenVivahaPlanning(targetProfile, conn)} className="w-full sm:w-auto py-3 px-6 bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-widest rounded-xl transition-colors">
                          {t(`${VU}.openVivahPlanning`)}
                        </button>
                      )}
                      {status === 'FAMILIES_AGREED' && !!conn.vivahaPlanOpenedAt && (
                        <button onClick={openSamskaraOne} className="w-full sm:w-auto py-3 px-6 bg-temple-900 hover:bg-temple-800 text-white text-xs font-black uppercase tracking-widest rounded-xl transition-colors">
                          {t(`${VU}.openSamskara`)}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {selectedProfile && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-temple-950/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl border border-temple-200 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[calc(100dvh-1rem)] sm:max-h-[90vh]">
            {(() => {
              const conn = connections[selectedProfile.uid];
              const status = conn?.status;
              const isConnected = status === 'ACCEPTED' || status === 'FAMILIES_AGREED';
              const maskedName = isConnected ? selectedProfile.name : (selectedProfile.name?.charAt(0) + '********');
              const maskedProfession = isConnected ? selectedProfile.profession : 'Hidden until connected';
              const maskedLocation = isConnected ? selectedProfile.location : 'Hidden until connected';
              const maskedEducation = isConnected ? (selectedProfile.education || 'NA') : t('surfaces.vivahDesk.hiddenUntilConnected');

              return (
                <>
                  <div className="relative h-64 bg-temple-100 shrink-0">
                    {selectedProfile.photoUrl ? (
                      <img 
                        src={selectedProfile.photoUrl || undefined} 
                        alt="Profile" 
                        className={`w-full h-full object-cover ${!isConnected ? 'blur-xl grayscale opacity-70' : ''}`}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-temple-50 to-temple-200">
                        <UserCircle size={80} className="text-temple-600"/>
                      </div>
                    )}
                    <button onClick={() => setSelectedProfile(null)} className="absolute top-4 right-4 bg-white/50 hover:bg-white/90 backdrop-blur-md p-2 rounded-full text-temple-900 transition-all shadow-sm min-w-[44px] min-h-[44px] flex items-center justify-center" aria-label={t('surfaces.vivahDesk.closeLabel')}>
                      <X size={20}/>
                    </button>
                    {!isConnected && (
                      <div className="absolute top-4 left-4 bg-white backdrop-blur-md px-3 py-1.5 rounded-lg text-[9px] font-black text-temple-900 flex items-center gap-1.5 shadow-xl">
                        <EyeOff size={14} className="text-rose-600"/> {t('surfaces.vivahDesk.privacyMasked')}
                      </div>
                    )}
                  </div>
                  <div className="p-8 overflow-y-auto min-h-0">
                    <h2 className="text-2xl font-black text-temple-900 tracking-tight mb-2">{maskedName}</h2>
                    <p className="text-sm font-bold text-temple-500 flex items-center gap-2 mb-6">
                      <span>{selectedProfile.dob || t('surfaces.vivahDesk.ageNa')}</span> 
                      <span className="w-1 h-1 rounded-full bg-temple-300"></span> 
                      <span>{selectedProfile.height || t('surfaces.vivahDesk.heightNa')}</span>
                    </p>

                    <div className="space-y-4 mb-8 bg-temple-50 p-5 rounded-2xl border border-temple-100">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-temple-500 font-bold flex items-center gap-2"><Star size={16} className="text-rose-600"/> {t('surfaces.vivahDesk.gotraWord')}</span>
                        <span className="font-black text-temple-900">{selectedProfile.gotra}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-temple-500 font-bold flex items-center gap-2"><ShieldCheck size={16} className={selectedProfile.dosha !== 'None' ? 'text-rose-600' : 'text-emerald-500'}/> {t('surfaces.vivahDesk.doshaWord')}</span>
                        <span className={`font-black ${selectedProfile.dosha !== 'None' ? 'text-rose-700' : 'text-temple-900'}`}>{selectedProfile.dosha || 'None'}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm border-t border-temple-200 pt-4">
                        <span className="text-temple-500 font-bold flex items-center gap-2"><Briefcase size={16} className="text-temple-500"/> {t('surfaces.vivahDesk.professionWord')}</span>
                        <span className={isConnected ? 'font-bold text-temple-900' : 'font-medium text-temple-500 italic'}>{maskedProfession}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-temple-500 font-bold flex items-center gap-2"><ImageIcon size={16} className="text-temple-500"/> {t('surfaces.vivahDesk.educationWord')}</span>
                        <span className={isConnected ? 'font-bold text-temple-900' : 'font-medium text-temple-500 italic'}>{maskedEducation}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-temple-500 font-bold flex items-center gap-2"><MapPin size={16} className="text-temple-500"/> {t('surfaces.vivahDesk.locationWord')}</span>
                        <span className={isConnected ? 'font-bold text-temple-900' : 'font-medium text-temple-500 italic'}>{maskedLocation}</span>
                      </div>
                    </div>

                    <div className="mb-8">
                      <h4 className="text-[10px] font-black uppercase tracking-widest text-temple-500 mb-2">{t('surfaces.vivahDesk.aboutPreferences')}</h4>
                      <p className="text-sm text-temple-700 font-medium leading-relaxed bg-white border border-temple-100 p-4 rounded-xl shadow-sm italic">
                        "{selectedProfile.bio || t('surfaces.vivahDesk.noBio')}"
                      </p>
                    </div>

                    {/* Fragments — the candidate's own chosen words,
                        public by their choice (upgrade item 8). */}
                    {hasFragments(selectedProfile as VivahProfileLike) && (
                      <div className="mb-8">
                        <h4 className="text-[10px] font-black uppercase tracking-widest text-temple-500 mb-2">{t(`${VU}.fragmentsTitle`)}</h4>
                        <div className="space-y-2">
                          {profileFragments(selectedProfile as VivahProfileLike).map(f => (
                            <div key={f.key} className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3">
                              <p className="text-[10px] font-black uppercase tracking-wide text-amber-700">{t(`${VU}.fragment_${f.key}`)}</p>
                              <p className="text-sm font-bold text-temple-800 mt-0.5">“{f.text}”</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Trust layer: verification badges + endorsements. */}
                    <div className="mb-8 space-y-5">
                      <VerificationBadges profile={selectedProfile as VivahProfileLike} detail />
                      <EndorsementsBlock
                        profile={selectedProfile as VivahProfileLike}
                        canEndorse={!!currentUser?.id && operatorRelation(selectedProfile as VivahProfileLike, currentUser.id) === null}
                        onEndorse={(note) => handleEndorse(selectedProfile, note)}
                      />
                    </div>

                    {/* Explained Guna Milan (upgrade item 2) — computed
                        on-device from both profiles' birth details. */}
                    {operatedProfile && operatedProfile.uid !== selectedProfile.uid && (
                      <div className="mb-8">
                        {!showMilan ? (
                          <button type="button" onClick={() => setShowMilan(true)} className="w-full py-3.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 border border-amber-300 text-xs font-black uppercase tracking-widest transition-colors">
                            {t(`${VU}.viewMilan`)}
                          </button>
                        ) : (
                          <GunaMilanCardView
                            card={buildGunaMilanCard(operatedProfile as VivahProfileLike, selectedProfile as VivahProfileLike)}
                            nameA={operatedProfile.name || ''}
                            nameB={isConnected ? (selectedProfile.name || '') : (selectedProfile.name?.charAt(0) + '********')}
                          />
                        )}
                      </div>
                    )}

                    {isConnected && (
                      <button type="button" onClick={() => handleShareBiodata(selectedProfile, true)} className="w-full py-3.5 mb-3 rounded-xl bg-white hover:bg-temple-50 text-temple-800 border border-temple-300 text-xs font-black uppercase tracking-widest transition-colors">
                        {t(`${VU}.shareBiodata`)}
                      </button>
                    )}

                    <button
                      onClick={() => {
                        if (!status) {
                          if (hasFragments(selectedProfile as VivahProfileLike)) { setConnectTarget(selectedProfile); setConnectFragment(''); setConnectNote(''); setSelectedProfile(null); }
                          else handleConnect(selectedProfile.uid);
                        }
                        else if (isConnected && !iAmGuardian) setActiveChatProfile(selectedProfile);
                      }}
                      disabled={status === 'PENDING' || status === 'REJECTED'}
                      className={`w-full py-4 rounded-xl text-xs font-black uppercase tracking-widest transition-all border flex items-center justify-center gap-2
                        ${status === 'PENDING' ? 'bg-temple-100 text-temple-500 border-temple-200 cursor-not-allowed'
                        : isConnected ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-cta hover:bg-cta-hover text-white border-transparent shadow-md hover:shadow-xl hover:-translate-y-0.5'}`}
                    >
                      {status === 'PENDING' ? <Clock size={16}/> : isConnected ? <MessageCircle size={16}/> : <UserPlus size={16}/>}
                      {status === 'PENDING' ? t('surfaces.vivahDesk.requestPending') : isConnected ? (iAmGuardian ? t(`${VU}.guardianChatNote`) : t('surfaces.vivahDesk.sendMessage')) : t('surfaces.vivahDesk.connect')}
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>, document.body
      )}

      {/* FRAGMENT CONNECT SHEET — an interest is sent attached to a
          specific fragment of the receiver's profile, with a line
          about it. No bare "hi" (upgrade item 8). Portal law. */}
      {connectTarget && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-temple-950/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl border border-temple-200 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[calc(100dvh-1rem)] sm:max-h-[90vh]">
            <div className="p-6 border-b border-temple-100 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-black text-temple-900">{t(`${VU}.connectSheetTitle`)}</h3>
                <p className="text-xs font-medium text-temple-500 mt-1 leading-relaxed">{t(`${VU}.connectSheetBody`)}</p>
              </div>
              <button onClick={() => setConnectTarget(null)} className="p-2 rounded-full hover:bg-temple-100 text-temple-700 min-w-[44px] min-h-[44px] flex items-center justify-center" aria-label={t('surfaces.vivahDesk.closeLabel')}>
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-3 overflow-y-auto">
              {profileFragments(connectTarget as VivahProfileLike).map(f => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setConnectFragment(f.key)}
                  className={`w-full text-left rounded-2xl border px-4 py-3 transition-colors ${connectFragment === f.key ? 'bg-amber-50 border-amber-400' : 'bg-white border-temple-200 hover:border-amber-300'}`}
                >
                  <p className="text-[10px] font-black uppercase tracking-wide text-amber-700">{t(`${VU}.fragment_${f.key}`)}</p>
                  <p className="text-sm font-bold text-temple-800 mt-0.5">“{f.text}”</p>
                </button>
              ))}
              <textarea
                value={connectNote}
                onChange={(e) => setConnectNote(e.target.value)}
                placeholder={t(`${VU}.connectNotePlaceholder`)}
                rows={3}
                className="w-full p-4 bg-temple-50 border border-temple-200 rounded-xl text-sm font-bold outline-none focus:border-temple-500"
              />
              <button
                type="button"
                onClick={async () => {
                  const frag = profileFragments(connectTarget as VivahProfileLike).find(f => f.key === connectFragment);
                  if (!frag || connectNote.trim().length < 4) return showToast(t(`${VU}.connectNoteRequired`), 'error');
                  const target = connectTarget;
                  setConnectTarget(null);
                  await handleConnect(target.uid, { key: frag.key, text: frag.text, note: connectNote.trim() });
                }}
                className="w-full py-4 bg-cta hover:bg-cta-hover text-white rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2"
              >
                <Send size={15} /> {t(`${VU}.connectSheetSend`)}
              </button>
            </div>
          </div>
        </div>, document.body
      )}

      {/* CHAT OVERLAY */}
      {activeChatProfile && createPortal(
        <div className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-temple-950/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-2xl h-full max-h-[calc(100dvh-1rem)] sm:max-h-[85vh] bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl flex flex-col">
            <DirectMessageChat 
              recipientId={activeChatProfile.uid}
              recipientName={activeChatProfile.name}
              recipientPhone={activeChatProfile.phone || '919876543210'}
              contextType="VIVAH"
              onClose={() => setActiveChatProfile(null)}
            />
          </div>
        </div>, document.body
      )}
    </div>
  );
}

