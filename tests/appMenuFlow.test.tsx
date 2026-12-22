import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SAVED_PACKS_STORAGE_KEY } from '../src/utils/savedPacksStorage';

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
      showCallout: vi.fn(),
      triggerLetterReveal: vi.fn(),
      triggerLetterMiss: vi.fn(),
      triggerSympathizeAndDeduct: vi.fn(),
      triggerScoreBurst: vi.fn(),
      celebrateMascot: vi.fn(),
      sympathizeMascot: vi.fn(),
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
    playWheelTick: vi.fn(),
    playLetterCorrect: vi.fn(),
    playWrongGuess: vi.fn(),
    playBonusSparkle: vi.fn(),
    playOopsOrBankrupt: vi.fn(),
    playRoundSolved: vi.fn(),
    playAnswerRevealed: vi.fn(),
  },
}));

import { App } from '../src/App';

type TestAndroidWindow = Window & {
  __ANDROID_PRESENTER_BRIDGE__?: {
    postMessage?: (jsonPayload: string) => void;
    isExternalDisplayConnected?: () => boolean;
  };
  __onAndroidPresenterMessage?: (rawJson: string) => void;
  __onAndroidDisplayChanged?: (connected: boolean) => void;
};

describe('Suite I: Full App Menu & Display-Aware Navigation Flow', () => {
  const win = window as TestAndroidWindow;

  beforeEach(() => {
    localStorage.clear();
    delete win.__ANDROID_PRESENTER_BRIDGE__;
    delete win.__onAndroidPresenterMessage;
    delete win.__onAndroidDisplayChanged;
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    delete win.__ANDROID_PRESENTER_BRIDGE__;
    delete win.__onAndroidPresenterMessage;
    delete win.__onAndroidDisplayChanged;
    window.history.replaceState(null, '', '/');
  });

  it('I1: launching App normally opens the Main Menu (not Play mode) with app logo, Demo, Create Game, and Load Settings', () => {
    render(<App />);

    expect(screen.queryByTestId('mock-phaser-stage')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: /wheel of fortune/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /demo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create game/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /load settings/i })).toBeInTheDocument();
  });

  it('I2 & I6: Create Game -> Save to App -> Load Settings persists pack, and top navbar shows app logo + Menu button', () => {
    render(<App />);

    // Open Create Game from Main Menu
    fireEvent.click(screen.getByRole('button', { name: /create game/i }));

    // Top navigation bar displays app logo image
    expect(screen.getByRole('img', { name: /wheel of fortune/i })).toBeInTheDocument();

    // Edit title and Save to App
    const titleInput = screen.getByLabelText(/tv marquee title/i);
    fireEvent.change(titleInput, { target: { value: 'My Saved Classroom Show' } });
    fireEvent.click(screen.getByRole('button', { name: /save to app/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/saved/i);

    // Persisted in localStorage library
    const stored = JSON.parse(localStorage.getItem(SAVED_PACKS_STORAGE_KEY) || '[]');
    expect(stored).toHaveLength(1);
    expect(stored[0].pack.title).toBe('My Saved Classroom Show');

    // Return to Main Menu via top nav Menu button, then open Load Settings
    fireEvent.click(screen.getByRole('button', { name: /^menu$/i }));
    fireEvent.click(screen.getByRole('button', { name: /load settings/i }));

    expect(screen.getByText('My Saved Classroom Show')).toBeInTheDocument();
  });

  it('I3: from Load Settings with NO external display, clicking "Play Here" launches single-screen Phaser stage', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /load settings/i }));
    expect(
      screen.queryByRole('button', { name: /other display detected.*play game/i })
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /play here/i }));
    expect(screen.getByTestId('mock-phaser-stage')).toBeInTheDocument();
    expect(screen.queryByText('Teacher Remote')).not.toBeInTheDocument();
  });

  it('I4: from Load Settings WITH external display detected, "Other Display Detected — Play Game" launches Teacher Remote while "Play Here" launches single-screen stage', () => {
    win.__ANDROID_PRESENTER_BRIDGE__ = {
      postMessage: vi.fn(),
      isExternalDisplayConnected: () => true,
    };

    const { unmount } = render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /load settings/i }));
    const externalBtn = screen.getByRole('button', {
      name: /other display detected.*play game/i,
    });
    fireEvent.click(externalBtn);

    // Dual-screen phone controller (Teacher Remote)
    expect(screen.getByText('Teacher Remote')).toBeInTheDocument();
    unmount();

    // Now test choosing "Play Here" even when external display is present
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /load settings/i }));
    fireEvent.click(screen.getByRole('button', { name: /play here/i }));
    expect(screen.getByTestId('mock-phaser-stage')).toBeInTheDocument();
    expect(screen.queryByText('Teacher Remote')).not.toBeInTheDocument();
  });

  it('I5: direct ?view=tv URL bypasses Main Menu and renders pure Phaser TV stage immediately', () => {
    window.history.replaceState(null, '', '/?view=tv');
    render(<App />);

    expect(screen.getByTestId('mock-phaser-stage')).toHaveAttribute('data-hide-menu', 'true');
    expect(screen.queryByRole('button', { name: /load settings/i })).not.toBeInTheDocument();
  });
});
