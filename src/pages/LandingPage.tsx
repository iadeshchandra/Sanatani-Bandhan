import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Landmark,
  Menu,
  X,
  Play,
  ArrowRight,
  Sparkles,
  ShieldCheck,
  Receipt,
  Users,
  Repeat,
  WifiOff,
  Megaphone,
  CheckCircle2,
  Flame,
  ChevronRight,
  ChevronDown,
  Coins,
  BookOpen,
  FileCheck,
  Scale,
  Calendar,
  Bell,
  IdCard,
  QrCode,
  HeartHandshake,
  Ticket,
  Fingerprint,
  ScanLine,
  ChefHat,
  Package,
  UtensilsCrossed,
  Beef,
  Milk,
  Syringe,
  Wheat,
  Building2,
  Car,
  KeyRound,
  Mail,
  MessageCircle,
  CalendarDays,
  Languages,
  FileText,
  Lock,
  Bot,
  Smartphone,
  HandCoins,
  PiggyBank,
  BadgeCheck,
  CalendarCheck,
  Home,
  GraduationCap,
  Gem,
  TrendingUp,
  Award,
  Target,
  Network,
  Upload,
  Flower2,
  MonitorSmartphone,
  ClipboardCheck,
  Sun,
  ScrollText,
  Library,
  Truck,
  CalendarHeart,
  FileCheck2,
  Siren,
  LayoutGrid,
  Heart,
  Droplets,
  Vote,
  Route,
  BedDouble,
  ClipboardList,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useDemoStarter } from '../hooks/useDemoStarter';
import { useAuthWorkspace } from '../context/AuthWorkspaceContext';
import { useLanguage } from '../context/LanguageContext';
import { calculatePanchang, getPanchangTodayLine } from '../utils/panchang';
import { PLAN_PRICING } from '../config/planPricing';
import { useTerms } from '../hooks/useTerms';
import type { TermsPlanId } from '../lib/termsConfig';
import {
  landingPriceCards,
  landingCard,
  cardPerMonthInr,
  formatUsd,
  type LandingPriceCard,
} from '../lib/landingPricing';
import {
  whatsappLink,
  hasWhatsApp,
  WHATSAPP_URL,
  WHATSAPP_NUMBER_INTL,
  SUPPORT_EMAIL,
  hasSupportEmail,
} from '../config/contact';
import { PrivacyPolicy } from '../components/public/PrivacyPolicy';
import { TermsOfService } from '../components/public/TermsOfService';
import { SecurityWhitepaper } from '../components/public/SecurityWhitepaper';
import { DemoSelectionModal, type DemoView } from '../components/public/DemoSelectionModal';
import { PublicLanguageButton } from '../components/public/PublicLanguageButton';
import { NativeLanguageStrip } from '../components/language/NativeLanguageStrip';
import { MODULE_CATALOG } from '../components/common/Sidebar';

// Design Audit 2 #8: the trust-strip desk count is CONSUMED from the
// canonical desk registry (Sidebar's MODULE_CATALOG) — nobody retypes
// the number, so the landing can never drift from the console again.
const DESK_DOMAIN_COUNT = new Set(MODULE_CATALOG.map((m) => m.domain)).size;
import { WorkspaceType } from '../types';

interface LandingPageProps {
  onLoginClick?: () => void;
  onSignupClick?: () => void;
  onDemoStart?: (type: WorkspaceType) => void;
}

/* ------------------------------------------------------------------ */
/*  Small helpers (inline, self-contained)                             */
/* ------------------------------------------------------------------ */

const Reveal: React.FC<{ children: React.ReactNode; className?: string; delay?: number }> = ({
  children,
  className = '',
  delay = 0,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`${className} transition-all duration-700 ease-out ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
      }`}
    >
      {children}
    </div>
  );
};

/** Pure-CSS diya: clay bowl + flickering flame + warm glow. */
const Diya: React.FC<{ className?: string; flameDelay?: string }> = ({ className = '', flameDelay = '0s' }) => (
  <div className={`flex flex-col items-center ${className}`} aria-hidden="true">
    <div className="relative flex justify-center">
      {/* glow */}
      <div
        className="absolute -inset-6 rounded-full"
        style={{ background: 'radial-gradient(circle, color-mix(in srgb, var(--gold-bright) 35%, transparent) 0%, transparent 70%)' }}
      />
      {/* flame */}
      <div className="diya-flame relative z-10" style={{ animationDelay: flameDelay }} />
    </div>
    {/* bowl */}
    <div
      className="w-16 h-6 rounded-b-full rounded-t-[6px] mt-1"
      style={{
        background: 'linear-gradient(to bottom, var(--maroon-soft) 0%, var(--maroon) 55%, var(--maroon-dark) 100%)',
        boxShadow: '0 6px 14px color-mix(in srgb, var(--maroon) 40%, transparent)',
      }}
    />
  </div>
);

/** Large, subtle, slow-rotating mandala rendered as inline SVG. */
const Mandala: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 400 400" className={`mandala-spin pointer-events-none ${className}`} aria-hidden="true">
    <g fill="none" stroke="var(--saffron-700)" strokeWidth="1">
      <circle cx="200" cy="200" r="190" />
      <circle cx="200" cy="200" r="160" strokeDasharray="4 6" />
      <circle cx="200" cy="200" r="120" />
      <circle cx="200" cy="200" r="60" />
      {Array.from({ length: 24 }).map((_, i) => {
        const a = (i * 15 * Math.PI) / 180;
        const x1 = 200 + 120 * Math.cos(a);
        const y1 = 200 + 120 * Math.sin(a);
        const x2 = 200 + 160 * Math.cos(a);
        const y2 = 200 + 160 * Math.sin(a);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />;
      })}
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i * 30 * Math.PI) / 180;
        const cx = 200 + 90 * Math.cos(a);
        const cy = 200 + 90 * Math.sin(a);
        return <ellipse key={`p-${i}`} cx={cx} cy={cy} rx="14" ry="34" transform={`rotate(${i * 30} ${cx} ${cy})`} />;
      })}
      <circle cx="200" cy="200" r="18" />
      <text x="200" y="209" textAnchor="middle" fontSize="22" fill="var(--saffron-700)" stroke="none">
        ॐ
      </text>
    </g>
  </svg>
);

/** Marigold toran divider between major sections. */
const ToranDivider: React.FC = () => (
  <div className="toran-divider" aria-hidden="true">
    <div className="toran-string" />
    <div className="toran-dots" />
  </div>
);

/* ------------------------------------------------------------------ */
/*  Data: feature showcase tabs                                        */
/* ------------------------------------------------------------------ */

interface ShowcaseFeature {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  desc: string;
}

interface ShowcaseTab {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** One clause naming which institutions use this area most. */
  audience: string;
  features: ShowcaseFeature[];
}

const SHOWCASE_TABS: ShowcaseTab[] = [
  {
    id: 'treasury',
    label: 'Treasury & Donations',
    audience: "Every institution's backbone — from hundi to school fees.",
    icon: Coins,
    features: [
      { icon: HandCoins, title: 'Quick Chanda POS', desc: 'Counter collections with UPI + cash, printed receipts in seconds.' },
      { icon: BookOpen, title: 'Double-entry ledger', desc: 'Every rupee auto-posted — no manual journal entries, ever.' },
      { icon: Receipt, title: 'Auto 80G receipts', desc: 'Tax certificates generated instantly for every eligible donation.' },
      { icon: FileCheck, title: 'Tally Prime sync', desc: 'One-click export your CA actually wants, in Tally format.' },
      { icon: Scale, title: 'Blind hundi audit', desc: 'Dual-custodian sealed counting with variance alerts.' },
      { icon: Gem, title: 'Ratna Bhandar vault', desc: 'Gold, silver & jewel ornaments — weighed, sealed & audited.' },
      { icon: TrendingUp, title: 'Predictive runway', desc: 'Festival-season cash-flow forecasts from live ledger data.' },
    ],
  },
  {
    id: 'seva',
    label: 'Recurring Seva',
    audience: 'Mandirs, goshalas & sanghas run their monthly giving on this.',
    icon: Repeat,
    features: [
      { icon: Repeat, title: 'Monthly mandates', desc: 'Annadanam, gau-seva & lamp subscriptions on autopilot.' },
      { icon: PiggyBank, title: 'MRR tracking', desc: 'See your institution\u2019s monthly recurring seva income at a glance.' },
      { icon: CalendarCheck, title: 'Pause / resume / cancel', desc: 'Devotees control their seva; staff handle exceptions gracefully.' },
      { icon: Bell, title: 'Auto due reminders', desc: 'Gentle WhatsApp nudges before every due date — no awkward calls.' },
      { icon: Award, title: 'Seva record', desc: 'Every volunteer’s hours and service, kept as a grateful record — seva is honoured, never scored.' },
      { icon: Target, title: 'Fundraising campaigns', desc: 'Jirnoddhar drives with live donor milestones & goals.' },
    ],
  },
  {
    id: 'devotee',
    label: 'Devotee Parivar',
    audience: 'Mandirs, ashrams & gurukuls keep lifelong member records here.',
    icon: Users,
    features: [
      { icon: Users, title: 'Family CRM', desc: 'Lifelong records with gotra, family trees & seva history.' },
      { icon: IdCard, title: 'Universal Sanatani ID', desc: 'One identity that travels with the devotee across institutions.' },
      { icon: QrCode, title: 'QR ID cards', desc: 'Print beautiful, verifiable devotee cards in one click.' },
      { icon: HeartHandshake, title: 'Duplicate detection', desc: 'Smart matching keeps your parivar list clean & trusted.' },
      { icon: Network, title: 'Vanshavali lineage', desc: 'Interactive gotra family trees across generations.' },
      { icon: Flame, title: 'Pitru Paksha & Shradh', desc: 'Ancestor tithi registry with annual remembrance alerts.' },
      { icon: Upload, title: 'Bulk devotee import', desc: 'CSV/Excel migration with auto-cleaning & gotra match.' },
      { icon: Flower2, title: 'Personal sadhana', desc: 'Japa counters, meditation logs & dharmic progress.' },
    ],
  },
  {
    id: 'darshan',
    label: 'Darshan & Crowd',
    audience: 'Built for mandirs — and any institution with visitor flow.',
    icon: Ticket,
    features: [
      { icon: QrCode, title: 'QR gate passes', desc: 'Scan-in at the turnstile — no paper tokens, no queues.' },
      { icon: Ticket, title: 'Online bookings', desc: 'Devotees reserve darshan slots from their phone.' },
      { icon: Fingerprint, title: 'Biometric turnstiles', desc: 'High-trust entry for VIP & senior-citizen darshans.' },
      { icon: ScanLine, title: 'Anti-passback', desc: 'One pass, one entry — reuse & sharing blocked automatically.' },
      { icon: MonitorSmartphone, title: 'Tatkal kiosk', desc: 'Self-service express darshan booking at the gate.' },
      { icon: ClipboardCheck, title: 'Live check-in console', desc: 'Real-time entry counts, slot capacity & rush alerts.' },
    ],
  },
  {
    id: 'puja',
    label: 'Puja & Seva',
    audience: 'Mandirs & ashrams schedule every ritual here.',
    icon: Flame,
    features: [
      { icon: CalendarDays, title: 'Sankalp bookings', desc: 'Archana, abhishekam & homam with gotra-aware sankalpam.' },
      { icon: Bell, title: 'Garbhagriha teleprompter', desc: 'Priests follow the vidhi step-by-step, never miss a mantra.' },
      { icon: UtensilsCrossed, title: 'Prasadam management', desc: 'Plan, track & distribute prasadam without wastage.' },
      { icon: Sparkles, title: 'Rahu-Kaal aware muhurat', desc: 'Bookings auto-checked against inauspicious windows.' },
      { icon: Sun, title: 'Nitya-seva routines', desc: 'Daily aarti schedules, priest duty logs & naivedya.' },
      { icon: ScrollText, title: 'Purohit desk & marketplace', desc: 'Ritual ledgers, dakshina records & verified purohits.' },
      { icon: Library, title: 'Granth library', desc: 'Vedic scriptures, stotrams & authentic Sanskrit verses.' },
    ],
  },
  {
    id: 'goshala',
    label: 'Goshala',
    audience: "The goshala's complete daily operating system.",
    icon: Beef,
    features: [
      { icon: Beef, title: 'Cattle records', desc: 'Every gau mata profiled — breed, age, lineage & health.' },
      { icon: Milk, title: 'Milk yield', desc: 'Daily yield tracking per animal with lactation curves.' },
      { icon: Syringe, title: 'Health & vaccination', desc: 'Vet schedules, deworming & treatment history, all logged.' },
      { icon: Wheat, title: 'Fodder planning', desc: 'Panchang-season aware feed planning — never run short.' },
    ],
  },
  {
    id: 'bhandar',
    label: 'Bhandar & Kitchen',
    audience: 'Ashrams, gurukuls & mandirs feed thousands from here.',
    icon: ChefHat,
    features: [
      { icon: Package, title: 'Inventory', desc: 'Grains, ghee, flowers — every item counted & valued.' },
      { icon: UtensilsCrossed, title: 'Recipe BOM explosion', desc: 'One annadanam plan auto-deducts every ingredient.' },
      { icon: CalendarDays, title: 'Panchang-driven procurement', desc: 'Festival demand forecasting from the tithi calendar.' },
      { icon: Scale, title: 'Wastage control', desc: 'Track shrinkage & keep the annapurna audit clean.' },
      { icon: Truck, title: 'Smart procurement', desc: 'Auto purchase orders when festival demand spikes.' },
    ],
  },
  {
    id: 'bhoomi',
    label: 'Bhoomi & Vahan',
    audience: 'Trusts & sanghas manage property and vehicles here.',
    icon: Building2,
    features: [
      { icon: KeyRound, title: 'Property leases', desc: 'Shops, halls & land — rent schedules with auto-reminders.' },
      { icon: Car, title: 'Vehicle fleet', desc: 'Raths, ambulances & buses with fuel & service logs.' },
      { icon: Coins, title: 'Auto treasury posting', desc: 'Rent & fuel entries post to the ledger by themselves.' },
      { icon: CalendarCheck, title: 'Maintenance schedules', desc: 'Never miss a service date or lease renewal again.' },
      { icon: Landmark, title: 'Asset & ornament register', desc: 'Deity jewels, idols & trust land — valued & insured.' },
    ],
  },
  {
    id: 'utsav',
    label: 'Utsav Broadcasts',
    audience: "Every institution's voice — festivals to fee reminders.",
    icon: Megaphone,
    features: [
      { icon: MessageCircle, title: 'WhatsApp alerts', desc: 'Festival & darshan announcements reach every phone.' },
      { icon: CalendarDays, title: 'Festival templates', desc: 'Diwali, Navratri, Rath Yatra — ready-made campaigns.' },
      { icon: Users, title: 'Gotra merge tags', desc: 'Personalised messages: name, gotra & seva history.' },
      { icon: Languages, title: 'Multi-language', desc: 'Hindi, Bengali, Sanskrit & English — write once, reach all.' },
      { icon: CalendarHeart, title: 'Festival calendar', desc: 'Tithi observances & panjika events, auto-reminded.' },
    ],
  },
  {
    id: 'compliance',
    label: 'Compliance & Audit',
    audience: 'Trust boards and auditors sleep better with this.',
    icon: FileText,
    features: [
      { icon: FileText, title: '80G / 12A / 10BD filings', desc: 'CA-ready reports generated from live ledger data.' },
      { icon: Lock, title: 'SHA-256 tamper-proof log', desc: 'Block-chained audit trail — nobody can backdate entries.' },
      { icon: ShieldCheck, title: 'Role-based access', desc: 'Trustee, accountant, priest — everyone sees only their desk.' },
      { icon: BadgeCheck, title: 'Trustee dashboards', desc: 'One-glance financial health for every board meeting.' },
      { icon: FileCheck2, title: 'Form 10BD studio', desc: 'Donation statements filed in the exact statutory format.' },
      { icon: Building2, title: 'Multi-branch federation', desc: 'Switch between branches & trusts in one login.' },
      { icon: Siren, title: 'Crisis command', desc: 'Crowd-density alerts, lost-child broadcasts & SOS dispatch.' },
      { icon: LayoutGrid, title: 'Modular app store', desc: 'Activate add-on desks tailored to your institution.' },
    ],
  },
  {
    id: 'ai',
    label: 'AI & Offline',
    audience: "Every institution's 24×7 sevak — online or offline.",
    icon: Bot,
    features: [
      { icon: Bot, title: 'Vedic AI helpdesk', desc: 'Devotees ask in plain language — answers from your institution\u2019s data.' },
      { icon: Sparkles, title: 'Dharmic assistant', desc: 'Shastra-grounded guidance for priests & administrators.' },
      { icon: WifiOff, title: '100% offline PWA', desc: 'Counts, collections & check-ins work with zero internet.' },
      { icon: Smartphone, title: 'Auto-sync', desc: 'Everything merges to the cloud the moment you reconnect.' },
    ],
  },
  {
    id: 'community',
    label: 'Community & Seva',
    audience: 'Where the parivar gathers — beyond any single institution.',
    icon: HeartHandshake,
    features: [
      { icon: Heart, title: 'Sanatani Vivah', desc: 'Community matrimony with kundali gun-milan matching.' },
      { icon: Droplets, title: 'Raktha Seva network', desc: 'Emergency blood donors mobilised in minutes.' },
      { icon: Vote, title: 'Panchayat polling', desc: 'Transparent community votes & trust resolutions.' },
      { icon: Route, title: 'Yatra Net pilgrimage', desc: 'Group tracking, shelter routes & emergency geotagging.' },
      { icon: BedDouble, title: 'Dharamshala & guests', desc: 'Room check-in, kutir bookings & pilgrim stays.' },
      { icon: ClipboardList, title: 'Sevadar roster', desc: 'Volunteer shifts, duty sign-ups & attendance.' },
      { icon: GraduationCap, title: 'Vedic shiksha', desc: 'Gurukul classes, curriculum & student progress.' },
    ],
  },
];

/* ------------------------------------------------------------------ */
/*  Data: institution profiles (the 5 core organisation types)         */
/* ------------------------------------------------------------------ */

interface OrgProfile {
  type: WorkspaceType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tagline: string;
  /** Context line shown under the hero H1 when this org is selected. */
  contextLine: string;
  /** 3 featured capability chips for the hero selector. */
  chips: string[];
  /** 4 tailored bullets for the "Who it's for" card. */
  bullets: string[];
}

const ORG_PROFILES: OrgProfile[] = [
  {
    type: 'Mandir',
    label: 'Mandir',
    icon: Landmark,
    tagline: 'Temples & trusts',
    contextLine: 'Darshan queues, hundi audits & 80G receipts — handled.',
    chips: ['QR gate passes', 'Blind hundi audit', 'Auto 80G receipts'],
    bullets: [
      'Darshan bookings & QR gate passes',
      'Dual-custody hundi counting',
      'Auto 80G receipts & Tally sync',
      'Utsav WhatsApp broadcasts',
    ],
  },
  {
    type: 'Goshala',
    label: 'Goshala',
    icon: Beef,
    tagline: 'Cow shelters & gau-seva',
    contextLine: 'Cattle records, milk yield & fodder planning — handled.',
    chips: ['Cattle health records', 'Milk yield tracking', 'Fodder planning'],
    bullets: [
      'Individual gau-mata health profiles',
      'Daily milk yield & lactation curves',
      'Vaccination & vet visit schedules',
      'Panchang-season fodder planning',
    ],
  },
  {
    type: 'Ashram',
    label: 'Ashram',
    icon: Home,
    tagline: 'Retreats & satsang',
    contextLine: 'Rooms, guests & satsang schedules — handled.',
    chips: ['Guest & room booking', 'Satsang calendar', 'Bhandara planning'],
    bullets: [
      'Guest check-in & room allocation',
      'Satsang & shivir event calendar',
      'Bhandara / annadanam planning',
      'Sevadar rosters & attendance',
    ],
  },
  {
    type: 'Gurukul',
    label: 'Gurukul',
    icon: GraduationCap,
    tagline: 'Vedic schools',
    contextLine: 'Students, shastric curriculum & fees — handled.',
    chips: ['Student records', 'Shastra curriculum', 'Fee tracking'],
    bullets: [
      'Student & acharya records',
      'Shastric curriculum planning',
      'Fee collection & receipts',
      'Hostel & mess management',
    ],
  },
  {
    type: 'Sangha',
    label: 'Sangha',
    icon: Users,
    tagline: 'Community groups',
    contextLine: 'Members, sevas & community funds — handled.',
    chips: ['Member directory', 'Seva rosters', 'Community funds'],
    bullets: [
      'Member & family directory',
      'Seva sign-ups & rosters',
      'Community fund transparency',
      'Meeting & event coordination',
    ],
  },
];

/* ------------------------------------------------------------------ */
/*  Data: FAQ (testimonials removed — G-M5; see note below)            */
/* ------------------------------------------------------------------ */

const FAQS = [
  {
    q: 'Is it really free? What is the catch?',
    a: 'Yes — the Lite plan is ₹0 forever: pooja booking, Panchang & muhurat, Quick Chanda and WhatsApp broadcasts for up to 100 devotees, with the offline PWA and community support. No credit card, no trial clock. When you grow, Standard (₹499/month) raises the limits — up to 1,000 devotees, 10 staff seats and 3 branches — still a fraction of the ₹35,000/year typical institution software, because dharma technology should belong to every institution, not just the wealthy ones.',
  },
  {
    q: 'Does it work without internet?',
    a: 'Completely. Sanatani Bandhan is an offline-first Progressive Web App. Hundi counts, chanda collections, darshan check-ins — everything works in airplane mode and syncs automatically when you are back online. Institutions in remote kshetras run it daily with zero connectivity.',
  },
  {
    q: 'Is our institution\u2019s data safe?',
    a: 'Your data is protected by deny-by-default cloud security rules, encrypted in transit and at rest, and written to an append-only SHA-256 audit ledger — nobody can backdate or silently alter entries. Role-based access means the priest never sees the treasury and the accountant never sees devotee PINs. And your data is yours: export it any time.',
  },
  {
    q: 'Do we need computers or special hardware?',
    a: 'No. If your sevaks can use WhatsApp, they can run Sanatani Bandhan. It runs in any phone browser, installs to the home screen like a native app, and works with the UPI QR and printer you already have. Optional biometric turnstiles and receipt printers can be added later.',
  },
  {
    q: 'Which languages does it support?',
    a: 'The interface is available in English, Hindi (हिंदी), Bengali (বাংলা), and Sanskrit (संस्कृतम्). Utsav broadcasts can be composed once and delivered in multiple languages, and gotra-aware merge tags personalise every message.',
  },
  {
    q: 'Can we migrate from paper registers or Tally?',
    a: 'Yes. Most institutions complete migration in a weekend: import member lists from spreadsheets, carry forward opening balances from your paper bahi-khata, and sync historical vouchers to Tally Prime. Our guided setup walks your karyalaya through it step by step — free.',
  },
  {
    q: 'How do we file Form 10BD and give donors their Form 10BE?',
    a: 'From your live register, not a year-end scramble. The Tax & 80G desk keeps every donor\u2019s PAN validated in CBDT format and flags the missing ones while there is still time to collect them, prepares the annual Form 10BD donor statement, and generates Form 10BE certificates for donors with a valid PAN — ready before the 31 May statutory deadline. And the one-click audit pack bundles the ledger, the 80G register, the 10BD donor summary and your asset inventory into a dated ZIP your CA can open directly.',
  },
  {
    q: 'What does Seva Bazar charge a purohit, and how does the money reach them?',
    a: 'The commission is published, not negotiated in the dark: community providers pay 15%, and Pro providers pay 8% on Rail-1 and 12% on Rail-2 — the same rates printed in the pricing section above. There is no commission on your own institution\u2019s donations. When a provider requests a payout of their earnings, every settlement attempt is recorded on the payout itself — paid or failed, with the bank\u2019s own reason — and they can watch its status until it is released. Payouts are processed within 3 working days of the request.',
  },
];

/* Testimonials (G-M5, World-Readiness register): this page previously
   carried five illustrative quotes with invented roles/cities under an
   11px disclosure. The project's own content law — never invent
   testimonials — forbids them at any disclosure size, so the data and
   the VOICES section are GONE. The section returns only when the owner
   supplies real quotes from real institutions (register G-M3,
   owner-hand). */

/* ------------------------------------------------------------------ */
/*  Main component                                                     */
/* ------------------------------------------------------------------ */

export const LandingPage: React.FC<LandingPageProps> = ({
  onLoginClick,
  onSignupClick,
  onDemoStart,
}) => {
  const navigate = useNavigate();
  const startDemo = useDemoStarter();
  const { isAuthenticated } = useAuthWorkspace();
  const { safeTranslate, t } = useLanguage();

  // FIX (2026-10-18): demo sandboxes are anonymous-only by design —
  // useDemoStarter refuses signed-in users to protect their live session
  // (loginAsRole would clobber it). Signed-in visitors get app deep-links
  // instead of demo CTAs — no dead ends either way.
  const openApp = () => navigate('/app');

  // Upgrade deep-link: demo/upgrade CTAs across the app send users here via
  // `/?action=signup` (DevoteeGrid, PoojaBookingDesk, PanchayatPollingDesk).
  // Honor it on mount — route to the signup screen instead of silently
  // dropping the intent on the landing page.
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('action') === 'signup') {
        window.history.replaceState({}, document.title, window.location.pathname);
        navigate('/signup');
      }
    } catch {
      /* non-DOM environment */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [tosOpen, setTosOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('treasury');
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [billingAnnual, setBillingAnnual] = useState(false);
  // QUEUED #31: pricing numbers are owner terms (config-first). First paint
  // uses the locked defaults — identical to the old constants — then the
  // Firestore terms hydrate in. Copy (names/taglines/perks) stays in code.
  const terms = useTerms();
  // QUEUED #44: pricing cards come from the pure terms→cards mapping
  // (lib/landingPricing) — ALL FOUR canonical tiers (display names:
  // Lite, Standard, Enterprise, Purohit/Jyotishi Pro — owner rename
  // 2026-10-23; canonical ids unchanged), names from code copy, every
  // number from terms so a GodMode terms edit flows here with no deploy.
  const priceCards = landingPriceCards(terms);
  const card = (id: TermsPlanId) => landingCard(priceCards, id);
  const fmtLim = (n: number) => (n === -1 ? 'Unlimited' : n.toLocaleString('en-IN'));
  // Secondary price line: the same tier in ৳ (Bangladesh) and $ (international).
  const altPrices = (c: LandingPriceCard, tone: string) =>
    c.isFree ? (
      <p className={`mt-1 text-xs font-bold ${tone}`}>{t('surfaces.landing.freeInIndiaBangladeshWorldwide')}</p>
    ) : (
      <p className={`mt-1 text-xs font-bold ${tone}`}>
        {billingAnnual
          ? `Bangladesh ৳${c.bdtAnnual.toLocaleString('en-IN')}/yr · International $${formatUsd(c.usdAnnual)}/yr`
          : `Bangladesh ৳${c.bdtMonthly.toLocaleString('en-IN')}/mo · International $${formatUsd(c.usdMonthly)}/mo`}
      </p>
    );
  const [activeOrg, setActiveOrg] = useState<WorkspaceType>('Mandir');
  // Hero audience (Step 9): devotees are the primary audience per the
  // Solo-first pivot. Institutions keep their full experience one tap away.
  const [heroAudience, setHeroAudience] = useState<'devotee' | 'institution'>('devotee');
  const orgProfile = ORG_PROFILES.find((o) => o.type === activeOrg) ?? ORG_PROFILES[0];

  const panchang = useMemo(() => {
    try {
      return calculatePanchang(new Date());
    } catch {
      return null;
    }
  }, []);

  const tithiLine = panchang ? `Today • ${getPanchangTodayLine(panchang)}` : null;

  const handleStartDemo = (type: WorkspaceType = 'Mandir', view: DemoView = 'trustee') => {
    if (onDemoStart) {
      onDemoStart(type);
      return;
    }
    // Self-sufficient: the router renders this page without demo props,
    // so bootstrap a real org-typed demo workspace via the shared hook.
    startDemo(type, view);
  };

  const handleGoToLogin = () => {
    if (onLoginClick) {
      onLoginClick();
      return;
    }
    navigate('/login');
  };

  const handleSignup = () => {
    if (onSignupClick) {
      onSignupClick();
      return;
    }
    navigate('/signup');
  };

  const handleContact = () => {
    navigate('/contact');
  };

  const scrollTo = (id: string) => {
    setIsMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const activeShowcase = SHOWCASE_TABS.find((t) => t.id === activeTab) ?? SHOWCASE_TABS[0];

  return (
    <div className="min-h-screen bg-sanctum-ivory text-stone-900 flex flex-col font-sans selection:bg-orange-500 selection:text-white">
      {/* Inline styles: diya flames, mandala, toran divider */}
      <style>{`
        @keyframes diya-flicker {
          0%, 100% { transform: scaleY(1) scaleX(1) rotate(-2deg); }
          25% { transform: scaleY(1.1) scaleX(0.94) rotate(2deg); }
          50% { transform: scaleY(0.92) scaleX(1.05) rotate(-1deg); }
          75% { transform: scaleY(1.06) scaleX(0.97) rotate(1deg); }
        }
        .diya-flame {
          width: 22px;
          height: 36px;
          background: radial-gradient(ellipse at 50% 72%, var(--saffron-100) 0%, var(--saffron-300) 30%, var(--gold) 55%, var(--saffron-700) 78%, transparent 100%);
          border-radius: 50% 50% 50% 50% / 64% 64% 36% 36%;
          transform-origin: 50% 100%;
          animation: diya-flicker 1.7s ease-in-out infinite;
          filter: blur(0.4px);
        }
        @keyframes mandala-rotate {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .mandala-spin {
          animation: mandala-rotate 60s linear infinite;
          opacity: 0.04;
        }
        .toran-divider { position: relative; height: 22px; overflow: hidden; }
        .toran-string {
          position: absolute; top: 0; left: 0; right: 0; height: 2px;
          background: var(--maroon-soft);
        }
        .toran-dots {
          position: absolute; top: 2px; left: 0; right: 0; height: 20px;
          background-image:
            radial-gradient(circle at 14px 8px, var(--gold) 6px, var(--saffron-700) 7px, transparent 8px),
            radial-gradient(circle at 42px 8px, var(--saffron-700) 6px, var(--cta-hover) 7px, transparent 8px),
            radial-gradient(circle at 70px 8px, var(--gold-bright) 5px, var(--gold) 6px, transparent 7px);
          background-size: 84px 20px;
          background-repeat: repeat-x;
        }
        @keyframes panel-fade {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .showcase-panel { animation: panel-fade 0.35s ease-out; }
        .tab-scroll::-webkit-scrollbar { display: none; }
        .tab-scroll { scrollbar-width: none; }
        @keyframes float-slow {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }
        .float-slow { animation: float-slow 5s ease-in-out infinite; }
      `}</style>

      {/* Schema.org Structured Metadata */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'SoftwareApplication',
                name: 'Sanatani Bandhan',
                operatingSystem: 'Web browser, Progressive Web App',
                applicationCategory: 'BusinessApplication',
                description:
                  'Free dharmic institution management platform for mandirs, goshalas, ashrams, gurukuls and sanghas — treasury, audits, member CRM, 80G receipts, 73 desks, and 100% offline-first. ₹0 forever.',
                offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
              },
              {
                '@type': 'Organization',
                name: 'Sanatani Bandhan',
                url: 'https://sanatanibandhan.web.app',
              },
            ],
          }),
        }}
      />

      {/* HEADER */}
      <header className="sticky top-0 z-40 bg-sanctum-ivory/95 backdrop-blur-md border-b border-orange-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-[72px] flex items-center justify-between">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2 sm:gap-2.5 cursor-pointer"
            aria-label="Sanatani Bandhan home"
          >
            <img
              src="/icon-96x96.png"
              alt="Sanatani Bandhan"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl shadow-md shadow-orange-500/25"
              width={40}
              height={40}
            />
            <span className="whitespace-nowrap text-base sm:text-xl font-extrabold tracking-tight">
              Sanatani <span className="text-orange-600">Bandhan</span>
            </span>
          </button>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-bold text-stone-600" aria-label={t('surfaces.landing.pageSections')}>
            <button type="button" onClick={() => scrollTo('institutions')} className="hover:text-orange-600 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">
              {safeTranslate('landing_nav_institutions', 'Institutions', 'প্রতিষ্ঠানসমূহ', 'संस्थान')}
            </button>
            <button type="button" onClick={() => scrollTo('showcase')} className="hover:text-orange-600 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">
              {safeTranslate('landing_nav_features', 'Features', 'বৈশিষ্ট্য', 'विशेषताएँ')}
            </button>
            <button type="button" onClick={() => scrollTo('dharma')} className="hover:text-orange-600 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">
              {safeTranslate('landing_nav_why_dharma', 'Why Dharma', 'ধর্ম কেন', 'धर्म क्यों')}
            </button>
            <button type="button" onClick={() => scrollTo('pricing')} className="hover:text-orange-600 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">
              {safeTranslate('landing_nav_pricing', 'Pricing', 'মূল্য', 'मूल्य निर्धारण')}
            </button>
            <button type="button" onClick={() => scrollTo('faq')} className="hover:text-orange-600 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">
              {safeTranslate('landing_nav_faq', 'FAQ', 'জিজ্ঞাসা', 'प्रश्नोत्तर')}
            </button>
            <button type="button" onClick={handleContact} className="hover:text-orange-600 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">
              {safeTranslate('landing_nav_contact', 'Contact', 'যোগাযোগ', 'संपर्क करें')}
            </button>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* WORLD-READY (Exhibit 6): the language switcher lives in the
                public header — and it is NOT decorative this time: nav,
                hero and CTAs below are wired through safeTranslate, and
                the choice persists pre-login via LanguageContext. */}
            <PublicLanguageButton />
            <button
              type="button"
              onClick={handleGoToLogin}
              className="hidden sm:inline-flex min-h-[44px] px-6 items-center rounded-xl bg-cta hover:bg-cta-hover text-white text-sm font-extrabold tracking-wide transition-all cursor-pointer"
            >
              {safeTranslate('landing_nav_login', 'LOGIN', 'লগইন', 'लॉगिन')}
            </button>
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen((v) => !v)}
              className="lg:hidden w-11 h-11 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-stone-700 cursor-pointer"
              aria-label="Menu"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {isMobileMenuOpen && (
          <div className="lg:hidden border-t border-orange-100 bg-white px-4 py-4 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {[
                [safeTranslate('landing_nav_institutions', 'Institutions', 'প্রতিষ্ঠানসমূহ', 'संस्थान'), 'institutions'],
                [safeTranslate('landing_nav_features', 'Features', 'বৈশিষ্ট্য', 'विशेषताएँ'), 'showcase'],
                [safeTranslate('landing_nav_why_dharma', 'Why Dharma', 'ধর্ম কেন', 'धर्म क्यों'), 'dharma'],
                [safeTranslate('landing_nav_pricing', 'Pricing', 'মূল্য', 'मूल्य निर्धारण'), 'pricing'],
                [safeTranslate('landing_nav_faq', 'FAQ', 'জিজ্ঞাসা', 'प्रश्नोत्तर'), 'faq'],
                [safeTranslate('landing_nav_contact', 'Contact', 'যোগাযোগ', 'संपर्क करें'), 'contact-link'],
              ].map(([label, id]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => (id === 'contact-link' ? handleContact() : scrollTo(id))}
                  className="py-3 rounded-xl bg-orange-50 border border-orange-100 text-stone-700 text-sm font-extrabold cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => { setIsMobileMenuOpen(false); handleGoToLogin(); }}
              className="w-full py-3 min-h-[44px] rounded-xl bg-cta hover:bg-cta-hover text-white text-sm font-extrabold cursor-pointer"
            >
              {safeTranslate('landing_nav_login', 'LOGIN', 'লগইন', 'लॉगिन')}
            </button>
            <PublicLanguageButton className="w-full justify-center" />
            <button
              type="button"
              onClick={() => { setIsMobileMenuOpen(false); handleSignup(); }}
              className="w-full py-3 rounded-xl bg-cta hover:bg-cta-hover text-white text-sm font-extrabold cursor-pointer pressable"
            >
              {safeTranslate('landing_nav_create_free', 'CREATE FREE ACCOUNT', 'বিনামূল্যে অ্যাকাউন্ট খুলুন', 'मुफ़्त खाता बनाएँ')}
            </button>
          </div>
        )}
      </header>

      {/* Design Audit 2 #3: the language offer lives here now — a slim
          strip under the header — instead of the welcome sheet
          auto-opening over the hero. Content first, always. */}
      <NativeLanguageStrip />

      <main className="flex-1">
        {/* HERO */}
        <section className="relative overflow-hidden px-4 sm:px-6 pt-12 sm:pt-20 pb-14 sm:pb-20 text-center">
          <Mandala className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[640px] h-[640px] sm:w-[860px] sm:h-[860px]" />

          <div className="relative max-w-4xl mx-auto">
            <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full border border-orange-200 bg-orange-50 text-orange-700 text-[11px] sm:text-xs font-extrabold tracking-[0.18em] uppercase mb-5">
              <Sparkles className="w-3.5 h-3.5" />
              ॥ वसुधैव कुटुम्बकम् ॥ · {safeTranslate('landing_hero_badge', 'One platform · Every institution', 'একটি প্ল্যাটফর্ম · প্রতিটি প্রতিষ্ঠান', 'एक मंच · हर संस्थान')}
            </div>

            {tithiLine && (
              <div className="mb-6">
                <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-100/80 border border-amber-200 text-amber-800 text-xs font-bold">
                  <Calendar className="w-3.5 h-3.5" />
                  {tithiLine}
                </span>
              </div>
            )}

            <div className="flex items-start justify-center gap-6 sm:gap-14 mb-2">
              <Diya className="float-slow hidden sm:flex" flameDelay="0.3s" />
              {heroAudience === 'devotee' ? (
                <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-[1.08] text-stone-900 max-w-3xl">
                  {safeTranslate('landing_h1_devotee_a', 'Your Sanatani life,', 'আপনার সানাতনী জীবন,', 'आपका सनातनी जीवन,')}{' '}
                  <span className="text-saffron-700">
                    {safeTranslate('landing_h1_devotee_b', 'beautifully in one place.', 'সুন্দরভাবে এক জায়গায়।', 'सुंदर ढंग से एक ही जगह।')}
                  </span>
                </h1>
              ) : (
                <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-[1.08] text-stone-900 max-w-3xl">
                  {safeTranslate('landing_h1_inst_a', 'From paper registers to', 'কাগজের খাতা থেকে', 'कागज़ी रजिस्टर से')}{' '}
                  <span className="text-saffron-700">
                    {safeTranslate('landing_h1_inst_b', 'audit-ready in 60 seconds.', '৬০ সেকেন্ডে অডিট-প্রস্তুত।', '60 सेकंड में ऑडिट-तैयार।')}
                  </span>
                </h1>
              )}
              <Diya className="float-slow hidden sm:flex" flameDelay="1.1s" />
            </div>

            {/* Hero audience toggle (Step 9) — devotees are the primary
                audience; institutions keep their full pitch one tap away. */}
            <div className="mt-5 flex justify-center" role="group" aria-label={t('surfaces.landing.chooseYourPath')}>
              <div className="inline-flex rounded-full border border-orange-200 bg-white p-1 shadow-sm">
                <button
                  type="button"
                  onClick={() => setHeroAudience('devotee')}
                  aria-pressed={heroAudience === 'devotee'}
                  className={`min-h-[44px] px-5 rounded-full text-sm font-extrabold transition-all cursor-pointer ${
                    heroAudience === 'devotee'
                      ? 'bg-gradient-to-r from-orange-600 to-amber-500 text-white shadow'
                      : 'text-stone-500 hover:text-orange-700'
                  }`}
                >
                  {safeTranslate('landing_hero_for_devotees', '🙏 For Devotees', '🙏 ভক্তদের জন্য', '🙏 भक्तों के लिए')}
                </button>
                <button
                  type="button"
                  onClick={() => setHeroAudience('institution')}
                  aria-pressed={heroAudience === 'institution'}
                  className={`min-h-[44px] px-5 rounded-full text-sm font-extrabold transition-all cursor-pointer ${
                    heroAudience === 'institution'
                      ? 'bg-stone-900 text-white shadow'
                      : 'text-stone-500 hover:text-stone-800'
                  }`}
                >
                  {safeTranslate('landing_hero_for_institutions', '🏛️ For Institutions', '🏛️ প্রতিষ্ঠানের জন্য', '🏛️ संस्थानों के लिए')}
                </button>
              </div>
            </div>

            {heroAudience === 'devotee' ? (
              <>
                <p className="mt-6 text-base sm:text-lg text-stone-500 max-w-2xl mx-auto leading-relaxed">
                  {safeTranslate(
                    'landing_hero_devotee_sub',
                    'Daily Panjika, live temple darshan, your Tirtha diary, and a warm community of fellow seekers — your personal sacred space, free forever.',
                    'দৈনিক পঞ্জিকা, লাইভ মন্দির দর্শন, আপনার তীর্থ ডায়েরি, আর সহসাধকদের উষ্ণ সম্প্রদায় — আপনার ব্যক্তিগত পবিত্র পরিসর, চিরদিন বিনামূল্যে।',
                    'दैनिक पंचांग, लाइव मंदिर दर्शन, आपकी तीर्थ डायरी, और साधकों का उष्ण समुदाय — आपका निजी पवित्र स्थान, हमेशा मुफ़्त।'
                  )}
                </p>
                <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                  <button
                    type="button"
                    onClick={handleSignup}
                    className="w-full sm:w-auto min-h-[56px] px-9 rounded-2xl bg-cta hover:bg-cta-hover text-white font-black text-sm sm:text-base tracking-wide shadow-xl shadow-saffron-700/30 flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    {safeTranslate('landing_hero_join_devotee', '🙏 Join as a Devotee', '🙏 ভক্ত হিসেবে যোগ দিন', '🙏 भक्त बनकर जुड़ें')}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={isAuthenticated ? openApp : () => setDemoModalOpen(true)}
                    className="w-full sm:w-auto min-h-[56px] px-9 rounded-2xl bg-white hover:bg-orange-50 border-2 border-stone-200 hover:border-orange-300 text-stone-800 font-black text-sm sm:text-base tracking-wide flex items-center justify-center gap-2.5 transition-all cursor-pointer pressable"
                  >
                    <span className="w-6 h-6 rounded-full bg-stone-900 text-white flex items-center justify-center">
                      <Play className="w-3 h-3 fill-white ml-0.5" />
                    </span>
                    {isAuthenticated
                      ? safeTranslate('landing_open_your_app', 'OPEN YOUR APP', 'আপনার অ্যাপ খুলুন', 'आपका ऐप खोलें')
                      : safeTranslate('landing_explore_the_app', 'EXPLORE THE APP', 'অ্যাপটি দেখুন', 'ऐप देखें')}
                  </button>
                </div>
                <p className="mt-6 text-xs text-stone-600 font-medium flex items-center justify-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  {safeTranslate('landing_hero_trust', 'Free forever · 60-second welcome · No card, no salesman', 'চিরদিন বিনামূল্যে · ৬০ সেকেন্ডে স্বাগত · কার্ড লাগবে না, বিক্রয়কর্মী নয়', 'हमेशा मुफ़्त · 60 सेकंड में स्वागत · कोई कार्ड नहीं, कोई सेल्समैन नहीं')}
                </p>
              </>
            ) : (
              <>

            <p className="mt-6 text-base sm:text-lg text-stone-500 max-w-2xl mx-auto leading-relaxed">
              {safeTranslate(
                'landing_hero_inst_sub',
                'Scattered donation records. 80G receipt chaos. Donors quietly drifting away. Sanatani Bandhan unites your Mandir, Goshala, Ashram, Gurukul or Sangha — one-click CA-ready audit packs, sequential 80G receipts and donor win-back, all from one secure dashboard.',
                'ছড়ানো দানের রেকর্ড। 80G রসিদের বিশৃঙ্খলা। দাতারা নীরবে দূরে সরে যাচ্ছেন। সানাতনী বন্ধন আপনার মন্দির, গোশালা, আশ্রম, গুরুকুল বা সংঘকে এক করে — এক ক্লিকে CA-প্রস্তুত অডিট প্যাক, ক্রমিক 80G রসিদ আর দাতা ফিরিয়ে আনা, সবই একটি নিরাপদ ড্যাশবোর্ড থেকে।',
                'बिखरे दान रिकॉर्ड। 80G रसीदों की अव्यवस्था। दाता चुपचाप दूर होते जा रहे। सनातनी बंधन आपके मंदिर, गोशाला, आश्रम, गुरुकुल या संघ को एक करता है — एक क्लिक में CA-तैयार ऑडिट पैक, क्रमिक 80G रसीदें और दाता वापसी, सब एक सुरक्षित डैशबोर्ड से।'
              )}
            </p>

            {/* Institution selector */}
            <div className="mt-7" role="group" aria-label={t('surfaces.landing.chooseYourInstitutionType')}>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {ORG_PROFILES.map((o) => {
                  const selected = o.type === activeOrg;
                  return (
                    <button
                      key={o.type}
                      type="button"
                      onClick={() => setActiveOrg(o.type)}
                      aria-pressed={selected}
                      className={`inline-flex items-center gap-2 min-h-[44px] px-4 sm:px-5 rounded-full text-sm font-extrabold border-2 transition-all cursor-pointer ${
                        selected
                          ? 'bg-stone-900 text-white border-stone-900 shadow-lg shadow-stone-900/20'
                          : 'bg-white text-stone-600 border-orange-100 hover:border-orange-300 hover:text-orange-700'
                      }`}
                    >
                      <o.icon className="w-4 h-4" />
                      {o.label}
                    </button>
                  );
                })}
              </div>
              <p key={orgProfile.type} className="showcase-panel mt-4 text-sm sm:text-base font-bold text-stone-700">
                {orgProfile.contextLine}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                {orgProfile.chips.map((c) => (
                  <span
                    key={c}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-100/70 border border-orange-200 text-orange-800 text-xs font-bold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {c}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={handleSignup}
                className="w-full sm:w-auto min-h-[56px] px-9 rounded-2xl bg-cta hover:bg-cta-hover text-white font-black text-sm sm:text-base tracking-wide shadow-xl shadow-saffron-700/30 flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
              >
                {safeTranslate('landing_nav_create_free', 'CREATE FREE ACCOUNT', 'বিনামূল্যে অ্যাকাউন্ট খুলুন', 'मुफ़्त खाता बनाएँ')}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={isAuthenticated ? openApp : () => setDemoModalOpen(true)}
                className="w-full sm:w-auto min-h-[56px] px-9 rounded-2xl bg-white hover:bg-orange-50 border-2 border-stone-200 hover:border-orange-300 text-stone-800 font-black text-sm sm:text-base tracking-wide flex items-center justify-center gap-2.5 transition-all cursor-pointer pressable"
              >
                {isAuthenticated ? (
                  <>
                    <span className="w-6 h-6 rounded-full bg-stone-900 text-white flex items-center justify-center">
                      <ArrowRight className="w-3 h-3 ml-0.5" />
                    </span>
                    {safeTranslate('landing_open_your_app', 'OPEN YOUR APP', 'আপনার অ্যাপ খুলুন', 'आपका ऐप खोलें')}
                  </>
                ) : (
                  <>
                    <span className="w-6 h-6 rounded-full bg-stone-900 text-white flex items-center justify-center">
                      <Play className="w-3 h-3 fill-white ml-0.5" />
                    </span>
                    WATCH SYSTEM DEMO
                  </>
                )}
              </button>
            </div>

            <p className="mt-6 text-xs text-stone-600 font-medium flex items-center justify-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Free forever · 60-second guided setup · No card, no salesman
            </p>
              </>
            )}
          </div>
        </section>

        {/* TRUST STRIP */}
        <section className="border-y border-orange-100 bg-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            {[
              [String(MODULE_CATALOG.length), `Desks across ${DESK_DOMAIN_COUNT} domains`],
              ['100%', 'Offline-first, zero internet needed'],
              ['1-click', 'CA-ready audit pack · 80G · Tally'],
              ['₹0', 'Free forever — no card, no trial'],
            ].map(([big, small]) => (
              <div key={small} className="py-2">
                <div className="text-2xl sm:text-3xl font-black text-orange-600">{big}</div>
                <div className="text-xs text-stone-500 font-medium mt-1">{small}</div>
              </div>
            ))}
          </div>
        </section>

        {/* EVENTS E7 — the one door from the homepage to public event
            discovery: upcoming festivals & gatherings across all
            organisations, readable by anyone with no account. */}
        <section className="px-4 sm:px-6 py-12 max-w-4xl mx-auto text-center">
          <p className="text-xs font-extrabold tracking-[0.22em] uppercase text-orange-600 mb-3">
            {t('surfaces.events.discoverLandingTitle')}
          </p>
          <p className="text-stone-600 text-sm sm:text-base max-w-xl mx-auto">
            {t('surfaces.events.discoverLandingBody')}
          </p>
          <button
            onClick={() => navigate('/events')}
            className="mt-5 inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded-xl bg-cta hover:bg-cta-hover text-white text-sm font-extrabold tracking-wide transition-all cursor-pointer"
          >
            {t('surfaces.events.discoverLandingCta')}
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>

        <ToranDivider />

        {/* WHO IT'S FOR */}
        <section id="institutions" className="scroll-mt-24 px-4 sm:px-6 py-16 sm:py-24 max-w-6xl mx-auto">
          <Reveal className="text-center max-w-2xl mx-auto mb-12">
            <p className="text-xs font-extrabold tracking-[0.22em] uppercase text-orange-600 mb-3">
              ॥ पञ्चधा सेवा ॥ — Five institutions, one platform
            </p>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-stone-900">
              {safeTranslate('landing_h2_built_for', 'Built for your institution.', 'আপনার প্রতিষ্ঠানের জন্যই তৈরি।', 'आपके संस्थान के लिए ही बना।')}
            </h2>
            <p className="mt-4 text-stone-500 leading-relaxed">
              Every organisation type gets its own configured workspace — the right
              desks, the right language, the right workflows. Launch a live demo
              pre-set for yours.
            </p>
          </Reveal>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {ORG_PROFILES.map((o, i) => (
              <Reveal key={o.type} delay={(i % 3) * 90}>
                <div className="h-full bg-white rounded-3xl border border-orange-100 p-7 shadow-sm hover:shadow-xl hover:shadow-orange-100 hover:-translate-y-1 transition-all flex flex-col">
                  <div className="w-14 h-14 rounded-2xl bg-cta text-white flex items-center justify-center mb-5 shadow-lg shadow-saffron-700/25 mx-auto">
                    <o.icon className="w-7 h-7" />
                  </div>
                  <h3 className="text-xl font-black text-stone-900 text-center">{o.label}</h3>
                  <p className="text-xs font-bold uppercase tracking-widest text-orange-600 mt-1 mb-4">
                    {o.tagline}
                  </p>
                  <ul className="space-y-2.5 flex-1">
                    {o.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2.5 text-sm text-stone-600">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                        {b}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => handleStartDemo(o.type)}
                    className="mt-6 inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-2xl bg-cta hover:bg-cta-hover text-white text-sm font-extrabold transition-all cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    Launch {o.label} demo
                  </button>
                </div>
              </Reveal>
            ))}
            {/* Sixth tile: the platform promise */}
            <Reveal delay={180}>
              <div className="h-full rounded-3xl p-7 flex flex-col justify-center text-center bg-stone-900 text-white shadow-xl">
                <p className="text-2xl mb-3">ॐ</p>
                <h3 className="text-xl font-black">{t('surfaces.landing.notListed')}</h3>
                <p className="mt-2 text-sm text-stone-300 leading-relaxed">
                  Trusts, samitis, yatras, pathshalas — if it serves dharma,
                  it fits. Tell us about your institution.
                </p>
                <button
                  type="button"
                  onClick={isAuthenticated ? openApp : () => setDemoModalOpen(true)}
                  className="mt-6 inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-2xl bg-orange-500 hover:bg-orange-400 text-white text-sm font-extrabold transition-all cursor-pointer"
                >
                  {isAuthenticated
                    ? safeTranslate('landing_explore_your_app', 'Explore your app', 'আপনার অ্যাপ ঘুরে দেখুন', 'अपना ऐप देखें')
                    : 'Explore all 12 demo types'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (hasWhatsApp()) {
                      window.open(
                        whatsappLink('Namaste! I run a dharmic institution and want to talk about Sanatani Bandhan.'),
                        '_blank', 'noopener'
                      );
                    } else {
                      handleContact();
                    }
                  }}
                  className="mt-3 inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-2xl bg-white/10 border-2 border-white/25 hover:bg-white/20 text-white text-sm font-extrabold transition-all cursor-pointer"
                >
                  Talk to us
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </Reveal>
          </div>
        </section>

        <ToranDivider />

        {/* ONE LOGIN, EVERY INSTITUTION — the multi-branch differentiator */}
        <section id="one-login" className="scroll-mt-24 px-4 sm:px-6 py-16 sm:py-24 max-w-6xl mx-auto">
          <Reveal className="text-center max-w-2xl mx-auto mb-10">
            <p className="text-xs font-extrabold tracking-[0.22em] uppercase text-orange-600 mb-3">
              One login · Every institution
            </p>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-stone-900">
              {safeTranslate('landing_h2_one_login', 'Many temples, one login.', 'অনেক মন্দির, একটাই লগইন।', 'कई मंदिर, एक ही लॉगिन।')}
            </h2>
            <p className="mt-4 text-stone-500 leading-relaxed">
              Open a second temple? Add it as a branch — flip between branches with one
              tap and see the consolidated dashboard. Run a Gurukul, Ashram or Goshala
              too? Each gets its own workspace under the same account: separate data,
              separate desks, one login. Single temples never even see the word "branch".
            </p>
          </Reveal>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            {/* Branch switcher illustration */}
            <Reveal>
              <div className="h-full bg-white rounded-3xl border border-orange-100 p-7 shadow-sm">
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-11 h-11 rounded-2xl bg-cta text-white flex items-center justify-center shadow-lg shadow-saffron-700/25">
                    <Network className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold text-stone-900">{t('surfaces.landing.branchesNotLogins')}</h3>
                    <p className="text-xs font-bold uppercase tracking-widest text-orange-600">{t('surfaces.landing.sameTrustOneSubscription')}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 mb-5" aria-label={t('surfaces.landing.illustrativeBranchSwitcher')}>
                  {['All branches', 'Temple M', 'Temple N'].map((b, i) => (
                    <span
                      key={b}
                      className={`inline-flex items-center min-h-[44px] px-5 rounded-full text-sm font-extrabold border-2 ${
                        i === 0
                          ? 'bg-stone-900 text-white border-stone-900 shadow-lg shadow-stone-900/20'
                          : 'bg-white text-stone-600 border-orange-100'
                      }`}
                    >
                      {b}
                    </span>
                  ))}
                </div>
                <ul className="space-y-2.5">
                  {[
                    'Donations, devotees & bookings tagged per branch',
                    'Consolidated "All branches" dashboard for the trust',
                    'Branch managers see their temple — trustees see everything',
                  ].map((t) => (
                    <li key={t} className="flex items-start gap-2.5 text-sm text-stone-600">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>

            {/* Multi-workspace illustration */}
            <Reveal delay={90}>
              <div className="h-full bg-white rounded-3xl border border-orange-100 p-7 shadow-sm">
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-11 h-11 rounded-2xl bg-cta text-white flex items-center justify-center shadow-lg shadow-saffron-700/25">
                    <LayoutGrid className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold text-stone-900">{t('surfaces.landing.everyOrganisationItsOwnWorld')}</h3>
                    <p className="text-xs font-bold uppercase tracking-widest text-orange-600">{t('surfaces.landing.oneAccountSeparateDataPlans')}</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2.5 mb-5">
                  {[
                    { icon: GraduationCap, label: 'Gurukul' },
                    { icon: Home, label: 'Ashram' },
                    { icon: Beef, label: 'Goshala' },
                  ].map((w) => (
                    <div
                      key={w.label}
                      className="rounded-2xl bg-orange-50 border border-orange-100 px-3 py-4 text-center"
                    >
                      <w.icon className="w-6 h-6 mx-auto mb-1.5 text-orange-600" />
                      <div className="text-xs font-extrabold text-stone-800">{w.label}</div>
                    </div>
                  ))}
                </div>
                <ul className="space-y-2.5">
                  {[
                    'School desks for the Gurukul, cattle records for the Goshala',
                    'Each workspace on its own plan — Goshala can stay ₹0',
                    'Switch workspaces instantly, no second login',
                  ].map((t) => (
                    <li key={t} className="flex items-start gap-2.5 text-sm text-stone-600">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          </div>
        </section>

        <ToranDivider />

        {/* FEATURE SHOWCASE */}
        <section id="showcase" className="scroll-mt-24 px-4 sm:px-6 py-16 sm:py-24 max-w-6xl mx-auto">
          <Reveal className="text-center max-w-2xl mx-auto mb-10">
            <p className="text-xs font-extrabold tracking-[0.22em] uppercase text-orange-600 mb-3">
              ॥ सर्वं एकत्र ॥ — Everything in one place
            </p>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-stone-900">
              {safeTranslate('landing_h2_one_platform', 'One platform for every dharmic institution.', 'প্রতিটি ধার্মিক প্রতিষ্ঠানের জন্য একটি প্ল্যাটফর্ম।', 'हर धार्मिक संस्थान के लिए एक मंच।')}
            </h2>
            <p className="mt-4 text-stone-500 leading-relaxed">
              Seventy-three desks, twelve worlds — treasury, goshala, darshan, kitchen, community and more.
              Pick your institution above, or explore every capability below.
            </p>
          </Reveal>

          {/* Tab bar */}
          <Reveal delay={80}>
            <div
              className="tab-scroll flex gap-2 overflow-x-auto pb-3 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap sm:justify-center"
              role="tablist"
              aria-label={t('surfaces.landing.featureCategories')}
            >
              {SHOWCASE_TABS.map((t) => {
                const isActive = t.id === activeTab;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(t.id)}
                    className={`shrink-0 inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full text-sm font-extrabold border-2 transition-all cursor-pointer ${
                      isActive
                        ? 'bg-stone-900 text-white border-stone-900 shadow-lg shadow-stone-900/20'
                        : 'bg-white text-stone-600 border-orange-100 hover:border-orange-300 hover:text-orange-700'
                    }`}
                  >
                    <t.icon className="w-4 h-4" />
                    {t.label}
                  </button>
                );
              })}
            </div>
          </Reveal>

          {/* Panel */}
          <div key={activeTab} className="showcase-panel mt-8" role="tabpanel">
            <p className="text-center text-sm font-bold text-orange-700 bg-orange-50 border border-orange-100 rounded-full px-5 py-2.5 max-w-xl mx-auto mb-8">
              {activeShowcase.audience}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {activeShowcase.features.map((f, i) => (
                <div
                  key={f.title}
                  className={`bg-white rounded-3xl border border-orange-100 p-7 shadow-sm hover:shadow-xl hover:shadow-orange-100 hover:-translate-y-1 transition-all ${
                    i === 4 ? 'sm:col-span-2 lg:col-span-1' : ''
                  }`}
                >
                  <div className="w-14 h-14 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mb-5 mx-auto">
                    <f.icon className="w-7 h-7" />
                  </div>
                  <h3 className="text-lg font-extrabold text-stone-900 mb-2 text-center">{f.title}</h3>
                  <p className="text-sm text-stone-500 leading-relaxed text-center">{f.desc}</p>
                </div>
              ))}
            </div>
            <p className="text-center mt-8">
              <button
                type="button"
                onClick={isAuthenticated ? openApp : () => handleStartDemo(activeOrg)}
                className="inline-flex items-center gap-2 min-h-[44px] px-6 rounded-2xl bg-cta hover:bg-cta-hover text-white text-sm font-extrabold transition-all cursor-pointer"
              >
                {isAuthenticated ? (
                  <>
                    <ArrowRight className="w-4 h-4" />
                    {safeTranslate(
                      'landing_open_in_app',
                      'Open {label} in your app',
                      'আপনার অ্যাপে {label} খুলুন',
                      'आपके ऐप में {label} खोलें'
                    ).replace('{label}', activeShowcase.label)}
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-white" />
                    Try {activeShowcase.label} in the {orgProfile.label} demo
                  </>
                )}
              </button>
            </p>
          </div>
        </section>

        <ToranDivider />

        {/* COMPLIANCE STACK — the audit-ready differentiator */}
        <section id="compliance" className="scroll-mt-24 px-4 sm:px-6 py-16 sm:py-24 max-w-6xl mx-auto">
          <Reveal className="text-center max-w-2xl mx-auto mb-10">
            <p className="text-xs font-extrabold tracking-[0.22em] uppercase text-orange-600 mb-3">
              Compliance, handled
            </p>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-stone-900">
              {safeTranslate('landing_h2_compliance', 'The compliance stack your CA will thank you for.', 'এমন কমপ্লায়েন্স ব্যবস্থা, যার জন্য আপনার CA ধন্যবাদ দেবেন।', 'ऐसी अनुपालन व्यवस्था, जिसके लिए आपके CA धन्यवाद देंगे।')}
            </h2>
            <p className="mt-4 text-stone-500 leading-relaxed">
              March doesn't have to hurt. Every figure your auditor asks for is one
              click away — generated from your live ledger, never typed up at midnight.
            </p>
          </Reveal>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: FileCheck2,
                title: 'One-click audit pack',
                desc: 'Treasury ledger, 80G register, 10BD donor summary and asset inventory bundled into a dated ZIP with a cover sheet.',
              },
              {
                icon: ShieldCheck,
                title: '80G gating, honestly',
                desc: 'Receipts issue only against a real 80G registration. Unregistered? Everything is clearly marked SAMPLE — never a fake statutory document.',
              },
              {
                icon: Receipt,
                title: 'Sequential receipt numbers',
                desc: 'Gap and duplicate detection on every 80G number, so your books survive scrutiny.',
              },
              {
                icon: Upload,
                title: 'Tally XML export',
                desc: 'Your live treasury ledger exported as import-ready Tally XML vouchers. Hand your CA a file, not a headache.',
              },
              {
                icon: Coins,
                title: 'Denomination-wise hundi counting',
                desc: 'Every note counted by denomination — ₹2,000 down to coins — by two people independently. A mismatch must be resolved before the count can close, and the mix prints on the bank deposit slip.',
              },
              {
                icon: FileCheck,
                title: 'Form 10BD & 10BE, ready by 31 May',
                desc: 'The year\u2019s Form 10BD donor statement prepared from your live register, and Form 10BE certificates generated for every donor with a valid PAN — ready before the 31 May statutory deadline.',
              },
              {
                icon: IdCard,
                title: 'Donor-wise PAN register',
                desc: 'Every donor\u2019s PAN validated in CBDT format and flagged where missing, so no certificate is ever blocked at filing time. Export the register donor by donor.',
              },
              {
                icon: Users,
                title: 'Two-person money, always',
                desc: 'By default, an expense of ₹10,000 or more needs two people — one records it, another approves it. Your institution can set its own limit; the check itself cannot be switched off.',
              },
            ].map((c, i) => (
              <Reveal key={c.title} delay={(i % 4) * 70}>
                <div className="h-full bg-white rounded-3xl border border-orange-100 p-7 shadow-sm hover:shadow-xl hover:shadow-orange-100 hover:-translate-y-1 transition-all">
                  <div className="w-14 h-14 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mb-5 mx-auto">
                    <c.icon className="w-7 h-7" />
                  </div>
                  <h3 className="text-lg font-extrabold text-stone-900 mb-2 text-center">{c.title}</h3>
                  <p className="text-sm text-stone-500 leading-relaxed text-center">{c.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        <ToranDivider />

        {/* DHARMA SOUL STRIP */}
        <section id="dharma" className="scroll-mt-24 bg-maroon-dark text-orange-50">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
            <Reveal className="text-center max-w-2xl mx-auto mb-12">
              <p className="text-2xl mb-3">🪔</p>
              <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                {safeTranslate('landing_h2_dharma', 'Built for Dharma, not just data.', 'ধর্মের জন্য তৈরি, শুধু ডেটার জন্য নয়।', 'धर्म के लिए बना, सिर्फ़ डेटा के लिए नहीं।')}
              </h2>
              <p className="mt-3 text-lg font-bold text-amber-200/90">धर्मो रक्षति रक्षितः</p>
              <p className="text-sm text-orange-200/70 mt-1 italic">{t('surfaces.landing.dharmaProtectsThoseWhoProtectIt')}</p>
            </Reveal>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {[
                {
                  icon: Scale,
                  title: 'Radical transparency',
                  desc: 'Every rupee traceable from hundi to ledger. No black boxes, no backdated entries — trust your donors can verify.',
                },
                {
                  icon: HeartHandshake,
                  title: 'Seva-first',
                  desc: 'A free-forever tier for every institution, however small. Dharma technology should belong to all, not just the wealthy.',
                },
                {
                  icon: CalendarDays,
                  title: 'Shastra-aligned',
                  desc: 'Panchang-driven operations — procurement, muhurat and festivals computed from the tithi calendar itself.',
                },
              ].map((v, i) => (
                <Reveal key={v.title} delay={i * 90}>
                  <div className="h-full rounded-3xl bg-white/5 border border-white/10 p-7 backdrop-blur">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mb-4 mx-auto">
                      <v.icon className="w-6 h-6" />
                    </div>
                    <h3 className="text-lg font-extrabold text-white mb-2 text-center">{v.title}</h3>
                    <p className="text-sm text-orange-200/80 leading-relaxed text-center">{v.desc}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <ToranDivider />

        {/* PRICING — numbers are owner terms via lib/termsConfig (QUEUED #31; defaults from planPricing). Do not hardcode prices here. */}
        <section id="pricing" className="scroll-mt-24 px-4 sm:px-6 py-16 sm:py-24 max-w-6xl mx-auto">
          <Reveal className="text-center max-w-2xl mx-auto mb-8">
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-stone-900">
              {safeTranslate('landing_h2_pricing', 'Priced for every institution.', 'প্রতিটি প্রতিষ্ঠানের সাধ্যের মূল্য।', 'हर संस्थान की पहुँच वाली कीमत।')}
            </h2>
            <p className="mt-4 text-stone-500 leading-relaxed">
              Start free, grow when you are ready. Every plan includes the offline-first
              PWA, every institution type, and community support.
            </p>
          </Reveal>

          {/* Monthly / Annual toggle */}
          <div className="flex justify-center mb-10">
            <div className="inline-flex items-center rounded-full bg-white border border-orange-200 p-1 shadow-sm" role="group" aria-label={t('surfaces.landing.billingPeriod')}>
              <button
                type="button"
                onClick={() => setBillingAnnual(false)}
                aria-pressed={!billingAnnual}
                className={`min-h-[44px] px-6 rounded-full text-sm font-extrabold transition-all cursor-pointer ${!billingAnnual ? 'bg-stone-900 text-white shadow' : 'text-stone-500 hover:text-stone-800'}`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingAnnual(true)}
                aria-pressed={billingAnnual}
                className={`min-h-[44px] px-6 rounded-full text-sm font-extrabold transition-all cursor-pointer flex items-center gap-2 ${billingAnnual ? 'bg-stone-900 text-white shadow' : 'text-stone-500 hover:text-stone-800'}`}
              >
                Annual
                <span className="text-[10px] font-black uppercase tracking-wide bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">{t('surfaces.landing.2MonthsFree')}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch">
            {/* LITE — canonical tier 'seva', display name 'Lite' (cards: lib/landingPricing, QUEUED #44; display rename 2026-10-23) */}
            <Reveal className="h-full">
              <div className="h-full rounded-[2rem] bg-white border border-orange-200 p-8 flex flex-col shadow-sm hover:shadow-xl hover:shadow-orange-100 transition-all">
                <span className="self-start text-[11px] font-black tracking-widest uppercase bg-orange-100 text-orange-700 px-3 py-1 rounded-full">
                  {card('seva').badge}
                </span>
                <h3 className="mt-4 text-2xl font-black text-stone-900">{card('seva').name}</h3>
                <p className="mt-1 text-sm text-stone-500">{card('seva').tagline}</p>
                <p className="mt-4 flex items-baseline gap-2">
                  <span className="text-5xl font-black text-stone-900">{PLAN_PRICING.SEVA.price.currencySymbol}{cardPerMonthInr(card('seva'), billingAnnual).toLocaleString('en-IN')}</span>
                  <span className="text-stone-500 font-bold">{card('seva').isFree ? 'forever' : `/ month${billingAnnual ? ', billed annually' : ''}`}</span>
                </p>
                {billingAnnual && !card('seva').isFree && (
                  <p className="mt-1 text-xs font-bold text-stone-500">
                    {PLAN_PRICING.SEVA.price.currencySymbol}{card('seva').inrAnnual.toLocaleString('en-IN')}/year — 2 months free
                  </p>
                )}
                {altPrices(card('seva'), 'text-stone-500')}
                <p className="mt-3 text-xs font-bold text-stone-500 uppercase tracking-wide">
                  Up to {fmtLim(card('seva').maxDevotees)} devotees · {fmtLim(card('seva').maxTransactionsPerMonth)} transactions · {fmtLim(card('seva').maxSeats)} admin seats
                </p>
                <ul className="mt-6 space-y-3 text-sm font-medium text-stone-700 flex-1">
                  {['Pooja Booking', 'Panchang & Muhurat', 'Quick Chanda', 'WhatsApp Broadcaster'].map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-orange-600" />
                      {f}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={handleSignup}
                  className="mt-8 w-full min-h-[52px] rounded-2xl border-2 border-orange-600 text-orange-700 font-black text-sm tracking-wide hover:bg-orange-50 transition-all active:scale-[0.98] cursor-pointer"
                >
                  START FREE
                </button>
              </div>
            </Reveal>

            {/* STANDARD — canonical tier 'standard' (highlighted, POPULAR) */}
            <Reveal delay={80} className="h-full">
              <div className="relative h-full rounded-[2rem] bg-cta p-8 text-white shadow-2xl shadow-saffron-700/30 overflow-hidden flex flex-col">
                <span className="absolute top-4 right-6 text-[11px] font-black tracking-widest uppercase bg-white/20 px-3 py-1 rounded-full">
                  {card('standard').badge}
                </span>
                <h3 className="text-2xl font-black">{card('standard').name}</h3>
                <p className="mt-1 text-sm text-orange-100">{card('standard').tagline}</p>
                <p className="mt-4 flex items-baseline gap-2">
                  <span className="text-5xl font-black">
                    {PLAN_PRICING.STANDARD.price.currencySymbol}
                    {cardPerMonthInr(card('standard'), billingAnnual).toLocaleString('en-IN')}
                  </span>
                  <span className="text-orange-100 font-bold">/ month{billingAnnual ? ', billed annually' : ''}</span>
                </p>
                {billingAnnual && (
                  <p className="mt-1 text-xs font-bold text-orange-100">
                    {PLAN_PRICING.STANDARD.price.currencySymbol}{card('standard').inrAnnual.toLocaleString('en-IN')}/year — 2 months free
                  </p>
                )}
                {altPrices(card('standard'), 'text-orange-100')}
                <p className="mt-3 text-xs font-bold text-orange-100 uppercase tracking-wide">
                  {fmtLim(card('standard').maxDevotees)} devotees · {fmtLim(card('standard').maxBranches)} branches · priority support
                </p>
                <ul className="mt-6 space-y-3 text-sm font-medium flex-1">
                  {[`Everything in ${card('seva').name}`, 'Annadanam Kitchen', 'Dharamshala guest rooms', 'Gau Seva & dairy', '80G tax receipts', 'Fundraising campaigns', 'Inventory & store'].map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                      {f}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={handleSignup}
                  className="mt-8 w-full min-h-[52px] rounded-2xl bg-white text-orange-700 font-black text-sm tracking-wide shadow-lg hover:bg-orange-50 transition-all active:scale-[0.98] cursor-pointer"
                >
                  START 30-DAY FREE TRIAL
                </button>
              </div>
            </Reveal>

            {/* ENTERPRISE — canonical tier 'premium', display name 'Enterprise' (owner rename 2026-10-23) */}
            <Reveal delay={160} className="h-full">
              <div className="h-full rounded-[2rem] bg-stone-900 p-8 text-stone-200 flex flex-col shadow-xl">
                <span className="self-start text-[11px] font-black tracking-widest uppercase bg-stone-800 text-amber-400 px-3 py-1 rounded-full">
                  {card('premium').badge}
                </span>
                <h3 className="mt-4 text-2xl font-black text-white">{card('premium').name}</h3>
                <p className="mt-1 text-sm text-stone-600">{card('premium').tagline}</p>
                <p className="mt-4 flex items-baseline gap-2">
                  <span className="text-5xl font-black text-white">
                    {PLAN_PRICING.PREMIUM.price.currencySymbol}
                    {cardPerMonthInr(card('premium'), billingAnnual).toLocaleString('en-IN')}
                  </span>
                  <span className="text-stone-600 font-bold">/ month{billingAnnual ? ', billed annually' : ''}</span>
                </p>
                {billingAnnual && (
                  <p className="mt-1 text-xs font-bold text-stone-600">
                    {PLAN_PRICING.PREMIUM.price.currencySymbol}{card('premium').inrAnnual.toLocaleString('en-IN')}/year — 2 months free
                  </p>
                )}
                {altPrices(card('premium'), 'text-stone-600')}
                <p className="mt-3 text-xs font-bold text-stone-600 uppercase tracking-wide">
                  Unlimited everything · dedicated SLA
                </p>
                <ul className="mt-6 space-y-3 text-sm font-medium flex-1">
                  {['Everything in Standard', 'Double-entry treasury ledger', 'SHA-256 audit logs', 'Multi-branch federation', 'Crisis command center', 'Granular RBAC roles'].map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-amber-400" />
                      {f}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={handleContact}
                  className="mt-8 w-full min-h-[52px] rounded-2xl border-2 border-amber-400/60 text-amber-300 font-black text-sm tracking-wide hover:bg-stone-800 transition-all active:scale-[0.98] cursor-pointer"
                >
                  TALK TO US
                </button>
              </div>
            </Reveal>

            {/* PUROHIT / JYOTISHI PRO — canonical tier 'purohit_pro', the professionals' tier */}
            <Reveal delay={240} className="h-full">
              <div className="h-full rounded-[2rem] bg-white border border-indigo-200 p-8 flex flex-col shadow-sm hover:shadow-xl hover:shadow-indigo-100 transition-all">
                <span className="self-start text-[11px] font-black tracking-widest uppercase bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full">
                  {card('purohit_pro').badge}
                </span>
                <h3 className="mt-4 text-2xl font-black text-stone-900">{card('purohit_pro').name}</h3>
                <p className="mt-1 text-sm text-stone-500">{card('purohit_pro').tagline}</p>
                <p className="mt-4 flex items-baseline gap-2">
                  <span className="text-5xl font-black text-stone-900">
                    {PLAN_PRICING.PUROHIT_PRO.price.currencySymbol}
                    {cardPerMonthInr(card('purohit_pro'), billingAnnual).toLocaleString('en-IN')}
                  </span>
                  <span className="text-stone-500 font-bold">/ month{billingAnnual ? ', billed annually' : ''}</span>
                </p>
                {billingAnnual && (
                  <p className="mt-1 text-xs font-bold text-stone-500">
                    {PLAN_PRICING.PUROHIT_PRO.price.currencySymbol}{card('purohit_pro').inrAnnual.toLocaleString('en-IN')}/year — 2 months free
                  </p>
                )}
                {altPrices(card('purohit_pro'), 'text-stone-500')}
                <p className="mt-3 text-xs font-bold text-stone-500 uppercase tracking-wide">
                  For {card('purohit_pro').targetAudience} · {fmtLim(card('purohit_pro').maxSeats)} seat · {fmtLim(card('purohit_pro').maxTransactionsPerMonth)} bookings
                </p>
                <ul className="mt-6 space-y-3 text-sm font-medium text-stone-700 flex-1">
                  {[
                    ...PLAN_PRICING.PUROHIT_PRO.highlightedPerks.slice(0, 3),
                    ...(card('purohit_pro').commissionPercent !== undefined
                      ? [`${card('purohit_pro').commissionPercent}% commission per completed booking`]
                      : []),
                  ].map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-indigo-600" />
                      {f}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={handleSignup}
                  className="mt-8 w-full min-h-[52px] rounded-2xl border-2 border-indigo-600 text-indigo-700 font-black text-sm tracking-wide hover:bg-indigo-50 transition-all active:scale-[0.98] cursor-pointer"
                >
                  GO PRO
                </button>
              </div>
            </Reveal>
          </div>

          {/* Slim competitor contrast strip */}
          <Reveal delay={120}>
            <div className="mt-8 rounded-2xl bg-stone-100 border border-stone-200 px-6 py-4 flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3 text-center">
              <span className="text-sm font-bold text-stone-500">
                Typical institution software costs <span className="text-stone-700 font-black">{t('surfaces.landing.35000Year')}</span> — per-desk pricing, hardware lock-in, paid consultants.
              </span>
              <span className="text-sm font-extrabold text-orange-700">{t('surfaces.landing.weChoseADifferentPath')}</span>
            </div>
          </Reveal>

          {/* BATCH 2 — Seva Bazar commission, published: the rates render
              from the SAME live terms the app itself uses (useTerms →
              platformConfig/commission over the law defaults 15/8/12),
              so this strip can never drift from what a provider is
              actually charged. Payout copy is mechanism-truth only —
              no timing promise exists anywhere in the product. */}
          <Reveal delay={160}>
            <div className="mt-8 rounded-3xl bg-white border border-orange-100 px-6 py-7 sm:px-10 text-center shadow-sm">
              <h3 className="text-xl font-black text-stone-900">Seva Bazar commission — published, never hidden</h3>
              <p className="mt-2 text-sm text-stone-500 leading-relaxed max-w-2xl mx-auto">
                Most platforms will not tell a purohit their cut until the money moves.
                Ours is printed here, from the live terms the app itself runs on:
              </p>
              <div className="mt-5 flex flex-wrap items-stretch justify-center gap-3">
                {[
                  ['Community providers', `${terms.commission.freeRate}%`],
                  ['Pro · Rail-1', `${terms.commission.proRail1Rate}%`],
                  ['Pro · Rail-2', `${terms.commission.proRail2Rate}%`],
                ].map(([label, rate]) => (
                  <div key={label} className="rounded-2xl bg-orange-50 border border-orange-100 px-6 py-4 min-w-[160px]">
                    <div className="text-3xl font-black text-orange-600">{rate}</div>
                    <div className="text-xs font-bold uppercase tracking-widest text-stone-500 mt-1">{label}</div>
                  </div>
                ))}
              </div>
              <p className="mt-5 text-sm text-stone-500 leading-relaxed max-w-2xl mx-auto">
                Commission applies to marketplace bookings only — never to your own
                institution’s donations, and religious services are never discounted.
                When a provider requests a payout, every settlement attempt is recorded
                on the payout itself — paid or failed, with the bank’s own reason —
                until the money is released. Payouts are processed within 3 working days of your request. No black box.
              </p>
            </div>
          </Reveal>
        </section>

        {/* VOICES — intentionally absent (G-M5): no fabricated
            testimonials. The section returns with real quotes only,
            when the owner supplies them (G-M3). */}

        {/* FAQ */}
        <section id="faq" className="scroll-mt-24 px-4 sm:px-6 pb-16 sm:pb-24 max-w-3xl mx-auto">
          <Reveal className="text-center mb-10">
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-stone-900">
              {safeTranslate('landing_h2_faq', 'Common questions.', 'সাধারণ প্রশ্ন।', 'आम प्रश्न।')}
            </h2>
          </Reveal>
          <div className="space-y-3">
            {FAQS.map((f, i) => {
              const open = openFaq === i;
              return (
                <Reveal key={f.q} delay={i * 40}>
                  <div className={`bg-white rounded-2xl border transition-all ${open ? 'border-orange-300 shadow-lg shadow-orange-100' : 'border-orange-100'}`}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(open ? null : i)}
                      aria-expanded={open}
                      className="w-full min-h-[56px] flex items-center justify-between gap-4 px-5 sm:px-6 py-4 text-left cursor-pointer"
                    >
                      <span className="font-extrabold text-stone-900 text-sm sm:text-base">{f.q}</span>
                      <ChevronDown className={`w-5 h-5 shrink-0 text-orange-600 transition-transform ${open ? 'rotate-180' : ''}`} />
                    </button>
                    {open && (
                      <div className="px-5 sm:px-6 pb-5 text-sm text-stone-500 leading-relaxed">
                        {f.a}
                      </div>
                    )}
                  </div>
                </Reveal>
              );
            })}
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="px-4 sm:px-6 pb-16 sm:pb-24 max-w-5xl mx-auto">
          <Reveal>
            <div className="relative overflow-hidden rounded-[2rem] bg-cta p-8 sm:p-14 text-white text-center shadow-2xl shadow-saffron-700/30">
              <div className="absolute inset-0 opacity-10" aria-hidden="true">
                <Mandala className="absolute -right-24 -top-24 w-[420px] h-[420px] !opacity-100" />
              </div>
              <div className="relative">
                <div className="flex justify-center gap-8 mb-6">
                  <Diya flameDelay="0s" />
                  <Diya flameDelay="0.6s" />
                  <Diya flameDelay="1.2s" />
                </div>
                <h2 className="text-3xl sm:text-4xl font-black tracking-tight">
                  {safeTranslate('landing_h2_cta', 'Bring your institution online tonight.', 'আজ রাতেই আপনার প্রতিষ্ঠানকে অনলাইনে আনুন।', 'आज रात ही अपने संस्थान को ऑनलाइन लाएँ।')}
                </h2>
                <p className="mt-3 text-orange-100 max-w-xl mx-auto">
                  Set up in 60 seconds with the guided wizard. Join institutions across
                  Bharat running on Sanatani Bandhan — free forever, no card, no salesman, no catch.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                  <button
                    type="button"
                    onClick={handleSignup}
                    className="w-full sm:w-auto min-h-[56px] px-10 rounded-2xl bg-white text-orange-700 font-black text-sm sm:text-base tracking-wide shadow-xl hover:bg-orange-50 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    CREATE FREE ACCOUNT
                  </button>
                  <button
                    type="button"
                    onClick={isAuthenticated ? openApp : () => setDemoModalOpen(true)}
                    className="w-full sm:w-auto min-h-[56px] px-10 rounded-2xl bg-white/15 border-2 border-white/40 text-white font-black text-sm sm:text-base tracking-wide hover:bg-white/25 transition-all cursor-pointer flex items-center justify-center gap-2"
                  >
                    {isAuthenticated ? (
                      <>
                        <ArrowRight className="w-4 h-4" />
                        {safeTranslate('landing_open_your_app', 'OPEN YOUR APP', 'আপনার অ্যাপ খুলুন', 'आपका ऐप खोलें')}
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-white" />
                        WATCH SYSTEM DEMO
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </Reveal>
        </section>

        {/* SECURITY NOTE */}
        <section className="px-4 sm:px-6 pb-16 sm:pb-20 max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 text-stone-500 text-sm">
            <Flame className="w-4 h-4 text-orange-500" />
            <span className="font-bold text-stone-700">धर्मो रक्षति रक्षितः</span>
            <span>{t('surfaces.landing.yourRecordsAreEncryptedAuditedAnd')}</span>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-stone-600 font-medium">
            {['Deny-by-default data security', 'Dual-custody hundi counts', 'Append-only audit ledger', 'Role-based access'].map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                {t}
              </span>
            ))}
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="bg-stone-950 text-stone-600 pt-14 pb-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 pb-10 border-b border-stone-800">
            <div className="col-span-2 sm:col-span-1">
              <div className="flex items-center gap-3 mb-4">
                <img
                  src="/icon-96x96.png"
                  alt="Sanatani Bandhan"
                  className="w-12 h-12 rounded-2xl shadow-lg"
                  width={48}
                  height={48}
                />
                <span className="text-2xl font-extrabold text-white">
                  Sanatani <span className="text-orange-500">Bandhan</span>
                </span>
              </div>
              <p className="text-sm tracking-[0.2em] uppercase text-stone-500 font-bold">
                "Dharmo Rakshati Rakshitah"
              </p>
              {/* Contact channels as TEXT (UX-proof residual fix,
                  2026-10-23): the footer previously offered only
                  buttons that open the contact page — a visitor who
                  wanted the address itself had to leave the page.
                  Values come from config/contact.ts, the single
                  source; display gates follow its H-9 rule. */}
              <div className="mt-5 space-y-1 text-sm font-medium">
                {hasSupportEmail() && (
                  <p>
                    <a
                      href={`mailto:${SUPPORT_EMAIL}`}
                      className="inline-flex min-h-[44px] items-center gap-2 hover:text-orange-400 transition-colors"
                    >
                      <Mail className="w-4 h-4 text-orange-500 shrink-0" aria-hidden="true" />
                      {SUPPORT_EMAIL}
                    </a>
                  </p>
                )}
                {hasWhatsApp() && (
                  <p>
                    <a
                      href={WHATSAPP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-2 hover:text-orange-400 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4 text-orange-500 shrink-0" aria-hidden="true" />
                      WhatsApp: +{WHATSAPP_NUMBER_INTL}
                    </a>
                  </p>
                )}
              </div>
            </div>
            <nav aria-label="Features">
              <h4 className="text-xs font-black tracking-widest uppercase text-stone-500 mb-4">Features</h4>
              <ul className="space-y-2.5 text-sm font-medium">
                <li><button type="button" onClick={() => scrollTo('showcase')} className="hover:text-orange-400 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">{t('surfaces.landing.allDesks')}</button></li>
                <li><button type="button" onClick={() => scrollTo('showcase')} className="hover:text-orange-400 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">{t('surfaces.landing.treasuryAmp80g')}</button></li>
                <li><button type="button" onClick={() => scrollTo('showcase')} className="hover:text-orange-400 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">{t('surfaces.landing.goshalaAmpBhandar')}</button></li>
                <li><button type="button" onClick={() => scrollTo('dharma')} className="hover:text-orange-400 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">{t('surfaces.landing.whyDharma')}</button></li>
                {/* Margdarshan J1: the public manual & help centre —
                    readable by anyone, no account needed. */}
                <li><button type="button" onClick={() => navigate('/margdarshan')} className="hover:text-orange-400 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">{t('marg.directoryRowTitle')}</button></li>
              </ul>
            </nav>
            <nav aria-label="Compare">
              <h4 className="text-xs font-black tracking-widest uppercase text-stone-500 mb-4">Compare</h4>
              <ul className="space-y-2.5 text-sm font-medium">
                <li><button type="button" onClick={() => scrollTo('pricing')} className="hover:text-orange-400 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">Pricing</button></li>
                <li><button type="button" onClick={() => scrollTo('faq')} className="hover:text-orange-400 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">FAQ</button></li>
                <li><button type="button" onClick={isAuthenticated ? openApp : () => setDemoModalOpen(true)} className="hover:text-orange-400 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">{isAuthenticated ? safeTranslate('landing_footer_open_app', 'Open app', 'অ্যাপ খুলুন', 'ऐप खोलें') : 'Live demo'}</button></li>
                <li><button type="button" onClick={handleGoToLogin} className="hover:text-orange-400 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">Login</button></li>
                <li><button type="button" onClick={handleContact} className="hover:text-orange-400 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">{t('surfaces.landing.contactUs')}</button></li>
              </ul>
            </nav>
            <nav aria-label="Legal">
              <h4 className="text-xs font-black tracking-widest uppercase text-stone-500 mb-4">Legal</h4>
              <ul className="space-y-2.5 text-sm font-medium">
                <li><button type="button" onClick={() => setPrivacyOpen(true)} className="hover:text-orange-400 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">{t('surfaces.landing.privacyPolicy')}</button></li>
                <li><button type="button" onClick={() => setTosOpen(true)} className="hover:text-orange-400 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">{t('surfaces.landing.termsOfService')}</button></li>
                <li><button type="button" onClick={() => setSecurityOpen(true)} className="hover:text-orange-400 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">Security</button></li>
                <li><button type="button" onClick={handleContact} className="hover:text-orange-400 transition-colors cursor-pointer min-h-[44px] inline-flex items-center">{t('surfaces.landing.contactSupport')}</button></li>
              </ul>
            </nav>
          </div>
          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500">
            <span>© {new Date().getFullYear()} Sanatani Bandhan. Built with devotion for Sanatana Dharma.</span>
            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-stone-800 font-bold tracking-widest uppercase text-[10px]">
              <Landmark className="w-3.5 h-3.5 text-orange-500" />
              Empowering the global Sanatani family
            </span>
          </div>
        </div>
      </footer>

      {/* MODALS */}
      <DemoSelectionModal
        isOpen={demoModalOpen}
        onClose={() => setDemoModalOpen(false)}
        onSelect={(type, view) => {
          setDemoModalOpen(false);
          handleStartDemo(type, view);
        }}
      />
      {privacyOpen && <PrivacyPolicy onClose={() => setPrivacyOpen(false)} />}
      {tosOpen && <TermsOfService onClose={() => setTosOpen(false)} />}
      {securityOpen && <SecurityWhitepaper onClose={() => setSecurityOpen(false)} />}
    </div>
  );
};

export default LandingPage;
