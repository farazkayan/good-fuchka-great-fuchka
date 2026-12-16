import Phaser from 'phaser';

/**
 * Minimal structural interface matching Phaser Container/GameObject scroll-factor nodes
 * so recursive screen-pinning can be unit-tested cleanly without a WebGL/Canvas runtime.
 */
export interface ScrollFactorNode {
  scrollFactorX?: number;
  scrollFactorY?: number;
  setScrollFactor?: (x: number, y?: number, updateChildren?: boolean) => unknown;
  readonly list?: readonly unknown[];
}

/**
 * Recursively pins a screen-space overlay container and EVERY descendant (including
 * nested sub-containers, interactive hit Zones, and modal blocking veils) to
 * `scrollFactor(0, 0)`.
 *
 * Why this is required in Phaser 4:
 * - Rendering (`ContainerCanvasRenderer` / `ContainerWebGLRenderer`) multiplies
 *   `child.scrollFactor * container.scrollFactor`, so setting `scrollFactor(0)` on
 *   the root container visually pins children on screen.
 * - Input hit-testing (`InputManager.hitTest`) computes:
 *     `px = tempPoint.x + (camera.scrollX * gameObject.scrollFactorX) - camera.scrollX`
 *   using ONLY the leaf GameObject's own `scrollFactorX/Y` — it does NOT inherit
 *   parent container scroll factors.
 *
 * Without recursively pinning every descendant to `scrollFactor(0, 0)`, scrolling
 * the camera (e.g. panning to the Kitchen at `camera.scrollX = 1280`) shifts every
 * interactive hit area and modal veil inside the overlay off-screen by `-camera.scrollX`.
 *
 * Call once after building static overlay children, and again whenever dynamic
 * overlay content is reconstructed in `render()`.
 */
export function applyScreenPinnedScrollFactor(
  root: ScrollFactorNode | null | undefined,
): number {
  if (!root) {
    return 0;
  }

  let pinnedCount = 0;
  const visited = new Set<object>();

  const visit = (node: unknown): void => {
    if (!node || typeof node !== 'object') {
      return;
    }
    if (visited.has(node)) {
      return;
    }
    visited.add(node);

    const candidate = node as ScrollFactorNode;
    if (typeof candidate.setScrollFactor === 'function') {
      candidate.setScrollFactor(0, 0);
      pinnedCount += 1;
    } else if (
      typeof candidate.scrollFactorX === 'number' ||
      typeof candidate.scrollFactorY === 'number'
    ) {
      candidate.scrollFactorX = 0;
      candidate.scrollFactorY = 0;
      pinnedCount += 1;
    }

    if (Array.isArray(candidate.list)) {
      for (const child of candidate.list) {
        visit(child);
      }
    }
  };

  visit(root);
  return pinnedCount;
}

/**
 * Creates a screen-pinned root container for full-screen overlays (Pause, Settings,
 * MyPad, Recipe Book, Day Opening, Day End, After-Hours Shop).
 */
export function createScreenPinnedContainer(
  scene: Phaser.Scene,
  depth: number,
  visible = false,
): Phaser.GameObjects.Container {
  return scene.add
    .container(0, 0)
    .setDepth(depth)
    .setVisible(visible)
    .setScrollFactor(0, 0);
}

/**
 * Mirrors Phaser's `InputManager.hitTest` coordinate transform for a pointer click at
 * logical viewport coordinates `(screenX, screenY)` when the camera is scrolled to
 * `(cameraScrollX, cameraScrollY)`.
 */
export function computePhaserHitTestPoint(
  screenX: number,
  screenY: number,
  cameraScrollX: number,
  cameraScrollY: number,
  objectScrollFactorX: number,
  objectScrollFactorY: number,
): { readonly x: number; readonly y: number } {
  const worldX = screenX + cameraScrollX;
  const worldY = screenY + cameraScrollY;
  return {
    x: worldX + cameraScrollX * objectScrollFactorX - cameraScrollX,
    y: worldY + cameraScrollY * objectScrollFactorY - cameraScrollY,
  };
}

/**
 * Computes a snapped [0..1] slider value from Phaser's zone-local `localX` coordinate.
 * Using `localX` is invariant to both camera scroll (`scrollX = 0` vs `1280`) and
 * HiDPI backing-canvas scale (`RENDER_SCALE = 1` vs `2`).
 */
export function computeSliderRatioFromLocalX(
  localX: number,
  trackPaddingX: number,
  trackWidth: number,
  steps = 20,
): number {
  if (trackWidth <= 0) {
    return 0;
  }
  const raw = Math.max(0, Math.min(1, (localX - trackPaddingX) / trackWidth));
  if (steps <= 0) {
    return raw;
  }
  return Math.round(raw * steps) / steps;
}

/**
 * Converts a Phaser Pointer into logical screen-space X (`0..GAME_WIDTH`) for
 * screen-pinned overlays (`scrollFactor = 0`), invariant to both camera scroll
 * (`scrollX = 0` vs `1280`) and HiDPI backing-canvas zoom (`RENDER_SCALE = 1` vs `2`).
 */
export function getScreenPinnedPointerX(
  camera: Phaser.Cameras.Scene2D.Camera | null | undefined,
  pointer: Pick<Phaser.Input.Pointer, 'x' | 'y'>,
): number {
  if (!camera) {
    return pointer.x;
  }
  if (typeof camera.getWorldPoint === 'function') {
    const worldPoint = camera.getWorldPoint(pointer.x, pointer.y);
    return worldPoint.x - camera.scrollX;
  }
  const zoom = camera.zoom > 0 ? camera.zoom : 1;
  return pointer.x / zoom;
}

/**
 * Computes a clamped, optionally stepped [0..1] slider value from a logical screen-space X
 * coordinate against a track starting at `trackX` with width `trackWidth`.
 */
export function computeSliderRatioFromScreenX(
  screenX: number,
  trackX: number,
  trackWidth: number,
  steps = 100,
): number {
  if (trackWidth <= 0 || !Number.isFinite(screenX)) {
    return 0;
  }
  const raw = Math.max(0, Math.min(1, (screenX - trackX) / trackWidth));
  if (steps <= 0) {
    return raw;
  }
  return Math.round(raw * steps) / steps;
}

