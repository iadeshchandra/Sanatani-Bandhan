import React, { useState } from 'react';
import { 
  Home, UserCircle, Heart, Flame, Sparkles, BookOpen, 
  Shield, Building2, ArrowLeftRight, Radio, 
  QrCode, Receipt, Compass, CheckCircle2, ChevronRight, LogOut, Download
} from 'lucide-react';
import { useAuthWorkspace } from '../../context/AuthWorkspaceContext';
import { useOrgConsoleAccess } from '../../lib/orgConsoleAccess';
import { useLanguage } from '../../context/LanguageContext';
import { PublicLanguageButton } from '../public/PublicLanguageButton';
import { useToast } from '../../context/ToastContext';
import { NotificationBell } from '../../notifications/NotificationBell';
import { Button } from '../common/ui/Button';
import { Tabs } from '../common/ui/Tabs';
import { NotificationCenterUI } from '../../notifications/NotificationCenterUI';
import { actionUnreadCount } from '../../notifications/index';
import { useLiveNotifications } from '../../notifications/useLiveNotifications';
import PersonalSadhanaDesk from '../domain5/PersonalSadhanaDesk';
import SanataniVivahDesk from '../domain4/SanataniVivahDesk';
import { PurohitMarketDesk } from '../domain3/PurohitMarketDesk';
import PurohitPortalUnified from '../domain3/PurohitPortalUnified';
import { AskPurohitjiSection } from '../purohit/AskPurohitji';
import SanataniSocialFeed from './SanataniSocialFeed';
import { MemberPollsSection } from './MemberPolls';
import { MySealedBidsSection } from './MySealedBids';
import { PersonalAccountDesk } from '../account/PersonalAccountDesk';
import DevoteeAccountPortal from '../domain5/DevoteeAccountPortal';
import YatraNetDesk from '../domain7/YatraNetDesk';
import { DevoteePortal } from './DevoteePortal';
import { calculatePanchang, getPanchangTodayLine } from '../../utils/panchang';
import { ModeSwitch } from '../common/ModeSwitch';
import { PillarHeader } from '../common/PillarHeader';
import { GrowSheet } from '../common/GrowSheet';
import { MyOrganisationsStrip } from '../common/QuickLook';

export default function MemberAppShell() {
  const { 
    activeWorkspace, 
    currentUser, 
    currentRole, 
    viewMode, 
    setViewMode, 
    currentDevotee,
    switchRole,
    logout,
    exitDemo,
    firebaseUser,
  } = useAuthWorkspace();
  // RT-09: the return-to-console verdict is the SHARED per-org
  // judgement (lib/orgConsoleAccess) — the same one the portal
  // toggle uses — not a second hand-maintained role list.
  const { canOpenConsole } = useOrgConsoleAccess();
  const { safeTranslate, t } = useLanguage();
  const { showToast } = useToast();
  // Unified notification center — live on notifications/{uid}/items.
  // F3 (Test #3 finding #20): this shell used to read the stream
  // through useNotificationCenter — a SECOND reader of the same
  // collection, with no read window — while the solo shell
  // (NotificationContext) and the org shell both read through
  // useLiveNotifications (newest 80, duplicate-collapsed, counts
  // derived from the displayed list). Two readers, two truths: this
  // bell hand-counted an unread total the other shells' streams did
  // not show. All three shells now derive badge and list from the ONE
  // live reader, so badge == list everywhere by construction.
  const {
    items: centerItems,
    unreadCount: centerUnread,
    criticalCount: centerCriticalCount,
    markRead: centerMarkRead,
    markGroupRead: centerMarkGroupRead,
    markAllRead: centerMarkAllRead,
    clearRead: centerClearRead,
    acknowledge: centerAcknowledge,
  } = useLiveNotifications();
  const [activeTab, setActiveTab] = useState<'HOME' | 'SADHANA' | 'PUROHIT' | 'PORTAL' | 'YATRA_NET' | 'VIVAH' | 'PROFILE'>('HOME');
  const [showNotifications, setShowNotifications] = useState(false);
  // TWO-MODE M1: the Grow sheet is shared by the header ModeSwitch
  // (its no-access state) and this shell's legacy switch doors below.
  const [growOpen, setGrowOpen] = useState(false);

  const panchang = calculatePanchang();

  React.useEffect(() => {
    if (typeof window !== 'undefined' && (window as any).dataLayer) {
      (window as any).dataLayer.push({
        event: 'view_member_tab',
        member_tab: activeTab,
        workspace_id: activeWorkspace?.id
      });
    }
  }, [activeTab, activeWorkspace]);

  // Safe Switch Handler to safely transition back to Organisation View
  // P0-2: If trapped in the demo sandbox, exit it first — "Return to
  // Institution ERP" must land in the real app, never the demo.
  // RT-09: the clearance judgement is lib/orgConsoleAccess — the same
  // per-org evidence the DevoteeAccountPortal toggle uses (the old
  // hand-list here missed CSO/Auditor and carried dead legacy
  // spellings; the verdicts agree for every staff edge).
  const handleSwitchToOrganisation = () => {
    if (!canOpenConsole) {
      // F3 (Test #3 finding #7): these two doors are labelled
      // "Institution ERP" / "Return to Institution ERP" — a staff door.
      // For a member with no staff role in this org they opened the
      // Grow sheet (the sales/onboarding invitation), which answers a
      // question the user never asked. A devotee now gets the honest
      // staff-only explanation — the same words the portal's console
      // lock sheet uses (orgLock* copy) — and no sheet at all. The
      // ModeSwitch's own Grow invitation (a different control, whose
      // no-access state IS the invitation by the M1 design) is
      // untouched, and the GrowSheet stays mounted for it.
      const orgName = activeWorkspace?.name || 'your organisation';
      showToast(
        t('surfaces.devoteePortal.orgLockStaffNote').replaceAll('{org}', orgName),
        'info',
        t('surfaces.devoteePortal.orgLockSheetTitle').replaceAll('{org}', orgName)
      );
      return;
    }
    if (activeWorkspace?.id?.startsWith('DEMO_') && !firebaseUser?.isAnonymous) {
      // A real session previewing a demo: leaving to the console ends
      // the demo (P0-2). Audit Batch 1: in a pure demo session
      // (anonymous) there is no real workspace beneath the demo —
      // exitDemo deleted the demo itself and stranded the visitor on
      // the empty SAFE workspace, ledger and all. There the switch
      // below is a pure view change, like the Personal door.
      exitDemo();
      showToast(`Exited demo — welcome back to ${activeWorkspace?.name || 'your workspace'} 🙏`, 'success', 'Demo exited');
    } else {
      showToast(`Switched back to ${activeWorkspace?.name || 'Organisation'} Console 🙏`, 'success', 'Mode Changed');
    }
    setViewMode('MANAGER');
  };

  const handleNavigateFromAccount = (deskId: string) => {
    if (deskId.includes('PUROHIT') || deskId.includes('pooja')) {
      setActiveTab('PUROHIT');
    } else if (deskId.includes('sadhana')) {
      setActiveTab('SADHANA');
    } else if (deskId.includes('vivah')) {
      setActiveTab('VIVAH');
    } else if (deskId.includes('yatra')) {
      setActiveTab('YATRA_NET');
    } else if (deskId.includes('receipt') || deskId.includes('card') || deskId.includes('donation')) {
      setActiveTab('PORTAL');
    }
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'HOME':
        // POLLS NEXT-LEVEL P2a: the member's Polls home rides at the
        // top of Personal Home — an entry band (with the count of
        // polls awaiting the member's vote) above the feed, opening
        // the full Polls sheet. No new tab: the shell's navigation
        // is untouched, and a poll is at most two taps from Home.
        //
        // FOUR PILLARS (owner decision 2026-11-24; lib/pillars): this
        // home BODY is the Social pillar — the polls band and the
        // community feed under one labelled section. The other
        // pillars live in this shell's persistent chrome by the M1
        // design and are not re-homed here: Personal in the sidebar
        // profile card + PORTAL/PROFILE tabs, Locations in the My
        // Organisations (Quick Look) strip above this body, and
        // Management as that strip's peek → "Open full workspace"
        // doorway plus the header's Grow / ModeSwitch.
        return (
          <div className="h-full flex flex-col overflow-hidden">
            <div className="px-4 pt-3 shrink-0">
              <PillarHeader pillar="social" />
            </div>
            <MemberPollsSection />
            <MySealedBidsSection />
            <div className="flex-1 min-h-0">
              <SanataniSocialFeed />
            </div>
          </div>
        );
      case 'PUROHIT':
        // RULES-FEATURES (F1): Ask Purohitji sits at the head of the
        // Purohit tab, above the portal, in the same scroll container.
        return <div className="h-full overflow-y-auto custom-scrollbar sb-sos-clear"><AskPurohitjiSection /><PurohitPortalUnified hidePortalBottomNav /></div>;
      case 'SADHANA': 
        return <div className="h-full overflow-hidden"><PersonalSadhanaDesk /></div>;
      case 'PORTAL': 
        return <div className="h-full overflow-y-auto custom-scrollbar sb-sos-clear"><DevoteeAccountPortal initialTab="PASS" onNavigateDesk={handleNavigateFromAccount} hideBottomNav /></div>;
      case 'YATRA_NET': 
        return <div className="h-full overflow-y-auto p-2 sm:p-4 custom-scrollbar sb-sos-clear"><YatraNetDesk /></div>;
      case 'VIVAH': 
        return <div className="h-full overflow-hidden"><SanataniVivahDesk /></div>;
      case 'PROFILE': 
        return <div className="h-full overflow-y-auto custom-scrollbar sb-sos-clear"><DevoteeAccountPortal initialTab="PASS" onNavigateDesk={handleNavigateFromAccount} hideBottomNav /></div>;
      default: 
        return <SanataniSocialFeed />;
    }
  };

  const navItems = [
    { id: 'HOME', label: safeTranslate('nav_feed', 'Darshan & Feed', 'দর্শন ও ফিড', 'दर्शन व फीड'), icon: Home, badge: 'Live' },
    { id: 'SADHANA', label: safeTranslate('nav_sadhana', 'Daily Sadhana', 'সাধনা কেন্দ্র', 'दैनिक साधना'), icon: Flame, badge: 'Japa' },
    { id: 'PUROHIT', label: safeTranslate('nav_purohit', 'Purohits & Pujas', 'পুরোহিত ও পূজা', 'पुरोहित व पूजा'), icon: BookOpen, badge: 'Vedic' },
    { id: 'PORTAL', label: safeTranslate('nav_portal', 'Pass & 80G Receipts', 'স্মার্ট পাস ও রশিদ', 'स्मार्ट पास व रसीदें'), icon: Receipt, badge: 'Tax 80G' },
    { id: 'YATRA_NET', label: safeTranslate('nav_mesh', 'YatraNet', 'যাত্রা-নেট', 'यात्रा-नेट'), icon: Radio, badge: undefined },
    { id: 'VIVAH', label: safeTranslate('nav_vivah', 'Sanatani Vivah', 'বিবাহ বন্ধন', 'सनातन विवाह'), icon: Heart, badge: 'Gotra' },
    { id: 'PROFILE', label: safeTranslate('nav_profile', 'My Account & ID', 'আমার প্রোফাইল', 'मेरी प्रोफ़ाइल'), icon: UserCircle, badge: undefined },
  ];

  return (
    <div className="h-screen w-full bg-temple-50 flex flex-col font-sans overflow-hidden">
      {/* 🌟 UNIVERSAL SAFE SWITCH BANNER - Prominently visible on both mobile and desktop */}
      <aside 
        aria-label="Mode Indicator"
        className="bg-temple-950 text-white px-4 sm:px-6 py-2.5 flex items-center justify-between text-xs shrink-0 border-b border-temple-800 z-30"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
          </span>
          <span className="font-bold text-saffron-300 flex items-center gap-1.5 truncate">
            <UserCircle className="w-3.5 h-3.5 text-saffron-400 shrink-0" />
            <span className="truncate">Personal Space</span>
          </span>
          <span className="text-temple-400 hidden md:inline">•</span>
          <span className="text-temple-300 font-medium truncate hidden md:inline">
            {activeWorkspace?.name} ({activeWorkspace?.type})
          </span>
        </div>

        <Button
          id="btn-safe-switch-org"
          variant="secondary"
          tone="dark"
          size="sm"
          onClick={handleSwitchToOrganisation}
          className="shrink-0"
          title="Return to the Institution ERP (staff workspace)"
        >
          <Building2 className="w-3.5 h-3.5 text-saffron-400" />
          <span>Institution ERP</span>
          <ArrowLeftRight className="w-3 h-3 text-saffron-400" />
        </Button>
      </aside>

      {/* Main Devotee App Layout: Left Sidebar for Desktop + Main Content */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* 💻 DESKTOP DEDICATED DEVOTEE SIDEBAR */}
        <aside className="hidden lg:flex flex-col w-72 bg-white border-r border-temple-200 shrink-0 shadow-sm z-20 overflow-y-auto custom-scrollbar">
          {/* Devotee Profile Header Card */}
          <div className="p-4 border-b border-temple-200 bg-temple-50/50">
            <div className="flex items-center gap-3">
              <div className="relative">
                <div className="w-12 h-12 rounded-xl bg-saffron-500 text-white font-semibold flex items-center justify-center text-lg shadow-sm border-2 border-white">
                  {currentUser?.name?.charAt(0) || 'D'}
                </div>
                <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 border-2 border-white rounded-full"></span>
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-bold text-temple-900 truncate">{currentUser?.name || 'Acharya Devotee'}</h2>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-saffron-100 text-saffron-800 border border-saffron-200">
                    {currentDevotee?.sevaTier || 'Vishesh Sevak'}
                  </span>
                  <span className="text-[10px] font-semibold text-temple-500 truncate">
                    {currentDevotee?.gotra ? `Gotra: ${currentDevotee.gotra}` : 'Kashyapa'}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Seva & Panchang Summary */}
            <div className="mt-3 grid grid-cols-2 gap-2 text-center">
              <div className="bg-white p-2 rounded-xl border border-temple-200/80 shadow-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-temple-400">Seva Offered</p>
                <p className="text-xs font-semibold text-saffron-600 flex items-center justify-center gap-1 mt-0.5">
                  <Sparkles className="w-3 h-3 text-saffron-500" />
                  {currentDevotee?.volunteerHours ?? 0} hrs
                </p>
              </div>
              <div className="bg-white p-2 rounded-xl border border-temple-200/80 shadow-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-temple-400">Today's Tithi</p>
                <p className="text-[11px] font-bold text-temple-800 truncate mt-0.5" title={panchang ? getPanchangTodayLine(panchang) : ''}>
                  {panchang?.tithi ? panchang.tithi : '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Desktop Navigation Links */}
          <div className="p-3 flex-1 space-y-1">
            <span className="text-[10px] font-bold text-temple-400 uppercase tracking-widest px-3 block mb-2">
              Personal Desks
            </span>
            {navItems.map((item, idx) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={`${item.id}-${idx}`}
                  id={`devotee-nav-${item.id.toLowerCase()}`}
                  onClick={() => setActiveTab(item.id as any)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer min-h-[44px] ${
                    isActive
                      ? 'bg-cta text-white shadow-md shadow-saffron-700/20 border border-transparent'
                      : 'text-temple-600 hover:bg-temple-50 hover:text-temple-900 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-white stroke-[2.5]' : 'text-temple-400'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className={`text-[9px] font-semibold px-2 py-0.5 rounded-full ${
                      isActive ? 'bg-white/20 text-white border border-transparent' : 'bg-white text-temple-600 border border-temple-200'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Safe Switch Card at Bottom of Sidebar */}
          <div className="p-3 border-t border-temple-200 bg-temple-50">
            <div className="bg-white p-3 rounded-xl border border-temple-200 shadow-xs">
              <div className="flex items-center gap-2 mb-2">
                <Building2 className="w-4 h-4 text-saffron-600" />
                <span className="text-xs font-bold text-temple-800">Institution ERP</span>
              </div>
              <p className="text-[11px] text-temple-500 leading-snug mb-2.5">
                You're seeing the Personal space, as your members do. Switch back to administer treasury, pujas, CRM and all desks.
              </p>
              <Button
                variant="secondary"
                tone="dark"
                onClick={handleSwitchToOrganisation}
                className="w-full"
              >
                <Shield className="w-3.5 h-3.5 text-saffron-400" />
                <span>Return to Institution ERP</span>
                <ChevronRight className="w-3.5 h-3.5 text-saffron-400" />
              </Button>
            </div>
          </div>
        </aside>

        {/* 📱 MOBILE / DESKTOP CONTENT VIEWPORT */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-temple-50">
          
          {/* Header Bar */}
          <header className="bg-white border-b border-temple-200 px-4 py-2.5 flex items-center justify-between shrink-0 z-20 shadow-xs">
            <div className="flex items-center gap-3 min-w-0">
              <img 
                src={activeWorkspace?.logoUrl || '/logo.png'} 
                alt={activeWorkspace?.name || 'Sanatani Bandhan'} 
                className="w-9 h-9 rounded-xl object-contain shadow-xs border border-temple-200 shrink-0 bg-white"
                onError={(e) => { e.currentTarget.src = '/icon-192x192.png'; }}
              />
              <div className="min-w-0">
                <h1 className="text-xs sm:text-sm font-semibold text-temple-900 truncate">
                  {activeWorkspace?.name}
                </h1>
                <p className="text-[10px] font-bold text-temple-500 uppercase tracking-wider flex items-center gap-1.5 truncate">
                  <span>{activeWorkspace?.city || 'Varanasi'}</span>
                  <span>•</span>
                  <span className="text-saffron-700 font-semibold">{activeWorkspace?.type || 'TEMPLE'}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* TWO-MODE M1: THE mode switch lives in this header —
                  segmented Personal | Organisation when the shared
                  verdict opens the console door, the Grow invitation
                  when it does not. It replaces the old one-way
                  "Org Console" button (the banner + sidebar doors
                  below keep their wording and now open the same
                  Grow sheet when the verdict is shut). */}
              <ModeSwitch tone="light" onGrowRequest={() => setGrowOpen(true)} />

              {/* World-Readiness B4 (G-L9): the canonical language door — this
                  shell's private 4-language dropdown (en/hi/bn/sa, hand-listed)
                  is gone; one registry, one sheet, all 10 languages. */}
              <PublicLanguageButton tone="light" />

              {/* Suchana — live notification bell + center */}
              <div className="relative">
                <NotificationBell
                  unreadCount={centerUnread}
                  criticalCount={centerCriticalCount}
                  actionCount={actionUnreadCount(centerItems)}
                  onClick={() => setShowNotifications(true)}
                  className="text-temple-600 hover:bg-temple-50 border border-temple-200"
                />
                {showNotifications && (
                  <NotificationCenterUI
                    items={centerItems}
                    onClose={() => setShowNotifications(false)}
                    onMarkRead={(id) => void centerMarkRead(id)}
                    onMarkGroupRead={(group) => void centerMarkGroupRead(group)}
                    onMarkAllRead={() => void centerMarkAllRead()}
                    onClearRead={() => void centerClearRead()}
                    onAcknowledge={(id) => void centerAcknowledge(id)}
                  />
                )}
              </div>

              {/* Avatar Click for Profile */}
              <button 
                className="min-w-[44px] min-h-[44px] rounded-full bg-saffron-500 text-white font-semibold flex items-center justify-center text-xs cursor-pointer shadow-xs hover:scale-105 active:scale-95 transition-all" 
                onClick={() => setActiveTab('PROFILE')}
                title="Open Profile & Settings"
                aria-label="Open Profile & Settings"
              >
                {currentUser?.name?.charAt(0) || 'D'}
              </button>
            </div>
          </header>

          {/* TWO-MODE M1: the Quick Look strip — one card per
              enrolment, a peek without switching. Renders nothing
              when the member holds no enrolment. */}
          <MyOrganisationsStrip />

          {/* Tab Subheader for Desktop (horizontal fast switcher) */}
          <div className="hidden lg:flex items-center gap-2 px-6 py-2 bg-white border-b border-temple-200 overflow-x-auto scrollbar-hide">
            <span className="text-[11px] font-bold text-temple-400 uppercase tracking-widest mr-2 shrink-0">Current View:</span>
            {/* DESIGN ELEVATION E2: the underline tab idiom retires here —
                this row is the house Tabs idiom (sm dense class). */}
            <Tabs
              tone="light"
              size="sm"
              ariaLabel="Current view"
              tabs={navItems.map((item) => ({ id: item.id, label: item.label }))}
              value={activeTab}
              onChange={(id) => setActiveTab(id as any)}
            />
          </div>

          {/* Main Body Viewport */}
          <main className="flex-1 overflow-hidden relative bg-temple-50">
            {renderContent()}
          </main>
        </div>
      </div>

      {/* 📱 MOBILE BOTTOM NAVIGATION BAR */}
      <nav className="lg:hidden bg-white border-t border-temple-200 shrink-0 z-30 shadow-sm">
        <div className="flex items-center justify-around px-1 py-1.5 max-w-lg mx-auto overflow-x-auto scrollbar-hide">
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button 
                key={`${item.id}-${idx}`}
                onClick={() => setActiveTab(item.id as any)} 
                className={`flex flex-col items-center justify-center py-1 px-1.5 min-w-[48px] min-h-[44px] transition-all rounded-lg ${
                  isActive ? 'text-saffron-600 font-semibold' : 'text-temple-400 font-semibold hover:text-temple-600'
                }`}
              >
                <div className="relative">
                  <Icon size={20} className={isActive ? 'text-saffron-600 stroke-[2.5]' : 'text-temple-400'} />
                  {item.badge && (
                    <span className="absolute -top-1 -right-2 w-2 h-2 rounded-full bg-saffron-500"></span>
                  )}
                </div>
                <span className="text-[9px] uppercase tracking-wider mt-0.5 truncate max-w-[54px]">
                  {item.id === 'HOME' ? 'Feed' : item.id === 'SADHANA' ? 'Sadhana' : item.id === 'PUROHIT' ? 'Purohit' : item.id === 'PORTAL' ? 'Pass' : item.id === 'YATRA_NET' ? 'Mesh' : item.id === 'VIVAH' ? 'Vivah' : 'Account'}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* TWO-MODE M1: the shared Grow sheet (body portal inside). */}
      <GrowSheet open={growOpen} onClose={() => setGrowOpen(false)} />
    </div>
  );
}

