import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Download,
  FileUp,
  Layers,
  LayoutGrid,
  Monitor,
  Pencil,
  Play,
  Save,
  Sparkles,
  Trash2,
  Tv,
  Users,
} from 'lucide-react';
import { STAGE_THEMES } from '../data/presets';
import type { GamePack } from '../types/gamePack';

export type LaunchTarget = 'here' | 'external';

/**
 * Structurally matches `SavedPackEntry` from `../utils/savedPacksStorage` so
 * this screen compiles and renders independently of the storage layer.
 */
export interface SavedPackEntry {
  id: string;
  savedAt: number;
  pack: GamePack;
}

export interface SavedSettingsPanelProps {
  savedPacks: SavedPackEntry[];
  currentPack: GamePack;
  externalDisplayConnected: boolean;
  onSaveCurrentPack: () => void;
  onImportJsonFile: (file: File) => Promise<{ ok: boolean; message: string }>;
  onDeletePack: (id: string) => void;
  onEditPack: (pack: GamePack, savedEntryId?: string) => void;
  onExportPack: (pack: GamePack) => void;
  onPlayPack: (pack: GamePack, target: LaunchTarget) => void;
  onBackToMenu: () => void;
}

/**
 * Dark-navy game-app surfaces shared with the Create Game Studio and the
 * teacher remote.
 */
const PANEL_CARD =
  'rounded-2xl bg-slate-900/95 border border-slate-800 shadow-lg shadow-slate-950/50';
const PANEL_CARD_GOLD =
  'rounded-2xl bg-slate-900/90 border border-amber-400/25 shadow-lg shadow-slate-950/50';
const PANEL_TILE = 'rounded-xl bg-slate-950/75 border border-slate-800';
const TOUCH_PRESS =
  'select-none touch-manipulation active:scale-[0.97] transition-transform duration-100';
const TOUCH_PRESS_SOFT =
  'select-none touch-manipulation active:scale-[0.96] transition-transform duration-100';

const savedAtFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function formatSavedAt(savedAt: number): string {
  if (!Number.isFinite(savedAt) || savedAt <= 0) return 'just now';
  return savedAtFormatter.format(new Date(savedAt));
}

function themeNameFor(pack: GamePack): string {
  return STAGE_THEMES[pack.theme]?.name ?? 'Classroom Theme';
}

function puzzleCountLabel(pack: GamePack): string {
  const count = pack.puzzles.length;
  return `${count} ${count === 1 ? 'puzzle' : 'puzzles'}`;
}

function teamCountLabel(pack: GamePack): string {
  const count = pack.teams.length;
  return `${count} ${count === 1 ? 'team' : 'teams'}`;
}

export const SavedSettingsPanel: React.FC<SavedSettingsPanelProps> = ({
  savedPacks,
  currentPack,
  externalDisplayConnected,
  onSaveCurrentPack,
  onImportJsonFile,
  onDeletePack,
  onEditPack,
  onExportPack,
  onPlayPack,
  onBackToMenu,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(savedPacks[0]?.id ?? null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice((current) => (current?.text === text ? null : current));
    }, 4000);
  };

  const handleImportJson = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setIsImporting(true);
    try {
      const result = await onImportJsonFile(file);
      showNotice(result.ok ? 'success' : 'error', result.message);
    } catch {
      showNotice('error', 'Could not read that file. Please pick a valid .json settings file.');
    } finally {
      setIsImporting(false);
    }
  };

  // Selection falls back to the newest saved pack, then to the active pack that
  // is currently open in the game studio.
  const selectedEntry =
    savedPacks.find((entry) => entry.id === selectedId) ?? savedPacks[0] ?? null;
  const selectedPack = selectedEntry?.pack ?? currentPack;

  return (
    <main className="mx-auto w-full max-w-[1100px] px-3 sm:px-6 pt-3 sm:pt-5 space-y-4 sm:space-y-5 pb-[max(7.5rem,calc(env(safe-area-inset-bottom)+6.5rem))]">
      {/* Header & Quick Library Actions */}
      <section className={`${PANEL_CARD_GOLD} p-4 sm:p-6 flex flex-col gap-4`}>
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBackToMenu}
            aria-label="Back to Create Game"
            className={`shrink-0 w-11 min-h-[44px] rounded-xl bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-100 flex items-center justify-center cursor-pointer ${TOUCH_PRESS_SOFT}`}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="min-w-0 flex-1 space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 border border-amber-400/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
              <Layers className="w-3 h-3" />
              <span>Saved Library</span>
            </span>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-white tracking-tight break-words">
              Load &amp; Saved Settings
            </h1>
            <p className="text-sm text-slate-400 leading-snug">
              Reopen a game pack you saved in the app, or import a classroom{' '}
              <span className="font-mono font-bold text-amber-300">.json</span> file. Pick any
              saved pack below, then launch it on this screen or on the other display.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onSaveCurrentPack}
            className={`w-full min-h-[44px] px-4 rounded-xl bg-amber-400/15 border border-amber-400/60 hover:bg-amber-400/25 text-amber-200 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer ${TOUCH_PRESS}`}
          >
            <Save className="w-4 h-4" />
            <span>Save Current</span>
          </button>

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
            disabled={isImporting}
            className={`w-full min-h-[44px] px-4 rounded-xl bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${TOUCH_PRESS}`}
          >
            <FileUp className="w-4 h-4 text-amber-400" />
            <span>Import .json</span>
          </button>
        </div>

        {notice && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-xl px-3.5 py-2.5 text-sm font-semibold flex items-start gap-2.5 border shadow-lg shadow-slate-950/50 ${
              notice.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/60 text-emerald-200'
                : 'bg-rose-950/90 border-rose-500/60 text-rose-200'
            }`}
          >
            {notice.type === 'success' ? (
              <Check className="w-4 h-4 mt-0.5 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-400" />
            )}
            <span className="leading-snug break-words">{notice.text}</span>
          </div>
        )}
      </section>

      {/* Display-Aware Launch Deck */}
      <section
        aria-label="Launch deck"
        className="rounded-2xl bg-slate-900/95 border-2 border-amber-400/40 shadow-xl shadow-amber-500/10 p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Launch Deck</span>
          </span>

          {externalDisplayConnected ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-950/90 border border-emerald-500/60 px-2.5 py-1 text-[11px] font-bold text-emerald-200">
              <Tv className="w-3.5 h-3.5 text-emerald-400" />
              <span>Other Display Detected</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/75 border border-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-400">
              <Monitor className="w-3.5 h-3.5" />
              <span>Single-Screen Mode</span>
            </span>
          )}
        </div>

        <div className="min-w-0 space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Ready to launch
          </p>
          <h2 className="font-display font-bold text-xl sm:text-2xl text-white leading-tight break-words">
            {`“${selectedPack.title}”`}
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <LayoutGrid className="w-3.5 h-3.5 text-slate-500" />
              <span>{puzzleCountLabel(selectedPack)}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-500" />
              <span>{teamCountLabel(selectedPack)}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 border border-amber-400/40 px-2 py-0.5 text-[11px] font-bold text-amber-200">
              <Sparkles className="w-3 h-3" />
              <span>{themeNameFor(selectedPack)}</span>
            </span>
            <span className="text-[11px] text-slate-500">
              {selectedEntry ? `Saved ${formatSavedAt(selectedEntry.savedAt)}` : 'Active studio pack'}
            </span>
          </div>
        </div>

        {externalDisplayConnected ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => onPlayPack(selectedPack, 'external')}
              className={`w-full min-h-[52px] px-4 rounded-xl bg-emerald-400 border-2 border-emerald-200 hover:bg-emerald-300 text-slate-950 font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 cursor-pointer ${TOUCH_PRESS}`}
            >
              <Tv className="w-5 h-5" />
              <span>Other Display Detected — Play Game</span>
            </button>
            <button
              type="button"
              onClick={() => onPlayPack(selectedPack, 'here')}
              className={`w-full min-h-[44px] px-4 rounded-xl bg-slate-800 border border-slate-600 hover:bg-slate-700 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer ${TOUCH_PRESS}`}
            >
              <Play className="w-4 h-4 text-amber-400" />
              <span>Play Here</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div
              className={`${PANEL_TILE} flex items-start gap-2.5 px-3.5 py-2.5 text-xs text-slate-300 leading-snug`}
            >
              <Monitor className="w-4 h-4 mt-0.5 shrink-0 text-slate-500" />
              <span>
                Single-Screen Mode — renders on this screen like the web version. No TV or second
                display is connected right now.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onPlayPack(selectedPack, 'here')}
              className={`w-full min-h-[52px] px-4 rounded-xl bg-amber-400 border-2 border-amber-200 hover:bg-amber-300 text-slate-950 font-display font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 cursor-pointer ${TOUCH_PRESS}`}
            >
              <Play className="w-5 h-5" />
              <span>Play Here</span>
            </button>
          </div>
        )}
      </section>

      {/* Saved Settings Library */}
      <section className={`${PANEL_CARD} p-4 sm:p-5 space-y-3`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display font-bold text-lg text-white">Saved Settings Library</h2>
          <span className="text-xs text-slate-400">
            {savedPacks.length} {savedPacks.length === 1 ? 'pack' : 'packs'} in the app
          </span>
        </div>

        {savedPacks.length > 0 ? (
          <ul className="space-y-2.5">
            {savedPacks.map((entry) => {
              const isSelected = selectedEntry?.id === entry.id;
              return (
                <li key={entry.id} className="min-w-0">
                  <div
                    onClick={() => setSelectedId(entry.id)}
                    className={`min-w-0 rounded-2xl border p-3 sm:p-3.5 flex flex-col gap-2.5 cursor-pointer ${
                      isSelected
                        ? 'border-amber-400 bg-amber-400/10 shadow-lg shadow-amber-500/10'
                        : 'bg-slate-950/75 border-slate-800 hover:border-amber-400/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(entry.id)}
                      aria-current={isSelected ? 'true' : undefined}
                      className={`block w-full min-h-[44px] text-left cursor-pointer ${TOUCH_PRESS}`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className={`p-1 rounded-md shrink-0 ${
                            isSelected ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-500'
                          }`}
                        >
                          {isSelected ? <Check className="w-3.5 h-3.5" /> : <Layers className="w-3.5 h-3.5" />}
                        </span>
                        <span className="block font-display font-bold text-sm text-white leading-tight break-words min-w-0">
                          {entry.pack.title}
                        </span>
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-400">
                        <span>{puzzleCountLabel(entry.pack)}</span>
                        <span className="text-slate-600">·</span>
                        <span>{teamCountLabel(entry.pack)}</span>
                        <span className="text-slate-600">·</span>
                        <span className="rounded-full bg-slate-800/90 border border-slate-700 px-2 py-0.5 font-bold text-slate-300">
                          {themeNameFor(entry.pack)}
                        </span>
                        <span className="text-slate-500">Saved {formatSavedAt(entry.savedAt)}</span>
                      </span>
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onEditPack(entry.pack, entry.id);
                        }}
                        className={`min-h-[44px] px-3 rounded-xl bg-slate-800 border border-slate-700 hover:border-amber-400/60 hover:text-white text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${TOUCH_PRESS}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        aria-label={`Export ${entry.pack.title} as .json`}
                        onClick={(event) => {
                          event.stopPropagation();
                          onExportPack(entry.pack);
                        }}
                        className={`min-h-[44px] px-3 rounded-xl bg-slate-800 border border-slate-700 hover:border-amber-400/60 hover:text-white text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${TOUCH_PRESS}`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export .json</span>
                      </button>

                      <button
                        type="button"
                        aria-label={`Delete ${entry.pack.title}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          onDeletePack(entry.id);
                        }}
                        className={`min-h-[44px] w-11 rounded-xl bg-slate-800 border border-slate-700 hover:bg-rose-950/60 hover:border-rose-500/60 hover:text-rose-300 text-slate-400 flex items-center justify-center cursor-pointer ${TOUCH_PRESS_SOFT}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="rounded-2xl bg-slate-950/75 border border-dashed border-slate-700 p-5 sm:p-6 text-center space-y-2.5">
            <div className="mx-auto w-11 h-11 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center">
              <Layers className="w-5 h-5 text-slate-500" />
            </div>
            <p className="font-display font-bold text-base text-white">No saved settings yet</p>
            <p className="text-xs text-slate-400 leading-snug max-w-[38ch] mx-auto">
              Tap <span className="font-bold text-amber-300">Save Current</span> to keep the pack you
              are building in the app library, or{' '}
              <span className="font-bold text-amber-300">Import .json</span> to bring in a
              classroom file. The Launch Deck above can still play your active pack right away.
            </p>
          </div>
        )}
      </section>
    </main>
  );
};
