import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

/**
 * Wave 0-C contract tests.
 *
 * These tests are written BEFORE the Wave 1/2 production fixes exist. Every
 * assertion below describes the behaviour the fixes must produce, so a red run
 * here is the work order and a green run is the acceptance proof.
 *
 * The Phaser stages and WebAudio are mocked so the App shell, the wizard and
 * the demo panel can be driven in jsdom. The stage mock forwards the Host Menu
 * "back to create" callback into the DOM, which is the real teacher path out of
 * Play and back into the wizard.
 */

interface MockStageProps {
  hideHostMenuButton?: boolean;
  hostMenuCallbacks?: { onBackToCreate?: () => void };
}

vi.mock('../src/components/PhaserStage', () => ({
  PhaserStage: React.forwardRef(function MockPhaserStage(
    props: MockStageProps,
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
    }));

    const onBackToCreate = props.hostMenuCallbacks?.onBackToCreate;

    return (
      <div
        data-testid="mock-phaser-stage"
        data-hide-menu={String(Boolean(props.hideHostMenuButton))}
      >
        {onBackToCreate ? (
          <button
            type="button"
            data-testid="mock-back-to-create"
            onClick={() => onBackToCreate()}
          >
            Edit Current Show
          </button>
        ) : null}
      </div>
    );
  }),
}));

vi.mock('../src/components/HostConsoleStage', () => ({
  HostConsoleStage: React.forwardRef(function MockHostConsoleStage(
    _props: unknown,
    ref: React.Ref<unknown>
  ) {
    React.useImperativeHandle(ref, () => ({
      setDraggingJson: vi.fn(),
      showToast: vi.fn(),
    }));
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
import { SettingsPanel } from '../src/components/SettingsPanel';
import { TutorialDemoPanel } from '../src/components/TutorialDemoPanel';
import { SAMPLE_PACKS } from '../src/data/presets';
import { DEFAULT_APP_SETTINGS } from '../src/utils/appSettingsStorage';
import type { AppSettings } from '../src/utils/appSettingsStorage';
import {
  SAVED_PACKS_STORAGE_KEY,
  savePackToLibrary,
} from '../src/utils/savedPacksStorage';

// ---------------------------------------------------------------------------
// Source-reading helpers (static architecture contracts)
// ---------------------------------------------------------------------------

const ROOT_DIR = path.resolve(__dirname, '..');
const DRAFT_STORAGE_KEY = 'classroom_wof_pack_draft_v1';

function readProjectFile(relativePath: string): string {
  const absolutePath = path.join(ROOT_DIR, relativePath);
  expect(fs.existsSync(absolutePath), `Expected file to exist: ${relativePath}`).toBe(true);
  return fs.readFileSync(absolutePath, 'utf8');
}

/** Returns the balanced `{...}` block that starts at `openBraceIndex`. */
function findBlock(contents: string, openBraceIndex: number): string {
  let depth = 0;
  let quote: string | null = null;

  for (let index = openBraceIndex; index < contents.length; index += 1) {
    const char = contents[index];

    if (quote) {
      if (char === '\\') {
        index += 1;
        continue;
      }
      if (char === quote) quote = null;
      continue;
    }

    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      continue;
    }

    if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) return contents.slice(openBraceIndex, index + 1);
    }
  }

  return contents.slice(openBraceIndex);
}

/** Returns the first balanced block that follows `marker`. */
function extractBlockAfter(contents: string, marker: RegExp | string): string | null {
  const index = typeof marker === 'string' ? contents.indexOf(marker) : contents.search(marker);
  if (index < 0) return null;

  const openBrace = contents.indexOf('{', index);
  if (openBrace < 0) return null;

  return findBlock(contents, openBrace);
}

/** Returns the body of a method/function declaration (call sites are ignored). */
function extractMethodBody(contents: string, name: string): string | null {
  const declaration = new RegExp(`\\b${name}\\s*\\([^)]*\\)\\s*(?::\\s*[^{]+)?\\{`);
  const match = declaration.exec(contents);
  if (!match) return null;

  const openBrace = match.index + match[0].length - 1;
  return findBlock(contents, openBrace);
}

/** Returns the config object passed to `new Phaser.Game({...})`. */
function extractPhaserGameConfig(contents: string): string | null {
  const index = contents.indexOf('new Phaser.Game(');
  if (index < 0) return null;

  const openBrace = contents.indexOf('{', index);
  if (openBrace < 0) return null;

  return findBlock(contents, openBrace);
}

/** Drops the `render: {...}` block so dead top-level keys become visible. */
function stripRenderBlock(config: string): string {
  const renderIndex = config.search(/\brender\s*:\s*\{/);
  if (renderIndex < 0) return config;

  const openBrace = config.indexOf('{', renderIndex);
  if (openBrace < 0) return config;

  const block = findBlock(config, openBrace);
  return config.slice(0, renderIndex) + config.slice(openBrace + block.length);
}

function firstIndexOf(contents: string, tokens: readonly string[]): number {
  let best = -1;
  for (const token of tokens) {
    const index = contents.indexOf(token);
    if (index >= 0 && (best < 0 || index < best)) best = index;
  }
  return best;
}

// ---------------------------------------------------------------------------
// uiKit loader
//
// `src/phaser/uiKit.ts` is a Wave 1 deliverable, so it does not exist yet. The
// module is loaded through a variable specifier so this file still type-checks
// and every *other* contract in it keeps running while uiKit is missing. Each
// uiKit test fails with an explicit message until the module lands.
// ---------------------------------------------------------------------------

interface UiKitApi {
  hexToNum: (hex: string) => number;
  isReducedMotionPreferred: () => boolean;
  destroyChildrenSafely: (scene: unknown, container: unknown, timers?: unknown[]) => void;
  isEditableEventTarget: (target: unknown) => boolean;
  computeAdaptiveRenderScale: () => number;
}

const UI_KIT_MEMBERS = [
  'hexToNum',
  'isReducedMotionPreferred',
  'destroyChildrenSafely',
  'isEditableEventTarget',
  'computeAdaptiveRenderScale',
] as const satisfies readonly (keyof UiKitApi)[];

const UI_KIT_SPECIFIERS = ['../src/phaser/uiKit', '../src/phaser/uiKit.ts'] as const;

async function loadUiKit(): Promise<Partial<UiKitApi> | null> {
  for (const specifier of UI_KIT_SPECIFIERS) {
    try {
      const loaded: unknown = await import(/* @vite-ignore */ specifier);
      const candidates: unknown[] = [
        loaded,
        (loaded as { default?: unknown } | null)?.default,
      ];

      for (const candidate of candidates) {
        if (!candidate || typeof candidate !== 'object') continue;
        const exported = candidate as Record<string, unknown>;
        const isUiKit = UI_KIT_MEMBERS.some((member) => typeof exported[member] === 'function');
        if (isUiKit) return candidate as Partial<UiKitApi>;
      }
    } catch {
      // Try the next specifier: Wave 1 may ship .ts, .tsx, or neither yet.
    }
  }

  return null;
}

function requireUiKitMember<K extends keyof UiKitApi>(
  uiKit: Partial<UiKitApi> | null,
  member: K
): UiKitApi[K] {
  expect(
    uiKit,
    'src/phaser/uiKit.ts must exist and export the shared Phaser UI helpers'
  ).not.toBeNull();

  const value = uiKit?.[member];
  expect(typeof value, `src/phaser/uiKit.ts must export ${String(member)}`).toBe('function');

  return value as UiKitApi[K];
}

// ---------------------------------------------------------------------------
// App shell helpers
// ---------------------------------------------------------------------------

function resetShell(): void {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  document.documentElement.classList.remove('dark');
  document.documentElement.removeAttribute('data-reduced-motion');
}

function titleInput(): HTMLInputElement {
  const input = document.querySelector<HTMLInputElement>('#pack-title');
  expect(input, 'The wizard must render the #pack-title input on step 1').not.toBeNull();
  return input as HTMLInputElement;
}

function savedPackCard(title: string): HTMLElement {
  const card = screen
    .queryAllByRole('listitem')
    .find((item) => (item.textContent ?? '').trim().startsWith(title));

  expect(card, `Saved Games must list a card for "${title}"`).toBeTruthy();
  return card as HTMLElement;
}

function selectSavedPack(title: string): void {
  const card = savedPackCard(title);
  fireEvent.click(within(card).getAllByRole('button')[0]);
}

function editSavedPack(title: string): void {
  const card = savedPackCard(title);
  const editButton = within(card).queryAllByRole('button', { name: /^edit$/i })[0];
  expect(editButton, `The "${title}" card must offer an Edit action`).toBeTruthy();
  fireEvent.click(editButton);
}

function createGameButton(): HTMLElement {
  const buttons = screen.queryAllByRole('button', { name: /create (new )?game/i });
  expect(buttons.length, 'Saved Games must offer "+ Create Game"').toBeGreaterThan(0);
  return buttons[0];
}

function stepWizardToSaveStep(): void {
  for (let step = 0; step < 3; step += 1) {
    fireEvent.click(screen.getByRole('button', { name: /next/i }));
  }
}

interface StoredEntry {
  id: string;
  savedAt: number;
  pack: { title: string };
}

function readSavedEntries(): StoredEntry[] {
  const raw = localStorage.getItem(SAVED_PACKS_STORAGE_KEY);
  if (!raw) return [];

  const parsed: unknown = JSON.parse(raw);
  return Array.isArray(parsed) ? (parsed as StoredEntry[]) : [];
}

// ===========================================================================
// C7, B9, B10, B11, C8 — src/phaser/uiKit.ts
// ===========================================================================

describe('Suite W0-C1: src/phaser/uiKit.ts shared helper contract', () => {
  it('ships as a single module used by the scenes', () => {
    expect(
      fs.existsSync(path.join(ROOT_DIR, 'src/phaser/uiKit.ts')),
      'src/phaser/uiKit.ts must exist so the three Phaser files share one implementation'
    ).toBe(true);
  });

  it('C7: hexToNum("#FACC15") returns 0xfacc15 and falls back safely on invalid input', async () => {
    const uiKit = await loadUiKit();
    const hexToNum = requireUiKitMember(uiKit, 'hexToNum');

    expect(hexToNum('#FACC15')).toBe(0xfacc15);
    expect(hexToNum('#facc15')).toBe(0xfacc15);

    for (const invalid of ['', 'not-a-colour', '#GGGGGG', '#12']) {
      const fallback = hexToNum(invalid);
      expect(Number.isFinite(fallback), `hexToNum(${JSON.stringify(invalid)}) must not be NaN`).toBe(
        true
      );
      expect(fallback).toBeGreaterThanOrEqual(0);
      expect(fallback).toBeLessThanOrEqual(0xffffff);
    }
  });

  it('B11: isReducedMotionPreferred() honours data-reduced-motion even when the OS says no', async () => {
    const uiKit = await loadUiKit();
    const isReducedMotionPreferred = requireUiKitMember(uiKit, 'isReducedMotionPreferred');

    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
    });

    const root = document.documentElement;

    try {
      expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(false);

      root.removeAttribute('data-reduced-motion');
      expect(isReducedMotionPreferred(), 'no opt-in must read as motion allowed').toBe(false);

      root.setAttribute('data-reduced-motion', 'true');
      expect(
        isReducedMotionPreferred(),
        'the in-app reduced-motion toggle must win over matchMedia'
      ).toBe(true);

      root.removeAttribute('data-reduced-motion');
      expect(isReducedMotionPreferred()).toBe(false);
    } finally {
      root.removeAttribute('data-reduced-motion');
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('B9: destroyChildrenSafely kills tweens, removes timers, then clears the container', async () => {
    const uiKit = await loadUiKit();
    const destroyChildrenSafely = requireUiKitMember(uiKit, 'destroyChildrenSafely');

    const timer1 = { remove: vi.fn() };
    const timer2 = { remove: vi.fn() };
    const child1 = { destroy: vi.fn() };
    const child2 = { destroy: vi.fn() };
    const container = {
      list: [child1, child2],
      removeAll: vi.fn(),
      remove: vi.fn(),
      destroy: vi.fn(),
    };
    const scene = {
      tweens: { killTweensOf: vi.fn() },
      time: { removeAllEvents: vi.fn() },
    };

    destroyChildrenSafely(scene, container, [timer1, timer2]);

    expect(timer1.remove, 'each timer must be removed with remove(false)').toHaveBeenCalledWith(
      false
    );
    expect(timer2.remove).toHaveBeenCalledWith(false);

    expect(scene.tweens.killTweensOf, 'tweens must be killed before the children go').toHaveBeenCalled();
    const killedTargets = scene.tweens.killTweensOf.mock.calls.map((call) => call[0]);
    const killedWholeList = killedTargets.some((target) => target === container.list);
    const killedEveryChild = container.list.every((child) => killedTargets.includes(child));
    expect(
      killedWholeList || killedEveryChild,
      'killTweensOf must cover every child still in container.list'
    ).toBe(true);

    expect(container.removeAll, 'children must be destroyed, not orphaned').toHaveBeenCalledWith(
      true
    );
  });

  it('B10: isEditableEventTarget() recognizes every control that owns the keyboard', async () => {
    const uiKit = await loadUiKit();
    const isEditableEventTarget = requireUiKitMember(uiKit, 'isEditableEventTarget');

    const host = document.createElement('div');
    host.innerHTML = [
      '<input type="text" />',
      '<textarea></textarea>',
      '<select><option>1</option></select>',
      '<button type="button">Go</button>',
      '<a href="#">link</a>',
      '<div role="button" tabindex="0">role button</div>',
      '<div contenteditable="true">editable</div>',
      '<div>plain</div>',
    ].join('');
    document.body.appendChild(host);

    try {
      const [input, textarea, select, button, anchor, roleButton, editable, plain] = Array.from(
        host.children
      ) as HTMLElement[];

      expect(isEditableEventTarget(input), '<input> owns the keyboard').toBe(true);
      expect(isEditableEventTarget(textarea), '<textarea> owns the keyboard').toBe(true);
      expect(isEditableEventTarget(select), '<select> owns the keyboard').toBe(true);
      expect(isEditableEventTarget(button), '<button> owns the keyboard').toBe(true);
      expect(isEditableEventTarget(anchor), '<a href> owns the keyboard').toBe(true);
      expect(isEditableEventTarget(roleButton), '[role="button"] owns the keyboard').toBe(true);
      expect(
        isEditableEventTarget(editable),
        'contenteditable="true" owns the keyboard'
      ).toBe(true);

      expect(isEditableEventTarget(plain), 'a plain <div> must not swallow shortcuts').toBe(false);
      expect(isEditableEventTarget(document.body), 'the document body must not swallow shortcuts').toBe(
        false
      );
    } finally {
      document.body.removeChild(host);
    }
  });

  it('C8: computeAdaptiveRenderScale() stays inside [1, 2] for every device ratio', async () => {
    const uiKit = await loadUiKit();
    const computeAdaptiveRenderScale = requireUiKitMember(uiKit, 'computeAdaptiveRenderScale');

    const check = (label: string) => {
      const scale = computeAdaptiveRenderScale();
      expect(Number.isFinite(scale), `${label} scale must be a finite number`).toBe(true);
      expect(Number.isNaN(scale), `${label} scale must never be NaN`).toBe(false);
      expect(scale, `${label} scale must never collapse to 0`).toBeGreaterThanOrEqual(1);
      expect(scale, `${label} scale must stay bounded`).toBeLessThanOrEqual(2);
    };

    check('default jsdom');

    const originalRatio = window.devicePixelRatio;
    try {
      for (const ratio of [0, 0.5, 1, 4]) {
        Object.defineProperty(window, 'devicePixelRatio', {
          configurable: true,
          writable: true,
          value: ratio,
        });
        check(`devicePixelRatio=${ratio}`);
      }
    } finally {
      Object.defineProperty(window, 'devicePixelRatio', {
        configurable: true,
        writable: true,
        value: originalRatio,
      });
    }
  });
});

// ===========================================================================
// B8, B9, B10, B11, C7 — Phaser scene static safety contracts
// ===========================================================================

describe('Suite W0-C2: Phaser scene static safety contracts', () => {
  it('C7: ClassroomWheelScene.ts shares uiKit and boardLayout helpers', () => {
    const source = readProjectFile('src/phaser/ClassroomWheelScene.ts');

    expect(
      source,
      'ClassroomWheelScene.ts must import from ./uiKit instead of keeping private copies'
    ).toMatch(/import[^;]*['"][^'"]*uiKit['"]/);
    expect(
      source,
      'ClassroomWheelScene.ts must import layout helpers from ./boardLayout'
    ).toMatch(/import[^;]*['"][^'"]*boardLayout['"]/);
  });

  it('B8: rebuildWheelSlices resets this.isSpinning when count === 0', () => {
    const source = readProjectFile('src/phaser/ClassroomWheelScene.ts');
    const body = extractMethodBody(source, 'rebuildWheelSlices');

    expect(body, 'ClassroomWheelScene.rebuildWheelSlices must exist').not.toBeNull();
    expect(body!, 'an empty wedge list must be detected with count === 0').toMatch(
      /count\s*===\s*0/
    );
    expect(
      body!,
      'rebuildWheelSlices must reset this.isSpinning = false when the wheel has no slices'
    ).toMatch(/this\.isSpinning\s*=\s*false/);
  });

  it('B11: the creep-nudge is skipped for wheels with sliceDeg <= 2.4', () => {
    const source = readProjectFile('src/phaser/ClassroomWheelScene.ts');

    expect(
      source,
      'the near-stop creep nudge must be guarded with sliceDeg > 2.4 so tiny wheels cannot jitter'
    ).toMatch(/sliceDeg\s*>\s*2\.4/);
  });

  it('B10: HostConsoleScene.ts shares uiKit and guards shortcuts with isEditableEventTarget', () => {
    const source = readProjectFile('src/phaser/HostConsoleScene.ts');

    expect(
      source,
      'HostConsoleScene.ts must import from ./uiKit'
    ).toMatch(/import[^;]*['"][^'"]*uiKit['"]/);

    const keyboardSetup = extractMethodBody(source, 'setupKeyboard');
    expect(keyboardSetup, 'HostConsoleScene.setupKeyboard must exist').not.toBeNull();
    expect(
      keyboardSetup!,
      'keyboard shortcuts must bail out through isEditableEventTarget before hijacking keys'
    ).toMatch(/isEditableEventTarget/);
  });

  it('B9/B11: HostMenuOverlay.ts shares uiKit, destroys children safely and honours reduced motion', () => {
    const source = readProjectFile('src/phaser/HostMenuOverlay.ts');

    expect(source, 'HostMenuOverlay.ts must import from ./uiKit').toMatch(
      /import[^;]*['"][^'"]*uiKit['"]/
    );
    expect(source, 'HostMenuOverlay.ts must reuse destroyChildrenSafely').toMatch(
      /destroyChildrenSafely\s*\(/
    );
    expect(source, 'HostMenuOverlay.ts must reuse isReducedMotionPreferred').toMatch(
      /isReducedMotionPreferred\s*\(/
    );
  });

  it('C7: PhaserStage.tsx and HostConsoleStage.tsx keep antialias inside render: {}', () => {
    for (const file of ['src/components/PhaserStage.tsx', 'src/components/HostConsoleStage.tsx']) {
      const source = readProjectFile(file);
      const config = extractPhaserGameConfig(source);

      expect(config, `${file} must build a Phaser.Game config object`).not.toBeNull();
      expect(
        stripRenderBlock(config!),
        `${file} must not set a dead top-level antialias outside render: {}`
      ).not.toMatch(/\bantialias\s*:/);
    }
  });

  it('C7: PhaserStage.tsx and HostConsoleStage.tsx recover from webglcontextlost', () => {
    for (const file of ['src/components/PhaserStage.tsx', 'src/components/HostConsoleStage.tsx']) {
      const source = readProjectFile(file);

      expect(source, `${file} must listen for webglcontextlost`).toMatch(/webglcontextlost/);
      expect(source, `${file} must attach the context-loss handler to an event target`).toMatch(
        /addEventListener\s*\(\s*['"]webglcontextlost['"]/
      );
    }
  });

  it('C7: PhaserStage.tsx and HostConsoleStage.tsx guard async onReady with a cancelled flag', () => {
    for (const file of ['src/components/PhaserStage.tsx', 'src/components/HostConsoleStage.tsx']) {
      const source = readProjectFile(file);

      expect(
        source,
        `${file} must mark its effect as cancelled before calling onReady`
      ).toMatch(/cancell?ed\s*=\s*true/i);
    }
  });
});

// ===========================================================================
// B2, B3 — App.tsx data-loss and draft-persistence fixes
// ===========================================================================

describe('Suite W0-C3: App saved-game data-loss contracts', () => {
  beforeEach(resetShell);

  it('B2: editing a pack launched from Saved Games never overwrites the pack edited before it', () => {
    const alpha = savePackToLibrary({ ...SAMPLE_PACKS[0].pack, title: 'Pack Alpha' });
    const beta = savePackToLibrary({ ...SAMPLE_PACKS[0].pack, title: 'Pack Beta' });
    const alphaId = alpha.entry.id;
    expect(beta.entry.id).not.toBe(alphaId);

    render(<App />);

    // 1. Open Pack Alpha in Edit and Save it: the app now tracks Alpha's entry.
    selectSavedPack('Pack Alpha');
    editSavedPack('Pack Alpha');
    expect(titleInput().value).toBe('Pack Alpha');
    stepWizardToSaveStep();
    fireEvent.click(screen.getByRole('button', { name: /save game/i }));

    expect(
      readSavedEntries().filter((entry) => entry.id === alphaId),
      'editing Pack Alpha must not duplicate or drop its entry'
    ).toHaveLength(1);

    // 2. In Saved Games pick Pack Beta and play it right here.
    selectSavedPack('Pack Beta');
    fireEvent.click(screen.getByRole('button', { name: /play here/i }));
    expect(screen.getByTestId('mock-phaser-stage')).toBeInTheDocument();

    // 3. Leave Play for the wizard and rename the show that is loaded.
    fireEvent.click(screen.getByTestId('mock-back-to-create'));
    expect(titleInput().value).toBe('Pack Beta');
    fireEvent.change(titleInput(), { target: { value: 'Pack Beta Edited' } });
    stepWizardToSaveStep();
    fireEvent.click(screen.getByRole('button', { name: /save game/i }));

    // 4. Pack Alpha must still be exactly what the teacher saved.
    const stored = readSavedEntries();
    const alphaEntry = stored.find((entry) => entry.id === alphaId);
    expect(
      alphaEntry,
      'Pack Alpha must still be in the saved library after editing the pack played from Saved Games'
    ).toBeTruthy();
    expect(
      alphaEntry!.pack.title,
      'Pack Alpha must not be overwritten by an edit that started from Pack Beta'
    ).toBe('Pack Alpha');
    expect(
      stored.some((entry) => entry.pack.title === 'Pack Beta Edited'),
      'the edited show must land in its own saved entry'
    ).toBe(true);
  });

  it('B3: wizard typing is persisted as a draft before Save Game is pressed', () => {
    render(<App />);

    expect(localStorage.getItem(SAVED_PACKS_STORAGE_KEY), 'no game may be saved yet').toBeNull();

    fireEvent.click(createGameButton());
    fireEvent.change(titleInput(), { target: { value: 'Unsaved Wizard Lesson' } });

    const draft = localStorage.getItem(DRAFT_STORAGE_KEY);
    expect(
      draft,
      'the wizard draft must be persisted under classroom_wof_pack_draft_v1'
    ).toBeTruthy();
    expect(draft!, 'the draft must carry the title being typed').toContain('Unsaved Wizard Lesson');

    expect(
      localStorage.getItem(SAVED_PACKS_STORAGE_KEY),
      'a draft is not a saved game until Save Game is pressed'
    ).toBeNull();
  });
});

// ===========================================================================
// B14 — Settings vowel-cost typing
// ===========================================================================

describe('Suite W0-C4: Settings vowel-cost typing contract', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  function renderSettings(overrides: Partial<AppSettings> = {}) {
    const onUpdateSettings = vi.fn();

    render(
      <SettingsPanel
        settings={{ ...DEFAULT_APP_SETTINGS, defaultVowelCost: 150, ...overrides }}
        externalDisplayConnected={false}
        savedPackCount={2}
        onUpdateSettings={onUpdateSettings}
        onResetSettings={vi.fn()}
        onExportAllSavedPacks={vi.fn()}
      />
    );

    const input = screen.getByLabelText(/default vowel cost/i) as HTMLInputElement;
    return { onUpdateSettings, input };
  }

  it('B14: typing "1" shows "1" and does not snap to the 50 minimum', () => {
    const { onUpdateSettings, input } = renderSettings();

    fireEvent.change(input, { target: { value: '1' } });

    expect(input.value, 'the field must let the teacher keep typing "1"').toBe('1');
    expect(
      onUpdateSettings,
      'the 50-point minimum must not be committed while the teacher is still typing'
    ).not.toHaveBeenCalledWith({ defaultVowelCost: 50 });
  });

  it('B14: a complete in-range value commits on change', () => {
    const { onUpdateSettings, input } = renderSettings();

    fireEvent.change(input, { target: { value: '175' } });

    expect(onUpdateSettings).toHaveBeenCalledWith({ defaultVowelCost: 175 });
  });

  it('B14: an out-of-range value is clamped to 50 and committed on blur', () => {
    const { onUpdateSettings, input } = renderSettings();

    fireEvent.change(input, { target: { value: '12' } });
    fireEvent.blur(input);

    expect(onUpdateSettings).toHaveBeenCalledWith({ defaultVowelCost: 50 });
  });
});

// ===========================================================================
// B10 — TutorialDemoPanel keyboard guard
// ===========================================================================

describe('Suite W0-C5: Tutorial demo keyboard guard', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('B10: Tab on a focused demo button keeps native focus traversal', () => {
    render(<TutorialDemoPanel onExitDemo={vi.fn()} soundEnabled={true} />);

    fireEvent.click(screen.getByRole('button', { name: /start demo round/i }));

    const exitButtons = screen.queryAllByRole('button', { name: /exit demo/i });
    expect(exitButtons.length, 'the running demo must offer Exit Demo').toBeGreaterThan(0);

    const exitButton = exitButtons[0];
    exitButton.focus();
    expect(document.activeElement).toBe(exitButton);

    const tabEvent = new KeyboardEvent('keydown', {
      key: 'Tab',
      code: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    exitButton.dispatchEvent(tabEvent);

    expect(
      tabEvent.defaultPrevented,
      'Tab on a focused button must not be hijacked by the stage swing shortcut'
    ).toBe(false);
  });
});

// ===========================================================================
// B1, B15 — CI, release signing, chunk splitting, test type-checking
// ===========================================================================

describe('Suite W0-C6: CI, release signing and build hardening contracts', () => {
  it('B1: android/app/build.gradle defines a release signingConfig fed by keystore env vars', () => {
    const gradle = readProjectFile('android/app/build.gradle');
    const signingConfigs = extractBlockAfter(gradle, /signingConfigs\s*\{/);

    expect(signingConfigs, 'android/app/build.gradle must define signingConfigs { ... }').not.toBeNull();
    expect(signingConfigs!, 'signingConfigs must declare a release config').toMatch(
      /\brelease\s*\{/
    );
    expect(signingConfigs!, 'the release config must set storeFile').toMatch(/storeFile/);
    expect(signingConfigs!, 'the release config must set storePassword').toMatch(/storePassword/);
    expect(signingConfigs!, 'the release config must set keyAlias').toMatch(/keyAlias/);
    expect(signingConfigs!, 'the release config must set keyPassword').toMatch(/keyPassword/);

    const envReads = signingConfigs!.match(/System\.getenv\(/g) ?? [];
    expect(
      envReads.length,
      'keystore credentials must come from environment variables, never from the repo'
    ).toBeGreaterThanOrEqual(2);

    expect(
      gradle,
      'the release build type must use signingConfigs.release'
    ).toMatch(/signingConfig\s*=?\s*signingConfigs\.release/);
  });

  it('B1/B15: build-apk.yml runs the test suite and supports release signing', () => {
    const workflow = readProjectFile('.github/workflows/build-apk.yml');

    const testIndex = firstIndexOf(workflow, ['npm test', 'npm run test', 'npx vitest', 'vitest run']);
    expect(
      testIndex,
      'build-apk.yml must run the Vitest suite before producing an APK'
    ).toBeGreaterThanOrEqual(0);

    expect(
      workflow,
      'build-apk.yml must read keystore material from repository secrets'
    ).toMatch(
      /secrets\.[A-Za-z0-9_]*(KEYSTORE|STORE_FILE|STORE_PASSWORD|KEY_ALIAS|KEY_PASSWORD|SIGNING)[A-Za-z0-9_]*/
    );
    expect(
      workflow,
      'build-apk.yml must build the signed release variant when the secrets are present'
    ).toMatch(/assembleRelease|bundleRelease/);
  });

  it('B15: deploy-pages.yml installs with npm ci and tests before deploying', () => {
    const workflow = readProjectFile('.github/workflows/deploy-pages.yml');

    expect(workflow, 'deploy-pages.yml must use npm ci').toMatch(/\bnpm ci\b/);
    expect(workflow, 'deploy-pages.yml must not use npm install').not.toMatch(/\bnpm install\b/);

    const testIndex = firstIndexOf(workflow, ['npm test', 'npm run test', 'npx vitest', 'vitest run']);
    expect(testIndex, 'deploy-pages.yml must run the test suite').toBeGreaterThanOrEqual(0);

    const buildIndex = workflow.indexOf('npm run build');
    expect(buildIndex, 'deploy-pages.yml must build the site').toBeGreaterThanOrEqual(0);
    expect(testIndex, 'tests must run before the deploy build').toBeLessThan(buildIndex);
  });

  it('B15: vite.config.ts splits Phaser into its own vendor chunk', () => {
    const viteConfig = readProjectFile('vite.config.ts');

    const manualChunksIndex = viteConfig.indexOf('manualChunks');
    expect(manualChunksIndex, 'vite.config.ts must define manualChunks').toBeGreaterThanOrEqual(0);

    const manualChunksRegion = viteConfig.slice(manualChunksIndex, manualChunksIndex + 1200);
    expect(
      manualChunksRegion,
      'manualChunks must route Phaser into a dedicated vendor chunk'
    ).toMatch(/phaser/i);
  });

  it('B15: tsconfig.json type-checks the tests directory', () => {
    const tsconfig = readProjectFile('tsconfig.json');
    const include = /["']include["']\s*:\s*\[([\s\S]*?)\]/.exec(tsconfig);

    expect(include, 'tsconfig.json must declare an include array').not.toBeNull();
    expect(
      include![1],
      'tsconfig.json include must contain "tests" so npm run lint type-checks every test'
    ).toMatch(/["']tests["']/);
  });
});
