import React, { useMemo } from 'react';
import { buildPuzzleGrid } from '../utils/boardLayout';

interface PuzzleBoardProps {
  phrase: string;
  category: string;
  revealedLetters: Set<string>;
  lastRevealedLetter: string | null;
  revealAll?: boolean;
}

export const PuzzleBoard: React.FC<PuzzleBoardProps> = ({
  phrase,
  category,
  revealedLetters,
  lastRevealedLetter,
  revealAll = false,
}) => {
  const grid = useMemo(() => buildPuzzleGrid(phrase), [phrase]);

  return (
    <section
      aria-label="Puzzle board"
      className="w-full rounded-xl bg-[#0D213B] border border-slate-700/80 p-3 sm:p-5 shadow-[0_14px_32px_rgba(0,0,0,0.35)]"
    >
      {/* Classic 4-Row Tile Grid */}
      <div className="flex flex-col gap-1.5 sm:gap-2">
        {grid.map((row, rowIdx) => (
          <div
            key={rowIdx}
            className="flex justify-center gap-1 sm:gap-1.5"
          >
            {row.map((tile, colIdx) => {
              const isRevealed =
                tile.isPunctuation ||
                (tile.isLetter &&
                  tile.char !== null &&
                  (revealAll || revealedLetters.has(tile.char)));
              const isFresh =
                tile.isLetter &&
                tile.char !== null &&
                lastRevealedLetter === tile.char &&
                isRevealed;

              if (!tile.char) {
                return (
                  <div
                    key={colIdx}
                    aria-hidden="true"
                    className="w-[6.4%] max-w-[46px] aspect-[3/4] rounded-[4px] bg-[#0F5132]/75 border border-[#198754]/35 shadow-inner"
                  />
                );
              }

              return (
                <div
                  key={`${rowIdx}-${colIdx}-${isRevealed ? 'open' : 'closed'}`}
                  className={`w-[6.4%] max-w-[46px] aspect-[3/4] rounded-[4px] flex items-center justify-center font-display font-extrabold text-sm sm:text-xl md:text-2xl select-none transition-colors duration-200 ${
                    isRevealed
                      ? isFresh
                        ? 'bg-amber-100 text-slate-950 border-2 border-amber-400 animate-tile-reveal shadow-[0_0_12px_rgba(245,158,11,0.45)]'
                        : 'bg-slate-50 text-slate-950 border border-slate-300 animate-tile-reveal shadow-sm'
                      : 'bg-[#F8FAFC] text-transparent border-2 border-slate-300 shadow-inner'
                  }`}
                >
                  {isRevealed ? tile.char : ''}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Category Marquee Strip */}
      <div className="mt-4 pt-3 border-t border-slate-700/70 flex items-center justify-between gap-4">
        <span className="text-xs font-medium text-slate-400 whitespace-nowrap shrink-0">
          Category
        </span>
        <p className="font-display font-bold text-base sm:text-lg tracking-wide text-amber-300 text-center truncate">
          {category}
        </p>
        <span className="text-xs font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
          {phrase.replace(/[^A-Z]/g, '').length} letters
        </span>
      </div>
    </section>
  );
};
