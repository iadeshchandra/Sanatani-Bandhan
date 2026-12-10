/**
 * solo/SadhanaShareCards.tsx — RULES-FEATURES (F2) mentor shares.
 * =====================================================================
 * Two cards at the foot of the Sadhana tab:
 *  - "Share with a mentor": the devotee names a mentor from the
 *    public purohit directory and chooses which sadhana categories
 *    to open (default: none). They can change the choice or stop
 *    sharing at any time. Consent is the devotee's create + revoke —
 *    there is deliberately no mentor-accept step.
 *  - "Shared with you": shares where I am the named mentor — I see
 *    exactly the categories the devotee opened, and I may append one
 *    Ashirvad note at a time.
 *
 * Honesty law: the share document carries NO practice data — japa
 * counts, vrata and sankalpa stay device-local in the solo store.
 * What crosses is the consent declaration and the blessing thread.
 * Write shapes live in lib/sadhanaShares.ts (rules-mirrored).
 *
 * Demo/anonymous sessions never write: without a real account the
 * cards do not render at all (matching the solo shell's discipline).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Card, Btn, Field, inputCls, Empty } from './ui';
import { useAuthWorkspace } from '../context/AuthWorkspaceContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import {
  NO_CATEGORIES,
  SADHANA_CATEGORIES,
  appendAshirvadNote,
  buildNote,
  createShare,
  openedCategories,
  setShareRevoked,
  subscribeIncomingShares,
  subscribeMentors,
  subscribeMyShares,
  updateShareCategories,
  type MentorOption,
  type SadhanaCategories,
  type SadhanaCategory,
  type SadhanaShare,
} from '../lib/sadhanaShares';

const CAT_KEY: Record<SadhanaCategory, string> = {
  japa: 'surfaces.rulesFeatures.catJapa',
  vrata: 'surfaces.rulesFeatures.catVrata',
  sankalpa: 'surfaces.rulesFeatures.catSankalpa',
};

const CategoryToggles: React.FC<{
  value: SadhanaCategories;
  onChange: (next: SadhanaCategories) => void;
  disabled?: boolean;
}> = ({ value, onChange, disabled }) => {
  const { t } = useLanguage();
  return (
    <div className="flex flex-wrap gap-2">
      {SADHANA_CATEGORIES.map((cat) => (
        <label
          key={cat}
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 min-h-[44px] cursor-pointer text-sm font-bold ${
            value[cat]
              ? 'border-amber-400 bg-amber-50 text-amber-900'
              : 'border-stone-200 bg-white text-stone-500'
          } ${disabled ? 'opacity-50 pointer-events-none' : ''}`}
        >
          <input
            type="checkbox"
            checked={value[cat]}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, [cat]: e.target.checked })}
            className="w-4 h-4 accent-amber-700"
          />
          {t(CAT_KEY[cat])}
        </label>
      ))}
    </div>
  );
};

const NotesThread: React.FC<{ share: SadhanaShare; nameOf: (uid: string) => string }> = ({
  share,
  nameOf,
}) => {
  const { t } = useLanguage();
  if (share.ashirvadNotes.length === 0) return null;
  return (
    <div className="mt-3">
      <div className="text-[11px] font-black uppercase tracking-widest text-stone-400 mb-1.5">
        {t('surfaces.rulesFeatures.notesTitle')}
      </div>
      <div className="space-y-1.5">
        {share.ashirvadNotes.map((n, i) => (
          <div key={i} className="rounded-xl bg-amber-50 border border-amber-100 px-3 py-2 text-sm text-stone-700">
            <span className="font-bold text-amber-800">{nameOf(n.byUid)}: </span>
            {n.text}
          </div>
        ))}
      </div>
    </div>
  );
};

export const SadhanaShareCards: React.FC = () => {
  const { firebaseUser } = useAuthWorkspace();
  const { t } = useLanguage();
  const { showToast } = useToast();

  const myUid =
    firebaseUser && !firebaseUser.isAnonymous ? firebaseUser.uid : null;

  const [mentors, setMentors] = useState<MentorOption[]>([]);
  const [myShares, setMyShares] = useState<SadhanaShare[]>([]);
  const [incoming, setIncoming] = useState<SadhanaShare[]>([]);
  const [pickUid, setPickUid] = useState('');
  const [pickCats, setPickCats] = useState<SadhanaCategories>(NO_CATEGORIES);
  const [creating, setCreating] = useState(false);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => subscribeMentors(setMentors), []);
  useEffect(() => {
    if (!myUid) return;
    return subscribeMyShares(myUid, setMyShares);
  }, [myUid]);
  useEffect(() => {
    if (!myUid) return;
    return subscribeIncomingShares(myUid, setIncoming);
  }, [myUid]);

  const nameOf = useMemo(() => {
    const byUid = new Map(mentors.map((m) => [m.uid, m.displayName]));
    return (uid: string) =>
      uid === myUid
        ? t('surfaces.rulesFeatures.youLabel')
        : byUid.get(uid) ?? t('surfaces.rulesFeatures.devoteeFallback');
  }, [mentors, myUid, t]);

  if (!myUid) return null;

  const mentorName = (uid: string) =>
    mentors.find((m) => m.uid === uid)?.displayName ??
    t('surfaces.rulesFeatures.mentorFallback');

  const doCreate = async () => {
    if (!pickUid || creating) return;
    setCreating(true);
    try {
      await createShare({ devoteeUid: myUid, mentorUid: pickUid, categories: pickCats });
      setPickUid('');
      setPickCats(NO_CATEGORIES);
      showToast(t('surfaces.rulesFeatures.shareStarted'), 'success');
    } catch {
      showToast(t('surfaces.rulesFeatures.shareFailed'), 'error');
    } finally {
      setCreating(false);
    }
  };

  const doToggleCat = async (share: SadhanaShare, next: SadhanaCategories) => {
    setBusyId(share.id);
    try {
      await updateShareCategories(share.id, next);
    } catch {
      showToast(t('surfaces.rulesFeatures.shareFailed'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const doRevoke = async (share: SadhanaShare, revoked: boolean) => {
    setBusyId(share.id);
    try {
      await setShareRevoked(share.id, revoked);
      showToast(
        revoked
          ? t('surfaces.rulesFeatures.shareStopped')
          : t('surfaces.rulesFeatures.shareStarted'),
        'success',
      );
    } catch {
      showToast(t('surfaces.rulesFeatures.shareFailed'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const doNote = async (share: SadhanaShare) => {
    const text = (noteDrafts[share.id] ?? '').trim();
    if (!text || busyId) return;
    setBusyId(share.id);
    try {
      const ok = await appendAshirvadNote(
        share.id,
        share.ashirvadNotes,
        buildNote(myUid, text, Date.now()),
      );
      if (ok) {
        setNoteDrafts((prev) => ({ ...prev, [share.id]: '' }));
        showToast(t('surfaces.rulesFeatures.noteSent'), 'success');
      } else {
        showToast(t('surfaces.rulesFeatures.shareFailed'), 'error');
      }
    } catch {
      showToast(t('surfaces.rulesFeatures.shareFailed'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const pickable = mentors.filter((m) => m.uid !== myUid);

  return (
    <>
      {/* ---------------- Share with a mentor (devotee side) ---------------- */}
      <Card>
        <h2 className="text-lg font-extrabold text-stone-900 mb-1">
          🙏 {t('surfaces.rulesFeatures.shareTitle')}
        </h2>
        <p className="text-xs text-stone-500 mb-4 leading-relaxed">
          {t('surfaces.rulesFeatures.shareIntro')}
        </p>

        <div className="space-y-3">
          <Field label={t('surfaces.rulesFeatures.mentorLabel')}>
            <select
              className={inputCls}
              value={pickUid}
              onChange={(e) => setPickUid(e.target.value)}
            >
              <option value="">{t('surfaces.rulesFeatures.mentorPickPlaceholder')}</option>
              {pickable.map((m) => (
                <option key={m.uid} value={m.uid}>
                  {m.displayName}
                </option>
              ))}
            </select>
          </Field>
          <CategoryToggles value={pickCats} onChange={setPickCats} />
          <Btn onClick={() => void doCreate()} disabled={!pickUid || creating}>
            {t('surfaces.rulesFeatures.shareBtn')}
          </Btn>
        </div>

        {myShares.length === 0 ? (
          <div className="mt-4">
            <Empty text={t('surfaces.rulesFeatures.mySharesEmpty')} />
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {myShares.map((s) => (
              <div key={s.id} className="rounded-2xl border border-stone-200 bg-stone-50/60 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-stone-800">
                    {t('surfaces.rulesFeatures.sharedWith').replace('{name}', mentorName(s.mentorUid))}
                  </span>
                  {s.revoked && (
                    <span className="rounded-full bg-stone-200 text-stone-500 px-2 py-0.5 text-[11px] font-bold">
                      {t('surfaces.rulesFeatures.revokedTag')}
                    </span>
                  )}
                </div>
                <div className="mt-2.5">
                  <CategoryToggles
                    value={s.categories}
                    disabled={busyId === s.id || s.revoked}
                    onChange={(next) => void doToggleCat(s, next)}
                  />
                </div>
                <NotesThread share={s} nameOf={nameOf} />
                <div className="mt-3">
                  <Btn
                    variant="ghost"
                    onClick={() => void doRevoke(s, !s.revoked)}
                    disabled={busyId === s.id}
                  >
                    {s.revoked
                      ? t('surfaces.rulesFeatures.shareAgainBtn')
                      : t('surfaces.rulesFeatures.revokeBtn')}
                  </Btn>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* ---------------- Shared with you (mentor side) ---------------- */}
      <Card>
        <h2 className="text-lg font-extrabold text-stone-900 mb-1">
          🪔 {t('surfaces.rulesFeatures.incomingTitle')}
        </h2>
        <p className="text-xs text-stone-500 mb-4 leading-relaxed">
          {t('surfaces.rulesFeatures.incomingIntro')}
        </p>
        {incoming.length === 0 ? (
          <Empty text={t('surfaces.rulesFeatures.incomingEmpty')} />
        ) : (
          <div className="space-y-3">
            {incoming.map((s) => {
              const opened = openedCategories(s.categories);
              return (
                <div key={s.id} className="rounded-2xl border border-stone-200 bg-stone-50/60 p-3.5">
                  <div className="text-sm font-extrabold text-stone-800">
                    {nameOf(s.devoteeUid)}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {opened.length === 0 ? (
                      <span className="text-xs text-stone-400">
                        {t('surfaces.rulesFeatures.noCats')}
                      </span>
                    ) : (
                      opened.map((cat) => (
                        <span
                          key={cat}
                          className="rounded-full bg-amber-100 border border-amber-200 text-amber-800 px-2.5 py-1 text-[11px] font-bold"
                        >
                          {t(CAT_KEY[cat])}
                        </span>
                      ))
                    )}
                  </div>
                  <NotesThread share={s} nameOf={nameOf} />
                  <div className="mt-3 flex items-end gap-2">
                    <textarea
                      value={noteDrafts[s.id] ?? ''}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))
                      }
                      placeholder={t('surfaces.rulesFeatures.notePlaceholder')}
                      rows={2}
                      maxLength={500}
                      className={`${inputCls} flex-1 min-w-0`}
                    />
                    <Btn
                      onClick={() => void doNote(s)}
                      disabled={busyId === s.id || !(noteDrafts[s.id] ?? '').trim()}
                    >
                      {t('surfaces.rulesFeatures.noteBtn')}
                    </Btn>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <p className="text-[11px] text-stone-400 mt-3">
          {t('surfaces.rulesFeatures.deviceNote')}
        </p>
      </Card>
    </>
  );
};
