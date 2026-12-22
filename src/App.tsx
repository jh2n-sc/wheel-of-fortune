import React, { useEffect, useState } from 'react';
import { SAMPLE_PACKS } from './data/presets';
import { GamePack, downloadGamePackJson, parseGamePackJson } from './types/gamePack';
import { CreatePanel } from './components/CreatePanel';
import { PlayPanel } from './components/PlayPanel';
import { TutorialDemoPanel } from './components/TutorialDemoPanel';
import { MainMenuPanel } from './components/MainMenuPanel';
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
import { Volume2, VolumeX } from 'lucide-react';

type ActivePanel = 'menu' | 'create' | 'settings' | 'tutorial' | 'play';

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
  // Direct URL views (`?view=tv`, `?view=remote` / `?view=host`) bypass the
  // Main Menu and land straight in the stage or teacher console.
  const [activePanel, setActivePanel] = useState<ActivePanel>(() =>
    initialView === 'tv' || initialView === 'host' ? 'play' : 'menu'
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
  // the menu and Load Settings screen can offer "Play on the other display".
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
  // The Create Game Studio and Load Settings share the dark game-app chrome;
  // the Main Menu paints its own full-screen surface and Tutorial & Demo keeps
  // its bright classroom theme.
  const isStudio = activePanel === 'create' || activePanel === 'settings';
  const showTopNav = !isPlay && activePanel !== 'menu';

  const navLinkClass = (active: boolean) =>
    `py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer select-none touch-manipulation ${
      active
        ? isStudio
          ? 'border-amber-400 text-amber-300'
          : 'border-indigo-600 text-indigo-700'
        : isStudio
        ? 'border-transparent text-slate-300 hover:text-white'
        : 'border-transparent text-slate-600 hover:text-slate-900'
    }`;

  return (
    <div
      className={
        isPlay
          ? 'h-[100dvh] w-screen overflow-hidden bg-slate-950 text-slate-100'
          : isStudio
          ? 'min-h-[100dvh] flex flex-col transition-colors bg-slate-950 text-slate-100'
          : 'min-h-[100dvh] flex flex-col transition-colors bg-slate-50 text-slate-900'
      }
    >
      {/* Game-App Studio Top Navigation Bar */}
      {showTopNav && (
        <header
          className={`sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] backdrop-blur-md ${
            isStudio
              ? 'bg-slate-900/95 border-amber-400/25 text-slate-100 shadow-lg shadow-slate-950/50'
              : 'bg-white/95 border-slate-200 text-slate-900'
          }`}
        >
          <div className="mx-auto max-w-[1280px] px-3 sm:px-6 h-15 sm:h-16 flex items-center justify-between gap-3 sm:gap-8">
            {/* Zone 1: Wordmark */}
            <span className="font-display font-bold text-lg sm:text-xl tracking-tight whitespace-nowrap shrink-0 flex items-center gap-2">
              <img
                src={appLogoUrl}
                alt="Wheel of Fortune logo"
                className="w-8 h-8 rounded-lg object-cover ring-1 ring-amber-400/60 shrink-0"
              />
              <span className="hidden sm:inline">Wheel of Fortune</span>
            </span>

            {/* Zone 2: Clean single-line links */}
            <nav className="flex items-center gap-3 sm:gap-6 text-xs sm:text-sm font-semibold">
              <button
                type="button"
                onClick={() => setActivePanel('menu')}
                className={navLinkClass(false)}
              >
                Menu
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('create')}
                className={navLinkClass(activePanel === 'create')}
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('settings')}
                className={navLinkClass(activePanel === 'settings')}
              >
                Saved
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('tutorial')}
                className={navLinkClass(activePanel === 'tutorial')}
              >
                Demo
              </button>
              <button
                type="button"
                onClick={toggleSound}
                aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
                className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer select-none touch-manipulation ${
                  isStudio ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-amber-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-500" />
                )}
                <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Muted'}</span>
              </button>
            </nav>

            {/* Zone 3: Primary Play Action */}
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPlayLaunchTarget(undefined);
                  setActivePanel('play');
                }}
                className="px-3.5 sm:px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer select-none touch-manipulation active:scale-[0.96] transition-transform duration-100 shadow-md shadow-amber-500/20"
              >
                Play Stage
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Active Panel */}
      {activePanel === 'menu' ? (
        <MainMenuPanel
          savedPackCount={savedPacks.length}
          externalDisplayConnected={externalDisplayConnected}
          soundEnabled={soundEnabled}
          onToggleSound={toggleSound}
          onOpenDemo={() => setActivePanel('tutorial')}
          onOpenCreate={() => setActivePanel('create')}
          onOpenSavedSettings={() => setActivePanel('settings')}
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
          onBackToMenu={() => setActivePanel('menu')}
        />
      ) : activePanel === 'create' ? (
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
          onBackToMenu={() => setActivePanel('menu')}
          soundEnabled={soundEnabled}
          onToggleSound={toggleSound}
          initialPresenterMode={initialView}
          initialRoomCode={initialRoom}
          launchTarget={playLaunchTarget}
        />
      )}
    </div>
  );
}

export default App;
