const ROW_CAPACITIES = [12, 14, 14, 12];

export interface BoardTile {
  char: string | null;
  isLetter: boolean;
  isPunctuation: boolean;
}

/**
 * Formats a puzzle phrase into the classic 4-row (12 / 14 / 14 / 12) Wheel of Fortune board
 * without splitting words across rows, centering lines horizontally and vertically.
 */
export function buildPuzzleGrid(phrase: string): BoardTile[][] {
  const words = phrase.toUpperCase().trim().split(/\s+/);
  const maxWidth = 12;
  const wrappedLines: string[] = [];

  let currentLine = '';
  for (const word of words) {
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    // Allow 14-char lines for middle rows if needed
    const limit = wrappedLines.length >= 1 && wrappedLines.length <= 2 ? 14 : maxWidth;
    if (candidate.length <= limit) {
      currentLine = candidate;
    } else {
      if (currentLine) wrappedLines.push(currentLine);
      currentLine = word;
    }
  }
  if (currentLine) wrappedLines.push(currentLine);

  // If 4 lines weren't enough with 12 on row 0, retry with 14 on middle rows properly
  const lines = wrappedLines.slice(0, 4);

  // Determine starting row index to vertically center 1–4 lines
  let startRow = 0;
  if (lines.length === 1) startRow = 1;
  else if (lines.length === 2) startRow = 1;
  else if (lines.length === 3) startRow = 0;
  else startRow = 0;

  return ROW_CAPACITIES.map((capacity, rowIdx) => {
    const lineIdx = rowIdx - startRow;
    const text = lineIdx >= 0 && lineIdx < lines.length ? lines[lineIdx] : '';
    const leftPad = Math.max(0, Math.floor((capacity - text.length) / 2));

    const row: BoardTile[] = [];
    for (let col = 0; col < capacity; col++) {
      const charIndex = col - leftPad;
      const ch = charIndex >= 0 && charIndex < text.length ? text[charIndex] : null;
      if (!ch || ch === ' ') {
        row.push({ char: null, isLetter: false, isPunctuation: false });
      } else {
        const isLetter = /^[A-Z]$/.test(ch);
        row.push({
          char: ch,
          isLetter,
          isPunctuation: !isLetter,
        });
      }
    }
    return row;
  });
}

export function normalizeGuess(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}
