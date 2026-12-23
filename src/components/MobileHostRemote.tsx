import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FileUp,
  Gamepad2,
  HelpCircle,
  Home,
  Lightbulb,
  Link2,
  Monitor,
  Palette,
  PenLine,
  RotateCw,
  Settings,
  Sparkles,
  Tv,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ALPHABET, STAGE_THEMES, VOWELS } from '../data/presets';
import type { PuzzleItem, StageThemeId } from '../types/gamePack';
import type { HostConsoleCallbacks, HostConsoleState } from './HostConsoleStage';
import type { PresenterSyncStatus } from '../utils/presenterSync';
import { normalizeRoomCode } from '../utils/presenterSync';

type RemoteTab = 'play' | 'teams' | 'rounds' | 'menu';

export interface MobileHostRemoteProps {
  consoleState: HostConsoleState;
  callbacks: HostConsoleCallbacks;
  puzzles: PuzzleItem[];
  roomCode: string | null;
  syncStatus: PresenterSyncStatus;
  onJumpToRound: (roundIndex: number) => void;
  onConnectRoom: (roomCode: string) => void;
  onDisconnectRoom: () => void;
  onOpenTutorial?: () => void;
  onSwitchToDesktopConsole?: () => void;
  onBackToMenu?: () => void;
}

const THEME_IDS = Object.keys(STAGE_THEMES) as StageThemeId[];

function buildRevealMask(phrase: string | undefined, revealedLetters: string[]): string {
  if (!phrase) return '—';
  const revealed = new Set(revealedLetters);
  return phrase
    .toUpperCase()
    .split('')
    .map((ch) => {
      if (ch === ' ') return '  ';
      if (!/[A-Z]/.test(ch)) return ch;
      return revealed.has(ch) ? ch : '_';
    })
    .join(' ');
}

export const MobileHostRemote: React.FC<MobileHostRemoteProps> = ({
  consoleState: s,
  callbacks: cb,
  puzzles,
  roomCode,
  syncStatus,
  onJumpToRound,
  onConnectRoom,
  onDisconnectRoom,
  onOpenTutorial,
  onSwitchToDesktopConsole,
  onBackToMenu,
}) => {
  const [activeTab, setActiveTab] = useState<RemoteTab>('play');
  const [roomInput, setRoomInput] = useState(roomCode ?? '');

  // Pairing can happen outside this panel (TV auto-detect, disconnect), so the
  // input must follow the live room code instead of keeping a stale draft.
  useEffect(() => {
    setRoomInput(roomCode ?? '');
  }, [roomCode]);

  const usedSet = useMemo(() => new Set(s.usedLetters), [s.usedLetters]);
  const revealedSet = useMemo(() => new Set(s.revealedLetters), [s.revealedLetters]);
  const activeTeam = s.teams[s.activeTeamIndex] ?? s.teams[0];
  const maskText = useMemo(
    () => buildRevealMask(s.currentPuzzle?.phrase, s.revealedLetters),
    [s.currentPuzzle?.phrase, s.revealedLetters]
  );

  const isConnecting =
    !s.tvConnected && (syncStatus === 'connecting' || syncStatus === 'reconnecting');

  const handleRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeRoomCode(roomInput);
    if (!cleaned) return;
    setRoomInput(cleaned);
    onConnectRoom(cleaned);
  };

  const wedgeLabel = s.roundSolved
    ? s.roundRevealOnly
      ? 'REVEALED (0 PTS)'
      : 'ROUND SOLVED!'
    : s.isSpinning
    ? 'SPINNING…'
    : s.activeWedge
    ? s.activeWedge.type === 'DOUBLE_POINTS'
      ? `STAR x2 (${s.activeWedge.value * 2})`
      : s.activeWedge.type === 'POINTS'
      ? `${s.activeWedge.value} PTS`
      : s.activeWedge.label
    : 'SPIN READY';

  return (
    <div className="flex flex-col h-[100dvh] w-full bg-slate-950 text-slate-100 overflow-hidden">
      {/* Top Status Strip (Safe-area top padded) */}
      <header className="shrink-0 bg-slate-900/95 border-b border-slate-800 px-3 pt-[max(0.65rem,env(safe-area-inset-top))] pb-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
            <span className="font-display font-bold text-base tracking-tight text-white truncate">
              Teacher Remote
            </span>
            <span className="shrink-0 rounded-full bg-slate-800 border border-slate-700 px-2 py-0.5 text-[11px] font-mono font-bold text-slate-300">
              R{s.roundIndex + 1}/{Math.max(1, s.totalRounds)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('menu')}
              className={`min-h-[44px] flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold select-none touch-manipulation active:scale-[0.97] transition-transform duration-100 ${
                s.tvConnected
                  ? 'bg-emerald-950/90 border-emerald-500/70 text-emerald-300'
                  : isConnecting
                  ? 'bg-amber-950/90 border-amber-500/70 text-amber-300'
                  : 'bg-slate-800 border-slate-600 text-slate-300'
              }`}
            >
              {s.tvConnected ? (
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span>
                {s.tvConnected
                  ? roomCode
                    ? `TV · ${roomCode}`
                    : 'TV Linked'
                  : isConnecting
                  ? `Linking ${roomCode ?? ''}…`
                  : 'Pair TV'}
              </span>
            </button>

            <button
              type="button"
              onClick={cb.onToggleSound}
              aria-label={s.soundEnabled ? 'Mute TV sound' : 'Unmute TV sound'}
              className="min-h-[44px] flex items-center justify-center w-11 h-11 rounded-full bg-slate-800 border border-slate-700 text-slate-200 select-none touch-manipulation active:scale-[0.95] transition-transform duration-100"
            >
              {s.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-amber-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Pinned Host-Only Secret Answer Card (Never shown on TV) */}
      <section className="shrink-0 mx-3 mt-2.5 rounded-2xl bg-amber-950/35 border border-amber-400/55 px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2 mb-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 shrink-0">
              Host Only
            </span>
            <span className="truncate rounded-full bg-slate-900/90 border border-slate-700 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-200">
              {s.currentPuzzle?.category || 'No Category'}
            </span>
          </div>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase border ${
              s.roundSolved
                ? s.roundRevealOnly
                  ? 'bg-sky-950 border-sky-400 text-sky-200'
                  : 'bg-emerald-950 border-emerald-400 text-emerald-200'
                : s.activeWedge
                ? 'bg-amber-400 border-amber-200 text-slate-950'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            {wedgeLabel}
          </span>
        </div>

        <div className="font-mono font-bold text-lg leading-snug text-white tracking-wide break-words">
          {s.currentPuzzle?.phrase ?? 'No puzzle loaded'}
        </div>

        <div className="mt-0.5 font-mono text-xs font-semibold text-amber-200/95 tracking-wider truncate">
          TV: {maskText}
        </div>

        {s.currentPuzzle?.clue && (
          <div className="mt-0.5 text-[11px] text-slate-300 truncate">
            Clue: {s.currentPuzzle.clue}
          </div>
        )}

        {/* Active Team Quick Strip */}
        {activeTeam && (
          <div className="mt-2 pt-2 border-t border-amber-400/20 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('teams')}
              className="min-h-[44px] flex items-center gap-2 min-w-0 select-none touch-manipulation active:scale-[0.98] transition-transform duration-100"
            >
              <span
                className="w-3 h-3 rounded-full ring-2 ring-white/50 shrink-0"
                style={{ backgroundColor: activeTeam.color }}
              />
              <span className="font-display font-bold text-sm text-white truncate">
                {activeTeam.name}
              </span>
              <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-bold text-slate-950">
                TURN
              </span>
            </button>
            <span className="font-mono font-bold text-sm text-[#FACC15] shrink-0">
              {activeTeam.score.toLocaleString('en-US')} PTS
            </span>
          </div>
        )}
      </section>

      {/* Toast Notification (Copy TV Link, Pack Loaded, etc.) */}
      {s.loadNotice && (
        <div
          className={`shrink-0 mx-3 mt-2 rounded-xl border px-3 py-2 text-xs font-semibold flex items-center gap-2 ${
            s.loadNotice.type === 'ok'
              ? 'bg-emerald-950/90 border-emerald-500/70 text-emerald-200'
              : 'bg-rose-950/90 border-rose-500/70 text-rose-200'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              s.loadNotice.type === 'ok' ? 'bg-emerald-400' : 'bg-rose-400'
            }`}
          />
          <span className="leading-snug">{s.loadNotice.text}</span>
        </div>
      )}

      {/* Main Scrollable Content Area */}
      <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-2.5">
        {activeTab === 'play' && (
          <div className="space-y-2.5 pb-2">
            {/* Teacher Prompt Banner */}
            <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-1.5 text-xs font-medium text-sky-200 leading-snug">
              {s.teacherPrompt}
            </div>

            {/* Hero Spin Button (or Next Round when solved) */}
            {s.roundSolved ? (
              <button
                type="button"
                onClick={cb.onNextRound}
                className="min-h-[44px] w-full py-3.5 rounded-2xl bg-indigo-500 border-2 border-indigo-300 text-white font-display font-bold text-lg shadow-lg flex items-center justify-center gap-2 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100"
              >
                <span>
                  {s.roundIndex >= s.totalRounds - 1 ? 'Play Again (Round 1)' : 'Next Round'}
                </span>
                <ChevronRight className="w-5 h-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={cb.onTriggerSpin}
                disabled={!s.canSpin || s.isSpinning || s.roundSolved}
                className="min-h-[44px] w-full py-3.5 rounded-2xl bg-amber-400 border-2 border-amber-200 text-slate-950 font-display font-bold text-xl tracking-wide shadow-lg flex items-center justify-center gap-2 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100 disabled:opacity-40 disabled:active:scale-100"
              >
                <RotateCw className={`w-5 h-5 ${s.isSpinning ? 'animate-spin' : ''}`} />
                <span>{s.isSpinning ? 'SPINNING ON TV…' : 'SPIN WHEEL!'}</span>
              </button>
            )}

            {/* Side-by-Side Solve Verdict Controls */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={cb.onAwardSolve}
                disabled={s.roundSolved}
                className="min-h-[44px] py-2.5 px-2.5 rounded-xl bg-emerald-500 border border-emerald-300 text-emerald-950 font-display font-bold text-sm flex items-center justify-center gap-1.5 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100 disabled:opacity-35"
              >
                <Check className="w-4 h-4 stroke-[3]" />
                <span>Correct (+500)</span>
              </button>
              <button
                type="button"
                onClick={cb.onIncorrectGuess}
                disabled={s.roundSolved || s.isSpinning || s.isInputLocked}
                className="min-h-[44px] py-2.5 px-2.5 rounded-xl bg-rose-600 border border-rose-400 text-rose-50 font-display font-bold text-sm flex items-center justify-center gap-1.5 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100 disabled:opacity-35"
              >
                <X className="w-4 h-4 stroke-[3]" />
                <span>Wrong (-200)</span>
              </button>
            </div>

            {/* Utility Strip */}
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={cb.onRevealHintLetter}
                disabled={s.roundSolved || s.remainingHintCount === 0}
                className="min-h-[44px] py-2 px-1.5 rounded-xl bg-sky-700 border border-sky-400/80 text-sky-50 text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 select-none touch-manipulation active:scale-[0.96] transition-transform duration-100 disabled:opacity-35"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>Hint ({s.remainingHintCount})</span>
              </button>

              <button
                type="button"
                onClick={cb.onRevealAnswer}
                disabled={s.roundSolved}
                className="min-h-[44px] py-2 px-1.5 rounded-xl bg-amber-900 border border-amber-500/80 text-amber-100 text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 select-none touch-manipulation active:scale-[0.96] transition-transform duration-100 disabled:opacity-35"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Reveal (0)</span>
              </button>

              <button
                type="button"
                onClick={cb.onToggleClue}
                disabled={s.roundSolved}
                className={`min-h-[44px] py-2 px-1.5 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 select-none touch-manipulation active:scale-[0.96] transition-transform duration-100 disabled:opacity-35 ${
                  s.showClue
                    ? 'bg-amber-950/70 border-amber-400 text-amber-200'
                    : 'bg-slate-800 border-slate-600 text-slate-200'
                }`}
              >
                {s.showClue ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{s.showClue ? 'Clue ON' : 'Clue OFF'}</span>
              </button>

              <button
                type="button"
                onClick={cb.onToggleStageView}
                disabled={!s.canToggleStageView}
                className="min-h-[44px] py-2 px-1.5 rounded-xl bg-slate-800 border border-slate-600 text-slate-100 text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 select-none touch-manipulation active:scale-[0.96] transition-transform duration-100 disabled:opacity-35"
              >
                <Tv className="w-3.5 h-3.5" />
                <span>{s.isLettersView ? 'To Wheel' : 'Letters'}</span>
              </button>
            </div>

            {/* Interactive Touch A-Z Remote Letter Pad */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-2.5">
              <div className="flex items-center justify-between mb-2 px-0.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Tap Letter for TV
                </span>
                <span className="rounded-full bg-slate-800 border border-amber-400/50 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                  {s.freeVowels ? 'VOWELS FREE' : `VOWELS: ${s.vowelCost} PTS`}
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {ALPHABET.map((letter) => {
                  const isVowel = VOWELS.has(letter);
                  const isUsed = usedSet.has(letter);
                  const isHit = revealedSet.has(letter);
                  const locked = isVowel ? !s.canPickVowel : !s.canPickConsonant;
                  const disabled = isUsed || locked || s.roundSolved || s.isInputLocked;

                  let styleClass =
                    'bg-slate-50 border-sky-400 text-slate-950 shadow-sm';
                  if (isUsed && isHit) {
                    styleClass = 'bg-emerald-950 border-emerald-400 text-emerald-300';
                  } else if (isUsed) {
                    styleClass =
                      'bg-slate-800/80 border-slate-700 text-slate-500 line-through';
                  } else if (isVowel) {
                    styleClass =
                      'bg-amber-400 border-amber-100 text-slate-950 shadow-sm';
                  }

                  return (
                    <button
                      key={letter}
                      type="button"
                      disabled={disabled}
                      onClick={() => cb.onPickLetter(letter)}
                      className={`relative min-h-[44px] rounded-xl border-2 font-display font-bold text-lg flex items-center justify-center select-none touch-manipulation active:scale-[0.92] transition-transform duration-100 ${styleClass} ${
                        !isUsed && disabled ? 'opacity-35' : ''
                      }`}
                    >
                      <span>{letter}</span>
                      {isUsed && isHit && (
                        <span className="absolute top-0.5 right-1 text-[9px] text-emerald-400">
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'teams' && (
          <div className="space-y-2.5 pb-2">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Tap Team to Set Turn
              </span>
              <button
                type="button"
                onClick={cb.onResetScores}
                className="min-h-[44px] rounded-lg bg-slate-800 border border-slate-600 px-3 py-1.5 text-xs font-bold text-slate-200 select-none touch-manipulation active:scale-[0.96] transition-transform duration-100"
              >
                Reset Scores
              </button>
            </div>

            {s.teams.map((team, idx) => {
              const active = idx === s.activeTeamIndex;
              return (
                <div
                  key={team.id}
                  className={`rounded-2xl border-2 p-3 transition-colors ${
                    active
                      ? 'bg-slate-900 border-amber-400 shadow-md'
                      : 'bg-slate-900/70 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => cb.onSelectTeam(idx)}
                      className="min-h-[44px] flex-1 min-w-0 flex items-center gap-2.5 text-left select-none touch-manipulation active:scale-[0.98] transition-transform duration-100"
                    >
                      <span
                        className="w-4 h-4 rounded-full ring-2 ring-white/60 shrink-0"
                        style={{ backgroundColor: team.color }}
                      />
                      <span className="font-display font-bold text-base text-white truncate">
                        {team.name}
                      </span>
                      {active && (
                        <span className="shrink-0 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-slate-950">
                          TURN
                        </span>
                      )}
                    </button>

                    <span className="font-mono font-bold text-xl text-[#FACC15] shrink-0">
                      {team.score.toLocaleString('en-US')}
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => cb.onAdjustTeamScore(idx, -100)}
                      className="min-h-[44px] py-2 rounded-xl bg-slate-800 border border-slate-600 font-mono font-bold text-sm text-rose-300 select-none touch-manipulation active:scale-[0.96] transition-transform duration-100"
                    >
                      -100 PTS
                    </button>
                    <button
                      type="button"
                      onClick={() => cb.onAdjustTeamScore(idx, 100)}
                      className="min-h-[44px] py-2 rounded-xl bg-slate-800 border border-slate-600 font-mono font-bold text-sm text-[#FACC15] select-none touch-manipulation active:scale-[0.96] transition-transform duration-100"
                    >
                      +100 PTS
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'rounds' && (
          <div className="space-y-3 pb-2">
            {/* Prev / Next Round */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={cb.onPreviousRound}
                disabled={s.roundIndex <= 0}
                className="min-h-[44px] py-3 rounded-xl bg-slate-800 border border-slate-600 font-bold text-sm text-white flex items-center justify-center gap-1 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100 disabled:opacity-35"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Prev Round</span>
              </button>
              <button
                type="button"
                onClick={cb.onNextRound}
                disabled={s.roundIndex >= s.totalRounds - 1}
                className="min-h-[44px] py-3 rounded-xl bg-indigo-600 border border-indigo-400 font-bold text-sm text-white flex items-center justify-center gap-1 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100 disabled:opacity-35"
              >
                <span>Next Round</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Live Stage Theme */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3">
              <div className="flex items-center gap-1.5 mb-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                <Palette className="w-3.5 h-3.5 text-amber-400" />
                <span>Live TV Stage Theme</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {THEME_IDS.map((themeId) => {
                  const meta = STAGE_THEMES[themeId];
                  const active = s.liveTheme === themeId;
                  return (
                    <button
                      key={themeId}
                      type="button"
                      onClick={() => cb.onSelectTheme(themeId)}
                      className={`min-h-[44px] py-2.5 px-3 rounded-xl border text-left text-xs font-bold flex items-center gap-2 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100 ${
                        active
                          ? 'bg-amber-950/60 border-amber-400 text-amber-200'
                          : 'bg-slate-800 border-slate-700 text-slate-200'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full shrink-0 ring-1 ring-white/60"
                        style={{ backgroundColor: meta.accentHex }}
                      />
                      <span className="truncate">{meta.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Jump to Any Round (Private Teacher Preview) */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                All Rounds ({puzzles.length})
              </div>
              <div className="space-y-1.5">
                {puzzles.map((puzzle, idx) => {
                  const current = idx === s.roundIndex;
                  return (
                    <button
                      key={puzzle.id}
                      type="button"
                      onClick={() => {
                        onJumpToRound(idx);
                        setActiveTab('play');
                      }}
                      className={`min-h-[44px] w-full rounded-xl border px-3 py-2 text-left select-none touch-manipulation active:scale-[0.98] transition-transform duration-100 ${
                        current
                          ? 'bg-indigo-950/70 border-indigo-400 text-white'
                          : 'bg-slate-800/70 border-slate-700/80 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-amber-300">
                          Round {idx + 1} · {puzzle.category}
                        </span>
                        {current && (
                          <span className="text-[10px] font-bold uppercase text-indigo-300">
                            Live
                          </span>
                        )}
                      </div>
                      <div className="font-mono font-bold text-sm text-white truncate mt-0.5">
                        {puzzle.phrase}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'menu' && (
          <div className="space-y-3 pb-2">
            {/* Pair with TV Screen Card */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                  <Link2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>TV Dual-Screen Pairing</span>
                </div>
                <span
                  className={`text-[11px] font-bold ${
                    s.tvConnected ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {s.tvConnected ? '● Connected' : isConnecting ? '◌ Linking…' : '○ Not Paired'}
                </span>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                Open the TV screen on your classroom TV or laptop and scan its QR code — or enter
                its 4-letter Room Code below:
              </p>

              <form onSubmit={handleRoomSubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value.toUpperCase().slice(0, 8))}
                  placeholder="Room code (e.g. K7P2)"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="go"
                  className="flex-1 min-w-0 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-base font-mono font-bold uppercase text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  disabled={!normalizeRoomCode(roomInput)}
                  className="min-h-[44px] shrink-0 rounded-xl bg-emerald-500 border border-emerald-300 px-4 py-2.5 text-sm font-bold text-emerald-950 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100 disabled:opacity-40"
                >
                  Connect
                </button>
              </form>

              {roomCode && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/90 border border-slate-800 px-3 py-2 text-xs">
                  <span className="text-slate-300">
                    Active Room:{' '}
                    <strong className="font-mono text-amber-300">{roomCode}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRoomInput('');
                      onDisconnectRoom();
                    }}
                    className="min-h-[44px] text-rose-300 font-bold select-none touch-manipulation"
                  >
                    Disconnect
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={cb.onOpenTvTab}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl bg-teal-800 border border-teal-500 text-teal-50 text-xs font-bold flex items-center justify-center gap-1.5 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100"
                >
                  <Tv className="w-3.5 h-3.5" />
                  <span>Open TV Screen</span>
                </button>
                <button
                  type="button"
                  onClick={cb.onCopyTvUrl}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl bg-slate-800 border border-slate-600 text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy TV Link</span>
                </button>
              </div>
            </div>

            {/* Live Rules */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Game Rules &amp; TV Audio
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={cb.onToggleRequireSpin}
                  className={`min-h-[44px] py-2.5 px-3 rounded-xl border text-xs font-bold select-none touch-manipulation active:scale-[0.97] transition-transform duration-100 ${
                    s.requireSpin
                      ? 'bg-amber-950/60 border-amber-400 text-amber-200'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  Require Spin: {s.requireSpin ? 'ON' : 'OFF'}
                </button>

                <button
                  type="button"
                  onClick={cb.onToggleFreeVowels}
                  className={`min-h-[44px] py-2.5 px-3 rounded-xl border text-xs font-bold select-none touch-manipulation active:scale-[0.97] transition-transform duration-100 ${
                    s.freeVowels
                      ? 'bg-emerald-950/60 border-emerald-400 text-emerald-200'
                      : 'bg-amber-950/60 border-amber-400 text-amber-200'
                  }`}
                >
                  {s.freeVowels ? 'Vowels: FREE' : `Vowels: ${s.vowelCost} pts`}
                </button>

                <button
                  type="button"
                  onClick={cb.onToggleSound}
                  className={`min-h-[44px] col-span-2 py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100 ${
                    s.soundEnabled
                      ? 'bg-amber-950/60 border-amber-400 text-amber-200'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  {s.soundEnabled ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                  <span>TV Sound Effects: {s.soundEnabled ? 'ON' : 'MUTED'}</span>
                </button>
              </div>
            </div>

            {/* Pack & Navigation */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Game Pack &amp; Modes
              </div>

              <button
                type="button"
                onClick={cb.onOpenJsonPicker}
                className="min-h-[44px] w-full py-3 rounded-xl bg-indigo-600 border border-indigo-400 text-white text-sm font-bold flex items-center justify-center gap-2 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100"
              >
                <FileUp className="w-4 h-4" />
                <span>Load .json Game Pack</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={cb.onBackToCreate}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl bg-slate-800 border border-slate-600 text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100"
                >
                  <PenLine className="w-3.5 h-3.5" />
                  <span>Edit Pack</span>
                </button>

                {onOpenTutorial && (
                  <button
                    type="button"
                    onClick={onOpenTutorial}
                    className="min-h-[44px] py-2.5 px-3 rounded-xl bg-slate-800 border border-slate-600 text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>Tutorial</span>
                  </button>
                )}
              </div>

              {onSwitchToDesktopConsole && (
                <button
                  type="button"
                  onClick={onSwitchToDesktopConsole}
                  className="min-h-[44px] w-full py-2.5 px-3 rounded-xl bg-slate-950 border border-slate-700 text-slate-300 text-xs font-bold flex items-center justify-center gap-1.5 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Switch to Desktop Phaser Console</span>
                </button>
              )}

              {onBackToMenu && (
                <button
                  type="button"
                  onClick={onBackToMenu}
                  className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-amber-400 border border-amber-300 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 select-none touch-manipulation active:scale-[0.97] transition-transform duration-100"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Main Menu</span>
                </button>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Bottom Tab Navigation (Safe-area bottom padded) */}
      <nav className="shrink-0 bg-slate-900/95 border-t border-slate-800 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-4 gap-1">
          {[
            { id: 'play' as const, label: 'Play', Icon: Gamepad2 },
            { id: 'teams' as const, label: 'Teams', Icon: Users },
            { id: 'rounds' as const, label: 'Rounds', Icon: Palette },
            { id: 'menu' as const, label: 'Menu', Icon: Settings },
          ].map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`min-h-[44px] py-2 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold select-none touch-manipulation active:scale-[0.95] transition-transform duration-100 ${
                  active
                    ? 'bg-amber-400/15 text-amber-300 border border-amber-400/40'
                    : 'text-slate-400 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
