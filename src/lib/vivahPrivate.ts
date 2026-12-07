/**
 * vivahPrivate.ts — the candidate's private room, on-device only.
 * =====================================================================
 * Shortlists and guardian notes are the candidate's (or their
 * guardian's) PRIVATE working data. Vivah profile documents are
 * readable by every tenant member of the workspace, so this data must
 * never ride on them — it lives on the device, keyed by workspace +
 * operator, exactly like the app's other local planes (demoVivah,
 * the Samskara store). Nobody — not the desk, not the institution,
 * not another member — can see who a candidate shortlisted or what
 * their mother noted beside a name. That invisibility is the
 * placement design's core promise (personal view = private room).
 *
 * The pure functions own the shape (parse / toggle / set-note) so
 * they are unit-testable without a DOM; thin wrappers bind them to
 * localStorage.
 */

export interface VivahPrivateState {
  /** Profile uids the operator has shortlisted. */
  shortlist: string[];
  /** Private notes keyed by profile uid (guardian notes included). */
  notes: Record<string, string>;
}

export const EMPTY_PRIVATE: VivahPrivateState = { shortlist: [], notes: {} };

export function vivahPrivateKey(workspaceId: string, operatorUid: string): string {
  return `sb_vivah_private_${workspaceId}_${operatorUid}`;
}

/** The desk-level settings key (the named Vivah sevak). Device-local:
 *  a display designation, not an access control. */
export function vivahDeskKey(workspaceId: string): string {
  return `sb_vivah_desk_${workspaceId}`;
}

export function parseVivahPrivate(raw: string | null): VivahPrivateState {
  if (!raw) return { ...EMPTY_PRIVATE };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY_PRIVATE };
    const shortlist = Array.isArray(parsed.shortlist)
      ? parsed.shortlist.filter((x: unknown): x is string => typeof x === 'string')
      : [];
    const notes: Record<string, string> = {};
    if (parsed.notes && typeof parsed.notes === 'object') {
      for (const [k, v] of Object.entries(parsed.notes as Record<string, unknown>)) {
        if (typeof v === 'string') notes[k] = v;
      }
    }
    return { shortlist, notes };
  } catch {
    return { ...EMPTY_PRIVATE };
  }
}

export function toggleShortlist(state: VivahPrivateState, profileUid: string): VivahPrivateState {
  const has = state.shortlist.includes(profileUid);
  return {
    ...state,
    shortlist: has
      ? state.shortlist.filter((u) => u !== profileUid)
      : [...state.shortlist, profileUid],
  };
}

export function setPrivateNote(
  state: VivahPrivateState,
  profileUid: string,
  note: string
): VivahPrivateState {
  const notes = { ...state.notes };
  if (note.trim().length === 0) delete notes[profileUid];
  else notes[profileUid] = note;
  return { ...state, notes };
}

export function loadVivahPrivate(workspaceId: string, operatorUid: string): VivahPrivateState {
  try {
    return parseVivahPrivate(localStorage.getItem(vivahPrivateKey(workspaceId, operatorUid)));
  } catch {
    return { ...EMPTY_PRIVATE };
  }
}

export function saveVivahPrivate(
  workspaceId: string,
  operatorUid: string,
  state: VivahPrivateState
): void {
  try {
    localStorage.setItem(vivahPrivateKey(workspaceId, operatorUid), JSON.stringify(state));
  } catch { /* quota → in-memory copy still applies for the session */ }
}

export interface VivahDeskSettings {
  sevakName?: string;
}

export function loadVivahDeskSettings(workspaceId: string): VivahDeskSettings {
  try {
    const raw = localStorage.getItem(vivahDeskKey(workspaceId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveVivahDeskSettings(workspaceId: string, settings: VivahDeskSettings): void {
  try {
    localStorage.setItem(vivahDeskKey(workspaceId), JSON.stringify(settings));
  } catch { /* display designation only — losing it loses nothing */ }
}
