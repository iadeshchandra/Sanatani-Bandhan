/**
 * lib/purohitSessions.ts — RULES-FEATURES (F1) Ask Purohitji sessions.
 * =====================================================================
 * A purohit announces an open question session (topic + start time);
 * devotees ask questions; the purohit answers or hides; answered and
 * unhidden questions are public reading for everyone — including
 * signed-out visitors (the read-free law).
 *
 * The write shapes below mirror the LIVE firestore.rules block for
 * `purohitSessions/{id}` byte-for-byte:
 * - create hasOnly [purohitUid, purohitName, purohitTier, topic,
 *   startsAt, state, createdAt, updatedAt], born state 'announced',
 *   purohitUid == caller, name 1–80, topic 1–140.
 * - purohit update diff ⊆ [state, topic, startsAt, updatedAt], state
 *   in SESS_STATES.
 * - question create hasOnly [askerUid, askerName, text, answerText,
 *   answeredAt, hidden, createdAt, updatedAt], born answerText null,
 *   answeredAt null, hidden false, text 1–1000, askerName ≤80.
 * - question update (purohit) diff ⊆ [answerText, answeredAt, hidden,
 *   updatedAt], answerText a string ≤4000 — note the rule reads the
 *   post-update answerText as a string, so hiding an UNANSWERED
 *   question must also settle answerText to '' (see hideQuestion).
 *
 * Pure model first (unit-tested), Firestore I/O second — the house
 * split (cf. lib/margdarshan/suggestions).
 */
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';

/* ------------------------------------------------------------------ */
/* Pure model                                                          */
/* ------------------------------------------------------------------ */

export const SESSION_STATES = ['announced', 'collecting', 'answered', 'closed'] as const;
export type SessionState = (typeof SESSION_STATES)[number];

export interface PurohitSession {
  id: string;
  purohitUid: string;
  purohitName: string;
  purohitTier: string;
  topic: string;
  /** Epoch ms (the rules leave the type unpinned; the app standardises
   *  on epoch-ms numbers, as chat does). */
  startsAt: number;
  state: SessionState;
  createdAt: number;
  updatedAt: number;
}

export interface SessionQuestion {
  id: string;
  askerUid: string;
  askerName: string;
  text: string;
  answerText: string | null;
  answeredAt: number | null;
  hidden: boolean;
  createdAt: number;
  updatedAt: number;
}

export const TOPIC_MAX = 140;
export const QUESTION_MAX = 1000;
export const ANSWER_MAX = 4000;

export function cleanTopic(topic: string): string {
  return topic.trim().slice(0, TOPIC_MAX);
}

export function cleanQuestionText(text: string): string {
  return text.trim().slice(0, QUESTION_MAX);
}

export function cleanAnswerText(text: string): string {
  return text.trim().slice(0, ANSWER_MAX);
}

/** The exact create document for a session — no extra keys, ever. */
export function buildSessionDoc(input: {
  purohitUid: string;
  purohitName: string;
  purohitTier: string;
  topic: string;
  startsAt: number;
  now: number;
}): Record<string, unknown> {
  return {
    purohitUid: input.purohitUid,
    purohitName: input.purohitName.slice(0, 80),
    purohitTier: input.purohitTier,
    topic: cleanTopic(input.topic),
    startsAt: input.startsAt,
    state: 'announced',
    createdAt: input.now,
    updatedAt: input.now,
  };
}

/** The exact create document for a question — born unanswered. */
export function buildQuestionDoc(input: {
  askerUid: string;
  askerName: string;
  text: string;
  now: number;
}): Record<string, unknown> {
  return {
    askerUid: input.askerUid,
    askerName: input.askerName.slice(0, 80),
    text: cleanQuestionText(input.text),
    answerText: null,
    answeredAt: null,
    hidden: false,
    createdAt: input.now,
    updatedAt: input.now,
  };
}

/** Public visibility, exactly the rules' public read branch. */
export function isPubliclyVisible(q: Pick<SessionQuestion, 'hidden' | 'answerText'>): boolean {
  return q.hidden === false && typeof q.answerText === 'string' && q.answerText.length > 0;
}

/** A session takes new questions until it is closed. */
export function sessionAcceptsQuestions(s: Pick<PurohitSession, 'state'>): boolean {
  return s.state !== 'closed';
}

function toMillis(v: unknown): number {
  if (typeof v === 'number') return v;
  if (v && typeof v === 'object' && typeof (v as { toMillis?: unknown }).toMillis === 'function') {
    return (v as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function toSession(id: string, data: Record<string, unknown>): PurohitSession {
  const state = SESSION_STATES.includes(data.state as SessionState)
    ? (data.state as SessionState)
    : 'announced';
  return {
    id,
    purohitUid: typeof data.purohitUid === 'string' ? data.purohitUid : '',
    purohitName: typeof data.purohitName === 'string' ? data.purohitName : '',
    purohitTier: typeof data.purohitTier === 'string' ? data.purohitTier : '',
    topic: typeof data.topic === 'string' ? data.topic : '',
    startsAt: toMillis(data.startsAt),
    state,
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

export function toQuestion(id: string, data: Record<string, unknown>): SessionQuestion {
  return {
    id,
    askerUid: typeof data.askerUid === 'string' ? data.askerUid : '',
    askerName: typeof data.askerName === 'string' ? data.askerName : '',
    text: typeof data.text === 'string' ? data.text : '',
    answerText: typeof data.answerText === 'string' ? data.answerText : null,
    answeredAt: typeof data.answeredAt === 'number' ? data.answeredAt : null,
    hidden: data.hidden === true,
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

/** Merge question lists by id (later lists win), newest question first. */
export function mergeQuestions(...lists: SessionQuestion[][]): SessionQuestion[] {
  const byId = new Map<string, SessionQuestion>();
  for (const list of lists) for (const q of list) byId.set(q.id, q);
  return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
}

/* ------------------------------------------------------------------ */
/* Firestore I/O                                                       */
/* ------------------------------------------------------------------ */

const sessionsCol = () => collection(db, 'purohitSessions');
const sessionDoc = (sessionId: string) => doc(db, 'purohitSessions', sessionId);
const questionsCol = (sessionId: string) =>
  collection(db, 'purohitSessions', sessionId, 'questions');
const questionDoc = (sessionId: string, questionId: string) =>
  doc(db, 'purohitSessions', sessionId, 'questions', questionId);

/** All sessions, public read. Sorted client-side by start time. */
export function subscribeSessions(cb: (sessions: PurohitSession[]) => void): Unsubscribe {
  return onSnapshot(
    sessionsCol(),
    (snap) => {
      const sessions = snap.docs.map((d) => toSession(d.id, d.data() as Record<string, unknown>));
      sessions.sort((a, b) => a.startsAt - b.startsAt || b.createdAt - a.createdAt);
      cb(sessions);
    },
    (err) => {
      console.warn('[purohitSessions] subscribeSessions error:', err);
      cb([]);
    },
  );
}

/** Announce a session as the signed-in purohit. Returns the doc id. */
export async function announceSession(input: {
  purohitUid: string;
  purohitName: string;
  purohitTier: string;
  topic: string;
  startsAt: number;
}): Promise<string> {
  const now = Date.now();
  const ref = await addDoc(sessionsCol(), buildSessionDoc({ ...input, now }));
  return ref.id;
}

/** Purohit-only state move (diff-limited by the rules). */
export async function setSessionState(sessionId: string, state: SessionState): Promise<void> {
  await updateDoc(sessionDoc(sessionId), { state, updatedAt: Date.now() });
}

/** Ask a question on a session (signed-in real account). */
export async function askQuestion(
  sessionId: string,
  input: { askerUid: string; askerName: string; text: string },
): Promise<string> {
  const ref = await addDoc(questionsCol(sessionId), buildQuestionDoc({ ...input, now: Date.now() }));
  return ref.id;
}

/**
 * The public answered list. The query constraints mirror the rules'
 * public read branch (hidden == false, answerText a non-empty string)
 * so the list is provable for any reader, signed in or out.
 */
export function subscribePublicQuestions(
  sessionId: string,
  cb: (questions: SessionQuestion[]) => void,
): Unsubscribe {
  const q = query(
    questionsCol(sessionId),
    where('hidden', '==', false),
    where('answerText', '>', ''),
    orderBy('answerText'),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => toQuestion(d.id, d.data() as Record<string, unknown>))
        .filter(isPubliclyVisible);
      list.sort((a, b) => a.createdAt - b.createdAt);
      cb(list);
    },
    (err) => {
      console.warn('[purohitSessions] subscribePublicQuestions error:', err);
      cb([]);
    },
  );
}

/** Every question on a session — only the session's purohit may read
 *  this list under the rules (sessPurohitUid branch). */
export function subscribeAllQuestions(
  sessionId: string,
  cb: (questions: SessionQuestion[]) => void,
): Unsubscribe {
  const q = query(questionsCol(sessionId), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => toQuestion(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => {
      console.warn('[purohitSessions] subscribeAllQuestions error:', err);
      cb([]);
    },
  );
}

/** The asker's own questions on a session (asker read branch). */
export function subscribeOwnQuestions(
  sessionId: string,
  askerUid: string,
  cb: (questions: SessionQuestion[]) => void,
): Unsubscribe {
  const q = query(questionsCol(sessionId), where('askerUid', '==', askerUid));
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => toQuestion(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => {
      console.warn('[purohitSessions] subscribeOwnQuestions error:', err);
      cb([]);
    },
  );
}

/** Purohit answers a question (answer fields only, per the diff). */
export async function answerQuestion(
  sessionId: string,
  questionId: string,
  answerText: string,
): Promise<void> {
  const now = Date.now();
  await updateDoc(questionDoc(sessionId, questionId), {
    answerText: cleanAnswerText(answerText),
    answeredAt: now,
    updatedAt: now,
  });
}

/**
 * Purohit hides/unhides a question. Contract nuance: the update rule
 * requires the post-update answerText to be a string, so hiding an
 * unanswered question (answerText still null) settles it to '' in the
 * same write — '' never passes the public `answerText != ''` branch,
 * so nothing becomes visible by doing this.
 */
export async function setQuestionHidden(
  sessionId: string,
  question: Pick<SessionQuestion, 'id' | 'answerText'>,
  hidden: boolean,
): Promise<void> {
  await updateDoc(questionDoc(sessionId, question.id), {
    hidden,
    ...(question.answerText === null ? { answerText: '' } : {}),
    updatedAt: Date.now(),
  });
}
