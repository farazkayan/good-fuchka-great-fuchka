import Phaser from 'phaser';
import {
  COUNTER_CABINET_PANEL_NATIVE,
  COUNTER_CROP_NATIVE,
  type RestaurantAssetLoader,
} from './RestaurantAssetLoader';
import { DEFAULT_SURFACE_ITEMS } from './restaurantCatalog';
import {
  LOGICAL_SHELL_HEIGHT,
  LOGICAL_SHELL_WIDTH,
  MEASURED_VANISHING_POINT,
  applyHomography,
  buildWallPlaneHomographies,
  decodeWallPlaneFromGreen,
  getTracedFloorTopY,
} from './wallGeometry';

const SHELL_W = LOGICAL_SHELL_WIDTH;
const SHELL_H = LOGICAL_SHELL_HEIGHT;

export interface WallMaterialProfile {
  readonly tileRepeatUnitsPerMeter: number;
  readonly brightness: number;
  readonly contrast: number;
  readonly paperGrain: number;
  readonly horizontalSupersampleSideWalls: boolean;
}

export interface FloorMaterialProfile {
  readonly tilesAcrossFront: number;
  readonly depthScale: number;
  readonly baseBrightness: number;
  readonly sunShaftLift: number;
  readonly satinSheen: number;
  readonly warmSunBias: number;
  readonly matteMineral: boolean;
}

export interface CounterMaterialProfile {
  readonly brightness: number;
  readonly contrast: number;
  readonly specularStrength: number;
  readonly bevelCatchlight: number;
  readonly tileRepeatW: number;
}

interface CabinetGlazeTint {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly strength: number;
  readonly brightness: number;
}

export const WALL_MATERIAL_PROFILES: Readonly<Record<string, WallMaterialProfile>> = {
  interior_wall_dusty_blue_beadboard: {
    tileRepeatUnitsPerMeter: 1.05,
    brightness: 1.02,
    contrast: 1.06,
    paperGrain: 0.018,
    horizontalSupersampleSideWalls: true,
  },
  interior_wall_sage_botanical: {
    tileRepeatUnitsPerMeter: 1.12,
    brightness: 1.01,
    contrast: 1.04,
    paperGrain: 0.022,
    horizontalSupersampleSideWalls: true,
  },
  interior_wall_terracotta_floral: {
    tileRepeatUnitsPerMeter: 1.12,
    brightness: 1.02,
    contrast: 1.04,
    paperGrain: 0.022,
    horizontalSupersampleSideWalls: true,
  },
  interior_wall_apricot_limewash: {
    tileRepeatUnitsPerMeter: 0.72,
    brightness: 1.01,
    contrast: 1.02,
    paperGrain: 0.028,
    horizontalSupersampleSideWalls: false,
  },
};

export const FLOOR_MATERIAL_PROFILES: Readonly<Record<string, FloorMaterialProfile>> = {
  interior_floor_checkered_sage: {
    tilesAcrossFront: 5.4,
    depthScale: 2.02,
    baseBrightness: 1.0,
    sunShaftLift: 0.08,
    satinSheen: 0.055,
    warmSunBias: 1.035,
    matteMineral: false,
  },
  interior_floor_honey_oak_herringbone: {
    tilesAcrossFront: 4.5,
    depthScale: 1.98,
    baseBrightness: 1.01,
    sunShaftLift: 0.09,
    satinSheen: 0.07,
    warmSunBias: 1.045,
    matteMineral: false,
  },
  interior_floor_terracotta_quarry: {
    tilesAcrossFront: 5.2,
    depthScale: 2.0,
    baseBrightness: 0.99,
    sunShaftLift: 0.045,
    satinSheen: 0.0,
    warmSunBias: 1.03,
    matteMineral: true,
  },
  interior_floor_charcoal_slate: {
    tilesAcrossFront: 5.2,
    depthScale: 2.0,
    baseBrightness: 1.04,
    sunShaftLift: 0.035,
    satinSheen: 0.0,
    warmSunBias: 1.005,
    matteMineral: true,
  },
  interior_floor_blue_encaustic: {
    tilesAcrossFront: 5.6,
    depthScale: 2.04,
    baseBrightness: 1.0,
    sunShaftLift: 0.06,
    satinSheen: 0.042,
    warmSunBias: 1.02,
    matteMineral: false,
  },
};

export const COUNTER_MATERIAL_PROFILES: Readonly<Record<string, CounterMaterialProfile>> = {
  counter_finish_smoked_walnut: {
    brightness: 1.0,
    contrast: 1.05,
    specularStrength: 0.055,
    bevelCatchlight: 0.05,
    tileRepeatW: 360,
  },
  counter_finish_forest_green: {
    brightness: 1.02,
    contrast: 1.04,
    specularStrength: 0.05,
    bevelCatchlight: 0.045,
    tileRepeatW: 340,
  },
  counter_finish_ivory_marble: {
    brightness: 1.03,
    contrast: 1.06,
    specularStrength: 0.11,
    bevelCatchlight: 0.085,
    tileRepeatW: 420,
  },
  counter_finish_charcoal_soapstone: {
    brightness: 1.06,
    contrast: 1.04,
    specularStrength: 0.015,
    bevelCatchlight: 0.025,
    tileRepeatW: 380,
  },
};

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

export function getWallMaterialProfile(itemId: string): WallMaterialProfile {
  return (
    WALL_MATERIAL_PROFILES[itemId] ?? {
      tileRepeatUnitsPerMeter: 1.05,
      brightness: 1.0,
      contrast: 1.03,
      paperGrain: 0.02,
      horizontalSupersampleSideWalls: true,
    }
  );
}

export function getFloorMaterialProfile(itemId: string): FloorMaterialProfile {
  return (
    FLOOR_MATERIAL_PROFILES[itemId] ?? {
      tilesAcrossFront: 5.4,
      depthScale: 2.02,
      baseBrightness: 1.0,
      sunShaftLift: 0.06,
      satinSheen: 0.04,
      warmSunBias: 1.02,
      matteMineral: false,
    }
  );
}

export function getCounterMaterialProfile(itemId: string): CounterMaterialProfile {
  return (
    COUNTER_MATERIAL_PROFILES[itemId] ?? {
      brightness: 1.0,
      contrast: 1.04,
      specularStrength: 0.05,
      bevelCatchlight: 0.045,
      tileRepeatW: 360,
    }
  );
}

export function getCompositeCacheKey(
  kind: 'wall' | 'floor' | 'counter' | 'cabinet',
  itemId: string,
): string {
  return `rc_comp_${kind}_${itemId}`;
}

/** Deterministic subtle cold-press watercolor paper tooth in [-1, 1]. */
function watercolorPaperGrain(x: number, y: number): number {
  let n = ((x * 374761393 + y * 668265263) ^ (x * y * 1274126177)) >>> 0;
  n = ((n ^ (n >>> 13)) * 1274126177) >>> 0;
  n = (n ^ (n >>> 16)) >>> 0;
  return (n / 0xffffffff) * 2 - 1;
}

/**
 * Computes a smooth low-frequency floor illumination map inside `floorMaskPixels`
 * via a two-pass separable box blur (radius 18px horizontal, 12px vertical) clamped
 * strictly inside the floor mask.
 *
 * Preserves Maple Row's broad sunlit storefront window shafts & baseboard shadows
 * while eliminating narrow high-frequency oak floorboard plank seams so ceramic,
 * terracotta, encaustic, and charcoal slate floors never inherit old wood lines!
 */
export function computeLowFreqFloorIllumination(
  shellPixels: Uint8ClampedArray,
  floorMaskPixels: Uint8ClampedArray,
  width = SHELL_W,
  height = SHELL_H,
  yStart = 568,
): Float32Array {
  const rawLum = new Float32Array(width * height);
  const valid = new Uint8Array(width * height);

  for (let y = yStart; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      const a = floorMaskPixels[idx * 4 + 3] ?? 0;
      if (a < 64) continue;
      const o = idx * 4;
      const lum =
        (0.299 * (shellPixels[o] ?? 0) +
          0.587 * (shellPixels[o + 1] ?? 0) +
          0.114 * (shellPixels[o + 2] ?? 0)) /
        255;
      rawLum[idx] = lum;
      valid[idx] = 1;
    }
  }

  // Pass 1: Horizontal separable blur (radius 18px) strictly over valid floor pixels
  const horiz = new Float32Array(width * height);
  const hRadius = 18;
  for (let y = yStart; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      if (!valid[idx]) continue;
      let sum = 0;
      let count = 0;
      const x0 = Math.max(0, x - hRadius);
      const x1 = Math.min(width - 1, x + hRadius);
      for (let nx = x0; nx <= x1; nx++) {
        const nIdx = row + nx;
        if (valid[nIdx]) {
          sum += rawLum[nIdx]!;
          count++;
        }
      }
      horiz[idx] = count > 0 ? sum / count : 0.67;
    }
  }

  // Pass 2: Vertical separable blur (radius 12px) strictly over valid floor pixels
  const out = new Float32Array(width * height);
  const vRadius = 12;
  for (let y = yStart; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      if (!valid[idx]) continue;
      let sum = 0;
      let count = 0;
      const y0 = Math.max(yStart, y - vRadius);
      const y1 = Math.min(height - 1, y + vRadius);
      for (let ny = y0; ny <= y1; ny++) {
        const nIdx = ny * width + x;
        if (valid[nIdx]) {
          sum += horiz[nIdx]!;
          count++;
        }
      }
      out[idx] = count > 0 ? sum / count : 0.67;
    }
  }

  return out;
}

export interface SurfaceCompositorCacheStats {
  readonly hits: number;
  readonly misses: number;
  readonly cachedKeys: readonly string[];
}

/**
 * Task 017.5 Architectural Surface & Material Compositor.
 *
 * - Walls: per-plane 2D projective homographies across all 19 authored architectural
 *   wall-backing panels (left/right timber-framed bays, back spandrels, window reveals),
 *   smooth architectural edge contact AO, subtle watercolor paper grain, and ZERO old
 *   brick/peeling-plaster bleed or timber contamination.
 * - Floors: calibrated 1-point perspective projection around Maple Row's vanishing point
 *   (640, 397), 2x2 rear-floor supersampling (zero moiré), low-frequency illumination
 *   transfer (preserving sunlit window shafts while removing old oak plank seams), and
 *   material-specific matte vs satin surface response.
 * - Counter: grain-free vertical bevel/rim form shading (zero oak grain streaks on marble
 *   or soapstone!) with material-specific daylight specular & cabinet glazing.
 * - All compositing executes once on offscreen 2D canvases and caches into Phaser textures
 *   for 100% compatibility across both Phaser.CANVAS and Phaser.AUTO/WebGL renderers.
 */
export class SurfaceCompositor {
  private readonly scene: Phaser.Scene;
  private readonly loader: RestaurantAssetLoader;

  private shellPixels: Uint8ClampedArray | null = null;
  private wallMaskPixels: Uint8ClampedArray | null = null;
  private floorMaskPixels: Uint8ClampedArray | null = null;
  private floorIllumMap: Float32Array | null = null;
  private counterBasePixels: Uint8ClampedArray | null = null;
  private counterMaskPixels: Uint8ClampedArray | null = null;
  private counterRowShade: Float32Array | null = null;
  private cabinetBasePixels: Uint8ClampedArray | null = null;

  private readonly compositedKeys = new Set<string>();
  private cacheHits = 0;
  private cacheMisses = 0;

  public constructor(scene: Phaser.Scene, loader: RestaurantAssetLoader) {
    this.scene = scene;
    this.loader = loader;
  }

  public getCacheStats(): SurfaceCompositorCacheStats {
    return {
      hits: this.cacheHits,
      misses: this.cacheMisses,
      cachedKeys: Array.from(this.compositedKeys),
    };
  }

  /**
   * Per-plane perspective wall finish composite across all 19 authored wall-backing
   * panels, preserving 100% of structural beams, studs, mid-rails, posts, corbels,
   * mullions, and wainscoting while cleanly replacing weathered plaster & brick bays.
   */
  public getOrCreateWallComposite(itemId: string): string | null {
    if (itemId === DEFAULT_SURFACE_ITEMS.wall) {
      return null;
    }
    const key = getCompositeCacheKey('wall', itemId);
    if (this.compositedKeys.has(key) && this.scene.textures.exists(key)) {
      this.cacheHits++;
      return key;
    }

    const matImg = this.loader.getMaterialImage(itemId);
    if (!matImg || !this.ensureShellAndMasks()) {
      return null;
    }

    this.cacheMisses++;
    const profile = getWallMaterialProfile(itemId);
    const homographies = buildWallPlaneHomographies(profile.tileRepeatUnitsPerMeter);
    const matSize = 384;
    const matPixels = this.sampleImagePixels(matImg, matSize, matSize);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = SHELL_W;
    outCanvas.height = SHELL_H;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return null;

    const outImg = outCtx.createImageData(SHELL_W, SHELL_H);
    const out = outImg.data;
    const mask = this.wallMaskPixels!;

    for (let y = 0; y < SHELL_H; y++) {
      for (let x = 0; x < SHELL_W; x++) {
        const idx = (y * SHELL_W + x) * 4;
        const mAlpha = mask[idx + 3]!;
        if (mAlpha === 0) continue;

        const planeId = decodeWallPlaneFromGreen(mask[idx + 1]!);
        if (!planeId) continue;

        const H = homographies[planeId];
        let mr: number;
        let mg: number;
        let mb: number;

        if (
          profile.horizontalSupersampleSideWalls &&
          (planeId === 'left_wall' || planeId === 'right_wall')
        ) {
          // 2-tap horizontal supersampling keeps steep receding vertical beadboard
          // grooves & botanical linework crisp with zero aliasing shimmer
          const [u1, v1] = applyHomography(H, x - 0.25, y);
          const [u2, v2] = applyHomography(H, x + 0.25, y);
          const [r1, g1, b1] = this.sampleBilinear(
            matPixels,
            matSize,
            u1 * matSize,
            v1 * matSize,
          );
          const [r2, g2, b2] = this.sampleBilinear(
            matPixels,
            matSize,
            u2 * matSize,
            v2 * matSize,
          );
          mr = (r1 + r2) * 0.5;
          mg = (g1 + g2) * 0.5;
          mb = (b1 + b2) * 0.5;
        } else {
          const [u, v] = applyHomography(H, x, y);
          [mr, mg, mb] = this.sampleBilinear(
            matPixels,
            matSize,
            u * matSize,
            v * matSize,
          );
        }

        // Restrained material contrast tuning around midpoint 128
        if (profile.contrast !== 1.0) {
          mr = 128 + (mr - 128) * profile.contrast;
          mg = 128 + (mg - 128) * profile.contrast;
          mb = 128 + (mb - 128) * profile.contrast;
        }

        // Decode smooth architectural edge AO & daylight gradient (neutral = 200 -> 1.0)
        // Zero old peeling-plaster cracks or brick mortar bleed!
        const archLight = (mask[idx]! / 200) * profile.brightness;
        const warmth = mask[idx + 2]! / 200; // >1.0 gently warms sunlit window reveals
        const grain = 1 + watercolorPaperGrain(x, y) * profile.paperGrain;

        const rScale = archLight * grain * (warmth > 1.02 ? 1.025 : 1.0);
        const gScale = archLight * grain * (warmth > 1.02 ? 1.01 : 1.0);
        const bScale = archLight * grain * (warmth > 1.02 ? 0.985 : 1.0);

        out[idx] = Math.max(0, Math.min(255, Math.round(mr * rScale)));
        out[idx + 1] = Math.max(0, Math.min(255, Math.round(mg * gScale)));
        out[idx + 2] = Math.max(0, Math.min(255, Math.round(mb * bScale)));
        // Full opaque fill inside authored panel interior (alpha=255) with crisp AA edges
        out[idx + 3] = mAlpha;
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
   * Calibrated perspective-projected floor composite using Maple Row's true measured
   * vanishing point `(640, 397)`, low-frequency illumination transfer (sunlit window
   * shafts without old oak plank seam bleed), 2x2 rear supersampling (zero moiré),
   * baseboard contact AO, and material-specific matte vs satin surface response.
   */
  public getOrCreateFloorComposite(itemId: string): string | null {
    const key = getCompositeCacheKey('floor', itemId);
    if (this.compositedKeys.has(key) && this.scene.textures.exists(key)) {
      this.cacheHits++;
      return key;
    }

    const matImg = this.loader.getMaterialImage(itemId);
    if (!matImg || !this.ensureShellAndMasks()) {
      return null;
    }

    this.cacheMisses++;
    const profile = getFloorMaterialProfile(itemId);
    const matSize = 384;
    const matPixels = this.sampleImagePixels(matImg, matSize, matSize);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = SHELL_W;
    outCanvas.height = SHELL_H;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return null;

    const outImg = outCtx.createImageData(SHELL_W, SHELL_H);
    const out = outImg.data;
    const mask = this.floorMaskPixels!;
    const illum = this.floorIllumMap!;

    const vanishX = MEASURED_VANISHING_POINT.x;
    const vanishY = MEASURED_VANISHING_POINT.y;

    for (let y = 568; y < SHELL_H; y++) {
      const dy = Math.max(16, y - vanishY);
      const z = (SHELL_H - vanishY) / dy; // 1.0 at foreground bottom, ~1.79 at back wall
      const vWorld = (z - 1.0) * profile.depthScale * matSize;

      // Gentle atmospheric perspective falloff toward the rear wainscoting
      const distFade = Math.max(0.93, Math.min(1.0, 1.05 - (z - 1.0) * 0.07));
      const useRearSupersample = z > 1.28;

      // Vertical footprint step for 2x2 supersampling on receding rear tiles
      const zPrev = (SHELL_H - vanishY) / Math.max(16, y - 0.32 - vanishY);
      const zNext = (SHELL_H - vanishY) / Math.max(16, y + 0.32 - vanishY);
      const vPrev = (zPrev - 1.0) * profile.depthScale * matSize;
      const vNext = (zNext - 1.0) * profile.depthScale * matSize;

      for (let x = 0; x < SHELL_W; x++) {
        const pxIdx = y * SHELL_W + x;
        const idx = pxIdx * 4;
        const mAlpha = mask[idx + 3]!;
        if (mAlpha === 0) continue;

        let mr: number;
        let mg: number;
        let mb: number;

        if (useRearSupersample) {
          // 2x2 supersampled bilinear lookup eliminates moiré on encaustic & herringbone tiles
          const uA =
            (((x - 0.28 - vanishX) * zPrev) / SHELL_W) * profile.tilesAcrossFront * matSize +
            matSize * 128;
          const uB =
            (((x + 0.28 - vanishX) * zPrev) / SHELL_W) * profile.tilesAcrossFront * matSize +
            matSize * 128;
          const uC =
            (((x - 0.28 - vanishX) * zNext) / SHELL_W) * profile.tilesAcrossFront * matSize +
            matSize * 128;
          const uD =
            (((x + 0.28 - vanishX) * zNext) / SHELL_W) * profile.tilesAcrossFront * matSize +
            matSize * 128;

          const [rA, gA, bA] = this.sampleBilinear(matPixels, matSize, uA, vPrev);
          const [rB, gB, bB] = this.sampleBilinear(matPixels, matSize, uB, vPrev);
          const [rC, gC, bC] = this.sampleBilinear(matPixels, matSize, uC, vNext);
          const [rD, gD, bD] = this.sampleBilinear(matPixels, matSize, uD, vNext);

          mr = (rA + rB + rC + rD) * 0.25;
          mg = (gA + gB + gC + gD) * 0.25;
          mb = (bA + bB + bC + bD) * 0.25;
        } else {
          const uWorld =
            (((x - vanishX) * z) / SHELL_W) * profile.tilesAcrossFront * matSize +
            matSize * 128;
          [mr, mg, mb] = this.sampleBilinear(matPixels, matSize, uWorld, vWorld);
        }

        // Low-frequency sunlit shaft illumination (zero old oak plank seam bleed!)
        const smoothLum = illum[pxIdx] || 0.67;
        const rawRatio = smoothLum / 0.67;
        const clampedRatio = Math.max(0.74, Math.min(1.22, rawRatio));

        // Baseboard & timber column contact AO strictly within 10px of floor top boundary
        const distFromWall = Math.max(0, y - getTracedFloorTopY(x));
        const wallAoT = Math.min(1, distFromWall / 10);
        const wallAo = 0.84 + 0.16 * (wallAoT * wallAoT * (3 - 2 * wallAoT));

        // Material-specific response to diagonal storefront sun shafts
        const sunIntensity = Math.max(0, Math.min(1, (smoothLum - 0.69) / 0.16));
        const shade =
          clampedRatio *
          distFade *
          wallAo *
          profile.baseBrightness *
          (1 + sunIntensity * profile.sunShaftLift);

        // Subtle watercolor cold-press paper grain
        const grain = 1 + watercolorPaperGrain(x, y) * (profile.matteMineral ? 0.022 : 0.015);

        // Restrained satin lift inside bright sunlit window shafts (0 for matte slate & terracotta!)
        const satinAdd = profile.satinSheen > 0 ? sunIntensity * profile.satinSheen * 255 : 0;
        const warmR = sunIntensity > 0.05 ? 1 + sunIntensity * (profile.warmSunBias - 1) : 1;
        const warmB = sunIntensity > 0.05 ? 1 - sunIntensity * (profile.warmSunBias - 1) * 0.7 : 1;

        out[idx] = Math.max(
          0,
          Math.min(255, Math.round(mr * shade * grain * warmR + satinAdd)),
        );
        out[idx + 1] = Math.max(
          0,
          Math.min(255, Math.round(mg * shade * grain + satinAdd * 0.96)),
        );
        out[idx + 2] = Math.max(
          0,
          Math.min(255, Math.round(mb * shade * grain * warmB + satinAdd * 0.88)),
        );
        out[idx + 3] = mAlpha;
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
   * Full-width 1280x104 counter worktop finish composite using grain-free broad bevel
   * form shading (preventing old oak plank streaks from bleeding into Ivory Marble or
   * Charcoal Soapstone), crisp hand-inked top/bottom rim outlines, and material-specific
   * storefront daylight specular/roughness response.
   */
  public getOrCreateCounterComposite(itemId: string): string | null {
    if (itemId === DEFAULT_SURFACE_ITEMS.counter) {
      return null;
    }
    const key = getCompositeCacheKey('counter', itemId);
    if (this.compositedKeys.has(key) && this.scene.textures.exists(key)) {
      this.cacheHits++;
      return key;
    }

    const matImg = this.loader.getMaterialImage(itemId);
    if (!matImg || !this.ensureCounterBaseAndMask()) {
      return null;
    }

    this.cacheMisses++;
    const profile = getCounterMaterialProfile(itemId);
    const cw = COUNTER_CROP_NATIVE.dw;
    const ch = COUNTER_CROP_NATIVE.dh;
    const matW = profile.tileRepeatW;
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
    const rowShade = this.counterRowShade!;

    for (let y = 0; y < ch; y++) {
      const ty = Math.min(matH - 1, (y / ch) * matH);
      const yFormShade = rowShade[y] ?? 1.0;

      // Subtle bevel rim catch-light along the front chamfer (y ≈ 75..85)
      const bevelDist = Math.abs(y - 80) / 5.5;
      const bevelBand = bevelDist < 1 ? (1 - bevelDist * bevelDist) * profile.bevelCatchlight : 0;

      // Top worktop plane receives gentle bounced skylight from the 3 storefront bays
      const isTopSurface = y >= 4 && y <= 76;

      for (let x = 0; x < cw; x++) {
        const idx = (y * cw + x) * 4;
        const mAlpha = mask[idx + 3]!;
        if (mAlpha === 0) continue;

        const br = base[idx]!;
        const bg = base[idx + 1]!;
        const bb = base[idx + 2]!;
        const baseLum = (0.299 * br + 0.587 * bg + 0.114 * bb) / 255;

        // Preserve ONLY the true structural dark hand-inked top/bottom rim outlines
        if ((y <= 6 || y >= ch - 8) && baseLum < 0.25) {
          out[idx] = Math.round(br * 0.9);
          out[idx + 1] = Math.round(bg * 0.9);
          out[idx + 2] = Math.round(bb * 0.9);
          out[idx + 3] = Math.round(mAlpha * 0.9);
          continue;
        }

        const [rawR, rawG, rawB] = this.sampleBilinearRect(
          matPixels,
          matW,
          matH,
          x % matW,
          ty,
        );

        let mr = 128 + (rawR - 128) * profile.contrast;
        let mg = 128 + (rawG - 128) * profile.contrast;
        let mb = 128 + (rawB - 128) * profile.contrast;

        // Coherent soft storefront window bounce across top surface (left & center bays)
        let windowBounce = 0;
        if (isTopSurface && profile.specularStrength > 0) {
          const dLeft = (x - 468) / 170;
          const dCenter = (x - 735) / 185;
          const dRight = (x - 990) / 160;
          const yBell = 1 - Math.abs((y - 36) / 38);
          const bounce =
            Math.max(0, yBell) *
            (Math.exp(-dLeft * dLeft) * 0.72 +
              Math.exp(-dCenter * dCenter) * 0.92 +
              Math.exp(-dRight * dRight) * 0.55);
          windowBounce = bounce * profile.specularStrength;
        }

        const grain = 1 + watercolorPaperGrain(x, y) * 0.014;
        const shade = yFormShade * profile.brightness * grain;
        const specAdd = (windowBounce + bevelBand) * 255;

        out[idx] = Math.max(0, Math.min(255, Math.round(mr * shade + specAdd * 1.02)));
        out[idx + 1] = Math.max(0, Math.min(255, Math.round(mg * shade + specAdd * 0.99)));
        out[idx + 2] = Math.max(0, Math.min(255, Math.round(mb * shade + specAdd * 0.93)));
        out[idx + 3] = mAlpha;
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
    const key = getCompositeCacheKey('cabinet', itemId);
    if (this.compositedKeys.has(key) && this.scene.textures.exists(key)) {
      this.cacheHits++;
      return key;
    }
    if (!this.ensureCabinetBase()) {
      return null;
    }

    this.cacheMisses++;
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

  private sampleBilinearRect(
    pixels: Uint8ClampedArray,
    w: number,
    h: number,
    u: number,
    v: number,
  ): readonly [number, number, number] {
    const ux = ((u % w) + w) % w;
    const vy = Math.max(0, Math.min(h - 1.001, v));
    const x0 = Math.floor(ux);
    const y0 = Math.floor(vy);
    const x1 = (x0 + 1) % w;
    const y1 = Math.min(h - 1, y0 + 1);
    const fx = ux - x0;
    const fy = vy - y0;

    const i00 = (y0 * w + x0) * 4;
    const i10 = (y0 * w + x1) * 4;
    const i01 = (y1 * w + x0) * 4;
    const i11 = (y1 * w + x1) * 4;

    const w00 = (1 - fx) * (1 - fy);
    const w10 = fx * (1 - fy);
    const w01 = (1 - fx) * fy;
    const w11 = fx * fy;

    return [
      pixels[i00]! * w00 + pixels[i10]! * w10 + pixels[i01]! * w01 + pixels[i11]! * w11,
      pixels[i00 + 1]! * w00 +
        pixels[i10 + 1]! * w10 +
        pixels[i01 + 1]! * w01 +
        pixels[i11 + 1]! * w11,
      pixels[i00 + 2]! * w00 +
        pixels[i10 + 2]! * w10 +
        pixels[i01 + 2]! * w01 +
        pixels[i11 + 2]! * w11,
    ];
  }

  private ensureShellAndMasks(): boolean {
    if (
      this.shellPixels &&
      this.wallMaskPixels &&
      this.floorMaskPixels &&
      this.floorIllumMap
    ) {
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
    this.floorIllumMap = computeLowFreqFloorIllumination(
      this.shellPixels,
      this.floorMaskPixels,
      SHELL_W,
      SHELL_H,
    );
    return true;
  }

  private ensureCounterBaseAndMask(): boolean {
    if (this.counterBasePixels && this.counterMaskPixels && this.counterRowShade) {
      return true;
    }
    const counterImg = this.loader.getCounterSlabDefaultImage();
    const counterMask = this.loader.getMaskImage('counter');
    if (!counterImg || !counterMask) {
      return false;
    }

    const cw = COUNTER_CROP_NATIVE.dw;
    const ch = COUNTER_CROP_NATIVE.dh;
    const baseCanvas = document.createElement('canvas');
    baseCanvas.width = cw;
    baseCanvas.height = ch;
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
      cw,
      ch,
    );
    this.counterBasePixels = bctx.getImageData(0, 0, cw, ch).data;
    this.counterMaskPixels = this.sampleImagePixels(counterMask, cw, ch);

    // Compute smooth grain-free vertical bevel form shading by averaging luminance
    // across each horizontal row (erasing local oak grain streaks while preserving
    // the sunlit top worktop, front chamfer lip, and shaded underside bullnose!)
    const rawRow = new Float32Array(ch);
    for (let y = 0; y < ch; y++) {
      let sum = 0;
      for (let x = 0; x < cw; x += 2) {
        const o = (y * cw + x) * 4;
        sum +=
          (0.299 * this.counterBasePixels[o]! +
            0.587 * this.counterBasePixels[o + 1]! +
            0.114 * this.counterBasePixels[o + 2]!) /
          255;
      }
      rawRow[y] = sum / (cw / 2);
    }

    // Smooth vertical bevel curve (radius 2 rows) normalized against top worktop mean
    const topMean = (rawRow[24]! + rawRow[36]! + rawRow[48]!) / 3 || 0.66;
    const smoothRow = new Float32Array(ch);
    for (let y = 0; y < ch; y++) {
      let s = 0;
      let c = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const ny = Math.max(0, Math.min(ch - 1, y + dy));
        s += rawRow[ny]!;
        c++;
      }
      const norm = s / c / topMean;
      smoothRow[y] = Math.max(0.72, Math.min(1.09, norm));
    }
    this.counterRowShade = smoothRow;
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
