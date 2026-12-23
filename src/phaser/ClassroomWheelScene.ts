import Phaser from 'phaser';
import QRCode from 'qrcode';
import { ALPHABET, MASCOT_OWL_URL, STAGE_THEMES, VOWELS } from '../data/presets';
import { PuzzleItem, StageThemeId, TeamConfig, WheelWedgeConfig } from '../types/gamePack';
import { wrapPhraseForBoard } from '../utils/boardLayout';
import { soundEngine } from '../utils/sound';
import {
  HostMenuLoadNotice,
  HostMenuOverlay,
  HostMenuOverlayCallbacks,
  HostMenuOverlayState,
} from './HostMenuOverlay';
import {
  addHiDpiText,
  destroyChildrenSafely,
  hexToNum,
  isReducedMotionPreferred,
  PHASER_FONTS,
} from './uiKit';

export interface StageTeamState extends TeamConfig {
  score: number;
}

export type StageViewMode =
  | 'WHEEL_ACTIVE'
  | 'SWINGING_TO_LETTERS'
  | 'LETTERS_ACTIVE'
  | 'SWINGING_TO_WHEEL'
  | 'ROUND_SOLVED';

export interface TvPairingPayload {
  visible: boolean;
  roomCode: string;
  joinUrl: string;
  statusText?: string;
}

export interface StageStatePayload {
  packTitle: string;
  theme: StageThemeId;
  roundNumber: number;
  totalRounds: number;
  puzzle: PuzzleItem;
  revealedLetters: string[];
  showClue: boolean;
  wedges: WheelWedgeConfig[];
  teams: StageTeamState[];
  activeTeamIndex: number;
  canSpin: boolean;
  roundSolved: boolean;
  solvedByTeamName?: string;
  usedLetters?: string[];
  freeVowels?: boolean;
  vowelCost?: number;
  requireSpin?: boolean;
  canPickConsonant?: boolean;
  canPickVowel?: boolean;
  canToggleStageView?: boolean;
  hostMenu?: HostMenuOverlayState;
  hideHostMenuButton?: boolean;
  roundRevealOnly?: boolean;
  tvPairing?: TvPairingPayload;
}

export interface SceneCallbacks {
  onSpinComplete: (wedge: WheelWedgeConfig) => void;
  onWheelHubClick: () => void;
  onReady?: () => void;
  onLetterClick?: (letter: string) => void;
  onTeamPodiumClick?: (teamIndex: number) => void;
  onNextRoundClick?: () => void;
  onToggleStageViewClick?: () => void;
  onStageViewModeChange?: (mode: StageViewMode) => void;
  hostMenuCallbacks?: HostMenuOverlayCallbacks;
  hideHostMenuButton?: boolean;
}

interface TileEntry {
  char: string;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  text: Phaser.GameObjects.Text;
  starDot: Phaser.GameObjects.Image;
  revealed: boolean;
  localX: number;
  localY: number;
  w: number;
  h: number;
}

interface LetterTileEntry {
  letter: string;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  text: Phaser.GameObjects.Text;
  clickable: boolean;
  hitArea?: Phaser.GameObjects.Rectangle;
}

// Logical stage is 1280x720, rendered into a 2x (2560x1440) HiDPI backing canvas
export const STAGE_RENDER_SCALE = 2;

// Dynamic action stage geometry (1280x720 logical world)
const STAGE_CX = 640;
const STAGE_CY = 448; // callout banner center
// Giant hero spotlight roulette wheel (rim radius 200 -> spans y: 198..598 at rest)
const WHEEL_REST_X = 640;
const WHEEL_REST_Y = 398;
const WHEEL_OFF_X = -160;
const WHEEL_OFF_Y = 580;
const WHEEL_OFF_ANGLE = -38;
const WHEEL_OFF_SCALE = 0.82;
// A-Z letter board rest pose (spans y: 322..566 beneath the expanded puzzle board)
const LETTERS_REST_X = 640;
const LETTERS_REST_Y = 444;
const BOARD_OFF_X = 1440;
const BOARD_OFF_Y = 580;
const BOARD_OFF_ANGLE = 32;
const BOARD_OFF_SCALE = 0.86;

function hexLuminance(hex: string): number {
  const num = hexToNum(hex);
  const r = (num >> 16) & 0xff;
  const g = (num >> 8) & 0xff;
  const b = num & 0xff;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/**
 * uiKit types its teardown scene structurally so the module stays Phaser-free, while
 * Phaser's TweenManager narrows `killTweensOf` to `object | any[]`. This adapts the
 * real scene to that structural parameter without loosening the helper itself.
 */
function teardownScope(scene: Phaser.Scene) {
  return scene as unknown as Parameters<typeof destroyChildrenSafely>[0];
}

export class ClassroomWheelScene extends Phaser.Scene {
  private callbacks: SceneCallbacks;
  private state: StageStatePayload | null = null;
  private isSceneReady = false;
  private hostMenuOverlay?: HostMenuOverlay;
  private isHostMenuOpen = false;

  // Background & ambient
  private bgImage?: Phaser.GameObjects.Image;
  private ambientEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;

  // Top marquee header
  private headerBg?: Phaser.GameObjects.Graphics;
  private headerText?: Phaser.GameObjects.Text;

  // Owl mascot host
  private mascotContainer?: Phaser.GameObjects.Container;
  private mascotBobTween?: Phaser.Tweens.Tween;

  // Wheel objects
  private wheelRoot?: Phaser.GameObjects.Container;
  private wheelRotor?: Phaser.GameObjects.Container;
  private wheelBulbs: Phaser.GameObjects.Arc[] = [];
  private bulbToggle = false;
  private bulbStep = 0;
  private pointerContainer?: Phaser.GameObjects.Container;
  private hubButton?: Phaser.GameObjects.Container;
  private hubPulseTween?: Phaser.Tweens.Tween;
  private lettersCueContainer?: Phaser.GameObjects.Container;
  private lettersCueHit?: Phaser.GameObjects.Rectangle;
  private wheelSpotlight?: Phaser.GameObjects.Container;

  // Interactive A-Z letter board
  private letterBoardContainer?: Phaser.GameObjects.Container;
  private letterTiles: LetterTileEntry[] = [];
  private letterWheelButtonHit?: Phaser.GameObjects.Rectangle;
  private currentLetterBoardKey = '';

  // Stage view state machine & swing choreography
  private stageViewMode: StageViewMode = 'WHEEL_ACTIVE';
  private swingTimer?: Phaser.Time.TimerEvent;
  private focusMode: 'roulette' | 'letters' = 'roulette';

  // Wheel physics
  private wheelRotationDeg = 15;
  private wheelVelocity = 0;
  private isSpinning = false;
  private lastPegIndex = 0;
  private currentWedges: WheelWedgeConfig[] = [];

  // Puzzle board objects
  private boardContainer?: Phaser.GameObjects.Container;
  private boardToggleHit?: Phaser.GameObjects.Rectangle;
  private tiles: TileEntry[] = [];
  private tileRevealTimers: Phaser.Time.TimerEvent[] = [];
  private clueTextObj?: Phaser.GameObjects.Text;
  private clueBgObj?: Phaser.GameObjects.Graphics;
  private currentPuzzleKey = '';

  // Team podiums
  private podiumsContainer?: Phaser.GameObjects.Container;
  private lastScores: Record<string, number> = {};
  private currentPodiumKey = '';

  // Popups & celebration
  private bannerContainer?: Phaser.GameObjects.Container;
  private bannerHideTimer?: Phaser.Time.TimerEvent;
  private victoryContainer?: Phaser.GameObjects.Container;

  // TV Phone-Pairing QR card (auto-hides once teacher phone connects)
  private tvPairingContainer?: Phaser.GameObjects.Container;
  private tvPairingKey = '';
  private tvPairingRenderToken = 0;

  constructor(callbacks: SceneCallbacks) {
    super({ key: 'ClassroomWheelScene' });
    this.callbacks = callbacks;
  }

  public preload() {
    (Object.keys(STAGE_THEMES) as StageThemeId[]).forEach((themeId) => {
      this.load.image(`bg_${themeId}`, STAGE_THEMES[themeId].imageUrl);
    });
    this.load.image('mascot_owl', MASCOT_OWL_URL);
  }

  public create() {
    // Render 1280x720 logical coordinates onto the 2560x1440 HiDPI framebuffer
    this.cameras.main.setZoom(STAGE_RENDER_SCALE);
    this.cameras.main.centerOn(640, 360);

    this.createParticleTextures();
    this.setupBackground();
    this.setupTopHeader();
    this.setupMascotHost();
    this.setupWheelSpotlight();
    this.setupWheelSkeleton();
    this.setupLetterBoardSkeleton();

    // Pivot points: board hangs from its top-center, podiums center on their row
    this.boardContainer = this.add.container(640, 62).setDepth(10);
    this.podiumsContainer = this.add.container(640, 652).setDepth(12);
    this.bannerContainer = this.add.container(STAGE_CX, STAGE_CY).setDepth(28).setAlpha(0);
    this.victoryContainer = this.add.container(STAGE_CX, 380).setDepth(36).setAlpha(0);
    this.tvPairingContainer = this.add.container(146, 398).setDepth(42).setVisible(false).setAlpha(0);

    // Chasing carnival/TV marquee bulbs timer (warm gold chase idle, rainbow party wave while spinning!)
    const rainbowPalette = [0xfef08a, 0x38bdf8, 0xf472b6, 0x4ade80, 0xfacc15, 0xc084fc];
    this.time.addEvent({
      delay: 160,
      loop: true,
      callback: () => {
        this.bulbStep = (this.bulbStep + 1) % 60;
        if (this.isSpinning) {
          this.wheelBulbs.forEach((bulb, idx) => {
            const waveIdx = (idx + this.bulbStep) % rainbowPalette.length;
            const isCrest = (idx + this.bulbStep) % 3 === 0;
            bulb.setFillStyle(rainbowPalette[waveIdx], isCrest ? 1 : 0.78);
            bulb.setScale(isCrest ? 1.28 : 0.92);
          });
        } else if (this.bulbStep % 3 === 0) {
          this.bulbToggle = !this.bulbToggle;
          this.wheelBulbs.forEach((bulb, idx) => {
            const isLit = (idx % 2 === 0) === this.bulbToggle;
            bulb.setFillStyle(isLit ? 0xfef08a : 0xf59e0b, isLit ? 1 : 0.65);
            bulb.setScale(isLit ? 1.18 : 0.88);
          });
        }
      },
    });

    // Native Phaser Teacher Host Menu overlay (corner button, modal, drag-drop, toast)
    // Skipped entirely on projected TV / split-screen TV panes (hideHostMenuButton).
    if (this.callbacks.hostMenuCallbacks && !this.callbacks.hideHostMenuButton) {
      this.hostMenuOverlay = new HostMenuOverlay(this, this.callbacks.hostMenuCallbacks);
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.tvPairingRenderToken += 1;
      this.hostMenuOverlay?.destroy();
      this.hostMenuOverlay = undefined;
    });

    this.isSceneReady = true;
    if (this.state) {
      this.applyState(this.state, true);
    }
    // Boot in Giant Spotlight Roulette mode: compact board, hidden clue, compact podiums
    this.applyFocusLayout('roulette', true);
    this.callbacks.onReady?.();
  }

  public update(time: number, delta: number) {
    const dt = Math.min(34, delta) / 16.667;

    // Rotating golden sunburst aura behind the hero wheel (energizes while spinning!)
    if (this.wheelSpotlight && this.wheelSpotlight.visible) {
      this.wheelSpotlight.angle += (this.isSpinning ? 1.15 : 0.16) * dt;
      if (this.isSpinning && !isReducedMotionPreferred()) {
        const pulse = 1 + Math.sin(time * 0.012) * 0.045;
        this.wheelSpotlight.setScale(pulse);
      } else if (Math.abs(this.wheelSpotlight.scaleX - 1) > 0.005) {
        this.wheelSpotlight.setScale(1);
      }
    }

    if (!this.isSpinning || !this.wheelRotor || this.currentWedges.length === 0) {
      if (this.pointerContainer && Math.abs(this.pointerContainer.angle) > 0.2) {
        this.pointerContainer.angle *= 0.82;
      }
      return;
    }

    this.wheelRotationDeg += this.wheelVelocity * dt;
    this.wheelVelocity *= Math.pow(0.986, dt);

    const sliceDeg = 360 / this.currentWedges.length;
    const normalized = ((-this.wheelRotationDeg % 360) + 360) % 360;
    const pegIndex = Math.floor(normalized / sliceDeg);

    if (pegIndex !== this.lastPegIndex) {
      this.lastPegIndex = pegIndex;
      soundEngine.playPegTick(Math.min(1, this.wheelVelocity / 20));
      if (this.pointerContainer) {
        this.pointerContainer.angle = -Math.min(32, 13 + this.wheelVelocity * 0.95);
      }
      if (!isReducedMotionPreferred() && pegIndex % 2 === 0 && this.wheelVelocity > 2.2) {
        this.burstStarsAt(WHEEL_REST_X, WHEEL_REST_Y - 190, 3);
      }
    } else if (this.pointerContainer) {
      this.pointerContainer.angle *= 0.78;
    }

    // Gentle nudge past peg boundaries when nearly stopped. Wheels with more than
    // ~150 wedges have sub-2.4deg slices, where the nudge window would cover the
    // whole slice and keep re-accelerating the rotor forever.
    const offsetInSlice = normalized % sliceDeg;
    if (
      sliceDeg > 2.4 &&
      this.wheelVelocity < 0.22 &&
      (offsetInSlice < 1.2 || offsetInSlice > sliceDeg - 1.2)
    ) {
      this.wheelVelocity = 0.24;
    }

    this.wheelRotor.angle = this.wheelRotationDeg % 360;

    if (this.wheelVelocity <= 0.05) {
      this.isSpinning = false;
      this.wheelVelocity = 0;
      if (this.pointerContainer) this.pointerContainer.angle = 0;

      const finalNorm = ((-this.wheelRotationDeg % 360) + 360) % 360;
      const landedIndex = Math.floor(finalNorm / sliceDeg) % this.currentWedges.length;
      const landed = this.currentWedges[landedIndex];

      const isHazard =
        landed.type === 'OOPS_HALF' ||
        landed.type === 'BANKRUPT' ||
        landed.type === 'SKIP_TURN';

      if (isHazard) {
        if (this.wheelRoot && !isReducedMotionPreferred()) {
          this.tweens.add({
            targets: this.wheelRoot,
            x: WHEEL_REST_X + 10,
            duration: 60,
            yoyo: true,
            repeat: 2,
            ease: 'Sine.easeInOut',
            onComplete: () => {
              if (this.wheelRoot && this.stageViewMode === 'WHEEL_ACTIVE') {
                this.wheelRoot.x = WHEEL_REST_X;
              }
            },
          });
        }
        this.sympathizeMascot();
      } else {
        if (this.wheelRoot && !isReducedMotionPreferred()) {
          this.tweens.add({
            targets: this.wheelRoot,
            scale: 1.055,
            duration: 140,
            yoyo: true,
            ease: 'Back.easeOut',
            onComplete: () => {
              if (this.wheelRoot && this.stageViewMode === 'WHEEL_ACTIVE') {
                this.wheelRoot.setScale(1);
              }
            },
          });
        }
        this.burstStarsAt(WHEEL_REST_X, WHEEL_REST_Y - 194, 30);
        this.celebrateMascot(false);
      }

      this.callbacks.onSpinComplete(landed);
      this.syncStageCues();
    }
  }

  public syncState(next: StageStatePayload) {
    const prev = this.state;
    this.state = next;
    if (!this.isSceneReady) return;

    const themeChanged = !prev || prev.theme !== next.theme;
    const wedgesChanged =
      !prev ||
      prev.wedges.length !== next.wedges.length ||
      JSON.stringify(prev.wedges) !== JSON.stringify(next.wedges);
    const puzzleKey = `${next.roundNumber}-${next.puzzle.id}-${next.puzzle.phrase}-${next.puzzle.category}`;
    const puzzleChanged = puzzleKey !== this.currentPuzzleKey;

    this.applyState(next, themeChanged || wedgesChanged || puzzleChanged, prev);
  }

  public setDraggingJson(dragging: boolean) {
    this.hostMenuOverlay?.setDraggingJson(dragging);
  }

  public showToast(notice: HostMenuLoadNotice | null) {
    this.hostMenuOverlay?.showToast(notice);
  }

  public triggerSpin() {
    if (!this.isSceneReady || this.isSpinning || this.currentWedges.length === 0) return;
    if (this.state?.roundSolved) return;
    if (this.stageViewMode !== 'WHEEL_ACTIVE') {
      // Remote CMD_SPIN resilience: swing back to the roulette first so the
      // spin never silently drops while the TV sits on LETTERS_ACTIVE.
      this.swingToWheel(true);
    }
    this.isSpinning = true;
    this.wheelVelocity = 17 + Math.random() * 10;
    const sliceDeg = 360 / this.currentWedges.length;
    const normalized = ((-this.wheelRotationDeg % 360) + 360) % 360;
    this.lastPegIndex = Math.floor(normalized / sliceDeg);

    // Quick playful anticipation bounce on wheel hub & wheel rim + star spark burst
    if (this.hubButton) {
      this.tweens.add({
        targets: this.hubButton,
        scale: 0.85,
        duration: 95,
        yoyo: true,
        ease: 'Back.easeOut',
      });
    }
    if (this.wheelRoot && !isReducedMotionPreferred()) {
      this.tweens.add({
        targets: this.wheelRoot,
        scale: 1.045,
        duration: 120,
        yoyo: true,
        ease: 'Back.easeOut',
      });
      this.burstStarsAt(WHEEL_REST_X, WHEEL_REST_Y, 14);
    }
    this.syncStageCues();
  }

  public getStageViewMode(): StageViewMode {
    return this.stageViewMode;
  }

  public isTransitioning(): boolean {
    return (
      this.stageViewMode === 'SWINGING_TO_LETTERS' ||
      this.stageViewMode === 'SWINGING_TO_WHEEL'
    );
  }

  public swingToLetters() {
    if (!this.isSceneReady || !this.wheelRoot || !this.letterBoardContainer) return;
    if (
      this.isSpinning ||
      this.stageViewMode === 'LETTERS_ACTIVE' ||
      this.stageViewMode === 'SWINGING_TO_LETTERS' ||
      this.stageViewMode === 'ROUND_SOLVED'
    ) {
      return;
    }

    const wheel = this.wheelRoot;
    const board = this.letterBoardContainer;

    this.cancelSwingTimer();
    this.tweens.killTweensOf([wheel, board]);
    this.setStageViewMode('SWINGING_TO_LETTERS');
    soundEngine.playSwingWhoosh('to-letters');
    // Simultaneously expand puzzle board, clue & podiums into Letter focus
    this.applyFocusLayout('letters', false);

    if (isReducedMotionPreferred()) {
      this.tweens.add({
        targets: wheel,
        alpha: 0,
        duration: 120,
        onComplete: () => wheel.setVisible(false),
      });
      board
        .setPosition(LETTERS_REST_X, LETTERS_REST_Y)
        .setAngle(0)
        .setScale(1)
        .setAlpha(0)
        .setVisible(true);
      this.tweens.add({
        targets: board,
        alpha: 1,
        duration: 120,
        onComplete: () => this.setStageViewMode('LETTERS_ACTIVE'),
      });
      return;
    }

    // Wheel swings out to the lower-left with a pendulum tilt
    this.tweens.add({
      targets: wheel,
      x: WHEEL_OFF_X,
      y: WHEEL_OFF_Y,
      angle: WHEEL_OFF_ANGLE,
      scale: WHEEL_OFF_SCALE,
      alpha: 0,
      duration: 480,
      ease: 'Back.easeIn',
      onComplete: () => wheel.setVisible(false),
    });

    // Letter board springs in from the lower-right, overlapping the wheel exit
    board
      .setPosition(BOARD_OFF_X, BOARD_OFF_Y)
      .setAngle(BOARD_OFF_ANGLE)
      .setScale(BOARD_OFF_SCALE)
      .setAlpha(0)
      .setVisible(true);
    this.swingTimer = this.time.delayedCall(140, () => {
      this.tweens.add({
        targets: board,
        x: LETTERS_REST_X,
        y: LETTERS_REST_Y,
        angle: 0,
        scale: 1,
        alpha: 1,
        duration: 520,
        ease: 'Back.easeOut',
        onComplete: () => this.setStageViewMode('LETTERS_ACTIVE'),
      });
    });
  }

  public swingToWheel(immediate = false) {
    if (!this.isSceneReady || !this.wheelRoot || !this.letterBoardContainer) return;

    const wheel = this.wheelRoot;
    const board = this.letterBoardContainer;

    if (immediate) {
      this.cancelSwingTimer();
      this.tweens.killTweensOf([wheel, board]);
      board
        .setPosition(BOARD_OFF_X, BOARD_OFF_Y)
        .setAngle(BOARD_OFF_ANGLE)
        .setScale(BOARD_OFF_SCALE)
        .setAlpha(0)
        .setVisible(false);
      wheel
        .setPosition(WHEEL_REST_X, WHEEL_REST_Y)
        .setAngle(0)
        .setScale(1)
        .setAlpha(1)
        .setVisible(true);
      this.setStageViewMode(this.state?.roundSolved ? 'ROUND_SOLVED' : 'WHEEL_ACTIVE');
      this.applyFocusLayout('roulette', true);
      this.syncStageCues();
      return;
    }

    if (
      this.stageViewMode === 'WHEEL_ACTIVE' ||
      this.stageViewMode === 'SWINGING_TO_WHEEL' ||
      this.stageViewMode === 'ROUND_SOLVED' ||
      this.isSpinning
    ) {
      return;
    }

    this.cancelSwingTimer();
    this.tweens.killTweensOf([wheel, board]);
    this.setStageViewMode('SWINGING_TO_WHEEL');
    soundEngine.playSwingWhoosh('to-wheel');
    // Simultaneously collapse puzzle board, clue & podiums into Roulette focus
    this.applyFocusLayout('roulette', false);

    if (isReducedMotionPreferred()) {
      this.tweens.add({
        targets: board,
        alpha: 0,
        duration: 120,
        onComplete: () => board.setVisible(false),
      });
      wheel
        .setPosition(WHEEL_REST_X, WHEEL_REST_Y)
        .setAngle(0)
        .setScale(1)
        .setAlpha(0)
        .setVisible(true);
      this.tweens.add({
        targets: wheel,
        alpha: 1,
        duration: 120,
        onComplete: () => this.setStageViewMode('WHEEL_ACTIVE'),
      });
      return;
    }

    // Letter board swings out to the lower-right
    this.tweens.add({
      targets: board,
      x: BOARD_OFF_X,
      y: BOARD_OFF_Y,
      angle: BOARD_OFF_ANGLE,
      scale: BOARD_OFF_SCALE,
      alpha: 0,
      duration: 420,
      ease: 'Back.easeIn',
      onComplete: () => board.setVisible(false),
    });

    // Wheel swings back in from the lower-left
    wheel
      .setPosition(WHEEL_OFF_X, WHEEL_OFF_Y)
      .setAngle(WHEEL_OFF_ANGLE)
      .setScale(WHEEL_OFF_SCALE)
      .setAlpha(0)
      .setVisible(true);
    this.swingTimer = this.time.delayedCall(130, () => {
      this.tweens.add({
        targets: wheel,
        x: WHEEL_REST_X,
        y: WHEEL_REST_Y,
        angle: 0,
        scale: 1,
        alpha: 1,
        duration: 480,
        ease: 'Back.easeOut',
        onComplete: () => this.setStageViewMode('WHEEL_ACTIVE'),
      });
    });
  }

  private setStageViewMode(mode: StageViewMode) {
    if (this.stageViewMode === mode) return;
    this.stageViewMode = mode;
    this.callbacks.onStageViewModeChange?.(mode);
    this.syncStageCues();
  }

  private cancelSwingTimer() {
    if (this.swingTimer) {
      this.swingTimer.remove(false);
      this.swingTimer = undefined;
    }
  }

  private isLetterBoardInteractive(): boolean {
    return (
      this.stageViewMode === 'LETTERS_ACTIVE' && !this.isSpinning && !this.state?.roundSolved
    );
  }

  private isLetterTileClickable(entry: LetterTileEntry): boolean {
    return entry.clickable && this.isLetterBoardInteractive();
  }

  private setHitEnabled(obj: Phaser.GameObjects.GameObject | undefined, enabled: boolean) {
    if (!obj) return;
    if (enabled) {
      if (obj.input) {
        obj.input.enabled = true;
      } else {
        obj.setInteractive({ useHandCursor: true });
      }
    } else if (obj.input) {
      obj.input.enabled = false;
    }
  }

  private syncStageCues() {
    const state = this.state;
    const solved = Boolean(state?.roundSolved);
    const wheelActive = this.stageViewMode === 'WHEEL_ACTIVE';

    // SPIN hub pulse only while the wheel is active and spinnable
    if (this.hubPulseTween) {
      if (state && state.canSpin && wheelActive && !this.isSpinning && !solved) {
        if (!this.hubPulseTween.isPlaying()) this.hubPulseTween.resume();
      } else {
        this.hubPulseTween.pause();
        this.hubButton?.setScale(1);
      }
    }

    // "LETTERS" cue pill tucked beside the wheel
    const showCue = (state?.canToggleStageView ?? true) && !this.isSpinning && !solved;
    this.lettersCueContainer?.setVisible(showCue);
    this.setHitEnabled(this.lettersCueHit, showCue && wheelActive);

    // Collapsed puzzle board doubles as a Letters toggle during Roulette Time
    this.setHitEnabled(
      this.boardToggleHit,
      showCue && wheelActive && this.focusMode === 'roulette'
    );

    // Letter tiles + wheel button are interactive only while letters are active
    const lettersInteractive = this.isLetterBoardInteractive();
    this.letterTiles.forEach((entry) => {
      this.setHitEnabled(entry.hitArea, lettersInteractive && entry.clickable);
    });
    this.setHitEnabled(this.letterWheelButtonHit, lettersInteractive);
  }

  private settleForRoundSolved() {
    this.cancelSwingTimer();
    const wheel = this.wheelRoot;
    const board = this.letterBoardContainer;
    if (!wheel || !board) {
      this.setStageViewMode('ROUND_SOLVED');
      this.applyFocusLayout('letters', false);
      return;
    }
    this.tweens.killTweensOf([wheel, board]);

    const boardWasActive =
      this.stageViewMode === 'LETTERS_ACTIVE' ||
      this.stageViewMode === 'SWINGING_TO_LETTERS';

    // Round Solved always settles into Letter focus: the giant wheel parks
    // off-stage so the full Puzzle Board, Clue & Podiums sit behind the victory.
    wheel
      .setPosition(WHEEL_OFF_X, WHEEL_OFF_Y)
      .setAngle(WHEEL_OFF_ANGLE)
      .setScale(WHEEL_OFF_SCALE)
      .setAlpha(0)
      .setVisible(false);
    if (boardWasActive) {
      board
        .setPosition(LETTERS_REST_X, LETTERS_REST_Y)
        .setAngle(0)
        .setScale(1)
        .setAlpha(1)
        .setVisible(true);
    } else {
      board
        .setPosition(BOARD_OFF_X, BOARD_OFF_Y)
        .setAngle(BOARD_OFF_ANGLE)
        .setScale(BOARD_OFF_SCALE)
        .setAlpha(0)
        .setVisible(false);
    }
    this.setStageViewMode('ROUND_SOLVED');
    this.applyFocusLayout('letters', false);
  }

  public showCalloutBanner(
    headline: string,
    subline: string,
    bgHex = '#F59E0B',
    textHex = '#0F172A'
  ) {
    if (!this.isSceneReady || !this.bannerContainer) return;

    if (this.bannerHideTimer) {
      this.bannerHideTimer.remove(false);
    }
    this.bannerContainer.removeAll(true);

    const width = Math.min(720, Math.max(380, headline.length * 24 + 90));
    const height = subline ? 104 : 76;

    const bg = this.add.graphics();
    bg.fillStyle(0x0f172a, 0.35);
    bg.fillRoundedRect(-width / 2 + 5, -height / 2 + 6, width, height, 24);
    bg.fillStyle(hexToNum(bgHex), 1);
    bg.fillRoundedRect(-width / 2, -height / 2, width, height, 24);
    bg.lineStyle(5, 0xffffff, 1);
    bg.strokeRoundedRect(-width / 2, -height / 2, width, height, 24);

    const titleObj = this.addText(0, subline ? -15 : 0, headline, {
      fontFamily: PHASER_FONTS.display,
      fontSize: '36px',
      fontStyle: 'bold',
      color: textHex,
    }).setOrigin(0.5);

    this.bannerContainer.add([bg, titleObj]);

    if (subline) {
      const subObj = this.addText(0, 22, subline, {
        fontFamily: PHASER_FONTS.sans,
        fontSize: '18px',
        fontStyle: 'bold',
        color: textHex,
      })
        .setOrigin(0.5)
        .setAlpha(0.92);
      this.bannerContainer.add(subObj);
    }

    this.bannerContainer.setScale(0.4).setAlpha(0);
    this.tweens.killTweensOf(this.bannerContainer);
    this.tweens.add({
      targets: this.bannerContainer,
      scale: 1,
      alpha: 1,
      duration: 280,
      ease: 'Back.easeOut',
    });

    this.bannerHideTimer = this.time.delayedCall(1900, () => {
      if (!this.bannerContainer) return;
      this.tweens.add({
        targets: this.bannerContainer,
        scale: 0.85,
        alpha: 0,
        duration: 220,
        ease: 'Quad.easeIn',
      });
    });
  }

  public celebrateMascot(big = false) {
    if (!this.mascotContainer) return;
    this.tweens.add({
      targets: this.mascotContainer,
      y: big ? 54 : 68,
      scaleX: big ? 1.2 : 1.12,
      scaleY: big ? 1.2 : 1.12,
      angle: big ? 12 : 8,
      duration: 165,
      yoyo: true,
      repeat: big ? 3 : 1,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (this.mascotContainer) {
          this.mascotContainer.setPosition(1192, 84).setAngle(0).setScale(1);
        }
      },
    });
    this.burstStarsAt(1192, 84, big ? 28 : 12);
  }

  public sympathizeMascot() {
    if (!this.mascotContainer) return;
    this.tweens.add({
      targets: this.mascotContainer,
      angle: -12,
      scaleX: 1.06,
      scaleY: 0.93,
      duration: 140,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        if (this.mascotContainer) {
          this.mascotContainer.setAngle(0).setScale(1);
        }
      },
    });
  }

  public launchVictoryConfetti() {
    if (!this.isSceneReady) return;
    const colors = [0xef4444, 0xf59e0b, 0x10b981, 0x3b82f6, 0xec4899, 0xfef08a, 0xa855f7];

    const leftCannon = this.add.particles(90, 690, 'particle_confetti', {
      speed: { min: 440, max: 790 },
      angle: { min: -78, max: -28 },
      gravityY: 420,
      lifespan: 2600,
      scale: { start: 0.78, end: 0.3 },
      rotate: { min: 0, max: 360 },
      tint: colors,
      emitting: false,
    });
    leftCannon.setDepth(40);
    leftCannon.explode(70);

    const rightCannon = this.add.particles(1190, 690, 'particle_confetti', {
      speed: { min: 440, max: 790 },
      angle: { min: -152, max: -102 },
      gravityY: 420,
      lifespan: 2600,
      scale: { start: 0.78, end: 0.3 },
      rotate: { min: 0, max: 360 },
      tint: colors,
      emitting: false,
    });
    rightCannon.setDepth(40);
    rightCannon.explode(70);

    const topShower = this.add.particles(STAGE_CX, 60, 'particle_confetti', {
      speed: { min: 140, max: 380 },
      angle: { min: 35, max: 145 },
      gravityY: 280,
      lifespan: 2600,
      scale: { start: 0.72, end: 0.28 },
      rotate: { min: 0, max: 360 },
      tint: colors,
      emitting: false,
    });
    topShower.setDepth(40);
    topShower.explode(55);

    this.burstStarsAt(STAGE_CX, 280, 34);

    this.time.delayedCall(2900, () => {
      leftCannon.destroy();
      rightCannon.destroy();
      topShower.destroy();
    });

    this.celebrateMascot(true);
  }

  // World-space popup anchor above a team podium, matching rebuildTeamPodiums layout.
  private getPodiumWorldPos(teamIndex: number): { x: number; y: number } {
    const teams = this.state?.teams ?? [];
    const count = Math.max(1, teams.length);
    const totalSpan = 1180;
    const gap = 22;
    const cardW = Math.min(290, Math.floor((totalSpan - gap * (count - 1)) / count));
    const rowWidth = count * cardW + (count - 1) * gap;
    const clampedIdx = Math.max(0, Math.min(teamIndex, count - 1));
    const localX = -rowWidth / 2 + clampedIdx * (cardW + gap) + cardW / 2;
    const pc = this.podiumsContainer;
    if (!pc) {
      return { x: 640 + localX, y: 652 - 52 };
    }
    return {
      x: pc.x + localX * pc.scaleX,
      y: pc.y - 52 * pc.scaleY,
    };
  }

  public showScoreBurst(teamIndex: number, delta: number) {
    if (!this.isSceneReady || delta === 0) return;
    const { x: popX, y: popY } = this.getPodiumWorldPos(teamIndex);
    const floatTxt = this.addText(popX, popY, delta > 0 ? `+${delta}!` : `${delta}!`, {
      fontFamily: PHASER_FONTS.display,
      fontSize: '32px',
      fontStyle: 'bold',
      color: delta > 0 ? '#4ADE80' : '#FB7185',
      stroke: '#0F172A',
      strokeThickness: 6,
    })
      .setOrigin(0.5)
      .setScale(0.4)
      .setDepth(32);

    if (delta > 0 && !isReducedMotionPreferred()) {
      this.burstStarsAt(popX, popY, 10);
    }

    this.tweens.add({
      targets: floatTxt,
      scale: 1.15,
      duration: 180,
      ease: 'Back.easeOut',
    });

    this.tweens.add({
      targets: floatTxt,
      y: popY - 78,
      alpha: 0,
      duration: 1200,
      ease: 'Quad.easeOut',
      onComplete: () => floatTxt.destroy(),
    });
  }

  public triggerSympathizeAndDeduct(
    teamIndex: number,
    penalty: number,
    headline: string,
    subtitle: string
  ) {
    if (!this.isSceneReady) return;
    this.sympathizeMascot();
    if (penalty > 0) {
      this.showScoreBurst(teamIndex, -Math.abs(penalty));
    }
    this.showCalloutBanner(headline, subtitle, '#E11D48', '#FFFFFF');
  }

  private applyState(
    next: StageStatePayload,
    forceRebuild: boolean,
    prev?: StageStatePayload | null
  ) {
    const themeMeta = STAGE_THEMES[next.theme];

    // 1. Background & ambient particles
    if (this.bgImage && (!prev || prev.theme !== next.theme || forceRebuild)) {
      this.bgImage.setTexture(`bg_${next.theme}`);
      this.fitCoverBackground(this.bgImage);
      this.rebuildAmbientParticles(next.theme);
    }

    // 2. Top marquee header (y: 10..52, top-left corner kept clear for Host Menu)
    if (this.headerText && this.headerBg) {
      this.headerText.setText(
        `${next.packTitle}   •   Round ${next.roundNumber} of ${next.totalRounds}`
      );
      this.headerBg.clear();
      this.headerBg.fillStyle(themeMeta.boardBgHex, 0.92);
      this.headerBg.fillRoundedRect(260, 10, 760, 42, 21);
      this.headerBg.lineStyle(3, themeMeta.boardFrameHex, 1);
      this.headerBg.strokeRoundedRect(260, 10, 760, 42, 21);
    }

    // 3. Wheel wedges
    const wedgesChanged =
      this.currentWedges.length !== next.wedges.length ||
      JSON.stringify(this.currentWedges) !== JSON.stringify(next.wedges);
    if (wedgesChanged) {
      this.currentWedges = next.wedges;
      this.rebuildWheelSlices(next.wedges);
    }
    // A wheel with no slices can never keep the spin latch: without this the stage
    // stays "spinning" forever because update() bails before it can stop the rotor.
    if (this.currentWedges.length === 0) {
      this.isSpinning = false;
      this.wheelVelocity = 0;
      if (this.pointerContainer) this.pointerContainer.angle = 0;
    }

    // 4. Puzzle Board
    const puzzleKey = `${next.roundNumber}-${next.puzzle.id}-${next.puzzle.phrase}-${next.puzzle.category}`;
    const puzzleChanged = puzzleKey !== this.currentPuzzleKey;
    if (puzzleChanged || (prev && prev.theme !== next.theme)) {
      this.currentPuzzleKey = puzzleKey;
      this.rebuildPuzzleBoard(next);
    } else {
      this.syncRevealedTiles(next.revealedLetters);
      this.syncClueVisibility(next);
    }

    // 5. Interactive letter board (re-syncs on any letter/rules/theme change)
    const letterBoardKey = JSON.stringify([
      next.theme,
      puzzleKey,
      next.usedLetters ?? next.revealedLetters,
      next.revealedLetters,
      next.canPickConsonant ?? true,
      next.canPickVowel ?? true,
      next.freeVowels ?? false,
      next.vowelCost ?? 150,
      next.roundSolved,
    ]);
    if (letterBoardKey !== this.currentLetterBoardKey || forceRebuild) {
      this.currentLetterBoardKey = letterBoardKey;
      this.rebuildLetterBoard(next);
    }

    // 6. Team Podiums
    this.rebuildTeamPodiums(next);

    // 7. Stage view transitions: solve freezes the stage, new rounds reset to the wheel
    const solvedNow = next.roundSolved && !prev?.roundSolved;
    const unsolvedNow = Boolean(prev && !next.roundSolved && prev.roundSolved);
    if (solvedNow) {
      this.settleForRoundSolved();
    } else if (prev && (unsolvedNow || puzzleChanged)) {
      this.swingToWheel(true);
    }

    // 8. Victory banner state
    if (next.roundSolved) {
      if (!prev?.roundSolved) {
        this.showVictoryOverlay(next);
      }
    } else if (this.victoryContainer) {
      this.victoryContainer.setAlpha(0).removeAll(true);
    }

    // 9. Refresh interactive cues (hub pulse, toggle pills, tile input)
    this.syncStageCues();

    // 10. Native Phaser Host Menu overlay state sync
    const hideMenu = Boolean(this.callbacks.hideHostMenuButton || next.hideHostMenuButton);
    if (hideMenu) {
      // Projected TV / split-screen TV pane: never show the host menu button or modal.
      this.isHostMenuOpen = false;
      this.hostMenuOverlay?.setCornerButtonVisible(false);
      if (next.hostMenu) {
        this.hostMenuOverlay?.sync({ ...next.hostMenu, isOpen: false, isDraggingJson: false });
      }
    } else {
      this.hostMenuOverlay?.setCornerButtonVisible(true);
      this.isHostMenuOpen = Boolean(next.hostMenu?.isOpen);
      if (next.hostMenu) {
        this.hostMenuOverlay?.sync(next.hostMenu);
      }
    }

    // 11. TV Phone-Pairing QR card (pure Phaser, auto-hides once phone connects)
    this.syncTvPairingCard(next.tvPairing);
  }

  private syncTvPairingCard(pairing?: TvPairingPayload) {
    const container = this.tvPairingContainer;
    if (!container) return;

    const visible = Boolean(pairing?.visible && pairing.roomCode && pairing.joinUrl);
    const nextKey = visible
      ? `${pairing!.roomCode}|${pairing!.joinUrl}|${pairing!.statusText ?? ''}`
      : '';

    if (nextKey === this.tvPairingKey) return;
    this.tvPairingKey = nextKey;
    const token = ++this.tvPairingRenderToken;
    this.tweens.killTweensOf(container);

    if (!visible) {
      if (!container.visible) {
        container.removeAll(true);
        return;
      }
      if (isReducedMotionPreferred()) {
        container.removeAll(true);
        container.setVisible(false).setAlpha(0);
      } else {
        this.tweens.add({
          targets: container,
          alpha: 0,
          scale: 0.92,
          duration: 220,
          ease: 'Quad.easeIn',
          onComplete: () => {
            if (token !== this.tvPairingRenderToken) return;
            container.removeAll(true);
            container.setVisible(false).setScale(1);
          },
        });
      }
      return;
    }

    const roomCode = pairing!.roomCode;
    const joinUrl = pairing!.joinUrl;
    const statusText = pairing!.statusText ?? 'Waiting for phone…';
    const qrCanvas = document.createElement('canvas');

    void QRCode.toCanvas(qrCanvas, joinUrl, {
      width: 176 * STAGE_RENDER_SCALE,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then(() => {
        if (!this.isSceneReady || token !== this.tvPairingRenderToken || !this.tvPairingContainer) {
          return;
        }
        const texKey = 'tv_pairing_qr_tex';
        if (this.textures.exists(texKey)) {
          this.textures.remove(texKey);
        }
        this.textures.addCanvas(texKey, qrCanvas);

        const c = this.tvPairingContainer;
        c.removeAll(true);

        const cardW = 232;
        const cardH = 312;
        const bg = this.add.graphics();
        bg.fillStyle(0x020617, 0.42);
        bg.fillRoundedRect(-cardW / 2 + 4, -cardH / 2 + 6, cardW, cardH, 22);
        bg.fillStyle(0x0f172a, 0.95);
        bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 22);
        bg.lineStyle(3, 0xfacc15, 0.95);
        bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 22);
        bg.lineStyle(1, 0xffffff, 0.18);
        bg.strokeRoundedRect(-cardW / 2 + 6, -cardH / 2 + 6, cardW - 12, cardH - 12, 16);

        // High-contrast white frame behind the QR code for easy phone scanning
        bg.fillStyle(0xffffff, 1);
        bg.fillRoundedRect(-94, -104, 188, 188, 14);
        c.add(bg);

        const title = this.addText(0, -134, 'SCAN WITH PHONE', {
          fontFamily: PHASER_FONTS.display,
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#FACC15',
          align: 'center',
        }).setOrigin(0.5);

        const subtitle = this.addText(0, -114, 'Teacher Remote Menu', {
          fontFamily: PHASER_FONTS.sans,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#CBD5E1',
          align: 'center',
        }).setOrigin(0.5);

        const qrImg = this.add.image(0, -10, texKey).setDisplaySize(176, 176);

        const codeBg = this.add.graphics();
        codeBg.fillStyle(0x1e293b, 1);
        codeBg.fillRoundedRect(-84, 94, 168, 34, 10);
        codeBg.lineStyle(1.5, 0xfacc15, 0.85);
        codeBg.strokeRoundedRect(-84, 94, 168, 34, 10);

        const codeLabel = this.addText(0, 111, `ROOM  ${roomCode}`, {
          fontFamily: PHASER_FONTS.mono,
          fontSize: '17px',
          fontStyle: 'bold',
          color: '#FFFFFF',
          align: 'center',
        }).setOrigin(0.5);

        const status = this.addText(0, 141, statusText, {
          fontFamily: PHASER_FONTS.sans,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#94A3B8',
          align: 'center',
        }).setOrigin(0.5);

        c.add([title, subtitle, qrImg, codeBg, codeLabel, status]);

        const wasHidden = !c.visible;
        c.setVisible(true);
        if (wasHidden && !isReducedMotionPreferred()) {
          c.setAlpha(0).setScale(0.92);
          this.tweens.add({
            targets: c,
            alpha: 1,
            scale: 1,
            duration: 260,
            ease: 'Back.easeOut',
          });
        } else {
          c.setAlpha(1).setScale(1);
        }
      })
      .catch(() => {
        // Ignore QR generation errors
      });
  }

  private addText(
    x: number,
    y: number,
    text: string,
    style?: Phaser.Types.GameObjects.Text.TextStyle
  ): Phaser.GameObjects.Text {
    return addHiDpiText(this, x, y, text, style ?? {}, STAGE_RENDER_SCALE);
  }

  private createParticleTextures() {
    if (!this.textures.exists('particle_star')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1);
      const pts: Phaser.Math.Vector2[] = [];
      const cx = 28;
      const cy = 28;
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 24 : 11;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        pts.push(new Phaser.Math.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
      }
      g.fillPoints(pts, true);
      g.generateTexture('particle_star', 56, 56);
      g.destroy();
    }

    if (!this.textures.exists('particle_circle')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 0.8);
      g.fillCircle(20, 20, 16);
      g.lineStyle(4, 0xffffff, 1);
      g.strokeCircle(20, 20, 16);
      g.generateTexture('particle_circle', 40, 40);
      g.destroy();
    }

    if (!this.textures.exists('particle_confetti')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(0, 0, 28, 20, 4);
      g.generateTexture('particle_confetti', 28, 20);
      g.destroy();
    }
  }

  private setupBackground() {
    this.bgImage = this.add.image(640, 360, 'bg_carnival').setDepth(0);
    this.fitCoverBackground(this.bgImage);

    // Subtle soft contrast overlay so foreground TV elements remain super crisp
    this.add
      .rectangle(640, 360, 1280, 720, 0x0f172a, 0.14)
      .setDepth(1);
  }

  private fitCoverBackground(img: Phaser.GameObjects.Image) {
    const scaleX = 1280 / img.width;
    const scaleY = 720 / img.height;
    img.setScale(Math.max(scaleX, scaleY));
  }

  private rebuildAmbientParticles(themeId: StageThemeId) {
    if (this.ambientEmitter) {
      this.ambientEmitter.destroy();
      this.ambientEmitter = undefined;
    }

    const meta = STAGE_THEMES[themeId];
    if (meta.particleStyle === 'bubbles') {
      this.ambientEmitter = this.add.particles(0, 0, 'particle_circle', {
        x: { min: 40, max: 1240 },
        y: 740,
        speedY: { min: -70, max: -35 },
        speedX: { min: -12, max: 12 },
        scale: { start: 0.23, end: 0.52 },
        alpha: { start: 0.55, end: 0 },
        lifespan: 7500,
        frequency: 260,
        tint: meta.particleColors,
      });
    } else if (meta.particleStyle === 'stars') {
      this.ambientEmitter = this.add.particles(0, 0, 'particle_star', {
        x: { min: 40, max: 1240 },
        y: { min: 30, max: 660 },
        speedY: { min: -12, max: 12 },
        scale: { start: 0.13, end: 0.38 },
        alpha: { start: 0.85, end: 0 },
        rotate: { min: 0, max: 180 },
        lifespan: 3400,
        frequency: 240,
        tint: meta.particleColors,
      });
    } else {
      this.ambientEmitter = this.add.particles(0, 0, 'particle_confetti', {
        x: { min: 30, max: 1250 },
        y: -20,
        speedY: { min: 28, max: 65 },
        speedX: { min: -20, max: 20 },
        scale: { start: 0.33, end: 0.23 },
        alpha: { start: 0.6, end: 0 },
        rotate: { min: 0, max: 360 },
        lifespan: 9000,
        frequency: 360,
        tint: meta.particleColors,
      });
    }
    this.ambientEmitter.setDepth(2);
  }

  private setupTopHeader() {
    this.headerBg = this.add.graphics().setDepth(10);
    this.headerText = this.addText(640, 31, 'Classroom Wheel Show', {
      fontFamily: PHASER_FONTS.display,
      fontSize: '22px',
      fontStyle: 'bold',
      color: '#FFFFFF',
    })
      .setOrigin(0.5)
      .setDepth(11);
  }

  private setupMascotHost() {
    const cx = 1192;
    const cy = 84;
    this.mascotContainer = this.add.container(cx, cy).setDepth(16);

    const shadow = this.add.circle(3, 5, 50, 0x0f172a, 0.35);
    const goldRing = this.add.circle(0, 0, 50, 0xfacc15, 1);
    const innerRing = this.add.circle(0, 0, 44, 0x0f172a, 1);

    const displaySize = 94;
    const texSize = 256;
    if (!this.textures.exists('mascot_owl_circle') && this.textures.exists('mascot_owl')) {
      const srcImg = this.textures
        .get('mascot_owl')
        .getSourceImage() as HTMLImageElement | HTMLCanvasElement | null;
      const canvasTex = this.textures.createCanvas('mascot_owl_circle', texSize, texSize);
      if (canvasTex && srcImg) {
        const ctx = canvasTex.getContext();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.save();
        ctx.beginPath();
        ctx.arc(texSize / 2, texSize / 2, (43 / displaySize) * texSize, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(srcImg, 0, 0, texSize, texSize);
        ctx.restore();
        canvasTex.refresh();
      }
    }

    const owlKey = this.textures.exists('mascot_owl_circle')
      ? 'mascot_owl_circle'
      : 'mascot_owl';
    const owl = this.add.image(0, 0, owlKey).setDisplaySize(displaySize, displaySize);

    this.mascotContainer.add([shadow, goldRing, innerRing, owl]);

    // Playful gentle breathing + friendly head sway so our owl mascot feels alive
    this.mascotContainer.setAngle(-3);
    this.mascotBobTween = this.tweens.add({
      targets: this.mascotContainer,
      scaleX: 1.045,
      scaleY: 1.045,
      angle: 3,
      duration: 1500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private setupWheelSpotlight() {
    // Rotating golden sunburst aura behind the hero wheel (depth 8, behind wheelRoot)
    this.wheelSpotlight = this.add.container(WHEEL_REST_X, WHEEL_REST_Y).setDepth(8);

    // Soft radial glow circles
    const glow = this.add.graphics();
    glow.fillStyle(0xfacc15, 0.1);
    glow.fillCircle(0, 0, 275);
    glow.fillStyle(0xfef08a, 0.14);
    glow.fillCircle(0, 0, 234);
    glow.fillStyle(0xfacc15, 0.2);
    glow.fillCircle(0, 0, 198);

    // 12 alternating translucent golden sunburst rays
    const rays = this.add.graphics();
    const rayCount = 12;
    const slot = (Math.PI * 2) / rayCount;
    for (let i = 0; i < rayCount; i++) {
      const a0 = i * slot;
      const a1 = a0 + slot * 0.55;
      rays.fillStyle(i % 2 === 0 ? 0xfacc15 : 0xfef08a, i % 2 === 0 ? 0.26 : 0.18);
      rays.beginPath();
      rays.moveTo(0, 0);
      rays.arc(0, 0, 275, a0, a1, false);
      rays.closePath();
      rays.fillPath();
    }

    this.wheelSpotlight.add([glow, rays]);
  }

  private setupWheelSkeleton() {
    this.wheelRoot = this.add.container(WHEEL_REST_X, WHEEL_REST_Y).setDepth(10);

    // Soft drop shadow behind wheel
    const shadow = this.add.circle(5, 8, 206, 0x0f172a, 0.36);

    // Outer wooden/golden TV rim (radius 200 -> spans y: 192..592, clear of board & podiums)
    const rim = this.add.graphics();
    rim.fillStyle(0x1e293b, 1);
    rim.fillCircle(0, 0, 200);
    rim.lineStyle(8, 0xfacc15, 1);
    rim.strokeCircle(0, 0, 195);

    this.wheelRoot.add([shadow, rim]);

    // 24 chasing marquee lightbulbs around rim
    this.wheelBulbs = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const bx = Math.cos(a) * 193;
      const by = Math.sin(a) * 193;
      const bulb = this.add.circle(bx, by, 5.5, 0xfef08a, 1);
      this.wheelBulbs.push(bulb);
      this.wheelRoot.add(bulb);
    }

    // Rotating slice group
    this.wheelRotor = this.add.container(0, 0);
    this.wheelRoot.add(this.wheelRotor);

    // Center interactive SPIN button hub (radius 46)
    this.hubButton = this.add.container(0, 0);
    const hubBg = this.add.graphics();
    hubBg.fillStyle(0x0f172a, 0.35);
    hubBg.fillCircle(3, 4, 48);
    hubBg.fillStyle(0xfacc15, 1);
    hubBg.fillCircle(0, 0, 46);
    hubBg.lineStyle(5, 0xffffff, 1);
    hubBg.strokeCircle(0, 0, 46);

    const hubText = this.addText(0, 0, 'SPIN!', {
      fontFamily: PHASER_FONTS.display,
      fontSize: '26px',
      fontStyle: 'bold',
      color: '#0F172A',
    }).setOrigin(0.5);

    const hitCircle = this.add
      .circle(0, 0, 48, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hitCircle.on('pointerdown', () => {
      if (this.isHostMenuOpen) return;
      if (this.stageViewMode !== 'WHEEL_ACTIVE' || this.isSpinning || this.state?.roundSolved) {
        return;
      }
      this.callbacks.onWheelHubClick();
    });

    this.hubButton.add([hubBg, hubText, hitCircle]);
    this.wheelRoot.add(this.hubButton);

    this.hubPulseTween = this.tweens.add({
      targets: this.hubButton,
      scale: 1.08,
      duration: 650,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.hubPulseTween.pause();

    // Golden clapper arrow mounted INSIDE wheelRoot so it swings off-stage with the wheel
    this.pointerContainer = this.add.container(0, -196);
    const pointerG = this.add.graphics();
    pointerG.fillStyle(0x0f172a, 0.35);
    pointerG.fillTriangle(-19, -6, 19, -6, 3, 44);
    pointerG.fillStyle(0xf59e0b, 1);
    pointerG.fillTriangle(-22, -13, 22, -13, 0, 40);
    pointerG.lineStyle(4, 0xffffff, 1);
    pointerG.strokeTriangle(-22, -13, 22, -13, 0, 40);
    pointerG.fillStyle(0x1e293b, 1);
    pointerG.fillCircle(0, -4, 7);
    this.pointerContainer.add(pointerG);
    this.wheelRoot.add(this.pointerContainer);

    // Cheerful in-canvas "LETTERS" cue pill at the giant wheel's lower-right (swings with it)
    this.lettersCueContainer = this.add.container(295, 145);
    const cueBg = this.add.graphics();
    cueBg.fillStyle(0x0f172a, 0.35);
    cueBg.fillRoundedRect(-69, -16, 144, 40, 20);
    cueBg.fillStyle(0xffffff, 1);
    cueBg.fillRoundedRect(-72, -20, 144, 40, 20);
    cueBg.lineStyle(3, 0xfacc15, 1);
    cueBg.strokeRoundedRect(-72, -20, 144, 40, 20);
    const cueText = this.addText(0, 0, 'LETTERS ⇥', {
      fontFamily: PHASER_FONTS.display,
      fontSize: '19px',
      fontStyle: 'bold',
      color: '#0F172A',
    }).setOrigin(0.5);
    this.lettersCueHit = this.add.rectangle(0, 0, 144, 40, 0xffffff, 0.001);
    this.lettersCueHit.on('pointerover', () => {
      if (!this.lettersCueContainer) return;
      this.tweens.add({
        targets: this.lettersCueContainer,
        scale: 1.06,
        duration: 120,
        ease: 'Back.easeOut',
      });
    });
    this.lettersCueHit.on('pointerout', () => {
      if (!this.lettersCueContainer) return;
      this.tweens.add({
        targets: this.lettersCueContainer,
        scale: 1,
        duration: 140,
        ease: 'Quad.easeOut',
      });
    });
    this.lettersCueHit.on('pointerdown', () => {
      if (this.isHostMenuOpen) return;
      if (this.stageViewMode !== 'WHEEL_ACTIVE' || this.isSpinning || this.state?.roundSolved) {
        return;
      }
      if (this.callbacks.onToggleStageViewClick) {
        this.callbacks.onToggleStageViewClick();
      } else {
        this.swingToLetters();
      }
    });
    this.lettersCueContainer.add([cueBg, cueText, this.lettersCueHit]);
    this.wheelRoot.add(this.lettersCueContainer);
  }

  private setupLetterBoardSkeleton() {
    // Starts off-stage and hidden so only the roulette wheel is on stage initially
    this.letterBoardContainer = this.add
      .container(BOARD_OFF_X, BOARD_OFF_Y)
      .setDepth(11)
      .setAngle(BOARD_OFF_ANGLE)
      .setScale(BOARD_OFF_SCALE)
      .setAlpha(0)
      .setVisible(false);
  }

  private rebuildWheelSlices(wedges: WheelWedgeConfig[]) {
    if (!this.wheelRotor) return;
    destroyChildrenSafely(teardownScope(this), this.wheelRotor);

    const radius = 184;
    const count = wedges.length;

    // B8: an empty wedge list means 360 / count is Infinity and every following
    // slice computation is NaN, so the rotor never stops and isSpinning latches.
    if (count === 0) {
      this.isSpinning = false;
      this.wheelVelocity = 0;
      if (this.pointerContainer) this.pointerContainer.angle = 0;
      return;
    }

    const sliceDeg = 360 / count;
    const sliceRad = Phaser.Math.DegToRad(sliceDeg);
    const g = this.add.graphics();

    for (let i = 0; i < count; i++) {
      const wedge = wedges[i];
      const startRad = Phaser.Math.DegToRad(i * sliceDeg - 90);
      const endRad = Phaser.Math.DegToRad((i + 1) * sliceDeg - 90);

      g.fillStyle(hexToNum(wedge.color), 1);
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, radius, startRad, endRad, false);
      g.closePath();
      g.fillPath();

      // Subtle glossy highlight arc along outer band for vibrant TV game-show depth
      g.fillStyle(0xffffff, 0.09);
      g.beginPath();
      g.arc(0, 0, radius - 4, startRad, endRad, false);
      g.arc(0, 0, radius - 22, endRad, startRad, true);
      g.closePath();
      g.fillPath();

      g.lineStyle(3, 0xffffff, 0.92);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(startRad) * radius, Math.sin(startRad) * radius);
      g.strokePath();
    }

    // Subtle inner studio ring separating hub from labels
    g.lineStyle(2, 0xffffff, 0.35);
    g.strokeCircle(0, 0, 58);

    // Outer peg dots
    for (let i = 0; i < count; i++) {
      const pegRad = Phaser.Math.DegToRad(i * sliceDeg - 90);
      const px = Math.cos(pegRad) * (radius - 6);
      const py = Math.sin(pegRad) * (radius - 6);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(px, py, 5);
      g.lineStyle(2, 0x0f172a, 0.9);
      g.strokeCircle(px, py, 5);
    }

    this.wheelRotor.add(g);

    // Crisp, luminance-checked, auto-fitted wedge labels (never unreadable on dark wedges!)
    const labelRadius = 118;
    const maxRadialW = 104;
    const maxArcH = Math.max(18, 2 * labelRadius * Math.sin(sliceRad / 2) * 0.72);

    for (let i = 0; i < count; i++) {
      const wedge = wedges[i];
      const midDeg = i * sliceDeg + sliceDeg / 2 - 90;
      const midRad = Phaser.Math.DegToRad(midDeg);
      const lx = Math.cos(midRad) * labelRadius;
      const ly = Math.sin(midRad) * labelRadius;

      const bgLum = hexLuminance(wedge.color);
      let finalTextColor = wedge.textColor || '#FFFFFF';
      let txtLum = hexLuminance(finalTextColor);
      if (Math.abs(bgLum - txtLum) < 85) {
        finalTextColor = bgLum > 145 ? '#0F172A' : '#FFFFFF';
        txtLum = hexLuminance(finalTextColor);
      }
      // Strictly pick opposing dark/light outline by text luminance so light labels
      // like #F8FAFC or #FDE047 ALWAYS receive a crisp dark outline (fixing OOPS! -50%).
      const isLightText = txtLum > 145;
      const strokeColor = isLightText ? '#0F172A' : '#FFFFFF';
      const strokeThickness = isLightText ? 5 : 3;

      const baseFontSize =
        wedge.label.length > 8 ? '17px' : wedge.label.length > 5 ? '20px' : '25px';
      const txt = this.addText(lx, ly, wedge.label, {
        fontFamily: PHASER_FONTS.display,
        fontSize: baseFontSize,
        fontStyle: 'bold',
        color: finalTextColor,
        stroke: strokeColor,
        strokeThickness,
      })
        .setOrigin(0.5)
        .setRotation(midRad);

      const fitScale = Math.min(
        1,
        txt.width > 0 ? maxRadialW / txt.width : 1,
        txt.height > 0 ? maxArcH / txt.height : 1
      );
      if (fitScale < 1) {
        txt.setScale(fitScale);
      }

      this.wheelRotor.add(txt);
    }

    this.wheelRotor.angle = this.wheelRotationDeg % 360;
  }

  private rebuildPuzzleBoard(state: StageStatePayload) {
    if (!this.boardContainer) return;
    destroyChildrenSafely(teardownScope(this), this.boardContainer, this.tileRevealTimers);
    this.tiles = [];

    const meta = STAGE_THEMES[state.theme];
    const bw = 1010;
    const bh = 240;
    const left = -bw / 2; // boardContainer pivot is the board's top-center (0, 0)

    // Outer Board Frame (local x: -505..505, y: 0..240)
    const frame = this.add.graphics();
    frame.fillStyle(0x0f172a, 0.35);
    frame.fillRoundedRect(left + 6, 8, bw, bh, 26);
    frame.fillStyle(meta.boardBgHex, 0.94);
    frame.fillRoundedRect(left, 0, bw, bh, 26);
    frame.lineStyle(7, meta.boardFrameHex, 1);
    frame.strokeRoundedRect(left, 0, bw, bh, 26);
    this.boardContainer.add(frame);

    // Category Plaque at top of board (local y: 8..42)
    const catW = Math.min(640, bw - 340);
    const catBg = this.add.graphics();
    catBg.fillStyle(meta.bannerBgHex, 1);
    catBg.fillRoundedRect(-catW / 2, 8, catW, 34, 14);
    catBg.lineStyle(3, 0xffffff, 0.9);
    catBg.strokeRoundedRect(-catW / 2, 8, catW, 34, 14);

    const catText = this.addText(0, 25, state.puzzle.category.toUpperCase(), {
      fontFamily: PHASER_FONTS.display,
      fontSize: '21px',
      fontStyle: 'bold',
      color: '#FFFFFF',
    }).setOrigin(0.5);

    this.boardContainer.add([catBg, catText]);

    // Build centered word-wrapped tile rows (tiles live in local y: 48..186)
    const lines = wrapPhraseForBoard(state.puzzle.phrase, ['HELLO']);
    const maxCols = Math.max(6, ...lines.map((l) => l.length));

    const availW = bw - 56;
    const availH = 138;
    const gap = 8;
    const tileW = Math.min(84, Math.floor((availW - gap * (maxCols - 1)) / maxCols));
    const tileH = Math.min(
      78,
      Math.floor((availH - gap * (lines.length - 1)) / lines.length),
      Math.round(tileW * 1.15)
    );
    const fontSize = Math.max(22, Math.min(44, Math.round(tileH * 0.6)));

    const totalGridH = lines.length * tileH + (lines.length - 1) * gap;
    const gridStartY = 48 + Math.floor((availH - totalGridH) / 2);
    const revealedSet = new Set(state.revealedLetters);

    lines.forEach((line, rowIdx) => {
      const rowWidth = line.length * tileW + (line.length - 1) * gap;
      const startX = -rowWidth / 2;
      const rowY = gridStartY + rowIdx * (tileH + gap) + tileH / 2;

      for (let col = 0; col < line.length; col++) {
        const ch = line[col];
        if (ch === ' ') continue;

        const isLetter = /^[A-Z]$/.test(ch);
        const isRevealed = !isLetter || revealedSet.has(ch);
        const tileX = startX + col * (tileW + gap) + tileW / 2;

        const container = this.add.container(tileX, rowY);
        const bg = this.add.graphics();
        this.drawTileFace(bg, tileW, tileH, isRevealed, meta.tileHiddenHex, meta.tileBorderHex);

        const starDot = this.add
          .image(0, 0, 'particle_star')
          .setScale(tileW < 46 ? 0.28 : 0.39)
          .setTint(0xfef08a)
          .setAlpha(isRevealed ? 0 : 0.45);

        const text = this.addText(0, 1, ch, {
          fontFamily: PHASER_FONTS.display,
          fontSize: `${fontSize}px`,
          fontStyle: 'bold',
          color: '#0F172A',
        })
          .setOrigin(0.5)
          .setAlpha(isRevealed ? 1 : 0);

        container.add([bg, starDot, text]);
        this.boardContainer!.add(container);

        // Joyful domino wave pop-in whenever a fresh puzzle board builds
        if (!isReducedMotionPreferred()) {
          container.setScale(0.25).setAlpha(0);
          this.tweens.add({
            targets: container,
            scale: 1,
            alpha: 1,
            duration: 300,
            delay: Math.min(420, rowIdx * 85 + col * 22),
            ease: 'Back.easeOut',
          });
        }

        this.tiles.push({
          char: ch,
          container,
          bg,
          text,
          starDot,
          revealed: isRevealed,
          localX: tileX,
          localY: rowY,
          w: tileW,
          h: tileH,
        });
      }
    });

    // Clue bar along the bottom of the puzzle plaque (local y: 192..232), hidden when no clue
    this.clueBgObj = this.add.graphics();
    this.clueBgObj.fillStyle(0xfefce8, 0.96);
    this.clueBgObj.fillRoundedRect(left + 26, 192, bw - 52, 40, 12);
    this.clueBgObj.lineStyle(3, 0xf59e0b, 1);
    this.clueBgObj.strokeRoundedRect(left + 26, 192, bw - 52, 40, 12);

    this.clueTextObj = this.addText(
      0,
      212,
      state.puzzle.clue ? `Clue: ${state.puzzle.clue}` : '',
      {
        fontFamily: PHASER_FONTS.sans,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#1E293B',
        wordWrap: { width: bw - 82 },
        align: 'center',
      }
    ).setOrigin(0.5);

    this.boardContainer.add([this.clueBgObj, this.clueTextObj]);

    // Tap the collapsed board during Roulette Time to swing open the Letter Board
    this.boardToggleHit = this.add.rectangle(0, bh / 2, bw, bh, 0xffffff, 0.001);
    this.boardToggleHit.setInteractive({ useHandCursor: true });
    this.boardToggleHit.on('pointerdown', () => {
      if (this.isHostMenuOpen) return;
      const st = this.state;
      if (
        this.focusMode === 'roulette' &&
        this.stageViewMode === 'WHEEL_ACTIVE' &&
        !this.isSpinning &&
        !st?.roundSolved &&
        (st?.canToggleStageView ?? true)
      ) {
        if (this.callbacks.onToggleStageViewClick) {
          this.callbacks.onToggleStageViewClick();
        } else {
          this.swingToLetters();
        }
      }
    });
    this.boardContainer.add(this.boardToggleHit);

    this.syncClueVisibility(state);
  }

  private rebuildLetterBoard(state: StageStatePayload) {
    if (!this.letterBoardContainer) return;
    destroyChildrenSafely(teardownScope(this), this.letterBoardContainer);
    this.letterTiles = [];
    this.letterWheelButtonHit = undefined;

    const meta = STAGE_THEMES[state.theme];
    const W = 960;
    const H = 244;
    const hw = W / 2;
    const hh = H / 2;

    // Themed cartoon game-show plaque
    const frame = this.add.graphics();
    frame.fillStyle(0x0f172a, 0.35);
    frame.fillRoundedRect(-hw + 6, -hh + 8, W, H, 26);
    frame.fillStyle(meta.boardBgHex, 0.97);
    frame.fillRoundedRect(-hw, -hh, W, H, 26);
    frame.lineStyle(6, meta.boardFrameHex, 1);
    frame.strokeRoundedRect(-hw, -hh, W, H, 26);
    this.letterBoardContainer.add(frame);

    // Top strip: title (left), vowel price badge (center), wheel button (right)
    const titleText = this.addText(-hw + 24, -100, 'PICK A LETTER!', {
      fontFamily: PHASER_FONTS.display,
      fontSize: '25px',
      fontStyle: 'bold',
      color: '#FFFFFF',
      stroke: '#0F172A',
      strokeThickness: 3,
    }).setOrigin(0, 0.5);
    this.letterBoardContainer.add(titleText);

    const freeVowels = state.freeVowels ?? false;
    const vowelCost = state.vowelCost ?? 150;
    const badgeLabel = freeVowels ? 'VOWELS FREE' : `VOWELS: ${vowelCost} PTS`;
    const badgeW = Math.max(198, badgeLabel.length * 11 + 44);
    const badgeBg = this.add.graphics();
    badgeBg.fillStyle(0x0f172a, 0.3);
    badgeBg.fillRoundedRect(-badgeW / 2 + 3, -114, badgeW, 36, 18);
    badgeBg.fillStyle(freeVowels ? 0x10b981 : 0xfacc15, 1);
    badgeBg.fillRoundedRect(-badgeW / 2, -118, badgeW, 36, 18);
    badgeBg.lineStyle(3, 0xffffff, 1);
    badgeBg.strokeRoundedRect(-badgeW / 2, -118, badgeW, 36, 18);
    const badgeText = this.addText(0, -100, badgeLabel, {
      fontFamily: PHASER_FONTS.display,
      fontSize: '17px',
      fontStyle: 'bold',
      color: freeVowels ? '#FFFFFF' : '#0F172A',
    }).setOrigin(0.5);
    this.letterBoardContainer.add([badgeBg, badgeText]);

    // Compact interactive "← WHEEL" button on the right of the top strip
    const btnW = 178;
    const btnH = 38;
    const btnCx = hw - 24 - btnW / 2;
    const wheelBtn = this.add.container(btnCx, -100);
    const btnBg = this.add.graphics();
    btnBg.fillStyle(0x0f172a, 0.35);
    btnBg.fillRoundedRect(-btnW / 2 + 3, -btnH / 2 + 4, btnW, btnH, 19);
    btnBg.fillStyle(0xffffff, 1);
    btnBg.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 19);
    btnBg.lineStyle(3, 0x38bdf8, 1);
    btnBg.strokeRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 19);
    const btnText = this.addText(0, 0, '← WHEEL ⇥', {
      fontFamily: PHASER_FONTS.display,
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#0F172A',
    }).setOrigin(0.5);
    const btnHit = this.add.rectangle(0, 0, btnW, btnH, 0xffffff, 0.001);
    btnHit.on('pointerover', () => {
      if (!this.isLetterBoardInteractive()) return;
      this.tweens.add({ targets: wheelBtn, scale: 1.06, duration: 120, ease: 'Back.easeOut' });
    });
    btnHit.on('pointerout', () => {
      this.tweens.add({ targets: wheelBtn, scale: 1, duration: 140, ease: 'Quad.easeOut' });
    });
    btnHit.on('pointerdown', () => {
      if (this.isHostMenuOpen) return;
      if (!this.isLetterBoardInteractive()) return;
      this.tweens.add({
        targets: wheelBtn,
        scale: 0.94,
        duration: 80,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
      if (this.callbacks.onToggleStageViewClick) {
        this.callbacks.onToggleStageViewClick();
      } else {
        this.swingToWheel();
      }
    });
    wheelBtn.add([btnBg, btnText, btnHit]);
    this.letterBoardContainer.add(wheelBtn);
    this.letterWheelButtonHit = btnHit;

    // 26 chunky A-Z tiles in 3 balanced centered rows (9 / 9 / 8)
    const rows = [ALPHABET.slice(0, 9), ALPHABET.slice(9, 18), ALPHABET.slice(18, 26)];
    const tileW = 84;
    const tileH = 52;
    const gapX = 10;
    const rowYs = [-40, 22, 84];

    const usedSet = new Set(state.usedLetters ?? state.revealedLetters);
    const revealedSet = new Set(state.revealedLetters);
    const canPickConsonant = state.canPickConsonant ?? true;
    const canPickVowel = state.canPickVowel ?? true;

    rows.forEach((row, rowIdx) => {
      const rowWidth = row.length * tileW + (row.length - 1) * gapX;
      const startX = -rowWidth / 2 + tileW / 2;
      const y = rowYs[rowIdx];

      row.forEach((letter, colIdx) => {
        const x = startX + colIdx * (tileW + gapX);
        const isVowel = VOWELS.has(letter);
        const isUsed = usedSet.has(letter);
        const isHit = revealedSet.has(letter);
        const locked = state.roundSolved || (isVowel ? !canPickVowel : !canPickConsonant);
        const clickable = !isUsed && !locked;

        const container = this.add.container(x, y);
        const bg = this.add.graphics();

        let textColor = '#0F172A';
        if (isUsed && isHit) {
          // Used & Hit: emerald-dimmed with a small check stamp
          this.drawLetterTileFace(bg, tileW, tileH, 0x065f46, 0x34d399);
          textColor = '#6EE7B7';
        } else if (isUsed) {
          // Used & Missed: dark slate-dimmed with a subtle slash
          this.drawLetterTileFace(bg, tileW, tileH, 0x1e293b, 0x475569);
          bg.lineStyle(3, 0x475569, 0.9);
          bg.beginPath();
          bg.moveTo(-tileW / 2 + 10, tileH / 2 - 10);
          bg.lineTo(tileW / 2 - 10, -tileH / 2 + 10);
          bg.strokePath();
          textColor = '#64748B';
        } else if (locked) {
          // Clean disabled state (muted slate face, non-clickable)
          this.drawLetterTileFace(bg, tileW, tileH, 0x334155, 0x475569);
          textColor = '#94A3B8';
        } else if (isVowel) {
          // Available vowel: sunny amber/gold
          this.drawLetterTileFace(bg, tileW, tileH, 0xfacc15, 0xffffff);
        } else {
          // Available consonant: crisp white/sky
          this.drawLetterTileFace(bg, tileW, tileH, 0xffffff, 0x38bdf8);
        }

        const text = this.addText(0, 1, letter, {
          fontFamily: PHASER_FONTS.display,
          fontSize: '27px',
          fontStyle: 'bold',
          color: textColor,
        }).setOrigin(0.5);

        container.add([bg, text]);

        if (isUsed && isHit) {
          const stamp = this.addText(tileW / 2 - 13, -tileH / 2 + 11, '✓', {
            fontFamily: PHASER_FONTS.display,
            fontSize: '15px',
            fontStyle: 'bold',
            color: '#34D399',
          }).setOrigin(0.5);
          container.add(stamp);
        }

        const entry: LetterTileEntry = { letter, container, bg, text, clickable };

        if (clickable) {
          const hitArea = this.add.rectangle(0, 0, tileW, tileH, 0xffffff, 0.001);
          hitArea.on('pointerover', () => {
            if (!this.isLetterTileClickable(entry)) return;
            this.tweens.killTweensOf(container);
            this.tweens.add({
              targets: container,
              scale: 1.09,
              duration: 110,
              ease: 'Back.easeOut',
            });
          });
          hitArea.on('pointerout', () => {
            this.tweens.killTweensOf(container);
            this.tweens.add({ targets: container, scale: 1, duration: 130, ease: 'Quad.easeOut' });
          });
          hitArea.on('pointerdown', () => {
            if (this.isHostMenuOpen) return;
            if (!this.isLetterTileClickable(entry)) return;
            this.tweens.killTweensOf(container);
            this.tweens.add({
              targets: container,
              scale: 0.92,
              duration: 80,
              yoyo: true,
              ease: 'Quad.easeOut',
            });
            this.callbacks.onLetterClick?.(letter);
          });
          container.add(hitArea);
          entry.hitArea = hitArea;
        }

        if (locked && !isUsed) {
          container.setAlpha(0.56);
        }

        this.letterBoardContainer!.add(container);
        this.letterTiles.push(entry);
      });
    });
  }

  private drawLetterTileFace(
    g: Phaser.GameObjects.Graphics,
    w: number,
    h: number,
    fillHex: number,
    borderHex: number
  ) {
    g.clear();
    // Subtle drop shadow
    g.fillStyle(0x0f172a, 0.3);
    g.fillRoundedRect(-w / 2 + 2, -h / 2 + 4, w, h, 12);
    // Cartoon face
    g.fillStyle(fillHex, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
    g.lineStyle(3, borderHex, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
    // Rounded bevel highlight
    g.lineStyle(2, 0xffffff, 0.35);
    g.strokeRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 8);
  }

  private drawTileFace(
    g: Phaser.GameObjects.Graphics,
    w: number,
    h: number,
    revealed: boolean,
    hiddenHex: number,
    borderHex: number
  ) {
    g.clear();
    // Drop shadow
    g.fillStyle(0x0f172a, 0.32);
    g.fillRoundedRect(-w / 2 + 2, -h / 2 + 4, w, h, 10);

    if (revealed) {
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
      g.lineStyle(4, 0xfacc15, 1);
      g.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);
    } else {
      g.fillStyle(hiddenHex, 1);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
      g.lineStyle(3, borderHex, 0.9);
      g.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);
    }
  }

  private syncRevealedTiles(revealedLetters: string[]) {
    if (!this.state) return;
    const revealedSet = new Set(revealedLetters);
    const meta = STAGE_THEMES[this.state.theme];
    let staggerIndex = 0;

    this.tiles.forEach((tile) => {
      if (!tile.revealed && revealedSet.has(tile.char)) {
        tile.revealed = true;
        const delay = staggerIndex * 110;
        staggerIndex++;

        const timer = this.time.delayedCall(delay, () => {
          // The board may have been rebuilt while this reveal was queued.
          if (!tile.container.scene || !tile.bg.scene) return;

          this.tweens.add({
            targets: tile.container,
            scaleX: 0.05,
            scaleY: 1.08,
            duration: 130,
            ease: 'Quad.easeIn',
            onComplete: () => {
              if (!tile.container.scene || !tile.bg.scene) return;

              this.drawTileFace(
                tile.bg,
                tile.w,
                tile.h,
                true,
                meta.tileHiddenHex,
                meta.tileBorderHex
              );
              tile.starDot.setAlpha(0);
              tile.text.setAlpha(1);
              // Burst stars right on top of the tile at any board scale/position
              const bc = this.boardContainer;
              const burstX = bc ? bc.x + tile.localX * bc.scaleX : tile.localX;
              const burstY = bc ? bc.y + tile.localY * bc.scaleY : tile.localY;
              this.burstStarsAt(burstX, burstY, 12);

              this.tweens.add({
                targets: tile.container,
                scaleX: 1,
                scaleY: 1,
                duration: 210,
                ease: 'Back.easeOut',
              });
            },
          });
        });
        this.tileRevealTimers.push(timer);
      }
    });
  }

  private syncClueVisibility(state: StageStatePayload) {
    // The clue only ever shows during Letter focus: toggling it in Roulette Time
    // updates state without popping the clue open until Letter Time.
    const visible = Boolean(state.showClue && state.puzzle.clue) && this.focusMode === 'letters';
    // During an in-flight focus fade, applyFocusLayout owns the clue bar
    if (this.clueBgObj && this.tweens.isTweening(this.clueBgObj)) return;
    this.clueBgObj?.setVisible(visible);
    this.clueTextObj?.setVisible(visible);
    this.clueBgObj?.setAlpha(visible ? 1 : 0);
    this.clueTextObj?.setAlpha(visible ? 1 : 0);
  }

  private applyFocusLayout(focus: 'roulette' | 'letters', immediate = false) {
    this.focusMode = focus;

    const board = this.boardContainer;
    const podiums = this.podiumsContainer;
    const spotlight = this.wheelSpotlight;
    const clueTargets: (Phaser.GameObjects.Graphics | Phaser.GameObjects.Text)[] = [];
    if (this.clueBgObj) clueTargets.push(this.clueBgObj);
    if (this.clueTextObj) clueTargets.push(this.clueTextObj);

    // Kill any running layout tweens so a new focus always starts clean
    const layoutTargets: (Phaser.GameObjects.Graphics | Phaser.GameObjects.Text | Phaser.GameObjects.Container)[] =
      [...clueTargets];
    if (board) layoutTargets.push(board);
    if (podiums) layoutTargets.push(podiums);
    if (spotlight) layoutTargets.push(spotlight);
    if (layoutTargets.length > 0) this.tweens.killTweensOf(layoutTargets);

    const duration = immediate ? 0 : isReducedMotionPreferred() ? 120 : 460;
    const wantsClue = Boolean(this.state?.showClue && this.state?.puzzle.clue);

    if (focus === 'roulette') {
      // Compact top strip (y: 54..174), hidden clue, compact bottom podiums, hero wheel aura on
      if (board) {
        if (duration === 0) {
          board.setPosition(640, 54).setScale(0.5);
        } else {
          this.tweens.add({
            targets: board,
            x: 640,
            y: 54,
            scaleX: 0.5,
            scaleY: 0.5,
            duration,
            ease: 'Quad.easeInOut',
          });
        }
      }
      if (clueTargets.length > 0) {
        if (duration === 0) {
          clueTargets.forEach((o) => o.setAlpha(0).setVisible(false));
        } else {
          this.tweens.add({
            targets: clueTargets,
            alpha: 0,
            duration,
            ease: 'Quad.easeInOut',
            onComplete: () => clueTargets.forEach((o) => o.setVisible(false)),
          });
        }
      }
      if (podiums) {
        if (duration === 0) {
          podiums.setPosition(640, 668).setScale(0.84);
        } else {
          this.tweens.add({
            targets: podiums,
            x: 640,
            y: 668,
            scaleX: 0.84,
            scaleY: 0.84,
            duration,
            ease: 'Quad.easeInOut',
          });
        }
      }
      if (spotlight) {
        spotlight.setVisible(true);
        if (duration === 0) {
          spotlight.setAlpha(1);
        } else {
          this.tweens.add({ targets: spotlight, alpha: 1, duration, ease: 'Quad.easeOut' });
        }
      }
    } else {
      // Full hero puzzle board, clue when enabled, full podiums, wheel aura off
      if (board) {
        if (duration === 0) {
          board.setPosition(640, 62).setScale(1);
        } else {
          this.tweens.add({
            targets: board,
            x: 640,
            y: 62,
            scaleX: 1,
            scaleY: 1,
            duration,
            ease: 'Quad.easeInOut',
          });
        }
      }
      if (clueTargets.length > 0) {
        if (wantsClue) {
          clueTargets.forEach((o) => o.setVisible(true));
          if (duration === 0) {
            clueTargets.forEach((o) => o.setAlpha(1));
          } else {
            this.tweens.add({
              targets: clueTargets,
              alpha: 1,
              duration,
              ease: 'Quad.easeOut',
            });
          }
        } else {
          clueTargets.forEach((o) => o.setAlpha(0).setVisible(false));
        }
      }
      if (podiums) {
        if (duration === 0) {
          podiums.setPosition(640, 652).setScale(1);
        } else {
          this.tweens.add({
            targets: podiums,
            x: 640,
            y: 652,
            scaleX: 1,
            scaleY: 1,
            duration,
            ease: 'Quad.easeInOut',
          });
        }
      }
      if (spotlight) {
        if (duration === 0) {
          spotlight.setAlpha(0).setVisible(false);
        } else {
          this.tweens.add({
            targets: spotlight,
            alpha: 0,
            duration,
            ease: 'Quad.easeIn',
            onComplete: () => spotlight.setVisible(false),
          });
        }
      }
    }
  }

  private rebuildTeamPodiums(state: StageStatePayload) {
    if (!this.podiumsContainer) return;

    // C8: podium cards only depend on the team roster, the scores, whose turn it is
    // and whether the round is solved, so an unchanged key skips the whole rebuild.
    const podiumKey = JSON.stringify([
      state.teams.map((team) => [team.name, team.color, team.score]),
      state.activeTeamIndex,
      state.roundSolved,
    ]);
    if (podiumKey === this.currentPodiumKey) return;
    this.currentPodiumKey = podiumKey;

    destroyChildrenSafely(teardownScope(this), this.podiumsContainer);

    const teams = state.teams;
    const count = Math.max(1, teams.length);
    const totalSpan = 1180;
    const gap = 22;
    const cardW = Math.min(290, Math.floor((totalSpan - gap * (count - 1)) / count));
    const cardH = 94;
    const rowWidth = count * cardW + (count - 1) * gap;

    teams.forEach((team, idx) => {
      const isActive = idx === state.activeTeamIndex && !state.roundSolved;
      // Local coordinates centered around the podiumsContainer pivot (0, 0)
      const localX = -rowWidth / 2 + idx * (cardW + gap) + cardW / 2;
      const card = this.add.container(localX, 0);

      const g = this.add.graphics();

      // Soft outer golden glow/halo behind the active card (never inverts team colors)
      if (isActive) {
        g.fillStyle(0xfacc15, 0.24);
        g.fillRoundedRect(-cardW / 2 - 10, -cardH / 2 - 10, cardW + 20, cardH + 20, 26);
      }

      // Shadow
      g.fillStyle(0x0f172a, 0.38);
      g.fillRoundedRect(-cardW / 2 + 4, -cardH / 2 + 6, cardW, cardH, 18);

      // Podium body — same dark studio navy for ALL teams (active AND inactive)
      g.fillStyle(0x0f172a, 0.92);
      g.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 18);

      // Colored top team header bar
      g.fillStyle(hexToNum(team.color), 1);
      g.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, 36, { tl: 18, tr: 18, bl: 0, br: 0 });

      // Border: thick glowing golden for the active team, subtle slate otherwise
      g.lineStyle(isActive ? 5 : 3, isActive ? 0xfacc15 : 0x475569, 1);
      g.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 18);

      const nameText = this.addText(0, -cardH / 2 + 18, team.name, {
        fontFamily: PHASER_FONTS.display,
        fontSize: '19px',
        fontStyle: 'bold',
        color: '#FFFFFF',
        stroke: '#0F172A',
        strokeThickness: 2,
      }).setOrigin(0.5);

      // Unified golden-yellow points text on every team
      const scoreText = this.addText(0, 16, `${team.score.toLocaleString('en-US')} PTS`, {
        fontFamily: PHASER_FONTS.mono,
        fontSize: '27px',
        fontStyle: 'bold',
        color: '#FACC15',
      }).setOrigin(0.5);

      card.add([g, nameText, scoreText]);

      if (isActive) {
        const badgeBg = this.add.graphics();
        badgeBg.fillStyle(0xfacc15, 1);
        badgeBg.fillRoundedRect(-64, -cardH / 2 - 22, 128, 22, 11);
        badgeBg.lineStyle(2, 0x0f172a, 1);
        badgeBg.strokeRoundedRect(-64, -cardH / 2 - 22, 128, 22, 11);

        const badgeTxt = this.addText(0, -cardH / 2 - 11, 'YOUR TURN!', {
          fontFamily: PHASER_FONTS.display,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#0F172A',
        }).setOrigin(0.5);

        card.add([badgeBg, badgeTxt]);
        card.setScale(1.05);
      }

      // Interactive podium card: hover lift + click to switch the active team
      const hitArea = this.add
        .rectangle(0, 0, cardW, cardH, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hitArea.on('pointerover', () => {
        if (this.isSpinning) return;
        this.tweens.killTweensOf(card);
        this.tweens.add({ targets: card, y: -6, duration: 120, ease: 'Quad.easeOut' });
      });
      hitArea.on('pointerout', () => {
        this.tweens.killTweensOf(card);
        this.tweens.add({ targets: card, y: 0, duration: 150, ease: 'Quad.easeOut' });
      });
      hitArea.on('pointerdown', () => {
        if (this.isHostMenuOpen) return;
        if (this.isSpinning) return;
        this.callbacks.onTeamPodiumClick?.(idx);
      });
      card.add(hitArea);

      this.podiumsContainer!.add(card);

      // Score pop floating delta animation at the podium's live world position
      const prevScore = this.lastScores[team.id];
      if (typeof prevScore === 'number' && team.score > prevScore) {
        const diff = team.score - prevScore;
        const pc = this.podiumsContainer!;
        const popX = pc.x + localX * pc.scaleX;
        const popY = pc.y - 52 * pc.scaleY;
        const floatTxt = this.addText(popX, popY, `+${diff}!`, {
          fontFamily: PHASER_FONTS.display,
          fontSize: '32px',
          fontStyle: 'bold',
          color: '#4ADE80',
          stroke: '#0F172A',
          strokeThickness: 6,
        })
          .setOrigin(0.5)
          .setScale(0.4)
          .setDepth(32);

        if (!isReducedMotionPreferred()) {
          this.burstStarsAt(popX, popY, 10);
        }

        this.tweens.add({
          targets: floatTxt,
          scale: 1.15,
          duration: 180,
          ease: 'Back.easeOut',
        });

        this.tweens.add({
          targets: floatTxt,
          y: popY - 78,
          alpha: 0,
          duration: 1200,
          ease: 'Quad.easeOut',
          onComplete: () => floatTxt.destroy(),
        });
      }
      this.lastScores[team.id] = team.score;
    });
  }

  private showVictoryOverlay(state: StageStatePayload) {
    if (!this.victoryContainer) return;
    this.victoryContainer.removeAll(true);

    const revealOnly = Boolean(state.roundRevealOnly);
    const hideMenu = Boolean(this.callbacks.hideHostMenuButton || state.hideHostMenuButton);

    const w = 780;
    const h = 260;
    const bg = this.add.graphics();
    bg.fillStyle(0x0f172a, 0.45);
    bg.fillRoundedRect(-w / 2 + 6, -h / 2 + 8, w, h, 28);
    bg.fillStyle(0x1e293b, 0.96);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 28);
    bg.lineStyle(7, revealOnly ? 0x38bdf8 : 0xfacc15, 1);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 28);

    const winnerLine = revealOnly
      ? 'ANSWER REVEALED!'
      : state.solvedByTeamName
        ? `HOORAY, ${state.solvedByTeamName.toUpperCase()}!`
        : 'PUZZLE SOLVED!';

    const title = this.addText(0, -92, winnerLine, {
      fontFamily: PHASER_FONTS.display,
      fontSize: '40px',
      fontStyle: 'bold',
      color: revealOnly ? '#FDE68A' : '#FACC15',
    }).setOrigin(0.5);

    const phrase = this.addText(0, -36, state.puzzle.phrase, {
      fontFamily: PHASER_FONTS.display,
      fontSize: '30px',
      fontStyle: 'bold',
      color: '#FFFFFF',
      wordWrap: { width: w - 80 },
      align: 'center',
    }).setOrigin(0.5);

    const subLine = hideMenu
      ? 'Waiting for host...'
      : revealOnly
        ? 'Great try, everyone! Ready for the next round?'
        : 'Awesome teamwork! Ready for the next round?';
    const sub = this.addText(0, 8, subLine, {
      fontFamily: PHASER_FONTS.sans,
      fontSize: '17px',
      fontStyle: 'bold',
      color: revealOnly ? '#BAE6FD' : '#86EFAC',
    }).setOrigin(0.5);

    // Interactive NEXT ROUND / PLAY AGAIN button (emerald + gold cartoon styling).
    // Hidden on projected TV / split-screen TV panes so the display stays clean.
    const showNextButton = !hideMenu;
    const isFinalRound = state.roundNumber >= state.totalRounds;
    const btnLabel = isFinalRound ? 'PLAY AGAIN ↻' : 'NEXT ROUND →';
    const btnW = 320;
    const btnH = 56;
    const btn = this.add.container(0, 80);
    const btnBg = this.add.graphics();
    btnBg.fillStyle(0x0f172a, 0.35);
    btnBg.fillRoundedRect(-btnW / 2 + 4, -btnH / 2 + 5, btnW, btnH, 28);
    btnBg.fillStyle(0x10b981, 1);
    btnBg.fillRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 28);
    btnBg.lineStyle(4, 0xfacc15, 1);
    btnBg.strokeRoundedRect(-btnW / 2, -btnH / 2, btnW, btnH, 28);
    const btnText = this.addText(0, 0, btnLabel, {
      fontFamily: PHASER_FONTS.display,
      fontSize: '24px',
      fontStyle: 'bold',
      color: '#FFFFFF',
      stroke: '#0F172A',
      strokeThickness: 3,
    }).setOrigin(0.5);
    const btnHit = this.add
      .rectangle(0, 0, btnW, btnH, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    btnHit.on('pointerover', () => {
      this.tweens.add({ targets: btn, scale: 1.06, duration: 120, ease: 'Back.easeOut' });
    });
    btnHit.on('pointerout', () => {
      this.tweens.add({ targets: btn, scale: 1, duration: 140, ease: 'Quad.easeOut' });
    });
    btnHit.on('pointerdown', () => {
      if (this.isHostMenuOpen) return;
      this.tweens.add({
        targets: btn,
        scale: 0.94,
        duration: 80,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
      this.callbacks.onNextRoundClick?.();
    });
    btn.add([btnBg, btnText, btnHit]);
    if (!showNextButton) {
      btn.setVisible(false);
      if (btnHit.input) btnHit.input.enabled = false;
    }

    this.victoryContainer.add([bg, title, phrase, sub, btn]);
    this.victoryContainer.setScale(0.4).setAlpha(0);

    this.tweens.add({
      targets: this.victoryContainer,
      scale: 1,
      alpha: 1,
      duration: 380,
      ease: 'Back.easeOut',
    });

    // No celebration blast when the answer was revealed without points.
    if (!revealOnly) {
      this.launchVictoryConfetti();
    }
  }

  private burstStarsAt(x: number, y: number, count: number) {
    const emitter = this.add.particles(x, y, 'particle_star', {
      speed: { min: 90, max: 260 },
      scale: { start: 0.48, end: 0 },
      rotate: { min: 0, max: 360 },
      lifespan: 680,
      tint: [0xfef08a, 0xfacc15, 0xffffff, 0x38bdf8, 0xf472b6],
      emitting: false,
    });
    emitter.setDepth(30);
    emitter.explode(count);
    this.time.delayedCall(800, () => emitter.destroy());
  }
}
