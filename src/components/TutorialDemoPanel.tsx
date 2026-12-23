import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MASCOT_OWL_URL,
  PRESCHOOL_FRIENDLY_WEDGES,
  STAGE_THEMES,
  VOWELS,
} from '../data/presets';
import type { GamePack, StageThemeId, WheelWedgeConfig } from '../types/gamePack';
import {
  StageStatePayload,
  StageTeamState,
  StageViewMode,
} from '../phaser/ClassroomWheelScene';
import { HostMenuOverlayCallbacks } from '../phaser/HostMenuOverlay';
import { isEditableEventTarget } from '../phaser/uiKit';
import { PhaserStage, PhaserStageHandle } from './PhaserStage';
import { soundEngine } from '../utils/sound';
import { extractUniqueLetters } from '../utils/boardLayout';
import {
  computeControlPermissions,
  resolveLetterPick,
  resolveSpinWedge,
} from '../utils/showSessionRules';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronUp,
  Coins,
  Expand,
  Lightbulb,
  LogOut,
  Megaphone,
  Minimize,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Tv,
  XCircle,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface TutorialDemoPanelProps {
  onExitDemo: () => void;
  onGoToPlay?: () => void;
  onGoToCreate?: () => void;
  onPlayDemoOnExternal?: (demoPack: GamePack) => void;
  soundEnabled: boolean;
  demoFullscreenByDefault?: boolean;
  externalDisplayConnected?: boolean;
  onFullscreenStateChange?: (isFullscreenOverlay: boolean) => void;
}

type DemoStep = 'READY_TO_SPIN' | 'SPINNING' | 'PICK_LETTER' | 'ROUND_SOLVED';

const TOUCH_PRESS =
  'select-none touch-manipulation active:scale-[0.97] transition-[transform,opacity,background-color,border-color,color,box-shadow] duration-150';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 focus-visible:ring-offset-0';

const TV_ROOT =
  'fixed inset-0 z-50 h-[100dvh] w-screen bg-slate-950 text-white flex flex-col overflow-hidden';

const EMBEDDED_ROOT =
  'min-h-[100dvh] w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col';

const PILL_BUTTON = `inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${TOUCH_PRESS} ${FOCUS_RING}`;

const DRAWER_ACTION = `flex min-h-[42px] items-center gap-2 rounded-xl border border-white/10 bg-slate-950/70 px-3 text-left text-xs font-semibold text-slate-200 hover:border-white/25 hover:bg-slate-800/80 disabled:cursor-not-allowed disabled:opacity-40 ${TOUCH_PRESS} ${FOCUS_RING}`;

const LIGHT_SECONDARY = `inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer ${TOUCH_PRESS} ${FOCUS_RING}`;

const LIGHT_ACTION = `inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer ${TOUCH_PRESS} ${FOCUS_RING}`;

const GOLD_CTA = `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-b from-amber-300 to-amber-400 font-display font-bold text-slate-950 shadow-[0_12px_28px_rgba(245,158,11,0.3)] hover:from-amber-200 hover:to-amber-300 cursor-pointer ${TOUCH_PRESS} ${FOCUS_RING}`;

const THEME_QUICK_LABELS: Record<StageThemeId, string> = {
  carnival: 'Carnival',
  jungle: 'Jungle',
  ocean: 'Ocean',
  space: 'Space',
};

const DEMO_PACK: GamePack = {
  schemaVersion: 1,
  title: 'Classroom Demo Show',
  ageLevel: 'early-elementary',
  theme: 'carnival',
  freeVowels: false,
  vowelCost: 150,
  autoRevealFirstLetter: false,
  showClueByDefault: true,
  teams: [
    { id: 'demo-team-1', name: 'Red Stars', color: '#EF4444' },
    { id: 'demo-team-2', name: 'Blue Rockets', color: '#3B82F6' },
  ],
  puzzles: [
    {
      id: 'demo-pz-1',
      category: 'Happy Weather',
      phrase: 'SUNNY RAINBOW',
      clue: 'A colorful arch in the sky after the rain!',
    },
    {
      id: 'demo-pz-2',
      category: 'Classroom Pet',
      phrase: 'SUPER PUPPY',
      clue: 'A friendly little dog who loves to wag its tail!',
    },
  ],
  wedges: PRESCHOOL_FRIENDLY_WEDGES.map((wedge) => ({ ...wedge })),
};

/**
 * Requests browser fullscreen without ever throwing: mobile Safari, sandboxed
 * iframes and unsupported browsers simply keep the CSS full-viewport TV stage.
 */
function requestBrowserFullscreen(): void {
  try {
    const request = document.documentElement.requestFullscreen;
    if (typeof request !== 'function') return;
    void Promise.resolve(request.call(document.documentElement)).catch(() => {});
  } catch {
    /* Fullscreen API unavailable — the CSS TV stage still fills the screen. */
  }
}

function exitBrowserFullscreen(): void {
  try {
    const exit = document.exitFullscreen;
    if (typeof exit !== 'function') return;
    void Promise.resolve(exit.call(document)).catch(() => {});
  } catch {
    /* Nothing to exit or the API is unavailable. */
  }
}

interface PlayerRule {
  id: string;
  number: string;
  title: string;
  body: React.ReactNode;
  icon: LucideIcon;
  badgeClass: string;
  delayClass: string;
}

const PLAYER_RULES: PlayerRule[] = [
  {
    id: 'spin',
    number: '1',
    title: '1. Spin the Wheel',
    icon: RotateCcw,
    badgeClass: 'bg-rose-500/20 text-rose-200',
    delayClass: '[animation-delay:0ms]',
    body: (
      <>
        Your team spins to land on point values (
        <span className="font-semibold text-amber-300">100–500 pts</span>) or exciting bonus
        slices (<span className="font-semibold text-amber-300">Star x2</span>,{' '}
        <span className="font-semibold text-amber-300">Free Letter</span>). Watch out for{' '}
        <span className="font-semibold text-rose-300">Skip Turn</span> and{' '}
        <span className="font-semibold text-rose-300">Oops! -50%</span>!
      </>
    ),
  },
  {
    id: 'consonant',
    number: '2',
    title: '2. Call Out a Consonant',
    icon: Megaphone,
    badgeClass: 'bg-indigo-500/20 text-indigo-200',
    delayClass: '[animation-delay:45ms]',
    body: (
      <>
        Pick a consonant (<span className="font-semibold text-white">B, C, D...</span>). Every
        matching letter flips open and earns{' '}
        <span className="font-semibold text-amber-300">(Wheel Points × Matching Letters)</span>!
      </>
    ),
  },
  {
    id: 'vowel',
    number: '3',
    title: '3. Buy a Vowel',
    icon: Coins,
    badgeClass: 'bg-emerald-500/20 text-emerald-200',
    delayClass: '[animation-delay:90ms]',
    body: (
      <>
        Need a vowel (<span className="font-semibold text-white">A, E, I, O, U</span>)? Spend{' '}
        <span className="font-semibold text-amber-300">150 pts</span> to unlock it and help crack
        the secret phrase!
      </>
    ),
  },
  {
    id: 'solve',
    number: '4',
    title: '4. Solve the Puzzle!',
    icon: Trophy,
    badgeClass: 'bg-amber-400/20 text-amber-200',
    delayClass: '[animation-delay:135ms]',
    body: (
      <>
        Know the hidden answer? Raise your hand and guess! A right answer wins{' '}
        <span className="font-semibold text-amber-300">+500 bonus points</span> and a confetti
        celebration!
      </>
    ),
  },
];

interface PlayerRulesBriefingProps {
  onStartRound: () => void;
  onExitDemo: () => void;
  onCastToExternal?: () => void;
}

/**
 * Student-facing classroom briefing shown on Demo launch and reopenable from
 * the floating teacher control pill.
 */
const PlayerRulesBriefing: React.FC<PlayerRulesBriefingProps> = ({
  onStartRound,
  onExitDemo,
  onCastToExternal,
}) => (
  <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6">
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-slate-950/80 backdrop-blur-sm" />

    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-rules-heading"
      className="animate-modal-enter relative max-h-[calc(100dvh-1.5rem)] w-full max-w-[920px] overflow-y-auto overscroll-contain rounded-3xl border border-white/12 bg-slate-900 p-5 text-white shadow-[0_32px_80px_rgba(2,6,23,0.8)] sm:p-7"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>For Players</span>
        </span>
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
          Classroom Rules
        </span>
      </div>

      <h2
        id="player-rules-heading"
        className="mt-3 font-display text-2xl font-bold leading-tight text-white sm:text-3xl md:text-[2.15rem]"
      >
        How to Play Classroom Wheel of Fortune!
      </h2>
      <p className="mt-1.5 max-w-[54ch] text-sm leading-relaxed text-slate-300 sm:text-base">
        Four quick steps and your classroom is ready to spin, guess, and cheer together.
      </p>

      <div className="mt-5 grid gap-2.5 sm:grid-cols-2 sm:gap-3">
        {PLAYER_RULES.map((rule) => {
          const RuleIcon = rule.icon;
          return (
            <article
              key={rule.id}
              className={`animate-card-enter ${rule.delayClass} rounded-2xl border border-white/10 bg-slate-800/60 p-4`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${rule.badgeClass}`}
                >
                  <RuleIcon className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <h3 className="font-display text-base font-bold leading-snug text-white sm:text-lg">
                  {rule.title}
                </h3>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{rule.body}</p>
            </article>
          );
        })}
      </div>

      <div className="mt-6 flex flex-col gap-2 border-t border-white/10 pt-4 sm:flex-row sm:flex-wrap sm:items-center">
        <button
          type="button"
          onClick={onStartRound}
          className={`${GOLD_CTA} min-h-[52px] pl-6 pr-5 text-base`}
        >
          <Play className="h-5 w-5 fill-current" aria-hidden="true" />
          <span>Start Demo Round</span>
          <ArrowRight className="-mr-1 h-5 w-5" aria-hidden="true" />
        </button>

        {onCastToExternal && (
          <button
            type="button"
            onClick={onCastToExternal}
            className={`inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-indigo-400/40 bg-indigo-500/15 px-4 text-sm font-semibold text-indigo-100 hover:bg-indigo-500/25 cursor-pointer ${TOUCH_PRESS} ${FOCUS_RING}`}
          >
            <Tv className="h-4 w-4" aria-hidden="true" />
            <span>Launch Demo on External TV</span>
          </button>
        )}

        <button
          type="button"
          onClick={onExitDemo}
          className={`inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/12 bg-slate-950/60 px-4 text-sm font-semibold text-slate-300 hover:bg-slate-800/70 hover:text-white cursor-pointer ${TOUCH_PRESS} ${FOCUS_RING}`}
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Exit Demo</span>
        </button>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
        Hand the device to a student team, or launch this demo on the classroom TV while you keep
        the teacher controls.
      </p>
    </div>
  </div>
);

// ============================================================================
// Classroom Fullscreen TV Demo (live playable Phaser show)
// ============================================================================
export const TutorialDemoPanel: React.FC<TutorialDemoPanelProps> = ({
  onExitDemo,
  onGoToPlay,
  onGoToCreate,
  onPlayDemoOnExternal,
  soundEnabled,
  demoFullscreenByDefault = true,
  externalDisplayConnected = false,
  onFullscreenStateChange,
}) => {
  const demoStageRef = useRef<PhaserStageHandle | null>(null);
  const swingTimerRef = useRef<number | null>(null);

  const [isTvFullscreen, setIsTvFullscreen] = useState(demoFullscreenByDefault);
  const [showRulesBriefing, setShowRulesBriefing] = useState(true);
  const [showTeacherControls, setShowTeacherControls] = useState(false);
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(false);

  const [demoTheme, setDemoTheme] = useState<StageThemeId>('carnival');
  const [demoRoundIdx, setDemoRoundIdx] = useState(0);
  const [demoTeams, setDemoTeams] = useState<StageTeamState[]>(() =>
    DEMO_PACK.teams.map((team) => ({ ...team, score: 0 }))
  );
  const [demoActiveTeam, setDemoActiveTeam] = useState(0);
  const [demoStep, setDemoStep] = useState<DemoStep>('READY_TO_SPIN');
  const [demoWedge, setDemoWedge] = useState<WheelWedgeConfig | null>(null);
  const [demoUsedLetters, setDemoUsedLetters] = useState<Set<string>>(() => new Set());
  const [demoRevealedLetters, setDemoRevealedLetters] = useState<string[]>([]);
  const [demoViewMode, setDemoViewMode] = useState<StageViewMode>('WHEEL_ACTIVE');
  const [demoSolvedBy, setDemoSolvedBy] = useState<string | undefined>(undefined);
  const [statusMessage, setStatusMessage] = useState(
    'Your class is on the air! Spin the wheel to open the demo round.'
  );

  const currentDemoPuzzle = DEMO_PACK.puzzles[demoRoundIdx] ?? DEMO_PACK.puzzles[0];
  const activeDemoTeam = demoTeams[demoActiveTeam] ?? demoTeams[0];
  const nextDemoTeamIndex = (demoActiveTeam + 1) % demoTeams.length;

  useEffect(() => {
    soundEngine.setEnabled(soundEnabled);
  }, [soundEnabled]);

  // Let the app shell hide its brand strip and dock while the TV stage owns the screen.
  useEffect(() => {
    onFullscreenStateChange?.(isTvFullscreen);
    return () => onFullscreenStateChange?.(false);
  }, [isTvFullscreen, onFullscreenStateChange]);

  useEffect(() => {
    const syncBrowserFullscreen = () => setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', syncBrowserFullscreen);
    syncBrowserFullscreen();
    return () => document.removeEventListener('fullscreenchange', syncBrowserFullscreen);
  }, []);

  useEffect(() => {
    return () => {
      if (swingTimerRef.current !== null) window.clearTimeout(swingTimerRef.current);
    };
  }, []);

  const clearSwingTimer = useCallback(() => {
    if (swingTimerRef.current !== null) {
      window.clearTimeout(swingTimerRef.current);
      swingTimerRef.current = null;
    }
  }, []);

  const toggleBrowserFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      exitBrowserFullscreen();
    } else {
      requestBrowserFullscreen();
    }
  }, []);

  const handleExitDemo = useCallback(() => {
    exitBrowserFullscreen();
    onExitDemo();
  }, [onExitDemo]);

  const handleGoFullscreenTv = useCallback(() => {
    setIsTvFullscreen(true);
    setShowTeacherControls(false);
    requestBrowserFullscreen();
  }, []);

  const resetDemoRound = useCallback(
    (nextIdx: number, resetScores = false) => {
      clearSwingTimer();
      const total = DEMO_PACK.puzzles.length;
      const clamped = ((nextIdx % total) + total) % total;
      setDemoRoundIdx(clamped);
      setDemoUsedLetters(new Set());
      setDemoRevealedLetters([]);
      setDemoWedge(null);
      setDemoSolvedBy(undefined);
      setDemoStep('READY_TO_SPIN');
      setDemoViewMode('WHEEL_ACTIVE');
      if (resetScores) {
        setDemoTeams(DEMO_PACK.teams.map((team) => ({ ...team, score: 0 })));
        setDemoActiveTeam(0);
        setStatusMessage('Fresh board, fresh teams. Spin the wheel to start the demo round.');
      } else {
        setStatusMessage(`Round ${clamped + 1} is ready. Spin the wheel for the next team.`);
      }
      demoStageRef.current?.swingToWheel(true);
    },
    [clearSwingTimer]
  );

  const demoUniqueLetters = useMemo(
    () => extractUniqueLetters(currentDemoPuzzle.phrase),
    [currentDemoPuzzle.phrase]
  );

  const unrevealedDemoLetters = useMemo(
    () => demoUniqueLetters.filter((letter) => !demoRevealedLetters.includes(letter)),
    [demoUniqueLetters, demoRevealedLetters]
  );

  const controlPermissions = useMemo(
    () =>
      computeControlPermissions({
        showStep: demoStep,
        activeWedge: demoWedge,
        currentScore: activeDemoTeam.score,
        freeVowels: DEMO_PACK.freeVowels,
        vowelCost: DEMO_PACK.vowelCost,
      }),
    [demoStep, demoWedge, activeDemoTeam.score]
  );

  const handleSpin = useCallback(() => {
    if (!controlPermissions.canSpin || demoViewMode !== 'WHEEL_ACTIVE') return;
    setDemoStep('SPINNING');
    setStatusMessage(`${activeDemoTeam.name} is spinning — watch where the red pointer lands!`);
    demoStageRef.current?.triggerSpin();
  }, [controlPermissions.canSpin, demoViewMode, activeDemoTeam.name]);

  const toggleStageView = useCallback(() => {
    if (!controlPermissions.canToggleStageView) return;
    if (demoViewMode === 'WHEEL_ACTIVE') {
      demoStageRef.current?.swingToLetters();
    } else {
      demoStageRef.current?.swingToWheel(false);
    }
  }, [controlPermissions.canToggleStageView, demoViewMode]);

  const handleSolve = useCallback(
    (bonus = 500) => {
      if (demoStep === 'ROUND_SOLVED') return;
      clearSwingTimer();
      setDemoRevealedLetters(demoUniqueLetters);
      setDemoUsedLetters(new Set(demoUniqueLetters));
      setDemoStep('ROUND_SOLVED');
      setDemoSolvedBy(activeDemoTeam.name);
      if (bonus > 0) {
        setDemoTeams((prev) =>
          prev.map((team, idx) =>
            idx === demoActiveTeam ? { ...team, score: team.score + bonus } : team
          )
        );
      }
      soundEngine.playRoundSolved();
      demoStageRef.current?.launchVictoryConfetti();
      setStatusMessage(
        `Solved! ${activeDemoTeam.name} cracked "${currentDemoPuzzle.phrase}"${
          bonus > 0 ? ` for +${bonus} bonus points` : ''
        }. Take a bow, class!`
      );
    },
    [
      demoStep,
      clearSwingTimer,
      demoUniqueLetters,
      activeDemoTeam.name,
      demoActiveTeam,
      currentDemoPuzzle.phrase,
    ]
  );

  const handleWrongGuess = useCallback(() => {
    if (demoStep === 'ROUND_SOLVED' || demoStep === 'SPINNING') return;
    const penalty = 200;
    clearSwingTimer();
    setDemoTeams((prev) =>
      prev.map((team, idx) =>
        idx === demoActiveTeam ? { ...team, score: Math.max(0, team.score - penalty) } : team
      )
    );
    soundEngine.playWrongGuess();
    demoStageRef.current?.triggerSympathizeAndDeduct(
      demoActiveTeam,
      penalty,
      'GOOD TRY!',
      `-${penalty} pts · ${demoTeams[nextDemoTeamIndex].name} is up next!`
    );
    setDemoActiveTeam(nextDemoTeamIndex);
    setDemoWedge(null);
    setDemoStep('READY_TO_SPIN');
    setStatusMessage(
      `Not quite — ${penalty} points off, and ${demoTeams[nextDemoTeamIndex].name} takes the next spin.`
    );
    demoStageRef.current?.swingToWheel(false);
  }, [
    demoStep,
    clearSwingTimer,
    demoActiveTeam,
    demoTeams,
    nextDemoTeamIndex,
  ]);

  const handleRevealHint = useCallback(() => {
    if (demoStep === 'ROUND_SOLVED' || unrevealedDemoLetters.length === 0) return;
    const hint = unrevealedDemoLetters[0];
    const nextRevealed = [...demoRevealedLetters, hint];
    setDemoRevealedLetters(nextRevealed);
    setDemoUsedLetters((prev) => new Set(prev).add(hint));
    soundEngine.playLetterHit(1);
    demoStageRef.current?.celebrateMascot(false);
    setStatusMessage(`A free hint from the teacher: "${hint}" is on the board for the class!`);
    if (nextRevealed.length >= demoUniqueLetters.length) {
      handleSolve(0);
    }
  }, [
    demoStep,
    unrevealedDemoLetters,
    demoRevealedLetters,
    demoUniqueLetters.length,
    handleSolve,
  ]);

  const handleSpinComplete = useCallback(
    (wedge: WheelWedgeConfig) => {
      const resolution = resolveSpinWedge(wedge, activeDemoTeam.score);
      const nextTeamName = demoTeams[nextDemoTeamIndex].name;

      if (resolution.advanceTurn) {
        setDemoWedge(null);
        setDemoTeams((prev) =>
          prev.map((team, idx) =>
            idx === demoActiveTeam ? { ...team, score: resolution.nextScore } : team
          )
        );
        setDemoActiveTeam(nextDemoTeamIndex);
        setDemoStep(resolution.nextStep);

        if (resolution.outcomeKind === 'BANKRUPT') {
          soundEngine.playOopsOrBankrupt();
          demoStageRef.current?.showCallout(
            'BANKRUPT!',
            `${activeDemoTeam.name} loses every point! ${nextTeamName} is up next!`,
            '#1E293B',
            '#FCA5A5'
          );
          setStatusMessage(
            `Bankrupt! ${activeDemoTeam.name} is back to zero, and ${nextTeamName} spins next.`
          );
        } else if (resolution.outcomeKind === 'OOPS_HALF') {
          soundEngine.playOopsOrBankrupt();
          demoStageRef.current?.showCallout(
            'OOPS! -50%',
            `${activeDemoTeam.name} loses half! ${nextTeamName} is up next!`,
            '#4C1D95',
            '#FDE047'
          );
          setStatusMessage(
            `OOPS! -50% halves ${activeDemoTeam.name}'s points. ${nextTeamName} spins next.`
          );
        } else {
          soundEngine.playWrongGuess();
          demoStageRef.current?.showCallout(
            'SKIP TURN!',
            `Points stay safe! ${nextTeamName} is up next!`,
            '#CBD5E1',
            '#0F172A'
          );
          setStatusMessage(
            `Skip Turn! ${activeDemoTeam.name} keeps every point, and ${nextTeamName} steps up.`
          );
        }
        return;
      }

      setDemoWedge(wedge);
      soundEngine.playBonusSparkle();
      demoStageRef.current?.showCallout(
        wedge.label,
        `${activeDemoTeam.name}: call out a consonant!`,
        wedge.color,
        wedge.textColor
      );
      setDemoStep(resolution.nextStep);
      setStatusMessage(
        `${activeDemoTeam.name} landed on ${wedge.label}. Call out a consonant to flip letters and earn points.`
      );
      clearSwingTimer();
      swingTimerRef.current = window.setTimeout(() => {
        demoStageRef.current?.swingToLetters();
      }, 650);
    },
    [
      activeDemoTeam,
      demoActiveTeam,
      demoTeams,
      nextDemoTeamIndex,
      clearSwingTimer,
    ]
  );

  const handleLetterPick = useCallback(
    (letter: string) => {
      if (demoStep === 'ROUND_SOLVED' || demoStep === 'SPINNING') return;

      const pick = resolveLetterPick({
        phrase: currentDemoPuzzle.phrase,
        letter,
        wedge: demoWedge,
        currentScore: activeDemoTeam.score,
        freeVowels: DEMO_PACK.freeVowels,
        vowelCost: DEMO_PACK.vowelCost,
        // Every letter the class already called — misses included — comes back IGNORED.
        revealedLetters: Array.from(demoUsedLetters),
      });
      if (pick.kind === 'IGNORED') return;

      const isVowel = VOWELS.has(pick.letter);
      if (isVowel ? !controlPermissions.canPickVowel : !controlPermissions.canPickConsonant) {
        return;
      }

      const nextTeamName = demoTeams[nextDemoTeamIndex].name;
      setDemoUsedLetters((prev) => new Set(prev).add(pick.letter));

      if (pick.kind === 'HIT') {
        setDemoRevealedLetters(Array.from(new Set([...demoRevealedLetters, pick.letter])));
        setDemoTeams((prev) =>
          prev.map((team, idx) =>
            idx === demoActiveTeam ? { ...team, score: pick.nextScore } : team
          )
        );
        if (pick.vowelCostCharged > 0) {
          demoStageRef.current?.showScoreBurst(demoActiveTeam, -pick.vowelCostCharged);
        }
        soundEngine.playLetterHit(pick.occurrences);
        demoStageRef.current?.celebrateMascot(false);

        if (pick.completedPuzzle) {
          handleSolve(500);
          return;
        }

        setDemoStep('READY_TO_SPIN');
        setStatusMessage(
          isVowel
            ? `Vowel "${pick.letter}" unlocked${
                pick.vowelCostCharged > 0 ? ` for ${pick.vowelCostCharged} points` : ' for free'
              }! Spin again or solve the phrase.`
            : `${pick.occurrences} "${pick.letter}" flipped open (+${pick.pointsEarned} points)! Spin again or solve the phrase.`
        );

        if (!isVowel) {
          clearSwingTimer();
          swingTimerRef.current = window.setTimeout(() => {
            demoStageRef.current?.swingToWheel(false);
          }, 1100);
        }
        return;
      }

      // MISS — the canonical rules already charged the vowel, if the class bought one.
      setDemoTeams((prev) =>
        prev.map((team, idx) =>
          idx === demoActiveTeam ? { ...team, score: pick.nextScore } : team
        )
      );
      if (pick.vowelCostCharged > 0) {
        demoStageRef.current?.showScoreBurst(demoActiveTeam, -pick.vowelCostCharged);
      }
      soundEngine.playWrongGuess();
      demoStageRef.current?.sympathizeMascot();
      demoStageRef.current?.showCallout(
        `NO "${pick.letter}"`,
        `Good try! ${nextTeamName} is up next!`,
        '#334155',
        '#FFFFFF'
      );

      if (!pick.advanceTurn) {
        setStatusMessage(
          `No "${pick.letter}" in this phrase — the free-letter wedge keeps the turn.`
        );
        return;
      }

      setDemoActiveTeam(nextDemoTeamIndex);
      setDemoWedge(null);
      setDemoStep('READY_TO_SPIN');
      setStatusMessage(`No "${pick.letter}" in this phrase. ${nextTeamName} spins next.`);
      clearSwingTimer();
      swingTimerRef.current = window.setTimeout(() => {
        demoStageRef.current?.swingToWheel(false);
      }, 950);
    },
    [
      demoStep,
      demoUsedLetters,
      demoWedge,
      activeDemoTeam.score,
      currentDemoPuzzle.phrase,
      demoActiveTeam,
      demoRevealedLetters,
      handleSolve,
      demoTeams,
      nextDemoTeamIndex,
      clearSwingTimer,
      controlPermissions.canPickConsonant,
      controlPermissions.canPickVowel,
    ]
  );

  // Classroom keyboard play: Space spins, Tab swaps board/wheel, A-Z picks letters.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || showRulesBriefing) return;
      // Buttons, links and form fields own their keys: never hijack Tab or Space on them.
      if (isEditableEventTarget(event.target)) return;
      if (event.code === 'Space') {
        event.preventDefault();
        handleSpin();
      } else if (event.code === 'Tab') {
        event.preventDefault();
        toggleStageView();
      } else if (/^[a-zA-Z]$/.test(event.key) && !event.metaKey && !event.ctrlKey && !event.altKey) {
        handleLetterPick(event.key.toUpperCase());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSpin, handleLetterPick, toggleStageView, showRulesBriefing]);

  const demoStageState: StageStatePayload = useMemo(
    () => ({
      packTitle: `${DEMO_PACK.title} · Demo`,
      theme: demoTheme,
      puzzle: currentDemoPuzzle,
      roundNumber: demoRoundIdx + 1,
      totalRounds: DEMO_PACK.puzzles.length,
      revealedLetters: demoRevealedLetters,
      usedLetters: Array.from(demoUsedLetters),
      showClue: true,
      teams: demoTeams,
      activeTeamIndex: demoActiveTeam,
      wedges: DEMO_PACK.wedges,
      roundSolved: demoStep === 'ROUND_SOLVED',
      roundRevealOnly: false,
      solvedByTeamName: demoSolvedBy,
      canSpin: controlPermissions.canSpin && demoViewMode === 'WHEEL_ACTIVE',
      canPickConsonant: controlPermissions.canPickConsonant,
      canPickVowel: controlPermissions.canPickVowel,
      canToggleStageView: controlPermissions.canToggleStageView,
      freeVowels: false,
      vowelCost: DEMO_PACK.vowelCost,
      hideHostMenuButton: true,
    }),
    [
      demoTheme,
      currentDemoPuzzle,
      demoRoundIdx,
      demoRevealedLetters,
      demoUsedLetters,
      demoTeams,
      demoActiveTeam,
      demoStep,
      demoSolvedBy,
      demoViewMode,
      controlPermissions,
    ]
  );

  const hostMenuCallbacks: HostMenuOverlayCallbacks = useMemo(
    () => ({
      onToggleOpen: () => {},
      onClose: () => {},
      onSelectTheme: setDemoTheme,
      onPreviousRound: () => resetDemoRound(demoRoundIdx - 1),
      onNextRound: () => resetDemoRound(demoRoundIdx + 1),
      onAwardSolve: () => handleSolve(500),
      onRevealHintLetter: handleRevealHint,
      onToggleClue: () => {},
      onToggleStageView: toggleStageView,
      onSelectTeam: setDemoActiveTeam,
      onAdjustTeamScore: () => {},
      onResetScores: () => resetDemoRound(0, true),
      onToggleRequireSpin: () => {},
      onToggleSound: () => {},
      onToggleFullscreen: toggleBrowserFullscreen,
      onOpenJsonPicker: () => {},
      onBackToCreate: onGoToCreate ?? (() => {}),
    }),
    [
      demoRoundIdx,
      handleRevealHint,
      handleSolve,
      onGoToCreate,
      resetDemoRound,
      toggleBrowserFullscreen,
      toggleStageView,
    ]
  );

  const castDemoToExternal = () => onPlayDemoOnExternal?.(DEMO_PACK);
  const canCastDemo = externalDisplayConnected && Boolean(onPlayDemoOnExternal);

  const renderDemoStage = () => (
    <PhaserStage
      ref={demoStageRef}
      stageState={demoStageState}
      hideHostMenuButton={true}
      onSpinComplete={handleSpinComplete}
      onWheelHubClick={handleSpin}
      onLetterClick={handleLetterPick}
      onTeamPodiumClick={(idx) => setDemoActiveTeam(idx)}
      onNextRoundClick={() => resetDemoRound(demoRoundIdx + 1)}
      onToggleStageViewClick={toggleStageView}
      onStageViewModeChange={setDemoViewMode}
      hostMenuCallbacks={hostMenuCallbacks}
    />
  );

  const renderThemeSwatches = (variant: 'tv' | 'light') =>
    (Object.keys(STAGE_THEMES) as StageThemeId[]).map((themeId) => {
      const isActive = demoTheme === themeId;
      const base =
        variant === 'tv'
          ? `rounded-xl px-2 py-1.5 text-[11px] font-semibold ${TOUCH_PRESS} ${FOCUS_RING} ${
              isActive
                ? 'bg-amber-400 text-slate-950'
                : 'border border-white/10 bg-slate-950/70 text-slate-300 hover:border-white/25 hover:text-white'
            }`
          : `rounded-xl px-2.5 py-1.5 text-[11px] font-semibold ${TOUCH_PRESS} ${FOCUS_RING} ${
              isActive
                ? 'bg-amber-400 text-slate-950'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
            }`;
      return (
        <button
          key={themeId}
          type="button"
          onClick={() => setDemoTheme(themeId)}
          aria-pressed={isActive}
          className={`cursor-pointer whitespace-nowrap ${base}`}
        >
          {THEME_QUICK_LABELS[themeId]}
        </button>
      );
    });

  const tvShell = (
    <>
      {/* Floating teacher control pill + collapsible drawer */}
      <div className="absolute inset-x-0 top-0 z-20 flex flex-col items-end gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div
          role="toolbar"
          aria-label="Demo teacher controls"
          className="flex max-w-[calc(100vw-1.5rem)] flex-wrap items-center justify-end gap-1 rounded-2xl border border-white/12 bg-slate-900/90 p-1.5 backdrop-blur-md shadow-[0_18px_48px_rgba(2,6,23,0.65)]"
        >
          <button
            type="button"
            onClick={() => setShowRulesBriefing((prev) => !prev)}
            aria-pressed={showRulesBriefing}
            className={`${PILL_BUTTON} ${
              showRulesBriefing
                ? 'bg-amber-400/15 text-amber-200'
                : 'text-slate-200 hover:bg-slate-800/80 hover:text-white'
            }`}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>Player Rules</span>
          </button>

          <button
            type="button"
            onClick={toggleBrowserFullscreen}
            className={`${PILL_BUTTON} text-slate-200 hover:bg-slate-800/80 hover:text-white`}
          >
            {isBrowserFullscreen ? (
              <Minimize className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Expand className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isBrowserFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTeacherControls((prev) => !prev)}
            aria-expanded={showTeacherControls}
            className={`${PILL_BUTTON} ${
              showTeacherControls
                ? 'bg-white/12 text-white'
                : 'text-slate-200 hover:bg-slate-800/80 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Teacher Controls</span>
            <ChevronUp
              aria-hidden="true"
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                showTeacherControls ? 'rotate-180' : ''
              }`}
            />
          </button>

          <button
            type="button"
            onClick={handleExitDemo}
            className={`${PILL_BUTTON} text-rose-200 hover:bg-rose-500/15 hover:text-rose-100`}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Exit Demo</span>
          </button>
        </div>

        {showTeacherControls && (
          <div className="animate-banner-enter max-h-[calc(100dvh-6rem)] w-[min(calc(100vw-1.5rem),22rem)] overflow-y-auto overscroll-y-contain rounded-2xl border border-white/12 bg-slate-900/95 p-2 backdrop-blur-md shadow-[0_24px_60px_rgba(2,6,23,0.7)]">
            <p className="px-1.5 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Teacher Controls
            </p>

            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" onClick={() => handleSolve(500)} className={DRAWER_ACTION}>
                <CheckCircle2 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                <span>Correctly Guessed (+500)</span>
              </button>

              <button
                type="button"
                onClick={handleWrongGuess}
                disabled={demoStep === 'SPINNING'}
                className={DRAWER_ACTION}
              >
                <XCircle className="h-4 w-4 text-rose-300" aria-hidden="true" />
                <span>Wrong (-200)</span>
              </button>

              <button
                type="button"
                onClick={handleRevealHint}
                disabled={unrevealedDemoLetters.length === 0}
                className={DRAWER_ACTION}
              >
                <Lightbulb className="h-4 w-4 text-sky-300" aria-hidden="true" />
                <span>Reveal Hint</span>
              </button>

              <button
                type="button"
                onClick={() => resetDemoRound(demoRoundIdx + 1)}
                className={DRAWER_ACTION}
              >
                <ArrowRight className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <span>Next Round</span>
              </button>

              <button
                type="button"
                onClick={() => resetDemoRound(0, true)}
                className={`${DRAWER_ACTION} col-span-2`}
              >
                <RotateCcw className="h-4 w-4 text-slate-300" aria-hidden="true" />
                <span>Reset</span>
              </button>

              <div className="col-span-2 grid grid-cols-4 gap-1 rounded-xl border border-white/10 bg-slate-950/60 p-1">
                {renderThemeSwatches('tv')}
              </div>

              {canCastDemo && (
                <button
                  type="button"
                  onClick={castDemoToExternal}
                  className={`${DRAWER_ACTION} col-span-2`}
                >
                  <Tv className="h-4 w-4 text-indigo-300" aria-hidden="true" />
                  <span>Cast Demo to TV</span>
                </button>
              )}

              {onGoToPlay && (
                <button
                  type="button"
                  onClick={onGoToPlay}
                  className={`${DRAWER_ACTION} col-span-2`}
                >
                  <Play className="h-4 w-4 text-amber-300 fill-current" aria-hidden="true" />
                  <span>Start Real Game</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Stage owns every spare pixel of the classroom TV */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <div className="relative aspect-video w-full max-w-[calc((100dvh-2.75rem)*1.7778)] overflow-hidden bg-slate-950">
          {renderDemoStage()}
        </div>
      </div>

      {/* Slim live strip: whose turn it is and what just happened */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 text-[11px] text-slate-400">
        <p className="min-w-0 truncate">{statusMessage}</p>
        <div className="flex items-center gap-2 tabular-nums">
          {demoTeams.map((team, idx) => (
            <span
              key={team.id}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-semibold ${
                idx === demoActiveTeam
                  ? 'border-amber-400/50 bg-amber-400/12 text-amber-200'
                  : 'border-white/10 bg-slate-900/70 text-slate-400'
              }`}
            >
              <span>{team.name}</span>
              <span>{team.score}</span>
            </span>
          ))}
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="font-semibold text-slate-400">
            Round {demoRoundIdx + 1}/{DEMO_PACK.puzzles.length}
          </span>
        </div>
      </div>
    </>
  );

  const embeddedShell = (
    <div className="mx-auto w-full max-w-[1180px] flex-1 space-y-4 px-4 pb-[max(7.5rem,calc(env(safe-area-inset-bottom)+6.5rem))] pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
      <header className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={MASCOT_OWL_URL}
              alt=""
              aria-hidden="true"
              className="h-11 w-11 shrink-0 rounded-2xl border border-slate-200 object-cover dark:border-slate-700"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300">
                Classroom Demo · Round {demoRoundIdx + 1} of {DEMO_PACK.puzzles.length}
              </p>
              <h1 className="mt-0.5 font-display text-lg font-bold leading-tight text-slate-900 dark:text-white sm:text-xl">
                Spin, guess, and solve together
              </h1>
              <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">
                {statusMessage}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRulesBriefing(true)}
              className={LIGHT_SECONDARY}
            >
              <BookOpen className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>Player Rules</span>
            </button>

            <button
              type="button"
              onClick={handleGoFullscreenTv}
              className={`${GOLD_CTA} min-h-[44px] pl-4 pr-5 text-sm`}
            >
              <Expand className="h-4 w-4" aria-hidden="true" />
              <span>Go Fullscreen TV</span>
            </button>

            <button
              type="button"
              onClick={handleExitDemo}
              className={`${LIGHT_SECONDARY} text-slate-600 dark:text-slate-300`}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Exit Demo</span>
            </button>
          </div>
        </div>
      </header>

      <section
        aria-label="Playable classroom demo stage"
        className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-950 shadow-sm dark:border-slate-800"
      >
        <div className="relative aspect-video w-full">{renderDemoStage()}</div>
      </section>

      <section className="space-y-3 rounded-3xl border border-slate-200/90 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleSolve(500)}
            className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-xl bg-emerald-500 px-3.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer select-none touch-manipulation active:scale-[0.97] transition-[transform,opacity,background-color,border-color,color,box-shadow] duration-150"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>Correctly Guessed (+500)</span>
          </button>

          <button
            type="button"
            onClick={handleWrongGuess}
            disabled={demoStep === 'SPINNING' || demoStep === 'ROUND_SOLVED'}
            className={`${LIGHT_ACTION} border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-200 dark:hover:bg-rose-500/15`}
          >
            <XCircle className="h-4 w-4" aria-hidden="true" />
            <span>Wrong (-200)</span>
          </button>

          <button
            type="button"
            onClick={handleRevealHint}
            disabled={unrevealedDemoLetters.length === 0}
            className={LIGHT_ACTION}
          >
            <Lightbulb className="h-4 w-4 text-sky-600 dark:text-sky-300" aria-hidden="true" />
            <span>Reveal Hint</span>
          </button>

          <button
            type="button"
            onClick={() => resetDemoRound(demoRoundIdx + 1)}
            className={LIGHT_ACTION}
          >
            <ArrowRight className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden="true" />
            <span>Next Round</span>
          </button>

          <button
            type="button"
            onClick={() => resetDemoRound(0, true)}
            className={LIGHT_ACTION}
          >
            <RotateCcw className="h-4 w-4 text-slate-500 dark:text-slate-300" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-950/60">
            <span className="px-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
              Theme
            </span>
            {renderThemeSwatches('light')}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canCastDemo && (
              <button type="button" onClick={castDemoToExternal} className={LIGHT_SECONDARY}>
                <Tv className="h-4 w-4 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />
                <span>Cast Demo to TV</span>
              </button>
            )}

            {onGoToPlay && (
              <button type="button" onClick={onGoToPlay} className={LIGHT_SECONDARY}>
                <Play className="h-4 w-4 fill-current text-amber-600 dark:text-amber-300" aria-hidden="true" />
                <span>Start Real Game</span>
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );

  return (
    <div className={isTvFullscreen ? TV_ROOT : EMBEDDED_ROOT}>
      {isTvFullscreen ? tvShell : embeddedShell}

      {showRulesBriefing && (
        <PlayerRulesBriefing
          onStartRound={() => setShowRulesBriefing(false)}
          onExitDemo={handleExitDemo}
          onCastToExternal={canCastDemo ? castDemoToExternal : undefined}
        />
      )}
    </div>
  );
};
