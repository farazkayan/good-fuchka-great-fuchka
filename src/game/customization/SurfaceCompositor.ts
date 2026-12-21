import Phaser from 'phaser';
import {
  COUNTER_CABINET_PANEL_NATIVE,
  COUNTER_CROP_NATIVE,
  type RestaurantAssetLoader,
} from './RestaurantAssetLoader';
import { SHELL_VANISHING_POINT_UNSHIFTED } from './restaurantAnchors';
import { DEFAULT_SURFACE_ITEMS } from './restaurantCatalog';

const SHELL_W = 1280;
const SHELL_H = 720;

interface CabinetGlazeTint {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly strength: number;
  readonly brightness: number;
}

const CABINET_GLAZE_BY_COUNTER: Readonly<Record<string, CabinetGlazeTint>> = {
  counter_finish_smoked_walnut: {
    r: 92,
    g: 60,
    b: 40,
    strength: 0.72,
    brightness: 0.84,
  },
  counter_finish_forest_green: {
    r: 44,
    g: 96,
    b: 72,
    strength: 0.82,
    brightness: 0.9,
  },
  counter_finish_charcoal_soapstone: {
    r: 72,
    g: 76,
    b: 82,
    strength: 0.84,
    brightness: 0.88,
  },
  counter_finish_ivory_marble: {
    r: 204,
    g: 184,
    b: 158,
    strength: 0.52,
    brightness: 1.06,
  },
};

/**
 * Composites masked wall finishes, bilinear perspective-projected floor finishes
 * (using Maple Row's true measured vanishing point), full-width counter slab finishes,
 * and harmonised watercolor-glazed wood cabinet front panelling into cached Phaser textures.
 */
export class SurfaceCompositor {
  private readonly scene: Phaser.Scene;
  private readonly loader: RestaurantAssetLoader;

  private shellPixels: Uint8ClampedArray | null = null;
  private wallMaskPixels: Uint8ClampedArray | null = null;
  private floorMaskPixels: Uint8ClampedArray | null = null;
  private counterBasePixels: Uint8ClampedArray | null = null;
  private counterMaskPixels: Uint8ClampedArray | null = null;
  private cabinetBasePixels: Uint8ClampedArray | null = null;

  private readonly compositedKeys = new Set<string>();

  public constructor(scene: Phaser.Scene, loader: RestaurantAssetLoader) {
    this.scene = scene;
    this.loader = loader;
  }

  /**
   * Masked wall plaster finish preserving hand-inked cracks, corner shadows,
   * watercolor tonal variation, brick pillars, timber frames, and corbels.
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
        ? 340
        : itemId === 'interior_wall_dusty_blue_beadboard'
          ? 240
          : itemId === 'interior_wall_sage_botanical'
            ? 216
            : 204;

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

        const sr = shell[idx]!;
        const sg = shell[idx + 1]!;
        const sb = shell[idx + 2]!;
        const shellLum = (0.299 * sr + 0.587 * sg + 0.114 * sb) / 255;

        // Protect fine dark ink cracks & plaster edge linework cleanly
        if (shellLum < 0.34) {
          out[idx] = sr;
          out[idx + 1] = sg;
          out[idx + 2] = sb;
          out[idx + 3] = Math.round(mAlpha * 0.45);
          continue;
        }

        // Preserve original room lighting, shaded spandrels, & watercolor paper grain
        const shade = Math.max(0.58, Math.min(1.15, shellLum / 0.77));
        const mr = matPixels[mIdx]!;
        const mg = matPixels[mIdx + 1]!;
        const mb = matPixels[mIdx + 2]!;

        out[idx] = Math.min(255, Math.round(mr * shade));
        out[idx + 1] = Math.min(255, Math.round(mg * shade));
        out[idx + 2] = Math.min(255, Math.round(mb * shade));
        out[idx + 3] = Math.round(mAlpha * 0.94);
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
   * Calibrated bilinear perspective-projected floor composite using the true measured
   * Maple Row 1-point vanishing point `(640, 397)` in unshifted 1280x720 space,
   * preserving sunlit window shafts and baseboard contact shadows.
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

    const vanishX = SHELL_VANISHING_POINT_UNSHIFTED.x;
    const vanishY = SHELL_VANISHING_POINT_UNSHIFTED.y;
    const tilesAcrossFront =
      itemId === 'interior_floor_honey_oak_herringbone'
        ? 4.6
        : itemId === 'interior_floor_blue_encaustic'
          ? 5.8
          : 5.5;
    const depthScale = 2.05;

    for (let y = 568; y < SHELL_H; y++) {
      const dy = Math.max(16, y - vanishY);
      const z = (SHELL_H - vanishY) / dy; // 1.0 at foreground bottom, ~1.79 at back wall
      const vWorld = (z - 1.0) * depthScale * matSize;

      // Subtle atmospheric softening toward the far wainscoting edge
      const distFade = Math.max(0.92, Math.min(1.0, 1.06 - (z - 1.0) * 0.08));

      for (let x = 0; x < SHELL_W; x++) {
        const idx = (y * SHELL_W + x) * 4;
        const mAlpha = mask[idx + 3]!;
        if (mAlpha === 0) continue;

        const uWorld =
          (((x - vanishX) * z) / SHELL_W) * tilesAcrossFront * matSize +
          matSize * 128;

        // Bilinear texture lookup for crisp anti-aliased grout lines & wood grain
        const [mr, mg, mb] = this.sampleBilinear(
          matPixels,
          matSize,
          uWorld,
          vWorld,
        );

        // Transfer sunlit diagonal window shafts & baseboard contact shading from shell floor
        const sr = shell[idx]!;
        const sg = shell[idx + 1]!;
        const sb = shell[idx + 2]!;
        const shellLum = (0.299 * sr + 0.587 * sg + 0.114 * sb) / 255;

        const shade = Math.max(0.62, Math.min(1.24, shellLum / 0.67)) * distFade;
        const warmBoost = shellLum > 0.74 ? 1.045 : 1.0;

        out[idx] = Math.min(255, Math.round(mr * shade * warmBoost));
        out[idx + 1] = Math.min(255, Math.round(mg * shade));
        out[idx + 2] = Math.min(
          255,
          Math.round(mb * shade * (warmBoost > 1 ? 0.96 : 1.0)),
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
   * Full-width 1280x104 counter worktop finish composite preserving original oak slab
   * bevel light/shadow, hand-inked top/bottom lines, and subtle sheen.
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
    const matH = 128;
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
      const ty = Math.min(matH - 1, Math.floor((y / ch) * matH));
      for (let x = 0; x < cw; x++) {
        const idx = (y * cw + x) * 4;
        const mAlpha = mask[idx + 3]!;
        if (mAlpha === 0) continue;

        const tx = x % matW;
        const mIdx = (ty * matW + tx) * 4;

        const br = base[idx]!;
        const bg = base[idx + 1]!;
        const bb = base[idx + 2]!;
        const baseLum = (0.299 * br + 0.587 * bg + 0.114 * bb) / 255;

        // Keep dark ink bevel & rim lines crisp
        if (baseLum < 0.24) {
          out[idx] = Math.round(br * 0.92);
          out[idx + 1] = Math.round(bg * 0.92);
          out[idx + 2] = Math.round(bb * 0.92);
          out[idx + 3] = Math.round(mAlpha * 0.88);
          continue;
        }

        const shade = Math.max(0.56, Math.min(1.22, baseLum / 0.66));
        out[idx] = Math.min(255, Math.round(matPixels[mIdx]! * shade));
        out[idx + 1] = Math.min(255, Math.round(matPixels[mIdx + 1]! * shade));
        out[idx + 2] = Math.min(255, Math.round(matPixels[mIdx + 2]! * shade));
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
   * Returns a watercolor-glazed texture key for the illustrated front wood cabinet
   * panelling beneath the counter slab so it harmonises naturally with every counter
   * material while keeping all hand-painted wood grain & recessed moulding lines intact.
   */
  public getOrCreateCounterCabinetComposite(itemId: string): string | null {
    const tint = CABINET_GLAZE_BY_COUNTER[itemId];
    if (!tint) {
      return null;
    }
    const key = `rc_comp_cabinet_${itemId}`;
    if (this.compositedKeys.has(key) && this.scene.textures.exists(key)) {
      return key;
    }
    if (!this.ensureCabinetBase()) {
      return null;
    }

    const w = COUNTER_CABINET_PANEL_NATIVE.dw;
    const h = COUNTER_CABINET_PANEL_NATIVE.dh;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = w;
    outCanvas.height = h;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return null;

    const outImg = outCtx.createImageData(w, h);
    const out = outImg.data;
    const base = this.cabinetBasePixels!;

    for (let i = 0; i < w * h; i++) {
      const idx = i * 4;
      const br = base[idx]!;
      const bg = base[idx + 1]!;
      const bb = base[idx + 2]!;
      const ba = base[idx + 3]!;
      const lum = (0.299 * br + 0.587 * bg + 0.114 * bb) / 255;

      // Preserve hand-inked dark recessed panel lines cleanly
      if (lum < 0.22) {
        out[idx] = Math.round(br * 0.85);
        out[idx + 1] = Math.round(bg * 0.85);
        out[idx + 2] = Math.round(bb * 0.85);
        out[idx + 3] = ba;
        continue;
      }

      const shade = Math.max(0.45, Math.min(1.25, (lum / 0.52) * tint.brightness));
      const gr = Math.min(255, tint.r * shade);
      const gg = Math.min(255, tint.g * shade);
      const gb = Math.min(255, tint.b * shade);

      out[idx] = Math.round(br * (1 - tint.strength) + gr * tint.strength);
      out[idx + 1] = Math.round(bg * (1 - tint.strength) + gg * tint.strength);
      out[idx + 2] = Math.round(bb * (1 - tint.strength) + gb * tint.strength);
      out[idx + 3] = ba;
    }

    outCtx.putImageData(outImg, 0, 0);
    if (this.scene.textures.exists(key)) {
      this.scene.textures.remove(key);
    }
    this.scene.textures.addCanvas(key, outCanvas);
    this.compositedKeys.add(key);
    return key;
  }

  private sampleBilinear(
    pixels: Uint8ClampedArray,
    size: number,
    u: number,
    v: number,
  ): readonly [number, number, number] {
    const ux = ((u % size) + size) % size;
    const vy = ((v % size) + size) % size;
    const x0 = Math.floor(ux);
    const y0 = Math.floor(vy);
    const x1 = (x0 + 1) % size;
    const y1 = (y0 + 1) % size;
    const fx = ux - x0;
    const fy = vy - y0;

    const i00 = (y0 * size + x0) * 4;
    const i10 = (y0 * size + x1) * 4;
    const i01 = (y1 * size + x0) * 4;
    const i11 = (y1 * size + x1) * 4;

    const w00 = (1 - fx) * (1 - fy);
    const w10 = fx * (1 - fy);
    const w01 = (1 - fx) * fy;
    const w11 = fx * fy;

    const r =
      pixels[i00]! * w00 +
      pixels[i10]! * w10 +
      pixels[i01]! * w01 +
      pixels[i11]! * w11;
    const g =
      pixels[i00 + 1]! * w00 +
      pixels[i10 + 1]! * w10 +
      pixels[i01 + 1]! * w01 +
      pixels[i11 + 1]! * w11;
    const b =
      pixels[i00 + 2]! * w00 +
      pixels[i10 + 2]! * w10 +
      pixels[i01 + 2]! * w01 +
      pixels[i11 + 2]! * w11;

    return [r, g, b];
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

  private ensureCabinetBase(): boolean {
    if (this.cabinetBasePixels) {
      return true;
    }
    const canvas = this.loader.getCounterCabinetBaseCanvas();
    if (!canvas) return false;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;
    this.cabinetBasePixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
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
