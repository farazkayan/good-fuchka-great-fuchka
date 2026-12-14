import Phaser from 'phaser';
import { COLORS } from '../constants';
import type { CustomerDefinition } from '../customers/customerTypes';
import { CUSTOMER_ROSTER } from '../customers/customerRoster';
import type { PatienceTier } from '../patience/patienceConfig';

export type CustomerExpression = 'neutral' | 'explaining' | 'happy';

/**
 * Hand-drawn illustrated customer character standing naturally behind the counter.
 * Dynamically renders any of the 12 cast characters with per-character alignment,
 * expression switching, patience-aware body language, personality-matched entrance/departure motion,
 * and warm idle breathing.
 */
export class CustomerSprite extends Phaser.GameObjects.Container {
  private readonly characterImage: Phaser.GameObjects.Image;
  private readonly reactionBadge: Phaser.GameObjects.Graphics;
  private readonly impatienceBadge: Phaser.GameObjects.Graphics;
  private readonly baseX: number;
  private readonly baseY: number;
  private activeCustomer: CustomerDefinition;
  private expression: CustomerExpression = 'neutral';
  private patienceTier: PatienceTier = 'happy';
  private isAtCounter = false;

  public constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    initialCustomer: CustomerDefinition = CUSTOMER_ROSTER[0]!,
  ) {
    super(scene, x, y);
    this.baseX = x;
    this.baseY = y;
    this.activeCustomer = initialCustomer;

    this.characterImage = scene.add
      .image(0, 0, initialCustomer.visuals.neutralTexture)
      .setOrigin(initialCustomer.visuals.originX, 1)
      .setScale(initialCustomer.visuals.baseScale);

    this.reactionBadge = scene.add.graphics().setAlpha(0);
    this.drawWarmSparkles(this.reactionBadge);

    this.impatienceBadge = scene.add.graphics().setAlpha(0);
    this.drawImpatienceMark(this.impatienceBadge, false);

    this.add([this.characterImage, this.reactionBadge, this.impatienceBadge]);
    this.setDepth(20);
    scene.add.existing(this);
  }

  public setCustomer(customer: CustomerDefinition): void {
    this.activeCustomer = customer;
    this.expression = 'neutral';
    this.patienceTier = 'happy';
    this.characterImage
      .setTexture(customer.visuals.neutralTexture)
      .setOrigin(customer.visuals.originX, 1)
      .setScale(customer.visuals.baseScale)
      .setY(0)
      .setAngle(0);
    this.reactionBadge.setAlpha(0);
    this.impatienceBadge.setAlpha(0);
  }

  public hideOffscreen(): void {
    this.isAtCounter = false;
    this.patienceTier = 'happy';
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.killTweensOf(this.characterImage);
    this.scene.tweens.killTweensOf(this.reactionBadge);
    this.scene.tweens.killTweensOf(this.impatienceBadge);
    this.reactionBadge.setAlpha(0);
    this.impatienceBadge.setAlpha(0);
    this.setAlpha(0);
    this.setPosition(this.baseX - 110, this.baseY + 24);
  }

  public setPatienceTier(tier: PatienceTier): void {
    if (this.patienceTier === tier) {
      return;
    }
    this.patienceTier = tier;

    this.scene.tweens.killTweensOf(this.impatienceBadge);
    if (tier === 'impatient' || tier === 'very_impatient') {
      const isUrgent = tier === 'very_impatient';
      this.drawImpatienceMark(this.impatienceBadge, isUrgent);
      this.impatienceBadge.setAlpha(isUrgent ? 0.95 : 0.78).setY(0);
      this.scene.tweens.add({
        targets: this.impatienceBadge,
        y: isUrgent ? -7 : -4,
        alpha: isUrgent ? 1 : 0.55,
        duration: isUrgent ? 340 : 680,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else {
      this.impatienceBadge.setAlpha(0);
    }

    if (this.isAtCounter) {
      this.startIdleBobbing();
    }
  }

  public setExpression(expression: CustomerExpression): void {
    const textureKey = this.getTextureForExpression(expression);
    if (this.expression === expression && this.characterImage.texture.key === textureKey) {
      return;
    }
    this.expression = expression;
    this.characterImage.setTexture(textureKey);

    const scale = this.activeCustomer.visuals.baseScale;
    this.scene.tweens.killTweensOf(this.characterImage);
    this.scene.tweens.add({
      targets: this.characterImage,
      y: expression === 'happy' ? -12 : -6,
      scaleX: scale * 1.025,
      scaleY: scale * 1.025,
      duration: 135,
      yoyo: true,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.characterImage.setY(0).setScale(scale);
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
      this.scene.tweens.killTweensOf(this.reactionBadge);
      this.reactionBadge.setAlpha(0);
    }
  }

  public playReceiveAnimation(): void {
    const scale = this.activeCustomer.visuals.baseScale;
    this.scene.tweens.killTweensOf(this.characterImage);
    this.scene.tweens.add({
      targets: this.characterImage,
      y: -10,
      scaleX: scale * 1.03,
      scaleY: scale * 0.98,
      duration: 130,
      yoyo: true,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.characterImage.setY(0).setScale(scale);
        this.startBreathingTween();
      },
    });
  }

  /**
   * Subtle slumped head-shake beat when a customer reaches 0% patience and decides to leave.
   */
  public playDisappointedAnimation(): void {
    const scale = this.activeCustomer.visuals.baseScale;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.killTweensOf(this.characterImage);
    this.scene.tweens.killTweensOf(this.reactionBadge);
    this.scene.tweens.killTweensOf(this.impatienceBadge);
    this.reactionBadge.setAlpha(0);
    this.impatienceBadge.setAlpha(0);
    this.setPosition(this.baseX, this.baseY);

    this.scene.tweens.add({
      targets: this.characterImage,
      y: 7,
      scaleX: scale * 1.015,
      scaleY: scale * 0.975,
      duration: 170,
      ease: 'Cubic.easeOut',
    });

    this.scene.tweens.add({
      targets: this,
      x: this.baseX - 7,
      duration: 85,
      yoyo: true,
      repeat: 2,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this.setX(this.baseX);
      },
    });
  }

  public playLeaveAnimation(onComplete: () => void): void {
    this.isAtCounter = false;
    this.patienceTier = 'happy';
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.killTweensOf(this.characterImage);
    this.scene.tweens.killTweensOf(this.reactionBadge);
    this.scene.tweens.killTweensOf(this.impatienceBadge);
    this.reactionBadge.setAlpha(0);
    this.impatienceBadge.setAlpha(0);

    const style = this.activeCustomer.visuals.entranceStyle;
    const duration =
      style === 'hurry' ? 380 : style === 'stroll' ? 600 : style === 'quiet' ? 500 : 500;

    this.scene.tweens.add({
      targets: this,
      x: this.baseX - 210,
      y: this.baseY + (style === 'bounce' ? 14 : 26),
      alpha: 0,
      duration,
      ease: style === 'hurry' ? 'Quad.easeIn' : 'Cubic.easeIn',
      onComplete: () => {
        onComplete();
      },
    });
  }

  public playEntranceAnimation(): void {
    this.isAtCounter = false;
    this.patienceTier = 'happy';
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.killTweensOf(this.characterImage);
    this.scene.tweens.killTweensOf(this.reactionBadge);
    this.scene.tweens.killTweensOf(this.impatienceBadge);

    const { visuals } = this.activeCustomer;
    this.expression = 'neutral';
    this.characterImage
      .setTexture(visuals.neutralTexture)
      .setOrigin(visuals.originX, 1)
      .setY(0)
      .setAngle(0)
      .setScale(visuals.baseScale);
    this.reactionBadge.setAlpha(0);
    this.impatienceBadge.setAlpha(0);

    const style = visuals.entranceStyle;
    let startX = this.baseX - 92;
    let startY = this.baseY + 24;
    let duration = 420;
    let ease = 'Back.easeOut';

    if (style === 'hurry') {
      startX = this.baseX - 135;
      startY = this.baseY + 12;
      duration = 310;
      ease = 'Cubic.easeOut';
    } else if (style === 'stroll') {
      startX = this.baseX - 78;
      startY = this.baseY + 18;
      duration = 540;
      ease = 'Sine.easeOut';
    } else if (style === 'bounce') {
      startX = this.baseX - 102;
      startY = this.baseY + 34;
      duration = 430;
      ease = 'Back.easeOut';
    } else if (style === 'quiet') {
      startX = this.baseX - 46;
      startY = this.baseY + 8;
      duration = 460;
      ease = 'Quad.easeOut';
    }

    this.setPosition(startX, startY);
    this.setAlpha(0);

    this.scene.tweens.add({
      targets: this,
      x: this.baseX,
      y: this.baseY,
      alpha: 1,
      duration,
      ease,
      onComplete: () => {
        this.isAtCounter = true;
        this.startIdleBobbing();
        this.startBreathingTween();
      },
    });
  }

  private getTextureForExpression(expression: CustomerExpression): string {
    switch (expression) {
      case 'happy':
        return this.activeCustomer.visuals.happyTexture;
      case 'explaining':
        return this.activeCustomer.visuals.explainingTexture;
      default:
        return this.activeCustomer.visuals.neutralTexture;
    }
  }

  private startIdleBobbing(): void {
    this.scene.tweens.killTweensOf(this);
    this.setPosition(this.baseX, this.baseY);

    if (this.patienceTier === 'left') {
      return;
    }

    if (this.patienceTier === 'very_impatient') {
      this.scene.tweens.add({
        targets: this,
        x: this.baseX + 5,
        y: this.baseY - 5,
        duration: 460,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      return;
    }

    if (this.patienceTier === 'impatient') {
      this.scene.tweens.add({
        targets: this,
        x: this.baseX + 3,
        y: this.baseY - 4,
        duration: 860,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      return;
    }

    const bobDuration =
      this.activeCustomer.visuals.entranceStyle === 'hurry' ? 1500 : 2100;
    this.scene.tweens.add({
      targets: this,
      y: this.baseY - 3,
      duration: bobDuration,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private startBreathingTween(): void {
    const scale = this.activeCustomer.visuals.baseScale;
    this.scene.tweens.add({
      targets: this.characterImage,
      scaleY: scale * 1.012,
      duration: 2100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private drawImpatienceMark(g: Phaser.GameObjects.Graphics, urgent: boolean): void {
    g.clear();
    const fill = urgent ? 0xe05248 : 0xe89c3e;

    // Small hand-drawn comic impatience marks tucked above-right of the character
    const drawDrop = (cx: number, cy: number, r: number): void => {
      g.fillStyle(fill, 0.95);
      g.fillCircle(cx, cy + r * 0.45, r);
      g.fillTriangle(cx - r * 0.85, cy + r * 0.25, cx + r * 0.85, cy + r * 0.25, cx, cy - r * 1.4);
      g.lineStyle(2.2, COLORS.PLUM_INK, 0.95);
      g.strokeCircle(cx, cy + r * 0.45, r);
    };

    if (urgent) {
      // Three crisp exclamation-style heat ticks
      g.lineStyle(4.5, COLORS.PLUM_INK, 0.95);
      g.lineBetween(96, -354, 110, -372);
      g.lineBetween(110, -338, 128, -346);
      g.lineBetween(82, -360, 88, -380);

      g.lineStyle(2.6, fill, 1);
      g.lineBetween(96, -354, 110, -372);
      g.lineBetween(110, -338, 128, -346);
      g.lineBetween(82, -360, 88, -380);
    } else {
      drawDrop(104, -352, 7.5);
    }
  }

  private drawWarmSparkles(g: Phaser.GameObjects.Graphics): void {
    const drawFourPointStar = (
      cx: number,
      cy: number,
      outer: number,
      inner: number,
    ): void => {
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

    drawFourPointStar(-108, -338, 12, 4.5);
    drawFourPointStar(-128, -304, 7.5, 3);
    drawFourPointStar(94, -356, 10, 4);
  }
}
