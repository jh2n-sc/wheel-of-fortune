import fs from 'node:fs';
import path from 'node:path';
import React, { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { CreatePanel as CreatePanelSource } from '../src/components/CreatePanel';
import {
  CLASSIC_ELEMENTARY_WEDGES,
  PRESCHOOL_FRIENDLY_WEDGES,
  SAMPLE_PACKS,
  STAGE_THEMES,
} from '../src/data/presets';
import type { GamePack } from '../src/types/gamePack';

const ROOT_DIR = path.resolve(__dirname, '..');
const CREATE_PANEL_PATH = path.join(ROOT_DIR, 'src/components/CreatePanel.tsx');
const INDEX_CSS_PATH = path.join(ROOT_DIR, 'src/index.css');

interface CreatePanelProps {
  pack: GamePack;
  mode?: 'create' | 'edit';
  onChangePack: (next: GamePack) => void;
  onSaveGame: (pack: GamePack) => void;
  onSaveAndPlay?: (pack: GamePack) => void;
  onCancel: () => void;
}

// v1 CreatePanel still ships the old prop surface; cast keeps the v2.0 contract type-safe.
const CreatePanel = CreatePanelSource as unknown as React.FC<CreatePanelProps>;

type PackHandler = (pack: GamePack) => void;

function clonePack(pack: GamePack = SAMPLE_PACKS[0].pack): GamePack {
  return JSON.parse(JSON.stringify(pack)) as GamePack;
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderWizard(
  initialPack: GamePack = SAMPLE_PACKS[0].pack,
  mode: 'create' | 'edit' = 'create'
) {
  const onSaveGame = vi.fn<PackHandler>();
  const onSaveAndPlay = vi.fn<PackHandler>();
  const onCancel = vi.fn<() => void>();
  const latest: { pack: GamePack } = { pack: clonePack(initialPack) };

  const Harness: React.FC = () => {
    const [pack, setPack] = useState<GamePack>(latest.pack);
    return (
      <CreatePanel
        pack={pack}
        mode={mode}
        onChangePack={(next) => {
          latest.pack = next;
          setPack(next);
        }}
        onSaveGame={onSaveGame}
        onSaveAndPlay={onSaveAndPlay}
        onCancel={onCancel}
      />
    );
  };

  const utils = render(<Harness />);
  return {
    ...utils,
    getPack: () => latest.pack,
    onSaveGame,
    onSaveAndPlay,
    onCancel,
  };
}

function wizardText(container: HTMLElement) {
  return (container.textContent ?? '').replace(/\s+/g, ' ');
}

function buttonLabel(button: HTMLElement) {
  return (button.getAttribute('aria-label') ?? button.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function expectStep(container: HTMLElement, step: number) {
  expect(wizardText(container), `Expected a "Step ${step} of 4" indicator`).toMatch(
    new RegExp(`Step ${step} of 4`, 'i')
  );
}

function clickNext() {
  fireEvent.click(screen.getByRole('button', { name: /next/i }));
}

function clickBack() {
  // "backdrop" text on theme cards also matches /back/, so prefer the shortest matching label.
  const candidates = screen
    .getAllByRole('button')
    .filter((button) => /back/i.test(buttonLabel(button)))
    .sort((a, b) => buttonLabel(a).length - buttonLabel(b).length);
  expect(candidates.length, 'Expected a Back navigation button').toBeGreaterThan(0);
  fireEvent.click(candidates[0]);
}

function clickStepper(stepName: RegExp) {
  const match = screen.getAllByRole('button').find((button) => {
    const label = buttonLabel(button);
    return stepName.test(label) && !/^(next|back|continue|previous|save|cancel)/i.test(label);
  });
  expect(match, `Expected an interactive stepper button matching ${stepName}`).toBeTruthy();
  fireEvent.click(match!);
}

function agePresetButton(label: RegExp) {
  const candidates = screen
    .getAllByRole('button')
    .filter((button) => label.test(buttonLabel(button)));
  // Quick-start cards repeat preset words in their captions; age presets spell out "Ages".
  const withAges = candidates.filter((button) => /ages?/i.test(buttonLabel(button)));
  const pool =
    withAges.length > 0
      ? withAges
      : candidates.filter((button) => !/[:·]/.test(buttonLabel(button)));
  expect(pool.length, `Expected an age preset button matching ${label}`).toBeGreaterThan(0);
  return pool[0];
}

function themeButton(themeName: string) {
  const pattern = new RegExp(escapeRegex(themeName), 'i');
  const candidates = screen
    .getAllByRole('button')
    .filter((button) => pattern.test(buttonLabel(button)));
  expect(candidates.length, `Expected a stage theme button for "${themeName}"`).toBeGreaterThan(0);
  // Quick-start cards also mention the theme name, so prefer the label that starts with it.
  const anchored = candidates.find((button) =>
    new RegExp(`^${escapeRegex(themeName)}`, 'i').test(buttonLabel(button))
  );
  return (
    anchored ?? [...candidates].sort((a, b) => buttonLabel(a).length - buttonLabel(b).length)[0]
  );
}

function ruleToggle(name: RegExp) {
  const element = screen.queryByRole('checkbox', { name }) ?? screen.queryByRole('switch', { name });
  expect(element, `Expected a rule toggle matching ${name}`).toBeTruthy();
  return element as HTMLInputElement;
}

function isToggleOn(element: HTMLElement) {
  const input = element as HTMLInputElement;
  if (typeof input.checked === 'boolean') {
    return input.checked;
  }
  return element.getAttribute('aria-checked') === 'true';
}

function findMiniBoard(container: HTMLElement) {
  return container.querySelector<HTMLElement>(
    '[data-testid="mini-board"], [data-testid="mini-tv-board"], [data-testid="puzzle-board"], [aria-label*="board" i], [aria-label*="mini tv" i]'
  );
}

function findSummaryStrip(container: HTMLElement) {
  return container.querySelector<HTMLElement>(
    '[data-testid*="summary" i], [aria-label*="summary" i]'
  );
}

function statusText() {
  return screen
    .queryAllByRole('status')
    .map((element) => element.textContent ?? '')
    .join(' ');
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('Wave 0-B1: CreatePanel v2.0 Light-Mode 4-Step Create Game Wizard Contract', () => {
  describe('1. Mobile-native CSS shell & Light Mode surfaces', () => {
    it('1.1: src/index.css preserves tap highlight, text-size-adjust, overscroll, touch-action, 16px inputs, and control-only user-select', () => {
      const css = fs.readFileSync(INDEX_CSS_PATH, 'utf8');

      expect(css).toContain('-webkit-tap-highlight-color: transparent');
      expect(css).toContain('-webkit-text-size-adjust: 100%');
      expect(css).toContain('overscroll-behavior: none');
      expect(css).toContain('touch-action: manipulation');
      // Inputs must stay at 16px so mobile browsers never auto-zoom on focus.
      expect(css).toMatch(/input[\s\S]*font-size:\s*(16px|1rem)/i);
      // Long-press selection is disabled on controls only, never on the whole body.
      expect(css).toMatch(/button[\s\S]*user-select:\s*none/i);
      expect(css).not.toMatch(/body\s*\{[^}]*user-select:\s*none/i);
    });

    it('1.2: CreatePanel is light-first (bg-white / bg-slate-50 paired with dark:) with safe-area bottom padding and touch polish', () => {
      const { container } = renderWizard();
      const source = fs.readFileSync(CREATE_PANEL_PATH, 'utf8');
      // jsdom discards env() from inline style attributes, so accept the class-based or inline form.
      expect(container.innerHTML + source).toContain('env(safe-area-inset-bottom)');

      const surfaces = Array.from(container.querySelectorAll('[class]')).filter((element) =>
        /\b(bg-white|bg-slate-50)\b/.test(element.getAttribute('class') ?? '')
      );
      expect(
        surfaces.length,
        'CreatePanel should render light mode surfaces (bg-white or bg-slate-50) by default'
      ).toBeGreaterThan(0);
      expect(
        surfaces.some((element) =>
          /\bdark:(bg|from|via|to|border|text)-/.test(element.getAttribute('class') ?? '')
        ),
        'Light mode surfaces must be paired with dark: variant classes'
      ).toBe(true);

      const primaryButton = screen.getByRole('button', { name: /next/i });
      expect(primaryButton.className).toContain('touch-manipulation');
      expect(primaryButton.className).toContain('select-none');
      expect(primaryButton.className).toMatch(/active:scale-/);

      expect(source).toMatch(/\bbg-white\b/);
      expect(source).toMatch(/\bdark:/);
    });
  });

  describe('2. TC-WIZ-01: Four-step sequence and navigation', () => {
    it('TC-WIZ-01: renders Step 1 of 4 first, advances Step 1 → 2 → 3 → 4 with Next, and steps back with Back', () => {
      const { container } = renderWizard();

      expectStep(container, 1);
      expect(wizardText(container)).toMatch(/show & theme/i);

      clickNext();
      expectStep(container, 2);
      expect(wizardText(container)).toMatch(/teams & rules/i);

      clickNext();
      expectStep(container, 3);
      expect(wizardText(container)).toMatch(/puzzle rounds/i);

      clickNext();
      expectStep(container, 4);
      expect(wizardText(container)).toMatch(/wheel builder/i);

      clickBack();
      expectStep(container, 3);
      clickBack();
      expectStep(container, 2);
      clickBack();
      expectStep(container, 1);
    });

    it('TC-WIZ-01b: mode="edit" renders the Edit Game heading and lets the user jump steps through the stepper', () => {
      const { container } = renderWizard(SAMPLE_PACKS[0].pack, 'edit');

      expect(wizardText(container)).toMatch(/edit game/i);
      expect(wizardText(container)).not.toMatch(/create new game/i);
      expectStep(container, 1);

      clickStepper(/puzzle rounds/i);
      expectStep(container, 3);

      clickStepper(/wheel builder/i);
      expectStep(container, 4);
    });
  });

  describe('3. TC-WIZ-02: Step 1 — Show & Theme', () => {
    it('TC-WIZ-02: quick-start prefill, #pack-title editing, age presets, and illustrated TV stage theme selection', () => {
      const { container, getPack } = renderWizard();
      const sample = SAMPLE_PACKS[1];

      fireEvent.click(
        screen.getByRole('button', { name: new RegExp(escapeRegex(sample.label), 'i') })
      );
      expect(getPack().title).toBe(sample.pack.title);
      expect(getPack().puzzles.map((puzzle) => puzzle.phrase)).toEqual(
        sample.pack.puzzles.map((puzzle) => puzzle.phrase)
      );
      expect(statusText()).toMatch(new RegExp(escapeRegex(sample.pack.title), 'i'));

      const titleInput = container.querySelector<HTMLInputElement>('#pack-title');
      expect(titleInput, 'Step 1 must expose the TV marquee title input as #pack-title').toBeTruthy();
      fireEvent.change(titleInput!, { target: { value: 'Friday Phonics Finale' } });
      expect(getPack().title).toBe('Friday Phonics Finale');

      fireEvent.click(agePresetButton(/preschool/i));
      expect(getPack().ageLevel).toBe('preschool');
      expect(getPack().autoRevealFirstLetter).toBe(true);

      fireEvent.click(agePresetButton(/grades 1[–-]2/i));
      expect(getPack().ageLevel).toBe('early-elementary');
      expect(getPack().autoRevealFirstLetter).toBe(false);

      fireEvent.click(agePresetButton(/grades 3[–-]5/i));
      expect(getPack().ageLevel).toBe('elementary');
      expect(getPack().autoRevealFirstLetter).toBe(false);

      fireEvent.click(themeButton(STAGE_THEMES.space.name));
      expect(getPack().theme).toBe('space');
    });
  });

  describe('4. TC-WIZ-03: Step 2 — Teams & Rules', () => {
    it('TC-WIZ-03: manages 1–4 teams with name editing and wires the classroom rule toggles', () => {
      const { container, getPack } = renderWizard();

      clickNext();
      expectStep(container, 2);

      const addTeamButton = screen.getByRole('button', { name: /add team/i });
      while (getPack().teams.length < 4) {
        fireEvent.click(addTeamButton);
      }
      expect(getPack().teams).toHaveLength(4);
      expect(addTeamButton, 'Add Team must disable at the 4-team cap').toBeDisabled();

      fireEvent.change(screen.getByDisplayValue(getPack().teams[0].name), {
        target: { value: 'Golden Owls' },
      });
      expect(getPack().teams[0].name).toBe('Golden Owls');

      while (getPack().teams.length > 1) {
        const lastTeam = getPack().teams[getPack().teams.length - 1];
        fireEvent.click(
          screen.getByRole('button', {
            name: new RegExp(`remove ${escapeRegex(lastTeam.name)}`, 'i'),
          })
        );
      }
      expect(getPack().teams).toHaveLength(1);
      expect(
        screen.getByRole('button', {
          name: new RegExp(`remove ${escapeRegex(getPack().teams[0].name)}`, 'i'),
        }),
        'Remove team must disable at the 1-team floor'
      ).toBeDisabled();

      const vowelCostInput = container.querySelector<HTMLInputElement>('#vowel-cost');
      expect(vowelCostInput, 'Step 2 must expose the vowel cost input as #vowel-cost').toBeTruthy();
      expect(vowelCostInput!.type).toBe('number');
      fireEvent.change(vowelCostInput!, { target: { value: '250' } });
      expect(getPack().vowelCost).toBe(250);

      const paidVowels = ruleToggle(/paid vowels/i);
      expect(isToggleOn(paidVowels)).toBe(!getPack().freeVowels);
      fireEvent.click(paidVowels);
      expect(getPack().freeVowels).toBe(true);

      const autoReveal = ruleToggle(/auto-reveal first letter/i);
      const showAutoRevealBefore = getPack().autoRevealFirstLetter;
      fireEvent.click(autoReveal);
      expect(getPack().autoRevealFirstLetter).toBe(!showAutoRevealBefore);

      const showClue = ruleToggle(/show teacher clue on tv/i);
      const showClueBefore = getPack().showClueByDefault;
      fireEvent.click(showClue);
      expect(getPack().showClueByDefault).toBe(!showClueBefore);
    });
  });

  describe('5. TC-WIZ-04: Step 3 — Puzzle Rounds & validation gate', () => {
    it('TC-WIZ-04: adds a round, uppercase-sanitizes the phrase, updates the mini board, reorders, and deletes down to 1', () => {
      const { container, getPack } = renderWizard();

      clickNext();
      clickNext();
      expectStep(container, 3);

      const startingRounds = getPack().puzzles.length;
      fireEvent.click(screen.getByRole('button', { name: /add (puzzle )?round/i }));
      expect(getPack().puzzles).toHaveLength(startingRounds + 1);

      fireEvent.change(screen.getByDisplayValue(getPack().puzzles[0].phrase), {
        target: { value: 'super cat!@#' },
      });
      expect(getPack().puzzles[0].phrase).toBe('SUPER CAT!');

      const miniBoard = findMiniBoard(container);
      expect(
        miniBoard,
        'Step 3 must render a live mini board preview (data-testid="mini-board" or aria-label containing "board")'
      ).toBeTruthy();
      expect((miniBoard!.textContent ?? '').toUpperCase().replace(/[^A-Z]/g, '')).toContain(
        'SUPERCAT'
      );

      const orderBefore = getPack().puzzles.map((puzzle) => puzzle.id);
      fireEvent.click(screen.getAllByRole('button', { name: /move\b.*\bdown/i })[0]);
      expect(getPack().puzzles.map((puzzle) => puzzle.id)).toEqual([
        orderBefore[1],
        orderBefore[0],
        ...orderBefore.slice(2),
      ]);

      while (getPack().puzzles.length > 1) {
        const deleteButtons = screen.getAllByRole('button', { name: /delete round/i });
        fireEvent.click(deleteButtons[deleteButtons.length - 1]);
      }
      expect(getPack().puzzles).toHaveLength(1);
      expect(
        screen.getByRole('button', { name: /delete round/i }),
        'Delete round must disable at the 1-round floor'
      ).toBeDisabled();
    });

    it('TC-WIZ-04b: blocks Step 3 → Step 4 and raises role="alert" when no puzzle contains an A–Z letter', () => {
      const pack = clonePack();
      pack.puzzles = [{ id: 'letters-free', category: 'None', phrase: '!!!', clue: '' }];
      const { container, getPack } = renderWizard(pack);

      clickNext();
      clickNext();
      expectStep(container, 3);

      clickNext();
      expectStep(container, 3);
      expect(wizardText(container)).not.toMatch(/Step 4 of 4/i);

      const alert = screen.getByRole('alert');
      expect(alert).toBeInTheDocument();
      expect(alert.textContent ?? '').toMatch(/letter|at least one|puzzle|round/i);
      expect(getPack().puzzles).toHaveLength(1);
    });
  });

  describe('6. TC-WIZ-05: Step 4 — Wheel Builder & automatic in-app save', () => {
    it('TC-WIZ-05: renders the live SVG wheel, presets, 6–16 slice bounds, and the final summary strip', () => {
      const { container, getPack } = renderWizard();

      clickNext();
      clickNext();
      clickNext();
      expectStep(container, 4);

      const wheel = screen.getByRole('img', { name: /wheel/i });
      expect(wheel.tagName.toLowerCase()).toBe('svg');
      expect(wheel.querySelectorAll('path')).toHaveLength(getPack().wedges.length);

      fireEvent.click(screen.getByRole('button', { name: /preschool preset/i }));
      expect(getPack().wedges.map((wedge) => wedge.label)).toEqual(
        PRESCHOOL_FRIENDLY_WEDGES.map((wedge) => wedge.label)
      );
      expect(wheel.querySelectorAll('path')).toHaveLength(PRESCHOOL_FRIENDLY_WEDGES.length);

      fireEvent.click(screen.getByRole('button', { name: /classic preset/i }));
      expect(getPack().wedges.map((wedge) => wedge.label)).toEqual(
        CLASSIC_ELEMENTARY_WEDGES.map((wedge) => wedge.label)
      );

      const addSliceButton = screen.getByRole('button', { name: /add slice/i });
      while (getPack().wedges.length < 16) {
        fireEvent.click(addSliceButton);
      }
      expect(getPack().wedges).toHaveLength(16);
      expect(addSliceButton, 'Add slice must disable at the 16-slice cap').toBeDisabled();
      expect(wheel.querySelectorAll('path')).toHaveLength(16);

      while (getPack().wedges.length > 6) {
        const removeButtons = screen.getAllByRole('button', { name: /remove (wheel )?slice/i });
        fireEvent.click(removeButtons[removeButtons.length - 1]);
      }
      expect(getPack().wedges).toHaveLength(6);
      expect(
        screen.getAllByRole('button', { name: /remove (wheel )?slice/i })[0],
        'Remove wheel slice must disable at the 6-slice floor'
      ).toBeDisabled();
      expect(wheel.querySelectorAll('path')).toHaveLength(6);

      const summary = findSummaryStrip(container);
      expect(
        summary,
        'Step 4 must render the final review strip (data-testid="wizard-summary" or aria-label containing "summary")'
      ).toBeTruthy();
      expect(summary!).toHaveTextContent(new RegExp(`${getPack().teams.length}\\s*teams?`, 'i'));
      expect(summary!).toHaveTextContent(new RegExp(`${getPack().puzzles.length}\\s*puzzles?`, 'i'));
      expect(summary!).toHaveTextContent(new RegExp(`${getPack().wedges.length}\\s*wheel\\s*slices?`, 'i'));
    });

    it('TC-WIZ-05b: Save Game hands sanitized valid puzzles to onSaveGame and never triggers a .json download', () => {
      const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
      const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
      const anchorClick = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => {});

      const pack = clonePack();
      pack.puzzles = [
        { id: 'typed', category: 'Animals', phrase: 'happy dog', clue: 'Wags its tail' },
        { id: 'keep', category: 'Fruit', phrase: 'RED APPLE', clue: 'A crunchy snack' },
        { id: 'blank', category: 'Blank', phrase: '   ', clue: '' },
      ];
      const { container, onSaveGame } = renderWizard(pack);

      clickNext();
      clickNext();
      clickNext();
      expectStep(container, 4);

      expect(screen.queryByRole('button', { name: /save\s*\.json/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /open\s*\.json/i })).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: /save game/i }));

      expect(onSaveGame).toHaveBeenCalledTimes(1);
      const saved = onSaveGame.mock.calls[0][0];
      expect(saved.puzzles.map((puzzle) => puzzle.phrase)).toEqual(['HAPPY DOG', 'RED APPLE']);
      expect(saved.puzzles.every((puzzle) => /[A-Z]/.test(puzzle.phrase))).toBe(true);
      expect(createObjectURL).not.toHaveBeenCalled();
      expect(revokeObjectURL).not.toHaveBeenCalled();
      expect(anchorClick).not.toHaveBeenCalled();
    });
  });

  describe('7. TC-WIZ-06: Cancel safety', () => {
    it('TC-WIZ-06: Cancel calls onCancel only and never saves the game', () => {
      const { onCancel, onSaveGame, onSaveAndPlay } = renderWizard();

      fireEvent.click(screen.getByRole('button', { name: /cancel|saved games/i }));

      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(onSaveGame).not.toHaveBeenCalled();
      expect(onSaveAndPlay).not.toHaveBeenCalled();
    });
  });
});
