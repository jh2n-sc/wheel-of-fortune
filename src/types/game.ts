export type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'ROUND_SUMMARY' | 'GAME_OVER';

export type TurnStep =
  | 'CHOOSE_ACTION'
  | 'SPINNING'
  | 'GUESS_CONSONANT'
  | 'BUY_VOWEL'
  | 'FREE_PLAY_GUESS'
  | 'SOLVE_PUZZLE';

export type WedgeType = 'CASH' | 'BANKRUPT' | 'LOSE_TURN' | 'FREE_PLAY';

export interface WheelWedge {
  id: string;
  label: string;
  shortLabel: string;
  type: WedgeType;
  value: number;
  color: string;
  textColor: string;
}

export interface Puzzle {
  id: string;
  category: string;
  phrase: string;
}

export interface Player {
  id: string;
  name: string;
  isBot: boolean;
  roundBank: number;
  totalBank: number;
  roundsWon: number;
}

export interface GameConfig {
  mode: 'SOLO' | 'VS_BOT' | 'LOCAL_MULTI';
  playerNames: string[];
  totalRounds: number;
}

export interface CareerStats {
  bestTotalBank: number;
  gamesPlayed: number;
  puzzlesSolved: number;
}
