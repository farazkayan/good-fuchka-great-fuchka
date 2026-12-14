import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import { COLORS } from '../constants';

export type CustomerExpression = 'neutral' | 'happy';

/**
 * Hand-drawn illustrated customer character ("Tariq") standing naturally behind the counter.
 * Uses a transparent PNG sprite with gentle breathing motion and joyful order-accepted reaction.
 */
export class CustomerSprite extends Phaser.GameObjects.Container {
  private readonly characterImage: Phaser.GameObjects.Image;
  private readonly reactionBadge: Phaser.GameObjects.Graphics;
  private readonly baseY: number;
  private expression: CustomerExpression = 'neutral';

  public constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y);
    this.baseY = y;

    // Anchor sprite at bottom-center so breathing expands gently upward from waist
    this.characterImage = scene.add
      .image(0, 0, ASSET_KEYS.CHAR_CUSTOMER_TARIQ)
      .setOrigin(0.5, 1)
      .setScale(0.76);

    this.reactionBadge = scene.add.graphics().setAlpha(0);
    this.drawWarmSparkles(this.reactionBadge);

    this.add([this.characterImage, this.reactionBadge]);
    this.setDepth(20);
    scene.add.existing(this);

    this.startIdleAnimations();
  }

  public setExpression(expression: CustomerExpression): void {
    if (this.expression === expression) {
      return;
    }
    this.expression = expression;

    if (expression === 'happy') {
      // Joyful bounce + warm golden appreciation sparkles
      this.scene.tweens.add({
        targets: this.characterImage,
        y: -14,
        scaleX: 0.78,
        scaleY: 0.78,
        duration: 150,
        yoyo: true,
        ease: 'Back.easeOut',
      });

      this.reactionBadge.setAlpha(0).setY(8);
      this.scene.tweens.add({
        targets: this.reactionBadge,
        alpha: 1,
        y: -8,
        duration: 280,
        ease: 'Cubic.easeOut',
      });
    } else {
      this.reactionBadge.setAlpha(0);
    }
  }

  private startIdleAnimations(): void {
    // Subtle organic breathing motion
    this.scene.tweens.add({
      targets: this,
      y: this.baseY - 3,
      duration: 2000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.scene.tweens.add({
      targets: this.characterImage,
      scaleY: 0.768,
      duration: 2000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private drawWarmSparkles(g: Phaser.GameObjects.Graphics): void {
    const drawFourPointStar = (cx: number, cy: number, outer: number, inner: number): void => {
      const pts: Phaser.Math.Vector2[] = [];
      for (let i = 0; i < 8; i += 1) {
        const radius = i % 2 === 0 ? outer : inner;
        const angle = (i * Math.PI) / 4;
        pts.push(
          new Phaser.Math.Vector2(
            cx + Math.cos(angle) * radius,
            cy + Math.sin(angle) * radius,
          ),
        );
      }
      g.fillStyle(COLORS.MARIGOLD_BRIGHT, 1);
      g.fillPoints(pts, true);
      g.lineStyle(2, COLORS.INK, 0.9);
      g.strokePoints(pts, true, true);
    };

    drawFourPointStar(-108, -366, 13, 5);
    drawFourPointStar(-126, -334, 8, 3);
    drawFourPointStar(104, -376, 10, 4);
  }
}
