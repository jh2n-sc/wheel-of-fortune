import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SettingsPanel } from '../src/components/SettingsPanel';
import { DEFAULT_APP_SETTINGS } from '../src/utils/appSettingsStorage';
import type { AppSettings } from '../src/utils/appSettingsStorage';

/**
 * Contract-first tests for src/components/SettingsPanel.tsx (Wave 1).
 * The component does not exist yet, so this suite is expected to fail (Red)
 * until the production component is implemented to satisfy these contracts.
 */

const ROOT_DIR = path.resolve(__dirname, '..');
const PACKAGE_VERSION = (
  JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8')) as {
    version: string;
  }
).version;

interface RenderOptions {
  settings?: Partial<AppSettings>;
  externalDisplayConnected?: boolean;
  savedPackCount?: number;
}

function renderPanel(options: RenderOptions = {}) {
  const onUpdateSettings = vi.fn();
  const onResetSettings = vi.fn();
  const onExportAllSavedPacks = vi.fn();

  const utils = render(
    <SettingsPanel
      settings={{ ...DEFAULT_APP_SETTINGS, ...options.settings }}
      externalDisplayConnected={options.externalDisplayConnected ?? false}
      savedPackCount={options.savedPackCount ?? 3}
      onUpdateSettings={onUpdateSettings}
      onResetSettings={onResetSettings}
      onExportAllSavedPacks={onExportAllSavedPacks}
    />
  );

  return {
    ...utils,
    onUpdateSettings,
    onResetSettings,
    onExportAllSavedPacks,
  };
}

describe('Suite W0-A2: Settings Panel (SettingsPanel)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('uses Light Mode default surfaces (bg-white / bg-slate-50) paired with dark: classes and safe-area bottom spacing', () => {
    const { container } = renderPanel();

    // Safe-area bottom spacing for the floating dock / mobile ergonomics.
    expect(container.innerHTML).toContain('env(safe-area-inset-bottom)');

    const html = container.innerHTML;

    // Light-first surfaces must be present as the default (non-prefixed) classes.
    expect(html).toMatch(/\bbg-white\b/);
    expect(html).toMatch(/\bbg-slate-50\b/);

    // Every light surface must have a dark: paired variant somewhere in the tree.
    expect(html).toMatch(/\bdark:bg-slate-950\b/);
    expect(html).toMatch(/\bdark:bg-slate-900\b/);
  });

  it('theme segmented control has Light, Dark, and System options that call onUpdateSettings with the correct themeMode', () => {
    const { onUpdateSettings } = renderPanel();

    const lightBtn = screen.getByRole('button', { name: /^light$/i });
    const darkBtn = screen.getByRole('button', { name: /^dark$/i });
    const systemBtn = screen.getByRole('button', { name: /^system$/i });

    expect(lightBtn).toBeInTheDocument();
    expect(darkBtn).toBeInTheDocument();
    expect(systemBtn).toBeInTheDocument();

    fireEvent.click(darkBtn);
    expect(onUpdateSettings).toHaveBeenCalledWith({ themeMode: 'dark' });

    fireEvent.click(systemBtn);
    expect(onUpdateSettings).toHaveBeenCalledWith({ themeMode: 'system' });

    fireEvent.click(lightBtn);
    expect(onUpdateSettings).toHaveBeenCalledWith({ themeMode: 'light' });
  });

  it('Reduce Stage Animations toggle calls onUpdateSettings({ reducedMotion: true })', () => {
    const { onUpdateSettings } = renderPanel({
      settings: { reducedMotion: false },
    });

    const toggle = screen.getByRole('switch', {
      name: /reduce stage animations|reduced motion/i,
    });
    expect(toggle).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(onUpdateSettings).toHaveBeenCalledWith({ reducedMotion: true });
  });

  it('Sound Effects toggle calls onUpdateSettings({ soundEnabled: false }) when currently enabled', () => {
    const { onUpdateSettings } = renderPanel({
      settings: { soundEnabled: true },
    });

    const toggle = screen.getByRole('switch', { name: /sound effects|sound/i });
    expect(toggle).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(onUpdateSettings).toHaveBeenCalledWith({ soundEnabled: false });
  });

  it('Classroom Defaults controls update defaultAgeLevel, defaultStageTheme, defaultFreeVowels, and defaultVowelCost', () => {
    const { onUpdateSettings } = renderPanel();

    // Default Age Level selector
    const ageLevelSelect = screen.getByLabelText(/default age level|age level/i);
    fireEvent.change(ageLevelSelect, { target: { value: 'preschool' } });
    expect(onUpdateSettings).toHaveBeenCalledWith({ defaultAgeLevel: 'preschool' });

    // Default Stage Theme selector
    const stageThemeSelect = screen.getByLabelText(
      /default stage theme|stage theme/i
    );
    fireEvent.change(stageThemeSelect, { target: { value: 'ocean' } });
    expect(onUpdateSettings).toHaveBeenCalledWith({ defaultStageTheme: 'ocean' });

    // Default Free Vowels toggle
    const freeVowelsToggle = screen.getByRole('switch', {
      name: /free vowels|paid vowels/i,
    });
    fireEvent.click(freeVowelsToggle);
    expect(onUpdateSettings).toHaveBeenCalledWith({ defaultFreeVowels: true });

    // Default Vowel Cost numeric input
    const vowelCostInput = screen.getByLabelText(/vowel cost/i);
    fireEvent.change(vowelCostInput, { target: { value: '200' } });
    expect(onUpdateSettings).toHaveBeenCalledWith({ defaultVowelCost: 200 });
  });

  it('Demo & External Display section has fullscreen toggle and shows correct display status', () => {
    // When no external display is connected
    const { onUpdateSettings, unmount } = renderPanel({
      settings: { demoFullscreenByDefault: true },
      externalDisplayConnected: false,
    });

    const fullscreenToggle = screen.getByRole('switch', {
      name: /open demo in fullscreen|fullscreen tv mode/i,
    });
    fireEvent.click(fullscreenToggle);
    expect(onUpdateSettings).toHaveBeenCalledWith({ demoFullscreenByDefault: false });

    expect(screen.getByText(/single-screen mode/i)).toBeInTheDocument();
    expect(
      screen.queryByText(/external tv display connected/i)
    ).not.toBeInTheDocument();

    unmount();

    // When an external display IS connected
    renderPanel({ externalDisplayConnected: true });
    expect(screen.getByText(/external tv display connected/i)).toBeInTheDocument();
    expect(screen.queryByText(/single-screen mode/i)).not.toBeInTheDocument();
  });

  it('Library section: Export All Saved Games calls onExportAllSavedPacks', () => {
    const { onExportAllSavedPacks } = renderPanel({ savedPackCount: 5 });

    const exportBtn = screen.getByRole('button', {
      name: /export all saved games|export all/i,
    });
    expect(exportBtn).toBeInTheDocument();

    fireEvent.click(exportBtn);
    expect(onExportAllSavedPacks).toHaveBeenCalledTimes(1);
  });

  it('Library section: Reset App Preferences uses two-tap inline confirmation and NEVER calls window.confirm', () => {
    const confirmSpy = vi
      .spyOn(window, 'confirm')
      .mockImplementation(() => true);
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});

    const { onResetSettings } = renderPanel();

    // First tap: reveals the inline confirm button, does NOT reset.
    const resetBtn = screen.getByRole('button', {
      name: /reset app preferences/i,
    });
    fireEvent.click(resetBtn);

    expect(onResetSettings).not.toHaveBeenCalled();
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();

    // The inline confirm button must now be visible.
    const confirmBtn = screen.getByRole('button', {
      name: /confirm reset|tap again to confirm|yes, reset/i,
    });
    expect(confirmBtn).toBeInTheDocument();

    // Second tap: actually resets.
    fireEvent.click(confirmBtn);
    expect(onResetSettings).toHaveBeenCalledTimes(1);
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();

    confirmSpy.mockRestore();
    alertSpy.mockRestore();
  });

  it('About & Application Information section renders logo, name, version, bundle ID, platform, and offline notice', () => {
    renderPanel();

    // App logo image with accessible alt text
    const logoImg = screen.getByAltText(/wheel of fortune/i);
    expect(logoImg).toBeInTheDocument();
    expect(logoImg.tagName).toBe('IMG');

    // App name and subtitle
    expect(screen.getByText(/wheel of fortune/i)).toBeInTheDocument();
    expect(screen.getByText(/classroom edition/i)).toBeInTheDocument();

    // Version string matching package.json (e.g. "v1.0.0" or "1.0.0")
    const versionEl = screen.getByText(
      new RegExp(`v?${PACKAGE_VERSION.replace(/\./g, '\\.')}`)
    );
    expect(versionEl).toBeInTheDocument();

    // Bundle ID
    expect(
      screen.getByText(/com\.classroom\.wheeloffortune/i)
    ).toBeInTheDocument();

    // Platform text
    expect(screen.getByText(/web app|android app/i)).toBeInTheDocument();

    // Offline / local storage notice
    expect(screen.getByText(/saved locally|offline/i)).toBeInTheDocument();
  });
});
