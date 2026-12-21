import Phaser from 'phaser';
import { MASCOT_OWL_URL, STAGE_THEMES } from '../data/presets';
import { PuzzleItem, StageThemeId, TeamConfig, WheelWedgeConfig } from '../types/gamePack';
import { soundEngine } from '../utils/sound';

export interface StageTeamState extends TeamConfig {
  score: number;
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
}

export interface SceneCallbacks {
  onSpinComplete: (wedge: WheelWedgeConfig) => void;
  onWheelHubClick: () => void;
  onReady?: () => void;
}

interface TileEntry {
  char: string;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  text: Phaser.GameObjects.Text;
  starDot: Phaser.GameObjects.Image;
  revealed: boolean;
  worldX: number;
  worldY: number;
  w: number;
  h: number;
}

function hexToNum(hex: string): number {
  const clean = hex.replace('#', '');
  const parsed = parseInt(clean, 16);
  return Number.isNaN(parsed) ? 0x3b82f6 : parsed;
}

function wrapPhraseForKidsBoard(phrase: string): string[] {
  const words = phrase.toUpperCase().trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['HELLO'];

  const totalChars = phrase.length;
  const maxCharsPerLine = totalChars <= 14 ? 10 : totalChars <= 26 ? 12 : 14;
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  return lines.slice(0, 4);
}

export class ClassroomWheelScene extends Phaser.Scene {
  private callbacks: SceneCallbacks;
  private state: StageStatePayload | null = null;
  private isSceneReady = false;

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
  private pointerContainer?: Phaser.GameObjects.Container;
  private hubButton?: Phaser.GameObjects.Container;
  private hubPulseTween?: Phaser.Tweens.Tween;

  // Wheel physics
  private wheelRotationDeg = 15;
  private wheelVelocity = 0;
  private isSpinning = false;
  private lastPegIndex = 0;
  private currentWedges: WheelWedgeConfig[] = [];

  // Puzzle board objects
  private boardContainer?: Phaser.GameObjects.Container;
  private tiles: TileEntry[] = [];
  private clueTextObj?: Phaser.GameObjects.Text;
  private clueBgObj?: Phaser.GameObjects.Graphics;
  private currentPuzzleKey = '';

  // Team podiums
  private podiumsContainer?: Phaser.GameObjects.Container;
  private lastScores: Record<string, number> = {};

  // Popups & celebration
  private bannerContainer?: Phaser.GameObjects.Container;
  private bannerHideTimer?: Phaser.Time.TimerEvent;
  private victoryContainer?: Phaser.GameObjects.Container;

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
    this.createParticleTextures();
    this.setupBackground();
    this.setupTopHeader();
    this.setupMascotHost();
    this.setupWheelSkeleton();

    this.boardContainer = this.add.container(0, 0).setDepth(10);
    this.podiumsContainer = this.add.container(0, 0).setDepth(12);
    this.bannerContainer = this.add.container(640, 290).setDepth(28).setAlpha(0);
    this.victoryContainer = this.add.container(640, 320).setDepth(35).setAlpha(0);

    // Chasing carnival/TV marquee bulbs timer
    this.time.addEvent({
      delay: 420,
      loop: true,
      callback: () => {
        this.bulbToggle = !this.bulbToggle;
        this.wheelBulbs.forEach((bulb, idx) => {
          const isLit = (idx % 2 === 0) === this.bulbToggle;
          bulb.setFillStyle(isLit ? 0xfef08a : 0xf59e0b, isLit ? 1 : 0.65);
          bulb.setScale(isLit ? 1.18 : 0.88);
        });
      },
    });

    this.isSceneReady = true;
    if (this.state) {
      this.applyState(this.state, true);
    }
    this.callbacks.onReady?.();
  }

  public update(_time: number, delta: number) {
    if (!this.isSpinning || !this.wheelRotor || this.currentWedges.length === 0) {
      if (this.pointerContainer && Math.abs(this.pointerContainer.angle) > 0.2) {
        this.pointerContainer.angle *= 0.82;
      }
      return;
    }

    const dt = Math.min(34, delta) / 16.667;
    this.wheelRotationDeg += this.wheelVelocity * dt;
    this.wheelVelocity *= Math.pow(0.986, dt);

    const sliceDeg = 360 / this.currentWedges.length;
    const normalized = ((-this.wheelRotationDeg % 360) + 360) % 360;
    const pegIndex = Math.floor(normalized / sliceDeg);

    if (pegIndex !== this.lastPegIndex) {
      this.lastPegIndex = pegIndex;
      soundEngine.playPegTick(Math.min(1, this.wheelVelocity / 20));
      if (this.pointerContainer) {
        this.pointerContainer.angle = -Math.min(30, 12 + this.wheelVelocity * 0.9);
      }
    } else if (this.pointerContainer) {
      this.pointerContainer.angle *= 0.78;
    }

    // Gentle nudge past peg boundaries when nearly stopped
    const offsetInSlice = normalized % sliceDeg;
    if (this.wheelVelocity < 0.22 && (offsetInSlice < 1.2 || offsetInSlice > sliceDeg - 1.2)) {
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

      this.burstStarsAt(268, 160, 18);
      this.callbacks.onSpinComplete(landed);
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

  public triggerSpin() {
    if (!this.isSceneReady || this.isSpinning || this.currentWedges.length === 0) return;
    this.isSpinning = true;
    this.wheelVelocity = 17 + Math.random() * 10;
    const sliceDeg = 360 / this.currentWedges.length;
    const normalized = ((-this.wheelRotationDeg % 360) + 360) % 360;
    this.lastPegIndex = Math.floor(normalized / sliceDeg);

    // Quick playful bounce on wheel hub
    if (this.hubButton) {
      this.tweens.add({
        targets: this.hubButton,
        scale: 0.88,
        duration: 90,
        yoyo: true,
        ease: 'Back.easeOut',
      });
    }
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

    const titleObj = this.add
      .text(0, subline ? -15 : 0, headline, {
        fontFamily: 'Fredoka, system-ui, sans-serif',
        fontSize: '36px',
        fontStyle: 'bold',
        color: textHex,
      })
      .setOrigin(0.5);

    this.bannerContainer.add([bg, titleObj]);

    if (subline) {
      const subObj = this.add
        .text(0, 22, subline, {
          fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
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
      y: big ? 68 : 82,
      scale: big ? 1.18 : 1.1,
      angle: big ? 10 : 6,
      duration: 180,
      yoyo: true,
      repeat: big ? 2 : 1,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (this.mascotContainer) {
          this.mascotContainer.setAngle(0).setScale(1);
        }
      },
    });
    this.burstStarsAt(1192, 92, big ? 22 : 10);
  }

  public sympathizeMascot() {
    if (!this.mascotContainer) return;
    this.tweens.add({
      targets: this.mascotContainer,
      angle: -10,
      duration: 140,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeInOut',
    });
  }

  public launchVictoryConfetti() {
    if (!this.isSceneReady) return;
    const colors = [0xef4444, 0xf59e0b, 0x10b981, 0x3b82f6, 0xec4899, 0xfef08a];

    const leftCannon = this.add.particles(90, 690, 'particle_confetti', {
      speed: { min: 420, max: 760 },
      angle: { min: -78, max: -28 },
      gravityY: 420,
      lifespan: 2400,
      scale: { start: 1.4, end: 0.6 },
      rotate: { min: 0, max: 360 },
      tint: colors,
      emitting: false,
    });
    leftCannon.setDepth(40);
    leftCannon.explode(65);

    const rightCannon = this.add.particles(1190, 690, 'particle_confetti', {
      speed: { min: 420, max: 760 },
      angle: { min: -152, max: -102 },
      gravityY: 420,
      lifespan: 2400,
      scale: { start: 1.4, end: 0.6 },
      rotate: { min: 0, max: 360 },
      tint: colors,
      emitting: false,
    });
    rightCannon.setDepth(40);
    rightCannon.explode(65);

    this.time.delayedCall(2800, () => {
      leftCannon.destroy();
      rightCannon.destroy();
    });

    this.celebrateMascot(true);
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

    // 2. Top header text
    if (this.headerText && this.headerBg) {
      this.headerText.setText(
        `${next.packTitle}   •   Round ${next.roundNumber} of ${next.totalRounds}`
      );
      this.headerBg.clear();
      this.headerBg.fillStyle(themeMeta.boardBgHex, 0.92);
      this.headerBg.fillRoundedRect(260, 12, 760, 44, 22);
      this.headerBg.lineStyle(3, themeMeta.boardFrameHex, 1);
      this.headerBg.strokeRoundedRect(260, 12, 760, 44, 22);
    }

    // 3. Wheel wedges
    const wedgesChanged =
      this.currentWedges.length !== next.wedges.length ||
      JSON.stringify(this.currentWedges) !== JSON.stringify(next.wedges);
    if (wedgesChanged) {
      this.currentWedges = next.wedges;
      this.rebuildWheelSlices(next.wedges);
    }

    // Hub pulse when ready to spin
    if (this.hubPulseTween) {
      if (next.canSpin && !this.isSpinning && !next.roundSolved) {
        if (!this.hubPulseTween.isPlaying()) this.hubPulseTween.resume();
      } else {
        this.hubPulseTween.pause();
        this.hubButton?.setScale(1);
      }
    }

    // 4. Puzzle Board
    const puzzleKey = `${next.roundNumber}-${next.puzzle.id}-${next.puzzle.phrase}-${next.puzzle.category}`;
    if (puzzleKey !== this.currentPuzzleKey || (prev && prev.theme !== next.theme)) {
      this.currentPuzzleKey = puzzleKey;
      this.rebuildPuzzleBoard(next);
    } else {
      this.syncRevealedTiles(next.revealedLetters);
      this.syncClueVisibility(next);
    }

    // 5. Team Podiums
    this.rebuildTeamPodiums(next);

    // 6. Victory banner state
    if (next.roundSolved) {
      if (!prev?.roundSolved) {
        this.showVictoryOverlay(next);
      }
    } else if (this.victoryContainer) {
      this.victoryContainer.setAlpha(0).removeAll(true);
    }
  }

  private createParticleTextures() {
    if (!this.textures.exists('particle_star')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1);
      const pts: Phaser.Math.Vector2[] = [];
      const cx = 14;
      const cy = 14;
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 12 : 5.5;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        pts.push(new Phaser.Math.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
      }
      g.fillPoints(pts, true);
      g.generateTexture('particle_star', 28, 28);
      g.destroy();
    }

    if (!this.textures.exists('particle_circle')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 0.8);
      g.fillCircle(10, 10, 8);
      g.lineStyle(2, 0xffffff, 1);
      g.strokeCircle(10, 10, 8);
      g.generateTexture('particle_circle', 20, 20);
      g.destroy();
    }

    if (!this.textures.exists('particle_confetti')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(0, 0, 14, 10, 2);
      g.generateTexture('particle_confetti', 14, 10);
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
        scale: { start: 0.45, end: 1.05 },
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
        scale: { start: 0.25, end: 0.75 },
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
        scale: { start: 0.65, end: 0.45 },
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
    this.headerText = this.add
      .text(640, 34, 'Classroom Wheel Show', {
        fontFamily: 'Fredoka, system-ui, sans-serif',
        fontSize: '23px',
        fontStyle: 'bold',
        color: '#FFFFFF',
      })
      .setOrigin(0.5)
      .setDepth(11);
  }

  private setupMascotHost() {
    const cx = 1192;
    const cy = 94;
    this.mascotContainer = this.add.container(cx, cy).setDepth(16);

    const shadow = this.add.circle(3, 5, 50, 0x0f172a, 0.35);
    const goldRing = this.add.circle(0, 0, 50, 0xfacc15, 1);
    const innerRing = this.add.circle(0, 0, 44, 0x0f172a, 1);

    const owl = this.add.image(0, 0, 'mascot_owl').setDisplaySize(94, 94);
    const maskShape = this.make.graphics({ x: 0, y: 0 }, false);
    maskShape.fillStyle(0xffffff);
    maskShape.fillCircle(cx, cy, 43);
    const mask = maskShape.createGeometryMask();
    owl.setMask(mask);

    this.mascotContainer.add([shadow, goldRing, innerRing, owl]);

    // Note: keep bobbing subtle on scale so circular mask stays aligned
    this.mascotBobTween = this.tweens.add({
      targets: this.mascotContainer,
      scaleX: 1.04,
      scaleY: 1.04,
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private setupWheelSkeleton() {
    const cx = 268;
    const cy = 362;
    this.wheelRoot = this.add.container(cx, cy).setDepth(10);

    // Soft drop shadow behind wheel
    const shadow = this.add.circle(6, 10, 212, 0x0f172a, 0.36);

    // Outer wooden/golden TV rim
    const rim = this.add.graphics();
    rim.fillStyle(0x1e293b, 1);
    rim.fillCircle(0, 0, 212);
    rim.lineStyle(8, 0xfacc15, 1);
    rim.strokeCircle(0, 0, 208);

    this.wheelRoot.add([shadow, rim]);

    // 24 marquee lightbulbs around rim
    this.wheelBulbs = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const bx = Math.cos(a) * 204;
      const by = Math.sin(a) * 204;
      const bulb = this.add.circle(bx, by, 5.5, 0xfef08a, 1);
      this.wheelBulbs.push(bulb);
      this.wheelRoot.add(bulb);
    }

    // Rotating slice group
    this.wheelRotor = this.add.container(0, 0);
    this.wheelRoot.add(this.wheelRotor);

    // Center interactive SPIN button hub
    this.hubButton = this.add.container(0, 0);
    const hubBg = this.add.graphics();
    hubBg.fillStyle(0x0f172a, 0.35);
    hubBg.fillCircle(2, 4, 48);
    hubBg.fillStyle(0xfacc15, 1);
    hubBg.fillCircle(0, 0, 46);
    hubBg.lineStyle(5, 0xffffff, 1);
    hubBg.strokeCircle(0, 0, 46);

    const hubText = this.add
      .text(0, 0, 'SPIN!', {
        fontFamily: 'Fredoka, system-ui, sans-serif',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#0F172A',
      })
      .setOrigin(0.5);

    const hitCircle = this.add
      .circle(0, 0, 48, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hitCircle.on('pointerdown', () => {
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

    // Top golden clapper arrow
    this.pointerContainer = this.add.container(cx, cy - 208).setDepth(18);
    const pointerG = this.add.graphics();
    pointerG.fillStyle(0x0f172a, 0.35);
    pointerG.fillTriangle(-18, -6, 18, -6, 2, 42);
    pointerG.fillStyle(0xf59e0b, 1);
    pointerG.fillTriangle(-20, -10, 20, -10, 0, 38);
    pointerG.lineStyle(4, 0xffffff, 1);
    pointerG.strokeTriangle(-20, -10, 20, -10, 0, 38);
    pointerG.fillStyle(0x1e293b, 1);
    pointerG.fillCircle(0, -4, 6);
    this.pointerContainer.add(pointerG);
  }

  private rebuildWheelSlices(wedges: WheelWedgeConfig[]) {
    if (!this.wheelRotor) return;
    this.wheelRotor.removeAll(true);

    const radius = 192;
    const count = wedges.length;
    const sliceDeg = 360 / count;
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

      g.lineStyle(3, 0xffffff, 0.9);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(startRad) * radius, Math.sin(startRad) * radius);
      g.strokePath();
    }

    // Outer peg dots
    for (let i = 0; i < count; i++) {
      const pegRad = Phaser.Math.DegToRad(i * sliceDeg - 90);
      const px = Math.cos(pegRad) * (radius - 4);
      const py = Math.sin(pegRad) * (radius - 4);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(px, py, 5);
      g.lineStyle(2, 0x0f172a, 0.9);
      g.strokeCircle(px, py, 5);
    }

    this.wheelRotor.add(g);

    // Big bold wedge labels
    for (let i = 0; i < count; i++) {
      const wedge = wedges[i];
      const midDeg = i * sliceDeg + sliceDeg / 2 - 90;
      const midRad = Phaser.Math.DegToRad(midDeg);
      const labelRadius = 124;
      const lx = Math.cos(midRad) * labelRadius;
      const ly = Math.sin(midRad) * labelRadius;

      const fontSize = wedge.label.length > 7 ? '15px' : wedge.label.length > 4 ? '19px' : '24px';
      const txt = this.add
        .text(lx, ly, wedge.label, {
          fontFamily: 'Fredoka, system-ui, sans-serif',
          fontSize,
          fontStyle: 'bold',
          color: wedge.textColor,
          stroke: wedge.textColor === '#FFFFFF' ? '#0F172A' : '#FFFFFF',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setRotation(midRad);

      this.wheelRotor.add(txt);
    }

    this.wheelRotor.angle = this.wheelRotationDeg % 360;
  }

  private rebuildPuzzleBoard(state: StageStatePayload) {
    if (!this.boardContainer) return;
    this.boardContainer.removeAll(true);
    this.tiles = [];

    const meta = STAGE_THEMES[state.theme];
    const bx = 515;
    const by = 82;
    const bw = 720;
    const bh = 468;

    // Outer Board Frame
    const frame = this.add.graphics();
    frame.fillStyle(0x0f172a, 0.35);
    frame.fillRoundedRect(bx + 6, by + 8, bw, bh, 26);
    frame.fillStyle(meta.boardBgHex, 0.94);
    frame.fillRoundedRect(bx, by, bw, bh, 26);
    frame.lineStyle(7, meta.boardFrameHex, 1);
    frame.strokeRoundedRect(bx, by, bw, bh, 26);
    this.boardContainer.add(frame);

    // Category Plaque at top of board
    const catBg = this.add.graphics();
    catBg.fillStyle(meta.bannerBgHex, 1);
    catBg.fillRoundedRect(bx + 150, by + 16, bw - 300, 44, 16);
    catBg.lineStyle(3, 0xffffff, 0.9);
    catBg.strokeRoundedRect(bx + 150, by + 16, bw - 300, 44, 16);

    const catText = this.add
      .text(bx + bw / 2, by + 38, state.puzzle.category.toUpperCase(), {
        fontFamily: 'Fredoka, system-ui, sans-serif',
        fontSize: '23px',
        fontStyle: 'bold',
        color: '#FFFFFF',
      })
      .setOrigin(0.5);

    this.boardContainer.add([catBg, catText]);

    // Build centered word-wrapped tile rows
    const lines = wrapPhraseForKidsBoard(state.puzzle.phrase);
    const maxCols = Math.max(6, ...lines.map((l) => l.length));

    const availW = bw - 56;
    const availH = 290;
    const gap = 8;
    const tileW = Math.min(68, Math.floor((availW - gap * (maxCols - 1)) / maxCols));
    const tileH = Math.min(
      84,
      Math.floor((availH - gap * (lines.length - 1)) / lines.length),
      Math.round(tileW * 1.24)
    );
    const fontSize = Math.max(24, Math.min(46, Math.round(tileH * 0.62)));

    const totalGridH = lines.length * tileH + (lines.length - 1) * gap;
    const gridStartY = by + 74 + Math.floor((availH - totalGridH) / 2);
    const revealedSet = new Set(state.revealedLetters);

    lines.forEach((line, rowIdx) => {
      const rowWidth = line.length * tileW + (line.length - 1) * gap;
      const startX = bx + (bw - rowWidth) / 2;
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
          .setScale(tileW < 46 ? 0.55 : 0.78)
          .setTint(0xfef08a)
          .setAlpha(isRevealed ? 0 : 0.45);

        const text = this.add
          .text(0, 1, ch, {
            fontFamily: 'Fredoka, system-ui, sans-serif',
            fontSize: `${fontSize}px`,
            fontStyle: 'bold',
            color: '#0F172A',
          })
          .setOrigin(0.5)
          .setAlpha(isRevealed ? 1 : 0);

        container.add([bg, starDot, text]);
        this.boardContainer!.add(container);

        this.tiles.push({
          char: ch,
          container,
          bg,
          text,
          starDot,
          revealed: isRevealed,
          worldX: tileX,
          worldY: rowY,
          w: tileW,
          h: tileH,
        });
      }
    });

    // Clue box along bottom of puzzle board
    this.clueBgObj = this.add.graphics();
    this.clueBgObj.fillStyle(0xfefce8, 0.96);
    this.clueBgObj.fillRoundedRect(bx + 26, by + bh - 72, bw - 52, 52, 14);
    this.clueBgObj.lineStyle(3, 0xf59e0b, 1);
    this.clueBgObj.strokeRoundedRect(bx + 26, by + bh - 72, bw - 52, 52, 14);

    this.clueTextObj = this.add
      .text(
        bx + bw / 2,
        by + bh - 46,
        state.puzzle.clue ? `Clue: ${state.puzzle.clue}` : 'Listen to your teacher for a clue!',
        {
          fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#1E293B',
          wordWrap: { width: bw - 82 },
          align: 'center',
        }
      )
      .setOrigin(0.5);

    this.boardContainer.add([this.clueBgObj, this.clueTextObj]);
    this.syncClueVisibility(state);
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

        this.time.delayedCall(delay, () => {
          this.tweens.add({
            targets: tile.container,
            scaleX: 0.05,
            scaleY: 1.08,
            duration: 130,
            ease: 'Quad.easeIn',
            onComplete: () => {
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
              this.burstStarsAt(tile.worldX, tile.worldY, 12);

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
      }
    });
  }

  private syncClueVisibility(state: StageStatePayload) {
    const visible = Boolean(state.showClue && state.puzzle.clue);
    this.clueBgObj?.setVisible(visible);
    this.clueTextObj?.setVisible(visible);
  }

  private rebuildTeamPodiums(state: StageStatePayload) {
    if (!this.podiumsContainer) return;
    this.podiumsContainer.removeAll(true);

    const teams = state.teams;
    const count = Math.max(1, teams.length);
    const totalSpan = 1180;
    const gap = 22;
    const cardW = Math.min(290, Math.floor((totalSpan - gap * (count - 1)) / count));
    const cardH = 98;
    const rowWidth = count * cardW + (count - 1) * gap;
    const startX = (1280 - rowWidth) / 2;
    const centerY = 648;

    teams.forEach((team, idx) => {
      const isActive = idx === state.activeTeamIndex && !state.roundSolved;
      const cx = startX + idx * (cardW + gap) + cardW / 2;
      const card = this.add.container(cx, centerY);

      const g = this.add.graphics();
      // Shadow
      g.fillStyle(0x0f172a, 0.38);
      g.fillRoundedRect(-cardW / 2 + 4, -cardH / 2 + 6, cardW, cardH, 18);

      // Podium body
      g.fillStyle(isActive ? 0xffffff : 0x0f172a, isActive ? 0.98 : 0.88);
      g.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 18);

      // Colored top team header bar
      g.fillStyle(hexToNum(team.color), 1);
      g.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, 38, { tl: 18, tr: 18, bl: 0, br: 0 });

      // Active glowing golden border
      g.lineStyle(isActive ? 5 : 3, isActive ? 0xfacc15 : 0x475569, 1);
      g.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 18);

      const nameText = this.add
        .text(0, -cardH / 2 + 19, team.name, {
          fontFamily: 'Fredoka, system-ui, sans-serif',
          fontSize: '20px',
          fontStyle: 'bold',
          color: '#FFFFFF',
          stroke: '#0F172A',
          strokeThickness: 2,
        })
        .setOrigin(0.5);

      const scoreText = this.add
        .text(0, 18, `${team.score.toLocaleString('en-US')} PTS`, {
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: '28px',
          fontStyle: 'bold',
          color: isActive ? '#0F172A' : '#FACC15',
        })
        .setOrigin(0.5);

      card.add([g, nameText, scoreText]);

      if (isActive) {
        const badgeBg = this.add.graphics();
        badgeBg.fillStyle(0xfacc15, 1);
        badgeBg.fillRoundedRect(-64, -cardH / 2 - 26, 128, 24, 12);
        badgeBg.lineStyle(2, 0x0f172a, 1);
        badgeBg.strokeRoundedRect(-64, -cardH / 2 - 26, 128, 24, 12);

        const badgeTxt = this.add
          .text(0, -cardH / 2 - 14, 'YOUR TURN!', {
            fontFamily: 'Fredoka, system-ui, sans-serif',
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#0F172A',
          })
          .setOrigin(0.5);

        card.add([badgeBg, badgeTxt]);
        card.setScale(1.04);
      }

      this.podiumsContainer!.add(card);

      // Score pop floating delta animation
      const prevScore = this.lastScores[team.id];
      if (typeof prevScore === 'number' && team.score > prevScore) {
        const diff = team.score - prevScore;
        const floatTxt = this.add
          .text(cx, centerY - 56, `+${diff}!`, {
            fontFamily: 'Fredoka, system-ui, sans-serif',
            fontSize: '30px',
            fontStyle: 'bold',
            color: '#4ADE80',
            stroke: '#0F172A',
            strokeThickness: 5,
          })
          .setOrigin(0.5)
          .setDepth(32);

        this.tweens.add({
          targets: floatTxt,
          y: centerY - 125,
          alpha: 0,
          duration: 1150,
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

    const w = 780;
    const h = 190;
    const bg = this.add.graphics();
    bg.fillStyle(0x0f172a, 0.45);
    bg.fillRoundedRect(-w / 2 + 6, -h / 2 + 8, w, h, 28);
    bg.fillStyle(0x1e293b, 0.96);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 28);
    bg.lineStyle(7, 0xfacc15, 1);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 28);

    const winnerLine = state.solvedByTeamName
      ? `HOORAY, ${state.solvedByTeamName.toUpperCase()}!`
      : 'PUZZLE SOLVED!';

    const title = this.add
      .text(0, -44, winnerLine, {
        fontFamily: 'Fredoka, system-ui, sans-serif',
        fontSize: '42px',
        fontStyle: 'bold',
        color: '#FACC15',
      })
      .setOrigin(0.5);

    const phrase = this.add
      .text(0, 18, state.puzzle.phrase, {
        fontFamily: 'Fredoka, system-ui, sans-serif',
        fontSize: '32px',
        fontStyle: 'bold',
        color: '#FFFFFF',
      })
      .setOrigin(0.5);

    const sub = this.add
      .text(0, 62, 'Awesome teamwork! Ready for the next round?', {
        fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#86EFAC',
      })
      .setOrigin(0.5);

    this.victoryContainer.add([bg, title, phrase, sub]);
    this.victoryContainer.setScale(0.4).setAlpha(0);

    this.tweens.add({
      targets: this.victoryContainer,
      scale: 1,
      alpha: 1,
      duration: 380,
      ease: 'Back.easeOut',
    });

    this.launchVictoryConfetti();
  }

  private burstStarsAt(x: number, y: number, count: number) {
    const emitter = this.add.particles(x, y, 'particle_star', {
      speed: { min: 90, max: 260 },
      scale: { start: 0.95, end: 0 },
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
