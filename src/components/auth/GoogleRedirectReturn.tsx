/**
 * GoogleRedirectReturn — Account Integrity Phase 4.
 * =====================================================================
 * Mounted once at the app root. On boot it consumes a pending Google
 * redirect result (the popup-blocked fallback navigated the whole page
 * to Google and back):
 *
 *  - no redirect pending → renders nothing, does nothing (normal boot);
 *  - signed in → the identity doc is ensured inside
 *    `consumeGoogleRedirectResult`; the AuthWorkspace listener drives
 *    the shell exactly as it does for a popup sign-in, so no resume
 *    logic is duplicated here;
 *  - collision → opens the SAME Phase 3 `AccountLinkingSheet` a popup
 *    collision opens, with the pending credential from the error;
 *  - any other failure → one friendly toast, never a raw SDK message.
 *
 * The intent stash is cleared in every outcome so a stale intent can
 * never replay. Anonymous/demo sessions are untouched: a redirect
 * result only exists after a real Google sign-in attempt.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccountLinkingSheet } from './AccountLinkingSheet';
import {
  clearGoogleRedirectIntent,
  consumeGoogleRedirectResult,
  readGoogleRedirectIntent,
} from '../../lib/googleAuth';
import { classifyGoogleReturnError } from '../../lib/accountIntegrity';
import type { AccountLinkingCollision } from '../../lib/accountLinking';
import { friendlyAuthErrorKey } from '../../lib/friendlyAuthError';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';

export const GoogleRedirectReturn: React.FC = () => {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [collision, setCollision] = useState<AccountLinkingCollision | null>(null);
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;
    // Only consume when a redirect was actually started from this tab;
    // otherwise getRedirectResult is a needless boot call.
    if (!readGoogleRedirectIntent()) return;
    (async () => {
      try {
        const result = await consumeGoogleRedirectResult();
        clearGoogleRedirectIntent();
        if (result) {
          showToast(t('surfaces.accountIntegrity.redirectWelcome'), 'success');
        }
      } catch (err) {
        clearGoogleRedirectIntent();
        const outcome = classifyGoogleReturnError(err);
        if (outcome.kind === 'collision') {
          setCollision(outcome.collision);
        } else {
          showToast(t(friendlyAuthErrorKey(err)), 'error');
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AccountLinkingSheet
      collision={collision}
      onClose={() => setCollision(null)}
      onLinked={() => setCollision(null)}
    />
  );
};
