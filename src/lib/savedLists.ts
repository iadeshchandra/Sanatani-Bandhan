/**
 * lib/savedLists.ts — WAVE 3 (W3.11): save-to-lists for Locations discovery.
 * =====================================================================
 * The Maps/Airbnb pattern, kept honest and offline: a person keeps
 * named lists of places ("Want to visit", "Family yatra") on THIS
 * device. Each saved entry is a snapshot (name, area, kind, page link)
 * so the list reads correctly with the network off and never depends
 * on the source still existing. Device-local localStorage only — no
 * account, no sync, no sharing, nothing inferred about anyone.
 */

export interface SavedPlace {
  /** Stable key from the discovery card (href or id). */
  key: string;
  name: string;
  area: string;
  kind: string;
  href?: string;
  savedAt: number;
}

export interface SavedList {
  id: string;
  name: string;
  places: SavedPlace[];
}

const STORAGE_KEY = 'sb_saved_lists_v1';
export const DEFAULT_LIST_NAME = 'Want to visit';

function readRaw(): SavedList[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (l): l is SavedList =>
        !!l && typeof l.id === 'string' && typeof l.name === 'string' && Array.isArray(l.places),
    );
  } catch {
    return [];
  }
}

function writeRaw(lists: SavedList[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lists));
  } catch {
    /* quota — the in-memory result of the call still stands for the session */
  }
}

/** All lists; the default list always exists (created lazily on read). */
export function loadSavedLists(): SavedList[] {
  const lists = readRaw();
  if (lists.length === 0) {
    return [{ id: 'default', name: DEFAULT_LIST_NAME, places: [] }];
  }
  return lists;
}

export function createList(name: string, now: number): SavedList[] {
  const clean = name.trim().slice(0, 60);
  const lists = loadSavedLists();
  if (!clean || lists.some((l) => l.name.toLowerCase() === clean.toLowerCase())) return lists;
  const next = [...lists, { id: `list_${now.toString(36)}`, name: clean, places: [] }];
  writeRaw(next);
  return next;
}

export function isSaved(lists: readonly SavedList[], listId: string, key: string): boolean {
  return lists.find((l) => l.id === listId)?.places.some((p) => p.key === key) ?? false;
}

/** Toggle a place in a list; returns the new lists (also persisted). */
export function toggleSavedPlace(
  lists: readonly SavedList[],
  listId: string,
  place: Omit<SavedPlace, 'savedAt'>,
  now: number,
): SavedList[] {
  const next = lists.map((l) => {
    if (l.id !== listId) return l;
    const has = l.places.some((p) => p.key === place.key);
    return {
      ...l,
      places: has
        ? l.places.filter((p) => p.key !== place.key)
        : [...l.places, { ...place, savedAt: now }],
    };
  });
  writeRaw(next);
  return next;
}

export function totalSaved(lists: readonly SavedList[]): number {
  return lists.reduce((n, l) => n + l.places.length, 0);
}
