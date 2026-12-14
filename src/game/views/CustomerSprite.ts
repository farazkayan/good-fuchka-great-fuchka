import Phaser from 'phaser';
import { ASSET_KEYS } from '../assets/assetManifest';
import { COLORS } from '../constants';

export type CustomerExpression = 'neutral' | 'explaining' | 'happy';

const EXPRESSION_TEXTURE_MAP: Record<CustomerExpression, string> = {
  neutral: ASSET_KEYS.CUSTOMER_CLARA_NEUTRAL,
  explaining: ASSET_KEYS.CUSTOMER_CLARA_EXPLAINING,
  happy: ASSET_KEYS.CUSTOMER_CLARA_HAPPY,
};

const BASE_SCALE = 0.78;

/**
 * Hand-drawn illustrated customer character ("Clara") standing naturally behind the counter.
 * Uses three aligned waist-up transparent PNG expression sprites (neutral, explaining, happy)
 * with a gentle entrance step, subtle idle breathing, and cheerful reaction feedback.
 */
export class CustomerSprite extends Phaser.GameObjects.Container {
  private readonly characterImage: Phaser.GameObjects.Image;
  private readonly reactionBadge: Phaser.GameObjects.Graphics;
  private readonly baseY: number;
  private expression: CustomerExpression = 'neutral';

  public constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y);
    this.baseY = y;

    // All three Clara PNGs are SouthWest-aligned on a 450x490 canvas so originX=0.37 locks her
    // head and shoulders to the exact same pixel when switching expressions.
    this.characterImage = scene.add
      .image(0, 0, EXPRESSION_TEXTURE_MAP.neutral)
      .setOrigin(0.37, 1)
      .setScale(BASE_SCALE);

    this.reactionBadge = scene.add.graphics().setAlpha(0);
    this.drawWarmSparkles(this.reactionBadge);

    this.add([this.characterImage, this.reactionBadge]);
    this.setDepth(20);
    scene.add.existing(this);

    this.playEntranceAnimation();
  }

  public setExpression(expression: CustomerExpression): void {
    if (this.expression === expression) {
      return;
    }
    this.expression = expression;
    this.characterImage.setTexture(EXPRESSION_TEXTURE_MAP[expression]);

    // Expressive squash-and-bounce beat on expression change
    this.scene.tweens.killTweensOf(this.characterImage);
    this.scene.tweens.add({
      targets: this.characterImage,
      y: expression === 'happy' ? -12 : -7,
      scaleX: BASE_SCALE * 1.025,
      scaleY: BASE_SCALE * 1.025,
      duration: 135,
      yoyo: true,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.characterImage.setY(0).setScale(BASE_SCALE);
        this.startBreathingTween();
      },
    });

    if (expression === 'happy') {
      this.reactionBadge.setAlpha(0).setY(10);
      this.scene.tweens.add({
        targets: this.reactionBadge,
        alpha: 1,
        y: -6,
        duration: 260,
        ease: 'Cubic.easeOut',
      });
    } else {
      this.reactionBadge.setAlpha(0);
    }
  }

  private playEntranceAnimation(): void {
    // Cozy walk-up entrance from slightly below the counter edge
    this.setY(this.baseY + 34);
    this.setAlpha(0);

    this.scene.tweens.add({
      targets: this,
      y: this.baseY,
      alpha: 1,
      duration: 360,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.startIdleBobbing();
        this.startBreathingTween();
      },
    });
  }

  private startIdleBobbing(): void {
    this.scene.tweens.add({
      targets: this,
      y: this.baseY - 3,
      duration: 2100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private startBreathingTween(): void {
    this.scene.tweens.add({
      targets: this.characterImage,
      scaleY: BASE_SCALE * 1.012,
      duration: 2100,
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
      g.lineStyle(2, COLORS.PLUM_INK, 0.9);
      g.strokePoints(pts, true, true);
    };

    drawFourPointStar(-112, -338, 12, 4.5);
    drawFourPointStar(-132, -304, 7.5, 3);
    drawFourPointStar(90, -356, 10, 4);
  }
}
