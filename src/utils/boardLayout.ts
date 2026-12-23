/**
 * Board layout helpers shared by the Phaser stage and the React panels.
 *
 * The classroom board can draw at most three rows, so every phrase is folded into
 * the canonical 14 / 16 / 18 characters-per-line budget without splitting a word.
 * Phrases are kept in Unicode so names such as `NIÑO FELIZ` survive the trip
 * through the pack parser instead of being folded down to ASCII.
 */

/** Maximum number of rows the classroom board draws for one phrase. */
export const MAX_BOARD_LINES = 3;

const NARROW_LINE_BUDGET = 14;
const MEDIUM_LINE_BUDGET = 16;
const WIDE_LINE_BUDGET = 18;
const SHORT_PHRASE_LIMIT = 20;
const MEDIUM_PHRASE_LIMIT = 40;

/**
 * Normalises a puzzle phrase for display: NFC composition, upper case, only letters,
 * digits and the punctuation the board renders (`! ? ' -`), single spaces.
 */
export function sanitizePuzzlePhrase(raw: string): string {
  return raw
    .normalize('NFC')
    .toLocaleUpperCase('en-US')
    .replace(/[^\p{L}\p{N}\s!?'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Unique letters of a phrase in order of first appearance, keeping Unicode letters. */
export function extractUniqueLetters(phrase: string): string[] {
  const seen = new Set<string>();
  const letters: string[] = [];

  for (const character of phrase.normalize('NFC').toLocaleUpperCase('en-US')) {
    if (!/\p{L}/u.test(character) || seen.has(character)) continue;
    seen.add(character);
    letters.push(character);
  }

  return letters;
}

/** Greedy word wrap at a fixed character budget; a single long word keeps its own line. */
function greedyWrap(words: string[], budget: number): string[] {
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || candidate.length <= budget) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  return lines;
}

/**
 * Word wrap that keeps every word when the phrase cannot fit the 14 / 16 / 18 budget in
 * three rows: it picks the split whose widest line is as narrow as possible, so a long
 * classroom phrase stays readable instead of losing its last words.
 */
function balancedWrap(words: string[], maxLines: number): string[] {
  const count = words.length;
  const widthOf = (start: number, end: number) => words.slice(start, end).join(' ').length;

  // widest[i][lines] = narrowest achievable widest line for words[i..] within `lines` rows.
  const widest: number[][] = Array.from({ length: count + 1 }, () =>
    new Array<number>(maxLines + 1).fill(Number.POSITIVE_INFINITY)
  );
  for (let lines = 0; lines <= maxLines; lines += 1) widest[count][lines] = 0;

  for (let start = count - 1; start >= 0; start -= 1) {
    for (let lines = 1; lines <= maxLines; lines += 1) {
      for (let end = start + 1; end <= count; end += 1) {
        const candidate = Math.max(widthOf(start, end), widest[end][lines - 1]);
        if (candidate < widest[start][lines]) widest[start][lines] = candidate;
      }
    }
  }

  const lines: string[] = [];
  let start = 0;
  let remaining = maxLines;

  while (start < count && remaining > 0) {
    const target = widest[start][remaining];
    let breakAt = start + 1;
    for (let end = start + 1; end <= count; end += 1) {
      if (Math.max(widthOf(start, end), widest[end][remaining - 1]) === target) {
        breakAt = end;
        break;
      }
    }
    lines.push(words.slice(start, breakAt).join(' '));
    start = breakAt;
    remaining -= 1;
  }

  return lines;
}

/**
 * Folds a phrase into at most {@link MAX_BOARD_LINES} board lines using the canonical
 * 14 / 16 / 18 characters-per-line budget. An empty phrase returns a copy of
 * `fallbackLines`.
 */
export function wrapPhraseForBoard(phrase: string, fallbackLines: string[] = []): string[] {
  const sanitized = sanitizePuzzlePhrase(phrase);
  const words = sanitized.split(' ').filter(Boolean);
  if (words.length === 0) return [...fallbackLines];

  const budget =
    sanitized.length <= SHORT_PHRASE_LIMIT
      ? NARROW_LINE_BUDGET
      : sanitized.length <= MEDIUM_PHRASE_LIMIT
        ? MEDIUM_LINE_BUDGET
        : WIDE_LINE_BUDGET;

  const greedy = greedyWrap(words, budget);
  if (greedy.length <= MAX_BOARD_LINES) return greedy;

  return balancedWrap(words, MAX_BOARD_LINES);
}
