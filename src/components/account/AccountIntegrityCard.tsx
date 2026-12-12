/**
 * AccountIntegrityCard — Account Integrity Phase 4 (self-service).
 * =====================================================================
 * Replaces the Phase 3 read-only "Ways you sign in" row on the Profile
 * tab with the full self-service surface:
 *
 *  - the person's integrity state, honestly labelled (Universal
 *    Sanatani ID, email + Firebase's own verified flag, phone claim
 *    state from the Phase 2 registry — claimed by me / by another /
 *    unclaimed with a one-tap claim / unknown when offline);
 *  - unlink a sign-in way (never the last one; fresh re-authentication
 *    first; plain words about what stops working);
 *  - delete the account (DPDP erasure): the confirm sheet lists
 *    exactly what is erased and what is retained and why, behind a
 *    typed confirm + re-authentication, then runs the enumerated plan
 *    in lib/accountIntegrity and reports the outcome honestly —
 *    including partial failure.
 *
 * Real sessions only: the caller renders this only for a
 * non-anonymous user, and every action re-checks in the lib.
 * Sheets render through the shared Modal (portal law).
 */
import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Modal } from '../common/ui/Modal';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { friendlyAuthErrorKey } from '../../lib/friendlyAuthError';
import {
  buildErasurePlan,
  canUnlink,
  deriveIntegrityState,
  executeErasure,
  reauthenticateCurrent,
  unlinkSignInWay,
  type ErasureReport,
} from '../../lib/accountIntegrity';
import { claimPhone, isPhoneClaimConflict, lookupByPhone } from '../../lib/phoneRegistry';

const inputCls =
  'w-full pl-4 pr-4 py-3.5 bg-temple-50 hover:bg-white border border-temple-200 hover:border-temple-300 rounded-xl text-sm font-medium text-temple-900 placeholder:text-temple-400 focus:bg-white focus:border-saffron-500 focus:ring-2 focus:ring-saffron-500/20 outline-none transition-all shadow-sm';
const primaryBtn =
  'w-full bg-cta hover:bg-cta-hover text-white font-black py-3.5 rounded-xl shadow-md transition-all text-sm disabled:opacity-50 min-h-[52px]';
const dangerBtn =
  'w-full bg-red-700 hover:bg-red-800 text-white font-black py-3.5 rounded-xl shadow-md transition-all text-sm disabled:opacity-50 min-h-[52px]';
const ghostBtn =
  'w-full py-3 rounded-xl border border-temple-200 bg-white/60 hover:bg-white text-temple-600 hover:text-temple-950 font-bold text-sm transition-all min-h-[44px]';

interface Props {
  user: User;
  universalId: string;
  displayName: string;
  profilePhone?: string;
  /** Called after the Auth user is deleted — the caller signs out /
   *  exits the solo session so no shell lingers over a dead account. */
  onErased: () => void;
}

type Sheet =
  | { kind: 'unlink'; providerId: string }
  | { kind: 'delete' }
  | null;

export const AccountIntegrityCard: React.FC<Props> = ({
  user,
  universalId,
  displayName,
  profilePhone,
  onErased,
}) => {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [registryOwner, setRegistryOwner] = useState<string | null | undefined>(undefined);
  const [lookupFailed, setLookupFailed] = useState(false);
  const [ways, setWays] = useState<string[]>(() =>
    deriveIntegrityState({ user }).ways,
  );
  const [sheet, setSheet] = useState<Sheet>(null);
  const [password, setPassword] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [inlineError, setInlineError] = useState('');
  const [report, setReport] = useState<ErasureReport | null>(null);

  // Phone claim state from the Phase 2 registry — a lookup, never a guess.
  useEffect(() => {
    let alive = true;
    if (!profilePhone) {
      setRegistryOwner(undefined);
      return undefined;
    }
    lookupByPhone(profilePhone)
      .then((card) => {
        if (!alive) return;
        setRegistryOwner(card ? card.uid : null);
        setLookupFailed(false);
      })
      .catch(() => {
        if (!alive) return;
        setLookupFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [profilePhone]);

  const state = useMemo(
    () =>
      deriveIntegrityState({
        user,
        profilePhone,
        universalId,
        registryOwnerUid: registryOwner,
        registryLookupFailed: lookupFailed,
      }),
    [user, profilePhone, universalId, registryOwner, lookupFailed],
  );

  if (!state.isReal) return null;

  const wayLabel = (providerId: string) =>
    providerId === 'google.com'
      ? t('surfaces.accountLinking.wayGoogle')
      : providerId === 'password'
        ? t('surfaces.accountLinking.wayPassword')
        : providerId;

  const phoneLine = (() => {
    switch (state.phoneClaim) {
      case 'none':
        return t('surfaces.accountIntegrity.phoneNone');
      case 'invalid':
        return t('surfaces.accountIntegrity.phoneInvalid');
      case 'claimed-by-me':
        return t('surfaces.accountIntegrity.phoneClaimedMe').replace('{phone}', state.phone);
      case 'claimed-by-other':
        return t('surfaces.accountIntegrity.phoneClaimedOther');
      case 'unclaimed':
        return t('surfaces.accountIntegrity.phoneUnclaimed').replace('{phone}', state.phone);
      default:
        return t('surfaces.accountIntegrity.phoneUnknown');
    }
  })();

  const claim = async () => {
    if (!profilePhone || busy) return;
    setBusy(true);
    try {
      await claimPhone(user.uid, profilePhone, { displayName, universalId });
      setRegistryOwner(user.uid);
      showToast(t('surfaces.accountIntegrity.claimDone'), 'success');
    } catch (err) {
      showToast(
        isPhoneClaimConflict(err)
          ? t('surfaces.accountIntegrity.claimConflict')
          : t('surfaces.accountIntegrity.claimFailed'),
        'error',
      );
      if (isPhoneClaimConflict(err)) setRegistryOwner('other');
    } finally {
      setBusy(false);
    }
  };

  const closeSheet = () => {
    setSheet(null);
    setPassword('');
    setTyped('');
    setInlineError('');
  };

  const needsPassword = ways.includes('password');

  const doUnlink = async (providerId: string) => {
    setInlineError('');
    setBusy(true);
    try {
      await reauthenticateCurrent(password || undefined);
      const remaining = await unlinkSignInWay(providerId);
      setWays(remaining);
      closeSheet();
      showToast(t('surfaces.accountIntegrity.unlinkDone'), 'success');
    } catch (err) {
      const code = String((err as { code?: unknown })?.code || '');
      setInlineError(
        code === 'account-integrity/password-required'
          ? t('surfaces.accountIntegrity.reauthPasswordLabel')
          : t(friendlyAuthErrorKey(err)),
      );
    } finally {
      setBusy(false);
    }
  };

  const plan = buildErasurePlan({ uid: user.uid, profilePhone, universalId });
  const erasedLines = plan.filter((s) => s.action !== 'retain');
  const retainedLines = plan.filter((s) => s.action === 'retain');
  const typeWord = t('surfaces.accountIntegrity.deleteTypeWord');

  const doDelete = async () => {
    setInlineError('');
    setBusy(true);
    try {
      // Fresh re-authentication first — deleteUser demands a recent
      // login, and it must happen while the account still exists.
      await reauthenticateCurrent(password || undefined);
      const result = await executeErasure({ uid: user.uid, profilePhone, universalId });
      setReport(result);
      if (result.authDeleted) {
        showToast(t('surfaces.accountIntegrity.deleteDone'), 'success');
        closeSheet();
        onErased();
      } else {
        setInlineError(t('surfaces.accountIntegrity.deletePartial'));
      }
    } catch (err) {
      const code = String((err as { code?: unknown })?.code || '');
      setInlineError(
        code === 'account-integrity/password-required'
          ? t('surfaces.accountIntegrity.reauthPasswordLabel')
          : t(friendlyAuthErrorKey(err)),
      );
    } finally {
      setBusy(false);
    }
  };

  const reauthBlock = (
    <>
      <p className="text-sm font-medium text-temple-700 leading-relaxed">
        {t('surfaces.accountIntegrity.reauthBody')}
      </p>
      {needsPassword && (
        <div>
          <label className="block text-[10px] font-black text-temple-600 uppercase tracking-widest mb-1.5">
            {t('surfaces.accountIntegrity.reauthPasswordLabel')}
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('surfaces.accountIntegrity.reauthPasswordLabel')}
            className={inputCls}
            autoComplete="current-password"
          />
        </div>
      )}
    </>
  );

  return (
    <div className="bg-white rounded-2xl border border-amber-100 shadow-sm p-4 sm:p-5">
      <h3 className="font-extrabold text-stone-900 mb-1">
        {t('surfaces.accountIntegrity.title')}
      </h3>
      <p className="text-sm text-stone-600 leading-relaxed mb-3">
        {t('surfaces.accountIntegrity.intro')}
      </p>

      <dl className="space-y-2 text-sm">
        <div className="flex flex-wrap gap-x-2">
          <dt className="font-bold text-stone-700">{t('surfaces.accountIntegrity.sanIdLabel')}</dt>
          <dd className="font-mono font-bold text-stone-900">{universalId || '—'}</dd>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <dt className="font-bold text-stone-700">{t('surfaces.accountIntegrity.emailLabel')}</dt>
          <dd className="text-stone-900">
            {state.email}{' '}
            <span className="text-xs font-bold text-stone-500">
              (
              {state.emailVerified
                ? t('surfaces.accountIntegrity.emailVerified')
                : t('surfaces.accountIntegrity.emailUnverified')}
              )
            </span>
          </dd>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <dt className="font-bold text-stone-700">{t('surfaces.accountIntegrity.phoneLabel')}</dt>
          <dd className="text-stone-900">{phoneLine}</dd>
          {state.phoneClaim === 'unclaimed' && (
            <button
              type="button"
              onClick={claim}
              disabled={busy}
              className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 disabled:opacity-50 min-h-[36px]"
            >
              {t('surfaces.accountIntegrity.claimPhoneBtn')}
            </button>
          )}
        </div>
      </dl>

      <h4 className="font-bold text-stone-900 mt-4 mb-2">
        {t('surfaces.accountLinking.waysTitle')}
      </h4>
      <div className="space-y-2">
        {ways.map((providerId) => {
          const guard = canUnlink(user, providerId);
          return (
            <div
              key={providerId}
              className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5"
            >
              <span className="text-sm font-bold text-stone-800">{wayLabel(providerId)}</span>
              {ways.length > 1 ? (
                <button
                  type="button"
                  disabled={!guard.ok || busy}
                  onClick={() => {
                    setInlineError('');
                    setSheet({ kind: 'unlink', providerId });
                  }}
                  className="text-xs font-black uppercase tracking-widest text-red-700 disabled:opacity-40 min-h-[36px] px-2"
                >
                  {t('surfaces.accountIntegrity.unlinkBtn')}
                </button>
              ) : (
                <span className="text-xs font-bold text-stone-500">
                  {t('surfaces.accountIntegrity.unlinkLastWay')}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-5 border-t border-stone-100 pt-4">
        <h4 className="font-bold text-red-800 mb-1">
          {t('surfaces.accountIntegrity.deleteTitle')}
        </h4>
        <p className="text-sm text-stone-600 leading-relaxed mb-3">
          {t('surfaces.accountIntegrity.deleteIntro')}
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setInlineError('');
            setReport(null);
            setSheet({ kind: 'delete' });
          }}
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-black text-red-800 disabled:opacity-50 min-h-[44px]"
        >
          {t('surfaces.accountIntegrity.deleteTitle')}
        </button>
      </div>

      {/* Unlink sheet */}
      <Modal
        isOpen={sheet?.kind === 'unlink'}
        onClose={closeSheet}
        title={t('surfaces.accountIntegrity.unlinkTitle')}
        size="md"
      >
        {sheet?.kind === 'unlink' && (
          <div className="space-y-4">
            <p className="text-sm font-medium text-temple-700 leading-relaxed">
              {sheet.providerId === 'google.com'
                ? t('surfaces.accountIntegrity.unlinkBodyGoogle')
                : t('surfaces.accountIntegrity.unlinkBodyPassword')}
            </p>
            {reauthBlock}
            {inlineError && (
              <div className="bg-red-50 border border-red-200 text-red-600 p-3.5 rounded-xl text-xs font-bold text-center">
                {inlineError}
              </div>
            )}
            <button
              type="button"
              disabled={busy || (needsPassword && !password && !ways.includes('google.com'))}
              onClick={() => doUnlink(sheet.providerId)}
              className={dangerBtn}
            >
              {busy
                ? t('surfaces.accountIntegrity.working')
                : t('surfaces.accountIntegrity.unlinkConfirm')}
            </button>
            <button type="button" onClick={closeSheet} disabled={busy} className={ghostBtn}>
              {t('surfaces.accountLinking.notNow')}
            </button>
          </div>
        )}
      </Modal>

      {/* Delete sheet */}
      <Modal
        isOpen={sheet?.kind === 'delete'}
        onClose={closeSheet}
        title={t('surfaces.accountIntegrity.deleteTitle')}
        size="md"
      >
        {sheet?.kind === 'delete' && (
          <div className="space-y-4">
            <div>
              <p className="text-sm font-extrabold text-temple-900 mb-1.5">
                {t('surfaces.accountIntegrity.deleteErasedHeading')}
              </p>
              <ul className="list-disc pl-5 space-y-1 text-sm text-temple-700 leading-relaxed">
                {erasedLines.map((s) => (
                  <li key={s.id}>{t(`surfaces.accountIntegrity.${s.copyKey}`)}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-sm font-extrabold text-temple-900 mb-1.5">
                {t('surfaces.accountIntegrity.deleteRetainedHeading')}
              </p>
              <ul className="list-disc pl-5 space-y-1 text-sm text-temple-700 leading-relaxed">
                {retainedLines.map((s) => (
                  <li key={s.id}>{t(`surfaces.accountIntegrity.${s.copyKey}`)}</li>
                ))}
              </ul>
            </div>
            {reauthBlock}
            <div>
              <label className="block text-[10px] font-black text-temple-600 uppercase tracking-widest mb-1.5">
                {t('surfaces.accountIntegrity.deleteTypeLabel').replace('{word}', typeWord)}
              </label>
              <input
                type="text"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={typeWord}
                className={inputCls}
                autoComplete="off"
              />
            </div>
            {inlineError && (
              <div className="bg-red-50 border border-red-200 text-red-600 p-3.5 rounded-xl text-xs font-bold text-center">
                {inlineError}
                {report && report.failed.length > 0 && (
                  <span className="block mt-1">
                    {t('surfaces.accountIntegrity.deleteFailedCount').replace(
                      '{count}',
                      String(report.failed.length),
                    )}
                  </span>
                )}
              </div>
            )}
            <button
              type="button"
              disabled={
                busy ||
                typed.trim() !== typeWord ||
                (needsPassword && !password && !ways.includes('google.com'))
              }
              onClick={doDelete}
              className={dangerBtn}
            >
              {busy
                ? t('surfaces.accountIntegrity.deleteWorking')
                : t('surfaces.accountIntegrity.deleteConfirmBtn')}
            </button>
            <button type="button" onClick={closeSheet} disabled={busy} className={ghostBtn}>
              {t('surfaces.accountLinking.notNow')}
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
};
