import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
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
import {
  HostMenuOverlayCallbacks,
  HostMenuOverlayState,
} from '../phaser/HostMenuOverlay';
import { PhaserStage, PhaserStageHandle } from './PhaserStage';
import { HostConsoleStage } from './HostConsoleStage';
import { MobileHostRemote } from './MobileHostRemote';
import type {
  HostConsoleCallbacks,
  HostConsoleStageHandle,
  HostConsoleState,
} from './HostConsoleStage';
import { soundEngine } from '../utils/sound';
import { extractUniqueLetters } from '../utils/boardLayout';
import {
  clampVowelCost,
  computeControlPermissions,
  resolveSpinWedge,
} from '../utils/showSessionRules';
import type { ControlPermissions } from '../utils/showSessionRules';
import { isEditableEventTarget } from '../phaser/uiKit';
import {
  buildHostRemoteUrl,
  buildTvScreenUrl,
  createCommandId,
  createPresenterSyncBridge,
  getOrCreateTvRoomCode,
  isAndroidExternalDisplayConnected,
  isAndroidNativeBridgePresent,
  normalizeRoomCode,
  subscribeAndroidDisplayChanges,
} from '../utils/presenterSync';
import type {
  PresenterEffect,
  PresenterSyncBridge,
  PresenterSyncMessage,
  PresenterSyncStatus,
  PresenterViewMode,
  SyncedGameSnapshot,
} from '../utils/presenterSync';

interface PlayPanelProps {
  pack: GamePack;
  onLoadPack: (pack: GamePack) => void;
  onGoToCreate: () => void;
  onGoToTutorial?: () => void;
  onBackToMenu?: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  initialPresenterMode?: 'single' | 'tv' | 'host';
  initialRoomCode?: string | null;
  launchTarget?: 'here' | 'external';
}

type ShowStep = 'READY_TO_SPIN' | 'SPINNING' | 'PICK_LETTER' | 'ROUND_SOLVED';

function getInitialRevealed(phrase: string, autoRevealFirst: boolean): string[] {
  if (!autoRevealFirst) return [];
  const firstLetter = phrase.toUpperCase().match(/[A-Z]/)?.[0];
  return firstLetter ? [firstLetter] : [];
}

function computePackSignature(pack: GamePack): string {
  return `${pack.title}|${pack.theme}|${pack.puzzles.map((p) => p.phrase).join(',')}|${pack.teams
    .map((t) => t.name)
    .join(',')}`;
}

// Android native dual-screen: when the Capacitor bridge reports an external
// display already attached on mount, boot straight into host mode with the
// mobile remote instead of the single-screen stage.
function shouldBootAndroidDualScreen(initialMode: 'single' | 'tv' | 'host'): boolean {
  return (
    initialMode !== 'tv' &&
    isAndroidNativeBridgePresent() &&
    isAndroidExternalDisplayConnected()
  );
}

// Display-aware launch from Load Settings / Main Menu: the teacher explicitly
// picks where the game runs, so an explicit target outranks the automatic
// Android external-display detection.
//   'here'     -> single-screen Phaser stage on this device, even when an
//                 external display is attached (and it stays there).
//   'external' -> Teacher Remote on the phone driving the big screen.
//   undefined  -> legacy auto-detection (direct mount / URL views).
function resolveBootPresenterMode(
  initialMode: 'single' | 'tv' | 'host',
  launchTarget: 'here' | 'external' | undefined
): PresenterViewMode {
  if (initialMode === 'tv') return 'tv';
  if (launchTarget === 'external') return 'host';
  if (launchTarget === 'here') return 'single';
  return shouldBootAndroidDualScreen(initialMode) ? 'host' : initialMode;
}

// True whenever the panel boots as a phone-side controller of a big screen.
function bootsIntoExternalDisplay(
  initialMode: 'single' | 'tv' | 'host',
  launchTarget: 'here' | 'external' | undefined
): boolean {
  if (launchTarget === 'external') return true;
  if (launchTarget === 'here') return false;
  return shouldBootAndroidDualScreen(initialMode);
}

export const PlayPanel: React.FC<PlayPanelProps> = ({
  pack,
  onLoadPack,
  onGoToCreate,
  onGoToTutorial,
  onBackToMenu,
  soundEnabled,
  onToggleSound,
  initialPresenterMode = 'single',
  initialRoomCode = null,
  launchTarget,
}) => {
  const stageRef = useRef<PhaserStageHandle | null>(null);
  const consoleRef = useRef<HostConsoleStageHandle | null>(null);
  const fullscreenContainerRef = useRef<HTMLDivElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const tvLinkRef = useRef<HTMLAnchorElement | null>(null);
  const pendingSwingTimerRef = useRef<number | null>(null);
  const loadNoticeTimerRef = useRef<number | null>(null);
  const [initialBootMode] = useState<PresenterViewMode>(() =>
    resolveBootPresenterMode(initialPresenterMode, launchTarget)
  );
  const [bootsDualScreen] = useState<boolean>(() =>
    bootsIntoExternalDisplay(initialPresenterMode, launchTarget)
  );
  const preSplitModeRef = useRef<'single' | 'host'>(
    initialBootMode === 'host' ? 'host' : 'single'
  );
  const syncBridgeRef = useRef<PresenterSyncBridge | null>(null);
  const revisionRef = useRef(0);
  const lastTvSeenRef = useRef(0);
  const lastHostSeenRef = useRef(0);
  const pendingRemoteSpinIdRef = useRef<string | null>(null);
  const soloSpinTimerRef = useRef<number | null>(null);
  const remoteSpinTimeoutRef = useRef<number | null>(null);
  const handleSpinCompleteRef = useRef<(wedge: WheelWedgeConfig) => void>(() => {});
  const syncMessageHandlerRef = useRef<(msg: PresenterSyncMessage) => void>(() => {});
  const broadcastSnapshotRef = useRef<() => void>(() => {});

  const [presenterMode, setPresenterMode] = useState<PresenterViewMode>(initialBootMode);
  const [roomCode, setRoomCode] = useState<string | null>(() =>
    initialPresenterMode === 'tv' ? getOrCreateTvRoomCode() : normalizeRoomCode(initialRoomCode)
  );
  const [syncStatus, setSyncStatus] = useState<PresenterSyncStatus>('idle');
  const [hostConnected, setHostConnected] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (bootsDualScreen) return true;
    const isExplicitRemote = new URLSearchParams(window.location.search).get('view') === 'remote';
    if (isExplicitRemote) return true;
    return Boolean(
      window.matchMedia?.('(max-width: 900px), (pointer: coarse) and (max-width: 1100px)').matches
    );
  });
  const [preferDesktopConsole, setPreferDesktopConsole] = useState(false);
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
  const [roundRevealOnly, setRoundRevealOnly] = useState(false);
  const [teacherPrompt, setTeacherPrompt] = useState<string>(
    'Press Spin Wheel (or Space) to start the round!'
  );
  const [liveTheme, setLiveTheme] = useState<StageThemeId>(pack.theme);
  const [requireSpin, setRequireSpin] = useState<boolean>(true);
  const [liveFreeVowels, setLiveFreeVowels] = useState<boolean>(pack.freeVowels);
  const [liveVowelCost, setLiveVowelCost] = useState<number>(
    !pack.freeVowels && pack.vowelCost <= 0 ? 150 : pack.vowelCost
  );
  // Free vowels cost nothing; otherwise the pack price clamped to the range
  // the settings screen offers (showSessionRules owns the math).
  const effectiveVowelCost = liveFreeVowels
    ? 0
    : clampVowelCost(liveVowelCost > 0 ? liveVowelCost : 150);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isHostMenuOpen, setIsHostMenuOpen] = useState(false);
  const [stageViewMode, setStageViewMode] = useState<StageViewMode>('WHEEL_ACTIVE');
  const [isLetterResolving, setIsLetterResolving] = useState(false);
  const [tvConnected, setTvConnected] = useState<boolean>(bootsDualScreen);
  const [remoteSoundEnabled, setRemoteSoundEnabled] = useState(soundEnabled);
  const [loadNotice, setLoadNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [isDraggingJson, setIsDraggingJson] = useState(false);

  // Refs mirroring the latest render values so async callbacks (sync bridge
  // messages, spin timers) never read stale state. They are synced after
  // commit, never mutated while rendering: a replayed or discarded render must
  // not publish values React has not committed yet.
  const presenterModeRef = useRef(presenterMode);
  const stageViewModeRef = useRef(stageViewMode);
  const packRef = useRef(pack);
  const showStepRef = useRef<ShowStep>(showStep);

  useEffect(() => {
    presenterModeRef.current = presenterMode;
    stageViewModeRef.current = stageViewMode;
    packRef.current = pack;
  }, [pack, presenterMode, stageViewMode]);

  // `showStep` gates TV_SPIN_RESULT delivery, and a bounce from the TV can
  // arrive in the same task as the state change that opened the spin, so it
  // lands in the commit phase instead of the passive one.
  useLayoutEffect(() => {
    showStepRef.current = showStep;
  }, [showStep]);

  const isSwinging =
    stageViewMode === 'SWINGING_TO_LETTERS' || stageViewMode === 'SWINGING_TO_WHEEL';
  const isInputLocked = showStep === 'SPINNING' || isSwinging || isLetterResolving;

  // Audio ownership (zero echo in dual-screen / split-screen): the TV tab
  // follows the Host's sound toggle, and the Host laptop only makes sound
  // when no TV tab is connected.
  const effectiveSoundEnabled = presenterMode === 'tv' ? remoteSoundEnabled : soundEnabled;
  const localAudioActive =
    presenterMode === 'tv' ||
    presenterMode === 'single' ||
    presenterMode === 'split' ||
    (presenterMode === 'host' && !tvConnected);

  useEffect(() => {
    soundEngine.setEnabled(effectiveSoundEnabled && localAudioActive);
  }, [effectiveSoundEnabled, localAudioActive]);

  const clearPendingSwingTimer = useCallback(() => {
    if (pendingSwingTimerRef.current !== null) {
      window.clearTimeout(pendingSwingTimerRef.current);
      pendingSwingTimerRef.current = null;
    }
  }, []);

  // Cancelling a swing also releases the letter-resolution lock. The stage
  // reports its own view-mode transitions mid-swing, and those reports cancel
  // the queued callback — leaving `isLetterResolving` behind would strand
  // `isInputLocked` on forever and freeze the whole console.
  const clearPendingSwing = useCallback(() => {
    clearPendingSwingTimer();
    setIsLetterResolving(false);
  }, [clearPendingSwingTimer]);

  const prefersReducedMotion = useCallback(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
    []
  );

  const schedulePendingSwing = useCallback(
    (callback: () => void, delay: number) => {
      // Only the timer is dropped here: the caller has already set its own
      // lock and owns releasing it from the queued callback.
      clearPendingSwingTimer();
      pendingSwingTimerRef.current = window.setTimeout(() => {
        pendingSwingTimerRef.current = null;
        callback();
      }, delay);
    },
    [clearPendingSwingTimer]
  );

  const resetStageToWheel = useCallback(() => {
    clearPendingSwing();
    setIsLetterResolving(false);
    setStageViewMode('WHEEL_ACTIVE');
    stageRef.current?.swingToWheel(true);
  }, [clearPendingSwing]);

  // Reset match state whenever a new pack object is loaded
  const packSignature = useMemo(() => computePackSignature(pack), [pack]);

  // Posts a live effect command to the TV (never from the TV itself).
  const emitEffect = (effect: PresenterEffect) => {
    if (presenterModeRef.current === 'tv') return;
    const bridge = syncBridgeRef.current;
    if (!bridge) return;
    bridge.post({
      type: 'CMD_EFFECT',
      senderId: bridge.senderId,
      commandId: createCommandId(),
      effect,
    });
  };

  // Posts the full authoritative snapshot so late-joining / reloading TV tabs
  // catch up immediately.
  const broadcastSnapshot = () => {
    if (presenterModeRef.current === 'tv') return;
    const bridge = syncBridgeRef.current;
    if (!bridge) return;
    revisionRef.current += 1;
    const snapshot: SyncedGameSnapshot = {
      pack,
      liveTheme,
      roundIndex,
      teams,
      activeTeamIndex,
      usedLetters: Array.from(usedLetters),
      revealedLetters,
      activeWedge,
      showStep,
      roundSolved: showStep === 'ROUND_SOLVED',
      roundRevealOnly,
      solvedByTeamName,
      showClue,
      requireSpin,
      freeVowels: liveFreeVowels,
      vowelCost: effectiveVowelCost,
      stageViewMode,
      isSpinning: showStep === 'SPINNING',
      soundEnabled,
      teacherPrompt,
      revision: revisionRef.current,
      timestamp: Date.now(),
    };
    bridge.post({ type: 'SYNC_STATE', senderId: bridge.senderId, snapshot });
  };

  useEffect(() => {
    // The TV never resets from its local pack prop: remote snapshots own that
    // state, so applying a remote pack snapshot cannot wipe synced progress.
    if (presenterModeRef.current === 'tv') return;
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
    setRoundRevealOnly(false);
    setLiveTheme(pack.theme);
    setLiveFreeVowels(pack.freeVowels);
    setLiveVowelCost(!pack.freeVowels && pack.vowelCost <= 0 ? 150 : pack.vowelCost);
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
      if (soloSpinTimerRef.current !== null) {
        window.clearTimeout(soloSpinTimerRef.current);
        soloSpinTimerRef.current = null;
      }
      if (remoteSpinTimeoutRef.current !== null) {
        window.clearTimeout(remoteSpinTimeoutRef.current);
        remoteSpinTimeoutRef.current = null;
      }
    },
    [clearPendingSwing]
  );

  const currentPuzzle = pack.puzzles[roundIndex] ?? pack.puzzles[0];
  const activeTeam = teams[activeTeamIndex] ?? teams[0];

  // Board layout owns which letters a phrase needs, so accented classroom
  // phrases keep their letters instead of folding to ASCII here.
  const uniquePuzzleLetters = useMemo(
    () => extractUniqueLetters(currentPuzzle?.phrase ?? ''),
    [currentPuzzle]
  );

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
      setRoundRevealOnly(false);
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

  const handleSpinComplete = useCallback(
    (wedge: WheelWedgeConfig) => {
      // The TV never mutates authoritative rules locally.
      if (presenterModeRef.current === 'tv') return;
      clearPendingSwing();
      setActiveWedge(wedge);

      // showSessionRules owns the wedge ladder: how many points the active
      // team keeps, whether the turn passes, and where the show lands next.
      const resolution = resolveSpinWedge(wedge, activeTeam?.score ?? 0);
      // Re-runs the same rule against the freshest score, so a deduction is
      // never applied twice from a stale render value.
      const applyWedgeScore = () => {
        setTeams((prev) =>
          prev.map((team, index) =>
            index === activeTeamIndex
              ? { ...team, score: resolveSpinWedge(wedge, team.score).nextScore }
              : team
          )
        );
      };

      if (resolution.outcomeKind === 'SKIP_TURN') {
        soundEngine.playWrongGuess();
        stageRef.current?.sympathizeMascot();
        stageRef.current?.showCallout(
          'SKIP TURN!',
          'Next team steps up to the wheel!',
          '#E2E8F0',
          '#0F172A'
        );
        emitEffect({ kind: 'SYMPATHIZE_MASCOT' });
        emitEffect({
          kind: 'CALLOUT',
          headline: 'SKIP TURN!',
          subline: 'Next team steps up to the wheel!',
          bgHex: '#E2E8F0',
          textHex: '#0F172A',
        });
        const nextIdx = resolution.advanceTurn ? advanceToNextTeam() : activeTeamIndex;
        setShowStep(resolution.nextStep);
        setTeacherPrompt(`Skip Turn! Now it's ${teams[nextIdx]?.name ?? 'next team'}'s turn.`);
        return;
      }

      if (resolution.outcomeKind === 'OOPS_HALF') {
        soundEngine.playOopsOrBankrupt();
        stageRef.current?.sympathizeMascot();
        applyWedgeScore();
        stageRef.current?.showCallout(
          'OOPS! HALF POINTS!',
          'Keep cheering — next team spins!',
          '#334155',
          '#FFFFFF'
        );
        emitEffect({ kind: 'SYMPATHIZE_MASCOT' });
        emitEffect({
          kind: 'CALLOUT',
          headline: 'OOPS! HALF POINTS!',
          subline: 'Keep cheering — next team spins!',
          bgHex: '#334155',
          textHex: '#FFFFFF',
        });
        const nextIdx = resolution.advanceTurn ? advanceToNextTeam() : activeTeamIndex;
        setShowStep(resolution.nextStep);
        setTeacherPrompt(
          `Oops! ${activeTeam?.name} kept half their points. ${teams[nextIdx]?.name} is up!`
        );
        return;
      }

      if (resolution.outcomeKind === 'BANKRUPT') {
        soundEngine.playOopsOrBankrupt();
        stageRef.current?.sympathizeMascot();
        applyWedgeScore();
        stageRef.current?.showCallout(
          'BANKRUPT!',
          'Score resets — next team spins!',
          '#0F172A',
          '#F8FAFC'
        );
        emitEffect({ kind: 'SYMPATHIZE_MASCOT' });
        emitEffect({
          kind: 'CALLOUT',
          headline: 'BANKRUPT!',
          subline: 'Score resets — next team spins!',
          bgHex: '#0F172A',
          textHex: '#F8FAFC',
        });
        const nextIdx = resolution.advanceTurn ? advanceToNextTeam() : activeTeamIndex;
        setShowStep(resolution.nextStep);
        setTeacherPrompt(`Bankrupt! ${teams[nextIdx]?.name} is up next.`);
        return;
      }

      // POINTS / FREE_LETTER / DOUBLE_POINTS only open the board for a pick.
      soundEngine.playBonusSparkle();
      if (wedge.type === 'FREE_LETTER') {
        stageRef.current?.celebrateMascot(false);
        stageRef.current?.showCallout(
          'FREE LETTER!',
          'Pick any letter — safe even on a miss!',
          '#10B981',
          '#FFFFFF'
        );
        emitEffect({ kind: 'CELEBRATE_MASCOT', big: false });
        emitEffect({
          kind: 'CALLOUT',
          headline: 'FREE LETTER!',
          subline: 'Pick any letter — safe even on a miss!',
          bgHex: '#10B981',
          textHex: '#FFFFFF',
        });
        setTeacherPrompt(`Free Letter! Let ${activeTeam?.name} guess any letter safely.`);
      } else if (wedge.type === 'DOUBLE_POINTS') {
        stageRef.current?.celebrateMascot(false);
        stageRef.current?.showCallout(
          'STAR x2 BONUS!',
          `${wedge.value * 2} points per matching letter!`,
          '#FACC15',
          '#0F172A'
        );
        emitEffect({ kind: 'CELEBRATE_MASCOT', big: false });
        emitEffect({
          kind: 'CALLOUT',
          headline: 'STAR x2 BONUS!',
          subline: `${wedge.value * 2} points per matching letter!`,
          bgHex: '#FACC15',
          textHex: '#0F172A',
        });
        setTeacherPrompt(`Star x2! Click or type the letter ${activeTeam?.name} shouts out.`);
      } else {
        stageRef.current?.showCallout(
          `${wedge.value} POINTS!`,
          `${activeTeam?.name ?? 'Team'}, shout out a letter!`,
          wedge.color,
          wedge.textColor
        );
        emitEffect({
          kind: 'CALLOUT',
          headline: `${wedge.value} POINTS!`,
          subline: `${activeTeam?.name ?? 'Team'}, shout out a letter!`,
          bgHex: wedge.color,
          textHex: wedge.textColor,
        });
        setTeacherPrompt(
          `Landed on ${wedge.value}! Click or type the letter ${activeTeam?.name} calls out.`
        );
      }

      setShowStep(resolution.nextStep);
      setIsLetterResolving(true);
      schedulePendingSwing(
        () => {
          setIsLetterResolving(false);
          if (stageRef.current) {
            stageRef.current.swingToLetters();
          } else {
            // Host-only console (no local stage): keep the authoritative
            // view state so the console's Swing button / canSpin stay accurate.
            setStageViewMode('LETTERS_ACTIVE');
          }
          emitEffect({ kind: 'SWING', target: 'LETTERS' });
        },
        prefersReducedMotion() ? 80 : 300
      );
    },
    [
      activeTeam?.name,
      activeTeam?.score,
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

      setRoundRevealOnly(false);
      setSolvedByTeamName(activeTeam?.name ?? 'Everyone');
      setShowStep('ROUND_SOLVED');
      setTeacherPrompt(
        `${activeTeam?.name ?? 'Team'} solved "${currentPuzzle.phrase}" (+${bonusPoints} bonus)! Click Next Round when ready.`
      );
      emitEffect({ kind: 'CORRECT_SOLVE', teamIndex: activeTeamIndex, bonus: bonusPoints });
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

  const handleIncorrectGuess = useCallback(
    (penalty = 200) => {
      if (
        !currentPuzzle ||
        showStep === 'ROUND_SOLVED' ||
        showStep === 'SPINNING' ||
        isInputLocked
      ) {
        return;
      }

      const prevTeamIdx = activeTeamIndex;
      const nextIdx =
        teams.length > 1 ? (activeTeamIndex + 1) % teams.length : activeTeamIndex;
      const nextTeamName = teams[nextIdx]?.name ?? 'Next Team';
      const headline = `NOT QUITE! -${penalty} PTS`;
      const subline = `Turn passes to ${nextTeamName}!`;

      // Deduct the penalty (floored at 0) WITHOUT revealing any puzzle letters.
      setTeams((prev) =>
        prev.map((t, i) =>
          i === prevTeamIdx ? { ...t, score: Math.max(0, t.score - penalty) } : t
        )
      );

      clearPendingSwing();
      setActiveWedge(null);
      setShowStep('READY_TO_SPIN');
      setActiveTeamIndex(nextIdx);
      setIsHostMenuOpen(false);
      setTeacherPrompt(`Not quite! -${penalty} pts. Turn passes to ${nextTeamName}!`);
      soundEngine.playWrongGuess();
      stageRef.current?.triggerSympathizeAndDeduct(prevTeamIdx, penalty, headline, subline);
      emitEffect({
        kind: 'WRONG_SOLVE',
        teamIndex: prevTeamIdx,
        penalty,
        nextTeamName,
        headline,
        subline,
      });

      if (stageViewMode === 'LETTERS_ACTIVE') {
        setIsLetterResolving(true);
        schedulePendingSwing(
          () => {
            setIsLetterResolving(false);
            if (stageRef.current) {
              stageRef.current.swingToWheel();
            } else {
              // Host-only console: update the authoritative view state directly.
              setStageViewMode('WHEEL_ACTIVE');
            }
            emitEffect({ kind: 'SWING', target: 'WHEEL' });
          },
          prefersReducedMotion() ? 120 : 650
        );
      }
    },
    [
      activeTeamIndex,
      clearPendingSwing,
      currentPuzzle,
      isInputLocked,
      prefersReducedMotion,
      schedulePendingSwing,
      showStep,
      stageViewMode,
      teams,
    ]
  );

  const handleRevealAnswerNoPoints = useCallback(() => {
    if (!currentPuzzle || showStep === 'ROUND_SOLVED') return;
    clearPendingSwing();
    setIsLetterResolving(false);

    // Reveal every unique letter with ZERO score change to any team.
    const allLetters = uniquePuzzleLetters;
    setRevealedLetters(allLetters);
    setUsedLetters((prev) => {
      const next = new Set(prev);
      allLetters.forEach((l) => next.add(l));
      return next;
    });

    setActiveWedge(null);
    setRoundRevealOnly(true);
    setSolvedByTeamName(undefined);
    setShowStep('ROUND_SOLVED');
    setIsHostMenuOpen(false);
    setTeacherPrompt(
      `Answer revealed: "${currentPuzzle.phrase}" (No points awarded). Click Next Round when ready.`
    );
    soundEngine.playAnswerRevealed();
    emitEffect({
      kind: 'REVEAL_ONLY',
      headline: 'ANSWER REVEALED!',
      subline: currentPuzzle.phrase,
    });
  }, [clearPendingSwing, currentPuzzle, showStep, uniquePuzzleLetters]);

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
        emitEffect({
          kind: 'CALLOUT',
          headline: 'SPIN FIRST!',
          subline: 'Spin the wheel before picking a consonant!',
          bgHex: '#F59E0B',
          textHex: '#0F172A',
        });
        return;
      }

      // Deduct vowel cost if paid vowel pricing is active and not Free Letter
      let vowelDeduction = 0;
      if (isVowel && !liveFreeVowels && activeWedge?.type !== 'FREE_LETTER') {
        if ((activeTeam?.score ?? 0) < effectiveVowelCost) {
          soundEngine.playWrongGuess();
          setTeacherPrompt(
            `${activeTeam?.name} needs ${effectiveVowelCost} points to buy a vowel!`
          );
          stageRef.current?.showCallout(
            'NEED MORE POINTS!',
            `Vowels cost ${effectiveVowelCost} pts — spin for a consonant first!`,
            '#F97316',
            '#FFFFFF'
          );
          emitEffect({
            kind: 'CALLOUT',
            headline: 'NEED MORE POINTS!',
            subline: `Vowels cost ${effectiveVowelCost} pts — spin for a consonant first!`,
            bgHex: '#F97316',
            textHex: '#FFFFFF',
          });
          return;
        }
        vowelDeduction = effectiveVowelCost;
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
              if (stageRef.current) {
                stageRef.current.swingToWheel();
              } else {
                // Host-only console: update the authoritative view state directly.
                setStageViewMode('WHEEL_ACTIVE');
              }
              emitEffect({ kind: 'SWING', target: 'WHEEL' });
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

        // Vowels never earn wheel-spin points; only consonants award wedge value.
        let pointsWon = 0;
        if (!isVowel) {
          if (activeWedge?.type === 'DOUBLE_POINTS') {
            pointsWon = occurrences * activeWedge.value * 2;
          } else if (activeWedge && activeWedge.value > 0) {
            pointsWon = occurrences * activeWedge.value;
          } else {
            pointsWon = occurrences * 100;
          }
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

        if (vowelDeduction > 0) {
          stageRef.current?.showScoreBurst(activeTeamIndex, -vowelDeduction);
          emitEffect({
            kind: 'SCORE_BURST',
            teamIndex: activeTeamIndex,
            delta: -vowelDeduction,
          });
        }

        const allDone = uniquePuzzleLetters.every((ch) => nextRevealed.includes(ch));
        if (allDone) {
          awardRoundSolved(300);
          return;
        }

        stageRef.current?.celebrateMascot(false);
        const label = occurrences === 1 ? `YES! 1 "${letter}"!` : `YES! ${occurrences} "${letter}"s!`;
        const subline =
          vowelDeduction > 0
            ? `-${vowelDeduction} pts · ${activeTeam?.name} goes again!`
            : pointsWon > 0
            ? `+${pointsWon} points for ${activeTeam?.name}!`
            : `Great guess, ${activeTeam?.name}!`;
        stageRef.current?.showCallout(label, subline, '#10B981', '#FFFFFF');
        emitEffect({
          kind: 'REVEAL_LETTERS',
          letter,
          matchCount: occurrences,
          pointsEarned: pointsWon,
          teamIndex: activeTeamIndex,
          headline: label,
          subline,
        });

        setTeacherPrompt(
          vowelDeduction > 0
            ? `Bought "${letter}" (-${vowelDeduction} pts) — found ${occurrences}! ${activeTeam?.name} goes again!`
            : `Found ${occurrences} "${letter}"! ${activeTeam?.name} goes again — Spin, guess a vowel, or Solve!`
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
          stageRef.current?.showScoreBurst(activeTeamIndex, -vowelDeduction);
          emitEffect({
            kind: 'SCORE_BURST',
            teamIndex: activeTeamIndex,
            delta: -vowelDeduction,
          });
        }

        soundEngine.playWrongGuess();
        stageRef.current?.sympathizeMascot();

        if (activeWedge?.type === 'FREE_LETTER') {
          const headline = `NO "${letter}"`;
          const subline = `Safe on Free Letter — ${activeTeam?.name} spins again!`;
          stageRef.current?.showCallout(headline, subline, '#3B82F6', '#FFFFFF');
          emitEffect({
            kind: 'MISS_LETTER',
            letter,
            headline,
            subline,
            bgHex: '#3B82F6',
            textHex: '#FFFFFF',
          });
          setTeacherPrompt(`No "${letter}", but Free Letter keeps ${activeTeam?.name}'s turn!`);
          finishResolution();
        } else {
          const nextIdx = advanceToNextTeam();
          const headline = `NO "${letter}"!`;
          const subline =
            vowelDeduction > 0
              ? `-${vowelDeduction} pts · Turn passes to ${teams[nextIdx]?.name ?? 'next team'}!`
              : `Good try! Now it's ${teams[nextIdx]?.name ?? 'next team'}'s turn!`;
          stageRef.current?.showCallout(headline, subline, '#F97316', '#FFFFFF');
          emitEffect({
            kind: 'MISS_LETTER',
            letter,
            headline,
            subline,
            bgHex: '#F97316',
            textHex: '#FFFFFF',
          });
          setTeacherPrompt(
            vowelDeduction > 0
              ? `No "${letter}" (-${vowelDeduction} pts). Turn passes to ${teams[nextIdx]?.name ?? 'next team'}.`
              : `No "${letter}" on the board. Turn passes to ${teams[nextIdx]?.name ?? 'next team'}.`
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
      effectiveVowelCost,
      isInputLocked,
      liveFreeVowels,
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

  const handleToggleFreeVowels = useCallback(() => {
    setLiveFreeVowels((prevFree) => {
      const nextFree = !prevFree;
      const nextCost = liveVowelCost > 0 ? liveVowelCost : 150;
      if (!nextFree && liveVowelCost <= 0) {
        setLiveVowelCost(150);
      }
      setTeacherPrompt(
        nextFree
          ? 'Vowels are now FREE for this game!'
          : `Vowels now cost ${nextCost} points!`
      );
      return nextFree;
    });
  }, [liveVowelCost]);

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
      if (stageRef.current) {
        stageRef.current.swingToLetters();
      } else {
        // Host-only console: update the authoritative view state directly so
        // the console's isLettersView / canSpin / Swing button stay accurate.
        setStageViewMode('LETTERS_ACTIVE');
      }
      emitEffect({ kind: 'SWING', target: 'LETTERS' });
    } else if (stageViewMode === 'LETTERS_ACTIVE') {
      if (stageRef.current) {
        stageRef.current.swingToWheel();
      } else {
        setStageViewMode('WHEEL_ACTIVE');
      }
      emitEffect({ kind: 'SWING', target: 'WHEEL' });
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
    emitEffect({ kind: 'CELEBRATE_MASCOT', big: false });
    emitEffect({
      kind: 'CALLOUT',
      headline: `HINT LETTER: "${hintLetter}"!`,
      subline: 'Look closely at the board!',
      bgHex: '#38BDF8',
      textHex: '#0F172A',
    });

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
    // Positive deltas already auto-pop in ClassroomWheelScene.rebuildTeamPodiums;
    // only negative manual adjustments need an explicit red score burst.
    if (delta < 0) {
      stageRef.current?.showScoreBurst(teamIdx, delta);
      emitEffect({ kind: 'SCORE_BURST', teamIndex: teamIdx, delta });
    }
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

  // Leaving the stage while the browser is still in Fullscreen would strand the
  // teacher on a locked black viewport, so the shell exits it before navigating.
  const exitFullscreenBeforeNavigating = () => {
    if (!document.fullscreenElement) return;
    try {
      document.exitFullscreen?.().catch(() => {});
    } catch {
      // Fullscreen can be unavailable inside embedded WebViews
    }
  };

  const handleBackToMenu = () => {
    exitFullscreenBeforeNavigating();
    onBackToMenu?.();
  };

  const handleGoToCreate = () => {
    exitFullscreenBeforeNavigating();
    onGoToCreate();
  };

  const handleTriggerSpin = useCallback(() => {
    if (isInputLocked || showStep !== 'READY_TO_SPIN' || stageViewMode !== 'WHEEL_ACTIVE') {
      return;
    }
    clearPendingSwing();
    setShowStep('SPINNING');
    setActiveWedge(null);
    setTeacherPrompt(`${activeTeam?.name ?? 'Team'} is spinning the wheel...`);

    if (presenterMode === 'host') {
      // The Host Console has no local ClassroomWheelScene: a connected TV runs
      // the spin physics, or a solo fallback timer picks a wedge offline.
      // A physically attached Android external display always owns the spin:
      // running the solo fallback would score a wedge the TV never landed on.
      const androidExternalDisplay =
        isAndroidNativeBridgePresent() && isAndroidExternalDisplayConnected();
      if (tvConnected || androidExternalDisplay) {
        const commandId = createCommandId();
        pendingRemoteSpinIdRef.current = commandId;
        const bridge = syncBridgeRef.current;
        if (bridge) {
          bridge.post({ type: 'CMD_SPIN', senderId: bridge.senderId, commandId });
        }
        if (remoteSpinTimeoutRef.current !== null) {
          window.clearTimeout(remoteSpinTimeoutRef.current);
        }
        // Safety fallback: if the TV never reports a result, pick a wedge so
        // the console never deadlocks mid-spin. The pending id is dropped
        // before scoring, so a late TV_SPIN_RESULT cannot score again.
        remoteSpinTimeoutRef.current = window.setTimeout(() => {
          remoteSpinTimeoutRef.current = null;
          if (pendingRemoteSpinIdRef.current !== commandId) return;
          pendingRemoteSpinIdRef.current = null;
          const wedges = packRef.current.wedges;
          if (wedges.length > 0) {
            handleSpinCompleteRef.current(
              wedges[Math.floor(Math.random() * wedges.length)]
            );
          } else {
            setShowStep('READY_TO_SPIN');
          }
        }, 12000);
      } else {
        if (soloSpinTimerRef.current !== null) {
          window.clearTimeout(soloSpinTimerRef.current);
        }
        soloSpinTimerRef.current = window.setTimeout(() => {
          soloSpinTimerRef.current = null;
          const wedges = packRef.current.wedges;
          if (wedges.length > 0) {
            handleSpinCompleteRef.current(
              wedges[Math.floor(Math.random() * wedges.length)]
            );
          } else {
            setShowStep('READY_TO_SPIN');
          }
        }, 900);
      }
      return;
    }

    stageRef.current?.triggerSpin();
  }, [
    activeTeam?.name,
    clearPendingSwing,
    isInputLocked,
    presenterMode,
    showStep,
    stageViewMode,
    tvConnected,
  ]);

  // TV-side spin completion: report the landed wedge back to the Host without
  // mutating any authoritative rules locally.
  const handleTvSpinComplete = useCallback((wedge: WheelWedgeConfig) => {
    if (presenterModeRef.current !== 'tv') return;
    const bridge = syncBridgeRef.current;
    if (!bridge) return;
    const commandId = pendingRemoteSpinIdRef.current ?? createCommandId();
    pendingRemoteSpinIdRef.current = null;
    bridge.post({ type: 'TV_SPIN_RESULT', senderId: bridge.senderId, commandId, wedge });
  }, []);

  // A freshly mounted stage boots in roulette view; re-align it when the
  // authoritative view state sits on the letter board (e.g. after toggling
  // Split-Screen mid-round).
  const handleStageReady = useCallback(() => {
    // A TV whose Phaser canvas has just mounted announces readiness, so the
    // native message queue and the Host sync immediately instead of waiting
    // for the next heartbeat.
    if (presenterModeRef.current === 'tv') {
      const bridge = syncBridgeRef.current;
      if (bridge) {
        bridge.post({ type: 'TV_HELLO', senderId: bridge.senderId, timestamp: Date.now() });
      }
    }
    const mode = stageViewModeRef.current;
    if (mode === 'LETTERS_ACTIVE' || mode === 'SWINGING_TO_LETTERS') {
      stageRef.current?.swingToLetters();
    }
  }, []);

  const handleToggleSplitScreen = useCallback(() => {
    if (presenterMode === 'tv') return;
    if (presenterMode === 'split') {
      setPresenterMode(preSplitModeRef.current);
      return;
    }
    preSplitModeRef.current = presenterMode === 'host' ? 'host' : 'single';
    setIsHostMenuOpen(false);
    setPresenterMode('split');
  }, [presenterMode]);

  // Safe TV tab launch: real hidden anchor click (no popup APIs).
  const handleOpenTvTab = useCallback(() => {
    tvLinkRef.current?.click();
  }, []);

  const handleCopyTvUrl = useCallback(() => {
    const url = buildTvScreenUrl(roomCode);
    try {
      const write = navigator.clipboard?.writeText(url);
      if (write) {
        write
          .then(() =>
            showLoadNotice('ok', 'Copied TV Screen URL! Paste in a new tab & drag to TV.')
          )
          .catch(() => showLoadNotice('err', 'Could not copy the TV Screen URL.'));
      } else {
        showLoadNotice('err', 'Clipboard is not available in this browser.');
      }
    } catch {
      showLoadNotice('err', 'Could not copy the TV Screen URL.');
    }
  }, [roomCode, showLoadNotice]);

  const handleConnectRoom = useCallback(
    (code: string) => {
      const cleaned = normalizeRoomCode(code);
      if (!cleaned) return;
      setTvConnected(false);
      lastTvSeenRef.current = 0;
      setRoomCode(cleaned);
      showLoadNotice('ok', `Connecting to TV Room ${cleaned}…`);
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('view', 'host');
        url.searchParams.set('room', cleaned);
        window.history.replaceState(null, '', url.toString());
      } catch {
        // Ignore history restrictions
      }
    },
    [showLoadNotice]
  );

  const handleDisconnectRoom = useCallback(() => {
    setRoomCode(null);
    setTvConnected(false);
    lastTvSeenRef.current = 0;
    showLoadNotice('ok', 'Disconnected from TV room.');
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('room');
      window.history.replaceState(null, '', url.toString());
    } catch {
      // Ignore history restrictions
    }
  }, [showLoadNotice]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    if (bootsDualScreen) {
      // Launching onto an external display keeps the phone as the controller,
      // no matter how wide the viewport is.
      setIsMobileViewport(true);
      return;
    }
    if (new URLSearchParams(window.location.search).get('view') === 'remote') {
      setIsMobileViewport(true);
      return;
    }
    const mq = window.matchMedia('(max-width: 900px), (pointer: coarse) and (max-width: 1100px)');
    const update = () => {
      // Android native dual-screen: while an external display is attached the
      // phone/tablet is the controller, so it always keeps the mobile remote.
      if (isAndroidNativeBridgePresent() && isAndroidExternalDisplayConnected()) {
        setIsMobileViewport(true);
        return;
      }
      setIsMobileViewport(mq.matches);
    };
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [bootsDualScreen]);

  // TV-side effect playback for Host actions.
  const applyRemoteEffect = (effect: PresenterEffect) => {
    switch (effect.kind) {
      case 'CALLOUT':
        stageRef.current?.showCallout(
          effect.headline,
          effect.subline,
          effect.bgHex,
          effect.textHex
        );
        break;
      case 'REVEAL_LETTERS':
        soundEngine.playLetterHit(effect.matchCount);
        stageRef.current?.celebrateMascot(false);
        stageRef.current?.showCallout(effect.headline, effect.subline, '#10B981', '#FFFFFF');
        break;
      case 'MISS_LETTER':
        soundEngine.playWrongGuess();
        stageRef.current?.sympathizeMascot();
        stageRef.current?.showCallout(
          effect.headline,
          effect.subline,
          effect.bgHex ?? '#F97316',
          effect.textHex ?? '#FFFFFF'
        );
        break;
      case 'WRONG_SOLVE':
        soundEngine.playWrongGuess();
        stageRef.current?.triggerSympathizeAndDeduct(
          effect.teamIndex,
          effect.penalty,
          effect.headline,
          effect.subline
        );
        break;
      case 'CORRECT_SOLVE':
        soundEngine.playRoundSolved();
        break;
      case 'REVEAL_ONLY':
        soundEngine.playAnswerRevealed();
        break;
      case 'SCORE_BURST':
        stageRef.current?.showScoreBurst(effect.teamIndex, effect.delta);
        break;
      case 'SWING':
        if (effect.target === 'LETTERS') {
          stageRef.current?.swingToLetters();
        } else {
          stageRef.current?.swingToWheel(Boolean(effect.immediate));
        }
        break;
      case 'CELEBRATE_MASCOT':
        stageRef.current?.celebrateMascot(Boolean(effect.big));
        break;
      case 'SYMPATHIZE_MASCOT':
        stageRef.current?.sympathizeMascot();
        break;
    }
  };

  // TV-side snapshot application: mirror the Host's authoritative state.
  const applyRemoteSnapshot = (snapshot: SyncedGameSnapshot) => {
    if (computePackSignature(snapshot.pack) !== packSignature) {
      onLoadPack(snapshot.pack);
    }
    setLiveTheme(snapshot.liveTheme);
    setRoundIndex(snapshot.roundIndex);
    setTeams(snapshot.teams.map((t) => ({ ...t })));
    setActiveTeamIndex(snapshot.activeTeamIndex);
    setUsedLetters(new Set(snapshot.usedLetters));
    setRevealedLetters(snapshot.revealedLetters);
    setActiveWedge(snapshot.activeWedge);
    setShowStep(snapshot.showStep);
    setRoundRevealOnly(snapshot.roundRevealOnly);
    setSolvedByTeamName(snapshot.solvedByTeamName);
    setShowClue(snapshot.showClue);
    setRequireSpin(snapshot.requireSpin);
    setLiveFreeVowels(snapshot.freeVowels);
    setLiveVowelCost(snapshot.vowelCost);
    setTeacherPrompt(snapshot.teacherPrompt);
    setRemoteSoundEnabled(snapshot.soundEnabled);
    setStageViewMode(snapshot.stageViewMode);

    const localMode = stageRef.current?.getStageViewMode();
    if (snapshot.stageViewMode === 'LETTERS_ACTIVE' && localMode === 'WHEEL_ACTIVE') {
      stageRef.current?.swingToLetters();
    } else if (snapshot.stageViewMode === 'WHEEL_ACTIVE' && localMode === 'LETTERS_ACTIVE') {
      stageRef.current?.swingToWheel();
    }
  };

  const handleSyncMessage = (msg: PresenterSyncMessage) => {
    const bridge = syncBridgeRef.current;
    if (!bridge) return;

    if (presenterModeRef.current === 'tv') {
      lastHostSeenRef.current = Date.now();
      setHostConnected(true);
      switch (msg.type) {
        case 'HOST_HELLO':
          // A Host tab or Teacher Phone appeared (or reloaded): announce ourselves immediately.
          bridge.post({
            type: 'TV_HELLO',
            senderId: bridge.senderId,
            timestamp: Date.now(),
          });
          break;
        case 'SYNC_STATE':
          applyRemoteSnapshot(msg.snapshot);
          break;
        case 'CMD_SPIN': {
          // B6: a TV whose Phaser stage has not mounted cannot run the spin,
          // so it must not acknowledge it either. Staying silent keeps the
          // Host's 12s fallback in charge instead of freezing both screens.
          const stage = stageRef.current;
          if (!stage) return;
          pendingRemoteSpinIdRef.current = msg.commandId;
          bridge.post({
            type: 'TV_SPIN_STARTED',
            senderId: bridge.senderId,
            commandId: msg.commandId,
          });
          stage.triggerSpin();
          break;
        }
        case 'CMD_EFFECT':
          applyRemoteEffect(msg.effect);
          break;
        default:
          break;
      }
      return;
    }

    switch (msg.type) {
      case 'TV_HELLO':
        lastTvSeenRef.current = Date.now();
        setTvConnected(true);
        // Late-joining / reloading TV tabs catch up in < 100ms.
        broadcastSnapshot();
        break;
      case 'TV_SPIN_STARTED':
        lastTvSeenRef.current = Date.now();
        setTvConnected(true);
        break;
      case 'TV_SPIN_RESULT':
        // B4: the TV link stays fresh even for a result that will be dropped.
        lastTvSeenRef.current = Date.now();
        setTvConnected(true);
        // Only the wedge this Host asked for, while its spin is in flight, may
        // score. Everything else — a stale commandId, a duplicate envelope or
        // a result that lands after the 12s fallback already scored — is
        // ignored so the show can never score twice.
        if (
          showStepRef.current !== 'SPINNING' ||
          !pendingRemoteSpinIdRef.current ||
          msg.commandId !== pendingRemoteSpinIdRef.current
        ) {
          return;
        }
        pendingRemoteSpinIdRef.current = null;
        if (remoteSpinTimeoutRef.current !== null) {
          window.clearTimeout(remoteSpinTimeoutRef.current);
          remoteSpinTimeoutRef.current = null;
        }
        handleSpinCompleteRef.current(msg.wedge);
        break;
      default:
        break;
    }
  };

  // Handlers read out of band by the bridge, the spin timers and the stage are
  // mirrored after commit (never during render) so they always run the live
  // closure instead of one frozen at an earlier render.
  useEffect(() => {
    handleSpinCompleteRef.current = handleSpinComplete;
    syncMessageHandlerRef.current = handleSyncMessage;
    broadcastSnapshotRef.current = broadcastSnapshot;
  });

  // Presenter sync bridge lifecycle: BroadcastChannel + WebRTC P2P rooms + native Android hook.
  useEffect(() => {
    const activeRole = presenterMode === 'tv' ? 'tv' : 'host';
    const bridge = createPresenterSyncBridge(
      (msg) => syncMessageHandlerRef.current(msg),
      {
        role: activeRole,
        roomCode,
        onStatusChange: (status) => setSyncStatus(status),
        onPeerOpen: () => {
          if (presenterModeRef.current === 'tv') {
            bridge.post({ type: 'TV_HELLO', senderId: bridge.senderId, timestamp: Date.now() });
          } else {
            bridge.post({ type: 'HOST_HELLO', senderId: bridge.senderId, timestamp: Date.now() });
            broadcastSnapshotRef.current();
          }
        },
      }
    );
    syncBridgeRef.current = bridge;

    let helloTimer: number | null = null;
    let watchdogTimer: number | null = null;

    if (presenterMode === 'tv') {
      const postHello = () =>
        bridge.post({ type: 'TV_HELLO', senderId: bridge.senderId, timestamp: Date.now() });
      postHello();
      helloTimer = window.setInterval(postHello, 2000);
      watchdogTimer = window.setInterval(() => {
        if (lastHostSeenRef.current > 0 && Date.now() - lastHostSeenRef.current > 10000) {
          setHostConnected(false);
        }
      }, 2000);
    } else {
      const postHostHello = () =>
        bridge.post({ type: 'HOST_HELLO', senderId: bridge.senderId, timestamp: Date.now() });
      postHostHello();
      helloTimer = window.setInterval(postHostHello, 3000);
      watchdogTimer = window.setInterval(() => {
        // Android native dual-screen: the physical external display link is
        // authoritative — never let the heartbeat timeout drop a display that
        // is still connected at the OS level.
        if (isAndroidNativeBridgePresent() && isAndroidExternalDisplayConnected()) return;
        if (lastTvSeenRef.current > 0 && Date.now() - lastTvSeenRef.current > 6500) {
          setTvConnected(false);
        }
      }, 1500);
    }

    return () => {
      if (helloTimer !== null) window.clearInterval(helloTimer);
      if (watchdogTimer !== null) window.clearInterval(watchdogTimer);
      if (soloSpinTimerRef.current !== null) {
        window.clearTimeout(soloSpinTimerRef.current);
        soloSpinTimerRef.current = null;
      }
      if (remoteSpinTimeoutRef.current !== null) {
        window.clearTimeout(remoteSpinTimeoutRef.current);
        remoteSpinTimeoutRef.current = null;
      }
      pendingRemoteSpinIdRef.current = null;
      bridge.destroy();
      if (syncBridgeRef.current === bridge) syncBridgeRef.current = null;
    };
  }, [presenterMode, roomCode]);

  // Android native external display attach/detach: auto-switch between the
  // single-screen stage and the mobile host remote. Never runs in TV mode and
  // never kicks a TV screen out of TV mode. An explicit launch target from
  // Load Settings pins the mode the teacher picked, so no auto-switch runs.
  useEffect(() => {
    if (initialPresenterMode === 'tv') return;
    if (launchTarget) return;
    if (!isAndroidNativeBridgePresent()) return;
    return subscribeAndroidDisplayChanges((connected) => {
      if (presenterModeRef.current === 'tv') return;
      if (connected) {
        setIsMobileViewport(true);
        setPreferDesktopConsole(false);
        setPresenterMode('host');
        setTvConnected(true);
        lastTvSeenRef.current = Date.now();
        // Give the Android Presentation TV WebView the current state right
        // away; the presenterMode change below also re-broadcasts via the
        // sync bridge lifecycle + snapshot effects.
        const bridge = syncBridgeRef.current;
        if (bridge) {
          bridge.post({
            type: 'HOST_HELLO',
            senderId: bridge.senderId,
            timestamp: Date.now(),
          });
          broadcastSnapshotRef.current();
        }
      } else {
        setTvConnected(false);
        setPresenterMode('single');
      }
    });
  }, [initialPresenterMode, launchTarget]);

  // Broadcast the authoritative snapshot whenever match state changes.
  useEffect(() => {
    if (presenterMode === 'tv') return;
    broadcastSnapshot();
  }, [
    presenterMode,
    pack,
    liveTheme,
    roundIndex,
    teams,
    activeTeamIndex,
    usedLetters,
    revealedLetters,
    activeWedge,
    showStep,
    roundRevealOnly,
    solvedByTeamName,
    showClue,
    requireSpin,
    liveFreeVowels,
    liveVowelCost,
    stageViewMode,
    soundEnabled,
    teacherPrompt,
  ]);

  // Teacher keyboard shortcuts (Space / Enter = Spin, A-Z = Letter,
  // Tab = Swing, M/Esc = Menu), never while a control owns the keyboard.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Zero keyboard shortcuts on the projected TV display.
      if (presenterMode === 'tv') return;
      // Typing in a field, or on a button/anchor that already handles its own
      // activation, must never also spin the wheel or reveal a letter.
      if (isEditableEventTarget(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      // M / Esc only drive the single-screen Host Menu modal; in Host and
      // Split-Screen modes they never open any menu.
      const menuModalEnabled = presenterMode === 'single';

      if (
        menuModalEnabled &&
        (e.code === 'KeyM' || e.key === 'm' || e.key === 'M') &&
        (isHostMenuOpen || stageViewMode !== 'LETTERS_ACTIVE')
      ) {
        e.preventDefault();
        setIsHostMenuOpen((open) => !open);
        return;
      }

      if (e.key === 'Escape') {
        if (!menuModalEnabled) return;
        if (isHostMenuOpen) {
          e.preventDefault();
          setIsHostMenuOpen(false);
        } else if (!document.fullscreenElement) {
          e.preventDefault();
          setIsHostMenuOpen(true);
        }
        return;
      }

      if (menuModalEnabled && isHostMenuOpen) return;

      if (e.key === 'Tab') {
        e.preventDefault();
        handleToggleStageView();
        return;
      }

      if (e.code === 'Space' || e.key === 'Enter') {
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
    presenterMode,
    requireSpin,
    showStep,
    stageViewMode,
  ]);

  // Which host controls are live. showSessionRules owns the step rules; this
  // panel only adds its own view-mode and in-flight-animation gates, so the
  // stage, the desktop console and the phone remote share one decision.
  const controlPermissions: ControlPermissions = useMemo(() => {
    const rules = computeControlPermissions({
      showStep,
      activeWedge,
      currentScore: activeTeam?.score ?? 0,
      freeVowels: liveFreeVowels,
      vowelCost: effectiveVowelCost,
    });
    const vowelAffordable =
      liveFreeVowels ||
      activeWedge?.type === 'FREE_LETTER' ||
      (activeTeam?.score ?? 0) >= effectiveVowelCost;

    return {
      canSpin: rules.canSpin && stageViewMode === 'WHEEL_ACTIVE' && !isLetterResolving,
      canPickConsonant:
        !isInputLocked && showStep !== 'ROUND_SOLVED' && (rules.canPickConsonant || !requireSpin),
      // A vowel can be bought before spinning, so the ready step stays open
      // whenever the active team can pay for it.
      canPickVowel: !isInputLocked && (rules.canPickVowel || (rules.canSpin && vowelAffordable)),
      canToggleStageView:
        rules.canToggleStageView && !isInputLocked && showStep !== 'ROUND_SOLVED',
    };
  }, [
    activeTeam?.score,
    activeWedge,
    effectiveVowelCost,
    isInputLocked,
    isLetterResolving,
    liveFreeVowels,
    requireSpin,
    showStep,
    stageViewMode,
  ]);

  const stageState: StageStatePayload = useMemo(() => {
    const hostMenuState: HostMenuOverlayState = {
      isOpen: isHostMenuOpen,
      packTitle: pack.title,
      roundIndex,
      totalRounds: pack.puzzles.length,
      currentPuzzle,
      teacherPrompt,
      liveTheme,
      showClue,
      roundSolved: showStep === 'ROUND_SOLVED',
      isInputLocked,
      remainingHintCount: unrevealedPuzzleLetters.length,
      isLettersView: stageViewMode === 'LETTERS_ACTIVE',
      teams,
      activeTeamIndex,
      requireSpin,
      freeVowels: liveFreeVowels,
      vowelCost: effectiveVowelCost,
      soundEnabled,
      isFullscreen,
      isDraggingJson,
      loadNotice,
      isSpinning: showStep === 'SPINNING',
      isSplitScreen: presenterMode === 'split',
      tvConnected,
    };
    return {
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
      ...controlPermissions,
      roundSolved: showStep === 'ROUND_SOLVED',
      roundRevealOnly,
      solvedByTeamName,
      usedLetters: Array.from(usedLetters),
      freeVowels: liveFreeVowels,
      vowelCost: effectiveVowelCost,
      requireSpin,
      hostMenu: hostMenuState,
    };
  }, [
    activeTeamIndex,
    controlPermissions,
    currentPuzzle,
    effectiveVowelCost,
    isDraggingJson,
    isFullscreen,
    isHostMenuOpen,
    isInputLocked,
    liveFreeVowels,
    liveTheme,
    loadNotice,
    pack.puzzles.length,
    pack.title,
    pack.wedges,
    presenterMode,
    requireSpin,
    revealedLetters,
    roundIndex,
    roundRevealOnly,
    showClue,
    showStep,
    solvedByTeamName,
    soundEnabled,
    stageViewMode,
    teams,
    teacherPrompt,
    tvConnected,
    unrevealedPuzzleLetters.length,
    usedLetters,
  ]);

  // TV / split-screen right pane: same stage state with the Host Menu button hidden.
  // Standalone TV mode (`?view=tv`) shows a pure-Phaser QR code pairing card
  // until a teacher phone/host connects, then hides it automatically.
  const tvStageState: StageStatePayload = useMemo(
    () => ({
      ...stageState,
      hideHostMenuButton: true,
      tvPairing:
        presenterMode === 'tv' && roomCode
          ? {
              visible: !hostConnected,
              roomCode,
              joinUrl: buildHostRemoteUrl(roomCode),
              statusText:
                syncStatus === 'reconnecting'
                  ? 'Reconnecting room…'
                  : syncStatus === 'error'
                  ? 'Local / same-browser ready'
                  : 'Scan to open phone menu',
            }
          : undefined,
    }),
    [hostConnected, presenterMode, roomCode, stageState, syncStatus]
  );

  const hostConsoleState: HostConsoleState = useMemo(
    () => ({
      packTitle: pack.title,
      roundIndex,
      totalRounds: pack.puzzles.length,
      currentPuzzle,
      revealedLetters,
      usedLetters: Array.from(usedLetters),
      activeWedge,
      teacherPrompt,
      liveTheme,
      showClue,
      roundSolved: showStep === 'ROUND_SOLVED',
      roundRevealOnly,
      isSpinning: showStep === 'SPINNING',
      isInputLocked,
      ...controlPermissions,
      freeVowels: liveFreeVowels,
      vowelCost: effectiveVowelCost,
      remainingHintCount: unrevealedPuzzleLetters.length,
      isLettersView: stageViewMode === 'LETTERS_ACTIVE',
      teams,
      activeTeamIndex,
      requireSpin,
      soundEnabled,
      tvConnected,
      isSplitScreen: presenterMode === 'split',
      isDraggingJson,
      loadNotice,
    }),
    [
      activeTeamIndex,
      activeWedge,
      controlPermissions,
      currentPuzzle,
      effectiveVowelCost,
      isDraggingJson,
      isInputLocked,
      liveFreeVowels,
      liveTheme,
      loadNotice,
      pack.puzzles.length,
      pack.title,
      presenterMode,
      requireSpin,
      revealedLetters,
      roundIndex,
      roundRevealOnly,
      showClue,
      showStep,
      soundEnabled,
      stageViewMode,
      teams,
      teacherPrompt,
      tvConnected,
      unrevealedPuzzleLetters.length,
      usedLetters,
    ]
  );

  const hostMenuCallbacks: HostMenuOverlayCallbacks = {
    onToggleOpen: () => setIsHostMenuOpen((open) => !open),
    onClose: () => setIsHostMenuOpen(false),
    onSelectTheme: setLiveTheme,
    onPreviousRound: () => loadRound(roundIndex - 1),
    onNextRound: () => loadRound(roundIndex + 1),
    onAwardSolve: () => {
      setIsHostMenuOpen(false);
      awardRoundSolved(500);
    },
    onIncorrectGuess: () => handleIncorrectGuess(200),
    onRevealHintLetter: handleRevealHintLetter,
    onRevealAnswer: () => handleRevealAnswerNoPoints(),
    onToggleClue: () => setShowClue((visible) => !visible),
    onToggleStageView: () => {
      setIsHostMenuOpen(false);
      handleToggleStageView();
    },
    onSelectTeam: handleTeamPodiumClick,
    onAdjustTeamScore: adjustTeamScore,
    onResetScores: () => {
      setTeams((prev) => prev.map((team) => ({ ...team, score: 0 })));
      setTeacherPrompt('All team scores reset to 0.');
    },
    onToggleRequireSpin: () => setRequireSpin((required) => !required),
    onToggleFreeVowels: handleToggleFreeVowels,
    onToggleSound: onToggleSound,
    onToggleFullscreen: toggleFullscreen,
    onOpenJsonPicker: () => jsonInputRef.current?.click(),
    onBackToCreate: handleGoToCreate,
    onOpenTutorial: onGoToTutorial,
    onToggleSplitScreen: handleToggleSplitScreen,
    onOpenTvTab: handleOpenTvTab,
    onCopyTvUrl: handleCopyTvUrl,
  };

  const hostConsoleCallbacks: HostConsoleCallbacks = {
    onTriggerSpin: handleTriggerSpin,
    onPickLetter: handleTeacherPickLetter,
    onAwardSolve: () => awardRoundSolved(500),
    onIncorrectGuess: () => handleIncorrectGuess(200),
    onRevealHintLetter: handleRevealHintLetter,
    onRevealAnswer: () => handleRevealAnswerNoPoints(),
    onToggleClue: () => setShowClue((visible) => !visible),
    onToggleStageView: handleToggleStageView,
    onPreviousRound: () => loadRound(roundIndex - 1),
    onNextRound: () => loadRound(roundIndex + 1),
    onSelectTheme: setLiveTheme,
    onSelectTeam: handleTeamPodiumClick,
    onAdjustTeamScore: adjustTeamScore,
    onResetScores: () => {
      setTeams((prev) => prev.map((team) => ({ ...team, score: 0 })));
      setTeacherPrompt('All team scores reset to 0.');
    },
    onToggleRequireSpin: () => setRequireSpin((required) => !required),
    onToggleFreeVowels: handleToggleFreeVowels,
    onToggleSound: onToggleSound,
    onToggleSplitScreen: handleToggleSplitScreen,
    onOpenTvTab: handleOpenTvTab,
    onCopyTvUrl: handleCopyTvUrl,
    onOpenJsonPicker: () => jsonInputRef.current?.click(),
    onBackToCreate: handleGoToCreate,
  };

  const dragDropHandlers = {
    onDragOver: (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDraggingJson(true);
    },
    onDragLeave: () => setIsDraggingJson(false),
    onDrop: (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDraggingJson(false);
      const file = e.dataTransfer.files?.[0];
      if (file) void handleJsonFile(file);
    },
  };

  const hiddenJsonInput = (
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
  );

  // Hidden real anchor used for the safe "Open TV Tab" action (no popup APIs).
  const hiddenTvLink = (
    <a
      ref={tvLinkRef}
      href={roomCode ? `?view=tv&room=${roomCode}` : '?view=tv'}
      target="_blank"
      rel="noopener noreferrer"
      className="hidden"
      aria-hidden="true"
      tabIndex={-1}
    />
  );

  // Mode 2 — Projected TV Display (`?view=tv`): 100% pure Phaser stage,
  // zero visible HTML, zero keyboard, zero Host Menu.
  if (presenterMode === 'tv') {
    return (
      <div className="relative w-screen h-[100dvh] overflow-hidden bg-slate-950 select-none">
        <PhaserStage
          ref={stageRef}
          stageState={tvStageState}
          hideHostMenuButton={true}
          onReady={handleStageReady}
          onSpinComplete={handleTvSpinComplete}
          onWheelHubClick={() => {}}
          onLetterClick={() => {}}
          onTeamPodiumClick={() => {}}
          onNextRoundClick={() => {}}
          onToggleStageViewClick={() => {}}
          onStageViewModeChange={handleStageViewModeChange}
          hostMenuCallbacks={hostMenuCallbacks}
        />
      </div>
    );
  }

  // Mode 3a — Teacher Console (`?view=host` / `?view=remote`):
  // On phones & narrow/touch screens, renders the thumb-friendly MobileHostRemote;
  // on desktop laptops, renders the 2x HiDPI Phaser HostConsoleStage.
  if (presenterMode === 'host') {
    const useMobileRemote = isMobileViewport && !preferDesktopConsole;
    return (
      <div
        ref={fullscreenContainerRef}
        {...dragDropHandlers}
        className="relative w-screen h-[100dvh] overflow-hidden bg-slate-950 text-slate-100"
      >
        {hiddenJsonInput}
        {hiddenTvLink}
        {useMobileRemote ? (
          <MobileHostRemote
            consoleState={hostConsoleState}
            callbacks={hostConsoleCallbacks}
            puzzles={pack.puzzles}
            roomCode={roomCode}
            syncStatus={syncStatus}
            onJumpToRound={(idx) => loadRound(idx)}
            onConnectRoom={handleConnectRoom}
            onDisconnectRoom={handleDisconnectRoom}
            onOpenTutorial={onGoToTutorial}
            onSwitchToDesktopConsole={() => setPreferDesktopConsole(true)}
            onBackToMenu={handleBackToMenu}
          />
        ) : (
          <div className="absolute inset-0 select-none">
            <HostConsoleStage
              ref={consoleRef}
              consoleState={hostConsoleState}
              callbacks={hostConsoleCallbacks}
              compact={false}
            />
          </div>
        )}
      </div>
    );
  }

  // Mode 3b — Same-Tab Split-Screen: private Teacher Console left, clean
  // projected TV stage right.
  if (presenterMode === 'split') {
    return (
      <div
        ref={fullscreenContainerRef}
        {...dragDropHandlers}
        className="relative w-screen h-[100dvh] flex overflow-hidden bg-slate-950 text-slate-100 select-none"
      >
        {hiddenJsonInput}
        {hiddenTvLink}
        <div className="w-[43%] h-full border-r border-slate-800">
          <HostConsoleStage
            ref={consoleRef}
            consoleState={hostConsoleState}
            callbacks={hostConsoleCallbacks}
            compact={true}
          />
        </div>
        <div className="w-[57%] h-full">
          <PhaserStage
            ref={stageRef}
            stageState={tvStageState}
            hideHostMenuButton={true}
            onReady={handleStageReady}
            onSpinComplete={handleSpinComplete}
            onWheelHubClick={handleTriggerSpin}
            onLetterClick={handleTeacherPickLetter}
            onTeamPodiumClick={handleTeamPodiumClick}
            onNextRoundClick={handleNextRoundClick}
            onToggleStageViewClick={handleToggleStageView}
            onStageViewModeChange={handleStageViewModeChange}
            hostMenuCallbacks={hostMenuCallbacks}
          />
        </div>
      </div>
    );
  }

  // Mode 1 — Single-Screen (default): pure Phaser Play Mode + Host Menu.
  return (
    <div
      ref={fullscreenContainerRef}
      {...dragDropHandlers}
      className="relative w-screen h-[100dvh] overflow-hidden bg-slate-950 text-slate-100 select-none"
    >
      {hiddenJsonInput}
      {hiddenTvLink}
      <div className="absolute inset-0">
        <PhaserStage
          ref={stageRef}
          stageState={stageState}
          hideHostMenuButton={false}
          onReady={handleStageReady}
          onSpinComplete={handleSpinComplete}
          onWheelHubClick={handleTriggerSpin}
          onLetterClick={handleTeacherPickLetter}
          onTeamPodiumClick={handleTeamPodiumClick}
          onNextRoundClick={handleNextRoundClick}
          onToggleStageViewClick={handleToggleStageView}
          onStageViewModeChange={handleStageViewModeChange}
          hostMenuCallbacks={hostMenuCallbacks}
        />
      </div>
    </div>
  );
};
