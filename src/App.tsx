import React, { useEffect, useState } from 'react';
import { SAMPLE_PACKS } from './data/presets';
import { GamePack, parseGamePackJson } from './types/gamePack';
import { CreatePanel } from './components/CreatePanel';
import { PlayPanel } from './components/PlayPanel';
import { TutorialDemoPanel } from './components/TutorialDemoPanel';
import { soundEngine } from './utils/sound';
import { parsePresenterViewFromUrl } from './utils/presenterSync';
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
          ? 'h-screen w-screen overflow-hidden bg-slate-950 text-slate-100'
          : 'min-h-screen flex flex-col transition-colors bg-slate-50 text-slate-900'
      }
    >
      {/* Strict 3-Zone Top Navigation Bar */}
      {!isPlay && (
        <header className="sticky top-0 z-30 border-b bg-white/95 border-slate-200 text-slate-900">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
            {/* Zone 1: Single text element wordmark */}
            <span className="font-display font-bold text-xl tracking-tight whitespace-nowrap shrink-0">
              Wheel of Fortune
            </span>

            {/* Zone 2: Clean single-line text links */}
            <nav className="flex items-center gap-5 sm:gap-8 text-sm font-semibold">
              <button
                type="button"
                onClick={() => setActivePanel('create')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activePanel === 'create'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('tutorial')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activePanel === 'tutorial'
                    ? 'border-indigo-600 text-indigo-600'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                Tutorial &amp; Demo
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('play')}
                className="py-1 border-b-2 border-transparent text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Play
              </button>
              <button
                type="button"
                onClick={toggleSound}
                className="flex items-center gap-1.5 text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-amber-500" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                )}
                <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Muted'}</span>
              </button>
            </nav>

            {/* Zone 3: 1 Primary Action */}
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => setActivePanel('play')}
                className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                Go to TV Stage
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
        />
      )}
    </div>
  );
}

export default App;
