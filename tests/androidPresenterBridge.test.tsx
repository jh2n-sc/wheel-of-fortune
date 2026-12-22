import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { SAMPLE_PACKS } from '../src/data/presets';
import {
  createPresenterSyncBridge,
  isAndroidExternalDisplayConnected,
  isAndroidNativeBridgePresent,
  subscribeAndroidDisplayChanges,
} from '../src/utils/presenterSync';

// Mock heavy Phaser canvas stages and WebAudio sound engine so PlayPanel runs cleanly in jsdom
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

import { PlayPanel } from '../src/components/PlayPanel';

type TestAndroidWindow = Window & {
  __ANDROID_PRESENTER_BRIDGE__?: {
    postMessage?: (jsonPayload: string) => void;
    isExternalDisplayConnected?: () => boolean;
  };
  __onAndroidPresenterMessage?: (rawJson: string) => void;
  __onAndroidDisplayChanged?: (connected: boolean) => void;
};

describe('Suite B: Android Native Dual-Screen Bridge & PlayPanel External Display Auto-Switch', () => {
  const win = window as TestAndroidWindow;

  beforeEach(() => {
    delete win.__ANDROID_PRESENTER_BRIDGE__;
    delete win.__onAndroidPresenterMessage;
    delete win.__onAndroidDisplayChanged;
    vi.restoreAllMocks();
  });

  afterEach(() => {
    delete win.__ANDROID_PRESENTER_BRIDGE__;
    delete win.__onAndroidPresenterMessage;
    delete win.__onAndroidDisplayChanged;
  });

  describe('B1 & B2: presenterSync Android native bridge helpers', () => {
    it('B1: detects native bridge presence, forwards posted envelopes, and delivers incoming native messages with deduplication', () => {
      expect(isAndroidNativeBridgePresent()).toBe(false);

      const postMessage = vi.fn();
      win.__ANDROID_PRESENTER_BRIDGE__ = {
        postMessage,
        isExternalDisplayConnected: () => true,
      };
      expect(isAndroidNativeBridgePresent()).toBe(true);

      const received: unknown[] = [];
      const statuses: string[] = [];
      const bridge = createPresenterSyncBridge(
        (msg) => received.push(msg),
        {
          role: 'host',
          roomCode: 'ABCD',
          onStatusChange: (status) => statuses.push(status),
        }
      );

      expect(statuses).toContain('connected');
      expect(typeof win.__onAndroidPresenterMessage).toBe('function');

      bridge.post({ type: 'HOST_HELLO', senderId: bridge.senderId, timestamp: 123 });
      expect(postMessage).toHaveBeenCalledTimes(1);
      const sentEnvelope = JSON.parse(postMessage.mock.calls[0][0]);
      expect(sentEnvelope.payload.type).toBe('HOST_HELLO');

      // Incoming message from TV WebView (different senderId)
      const incoming = JSON.stringify({
        _nonce: 'nonce-tv-1',
        payload: { type: 'TV_HELLO', senderId: 'tv-webview', timestamp: 456 },
      });
      win.__onAndroidPresenterMessage?.(incoming);
      // Duplicate nonce must be ignored
      win.__onAndroidPresenterMessage?.(incoming);
      expect(received).toHaveLength(1);
      expect(received[0]).toMatchObject({ type: 'TV_HELLO', senderId: 'tv-webview' });

      bridge.destroy();
      expect(win.__onAndroidPresenterMessage).toBeUndefined();
    });

    it('B2: reads initial external display state and notifies subscribers on __onAndroidDisplayChanged', () => {
      expect(isAndroidExternalDisplayConnected()).toBe(false);

      win.__ANDROID_PRESENTER_BRIDGE__ = {
        postMessage: vi.fn(),
        isExternalDisplayConnected: () => true,
      };
      expect(isAndroidExternalDisplayConnected()).toBe(true);

      const events: boolean[] = [];
      const unsubscribe = subscribeAndroidDisplayChanges((connected) => {
        events.push(connected);
      });

      expect(typeof win.__onAndroidDisplayChanged).toBe('function');
      win.__onAndroidDisplayChanged?.(true);
      win.__onAndroidDisplayChanged?.(false);
      expect(events).toEqual([true, false]);

      unsubscribe();
      win.__onAndroidDisplayChanged?.(true);
      expect(events).toEqual([true, false]);
    });
  });

  describe('B3: PlayPanel external display auto-switch on Android', () => {
    it('B3.1: switches from single mode to MobileHostRemote when external display connects, then returns to single on disconnect', () => {
      const postMessage = vi.fn();
      win.__ANDROID_PRESENTER_BRIDGE__ = {
        postMessage,
        isExternalDisplayConnected: () => false,
      };

      render(
        <PlayPanel
          pack={SAMPLE_PACKS[0].pack}
          onLoadPack={vi.fn()}
          onGoToCreate={vi.fn()}
          soundEnabled={true}
          onToggleSound={vi.fn()}
          initialPresenterMode="single"
        />
      );

      // Initially in single-screen Phaser mode
      expect(screen.getByTestId('mock-phaser-stage')).toBeInTheDocument();
      expect(screen.queryByText('Teacher Remote')).not.toBeInTheDocument();

      // External HDMI / Cast display attaches
      act(() => {
        win.__onAndroidDisplayChanged?.(true);
      });

      // Automatically switches to mobile-native Teacher Remote with TV Linked status
      expect(screen.getByText('Teacher Remote')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /spin wheel!/i })).toBeInTheDocument();
      expect(screen.getByText(/tv linked|tv ·/i)).toBeInTheDocument();

      // Posts sync messages over Android native bridge
      const postedTypes = postMessage.mock.calls.map((c) => JSON.parse(c[0]).payload?.type);
      expect(postedTypes).toContain('SYNC_STATE');

      // External display disconnects -> gracefully returns to single-screen stage
      act(() => {
        win.__onAndroidDisplayChanged?.(false);
      });
      expect(screen.getByTestId('mock-phaser-stage')).toBeInTheDocument();
      expect(screen.queryByText('Teacher Remote')).not.toBeInTheDocument();
    });

    it('B3.2: starts directly in MobileHostRemote when external display is already connected on mount', () => {
      win.__ANDROID_PRESENTER_BRIDGE__ = {
        postMessage: vi.fn(),
        isExternalDisplayConnected: () => true,
      };

      render(
        <PlayPanel
          pack={SAMPLE_PACKS[0].pack}
          onLoadPack={vi.fn()}
          onGoToCreate={vi.fn()}
          soundEnabled={true}
          onToggleSound={vi.fn()}
          initialPresenterMode="single"
        />
      );

      expect(screen.getByText('Teacher Remote')).toBeInTheDocument();
      expect(screen.getByText(/tv linked|tv ·/i)).toBeInTheDocument();
    });

    it('B3.3: TV mode (?view=tv) stays locked in pure Phaser TV stage even when external display events fire', () => {
      win.__ANDROID_PRESENTER_BRIDGE__ = {
        postMessage: vi.fn(),
        isExternalDisplayConnected: () => true,
      };

      render(
        <PlayPanel
          pack={SAMPLE_PACKS[0].pack}
          onLoadPack={vi.fn()}
          onGoToCreate={vi.fn()}
          soundEnabled={true}
          onToggleSound={vi.fn()}
          initialPresenterMode="tv"
        />
      );

      expect(screen.getByTestId('mock-phaser-stage')).toHaveAttribute('data-hide-menu', 'true');
      act(() => {
        win.__onAndroidDisplayChanged?.(true);
        win.__onAndroidDisplayChanged?.(false);
      });
      expect(screen.getByTestId('mock-phaser-stage')).toHaveAttribute('data-hide-menu', 'true');
      expect(screen.queryByText('Teacher Remote')).not.toBeInTheDocument();
    });

    it('B3.4: standard web mode (no Android native bridge) stays in single-screen Phaser mode', () => {
      render(
        <PlayPanel
          pack={SAMPLE_PACKS[0].pack}
          onLoadPack={vi.fn()}
          onGoToCreate={vi.fn()}
          soundEnabled={true}
          onToggleSound={vi.fn()}
          initialPresenterMode="single"
        />
      );

      expect(screen.getByTestId('mock-phaser-stage')).toBeInTheDocument();
      expect(screen.queryByText('Teacher Remote')).not.toBeInTheDocument();
    });
  });
});
