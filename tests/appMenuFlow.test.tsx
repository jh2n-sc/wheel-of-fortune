import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { SAMPLE_PACKS } from '../src/data/presets';
import {
  SAVED_PACKS_STORAGE_KEY,
  savePackToLibrary,
} from '../src/utils/savedPacksStorage';

// Mock heavy Phaser stages and WebAudio so App navigation runs cleanly in jsdom
vi.mock('../src/components/PhaserStage', () => ({
  PhaserStage: React.forwardRef(function MockPhaserStage(
    props: { hideHostMenuButton?: boolean },
    ref: React.Ref<unknown>
  ) {
    React.useImperativeHandle(ref, () => ({
      triggerSpin: vi.fn(),
      swingToLetters: vi.fn(),
      swingToWheel: vi.fn(),
      getStageViewMode: vi.fn(() => 'WHEEL_ACTIVE'),
      showCallout: vi.fn(),
      celebrateMascot: vi.fn(),
      sympathizeMascot: vi.fn(),
      launchVictoryConfetti: vi.fn(),
      setDraggingJson: vi.fn(),
      showToast: vi.fn(),
      triggerSympathizeAndDeduct: vi.fn(),
      showScoreBurst: vi.fn(),
      triggerLetterReveal: vi.fn(),
      triggerLetterMiss: vi.fn(),
      triggerScoreBurst: vi.fn(),
    }));
    return (
      <div
        data-testid="mock-phaser-stage"
        data-hide-menu={String(Boolean(props.hideHostMenuButton))}
      />
    );
  }),
}));

vi.mock('../src/components/HostConsoleStage', () => ({
  HostConsoleStage: React.forwardRef(function MockHostConsoleStage(
    _props: unknown,
    ref: React.Ref<unknown>
  ) {
    React.useImperativeHandle(ref, () => ({}));
    return <div data-testid="mock-host-console-stage" />;
  }),
}));

vi.mock('../src/utils/sound', () => ({
  soundEngine: {
    setEnabled: vi.fn(),
    isEnabled: vi.fn(() => true),
    getContext: vi.fn(),
    playWheelTick: vi.fn(),
    playPegTick: vi.fn(),
    playSwingWhoosh: vi.fn(),
    playLetterCorrect: vi.fn(),
    playLetterHit: vi.fn(),
    playWrongGuess: vi.fn(),
    playBonusSparkle: vi.fn(),
    playOopsOrBankrupt: vi.fn(),
    playRoundSolved: vi.fn(),
    playAnswerRevealed: vi.fn(),
  },
}));

import { App } from '../src/App';

/**
 * v2.0 app-settings storage key (HANDOFF.md §1.2). The storage module
 * (`src/utils/appSettingsStorage.ts`) lands in Wave 1, so the contract key is
 * asserted literally here to keep these tests runnable before it exists.
 */
const APP_SETTINGS_STORAGE_KEY = 'classroom_wof_app_settings_v1';

type TestAndroidWindow = Window & {
  __ANDROID_PRESENTER_BRIDGE__?: {
    postMessage?: (jsonPayload: string) => void;
    isExternalDisplayConnected?: () => boolean;
  };
  __onAndroidPresenterMessage?: (rawJson: string) => void;
  __onAndroidDisplayChanged?: (connected: boolean) => void;
};

/** Clicks a Settings choice whether it is implemented as a button or a radio. */
function clickChoice(name: RegExp) {
  const target =
    screen.queryByRole('button', { name }) ?? screen.queryByRole('radio', { name });
  if (!target) {
    throw new Error(`No button or radio option matching ${name} was found.`);
  }
  fireEvent.click(target);
}

/** Returns the "+ Create Game" call-to-action buttons on the Saved Games hub. */
function getCreateGameButtons() {
  const buttons = screen.queryAllByRole('button', { name: /create (new )?game/i });
  expect(buttons.length).toBeGreaterThan(0);
  return buttons;
}

/** Steps the Create Game Wizard forward one step via the footer Next button. */
function clickWizardNext() {
  fireEvent.click(screen.getByRole('button', { name: /next/i }));
}

describe('Suite I: Unified Saved Games Navigation, Theming & Wizard Save Flow (v2.0 contracts)', () => {
  const win = window as TestAndroidWindow;
  let createObjectURLSpy: { mockRestore: () => void } | undefined;

  beforeEach(() => {
    localStorage.clear();
    delete win.__ANDROID_PRESENTER_BRIDGE__;
    delete win.__onAndroidPresenterMessage;
    delete win.__onAndroidDisplayChanged;
    window.history.replaceState(null, '', '/');
    document.documentElement.classList.remove('dark');
  });

  afterEach(() => {
    createObjectURLSpy?.mockRestore();
    createObjectURLSpy = undefined;
    delete win.__ANDROID_PRESENTER_BRIDGE__;
    delete win.__onAndroidPresenterMessage;
    delete win.__onAndroidDisplayChanged;
    window.history.replaceState(null, '', '/');
    document.documentElement.classList.remove('dark');
  });

  it('TC-NAV-01 & TC-NAV-02: launching App at / lands directly on the Saved Games hub (Light Mode default) with a 4-destination floating bottom dock', () => {
    render(<App />);

    // Lands on the Saved Games hub — not the Play stage, not the Create Wizard, not a Main Menu.
    expect(screen.queryByTestId('mock-phaser-stage')).not.toBeInTheDocument();
    expect(document.querySelector('#pack-title')).toBeNull();
    expect(screen.queryByText(/classroom tv game show/i)).not.toBeInTheDocument();
    expect(screen.queryAllByRole('heading', { name: /saved games/i }).length).toBeGreaterThan(0);
    getCreateGameButtons();

    // Light Mode is the default theme (no .dark class on <html>).
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    // App logo is visible in the top brand strip.
    expect(screen.queryAllByRole('img', { name: /wheel of fortune/i }).length).toBeGreaterThan(0);

    // Floating bottom dock: fixed to the bottom with exactly 4 destinations.
    const bottomNav = screen.getByRole('navigation', { name: /primary navigation/i });
    expect(bottomNav.className).toContain('fixed');
    expect(bottomNav.className).toContain('bottom-');
    expect(within(bottomNav).getByRole('button', { name: /saved games/i })).toBeInTheDocument();
    expect(within(bottomNav).getByRole('button', { name: /^demo$/i })).toBeInTheDocument();
    expect(within(bottomNav).getByRole('button', { name: /^settings$/i })).toBeInTheDocument();
    expect(within(bottomNav).getByRole('button', { name: /^play$/i })).toBeInTheDocument();
    expect(within(bottomNav).queryAllByRole('button')).toHaveLength(4);

    // Neither a separate Create tab nor a Menu tab exists inside the bottom navbar.
    expect(
      within(bottomNav).queryByRole('button', { name: /^create$/i })
    ).not.toBeInTheDocument();
    expect(within(bottomNav).queryByRole('button', { name: /^menu$/i })).not.toBeInTheDocument();
  });

  it('TC-NAV-03 & TC-SAVE-01: + Create Game opens the 4-step wizard with the dock hidden, and Save Game persists in-app with no .json download', () => {
    createObjectURLSpy = vi.spyOn(URL, 'createObjectURL');
    const { container } = render(<App />);

    // TC-NAV-03: + Create Game inside Saved Games opens the wizard and hides the floating dock.
    fireEvent.click(getCreateGameButtons()[0]);
    expect(
      screen.queryByRole('navigation', { name: /primary navigation/i })
    ).not.toBeInTheDocument();

    // Step 1 (Show & Theme): edit the TV Marquee Title.
    const titleInput = container.querySelector<HTMLInputElement>('#pack-title');
    expect(titleInput).not.toBeNull();
    fireEvent.change(titleInput!, { target: { value: 'My Wizard Classroom Show' } });

    // Step through Next: Step 1 -> 2 -> 3 -> 4.
    clickWizardNext();
    clickWizardNext();
    clickWizardNext();

    // Step 4 (Wheel Builder): Save Game performs the automatic in-app save.
    fireEvent.click(screen.getByRole('button', { name: /save game/i }));

    // TC-SAVE-01: no .json file download is triggered during creation.
    expect(createObjectURLSpy).not.toHaveBeenCalled();

    // The pack persisted into the in-app library (localStorage).
    const stored = JSON.parse(localStorage.getItem(SAVED_PACKS_STORAGE_KEY) || '[]');
    expect(stored).toHaveLength(1);
    expect(stored[0].pack.title).toBe('My Wizard Classroom Show');

    // Returns to Saved Games: dock visible again, new title listed, confirmation banner shown.
    expect(screen.getByRole('navigation', { name: /primary navigation/i })).toBeInTheDocument();
    expect(screen.queryAllByRole('heading', { name: /saved games/i }).length).toBeGreaterThan(0);
    const titleElements = screen.queryAllByText(/My Wizard Classroom Show/i);
    expect(titleElements.length).toBeGreaterThan(0);
    expect(titleElements.some((el) => !el.closest('[role="status"]'))).toBe(true);
    const statuses = screen.queryAllByRole('status');
    expect(statuses.length).toBeGreaterThan(0);
    expect(statuses.some((el) => /saved/i.test(el.textContent ?? ''))).toBe(true);
  });

  it('TC-SAVE-02: Edit on a saved game opens the wizard in edit mode and Save Game updates the entry in place', () => {
    savePackToLibrary({ ...SAMPLE_PACKS[0].pack, title: 'Friday Show' });
    const { container } = render(<App />);

    // The Saved Games hub lists the seeded entry with an Edit action.
    expect(screen.queryAllByText(/Friday Show/i).length).toBeGreaterThan(0);
    const editButtons = screen.queryAllByRole('button', { name: /^edit\b/i });
    expect(editButtons.length).toBeGreaterThan(0);
    fireEvent.click(editButtons[0]);

    // The wizard opens in edit mode, pre-populated with the saved title; dock hidden.
    expect(
      screen.queryByRole('navigation', { name: /primary navigation/i })
    ).not.toBeInTheDocument();
    const titleInput = container.querySelector<HTMLInputElement>('#pack-title');
    expect(titleInput).not.toBeNull();
    expect(titleInput!.value).toBe('Friday Show');

    // Rename the show and step forward to Step 4.
    fireEvent.change(titleInput!, { target: { value: 'Updated Friday Show' } });
    clickWizardNext();
    clickWizardNext();
    clickWizardNext();
    fireEvent.click(screen.getByRole('button', { name: /save game/i }));

    // The library still holds exactly 1 entry — updated in place, not duplicated.
    const stored = JSON.parse(localStorage.getItem(SAVED_PACKS_STORAGE_KEY) || '[]');
    expect(stored).toHaveLength(1);
    expect(stored[0].pack.title).toBe('Updated Friday Show');
  });

  it('TC-THEME-03 & TC-SET-02: Settings Dark theme persists and restores on remount, and New Game Defaults initialize the wizard', () => {
    const { container, unmount } = render(<App />);

    // Open Settings from the floating bottom dock.
    const bottomNav = screen.getByRole('navigation', { name: /primary navigation/i });
    fireEvent.click(within(bottomNav).getByRole('button', { name: /^settings$/i }));

    // TC-THEME-03: selecting Dark adds .dark to <html> and persists themeMode.
    clickChoice(/^dark$/i);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    let settings = JSON.parse(localStorage.getItem(APP_SETTINGS_STORAGE_KEY) || '{}');
    expect(settings.themeMode).toBe('dark');

    // TC-SET-02: change the New Game Defaults (stage theme + vowel cost).
    clickChoice(/space/i);
    fireEvent.change(screen.getByLabelText(/vowel cost/i), { target: { value: '250' } });
    settings = JSON.parse(localStorage.getItem(APP_SETTINGS_STORAGE_KEY) || '{}');
    expect(settings.defaultStageTheme).toBe('space');
    expect(Number(settings.defaultVowelCost)).toBe(250);

    // Navigate to Saved Games and open a fresh Create Game wizard.
    fireEvent.click(
      within(screen.getByRole('navigation', { name: /primary navigation/i })).getByRole(
        'button',
        { name: /saved games/i }
      )
    );
    fireEvent.click(getCreateGameButtons()[0]);
    expect(
      screen.queryByRole('navigation', { name: /primary navigation/i })
    ).not.toBeInTheDocument();

    // The wizard initializes from the new defaults: Step 2 vowel cost is 250.
    clickWizardNext();
    const wizardVowelCost = container.querySelector<HTMLInputElement>('#vowel-cost');
    expect(wizardVowelCost).not.toBeNull();
    expect(Number(wizardVowelCost!.value)).toBe(250);

    // ...and completing the wizard persists the Space theme default end to end.
    clickWizardNext();
    clickWizardNext();
    fireEvent.click(screen.getByRole('button', { name: /save game/i }));
    const stored = JSON.parse(localStorage.getItem(SAVED_PACKS_STORAGE_KEY) || '[]');
    expect(stored).toHaveLength(1);
    expect(stored[0].pack.theme).toBe('space');
    expect(Number(stored[0].pack.vowelCost)).toBe(250);

    // TC-THEME-03: remounting restores .dark automatically from storage.
    unmount();
    document.documentElement.classList.remove('dark');
    render(<App />);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('TC-NAV-04: direct /?view=tv bypasses Saved Games and renders the pure TV stage with no floating bottom dock', () => {
    window.history.replaceState(null, '', '/?view=tv');
    render(<App />);

    expect(screen.getByTestId('mock-phaser-stage')).toHaveAttribute('data-hide-menu', 'true');
    expect(
      screen.queryByRole('navigation', { name: /primary navigation/i })
    ).not.toBeInTheDocument();
    expect(screen.queryAllByRole('heading', { name: /saved games/i })).toHaveLength(0);
  });

  it('TC-SAVE-05: Launch Deck display parity — single-screen offers only Play Here; an external display adds Other Display Detected — Play Game (Teacher Remote)', () => {
    // No external display: only "Play Here" is offered on the Launch Deck.
    const first = render(<App />);
    expect(screen.getByRole('button', { name: /play here/i })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /other display detected.*play game/i })
    ).not.toBeInTheDocument();
    first.unmount();

    // External display connected: both launch options appear.
    win.__ANDROID_PRESENTER_BRIDGE__ = {
      postMessage: vi.fn(),
      isExternalDisplayConnected: () => true,
    };
    const second = render(<App />);
    const externalButton = screen.getByRole('button', {
      name: /other display detected.*play game/i,
    });
    expect(screen.getByRole('button', { name: /play here/i })).toBeInTheDocument();

    // "Other Display Detected — Play Game" launches the Teacher Remote.
    fireEvent.click(externalButton);
    expect(screen.queryAllByText(/teacher remote/i).length).toBeGreaterThan(0);
    second.unmount();

    // "Play Here" still launches the single-screen stage when a display is connected.
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /play here/i }));
    expect(screen.getByTestId('mock-phaser-stage')).toBeInTheDocument();
    expect(screen.queryAllByText(/teacher remote/i)).toHaveLength(0);
  });

  it('TC-DEMO-APP: Demo tab mounts the Fullscreen TV Demo (live stage + How to Play briefing) with the dock hidden, and Exit Demo returns to Saved Games', () => {
    render(<App />);

    const bottomNav = screen.getByRole('navigation', { name: /primary navigation/i });
    fireEvent.click(within(bottomNav).getByRole('button', { name: /^demo$/i }));

    // Fullscreen TV Demo: live Phaser stage plus the student-facing How to Play briefing.
    expect(screen.getByTestId('mock-phaser-stage')).toBeInTheDocument();
    expect(screen.queryAllByText(/how to play/i).length).toBeGreaterThan(0);

    // The floating bottom dock is hidden while the fullscreen demo is open.
    expect(
      screen.queryByRole('navigation', { name: /primary navigation/i })
    ).not.toBeInTheDocument();

    // Exit Demo returns cleanly to the Saved Games hub with the dock restored.
    const exitButtons = screen.queryAllByRole('button', { name: /exit demo/i });
    expect(exitButtons.length).toBeGreaterThan(0);
    fireEvent.click(exitButtons[0]);
    expect(screen.queryAllByRole('heading', { name: /saved games/i }).length).toBeGreaterThan(0);
    expect(screen.getByRole('navigation', { name: /primary navigation/i })).toBeInTheDocument();
    expect(screen.queryByTestId('mock-phaser-stage')).not.toBeInTheDocument();
  });
});
