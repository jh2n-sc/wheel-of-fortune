import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GamePack, WheelWedgeConfig } from '../src/types/gamePack';

/**
 * Wave 0-A contract tests (suites W0-A5, W0-A6, W0-A7).
 *
 * Wave 1 hardens the import/backup pipeline that these suites pin down:
 *   - `src/types/gamePack.ts`         (finite numeric clamps, schema-version gate,
 *                                      Unicode-safe phrases, truncation warnings, new
 *                                      `parseGamePackOrBackupJson` envelope parser)
 *   - `src/utils/savedPacksStorage.ts` (honest quota failures, multi-pack backup import,
 *                                      bounded `savedAt` clock-skew guard, storage
 *                                      subscriptions, no unvalidated cast fallback)
 *
 * Contract-first: every assertion is a requirement on the Wave 1 code, so a failure
 * here means the hardening has not landed yet. The storage and parser modules are
 * loaded dynamically so a missing export reports its own failure instead of failing
 * the whole file at collection time.
 */

interface ParseResultContract {
  pack?: GamePack;
  error?: string;
  warnings?: string[];
}

interface BackupParseResultContract {
  packs?: GamePack[];
  error?: string;
}

interface GamePackParseContract {
  parseGamePackJson: (rawText: string) => ParseResultContract;
}

interface GamePackBackupParseContract {
  parseGamePackOrBackupJson: (rawText: string) => BackupParseResultContract;
}

interface SavedPackEntryContract {
  id: string;
  savedAt: number;
  pack: GamePack;
}

interface SaveResultContract {
  entry: SavedPackEntryContract;
  entries: SavedPackEntryContract[];
  persisted: boolean;
  error?: string;
}

interface ImportResultContract {
  entry?: SavedPackEntryContract;
  entries?: SavedPackEntryContract[];
  error?: string;
}

interface SavedPacksStorageContract {
  SAVED_PACKS_STORAGE_KEY: string;
  loadSavedPacks: () => SavedPackEntryContract[];
  savePackToLibrary: (pack: GamePack, existingId?: string) => SaveResultContract;
  importJsonToLibrary: (rawText: string) => ImportResultContract;
  subscribeSavedPacksStorage: (listener: () => void) => () => void;
}

const ROOT_DIR = path.resolve(__dirname, '..');
const SAVED_PACKS_SOURCE_PATH = 'src/utils/savedPacksStorage.ts';
const SAVED_PACKS_KEY = 'classroom_wof_saved_packs_v1';

/**
 * Resolves a source module at runtime. The specifier is deliberately computed: a static
 * specifier would make Vite fail the whole file while a Wave 1 module does not exist yet,
 * hiding the contract items that are already satisfiable.
 */
async function loadSourceModule(modulePath: string): Promise<Record<string, unknown>> {
  const specifier = `../${modulePath.replace(/\.ts$/, '')}`;
  return (await import(/* @vite-ignore */ specifier)) as Record<string, unknown>;
}

async function requireContractModule<T>(
  modulePath: string,
  requiredExports: readonly string[]
): Promise<T> {
  let loaded: Record<string, unknown>;
  try {
    loaded = await loadSourceModule(modulePath);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${modulePath} could not be loaded (${reason}). Wave 1 owns this module.`);
  }

  const missing = requiredExports.filter((name) => !(name in loaded));
  if (missing.length > 0) {
    throw new Error(`${modulePath} is missing the Wave 1 contract exports: ${missing.join(', ')}.`);
  }

  return loaded as unknown as T;
}

function makeWedge(
  index: number,
  type: WheelWedgeConfig['type'] = 'POINTS',
  value = 100
): WheelWedgeConfig {
  return {
    id: `wedge-${index}`,
    label: type === 'POINTS' ? String(value) : type,
    type,
    value,
    color: '#3B82F6',
    textColor: '#FFFFFF',
  };
}

const BASE_WEDGES: WheelWedgeConfig[] = [
  makeWedge(1, 'POINTS', 100),
  makeWedge(2, 'POINTS', 200),
  makeWedge(3, 'POINTS', 300),
  makeWedge(4, 'POINTS', 400),
  makeWedge(5, 'DOUBLE_POINTS', 200),
  makeWedge(6, 'FREE_LETTER', 0),
  makeWedge(7, 'SKIP_TURN', 0),
  makeWedge(8, 'BANKRUPT', 0),
];

function makeValidPack(overrides: Partial<GamePack> = {}): GamePack {
  const base: GamePack = {
    schemaVersion: 1,
    title: 'Classroom Show',
    theme: 'carnival',
    ageLevel: 'early-elementary',
    freeVowels: false,
    vowelCost: 150,
    autoRevealFirstLetter: false,
    showClueByDefault: true,
    teams: [
      { id: 'team-1', name: 'Red Stars', color: '#EF4444' },
      { id: 'team-2', name: 'Blue Rockets', color: '#3B82F6' },
    ],
    wedges: BASE_WEDGES.map((wedge) => ({ ...wedge })),
    puzzles: [
      { id: 'puzzle-1', category: 'Weather', phrase: 'SUNNY DAY', clue: 'Bright and warm' },
    ],
  };

  return { ...base, ...overrides };
}

/**
 * Serialises a pack, optionally injecting invalid values (or raw JSON literals such as
 * `1e999`, which `JSON.stringify` cannot produce).
 */
function makePackText(
  overrides: Record<string, unknown> = {},
  mutateRawJson?: (raw: string) => string
): string {
  const raw = JSON.stringify({ ...makeValidPack(), ...overrides });
  return mutateRawJson ? mutateRawJson(raw) : raw;
}

let gamePackParseModule: GamePackParseContract | null = null;

async function requireGamePackParser(): Promise<GamePackParseContract> {
  if (!gamePackParseModule) {
    gamePackParseModule = await requireContractModule<GamePackParseContract>(
      'src/types/gamePack.ts',
      ['parseGamePackJson']
    );
  }
  return gamePackParseModule;
}

let backupParseModule: GamePackBackupParseContract | null = null;

async function requireBackupParser(): Promise<GamePackBackupParseContract> {
  if (!backupParseModule) {
    backupParseModule = await requireContractModule<GamePackBackupParseContract>(
      'src/types/gamePack.ts',
      ['parseGamePackOrBackupJson']
    );
  }
  return backupParseModule;
}

function requirePack(result: ParseResultContract): GamePack {
  expect(
    result.error,
    `parseGamePackJson rejected a valid pack: ${result.error ?? ''}`
  ).toBeUndefined();
  if (!result.pack) throw new Error('parseGamePackJson returned neither a pack nor an error');
  return result.pack;
}

/* ------------------------------------------------------------------------- *
 * W0-A5 - hardened GamePack parsing
 * ------------------------------------------------------------------------- */

describe('Suite W0-A5: gamePack finite-number, version, Unicode and warning contracts', () => {
  it('parses a valid pack and keeps its playable fields', async () => {
    const { parseGamePackJson } = await requireGamePackParser();

    const pack = requirePack(parseGamePackJson(makePackText()));

    expect(pack.schemaVersion).toBe(1);
    expect(pack.title).toBe('Classroom Show');
    expect(pack.vowelCost).toBe(150);
    expect(pack.teams).toHaveLength(2);
    expect(pack.wedges).toHaveLength(8);
    expect(pack.puzzles[0]?.phrase).toBe('SUNNY DAY');
  });

  it('never yields NaN for a non-numeric vowelCost', async () => {
    const { parseGamePackJson } = await requireGamePackParser();

    const pack = requirePack(parseGamePackJson(makePackText({ vowelCost: 'abc' })));

    expect(Number.isFinite(pack.vowelCost)).toBe(true);
    expect(pack.vowelCost).toBe(150);
    expect(Number.isNaN(pack.vowelCost)).toBe(false);
  });

  it('never yields Infinity from 1e999 numeric literals', async () => {
    const { parseGamePackJson } = await requireGamePackParser();
    const infiniteVowelCost = makePackText({}, (raw) =>
      raw.replace('"vowelCost":150', '"vowelCost":1e999')
    );
    const infiniteWedgeValues = makePackText({}, (raw) =>
      raw.replace(/"value":\d+/g, '"value":1e999')
    );

    const packFromVowelCost = requirePack(parseGamePackJson(infiniteVowelCost));
    expect(Number.isFinite(packFromVowelCost.vowelCost)).toBe(true);
    expect(packFromVowelCost.vowelCost).toBeGreaterThanOrEqual(50);
    expect(packFromVowelCost.vowelCost).toBeLessThanOrEqual(500);

    const packFromWedges = requirePack(parseGamePackJson(infiniteWedgeValues));
    for (const wedge of packFromWedges.wedges) {
      expect(Number.isFinite(wedge.value), `wedge ${wedge.id} value must be finite`).toBe(true);
    }
  });

  it('clamps vowelCost into the 50-500 range used by the settings screen', async () => {
    const { parseGamePackJson } = await requireGamePackParser();

    const tooLow = requirePack(parseGamePackJson(makePackText({ vowelCost: 10 })));
    expect(tooLow.vowelCost).toBe(50);

    const tooHigh = requirePack(parseGamePackJson(makePackText({ vowelCost: 9999 })));
    expect(tooHigh.vowelCost).toBe(500);

    const inRange = requirePack(parseGamePackJson(makePackText({ vowelCost: 225 })));
    expect(inRange.vowelCost).toBe(225);
  });

  it('rejects unsupported schema versions with a version error', async () => {
    const { parseGamePackJson } = await requireGamePackParser();

    for (const schemaVersion of [2, 0]) {
      const result = parseGamePackJson(makePackText({ schemaVersion }));

      expect(result.pack, `schemaVersion ${schemaVersion} must be rejected`).toBeUndefined();
      expect(result.error).toBeTruthy();
      expect(result.error).toMatch(/version/i);
    }
  });

  it('preserves Unicode phrases instead of stripping accented letters', async () => {
    const { parseGamePackJson } = await requireGamePackParser();

    const pack = requirePack(
      parseGamePackJson(
        makePackText({
          puzzles: [
            { id: 'puzzle-1', category: 'Friends', phrase: 'NIÑO FELIZ', clue: 'Happy child' },
          ],
        })
      )
    );

    expect(pack.puzzles[0]?.phrase).toBe('NIÑO FELIZ');
    expect(pack.puzzles[0]?.phrase).not.toBe('NIO FELIZ');
  });

  it('warns when more than four teams are truncated on import', async () => {
    const { parseGamePackJson } = await requireGamePackParser();
    const teams = Array.from({ length: 6 }, (_, index) => ({
      id: `team-${index + 1}`,
      name: `Team ${index + 1}`,
      color: '#EF4444',
    }));

    const result = parseGamePackJson(makePackText({ teams }));
    const pack = requirePack(result);

    expect(pack.teams).toHaveLength(4);
    expect(Array.isArray(result.warnings)).toBe(true);
    expect(result.warnings?.length ?? 0).toBeGreaterThan(0);
    expect((result.warnings ?? []).join(' ')).toMatch(/teams?/i);
  });

  it('warns when more than sixteen wedges are truncated on import', async () => {
    const { parseGamePackJson } = await requireGamePackParser();
    const wedges = Array.from({ length: 20 }, (_, index) => makeWedge(index + 1));

    const result = parseGamePackJson(makePackText({ wedges }));
    const pack = requirePack(result);

    expect(pack.wedges).toHaveLength(16);
    expect(Array.isArray(result.warnings)).toBe(true);
    expect(result.warnings?.length ?? 0).toBeGreaterThan(0);
    expect((result.warnings ?? []).join(' ')).toMatch(/wedges?/i);
  });
});

describe('Suite W0-A6: backup envelope parsing', () => {
  it('wraps a single GamePack JSON in a one-pack result', async () => {
    const { parseGamePackOrBackupJson } = await requireBackupParser();

    const result = parseGamePackOrBackupJson(makePackText({ title: 'Solo Pack' }));

    expect(result.error).toBeUndefined();
    expect(result.packs).toHaveLength(1);
    expect(result.packs?.[0]?.title).toBe('Solo Pack');
  });

  it('expands the multi-pack backup envelope into every saved game', async () => {
    const { parseGamePackOrBackupJson } = await requireBackupParser();
    const envelope = {
      app: 'wheel-of-fortune',
      version: 1,
      exportedAt: '2025-02-03T04:05:06.000Z',
      savedGames: [
        { ...makeValidPack(), title: 'Backup Alpha' },
        { ...makeValidPack(), title: 'Backup Beta' },
      ],
    };

    const result = parseGamePackOrBackupJson(JSON.stringify(envelope));

    expect(result.error).toBeUndefined();
    expect(result.packs).toHaveLength(2);
    expect(result.packs?.map((pack) => pack.title)).toEqual(['Backup Alpha', 'Backup Beta']);
  });

  it('rejects invalid envelopes with an error instead of throwing', async () => {
    const { parseGamePackOrBackupJson } = await requireBackupParser();
    const notJson = parseGamePackOrBackupJson('{broken-json');
    const emptyObject = parseGamePackOrBackupJson('{}');
    const emptyBackup = parseGamePackOrBackupJson(
      JSON.stringify({
        app: 'wheel-of-fortune',
        exportedAt: '2025-02-03T04:05:06.000Z',
        savedGames: [],
      })
    );
    const garbageBackup = parseGamePackOrBackupJson(
      JSON.stringify({ app: 'wheel-of-fortune', savedGames: [{ nope: true }, 42] })
    );

    for (const result of [notJson, emptyObject, emptyBackup, garbageBackup]) {
      expect(result.error, `expected an error for: ${JSON.stringify(result)}`).toBeTruthy();
      expect(result.packs ?? []).toHaveLength(0);
    }
  });
});

/* ------------------------------------------------------------------------- *
 * W0-A7 - saved pack storage integrity
 * ------------------------------------------------------------------------- */

let storageModule: SavedPacksStorageContract | null = null;

async function requireSavedPacksStorage(): Promise<SavedPacksStorageContract> {
  if (!storageModule) {
    storageModule = await requireContractModule<SavedPacksStorageContract>(
      'src/utils/savedPacksStorage.ts',
      ['SAVED_PACKS_STORAGE_KEY', 'loadSavedPacks', 'savePackToLibrary', 'importJsonToLibrary']
    );
  }
  return storageModule;
}

let subscriptionModule: Pick<SavedPacksStorageContract, 'subscribeSavedPacksStorage'> | null = null;

async function requireSavedPacksSubscriptions(): Promise<
  Pick<SavedPacksStorageContract, 'subscribeSavedPacksStorage'>
> {
  if (!subscriptionModule) {
    subscriptionModule = await requireContractModule<
      Pick<SavedPacksStorageContract, 'subscribeSavedPacksStorage'>
    >('src/utils/savedPacksStorage.ts', ['subscribeSavedPacksStorage']);
  }
  return subscriptionModule;
}

describe('Suite W0-A7: savedPacksStorage quota, browser event and skew contracts', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('keeps the storage key the rest of the app listens on', async () => {
    const storage = await requireSavedPacksStorage();

    expect(storage.SAVED_PACKS_STORAGE_KEY).toBe(SAVED_PACKS_KEY);
  });

  it('reports persisted: false with an error when localStorage rejects the write', async () => {
    const storage = await requireSavedPacksStorage();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });

    const result = storage.savePackToLibrary(makeValidPack({ title: 'Too Big For Storage' }));

    expect(result.persisted).toBe(false);
    expect(typeof result.error).toBe('string');
    expect((result.error ?? '').length).toBeGreaterThan(0);
  });

  it('imports a single pack JSON into the library', async () => {
    const storage = await requireSavedPacksStorage();

    const result = storage.importJsonToLibrary(makePackText({ title: 'Imported Solo' }));

    expect(result.error).toBeUndefined();
    expect(storage.loadSavedPacks().map((entry) => entry.pack.title)).toEqual(['Imported Solo']);
  });

  it('imports every pack of a multi-pack backup into the library', async () => {
    const storage = await requireSavedPacksStorage();
    const backup = {
      app: 'wheel-of-fortune',
      version: 1,
      exportedAt: '2025-02-03T04:05:06.000Z',
      savedGames: [
        { ...makeValidPack(), title: 'Backup Alpha' },
        { ...makeValidPack(), title: 'Backup Beta' },
      ],
    };

    const result = storage.importJsonToLibrary(JSON.stringify(backup));

    expect(result.error).toBeUndefined();
    expect(result.entries).toHaveLength(2);
    expect(storage.loadSavedPacks().map((entry) => entry.pack.title).sort()).toEqual([
      'Backup Alpha',
      'Backup Beta',
    ]);
  });

  it('bounds savedAt drift when a stored entry already sits in the future', async () => {
    const storage = await requireSavedPacksStorage();
    const futureSavedAt = Date.now() + 86_400_000;
    const maxAllowedDriftMs = 5_000;

    localStorage.setItem(
      storage.SAVED_PACKS_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'saved-future',
          savedAt: futureSavedAt,
          pack: makeValidPack({ title: 'Future Pack' }),
        },
      ])
    );

    for (let save = 0; save < 5; save += 1) {
      const result = storage.savePackToLibrary(makeValidPack({ title: `New Save ${save}` }));

      expect(
        result.entry.savedAt,
        'savedAt must stay cleanly bounded by a future-dated entry instead of drifting'
      ).toBeLessThanOrEqual(futureSavedAt + maxAllowedDriftMs);
    }

    expect(storage.loadSavedPacks()).toHaveLength(6);
  });

  it('notifies subscribers for saved-pack StorageEvents and unsubscribes cleanly', async () => {
    const { SAVED_PACKS_STORAGE_KEY } = await requireSavedPacksStorage();
    const { subscribeSavedPacksStorage } = await requireSavedPacksSubscriptions();
    const listener = vi.fn();

    const unsubscribe = subscribeSavedPacksStorage(listener);
    expect(typeof unsubscribe).toBe('function');

    window.dispatchEvent(
      new StorageEvent('storage', { key: SAVED_PACKS_STORAGE_KEY, newValue: '[]' })
    );
    expect(listener).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new StorageEvent('storage', { key: 'unrelated_key', newValue: '[]' }));
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    window.dispatchEvent(
      new StorageEvent('storage', { key: SAVED_PACKS_STORAGE_KEY, newValue: '[]' })
    );
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('Suite W0-A7: savedPacksStorage source guards', () => {
  function readSavedPacksSource(): string {
    const absolutePath = path.join(ROOT_DIR, SAVED_PACKS_SOURCE_PATH);
    expect(fs.existsSync(absolutePath), `Expected file to exist: ${SAVED_PACKS_SOURCE_PATH}`).toBe(
      true
    );
    return fs.readFileSync(absolutePath, 'utf8');
  }

  it('has no unvalidated JSON.parse(...) as GamePack fallback', () => {
    const source = readSavedPacksSource();

    expect(source).not.toContain('JSON.parse(serialized) as GamePack');
    expect(source).not.toMatch(/JSON\.parse\([^)]*\)\s*as\s+GamePack/);
  });

  it('sanitises every pack through the shared parser instead', () => {
    const source = readSavedPacksSource();

    expect(source).toContain('parseGamePackJson');
  });
});
