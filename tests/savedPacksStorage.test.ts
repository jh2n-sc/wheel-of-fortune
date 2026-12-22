import { beforeEach, describe, expect, it } from 'vitest';
import { SAMPLE_PACKS } from '../src/data/presets';
import {
  SAVED_PACKS_STORAGE_KEY,
  deleteSavedPack,
  importJsonToLibrary,
  loadSavedPacks,
  savePackToLibrary,
} from '../src/utils/savedPacksStorage';
import type { GamePack } from '../src/types/gamePack';

function clonePack(idx = 0): GamePack {
  return JSON.parse(JSON.stringify(SAMPLE_PACKS[idx].pack)) as GamePack;
}

describe('Suite E: In-App Saved Settings Storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('E1: loadSavedPacks returns [] on empty or corrupted localStorage without throwing', () => {
    expect(loadSavedPacks()).toEqual([]);

    localStorage.setItem(SAVED_PACKS_STORAGE_KEY, '{corrupt-json');
    expect(loadSavedPacks()).toEqual([]);

    localStorage.setItem(SAVED_PACKS_STORAGE_KEY, JSON.stringify({ notAnArray: true }));
    expect(loadSavedPacks()).toEqual([]);
  });

  it('E2: savePackToLibrary persists entries and sorts newest updated first', () => {
    const p1 = clonePack(0);
    p1.title = 'Morning Phonics';
    const first = savePackToLibrary(p1);
    expect(first.entry.id).toBeTruthy();
    expect(first.entry.pack.title).toBe('Morning Phonics');
    expect(first.entries).toHaveLength(1);

    const p2 = clonePack(1);
    p2.title = 'Afternoon Science';
    const second = savePackToLibrary(p2);
    expect(second.entries).toHaveLength(2);
    expect(second.entries[0].pack.title).toBe('Afternoon Science');
    expect(second.entries[1].pack.title).toBe('Morning Phonics');

    const reloaded = loadSavedPacks();
    expect(reloaded).toHaveLength(2);
    expect(reloaded[0].pack.title).toBe('Afternoon Science');
    expect(reloaded[1].pack.title).toBe('Morning Phonics');
  });

  it('E3: savePackToLibrary with existingId updates in place without duplicating', () => {
    const p1 = clonePack(0);
    p1.title = 'Original Show';
    const created = savePackToLibrary(p1);

    const updatedPack = { ...created.entry.pack, title: 'Updated Show' };
    const updated = savePackToLibrary(updatedPack, created.entry.id);

    expect(updated.entry.id).toBe(created.entry.id);
    expect(updated.entries).toHaveLength(1);
    expect(updated.entries[0].pack.title).toBe('Updated Show');
    expect(loadSavedPacks()).toHaveLength(1);
    expect(loadSavedPacks()[0].pack.title).toBe('Updated Show');
  });

  it('E4: deleteSavedPack removes only the matching entry and persists the rest', () => {
    const a = savePackToLibrary({ ...clonePack(0), title: 'Pack A' });
    const b = savePackToLibrary({ ...clonePack(1), title: 'Pack B' });

    const remaining = deleteSavedPack(a.entry.id);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe(b.entry.id);
    expect(loadSavedPacks().map((e) => e.id)).toEqual([b.entry.id]);
  });

  it('E5: importJsonToLibrary rejects invalid JSON and saves valid .json packs into the library', () => {
    const bad = importJsonToLibrary('{broken');
    expect(bad.error).toBeTruthy();
    expect(bad.entry).toBeUndefined();
    expect(loadSavedPacks()).toEqual([]);

    const pack = { ...clonePack(2), title: 'Imported Classroom Pack' };
    const good = importJsonToLibrary(JSON.stringify(pack));
    expect(good.error).toBeUndefined();
    expect(good.entry?.pack.title).toBe('Imported Classroom Pack');
    expect(good.entries).toHaveLength(1);
    expect(loadSavedPacks()[0].pack.title).toBe('Imported Classroom Pack');
  });
});
