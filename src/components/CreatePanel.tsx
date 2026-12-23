import React, { useMemo, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CircleAlert,
  Disc,
  LayoutGrid,
  Play,
  Plus,
  RotateCw,
  Save,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import {
  CLASSIC_ELEMENTARY_WEDGES,
  PRESCHOOL_FRIENDLY_WEDGES,
  SAMPLE_PACKS,
  STAGE_THEMES,
  TEAM_COLOR_SWATCHES,
} from '../data/presets';
import type {
  AgePreset,
  GamePack,
  PuzzleItem,
  StageThemeId,
  WedgeType,
  WheelWedgeConfig,
} from '../types/gamePack';

export interface CreatePanelProps {
  pack: GamePack;
  mode?: 'create' | 'edit';
  onChangePack: (next: GamePack) => void;
  onSaveGame: (pack: GamePack) => void;
  onSaveAndPlay?: (pack: GamePack) => void;
  onCancel: () => void;
  onPlayPack?: (pack: GamePack) => void;
  onSaveToLibrary?: (pack: GamePack) => void;
}

type WizardStep = 1 | 2 | 3 | 4;
type WizardDirection = 'forward' | 'back';

const WIZARD_STEPS: { id: WizardStep; label: string; icon: LucideIcon }[] = [
  { id: 1, label: 'Show & Theme', icon: Sparkles },
  { id: 2, label: 'Teams & Rules', icon: Users },
  { id: 3, label: 'Puzzle Rounds', icon: LayoutGrid },
  { id: 4, label: 'Wheel Builder', icon: Disc },
];

const PROGRESS_SCALE: Record<WizardStep, string> = {
  1: 'scale-x-25',
  2: 'scale-x-50',
  3: 'scale-x-75',
  4: 'scale-x-100',
};

const AGE_PRESETS: { id: AgePreset; label: string; description: string }[] = [
  {
    id: 'preschool',
    label: 'Preschool (Ages 3–5)',
    description: 'Auto-reveals the first letter and shows clues for early readers.',
  },
  {
    id: 'early-elementary',
    label: 'Grades 1–2 (Ages 6–8)',
    description: 'Balanced classroom pace with clues enabled by default.',
  },
  {
    id: 'elementary',
    label: 'Grades 3–5 (Ages 8–11)',
    description: 'Classic TV game-show rules with full puzzle discovery.',
  },
];

const WEDGE_TYPE_OPTIONS: { value: WedgeType; label: string }[] = [
  { value: 'POINTS', label: 'Points' },
  { value: 'FREE_LETTER', label: 'Free Letter' },
  { value: 'DOUBLE_POINTS', label: 'Star x2' },
  { value: 'SKIP_TURN', label: 'Skip Turn' },
  { value: 'OOPS_HALF', label: 'Oops (-50%)' },
  { value: 'BANKRUPT', label: 'Bankrupt' },
];

const DEFAULT_TEAM_NAMES = ['Red Stars', 'Blue Rockets', 'Green Frogs', 'Yellow Bees'];

const SPIN_ROTATIONS = [
  'rotate-0',
  'rotate-[120deg]',
  'rotate-[240deg]',
  'rotate-[360deg]',
  'rotate-[480deg]',
  'rotate-[600deg]',
  'rotate-[720deg]',
  'rotate-[840deg]',
];

const WIZARD_TOUCH =
  'touch-manipulation select-none active:scale-[0.97] transition-[transform,opacity,background-color,border-color,color,box-shadow] duration-150';

const WIZARD_FIELD =
  'min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-base font-medium text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/25 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500';

const WIZARD_CARD =
  'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900';

const WIZARD_LABEL = 'block text-xs font-semibold text-slate-700 dark:text-slate-300';

const WIZARD_ICON_BUTTON =
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 hover:border-amber-500 hover:text-amber-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-amber-400 dark:hover:text-amber-300';

const WIZARD_PRIMARY =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-amber-400 px-5 font-display text-sm font-bold text-slate-950 hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-900';

const WIZARD_SECONDARY =
  'inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-4 font-display text-sm font-bold text-slate-800 hover:border-amber-500 hover:text-amber-800 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-amber-400 dark:hover:text-amber-300';

function collectPackIds(pack: GamePack): string[] {
  return [...pack.puzzles, ...pack.teams, ...pack.wedges].map((entry) => entry.id);
}

function createUniqueId(prefix: string, existingIds: Iterable<string>): string {
  const used = new Set(existingIds);
  const stamp = globalThis.crypto?.randomUUID?.().slice(0, 8);
  let suffix = stamp ?? `${used.size + 1}`;
  let attempt = 1;

  while (used.has(`${prefix}-${suffix}`)) {
    attempt += 1;
    suffix = stamp ? `${stamp}-${attempt}` : `${used.size + attempt}`;
  }

  return `${prefix}-${suffix}`;
}

function getHexLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return 128;
  const r = (num >> 16) & 0xff;
  const g = (num >> 8) & 0xff;
  const b = num & 0xff;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function getContrastingTextColor(bgHex: string, preferredHex?: string): string {
  const bgLum = getHexLuminance(bgHex);
  const candidate = preferredHex || '#FFFFFF';
  const candLum = getHexLuminance(candidate);
  if (Math.abs(bgLum - candLum) >= 85) return candidate;
  return bgLum > 145 ? '#0F172A' : '#FFFFFF';
}

function wrapMiniBoardPhrase(phrase: string): string[] {
  const words = phrase.toUpperCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const totalChars = phrase.trim().length;
  const maxPerLine = totalChars <= 20 ? 14 : totalChars <= 40 ? 16 : 18;
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxPerLine || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

function sanitizePhraseInput(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9\s!?'-]/g, '');
}

function sanitizePhraseForSave(value: string): string {
  return sanitizePhraseInput(value).replace(/\s+/g, ' ').trim();
}

function hasPlayablePuzzle(puzzles: PuzzleItem[]): boolean {
  return puzzles.some((puzzle) => /[A-Z]/.test(puzzle.phrase.toUpperCase()));
}

function pluralize(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

const WheelPreview: React.FC<{ wedges: WheelWedgeConfig[] }> = ({ wedges }) => {
  const count = Math.max(1, wedges.length);
  const sliceDeg = 360 / count;
  const radius = 132;
  const cx = 170;
  const cy = 170;

  const slices = useMemo(
    () =>
      wedges.map((wedge, index) => {
        const startDeg = index * sliceDeg - 90;
        const endDeg = (index + 1) * sliceDeg - 90;
        const midDeg = startDeg + sliceDeg / 2;
        const startRad = (startDeg * Math.PI) / 180;
        const endRad = (endDeg * Math.PI) / 180;
        const midRad = (midDeg * Math.PI) / 180;

        const x1 = cx + Math.cos(startRad) * radius;
        const y1 = cy + Math.sin(startRad) * radius;
        const x2 = cx + Math.cos(endRad) * radius;
        const y2 = cy + Math.sin(endRad) * radius;
        const largeArc = sliceDeg > 180 ? 1 : 0;

        const labelRadius = radius - 34;
        const labelX = cx + Math.cos(midRad) * labelRadius;
        const labelY = cy + Math.sin(midRad) * labelRadius;
        const pegX = cx + Math.cos(startRad) * (radius - 7);
        const pegY = cy + Math.sin(startRad) * (radius - 7);

        const textFill = getContrastingTextColor(wedge.color, wedge.textColor);
        const outline = getHexLuminance(textFill) > 145 ? '#0F172A' : '#FFFFFF';
        const fontSize =
          wedge.label.length > 9 ? 9 : wedge.label.length > 6 ? 11 : wedge.label.length > 4 ? 13 : 15;

        return {
          id: wedge.id,
          fill: wedge.color,
          label: wedge.label,
          midDeg,
          labelX,
          labelY,
          pegX,
          pegY,
          textFill,
          outline,
          fontSize,
          path: `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(
            2
          )} ${y2.toFixed(2)} Z`,
        };
      }),
    [wedges, sliceDeg]
  );

  const bulbs = useMemo(
    () =>
      Array.from({ length: 16 }, (_, index) => {
        const rad = ((index * 22.5 - 90) * Math.PI) / 180;
        return {
          id: `bulb-${index}`,
          x: cx + Math.cos(rad) * (radius + 15),
          y: cy + Math.sin(rad) * (radius + 15),
          warm: index % 2 === 0,
        };
      }),
    []
  );

  return (
    <svg
      viewBox="0 0 340 340"
      role="img"
      aria-label={`Live preview of ${wedges.length}-slice classroom wheel`}
      className="mx-auto block w-full max-w-[280px] select-none drop-shadow-[0_10px_28px_rgba(15,23,42,0.18)] dark:drop-shadow-[0_10px_30px_rgba(250,204,21,0.18)]"
    >
      <circle cx={cx} cy={cy} r={radius + 20} fill="#0F172A" stroke="#FACC15" strokeWidth={4} />
      <circle
        cx={cx}
        cy={cy}
        r={radius + 26}
        fill="none"
        stroke="#FDE68A"
        strokeOpacity={0.35}
        strokeWidth={1.5}
      />
      {bulbs.map((bulb) => (
        <circle
          key={bulb.id}
          cx={bulb.x}
          cy={bulb.y}
          r={3.6}
          fill={bulb.warm ? '#FEF08A' : '#F59E0B'}
        />
      ))}

      {slices.map((slice) => (
        <g key={slice.id}>
          <path
            d={slice.path}
            fill={slice.fill}
            stroke="#FFFFFF"
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
          <text
            x={slice.labelX}
            y={slice.labelY}
            textAnchor="middle"
            dominantBaseline="central"
            transform={`rotate(${slice.midDeg.toFixed(1)} ${slice.labelX.toFixed(1)} ${slice.labelY.toFixed(1)})`}
            fill={slice.textFill}
            stroke={slice.outline}
            strokeWidth={3}
            paintOrder="stroke"
            fontSize={slice.fontSize}
            fontWeight={800}
            fontFamily="Fredoka, system-ui, sans-serif"
          >
            {slice.label}
          </text>
        </g>
      ))}

      {slices.map((slice) => (
        <circle
          key={`peg-${slice.id}`}
          cx={slice.pegX}
          cy={slice.pegY}
          r={3}
          fill="#FFFFFF"
          stroke="#0F172A"
          strokeWidth={1.2}
        />
      ))}

      <circle cx={cx} cy={cy} r={30} fill="#FACC15" stroke="#FFFFFF" strokeWidth={3.5} />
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
    </svg>
  );
};

const RuleToggle: React.FC<{
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ id, label, description, checked, onChange }) => (
  <div className="py-3">
    <label htmlFor={id} className="flex cursor-pointer items-start justify-between gap-4">
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-slate-900 dark:text-white">{label}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {description}
        </span>
      </span>
      <span className="relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center">
        <input
          id={id}
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span
          aria-hidden="true"
          className="h-6 w-11 rounded-full bg-slate-300 transition-colors duration-200 peer-checked:bg-amber-500 peer-focus-visible:ring-2 peer-focus-visible:ring-amber-500/60 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-white dark:bg-slate-700 dark:peer-focus-visible:ring-offset-slate-900"
        />
        <span
          aria-hidden="true"
          className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 peer-checked:translate-x-5"
        />
      </span>
    </label>
  </div>
);

export const CreatePanel: React.FC<CreatePanelProps> = ({
  pack,
  mode = 'create',
  onChangePack,
  onSaveGame,
  onSaveAndPlay,
  onCancel,
  onPlayPack,
  onSaveToLibrary,
}) => {
  const isEditMode = mode === 'edit';
  const [step, setStep] = useState<WizardStep>(1);
  const [maxVisitedStep, setMaxVisitedStep] = useState<WizardStep>(isEditMode ? 4 : 1);
  const [direction, setDirection] = useState<WizardDirection>('forward');
  const [notice, setNotice] = useState<string | null>(null);
  const [stepError, setStepError] = useState<string | null>(null);
  const [spinStep, setSpinStep] = useState(0);
  const [spinDirection, setSpinDirection] = useState<1 | -1>(1);

  const currentMeta = WIZARD_STEPS[step - 1];
  const activeTheme = STAGE_THEMES[pack.theme];

  const moveToStep = (target: WizardStep) => {
    setDirection(target > step ? 'forward' : 'back');
    setStep(target);
    setMaxVisitedStep((previous) => (target > previous ? target : previous));
  };

  const handleNext = () => {
    if (step === 4) return;
    const target = (step + 1) as WizardStep;
    if (target === 4 && !hasPlayablePuzzle(pack.puzzles)) {
      setStepError('Add at least one puzzle with letters A–Z before continuing.');
      return;
    }
    setStepError(null);
    moveToStep(target);
  };

  const handleBack = () => {
    if (step === 1) return;
    setStepError(null);
    moveToStep((step - 1) as WizardStep);
  };

  const handleStepJump = (target: WizardStep) => {
    if (target === step || target > maxVisitedStep) return;
    if (target > step && target === 4 && !hasPlayablePuzzle(pack.puzzles)) {
      setStepError('Add at least one puzzle with letters A–Z before continuing.');
      return;
    }
    setStepError(null);
    moveToStep(target);
  };

  const applySamplePack = (sample: (typeof SAMPLE_PACKS)[number]) => {
    const template = sample.pack;
    onChangePack({
      ...template,
      teams: template.teams.map((team) => ({ ...team })),
      puzzles: template.puzzles.map((puzzle) => ({ ...puzzle })),
      wedges: template.wedges.map((wedge) => ({ ...wedge })),
    });
    setNotice(`Loaded template "${template.title}" — every step is prefilled and ready to play.`);
  };

  const updateAgePreset = (ageLevel: AgePreset) => {
    const nextVowelCost = pack.vowelCost > 0 ? pack.vowelCost : 150;
    onChangePack({
      ...pack,
      ageLevel,
      freeVowels: false,
      vowelCost: nextVowelCost,
      autoRevealFirstLetter: ageLevel === 'preschool',
      showClueByDefault: true,
    });
  };

  const updateTeam = (teamId: string, patch: Partial<{ name: string; color: string }>) => {
    onChangePack({
      ...pack,
      teams: pack.teams.map((team) => (team.id === teamId ? { ...team, ...patch } : team)),
    });
  };

  const addTeam = () => {
    if (pack.teams.length >= 4) return;
    const index = pack.teams.length;
    onChangePack({
      ...pack,
      teams: [
        ...pack.teams,
        {
          id: createUniqueId('team', collectPackIds(pack)),
          name: DEFAULT_TEAM_NAMES[index] ?? `Team ${index + 1}`,
          color: TEAM_COLOR_SWATCHES[(index * 2) % TEAM_COLOR_SWATCHES.length],
        },
      ],
    });
  };

  const removeTeam = (teamId: string) => {
    if (pack.teams.length <= 1) return;
    onChangePack({ ...pack, teams: pack.teams.filter((team) => team.id !== teamId) });
  };

  const addPuzzle = () => {
    const nextPuzzle: PuzzleItem = {
      id: createUniqueId('puzzle', collectPackIds(pack)),
      category: 'Fun Word',
      phrase: 'SUNNY DAY',
      clue: 'Warm and bright outside!',
    };
    onChangePack({ ...pack, puzzles: [...pack.puzzles, nextPuzzle] });
  };

  const updatePuzzle = (puzzleId: string, patch: Partial<PuzzleItem>) => {
    onChangePack({
      ...pack,
      puzzles: pack.puzzles.map((puzzle) =>
        puzzle.id === puzzleId ? { ...puzzle, ...patch } : puzzle
      ),
    });
  };

  const movePuzzle = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pack.puzzles.length) return;
    const next = [...pack.puzzles];
    [next[index], next[target]] = [next[target], next[index]];
    onChangePack({ ...pack, puzzles: next });
  };

  const removePuzzle = (puzzleId: string) => {
    if (pack.puzzles.length <= 1) return;
    onChangePack({ ...pack, puzzles: pack.puzzles.filter((puzzle) => puzzle.id !== puzzleId) });
  };

  const updateWedge = (wedgeId: string, patch: Partial<WheelWedgeConfig>) => {
    onChangePack({
      ...pack,
      wedges: pack.wedges.map((wedge) =>
        wedge.id === wedgeId ? { ...wedge, ...patch } : wedge
      ),
    });
  };

  const addWedge = () => {
    if (pack.wedges.length >= 16) return;
    const color = TEAM_COLOR_SWATCHES[pack.wedges.length % TEAM_COLOR_SWATCHES.length];
    onChangePack({
      ...pack,
      wedges: [
        ...pack.wedges,
        {
          id: createUniqueId('wedge', collectPackIds(pack)),
          label: '250',
          type: 'POINTS',
          value: 250,
          color,
          textColor: getHexLuminance(color) > 145 ? '#0F172A' : '#FFFFFF',
        },
      ],
    });
  };

  const removeWedge = (wedgeId: string) => {
    if (pack.wedges.length <= 6) return;
    onChangePack({ ...pack, wedges: pack.wedges.filter((wedge) => wedge.id !== wedgeId) });
  };

  const applyWheelPreset = (wedges: WheelWedgeConfig[], presetName: string) => {
    onChangePack({ ...pack, wedges: wedges.map((wedge) => ({ ...wedge })) });
    setNotice(`${presetName} wheel slices applied — ${wedges.length} slices on the live wheel.`);
  };

  const handleSpinPreview = () => {
    const next = spinStep + spinDirection;
    if (next < 0 || next >= SPIN_ROTATIONS.length) {
      setSpinDirection(spinDirection === 1 ? -1 : 1);
      setSpinStep(spinStep - spinDirection);
      return;
    }
    setSpinStep(next);
  };

  const buildCleanPack = (puzzles: PuzzleItem[]): GamePack => ({
    ...pack,
    title: pack.title.trim() || 'Untitled Classroom Show',
    puzzles,
  });

  const collectPlayablePuzzles = (): PuzzleItem[] =>
    pack.puzzles
      .map((puzzle) => ({ ...puzzle, phrase: sanitizePhraseForSave(puzzle.phrase) }))
      .filter((puzzle) => /[A-Z]/.test(puzzle.phrase));

  const blockOnMissingPuzzles = () => {
    setStepError('Add at least one puzzle with letters A–Z before saving your game.');
    if (step !== 3) {
      setDirection('back');
      setStep(3);
    }
  };

  const handleSaveGame = () => {
    const playablePuzzles = collectPlayablePuzzles();
    if (playablePuzzles.length === 0) {
      blockOnMissingPuzzles();
      return;
    }
    setStepError(null);
    const cleanPack = buildCleanPack(playablePuzzles);
    if (onSaveGame) {
      onSaveGame(cleanPack);
    } else {
      onSaveToLibrary?.(cleanPack);
    }
    setNotice(`Saved "${cleanPack.title}" to Saved Games. You can play it or export it anytime.`);
  };

  const handleSaveAndPlay = () => {
    const playablePuzzles = collectPlayablePuzzles();
    if (playablePuzzles.length === 0) {
      blockOnMissingPuzzles();
      return;
    }
    setStepError(null);
    const cleanPack = buildCleanPack(playablePuzzles);
    if (onSaveAndPlay) {
      onSaveAndPlay(cleanPack);
    } else {
      onPlayPack?.(cleanPack);
    }
  };

  const nextStepMeta = step < 4 ? WIZARD_STEPS[step] : null;

  return (
    <div className="relative flex min-h-[100dvh] flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/95 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto w-full max-w-3xl px-4 pb-3 pt-2 sm:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel"
              className={`${WIZARD_TOUCH} inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white`}
            >
              <ArrowLeft className="h-4 w-4" absoluteStrokeWidth strokeWidth={2} />
              <span>Cancel</span>
            </button>

            <div className="min-w-0 flex-1 text-center">
              <h1 className="truncate font-display text-base font-bold text-slate-900 sm:text-lg dark:text-white">
                {isEditMode ? 'Edit Game' : 'Create New Game'}
              </h1>
              <p className="mt-0.5 truncate text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-400">
                Step {step} of 4 · {currentMeta.label}
              </p>
            </div>

            <span aria-hidden="true" className="w-[68px] shrink-0" />
          </div>

          <nav aria-label="Wizard steps" className="mt-2.5 grid grid-cols-4 gap-1">
            {WIZARD_STEPS.map((meta) => {
              const isCurrent = step === meta.id;
              const isVisited = meta.id <= maxVisitedStep;
              const Icon = meta.icon;
              return (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => handleStepJump(meta.id)}
                  disabled={!isVisited}
                  aria-current={isCurrent ? 'step' : undefined}
                  aria-label={`Step ${meta.id}: ${meta.label}`}
                  className={`${WIZARD_TOUCH} flex min-h-[44px] items-center justify-center gap-1 rounded-xl border px-1 text-[10px] font-semibold sm:text-[11px] ${
                    isCurrent
                      ? 'border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-400 dark:bg-amber-400/15 dark:text-amber-200'
                      : isVisited
                        ? 'border-slate-300 bg-white text-slate-700 hover:border-amber-400 hover:text-amber-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-amber-400'
                        : 'border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" absoluteStrokeWidth strokeWidth={2} />
                  <span className="truncate">{meta.label}</span>
                </button>
              );
            })}
          </nav>

          <div
            aria-hidden="true"
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
          >
            <div
              className={`h-full w-full origin-left rounded-full bg-gradient-to-r from-amber-400 to-amber-500 transition-transform duration-300 ease-[cubic-bezier(0.77,0,0.175,1)] ${PROGRESS_SCALE[step]}`}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-6 pt-4 sm:px-6">
        {notice && (
          <div
            role="status"
            className="mb-3 flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-900 dark:border-emerald-700/60 dark:bg-emerald-950/50 dark:text-emerald-100"
          >
            <Check className="mt-0.5 h-4 w-4 shrink-0" absoluteStrokeWidth strokeWidth={2.5} />
            <span>{notice}</span>
          </div>
        )}

        <div
          key={step}
          className={direction === 'forward' ? 'animate-step-forward' : 'animate-step-back'}
        >
          {step === 1 && (
            <div className="space-y-3">
              <section className={`${WIZARD_CARD} space-y-3`}>
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
                    <Sparkles className="h-4 w-4" absoluteStrokeWidth strokeWidth={2} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Quick-Start Templates
                    </h2>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      One tap fills the whole show with a ready-to-play classroom game.
                    </p>
                  </div>
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {SAMPLE_PACKS.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => applySamplePack(sample)}
                      className={`${WIZARD_TOUCH} flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-2 py-1 text-left text-xs font-semibold text-slate-700 hover:border-amber-400 hover:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-amber-400`}
                    >
                      <img
                        src={STAGE_THEMES[sample.pack.theme].imageUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-8 w-11 shrink-0 rounded-md object-cover outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                      />
                      <span className="whitespace-nowrap">{sample.label}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className={`${WIZARD_CARD} space-y-2`}>
                <label
                  htmlFor="pack-title"
                  className="block font-display text-sm font-bold text-slate-900 dark:text-white"
                >
                  TV Marquee Title
                </label>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Shown in giant letters across the classroom TV.
                </p>
                <input
                  id="pack-title"
                  type="text"
                  value={pack.title}
                  onChange={(event) => onChangePack({ ...pack, title: event.target.value })}
                  maxLength={48}
                  placeholder="e.g., Grade 1 Phonics & Animals Show"
                  className={`w-full ${WIZARD_FIELD}`}
                />
              </section>

              <section className={`${WIZARD_CARD} space-y-2`}>
                <div>
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Age Level Preset
                  </h2>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Sets reading helpers for the grade you teach.
                  </p>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  {AGE_PRESETS.map((preset) => {
                    const isActive = pack.ageLevel === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => updateAgePreset(preset.id)}
                        aria-pressed={isActive}
                        className={`${WIZARD_TOUCH} flex flex-col items-start rounded-xl border p-3 text-left ${
                          isActive
                            ? 'border-amber-500 bg-amber-50 dark:border-amber-400 dark:bg-amber-400/15'
                            : 'border-slate-300 bg-slate-50 hover:border-amber-400 hover:bg-white dark:border-slate-700 dark:bg-slate-950 dark:hover:border-amber-400'
                        }`}
                      >
                        <span className="flex w-full items-center justify-between gap-2">
                          <span
                            className={`text-xs font-bold ${
                              isActive
                                ? 'text-amber-800 dark:text-amber-200'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {preset.label}
                          </span>
                          {isActive && (
                            <Check
                              className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300"
                              absoluteStrokeWidth
                              strokeWidth={3}
                            />
                          )}
                        </span>
                        <span className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                          {preset.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className={`${WIZARD_CARD} space-y-3`}>
                <div>
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    TV Stage Backdrop
                  </h2>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Pick the illustrated studio your class sees on the big screen.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(STAGE_THEMES) as StageThemeId[]).map((themeId) => {
                    const theme = STAGE_THEMES[themeId];
                    const isSelected = pack.theme === themeId;
                    return (
                      <button
                        key={themeId}
                        type="button"
                        onClick={() => onChangePack({ ...pack, theme: themeId })}
                        aria-pressed={isSelected}
                        className={`${WIZARD_TOUCH} group overflow-hidden rounded-2xl border-2 bg-slate-100 text-left dark:bg-slate-950 ${
                          isSelected
                            ? 'border-amber-500 ring-2 ring-amber-500/40 ring-offset-2 ring-offset-white dark:border-amber-400 dark:ring-amber-400/40 dark:ring-offset-slate-900'
                            : 'border-slate-200 hover:border-amber-400 dark:border-slate-800'
                        }`}
                      >
                        <span className="relative block aspect-video overflow-hidden">
                          <img
                            src={theme.imageUrl}
                            alt={`${theme.name} stage preview`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover outline outline-1 -outline-offset-1 outline-black/10 transition-transform duration-300 ease-out group-hover:scale-[1.03] dark:outline-white/10"
                          />
                          {isSelected && (
                            <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-sm">
                              <Check className="h-3.5 w-3.5" absoluteStrokeWidth strokeWidth={3} />
                            </span>
                          )}
                        </span>
                        <span className="block px-2 py-2">
                          <span className="block truncate font-display text-xs font-bold text-slate-900 dark:text-white">
                            {theme.name}
                          </span>
                          <span className="mt-0.5 block truncate text-[10px] text-slate-600 dark:text-slate-400">
                            {theme.tagline}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <section className={`${WIZARD_CARD} space-y-3`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Classroom Teams ({pack.teams.length}/4)
                    </h2>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Each team gets a live scoreboard podium on the TV stage.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addTeam}
                    disabled={pack.teams.length >= 4}
                    className={`${WIZARD_TOUCH} inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-3 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-40`}
                  >
                    <Plus className="h-4 w-4" absoluteStrokeWidth strokeWidth={2.5} />
                    <span>Add Team</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-950">
                  {pack.teams.map((team, index) => (
                    <div
                      key={`podium-${team.id}`}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex items-center gap-1.5">
                        <svg viewBox="0 0 12 12" aria-hidden="true" className="h-2.5 w-2.5 shrink-0">
                          <circle cx="6" cy="6" r="6" fill={team.color} />
                        </svg>
                        <span className="truncate text-[11px] font-semibold text-slate-900 dark:text-white">
                          {team.name || `Team ${index + 1}`}
                        </span>
                      </div>
                      <svg
                        viewBox="0 0 100 8"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                        className="mt-1.5 block h-1.5 w-full"
                      >
                        <rect
                          x="0"
                          y="0"
                          width={Math.max(28, 78 - index * 14)}
                          height="8"
                          rx="4"
                          fill={team.color}
                        />
                      </svg>
                    </div>
                  ))}
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {pack.teams.map((team, index) => (
                    <div key={team.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label={`Color for ${team.name}`}
                          value={team.color}
                          onChange={(event) => updateTeam(team.id, { color: event.target.value })}
                          className="h-11 w-11 shrink-0 cursor-pointer rounded-xl border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-slate-950"
                        />
                        <input
                          type="text"
                          value={team.name}
                          maxLength={20}
                          aria-label={`Team ${index + 1} name`}
                          onChange={(event) => updateTeam(team.id, { name: event.target.value })}
                          placeholder={`Team ${index + 1}`}
                          className={`min-w-0 flex-1 ${WIZARD_FIELD}`}
                        />
                        <button
                          type="button"
                          onClick={() => removeTeam(team.id)}
                          disabled={pack.teams.length <= 1}
                          aria-label={`Remove ${team.name}`}
                          className={`${WIZARD_TOUCH} ${WIZARD_ICON_BUTTON}`}
                        >
                          <Trash2 className="h-4 w-4" absoluteStrokeWidth strokeWidth={2} />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 ps-1">
                        <span className="pe-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                          Color
                        </span>
                        {TEAM_COLOR_SWATCHES.map((swatch) => {
                          const isActive = team.color.toLowerCase() === swatch.toLowerCase();
                          return (
                            <button
                              key={`${team.id}-${swatch}`}
                              type="button"
                              onClick={() => updateTeam(team.id, { color: swatch })}
                              aria-label={`Set ${team.name} color to ${swatch}`}
                              aria-pressed={isActive}
                              className={`${WIZARD_TOUCH} flex h-9 w-9 items-center justify-center rounded-lg border ${
                                isActive
                                  ? 'border-amber-500 ring-2 ring-amber-500/50'
                                  : 'border-transparent hover:border-slate-300 dark:hover:border-slate-600'
                              }`}
                            >
                              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6">
                                <circle cx="12" cy="12" r="11" fill={swatch} />
                              </svg>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className={`${WIZARD_CARD} space-y-1`}>
                <div>
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Game Rules
                  </h2>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Tune vowel pricing and reading helpers for your class.
                  </p>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  <div>
                    <RuleToggle
                      id="rule-paid-vowels"
                      label="Paid Vowels (A, E, I, O, U)"
                      description="Teams spend points to buy vowels. Vowels lock automatically when a team cannot afford one."
                      checked={!pack.freeVowels}
                      onChange={(next) =>
                        onChangePack({
                          ...pack,
                          freeVowels: !next,
                          vowelCost: next && pack.vowelCost <= 0 ? 150 : pack.vowelCost,
                        })
                      }
                    />
                    <div className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-950">
                      <label
                        htmlFor="vowel-cost"
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Vowel Cost (pts)
                      </label>
                      <input
                        id="vowel-cost"
                        type="number"
                        min={50}
                        max={500}
                        step={50}
                        value={pack.vowelCost}
                        disabled={pack.freeVowels}
                        onChange={(event) =>
                          onChangePack({
                            ...pack,
                            vowelCost: Math.max(0, Number(event.target.value) || 0),
                          })
                        }
                        className={`w-24 text-right font-mono font-bold tabular-nums disabled:opacity-50 ${WIZARD_FIELD}`}
                      />
                    </div>
                  </div>

                  <RuleToggle
                    id="rule-auto-reveal"
                    label="Auto-Reveal First Letter"
                    description="Opens the starting letter each round for preschool and early readers."
                    checked={pack.autoRevealFirstLetter}
                    onChange={(next) => onChangePack({ ...pack, autoRevealFirstLetter: next })}
                  />

                  <RuleToggle
                    id="rule-show-clue"
                    label="Show Teacher Clue on TV"
                    description="Displays the kid-friendly hint ribbon under the puzzle board."
                    checked={pack.showClueByDefault}
                    onChange={(next) => onChangePack({ ...pack, showClueByDefault: next })}
                  />
                </div>
              </section>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              {stepError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-900 dark:border-rose-700/60 dark:bg-rose-950/50 dark:text-rose-100"
                >
                  <CircleAlert
                    className="mt-0.5 h-4 w-4 shrink-0"
                    absoluteStrokeWidth
                    strokeWidth={2}
                  />
                  <span>{stepError}</span>
                </div>
              )}

              <section className={`${WIZARD_CARD} space-y-3`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Puzzle Rounds ({pack.puzzles.length})
                    </h2>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      Keep phrases to 1–3 short words for early readers.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addPuzzle}
                    className={`${WIZARD_TOUCH} inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-3 text-xs font-bold text-slate-950 hover:bg-amber-300`}
                  >
                    <Plus className="h-4 w-4" absoluteStrokeWidth strokeWidth={2.5} />
                    <span>Add Puzzle Round</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {pack.puzzles.map((puzzle, index) => {
                    const previewLines = wrapMiniBoardPhrase(puzzle.phrase);
                    return (
                      <div
                        key={puzzle.id}
                        className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-xs font-bold tabular-nums text-amber-700 dark:text-amber-300">
                            Round {index + 1}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => movePuzzle(index, -1)}
                              disabled={index === 0}
                              aria-label={`Move round ${index + 1} up`}
                              className={`${WIZARD_TOUCH} ${WIZARD_ICON_BUTTON}`}
                            >
                              <ArrowUp className="h-4 w-4" absoluteStrokeWidth strokeWidth={2} />
                            </button>
                            <button
                              type="button"
                              onClick={() => movePuzzle(index, 1)}
                              disabled={index === pack.puzzles.length - 1}
                              aria-label={`Move round ${index + 1} down`}
                              className={`${WIZARD_TOUCH} ${WIZARD_ICON_BUTTON}`}
                            >
                              <ArrowDown className="h-4 w-4" absoluteStrokeWidth strokeWidth={2} />
                            </button>
                            <button
                              type="button"
                              onClick={() => removePuzzle(puzzle.id)}
                              disabled={pack.puzzles.length <= 1}
                              aria-label={`Delete round ${index + 1}`}
                              className={`${WIZARD_TOUCH} ${WIZARD_ICON_BUTTON}`}
                            >
                              <Trash2 className="h-4 w-4" absoluteStrokeWidth strokeWidth={2} />
                            </button>
                          </div>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-2">
                          <div className="space-y-1">
                            <label
                              htmlFor={`puzzle-category-${puzzle.id}`}
                              className={WIZARD_LABEL}
                            >
                              Category
                            </label>
                            <input
                              id={`puzzle-category-${puzzle.id}`}
                              type="text"
                              value={puzzle.category}
                              maxLength={28}
                              onChange={(event) =>
                                updatePuzzle(puzzle.id, { category: event.target.value })
                              }
                              placeholder="e.g., Friendly Animal"
                              className={`w-full ${WIZARD_FIELD}`}
                            />
                          </div>
                          <div className="space-y-1">
                            <label htmlFor={`puzzle-phrase-${puzzle.id}`} className={WIZARD_LABEL}>
                              Hidden Word / Phrase
                            </label>
                            <input
                              id={`puzzle-phrase-${puzzle.id}`}
                              type="text"
                              value={puzzle.phrase}
                              maxLength={40}
                              onChange={(event) =>
                                updatePuzzle(puzzle.id, {
                                  phrase: sanitizePhraseInput(event.target.value),
                                })
                              }
                              placeholder="e.g., HAPPY DOG"
                              className={`w-full font-mono font-bold tracking-wide ${WIZARD_FIELD}`}
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label htmlFor={`puzzle-clue-${puzzle.id}`} className={WIZARD_LABEL}>
                            Kid-Friendly Clue
                          </label>
                          <input
                            id={`puzzle-clue-${puzzle.id}`}
                            type="text"
                            value={puzzle.clue}
                            maxLength={85}
                            onChange={(event) =>
                              updatePuzzle(puzzle.id, { clue: event.target.value })
                            }
                            placeholder="e.g., A furry friend that loves to wag its tail!"
                            className={`w-full ${WIZARD_FIELD}`}
                          />
                        </div>

                        <div
                          data-testid="mini-board"
                          aria-label={`Round ${index + 1} mini TV board preview`}
                          className="rounded-xl border-2 border-amber-400 bg-slate-950 p-3"
                        >
                          <p className="truncate text-center font-display text-[11px] font-bold tracking-wide text-amber-300">
                            {puzzle.category || 'Category'}
                          </p>
                          {previewLines.length === 0 ? (
                            <p className="mt-2 text-center text-[11px] font-semibold text-slate-500">
                              Type a phrase to light the board.
                            </p>
                          ) : (
                            <div className="mt-2 space-y-1.5">
                              {previewLines.map((line, lineIndex) => (
                                <div
                                  key={`line-${lineIndex}`}
                                  className="flex flex-wrap items-center justify-center gap-1"
                                >
                                  {line.split('').map((character, characterIndex) =>
                                    character === ' ' ? (
                                      <span
                                        key={`space-${characterIndex}`}
                                        aria-hidden="true"
                                        className="w-1.5"
                                      />
                                    ) : (
                                      <span
                                        key={`tile-${characterIndex}`}
                                        className="animate-tile-pop flex h-8 w-7 items-center justify-center rounded-md border-b-2 border-sky-400 bg-white font-display text-sm font-bold text-slate-950 transition-transform duration-150"
                                      >
                                        {character}
                                      </span>
                                    )
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={addPuzzle}
                  className={`${WIZARD_TOUCH} flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-amber-400 bg-amber-50 px-3 font-display text-sm font-bold text-amber-800 hover:border-amber-500 hover:bg-amber-100 dark:border-amber-400/70 dark:bg-amber-400/10 dark:text-amber-200 dark:hover:bg-amber-400/15`}
                >
                  <Plus className="h-4 w-4 shrink-0" absoluteStrokeWidth strokeWidth={2.5} />
                  <span>Add Another Round</span>
                </button>
              </section>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              <div className="grid gap-3 lg:grid-cols-2">
                <aside className="space-y-3 self-start rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-center">
                    <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Live Wheel Preview
                    </h2>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      {pluralize(pack.wedges.length, 'slice')} · labels auto-contrast on the TV
                    </p>
                  </div>

                  <div className="relative mx-auto w-full max-w-[260px]">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1/2 top-0 z-10 -translate-x-1/2"
                    >
                      <svg viewBox="0 0 28 34" className="h-5 w-4">
                        <polygon
                          points="14,34 1,2 27,2"
                          fill="#DC2626"
                          stroke="#FFFFFF"
                          strokeWidth={2}
                        />
                      </svg>
                    </span>
                    <div
                      data-testid="wheel-spinner"
                      className={`mt-2 transition-transform duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] ${SPIN_ROTATIONS[spinStep]}`}
                    >
                      <WheelPreview wedges={pack.wedges} />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleSpinPreview}
                    className={`${WIZARD_TOUCH} flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-800 hover:border-amber-400 hover:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200`}
                  >
                    <RotateCw className="h-4 w-4" absoluteStrokeWidth strokeWidth={2} />
                    <span>Spin Preview</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => applyWheelPreset(PRESCHOOL_FRIENDLY_WEDGES, 'Preschool')}
                      className={`${WIZARD_TOUCH} min-h-[44px] rounded-xl border border-slate-300 bg-white px-2 text-[11px] font-bold text-slate-800 hover:border-amber-400 hover:text-amber-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-amber-400`}
                    >
                      Preschool Preset
                    </button>
                    <button
                      type="button"
                      onClick={() => applyWheelPreset(CLASSIC_ELEMENTARY_WEDGES, 'Classic')}
                      className={`${WIZARD_TOUCH} min-h-[44px] rounded-xl border border-slate-300 bg-white px-2 text-[11px] font-bold text-slate-800 hover:border-amber-400 hover:text-amber-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-amber-400`}
                    >
                      Classic Preset
                    </button>
                  </div>
                </aside>

                <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        Wheel Slices ({pack.wedges.length}/16)
                      </h2>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        Use 6 to 16 slices. Edits update the live wheel instantly.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={addWedge}
                      disabled={pack.wedges.length >= 16}
                      className={`${WIZARD_TOUCH} inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-3 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-40`}
                    >
                      <Plus className="h-4 w-4" absoluteStrokeWidth strokeWidth={2.5} />
                      <span>Add Slice</span>
                    </button>
                  </div>

                  <div>
                    {pack.wedges.map((wedge, index) => {
                      const showPoints =
                        wedge.type === 'POINTS' ||
                        wedge.type === 'FREE_LETTER' ||
                        wedge.type === 'DOUBLE_POINTS';
                      return (
                        <div
                          key={wedge.id}
                          className="flex flex-wrap items-center gap-2 border-t border-slate-200 py-2 first:border-t-0 first:pt-0 last:pb-0 dark:border-slate-800"
                        >
                          <span className="w-5 shrink-0 text-center font-mono text-[11px] font-bold tabular-nums text-slate-500">
                            {index + 1}
                          </span>
                          <input
                            type="color"
                            aria-label={`Color for ${wedge.label}`}
                            value={wedge.color}
                            onChange={(event) => {
                              const nextColor = event.target.value;
                              updateWedge(wedge.id, {
                                color: nextColor,
                                textColor:
                                  getHexLuminance(nextColor) > 145 ? '#0F172A' : '#FFFFFF',
                              });
                            }}
                            className="h-11 w-11 shrink-0 cursor-pointer rounded-xl border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-slate-950"
                          />
                          <input
                            type="text"
                            aria-label={`Label for wheel slice ${index + 1}`}
                            value={wedge.label}
                            maxLength={12}
                            onChange={(event) =>
                              updateWedge(wedge.id, { label: event.target.value })
                            }
                            className={`w-24 shrink-0 font-bold ${WIZARD_FIELD}`}
                          />
                          <select
                            aria-label={`Action type for wheel slice ${index + 1}`}
                            value={wedge.type}
                            onChange={(event) => {
                              const nextType = event.target.value as WedgeType;
                              const nextLabel =
                                nextType === 'POINTS'
                                  ? `${wedge.value || 200}`
                                  : nextType === 'FREE_LETTER'
                                    ? 'FREE LETTER'
                                    : nextType === 'DOUBLE_POINTS'
                                      ? 'STAR x2'
                                      : nextType === 'SKIP_TURN'
                                        ? 'SKIP TURN'
                                        : nextType === 'OOPS_HALF'
                                          ? 'OOPS! -50%'
                                          : 'BANKRUPT';
                              const nextColor =
                                nextType === 'OOPS_HALF'
                                  ? '#4C1D95'
                                  : nextType === 'BANKRUPT'
                                    ? '#1E293B'
                                    : nextType === 'SKIP_TURN'
                                      ? '#CBD5E1'
                                      : wedge.color;
                              const nextText =
                                nextType === 'OOPS_HALF'
                                  ? '#FDE047'
                                  : nextType === 'BANKRUPT'
                                    ? '#FCA5A5'
                                    : nextType === 'SKIP_TURN'
                                      ? '#0F172A'
                                      : getHexLuminance(nextColor) > 145
                                        ? '#0F172A'
                                        : '#FFFFFF';
                              updateWedge(wedge.id, {
                                type: nextType,
                                label: nextLabel,
                                color: nextColor,
                                textColor: nextText,
                                value:
                                  nextType === 'POINTS' ||
                                  nextType === 'FREE_LETTER' ||
                                  nextType === 'DOUBLE_POINTS'
                                    ? wedge.value || 200
                                    : 0,
                              });
                            }}
                            className={`w-28 shrink-0 ${WIZARD_FIELD}`}
                          >
                            {WEDGE_TYPE_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                          {showPoints && (
                            <input
                              type="number"
                              aria-label={`Points for wheel slice ${index + 1}`}
                              min={0}
                              max={5000}
                              step={50}
                              value={wedge.value}
                              onChange={(event) => {
                                const value = Math.max(0, Number(event.target.value) || 0);
                                updateWedge(wedge.id, {
                                  value,
                                  label: wedge.type === 'POINTS' ? `${value}` : wedge.label,
                                });
                              }}
                              className={`w-20 shrink-0 text-right font-mono font-bold tabular-nums ${WIZARD_FIELD}`}
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => removeWedge(wedge.id)}
                            disabled={pack.wedges.length <= 6}
                            aria-label="Remove wheel slice"
                            className={`${WIZARD_TOUCH} ${WIZARD_ICON_BUTTON} ms-auto`}
                          >
                            <Trash2 className="h-4 w-4" absoluteStrokeWidth strokeWidth={2} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>

              <div
                data-testid="wizard-summary"
                aria-label="Game summary"
                className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <span className="font-display font-bold text-slate-900 dark:text-white">
                  {pack.title.trim() || 'Untitled Classroom Show'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{pluralize(pack.teams.length, 'team')}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{pluralize(pack.puzzles.length, 'puzzle')}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{pluralize(pack.wedges.length, 'wheel slice')}</span>
                <span aria-hidden="true">·</span>
                <span>{activeTheme.name}</span>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="sticky bottom-0 z-20 border-t border-slate-200/90 bg-white/95 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto w-full max-w-3xl px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBack}
              disabled={step === 1}
              className={`${WIZARD_TOUCH} ${WIZARD_SECONDARY}`}
            >
              <ArrowLeft className="h-4 w-4" absoluteStrokeWidth strokeWidth={2} />
              <span>Back</span>
            </button>

            <span aria-hidden="true" className="flex-1" />

            {nextStepMeta ? (
              <button
                type="button"
                onClick={handleNext}
                className={`${WIZARD_TOUCH} ${WIZARD_PRIMARY}`}
              >
                <span>Next: {nextStepMeta.label}</span>
                <ArrowRight className="h-4 w-4" absoluteStrokeWidth strokeWidth={2.5} />
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-end gap-2">
                {onSaveAndPlay && (
                  <button
                    type="button"
                    onClick={handleSaveAndPlay}
                    className={`${WIZARD_TOUCH} ${WIZARD_SECONDARY}`}
                  >
                    <Play className="h-4 w-4" absoluteStrokeWidth strokeWidth={2} />
                    <span>Save &amp; Play</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveGame}
                  className={`${WIZARD_TOUCH} ${WIZARD_PRIMARY} shadow-[0_10px_28px_rgba(245,158,11,0.32)]`}
                >
                  <Save className="h-4 w-4" absoluteStrokeWidth strokeWidth={2.5} />
                  <span>Save Game</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
};

export const CreateGameWizard = CreatePanel;
