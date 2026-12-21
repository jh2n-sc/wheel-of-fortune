import React from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Lightbulb,
  LockKeyhole,
  Maximize2,
  Menu,
  Minimize2,
  RotateCcw,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { STAGE_THEMES } from '../data/presets';
import { PuzzleItem, StageThemeId } from '../types/gamePack';

export interface HostMenuTeamItem {
  id: string;
  name: string;
  color: string;
  score: number;
}

export interface HostMenuDrawerProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  packTitle: string;
  roundIndex: number;
  totalRounds: number;
  currentPuzzle?: PuzzleItem;
  teacherPrompt: string;
  liveTheme: StageThemeId;
  onSelectTheme: (theme: StageThemeId) => void;
  showClue: boolean;
  onToggleClue: () => void;
  roundSolved: boolean;
  isSpinning: boolean;
  remainingHintCount: number;
  onPreviousRound: () => void;
  onNextRound: () => void;
  onAwardSolve: () => void;
  onRevealHintLetter: () => void;
  isLettersView: boolean;
  onToggleStageView: () => void;
  teams: HostMenuTeamItem[];
  activeTeamIndex: number;
  onSelectTeam: (teamIndex: number) => void;
  onAdjustTeamScore: (teamIndex: number, delta: number) => void;
  onResetScores: () => void;
  requireSpin: boolean;
  onToggleRequireSpin: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenJsonPicker: () => void;
  onBackToCreate: () => void;
}

const THEME_IDS = Object.keys(STAGE_THEMES) as StageThemeId[];

const SECTION_HEADER_CLASS = 'text-xs font-semibold text-slate-300 mb-2';

export const HostMenuDrawer: React.FC<HostMenuDrawerProps> = ({
  isOpen,
  onToggleOpen,
  onClose,
  packTitle,
  roundIndex,
  totalRounds,
  currentPuzzle,
  teacherPrompt,
  liveTheme,
  onSelectTheme,
  showClue,
  onToggleClue,
  roundSolved,
  isSpinning,
  remainingHintCount,
  onPreviousRound,
  onNextRound,
  onAwardSolve,
  onRevealHintLetter,
  isLettersView,
  onToggleStageView,
  teams,
  activeTeamIndex,
  onSelectTeam,
  onAdjustTeamScore,
  onResetScores,
  requireSpin,
  onToggleRequireSpin,
  soundEnabled,
  onToggleSound,
  isFullscreen,
  onToggleFullscreen,
  onOpenJsonPicker,
  onBackToCreate,
}) => {
  const roundNumber = roundIndex + 1;

  return (
    <>
      <style>{`
        @keyframes host-menu-slide-in {
          from { transform: translateX(-100%); }
          to { transform: translateX(0); }
        }
        @keyframes host-menu-fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .host-menu-panel { animation: host-menu-slide-in 220ms cubic-bezier(0.32, 0.72, 0, 1); }
        .host-menu-backdrop { animation: host-menu-fade-in 180ms ease-out; }
        @media (prefers-reduced-motion: reduce) {
          .host-menu-panel, .host-menu-backdrop { animation: none; }
        }
      `}</style>

      {/* Single unobtrusive floating corner trigger — the only stage chrome when closed */}
      <button
        type="button"
        onClick={onToggleOpen}
        aria-label={isOpen ? 'Close Teacher Host Menu' : 'Open Teacher Host Menu'}
        aria-expanded={isOpen}
        title="Host Menu (M)"
        className="absolute top-3 left-3 z-30 h-10 w-10 flex items-center justify-center rounded-xl bg-slate-950/75 hover:bg-slate-900/95 border border-white/15 backdrop-blur-md text-slate-100 shadow-lg cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* PRIVACY: backdrop + drawer panel mount ONLY while open, so the puzzle
          answer never exists in the DOM on the TV stage when the menu is closed. */}
      {isOpen && (
        <div className="absolute inset-0 z-40">
          <div
            aria-hidden="true"
            onClick={onClose}
            className="host-menu-backdrop absolute inset-0 bg-slate-950/55 backdrop-blur-[2px] cursor-pointer"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-label="Teacher Host Menu"
            className="host-menu-panel absolute left-0 top-0 w-[340px] sm:w-[390px] max-w-[92vw] h-full bg-slate-900/98 border-r border-slate-700/80 text-slate-100 shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="shrink-0 flex items-start justify-between gap-3 px-4 py-3.5 border-b border-slate-700/70">
              <div className="min-w-0">
                <h2 className="font-display font-bold text-lg text-white leading-tight">
                  Teacher Host Menu
                </h2>
                <p className="mt-1 text-xs text-slate-400 truncate">{packTitle}</p>
                <p className="font-mono tabular-nums text-xs text-amber-300 mt-0.5">
                  Round {roundNumber} / {totalRounds}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Teacher Host Menu"
                  className="h-8 w-8 flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80"
                >
                  <X className="w-4 h-4" />
                </button>
                <span className="text-[10px] font-mono text-slate-500">Esc / M</span>
              </div>
            </div>

            {/* Scrollable body */}
            <div className="flex-1 overflow-y-auto">
              {/* Private host answer & status */}
              <section className="px-4 py-3.5 border-b border-slate-800">
                <div className="rounded-xl border border-amber-400/40 bg-amber-950/30 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide uppercase text-amber-300">
                    <LockKeyhole className="w-3.5 h-3.5" />
                    <span>Host Only — Puzzle Answer</span>
                  </div>
                  {currentPuzzle ? (
                    <>
                      <span className="mt-2 inline-block rounded-full bg-slate-800 border border-slate-700 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200">
                        {currentPuzzle.category}
                      </span>
                      <p className="mt-2 font-mono text-base font-bold text-white break-words">
                        {currentPuzzle.phrase}
                      </p>
                    </>
                  ) : (
                    <p className="mt-2 text-xs text-slate-400">No puzzle loaded.</p>
                  )}
                  <p className="mt-2 pt-2 border-t border-amber-400/20 text-xs text-slate-300">
                    {teacherPrompt}
                  </p>
                </div>
              </section>

              {/* Pack & settings loader */}
              <section className="px-4 py-3.5 border-b border-slate-800">
                <button
                  type="button"
                  onClick={onOpenJsonPicker}
                  className="w-full h-10 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80"
                >
                  <Upload className="w-4 h-4" />
                  <span>Load .json Settings Pack</span>
                </button>
                <p className="mt-2 text-[11px] text-slate-500 text-center">
                  Or drag &amp; drop a .json pack anywhere onto the TV stage.
                </p>
              </section>

              {/* Live stage theme switcher */}
              <section className="px-4 py-3.5 border-b border-slate-800">
                <h3 className={SECTION_HEADER_CLASS}>Live Stage Theme</h3>
                <div className="grid grid-cols-2 gap-2">
                  {THEME_IDS.map((tid) => {
                    const meta = STAGE_THEMES[tid];
                    const isActive = liveTheme === tid;
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => onSelectTheme(tid)}
                        aria-pressed={isActive}
                        className={`rounded-lg border px-2.5 py-2 text-left cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80 ${
                          isActive
                            ? 'border-amber-400 bg-amber-400/10'
                            : 'border-slate-700 bg-slate-950/50 hover:border-slate-500'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: meta.accentHex }}
                          />
                          <span
                            className={`text-xs font-semibold truncate ${
                              isActive ? 'text-amber-300' : 'text-slate-200'
                            }`}
                          >
                            {meta.name}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Round controls */}
              <section className="px-4 py-3.5 border-b border-slate-800 space-y-2">
                <h3 className={SECTION_HEADER_CLASS}>Round Controls</h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={roundIndex <= 0}
                    onClick={onPreviousRound}
                    className="h-9 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-35 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Previous Round</span>
                  </button>
                  <button
                    type="button"
                    disabled={roundIndex >= totalRounds - 1}
                    onClick={onNextRound}
                    className="h-9 px-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <span>Next Round</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <button
                  type="button"
                  disabled={roundSolved}
                  onClick={onAwardSolve}
                  className="w-full h-10 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  <Trophy className="w-4 h-4" />
                  <span>Award Solve (+500)</span>
                </button>
                <button
                  type="button"
                  disabled={roundSolved || remainingHintCount === 0}
                  onClick={onRevealHintLetter}
                  className="w-full h-10 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 disabled:opacity-40 text-sky-200 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  <Lightbulb className="w-4 h-4" />
                  <span>
                    Reveal 1 Hint Letter
                    {remainingHintCount > 0 ? ` (${remainingHintCount} left)` : ''}
                  </span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onToggleClue}
                    aria-pressed={showClue}
                    className="h-9 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {showClue ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    <span>{showClue ? 'Hide Clue' : 'Show Clue'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleStageView}
                    disabled={isSpinning || roundSolved}
                    className="h-9 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-40 text-slate-200 font-semibold text-[11px] leading-tight flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <ArrowLeftRight className="w-4 h-4 shrink-0" />
                    <span>{isLettersView ? 'Swing to Wheel (Tab)' : 'Swing to Letters (Tab)'}</span>
                  </button>
                </div>
              </section>

              {/* Team controls */}
              <section className="px-4 py-3.5 border-b border-slate-800">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="text-xs font-semibold text-slate-300">
                    Teams (click to set turn)
                  </h3>
                  <button
                    type="button"
                    onClick={onResetScores}
                    className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Scores</span>
                  </button>
                </div>
                <div className="space-y-2">
                  {teams.map((team, idx) => {
                    const isActive = idx === activeTeamIndex;
                    return (
                      <div
                        key={team.id}
                        className={`rounded-lg p-2 flex items-center justify-between gap-2 border transition-colors ${
                          isActive
                            ? 'bg-slate-800 border-amber-400'
                            : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectTeam(idx)}
                          aria-pressed={isActive}
                          className="flex-1 flex items-center gap-2 text-left min-w-0 cursor-pointer"
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-sm shrink-0"
                            style={{ backgroundColor: team.color }}
                          />
                          <span className="font-display font-bold text-sm text-white truncate">
                            {team.name}
                          </span>
                          {isActive && (
                            <span className="text-[10px] font-bold uppercase tracking-wide text-amber-300 bg-amber-400/10 border border-amber-400/40 rounded-full px-1.5 py-px whitespace-nowrap">
                              Turn
                            </span>
                          )}
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="font-mono tabular-nums text-sm font-bold text-emerald-400 mr-1">
                            {team.score}
                          </span>
                          <button
                            type="button"
                            onClick={() => onAdjustTeamScore(idx, -100)}
                            aria-label={`Subtract 100 points from ${team.name}`}
                            className="h-7 min-w-9 px-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono text-[10px] font-bold flex items-center justify-center cursor-pointer"
                          >
                            -100
                          </button>
                          <button
                            type="button"
                            onClick={() => onAdjustTeamScore(idx, 100)}
                            aria-label={`Add 100 points to ${team.name}`}
                            className="h-7 min-w-9 px-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-mono text-[10px] font-bold flex items-center justify-center cursor-pointer"
                          >
                            +100
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Rules & TV audio toggles */}
              <section className="px-4 py-3.5 border-b border-slate-800 space-y-2.5">
                <h3 className={SECTION_HEADER_CLASS}>Rules &amp; TV Audio</h3>
                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={requireSpin}
                    onChange={() => onToggleRequireSpin()}
                    className="accent-amber-400 h-4 w-4"
                  />
                  <span>Require Spin Before Consonant</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onToggleSound}
                    aria-pressed={soundEnabled}
                    className="h-9 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {soundEnabled ? (
                      <Volume2 className="w-4 h-4" />
                    ) : (
                      <VolumeX className="w-4 h-4" />
                    )}
                    <span>{soundEnabled ? 'Sound On' : 'Sound Off'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleFullscreen}
                    aria-pressed={isFullscreen}
                    className="h-9 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="w-4 h-4" />
                    ) : (
                      <Maximize2 className="w-4 h-4" />
                    )}
                    <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen TV'}</span>
                  </button>
                </div>
                <p className="pt-2 border-t border-slate-800 text-[10px] font-mono text-slate-500 leading-relaxed">
                  Space Spin · A–Z Letter · Tab Wheel/Letters · M / Esc Menu
                </p>
              </section>
            </div>

            {/* Navigation footer */}
            <div className="shrink-0 px-4 py-3 border-t border-slate-700/70">
              <button
                type="button"
                onClick={onBackToCreate}
                className="w-full h-10 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Create Mode</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
