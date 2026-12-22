import fs from 'node:fs';
import path from 'node:path';
import React, { useState } from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { CreatePanel } from '../src/components/CreatePanel';
import { SAMPLE_PACKS, STAGE_THEMES } from '../src/data/presets';
import type { GamePack } from '../src/types/gamePack';

const ROOT_DIR = path.resolve(__dirname, '..');

function clonePack(pack: GamePack = SAMPLE_PACKS[0].pack): GamePack {
  return JSON.parse(JSON.stringify(pack)) as GamePack;
}

interface HarnessProps {
  initialPack?: GamePack;
  onPlayPack?: (pack: GamePack) => void;
  onPackUpdated?: (pack: GamePack) => void;
}

const CreatePanelHarness: React.FC<HarnessProps> = ({
  initialPack,
  onPlayPack = vi.fn(),
  onPackUpdated,
}) => {
  const [pack, setPack] = useState<GamePack>(() => clonePack(initialPack));
  return (
    <CreatePanel
      pack={pack}
      onChangePack={(next) => {
        setPack(next);
        onPackUpdated?.(next);
      }}
      onPlayPack={onPlayPack}
    />
  );
};

describe('Suite A: Create Game Studio UI & Mobile-Native Contract', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('A1 & A2: Dark-Navy Game-App Theme & Mobile-Native Platform Rules', () => {
    it('A2.1: index.html configures viewport-fit=cover, interactive-widget=resizes-content, dark theme-color, and never disables zoom', () => {
      const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
      expect(html).toContain('viewport-fit=cover');
      expect(html).toContain('interactive-widget=resizes-content');
      expect(html).not.toMatch(/user-scalable\s*=\s*no/i);
      expect(html).not.toMatch(/maximum-scale\s*=\s*1(\.0)?/i);
      expect(html).toMatch(/meta[^>]+name="theme-color"[^>]+content="#020617"/i);
    });

    it('A2.2: src/index.css enforces mobile-native tap highlight, overscroll, touch-action, control user-select, and 16px inputs', () => {
      const css = fs.readFileSync(path.join(ROOT_DIR, 'src/index.css'), 'utf8');
      expect(css).toContain('-webkit-tap-highlight-color: transparent');
      expect(css).toContain('-webkit-text-size-adjust: 100%');
      expect(css).toContain('overscroll-behavior: none');
      expect(css).toContain('touch-action: manipulation');
      // Inputs must be >= 16px (prevent mobile auto-zoom on focus)
      expect(css).toMatch(/input[\s\S]*font-size:\s*(16px|1rem)/i);
      // Controls should disable long-press text selection without disabling body selection
      expect(css).toMatch(/button[\s\S]*user-select:\s*none/i);
      expect(css).not.toMatch(/body\s*\{[^}]*user-select:\s*none/i);
    });

    it('A1.1: App.tsx renders dark-navy studio shell and dark header when Create mode is active', () => {
      const appSource = fs.readFileSync(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
      expect(appSource).toContain("activePanel === 'create'");
      expect(appSource).toContain('bg-slate-950');
      expect(appSource).toContain('bg-slate-900/95');
      expect(appSource).toContain('env(safe-area-inset-top)');
    });

    it('A1.2 & A2.3: CreatePanel uses dark-navy studio surfaces (no light form panels), gold accents, touch polish, and safe-area bottom spacing across all tabs', () => {
      const { container } = render(<CreatePanelHarness />);
      const main = container.querySelector('main');
      expect(main).toBeTruthy();

      // Safe-area bottom padding must be present on the studio shell or bottom bar
      expect(container.innerHTML).toContain('env(safe-area-inset-bottom)');

      // Check every tab for dark surfaces & zero light-mode form cards/inputs
      const tabNames = ['Show & Theme', 'Teams & Rules', 'Puzzle Rounds', 'Wheel Builder'];
      for (const tabName of tabNames) {
        const tabBtn = screen.getByRole('button', { name: new RegExp(tabName, 'i') });
        fireEvent.click(tabBtn);

        const sections = Array.from(container.querySelectorAll('section, aside'));
        expect(sections.length).toBeGreaterThan(0);
        for (const sec of sections) {
          const cls = sec.className;
          expect(cls, `Section in "${tabName}" should not use light bg-white`).not.toMatch(
            /\bbg-white\b/
          );
          expect(cls, `Section in "${tabName}" should not use light bg-slate-50`).not.toMatch(
            /\bbg-slate-50\b/
          );
        }

        const textInputs = Array.from(
          container.querySelectorAll('input[type="text"], input[type="number"], select')
        );
        for (const input of textInputs) {
          const cls = input.className;
          expect(cls, `Input in "${tabName}" should not use light bg-white`).not.toMatch(
            /\bbg-white\b/
          );
          expect(cls, `Input in "${tabName}" should use dark studio surface`).toMatch(
            /\bbg-slate-(950|900|800)\b/
          );
        }
      }

      // Tactile press feedback & mobile touch polish on action buttons
      const launchBtn = screen.getByRole('button', { name: /launch show/i });
      expect(launchBtn.className).toMatch(/active:scale-/);
      expect(launchBtn.className).toContain('touch-manipulation');
      expect(launchBtn.className).toContain('select-none');
    });
  });

  describe('A3: Full Functional Parity Across All 4 Studio Tabs', () => {
    it('A3.1: Show & Theme tab supports starter packs, title editing, age presets, and theme selection', () => {
      let latestPack = clonePack();
      render(
        <CreatePanelHarness
          initialPack={latestPack}
          onPackUpdated={(next) => {
            latestPack = next;
          }}
        />
      );

      // Quick-start pack loads and displays status toast
      const secondSample = SAMPLE_PACKS[1];
      fireEvent.click(screen.getByRole('button', { name: new RegExp(secondSample.label, 'i') }));
      expect(latestPack.title).toBe(secondSample.pack.title);
      expect(screen.getByRole('status')).toHaveTextContent(secondSample.pack.title);

      // Edit show title
      const titleInput = screen.getByLabelText(/tv marquee title/i);
      fireEvent.change(titleInput, { target: { value: 'Friday Phonics Finale' } });
      expect(latestPack.title).toBe('Friday Phonics Finale');

      // Age preset switching
      fireEvent.click(screen.getByRole('button', { name: /preschool \(ages 3/i }));
      expect(latestPack.ageLevel).toBe('preschool');
      expect(latestPack.autoRevealFirstLetter).toBe(true);

      fireEvent.click(screen.getByRole('button', { name: /grades 3–5/i }));
      expect(latestPack.ageLevel).toBe('elementary');
      expect(latestPack.autoRevealFirstLetter).toBe(false);

      // Theme switching
      const spaceThemeImg = screen.getByAltText(`${STAGE_THEMES.space.name} stage preview`);
      fireEvent.click(spaceThemeImg.closest('button')!);
      expect(latestPack.theme).toBe('space');
    });

    it('A3.2: Teams & Rules tab supports adding/editing/removing teams (bounds 1..4) and classroom rules', () => {
      let latestPack = clonePack();
      render(
        <CreatePanelHarness
          initialPack={latestPack}
          onPackUpdated={(next) => {
            latestPack = next;
          }}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /teams & rules/i }));

      // Add teams up to cap of 4
      const addTeamBtn = screen.getByRole('button', { name: /add team/i });
      while (latestPack.teams.length < 4) {
        fireEvent.click(addTeamBtn);
      }
      expect(latestPack.teams).toHaveLength(4);
      expect(addTeamBtn).toBeDisabled();

      // Edit first team name
      const firstTeamInput = screen.getByDisplayValue(latestPack.teams[0].name);
      fireEvent.change(firstTeamInput, { target: { value: 'Golden Owls' } });
      expect(latestPack.teams[0].name).toBe('Golden Owls');

      // Remove teams down to floor of 1
      while (latestPack.teams.length > 1) {
        const lastTeam = latestPack.teams[latestPack.teams.length - 1];
        fireEvent.click(screen.getByRole('button', { name: new RegExp(`remove ${lastTeam.name}`, 'i') }));
      }
      expect(latestPack.teams).toHaveLength(1);
      expect(
        screen.getByRole('button', { name: new RegExp(`remove ${latestPack.teams[0].name}`, 'i') })
      ).toBeDisabled();

      // Toggle Paid Vowels & edit Vowel Cost
      const paidVowelsCheckbox = screen.getByRole('checkbox', { name: /paid vowels/i });
      if (!(paidVowelsCheckbox as HTMLInputElement).checked) {
        fireEvent.click(paidVowelsCheckbox);
      }
      expect(latestPack.freeVowels).toBe(false);
      const vowelCostInput = screen.getByLabelText(/vowel cost/i);
      fireEvent.change(vowelCostInput, { target: { value: '250' } });
      expect(latestPack.vowelCost).toBe(250);

      // Toggle Auto-Reveal & Show Clue
      const prevAutoReveal = latestPack.autoRevealFirstLetter;
      fireEvent.click(screen.getByRole('checkbox', { name: /auto-reveal first letter/i }));
      expect(latestPack.autoRevealFirstLetter).toBe(!prevAutoReveal);

      const prevShowClue = latestPack.showClueByDefault;
      fireEvent.click(screen.getByRole('checkbox', { name: /show teacher clue on tv/i }));
      expect(latestPack.showClueByDefault).toBe(!prevShowClue);
    });

    it('A3.3: Puzzle Rounds tab supports add, edit + phrase sanitization, live mini board preview, reorder, and delete floor', () => {
      let latestPack = clonePack();
      latestPack.puzzles = [
        { id: 'p1', category: 'Animal', phrase: 'HAPPY DOG', clue: 'Wags tail' },
        { id: 'p2', category: 'Space', phrase: 'BIG MOON', clue: 'Shines at night' },
      ];
      render(
        <CreatePanelHarness
          initialPack={latestPack}
          onPackUpdated={(next) => {
            latestPack = next;
          }}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /puzzle rounds/i }));

      // Add a round
      fireEvent.click(screen.getByRole('button', { name: /add puzzle round/i }));
      expect(latestPack.puzzles).toHaveLength(3);

      // Edit first puzzle phrase with lowercase & invalid symbols -> uppercased & sanitized
      const phraseInput = screen.getByDisplayValue('HAPPY DOG');
      fireEvent.change(phraseInput, { target: { value: 'super cat!@#' } });
      expect(latestPack.puzzles[0].phrase).toBe('SUPER CAT!');

      // Reorder: move first round down
      const moveDownBtns = screen.getAllByRole('button', { name: /move round down/i });
      fireEvent.click(moveDownBtns[0]);
      expect(latestPack.puzzles[0].id).toBe('p2');
      expect(latestPack.puzzles[1].id).toBe('p1');

      // Delete down to 1 round -> remaining delete button disabled
      while (latestPack.puzzles.length > 1) {
        const delBtns = screen.getAllByRole('button', { name: /delete round/i });
        fireEvent.click(delBtns[delBtns.length - 1]);
      }
      expect(latestPack.puzzles).toHaveLength(1);
      expect(screen.getByRole('button', { name: /delete round/i })).toBeDisabled();
    });

    it('A3.4: Wheel Builder tab renders live SVG wheel slices, supports presets, add/edit/delete within 6..16 bounds', () => {
      let latestPack = clonePack();
      render(
        <CreatePanelHarness
          initialPack={latestPack}
          onPackUpdated={(next) => {
            latestPack = next;
          }}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /wheel builder/i }));

      const svg = screen.getByRole('img', { name: /live preview/i });
      expect(svg.querySelectorAll('path')).toHaveLength(latestPack.wedges.length);

      // Apply Classic Preset
      fireEvent.click(screen.getByRole('button', { name: /classic preset/i }));
      expect(screen.getByRole('status')).toHaveTextContent(/classic/i);
      expect(svg.querySelectorAll('path')).toHaveLength(latestPack.wedges.length);

      // Add slices up to 16
      const addSliceBtn = screen.getByRole('button', { name: /add slice/i });
      while (latestPack.wedges.length < 16) {
        fireEvent.click(addSliceBtn);
      }
      expect(latestPack.wedges).toHaveLength(16);
      expect(addSliceBtn).toBeDisabled();
      expect(svg.querySelectorAll('path')).toHaveLength(16);

      // Delete slices down to 6
      while (latestPack.wedges.length > 6) {
        const removeBtns = screen.getAllByRole('button', { name: /remove wheel slice/i });
        fireEvent.click(removeBtns[removeBtns.length - 1]);
      }
      expect(latestPack.wedges).toHaveLength(6);
      const finalRemoveBtns = screen.getAllByRole('button', { name: /remove wheel slice/i });
      expect(finalRemoveBtns[0]).toBeDisabled();
    });

    it('A3.5: JSON import, JSON export validation, and Launch Show callback work end-to-end', async () => {
      const onPlayPack = vi.fn();
      let latestPack = clonePack();
      const { container } = render(
        <CreatePanelHarness
          initialPack={latestPack}
          onPlayPack={onPlayPack}
          onPackUpdated={(next) => {
            latestPack = next;
          }}
        />
      );

      // Export validation error when puzzles have no letters
      const emptyPack = clonePack();
      emptyPack.puzzles = [{ id: 'empty', category: 'None', phrase: '!!!', clue: '' }];
      const { unmount } = render(
        <CreatePanel
          pack={emptyPack}
          onChangePack={vi.fn()}
          onPlayPack={vi.fn()}
        />
      );
      const saveButtons = screen.getAllByRole('button', { name: /save \.json/i });
      fireEvent.click(saveButtons[saveButtons.length - 1]);
      expect(screen.getByRole('status')).toHaveTextContent(/add at least one puzzle/i);
      unmount();

      // Valid JSON export calls URL.createObjectURL
      const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
      const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
      const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      fireEvent.click(screen.getByRole('button', { name: /save \.json/i }));
      expect(createObjectURLSpy).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectURLSpy).toHaveBeenCalledTimes(1);

      // Invalid JSON import shows error
      const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
      const badFile = new File(['{not valid json'], 'broken.json', { type: 'application/json' });
      Object.defineProperty(badFile, 'text', { value: async () => '{not valid json' });
      fireEvent.change(fileInput, { target: { files: [badFile] } });
      expect(await screen.findByRole('status')).toHaveTextContent(/valid \.json/i);

      // Valid JSON import loads pack
      const customPack = clonePack(SAMPLE_PACKS[2].pack);
      customPack.title = 'Imported Custom Pack';
      const goodText = JSON.stringify(customPack);
      const goodFile = new File([goodText], 'custom.json', { type: 'application/json' });
      Object.defineProperty(goodFile, 'text', { value: async () => goodText });
      fireEvent.change(fileInput, { target: { files: [goodFile] } });
      expect(await screen.findByRole('status')).toHaveTextContent(/Imported Custom Pack/i);
      expect(latestPack.title).toBe('Imported Custom Pack');

      // Launch Show calls onPlayPack with latest pack
      fireEvent.click(screen.getByRole('button', { name: /launch show/i }));
      expect(onPlayPack).toHaveBeenCalledWith(expect.objectContaining({ title: 'Imported Custom Pack' }));
    });

    it('A3.6: Save to App validates puzzles and saves the current pack into the in-app library', () => {
      const onSaveToLibrary = vi.fn();
      const validPack = clonePack();
      validPack.title = 'In-App Saved Pack';

      const { unmount } = render(
        <CreatePanel
          pack={validPack}
          onChangePack={vi.fn()}
          onPlayPack={vi.fn()}
          onSaveToLibrary={onSaveToLibrary}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /save to app/i }));
      expect(onSaveToLibrary).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'In-App Saved Pack' })
      );
      expect(screen.getByRole('status')).toHaveTextContent(/saved/i);
      unmount();

      // Rejects packs with zero lettered puzzles
      const onSaveInvalid = vi.fn();
      const invalidPack = clonePack();
      invalidPack.puzzles = [{ id: 'bad', category: 'Bad', phrase: '???', clue: '' }];
      render(
        <CreatePanel
          pack={invalidPack}
          onChangePack={vi.fn()}
          onPlayPack={vi.fn()}
          onSaveToLibrary={onSaveInvalid}
        />
      );
      fireEvent.click(screen.getByRole('button', { name: /save to app/i }));
      expect(onSaveInvalid).not.toHaveBeenCalled();
      expect(screen.getByRole('status')).toHaveTextContent(/add at least one puzzle/i);
    });
  });
});
