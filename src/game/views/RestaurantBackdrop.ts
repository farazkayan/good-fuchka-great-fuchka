import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../constants';
import { uiSound } from '../utils/audio';

/**
 * Renders the modern Bengali fuchka cafe customer-counter environment in cleanly
 * separated depth layers:
 *   - Depth 5:  Illustrated sunlit dining room looking out to the pastel street.
 *   - Depth 8:  Warm gentle ambient pendant-lamp glows.
 *   - Depth 20: Customer character (rendered separately by CustomerSprite).
 *   - Depth 30: Foreground cream-terrazzo & oak service counter with glass fuchka showcase.
 *   - Depth 32: Interactive foreground props (POS tablet, glass tip jar, spice & bell caddy).
 */
export class RestaurantBackdrop {
  private readonly scene: Phaser.Scene;
  private readonly offsetX: number;

  public constructor(scene: Phaser.Scene, offsetX = 0) {
    this.scene = scene;
    this.offsetX = offsetX;

    this.buildDiningRoomBackground();
    this.buildPendantLampGlows();
    this.buildForegroundCounterAndProps();
  }

  private buildDiningRoomBackground(): void {
    this.scene.add
      .image(this.offsetX, 0, ASSET_KEYS.COUNTER_INTERIOR_BG)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
      .setDepth(5);
  }

  private buildPendantLampGlows(): void {
    // Soft sunlit warmth beneath the 5 illustrated pendant lamps along the ceiling
    const lampSpots: readonly [number, number, number][] = [
      [270, 178, 0],
      [386, 212, 420],
      [642, 180, 840],
      [910, 212, 1260],
      [1080, 176, 1680],
    ];

    for (const [lx, ly, delay] of lampSpots) {
      const glow = this.scene.add.graphics().setDepth(8);
      glow.fillStyle(COLORS.LANTERN_GLOW, 0.14);
      glow.fillCircle(this.offsetX + lx, ly, 42);
      glow.fillStyle(COLORS.LANTERN_GLOW, 0.11);
      glow.fillCircle(this.offsetX + lx, ly, 22);

      this.scene.tweens.add({
        targets: glow,
        alpha: 0.45,
        duration: 2100,
        delay,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  private buildForegroundCounterAndProps(): void {
    const ox = this.offsetX;

    // Separate foreground service counter layer (occludes customer lower torso at depth 20)
    // Natural aspect 1280x295 -> scaled to 1280x228 anchored flush at y=720 (counter rim at y=492)
    this.scene.add
      .image(ox, GAME_HEIGHT, ASSET_KEYS.COUNTER_SLAB_FG)
      .setOrigin(0, 1)
      .setDisplaySize(GAME_WIDTH, 228)
      .setDepth(30);

    // Subtle grounded contact shadows on the cream-terrazzo countertop
    const shadows = this.scene.add.graphics().setDepth(31);
    shadows.fillStyle(COLORS.PLUM_INK, 0.16);
    shadows.fillEllipse(ox + 114, 594, 152, 22);
    shadows.fillEllipse(ox + 430, 588, 74, 16);
    shadows.fillEllipse(ox + 1166, 582, 146, 20);

    // Left counter prop: Compact modern POS tablet register + card reader
    const posRegister = this.scene.add
      .image(ox + 114, 598, ASSET_KEYS.COUNTER_POS_REGISTER)
      .setOrigin(0.5, 1)
      .setScale(0.47)
      .setDepth(32);

    // Left-center counter prop: Clear glass tip jar beside the customer
    const tipJar = this.scene.add
      .image(ox + 430, 592, ASSET_KEYS.COUNTER_TIP_JAR)
      .setOrigin(0.5, 1)
      .setScale(0.41)
      .setDepth(32);

    // Far-right counter prop: Wood condiment caddy with chili flakes, pink salt, napkins & bell
    const spiceCaddy = this.scene.add
      .image(ox + 1166, 584, ASSET_KEYS.COUNTER_SPICE_CADDY)
      .setOrigin(0.5, 1)
      .setScale(0.45)
      .setDepth(32);

    // Tactile micro-interactions on counter props so the shop feels cozy and alive
    const interactiveProps: readonly {
      sprite: Phaser.GameObjects.Image;
      baseScale: number;
      wiggleAngle: number;
    }[] = [
      { sprite: posRegister, baseScale: 0.47, wiggleAngle: 0 },
      { sprite: tipJar, baseScale: 0.41, wiggleAngle: 4 },
      { sprite: spiceCaddy, baseScale: 0.45, wiggleAngle: -2.5 },
    ];

    for (const item of interactiveProps) {
      item.sprite.setInteractive({ useHandCursor: true });

      item.sprite.on('pointerover', () => {
        this.scene.tweens.killTweensOf(item.sprite);
        this.scene.tweens.add({
          targets: item.sprite,
          scale: item.baseScale * 1.035,
          duration: 120,
          ease: 'Cubic.easeOut',
        });
      });

      item.sprite.on('pointerout', () => {
        this.scene.tweens.killTweensOf(item.sprite);
        this.scene.tweens.add({
          targets: item.sprite,
          scale: item.baseScale,
          angle: 0,
          duration: 130,
          ease: 'Cubic.easeOut',
        });
      });

      item.sprite.on('pointerdown', () => {
        uiSound.playTap();
        this.scene.tweens.killTweensOf(item.sprite);
        this.scene.tweens.add({
          targets: item.sprite,
          scaleX: item.baseScale * 1.06,
          scaleY: item.baseScale * 0.94,
          angle: item.wiggleAngle,
          duration: 95,
          yoyo: true,
          ease: 'Back.easeOut',
          onComplete: () => {
            item.sprite.setScale(item.baseScale).setAngle(0);
          },
        });
      });
    }
  }
}
