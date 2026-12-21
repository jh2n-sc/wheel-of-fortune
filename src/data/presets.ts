import stageCarnivalUrl from '../assets/images/stage_carnival_kids_1797859696546.jpg';
import stageJungleUrl from '../assets/images/stage_jungle_kids_1797859698927.jpg';
import stageOceanUrl from '../assets/images/stage_ocean_kids_1797859698061.jpg';
import stageSpaceUrl from '../assets/images/stage_space_kids_1797859698371.jpg';
import mascotOwlUrl from '../assets/images/mascot_host_owl_1797859697189.jpg';
import { GamePack, StageThemeId, WheelWedgeConfig } from '../types/gamePack';

export const MASCOT_OWL_URL = mascotOwlUrl;

export interface StageThemeMeta {
  id: StageThemeId;
  name: string;
  tagline: string;
  imageUrl: string;
  boardFrameHex: number;
  boardBgHex: number;
  tileHiddenHex: number;
  tileBorderHex: number;
  bannerBgHex: number;
  accentHex: string;
  particleStyle: 'confetti' | 'leaves' | 'bubbles' | 'stars';
  particleColors: number[];
}

export const STAGE_THEMES: Record<StageThemeId, StageThemeMeta> = {
  carnival: {
    id: 'carnival',
    name: 'Sunny Carnival',
    tagline: 'Bright bunting flags, marquee bulbs, and cheerful sky.',
    imageUrl: stageCarnivalUrl,
    boardFrameHex: 0xf59e0b,
    boardBgHex: 0x1e3a8a,
    tileHiddenHex: 0x3b82f6,
    tileBorderHex: 0xfde68a,
    bannerBgHex: 0xd97706,
    accentHex: '#F59E0B',
    particleStyle: 'confetti',
    particleColors: [0xfef08a, 0xf43f5e, 0x38bdf8, 0x4ade80, 0xfb923c],
  },
  jungle: {
    id: 'jungle',
    name: 'Jungle Safari',
    tagline: 'Friendly tropical animals, sunny canopy, and golden meadow.',
    imageUrl: stageJungleUrl,
    boardFrameHex: 0x16a34a,
    boardBgHex: 0x14532d,
    tileHiddenHex: 0x22c55e,
    tileBorderHex: 0xfef08a,
    bannerBgHex: 0x15803d,
    accentHex: '#16A34A',
    particleStyle: 'leaves',
    particleColors: [0xfde047, 0x86efac, 0xfdba74, 0x4ade80],
  },
  ocean: {
    id: 'ocean',
    name: 'Under the Sea',
    tagline: 'Sparkling turquoise water, coral reefs, and rising bubbles.',
    imageUrl: stageOceanUrl,
    boardFrameHex: 0x06b6d4,
    boardBgHex: 0x0c4a6e,
    tileHiddenHex: 0x0284c7,
    tileBorderHex: 0xa5f3fc,
    bannerBgHex: 0x0e7490,
    accentHex: '#0891B2',
    particleStyle: 'bubbles',
    particleColors: [0xe0f2fe, 0x67e8f9, 0xffffff, 0xfef08a],
  },
  space: {
    id: 'space',
    name: 'Space Adventure',
    tagline: 'Smiling cartoon planets, shooting stars, and cosmic glow.',
    imageUrl: stageSpaceUrl,
    boardFrameHex: 0xa855f7,
    boardBgHex: 0x1e1b4b,
    tileHiddenHex: 0x4338ca,
    tileBorderHex: 0xe9d5ff,
    bannerBgHex: 0x6d28d9,
    accentHex: '#7C3AED',
    particleStyle: 'stars',
    particleColors: [0xfef08a, 0xc4b5fd, 0x67e8f9, 0xf9a8d4],
  },
};

export const PRESCHOOL_FRIENDLY_WEDGES: WheelWedgeConfig[] = [
  { id: 'w-1', label: '100', type: 'POINTS', value: 100, color: '#EF4444', textColor: '#FFFFFF' },
  { id: 'w-2', label: '200', type: 'POINTS', value: 200, color: '#F59E0B', textColor: '#1E293B' },
  { id: 'w-3', label: 'FREE LETTER', type: 'FREE_LETTER', value: 150, color: '#10B981', textColor: '#FFFFFF' },
  { id: 'w-4', label: '300', type: 'POINTS', value: 300, color: '#3B82F6', textColor: '#FFFFFF' },
  { id: 'w-5', label: '150', type: 'POINTS', value: 150, color: '#8B5CF6', textColor: '#FFFFFF' },
  { id: 'w-6', label: 'SKIP TURN', type: 'SKIP_TURN', value: 0, color: '#CBD5E1', textColor: '#0F172A' },
  { id: 'w-7', label: '500!', type: 'POINTS', value: 500, color: '#EC4899', textColor: '#FFFFFF' },
  { id: 'w-8', label: '250', type: 'POINTS', value: 250, color: '#06B6D4', textColor: '#0F172A' },
  { id: 'w-9', label: 'STAR x2', type: 'DOUBLE_POINTS', value: 200, color: '#FACC15', textColor: '#1E293B' },
  { id: 'w-10', label: '200', type: 'POINTS', value: 200, color: '#F97316', textColor: '#FFFFFF' },
  { id: 'w-11', label: '400', type: 'POINTS', value: 400, color: '#14B8A6', textColor: '#FFFFFF' },
  { id: 'w-12', label: 'OOPS! -50%', type: 'OOPS_HALF', value: 0, color: '#4C1D95', textColor: '#FDE047' },
];

export const CLASSIC_ELEMENTARY_WEDGES: WheelWedgeConfig[] = [
  { id: 'cw-1', label: '1000!', type: 'POINTS', value: 1000, color: '#FACC15', textColor: '#1E293B' },
  { id: 'cw-2', label: '300', type: 'POINTS', value: 300, color: '#3B82F6', textColor: '#FFFFFF' },
  { id: 'cw-3', label: '400', type: 'POINTS', value: 400, color: '#EF4444', textColor: '#FFFFFF' },
  { id: 'cw-4', label: 'FREE LETTER', type: 'FREE_LETTER', value: 250, color: '#10B981', textColor: '#FFFFFF' },
  { id: 'cw-5', label: '500', type: 'POINTS', value: 500, color: '#8B5CF6', textColor: '#FFFFFF' },
  { id: 'cw-6', label: 'BANKRUPT', type: 'BANKRUPT', value: 0, color: '#1E293B', textColor: '#FCA5A5' },
  { id: 'cw-7', label: '600', type: 'POINTS', value: 600, color: '#F97316', textColor: '#FFFFFF' },
  { id: 'cw-8', label: '200', type: 'POINTS', value: 200, color: '#06B6D4', textColor: '#0F172A' },
  { id: 'cw-9', label: 'SKIP TURN', type: 'SKIP_TURN', value: 0, color: '#CBD5E1', textColor: '#0F172A' },
  { id: 'cw-10', label: '750', type: 'POINTS', value: 750, color: '#EC4899', textColor: '#FFFFFF' },
  { id: 'cw-11', label: 'STAR x2', type: 'DOUBLE_POINTS', value: 300, color: '#22C55E', textColor: '#FFFFFF' },
  { id: 'cw-12', label: '350', type: 'POINTS', value: 350, color: '#6366F1', textColor: '#FFFFFF' },
];

export const SAMPLE_PACKS: { id: string; label: string; pack: GamePack }[] = [
  {
    id: 'preschool-carnival',
    label: 'Preschool: Animals & Colors (Carnival)',
    pack: {
      schemaVersion: 1,
      title: 'Sunny Preschool Word Show',
      theme: 'carnival',
      ageLevel: 'preschool',
      freeVowels: false,
      vowelCost: 150,
      autoRevealFirstLetter: true,
      showClueByDefault: true,
      teams: [
        { id: 't-1', name: 'Red Stars', color: '#EF4444' },
        { id: 't-2', name: 'Blue Rockets', color: '#3B82F6' },
        { id: 't-3', name: 'Green Frogs', color: '#10B981' },
      ],
      wedges: PRESCHOOL_FRIENDLY_WEDGES,
      puzzles: [
        { id: 'pz-1', category: 'Yummy Fruit', phrase: 'RED APPLE', clue: 'A crunchy red fruit that grows on trees!' },
        { id: 'pz-2', category: 'Friendly Animal', phrase: 'HAPPY DOG', clue: 'A furry pet that loves to wag its tail and bark!' },
        { id: 'pz-3', category: 'In the Sky', phrase: 'YELLOW SUN', clue: 'It shines bright and warm during the daytime!' },
        { id: 'pz-4', category: 'Pond Friend', phrase: 'BABY DUCK', clue: 'A little yellow bird that says quack quack!' },
        { id: 'pz-5', category: 'Weather Fun', phrase: 'BIG RAINBOW', clue: 'Colorful stripes across the sky after the rain!' },
        { id: 'pz-6', category: 'Zoo Animal', phrase: 'TALL GIRAFFE', clue: 'A spotted animal with a very, very long neck!' },
      ],
    },
  },
  {
    id: 'jungle-reading',
    label: 'Grade 1–2: Jungle Reading Adventure',
    pack: {
      schemaVersion: 1,
      title: 'Jungle Safari Word Adventure',
      theme: 'jungle',
      ageLevel: 'early-elementary',
      freeVowels: false,
      vowelCost: 150,
      autoRevealFirstLetter: false,
      showClueByDefault: true,
      teams: [
        { id: 't-1', name: 'Tigers', color: '#F97316' },
        { id: 't-2', name: 'Parrots', color: '#10B981' },
        { id: 't-3', name: 'Monkeys', color: '#3B82F6' },
        { id: 't-4', name: 'Pandas', color: '#8B5CF6' },
      ],
      wedges: PRESCHOOL_FRIENDLY_WEDGES,
      puzzles: [
        { id: 'jg-1', category: 'Jungle Animal', phrase: 'CLEVER MONKEY', clue: 'Swings from tree vines and loves bananas!' },
        { id: 'jg-2', category: 'Sweet Snack', phrase: 'FRESH BANANA', clue: 'A curved yellow fruit you peel before eating!' },
        { id: 'jg-3', category: 'Flying Friend', phrase: 'COLORFUL PARROT', clue: 'A bright tropical bird that can repeat words!' },
        { id: 'jg-4', category: 'Garden Bug', phrase: 'PRETTY BUTTERFLY', clue: 'Starts as a caterpillar and grows painted wings!' },
        { id: 'jg-5', category: 'Wild Cat', phrase: 'STRIPED TIGER', clue: 'An orange jungle cat with bold black stripes!' },
      ],
    },
  },
  {
    id: 'ocean-space-quiz',
    label: 'Grade 3–5: Ocean & Space Super Quiz',
    pack: {
      schemaVersion: 1,
      title: 'Cosmic & Ocean Explorers',
      theme: 'space',
      ageLevel: 'elementary',
      freeVowels: false,
      vowelCost: 150,
      autoRevealFirstLetter: false,
      showClueByDefault: true,
      teams: [
        { id: 't-1', name: 'Comets', color: '#F59E0B' },
        { id: 't-2', name: 'Dolphins', color: '#06B6D4' },
        { id: 't-3', name: 'Astronauts', color: '#EC4899' },
      ],
      wedges: CLASSIC_ELEMENTARY_WEDGES,
      puzzles: [
        { id: 'sp-1', category: 'Outer Space', phrase: 'SHOOTING STAR', clue: 'A bright streak of light zipping across the night sky!' },
        { id: 'sp-2', category: 'Science', phrase: 'SOLAR SYSTEM', clue: 'The Sun and all the planets that travel around it!' },
        { id: 'sp-3', category: 'Ocean Life', phrase: 'FRIENDLY DOLPHIN', clue: 'A smart ocean swimmer that leaps above the waves!' },
        { id: 'sp-4', category: 'Under the Sea', phrase: 'CORAL REEF', clue: 'A colorful underwater neighborhood for tropical fish!' },
        { id: 'sp-5', category: 'Space Explorer', phrase: 'ROCKET SHIP', clue: 'Blasts off with a loud roar to visit the Moon!' },
      ],
    },
  },
];

export const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);
export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const TEAM_COLOR_SWATCHES = [
  '#EF4444',
  '#F97316',
  '#F59E0B',
  '#10B981',
  '#06B6D4',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
];
