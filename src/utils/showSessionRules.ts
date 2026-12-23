import { VOWELS } from '../data/presets';
import type { WheelWedgeConfig } from '../types/gamePack';
import { extractUniqueLetters, sanitizePuzzlePhrase } from './boardLayout';

/**
 * Canonical show rules shared by `PlayPanel`, `HostConsoleScene` and `MobileHostRemote`.
 *
 * Every score, turn and letter-pick decision of a round is derived here so the stage,
 * the host console and the phone remote cannot drift apart.
 */

export type ShowStep = 'READY_TO_SPIN' | 'SPINNING' | 'PICK_LETTER' | 'ROUND_SOLVED';

export type WedgeOutcomeKind = WheelWedgeConfig['type'];

export type LetterPickKind = 'HIT' | 'MISS' | 'IGNORED';

export const VOWEL_COST_MIN = 50;
export const VOWEL_COST_MAX = 500;
export const DEFAULT_VOWEL_COST = 150;

/** Points a consonant is worth when the active wedge carries no usable value. */
const DEFAULT_CONSONANT_POINTS = 100;
const MAX_WEDGE_VALUE = 10_000;

/**
 * Converts `value` to a number and rounds it inside `min..max`.
 * Anything that is not a finite number keeps `fallback`, so `NaN` and `Infinity`
 * never reach the score board.
 */
export function toFiniteClamped(value: unknown, fallback: number, min: number, max: number): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(max, Math.max(min, Math.round(numeric)));
}

/** Keeps a vowel price inside the 50-500 range the settings screen offers. */
export function clampVowelCost(value: unknown, fallback = DEFAULT_VOWEL_COST): number {
  return toFiniteClamped(value, fallback, VOWEL_COST_MIN, VOWEL_COST_MAX);
}

export interface WedgeResolution {
  nextScore: number;
  scoreDelta: number;
  advanceTurn: boolean;
  nextStep: ShowStep;
  outcomeKind: WedgeOutcomeKind;
  /** Points removed by the wedge, when the wedge removes points. */
  lost?: number;
}

/** Applies a spun wedge to the active team's score and to the round step. */
export function resolveSpinWedge(wedge: WheelWedgeConfig, currentScore: number): WedgeResolution {
  const score = Math.max(0, currentScore);

  switch (wedge.type) {
    case 'BANKRUPT':
      return {
        nextScore: 0,
        scoreDelta: score > 0 ? -score : 0,
        advanceTurn: true,
        nextStep: 'READY_TO_SPIN',
        outcomeKind: 'BANKRUPT',
        lost: score,
      };
    case 'OOPS_HALF': {
      const lost = Math.floor(score / 2);
      return {
        nextScore: score - lost,
        scoreDelta: lost > 0 ? -lost : 0,
        advanceTurn: true,
        nextStep: 'READY_TO_SPIN',
        outcomeKind: 'OOPS_HALF',
        lost,
      };
    }
    case 'SKIP_TURN':
      return {
        nextScore: score,
        scoreDelta: 0,
        advanceTurn: true,
        nextStep: 'READY_TO_SPIN',
        outcomeKind: 'SKIP_TURN',
      };
    default:
      // POINTS, FREE_LETTER and DOUBLE_POINTS only unlock a letter pick.
      return {
        nextScore: score,
        scoreDelta: 0,
        advanceTurn: false,
        nextStep: 'PICK_LETTER',
        outcomeKind: wedge.type,
      };
  }
}

export interface LetterPickParams {
  phrase: string;
  letter: string;
  wedge: WheelWedgeConfig | null;
  currentScore: number;
  freeVowels: boolean;
  vowelCost: number;
  revealedLetters?: string[];
}

export interface LetterPickResult {
  kind: LetterPickKind;
  letter: string;
  occurrences: number;
  /** Gross points from the wedge before a vowel purchase is charged. */
  pointsEarned: number;
  vowelCostCharged: number;
  scoreDelta: number;
  nextScore: number;
  advanceTurn: boolean;
  completedPuzzle: boolean;
}

function countOccurrences(phrase: string, letter: string): number {
  let total = 0;
  for (const character of sanitizePuzzlePhrase(phrase)) {
    if (character === letter) total += 1;
  }
  return total;
}

/** Points each revealed occurrence is worth on the spun wedge. */
function pointsPerOccurrence(wedge: WheelWedgeConfig | null): number {
  if (!wedge) return DEFAULT_CONSONANT_POINTS;

  const value = toFiniteClamped(wedge.value, 0, 0, MAX_WEDGE_VALUE);
  if (wedge.type === 'DOUBLE_POINTS') return (value > 0 ? value : DEFAULT_CONSONANT_POINTS) * 2;
  return value > 0 ? value : DEFAULT_CONSONANT_POINTS;
}

/**
 * Resolves one letter guess: consonants earn the wedge value per occurrence, vowels are
 * bought with the team's points unless the pack or a free-letter wedge makes them free,
 * a miss passes the turn and a solved board ends the round.
 */
export function resolveLetterPick(params: LetterPickParams): LetterPickResult {
  const phrase = sanitizePuzzlePhrase(params.phrase);
  const letter = sanitizePuzzlePhrase(params.letter);
  const score = Math.max(0, params.currentScore);
  const vowelCost = clampVowelCost(params.vowelCost);
  const revealed = new Set(
    (params.revealedLetters ?? []).map((entry) => entry.normalize('NFC').toLocaleUpperCase('en-US'))
  );
  const uniqueLetters = extractUniqueLetters(phrase);

  const ignored: LetterPickResult = {
    kind: 'IGNORED',
    letter,
    occurrences: 0,
    pointsEarned: 0,
    vowelCostCharged: 0,
    scoreDelta: 0,
    nextScore: score,
    advanceTurn: false,
    completedPuzzle: false,
  };

  if (!/^\p{L}$/u.test(letter) || revealed.has(letter)) return ignored;

  const isVowel = VOWELS.has(letter);
  const vowelsAreFree = params.freeVowels || params.wedge?.type === 'FREE_LETTER';
  if (isVowel && !vowelsAreFree && score < vowelCost) return ignored;

  const vowelCostCharged = isVowel && !vowelsAreFree ? vowelCost : 0;
  const occurrences = countOccurrences(phrase, letter);

  if (occurrences === 0) {
    const scoreDelta = vowelCostCharged > 0 ? -vowelCostCharged : 0;
    return {
      kind: 'MISS',
      letter,
      occurrences: 0,
      pointsEarned: 0,
      vowelCostCharged,
      scoreDelta,
      nextScore: Math.max(0, score + scoreDelta),
      // A free-letter wedge is the only wedge that keeps the turn after a miss.
      advanceTurn: isVowel || params.wedge?.type !== 'FREE_LETTER',
      completedPuzzle: false,
    };
  }

  // Vowels never earn wheel-spin points; only consonants pay out the wedge value.
  const pointsEarned = isVowel ? 0 : occurrences * pointsPerOccurrence(params.wedge);
  const scoreDelta = pointsEarned - vowelCostCharged;
  const nextRevealed = new Set(revealed);
  nextRevealed.add(letter);

  return {
    kind: 'HIT',
    letter,
    occurrences,
    pointsEarned,
    vowelCostCharged,
    scoreDelta,
    nextScore: Math.max(0, score + scoreDelta),
    advanceTurn: false,
    completedPuzzle: uniqueLetters.every((entry) => nextRevealed.has(entry)),
  };
}

export interface ControlPermissionParams {
  showStep: ShowStep;
  activeWedge: WheelWedgeConfig | null;
  currentScore: number;
  freeVowels: boolean;
  vowelCost: number;
}

export interface ControlPermissions {
  canSpin: boolean;
  canPickConsonant: boolean;
  canPickVowel: boolean;
  canToggleStageView: boolean;
}

/** Derives which host controls are live for the current step. */
export function computeControlPermissions(params: ControlPermissionParams): ControlPermissions {
  const isPicking = params.showStep === 'PICK_LETTER';
  const vowelsAreFree = params.freeVowels || params.activeWedge?.type === 'FREE_LETTER';
  const vowelCost = clampVowelCost(params.vowelCost);

  return {
    canSpin: params.showStep === 'READY_TO_SPIN',
    canPickConsonant: isPicking,
    canPickVowel:
      isPicking && (vowelsAreFree || Math.max(0, params.currentScore) >= vowelCost),
    canToggleStageView: params.showStep !== 'SPINNING',
  };
}
