import Phaser from 'phaser';
import { ASSET_KEYS, LOADING_ASSET_KEYS } from '../assets/assetManifest';
import { COLORS, FONTS, TEXT_RESOLUTION } from '../constants';
import type { GarnishType } from './prepState';

/**
 * Crispy golden crumb burst when the player cracks a hollow fuchka shell open.
 */
export function playShellCrackEffect(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
): void {
  const ring = scene.add
    .circle(worldX, worldY - 4, 14, 0xf6cf88, 0)
    .setStrokeStyle(2.5, COLORS.PLUM_INK, 0.55)
    .setDepth(65);

  scene.tweens.add({
    targets: ring,
    scaleX: 2.1,
    scaleY: 1.75,
    alpha: 0,
    duration: 210,
    ease: 'Cubic.easeOut',
    onComplete: () => ring.destroy(),
  });

  const crumbColors = [0xf2be6b, 0xdd8d39, 0xfff1cf, 0xc9782b];
  for (let i = 0; i < 8; i += 1) {
    const angle = (Math.PI * 2 * i) / 8 + (i % 2 === 0 ? 0.18 : -0.14);
    const dist = 24 + (i % 3) * 11;
    const size = 3.2 + (i % 2) * 1.4;
    const crumb = scene.add
      .circle(worldX, worldY - 6, size, crumbColors[i % crumbColors.length], 1)
      .setStrokeStyle(1.4, COLORS.PLUM_INK, 0.85)
      .setDepth(66);

    scene.tweens.add({
      targets: crumb,
      x: worldX + Math.cos(angle) * dist,
      y: worldY - 8 + Math.sin(angle) * (dist * 0.75) - 6,
      alpha: 0,
      scaleX: 0.45,
      scaleY: 0.45,
      duration: 280 + (i % 3) * 45,
      ease: 'Cubic.easeOut',
      onComplete: () => crumb.destroy(),
    });
  }
}

/**
 * Hand-drawn spoon dips in to scoop spiced Aloo & Chola filling into a cracked shell.
 */
export function playScoopFillEffect(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
): void {
  const spoon = scene.add
    .image(worldX + 44, worldY - 48, ASSET_KEYS.PREP_UTENSIL_SPOON)
    .setScale(0.54)
    .setAngle(14)
    .setAlpha(0.96)
    .setDepth(70);

  scene.tweens.add({
    targets: spoon,
    x: worldX + 18,
    y: worldY - 22,
    angle: -16,
    duration: 140,
    ease: 'Cubic.easeOut',
    onComplete: () => {
      // Soft masala puff particles
      const puffColors = [0xe8b95b, 0xd49546, 0xfff0c8];
      for (let i = 0; i < 5; i += 1) {
        const dot = scene.add
          .circle(
            worldX + (i - 2) * 5,
            worldY - 6,
            3.2,
            puffColors[i % puffColors.length],
            0.9,
          )
          .setDepth(66);
        scene.tweens.add({
          targets: dot,
          x: dot.x + (i - 2) * 8,
          y: dot.y - 14 - (i % 2) * 7,
          alpha: 0,
          duration: 240,
          ease: 'Quad.easeOut',
          onComplete: () => dot.destroy(),
        });
      }

      scene.tweens.add({
        targets: spoon,
        x: worldX + 46,
        y: worldY - 58,
        angle: 12,
        alpha: 0,
        duration: 170,
        ease: 'Cubic.easeIn',
        onComplete: () => spoon.destroy(),
      });
    },
  });
}

/**
 * Gentle downward garnish sprinkle animation tailored to onion, cilantro, or green chili.
 */
export function playGarnishSprinkleEffect(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
  garnish: GarnishType,
): void {
  const paletteByGarnish: Record<GarnishType, readonly number[]> = {
    onion: [0xc94b76, 0xe789a9, 0xfff1f5],
    cilantro: [0x4c9e47, 0x73bf5f, 0x357a37],
    chili: [0x2f8f3d, 0x67b84a, 0xd94b38],
    bhaja_masala: [0xc97b2c, 0xe8a83e, 0x8f4e1e],
    black_salt: [0xf2b5c0, 0xffe4e8, 0xd98a98],
  };

  const palette = paletteByGarnish[garnish];
  for (let i = 0; i < 7; i += 1) {
    const startX = worldX + (i - 3) * 6;
    const startY = worldY - 28 - (i % 3) * 7;
    const speck = scene.add
      .circle(startX, startY, 3 + (i % 2) * 1.1, palette[i % palette.length], 1)
      .setStrokeStyle(1.1, COLORS.PLUM_INK, 0.75)
      .setDepth(66);

    scene.tweens.add({
      targets: speck,
      x: startX + (i - 3) * 2.5,
      y: worldY - 6 + (i % 2) * 5,
      alpha: 0,
      scaleX: 0.65,
      scaleY: 0.65,
      duration: 240 + (i % 3) * 35,
      ease: 'Quad.easeIn',
      onComplete: () => speck.destroy(),
    });
  }
}

/**
 * Brass ladle tilts over the center terracotta katori, pouring tangy tamarind tok droplets.
 */
export function playTokPourEffect(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
  isExtra: boolean,
): void {
  const ladle = scene.add
    .image(worldX + 52, worldY - 72, LOADING_ASSET_KEYS.LOADING_TOK_LADLE)
    .setScale(0.56)
    .setAngle(10)
    .setDepth(72);

  scene.tweens.add({
    targets: ladle,
    x: worldX + 34,
    y: worldY - 54,
    angle: -24,
    duration: 170,
    ease: 'Cubic.easeOut',
    onComplete: () => {
      // Pouring tamarind droplets
      const dropCount = isExtra ? 7 : 5;
      for (let i = 0; i < dropCount; i += 1) {
        const drop = scene.add
          .ellipse(
            worldX + ((i % 3) - 1) * 4,
            worldY - 40,
            6,
            9,
            isExtra ? 0xa3431e : 0x8f3f1d,
            0.95,
          )
          .setStrokeStyle(1.3, COLORS.PLUM_INK, 0.8)
          .setDepth(69);

        scene.tweens.add({
          targets: drop,
          y: worldY - 4,
          scaleY: 1.2,
          alpha: 0,
          delay: i * 32,
          duration: 190,
          ease: 'Quad.easeIn',
          onComplete: () => drop.destroy(),
        });
      }

      // Expanding surface ripple inside katori
      const ripple = scene.add
        .ellipse(worldX, worldY - 6, 18, 11, 0xd87c35, 0)
        .setStrokeStyle(2.4, 0xf6c580, 0.85)
        .setDepth(68);

      scene.tweens.add({
        targets: ripple,
        scaleX: 2.35,
        scaleY: 2.1,
        alpha: 0,
        delay: 60,
        duration: 300,
        ease: 'Cubic.easeOut',
        onComplete: () => ripple.destroy(),
      });

      scene.tweens.add({
        targets: ladle,
        x: worldX + 60,
        y: worldY - 82,
        angle: 12,
        alpha: 0,
        delay: 190,
        duration: 180,
        ease: 'Cubic.easeIn',
        onComplete: () => ladle.destroy(),
      });
    },
  });
}

/**
 * Lightweight, non-blocking diegetic kitchen hint banner that fades automatically.
 */
export class PrepFeedbackToast {
  private readonly scene: Phaser.Scene;
  private container?: Phaser.GameObjects.Container;
  private hideTimer?: Phaser.Time.TimerEvent;

  public constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public show(worldX: number, worldY: number, message: string): void {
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
    const bg = this.scene.add.graphics();
    bg.fillStyle(COLORS.PLUM_INK, 0.2);
    bg.fillRoundedRect(-width / 2 + 1, -height / 2 + 3, width, height, 14);
    bg.fillStyle(0xfff9ee, 0.98);
    bg.fillRoundedRect(-width / 2, -height / 2, width, height, 14);
    bg.lineStyle(2.4, COLORS.PLUM_INK, 1);
    bg.strokeRoundedRect(-width / 2, -height / 2, width, height, 14);

    const container = this.scene.add
      .container(worldX, worldY + 8, [bg, text])
      .setDepth(80)
      .setAlpha(0);

    this.container = container;

    this.scene.tweens.add({
      targets: container,
      y: worldY,
      alpha: 1,
      duration: 150,
      ease: 'Cubic.easeOut',
    });

    this.hideTimer = this.scene.time.delayedCall(2000, () => {
      if (!this.container) return;
      const current = this.container;
      this.scene.tweens.add({
        targets: current,
        y: worldY - 8,
        alpha: 0,
        duration: 220,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          if (this.container === current) {
            this.container = undefined;
          }
          current.destroy();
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
