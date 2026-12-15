import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../constants';
import type { DecorationCategory, DecorationId } from '../shop/shopTypes';
import { uiSound } from '../utils/audio';

/**
 * Renders the modern Bengali fuchka cafe customer-counter environment in cleanly
 * separated depth layers, dynamically reflecting equipped decorations from the After-Hours Shop:
 *   - Depth 5:  Illustrated sunlit dining room looking out to the pastel street.
 *   - Depth 8:  Warm gentle ambient pendant-lamp glows.
 *   - Depth 10-12: Equipped interior/exterior/tabletop decorations (Rickshaw Frame, Marigold Garland, Lanterns, Vases).
 *   - Depth 20: Customer character (rendered separately by CustomerSprite).
 *   - Depth 30: Foreground cream-terrazzo & oak service counter with glass fuchka showcase.
 *   - Depth 31: Optional woven Jamdani counter runner + prop contact shadows.
 *   - Depth 32: Interactive foreground props (POS tablet, glass/brass tip pot, spice & bell caddy).
 */
export class RestaurantBackdrop {
  private readonly scene: Phaser.Scene;
  private readonly offsetX: number;
  private readonly onMyPadClick?: () => void;
  private tipJarSprite!: Phaser.GameObjects.Image;
  private tipJarBaseScale = 0.41;
  private readonly lampGlows: Phaser.GameObjects.Graphics[] = [];
  private lampGlowTweens: Phaser.Tweens.Tween[] = [];
  private reducedMotion = false;

  // Dynamic equipped decoration layers
  private rickshawFrameGroup!: Phaser.GameObjects.Container;
  private marigoldGarlandSprite!: Phaser.GameObjects.Image;
  private forestWallPanel!: Phaser.GameObjects.Container;
  private botanicalTriptychGroup!: Phaser.GameObjects.Container;
  private warmLanternsGroup!: Phaser.GameObjects.Container;
  private brassGlobesGroup!: Phaser.GameObjects.Container;
  private rainPlantersGroup!: Phaser.GameObjects.Container;
  private jamdaniRunner!: Phaser.GameObjects.Graphics;
  private forestRunner!: Phaser.GameObjects.Graphics;
  private slateRunner!: Phaser.GameObjects.Graphics;
  private tableFlowerVases!: Phaser.GameObjects.Graphics;
  private tablePottedHerbs!: Phaser.GameObjects.Graphics;
  private tableAmberCandles!: Phaser.GameObjects.Graphics;

  public constructor(
    scene: Phaser.Scene,
    offsetX = 0,
    onMyPadClick?: () => void,
  ) {
    this.scene = scene;
    this.offsetX = offsetX;
    this.onMyPadClick = onMyPadClick;

    this.buildDiningRoomBackground();
    this.buildPendantLampGlows();
    this.buildDynamicDecorationLayers();
    this.buildForegroundCounterAndProps();
  }

  public setReducedMotion(reduced: boolean): void {
    if (this.reducedMotion === reduced) {
      return;
    }
    this.reducedMotion = reduced;
    for (const tw of this.lampGlowTweens) {
      tw.stop();
    }
    this.lampGlowTweens = [];

    if (reduced) {
      for (const glow of this.lampGlows) {
        glow.setAlpha(0.72);
      }
      return;
    }

    this.lampGlows.forEach((glow, idx) => {
      glow.setAlpha(1);
      const tw = this.scene.tweens.add({
        targets: glow,
        alpha: 0.45,
        duration: 2100,
        delay: idx * 420,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.lampGlowTweens.push(tw);
    });
  }

  /**
   * Subtle diegetic bounce + rising warm coin glint when a customer leaves a tip.
   */
  public playTipJarBounce(reducedMotion = this.reducedMotion): void {
    if (!this.tipJarSprite || !this.tipJarSprite.active) {
      return;
    }
    const base = this.tipJarBaseScale;
    this.scene.tweens.killTweensOf(this.tipJarSprite);
    this.tipJarSprite.setScale(base).setAngle(0);

    if (reducedMotion) {
      return;
    }

    this.scene.tweens.add({
      targets: this.tipJarSprite,
      scaleX: base * 1.11,
      scaleY: base * 0.9,
      angle: 5,
      duration: 105,
      yoyo: true,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (this.tipJarSprite.active) {
          this.tipJarSprite.setScale(this.tipJarBaseScale).setAngle(0);
        }
      },
    });

    const coinX = this.tipJarSprite.x;
    const coinY = this.tipJarSprite.y - 56;
    const coin = this.scene.add
      .circle(coinX, coinY - 22, 6.5, COLORS.MARIGOLD_BRIGHT, 0.98)
      .setStrokeStyle(1.8, COLORS.PLUM_INK, 0.95)
      .setDepth(36);

    this.scene.tweens.add({
      targets: coin,
      y: coinY + 6,
      scaleX: 0.72,
      scaleY: 0.72,
      alpha: 0,
      duration: 260,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (coin.active) coin.destroy();
      },
    });
  }

  public applyDecorations(
    equipped: Readonly<Record<DecorationCategory, DecorationId>>,
  ): void {
    this.rickshawFrameGroup.setVisible(
      equipped.interior === 'interior_rickshaw_frame',
    );
    this.marigoldGarlandSprite.setVisible(
      equipped.interior === 'interior_marigold_garland',
    );
    this.forestWallPanel.setVisible(
      equipped.interior === 'interior_forest_tile',
    );
    this.botanicalTriptychGroup.setVisible(
      equipped.interior === 'interior_botanical_print',
    );
    this.warmLanternsGroup.setVisible(
      equipped.exterior === 'exterior_warm_lanterns',
    );
    this.brassGlobesGroup.setVisible(
      equipped.exterior === 'exterior_brass_globes',
    );
    this.rainPlantersGroup.setVisible(
      equipped.exterior === 'exterior_rain_planters',
    );
    this.jamdaniRunner.setVisible(
      equipped.counter === 'counter_jamdani_runner',
    );
    this.forestRunner.setVisible(
      equipped.counter === 'counter_forest_runner',
    );
    this.slateRunner.setVisible(
      equipped.counter === 'counter_slate_runner',
    );
    this.tableFlowerVases.setVisible(
      equipped.tabletop === 'tabletop_flower_vase',
    );
    this.tablePottedHerbs.setVisible(
      equipped.tabletop === 'tabletop_potted_herbs',
    );
    this.tableAmberCandles.setVisible(
      equipped.tabletop === 'tabletop_table_candles',
    );

    const useBrassTipPot = equipped.counter === 'counter_brass_tip_jar';
    const nextTipKey = useBrassTipPot
      ? ASSET_KEYS.SHOP_DECO_BRASS_TIP_JAR
      : ASSET_KEYS.COUNTER_TIP_JAR;
    this.tipJarBaseScale = useBrassTipPot ? 0.47 : 0.41;
    if (this.tipJarSprite.texture.key !== nextTipKey) {
      this.tipJarSprite.setTexture(nextTipKey);
    }
    this.tipJarSprite.setScale(this.tipJarBaseScale);
  }

  private buildDiningRoomBackground(): void {
    this.scene.add
      .image(this.offsetX, 0, ASSET_KEYS.COUNTER_INTERIOR_BG)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
      .setDepth(5);
  }

  private buildPendantLampGlows(): void {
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
      this.lampGlows.push(glow);

      const tw = this.scene.tweens.add({
        targets: glow,
        alpha: 0.45,
        duration: 2100,
        delay,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.lampGlowTweens.push(tw);
    }
  }

  private buildDynamicDecorationLayers(): void {
    const ox = this.offsetX;

    // 1. Interior: Framed Dhaka Rickshaw Art mounted cleanly on the right sunlit cafe wall
    const frameShadow = this.scene.add.rectangle(4, 6, 174, 138, COLORS.PLUM_INK, 0.22);
    const frameSprite = this.scene.add
      .image(0, 0, ASSET_KEYS.SHOP_DECO_RICKSHAW_FRAME)
      .setScale(0.5);
    this.rickshawFrameGroup = this.scene.add
      .container(ox + 1152, 232, [frameShadow, frameSprite])
      .setDepth(11)
      .setVisible(false);

    // 2. Interior: Festive Marigold & Mango-Leaf Toran draped across the upper dining beams
    this.marigoldGarlandSprite = this.scene.add
      .image(ox + 640, 114, ASSET_KEYS.SHOP_DECO_MARIGOLD_GARLAND)
      .setOrigin(0.5, 0.5)
      .setScale(0.92)
      .setDepth(12)
      .setVisible(false);

    // 2b. Interior (Maple Row Modern): Deep Forest Green Tile Accent Wall Panel
    const forestPanelBg = this.scene.add.graphics();
    forestPanelBg.fillStyle(0x1e5c42, 0.88);
    forestPanelBg.fillRoundedRect(-92, -74, 184, 148, 12);
    forestPanelBg.lineStyle(3, 0xe5a638, 0.95);
    forestPanelBg.strokeRoundedRect(-84, -66, 168, 132, 8);
    forestPanelBg.lineStyle(2.6, COLORS.PLUM_INK, 1);
    forestPanelBg.strokeRoundedRect(-92, -74, 184, 148, 12);
    const forestSprite = this.scene.add
      .image(0, 0, ASSET_KEYS.SHOP_DECO_FOREST_TILE)
      .setScale(0.32);
    this.forestWallPanel = this.scene.add
      .container(ox + 1152, 232, [forestPanelBg, forestSprite])
      .setDepth(11)
      .setVisible(false);

    // 2c. Interior (After Rain): Botanical Triptych Frames on the dining wall
    const botShadow = this.scene.add.rectangle(4, 6, 176, 136, COLORS.PLUM_INK, 0.22);
    const botSprite = this.scene.add
      .image(0, 0, ASSET_KEYS.SHOP_DECO_BOTANICAL_PRINT)
      .setScale(0.48);
    this.botanicalTriptychGroup = this.scene.add
      .container(ox + 1152, 232, [botShadow, botSprite])
      .setDepth(11)
      .setVisible(false);

    // 3. Exterior: Festive Bengal Street Lanterns hanging cleanly inside the sunlit storefront archway
    const lanternGlow = this.scene.add.graphics();
    lanternGlow.fillStyle(0xffcb74, 0.22);
    lanternGlow.fillCircle(0, 18, 86);
    const lanternImg = this.scene.add
      .image(0, 0, ASSET_KEYS.SHOP_DECO_WARM_LANTERNS)
      .setScale(0.42);
    this.warmLanternsGroup = this.scene.add
      .container(ox + 640, 206, [lanternGlow, lanternImg])
      .setDepth(10)
      .setVisible(false);

    // 3b. Exterior (Maple Row Modern): Warm Brass Globe Window Lights
    const globeGlow = this.scene.add.graphics();
    globeGlow.fillStyle(0xffe69c, 0.26);
    globeGlow.fillCircle(0, 14, 92);
    const globeImg = this.scene.add
      .image(0, 0, ASSET_KEYS.SHOP_DECO_BRASS_GLOBES)
      .setScale(0.44);
    this.brassGlobesGroup = this.scene.add
      .container(ox + 640, 198, [globeGlow, globeImg])
      .setDepth(10)
      .setVisible(false);

    // 3c. Exterior (After Rain): Window Planters & soft rain-washed glow
    const rainGlow = this.scene.add.graphics();
    rainGlow.fillStyle(0x88b0c4, 0.16);
    rainGlow.fillRoundedRect(-110, -76, 220, 152, 20);
    const rainImg = this.scene.add
      .image(0, 10, ASSET_KEYS.SHOP_DECO_RAIN_PLANTERS)
      .setScale(0.46);
    this.rainPlantersGroup = this.scene.add
      .container(ox + 640, 212, [rainGlow, rainImg])
      .setDepth(10)
      .setVisible(false);

    // 4. Counter: Woven Crimson & Cream Dhaka Jamdani Textile Runner along the serving counter
    this.jamdaniRunner = this.scene.add.graphics().setDepth(31).setVisible(false);
    const runnerX = ox + 468;
    const runnerY = 508;
    const runnerW = 468;
    const runnerH = 56;
    this.jamdaniRunner.fillStyle(COLORS.PLUM_INK, 0.16);
    this.jamdaniRunner.fillRoundedRect(runnerX + 2, runnerY + 4, runnerW, runnerH, 10);
    this.jamdaniRunner.fillStyle(0xb64342, 0.94);
    this.jamdaniRunner.fillRoundedRect(runnerX, runnerY, runnerW, runnerH, 10);
    this.jamdaniRunner.lineStyle(2.4, COLORS.PLUM_INK, 0.92);
    this.jamdaniRunner.strokeRoundedRect(runnerX, runnerY, runnerW, runnerH, 10);
    // Cream woven Jamdani geometric diamond border motif
    this.jamdaniRunner.lineStyle(1.8, 0xfdf2dc, 0.85);
    this.jamdaniRunner.strokeRoundedRect(
      runnerX + 7,
      runnerY + 6,
      runnerW - 14,
      runnerH - 12,
      6,
    );
    this.jamdaniRunner.fillStyle(0xf8cf7d, 0.92);
    for (let dx = runnerX + 28; dx < runnerX + runnerW - 24; dx += 36) {
      const cy = runnerY + runnerH / 2;
      this.jamdaniRunner.fillPoints(
        [
          new Phaser.Math.Vector2(dx, cy - 8),
          new Phaser.Math.Vector2(dx + 8, cy),
          new Phaser.Math.Vector2(dx, cy + 8),
          new Phaser.Math.Vector2(dx - 8, cy),
        ],
        true,
      );
    }

    // 4b. Counter (Maple Row Modern): Forest Green Counter Runner with brass piping
    this.forestRunner = this.scene.add.graphics().setDepth(31).setVisible(false);
    this.forestRunner.fillStyle(COLORS.PLUM_INK, 0.16);
    this.forestRunner.fillRoundedRect(runnerX + 2, runnerY + 4, runnerW, runnerH, 10);
    this.forestRunner.fillStyle(0x1e5c42, 0.94);
    this.forestRunner.fillRoundedRect(runnerX, runnerY, runnerW, runnerH, 10);
    this.forestRunner.lineStyle(2.4, COLORS.PLUM_INK, 0.92);
    this.forestRunner.strokeRoundedRect(runnerX, runnerY, runnerW, runnerH, 10);
    this.forestRunner.lineStyle(2, 0xe5a638, 0.9);
    this.forestRunner.strokeRoundedRect(runnerX + 7, runnerY + 6, runnerW - 14, runnerH - 12, 6);

    // 4c. Counter (After Rain): Monsoon Slate Counter Mat
    this.slateRunner = this.scene.add.graphics().setDepth(31).setVisible(false);
    this.slateRunner.fillStyle(COLORS.PLUM_INK, 0.16);
    this.slateRunner.fillRoundedRect(runnerX + 2, runnerY + 4, runnerW, runnerH, 10);
    this.slateRunner.fillStyle(0x4a6072, 0.94);
    this.slateRunner.fillRoundedRect(runnerX, runnerY, runnerW, runnerH, 10);
    this.slateRunner.lineStyle(2.4, COLORS.PLUM_INK, 0.92);
    this.slateRunner.strokeRoundedRect(runnerX, runnerY, runnerW, runnerH, 10);
    this.slateRunner.lineStyle(2, 0x9ebe96, 0.88);
    this.slateRunner.strokeRoundedRect(runnerX + 7, runnerY + 6, runnerW - 14, runnerH - 12, 6);

    // 5. Tabletop: Hand-drawn Terracotta Marigold Bud Vases brightening the dining room tables
    this.tableFlowerVases = this.scene.add.graphics().setDepth(11).setVisible(false);
    this.tablePottedHerbs = this.scene.add.graphics().setDepth(11).setVisible(false);
    this.tableAmberCandles = this.scene.add.graphics().setDepth(11).setVisible(false);
    const tableSpots: readonly [number, number][] = [
      [ox + 545, 368],
      [ox + 802, 372],
      [ox + 960, 344],
    ];
    for (const [vx, vy] of tableSpots) {
      // Soft contact shadow
      this.tableFlowerVases.fillStyle(COLORS.PLUM_INK, 0.18);
      this.tableFlowerVases.fillEllipse(vx, vy + 9, 20, 7);
      // Tiny terracotta pot
      this.tableFlowerVases.fillStyle(0xc86442, 1);
      this.tableFlowerVases.fillRoundedRect(vx - 7, vy - 7, 14, 16, 4);
      this.tableFlowerVases.lineStyle(1.8, COLORS.PLUM_INK, 1);
      this.tableFlowerVases.strokeRoundedRect(vx - 7, vy - 7, 14, 16, 4);
      // Leaf sprigs
      this.tableFlowerVases.fillStyle(0x4f944f, 1);
      this.tableFlowerVases.fillEllipse(vx - 6, vy - 11, 9, 5);
      this.tableFlowerVases.fillEllipse(vx + 6, vy - 11, 9, 5);
      // Marigold blooms
      this.tableFlowerVases.fillStyle(0xf39c2b, 1);
      this.tableFlowerVases.fillCircle(vx, vy - 15, 6.2);
      this.tableFlowerVases.fillStyle(0xffc952, 1);
      this.tableFlowerVases.fillCircle(vx - 4, vy - 12, 4.2);
      this.tableFlowerVases.fillCircle(vx + 4, vy - 12, 4.2);
      this.tableFlowerVases.lineStyle(1.4, COLORS.PLUM_INK, 0.9);
      this.tableFlowerVases.strokeCircle(vx, vy - 15, 6.2);

      // 5b. Sage Table Planters (Maple Row Modern)
      this.tablePottedHerbs.fillStyle(COLORS.PLUM_INK, 0.18);
      this.tablePottedHerbs.fillEllipse(vx, vy + 9, 22, 7);
      this.tablePottedHerbs.fillStyle(0xfff5e4, 1);
      this.tablePottedHerbs.fillRoundedRect(vx - 8, vy - 5, 16, 14, 4);
      this.tablePottedHerbs.lineStyle(1.8, COLORS.PLUM_INK, 1);
      this.tablePottedHerbs.strokeRoundedRect(vx - 8, vy - 5, 16, 14, 4);
      this.tablePottedHerbs.fillStyle(0x2f7c58, 1);
      this.tablePottedHerbs.fillCircle(vx, vy - 12, 8);
      this.tablePottedHerbs.fillStyle(0x769874, 1);
      this.tablePottedHerbs.fillCircle(vx - 6, vy - 9, 5.5);
      this.tablePottedHerbs.fillCircle(vx + 6, vy - 9, 5.5);
      this.tablePottedHerbs.lineStyle(1.4, COLORS.PLUM_INK, 0.9);
      this.tablePottedHerbs.strokeCircle(vx, vy - 12, 8);

      // 5c. Amber Glass Table Candles (After Rain)
      this.tableAmberCandles.fillStyle(0xffe08a, 0.3);
      this.tableAmberCandles.fillCircle(vx, vy - 8, 18);
      this.tableAmberCandles.fillStyle(0xe89a3c, 1);
      this.tableAmberCandles.fillRoundedRect(vx - 6, vy - 6, 12, 14, 3);
      this.tableAmberCandles.lineStyle(1.6, COLORS.PLUM_INK, 1);
      this.tableAmberCandles.strokeRoundedRect(vx - 6, vy - 6, 12, 14, 3);
      this.tableAmberCandles.fillStyle(0xfff1a8, 1);
      this.tableAmberCandles.fillCircle(vx, vy - 11, 3.6);
    }
  }

  private buildForegroundCounterAndProps(): void {
    const ox = this.offsetX;

    this.scene.add
      .image(ox, GAME_HEIGHT, ASSET_KEYS.COUNTER_SLAB_FG)
      .setOrigin(0, 1)
      .setDisplaySize(GAME_WIDTH, 228)
      .setDepth(30);

    const shadows = this.scene.add.graphics().setDepth(31);
    shadows.fillStyle(COLORS.PLUM_INK, 0.16);
    shadows.fillEllipse(ox + 114, 594, 152, 22);
    shadows.fillEllipse(ox + 430, 588, 74, 16);
    shadows.fillEllipse(ox + 1166, 582, 146, 20);

    const posRegister = this.scene.add
      .image(ox + 114, 598, ASSET_KEYS.COUNTER_POS_REGISTER)
      .setOrigin(0.5, 1)
      .setScale(0.47)
      .setDepth(32);

    this.tipJarSprite = this.scene.add
      .image(ox + 430, 592, ASSET_KEYS.COUNTER_TIP_JAR)
      .setOrigin(0.5, 1)
      .setScale(this.tipJarBaseScale)
      .setDepth(32);

    const spiceCaddy = this.scene.add
      .image(ox + 1166, 584, ASSET_KEYS.COUNTER_SPICE_CADDY)
      .setOrigin(0.5, 1)
      .setScale(0.45)
      .setDepth(32);

    const interactiveProps: readonly {
      sprite: Phaser.GameObjects.Image;
      getBaseScale: () => number;
      wiggleAngle: number;
    }[] = [
      { sprite: posRegister, getBaseScale: () => 0.47, wiggleAngle: 0 },
      {
        sprite: this.tipJarSprite,
        getBaseScale: () => this.tipJarBaseScale,
        wiggleAngle: 4,
      },
      { sprite: spiceCaddy, getBaseScale: () => 0.45, wiggleAngle: -2.5 },
    ];

    for (const item of interactiveProps) {
      item.sprite.setInteractive({ useHandCursor: true });

      item.sprite.on('pointerover', () => {
        const base = item.getBaseScale();
        this.scene.tweens.killTweensOf(item.sprite);
        this.scene.tweens.add({
          targets: item.sprite,
          scale: base * 1.035,
          duration: 120,
          ease: 'Cubic.easeOut',
        });
      });

      item.sprite.on('pointerout', () => {
        const base = item.getBaseScale();
        this.scene.tweens.killTweensOf(item.sprite);
        this.scene.tweens.add({
          targets: item.sprite,
          scale: base,
          angle: 0,
          duration: 130,
          ease: 'Cubic.easeOut',
        });
      });

      item.sprite.on('pointerdown', () => {
        const base = item.getBaseScale();
        uiSound.playTap();
        this.scene.tweens.killTweensOf(item.sprite);
        this.scene.tweens.add({
          targets: item.sprite,
          scaleX: base * 1.06,
          scaleY: base * 0.94,
          angle: item.wiggleAngle,
          duration: 95,
          yoyo: true,
          ease: 'Back.easeOut',
          onComplete: () => {
            item.sprite.setScale(item.getBaseScale()).setAngle(0);
          },
        });
      });

      if (item.sprite === posRegister && this.onMyPadClick) {
        item.sprite.on('pointerup', () => {
          this.onMyPadClick?.();
        });
      }
    }
  }
}
