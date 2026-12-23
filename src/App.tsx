import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CLASSIC_ELEMENTARY_WEDGES,
  PRESCHOOL_FRIENDLY_WEDGES,
  SAMPLE_PACKS,
} from './data/presets';
import { GamePack, downloadGamePackJson, parseGamePackJson } from './types/gamePack';
import { CreatePanel } from './components/CreatePanel';
import { PlayPanel } from './components/PlayPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { TutorialDemoPanel } from './components/TutorialDemoPanel';
import { LaunchTarget, SavedSettingsPanel } from './components/SavedSettingsPanel';
import {
  SavedPackEntry,
  deleteSavedPack,
  importJsonToLibrary,
  loadSavedPacks,
  savePackToLibrary,
  subscribeSavedPacksStorage,
} from './utils/savedPacksStorage';
import {
  AppSettings,
  loadAppSettings,
  resetAppSettings,
  resolveEffectiveTheme,
  saveAppSettings,
  subscribeAppSettingsStorage,
} from './utils/appSettingsStorage';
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

type ActivePanel = 'saved' | 'create_wizard' | 'demo' | 'settings' | 'play';

type WizardMode = 'create' | 'edit';

const DRAFT_STORAGE_KEY = 'classroom_wof_pack_draft_v1';

/** Confirmation banners fade out on their own so stale news cannot linger. */
const STATUS_MESSAGE_TIMEOUT_MS = 5000;

/** Browser chrome tint that follows the in-app theme, not only the OS preference. */
const THEME_COLOR_LIGHT = '#F8FAFC';
const THEME_COLOR_DARK = '#020617';

/** Paint-only transitions plus press feedback shared by the whole shell. */
const SHELL_MOTION =
  'transition-[transform,opacity,background-color,border-color,color,box-shadow] duration-150 ease-out';
const SHELL_PRESS = 'select-none touch-manipulation active:scale-[0.96]';
const SHELL_FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 dark:focus-visible:outline-amber-300';
const SHELL_INTERACTIVE = `cursor-pointer ${SHELL_MOTION} ${SHELL_PRESS} ${SHELL_FOCUS}`;

/** Hairline image outline instead of a tinted ring. */
const IMAGE_OUTLINE =
  'outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10';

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

/** Structural clone keeps the saved entry untouched while the wizard edits. */
function deepClonePack(pack: GamePack): GamePack {
  try {
    return JSON.parse(JSON.stringify(pack)) as GamePack;
  } catch {
    return pack;
  }
}

/**
 * Canonical form used to recognise the pack in play inside the saved library,
 * so an edit always targets the entry it actually came from.
 */
function canonicalPackJson(pack: GamePack): string {
  try {
    return JSON.stringify(pack);
  } catch {
    return '';
  }
}

/**
 * A one-round starter show seeded from the teacher's classroom defaults, so
 * "+ Create Game" opens a wizard that can reach Save Game in four taps.
 */
function buildStarterPack(settings: AppSettings): GamePack {
  const wedgePreset =
    settings.defaultAgeLevel === 'elementary'
      ? CLASSIC_ELEMENTARY_WEDGES
      : PRESCHOOL_FRIENDLY_WEDGES;

  return {
    schemaVersion: 1,
    title: 'New Classroom Show',
    theme: settings.defaultStageTheme,
    ageLevel: settings.defaultAgeLevel,
    freeVowels: settings.defaultFreeVowels,
    vowelCost: settings.defaultVowelCost,
    autoRevealFirstLetter: settings.defaultAgeLevel === 'preschool',
    showClueByDefault: true,
    teams: [
      { id: 'team-1', name: 'Red Stars', color: '#EF4444' },
      { id: 'team-2', name: 'Blue Rockets', color: '#3B82F6' },
    ],
    wedges: wedgePreset.map((wedge) => ({ ...wedge })),
    puzzles: [
      {
        id: 'puzzle-1',
        category: 'Warm-Up Round',
        phrase: 'HELLO CLASS',
        clue: 'The cheerful way to open every classroom show.',
      },
    ],
  };
}

/** Backup download used by Settings → Export All Saved Games. */
function downloadJsonBackup(fileName: string, payload: unknown) {
  try {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  } catch {
    // Sandboxed WebViews can block downloads; the library stays intact.
  }
}

export function App() {
  const [initialView] = useState<'single' | 'tv' | 'host'>(() =>
    parsePresenterViewFromUrl()
  );
  const [initialRoom] = useState<string | null>(() => parsePresenterRoomFromUrl());

  // Normal launch opens the unified Saved Games hub; direct URL views
  // (`?view=tv`, `?view=remote` / `?view=host`) bypass the shell into the stage.
  const [activePanel, setActivePanel] = useState<ActivePanel>(() =>
    initialView === 'tv' || initialView === 'host' ? 'play' : 'saved'
  );

  const [appSettings, setAppSettings] = useState<AppSettings>(() => loadAppSettings());
  // Parsed once: the pack in play and the wizard draft start from the same draft.
  const [initialPack] = useState<GamePack>(loadInitialPack);
  const [gamePack, setGamePack] = useState<GamePack>(initialPack);
  const [wizardDraftPack, setWizardDraftPack] = useState<GamePack>(initialPack);
  const [wizardMode, setWizardMode] = useState<WizardMode>('create');
  const [savedPacks, setSavedPacks] = useState<SavedPackEntry[]>(() => loadSavedPacks());
  // Tracks the saved entry being edited so repeated saves update it in place
  // instead of piling up duplicates in the library.
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [savedStatusMessage, setSavedStatusMessage] = useState<string | null>(null);
  const savedStatusTimerRef = useRef<number | null>(null);
  const [playLaunchTarget, setPlayLaunchTarget] = useState<LaunchTarget | undefined>(
    undefined
  );
  const [externalDisplayConnected, setExternalDisplayConnected] = useState<boolean>(() =>
    isAndroidExternalDisplayConnected()
  );
  const [isDemoFullscreenOverlay, setIsDemoFullscreenOverlay] = useState(false);

  const soundEnabled = appSettings.soundEnabled;

  /**
   * `gamePack` and `activeSavedId` always move together: every path that swaps
   * the pack in play states which saved entry (if any) it came from, so an
   * edit can never be written over an unrelated saved game.
   */
  const setActivePack = useCallback((pack: GamePack, savedId: string | null) => {
    setGamePack(pack);
    setActiveSavedId(savedId);
  }, []);

  const resolveSavedPackId = useCallback(
    (pack: GamePack): string | null => {
      const target = canonicalPackJson(pack);
      for (const entry of savedPacks) {
        if (entry.pack === pack) return entry.id;
        if (canonicalPackJson(entry.pack) === target) return entry.id;
      }
      return null;
    },
    [savedPacks]
  );

  // Dual theme: light is the classroom default, system follows the device.
  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = () => {
      const effective = resolveEffectiveTheme(appSettings.themeMode);
      root.classList.toggle('dark', effective === 'dark');

      // Keep the browser/Android chrome in step with the theme chosen in-app.
      const color = effective === 'dark' ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;
      const head = document.head;
      if (!head) return;

      const metas = head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
      if (metas.length === 0) {
        const meta = document.createElement('meta');
        meta.name = 'theme-color';
        meta.content = color;
        head.appendChild(meta);
        return;
      }

      metas.forEach((meta) => {
        // The in-app choice wins over the OS media query, so drop it.
        meta.removeAttribute('media');
        meta.setAttribute('content', color);
      });
    };

    applyTheme();
    if (appSettings.themeMode !== 'system') return undefined;

    const media =
      typeof window === 'undefined'
        ? undefined
        : window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media?.addEventListener) return undefined;

    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [appSettings.themeMode]);

  // Reduced motion is a CSS contract: the attribute turns movement into fades.
  useEffect(() => {
    const root = document.documentElement;
    if (appSettings.reducedMotion) root.setAttribute('data-reduced-motion', 'true');
    else root.removeAttribute('data-reduced-motion');
  }, [appSettings.reducedMotion]);

  // The wizard draft survives a reload so a lesson edit is never lost: every
  // keystroke in the wizard lands in storage, not just completed saves.
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(wizardDraftPack));
    } catch {
      // Quota and private-mode failures leave the studio usable.
    }
  }, [wizardDraftPack]);

  // One banner at a time, and never for longer than a lesson turn.
  useEffect(() => {
    if (!savedStatusMessage) return undefined;

    if (savedStatusTimerRef.current !== null) {
      window.clearTimeout(savedStatusTimerRef.current);
    }

    savedStatusTimerRef.current = window.setTimeout(() => {
      savedStatusTimerRef.current = null;
      setSavedStatusMessage(null);
    }, STATUS_MESSAGE_TIMEOUT_MS);

    return () => {
      if (savedStatusTimerRef.current !== null) {
        window.clearTimeout(savedStatusTimerRef.current);
        savedStatusTimerRef.current = null;
      }
    };
  }, [savedStatusMessage]);

  // A confirmation belongs to the hub that produced it.
  useEffect(() => {
    if (activePanel === 'saved') return;
    setSavedStatusMessage(null);
  }, [activePanel]);

  // Concurrent tabs stay in step instead of overwriting each other's library.
  useEffect(() => subscribeSavedPacksStorage(setSavedPacks), []);
  useEffect(() => subscribeAppSettingsStorage(setAppSettings), []);

  // Android native dual-screen: mirror the OS-level external display state so
  // Saved Games can offer "Play on the other display".
  useEffect(() => subscribeAndroidDisplayChanges(setExternalDisplayConnected), []);

  // Keep the sound engine synced with the preference. While Play is mounted it
  // owns audio routing itself (TV vs laptop ownership for zero-echo
  // dual-screen), so the engine is only driven here when Play is not active.
  useEffect(() => {
    if (activePanel === 'play') return;
    soundEngine.setEnabled(soundEnabled);
  }, [soundEnabled, activePanel]);

  const updateSettings = (patch: Partial<AppSettings>) => {
    setAppSettings(saveAppSettings(patch));
  };

  const toggleSound = () => {
    updateSettings({ soundEnabled: !soundEnabled });
  };

  const handleResetSettings = () => {
    setAppSettings(resetAppSettings());
  };

  const handleCreateNewGame = () => {
    const starterPack = buildStarterPack(appSettings);
    setWizardMode('create');
    setActivePack(starterPack, null);
    setWizardDraftPack(starterPack);
    setActivePanel('create_wizard');
  };

  const handleEditSavedPack = (pack: GamePack, savedEntryId?: string) => {
    setActivePack(pack, savedEntryId ?? resolveSavedPackId(pack));
    setWizardMode('edit');
    setWizardDraftPack(deepClonePack(pack));
    setActivePanel('create_wizard');
  };

  const handleWizardSave = (packToSave: GamePack, playAfterSave: boolean) => {
    const cleanPack = deepClonePack(packToSave);
    const result = savePackToLibrary(cleanPack, activeSavedId ?? undefined);

    setSavedPacks(result.entries);
    setActivePack(result.entry.pack, result.entry.id);
    setWizardDraftPack(result.entry.pack);
    setSavedStatusMessage(
      result.persisted
        ? `Saved "${result.entry.pack.title}" to Saved Games. You can play it now or export as .json anytime.`
        : `"${result.entry.pack.title}" is open now, but this browser refused the write, so it will be gone after a reload: ${result.error ?? 'browser storage is unavailable'}`
    );

    if (playAfterSave) {
      setPlayLaunchTarget(undefined);
      setActivePanel('play');
    } else {
      setActivePanel('saved');
    }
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
      setActivePack(result.entry.pack, result.entry.id);

      const importedCount = result.importedCount ?? 1;
      const summary =
        importedCount > 1
          ? `Imported ${importedCount} games into Saved Games.`
          : `Imported "${result.entry.pack.title}" into Saved Games.`;
      const warnings =
        result.warnings && result.warnings.length > 0 ? ` ${result.warnings.join(' ')}` : '';
      const storageWarning =
        result.persisted === false
          ? ` ${result.error ?? 'This browser refused the write, so the import will be gone after a reload.'}`
          : '';

      return { ok: true, message: `${summary}${warnings}${storageWarning}` };
    } catch {
      return { ok: false, message: 'Could not read that file.' };
    }
  };

  const handleDeleteSavedPack = (id: string) => {
    setSavedPacks(deleteSavedPack(id));
    setActiveSavedId((previous) => (previous === id ? null : previous));
  };

  const handleExportAllSavedPacks = () => {
    if (savedPacks.length === 0) {
      setSavedStatusMessage(
        'There are no saved games to export yet. Create or import a game first, then export the backup.'
      );
      return;
    }

    const exportedAt = new Date().toISOString();
    downloadJsonBackup(`wheel-of-fortune-saved-games-${exportedAt.slice(0, 10)}.json`, {
      app: 'wheel-of-fortune',
      exportedAt,
      savedGames: savedPacks.map((entry) => entry.pack),
    });
    setSavedStatusMessage(
      `Exported ${savedPacks.length} saved ${savedPacks.length === 1 ? 'game' : 'games'} as a .json backup.`
    );
  };

  const handlePlayFromSettings = (
    pack: GamePack,
    target: LaunchTarget,
    savedEntryId?: string
  ) => {
    setActivePack(pack, savedEntryId ?? resolveSavedPackId(pack));
    setPlayLaunchTarget(target);
    setActivePanel('play');
  };

  const handleDemoFullscreenChange = useCallback((isFullscreenOverlay: boolean) => {
    setIsDemoFullscreenOverlay(isFullscreenOverlay);
  }, []);

  const isPlay = activePanel === 'play';

  // Brand strip and dock only frame the library, settings, and windowed demo.
  const showShellChrome =
    activePanel === 'saved' ||
    activePanel === 'settings' ||
    (activePanel === 'demo' && !isDemoFullscreenOverlay);

  const dockItemClass = (active: boolean) =>
    `relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-[22px] px-1 text-[10px] font-semibold leading-tight sm:text-[11px] ${SHELL_INTERACTIVE} ${
      active
        ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-400/70 shadow-sm dark:bg-amber-400/18 dark:text-amber-200 dark:ring-amber-400/45'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white'
    }`;

  return (
    <div
      className={
        isPlay
          ? 'h-[100dvh] w-screen overflow-hidden bg-slate-950 text-slate-100'
          : 'flex min-h-[100dvh] flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100'
      }
    >
      {/* Slim non-sticky brand strip. Navigation lives in the floating dock. */}
      {showShellChrome && (
        <header className="relative z-20 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src={appLogoUrl}
                alt="Wheel of Fortune logo"
                draggable={false}
                className={`h-9 w-9 shrink-0 rounded-xl object-cover ${IMAGE_OUTLINE}`}
              />
              <div className="min-w-0">
                <span className="block truncate font-display text-base font-bold leading-none tracking-tight text-slate-900 sm:text-lg dark:text-white">
                  Wheel of Fortune
                </span>
                <span className="mt-0.5 block truncate text-[11px] font-medium leading-tight text-slate-500 dark:text-slate-400">
                  Classroom Show Studio
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {externalDisplayConnected && (
                <span className="hidden items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 sm:inline-flex dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <Tv className="h-3.5 w-3.5" strokeWidth={2} absoluteStrokeWidth />
                  <span>TV Ready</span>
                </span>
              )}

              <button
                type="button"
                onClick={toggleSound}
                aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3 text-xs font-semibold text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-50 dark:border-white/12 dark:bg-slate-900/95 dark:text-slate-200 dark:hover:border-white/20 dark:hover:bg-slate-800 ${SHELL_INTERACTIVE}`}
              >
                {soundEnabled ? (
                  <Volume2
                    className="h-4 w-4 text-amber-600 dark:text-amber-300"
                    strokeWidth={2}
                    absoluteStrokeWidth
                  />
                ) : (
                  <VolumeX
                    className="h-4 w-4 text-slate-400 dark:text-slate-500"
                    strokeWidth={2}
                    absoluteStrokeWidth
                  />
                )}
                <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Muted'}</span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main active panel */}
      {activePanel === 'saved' ? (
        <SavedSettingsPanel
          savedPacks={savedPacks}
          currentPack={gamePack}
          selectedPackId={activeSavedId}
          externalDisplayConnected={externalDisplayConnected}
          statusMessage={savedStatusMessage}
          onCreateNewGame={handleCreateNewGame}
          onImportJsonFile={handleImportJsonToLibrary}
          onDeletePack={handleDeleteSavedPack}
          onEditPack={handleEditSavedPack}
          onExportPack={downloadGamePackJson}
          onPlayPack={handlePlayFromSettings}
          onLoadStarterPack={(pack) => {
            const draftPack = deepClonePack(pack);
            setWizardMode('create');
            setActivePack(draftPack, null);
            setWizardDraftPack(draftPack);
            setActivePanel('create_wizard');
          }}
        />
      ) : activePanel === 'create_wizard' ? (
        <CreatePanel
          pack={wizardDraftPack}
          mode={wizardMode}
          onChangePack={setWizardDraftPack}
          onSaveGame={(packToSave) => handleWizardSave(packToSave, false)}
          onSaveAndPlay={(packToSave) => handleWizardSave(packToSave, true)}
          onCancel={() => setActivePanel('saved')}
        />
      ) : activePanel === 'settings' ? (
        <SettingsPanel
          settings={appSettings}
          externalDisplayConnected={externalDisplayConnected}
          savedPackCount={savedPacks.length}
          onUpdateSettings={updateSettings}
          onResetSettings={handleResetSettings}
          onExportAllSavedPacks={handleExportAllSavedPacks}
        />
      ) : activePanel === 'demo' ? (
        <TutorialDemoPanel
          onExitDemo={() => setActivePanel('saved')}
          onGoToPlay={() => {
            setPlayLaunchTarget(undefined);
            setActivePanel('play');
          }}
          onGoToCreate={handleCreateNewGame}
          soundEnabled={soundEnabled}
          demoFullscreenByDefault={appSettings.demoFullscreenByDefault}
          externalDisplayConnected={externalDisplayConnected}
          onFullscreenStateChange={handleDemoFullscreenChange}
        />
      ) : (
        <PlayPanel
          pack={gamePack}
          onLoadPack={(loadedPack) => setActivePack(loadedPack, resolveSavedPackId(loadedPack))}
          onGoToCreate={() => handleEditSavedPack(gamePack, activeSavedId ?? undefined)}
          onGoToTutorial={() => setActivePanel('demo')}
          onBackToMenu={() => setActivePanel('saved')}
          soundEnabled={soundEnabled}
          onToggleSound={toggleSound}
          initialPresenterMode={initialView}
          initialRoomCode={initialRoom}
          launchTarget={playLaunchTarget}
        />
      )}

      {/* Floating bottom dock: four destinations, hidden on the wizard, the
          stage, and the fullscreen demo. */}
      {showShellChrome && (
        <nav
          aria-label="Primary Navigation"
          className="fixed bottom-[max(0.875rem,env(safe-area-inset-bottom))] left-1/2 z-40 w-[min(calc(100%-1.5rem),430px)] -translate-x-1/2 rounded-[28px] border border-slate-200/90 bg-white/95 p-1.5 shadow-[0_14px_38px_rgba(15,23,42,0.14)] backdrop-blur-xl dark:border-white/12 dark:bg-slate-900/95 dark:shadow-[0_18px_48px_rgba(0,0,0,0.75)]"
        >
          <div className="grid grid-cols-4 gap-1">
            <button
              type="button"
              onClick={() => setActivePanel('saved')}
              aria-label="Saved Games"
              aria-current={activePanel === 'saved' ? 'page' : undefined}
              className={dockItemClass(activePanel === 'saved')}
            >
              <Layers className="h-[18px] w-[18px]" strokeWidth={2} absoluteStrokeWidth />
              <span className="sm:hidden">Saved</span>
              <span className="hidden sm:inline">Saved Games</span>
            </button>

            <button
              type="button"
              onClick={() => setActivePanel('demo')}
              aria-current={activePanel === 'demo' ? 'page' : undefined}
              className={dockItemClass(activePanel === 'demo')}
            >
              <Gamepad2 className="h-[18px] w-[18px]" strokeWidth={2} absoluteStrokeWidth />
              <span>Demo</span>
            </button>

            <button
              type="button"
              onClick={() => setActivePanel('settings')}
              aria-current={activePanel === 'settings' ? 'page' : undefined}
              className={dockItemClass(activePanel === 'settings')}
            >
              <SlidersHorizontal
                className="h-[18px] w-[18px]"
                strokeWidth={2}
                absoluteStrokeWidth
              />
              <span>Settings</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPlayLaunchTarget(undefined);
                setActivePanel('play');
              }}
              className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-[22px] bg-gradient-to-b from-amber-300 to-amber-400 px-1 font-display text-[11px] font-bold leading-tight text-slate-950 shadow-[0_10px_26px_rgba(245,158,11,0.32)] hover:from-amber-200 hover:to-amber-300 ${SHELL_INTERACTIVE}`}
            >
              <Play
                className="h-[18px] w-[18px] translate-x-[1px] fill-current"
                strokeWidth={2}
                absoluteStrokeWidth
              />
              <span>Play</span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

export default App;
