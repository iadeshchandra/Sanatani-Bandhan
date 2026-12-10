/**
 * lib/sadhanaShares.ts — RULES-FEATURES (F2) Sadhana mentor shares.
 * =====================================================================
 * A devotee may open parts of their sadhana to a named mentor (a
 * purohit identity): which CATEGORIES are shared — japa / vrata /
 * sankalpa — and nothing else. The share document carries NO practice
 * data at all: the devotee's japa counts, vrata and sankalpa stay
 * device-local in the solo store. The share is a consent declaration
 * plus a thread of Ashirvad notes from the mentor.
 *
 * Consent model (deliberate, per the live rules): the DEVOTEE creates
 * and can revoke at any moment; there is NO mentor-accept step — the
 * rules have no field for one, and this module does not fake one.
 * Default is NOTHING shared (all categories false at birth).
 *
 * The write shapes mirror the LIVE firestore.rules block for
 * `sadhanaShares/{id}` byte-for-byte:
 * - create hasOnly [devoteeUid, mentorUid, categories, revoked,
 *   ashirvadNotes, createdAt, updatedAt]; devoteeUid == caller;
 *   mentorUid a non-empty string ≠ devotee; categories a map whose
 *   japa/vrata/sankalpa are booleans; revoked born false;
 *   ashirvadNotes born empty.
 * - devotee update diff ⊆ [categories, revoked, updatedAt].
 * - mentor update: EXACTLY one appended note — the list grows by one
 *   (≤100), the new note's byUid == caller, text 1–500. Append-only:
 *   notes are never edited or removed by anyone's update.
 * - mentor read only while revoked == false (the incoming query below
 *   carries that constraint so it is provable under the rules).
 */
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';

/* ------------------------------------------------------------------ */
/* Pure model                                                          */
/* ------------------------------------------------------------------ */

export type SadhanaCategory = 'japa' | 'vrata' | 'sankalpa';

export const SADHANA_CATEGORIES: readonly SadhanaCategory[] = ['japa', 'vrata', 'sankalpa'];

export interface SadhanaCategories {
  japa: boolean;
  vrata: boolean;
  sankalpa: boolean;
}

/** The birth state: nothing shared until the devotee chooses. */
export const NO_CATEGORIES: SadhanaCategories = { japa: false, vrata: false, sankalpa: false };

export interface AshirvadNote {
  byUid: string;
  text: string;
  /** Epoch ms the note was written (client clock; display only). */
  at: number;
}

export interface SadhanaShare {
  id: string;
  devoteeUid: string;
  mentorUid: string;
  categories: SadhanaCategories;
  revoked: boolean;
  ashirvadNotes: AshirvadNote[];
  createdAt: number;
  updatedAt: number;
}

export const NOTE_MAX = 500;
export const NOTES_CAP = 100;

export function cleanCategories(c: Partial<SadhanaCategories> | undefined): SadhanaCategories {
  return {
    japa: c?.japa === true,
    vrata: c?.vrata === true,
    sankalpa: c?.sankalpa === true,
  };
}

export function openedCategories(c: SadhanaCategories): SadhanaCategory[] {
  return SADHANA_CATEGORIES.filter((k) => c[k]);
}

export function anyCategoryOpen(c: SadhanaCategories): boolean {
  return c.japa || c.vrata || c.sankalpa;
}

/** The exact create document for a share — no extra keys, ever. */
export function buildShareDoc(input: {
  devoteeUid: string;
  mentorUid: string;
  categories: SadhanaCategories;
  now: number;
}): Record<string, unknown> {
  return {
    devoteeUid: input.devoteeUid,
    mentorUid: input.mentorUid,
    categories: cleanCategories(input.categories),
    revoked: false,
    ashirvadNotes: [],
    createdAt: input.now,
    updatedAt: input.now,
  };
}

export function buildNote(byUid: string, text: string, now: number): AshirvadNote {
  return { byUid, text: text.trim().slice(0, NOTE_MAX), at: now };
}

/**
 * Append exactly one note — the pure mirror of the rules'
 * shareNoteAppendOk: the result must be the old list plus one.
 * Returns null when the append would break the contract (cap
 * reached, empty text) so the caller can say so honestly.
 */
export function appendNote(
  notes: readonly AshirvadNote[],
  note: AshirvadNote,
): AshirvadNote[] | null {
  if (notes.length >= NOTES_CAP) return null;
  if (!note.byUid || note.text.trim().length < 1) return null;
  return [...notes, note];
}

function toMillis(v: unknown): number {
  if (typeof v === 'number') return v;
  if (v && typeof v === 'object' && typeof (v as { toMillis?: unknown }).toMillis === 'function') {
    return (v as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function toShare(id: string, data: Record<string, unknown>): SadhanaShare {
  const notes = Array.isArray(data.ashirvadNotes)
    ? (data.ashirvadNotes as Record<string, unknown>[])
        .filter((n) => n && typeof n === 'object')
        .map((n) => ({
          byUid: typeof n.byUid === 'string' ? n.byUid : '',
          text: typeof n.text === 'string' ? n.text : '',
          at: toMillis(n.at),
        }))
    : [];
  return {
    id,
    devoteeUid: typeof data.devoteeUid === 'string' ? data.devoteeUid : '',
    mentorUid: typeof data.mentorUid === 'string' ? data.mentorUid : '',
    categories: cleanCategories(data.categories as Partial<SadhanaCategories>),
    revoked: data.revoked === true,
    ashirvadNotes: notes,
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

/* ------------------------------------------------------------------ */
/* Firestore I/O                                                       */
/* ------------------------------------------------------------------ */

const sharesCol = () => collection(db, 'sadhanaShares');
const shareDoc = (shareId: string) => doc(db, 'sadhanaShares', shareId);

/** Create a share as the devotee. Returns the doc id. */
export async function createShare(input: {
  devoteeUid: string;
  mentorUid: string;
  categories: SadhanaCategories;
}): Promise<string> {
  const ref = await addDoc(sharesCol(), buildShareDoc({ ...input, now: Date.now() }));
  return ref.id;
}

/** Devotee changes which categories are open (diff-limited write). */
export async function updateShareCategories(
  shareId: string,
  categories: SadhanaCategories,
): Promise<void> {
  await updateDoc(shareDoc(shareId), {
    categories: cleanCategories(categories),
    updatedAt: Date.now(),
  });
}

/** Devotee revokes (or re-opens) the share. Revoking ends the
 *  mentor's read access immediately under the rules. */
export async function setShareRevoked(shareId: string, revoked: boolean): Promise<void> {
  await updateDoc(shareDoc(shareId), { revoked, updatedAt: Date.now() });
}

/**
 * Mentor appends ONE Ashirvad note. `currentNotes` must be the list
 * from the live snapshot — the rules require the stored list to grow
 * by exactly one, so the write is built from what was last read.
 */
export async function appendAshirvadNote(
  shareId: string,
  currentNotes: readonly AshirvadNote[],
  note: AshirvadNote,
): Promise<boolean> {
  const next = appendNote(currentNotes, note);
  if (!next) return false;
  await updateDoc(shareDoc(shareId), { ashirvadNotes: next });
  return true;
}

/** Shares I created (devotee side). */
export function subscribeMyShares(
  devoteeUid: string,
  cb: (shares: SadhanaShare[]) => void,
): Unsubscribe {
  const q = query(sharesCol(), where('devoteeUid', '==', devoteeUid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => toShare(d.id, d.data() as Record<string, unknown>));
      list.sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    },
    (err) => {
      console.warn('[sadhanaShares] subscribeMyShares error:', err);
      cb([]);
    },
  );
}

/**
 * Shares opened TO me as mentor. The revoked == false constraint is
 * part of the query because the rules grant the mentor read only
 * while the share lives — the constraint makes the list provable.
 */
export function subscribeIncomingShares(
  mentorUid: string,
  cb: (shares: SadhanaShare[]) => void,
): Unsubscribe {
  const q = query(
    sharesCol(),
    where('mentorUid', '==', mentorUid),
    where('revoked', '==', false),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => toShare(d.id, d.data() as Record<string, unknown>));
      list.sort((a, b) => b.createdAt - a.createdAt);
      cb(list);
    },
    (err) => {
      console.warn('[sadhanaShares] subscribeIncomingShares error:', err);
      cb([]);
    },
  );
}

/* ------------------------------------------------------------------ */
/* Mentor directory (the public purohits collection)                   */
/* ------------------------------------------------------------------ */

export interface MentorOption {
  uid: string;
  displayName: string;
  tier: string;
}

/** Mentors are picked from the public purohit directory — an existing
 *  identity, never a free-typed name. */
export function subscribeMentors(cb: (mentors: MentorOption[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'purohits'),
    (snap) => {
      const list: MentorOption[] = [];
      for (const d of snap.docs) {
        const data = d.data() as Record<string, unknown>;
        const uid = typeof data.uid === 'string' ? data.uid : '';
        const displayName = typeof data.displayName === 'string' ? data.displayName : '';
        if (!uid || !displayName) continue;
        list.push({
          uid,
          displayName,
          tier: typeof data.verificationTier === 'string' ? data.verificationTier : '',
        });
      }
      list.sort((a, b) => a.displayName.localeCompare(b.displayName));
      cb(list);
    },
    (err) => {
      console.warn('[sadhanaShares] subscribeMentors error:', err);
      cb([]);
    },
  );
}
