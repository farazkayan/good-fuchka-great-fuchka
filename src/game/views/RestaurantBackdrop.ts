import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import { COLORS, FONTS, GAME_HEIGHT, GAME_WIDTH } from '../constants';

/**
 * Renders the illustrated traditional Bangladeshi fuchka restaurant interior
 * in separate depth layers so customers stand naturally behind the wooden counter
 * and interactive food/ingredient props sit cleanly on the counter surface.
 */
export class RestaurantBackdrop {
  private readonly scene: Phaser.Scene;
  private readonly offsetX: number;

  public constructor(scene: Phaser.Scene, offsetX = 0) {
    this.scene = scene;
    this.offsetX = offsetX;

    this.buildBackgroundLayer();
    this.buildAmbientLanternGlows();
    this.buildChalkboardMenuText();
    this.buildForegroundCounterAndProps();
  }

  private buildBackgroundLayer(): void {
    this.scene.add
      .image(this.offsetX, 0, ASSET_KEYS.BG_COUNTER_SHOP)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
      .setDepth(5);
  }

  private buildAmbientLanternGlows(): void {
    const lanternSpots: readonly [number, number, number][] = [
      [300, 178, 0],
      [475, 175, 400],
      [805, 175, 800],
      [1002, 178, 1200],
    ];

    for (const [lx, ly, delay] of lanternSpots) {
      const glow = this.scene.add.graphics().setDepth(8);
      glow.fillStyle(COLORS.LANTERN_GLOW, 0.16);
      glow.fillCircle(this.offsetX + lx, ly, 44);
      glow.fillStyle(COLORS.LANTERN_GLOW, 0.12);
      glow.fillCircle(this.offsetX + lx, ly, 24);

      this.scene.tweens.add({
        targets: glow,
        alpha: 0.45,
        duration: 1800,
        delay,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  private buildChalkboardMenuText(): void {
    const ox = this.offsetX;

    // Clean live chalk menu typography aligned on the illustrated left chalkboard
    this.scene.add
      .text(ox + 138, 224, 'DHAKA FUCHKA', {
        fontFamily: FONTS.DISPLAY,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#F5CF76',
      })
      .setOrigin(0.5)
      .setAngle(4.5)
      .setDepth(10);

    this.scene.add
      .text(
        ox + 72,
        252,
        '• Classic Fuchka\n• Doi Fuchka\n• Spicy Tok\n• Chotpoti',
        {
          fontFamily: FONTS.UI,
          fontSize: '13px',
          fontStyle: '600',
          color: '#F2EBD9',
          lineSpacing: 8,
        },
      )
      .setAngle(4.5)
      .setDepth(10);
  }

  private buildForegroundCounterAndProps(): void {
    const ox = this.offsetX;

    // Hand-drawn Burmese teak counter foreground layer (occludes lower torso of customer at depth 20)
    this.scene.add
      .image(ox, 605, ASSET_KEYS.BG_COUNTER_FOREGROUND)
      .setOrigin(0, 0)
      .setDisplaySize(GAME_WIDTH, 115)
      .setDepth(30);

    // Soft contact shadows on the teak counter surface beneath illustrated props
    const shadows = this.scene.add.graphics().setDepth(31);
    shadows.fillStyle(COLORS.INK, 0.28);
    shadows.fillEllipse(ox + 186, 656, 206, 36);
    shadows.fillEllipse(ox + 1094, 656, 178, 34);

    // Left counter prop: Illustrated woven basket of crisp hollow fuchka shells
    const fuchkaBasket = this.scene.add
      .image(ox + 186, 588, ASSET_KEYS.PROP_FUCHKA_SHELLS)
      .setOrigin(0.5)
      .setScale(0.52)
      .setDepth(32);

    // Right counter prop: Illustrated terracotta matka of spicy tamarind tok & ladle
    const tokPot = this.scene.add
      .image(ox + 1096, 580, ASSET_KEYS.PROP_TAMARIND_TOK)
      .setOrigin(0.5)
      .setScale(0.46)
      .setDepth(32);

    // Subtle tactile hover polish on counter food props (previewing future interactions)
    for (const [prop, baseScale] of [
      [fuchkaBasket, 0.52],
      [tokPot, 0.46],
    ] as const) {
      prop.setInteractive({ useHandCursor: true });
      prop.on('pointerover', () => {
        this.scene.tweens.killTweensOf(prop);
        this.scene.tweens.add({
          targets: prop,
          scale: baseScale * 1.035,
          duration: 130,
          ease: 'Cubic.easeOut',
        });
      });
      prop.on('pointerout', () => {
        this.scene.tweens.killTweensOf(prop);
        this.scene.tweens.add({
          targets: prop,
          scale: baseScale,
          duration: 130,
          ease: 'Cubic.easeOut',
        });
      });
    }

    // Subtle diegetic top-left view plaque
    const plaque = this.scene.add.graphics().setDepth(35);
    plaque.fillStyle(COLORS.PAPER, 0.94);
    plaque.fillRoundedRect(ox + 24, 18, 184, 40, 10);
    plaque.lineStyle(2.5, COLORS.INK, 1);
    plaque.strokeRoundedRect(ox + 24, 18, 184, 40, 10);

    this.scene.add
      .text(ox + 116, 38, 'Front Counter', {
        fontFamily: FONTS.DISPLAY,
        fontSize: '17px',
        fontStyle: 'bold',
        color: COLORS.INK_HEX,
      })
      .setOrigin(0.5)
      .setDepth(36);
  }
}
