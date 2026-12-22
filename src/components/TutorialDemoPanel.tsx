import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
  BookOpen,
  Gamepad2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Sparkles,
  Check,
  CheckCircle2,
  XCircle,
  Lightbulb,
  Play,
  ArrowRight,
  Keyboard,
  Monitor,
} from 'lucide-react';

interface TutorialDemoPanelProps {
  onGoToPlay: () => void;
  onGoToCreate: () => void;
  soundEnabled: boolean;
}

type TutorialMode = 'rules' | 'demo';

const SURFACE_CARD =
  'rounded-2xl bg-slate-900/92 border border-slate-800/90 shadow-xl shadow-slate-950/60';
const TOUCH_PRESS =
  'select-none touch-manipulation active:scale-[0.97] transition-all duration-150';

const DEMO_PACK: GamePack = {
  schemaVersion: 1,
  title: 'Tryout Demo Show',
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

interface MiniWedge {
  id: string;
  label: string;
  color: string;
  textColor: string;
  strokeColor: string;
  summary: string;
  type: 'POINTS' | 'FREE_LETTER' | 'DOUBLE_POINTS' | 'OOPS_HALF' | 'SKIP_TURN';
}

const MINI_WHEEL_WEDGES: MiniWedge[] = [
  {
    id: 'mw-1',
    label: '200',
    color: '#EF4444',
    textColor: '#FFFFFF',
    strokeColor: '#0F172A',
    type: 'POINTS',
    summary: 'Points! Earn 200 pts for every matching consonant you reveal on the board.',
  },
  {
    id: 'mw-2',
    label: 'FREE LETTER',
    color: '#EC4899',
    textColor: '#FFFFFF',
    strokeColor: '#0F172A',
    type: 'FREE_LETTER',
    summary: 'Free Letter! Pick any letter safely — even a vowel costs 0 points!',
  },
  {
    id: 'mw-3',
    label: '350',
    color: '#10B981',
    textColor: '#FFFFFF',
    strokeColor: '#0F172A',
    type: 'POINTS',
    summary: 'Big Points! Earn 350 pts for each matching consonant on the board.',
  },
  {
    id: 'mw-4',
    label: 'OOPS! -50%',
    color: '#4C1D95',
    textColor: '#FDE047',
    strokeColor: '#0F172A',
    type: 'OOPS_HALF',
    summary: 'Oops! Your team loses half its points and the turn passes to the next team.',
  },
  {
    id: 'mw-5',
    label: 'STAR x2',
    color: '#F59E0B',
    textColor: '#0F172A',
    strokeColor: '#FFFFFF',
    type: 'DOUBLE_POINTS',
    summary: 'Star x2! Doubles the points you earn on your next matching consonant!',
  },
  {
    id: 'mw-6',
    label: 'SKIP TURN',
    color: '#CBD5E1',
    textColor: '#0F172A',
    strokeColor: '#FFFFFF',
    type: 'SKIP_TURN',
    summary: 'Skip Turn! Your points stay completely safe, and the next team spins.',
  },
];

// ============================================================================
// Step 1 Widget: Glowing Studio Mini Spinning Wheel
// ============================================================================
const InteractiveMiniWheel: React.FC = () => {
  const [rotationDeg, setRotationDeg] = useState(18);
  const [spinning, setSpinning] = useState(false);
  const [landed, setLanded] = useState<MiniWedge | null>(null);
  const rafRef = useRef<number | null>(null);
  const rotRef = useRef(18);
  const velRef = useRef(0);
  const lastPegRef = useRef(0);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const spinMiniWheel = () => {
    if (spinning) return;
    setSpinning(true);
    setLanded(null);
    velRef.current = 18 + Math.random() * 10;

    const sliceDeg = 360 / MINI_WHEEL_WEDGES.length;
    const step = () => {
      rotRef.current += velRef.current;
      velRef.current *= 0.978;

      const norm = ((-rotRef.current % 360) + 360) % 360;
      const peg = Math.floor(norm / sliceDeg);
      if (peg !== lastPegRef.current) {
        lastPegRef.current = peg;
        soundEngine.playPegTick(Math.min(1, velRef.current / 20));
      }

      setRotationDeg(rotRef.current % 360);

      if (velRef.current <= 0.12) {
        setSpinning(false);
        const finalNorm = ((-rotRef.current % 360) + 360) % 360;
        const idx = Math.floor(finalNorm / sliceDeg) % MINI_WHEEL_WEDGES.length;
        const result = MINI_WHEEL_WEDGES[idx];
        setLanded(result);
        if (result.type === 'OOPS_HALF' || result.type === 'SKIP_TURN') {
          soundEngine.playOopsOrBankrupt();
        } else {
          soundEngine.playBonusSparkle();
        }
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  };

  const cx = 148;
  const cy = 148;
  const radius = 114;
  const sliceDeg = 360 / MINI_WHEEL_WEDGES.length;

  const bulbs = useMemo(
    () =>
      Array.from({ length: 16 }, (_, idx) => {
        const rad = ((idx * (360 / 16) - 90) * Math.PI) / 180;
        return {
          idx,
          x: cx + Math.cos(rad) * (radius + 9),
          y: cy + Math.sin(rad) * (radius + 9),
        };
      }),
    []
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
      <div className="md:col-span-5 flex justify-center">
        <svg
          viewBox="0 0 296 296"
          className="w-64 h-64 sm:w-72 sm:h-72 drop-shadow-[0_0_32px_rgba(250,204,21,0.24)] select-none"
          role="img"
          aria-label="Interactive practice wheel"
        >
          <circle cx={cx} cy={cy} r={radius + 26} fill="#FACC15" opacity={0.07} />
          <circle cx={cx} cy={cy} r={radius + 17} fill="#0F172A" stroke="#FACC15" strokeWidth={4.5} />
          {bulbs.map((b) => (
            <circle
              key={b.idx}
              cx={b.x}
              cy={b.y}
              r={3.6}
              fill={b.idx % 2 === 0 ? '#FEF08A' : '#F59E0B'}
            />
          ))}
          <g transform={`rotate(${rotationDeg.toFixed(1)} ${cx} ${cy})`}>
            {MINI_WHEEL_WEDGES.map((w, idx) => {
              const startDeg = idx * sliceDeg - 90;
              const endDeg = (idx + 1) * sliceDeg - 90;
              const midDeg = startDeg + sliceDeg / 2;
              const sr = (startDeg * Math.PI) / 180;
              const er = (endDeg * Math.PI) / 180;
              const mr = (midDeg * Math.PI) / 180;
              const x1 = cx + Math.cos(sr) * radius;
              const y1 = cy + Math.sin(sr) * radius;
              const x2 = cx + Math.cos(er) * radius;
              const y2 = cy + Math.sin(er) * radius;
              const lx = cx + Math.cos(mr) * 72;
              const ly = cy + Math.sin(mr) * 72;
              return (
                <g key={w.id}>
                  <path
                    d={`M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${radius} ${radius} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`}
                    fill={w.color}
                    stroke="#FFFFFF"
                    strokeWidth={2.5}
                  />
                  <text
                    x={lx}
                    y={ly}
                    textAnchor="middle"
                    dominantBaseline="central"
                    transform={`rotate(${midDeg.toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)})`}
                    fill={w.textColor}
                    stroke={w.strokeColor}
                    strokeWidth={3}
                    paintOrder="stroke"
                    fontSize={w.label.length > 7 ? 10 : 14}
                    fontWeight={800}
                    fontFamily="Fredoka, system-ui, sans-serif"
                  >
                    {w.label}
                  </text>
                </g>
              );
            })}
          </g>
          <circle cx={cx} cy={cy} r={28} fill="#FACC15" stroke="#FFFFFF" strokeWidth={3.5} />
          <text
            x={cx}
            y={cy}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#0F172A"
            fontSize={12}
            fontWeight={800}
            fontFamily="Fredoka, system-ui, sans-serif"
          >
            SPIN!
          </text>
          <polygon
            points={`${cx - 12},12 ${cx + 12},12 ${cx},40`}
            fill="#EF4444"
            stroke="#FFFFFF"
            strokeWidth={2.5}
          />
        </svg>
      </div>

      <div className="md:col-span-7 space-y-5 text-center md:text-left">
        <div className="space-y-2">
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Every classroom turn starts with a spin. The pointer decides how many points each
            matching consonant is worth—or triggers a fun bonus or surprise wedge.
          </p>
        </div>

        <button
          type="button"
          onClick={spinMiniWheel}
          disabled={spinning}
          className={`min-h-[48px] px-7 rounded-xl bg-gradient-to-b from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 disabled:opacity-60 text-slate-950 font-display font-bold text-base shadow-[0_0_24px_rgba(250,204,21,0.3)] cursor-pointer ${TOUCH_PRESS}`}
        >
          {spinning ? 'Spinning...' : 'Give It a Practice Spin!'}
        </button>

        <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/90 border border-slate-800 min-h-[96px] flex flex-col justify-center">
          {landed ? (
            <>
              <p className="font-display font-bold text-lg text-amber-300">
                Landed on {landed.label}
              </p>
              <p className="text-sm text-slate-200 mt-1 leading-relaxed">{landed.summary}</p>
            </>
          ) : (
            <p className="text-sm text-slate-400 leading-relaxed">
              Press <strong className="text-slate-200">Give It a Practice Spin!</strong> to hear
              the wheel pegs tick and test how different slices affect a turn.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Step 2 Widget: Consonant Guessing TV Board Sandbox
// ============================================================================
const InteractiveConsonantLesson: React.FC = () => {
  const phrase = 'HAPPY DOG';
  const [revealed, setRevealed] = useState<string[]>(['H']);
  const [missed, setMissed] = useState<string[]>([]);
  const [score, setScore] = useState(0);
  const [feedback, setFeedback] = useState(
    'Imagine you just spun 200 pts! Tap a consonant below (try P for a double hit) to see how scoring multiplies.'
  );

  const tryConsonant = (letter: string) => {
    if (revealed.includes(letter) || missed.includes(letter)) return;
    const count = phrase.split('').filter((c) => c === letter).length;
    if (count > 0) {
      const earned = count * 200;
      setRevealed((prev) => [...prev, letter]);
      setScore((prev) => prev + earned);
      soundEngine.playLetterHit(count);
      setFeedback(
        `Nice pick! "${letter}" appears ${count} ${count === 1 ? 'time' : 'times'} — you earn ${count} × 200 = +${earned} pts and keep your turn!`
      );
    } else {
      setMissed((prev) => [...prev, letter]);
      soundEngine.playWrongGuess();
      setFeedback(
        `No "${letter}" on the board! Your score stays safe, and the turn moves to the next classroom team.`
      );
    }
  };

  const reset = () => {
    setRevealed(['H']);
    setMissed([]);
    setScore(0);
    setFeedback('Board reset! Try tapping P (+400 pts!) or M to practice a miss.');
  };

  return (
    <div className="space-y-5">
      {/* Illuminated Classroom TV Board */}
      <div className="rounded-2xl bg-slate-950 border-2 border-amber-400/55 p-5 shadow-[0_0_28px_rgba(250,204,21,0.12)] flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="space-y-2 flex-1">
          <p className="text-xs font-display font-bold text-amber-300 text-center tracking-wide">
            Friendly Animal
          </p>
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-center">
            {phrase.split('').map((ch, idx) =>
              ch === ' ' ? (
                <span key={idx} className="w-3 sm:w-5" />
              ) : (
                <span
                  key={idx}
                  className={`w-10 h-12 sm:w-11 sm:h-13 rounded-lg font-display font-bold text-xl sm:text-2xl flex items-center justify-center transition-all duration-200 ${
                    revealed.includes(ch)
                      ? 'bg-white text-slate-950 border-b-4 border-emerald-400 shadow-md scale-105'
                      : 'bg-sky-950 text-amber-300/35 border-b-4 border-sky-800'
                  }`}
                >
                  {revealed.includes(ch) ? ch : '★'}
                </span>
              )
            )}
          </div>
        </div>

        <div className="sm:border-l sm:border-slate-800 sm:pl-6 text-center sm:text-right shrink-0">
          <span className="block text-xs font-semibold text-slate-400">Practice Score</span>
          <span className="font-mono font-bold text-3xl text-amber-300 tabular-nums">{score}</span>
        </div>
      </div>

      {/* Tactile Game-Show Consonant Keycaps */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {['P', 'D', 'G', 'Y', 'M', 'T', 'S'].map((letter) => {
          const isHit = revealed.includes(letter);
          const isMiss = missed.includes(letter);
          return (
            <button
              key={letter}
              type="button"
              disabled={isHit || isMiss}
              onClick={() => tryConsonant(letter)}
              className={`w-13 h-13 rounded-xl font-display font-bold text-xl border-2 cursor-pointer ${TOUCH_PRESS} ${
                isHit
                  ? 'bg-emerald-900/80 border-emerald-400 text-emerald-200 cursor-default'
                  : isMiss
                  ? 'bg-slate-800/60 border-slate-700 text-slate-500 line-through cursor-default opacity-60'
                  : 'bg-white hover:bg-sky-50 border-sky-400 text-slate-950 shadow-md hover:-translate-y-0.5'
              }`}
            >
              {letter}
            </button>
          );
        })}
        <button
          type="button"
          onClick={reset}
          className={`h-13 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${TOUCH_PRESS}`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>

      <p className="text-sm text-sky-100 bg-sky-950/60 border border-sky-500/35 rounded-xl px-4 py-3.5 leading-relaxed">
        {feedback}
      </p>
    </div>
  );
};

// ============================================================================
// Step 3 Widget: Paid Vowels & Clean Disabled Lock Trainer
// ============================================================================
const InteractiveVowelLesson: React.FC = () => {
  const phrase = 'HAPPY DOG';
  const [teamScore, setTeamScore] = useState(250);
  const [revealed, setRevealed] = useState<string[]>(['H', 'P', 'D', 'G', 'Y']);
  const [usedVowels, setUsedVowels] = useState<string[]>([]);
  const [feedback, setFeedback] = useState(
    'Your team has 250 pts! Tap a yellow vowel (A or O) to buy it for 150 pts—then watch remaining vowels cleanly disable once you drop under 150.'
  );

  const canAfford = teamScore >= 150;

  const buyVowel = (v: string) => {
    if (!canAfford || usedVowels.includes(v)) return;
    setTeamScore((prev) => Math.max(0, prev - 150));
    setUsedVowels((prev) => [...prev, v]);
    const count = phrase.split('').filter((c) => c === v).length;
    if (count > 0) {
      setRevealed((prev) => [...prev, v]);
      soundEngine.playLetterHit(count);
      setFeedback(
        `Bought "${v}" for -150 pts! Vowels help reveal the word without earning wheel points. Now with ${teamScore - 150} pts left, the remaining vowels lock cleanly.`
      );
    } else {
      soundEngine.playWrongGuess();
      setFeedback(
        `Bought "${v}" for -150 pts, but "${v}" isn't in HAPPY DOG! Turn passes to the next team.`
      );
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-slate-950 border-2 border-amber-400/55 p-5 shadow-[0_0_28px_rgba(250,204,21,0.12)] flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-center flex-1">
          {phrase.split('').map((ch, idx) =>
            ch === ' ' ? (
              <span key={idx} className="w-3 sm:w-5" />
            ) : (
              <span
                key={idx}
                className={`w-10 h-12 sm:w-11 sm:h-13 rounded-lg font-display font-bold text-xl sm:text-2xl flex items-center justify-center ${
                  revealed.includes(ch)
                    ? 'bg-white text-slate-950 border-b-4 border-amber-400 shadow-md'
                    : 'bg-slate-900 text-amber-300/45 border-b-4 border-slate-700'
                }`}
              >
                {revealed.includes(ch) ? ch : '?'}
              </span>
            )
          )}
        </div>

        <div className="flex items-center gap-4 sm:border-l sm:border-slate-800 sm:pl-6 shrink-0">
          <div className="text-right">
            <span className="block text-xs font-semibold text-slate-400">Team Score</span>
            <span className="font-mono font-bold text-3xl text-amber-300 tabular-nums">
              {teamScore}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setTeamScore(250);
              setRevealed(['H', 'P', 'D', 'G', 'Y']);
              setUsedVowels([]);
              setFeedback('Score refilled to 250 pts! Yellow vowels are enabled again.');
            }}
            className={`min-h-[44px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold cursor-pointer whitespace-nowrap ${TOUCH_PRESS}`}
          >
            Refill 250 pts
          </button>
        </div>
      </div>

      {/* Vowel Tiles: Golden when affordable, muted disabled slate when locked */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {['A', 'E', 'I', 'O', 'U'].map((v) => {
          const isUsed = usedVowels.includes(v);
          const isDisabled = isUsed || !canAfford;
          return (
            <button
              key={v}
              type="button"
              disabled={isDisabled}
              onClick={() => buyVowel(v)}
              className={`w-14 h-13 rounded-xl font-display font-bold text-2xl border-2 ${TOUCH_PRESS} ${
                isUsed
                  ? 'bg-emerald-900/80 border-emerald-400 text-emerald-200 cursor-default'
                  : !canAfford
                  ? 'bg-slate-800/80 border-slate-600 text-slate-400 opacity-55 cursor-not-allowed'
                  : 'bg-amber-400 hover:bg-amber-300 border-amber-200 text-slate-950 shadow-[0_0_16px_rgba(250,204,21,0.28)] cursor-pointer hover:-translate-y-0.5'
              }`}
            >
              {v}
            </button>
          );
        })}
      </div>

      <p className="text-sm text-amber-100 bg-amber-950/45 border border-amber-400/35 rounded-xl px-4 py-3.5 leading-relaxed">
        {feedback}
      </p>
    </div>
  );
};

// ============================================================================
// Step 4 Widget: Special & Surprise Wedges Simulator
// ============================================================================
const InteractiveSpecialWedges: React.FC = () => {
  const [selectedId, setSelectedId] = useState<string>('star');

  const cards = [
    {
      id: 'star',
      label: 'STAR x2',
      chipClass: 'bg-amber-400 text-slate-950',
      resultScore: 800,
      deltaLabel: '2× next hit',
      deltaClass: 'text-emerald-300',
      text: 'Doubles the points earned on your team’s next matching consonant!',
      sound: () => soundEngine.playBonusSparkle(),
    },
    {
      id: 'free',
      label: 'FREE LETTER',
      chipClass: 'bg-pink-500 text-white',
      resultScore: 600,
      deltaLabel: 'Free vowel + bonus',
      deltaClass: 'text-emerald-300',
      text: 'Pick ANY letter safely—even a vowel costs 0 points, plus bonus points on a match!',
      sound: () => soundEngine.playBonusSparkle(),
    },
    {
      id: 'oops',
      label: 'OOPS! -50%',
      chipClass: 'bg-violet-900 text-yellow-300 ring-1 ring-yellow-300/50',
      resultScore: 200,
      deltaLabel: '-50% points',
      deltaClass: 'text-amber-300',
      text: 'Kid-friendly twist! Cuts the team’s points in half instead of wiping them to zero.',
      sound: () => soundEngine.playOopsOrBankrupt(),
    },
    {
      id: 'skip',
      label: 'SKIP TURN',
      chipClass: 'bg-slate-300 text-slate-950',
      resultScore: 400,
      deltaLabel: 'Points stay safe',
      deltaClass: 'text-sky-300',
      text: 'Your score stays completely safe, and the next classroom team gets a spin.',
      sound: () => soundEngine.playWrongGuess(),
    },
    {
      id: 'bankrupt',
      label: 'BANKRUPT',
      chipClass: 'bg-slate-800 text-rose-300 ring-1 ring-rose-400/50',
      resultScore: 0,
      deltaLabel: 'Reset to 0',
      deltaClass: 'text-rose-300',
      text: 'Classic elementary challenge! Resets the team’s points to 0 and passes the turn.',
      sound: () => soundEngine.playOopsOrBankrupt(),
    },
  ];

  const activeCard = cards.find((c) => c.id === selectedId) ?? cards[0];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {cards.map((card) => {
          const active = card.id === selectedId;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => {
                setSelectedId(card.id);
                card.sound();
              }}
              className={`min-h-[60px] p-3 rounded-xl border-2 flex items-center justify-center cursor-pointer ${TOUCH_PRESS} ${
                active
                  ? 'border-amber-400 bg-amber-400/12 shadow-[0_0_20px_rgba(250,204,21,0.18)]'
                  : 'border-slate-800 bg-slate-950/80 hover:border-slate-600'
              }`}
            >
              <span
                className={`px-2.5 py-1 rounded-lg font-display font-bold text-xs tracking-wide whitespace-nowrap ${card.chipClass}`}
              >
                {card.label}
              </span>
            </button>
          );
        })}
      </div>

      <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-5">
        <div className="space-y-1.5 text-center sm:text-left">
          <p className="font-display font-bold text-xl text-white">{activeCard.label}</p>
          <p className="text-sm text-slate-300 leading-relaxed max-w-xl">{activeCard.text}</p>
        </div>

        <div className="shrink-0 text-center bg-slate-900 border border-slate-800 rounded-xl px-5 py-3 min-w-[170px]">
          <span className="block text-xs text-slate-400">400 pts becomes</span>
          <span className="block font-mono font-bold text-3xl text-white tabular-nums mt-0.5">
            {activeCard.resultScore}
          </span>
          <span className={`block text-xs font-semibold mt-0.5 ${activeCard.deltaClass}`}>
            {activeCard.deltaLabel}
          </span>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Step 5 Widget: Solving & Teacher Host Controls
// ============================================================================
const InteractiveSolveLesson: React.FC<{ onLaunchDemo: () => void }> = ({ onLaunchDemo }) => {
  const [result, setResult] = useState<'idle' | 'solved' | 'wrong'>('idle');

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <button
          type="button"
          onClick={() => {
            setResult('solved');
            soundEngine.playRoundSolved();
          }}
          className={`p-4 rounded-2xl bg-emerald-600/90 hover:bg-emerald-500 border border-emerald-400/50 text-white text-left space-y-1.5 cursor-pointer shadow-lg shadow-emerald-950/50 ${TOUCH_PRESS}`}
        >
          <span className="flex items-center gap-2 font-display font-bold text-base">
            <CheckCircle2 className="w-5 h-5" />
            Try &ldquo;Correctly Guessed (+500)&rdquo;
          </span>
          <span className="block text-xs text-emerald-100 leading-relaxed">
            Flips open every remaining tile, awards +500 bonus points, and launches confetti!
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setResult('wrong');
            soundEngine.playWrongGuess();
          }}
          className={`p-4 rounded-2xl bg-rose-600/90 hover:bg-rose-500 border border-rose-400/50 text-white text-left space-y-1.5 cursor-pointer shadow-lg shadow-rose-950/50 ${TOUCH_PRESS}`}
        >
          <span className="flex items-center gap-2 font-display font-bold text-base">
            <XCircle className="w-5 h-5" />
            Try &ldquo;Incorrect Guess (-200)&rdquo;
          </span>
          <span className="block text-xs text-rose-100 leading-relaxed">
            Gently deducts 200 pts (never below 0) and passes the turn to the next team.
          </span>
        </button>
      </div>

      {result !== 'idle' && (
        <div
          className={`rounded-xl px-4 py-3.5 text-sm font-medium border ${
            result === 'solved'
              ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-100'
              : 'bg-rose-950/80 border-rose-500/50 text-rose-100'
          }`}
        >
          {result === 'solved'
            ? 'Hooray! Every letter flips open, the winning team earns +500 points, and Professor Hoot celebrates with 3 rainbow confetti cannons!'
            : 'Nice try! The team loses 200 points, Professor Hoot cheers them on, and the next team steps up to spin.'}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-800/80">
        <div className="flex items-start gap-3">
          <Keyboard className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-400 space-y-1 leading-relaxed">
            <p className="font-semibold text-slate-100 text-sm">Teacher Keyboard Shortcuts</p>
            <p>
              <strong className="font-mono text-amber-300">Space</strong> Spin Wheel ·{' '}
              <strong className="font-mono text-amber-300">A–Z</strong> Pick Letter ·{' '}
              <strong className="font-mono text-amber-300">Tab</strong> Swap Wheel / Letters
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Monitor className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-400 space-y-1 leading-relaxed">
            <p className="font-semibold text-slate-100 text-sm">Dual-Screen TV Presenter</p>
            <p>
              Project the clean TV stage on your classroom display while keeping secret answers and
              host controls private on your phone or laptop.
            </p>
          </div>
        </div>
      </div>

      <div className="pt-2 flex justify-center">
        <button
          type="button"
          onClick={onLaunchDemo}
          className={`min-h-[50px] px-7 rounded-xl bg-gradient-to-b from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 text-slate-950 font-display font-bold text-base flex items-center gap-2 cursor-pointer shadow-[0_0_28px_rgba(250,204,21,0.3)] ${TOUCH_PRESS}`}
        >
          <Gamepad2 className="w-5 h-5" />
          <span>Play the Guided Tryout Demo Game</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// Main Tutorial & Tryout Demo Panel (Dark-Navy Game-Show Studio)
// ============================================================================
export const TutorialDemoPanel: React.FC<TutorialDemoPanelProps> = ({
  onGoToPlay,
  onGoToCreate,
  soundEnabled,
}) => {
  const [mode, setMode] = useState<TutorialMode>('rules');
  const [lessonStep, setLessonStep] = useState(0);

  // ---------------- Playable Tryout Demo Game State (Isolated Sandbox) ----------------
  const demoStageRef = useRef<PhaserStageHandle | null>(null);
  const swingTimerRef = useRef<number | null>(null);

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
  const [demoPrompt, setDemoPrompt] = useState(
    'Click SPIN on the big wheel (or press Space) to start your practice turn!'
  );

  // Guided tryout milestones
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

  const resetDemoRound = useCallback((nextIdx: number, resetAllScores = false) => {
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
    if (resetAllScores) {
      setDemoTeams(DEMO_PACK.teams.map((t) => ({ ...t, score: 0 })));
      setDemoActiveTeam(0);
      setDidSpin(false);
      setDidConsonant(false);
      setDidVowel(false);
      setDidSolve(false);
    }
    setDemoPrompt('Click SPIN on the wheel (or press Space) to begin this practice round!');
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

  const handleDemoSpin = useCallback(() => {
    if (demoStep !== 'READY_TO_SPIN' || demoViewMode !== 'WHEEL_ACTIVE') return;
    setDemoStep('SPINNING');
    setDemoPrompt(`${activeDemoTeam.name} is spinning the demo wheel!`);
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
      setDemoPrompt(
        `Woohoo! ${activeDemoTeam.name} solved "${currentDemoPuzzle.phrase}" (+${bonus} pts)!`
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
    setDemoPrompt(`Turn passed to ${demoTeams[nextTeam].name}! Spin the wheel to keep playing.`);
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
    setDemoPrompt(`Hint revealed "${hint}"! Keep spinning or guess the puzzle.`);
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
        setDemoPrompt(`Landed on OOPS! -50% — now ${demoTeams[nextTeam].name} gets to spin!`);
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
        setDemoPrompt(`Skip Turn! Points stayed safe — now ${demoTeams[nextTeam].name} spins.`);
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
      setDemoPrompt(
        `Awesome spin (${wedge.label})! Now tap a white consonant on the A–Z board below.`
      );
      clearDemoSwingTimer();
      swingTimerRef.current = window.setTimeout(() => {
        demoStageRef.current?.swingToLetters();
      }, 680);
    },
    [activeDemoTeam, demoActiveTeam, demoTeams]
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
          setDemoPrompt(
            `Nice vowel! ${occurrences} "${upper}" revealed (-${cost} pts). Spin again or try solving!`
          );
          if (demoStep === 'PICK_LETTER') {
            setDemoStep('READY_TO_SPIN');
            clearDemoSwingTimer();
            swingTimerRef.current = window.setTimeout(() => {
              demoStageRef.current?.swingToWheel(false);
            }, 900);
          }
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
          setDemoPrompt(`No "${upper}" in the phrase! ${demoTeams[nextTeam].name} is up next.`);
          clearDemoSwingTimer();
          swingTimerRef.current = window.setTimeout(() => {
            demoStageRef.current?.swingToWheel(false);
          }, 900);
        }
        return;
      }

      // Consonant
      setDidConsonant(true);
      if (occurrences > 0) {
        const baseVal = demoWedge?.value && demoWedge.value > 0 ? demoWedge.value : 200;
        const earned =
          demoWedge?.type === 'DOUBLE_POINTS' ? occurrences * baseVal * 2 : occurrences * baseVal;
        const nextRevealed = Array.from(new Set([...demoRevealedLetters, upper]));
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
        const nextScore = activeDemoTeam.score + earned;
        setDemoStep('READY_TO_SPIN');
        setDemoPrompt(
          nextScore >= 150 && !didVowel
            ? `Yay! +${earned} pts! You now have ${nextScore} pts — try buying a yellow Vowel (A, E, I, O, U) or spin again!`
            : `Yay! ${occurrences} "${upper}" revealed (+${earned} pts)! Spin again or click Correctly Guessed to solve.`
        );
        clearDemoSwingTimer();
        swingTimerRef.current = window.setTimeout(() => {
          demoStageRef.current?.swingToWheel(false);
        }, 1150);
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
        setDemoPrompt(
          `No "${upper}"! Turn passes to ${demoTeams[nextTeam].name} — spin the wheel!`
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
    ]
  );

  // Keyboard shortcuts while inside Tryout Demo mode
  useEffect(() => {
    if (mode !== 'demo') return;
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
  }, [mode, handleDemoSpin, handleDemoLetterClick, demoStep, demoViewMode]);

  const demoStageState: StageStatePayload = useMemo(
    () => ({
      packTitle: `${DEMO_PACK.title} (Practice Mode)`,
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
      canPickVowel:
        demoStep !== 'ROUND_SOLVED' &&
        demoStep !== 'SPINNING' &&
        (demoWedge?.type === 'FREE_LETTER' || activeDemoTeam.score >= 150),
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
      demoWedge,
      activeDemoTeam.score,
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

  const steps = [
    {
      short: 'Spin Wheel',
      title: '1. Spin the Big Classroom Wheel',
      subtitle: 'Start every turn by spinning for points or special surprise wedges.',
      content: <InteractiveMiniWheel />,
    },
    {
      short: 'Consonants',
      title: '2. Pick a Consonant & Multiply Points',
      subtitle: 'Reveal matching consonants to earn (wheel points × matching tiles) and keep going!',
      content: <InteractiveConsonantLesson />,
    },
    {
      short: 'Buy Vowels',
      title: '3. Buy Vowels (A, E, I, O, U)',
      subtitle:
        'Vowels cost 150 pts by default and automatically disable when a team needs more points.',
      content: <InteractiveVowelLesson />,
    },
    {
      short: 'Wedges',
      title: '4. Special & Surprise Wedges',
      subtitle: 'Tap each colorful wedge below to see how it changes a team’s turn and score.',
      content: <InteractiveSpecialWedges />,
    },
    {
      short: 'Solve & Host',
      title: '5. Solve the Puzzle & Host Controls',
      subtitle: 'Teachers run the show from their phone or laptop while students cheer at the TV!',
      content: <InteractiveSolveLesson onLaunchDemo={() => setMode('demo')} />,
    },
  ];

  const currentLesson = steps[lessonStep];

  return (
    <div className="relative flex-1 overflow-x-hidden">
      {/* Ambient TV Studio Glow matching Main Menu & Create Studio */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-28 -top-24 h-72 w-72 rounded-full bg-amber-400/8 blur-3xl" />
        <div className="absolute right-0 top-24 h-64 w-64 rounded-full bg-indigo-500/12 blur-3xl" />
      </div>

      <main className="relative z-10 mx-auto w-full max-w-[1200px] px-4 sm:px-6 pt-6 sm:pt-8 space-y-6 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        {/* Studio Header & Mode Switcher */}
        <section className="flex flex-col md:flex-row md:items-center justify-between gap-5 pb-5 border-b border-slate-800/90">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src={MASCOT_OWL_URL}
              alt="Professor Hoot Mascot"
              className="w-14 h-14 rounded-2xl ring-2 ring-amber-400/70 shadow-[0_0_24px_rgba(250,204,21,0.22)] object-cover shrink-0 bg-slate-900"
            />
            <div className="min-w-0">
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-white tracking-tight text-balance">
                Interactive Tutorial &amp; Tryout Demo
              </h1>
              <p className="text-sm text-slate-400 mt-0.5">
                Practice the rules hands-on with Professor Hoot, then test-drive a guided live round.
              </p>
            </div>
          </div>

          {/* Sleek Dark Segmented Mode Switcher */}
          <div className="flex items-center gap-1.5 bg-slate-900/95 p-1.5 rounded-2xl border border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setMode('rules')}
              className={`min-h-[44px] px-4 rounded-xl text-sm font-display font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap ${TOUCH_PRESS} ${
                mode === 'rules'
                  ? 'bg-amber-400/15 text-amber-200 ring-1 ring-amber-400/55'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Rules Guide</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('demo')}
              className={`min-h-[44px] px-4 rounded-xl text-sm font-display font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap ${TOUCH_PRESS} ${
                mode === 'demo'
                  ? 'bg-gradient-to-b from-amber-300 to-amber-400 text-slate-950 shadow-[0_0_18px_rgba(250,204,21,0.3)]'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Gamepad2 className="w-4 h-4" />
              <span>Tryout Demo</span>
            </button>
          </div>
        </section>

        {/* MODE 1: INTERACTIVE 5-STEP RULE EXPLORER */}
        {mode === 'rules' && (
          <div className="space-y-5">
            {/* Sleek 5-Step Progress Track */}
            <nav
              aria-label="Tutorial Steps"
              className="grid grid-cols-5 gap-1.5 p-1.5 rounded-2xl bg-slate-900/90 border border-slate-800/90"
            >
              {steps.map((s, idx) => {
                const isCurrent = idx === lessonStep;
                const isCompleted = idx < lessonStep;
                return (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => setLessonStep(idx)}
                    className={`min-h-[46px] px-2.5 sm:px-3.5 py-2 rounded-xl text-left cursor-pointer flex items-center gap-2.5 ${TOUCH_PRESS} ${
                      isCurrent
                        ? 'bg-amber-400/15 text-amber-200 ring-1 ring-amber-400/55'
                        : isCompleted
                        ? 'text-emerald-300 hover:bg-slate-800/70'
                        : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                    }`}
                  >
                    <span
                      className={`h-6 w-6 rounded-full text-xs font-mono font-bold flex items-center justify-center shrink-0 ${
                        isCurrent
                          ? 'bg-amber-400 text-slate-950'
                          : isCompleted
                          ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/50'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {isCompleted ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                    </span>
                    <span className="hidden sm:block text-xs font-semibold truncate">{s.short}</span>
                  </button>
                );
              })}
            </nav>

            {/* Active Interactive Stage Card */}
            <section className={`${SURFACE_CARD} p-6 sm:p-8 space-y-6`}>
              <div className="space-y-1 pb-4 border-b border-slate-800/80">
                <h2 className="font-display font-bold text-xl sm:text-2xl text-white">
                  {currentLesson.title}
                </h2>
                <p className="text-sm text-slate-400">{currentLesson.subtitle}</p>
              </div>

              <div>{currentLesson.content}</div>

              {/* Clean Prev / Next Controls */}
              <div className="flex items-center justify-between pt-5 border-t border-slate-800/80">
                <button
                  type="button"
                  disabled={lessonStep === 0}
                  onClick={() => setLessonStep((s) => Math.max(0, s - 1))}
                  className={`min-h-[44px] px-4 rounded-xl bg-slate-950 border border-slate-800 hover:bg-slate-800 disabled:opacity-35 text-slate-200 text-sm font-semibold flex items-center gap-1.5 cursor-pointer ${TOUCH_PRESS}`}
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>

                <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
                  Step {lessonStep + 1} of {steps.length}
                </span>

                {lessonStep < steps.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setLessonStep((s) => Math.min(steps.length - 1, s + 1))}
                    className={`min-h-[44px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer ${TOUCH_PRESS}`}
                  >
                    <span>Next Rule</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setMode('demo')}
                    className={`min-h-[44px] px-5 rounded-xl bg-gradient-to-b from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 text-slate-950 font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer shadow-[0_0_20px_rgba(250,204,21,0.28)] ${TOUCH_PRESS}`}
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Try Live Demo</span>
                  </button>
                )}
              </div>
            </section>
          </div>
        )}

        {/* MODE 2: PLAYABLE GUIDED TRYOUT DEMO GAME */}
        {mode === 'demo' && (
          <div className="space-y-4">
            {/* Professor Hoot Live Coach Deck */}
            <section className="rounded-2xl bg-slate-900/95 border border-amber-400/30 shadow-xl shadow-slate-950/60 p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={MASCOT_OWL_URL}
                    alt="Professor Hoot Coach"
                    className="w-11 h-11 rounded-xl ring-2 ring-amber-400/70 shrink-0 object-cover bg-slate-950"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-amber-300">
                      Professor Hoot&apos;s Live Coach · Round {demoRoundIdx + 1} of{' '}
                      {DEMO_PACK.puzzles.length}
                    </p>
                    <p className="text-sm sm:text-base font-semibold text-white leading-snug">
                      {demoPrompt}
                    </p>
                  </div>
                </div>

                {/* Teacher Demo Host Controls */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {demoStep === 'ROUND_SOLVED' ? (
                    <button
                      type="button"
                      onClick={() => resetDemoRound(demoRoundIdx + 1)}
                      className={`min-h-[42px] px-4 rounded-xl bg-gradient-to-b from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 text-slate-950 font-display font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-[0_0_20px_rgba(250,204,21,0.3)] ${TOUCH_PRESS}`}
                    >
                      <span>
                        {demoRoundIdx + 1 < DEMO_PACK.puzzles.length
                          ? 'Next Demo Round'
                          : 'Play Demo Round 1 Again'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDemoSolve(500)}
                        className={`min-h-[42px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${TOUCH_PRESS}`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Correctly Guessed (+500)</span>
                      </button>
                      <button
                        type="button"
                        disabled={demoStep === 'SPINNING'}
                        onClick={handleDemoWrongGuess}
                        className={`min-h-[42px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${TOUCH_PRESS}`}
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Wrong (-200)</span>
                      </button>
                      <button
                        type="button"
                        disabled={unrevealedDemoLetters.length === 0}
                        onClick={handleDemoHintLetter}
                        className={`min-h-[42px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-40 text-sky-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${TOUCH_PRESS}`}
                      >
                        <Lightbulb className="w-4 h-4 text-sky-400" />
                        <span>Hint</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => resetDemoRound(0, true)}
                    className={`min-h-[42px] px-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${TOUCH_PRESS}`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              {/* Guided Milestones & Live Theme Preview Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/80 text-xs">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  {[
                    { done: didSpin, label: '1. Spin Wheel' },
                    { done: didConsonant, label: '2. Reveal Consonant' },
                    { done: didVowel, label: '3. Buy a Vowel' },
                    { done: didSolve, label: '4. Solve Puzzle' },
                  ].map((m) => (
                    <span
                      key={m.label}
                      className={`flex items-center gap-1.5 font-semibold ${
                        m.done ? 'text-emerald-300' : 'text-slate-400'
                      }`}
                    >
                      <Check
                        className={`w-3.5 h-3.5 ${m.done ? 'text-emerald-400' : 'text-slate-600'}`}
                      />
                      {m.label}
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 mr-1">Stage Theme:</span>
                  {(Object.keys(STAGE_THEMES) as StageThemeId[]).map((tId) => (
                    <button
                      key={tId}
                      type="button"
                      onClick={() => setDemoTheme(tId)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        demoTheme === tId
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-950 border border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {STAGE_THEMES[tId].name.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Real Interactive Phaser 16:9 Stage (Sandboxed Demo) */}
            <div className="rounded-2xl overflow-hidden border-2 border-amber-400/35 bg-slate-950 shadow-[0_0_40px_rgba(0,0,0,0.65)] aspect-video w-full">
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
            </div>

            {/* Cohesive Dark-Navy Footer Bar */}
            <div className={`${SURFACE_CARD} px-5 py-4 flex flex-wrap items-center justify-between gap-3`}>
              <p className="text-sm text-slate-400">
                Practice scores stay right here in the sandbox—your saved classroom packs are safe.
              </p>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onGoToCreate}
                  className={`min-h-[44px] px-4 rounded-xl bg-slate-950 border border-slate-700 hover:bg-slate-800 text-slate-200 text-sm font-semibold cursor-pointer whitespace-nowrap ${TOUCH_PRESS}`}
                >
                  Customize Puzzles
                </button>
                <button
                  type="button"
                  onClick={onGoToPlay}
                  className={`min-h-[44px] px-5 rounded-xl bg-gradient-to-b from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 text-slate-950 font-display font-bold text-sm flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-[0_0_20px_rgba(250,204,21,0.28)] ${TOUCH_PRESS}`}
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Start Real Classroom Show</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
