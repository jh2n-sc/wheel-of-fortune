import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ALPHABET,
  MASCOT_OWL_URL,
  PRESCHOOL_FRIENDLY_WEDGES,
  STAGE_THEMES,
  VOWELS,
} from '../data/presets';
import {
  GamePack,
  StageThemeId,
  WheelWedgeConfig,
} from '../types/gamePack';
import {
  StageStatePayload,
  StageTeamState,
  StageViewMode,
} from '../phaser/ClassroomWheelScene';
import { HostMenuOverlayCallbacks } from '../phaser/HostMenuOverlay';
import { PhaserStage, PhaserStageHandle } from './PhaserStage';
import { soundEngine } from '../utils/sound';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lightbulb,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  XCircle,
} from 'lucide-react';

interface TutorialDemoPanelProps {
  onGoToPlay: () => void;
  onGoToCreate: () => void;
  soundEnabled: boolean;
}

type TutorialGoal = 'SPIN' | 'CONSONANT' | 'VOWEL' | 'SOLVE' | 'DONE';

const TOUCH_PRESS =
  'select-none touch-manipulation active:scale-[0.97] transition-all duration-150';

const DEMO_PACK: GamePack = {
  schemaVersion: 1,
  title: 'Interactive Demo Show',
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
  wedges: PRESCHOOL_FRIENDLY_WEDGES,
};

// Exact logical 1280x720 coordinates matching ClassroomWheelScene.ts
const WHEEL_HUB_X = 640;
const WHEEL_HUB_Y = 398;
const LETTERS_CUE_X = 935;
const LETTERS_CUE_Y = 543;
const LETTERS_REST_X = 640;
const LETTERS_REST_Y = 444;
const LETTER_TILE_W = 84;
const LETTER_TILE_H = 52;
const LETTER_GAP_X = 10;
const LETTER_ROW_YS = [-40, 22, 84];

function getLetterStageCoords(letter: string): { x: number; y: number } | null {
  const idx = ALPHABET.indexOf(letter.toUpperCase());
  if (idx < 0) return null;
  const rowIdx = idx < 9 ? 0 : idx < 18 ? 1 : 2;
  const colIdx = idx < 9 ? idx : idx < 18 ? idx - 9 : idx - 18;
  const rowLen = rowIdx === 2 ? 8 : 9;
  const rowWidth = rowLen * LETTER_TILE_W + (rowLen - 1) * LETTER_GAP_X;
  const startX = -rowWidth / 2 + LETTER_TILE_W / 2;
  return {
    x: LETTERS_REST_X + startX + colIdx * (LETTER_TILE_W + LETTER_GAP_X),
    y: LETTERS_REST_Y + LETTER_ROW_YS[rowIdx],
  };
}

interface StagePointerOverlayProps {
  visible: boolean;
  targetX: number;
  targetY: number;
  shape: 'circle' | 'rect' | 'none';
  ringW?: number;
  ringH?: number;
  label: string;
  sublabel?: string;
}

/**
 * Synchronized 1280x720 SVG overlay sitting cleanly above the PhaserStage
 * (pointer-events-none so real taps pass straight through to the game!).
 */
const StagePointerOverlay: React.FC<StagePointerOverlayProps> = ({
  visible,
  targetX,
  targetY,
  shape,
  ringW = 94,
  ringH = 62,
  label,
  sublabel,
}) => {
  if (!visible) return null;

  // Keep callout bubble comfortably inside the 1280x720 frame
  const bubbleW = Math.max(220, Math.min(360, label.length * 11 + 60));
  const bubbleH = sublabel ? 66 : 48;
  const placeBelow = targetY < 260;
  const clampedX = Math.max(bubbleW / 2 + 24, Math.min(1280 - bubbleW / 2 - 24, targetX));
  const offsetDist = shape === 'circle' ? 84 : shape === 'none' ? 22 : ringH / 2 + 24;
  const bubbleY = placeBelow
    ? targetY + offsetDist
    : targetY - offsetDist - bubbleH;
  const arrowTipY = placeBelow
    ? targetY + (shape === 'circle' ? 66 : shape === 'none' ? 6 : ringH / 2 + 8)
    : targetY - (shape === 'circle' ? 66 : shape === 'none' ? 6 : ringH / 2 + 8);
  const arrowBaseY = placeBelow ? bubbleY + 2 : bubbleY + bubbleH - 2;
  const arrowX = Math.max(clampedX - bubbleW / 2 + 28, Math.min(clampedX + bubbleW / 2 - 28, targetX));

  return (
    <svg
      viewBox="0 0 1280 720"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-20 select-none"
    >
      <defs>
        <filter id="demo-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Pulsing Target Highlight Ring */}
      {shape === 'circle' && (
        <g>
          <circle
            cx={targetX}
            cy={targetY}
            r="64"
            fill="none"
            stroke="#FDE047"
            strokeWidth="5"
            opacity="0.85"
            filter="url(#demo-glow)"
          >
            <animate attributeName="r" values="54;76;54" dur="1.45s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="0.95;0.25;0.95" dur="1.45s" repeatCount="indefinite" />
          </circle>
          <circle
            cx={targetX}
            cy={targetY}
            r="52"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.5"
            strokeDasharray="10 7"
          >
            <animateTransform
              attributeName="transform"
              type="rotate"
              from={`0 ${targetX} ${targetY}`}
              to={`360 ${targetX} ${targetY}`}
              dur="8s"
              repeatCount="indefinite"
            />
          </circle>
        </g>
      )}
      {shape === 'rect' && (
        <g>
          <rect
            x={targetX - ringW / 2 - 6}
            y={targetY - ringH / 2 - 6}
            width={ringW + 12}
            height={ringH + 12}
            rx="16"
            fill="none"
            stroke="#FDE047"
            strokeWidth="5"
            filter="url(#demo-glow)"
          >
            <animate attributeName="opacity" values="1;0.35;1" dur="1.15s" repeatCount="indefinite" />
          </rect>
          <rect
            x={targetX - ringW / 2}
            y={targetY - ringH / 2}
            width={ringW}
            height={ringH}
            rx="12"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3"
          />
        </g>
      )}

      {/* Bouncing "Click Here!" Callout Pointer */}
      <g>
        <animateTransform
          attributeName="transform"
          type="translate"
          values={placeBelow ? '0 0; 0 9; 0 0' : '0 0; 0 -9; 0 0'}
          dur="1.05s"
          repeatCount="indefinite"
        />

        {/* Pointer Arrow */}
        <polygon
          points={`${arrowX - 13},${arrowBaseY} ${arrowX + 13},${arrowBaseY} ${arrowX},${arrowTipY}`}
          fill="#FACC15"
          stroke="#0F172A"
          strokeWidth="3"
          strokeLinejoin="round"
        />

        {/* High-Contrast Callout Pill */}
        <rect
          x={clampedX - bubbleW / 2}
          y={bubbleY}
          width={bubbleW}
          height={bubbleH}
          rx="16"
          fill="#0F172A"
          fillOpacity="0.96"
          stroke="#FACC15"
          strokeWidth="3.5"
        />
        <text
          x={clampedX}
          y={sublabel ? bubbleY + 25 : bubbleY + bubbleH / 2 + 1}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#FDE047"
          fontSize="20"
          fontWeight="800"
          fontFamily="Fredoka, system-ui, sans-serif"
        >
          {label}
        </text>
        {sublabel && (
          <text
            x={clampedX}
            y={bubbleY + 48}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#E2E8F0"
            fontSize="14"
            fontWeight="600"
            fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
          >
            {sublabel}
          </text>
        )}
      </g>
    </svg>
  );
};

// ============================================================================
// Playable Interactive Game Tutorial Demo
// ============================================================================
export const TutorialDemoPanel: React.FC<TutorialDemoPanelProps> = ({
  onGoToPlay,
  onGoToCreate,
  soundEnabled,
}) => {
  const demoStageRef = useRef<PhaserStageHandle | null>(null);
  const swingTimerRef = useRef<number | null>(null);

  const [hintsEnabled, setHintsEnabled] = useState(true);
  const [demoTheme, setDemoTheme] = useState<StageThemeId>('carnival');
  const [demoRoundIdx, setDemoRoundIdx] = useState(0);
  const [demoTeams, setDemoTeams] = useState<StageTeamState[]>(() =>
    DEMO_PACK.teams.map((t) => ({ ...t, score: 0 }))
  );
  const [demoActiveTeam, setDemoActiveTeam] = useState(0);
  const [demoStep, setDemoStep] = useState<
    'READY_TO_SPIN' | 'SPINNING' | 'PICK_LETTER' | 'ROUND_SOLVED'
  >('READY_TO_SPIN');
  const [demoWedge, setDemoWedge] = useState<WheelWedgeConfig | null>(null);
  const [demoUsedLetters, setDemoUsedLetters] = useState<Set<string>>(() => new Set());
  const [demoRevealedLetters, setDemoRevealedLetters] = useState<string[]>([]);
  const [demoViewMode, setDemoViewMode] = useState<StageViewMode>('WHEEL_ACTIVE');
  const [demoSolvedBy, setDemoSolvedBy] = useState<string | undefined>(undefined);
  const [coachMessage, setCoachMessage] = useState(
    'Click the glowing SPIN button in the center of the wheel (or press Space) to take your first turn!'
  );

  // Tutorial progression milestones
  const [didSpin, setDidSpin] = useState(false);
  const [didConsonant, setDidConsonant] = useState(false);
  const [didVowel, setDidVowel] = useState(false);
  const [didSolve, setDidSolve] = useState(false);

  const currentDemoPuzzle = DEMO_PACK.puzzles[demoRoundIdx] ?? DEMO_PACK.puzzles[0];
  const activeDemoTeam = demoTeams[demoActiveTeam] ?? demoTeams[0];

  useEffect(() => {
    soundEngine.setEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    return () => {
      if (swingTimerRef.current !== null) window.clearTimeout(swingTimerRef.current);
    };
  }, []);

  const clearDemoSwingTimer = () => {
    if (swingTimerRef.current !== null) {
      window.clearTimeout(swingTimerRef.current);
      swingTimerRef.current = null;
    }
  };

  const resetDemoRound = useCallback((nextIdx: number, resetTutorial = false) => {
    clearDemoSwingTimer();
    const clamped =
      ((nextIdx % DEMO_PACK.puzzles.length) + DEMO_PACK.puzzles.length) %
      DEMO_PACK.puzzles.length;
    setDemoRoundIdx(clamped);
    setDemoUsedLetters(new Set());
    setDemoRevealedLetters([]);
    setDemoWedge(null);
    setDemoSolvedBy(undefined);
    setDemoStep('READY_TO_SPIN');
    setDemoViewMode('WHEEL_ACTIVE');
    if (resetTutorial) {
      setDemoTeams(DEMO_PACK.teams.map((t) => ({ ...t, score: 0 })));
      setDemoActiveTeam(0);
      setDidSpin(false);
      setDidConsonant(false);
      setDidVowel(false);
      setDidSolve(false);
      setHintsEnabled(true);
      setCoachMessage(
        'Click the glowing SPIN button in the center of the wheel (or press Space) to take your first turn!'
      );
    } else {
      setCoachMessage(
        `Round ${clamped + 1} is ready! Spin the wheel and play freely at your own pace.`
      );
    }
    demoStageRef.current?.swingToWheel(true);
  }, []);

  const demoUniqueLetters = useMemo(() => {
    const chars = currentDemoPuzzle.phrase.toUpperCase().match(/[A-Z]/g) ?? [];
    return Array.from(new Set(chars));
  }, [currentDemoPuzzle.phrase]);

  const unrevealedDemoLetters = useMemo(
    () => demoUniqueLetters.filter((l) => !demoRevealedLetters.includes(l)),
    [demoUniqueLetters, demoRevealedLetters]
  );

  // Pick the highest-frequency unrevealed consonant & vowel for smart "Click here!" hints
  const suggestedConsonant = useMemo(() => {
    const phrase = currentDemoPuzzle.phrase.toUpperCase();
    const candidates = unrevealedDemoLetters.filter(
      (l) => !VOWELS.has(l) && !demoUsedLetters.has(l)
    );
    if (candidates.length === 0) return null;
    return candidates.sort((a, b) => {
      const countA = phrase.split(a).length - 1;
      const countB = phrase.split(b).length - 1;
      return countB - countA;
    })[0];
  }, [currentDemoPuzzle.phrase, unrevealedDemoLetters, demoUsedLetters]);

  const suggestedVowel = useMemo(() => {
    const phrase = currentDemoPuzzle.phrase.toUpperCase();
    const candidates = unrevealedDemoLetters.filter(
      (l) => VOWELS.has(l) && !demoUsedLetters.has(l)
    );
    if (candidates.length === 0) return null;
    return candidates.sort((a, b) => {
      const countA = phrase.split(a).length - 1;
      const countB = phrase.split(b).length - 1;
      return countB - countA;
    })[0];
  }, [currentDemoPuzzle.phrase, unrevealedDemoLetters, demoUsedLetters]);

  const canBuyVowelNow =
    demoStep !== 'ROUND_SOLVED' &&
    demoStep !== 'SPINNING' &&
    (demoWedge?.type === 'FREE_LETTER' || activeDemoTeam.score >= 150);

  // Determine the active tutorial goal step
  const activeGoal: TutorialGoal = useMemo(() => {
    if (didSolve) return 'DONE';
    if (!didSpin || (demoStep === 'READY_TO_SPIN' && !didConsonant)) return 'SPIN';
    if (!didConsonant) return 'CONSONANT';
    if (!didVowel && suggestedVowel) {
      // If they somehow don't have 150 pts yet, guide them to spin for points first
      if (!canBuyVowelNow && demoStep === 'READY_TO_SPIN') return 'SPIN';
      if (!canBuyVowelNow && demoStep === 'PICK_LETTER') return 'CONSONANT';
      return 'VOWEL';
    }
    return 'SOLVE';
  }, [didSolve, didSpin, didConsonant, didVowel, suggestedVowel, canBuyVowelNow, demoStep]);

  const handleDemoSpin = useCallback(() => {
    if (demoStep !== 'READY_TO_SPIN' || demoViewMode !== 'WHEEL_ACTIVE') return;
    setDemoStep('SPINNING');
    setCoachMessage(`${activeDemoTeam.name} is spinning! Watch where the red pointer lands...`);
    demoStageRef.current?.triggerSpin();
  }, [demoStep, demoViewMode, activeDemoTeam.name]);

  const handleDemoSolve = useCallback(
    (bonus = 500) => {
      if (demoStep === 'ROUND_SOLVED') return;
      clearDemoSwingTimer();
      setDemoRevealedLetters(demoUniqueLetters);
      setDemoUsedLetters(new Set(demoUniqueLetters));
      setDemoStep('ROUND_SOLVED');
      setDemoSolvedBy(activeDemoTeam.name);
      setDidSolve(true);
      if (bonus > 0) {
        setDemoTeams((prev) =>
          prev.map((t, i) => (i === demoActiveTeam ? { ...t, score: t.score + bonus } : t))
        );
      }
      soundEngine.playRoundSolved();
      setCoachMessage(
        `Woohoo! ${activeDemoTeam.name} solved "${currentDemoPuzzle.phrase}" (+${bonus} pts)! You know how to run the show.`
      );
    },
    [demoStep, demoUniqueLetters, activeDemoTeam.name, demoActiveTeam, currentDemoPuzzle.phrase]
  );

  const handleDemoWrongGuess = useCallback(() => {
    if (demoStep === 'ROUND_SOLVED' || demoStep === 'SPINNING') return;
    const penalty = 200;
    const nextTeam = (demoActiveTeam + 1) % demoTeams.length;
    setDemoTeams((prev) =>
      prev.map((t, i) =>
        i === demoActiveTeam ? { ...t, score: Math.max(0, t.score - penalty) } : t
      )
    );
    soundEngine.playWrongGuess();
    demoStageRef.current?.triggerSympathizeAndDeduct(
      demoActiveTeam,
      penalty,
      'GOOD TRY!',
      `-${penalty} pts · ${demoTeams[nextTeam].name} is up next!`
    );
    setDemoActiveTeam(nextTeam);
    setDemoWedge(null);
    setDemoStep('READY_TO_SPIN');
    setCoachMessage(
      `Wrong Guess deducts 200 pts and passes the turn to ${demoTeams[nextTeam].name}. Spin the wheel to keep playing!`
    );
    demoStageRef.current?.swingToWheel(false);
  }, [demoStep, demoActiveTeam, demoTeams]);

  const handleDemoHintLetter = useCallback(() => {
    if (demoStep === 'ROUND_SOLVED' || unrevealedDemoLetters.length === 0) return;
    const hint = unrevealedDemoLetters[0];
    const nextRevealed = [...demoRevealedLetters, hint];
    setDemoRevealedLetters(nextRevealed);
    setDemoUsedLetters((prev) => new Set(prev).add(hint));
    soundEngine.playLetterHit(1);
    demoStageRef.current?.celebrateMascot(false);
    setCoachMessage(`Teacher Hint opened "${hint}" on the TV board for your class!`);
    if (nextRevealed.length >= demoUniqueLetters.length) {
      handleDemoSolve(0);
    }
  }, [
    demoStep,
    unrevealedDemoLetters,
    demoRevealedLetters,
    demoUniqueLetters.length,
    handleDemoSolve,
  ]);

  const handleDemoSpinComplete = useCallback(
    (wedge: WheelWedgeConfig) => {
      setDidSpin(true);
      setDemoWedge(wedge);

      if (wedge.type === 'OOPS_HALF') {
        soundEngine.playOopsOrBankrupt();
        const lost = Math.floor(activeDemoTeam.score / 2);
        const nextTeam = (demoActiveTeam + 1) % demoTeams.length;
        setDemoTeams((prev) =>
          prev.map((t, i) => (i === demoActiveTeam ? { ...t, score: t.score - lost } : t))
        );
        demoStageRef.current?.showCallout(
          'OOPS! -50%',
          `${activeDemoTeam.name} loses half! ${demoTeams[nextTeam].name} is up next!`,
          '#4C1D95',
          '#FDE047'
        );
        setDemoActiveTeam(nextTeam);
        setDemoStep('READY_TO_SPIN');
        setCoachMessage(
          `Landed on OOPS! -50% — that cuts points in half and passes the turn. Click SPIN again for ${demoTeams[nextTeam].name}!`
        );
        return;
      }

      if (wedge.type === 'SKIP_TURN') {
        soundEngine.playWrongGuess();
        const nextTeam = (demoActiveTeam + 1) % demoTeams.length;
        demoStageRef.current?.showCallout(
          'SKIP TURN!',
          `Points stay safe! ${demoTeams[nextTeam].name} is up next!`,
          '#CBD5E1',
          '#0F172A'
        );
        setDemoActiveTeam(nextTeam);
        setDemoStep('READY_TO_SPIN');
        setCoachMessage(
          `Landed on Skip Turn! Points stay safe and ${demoTeams[nextTeam].name} steps up — click SPIN again!`
        );
        return;
      }

      soundEngine.playBonusSparkle();
      demoStageRef.current?.showCallout(
        wedge.label,
        `${activeDemoTeam.name}: Pick a consonant on the board!`,
        wedge.color,
        wedge.textColor
      );
      setDemoStep('PICK_LETTER');
      const tipLetter = suggestedConsonant ?? 'S';
      setCoachMessage(
        `Awesome spin (${wedge.label})! Now click the glowing white consonant "${tipLetter}" on the board to reveal tiles and earn points.`
      );
      clearDemoSwingTimer();
      swingTimerRef.current = window.setTimeout(() => {
        demoStageRef.current?.swingToLetters();
      }, 650);
    },
    [activeDemoTeam, demoActiveTeam, demoTeams, suggestedConsonant]
  );

  const handleDemoLetterClick = useCallback(
    (letter: string) => {
      if (demoStep === 'ROUND_SOLVED' || demoStep === 'SPINNING') return;
      const upper = letter.toUpperCase();
      if (demoUsedLetters.has(upper)) return;

      const isVowel = VOWELS.has(upper);
      if (!isVowel && demoStep !== 'PICK_LETTER') return;
      if (isVowel && demoWedge?.type !== 'FREE_LETTER' && activeDemoTeam.score < 150) return;

      const occurrences = currentDemoPuzzle.phrase
        .toUpperCase()
        .split('')
        .filter((ch) => ch === upper).length;

      setDemoUsedLetters((prev) => new Set(prev).add(upper));

      if (isVowel) {
        setDidVowel(true);
        const cost = demoWedge?.type === 'FREE_LETTER' ? 0 : 150;
        if (cost > 0) {
          setDemoTeams((prev) =>
            prev.map((t, i) =>
              i === demoActiveTeam ? { ...t, score: Math.max(0, t.score - cost) } : t
            )
          );
          demoStageRef.current?.showScoreBurst(demoActiveTeam, -cost);
        }

        if (occurrences > 0) {
          const nextRevealed = Array.from(new Set([...demoRevealedLetters, upper]));
          setDemoRevealedLetters(nextRevealed);
          soundEngine.playLetterHit(occurrences);
          demoStageRef.current?.celebrateMascot(false);
          if (nextRevealed.length >= demoUniqueLetters.length) {
            handleDemoSolve(500);
            return;
          }
          setDemoStep('READY_TO_SPIN');
          setCoachMessage(
            `Bought "${upper}" for -${cost} pts! Now pretend a student guessed the phrase — click the glowing "Correctly Guessed (+500)" button below!`
          );
        } else {
          const nextTeam = (demoActiveTeam + 1) % demoTeams.length;
          soundEngine.playWrongGuess();
          demoStageRef.current?.showCallout(
            `NO "${upper}"`,
            `Turn passes to ${demoTeams[nextTeam].name}!`,
            '#334155',
            '#FFFFFF'
          );
          setDemoActiveTeam(nextTeam);
          setDemoStep('READY_TO_SPIN');
          setCoachMessage(
            `No "${upper}" in this puzzle! Turn moves to ${demoTeams[nextTeam].name} — you can spin again or click "Correctly Guessed (+500)" below.`
          );
          clearDemoSwingTimer();
          swingTimerRef.current = window.setTimeout(() => {
            demoStageRef.current?.swingToWheel(false);
          }, 900);
        }
        return;
      }

      // Consonant guess
      if (occurrences > 0) {
        setDidConsonant(true);
        const baseVal = demoWedge?.value && demoWedge.value > 0 ? demoWedge.value : 200;
        const earned =
          demoWedge?.type === 'DOUBLE_POINTS' ? occurrences * baseVal * 2 : occurrences * baseVal;
        const nextRevealed = Array.from(new Set([...demoRevealedLetters, upper]));
        const nextScore = activeDemoTeam.score + earned;

        setDemoRevealedLetters(nextRevealed);
        setDemoTeams((prev) =>
          prev.map((t, i) => (i === demoActiveTeam ? { ...t, score: t.score + earned } : t))
        );
        soundEngine.playLetterHit(occurrences);
        demoStageRef.current?.celebrateMascot(false);

        if (nextRevealed.length >= demoUniqueLetters.length) {
          handleDemoSolve(500);
          return;
        }

        setDemoStep('READY_TO_SPIN');

        // Smooth tutorial pacing: keep the A-Z board open right away if the player
        // just unlocked paid vowels so they can tap a glowing yellow vowel next!
        if (!didVowel && nextScore >= 150 && suggestedVowel) {
          setCoachMessage(
            `Boom! ${occurrences} "${upper}" revealed (+${earned} pts)! Now try buying a yellow vowel — click "${suggestedVowel}" (-150 pts) right on the board!`
          );
        } else {
          setCoachMessage(
            `Nice! ${occurrences} "${upper}" revealed (+${earned} pts)! Spin again or click "Correctly Guessed (+500)" below to solve.`
          );
          clearDemoSwingTimer();
          swingTimerRef.current = window.setTimeout(() => {
            demoStageRef.current?.swingToWheel(false);
          }, 1100);
        }
      } else {
        const nextTeam = (demoActiveTeam + 1) % demoTeams.length;
        soundEngine.playWrongGuess();
        demoStageRef.current?.sympathizeMascot();
        demoStageRef.current?.showCallout(
          `NO "${upper}"`,
          `Good try! ${demoTeams[nextTeam].name} is up next!`,
          '#334155',
          '#FFFFFF'
        );
        setDemoActiveTeam(nextTeam);
        setDemoStep('READY_TO_SPIN');
        setCoachMessage(
          `No "${upper}" on the board! Your score stays safe and ${demoTeams[nextTeam].name} spins next.`
        );
        clearDemoSwingTimer();
        swingTimerRef.current = window.setTimeout(() => {
          demoStageRef.current?.swingToWheel(false);
        }, 950);
      }
    },
    [
      demoStep,
      demoUsedLetters,
      demoWedge,
      activeDemoTeam,
      currentDemoPuzzle.phrase,
      demoActiveTeam,
      demoRevealedLetters,
      demoUniqueLetters.length,
      handleDemoSolve,
      demoTeams,
      didVowel,
      suggestedVowel,
    ]
  );

  // Keyboard shortcuts inside the live Demo game
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleDemoSpin();
      } else if (e.code === 'Tab') {
        e.preventDefault();
        if (demoStep === 'SPINNING' || demoStep === 'ROUND_SOLVED') return;
        if (demoViewMode === 'WHEEL_ACTIVE') {
          demoStageRef.current?.swingToLetters();
        } else {
          demoStageRef.current?.swingToWheel(false);
        }
      } else if (/^[a-zA-Z]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        handleDemoLetterClick(e.key.toUpperCase());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDemoSpin, handleDemoLetterClick, demoStep, demoViewMode]);

  const demoStageState: StageStatePayload = useMemo(
    () => ({
      packTitle: `${DEMO_PACK.title} · Tutorial`,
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
      canSpin: demoStep === 'READY_TO_SPIN' && demoViewMode === 'WHEEL_ACTIVE',
      canPickConsonant: demoStep === 'PICK_LETTER',
      canPickVowel: canBuyVowelNow,
      canToggleStageView: demoStep !== 'SPINNING' && demoStep !== 'ROUND_SOLVED',
      freeVowels: false,
      vowelCost: 150,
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
      canBuyVowelNow,
    ]
  );

  const noopMenuCallbacks: HostMenuOverlayCallbacks = useMemo(
    () => ({
      onToggleOpen: () => {},
      onClose: () => {},
      onSelectTheme: setDemoTheme,
      onPreviousRound: () => resetDemoRound(demoRoundIdx - 1),
      onNextRound: () => resetDemoRound(demoRoundIdx + 1),
      onAwardSolve: () => handleDemoSolve(500),
      onRevealHintLetter: handleDemoHintLetter,
      onToggleClue: () => {},
      onToggleStageView: () => {},
      onSelectTeam: setDemoActiveTeam,
      onAdjustTeamScore: () => {},
      onResetScores: () => resetDemoRound(0, true),
      onToggleRequireSpin: () => {},
      onToggleSound: () => {},
      onToggleFullscreen: () => {},
      onOpenJsonPicker: () => {},
      onBackToCreate: onGoToCreate,
    }),
    [demoRoundIdx, handleDemoHintLetter, handleDemoSolve, onGoToCreate, resetDemoRound]
  );

  // Compute exact synchronized "Click here!" overlay pointer on the 1280x720 game stage
  const stagePointer = useMemo<StagePointerOverlayProps>(() => {
    const hidden: StagePointerOverlayProps = {
      visible: false,
      targetX: WHEEL_HUB_X,
      targetY: WHEEL_HUB_Y,
      shape: 'circle',
      label: '',
    };

    if (!hintsEnabled || demoStep === 'SPINNING' || demoStep === 'ROUND_SOLVED') {
      return hidden;
    }

    if (activeGoal === 'SPIN' && demoViewMode === 'WHEEL_ACTIVE') {
      return {
        visible: true,
        targetX: WHEEL_HUB_X,
        targetY: WHEEL_HUB_Y,
        shape: 'circle',
        label: 'CLICK HERE TO SPIN!',
        sublabel: 'Tap the wheel hub or press Space',
      };
    }

    if (activeGoal === 'CONSONANT' && demoViewMode === 'LETTERS_ACTIVE' && suggestedConsonant) {
      const coords = getLetterStageCoords(suggestedConsonant);
      if (coords) {
        const hits = currentDemoPuzzle.phrase.toUpperCase().split(suggestedConsonant).length - 1;
        return {
          visible: true,
          targetX: coords.x,
          targetY: coords.y,
          shape: 'rect',
          ringW: LETTER_TILE_W + 10,
          ringH: LETTER_TILE_H + 10,
          label: `CLICK "${suggestedConsonant}" HERE!`,
          sublabel: hits > 1 ? `Hidden ${hits} times — earn ${hits}× points!` : 'Earns wheel points & keeps your turn',
        };
      }
    }

    if (activeGoal === 'VOWEL') {
      if (demoViewMode === 'WHEEL_ACTIVE') {
        return {
          visible: true,
          targetX: LETTERS_CUE_X,
          targetY: LETTERS_CUE_Y,
          shape: 'rect',
          ringW: 156,
          ringH: 50,
          label: 'CLICK HERE FOR VOWELS!',
          sublabel: 'Open the A–Z board to buy a vowel',
        };
      }
      if (demoViewMode === 'LETTERS_ACTIVE' && suggestedVowel && canBuyVowelNow) {
        const coords = getLetterStageCoords(suggestedVowel);
        if (coords) {
          return {
            visible: true,
            targetX: coords.x,
            targetY: coords.y,
            shape: 'rect',
            ringW: LETTER_TILE_W + 10,
            ringH: LETTER_TILE_H + 10,
            label: `BUY VOWEL "${suggestedVowel}" HERE!`,
            sublabel: 'Costs 150 pts · Locks when under 150',
          };
        }
      }
    }

    if (activeGoal === 'SOLVE') {
      return {
        visible: true,
        targetX: 250,
        targetY: 706,
        shape: 'none',
        label: 'NOW SOLVE BELOW!',
        sublabel: 'Click "Correctly Guessed (+500)" right under the stage',
      };
    }

    return hidden;
  }, [
    hintsEnabled,
    demoStep,
    activeGoal,
    demoViewMode,
    suggestedConsonant,
    suggestedVowel,
    canBuyVowelNow,
    currentDemoPuzzle.phrase,
  ]);

  const highlightSolveButton =
    hintsEnabled && activeGoal === 'SOLVE' && demoStep !== 'ROUND_SOLVED' && demoStep !== 'SPINNING';

  const milestones = [
    { id: 'SPIN', label: '1. Spin', done: didSpin },
    { id: 'CONSONANT', label: '2. Consonant', done: didConsonant },
    { id: 'VOWEL', label: '3. Buy Vowel', done: didVowel },
    { id: 'SOLVE', label: '4. Solve', done: didSolve },
  ];

  return (
    <div className="relative flex-1 overflow-x-hidden">
      {/* Subtle Ambient Studio Glow */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 -top-16 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="absolute right-0 top-28 h-64 w-64 rounded-full bg-indigo-500/12 blur-3xl" />
      </div>

      <main className="relative z-10 mx-auto w-full max-w-[1120px] px-4 sm:px-6 pt-2 sm:pt-4 space-y-4 pb-[max(7.5rem,calc(env(safe-area-inset-bottom)+6.5rem))]">
        {/* Compact Live Professor Hoot Coach HUD */}
        <section className="rounded-3xl bg-slate-900/85 backdrop-blur-md border border-white/10 shadow-xl shadow-slate-950/60 p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
            <div className="flex items-center gap-3.5 min-w-0">
              <img
                src={MASCOT_OWL_URL}
                alt="Professor Hoot Tutorial Coach"
                className="w-12 h-12 rounded-2xl ring-2 ring-amber-400/70 shadow-[0_0_20px_rgba(250,204,21,0.2)] object-cover shrink-0 bg-slate-950"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-amber-300 flex items-center gap-2 flex-wrap">
                  <span>Interactive Game Tutorial</span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-slate-400 tabular-nums">
                    Round {demoRoundIdx + 1} of {DEMO_PACK.puzzles.length}
                  </span>
                </p>
                <p className="text-sm sm:text-base font-semibold text-white leading-snug mt-0.5">
                  {coachMessage}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setHintsEnabled((prev) => !prev)}
                className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${TOUCH_PRESS} ${
                  hintsEnabled
                    ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                    : 'bg-slate-950/80 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {hintsEnabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{hintsEnabled ? 'Hints On' : 'Hints Off'}</span>
              </button>

              <button
                type="button"
                onClick={() => resetDemoRound(0, true)}
                className={`min-h-[40px] px-3.5 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-white/10 text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${TOUCH_PRESS}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restart</span>
              </button>
            </div>
          </div>

          {/* 4-Step Live Checklist + Stage Theme Quick-Swap */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/8 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {milestones.map((m) => {
                const isCurrent = activeGoal === m.id && !m.done;
                return (
                  <span
                    key={m.id}
                    className={`flex items-center gap-1.5 font-semibold transition-colors ${
                      m.done
                        ? 'text-emerald-300'
                        : isCurrent
                        ? 'text-amber-300'
                        : 'text-slate-500'
                    }`}
                  >
                    <span
                      className={`h-4 w-4 rounded-full flex items-center justify-center text-[10px] ${
                        m.done
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : isCurrent
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'bg-slate-800 text-slate-500'
                      }`}
                    >
                      {m.done ? <Check className="w-3 h-3 stroke-[3]" /> : '•'}
                    </span>
                    <span>{m.label}</span>
                  </span>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 mr-1">Theme:</span>
              {(Object.keys(STAGE_THEMES) as StageThemeId[]).map((tId) => (
                <button
                  key={tId}
                  type="button"
                  onClick={() => setDemoTheme(tId)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    demoTheme === tId
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-950/90 border border-white/8 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {STAGE_THEMES[tId].name.split(' ')[0]}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Live Playable 16:9 Game Stage with Synchronized "Click Here!" Tutorial Overlay */}
        <section
          aria-label="Playable Interactive Game Demo"
          className="relative rounded-3xl overflow-hidden border-2 border-amber-400/35 bg-slate-950 shadow-[0_24px_64px_rgba(0,0,0,0.7)] aspect-video w-full"
        >
          <PhaserStage
            ref={demoStageRef}
            stageState={demoStageState}
            hideHostMenuButton={true}
            onSpinComplete={handleDemoSpinComplete}
            onWheelHubClick={handleDemoSpin}
            onLetterClick={handleDemoLetterClick}
            onTeamPodiumClick={(idx) => setDemoActiveTeam(idx)}
            onNextRoundClick={() => resetDemoRound(demoRoundIdx + 1)}
            onToggleStageViewClick={() => {
              if (demoStep === 'SPINNING' || demoStep === 'ROUND_SOLVED') return;
              if (demoViewMode === 'WHEEL_ACTIVE') {
                demoStageRef.current?.swingToLetters();
              } else {
                demoStageRef.current?.swingToWheel(false);
              }
            }}
            onStageViewModeChange={setDemoViewMode}
            hostMenuCallbacks={noopMenuCallbacks}
          />

          <StagePointerOverlay {...stagePointer} />
        </section>

        {/* Teacher Host Controls Bar (With Live "Click Here!" Pointer for Step 4) */}
        <section className="rounded-3xl bg-slate-900/85 backdrop-blur-md border border-white/10 shadow-xl shadow-slate-950/60 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            {demoStep === 'ROUND_SOLVED' ? (
              <button
                type="button"
                onClick={() => resetDemoRound(demoRoundIdx + 1)}
                className={`min-h-[46px] px-5 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 text-slate-950 font-display font-bold text-sm flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-[0_0_24px_rgba(250,204,21,0.3)] ${TOUCH_PRESS}`}
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {demoRoundIdx + 1 < DEMO_PACK.puzzles.length
                    ? 'Play Demo Round 2'
                    : 'Play Round 1 Again'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <>
                <div className="relative">
                  {highlightSolveButton && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-11 left-1/2 -translate-x-1/2 z-30 whitespace-nowrap animate-bounce"
                    >
                      <span className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3 py-1 font-display font-bold text-xs text-slate-950 shadow-[0_6px_20px_rgba(250,204,21,0.45)]">
                        Click here to Solve! ↓
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDemoSolve(500)}
                    className={`min-h-[46px] px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm flex items-center gap-2 cursor-pointer whitespace-nowrap ${TOUCH_PRESS} ${
                      highlightSolveButton
                        ? 'ring-3 ring-amber-300 shadow-[0_0_28px_rgba(52,211,153,0.55)]'
                        : ''
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Correctly Guessed (+500)</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={demoStep === 'SPINNING'}
                  onClick={handleDemoWrongGuess}
                  className={`min-h-[46px] px-4 rounded-2xl bg-rose-600/90 hover:bg-rose-500 disabled:opacity-40 text-white font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${TOUCH_PRESS}`}
                >
                  <XCircle className="w-4 h-4" />
                  <span>Wrong (-200)</span>
                </button>

                <button
                  type="button"
                  disabled={unrevealedDemoLetters.length === 0}
                  onClick={handleDemoHintLetter}
                  className={`min-h-[46px] px-4 rounded-2xl bg-slate-950/90 hover:bg-slate-800 border border-white/10 disabled:opacity-40 text-sky-200 font-semibold text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${TOUCH_PRESS}`}
                >
                  <Lightbulb className="w-4 h-4 text-sky-400" />
                  <span>Reveal Hint</span>
                </button>
              </>
            )}
          </div>

          {/* Ready-to-Play Studio Shortcuts */}
          <div className="flex flex-wrap items-center gap-2 border-t lg:border-t-0 pt-3 lg:pt-0 border-white/8">
            <button
              type="button"
              onClick={onGoToCreate}
              className={`min-h-[44px] px-4 rounded-2xl bg-slate-950/90 hover:bg-slate-800 border border-white/10 text-slate-200 text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${TOUCH_PRESS}`}
            >
              <SlidersHorizontal className="w-4 h-4 text-slate-400" />
              <span>Customize Game</span>
            </button>
            <button
              type="button"
              onClick={onGoToPlay}
              className={`min-h-[44px] px-5 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 text-slate-950 font-display font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-[0_0_20px_rgba(250,204,21,0.28)] ${TOUCH_PRESS}`}
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Start Real Show</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};
