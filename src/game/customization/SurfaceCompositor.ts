import Phaser from 'phaser';
import {
  COUNTER_CROP_NATIVE,
  type RestaurantAssetLoader,
} from './RestaurantAssetLoader';
import { DEFAULT_SURFACE_ITEMS } from './restaurantCatalog';

const SHELL_W = 1280;
const SHELL_H = 720;

/**
 * Composites masked wall finishes, perspective-projected floor finishes, and
 * contour-preserving counter slab finishes into cached Phaser canvas textures.
 * Preserves the original hand-painted watercolor shading, corner shadows,
 * window sun shafts, brick pillars, timber beams, and ink linework.
 */
export class SurfaceCompositor {
  private readonly scene: Phaser.Scene;
  private readonly loader: RestaurantAssetLoader;

  private shellPixels: Uint8ClampedArray | null = null;
  private wallMaskPixels: Uint8ClampedArray | null = null;
  private floorMaskPixels: Uint8ClampedArray | null = null;
  private counterBasePixels: Uint8ClampedArray | null = null;
  private counterMaskPixels: Uint8ClampedArray | null = null;

  private readonly compositedKeys = new Set<string>();

  public constructor(scene: Phaser.Scene, loader: RestaurantAssetLoader) {
    this.scene = scene;
    this.loader = loader;
  }

  /**
   * Returns a cached Phaser texture key for the masked wall finish overlay,
   * or `null` for the default cream plaster (which renders directly from interior_shell_master).
   */
  public getOrCreateWallComposite(itemId: string): string | null {
    if (itemId === DEFAULT_SURFACE_ITEMS.wall) {
      return null;
    }
    const key = `rc_comp_wall_${itemId}`;
    if (this.compositedKeys.has(key) && this.scene.textures.exists(key)) {
      return key;
    }

    const matImg = this.loader.getMaterialImage(itemId);
    if (!matImg || !this.ensureShellAndMasks()) {
      return null;
    }

    const tileDim =
      itemId === 'interior_wall_apricot_limewash'
        ? 360
        : itemId === 'interior_wall_dusty_blue_beadboard'
          ? 260
          : 230;

    const matPixels = this.sampleImagePixels(matImg, tileDim, tileDim);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = SHELL_W;
    outCanvas.height = SHELL_H;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return null;

    const outImg = outCtx.createImageData(SHELL_W, SHELL_H);
    const out = outImg.data;
    const shell = this.shellPixels!;
    const mask = this.wallMaskPixels!;

    for (let y = 0; y < SHELL_H; y++) {
      const ty = y % tileDim;
      for (let x = 0; x < SHELL_W; x++) {
        const idx = (y * SHELL_W + x) * 4;
        const mAlpha = mask[idx + 3]!;
        if (mAlpha === 0) continue;

        const tx = x % tileDim;
        const mIdx = (ty * tileDim + tx) * 4;

        // Preserve original painted plaster ambient occlusion & watercolor luminance
        const sr = shell[idx]!;
        const sg = shell[idx + 1]!;
        const sb = shell[idx + 2]!;
        const shellLum = (0.299 * sr + 0.587 * sg + 0.114 * sb) / 255;
        const shade = Math.max(0.56, Math.min(1.16, shellLum / 0.77));

        out[idx] = Math.min(255, Math.round(matPixels[mIdx]! * shade));
        out[idx + 1] = Math.min(255, Math.round(matPixels[mIdx + 1]! * shade));
        out[idx + 2] = Math.min(255, Math.round(matPixels[mIdx + 2]! * shade));
        // Softly blend over original plaster so hand-inked cracks/shading stay natural
        out[idx + 3] = Math.round(mAlpha * 0.96);
      }
    }

    outCtx.putImageData(outImg, 0, 0);
    if (this.scene.textures.exists(key)) {
      this.scene.textures.remove(key);
    }
    this.scene.textures.addCanvas(key, outCanvas);
    this.compositedKeys.add(key);
    return key;
  }

  /**
   * Returns a cached Phaser texture key for the perspective-projected floor overlay
   * clipped cleanly to `floor_surface_mask.png`, preserving Maple Row's sunlit window shafts.
   */
  public getOrCreateFloorComposite(itemId: string): string | null {
    const key = `rc_comp_floor_${itemId}`;
    if (this.compositedKeys.has(key) && this.scene.textures.exists(key)) {
      return key;
    }

    const matImg = this.loader.getMaterialImage(itemId);
    if (!matImg || !this.ensureShellAndMasks()) {
      return null;
    }

    const matSize = 384;
    const matPixels = this.sampleImagePixels(matImg, matSize, matSize);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = SHELL_W;
    outCanvas.height = SHELL_H;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return null;

    const outImg = outCtx.createImageData(SHELL_W, SHELL_H);
    const out = outImg.data;
    const shell = this.shellPixels!;
    const mask = this.floorMaskPixels!;

    // 1-point interior perspective matching Maple Row's baseboards (vanishing point ~ x=640, y=285)
    const vanishX = 640;
    const vanishY = 285;
    const tilesAcrossFront =
      itemId === 'interior_floor_honey_oak_herringbone' ? 5.2 : 6.4;
    const depthScale = 2.65;

    for (let y = 550; y < SHELL_H; y++) {
      const dy = Math.max(12, y - vanishY);
      const z = (SHELL_H - vanishY) / dy; // 1.0 at foreground bottom, ~1.5 at back wall
      const vWorld = (z - 1.0) * depthScale * matSize;
      const vTile = ((Math.floor(vWorld) % matSize) + matSize) % matSize;

      for (let x = 0; x < SHELL_W; x++) {
        const idx = (y * SHELL_W + x) * 4;
        const mAlpha = mask[idx + 3]!;
        if (mAlpha === 0) continue;

        const uWorld =
          (((x - vanishX) * z) / SHELL_W) * tilesAcrossFront * matSize +
          matSize * 100;
        const uTile = ((Math.floor(uWorld) % matSize) + matSize) % matSize;
        const mIdx = (vTile * matSize + uTile) * 4;

        // Transfer sunlit diagonal window shafts & baseboard contact shading from shell floor
        const sr = shell[idx]!;
        const sg = shell[idx + 1]!;
        const sb = shell[idx + 2]!;
        const shellLum = (0.299 * sr + 0.587 * sg + 0.114 * sb) / 255;
        // Shell oak floor averages ~0.68 luminance, brighter in sunlit beams (~0.84)
        const shade = Math.max(0.62, Math.min(1.22, shellLum / 0.67));
        // Subtle warm golden tint inside sunlit beams
        const warmBoost = shellLum > 0.74 ? 1.04 : 1.0;

        out[idx] = Math.min(255, Math.round(matPixels[mIdx]! * shade * warmBoost));
        out[idx + 1] = Math.min(255, Math.round(matPixels[mIdx + 1]! * shade));
        out[idx + 2] = Math.min(
          255,
          Math.round(matPixels[mIdx + 2]! * shade * (warmBoost > 1 ? 0.96 : 1)),
        );
        out[idx + 3] = Math.round(mAlpha * 0.96);
      }
    }

    outCtx.putImageData(outImg, 0, 0);
    if (this.scene.textures.exists(key)) {
      this.scene.textures.remove(key);
    }
    this.scene.textures.addCanvas(key, outCanvas);
    this.compositedKeys.add(key);
    return key;
  }

  /**
   * Returns a cached Phaser texture key for the masked counter slab finish overlay
   * (1280x218), or `null` for the default oak slab.
   */
  public getOrCreateCounterComposite(itemId: string): string | null {
    if (itemId === DEFAULT_SURFACE_ITEMS.counter) {
      return null;
    }
    const key = `rc_comp_counter_${itemId}`;
    if (this.compositedKeys.has(key) && this.scene.textures.exists(key)) {
      return key;
    }

    const matImg = this.loader.getMaterialImage(itemId);
    if (!matImg || !this.ensureCounterBaseAndMask()) {
      return null;
    }

    const cw = COUNTER_CROP_NATIVE.dw;
    const ch = COUNTER_CROP_NATIVE.dh;
    const matW = 360;
    const matH = 218;
    const matPixels = this.sampleImagePixels(matImg, matW, matH);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = cw;
    outCanvas.height = ch;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return null;

    const outImg = outCtx.createImageData(cw, ch);
    const out = outImg.data;
    const base = this.counterBasePixels!;
    const mask = this.counterMaskPixels!;

    for (let y = 0; y < ch; y++) {
      // Slight horizontal perspective stretch near front bevel
      const ty = Math.min(matH - 1, Math.floor((y / ch) * matH));
      for (let x = 0; x < cw; x++) {
        const idx = (y * cw + x) * 4;
        const mAlpha = mask[idx + 3]!;
        if (mAlpha === 0) continue;

        const tx = x % matW;
        const mIdx = (ty * matW + tx) * 4;

        // Preserve original oak slab bevel light/shadow and hand-inked contours
        const br = base[idx]!;
        const bg = base[idx + 1]!;
        const bb = base[idx + 2]!;
        const baseLum = (0.299 * br + 0.587 * bg + 0.114 * bb) / 255;

        // Keep dark ink bevel lines crisp
        if (baseLum < 0.22) {
          out[idx] = Math.round(br * 0.9);
          out[idx + 1] = Math.round(bg * 0.9);
          out[idx + 2] = Math.round(bb * 0.9);
          out[idx + 3] = Math.round(mAlpha * 0.85);
          continue;
        }

        const shade = Math.max(0.52, Math.min(1.2, baseLum / 0.66));
        out[idx] = Math.min(255, Math.round(matPixels[mIdx]! * shade));
        out[idx + 1] = Math.min(255, Math.round(matPixels[mIdx + 1]! * shade));
        out[idx + 2] = Math.min(255, Math.round(matPixels[mIdx + 2]! * shade));
        out[idx + 3] = Math.round(mAlpha * 0.95);
      }
    }

    outCtx.putImageData(outImg, 0, 0);
    if (this.scene.textures.exists(key)) {
      this.scene.textures.remove(key);
    }
    this.scene.textures.addCanvas(key, outCanvas);
    this.compositedKeys.add(key);
    return key;
  }

  private ensureShellAndMasks(): boolean {
    if (this.shellPixels && this.wallMaskPixels && this.floorMaskPixels) {
      return true;
    }
    const shellImg = this.loader.getStructuralShellImage();
    const wallMask = this.loader.getMaskImage('wall');
    const floorMask = this.loader.getMaskImage('floor');
    if (!shellImg || !wallMask || !floorMask) {
      return false;
    }
    this.shellPixels = this.sampleImagePixels(shellImg, SHELL_W, SHELL_H);
    this.wallMaskPixels = this.sampleImagePixels(wallMask, SHELL_W, SHELL_H);
    this.floorMaskPixels = this.sampleImagePixels(floorMask, SHELL_W, SHELL_H);
    return true;
  }

  private ensureCounterBaseAndMask(): boolean {
    if (this.counterBasePixels && this.counterMaskPixels) {
      return true;
    }
    const counterImg = this.loader.getCounterSlabDefaultImage();
    const counterMask = this.loader.getMaskImage('counter');
    if (!counterImg || !counterMask) {
      return false;
    }

    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = COUNTER_CROP_NATIVE.dw;
    baseCanvas.height = COUNTER_CROP_NATIVE.dh;
    const bctx = baseCanvas.getContext('2d', { willReadFrequently: true });
    if (!bctx) return false;
    bctx.drawImage(
      counterImg,
      COUNTER_CROP_NATIVE.sx,
      COUNTER_CROP_NATIVE.sy,
      COUNTER_CROP_NATIVE.sw,
      COUNTER_CROP_NATIVE.sh,
      0,
      0,
      COUNTER_CROP_NATIVE.dw,
      COUNTER_CROP_NATIVE.dh,
    );
    this.counterBasePixels = bctx.getImageData(
      0,
      0,
      COUNTER_CROP_NATIVE.dw,
      COUNTER_CROP_NATIVE.dh,
    ).data;

    this.counterMaskPixels = this.sampleImagePixels(
      counterMask,
      COUNTER_CROP_NATIVE.dw,
      COUNTER_CROP_NATIVE.dh,
    );
    return true;
  }

  private sampleImagePixels(
    img: HTMLImageElement,
    width: number,
    height: number,
  ): Uint8ClampedArray {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);
    return ctx.getImageData(0, 0, width, height).data;
  }
}
