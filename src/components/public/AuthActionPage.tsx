import React, { useContext, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { applyActionCode, confirmPasswordReset, verifyPasswordResetCode } from 'firebase/auth';
import { auth } from '../../firebase';
import { LanguageContext } from '../../context/LanguageContext';

/**
 * AuthActionPage — the app's own handler for Firebase email action links
 * (password reset, email verification, email change). Firebase appends
 * ?mode=&oobCode= to the custom action URL configured in Authentication →
 * Templates, so the link in every auth email lands on
 * sanatanibandhan.web.app — branded, on our own domain — instead of the
 * default shda-6245c.firebaseapp.com handler page.
 *
 * Strings follow PortalLogin's pattern: a local en/hi/bn table, locale from
 * the app-wide LanguageContext (English default).
 */

const translations = {
  en: {
    checking: 'Checking your link…',
    reset_title: 'Set a new password',
    reset_sub: 'Choose a new password for your Sanatani Bandhan account — at least 12 characters.',
    new_password: 'New password',
    password_ph: 'Min 12 characters',
    password_min: 'Password must be at least 12 characters.',
    set_btn: 'Set password',
    setting: 'Setting…',
    reset_done_t: 'Password set',
    reset_done_b: 'Your new password is active. Sign in with it to continue.',
    verify_done_t: 'Email verified',
    verify_done_b: 'Your email address is verified.',
    change_done_t: 'Email changed',
    change_done_b: 'Your account email has been updated to this address. Sign in with it from now on.',
    recover_done_t: 'Email restored',
    recover_done_b: 'Your previous account email has been restored. If you did not ask for this, contact us immediately.',
    problem_t: 'Link problem',
    expired_b: 'This link has expired or was already used. Please request a fresh one from the sign-in page.',
    incomplete_b: 'This link is incomplete. Please use the newest email, or request a fresh link.',
    unknown_b: 'This link type is not recognised. Please request a fresh link from the sign-in page.',
    go_login: 'Go to sign in',
    back_login: 'Back to sign in',
    footer: "Handled on sanatanibandhan.web.app — Sanatani Bandhan's own home",
  },
  hi: {
    checking: 'आपका लिंक जांचा जा रहा है…',
    reset_title: 'नया पासवर्ड सेट करें',
    reset_sub: 'अपने Sanatani Bandhan खाते के लिए नया पासवर्ड चुनें — कम से कम 12 अक्षर।',
    new_password: 'नया पासवर्ड',
    password_ph: 'कम से कम 12 अक्षर',
    password_min: 'पासवर्ड कम से कम 12 अक्षरों का होना चाहिए।',
    set_btn: 'पासवर्ड सेट करें',
    setting: 'सेट हो रहा है…',
    reset_done_t: 'पासवर्ड सेट हो गया',
    reset_done_b: 'आपका नया पासवर्ड सक्रिय है। जारी रखने के लिए इससे साइन इन करें।',
    verify_done_t: 'ईमेल सत्यापित हो गया',
    verify_done_b: 'आपका ईमेल पता सत्यापित हो गया है।',
    change_done_t: 'ईमेल बदल गया',
    change_done_b: 'आपका खाता ईमेल इस पते पर अपडेट हो गया है। अब से इसी से साइन इन करें।',
    recover_done_t: 'ईमेल बहाल हो गया',
    recover_done_b: 'आपका पिछला खाता ईमेल बहाल कर दिया गया है। यदि आपने यह अनुरोध नहीं किया था, तो तुरंत हमसे संपर्क करें।',
    problem_t: 'लिंक में समस्या',
    expired_b: 'यह लिंक समाप्त हो गया है या पहले ही उपयोग हो चुका है। साइन-इन पेज से नया लिंक मांगें।',
    incomplete_b: 'यह लिंक अधूरा है। कृपया सबसे नया ईमेल उपयोग करें, या नया लिंक मांगें।',
    unknown_b: 'यह लिंक प्रकार पहचाना नहीं गया। साइन-इन पेज से नया लिंक मांगें।',
    go_login: 'साइन इन पर जाएं',
    back_login: 'साइन इन पर वापस',
    footer: 'sanatanibandhan.web.app पर संचालित — Sanatani Bandhan का अपना घर',
  },
  bn: {
    checking: 'আপনার লিংক যাচাই করা হচ্ছে…',
    reset_title: 'নতুন পাসওয়ার্ড সেট করুন',
    reset_sub: 'আপনার Sanatani Bandhan অ্যাকাউন্টের জন্য নতুন পাসওয়ার্ড বেছে নিন — কমপক্ষে ১২ অক্ষর।',
    new_password: 'নতুন পাসওয়ার্ড',
    password_ph: 'কমপক্ষে ১২ অক্ষর',
    password_min: 'পাসওয়ার্ড কমপক্ষে ১২ অক্ষরের হতে হবে।',
    set_btn: 'পাসওয়ার্ড সেট করুন',
    setting: 'সেট হচ্ছে…',
    reset_done_t: 'পাসওয়ার্ড সেট হয়েছে',
    reset_done_b: 'আপনার নতুন পাসওয়ার্ড সক্রিয় হয়েছে। এটি দিয়ে সাইন ইন করুন।',
    verify_done_t: 'ইমেইল যাচাই হয়েছে',
    verify_done_b: 'আপনার ইমেইল ঠিকানা যাচাই করা হয়েছে।',
    change_done_t: 'ইমেইল বদল হয়েছে',
    change_done_b: 'আপনার অ্যাকাউন্টের ইমেইল এই ঠিকানায় আপডেট হয়েছে। এখন থেকে এটি দিয়েই সাইন ইন করুন।',
    recover_done_t: 'ইমেইল পুনরুদ্ধার হয়েছে',
    recover_done_b: 'আপনার আগের অ্যাকাউন্ট ইমেইল পুনরুদ্ধার করা হয়েছে। আপনি এটি না চাইলে এখনই আমাদের জানান।',
    problem_t: 'লিংকে সমস্যা',
    expired_b: 'এই লিংকের মেয়াদ শেষ হয়ে গেছে বা এটি আগেই ব্যবহার হয়েছে। সাইন-ইন পেজ থেকে নতুন লিংক নিন।',
    incomplete_b: 'এই লিংকটি অসম্পূর্ণ। সবচেয়ে নতুন ইমেইলটি ব্যবহার করুন, অথবা নতুন লিংক নিন।',
    unknown_b: 'এই ধরনের লিংক চেনা যায়নি। সাইন-ইন পেজ থেকে নতুন লিংক নিন।',
    go_login: 'সাইন ইনে যান',
    back_login: 'সাইন ইনে ফিরুন',
    footer: 'sanatanibandhan.web.app-এ পরিচালিত — Sanatani Bandhan-এর নিজের ঠিকানা',
  },
} as const;

type Phase =
  | { kind: 'working' }
  | { kind: 'reset-form'; code: string }
  | { kind: 'done'; title: string; body: string }
  | { kind: 'error'; body: string };

const AuthActionPage: React.FC = () => {
  const [params] = useSearchParams();
  const langCtx = useContext(LanguageContext);
  const language: 'en' | 'hi' | 'bn' =
    langCtx?.currentLang === 'hi' || langCtx?.currentLang === 'bn' ? langCtx.currentLang : 'en';
  const t = (key: keyof (typeof translations)['en']) => translations[language][key] || translations.en[key];

  const [phase, setPhase] = useState<Phase>({ kind: 'working' });
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const mode = params.get('mode') ?? '';
    const code = params.get('oobCode') ?? '';
    if (!code) {
      setPhase({ kind: 'error', body: t('incomplete_b') });
      return;
    }
    (async () => {
      try {
        if (mode === 'resetPassword') {
          await verifyPasswordResetCode(auth, code);
          setPhase({ kind: 'reset-form', code });
        } else if (mode === 'verifyEmail') {
          await applyActionCode(auth, code);
          setPhase({ kind: 'done', title: t('verify_done_t'), body: t('verify_done_b') });
        } else if (mode === 'verifyAndChangeEmail') {
          await applyActionCode(auth, code);
          setPhase({ kind: 'done', title: t('change_done_t'), body: t('change_done_b') });
        } else if (mode === 'recoverEmail') {
          await applyActionCode(auth, code);
          setPhase({ kind: 'done', title: t('recover_done_t'), body: t('recover_done_b') });
        } else {
          setPhase({ kind: 'error', body: t('unknown_b') });
        }
      } catch {
        setPhase({ kind: 'error', body: t('expired_b') });
      }
    })();
    // Run once for the link's parameters; t is stable per language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const submitReset = async (e: FormEvent) => {
    e.preventDefault();
    if (phase.kind !== 'reset-form' || busy) return;
    if (password.length < 12) {
      setFormError(t('password_min'));
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      await confirmPasswordReset(auth, phase.code, password);
      setPhase({ kind: 'done', title: t('reset_done_t'), body: t('reset_done_b') });
    } catch {
      setFormError(t('expired_b'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-scene relative min-h-screen font-sans overflow-x-hidden bg-[#0b0620] text-white">
      <div className="relative z-10 flex min-h-screen flex-col items-center justify-center px-6 py-10">
        <div className="w-full max-w-md">
          <p className="text-center text-2xl font-bold tracking-wide">
            <span className="text-amber-400">ॐ</span> Sanatani Bandhan
          </p>

          <div className="mt-8 rounded-3xl border border-white/10 bg-white/5 p-6 shadow-2xl backdrop-blur sm:p-8">
            {phase.kind === 'working' && (
              <p className="flex items-center justify-center gap-3 text-sm text-white/80">
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-amber-400" />
                {t('checking')}
              </p>
            )}

            {phase.kind === 'reset-form' && (
              <form onSubmit={submitReset}>
                <h1 className="text-xl font-bold">{t('reset_title')}</h1>
                <p className="mt-2 text-sm leading-relaxed text-white/70">{t('reset_sub')}</p>
                <label htmlFor="sb-new-password" className="mt-6 block text-sm font-semibold text-white/85">
                  {t('new_password')}
                </label>
                <input
                  id="sb-new-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder={t('password_ph')}
                  className="mt-2 w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3 text-white placeholder-white/35 outline-none focus:border-amber-400/70"
                />
                {formError && (
                  <p className="mt-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                    {formError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={busy || !password}
                  className="mt-6 w-full rounded-xl bg-amber-500 px-4 py-3 font-bold text-[#0b0620] transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? t('setting') : t('set_btn')}
                </button>
              </form>
            )}

            {phase.kind === 'done' && (
              <div className="text-center">
                <p className="text-3xl text-emerald-400">✓</p>
                <h1 className="mt-3 text-xl font-bold">{phase.title}</h1>
                <p className="mt-2 text-sm leading-relaxed text-white/70">{phase.body}</p>
                <Link
                  to="/login"
                  className="mt-6 inline-block rounded-xl bg-amber-500 px-6 py-3 font-bold text-[#0b0620] transition hover:bg-amber-400"
                >
                  {t('go_login')}
                </Link>
              </div>
            )}

            {phase.kind === 'error' && (
              <div className="text-center">
                <p className="text-3xl text-rose-300">!</p>
                <h1 className="mt-3 text-xl font-bold">{t('problem_t')}</h1>
                <p className="mt-2 text-sm leading-relaxed text-white/70">{phase.body}</p>
                <Link
                  to="/login"
                  className="mt-6 inline-block rounded-xl border border-white/20 px-6 py-3 font-semibold text-white/90 transition hover:bg-white/10"
                >
                  {t('back_login')}
                </Link>
              </div>
            )}
          </div>

          <p className="mt-6 text-center text-xs text-white/45">{t('footer')}</p>
        </div>
      </div>
    </div>
  );
};

export default AuthActionPage;
