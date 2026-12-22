import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SAMPLE_PACKS } from '../src/data/presets';
import { SavedSettingsPanel } from '../src/components/SavedSettingsPanel';
import type { SavedPackEntry } from '../src/utils/savedPacksStorage';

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

describe('Suite G: Load Settings / Saved Settings Screen', () => {
  it('G1: uses dark-navy game-app surfaces (no light panels), safe-area bottom spacing, and touch polish', () => {
    const entries = makeEntries();
    const { container } = render(
      <SavedSettingsPanel
        savedPacks={entries}
        currentPack={entries[0].pack}
        externalDisplayConnected={false}
        onSaveCurrentPack={vi.fn()}
        onImportJsonFile={vi.fn().mockResolvedValue({ ok: true, message: 'Imported' })}
        onDeletePack={vi.fn()}
        onEditPack={vi.fn()}
        onExportPack={vi.fn()}
        onPlayPack={vi.fn()}
        onBackToMenu={vi.fn()}
      />
    );

    expect(container.innerHTML).toContain('env(safe-area-inset-bottom)');
    const sections = Array.from(container.querySelectorAll('section, aside'));
    expect(sections.length).toBeGreaterThan(0);
    for (const sec of sections) {
      expect(sec.className).not.toMatch(/\bbg-white\b/);
      expect(sec.className).not.toMatch(/\bbg-slate-50\b/);
    }

    const playHereBtn = screen.getByRole('button', { name: /play here/i });
    expect(playHereBtn.className).toContain('touch-manipulation');
    expect(playHereBtn.className).toContain('select-none');
    expect(playHereBtn.className).toMatch(/active:scale-/);
  });

  it('G2: lists saved packs and supports save current, import .json, edit, export, and delete actions', async () => {
    const entries = makeEntries();
    const onSaveCurrentPack = vi.fn();
    const onImportJsonFile = vi.fn().mockResolvedValue({ ok: true, message: 'Imported Pack' });
    const onDeletePack = vi.fn();
    const onEditPack = vi.fn();
    const onExportPack = vi.fn();

    const { container } = render(
      <SavedSettingsPanel
        savedPacks={entries}
        currentPack={entries[0].pack}
        externalDisplayConnected={false}
        onSaveCurrentPack={onSaveCurrentPack}
        onImportJsonFile={onImportJsonFile}
        onDeletePack={onDeletePack}
        onEditPack={onEditPack}
        onExportPack={onExportPack}
        onPlayPack={vi.fn()}
        onBackToMenu={vi.fn()}
      />
    );

    expect(screen.getByText(entries[0].pack.title)).toBeInTheDocument();
    expect(screen.getByText(entries[1].pack.title)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /save current/i }));
    expect(onSaveCurrentPack).toHaveBeenCalledTimes(1);

    // Import .json file
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();
    const mockFile = new File(['{}'], 'pack.json', { type: 'application/json' });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });
    expect(onImportJsonFile).toHaveBeenCalledWith(mockFile);

    // Edit, Export, Delete actions for first saved pack
    const editButtons = screen.getAllByRole('button', { name: /edit/i });
    fireEvent.click(editButtons[0]);
    expect(onEditPack).toHaveBeenCalledWith(entries[0].pack, entries[0].id);

    const exportButtons = screen.getAllByRole('button', { name: /export|\.json/i }).filter((b) =>
      /export/i.test(b.getAttribute('aria-label') || b.textContent || '')
    );
    expect(exportButtons.length).toBeGreaterThan(0);
    fireEvent.click(exportButtons[0]);
    expect(onExportPack).toHaveBeenCalledWith(entries[0].pack);

    const deleteButtons = screen.getAllByRole('button', { name: /delete/i });
    fireEvent.click(deleteButtons[0]);
    expect(onDeletePack).toHaveBeenCalledWith(entries[0].id);
  });

  it('G3: when external display IS detected, shows "Other Display Detected — Play Game" and "Play Here"', () => {
    const entries = makeEntries();
    const onPlayPack = vi.fn();

    render(
      <SavedSettingsPanel
        savedPacks={entries}
        currentPack={entries[0].pack}
        externalDisplayConnected={true}
        onSaveCurrentPack={vi.fn()}
        onImportJsonFile={vi.fn().mockResolvedValue({ ok: true, message: 'ok' })}
        onDeletePack={vi.fn()}
        onEditPack={vi.fn()}
        onExportPack={vi.fn()}
        onPlayPack={onPlayPack}
        onBackToMenu={vi.fn()}
      />
    );

    // Select second pack before launching
    fireEvent.click(screen.getByText(entries[1].pack.title));

    const externalBtn = screen.getByRole('button', {
      name: /other display detected.*play game/i,
    });
    expect(externalBtn).toBeInTheDocument();
    fireEvent.click(externalBtn);
    expect(onPlayPack).toHaveBeenCalledWith(entries[1].pack, 'external');

    const playHereBtn = screen.getByRole('button', { name: /play here/i });
    fireEvent.click(playHereBtn);
    expect(onPlayPack).toHaveBeenCalledWith(entries[1].pack, 'here');
  });

  it('G4: when NO external display is detected, shows "Play Here" and does not show external play CTA', () => {
    const entries = makeEntries();
    const onPlayPack = vi.fn();

    render(
      <SavedSettingsPanel
        savedPacks={entries}
        currentPack={entries[0].pack}
        externalDisplayConnected={false}
        onSaveCurrentPack={vi.fn()}
        onImportJsonFile={vi.fn().mockResolvedValue({ ok: true, message: 'ok' })}
        onDeletePack={vi.fn()}
        onEditPack={vi.fn()}
        onExportPack={vi.fn()}
        onPlayPack={onPlayPack}
        onBackToMenu={vi.fn()}
      />
    );

    expect(
      screen.queryByRole('button', { name: /other display detected.*play game/i })
    ).not.toBeInTheDocument();

    const playHereBtn = screen.getByRole('button', { name: /play here/i });
    fireEvent.click(playHereBtn);
    expect(onPlayPack).toHaveBeenCalledWith(entries[0].pack, 'here');
  });

  it('G5: empty state still lets user save current settings, import .json, or play here with active pack', () => {
    const onPlayPack = vi.fn();
    const currentPack = JSON.parse(JSON.stringify(SAMPLE_PACKS[0].pack));

    render(
      <SavedSettingsPanel
        savedPacks={[]}
        currentPack={currentPack}
        externalDisplayConnected={false}
        onSaveCurrentPack={vi.fn()}
        onImportJsonFile={vi.fn().mockResolvedValue({ ok: true, message: 'ok' })}
        onDeletePack={vi.fn()}
        onEditPack={vi.fn()}
        onExportPack={vi.fn()}
        onPlayPack={onPlayPack}
        onBackToMenu={vi.fn()}
      />
    );

    expect(screen.getByText(/no saved settings yet/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save current/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /import \.json/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /play here/i }));
    expect(onPlayPack).toHaveBeenCalledWith(currentPack, 'here');
  });
});
