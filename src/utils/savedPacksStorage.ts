import {
  GamePack,
  PuzzleItem,
  TeamConfig,
  WheelWedgeConfig,
  parseGamePackJson,
  parseGamePackOrBackupJson,
} from '../types/gamePack';
import { DEFAULT_VOWEL_COST } from './showSessionRules';

export const SAVED_PACKS_STORAGE_KEY = 'classroom_wof_saved_packs_v1';

export interface SavedPackEntry {
  id: string;
  savedAt: number;
  pack: GamePack;
}

export interface PersistResult {
  ok: boolean;
  error?: string;
}

export interface SavePackResult {
  entry: SavedPackEntry;
  entries: SavedPackEntry[];
  persisted: boolean;
  error?: string;
}

export interface ImportLibraryResult {
  entry?: SavedPackEntry;
  entries?: SavedPackEntry[];
  importedCount?: number;
  warnings?: string[];
  persisted?: boolean;
  error?: string;
}

/** A stored timestamp further than this in the future is treated as a skewed clock. */
const SAVED_AT_SKEW_TOLERANCE_MS = 60_000;
const WRITE_FAILED_MESSAGE = 'Saved games could not be written to this browser storage.';

const REPAIR_WEDGES: WheelWedgeConfig[] = [
  { id: 'wedge-1', label: '100', type: 'POINTS', value: 100, color: '#3B82F6', textColor: '#FFFFFF' },
  { id: 'wedge-2', label: '200', type: 'POINTS', value: 200, color: '#8B5CF6', textColor: '#FFFFFF' },
  { id: 'wedge-3', label: '300', type: 'POINTS', value: 300, color: '#10B981', textColor: '#FFFFFF' },
  {
    id: 'wedge-4',
    label: 'DOUBLE POINTS',
    type: 'DOUBLE_POINTS',
    value: 200,
    color: '#EC4899',
    textColor: '#FFFFFF',
  },
  {
    id: 'wedge-5',
    label: 'FREE LETTER',
    type: 'FREE_LETTER',
    value: 0,
    color: '#F59E0B',
    textColor: '#FFFFFF',
  },
  { id: 'wedge-6', label: 'SKIP TURN', type: 'SKIP_TURN', value: 0, color: '#64748B', textColor: '#FFFFFF' },
  { id: 'wedge-7', label: 'OOPS HALF', type: 'OOPS_HALF', value: 0, color: '#F97316', textColor: '#FFFFFF' },
  { id: 'wedge-8', label: 'BANKRUPT', type: 'BANKRUPT', value: 0, color: '#111827', textColor: '#FFFFFF' },
];

const REPAIR_TEAMS: TeamConfig[] = [
  { id: 'team-1', name: 'Red Stars', color: '#EF4444' },
  { id: 'team-2', name: 'Blue Rockets', color: '#3B82F6' },
];

const REPAIR_PUZZLE: PuzzleItem = {
  id: 'puzzle-1',
  category: 'Word Fun',
  phrase: 'HELLO CLASS',
  clue: '',
};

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

/** Writes the library, reporting quota and private-mode failures instead of hiding them. */
function persistEntries(entries: SavedPackEntry[]): PersistResult {
  try {
    if (typeof localStorage === 'undefined') {
      return { ok: false, error: WRITE_FAILED_MESSAGE };
    }
    localStorage.setItem(SAVED_PACKS_STORAGE_KEY, JSON.stringify(entries));
    return { ok: true };
  } catch (error) {
    const message =
      error instanceof Error && error.message ? error.message : WRITE_FAILED_MESSAGE;
    return { ok: false, error: message };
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

/** A complete, playable pack used to repair entries whose own fields are unusable. */
function createRepairDefaults(): GamePack {
  return {
    schemaVersion: 1,
    title: 'Classroom Wheel Show',
    theme: 'carnival',
    ageLevel: 'early-elementary',
    freeVowels: false,
    vowelCost: DEFAULT_VOWEL_COST,
    autoRevealFirstLetter: false,
    showClueByDefault: true,
    teams: REPAIR_TEAMS.map((team) => ({ ...team })),
    wedges: REPAIR_WEDGES.map((wedge) => ({ ...wedge })),
    puzzles: [{ ...REPAIR_PUZZLE }],
  };
}

/**
 * Rebuilds a pack the parser rejected by filling in validated defaults for its broken
 * collections, then parsing that candidate again. Nothing is trusted without the parser.
 */
function repairPack(candidate: unknown): GamePack {
  const defaults = createRepairDefaults();
  const source: Record<string, unknown> =
    candidate && typeof candidate === 'object' && !Array.isArray(candidate)
      ? { ...(candidate as Record<string, unknown>) }
      : {};

  const repaired: Record<string, unknown> = { ...defaults, ...source, schemaVersion: 1 };
  if (!Array.isArray(repaired.puzzles) || repaired.puzzles.length === 0) {
    repaired.puzzles = defaults.puzzles;
  }
  if (!Array.isArray(repaired.wedges) || repaired.wedges.length < 6) {
    repaired.wedges = defaults.wedges;
  }
  if (!Array.isArray(repaired.teams) || repaired.teams.length === 0) {
    repaired.teams = defaults.teams;
  }

  try {
    const result = parseGamePackJson(JSON.stringify(repaired));
    if (result.pack) return result.pack;
  } catch {
    // Unserialisable input falls through to the validated defaults.
  }

  return defaults;
}

/** Sanitizes a pack through the export/import pipeline, repairing it when it is invalid. */
function sanitizePack(pack: GamePack): GamePack {
  try {
    const result = parseGamePackJson(JSON.stringify(pack));
    if (result.pack) return result.pack;
  } catch {
    // Unserialisable input is repaired field by field below.
  }

  return repairPack(pack);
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

export function savePackToLibrary(pack: GamePack, existingId?: string): SavePackResult {
  const cleanPack = sanitizePack(pack);
  const current = loadSavedPacks();
  const maxSavedAt = current.reduce((max, item) => Math.max(max, item.savedAt), 0);

  // Keep savedAt strictly increasing so the newest save always sorts first, without
  // drifting further into the future when a stored entry already carries a skewed stamp.
  const now = Date.now();
  const savedAt = maxSavedAt > now + SAVED_AT_SKEW_TOLERANCE_MS ? now : Math.max(now, maxSavedAt + 1);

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
  const persisted = persistEntries(sortedEntries);
  return {
    entry,
    entries: sortedEntries,
    persisted: persisted.ok,
    ...(persisted.error ? { error: persisted.error } : {}),
  };
}

export function deleteSavedPack(id: string): SavedPackEntry[] {
  const remaining = loadSavedPacks().filter((entry) => entry.id !== id);
  persistEntries(remaining);
  return remaining;
}

/**
 * Imports a single pack or a multi-pack backup envelope into the library, saving every
 * pack it contains.
 */
export function importJsonToLibrary(rawText: string): ImportLibraryResult {
  const parsed = parseGamePackOrBackupJson(rawText);
  if (parsed.error || !parsed.packs || parsed.packs.length === 0) {
    return {
      error: parsed.error ?? 'Invalid JSON game pack.',
      ...(parsed.warnings && parsed.warnings.length > 0 ? { warnings: parsed.warnings } : {}),
    };
  }

  let firstEntry: SavedPackEntry | undefined;
  let entries = loadSavedPacks();
  let persisted = true;
  let persistError: string | undefined;

  for (const pack of parsed.packs) {
    const saved = savePackToLibrary(pack);
    firstEntry = firstEntry ?? saved.entry;
    entries = saved.entries;
    persisted = persisted && saved.persisted;
    persistError = persistError ?? saved.error;
  }

  return {
    entry: firstEntry,
    entries,
    importedCount: parsed.packs.length,
    persisted,
    ...(parsed.warnings && parsed.warnings.length > 0 ? { warnings: parsed.warnings } : {}),
    ...(persistError ? { error: persistError } : {}),
  };
}

/** Notifies the library UI whenever another tab rewrites the saved-pack storage key. */
export function subscribeSavedPacksStorage(
  listener: (entries: SavedPackEntry[]) => void
): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== SAVED_PACKS_STORAGE_KEY) return;
    listener(loadSavedPacks());
  };

  window.addEventListener('storage', handleStorage);
  return () => window.removeEventListener('storage', handleStorage);
}
