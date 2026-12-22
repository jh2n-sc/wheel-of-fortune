import React from 'react';
import {
  ChevronRight,
  FolderOpen,
  Monitor,
  Palette,
  Play,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import appLogoUrl from '../assets/images/app_logo.jpg';

export interface MainMenuPanelProps {
  savedPackCount: number;
  externalDisplayConnected: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenDemo: () => void;
  onOpenCreate: () => void;
  onOpenSavedSettings: () => void;
}

/**
 * Tactile press feedback shared by every menu action, mirroring the teacher
 * remote and Create Game Studio so the whole app feels like one native app.
 */
const TOUCH_PRESS =
  'select-none touch-manipulation active:scale-[0.97] transition-transform duration-100';

/**
 * Dark-navy studio surface used by the secondary menu cards.
 */
const STUDIO_CARD =
  'rounded-3xl bg-slate-900/95 border border-slate-800 shadow-lg shadow-slate-950/60';

export const MainMenuPanel: React.FC<MainMenuPanelProps> = ({
  savedPackCount,
  externalDisplayConnected,
  soundEnabled,
  onToggleSound,
  onOpenDemo,
  onOpenCreate,
  onOpenSavedSettings,
}) => {
  return (
    <main className="relative flex min-h-[100dvh] w-full flex-col overflow-x-hidden bg-slate-950 text-slate-100">
      {/* Ambient game-show glow */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 -top-28 h-64 w-64 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="absolute -right-24 top-24 h-56 w-56 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/2 h-56 w-72 -translate-x-1/2 rounded-full bg-emerald-400/10 blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6">
        {/* Top Status / Utility Strip */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            {externalDisplayConnected ? (
              <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-emerald-400/60 bg-emerald-950/85 px-2.5 py-1 shadow-[0_0_18px_rgba(16,185,129,0.35)]">
                <Tv className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                <span className="truncate text-[11px] font-bold uppercase tracking-wide text-emerald-200">
                  Other Display Detected
                </span>
              </div>
            ) : (
              <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900/90 px-2.5 py-1">
                <Monitor className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate text-[11px] font-bold uppercase tracking-wide text-slate-400">
                  On This Screen
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full border px-3 text-[11px] font-bold uppercase tracking-wide ${
              soundEnabled
                ? 'bg-slate-900/95 border-amber-400/45 text-amber-200'
                : 'bg-slate-900/95 border-slate-700 text-slate-400'
            } ${TOUCH_PRESS}`}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-amber-300" />
            ) : (
              <VolumeX className="h-4 w-4 text-slate-400" />
            )}
            <span>{soundEnabled ? 'Sound On' : 'Muted'}</span>
          </button>
        </div>

        {/* Uploaded App Logo Hero */}
        <section className="mt-6 flex flex-col items-center text-center sm:mt-9">
          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute -inset-3 rounded-[2rem] bg-amber-400/20 blur-2xl"
            />
            <img
              src={appLogoUrl}
              alt="Wheel of Fortune logo"
              className="relative w-28 h-28 sm:w-36 sm:h-36 rounded-3xl object-cover ring-2 ring-amber-400/60 shadow-[0_0_32px_rgba(250,204,21,0.28)]"
            />
          </div>

          <h1 className="mt-4 bg-gradient-to-b from-amber-200 via-amber-300 to-amber-500 bg-clip-text font-display text-3xl font-extrabold tracking-tight text-transparent sm:text-4xl">
            Wheel of Fortune
          </h1>
          <p className="mt-1.5 max-w-xs text-sm font-medium leading-snug text-slate-400 sm:max-w-sm">
            Classroom TV game show — spin, solve &amp; celebrate together.
          </p>
        </section>

        {/* Menu Actions */}
        <section className="mt-7 sm:mt-9">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">
            Start a game
          </p>

          <div className="space-y-3">
            {/* Featured: Load Settings */}
            <button
              type="button"
              onClick={onOpenSavedSettings}
              className={`flex w-full min-h-[44px] items-center gap-3 rounded-3xl border-2 border-amber-200/80 bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 px-4 py-3.5 text-left text-slate-950 shadow-[0_0_28px_rgba(250,204,21,0.35)] ${TOUCH_PRESS}`}
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-950 text-emerald-300 shadow-md shadow-slate-950/40">
                <FolderOpen className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-display text-lg font-bold tracking-tight">
                    Load Settings
                  </span>
                  <span className="shrink-0 rounded-full bg-slate-950 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-300">
                    {savedPackCount} saved
                  </span>
                </span>
                <span className="mt-0.5 block text-xs font-semibold leading-snug text-slate-900/80">
                  Open saved games or import .json &amp; launch on TV or here
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-slate-900/70" />
            </button>

            {/* Create Game */}
            <button
              type="button"
              onClick={onOpenCreate}
              className={`flex w-full min-h-[44px] items-center gap-3 px-4 py-3.5 text-left ${STUDIO_CARD} ${TOUCH_PRESS}`}
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/40">
                <Palette className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-base font-bold tracking-tight text-white">
                  Create Game
                </span>
                <span className="mt-0.5 block text-xs font-medium leading-snug text-slate-400">
                  Design puzzles, teams, stage theme &amp; wheel
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-slate-600" />
            </button>

            {/* Demo */}
            <button
              type="button"
              onClick={onOpenDemo}
              className={`flex w-full min-h-[44px] items-center gap-3 px-4 py-3.5 text-left ${STUDIO_CARD} ${TOUCH_PRESS}`}
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/15 text-sky-300 ring-1 ring-indigo-400/40">
                <Play className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-base font-bold tracking-tight text-white">
                  Demo
                </span>
                <span className="mt-0.5 block text-xs font-medium leading-snug text-slate-400">
                  Interactive classroom host walkthrough &amp; preview
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-slate-600" />
            </button>
          </div>
        </section>

        <p className="mt-auto pt-8 text-center text-[11px] font-medium text-slate-500">
          Works right here on this screen, or on a big-screen classroom TV.
        </p>
      </div>
    </main>
  );
};
