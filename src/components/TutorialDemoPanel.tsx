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
    summary: 'Points! Earn 200 pts for every matching consonant you reveal.',
  },
  {
    id: 'mw-2',
    label: 'FREE LETTER',
    color: '#EC4899',
    textColor: '#FFFFFF',
    strokeColor: '#0F172A',
    type: 'FREE_LETTER',
    summary: 'Free Letter! Pick any letter safely—even a vowel costs 0 points!',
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
    summary: 'Oops! Your team loses half its points and the turn passes.',
  },
  {
    id: 'mw-5',
    label: 'STAR x2',
    color: '#F59E0B',
    textColor: '#0F172A',
    strokeColor: '#FFFFFF',
    type: 'DOUBLE_POINTS',
    summary: 'Star x2! Doubles your points on your next matching consonant!',
  },
  {
    id: 'mw-6',
    label: 'SKIP TURN',
    color: '#CBD5E1',
    textColor: '#0F172A',
    strokeColor: '#FFFFFF',
    type: 'SKIP_TURN',
    summary: 'Skip Turn! Your score stays safe, and the next team spins.',
  },
];

// ============================================================================
// Interactive Step 1 Widget: Mini Spinning Wheel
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

  const cx = 140;
  const cy = 140;
  const radius = 114;
  const sliceDeg = 360 / MINI_WHEEL_WEDGES.length;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative shrink-0">
        <svg viewBox="0 0 280 280" className="w-60 h-60 drop-shadow-md select-none">
          <circle cx={cx} cy={cy} r={radius + 14} fill="#1E293B" stroke="#FACC15" strokeWidth={4} />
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
            SPIN
          </text>
          <polygon
            points={`${cx - 11},8 ${cx + 11},8 ${cx},34`}
            fill="#EF4444"
            stroke="#FFFFFF"
            strokeWidth={2.5}
          />
        </svg>
      </div>

      <div className="flex-1 space-y-4 text-center sm:text-left">
        <button
          type="button"
          onClick={spinMiniWheel}
          disabled={spinning}
          className="h-12 px-6 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-display font-bold text-base shadow-sm cursor-pointer transition-transform active:scale-95"
        >
          {spinning ? 'Spinning...' : 'Give It a Practice Spin!'}
        </button>

        <div className="p-4 rounded-xl bg-slate-900 text-white border border-slate-700 min-h-[88px] flex flex-col justify-center">
          {landed ? (
            <>
              <p className="font-display font-bold text-lg text-amber-300">
                You landed on: {landed.label}!
              </p>
              <p className="text-sm text-slate-200 mt-1">{landed.summary}</p>
            </>
          ) : (
            <p className="text-sm text-slate-300">
              Click <strong>Give It a Practice Spin!</strong> to feel the wheel tick and see what
              each slice does.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Interactive Step 2 Widget: Consonant Guessing Sandbox
// ============================================================================
const InteractiveConsonantLesson: React.FC = () => {
  const phrase = 'HAPPY DOG';
  const [revealed, setRevealed] = useState<string[]>(['H']);
  const [missed, setMissed] = useState<string[]>([]);
  const [score, setScore] = useState(0);
  const [feedback, setFeedback] = useState(
    'Pretend you just spun 200 pts! Tap a consonant below to see how scoring multiplies.'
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
        `Awesome! "${letter}" appears ${count} ${count === 1 ? 'time' : 'times'} — you earn ${count} × 200 = +${earned} points and keep your turn!`
      );
    } else {
      setMissed((prev) => [...prev, letter]);
      soundEngine.playWrongGuess();
      setFeedback(
        `No "${letter}" in this puzzle! No points are lost, and the turn moves to the next team.`
      );
    }
  };

  const reset = () => {
    setRevealed(['H']);
    setMissed([]);
    setScore(0);
    setFeedback('Reset! Try tapping P (appears twice for +400 pts!) or M to test a miss.');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 rounded-xl p-4 border-2 border-sky-400/60">
        <div className="flex items-center gap-1.5 flex-wrap justify-center mx-auto">
          {phrase.split('').map((ch, idx) =>
            ch === ' ' ? (
              <span key={idx} className="w-4" />
            ) : (
              <span
                key={idx}
                className={`w-10 h-11 rounded-lg font-display font-bold text-xl flex items-center justify-center transition-all ${
                  revealed.includes(ch)
                    ? 'bg-white text-slate-900 border-b-4 border-emerald-400 scale-105'
                    : 'bg-sky-900 text-sky-300/40 border-b-4 border-sky-700'
                }`}
              >
                {revealed.includes(ch) ? ch : '★'}
              </span>
            )
          )}
        </div>
        <div className="text-right ml-auto">
          <span className="block text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
            Practice Score
          </span>
          <span className="font-mono font-bold text-2xl text-amber-300 tabular-nums">{score}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {['P', 'D', 'G', 'Y', 'M', 'T', 'S'].map((letter) => {
          const isHit = revealed.includes(letter);
          const isMiss = missed.includes(letter);
          return (
            <button
              key={letter}
              type="button"
              disabled={isHit || isMiss}
              onClick={() => tryConsonant(letter)}
              className={`w-12 h-12 rounded-xl font-display font-bold text-lg border-2 transition-all cursor-pointer ${
                isHit
                  ? 'bg-emerald-700 border-emerald-400 text-emerald-100 cursor-default'
                  : isMiss
                  ? 'bg-slate-200 border-slate-300 text-slate-400 line-through cursor-default'
                  : 'bg-white hover:bg-sky-50 border-sky-400 text-slate-900 hover:-translate-y-0.5 shadow-xs'
              }`}
            >
              {letter}
            </button>
          );
        })}
        <button
          type="button"
          onClick={reset}
          className="h-12 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>

      <p className="text-sm text-slate-700 bg-sky-50 border border-sky-200 rounded-lg px-4 py-3 font-medium">
        {feedback}
      </p>
    </div>
  );
};

// ============================================================================
// Interactive Step 3 Widget: Paid Vowels & Clean Disabled State
// ============================================================================
const InteractiveVowelLesson: React.FC = () => {
  const phrase = 'HAPPY DOG';
  const [teamScore, setTeamScore] = useState(250);
  const [revealed, setRevealed] = useState<string[]>(['H', 'P', 'D', 'G', 'Y']);
  const [usedVowels, setUsedVowels] = useState<string[]>([]);
  const [feedback, setFeedback] = useState(
    'You have 250 points! Click a yellow vowel (A or O) to buy it for 150 pts — then see how vowels disable once your score drops below 150!'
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
        `Bought "${v}" for -150 pts! Notice vowels don't earn wheel points—they help you unlock the secret word. Now your score is under 150, so remaining vowels disable cleanly!`
      );
    } else {
      soundEngine.playWrongGuess();
      setFeedback(
        `Bought "${v}" for -150 pts, but "${v}" isn't in HAPPY DOG! Turn passes to the next team.`
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 rounded-xl p-4 border-2 border-amber-400/70">
        <div className="flex items-center gap-1.5 flex-wrap justify-center mx-auto">
          {phrase.split('').map((ch, idx) =>
            ch === ' ' ? (
              <span key={idx} className="w-4" />
            ) : (
              <span
                key={idx}
                className={`w-10 h-11 rounded-lg font-display font-bold text-xl flex items-center justify-center ${
                  revealed.includes(ch)
                    ? 'bg-white text-slate-900 border-b-4 border-amber-400'
                    : 'bg-slate-800 text-amber-300/40 border-b-4 border-slate-700'
                }`}
              >
                {revealed.includes(ch) ? ch : '?'}
              </span>
            )
          )}
        </div>
        <div className="flex items-center gap-3 ml-auto">
          <div className="text-right">
            <span className="block text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Team Score
            </span>
            <span className="font-mono font-bold text-2xl text-amber-300 tabular-nums">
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
            className="h-9 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Refill 250 pts
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {['A', 'E', 'I', 'O', 'U'].map((v) => {
          const isUsed = usedVowels.includes(v);
          const isDisabled = isUsed || !canAfford;
          return (
            <button
              key={v}
              type="button"
              disabled={isDisabled}
              onClick={() => buyVowel(v)}
              className={`w-14 h-12 rounded-xl font-display font-bold text-xl border-2 transition-all ${
                isUsed
                  ? 'bg-emerald-800 border-emerald-400 text-emerald-100 cursor-default'
                  : !canAfford
                  ? 'bg-slate-700/60 border-slate-500 text-slate-400 opacity-60 cursor-not-allowed'
                  : 'bg-amber-400 hover:bg-amber-300 border-amber-200 text-slate-950 shadow-xs cursor-pointer hover:-translate-y-0.5'
              }`}
            >
              {v}
            </button>
          );
        })}
      </div>

      <p className="text-sm text-amber-950 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 font-medium">
        {feedback}
      </p>
    </div>
  );
};

// ============================================================================
// Interactive Step 4 Widget: Special Wedges Simulator
// ============================================================================
const InteractiveSpecialWedges: React.FC = () => {
  const [demoScore, setDemoScore] = useState(400);
  const [selectedId, setSelectedId] = useState<string>('star');

  const cards = [
    {
      id: 'star',
      label: 'STAR x2',
      badge: 'bg-amber-400 text-slate-950',
      resultScore: 800,
      text: 'Doubles the points earned on your next matching consonant!',
      sound: () => soundEngine.playBonusSparkle(),
    },
    {
      id: 'free',
      label: 'FREE LETTER',
      badge: 'bg-pink-500 text-white',
      resultScore: 600,
      text: 'Pick ANY letter (even a vowel for free!) and earn bonus points if it matches.',
      sound: () => soundEngine.playBonusSparkle(),
    },
    {
      id: 'oops',
      label: 'OOPS! -50%',
      badge: 'bg-violet-900 text-yellow-300',
      resultScore: 200,
      text: 'Kid-friendly twist! Cuts your score in half instead of wiping it to zero.',
      sound: () => soundEngine.playOopsOrBankrupt(),
    },
    {
      id: 'skip',
      label: 'SKIP TURN',
      badge: 'bg-slate-300 text-slate-900',
      resultScore: 400,
      text: 'Your points stay completely safe, and the next team gets a spin.',
      sound: () => soundEngine.playWrongGuess(),
    },
    {
      id: 'bankrupt',
      label: 'BANKRUPT',
      badge: 'bg-slate-800 text-rose-300',
      resultScore: 0,
      text: 'Classic elementary challenge! Resets the team score to 0 and passes the turn.',
      sound: () => soundEngine.playOopsOrBankrupt(),
    },
  ];

  const activeCard = cards.find((c) => c.id === selectedId) ?? cards[0];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {cards.map((card) => {
          const active = card.id === selectedId;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => {
                setSelectedId(card.id);
                setDemoScore(card.resultScore);
                card.sound();
              }}
              className={`p-3 rounded-xl border-2 text-center transition-all cursor-pointer ${
                active
                  ? 'border-indigo-600 bg-indigo-50 shadow-xs -translate-y-0.5'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <span
                className={`inline-block px-2 py-1 rounded-md font-display font-bold text-xs ${card.badge}`}
              >
                {card.label}
              </span>
            </button>
          );
        })}
      </div>

      <div className="p-4 rounded-xl bg-slate-900 text-white flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="space-y-1 text-center sm:text-left">
          <p className="font-display font-bold text-lg text-amber-300">{activeCard.label}</p>
          <p className="text-sm text-slate-200">{activeCard.text}</p>
        </div>
        <div className="shrink-0 text-center bg-slate-800 border border-slate-700 rounded-xl px-5 py-2.5">
          <span className="block text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
            400 pts becomes
          </span>
          <span className="font-mono font-bold text-2xl text-emerald-300 tabular-nums">
            {demoScore} pts
          </span>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Interactive Step 5 Widget: Solving & Teacher Host Controls
// ============================================================================
const InteractiveSolveLesson: React.FC<{ onLaunchDemo: () => void }> = ({ onLaunchDemo }) => {
  const [result, setResult] = useState<'idle' | 'solved' | 'wrong'>('idle');

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            setResult('solved');
            soundEngine.playRoundSolved();
          }}
          className="p-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-left space-y-1 cursor-pointer transition-colors shadow-xs"
        >
          <span className="flex items-center gap-2 font-display font-bold text-base">
            <CheckCircle2 className="w-5 h-5" />
            Try &ldquo;Correctly Guessed (+500)&rdquo;
          </span>
          <span className="block text-xs text-emerald-100">
            Reveals all tiles, awards +500 bonus points, and launches rainbow confetti!
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setResult('wrong');
            soundEngine.playWrongGuess();
          }}
          className="p-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-left space-y-1 cursor-pointer transition-colors shadow-xs"
        >
          <span className="flex items-center gap-2 font-display font-bold text-base">
            <XCircle className="w-5 h-5" />
            Try &ldquo;Incorrect Guess (-200)&rdquo;
          </span>
          <span className="block text-xs text-rose-100">
            Gently deducts 200 pts and passes the turn to the next classroom team.
          </span>
        </button>
      </div>

      {result !== 'idle' && (
        <div
          className={`rounded-xl px-4 py-3 text-sm font-semibold border ${
            result === 'solved'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {result === 'solved'
            ? 'Hooray! All letters flip open, the winning team gets +500 points, and Professor Hoot celebrates with 3 confetti cannons!'
            : 'Nice try! The team loses 200 points (never going below 0), and the next team gets their turn.'}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3">
          <Keyboard className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-600 space-y-1">
            <p className="font-bold text-slate-900">Quick Teacher Shortcuts</p>
            <p>
              <strong className="font-mono text-slate-800">Space</strong> Spin Wheel ·{' '}
              <strong className="font-mono text-slate-800">A–Z</strong> Pick Letter ·{' '}
              <strong className="font-mono text-slate-800">Tab</strong> Swap Wheel / Letters
            </p>
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3">
          <Monitor className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-600 space-y-1">
            <p className="font-bold text-slate-900">Split-Screen TV Presenter</p>
            <p>
              Open the Host Menu in Play Mode to project the clean TV stage on your screen while
              controlling clues &amp; answers privately on your laptop.
            </p>
          </div>
        </div>
      </div>

      <div className="pt-2 flex justify-center">
        <button
          type="button"
          onClick={onLaunchDemo}
          className="h-12 px-7 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-base flex items-center gap-2 cursor-pointer shadow-sm transition-transform hover:scale-[1.02]"
        >
          <Gamepad2 className="w-5 h-5" />
          <span>Play the Guided Tryout Demo Game!</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// Main Tutorial & Tryout Demo Panel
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
    const clamped = ((nextIdx % DEMO_PACK.puzzles.length) + DEMO_PACK.puzzles.length) % DEMO_PACK.puzzles.length;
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
      setDemoPrompt(`Woohoo! ${activeDemoTeam.name} solved "${currentDemoPuzzle.phrase}" (+${bonus} pts)!`);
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
        setDemoPrompt(`No "${upper}"! Turn passes to ${demoTeams[nextTeam].name} — spin the wheel!`);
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
      title: '1. Spin the Big Classroom Wheel',
      subtitle: 'Start every turn by spinning for points or special surprise wedges.',
      content: <InteractiveMiniWheel />,
    },
    {
      title: '2. Pick a Consonant & Multiply Points',
      subtitle: 'Reveal matching consonants to earn (wheel points × matching tiles) and keep going!',
      content: <InteractiveConsonantLesson />,
    },
    {
      title: '3. Buy Vowels (A, E, I, O, U)',
      subtitle: 'Vowels cost 150 pts by default and automatically disable when a team needs more points.',
      content: <InteractiveVowelLesson />,
    },
    {
      title: '4. Special & Surprise Wedges',
      subtitle: 'Tap each colorful wedge below to see how it changes a team’s turn and score.',
      content: <InteractiveSpecialWedges />,
    },
    {
      title: '5. Solve the Puzzle & Host Controls',
      subtitle: 'Teachers run the show from their laptop while students cheer at the TV!',
      content: <InteractiveSolveLesson onLaunchDemo={() => setMode('demo')} />,
    },
  ];

  const currentLesson = steps[lessonStep];

  return (
    <main className="mx-auto max-w-[1220px] px-4 sm:px-6 py-7 space-y-6">
      {/* Header & Mode Switcher */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="flex items-center gap-4">
          <img
            src={MASCOT_OWL_URL}
            alt="Professor Hoot Mascot"
            className="w-14 h-14 rounded-full border-3 border-amber-400 shadow-sm object-cover shrink-0 bg-slate-900"
          />
          <div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 tracking-tight">
              Interactive Tutorial &amp; Tryout Demo
            </h1>
            <p className="text-sm text-slate-600">
              Learn the rules with hands-on mini games, then test-drive a live guided classroom
              round.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200 shrink-0">
          <button
            type="button"
            onClick={() => setMode('rules')}
            className={`h-10 px-4 rounded-lg text-sm font-display font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap transition-all ${
              mode === 'rules'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Interactive Rules (5 Steps)</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('demo')}
            className={`h-10 px-4 rounded-lg text-sm font-display font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap transition-all ${
              mode === 'demo'
                ? 'bg-amber-400 text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
            <span>Play Tryout Demo</span>
          </button>
        </div>
      </section>

      {/* MODE 1: INTERACTIVE 5-STEP RULE EXPLORER */}
      {mode === 'rules' && (
        <div className="space-y-5">
          {/* Interactive Stepper */}
          <div className="grid grid-cols-5 gap-2">
            {steps.map((s, idx) => {
              const isCurrent = idx === lessonStep;
              const isCompleted = idx < lessonStep;
              return (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => setLessonStep(idx)}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    isCurrent
                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                      : isCompleted
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <span className="flex items-center justify-between text-xs font-bold">
                    <span>Step {idx + 1}</span>
                    {isCompleted && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                  </span>
                  <span className="hidden sm:block text-xs truncate mt-0.5 opacity-90">
                    {s.title.replace(/^\d+\.\s*/, '')}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Lesson Stage Card */}
          <section className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
            <div className="space-y-1">
              <h2 className="font-display font-bold text-xl sm:text-2xl text-slate-900">
                {currentLesson.title}
              </h2>
              <p className="text-sm text-slate-600">{currentLesson.subtitle}</p>
            </div>

            <div>{currentLesson.content}</div>

            {/* Bottom Prev / Next Lesson Controls */}
            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <button
                type="button"
                disabled={lessonStep === 0}
                onClick={() => setLessonStep((s) => Math.max(0, s - 1))}
                className="h-10 px-4 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-800 text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <span className="text-xs font-mono font-semibold text-slate-400">
                {lessonStep + 1} / {steps.length}
              </span>

              {lessonStep < steps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setLessonStep((s) => Math.min(steps.length - 1, s + 1))}
                  className="h-10 px-5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Next Rule</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMode('demo')}
                  className="h-10 px-5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer"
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
          {/* Guided Coach Bar & Milestone Progress */}
          <section className="rounded-2xl bg-slate-900 text-white border border-slate-700 p-4 space-y-3 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={MASCOT_OWL_URL}
                  alt="Professor Hoot Coach"
                  className="w-11 h-11 rounded-full border-2 border-amber-400 shrink-0 object-cover"
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Professor Hoot&apos;s Live Coach · Round {demoRoundIdx + 1} of{' '}
                    {DEMO_PACK.puzzles.length}
                  </p>
                  <p className="text-sm sm:text-base font-semibold text-white truncate">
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
                    className="h-9 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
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
                      className="h-9 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Correctly Guessed (+500)</span>
                    </button>
                    <button
                      type="button"
                      disabled={demoStep === 'SPINNING'}
                      onClick={handleDemoWrongGuess}
                      className="h-9 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Wrong (-200)</span>
                    </button>
                    <button
                      type="button"
                      disabled={unrevealedDemoLetters.length === 0}
                      onClick={handleDemoHintLetter}
                      className="h-9 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Lightbulb className="w-4 h-4" />
                      <span>Hint</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => resetDemoRound(0, true)}
                  className="h-9 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Interactive Tryout Checklist & Theme Preview Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-800 text-xs">
              <div className="flex flex-wrap items-center gap-3">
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
                <span className="text-slate-400 mr-1">Try Theme:</span>
                {(Object.keys(STAGE_THEMES) as StageThemeId[]).map((tId) => (
                  <button
                    key={tId}
                    type="button"
                    onClick={() => setDemoTheme(tId)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                      demoTheme === tId
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {STAGE_THEMES[tId].name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Real Interactive Phaser 16:9 Stage (Sandboxed Demo) */}
          <div className="rounded-2xl overflow-hidden border-2 border-slate-800 bg-slate-950 shadow-xl aspect-video w-full">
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

          {/* Ready for Real Show Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white border border-slate-200 px-5 py-4">
            <p className="text-sm text-slate-600">
              Practice scores stay right here in the demo—your saved classroom pack is untouched!
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onGoToCreate}
                className="h-10 px-4 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold cursor-pointer whitespace-nowrap"
              >
                Customize Puzzles
              </button>
              <button
                type="button"
                onClick={onGoToPlay}
                className="h-10 px-5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-display font-bold text-sm flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Real Classroom Show</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
