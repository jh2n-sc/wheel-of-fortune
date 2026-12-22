import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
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

describe('Suite I: Create-Default Studio & Floating Bottom Navbar Navigation Flow', () => {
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

  it('I1: launching App normally opens directly into Create Game Studio (not Menu or Play stage) with floating bottom navbar', () => {
    render(<App />);

    expect(screen.queryByTestId('mock-phaser-stage')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: /wheel of fortune/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/tv marquee title/i)).toBeInTheDocument();

    const bottomNav = screen.getByRole('navigation', { name: /primary navigation/i });
    expect(bottomNav.className).toContain('fixed');
    expect(bottomNav.className).toContain('bottom-');
    expect(within(bottomNav).getByRole('button', { name: /^create$/i })).toBeInTheDocument();
    expect(within(bottomNav).getByRole('button', { name: /saved/i })).toBeInTheDocument();
    expect(within(bottomNav).getByRole('button', { name: /^demo$/i })).toBeInTheDocument();
    expect(within(bottomNav).getByRole('button', { name: /^play$/i })).toBeInTheDocument();
    expect(within(bottomNav).queryByRole('button', { name: /^menu$/i })).not.toBeInTheDocument();
  });

  it('I2 & I6: Create Game -> Save to App -> Saved tab in floating bottom navbar persists pack', () => {
    render(<App />);

    // App lands directly in Create Game with app logo visible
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

    // Switch to Saved via the floating bottom navbar
    const bottomNav = screen.getByRole('navigation', { name: /primary navigation/i });
    fireEvent.click(within(bottomNav).getByRole('button', { name: /saved/i }));

    expect(screen.getByText('My Saved Classroom Show')).toBeInTheDocument();
  });

  it('I3: from Saved Settings with NO external display, clicking "Play Here" launches single-screen Phaser stage', () => {
    render(<App />);

    const bottomNav = screen.getByRole('navigation', { name: /primary navigation/i });
    fireEvent.click(within(bottomNav).getByRole('button', { name: /saved/i }));

    expect(
      screen.queryByRole('button', { name: /other display detected.*play game/i })
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /play here/i }));
    expect(screen.getByTestId('mock-phaser-stage')).toBeInTheDocument();
    expect(screen.queryByText('Teacher Remote')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('navigation', { name: /primary navigation/i })
    ).not.toBeInTheDocument();
  });

  it('I4: from Saved Settings WITH external display detected, "Other Display Detected — Play Game" launches Teacher Remote while "Play Here" launches single-screen stage', () => {
    win.__ANDROID_PRESENTER_BRIDGE__ = {
      postMessage: vi.fn(),
      isExternalDisplayConnected: () => true,
    };

    const { unmount } = render(<App />);

    const bottomNav1 = screen.getByRole('navigation', { name: /primary navigation/i });
    fireEvent.click(within(bottomNav1).getByRole('button', { name: /saved/i }));
    const externalBtn = screen.getByRole('button', {
      name: /other display detected.*play game/i,
    });
    fireEvent.click(externalBtn);

    // Dual-screen phone controller (Teacher Remote)
    expect(screen.getByText('Teacher Remote')).toBeInTheDocument();
    unmount();

    // Now test choosing "Play Here" even when external display is present
    render(<App />);
    const bottomNav2 = screen.getByRole('navigation', { name: /primary navigation/i });
    fireEvent.click(within(bottomNav2).getByRole('button', { name: /saved/i }));
    fireEvent.click(screen.getByRole('button', { name: /play here/i }));
    expect(screen.getByTestId('mock-phaser-stage')).toBeInTheDocument();
    expect(screen.queryByText('Teacher Remote')).not.toBeInTheDocument();
  });

  it('I5: direct ?view=tv URL bypasses Create Game and renders pure Phaser TV stage without floating navbar', () => {
    window.history.replaceState(null, '', '/?view=tv');
    render(<App />);

    expect(screen.getByTestId('mock-phaser-stage')).toHaveAttribute('data-hide-menu', 'true');
    expect(
      screen.queryByRole('navigation', { name: /primary navigation/i })
    ).not.toBeInTheDocument();
  });

  it('I6: Demo tab launches directly into the playable interactive game tutorial with Click Here hints and toggleable coach overlay', () => {
    render(<App />);

    const bottomNav = screen.getByRole('navigation', { name: /primary navigation/i });
    fireEvent.click(within(bottomNav).getByRole('button', { name: /^demo$/i }));

    // Immediately mounts the playable game stage with live Click Here hint
    expect(screen.getByTestId('mock-phaser-stage')).toBeInTheDocument();
    expect(screen.getByText(/CLICK HERE TO SPIN!/i)).toBeInTheDocument();

    // Toggling Hints Off hides the stage pointer hint cleanly
    fireEvent.click(screen.getByRole('button', { name: /hints on/i }));
    expect(screen.queryByText(/CLICK HERE TO SPIN!/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /hints off/i })).toBeInTheDocument();
  });
});
