import React, { useState } from 'react';
import { CareerStats, GameConfig } from '../types/game';
import { formatCurrency } from '../utils/boardLayout';
import { Play, Users, Bot, User } from 'lucide-react';

interface TitleScreenProps {
  stats: CareerStats;
  onStartGame: (config: GameConfig) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({ stats, onStartGame }) => {
  const [mode, setMode] = useState<GameConfig['mode']>('VS_BOT');
  const [totalRounds, setTotalRounds] = useState<number>(3);
  const [player1, setPlayer1] = useState('Player 1');
  const [player2, setPlayer2] = useState('Player 2');
  const [player3, setPlayer3] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const p1 = player1.trim() || 'Player 1';
    let names: string[] = [p1];

    if (mode === 'VS_BOT') {
      names = [p1, 'Studio Bot'];
    } else if (mode === 'LOCAL_MULTI') {
      const p2 = player2.trim() || 'Player 2';
      names = [p1, p2];
      if (player3.trim()) {
        names.push(player3.trim());
      }
    }

    onStartGame({
      mode,
      playerNames: names,
      totalRounds,
    });
  };

  return (
    <main className="mx-auto max-w-5xl px-4 sm:px-6 py-10 sm:py-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left Editorial Studio Pitch */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <p className="text-sm font-medium text-amber-400">
              Classic Studio Word Game
            </p>
            <h1 className="font-display font-extrabold text-4xl sm:text-5xl tracking-tight text-white [text-wrap:balance]">
              Spin the wheel, reveal the phrase, claim the bank.
            </h1>
            <p className="text-base text-slate-300 leading-relaxed max-w-lg">
              Take turns spinning the 24-wedge studio wheel, calling consonants for cash, buying vowels for $250, and solving puzzles across eight classic categories.
            </p>
          </div>

          <div className="pt-4 border-t border-slate-800 space-y-3">
            <h2 className="font-display font-bold text-sm text-slate-200">
              How a Round Works
            </h2>
            <ul className="space-y-2 text-sm text-slate-300">
              <li>01. Spin the wheel for a cash value, then pick a consonant to earn value per match.</li>
              <li>02. Spend $250 from your round bank to reveal a vowel, or solve the board at any time.</li>
              <li>03. Watch out for Bankrupt and Lose a Turn wedges—only the round solver banks their earnings.</li>
            </ul>
          </div>

          {stats.gamesPlayed > 0 && (
            <div className="pt-4 border-t border-slate-800 grid grid-cols-3 gap-4">
              <div>
                <p className="text-xs text-slate-400">Best Bank</p>
                <p className="font-mono tabular-nums text-xl font-bold text-amber-300 mt-0.5">
                  {formatCurrency(stats.bestTotalBank)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Puzzles Solved</p>
                <p className="font-mono tabular-nums text-xl font-bold text-slate-100 mt-0.5">
                  {stats.puzzlesSolved}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Matches Played</p>
                <p className="font-mono tabular-nums text-xl font-bold text-slate-100 mt-0.5">
                  {stats.gamesPlayed}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right Match Setup Panel */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 rounded-xl bg-[#112240] border border-slate-700/80 p-6 sm:p-7 space-y-6 shadow-[0_16px_40px_rgba(0,0,0,0.4)]"
        >
          <div>
            <h2 className="font-display font-bold text-xl text-white">
              Match Setup
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Choose players and round count to step up to the podium.
            </p>
          </div>

          {/* Mode Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-300">
              Game Mode
            </label>
            <div className="grid grid-cols-3 gap-2 p-1 rounded-lg bg-[#0A192F] border border-slate-800">
              {[
                { id: 'SOLO' as const, label: 'Solo', icon: User },
                { id: 'VS_BOT' as const, label: 'vs Bot', icon: Bot },
                { id: 'LOCAL_MULTI' as const, label: 'Pass & Play', icon: Users },
              ].map((option) => {
                const Icon = option.icon;
                const active = mode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setMode(option.id)}
                    className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-md text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-400 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rounds Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-300">
              Match Length
            </label>
            <div className="grid grid-cols-3 gap-2 p-1 rounded-lg bg-[#0A192F] border border-slate-800">
              {[1, 3, 5].map((count) => {
                const active = totalRounds === count;
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setTotalRounds(count)}
                    className={`py-2 px-3 rounded-md text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-100 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {count === 1 ? '1 Round' : `${count} Rounds`}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Player Name Inputs */}
          <div className="space-y-3">
            <label className="block text-xs font-medium text-slate-300">
              Contestants
            </label>
            <input
              type="text"
              value={player1}
              onChange={(e) => setPlayer1(e.target.value)}
              maxLength={18}
              placeholder="Player 1 name"
              className="w-full h-11 rounded-lg bg-[#0A192F] border border-slate-700 px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />

            {mode === 'LOCAL_MULTI' && (
              <>
                <input
                  type="text"
                  value={player2}
                  onChange={(e) => setPlayer2(e.target.value)}
                  maxLength={18}
                  placeholder="Player 2 name"
                  className="w-full h-11 rounded-lg bg-[#0A192F] border border-slate-700 px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <input
                  type="text"
                  value={player3}
                  onChange={(e) => setPlayer3(e.target.value)}
                  maxLength={18}
                  placeholder="Player 3 name (optional)"
                  className="w-full h-11 rounded-lg bg-[#0A192F] border border-slate-700 px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </>
            )}

            {mode === 'VS_BOT' && (
              <p className="text-xs text-slate-400">
                Opponent: Studio Bot (spins, buys vowels, and attempts to solve automatically).
              </p>
            )}
          </div>

          <button
            type="submit"
            className="w-full h-12 rounded-lg bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-display font-bold text-base flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[0_6px_20px_rgba(245,158,11,0.3)]"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start Game</span>
          </button>
        </form>
      </div>
    </main>
  );
};
