import { beforeEach, describe, expect, it } from 'vitest';
import {
  APP_SETTINGS_STORAGE_KEY,
  DEFAULT_APP_SETTINGS,
  loadAppSettings,
  resetAppSettings,
  resolveEffectiveTheme,
  saveAppSettings,
} from '../src/utils/appSettingsStorage';

/**
 * Contract-first tests for src/utils/appSettingsStorage.ts (Wave 1).
 * The module does not exist yet, so this suite is expected to fail (Red)
 * until the production module is implemented to satisfy these contracts.
 */

function stubPrefersColorScheme(dark: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: /prefers-color-scheme\s*:\s*dark/.test(query) ? dark : false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

describe('Suite W0-A1: App Settings Storage (appSettingsStorage)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('exposes the correct localStorage key', () => {
    expect(APP_SETTINGS_STORAGE_KEY).toBe('classroom_wof_app_settings_v1');
  });

  it('DEFAULT_APP_SETTINGS matches the specified defaults exactly', () => {
    expect(DEFAULT_APP_SETTINGS).toEqual({
      themeMode: 'light',
      soundEnabled: true,
      reducedMotion: false,
      demoFullscreenByDefault: true,
      defaultAgeLevel: 'early-elementary',
      defaultStageTheme: 'carnival',
      defaultFreeVowels: false,
      defaultVowelCost: 150,
    });
  });

  it('loadAppSettings returns the defaults on empty localStorage', () => {
    expect(loadAppSettings()).toEqual(DEFAULT_APP_SETTINGS);
  });

  it('loadAppSettings merges a partial stored object over the defaults', () => {
    localStorage.setItem(
      APP_SETTINGS_STORAGE_KEY,
      JSON.stringify({ themeMode: 'dark', soundEnabled: false })
    );

    const loaded = loadAppSettings();
    expect(loaded.themeMode).toBe('dark');
    expect(loaded.soundEnabled).toBe(false);

    // Untouched fields fall back to the defaults.
    expect(loaded.reducedMotion).toBe(DEFAULT_APP_SETTINGS.reducedMotion);
    expect(loaded.demoFullscreenByDefault).toBe(DEFAULT_APP_SETTINGS.demoFullscreenByDefault);
    expect(loaded.defaultAgeLevel).toBe(DEFAULT_APP_SETTINGS.defaultAgeLevel);
    expect(loaded.defaultStageTheme).toBe(DEFAULT_APP_SETTINGS.defaultStageTheme);
    expect(loaded.defaultFreeVowels).toBe(DEFAULT_APP_SETTINGS.defaultFreeVowels);
    expect(loaded.defaultVowelCost).toBe(DEFAULT_APP_SETTINGS.defaultVowelCost);
  });

  it('loadAppSettings recovers gracefully from corrupt JSON without throwing', () => {
    localStorage.setItem(APP_SETTINGS_STORAGE_KEY, '{corrupt-json!!!');
    expect(() => loadAppSettings()).not.toThrow();
    expect(loadAppSettings()).toEqual(DEFAULT_APP_SETTINGS);
  });

  it('loadAppSettings ignores stored values that are not plain objects', () => {
    localStorage.setItem(APP_SETTINGS_STORAGE_KEY, JSON.stringify('not-an-object'));
    expect(loadAppSettings()).toEqual(DEFAULT_APP_SETTINGS);

    localStorage.setItem(APP_SETTINGS_STORAGE_KEY, JSON.stringify(42));
    expect(loadAppSettings()).toEqual(DEFAULT_APP_SETTINGS);

    localStorage.setItem(APP_SETTINGS_STORAGE_KEY, JSON.stringify(null));
    expect(loadAppSettings()).toEqual(DEFAULT_APP_SETTINGS);
  });

  it('saveAppSettings merges the patch, persists JSON, and returns the updated settings', () => {
    const updated = saveAppSettings({ themeMode: 'dark' });
    expect(updated.themeMode).toBe('dark');
    expect(updated.soundEnabled).toBe(DEFAULT_APP_SETTINGS.soundEnabled);

    const raw = localStorage.getItem(APP_SETTINGS_STORAGE_KEY);
    expect(raw).toBeTruthy();
    const persisted = JSON.parse(raw as string) as Record<string, unknown>;
    expect(persisted.themeMode).toBe('dark');

    // A subsequent load reflects the saved value.
    expect(loadAppSettings().themeMode).toBe('dark');

    // A second patch merges onto the already-saved settings.
    const updatedAgain = saveAppSettings({ soundEnabled: false });
    expect(updatedAgain.themeMode).toBe('dark');
    expect(updatedAgain.soundEnabled).toBe(false);
    expect(loadAppSettings().soundEnabled).toBe(false);
  });

  it('resetAppSettings restores defaults so a subsequent load returns defaults', () => {
    saveAppSettings({ themeMode: 'dark', soundEnabled: false, defaultVowelCost: 300 });
    expect(loadAppSettings().themeMode).toBe('dark');

    resetAppSettings();

    expect(loadAppSettings()).toEqual(DEFAULT_APP_SETTINGS);

    // Reset may either persist the defaults or clear the key; both are valid as
    // long as a subsequent load yields the defaults.
    const raw = localStorage.getItem(APP_SETTINGS_STORAGE_KEY);
    if (raw !== null) {
      expect(JSON.parse(raw)).toEqual(DEFAULT_APP_SETTINGS);
    }
  });

  it('resolveEffectiveTheme maps light and dark straight through', () => {
    expect(resolveEffectiveTheme('light')).toBe('light');
    expect(resolveEffectiveTheme('dark')).toBe('dark');
  });

  it('resolveEffectiveTheme("system") resolves to dark when prefers-color-scheme is dark', () => {
    stubPrefersColorScheme(true);
    expect(resolveEffectiveTheme('system')).toBe('dark');
  });

  it('resolveEffectiveTheme("system") resolves to light when prefers-color-scheme is not dark', () => {
    stubPrefersColorScheme(false);
    expect(resolveEffectiveTheme('system')).toBe('light');
  });
});
