export type StageThemeId = 'carnival' | 'jungle' | 'ocean' | 'space';

export type AgePreset = 'preschool' | 'early-elementary' | 'elementary';

export type WedgeType =
  | 'POINTS'
  | 'FREE_LETTER'
  | 'DOUBLE_POINTS'
  | 'SKIP_TURN'
  | 'OOPS_HALF'
  | 'BANKRUPT';

export interface WheelWedgeConfig {
  id: string;
  label: string;
  type: WedgeType;
  value: number;
  color: string;
  textColor: string;
}

export interface TeamConfig {
  id: string;
  name: string;
  color: string;
}

export interface PuzzleItem {
  id: string;
  category: string;
  phrase: string;
  clue: string;
}

export interface GamePack {
  schemaVersion: 1;
  title: string;
  theme: StageThemeId;
  ageLevel: AgePreset;
  freeVowels: boolean;
  vowelCost: number;
  autoRevealFirstLetter: boolean;
  showClueByDefault: boolean;
  teams: TeamConfig[];
  wedges: WheelWedgeConfig[];
  puzzles: PuzzleItem[];
}

const VALID_THEMES = new Set<StageThemeId>(['carnival', 'jungle', 'ocean', 'space']);
const VALID_AGES = new Set<AgePreset>(['preschool', 'early-elementary', 'elementary']);
const VALID_WEDGE_TYPES = new Set<WedgeType>([
  'POINTS',
  'FREE_LETTER',
  'DOUBLE_POINTS',
  'SKIP_TURN',
  'OOPS_HALF',
  'BANKRUPT',
]);

/** Keeps a parsed item's ID when it is present and unused, otherwise claims the next free `prefix-N`. */
function claimUniqueId(prefix: string, requested: unknown, seen: Set<string>): string {
  const candidate = typeof requested === 'string' ? requested.trim() : '';
  if (candidate && !seen.has(candidate)) {
    seen.add(candidate);
    return candidate;
  }

  let index = seen.size + 1;
  while (seen.has(`${prefix}-${index}`)) index += 1;

  const unique = `${prefix}-${index}`;
  seen.add(unique);
  return unique;
}

export function parseGamePackJson(rawText: string): { pack?: GamePack; error?: string } {
  try {
    const parsed = JSON.parse(rawText) as Partial<GamePack>;
    if (!parsed || typeof parsed !== 'object') {
      return { error: 'The JSON file does not contain a valid game pack object.' };
    }

    if (!Array.isArray(parsed.puzzles) || parsed.puzzles.length === 0) {
      return { error: 'The JSON file must contain at least one puzzle in "puzzles".' };
    }

    const seenPuzzleIds = new Set<string>();
    const sanitizedPuzzles: PuzzleItem[] = parsed.puzzles
      .map((p) => ({
        id: claimUniqueId('puzzle', p?.id, seenPuzzleIds),
        category:
          typeof p?.category === 'string' && p.category.trim()
            ? p.category.trim()
            : 'Word Fun',
        phrase:
          typeof p?.phrase === 'string'
            ? p.phrase.toUpperCase().replace(/[^A-Z0-9\s!?'-]/g, '').replace(/\s+/g, ' ').trim()
            : '',
        clue: typeof p?.clue === 'string' ? p.clue.trim() : '',
      }))
      .filter((p) => /[A-Z]/.test(p.phrase));

    if (sanitizedPuzzles.length === 0) {
      return { error: 'None of the puzzles in the JSON file contained valid letters.' };
    }

    const seenTeamIds = new Set<string>();
    const sanitizedTeams: TeamConfig[] =
      Array.isArray(parsed.teams) && parsed.teams.length > 0
        ? parsed.teams.slice(0, 4).map((t, idx) => ({
            id: claimUniqueId('team', t?.id, seenTeamIds),
            name:
              typeof t?.name === 'string' && t.name.trim()
                ? t.name.trim().slice(0, 22)
                : `Team ${idx + 1}`,
            color:
              typeof t?.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(t.color)
                ? t.color
                : ['#EF4444', '#3B82F6', '#10B981', '#F59E0B'][idx % 4],
          }))
        : [
            { id: 'team-1', name: 'Red Stars', color: '#EF4444' },
            { id: 'team-2', name: 'Blue Rockets', color: '#3B82F6' },
          ];

    const seenWedgeIds = new Set<string>();
    const sanitizedWedges: WheelWedgeConfig[] =
      Array.isArray(parsed.wedges) && parsed.wedges.length >= 6
        ? parsed.wedges.slice(0, 16).map((w) => {
            const type: WedgeType = VALID_WEDGE_TYPES.has(w?.type as WedgeType)
              ? (w.type as WedgeType)
              : 'POINTS';
            return {
              id: claimUniqueId('wedge', w?.id, seenWedgeIds),
              label:
                typeof w?.label === 'string' && w.label.trim()
                  ? w.label.trim().slice(0, 14)
                  : type === 'POINTS'
                  ? `${Number(w?.value) || 100}`
                  : type.replace('_', ' '),
              type,
              value: Math.max(0, Math.round(Number(w?.value) || 0)),
              color:
                typeof w?.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(w.color)
                  ? w.color
                  : '#3B82F6',
              textColor:
                typeof w?.textColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(w.textColor)
                  ? w.textColor
                  : '#FFFFFF',
            };
          })
        : [];

    if (sanitizedWedges.length < 6) {
      return { error: 'The JSON file must contain at least 6 wheel wedges.' };
    }

    const theme: StageThemeId = VALID_THEMES.has(parsed.theme as StageThemeId)
      ? (parsed.theme as StageThemeId)
      : 'carnival';

    const ageLevel: AgePreset = VALID_AGES.has(parsed.ageLevel as AgePreset)
      ? (parsed.ageLevel as AgePreset)
      : 'early-elementary';

    return {
      pack: {
        schemaVersion: 1,
        title:
          typeof parsed.title === 'string' && parsed.title.trim()
            ? parsed.title.trim()
            : 'Classroom Wheel Show',
        theme,
        ageLevel,
        freeVowels: typeof parsed.freeVowels === 'boolean' ? parsed.freeVowels : false,
        vowelCost: Math.max(0, Math.round(Number(parsed.vowelCost ?? 150))),
        autoRevealFirstLetter: Boolean(parsed.autoRevealFirstLetter),
        showClueByDefault:
          typeof parsed.showClueByDefault === 'boolean' ? parsed.showClueByDefault : true,
        teams: sanitizedTeams,
        wedges: sanitizedWedges,
        puzzles: sanitizedPuzzles,
      },
    };
  } catch {
    return { error: 'Could not read that file. Please select a valid .json settings file.' };
  }
}

export function downloadGamePackJson(pack: GamePack) {
  const safeSlug =
    pack.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'classroom-wheel-pack';
  const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeSlug}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
