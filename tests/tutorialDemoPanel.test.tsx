import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { GamePack } from '../src/types/gamePack';

// Mock heavy Phaser stages and WebAudio so the demo panel runs cleanly in jsdom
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

import { TutorialDemoPanel as TutorialDemoPanelImpl } from '../src/components/TutorialDemoPanel';

/**
 * v2.0 TutorialDemoPanel props contract (HANDOFF.md §5, Wave 0-C spec).
 * Wave 1/2 rewrites the component to this exact interface; the cast below
 * keeps these contract-first tests runnable against the current (v1) panel.
 */
interface TutorialDemoPanelProps {
  onExitDemo: () => void;
  onGoToPlay?: () => void;
  onGoToCreate?: () => void;
  onPlayDemoOnExternal?: (demoPack: GamePack) => void;
  soundEnabled: boolean;
  demoFullscreenByDefault?: boolean;
  externalDisplayConnected?: boolean;
  onFullscreenStateChange?: (isFullscreenOverlay: boolean) => void;
}

const TutorialDemoPanel = TutorialDemoPanelImpl as unknown as React.FC<TutorialDemoPanelProps>;

// jsdom implements neither requestFullscreen nor exitFullscreen; capture the
// (undefined) originals so tests can stub the Fullscreen API without leaking.
const originalRequestFullscreen = Element.prototype.requestFullscreen;
const originalExitFullscreen = document.exitFullscreen;

afterEach(() => {
  if (originalRequestFullscreen === undefined) {
    delete (Element.prototype as Partial<Element>).requestFullscreen;
  } else {
    Element.prototype.requestFullscreen = originalRequestFullscreen;
  }
  if (originalExitFullscreen === undefined) {
    delete (document as Partial<Document>).exitFullscreen;
  } else {
    document.exitFullscreen = originalExitFullscreen;
  }
});

/** Flushes pending microtasks/macrotasks so async fullscreen handling settles. */
function flushPromises() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('Suite J: Classroom Fullscreen TV Demo — TutorialDemoPanel (v2.0 contracts)', () => {
  it('TC-DEMO-01: renders zero click-here hand-holding text and no hints on/off toggles', () => {
    render(<TutorialDemoPanel onExitDemo={vi.fn()} soundEnabled={true} />);

    expect(screen.queryAllByText(/click here/i)).toHaveLength(0);
    expect(screen.queryAllByText(/click '.*' here/i)).toHaveLength(0);
    expect(screen.queryAllByText(/hints on|hints off/i)).toHaveLength(0);
  });

  it('TC-DEMO-02: fullscreen TV mode by default — root uses full-viewport TV classes and reports onFullscreenStateChange(true)', () => {
    const onFullscreenStateChange = vi.fn();
    const { container } = render(
      <TutorialDemoPanel
        onExitDemo={vi.fn()}
        soundEnabled={true}
        onFullscreenStateChange={onFullscreenStateChange}
      />
    );

    const root = container.firstElementChild as HTMLElement | null;
    expect(root).not.toBeNull();
    expect(root!.className).toContain('fixed');
    expect(root!.className).toContain('inset-0');
    expect(root!.className).toContain('w-screen');
    expect(onFullscreenStateChange).toHaveBeenCalledWith(true);
  });

  it('TC-DEMO-03: student-facing How to Play briefing lists all 4 player rules; Start Demo Round dismisses it and keeps the live stage ready', () => {
    render(<TutorialDemoPanel onExitDemo={vi.fn()} soundEnabled={true} />);

    // Student-facing headline and all four classroom player rules.
    expect(screen.queryAllByText(/how to play/i).length).toBeGreaterThan(0);
    expect(screen.queryAllByText(/spin the wheel/i).length).toBeGreaterThan(0);
    expect(screen.queryAllByText(/call out a consonant/i).length).toBeGreaterThan(0);
    expect(screen.queryAllByText(/buy a vowel/i).length).toBeGreaterThan(0);
    expect(screen.queryAllByText(/solve the puzzle/i).length).toBeGreaterThan(0);

    // The briefing scroll container keeps overscroll contained.
    const briefingScroller = document.querySelector('.overscroll-contain');
    expect(briefingScroller).not.toBeNull();
    expect(briefingScroller!.textContent).toMatch(/how to play/i);

    // The live demo stage is mounted and ready behind the briefing.
    expect(screen.getByTestId('mock-phaser-stage')).toBeInTheDocument();

    // Start Demo Round dismisses the rules overlay and keeps the stage visible.
    fireEvent.click(screen.getByRole('button', { name: /start demo round/i }));
    expect(screen.queryAllByText(/how to play/i)).toHaveLength(0);
    expect(screen.getByTestId('mock-phaser-stage')).toBeInTheDocument();
  });

  it('TC-DEMO-04: Player Rules reopens the briefing, Teacher Controls reveals the control bar, Fullscreen is Fullscreen-API-safe, and Exit Demo calls onExitDemo', async () => {
    const onExitDemo = vi.fn();
    render(<TutorialDemoPanel onExitDemo={onExitDemo} soundEnabled={true} />);

    // Dismiss the launch briefing, then reopen it cleanly via Player Rules.
    fireEvent.click(screen.getByRole('button', { name: /start demo round/i }));
    expect(screen.queryAllByText(/how to play/i)).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /player rules/i }));
    expect(screen.queryAllByText(/how to play/i).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /start demo round/i }));
    expect(screen.queryAllByText(/how to play/i)).toHaveLength(0);

    // Teacher Controls reveals the collapsible teacher control bar.
    fireEvent.click(screen.getByRole('button', { name: /teacher controls/i }));
    expect(screen.queryAllByRole('button', { name: /correctly guessed/i }).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole('button', { name: /wrong/i }).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole('button', { name: /hint/i }).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole('button', { name: /next round/i }).length).toBeGreaterThan(0);
    expect(screen.queryAllByRole('button', { name: /reset/i }).length).toBeGreaterThan(0);

    // Fullscreen API safety: called when available, silent when rejected or missing.
    const requestFullscreenMock = vi.fn().mockResolvedValue(undefined);
    Element.prototype.requestFullscreen =
      requestFullscreenMock as unknown as Element['requestFullscreen'];
    document.exitFullscreen = vi.fn().mockResolvedValue(undefined) as unknown as
      Document['exitFullscreen'];

    const fullscreenButton = () => {
      const buttons = screen.queryAllByRole('button', { name: /fullscreen/i });
      expect(buttons.length).toBeGreaterThan(0);
      return buttons[0];
    };

    // Available: clicking Fullscreen invokes requestFullscreen.
    fireEvent.click(fullscreenButton());
    expect(requestFullscreenMock).toHaveBeenCalled();

    // Rejected: the rejection must be caught by the component, never unhandled.
    requestFullscreenMock.mockRejectedValueOnce(new Error('Fullscreen request denied'));
    fireEvent.click(fullscreenButton());
    await flushPromises();

    // Undefined (unsupported browser/iframe): clicking must not throw.
    Element.prototype.requestFullscreen = undefined as unknown as
      Element['requestFullscreen'];
    expect(() => fireEvent.click(fullscreenButton())).not.toThrow();

    // Exit Demo invokes onExitDemo.
    const exitButtons = screen.queryAllByRole('button', { name: /exit demo/i });
    expect(exitButtons.length).toBeGreaterThan(0);
    fireEvent.click(exitButtons[0]);
    expect(onExitDemo).toHaveBeenCalledTimes(1);
  });

  it('TC-DEMO-05: demoFullscreenByDefault={false} renders embedded Light Mode with a Go Fullscreen TV button that expands into full-viewport TV mode', () => {
    const onFullscreenStateChange = vi.fn();
    const { container } = render(
      <TutorialDemoPanel
        onExitDemo={vi.fn()}
        soundEnabled={true}
        demoFullscreenByDefault={false}
        onFullscreenStateChange={onFullscreenStateChange}
      />
    );

    // Embedded mode: the root is not a full-viewport overlay.
    const embeddedRoot = container.firstElementChild as HTMLElement | null;
    expect(embeddedRoot).not.toBeNull();
    expect(embeddedRoot!.className).not.toContain('fixed');
    expect(embeddedRoot!.className).not.toContain('inset-0');

    // Go Fullscreen TV switches into full-viewport TV mode.
    fireEvent.click(screen.getByRole('button', { name: /go fullscreen tv/i }));
    const tvRoot = container.firstElementChild as HTMLElement | null;
    expect(tvRoot).not.toBeNull();
    expect(tvRoot!.className).toContain('fixed');
    expect(tvRoot!.className).toContain('inset-0');
    expect(tvRoot!.className).toContain('w-screen');
    expect(onFullscreenStateChange).toHaveBeenCalledWith(true);
  });
});
