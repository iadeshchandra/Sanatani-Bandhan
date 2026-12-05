/**
 * AccountLinkingSheet — Account Integrity Phase 3 (client build).
 * =====================================================================
 * The ONE sheet that closes the email-collision gap. It opens when a
 * sign-in attempt collides (Google popup throws
 * `auth/account-exists-with-different-credential`, or email sign-up
 * throws `auth/email-already-in-use`) and walks the person through:
 *
 *   methods → sign in with the EXISTING way → explicit confirm → link
 *   → done (the caller resumes its normal post-sign-in path).
 *
 * Safety: the link call runs only after a FRESH sign-in with the
 * existing provider inside this sheet, only when the signed-in email
 * matches the collision email, and only after the user taps "Join into
 * one account". Anonymous sessions can never reach the link call
 * (`canLink` refuses them). "Not now" / closing leaves everything
 * exactly as it was — re-entry is retrying the same sign-in.
 *
 * Built on the shared `Modal` (portal law by construction: the panel
 * renders through `createPortal(document.body)`).
 */
import React, { useEffect, useState } from 'react';
import { sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../../firebase';
import { Modal } from '../common/ui/Modal';
import { GoogleSignInButton } from './GoogleSignInButton';
import type { GoogleAuthResult } from '../../lib/googleAuth';
import { useLanguage } from '../../context/LanguageContext';
import { friendlyAuthErrorKey } from '../../lib/friendlyAuthError';
import {
  canLink,
  fetchExistingMethods,
  isLinkableMethod,
  linkEmailPassword,
  linkPendingCredential,
  LINKABLE_METHOD_GOOGLE,
  LINKABLE_METHOD_PASSWORD,
  type AccountLinkingCollision,
} from '../../lib/accountLinking';

const inputCls =
  'w-full pl-4 pr-4 py-3.5 bg-temple-50 hover:bg-white border border-temple-200 hover:border-temple-300 rounded-xl text-sm font-medium text-temple-900 placeholder:text-temple-400 focus:bg-white focus:border-saffron-500 focus:ring-2 focus:ring-saffron-500/20 outline-none transition-all shadow-sm';

const primaryBtn =
  'w-full bg-cta hover:bg-cta-hover text-white font-black py-3.5 rounded-xl shadow-md transition-all text-sm disabled:opacity-50 min-h-[52px]';
const ghostBtn =
  'w-full py-3 rounded-xl border border-temple-200 bg-white/60 hover:bg-white text-temple-600 hover:text-temple-950 font-bold text-sm transition-all min-h-[44px]';

type Step = 'methods' | 'signin' | 'confirm' | 'done';

interface AccountLinkingSheetProps {
  /** Null = closed. The password inside (signup direction) lives in
   *  memory only and is dropped when the caller clears the collision. */
  collision: AccountLinkingCollision | null;
  onClose: () => void;
  /** Called when the user taps Continue on the done step — the caller
   *  resumes its normal post-sign-in path with the now-single account. */
  onLinked: () => void;
}

export const AccountLinkingSheet: React.FC<AccountLinkingSheetProps> = ({
  collision,
  onClose,
  onLinked,
}) => {
  const { t } = useLanguage();
  return (
    <Modal
      isOpen={!!collision}
      onClose={onClose}
      title={t('surfaces.accountLinking.title')}
      size="md"
    >
      {collision && (
        <AccountLinkingFlow
          key={`${collision.email}:${collision.pendingCredential ? 'g' : 'e'}`}
          collision={collision}
          onClose={onClose}
          onLinked={onLinked}
        />
      )}
    </Modal>
  );
};

const AccountLinkingFlow: React.FC<{
  collision: AccountLinkingCollision;
  onClose: () => void;
  onLinked: () => void;
}> = ({ collision, onClose, onLinked }) => {
  const { t } = useLanguage();
  const [step, setStep] = useState<Step>('methods');
  const [existing, setExisting] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [inlineError, setInlineError] = useState('');
  const [resetSent, setResetSent] = useState(false);

  // Which way does this email already have? The answer picks the sign-in
  // control. Anything unrecognised (or a failed lookup) falls back to
  // the plain message — the user is exactly where they were, no worse.
  useEffect(() => {
    let alive = true;
    (async () => {
      const methods = await fetchExistingMethods(collision.email);
      if (!alive) return;
      const linkable = methods.filter(isLinkableMethod);
      if (linkable.includes(LINKABLE_METHOD_PASSWORD)) {
        setExisting(LINKABLE_METHOD_PASSWORD);
        setStep('signin');
      } else if (linkable.includes(LINKABLE_METHOD_GOOGLE)) {
        setExisting(LINKABLE_METHOD_GOOGLE);
        setStep('signin');
      } else {
        setInlineError(t('surfaces.accountLinking.methodsUnknown'));
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collision.email]);

  const wayLabel = (method: string) =>
    method === LINKABLE_METHOD_GOOGLE
      ? t('surfaces.accountLinking.wayGoogle')
      : t('surfaces.accountLinking.wayPassword');
  const firstLabel = existing ? wayLabel(existing) : '';
  const secondLabel = collision.pendingCredential
    ? t('surfaces.accountLinking.wayGoogle')
    : t('surfaces.accountLinking.wayPassword');

  const signInWithPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineError('');
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, collision.email, password);
      // The fresh sign-in must be the collision account itself — never
      // link across different emails.
      if (!canLink(auth.currentUser, collision.email)) {
        setInlineError(t('surfaces.accountLinking.failed'));
        return;
      }
      setStep('confirm');
    } catch (err: unknown) {
      setInlineError(t(friendlyAuthErrorKey(err)));
    } finally {
      setBusy(false);
    }
  };

  const sendResetLink = async () => {
    setInlineError('');
    try {
      await sendPasswordResetEmail(auth, collision.email);
      setResetSent(true);
    } catch (err: unknown) {
      setInlineError(t(friendlyAuthErrorKey(err)));
    }
  };

  const handleGoogleSuccess = (_result: GoogleAuthResult) => {
    if (!canLink(auth.currentUser, collision.email)) {
      setInlineError(t('surfaces.accountLinking.failed'));
      return;
    }
    setStep('confirm');
  };

  const join = async () => {
    setInlineError('');
    setBusy(true);
    try {
      if (collision.pendingCredential) {
        await linkPendingCredential(collision.pendingCredential);
      } else {
        // Signup direction: the password the user just typed, held in
        // memory only by the caller. Without it there is nothing to link.
        if (!collision.password) {
          throw new Error('account-linking: no password to link');
        }
        await linkEmailPassword(collision.email, collision.password);
      }
      setStep('done');
    } catch (err: unknown) {
      // A credential already linked to ANOTHER account has its own
      // friendly line; anything unmapped gets the plain join-failed copy.
      const key = friendlyAuthErrorKey(err);
      setInlineError(
        key === 'auth.errGeneric'
          ? t('surfaces.accountLinking.failed')
          : t(key),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {step === 'methods' && (
        <>
          {inlineError ? (
            <>
              <p className="text-sm font-medium text-temple-700 leading-relaxed">
                {inlineError}
              </p>
              <button type="button" onClick={onClose} className={ghostBtn}>
                {t('surfaces.accountLinking.notNow')}
              </button>
            </>
          ) : (
            <p className="text-sm font-medium text-temple-700 leading-relaxed">
              {t('surfaces.accountLinking.intro')}
            </p>
          )}
        </>
      )}

      {step === 'signin' && (
        <>
          <p className="text-sm font-medium text-temple-700 leading-relaxed">
            {t('surfaces.accountLinking.intro')}
          </p>
          <p className="text-xs font-bold text-temple-900 bg-temple-50 border border-temple-200 rounded-xl px-3.5 py-3">
            {existing === LINKABLE_METHOD_GOOGLE
              ? t('surfaces.accountLinking.existingGoogle')
              : t('surfaces.accountLinking.existingPassword')}
          </p>

          {existing === LINKABLE_METHOD_PASSWORD ? (
            <form onSubmit={signInWithPassword} className="space-y-3">
              <div>
                <label className="block text-[10px] font-black text-temple-600 uppercase tracking-widest mb-1.5">
                  {t('surfaces.accountLinking.passwordLabel')}
                </label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('surfaces.accountLinking.passwordLabel')}
                  className={inputCls}
                  autoComplete="current-password"
                />
              </div>
              {inlineError && (
                <div className="bg-red-50 border border-red-200 text-red-600 p-3.5 rounded-xl text-xs font-bold text-center">
                  {inlineError}
                </div>
              )}
              <button type="submit" disabled={busy} className={primaryBtn}>
                {busy
                  ? t('surfaces.accountLinking.linking')
                  : t('surfaces.accountLinking.signInExisting')}
              </button>
              <button
                type="button"
                onClick={sendResetLink}
                disabled={busy}
                className="w-full text-center text-[12.5px] font-bold text-amber-800 hover:text-amber-900 min-h-[44px] disabled:opacity-50"
              >
                {resetSent
                  ? t('auth.resetLinkSent')
                  : t('auth.forgotPassword')}
              </button>
            </form>
          ) : (
            <>
              <GoogleSignInButton
                mode="login"
                onSuccess={handleGoogleSuccess}
                onError={(m) => setInlineError(m)}
              />
              {inlineError && (
                <div className="bg-red-50 border border-red-200 text-red-600 p-3.5 rounded-xl text-xs font-bold text-center">
                  {inlineError}
                </div>
              )}
            </>
          )}

          <button type="button" onClick={onClose} className={ghostBtn}>
            {t('surfaces.accountLinking.notNow')}
          </button>
        </>
      )}

      {step === 'confirm' && (
        <>
          <p className="text-base font-extrabold text-temple-900">
            {t('surfaces.accountLinking.confirmTitle')}
          </p>
          <p className="text-sm font-medium text-temple-700 leading-relaxed">
            {t('surfaces.accountLinking.confirmBody')
              .replace('{email}', collision.email)
              .replace('{first}', firstLabel)
              .replace('{second}', secondLabel)}
          </p>
          {inlineError && (
            <div className="bg-red-50 border border-red-200 text-red-600 p-3.5 rounded-xl text-xs font-bold text-center">
              {inlineError}
            </div>
          )}
          <button type="button" onClick={join} disabled={busy} className={primaryBtn}>
            {busy
              ? t('surfaces.accountLinking.linking')
              : t('surfaces.accountLinking.confirmJoin')}
          </button>
          <button type="button" onClick={onClose} disabled={busy} className={ghostBtn}>
            {t('surfaces.accountLinking.notNow')}
          </button>
        </>
      )}

      {step === 'done' && (
        <>
          <p className="text-base font-extrabold text-temple-900">
            {t('surfaces.accountLinking.linkedTitle')}
          </p>
          <p className="text-sm font-medium text-temple-700 leading-relaxed">
            {t('surfaces.accountLinking.linkedBody')}
          </p>
          <button type="button" onClick={onLinked} className={primaryBtn}>
            {t('solo.labels.continue')}
          </button>
        </>
      )}
    </div>
  );
};
