import React, { useEffect, useState } from 'react';
import { SAMPLE_PACKS } from './data/presets';
import { GamePack, downloadGamePackJson, parseGamePackJson } from './types/gamePack';
import { CreatePanel } from './components/CreatePanel';
import { PlayPanel } from './components/PlayPanel';
import { TutorialDemoPanel } from './components/TutorialDemoPanel';
import { LaunchTarget, SavedSettingsPanel } from './components/SavedSettingsPanel';
import {
  SavedPackEntry,
  deleteSavedPack,
  importJsonToLibrary,
  loadSavedPacks,
  savePackToLibrary,
} from './utils/savedPacksStorage';
import { soundEngine } from './utils/sound';
import {
  isAndroidExternalDisplayConnected,
  parsePresenterRoomFromUrl,
  parsePresenterViewFromUrl,
  subscribeAndroidDisplayChanges,
} from './utils/presenterSync';
import appLogoUrl from './assets/images/app_logo.jpg';
import {
  Gamepad2,
  Layers,
  Play,
  SlidersHorizontal,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';

type ActivePanel = 'create' | 'settings' | 'tutorial' | 'play';

const DRAFT_STORAGE_KEY = 'classroom_wof_pack_draft_v1';

function loadInitialPack(): GamePack {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      const parsed = parseGamePackJson(raw);
      if (parsed.pack) return parsed.pack;
    }
  } catch {
    // Ignore storage errors
  }
  return SAMPLE_PACKS[0].pack;
}

export function App() {
  const [initialView] = useState<'single' | 'tv' | 'host'>(() =>
    parsePresenterViewFromUrl()
  );
  const [initialRoom] = useState<string | null>(() => parsePresenterRoomFromUrl());
  // Normal launch opens straight into Create Game Studio; direct URL views
  // (`?view=tv`, `?view=remote` / `?view=host`) jump directly to the Play stage.
  const [activePanel, setActivePanel] = useState<ActivePanel>(() =>
    initialView === 'tv' || initialView === 'host' ? 'play' : 'create'
  );
  const [gamePack, setGamePack] = useState<GamePack>(() => loadInitialPack());
  const [savedPacks, setSavedPacks] = useState<SavedPackEntry[]>(() => loadSavedPacks());
  // Tracks the saved entry currently open so repeated saves update it in place
  // instead of piling up duplicates in the library.
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [playLaunchTarget, setPlayLaunchTarget] = useState<LaunchTarget | undefined>(
    undefined
  );
  const [externalDisplayConnected, setExternalDisplayConnected] = useState<boolean>(() =>
    isAndroidExternalDisplayConnected()
  );
  const [soundEnabled, setSoundEnabled] = useState(true);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(gamePack));
    } catch {
      // Ignore storage quota errors
    }
  }, [gamePack]);

  // Android native dual-screen: mirror the OS-level external display state so
  // the studio and Saved Library can offer "Play on the other display".
  useEffect(
    () => subscribeAndroidDisplayChanges(setExternalDisplayConnected),
    []
  );

  // Keep the sound engine synced with the sound toggle. While the Play panel
  // is mounted it owns audio routing itself (TV vs. laptop ownership for
  // zero-echo dual-screen), so the engine is only driven directly here when
  // Play mode is not active (e.g. Create Mode or Tutorial & Demo).
  useEffect(() => {
    if (activePanel === 'play') return;
    soundEngine.setEnabled(soundEnabled);
  }, [soundEnabled, activePanel]);

  const toggleSound = () => {
    setSoundEnabled((prev) => !prev);
  };

  const handleSavePackToLibrary = (packToSave: GamePack) => {
    const result = savePackToLibrary(packToSave, activeSavedId ?? undefined);
    setSavedPacks(result.entries);
    setActiveSavedId(result.entry.id);
    setGamePack(packToSave);
  };

  const handleImportJsonToLibrary = async (
    file: File
  ): Promise<{ ok: boolean; message: string }> => {
    try {
      const text = await file.text();
      const result = importJsonToLibrary(text);
      if (!result.entry || !result.entries) {
        return { ok: false, message: result.error ?? 'Could not import that game pack.' };
      }
      setSavedPacks(result.entries);
      setGamePack(result.entry.pack);
      setActiveSavedId(result.entry.id);
      return {
        ok: true,
        message: `Imported "${result.entry.pack.title}" into Saved Settings.`,
      };
    } catch {
      return { ok: false, message: 'Could not read that file.' };
    }
  };

  const handleDeleteSavedPack = (id: string) => {
    setSavedPacks(deleteSavedPack(id));
    setActiveSavedId((prev) => (prev === id ? null : prev));
  };

  const handleEditSavedPack = (pack: GamePack, savedEntryId?: string) => {
    setGamePack(pack);
    setActiveSavedId(savedEntryId ?? null);
    setActivePanel('create');
  };

  const handlePlayFromSettings = (pack: GamePack, target: LaunchTarget) => {
    setGamePack(pack);
    setPlayLaunchTarget(target);
    setActivePanel('play');
  };

  const isPlay = activePanel === 'play';

  const dockItemClass = (active: boolean) =>
    `relative min-h-[52px] rounded-[20px] flex flex-col items-center justify-center gap-0.5 px-2 text-[11px] font-semibold cursor-pointer select-none touch-manipulation active:scale-[0.94] transition-all duration-150 ${
      active
        ? 'bg-amber-400/18 text-amber-200 ring-1 ring-amber-400/45 shadow-[0_0_18px_rgba(250,204,21,0.14)]'
        : 'text-slate-400 hover:text-white hover:bg-white/5'
    }`;

  return (
    <div
      className={
        isPlay
          ? 'h-[100dvh] w-screen overflow-hidden bg-slate-950 text-slate-100'
          : 'min-h-[100dvh] flex flex-col bg-slate-950 text-slate-100'
      }
    >
      {/* Slim Non-Sticky Top Brand Strip (No top nav links — navigation lives in the floating bottom dock) */}
      {!isPlay && (
        <header className="relative z-20 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={appLogoUrl}
                alt="Wheel of Fortune logo"
                className="w-9 h-9 rounded-xl object-cover ring-1 ring-amber-400/55 shadow-md shadow-amber-500/10 shrink-0"
              />
              <div className="min-w-0">
                <span className="block font-display font-bold text-base sm:text-lg text-white tracking-tight leading-none truncate">
                  Wheel of Fortune
                </span>
                <span className="block text-[11px] font-medium text-slate-400 leading-tight mt-0.5 truncate">
                  Classroom Show Studio
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {externalDisplayConnected && (
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-xs font-semibold">
                  <Tv className="w-3.5 h-3.5" />
                  <span>TV Ready</span>
                </span>
              )}

              <button
                type="button"
                onClick={toggleSound}
                aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
                className="min-h-[40px] px-3 rounded-full bg-slate-900/90 border border-white/10 hover:border-white/20 hover:bg-slate-800/90 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer select-none touch-manipulation active:scale-[0.95] transition-all"
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-amber-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-500" />
                )}
                <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Muted'}</span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Active Panel */}
      {activePanel === 'create' ? (
        <CreatePanel
          pack={gamePack}
          onChangePack={setGamePack}
          onSaveToLibrary={handleSavePackToLibrary}
          onPlayPack={(packToPlay) => {
            setGamePack(packToPlay);
            setPlayLaunchTarget(undefined);
            setActivePanel('play');
          }}
        />
      ) : activePanel === 'settings' ? (
        <SavedSettingsPanel
          savedPacks={savedPacks}
          currentPack={gamePack}
          externalDisplayConnected={externalDisplayConnected}
          onSaveCurrentPack={() => handleSavePackToLibrary(gamePack)}
          onImportJsonFile={handleImportJsonToLibrary}
          onDeletePack={handleDeleteSavedPack}
          onEditPack={handleEditSavedPack}
          onExportPack={downloadGamePackJson}
          onPlayPack={handlePlayFromSettings}
          onBackToMenu={() => setActivePanel('create')}
        />
      ) : activePanel === 'tutorial' ? (
        <TutorialDemoPanel
          onGoToPlay={() => {
            setPlayLaunchTarget(undefined);
            setActivePanel('play');
          }}
          onGoToCreate={() => setActivePanel('create')}
          soundEnabled={soundEnabled}
        />
      ) : (
        <PlayPanel
          pack={gamePack}
          onLoadPack={(loadedPack) => setGamePack(loadedPack)}
          onGoToCreate={() => setActivePanel('create')}
          onGoToTutorial={() => setActivePanel('tutorial')}
          onBackToMenu={() => setActivePanel('create')}
          soundEnabled={soundEnabled}
          onToggleSound={toggleSound}
          initialPresenterMode={initialView}
          initialRoomCode={initialRoom}
          launchTarget={playLaunchTarget}
        />
      )}

      {/* Modern Floating Mobile-Style Bottom Navbar */}
      {!isPlay && (
        <nav
          aria-label="Primary Navigation"
          className="fixed bottom-[max(0.875rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 w-[min(calc(100%-1.5rem),430px)] rounded-[28px] bg-slate-900/95 backdrop-blur-xl border border-white/12 p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.75)] ring-1 ring-amber-400/12"
        >
          <div className="grid grid-cols-4 gap-1">
            <button
              type="button"
              onClick={() => setActivePanel('create')}
              aria-current={activePanel === 'create' ? 'page' : undefined}
              className={dockItemClass(activePanel === 'create')}
            >
              <SlidersHorizontal className="w-[18px] h-[18px]" />
              <span>Create</span>
            </button>

            <button
              type="button"
              onClick={() => setActivePanel('settings')}
              aria-current={activePanel === 'settings' ? 'page' : undefined}
              className={dockItemClass(activePanel === 'settings')}
            >
              <Layers className="w-[18px] h-[18px]" />
              <span>Saved</span>
              {savedPacks.length > 0 && (
                <span className="absolute top-1.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-slate-950 font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {savedPacks.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActivePanel('tutorial')}
              aria-current={activePanel === 'tutorial' ? 'page' : undefined}
              className={dockItemClass(activePanel === 'tutorial')}
            >
              <Gamepad2 className="w-[18px] h-[18px]" />
              <span>Demo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPlayLaunchTarget(undefined);
                setActivePanel('play');
              }}
              className="min-h-[52px] rounded-[20px] bg-gradient-to-b from-amber-300 to-amber-400 hover:from-amber-200 hover:to-amber-300 text-slate-950 font-display font-bold text-[12px] flex flex-col items-center justify-center gap-0.5 px-2 cursor-pointer select-none touch-manipulation active:scale-[0.94] transition-all duration-150 shadow-[0_0_24px_rgba(250,204,21,0.35)]"
            >
              <Play className="w-[18px] h-[18px] fill-current" />
              <span>Play</span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

export default App;
