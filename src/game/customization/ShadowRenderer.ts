import Phaser from 'phaser';
import type { ShadowFootprintKind } from './customizationTypes';
import type { ExteriorTimeOfDay } from './exteriorResolver';

export type ExtendedShadowKind = Exclude<ShadowFootprintKind, 'none'> | 'counter_prop';
export type ShadowTimeBand = 'daylight' | 'evening';

/**
 * Coherent interior cast-shadow vector matching Maple Row's painted storefront
 * sunlight shafts (light enters from upper-left/center bays toward foreground-right).
 */
export const SHADOW_CAST_DIRECTION = {
  dx: 0.44,
  dy: 0.89,
} as const;

/** Warm plum-umber watercolor shadow pigment (`#3A241E`), never flat cold grey/black. */
const SHADOW_RGB = '58, 36, 30';

export interface ShadowTextureEntry {
  readonly textureKey: string;
  readonly canvasWidth: number;
  readonly canvasHeight: number;
  /** Origin placing the shadow sprite cleanly on the object's floor-contact baseline (worldX, worldY). */
  readonly originX: number;
  readonly originY: number;
}

export interface ShadowCacheStats {
  readonly hits: number;
  readonly misses: number;
  readonly cachedKeys: readonly string[];
}

export function resolveShadowTimeBand(timeOfDay: ExteriorTimeOfDay): ShadowTimeBand {
  return timeOfDay === 'blue_hour' || timeOfDay === 'night' ? 'evening' : 'daylight';
}

export function quantizeShadowWidth(displayWidth: number): number {
  return Math.max(28, Math.round(displayWidth / 4) * 4);
}

export function buildShadowCacheKey(
  kind: ExtendedShadowKind,
  displayWidth: number,
  timeBand: ShadowTimeBand,
): string {
  const qW = quantizeShadowWidth(displayWidth);
  return `rc_shadow_${kind}_${qW}_${timeBand}`;
}

export interface FootprintShadowContactPoint {
  readonly nx: number;
  readonly ny: number;
  readonly radiusXRatio: number;
  readonly radiusYRatio: number;
  readonly contactStrength: number;
  readonly castWeight: number;
}

export interface FootprintShadowInput {
  readonly contactOriginX: number;
  readonly contactOriginY: number;
  readonly footContacts: readonly FootprintShadowContactPoint[];
  readonly underBodyOcclusion: {
    readonly nx: number;
    readonly ny: number;
    readonly rxRatio: number;
    readonly ryRatio: number;
    readonly alpha: number;
  };
  readonly canopyCast: {
    readonly nx: number;
    readonly ny: number;
    readonly rxRatio: number;
    readonly ryRatio: number;
    readonly alpha: number;
    readonly lengthRatio: number;
  };
  readonly isCircularBase?: boolean;
}

export function buildFootprintShadowCacheKey(
  profileId: string,
  displayWidth: number,
  timeBand: ShadowTimeBand,
): string {
  const qW = Math.max(20, Math.round(displayWidth / 4) * 4);
  return `rc_fp_shadow_${profileId}_${qW}_${timeBand}`;
}

export interface ShadowSpec {
  readonly canvasW: number;
  readonly canvasH: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly footprintW: number;
  readonly footprintH: number;
  readonly castOffsetX: number;
  readonly castOffsetY: number;
  readonly castAlphaScale: number;
  readonly contactAlphaScale: number;
}

export function computeShadowSpec(
  kind: ExtendedShadowKind,
  quantizedWidth: number,
  timeBand: ShadowTimeBand,
): ShadowSpec {
  const isEvening = timeBand === 'evening';
  const castFactor = isEvening ? 0.42 : 1.0;
  const castAlphaScale = isEvening ? 0.68 : 1.0;
  const contactAlphaScale = isEvening ? 1.05 : 1.0;

  let footprintW = quantizedWidth * 0.86;
  let footprintH = Math.max(16, Math.round(footprintW * 0.23));
  let castLen = Math.max(12, Math.round(quantizedWidth * 0.16));

  if (kind === 'table_round') {
    footprintW = quantizedWidth * 0.86;
    footprintH = Math.max(18, Math.round(footprintW * 0.24));
    castLen = Math.max(16, Math.round(quantizedWidth * 0.18));
  } else if (kind === 'table_square') {
    footprintW = quantizedWidth * 0.9;
    footprintH = Math.max(18, Math.round(footprintW * 0.23));
    castLen = Math.max(16, Math.round(quantizedWidth * 0.18));
  } else if (kind === 'chair') {
    footprintW = quantizedWidth * 0.72;
    footprintH = Math.max(13, Math.round(footprintW * 0.25));
    castLen = Math.max(11, Math.round(quantizedWidth * 0.17));
  } else if (kind === 'bench') {
    footprintW = quantizedWidth * 0.92;
    footprintH = Math.max(15, Math.round(footprintW * 0.14));
    castLen = Math.max(10, Math.round(quantizedWidth * 0.11));
  } else if (kind === 'plant') {
    footprintW = quantizedWidth * 0.56;
    footprintH = Math.max(15, Math.round(footprintW * 0.28));
    castLen = Math.max(16, Math.round(quantizedWidth * 0.2));
  } else if (kind === 'counter_prop') {
    footprintW = quantizedWidth * 0.86;
    footprintH = Math.max(13, Math.round(footprintW * 0.18));
    castLen = Math.max(8, Math.round(quantizedWidth * 0.11));
  }

  const castOffsetX = Math.round(castLen * SHADOW_CAST_DIRECTION.dx * castFactor * 1.45);
  const castOffsetY = Math.round(castLen * SHADOW_CAST_DIRECTION.dy * castFactor * 0.45);

  const padLeft = Math.ceil(footprintW * 0.72) + 18;
  const padRight = Math.ceil(footprintW * 0.78) + Math.abs(castOffsetX) + 22;
  const padTop = Math.ceil(footprintH * 0.85) + 14;
  const padBottom = Math.ceil(footprintH * 0.95) + Math.abs(castOffsetY) + 18;

  return {
    canvasW: padLeft + padRight,
    canvasH: padTop + padBottom,
    anchorX: padLeft,
    anchorY: padTop,
    footprintW,
    footprintH,
    castOffsetX,
    castOffsetY,
    castAlphaScale,
    contactAlphaScale,
  };
}

/**
 * Generates and caches soft hand-painted watercolor/gouache contact + directional
 * floor shadows onto offscreen 2D canvases, registered once as Phaser textures.
 *
 * Replaces flat Phaser `Graphics` ovals while keeping zero per-frame blur loops
 * and full compatibility across Phaser.CANVAS and Phaser.AUTO/WebGL renderers.
 */
export class ShadowRenderer {
  private readonly scene: Phaser.Scene;
  private readonly cache = new Map<string, ShadowTextureEntry>();
  private cacheHits = 0;
  private cacheMisses = 0;

  public constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public getCacheStats(): ShadowCacheStats {
    return {
      hits: this.cacheHits,
      misses: this.cacheMisses,
      cachedKeys: Array.from(this.cache.keys()),
    };
  }

  public getOrCreateShadow(
    kind: ExtendedShadowKind,
    displayWidth: number,
    timeBand: ShadowTimeBand,
  ): ShadowTextureEntry | null {
    const qW = quantizeShadowWidth(displayWidth);
    const key = buildShadowCacheKey(kind, qW, timeBand);
    const existing = this.cache.get(key);
    if (existing && this.scene.textures.exists(key)) {
      this.cacheHits++;
      return existing;
    }

    this.cacheMisses++;
    const spec = computeShadowSpec(kind, qW, timeBand);
    const canvas = document.createElement('canvas');
    canvas.width = spec.canvasW;
    canvas.height = spec.canvasH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    this.paintWatercolorShadow(ctx, kind, spec);

    if (this.scene.textures.exists(key)) {
      this.scene.textures.remove(key);
    }
    this.scene.textures.addCanvas(key, canvas);

    const entry: ShadowTextureEntry = {
      textureKey: key,
      canvasWidth: spec.canvasW,
      canvasHeight: spec.canvasH,
      originX: spec.anchorX / spec.canvasW,
      originY: spec.anchorY / spec.canvasH,
    };
    this.cache.set(key, entry);
    return entry;
  }

  /**
   * Generates and caches a multi-leg localized watercolor footprint shadow whose
   * contact crevices and directional cast streaks align pixel-for-pixel with the
   * asset's measured leg tips or pot saucer base.
   *
   * Quantized to 4px width increments so drags and idle frames hit cache cleanly
   * with zero per-frame regeneration or blur passes.
   */
  public getOrCreateFootprintShadow(
    profileId: string,
    displayWidth: number,
    displayHeight: number,
    footprint: FootprintShadowInput,
    timeBand: ShadowTimeBand,
  ): ShadowTextureEntry | null {
    const qW = Math.max(20, Math.round(displayWidth / 4) * 4);
    const aspect = displayWidth > 0 ? displayHeight / displayWidth : 1;
    const qH = Math.max(20, Math.round(qW * aspect));
    const key = buildFootprintShadowCacheKey(profileId, qW, timeBand);
    const existing = this.cache.get(key);
    if (existing && this.scene.textures.exists(key)) {
      this.cacheHits++;
      return existing;
    }

    this.cacheMisses++;
    const isEvening = timeBand === 'evening';
    const castFactor = isEvening ? 0.44 : 1.0;
    const castAlphaScale = isEvening ? 0.68 : 1.0;
    const contactAlphaScale = isEvening ? 1.06 : 1.0;

    // Project all foot contacts relative to the sprite's floor-contact origin (0, 0)
    const originPxX = footprint.contactOriginX * qW;
    const originPxY = footprint.contactOriginY * qH;

    const castLen = Math.max(
      6,
      Math.round(qW * footprint.canopyCast.lengthRatio * castFactor),
    );
    const castDx = Math.round(castLen * SHADOW_CAST_DIRECTION.dx * 1.48);
    const castDy = Math.round(castLen * SHADOW_CAST_DIRECTION.dy * 0.42);

    let minRelX = -qW * 0.55;
    let maxRelX = qW * 0.55 + Math.max(0, castDx);
    let minRelY = -qH * 0.25;
    let maxRelY = qH * 0.25 + Math.max(0, castDy);

    for (const pt of footprint.footContacts) {
      const rx = pt.nx * qW - originPxX;
      const ry = pt.ny * qH - originPxY;
      const padX = Math.max(10, pt.radiusXRatio * qW * 2.2) + Math.abs(castDx) * 0.7;
      const padY = Math.max(8, pt.radiusYRatio * qW * 2.2) + Math.abs(castDy) * 0.7;
      if (rx - padX < minRelX) minRelX = rx - padX;
      if (rx + padX > maxRelX) maxRelX = rx + padX;
      if (ry - padY < minRelY) minRelY = ry - padY;
      if (ry + padY > maxRelY) maxRelY = ry + padY;
    }

    const pad = 16;
    const anchorX = Math.ceil(-minRelX) + pad;
    const anchorY = Math.ceil(-minRelY) + pad;
    const canvasW = Math.max(24, anchorX + Math.ceil(maxRelX) + pad);
    const canvasH = Math.max(24, anchorY + Math.ceil(maxRelY) + pad);

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // 1. Soft directional canopy/seat/tabletop cast shadow along Maple Row's sunlight vector
    const canopyX = anchorX + (footprint.canopyCast.nx * qW - originPxX) + castDx;
    const canopyY = anchorY + (footprint.canopyCast.ny * qH - originPxY) + castDy;
    this.drawSoftEllipse(
      ctx,
      canopyX,
      canopyY,
      Math.max(4, footprint.canopyCast.rxRatio * qW),
      Math.max(3, footprint.canopyCast.ryRatio * qW),
      footprint.canopyCast.alpha * castAlphaScale,
      0.26,
    );

    // 2. Broad, restrained under-furniture ambient occlusion pool unifying the legs on the floor
    const aoX = anchorX + (footprint.underBodyOcclusion.nx * qW - originPxX) + 1.5;
    const aoY = anchorY + (footprint.underBodyOcclusion.ny * qH - originPxY) + 0.5;
    this.drawSoftEllipse(
      ctx,
      aoX,
      aoY,
      Math.max(4, footprint.underBodyOcclusion.rxRatio * qW),
      Math.max(3, footprint.underBodyOcclusion.ryRatio * qW),
      footprint.underBodyOcclusion.alpha * contactAlphaScale,
      0.22,
    );

    // 3. Per-leg subtle directional floor cast streaks (gives discrete legs physical presence)
    if (!footprint.isCircularBase) {
      for (const pt of footprint.footContacts) {
        const fx = anchorX + (pt.nx * qW - originPxX);
        const fy = anchorY + (pt.ny * qH - originPxY);
        const streakLenX = castDx * 0.62 * pt.castWeight;
        const streakLenY = castDy * 0.56 * pt.castWeight;
        const rx = Math.max(3.5, pt.radiusXRatio * qW * 1.35);
        const ry = Math.max(2.0, pt.radiusYRatio * qW * 1.15);
        this.drawSoftEllipse(
          ctx,
          fx + streakLenX * 0.55,
          fy + streakLenY * 0.55,
          rx + Math.abs(streakLenX) * 0.42,
          ry + Math.abs(streakLenY) * 0.28,
          0.115 * pt.castWeight * castAlphaScale,
          0.2,
        );
      }
    }

    // 4. Crisp localized contact occlusion crevices directly at each measured leg tip / saucer base
    for (const pt of footprint.footContacts) {
      const fx = anchorX + (pt.nx * qW - originPxX);
      const fy = anchorY + (pt.ny * qH - originPxY);
      const baseRx = Math.max(3.2, pt.radiusXRatio * qW);
      const baseRy = Math.max(1.5, pt.radiusYRatio * qW * 0.78);

      // Soft watercolor contact penumbra shifted slightly along light direction
      this.drawSoftEllipse(
        ctx,
        fx + 1.0,
        fy + 0.5,
        baseRx * 1.42,
        baseRy * 1.18,
        0.22 * pt.contactStrength * contactAlphaScale,
        0.3,
      );
      // Flat tight contact crevice right where wood/ceramic meets the floor tile
      this.drawSoftEllipse(
        ctx,
        fx + 0.3,
        fy + 0.2,
        baseRx * 0.85,
        baseRy * 0.58,
        0.38 * pt.contactStrength * contactAlphaScale,
        0.44,
      );
    }

    if (this.scene.textures.exists(key)) {
      this.scene.textures.remove(key);
    }
    this.scene.textures.addCanvas(key, canvas);

    const entry: ShadowTextureEntry = {
      textureKey: key,
      canvasWidth: canvasW,
      canvasHeight: canvasH,
      originX: anchorX / canvasW,
      originY: anchorY / canvasH,
    };
    this.cache.set(key, entry);
    return entry;
  }

  private drawSoftEllipse(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    alpha: number,
    innerStop = 0.25,
  ): void {
    if (rx <= 0.5 || ry <= 0.5 || alpha <= 0.001) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, rx * innerStop * 0.2, 0, 0, rx);
    grad.addColorStop(0, `rgba(${SHADOW_RGB}, ${alpha.toFixed(3)})`);
    grad.addColorStop(Math.min(0.82, innerStop + 0.35), `rgba(${SHADOW_RGB}, ${(alpha * 0.58).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${SHADOW_RGB}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private paintWatercolorShadow(
    ctx: CanvasRenderingContext2D,
    kind: ExtendedShadowKind,
    spec: ShadowSpec,
  ): void {
    const { anchorX: ax, anchorY: ay, footprintW: fw, footprintH: fh } = spec;
    const cxCast = ax + spec.castOffsetX;
    const cyCast = ay + spec.castOffsetY;
    const ca = spec.castAlphaScale;
    const ct = spec.contactAlphaScale;

    if (kind === 'table_round') {
      // 1. Directional cast canopy shadow from round tabletop
      this.drawSoftEllipse(ctx, cxCast, cyCast + 1, fw * 0.62, fh * 0.72, 0.14 * ca, 0.3);
      // 2. Broad soft ambient occlusion under table skirt
      this.drawSoftEllipse(ctx, ax + 2, ay, fw * 0.54, fh * 0.6, 0.15 * ct, 0.22);
      // 3. Crisp central pedestal & claw-foot contact anchors
      this.drawSoftEllipse(ctx, ax, ay - 1, fw * 0.24, fh * 0.34, 0.26 * ct, 0.38);
      this.drawSoftEllipse(ctx, ax - fw * 0.14, ay + 1, fw * 0.1, fh * 0.18, 0.18 * ct, 0.3);
      this.drawSoftEllipse(ctx, ax + fw * 0.14, ay + 1, fw * 0.1, fh * 0.18, 0.18 * ct, 0.3);
      return;
    }

    if (kind === 'table_square') {
      // 1. Directional cast rectangle shadow softened via layered ellipses
      this.drawSoftEllipse(ctx, cxCast, cyCast + 1, fw * 0.6, fh * 0.7, 0.14 * ca, 0.32);
      // 2. Under-table ambient occlusion
      this.drawSoftEllipse(ctx, ax + 2, ay, fw * 0.54, fh * 0.56, 0.15 * ct, 0.25);
      // 3. Four corner leg contact anchors
      const lx = fw * 0.33;
      const ly = fh * 0.22;
      this.drawSoftEllipse(ctx, ax - lx, ay - ly * 0.6, fw * 0.12, fh * 0.22, 0.24 * ct, 0.35);
      this.drawSoftEllipse(ctx, ax + lx, ay - ly * 0.6, fw * 0.12, fh * 0.22, 0.24 * ct, 0.35);
      this.drawSoftEllipse(ctx, ax - lx, ay + ly * 0.7, fw * 0.13, fh * 0.24, 0.27 * ct, 0.38);
      this.drawSoftEllipse(ctx, ax + lx, ay + ly * 0.7, fw * 0.13, fh * 0.24, 0.27 * ct, 0.38);
      return;
    }

    if (kind === 'chair') {
      // 1. Soft directional cast from chair seat & backrest
      this.drawSoftEllipse(ctx, cxCast, cyCast, fw * 0.58, fh * 0.68, 0.13 * ca, 0.28);
      // 2. Subtle ambient pool under chair frame
      this.drawSoftEllipse(ctx, ax + 1, ay - 1, fw * 0.46, fh * 0.52, 0.12 * ct, 0.2);
      // 3. Four slender chair leg contact anchors
      const lx = fw * 0.28;
      const ly = fh * 0.24;
      this.drawSoftEllipse(ctx, ax - lx, ay - ly * 0.5, fw * 0.12, fh * 0.22, 0.22 * ct, 0.35);
      this.drawSoftEllipse(ctx, ax + lx, ay - ly * 0.5, fw * 0.12, fh * 0.22, 0.22 * ct, 0.35);
      this.drawSoftEllipse(ctx, ax - lx * 0.92, ay + ly * 0.6, fw * 0.13, fh * 0.24, 0.25 * ct, 0.38);
      this.drawSoftEllipse(ctx, ax + lx * 0.92, ay + ly * 0.6, fw * 0.13, fh * 0.24, 0.25 * ct, 0.38);
      return;
    }

    if (kind === 'bench') {
      // 1. Elongated soft directional cast forward-right of bench
      this.drawSoftEllipse(ctx, cxCast, cyCast + 1, fw * 0.56, fh * 0.78, 0.14 * ca, 0.32);
      // 2. Continuous under-bench ambient occlusion bar
      this.drawSoftEllipse(ctx, ax, ay, fw * 0.52, fh * 0.56, 0.16 * ct, 0.3);
      // 3. Twin left & right bench leg trestle contact anchors
      this.drawSoftEllipse(ctx, ax - fw * 0.35, ay, fw * 0.15, fh * 0.38, 0.24 * ct, 0.38);
      this.drawSoftEllipse(ctx, ax + fw * 0.35, ay, fw * 0.15, fh * 0.38, 0.24 * ct, 0.38);
      return;
    }

    if (kind === 'plant') {
      // 1. Soft dappled leafy canopy cast shadow down-right
      this.drawSoftEllipse(ctx, cxCast + 4, cyCast + 1, fw * 0.72, fh * 0.76, 0.13 * ca, 0.22);
      this.drawSoftEllipse(ctx, cxCast - fw * 0.12, cyCast + 3, fw * 0.44, fh * 0.52, 0.08 * ca, 0.2);
      // 2. Broad soft pot floor ambient occlusion
      this.drawSoftEllipse(ctx, ax + 1, ay, fw * 0.54, fh * 0.56, 0.16 * ct, 0.28);
      // 3. Crisp terracotta/ceramic planter base contact ring
      this.drawSoftEllipse(ctx, ax, ay - 1, fw * 0.34, fh * 0.38, 0.29 * ct, 0.42);
      return;
    }

    // counter_prop (POS register, tip jar, spice caddy grounded on counter worktop)
    this.drawSoftEllipse(ctx, cxCast, cyCast, fw * 0.56, fh * 0.64, 0.15 * ca, 0.3);
    this.drawSoftEllipse(ctx, ax, ay, fw * 0.48, fh * 0.5, 0.22 * ct, 0.35);
    this.drawSoftEllipse(ctx, ax, ay - 1, fw * 0.34, fh * 0.34, 0.27 * ct, 0.42);
  }
}
