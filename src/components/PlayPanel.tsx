import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALPHABET, STAGE_THEMES, VOWELS } from '../data/presets';
import {
  GamePack,
  parseGamePackJson,
  StageThemeId,
  WheelWedgeConfig,
} from '../types/gamePack';
import { StageStatePayload, StageTeamState } from '../phaser/ClassroomWheelScene';
import { PhaserStage, PhaserStageHandle } from './PhaserStage';
import { soundEngine } from '../utils/sound';
import {
  Upload,
  Maximize2,
  Minimize2,
  RotateCw,
  Lightbulb,
  Eye,
  EyeOff,
  Trophy,
  ChevronLeft,
  ChevronRight,
  Plus,
  Minus,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';

interface PlayPanelProps {
  pack: GamePack;
  onLoadPack: (pack: GamePack) => void;
  onGoToCreate: () => void;
}

type ShowStep = 'READY_TO_SPIN' | 'SPINNING' | 'PICK_LETTER' | 'ROUND_SOLVED';

function getInitialRevealed(phrase: string, autoRevealFirst: boolean): string[] {
  if (!autoRevealFirst) return [];
  const firstLetter = phrase.toUpperCase().match(/[A-Z]/)?.[0];
  return firstLetter ? [firstLetter] : [];
}

export const PlayPanel: React.FC<PlayPanelProps> = ({
  pack,
  onLoadPack,
  onGoToCreate,
}) => {
  const stageRef = useRef<PhaserStageHandle | null>(null);
  const fullscreenContainerRef = useRef<HTMLDivElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const [roundIndex, setRoundIndex] = useState(0);
  const [teams, setTeams] = useState<StageTeamState[]>(() =>
    pack.teams.map((t) => ({ ...t, score: 0 }))
  );
  const [activeTeamIndex, setActiveTeamIndex] = useState(0);
  const [showStep, setShowStep] = useState<ShowStep>('READY_TO_SPIN');
  const [activeWedge, setActiveWedge] = useState<WheelWedgeConfig | null>(null);

  const [usedLetters, setUsedLetters] = useState<Set<string>>(() => {
    const init = getInitialRevealed(pack.puzzles[0]?.phrase ?? '', pack.autoRevealFirstLetter);
    return new Set(init);
  });
  const [revealedLetters, setRevealedLetters] = useState<string[]>(() =>
    getInitialRevealed(pack.puzzles[0]?.phrase ?? '', pack.autoRevealFirstLetter)
  );
  const [showClue, setShowClue] = useState<boolean>(pack.showClueByDefault);
  const [solvedByTeamName, setSolvedByTeamName] = useState<string | undefined>(undefined);
  const [teacherPrompt, setTeacherPrompt] = useState<string>(
    'Press Spin Wheel (or Space) to start the round!'
  );
  const [liveTheme, setLiveTheme] = useState<StageThemeId>(pack.theme);
  const [requireSpin, setRequireSpin] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hideControls, setHideControls] = useState(false);
  const [loadNotice, setLoadNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [isDraggingJson, setIsDraggingJson] = useState(false);

  // Reset match state whenever a new pack object is loaded
  const packSignature = useMemo(
    () =>
      `${pack.title}|${pack.theme}|${pack.puzzles.map((p) => p.phrase).join(',')}|${pack.teams
        .map((t) => t.name)
        .join(',')}`,
    [pack]
  );

  useEffect(() => {
    const firstPhrase = pack.puzzles[0]?.phrase ?? '';
    const initRev = getInitialRevealed(firstPhrase, pack.autoRevealFirstLetter);
    setRoundIndex(0);
    setTeams(pack.teams.map((t) => ({ ...t, score: 0 })));
    setActiveTeamIndex(0);
    setShowStep('READY_TO_SPIN');
    setActiveWedge(null);
    setUsedLetters(new Set(initRev));
    setRevealedLetters(initRev);
    setShowClue(pack.showClueByDefault);
    setSolvedByTeamName(undefined);
    setLiveTheme(pack.theme);
    setTeacherPrompt(
      `${pack.teams[0]?.name ?? 'Team 1'} is up first! Press Space or click Spin Wheel.`
    );
  }, [packSignature, pack]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const currentPuzzle = pack.puzzles[roundIndex] ?? pack.puzzles[0];
  const activeTeam = teams[activeTeamIndex] ?? teams[0];

  const uniquePuzzleLetters = useMemo(() => {
    const matches = currentPuzzle?.phrase.toUpperCase().match(/[A-Z]/g) ?? [];
    return Array.from(new Set(matches));
  }, [currentPuzzle]);

  const unrevealedPuzzleLetters = useMemo(
    () => uniquePuzzleLetters.filter((ch) => !revealedLetters.includes(ch)),
    [uniquePuzzleLetters, revealedLetters]
  );

  const loadRound = useCallback(
    (nextIndex: number, keepTeamIndex?: number) => {
      const clamped = Math.max(0, Math.min(pack.puzzles.length - 1, nextIndex));
      const puzzle = pack.puzzles[clamped];
      const initRev = getInitialRevealed(puzzle?.phrase ?? '', pack.autoRevealFirstLetter);
      const nextTeamIdx =
        typeof keepTeamIndex === 'number'
          ? keepTeamIndex % Math.max(1, teams.length)
          : clamped % Math.max(1, teams.length);

      setRoundIndex(clamped);
      setActiveTeamIndex(nextTeamIdx);
      setShowStep('READY_TO_SPIN');
      setActiveWedge(null);
      setUsedLetters(new Set(initRev));
      setRevealedLetters(initRev);
      setShowClue(pack.showClueByDefault);
      setSolvedByTeamName(undefined);
      setTeacherPrompt(
        `Round ${clamped + 1}: ${teams[nextTeamIdx]?.name ?? 'Team 1'} spins first!`
      );
    },
    [pack.autoRevealFirstLetter, pack.puzzles, pack.showClueByDefault, teams]
  );

  const advanceToNextTeam = useCallback(() => {
    if (teams.length <= 1) return activeTeamIndex;
    const nextIdx = (activeTeamIndex + 1) % teams.length;
    setActiveTeamIndex(nextIdx);
    return nextIdx;
  }, [activeTeamIndex, teams.length]);

  const handleTriggerSpin = useCallback(() => {
    if (showStep === 'SPINNING' || showStep === 'ROUND_SOLVED') return;
    setShowStep('SPINNING');
    setActiveWedge(null);
    setTeacherPrompt(`${activeTeam?.name ?? 'Team'} is spinning the wheel...`);
    stageRef.current?.triggerSpin();
  }, [activeTeam?.name, showStep]);

  const handleSpinComplete = useCallback(
    (wedge: WheelWedgeConfig) => {
      setActiveWedge(wedge);

      if (wedge.type === 'SKIP_TURN') {
        soundEngine.playWrongGuess();
        stageRef.current?.sympathizeMascot();
        stageRef.current?.showCallout('SKIP TURN!', 'Next team steps up to the wheel!', '#E2E8F0', '#0F172A');
        const nextIdx = advanceToNextTeam();
        setShowStep('READY_TO_SPIN');
        setTeacherPrompt(`Skip Turn! Now it's ${teams[nextIdx]?.name ?? 'next team'}'s turn.`);
        return;
      }

      if (wedge.type === 'OOPS_HALF') {
        soundEngine.playOopsOrBankrupt();
        stageRef.current?.sympathizeMascot();
        setTeams((prev) =>
          prev.map((t, i) =>
            i === activeTeamIndex ? { ...t, score: Math.floor(t.score / 2) } : t
          )
        );
        stageRef.current?.showCallout('OOPS! HALF POINTS!', 'Keep cheering — next team spins!', '#334155', '#FFFFFF');
        const nextIdx = advanceToNextTeam();
        setShowStep('READY_TO_SPIN');
        setTeacherPrompt(`Oops! ${activeTeam?.name} kept half their points. ${teams[nextIdx]?.name} is up!`);
        return;
      }

      if (wedge.type === 'BANKRUPT') {
        soundEngine.playOopsOrBankrupt();
        stageRef.current?.sympathizeMascot();
        setTeams((prev) =>
          prev.map((t, i) => (i === activeTeamIndex ? { ...t, score: 0 } : t))
        );
        stageRef.current?.showCallout('BANKRUPT!', 'Score resets — next team spins!', '#0F172A', '#F8FAFC');
        const nextIdx = advanceToNextTeam();
        setShowStep('READY_TO_SPIN');
        setTeacherPrompt(`Bankrupt! ${teams[nextIdx]?.name} is up next.`);
        return;
      }

      if (wedge.type === 'FREE_LETTER') {
        soundEngine.playBonusSparkle();
        stageRef.current?.celebrateMascot(false);
        stageRef.current?.showCallout('FREE LETTER!', 'Pick any letter — safe even on a miss!', '#10B981', '#FFFFFF');
        setShowStep('PICK_LETTER');
        setTeacherPrompt(`Free Letter! Let ${activeTeam?.name} guess any letter safely.`);
        return;
      }

      if (wedge.type === 'DOUBLE_POINTS') {
        soundEngine.playBonusSparkle();
        stageRef.current?.celebrateMascot(false);
        stageRef.current?.showCallout('STAR x2 BONUS!', `${wedge.value * 2} points per matching letter!`, '#FACC15', '#0F172A');
        setShowStep('PICK_LETTER');
        setTeacherPrompt(`Star x2! Click or type the letter ${activeTeam?.name} shouts out.`);
        return;
      }

      // Standard POINTS wedge
      soundEngine.playBonusSparkle();
      stageRef.current?.showCallout(
        `${wedge.value} POINTS!`,
        `${activeTeam?.name ?? 'Team'}, shout out a letter!`,
        wedge.color,
        wedge.textColor
      );
      setShowStep('PICK_LETTER');
      setTeacherPrompt(
        `Landed on ${wedge.value}! Click or type the letter ${activeTeam?.name} calls out.`
      );
    },
    [activeTeam?.name, activeTeamIndex, advanceToNextTeam, teams]
  );

  const awardRoundSolved = useCallback(
    (bonusPoints = 500) => {
      if (!currentPuzzle || showStep === 'ROUND_SOLVED') return;
      soundEngine.playRoundSolved();

      const allLetters = uniquePuzzleLetters;
      setRevealedLetters(allLetters);
      setUsedLetters((prev) => {
        const next = new Set(prev);
        allLetters.forEach((l) => next.add(l));
        return next;
      });

      if (bonusPoints > 0) {
        setTeams((prev) =>
          prev.map((t, idx) =>
            idx === activeTeamIndex ? { ...t, score: t.score + bonusPoints } : t
          )
        );
      }

      setSolvedByTeamName(activeTeam?.name ?? 'Everyone');
      setShowStep('ROUND_SOLVED');
      setTeacherPrompt(
        `${activeTeam?.name ?? 'Team'} solved "${currentPuzzle.phrase}" (+${bonusPoints} bonus)! Click Next Round when ready.`
      );
    },
    [activeTeam?.name, activeTeamIndex, currentPuzzle, showStep, uniquePuzzleLetters]
  );

  const handleTeacherPickLetter = useCallback(
    (rawLetter: string) => {
      if (!currentPuzzle || showStep === 'SPINNING' || showStep === 'ROUND_SOLVED') return;
      const letter = rawLetter.toUpperCase();
      if (usedLetters.has(letter)) return;

      const isVowel = VOWELS.has(letter);
      const canGuessWithoutSpin =
        !requireSpin || (isVowel && pack.freeVowels) || (isVowel && !pack.freeVowels);

      if (showStep === 'READY_TO_SPIN' && !canGuessWithoutSpin) {
        setTeacherPrompt('Spin the wheel first, or turn off "Require Spin" in the dock.');
        return;
      }

      // Deduct vowel cost if classic vowel pricing is enabled and not Free Letter
      let vowelDeduction = 0;
      if (isVowel && !pack.freeVowels && activeWedge?.type !== 'FREE_LETTER') {
        if ((activeTeam?.score ?? 0) < pack.vowelCost) {
          setTeacherPrompt(
            `${activeTeam?.name} needs ${pack.vowelCost} points to buy a vowel.`
          );
          return;
        }
        vowelDeduction = pack.vowelCost;
      }

      const nextUsed = new Set(usedLetters);
      nextUsed.add(letter);
      setUsedLetters(nextUsed);

      const occurrences = (
        currentPuzzle.phrase.toUpperCase().match(new RegExp(letter, 'g')) ?? []
      ).length;

      if (occurrences > 0) {
        soundEngine.playLetterHit(occurrences);
        const nextRevealed = Array.from(new Set([...revealedLetters, letter]));
        setRevealedLetters(nextRevealed);

        let pointsWon = 0;
        if (activeWedge?.type === 'DOUBLE_POINTS') {
          pointsWon = occurrences * activeWedge.value * 2;
        } else if (activeWedge && activeWedge.value > 0) {
          pointsWon = occurrences * activeWedge.value;
        } else if (!isVowel) {
          pointsWon = occurrences * 100;
        }

        const netDelta = pointsWon - vowelDeduction;
        if (netDelta !== 0) {
          setTeams((prev) =>
            prev.map((t, idx) =>
              idx === activeTeamIndex
                ? { ...t, score: Math.max(0, t.score + netDelta) }
                : t
            )
          );
        }

        const allDone = uniquePuzzleLetters.every((ch) => nextRevealed.includes(ch));
        if (allDone) {
          awardRoundSolved(300);
          return;
        }

        stageRef.current?.celebrateMascot(false);
        const label = occurrences === 1 ? `YES! 1 "${letter}"!` : `YES! ${occurrences} "${letter}"s!`;
        stageRef.current?.showCallout(
          label,
          pointsWon > 0 ? `+${pointsWon} points for ${activeTeam?.name}!` : `Great guess, ${activeTeam?.name}!`,
          '#10B981',
          '#FFFFFF'
        );

        setShowStep('READY_TO_SPIN');
        setActiveWedge(null);
        setTeacherPrompt(
          `Found ${occurrences} "${letter}"! ${activeTeam?.name} goes again — Spin, guess a vowel, or Solve!`
        );
      } else {
        if (vowelDeduction > 0) {
          setTeams((prev) =>
            prev.map((t, idx) =>
              idx === activeTeamIndex
                ? { ...t, score: Math.max(0, t.score - vowelDeduction) }
                : t
            )
          );
        }

        soundEngine.playWrongGuess();
        stageRef.current?.sympathizeMascot();

        if (activeWedge?.type === 'FREE_LETTER') {
          stageRef.current?.showCallout(
            `NO "${letter}"`,
            `Safe on Free Letter — ${activeTeam?.name} spins again!`,
            '#3B82F6',
            '#FFFFFF'
          );
          setShowStep('READY_TO_SPIN');
          setActiveWedge(null);
          setTeacherPrompt(`No "${letter}", but Free Letter keeps ${activeTeam?.name}'s turn!`);
        } else {
          const nextIdx = advanceToNextTeam();
          stageRef.current?.showCallout(
            `NO "${letter}"!`,
            `Good try! Now it's ${teams[nextIdx]?.name ?? 'next team'}'s turn!`,
            '#F97316',
            '#FFFFFF'
          );
          setShowStep('READY_TO_SPIN');
          setActiveWedge(null);
          setTeacherPrompt(
            `No "${letter}" on the board. Turn passes to ${teams[nextIdx]?.name ?? 'next team'}.`
          );
        }
      }
    },
    [
      activeTeam?.name,
      activeTeam?.score,
      activeTeamIndex,
      activeWedge,
      advanceToNextTeam,
      awardRoundSolved,
      currentPuzzle,
      pack.freeVowels,
      pack.vowelCost,
      requireSpin,
      revealedLetters,
      showStep,
      teams,
      uniquePuzzleLetters,
      usedLetters,
    ]
  );

  const handleRevealHintLetter = () => {
    if (showStep === 'ROUND_SOLVED' || unrevealedPuzzleLetters.length === 0) return;
    const hintLetter = unrevealedPuzzleLetters[0];
    soundEngine.playLetterHit(1);
    const nextRevealed = [...revealedLetters, hintLetter];
    setRevealedLetters(nextRevealed);
    setUsedLetters((prev) => {
      const next = new Set(prev);
      next.add(hintLetter);
      return next;
    });
    stageRef.current?.celebrateMascot(false);
    stageRef.current?.showCallout(
      `HINT LETTER: "${hintLetter}"!`,
      'Look closely at the board!',
      '#38BDF8',
      '#0F172A'
    );

    if (uniquePuzzleLetters.every((ch) => nextRevealed.includes(ch))) {
      awardRoundSolved(200);
    } else {
      setTeacherPrompt(`Revealed hint letter "${hintLetter}" for the class.`);
    }
  };

  const adjustTeamScore = (teamIdx: number, delta: number) => {
    setTeams((prev) =>
      prev.map((t, i) => (i === teamIdx ? { ...t, score: Math.max(0, t.score + delta) } : t))
    );
  };

  const handleJsonFile = async (file: File) => {
    const text = await file.text();
    const res = parseGamePackJson(text);
    if (res.error || !res.pack) {
      setLoadNotice({ type: 'err', text: res.error ?? 'Invalid JSON file.' });
      return;
    }
    onLoadPack(res.pack);
    setLoadNotice({ type: 'ok', text: `Loaded "${res.pack.title}" (${res.pack.puzzles.length} rounds).` });
    window.setTimeout(() => setLoadNotice(null), 4500);
  };

  const toggleFullscreen = async () => {
    if (!fullscreenContainerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await fullscreenContainerRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be restricted inside some iframes
    }
  };

  // Teacher computer keyboard shortcuts (Space = Spin, A-Z = Letter, ArrowRight = Next Round on solved)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      if (e.code === 'Space') {
        if (showStep === 'READY_TO_SPIN') {
          e.preventDefault();
          handleTriggerSpin();
        }
        return;
      }

      if (/^[a-zA-Z]$/.test(e.key)) {
        const ch = e.key.toUpperCase();
        if (showStep === 'PICK_LETTER' || !requireSpin || VOWELS.has(ch)) {
          handleTeacherPickLetter(ch);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTeacherPickLetter, handleTriggerSpin, requireSpin, showStep]);

  const stageState: StageStatePayload = useMemo(
    () => ({
      packTitle: pack.title,
      theme: liveTheme,
      roundNumber: roundIndex + 1,
      totalRounds: pack.puzzles.length,
      puzzle: currentPuzzle,
      revealedLetters,
      showClue,
      wedges: pack.wedges,
      teams,
      activeTeamIndex,
      canSpin: showStep === 'READY_TO_SPIN',
      roundSolved: showStep === 'ROUND_SOLVED',
      solvedByTeamName,
    }),
    [
      activeTeamIndex,
      currentPuzzle,
      liveTheme,
      pack.puzzles.length,
      pack.title,
      pack.wedges,
      revealedLetters,
      roundIndex,
      showClue,
      showStep,
      solvedByTeamName,
      teams,
    ]
  );

  const consonants = ALPHABET.filter((l) => !VOWELS.has(l));
  const vowels = ALPHABET.filter((l) => VOWELS.has(l));

  return (
    <div
      ref={fullscreenContainerRef}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingJson(true);
      }}
      onDragLeave={() => setIsDraggingJson(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingJson(false);
        const file = e.dataTransfer.files?.[0];
        if (file) void handleJsonFile(file);
      }}
      className={`min-h-[calc(100vh-64px)] bg-slate-950 text-slate-100 flex flex-col ${
        isFullscreen ? 'p-3 justify-between overflow-y-auto' : 'px-4 sm:px-6 py-4'
      }`}
    >
      {/* Hidden JSON File Input */}
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,application/json"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void handleJsonFile(file);
        }}
        className="hidden"
      />

      {/* Compact Play Header Bar (JSON Loader + Live Theme Switcher + Fullscreen) */}
      <div className="mx-auto w-full max-w-[1280px] flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Load .json Pack</span>
          </button>

          <div className="flex items-center gap-2 text-xs text-slate-300 truncate">
            <span className="font-semibold text-white truncate max-w-[220px]">
              {pack.title}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="font-mono tabular-nums text-amber-300">
              Round {roundIndex + 1}/{pack.puzzles.length}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Live Theme Switcher */}
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-900 border border-slate-800">
            {(Object.keys(STAGE_THEMES) as StageThemeId[]).map((tid) => (
              <button
                key={tid}
                type="button"
                onClick={() => setLiveTheme(tid)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  liveTheme === tid
                    ? 'bg-amber-400 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {STAGE_THEMES[tid].name.split(' ')[0]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setHideControls((v) => !v)}
            className="h-8 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{hideControls ? 'Show Controls' : 'TV Only'}</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="h-8 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit TV Fullscreen</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>TV Fullscreen</span>
              </>
            )}
          </button>
        </div>
      </div>

      {isDraggingJson && (
        <div className="mx-auto w-full max-w-[1280px] mb-3 rounded-lg border-2 border-dashed border-amber-400 bg-amber-400/10 py-3 text-center text-sm font-semibold text-amber-300">
          Drop your classroom .json settings file anywhere to load it onto the TV stage!
        </div>
      )}

      {loadNotice && (
        <div
          role="status"
          className={`mx-auto w-full max-w-[1280px] mb-3 rounded-lg px-4 py-2.5 text-xs font-semibold flex items-center gap-2 border ${
            loadNotice.type === 'ok'
              ? 'bg-emerald-950/70 text-emerald-200 border-emerald-700/60'
              : 'bg-rose-950/70 text-rose-200 border-rose-700/60'
          }`}
        >
          {loadNotice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{loadNotice.text}</span>
        </div>
      )}

      {/* THE PHASER.JS ANIMATED TV SHOW STAGE */}
      <div className="mx-auto w-full max-w-[1120px]">
        <PhaserStage
          ref={stageRef}
          stageState={stageState}
          onSpinComplete={handleSpinComplete}
          onWheelHubClick={handleTriggerSpin}
        />
      </div>

      {/* TEACHER COMPUTER CONTROL DOCK */}
      {!hideControls && (
        <section
          aria-label="Teacher Control Console"
          className="mx-auto w-full max-w-[1280px] mt-4 rounded-xl bg-slate-900 border border-slate-800 p-4 space-y-4"
        >
          {/* Row 1: Prompt + Main Action Buttons */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-amber-300 font-semibold">
                <span>Teacher Console</span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="text-slate-400">
                  Answer: <span className="font-mono text-slate-300">{currentPuzzle?.phrase}</span>
                </span>
              </div>
              <p className="text-sm font-medium text-white mt-0.5 truncate">{teacherPrompt}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={showStep === 'SPINNING' || showStep === 'ROUND_SOLVED'}
                onClick={handleTriggerSpin}
                className="h-10 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-display font-bold text-sm flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
              >
                <RotateCw className={`w-4 h-4 ${showStep === 'SPINNING' ? 'animate-spin' : ''}`} />
                <span>Spin Wheel</span>
              </button>

              <button
                type="button"
                disabled={showStep === 'ROUND_SOLVED' || unrevealedPuzzleLetters.length === 0}
                onClick={handleRevealHintLetter}
                className="h-10 px-3.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 disabled:opacity-40 text-sky-200 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Lightbulb className="w-4 h-4" />
                <span>Hint Letter</span>
              </button>

              <button
                type="button"
                onClick={() => setShowClue((v) => !v)}
                className="h-10 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {showClue ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span>{showClue ? 'Hide Clue' : 'Show Clue'}</span>
              </button>

              <button
                type="button"
                disabled={showStep === 'ROUND_SOLVED'}
                onClick={() => awardRoundSolved(500)}
                className="h-10 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-display font-bold text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Trophy className="w-4 h-4" />
                <span>Solved! (+500)</span>
              </button>

              <div className="flex items-center gap-1 ml-1">
                <button
                  type="button"
                  disabled={roundIndex <= 0}
                  onClick={() => loadRound(roundIndex - 1)}
                  aria-label="Previous round"
                  className="h-10 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={roundIndex >= pack.puzzles.length - 1}
                  onClick={() => loadRound(roundIndex + 1)}
                  className="h-10 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-semibold text-xs flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <span>Next Round</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Row 2: Teams Quick Switch & Letter Pad */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Teams Column */}
            <div className="lg:col-span-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">
                  Active Team (click to switch turn)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTeams((prev) => prev.map((t) => ({ ...t, score: 0 })));
                    setTeacherPrompt('All team scores reset to 0.');
                  }}
                  className="text-xs text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Scores</span>
                </button>
              </div>

              <div className="space-y-2">
                {teams.map((team, idx) => {
                  const isActive = idx === activeTeamIndex;
                  return (
                    <div
                      key={team.id}
                      className={`rounded-lg p-2 flex items-center justify-between gap-2 border transition-colors ${
                        isActive
                          ? 'bg-slate-800 border-amber-400'
                          : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTeamIndex(idx);
                          setTeacherPrompt(`Switched turn to ${team.name}.`);
                        }}
                        className="flex-1 flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-sm shrink-0"
                          style={{ backgroundColor: team.color }}
                        />
                        <span className="font-display font-bold text-sm text-white truncate">
                          {team.name}
                        </span>
                        {isActive && (
                          <span className="text-[11px] font-semibold text-amber-300 whitespace-nowrap">
                            · Turn
                          </span>
                        )}
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className="font-mono tabular-nums text-sm font-bold text-emerald-400 mr-1.5">
                          {team.score}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustTeamScore(idx, -100)}
                          aria-label={`Subtract 100 points from ${team.name}`}
                          className="h-7 w-7 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustTeamScore(idx, 100)}
                          aria-label={`Add 100 points to ${team.name}`}
                          className="h-7 w-7 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-1 flex items-center justify-between text-xs text-slate-400">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireSpin}
                    onChange={(e) => setRequireSpin(e.target.checked)}
                    className="accent-amber-400"
                  />
                  <span>Require spin before consonant</span>
                </label>
                <button
                  type="button"
                  onClick={onGoToCreate}
                  className="text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer whitespace-nowrap"
                >
                  Edit Pack
                </button>
              </div>
            </div>

            {/* A-Z Letter Input Pad */}
            <div className="lg:col-span-8 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300">
                  Teacher Letter Pad (click or press A–Z on keyboard)
                </span>
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>
                    {pack.freeVowels
                      ? 'Vowels are Free'
                      : `Vowels cost ${pack.vowelCost} pts`}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-7 sm:grid-cols-11 gap-1.5">
                {consonants.map((letter) => {
                  const isUsed = usedLetters.has(letter);
                  const isHit = revealedLetters.includes(letter);
                  const canClick =
                    !isUsed &&
                    showStep !== 'SPINNING' &&
                    showStep !== 'ROUND_SOLVED' &&
                    (showStep === 'PICK_LETTER' || !requireSpin);

                  return (
                    <button
                      key={letter}
                      type="button"
                      disabled={!canClick}
                      onClick={() => handleTeacherPickLetter(letter)}
                      className={`h-10 rounded-lg font-display font-bold text-base transition-all ${
                        isUsed
                          ? isHit
                            ? 'bg-emerald-950/70 text-emerald-400/70 border border-emerald-700/40 line-through cursor-not-allowed'
                            : 'bg-slate-950 text-slate-600 border border-slate-800 line-through cursor-not-allowed'
                          : canClick
                          ? 'bg-white hover:bg-amber-300 active:scale-95 text-slate-950 cursor-pointer shadow-xs'
                          : 'bg-slate-800/80 text-slate-500 border border-slate-800 cursor-not-allowed'
                      }`}
                    >
                      {letter}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <span className="text-xs font-semibold text-amber-300 whitespace-nowrap mr-1">
                  Vowels:
                </span>
                <div className="grid grid-cols-5 gap-1.5 flex-1 max-w-md">
                  {vowels.map((letter) => {
                    const isUsed = usedLetters.has(letter);
                    const isHit = revealedLetters.includes(letter);
                    const canClick =
                      !isUsed &&
                      showStep !== 'SPINNING' &&
                      showStep !== 'ROUND_SOLVED';

                    return (
                      <button
                        key={letter}
                        type="button"
                        disabled={!canClick}
                        onClick={() => handleTeacherPickLetter(letter)}
                        className={`h-10 rounded-lg font-display font-bold text-base transition-all ${
                          isUsed
                            ? isHit
                              ? 'bg-emerald-950/70 text-emerald-400/70 border border-emerald-700/40 line-through cursor-not-allowed'
                              : 'bg-slate-950 text-slate-600 border border-slate-800 line-through cursor-not-allowed'
                            : canClick
                            ? 'bg-amber-300 hover:bg-amber-200 active:scale-95 text-slate-950 cursor-pointer shadow-xs'
                            : 'bg-slate-800/80 text-slate-500 border border-slate-800 cursor-not-allowed'
                        }`}
                      >
                        {letter}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
