import React, { useEffect, useRef, useState } from 'react';
import { formatMoney } from '../lib/money';
import { useSolo } from './SoloContext';
import { isPhoneClaimConflict } from '../lib/phoneRegistry';
import { linkedWays } from '../lib/accountLinking';
import { useSoloStore } from './soloStore';
import { Card, T, Btn, Field, inputCls, useLocaleText } from './ui';
import { useAuthWorkspace } from '../context/AuthWorkspaceContext';
import { useMembership } from '../context/MembershipContext';
import { useToast } from '../context/ToastContext';
import { VerificationBadge } from '../components/common/VerificationBadge';
import { useMyPurohitIdentity } from '../components/purohit/useMyPurohitIdentity';
import { useMyJyotishIdentity } from '../jyotish/useMyJyotishIdentity';
import { useNavigate } from 'react-router-dom';
import { MySamskaras } from './MySamskaras';
import { SafetyList } from '../social/SafetyList';
import { SafetySection } from './SafetySection';
import { APP_VERSION, APP_BUILD_SHA } from '../lib/appVersion';
import { ProfileOrgHub } from './ProfileOrgHub';
import { ProfileCompletenessCard, profileFieldElementId } from './ProfileCompletenessCard';
import { NotificationSettings } from '../notifications/NotificationSettings';
import { useNotificationOrgs } from '../notifications/useNotificationOrgs';
import { DEFAULT_PREFS, mergePrefs, type NotificationPrefs } from '../notifications/preferences';
import { readPrefsDoc, writePrefsDoc } from '../notifications/delivery';
import { useSacredSound } from '../lib/sacredAudio';
import { GUIDES, useGuide, TourPill, TourLink, CoachMark, WhatsThis } from '../components/guide';
import { TirthaDiarySheet, computeStats, syncTirtha } from '../tirtha';
import { VdaAliasSection } from './VdaAliasSection';
import { LanguageRegionSettings } from './LanguageRegionSettings';
import { SandhyaSettings } from '../components/common/SandhyaSettings';
import { PrivacyNoticeBody } from '../components/account/PrivacyNotice';
import { AiVoiceSettings } from '../ai/voice/components/AiVoiceSettings';
import { ASSISTANT_OPEN_EVENT } from '../ai/components/AskButton';
import { useNativeLanguage } from '../components/language/nativeBridge';
import { SUPPORTED_LANGUAGES } from '../i18n/translations';
import { LanguagePickerSheet } from '../components/language/LanguagePickerSheet';
import { getWallet, fmtWallet, type WalletCurrency } from '../lib/wallet';
import { openPlanUpgrade } from '../billing/PlanUpgradeFlow';

/* ProfileTab — the Sanatani ID card.
 * =====================================================================
 * SAN-XXXXXX display (tap to copy; LONG-PRESS copies the spoken VDA
 * alias instead), 4-group account structure (design 2026-10-18):
 *   🪔 Who I am · 📿 My details · 🗣️ How we speak with you ·
 *   🪔 Giving & system.
 * Gotra stays private — it is never rendered in any public context.
 */

/** Small-caps group header — the 4 account groups. */
const GroupHeader: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h2
    className="text-[12px] font-bold text-stone-400 mt-7 mb-1 px-1 tracking-[0.14em]"
    style={{ fontVariant: 'small-caps' }}
  >
    {children}
  </h2>
);

export const ProfileTab: React.FC = () => {
  // Deep links: the assistant's voice_upgrade intent (#ai-voice) and the
  // VDA "claim your spoken ID" nudge (#vda-alias) scroll their cards into
  // view once the tab paints.
  useEffect(() => {
    if (typeof window !== 'undefined' && (window.location.hash === '#ai-voice' || window.location.hash === '#vda-alias')) {
      const id = window.location.hash.slice(1);
      const t = setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 350);
      return () => clearTimeout(t);
    }
    return undefined;
  }, []);
  const { profile, updateProfile } = useSolo();
  const { state: soloState, exportJSON, importJSON } = useSoloStore();
  const { logout, enterPurohitSession, enterJyotishSession, switchWorkspace, exitSoloSession, workspaces, activeWorkspace, firebaseUser } = useAuthWorkspace();
  const { myMemberships, orgMembers, orgJoinRequests } = useMembership();
  const { identity: purohitIdentity } = useMyPurohitIdentity();
  const { identity: jyotishIdentity } = useMyJyotishIdentity();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { tr } = useLocaleText();
  const { muted: bellMuted, setMuted: setBellMuted, playBell } = useSacredSound();
  const { currentLang, changeLanguage, markLanguageChosen } = useNativeLanguage();
  const [langOpen, setLangOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [tirthaOpen, setTirthaOpen] = useState(false);
  const [tirthaStats, setTirthaStats] = useState({ visitCount: 0, templeCount: 0, yatraCount: 0 });
  const curLangNative = SUPPORTED_LANGUAGES.find((l) => l.code === currentLang)?.nativeName || currentLang;
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  // Quick Guide: the Sanatani identity explainer — invitational only.
  const profileGuide = useGuide('profile', (firebaseUser as { uid?: string } | null)?.uid || 'anon');

  // 🪔 Dana & wallet glance — lifetime dana (device-local ledger) + Seva
  // Wallet balance. Read-only glances; the tabs own the detail.
  const danaTotal = soloState.giving.reduce((s, g) => s + g.amount, 0);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [walletCurrency, setWalletCurrency] = useState<WalletCurrency>('INR');
  useEffect(() => {
    let live = true;
    getWallet()
      .then((w) => {
        if (!live) return;
        setWalletBalance(w.balance);
        setWalletCurrency(w.currency);
      })
      .catch(() => {
        /* offline — the card simply shows the dana line */
      });
    return () => { live = false; };
  }, []);

  // Profile photo — device-local by design (the solo profile itself is
  // device-local until synced). Downscaled to 256px so it stays tiny in
  // storage. Keyed by uid so shared devices never leak photos across users.
  const photoKey = `sb_profile_photo_${profile?.uid || 'anon'}`;
  const [photo, setPhoto] = useState<string | null>(() => {
    try { return window.localStorage.getItem(photoKey); } catch { return null; }
  });
  const googlePhoto = ((firebaseUser as { photoURL?: string | null } | null)?.photoURL as string) || undefined;
  const avatarSrc = photo || googlePhoto;
  // Account Integrity P3 — the ways this account signs in, read from
  // the Auth user's provider list. Real sessions only (anonymous demo
  // sessions have no ways); read-only — no unlink in Phase 3.
  const signInWays =
    firebaseUser && !firebaseUser.isAnonymous ? linkedWays(firebaseUser) : [];
  const monogram = (profile?.displayName || '?').trim().charAt(0).toUpperCase();

  const onPhotoPicked = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast(tr('solo.profile.photoType', 'Please choose an image file', 'ছবির ফাইল বেছে নিন', 'छवि फ़ाइल चुनें'), 'error');
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const MAX = 256;
        const scale = Math.min(1, MAX / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d')?.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        window.localStorage.setItem(photoKey, dataUrl);
        setPhoto(dataUrl);
        showToast(tr('solo.profile.photoSaved', 'Photo updated 🙏', 'ছবি আপডেট হয়েছে 🙏', 'फ़ोटो अपडेट हुई 🙏'), 'success');
      } catch {
        showToast(tr('solo.profile.photoFail', 'Could not save photo', 'ছবি সংরক্ষণ করা যায়নি', 'फ़ोटो सहेजी नहीं गई'), 'error');
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast(tr('solo.profile.photoFail', 'Could not save photo', 'ছবি সংরক্ষণ করা যায়নি', 'फ़ोटो सहेजी नहीं गई'), 'error');
    };
    img.src = url;
  };

  const removePhoto = () => {
    try { window.localStorage.removeItem(photoKey); } catch { /* ignore */ }
    setPhoto(null);
  };

  const scrollToPhoto = () => {
    document.getElementById('profile-photo')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // Notification preferences (spec §3) — quiet hours, digest, per-topic
  // toggles. Loads lazily; the engine already honours every value via
  // decideRouting. Failures fall back to calm defaults (offline-safe).
  const prefsUid = profile?.uid || '';
  const tirthaUid = (firebaseUser as { uid?: string } | null)?.uid || '';
  useEffect(() => {
    if (!tirthaUid) return;
    void syncTirtha(tirthaUid).then(() => setTirthaStats(computeStats(tirthaUid)));
  }, [tirthaUid]);
  const [notifOpen, setNotifOpen] = useState(false);
  // NOTIFICATION WAVE 2: per-org modes tune memberships ∪ follows.
  const notifOrgs = useNotificationOrgs(firebaseUser?.uid);
  const [prefs, setPrefs] = useState<NotificationPrefs>(() => ({
    ...DEFAULT_PREFS,
    quietHours: { ...DEFAULT_PREFS.quietHours },
  }));
  const openNotifSettings = async () => {
    if (prefsUid) {
      try {
        const stored = await readPrefsDoc(prefsUid);
        setPrefs(mergePrefs(stored as Partial<NotificationPrefs> | undefined));
      } catch {
        /* offline — keep defaults */
      }
    }
    setNotifOpen(true);
  };
  const onPrefsChange = (next: NotificationPrefs) => {
    setPrefs(next);
    if (prefsUid) {
      writePrefsDoc(prefsUid, next as unknown as Record<string, unknown>).catch(() => {
        /* offline — the engine reads the stored doc when it can */
      });
    }
  };

  const [form, setForm] = useState({
    displayName: profile?.displayName || '',
    phone: profile?.phone || '',
    city: profile?.city || '',
    gotra: profile?.gotra || '',
    homeRegion: profile?.homeRegion || '',
  });
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        displayName: form.displayName.trim(),
        phone: form.phone.trim() || undefined,
        city: form.city.trim() || undefined,
        gotra: form.gotra.trim() || undefined,
        homeRegion: form.homeRegion.trim() || undefined,
      });
      showToast(tr('solo.profile.saved', 'Profile saved', 'প্রোফাইল সংরক্ষিত', 'परिचय सहेजा गया'), 'success');
    } catch (err) {
      // Phase 2: the number belongs to another account — updateProfile
      // refused the whole save before writing anything.
      if (isPhoneClaimConflict(err)) {
        showToast(
          tr(
            'surfaces.phoneRegistry.conflict',
            'This phone number is already linked to another Sanatani account, so it was not saved. If your family shares this number, the platform owner can free it for you.',
            'এই ফোন নম্বরটি ইতিমধ্যে অন্য একটি সনাতনী অ্যাকাউন্টের সঙ্গে যুক্ত আছে, তাই এটি সংরক্ষণ করা হয়নি। আপনার পরিবার যদি এই নম্বরটি ভাগ করে ব্যবহার করে, প্ল্যাটফর্মের মালিক এটি আপনার জন্য মুক্ত করে দিতে পারেন।',
            'यह फोन नंबर पहले से किसी अन्य सनातनी खाते से जुड़ा है, इसलिए यह सहेजा नहीं गया। यदि आपका परिवार यह नंबर साझा करता है, तो प्लेटफ़ॉर्म स्वामी इसे आपके लिए मुक्त कर सकते हैं।'
          ),
          'error'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(profile?.id || '');
      showToast(tr('solo.profile.copied', 'Sanatani ID copied', 'আইডি কপি হয়েছে', 'आईडी कॉपी हुई'), 'success');
    } catch {
      showToast(profile?.id || '', 'info');
    }
  };

  // Long-press the SAN number → copies the spoken VDA alias instead
  // (tap still copies the SAN-XXXXXX). The alias is the human word.
  const pressTimer = useRef<number | null>(null);
  const longFired = useRef(false);
  const copyAlias = async (): Promise<boolean> => {
    const alias = profile?.vdaAlias;
    if (!alias) return false;
    try {
      await navigator.clipboard.writeText(alias);
      showToast(tr('solo.profile.aliasCopied', 'Spoken ID copied — say it at any temple counter 🙏', 'কথ্য আইডি কপি হয়েছে 🙏', 'कथ्य आईडी कॉपी हुई 🙏'), 'success');
      return true;
    } catch {
      return false;
    }
  };
  const clearPress = () => {
    if (pressTimer.current) {
      clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };

  const doBackup = () => {
    const blob = new Blob([exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sanatani-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const doRestore = (file: File) => {
    const r = new FileReader();
    r.onload = () => {
      const ok = importJSON(String(r.result || ''));
      showToast(
        ok
          ? tr('solo.profile.restored', 'Backup restored', 'ব্যাকআপ ফিরিয়ে আনা হয়েছে', 'बैकअप पुनर्स्थापित')
          : tr('solo.profile.badfile', 'Invalid backup file', 'অবৈধ ফাইল', 'अमान्य फ़ाइल'),
        ok ? 'success' : 'error'
      );
    };
    r.readAsText(file);
  };

  const openPurohitWorkspace = () => {
    if (!purohitIdentity) {
      showToast(
        tr('solo.profile.noPurohit', 'No purohit identity attached yet — use “Become a Purohit” in My Space.', 'এখনও পুরোহিত পরিচয় সংযুক্ত হয়নি — “পুরোহিত হোন” ব্যবহার করুন।', 'अभी पुरोहित पहचान जुड़ी नहीं — “पुरोहित बनें” उपयोग करें।'),
        'info'
      );
      return;
    }
    enterPurohitSession(purohitIdentity as any);
    showToast(tr('solo.profile.switchedPurohit', `Switched to Purohit Workspace (${purohitIdentity.id})`, `পুরোহিত ওয়ার্কস্পেসে স্যুইচ করা হয়েছে (${purohitIdentity.id})`, `पुरोहित कार्यक्षेत्र में स्विच किया गया (${purohitIdentity.id})`), 'success');
  };

  // Phase 2: open an organisation — the same flow as the Orgs tab's
  // Open button (exitSoloSession + switchWorkspace), so behaviour is
  // identical everywhere.
  const [openingOrg, setOpeningOrg] = useState<string | null>(null);
  const openOrg = async (wsId: string, wsName: string) => {
    setOpeningOrg(wsId);
    try {
      const ok = await switchWorkspace(wsId);
      if (ok) {
        exitSoloSession();
        showToast(`🙏 ${wsName}`, 'success');
      } else {
        showToast(tr('solo.profile.openOrgFailed', 'Could not open this organisation right now.', 'এই মুহূর্তে এই প্রতিষ্ঠান খোলা যাচ্ছে না।', 'इस समय यह संगठन नहीं खोला जा सका।'), 'error');
      }
    } finally {
      setOpeningOrg(null);
    }
  };

  const openJyotishWorkspace = () => {
    if (!jyotishIdentity) {
      showToast(
        tr('solo.profile.noJyotish', 'No jyotishi identity attached yet — use “Become a Jyotishi” in My Space.', 'এখনও জ্যোতিষী পরিচয় সংযুক্ত হয়নি।', 'अभी ज्योतिषी पहचान जुड़ी नहीं।'),
        'info'
      );
      return;
    }
    enterJyotishSession(jyotishIdentity as any);
    showToast(tr('solo.profile.switchedJyotish', `Switched to Jyotishi Workspace (${jyotishIdentity.id})`, `জ্যোতিষী ওয়ার্কস্পেসে স্যুইচ করা হয়েছে (${jyotishIdentity.id})`, `ज्योतिषी कार्यक्षेत्र में स्विच किया गया (${jyotishIdentity.id})`), 'success');
  };

  const openAssistant = () => {
    window.dispatchEvent(new CustomEvent(ASSISTANT_OPEN_EVENT));
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end -mb-2 pr-2 pt-1">
        <TourLink guide={GUIDES.profile} onRestart={profileGuide.restart} />
      </div>

      {/* ═══════════ 🪔 Who I am ═══════════ */}
      <GroupHeader>
        <T k="solo.labels.whoIAm" />
      </GroupHeader>

      {/* ID card — spec §2 hierarchy starts with the photo.
          Photo taps → scrolls to the upload in Personal details.
          SAN number: tap copies the ID; LONG-PRESS copies the spoken alias. */}
      <div className="rounded-3xl bg-gradient-to-br from-temple-950 via-stone-900 to-amber-950 text-amber-50 p-6" data-guide-anchor="profile-id">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={scrollToPhoto}
            aria-label={tr('solo.profile.photoJump', 'Go to profile photo settings', 'প্রোফাইল ছবির সেটিংসে যান', 'प्रोफ़ाइल फ़ोटो सेटिंग पर जाएँ')}
            className="shrink-0 rounded-full focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-300/70"
          >
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={profile?.displayName || 'Profile photo'}
                className="w-[84px] h-[84px] rounded-full object-cover border-4 border-amber-400/40 shadow-lg"
              />
            ) : (
              <div
                className="w-[84px] h-[84px] rounded-full bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-3xl font-black text-white shadow-lg"
                aria-hidden
              >
                {monogram}
              </div>
            )}
          </button>
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-widest text-amber-400/80">
              ॥ <T k="solo.labels.universalSanataniId" /> ॥
            </div>
            <button
              onClick={() => { if (longFired.current) { longFired.current = false; return; } copyId(); }}
              onTouchStart={() => {
                longFired.current = false;
                clearPress();
                pressTimer.current = window.setTimeout(async () => {
                  longFired.current = true;
                  const ok = await copyAlias();
                  if (!ok) copyId();
                }, 600);
              }}
              onTouchEnd={clearPress}
              onTouchMove={clearPress}
              onContextMenu={(e) => { e.preventDefault(); copyAlias().then((ok) => { if (!ok) copyId(); }); }}
              className="font-mono text-2xl sm:text-3xl font-black text-amber-300 mt-1 hover:text-amber-200 select-none"
              title={tr('solo.profile.tapCopy', 'Tap to copy · long-press for spoken ID', 'কপি করতে চাপুন · কথ্য আইডির জন্য চেপে ধরুন', 'कॉपी हेतु दबाएँ · कथ्य आईडी हेतु दबाए रखें')}
            >
              {profile?.id || 'SAN-…'}
            </button>
          </div>
        </div>
        <div className="text-lg font-bold mt-3">{profile?.displayName}</div>
        <div className="mt-2 flex items-center gap-2">
          <VerificationBadge tier={profile?.verificationTier === 'VERIFIED' ? 'PLATFORM_VERIFIED' : 'REGISTERED'} />
          {!profile?.synced && (
            <span className="text-[10px] font-bold text-amber-200/70 border border-amber-200/30 rounded-full px-2 py-0.5">
              <T k="solo.labels.savedOnThisDevice" />
            </span>
          )}
        </div>
      </div>

      {/* Your spoken ID — VDA-style alias on top of the canonical SAN-XXXXXX.
          Deep-link target for the "claim your spoken ID" nudge (#vda-alias). */}
      <div id="vda-alias" style={{ scrollMarginTop: 96 }}>
        <VdaAliasSection />
      </div>

      {/* My roles & workspaces — merged: one row per role, no duplication. */}
      <div data-guide-anchor="profile-identities">
      <Card>
        <h3 className="font-extrabold text-stone-900 mb-3">
          <T k="solo.labels.myRolesWorkspaces" />
        </h3>
        <ul className="space-y-2 text-sm">
          <li className="flex items-center justify-between rounded-xl bg-stone-50 border border-stone-100 px-3 py-2 min-h-[56px]">
            <span className="font-bold text-stone-700">🪔 <T k="solo.labels.sanatani" /></span>
            <span className="font-mono text-xs text-emerald-700 font-bold">{profile?.id}</span>
          </li>
          <li className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 border border-stone-100 px-3 py-2 min-h-[56px]">
            <span className="font-bold text-stone-700 min-w-0">
              🕉️ <T k="solo.labels.purohit" />
              {!purohitIdentity && (
                <span className="block text-[11px] font-medium text-stone-400">
                  <T k="solo.labels.notAttachedYet" />
                </span>
              )}
            </span>
            {purohitIdentity ? (
              <Btn variant="ghost" onClick={openPurohitWorkspace}>
                <T k="solo.labels.open" />
              </Btn>
            ) : (
              <span className="font-mono text-xs font-bold text-stone-400">
                {profile?.roles?.purohitId || <T k="solo.labels.notAttached" />}
              </span>
            )}
          </li>
          <li className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 border border-stone-100 px-3 py-2 min-h-[56px]">
            <span className="font-bold text-stone-700 min-w-0">
              🔮 <T k="solo.labels.jyotishi" />
              {!jyotishIdentity && (
                <span className="block text-[11px] font-medium text-stone-400">
                  <T k="solo.labels.notAttachedYet" />
                </span>
              )}
            </span>
            {jyotishIdentity ? (
              <Btn variant="ghost" onClick={openJyotishWorkspace}>
                <T k="solo.labels.open" />
              </Btn>
            ) : (
              <span className="font-mono text-xs font-bold text-stone-400">
                {profile?.roles?.jyotishId || <T k="solo.labels.notAttached" />}
              </span>
            )}
          </li>
          <li className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 border border-stone-100 px-3 py-2 min-h-[56px]">
            <span className="font-bold text-stone-700 min-w-0">
              🏛️ <T k="solo.labels.organisationView" />
            </span>
            <Btn variant="ghost" onClick={() => navigate('/app/orgs')}>
              <T k="solo.labels.myOrganisations2" />
            </Btn>
          </li>
        </ul>
        <p className="text-[11px] text-stone-400 mt-2">
          <T k="solo.labels.oneAccountManyRolesYour" />
        </p>
      </Card>
      </div>

      {/* My Organisations hub — role badge per org from the real membership
          edge; status line uses only real data (never invented). */}
      <ProfileOrgHub
        memberships={myMemberships}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspace?.id}
        orgMembersCount={orgMembers.length}
        pendingRequestsCount={orgJoinRequests.length}
        openingOrgId={openingOrg}
        onOpen={openOrg}
        onJoin={() => navigate('/app/orgs/join')}
      />

      {/* ═══════════ 📿 My details ═══════════ */}
      <GroupHeader>
        <T k="solo.labels.myDetails" />
      </GroupHeader>

      {/* Account Integrity P1 — the essential-fields completeness card.
          Self-gating (real sessions only) and self-retiring (hidden at
          N of N); its chips scroll to the very form below / open the
          Family Circle sheet in the Safety section. */}
      <ProfileCompletenessCard />

      {/* Account Integrity P3 — the ways this account signs in
          (read-only). After a link, both ways list here. */}
      {signInWays.length > 0 && (
        <Card>
          <h3 className="font-extrabold text-stone-900 mb-2">
            <T k="surfaces.accountLinking.waysTitle" />
          </h3>
          <div className="flex flex-wrap gap-2">
            {signInWays.map((providerId) => (
              <span
                key={providerId}
                className="inline-flex items-center rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-bold text-stone-700"
              >
                {providerId === 'google.com' ? (
                  <T k="surfaces.accountLinking.wayGoogle" />
                ) : providerId === 'password' ? (
                  <T k="surfaces.accountLinking.wayPassword" />
                ) : (
                  providerId
                )}
              </span>
            ))}
          </div>
        </Card>
      )}

      {/* Edit details */}
      <Card>
        <h3 className="font-extrabold text-stone-900 mb-3">
          <T k="solo.labels.personalDetails" />
        </h3>
        <form onSubmit={save} className="grid sm:grid-cols-2 gap-3">
          {/* Profile photo — device-local upload */}
          <div id="profile-photo" className="sm:col-span-2 flex items-center gap-4 rounded-2xl bg-stone-50 border border-stone-100 p-3" style={{ scrollMarginTop: 96 }}>
            {avatarSrc ? (
              <img src={avatarSrc} alt="" className="w-16 h-16 rounded-full object-cover border-2 border-amber-200 shrink-0" />
            ) : (
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-2xl font-black text-white shrink-0" aria-hidden>
                {monogram}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-stone-800">
                <T k="solo.labels.profilePhoto" />
              </p>
              <p className="text-[11px] text-stone-500">
                <T k="solo.labels.onlyYouSeeItStored" />
              </p>
              <div className="flex gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => photoRef.current?.click()}
                  className="min-h-[44px] px-4 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-black"
                >
                  <T k="solo.labels.uploadPhoto" />
                </button>
                {photo && (
                  <button
                    type="button"
                    onClick={removePhoto}
                    className="min-h-[44px] px-4 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-600 text-xs font-bold"
                  >
                    <T k="solo.labels.remove" />
                  </button>
                )}
              </div>
              <input
                ref={photoRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => { onPhotoPicked(e.target.files?.[0]); e.target.value = ''; }}
              />
            </div>
          </div>
          <Field label={<T k="solo.labels.name" />}>
            <input id={profileFieldElementId('displayName')} className={inputCls} value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} />
          </Field>
          <Field label={<T k="solo.labels.phone" />}>
            <input id={profileFieldElementId('phone')} className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label={<T k="solo.labels.city" />}>
            <input className={inputCls} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </Field>
          <Field label={<T k="solo.labels.homeRegion" />}>
            <input className={inputCls} value={form.homeRegion} onChange={(e) => setForm({ ...form, homeRegion: e.target.value })} />
          </Field>
          <Field label={<><WhatsThis compact term="gotra" label={tr('solo.profile.gotra', 'Gotra', 'গোত্র', 'गोत्र')} /> <span className="text-stone-400 font-normal"><T k="solo.labels.private" /></span></>}>
            <input id={profileFieldElementId('gotra')} className={inputCls} value={form.gotra} onChange={(e) => setForm({ ...form, gotra: e.target.value })} />
          </Field>
          {/* Language — the proper picker (own-script list), not free text. */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-stone-600">
              <T k="solo.labels.language" />
            </span>
            <button
              type="button"
              onClick={() => setLangOpen(true)}
              className={`${inputCls} !flex !items-center !justify-between !text-left min-h-[44px]`}
            >
              <span className="text-stone-900 font-semibold">{curLangNative}</span>
              <span className="text-stone-400" aria-hidden>→</span>
            </button>
          </div>
          <div className="sm:col-span-2">
            <Btn type="submit" disabled={saving}>
              {saving ? <T k="solo.labels.saving" /> : <T k="solo.labels.saveDetails" />}
            </Btn>
          </div>
        </form>
      </Card>
      <LanguagePickerSheet
        open={langOpen}
        currentLang={currentLang}
        chromeLang={currentLang}
        onSelect={(l) => { changeLanguage(l); markLanguageChosen(); setLangOpen(false); }}
        onClose={() => setLangOpen(false)}
      />

      {/* My Samskaras — tithi anniversaries */}
      <MySamskaras />

      {/* ═══════════ 🗣️ How we speak with you ═══════════ */}
      <GroupHeader>
        <T k="solo.labels.howWeSpeakWithYou" />
      </GroupHeader>

      {/* Language & region — the devotee's words, their choice, never overridden */}
      <LanguageRegionSettings />

      {/* VIBE B3 — Sandhya Mode: the dusk theme, the devotee's own
          choice (Off / On / Automatic at dusk), never forced. */}
      <SandhyaSettings />

      {/* Blueprint D — the privacy notice, always reachable from
          Profile (the one-time gate is only the introduction). */}
      <Card>
        <button
          type="button"
          onClick={() => setPrivacyOpen((v) => !v)}
          className="w-full flex items-center gap-3 text-left min-h-[64px] px-1"
          aria-expanded={privacyOpen}
        >
          <span className="text-2xl shrink-0" aria-hidden>🛡️</span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-extrabold text-stone-900">
              <T k="solo.labels.yourPrivacyInPlainWords" />
            </span>
            <span className="block text-xs text-stone-500">
              <T k="solo.labels.whatTheAppKeepsWhere" />
            </span>
          </span>
          <span className="text-stone-400 shrink-0" aria-hidden>{privacyOpen ? '▾' : '▸'}</span>
        </button>
        {privacyOpen && (
          <div className="pt-2 pb-1">
            <PrivacyNoticeBody />
          </div>
        )}
      </Card>

      {/* Assistant — the on-device AI voice, permanent home.
          The one-time nudge points here ("Profile → 🗣️ How we speak with
          you"), so a devotee who dismissed it can always come back. */}
      <div id="ai-voice" style={{ scrollMarginTop: 96 }}>
        <AiVoiceSettings hideWhenUnsupported />
      </div>

      {/* 🙏 Ask — the assistant's named door on the account page. */}
      <Card>
        <button
          type="button"
          onClick={openAssistant}
          className="w-full flex items-center gap-3 text-left min-h-[64px] px-1"
        >
          <span className="text-2xl shrink-0" aria-hidden>🙏</span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-extrabold text-stone-900">
              <T k="solo.labels.askYourAssistant" />
            </span>
            <span className="block text-[11px] text-stone-500 mt-0.5">
              <T k="solo.labels.questionsAboutTheAppTithi" />
            </span>
          </span>
          <span className="text-amber-700 text-xl shrink-0" aria-hidden>→</span>
        </button>
      </Card>

      {/* ═══════════ 🪔 Giving & system ═══════════ */}
      <GroupHeader>
        <T k="solo.labels.givingSystem" />
      </GroupHeader>

      {/* 🪔 Dana & wallet — the account page's money glance. Read-only;
          the Giving and Wallet tabs own their detail. */}
      <Card>
        <h3 className="font-extrabold text-stone-900 mb-2">
          <T k="solo.labels.danaWallet" />
        </h3>
        <button
          type="button"
          onClick={() => navigate('/app/home/giving')}
          className="w-full flex items-center justify-between gap-3 rounded-xl bg-amber-50/60 border border-amber-100 px-3 py-2.5 min-h-[56px] text-left hover:bg-amber-50 transition-colors"
        >
          <span className="min-w-0">
            <span className="block text-[11px] font-bold text-stone-500 uppercase tracking-widest">
              <T k="solo.labels.lifetimeDana" />
            </span>
            <span className="block text-lg font-extrabold text-stone-900">{formatMoney(danaTotal)}</span>
          </span>
          <span className="text-amber-700 text-xl shrink-0" aria-hidden>→</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/app/home/wallet')}
          className="mt-2 w-full flex items-center justify-between gap-3 rounded-xl bg-stone-50 border border-stone-100 px-3 py-2.5 min-h-[56px] text-left hover:bg-stone-100/70 transition-colors"
        >
          <span className="min-w-0">
            <span className="block text-[11px] font-bold text-stone-500 uppercase tracking-widest">
              <T k="solo.labels.sevaWallet" />
            </span>
            <span className="block text-lg font-extrabold text-stone-900">
              {walletBalance === null ? '…' : fmtWallet(walletBalance, walletCurrency)}
            </span>
          </span>
          <span className="text-stone-400 text-xl shrink-0" aria-hidden>→</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/app/home/giving')}
          className="mt-1 w-full text-left text-xs font-bold text-amber-700 hover:underline min-h-[44px] px-1"
        >
          <T k="solo.labels.givingHistory" />
        </button>
      </Card>

      {/* 🌱 Grow with Sanatani Bandhan — the plan-upgrade door for Solo users.
          Discoverability audit #3: every openPlanUpgrade() CTA lived in the
          org shell, so a solo devotee had no path to buy a plan. The flow is
          event-driven — PlanUpgradeHost is mounted globally (App shell via
          NotificationWiring) — and it files a personal claim
          (workspaceId falls back to 'personal' for solo accounts). */}
      <Card className="!p-0 overflow-hidden !border-amber-200">
        <button
          type="button"
          onClick={() => openPlanUpgrade()}
          className="w-full flex items-center gap-3 text-left min-h-[72px] px-4 py-3 bg-gradient-to-r from-amber-50 to-orange-50 hover:from-amber-100 hover:to-orange-100 transition-colors"
        >
          <span className="text-2xl shrink-0" aria-hidden>🌱</span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-extrabold text-stone-900">
              <T k="solo.labels.growWithSanataniBandhan" />
            </span>
            <span className="block text-[11px] text-stone-500 mt-0.5">
              <T k="solo.labels.standardPremiumPurohitProMore" />
            </span>
          </span>
          <span className="text-amber-700 text-xl shrink-0" aria-hidden>→</span>
        </button>
      </Card>

      {/* 📖 Margdarshan — the Manual & Help centre's Solo door (J1).
          Reading never needs an account, so the door simply opens the
          centre: in-app it renders the same public mirror every
          visitor reads. Copy resolves through the marg.* dictionary
          keys; the inline Lang3 is safeTranslate's fallback, per this
          file's pattern. */}
      <Card className="!p-0 overflow-hidden !border-amber-200">
        <button
          type="button"
          onClick={() => navigate('/margdarshan')}
          className="w-full flex items-center gap-3 text-left min-h-[72px] px-4 py-3 bg-gradient-to-r from-amber-50 to-orange-50 hover:from-amber-100 hover:to-orange-100 transition-colors"
        >
          <span className="text-2xl shrink-0" aria-hidden>📖</span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-extrabold text-stone-900">
              {tr('marg.profileRowTitle', 'Margdarshan — Manual & Help', 'মার্গদর্শন — ম্যানুয়াল ও সাহায্য', 'मार्गदर्शन — मैनुअल और सहायता')}
            </span>
            <span className="block text-[11px] text-stone-500 mt-0.5">
              {tr('marg.profileRowDesc', 'Guides for your personal Sanatani life, and every feature explained.', 'আপনার ব্যক্তিগত সনাতনী জীবনের গাইড, আর প্রতিটি বৈশিষ্ট্যের ব্যাখ্যা।', 'आपके व्यक्तिगत सनातनी जीवन की मार्गदर्शिकाएँ, और प्रत्येक सुविधा की व्याख्या।')}
            </span>
          </span>
          <span className="text-amber-700 text-xl shrink-0" aria-hidden>→</span>
        </button>
      </Card>

      {/* 🪔 My Tirtha Diary — personal pilgrimage journal. Private: only this devotee. */}
      <Card>
        <button
          type="button"
          onClick={() => setTirthaOpen(true)}
          className="w-full flex items-center justify-between gap-3 text-left min-h-[60px] px-1"
        >
          <span className="min-w-0">
            <span className="block text-sm font-extrabold text-stone-900">
              <T k="solo.labels.myTirthaDiary" />
            </span>
            <span className="block text-xs text-stone-500 mt-0.5">
              {tirthaStats.visitCount === 0 ? (
                <T k="solo.labels.yourPersonalPilgrimageJournalOnly" />
              ) : (
                <T
                  en={`${tirthaStats.templeCount} temples · ${tirthaStats.visitCount} visits`}
                  bn={`${tirthaStats.templeCount} মন্দির · ${tirthaStats.visitCount} ভ্রমণ`}
                  hi={`${tirthaStats.templeCount} मंदिर · ${tirthaStats.visitCount} यात्राएँ`}
                />
              )}
            </span>
          </span>
          <span className="text-amber-700 text-xl shrink-0" aria-hidden>→</span>
        </button>
      </Card>

      {/* Notifications — one calm row; the sheet is shared with Suchana's ⚙️. */}
      <Card>
        <button
          type="button"
          onClick={openNotifSettings}
          className="w-full flex items-center justify-between gap-3 text-left min-h-[60px] px-1"
        >
          <span className="min-w-0">
            <span className="block text-sm font-extrabold text-stone-900">
              🔔 <T k="solo.labels.notifications" />
            </span>
            <span className="block text-[11px] text-stone-500 mt-0.5">
              <T k="solo.labels.gentlePingsOnlyWhenYou" />
            </span>
          </span>
          <span className="text-stone-400 text-xl shrink-0" aria-hidden>→</span>
        </button>
      </Card>
      {notifOpen && (
        <NotificationSettings
          prefs={prefs}
          onChange={onPrefsChange}
          onClose={() => setNotifOpen(false)}
          orgs={notifOrgs}
        />
      )}

      {/* Preferences — small comforts, the user's own choice */}
      <Card>
        <h3 className="font-extrabold text-stone-900 mb-3">
          <T k="solo.labels.preferences" />
        </h3>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 border border-stone-100 px-3 py-2.5">
          <div className="min-w-0">
            <div className="text-sm font-bold text-stone-800">
              🔔 <T k="solo.labels.templeBellOnJapaCompletion" />
            </div>
            <p className="text-[11px] text-stone-500 mt-0.5">
              <T k="solo.labels.aSoftBellSoundsWhen" />
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={!bellMuted}
            aria-label={tr('solo.prefs.bell', 'Temple bell on japa completion', 'জপ শেষে মন্দিরের ঘণ্টা', 'जप पूर्णता पर मंदिर घंटी')}
            onClick={() => {
              const next = !bellMuted;
              setBellMuted(next);
              if (!next) playBell();
            }}
            className={`pressable shrink-0 min-w-[56px] min-h-[44px] px-3 rounded-full text-xs font-black transition-colors ${
              bellMuted ? 'bg-stone-200 text-stone-500' : 'bg-amber-500 text-temple-950'
            }`}
          >
            {bellMuted
              ? tr('solo.prefs.off', 'Off', 'বন্ধ', 'बंद')
              : tr('solo.prefs.on', 'On', 'চালু', 'चालू')}
          </button>
        </div>
      </Card>

      {/* Backup / sign out */}
      <Card>
        <h3 className="font-extrabold text-stone-900 mb-3">
          <T k="solo.labels.dataSession" />
        </h3>

      {/* Step 5 (safety): blocked & muted management */}
      {tirthaUid && <SafetyList uid={tirthaUid} />}
        <div className="flex flex-wrap gap-2">
          <Btn variant="ghost" onClick={doBackup}>
            ⬇ <T k="solo.labels.downloadBackup" />
          </Btn>
          <Btn variant="ghost" onClick={() => fileRef.current?.click()}>
            ⬆ <T k="solo.labels.restoreBackup" />
          </Btn>
          <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) doRestore(f); e.target.value = ''; }} />
          <Btn variant="danger" onClick={() => logout()}>
            <T k="solo.labels.signOut" />
          </Btn>
        </div>
        {/* App version — lets support instantly tell if a user is on stale code */}
        <p className="mt-3 text-[11px] text-stone-400 select-all">
          {APP_VERSION}{APP_BUILD_SHA && APP_BUILD_SHA !== 'nogit' ? ` · ${APP_BUILD_SHA}` : ''}
        </p>
      </Card>

      {/* ═══════════ 🛡️ Safety ═══════════ */}
      {/* Family circle (SOS familyNotified phones), consent-first family
          linking, and the devotee's own SOS log — mounted 2026-10-20;
          previously the components existed with zero production mounts.
          The anchor id is the completeness card's scroll fallback for
          its Family Circle chip (the sheet itself opens on the card's
          OPEN_FAMILY_CIRCLE_EVENT). */}
      <div id="profile-safety-section" style={{ scrollMarginTop: 96 }}>
        <SafetySection />
      </div>

      {/* Quick Guide: the Sanatani identity explainer — invitational only. */}
      {profileGuide.pillVisible && (
        <TourPill guide={GUIDES.profile} uid={(firebaseUser as { uid?: string } | null)?.uid || 'anon'} onStart={profileGuide.start} onDismiss={profileGuide.dismissPill} />
      )}
      {profileGuide.tourActive && <CoachMark guide={GUIDES.profile} onFinish={profileGuide.finish} />}
      {tirthaOpen && tirthaUid && (
        <TirthaDiarySheet uid={tirthaUid} onClose={() => { setTirthaOpen(false); setTirthaStats(computeStats(tirthaUid)); }} />
      )}
    </div>
  );
};
