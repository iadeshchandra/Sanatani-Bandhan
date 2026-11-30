import React, { useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Check,
  Clock,
  GraduationCap,
  Languages,
  Landmark,
  Receipt,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
  WifiOff,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PublicLanguageButton } from '../components/public/PublicLanguageButton';
import { captureOppref, initOpenAiAds, trackOpenAiEvent } from '../lib/openaiAds';
import { useLanguage } from '../context/LanguageContext';

/**
 * ForInstitutionsPage — the public landing page for ChatGPT Ads
 * traffic (/for-institutions).
 *
 * This page exists for one conversation: a trustee, secretary or
 * school administrator who just asked an AI how to run their
 * institution's donations, accounts and members without paper
 * registers — and clicked the sponsored card. So it answers, above
 * the fold and in plain language: what this is (institution
 * management software), who it is for (trusts, schools, charities
 * and non-profits of every kind — never one institution type only),
 * what it costs, and the single next step.
 *
 * There is exactly ONE call to action on this page: the institution
 * inquiry at /contact. No demo, no marketplace, no second funnel —
 * ad traffic converts or it leaves, and measurement (src/lib/
 * openaiAds.ts) counts the inquiry as `lead_created` on /contact.
 *
 * On mount the page captures the OpenAI click reference (`oppref`)
 * and fires the standard `page_viewed` event. Both are no-ops until
 * a real Pixel ID is configured (see openaiAds.ts) — nothing here
 * fakes a signal.
 */

const CAPABILITIES: Array<{
  icon: React.ReactNode;
  title: string;
  body: string;
}> = [
  {
    icon: <Receipt className="w-6 h-6" />,
    title: 'cap0_title',
    body: 'cap0_body',
  },
  {
    icon: <Wallet className="w-6 h-6" />,
    title: 'cap1_title',
    body: 'cap1_body',
  },
  {
    icon: <ShieldCheck className="w-6 h-6" />,
    title: 'cap2_title',
    body: 'cap2_body',
  },
  {
    icon: <Users className="w-6 h-6" />,
    title: 'cap3_title',
    body: 'cap3_body',
  },
  {
    icon: <GraduationCap className="w-6 h-6" />,
    title: 'cap4_title',
    body: 'cap4_body',
  },
  {
    icon: <WifiOff className="w-6 h-6" />,
    title: 'cap5_title',
    body: 'cap5_body',
  },
  {
    icon: <Languages className="w-6 h-6" />,
    title: 'cap6_title',
    body: 'cap6_body',
  },
  {
    icon: <Smartphone className="w-6 h-6" />,
    title: 'cap7_title',
    body: 'cap7_body',
  },
];

const FAQS: Array<{ q: string; a: string }> = [
  {
    q: 'ifaq0_q',
    a: 'ifaq0_a',
  },
  {
    q: 'ifaq1_q',
    a: 'ifaq1_a',
  },
  {
    q: 'ifaq2_q',
    a: 'ifaq2_a',
  },
  {
    q: 'ifaq3_q',
    a: 'ifaq3_a',
  },
  {
    q: 'ifaq4_q',
    a: 'ifaq4_a',
  },
  {
    q: 'ifaq5_q',
    a: 'ifaq5_a',
  },
  {
    q: 'ifaq6_q',
    a: 'ifaq6_a',
  },
];

const ContactCta: React.FC<{ label?: string; dark?: boolean }> = ({
  label = 'ctaDefault',
  dark = false,
}) => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  return (
    <button
      type="button"
      onClick={() => navigate('/contact')}
      className={`inline-flex items-center justify-center gap-2 min-h-[56px] px-8 rounded-2xl font-black text-sm sm:text-base tracking-wide transition-all cursor-pointer ${
        dark
          ? 'bg-white text-stone-900 hover:bg-orange-50'
          : 'bg-gradient-to-r from-orange-600 to-amber-500 text-white shadow-xl shadow-orange-500/30 hover:from-orange-500 hover:to-amber-400 active:scale-[0.98]'
      }`}
    >
      {t(`surfaces.institutions.${label}`)}
      <ArrowRight className="w-4 h-4" />
    </button>
  );
};

export const ForInstitutionsPage: React.FC = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();

  useEffect(() => {
    document.title = 'For Institutions · Sanatani Bandhan';
    // ChatGPT Ads measurement: capture the click reference first so
    // the later /contact inquiry can be attributed, then count the view.
    captureOppref();
    initOpenAiAds();
    trackOpenAiEvent('page_viewed', { type: 'page', plan_id: 'for-institutions' });
    return () => {
      document.title = 'Sanatani Bandhan | Dharmic Institution Management Platform';
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#FFF8F0] text-stone-900 flex flex-col font-sans selection:bg-orange-500 selection:text-temple-900">
      {/* HEADER — mirrors ContactPage chrome */}
      <header className="sticky top-0 z-40 bg-[#FFF8F0]/95 backdrop-blur-md border-b border-orange-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-[72px] flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 cursor-pointer"
            aria-label="Sanatani Bandhan home"
          >
            <img
              src="/icon-96x96.png"
              alt="Sanatani Bandhan"
              className="w-10 h-10 rounded-2xl shadow-md shadow-orange-500/25"
              width={40}
              height={40}
            />
            <span className="text-lg sm:text-xl font-extrabold tracking-tight">
              Sanatani <span className="text-orange-600">Bandhan</span>
            </span>
          </button>
          <div className="flex items-center gap-2 sm:gap-3">
            {/* WORLD-READY (Axis B): canonical 10-language switcher — the
                old <select> offered only 4 languages, was hidden on
                phones and stood ~28px tall (below the 44px floor). */}
            <PublicLanguageButton />
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="min-h-[44px] px-6 rounded-xl bg-cta hover:bg-cta-hover text-white text-sm font-extrabold tracking-wide transition-all cursor-pointer"
            >
              {t('surfaces.institutions.loginBtn')}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* HERO — what it is, who for, price, the one CTA. Above the fold. */}
        <section className="px-4 sm:px-6 pt-12 sm:pt-16 pb-12 text-center">
          <div className="max-w-3xl mx-auto">
            <p className="mb-6">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="inline-flex items-center gap-2 min-h-[44px] px-1 text-xs font-extrabold uppercase tracking-widest text-temple-500 hover:text-orange-600 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                {t('surfaces.institutions.backHome')}
              </button>
            </p>
            <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full border border-orange-200 bg-orange-50 text-orange-700 text-[11px] sm:text-xs font-extrabold tracking-[0.18em] uppercase mb-5">
              <Sparkles className="w-3.5 h-3.5" />
              {t('surfaces.institutions.heroBadge')}
            </div>
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-tight">
              {t('surfaces.institutions.heroTitleA')}{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-600 to-amber-500">
                {t('surfaces.institutions.heroTitleB')}
              </span>
            </h1>
            <p className="mt-5 text-stone-500 leading-relaxed max-w-2xl mx-auto">
              {t('surfaces.institutions.heroSub')}
            </p>
            <p className="mt-5 text-base sm:text-lg font-extrabold text-stone-800">
              {t('surfaces.institutions.heroPrice')}
            </p>
            <div className="mt-7">
              <ContactCta />
            </div>
            <p className="mt-4 flex items-center justify-center gap-2 text-xs text-temple-500">
              <Clock className="w-4 h-4 text-orange-500" />
              {t('surfaces.institutions.replyLine')}
            </p>
          </div>
        </section>

        {/* THE MONTH-END PAIN */}
        <section className="px-4 sm:px-6 pb-14">
          <div className="max-w-4xl mx-auto bg-white rounded-[2rem] border border-orange-100 shadow-xl shadow-orange-100/50 p-6 sm:p-10 text-left">
            <div className="flex items-start gap-4 mb-5">
              <div className="w-12 h-12 shrink-0 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center">
                <BookOpen className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-2xl font-black leading-snug">{t('surfaces.institutions.theMonthEndProblemEveryInstitution')}</h2>
                <p className="text-sm text-stone-500 mt-1">{t('surfaces.institutions.ifThisSoundsFamiliarThisPage')}</p>
              </div>
            </div>
            <ul className="space-y-3.5 text-stone-600 leading-relaxed">
              <li className="flex gap-3">
                <span className="mt-1 w-5 h-5 shrink-0 rounded-full bg-red-100 text-red-600 flex items-center justify-center text-xs font-black">!</span>
                {t('surfaces.institutions.pain0')}
              </li>
              <li className="flex gap-3">
                <span className="mt-1 w-5 h-5 shrink-0 rounded-full bg-red-100 text-red-600 flex items-center justify-center text-xs font-black">!</span>
                {t('surfaces.institutions.pain1')}
              </li>
              <li className="flex gap-3">
                <span className="mt-1 w-5 h-5 shrink-0 rounded-full bg-red-100 text-red-600 flex items-center justify-center text-xs font-black">!</span>
                {t('surfaces.institutions.pain2')}
              </li>
            </ul>
            <p className="mt-6 text-stone-700 leading-relaxed">
              {t('surfaces.institutions.painClosing')}
            </p>
          </div>
        </section>

        {/* WHAT IT REPLACES */}
        <section className="px-4 sm:px-6 pb-14 text-center">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-3xl font-black tracking-tight">{t('surfaces.institutions.whatItReplaces')}</h2>
            <p className="mt-3 text-stone-500 leading-relaxed max-w-2xl mx-auto">
              {t('surfaces.institutions.replacesSub')}
            </p>
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
              {[
                { from: 'rep0_from', to: 'rep0_to' },
                { from: 'rep1_from', to: 'rep1_to' },
                { from: 'rep2_from', to: 'rep2_to' },
              ].map((row) => (
                <div key={row.from} className="bg-white rounded-3xl border border-orange-100 p-6 shadow-sm">
                  <p className="text-xs font-extrabold uppercase tracking-widest text-temple-500 line-through decoration-orange-300 decoration-2">{t(row.from)}</p>
                  <p className="mt-3 text-sm text-stone-600 leading-relaxed">{t(row.to)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CAPABILITIES */}
        <section className="px-4 sm:px-6 pb-14">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-3xl font-black tracking-tight text-center">{t('surfaces.institutions.whatYourInstitutionGets')}</h2>
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {CAPABILITIES.map((cap) => (
                <div key={cap.title} className="bg-white rounded-3xl border border-orange-100 p-6 shadow-sm text-left">
                  <div className="w-12 h-12 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mb-4">
                    {cap.icon}
                  </div>
                  <h3 className="font-black">{t(cap.title)}</h3>
                  <p className="text-sm text-stone-500 mt-1.5 leading-relaxed">{t(cap.body)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* TRUST */}
        <section className="px-4 sm:px-6 pb-14">
          <div className="max-w-4xl mx-auto rounded-[2rem] p-6 sm:p-10 shadow-xl bg-gradient-to-br from-sanctum-ivory to-sanctum-sandal text-temple-900 text-left">
            <div className="flex items-start gap-4 mb-5">
              <div className="w-12 h-12 shrink-0 rounded-2xl bg-white/10 text-amber-700 flex items-center justify-center">
                <Landmark className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-2xl font-black leading-snug">{t('surfaces.institutions.builtSoTrustDoesNotDepend')}</h2>
                <p className="text-sm text-temple-600 mt-1">{t('surfaces.institutions.anInstitutionRunsOnTheTrust')}</p>
              </div>
            </div>
            <ul className="space-y-3 text-temple-700 leading-relaxed">
              {[
                'trust0',
                'trust1',
                'trust2',
                'trust3',
                'trust4',
              ].map((line) => (
                <li key={line.slice(0, 24)} className="flex gap-3">
                  <Check className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
                  <span className="text-sm sm:text-base">{t(line)}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* PRICING STRIP */}
        <section className="px-4 sm:px-6 pb-14">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-3xl font-black tracking-tight text-center">{t('surfaces.institutions.honestPricingInYourCurrency')}</h2>
            <p className="mt-3 text-stone-500 text-center">{t('surfaces.institutions.annualPlansIncludeTwoMonthsFree')}</p>
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
              <div className="bg-white rounded-3xl border border-orange-100 p-6 shadow-sm">
                <p className="text-xs font-extrabold uppercase tracking-widest text-temple-500">{t('surfaces.institutions.sevaFree')}</p>
                <p className="mt-2 text-3xl font-black">₹0 <span className="text-base font-bold text-temple-500">{t('surfaces.institutions.foreverSuffix')}</span></p>
                <p className="mt-3 text-sm text-stone-500 leading-relaxed">{t('surfaces.institutions.startFreeDonationsReceiptsAndMember')}</p>
              </div>
              <div className="bg-white rounded-3xl border-2 border-orange-400 p-6 shadow-xl shadow-orange-100/60 relative">
                <p className="text-xs font-extrabold uppercase tracking-widest text-orange-600">{t('surfaces.institutions.standardForMostInstitutions')}</p>
                <p className="mt-2 text-3xl font-black">₹499 <span className="text-base font-bold text-temple-500">{t('surfaces.institutions.monthSuffix')}</span></p>
                <p className="mt-2 text-sm font-bold text-stone-600">{t('surfaces.institutions.7006PerMonth4999')}</p>
                <p className="mt-3 text-sm text-stone-500 leading-relaxed">{t('surfaces.institutions.fullAccountsAndAuditTrailFees')}</p>
              </div>
              <div className="bg-white rounded-3xl border border-orange-100 p-6 shadow-sm">
                <p className="text-xs font-extrabold uppercase tracking-widest text-temple-500">{t('surfaces.institutions.premiumMultiBranch')}</p>
                <p className="mt-2 text-3xl font-black">₹1,999 <span className="text-base font-bold text-temple-500">{t('surfaces.institutions.monthSuffix')}</span></p>
                <p className="mt-2 text-sm font-bold text-stone-600">{t('surfaces.institutions.280024PerMonth19')}</p>
                <p className="mt-3 text-sm text-stone-500 leading-relaxed">{t('surfaces.institutions.unlimitedScaleAcrossBranchesWithThe')}</p>
              </div>
            </div>
            <div className="mt-8 text-center">
              <ContactCta label="ctaPlanFit" />
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="px-4 sm:px-6 pb-14">
          <div className="max-w-3xl mx-auto">
            <h2 className="text-3xl font-black tracking-tight text-center">{t('surfaces.institutions.questionsInstitutionsAskUs')}</h2>
            <div className="mt-8 space-y-4">
              {FAQS.map((faq) => (
                <div key={faq.q} className="bg-white rounded-3xl border border-orange-100 p-6 shadow-sm text-left">
                  <h3 className="font-black">{t(faq.q)}</h3>
                  <p className="text-sm text-stone-500 mt-2 leading-relaxed">{t(faq.a)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="px-4 sm:px-6 pb-16">
          <div className="max-w-4xl mx-auto rounded-[2rem] p-8 sm:p-12 shadow-xl bg-gradient-to-r from-orange-600 to-amber-500 text-temple-900 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-white/15 text-temple-900 flex items-center justify-center mb-5">
              <Building2 className="w-6 h-6" />
            </div>
            <h2 className="text-2xl sm:text-3xl font-black">{t('surfaces.institutions.tellUsAboutYourInstitution')}</h2>
            <p className="mt-3 text-orange-50 leading-relaxed max-w-xl mx-auto">
              {t('surfaces.institutions.finalCtaBody')}
            </p>
            <div className="mt-7">
              <ContactCta label="ctaInquiry" dark />
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER — mirrors ContactPage chrome */}
      <footer className="bg-temple-100 text-temple-500 pt-12 pb-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-6 pb-8 border-b border-temple-200">
            <div className="flex items-center gap-3">
              <img
                src="/icon-96x96.png"
                alt="Sanatani Bandhan"
                className="w-10 h-10 rounded-2xl"
                width={40}
                height={40}
              />
              <span className="text-xl font-extrabold text-temple-900">
                Sanatani <span className="text-orange-500">Bandhan</span>
              </span>
            </div>
            <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm font-medium" aria-label="Footer">
              <button type="button" onClick={() => navigate('/')} className="hover:text-orange-600 transition-colors cursor-pointer min-h-[44px] inline-flex items-center px-1">{t('surfaces.institutions.footerHome')}</button>
              <button type="button" onClick={() => navigate('/contact')} className="hover:text-orange-600 transition-colors cursor-pointer min-h-[44px] inline-flex items-center px-1">{t('surfaces.institutions.footerContact')}</button>
              <button type="button" onClick={() => navigate('/login')} className="hover:text-orange-600 transition-colors cursor-pointer min-h-[44px] inline-flex items-center px-1">{t('surfaces.institutions.footerLogin')}</button>
              <button type="button" onClick={() => navigate('/signup')} className="hover:text-orange-600 transition-colors cursor-pointer min-h-[44px] inline-flex items-center px-1">{t('surfaces.institutions.createFreeAccount')}</button>
            </nav>
          </div>
          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500">
            <span>{t('surfaces.institutions.copyrightLine').replace('{year}', String(new Date().getFullYear()))}</span>
            <span className="font-bold tracking-widest uppercase text-[10px]">धर्मो रक्षति रक्षितः</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
