import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WheelWedgeConfig } from '../src/types/gamePack';

/**
 * Wave 0-A contract tests (suites W0-A1, W0-A2, W0-A4).
 *
 * These tests describe modules that Wave 1 owns:
 *   - `src/utils/boardLayout.ts`      (C3 board layout + Unicode-safe phrase handling)
 *   - `src/utils/showSessionRules.ts`  (C1 turn/score/letter-pick rules)
 *   - `src/utils/sound.ts`             (throttled peg ticks, cached whoosh buffer, dispose())
 *
 * They are contract-first on purpose: every assertion below is a requirement on the
 * Wave 1 implementation, so a failure means the contract is not met yet. Required
 * exports are declared as local interfaces at the top of each suite and loaded
 * dynamically so each missing behaviour reports its own failure instead of
 * collapsing the file at collection time.
 */

type ShowStep = 'READY_TO_SPIN' | 'SPINNING' | 'PICK_LETTER' | 'ROUND_SOLVED';

interface BoardLayoutContract {
  /** Uppercases, keeps `\p{L}` letters and digits plus `! ? ' -`, and collapses whitespace. */
  sanitizePuzzlePhrase: (input: string) => string;
  /** Unique letters of a phrase in order of first appearance. */
  extractUniqueLetters: (phrase: string) => string[];
  /** Greedy word wrap into at most 3 board lines; `fallbackLines` is used for an empty phrase. */
  wrapPhraseForBoard: (phrase: string, fallbackLines?: string[]) => string[];
}

interface SpinResolutionContract {
  nextScore: number;
  scoreDelta: number;
  advanceTurn: boolean;
  nextStep: ShowStep;
  /** Points removed by the wedge, when the wedge removes points. */
  lost?: number;
}

interface LetterPickInput {
  phrase: string;
  letter: string;
  wedge: WheelWedgeConfig | null;
  currentScore: number;
  freeVowels: boolean;
  vowelCost: number;
  revealedLetters?: string[];
}

interface LetterPickResolutionContract {
  kind: 'HIT' | 'MISS' | 'IGNORED';
  occurrences: number;
  /** Gross points from the wedge before a vowel purchase is charged. */
  pointsEarned: number;
  vowelCostCharged: number;
  scoreDelta: number;
  nextScore: number;
  advanceTurn: boolean;
  completedPuzzle: boolean;
}

interface ControlPermissionsInput {
  showStep: ShowStep;
  activeWedge: WheelWedgeConfig | null;
  currentScore: number;
  freeVowels: boolean;
  vowelCost: number;
}

interface ControlPermissionsContract {
  canSpin: boolean;
  canPickConsonant: boolean;
  canPickVowel: boolean;
  canToggleStageView: boolean;
}

interface ShowSessionRulesContract {
  VOWEL_COST_MIN: number;
  VOWEL_COST_MAX: number;
  DEFAULT_VOWEL_COST: number;
  clampVowelCost: (value: unknown) => number;
  resolveSpinWedge: (wedge: WheelWedgeConfig, currentScore: number) => SpinResolutionContract;
  resolveLetterPick: (input: LetterPickInput) => LetterPickResolutionContract;
  computeControlPermissions: (input: ControlPermissionsInput) => ControlPermissionsContract;
}

interface SoundEngineContract {
  playPegTick: (speedRatio?: number) => void;
  playSwingWhoosh: (direction?: 'to-letters' | 'to-wheel') => void;
  dispose: () => void;
}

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
  type: WheelWedgeConfig['type'],
  value = 0,
  id = type.toLowerCase()
): WheelWedgeConfig {
  return { id, label: type, type, value, color: '#3B82F6', textColor: '#FFFFFF' };
}

/* ------------------------------------------------------------------------- *
 * W0-A1 - board layout (C3) and Unicode-safe phrase utilities
 * ------------------------------------------------------------------------- */

let boardLayoutModule: BoardLayoutContract | null = null;

async function requireBoardLayout(): Promise<BoardLayoutContract> {
  if (!boardLayoutModule) {
    boardLayoutModule = await requireContractModule<BoardLayoutContract>(
      'src/utils/boardLayout.ts',
      ['sanitizePuzzlePhrase', 'extractUniqueLetters', 'wrapPhraseForBoard']
    );
  }
  return boardLayoutModule;
}

/**
 * The board widens its characters-per-line budget as phrases get longer and never
 * draws more than three lines (`ClassroomWheelScene.wrapPhraseForKidsBoard`).
 */
function maxCharsPerLineFor(phrase: string): number {
  const totalChars = phrase.trim().length;
  if (totalChars <= 20) return 14;
  if (totalChars <= 40) return 16;
  return 18;
}

describe('Suite W0-A1: boardLayout phrase sanitising, unique letters and wrapping', () => {
  it('uppercases, strips unsupported symbols and collapses whitespace', async () => {
    const { sanitizePuzzlePhrase } = await requireBoardLayout();

    expect(sanitizePuzzlePhrase('  super   cat!@# ')).toBe('SUPER CAT!');
    expect(sanitizePuzzlePhrase("let's play")).toBe("LET'S PLAY");
  });

  it('preserves Unicode letters instead of folding Ñ into N', async () => {
    const { sanitizePuzzlePhrase } = await requireBoardLayout();

    expect(sanitizePuzzlePhrase('niño feliz')).toBe('NIÑO FELIZ');
    expect(sanitizePuzzlePhrase('niño feliz')).not.toBe('NIO FELIZ');
    expect(sanitizePuzzlePhrase(' café  au lait ')).toBe('CAFÉ AU LAIT');
  });

  it('extracts unique letters in order of first appearance', async () => {
    const { extractUniqueLetters } = await requireBoardLayout();

    expect(extractUniqueLetters('SUNNY DAY!')).toEqual(['S', 'U', 'N', 'Y', 'D', 'A']);
    expect(extractUniqueLetters('CAT')).toEqual(['C', 'A', 'T']);
    expect(extractUniqueLetters('')).toEqual([]);
  });

  it('keeps Ñ and other Unicode letters in the board letter set', async () => {
    const { extractUniqueLetters } = await requireBoardLayout();

    expect(extractUniqueLetters('NIÑO')).toEqual(['N', 'I', 'Ñ', 'O']);
    expect(extractUniqueLetters('SUNNY DAY!')).not.toContain('!');
    expect(extractUniqueLetters('SUNNY DAY!')).toHaveLength(6);
  });

  it('wraps a short phrase onto a single line within the 14 character budget', async () => {
    const { wrapPhraseForBoard } = await requireBoardLayout();
    const phrase = 'SUNNY RAINBOW';

    expect(phrase.length).toBeLessThanOrEqual(20);
    const lines = wrapPhraseForBoard(phrase);

    expect(lines).toEqual(['SUNNY RAINBOW']);
    expect(lines).toHaveLength(1);
  });

  it('wraps every phrase into at most three lines within its 14/16/18 budget', async () => {
    const { wrapPhraseForBoard } = await requireBoardLayout();
    const phrases = [
      'SUNNY RAINBOW',
      'SUNNY RAINBOW ADVENTURE DAY',
      'SUNNY RAINBOW ADVENTURE FOR OUR CLASSROOM FRIEND',
    ];

    for (const phrase of phrases) {
      const lines = wrapPhraseForBoard(phrase);
      const budget = maxCharsPerLineFor(phrase);

      expect(lines.length, `"${phrase}" must wrap into at most 3 lines`).toBeLessThanOrEqual(3);
      expect(lines.every((line) => line.length > 0)).toBe(true);
      for (const line of lines) {
        expect(
          line.length,
          `"${line}" of "${phrase}" exceeds the ${budget} character budget`
        ).toBeLessThanOrEqual(budget);
      }
      // Words stay intact and in order; no letters are dropped or invented.
      expect(lines.join(' ').replace(/\s+/g, ' ')).toBe(phrase.replace(/\s+/g, ' '));
    }
  });

  it('uses the wider 16 and 18 character budgets for longer phrases', async () => {
    const { wrapPhraseForBoard } = await requireBoardLayout();
    const medium = 'SUNNY RAINBOW ADVENTURE DAY';
    const long = 'SUNNY RAINBOW ADVENTURE FOR OUR CLASSROOM FRIEND';

    expect(maxCharsPerLineFor(medium)).toBe(16);
    expect(maxCharsPerLineFor(long)).toBe(18);

    const mediumLines = wrapPhraseForBoard(medium);
    expect(mediumLines.length).toBeGreaterThan(1);
    expect(mediumLines.every((line) => line.length <= 16)).toBe(true);

    const longLines = wrapPhraseForBoard(long);
    expect(longLines.every((line) => line.length <= 18)).toBe(true);
  });

  it('keeps all words intact within 3 lines when an ultra-long phrase overflows 3x18', async () => {
    const { wrapPhraseForBoard } = await requireBoardLayout();
    const overflow = 'SUNNY RAINBOW ADVENTURE FOR EVERY CLASSROOM FRIEND';
    const lines = wrapPhraseForBoard(overflow);

    expect(lines.length).toBeLessThanOrEqual(3);
    expect(lines.join(' ').replace(/\s+/g, ' ')).toBe(overflow);
  });

  it('returns the caller fallback lines for an empty phrase', async () => {
    const { wrapPhraseForBoard } = await requireBoardLayout();

    expect(wrapPhraseForBoard('', ['HELLO'])).toEqual(['HELLO']);
    expect(wrapPhraseForBoard('', [])).toEqual([]);
    expect(wrapPhraseForBoard('SUNNY RAINBOW', ['HELLO'])).toEqual(['SUNNY RAINBOW']);
  });
});

/* ------------------------------------------------------------------------- *
 * W0-A2 - show session rules (C1)
 * ------------------------------------------------------------------------- */

let showSessionRulesModule: ShowSessionRulesContract | null = null;

async function requireShowSessionRules(): Promise<ShowSessionRulesContract> {
  if (!showSessionRulesModule) {
    showSessionRulesModule = await requireContractModule<ShowSessionRulesContract>(
      'src/utils/showSessionRules.ts',
      [
        'VOWEL_COST_MIN',
        'VOWEL_COST_MAX',
        'DEFAULT_VOWEL_COST',
        'clampVowelCost',
        'resolveSpinWedge',
        'resolveLetterPick',
        'computeControlPermissions',
      ]
    );
  }
  return showSessionRulesModule;
}

function makeLetterPick(overrides: Partial<LetterPickInput> = {}): LetterPickInput {
  return {
    phrase: 'SUNNY DAY',
    letter: 'N',
    wedge: makeWedge('POINTS', 200, 'wedge-points-200'),
    currentScore: 0,
    freeVowels: false,
    vowelCost: 150,
    revealedLetters: [],
    ...overrides,
  };
}

describe('Suite W0-A2: showSessionRules vowel cost contract', () => {
  it('exposes the 50-500 range and the 150 default', async () => {
    const rules = await requireShowSessionRules();

    expect(rules.VOWEL_COST_MIN).toBe(50);
    expect(rules.VOWEL_COST_MAX).toBe(500);
    expect(rules.DEFAULT_VOWEL_COST).toBe(150);
  });

  it('clamps garbage to the default and numbers to the 50-500 range', async () => {
    const { clampVowelCost } = await requireShowSessionRules();

    expect(clampVowelCost('abc')).toBe(150);
    expect(clampVowelCost(Number.NaN)).toBe(150);
    expect(clampVowelCost(Number.POSITIVE_INFINITY)).toBe(150);
    expect(clampVowelCost(10)).toBe(50);
    expect(clampVowelCost(999)).toBe(500);
    expect(clampVowelCost(225.4)).toBe(225);
    expect(clampVowelCost(150)).toBe(150);
  });
});

describe('Suite W0-A2: showSessionRules spin resolution', () => {
  it('BANKRUPT zeroes the score and passes the turn', async () => {
    const { resolveSpinWedge } = await requireShowSessionRules();
    const currentScore = 350;

    const result = resolveSpinWedge(makeWedge('BANKRUPT', 0, 'wedge-bankrupt'), currentScore);

    expect(result.nextScore).toBe(0);
    expect(result.scoreDelta).toBe(-currentScore);
    expect(result.advanceTurn).toBe(true);
    expect(result.nextStep).toBe('READY_TO_SPIN');
  });

  it('OOPS_HALF keeps the floored half and passes the turn', async () => {
    const { resolveSpinWedge } = await requireShowSessionRules();
    const currentScore = 350;
    const lost = Math.floor(currentScore / 2);

    const result = resolveSpinWedge(makeWedge('OOPS_HALF', 0, 'wedge-oops'), currentScore);

    expect(lost).toBe(175);
    expect(result.lost).toBe(lost);
    expect(result.nextScore).toBe(175);
    expect(result.scoreDelta).toBe(-175);
    expect(result.advanceTurn).toBe(true);
    expect(result.nextStep).toBe('READY_TO_SPIN');
  });

  it('SKIP_TURN keeps the score and passes the turn', async () => {
    const { resolveSpinWedge } = await requireShowSessionRules();
    const currentScore = 350;

    const result = resolveSpinWedge(makeWedge('SKIP_TURN', 0, 'wedge-skip'), currentScore);

    expect(result.nextScore).toBe(currentScore);
    expect(result.scoreDelta).toBe(0);
    expect(result.advanceTurn).toBe(true);
    expect(result.nextStep).toBe('READY_TO_SPIN');
  });

  it('letter wedges move to PICK_LETTER without passing the turn or paying out yet', async () => {
    const { resolveSpinWedge } = await requireShowSessionRules();
    const currentScore = 250;

    for (const type of ['POINTS', 'FREE_LETTER', 'DOUBLE_POINTS'] as const) {
      const result = resolveSpinWedge(makeWedge(type, 200), currentScore);

      expect(result.advanceTurn, `${type} must keep the turn`).toBe(false);
      expect(result.nextStep, `${type} must await a letter pick`).toBe('PICK_LETTER');
      expect(result.nextScore).toBe(currentScore);
      expect(result.scoreDelta).toBe(0);
    }
  });
});

describe('Suite W0-A2: showSessionRules letter picks', () => {
  it('pays wedge value per occurrence for a consonant hit and keeps the turn', async () => {
    const { resolveLetterPick } = await requireShowSessionRules();

    const result = resolveLetterPick(makeLetterPick({ letter: 'N', currentScore: 0 }));

    expect(result.kind).toBe('HIT');
    expect(result.occurrences).toBe(2);
    expect(result.pointsEarned).toBe(400);
    expect(result.scoreDelta).toBe(400);
    expect(result.nextScore).toBe(400);
    expect(result.advanceTurn).toBe(false);
    expect(result.vowelCostCharged).toBe(0);
  });

  it('doubles the payout on DOUBLE_POINTS', async () => {
    const { resolveLetterPick } = await requireShowSessionRules();

    const result = resolveLetterPick(
      makeLetterPick({
        letter: 'N',
        wedge: makeWedge('DOUBLE_POINTS', 200, 'wedge-double'),
        currentScore: 100,
      })
    );

    expect(result.kind).toBe('HIT');
    expect(result.occurrences).toBe(2);
    expect(result.scoreDelta).toBe(800);
    expect(result.nextScore).toBe(900);
    expect(result.advanceTurn).toBe(false);
  });

  it('passes the turn with no score change on a miss', async () => {
    const { resolveLetterPick } = await requireShowSessionRules();

    const result = resolveLetterPick(makeLetterPick({ letter: 'Z', currentScore: 260 }));

    expect(result.kind).toBe('MISS');
    expect(result.occurrences).toBe(0);
    expect(result.pointsEarned).toBe(0);
    expect(result.scoreDelta).toBe(0);
    expect(result.nextScore).toBe(260);
    expect(result.advanceTurn).toBe(true);
    expect(result.completedPuzzle).toBe(false);
  });

  it('charges the vowel cost when vowels are not free', async () => {
    const { resolveLetterPick } = await requireShowSessionRules();

    const result = resolveLetterPick(
      makeLetterPick({ letter: 'U', currentScore: 200, freeVowels: false, vowelCost: 150 })
    );

    expect(result.kind).toBe('HIT');
    expect(result.vowelCostCharged).toBe(150);
    expect(result.pointsEarned).toBe(0);
    expect(result.scoreDelta).toBe(-150);
    expect(result.nextScore).toBe(50);
    expect(result.advanceTurn).toBe(false);
  });

  it('ignores a vowel purchase the team cannot afford', async () => {
    const { resolveLetterPick } = await requireShowSessionRules();

    const result = resolveLetterPick(
      makeLetterPick({ letter: 'U', currentScore: 100, freeVowels: false, vowelCost: 150 })
    );

    expect(result.kind).toBe('IGNORED');
    expect(result.scoreDelta).toBe(0);
    expect(result.nextScore).toBe(100);
    expect(result.advanceTurn).toBe(false);
    expect(result.vowelCostCharged).toBe(0);
  });

  it('makes vowels free on a FREE_LETTER wedge even with an empty score', async () => {
    const { resolveLetterPick } = await requireShowSessionRules();

    const result = resolveLetterPick(
      makeLetterPick({
        letter: 'U',
        currentScore: 0,
        freeVowels: false,
        vowelCost: 150,
        wedge: makeWedge('FREE_LETTER', 0, 'wedge-free-letter'),
      })
    );

    expect(result.kind).toBe('HIT');
    expect(result.vowelCostCharged).toBe(0);
    expect(result.scoreDelta).toBe(0);
    expect(result.nextScore).toBe(0);
  });

  it('makes vowels free when the pack enables freeVowels', async () => {
    const { resolveLetterPick } = await requireShowSessionRules();

    const result = resolveLetterPick(
      makeLetterPick({ letter: 'U', currentScore: 0, freeVowels: true, vowelCost: 150 })
    );

    expect(result.kind).toBe('HIT');
    expect(result.vowelCostCharged).toBe(0);
    expect(result.scoreDelta).toBe(0);
  });

  it('reports completedPuzzle only when the last unique letter is revealed', async () => {
    const { resolveLetterPick } = await requireShowSessionRules();

    const lastLetter = resolveLetterPick(
      makeLetterPick({
        phrase: 'CAT',
        letter: 'T',
        wedge: makeWedge('POINTS', 100, 'wedge-100'),
        currentScore: 0,
        revealedLetters: ['C', 'A'],
      })
    );
    expect(lastLetter.kind).toBe('HIT');
    expect(lastLetter.completedPuzzle).toBe(true);

    const stillMissingLetters = resolveLetterPick(
      makeLetterPick({
        phrase: 'CAT',
        letter: 'C',
        wedge: makeWedge('POINTS', 100, 'wedge-100'),
        currentScore: 0,
        revealedLetters: ['A'],
      })
    );
    expect(stillMissingLetters.kind).toBe('HIT');
    expect(stillMissingLetters.completedPuzzle).toBe(false);
  });
});

describe('Suite W0-A2: showSessionRules control permissions', () => {
  it('allows spinning only from READY_TO_SPIN', async () => {
    const { computeControlPermissions } = await requireShowSessionRules();

    const ready = computeControlPermissions({
      showStep: 'READY_TO_SPIN',
      activeWedge: null,
      currentScore: 0,
      freeVowels: false,
      vowelCost: 150,
    });

    expect(ready.canSpin).toBe(true);
    expect(ready.canPickConsonant).toBe(false);
    expect(ready.canPickVowel).toBe(false);
    expect(ready.canToggleStageView).toBe(true);

    const picking = computeControlPermissions({
      showStep: 'PICK_LETTER',
      activeWedge: makeWedge('POINTS', 200),
      currentScore: 400,
      freeVowels: false,
      vowelCost: 150,
    });

    expect(picking.canSpin).toBe(false);
    expect(picking.canPickConsonant).toBe(true);
    expect(picking.canPickVowel).toBe(true);
    expect(picking.canToggleStageView).toBe(true);
  });

  it('gates vowel picks on affordability and keeps every flag boolean', async () => {
    const { computeControlPermissions } = await requireShowSessionRules();

    const cannotAfford = computeControlPermissions({
      showStep: 'PICK_LETTER',
      activeWedge: makeWedge('POINTS', 200),
      currentScore: 100,
      freeVowels: false,
      vowelCost: 150,
    });
    expect(cannotAfford.canPickVowel).toBe(false);

    const freeLetter = computeControlPermissions({
      showStep: 'PICK_LETTER',
      activeWedge: makeWedge('FREE_LETTER', 0, 'wedge-free-letter'),
      currentScore: 0,
      freeVowels: false,
      vowelCost: 150,
    });
    expect(freeLetter.canPickVowel).toBe(true);

    const freeVowels = computeControlPermissions({
      showStep: 'PICK_LETTER',
      activeWedge: makeWedge('POINTS', 200),
      currentScore: 0,
      freeVowels: true,
      vowelCost: 150,
    });
    expect(freeVowels.canPickVowel).toBe(true);

    const solved = computeControlPermissions({
      showStep: 'ROUND_SOLVED',
      activeWedge: null,
      currentScore: 900,
      freeVowels: false,
      vowelCost: 150,
    });
    expect(solved.canSpin).toBe(false);
    expect(solved.canPickConsonant).toBe(false);
    expect(solved.canPickVowel).toBe(false);
    expect(solved.canToggleStageView).toBe(true);

    for (const permissions of [cannotAfford, freeLetter, freeVowels, solved]) {
      expect(typeof permissions.canSpin).toBe('boolean');
      expect(typeof permissions.canPickConsonant).toBe('boolean');
      expect(typeof permissions.canPickVowel).toBe('boolean');
      expect(typeof permissions.canToggleStageView).toBe('boolean');
    }
  });
});

/* ------------------------------------------------------------------------- *
 * W0-A4 - sound engine throttling, noise buffer cache and dispose()
 * ------------------------------------------------------------------------- */

const audioCalls = {
  contexts: 0,
  oscillators: 0,
  gains: 0,
  buffers: 0,
  bufferSources: 0,
  closes: 0,
};

interface ParamStub {
  value: number;
  setValueAtTime: (value: number, time: number) => ParamStub;
  linearRampToValueAtTime: (value: number, time: number) => ParamStub;
  exponentialRampToValueAtTime: (value: number, time: number) => ParamStub;
}

function makeParamStub(): ParamStub {
  const param: ParamStub = {
    value: 0,
    setValueAtTime: () => param,
    linearRampToValueAtTime: () => param,
    exponentialRampToValueAtTime: () => param,
  };
  return param;
}

class MockAudioContext {
  public currentTime = 0;
  public sampleRate = 48000;
  public state: AudioContextState = 'running';
  public destination: unknown = {};

  constructor() {
    audioCalls.contexts += 1;
  }

  resume(): Promise<void> {
    return Promise.resolve();
  }

  close(): Promise<void> {
    audioCalls.closes += 1;
    this.state = 'closed';
    return Promise.resolve();
  }

  createOscillator() {
    audioCalls.oscillators += 1;
    return {
      type: 'sine',
      frequency: makeParamStub(),
      connect: () => undefined,
      start: () => undefined,
      stop: () => undefined,
    };
  }

  createGain() {
    audioCalls.gains += 1;
    return { gain: makeParamStub(), connect: () => undefined };
  }

  createBuffer(numberOfChannels: number, length: number, sampleRate: number) {
    audioCalls.buffers += 1;
    return {
      numberOfChannels,
      length,
      sampleRate,
      duration: length / sampleRate,
      getChannelData: () => new Float32Array(length),
    };
  }

  createBufferSource() {
    audioCalls.bufferSources += 1;
    return {
      buffer: null,
      connect: () => undefined,
      start: () => undefined,
      stop: () => undefined,
    };
  }

  createBiquadFilter() {
    return {
      type: 'bandpass',
      frequency: makeParamStub(),
      Q: makeParamStub(),
      connect: () => undefined,
    };
  }
}

function resetAudioCalls() {
  audioCalls.contexts = 0;
  audioCalls.oscillators = 0;
  audioCalls.gains = 0;
  audioCalls.buffers = 0;
  audioCalls.bufferSources = 0;
  audioCalls.closes = 0;
}

describe('Suite W0-A4: sound engine throttling, noise buffer caching and dispose', () => {
  let engine: SoundEngineContract | undefined;

  beforeEach(async () => {
    resetAudioCalls();
    vi.stubGlobal('AudioContext', MockAudioContext);
    vi.resetModules();
    const soundModule = await requireContractModule<{ soundEngine: SoundEngineContract }>(
      'src/utils/sound.ts',
      ['soundEngine']
    );
    engine = soundModule.soundEngine;
  });

  afterEach(() => {
    if (engine && typeof engine.dispose === 'function') {
      try {
        engine.dispose();
      } catch {
        // dispose() failures are asserted in their own test, never in teardown.
      }
    }
    engine = undefined;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function requireEngine(): SoundEngineContract {
    if (!engine) throw new Error('src/utils/sound.ts did not expose soundEngine');
    return engine;
  }

  it('throttles 20 rapid peg ticks to at most 2 oscillators', () => {
    const sound = requireEngine();

    for (let tick = 0; tick < 20; tick += 1) {
      sound.playPegTick(1);
    }

    expect(audioCalls.contexts).toBe(1);
    expect(audioCalls.oscillators).toBeGreaterThanOrEqual(1);
    expect(
      audioCalls.oscillators,
      '20 peg ticks inside the same timestamp must be throttled to <= 2 oscillators'
    ).toBeLessThanOrEqual(2);
  });

  it('reuses one cached noise buffer across three swing whooshes', () => {
    const sound = requireEngine();

    sound.playSwingWhoosh();
    sound.playSwingWhoosh('to-wheel');
    sound.playSwingWhoosh();

    expect(audioCalls.buffers).toBeGreaterThanOrEqual(1);
    expect(
      audioCalls.buffers,
      'the whoosh noise buffer must be created once and cached'
    ).toBeLessThanOrEqual(1);
  });

  it('closes the AudioContext on dispose without throwing', () => {
    const sound = requireEngine();

    sound.playPegTick(0.5);
    expect(audioCalls.contexts).toBe(1);

    expect(() => sound.dispose()).not.toThrow();
    expect(audioCalls.closes).toBe(1);

    expect(() => sound.playPegTick(0.5)).not.toThrow();
  });
});
