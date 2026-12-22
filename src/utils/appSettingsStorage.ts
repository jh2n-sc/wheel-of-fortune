import type { AgePreset, StageThemeId } from '../types/gamePack';

export const APP_SETTINGS_STORAGE_KEY = 'classroom_wof_app_settings_v1';

export type AppThemeMode = 'light' | 'dark' | 'system';

export interface AppSettings {
  themeMode: AppThemeMode;
  soundEnabled: boolean;
  reducedMotion: boolean;
  demoFullscreenByDefault: boolean;
  defaultAgeLevel: AgePreset;
  defaultStageTheme: StageThemeId;
  defaultFreeVowels: boolean;
  defaultVowelCost: number;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  themeMode: 'light',
  soundEnabled: true,
  reducedMotion: false,
  demoFullscreenByDefault: true,
  defaultAgeLevel: 'early-elementary',
  defaultStageTheme: 'carnival',
  defaultFreeVowels: false,
  defaultVowelCost: 150,
};

const VALID_THEME_MODES = new Set<AppThemeMode>(['light', 'dark', 'system']);
const VALID_AGE_LEVELS = new Set<AgePreset>(['preschool', 'early-elementary', 'elementary']);
const VALID_STAGE_THEMES = new Set<StageThemeId>(['carnival', 'jungle', 'ocean', 'space']);

const VOWEL_COST_MIN = 50;
const VOWEL_COST_MAX = 500;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function readVowelCost(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(VOWEL_COST_MAX, Math.max(VOWEL_COST_MIN, Math.round(value)));
}

/**
 * Validates every field of a stored/patch object against the schema, falling
 * back per-field to the supplied settings (or the defaults).
 */
function sanitizeSettings(candidate: unknown, fallback: AppSettings): AppSettings {
  const source = isRecord(candidate) ? candidate : {};

  return {
    themeMode: VALID_THEME_MODES.has(source.themeMode as AppThemeMode)
      ? (source.themeMode as AppThemeMode)
      : fallback.themeMode,
    soundEnabled: readBoolean(source.soundEnabled, fallback.soundEnabled),
    reducedMotion: readBoolean(source.reducedMotion, fallback.reducedMotion),
    demoFullscreenByDefault: readBoolean(
      source.demoFullscreenByDefault,
      fallback.demoFullscreenByDefault
    ),
    defaultAgeLevel: VALID_AGE_LEVELS.has(source.defaultAgeLevel as AgePreset)
      ? (source.defaultAgeLevel as AgePreset)
      : fallback.defaultAgeLevel,
    defaultStageTheme: VALID_STAGE_THEMES.has(source.defaultStageTheme as StageThemeId)
      ? (source.defaultStageTheme as StageThemeId)
      : fallback.defaultStageTheme,
    defaultFreeVowels: readBoolean(source.defaultFreeVowels, fallback.defaultFreeVowels),
    defaultVowelCost: readVowelCost(source.defaultVowelCost, fallback.defaultVowelCost),
  };
}

function persistSettings(settings: AppSettings) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(APP_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Private mode, disabled storage and quota errors leave the session usable.
  }
}

function cloneDefaults(): AppSettings {
  return { ...DEFAULT_APP_SETTINGS };
}

export function loadAppSettings(): AppSettings {
  try {
    if (typeof localStorage === 'undefined') return cloneDefaults();

    const raw = localStorage.getItem(APP_SETTINGS_STORAGE_KEY);
    if (!raw) return cloneDefaults();

    return sanitizeSettings(JSON.parse(raw) as unknown, DEFAULT_APP_SETTINGS);
  } catch {
    // Corrupt JSON or unreadable storage behaves like first launch.
    return cloneDefaults();
  }
}

export function saveAppSettings(patch: Partial<AppSettings>): AppSettings {
  const current = loadAppSettings();
  const merged = sanitizeSettings({ ...current, ...(isRecord(patch) ? patch : {}) }, current);
  persistSettings(merged);
  return merged;
}

export function resetAppSettings(): AppSettings {
  const defaults = cloneDefaults();
  persistSettings(defaults);
  return defaults;
}

export function resolveEffectiveTheme(mode: AppThemeMode): 'light' | 'dark' {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';

  try {
    const prefersDark = window?.matchMedia?.('(prefers-color-scheme: dark)')?.matches;
    return prefersDark ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}
