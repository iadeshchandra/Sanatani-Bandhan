/**
 * VivahUpgradePanels.tsx — the Vivah upgrade's shared display pieces:
 * the explained Guna Milan card, the institution verification badges,
 * and the community endorsements block. Used by the desk's cards and
 * detail sheet so every surface renders trust and kundli the same way.
 */

import React, { useState } from 'react';
import { ShieldCheck, Award, Compass, Send, Loader2 } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import {
  ATTESTATION_KINDS,
  attestationOf,
  approvedEndorsements,
  type VivahProfileLike,
  type GunaMilanCard,
  type VivahAttestationKind,
} from '../../lib/vivahUpgrade';

const U = 'surfaces.vivahUpgrade';

export const ATTESTATION_LABEL_KEY: Record<VivahAttestationKind, string> = {
  'known-family': `${U}.attKnownFamily`,
  gotra: `${U}.attGotra`,
  photo: `${U}.attPhoto`,
};

/** Verification badges: each names WHAT was checked, WHICH
 *  institution checked it, and (in detail) WHO checked it. Never a
 *  bare "Verified" tick — honest trust labelling is the pattern. */
export const VerificationBadges: React.FC<{ profile: VivahProfileLike; detail?: boolean }> = ({ profile, detail }) => {
  const { t } = useLanguage();
  const present = ATTESTATION_KINDS.filter((k) => attestationOf(profile, k));
  if (present.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {present.map((kind) => {
        const att = attestationOf(profile, kind)!;
        return (
          <span
            key={kind}
            className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-1 rounded-full text-[9px] font-black uppercase tracking-wide"
            title={`${t(ATTESTATION_LABEL_KEY[kind])} — ${att.institution}`}
          >
            <ShieldCheck size={11} className="text-emerald-600" />
            {t(ATTESTATION_LABEL_KEY[kind])}
            <span className="normal-case font-bold text-emerald-700">· {att.institution}</span>
            {detail && (
              <span className="normal-case font-medium text-emerald-600">
                ({t(`${U}.checkedBy`).replace('{name}', att.byName)})
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
};

/** Approved endorsements by name + the endorse form (for other
 *  members). Pending endorsements are invisible here — they wait in
 *  the desk queue; absence of endorsements is neutral, never a mark
 *  against a family. */
export const EndorsementsBlock: React.FC<{
  profile: VivahProfileLike;
  canEndorse: boolean;
  onEndorse: (note: string) => Promise<void> | void;
}> = ({ profile, canEndorse, onEndorse }) => {
  const { t } = useLanguage();
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const approved = approvedEndorsements(profile);

  return (
    <div>
      <h4 className="text-[10px] font-black uppercase tracking-widest text-temple-500 mb-2 flex items-center gap-1.5">
        <Award size={13} className="text-amber-600" /> {t(`${U}.endorsementsTitle`)}
      </h4>
      {approved.length === 0 ? (
        <p className="text-xs font-medium text-temple-500 italic">{t(`${U}.noEndorsements`)}</p>
      ) : (
        <div className="space-y-2">
          {approved.map((e) => (
            <div key={e.uid} className="bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
              <p className="text-xs font-bold text-temple-800">“{e.note}”</p>
              <p className="text-[10px] font-black uppercase tracking-wide text-amber-700 mt-0.5">— {e.name}</p>
            </div>
          ))}
        </div>
      )}
      {canEndorse && (
        <div className="mt-3 flex gap-2">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t(`${U}.endorseNotePlaceholder`)}
            className="flex-1 p-3 bg-temple-50 border border-temple-200 rounded-xl text-xs font-bold outline-none focus:border-temple-500"
          />
          <button
            type="button"
            disabled={sending || note.trim().length < 4}
            onClick={async () => {
              setSending(true);
              try { await onEndorse(note.trim()); setNote(''); } finally { setSending(false); }
            }}
            className="px-4 py-3 bg-cta hover:bg-cta-hover disabled:opacity-50 text-white rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5"
          >
            {sending ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            {t(`${U}.endorseAction`)}
          </button>
        </div>
      )}
    </div>
  );
};

/** The explained Guna Milan card: total first, every koota with its
 *  two underlying values and a one-line meaning, the named dosha
 *  checks with cancellations noted (never netted into the score),
 *  and the humility line. Degrades honestly: stars-level when only
 *  birth stars are known; a request state when they are not. */
export const GunaMilanCardView: React.FC<{
  card: GunaMilanCard;
  nameA: string;
  nameB: string;
}> = ({ card, nameA, nameB }) => {
  const { t } = useLanguage();

  if (card.level === 'none') {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5">
        <h4 className="text-sm font-black text-temple-900 flex items-center gap-2">
          <Compass size={16} className="text-amber-600" /> {t(`${U}.milanNoneTitle`)}
        </h4>
        <p className="text-xs font-medium text-amber-800 mt-1.5 leading-relaxed">{t(`${U}.milanNoneBody`)}</p>
      </div>
    );
  }

  const checkChip = (present: boolean, cancelled: boolean) =>
    cancelled ? (
      <span className="text-[9px] font-black uppercase tracking-widest bg-sky-100 text-sky-800 px-2 py-1 rounded border border-sky-200">{t(`${U}.doshaSettled`)}</span>
    ) : present ? (
      <span className="text-[9px] font-black uppercase tracking-widest bg-rose-100 text-rose-800 px-2 py-1 rounded border border-rose-200">{t(`${U}.doshaPresent`)}</span>
    ) : (
      <span className="text-[9px] font-black uppercase tracking-widest bg-emerald-100 text-emerald-800 px-2 py-1 rounded border border-emerald-200">{t(`${U}.doshaAbsent`)}</span>
    );

  return (
    <div className="bg-white border border-amber-200 rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-black text-temple-900 flex items-center gap-2">
            <Compass size={16} className="text-amber-600" />
            {card.level === 'stars' ? t(`${U}.milanStarsTitle`) : t(`${U}.milanTitle`)}
          </h4>
          <p className="text-[11px] font-bold text-temple-500 mt-0.5">
            {nameA} ({card.starA || '—'}{card.rashiA ? ` · ${card.rashiA}` : ''}) — {nameB} ({card.starB || '—'}{card.rashiB ? ` · ${card.rashiB}` : ''})
          </p>
        </div>
        <div className="text-right shrink-0">
          <div className="text-2xl font-black text-temple-900 leading-none">
            {card.total}<span className="text-sm text-temple-400"> / {card.maxTotal}</span>
          </div>
          <div className="text-[9px] font-black uppercase tracking-widest text-temple-400 mt-1">{t(`${U}.milanTotal`)}</div>
        </div>
      </div>

      <p className="text-[11px] font-medium text-temple-500 leading-relaxed">
        {card.level === 'stars' ? t(`${U}.milanStarsNote`) : t(`${U}.milanFullNote`)}
      </p>

      <div className="space-y-2">
        {card.rows.map((row) => (
          <div key={row.key} className="flex items-center gap-3 bg-temple-50 border border-temple-100 rounded-xl px-3 py-2">
            <div className="flex-1 min-w-0">
              <p className="text-xs font-black text-temple-800">
                {t(`${U}.koota_${row.key}`)}
                <span className="ml-2 font-bold text-temple-400">{row.valueA} – {row.valueB}</span>
              </p>
              <p className="text-[10px] font-medium text-temple-500 truncate">{t(`${U}.koota_${row.key}_meaning`)}</p>
            </div>
            <div className="w-16 shrink-0">
              <div className="h-1.5 bg-temple-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${row.score / row.max >= 0.8 ? 'bg-emerald-500' : row.score / row.max >= 0.5 ? 'bg-amber-500' : 'bg-rose-400'}`}
                  style={{ width: `${(row.score / row.max) * 100}%` }}
                />
              </div>
            </div>
            <span className="text-xs font-black text-temple-900 w-10 text-right shrink-0">{row.score}/{row.max}</span>
          </div>
        ))}
      </div>

      <div>
        <h5 className="text-[10px] font-black uppercase tracking-widest text-temple-500 mb-2">{t(`${U}.doshaChecksTitle`)}</h5>
        <div className="space-y-1.5">
          {card.doshaChecks.map((check) => (
            <div key={check.key} className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-temple-700">
                {t(`${U}.dosha_${check.key}`)}
                {check.key === 'manglik' && (
                  <span className="ml-2 font-medium text-temple-400">
                    {(check.detailA || 'None')} – {(check.detailB || 'None')}
                  </span>
                )}
              </span>
              {checkChip(check.present, check.cancelled)}
            </div>
          ))}
        </div>
        {card.doshaChecks.some((c) => c.key === 'bhakoot' && c.cancelled) && (
          <p className="text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-100 rounded-xl px-3 py-2 mt-2">{t(`${U}.bhakootCancelledNote`)}</p>
        )}
        {card.doshaChecks.some((c) => c.key === 'manglik' && c.cancelled) && (
          <p className="text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-100 rounded-xl px-3 py-2 mt-2">{t(`${U}.manglikBothNote`)}</p>
        )}
        {card.doshaChecks.some((c) => c.key === 'manglik' && c.present) && (
          <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2 mt-2">{t(`${U}.manglikOneNote`)}</p>
        )}
        <p className="text-[10px] font-medium text-temple-400 mt-2 italic">{t(`${U}.manglikDeclaredNote`)}</p>
      </div>

      <p className="text-[11px] font-bold text-temple-600 border-t border-temple-100 pt-3 italic">{t(`${U}.milanHumility`)}</p>
    </div>
  );
};
