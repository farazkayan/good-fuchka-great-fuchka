import Phaser from 'phaser';
import { COLORS } from '../constants';
import type { CustomerDefinition } from '../customers/customerTypes';
import type { ModularExpressionId } from '../customers/art/characterArtTypes';
import {
  pinCustomerPortraitTextures,
  resolveCustomerPortraitTexture,
} from '../customers/art/ModularPortraitRenderer';
import { CUSTOMER_ROSTER } from '../customers/customerRoster';
import type { PatienceTier } from '../patience/patienceConfig';
import {
  getMotionDuration,
  type CustomerReactionProfile,
} from '../prep/prepFeedbackLogic';

export type CustomerExpression = ModularExpressionId;

const COUNTER_PIN_SCOPE = 'counter_active_customer';

/**
 * Illustrated customer character standing naturally behind the counter.
 * Renders original hand-illustrated regulars AND runtime-composited modular
 * signature regulars & infinite neighbourhood residents with per-character alignment,
 * 7-expression switching, patience-aware body language, personality-matched reactions,
 * warm idle breathing, and reduced-motion accessibility.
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
  private reducedMotion = false;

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

    const initialTexture = resolveCustomerPortraitTexture(
      scene,
      initialCustomer,
      'neutral',
    );
    pinCustomerPortraitTextures(scene, COUNTER_PIN_SCOPE, [initialTexture]);

    this.characterImage = scene.add
      .image(0, 0, initialTexture)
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

  public setReducedMotion(reduced: boolean): void {
    if (this.reducedMotion === reduced) {
      return;
    }
    this.reducedMotion = reduced;
    const scale = this.activeCustomer.visuals.baseScale;
    if (reduced) {
      this.scene.tweens.killTweensOf(this);
      this.scene.tweens.killTweensOf(this.characterImage);
      this.scene.tweens.killTweensOf(this.impatienceBadge);
      if (this.isAtCounter) {
        this.setPosition(this.baseX, this.baseY);
        this.characterImage.setY(0).setAngle(0).setScale(scale);
        if (
          this.patienceTier === 'impatient' ||
          this.patienceTier === 'very_impatient'
        ) {
          this.impatienceBadge
            .setY(0)
            .setAlpha(this.patienceTier === 'very_impatient' ? 0.95 : 0.78);
        }
      }
    } else if (this.isAtCounter) {
      this.startIdleBobbing();
      this.startBreathingTween();
      if (
        this.patienceTier === 'impatient' ||
        this.patienceTier === 'very_impatient'
      ) {
        this.startImpatiencePulse(this.patienceTier === 'very_impatient');
      }
    }
  }

  public setCustomer(customer: CustomerDefinition): void {
    this.activeCustomer = customer;
    this.expression = 'neutral';
    this.patienceTier = 'happy';
    const textureKey = resolveCustomerPortraitTexture(
      this.scene,
      customer,
      'neutral',
    );
    pinCustomerPortraitTextures(this.scene, COUNTER_PIN_SCOPE, [textureKey]);
    this.characterImage
      .setTexture(textureKey)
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
      if (!this.reducedMotion) {
        this.startImpatiencePulse(isUrgent);
      }
    } else {
      this.impatienceBadge.setAlpha(0);
    }

    if (this.isAtCounter) {
      this.startIdleBobbing();
    }
  }

  public setExpression(expression: CustomerExpression): void {
    const textureKey = this.getTextureForExpression(expression);
    if (
      this.expression === expression &&
      this.characterImage.texture.key === textureKey
    ) {
      return;
    }
    this.expression = expression;
    pinCustomerPortraitTextures(this.scene, COUNTER_PIN_SCOPE, [textureKey]);
    this.characterImage.setTexture(textureKey);

    const scale = this.activeCustomer.visuals.baseScale;
    this.scene.tweens.killTweensOf(this.characterImage);

    const isPositiveExpression =
      expression === 'happy' ||
      expression === 'excited' ||
      expression === 'surprised';

    if (this.reducedMotion) {
      this.characterImage.setY(0).setAngle(0).setScale(scale);
    } else {
      this.scene.tweens.add({
        targets: this.characterImage,
        y: isPositiveExpression ? -12 : -6,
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
    }

    if (expression === 'happy' || expression === 'excited') {
      this.scene.tweens.killTweensOf(this.reactionBadge);
      if (this.reducedMotion) {
        this.reactionBadge.setAlpha(1).setY(-6);
      } else {
        this.reactionBadge.setAlpha(0).setY(10);
        this.scene.tweens.add({
          targets: this.reactionBadge,
          alpha: 1,
          y: -6,
          duration: 240,
          ease: 'Cubic.easeOut',
        });
      }
    } else {
      this.scene.tweens.killTweensOf(this.reactionBadge);
      this.reactionBadge.setAlpha(0);
    }
  }

  /**
   * Warm subtle nod when the player accepts the customer's order ("Okay" / "Got it!").
   */
  public playAcceptOrderNod(): void {
    const scale = this.activeCustomer.visuals.baseScale;
    if (this.reducedMotion) {
      this.characterImage.setY(0).setAngle(0).setScale(scale);
      return;
    }
    this.scene.tweens.killTweensOf(this.characterImage);
    this.characterImage.setY(0).setAngle(0).setScale(scale);
    this.scene.tweens.add({
      targets: this.characterImage,
      y: 7,
      scaleY: scale * 0.985,
      angle: 1.5,
      duration: 115,
      yoyo: true,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this.characterImage.setY(0).setAngle(0).setScale(scale);
        this.startBreathingTween();
      },
    });
  }

  public playReceiveAnimation(): void {
    const scale = this.activeCustomer.visuals.baseScale;
    this.scene.tweens.killTweensOf(this.characterImage);
    if (this.reducedMotion) {
      this.characterImage.setY(0).setScale(scale);
      return;
    }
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
   * Personality- and outcome-matched serving reaction after receiving a fuchka plate.
   * Expressive yet restrained, never blocking game flow, and reduced-motion compliant.
   */
  public playOutcomeReaction(profile: CustomerReactionProfile): void {
    const scale = this.activeCustomer.visuals.baseScale;
    this.scene.tweens.killTweensOf(this.characterImage);
    this.characterImage.setY(0).setAngle(0).setScale(scale);

    if (profile.showCelebrationSparkles) {
      this.scene.tweens.killTweensOf(this.reactionBadge);
      if (this.reducedMotion) {
        this.reactionBadge.setAlpha(1).setY(-8);
      } else {
        this.reactionBadge.setAlpha(0).setY(8);
        this.scene.tweens.add({
          targets: this.reactionBadge,
          alpha: 1,
          y: -10,
          duration: 240,
          ease: 'Back.easeOut',
        });
      }
    } else if (!profile.showWarmAccent) {
      this.scene.tweens.killTweensOf(this.reactionBadge);
      this.reactionBadge.setAlpha(0);
    }

    if (this.reducedMotion) {
      return;
    }

    const restoreIdle = (): void => {
      this.characterImage.setY(0).setAngle(0).setScale(scale);
      this.startBreathingTween();
    };

    switch (profile.style) {
      case 'joyful_hop':
        this.scene.tweens.add({
          targets: this.characterImage,
          y: -18,
          scaleX: scale * 1.035,
          scaleY: scale * 1.03,
          duration: 145,
          yoyo: true,
          repeat: 1,
          ease: 'Back.easeOut',
          onComplete: restoreIdle,
        });
        break;
      case 'warm_sway':
        this.scene.tweens.add({
          targets: this.characterImage,
          y: -8,
          angle: 2.6,
          scaleX: scale * 1.02,
          scaleY: scale * 1.02,
          duration: 170,
          yoyo: true,
          ease: 'Sine.easeInOut',
          onComplete: () => {
            this.scene.tweens.add({
              targets: this.characterImage,
              y: -5,
              angle: -2.2,
              duration: 165,
              yoyo: true,
              ease: 'Sine.easeInOut',
              onComplete: restoreIdle,
            });
          },
        });
        break;
      case 'brisk_nod':
        this.scene.tweens.add({
          targets: this.characterImage,
          y: 8,
          scaleY: scale * 0.98,
          duration: 95,
          yoyo: true,
          repeat: 1,
          ease: 'Quad.easeOut',
          onComplete: restoreIdle,
        });
        break;
      case 'impressed_sparkle':
        this.scene.tweens.add({
          targets: this.characterImage,
          y: -11,
          scaleX: scale * 1.025,
          scaleY: scale * 1.03,
          duration: 200,
          yoyo: true,
          ease: 'Cubic.easeOut',
          onComplete: restoreIdle,
        });
        break;
      case 'polite_nod':
        this.scene.tweens.add({
          targets: this.characterImage,
          y: 6,
          angle: 1.2,
          duration: 135,
          yoyo: true,
          ease: 'Sine.easeInOut',
          onComplete: restoreIdle,
        });
        break;
      case 'gentle_slump':
        this.scene.tweens.add({
          targets: this.characterImage,
          y: 8,
          angle: -1.8,
          scaleY: scale * 0.975,
          duration: 185,
          ease: 'Cubic.easeOut',
          onComplete: () => {
            this.scene.tweens.add({
              targets: this.characterImage,
              y: 3,
              angle: 0,
              scaleY: scale * 0.99,
              duration: 210,
              ease: 'Sine.easeInOut',
            });
          },
        });
        break;
    }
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

    if (this.reducedMotion) {
      this.characterImage.setY(4).setScale(scale);
      return;
    }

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
    const baseDuration =
      style === 'hurry' ? 380 : style === 'stroll' ? 600 : 500;
    const duration = getMotionDuration(baseDuration, this.reducedMotion, 90);

    this.scene.tweens.add({
      targets: this,
      x: this.reducedMotion ? this.baseX - 36 : this.baseX - 210,
      y: this.reducedMotion ? this.baseY : this.baseY + (style === 'bounce' ? 14 : 26),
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
    const neutralTexture = resolveCustomerPortraitTexture(
      this.scene,
      this.activeCustomer,
      'neutral',
    );
    pinCustomerPortraitTextures(this.scene, COUNTER_PIN_SCOPE, [neutralTexture]);
    this.characterImage
      .setTexture(neutralTexture)
      .setOrigin(visuals.originX, 1)
      .setY(0)
      .setAngle(0)
      .setScale(visuals.baseScale);
    this.reactionBadge.setAlpha(0);
    this.impatienceBadge.setAlpha(0);

    const style = visuals.entranceStyle;
    let startX = this.baseX - 92;
    let startY = this.baseY + 24;
    let baseDuration = 420;
    let ease = 'Back.easeOut';

    if (style === 'hurry') {
      startX = this.baseX - 135;
      startY = this.baseY + 12;
      baseDuration = 310;
      ease = 'Cubic.easeOut';
    } else if (style === 'stroll') {
      startX = this.baseX - 78;
      startY = this.baseY + 18;
      baseDuration = 540;
      ease = 'Sine.easeOut';
    } else if (style === 'bounce') {
      startX = this.baseX - 102;
      startY = this.baseY + 34;
      baseDuration = 430;
      ease = 'Back.easeOut';
    } else if (style === 'quiet') {
      startX = this.baseX - 46;
      startY = this.baseY + 8;
      baseDuration = 460;
      ease = 'Quad.easeOut';
    }

    if (this.reducedMotion) {
      this.setPosition(this.baseX, this.baseY);
      this.setAlpha(0);
      this.scene.tweens.add({
        targets: this,
        alpha: 1,
        duration: 95,
        ease: 'Quad.easeOut',
        onComplete: () => {
          this.isAtCounter = true;
        },
      });
      return;
    }

    this.setPosition(startX, startY);
    this.setAlpha(0);

    this.scene.tweens.add({
      targets: this,
      x: this.baseX,
      y: this.baseY,
      alpha: 1,
      duration: baseDuration,
      ease,
      onComplete: () => {
        this.isAtCounter = true;
        this.startIdleBobbing();
        this.startBreathingTween();
      },
    });
  }

  private startImpatiencePulse(isUrgent: boolean): void {
    this.scene.tweens.killTweensOf(this.impatienceBadge);
    this.scene.tweens.add({
      targets: this.impatienceBadge,
      y: isUrgent ? -7 : -4,
      alpha: isUrgent ? 1 : 0.55,
      duration: isUrgent ? 340 : 680,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private getTextureForExpression(expression: CustomerExpression): string {
    return resolveCustomerPortraitTexture(
      this.scene,
      this.activeCustomer,
      expression,
    );
  }

  private startIdleBobbing(): void {
    this.scene.tweens.killTweensOf(this);
    this.setPosition(this.baseX, this.baseY);

    if (this.reducedMotion || this.patienceTier === 'left') {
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
    if (this.reducedMotion) {
      return;
    }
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
      g.fillTriangle(
        cx - r * 0.85,
        cy + r * 0.25,
        cx + r * 0.85,
        cy + r * 0.25,
        cx,
        cy - r * 1.4,
      );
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
    drawFourPointStar(74, -362, 10, 4);
  }
}
