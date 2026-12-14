import Phaser from 'phaser';
import {
  COLORS,
  FONTS,
  GAME_HEIGHT,
  GAME_WIDTH,
  SCENE_FADE_DURATION_MS,
  SCENE_KEYS,
  TEXT_RESOLUTION,
  VIEW_TRANSITION_DURATION_MS,
} from '../constants';
import { getDayReceiptSummary } from '../day/dailyStats';
import { roundCurrency, type IngredientExpenseType } from '../day/economy';
import { PATIENCE_CONFIG } from '../patience/patienceConfig';
import { getEquipmentNeedingRepair } from '../shop/equipmentManager';
import type {
  DecorationId,
  EquipmentId,
  ShopIngredientId,
  ShopTabId,
  UpgradeId,
} from '../shop/shopTypes';
import {
  canAcceptOrder,
  canBeginCustomerLeave,
  canBringPlateToCounter,
  canClarifyOrder,
  canFinalizeDayEnd,
  canHandoffPlate,
  canOpenPrep,
  canReturnToCounter,
  canSpawnNextCustomer,
  canStartNextDay,
  createInitialRestaurantState,
  getActiveShopModifiers,
  getCameraScrollXForView,
  transitionRestaurantState,
} from '../state/restaurantState';
import { loadSavedProgress, saveGameProgress } from '../state/saveStorage';
import type { PlateState } from '../prep/prepState';
import type { RestaurantAction, RestaurantState } from '../types';
import { CounterView } from '../views/CounterView';
import { PrepView } from '../views/PrepView';
import { DayOpeningOverlay } from '../ui/DayOpeningOverlay';
import { DayEndReceiptOverlay } from '../ui/DayEndReceiptOverlay';
import { AfterHoursManagementOverlay } from '../ui/AfterHoursManagementOverlay';
import { configureLogicalCamera } from '../utils/camera';
import {
  getClockSpeedFromQuery,
  getPatienceSpeedFromQuery,
  getShopTestQueryParams,
  syncDomGameState,
} from '../utils/domState';
import { uiSound } from '../utils/audio';

const CUSTOMER_REACTION_HOLD_MS = 2250;
const CUSTOMER_ABANDONMENT_HOLD_MS = 2150;
const NEXT_CUSTOMER_DOORWAY_DELAY_MS = 280;
const DAY_CLOSE_BEAT_MS = 520;

export class RestaurantScene extends Phaser.Scene {
  private state: RestaurantState = createInitialRestaurantState();
  private counterView?: CounterView;
  private prepView?: PrepView;
  private dayOpeningOverlay?: DayOpeningOverlay;
  private dayEndReceiptOverlay?: DayEndReceiptOverlay;
  private afterHoursShopOverlay?: AfterHoursManagementOverlay;
  private pauseVeil?: Phaser.GameObjects.Container;
  private reactionLeaveTimer?: Phaser.Time.TimerEvent;
  private nextCustomerTimer?: Phaser.Time.TimerEvent;
  private closingBeatTimer?: Phaser.Time.TimerEvent;
  private clockSpeedMultiplier = 1;
  private patienceSpeedMultiplier = 1;
  private closingBellPlayed = false;
  private handledAbandonmentOrderId = -1;
  private pausedByVisibility = false;

  public constructor() {
    super({ key: SCENE_KEYS.RESTAURANT });
  }

  public create(): void {
    this.clearLifecycleTimers();
    this.clockSpeedMultiplier = getClockSpeedFromQuery();
    this.patienceSpeedMultiplier = getPatienceSpeedFromQuery();
    this.closingBellPlayed = false;
    this.handledAbandonmentOrderId = -1;
    this.pausedByVisibility = false;

    const saved = loadSavedProgress();
    this.state = createInitialRestaurantState({
      savedData: saved,
      initialDayPhase: 'opening',
    });

    // Two adjacent logical 1280x720 panels: Counter (0..1280) and Prep (1280..2560)
    const camera = configureLogicalCamera(this);
    camera.setScroll(getCameraScrollXForView('counter'), 0);
    camera.fadeIn(SCENE_FADE_DURATION_MS, 255, 245, 232);

    this.counterView = new CounterView(this, this.state, {
      onPrimaryAction: () => this.handleCounterPrimaryAction(),
      onClarifyAction: () => this.handleCounterClarifyAction(),
      onPlateHandedOver: () => this.handlePlateHandedOver(),
    });

    this.prepView = new PrepView(this, this.state, {
      onReturnToCounter: () => this.handleReturnToCounter(),
      onServeOrder: (plate) => this.handleBringPlateToCounter(plate),
      onIngredientUsed: (ingredient) => this.handleIngredientUsed(ingredient),
    });

    this.dayOpeningOverlay = new DayOpeningOverlay(this);
    this.dayEndReceiptOverlay = new DayEndReceiptOverlay(this);
    this.afterHoursShopOverlay = new AfterHoursManagementOverlay(this, {
      onSelectTab: (tab) => this.handleShopSelectTab(tab),
      onPurchaseUpgrade: (id) => this.handleShopPurchaseUpgrade(id),
      onPurchaseIngredient: (id) => this.handleShopPurchaseIngredient(id),
      onPurchaseDecoration: (id) => this.handleShopPurchaseDecoration(id),
      onEquipDecoration: (id) => this.handleShopEquipDecoration(id),
      onRepairEquipment: (id) => this.handleShopRepairEquipment(id),
      onStartNextDay: () => this.handleStartNextDay(),
    });
    this.pauseVeil = this.createPauseVeil();

    this.syncViewsAndDom();
    this.bindKeyboardShortcuts();
    this.bindTabVisibilityPause();

    const shopQuery = getShopTestQueryParams();
    if (shopQuery.openShop) {
      this.openAfterHoursDirectlyForVerification(
        shopQuery.bonusFunds,
        shopQuery.testRepair,
      );
    } else {
      this.beginDayOpeningSequence();
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.clearLifecycleTimers();
      this.dayOpeningOverlay?.destroy();
      this.dayEndReceiptOverlay?.destroy();
      this.afterHoursShopOverlay?.destroy();
      this.pauseVeil?.destroy();
    });
  }

  public override update(_time: number, delta: number): void {
    this.counterView?.updateHud(delta);
    this.prepView?.updateHud(delta);

    if (
      this.state.dayPhase !== 'open' ||
      this.state.isPaused ||
      (typeof document !== 'undefined' && document.hidden)
    ) {
      return;
    }

    const prevTimeLabel = this.state.timeLabel;
    const prevClosing = this.state.isClosingTimeReached;
    const prevPatiencePercent = this.state.customerPatience.displayPercent;
    const prevPatienceTier = this.state.customerPatience.tier;
    const prevOrderStatus = this.state.orderStatus;

    let nextState = transitionRestaurantState(this.state, {
      type: 'TICK_CLOCK',
      deltaMs: delta,
      speedMultiplier: this.clockSpeedMultiplier,
    });

    nextState = transitionRestaurantState(nextState, {
      type: 'TICK_PATIENCE',
      deltaMs: delta,
      speedMultiplier: this.patienceSpeedMultiplier,
    });

    if (nextState === this.state) {
      return;
    }

    this.state = nextState;

    if (!prevClosing && this.state.isClosingTimeReached && !this.closingBellPlayed) {
      this.closingBellPlayed = true;
      uiSound.playClosingBell();
    }

    // Keep the HUD bar target smoothly updated every frame
    this.counterView?.syncPatienceMeter(this.state);
    this.prepView?.syncPatienceMeter(this.state);

    // Handle atomic 0% patience abandonment from either Counter or Kitchen
    if (
      prevOrderStatus !== 'abandoned' &&
      this.state.orderStatus === 'abandoned'
    ) {
      this.handleOrderAbandoned();
      return;
    }

    // Sync full views & DOM whenever visible time, patience percent, tier, or status changes
    if (
      this.state.timeLabel !== prevTimeLabel ||
      this.state.isClosingTimeReached !== prevClosing ||
      this.state.customerPatience.displayPercent !== prevPatiencePercent ||
      this.state.customerPatience.tier !== prevPatienceTier ||
      this.state.orderStatus !== prevOrderStatus
    ) {
      this.syncViewsAndDom();
    }
  }

  private beginDayOpeningSequence(): void {
    this.closingBellPlayed = false;
    this.handledAbandonmentOrderId = -1;
    this.cameras.main.setScroll(getCameraScrollXForView('counter'), 0);
    this.counterView?.prepareForDayOpening(this.state.activeOrder.customerId);
    this.prepView?.resetPlate();
    this.syncViewsAndDom();

    const modifiers = getActiveShopModifiers(this.state);
    uiSound.playShopOpen();
    this.dayOpeningOverlay?.show({
      dayNumber: this.state.dayNumber,
      openingBalance: this.state.dailyStats.openingBalance,
      extraShiftMinutes: modifiers.extraShiftMinutes,
      onComplete: () => this.finishDayOpeningSequence(),
    });
  }

  private finishDayOpeningSequence(): void {
    if (this.state.dayPhase !== 'opening') {
      return;
    }
    this.state = transitionRestaurantState(this.state, {
      type: 'FINISH_DAY_OPENING',
    });
    this.syncViewsAndDom();
    uiSound.playDoorChime();
    this.counterView?.playNextCustomerEntrance(this.state.activeOrder.customerId);
  }

  private handleIngredientUsed(ingredient: IngredientExpenseType): void {
    const nextState = transitionRestaurantState(this.state, {
      type: 'RECORD_INGREDIENT_COST',
      ingredient,
    });
    if (nextState === this.state) {
      return;
    }
    this.state = nextState;
    this.syncViewsAndDom();
  }

  private handleCounterClarifyAction(): void {
    if (!canClarifyOrder(this.state)) {
      return;
    }
    const prevApplied = this.state.customerPatience.clarificationPenaltyApplied;
    const prevOrderStatus = this.state.orderStatus;

    uiSound.playTap();
    this.dispatchAndAnimate({ type: 'CLARIFY_ORDER' });

    if (!prevApplied && this.state.customerPatience.clarificationPenaltyApplied) {
      this.counterView?.playClarificationPenaltyFeedback(
        PATIENCE_CONFIG.CLARIFICATION_PENALTY,
      );
    }

    if (
      prevOrderStatus !== 'abandoned' &&
      this.state.orderStatus === 'abandoned'
    ) {
      this.handleOrderAbandoned();
    }
  }

  private handleCounterPrimaryAction(): void {
    if (canAcceptOrder(this.state)) {
      uiSound.playOrderAccepted();
      this.dispatchAndAnimate({ type: 'ACCEPT_ORDER' });
      return;
    }

    if (canOpenPrep(this.state)) {
      uiSound.playTap();
      this.dispatchAndAnimate({ type: 'OPEN_PREP' });
    }
  }

  private handleReturnToCounter(): void {
    if (!canReturnToCounter(this.state)) {
      return;
    }
    uiSound.playViewReturn();
    this.dispatchAndAnimate({ type: 'RETURN_TO_COUNTER' });
  }

  private handleBringPlateToCounter(plate: PlateState): void {
    if (!canBringPlateToCounter(this.state)) {
      return;
    }
    uiSound.playPlatePlace();
    this.dispatchAndAnimate({
      type: 'BRING_PLATE_TO_COUNTER',
      plate,
    });
  }

  private handlePlateHandedOver(): void {
    if (!canHandoffPlate(this.state)) {
      return;
    }

    const nextState = transitionRestaurantState(this.state, {
      type: 'HANDOFF_PLATE',
    });
    if (nextState === this.state) {
      return;
    }

    this.state = nextState;
    this.syncViewsAndDom();

    const tier = this.state.evaluation?.tier;
    if (tier === 'perfect') {
      uiSound.playServeComplete(true);
    } else if (tier === 'good') {
      uiSound.playServeComplete(false);
    } else {
      uiSound.playOrderDisappointed();
    }

    // Give the customer a clear moment to react before naturally leaving
    this.clearLifecycleTimers();
    this.reactionLeaveTimer = this.time.delayedCall(
      CUSTOMER_REACTION_HOLD_MS,
      () => this.beginCustomerDeparture(),
    );
  }

  /**
   * Executes the full 0% patience abandonment flow cleanly once per order—whether the
   * player was waiting at the counter or mid-preparation in the kitchen.
   */
  private handleOrderAbandoned(): void {
    if (this.handledAbandonmentOrderId === this.state.activeOrder.id) {
      return;
    }
    this.handledAbandonmentOrderId = this.state.activeOrder.id;
    this.clearLifecycleTimers();

    // Discard any abandoned in-progress plate on the prep station
    this.prepView?.resetPlate();
    uiSound.playOrderDisappointed();
    this.syncViewsAndDom();

    const scheduleDeparture = (): void => {
      this.clearLifecycleTimers();
      this.reactionLeaveTimer = this.time.delayedCall(
        CUSTOMER_ABANDONMENT_HOLD_MS,
        () => this.beginCustomerDeparture(),
      );
    };

    if (this.state.isTransitioning) {
      const targetScrollX = getCameraScrollXForView('counter');
      const camera = this.cameras.main;
      this.tweens.killTweensOf(camera);
      this.tweens.add({
        targets: camera,
        scrollX: targetScrollX,
        duration: VIEW_TRANSITION_DURATION_MS,
        ease: 'Cubic.easeInOut',
        onComplete: () => {
          this.state = transitionRestaurantState(this.state, {
            type: 'COMPLETE_TRANSITION',
          });
          this.syncViewsAndDom();
          scheduleDeparture();
        },
      });
      return;
    }

    scheduleDeparture();
  }

  private beginCustomerDeparture(): void {
    if (!canBeginCustomerLeave(this.state)) {
      return;
    }

    this.state = transitionRestaurantState(this.state, {
      type: 'BEGIN_CUSTOMER_LEAVE',
    });
    // Clear the prep station bench for the upcoming order
    this.prepView?.resetPlate();
    this.syncViewsAndDom();

    const turnaroundDelay = Math.round(
      NEXT_CUSTOMER_DOORWAY_DELAY_MS *
        getActiveShopModifiers(this.state).doorwayTurnaroundMultiplier,
    );
    this.counterView?.playCustomerLeave(() => {
      // Wait a cozy doorway beat AFTER the previous customer has completely exited
      this.nextCustomerTimer = this.time.delayedCall(
        turnaroundDelay,
        () => this.spawnNextCustomerOrCloseDay(),
      );
    });
  }

  private spawnNextCustomerOrCloseDay(): void {
    if (!canSpawnNextCustomer(this.state)) {
      return;
    }

    this.state = transitionRestaurantState(this.state, {
      type: 'SPAWN_NEXT_CUSTOMER',
    });
    this.syncViewsAndDom();

    if (this.state.dayPhase === 'closing') {
      this.beginDayClosingTransition();
      return;
    }

    uiSound.playDoorChime();
    this.counterView?.playNextCustomerEntrance(this.state.activeOrder.customerId);
  }

  private beginDayClosingTransition(): void {
    this.clearLifecycleTimers();
    this.closingBeatTimer = this.time.delayedCall(DAY_CLOSE_BEAT_MS, () => {
      this.finalizeDayAndShowReceipt();
    });
  }

  private finalizeDayAndShowReceipt(): void {
    if (!canFinalizeDayEnd(this.state)) {
      return;
    }

    this.state = transitionRestaurantState(this.state, {
      type: 'FINALIZE_DAY_END',
    });

    // Persist settled progress immediately (pendingNextDay: true prevents double-settling on refresh)
    this.persistCurrentProgress(true);
    this.syncViewsAndDom();

    const summary =
      this.state.lastCompletedDayReceipt ??
      getDayReceiptSummary(this.state.dailyStats, this.state.money);
    const modifiers = getActiveShopModifiers(this.state);
    uiSound.playReceiptPrint();
    this.dayEndReceiptOverlay?.show(
      summary,
      () => {
        this.openAfterHoursShop('results');
      },
      modifiers.extraShiftMinutes,
    );
  }

  private openAfterHoursShop(initialTab: ShopTabId = 'results'): void {
    this.dayEndReceiptOverlay?.hide();
    this.state = transitionRestaurantState(this.state, {
      type: 'OPEN_AFTER_HOURS_SHOP',
      tab: initialTab,
    });
    this.syncViewsAndDom();
    uiSound.playTap();
    this.afterHoursShopOverlay?.show(this.state);
  }

  private handleShopSelectTab(tab: ShopTabId): void {
    this.state = transitionRestaurantState(this.state, {
      type: 'SET_SHOP_TAB',
      tab,
    });
    this.afterHoursShopOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private handleShopPurchaseUpgrade(upgradeId: UpgradeId): void {
    const prevMoney = this.state.money;
    this.state = transitionRestaurantState(this.state, {
      type: 'PURCHASE_UPGRADE',
      upgradeId,
    });
    if (this.state.money < prevMoney) {
      uiSound.playServeComplete(true);
      this.persistCurrentProgress(true);
    }
    this.afterHoursShopOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private handleShopPurchaseIngredient(ingredientId: ShopIngredientId): void {
    const prevMoney = this.state.money;
    this.state = transitionRestaurantState(this.state, {
      type: 'PURCHASE_INGREDIENT',
      ingredientId,
    });
    if (this.state.money < prevMoney) {
      uiSound.playServeComplete(true);
      this.persistCurrentProgress(true);
    }
    this.afterHoursShopOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private handleShopPurchaseDecoration(decorationId: DecorationId): void {
    const prevMoney = this.state.money;
    this.state = transitionRestaurantState(this.state, {
      type: 'PURCHASE_DECORATION',
      decorationId,
    });
    if (this.state.money < prevMoney) {
      uiSound.playServeComplete(true);
      this.persistCurrentProgress(true);
    }
    this.afterHoursShopOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private handleShopEquipDecoration(decorationId: DecorationId): void {
    this.state = transitionRestaurantState(this.state, {
      type: 'EQUIP_DECORATION',
      decorationId,
    });
    this.persistCurrentProgress(true);
    this.afterHoursShopOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private handleShopRepairEquipment(equipmentId: EquipmentId): void {
    const prevMoney = this.state.money;
    this.state = transitionRestaurantState(this.state, {
      type: 'REPAIR_EQUIPMENT',
      equipmentId,
    });
    if (this.state.money < prevMoney) {
      uiSound.playServeComplete(true);
      this.persistCurrentProgress(true);
    }
    this.afterHoursShopOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private handleStartNextDay(): void {
    if (!canStartNextDay(this.state)) {
      return;
    }
    uiSound.playTap();
    this.dayEndReceiptOverlay?.hide();
    this.afterHoursShopOverlay?.hide();
    this.state = transitionRestaurantState(this.state, {
      type: 'START_NEXT_DAY',
    });
    this.persistCurrentProgress(false);
    this.beginDayOpeningSequence();
  }

  private openAfterHoursDirectlyForVerification(
    bonusFunds: number,
    testRepair: boolean,
  ): void {
    this.cameras.main.resetFX();
    const baseMoney = roundCurrency(this.state.money + bonusFunds);
    const seedStats = {
      ...this.state.dailyStats,
      openingBalance: roundCurrency(baseMoney - 25.85),
      customersServed: 4,
      completedOrders: 4,
      perfectOrders: 3,
      goodOrders: 1,
      salesTotal: 32.0,
      tipsTotal: 8.25,
      ingredientCosts: 14.4,
      satisfactionSum: 382,
    };
    const seedEquipment = testRepair
      ? {
          ...this.state.shopProgress.equipment,
          ingredient_cooler: {
            ...this.state.shopProgress.equipment.ingredient_cooler,
            condition: 38,
          },
        }
      : this.state.shopProgress.equipment;

    this.state = {
      ...this.state,
      dayPhase: 'closing',
      money: baseMoney,
      dailyStats: seedStats,
      shopProgress: {
        ...this.state.shopProgress,
        equipment: seedEquipment,
      },
    };
    this.state = transitionRestaurantState(this.state, {
      type: 'FINALIZE_DAY_END',
    });
    if (testRepair) {
      this.state = {
        ...this.state,
        shopProgress: {
          ...this.state.shopProgress,
          equipment: {
            ...this.state.shopProgress.equipment,
            ingredient_cooler: {
              ...this.state.shopProgress.equipment.ingredient_cooler,
              condition: 36,
            },
          },
        },
      };
    }
    this.persistCurrentProgress(true);
    this.openAfterHoursShop('results');
  }

  private togglePause(): void {
    if (this.state.dayPhase !== 'open') {
      return;
    }
    this.pausedByVisibility = false;
    this.setPausedState(!this.state.isPaused, true);
  }

  private setPausedState(paused: boolean, showOverlay: boolean): void {
    const nextState = transitionRestaurantState(this.state, {
      type: 'SET_PAUSED',
      paused,
    });
    if (nextState === this.state) {
      return;
    }
    this.state = nextState;
    this.pauseVeil?.setVisible(paused && showOverlay);
    this.syncViewsAndDom();
  }

  private createPauseVeil(): Phaser.GameObjects.Container {
    const backdrop = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x2c1718, 0.36)
      .setScrollFactor(0);

    const card = this.add.graphics().setScrollFactor(0);
    const w = 320;
    const h = 112;
    const x = GAME_WIDTH / 2 - w / 2;
    const y = GAME_HEIGHT / 2 - h / 2;
    card.fillStyle(COLORS.PLUM_INK, 0.28);
    card.fillRoundedRect(x, y + 5, w, h, 18);
    card.fillStyle(0xfff9ee, 0.98);
    card.fillRoundedRect(x, y, w, h, 18);
    card.lineStyle(3.2, COLORS.PLUM_INK, 1);
    card.strokeRoundedRect(x, y, w, h, 18);

    const title = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 14, 'Paused', {
        fontFamily: FONTS.TITLE,
        fontSize: '28px',
        fontStyle: 'bold',
        color: COLORS.PLUM_INK_HEX,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5)
      .setScrollFactor(0);

    const hint = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 22, 'Press P to resume service', {
        fontFamily: FONTS.UI,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#7A4C47',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5)
      .setScrollFactor(0);

    return this.add
      .container(0, 0, [backdrop, card, title, hint])
      .setScrollFactor(0)
      .setDepth(140)
      .setVisible(false);
  }

  private bindTabVisibilityPause(): void {
    if (typeof document === 'undefined') {
      return;
    }

    const onVisibilityChange = (): void => {
      if (this.state.dayPhase !== 'open') {
        return;
      }
      if (document.hidden) {
        if (!this.state.isPaused) {
          this.pausedByVisibility = true;
          this.setPausedState(true, false);
        }
      } else if (this.pausedByVisibility) {
        this.pausedByVisibility = false;
        this.setPausedState(false, false);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    });
  }

  private persistCurrentProgress(pendingNextDay: boolean): void {
    saveGameProgress({
      dayNumber: this.state.dayNumber,
      money: this.state.money,
      customerHappiness: this.state.customerHappiness,
      totalOrdersCompleted: this.state.totalOrdersCompleted,
      customerRecords: this.state.customerRecords,
      unlocks: this.state.unlocks,
      settings: { soundEnabled: this.state.soundEnabled },
      pendingNextDay,
      shopProgress: this.state.shopProgress,
    });
  }

  private dispatchAndAnimate(action: RestaurantAction): void {
    const nextState = transitionRestaurantState(this.state, action);
    if (nextState === this.state) {
      return;
    }
    this.applyTransition(nextState, action.type);
  }

  private applyTransition(
    nextState: RestaurantState,
    actionType: RestaurantAction['type'],
  ): void {
    this.state = nextState;
    this.syncViewsAndDom();

    if (!this.state.isTransitioning) {
      return;
    }

    const targetScrollX = getCameraScrollXForView(this.state.targetView);
    const camera = this.cameras.main;

    // Brief beat on ACCEPT_ORDER so the player sees the customer's delighted smile before sliding to prep
    const slideDelayMs = actionType === 'ACCEPT_ORDER' ? 420 : 0;

    this.tweens.killTweensOf(camera);
    this.tweens.add({
      targets: camera,
      scrollX: targetScrollX,
      delay: slideDelayMs,
      duration: VIEW_TRANSITION_DURATION_MS,
      ease: 'Cubic.easeInOut',
      onComplete: () => {
        this.state = transitionRestaurantState(this.state, {
          type: 'COMPLETE_TRANSITION',
        });
        this.syncViewsAndDom();
      },
    });
  }

  private syncViewsAndDom(): void {
    this.counterView?.syncWithState(this.state);
    this.prepView?.syncWithState(this.state);

    const summary =
      this.state.lastCompletedDayReceipt ??
      getDayReceiptSummary(this.state.dailyStats, this.state.money);
    const upgradesInstalled = Object.values(
      this.state.shopProgress.upgradeLevels,
    ).reduce((sum, lvl) => sum + lvl, 0);
    const repairsNeeded = getEquipmentNeedingRepair(
      this.state.shopProgress.equipment,
    ).length;

    syncDomGameState({
      state: 'playing',
      scene: 'restaurant',
      view: this.state.activeView,
      dayPhase: this.state.dayPhase,
      dayNumber: this.state.dayNumber,
      timeLabel: this.state.timeLabel,
      closingReached: this.state.isClosingTimeReached,
      paused: this.state.isPaused,
      orderState: this.state.orderStatus,
      transitioning: this.state.isTransitioning,
      evaluationTier: this.state.evaluation?.tier ?? '',
      customerId: this.state.activeOrder.id,
      customerKey: this.state.activeOrder.customerId,
      customerName: this.state.activeOrder.customerName,
      money: this.state.money,
      happiness: this.state.customerHappiness,
      patiencePercent: this.state.customerPatience.displayPercent,
      patienceTier: this.state.customerPatience.tier,
      patienceAbandoned: this.state.customerPatience.abandoned,
      customersServedToday: summary.customersServed,
      netProfitToday: summary.netProfit,
      shopOpen: this.state.isShopOpen,
      shopTab: this.state.activeShopTab,
      shopFeedback: this.state.lastShopFeedback ?? '',
      upgradesInstalled,
      unlockedIngredients: this.state.shopProgress.unlockedIngredients.join(','),
      equippedInterior: this.state.shopProgress.equippedDecorations.interior,
      equippedCounter: this.state.shopProgress.equippedDecorations.counter,
      repairsNeeded,
    });
  }

  private clearLifecycleTimers(): void {
    if (this.reactionLeaveTimer) {
      this.reactionLeaveTimer.remove(false);
      this.reactionLeaveTimer = undefined;
    }
    if (this.nextCustomerTimer) {
      this.nextCustomerTimer.remove(false);
      this.nextCustomerTimer = undefined;
    }
    if (this.closingBeatTimer) {
      this.closingBeatTimer.remove(false);
      this.closingBeatTimer = undefined;
    }
  }

  private bindKeyboardShortcuts(): void {
    const onConfirm = (): void => {
      if (this.state.isPaused) {
        return;
      }
      if (this.dayOpeningOverlay?.isVisible()) {
        this.dayOpeningOverlay.dismiss();
        return;
      }
      if (this.dayEndReceiptOverlay?.isVisible()) {
        this.dayEndReceiptOverlay.triggerStartNextDay();
        return;
      }
      if (this.state.dayPhase === 'open' && this.state.activeView === 'counter') {
        this.handleCounterPrimaryAction();
      }
    };

    const onEscape = (): void => {
      if (this.state.isPaused) {
        this.togglePause();
        return;
      }
      if (this.state.dayPhase === 'open' && this.state.activeView === 'prep') {
        this.handleReturnToCounter();
      }
    };

    const onPause = (): void => {
      this.togglePause();
    };

    this.input.keyboard?.on('keydown-ENTER', onConfirm);
    this.input.keyboard?.on('keydown-SPACE', onConfirm);
    this.input.keyboard?.on('keydown-ESC', onEscape);
    this.input.keyboard?.on('keydown-P', onPause);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown-ENTER', onConfirm);
      this.input.keyboard?.off('keydown-SPACE', onConfirm);
      this.input.keyboard?.off('keydown-ESC', onEscape);
      this.input.keyboard?.off('keydown-P', onPause);
    });
  }
}
