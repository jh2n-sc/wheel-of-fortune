import Phaser from 'phaser';
import { STAGE_THEMES } from '../data/presets';
import type { PuzzleItem, StageThemeId } from '../types/gamePack';
import { STAGE_RENDER_SCALE } from './ClassroomWheelScene';

export interface HostMenuTeamItem {
  id: string;
  name: string;
  color: string;
  score: number;
}

export interface HostMenuLoadNotice {
  type: 'ok' | 'err';
  text: string;
}

export interface HostMenuOverlayState {
  isOpen: boolean;
  packTitle: string;
  roundIndex: number;
  totalRounds: number;
  currentPuzzle?: PuzzleItem;
  teacherPrompt: string;
  liveTheme: StageThemeId;
  showClue: boolean;
  roundSolved: boolean;
  isInputLocked: boolean;
  remainingHintCount: number;
  isLettersView: boolean;
  teams: HostMenuTeamItem[];
  activeTeamIndex: number;
  requireSpin: boolean;
  freeVowels?: boolean;
  vowelCost?: number;
  soundEnabled: boolean;
  isFullscreen: boolean;
  isDraggingJson: boolean;
  loadNotice: HostMenuLoadNotice | null;
  isSpinning?: boolean;
  isSplitScreen?: boolean;
  tvConnected?: boolean;
}

export interface HostMenuOverlayCallbacks {
  onToggleOpen: () => void;
  onClose: () => void;
  onSelectTheme: (theme: StageThemeId) => void;
  onPreviousRound: () => void;
  onNextRound: () => void;
  onAwardSolve: () => void;
  onRevealHintLetter: () => void;
  onToggleClue: () => void;
  onToggleStageView: () => void;
  onSelectTeam: (teamIndex: number) => void;
  onAdjustTeamScore: (teamIndex: number, delta: number) => void;
  onResetScores: () => void;
  onToggleRequireSpin: () => void;
  onToggleFreeVowels?: () => void;
  onToggleSound: () => void;
  onToggleFullscreen: () => void;
  onOpenJsonPicker: () => void;
  onBackToCreate: () => void;
  onOpenTutorial?: () => void;
  onIncorrectGuess?: () => void;
  onRevealAnswer?: () => void;
  onToggleSplitScreen?: () => void;
  onOpenTvTab?: () => void;
  onCopyTvUrl?: () => void;
}

type TextStyle = Phaser.Types.GameObjects.Text.TextStyle;
type OverOutEventHandler = (
  pointer: Phaser.Input.Pointer,
  event: Phaser.Types.Input.EventData
) => void;

type InputEventHandler = (
  pointer: Phaser.Input.Pointer,
  localX: number,
  localY: number,
  event: Phaser.Types.Input.EventData
) => void;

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

const FONT_DISPLAY = 'Fredoka, system-ui, sans-serif';
const FONT_BODY = '"Plus Jakarta Sans", system-ui, sans-serif';
const FONT_MONO = '"JetBrains Mono", monospace';
const GOLD = '#FACC15';
const THEME_IDS = Object.keys(STAGE_THEMES) as StageThemeId[];

function closedState(): HostMenuOverlayState {
  return {
    isOpen: false,
    packTitle: '',
    roundIndex: 0,
    totalRounds: 0,
    teacherPrompt: '',
    liveTheme: 'carnival',
    showClue: false,
    roundSolved: false,
    isInputLocked: false,
    remainingHintCount: 0,
    isLettersView: false,
    teams: [],
    activeTeamIndex: 0,
    requireSpin: true,
    freeVowels: false,
    vowelCost: 150,
    soundEnabled: true,
    isFullscreen: false,
    isDraggingJson: false,
    loadNotice: null,
  };
}

function hexToNum(hex: string): number {
  const parsed = parseInt(hex.replace('#', ''), 16);
  return Number.isNaN(parsed) ? 0x3b82f6 : parsed;
}

function noticeKey(notice: HostMenuLoadNotice | null): string {
  return notice ? `${notice.type}:${notice.text}` : '';
}

function lighten(hex: number): number {
  const r = Math.min(255, ((hex >> 16) & 0xff) + 22);
  const g = Math.min(255, ((hex >> 8) & 0xff) + 22);
  const b = Math.min(255, (hex & 0xff) + 22);
  return (r << 16) | (g << 8) | b;
}

export class HostMenuOverlay {
  private readonly scene: Phaser.Scene;
  private readonly callbacks: HostMenuOverlayCallbacks;
  private state: HostMenuOverlayState = closedState();
  private cornerButton?: Phaser.GameObjects.Container;
  private cornerTooltip?: Phaser.GameObjects.Container;
  private dimmer?: Phaser.GameObjects.Rectangle;
  private modalContainer?: Phaser.GameObjects.Container;
  private dragContainer?: Phaser.GameObjects.Container;
  private toastContainer?: Phaser.GameObjects.Container;
  private modalMounted = false;
  private dragMounted = false;
  private toastMounted = false;
  private modalTransition = 0;
  private dragTransition = 0;
  private toastTransition = 0;
  private toastKey = '';
  private toastDismissedKey = '';
  private toastTimer?: Phaser.Time.TimerEvent;
  private destroyed = false;

  private readonly stopInput = (...args: unknown[]) => {
    const maybeEvent = args[args.length - 1] as { stopPropagation?: () => void } | undefined;
    maybeEvent?.stopPropagation?.();
  };

  constructor(scene: Phaser.Scene, callbacks: HostMenuOverlayCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;

    this.buildCornerButton();

    this.dimmer = this.scene.add
      .rectangle(640, 360, 1280, 720, 0x020617, 0.72)
      .setDepth(60)
      .setVisible(false);
    this.dimmer.setInteractive({ useHandCursor: true });
    this.dimmer.on('pointerdown', ((_pointer, _x, _y, event) => {
      event?.stopPropagation?.();
      if (this.state.isOpen) this.callbacks.onClose();
    }) as InputEventHandler);
    this.dimmer.on('pointerup', this.stopInput);
    this.dimmer.on('pointerover', this.stopInput);
    this.dimmer.on('pointerout', this.stopInput);
    if (this.dimmer.input) this.dimmer.input.enabled = false;

    // The container persists, but its private children exist only while open.
    this.modalContainer = this.scene.add
      .container(640, 360)
      .setDepth(65)
      .setVisible(false);
    this.dragContainer = this.scene.add
      .container(640, 360)
      .setDepth(75)
      .setVisible(false);
    this.toastContainer = this.scene.add
      .container(640, 676)
      .setDepth(78)
      .setVisible(false);
  }

  public sync(next: HostMenuOverlayState) {
    if (this.destroyed) return;
    const previous = this.state;
    this.state = { ...next, teams: next.teams.map((team) => ({ ...team })) };

    if (previous.isOpen !== next.isOpen) {
      if (next.isOpen) {
        this.openModal();
      } else {
        this.closeModal();
      }
    } else if (next.isOpen) {
      // Re-render contents without touching the entrance transform or alpha.
      this.rebuildModal();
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

  public setCornerButtonVisible(visible: boolean) {
    if (this.destroyed || !this.cornerButton) return;
    this.cornerButton.setVisible(visible);
    if (!visible) {
      this.cornerTooltip?.setVisible(false);
    }
    this.cornerButton.list.forEach((child) => {
      if (child.input) child.input.enabled = visible;
    });
  }

  public destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.modalTransition += 1;
    this.dragTransition += 1;
    this.toastTransition += 1;
    if (this.toastTimer) {
      this.toastTimer.remove(false);
      this.toastTimer = undefined;
    }

    const roots = [
      this.cornerButton,
      this.cornerTooltip,
      this.modalContainer,
      this.dragContainer,
      this.toastContainer,
    ];
    roots.forEach((root) => {
      if (!root) return;
      this.scene.tweens.killTweensOf(root);
      root.removeAll(true);
      root.destroy();
    });
    if (this.dimmer) {
      this.scene.tweens.killTweensOf(this.dimmer);
      this.dimmer.destroy();
    }
    this.cornerButton = undefined;
    this.cornerTooltip = undefined;
    this.dimmer = undefined;
    this.modalContainer = undefined;
    this.dragContainer = undefined;
    this.toastContainer = undefined;
  }

  private prefersReducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    );
  }

  private addText(
    x: number,
    y: number,
    text: string | string[],
    style: TextStyle = {}
  ): Phaser.GameObjects.Text {
    return this.scene.add.text(x, y, text, {
      ...style,
      resolution: STAGE_RENDER_SCALE,
    });
  }

  private addTextTo(
    parent: Phaser.GameObjects.Container,
    x: number,
    y: number,
    text: string | string[],
    style: TextStyle,
    originX = 0,
    originY = 0.5
  ): Phaser.GameObjects.Text {
    const object = this.addText(x, y, text, style).setOrigin(originX, originY);
    parent.add(object);
    return object;
  }

  private fitTextToBox(
    text: Phaser.GameObjects.Text,
    maxWidth: number,
    maxHeight = Number.POSITIVE_INFINITY
  ) {
    const scale = Math.min(
      1,
      maxWidth / Math.max(1, text.width),
      maxHeight / Math.max(1, text.height)
    );
    if (scale < 1) text.setScale(scale);
  }

  private buildCornerButton() {
    const button = this.scene.add.container(38, 34).setDepth(50);
    const badge = this.scene.add.graphics();
    badge.fillStyle(0x020617, 0.35);
    badge.fillRoundedRect(-20, -19, 44, 44, 12);
    badge.fillStyle(0x0f172a, 0.88);
    badge.fillRoundedRect(-22, -22, 44, 44, 12);
    badge.lineStyle(2, 0xfacc15, 0.9);
    badge.strokeRoundedRect(-22, -22, 44, 44, 12);
    badge.lineStyle(1, 0xffffff, 0.55);
    badge.strokeRoundedRect(-19, -19, 38, 38, 9);
    badge.fillStyle(0xfacc15, 1);
    badge.fillRoundedRect(-12, -10, 24, 4, 2);
    badge.fillRoundedRect(-12, -2, 24, 4, 2);
    badge.fillRoundedRect(-12, 6, 24, 4, 2);

    const hit = this.scene.add.rectangle(0, 0, 44, 44, 0xffffff, 0.001);
    hit.setInteractive({ useHandCursor: true });
    hit.on('pointerover', ((_pointer, event) => {
      event?.stopPropagation?.();
      this.cornerTooltip?.setVisible(true);
      this.scene.tweens.killTweensOf(button);
      this.scene.tweens.add({
        targets: button,
        scale: 1.08,
        duration: 120,
        ease: 'Back.easeOut',
      });
    }) as OverOutEventHandler);
    hit.on('pointerout', ((_pointer, event) => {
      event?.stopPropagation?.();
      this.cornerTooltip?.setVisible(false);
      this.scene.tweens.killTweensOf(button);
      this.scene.tweens.add({
        targets: button,
        scale: 1,
        duration: 140,
        ease: 'Quad.easeOut',
      });
    }) as OverOutEventHandler);
    hit.on('pointerdown', ((_pointer, _x, _y, event) => {
      event?.stopPropagation?.();
      this.scene.tweens.killTweensOf(button);
      this.scene.tweens.add({
        targets: button,
        scale: 0.93,
        duration: 70,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
      this.callbacks.onToggleOpen();
    }) as InputEventHandler);
    hit.on('pointerup', this.stopInput);
    button.add([badge, hit]);
    this.cornerButton = button;

    const tooltip = this.scene.add.container(86, 34).setDepth(51).setVisible(false);
    const tooltipBg = this.scene.add.graphics();
    tooltipBg.fillStyle(0x0f172a, 0.94);
    tooltipBg.fillRoundedRect(0, -14, 72, 28, 14);
    tooltipBg.lineStyle(1.5, 0xffffff, 0.55);
    tooltipBg.strokeRoundedRect(0, -14, 72, 28, 14);
    const tooltipText = this.addText(36, 0, 'MENU', {
      fontFamily: FONT_BODY,
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#F8FAFC',
    }).setOrigin(0.5);
    tooltip.add([tooltipBg, tooltipText]);
    this.cornerTooltip = tooltip;
  }

  private openModal() {
    const modal = this.modalContainer;
    if (!modal) return;
    const token = ++this.modalTransition;
    this.scene.tweens.killTweensOf(modal);
    if (this.dimmer) this.scene.tweens.killTweensOf(this.dimmer);
    this.cornerTooltip?.setVisible(false);
    this.rebuildModal();
    modal.setVisible(true);
    if (this.dimmer) {
      this.dimmer.setVisible(true);
      if (this.dimmer.input) this.dimmer.input.enabled = true;
    }

    if (this.prefersReducedMotion()) {
      modal.setScale(1).setAlpha(1);
      this.dimmer?.setAlpha(0.72);
      return;
    }

    modal.setScale(0.9).setAlpha(0);
    this.dimmer?.setAlpha(0);
    this.scene.tweens.add({
      targets: modal,
      scale: 1,
      alpha: 1,
      duration: 240,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (token === this.modalTransition && this.state.isOpen) {
          modal.setScale(1).setAlpha(1);
        }
      },
    });
    if (this.dimmer) {
      this.scene.tweens.add({
        targets: this.dimmer,
        alpha: 0.72,
        duration: 180,
        ease: 'Quad.easeOut',
      });
    }
  }

  private closeModal() {
    const modal = this.modalContainer;
    if (!modal) return;
    const token = ++this.modalTransition;
    this.scene.tweens.killTweensOf(modal);
    if (this.dimmer) this.scene.tweens.killTweensOf(this.dimmer);
    this.cornerTooltip?.setVisible(false);
    this.setContainerInputEnabled(modal, false);

    const finish = () => {
      if (token !== this.modalTransition || this.state.isOpen) return;
      modal.removeAll(true);
      modal.setVisible(false).setAlpha(0).setScale(0.9);
      this.modalMounted = false;
      if (this.dimmer) {
        this.dimmer.setVisible(false).setAlpha(0);
        if (this.dimmer.input) this.dimmer.input.enabled = false;
      }
    };

    if (!this.modalMounted || this.prefersReducedMotion()) {
      finish();
      return;
    }
    this.scene.tweens.add({
      targets: modal,
      scale: 0.94,
      alpha: 0,
      duration: 160,
      ease: 'Quad.easeIn',
      onComplete: finish,
    });
    if (this.dimmer) {
      this.scene.tweens.add({
        targets: this.dimmer,
        alpha: 0,
        duration: 160,
        ease: 'Quad.easeIn',
      });
    }
  }

  private setContainerInputEnabled(
    container: Phaser.GameObjects.Container,
    enabled: boolean
  ) {
    container.list.forEach((child) => {
      if (child.input) child.input.enabled = enabled;
      if (child instanceof Phaser.GameObjects.Container) {
        this.setContainerInputEnabled(child, enabled);
      }
    });
  }

  private rebuildModal() {
    const modal = this.modalContainer;
    if (!modal || !this.state.isOpen) return;
    modal.removeAll(true);
    this.modalMounted = true;
    this.buildModalContent(modal);
  }

  private renderDragOverlay() {
    const container = this.dragContainer;
    if (!container) return;
    const token = ++this.dragTransition;
    this.scene.tweens.killTweensOf(container);

    if (this.state.isDraggingJson) {
      if (!this.dragMounted) {
        container.removeAll(true);
        this.buildDragContent(container);
        this.dragMounted = true;
      }
      container.setVisible(true);
      if (this.prefersReducedMotion()) {
        container.setAlpha(1);
      } else {
        container.setAlpha(0);
        this.scene.tweens.add({
          targets: container,
          alpha: 1,
          duration: 140,
          ease: 'Quad.easeOut',
        });
      }
      return;
    }

    const finish = () => {
      if (token !== this.dragTransition || this.state.isDraggingJson) return;
      container.removeAll(true);
      this.dragMounted = false;
      container.setVisible(false).setAlpha(0);
    };
    if (!this.dragMounted || this.prefersReducedMotion()) {
      finish();
      return;
    }
    this.scene.tweens.add({
      targets: container,
      alpha: 0,
      duration: 120,
      ease: 'Quad.easeIn',
      onComplete: finish,
    });
  }

  private buildDragContent(container: Phaser.GameObjects.Container) {
    const backdrop = this.scene.add.rectangle(0, 0, 1280, 720, 0x020617, 0.78);
    container.add(backdrop);

    const card = this.scene.add.graphics();
    card.fillStyle(0x451a03, 0.96);
    card.fillRoundedRect(-310, -60, 620, 120, 22);
    card.lineStyle(3, 0xfacc15, 1);
    card.strokeRoundedRect(-310, -60, 620, 120, 22);
    card.lineStyle(1.5, 0xfde68a, 0.65);
    card.strokeRoundedRect(-298, -48, 596, 96, 16);
    container.add(card);

    const label = this.addTextTo(
      container,
      0,
      0,
      'Drop your .json game pack anywhere to load!',
      {
        fontFamily: FONT_DISPLAY,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#FDE68A',
        align: 'center',
        wordWrap: { width: 560, useAdvancedWrap: true },
      },
      0.5,
      0.5
    );
    this.fitTextToBox(label, 560, 88);

    const hit = this.scene.add.rectangle(0, 0, 1280, 720, 0xffffff, 0.001);
    hit.setInteractive({ useHandCursor: true });
    hit.on('pointerdown', this.stopInput);
    hit.on('pointerup', this.stopInput);
    hit.on('pointerover', this.stopInput);
    hit.on('pointerout', this.stopInput);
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
    this.scene.tweens.killTweensOf(container);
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
      if (!this.toastMounted || this.prefersReducedMotion()) {
        finish();
        return;
      }
      this.scene.tweens.add({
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
    if (this.prefersReducedMotion()) {
      container.setAlpha(1);
    } else {
      container.setAlpha(0);
      this.scene.tweens.add({
        targets: container,
        alpha: 1,
        duration: 180,
        ease: 'Quad.easeOut',
      });
    }

    this.toastTimer = this.scene.time.delayedCall(4000, () => {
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
    const width = Math.min(920, Math.max(380, notice.text.length * 8 + 72));
    const height = 56;
    const bg = this.scene.add.graphics();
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
    this.fitTextToBox(text, width - 64, 42);
  }

  private buildModalContent(container: Phaser.GameObjects.Container) {
    const panelW = 1040;
    const panelH = 620;
    const panel = this.scene.add.graphics();
    panel.fillStyle(0x0b1222, 0.98);
    panel.fillRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 24);
    panel.lineStyle(3, 0xfacc15, 0.92);
    panel.strokeRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 24);
    panel.lineStyle(1, 0xffffff, 0.16);
    panel.strokeRoundedRect(-panelW / 2 + 7, -panelH / 2 + 7, panelW - 14, panelH - 14, 19);
    container.add(panel);

    // This hit-blocker deliberately precedes every modal button.
    const panelHit = this.scene.add.rectangle(0, 0, panelW, panelH, 0xffffff, 0.001);
    panelHit.setInteractive();
    panelHit.on('pointerdown', this.stopInput);
    panelHit.on('pointerup', this.stopInput);
    panelHit.on('pointerover', this.stopInput);
    panelHit.on('pointerout', this.stopInput);
    container.add(panelHit);

    this.addTextTo(
      container,
      -488,
      -278,
      'TEACHER HOST MENU',
      {
        fontFamily: FONT_DISPLAY,
        fontSize: '25px',
        fontStyle: 'bold',
        color: '#FFFFFF',
      },
      0,
      0.5
    );
    const subtitle = this.addTextTo(
      container,
      -488,
      -249,
      `${this.state.packTitle}  •  Round ${this.state.roundIndex + 1} of ${this.state.totalRounds}`,
      {
        fontFamily: FONT_BODY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#94A3B8',
      },
      0,
      0.5
    );
    this.fitTextToBox(subtitle, 740, 20);

    this.addButton(container, 408, -264, 160, 36, '✕ CLOSE (Esc)', {
      onClick: () => this.callbacks.onClose(),
      fill: 0x334155,
      border: 0x94a3b8,
      textColor: '#F8FAFC',
      fontSize: 12,
      radius: 10,
    });

    const divider = this.scene.add.graphics();
    divider.lineStyle(1.5, 0x334155, 0.9);
    divider.beginPath();
    divider.moveTo(-488, -226);
    divider.lineTo(488, -226);
    divider.moveTo(0, -212);
    divider.lineTo(0, 290);
    divider.strokePath();
    container.add(divider);

    this.buildLeftColumn(container);
    this.buildRightColumn(container);
  }

  private addSectionCard(
    container: Phaser.GameObjects.Container,
    x: number,
    y: number,
    w: number,
    h: number,
    fill = 0x111c33,
    border = 0x293548
  ) {
    const g = this.scene.add.graphics();
    g.fillStyle(fill, 0.92);
    g.fillRoundedRect(x, y, w, h, 14);
    g.lineStyle(1.5, border, 0.9);
    g.strokeRoundedRect(x, y, w, h, 14);
    container.add(g);
  }

  private buildLeftColumn(container: Phaser.GameObjects.Container) {
    const left = -488;
    const width = 468;
    const state = this.state;

    // 1. Secret Answer Plaque (y: -212..-76)
    const answerBg = this.scene.add.graphics();
    answerBg.fillStyle(0x451a03, 0.48);
    answerBg.fillRoundedRect(left, -212, width, 136, 14);
    answerBg.lineStyle(2, 0xfacc15, 0.85);
    answerBg.strokeRoundedRect(left, -212, width, 136, 14);
    container.add(answerBg);

    this.addTextTo(
      container,
      left + 16,
      -193,
      'HOST ONLY — PUZZLE ANSWER',
      {
        fontFamily: FONT_BODY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#FDE68A',
      },
      0,
      0.5
    );

    const category = (state.currentPuzzle?.category || 'No category').toUpperCase();
    const categoryW = Math.min(200, Math.max(100, category.length * 7 + 22));
    const catRight = left + width - 14;
    const categoryBg = this.scene.add.graphics();
    categoryBg.fillStyle(0x1e293b, 1);
    categoryBg.fillRoundedRect(catRight - categoryW, -204, categoryW, 22, 11);
    categoryBg.lineStyle(1, 0x64748b, 0.9);
    categoryBg.strokeRoundedRect(catRight - categoryW, -204, categoryW, 22, 11);
    container.add(categoryBg);
    const categoryText = this.addTextTo(
      container,
      catRight - categoryW / 2,
      -193,
      category,
      {
        fontFamily: FONT_BODY,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#E2E8F0',
        align: 'center',
      },
      0.5,
      0.5
    );
    this.fitTextToBox(categoryText, categoryW - 14, 18);

    const phrase = this.addTextTo(
      container,
      left + 16,
      -168,
      state.currentPuzzle?.phrase ?? 'No puzzle loaded.',
      {
        fontFamily: FONT_MONO,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#FFFFFF',
        align: 'left',
        wordWrap: { width: width - 32, useAdvancedWrap: true },
      },
      0,
      0
    );
    this.fitTextToBox(phrase, width - 32, 46);

    const prompt = this.addTextTo(
      container,
      left + 16,
      -114,
      state.teacherPrompt,
      {
        fontFamily: FONT_BODY,
        fontSize: '11px',
        color: '#FDE68A',
        align: 'left',
        wordWrap: { width: width - 32, useAdvancedWrap: true },
      },
      0,
      0
    );
    this.fitTextToBox(prompt, width - 32, 30);

    // 2. Round Controls Card (y: -64..164)
    this.addSectionCard(container, left, -64, width, 228);
    this.addTextTo(
      container,
      left + 14,
      -46,
      'ROUND CONTROLS',
      {
        fontFamily: FONT_BODY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#94A3B8',
      },
      0,
      0.5
    );

    const innerLeft = left + 14;
    const innerW = width - 28; // 440
    const halfW = 214;
    const leftButtonX = innerLeft + halfW / 2;
    const rightButtonX = innerLeft + innerW - halfW / 2;

    this.addButton(container, leftButtonX, -14, halfW, 34, '← Prev Round', {
      onClick: () => this.callbacks.onPreviousRound(),
      disabled: state.roundIndex <= 0,
      fill: 0x334155,
      border: 0x64748b,
      fontSize: 12,
    });
    this.addButton(container, rightButtonX, -14, halfW, 34, 'Next Round →', {
      onClick: () => this.callbacks.onNextRound(),
      disabled: state.roundIndex >= state.totalRounds - 1,
      fill: 0x4f46e5,
      border: 0xa5b4fc,
      fontSize: 12,
    });

    this.addButton(container, leftButtonX, 30, halfW, 38, '✓ Correctly Guessed (+500)', {
      onClick: () => this.callbacks.onAwardSolve(),
      disabled: state.roundSolved,
      fill: 0x10b981,
      border: 0x6ee7b7,
      textColor: '#062F25',
      fontSize: 11,
      fontFamily: FONT_DISPLAY,
    });
    this.addButton(container, rightButtonX, 30, halfW, 38, '✕ Incorrect Guess (-200)', {
      onClick: () => this.callbacks.onIncorrectGuess?.(),
      disabled: state.roundSolved || Boolean(state.isSpinning) || state.isInputLocked,
      fill: 0xe11d48,
      border: 0xfda4af,
      textColor: '#FFF1F2',
      fontSize: 11,
      fontFamily: FONT_DISPLAY,
    });

    this.addButton(
      container,
      leftButtonX,
      76,
      halfW,
      36,
      `Hint Letter (${state.remainingHintCount} left)`,
      {
        onClick: () => this.callbacks.onRevealHintLetter(),
        disabled: state.roundSolved || state.remainingHintCount === 0,
        fill: 0x0369a1,
        border: 0x38bdf8,
        textColor: '#E0F2FE',
        fontSize: 11,
      }
    );
    this.addButton(container, rightButtonX, 76, halfW, 36, 'Reveal Answer (No Pts)', {
      onClick: () => this.callbacks.onRevealAnswer?.(),
      disabled: state.roundSolved,
      fill: 0x92400e,
      border: 0xfbbf24,
      textColor: '#FEF3C7',
      fontSize: 11,
    });

    const viewDisabled = state.isInputLocked || state.roundSolved;
    this.addButton(
      container,
      leftButtonX,
      122,
      halfW,
      34,
      state.showClue ? 'Hide Clue' : 'Show Clue',
      {
        onClick: () => this.callbacks.onToggleClue(),
        disabled: viewDisabled,
        fill: 0x334155,
        border: 0x64748b,
        fontSize: 12,
      }
    );
    this.addButton(
      container,
      rightButtonX,
      122,
      halfW,
      34,
      state.isLettersView ? 'Swing to Wheel (Tab)' : 'Swing to Letters (Tab)',
      {
        onClick: () => this.callbacks.onToggleStageView(),
        disabled: viewDisabled,
        fill: 0x334155,
        border: 0x64748b,
        fontSize: 11,
      }
    );

    // 3. Live Stage Theme Card (y: 176..290)
    this.addSectionCard(container, left, 176, width, 114);
    this.addTextTo(
      container,
      left + 14,
      193,
      'LIVE STAGE THEME',
      {
        fontFamily: FONT_BODY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#94A3B8',
      },
      0,
      0.5
    );

    THEME_IDS.forEach((themeId, index) => {
      const meta = STAGE_THEMES[themeId];
      const active = state.liveTheme === themeId;
      const col = index % 2;
      const row = Math.floor(index / 2);
      this.addButton(
        container,
        col === 0 ? leftButtonX : rightButtonX,
        row === 0 ? 223 : 263,
        halfW,
        34,
        meta.name,
        {
          onClick: () => this.callbacks.onSelectTheme(themeId),
          fill: active ? 0x453512 : 0x1e293b,
          border: active ? 0xfacc15 : 0x475569,
          textColor: active ? '#FDE68A' : '#E2E8F0',
          fontSize: 12,
          swatchColor: meta.accentHex,
          labelOffsetX: 8,
          active,
          radius: 10,
        }
      );
    });
  }

  private buildRightColumn(container: Phaser.GameObjects.Container) {
    const left = 20;
    const width = 468;
    const center = left + width / 2;
    const innerLeft = left + 14;
    const innerW = width - 28; // 440
    const state = this.state;

    // 1. Teams & Live Scores Card (y: -212..6)
    this.addSectionCard(container, left, -212, width, 218);
    this.addTextTo(
      container,
      innerLeft,
      -192,
      'TEAMS (CLICK TO SET TURN)',
      {
        fontFamily: FONT_BODY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#94A3B8',
      },
      0,
      0.5
    );
    this.addButton(container, innerLeft + innerW - 56, -192, 112, 26, 'Reset Scores', {
      onClick: () => this.callbacks.onResetScores(),
      fill: 0x334155,
      border: 0x64748b,
      fontSize: 10,
      radius: 8,
    });

    const teams = state.teams.slice(0, 4);
    if (teams.length === 0) {
      this.addTextTo(
        container,
        center,
        -96,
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
    }

    teams.forEach((team, index) => {
      const active = index === state.activeTeamIndex;
      const row = this.scene.add.container(center, -150 + index * 42);
      const rowBg = this.scene.add.graphics();
      rowBg.fillStyle(active ? 0x1e293b : 0x0f172a, 0.96);
      rowBg.fillRoundedRect(-220, -18, 440, 36, 9);
      rowBg.lineStyle(active ? 2.5 : 1.5, active ? 0xfacc15 : 0x334155, 1);
      rowBg.strokeRoundedRect(-220, -18, 440, 36, 9);
      row.add(rowBg);

      const dot = this.scene.add.circle(-202, 0, 7, hexToNum(team.color), 1);
      dot.setStrokeStyle(1.5, 0xffffff, 0.65);
      row.add(dot);

      const name = this.addTextTo(
        row,
        -188,
        0,
        team.name,
        {
          fontFamily: FONT_DISPLAY,
          fontSize: '14px',
          fontStyle: 'bold',
          color: active ? '#FDE68A' : '#FFFFFF',
        },
        0,
        0.5
      );
      this.fitTextToBox(name, active ? 136 : 204, 22);

      if (active) {
        const turnBg = this.scene.add.graphics();
        turnBg.fillStyle(0xfacc15, 1);
        turnBg.fillRoundedRect(-36, -11, 48, 22, 11);
        turnBg.lineStyle(1, 0xfde68a, 1);
        turnBg.strokeRoundedRect(-36, -11, 48, 22, 11);
        row.add(turnBg);
        this.addTextTo(
          row,
          -12,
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

      const selectHit = this.scene.add.rectangle(-96, 0, 248, 36, 0xffffff, 0.001);
      selectHit.setInteractive({ useHandCursor: true });
      selectHit.on('pointerover', ((_pointer, event) => {
        event?.stopPropagation?.();
        this.scene.tweens.killTweensOf(row);
        this.scene.tweens.add({
          targets: row,
          scale: 1.015,
          duration: 100,
          ease: 'Quad.easeOut',
        });
      }) as OverOutEventHandler);
      selectHit.on('pointerout', ((_pointer, event) => {
        event?.stopPropagation?.();
        this.scene.tweens.killTweensOf(row);
        this.scene.tweens.add({
          targets: row,
          scale: 1,
          duration: 120,
          ease: 'Quad.easeOut',
        });
      }) as OverOutEventHandler);
      selectHit.on('pointerdown', ((_pointer, _x, _y, event) => {
        event?.stopPropagation?.();
        this.scene.tweens.killTweensOf(row);
        this.scene.tweens.add({
          targets: row,
          scale: 0.98,
          duration: 70,
          yoyo: true,
          ease: 'Quad.easeOut',
        });
        this.callbacks.onSelectTeam(index);
      }) as InputEventHandler);
      selectHit.on('pointerup', this.stopInput);
      row.add(selectHit);

      const score = this.addTextTo(
        row,
        72,
        0,
        team.score.toLocaleString('en-US'),
        {
          fontFamily: FONT_MONO,
          fontSize: '14px',
          fontStyle: 'bold',
          color: GOLD,
          align: 'center',
        },
        0.5,
        0.5
      );
      this.fitTextToBox(score, 64, 22);

      this.addButton(row, 136, 0, 52, 24, '-100', {
        onClick: () => this.callbacks.onAdjustTeamScore(index, -100),
        fill: 0x334155,
        border: 0x64748b,
        textColor: '#E2E8F0',
        fontSize: 10,
        fontFamily: FONT_MONO,
        radius: 7,
      });
      this.addButton(row, 194, 0, 52, 24, '+100', {
        onClick: () => this.callbacks.onAdjustTeamScore(index, 100),
        fill: 0x334155,
        border: 0x64748b,
        textColor: GOLD,
        fontSize: 10,
        fontFamily: FONT_MONO,
        radius: 7,
      });
      container.add(row);
    });

    // 2. Presenter & Dual-Screen Card (y: 18..96)
    this.addSectionCard(container, left, 18, width, 78);
    this.addTextTo(
      container,
      innerLeft,
      36,
      'PRESENTER & DUAL-SCREEN',
      {
        fontFamily: FONT_BODY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#94A3B8',
      },
      0,
      0.5
    );
    this.addTextTo(
      container,
      innerLeft + innerW,
      36,
      state.tvConnected ? '● TV Connected' : '○ Single Screen',
      {
        fontFamily: FONT_BODY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: state.tvConnected ? '#4ADE80' : '#94A3B8',
        align: 'right',
      },
      1,
      0.5
    );
    // 3 evenly spaced buttons across 440px: 141 + 8 + 142 + 8 + 141 = 440
    this.addButton(
      container,
      innerLeft + 70.5,
      69,
      141,
      34,
      state.isSplitScreen ? 'Exit Split-Screen' : 'Split-Screen',
      {
        onClick: () => this.callbacks.onToggleSplitScreen?.(),
        fill: 0x4f46e5,
        border: 0xa5b4fc,
        textColor: '#FFFFFF',
        fontSize: 11,
        radius: 9,
      }
    );
    this.addButton(container, innerLeft + 149 + 71, 69, 142, 34, 'Open TV Tab ↗', {
      onClick: () => this.callbacks.onOpenTvTab?.(),
      fill: 0x0f766e,
      border: 0x5eead4,
      textColor: '#CCFBF1',
      fontSize: 11,
      radius: 9,
    });
    this.addButton(container, innerLeft + 299 + 70.5, 69, 141, 34, 'Copy TV Link', {
      onClick: () => this.callbacks.onCopyTvUrl?.(),
      fill: 0x334155,
      border: 0x64748b,
      textColor: '#F8FAFC',
      fontSize: 11,
      radius: 9,
    });

    // 3. Settings & Audio Card (y: 108..220) — spacious 2x2 grid
    this.addSectionCard(container, left, 108, width, 112);
    this.addTextTo(
      container,
      innerLeft,
      125,
      'SETTINGS & AUDIO',
      {
        fontFamily: FONT_BODY,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#94A3B8',
      },
      0,
      0.5
    );
    this.addTextTo(
      container,
      innerLeft + innerW,
      125,
      'Space Spin · A-Z Letter · Tab Swap',
      {
        fontFamily: FONT_MONO,
        fontSize: '9px',
        color: '#64748B',
        align: 'right',
      },
      1,
      0.5
    );

    const halfW = 214;
    const col1X = innerLeft + halfW / 2;
    const col2X = innerLeft + innerW - halfW / 2;
    const freeVowels = state.freeVowels ?? false;
    const vowelCost = state.vowelCost ?? 150;

    this.addButton(
      container,
      col1X,
      155,
      halfW,
      34,
      `Require Spin: ${state.requireSpin ? 'ON' : 'OFF'}`,
      {
        onClick: () => this.callbacks.onToggleRequireSpin(),
        fill: state.requireSpin ? 0x453512 : 0x1e293b,
        border: state.requireSpin ? 0xfacc15 : 0x475569,
        textColor: state.requireSpin ? '#FDE68A' : '#E2E8F0',
        fontSize: 11,
        active: state.requireSpin,
        radius: 9,
      }
    );
    this.addButton(
      container,
      col2X,
      155,
      halfW,
      34,
      freeVowels ? 'Vowels: FREE' : `Vowels: -${vowelCost} PTS`,
      {
        onClick: () => this.callbacks.onToggleFreeVowels?.(),
        fill: freeVowels ? 0x065f46 : 0x453512,
        border: freeVowels ? 0x34d399 : 0xfacc15,
        textColor: freeVowels ? '#6EE7B7' : '#FDE68A',
        fontSize: 11,
        active: !freeVowels,
        radius: 9,
      }
    );
    this.addButton(
      container,
      col1X,
      195,
      halfW,
      34,
      `Sound Effects: ${state.soundEnabled ? 'ON' : 'OFF'}`,
      {
        onClick: () => this.callbacks.onToggleSound(),
        fill: 0x334155,
        border: 0x64748b,
        fontSize: 11,
        radius: 9,
      }
    );
    this.addButton(
      container,
      col2X,
      195,
      halfW,
      34,
      state.isFullscreen ? 'Exit Fullscreen' : 'Fullscreen TV',
      {
        onClick: () => this.callbacks.onToggleFullscreen(),
        fill: 0x334155,
        border: 0x64748b,
        fontSize: 11,
        radius: 9,
      }
    );

    // 4. Pack & Navigation Footer (y: 232..290) — 3 balanced buttons (140px * 3 + 10px * 2 = 440px)
    const footBtnW = 140;
    const footGap = 10;
    this.addButton(container, innerLeft + footBtnW / 2, 251, footBtnW, 38, 'Load .json', {
      onClick: () => this.callbacks.onOpenJsonPicker(),
      fill: 0x4f46e5,
      border: 0xa5b4fc,
      textColor: '#FFFFFF',
      fontSize: 12,
      radius: 10,
    });
    this.addButton(
      container,
      innerLeft + footBtnW + footGap + footBtnW / 2,
      251,
      footBtnW,
      38,
      'Tutorial & Demo',
      {
        onClick: () => this.callbacks.onOpenTutorial?.(),
        fill: 0xb45309,
        border: 0xfacc15,
        textColor: '#FEF3C7',
        fontSize: 12,
        radius: 10,
      }
    );
    this.addButton(
      container,
      innerLeft + innerW - footBtnW / 2,
      251,
      footBtnW,
      38,
      'Create Mode',
      {
        onClick: () => this.callbacks.onBackToCreate(),
        fill: 0x334155,
        border: 0x64748b,
        textColor: '#F1F5F9',
        fontSize: 12,
        radius: 10,
      }
    );
    const caption = this.addTextTo(
      container,
      center,
      282,
      'Tip: You can also drag & drop any .json pack directly onto the TV stage',
      {
        fontFamily: FONT_BODY,
        fontSize: '10px',
        color: '#64748B',
        align: 'center',
      },
      0.5,
      0.5
    );
    this.fitTextToBox(caption, 460, 16);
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
    const button = this.scene.add.container(x, y);
    const bg = this.scene.add.graphics();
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
      const swatch = this.scene.add.circle(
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
    this.fitTextToBox(text, width - (options.swatchColor ? 48 : 14), height - 8);
    button.add(text);

    if (options.disabled) {
      button.setAlpha(0.42);
      parent.add(button);
      return button;
    }

    const hit = this.scene.add.rectangle(0, 0, width, height, 0xffffff, 0.001);
    hit.setInteractive({ useHandCursor: true });
    hit.on('pointerover', ((_pointer, event) => {
      event?.stopPropagation?.();
      drawFace(true);
      this.scene.tweens.killTweensOf(button);
      this.scene.tweens.add({
        targets: button,
        scale: 1.045,
        duration: 100,
        ease: 'Quad.easeOut',
      });
    }) as OverOutEventHandler);
    hit.on('pointerout', ((_pointer, event) => {
      event?.stopPropagation?.();
      drawFace(false);
      this.scene.tweens.killTweensOf(button);
      this.scene.tweens.add({
        targets: button,
        scale: 1,
        duration: 120,
        ease: 'Quad.easeOut',
      });
    }) as OverOutEventHandler);
    hit.on('pointerdown', ((_pointer, _x, _y, event) => {
      event?.stopPropagation?.();
      this.scene.tweens.killTweensOf(button);
      this.scene.tweens.add({
        targets: button,
        scale: 0.94,
        duration: 70,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
      options.onClick();
    }) as InputEventHandler);
    hit.on('pointerup', this.stopInput);
    button.add(hit);
    parent.add(button);
    return button;
  }
}
