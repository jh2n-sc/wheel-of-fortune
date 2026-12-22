import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MainMenuPanel } from '../src/components/MainMenuPanel';

describe('Suite F: Main Menu Screen', () => {
  it('F1: renders the uploaded app logo, dark-navy game-app surfaces, safe-area padding, and tactile buttons', () => {
    const { container } = render(
      <MainMenuPanel
        savedPackCount={3}
        externalDisplayConnected={false}
        soundEnabled={true}
        onToggleSound={vi.fn()}
        onOpenDemo={vi.fn()}
        onOpenCreate={vi.fn()}
        onOpenSavedSettings={vi.fn()}
      />
    );

    const logo = screen.getByRole('img', { name: /wheel of fortune/i });
    expect(logo).toBeInTheDocument();
    expect(logo.getAttribute('src')).toBeTruthy();

    // Dark-navy studio shell with safe-area padding and no light cards
    expect(container.innerHTML).toContain('env(safe-area-inset-top)');
    expect(container.innerHTML).toContain('env(safe-area-inset-bottom)');
    const sections = Array.from(container.querySelectorAll('section, main'));
    for (const sec of sections) {
      expect(sec.className).not.toMatch(/\bbg-white\b/);
      expect(sec.className).not.toMatch(/\bbg-slate-50\b/);
    }

    const createBtn = screen.getByRole('button', { name: /create game/i });
    expect(createBtn.className).toContain('touch-manipulation');
    expect(createBtn.className).toContain('select-none');
    expect(createBtn.className).toMatch(/active:scale-/);
  });

  it('F2: renders Demo, Create Game, and Load Settings (with saved count) and invokes callbacks', () => {
    const onOpenDemo = vi.fn();
    const onOpenCreate = vi.fn();
    const onOpenSavedSettings = vi.fn();

    render(
      <MainMenuPanel
        savedPackCount={4}
        externalDisplayConnected={false}
        soundEnabled={true}
        onToggleSound={vi.fn()}
        onOpenDemo={onOpenDemo}
        onOpenCreate={onOpenCreate}
        onOpenSavedSettings={onOpenSavedSettings}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /demo/i }));
    expect(onOpenDemo).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /create game/i }));
    expect(onOpenCreate).toHaveBeenCalledTimes(1);

    const loadBtn = screen.getByRole('button', { name: /load settings/i });
    expect(loadBtn).toHaveTextContent(/4/);
    fireEvent.click(loadBtn);
    expect(onOpenSavedSettings).toHaveBeenCalledTimes(1);
  });

  it('F3: displays external display detected badge when connected and toggles sound', () => {
    const onToggleSound = vi.fn();
    render(
      <MainMenuPanel
        savedPackCount={1}
        externalDisplayConnected={true}
        soundEnabled={false}
        onToggleSound={onToggleSound}
        onOpenDemo={vi.fn()}
        onOpenCreate={vi.fn()}
        onOpenSavedSettings={vi.fn()}
      />
    );

    expect(screen.getByText(/other display detected/i)).toBeInTheDocument();
    const soundBtn = screen.getByRole('button', { name: /sound|mute|unmute/i });
    fireEvent.click(soundBtn);
    expect(onToggleSound).toHaveBeenCalledTimes(1);
  });
});
