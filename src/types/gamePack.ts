import { sanitizePuzzlePhrase } from '../utils/boardLayout';
import { DEFAULT_VOWEL_COST, clampVowelCost, toFiniteClamped } from '../utils/showSessionRules';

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

const MAX_TEAMS = 4;
const MAX_WEDGES = 16;
const MAX_TEAM_NAME_LENGTH = 22;
const MAX_WEDGE_LABEL_LENGTH = 14;
const MAX_WEDGE_VALUE = 10_000;
const TEAM_COLORS = ['#EF4444', '#3B82F6', '#10B981', '#F59E0B'];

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Default wedge label for a wedge type, using the already-clamped numeric value. */
function wedgeLabelFallback(type: WedgeType, value: number): string {
  return type === 'POINTS' ? `${value > 0 ? value : 100}` : type.replace('_', ' ');
}

export interface GamePackParseResult {
  pack?: GamePack;
  /** Everything the importer had to repair or truncate, so the UI can tell the teacher. */
  warnings?: string[];
  error?: string;
}

export interface GamePackBackupParseResult {
  packs?: GamePack[];
  warnings?: string[];
  error?: string;
}

export function parseGamePackJson(rawText: string): GamePackParseResult {
  try {
    const parsed = JSON.parse(rawText) as Partial<GamePack> | null;
    if (!isRecord(parsed)) {
      return { error: 'The JSON file does not contain a valid game pack object.' };
    }

    if ('schemaVersion' in parsed && parsed.schemaVersion !== undefined && parsed.schemaVersion !== 1) {
      return { error: 'This game pack uses an unsupported schemaVersion.' };
    }

    if (!Array.isArray(parsed.puzzles) || parsed.puzzles.length === 0) {
      return { error: 'The JSON file must contain at least one puzzle in "puzzles".' };
    }

    const warnings: string[] = [];

    const seenPuzzleIds = new Set<string>();
    const sanitizedPuzzles: PuzzleItem[] = parsed.puzzles
      .map((p) => ({
        id: claimUniqueId('puzzle', p?.id, seenPuzzleIds),
        category:
          typeof p?.category === 'string' && p.category.trim() ? p.category.trim() : 'Word Fun',
        phrase: typeof p?.phrase === 'string' ? sanitizePuzzlePhrase(p.phrase) : '',
        clue: typeof p?.clue === 'string' ? p.clue.trim() : '',
      }))
      .filter((p) => /\p{L}/u.test(p.phrase));

    if (sanitizedPuzzles.length === 0) {
      return { error: 'None of the puzzles in the JSON file contained valid letters.' };
    }

    const seenTeamIds = new Set<string>();
    let truncatedTeamNames = 0;
    const requestedTeams = Array.isArray(parsed.teams) ? parsed.teams : [];
    if (requestedTeams.length > MAX_TEAMS) {
      warnings.push(
        `This pack lists ${requestedTeams.length} teams; only the first ${MAX_TEAMS} teams were kept.`
      );
    }

    const sanitizedTeams: TeamConfig[] =
      requestedTeams.length > 0
        ? requestedTeams.slice(0, MAX_TEAMS).map((t, idx) => {
            const name = typeof t?.name === 'string' && t.name.trim() ? t.name.trim() : '';
            if (name.length > MAX_TEAM_NAME_LENGTH) truncatedTeamNames += 1;
            return {
              id: claimUniqueId('team', t?.id, seenTeamIds),
              name: name ? name.slice(0, MAX_TEAM_NAME_LENGTH) : `Team ${idx + 1}`,
              color:
                typeof t?.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(t.color)
                  ? t.color
                  : TEAM_COLORS[idx % TEAM_COLORS.length],
            };
          })
        : [
            { id: 'team-1', name: 'Red Stars', color: '#EF4444' },
            { id: 'team-2', name: 'Blue Rockets', color: '#3B82F6' },
          ];

    if (truncatedTeamNames > 0) {
      warnings.push(
        `Shortened ${truncatedTeamNames} team name(s) to ${MAX_TEAM_NAME_LENGTH} characters.`
      );
    }

    const seenWedgeIds = new Set<string>();
    const requestedWedges = Array.isArray(parsed.wedges) ? parsed.wedges : [];
    if (requestedWedges.length > MAX_WEDGES) {
      warnings.push(
        `This pack lists ${requestedWedges.length} wedges; only the first ${MAX_WEDGES} wedges were kept.`
      );
    }

    let truncatedWedgeLabels = 0;
    const sanitizedWedges: WheelWedgeConfig[] =
      requestedWedges.length >= 6
        ? requestedWedges.slice(0, MAX_WEDGES).map((w) => {
            const type: WedgeType = VALID_WEDGE_TYPES.has(w?.type as WedgeType)
              ? (w.type as WedgeType)
              : 'POINTS';
            const value = toFiniteClamped(w?.value, 0, 0, MAX_WEDGE_VALUE);
            const requestedLabel = typeof w?.label === 'string' ? w.label.trim() : '';
            if (requestedLabel.length > MAX_WEDGE_LABEL_LENGTH) truncatedWedgeLabels += 1;

            return {
              id: claimUniqueId('wedge', w?.id, seenWedgeIds),
              label: requestedLabel
                ? requestedLabel.slice(0, MAX_WEDGE_LABEL_LENGTH)
                : wedgeLabelFallback(type, value),
              type,
              value,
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

    if (truncatedWedgeLabels > 0) {
      warnings.push(
        `Shortened ${truncatedWedgeLabels} wedge label(s) to ${MAX_WEDGE_LABEL_LENGTH} characters.`
      );
    }

    const theme: StageThemeId = VALID_THEMES.has(parsed.theme as StageThemeId)
      ? (parsed.theme as StageThemeId)
      : 'carnival';

    const ageLevel: AgePreset = VALID_AGES.has(parsed.ageLevel as AgePreset)
      ? (parsed.ageLevel as AgePreset)
      : 'early-elementary';

    const pack: GamePack = {
      schemaVersion: 1,
      title:
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim()
          : 'Classroom Wheel Show',
      theme,
      ageLevel,
      freeVowels: typeof parsed.freeVowels === 'boolean' ? parsed.freeVowels : false,
      vowelCost: clampVowelCost(parsed.vowelCost, DEFAULT_VOWEL_COST),
      autoRevealFirstLetter: Boolean(parsed.autoRevealFirstLetter),
      showClueByDefault:
        typeof parsed.showClueByDefault === 'boolean' ? parsed.showClueByDefault : true,
      teams: sanitizedTeams,
      wedges: sanitizedWedges,
      puzzles: sanitizedPuzzles,
    };

    return warnings.length > 0 ? { pack, warnings } : { pack };
  } catch {
    return { error: 'Could not read that file. Please select a valid .json settings file.' };
  }
}

/**
 * Parses either a single game pack or a multi-pack backup envelope
 * (`{ app: 'wheel-of-fortune', savedGames: [...] }`).
 */
export function parseGamePackOrBackupJson(rawText: string): GamePackBackupParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { error: 'Could not read that file. Please select a valid .json settings file.' };
  }

  if (!isRecord(parsed)) {
    return { error: 'The JSON file does not contain a valid game pack object.' };
  }

  if (Array.isArray(parsed.savedGames)) {
    const packs: GamePack[] = [];
    const warnings: string[] = [];

    parsed.savedGames.forEach((candidate, index) => {
      const result = parseGamePackJson(JSON.stringify(candidate));
      if (result.pack) {
        packs.push(result.pack);
        if (result.warnings) warnings.push(...result.warnings);
      } else {
        warnings.push(
          `Saved game ${index + 1} was skipped: ${result.error ?? 'it is not a valid game pack.'}`
        );
      }
    });

    if (packs.length === 0) {
      return {
        error: 'This backup file did not contain any valid game packs.',
        warnings,
      };
    }

    return warnings.length > 0 ? { packs, warnings } : { packs };
  }

  const single = parseGamePackJson(rawText);
  if (!single.pack) {
    return { error: single.error ?? 'Invalid JSON game pack.' };
  }

  return single.warnings && single.warnings.length > 0
    ? { packs: [single.pack], warnings: single.warnings }
    : { packs: [single.pack] };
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
