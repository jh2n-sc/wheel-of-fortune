import React from 'react';
import { Player } from '../types/game';
import { formatCurrency } from '../utils/boardLayout';
import { X, Trophy, ArrowRight, RotateCcw } from 'lucide-react';

interface RulesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rules-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#112240] border border-slate-700 p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 id="rules-modal-title" className="font-display font-bold text-xl text-white">
            Game Rules
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rules"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
          <p>
            <strong className="text-white">Spin the Wheel:</strong> Press Spin (or Space) to land on a cash wedge, then choose a consonant. Each appearance in the puzzle awards that wedge value.
          </p>
          <p>
            <strong className="text-white">Buy a Vowel:</strong> When you have at least $250 in your round bank, you may purchase a vowel (A, E, I, O, U) to reveal it on the board.
          </p>
          <p>
            <strong className="text-white">Special Wedges:</strong> <span className="text-amber-300">Free Play</span> lets you guess any consonant or vowel with no penalty on a miss ($500 per consonant). <span className="text-rose-300">Bankrupt</span> clears your round bank and ends your turn. <span className="text-slate-200">Lose a Turn</span> passes play to the next contestant.
          </p>
          <p>
            <strong className="text-white">Solving the Puzzle:</strong> Solve the full phrase to lock your round bank into your total bank. A $1,000 house minimum applies whenever a winner finishes a round below $1,000.
          </p>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};

interface RoundSummaryModalProps {
  roundNumber: number;
  totalRounds: number;
  phrase: string;
  category: string;
  winnerName: string;
  roundAward: number;
  players: Player[];
  onNextRound: () => void;
}

export const RoundSummaryModal: React.FC<RoundSummaryModalProps> = ({
  roundNumber,
  totalRounds,
  phrase,
  category,
  winnerName,
  roundAward,
  players,
  onNextRound,
}) => {
  const isLastRound = roundNumber >= totalRounds;
  const sorted = [...players].sort((a, b) => b.totalBank - a.totalBank);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="round-summary-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#112240] border border-slate-700 p-6 space-y-5 shadow-2xl">
        <div className="space-y-1">
          <p className="text-xs font-medium text-emerald-400">
            Round {roundNumber} of {totalRounds} Solved
          </p>
          <h2 id="round-summary-title" className="font-display font-bold text-2xl text-white">
            {winnerName} wins {formatCurrency(roundAward)}
          </h2>
        </div>

        <div className="rounded-lg bg-[#0A192F] border border-slate-800 p-4 space-y-1">
          <p className="text-xs text-slate-400">{category}</p>
          <p className="font-display font-bold text-lg text-amber-300 tracking-wide">
            {phrase}
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-400">Match Standings</p>
          <div className="divide-y divide-slate-800 border-t border-b border-slate-800">
            {sorted.map((p, idx) => (
              <div key={p.id} className="py-2.5 flex items-center justify-between text-sm">
                <span className="font-medium text-slate-100">
                  {idx + 1}. {p.name}
                </span>
                <span className="font-mono tabular-nums font-bold text-amber-300">
                  {formatCurrency(p.totalBank)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onNextRound}
          className="w-full h-11 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <span>{isLastRound ? 'View Final Results' : `Start Round ${roundNumber + 1}`}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  players: Player[];
  onPlayAgain: () => void;
  onBackToMenu: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  players,
  onPlayAgain,
  onBackToMenu,
}) => {
  const sorted = [...players].sort((a, b) => b.totalBank - a.totalBank);
  const champion = sorted[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-over-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#112240] border border-slate-700 p-6 sm:p-7 space-y-6 shadow-2xl">
        <div className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 rounded-full bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-300">
            <Trophy className="w-6 h-6" />
          </div>
          <p className="text-xs font-medium text-amber-400">Match Complete</p>
          <h2 id="game-over-title" className="font-display font-extrabold text-3xl text-white">
            {champion.name} Takes the Title
          </h2>
          <p className="font-mono tabular-nums text-2xl font-bold text-emerald-400">
            {formatCurrency(champion.totalBank)}
          </p>
        </div>

        <div className="divide-y divide-slate-800 border-t border-b border-slate-800">
          {sorted.map((p, idx) => (
            <div key={p.id} className="py-3 flex items-center justify-between text-sm">
              <div>
                <span className="font-semibold text-white">
                  {idx + 1}. {p.name}
                </span>
                <span className="text-xs text-slate-400 ml-2">
                  {p.roundsWon} {p.roundsWon === 1 ? 'round' : 'rounds'} won
                </span>
              </div>
              <span className="font-mono tabular-nums font-bold text-amber-300">
                {formatCurrency(p.totalBank)}
              </span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onBackToMenu}
            className="h-11 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm cursor-pointer whitespace-nowrap"
          >
            Match Setup
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="h-11 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>
        </div>
      </div>
    </div>
  );
};
