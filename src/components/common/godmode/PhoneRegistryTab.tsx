/**
 * PhoneRegistryTab — GodMode owner tool for Account Integrity Phase 2.
 * =====================================================================
 * One phone number belongs to one Sanatani account (phoneRegistry).
 * This desk exists for the genuine family-shared-phone case: look up
 * who has claimed a number, and — behind the house confirm — release
 * it so another family member can claim it as their own.
 *
 * Owner-only by the console's own matrix (platformAdminRoles:
 * 'phones' is in OWNER_ONLY_TABS, gated by canAccessTab exactly like
 * the desk's other owner tools); firestore.rules independently limit
 * registry deletes to the card's owner or SuperAdmin/Owner.
 * All copy comes from the surfaces.phoneRegistry dictionary bucket.
 */
import React, { useState } from 'react';
import { Phone, Search, ShieldOff } from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext';
import { useToast } from '../../../context/ToastContext';
import { confirmDialog } from '../ui/ConfirmDialog';
import {
  adminReleasePhone,
  lookupByPhone,
  normalisePhone,
  type PhoneRegistryCard,
} from '../../../lib/phoneRegistry';

export const PhoneRegistryTab: React.FC = () => {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [searchedPhone, setSearchedPhone] = useState('');
  const [card, setCard] = useState<PhoneRegistryCard | null>(null);
  const [searched, setSearched] = useState(false);

  const lookup = async () => {
    const e164 = normalisePhone(input);
    if (!e164) {
      showToast(t('surfaces.phoneRegistry.invalidPhone'), 'error');
      return;
    }
    setBusy(true);
    try {
      const found = await lookupByPhone(e164);
      setSearchedPhone(e164);
      setCard(found);
      setSearched(true);
    } finally {
      setBusy(false);
    }
  };

  const release = async () => {
    if (!card || !searchedPhone) return;
    const ok = await confirmDialog({
      title: t('surfaces.phoneRegistry.releaseConfirmTitle'),
      message: t('surfaces.phoneRegistry.releaseConfirmBody')
        .replace('{phone}', searchedPhone)
        .replace('{name}', card.displayName || '—')
        .replace('{sanId}', card.universalId || '—'),
      confirmLabel: t('surfaces.phoneRegistry.release'),
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await adminReleasePhone(searchedPhone);
      showToast(t('surfaces.phoneRegistry.released'), 'success');
      setCard(null);
      setSearched(false);
      setSearchedPhone('');
      setInput('');
    } catch {
      showToast(t('surfaces.phoneRegistry.releaseFailed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-xl">
      <div className="bg-white border border-temple-200 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-saffron-500/15 flex items-center justify-center shrink-0">
            <Phone className="w-5 h-5 text-saffron-700" />
          </div>
          <h3 className="font-black text-temple-900">{t('surfaces.phoneRegistry.deskTitle')}</h3>
        </div>
        <p className="text-sm text-temple-500 mb-5">{t('surfaces.phoneRegistry.deskIntro')}</p>

        <label className="block text-xs font-bold text-temple-700 mb-1.5">
          {t('surfaces.phoneRegistry.phoneLabel')}
        </label>
        <div className="flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void lookup();
            }}
            inputMode="tel"
            placeholder="+8801XXXXXXXXX"
            className="flex-1 min-w-0 px-4 py-3 min-h-[44px] bg-temple-50 border border-temple-200 rounded-xl text-sm font-semibold text-temple-900 focus:outline-none focus:ring-2 focus:ring-saffron-500 focus:bg-white"
          />
          <button
            type="button"
            onClick={() => void lookup()}
            disabled={busy || !input.trim()}
            className="px-4 py-3 min-h-[44px] rounded-xl bg-saffron-600 text-white text-sm font-bold hover:bg-saffron-500 disabled:opacity-50 inline-flex items-center gap-2 shrink-0"
          >
            <Search className="w-4 h-4" />
            {t('surfaces.phoneRegistry.lookup')}
          </button>
        </div>

        {searched && !card && (
          <p className="mt-5 text-sm font-semibold text-temple-500">
            {t('surfaces.phoneRegistry.notFound')}
          </p>
        )}

        {searched && card && (
          <div className="mt-5 border border-temple-200 rounded-xl p-4 bg-temple-50">
            <p className="text-base font-black text-temple-900">{card.displayName || '—'}</p>
            <p className="text-sm font-semibold text-temple-500 mt-0.5">{card.universalId || '—'}</p>
            <p className="text-xs font-semibold text-temple-400 mt-1">
              {t('surfaces.phoneRegistry.claimedOn').replace(
                '{date}',
                card.claimedAt ? new Date(card.claimedAt).toLocaleDateString() : '—',
              )}
            </p>
            <button
              type="button"
              onClick={() => void release()}
              disabled={busy}
              className="mt-4 px-4 py-3 min-h-[44px] rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-500 disabled:opacity-50 inline-flex items-center gap-2"
            >
              <ShieldOff className="w-4 h-4" />
              {t('surfaces.phoneRegistry.release')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default PhoneRegistryTab;
