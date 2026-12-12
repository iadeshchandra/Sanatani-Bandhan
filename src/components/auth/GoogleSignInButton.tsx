/**
 * GoogleSignInButton — "Continue with Google" (Membership sprint).
 * =====================================================================
 * Reusable across PortalLogin (login + signup) and the purohit signup form.
 * Uses the official Google "G" mark drawn as inline SVG (brand-compliant,
 * no emoji). All popup failure modes render through the shared
 * friendlyAuthError mapper (lib/friendlyAuthError.ts), in-language.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { signInWithGoogle, signInWithGoogleRedirect, GoogleAuthResult } from '../../lib/googleAuth';
import { shouldFallbackToRedirect } from '../../lib/accountIntegrity';
import { useLanguage } from '../../context/LanguageContext';
import { friendlyAuthErrorKey } from '../../lib/friendlyAuthError';

/** Official Google "G" — multicolor SVG paths (no emoji, no external asset). */
export const GoogleGMark: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.5 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.09 3.57-5.16 3.57-8.81z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.29v3.1C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.28A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.28v-3.1H1.29a12 12 0 0 0 0 10.76l3.98-3.1z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.76 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.1c.95-2.85 3.6-4.97 6.73-4.97z"
    />
  </svg>
);

interface GoogleSignInButtonProps {
  /** 'login' | 'signup' | 'purohit' — drives the button label. */
  mode?: 'login' | 'signup' | 'purohit' | 'solo' | 'jyotish';
  onSuccess: (result: GoogleAuthResult) => void;
  onError?: (message: string) => void;
  /** Account Integrity Phase 3: raw error passthrough for callers that
   *  recover from a collision (the pending credential lives on the
   *  error). `onError` still fires with the friendly string as before. */
  onAuthError?: (err: unknown) => void;
  disabled?: boolean;
  className?: string;
}

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  mode = 'login',
  onSuccess,
  onError,
  onAuthError,
  disabled = false,
  className = '',
}) => {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  // Defects batch (2026-12-11): the popup promise can hang forever —
  // when the user closes the Google popup and the browser/Firebase
  // popup-close detection fails (observed twice on 2026-12-05), the
  // promise never settles, `finally` never runs, and the button sat
  // on "Connecting to Google…" until reload. Recovery is state-only:
  // a watchdog (and a focus-return check — focus comes back to this
  // window when the popup closes) resets `busy` and says so honestly.
  // The attempt itself is NOT cancelled: if it settles late, its
  // success/error still flows through the normal path exactly once.
  const attemptRef = useRef(0);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearWatchdog = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };

  useEffect(() => clearWatchdog, []);

  const label =
    mode === 'purohit'
      ? 'Continue with Google as Purohit'
      : mode === 'jyotish'
        ? 'Continue with Google as Jyotishi'
        : mode === 'solo'
        ? 'Continue with Google'
        : mode === 'signup'
          ? 'Sign up with Google'
          : 'Continue with Google';

  const handleClick = async () => {
    if (busy || disabled) return;
    setBusy(true);
    const attempt = ++attemptRef.current;
    let recovered = false;
    const recover = () => {
      if (recovered || attemptRef.current !== attempt) return;
      recovered = true;
      setBusy(false);
      onError?.(t('auth.errGoogleTimeout'));
    };
    // Hard watchdog: generous enough for account choice + password +
    // 2-Step on a phone, finite enough that a hung popup frees the
    // button without a reload.
    timersRef.current.push(setTimeout(recover, 90_000));
    // Focus-return: closing the popup hands focus back here. A short
    // grace lets a settling promise win; a still-pending attempt
    // after that is the hung-popup case. A false positive (user
    // clicked this window while the popup is still open) only
    // re-enables the button — the late settle still lands.
    const onFocus = () => {
      timersRef.current.push(setTimeout(recover, 5_000));
    };
    window.addEventListener('focus', onFocus, { once: true });
    try {
      const result = await signInWithGoogle();
      onSuccess(result);
    } catch (err: any) {
      // Account Integrity Phase 4: popup-blocked / in-app-webview
      // environments cannot do popups at all — fall back to the
      // redirect flow (whole page to Google and back;
      // GoogleRedirectReturn consumes the result, collisions land in
      // the same Phase 3 sheet). Popup-closed-by-user is NOT here:
      // that is the person's choice, recovered by the watchdog above.
      if (shouldFallbackToRedirect(err)) {
        try {
          await signInWithGoogleRedirect(mode);
          return; // navigating away — no error to show
        } catch {
          /* redirect itself failed — fall through to the friendly error */
        }
      }
      // World-Readiness B4 (G-E2/G-E3): Google failures render through the
      // one shared friendlyAuthError mapper, in the user's language —
      // the old googleErrorMessage was English-only and its default
      // branch passed the raw SDK message through. Phase 3 additionally
      // hands the raw error to callers that recover from a collision.
      onError?.(t(friendlyAuthErrorKey(err)));
      onAuthError?.(err);
    } finally {
      window.removeEventListener('focus', onFocus);
      // Only the CURRENT attempt owns the watchdog/busy state — a
      // late settle from a recovered attempt must not disarm the
      // retry the user already started.
      if (attemptRef.current === attempt) {
        clearWatchdog();
        setBusy(false);
      }
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy || disabled}
      className={`w-full flex items-center justify-center gap-3 bg-white hover:bg-stone-50 border border-stone-300 hover:border-stone-400 rounded-xl py-3.5 px-4 text-sm font-bold text-stone-700 shadow-sm hover:shadow transition-all disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px] ${className}`}
      aria-label={label}
    >
      {busy ? <Loader2 size={18} className="animate-spin text-stone-500" /> : <GoogleGMark size={18} />}
      <span>{busy ? 'Connecting to Google…' : label}</span>
    </button>
  );
};
