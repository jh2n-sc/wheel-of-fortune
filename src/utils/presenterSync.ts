import Peer, { type DataConnection } from 'peerjs';
import type {
  GamePack,
  StageThemeId,
  TeamConfig,
  WheelWedgeConfig,
} from '../types/gamePack';
import type { StageViewMode } from '../phaser/ClassroomWheelScene';

export const PRESENTER_CHANNEL_NAME = 'classroom-wof-sync-v1';
export const PRESENTER_STORAGE_KEY = 'classroom_wof_sync_bridge_v1';
const TV_ROOM_SESSION_KEY = 'classroom_wof_tv_room_v1';
const PEER_TV_PREFIX = 'cwof-wof-v1-tv-';
const ROOM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const MAX_SEEN_NONCES = 250;
/** PeerJS reconnects stop here so an unreachable TV escalates instead of looping forever. */
const MAX_PEER_RETRIES = 8;
/** Envelopes larger than this are never mirrored into localStorage (quota safety). */
const MAX_STORAGE_ENVELOPE_BYTES = 256 * 1024;

const WEBRTC_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export type PresenterViewMode = 'single' | 'tv' | 'host' | 'split';

export type PresenterSyncStatus =
  | 'idle'
  | 'connecting'
  | 'waiting'
  | 'connected'
  | 'reconnecting'
  | 'error';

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

export interface PresenterSyncOptions {
  role?: 'tv' | 'host';
  roomCode?: string | null;
  onStatusChange?: (status: PresenterSyncStatus, detail?: string) => void;
  onPeerOpen?: () => void;
}

export interface PresenterSyncBridge {
  senderId: string;
  post: (message: PresenterSyncMessage) => void;
  destroy: () => void;
}

interface PresenterSyncEnvelope {
  _nonce: string;
  payload: PresenterSyncMessage;
}

interface AndroidNativePresenterBridge {
  postMessage?: (jsonPayload: string) => void;
  isExternalDisplayConnected?: () => boolean;
}

interface WindowWithAndroidBridge extends Window {
  __ANDROID_PRESENTER_BRIDGE__?: AndroidNativePresenterBridge;
  __onAndroidPresenterMessage?: (rawJson: string) => void;
  __onAndroidDisplayChanged?: (connected: boolean) => void;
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

export function normalizeRoomCode(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length < 4 || cleaned.length > 8) return null;
  return cleaned;
}

export function generateRoomCode(): string {
  let code = '';
  const values =
    typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
      ? crypto.getRandomValues(new Uint32Array(4))
      : null;
  for (let i = 0; i < 4; i++) {
    const idx = values
      ? values[i] % ROOM_ALPHABET.length
      : Math.floor(Math.random() * ROOM_ALPHABET.length);
    code += ROOM_ALPHABET[idx];
  }
  return code;
}

export function parsePresenterViewFromUrl(
  search?: string
): 'single' | 'tv' | 'host' {
  const raw =
    search ??
    (typeof window !== 'undefined' ? window.location.search : '');
  const view = new URLSearchParams(raw).get('view');
  if (view === 'tv') return 'tv';
  if (view === 'host' || view === 'remote') return 'host';
  return 'single';
}

export function parsePresenterRoomFromUrl(search?: string): string | null {
  const raw =
    search ??
    (typeof window !== 'undefined' ? window.location.search : '');
  return normalizeRoomCode(new URLSearchParams(raw).get('room'));
}

export function getOrCreateTvRoomCode(): string {
  const fromUrl = parsePresenterRoomFromUrl();
  if (fromUrl) {
    try {
      sessionStorage.setItem(TV_ROOM_SESSION_KEY, fromUrl);
    } catch {
      // Ignore storage errors
    }
    return fromUrl;
  }

  let code: string | null = null;
  try {
    code = normalizeRoomCode(sessionStorage.getItem(TV_ROOM_SESSION_KEY));
  } catch {
    code = null;
  }
  if (!code) {
    code = generateRoomCode();
    try {
      sessionStorage.setItem(TV_ROOM_SESSION_KEY, code);
    } catch {
      // Ignore storage errors
    }
  }

  // Keep the room code in the TV URL so reloading preserves the pairing room.
  if (typeof window !== 'undefined') {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('view') === 'tv' && url.searchParams.get('room') !== code) {
        url.searchParams.set('room', code);
        window.history.replaceState(null, '', url.toString());
      }
    } catch {
      // Ignore history API restrictions
    }
  }

  return code;
}

export function buildTvScreenUrl(roomCode?: string | null): string {
  const code = normalizeRoomCode(roomCode);
  const query = code ? `?view=tv&room=${code}` : '?view=tv';
  if (typeof window === 'undefined') return query;
  return `${window.location.origin}${window.location.pathname}${query}`;
}

export function buildHostRemoteUrl(roomCode: string): string {
  const code = normalizeRoomCode(roomCode) ?? roomCode.toUpperCase();
  const query = `?view=remote&room=${code}`;
  if (typeof window === 'undefined') return query;
  return `${window.location.origin}${window.location.pathname}${query}`;
}

export function isAndroidNativeBridgePresent(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as WindowWithAndroidBridge).__ANDROID_PRESENTER_BRIDGE__?.postMessage);
}

export function isAndroidExternalDisplayConnected(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(
      (window as WindowWithAndroidBridge).__ANDROID_PRESENTER_BRIDGE__?.isExternalDisplayConnected?.()
    );
  } catch {
    return false;
  }
}

type AndroidDisplayChangeListener = (connected: boolean) => void;
type AndroidMessageListener = (rawJson: string) => void;

const androidDisplayListeners = new Set<AndroidDisplayChangeListener>();
let priorAndroidDisplayHandler: AndroidDisplayChangeListener | undefined;

/**
 * Multiple bridges can be alive at once (a stale one torn down while a fresh one
 * mounts). A single module-level dispatcher fans incoming native envelopes out to
 * every live bridge instead of letting each bridge clobber the global handler.
 */
const androidMessageListeners = new Set<AndroidMessageListener>();
let priorAndroidMessageHandler: AndroidMessageListener | undefined;

const dispatchAndroidPresenterMessage = (rawJson: string) => {
  androidMessageListeners.forEach((listener) => {
    try {
      listener(rawJson);
    } catch {
      // Ignore listener errors so one bad subscriber cannot break the rest.
    }
  });
};

const ensureAndroidMessageDispatcher = () => {
  if (typeof window === 'undefined') return;
  const w = window as WindowWithAndroidBridge;
  if (w.__onAndroidPresenterMessage === dispatchAndroidPresenterMessage) return;
  priorAndroidMessageHandler = w.__onAndroidPresenterMessage;
  w.__onAndroidPresenterMessage = dispatchAndroidPresenterMessage;
};

const removeAndroidMessageDispatcher = () => {
  if (typeof window === 'undefined') return;
  const w = window as WindowWithAndroidBridge;
  if (w.__onAndroidPresenterMessage !== dispatchAndroidPresenterMessage) return;
  const prior = priorAndroidMessageHandler;
  if (prior && prior !== dispatchAndroidPresenterMessage) {
    w.__onAndroidPresenterMessage = prior;
  } else {
    delete w.__onAndroidPresenterMessage;
  }
  priorAndroidMessageHandler = undefined;
};

const dispatchAndroidDisplayChanged = (connected: boolean) => {
  const value = Boolean(connected);
  androidDisplayListeners.forEach((listener) => {
    try {
      listener(value);
    } catch {
      // Ignore listener errors so one bad subscriber cannot break the rest.
    }
  });
};

const ensureAndroidDisplayDispatcher = () => {
  if (typeof window === 'undefined') return;
  const w = window as WindowWithAndroidBridge;
  if (w.__onAndroidDisplayChanged === dispatchAndroidDisplayChanged) return;
  priorAndroidDisplayHandler = w.__onAndroidDisplayChanged;
  w.__onAndroidDisplayChanged = dispatchAndroidDisplayChanged;
};

const removeAndroidDisplayDispatcher = () => {
  if (typeof window === 'undefined') return;
  const w = window as WindowWithAndroidBridge;
  if (w.__onAndroidDisplayChanged !== dispatchAndroidDisplayChanged) return;
  const prior = priorAndroidDisplayHandler;
  if (prior && prior !== dispatchAndroidDisplayChanged) {
    w.__onAndroidDisplayChanged = prior;
  } else {
    delete w.__onAndroidDisplayChanged;
  }
  priorAndroidDisplayHandler = undefined;
};

export function subscribeAndroidDisplayChanges(
  listener: AndroidDisplayChangeListener
): () => void {
  androidDisplayListeners.add(listener);
  ensureAndroidDisplayDispatcher();
  return () => {
    androidDisplayListeners.delete(listener);
    if (androidDisplayListeners.size === 0) {
      removeAndroidDisplayDispatcher();
    }
  };
}

export function createPresenterSyncBridge(
  onMessage: (msg: PresenterSyncMessage) => void,
  options: PresenterSyncOptions = {}
): PresenterSyncBridge {
  const senderId = createCommandId();
  const seenNonces = new Set<string>();
  let channel: BroadcastChannel | null = null;
  let destroyed = false;

  // WebRTC PeerJS state (used when roomCode is present for Phone <-> TV sync)
  let peer: Peer | null = null;
  const openConnections = new Set<DataConnection>();
  const pendingConnections = new Set<DataConnection>();
  let retryTimer: number | null = null;
  let retryCount = 0;
  let unsubscribeAndroidDisplay: (() => void) | null = null;

  const normalizedRoom = normalizeRoomCode(options.roomCode);
  const role = options.role ?? 'host';
  const emitStatus = (status: PresenterSyncStatus, detail?: string) => {
    if (!destroyed) options.onStatusChange?.(status, detail);
  };

  const isNewNonce = (nonce: string): boolean => {
    if (seenNonces.has(nonce)) return false;
    seenNonces.add(nonce);
    if (seenNonces.size > MAX_SEEN_NONCES) {
      const oldest = seenNonces.values().next().value;
      if (oldest !== undefined) seenNonces.delete(oldest);
    }
    return true;
  };

  /**
   * Envelopes without `_nonce` still need duplicate protection: derive a stable
   * key from the payload so a replayed legacy message is ignored exactly once.
   */
  const buildFallbackDedupKey = (payload: PresenterSyncMessage): string => {
    const parts: string[] = [String(payload.type), payload.senderId];
    const record = payload as unknown as Record<string, unknown>;
    if (typeof record.commandId === 'string') parts.push(record.commandId);
    if (typeof record.timestamp === 'number') parts.push(`t:${record.timestamp}`);
    const snapshot = record.snapshot as { revision?: unknown } | undefined;
    if (snapshot && typeof snapshot.revision === 'number') {
      parts.push(`rev:${snapshot.revision}`);
    }
    return `fallback:${parts.join('|')}`;
  };

  const handleIncoming = (data: unknown) => {
    try {
      if (destroyed || !data || typeof data !== 'object') return;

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
        payload = data as PresenterSyncMessage;
      }

      if (!payload || typeof payload !== 'object') return;
      if (typeof payload.senderId !== 'string') return;
      if (payload.senderId === senderId) return;
      if (!isNewNonce(nonce ?? buildFallbackDedupKey(payload))) return;

      onMessage(payload);
    } catch {
      // Ignore malformed messages.
    }
  };

  // 1) Local same-browser BroadcastChannel transport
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

  // 2) Local same-browser localStorage storage-event fallback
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

  // 3) Android native Presentation WebView bridge hook (dispatcher keeps all bridges alive)
  const androidMessageHandler: AndroidMessageListener = (rawJson: string) => {
    if (destroyed) return;
    try {
      handleIncoming(JSON.parse(rawJson));
    } catch {
      // Ignore malformed payloads from native bridge
    }
  };
  androidMessageListeners.add(androidMessageHandler);
  ensureAndroidMessageDispatcher();

  // 4) Cross-device WebRTC P2P transport via PeerJS when roomCode is set
  const clearRetryTimer = () => {
    if (retryTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const attachConnection = (conn: DataConnection) => {
    pendingConnections.add(conn);

    conn.on('open', () => {
      pendingConnections.delete(conn);
      if (destroyed) {
        conn.close();
        return;
      }
      openConnections.add(conn);
      retryCount = 0;
      emitStatus('connected', normalizedRoom ?? undefined);
      options.onPeerOpen?.();
    });

    conn.on('data', (data) => {
      handleIncoming(data);
    });

    conn.on('close', () => {
      pendingConnections.delete(conn);
      openConnections.delete(conn);
      if (destroyed) return;
      if (role === 'tv') {
        emitStatus(openConnections.size > 0 ? 'connected' : 'waiting', normalizedRoom ?? undefined);
      } else if (openConnections.size === 0) {
        // Another live DataChannel still serves the show; only a full outage reconnects.
        emitStatus('reconnecting', normalizedRoom ?? undefined);
        scheduleHostReconnect();
      }
    });

    conn.on('error', () => {
      pendingConnections.delete(conn);
      openConnections.delete(conn);
      if (destroyed) return;
      if (role === 'host' && openConnections.size === 0) {
        emitStatus('reconnecting', normalizedRoom ?? undefined);
        scheduleHostReconnect();
      }
    });
  };

  const connectHostToTv = () => {
    if (destroyed || !peer || peer.destroyed || !normalizedRoom) return;
    if (openConnections.size > 0 || pendingConnections.size > 0) return;
    const tvPeerId = `${PEER_TV_PREFIX}${normalizedRoom.toLowerCase()}`;
    emitStatus(retryCount > 0 ? 'reconnecting' : 'connecting', normalizedRoom);
    try {
      const conn = peer.connect(tvPeerId, {
        reliable: true,
        serialization: 'json',
      });
      attachConnection(conn);
    } catch {
      scheduleHostReconnect();
    }
  };

  const scheduleHostReconnect = () => {
    if (destroyed || role !== 'host' || !normalizedRoom) return;
    clearRetryTimer();
    if (retryCount >= MAX_PEER_RETRIES) {
      emitStatus('error', 'TV unreachable — check room code or network');
      return;
    }
    retryCount += 1;
    const delay = Math.min(30_000, 1500 * Math.pow(1.6, retryCount));
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      if (destroyed) return;
      if (!peer || peer.destroyed) {
        startPeer();
      } else if (peer.disconnected) {
        peer.reconnect();
        connectHostToTv();
      } else {
        connectHostToTv();
      }
    }, delay);
  };

  const scheduleTvReconnect = () => {
    if (destroyed || role !== 'tv' || !normalizedRoom) return;
    clearRetryTimer();
    if (retryCount >= MAX_PEER_RETRIES) {
      emitStatus('error', 'Host unreachable — check room code or network');
      return;
    }
    retryCount += 1;
    const delay = Math.min(30_000, 1500 * Math.pow(1.6, retryCount));
    retryTimer = window.setTimeout(() => {
      retryTimer = null;
      if (!destroyed) startPeer();
    }, delay);
  };

  const startPeer = () => {
    if (destroyed || !normalizedRoom || typeof window === 'undefined') return;
    clearRetryTimer();
    // Connections belong to the Peer instance being replaced; never let a stale
    // attempt block the next one.
    pendingConnections.clear();
    if (peer && !peer.destroyed) {
      try {
        peer.destroy();
      } catch {
        // Ignore cleanup errors
      }
    }

    const peerConfig = {
      config: { iceServers: WEBRTC_ICE_SERVERS },
    };

    try {
      if (role === 'tv') {
        const tvPeerId = `${PEER_TV_PREFIX}${normalizedRoom.toLowerCase()}`;
        emitStatus(retryCount > 0 ? 'reconnecting' : 'connecting', normalizedRoom);
        peer = new Peer(tvPeerId, peerConfig);

        peer.on('open', () => {
          if (destroyed) return;
          retryCount = 0;
          emitStatus(openConnections.size > 0 ? 'connected' : 'waiting', normalizedRoom);
        });

        peer.on('connection', (conn) => {
          attachConnection(conn);
        });

        peer.on('disconnected', () => {
          if (destroyed || !peer || peer.destroyed) return;
          emitStatus('reconnecting', normalizedRoom);
          try {
            peer.reconnect();
          } catch {
            // Fall through to retry timer
          }
        });

        peer.on('error', (err: { type?: string }) => {
          if (destroyed) return;
          // On quick TV reload, PeerJS Cloud may briefly report unavailable-id
          // while the old socket times out; retry cleanly, but never forever.
          if (err?.type === 'unavailable-id' || err?.type === 'network' || err?.type === 'server-error') {
            emitStatus('reconnecting', normalizedRoom);
            scheduleTvReconnect();
          } else {
            emitStatus('error', err?.type ?? 'WebRTC error');
          }
        });
      } else {
        emitStatus(retryCount > 0 ? 'reconnecting' : 'connecting', normalizedRoom);
        peer = new Peer(peerConfig);

        peer.on('open', () => {
          if (destroyed) return;
          connectHostToTv();
        });

        peer.on('disconnected', () => {
          if (destroyed || !peer || peer.destroyed) return;
          emitStatus('reconnecting', normalizedRoom);
          try {
            peer.reconnect();
          } catch {
            scheduleHostReconnect();
          }
        });

        peer.on('error', (err: { type?: string }) => {
          if (destroyed) return;
          if (err?.type === 'peer-unavailable' || err?.type === 'network' || err?.type === 'server-error') {
            emitStatus('reconnecting', normalizedRoom);
            scheduleHostReconnect();
          } else {
            emitStatus('error', err?.type ?? 'WebRTC error');
          }
        });
      }
    } catch {
      emitStatus('error', 'WebRTC unavailable');
    }
  };

  if (isAndroidNativeBridgePresent()) {
    // Native Presentation display: the HDMI/Cast display is the "connection", so
    // report the real attachment state instead of a blanket 'connected'.
    const emitAndroidStatus = () => {
      emitStatus(
        isAndroidExternalDisplayConnected() ? 'connected' : 'waiting',
        'Android Display'
      );
    };
    emitAndroidStatus();
    unsubscribeAndroidDisplay = subscribeAndroidDisplayChanges(() => {
      if (destroyed) return;
      emitAndroidStatus();
    });
  } else if (normalizedRoom) {
    startPeer();
  } else {
    emitStatus('idle');
  }

  const post = (message: PresenterSyncMessage) => {
    const envelope: PresenterSyncEnvelope = {
      _nonce: createCommandId(),
      payload: message,
    };

    // 1. Same-browser BroadcastChannel
    if (channel) {
      try {
        channel.postMessage(envelope);
      } catch {
        // Ignore post failures
      }
    }

    // 2. Same-browser localStorage fallback (skip oversized envelopes: quota safety)
    try {
      if (typeof localStorage !== 'undefined') {
        const serialized = JSON.stringify(envelope);
        if (serialized.length <= MAX_STORAGE_ENVELOPE_BYTES) {
          localStorage.setItem(PRESENTER_STORAGE_KEY, serialized);
        }
      }
    } catch {
      // Ignore storage failures
    }

    // 3. Cross-device WebRTC DataChannels
    if (openConnections.size > 0) {
      openConnections.forEach((conn) => {
        if (conn.open) {
          try {
            conn.send(envelope);
          } catch {
            // Ignore transient channel write errors
          }
        }
      });
    }

    // 4. Native Android Presentation bridge (when wrapped in Capacitor APK)
    if (typeof window !== 'undefined') {
      const nativeBridge = (window as WindowWithAndroidBridge).__ANDROID_PRESENTER_BRIDGE__;
      if (nativeBridge?.postMessage) {
        try {
          nativeBridge.postMessage(JSON.stringify(envelope));
        } catch {
          // Ignore native bridge errors
        }
      }
    }
  };

  const destroy = () => {
    destroyed = true;
    clearRetryTimer();

    openConnections.forEach((conn) => {
      try {
        conn.close();
      } catch {
        // Ignore close errors
      }
    });
    openConnections.clear();
    pendingConnections.clear();

    if (peer) {
      try {
        peer.destroy();
      } catch {
        // Ignore peer destroy errors
      }
      peer = null;
    }

    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore close failures.
      }
      channel = null;
    }

    if (unsubscribeAndroidDisplay) {
      unsubscribeAndroidDisplay();
      unsubscribeAndroidDisplay = null;
    }

    androidMessageListeners.delete(androidMessageHandler);
    if (androidMessageListeners.size === 0) {
      removeAndroidMessageDispatcher();
    }

    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
    }
  };

  return { senderId, post, destroy };
}
