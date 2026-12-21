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
  Sliders,
} from 'lucide-react';

interface CreatePanelProps {
  pack: GamePack;
  onChangePack: (next: GamePack) => void;
  onPlayPack: (pack: GamePack) => void;
}

type StudioTab = 'show' | 'teams' | 'puzzles' | 'wheel';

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
        wedge.label.length > 9 ? 10 : wedge.label.length > 6 ? 12 : wedge.label.length > 4 ? 14 : 16;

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
      className="w-full max-w-[320px] mx-auto drop-shadow-md select-none"
      role="img"
      aria-label={`Live preview of ${wedges.length}-slice classroom wheel`}
    >
      {/* Outer studio bezel */}
      <circle cx={cx} cy={cy} r={radius + 20} fill="#1E293B" stroke="#FACC15" strokeWidth={5} />
      {bulbs.map((b) => (
        <circle
          key={b.idx}
          cx={b.x}
          cy={b.y}
          r={4.2}
          fill={b.idx % 2 === 0 ? '#FEF08A' : '#F59E0B'}
        />
      ))}

      {/* Colored wheel wedges */}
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

      {/* Outer pegs */}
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

      {/* Center Spin Hub */}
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

      {/* Top Clapper Pointer */}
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
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<StudioTab>('show');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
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

  const tabs: { id: StudioTab; label: string; meta: string; icon: React.ReactNode }[] = [
    {
      id: 'show',
      label: 'Show & Theme',
      meta: STAGE_THEMES[pack.theme].name,
      icon: <Sparkles className="w-4 h-4" />,
    },
    {
      id: 'teams',
      label: 'Teams & Rules',
      meta: `${pack.teams.length} teams · ${pack.freeVowels ? 'Free vowels' : `-${pack.vowelCost} pts`}`,
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'puzzles',
      label: 'Puzzle Rounds',
      meta: `${pack.puzzles.length} ${pack.puzzles.length === 1 ? 'round' : 'rounds'}`,
      icon: <LayoutGrid className="w-4 h-4" />,
    },
    {
      id: 'wheel',
      label: 'Wheel Builder',
      meta: `${pack.wedges.length} slices`,
      icon: <Disc className="w-4 h-4" />,
    },
  ];

  return (
    <main className="mx-auto max-w-[1220px] px-4 sm:px-6 py-7 space-y-6">
      {/* Compact Studio Header & JSON File Actions */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="space-y-1">
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 tracking-tight">
            Teacher Game Studio
          </h1>
          <p className="text-sm text-slate-600">
            Design your classroom TV show and export a{' '}
            <span className="font-mono text-slate-800">.json</span> pack to reuse anytime.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-10 px-4 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-semibold text-sm flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span>Open .json</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="h-10 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors shadow-xs"
          >
            <Download className="w-4 h-4" />
            <span>Save .json</span>
          </button>

          <button
            type="button"
            onClick={() => onPlayPack(pack)}
            className="h-10 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm whitespace-nowrap cursor-pointer transition-colors shadow-xs"
          >
            Launch Show
          </button>
        </div>
      </section>

      {notice && (
        <div
          role="status"
          className={`rounded-lg px-4 py-3 text-sm font-medium flex items-center gap-2.5 border ${
            notice.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          {notice.type === 'success' ? (
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Workspace Tab Navigation */}
      <nav
        aria-label="Game Studio Sections"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`text-left p-3.5 rounded-xl border-2 transition-all cursor-pointer flex items-start gap-3 ${
                isSelected
                  ? 'bg-indigo-50/70 border-indigo-600 text-indigo-950 shadow-xs'
                  : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span
                className={`mt-0.5 p-2 rounded-lg shrink-0 ${
                  isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tab.icon}
              </span>
              <span className="min-w-0">
                <span className="block font-display font-bold text-sm leading-tight truncate">
                  {tab.label}
                </span>
                <span className="block text-xs text-slate-500 mt-0.5 truncate">{tab.meta}</span>
              </span>
            </button>
          );
        })}
      </nav>

      {/* TAB 1: SHOW & THEME */}
      {activeTab === 'show' && (
        <div className="space-y-6">
          {/* Starter Classroom Packs */}
          <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display font-bold text-lg text-slate-900">
                Quick-Start Classroom Packs
              </h2>
              <span className="text-xs text-slate-500">
                Pre-fills puzzles, teams, theme, and wheel in one click
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {SAMPLE_PACKS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => {
                    onChangePack(sample.pack);
                    showTempNotice('success', `Loaded starter pack "${sample.pack.title}".`);
                  }}
                  className="text-left p-4 rounded-xl bg-slate-50 hover:bg-amber-50/70 border border-slate-200 hover:border-amber-400 transition-colors cursor-pointer"
                >
                  <p className="font-display font-bold text-sm text-slate-900">{sample.label}</p>
                  <p className="text-xs text-slate-600 mt-1">
                    {sample.pack.puzzles.length} puzzles · {sample.pack.teams.length} teams ·{' '}
                    {STAGE_THEMES[sample.pack.theme].name}
                  </p>
                </button>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Show Title & Age Level */}
            <section className="lg:col-span-5 rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
              <h2 className="font-display font-bold text-lg text-slate-900">
                Show Title & Grade Level
              </h2>

              <div className="space-y-1.5">
                <label htmlFor="pack-title" className="block text-xs font-semibold text-slate-700">
                  TV Marquee Title
                </label>
                <input
                  id="pack-title"
                  type="text"
                  value={pack.title}
                  onChange={(e) => onChangePack({ ...pack, title: e.target.value })}
                  maxLength={48}
                  placeholder="e.g., Grade 1 Phonics & Animals Show"
                  className="w-full h-11 rounded-lg border border-slate-300 px-3.5 text-sm text-slate-900 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="space-y-2.5">
                <span className="block text-xs font-semibold text-slate-700">
                  Age Level Preset
                </span>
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
                        className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-indigo-50 border-indigo-500 text-indigo-950'
                            : 'bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sm">{opt.label}</span>
                          {active && <Check className="w-4 h-4 text-indigo-600" />}
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* TV Stage Theme Picker */}
            <section className="lg:col-span-7 rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900">TV Stage Theme</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Choose the illustrated TV game-show studio backdrop shown to students.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {(Object.keys(STAGE_THEMES) as StageThemeId[]).map((themeId) => {
                  const theme = STAGE_THEMES[themeId];
                  const selected = pack.theme === themeId;
                  return (
                    <button
                      key={themeId}
                      type="button"
                      onClick={() => onChangePack({ ...pack, theme: themeId })}
                      className={`group rounded-xl overflow-hidden border-2 text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-indigo-600 ring-2 ring-indigo-200'
                          : 'border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <div className="aspect-video w-full bg-slate-900 overflow-hidden relative">
                        <img
                          src={theme.imageUrl}
                          alt={`${theme.name} stage preview`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                        {selected && (
                          <span className="absolute top-2.5 right-2.5 h-7 w-7 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                            <Check className="w-4 h-4" />
                          </span>
                        )}
                      </div>
                      <div className="p-3 bg-white">
                        <p className="font-display font-bold text-sm text-slate-900">
                          {theme.name}
                        </p>
                        <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                          {theme.tagline}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: TEAMS & RULES */}
      {activeTab === 'teams' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Teams Editor */}
          <section className="lg:col-span-7 rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900">
                  Classroom Teams ({pack.teams.length}/4)
                </h2>
                <p className="text-xs text-slate-500">
                  Each team gets a colorful animated podium along the bottom of the TV stage.
                </p>
              </div>
              <button
                type="button"
                disabled={pack.teams.length >= 4}
                onClick={addTeam}
                className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Team</span>
              </button>
            </div>

            <div className="space-y-3">
              {pack.teams.map((team, idx) => (
                <div
                  key={team.id}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                >
                  <div className="flex items-center gap-3">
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
                      className="h-10 w-10 rounded-lg border border-slate-300 cursor-pointer shrink-0 p-0.5 bg-white"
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
                      className="flex-1 h-10 rounded-lg bg-white border border-slate-300 px-3.5 text-sm font-semibold text-slate-900 focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      disabled={pack.teams.length <= 1}
                      onClick={() => removeTeam(team.id)}
                      aria-label={`Remove ${team.name}`}
                      className="h-10 w-10 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 disabled:opacity-30 flex items-center justify-center text-slate-500 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Quick Team Color Swatches */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-medium text-slate-500 mr-1">
                      Quick colors:
                    </span>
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
                          className={`h-6 w-6 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-110 ${
                            isCurrent ? 'ring-2 ring-offset-1 ring-slate-900' : ''
                          }`}
                        >
                          <svg viewBox="0 0 24 24" className="w-6 h-6">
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

          {/* Classroom Rules */}
          <section className="lg:col-span-5 rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-indigo-600" />
              <h2 className="font-display font-bold text-lg text-slate-900">Classroom Rules</h2>
            </div>

            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <label className="flex items-start gap-3 cursor-pointer">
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
                    className="mt-1 h-4 w-4 rounded accent-indigo-600"
                  />
                  <span className="text-sm text-slate-700">
                    <strong className="block text-slate-900">Paid Vowels (A, E, I, O, U)</strong>
                    Teams spend points to buy vowels. Vowels automatically lock when a team does not
                    have enough points.
                  </span>
                </label>

                {!pack.freeVowels && (
                  <div className="pl-7 flex items-center gap-3 pt-1">
                    <label htmlFor="vowel-cost" className="text-xs font-semibold text-slate-700">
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
                      className="w-24 h-9 rounded-lg bg-white border border-slate-300 px-3 text-sm font-mono font-bold tabular-nums text-slate-900"
                    />
                  </div>
                )}
              </div>

              <label className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pack.autoRevealFirstLetter}
                  onChange={(e) =>
                    onChangePack({ ...pack, autoRevealFirstLetter: e.target.checked })
                  }
                  className="mt-1 h-4 w-4 rounded accent-indigo-600"
                />
                <span className="text-sm text-slate-700">
                  <strong className="block text-slate-900">Auto-Reveal First Letter</strong>
                  Opens the starting letter at the beginning of each round to help preschool &amp;
                  early readers.
                </span>
              </label>

              <label className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pack.showClueByDefault}
                  onChange={(e) =>
                    onChangePack({ ...pack, showClueByDefault: e.target.checked })
                  }
                  className="mt-1 h-4 w-4 rounded accent-indigo-600"
                />
                <span className="text-sm text-slate-700">
                  <strong className="block text-slate-900">Show Teacher Clue on TV</strong>
                  Displays the kid-friendly hint ribbon under the puzzle board automatically.
                </span>
              </label>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: PUZZLE ROUNDS */}
      {activeTab === 'puzzles' && (
        <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg text-slate-900">
                Puzzle Rounds ({pack.puzzles.length})
              </h2>
              <p className="text-xs text-slate-500">
                Keep phrases short (1–3 words) for preschool &amp; early elementary readers. Each
                card previews how your phrase fits on the TV board.
              </p>
            </div>
            <button
              type="button"
              onClick={addPuzzle}
              className="h-10 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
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
                  className="rounded-xl bg-slate-50 border border-slate-200 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm text-indigo-700">
                      Round {index + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => movePuzzle(index, -1)}
                        aria-label="Move round up"
                        className="p-1.5 rounded-md bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === pack.puzzles.length - 1}
                        onClick={() => movePuzzle(index, 1)}
                        aria-label="Move round down"
                        className="p-1.5 rounded-md bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={pack.puzzles.length <= 1}
                        onClick={() => removePuzzle(puzzle.id)}
                        aria-label="Delete round"
                        className="p-1.5 rounded-md bg-white border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    <div className="lg:col-span-7 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-5 space-y-1">
                          <label className="block text-xs font-semibold text-slate-600">
                            Category
                          </label>
                          <input
                            type="text"
                            value={puzzle.category}
                            maxLength={28}
                            onChange={(e) =>
                              updatePuzzle(puzzle.id, { category: e.target.value })
                            }
                            placeholder="e.g., Friendly Animal"
                            className="w-full h-10 rounded-lg bg-white border border-slate-300 px-3 text-sm text-slate-900 focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                        <div className="sm:col-span-7 space-y-1">
                          <label className="block text-xs font-semibold text-slate-600">
                            Hidden Word / Phrase
                          </label>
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
                            className="w-full h-10 rounded-lg bg-white border border-slate-300 px-3 text-sm font-mono font-bold tracking-wide text-slate-900 focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-600">
                          Kid-Friendly Clue (optional)
                        </label>
                        <input
                          type="text"
                          value={puzzle.clue}
                          maxLength={85}
                          onChange={(e) => updatePuzzle(puzzle.id, { clue: e.target.value })}
                          placeholder="e.g., A furry friend that loves to wag its tail!"
                          className="w-full h-9 rounded-lg bg-white border border-slate-300 px-3 text-sm text-slate-700 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    {/* Live Mini TV Board Tile Preview */}
                    <div className="lg:col-span-5 rounded-xl bg-slate-900 border-2 border-amber-400/70 p-3.5 space-y-2">
                      <p className="text-[11px] font-display font-bold text-amber-300 uppercase tracking-wider text-center truncate">
                        {puzzle.category || 'CATEGORY'}
                      </p>
                      <div className="space-y-1.5 py-1">
                        {previewLines.map((line, lIdx) => (
                          <div key={lIdx} className="flex items-center justify-center gap-1 flex-wrap">
                            {line.split('').map((ch, cIdx) =>
                              ch === ' ' ? (
                                <span key={cIdx} className="w-2.5" />
                              ) : (
                                <span
                                  key={cIdx}
                                  className="w-6 h-7 rounded bg-white text-slate-900 font-display font-bold text-xs flex items-center justify-center border-b-2 border-sky-400"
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Sticky Live Wheel Preview */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24 rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="text-center space-y-1">
              <h2 className="font-display font-bold text-lg text-slate-900">
                Live Wheel Preview
              </h2>
              <p className="text-xs text-slate-500">
                {pack.wedges.length} slices · Auto-contrast labels match your TV stage
              </p>
            </div>

            <WheelPreviewSvg wedges={pack.wedges} />

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  onChangePack({ ...pack, wedges: PRESCHOOL_FRIENDLY_WEDGES });
                  showTempNotice('success', 'Applied Preschool-Friendly wheel slices.');
                }}
                className="h-9 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Preschool Preset
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangePack({ ...pack, wedges: CLASSIC_ELEMENTARY_WEDGES });
                  showTempNotice('success', 'Applied Classic Elementary wheel slices.');
                }}
                className="h-9 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Classic Preset
              </button>
            </div>
          </aside>

          {/* Right Spacious Slice Editor */}
          <section className="lg:col-span-7 rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900">
                  Wheel Slices ({pack.wedges.length}/16)
                </h2>
                <p className="text-xs text-slate-500">
                  Use 6 to 16 slices. Colors and labels update the preview immediately.
                </p>
              </div>
              <button
                type="button"
                disabled={pack.wedges.length >= 16}
                onClick={addWedge}
                className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Slice</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {pack.wedges.map((wedge, idx) => (
                <div
                  key={wedge.id}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <span className="font-mono text-xs font-semibold text-slate-400 w-5 text-center shrink-0">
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
                    className="h-10 w-10 rounded-lg border border-slate-300 cursor-pointer shrink-0 p-0.5 bg-white"
                  />
                  <input
                    type="text"
                    value={wedge.label}
                    maxLength={12}
                    aria-label="Slice label"
                    onChange={(e) => updateWedge(wedge.id, { label: e.target.value })}
                    className="flex-1 min-w-[110px] h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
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
                    className="w-36 h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-800 focus:outline-none focus:border-indigo-500"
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
                      className="w-20 h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-mono font-bold tabular-nums text-slate-900 focus:outline-none focus:border-indigo-500"
                    />
                  )}
                  <button
                    type="button"
                    disabled={pack.wedges.length <= 6}
                    onClick={() => removeWedge(wedge.id)}
                    aria-label="Remove wheel slice"
                    className="h-10 w-10 rounded-lg border border-slate-200 bg-white text-slate-400 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 disabled:opacity-30 flex items-center justify-center cursor-pointer shrink-0"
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
  );
};
