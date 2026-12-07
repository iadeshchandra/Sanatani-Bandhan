import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "./ui/Button";
import { Layers, LayoutDashboard, LayoutGrid,
  Users,
  Home,
  GitFork,
  UserPlus,
  MailOpen,
  FileSpreadsheet,
  FileCode2,
  Landmark,
  Receipt,
  Target,
  Sparkles,
  Package,
  Building2,
  Gavel,
  Bus,
  Flame,
  Clock,
  BookOpen,
  Globe,
  HeartHandshake,
  Calendar,
  Utensils,
  Soup,
  Moon,
  GraduationCap,
  Award,
  BookMarked,
  Radio,
  Swords,
  Library,
  Heart,
  HeartPulse,
  CalendarCheck2, Wifi, WifiOff, CloudOff, RefreshCcw,
  Vote,
  MessageSquare,
  Image as ImageIcon,
  Scale,
  ScrollText,
  Ticket,
  Sunrise,
  Music,
  Lock,
  UserCheck,
  Settings,
  Compass,
  Megaphone,
  Search,
  X,
  ChevronRight,
  ChevronDown,
  ShieldAlert,
  PanelLeftClose,
  PanelLeftOpen,
  UserCircle,
  ArrowLeftRight,
  Filter,
  Check,
  ShieldCheck,
  Network,
  ScanFace,
  Star,
  Repeat,
} from 'lucide-react';
import { useAuthWorkspace } from '../../context/AuthWorkspaceContext';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { useWorkspaceTaxonomy } from '../../hooks/useWorkspaceTaxonomy';
import { isModuleAllowed, isModuleAllowedForPlan, requiredTierForModule } from '../../lib/workspaceRegistry';
import { isDeskVisibleForRole } from '../../lib/deskVisibility';
import { useMembership } from '../../context/MembershipContext';
import { effectiveDeskScope } from '../../lib/membershipAccess';
import { whatsappLink, hasWhatsApp } from '../../config/contact';
import { PLAN_PRICING } from '../../config/planPricing';
import { OfflineSyncManager } from '../../services/OfflineSyncManager';
import { getPinnedDesks, togglePinnedDesk, getRecentDesks, recordDeskVisit } from './ui/deskHistory';
import { doorById, doorsForVisibleDesks, doorMatchesSearch, type DeskDoor } from '../../lib/deskDoors';
import { DESK_FAMILIES, DESK_FAMILY, type DeskFamilyId } from '../../lib/deskFamilies';
import { APP_VERSION } from '../../lib/appVersion';
import { openDeskPanel } from '../../lib/deskPanel';
import { UpsellModal } from './UpsellModal';
import { openPlanUpgrade } from '../../billing/PlanUpgradeFlow';

export interface NavItem {
  id: string;
  name: string;
  domain: number;
  domainTitle: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  /**
   * Extra search terms for the command palette (QUEUED #48). Desks are
   * found by what users actually type — "shishya", "attendance",
   * "residents" — not only by their catalog name. Scored by
   * CommandPalette alongside name/id/domainTitle.
   */
  keywords?: string;
}

export const MODULE_CATALOG: NavItem[] = [
  // QUEUED #57 (audit A1-D10): the old Domain-0 'devotee-portal' row is
  // gone — domain groups render 1–7 only and the taxonomy filter could
  // never pass it, so the row was dead weight that invited exactly the
  // wrong edits. Personal switching happens via viewMode, not a desk row.
  // Domain 1: Core Command & CRM
  { id: 'dashboard', name: 'Command Center', domain: 1, domainTitle: 'Core Command & CRM', icon: LayoutDashboard },
  { id: 'checkin', name: 'Gate Command & Check-In', domain: 1, domainTitle: 'Core Command & CRM', icon: ScanFace, badge: 'Biometric' },
  { id: 'devotees', name: 'Devotee & Member Directory', domain: 1, domainTitle: 'Core Command & CRM', icon: Users, badge: 'Dynamic' },
  { id: 'membership', name: 'Membership: Invites & Requests', domain: 1, domainTitle: 'Core Command & CRM', icon: MailOpen, badge: 'New' },
  { id: 'family', name: 'Household & Kul Parivar', domain: 1, domainTitle: 'Core Command & CRM', icon: Home },
  { id: 'vanshavali', name: 'Ancestral Lineage (Vanshavali)', domain: 1, domainTitle: 'Core Command & CRM', icon: GitFork },
  { id: 'guests', name: 'Guest & Visitor CRM', domain: 1, domainTitle: 'Core Command & CRM', icon: UserPlus },
  { id: 'donorCare', name: 'Donor Care & Win-Back', domain: 1, domainTitle: 'Core Command & CRM', icon: HeartHandshake, badge: 'New' },
  { id: 'bulkImport', name: 'Bulk CSV Ingestion', domain: 1, domainTitle: 'Core Command & CRM', icon: FileSpreadsheet },
  { id: 'federation', name: 'Federation & Multi-Branch HQ', domain: 1, domainTitle: 'Core Command & CRM', icon: Network, badge: 'HQ Rollup' },
  { id: 'sevadar-roster', name: 'Sevadar HR & Volunteer Roster', domain: 1, domainTitle: 'Core Command & CRM', icon: UserCheck, badge: 'SOP / KYC' },
  // QUEUED #57 (audit A1-D08): 'crisis-command' was listed here AND in
  // Domain 6 — duplicate nav entries and duplicate App Store cards.
  // The Domain 6 row (Governance & Security) is the single entry now.

  // Domain 2: Financials & Assets
  { id: 'quick-chanda-pos', name: 'Quick Chanda Counter POS', domain: 2, domainTitle: 'Financials & Assets', icon: Receipt, badge: 'High-Speed' },
  { id: 'treasury', name: 'Treasury & Expense Ledger', domain: 2, domainTitle: 'Financials & Assets', icon: Landmark, badge: 'Auto-Audit' },
  // QUEUED #57 (audit A1-D01): the 'treasury-audit' shadow row is gone —
  // it was an alias door to this same desk whose enable wrote a key the
  // mount guard never consulted. One desk, one canonical row.
  { id: 'hundi-audit', name: 'Hundi & Golak Dual Audit', domain: 2, domainTitle: 'Financials & Assets', icon: Lock, badge: '2-Key' },
  { id: 'cash-custody', name: 'Cash Custody — Hundi Chain of Custody', domain: 2, domainTitle: 'Financials & Assets', icon: Lock, badge: 'New' },
  { id: 'ratna-bhandar', name: 'Ratna Bhandar & Bullion Vault', domain: 2, domainTitle: 'Financials & Assets', icon: Sparkles, badge: 'Dual-PIN' },
  { id: 'taxReceipts', name: 'Tax Certificates (80G/12A)', domain: 2, domainTitle: 'Financials & Assets', icon: Receipt },
  { id: 'form10bd', name: 'Form 10BD & CBDT Filing', domain: 2, domainTitle: 'Financials & Assets', icon: FileSpreadsheet, badge: 'E-File' },
  { id: 'tally-export', name: 'Tally Prime XML Export', domain: 2, domainTitle: 'Financials & Assets', icon: FileCode2 },
  { id: 'campaigns', name: 'Crowdfunding & Mandir Nirman', domain: 2, domainTitle: 'Financials & Assets', icon: Target },
  { id: 'karmaLedger', name: 'Karma Merit & Volunteer Ledger', domain: 2, domainTitle: 'Financials & Assets', icon: Sparkles },
  { id: 'assets', name: 'Fixed Assets & Deity Ornaments', domain: 2, domainTitle: 'Financials & Assets', icon: Layers },
  { id: 'inventory', name: 'Store & Consumables (Bhandara)', domain: 2, domainTitle: 'Financials & Assets', icon: Package },
  { id: 'bhoomi', name: 'Bhoomi & Property Leases', domain: 2, domainTitle: 'Financials & Assets', icon: Building2, badge: 'Rent Roll' },
  { id: 'nilam', name: 'Nilam — Auctions & Allotments', domain: 2, domainTitle: 'Financials & Assets', icon: Gavel, badge: 'New' },
  { id: 'vahan', name: 'Vahan Fleet & Transport', domain: 2, domainTitle: 'Financials & Assets', icon: Bus, badge: 'RTO Alerts' },
  { id: 'recurring-seva', name: 'Recurring Seva Mandates', domain: 2, domainTitle: 'Financials & Assets', icon: Repeat, badge: 'Monthly' },

  // Domain 3: Vedic Rituals & Ephemeris
  // QUEUED #57 (audit A1-D01): the 'sanctum-hud' shadow row is gone — an
  // alias door to 'purohitDesk' below (same desk, same component); its
  // enable wrote a key the mount guard never consulted, dead-ending
  // even in Mandir, the desk's most natural home.
  { id: 'poojaBooking', name: 'Rituals & Sankalp Hub', domain: 3, domainTitle: 'Vedic Rituals & Ephemeris', icon: Flame, badge: 'Purohit Sync' },
  { id: 'mandirPuja', name: 'Daily Aarti & Pujas', domain: 3, domainTitle: 'Vedic Rituals & Ephemeris', icon: Clock },
  { id: 'purohitDesk', name: 'Purohit Diary & Dakshina', domain: 3, domainTitle: 'Vedic Rituals & Ephemeris', icon: BookOpen },
  { id: 'purohitMarket', name: 'Global Scholar Marketplace', domain: 3, domainTitle: 'Vedic Rituals & Ephemeris', icon: Globe, badge: 'KYC Verified' },
  { id: 'pitruShradh', name: 'Pitru Paksha & Shradh Alerts', domain: 3, domainTitle: 'Vedic Rituals & Ephemeris', icon: HeartHandshake },
  { id: 'panchang', name: 'Vedic Panchang & Muhurat', domain: 3, domainTitle: 'Vedic Rituals & Ephemeris', icon: Calendar },
  { id: 'yatranet-gis', name: 'YatraNet GIS Crowd & SOS', domain: 3, domainTitle: 'Vedic Rituals & Ephemeris', icon: Radio, badge: 'Live GIS' },

  // Domain 4: Specialized Desks
  { id: 'rakthaSeva', name: 'Raktha Seva (Blood Registry)', domain: 4, domainTitle: 'Specialized Desks', icon: HeartPulse, badge: 'Life Saver' },
  { id: 'goshala', name: 'Goshala Sanctuary & Gomata Records', domain: 4, domainTitle: 'Specialized Desks', icon: Heart, badge: 'Gau Seva' },
  { id: 'annadanam', name: 'Annadanam & Prasad Seva', domain: 4, domainTitle: 'Specialized Desks', icon: Utensils },
  { id: 'annakshetra-one', name: 'Annakshetra One — Kitchen & Bhandara Management', domain: 4, domainTitle: 'Specialized Desks', icon: Soup, badge: 'New' },
  { id: 'nyas-one', name: 'Nyas One — Compliance & Governance', domain: 4, domainTitle: 'Specialized Desks', icon: Scale, badge: 'New' },
  { id: 'utsav-one', name: 'Utsav One — Festival & Mahotsav Management', domain: 4, domainTitle: 'Specialized Desks', icon: Sparkles, badge: 'New' },
  { id: 'tirth-one', name: 'Tirth One — Darshan Queue & Tokens', domain: 4, domainTitle: 'Specialized Desks', icon: Ticket, badge: 'New' },
  { id: 'yoga-one', name: 'Yoga One — Shala Management', domain: 4, domainTitle: 'Specialized Desks', icon: HeartPulse, badge: 'New' },
  { id: 'matha-one', name: 'Matha One — Monastic Management', domain: 4, domainTitle: 'Specialized Desks', icon: Sunrise, badge: 'New' },
  { id: 'satsang-one', name: 'Satsang One — Mandali Management', domain: 4, domainTitle: 'Specialized Desks', icon: Music, badge: 'New' },
  { id: 'sabha-one', name: 'Sabha One — Purohit Sabha Management', domain: 4, domainTitle: 'Specialized Desks', icon: Landmark, badge: 'New' },
  { id: 'samskara-one', name: 'Samskara One — Family Lifecycle', domain: 4, domainTitle: 'Specialized Desks', icon: HeartHandshake, badge: 'New' },
  { id: 'ashramKutir', name: 'Ashram Kutir, Residents & Stays', domain: 4, domainTitle: 'Specialized Desks', icon: Moon, keywords: 'residents resident register kutir stays rooms yatri accommodation occupants' },
  { id: 'dharamshala', name: 'Dharamshala Yatri Bhavan', domain: 4, domainTitle: 'Specialized Desks', icon: Home, keywords: 'residents yatri stays rooms accommodation guests' },
  { id: 'gurukul', name: 'Gurukul — Shishya Registry & Residential Monitoring', domain: 4, domainTitle: 'Specialized Desks', icon: GraduationCap, keywords: 'shishya registry students brahmachari vidyarthi enroll enrollment residential monitoring' },
  { id: 'gurukulAcademy', name: 'Shastric Academy & Grading', domain: 4, domainTitle: 'Specialized Desks', icon: Award, keywords: 'shastric academy grading varga pariksha exams shishya' },
  { id: 'vidyalaya', name: 'Weekend Heritage School', domain: 4, domainTitle: 'Specialized Desks', icon: BookMarked, keywords: 'heritage school students shishya weekend classes' },
  { id: 'pathshala', name: 'Pathshala — Complete School Management', domain: 4, domainTitle: 'Specialized Desks', icon: BookOpen, badge: 'New', keywords: 'attendance upasthiti shishya students school fees pariksha exams routine varga certificates' },
  { id: 'goshala-one', name: 'Goshala One — Complete Goshala Operations', domain: 4, domainTitle: 'Specialized Desks', icon: Heart, badge: 'New' },
  { id: 'ashram-one', name: 'Ashram One — Complete Yatri Stay Management', domain: 4, domainTitle: 'Specialized Desks', icon: Home, badge: 'New', keywords: 'residents resident yatri stays rooms bookings guest register' },
  { id: 'satsang', name: 'Satsang, Kirtan & Discourse', domain: 4, domainTitle: 'Specialized Desks', icon: Radio },
  { id: 'sanghaDrills', name: 'Sangha & Shakha Mobilization', domain: 4, domainTitle: 'Specialized Desks', icon: Swords, keywords: 'sangha shakha mobilization mobilisation members sangh shakha units' },
  // QUEUED #58 (audit A1-D04): the 'sevaTrust' catalog row is removed.
  // No humanitarian-seva desk component exists and the #48 surface guard
  // denies its mount for every org type — as a catalog row it was a false
  // promise in nav, App Store, and palette alike (native in Trust /
  // AkshayaPatra, whose own nav led to a restricted screen). The guard's
  // honest guidance still answers deep links and stored enables. The row
  // returns when a real desk is built.
  { id: 'granthLibrary', name: 'Sacred Granth & Manuscript Library', domain: 4, domainTitle: 'Specialized Desks', icon: Library },

  // Domain 5: Matrimony & Outreach
  // QUEUED #57 (audit A1-D01): three shadow rows removed from this
  // domain — 'matrimony' (alias door to 'sanatani-vivah' in Domain 7;
  // on the store shelf it was a trap: install succeeded, mount
  // blocked), 'shlokaFeed' (alias door to 'granthLibrary' in Domain 4),
  // and 'dharmaMarketing' (alias door to 'dharmicAssistant' below —
  // dead in Trust, its only registry home). One desk, one canonical row.
  { id: 'utsavPanjika', name: 'Festival Calendar & Gate Passes', domain: 5, domainTitle: 'Matrimony & Outreach', icon: CalendarCheck2 },
  { id: 'panchayatPolls', name: 'Panchayat Voting & Quorum', domain: 5, domainTitle: 'Matrimony & Outreach', icon: Vote },
  { id: 'sandeshBroadcast', name: 'Sandesh WhatsApp/SMS Broadcast', domain: 5, domainTitle: 'Matrimony & Outreach', icon: MessageSquare },
  { id: 'dharmicAssistant', name: 'Dharmic AI Query Desk', domain: 5, domainTitle: 'Matrimony & Outreach', icon: Sparkles, badge: 'On-Device AI' },

  // Domain 6: Governance & Security
  { id: 'trusteeGovernance', name: 'Trustee Board & Governance', domain: 6, domainTitle: 'Governance & Security', icon: Scale },
  // QUEUED #58 (audit A1-D03): honest relabel — this id mounts
  // AuditLogDesk ("Security & System Audit Log"); no legal vault exists
  // (Nyas One carries the document vault). The label now says what the
  // desk is. The id stays 'legalVault' (stored enabledModules + aliases
  // 'security-audit-log'/'auditLog' already resolve to it).
  { id: 'legalVault', name: 'Security & Audit Log', domain: 6, domainTitle: 'Governance & Security', icon: ScrollText, keywords: 'audit log security activity history who did what' },
  { id: 'qrScanner', name: 'QR Gate Scanner', domain: 6, domainTitle: 'Governance & Security', icon: ShieldCheck, badge: 'Check-in' },
  { id: 'appStore', name: 'Plan & Add-ons', domain: 6, domainTitle: 'Governance & Security', icon: Layers, badge: 'Integrations' },
  // QUEUED #57 (audit A1-D09): 'workspace-hub' finally has its catalog
  // row — the desk (WorkspaceSelectorDesk) and its TRUSTEE mount gate
  // existed, but with no row here no user path could ever reach it.
  { id: 'workspace-hub', name: 'Workspace Hub', domain: 6, domainTitle: 'Governance & Security', icon: ArrowLeftRight, keywords: 'switch workspace organisations orgs selector hub multi-workspace' },
  { id: 'masterSettings', name: 'Organization Settings & Logos', domain: 6, domainTitle: 'Governance & Security', icon: Settings },
  { id: 'spiritualSettings', name: 'Sampradaya & Kuladevata Config', domain: 6, domainTitle: 'Governance & Security', icon: Compass },
  { id: 'crisis-command', name: 'Crisis Command Center', domain: 6, domainTitle: 'Governance & Security', icon: ShieldAlert, badge: 'SOS' },
  { id: 'tactical-radar', name: 'Tactical Perimeter Radar', domain: 6, domainTitle: 'Governance & Security', icon: Radio, badge: 'Radar' },

  // Domain 7: Individual Life & Connect
  { id: 'sadhana-karma', name: 'Sadhana & Japa Counters', domain: 7, domainTitle: 'Sanatani Life & Connect', icon: Flame },
  { id: 'sanatani-vivah', name: 'Sanatani Vivah Portal', domain: 7, domainTitle: 'Sanatani Life & Connect', icon: Heart },
  { id: 'yatraNet', name: 'YatraNet Offline Mesh (P2P)', domain: 7, domainTitle: 'Sanatani Life & Connect', icon: Radio, badge: 'Offline P2P' },
];

/**
 * D-06: the sidebar row for a DOOR (lib/deskDoors) — an entry that
 * leads INTO a desk's panel (Bahi-Khata inside Treasury). Doors are
 * NOT catalog rows: they never reach the App Store shelf, the mount
 * guards, or the desk count (the #57 one-desk-one-row law).
 */
const doorItemFor = (door: DeskDoor): NavItem => {
  const target = MODULE_CATALOG.find((m) => m.id === door.targetDesk);
  return {
    id: door.id,
    name: door.name,
    domain: target?.domain ?? 0,
    domainTitle: target?.domainTitle ?? '',
    icon: BookOpen,
    keywords: door.keywords,
  };
};

/** D-06: splice each door directly after its target desk's row. */
const withDoors = (items: NavItem[], doors: DeskDoor[]): NavItem[] => {
  if (doors.length === 0) return items;
  const out: NavItem[] = [];
  for (const item of items) {
    out.push(item);
    for (const door of doors) {
      if (door.targetDesk === item.id) out.push(doorItemFor(door));
    }
  }
  return out;
};

interface DeskRowProps {
  item: NavItem;
  rowKey: string;
  groupTitle: string;
  withId: boolean;
  isActive: boolean;
  isCollapsed: boolean;
  displayLabel: string;
  isPinned: boolean;
  /** C-6: plan-locked desks render a lock affordance and open the upgrade upsell. */
  isLocked?: boolean;
  lockTierLabel?: string | null;
  onTogglePin?: (id: string) => void;
  onSelect: (id: string) => void;
}

/** Single desk row: main nav button + pin toggle. Never nest the pin inside the nav button. */
const DeskRow: React.FC<DeskRowProps> = ({
  item,
  rowKey,
  groupTitle,
  withId,
  isActive,
  isCollapsed,
  displayLabel,
  isPinned,
  isLocked = false,
  lockTierLabel = null,
  onTogglePin,
  onSelect,
}) => {
  const Icon = item.icon;
  return (
    <li key={rowKey} className="group/row">
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          id={withId ? `nav-desk-${item.id}` : undefined}
          onClick={() => onSelect(item.id)}
          title={
            isLocked
              ? `${displayLabel} — requires ${lockTierLabel || 'a paid'} plan`
              : isCollapsed ? `${displayLabel} (${groupTitle})` : displayLabel
          }
          aria-current={isActive ? 'page' : undefined}
          className={`flex-1 flex items-center rounded-xl transition-all cursor-pointer min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron-500 ${
            isCollapsed ? 'justify-center p-2.5' : 'justify-between px-3 py-2'
          } ${
            isActive
              ? 'bg-cta text-white border border-transparent font-bold shadow-md shadow-saffron-700/20'
              : isLocked
                ? 'text-temple-500 hover:bg-temple-800/50 hover:text-temple-300 border border-dashed border-temple-700'
                : 'text-temple-300 hover:bg-temple-800/70 hover:text-white border border-transparent'
          }`}
        >
          <div className={`flex items-center gap-3 min-w-0 flex-1 ${isCollapsed ? 'justify-center' : ''}`}>
            {isLocked ? (
              <Lock className="w-4 h-4 shrink-0 text-amber-500/80" />
            ) : (
              <Icon
                className={`w-4 h-4 shrink-0 transition-colors ${
                  isActive ? 'text-white stroke-[2.2]' : 'text-temple-400'
                }`}
              />
            )}
            {!isCollapsed && (
              <span className="text-xs truncate font-medium min-w-0">{displayLabel}</span>
            )}
          </div>

          {!isCollapsed && (isLocked ? (
            <span className="ml-2 text-[9px] font-black px-1.5 py-0.5 rounded-md shrink-0 bg-amber-500/15 text-amber-400 border border-amber-500/30">
              {lockTierLabel || 'PRO'}
            </span>
          ) : item.badge && (
            <span className={`ml-2 text-[9px] font-black px-1.5 py-0.5 rounded-md shrink-0 ${
              isActive
                ? 'bg-white/20 text-white'
                : 'bg-temple-800 text-temple-400 border border-temple-700'
            }`}>
              {item.badge}
            </span>
          ))}
        </button>

        {!isCollapsed && onTogglePin && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin(item.id);
            }}
            title={isPinned ? `Unpin ${displayLabel}` : `Pin ${displayLabel} to top`}
            aria-label={isPinned ? `Unpin ${displayLabel}` : `Pin ${displayLabel} to top`}
            aria-pressed={isPinned}
            className={`shrink-0 min-h-[44px] w-11 flex items-center justify-center rounded-lg transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron-500 ${
              isPinned
                ? 'text-saffron-400 opacity-100'
                : 'text-temple-500 opacity-100 lg:opacity-0 lg:group-hover/row:opacity-100 focus-visible:opacity-100 hover:text-saffron-400 hover:bg-temple-800'
            }`}
          >
            <Star className={`w-4 h-4 ${isPinned ? 'fill-saffron-400' : ''}`} aria-hidden="true" />
          </button>
        )}
      </div>
    </li>
  );
};

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  activeModule: string;
  onSelectModule: (id: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onClose,
  isCollapsed = false,
  onToggleCollapse,
  activeModule,
  onSelectModule,
}) => {

  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  // QUEUED #50 (audit D11d): the aside is `inert` only while it is truly
  // off-canvas — the MOBILE drawer when closed. The old code applied
  // inert whenever the drawer state was closed, which on desktop (where
  // CSS keeps the sidebar permanently visible) made every desk row
  // unclickable: only the command palette could switch desks.
  const [isDesktop, setIsDesktop] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(min-width: 1024px)').matches
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  const isInert = !isOpen && !isDesktop;

  useEffect(() => {
    const checkQueue = () => {
      const q = OfflineSyncManager.getQueue();
      const pending = q.filter(item => item.status === 'PENDING' || item.status === 'FAILED');
      setPendingSyncCount(pending.length);
    };

    checkQueue();
    window.addEventListener('offline_queue_updated', checkQueue);

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('offline_queue_updated', checkQueue);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Phase 2 org spaces: nav filtering evaluates the per-org effective
  // role (from the workspaceMembers edge), not the global session role.
  const { activeWorkspace, effectiveRole, checkPermission, setViewMode } = useAuthWorkspace();
  // Blueprint B: my membership edge for THIS workspace carries the
  // desk scope (template narrowing) + expiry; the visibility layer
  // intersects it, so scoped staff never see desks outside scope.
  const { myMemberships } = useMembership();
  const myEdge = myMemberships.find((m) => m.workspaceId === (activeWorkspace?.id || ''));
  const myDeskScope = effectiveDeskScope(myEdge, Date.now(), {
    creatorUid: activeWorkspace?.createdBy,
  });
  const taxonomy = useWorkspaceTaxonomy();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  // Wave 1 (Zoho Spaces pattern): the nav groups and filters by the
  // plain-language desk FAMILIES (lib/deskFamilies — the same taxonomy
  // the Desk Directory renders), not the 7 technical domains. The
  // catalog's `domain` field stays as data (search still matches it);
  // it no longer shapes the navigation.
  const [selectedFamilyFilter, setSelectedFamilyFilter] = useState<DeskFamilyId | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  // C-6: module id of the plan-locked desk the user tapped → upgrade upsell.
  const [upgradeModuleId, setUpgradeModuleId] = useState<string | null>(null);

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups(prev => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  // Pinned favorites + recent desks (persisted to IndexedDB; RBAC filtering still applies)
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);

  // QUEUED #50 (audit D11b): pinned + recent desks are scoped to the
  // active workspace and reload when it changes — one org's recents
  // must never surface inside another org.
  useEffect(() => {
    const scope = activeWorkspace?.id || null;
    getPinnedDesks(scope).then(setPinnedIds).catch(() => {});
    getRecentDesks(scope).then(setRecentIds).catch(() => {});
  }, [activeWorkspace?.id]);

  // Reliable mobile drawer close: Escape key + body scroll lock while open.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    if (window.innerWidth < 1024) document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  const handleSelectModule = (id: string) => {
    // D-06: a DOOR (Bahi-Khata) is not a desk — it never selects
    // itself as the module. It navigates to its target desk through
    // the app's 'sanatani:navigate' contract and asks that desk to
    // open its panel (lib/deskPanel). A plan-locked target keeps the
    // C-6 lock: the same upsell as the desk row itself.
    const door = doorById(id);
    if (door) {
      if (lockedModuleIds.has(door.targetDesk)) {
        setUpgradeModuleId(door.targetDesk);
        return;
      }
      openDeskPanel(door.targetDesk, door.panel);
      if (window.innerWidth < 1024) onClose();
      return;
    }
    // C-6: plan-locked desks don't navigate — they open the upgrade upsell.
    if (lockedModuleIds.has(id)) {
      setUpgradeModuleId(id);
      return;
    }
    recordDeskVisit(id, activeWorkspace?.id || null).then(setRecentIds).catch(() => {});
    onSelectModule(id);
    if (window.innerWidth < 1024) onClose();
  };

  const handleTogglePin = (id: string) => {
    togglePinnedDesk(id, activeWorkspace?.id || null)
      .then(setPinnedIds)
      .catch(() => {});
  };

  // Strict RBAC: Devotees must not render the B2B sidebar at all
  if (effectiveRole === 'Devotee' || (effectiveRole as string) === 'DEVOTEE') {
    return null;
  }

  const handleSwitchToPersonal = () => {
    setViewMode('MEMBER');
    showToast('Personal Preview — this is what your community members see 🙏', 'success', 'Mode Changed');
    if (window.innerWidth < 1024) onClose();
  };

  const filteredModules = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return MODULE_CATALOG.filter((m) => {
      // 0. Multi-branch invisibility: the Federation / Multi-Branch HQ desk
      // only makes sense with 2+ branches. Single-org users must never see
      // the word "branch" anywhere in nav.
      if (m.id === 'federation' && (activeWorkspace?.branches?.length || 0) < 2) {
        return false;
      }
      // 1. Presence check — since the 2026-10-23 redesign this no
      // longer gates on install state (every desk is present); it
      // denies only desks that do not exist ('sevaTrust'). Kept as a
      // step so the pipeline's shape — presence → role → family →
      // search — stays readable.
      const allowedForWorkspace = isModuleAllowed(activeWorkspace, m.id);
      if (!allowedForWorkspace) return false;

      // 2. Strict RBAC permissions enforcement — QUEUED #56: the
      // per-role decision lives in ONE shared helper
      // (src/lib/deskVisibility.ts), consumed by the Command Palette
      // too, so nav and palette can never promise different desks.
      const hasRole = isDeskVisibleForRole(m, effectiveRole, checkPermission, {
        deskScope: myDeskScope,
      });

      if (!hasRole) return false;

      // 3. Family filter pill (Wave 1: families, not technical domains)
      if (selectedFamilyFilter !== null && DESK_FAMILY[m.id] !== selectedFamilyFilter) {
        return false;
      }

      // 4. Search term filter (the family label matches too, so
      // searching "money" finds the whole Money family)
      if (!term) return true;
      const fam = DESK_FAMILY[m.id];
      const famLabel = fam ? t(DESK_FAMILIES.find((f) => f.id === fam)?.dictKey || '') : '';
      return (
        m.name?.toLowerCase().includes(term) ||
        m.domainTitle?.toLowerCase().includes(term) ||
        m.id?.toLowerCase().includes(term) ||
        famLabel.toLowerCase().includes(term)
      );
    });
  }, [searchTerm, selectedFamilyFilter, activeWorkspace, effectiveRole, checkPermission]);

  // F3 (Test #3 finding #26): the drawer's "N of 73 Desks Shown" hid
  // ONE desk with no name and no reason — the Federation & Multi-Branch
  // HQ desk, filtered out above (step 0) whenever the workspace has
  // fewer than 2 branches. The header count now carries the reason
  // whenever that rule is the one keeping a catalog desk out of view.
  const federationHiddenByBranchRule =
    MODULE_CATALOG.some((m) => m.id === 'federation') &&
    (activeWorkspace?.branches?.length || 0) < 2;

  // C-6: plan-tier locks. Locked modules STAY visible (upgrade affordance)
  // instead of being hidden — the lock badge + upsell is the conversion path.
  // Demo workspaces are never plan-locked (demo quota governs instead).
  const lockedModuleIds = useMemo(() => {
    const planId = activeWorkspace?.planId;
    if (!planId || String(planId).toUpperCase() === 'DEMO') return new Set<string>();
    const locked = new Set<string>();
    for (const m of filteredModules) {
      if (!isModuleAllowedForPlan(m.id, planId)) locked.add(m.id);
    }
    return locked;
  }, [filteredModules, activeWorkspace?.planId]);

  const lockTierLabelFor = (id: string): string | null => {
    const tier = requiredTierForModule(id);
    if (!tier) return null;
    // Lock badge names the required tier by its DISPLAY name from the
    // single source (planPricing) — "Lite" / "Standard" / "Enterprise"
    // since the 2026-10-23 rename; never a hard-coded tier label here.
    return PLAN_PRICING[tier].name.toUpperCase();
  };

  const familyGroups = useMemo(() => {
    // D-06: doors visible in this render — a door appears iff its
    // target desk survived the same filteredModules pipeline
    // (taxonomy + RBAC + family pill), and the door itself matches
    // any active search term. The door adds no permission decision
    // of its own: the target desk's verdict IS the door's.
    const doors = doorsForVisibleDesks(filteredModules.map((m) => m.id)).filter((door) =>
      doorMatchesSearch(door, searchTerm),
    );
    // Wave 1: groups are the plain-language families (the Desk
    // Directory's taxonomy), in the families' own order.
    const groups: { id: DeskFamilyId; title: string; items: NavItem[] }[] = [];
    for (const fam of DESK_FAMILIES) {
      const items = filteredModules.filter((m) => DESK_FAMILY[m.id] === fam.id);
      if (items.length > 0) {
        groups.push({
          id: fam.id,
          title: t(fam.dictKey),
          items: withDoors(items, doors),
        });
      }
    }
    return groups;
  }, [filteredModules, searchTerm]);

  // Pinned + recent sections derive from the RBAC-filtered module list,
  // so permissions are never bypassed. Hidden while searching to avoid noise.
  const pinnedItems = useMemo(() => {
    const byId = new Map(filteredModules.map((m) => [m.id, m]));
    return pinnedIds
      .map((id) => byId.get(id))
      .filter((m): m is NavItem => !!m && !!m.id && !!m.name);
  }, [pinnedIds, filteredModules]);

  const recentItems = useMemo(() => {
    const byId = new Map(filteredModules.map((m) => [m.id, m]));
    return recentIds
      .map((id) => byId.get(id))
      .filter((m): m is NavItem => !!m && !!m.id && !!m.name && !pinnedIds.includes(m.id));
  }, [recentIds, pinnedIds, filteredModules]);

  const resolveDisplayLabel = (item: NavItem): string => {
    if (!item) return 'Desk';
    let label = t(item.id) !== item.id ? t(item.id) : item.name;
    if (item.id === 'devotees') {
      label = taxonomy.directoryName;
    }
    // Never leak "undefined" into tooltips or row labels (stale/renamed ids).
    return label || item.name || item.id || 'Desk';
  };

  // Family filter pills (Wave 1). A family's pill shows only when at
  // least one of its desks survives the presence + role pipeline for
  // this viewer — the same honesty the old domain pills approximated
  // with per-role hand lists, now derived from the real verdicts so a
  // pill can never promise an empty family.
  const visibleFamilyIds = useMemo(() => {
    const set = new Set<DeskFamilyId>();
    for (const m of MODULE_CATALOG) {
      if (m.id === 'federation' && (activeWorkspace?.branches?.length || 0) < 2) continue;
      if (!isModuleAllowed(activeWorkspace, m.id)) continue;
      if (
        !isDeskVisibleForRole(m, effectiveRole, checkPermission, {
          deskScope: myDeskScope,
        })
      )
        continue;
      const fam = DESK_FAMILY[m.id];
      if (fam) set.add(fam);
    }
    return set;
  }, [activeWorkspace, effectiveRole, checkPermission, myDeskScope]);

  const familyFilterPills = useMemo(() => {
    const allPills: { label: string; family: DeskFamilyId | null }[] = [
      { label: 'All', family: null },
      ...DESK_FAMILIES.map((f) => ({ label: t(f.dictKey), family: f.id as DeskFamilyId | null })),
    ];
    return allPills.filter((p) => p.family === null || visibleFamilyIds.has(p.family));
  }, [visibleFamilyIds, t]);

  return (
    <>
      {/* Mobile Overlay Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-temple-950/70 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar Component — z-50 sits above the z-40 backdrop; inert when
          closed on mobile so offscreen content can't capture focus or taps. */}
      <aside
        id="main-sidebar"
        inert={isInert ? true : undefined}
        aria-hidden={isInert ? true : undefined}
        className={`fixed lg:static top-0 bottom-0 left-0 z-50 lg:z-40 bg-temple-900 text-temple-300 flex flex-col shrink-0 transition-all duration-300 ease-in-out border-r border-temple-800 shadow-xl lg:translate-x-0 lg:visible ${
          isOpen ? 'translate-x-0 visible' : '-translate-x-full invisible'
        } ${isCollapsed ? 'lg:w-[72px]' : 'w-72 sm:w-80 lg:w-72'}`}
      >
        {/* Top Header Bar for Sidebar */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-temple-800 shrink-0 bg-temple-950/50">
          <div className="flex items-center gap-3 min-w-0 overflow-hidden">
            <img 
              src={activeWorkspace?.logoUrl || '/logo.png'} 
              alt={activeWorkspace?.name || 'Sanatani Bandhan'} 
              className="w-8 h-8 rounded-lg object-contain bg-white/10 p-0.5 border border-saffron-500/30 shrink-0"
              onError={(e) => { e.currentTarget.src = '/icon-192x192.png'; }}
            />
            {!isCollapsed && (
              <div className="min-w-0">
                <span className="text-xs font-black uppercase tracking-wider text-saffron-400 truncate block">
                  {activeWorkspace?.name || 'Organisation'}
                </span>
                <span className="text-[10px] text-temple-500 font-bold uppercase tracking-widest block">
                  {/* Design Audit 2 #8: the first number is the count
                      VISIBLE to this member (workspace + role + search
                      filters), the second is the registry total — the
                      label now says so instead of dressing a visibility
                      count as the console's size. */}
                  {filteredModules.length} of {MODULE_CATALOG.length} Desks Shown
                </span>
                {federationHiddenByBranchRule && (
                  <span className="text-[9px] text-temple-500 font-medium block leading-snug">
                    Federation desk joins when you have 2+ branches
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1">
            {/* Desktop Collapse Toggle */}
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="hidden lg:flex p-1.5 min-w-[44px] min-h-[44px] items-center justify-center rounded-lg text-temple-400 hover:text-white hover:bg-temple-800 transition-colors"
                title={isCollapsed ? 'Expand Sidebar (280px)' : 'Collapse Sidebar to Icon Rail (72px)'}
              >
                {isCollapsed ? <PanelLeftOpen className="w-4 h-4 text-saffron-400" /> : <PanelLeftClose className="w-4 h-4" />}
              </button>
            )}

            {/* Mobile Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="lg:hidden p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-temple-400 hover:text-white hover:bg-temple-800 transition-colors"
              title="Close Menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Quick Switch to Personal Preview — unmistakable hat labeling */}
        {!isCollapsed && (
          <div className="p-3 bg-gradient-to-r from-saffron-500/10 via-saffron-500/10 to-transparent border-b border-temple-800">
            {/* DESIGN ELEVATION E2: the preview switch is the house Button
                (primary = --cta token); the spread layout rides in one
                full-width inner span so Button's own box is untouched. */}
            <Button
              id="sidebar-btn-switch-personal"
              onClick={handleSwitchToPersonal}
              className="group w-full px-3"
              title="Preview what your devotees see in their app"
            >
              <span className="flex w-full items-center justify-between">
                <span className="flex items-center gap-2">
                  <UserCircle className="w-4 h-4 text-white" />
                  <span className="font-extrabold">Personal Preview</span>
                </span>
                <ArrowLeftRight className="w-3.5 h-3.5 text-white group-hover:rotate-180 transition-transform duration-300" />
              </span>
            </Button>
            <p className="text-[10px] text-temple-400 mt-1.5 px-1 leading-snug">
              See the Personal app. You're currently in the <span className="font-bold text-temple-200">Institution ERP</span>.
            </p>
          </div>
        )}

        {/* Collapsed Rail Quick Switch Icon */}
        {isCollapsed && (
          <div className="p-2 border-b border-temple-800 flex justify-center">
            {/* E2: icon-only rail switch keeps its 44×44 element; its fill
                is the --cta token pair now (was saffron-500/600). */}
            <button
              onClick={handleSwitchToPersonal}
              className="w-11 h-11 rounded-xl bg-cta hover:bg-cta-hover text-white flex items-center justify-center shadow-md transition-transform hover:scale-105 cursor-pointer"
              title="Personal Preview — what your community members see"
            >
              <UserCircle className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Search & Domain Filter Pills (Expanded Mode Only) */}
        {!isCollapsed && (
          <div className="p-3 border-b border-temple-800 space-y-2 shrink-0 bg-temple-900/60">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-temple-400 absolute left-3 top-2.5" />
              <input
                type="text"
                id="sidebar-module-search"
                data-guide-anchor="org-desk-search"
                placeholder="Search desks (e.g. 80G, Pooja, Goshala)..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="min-h-[44px] w-full bg-temple-800/80 border border-temple-700 rounded-xl pl-9 pr-8 py-1.5 text-xs text-temple-100 placeholder-temple-400 focus:outline-none focus:border-saffron-500 focus:ring-1 focus:ring-saffron-500 transition-all"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-temple-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Quick Domain Filter Chips — F3 (finding #26): the
                strip now follows the F1/F2 strip law (sb-strip:
                no visible scrollbar, first item never flush-clipped,
                last item carries end air) and pill labels never wrap
                (whitespace-nowrap), so nothing truncates mid-word at
                phone widths. */}
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar sb-strip pt-1 pb-0.5">
              {familyFilterPills.map((pill, idx) => {
                const isSelected = selectedFamilyFilter === pill.family;
                return (
                  <button
                    key={pill.label}
                    onClick={() => setSelectedFamilyFilter(pill.family)}
                    className={`min-h-[44px] inline-flex items-center justify-center px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-wide shrink-0 whitespace-nowrap transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-cta text-white font-black shadow-md shadow-saffron-700/20'
                        : 'bg-temple-800 text-temple-400 hover:bg-temple-700 hover:text-temple-200'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Desks Navigation List */}
        <div className="flex-1 overflow-y-auto py-3 space-y-4 custom-scrollbar">
          {/* All-Desks Directory (module-system redesign, 2026-10-23):
              the one complete, family-grouped directory of every desk.
              Shell chrome, not a catalog row — it never appears in the
              domain groups below. Hidden while searching (the search
              already covers the full nav). */}
          {!searchTerm && (
            <div className={isCollapsed ? 'px-1.5' : 'px-3'}>
              <button
                type="button"
                onClick={() => handleSelectModule('desk-directory')}
                aria-label={t('suites.seva.directory.title')}
                title={t('suites.seva.directory.title')}
                className={`min-h-[44px] w-full flex items-center gap-2.5 rounded-xl border border-saffron-500/40 bg-saffron-500/10 hover:bg-saffron-500/20 text-saffron-300 hover:text-saffron-200 font-bold transition-all cursor-pointer ${
                  isCollapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2.5 text-xs'
                } ${activeModule === 'desk-directory' ? 'ring-1 ring-saffron-400/60' : ''}`}
              >
                <LayoutGrid className="w-4 h-4 shrink-0" aria-hidden="true" />
                {!isCollapsed && (
                  <span className="truncate">{t('suites.seva.directory.title')}</span>
                )}
              </button>
            </div>
          )}

          {/* Pinned favorites (RBAC-filtered; hidden while searching) */}
          {!searchTerm && pinnedItems.length > 0 && (
            <div className={isCollapsed ? 'px-1.5' : 'px-3'}>
              {!isCollapsed && (
                <p className="text-[11px] font-bold text-saffron-400 uppercase tracking-wider px-2 py-1 mb-1 flex items-center gap-1.5">
                  <Star className="w-3 h-3 fill-saffron-400" aria-hidden="true" />
                  Pinned
                </p>
              )}
              {isCollapsed && <div className="my-2 border-t border-saffron-500/40 mx-2" />}
              <ul className="space-y-1">
                {pinnedItems.map((item) => (
                  <DeskRow
                    key={`pinned-${item.id}`}
                    item={item}
                    rowKey={`pinned-${item.id}`}
                    groupTitle="Pinned"
                    withId={false}
                    isActive={activeModule === item.id}
                    isCollapsed={isCollapsed}
                    displayLabel={resolveDisplayLabel(item)}
                    isPinned={true}
                    onTogglePin={handleTogglePin}
                    isLocked={lockedModuleIds.has(item.id)}
                    lockTierLabel={lockTierLabelFor(item.id)}
                    onSelect={handleSelectModule}
                  />
                ))}
              </ul>
            </div>
          )}

          {/* Recent desks (RBAC-filtered; hidden while searching) */}
          {!searchTerm && recentItems.length > 0 && (
            <div className={isCollapsed ? 'px-1.5' : 'px-3'}>
              {!isCollapsed && (
                <p className="text-[11px] font-bold text-temple-400 uppercase tracking-wider px-2 py-1 mb-1">
                  Recent
                </p>
              )}
              {isCollapsed && <div className="my-2 border-t border-temple-800/80 mx-2" />}
              <ul className="space-y-1">
                {recentItems.map((item) => (
                  <DeskRow
                    key={`recent-${item.id}`}
                    item={item}
                    rowKey={`recent-${item.id}`}
                    groupTitle="Recent"
                    withId={false}
                    isActive={activeModule === item.id}
                    isCollapsed={isCollapsed}
                    displayLabel={resolveDisplayLabel(item)}
                    isPinned={false}
                    onTogglePin={handleTogglePin}
                    isLocked={lockedModuleIds.has(item.id)}
                    lockTierLabel={lockTierLabelFor(item.id)}
                    onSelect={handleSelectModule}
                  />
                ))}
              </ul>
            </div>
          )}

          {familyGroups.map((group, idx) => {
            const isGroupCollapsed = !searchTerm && collapsedGroups[group.id];

            return (
              <div key={group.id} className={isCollapsed ? 'px-1.5' : 'px-3'}>
                {/* Family Header Accordion (Expanded Mode) */}
                {!isCollapsed ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    className="min-h-[44px] w-full flex items-center justify-between text-[11px] font-bold text-temple-400 hover:text-saffron-400 uppercase tracking-wider px-2 py-1 mb-1 rounded-lg transition-colors cursor-pointer"
                  >
                    <span className="truncate flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-saffron-500"></span>
                      {group.title}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[10px] bg-temple-800 text-temple-400 px-1.5 py-0.2 rounded-md font-mono">
                        {group.items.length}
                      </span>
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isGroupCollapsed ? '-rotate-90' : 'rotate-0'}`} />
                    </div>
                  </button>
                ) : (
                  <div className="my-2 border-t border-temple-800/80 mx-2" />
                )}

                {/* Items in Family */}
                {!isGroupCollapsed && (
                  <ul className="space-y-1">
                    {group.items.map((item, idx) => (
                      <DeskRow
                        key={`${item.id}-${idx}`}
                        item={item}
                        rowKey={`${item.id}-${idx}`}
                        groupTitle={group.title}
                        withId={true}
                        isActive={activeModule === item.id}
                        isCollapsed={isCollapsed}
                        displayLabel={resolveDisplayLabel(item)}
                        isPinned={pinnedIds.includes(item.id)}
                        onTogglePin={doorById(item.id) ? undefined : handleTogglePin}
                        isLocked={lockedModuleIds.has(item.id)}
                        lockTierLabel={lockTierLabelFor(item.id)}
                        onSelect={handleSelectModule}
                      />
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>


        {/* Bottom Status / Vedic Note Footer */}
        {!isCollapsed && (
          <div className="p-3 border-t border-temple-800 bg-temple-950/60 shrink-0 text-center flex flex-col gap-2">
            <div className={`p-2 rounded-xl border shadow-inner flex items-center justify-between transition-colors ${
              !isOnline ? 'bg-red-950/30 border-red-900/50' :
              pendingSyncCount > 0 ? 'bg-saffron-950/30 border-saffron-900/50' :
              'bg-emerald-950/20 border-emerald-900/30'
            }`}>
              <div className="flex items-center gap-2">
                {!isOnline ? (
                  <CloudOff className="w-3.5 h-3.5 text-red-500" />
                ) : pendingSyncCount > 0 ? (
                  <RefreshCcw className="w-3.5 h-3.5 text-saffron-500 animate-spin" />
                ) : (
                  <Wifi className="w-3.5 h-3.5 text-emerald-500" />
                )}
                <span className={`text-[10px] font-bold ${
                  !isOnline ? 'text-red-400' :
                  pendingSyncCount > 0 ? 'text-saffron-400' :
                  'text-emerald-500'
                }`}>
                  {!isOnline ? 'OFFLINE' : pendingSyncCount > 0 ? 'SYNCING...' : 'ONLINE'}
                </span>
              </div>
              {pendingSyncCount > 0 && (
                <span className="bg-temple-950 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold text-saffron-500">
                  {pendingSyncCount} pending
                </span>
              )}
            </div>

            <div className="p-2.5 bg-temple-900/90 rounded-xl border border-temple-800 shadow-inner">

              <p className="text-[10px] uppercase font-bold text-saffron-500 tracking-wider mb-0.5">
                {/* F3 (Test #3 finding #32): was the hard-coded
                    "Vedic Workspace v2.4" — now the one build stamp
                    (lib/appVersion), as everywhere else. */}
                Vedic Workspace {APP_VERSION}
              </p>
              <p className="text-[11px] font-serif text-temple-400 italic truncate">
                "Dharmo Rakshati Rakshitah"
              </p>
            </div>
          </div>
        )}
      </aside>

      {/* C-6: plan-lock upgrade upsell. Manual fulfillment v1 — the CTA opens
          WhatsApp with a prefilled upgrade message (falls back to /contact
          if WhatsApp is ever unconfigured).
          TODO(v2): replace with a payment-gateway checkout (Razorpay/UPI). */}
      <UpsellModal
        isOpen={upgradeModuleId !== null}
        onClose={() => setUpgradeModuleId(null)}
        onUpgrade={() => {
          setUpgradeModuleId(null);
          openPlanUpgrade();
        }}
        module={upgradeModuleId ? `${upgradeModuleId} (${lockTierLabelFor(upgradeModuleId) || 'PRO'} plan)` : ''}
        ctaLabel="Upgrade now"
      />
    </>
  );
};

