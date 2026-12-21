import type {
  GamePack,
  StageThemeId,
  TeamConfig,
  WheelWedgeConfig,
} from '../types/gamePack';
import type { StageViewMode } from '../phaser/ClassroomWheelScene';

export const PRESENTER_CHANNEL_NAME = 'classroom-wof-sync-v1';
export const PRESENTER_STORAGE_KEY = 'classroom_wof_sync_bridge_v1';

const MAX_SEEN_NONCES = 200;

export type PresenterViewMode = 'single' | 'tv' | 'host' | 'split';

export type SyncedShowStep =
  | 'READY_TO_SPIN'
  | 'SPINNING'
  | 'PICK_LETTER'
  | 'ROUND_SOLVED';

export interface SyncedTeamState extends TeamConfig {
  score: number;
}

export interface SyncedGameSnapshot {
  pack: GamePack;
  liveTheme: StageThemeId;
  roundIndex: number;
  teams: SyncedTeamState[];
  activeTeamIndex: number;
  usedLetters: string[];
  revealedLetters: string[];
  activeWedge: WheelWedgeConfig | null;
  showStep: SyncedShowStep;
  roundSolved: boolean;
  roundRevealOnly: boolean;
  solvedByTeamName?: string;
  showClue: boolean;
  requireSpin: boolean;
  freeVowels: boolean;
  vowelCost: number;
  stageViewMode: StageViewMode;
  isSpinning: boolean;
  soundEnabled: boolean;
  teacherPrompt: string;
  revision: number;
  timestamp: number;
}

export type PresenterEffect =
  | {
      kind: 'CALLOUT';
      headline: string;
      subline: string;
      bgHex?: string;
      textHex?: string;
    }
  | {
      kind: 'REVEAL_LETTERS';
      letter: string;
      matchCount: number;
      pointsEarned: number;
      teamIndex: number;
      headline: string;
      subline: string;
    }
  | {
      kind: 'MISS_LETTER';
      letter: string;
      headline: string;
      subline: string;
      bgHex?: string;
      textHex?: string;
    }
  | {
      kind: 'WRONG_SOLVE';
      teamIndex: number;
      penalty: number;
      nextTeamName: string;
      headline: string;
      subline: string;
    }
  | { kind: 'CORRECT_SOLVE'; teamIndex: number; bonus: number }
  | { kind: 'REVEAL_ONLY'; headline: string; subline: string }
  | { kind: 'SCORE_BURST'; teamIndex: number; delta: number }
  | { kind: 'SWING'; target: 'LETTERS' | 'WHEEL'; immediate?: boolean }
  | { kind: 'CELEBRATE_MASCOT'; big?: boolean }
  | { kind: 'SYMPATHIZE_MASCOT' };

export type PresenterSyncMessage =
  | { type: 'TV_HELLO'; senderId: string; timestamp: number }
  | { type: 'HOST_HELLO'; senderId: string; timestamp: number }
  | { type: 'SYNC_STATE'; senderId: string; snapshot: SyncedGameSnapshot }
  | { type: 'CMD_SPIN'; senderId: string; commandId: string }
  | { type: 'TV_SPIN_STARTED'; senderId: string; commandId: string }
  | {
      type: 'TV_SPIN_RESULT';
      senderId: string;
      commandId: string;
      wedge: WheelWedgeConfig;
    }
  | {
      type: 'CMD_EFFECT';
      senderId: string;
      commandId: string;
      effect: PresenterEffect;
    };

export interface PresenterSyncBridge {
  senderId: string;
  post: (message: PresenterSyncMessage) => void;
  destroy: () => void;
}

interface PresenterSyncEnvelope {
  _nonce: string;
  payload: PresenterSyncMessage;
}

export function createCommandId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function parsePresenterViewFromUrl(
  search?: string
): 'single' | 'tv' | 'host' {
  const raw =
    search ??
    (typeof window !== 'undefined' ? window.location.search : '');
  const view = new URLSearchParams(raw).get('view');
  if (view === 'tv') return 'tv';
  if (view === 'host') return 'host';
  return 'single';
}

export function buildTvScreenUrl(): string {
  if (typeof window === 'undefined') return '?view=tv';
  return `${window.location.origin}${window.location.pathname}?view=tv`;
}

export function createPresenterSyncBridge(
  onMessage: (msg: PresenterSyncMessage) => void
): PresenterSyncBridge {
  const senderId = createCommandId();
  const seenNonces = new Set<string>();
  let channel: BroadcastChannel | null = null;

  const isNewNonce = (nonce: string): boolean => {
    if (seenNonces.has(nonce)) return false;
    seenNonces.add(nonce);
    if (seenNonces.size > MAX_SEEN_NONCES) {
      const oldest = seenNonces.values().next().value;
      if (oldest !== undefined) seenNonces.delete(oldest);
    }
    return true;
  };

  const handleIncoming = (data: unknown) => {
    try {
      if (!data || typeof data !== 'object') return;

      let nonce: string | null = null;
      let payload: PresenterSyncMessage;

      const maybeEnvelope = data as Partial<PresenterSyncEnvelope>;
      if (
        typeof maybeEnvelope._nonce === 'string' &&
        maybeEnvelope.payload &&
        typeof maybeEnvelope.payload === 'object'
      ) {
        nonce = maybeEnvelope._nonce;
        payload = maybeEnvelope.payload;
      } else {
        // Raw PresenterSyncMessage received directly (no envelope).
        payload = data as PresenterSyncMessage;
      }

      if (!payload || typeof payload !== 'object') return;
      if (typeof payload.senderId !== 'string') return;
      if (payload.senderId === senderId) return;
      if (nonce !== null && !isNewNonce(nonce)) return;

      onMessage(payload);
    } catch {
      // Ignore malformed messages.
    }
  };

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(PRESENTER_CHANNEL_NAME);
      channel.onmessage = (event: MessageEvent) => {
        handleIncoming(event.data);
      };
    }
  } catch {
    channel = null;
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== PRESENTER_STORAGE_KEY || !event.newValue) return;
    try {
      handleIncoming(JSON.parse(event.newValue));
    } catch {
      // Ignore malformed JSON.
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
  }

  const post = (message: PresenterSyncMessage) => {
    const envelope: PresenterSyncEnvelope = {
      _nonce: createCommandId(),
      payload: message,
    };
    if (channel) {
      try {
        channel.postMessage(envelope);
      } catch {
        // Ignore post failures; the storage fallback still goes out.
      }
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(
          PRESENTER_STORAGE_KEY,
          JSON.stringify(envelope)
        );
      }
    } catch {
      // Ignore storage failures (quota / privacy mode).
    }
  };

  const destroy = () => {
    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore close failures.
      }
      channel = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
    }
  };

  return { senderId, post, destroy };
}
