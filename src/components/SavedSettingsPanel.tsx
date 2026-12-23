import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Download,
  FileUp,
  Monitor,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Tv,
} from 'lucide-react';
import { MASCOT_OWL_URL, SAMPLE_PACKS, STAGE_THEMES } from '../data/presets';
import type { GamePack } from '../types/gamePack';
import type { SavedPackEntry } from '../utils/savedPacksStorage';

export type LaunchTarget = 'here' | 'external';

export interface SavedSettingsPanelProps {
  savedPacks: SavedPackEntry[];
  currentPack: GamePack;
  selectedPackId?: string | null;
  externalDisplayConnected: boolean;
  statusMessage?: string | null;
  onCreateNewGame: () => void;
  onImportJsonFile: (file: File) => Promise<{ ok: boolean; message: string }>;
  onDeletePack: (id: string) => void;
  onEditPack: (pack: GamePack, savedEntryId?: string) => void;
  onExportPack: (pack: GamePack) => void;
  onPlayPack: (pack: GamePack, target: LaunchTarget) => void;
  onLoadStarterPack?: (pack: GamePack) => void;
  onBackToMenu?: () => void;
}

/**
 * Light-first surface tokens. Every light surface carries its dark pair so the
 * hub keeps AA contrast in both themes.
 */
const CARD_SURFACE =
  'border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/95';
const IMAGE_OUTLINE =
  'outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10';
const MOTION =
  'transition-[transform,opacity,background-color,border-color,color,box-shadow] duration-150 ease-out';
const PRESS = 'select-none touch-manipulation active:scale-[0.97]';
const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 dark:focus-visible:outline-amber-300';
const INTERACTIVE = `cursor-pointer ${MOTION} ${PRESS} ${FOCUS}`;

const PRIMARY_CTA = `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-amber-400 ps-3.5 pe-4 py-2.5 font-display text-sm font-bold text-slate-950 shadow-sm hover:bg-amber-300 ${INTERACTIVE}`;
const SECONDARY_CTA = `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white ps-3.5 pe-4 py-2.5 font-display text-sm font-semibold text-slate-800 shadow-sm hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800 ${INTERACTIVE}`;
const EMERALD_CTA = `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-700 ps-3.5 pe-4 py-2.5 font-display text-sm font-bold text-white shadow-sm hover:bg-emerald-600 dark:bg-emerald-400 dark:text-slate-950 dark:hover:bg-emerald-300 ${INTERACTIVE}`;
const CARD_ACTION = `inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-white ${INTERACTIVE}`;
const DANGER_ACTION = `inline-flex min-h-[44px] w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-rose-500/60 dark:hover:bg-rose-500/10 dark:hover:text-rose-300 ${INTERACTIVE}`;
const STARTER_BUTTON = `flex min-h-[44px] w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:border-amber-400 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-amber-400/60 dark:hover:text-white ${MOTION} ${PRESS} ${FOCUS}`;

/**
 * Discrete entrance delays (35 ms steps, capped at 175 ms). They are literal
 * class strings so Tailwind can see them and no inline `style` is ever needed.
 */
const CARD_ENTRANCE_DELAYS = [
  '[animation-delay:0ms]',
  '[animation-delay:35ms]',
  '[animation-delay:70ms]',
  '[animation-delay:105ms]',
  '[animation-delay:140ms]',
  '[animation-delay:175ms]',
] as const;

const savedAtFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/** Import notices fade on their own so stale news cannot mask a newer status. */
const NOTICE_TIMEOUT_MS = 5000;

function formatSavedAt(savedAt: number): string {
  if (!Number.isFinite(savedAt) || savedAt <= 0) return 'just now';
  return savedAtFormatter.format(new Date(savedAt));
}

function stageThemeFor(pack: GamePack) {
  return STAGE_THEMES[pack.theme] ?? STAGE_THEMES.carnival;
}

function themeNameFor(pack: GamePack): string {
  return stageThemeFor(pack).name;
}

function puzzleCountLabel(pack: GamePack): string {
  const count = pack.puzzles.length;
  return `${count} ${count === 1 ? 'puzzle' : 'puzzles'}`;
}

function teamCountLabel(pack: GamePack): string {
  const count = pack.teams.length;
  return `${count} ${count === 1 ? 'team' : 'teams'}`;
}

function vowelsRuleLabel(pack: GamePack): string {
  return pack.freeVowels ? 'Free vowels' : `Vowels ${pack.vowelCost} pts`;
}

function MetadataDot() {
  return (
    <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
      ·
    </span>
  );
}

export const SavedSettingsPanel: React.FC<SavedSettingsPanelProps> = ({
  savedPacks,
  currentPack,
  selectedPackId,
  externalDisplayConnected,
  statusMessage,
  onCreateNewGame,
  onImportJsonFile,
  onDeletePack,
  onEditPack,
  onExportPack,
  onPlayPack,
  onLoadStarterPack,
  onBackToMenu,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(
    () => selectedPackId ?? savedPacks[0]?.id ?? null
  );
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  // A parent-driven selection (deep link, post-save highlight) wins over the
  // local pick. `savedPacks` is deliberately left out of the deps so a fresh
  // array identity cannot reset what the teacher just tapped.
  useEffect(() => {
    setSelectedId(selectedPackId ?? savedPacks[0]?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPackId]);

  // Deleting or re-importing the library must never leave the launch deck
  // pointing at an entry that no longer exists.
  useEffect(() => {
    if (selectedId === null) return;
    if (savedPacks.some((entry) => entry.id === selectedId)) return;
    setSelectedId(savedPacks[0]?.id ?? null);
  }, [savedPacks, selectedId]);

  useEffect(() => {
    if (!notice) return undefined;

    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setNotice(null);
    }, NOTICE_TIMEOUT_MS);

    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
    };
  }, [notice]);

  const selectedEntry = savedPacks.find((entry) => entry.id === selectedId) ?? savedPacks[0] ?? null;
  const selectedPack = selectedEntry?.pack ?? currentPack;
  const stageTheme = stageThemeFor(selectedPack);

  const statusText = notice?.message ?? statusMessage ?? null;
  const statusTone: 'success' | 'error' | 'info' = notice ? (notice.ok ? 'success' : 'error') : 'info';

  const openFilePicker = () => fileInputRef.current?.click();

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setIsImporting(true);
    try {
      const result = await onImportJsonFile(file);
      setNotice({ ok: result.ok, message: result.message });
    } catch {
      setNotice({
        ok: false,
        message: 'Could not read that file. Please choose a valid .json game pack.',
      });
    } finally {
      setIsImporting(false);
    }
  };

  const statusClasses =
    statusTone === 'success'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200'
      : statusTone === 'error'
        ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-200'
        : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300';

  return (
    <main className="mx-auto w-full max-w-[1100px] space-y-4 bg-slate-50 px-3 pt-3 pb-[max(7.5rem,calc(env(safe-area-inset-bottom)+6.5rem))] text-slate-900 sm:space-y-5 sm:px-6 sm:pt-5 dark:bg-slate-950 dark:text-slate-100">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleImportFile}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* Top action header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-start gap-2.5">
          {onBackToMenu && (
            <button
              type="button"
              onClick={onBackToMenu}
              aria-label="Go back"
              className={`mt-0.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white ${INTERACTIVE}`}
            >
              <ArrowLeft className="h-5 w-5" strokeWidth={2} absoluteStrokeWidth />
            </button>
          )}

          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-800 dark:text-amber-300">
              Game library
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              Saved Games
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-slate-600 tabular-nums dark:text-slate-400">
              <span>
                <span className="font-semibold text-slate-900 tabular-nums dark:text-white">
                  {savedPacks.length}
                </span>{' '}
                {savedPacks.length === 1 ? 'saved game' : 'saved games'}
              </span>
              <MetadataDot />
              <span className="text-slate-500 dark:text-slate-400">
                {externalDisplayConnected ? 'Classroom TV ready' : 'Plays on this screen'}
              </span>
            </p>
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:items-center">
          <button type="button" onClick={onCreateNewGame} className={PRIMARY_CTA}>
            <Plus className="h-4 w-4" strokeWidth={2.5} absoluteStrokeWidth />
            <span>Create Game</span>
          </button>
          <button
            type="button"
            onClick={openFilePicker}
            disabled={isImporting}
            className={SECONDARY_CTA}
          >
            <FileUp className="h-4 w-4 text-amber-800 dark:text-amber-300" strokeWidth={2} absoluteStrokeWidth />
            <span>{isImporting ? 'Importing…' : 'Import .json'}</span>
          </button>
        </div>
      </header>

      {statusText && (
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold shadow-sm ${statusClasses}`}
        >
          {statusTone === 'success' ? (
            <Check className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} absoluteStrokeWidth />
          ) : statusTone === 'error' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} absoluteStrokeWidth />
          ) : (
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} absoluteStrokeWidth />
          )}
          <span className="leading-snug break-words">{statusText}</span>
        </div>
      )}

      {/* Display-aware launch deck */}
      <section aria-label="Launch deck" className={`${CARD_SURFACE} rounded-3xl p-4 sm:p-5`}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div
            key={`${selectedPack.title}-${selectedPack.theme}`}
            className="animate-card-enter w-full shrink-0 overflow-hidden rounded-xl sm:w-56"
          >
            <img
              src={stageTheme.imageUrl}
              alt={`${stageTheme.name} stage artwork`}
              draggable={false}
              className={`block h-36 w-full rounded-xl object-cover sm:h-40 ${IMAGE_OUTLINE}`}
            />
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="min-w-0 space-y-1">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-800 dark:text-amber-300">
                {externalDisplayConnected ? (
                  <Tv className="h-3.5 w-3.5" strokeWidth={2} absoluteStrokeWidth />
                ) : (
                  <Monitor className="h-3.5 w-3.5" strokeWidth={2} absoluteStrokeWidth />
                )}
                <span>
                  {externalDisplayConnected ? 'Classroom TV connected' : 'Single-screen mode'}
                </span>
              </p>
              <h2 className="font-display text-xl font-bold leading-tight break-words text-slate-900 sm:text-2xl dark:text-white">
                {selectedPack.title}
              </h2>
              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                <span>{puzzleCountLabel(selectedPack)}</span>
                <MetadataDot />
                <span>{teamCountLabel(selectedPack)}</span>
                <MetadataDot />
                <span>{themeNameFor(selectedPack)}</span>
                <MetadataDot />
                <span>{vowelsRuleLabel(selectedPack)}</span>
              </p>
            </div>

            {externalDisplayConnected ? (
              <div className="mt-auto flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => onPlayPack(selectedPack, 'external')}
                  className={`${EMERALD_CTA} w-full sm:flex-1`}
                >
                  <Tv className="h-4 w-4" strokeWidth={2.5} absoluteStrokeWidth />
                  <span>Other Display Detected — Play Game</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPlayPack(selectedPack, 'here')}
                  className={`${SECONDARY_CTA} w-full sm:w-auto`}
                >
                  <Play className="h-4 w-4 translate-x-[1px]" strokeWidth={2} absoluteStrokeWidth />
                  <span>Play Here</span>
                </button>
              </div>
            ) : (
              <div className="mt-auto space-y-2">
                <button
                  type="button"
                  onClick={() => onPlayPack(selectedPack, 'here')}
                  className={`${PRIMARY_CTA} w-full`}
                >
                  <Play className="h-4 w-4 translate-x-[1px]" strokeWidth={2.5} absoluteStrokeWidth />
                  <span>Play Here</span>
                </button>
                <p className="text-xs leading-snug text-slate-600 dark:text-slate-400">
                  Nothing but this screen is connected, so the show plays right here. Plug in a TV
                  or projector and it opens there instead.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Saved games list */}
      <section aria-labelledby="library-heading" className="space-y-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2
            id="library-heading"
            className="font-display text-base font-bold text-slate-900 dark:text-white"
          >
            Your games
          </h2>
          {savedPacks.length > 0 && (
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Pick a game to load it into the launch deck.
            </p>
          )}
        </div>

        {savedPacks.length > 0 ? (
          <ul className="space-y-2.5">
            {savedPacks.map((entry, index) => {
              const isSelected = selectedEntry?.id === entry.id;
              return (
                <li key={entry.id}>
                  <div
                    className={`${CARD_SURFACE} ${MOTION} animate-card-enter rounded-2xl p-3 sm:p-3.5 ${
                      CARD_ENTRANCE_DELAYS[Math.min(index, CARD_ENTRANCE_DELAYS.length - 1)]
                    } ${
                      isSelected
                        ? 'ring-2 ring-amber-500/80 dark:ring-amber-400/75'
                        : 'hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedId(entry.id)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`flex min-h-[44px] min-w-0 flex-1 items-start gap-3 rounded-xl text-left ${MOTION} ${PRESS} ${FOCUS} cursor-pointer`}
                      >
                        <img
                          src={stageThemeFor(entry.pack).imageUrl}
                          alt=""
                          draggable={false}
                          className={`h-12 w-12 shrink-0 rounded-lg object-cover ${IMAGE_OUTLINE}`}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-display text-sm font-bold text-slate-900 dark:text-white">
                            {entry.pack.title}
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-600 tabular-nums dark:text-slate-400">
                            <span>{puzzleCountLabel(entry.pack)}</span>
                            <MetadataDot />
                            <span>{teamCountLabel(entry.pack)}</span>
                            <MetadataDot />
                            <span>{themeNameFor(entry.pack)}</span>
                            <MetadataDot />
                            <span>Saved {formatSavedAt(entry.savedAt)}</span>
                          </span>
                        </span>
                      </button>

                      {isSelected && (
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                          <Check className="h-3.5 w-3.5" strokeWidth={2.5} absoluteStrokeWidth />
                          <span className="sr-only">Selected</span>
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => onEditPack(entry.pack, entry.id)}
                        className={CARD_ACTION}
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={2} absoluteStrokeWidth />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        aria-label={`Export ${entry.pack.title} as .json`}
                        onClick={() => onExportPack(entry.pack)}
                        className={CARD_ACTION}
                      >
                        <Download className="h-3.5 w-3.5" strokeWidth={2} absoluteStrokeWidth />
                        <span>Export .json</span>
                      </button>

                      <button
                        type="button"
                        aria-label={`Delete ${entry.pack.title}`}
                        onClick={() => onDeletePack(entry.id)}
                        className={`${DANGER_ACTION} ms-auto`}
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={2} absoluteStrokeWidth />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className={`${CARD_SURFACE} rounded-3xl p-5 text-center sm:p-6`}>
            <img
              src={MASCOT_OWL_URL}
              alt=""
              draggable={false}
              className={`mx-auto h-16 w-16 rounded-2xl object-cover ${IMAGE_OUTLINE}`}
            />
            <h3 className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-white">
              Start your first game
            </h3>
            <p className="mx-auto mt-1 max-w-[42ch] text-sm leading-snug text-slate-600 dark:text-slate-400">
              Build a show and it saves itself into this library, or import a classroom{' '}
              <span className="font-mono text-xs font-bold text-amber-800 dark:text-amber-300">
                .json
              </span>{' '}
              game pack. The launch deck above can already play your current pack.
            </p>

            <div className="mt-4 flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:items-center">
              <button type="button" onClick={onCreateNewGame} className={PRIMARY_CTA}>
                <Plus className="h-4 w-4" strokeWidth={2.5} absoluteStrokeWidth />
                <span>Create New Game</span>
              </button>
              <button
                type="button"
                onClick={openFilePicker}
                disabled={isImporting}
                className={SECONDARY_CTA}
              >
                <FileUp className="h-4 w-4 text-amber-800 dark:text-amber-300" strokeWidth={2} absoluteStrokeWidth />
                <span>{isImporting ? 'Importing…' : 'Import .json'}</span>
              </button>
            </div>

            {onLoadStarterPack && (
              <div className="mt-5 space-y-2 text-left">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                  Or start from a starter pack
                </p>
                <ul className="grid gap-2 sm:grid-cols-3">
                  {SAMPLE_PACKS.map((sample) => (
                    <li key={sample.id}>
                      <button
                        type="button"
                        onClick={() => onLoadStarterPack(sample.pack)}
                        className={STARTER_BUTTON}
                      >
                        <Sparkles
                          className="h-4 w-4 shrink-0 text-amber-800 dark:text-amber-300"
                          strokeWidth={2}
                          absoluteStrokeWidth
                        />
                        <span className="min-w-0 leading-snug">{sample.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
};
