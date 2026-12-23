import Phaser from 'phaser';
import { ALPHABET, STAGE_THEMES, VOWELS } from '../data/presets';
import type { PuzzleItem, StageThemeId, WheelWedgeConfig } from '../types/gamePack';
import { STAGE_RENDER_SCALE } from './ClassroomWheelScene';
import type { HostMenuLoadNotice, HostMenuTeamItem } from './HostMenuOverlay';
import {
  addHiDpiText,
  destroyChildrenSafely,
  fitTextToBox,
  hexToNum,
  isEditableEventTarget,
  isReducedMotionPreferred,
  lighten,
  PHASER_FONTS,
  stopPhaserEventPropagation,
  type PhaserInputEventHandler as InputEventHandler,
  type PhaserOverOutEventHandler as OverOutEventHandler,
} from './uiKit';

export interface HostConsoleState {
  packTitle: string;
  roundIndex: number;
  totalRounds: number;
  currentPuzzle?: PuzzleItem;
  revealedLetters: string[];
  usedLetters: string[];
  activeWedge: WheelWedgeConfig | null;
  teacherPrompt: string;
  liveTheme: StageThemeId;
  showClue: boolean;
  roundSolved: boolean;
  roundRevealOnly: boolean;
  isSpinning: boolean;
  isInputLocked: boolean;
  canSpin: boolean;
  canPickConsonant: boolean;
  canPickVowel: boolean;
  canToggleStageView: boolean;
  freeVowels: boolean;
  vowelCost: number;
  remainingHintCount: number;
  isLettersView: boolean;
  teams: HostMenuTeamItem[];
  activeTeamIndex: number;
  requireSpin: boolean;
  soundEnabled: boolean;
  tvConnected: boolean;
  isSplitScreen: boolean;
  isDraggingJson: boolean;
  loadNotice: HostMenuLoadNotice | null;
}

export interface HostConsoleCallbacks {
  onTriggerSpin: () => void;
  onPickLetter: (letter: string) => void;
  onAwardSolve: () => void;
  onIncorrectGuess: () => void;
  onRevealHintLetter: () => void;
  onRevealAnswer: () => void;
  onToggleClue: () => void;
  onToggleStageView: () => void;
  onPreviousRound: () => void;
  onNextRound: () => void;
  onSelectTheme: (theme: StageThemeId) => void;
  onSelectTeam: (teamIndex: number) => void;
  onAdjustTeamScore: (teamIndex: number, delta: number) => void;
  onResetScores: () => void;
  onToggleRequireSpin: () => void;
  onToggleFreeVowels?: () => void;
  onToggleSound: () => void;
  onToggleSplitScreen: () => void;
  onOpenTvTab: () => void;
  onCopyTvUrl: () => void;
  onOpenJsonPicker: () => void;
  onBackToCreate: () => void;
  onReady?: () => void;
}

type TextStyle = Phaser.Types.GameObjects.Text.TextStyle;

interface ButtonOptions {
  onClick: () => void;
  disabled?: boolean;
  fill?: number;
  border?: number;
  textColor?: string;
  fontSize?: number;
  fontFamily?: string;
  radius?: number;
  swatchColor?: string;
  labelOffsetX?: number;
  active?: boolean;
}

interface PillOptions {
  fill: number;
  border: number;
  textColor: string;
  fontSize?: number;
  height?: number;
  maxWidth?: number;
  align?: 'center' | 'left' | 'right';
  onClick?: () => void;
}

type LetterTileStatus = 'hit' | 'miss' | 'vowel' | 'consonant' | 'disabled';

const FONT_DISPLAY = PHASER_FONTS.display;
const FONT_BODY = PHASER_FONTS.sans;
const FONT_MONO = PHASER_FONTS.mono;
const GOLD = '#FACC15';
const THEME_IDS = Object.keys(STAGE_THEMES) as StageThemeId[];
const THEME_SHORT_LABEL: Record<StageThemeId, string> = {
  carnival: 'Carnival',
  jungle: 'Jungle',
  ocean: 'Ocean',
  space: 'Space',
};

/**
 * uiKit types its teardown scene structurally so the module stays Phaser-free, while
 * Phaser's TweenManager narrows `killTweensOf` to `object | any[]`. This adapts the
 * real scene to that structural parameter without loosening the helper itself.
 */
function teardownScope(scene: Phaser.Scene) {
  return scene as unknown as Parameters<typeof destroyChildrenSafely>[0];
}

function noticeKey(notice: HostMenuLoadNotice | null): string {
  return notice ? `${notice.type}:${notice.text}` : '';
}

function initialConsoleState(): HostConsoleState {
  return {
    packTitle: '',
    roundIndex: 0,
    totalRounds: 0,
    currentPuzzle: undefined,
    revealedLetters: [],
    usedLetters: [],
    activeWedge: null,
    teacherPrompt: '',
    liveTheme: 'carnival',
    showClue: false,
    roundSolved: false,
    roundRevealOnly: false,
    isSpinning: false,
    isInputLocked: false,
    canSpin: false,
    canPickConsonant: false,
    canPickVowel: false,
    canToggleStageView: false,
    freeVowels: true,
    vowelCost: 0,
    remainingHintCount: 0,
    isLettersView: false,
    teams: [],
    activeTeamIndex: 0,
    requireSpin: true,
    soundEnabled: true,
    tvConnected: false,
    isSplitScreen: false,
    isDraggingJson: false,
    loadNotice: null,
  };
}

/**
 * Pure Phaser Teacher Laptop Console.
 *
 * Wide mode (compact = false): 1280x720 logical, rendered onto a 2560x1440
 * HiDPI backing canvas via STAGE_RENDER_SCALE. Used for the full-screen
 * `?view=host` teacher console.
 *
 * Compact mode (compact = true): 620x820 logical, rendered onto a 1240x1640
 * backing canvas. Used for the left pane of Same-Tab Split-Screen Mode.
 */
export class HostConsoleScene extends Phaser.Scene {
  private readonly callbacks: HostConsoleCallbacks;
  private readonly compact: boolean;
  private readonly logicalW: number;
  private readonly logicalH: number;
  private state: HostConsoleState = initialConsoleState();
  private root?: Phaser.GameObjects.Container;
  private dragContainer?: Phaser.GameObjects.Container;
  private toastContainer?: Phaser.GameObjects.Container;
  private created = false;
  private destroyed = false;
  private dragMounted = false;
  private dragTransition = 0;
  private toastMounted = false;
  private toastTransition = 0;
  private toastKey = '';
  private toastDismissedKey = '';
  private toastTimer?: Phaser.Time.TimerEvent;
  private currentRenderKey = '';

  constructor(callbacks: HostConsoleCallbacks, compact = false) {
    super({ key: 'HostConsoleScene' });
    this.callbacks = callbacks;
    this.compact = compact;
    this.logicalW = compact ? 620 : 1280;
    this.logicalH = compact ? 820 : 720;
  }

  public create() {
    // Render logical coordinates onto the 2x HiDPI backing framebuffer.
    this.cameras.main.setZoom(STAGE_RENDER_SCALE);
    this.cameras.main.centerOn(this.logicalW / 2, this.logicalH / 2);

    this.root = this.add.container(0, 0).setDepth(10);
    this.dragContainer = this.add
      .container(this.logicalW / 2, this.logicalH / 2)
      .setDepth(75)
      .setVisible(false);
    this.toastContainer = this.add
      .container(this.logicalW / 2, this.logicalH - 44)
      .setDepth(78)
      .setVisible(false);

    this.setupKeyboard();
    this.rebuild();
    this.renderDragOverlay();
    this.renderToast();
    this.created = true;

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    this.callbacks.onReady?.();
  }

  public syncState(next: HostConsoleState) {
    if (this.destroyed) return;
    const previous = this.state;
    this.state = {
      ...next,
      revealedLetters: [...next.revealedLetters],
      usedLetters: [...next.usedLetters],
      teams: next.teams.map((team) => ({ ...team })),
    };
    if (!this.created) return;

    // C8: the console tree is a pure function of this key, so an unchanged state
    // (a heartbeat, a re-render from React) must not tear down and rebuild it.
    if (this.computeRenderKey() !== this.currentRenderKey) {
      this.rebuild();
    }
    if (previous.isDraggingJson !== next.isDraggingJson) {
      this.renderDragOverlay();
    }
    if (noticeKey(previous.loadNotice) !== noticeKey(next.loadNotice)) {
      this.toastDismissedKey = '';
      this.renderToast();
    }
  }

  public setDraggingJson(dragging: boolean) {
    if (this.destroyed || this.state.isDraggingJson === dragging) return;
    this.state = { ...this.state, isDraggingJson: dragging };
    this.renderDragOverlay();
  }

  public showToast(notice: HostMenuLoadNotice | null) {
    if (this.destroyed) return;
    this.toastDismissedKey = '';
    this.state = { ...this.state, loadNotice: notice };
    this.renderToast();
  }

  private destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.dragTransition += 1;
    this.toastTransition += 1;
    if (this.toastTimer) {
      this.toastTimer.remove(false);
      this.toastTimer = undefined;
    }
    this.root = undefined;
    this.dragContainer = undefined;
    this.toastContainer = undefined;
  }

  /** Every field that changes the rebuilt console tree; drag and toast render alone. */
  private computeRenderKey(): string {
    const s = this.state;
    return JSON.stringify([
      s.packTitle,
      s.roundIndex,
      s.totalRounds,
      s.currentPuzzle?.id ?? '',
      s.currentPuzzle?.phrase ?? '',
      s.currentPuzzle?.category ?? '',
      s.currentPuzzle?.clue ?? '',
      s.revealedLetters,
      s.usedLetters,
      s.activeWedge?.id ?? '',
      s.activeWedge?.label ?? '',
      s.activeWedge?.value ?? 0,
      s.teacherPrompt,
      s.liveTheme,
      s.showClue,
      s.roundSolved,
      s.roundRevealOnly,
      s.isSpinning,
      s.isInputLocked,
      s.canSpin,
      s.canPickConsonant,
      s.canPickVowel,
      s.canToggleStageView,
      s.freeVowels,
      s.vowelCost,
      s.remainingHintCount,
      s.isLettersView,
      s.teams.map((team) => [team.id, team.name, team.color, team.score]),
      s.activeTeamIndex,
      s.requireSpin,
      s.soundEnabled,
      s.tvConnected,
      s.isSplitScreen,
    ]);
  }

  private setupKeyboard() {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on('keydown-SPACE', (event: KeyboardEvent) => {
      // B10: a focused input, button, link or contenteditable owns the keyboard.
      if (isEditableEventTarget(event?.target)) return;
      event?.preventDefault?.();
      const s = this.state;
      if (s.canSpin && !s.isSpinning && !s.roundSolved && !s.isInputLocked) {
        this.callbacks.onTriggerSpin();
      }
    });
    keyboard.on('keydown', (event: KeyboardEvent) => {
      // B10: never turn typing in a text field into a letter pick.
      if (isEditableEventTarget(event?.target)) return;
      if (event?.repeat) return;
      const key = (event?.key ?? '').toUpperCase();
      if (!/^[A-Z]$/.test(key)) return;
      const s = this.state;
      if (s.roundSolved || s.isInputLocked) return;
      if (s.revealedLetters.some((l) => l.toUpperCase() === key)) return;
      if (s.usedLetters.some((l) => l.toUpperCase() === key)) return;
      const isVowel = VOWELS.has(key);
      if (isVowel ? !s.canPickVowel : !s.canPickConsonant) return;
      this.callbacks.onPickLetter(key);
    });
  }

  // ------------------------------------------------------------------
  // Root rebuild
  // ------------------------------------------------------------------

  private rebuild() {
    const root = this.root;
    if (!root) return;
    this.currentRenderKey = this.computeRenderKey();
    destroyChildrenSafely(teardownScope(this), root);

    const bg = this.add
      .rectangle(0, 0, this.logicalW, this.logicalH, 0x0b1222, 1)
      .setOrigin(0, 0);
    root.add(bg);
    const accent = this.add.rectangle(0, 0, this.logicalW, 5, 0x1e293b, 1).setOrigin(0, 0);
    root.add(accent);
    const hairline = this.add.rectangle(0, 5, this.logicalW, 1, 0xfacc15, 0.3).setOrigin(0, 0);
    root.add(hairline);

    if (this.compact) {
      this.buildCompact(root);
    } else {
      this.buildWide(root);
    }
  }

  // ------------------------------------------------------------------
  // Wide layout (1280x720 logical)
  // ------------------------------------------------------------------

  private buildWide(root: Phaser.GameObjects.Container) {
    const s = this.state;

    // Top status strip (y: 8..60)
    this.addCard(root, 16, 8, 1248, 52, 0x0f172a, 0x1e293b, 14);
    this.addTextTo(root, 32, 27, 'TEACHER CONSOLE', {
      fontFamily: FONT_DISPLAY,
      fontSize: '20px',
      fontStyle: 'bold',
      color: '#FFFFFF',
    });
    const subtitle = this.addTextTo(
      root,
      32,
      47,
      `${s.packTitle} • Round ${s.roundIndex + 1} / ${s.totalRounds}`,
      {
        fontFamily: FONT_BODY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#94A3B8',
      }
    );
    fitTextToBox(subtitle, 430, 16);

    const tv = this.tvPillInfo(false);
    this.addPill(root, 640, 34, tv.label, {
      fill: tv.fill,
      border: tv.border,
      textColor: tv.textColor,
      height: 30,
      fontSize: 12,
      maxWidth: 260,
      onClick: tv.clickable ? () => this.callbacks.onOpenTvTab() : undefined,
    });

    this.addButton(root, 867, 34, 150, 34, s.isSplitScreen ? 'Exit Split' : 'Split-Screen', {
      onClick: () => this.callbacks.onToggleSplitScreen(),
      fill: s.isSplitScreen ? 0x4f46e5 : 0x334155,
      border: s.isSplitScreen ? 0xa5b4fc : 0x64748b,
      fontSize: 12,
      active: s.isSplitScreen,
    });
    this.addButton(root, 1020, 34, 140, 34, 'Copy TV Link', {
      onClick: () => this.callbacks.onCopyTvUrl(),
      fill: 0x334155,
      border: 0x64748b,
      fontSize: 12,
    });
    this.addButton(root, 1173, 34, 150, 34, 'Open TV Tab ↗', {
      onClick: () => this.callbacks.onOpenTvTab(),
      fill: 0x0369a1,
      border: 0x38bdf8,
      textColor: '#E0F2FE',
      fontSize: 12,
    });

    // Left column (x: 16..760)
    this.buildSecretCard(root, 16, 72, 744, 154, false);
    this.buildWideActionDeck(root);
    this.buildLetterPad(root, 16, 360, 744, 344, false);

    // Right column (x: 778..1264)
    this.buildTeamsPanel(root, 778, 72, 486, 268, false);
    this.buildWideRoundNav(root);
    this.buildWideThemes(root);
    this.buildWideSettings(root);
  }

  private buildWideActionDeck(root: Phaser.GameObjects.Container) {
    const s = this.state;
    this.addCard(root, 16, 238, 744, 118, 0x0f172a, 0x334155, 14);
    this.addTextTo(root, 32, 250, 'PRIMARY STAGE ACTIONS', {
      fontFamily: FONT_BODY,
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#CBD5E1',
    });

    // Row 1 (top 262, height 48 -> center 286)
    this.addButton(root, 152, 286, 272, 48, s.isSpinning ? 'SPINNING...' : 'SPIN WHEEL!', {
      onClick: () => this.callbacks.onTriggerSpin(),
      disabled: !s.canSpin || s.isSpinning || s.roundSolved,
      fill: 0xfacc15,
      border: 0xfde68a,
      textColor: '#0F172A',
      fontSize: 22,
      fontFamily: FONT_DISPLAY,
      radius: 14,
    });
    this.addButton(root, 411, 286, 226, 48, '✓ Correctly Guessed (+500)', {
      onClick: () => this.callbacks.onAwardSolve(),
      disabled: s.roundSolved,
      fill: 0x10b981,
      border: 0x6ee7b7,
      textColor: '#062F25',
      fontSize: 13,
      radius: 12,
    });
    this.addButton(root, 647, 286, 226, 48, '✕ Incorrect Guess (-200)', {
      onClick: () => this.callbacks.onIncorrectGuess(),
      disabled: s.roundSolved || s.isSpinning || s.isInputLocked,
      fill: 0xe11d48,
      border: 0xfb7185,
      textColor: '#FFF1F2',
      fontSize: 13,
      radius: 12,
    });

    // Row 2 (top 316, height 38 -> center 335); 4 * 180 + 3 * 8 = 744 exact fit
    const row2Y = 335;
    this.addButton(root, 106, row2Y, 180, 38, `Hint Letter (${s.remainingHintCount})`, {
      onClick: () => this.callbacks.onRevealHintLetter(),
      disabled: s.roundSolved || s.remainingHintCount === 0,
      fill: 0x0369a1,
      border: 0x38bdf8,
      textColor: '#E0F2FE',
      fontSize: 12,
      radius: 10,
    });
    this.addButton(root, 294, row2Y, 180, 38, 'Reveal Answer (No Pts)', {
      onClick: () => this.callbacks.onRevealAnswer(),
      disabled: s.roundSolved,
      fill: 0x92400e,
      border: 0xfbbf24,
      textColor: '#FDE68A',
      fontSize: 12,
      radius: 10,
    });
    this.addButton(root, 482, row2Y, 180, 38, s.showClue ? 'Hide Clue' : 'Show Clue', {
      onClick: () => this.callbacks.onToggleClue(),
      disabled: s.roundSolved,
      fill: 0x334155,
      border: 0x64748b,
      fontSize: 12,
      radius: 10,
    });
    this.addButton(
      root,
      670,
      row2Y,
      180,
      38,
      s.isLettersView ? 'Swing to Wheel' : 'Swing to Letters',
      {
        onClick: () => this.callbacks.onToggleStageView(),
        disabled: !s.canToggleStageView,
        fill: 0x334155,
        border: 0x64748b,
        fontSize: 11,
        radius: 10,
      }
    );
  }

  private buildWideRoundNav(root: Phaser.GameObjects.Container) {
    const s = this.state;
    this.addTextTo(root, 778, 366, `ROUNDS (${s.roundIndex + 1} / ${s.totalRounds})`, {
      fontFamily: FONT_BODY,
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#CBD5E1',
    });
    this.addButton(root, 897, 396, 238, 32, '← Prev Round', {
      onClick: () => this.callbacks.onPreviousRound(),
      disabled: s.roundIndex <= 0,
      fill: 0x334155,
      border: 0x64748b,
      fontSize: 12,
      radius: 9,
    });
    this.addButton(root, 1145, 396, 238, 32, 'Next Round →', {
      onClick: () => this.callbacks.onNextRound(),
      disabled: s.totalRounds === 0 || s.roundIndex >= s.totalRounds - 1,
      fill: 0x4f46e5,
      border: 0xa5b4fc,
      textColor: '#FFFFFF',
      fontSize: 12,
      radius: 9,
    });
  }

  private buildWideThemes(root: Phaser.GameObjects.Container) {
    this.addTextTo(root, 778, 446, 'LIVE STAGE THEME', {
      fontFamily: FONT_BODY,
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#CBD5E1',
    });
    THEME_IDS.forEach((themeId, index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      this.addThemeChip(root, col === 0 ? 897 : 1145, row === 0 ? 477 : 517, 238, 34, themeId, false);
    });
  }

  private buildWideSettings(root: Phaser.GameObjects.Container) {
    const s = this.state;
    this.addCard(root, 778, 552, 486, 152, 0x0f172a, 0x334155, 14);
    const vowelBtnLabel = s.freeVowels ? 'Vowels: FREE' : `Vowels: -${s.vowelCost}`;
    this.addButton(root, 856, 602, 156, 36, `Spin: ${s.requireSpin ? 'ON' : 'OFF'}`, {
      onClick: () => this.callbacks.onToggleRequireSpin(),
      fill: s.requireSpin ? 0x453512 : 0x1e293b,
      border: s.requireSpin ? 0xfacc15 : 0x475569,
      textColor: s.requireSpin ? '#FDE68A' : '#E2E8F0',
      fontSize: 11,
      active: s.requireSpin,
      radius: 9,
    });
    this.addButton(root, 1021, 602, 156, 36, vowelBtnLabel, {
      onClick: () => this.callbacks.onToggleFreeVowels?.(),
      fill: s.freeVowels ? 0x065f46 : 0x453512,
      border: s.freeVowels ? 0x34d399 : 0xfacc15,
      textColor: s.freeVowels ? '#6EE7B7' : '#FDE68A',
      fontSize: 11,
      active: !s.freeVowels,
      radius: 9,
    });
    this.addButton(root, 1186, 602, 156, 36, `TV Sound: ${s.soundEnabled ? 'ON' : 'OFF'}`, {
      onClick: () => this.callbacks.onToggleSound(),
      fill: s.soundEnabled ? 0x453512 : 0x1e293b,
      border: s.soundEnabled ? 0xfacc15 : 0x475569,
      textColor: s.soundEnabled ? '#FDE68A' : '#E2E8F0',
      fontSize: 11,
      active: s.soundEnabled,
      radius: 9,
    });
    this.addButton(root, 897, 651, 238, 38, 'Load .json Pack', {
      onClick: () => this.callbacks.onOpenJsonPicker(),
      fill: 0x4f46e5,
      border: 0xa5b4fc,
      textColor: '#FFFFFF',
      fontSize: 12,
      radius: 10,
    });
    this.addButton(root, 1145, 651, 238, 38, '← Create Mode', {
      onClick: () => this.callbacks.onBackToCreate(),
      fill: 0x334155,
      border: 0x64748b,
      textColor: '#F1F5F9',
      fontSize: 12,
      radius: 10,
    });
    const hint = this.addTextTo(
      root,
      1021,
      682,
      'Drop .json anywhere · Space Spin · A-Z Letter',
      {
        fontFamily: FONT_MONO,
        fontSize: '10px',
        color: '#94A3B8',
        align: 'center',
      },
      0.5,
      0.5
    );
    fitTextToBox(hint, 470, 16);
  }

  // ------------------------------------------------------------------
  // Compact split-screen layout (620x820 logical)
  // ------------------------------------------------------------------

  private buildCompact(root: Phaser.GameObjects.Container) {
    const s = this.state;

    // Header strip (y: 6..52)
    this.addCard(root, 6, 6, 608, 46, 0x0f172a, 0x1e293b, 12);
    this.addTextTo(root, 18, 29, 'TEACHER CONSOLE', {
      fontFamily: FONT_DISPLAY,
      fontSize: '15px',
      fontStyle: 'bold',
      color: '#FFFFFF',
    });
    const tv = this.tvPillInfo(true);
    this.addPill(root, 163, 29, tv.label, {
      fill: tv.fill,
      border: tv.border,
      textColor: tv.textColor,
      height: 24,
      fontSize: 10,
      maxWidth: 150,
      align: 'left',
      onClick: tv.clickable ? () => this.callbacks.onOpenTvTab() : undefined,
    });
    this.addButton(root, 371, 29, 86, 28, s.isSplitScreen ? 'Exit Split' : 'Split', {
      onClick: () => this.callbacks.onToggleSplitScreen(),
      fill: s.isSplitScreen ? 0x4f46e5 : 0x334155,
      border: s.isSplitScreen ? 0xa5b4fc : 0x64748b,
      fontSize: 10,
      active: s.isSplitScreen,
      radius: 8,
    });
    this.addButton(root, 468, 29, 92, 28, 'Open TV ↗', {
      onClick: () => this.callbacks.onOpenTvTab(),
      fill: 0x0369a1,
      border: 0x38bdf8,
      textColor: '#E0F2FE',
      fontSize: 10,
      radius: 8,
    });
    this.addButton(root, 562, 29, 80, 28, 'Copy URL', {
      onClick: () => this.callbacks.onCopyTvUrl(),
      fill: 0x334155,
      border: 0x64748b,
      fontSize: 10,
      radius: 8,
    });

    // Secret answer card (y: 60..192)
    this.buildSecretCard(root, 6, 60, 608, 132, true);

    // Hero row (y: 202..246 -> center 224)
    this.addButton(root, 104, 224, 196, 44, s.isSpinning ? 'SPINNING...' : 'SPIN WHEEL!', {
      onClick: () => this.callbacks.onTriggerSpin(),
      disabled: !s.canSpin || s.isSpinning || s.roundSolved,
      fill: 0xfacc15,
      border: 0xfde68a,
      textColor: '#0F172A',
      fontSize: 17,
      fontFamily: FONT_DISPLAY,
      radius: 12,
    });
    this.addButton(root, 312, 224, 196, 44, '✓ Correct +500', {
      onClick: () => this.callbacks.onAwardSolve(),
      disabled: s.roundSolved,
      fill: 0x10b981,
      border: 0x6ee7b7,
      textColor: '#062F25',
      fontSize: 12,
      radius: 12,
    });
    this.addButton(root, 518, 224, 192, 44, '✕ Wrong -200', {
      onClick: () => this.callbacks.onIncorrectGuess(),
      disabled: s.roundSolved || s.isSpinning || s.isInputLocked,
      fill: 0xe11d48,
      border: 0xfb7185,
      textColor: '#FFF1F2',
      fontSize: 12,
      radius: 12,
    });

    // Utility row (y: 254..288 -> center 271)
    this.addButton(root, 79, 271, 146, 34, `Hint (${s.remainingHintCount})`, {
      onClick: () => this.callbacks.onRevealHintLetter(),
      disabled: s.roundSolved || s.remainingHintCount === 0,
      fill: 0x0369a1,
      border: 0x38bdf8,
      textColor: '#E0F2FE',
      fontSize: 11,
      radius: 9,
    });
    this.addButton(root, 233, 271, 146, 34, 'Reveal (0)', {
      onClick: () => this.callbacks.onRevealAnswer(),
      disabled: s.roundSolved,
      fill: 0x92400e,
      border: 0xfbbf24,
      textColor: '#FDE68A',
      fontSize: 11,
      radius: 9,
    });
    this.addButton(root, 387, 271, 146, 34, 'Clue', {
      onClick: () => this.callbacks.onToggleClue(),
      disabled: s.roundSolved,
      fill: s.showClue ? 0x453512 : 0x334155,
      border: s.showClue ? 0xfacc15 : 0x64748b,
      textColor: s.showClue ? '#FDE68A' : '#F8FAFC',
      fontSize: 11,
      active: s.showClue,
      radius: 9,
    });
    this.addButton(root, 541, 271, 146, 34, 'Swap View', {
      onClick: () => this.callbacks.onToggleStageView(),
      disabled: !s.canToggleStageView,
      fill: 0x334155,
      border: 0x64748b,
      fontSize: 11,
      radius: 9,
    });

    // Letter pad (y: 298..474)
    this.buildLetterPad(root, 6, 298, 608, 176, true);

    // Teams & scores (y: 484..660)
    this.buildTeamsPanel(root, 6, 484, 608, 176, true);

    // Rounds (y: 668..704 -> center 686)
    this.addTextTo(root, 18, 686, `R ${s.roundIndex + 1}/${s.totalRounds}`, {
      fontFamily: FONT_BODY,
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#CBD5E1',
    });
    this.addButton(root, 234, 686, 248, 32, '← Prev', {
      onClick: () => this.callbacks.onPreviousRound(),
      disabled: s.roundIndex <= 0,
      fill: 0x334155,
      border: 0x64748b,
      fontSize: 12,
      radius: 9,
    });
    this.addButton(root, 490, 686, 248, 32, 'Next →', {
      onClick: () => this.callbacks.onNextRound(),
      disabled: s.totalRounds === 0 || s.roundIndex >= s.totalRounds - 1,
      fill: 0x4f46e5,
      border: 0xa5b4fc,
      textColor: '#FFFFFF',
      fontSize: 12,
      radius: 9,
    });

    // Theme 4-in-1 row (y: 710..744 -> center 727)
    THEME_IDS.forEach((themeId, index) => {
      this.addThemeChip(root, 79 + index * 154, 727, 146, 30, themeId, true);
    });

    // Settings & pack row (y: 752..798 -> center 774, 5 buttons x 116px + 4 x 7px = 608px)
    const compactVowelLabel = s.freeVowels ? 'Vowels: FREE' : `Vowels: -${s.vowelCost}`;
    this.addButton(root, 64, 774, 116, 36, `Spin: ${s.requireSpin ? 'ON' : 'OFF'}`, {
      onClick: () => this.callbacks.onToggleRequireSpin(),
      fill: s.requireSpin ? 0x453512 : 0x1e293b,
      border: s.requireSpin ? 0xfacc15 : 0x475569,
      textColor: s.requireSpin ? '#FDE68A' : '#E2E8F0',
      fontSize: 10,
      active: s.requireSpin,
      radius: 9,
    });
    this.addButton(root, 187, 774, 116, 36, compactVowelLabel, {
      onClick: () => this.callbacks.onToggleFreeVowels?.(),
      fill: s.freeVowels ? 0x065f46 : 0x453512,
      border: s.freeVowels ? 0x34d399 : 0xfacc15,
      textColor: s.freeVowels ? '#6EE7B7' : '#FDE68A',
      fontSize: 10,
      active: !s.freeVowels,
      radius: 9,
    });
    this.addButton(root, 310, 774, 116, 36, `Sound: ${s.soundEnabled ? 'ON' : 'OFF'}`, {
      onClick: () => this.callbacks.onToggleSound(),
      fill: s.soundEnabled ? 0x453512 : 0x1e293b,
      border: s.soundEnabled ? 0xfacc15 : 0x475569,
      textColor: s.soundEnabled ? '#FDE68A' : '#E2E8F0',
      fontSize: 10,
      active: s.soundEnabled,
      radius: 9,
    });
    this.addButton(root, 433, 774, 116, 36, 'Load .json', {
      onClick: () => this.callbacks.onOpenJsonPicker(),
      fill: 0x4f46e5,
      border: 0xa5b4fc,
      textColor: '#FFFFFF',
      fontSize: 10,
      radius: 9,
    });
    this.addButton(root, 556, 774, 116, 36, '← Create', {
      onClick: () => this.callbacks.onBackToCreate(),
      fill: 0x334155,
      border: 0x64748b,
      textColor: '#F1F5F9',
      fontSize: 10,
      radius: 9,
    });
    const hint = this.addTextTo(
      root,
      310,
      808,
      'Drop .json · Space Spin · A–Z Letter',
      {
        fontFamily: FONT_MONO,
        fontSize: '9px',
        color: '#64748B',
        align: 'center',
      },
      0.5,
      0.5
    );
    fitTextToBox(hint, 600, 14);
  }

  // ------------------------------------------------------------------
  // Shared section builders
  // ------------------------------------------------------------------

  private buildSecretCard(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
    compact: boolean
  ) {
    const s = this.state;
    const card = this.add.graphics();
    card.fillStyle(0x1e1b0f, 1);
    card.fillRoundedRect(x, y, w, h, 14);
    card.lineStyle(2, 0xfacc15, 0.9);
    card.strokeRoundedRect(x, y, w, h, 14);
    card.lineStyle(1, 0xfde68a, 0.22);
    card.strokeRoundedRect(x + 5, y + 5, w - 10, h - 10, 10);
    parent.add(card);

    const padX = compact ? 12 : 16;
    const labelCy = y + (compact ? 16 : 20);
    const label = this.addTextTo(
      parent,
      x + padX,
      labelCy,
      compact ? 'SECRET ANSWER' : 'SECRET ANSWER (HOST ONLY)',
      {
        fontFamily: FONT_BODY,
        fontSize: compact ? '10px' : '11px',
        fontStyle: 'bold',
        color: '#FDE68A',
      }
    );

    // Category + active wedge (+ solved status) pills chained after the label.
    const pillH = compact ? 20 : 24;
    const pillFont = compact ? 9 : 10;
    let cursor = x + padX + label.width + 10;
    const category = (s.currentPuzzle?.category || 'NO CATEGORY').toUpperCase();
    const cat = this.addPill(parent, cursor, labelCy, category, {
      fill: 0x1e293b,
      border: 0x64748b,
      textColor: '#E2E8F0',
      height: pillH,
      fontSize: pillFont,
      maxWidth: compact ? 130 : 200,
      align: 'left',
    });
    cursor += cat.width + 6;
    const wedge = this.wedgePillInfo();
    const wedgePill = this.addPill(parent, cursor, labelCy, wedge.label, {
      fill: wedge.fill,
      border: wedge.border,
      textColor: wedge.textColor,
      height: pillH,
      fontSize: pillFont,
      maxWidth: compact ? 120 : 170,
      align: 'left',
    });
    cursor += wedgePill.width + 6;
    if (s.roundSolved) {
      const solved = s.roundRevealOnly
        ? { label: 'REVEALED · NO PTS', fill: 0x451a03, border: 0xf59e0b, textColor: '#FDE68A' }
        : { label: 'ROUND SOLVED!', fill: 0x065f46, border: 0x34d399, textColor: '#6EE7B7' };
      this.addPill(parent, cursor, labelCy, solved.label, {
        fill: solved.fill,
        border: solved.border,
        textColor: solved.textColor,
        height: pillH,
        fontSize: pillFont,
        maxWidth: compact ? 130 : 170,
        align: 'left',
      });
    }

    // Full puzzle phrase (host only).
    const phrase = this.addTextTo(
      parent,
      x + padX,
      y + (compact ? 28 : 36),
      s.currentPuzzle?.phrase ?? 'No puzzle loaded.',
      {
        fontFamily: FONT_MONO,
        fontSize: compact ? '15px' : '20px',
        fontStyle: 'bold',
        color: '#FFFFFF',
        align: 'left',
        wordWrap: { width: w - padX * 2, useAdvancedWrap: true },
      },
      0,
      0
    );
    fitTextToBox(phrase, w - padX * 2, compact ? 24 : 32);

    // Live board mask.
    const mask = this.addTextTo(
      parent,
      x + padX,
      y + (compact ? 72 : 88),
      `Board: ${this.buildRevealMask()}`,
      {
        fontFamily: FONT_MONO,
        fontSize: compact ? '12px' : '14px',
        fontStyle: 'bold',
        color: '#FDE68A',
      }
    );
    fitTextToBox(mask, w - padX * 2, compact ? 16 : 20);

    // Clue (dimmed while hidden on the TV).
    const clue = this.addTextTo(
      parent,
      x + padX,
      y + (compact ? 92 : 110),
      s.currentPuzzle?.clue ? `Clue: ${s.currentPuzzle.clue}` : 'Clue: —',
      {
        fontFamily: FONT_BODY,
        fontSize: compact ? '11px' : '12px',
        color: '#CBD5E1',
      }
    );
    fitTextToBox(clue, w - padX * 2, compact ? 16 : 18);
    if (!s.showClue) clue.setAlpha(0.55);

    // Teacher prompt line.
    const prompt = this.addTextTo(
      parent,
      x + padX,
      y + (compact ? 114 : 136),
      s.teacherPrompt || '—',
      {
        fontFamily: FONT_BODY,
        fontSize: compact ? '11px' : '12px',
        fontStyle: 'bold',
        color: '#93C5FD',
      }
    );
    fitTextToBox(prompt, w - padX * 2, compact ? 16 : 18);
  }

  private buildLetterPad(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
    compact: boolean
  ) {
    const s = this.state;
    this.addCard(parent, x, y, w, h, 0x0f172a, 0x334155, 14);
    const padX = compact ? 12 : 16;
    const headerCy = y + (compact ? 16 : 18);
    this.addTextTo(parent, x + padX, headerCy, compact ? 'A–Z LETTER PAD' : 'A–Z REMOTE LETTER PAD', {
      fontFamily: FONT_BODY,
      fontSize: compact ? '11px' : '13px',
      fontStyle: 'bold',
      color: '#CBD5E1',
    });
    this.addPill(parent, x + w - padX, headerCy, s.freeVowels ? 'VOWELS FREE' : `VOWELS: ${s.vowelCost} PTS`, {
      fill: s.freeVowels ? 0x065f46 : 0x451a03,
      border: s.freeVowels ? 0x34d399 : 0xfacc15,
      textColor: s.freeVowels ? '#6EE7B7' : '#FDE68A',
      height: compact ? 20 : 24,
      fontSize: compact ? 9 : 10,
      maxWidth: compact ? 150 : 200,
      align: 'right',
    });

    const tileW = compact ? 58 : 74;
    const tileH = compact ? 42 : 62;
    const gap = compact ? 5 : 8;
    const fontSize = compact ? 19 : 26;
    const tilesTop = y + (compact ? 28 : 34);
    const tilesBottom = y + h - (compact ? 6 : 8);
    const rows = [ALPHABET.slice(0, 9), ALPHABET.slice(9, 18), ALPHABET.slice(18)];
    const gridH = rows.length * tileH + (rows.length - 1) * gap;
    const startY = tilesTop + Math.max(0, (tilesBottom - tilesTop - gridH) / 2);
    rows.forEach((row, r) => {
      const rowW = row.length * tileW + (row.length - 1) * gap;
      const startX = x + (w - rowW) / 2;
      const cy = startY + r * (tileH + gap) + tileH / 2;
      row.forEach((letter, i) => {
        const cx = startX + i * (tileW + gap) + tileW / 2;
        this.buildLetterTile(parent, cx, cy, tileW, tileH, letter, fontSize);
      });
    });
  }

  private buildLetterTile(
    parent: Phaser.GameObjects.Container,
    cx: number,
    cy: number,
    w: number,
    h: number,
    letter: string,
    fontSize: number
  ) {
    const info = this.tileInfo(letter);
    const palette = this.tilePalette(info.status);
    const tile = this.add.container(cx, cy);
    const bg = this.add.graphics();
    const radius = 10;
    const drawFace = (hovered = false) => {
      bg.clear();
      bg.fillStyle(0x020617, 0.3);
      bg.fillRoundedRect(-w / 2 + 2, -h / 2 + 3, w, h, radius);
      bg.fillStyle(hovered ? lighten(palette.fill) : palette.fill, 1);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, radius);
      bg.lineStyle(info.status === 'hit' || info.status === 'vowel' ? 2 : 1.5, palette.border, 1);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, radius);
    };
    drawFace();
    tile.add(bg);

    const label = this.addText(0, info.status === 'miss' ? -2 : 0, letter, {
      fontFamily: FONT_DISPLAY,
      fontSize: `${fontSize}px`,
      fontStyle: 'bold',
      color: palette.textColor,
      align: 'center',
    }).setOrigin(0.5);
    tile.add(label);

    if (info.status === 'hit') {
      const check = this.addText(w / 2 - 10, -h / 2 + 9, '✓', {
        fontFamily: FONT_BODY,
        fontSize: `${Math.max(9, Math.round(fontSize * 0.5))}px`,
        fontStyle: 'bold',
        color: '#6EE7B7',
      }).setOrigin(0.5);
      tile.add(check);
    } else if (info.status === 'miss') {
      const slash = this.add.graphics();
      slash.lineStyle(2, 0x64748b, 0.8);
      slash.beginPath();
      slash.moveTo(-w / 2 + 9, -h / 2 + 9);
      slash.lineTo(w / 2 - 9, h / 2 - 9);
      slash.strokePath();
      tile.add(slash);
    }

    if (!info.interactive) {
      if (info.status === 'disabled') {
        tile.setAlpha(0.58);
      }
      parent.add(tile);
      return;
    }

    const hit = this.add.rectangle(0, 0, w, h, 0xffffff, 0.001);
    hit.setInteractive({ useHandCursor: true });
    hit.on('pointerover', ((_pointer, event) => {
      stopPhaserEventPropagation(event);
      drawFace(true);
      this.tweens.killTweensOf(tile);
      this.tweens.add({ targets: tile, scale: 1.08, duration: 90, ease: 'Quad.easeOut' });
    }) as OverOutEventHandler);
    hit.on('pointerout', ((_pointer, event) => {
      stopPhaserEventPropagation(event);
      drawFace(false);
      this.tweens.killTweensOf(tile);
      this.tweens.add({ targets: tile, scale: 1, duration: 110, ease: 'Quad.easeOut' });
    }) as OverOutEventHandler);
    hit.on('pointerdown', ((_pointer, _x, _y, event) => {
      stopPhaserEventPropagation(event);
      this.tweens.killTweensOf(tile);
      this.tweens.add({
        targets: tile,
        scale: 0.92,
        duration: 70,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
      this.callbacks.onPickLetter(letter);
    }) as InputEventHandler);
    hit.on('pointerup', stopPhaserEventPropagation);
    tile.add(hit);
    parent.add(tile);
  }

  private buildTeamsPanel(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
    compact: boolean
  ) {
    const s = this.state;
    this.addCard(parent, x, y, w, h, 0x0f172a, 0x334155, 14);
    const padX = compact ? 12 : 16;
    const headerCy = y + (compact ? 16 : 18);
    this.addTextTo(
      parent,
      x + padX,
      headerCy,
      compact ? 'TEAMS (TAP TO SET TURN)' : 'TEAMS (CLICK TO SET TURN)',
      {
        fontFamily: FONT_BODY,
        fontSize: compact ? '11px' : '12px',
        fontStyle: 'bold',
        color: '#CBD5E1',
      }
    );
    const resetW = compact ? 100 : 118;
    this.addButton(
      parent,
      x + w - padX - resetW / 2,
      headerCy,
      resetW,
      compact ? 24 : 26,
      compact ? 'Reset' : 'Reset Scores',
      {
        onClick: () => this.callbacks.onResetScores(),
        fill: 0x334155,
        border: 0x64748b,
        fontSize: compact ? 9 : 10,
        radius: 8,
      }
    );

    const teams = s.teams.slice(0, 4);
    const rowW = w - padX * 2;
    const rowCx = x + w / 2;
    const rowH = compact ? 34 : 46;
    const pitch = compact ? 38 : 52;
    const rowsTop = y + (compact ? 27 : 41);
    if (teams.length === 0) {
      this.addTextTo(
        parent,
        rowCx,
        rowsTop + 30,
        'No teams loaded.',
        {
          fontFamily: FONT_BODY,
          fontSize: '12px',
          color: '#94A3B8',
          align: 'center',
        },
        0.5,
        0.5
      );
      return;
    }
    teams.forEach((team, index) => {
      const cy = rowsTop + rowH / 2 + index * pitch;
      this.buildTeamRow(parent, rowCx, cy, rowW, rowH, team, index, index === s.activeTeamIndex, compact);
    });
  }

  private buildTeamRow(
    parent: Phaser.GameObjects.Container,
    cx: number,
    cy: number,
    w: number,
    h: number,
    team: HostMenuTeamItem,
    index: number,
    active: boolean,
    compact: boolean
  ) {
    const row = this.add.container(cx, cy);
    const halfW = w / 2;
    const rowBg = this.add.graphics();
    rowBg.fillStyle(active ? 0x1e293b : 0x0f172a, 0.96);
    rowBg.fillRoundedRect(-halfW, -h / 2, w, h, 10);
    rowBg.lineStyle(active ? 2.5 : 1.5, active ? 0xfacc15 : 0x334155, 1);
    rowBg.strokeRoundedRect(-halfW, -h / 2, w, h, 10);
    row.add(rowBg);

    const btnW = compact ? 46 : 52;
    const btnH = compact ? 24 : 28;
    const edgePad = compact ? 12 : 14;
    const plusCx = halfW - edgePad - btnW / 2;
    const minusCx = plusCx - btnW - 8;
    const scoreMaxW = compact ? 70 : 76;
    const scoreCx = minusCx - btnW / 2 - (compact ? 40 : 46);
    const turnW = compact ? 44 : 48;
    const turnH = compact ? 18 : 20;
    const turnCx = scoreCx - scoreMaxW / 2 - (compact ? 14 : 16) - turnW / 2;
    const nameX = -halfW + (compact ? 26 : 34);
    const activeNameMax = Math.max(
      60,
      Math.min(compact ? 150 : 160, turnCx - turnW / 2 - 8 - nameX)
    );
    const idleNameMax = Math.max(
      60,
      Math.min(compact ? 220 : 210, scoreCx - scoreMaxW / 2 - 8 - nameX)
    );

    const dot = this.add.circle(
      -halfW + (compact ? 13 : 18),
      0,
      compact ? 5 : 7,
      hexToNum(team.color),
      1
    );
    dot.setStrokeStyle(1.5, 0xffffff, 0.65);
    row.add(dot);

    const name = this.addTextTo(row, nameX, 0, team.name, {
      fontFamily: FONT_DISPLAY,
      fontSize: compact ? '12px' : '13px',
      fontStyle: 'bold',
      color: active ? '#FDE68A' : '#FFFFFF',
    });
    fitTextToBox(name, active ? activeNameMax : idleNameMax, h - 12);

    if (active) {
      const turnBg = this.add.graphics();
      turnBg.fillStyle(0xfacc15, 1);
      turnBg.fillRoundedRect(turnCx - turnW / 2, -turnH / 2, turnW, turnH, turnH / 2);
      turnBg.lineStyle(1, 0xfde68a, 1);
      turnBg.strokeRoundedRect(turnCx - turnW / 2, -turnH / 2, turnW, turnH, turnH / 2);
      row.add(turnBg);
      this.addTextTo(
        row,
        turnCx,
        0,
        'TURN',
        {
          fontFamily: FONT_BODY,
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#0F172A',
          align: 'center',
        },
        0.5,
        0.5
      );
    }

    // Click-to-select hit area (everything left of the score buttons).
    const selectRight = minusCx - btnW / 2 - 4;
    const selectW = selectRight + halfW;
    const selectHit = this.add.rectangle(-halfW + selectW / 2, 0, selectW, h, 0xffffff, 0.001);
    selectHit.setInteractive({ useHandCursor: true });
    selectHit.on('pointerover', ((_pointer, event) => {
      stopPhaserEventPropagation(event);
      this.tweens.killTweensOf(row);
      this.tweens.add({ targets: row, scale: 1.015, duration: 100, ease: 'Quad.easeOut' });
    }) as OverOutEventHandler);
    selectHit.on('pointerout', ((_pointer, event) => {
      stopPhaserEventPropagation(event);
      this.tweens.killTweensOf(row);
      this.tweens.add({ targets: row, scale: 1, duration: 120, ease: 'Quad.easeOut' });
    }) as OverOutEventHandler);
    selectHit.on('pointerdown', ((_pointer, _x, _y, event) => {
      stopPhaserEventPropagation(event);
      this.tweens.killTweensOf(row);
      this.tweens.add({
        targets: row,
        scale: 0.98,
        duration: 70,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
      this.callbacks.onSelectTeam(index);
    }) as InputEventHandler);
    selectHit.on('pointerup', stopPhaserEventPropagation);
    row.add(selectHit);

    const score = this.addTextTo(
      row,
      scoreCx,
      0,
      team.score.toLocaleString('en-US'),
      {
        fontFamily: FONT_MONO,
        fontSize: compact ? '13px' : '14px',
        fontStyle: 'bold',
        color: GOLD,
        align: 'center',
      },
      0.5,
      0.5
    );
    fitTextToBox(score, scoreMaxW, h - 12);

    this.addButton(row, minusCx, 0, btnW, btnH, '-100', {
      onClick: () => this.callbacks.onAdjustTeamScore(index, -100),
      fill: 0x334155,
      border: 0x64748b,
      textColor: '#E2E8F0',
      fontSize: 10,
      fontFamily: FONT_MONO,
      radius: 7,
    });
    this.addButton(row, plusCx, 0, btnW, btnH, '+100', {
      onClick: () => this.callbacks.onAdjustTeamScore(index, 100),
      fill: 0x334155,
      border: 0x64748b,
      textColor: GOLD,
      fontSize: 10,
      fontFamily: FONT_MONO,
      radius: 7,
    });
    parent.add(row);
  }

  private addThemeChip(
    parent: Phaser.GameObjects.Container,
    cx: number,
    cy: number,
    w: number,
    h: number,
    themeId: StageThemeId,
    compact: boolean
  ) {
    const meta = STAGE_THEMES[themeId];
    const active = this.state.liveTheme === themeId;
    this.addButton(parent, cx, cy, w, h, compact ? THEME_SHORT_LABEL[themeId] : meta.name, {
      onClick: () => this.callbacks.onSelectTheme(themeId),
      fill: active ? 0x453512 : 0x1e293b,
      border: active ? 0xfacc15 : 0x475569,
      textColor: active ? '#FDE68A' : '#E2E8F0',
      fontSize: compact ? 10 : 11,
      swatchColor: meta.accentHex,
      labelOffsetX: 8,
      active,
      radius: 9,
    });
  }

  // ------------------------------------------------------------------
  // Drag-drop overlay & toast (depth 75 / 78)
  // ------------------------------------------------------------------

  private renderDragOverlay() {
    const container = this.dragContainer;
    if (!container) return;
    const token = ++this.dragTransition;
    this.tweens.killTweensOf(container);

    if (this.state.isDraggingJson) {
      if (!this.dragMounted) {
        container.removeAll(true);
        this.buildDragContent(container);
        this.dragMounted = true;
      }
      container.setVisible(true);
      if (isReducedMotionPreferred()) {
        container.setAlpha(1);
      } else {
        container.setAlpha(0);
        this.tweens.add({ targets: container, alpha: 1, duration: 140, ease: 'Quad.easeOut' });
      }
      return;
    }

    const finish = () => {
      if (token !== this.dragTransition || this.state.isDraggingJson) return;
      container.removeAll(true);
      this.dragMounted = false;
      container.setVisible(false).setAlpha(0);
    };
    if (!this.dragMounted || isReducedMotionPreferred()) {
      finish();
      return;
    }
    this.tweens.add({
      targets: container,
      alpha: 0,
      duration: 120,
      ease: 'Quad.easeIn',
      onComplete: finish,
    });
  }

  private buildDragContent(container: Phaser.GameObjects.Container) {
    const W = this.logicalW;
    const H = this.logicalH;
    const backdrop = this.add.rectangle(0, 0, W, H, 0x020617, 0.78);
    container.add(backdrop);

    const cardW = Math.min(W - 48, 620);
    const cardH = this.compact ? 96 : 120;
    const card = this.add.graphics();
    card.fillStyle(0x451a03, 0.96);
    card.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 22);
    card.lineStyle(3, 0xfacc15, 1);
    card.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 22);
    card.lineStyle(1.5, 0xfde68a, 0.65);
    card.strokeRoundedRect(-cardW / 2 + 12, -cardH / 2 + 12, cardW - 24, cardH - 24, 16);
    container.add(card);

    const label = this.addTextTo(
      container,
      0,
      0,
      'Drop your .json game pack anywhere to load!',
      {
        fontFamily: FONT_DISPLAY,
        fontSize: this.compact ? '16px' : '22px',
        fontStyle: 'bold',
        color: '#FDE68A',
        align: 'center',
        wordWrap: { width: cardW - 56, useAdvancedWrap: true },
      },
      0.5,
      0.5
    );
    fitTextToBox(label, cardW - 56, cardH - 40);

    const hit = this.add.rectangle(0, 0, W, H, 0xffffff, 0.001);
    hit.setInteractive({ useHandCursor: true });
    hit.on('pointerdown', ((_pointer, _x, _y, event) => {
      stopPhaserEventPropagation(event);
    }) as InputEventHandler);
    hit.on('pointerup', stopPhaserEventPropagation);
    hit.on('pointerover', ((_pointer, event) => {
      stopPhaserEventPropagation(event);
    }) as OverOutEventHandler);
    hit.on('pointerout', ((_pointer, event) => {
      stopPhaserEventPropagation(event);
    }) as OverOutEventHandler);
    container.add(hit);
  }

  private currentToastNotice(): HostMenuLoadNotice | null {
    const notice = this.state.loadNotice;
    return notice && this.toastDismissedKey === noticeKey(notice) ? null : notice;
  }

  private renderToast() {
    const container = this.toastContainer;
    if (!container) return;
    const notice = this.currentToastNotice();
    const key = noticeKey(notice);
    if (key === this.toastKey && this.toastMounted === Boolean(notice)) return;

    const token = ++this.toastTransition;
    this.toastKey = key;
    this.tweens.killTweensOf(container);
    if (this.toastTimer) {
      this.toastTimer.remove(false);
      this.toastTimer = undefined;
    }

    if (!notice) {
      const finish = () => {
        if (token !== this.toastTransition || this.currentToastNotice()) return;
        container.removeAll(true);
        this.toastMounted = false;
        container.setVisible(false).setAlpha(0);
      };
      if (!this.toastMounted || isReducedMotionPreferred()) {
        finish();
        return;
      }
      this.tweens.add({
        targets: container,
        alpha: 0,
        duration: 160,
        ease: 'Quad.easeIn',
        onComplete: finish,
      });
      return;
    }

    container.removeAll(true);
    this.buildToastContent(container, notice);
    this.toastMounted = true;
    container.setVisible(true);
    if (isReducedMotionPreferred()) {
      container.setAlpha(1);
    } else {
      container.setAlpha(0);
      this.tweens.add({ targets: container, alpha: 1, duration: 180, ease: 'Quad.easeOut' });
    }

    this.toastTimer = this.time.delayedCall(4000, () => {
      if (this.toastKey !== key) return;
      this.toastDismissedKey = key;
      this.renderToast();
    });
  }

  private buildToastContent(
    container: Phaser.GameObjects.Container,
    notice: HostMenuLoadNotice
  ) {
    const ok = notice.type === 'ok';
    const width = Math.min(this.logicalW - 32, Math.max(320, notice.text.length * 8 + 72));
    const height = 52;
    const bg = this.add.graphics();
    bg.fillStyle(ok ? 0x052e2b : 0x4c0519, 0.96);
    bg.fillRoundedRect(-width / 2, -height / 2, width, height, 16);
    bg.lineStyle(2, ok ? 0x34d399 : 0xfb7185, 1);
    bg.strokeRoundedRect(-width / 2, -height / 2, width, height, 16);
    bg.fillStyle(ok ? 0x34d399 : 0xfb7185, 1);
    bg.fillCircle(-width / 2 + 24, 0, 7);
    container.add(bg);

    const text = this.addTextTo(
      container,
      12,
      0,
      notice.text,
      {
        fontFamily: FONT_BODY,
        fontSize: '13px',
        fontStyle: 'bold',
        color: ok ? '#D1FAE5' : '#FFE4E6',
        align: 'center',
        wordWrap: { width: width - 64, useAdvancedWrap: true },
      },
      0.5,
      0.5
    );
    fitTextToBox(text, width - 64, 42);
  }

  // ------------------------------------------------------------------
  // State-derived helpers
  // ------------------------------------------------------------------

  private buildRevealMask(): string {
    const phrase = this.state.currentPuzzle?.phrase ?? '';
    if (!phrase) return '—';
    const revealed = new Set(this.state.revealedLetters.map((l) => l.toUpperCase()));
    return phrase
      .toUpperCase()
      .split('')
      .map((ch) => {
        if (/[A-Z]/.test(ch)) return revealed.has(ch) ? ch : '_';
        return ch;
      })
      .join(' ');
  }

  private tileInfo(letter: string): { status: LetterTileStatus; interactive: boolean } {
    const s = this.state;
    if (s.revealedLetters.some((l) => l.toUpperCase() === letter)) {
      return { status: 'hit', interactive: false };
    }
    if (s.usedLetters.some((l) => l.toUpperCase() === letter)) {
      return { status: 'miss', interactive: false };
    }
    const isVowel = VOWELS.has(letter);
    const locked =
      s.roundSolved || s.isInputLocked || (isVowel ? !s.canPickVowel : !s.canPickConsonant);
    if (locked) {
      return { status: 'disabled', interactive: false };
    }
    return { status: isVowel ? 'vowel' : 'consonant', interactive: true };
  }

  private tilePalette(status: LetterTileStatus): {
    fill: number;
    border: number;
    textColor: string;
  } {
    switch (status) {
      case 'hit':
        return { fill: 0x065f46, border: 0x34d399, textColor: '#6EE7B7' };
      case 'miss':
        return { fill: 0x1e293b, border: 0x475569, textColor: '#64748B' };
      case 'vowel':
        return { fill: 0xfacc15, border: 0xffffff, textColor: '#0F172A' };
      case 'consonant':
        return { fill: 0xf8fafc, border: 0x38bdf8, textColor: '#0F172A' };
      case 'disabled':
      default:
        return { fill: 0x334155, border: 0x475569, textColor: '#94A3B8' };
    }
  }

  private tvPillInfo(compact: boolean): {
    label: string;
    fill: number;
    border: number;
    textColor: string;
    clickable: boolean;
  } {
    const s = this.state;
    if (s.isSplitScreen) {
      return {
        label: '● LIVE SPLIT TV',
        fill: 0x065f46,
        border: 0x34d399,
        textColor: '#6EE7B7',
        clickable: false,
      };
    }
    if (s.tvConnected) {
      return {
        label: '● TV CONNECTED',
        fill: 0x065f46,
        border: 0x34d399,
        textColor: '#6EE7B7',
        clickable: false,
      };
    }
    return {
      label: compact ? '○ NO TV — OPEN' : '○ NO TV TAB — OPEN TV',
      fill: 0x451a03,
      border: 0xf59e0b,
      textColor: '#FDE68A',
      clickable: true,
    };
  }

  private wedgePillInfo(): { label: string; fill: number; border: number; textColor: string } {
    const wedge = this.state.activeWedge;
    if (!wedge) {
      return { label: 'SPIN: READY', fill: 0x1e293b, border: 0x64748b, textColor: '#CBD5E1' };
    }
    const label =
      wedge.type === 'POINTS' ? `SPIN: ${wedge.value} PTS` : `SPIN: ${wedge.label}`;
    return {
      label,
      fill: hexToNum(wedge.color),
      border: 0xffffff,
      textColor: wedge.textColor || '#FFFFFF',
    };
  }

  // ------------------------------------------------------------------
  // Game object helpers
  // ------------------------------------------------------------------

  private addText(
    x: number,
    y: number,
    text: string,
    style: TextStyle = {}
  ): Phaser.GameObjects.Text {
    return addHiDpiText(this, x, y, text, style, STAGE_RENDER_SCALE);
  }

  private addTextTo(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    text: string,
    style: TextStyle,
    originX = 0,
    originY = 0.5
  ): Phaser.GameObjects.Text {
    const object = this.addText(x, y, text, style).setOrigin(originX, originY);
    parent.add(object);
    return object;
  }

  private addCard(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
    fill: number,
    border: number,
    radius = 14
  ): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    g.fillStyle(fill, 1);
    g.fillRoundedRect(x, y, w, h, radius);
    g.lineStyle(1.5, border, 1);
    g.strokeRoundedRect(x, y, w, h, radius);
    parent.add(g);
    return g;
  }

  private addPill(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    label: string,
    options: PillOptions
  ): { container: Phaser.GameObjects.Container; width: number } {
    const fontSize = options.fontSize ?? 11;
    const height = options.height ?? 24;
    const padX = 12;
    const maxWidth = options.maxWidth ?? 240;
    const maxTextW = Math.max(20, maxWidth - padX * 2);

    const text = this.addText(0, 0, label, {
      fontFamily: FONT_BODY,
      fontSize: `${fontSize}px`,
      fontStyle: 'bold',
      color: options.textColor,
      align: 'center',
    }).setOrigin(0.5);
    const rawW = text.width;
    const textW = Math.min(rawW, maxTextW);
    if (rawW > maxTextW) text.setScale(maxTextW / rawW);
    const w = Math.ceil(textW) + padX * 2;
    const align = options.align ?? 'center';
    const cx = align === 'left' ? x + w / 2 : align === 'right' ? x - w / 2 : x;

    const pill = this.add.container(cx, y);
    const bg = this.add.graphics();
    bg.fillStyle(options.fill, 1);
    bg.fillRoundedRect(-w / 2, -height / 2, w, height, height / 2);
    bg.lineStyle(1.5, options.border, 1);
    bg.strokeRoundedRect(-w / 2, -height / 2, w, height, height / 2);
    pill.add(bg);
    pill.add(text);

    if (options.onClick) {
      const hit = this.add.rectangle(0, 0, w, height, 0xffffff, 0.001);
      hit.setInteractive({ useHandCursor: true });
      hit.on('pointerover', ((_pointer, event) => {
        stopPhaserEventPropagation(event);
        this.tweens.killTweensOf(pill);
        this.tweens.add({ targets: pill, scale: 1.05, duration: 90, ease: 'Quad.easeOut' });
      }) as OverOutEventHandler);
      hit.on('pointerout', ((_pointer, event) => {
        stopPhaserEventPropagation(event);
        this.tweens.killTweensOf(pill);
        this.tweens.add({ targets: pill, scale: 1, duration: 110, ease: 'Quad.easeOut' });
      }) as OverOutEventHandler);
      hit.on('pointerdown', ((_pointer, _x, _y, event) => {
        stopPhaserEventPropagation(event);
        options.onClick?.();
      }) as InputEventHandler);
      hit.on('pointerup', stopPhaserEventPropagation);
      pill.add(hit);
    }

    parent.add(pill);
    return { container: pill, width: w };
  }

  private addButton(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    options: ButtonOptions
  ): Phaser.GameObjects.Container {
    const button = this.add.container(x, y);
    const bg = this.add.graphics();
    const fill = options.fill ?? 0x334155;
    const border = options.border ?? 0x64748b;
    const radius = options.radius ?? Math.min(12, height / 2);
    const drawFace = (hovered = false) => {
      bg.clear();
      bg.fillStyle(0x020617, 0.32);
      bg.fillRoundedRect(-width / 2 + 2, -height / 2 + 3, width, height, radius);
      bg.fillStyle(hovered ? lighten(fill) : fill, 1);
      bg.fillRoundedRect(-width / 2, -height / 2, width, height, radius);
      bg.lineStyle(options.active ? 2.5 : 1.5, border, 0.98);
      bg.strokeRoundedRect(-width / 2, -height / 2, width, height, radius);
      bg.lineStyle(1, 0xffffff, 0.18);
      bg.strokeRoundedRect(
        -width / 2 + 3,
        -height / 2 + 3,
        width - 6,
        height - 6,
        Math.max(2, radius - 3)
      );
    };
    drawFace();
    button.add(bg);

    if (options.swatchColor) {
      const swatch = this.add.circle(
        -width / 2 + 17,
        0,
        6,
        hexToNum(options.swatchColor),
        1
      );
      swatch.setStrokeStyle(1, 0xffffff, 0.7);
      button.add(swatch);
    }

    const labelX = options.labelOffsetX ?? 0;
    const text = this.addText(labelX, 0, label, {
      fontFamily: options.fontFamily ?? FONT_BODY,
      fontSize: `${options.fontSize ?? 12}px`,
      fontStyle: 'bold',
      color: options.textColor ?? '#F8FAFC',
      align: 'center',
    }).setOrigin(0.5);
    fitTextToBox(text, width - (options.swatchColor ? 48 : 14), height - 8);
    button.add(text);

    if (options.disabled) {
      button.setAlpha(0.42);
      parent.add(button);
      return button;
    }

    const hit = this.add.rectangle(0, 0, width, height, 0xffffff, 0.001);
    hit.setInteractive({ useHandCursor: true });
    hit.on('pointerover', ((_pointer, event) => {
      stopPhaserEventPropagation(event);
      drawFace(true);
      this.tweens.killTweensOf(button);
      this.tweens.add({
        targets: button,
        scale: 1.045,
        duration: 100,
        ease: 'Quad.easeOut',
      });
    }) as OverOutEventHandler);
    hit.on('pointerout', ((_pointer, event) => {
      stopPhaserEventPropagation(event);
      drawFace(false);
      this.tweens.killTweensOf(button);
      this.tweens.add({
        targets: button,
        scale: 1,
        duration: 120,
        ease: 'Quad.easeOut',
      });
    }) as OverOutEventHandler);
    hit.on('pointerdown', ((_pointer, _x, _y, event) => {
      stopPhaserEventPropagation(event);
      this.tweens.killTweensOf(button);
      this.tweens.add({
        targets: button,
        scale: 0.94,
        duration: 70,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
      options.onClick();
    }) as InputEventHandler);
    hit.on('pointerup', stopPhaserEventPropagation);
    button.add(hit);
    parent.add(button);
    return button;
  }
}
