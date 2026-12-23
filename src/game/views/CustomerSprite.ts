import Phaser from 'phaser';
import { COLORS } from '../constants';
import type { GameSeason } from '../day/seasonCalendar';
import type { CustomerDefinition } from '../customers/customerTypes';
import {
  ensureNeutralPortraitPlaceholder,
  getCharacterPortraitAssetManager,
} from '../customers/art/CharacterPortraitAssetManager';
import {
  TARGET_COUNTER_DISPLAY_HEIGHT,
  getPortraitTextureKey,
  type UnifiedCustomerExpression,
} from '../customers/art/portraitTypes';
import { CUSTOMER_ROSTER } from '../customers/customerRoster';
import type { PatienceTier } from '../patience/patienceConfig';
import {
  getMotionDuration,
  type CustomerReactionProfile,
} from '../prep/prepFeedbackLogic';

export type CustomerExpression = UnifiedCustomerExpression;

const COUNTER_PIN_SCOPE = 'counter_active_customer';

/**
 * Computes the uniform scale factor needed to render any canonical portrait texture
 * (whether 960x960, ~749x749, ~192x192, or 320x320 neutral placeholder) at the exact
 * approved Screenshot 3 counter display height while preserving aspect ratio.
 */
export function computePortraitDisplayScale(
  textureHeight: number,
  targetDisplayHeight = TARGET_COUNTER_DISPLAY_HEIGHT,
): number {
  if (!Number.isFinite(textureHeight) || textureHeight <= 0) {
    return 1;
  }
  return targetDisplayHeight / textureHeight;
}

/**
 * Illustrated canonical customer standing naturally behind the counter.
 *
 * Guarantees:
 *  - Renders ONLY canonical FACE_001–FACE_180 seasonal/expression WebP portraits.
 *  - Never flashes an unrelated customer's portrait while loading (uses a neutral
 *    non-character silhouette placeholder until the exact canonical WebP arrives).
 *  - Dynamically normalizes scale to TARGET_COUNTER_DISPLAY_HEIGHT across EVERY
 *    texture swap, expression change, nod, reaction, and breathing tween so
 *    portraits NEVER expand or distort unexpectedly.
 */
export class CustomerSprite extends Phaser.GameObjects.Container {
  private readonly characterImage: Phaser.GameObjects.Image;
  private readonly reactionBadge: Phaser.GameObjects.Graphics;
  private readonly impatienceBadge: Phaser.GameObjects.Graphics;
  private readonly baseX: number;
  private readonly baseY: number;
  private activeCustomer: CustomerDefinition;
  private currentSeason: GameSeason = 'spring';
  private expression: CustomerExpression = 'neutral';
  private patienceTier: PatienceTier = 'happy';
  private isAtCounter = false;
  private reducedMotion = false;
  private portraitLoadToken = 0;

  public constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    initialCustomer: CustomerDefinition = CUSTOMER_ROSTER[0]!,
    initialSeason: GameSeason = 'spring',
  ) {
    super(scene, x, y);
    this.baseX = x;
    this.baseY = y;
    this.activeCustomer = initialCustomer;
    this.currentSeason = initialSeason;

    const placeholderKey = ensureNeutralPortraitPlaceholder(scene);
    this.characterImage = scene.add
      .image(0, 0, placeholderKey)
      .setOrigin(initialCustomer.visuals.originX, 1)
      .setScale(this.getNormalizedScaleForTexture(placeholderKey));

    this.reactionBadge = scene.add.graphics().setAlpha(0);
    this.drawWarmSparkles(this.reactionBadge);

    this.impatienceBadge = scene.add.graphics().setAlpha(0);
    this.drawImpatienceMark(this.impatienceBadge, false);

    this.add([this.characterImage, this.reactionBadge, this.impatienceBadge]);
    this.setDepth(20);
    scene.add.existing(this);

    this.applyPortraitForExpression('neutral');
  }

  public setSeason(season: GameSeason): void {
    if (this.currentSeason === season) {
      return;
    }
    this.currentSeason = season;
    this.applyPortraitForExpression(this.expression);
  }

  /**
   * Computes exact uniform scale from the ACTUAL decoded pixel height of `textureKey`
   * so every portrait — regardless of native resolution tier — matches Screenshot 3.
   */
  private getNormalizedScaleForTexture(textureKey: string): number {
    const tex = this.scene.textures?.get(textureKey);
    const source = tex?.getSourceImage() as
      | { readonly height?: number }
      | undefined;
    const h = source?.height ?? TARGET_COUNTER_DISPLAY_HEIGHT;
    return computePortraitDisplayScale(h, TARGET_COUNTER_DISPLAY_HEIGHT);
  }

  /** Always reads the currently attached texture's normalized resting scale. */
  private getCurrentRestingScale(): number {
    return this.getNormalizedScaleForTexture(this.characterImage.texture.key);
  }

  private applyTextureAtNormalizedScale(textureKey: string): void {
    const scale = this.getNormalizedScaleForTexture(textureKey);
    this.characterImage
      .setTexture(textureKey)
      .setOrigin(this.activeCustomer.visuals.originX, 1)
      .setScale(scale);
  }

  /**
   * Releases the counter active-customer pin and invalidates any in-flight
   * expression loads for the departing customer so they can never re-pin or apply late.
   */
  public releaseActivePortraitPin(fallbackScene?: Phaser.Scene): void {
    this.portraitLoadToken += 1;
    const targetScene = this.scene ?? fallbackScene;
    if (!targetScene) return;
    getCharacterPortraitAssetManager(targetScene).clearPinnedScope(
      COUNTER_PIN_SCOPE,
    );
  }

  private applyPortraitForExpression(
    expression: CustomerExpression,
    options?: { readonly isCustomerArrival?: boolean },
  ): string {
    const customer = this.activeCustomer;
    const faceId = customer.faceId;
    this.portraitLoadToken += 1;
    const token = this.portraitLoadToken;

    const manager = getCharacterPortraitAssetManager(this.scene);

    let cachedKey: string | null = null;
    if (options?.isCustomerArrival) {
      const promotion = manager.promoteCustomerArrival(
        faceId,
        this.currentSeason,
        expression,
        COUNTER_PIN_SCOPE,
      );
      cachedKey = promotion.textureKey;
    } else {
      cachedKey = manager.getLoadedTextureKey(
        faceId,
        this.currentSeason,
        expression,
      );
      if (cachedKey) {
        manager.setPinnedScope(COUNTER_PIN_SCOPE, [cachedKey]);
      }
    }

    if (cachedKey) {
      this.applyTextureAtNormalizedScale(cachedKey);
      manager.preloadCustomerVisitExpressions(
        faceId,
        this.currentSeason,
        expression,
      );
      return cachedKey;
    }

    // If the same character already has another expression loaded in this season, keep it
    // briefly while the requested expression loads to avoid flickering to silhouette;
    // otherwise show the neutral non-character placeholder (NEVER another customer's face!).
    const currentKey = this.characterImage.texture.key;
    const sameCharacterSeasonLoaded =
      currentKey.startsWith(`face_portrait_${faceId}_${this.currentSeason}_`);

    const interimKey = sameCharacterSeasonLoaded
      ? currentKey
      : ensureNeutralPortraitPlaceholder(this.scene);

    if (!sameCharacterSeasonLoaded) {
      manager.setPinnedScope(COUNTER_PIN_SCOPE, []);
      this.applyTextureAtNormalizedScale(interimKey);
    }

    void manager
      .loadPortrait(faceId, this.currentSeason, expression, {
        priority: 'high',
      })
      .then((loadedKey) => {
        if (
          !loadedKey ||
          token !== this.portraitLoadToken ||
          !this.active ||
          !this.characterImage.scene
        ) {
          return;
        }
        manager.setPinnedScope(COUNTER_PIN_SCOPE, [loadedKey]);
        // Kill any running breathing/reaction tween so it restarts around the exact new texture scale
        this.scene.tweens.killTweensOf(this.characterImage);
        this.applyTextureAtNormalizedScale(loadedKey);
        this.characterImage.setY(0).setAngle(0);
        if (this.isAtCounter && !this.reducedMotion) {
          this.startBreathingTween();
        }
      });

    manager.preloadCustomerVisitExpressions(
      faceId,
      this.currentSeason,
      expression,
    );
    return interimKey;
  }

  public setReducedMotion(reduced: boolean): void {
    if (this.reducedMotion === reduced) {
      return;
    }
    this.reducedMotion = reduced;
    const scale = this.getCurrentRestingScale();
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

  public setCustomer(
    customer: CustomerDefinition,
    season?: GameSeason,
    options?: { readonly isArrivalTransition?: boolean },
  ): void {
    this.activeCustomer = customer;
    if (season) {
      this.currentSeason = season;
    }
    this.expression = 'neutral';
    this.patienceTier = 'happy';
    this.scene.tweens.killTweensOf(this.characterImage);
    this.applyPortraitForExpression('neutral', {
      isCustomerArrival: options?.isArrivalTransition ?? false,
    });
    this.characterImage.setY(0).setAngle(0);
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
    if (
      this.expression === expression &&
      this.characterImage.texture.key.startsWith(
        `face_portrait_${this.activeCustomer.faceId}_${this.currentSeason}_`,
      )
    ) {
      return;
    }
    this.expression = expression;
    this.applyPortraitForExpression(expression);

    const scale = this.getCurrentRestingScale();
    this.scene.tweens.killTweensOf(this.characterImage);

    const isPositiveExpression =
      expression === 'happy' ||
      expression === 'excited' ||
      expression === 'delighted' ||
      expression === 'surprised';

    if (this.reducedMotion) {
      this.characterImage.setY(0).setAngle(0).setScale(scale);
    } else {
      this.scene.tweens.add({
        targets: this.characterImage,
        y: isPositiveExpression ? -10 : -5,
        scaleX: scale * 1.022,
        scaleY: scale * 1.022,
        duration: 135,
        yoyo: true,
        ease: 'Back.easeOut',
        onComplete: () => {
          this.characterImage
            .setY(0)
            .setScale(this.getCurrentRestingScale());
          this.startBreathingTween();
        },
      });
    }

    if (
      expression === 'happy' ||
      expression === 'excited' ||
      expression === 'delighted'
    ) {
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

  public playAcceptOrderNod(): void {
    const scale = this.getCurrentRestingScale();
    if (this.reducedMotion) {
      this.characterImage.setY(0).setAngle(0).setScale(scale);
      return;
    }
    this.scene.tweens.killTweensOf(this.characterImage);
    this.characterImage.setY(0).setAngle(0).setScale(scale);
    this.scene.tweens.add({
      targets: this.characterImage,
      y: 6,
      scaleY: scale * 0.985,
      angle: 1.4,
      duration: 115,
      yoyo: true,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this.characterImage
          .setY(0)
          .setAngle(0)
          .setScale(this.getCurrentRestingScale());
        this.startBreathingTween();
      },
    });
  }

  public playReceiveAnimation(): void {
    const scale = this.getCurrentRestingScale();
    this.scene.tweens.killTweensOf(this.characterImage);
    if (this.reducedMotion) {
      this.characterImage.setY(0).setScale(scale);
      return;
    }
    this.scene.tweens.add({
      targets: this.characterImage,
      y: -9,
      scaleX: scale * 1.028,
      scaleY: scale * 0.982,
      duration: 130,
      yoyo: true,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.characterImage.setY(0).setScale(this.getCurrentRestingScale());
        this.startBreathingTween();
      },
    });
  }

  public playOutcomeReaction(profile: CustomerReactionProfile): void {
    const scale = this.getCurrentRestingScale();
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
      this.characterImage
        .setY(0)
        .setAngle(0)
        .setScale(this.getCurrentRestingScale());
      this.startBreathingTween();
    };

    switch (profile.style) {
      case 'joyful_hop':
        this.scene.tweens.add({
          targets: this.characterImage,
          y: -14,
          scaleX: scale * 1.03,
          scaleY: scale * 1.025,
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
          y: -7,
          angle: 2.4,
          scaleX: scale * 1.018,
          scaleY: scale * 1.018,
          duration: 170,
          yoyo: true,
          ease: 'Sine.easeInOut',
          onComplete: () => {
            this.scene.tweens.add({
              targets: this.characterImage,
              y: -4,
              angle: -2.0,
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
          y: 7,
          scaleY: scale * 0.982,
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
          y: -9,
          scaleX: scale * 1.022,
          scaleY: scale * 1.025,
          duration: 200,
          yoyo: true,
          ease: 'Cubic.easeOut',
          onComplete: restoreIdle,
        });
        break;
      case 'polite_nod':
        this.scene.tweens.add({
          targets: this.characterImage,
          y: 5,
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
          y: 7,
          angle: -1.6,
          scaleY: scale * 0.978,
          duration: 185,
          ease: 'Cubic.easeOut',
          onComplete: () => {
            const resting = this.getCurrentRestingScale();
            this.scene.tweens.add({
              targets: this.characterImage,
              y: 3,
              angle: 0,
              scaleY: resting * 0.99,
              duration: 210,
              ease: 'Sine.easeInOut',
            });
          },
        });
        break;
    }
  }

  public playDisappointedAnimation(): void {
    const scale = this.getCurrentRestingScale();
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
      y: 6,
      scaleX: scale * 1.012,
      scaleY: scale * 0.978,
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
      y: this.reducedMotion
        ? this.baseY
        : this.baseY + (style === 'bounce' ? 14 : 26),
      alpha: 0,
      duration,
      ease: style === 'hurry' ? 'Quad.easeIn' : 'Cubic.easeIn',
      onComplete: () => {
        this.releaseActivePortraitPin();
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
    const expectedNeutralKey = getPortraitTextureKey(
      this.activeCustomer.faceId,
      this.currentSeason,
      'neutral',
    );
    if (this.characterImage.texture.key !== expectedNeutralKey) {
      this.applyPortraitForExpression('neutral');
    }
    this.characterImage.setY(0).setAngle(0);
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
    const scale = this.getCurrentRestingScale();
    this.scene.tweens.add({
      targets: this.characterImage,
      scaleY: scale * 1.011,
      duration: 2100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private drawImpatienceMark(g: Phaser.GameObjects.Graphics, urgent: boolean): void {
    g.clear();
    const fill = urgent ? 0xe05248 : 0xe89c3e;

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
      g.lineStyle(4.5, COLORS.PLUM_INK, 0.95);
      g.lineBetween(96, -290, 110, -308);
      g.lineBetween(110, -274, 128, -282);
      g.lineBetween(82, -296, 88, -316);

      g.lineStyle(2.6, fill, 1);
      g.lineBetween(96, -290, 110, -308);
      g.lineBetween(110, -274, 128, -282);
      g.lineBetween(82, -296, 88, -316);
    } else {
      drawDrop(104, -288, 7.5);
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

    drawFourPointStar(-108, -276, 12, 4.5);
    drawFourPointStar(-128, -242, 7.5, 3);
    drawFourPointStar(74, -296, 10, 4);
  }
}
