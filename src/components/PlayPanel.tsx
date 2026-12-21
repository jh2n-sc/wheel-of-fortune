import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { VOWELS } from '../data/presets';
import {
  GamePack,
  parseGamePackJson,
  StageThemeId,
  WheelWedgeConfig,
} from '../types/gamePack';
import {
  StageStatePayload,
  StageTeamState,
  StageViewMode,
} from '../phaser/ClassroomWheelScene';
import { PhaserStage, PhaserStageHandle } from './PhaserStage';
import { HostMenuDrawer } from './HostMenuDrawer';
import { soundEngine } from '../utils/sound';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

interface PlayPanelProps {
  pack: GamePack;
  onLoadPack: (pack: GamePack) => void;
  onGoToCreate: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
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
  soundEnabled,
  onToggleSound,
}) => {
  const stageRef = useRef<PhaserStageHandle | null>(null);
  const fullscreenContainerRef = useRef<HTMLDivElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSwingTimerRef = useRef<number | null>(null);
  const loadNoticeTimerRef = useRef<number | null>(null);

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
  const [isHostMenuOpen, setIsHostMenuOpen] = useState(false);
  const [stageViewMode, setStageViewMode] = useState<StageViewMode>('WHEEL_ACTIVE');
  const [isLetterResolving, setIsLetterResolving] = useState(false);
  const [loadNotice, setLoadNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [isDraggingJson, setIsDraggingJson] = useState(false);

  const isSwinging =
    stageViewMode === 'SWINGING_TO_LETTERS' || stageViewMode === 'SWINGING_TO_WHEEL';
  const isInputLocked = showStep === 'SPINNING' || isSwinging || isLetterResolving;

  const clearPendingSwing = useCallback(() => {
    if (pendingSwingTimerRef.current !== null) {
      window.clearTimeout(pendingSwingTimerRef.current);
      pendingSwingTimerRef.current = null;
    }
  }, []);

  const prefersReducedMotion = useCallback(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
    []
  );

  const schedulePendingSwing = useCallback(
    (callback: () => void, delay: number) => {
      clearPendingSwing();
      pendingSwingTimerRef.current = window.setTimeout(() => {
        pendingSwingTimerRef.current = null;
        callback();
      }, delay);
    },
    [clearPendingSwing]
  );

  const resetStageToWheel = useCallback(() => {
    clearPendingSwing();
    setIsLetterResolving(false);
    setStageViewMode('WHEEL_ACTIVE');
    stageRef.current?.swingToWheel(true);
  }, [clearPendingSwing]);

  // Reset match state whenever a new pack object is loaded
  const packSignature = useMemo(
    () =>
      `${pack.title}|${pack.theme}|${pack.puzzles.map((p) => p.phrase).join(',')}|${pack.teams
        .map((t) => t.name)
        .join(',')}`,
    [pack]
  );

  useEffect(() => {
    resetStageToWheel();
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
  }, [packSignature, pack, resetStageToWheel]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(
    () => () => {
      clearPendingSwing();
      if (loadNoticeTimerRef.current !== null) {
        window.clearTimeout(loadNoticeTimerRef.current);
        loadNoticeTimerRef.current = null;
      }
    },
    [clearPendingSwing]
  );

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
      resetStageToWheel();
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
    [
      pack.autoRevealFirstLetter,
      pack.puzzles,
      pack.showClueByDefault,
      resetStageToWheel,
      teams,
    ]
  );

  const advanceToNextTeam = useCallback(() => {
    if (teams.length <= 1) return activeTeamIndex;
    const nextIdx = (activeTeamIndex + 1) % teams.length;
    setActiveTeamIndex(nextIdx);
    return nextIdx;
  }, [activeTeamIndex, teams.length]);

  const handleTriggerSpin = useCallback(() => {
    if (isInputLocked || showStep !== 'READY_TO_SPIN' || stageViewMode !== 'WHEEL_ACTIVE') {
      return;
    }
    clearPendingSwing();
    setShowStep('SPINNING');
    setActiveWedge(null);
    setTeacherPrompt(`${activeTeam?.name ?? 'Team'} is spinning the wheel...`);
    stageRef.current?.triggerSpin();
  }, [
    activeTeam?.name,
    clearPendingSwing,
    isInputLocked,
    showStep,
    stageViewMode,
  ]);

  const handleSpinComplete = useCallback(
    (wedge: WheelWedgeConfig) => {
      clearPendingSwing();
      setActiveWedge(wedge);

      if (wedge.type === 'SKIP_TURN') {
        soundEngine.playWrongGuess();
        stageRef.current?.sympathizeMascot();
        stageRef.current?.showCallout(
          'SKIP TURN!',
          'Next team steps up to the wheel!',
          '#E2E8F0',
          '#0F172A'
        );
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
        stageRef.current?.showCallout(
          'OOPS! HALF POINTS!',
          'Keep cheering — next team spins!',
          '#334155',
          '#FFFFFF'
        );
        const nextIdx = advanceToNextTeam();
        setShowStep('READY_TO_SPIN');
        setTeacherPrompt(
          `Oops! ${activeTeam?.name} kept half their points. ${teams[nextIdx]?.name} is up!`
        );
        return;
      }

      if (wedge.type === 'BANKRUPT') {
        soundEngine.playOopsOrBankrupt();
        stageRef.current?.sympathizeMascot();
        setTeams((prev) =>
          prev.map((t, i) => (i === activeTeamIndex ? { ...t, score: 0 } : t))
        );
        stageRef.current?.showCallout(
          'BANKRUPT!',
          'Score resets — next team spins!',
          '#0F172A',
          '#F8FAFC'
        );
        const nextIdx = advanceToNextTeam();
        setShowStep('READY_TO_SPIN');
        setTeacherPrompt(`Bankrupt! ${teams[nextIdx]?.name} is up next.`);
        return;
      }

      soundEngine.playBonusSparkle();
      if (wedge.type === 'FREE_LETTER') {
        stageRef.current?.celebrateMascot(false);
        stageRef.current?.showCallout(
          'FREE LETTER!',
          'Pick any letter — safe even on a miss!',
          '#10B981',
          '#FFFFFF'
        );
        setTeacherPrompt(`Free Letter! Let ${activeTeam?.name} guess any letter safely.`);
      } else if (wedge.type === 'DOUBLE_POINTS') {
        stageRef.current?.celebrateMascot(false);
        stageRef.current?.showCallout(
          'STAR x2 BONUS!',
          `${wedge.value * 2} points per matching letter!`,
          '#FACC15',
          '#0F172A'
        );
        setTeacherPrompt(`Star x2! Click or type the letter ${activeTeam?.name} shouts out.`);
      } else {
        stageRef.current?.showCallout(
          `${wedge.value} POINTS!`,
          `${activeTeam?.name ?? 'Team'}, shout out a letter!`,
          wedge.color,
          wedge.textColor
        );
        setTeacherPrompt(
          `Landed on ${wedge.value}! Click or type the letter ${activeTeam?.name} calls out.`
        );
      }

      setShowStep('PICK_LETTER');
      setIsLetterResolving(true);
      schedulePendingSwing(
        () => {
          setIsLetterResolving(false);
          stageRef.current?.swingToLetters();
        },
        prefersReducedMotion() ? 80 : 300
      );
    },
    [
      activeTeam?.name,
      activeTeamIndex,
      advanceToNextTeam,
      clearPendingSwing,
      prefersReducedMotion,
      schedulePendingSwing,
      teams,
    ]
  );

  const awardRoundSolved = useCallback(
    (bonusPoints = 500) => {
      if (!currentPuzzle || showStep === 'ROUND_SOLVED') return;
      clearPendingSwing();
      setIsLetterResolving(false);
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
    [
      activeTeam?.name,
      activeTeamIndex,
      clearPendingSwing,
      currentPuzzle,
      showStep,
      uniquePuzzleLetters,
    ]
  );

  const handleTeacherPickLetter = useCallback(
    (rawLetter: string) => {
      if (!currentPuzzle || isInputLocked || showStep === 'ROUND_SOLVED') return;
      const letter = rawLetter.toUpperCase();
      if (!/^[A-Z]$/.test(letter) || usedLetters.has(letter)) return;

      const isVowel = VOWELS.has(letter);
      if (!isVowel && requireSpin && showStep !== 'PICK_LETTER') {
        setTeacherPrompt('Spin the wheel before picking a consonant!');
        stageRef.current?.showCallout(
          'SPIN FIRST!',
          'Spin the wheel before picking a consonant!',
          '#F59E0B',
          '#0F172A'
        );
        return;
      }

      // Deduct vowel cost if classic vowel pricing is enabled and not Free Letter
      let vowelDeduction = 0;
      if (isVowel && !pack.freeVowels && activeWedge?.type !== 'FREE_LETTER') {
        if ((activeTeam?.score ?? 0) < pack.vowelCost) {
          setTeacherPrompt(
            `${activeTeam?.name} needs ${pack.vowelCost} points to buy a vowel.`
          );
          stageRef.current?.showCallout(
            'NEED MORE POINTS!',
            `Vowels cost ${pack.vowelCost} pts!`,
            '#F97316',
            '#FFFFFF'
          );
          return;
        }
        vowelDeduction = pack.vowelCost;
      }

      clearPendingSwing();
      const finishResolution = () => {
        setShowStep('READY_TO_SPIN');
        setActiveWedge(null);
        if (stageViewMode === 'LETTERS_ACTIVE') {
          setIsLetterResolving(true);
          schedulePendingSwing(
            () => {
              setIsLetterResolving(false);
              stageRef.current?.swingToWheel();
            },
            prefersReducedMotion() ? 120 : 520
          );
        }
      };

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

        setTeacherPrompt(
          `Found ${occurrences} "${letter}"! ${activeTeam?.name} goes again — Spin, guess a vowel, or Solve!`
        );
        finishResolution();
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
          setTeacherPrompt(`No "${letter}", but Free Letter keeps ${activeTeam?.name}'s turn!`);
          finishResolution();
        } else {
          const nextIdx = advanceToNextTeam();
          stageRef.current?.showCallout(
            `NO "${letter}"!`,
            `Good try! Now it's ${teams[nextIdx]?.name ?? 'next team'}'s turn!`,
            '#F97316',
            '#FFFFFF'
          );
          setTeacherPrompt(
            `No "${letter}" on the board. Turn passes to ${teams[nextIdx]?.name ?? 'next team'}.`
          );
          finishResolution();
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
      clearPendingSwing,
      currentPuzzle,
      isInputLocked,
      pack.freeVowels,
      pack.vowelCost,
      prefersReducedMotion,
      requireSpin,
      revealedLetters,
      schedulePendingSwing,
      showStep,
      stageViewMode,
      teams,
      uniquePuzzleLetters,
      usedLetters,
    ]
  );

  const handleStageViewModeChange = useCallback(
    (mode: StageViewMode) => {
      clearPendingSwing();
      setStageViewMode(mode);
    },
    [clearPendingSwing]
  );

  const handleToggleStageView = useCallback(() => {
    if (isInputLocked || showStep === 'ROUND_SOLVED') return;
    clearPendingSwing();
    if (stageViewMode === 'WHEEL_ACTIVE') {
      stageRef.current?.swingToLetters();
    } else if (stageViewMode === 'LETTERS_ACTIVE') {
      stageRef.current?.swingToWheel();
    }
  }, [clearPendingSwing, isInputLocked, showStep, stageViewMode]);

  const handleTeamPodiumClick = useCallback(
    (teamIdx: number) => {
      if (showStep === 'SPINNING') return;
      setActiveTeamIndex(teamIdx);
      setTeacherPrompt(`Switched turn to ${teams[teamIdx]?.name ?? 'Team'}.`);
    },
    [showStep, teams]
  );

  const handleNextRoundClick = useCallback(() => {
    if (roundIndex < pack.puzzles.length - 1) {
      loadRound(roundIndex + 1);
      return;
    }
    setTeams((prev) => prev.map((team) => ({ ...team, score: 0 })));
    loadRound(0, 0);
  }, [loadRound, pack.puzzles.length, roundIndex]);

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

  const showLoadNotice = useCallback((type: 'ok' | 'err', text: string) => {
    if (loadNoticeTimerRef.current !== null) {
      window.clearTimeout(loadNoticeTimerRef.current);
    }
    setLoadNotice({ type, text });
    loadNoticeTimerRef.current = window.setTimeout(() => {
      loadNoticeTimerRef.current = null;
      setLoadNotice(null);
    }, 4500);
  }, []);

  const handleJsonFile = async (file: File) => {
    try {
      const text = await file.text();
      const res = parseGamePackJson(text);
      if (res.error || !res.pack) {
        showLoadNotice('err', res.error ?? 'Invalid JSON file.');
        return;
      }
      onLoadPack(res.pack);
      showLoadNotice(
        'ok',
        `Loaded "${res.pack.title}" (${res.pack.puzzles.length} rounds).`
      );
    } catch {
      showLoadNotice(
        'err',
        'Could not read that file. Please select a valid .json settings file.'
      );
    }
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

  // Teacher computer keyboard shortcuts (Space = Spin, A-Z = Letter, Tab = Swing, M/Esc = Menu)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (
        (e.code === 'KeyM' || e.key === 'm' || e.key === 'M') &&
        (isHostMenuOpen || stageViewMode !== 'LETTERS_ACTIVE')
      ) {
        e.preventDefault();
        setIsHostMenuOpen((open) => !open);
        return;
      }

      if (e.key === 'Escape') {
        if (isHostMenuOpen) {
          e.preventDefault();
          setIsHostMenuOpen(false);
        } else if (!document.fullscreenElement) {
          e.preventDefault();
          setIsHostMenuOpen(true);
        }
        return;
      }

      if (isHostMenuOpen) return;

      if (e.key === 'Tab') {
        e.preventDefault();
        handleToggleStageView();
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (
          showStep === 'READY_TO_SPIN' &&
          stageViewMode === 'WHEEL_ACTIVE' &&
          !isInputLocked
        ) {
          handleTriggerSpin();
        }
        return;
      }

      if (/^[a-zA-Z]$/.test(e.key) && !isInputLocked && showStep !== 'ROUND_SOLVED') {
        const ch = e.key.toUpperCase();
        if (stageViewMode === 'LETTERS_ACTIVE') {
          handleTeacherPickLetter(ch);
        } else if (
          stageViewMode === 'WHEEL_ACTIVE' &&
          (!requireSpin || VOWELS.has(ch))
        ) {
          handleTeacherPickLetter(ch);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleTeacherPickLetter,
    handleToggleStageView,
    handleTriggerSpin,
    isHostMenuOpen,
    isInputLocked,
    requireSpin,
    showStep,
    stageViewMode,
  ]);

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
      canSpin:
        showStep === 'READY_TO_SPIN' &&
        stageViewMode === 'WHEEL_ACTIVE' &&
        !isLetterResolving,
      roundSolved: showStep === 'ROUND_SOLVED',
      solvedByTeamName,
      usedLetters: Array.from(usedLetters),
      freeVowels: pack.freeVowels,
      vowelCost: pack.vowelCost,
      requireSpin,
      canPickConsonant:
        !isInputLocked &&
        showStep !== 'ROUND_SOLVED' &&
        (showStep === 'PICK_LETTER' || !requireSpin),
      canPickVowel:
        !isInputLocked &&
        showStep !== 'ROUND_SOLVED' &&
        (pack.freeVowels ||
          activeWedge?.type === 'FREE_LETTER' ||
          (activeTeam?.score ?? 0) >= pack.vowelCost),
      canToggleStageView: !isInputLocked && showStep !== 'ROUND_SOLVED',
    }),
    [
      activeTeam?.score,
      activeTeamIndex,
      activeWedge?.type,
      currentPuzzle,
      isInputLocked,
      isLetterResolving,
      liveTheme,
      pack.freeVowels,
      pack.puzzles.length,
      pack.title,
      pack.vowelCost,
      pack.wedges,
      requireSpin,
      revealedLetters,
      roundIndex,
      showClue,
      showStep,
      solvedByTeamName,
      stageViewMode,
      teams,
      usedLetters,
    ]
  );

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
      className="relative w-screen h-screen overflow-hidden bg-slate-950 text-slate-100 select-none"
    >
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

      <div className="absolute inset-0">
        <PhaserStage
          ref={stageRef}
          stageState={stageState}
          onSpinComplete={handleSpinComplete}
          onWheelHubClick={handleTriggerSpin}
          onLetterClick={handleTeacherPickLetter}
          onTeamPodiumClick={handleTeamPodiumClick}
          onNextRoundClick={handleNextRoundClick}
          onToggleStageViewClick={handleToggleStageView}
          onStageViewModeChange={handleStageViewModeChange}
        />
      </div>

      <HostMenuDrawer
        isOpen={isHostMenuOpen}
        onToggleOpen={() => setIsHostMenuOpen((open) => !open)}
        onClose={() => setIsHostMenuOpen(false)}
        packTitle={pack.title}
        roundIndex={roundIndex}
        totalRounds={pack.puzzles.length}
        currentPuzzle={currentPuzzle}
        teacherPrompt={teacherPrompt}
        liveTheme={liveTheme}
        onSelectTheme={setLiveTheme}
        showClue={showClue}
        onToggleClue={() => setShowClue((visible) => !visible)}
        roundSolved={showStep === 'ROUND_SOLVED'}
        isSpinning={isInputLocked}
        remainingHintCount={unrevealedPuzzleLetters.length}
        onPreviousRound={() => loadRound(roundIndex - 1)}
        onNextRound={() => loadRound(roundIndex + 1)}
        onAwardSolve={() => awardRoundSolved(500)}
        onRevealHintLetter={handleRevealHintLetter}
        isLettersView={stageViewMode === 'LETTERS_ACTIVE'}
        onToggleStageView={handleToggleStageView}
        teams={teams}
        activeTeamIndex={activeTeamIndex}
        onSelectTeam={handleTeamPodiumClick}
        onAdjustTeamScore={adjustTeamScore}
        onResetScores={() => {
          setTeams((prev) => prev.map((team) => ({ ...team, score: 0 })));
          setTeacherPrompt('All team scores reset to 0.');
        }}
        requireSpin={requireSpin}
        onToggleRequireSpin={() => setRequireSpin((required) => !required)}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        onOpenJsonPicker={() => jsonInputRef.current?.click()}
        onBackToCreate={onGoToCreate}
      />

      {isDraggingJson && (
        <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-6 backdrop-blur-[2px]">
          <div className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-400/10 px-8 py-6 text-center text-sm font-semibold text-amber-200 shadow-2xl">
            Drop your classroom .json settings file to load it onto the TV stage!
          </div>
        </div>
      )}

      {loadNotice !== null && (
        <div
          role="status"
          className={`absolute bottom-4 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-2xl ${
            loadNotice.type === 'ok'
              ? 'border-emerald-700/60 bg-emerald-950/90 text-emerald-200'
              : 'border-rose-700/60 bg-rose-950/90 text-rose-200'
          }`}
        >
          {loadNotice.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          )}
          <span>{loadNotice.text}</span>
        </div>
      )}
    </div>
  );
};
