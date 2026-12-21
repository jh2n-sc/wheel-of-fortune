import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PUZZLES } from './data/puzzles';
import { ALPHABET, HOUSE_MINIMUM, VOWELS, VOWEL_COST } from './data/wheelWedges';
import {
  CareerStats,
  GameConfig,
  GamePhase,
  Player,
  Puzzle,
  TurnStep,
  WheelWedge,
} from './types/game';
import { formatCurrency, normalizeGuess } from './utils/boardLayout';
import { soundEngine } from './utils/sound';
import { SpinningWheel } from './components/SpinningWheel';
import { PuzzleBoard } from './components/PuzzleBoard';
import { LetterKeyboard } from './components/LetterKeyboard';
import { TitleScreen } from './components/TitleScreen';
import { GameOverModal, RoundSummaryModal, RulesModal } from './components/Modals';
import { Volume2, VolumeX, RotateCw, Sparkles, CheckCircle2 } from 'lucide-react';

const STATS_STORAGE_KEY = 'wof_career_stats_v1';
const BOT_CONSONANT_ORDER = [
  'R', 'S', 'T', 'L', 'N', 'C', 'D', 'H', 'M', 'P', 'B', 'G', 'W', 'F', 'Y', 'K', 'V', 'X', 'J', 'Q', 'Z',
];
const BOT_VOWEL_ORDER = ['E', 'A', 'O', 'I', 'U'];

function loadCareerStats(): CareerStats {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return { bestTotalBank: 0, gamesPlayed: 0, puzzlesSolved: 0 };
    const parsed = JSON.parse(raw) as Partial<CareerStats>;
    return {
      bestTotalBank: Number(parsed.bestTotalBank) || 0,
      gamesPlayed: Number(parsed.gamesPlayed) || 0,
      puzzlesSolved: Number(parsed.puzzlesSolved) || 0,
    };
  } catch {
    return { bestTotalBank: 0, gamesPlayed: 0, puzzlesSolved: 0 };
  }
}

function saveCareerStats(stats: CareerStats) {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

function shufflePuzzles(list: Puzzle[]): Puzzle[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function App() {
  const [gamePhase, setGamePhase] = useState<GamePhase>('TITLE_MENU');
  const [matchConfig, setMatchConfig] = useState<GameConfig>({
    mode: 'VS_BOT',
    playerNames: ['Player 1', 'Studio Bot'],
    totalRounds: 3,
  });

  const [players, setPlayers] = useState<Player[]>([]);
  const [activePlayerIndex, setActivePlayerIndex] = useState(0);
  const [puzzleDeck, setPuzzleDeck] = useState<Puzzle[]>([]);
  const [roundNumber, setRoundNumber] = useState(1);

  const [turnStep, setTurnStep] = useState<TurnStep>('CHOOSE_ACTION');
  const [activeWedge, setActiveWedge] = useState<WheelWedge | null>(null);
  const [spinRequestId, setSpinRequestId] = useState(0);

  const [usedLetters, setUsedLetters] = useState<Set<string>>(new Set());
  const [revealedLetters, setRevealedLetters] = useState<Set<string>>(new Set());
  const [lastRevealedLetter, setLastRevealedLetter] = useState<string | null>(null);

  const [solveInput, setSolveInput] = useState('');
  const [statusMessage, setStatusMessage] = useState('Spin the wheel to start the round.');
  const [roundWinnerInfo, setRoundWinnerInfo] = useState<{
    winnerName: string;
    award: number;
  } | null>(null);

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showRules, setShowRules] = useState(false);
  const [careerStats, setCareerStats] = useState<CareerStats>(() => loadCareerStats());

  const solveInputRef = useRef<HTMLInputElement | null>(null);

  const currentPuzzle: Puzzle | null = puzzleDeck[roundNumber - 1] ?? null;
  const activePlayer: Player | null = players[activePlayerIndex] ?? null;

  const puzzleUniqueLetters = useMemo(() => {
    if (!currentPuzzle) return new Set<string>();
    const letters = currentPuzzle.phrase.toUpperCase().match(/[A-Z]/g) ?? [];
    return new Set(letters);
  }, [currentPuzzle]);

  const unguessedConsonants = useMemo(
    () => ALPHABET.filter((ch) => !VOWELS.has(ch) && !usedLetters.has(ch)),
    [usedLetters]
  );

  const unguessedVowels = useMemo(
    () => ALPHABET.filter((ch) => VOWELS.has(ch) && !usedLetters.has(ch)),
    [usedLetters]
  );

  const allPuzzleConsonantsRevealed = useMemo(() => {
    for (const ch of puzzleUniqueLetters) {
      if (!VOWELS.has(ch) && !revealedLetters.has(ch)) return false;
    }
    return true;
  }, [puzzleUniqueLetters, revealedLetters]);

  const allPuzzleVowelsRevealed = useMemo(() => {
    for (const ch of puzzleUniqueLetters) {
      if (VOWELS.has(ch) && !revealedLetters.has(ch)) return false;
    }
    return true;
  }, [puzzleUniqueLetters, revealedLetters]);

  const canBuyVowel =
    gamePhase === 'PLAYING' &&
    turnStep === 'CHOOSE_ACTION' &&
    activePlayer !== null &&
    !activePlayer.isBot &&
    activePlayer.roundBank >= VOWEL_COST &&
    unguessedVowels.length > 0 &&
    !allPuzzleVowelsRevealed;

  const canSpin =
    gamePhase === 'PLAYING' &&
    turnStep === 'CHOOSE_ACTION' &&
    activePlayer !== null &&
    !activePlayer.isBot &&
    !allPuzzleConsonantsRevealed;

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundEngine.setEnabled(next);
  };

  const startNewMatch = useCallback((config: GameConfig) => {
    const deck = shufflePuzzles(PUZZLES);
    const initialPlayers: Player[] = config.playerNames.map((name, idx) => ({
      id: `player-${idx + 1}`,
      name,
      isBot: config.mode === 'VS_BOT' && idx === 1,
      roundBank: 0,
      totalBank: 0,
      roundsWon: 0,
    }));

    setMatchConfig(config);
    setPuzzleDeck(deck);
    setPlayers(initialPlayers);
    setRoundNumber(1);
    setActivePlayerIndex(0);
    setTurnStep('CHOOSE_ACTION');
    setActiveWedge(null);
    setUsedLetters(new Set());
    setRevealedLetters(new Set());
    setLastRevealedLetter(null);
    setSolveInput('');
    setRoundWinnerInfo(null);
    setStatusMessage(`${initialPlayers[0].name} is up first. Spin the wheel to begin.`);
    setGamePhase('PLAYING');
  }, []);

  const advanceTurn = useCallback(
    (reasonText: string) => {
      setActiveWedge(null);
      setTurnStep('CHOOSE_ACTION');
      setSolveInput('');

      if (players.length <= 1) {
        setStatusMessage(reasonText);
        return;
      }

      const nextIdx = (activePlayerIndex + 1) % players.length;
      setActivePlayerIndex(nextIdx);
      setStatusMessage(`${reasonText} ${players[nextIdx].name}'s turn.`);
    },
    [activePlayerIndex, players]
  );

  const completeRoundWin = useCallback(
    (winnerIdx: number, updatedPlayers: Player[]) => {
      if (!currentPuzzle) return;
      soundEngine.playRoundSolved();

      const winner = updatedPlayers[winnerIdx];
      const award = Math.max(HOUSE_MINIMUM, winner.roundBank);
      const nextPlayers = updatedPlayers.map((p, idx) =>
        idx === winnerIdx
          ? {
              ...p,
              roundBank: award,
              totalBank: p.totalBank + award,
              roundsWon: p.roundsWon + 1,
            }
          : p
      );

      setPlayers(nextPlayers);
      setRevealedLetters(new Set(puzzleUniqueLetters));
      setRoundWinnerInfo({ winnerName: winner.name, award });
      setStatusMessage(`${winner.name} solved the puzzle for ${formatCurrency(award)}.`);
      setTurnStep('CHOOSE_ACTION');
      setSolveInput('');
      setGamePhase('ROUND_SUMMARY');

      if (!winner.isBot) {
        setCareerStats((prev) => {
          const best = Math.max(prev.bestTotalBank, nextPlayers[winnerIdx].totalBank);
          const nextStats: CareerStats = {
            ...prev,
            bestTotalBank: best,
            puzzlesSolved: prev.puzzlesSolved + 1,
          };
          saveCareerStats(nextStats);
          return nextStats;
        });
      }
    },
    [currentPuzzle, puzzleUniqueLetters]
  );

  const triggerSpin = useCallback(() => {
    if (gamePhase !== 'PLAYING' || turnStep !== 'CHOOSE_ACTION' || allPuzzleConsonantsRevealed) {
      return;
    }
    setTurnStep('SPINNING');
    setActiveWedge(null);
    setStatusMessage(`${activePlayer?.name ?? 'Player'} spins the wheel...`);
    setSpinRequestId((id) => id + 1);
  }, [activePlayer?.name, allPuzzleConsonantsRevealed, gamePhase, turnStep]);

  const handleSpinComplete = useCallback(
    (wedge: WheelWedge) => {
      if (gamePhase !== 'PLAYING' || !activePlayer) return;
      setActiveWedge(wedge);

      if (wedge.type === 'BANKRUPT') {
        soundEngine.playBankrupt();
        setPlayers((prev) =>
          prev.map((p, idx) => (idx === activePlayerIndex ? { ...p, roundBank: 0 } : p))
        );
        advanceTurn(`${activePlayer.name} hit Bankrupt — round bank reset to $0.`);
        return;
      }

      if (wedge.type === 'LOSE_TURN') {
        soundEngine.playLoseTurn();
        advanceTurn(`${activePlayer.name} landed on Lose a Turn.`);
        return;
      }

      if (wedge.type === 'FREE_PLAY') {
        setTurnStep('FREE_PLAY_GUESS');
        setStatusMessage(
          `${activePlayer.name} landed on Free Play. Pick any consonant ($500 each) or free vowel.`
        );
        return;
      }

      setTurnStep('GUESS_CONSONANT');
      setStatusMessage(
        `${activePlayer.name} landed on ${wedge.label}. Choose a consonant.`
      );
    },
    [activePlayer, activePlayerIndex, advanceTurn, gamePhase]
  );

  const handleLetterGuess = useCallback(
    (rawLetter: string) => {
      if (gamePhase !== 'PLAYING' || !currentPuzzle || !activePlayer) return;
      const letter = rawLetter.toUpperCase();
      if (usedLetters.has(letter)) return;

      const isVowel = VOWELS.has(letter);
      if (turnStep === 'GUESS_CONSONANT' && isVowel) return;
      if (turnStep === 'BUY_VOWEL' && !isVowel) return;
      if (
        turnStep !== 'GUESS_CONSONANT' &&
        turnStep !== 'BUY_VOWEL' &&
        turnStep !== 'FREE_PLAY_GUESS'
      ) {
        return;
      }

      const nextUsed = new Set(usedLetters);
      nextUsed.add(letter);
      setUsedLetters(nextUsed);

      const matches = (currentPuzzle.phrase.toUpperCase().match(new RegExp(letter, 'g')) ?? [])
        .length;

      let workingPlayers = players;
      if (turnStep === 'BUY_VOWEL') {
        workingPlayers = players.map((p, idx) =>
          idx === activePlayerIndex
            ? { ...p, roundBank: Math.max(0, p.roundBank - VOWEL_COST) }
            : p
        );
      }

      if (matches > 0) {
        soundEngine.playLetterHit(matches);
        const nextRevealed = new Set(revealedLetters);
        nextRevealed.add(letter);
        setRevealedLetters(nextRevealed);
        setLastRevealedLetter(letter);

        const cashEarned = !isVowel ? matches * (activeWedge?.value ?? 500) : 0;
        if (cashEarned > 0) {
          workingPlayers = workingPlayers.map((p, idx) =>
            idx === activePlayerIndex ? { ...p, roundBank: p.roundBank + cashEarned } : p
          );
        }
        setPlayers(workingPlayers);

        // Check if every letter in the puzzle is now revealed
        let allOpen = true;
        for (const ch of puzzleUniqueLetters) {
          if (!nextRevealed.has(ch)) {
            allOpen = false;
            break;
          }
        }

        if (allOpen) {
          completeRoundWin(activePlayerIndex, workingPlayers);
          return;
        }

        setTurnStep('CHOOSE_ACTION');
        const plural = matches === 1 ? `1 "${letter}"` : `${matches} "${letter}"s`;
        const earnSuffix = cashEarned > 0 ? ` for ${formatCurrency(cashEarned)}` : '';
        setStatusMessage(
          `Found ${plural}${earnSuffix}. ${activePlayer.name} may spin, buy a vowel, or solve.`
        );
      } else {
        setPlayers(workingPlayers);
        soundEngine.playWrongGuess();

        if (turnStep === 'FREE_PLAY_GUESS') {
          setTurnStep('CHOOSE_ACTION');
          setStatusMessage(`No "${letter}" on the board — Free Play keeps ${activePlayer.name}'s turn.`);
        } else {
          advanceTurn(`No "${letter}" in the puzzle.`);
        }
      }
    },
    [
      activePlayer,
      activePlayerIndex,
      activeWedge,
      advanceTurn,
      completeRoundWin,
      currentPuzzle,
      gamePhase,
      players,
      puzzleUniqueLetters,
      revealedLetters,
      turnStep,
      usedLetters,
    ]
  );

  const handleSolveSubmit = useCallback(
    (e?: React.FormEvent, overrideGuess?: string) => {
      if (e) e.preventDefault();
      if (gamePhase !== 'PLAYING' || !currentPuzzle || !activePlayer) return;

      const guessText = overrideGuess ?? solveInput;
      if (!guessText.trim()) return;

      if (normalizeGuess(guessText) === normalizeGuess(currentPuzzle.phrase)) {
        completeRoundWin(activePlayerIndex, players);
      } else {
        soundEngine.playWrongGuess();
        advanceTurn(`"${guessText.trim().toUpperCase()}" is not correct.`);
      }
    },
    [
      activePlayer,
      activePlayerIndex,
      advanceTurn,
      completeRoundWin,
      currentPuzzle,
      gamePhase,
      players,
      solveInput,
    ]
  );

  const handleNextRound = () => {
    if (roundNumber >= matchConfig.totalRounds) {
      setGamePhase('GAME_OVER');
      setCareerStats((prev) => {
        const humanBest = players
          .filter((p) => !p.isBot)
          .reduce((max, p) => Math.max(max, p.totalBank), prev.bestTotalBank);
        const nextStats: CareerStats = {
          ...prev,
          bestTotalBank: humanBest,
          gamesPlayed: prev.gamesPlayed + 1,
        };
        saveCareerStats(nextStats);
        return nextStats;
      });
      return;
    }

    const nextRound = roundNumber + 1;
    const starterIdx = (nextRound - 1) % players.length;

    setPlayers((prev) => prev.map((p) => ({ ...p, roundBank: 0 })));
    setRoundNumber(nextRound);
    setActivePlayerIndex(starterIdx);
    setTurnStep('CHOOSE_ACTION');
    setActiveWedge(null);
    setUsedLetters(new Set());
    setRevealedLetters(new Set());
    setLastRevealedLetter(null);
    setSolveInput('');
    setRoundWinnerInfo(null);
    setStatusMessage(`Round ${nextRound}: ${players[starterIdx].name} spins first.`);
    setGamePhase('PLAYING');
  };

  // Focus solve input when entering solve step
  useEffect(() => {
    if (turnStep === 'SOLVE_PUZZLE' && solveInputRef.current) {
      solveInputRef.current.focus();
    }
  }, [turnStep]);

  // Physical keyboard shortcuts for human turns
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gamePhase !== 'PLAYING' || showRules || !activePlayer || activePlayer.isBot) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Space' && turnStep === 'CHOOSE_ACTION' && !allPuzzleConsonantsRevealed) {
        e.preventDefault();
        triggerSpin();
        return;
      }

      if (
        (turnStep === 'GUESS_CONSONANT' ||
          turnStep === 'BUY_VOWEL' ||
          turnStep === 'FREE_PLAY_GUESS') &&
        /^[a-zA-Z]$/.test(e.key)
      ) {
        const upper = e.key.toUpperCase();
        const isVowel = VOWELS.has(upper);
        if (turnStep === 'GUESS_CONSONANT' && !isVowel) handleLetterGuess(upper);
        else if (turnStep === 'BUY_VOWEL' && isVowel) handleLetterGuess(upper);
        else if (turnStep === 'FREE_PLAY_GUESS') handleLetterGuess(upper);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activePlayer,
    allPuzzleConsonantsRevealed,
    gamePhase,
    handleLetterGuess,
    showRules,
    triggerSpin,
    turnStep,
  ]);

  // Studio Bot automated turn logic
  useEffect(() => {
    if (gamePhase !== 'PLAYING' || !activePlayer?.isBot || !currentPuzzle) return;
    if (turnStep === 'SPINNING') return;

    const timer = window.setTimeout(() => {
      if (turnStep === 'CHOOSE_ACTION') {
        const totalUnique = puzzleUniqueLetters.size || 1;
        const revealedRatio = revealedLetters.size / totalUnique;

        if (revealedRatio >= 0.72 || allPuzzleConsonantsRevealed) {
          handleSolveSubmit(undefined, currentPuzzle.phrase);
          return;
        }

        const availableVowels = BOT_VOWEL_ORDER.filter((v) => !usedLetters.has(v));
        if (
          activePlayer.roundBank >= 450 &&
          availableVowels.length > 0 &&
          !allPuzzleVowelsRevealed &&
          Math.random() < 0.35
        ) {
          setTurnStep('BUY_VOWEL');
          setStatusMessage(`${activePlayer.name} decides to buy a vowel...`);
          return;
        }

        triggerSpin();
      } else if (turnStep === 'GUESS_CONSONANT' || turnStep === 'FREE_PLAY_GUESS') {
        const pool = BOT_CONSONANT_ORDER.filter((c) => !usedLetters.has(c));
        if (pool.length > 0) {
          const pickIdx = Math.min(pool.length - 1, Math.floor(Math.random() * 3));
          handleLetterGuess(pool[pickIdx]);
        } else {
          handleSolveSubmit(undefined, currentPuzzle.phrase);
        }
      } else if (turnStep === 'BUY_VOWEL') {
        const availableVowels = BOT_VOWEL_ORDER.filter((v) => !usedLetters.has(v));
        if (availableVowels.length > 0) {
          handleLetterGuess(availableVowels[0]);
        } else {
          setTurnStep('CHOOSE_ACTION');
        }
      }
    }, 820);

    return () => window.clearTimeout(timer);
  }, [
    activePlayer,
    allPuzzleConsonantsRevealed,
    allPuzzleVowelsRevealed,
    currentPuzzle,
    gamePhase,
    handleLetterGuess,
    handleSolveSubmit,
    puzzleUniqueLetters.size,
    revealedLetters.size,
    triggerSpin,
    turnStep,
    usedLetters,
  ]);

  return (
    <div className="min-h-screen bg-[#0A192F] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="border-b border-slate-800/90 bg-[#0A192F]/95 sticky top-0 z-30">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setGamePhase('TITLE_MENU')}
            className="font-display font-extrabold text-lg sm:text-xl tracking-tight text-white hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Wheel of Fortune
          </button>

          {/* Zone 2: Clean single-line text links */}
          <nav className="flex items-center gap-5 sm:gap-7 text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={() => setShowRules(true)}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Rules
            </button>
            <button
              type="button"
              onClick={toggleSound}
              className="flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-amber-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-500" />
              )}
              <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Muted'}</span>
            </button>
            {gamePhase !== 'TITLE_MENU' && (
              <button
                type="button"
                onClick={() => setGamePhase('TITLE_MENU')}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Match Setup
              </button>
            )}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            {gamePhase === 'TITLE_MENU' ? (
              <button
                type="button"
                onClick={() => startNewMatch(matchConfig)}
                className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs sm:text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Quick Play
              </button>
            ) : (
              <button
                type="button"
                onClick={() => startNewMatch(matchConfig)}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-white text-slate-950 font-semibold text-xs sm:text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                New Match
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      {gamePhase === 'TITLE_MENU' ? (
        <TitleScreen stats={careerStats} onStartGame={startNewMatch} />
      ) : (
        <main className="flex-1 mx-auto w-full max-w-[1380px] px-4 sm:px-6 py-5 sm:py-6 flex flex-col gap-5">
          {/* Contestant Scoreboard & Round Metadata Strip */}
          <section
            aria-label="Contestant scores"
            className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center"
          >
            <div className="md:col-span-3 flex items-center gap-3 text-sm text-slate-300">
              <span className="font-mono tabular-nums font-bold text-amber-300">
                Round {roundNumber} / {matchConfig.totalRounds}
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="text-slate-400 truncate">
                {activeWedge ? `Wedge: ${activeWedge.label}` : 'Ready to spin'}
              </span>
            </div>

            <div className="md:col-span-9 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {players.map((player, idx) => {
                const isActive = idx === activePlayerIndex && gamePhase === 'PLAYING';
                return (
                  <div
                    key={player.id}
                    className={`rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 border transition-colors ${
                      isActive
                        ? 'bg-[#162C4E] border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.15)]'
                        : 'bg-[#112240] border-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-display font-bold text-sm text-white truncate">
                          {player.name}
                        </p>
                        {isActive && (
                          <span className="text-[11px] font-medium text-amber-300 whitespace-nowrap">
                            · Active Turn
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
                        Total {formatCurrency(player.totalBank)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] text-slate-400">Round</p>
                      <p className="font-mono tabular-nums font-bold text-base sm:text-lg text-emerald-400">
                        {formatCurrency(player.roundBank)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Primary Puzzle Board */}
          {currentPuzzle && (
            <PuzzleBoard
              phrase={currentPuzzle.phrase}
              category={currentPuzzle.category}
              revealedLetters={revealedLetters}
              lastRevealedLetter={lastRevealedLetter}
              revealAll={gamePhase === 'ROUND_SUMMARY' || gamePhase === 'GAME_OVER'}
            />
          )}

          {/* Active Stage: Wheel on Left + Controls & Keyboard on Right */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Wheel Column */}
            <section
              aria-label="Spinning wheel"
              className="lg:col-span-5 rounded-xl bg-[#112240] border border-slate-800 p-5 flex flex-col items-center justify-center"
            >
              <SpinningWheel
                canSpin={canSpin}
                isSpinning={turnStep === 'SPINNING'}
                spinRequestId={spinRequestId}
                onSpinStart={triggerSpin}
                onSpinComplete={handleSpinComplete}
                activeWedge={activeWedge}
              />

              <div className="mt-4 w-full pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span>Current Wedge</span>
                <span className="font-mono tabular-nums font-bold text-sm text-amber-300">
                  {turnStep === 'SPINNING'
                    ? 'Spinning...'
                    : activeWedge
                    ? activeWedge.label
                    : '—'}
                </span>
              </div>
            </section>

            {/* Controls & Letter Selector Column */}
            <section
              aria-label="Turn controls and letters"
              className="lg:col-span-7 rounded-xl bg-[#112240] border border-slate-800 p-5 sm:p-6 space-y-5"
            >
              {/* Status & Turn Prompt */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800">
                <div>
                  <p className="text-xs font-medium text-amber-400">
                    {activePlayer ? `${activePlayer.name}'s Turn` : 'Studio Floor'}
                    {turnStep === 'GUESS_CONSONANT' && activeWedge
                      ? ` · Playing for ${activeWedge.label}`
                      : turnStep === 'BUY_VOWEL'
                      ? ` · Buying Vowel ($${VOWEL_COST})`
                      : turnStep === 'FREE_PLAY_GUESS'
                      ? ' · Free Play Active'
                      : ''}
                  </p>
                  <p className="text-sm sm:text-base font-medium text-white mt-0.5">
                    {statusMessage}
                  </p>
                </div>
              </div>

              {/* Action Buttons Bar */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={!canSpin}
                  onClick={triggerSpin}
                  className={`h-11 px-5 rounded-lg font-display font-bold text-sm flex items-center gap-2 whitespace-nowrap transition-all ${
                    canSpin
                      ? 'bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 cursor-pointer shadow-sm'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <RotateCw className={`w-4 h-4 ${turnStep === 'SPINNING' ? 'animate-spin' : ''}`} />
                  <span>{allPuzzleConsonantsRevealed ? 'No Consonants Left' : 'Spin Wheel'}</span>
                </button>

                <button
                  type="button"
                  disabled={!canBuyVowel}
                  onClick={() => {
                    setTurnStep('BUY_VOWEL');
                    setStatusMessage(
                      `Select a vowel to buy for ${formatCurrency(VOWEL_COST)}.`
                    );
                  }}
                  className={`h-11 px-4 rounded-lg font-semibold text-sm flex items-center gap-2 whitespace-nowrap border transition-colors ${
                    canBuyVowel
                      ? 'bg-[#0A192F] hover:bg-slate-800 text-slate-100 border-slate-600 cursor-pointer'
                      : 'bg-[#0A192F]/50 text-slate-500 border-slate-800 cursor-not-allowed'
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>Buy Vowel (${VOWEL_COST})</span>
                </button>

                <button
                  type="button"
                  disabled={
                    gamePhase !== 'PLAYING' ||
                    turnStep === 'SPINNING' ||
                    Boolean(activePlayer?.isBot)
                  }
                  onClick={() => {
                    if (turnStep === 'SOLVE_PUZZLE') {
                      setTurnStep('CHOOSE_ACTION');
                    } else {
                      setTurnStep('SOLVE_PUZZLE');
                      setStatusMessage('Type the full phrase to solve the puzzle.');
                    }
                  }}
                  className={`h-11 px-4 rounded-lg font-semibold text-sm flex items-center gap-2 whitespace-nowrap border transition-colors ${
                    turnStep === 'SOLVE_PUZZLE'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400 cursor-pointer'
                      : !activePlayer?.isBot && turnStep !== 'SPINNING'
                      ? 'bg-[#0A192F] hover:bg-slate-800 text-emerald-300 border-emerald-700/70 cursor-pointer'
                      : 'bg-[#0A192F]/50 text-slate-500 border-slate-800 cursor-not-allowed'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{turnStep === 'SOLVE_PUZZLE' ? 'Cancel Solve' : 'Solve Puzzle'}</span>
                </button>

                {turnStep === 'BUY_VOWEL' && !activePlayer?.isBot && (
                  <button
                    type="button"
                    onClick={() => {
                      setTurnStep('CHOOSE_ACTION');
                      setStatusMessage('Vowel purchase canceled. Choose an action.');
                    }}
                    className="h-11 px-3 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {/* Inline Solve Form */}
              {turnStep === 'SOLVE_PUZZLE' && !activePlayer?.isBot && (
                <form
                  onSubmit={handleSolveSubmit}
                  className="flex flex-col sm:flex-row gap-2.5 p-3.5 rounded-lg bg-[#0A192F] border border-emerald-700/60"
                >
                  <input
                    ref={solveInputRef}
                    type="text"
                    value={solveInput}
                    onChange={(e) => setSolveInput(e.target.value)}
                    placeholder="Type the complete phrase..."
                    className="flex-1 h-11 rounded-lg bg-[#112240] border border-slate-700 px-3.5 text-sm text-white uppercase placeholder:normal-case placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                  />
                  <button
                    type="submit"
                    disabled={!solveInput.trim()}
                    className="h-11 px-5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-display font-bold text-sm whitespace-nowrap cursor-pointer"
                  >
                    Submit Solution
                  </button>
                </form>
              )}

              {/* Letter Keyboard */}
              <LetterKeyboard
                turnStep={turnStep}
                usedLetters={usedLetters}
                revealedLetters={revealedLetters}
                isBotTurn={Boolean(activePlayer?.isBot)}
                onSelectLetter={handleLetterGuess}
              />
            </section>
          </div>
        </main>
      )}

      {/* Modals */}
      <RulesModal isOpen={showRules} onClose={() => setShowRules(false)} />

      {gamePhase === 'ROUND_SUMMARY' && currentPuzzle && roundWinnerInfo && (
        <RoundSummaryModal
          roundNumber={roundNumber}
          totalRounds={matchConfig.totalRounds}
          phrase={currentPuzzle.phrase}
          category={currentPuzzle.category}
          winnerName={roundWinnerInfo.winnerName}
          roundAward={roundWinnerInfo.award}
          players={players}
          onNextRound={handleNextRound}
        />
      )}

      {gamePhase === 'GAME_OVER' && players.length > 0 && (
        <GameOverModal
          players={players}
          onPlayAgain={() => startNewMatch(matchConfig)}
          onBackToMenu={() => setGamePhase('TITLE_MENU')}
        />
      )}
    </div>
  );
}

export default App;
