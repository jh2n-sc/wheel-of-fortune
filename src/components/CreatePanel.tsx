import React, { useMemo, useRef, useState } from 'react';
import {
  CLASSIC_ELEMENTARY_WEDGES,
  PRESCHOOL_FRIENDLY_WEDGES,
  SAMPLE_PACKS,
  STAGE_THEMES,
  TEAM_COLOR_SWATCHES,
} from '../data/presets';
import {
  AgePreset,
  downloadGamePackJson,
  GamePack,
  parseGamePackJson,
  PuzzleItem,
  StageThemeId,
  WedgeType,
  WheelWedgeConfig,
} from '../types/gamePack';
import {
  Download,
  Upload,
  BookmarkCheck,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Check,
  AlertCircle,
  Sparkles,
  Users,
  LayoutGrid,
  Disc,
  Play,
  ChevronRight,
} from 'lucide-react';

interface CreatePanelProps {
  pack: GamePack;
  onChangePack: (next: GamePack) => void;
  onPlayPack: (pack: GamePack) => void;
  onSaveToLibrary?: (pack: GamePack) => void;
}

type StudioTab = 'show' | 'teams' | 'puzzles' | 'wheel';

const GLASS_CARD =
  'rounded-3xl bg-slate-900/75 backdrop-blur-md border border-white/8 shadow-2xl shadow-slate-950/60';
const INPUT_FIELD =
  'min-h-[44px] rounded-xl bg-slate-950 border border-slate-700/80 text-base text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 transition-colors';
const FIELD_LABEL = 'block text-xs font-semibold text-slate-300';
const TOUCH_PRESS =
  'select-none touch-manipulation active:scale-[0.97] transition-all duration-150';
const TOUCH_PRESS_SOFT =
  'select-none touch-manipulation active:scale-[0.95] transition-all duration-150';

const WEDGE_TYPE_OPTIONS: { value: WedgeType; label: string }[] = [
  { value: 'POINTS', label: 'Points' },
  { value: 'FREE_LETTER', label: 'Free Letter' },
  { value: 'DOUBLE_POINTS', label: 'Star x2' },
  { value: 'SKIP_TURN', label: 'Skip Turn' },
  { value: 'OOPS_HALF', label: 'Oops (-50%)' },
  { value: 'BANKRUPT', label: 'Bankrupt' },
];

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
  if (words.length === 0) return ['HELLO'];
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

const WheelPreviewSvg: React.FC<{ wedges: WheelWedgeConfig[] }> = ({ wedges }) => {
  const count = Math.max(1, wedges.length);
  const sliceDeg = 360 / count;
  const radius = 150;
  const cx = 180;
  const cy = 180;

  const slices = useMemo(() => {
    return wedges.map((wedge, idx) => {
      const startDeg = idx * sliceDeg - 90;
      const endDeg = (idx + 1) * sliceDeg - 90;
      const midDeg = startDeg + sliceDeg / 2;
      const startRad = (startDeg * Math.PI) / 180;
      const endRad = (endDeg * Math.PI) / 180;
      const midRad = (midDeg * Math.PI) / 180;

      const x1 = cx + Math.cos(startRad) * radius;
      const y1 = cy + Math.sin(startRad) * radius;
      const x2 = cx + Math.cos(endRad) * radius;
      const y2 = cy + Math.sin(endRad) * radius;
      const largeArc = sliceDeg > 180 ? 1 : 0;

      const path = `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;

      const labelR = 96;
      const lx = cx + Math.cos(midRad) * labelR;
      const ly = cy + Math.sin(midRad) * labelR;
      const pegX = cx + Math.cos(startRad) * (radius - 6);
      const pegY = cy + Math.sin(startRad) * (radius - 6);

      const textFill = getContrastingTextColor(wedge.color, wedge.textColor);
      const isLightText = getHexLuminance(textFill) > 145;
      const strokeFill = isLightText ? '#0F172A' : '#FFFFFF';
      const fontSize =
        wedge.label.length > 9
          ? 10
          : wedge.label.length > 6
          ? 12
          : wedge.label.length > 4
          ? 14
          : 16;

      return {
        id: wedge.id,
        path,
        fill: wedge.color,
        label: wedge.label,
        lx,
        ly,
        midDeg,
        pegX,
        pegY,
        textFill,
        strokeFill,
        fontSize,
      };
    });
  }, [wedges, sliceDeg]);

  const bulbs = useMemo(() => {
    return Array.from({ length: 16 }, (_, idx) => {
      const rad = ((idx * (360 / 16) - 90) * Math.PI) / 180;
      return {
        idx,
        x: cx + Math.cos(rad) * (radius + 11),
        y: cy + Math.sin(rad) * (radius + 11),
      };
    });
  }, []);

  return (
    <svg
      viewBox="0 0 360 360"
      className="w-full max-w-[300px] mx-auto drop-shadow-[0_0_32px_rgba(250,204,21,0.22)] select-none"
      role="img"
      aria-label={`Live preview of ${wedges.length}-slice classroom wheel`}
    >
      <circle cx={cx} cy={cy} r={radius + 30} fill="#FACC15" opacity={0.07} />
      <circle
        cx={cx}
        cy={cy}
        r={radius + 20}
        fill="#0F172A"
        stroke="#FACC15"
        strokeWidth={5}
      />
      <circle
        cx={cx}
        cy={cy}
        r={radius + 26}
        fill="none"
        stroke="#FDE68A"
        strokeOpacity={0.3}
        strokeWidth={1.5}
      />
      {bulbs.map((b) => (
        <circle
          key={b.idx}
          cx={b.x}
          cy={b.y}
          r={4.2}
          fill={b.idx % 2 === 0 ? '#FEF08A' : '#F59E0B'}
        />
      ))}

      {slices.map((s) => (
        <g key={s.id}>
          <path d={s.path} fill={s.fill} stroke="#FFFFFF" strokeWidth={2.5} />
          <text
            x={s.lx}
            y={s.ly}
            textAnchor="middle"
            dominantBaseline="central"
            transform={`rotate(${s.midDeg.toFixed(1)} ${s.lx.toFixed(1)} ${s.ly.toFixed(1)})`}
            fill={s.textFill}
            stroke={s.strokeFill}
            strokeWidth={3}
            paintOrder="stroke"
            fontSize={s.fontSize}
            fontWeight={800}
            fontFamily="Fredoka, system-ui, sans-serif"
          >
            {s.label}
          </text>
        </g>
      ))}

      {slices.map((s) => (
        <circle
          key={`peg-${s.id}`}
          cx={s.pegX}
          cy={s.pegY}
          r={3.5}
          fill="#FFFFFF"
          stroke="#0F172A"
          strokeWidth={1.5}
        />
      ))}

      <circle cx={cx} cy={cy} r={34} fill="#FACC15" stroke="#FFFFFF" strokeWidth={4} />
      <text
        x={cx}
        y={cy}
        textAnchor="middle"
        dominantBaseline="central"
        fill="#0F172A"
        fontSize={14}
        fontWeight={800}
        fontFamily="Fredoka, system-ui, sans-serif"
      >
        SPIN!
      </text>

      <polygon
        points={`${cx - 13},10 ${cx + 13},10 ${cx},42`}
        fill="#EF4444"
        stroke="#FFFFFF"
        strokeWidth={3}
      />
    </svg>
  );
};

export const CreatePanel: React.FC<CreatePanelProps> = ({
  pack,
  onChangePack,
  onPlayPack,
  onSaveToLibrary,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<StudioTab>('show');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const activeTheme = STAGE_THEMES[pack.theme];
  const heroPuzzle = pack.puzzles[0];
  const heroPuzzlePreview = useMemo(
    () => (heroPuzzle ? wrapMiniBoardPhrase(heroPuzzle.phrase)[0] : 'WHEEL SHOW'),
    [heroPuzzle]
  );

  const showTempNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const text = await file.text();
    const result = parseGamePackJson(text);
    if (result.error || !result.pack) {
      showTempNotice('error', result.error ?? 'Invalid JSON file.');
      return;
    }
    onChangePack(result.pack);
    showTempNotice('success', `Loaded "${result.pack.title}" from ${file.name}.`);
  };

  const handleExportJson = () => {
    const validPuzzles = pack.puzzles.filter((p) => /[A-Z]/.test(p.phrase.toUpperCase()));
    if (validPuzzles.length === 0) {
      showTempNotice('error', 'Add at least one puzzle with letters before saving.');
      return;
    }
    downloadGamePackJson({ ...pack, puzzles: validPuzzles });
    showTempNotice('success', 'Saved your classroom game settings as a .json file.');
  };

  const handleSaveToApp = () => {
    const validPuzzles = pack.puzzles.filter((p) => /[A-Z]/.test(p.phrase.toUpperCase()));
    if (validPuzzles.length === 0) {
      showTempNotice('error', 'Add at least one puzzle with letters before saving.');
      return;
    }
    onSaveToLibrary?.({ ...pack, puzzles: validPuzzles });
    showTempNotice('success', `Saved "${pack.title}" to your in-app library.`);
  };

  const updateAgePreset = (ageLevel: AgePreset) => {
    const nextVowelCost = pack.vowelCost > 0 ? pack.vowelCost : 150;
    if (ageLevel === 'preschool') {
      onChangePack({
        ...pack,
        ageLevel,
        freeVowels: false,
        vowelCost: nextVowelCost,
        autoRevealFirstLetter: true,
        showClueByDefault: true,
      });
    } else {
      onChangePack({
        ...pack,
        ageLevel,
        freeVowels: false,
        vowelCost: nextVowelCost,
        autoRevealFirstLetter: false,
        showClueByDefault: true,
      });
    }
  };

  const addTeam = () => {
    if (pack.teams.length >= 4) return;
    const idx = pack.teams.length;
    const defaults = ['Red Stars', 'Blue Rockets', 'Green Frogs', 'Yellow Bees'];
    onChangePack({
      ...pack,
      teams: [
        ...pack.teams,
        {
          id: `team-${Date.now()}`,
          name: defaults[idx] ?? `Team ${idx + 1}`,
          color: TEAM_COLOR_SWATCHES[(idx * 2) % TEAM_COLOR_SWATCHES.length],
        },
      ],
    });
  };

  const removeTeam = (id: string) => {
    if (pack.teams.length <= 1) return;
    onChangePack({
      ...pack,
      teams: pack.teams.filter((t) => t.id !== id),
    });
  };

  const addPuzzle = () => {
    const newPuzzle: PuzzleItem = {
      id: `pz-${Date.now()}`,
      category: 'Fun Word',
      phrase: 'SUNNY DAY',
      clue: 'Warm and bright outside!',
    };
    onChangePack({ ...pack, puzzles: [...pack.puzzles, newPuzzle] });
  };

  const updatePuzzle = (id: string, patch: Partial<PuzzleItem>) => {
    onChangePack({
      ...pack,
      puzzles: pack.puzzles.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  };

  const movePuzzle = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pack.puzzles.length) return;
    const next = [...pack.puzzles];
    [next[index], next[target]] = [next[target], next[index]];
    onChangePack({ ...pack, puzzles: next });
  };

  const removePuzzle = (id: string) => {
    if (pack.puzzles.length <= 1) return;
    onChangePack({ ...pack, puzzles: pack.puzzles.filter((p) => p.id !== id) });
  };

  const updateWedge = (id: string, patch: Partial<WheelWedgeConfig>) => {
    onChangePack({
      ...pack,
      wedges: pack.wedges.map((w) => (w.id === id ? { ...w, ...patch } : w)),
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
          id: `wedge-${Date.now()}`,
          label: '250',
          type: 'POINTS',
          value: 250,
          color,
          textColor: getHexLuminance(color) > 145 ? '#0F172A' : '#FFFFFF',
        },
      ],
    });
  };

  const removeWedge = (id: string) => {
    if (pack.wedges.length <= 6) return;
    onChangePack({ ...pack, wedges: pack.wedges.filter((w) => w.id !== id) });
  };

  const tabs: { id: StudioTab; label: string; count?: string; icon: React.ReactNode }[] = [
    {
      id: 'show',
      label: 'Show & Theme',
      icon: <Sparkles className="w-4 h-4" />,
    },
    {
      id: 'teams',
      label: 'Teams & Rules',
      count: `${pack.teams.length}`,
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'puzzles',
      label: 'Puzzle Rounds',
      count: `${pack.puzzles.length}`,
      icon: <LayoutGrid className="w-4 h-4" />,
    },
    {
      id: 'wheel',
      label: 'Wheel Builder',
      count: `${pack.wedges.length}`,
      icon: <Disc className="w-4 h-4" />,
    },
  ];

  return (
    <div className="relative flex-1 overflow-x-hidden">
      {/* Subtle Ambient Studio Glow */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-28 -top-16 h-80 w-80 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="absolute right-0 top-32 h-72 w-72 rounded-full bg-indigo-500/12 blur-3xl" />
      </div>

      <main className="relative z-10 mx-auto w-full max-w-[1200px] px-4 sm:px-6 pt-2 sm:pt-4 space-y-5 sm:space-y-6 pb-[max(7.5rem,calc(env(safe-area-inset-bottom)+6.5rem))]">
        {/* Visual-First Live Stage Preview Hero */}
        <section className="relative overflow-hidden rounded-[28px] border border-white/12 bg-slate-900 shadow-[0_22px_60px_rgba(0,0,0,0.6)]">
          {/* Atmospheric Live Stage Backdrop */}
          <div aria-hidden="true" className="absolute inset-0">
            <img
              src={activeTheme.imageUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-50 scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/82 to-slate-950/50" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/20 to-slate-950/35" />
          </div>

          <div className="relative z-10 p-5 sm:p-7 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            {/* Left: Live Marquee & Mini Stage Strip */}
            <div className="min-w-0 space-y-3.5 max-w-2xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300/90">
                Live Stage Preview · {activeTheme.name}
              </p>

              <div className="space-y-1.5">
                <h1 className="font-display font-bold text-2xl sm:text-4xl text-white tracking-tight leading-tight text-balance">
                  {pack.title || 'Untitled Classroom Show'}
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="tabular-nums">
                    {pack.puzzles.length} {pack.puzzles.length === 1 ? 'puzzle' : 'puzzles'}
                  </span>
                  <span aria-hidden="true" className="text-slate-500">
                    ·
                  </span>
                  <span className="tabular-nums">
                    {pack.teams.length} {pack.teams.length === 1 ? 'team' : 'teams'}
                  </span>
                  <span aria-hidden="true" className="text-slate-500">
                    ·
                  </span>
                  <span>
                    {pack.freeVowels ? 'Free vowels' : `Vowels ${pack.vowelCost} pts`}
                  </span>
                  <span aria-hidden="true" className="text-slate-500">
                    ·
                  </span>
                  <span className="tabular-nums">{pack.wedges.length} wheel slices</span>
                </p>
              </div>

              {/* Live Team Dots & Round 1 Tile Silhouette */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <div className="flex items-center gap-1.5">
                  {pack.teams.map((team) => (
                    <span
                      key={`hero-team-${team.id}`}
                      title={team.name}
                      className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/75 backdrop-blur-sm border border-white/10 pl-1.5 pr-2.5 py-1 text-xs font-semibold text-slate-200"
                    >
                      <svg viewBox="0 0 12 12" className="w-2.5 h-2.5 shrink-0" aria-hidden="true">
                        <circle cx="6" cy="6" r="6" fill={team.color} />
                      </svg>
                      <span className="truncate max-w-[92px]">{team.name}</span>
                    </span>
                  ))}
                </div>

                {heroPuzzle && (
                  <div
                    aria-hidden="true"
                    className="hidden sm:flex items-center gap-1 rounded-xl bg-slate-950/75 backdrop-blur-sm border border-amber-400/30 px-2.5 py-1.5"
                  >
                    {heroPuzzlePreview
                      .slice(0, 10)
                      .split('')
                      .map((ch, i) =>
                        ch === ' ' ? (
                          <span key={i} className="w-1.5" />
                        ) : (
                          <span
                            key={i}
                            className="w-4 h-5 rounded-[4px] bg-white/95 text-slate-950 font-display font-bold text-[10px] flex items-center justify-center"
                          >
                            {ch}
                          </span>
                        )
                      )}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Focused Focal Launch CTA + Compact Frosted Action Bar */}
            <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onPlayPack(pack)}
                className={`min-h-[48px] px-6 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 text-slate-950 font-display font-bold text-base flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer shadow-[0_0_28px_rgba(250,204,21,0.38)] ${TOUCH_PRESS}`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Launch Show</span>
              </button>

              <div className="flex items-center justify-between sm:justify-start gap-1 p-1 rounded-2xl bg-slate-950/75 backdrop-blur-md border border-white/10">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportJson}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={handleSaveToApp}
                  className={`min-h-[44px] flex-1 sm:flex-none px-3 rounded-xl hover:bg-emerald-500/15 text-emerald-200 font-semibold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${TOUCH_PRESS_SOFT}`}
                >
                  <BookmarkCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Save to App</span>
                </button>

                <span aria-hidden="true" className="h-5 w-px bg-white/10 shrink-0" />

                <button
                  type="button"
                  onClick={handleExportJson}
                  className={`min-h-[44px] flex-1 sm:flex-none px-3 rounded-xl hover:bg-white/8 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${TOUCH_PRESS_SOFT}`}
                >
                  <Download className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>Save .json</span>
                </button>

                <span aria-hidden="true" className="h-5 w-px bg-white/10 shrink-0" />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`min-h-[44px] flex-1 sm:flex-none px-3 rounded-xl hover:bg-white/8 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${TOUCH_PRESS_SOFT}`}
                >
                  <Upload className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Open .json</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {notice && (
          <div
            role="status"
            className={`rounded-2xl px-4 py-3 text-sm font-medium flex items-center gap-2.5 border ${
              notice.type === 'success'
                ? 'bg-emerald-950/85 border-emerald-500/45 text-emerald-200'
                : 'bg-rose-950/85 border-rose-500/45 text-rose-200'
            }`}
          >
            {notice.type === 'success' ? (
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Modern Sleek Horizontal Studio Section Switcher */}
        <nav
          aria-label="Game Studio Sections"
          className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-900/80 backdrop-blur-md border border-white/8 overflow-x-auto"
        >
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 min-w-fit min-h-[46px] px-4 py-2 rounded-xl font-display font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer ${TOUCH_PRESS} ${
                  isSelected
                    ? 'bg-amber-400/16 text-amber-200 ring-1 ring-amber-400/50 shadow-[0_0_20px_rgba(250,204,21,0.12)]'
                    : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
                }`}
              >
                <span className={isSelected ? 'text-amber-300' : 'text-slate-500'}>
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
                {tab.count && (
                  <span
                    className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded-md tabular-nums ${
                      isSelected
                        ? 'bg-amber-400/20 text-amber-200'
                        : 'bg-slate-800/90 text-slate-400'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* TAB 1: SHOW & THEME */}
        {activeTab === 'show' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
            {/* Left Column: Show Identity, Age Level & Quick-Start Packs */}
            <section className={`lg:col-span-5 ${GLASS_CARD} p-5 sm:p-6 space-y-6`}>
              <div className="space-y-4">
                <div>
                  <h2 className="font-display font-bold text-lg text-white">Show Identity</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Name your broadcast and tune reading helpers for your grade level.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="pack-title" className={FIELD_LABEL}>
                    TV Marquee Title
                  </label>
                  <input
                    id="pack-title"
                    type="text"
                    value={pack.title}
                    onChange={(e) => onChangePack({ ...pack, title: e.target.value })}
                    maxLength={48}
                    placeholder="e.g., Grade 1 Phonics & Animals Show"
                    className={`w-full px-3.5 font-medium ${INPUT_FIELD}`}
                  />
                </div>

                <div className="space-y-2">
                  <span className={FIELD_LABEL}>Age Level Preset</span>
                  <div className="space-y-2">
                    {[
                      {
                        id: 'preschool' as const,
                        label: 'Preschool (Ages 3–5)',
                        desc: 'Auto-reveals the first letter & shows clues for early readers.',
                      },
                      {
                        id: 'early-elementary' as const,
                        label: 'Grades 1–2 (Ages 6–8)',
                        desc: 'Balanced classroom pace with clues enabled by default.',
                      },
                      {
                        id: 'elementary' as const,
                        label: 'Grades 3–5 (Ages 8–11)',
                        desc: 'Classic TV game-show rules with full puzzle discovery.',
                      },
                    ].map((opt) => {
                      const active = pack.ageLevel === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateAgePreset(opt.id)}
                          className={`w-full text-left min-h-[44px] px-4 py-3 rounded-2xl border cursor-pointer ${TOUCH_PRESS} ${
                            active
                              ? 'bg-amber-400/12 border-amber-400/75 text-amber-100 shadow-[0_0_20px_rgba(250,204,21,0.08)]'
                              : 'bg-slate-950/60 border-white/6 hover:border-white/15 text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-sm">{opt.label}</span>
                            {active && (
                              <span className="h-5 w-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{opt.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Quick-Start Classroom Packs */}
              <div className="pt-5 border-t border-white/8 space-y-3">
                <div>
                  <h3 className="font-display font-bold text-base text-white">
                    Quick-Start Classroom Packs
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Tap any starter kit to load ready-to-play puzzles, teams, and wheel slices.
                  </p>
                </div>
                <div className="space-y-2">
                  {SAMPLE_PACKS.map((sample) => {
                    const thumb = STAGE_THEMES[sample.pack.theme].imageUrl;
                    return (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => {
                          onChangePack(sample.pack);
                          showTempNotice('success', `Loaded starter pack "${sample.pack.title}".`);
                        }}
                        className={`group w-full text-left min-h-[56px] p-2.5 rounded-2xl bg-slate-950/65 border border-white/6 hover:border-amber-400/45 hover:bg-slate-800/60 cursor-pointer flex items-center gap-3 ${TOUCH_PRESS}`}
                      >
                        <img
                          src={thumb}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-12 h-9 rounded-xl object-cover shrink-0 ring-1 ring-white/10"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block font-display font-bold text-sm text-white truncate">
                            {sample.label}
                          </span>
                          <span className="block text-xs text-slate-400 mt-0.5 truncate">
                            {sample.pack.puzzles.length} puzzles · {sample.pack.teams.length} teams ·{' '}
                            {STAGE_THEMES[sample.pack.theme].name}
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-amber-300 shrink-0 transition-colors" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Right Column: Visual TV Stage Theme Showcase */}
            <section className={`lg:col-span-7 ${GLASS_CARD} p-5 sm:p-6 space-y-4`}>
              <div>
                <h2 className="font-display font-bold text-lg text-white">TV Stage Backdrop</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Choose the illustrated TV studio backdrop projected to your class.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(Object.keys(STAGE_THEMES) as StageThemeId[]).map((themeId) => {
                  const theme = STAGE_THEMES[themeId];
                  const selected = pack.theme === themeId;
                  return (
                    <button
                      key={themeId}
                      type="button"
                      onClick={() => onChangePack({ ...pack, theme: themeId })}
                      className={`group relative rounded-2xl overflow-hidden border-2 text-left cursor-pointer bg-slate-950 ${TOUCH_PRESS} ${
                        selected
                          ? 'border-amber-400 shadow-[0_0_28px_rgba(250,204,21,0.22)]'
                          : 'border-white/8 hover:border-white/25'
                      }`}
                    >
                      <div className="aspect-video w-full bg-slate-950 overflow-hidden relative">
                        <img
                          src={theme.imageUrl}
                          alt={`${theme.name} stage preview`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent" />
                        {selected && (
                          <span className="absolute top-3 right-3 h-7 w-7 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg">
                            <Check className="w-4 h-4 stroke-[3]" />
                          </span>
                        )}
                        <div className="absolute bottom-0 inset-x-0 p-3.5">
                          <p className="font-display font-bold text-base text-white leading-tight">
                            {theme.name}
                          </p>
                          <p className="text-xs text-slate-300 line-clamp-1 mt-0.5">
                            {theme.tagline}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: TEAMS & RULES */}
        {activeTab === 'teams' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
            {/* Teams Editor + Live Mini Podium Preview */}
            <section className={`lg:col-span-7 ${GLASS_CARD} p-5 sm:p-6 space-y-5`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-lg text-white">
                    Classroom Teams ({pack.teams.length}/4)
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Each team appears as an animated scoreboard podium on the TV stage.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={pack.teams.length >= 4}
                  onClick={addTeam}
                  className={`shrink-0 min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 text-sm font-display font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${TOUCH_PRESS}`}
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Team</span>
                </button>
              </div>

              {/* Mini TV Podium Preview Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-2xl bg-slate-950/85 border border-white/8">
                {pack.teams.map((team, idx) => (
                  <div
                    key={`preview-${team.id}`}
                    className="rounded-xl bg-slate-900 border border-white/8 overflow-hidden text-center"
                  >
                    <svg viewBox="0 0 100 8" className="w-full h-2 block" preserveAspectRatio="none">
                      <rect x="0" y="0" width="100" height="8" fill={team.color} />
                    </svg>
                    <div className="px-2 py-2.5">
                      <p className="font-display font-bold text-xs text-white truncate">
                        {team.name || `Team ${idx + 1}`}
                      </p>
                      <p className="font-mono text-[11px] font-bold text-amber-300 tabular-nums mt-0.5">
                        0 pts
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="divide-y divide-white/8">
                {pack.teams.map((team, idx) => (
                  <div key={team.id} className="py-4 first:pt-1 last:pb-0 space-y-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="color"
                        aria-label={`Color for ${team.name}`}
                        value={team.color}
                        onChange={(e) =>
                          onChangePack({
                            ...pack,
                            teams: pack.teams.map((t) =>
                              t.id === team.id ? { ...t, color: e.target.value } : t
                            ),
                          })
                        }
                        className="h-11 w-11 rounded-xl border border-slate-700 bg-slate-950 cursor-pointer shrink-0 p-1"
                      />
                      <input
                        type="text"
                        value={team.name}
                        maxLength={20}
                        onChange={(e) =>
                          onChangePack({
                            ...pack,
                            teams: pack.teams.map((t) =>
                              t.id === team.id ? { ...t, name: e.target.value } : t
                            ),
                          })
                        }
                        placeholder={`Team ${idx + 1}`}
                        className={`flex-1 min-w-0 px-3.5 font-semibold ${INPUT_FIELD}`}
                      />
                      <button
                        type="button"
                        disabled={pack.teams.length <= 1}
                        onClick={() => removeTeam(team.id)}
                        aria-label={`Remove ${team.name}`}
                        className={`h-11 w-11 rounded-xl border border-white/8 bg-slate-950 hover:bg-rose-950/60 hover:border-rose-500/60 hover:text-rose-300 disabled:opacity-30 flex items-center justify-center text-slate-400 cursor-pointer shrink-0 ${TOUCH_PRESS_SOFT}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap pl-1">
                      <span className="text-xs text-slate-500 mr-1">Color:</span>
                      {TEAM_COLOR_SWATCHES.map((swatch) => {
                        const isCurrent = team.color.toLowerCase() === swatch.toLowerCase();
                        return (
                          <button
                            key={swatch}
                            type="button"
                            aria-label={`Set ${team.name} color to ${swatch}`}
                            onClick={() =>
                              onChangePack({
                                ...pack,
                                teams: pack.teams.map((t) =>
                                  t.id === team.id ? { ...t, color: swatch } : t
                                ),
                              })
                            }
                            className={`h-8 w-8 rounded-full flex items-center justify-center cursor-pointer ${TOUCH_PRESS_SOFT} ${
                              isCurrent
                                ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-slate-900'
                                : 'opacity-80 hover:opacity-100'
                            }`}
                          >
                            <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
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

            {/* Classroom Rules with Tactile Toggle Switches */}
            <section className={`lg:col-span-5 ${GLASS_CARD} p-5 sm:p-6 space-y-5`}>
              <div>
                <h2 className="font-display font-bold text-lg text-white">Game Rules</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Adjust vowel pricing and reading helpers for your class.
                </p>
              </div>

              <div className="divide-y divide-white/8">
                {/* Rule 1: Paid Vowels */}
                <div className="py-4 first:pt-0 space-y-3">
                  <label className="flex items-start justify-between gap-4 cursor-pointer min-h-[44px]">
                    <span className="text-sm text-slate-400 leading-relaxed">
                      <strong className="block text-white font-semibold">
                        Paid Vowels (A, E, I, O, U)
                      </strong>
                      Teams spend points to buy vowels. Vowels automatically lock when a team does
                      not have enough points.
                    </span>
                    <span className="relative inline-flex shrink-0 items-center mt-1">
                      <input
                        type="checkbox"
                        checked={!pack.freeVowels}
                        onChange={(e) => {
                          const paid = e.target.checked;
                          onChangePack({
                            ...pack,
                            freeVowels: !paid,
                            vowelCost: paid && pack.vowelCost <= 0 ? 150 : pack.vowelCost,
                          });
                        }}
                        className="sr-only peer"
                      />
                      <span className="w-11 h-6 rounded-full bg-slate-700 peer-checked:bg-amber-400 peer-focus-visible:ring-2 peer-focus-visible:ring-amber-300 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-5" />
                    </span>
                  </label>

                  {!pack.freeVowels && (
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <label htmlFor="vowel-cost" className="text-xs font-semibold text-slate-300">
                        Vowel Cost (pts)
                      </label>
                      <input
                        id="vowel-cost"
                        type="number"
                        min={50}
                        max={500}
                        step={50}
                        value={pack.vowelCost}
                        onChange={(e) =>
                          onChangePack({
                            ...pack,
                            vowelCost: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className={`w-28 px-3 text-right font-mono font-bold tabular-nums ${INPUT_FIELD}`}
                      />
                    </div>
                  )}
                </div>

                {/* Rule 2: Auto-Reveal First Letter */}
                <div className="py-4">
                  <label className="flex items-start justify-between gap-4 cursor-pointer min-h-[44px]">
                    <span className="text-sm text-slate-400 leading-relaxed">
                      <strong className="block text-white font-semibold">
                        Auto-Reveal First Letter
                      </strong>
                      Opens the starting letter at the beginning of each round for preschool &amp;
                      early readers.
                    </span>
                    <span className="relative inline-flex shrink-0 items-center mt-1">
                      <input
                        type="checkbox"
                        checked={pack.autoRevealFirstLetter}
                        onChange={(e) =>
                          onChangePack({ ...pack, autoRevealFirstLetter: e.target.checked })
                        }
                        className="sr-only peer"
                      />
                      <span className="w-11 h-6 rounded-full bg-slate-700 peer-checked:bg-amber-400 peer-focus-visible:ring-2 peer-focus-visible:ring-amber-300 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-5" />
                    </span>
                  </label>
                </div>

                {/* Rule 3: Show Teacher Clue */}
                <div className="py-4 last:pb-0">
                  <label className="flex items-start justify-between gap-4 cursor-pointer min-h-[44px]">
                    <span className="text-sm text-slate-400 leading-relaxed">
                      <strong className="block text-white font-semibold">
                        Show Teacher Clue on TV
                      </strong>
                      Displays the kid-friendly hint ribbon under the puzzle board automatically.
                    </span>
                    <span className="relative inline-flex shrink-0 items-center mt-1">
                      <input
                        type="checkbox"
                        checked={pack.showClueByDefault}
                        onChange={(e) =>
                          onChangePack({ ...pack, showClueByDefault: e.target.checked })
                        }
                        className="sr-only peer"
                      />
                      <span className="w-11 h-6 rounded-full bg-slate-700 peer-checked:bg-amber-400 peer-focus-visible:ring-2 peer-focus-visible:ring-amber-300 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-5 after:h-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-5" />
                    </span>
                  </label>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: PUZZLE ROUNDS */}
        {activeTab === 'puzzles' && (
          <section className={`${GLASS_CARD} p-5 sm:p-6 space-y-5`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/8">
              <div className="min-w-0">
                <h2 className="font-display font-bold text-lg text-white">
                  Puzzle Rounds ({pack.puzzles.length})
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Keep phrases short (1–3 words) for early readers. Live board tiles preview how
                  each phrase wraps on the TV.
                </p>
              </div>
              <button
                type="button"
                onClick={addPuzzle}
                className={`shrink-0 min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-display font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${TOUCH_PRESS}`}
              >
                <Plus className="w-4 h-4" />
                <span>Add Puzzle Round</span>
              </button>
            </div>

            <div className="space-y-4">
              {pack.puzzles.map((puzzle, index) => {
                const previewLines = wrapMiniBoardPhrase(puzzle.phrase);
                return (
                  <div
                    key={puzzle.id}
                    className="rounded-2xl bg-slate-950/60 border border-white/8 p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-base text-amber-300 tabular-nums">
                        Round {index + 1}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => movePuzzle(index, -1)}
                          aria-label="Move round up"
                          className={`h-10 w-10 rounded-xl border border-white/8 bg-slate-900 hover:bg-slate-800 text-slate-300 disabled:opacity-30 flex items-center justify-center cursor-pointer ${TOUCH_PRESS_SOFT}`}
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={index === pack.puzzles.length - 1}
                          onClick={() => movePuzzle(index, 1)}
                          aria-label="Move round down"
                          className={`h-10 w-10 rounded-xl border border-white/8 bg-slate-900 hover:bg-slate-800 text-slate-300 disabled:opacity-30 flex items-center justify-center cursor-pointer ${TOUCH_PRESS_SOFT}`}
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={pack.puzzles.length <= 1}
                          onClick={() => removePuzzle(puzzle.id)}
                          aria-label="Delete round"
                          className={`h-10 w-10 rounded-xl border border-white/8 bg-slate-900 hover:bg-rose-950/60 hover:border-rose-500/60 hover:text-rose-300 text-slate-400 disabled:opacity-30 flex items-center justify-center cursor-pointer ${TOUCH_PRESS_SOFT}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                      <div className="lg:col-span-7 space-y-3 min-w-0">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                          <div className="sm:col-span-5 space-y-1">
                            <label className={FIELD_LABEL}>Category</label>
                            <input
                              type="text"
                              value={puzzle.category}
                              maxLength={28}
                              onChange={(e) =>
                                updatePuzzle(puzzle.id, { category: e.target.value })
                              }
                              placeholder="e.g., Friendly Animal"
                              className={`w-full px-3.5 ${INPUT_FIELD}`}
                            />
                          </div>
                          <div className="sm:col-span-7 space-y-1">
                            <label className={FIELD_LABEL}>Hidden Word / Phrase</label>
                            <input
                              type="text"
                              value={puzzle.phrase}
                              maxLength={40}
                              onChange={(e) =>
                                updatePuzzle(puzzle.id, {
                                  phrase: e.target.value
                                    .toUpperCase()
                                    .replace(/[^A-Z0-9\s!?'-]/g, ''),
                                })
                              }
                              placeholder="e.g., HAPPY DOG"
                              className={`w-full px-3.5 font-mono font-bold tracking-wide ${INPUT_FIELD}`}
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className={FIELD_LABEL}>Kid-Friendly Clue (optional)</label>
                          <input
                            type="text"
                            value={puzzle.clue}
                            maxLength={85}
                            onChange={(e) => updatePuzzle(puzzle.id, { clue: e.target.value })}
                            placeholder="e.g., A furry friend that loves to wag its tail!"
                            className={`w-full px-3.5 ${INPUT_FIELD}`}
                          />
                        </div>
                      </div>

                      {/* Illuminated Mini TV Puzzle Board Preview */}
                      <div className="lg:col-span-5 rounded-2xl bg-slate-950 border-2 border-amber-400/55 p-4 space-y-2.5 shadow-[0_0_24px_rgba(250,204,21,0.1)]">
                        <p className="text-xs font-display font-bold text-amber-300 tracking-wide text-center truncate">
                          {puzzle.category || 'Category'}
                        </p>
                        <div className="space-y-1.5 py-1">
                          {previewLines.map((line, lIdx) => (
                            <div
                              key={lIdx}
                              className="flex items-center justify-center gap-1 flex-wrap"
                            >
                              {line.split('').map((ch, cIdx) =>
                                ch === ' ' ? (
                                  <span key={cIdx} className="w-2.5" />
                                ) : (
                                  <span
                                    key={cIdx}
                                    className="w-7 h-8 rounded-md bg-white text-slate-950 font-display font-bold text-sm flex items-center justify-center border-b-2 border-sky-400 shadow-xs"
                                  >
                                    {ch}
                                  </span>
                                )
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 4: WHEEL BUILDER WITH LIVE SVG PREVIEW */}
        {activeTab === 'wheel' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
            {/* Left Sticky Live Wheel Preview */}
            <aside
              className={`lg:col-span-5 lg:sticky lg:top-6 ${GLASS_CARD} p-5 sm:p-6 space-y-5`}
            >
              <div className="text-center space-y-1">
                <h2 className="font-display font-bold text-lg text-white">Live Wheel Preview</h2>
                <p className="text-xs text-slate-400">
                  {pack.wedges.length} slices · Auto-contrast labels match your TV stage
                </p>
              </div>

              <WheelPreviewSvg wedges={pack.wedges} />

              <div className="grid grid-cols-2 gap-2.5 pt-4 border-t border-white/8">
                <button
                  type="button"
                  onClick={() => {
                    onChangePack({ ...pack, wedges: PRESCHOOL_FRIENDLY_WEDGES });
                    showTempNotice('success', 'Applied Preschool-Friendly wheel slices.');
                  }}
                  className={`min-h-[44px] px-3 rounded-xl bg-slate-950/90 border border-white/10 hover:bg-slate-800 hover:border-amber-400/50 text-slate-100 text-xs font-semibold whitespace-nowrap cursor-pointer ${TOUCH_PRESS}`}
                >
                  Preschool Preset
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangePack({ ...pack, wedges: CLASSIC_ELEMENTARY_WEDGES });
                    showTempNotice('success', 'Applied Classic Elementary wheel slices.');
                  }}
                  className={`min-h-[44px] px-3 rounded-xl bg-slate-950/90 border border-white/10 hover:bg-slate-800 hover:border-amber-400/50 text-slate-100 text-xs font-semibold whitespace-nowrap cursor-pointer ${TOUCH_PRESS}`}
                >
                  Classic Preset
                </button>
              </div>
            </aside>

            {/* Right Clean Slice Editor */}
            <section className={`lg:col-span-7 ${GLASS_CARD} p-5 sm:p-6 space-y-4`}>
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/8">
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-lg text-white">
                    Wheel Slices ({pack.wedges.length}/16)
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Use 6 to 16 slices. Changes update the live wheel immediately.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={pack.wedges.length >= 16}
                  onClick={addWedge}
                  className={`shrink-0 min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 text-sm font-display font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${TOUCH_PRESS}`}
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Slice</span>
                </button>
              </div>

              <div className="divide-y divide-white/8">
                {pack.wedges.map((wedge, idx) => (
                  <div
                    key={wedge.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 py-3 first:pt-1 last:pb-0"
                  >
                    <span className="font-mono text-xs font-semibold text-slate-500 w-5 text-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <input
                      type="color"
                      aria-label={`Color for ${wedge.label}`}
                      value={wedge.color}
                      onChange={(e) => {
                        const nextColor = e.target.value;
                        updateWedge(wedge.id, {
                          color: nextColor,
                          textColor: getHexLuminance(nextColor) > 145 ? '#0F172A' : '#FFFFFF',
                        });
                      }}
                      className="h-11 w-11 rounded-xl border border-slate-700 bg-slate-950 cursor-pointer shrink-0 p-1"
                    />
                    <input
                      type="text"
                      value={wedge.label}
                      maxLength={12}
                      aria-label="Slice label"
                      onChange={(e) => updateWedge(wedge.id, { label: e.target.value })}
                      className={`flex-1 min-w-[115px] px-3 font-bold ${INPUT_FIELD}`}
                    />
                    <select
                      aria-label="Slice action type"
                      value={wedge.type}
                      onChange={(e) => {
                        const nextType = e.target.value as WedgeType;
                        const defaultLabel =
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
                        const defaultColor =
                          nextType === 'OOPS_HALF'
                            ? '#4C1D95'
                            : nextType === 'BANKRUPT'
                            ? '#1E293B'
                            : nextType === 'SKIP_TURN'
                            ? '#CBD5E1'
                            : wedge.color;
                        const defaultText =
                          nextType === 'OOPS_HALF'
                            ? '#FDE047'
                            : nextType === 'BANKRUPT'
                            ? '#FCA5A5'
                            : nextType === 'SKIP_TURN'
                            ? '#0F172A'
                            : getHexLuminance(defaultColor) > 145
                            ? '#0F172A'
                            : '#FFFFFF';
                        updateWedge(wedge.id, {
                          type: nextType,
                          label: defaultLabel,
                          color: defaultColor,
                          textColor: defaultText,
                          value:
                            nextType === 'POINTS' ||
                            nextType === 'FREE_LETTER' ||
                            nextType === 'DOUBLE_POINTS'
                              ? wedge.value || 200
                              : 0,
                        });
                      }}
                      className={`w-full sm:w-36 px-2.5 ${INPUT_FIELD}`}
                    >
                      {WEDGE_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {(wedge.type === 'POINTS' ||
                      wedge.type === 'FREE_LETTER' ||
                      wedge.type === 'DOUBLE_POINTS') && (
                      <input
                        type="number"
                        aria-label="Slice points value"
                        min={0}
                        max={5000}
                        step={50}
                        value={wedge.value}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          updateWedge(wedge.id, {
                            value: val,
                            label: wedge.type === 'POINTS' ? `${val}` : wedge.label,
                          });
                        }}
                        className={`w-24 px-2.5 text-right font-mono font-bold tabular-nums ${INPUT_FIELD}`}
                      />
                    )}
                    <button
                      type="button"
                      disabled={pack.wedges.length <= 6}
                      onClick={() => removeWedge(wedge.id)}
                      aria-label="Remove wheel slice"
                      className={`h-11 w-11 rounded-xl border border-white/8 bg-slate-950 hover:bg-rose-950/60 hover:border-rose-500/60 hover:text-rose-300 text-slate-400 disabled:opacity-30 flex items-center justify-center cursor-pointer shrink-0 ${TOUCH_PRESS_SOFT}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
