import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { SAMPLE_PACKS } from '../src/data/presets';
import { SavedSettingsPanel } from '../src/components/SavedSettingsPanel';
import type { SavedPackEntry } from '../src/utils/savedPacksStorage';
import type { GamePack } from '../src/types/gamePack';

/**
 * Wave 0-B2 — contract-first tests for the v2.0 Light-Mode `Saved Games` hub.
 *
 * These tests define the `SavedSettingsPanel` v2 contract before the production
 * component is rewritten. They are expected to fail (red) against the v1 source
 * until `src/components/SavedSettingsPanel.tsx` implements this contract.
 */

type LaunchTarget = 'here' | 'external';

/** Mirror of the v2.0 `SavedSettingsPanelProps` contract. */
interface SavedSettingsPanelV2Props {
  savedPacks: SavedPackEntry[];
  currentPack: GamePack;
  selectedPackId?: string | null;
  externalDisplayConnected: boolean;
  statusMessage?: string | null;
  onCreateNewGame: () => void;
  onImportJsonFile: (file: File) => Promise<{ ok: boolean; message: string }>;
  onDeletePack: (id: string) => void;
  onEditPack: (pack: GamePack, savedEntryId?: string) => void;
  onExportPack: (pack: GamePack) => void;
  onPlayPack: (pack: GamePack, target: LaunchTarget) => void;
  onLoadStarterPack?: (pack: GamePack) => void;
}

// Cast while the v1 source is still present; remove once the component implements v2.
const SavedSettingsPanelV2 =
  SavedSettingsPanel as unknown as React.ComponentType<SavedSettingsPanelV2Props>;

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function makeEntries(): SavedPackEntry[] {
  return [
    {
      id: 'saved-1',
      savedAt: Date.now() - 1000,
      pack: JSON.parse(JSON.stringify(SAMPLE_PACKS[0].pack)),
    },
    {
      id: 'saved-2',
      savedAt: Date.now() - 60_000,
      pack: JSON.parse(JSON.stringify(SAMPLE_PACKS[1].pack)),
    },
  ];
}

function renderPanel(overrides: Partial<SavedSettingsPanelV2Props> = {}) {
  const entries = overrides.savedPacks ?? makeEntries();
  const props: SavedSettingsPanelV2Props = {
    savedPacks: entries,
    currentPack:
      entries.length > 0
        ? entries[0].pack
        : (JSON.parse(JSON.stringify(SAMPLE_PACKS[0].pack)) as GamePack),
    externalDisplayConnected: false,
    onCreateNewGame: vi.fn(),
    onImportJsonFile: vi.fn().mockResolvedValue({ ok: true, message: 'Imported Pack' }),
    onDeletePack: vi.fn(),
    onEditPack: vi.fn(),
    onExportPack: vi.fn(),
    onPlayPack: vi.fn(),
    ...overrides,
  };
  const view = render(<SavedSettingsPanelV2 {...props} />);
  return { ...view, props, entries };
}

describe('Suite G: Saved Games hub (v2.0 light-first contract)', () => {
  it('G1: renders the light-first unified Saved Games hub with safe-area spacing, touch-friendly primary CTAs, and a working + Create Game action', () => {
    const onCreateNewGame = vi.fn();
    const { container } = renderPanel({ onCreateNewGame });

    // Unified hub heading
    expect(screen.getByRole('heading', { name: /saved games/i })).toBeInTheDocument();

    // Light-mode default surfaces (bg-white / bg-slate-50), each paired with dark: variants
    const lightSurfaces = Array.from(container.querySelectorAll('*')).filter(
      (el) => el.classList.contains('bg-white') || el.classList.contains('bg-slate-50')
    );
    expect(lightSurfaces.length).toBeGreaterThan(0);
    for (const el of lightSurfaces) {
      const className = typeof el.className === 'string' ? el.className : '';
      expect(className).toMatch(/dark:/);
    }

    // Safe-area bottom spacing
    expect(container.innerHTML).toContain('env(safe-area-inset-bottom)');

    // Touch ergonomics on the primary CTAs
    const createButtons = screen.getAllByRole('button', { name: /create (new )?game/i });
    const playHereBtn = screen.getByRole('button', { name: /play here/i });
    for (const cta of [createButtons[0], playHereBtn]) {
      expect(cta.className).toContain('touch-manipulation');
      expect(cta.className).toContain('select-none');
      expect(cta.className).toMatch(/active:scale-/);
    }

    // + Create Game
    fireEvent.click(createButtons[0]);
    expect(onCreateNewGame).toHaveBeenCalledTimes(1);
  });

  it('G2: renders saved pack titles + metadata and wires Edit, Export .json, Delete, and Import .json with a status message', async () => {
    const entries = makeEntries();
    const onEditPack = vi.fn();
    const onExportPack = vi.fn();
    const onDeletePack = vi.fn();
    const onImportJsonFile = vi.fn().mockResolvedValue({ ok: true, message: 'Imported Pack' });
    const { container } = renderPanel({
      savedPacks: entries,
      currentPack: entries[0].pack,
      onEditPack,
      onExportPack,
      onDeletePack,
      onImportJsonFile,
    });

    // Saved pack titles and per-card metadata (puzzle / team counts)
    for (const entry of entries) {
      expect(
        screen.queryAllByText(new RegExp(escapeRegExp(entry.pack.title))).length
      ).toBeGreaterThan(0);
      expect(
        screen.queryAllByText(new RegExp(`${entry.pack.puzzles.length}\\s*puzzles`, 'i')).length
      ).toBeGreaterThan(0);
      expect(
        screen.queryAllByText(new RegExp(`${entry.pack.teams.length}\\s*teams`, 'i')).length
      ).toBeGreaterThan(0);
    }

    // Edit → onEditPack(entry.pack, entry.id)
    const editButtons = screen.getAllByRole('button', { name: /edit/i });
    fireEvent.click(editButtons[0]);
    expect(onEditPack).toHaveBeenCalledWith(entries[0].pack, entries[0].id);

    // Export .json → onExportPack(entry.pack)
    const exportButtons = screen.getAllByRole('button', { name: /export/i });
    fireEvent.click(exportButtons[0]);
    expect(onExportPack).toHaveBeenCalledWith(entries[0].pack);

    // Delete → onDeletePack(entry.id)
    const deleteButtons = screen.getAllByRole('button', { name: /delete/i });
    fireEvent.click(deleteButtons[0]);
    expect(onDeletePack).toHaveBeenCalledWith(entries[0].id);

    // Import .json → onImportJsonFile(file), then the returned message renders in a status region
    const fileInput = container.querySelector<HTMLInputElement>('input[type="file"]');
    if (!fileInput) {
      throw new Error('Saved Games hub must render an <input type="file"> for .json import');
    }
    const mockFile = new File(['{}'], 'pack.json', { type: 'application/json' });
    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [mockFile] } });
    });
    expect(onImportJsonFile).toHaveBeenCalledWith(mockFile);

    const status = await screen.findByRole('status');
    expect(status.textContent ?? '').toContain('Imported Pack');
  });

  it('G3: with an external display detected, the launch deck plays the selected saved pack on the other display or here', () => {
    const entries = makeEntries();
    const onPlayPack = vi.fn();
    renderPanel({
      savedPacks: entries,
      currentPack: entries[0].pack,
      externalDisplayConnected: true,
      onPlayPack,
    });

    // Select the second saved pack
    const titleMatches = screen.queryAllByText(new RegExp(escapeRegExp(entries[1].pack.title)));
    expect(titleMatches.length).toBeGreaterThan(0);
    fireEvent.click(titleMatches[0]);

    // Other Display Detected — Play Game → external target
    fireEvent.click(screen.getByRole('button', { name: /other display detected.*play game/i }));
    expect(onPlayPack).toHaveBeenCalledWith(entries[1].pack, 'external');

    // Play Here → same selected pack, local target
    fireEvent.click(screen.getByRole('button', { name: /play here/i }));
    expect(onPlayPack).toHaveBeenCalledWith(entries[1].pack, 'here');
  });

  it('G4: in single-screen mode the external-display CTA is absent and Play Here launches the first saved pack here', () => {
    const entries = makeEntries();
    const onPlayPack = vi.fn();
    renderPanel({
      savedPacks: entries,
      currentPack: entries[0].pack,
      externalDisplayConnected: false,
      onPlayPack,
    });

    expect(
      screen.queryByRole('button', { name: /other display detected.*play game/i })
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /play here/i }));
    expect(onPlayPack).toHaveBeenCalledWith(entries[0].pack, 'here');
  });

  it('G5: empty state keeps first-run + Create Game / Import .json actions and still plays the active currentPack via Play Here', () => {
    const currentPack: GamePack = JSON.parse(JSON.stringify(SAMPLE_PACKS[2].pack));
    const onCreateNewGame = vi.fn();
    const onPlayPack = vi.fn();
    const { container } = renderPanel({
      savedPacks: [],
      currentPack,
      externalDisplayConnected: false,
      onCreateNewGame,
      onPlayPack,
    });

    // First-run create CTA (+ Create Game / + Create New Game)
    const createButtons = screen.getAllByRole('button', { name: /create (new )?game/i });
    fireEvent.click(createButtons[0]);
    expect(onCreateNewGame).toHaveBeenCalledTimes(1);

    // Import .json affordance backed by a real file input
    const importControls = [
      ...screen.queryAllByRole('button', { name: /import\s*\.?\s*json/i }),
      ...screen.queryAllByText(/import\s*\.?\s*json/i),
    ];
    expect(importControls.length).toBeGreaterThan(0);
    expect(container.querySelector('input[type="file"]')).toBeTruthy();

    // The active pack is still playable here
    fireEvent.click(screen.getByRole('button', { name: /play here/i }));
    expect(onPlayPack).toHaveBeenCalledWith(currentPack, 'here');
  });
});
