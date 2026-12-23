import Phaser from 'phaser';
import {
  MEASURED_WINDOW_BAYS,
  SHELL_LOGICAL_HEIGHT,
  SHELL_LOGICAL_WIDTH,
} from '../../game/customization/restaurantAnchors';
import { RENDER_BAND_LIMITS_25D } from './depthSorter25d';

export type PrototypeAtmosphereMode = 'daylight' | 'evening';

const TEX_SUN_SHAFTS = 'rc25d_cached_sun_shafts';
const TEX_PENDANT_GLOW = 'rc25d_cached_pendant_glow';
const TEX_EVENING_GRADE = 'rc25d_cached_evening_grade';

export interface AtmosphereLightingRig {
  readonly sunShaftsImage: Phaser.GameObjects.Image;
  readonly eveningGradeImage: Phaser.GameObjects.Image;
  readonly pendantGlows: readonly Phaser.GameObjects.Image[];
  readonly floorBouncePools: readonly Phaser.GameObjects.Image[];
  readonly sconceGlow: Phaser.GameObjects.Image;
  setMode: (mode: PrototypeAtmosphereMode) => void;
  updatePulse: (elapsedSec: number, animated: boolean) => void;
  destroy: () => void;
}

/**
 * Generates and caches a single 640x360 offscreen sunlight-shaft texture aligned
 * directly to Maple Row's three storefront window bays and directional cast vector.
 * Zero per-frame canvas drawing or blur filters.
 */
function ensureSunShaftsTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEX_SUN_SHAFTS)) return;
  const w = 640;
  const h = 360;
  const sx = w / SHELL_LOGICAL_WIDTH;
  const sy = h / SHELL_LOGICAL_HEIGHT;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bays = [
    { rect: MEASURED_WINDOW_BAYS.bayLeft, alpha: 0.22 },
    { rect: MEASURED_WINDOW_BAYS.bayCenter, alpha: 0.26 },
    { rect: MEASURED_WINDOW_BAYS.bayRight, alpha: 0.20 },
  ];

  for (const bay of bays) {
    const x0 = bay.rect.x * sx;
    const x1 = (bay.rect.x + bay.rect.width) * sx;
    const yTop = (bay.rect.y + 42) * sy;
    const yBot = 572 * sy;
    const skewX = 94 * sx;

    const grad = ctx.createLinearGradient(x0, yTop, x0 + skewX * 0.85, yBot);
    grad.addColorStop(0, `rgba(255, 241, 200, ${bay.alpha})`);
    grad.addColorStop(0.55, `rgba(255, 234, 182, ${(bay.alpha * 0.62).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(255, 228, 170, 0)');

    ctx.save();
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x0 + 8 * sx, yTop);
    ctx.lineTo(x1 - 6 * sx, yTop);
    ctx.lineTo(x1 + skewX, yBot);
    ctx.lineTo(x0 + skewX * 0.52, yBot);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Soft bounced window highlight strip along the mid-floor
  const floorBounce = ctx.createRadialGradient(
    360,
    256,
    24,
    360,
    256,
    220,
  );
  floorBounce.addColorStop(0, 'rgba(255, 244, 214, 0.16)');
  floorBounce.addColorStop(0.6, 'rgba(255, 236, 194, 0.06)');
  floorBounce.addColorStop(1, 'rgba(255, 230, 180, 0)');
  ctx.fillStyle = floorBounce;
  ctx.fillRect(0, 180, w, 180);

  scene.textures.addCanvas(TEX_SUN_SHAFTS, canvas);
}

/**
 * Single reusable 256x256 warm tungsten radial light pool cached once and shared
 * by all 3 ceiling pendants, wall sconces, and floor bounce pools (~0.25 MB total).
 */
function ensurePendantGlowTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEX_PENDANT_GLOW)) return;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, cx);
  grad.addColorStop(0, 'rgba(255, 238, 188, 0.92)');
  grad.addColorStop(0.24, 'rgba(255, 206, 124, 0.52)');
  grad.addColorStop(0.58, 'rgba(242, 166, 78, 0.18)');
  grad.addColorStop(1, 'rgba(232, 140, 56, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  scene.textures.addCanvas(TEX_PENDANT_GLOW, canvas);
}

/**
 * Cached 640x360 warm-center / twilight-edge evening atmospheric wash so the
 * evening scene feels cohesive and cozy without washing out painted woodwork.
 */
function ensureEveningGradeTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEX_EVENING_GRADE)) return;
  const w = 640;
  const h = 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Base cool-warm twilight wash (soft indigo-plum shadow in upper corners & window sills)
  ctx.fillStyle = 'rgba(30, 26, 56, 0.42)';
  ctx.fillRect(0, 0, w, h);

  // Carve warmer, clearer pool over the interior dining tables & service counter
  ctx.globalCompositeOperation = 'destination-out';
  const warmCenter = ctx.createRadialGradient(340, 245, 36, 340, 225, 330);
  warmCenter.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
  warmCenter.addColorStop(0.6, 'rgba(0, 0, 0, 0.28)');
  warmCenter.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = warmCenter;
  ctx.fillRect(0, 0, w, h);

  // Restore normal blending and add subtle warm candle-gold lift near lower lamps
  ctx.globalCompositeOperation = 'source-over';
  const amberLift = ctx.createRadialGradient(355, 195, 16, 355, 210, 240);
  amberLift.addColorStop(0, 'rgba(255, 178, 86, 0.14)');
  amberLift.addColorStop(0.6, 'rgba(235, 145, 68, 0.05)');
  amberLift.addColorStop(1, 'rgba(235, 145, 68, 0)');
  ctx.fillStyle = amberLift;
  ctx.fillRect(0, 0, w, h);

  scene.textures.addCanvas(TEX_EVENING_GRADE, canvas);
}

export function buildAtmosphereLightingRig(
  scene: Phaser.Scene,
  pendantPositions: readonly { readonly x: number; readonly y: number }[],
  sconcePosition: { readonly x: number; readonly y: number },
): AtmosphereLightingRig {
  ensureSunShaftsTexture(scene);
  ensurePendantGlowTexture(scene);
  ensureEveningGradeTexture(scene);

  const sunShaftsImage = scene.add
    .image(0, 0, TEX_SUN_SHAFTS)
    .setOrigin(0, 0)
    .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
    .setBlendMode(Phaser.BlendModes.SCREEN)
    .setDepth(RENDER_BAND_LIMITS_25D.ATMOSPHERE_LIGHTING - 0.1)
    .setAlpha(0.75);

  const eveningGradeImage = scene.add
    .image(0, 0, TEX_EVENING_GRADE)
    .setOrigin(0, 0)
    .setDisplaySize(SHELL_LOGICAL_WIDTH, SHELL_LOGICAL_HEIGHT)
    .setDepth(RENDER_BAND_LIMITS_25D.ATMOSPHERE_LIGHTING)
    .setAlpha(0);

  const pendantGlows = pendantPositions.map((pos) =>
    scene.add
      .image(pos.x, pos.y + 84, TEX_PENDANT_GLOW)
      .setOrigin(0.5, 0.5)
      .setDisplaySize(164, 164)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(RENDER_BAND_LIMITS_25D.CEILING_LIGHT_GLOW)
      .setAlpha(0.18),
  );

  // Subtle warm light pools resting on the floor beneath each pendant in Evening mode
  const floorBouncePools = pendantPositions.map((pos, idx) =>
    scene.add
      .image(pos.x, idx === 1 ? 540 : 514, TEX_PENDANT_GLOW)
      .setOrigin(0.5, 0.5)
      .setDisplaySize(idx === 1 ? 260 : 210, idx === 1 ? 82 : 66)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(RENDER_BAND_LIMITS_25D.FLOOR_MATERIAL + 0.4)
      .setAlpha(0),
  );

  const sconceGlow = scene.add
    .image(sconcePosition.x, sconcePosition.y - 8, TEX_PENDANT_GLOW)
    .setOrigin(0.5, 0.5)
    .setDisplaySize(132, 132)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setDepth(RENDER_BAND_LIMITS_25D.WALL_DECOR + 0.4)
    .setAlpha(0.14);

  let currentMode: PrototypeAtmosphereMode = 'daylight';

  const applyStaticLevels = (mode: PrototypeAtmosphereMode): void => {
    currentMode = mode;
    const isEvening = mode === 'evening';

    sunShaftsImage.setAlpha(isEvening ? 0 : 0.78).setVisible(!isEvening);
    eveningGradeImage.setAlpha(isEvening ? 0.94 : 0).setVisible(isEvening);

    for (const glow of pendantGlows) {
      glow.setDisplaySize(isEvening ? 248 : 164, isEvening ? 236 : 164);
      glow.setAlpha(isEvening ? 0.58 : 0.18);
    }
    for (let i = 0; i < floorBouncePools.length; i++) {
      const pool = floorBouncePools[i]!;
      pool.setAlpha(isEvening ? (i === 1 ? 0.24 : 0.18) : 0).setVisible(isEvening);
    }
    sconceGlow
      .setDisplaySize(isEvening ? 172 : 120, isEvening ? 172 : 120)
      .setAlpha(isEvening ? 0.46 : 0.12);
  };

  applyStaticLevels('daylight');

  return {
    sunShaftsImage,
    eveningGradeImage,
    pendantGlows,
    floorBouncePools,
    sconceGlow,
    setMode: (mode) => applyStaticLevels(mode),
    updatePulse: (elapsedSec, animated) => {
      if (!animated) return;
      const isEvening = currentMode === 'evening';
      const baseGlow = isEvening ? 0.58 : 0.18;
      const amp = isEvening ? 0.045 : 0.02;
      for (let i = 0; i < pendantGlows.length; i++) {
        const wave = Math.sin(elapsedSec * 1.9 + i * 1.4);
        pendantGlows[i]!.setAlpha(baseGlow + wave * amp);
      }
      if (isEvening) {
        sconceGlow.setAlpha(0.46 + Math.sin(elapsedSec * 2.3 + 0.7) * 0.035);
      }
    },
    destroy: () => {
      sunShaftsImage.destroy();
      eveningGradeImage.destroy();
      for (const g of pendantGlows) g.destroy();
      for (const p of floorBouncePools) p.destroy();
      sconceGlow.destroy();
    },
  };
}
