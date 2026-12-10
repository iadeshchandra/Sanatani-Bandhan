/**
 * purohit/AskPurohitji.tsx — RULES-FEATURES (F1) Ask Purohitji.
 * =====================================================================
 * Open question sessions announced by purohits, mounted at the head of
 * the Purohit tab (MemberAppShell), above the purohit portal — the
 * natural home beside the Margdarshan/purohit surfaces.
 *
 * Read-free law: sessions and answered questions are public reading
 * for everyone, signed in or not. Sign-in is asked ONLY at the tap
 * that writes (asking a question, announcing, answering).
 *
 * Write shapes live in lib/purohitSessions.ts and mirror the live
 * rules block for purohitSessions byte-for-byte.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { useAuthWorkspace } from '../../context/AuthWorkspaceContext';
import { resolveActorName } from '../../bahikhata/bahikhataStore';
import { useMyPurohitIdentity } from './useMyPurohitIdentity';
import {
  SESSION_STATES,
  announceSession,
  answerQuestion,
  askQuestion,
  mergeQuestions,
  sessionAcceptsQuestions,
  setQuestionHidden,
  setSessionState,
  subscribeAllQuestions,
  subscribeOwnQuestions,
  subscribePublicQuestions,
  subscribeSessions,
  type PurohitSession,
  type SessionQuestion,
  type SessionState,
} from '../../lib/purohitSessions';

export interface AskEngagement {
  uid: string;
  authorName: string;
}

const STATE_KEY: Record<SessionState, string> = {
  announced: 'surfaces.rulesFeatures.stateAnnounced',
  collecting: 'surfaces.rulesFeatures.stateCollecting',
  answered: 'surfaces.rulesFeatures.stateAnswered',
  closed: 'surfaces.rulesFeatures.stateClosed',
};

const STATE_PILL: Record<SessionState, string> = {
  announced: 'bg-sky-100 text-sky-800',
  collecting: 'bg-amber-100 text-amber-800',
  answered: 'bg-emerald-100 text-emerald-800',
  closed: 'bg-stone-200 text-stone-500',
};

function formatWhen(ms: number, lang: string): string {
  if (!ms) return '';
  const locale = lang === 'bn' ? 'bn-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
  return new Date(ms).toLocaleString(locale, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/* ------------------------------------------------------------------ */
/* One session's question panel                                        */
/* ------------------------------------------------------------------ */

const SessionQuestionsPanel: React.FC<{
  session: PurohitSession;
  engagement: AskEngagement | null;
  onNeedSignIn: () => void;
  showToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ session, engagement, onNeedSignIn, showToast }) => {
  const { t } = useLanguage();
  const isPurohit = !!engagement && engagement.uid === session.purohitUid;
  const [publicQs, setPublicQs] = useState<SessionQuestion[]>([]);
  const [ownQs, setOwnQs] = useState<SessionQuestion[]>([]);
  const [allQs, setAllQs] = useState<SessionQuestion[]>([]);
  const [draft, setDraft] = useState('');
  const [asking, setAsking] = useState(false);
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => subscribePublicQuestions(session.id, setPublicQs), [session.id]);
  useEffect(() => {
    if (!engagement || isPurohit) return;
    return subscribeOwnQuestions(session.id, engagement.uid, setOwnQs);
  }, [session.id, engagement, isPurohit]);
  useEffect(() => {
    if (!isPurohit) return;
    return subscribeAllQuestions(session.id, setAllQs);
  }, [session.id, isPurohit]);

  const visible = useMemo(() => {
    if (isPurohit) return mergeQuestions(allQs);
    return mergeQuestions(publicQs, ownQs);
  }, [isPurohit, allQs, publicQs, ownQs]);

  const doAsk = async () => {
    if (!engagement) {
      onNeedSignIn();
      return;
    }
    const text = draft.trim();
    if (!text || asking) return;
    setAsking(true);
    try {
      await askQuestion(session.id, {
        askerUid: engagement.uid,
        askerName: engagement.authorName,
        text,
      });
      setDraft('');
      showToast?.(t('surfaces.rulesFeatures.askedToast'), 'success');
    } catch {
      showToast?.(t('surfaces.rulesFeatures.askFailed'), 'error');
    } finally {
      setAsking(false);
    }
  };

  const doAnswer = async (q: SessionQuestion) => {
    const text = (answerDrafts[q.id] ?? '').trim();
    if (!text || busyId) return;
    setBusyId(q.id);
    try {
      await answerQuestion(session.id, q.id, text);
      setAnswerDrafts((prev) => ({ ...prev, [q.id]: '' }));
    } catch {
      showToast?.(t('surfaces.rulesFeatures.answerFailed'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const doToggleHidden = async (q: SessionQuestion) => {
    if (busyId) return;
    setBusyId(q.id);
    try {
      await setQuestionHidden(session.id, q, !q.hidden);
    } catch {
      showToast?.(t('surfaces.rulesFeatures.answerFailed'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mt-3 border-t border-amber-100 pt-3">
      {visible.length === 0 ? (
        <p className="text-sm text-stone-500">{t('surfaces.rulesFeatures.noAnswers')}</p>
      ) : (
        <div className="space-y-3">
          {visible.map((q) => {
            const mine = !!engagement && engagement.uid === q.askerUid;
            const answered = typeof q.answerText === 'string' && q.answerText.length > 0;
            return (
              <div key={q.id} className="rounded-2xl bg-stone-50 border border-stone-200/70 px-3.5 py-3">
                <div className="text-[11px] font-bold text-amber-800">
                  {q.askerName}
                  {mine && <span className="text-stone-400"> · {t('surfaces.rulesFeatures.yourQuestion')}</span>}
                  {q.hidden && (
                    <span className="ml-2 rounded-full bg-stone-200 text-stone-500 px-2 py-0.5 text-[10px]">
                      {t('surfaces.rulesFeatures.hiddenTag')}
                    </span>
                  )}
                </div>
                <p className="text-sm text-stone-800 whitespace-pre-wrap mt-0.5">{q.text}</p>
                {answered ? (
                  <div className="mt-2 rounded-xl bg-amber-50 border border-amber-100 px-3 py-2">
                    <div className="text-[11px] font-bold text-amber-800">
                      {session.purohitName} · {t('surfaces.rulesFeatures.answerLabel')}
                    </div>
                    <p className="text-sm text-stone-700 whitespace-pre-wrap mt-0.5">{q.answerText}</p>
                  </div>
                ) : (
                  isPurohit ? null : (
                    <p className="text-xs text-stone-400 mt-1.5">{t('surfaces.rulesFeatures.waitingAnswer')}</p>
                  )
                )}
                {isPurohit && (
                  <div className="mt-2 space-y-2">
                    {!answered && (
                      <>
                        <textarea
                          value={answerDrafts[q.id] ?? ''}
                          onChange={(e) =>
                            setAnswerDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          placeholder={t('surfaces.rulesFeatures.answerPlaceholder')}
                          rows={2}
                          maxLength={4000}
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                        />
                        <button
                          type="button"
                          onClick={() => void doAnswer(q)}
                          disabled={busyId === q.id || !(answerDrafts[q.id] ?? '').trim()}
                          className="min-h-[44px] px-4 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-40 text-amber-50 text-sm font-bold"
                        >
                          {t('surfaces.rulesFeatures.answerBtn')}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void doToggleHidden(q)}
                      disabled={busyId === q.id}
                      className="min-h-[44px] px-3 rounded-xl text-xs font-bold text-stone-500 hover:text-rose-600 hover:bg-rose-50"
                    >
                      {q.hidden ? t('surfaces.rulesFeatures.unhideBtn') : t('surfaces.rulesFeatures.hideBtn')}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Ask box — the engage tap is where sign-in is asked. */}
      {sessionAcceptsQuestions(session) &&
        (engagement ? (
          <div className="mt-3 flex items-end gap-2">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t('surfaces.rulesFeatures.askPlaceholder')}
              rows={2}
              maxLength={1000}
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <button
              type="button"
              onClick={() => void doAsk()}
              disabled={asking || !draft.trim()}
              className="shrink-0 min-h-[44px] px-4 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-40 text-amber-50 text-sm font-bold"
            >
              {t('surfaces.rulesFeatures.askBtn')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onNeedSignIn}
            className="mt-3 w-full min-h-[44px] rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-sm font-bold hover:bg-amber-100"
          >
            {t('surfaces.rulesFeatures.signInToAsk')}
          </button>
        ))}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* The board                                                           */
/* ------------------------------------------------------------------ */

export const AskPurohitji: React.FC<{
  engagement: AskEngagement | null;
  onNeedSignIn: () => void;
  showToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ engagement, onNeedSignIn, showToast }) => {
  const { t, currentLang } = useLanguage();
  const { identity } = useMyPurohitIdentity();
  const [sessions, setSessions] = useState<PurohitSession[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [topic, setTopic] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [announcing, setAnnouncing] = useState(false);

  useEffect(() => subscribeSessions(setSessions), []);

  const isPurohit = !!identity && !!engagement && identity.uid === engagement.uid;

  const doAnnounce = async () => {
    if (!engagement || !identity) return;
    const cleanTopic = topic.trim();
    const when = startsAt ? new Date(startsAt).getTime() : NaN;
    if (!cleanTopic || Number.isNaN(when) || announcing) return;
    setAnnouncing(true);
    try {
      await announceSession({
        purohitUid: engagement.uid,
        purohitName: identity.displayName,
        purohitTier: identity.verificationTier,
        topic: cleanTopic,
        startsAt: when,
      });
      setTopic('');
      setStartsAt('');
      showToast?.(t('surfaces.rulesFeatures.announcedToast'), 'success');
    } catch {
      showToast?.(t('surfaces.rulesFeatures.announceFailed'), 'error');
    } finally {
      setAnnouncing(false);
    }
  };

  const doSetState = async (s: PurohitSession, state: SessionState) => {
    try {
      await setSessionState(s.id, state);
    } catch {
      showToast?.(t('surfaces.rulesFeatures.announceFailed'), 'error');
    }
  };

  return (
    <section className="mx-4 mt-4 rounded-3xl bg-white border border-amber-200/70 shadow-sm p-4 sm:p-5">
      <h2 className="text-base font-black text-stone-900 flex items-center gap-2">
        <span aria-hidden>🙏</span> {t('surfaces.rulesFeatures.askTitle')}
      </h2>
      <p className="text-sm text-stone-500 leading-relaxed mt-1">
        {t('surfaces.rulesFeatures.askIntro')}
      </p>

      {/* Purohit announce form — only a purohit identity sees it. */}
      {isPurohit && (
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2.5">
          <div className="text-sm font-extrabold text-amber-900">
            {t('surfaces.rulesFeatures.announceTitle')}
          </div>
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={t('surfaces.rulesFeatures.topicPlaceholder')}
            maxLength={140}
            className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500 min-h-[44px]"
          />
          <label className="block">
            <span className="block text-xs font-bold text-stone-500 mb-1">
              {t('surfaces.rulesFeatures.startsAtLabel')}
            </span>
            <input
              type="datetime-local"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500 min-h-[44px]"
            />
          </label>
          <button
            type="button"
            onClick={() => void doAnnounce()}
            disabled={announcing || !topic.trim() || !startsAt}
            className="w-full min-h-[48px] rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-40 text-amber-50 text-sm font-bold"
          >
            {t('surfaces.rulesFeatures.announceBtn')}
          </button>
        </div>
      )}

      {/* Sessions list — public reading. */}
      <div className="mt-4 space-y-3">
        {sessions.length === 0 ? (
          <p className="text-sm text-stone-500">{t('surfaces.rulesFeatures.noSessions')}</p>
        ) : (
          sessions.map((s) => {
            const mine = !!engagement && engagement.uid === s.purohitUid;
            const open = openId === s.id;
            return (
              <div key={s.id} className="rounded-2xl border border-stone-200 bg-white px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-extrabold text-stone-800 leading-snug">{s.topic}</div>
                    <div className="text-xs text-stone-500 mt-1">
                      {s.purohitName}
                      {s.startsAt > 0 && <> · {formatWhen(s.startsAt, currentLang)}</>}
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${STATE_PILL[s.state]}`}>
                    {t(STATE_KEY[s.state])}
                  </span>
                </div>
                {mine && (
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {SESSION_STATES.filter((st) => st !== s.state).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void doSetState(s, st)}
                        className="min-h-[36px] px-2.5 rounded-lg border border-stone-200 bg-stone-50 text-[11px] font-bold text-stone-600 hover:border-amber-300 hover:text-amber-800"
                      >
                        {t(STATE_KEY[st])}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : s.id)}
                  aria-expanded={open}
                  className="mt-2 min-h-[36px] px-2 -ml-2 rounded-lg text-xs font-bold text-amber-700 hover:text-amber-900 hover:bg-amber-50"
                >
                  {open ? t('surfaces.rulesFeatures.hideQuestions') : t('surfaces.rulesFeatures.viewQuestions')}
                </button>
                {open && (
                  <SessionQuestionsPanel
                    session={s}
                    engagement={engagement}
                    onNeedSignIn={onNeedSignIn}
                    showToast={showToast}
                  />
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* Shell section — engagement wiring for MemberAppShell                */
/* ------------------------------------------------------------------ */

/**
 * The MemberAppShell mount: builds the engagement identity exactly as
 * MargdarshanCentre does (resolveActorName law), asks for a REAL
 * (non-anonymous) account, and stays read-only inside demo workspaces
 * (demo never writes).
 */
export const AskPurohitjiSection: React.FC = () => {
  const { firebaseUser, currentDevotee, activeWorkspace } = useAuthWorkspace();
  const { showToast } = useToast();

  const engagement = useMemo<AskEngagement | null>(() => {
    if (!firebaseUser || firebaseUser.isAnonymous) return null;
    if (activeWorkspace?.id?.startsWith('DEMO_')) return null;
    return {
      uid: firebaseUser.uid,
      authorName: resolveActorName(
        [currentDevotee?.fullName, firebaseUser.displayName],
        firebaseUser.email,
      ),
    };
  }, [firebaseUser, currentDevotee, activeWorkspace?.id]);

  return (
    <AskPurohitji
      engagement={engagement}
      onNeedSignIn={() => {
        window.location.href = '/login?next=/app';
      }}
      showToast={(message, type) => showToast(message, type)}
    />
  );
};
