/**
 * groups/JoinGroupSheet.tsx — join a group via invite code.
 * ===========================================================
 * No discovery, no search — the code is the only door.
 *
 * WAVE 3 (W3.2) — the join gate: when the group carries a rules
 * charter and/or membership questions, finding the group is only
 * step one. The charter is shown BEFORE joining (never after), the
 * joiner agrees to it and answers the questions, and only then does
 * the join write happen (answers ride on the member doc). Groups
 * without a gate keep the original one-step join.
 */
import React, { useState } from 'react';
import { Modal, useLocaleText } from '../../solo/ui';
import { useLanguage } from '../../context/LanguageContext';
import type { ChatParticipant } from '../types';
import { joinGroupViaCode, lookupGroupByCode } from './groupService';
import type { GroupChat } from './types';
import { gt } from './i18n';

export const JoinGroupSheet: React.FC<{
  uid: string;
  selfInfo: ChatParticipant;
  onClose: () => void;
  onJoined: (groupId: string) => void;
}> = ({ uid, selfInfo, onClose, onJoined }) => {
  const { lang } = useLocaleText();
  const { t } = useLanguage();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // The gate step: the found group + the joiner's answers/agreement.
  const [found, setFound] = useState<GroupChat | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [agreed, setAgreed] = useState(false);

  const submitCode = async () => {
    const clean = code.trim().toUpperCase();
    if (!/^[A-Z2-9]{8}$/.test(clean)) {
      setError(gt(lang, 'invite.join.error'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const group = await lookupGroupByCode(clean);
      if (!group) {
        setError(gt(lang, 'invite.join.error'));
        return;
      }
      // Already a member — no gate, straight in (join is idempotent).
      if (group.memberIds.includes(uid)) {
        onJoined(group.id);
        return;
      }
      if ((group.charter?.length ?? 0) > 0 || (group.joinQuestions?.length ?? 0) > 0) {
        setFound(group);
        setAnswers((group.joinQuestions ?? []).map(() => ''));
        setAgreed(false);
        return;
      }
      const groupId = await joinGroupViaCode(uid, selfInfo, clean);
      onJoined(groupId);
    } catch {
      setError(gt(lang, 'invite.join.error'));
    } finally {
      setBusy(false);
    }
  };

  const submitGate = async () => {
    if (!found) return;
    setBusy(true);
    setError('');
    try {
      const groupId = await joinGroupViaCode(uid, selfInfo, code, answers);
      onJoined(groupId);
    } catch {
      setError(gt(lang, 'invite.join.error'));
    } finally {
      setBusy(false);
    }
  };

  const needsAgreement = (found?.charter?.length ?? 0) > 0;

  return (
    <Modal title={found ? found.name : gt(lang, 'invite.join.title')} onClose={onClose}>
      {!found ? (
        <div className="text-center py-2">
          <div className="text-4xl mb-3" aria-hidden>
            🙏
          </div>
          <p className="text-sm text-stone-500 mb-4">{gt(lang, 'invite.hint')}</p>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z2-9]/g, ''))}
            placeholder={gt(lang, 'invite.join.ph')}
            maxLength={8}
            autoCapitalize="characters"
            className="w-full px-4 py-3 rounded-xl border border-stone-300 bg-white font-mono text-xl tracking-[0.3em] text-center text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500 min-h-[56px]"
          />
          {error && <p className="text-sm text-red-600 font-semibold mt-2">{error}</p>}
          <button
            type="button"
            onClick={submitCode}
            disabled={busy || code.trim().length < 8}
            className="mt-4 w-full rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-amber-50 font-bold py-3 min-h-[52px]"
          >
            {busy ? '…' : gt(lang, 'invite.join.submit')}
          </button>
        </div>
      ) : (
        <div className="py-1">
          <p className="text-sm text-stone-500 leading-relaxed">
            {t('surfaces.wave3.gateIntro')}
          </p>

          {(found.charter?.length ?? 0) > 0 && (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <div className="text-xs font-black uppercase tracking-widest text-amber-800 mb-2">
                📜 {t('surfaces.wave3.charterTitle')}
              </div>
              <ol className="list-decimal ml-5 space-y-1.5 text-sm text-stone-700 leading-relaxed">
                {found.charter!.map((rule, i) => (
                  <li key={i}>{rule}</li>
                ))}
              </ol>
            </div>
          )}

          {(found.joinQuestions?.length ?? 0) > 0 && (
            <div className="mt-4 space-y-3">
              {found.joinQuestions!.map((q, i) => (
                <div key={i}>
                  <label className="text-sm font-bold text-stone-800 block mb-1.5">{q}</label>
                  <input
                    value={answers[i] ?? ''}
                    onChange={(e) =>
                      setAnswers((prev) => prev.map((a, j) => (j === i ? e.target.value : a)))
                    }
                    maxLength={300}
                    className="w-full px-4 py-3 rounded-xl border border-stone-300 bg-white text-[15px] text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500 min-h-[48px]"
                  />
                </div>
              ))}
            </div>
          )}

          {needsAgreement && (
            <label className="mt-4 flex items-start gap-3 rounded-2xl border border-stone-200 bg-white p-3.5 cursor-pointer min-h-[52px]">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 w-5 h-5 accent-amber-700 shrink-0"
              />
              <span className="text-sm font-semibold text-stone-700 leading-relaxed">
                {t('surfaces.wave3.gateAgree')}
              </span>
            </label>
          )}

          {error && <p className="text-sm text-red-600 font-semibold mt-2">{error}</p>}
          <button
            type="button"
            onClick={submitGate}
            disabled={busy || (needsAgreement && !agreed)}
            className="mt-4 w-full rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-amber-50 font-bold py-3 min-h-[52px]"
          >
            {busy ? '…' : `${t('surfaces.wave3.gateJoin')} · ${found.name}`}
          </button>
          <button
            type="button"
            onClick={() => setFound(null)}
            className="mt-2 w-full rounded-xl bg-white hover:bg-stone-50 text-stone-600 font-bold py-3 min-h-[48px]"
          >
            {t('surfaces.wave3.gateBack')}
          </button>
        </div>
      )}
    </Modal>
  );
};
