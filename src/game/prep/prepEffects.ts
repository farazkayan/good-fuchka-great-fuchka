import Phaser from 'phaser';
import { ASSET_KEYS, LOADING_ASSET_KEYS } from '../assets/assetManifest';
import { COLORS, FONTS, TEXT_RESOLUTION } from '../constants';
import {
  PREP_FEEDBACK_CONFIG,
  getMotionDuration,
} from './prepFeedbackLogic';
import type { GarnishType, PlatterToppingType, TokAdditionType } from './prepState';
import type { DishType } from './recipes';

export interface PrepEffectOptions {
  readonly reducedMotion?: boolean;
}

/**
 * Brief curved flight of a crispy fuchka shell from the shell basket into a plate slot
 * when placed via tap, giving tap-to-place the same physical satisfaction as dragging.
 */
export function playShellFlightEffect(
  scene: Phaser.Scene,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  targetAngleDeg: number,
  options?: PrepEffectOptions,
): void {
  if (options?.reducedMotion) {
    return;
  }

  const flyer = scene.add
    .image(fromX, fromY, ASSET_KEYS.PREP_SHELL_WHOLE)
    .setScale(0.42)
    .setAngle(-12)
    .setAlpha(0.95)
    .setDepth(68);

  const midX = (fromX + toX) * 0.5;
  const midY = Math.min(fromY, toY) - 34;
  const duration = PREP_FEEDBACK_CONFIG.SHELL_FLIGHT_MS;

  scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration,
    ease: 'Cubic.easeOut',
    onUpdate: (tween) => {
      if (!flyer.active) return;
      const t = tween.getValue() ?? 0;
      const inv = 1 - t;
      flyer.x = inv * inv * fromX + 2 * inv * t * midX + t * t * toX;
      flyer.y = inv * inv * fromY + 2 * inv * t * midY + t * t * toY;
      flyer.setScale(0.42 + 0.14 * t);
      flyer.setAngle(-12 + (targetAngleDeg + 12) * t);
    },
    onComplete: () => {
      if (flyer.active) {
        flyer.destroy();
      }
    },
  });
}

/**
 * Brief hand-drawn serving plate glide from the stack onto the center assembly mat.
 */
export function playPlateGlideEffect(
  scene: Phaser.Scene,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  options?: PrepEffectOptions & { readonly dishType?: DishType },
): void {
  if (options?.reducedMotion) {
    return;
  }

  const isDoi = options?.dishType === 'doi_fuchka';
  const ghost = scene.add
    .image(
      fromX,
      fromY,
      isDoi ? ASSET_KEYS.PREP_DOI_PLATTER_BASE : ASSET_KEYS.PREP_PLATE_BASE,
    )
    .setScale(isDoi ? 0.44 : 0.56)
    .setAlpha(0.84)
    .setAngle(-8)
    .setDepth(66);

  scene.tweens.add({
    targets: ghost,
    x: toX,
    y: toY,
    scaleX: isDoi ? 0.72 : 0.9,
    scaleY: isDoi ? 0.72 : 0.9,
    angle: 0,
    alpha: 0,
    duration: PREP_FEEDBACK_CONFIG.PLATE_PLACE_MS - 35,
    ease: 'Cubic.easeOut',
    onComplete: () => {
      if (ghost.active) {
        ghost.destroy();
      }
    },
  });
}

/**
 * Crispy golden shell-shard burst when the player cracks a hollow fuchka shell open.
 * Uses irregular hand-drawn golden pastry flakes with warm plum-ink outlines.
 */
export function playShellCrackEffect(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
  options?: PrepEffectOptions,
): void {
  const reduced = Boolean(options?.reducedMotion);

  const ring = scene.add
    .ellipse(worldX, worldY - 4, 26, 20, 0xf6cf88, 0)
    .setStrokeStyle(2.4, COLORS.PLUM_INK, 0.52)
    .setDepth(65);

  scene.tweens.add({
    targets: ring,
    scaleX: reduced ? 1.45 : 2.05,
    scaleY: reduced ? 1.35 : 1.72,
    alpha: 0,
    duration: getMotionDuration(200, reduced, 75),
    ease: 'Cubic.easeOut',
    onComplete: () => {
      if (ring.active) ring.destroy();
    },
  });

  if (reduced) {
    return;
  }

  const shardColors = [0xf2be6b, 0xdd8d39, 0xfff1cf, 0xc9782b];
  const shardCount = 7;
  for (let i = 0; i < shardCount; i += 1) {
    const angle = (Math.PI * 2 * i) / shardCount + (i % 2 === 0 ? 0.22 : -0.16);
    const dist = 22 + (i % 3) * 10;
    const shard = scene.add.graphics().setPosition(worldX, worldY - 6).setDepth(66);
    const fill = shardColors[i % shardColors.length]!;
    const r = 3.2 + (i % 2) * 1.4;
    shard.fillStyle(fill, 1);
    shard.fillTriangle(-r, r * 0.6, r * 0.9, r * 0.4, 0, -r);
    shard.lineStyle(1.3, COLORS.PLUM_INK, 0.85);
    shard.strokeTriangle(-r, r * 0.6, r * 0.9, r * 0.4, 0, -r);

    const endX = worldX + Math.cos(angle) * dist;
    const peakY = worldY - 14 + Math.sin(angle) * (dist * 0.45);
    const endY = worldY + Math.sin(angle) * (dist * 0.65) + 4;

    scene.tweens.add({
      targets: shard,
      x: endX,
      y: peakY,
      angle: (i % 2 === 0 ? 1 : -1) * (65 + i * 18),
      duration: 145 + (i % 3) * 20,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (!shard.active) return;
        scene.tweens.add({
          targets: shard,
          y: endY,
          alpha: 0,
          scaleX: 0.45,
          scaleY: 0.45,
          duration: 145,
          ease: 'Quad.easeIn',
          onComplete: () => {
            if (shard.active) shard.destroy();
          },
        });
      },
    });
  }
}

/**
 * Hand-drawn spoon swoops in to scoop spiced Aloo & Chola filling into a cracked shell,
 * releasing subtle warm masala crumbs as the filling settles.
 */
export function playScoopFillEffect(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
  options?: PrepEffectOptions,
): void {
  const reduced = Boolean(options?.reducedMotion);
  if (reduced) {
    // Subtle warm confirmation ring without swooping utensils
    const ring = scene.add
      .ellipse(worldX, worldY - 4, 34, 24, 0xe8b95b, 0.16)
      .setStrokeStyle(2.2, 0xc78133, 0.7)
      .setDepth(66);
    scene.tweens.add({
      targets: ring,
      scaleX: 1.25,
      scaleY: 1.25,
      alpha: 0,
      duration: 130,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (ring.active) ring.destroy();
      },
    });
    return;
  }

  const spoon = scene.add
    .image(worldX + 46, worldY - 50, ASSET_KEYS.PREP_UTENSIL_SPOON)
    .setScale(0.55)
    .setAngle(16)
    .setAlpha(0.97)
    .setDepth(70);

  scene.tweens.add({
    targets: spoon,
    x: worldX + 16,
    y: worldY - 20,
    angle: -18,
    duration: PREP_FEEDBACK_CONFIG.SCOOP_SWOOP_MS,
    ease: 'Cubic.easeOut',
    onComplete: () => {
      if (!spoon.active) return;

      // Subtle warm spiced aloo & chola settle flecks
      const puffColors = [0xe8b95b, 0xd49546, 0xfff0c8, 0xb8722c];
      for (let i = 0; i < 5; i += 1) {
        const dot = scene.add
          .circle(
            worldX + (i - 2) * 5.5,
            worldY - 6,
            2.8 + (i % 2) * 0.9,
            puffColors[i % puffColors.length],
            0.92,
          )
          .setStrokeStyle(1, COLORS.PLUM_INK, 0.65)
          .setDepth(66);
        scene.tweens.add({
          targets: dot,
          x: dot.x + (i - 2) * 7,
          y: dot.y - 12 - (i % 2) * 6,
          alpha: 0,
          scaleX: 0.55,
          scaleY: 0.55,
          duration: 215,
          ease: 'Quad.easeOut',
          onComplete: () => {
            if (dot.active) dot.destroy();
          },
        });
      }

      scene.tweens.add({
        targets: spoon,
        x: worldX + 46,
        y: worldY - 56,
        angle: 12,
        alpha: 0,
        duration: PREP_FEEDBACK_CONFIG.SCOOP_RETRACT_MS,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          if (spoon.active) spoon.destroy();
        },
      });
    },
  });
}

/**
 * Tailored downward garnish sprinkle animation tuned to the actual ingredient:
 * crisp onion dices, fluttering cilantro leaves, green chili rings, or fine spice dusting.
 */
export function playGarnishSprinkleEffect(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
  garnish: GarnishType,
  options?: PrepEffectOptions,
): void {
  const reduced = Boolean(options?.reducedMotion);
  if (reduced) {
    return;
  }

  const paletteByGarnish: Record<GarnishType, readonly number[]> = {
    onion: [0xc94b76, 0xe789a9, 0xfff1f5],
    cilantro: [0x4c9e47, 0x73bf5f, 0x357a37],
    chili: [0x2f8f3d, 0x67b84a, 0xd94b38],
    bhaja_masala: [0xc97b2c, 0xe8a83e, 0x8f4e1e],
    black_salt: [0xf2b5c0, 0xffe4e8, 0xd98a98],
    boiled_egg: [0xfffdf3, 0xf7c948, 0xfae69e],
    mustard_oil: [0xe89b1e, 0xf6c343, 0xc77710],
    naga_chili: [0xd92e22, 0xff6b26, 0x9e1812],
  };

  const palette = paletteByGarnish[garnish];
  const isFineSpice =
    garnish === 'bhaja_masala' ||
    garnish === 'black_salt' ||
    garnish === 'boiled_egg';
  const count = isFineSpice ? 8 : 6;

  for (let i = 0; i < count; i += 1) {
    const spread = (i - (count - 1) / 2) * (isFineSpice ? 4.8 : 6.2);
    const startX = worldX + spread;
    const startY = worldY - (isFineSpice ? 32 : 26) - (i % 3) * 6;
    const fill = palette[i % palette.length]!;

    if (garnish === 'cilantro') {
      // Soft tiny leaf ellipse with gentle sway
      const leaf = scene.add
        .ellipse(startX, startY, 7, 4, fill, 0.96)
        .setStrokeStyle(1.1, COLORS.PLUM_INK, 0.75)
        .setAngle((i % 2 === 0 ? -1 : 1) * 28)
        .setDepth(66);

      scene.tweens.add({
        targets: leaf,
        x: startX + (i % 2 === 0 ? 5 : -5),
        y: worldY - 8 + (i % 2) * 4,
        angle: leaf.angle + (i % 2 === 0 ? 35 : -35),
        alpha: 0,
        scaleX: 0.72,
        scaleY: 0.72,
        duration: 245 + (i % 3) * 28,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          if (leaf.active) leaf.destroy();
        },
      });
    } else {
      const speck = scene.add
        .circle(
          startX,
          startY,
          isFineSpice ? 2.2 + (i % 2) * 0.7 : 2.9 + (i % 2) * 1.0,
          fill,
          0.98,
        )
        .setStrokeStyle(isFineSpice ? 0.8 : 1.1, COLORS.PLUM_INK, 0.7)
        .setDepth(66);

      scene.tweens.add({
        targets: speck,
        x: startX + spread * 0.25,
        y: worldY - 6 + (i % 2) * 5,
        alpha: 0,
        scaleX: 0.6,
        scaleY: 0.6,
        duration: (isFineSpice ? 255 : 220) + (i % 3) * 30,
        delay: isFineSpice ? i * 14 : i * 10,
        ease: 'Quad.easeIn',
        onComplete: () => {
          if (speck.active) speck.destroy();
        },
      });
    }
  }
}

/**
 * Brass ladle tilts over the center terracotta katori, pouring a cohesive amber tamarind
 * tok stream with droplets and concentric surface ripples inside the bowl.
 */
export function playTokPourEffect(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
  isExtra: boolean,
  options?: PrepEffectOptions,
): void {
  const reduced = Boolean(options?.reducedMotion);

  if (reduced) {
    const ripple = scene.add
      .ellipse(worldX, worldY - 5, 22, 13, 0xd87c35, 0)
      .setStrokeStyle(2.4, isExtra ? 0xffe094 : 0xf6c580, 0.9)
      .setDepth(68);
    scene.tweens.add({
      targets: ripple,
      scaleX: 1.85,
      scaleY: 1.65,
      alpha: 0,
      duration: 150,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (ripple.active) ripple.destroy();
      },
    });
    return;
  }

  const ladle = scene.add
    .image(worldX + 52, worldY - 72, LOADING_ASSET_KEYS.LOADING_TOK_LADLE)
    .setScale(0.56)
    .setAngle(10)
    .setDepth(72);

  scene.tweens.add({
    targets: ladle,
    x: worldX + 34,
    y: worldY - 54,
    angle: isExtra ? -28 : -23,
    duration: PREP_FEEDBACK_CONFIG.TOK_LADLE_TILT_MS,
    ease: 'Cubic.easeOut',
    onComplete: () => {
      if (!ladle.active) return;

      // Continuous tapered amber pour stream
      const stream = scene.add.graphics().setDepth(68);
      const streamColor = isExtra ? 0xa33e1a : 0x8f3f1d;
      stream.fillStyle(streamColor, 0.9);
      stream.fillRoundedRect(worldX - 3, worldY - 40, isExtra ? 7 : 5.5, 34, 3);
      stream.lineStyle(1.4, COLORS.PLUM_INK, 0.72);
      stream.strokeRoundedRect(worldX - 3, worldY - 40, isExtra ? 7 : 5.5, 34, 3);
      stream.setAlpha(0);

      scene.tweens.add({
        targets: stream,
        alpha: 0.95,
        duration: 60,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!stream.active) return;
          scene.tweens.add({
            targets: stream,
            alpha: 0,
            delay: isExtra ? 145 : 105,
            duration: 95,
            ease: 'Quad.easeIn',
            onComplete: () => {
              if (stream.active) stream.destroy();
            },
          });
        },
      });

      // Pouring tamarind droplets
      const dropCount = isExtra ? 6 : 4;
      for (let i = 0; i < dropCount; i += 1) {
        const drop = scene.add
          .ellipse(
            worldX + ((i % 3) - 1) * 3.5,
            worldY - 38,
            5.5,
            8.5,
            streamColor,
            0.95,
          )
          .setStrokeStyle(1.2, COLORS.PLUM_INK, 0.78)
          .setDepth(69);

        scene.tweens.add({
          targets: drop,
          y: worldY - 5,
          scaleY: 1.18,
          alpha: 0,
          delay: i * 32,
          duration: 180,
          ease: 'Quad.easeIn',
          onComplete: () => {
            if (drop.active) drop.destroy();
          },
        });
      }

      // Dual concentric warm surface ripples inside katori
      const rippleCount = isExtra ? 2 : 1;
      for (let r = 0; r < rippleCount; r += 1) {
        const ripple = scene.add
          .ellipse(worldX, worldY - 6, 17, 10, 0xd87c35, 0)
          .setStrokeStyle(2.3, r === 1 ? 0xffe6a6 : 0xf6c580, 0.88)
          .setDepth(68);

        scene.tweens.add({
          targets: ripple,
          scaleX: 2.35,
          scaleY: 2.05,
          alpha: 0,
          delay: 55 + r * 95,
          duration: 280,
          ease: 'Cubic.easeOut',
          onComplete: () => {
            if (ripple.active) ripple.destroy();
          },
        });
      }

      scene.tweens.add({
        targets: ladle,
        x: worldX + 58,
        y: worldY - 82,
        angle: 12,
        alpha: 0,
        delay: PREP_FEEDBACK_CONFIG.TOK_POUR_HOLD_MS,
        duration: 175,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          if (ladle.active) ladle.destroy();
        },
      });
    },
  });
}

/**
 * Distinct culinary infusion effect on the center katori for Lebu Lime spritz,
 * Pudina Mint leaf float, and Khejur Gur sweet molasses swirl.
 */
export function playTokInfusionEffect(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
  addition: TokAdditionType,
  options?: PrepEffectOptions,
): void {
  const reduced = Boolean(options?.reducedMotion);
  const rippleColor =
    addition === 'lime'
      ? 0xc4ef60
      : addition === 'fresh_mint'
        ? 0x63c987
        : 0xd98a3c;

  const ripple = scene.add
    .ellipse(worldX, worldY - 6, 19, 11, rippleColor, 0)
    .setStrokeStyle(2.5, rippleColor, 0.92)
    .setDepth(70);

  scene.tweens.add({
    targets: ripple,
    scaleX: reduced ? 1.7 : 2.35,
    scaleY: reduced ? 1.55 : 2.0,
    alpha: 0,
    duration: getMotionDuration(280, reduced, 110),
    ease: 'Cubic.easeOut',
    onComplete: () => {
      if (ripple.active) ripple.destroy();
    },
  });

  if (reduced) {
    return;
  }

  if (addition === 'lime') {
    // Bright citrus spritz mist droplets fanning down into the tok bowl
    const colors = [0xb9e85b, 0x86c93b, 0xf2ffab];
    for (let i = 0; i < 7; i += 1) {
      const dx = (i - 3) * 6.5;
      const drop = scene.add
        .ellipse(worldX + dx * 0.4, worldY - 30, 4.5, 6.5, colors[i % colors.length], 0.95)
        .setStrokeStyle(1, COLORS.PLUM_INK, 0.65)
        .setDepth(71);
      scene.tweens.add({
        targets: drop,
        x: worldX + dx * 1.15,
        y: worldY - 5 + (i % 2) * 3,
        alpha: 0,
        scaleX: 0.6,
        scaleY: 0.6,
        delay: i * 18,
        duration: 210,
        ease: 'Quad.easeIn',
        onComplete: () => {
          if (drop.active) drop.destroy();
        },
      });
    }
    return;
  }

  if (addition === 'fresh_mint') {
    // Cooling emerald pudina mint leaves fluttering gently onto the tok surface
    const colors = [0x3b9b68, 0x56bd7c, 0x2a7d4f];
    for (let i = 0; i < 5; i += 1) {
      const ox = (i - 2) * 9;
      const leaf = scene.add
        .ellipse(worldX + ox, worldY - 34 - (i % 2) * 7, 10, 5.5, colors[i % colors.length], 0.96)
        .setStrokeStyle(1.2, COLORS.PLUM_INK, 0.8)
        .setAngle((i % 2 === 0 ? -1 : 1) * 26)
        .setDepth(71);
      scene.tweens.add({
        targets: leaf,
        x: worldX + ox * 0.75 + (i % 2 === 0 ? 5 : -5),
        y: worldY - 6 + (i % 3) * 2.5,
        angle: leaf.angle + (i % 2 === 0 ? 32 : -32),
        alpha: 0,
        delay: i * 24,
        duration: 280,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          if (leaf.active) leaf.destroy();
        },
      });
    }
    return;
  }

  // Khejur Gur: glossy rich amber-mahogany molasses droplets swirling into the center katori
  const gurColors = [0x7c3415, 0xa84e1d, 0xd98a3c];
  for (let i = 0; i < 6; i += 1) {
    const drop = scene.add
      .ellipse(worldX + ((i % 3) - 1) * 4, worldY - 36, 5.5, 9, gurColors[i % gurColors.length], 0.96)
      .setStrokeStyle(1.1, COLORS.PLUM_INK, 0.75)
      .setDepth(71);
    scene.tweens.add({
      targets: drop,
      y: worldY - 5,
      scaleY: 1.2,
      alpha: 0,
      delay: i * 28,
      duration: 230,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (drop.active) drop.destroy();
      },
    });
  }
}

/**
 * Velvety chilled Sweet Doi spoon-coating swirl across the Doi Fuchka platter.
 */
export function playDoiSpoonEffect(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
  isExtra: boolean,
  options?: PrepEffectOptions,
): void {
  const reduced = Boolean(options?.reducedMotion);
  const ring = scene.add
    .ellipse(worldX, worldY, 84, 54, 0xfffbf0, 0)
    .setStrokeStyle(2.6, 0xead4ad, 0.92)
    .setDepth(70);
  scene.tweens.add({
    targets: ring,
    scaleX: reduced ? 1.35 : 2.1,
    scaleY: reduced ? 1.25 : 1.85,
    alpha: 0,
    duration: getMotionDuration(280, reduced, 110),
    ease: 'Cubic.easeOut',
    onComplete: () => {
      if (ring.active) ring.destroy();
    },
  });
  if (reduced) return;

  const dropCount = isExtra ? 9 : 6;
  for (let i = 0; i < dropCount; i += 1) {
    const spreadX = ((i % 3) - 1) * 62 + (i % 2 === 0 ? -8 : 8);
    const spreadY = i < 3 ? -26 : 18;
    const blob = scene.add
      .ellipse(
        worldX + spreadX,
        worldY + spreadY - 34,
        isExtra ? 16 : 13,
        isExtra ? 11 : 9,
        i % 2 === 0 ? 0xfffcf2 : 0xf6e8cd,
        0.96,
      )
      .setStrokeStyle(1.2, COLORS.PLUM_INK, 0.6)
      .setDepth(71);
    scene.tweens.add({
      targets: blob,
      y: worldY + spreadY,
      scaleX: 1.28,
      scaleY: 0.72,
      alpha: 0,
      delay: i * 24,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (blob.active) blob.destroy();
      },
    });
  }
}

/**
 * Glossy mahogany-amber Tamarind Chutney zigzag ribbon drizzle sweeping over chilled Sweet Doi.
 */
export function playChutneyDrizzleEffect(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
  isExtra: boolean,
  options?: PrepEffectOptions,
): void {
  const reduced = Boolean(options?.reducedMotion);
  const ribbonFlash = scene.add
    .ellipse(worldX, worldY, 92, 54, 0x8b3519, 0)
    .setStrokeStyle(2.8, 0xc96228, 0.92)
    .setDepth(70);
  scene.tweens.add({
    targets: ribbonFlash,
    scaleX: reduced ? 1.35 : 1.95,
    scaleY: reduced ? 1.25 : 1.75,
    alpha: 0,
    duration: getMotionDuration(260, reduced, 100),
    ease: 'Cubic.easeOut',
    onComplete: () => {
      if (ribbonFlash.active) ribbonFlash.destroy();
    },
  });
  if (reduced) return;

  const count = isExtra ? 9 : 6;
  const colors = [0x6e240e, 0x993b18, 0xc96228];
  for (let i = 0; i < count; i += 1) {
    const startX = worldX - 88 + (i / (count - 1)) * 176;
    const targetY = worldY + (i % 2 === 0 ? -18 : 22);
    const drop = scene.add
      .ellipse(startX, targetY - 38, 6, 10, colors[i % colors.length], 0.96)
      .setStrokeStyle(1.1, COLORS.PLUM_INK, 0.75)
      .setDepth(71);
    scene.tweens.add({
      targets: drop,
      y: targetY,
      scaleX: 1.25,
      scaleY: 0.75,
      alpha: 0,
      delay: i * 24,
      duration: 215,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (drop.active) drop.destroy();
      },
    });
  }
}

/**
 * Platter-wide finishing garnish sprinkle for Doi Fuchka (Crunchy Sev strands, crisp
 * cucumber cubes, or shared garnishes sweeping naturally across the platter).
 */
export function playPlatterToppingEffect(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
  topping: PlatterToppingType,
  options?: PrepEffectOptions,
): void {
  const reduced = Boolean(options?.reducedMotion);
  if (reduced) return;

  if (topping === 'sev_bhujia') {
    const colors = [0xf2bf3a, 0xffe07a, 0xd99b26];
    for (let i = 0; i < 12; i += 1) {
      const ox = ((i % 4) - 1.5) * 48 + (i % 2 === 0 ? -6 : 6);
      const oy = i < 6 ? -24 : 20;
      const strand = scene.add
        .rectangle(
          worldX + ox,
          worldY + oy - 36,
          12,
          2.8,
          colors[i % colors.length],
          0.98,
        )
        .setStrokeStyle(0.9, COLORS.PLUM_INK, 0.65)
        .setAngle((i % 2 === 0 ? 1 : -1) * (18 + i * 11))
        .setDepth(71);
      scene.tweens.add({
        targets: strand,
        y: worldY + oy,
        angle: strand.angle + (i % 2 === 0 ? 26 : -26),
        alpha: 0,
        delay: i * 16,
        duration: 245,
        ease: 'Quad.easeIn',
        onComplete: () => {
          if (strand.active) strand.destroy();
        },
      });
    }
    return;
  }

  if (topping === 'crisp_cucumber') {
    const colors = [0xc6eb96, 0x76b858, 0x3b8644];
    for (let i = 0; i < 9; i += 1) {
      const ox = ((i % 3) - 1) * 64 + (i % 2 === 0 ? -10 : 10);
      const oy = i < 4 ? -22 : 20;
      const cube = scene.add
        .rectangle(
          worldX + ox,
          worldY + oy - 34,
          8,
          7,
          colors[i % colors.length],
          0.96,
        )
        .setStrokeStyle(1.1, COLORS.PLUM_INK, 0.78)
        .setAngle((i % 3) * 18)
        .setDepth(71);
      scene.tweens.add({
        targets: cube,
        y: worldY + oy,
        scaleX: 0.85,
        scaleY: 0.85,
        alpha: 0,
        delay: i * 20,
        duration: 240,
        ease: 'Quad.easeIn',
        onComplete: () => {
          if (cube.active) cube.destroy();
        },
      });
    }
    return;
  }

  // Shared platter garnishes: emit twin bursts across left & right platter halves
  const garnish = topping as GarnishType;
  playGarnishSprinkleEffect(scene, worldX - 58, worldY - 8, garnish, options);
  playGarnishSprinkleEffect(scene, worldX + 58, worldY + 8, garnish, options);
}

/**
 * Restrained hand-drawn marigold 4-point star burst on a perfect serving handoff.
 * Matches the existing ink-outlined starburst style in CustomerSprite.
 */
export function playServeCelebrationEffect(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
  options?: PrepEffectOptions,
): void {
  if (options?.reducedMotion) {
    return;
  }

  const stars: readonly { dx: number; dy: number; r: number; delay: number }[] = [
    { dx: -56, dy: -46, r: 10, delay: 0 },
    { dx: 54, dy: -52, r: 9, delay: 45 },
    { dx: -16, dy: -74, r: 8, delay: 80 },
    { dx: 36, dy: -18, r: 7, delay: 100 },
  ];

  for (const spec of stars) {
    const star = scene.add
      .graphics()
      .setPosition(worldX + spec.dx * 0.4, worldY + spec.dy * 0.4)
      .setScale(0.35)
      .setAlpha(0)
      .setDepth(80);

    const pts: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 8; i += 1) {
      const radius = i % 2 === 0 ? spec.r : spec.r * 0.4;
      const angle = (i * Math.PI) / 4;
      pts.push(
        new Phaser.Math.Vector2(
          Math.cos(angle) * radius,
          Math.sin(angle) * radius,
        ),
      );
    }
    star.fillStyle(COLORS.MARIGOLD_BRIGHT, 1);
    star.fillPoints(pts, true);
    star.lineStyle(1.8, COLORS.PLUM_INK, 0.9);
    star.strokePoints(pts, true, true);

    scene.tweens.add({
      targets: star,
      x: worldX + spec.dx,
      y: worldY + spec.dy,
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      delay: spec.delay,
      duration: 210,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (!star.active) return;
        scene.tweens.add({
          targets: star,
          y: worldY + spec.dy - 14,
          alpha: 0,
          scaleX: 0.5,
          scaleY: 0.5,
          delay: 260,
          duration: 260,
          ease: 'Cubic.easeIn',
          onComplete: () => {
            if (star.active) star.destroy();
          },
        });
      },
    });
  }
}

/**
 * Subtle hand-drawn warm aroma steam wisps rising briefly above a freshly plated fuchka order.
 */
export function playFreshPlateAromaEffect(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
  options?: PrepEffectOptions,
): void {
  if (options?.reducedMotion) {
    return;
  }

  const offsets = [-22, 0, 22];
  for (let i = 0; i < offsets.length; i += 1) {
    const ox = offsets[i] ?? 0;
    const wisp = scene.add
      .graphics()
      .setPosition(worldX + ox, worldY - 12)
      .setAlpha(0)
      .setDepth(41);

    wisp.lineStyle(2.4, 0xfff8eb, 0.65);
    wisp.beginPath();
    wisp.moveTo(0, 10);
    wisp.lineTo(-4, 2);
    wisp.lineTo(4, -6);
    wisp.lineTo(-2, -14);
    wisp.strokePath();

    scene.tweens.add({
      targets: wisp,
      y: worldY - 46,
      alpha: 0.55,
      delay: i * 110,
      duration: 420,
      ease: 'Sine.easeOut',
      onComplete: () => {
        if (!wisp.active) return;
        scene.tweens.add({
          targets: wisp,
          y: worldY - 68,
          alpha: 0,
          duration: 420,
          ease: 'Sine.easeIn',
          onComplete: () => {
            if (wisp.active) wisp.destroy();
          },
        });
      },
    });
  }
}

/**
 * Lightweight, non-blocking diegetic kitchen hint banner that fades automatically.
 * Supports neutral informational hints and gentle soft-amber warning tones for invalid actions.
 */
export class PrepFeedbackToast {
  private readonly scene: Phaser.Scene;
  private container?: Phaser.GameObjects.Container;
  private hideTimer?: Phaser.Time.TimerEvent;
  private reducedMotion = false;

  public constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public show(
    worldX: number,
    worldY: number,
    message: string,
    tone: 'info' | 'warning' | 'success' = 'info',
  ): void {
    this.clear();

    const text = this.scene.add
      .text(0, 0, message, {
        fontFamily: FONTS.UI,
        fontSize: '15px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const padX = 20;
    const width = Math.max(190, text.width + padX * 2);
    const height = 36;
    const bgFill =
      tone === 'warning'
        ? 0xfff1dc
        : tone === 'success'
          ? 0xeff8df
          : 0xfff9ee;
    const borderTint =
      tone === 'warning'
        ? 0xb85b35
        : tone === 'success'
          ? 0x4f863c
          : COLORS.PLUM_INK;

    const bg = this.scene.add.graphics();
    bg.fillStyle(COLORS.PLUM_INK, 0.2);
    bg.fillRoundedRect(-width / 2 + 1, -height / 2 + 3, width, height, 14);
    bg.fillStyle(bgFill, 0.98);
    bg.fillRoundedRect(-width / 2, -height / 2, width, height, 14);
    bg.lineStyle(2.4, borderTint, 1);
    bg.strokeRoundedRect(-width / 2, -height / 2, width, height, 14);

    const startY = this.reducedMotion ? worldY : worldY + 7;
    const container = this.scene.add
      .container(worldX, startY, [bg, text])
      .setDepth(80)
      .setAlpha(0);

    this.container = container;

    this.scene.tweens.add({
      targets: container,
      y: worldY,
      alpha: 1,
      duration: getMotionDuration(145, this.reducedMotion, 45),
      ease: 'Cubic.easeOut',
    });

    this.hideTimer = this.scene.time.delayedCall(2050, () => {
      if (!this.container) return;
      const current = this.container;
      this.scene.tweens.add({
        targets: current,
        y: this.reducedMotion ? worldY : worldY - 7,
        alpha: 0,
        duration: getMotionDuration(210, this.reducedMotion, 55),
        ease: 'Cubic.easeIn',
        onComplete: () => {
          if (this.container === current) {
            this.container = undefined;
          }
          if (current.active) {
            current.destroy();
          }
        },
      });
    });
  }

  public clear(): void {
    if (this.hideTimer) {
      this.hideTimer.remove(false);
      this.hideTimer = undefined;
    }
    if (this.container) {
      this.scene.tweens.killTweensOf(this.container);
      this.container.destroy();
      this.container = undefined;
    }
  }
}
