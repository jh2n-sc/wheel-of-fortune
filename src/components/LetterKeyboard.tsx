import React from 'react';
import { ALPHABET, VOWELS, VOWEL_COST } from '../data/wheelWedges';
import { TurnStep } from '../types/game';

interface LetterKeyboardProps {
  turnStep: TurnStep;
  usedLetters: Set<string>;
  revealedLetters: Set<string>;
  isBotTurn: boolean;
  onSelectLetter: (letter: string) => void;
}

export const LetterKeyboard: React.FC<LetterKeyboardProps> = ({
  turnStep,
  usedLetters,
  revealedLetters,
  isBotTurn,
  onSelectLetter,
}) => {
  const consonants = ALPHABET.filter((l) => !VOWELS.has(l));
  const vowels = ALPHABET.filter((l) => VOWELS.has(l));

  const consonantsEnabled =
    !isBotTurn && (turnStep === 'GUESS_CONSONANT' || turnStep === 'FREE_PLAY_GUESS');
  const vowelsEnabled =
    !isBotTurn && (turnStep === 'BUY_VOWEL' || turnStep === 'FREE_PLAY_GUESS');

  const renderKey = (letter: string, enabled: boolean) => {
    const isUsed = usedLetters.has(letter);
    const isHit = revealedLetters.has(letter);
    const clickable = enabled && !isUsed;

    return (
      <button
        key={letter}
        type="button"
        disabled={!clickable}
        onClick={() => onSelectLetter(letter)}
        aria-label={`Guess letter ${letter}${isUsed ? ' (already guessed)' : ''}`}
        className={`h-11 min-w-[38px] sm:min-w-[42px] rounded-lg font-display font-bold text-base transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
          isUsed
            ? isHit
              ? 'bg-emerald-950/60 text-emerald-400/70 border border-emerald-700/40 line-through cursor-not-allowed'
              : 'bg-slate-900/70 text-slate-600 border border-slate-800 line-through cursor-not-allowed'
            : clickable
            ? 'bg-slate-100 hover:bg-amber-300 active:scale-95 text-slate-950 border border-white cursor-pointer shadow-sm'
            : 'bg-[#112240] text-slate-500 border border-slate-800 cursor-not-allowed'
        }`}
      >
        {letter}
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-slate-300">Consonants</span>
          <span className="text-xs text-slate-400">
            {consonantsEnabled ? 'Select a consonant (or type on keyboard)' : 'Spin wheel to unlock'}
          </span>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {consonants.map((letter) => renderKey(letter, consonantsEnabled))}
        </div>
      </div>

      <div className="pt-3 border-t border-slate-800">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-slate-300">Vowels</span>
          <span className="text-xs text-slate-400">
            {turnStep === 'FREE_PLAY_GUESS'
              ? 'Free on Free Play'
              : vowelsEnabled
              ? `Select a vowel ($${VOWEL_COST})`
              : `$${VOWEL_COST} each`}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {vowels.map((letter) => renderKey(letter, vowelsEnabled))}
        </div>
      </div>
    </div>
  );
};
