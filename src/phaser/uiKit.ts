/**
 * Shared Phaser primitives.
 *
 * ClassroomWheelScene, HostConsoleScene and HostMenuOverlay each grew their own
 * copy of the helpers below: colour maths, the HiDPI text factory, the
 * fit-to-box scaler, the "is the teacher typing?" pointer guard, the reduced
 * motion probe, teardown and the rounded-rect button. Keeping one
 * implementation here keeps the scenes about game rules instead of pixels.
 *
 * The module deliberately imports nothing at runtime. Every Phaser reference
 * below is a type reference, so the helpers can also run under jsdom (or any
 * future non-Phaser consumer) without pulling the engine into the bundle.
 */

export const PHASER_FONTS = {
  display: 'Fredoka, system-ui, sans-serif',
  sans: 'Plus Jakarta Sans, system-ui, sans-serif',
  mono: 'JetBrains Mono, ui-monospace, monospace',
} as const;

export type PhaserFontFamily = (typeof PHASER_FONTS)[keyof typeof PHASER_FONTS];

export type TextStyle = Phaser.Types.GameObjects.Text.TextStyle;

export type PhaserOverOutEventHandler = (
  pointer: Phaser.Input.Pointer,
  event: Phaser.Types.Input.EventData
) => void;

export type PhaserInputEventHandler = (
  pointer: Phaser.Input.Pointer,
  localX: number,
  localY: number,
  event: Phaser.Types.Input.EventData
) => void;

const DEFAULT_COLOR = 0x3b82f6;
const DEFAULT_RENDER_SCALE = 2;
const LOW_CORE_RENDER_CAP = 1.5;
const LOW_CORE_THRESHOLD = 4;
const HEX_PATTERN = /^#?([0-9a-f]{6})$/i;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const REDUCED_MOTION_ATTRIBUTE = 'data-reduced-motion';
const EDITABLE_SELECTOR = [
  'input',
  'textarea',
  'select',
  'button',
  'a',
  '[role="button"]',
  '[contenteditable="true"]',
  '[contenteditable=""]',
].join(', ');
const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A']);

function clampColor(color: number): number {
  if (!Number.isFinite(color)) return DEFAULT_COLOR;
  return Math.min(0xffffff, Math.max(0, Math.round(color)));
}

/** Safely parses `#RRGGBB` / `RRGGBB` into a 24-bit integer. */
export function hexToNum(hex: string, fallback: number = DEFAULT_COLOR): number {
  const safeFallback = clampColor(fallback);
  if (typeof hex !== 'string') return safeFallback;

  const match = HEX_PATTERN.exec(hex.trim());
  if (!match) return safeFallback;

  const parsed = Number.parseInt(match[1], 16);
  return Number.isFinite(parsed) ? parsed : safeFallback;
}

/**
 * Lightens a 24-bit RGB colour towards white by `amount` (0 = unchanged,
 * 1 = white). Every channel is clamped to `[0, 255]`.
 */
export function lighten(color: number, amount: number = 0.16): number {
  const base = clampColor(color);
  const ratio = Number.isFinite(amount) ? Math.min(1, Math.max(0, amount)) : 0;
  const mix = (channel: number) => Math.round(channel + (255 - channel) * ratio);

  return (
    (mix((base >> 16) & 0xff) << 16) |
    (mix((base >> 8) & 0xff) << 8) |
    mix(base & 0xff)
  );
}

// ---------------------------------------------------------------------------
// Reduced motion
//
// The OS preference is read once through a single cached MediaQueryList whose
// `change` listener keeps the boolean fresh; the in-app Settings toggle is read
// live from `data-reduced-motion`. Scenes can therefore call this every frame
// without allocating a MediaQueryList or hitting the style engine.
// ---------------------------------------------------------------------------

let osReducedMotionQuery: MediaQueryList | null = null;
let osReducedMotionCached = false;

function getOsReducedMotionQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  if (osReducedMotionQuery) return osReducedMotionQuery;

  try {
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    osReducedMotionCached = Boolean(query?.matches);
    const handleChange = (event: MediaQueryListEvent) => {
      osReducedMotionCached = Boolean(event?.matches);
    };
    if (typeof query?.addEventListener === 'function') {
      query.addEventListener('change', handleChange);
    } else if (typeof query?.addListener === 'function') {
      query.addListener(handleChange);
    }
    osReducedMotionQuery = query;
  } catch {
    osReducedMotionQuery = null;
  }

  return osReducedMotionQuery;
}

export function isReducedMotionPreferred(): boolean {
  if (
    typeof document !== 'undefined' &&
    document.documentElement?.getAttribute(REDUCED_MOTION_ATTRIBUTE) === 'true'
  ) {
    return true;
  }

  return getOsReducedMotionQuery() ? osReducedMotionCached : false;
}

// ---------------------------------------------------------------------------
// Teardown
// ---------------------------------------------------------------------------

/**
 * Drops every timer, kills the tweens still targeting the children and then
 * destroys them. Order matters: a live tween on a destroyed target keeps the
 * tween manager writing into dead objects.
 */
export function destroyChildrenSafely(
  scene: { tweens?: { killTweensOf?: (targets: unknown) => void } } | null | undefined,
  container: { list?: unknown[]; removeAll: (destroyChild?: boolean) => unknown } | null | undefined,
  timers?: Array<{ remove?: (dispatchCallback?: boolean) => void }>
): void {
  if (timers) {
    for (const timer of timers) {
      timer?.remove?.(false);
    }
    timers.length = 0;
  }

  const children = container?.list;
  if (children && children.length > 0) {
    scene?.tweens?.killTweensOf?.(children);
  }

  container?.removeAll(true);
}

// ---------------------------------------------------------------------------
// Input guards
// ---------------------------------------------------------------------------

/**
 * True when the event came from a control that owns the keyboard, so global
 * shortcuts must stay out of the way. `<canvas>` and plain `<div>` return
 * false: the stage keeps its shortcuts there.
 */
export function isEditableEventTarget(target: EventTarget | null | undefined): boolean {
  if (!target || typeof target !== 'object') return false;

  const element = target as {
    tagName?: string;
    closest?: (selector: string) => Element | null;
    isContentEditable?: boolean;
  };

  if (element.isContentEditable === true) return true;

  const tagName = typeof element.tagName === 'string' ? element.tagName.toUpperCase() : '';
  if (EDITABLE_TAGS.has(tagName)) return true;

  if (typeof element.closest !== 'function') return false;

  try {
    return Boolean(element.closest(EDITABLE_SELECTOR));
  } catch {
    return false;
  }
}

/**
 * Stops a Phaser input event from bubbling to the DOM, whichever argument
 * carries the event payload (`stopPhaserEventPropagation(pointer, x, y, event)`).
 */
export function stopPhaserEventPropagation(...args: unknown[]): void {
  for (let index = args.length - 1; index >= 0; index -= 1) {
    const candidate = args[index] as { stopPropagation?: () => void } | null | undefined;
    if (candidate && typeof candidate.stopPropagation === 'function') {
      candidate.stopPropagation();
      return;
    }
  }
}

// ---------------------------------------------------------------------------
// Rendering scale and text
// ---------------------------------------------------------------------------

/**
 * Backing-store scale for the stage canvas. Low-core devices get a cheaper cap
 * so the HiDPI canvas cannot starve the tween loop; every device stays inside
 * `[1, maxScale]` and the result is never NaN.
 */
export function computeAdaptiveRenderScale(maxScale: number = DEFAULT_RENDER_SCALE): number {
  const ceiling = Number.isFinite(maxScale) ? Math.max(1, maxScale) : DEFAULT_RENDER_SCALE;
  const ratio = typeof window === 'undefined' ? 1 : Number(window.devicePixelRatio) || 1;
  const cores = typeof navigator === 'undefined' ? Number.POSITIVE_INFINITY : Number(navigator.hardwareConcurrency);
  const cap =
    Number.isFinite(cores) && cores > 0 && cores <= LOW_CORE_THRESHOLD
      ? Math.min(LOW_CORE_RENDER_CAP, ceiling)
      : ceiling;

  const scale = Math.min(ratio, cap);
  if (!Number.isFinite(scale)) return 1;

  return Math.min(ceiling, Math.max(1, scale));
}

function normalizeTextResolution(resolution: number): number {
  if (!Number.isFinite(resolution)) return DEFAULT_RENDER_SCALE;
  return Math.min(4, Math.max(1, resolution));
}

/** Creates text with a HiDPI texture resolution so it stays crisp when scaled. */
export function addHiDpiText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  style: TextStyle,
  resolution: number
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, {
    ...style,
    resolution: normalizeTextResolution(resolution),
  });
}

/** Shrinks (never grows) a text object so it fits the given box. */
export function fitTextToBox(
  textObj: Phaser.GameObjects.Text,
  maxWidth: number,
  maxHeight: number = Number.POSITIVE_INFINITY
): Phaser.GameObjects.Text {
  const width = Math.max(1, textObj.width);
  const height = Math.max(1, textObj.height);
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  const safeScale = Number.isFinite(scale) ? Math.max(0.05, scale) : 1;

  textObj.setScale(safeScale);
  return textObj;
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

export interface PhaserButtonOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  onClick?: () => void;
  parent?: Phaser.GameObjects.Container | null;
  fill?: number;
  border?: number;
  textColor?: string;
  fontSize?: number;
  fontFamily?: string;
  fontStyle?: string;
  radius?: number;
  swatchColor?: string;
  labelOffsetX?: number;
  active?: boolean;
  disabled?: boolean;
  disabledAlpha?: number;
  resolution?: number;
}

/**
 * Builds the rounded-rect button every host surface uses: drop shadow, fill,
 * stroke, hover lighten, press scale (skipped for reduced motion), disabled
 * opacity and an optional colour swatch. The caller owns the returned
 * container and adds it to its own parent.
 */
export function createPhaserButton(
  scene: Phaser.Scene,
  options: PhaserButtonOptions
): Phaser.GameObjects.Container {
  const { x, y, width, height, label } = options;
  const fill = options.fill ?? 0x334155;
  const border = options.border ?? 0x64748b;
  const radius = options.radius ?? Math.min(12, height / 2);
  const resolution = options.resolution ?? DEFAULT_RENDER_SCALE;
  const reducedMotion = isReducedMotionPreferred();

  const button = scene.add.container(x, y);
  const face = scene.add.graphics();

  const drawFace = (hovered = false) => {
    face.clear();
    face.fillStyle(0x020617, 0.32);
    face.fillRoundedRect(-width / 2 + 2, -height / 2 + 3, width, height, radius);
    face.fillStyle(hovered ? lighten(fill) : fill, 1);
    face.fillRoundedRect(-width / 2, -height / 2, width, height, radius);
    face.lineStyle(options.active ? 2.5 : 1.5, border, 0.98);
    face.strokeRoundedRect(-width / 2, -height / 2, width, height, radius);
    face.lineStyle(1, 0xffffff, 0.18);
    face.strokeRoundedRect(
      -width / 2 + 3,
      -height / 2 + 3,
      width - 6,
      height - 6,
      Math.max(2, radius - 3)
    );
  };

  drawFace();
  button.add(face);

  if (options.swatchColor) {
    const swatch = scene.add.circle(-width / 2 + 17, 0, 6, hexToNum(options.swatchColor), 1);
    swatch.setStrokeStyle(1, 0xffffff, 0.7);
    button.add(swatch);
  }

  const text = addHiDpiText(
    scene,
    options.labelOffsetX ?? 0,
    0,
    label,
    {
      fontFamily: options.fontFamily ?? PHASER_FONTS.sans,
      fontSize: `${options.fontSize ?? 12}px`,
      fontStyle: options.fontStyle ?? 'bold',
      color: options.textColor ?? '#F8FAFC',
      align: 'center',
    },
    resolution
  ).setOrigin(0.5);

  fitTextToBox(text, width - (options.swatchColor ? 48 : 14), height - 8);
  button.add(text);

  if (options.disabled) {
    button.setAlpha(options.disabledAlpha ?? 0.42);
    options.parent?.add(button);
    return button;
  }

  const scaleTo = (scale: number, duration: number, yoyo = false) => {
    if (reducedMotion) {
      button.setScale(1);
      return;
    }
    scene.tweens.killTweensOf(button);
    scene.tweens.add({ targets: button, scale, duration, yoyo, ease: 'Quad.easeOut' });
  };

  const hit = scene.add.rectangle(0, 0, width, height, 0xffffff, 0.001);
  hit.setInteractive({ useHandCursor: true });

  hit.on('pointerover', ((_pointer, event) => {
    stopPhaserEventPropagation(event);
    drawFace(true);
    scaleTo(1.045, 100);
  }) as PhaserOverOutEventHandler);

  hit.on('pointerout', ((_pointer, event) => {
    stopPhaserEventPropagation(event);
    drawFace(false);
    scaleTo(1, 120);
  }) as PhaserOverOutEventHandler);

  hit.on('pointerdown', ((_pointer, _localX, _localY, event) => {
    stopPhaserEventPropagation(event);
    scaleTo(0.94, 70, true);
    options.onClick?.();
  }) as PhaserInputEventHandler);

  hit.on('pointerup', ((...args: unknown[]) => {
    stopPhaserEventPropagation(...args);
  }) as PhaserInputEventHandler);

  button.add(hit);
  options.parent?.add(button);

  return button;
}
