import React, { useEffect, useState } from 'react';
import { SAMPLE_PACKS } from './data/presets';
import { GamePack, parseGamePackJson } from './types/gamePack';
import { CreatePanel } from './components/CreatePanel';
import { PlayPanel } from './components/PlayPanel';
import { TutorialDemoPanel } from './components/TutorialDemoPanel';
import { soundEngine } from './utils/sound';
import {
  parsePresenterRoomFromUrl,
  parsePresenterViewFromUrl,
} from './utils/presenterSync';
import { Volume2, VolumeX } from 'lucide-react';

type ActivePanel = 'create' | 'tutorial' | 'play';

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
  const [activePanel, setActivePanel] = useState<ActivePanel>('play');
  const [initialView] = useState<'single' | 'tv' | 'host'>(() =>
    parsePresenterViewFromUrl()
  );
  const [initialRoom] = useState<string | null>(() => parsePresenterRoomFromUrl());
  const [gamePack, setGamePack] = useState<GamePack>(() => loadInitialPack());
  const [soundEnabled, setSoundEnabled] = useState(true);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(gamePack));
    } catch {
      // Ignore storage quota errors
    }
  }, [gamePack]);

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

  const isPlay = activePanel === 'play';

  return (
    <div
      className={
        isPlay
          ? 'h-[100dvh] w-screen overflow-hidden bg-slate-950 text-slate-100'
          : activePanel === 'create'
          ? 'min-h-[100dvh] flex flex-col transition-colors bg-slate-950 text-slate-100'
          : 'min-h-[100dvh] flex flex-col transition-colors bg-slate-50 text-slate-900'
      }
    >
      {/* Game-App Studio Top Navigation Bar */}
      {!isPlay && (
        <header
          className={`sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] backdrop-blur-md ${
            activePanel === 'create'
              ? 'bg-slate-900/95 border-amber-400/25 text-slate-100 shadow-lg shadow-slate-950/50'
              : 'bg-white/95 border-slate-200 text-slate-900'
          }`}
        >
          <div className="mx-auto max-w-[1280px] px-3 sm:px-6 h-15 sm:h-16 flex items-center justify-between gap-3 sm:gap-8">
            {/* Zone 1: Wordmark */}
            <span className="font-display font-bold text-lg sm:text-xl tracking-tight whitespace-nowrap shrink-0 flex items-center gap-2">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_10px_#facc15]" />
              <span className="hidden sm:inline">Wheel of Fortune</span>
            </span>

            {/* Zone 2: Clean single-line links */}
            <nav className="flex items-center gap-3 sm:gap-7 text-xs sm:text-sm font-semibold">
              <button
                type="button"
                onClick={() => setActivePanel('create')}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer select-none touch-manipulation ${
                  activePanel === 'create'
                    ? 'border-amber-400 text-amber-300'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('tutorial')}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer select-none touch-manipulation ${
                  activePanel === 'tutorial'
                    ? 'border-indigo-600 text-indigo-600'
                    : activePanel === 'create'
                    ? 'border-transparent text-slate-300 hover:text-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                Demo
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('play')}
                className={`py-1.5 border-b-2 border-transparent transition-colors whitespace-nowrap shrink-0 cursor-pointer select-none touch-manipulation ${
                  activePanel === 'create'
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Play
              </button>
              <button
                type="button"
                onClick={toggleSound}
                aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
                className={`flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer select-none touch-manipulation ${
                  activePanel === 'create'
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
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
                onClick={() => setActivePanel('play')}
                className="px-3.5 sm:px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer select-none touch-manipulation active:scale-[0.96] transition-transform duration-100 shadow-md shadow-amber-500/20"
              >
                Play Stage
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
          onPlayPack={(packToPlay) => {
            setGamePack(packToPlay);
            setActivePanel('play');
          }}
        />
      ) : activePanel === 'tutorial' ? (
        <TutorialDemoPanel
          onGoToPlay={() => setActivePanel('play')}
          onGoToCreate={() => setActivePanel('create')}
          soundEnabled={soundEnabled}
        />
      ) : (
        <PlayPanel
          pack={gamePack}
          onLoadPack={(loadedPack) => setGamePack(loadedPack)}
          onGoToCreate={() => setActivePanel('create')}
          onGoToTutorial={() => setActivePanel('tutorial')}
          soundEnabled={soundEnabled}
          onToggleSound={toggleSound}
          initialPresenterMode={initialView}
          initialRoomCode={initialRoom}
        />
      )}
    </div>
  );
}

export default App;
