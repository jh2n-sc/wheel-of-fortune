import React, { useRef, useState } from 'react';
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
  Play,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Check,
  AlertCircle,
} from 'lucide-react';

interface CreatePanelProps {
  pack: GamePack;
  onChangePack: (next: GamePack) => void;
  onPlayPack: (pack: GamePack) => void;
}

const WEDGE_TYPE_OPTIONS: { value: WedgeType; label: string }[] = [
  { value: 'POINTS', label: 'Points' },
  { value: 'FREE_LETTER', label: 'Free Letter' },
  { value: 'DOUBLE_POINTS', label: 'Star x2' },
  { value: 'SKIP_TURN', label: 'Skip Turn' },
  { value: 'OOPS_HALF', label: 'Oops (-50%)' },
  { value: 'BANKRUPT', label: 'Bankrupt' },
];

export const CreatePanel: React.FC<CreatePanelProps> = ({
  pack,
  onChangePack,
  onPlayPack,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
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
    if (ageLevel === 'preschool') {
      onChangePack({
        ...pack,
        ageLevel,
        freeVowels: true,
        autoRevealFirstLetter: true,
        showClueByDefault: true,
      });
    } else if (ageLevel === 'early-elementary') {
      onChangePack({
        ...pack,
        ageLevel,
        freeVowels: true,
        autoRevealFirstLetter: false,
        showClueByDefault: true,
      });
    } else {
      onChangePack({
        ...pack,
        ageLevel,
        freeVowels: false,
        vowelCost: 150,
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
    onChangePack({
      ...pack,
      wedges: [
        ...pack.wedges,
        {
          id: `wedge-${Date.now()}`,
          label: '250',
          type: 'POINTS',
          value: 250,
          color: TEAM_COLOR_SWATCHES[pack.wedges.length % TEAM_COLOR_SWATCHES.length],
          textColor: '#FFFFFF',
        },
      ],
    });
  };

  const removeWedge = (id: string) => {
    if (pack.wedges.length <= 6) return;
    onChangePack({ ...pack, wedges: pack.wedges.filter((w) => w.id !== id) });
  };

  return (
    <main className="mx-auto max-w-[1280px] px-4 sm:px-6 py-8 space-y-8">
      {/* Page Title & JSON Save/Load Action Bar */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-slate-200">
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-indigo-600">Teacher Game Builder</p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl text-slate-900 tracking-tight">
            Create Classroom Game Settings
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
            Customize themes, teams, wheel slices, and kid-friendly puzzles. Save everything to a <span className="font-mono text-slate-800">.json</span> file to load anytime on the classroom TV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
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
            className="h-11 px-4 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-semibold text-sm flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span>Open .json File</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="h-11 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors shadow-xs"
          >
            <Download className="w-4 h-4" />
            <span>Save to .json</span>
          </button>

          <button
            type="button"
            onClick={() => onPlayPack(pack)}
            className="h-11 px-5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors shadow-xs"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Play on TV Stage</span>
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

      {/* Quick Starter Templates Strip */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-slate-800">
            Start from a Ready-Made Classroom Pack
          </h2>
          <span className="text-xs text-slate-500">
            Click a pack to pre-fill puzzles and themes
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {SAMPLE_PACKS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => {
                onChangePack(sample.pack);
                showTempNotice('success', `Loaded starter template "${sample.pack.title}".`);
              }}
              className="text-left p-4 rounded-xl bg-white hover:bg-amber-50/60 border border-slate-200 hover:border-amber-400 transition-colors cursor-pointer"
            >
              <p className="font-display font-bold text-sm text-slate-900">{sample.label}</p>
              <p className="text-xs text-slate-500 mt-1">
                {sample.pack.puzzles.length} puzzles · {sample.pack.teams.length} teams ·{' '}
                {STAGE_THEMES[sample.pack.theme].name}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Main Two-Column Editor Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: General Settings, Stage Theme, Teams */}
        <div className="lg:col-span-5 space-y-6">
          {/* Show Info & Classroom Difficulty */}
          <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
            <h2 className="font-display font-bold text-lg text-slate-900">
              1. Show Title & Age Settings
            </h2>

            <div className="space-y-1.5">
              <label htmlFor="pack-title" className="block text-xs font-semibold text-slate-700">
                Game Show Title (displayed on TV)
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

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-700">
                Age Level Preset
              </span>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100">
                {[
                  { id: 'preschool' as const, label: 'Preschool' },
                  { id: 'early-elementary' as const, label: 'Grades 1–2' },
                  { id: 'elementary' as const, label: 'Grades 3–5' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateAgePreset(opt.id)}
                    className={`py-2 px-2 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      pack.ageLevel === opt.id
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-100">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pack.freeVowels}
                  onChange={(e) => onChangePack({ ...pack, freeVowels: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded accent-indigo-600"
                />
                <span className="text-sm text-slate-700">
                  <strong className="text-slate-900">Free Vowels (Kid-Friendly):</strong> Students can guess A, E, I, O, U without subtracting points.
                </span>
              </label>

              {!pack.freeVowels && (
                <div className="pl-7 flex items-center gap-3">
                  <label htmlFor="vowel-cost" className="text-xs font-medium text-slate-600">
                    Vowel Point Cost
                  </label>
                  <input
                    id="vowel-cost"
                    type="number"
                    min={0}
                    max={500}
                    step={50}
                    value={pack.vowelCost}
                    onChange={(e) =>
                      onChangePack({ ...pack, vowelCost: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-24 h-9 rounded-md border border-slate-300 px-2.5 text-sm font-mono tabular-nums"
                  />
                </div>
              )}

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pack.autoRevealFirstLetter}
                  onChange={(e) =>
                    onChangePack({ ...pack, autoRevealFirstLetter: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 rounded accent-indigo-600"
                />
                <span className="text-sm text-slate-700">
                  <strong className="text-slate-900">Auto-Reveal First Letter:</strong> Starts each round with the opening letter open for early readers.
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pack.showClueByDefault}
                  onChange={(e) =>
                    onChangePack({ ...pack, showClueByDefault: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 rounded accent-indigo-600"
                />
                <span className="text-sm text-slate-700">
                  <strong className="text-slate-900">Show Clue on TV Board:</strong> Displays each puzzle's teacher hint ribbon automatically.
                </span>
              </label>
            </div>
          </section>

          {/* Colorful TV Stage Theme Picker */}
          <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-slate-900">
              2. TV Stage Theme
            </h2>
            <div className="grid grid-cols-2 gap-3">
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
                    </div>
                    <div className="p-2.5 bg-white">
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

          {/* Classroom Teams */}
          <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900">
                  3. Classroom Teams
                </h2>
                <p className="text-xs text-slate-500">
                  1 to 4 student groups shown as podiums on the TV.
                </p>
              </div>
              <button
                type="button"
                disabled={pack.teams.length >= 4}
                onClick={addTeam}
                className="h-9 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Team</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {pack.teams.map((team, idx) => (
                <div key={team.id} className="flex items-center gap-2.5">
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
                    className="flex-1 h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    disabled={pack.teams.length <= 1}
                    onClick={() => removeTeam(team.id)}
                    aria-label={`Remove ${team.name}`}
                    className="h-10 w-10 rounded-lg border border-slate-200 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 disabled:opacity-30 flex items-center justify-center text-slate-500 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column: Puzzles Editor & Wheel Slices Editor */}
        <div className="lg:col-span-7 space-y-6">
          {/* Puzzles List */}
          <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900">
                  4. Puzzle Rounds ({pack.puzzles.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Keep phrases short (1–3 words) for preschool and early readers.
                </p>
              </div>
              <button
                type="button"
                onClick={addPuzzle}
                className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Puzzle</span>
              </button>
            </div>

            <div className="space-y-3">
              {pack.puzzles.map((puzzle, index) => (
                <div
                  key={puzzle.id}
                  className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono tabular-nums text-xs font-bold text-slate-500">
                      Round {index + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => movePuzzle(index, -1)}
                        aria-label="Move round up"
                        className="p-1.5 rounded text-slate-500 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === pack.puzzles.length - 1}
                        onClick={() => movePuzzle(index, 1)}
                        aria-label="Move round down"
                        className="p-1.5 rounded text-slate-500 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={pack.puzzles.length <= 1}
                        onClick={() => removePuzzle(puzzle.id)}
                        aria-label="Delete round"
                        className="p-1.5 rounded text-slate-500 hover:bg-rose-100 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-4 space-y-1">
                      <label className="block text-[11px] font-semibold text-slate-600">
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
                    <div className="sm:col-span-8 space-y-1">
                      <label className="block text-[11px] font-semibold text-slate-600">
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
                    <label className="block text-[11px] font-semibold text-slate-600">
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
              ))}
            </div>
          </section>

          {/* Wheel Wedges Customizer */}
          <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900">
                  5. Wheel Wedges ({pack.wedges.length})
                </h2>
                <p className="text-xs text-slate-500">
                  6 to 16 slices. Use Preschool Preset to avoid harsh Bankrupt wedges.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onChangePack({ ...pack, wedges: PRESCHOOL_FRIENDLY_WEDGES })
                  }
                  className="h-8 px-2.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Preschool Preset
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangePack({ ...pack, wedges: CLASSIC_ELEMENTARY_WEDGES })
                  }
                  className="h-8 px-2.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Classic Preset
                </button>
                <button
                  type="button"
                  disabled={pack.wedges.length >= 16}
                  onClick={addWedge}
                  className="h-8 px-2.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 disabled:opacity-40 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Slice</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {pack.wedges.map((wedge) => (
                <div
                  key={wedge.id}
                  className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200"
                >
                  <input
                    type="color"
                    aria-label={`Color for ${wedge.label}`}
                    value={wedge.color}
                    onChange={(e) => updateWedge(wedge.id, { color: e.target.value })}
                    className="h-9 w-9 rounded border border-slate-300 cursor-pointer shrink-0 p-0.5 bg-white"
                  />
                  <input
                    type="text"
                    value={wedge.label}
                    maxLength={12}
                    onChange={(e) => updateWedge(wedge.id, { label: e.target.value })}
                    className="w-24 h-9 rounded border border-slate-300 bg-white px-2 text-xs font-bold text-slate-900"
                  />
                  <select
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
                      updateWedge(wedge.id, {
                        type: nextType,
                        label: defaultLabel,
                        value:
                          nextType === 'POINTS' ||
                          nextType === 'FREE_LETTER' ||
                          nextType === 'DOUBLE_POINTS'
                            ? wedge.value || 200
                            : 0,
                      });
                    }}
                    className="flex-1 h-9 rounded border border-slate-300 bg-white px-1.5 text-xs text-slate-800"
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
                      className="w-16 h-9 rounded border border-slate-300 bg-white px-1.5 text-xs font-mono tabular-nums text-slate-900"
                    />
                  )}
                  <button
                    type="button"
                    disabled={pack.wedges.length <= 6}
                    onClick={() => removeWedge(wedge.id)}
                    aria-label="Remove wheel slice"
                    className="p-1.5 text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};
