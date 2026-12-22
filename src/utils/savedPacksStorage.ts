import { GamePack, parseGamePackJson } from '../types/gamePack';

export const SAVED_PACKS_STORAGE_KEY = 'classroom_wof_saved_packs_v1';

export interface SavedPackEntry {
  id: string;
  savedAt: number;
  pack: GamePack;
}

function readStoredArray(): unknown[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(SAVED_PACKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    // Corrupt JSON or unavailable storage behaves like an empty library.
    return [];
  }
}

function persistEntries(entries: SavedPackEntry[]) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(SAVED_PACKS_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore quota and private-mode storage errors.
  }
}

function sortEntries(entries: SavedPackEntry[]): SavedPackEntry[] {
  return [...entries].sort((a, b) => b.savedAt - a.savedAt);
}

function createEntryId(taken: Set<string>): string {
  let id = '';
  do {
    id = `saved-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  } while (taken.has(id));
  return id;
}

/** Sanitizes a pack through the export/import pipeline, keeping a clone on failure. */
function sanitizePack(pack: GamePack): GamePack {
  let serialized: string;
  try {
    serialized = JSON.stringify(pack);
  } catch {
    return pack;
  }
  const result = parseGamePackJson(serialized);
  if (result.pack) return result.pack;
  try {
    return JSON.parse(serialized) as GamePack;
  } catch {
    return pack;
  }
}

export function loadSavedPacks(): SavedPackEntry[] {
  const entries: SavedPackEntry[] = [];

  for (const raw of readStoredArray()) {
    if (!raw || typeof raw !== 'object') continue;
    const candidate = raw as Partial<SavedPackEntry>;

    if (typeof candidate.id !== 'string' || !candidate.id.trim()) continue;
    if (typeof candidate.savedAt !== 'number' || !Number.isFinite(candidate.savedAt)) continue;

    const result = parseGamePackJson(JSON.stringify(candidate.pack ?? null));
    if (!result.pack) continue;

    entries.push({ id: candidate.id, savedAt: candidate.savedAt, pack: result.pack });
  }

  return sortEntries(entries);
}

export function savePackToLibrary(
  pack: GamePack,
  existingId?: string
): { entry: SavedPackEntry; entries: SavedPackEntry[] } {
  const cleanPack = sanitizePack(pack);
  const current = loadSavedPacks();
  const maxSavedAt = current.reduce((max, item) => Math.max(max, item.savedAt), 0);

  // Keep savedAt strictly increasing so the newest save always sorts first,
  // even when two saves land inside the same millisecond.
  const savedAt = Math.max(Date.now(), maxSavedAt + 1);

  const existingIndex = existingId ? current.findIndex((item) => item.id === existingId) : -1;
  let entry: SavedPackEntry;
  let nextEntries: SavedPackEntry[];

  if (existingIndex >= 0) {
    entry = { id: current[existingIndex].id, savedAt, pack: cleanPack };
    nextEntries = current.map((item, idx) => (idx === existingIndex ? entry : item));
  } else {
    entry = {
      id: createEntryId(new Set(current.map((item) => item.id))),
      savedAt,
      pack: cleanPack,
    };
    nextEntries = [entry, ...current];
  }

  const sortedEntries = sortEntries(nextEntries);
  persistEntries(sortedEntries);
  return { entry, entries: sortedEntries };
}

export function deleteSavedPack(id: string): SavedPackEntry[] {
  const remaining = loadSavedPacks().filter((entry) => entry.id !== id);
  persistEntries(remaining);
  return remaining;
}

export function importJsonToLibrary(
  rawText: string
): { entry?: SavedPackEntry; entries?: SavedPackEntry[]; error?: string } {
  const result = parseGamePackJson(rawText);
  if (result.error || !result.pack) {
    return { error: result.error ?? 'Invalid JSON game pack.' };
  }

  const { entry, entries } = savePackToLibrary(result.pack);
  return { entry, entries };
}
