import Phaser from 'phaser';
import {
  COLORS,
  FONTS,
  GAME_HEIGHT,
  GAME_WIDTH,
  TEXT_RESOLUTION,
} from '../constants';
import { getPersonalityProfile } from '../customers/customerPersonalities';
import { getCustomerById } from '../customers/customerRoster';
import { getDayProgressRatio } from '../day/dayClock';
import { getSeasonForDay, type GameSeason } from '../day/seasonCalendar';
import { getCharacterPortraitAssetManager } from '../customers/art/CharacterPortraitAssetManager';
import {
  COUNTER_CUSTOMER_ANCHOR_X,
  COUNTER_CUSTOMER_ANCHOR_Y,
} from '../customers/art/portraitTypes';
import { formatTaka } from '../day/economy';
import {
  getPatienceAwareReadyDialogue,
  getPatienceAwareWaitingDialogue,
} from '../patience/patienceReactions';
import {
  playFreshPlateAromaEffect,
  playServeCelebrationEffect,
} from '../prep/prepEffects';
import {
  PREP_FEEDBACK_CONFIG,
  computeDragTiltDeg,
  getCustomerReactionProfile,
  getMotionDuration,
} from '../prep/prepFeedbackLogic';
import type { OrderEvaluationTier } from '../prep/recipeEvaluator';
import { getActiveShopModifiers } from '../state/restaurantState';
import type { UserSettings } from '../state/userSettings';
import type { RestaurantState } from '../types';
import type {
  CustomizationTarget,
  RestaurantLayoutData,
} from '../customization/customizationTypes';
import { resolveExteriorBackdrop } from '../customization/exteriorResolver';
import { RestaurantBackdrop } from './RestaurantBackdrop';
import { CustomerSprite } from './CustomerSprite';
import { DialogueBubble } from '../ui/DialogueBubble';
import { RestaurantHud } from '../ui/RestaurantHud';
import { FuchkaPlateView } from '../prep/FuchkaPlateView';
import { uiSound } from '../utils/audio';

export interface CounterViewCallbacks {
  onPrimaryAction: () => void;
  onClarifyAction: () => void;
  onPlateHandedOver: () => void;
  onPauseAction?: () => void;
  onMyPadAction?: () => void;
  onRecipeBookAction?: () => void;
  onGardenAction?: () => void;
  onDecorateAction?: () => void;
}

const PLATE_REST_X = 574;
const PLATE_REST_Y = 604;
const PLATE_REST_SCALE = 0.42;
const PLATE_LIFT_SCALE = 0.5;
const PLATE_REST_DEPTH = 35;
const PLATE_DRAG_DEPTH = 75;

const HANDOFF_CENTER_X = 272;
const HANDOFF_CENTER_Y = 394;

/**
 * Front restaurant counter view where customers order, wait, physically receive
 * the dragged fuchka plate, react honestly, depart, and yield to the next customer.
 */
export class CounterView {
  private readonly scene: Phaser.Scene;
  private readonly callbacks: CounterViewCallbacks;
  private readonly backdrop: RestaurantBackdrop;
  private readonly hud: RestaurantHud;
  private readonly customer: CustomerSprite;
  private readonly dialogueBubble: DialogueBubble;
  private readonly counterPlateView: FuchkaPlateView;
  private readonly dragShadow: Phaser.GameObjects.Ellipse;
  private readonly plateHitZone: Phaser.GameObjects.Zone;
  private readonly dragPrompt: Phaser.GameObjects.Container;
  private readonly dragPromptBg: Phaser.GameObjects.Graphics;
  private readonly dragPromptText: Phaser.GameObjects.Text;
  private readonly handoffZoneVisual: Phaser.GameObjects.Container;
  private readonly handoffZoneRing: Phaser.GameObjects.Graphics;
  private readonly handoffPillBg: Phaser.GameObjects.Graphics;
  private readonly handoffZoneLabel: Phaser.GameObjects.Text;
  private readonly eveningTint: Phaser.GameObjects.Rectangle;

  private canDragPlate = false;
  private isDraggingPlate = false;
  private isHandoffAnimating = false;
  private isOverHandoffZone = false;
  private handoffZoneBonusPx = 0;
  private reducedMotion = false;
  private dragPromptTween?: Phaser.Tweens.Tween;
  private lastDragPointerX = PLATE_REST_X;
  private lastArrivedPlateOrderId = -1;
  private lastReactedOrderId = -1;
  private lastShownPayoutOrderId = -1;
  private lastDisappointedOrderId = -1;
  private activeCustomerName = '';
  private renderedCustomerId = '';
  private renderedCustomerSeason: GameSeason = 'spring';
  private isDecorating = false;
  private lastAppliedLayoutRef?: RestaurantLayoutData;
  private lastAppliedExteriorKey = '';

  public constructor(
    scene: Phaser.Scene,
    initialState: RestaurantState,
    callbacks: CounterViewCallbacks,
  ) {
    this.scene = scene;
    this.callbacks = callbacks;

    const initialExterior = resolveExteriorBackdrop(
      initialState.dayNumber,
      initialState.clockMinutes,
      initialState.dayPhase === 'day_end',
    );
    this.lastAppliedLayoutRef = initialState.restaurantCustomization.savedLayout;
    this.lastAppliedExteriorKey = initialExterior.textureKey;

    this.backdrop = new RestaurantBackdrop(
      scene,
      0,
      () => this.callbacks.onMyPadAction?.(),
      {
        layout: initialState.restaurantCustomization.savedLayout,
        exterior: initialExterior,
        equippedInterior: initialState.shopProgress.equippedDecorations.interior,
      },
    );
    // Subtle golden-hour to dusk ambient lighting overlay that deepens gently near 9:00 PM
    this.eveningTint = scene.add
      .rectangle(
        GAME_WIDTH / 2,
        GAME_HEIGHT / 2,
        GAME_WIDTH,
        GAME_HEIGHT,
        0x3b234d,
        0,
      )
      .setDepth(16);
    this.hud = new RestaurantHud(
      scene,
      initialState,
      0,
      () => this.callbacks.onPauseAction?.(),
      () => this.callbacks.onMyPadAction?.(),
      () => this.callbacks.onRecipeBookAction?.(),
      () => this.callbacks.onGardenAction?.(),
      () => this.callbacks.onDecorateAction?.(),
    );

    // Position customer naturally on the left third, lower torso tucked cleanly behind the y=492 counter slab
    const initialCustomer = getCustomerById(initialState.activeOrder.customerId);
    const initialSeason = getSeasonForDay(initialState.dayNumber);
    this.renderedCustomerId = initialCustomer.id;
    this.renderedCustomerSeason = initialSeason;
    this.customer = new CustomerSprite(
      scene,
      COUNTER_CUSTOMER_ANCHOR_X,
      COUNTER_CUSTOMER_ANCHOR_Y,
      initialCustomer,
      initialSeason,
    );
    if (initialState.dayPhase === 'opening') {
      this.customer.hideOffscreen();
    } else {
      this.customer.playEntranceAnimation();
    }

    // Soft floating shadow shown beneath the plate while carried across the counter
    this.dragShadow = scene.add
      .ellipse(PLATE_REST_X, PLATE_REST_Y + 34, 152, 42, COLORS.PLUM_INK, 0.24)
      .setDepth(PLATE_DRAG_DEPTH - 1)
      .setVisible(false);

    // Visual handoff zone indicator shown around the waiting customer while dragging the plate
    this.handoffZoneRing = scene.add.graphics();
    this.handoffZoneLabel = scene.add
      .text(0, 118, 'Hand to Guest', {
        fontFamily: FONTS.TITLE,
        fontSize: '15px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.handoffPillBg = scene.add.graphics();

    this.handoffZoneVisual = scene.add
      .container(HANDOFF_CENTER_X, HANDOFF_CENTER_Y, [
        this.handoffZoneRing,
        this.handoffPillBg,
        this.handoffZoneLabel,
      ])
      .setDepth(45)
      .setAlpha(0)
      .setVisible(false);
    this.updateHandoffPill('Hand to Guest');
    this.drawHandoffRing(false);

    // Compact finished fuchka plate resting on the front counter waiting to be picked up
    this.counterPlateView = new FuchkaPlateView(scene, {
      x: PLATE_REST_X,
      y: PLATE_REST_Y,
      scale: PLATE_REST_SCALE,
      depth: PLATE_REST_DEPTH,
      interactive: false,
    });

    // Inviting floating prompt tucked cleanly above the waiting plate
    this.dragPromptText = scene.add
      .text(0, 0, 'Drag to Guest', {
        fontFamily: FONTS.TITLE,
        fontSize: '14px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.dragPromptBg = scene.add.graphics();

    this.dragPrompt = scene.add
      .container(PLATE_REST_X, PLATE_REST_Y - 76, [
        this.dragPromptBg,
        this.dragPromptText,
      ])
      .setDepth(42)
      .setVisible(false);
    this.updateDragPromptPill('Drag to Guest');

    this.syncDragPromptPulse();

    // Generous mouse & touch pickup zone covering the waiting counter plate
    this.plateHitZone = scene.add
      .zone(PLATE_REST_X, PLATE_REST_Y, 198, 158)
      .setOrigin(0.5)
      .setDepth(PLATE_REST_DEPTH + 1)
      .setInteractive({ useHandCursor: true });

    // Speech bubble cleanly positioned to the customer's right
    this.dialogueBubble = new DialogueBubble(scene, {
      x: 842,
      y: 184,
      speakerName: initialState.activeOrder.customerName,
      dialogue: initialState.activeOrder.requestDialogue,
      primaryLabel: 'Okay',
      secondaryLabel: 'What?',
      onPrimaryAction: callbacks.onPrimaryAction,
      onSecondaryAction: callbacks.onClarifyAction,
    });

    this.bindPlateDragEvents();
    this.syncWithState(initialState);
  }

  public applyUserSettings(settings: UserSettings): void {
    this.reducedMotion = settings.reducedMotion;
    this.customer.setReducedMotion(this.reducedMotion);
    this.counterPlateView.setReducedMotion(this.reducedMotion);
    this.backdrop.setReducedMotion(this.reducedMotion);
    this.syncDragPromptPulse();
  }

  public playOrderAcceptedFeedback(): void {
    this.customer.playAcceptOrderNod();
  }

  public updateHud(deltaMs: number): void {
    this.hud.update(deltaMs);
  }

  public syncPatienceMeter(state: RestaurantState): void {
    this.hud.syncPatienceOnly(state);
  }

  public playClarificationPenaltyFeedback(penaltyAmount: number): void {
    this.hud.playClarificationDropFeedback(penaltyAmount);
  }

  public getBackdrop(): RestaurantBackdrop {
    return this.backdrop;
  }

  public syncRendererViewport(cameraScrollX: number): void {
    this.backdrop.syncCameraViewport(cameraScrollX);
  }

  public setRendererPaused(paused: boolean): void {
    this.backdrop.setRendererPaused(paused);
  }

  public destroy(): void {
    this.backdrop.destroy();
  }

  public applyCustomizationLayout(
    layout: RestaurantLayoutData,
    dayNumber: number,
    clockMinutes: number,
    isAfterHours: boolean,
  ): void {
    const exterior = resolveExteriorBackdrop(dayNumber, clockMinutes, isAfterHours);
    this.lastAppliedLayoutRef = layout;
    this.lastAppliedExteriorKey = exterior.textureKey;
    void this.backdrop.applyCustomizationLayout(layout, exterior);
  }

  public setDecorationMode(
    active: boolean,
    onSelectTarget?: (target: CustomizationTarget) => void,
  ): void {
    this.isDecorating = active;
    if (active && this.isDraggingPlate) {
      this.cancelPlateDragToRest();
    }
    this.hud.setVisible(!active);
    this.customer.setVisible(!active);
    this.backdrop.setDecorationMode(active, onSelectTarget);

    if (active) {
      this.canDragPlate = false;
      this.plateHitZone.setVisible(false);
      this.dragPrompt.setVisible(false);
      this.hideHandoffZone(false);
      this.resetPlateVisibility(false);
      this.dialogueBubble.setBubbleVisible(false, false);
    }
  }

  public syncWithState(state: RestaurantState): void {
    const isInteractive =
      !this.isDecorating &&
      state.dayPhase === 'open' &&
      !state.isPaused &&
      !state.isTransitioning &&
      state.activeView === 'counter' &&
      !state.customerPatience.abandoned;
    this.activeCustomerName = state.activeOrder.customerName;

    const currentSeason = getSeasonForDay(state.dayNumber);
    const activeCustomerDef = getCustomerById(state.activeOrder.customerId);
    if (this.renderedCustomerId !== state.activeOrder.customerId) {
      this.renderedCustomerId = state.activeOrder.customerId;
      this.renderedCustomerSeason = currentSeason;
      this.customer.setCustomer(activeCustomerDef, currentSeason, {
        isArrivalTransition: state.dayPhase === 'open',
      });
    } else if (this.renderedCustomerSeason !== currentSeason) {
      this.renderedCustomerSeason = currentSeason;
      this.customer.setSeason(currentSeason);
    }

    if (activeCustomerDef.visuals.faceId) {
      getCharacterPortraitAssetManager(this.scene).preloadNextLikelyExpression(
        activeCustomerDef.visuals.faceId,
        currentSeason,
        state.orderStatus,
        state.dialogueStage,
      );
    }

    // Apply equipped decorations visibly to the dining room, counter, and served plate
    const modifiers = getActiveShopModifiers(state);
    this.handoffZoneBonusPx = modifiers.counterHandoffBonusPx;
    this.backdrop.applyDecorations(state.shopProgress.equippedDecorations);
    this.counterPlateView.setPlateStyle(
      state.shopProgress.equippedDecorations.tabletop,
    );

    // Sync Task 017 restaurant customisation layout + Maple Row exterior when outside live draft editing
    if (!this.isDecorating) {
      const exterior = resolveExteriorBackdrop(
        state.dayNumber,
        state.clockMinutes,
        state.dayPhase === 'day_end',
      );
      const savedLayout = state.restaurantCustomization.savedLayout;
      if (
        this.lastAppliedLayoutRef !== savedLayout ||
        this.lastAppliedExteriorKey !== exterior.textureKey
      ) {
        this.lastAppliedLayoutRef = savedLayout;
        this.lastAppliedExteriorKey = exterior.textureKey;
        void this.backdrop.applyCustomizationLayout(savedLayout, exterior);
      }
    }

    // Gentle golden-dusk ambiance as evening approaches (legacy 2D only —
    // Three.js physical LightingRig handles golden_hour/blue_hour/night directly).
    const dayProgress = getDayProgressRatio(
      state.clockMinutes,
      modifiers.extraShiftMinutes,
    );
    const duskAlpha =
      this.isDecorating || this.backdrop.isThreeJsActive()
        ? 0
        : dayProgress > 0.72
          ? Math.min(0.16, ((dayProgress - 0.72) / 0.28) * 0.16)
          : 0;
    this.eveningTint.setAlpha(duskAlpha);

    this.hud.syncWithState(state);

    // If game paused or transitioned mid-drag, cleanly cancel drag and settle plate
    if (!isInteractive && this.isDraggingPlate) {
      this.cancelPlateDragToRest();
    }

    // While live Decoration Mode is active, keep gameplay counter UI tucked cleanly out of view
    if (this.isDecorating) {
      this.customer.setVisible(false);
      this.canDragPlate = false;
      this.isDraggingPlate = false;
      this.plateHitZone.setVisible(false);
      this.dragPrompt.setVisible(false);
      this.hideHandoffZone(false);
      this.resetPlateVisibility(false);
      this.dialogueBubble.setBubbleVisible(false, false);
      return;
    }

    this.customer.setVisible(state.dayPhase !== 'opening');

    // 0. Day Opening / Closing / Day-End phases: hide counter dialogue & disable plate dragging
    if (state.dayPhase !== 'open') {
      this.canDragPlate = false;
      this.isDraggingPlate = false;
      this.plateHitZone.setVisible(false);
      this.dragPrompt.setVisible(false);
      this.hideHandoffZone(false);
      this.resetPlateVisibility(false);
      this.dialogueBubble.setBubbleVisible(false, false);
      return;
    }

    // 1. Leaving phase: hide bubble and counter plate while customer walks out
    if (state.orderStatus === 'leaving') {
      this.canDragPlate = false;
      this.isDraggingPlate = false;
      this.plateHitZone.setVisible(false);
      this.dragPrompt.setVisible(false);
      this.hideHandoffZone(false);
      this.resetPlateVisibility(false);
      this.customer.setPatienceTier('left');
      return;
    }

    const activePersonality = getPersonalityProfile(
      state.activeOrder.personalityId ?? activeCustomerDef.personalityId,
    );
    const speakerBadge = state.activeOrder.isReturningCustomer
      ? state.activeOrder.isUsualOrder
        ? '★ Usual'
        : `★ ${activePersonality.shortBadge}`
      : activePersonality.shortBadge;

    // 1b. Abandoned phase (0% patience): disappointed reaction + departure message, no handoff
    if (state.orderStatus === 'abandoned') {
      this.canDragPlate = false;
      this.isDraggingPlate = false;
      this.isHandoffAnimating = false;
      this.plateHitZone.setVisible(false);
      this.dragPrompt.setVisible(false);
      this.hideHandoffZone(false);
      this.resetPlateVisibility(false);

      this.customer.setPatienceTier('left');
      this.customer.setExpression('disappointed');
      if (this.lastDisappointedOrderId !== state.activeOrder.id) {
        this.lastDisappointedOrderId = state.activeOrder.id;
        this.customer.playDisappointedAnimation();
      }
      this.dialogueBubble.updateContent({
        speakerName: state.activeOrder.customerName,
        speakerBadge,
        dialogue:
          state.abandonmentDialogue ??
          "I've been waiting way too long—sorry, I have to go!",
        enabled: false,
      });
      return;
    }

    // 2. Reacting phase: customer just received plate, shows honest reaction & payout pop
    if (state.orderStatus === 'reacting' && state.evaluation) {
      this.canDragPlate = false;
      this.isHandoffAnimating = false;
      this.plateHitZone.setVisible(false);
      this.dragPrompt.setVisible(false);
      this.hideHandoffZone(true);
      this.resetPlateVisibility(false);

      this.customer.setPatienceTier('happy');
      const reactionExpression =
        state.evaluation.tier === 'perfect'
          ? 'delighted'
          : state.evaluation.tier === 'needs_work'
            ? 'disappointed'
            : state.evaluation.customerExpression;
      this.customer.setExpression(reactionExpression);
      this.dialogueBubble.updateContent({
        speakerName: state.activeOrder.customerName,
        speakerBadge,
        dialogue: state.evaluation.reactionDialogue,
        enabled: false,
      });

      if (this.lastReactedOrderId !== state.activeOrder.id) {
        this.lastReactedOrderId = state.activeOrder.id;
        const reactionProfile = getCustomerReactionProfile(
          state.evaluation.tier,
          activePersonality.id,
          activeCustomerDef.visuals.entranceStyle,
        );
        this.customer.playOutcomeReaction(reactionProfile);

        if (state.evaluation.tier === 'perfect') {
          playServeCelebrationEffect(this.scene, HANDOFF_CENTER_X + 18, 252, {
            reducedMotion: this.reducedMotion,
          });
        }
        if (state.evaluation.tipAmount > 0) {
          this.backdrop.playTipJarBounce(this.reducedMotion);
        }
      }

      if (
        state.lastPayout !== null &&
        this.lastShownPayoutOrderId !== state.activeOrder.id
      ) {
        this.lastShownPayoutOrderId = state.activeOrder.id;
        this.playPayoutPopup(
          state.lastPayout,
          state.evaluation.tier,
          state.evaluation.tipAmount,
        );
      }
      return;
    }

    const patienceTier = state.customerPatience.tier;
    const isVisiblyImpatient =
      patienceTier === 'impatient' || patienceTier === 'very_impatient';
    this.customer.setPatienceTier(patienceTier);

    // 3. Ready to serve: finished plate sits on counter waiting for physical pickup & drag!
    if (state.orderStatus === 'ready_to_serve' && state.preparedPlate) {
      this.canDragPlate = isInteractive && !this.isHandoffAnimating;
      this.updateDragPromptPill(`Drag to ${state.activeOrder.customerName}`);
      this.updateHandoffPill(`Hand to ${state.activeOrder.customerName}`);

      if (!this.isDraggingPlate && !this.isHandoffAnimating) {
        const isFreshArrival =
          this.lastArrivedPlateOrderId !== state.activeOrder.id &&
          state.activeView === 'counter' &&
          !state.isTransitioning;

        this.counterPlateView.setDepth(PLATE_REST_DEPTH);
        this.counterPlateView.setAngle(0);
        this.counterPlateView.syncState(state.preparedPlate, false);

        if (isFreshArrival) {
          this.lastArrivedPlateOrderId = state.activeOrder.id;
          this.playCounterPlateArrival();
        } else {
          this.counterPlateView.setPosition(PLATE_REST_X, PLATE_REST_Y);
          this.counterPlateView.setScale(PLATE_REST_SCALE);
          this.counterPlateView.setAlpha(1);
        }

        this.plateHitZone.setVisible(true);
        if (this.plateHitZone.input) {
          this.plateHitZone.input.cursor = this.canDragPlate
            ? 'grab'
            : 'default';
        }
        this.dragPrompt.setVisible(this.canDragPlate);
      }

      this.customer.setExpression(isVisiblyImpatient ? 'impatient' : 'happy');
      this.dialogueBubble.updateContent({
        speakerName: state.activeOrder.customerName,
        speakerBadge,
        dialogue: getPatienceAwareReadyDialogue(
          state.activeOrder.readyDialogue,
          patienceTier,
          state.activeOrder.id,
        ),
        enabled: false,
      });
      return;
    }

    // 4. Waiting / Clarifying / Pending order phases
    this.canDragPlate = false;
    this.isDraggingPlate = false;
    this.isHandoffAnimating = false;
    this.plateHitZone.setVisible(false);
    this.dragPrompt.setVisible(false);
    this.hideHandoffZone(false);
    this.resetPlateVisibility(false);

    if (state.dialogueStage === 'accepted') {
      this.customer.setExpression(isVisiblyImpatient ? 'impatient' : 'happy');
      this.dialogueBubble.updateContent({
        speakerName: state.activeOrder.customerName,
        speakerBadge,
        dialogue: getPatienceAwareWaitingDialogue(
          state.activeOrder.waitingDialogue,
          patienceTier,
          state.activeOrder.id,
        ),
        primaryLabel: 'To Kitchen',
        enabled: isInteractive,
      });
      return;
    }

    if (state.dialogueStage === 'clarified') {
      this.customer.setExpression('confused');
      this.dialogueBubble.updateContent({
        speakerName: state.activeOrder.customerName,
        speakerBadge,
        dialogue: state.activeOrder.clarificationDialogue,
        primaryLabel: 'Got it!',
        enabled: isInteractive,
      });
      return;
    }

    this.customer.setExpression(isVisiblyImpatient ? 'impatient' : 'neutral');
    this.dialogueBubble.updateContent({
      speakerName: state.activeOrder.customerName,
      speakerBadge,
      dialogue: state.activeOrder.requestDialogue,
      primaryLabel: 'Okay',
      secondaryLabel: 'What?',
      enabled: isInteractive,
    });
  }

  public releaseActivePortraitPin(): void {
    this.customer.releaseActivePortraitPin(this.scene);
  }

  public prepareForDayOpening(customerId: string, season?: GameSeason): void {
    this.renderedCustomerId = customerId;
    if (season) {
      this.renderedCustomerSeason = season;
    }
    this.customer.setCustomer(getCustomerById(customerId), season, {
      isArrivalTransition: false,
    });
    this.customer.hideOffscreen();
    this.dialogueBubble.setBubbleVisible(false, false);
    this.lastArrivedPlateOrderId = -1;
    this.lastReactedOrderId = -1;
    this.lastShownPayoutOrderId = -1;
    this.lastDisappointedOrderId = -1;
  }

  public playCustomerLeave(onComplete: () => void): void {
    this.dialogueBubble.setBubbleVisible(false, true);
    this.customer.playLeaveAnimation(onComplete);
  }

  public playNextCustomerEntrance(customerId?: string, season?: GameSeason): void {
    if (
      customerId &&
      (this.renderedCustomerId !== customerId ||
        (season && this.renderedCustomerSeason !== season))
    ) {
      this.renderedCustomerId = customerId;
      if (season) {
        this.renderedCustomerSeason = season;
      }
      this.customer.setCustomer(getCustomerById(customerId), season, {
        isArrivalTransition: true,
      });
    }
    this.customer.playEntranceAnimation();
    this.dialogueBubble.setBubbleVisible(true, true);
  }

  private playCounterPlateArrival(): void {
    this.scene.tweens.killTweensOf(this.counterPlateView);
    uiSound.playPlateSetDown();

    if (this.reducedMotion) {
      this.counterPlateView
        .setPosition(PLATE_REST_X, PLATE_REST_Y)
        .setScale(PLATE_REST_SCALE)
        .setAngle(0)
        .setAlpha(1);
      return;
    }

    this.counterPlateView
      .setPosition(PLATE_REST_X + 74, PLATE_REST_Y - 12)
      .setScale(PLATE_REST_SCALE * 0.9)
      .setAngle(3)
      .setAlpha(0.3);

    this.scene.tweens.add({
      targets: this.counterPlateView,
      x: PLATE_REST_X,
      y: PLATE_REST_Y,
      scaleX: PLATE_REST_SCALE,
      scaleY: PLATE_REST_SCALE,
      angle: 0,
      alpha: 1,
      duration: PREP_FEEDBACK_CONFIG.COUNTER_PLATE_ARRIVE_MS,
      ease: 'Back.easeOut',
      onComplete: () => {
        playFreshPlateAromaEffect(
          this.scene,
          PLATE_REST_X,
          PLATE_REST_Y - 18,
          { reducedMotion: this.reducedMotion },
        );
      },
    });
  }

  private syncDragPromptPulse(): void {
    if (this.dragPromptTween) {
      this.dragPromptTween.stop();
      this.dragPromptTween = undefined;
    }
    this.dragPrompt.setY(PLATE_REST_Y - 76);
    if (this.reducedMotion) {
      return;
    }
    this.dragPromptTween = this.scene.tweens.add({
      targets: this.dragPrompt,
      y: PLATE_REST_Y - 84,
      duration: 950,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private bindPlateDragEvents(): void {
    this.plateHitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (
        !this.canDragPlate ||
        this.isDraggingPlate ||
        this.isHandoffAnimating
      ) {
        return;
      }

      this.isDraggingPlate = true;
      this.isOverHandoffZone = false;
      this.lastDragPointerX = pointer.worldX;
      this.dragPrompt.setVisible(false);
      this.plateHitZone.setVisible(false);

      uiSound.playPlatePickup();

      // Tactile pickup lift animation
      this.scene.tweens.killTweensOf(this.counterPlateView);
      this.counterPlateView.setDepth(PLATE_DRAG_DEPTH).setAngle(0);
      this.scene.tweens.add({
        targets: this.counterPlateView,
        scaleX: PLATE_LIFT_SCALE,
        scaleY: PLATE_LIFT_SCALE,
        duration: getMotionDuration(120, this.reducedMotion, 40),
        ease: 'Back.easeOut',
      });

      this.dragShadow
        .setPosition(pointer.worldX + 6, pointer.worldY + 42)
        .setScale(1.06, 0.92)
        .setAlpha(0.22)
        .setVisible(true);
      this.counterPlateView.setPosition(pointer.worldX, pointer.worldY - 14);

      this.showHandoffZone();
    });

    const onMove = (pointer: Phaser.Input.Pointer): void => {
      if (!this.isDraggingPlate) return;

      const deltaX = pointer.worldX - this.lastDragPointerX;
      this.lastDragPointerX = pointer.worldX;

      const targetX = Phaser.Math.Clamp(pointer.worldX, 76, 1204);
      const targetY = Phaser.Math.Clamp(pointer.worldY - 14, 92, 650);
      this.counterPlateView.setPosition(targetX, targetY);
      this.counterPlateView.setAngle(
        computeDragTiltDeg(deltaX * 0.85, this.reducedMotion),
      );
      this.dragShadow.setPosition(targetX + 6, targetY + 48);

      const overZone = this.isPointInHandoffZone(
        pointer.worldX,
        pointer.worldY,
      );
      if (overZone !== this.isOverHandoffZone) {
        this.isOverHandoffZone = overZone;
        this.drawHandoffRing(overZone);
        if (!this.reducedMotion) {
          this.scene.tweens.killTweensOf(this.handoffZoneVisual);
          this.scene.tweens.add({
            targets: this.handoffZoneVisual,
            scaleX: overZone ? 1.05 : 1,
            scaleY: overZone ? 1.05 : 1,
            duration: 110,
            ease: 'Back.easeOut',
          });
        }
      }
    };

    const onUp = (pointer: Phaser.Input.Pointer): void => {
      if (!this.isDraggingPlate) return;
      this.isDraggingPlate = false;
      this.dragShadow.setVisible(false);

      const droppedOnCustomer = this.isPointInHandoffZone(
        pointer.worldX,
        pointer.worldY,
      );

      if (droppedOnCustomer) {
        this.completePhysicalHandoff();
      } else {
        this.snapPlateBackToCounter();
      }
    };

    const onCancel = (): void => {
      if (!this.isDraggingPlate) return;
      this.cancelPlateDragToRest();
    };

    this.scene.input.on('pointermove', onMove);
    this.scene.input.on('pointerup', onUp);
    this.scene.input.on('pointerupoutside', onCancel);
    this.scene.input.on('gameout', onCancel);

    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scene.input.off('pointermove', onMove);
      this.scene.input.off('pointerup', onUp);
      this.scene.input.off('pointerupoutside', onCancel);
      this.scene.input.off('gameout', onCancel);
      if (this.dragPromptTween) {
        this.dragPromptTween.stop();
        this.dragPromptTween = undefined;
      }
    });
  }

  private cancelPlateDragToRest(): void {
    this.isDraggingPlate = false;
    this.dragShadow.setVisible(false);
    this.hideHandoffZone(false);
    this.scene.tweens.killTweensOf(this.counterPlateView);
    this.counterPlateView
      .setPosition(PLATE_REST_X, PLATE_REST_Y)
      .setScale(PLATE_REST_SCALE)
      .setAngle(0)
      .setDepth(PLATE_REST_DEPTH);
    if (this.canDragPlate) {
      this.plateHitZone.setVisible(true);
      this.dragPrompt.setVisible(true);
    }
  }

  private completePhysicalHandoff(): void {
    this.isHandoffAnimating = true;
    this.canDragPlate = false;
    this.hideHandoffZone(true);

    uiSound.playPlateHandoff();
    this.customer.playReceiveAnimation();

    // Smooth physical handoff glide into the customer's hands
    this.scene.tweens.killTweensOf(this.counterPlateView);
    this.scene.tweens.add({
      targets: this.counterPlateView,
      x: HANDOFF_CENTER_X,
      y: 462,
      scaleX: 0.34,
      scaleY: 0.34,
      angle: 0,
      alpha: 0,
      duration: getMotionDuration(
        PREP_FEEDBACK_CONFIG.HANDOFF_GLIDE_MS,
        this.reducedMotion,
        75,
      ),
      ease: 'Cubic.easeInOut',
      onComplete: () => {
        this.counterPlateView.setVisible(false);
        this.isHandoffAnimating = false;
        this.callbacks.onPlateHandedOver();
      },
    });
  }

  private snapPlateBackToCounter(): void {
    this.hideHandoffZone(true);
    uiSound.playPlateSetDown();
    this.scene.tweens.killTweensOf(this.counterPlateView);
    this.scene.tweens.add({
      targets: this.counterPlateView,
      x: PLATE_REST_X,
      y: PLATE_REST_Y,
      scaleX: PLATE_REST_SCALE,
      scaleY: PLATE_REST_SCALE,
      angle: 0,
      duration: getMotionDuration(210, this.reducedMotion, 65),
      ease: 'Back.easeOut',
      onComplete: () => {
        this.counterPlateView.setDepth(PLATE_REST_DEPTH);
        if (this.canDragPlate) {
          this.plateHitZone.setVisible(true);
          this.dragPrompt.setVisible(true);
        }
      },
    });
  }

  private isPointInHandoffZone(worldX: number, worldY: number): boolean {
    const pad = this.handoffZoneBonusPx;
    return (
      worldX >= 76 - pad * 0.5 &&
      worldX <= 462 + pad &&
      worldY >= 148 - pad * 0.5 &&
      worldY <= 576 + pad * 0.5
    );
  }

  private updateDragPromptPill(label: string): void {
    this.dragPromptText.setScale(1).setText(label);
    const maxTextW = 336;
    if (this.dragPromptText.width > maxTextW) {
      this.dragPromptText.setScale(maxTextW / this.dragPromptText.width);
    }
    const pillW = Math.max(152, Math.ceil(this.dragPromptText.displayWidth) + 28);
    const halfW = pillW / 2;
    this.dragPromptBg.clear();
    this.dragPromptBg.fillStyle(COLORS.PLUM_INK, 0.2);
    this.dragPromptBg.fillRoundedRect(-halfW, -15 + 3, pillW, 30, 11);
    this.dragPromptBg.fillStyle(0xfff6db, 0.98);
    this.dragPromptBg.fillRoundedRect(-halfW, -15, pillW, 30, 11);
    this.dragPromptBg.lineStyle(2.4, COLORS.PLUM_INK, 1);
    this.dragPromptBg.strokeRoundedRect(-halfW, -15, pillW, 30, 11);
  }

  private updateHandoffPill(label: string): void {
    this.handoffZoneLabel.setScale(1).setText(label);
    const maxTextW = 320;
    if (this.handoffZoneLabel.width > maxTextW) {
      this.handoffZoneLabel.setScale(maxTextW / this.handoffZoneLabel.width);
    }
    const pillW = Math.max(172, Math.ceil(this.handoffZoneLabel.displayWidth) + 28);
    const halfW = pillW / 2;
    this.handoffPillBg.clear();
    this.handoffPillBg.fillStyle(0xfff9ee, 0.96);
    this.handoffPillBg.fillRoundedRect(-halfW, 102, pillW, 32, 12);
    this.handoffPillBg.lineStyle(2.6, COLORS.PLUM_INK, 1);
    this.handoffPillBg.strokeRoundedRect(-halfW, 102, pillW, 32, 12);
  }

  private showHandoffZone(): void {
    this.updateHandoffPill(`Hand to ${this.activeCustomerName}`);
    this.drawHandoffRing(false);
    this.handoffZoneVisual
      .setVisible(true)
      .setScale(this.reducedMotion ? 1 : 0.95);
    this.scene.tweens.killTweensOf(this.handoffZoneVisual);
    this.scene.tweens.add({
      targets: this.handoffZoneVisual,
      alpha: 1,
      scaleX: 1,
      scaleY: 1,
      duration: getMotionDuration(150, this.reducedMotion, 50),
      ease: 'Cubic.easeOut',
    });
  }

  private hideHandoffZone(animate: boolean): void {
    this.isOverHandoffZone = false;
    this.scene.tweens.killTweensOf(this.handoffZoneVisual);
    if (!animate) {
      this.handoffZoneVisual.setAlpha(0).setVisible(false);
      return;
    }
    this.scene.tweens.add({
      targets: this.handoffZoneVisual,
      alpha: 0,
      duration: getMotionDuration(130, this.reducedMotion, 45),
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.handoffZoneVisual.setVisible(false);
      },
    });
  }

  private drawHandoffRing(isActive: boolean): void {
    const g = this.handoffZoneRing;
    const w = 256;
    const h = 236;
    const hw = w / 2;
    const hh = h / 2;
    const r = 34;

    g.clear();
    g.fillStyle(isActive ? 0xd9f2b8 : 0xfff3cf, isActive ? 0.34 : 0.22);
    g.fillRoundedRect(-hw, -hh, w, h, r);

    g.lineStyle(
      isActive ? 4.2 : 3.2,
      isActive ? 0x5c943e : COLORS.MARIGOLD,
      isActive ? 0.95 : 0.85,
    );
    g.strokeRoundedRect(-hw, -hh, w, h, r);
  }

  private playPayoutPopup(
    amount: number,
    tier: OrderEvaluationTier,
    tipAmount: number,
  ): void {
    const isPerfect = tier === 'perfect';
    const label =
      amount > 0
        ? `${formatTaka(amount, true)}${isPerfect ? ' ★' : ''}`
        : 'No Payment';
    const bgFill = amount > 0 ? (isPerfect ? 0x7cb25a : 0xd69b3a) : 0xc75c4a;
    const subLabel =
      amount > 0 && tipAmount > 0
        ? `incl. ${formatTaka(tipAmount, true)} tip`
        : tier === 'good' && amount > 0
          ? 'Partial Match'
          : '';

    const text = this.scene.add
      .text(0, subLabel ? -7 : 0, label, {
        fontFamily: FONTS.TITLE,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#FFFDF7',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const children: Phaser.GameObjects.GameObject[] = [];
    let subText: Phaser.GameObjects.Text | undefined;
    if (subLabel) {
      subText = this.scene.add
        .text(0, 12, subLabel, {
          fontFamily: FONTS.UI,
          fontSize: '11.5px',
          fontStyle: '700',
          color: '#FFF7E2',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
    }

    const w = Math.max(
      118,
      Math.max(text.width, subText?.width ?? 0) + 28,
    );
    const h = subLabel ? 50 : 38;
    const bg = this.scene.add.graphics();
    bg.fillStyle(COLORS.PLUM_INK, 0.22);
    bg.fillRoundedRect(-w / 2 + 1, -h / 2 + 4, w, h, 14);
    bg.fillStyle(bgFill, 1);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 14);
    bg.lineStyle(2.8, COLORS.PLUM_INK, 1);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 14);

    children.push(bg, text);
    if (subText) {
      children.push(subText);
    }

    const pop = this.scene.add
      .container(432, this.reducedMotion ? 416 : 464, children)
      .setDepth(82)
      .setScale(this.reducedMotion ? 1 : 0.75)
      .setAlpha(0);

    this.scene.tweens.add({
      targets: pop,
      y: 410,
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      duration: getMotionDuration(240, this.reducedMotion, 75),
      ease: 'Back.easeOut',
      onComplete: () => {
        if (!pop.active) return;
        this.scene.tweens.add({
          targets: pop,
          y: this.reducedMotion ? 410 : 374,
          alpha: 0,
          delay: 1120,
          duration: getMotionDuration(340, this.reducedMotion, 95),
          ease: 'Cubic.easeIn',
          onComplete: () => {
            if (pop.active) pop.destroy();
          },
        });
      },
    });
  }

  private resetPlateVisibility(visible: boolean): void {
    this.dragShadow.setVisible(false);
    this.counterPlateView.setVisible(visible);
  }
}
