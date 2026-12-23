import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLE_PACKS } from '../src/data/presets';
import type { WheelWedgeConfig } from '../src/types/gamePack';
import type { StageViewMode } from '../src/phaser/ClassroomWheelScene';
import type { PresenterSyncMessage, PresenterSyncStatus } from '../src/utils/presenterSync';
import { createPresenterSyncBridge } from '../src/utils/presenterSync';

/**
 * Wave 0-B: contract-first tests for physical-TV dual-screen hardening.
 *
 * These encode the behaviour Wave 1/2 must deliver. They are written against
 * observable contracts (posted sync envelopes, rendered console state, source
 * invariants) rather than implementation details, so any correct fix keeps
 * them green:
 *   B4  - a stale or post-fallback TV_SPIN_RESULT never double-scores.
 *   B6  - the TV never fakes TV_SPIN_STARTED when its stage is not mounted.
 *   Guard - clearPendingSwing also clears isLetterResolving (no deadlock),
 *           Enter spins like Space, single/split shells use h-[100dvh].
 *   presenterSync - multi-bridge safety, Android status accuracy, retry cap.
 *   Native - MainActivity/TvPresentation thread-safety, lifecycle, buffering.
 */

const ROOT_DIR = path.resolve(__dirname, '..');

function readProjectFile(relativePath: string): string {
  const absolutePath = path.join(ROOT_DIR, relativePath);
  expect(fs.existsSync(absolutePath), `Expected file to exist: ${relativePath}`).toBe(true);
  return fs.readFileSync(absolutePath, 'utf8');
}

/** Slices `source` from the first match of `start` up to the first `endLiteral`. */
function sliceBetween(source: string, start: RegExp, endLiteral: string): string {
  const match = start.exec(source);
  if (!match) return '';
  const startIdx = match.index;
  const endIdx = source.indexOf(endLiteral, startIdx + match[0].length);
  return endIdx === -1 ? source.slice(startIdx) : source.slice(startIdx, endIdx);
}

/** Slices one Java class member at the class-member indentation (4 spaces). */
function sliceJavaMember(source: string, signature: RegExp): string {
  const match = signature.exec(source);
  if (!match) return '';
  const endIdx = source.indexOf('\n    }', match.index);
  return endIdx === -1
    ? source.slice(match.index)
    : source.slice(match.index, endIdx + '\n    }'.length);
}

type StageHandle = Record<string, ReturnType<typeof vi.fn>>;

interface MockStageProps {
  hideHostMenuButton?: boolean;
  onReady?: () => void;
  onSpinComplete?: (wedge: WheelWedgeConfig) => void;
  onStageViewModeChange?: (mode: StageViewMode) => void;
}

interface CapturedPayload {
  type: string;
  senderId: string;
  commandId?: string;
  wedge?: WheelWedgeConfig;
  snapshot?: {
    showStep: string;
    teams: { score: number }[];
    activeTeamIndex: number;
    activeWedge: WheelWedgeConfig | null;
  };
}

interface CapturedEnvelope {
  _nonce: string;
  payload: CapturedPayload;
}

type AndroidTestWindow = Window & {
  __ANDROID_PRESENTER_BRIDGE__?: {
    postMessage?: (jsonPayload: string) => void;
    isExternalDisplayConnected?: () => boolean;
  };
  __onAndroidPresenterMessage?: (rawJson: string) => void;
  __onAndroidDisplayChanged?: (connected: boolean) => void;
};

const testWindow = window as AndroidTestWindow;

// Mutable handle so individual tests can simulate a TV stage that never mounted.
const stageMock = vi.hoisted(() => ({
  attachHandle: true,
  handle: null as StageHandle | null,
  props: null as MockStageProps | null,
}));

const soundMock = vi.hoisted(() => ({
  setEnabled: vi.fn(),
  isEnabled: vi.fn(() => true),
  playPegTick: vi.fn(),
  playLetterHit: vi.fn(),
  playBonusSparkle: vi.fn(),
  playWrongGuess: vi.fn(),
  playOopsOrBankrupt: vi.fn(),
  playRoundSolved: vi.fn(),
  playAnswerRevealed: vi.fn(),
  playSwingWhoosh: vi.fn(),
}));

// Mock the Phaser canvases and the WebAudio engine: jsdom has neither, and the
// mocked stage exposes the callbacks PlayPanel hands to a live stage.
vi.mock('../src/components/PhaserStage', () => ({
  PhaserStage: React.forwardRef(function MockPhaserStage(
    props: MockStageProps,
    ref: React.Ref<StageHandle>
  ) {
    stageMock.props = props;

    // A stage that never mounts (attachHandle === false) leaves PlayPanel's
    // stageRef null, exactly like a TV WebView whose Phaser canvas is absent.
    React.useImperativeHandle(
      stageMock.attachHandle ? ref : undefined,
      () => {
        const handle: StageHandle = {
          triggerSpin: vi.fn(),
          swingToWheel: vi.fn(),
          swingToLetters: vi.fn(),
          getStageViewMode: vi.fn(() => 'WHEEL_ACTIVE'),
          showCallout: vi.fn(),
          showScoreBurst: vi.fn(),
          celebrateMascot: vi.fn(),
          sympathizeMascot: vi.fn(),
          triggerSympathizeAndDeduct: vi.fn(),
        };
        stageMock.handle = handle;
        return handle;
      },
      []
    );

    const { onReady } = props;
    React.useEffect(() => {
      if (stageMock.attachHandle) onReady?.();
    }, [onReady]);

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
    React.useImperativeHandle(ref, () => ({}), []);
    return <div data-testid="mock-host-console-stage" />;
  }),
}));

vi.mock('../src/utils/sound', () => ({ soundEngine: soundMock }));

import { PlayPanel } from '../src/components/PlayPanel';

function installAndroidBridge(
  postMessage: (payload: string) => void,
  connected: boolean
): void {
  testWindow.__ANDROID_PRESENTER_BRIDGE__ = {
    postMessage,
    isExternalDisplayConnected: () => connected,
  };
}

function renderPlayPanel(mode: 'single' | 'tv' | 'host') {
  return render(
    <PlayPanel
      pack={SAMPLE_PACKS[0].pack}
      onLoadPack={vi.fn()}
      onGoToCreate={vi.fn()}
      soundEnabled={true}
      onToggleSound={vi.fn()}
      initialPresenterMode={mode}
    />
  );
}

const POINTS_WEDGE_100: WheelWedgeConfig = {
  id: 'w-1',
  label: '100',
  type: 'POINTS',
  value: 100,
  color: '#EF4444',
  textColor: '#FFFFFF',
};

const SKIP_TURN_WEDGE: WheelWedgeConfig = {
  id: 'w-6',
  label: 'SKIP TURN',
  type: 'SKIP_TURN',
  value: 0,
  color: '#CBD5E1',
  textColor: '#0F172A',
};

beforeEach(() => {
  vi.clearAllMocks();
  stageMock.attachHandle = true;
  stageMock.handle = null;
  stageMock.props = null;
  delete testWindow.__ANDROID_PRESENTER_BRIDGE__;
  delete testWindow.__onAndroidPresenterMessage;
  delete testWindow.__onAndroidDisplayChanged;
  sessionStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  delete testWindow.__ANDROID_PRESENTER_BRIDGE__;
  delete testWindow.__onAndroidPresenterMessage;
  delete testWindow.__onAndroidDisplayChanged;
});

describe('B4: stale / post-fallback TV_SPIN_RESULT never double-scores (PlayPanel.tsx)', () => {
  const postMessage = vi.fn<(payload: string) => void>();
  let nonceSeq = 0;

  const envelopes = (): CapturedEnvelope[] =>
    postMessage.mock.calls.map(([raw]) => JSON.parse(raw) as CapturedEnvelope);

  const postedCommandIds = (type: string): string[] =>
    envelopes()
      .filter((envelope) => envelope.payload.type === type)
      .map((envelope) => envelope.payload.commandId ?? '');

  const lastSnapshot = () => {
    const snapshots = envelopes().filter(
      (envelope) => envelope.payload.type === 'SYNC_STATE' && Boolean(envelope.payload.snapshot)
    );
    expect(snapshots.length, 'The Host must broadcast SYNC_STATE snapshots').toBeGreaterThan(0);
    return snapshots[snapshots.length - 1].payload.snapshot!;
  };

  // handleSpinComplete plays exactly one of these three cues per application,
  // so the total counts how many spin outcomes actually landed.
  const appliedOutcomeCount = (): number =>
    soundMock.playBonusSparkle.mock.calls.length +
    soundMock.playOopsOrBankrupt.mock.calls.length +
    soundMock.playWrongGuess.mock.calls.length;

  const deliverFromTv = (payload: Record<string, unknown>): void => {
    nonceSeq += 1;
    act(() => {
      testWindow.__onAndroidPresenterMessage?.(
        JSON.stringify({ _nonce: `b4-nonce-${nonceSeq}`, payload })
      );
    });
  };

  const startHostSpin = (): string => {
    installAndroidBridge(postMessage, true);
    renderPlayPanel('host');
    fireEvent.click(screen.getByRole('button', { name: /spin wheel!/i }));
    const commandIds = postedCommandIds('CMD_SPIN');
    expect(commandIds.length, 'The Teacher Remote must post CMD_SPIN to the TV').toBeGreaterThan(0);
    return commandIds[commandIds.length - 1];
  };

  it('B4.1: a TV_SPIN_RESULT with a stale commandId leaves the spin untouched', () => {
    startHostSpin();
    expect(
      screen.getByRole('button', { name: /spinning on tv/i }),
      'The console must show the spin in flight'
    ).toBeTruthy();

    deliverFromTv({
      type: 'TV_SPIN_RESULT',
      senderId: 'tv-webview',
      commandId: 'stale-cmd-id',
      wedge: SKIP_TURN_WEDGE,
    });

    expect(
      appliedOutcomeCount(),
      'A stale commandId must not apply a spin outcome'
    ).toBe(0);
    const snapshot = lastSnapshot();
    expect(
      snapshot.showStep,
      'A stale TV_SPIN_RESULT must not advance the show step'
    ).toBe('SPINNING');
    expect(
      snapshot.teams.map((team) => team.score),
      'A stale TV_SPIN_RESULT must not move any team score'
    ).toEqual([0, 0, 0]);
    expect(
      snapshot.activeTeamIndex,
      'A stale skip-turn result must not advance the active team'
    ).toBe(0);
    expect(
      screen.getByRole('button', { name: /spinning on tv/i }),
      'The console must still show the spin in flight'
    ).toBeTruthy();
  });

  it('B4.2: a matching TV_SPIN_RESULT applies the outcome once and ignores duplicates', () => {
    const commandId = startHostSpin();

    deliverFromTv({
      type: 'TV_SPIN_RESULT',
      senderId: 'tv-webview',
      commandId,
      wedge: POINTS_WEDGE_100,
    });

    expect(
      appliedOutcomeCount(),
      'The matching TV_SPIN_RESULT must apply the spin outcome exactly once'
    ).toBe(1);
    const applied = lastSnapshot();
    expect(applied.showStep, 'A matching result must move the show into letter picking').toBe(
      'PICK_LETTER'
    );
    expect(applied.activeWedge?.value, 'The landed wedge must be the one the TV reported').toBe(100);

    deliverFromTv({
      type: 'TV_SPIN_RESULT',
      senderId: 'tv-webview',
      commandId,
      wedge: POINTS_WEDGE_100,
    });

    expect(
      appliedOutcomeCount(),
      'A duplicate TV_SPIN_RESULT with the same commandId must not score twice'
    ).toBe(1);
    expect(lastSnapshot().showStep, 'A duplicate result must not disturb the show step').toBe(
      'PICK_LETTER'
    );
  });

  it('B4.3: a late TV_SPIN_RESULT after the 12s fallback cannot double-score', () => {
    vi.useFakeTimers();
    const commandId = startHostSpin();

    act(() => {
      vi.advanceTimersByTime(12_000);
    });
    expect(
      appliedOutcomeCount(),
      'The 12s solo fallback must apply exactly one spin outcome'
    ).toBe(1);

    deliverFromTv({
      type: 'TV_SPIN_RESULT',
      senderId: 'tv-webview',
      commandId,
      wedge: POINTS_WEDGE_100,
    });

    expect(
      appliedOutcomeCount(),
      'A post-fallback TV_SPIN_RESULT must not score a second time'
    ).toBe(1);
  });
});

describe('B6: TV-side CMD_SPIN never fakes TV_SPIN_STARTED without a stage (PlayPanel.tsx)', () => {
  const postMessage = vi.fn<(payload: string) => void>();
  let nonceSeq = 0;

  const postedTypes = (): string[] =>
    postMessage.mock.calls.map(
      ([raw]) => (JSON.parse(raw) as CapturedEnvelope).payload.type
    );

  const deliverCmdSpin = (commandId: string): void => {
    nonceSeq += 1;
    act(() => {
      testWindow.__onAndroidPresenterMessage?.(
        JSON.stringify({
          _nonce: `b6-nonce-${nonceSeq}`,
          payload: { type: 'CMD_SPIN', senderId: 'host-phone', commandId },
        })
      );
    });
  };

  it('B6.1: acknowledges CMD_SPIN when the TV stage is live', () => {
    installAndroidBridge(postMessage, true);
    renderPlayPanel('tv');

    deliverCmdSpin('cmd-live-stage');

    expect(
      postedTypes(),
      'A live TV stage must acknowledge the spin with TV_SPIN_STARTED'
    ).toContain('TV_SPIN_STARTED');
  });

  it('B6.2: never acknowledges CMD_SPIN when the TV stage is unmounted', () => {
    stageMock.attachHandle = false;
    installAndroidBridge(postMessage, true);
    renderPlayPanel('tv');

    deliverCmdSpin('cmd-no-stage');

    expect(
      postedTypes(),
      'An unmounted TV stage must not fake TV_SPIN_STARTED back to the Host'
    ).not.toContain('TV_SPIN_STARTED');
  });
});

describe('Deadlock guard, Enter-to-spin and dvh shells (PlayPanel.tsx)', () => {
  it('3.1: clearPendingSwing atomically clears isLetterResolving', () => {
    const source = readProjectFile('src/components/PlayPanel.tsx');
    const clearBlock = sliceBetween(
      source,
      /const clearPendingSwing = useCallback\(/,
      'const prefersReducedMotion'
    );

    expect(
      clearBlock,
      'PlayPanel must define clearPendingSwing with useCallback'
    ).not.toBe('');
    expect(
      clearBlock,
      'clearPendingSwing must reset isLetterResolving so a mid-swing view-mode callback cannot strand isInputLocked'
    ).toMatch(/setIsLetterResolving\(\s*false\s*\)/);
  });

  it('3.2: a stage view-mode callback mid-swing never strands isInputLocked', () => {
    renderPlayPanel('single');
    fireEvent.keyDown(window, { code: 'Space', key: ' ' });
    expect(stageMock.handle?.triggerSpin, 'Space must spin the wheel').toHaveBeenCalledTimes(1);

    act(() => {
      stageMock.props?.onSpinComplete?.(POINTS_WEDGE_100);
    });

    // The stage reports its own swing transitions while the pending
    // letter-resolution callback is still queued; those reports cancel it.
    act(() => {
      stageMock.props?.onStageViewModeChange?.('SWINGING_TO_LETTERS');
      stageMock.props?.onStageViewModeChange?.('LETTERS_ACTIVE');
    });

    soundMock.playLetterHit.mockClear();
    fireEvent.keyDown(window, { code: 'KeyP', key: 'p' });

    expect(
      soundMock.playLetterHit,
      'The teacher must still be able to pick a letter after a mid-swing view-mode callback'
    ).toHaveBeenCalledTimes(1);
  });

  it('3.3: Enter spins the wheel like Space', () => {
    renderPlayPanel('single');

    fireEvent.keyDown(window, { code: 'Enter', key: 'Enter' });

    expect(stageMock.handle?.triggerSpin, 'Enter must spin the wheel').toHaveBeenCalledTimes(1);
  });

  it('3.4: Space still spins the wheel', () => {
    renderPlayPanel('single');

    fireEvent.keyDown(window, { code: 'Space', key: ' ' });

    expect(stageMock.handle?.triggerSpin, 'Space must keep spinning the wheel').toHaveBeenCalledTimes(
      1
    );
  });

  it('3.5: the single-screen shell uses h-[100dvh]', () => {
    const { container } = renderPlayPanel('single');
    const root = container.firstElementChild as HTMLElement | null;

    expect(root, 'Single-screen mode must render a root shell').not.toBeNull();
    expect(root!.className, 'The single-screen shell must use h-[100dvh]').toContain(
      'h-[100dvh]'
    );
    expect(root!.className, 'The single-screen shell must not use h-screen').not.toMatch(
      /\bh-screen\b/
    );
  });

  it('3.6: no h-screen shells remain, split mode included', () => {
    const source = readProjectFile('src/components/PlayPanel.tsx');

    expect(
      source,
      'PlayPanel must not build full-height shells with h-screen (use h-[100dvh])'
    ).not.toMatch(/\bh-screen\b/);
    expect(
      (source.match(/h-\[100dvh\]/g) ?? []).length,
      'All four presenter shells (TV, host, split, single) must use h-[100dvh]'
    ).toBeGreaterThanOrEqual(4);
  });
});

describe('PresenterSync: multi-bridge safety, Android status accuracy and retry cap', () => {
  it('4.1: destroying an older bridge leaves the live bridge native handler installed', () => {
    const receivedByB: PresenterSyncMessage[] = [];
    const bridgeA = createPresenterSyncBridge(() => {}, { role: 'host', roomCode: null });
    const bridgeB = createPresenterSyncBridge((msg) => receivedByB.push(msg), {
      role: 'host',
      roomCode: null,
    });

    bridgeA.destroy();
    expect(
      typeof testWindow.__onAndroidPresenterMessage,
      'A live bridge must keep its native message handler installed'
    ).toBe('function');

    testWindow.__onAndroidPresenterMessage?.(
      JSON.stringify({
        _nonce: 'n1',
        payload: { type: 'TV_HELLO', senderId: 'other', timestamp: 1 },
      })
    );

    expect(
      receivedByB,
      'Bridge B must still receive native messages after Bridge A is destroyed'
    ).toHaveLength(1);
    expect(receivedByB[0]).toMatchObject({ type: 'TV_HELLO', senderId: 'other' });

    bridgeB.destroy();
  });

  it('4.2: reports waiting (never connected) while Android has no external display', () => {
    const postMessage = vi.fn<(payload: string) => void>();
    installAndroidBridge(postMessage, false);

    const statuses: PresenterSyncStatus[] = [];
    const bridge = createPresenterSyncBridge(() => {}, {
      role: 'host',
      roomCode: 'ABCD',
      onStatusChange: (status) => statuses.push(status),
    });

    expect(
      statuses,
      "An unattached external display must never report 'connected'"
    ).not.toContain('connected');
    expect(
      statuses,
      "An unattached external display must report 'waiting'"
    ).toContain('waiting');

    bridge.destroy();
  });

  it('4.3: reports connected once Android confirms the external display', () => {
    const postMessage = vi.fn<(payload: string) => void>();
    installAndroidBridge(postMessage, true);

    const statuses: PresenterSyncStatus[] = [];
    const bridge = createPresenterSyncBridge(() => {}, {
      role: 'host',
      roomCode: 'ABCD',
      onStatusChange: (status) => statuses.push(status),
    });

    expect(statuses, "An attached external display must report 'connected'").toContain('connected');

    bridge.destroy();
  });

  it('4.4: PeerJS retries are capped and escalate to an error status', () => {
    const source = readProjectFile('src/utils/presenterSync.ts');
    const hasNamedCap = /MAX_PEER_RETRIES/.test(source);
    const hasBoundedComparison = /retryCount\s*>=/.test(source);

    expect(
      hasNamedCap || hasBoundedComparison,
      'presenterSync must cap PeerJS retries (MAX_PEER_RETRIES or retryCount >= cap)'
    ).toBe(true);
    if (hasNamedCap) {
      expect(
        source,
        'MAX_PEER_RETRIES must be a finite numeric literal'
      ).toMatch(/MAX_PEER_RETRIES\s*=\s*\d+/);
    }
    expect(
      source,
      "A capped retry must transition to emitStatus('error', ...) instead of looping forever"
    ).toMatch(/emitStatus\(\s*'error'/);
  });
});

describe('Android native hardening (MainActivity.java & TvPresentation.java)', () => {
  const MAIN_ACTIVITY_PATH =
    'android/app/src/main/java/com/classroom/wheeloffortune/MainActivity.java';
  const TV_PRESENTATION_PATH =
    'android/app/src/main/java/com/classroom/wheeloffortune/TvPresentation.java';

  it('5.1 (B7): display connectivity is tracked with AtomicBoolean or a volatile field', () => {
    const code = readProjectFile(MAIN_ACTIVITY_PATH);
    const usesAtomicBoolean = /AtomicBoolean/.test(code);
    const usesVolatile = /\bvolatile\s+\w+/.test(code);

    expect(
      usesAtomicBoolean || usesVolatile,
      'isExternalDisplayConnected() must read thread-safe state (AtomicBoolean or volatile)'
    ).toBe(true);
    if (usesAtomicBoolean) {
      expect(
        code,
        'AtomicBoolean requires the java.util.concurrent.atomic import'
      ).toMatch(/import\s+java\.util\.concurrent\.atomic\.AtomicBoolean;/);
    }
    expect(
      code,
      'The host web view must still expose isExternalDisplayConnected()'
    ).toMatch(/boolean\s+isExternalDisplayConnected\s*\(\s*\)/);
  });

  it('5.2 (B5): the OnDismissListener reports the display as disconnected', () => {
    const code = readProjectFile(MAIN_ACTIVITY_PATH);
    const showBody = sliceJavaMember(code, /private\s+void\s+showTvPresentation\s*\(/);

    expect(showBody, 'MainActivity must keep showTvPresentation()').not.toBe('');
    const listenerIdx = showBody.indexOf('setOnDismissListener');
    expect(
      listenerIdx,
      'showTvPresentation() must register an OnDismissListener'
    ).toBeGreaterThan(-1);

    const listenerBlock = showBody.slice(listenerIdx);
    expect(
      listenerBlock,
      'OnDismissListener must notify the host web view that the display went away'
    ).toMatch(/notifyDisplayChanged\s*\(\s*false\s*\)|syncPresentationDisplay\s*\(\s*\)/);
  });

  it('5.3: tvPresentation is assigned before show() and dismissed when show() fails', () => {
    const code = readProjectFile(MAIN_ACTIVITY_PATH);
    const showBody = sliceJavaMember(code, /private\s+void\s+showTvPresentation\s*\(/);

    const assignIdx = showBody.indexOf('tvPresentation = presentation');
    const showIdx = showBody.indexOf('presentation.show()');
    expect(assignIdx, 'showTvPresentation() must assign tvPresentation').toBeGreaterThan(-1);
    expect(showIdx, 'showTvPresentation() must call presentation.show()').toBeGreaterThan(-1);
    expect(
      assignIdx,
      'tvPresentation must be assigned before presentation.show() so bridge calls see the live dialog'
    ).toBeLessThan(showIdx);

    const catchIdx = showBody.indexOf('catch');
    expect(catchIdx, 'showTvPresentation() must guard show() with try/catch').toBeGreaterThan(-1);
    expect(
      showBody.slice(catchIdx),
      'A failed show() must dismiss the presentation it created'
    ).toMatch(/\.dismiss\s*\(\s*\)|dismissTvPresentation\s*\(\s*\)/);
  });

  it('5.4: onPause()/onResume() forward lifecycle to the TV presentation', () => {
    const code = readProjectFile(MAIN_ACTIVITY_PATH);

    const pauseBody = sliceJavaMember(code, /public\s+void\s+onPause\s*\(\s*\)/);
    expect(pauseBody, 'MainActivity must override onPause()').not.toBe('');
    expect(pauseBody, 'onPause() must reach the TV presentation').toMatch(/tvPresentation/);
    expect(
      pauseBody,
      'onPause() must pause the TV WebView (pauseWebView() or webView.onPause())'
    ).toMatch(/pauseWebView\s*\(|\.onPause\s*\(/);

    const resumeBody = sliceJavaMember(code, /public\s+void\s+onResume\s*\(\s*\)/);
    expect(resumeBody, 'MainActivity must override onResume()').not.toBe('');
    expect(resumeBody, 'onResume() must reach the TV presentation').toMatch(/tvPresentation/);
    expect(
      resumeBody,
      'onResume() must resume the TV WebView (resumeWebView() or webView.onResume())'
    ).toMatch(/resumeWebView\s*\(|\.onResume\s*\(/);
  });

  it('5.5 (B6): TvPresentation queues outbound messages until the page is ready, then flushes', () => {
    const code = readProjectFile(TV_PRESENTATION_PATH);

    expect(
      code,
      'Outbound envelopes must be buffered in a queue (ArrayDeque/LinkedList/Queue)'
    ).toMatch(/ArrayDeque|LinkedList|Queue\s*</);
    expect(
      code,
      'The queue must flush on onPageFinished or on a TV_READY handshake'
    ).toMatch(/onPageFinished|TV_READY/);
    expect(code, 'The buffered queue must be drained by a flush helper').toMatch(
      /flush[A-Za-z]*\s*\(/
    );
  });

  it('5.6: TvPresentation exposes pauseWebView() and resumeWebView()', () => {
    const code = readProjectFile(TV_PRESENTATION_PATH);

    const pauseBody = sliceJavaMember(code, /public\s+void\s+pauseWebView\s*\(\s*\)/);
    expect(pauseBody, 'TvPresentation must expose pauseWebView()').not.toBe('');
    expect(pauseBody, 'pauseWebView() must call webView.onPause()').toMatch(
      /webView\.onPause\s*\(\s*\)/
    );

    const resumeBody = sliceJavaMember(code, /public\s+void\s+resumeWebView\s*\(\s*\)/);
    expect(resumeBody, 'TvPresentation must expose resumeWebView()').not.toBe('');
    expect(resumeBody, 'resumeWebView() must call webView.onResume()').toMatch(
      /webView\.onResume\s*\(\s*\)/
    );
  });

  it('5.7: the TV WebView disables file access', () => {
    const code = readProjectFile(TV_PRESENTATION_PATH);

    expect(code, 'The TV WebView must call setAllowFileAccess(false)').toMatch(
      /setAllowFileAccess\s*\(\s*false\s*\)/
    );
    expect(code, 'The TV WebView must not call setAllowFileAccess(true)').not.toMatch(
      /setAllowFileAccess\s*\(\s*true\s*\)/
    );
  });
});
