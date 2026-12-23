import Phaser from 'phaser';
import {
  SCENE_FADE_DURATION_MS,
  SCENE_KEYS,
  VIEW_TRANSITION_DURATION_MS,
} from '../constants';
import { getDayReceiptSummary } from '../day/dailyStats';
import { getSeasonForDay } from '../day/seasonCalendar';
import { getCharacterPortraitAssetManager } from '../customers/art/CharacterPortraitAssetManager';
import { getCustomerOrNull } from '../customers/customerRoster';
import { predictNextCustomerForState } from '../customers/nextCustomerPredictor';
import {
  roundCurrency,
  type IngredientExpenseType,
  type IngredientUsageContext,
} from '../day/economy';
import { GARDEN_UNLOCK_DAY } from '../garden/gardenCatalog';
import {
  getReadyHarvestCount,
  getTotalGardenCredits,
  syncGardenUnlockForDay,
} from '../garden/gardenManager';
import type { GardenCropId } from '../garden/gardenTypes';
import { PATIENCE_CONFIG } from '../patience/patienceConfig';
import { getEquipmentNeedingRepair } from '../shop/equipmentManager';
import { HELPER_CATALOG } from '../shop/helperCatalog';
import { createInitialKitchenEquipmentLevels } from '../shop/kitchenEquipmentCatalog';
import type {
  DecorationId,
  EquipmentId,
  HelperId,
  KitchenEquipmentId,
  PlayableIngredientId,
  ShopIngredientId,
  ShopTabId,
  UpgradeId,
} from '../shop/shopTypes';
import {
  canAcceptOrder,
  canBeginCustomerLeave,
  canBringPlateToCounter,
  canClarifyOrder,
  canCloseRestaurantEarly,
  canFinalizeDayEnd,
  canHandoffPlate,
  canOpenPrep,
  canReturnToCounter,
  canSpawnNextCustomer,
  canStartNextDay,
  createActiveShiftSnapshot,
  createInitialRestaurantState,
  getActiveEnabledHelpers,
  getActiveKitchenEquipmentLevels,
  getActiveOwnedHelpers,
  getActiveShopModifiers,
  getCameraScrollXForView,
  restoreRestaurantStateFromSnapshot,
  transitionRestaurantState,
} from '../state/restaurantState';
import {
  clearSavedProgress,
  loadSavedProgress,
  saveGameProgress,
} from '../state/saveStorage';
import {
  createDefaultUserSettings,
  loadStandaloneSettings,
  type UserSettings,
} from '../state/userSettings';
import { createEmptyPlateState, type PlateState } from '../prep/prepState';
import type { RestaurantAction, RestaurantState } from '../types';
import { CounterView } from '../views/CounterView';
import { PrepView } from '../views/PrepView';
import { DayOpeningOverlay } from '../ui/DayOpeningOverlay';
import { DayEndReceiptOverlay } from '../ui/DayEndReceiptOverlay';
import { AfterHoursManagementOverlay } from '../ui/AfterHoursManagementOverlay';
import { PauseMenuOverlay } from '../ui/PauseMenuOverlay';
import { SettingsOverlay } from '../ui/SettingsOverlay';
import { MyPadOverlay } from '../ui/MyPadOverlay';
import { RecipeBookOverlay } from '../ui/RecipeBookOverlay';
import { KitchenGardenOverlay } from '../ui/KitchenGardenOverlay';
import { DecorationModeOverlay } from '../ui/DecorationModeOverlay';
import type { MyPadAppId } from '../mypad/mypadTypes';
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
  private pauseMenuOverlay?: PauseMenuOverlay;
  private settingsOverlay?: SettingsOverlay;
  private mypadOverlay?: MyPadOverlay;
  private recipeBookOverlay?: RecipeBookOverlay;
  private kitchenGardenOverlay?: KitchenGardenOverlay;
  private decorationOverlay?: DecorationModeOverlay;
  private userSettings: UserSettings = createDefaultUserSettings();
  private reactionLeaveTimer?: Phaser.Time.TimerEvent;
  private nextCustomerTimer?: Phaser.Time.TimerEvent;
  private closingBeatTimer?: Phaser.Time.TimerEvent;
  private clockSpeedMultiplier = 1;
  private patienceSpeedMultiplier = 1;
  private closingBellPlayed = false;
  private handledAbandonmentOrderId = -1;
  private pausedByVisibility = false;
  private pausedByMyPad = false;
  private pausedByRecipeBook = false;
  private pausedByGarden = false;
  private pausedByDecoration = false;
  private decorationOpenedFromShop = false;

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
    this.pausedByMyPad = false;
    this.pausedByRecipeBook = false;
    this.pausedByGarden = false;
    this.pausedByDecoration = false;
    this.decorationOpenedFromShop = false;

    const saved = loadSavedProgress();
    this.userSettings = {
      ...loadStandaloneSettings(),
      ...saved.settings,
    };
    uiSound.applySettings(this.userSettings);
    uiSound.startAmbientMusic();

    const shopQuery = getShopTestQueryParams();
    const skipSnapshotForTestSeed =
      shopQuery.openShop ||
      shopQuery.testClockMinutes !== null ||
      (shopQuery.openDecor &&
        (shopQuery.bonusFunds > 0 || shopQuery.testDay !== null));
    const restoredState =
      !skipSnapshotForTestSeed && saved.activeShiftSnapshot
        ? restoreRestaurantStateFromSnapshot(saved)
        : null;

    this.state =
      restoredState ??
      createInitialRestaurantState({
        savedData: saved,
        initialDayPhase: 'opening',
      });

    if (
      (shopQuery.testDay !== null ||
        shopQuery.testClockMinutes !== null ||
        shopQuery.bonusFunds > 0 ||
        shopQuery.equipLevel !== null ||
        shopQuery.helpersMode !== null ||
        shopQuery.testDish !== null) &&
      !restoredState
    ) {
      const targetDay =
        shopQuery.testDay !== null
          ? Math.max(this.state.dayNumber, shopQuery.testDay)
          : this.state.dayNumber;
      const baseEquip = createInitialKitchenEquipmentLevels();
      const seededEquipLevels =
        shopQuery.equipLevel !== null
          ? {
              shell_staging_rack: shopQuery.equipLevel,
              filling_station: shopQuery.equipLevel,
              tok_dispenser: shopQuery.equipLevel,
              garnish_board: shopQuery.equipLevel,
              doi_chiller: shopQuery.equipLevel,
            }
          : this.state.shopProgress.kitchenEquipmentLevels ?? baseEquip;

      const allHelperIds: HelperId[] = HELPER_CATALOG.map((h) => h.id);
      let seededOwnedHelpers: readonly HelperId[] =
        this.state.shopProgress.ownedHelpers ?? [];
      let seededEnabledHelpers: readonly HelperId[] =
        this.state.shopProgress.enabledHelpers ?? [];

      if (shopQuery.helpersMode === 'all') {
        seededOwnedHelpers = allHelperIds;
        seededEnabledHelpers = allHelperIds;
      } else if (shopQuery.helpersMode === 'off') {
        seededOwnedHelpers = allHelperIds;
        seededEnabledHelpers = [];
      } else if (shopQuery.equipLevel !== null && shopQuery.equipLevel > 0) {
        seededOwnedHelpers = allHelperIds;
        seededEnabledHelpers = allHelperIds;
      }

      let unlockedIngredients: PlayableIngredientId[] = [
        ...this.state.shopProgress.unlockedIngredients,
      ];
      if (shopQuery.testDish === 'doi_fuchka') {
        const doiExtras: PlayableIngredientId[] = [
          'sweet_yogurt',
          'tamarind_chutney',
          'sev_bhujia',
        ];
        for (const ing of doiExtras) {
          if (!unlockedIngredients.includes(ing)) {
            unlockedIngredients.push(ing);
          }
        }
      } else if (shopQuery.equipLevel !== null && shopQuery.equipLevel >= 3) {
        if (!unlockedIngredients.includes('lime')) {
          unlockedIngredients.push('lime');
        }
      }

      const seededActiveOrder =
        shopQuery.testDish === 'doi_fuchka'
          ? {
              ...this.state.activeOrder,
              recipeName: 'Crunchy Sev Doi Fuchka',
              shortSummary: 'Doi Fuchka · 6 pcs · Chilled Doi · Chutney · Sev',
              dialogue:
                'One full platter of chilled Doi Fuchka, please — creamy sweet yogurt, tangy tamarind chutney, and crisp sev!',
              clarifiedDialogue:
                'Six filled fuchkas topped with standard chilled sweet doi, tamarind chutney, red onion, cilantro, and sev.',
              spec: {
                dish: 'doi_fuchka' as const,
                recipeId: 'crunchy_doi_fuchka' as const,
                pieceCount: 6,
                spiceLevel: 'mild' as const,
                tokLevel: 'regular' as const,
                includeOnion: true,
                includeCilantro: true,
                doiLevel: 'regular' as const,
                chutneyLevel: 'regular' as const,
                includeSev: true,
                includeCucumber: false,
                includeBhajaMasala: false,
                includeBlackSalt: false,
                includeEgg: false,
                includeMustardOil: false,
                includeNagaChili: false,
              },
            }
          : this.state.activeOrder;

      this.state = {
        ...this.state,
        dayNumber: targetDay,
        clockMinutes: shopQuery.testClockMinutes ?? this.state.clockMinutes,
        money: roundCurrency(this.state.money + shopQuery.bonusFunds),
        activeOrder: seededActiveOrder,
        gardenProgress: syncGardenUnlockForDay(
          this.state.gardenProgress,
          targetDay,
        ),
        shopProgress: {
          ...this.state.shopProgress,
          unlockedIngredients,
          ownedHelpers: seededOwnedHelpers,
          enabledHelpers: seededEnabledHelpers,
          kitchenEquipmentLevels: seededEquipLevels,
        },
      };
    }

    // Two adjacent logical 1280x720 panels: Counter (0..1280) and Prep (1280..2560)
    const camera = configureLogicalCamera(this);
    camera.setScroll(getCameraScrollXForView(this.state.activeView), 0);
    camera.fadeIn(
      this.userSettings.reducedMotion ? 80 : SCENE_FADE_DURATION_MS,
      255,
      245,
      232,
    );

    this.counterView = new CounterView(this, this.state, {
      onPrimaryAction: () => this.handleCounterPrimaryAction(),
      onClarifyAction: () => this.handleCounterClarifyAction(),
      onPlateHandedOver: () => this.handlePlateHandedOver(),
      onPauseAction: () => this.togglePause(),
      onMyPadAction: () => this.toggleMyPad(),
      onRecipeBookAction: () => this.toggleRecipeBook(),
      onGardenAction: () => this.toggleGarden(),
      onDecorateAction: () => this.openDecorationMode('counter'),
    });

    this.prepView = new PrepView(this, this.state, {
      onReturnToCounter: () => this.handleReturnToCounter(),
      onServeOrder: (plate) => this.handleBringPlateToCounter(plate),
      onIngredientUsed: (ingredient, usageContext, actionId, quantity) =>
        this.handleIngredientUsed(ingredient, usageContext, actionId, quantity),
      onPauseAction: () => this.togglePause(),
      onMyPadAction: () => this.toggleMyPad(),
      onRecipeBookAction: () => this.toggleRecipeBook(),
      onGardenAction: () => this.toggleGarden(),
    });

    this.counterView.applyUserSettings(this.userSettings);
    this.prepView.applyUserSettings(this.userSettings);

    if (restoredState && saved.activeShiftSnapshot) {
      this.prepView.restorePlateState(saved.activeShiftSnapshot.livePrepPlate);
    }

    this.dayOpeningOverlay = new DayOpeningOverlay(this);
    this.dayEndReceiptOverlay = new DayEndReceiptOverlay(this);
    this.afterHoursShopOverlay = new AfterHoursManagementOverlay(this, {
      onSelectTab: (tab) => this.handleShopSelectTab(tab),
      onPurchaseUpgrade: (id) => this.handleShopPurchaseUpgrade(id),
      onPurchaseHelper: (id) => this.handleShopPurchaseHelper(id),
      onToggleHelper: (id) => this.handleShopToggleHelper(id),
      onPurchaseKitchenEquipment: (id) =>
        this.handleShopPurchaseKitchenEquipment(id),
      onPurchaseIngredient: (id) => this.handleShopPurchaseIngredient(id),
      onPurchaseDecoration: (id) => this.handleShopPurchaseDecoration(id),
      onEquipDecoration: (id) => this.handleShopEquipDecoration(id),
      onRepairEquipment: (id) => this.handleShopRepairEquipment(id),
      onStartNextDay: () => this.handleStartNextDay(),
      onOpenRecipeBook: () => this.openRecipeBook(),
      onOpenGarden: () => this.openGarden(),
      onOpenLiveDecorate: () => this.openDecorationMode('shop'),
    });
    this.decorationOverlay = new DecorationModeOverlay(
      this.counterView.getBackdrop().getAssetLoader(),
      {
        getMoney: () => this.state.money,
        getCustomizationState: () => this.state.restaurantCustomization,
        onRenderLiveLayout: (layout) => {
          this.counterView?.applyCustomizationLayout(
            layout,
            this.state.dayNumber,
            this.state.clockMinutes,
            this.state.dayPhase === 'day_end',
          );
        },
        onSelectionChanged: (target, category) => {
          this.counterView
            ?.getBackdrop()
            .setDecorationSelection(target, category);
        },
        onPurchaseCommitted: (nextMoney, nextCustomization) => {
          this.state = {
            ...this.state,
            money: nextMoney,
            restaurantCustomization: nextCustomization,
          };
          this.persistCurrentProgress(
            this.state.dayPhase === 'day_end',
            this.state.dayPhase === 'open',
          );
          this.afterHoursShopOverlay?.sync(this.state);
          this.syncViewsAndDom();
        },
        onSavedLayoutCommitted: (nextCustomization) => {
          this.state = {
            ...this.state,
            restaurantCustomization: nextCustomization,
          };
          this.persistCurrentProgress(
            this.state.dayPhase === 'day_end',
            this.state.dayPhase === 'open',
          );
          this.syncViewsAndDom();
        },
        onPresetsUpdated: (nextCustomization) => {
          this.state = {
            ...this.state,
            restaurantCustomization: nextCustomization,
          };
          this.persistCurrentProgress(
            this.state.dayPhase === 'day_end',
            this.state.dayPhase === 'open',
          );
          this.syncViewsAndDom();
        },
        onLayoutMetricsChanged: () => {
          const syncScale = (): void => {
            if (!this.sys || !this.sys.isActive()) return;
            this.scale.getParentBounds();
            this.scale.refresh();
            this.counterView?.syncRendererViewport(this.cameras.main.scrollX);
          };
          syncScale();
          requestAnimationFrame(syncScale);
        },
        onExitDecorationMode: () => this.handleExitDecorationMode(),
      },
    );
    this.pauseMenuOverlay = new PauseMenuOverlay(this, {
      onResume: () => this.setPausedState(false, false),
      onOpenSettings: () => this.openSettingsFromPause(),
      onSaveAndReturnHome: () => this.handleSaveAndReturnHome(),
      onCloseRestaurantEarly: () => this.handleCloseRestaurantEarly(),
    });
    this.settingsOverlay = new SettingsOverlay(this, this.userSettings, {
      onBack: () => this.returnToPauseFromSettings(),
      onSettingsChanged: (next) => this.handleSettingsChanged(next),
      onManualSave: () => this.persistCurrentProgress(false, true),
      onImportApplied: () => this.handleSaveImported(),
      onResetProgress: () => this.handleResetProgress(),
    });
    this.mypadOverlay = new MyPadOverlay(this, {
      onClose: () => this.closeMyPad(),
      onClaimDailyGoal: (goalId) => this.handleClaimDailyGoal(goalId),
      onClaimAchievement: (achId) => this.handleClaimAchievement(achId),
      onMarkAppSeen: (app) => this.handleMarkMyPadAppSeen(app),
      onOpenRecipeBook: () => this.openRecipeBookFromMyPad(),
    });
    this.recipeBookOverlay = new RecipeBookOverlay(this, {
      onClose: () => this.closeRecipeBook(),
    });
    this.kitchenGardenOverlay = new KitchenGardenOverlay(this, {
      onClose: () => this.closeGarden(),
      onDismissIntro: () => this.handleDismissGardenIntro(),
      onBuySeedPack: (cropId) => this.handleBuyGardenSeedPack(cropId),
      onPlantCrop: (bedIndex, cropId) => this.handlePlantGardenCrop(bedIndex, cropId),
      onHarvestBed: (bedIndex) => this.handleHarvestGardenBed(bedIndex),
      onExpandBed: () => this.handleExpandGardenBed(),
    });
    this.kitchenGardenOverlay.setReducedMotion(this.userSettings.reducedMotion);

    this.syncViewsAndDom();
    this.bindKeyboardShortcuts();
    this.bindTabVisibilityPause();

    if (shopQuery.openShop) {
      this.openAfterHoursDirectlyForVerification(
        shopQuery.bonusFunds,
        shopQuery.testRepair,
      );
    } else if (shopQuery.openDecor) {
      if (this.state.dayPhase === 'opening') {
        this.state = transitionRestaurantState(this.state, {
          type: 'FINISH_DAY_OPENING',
        });
      }
      this.syncViewsAndDom();
      this.openDecorationMode('counter');
    } else if (restoredState) {
      // Directly resume the unfinished shift without re-running Day Opening
      this.closingBellPlayed = restoredState.isClosingTimeReached;
      this.syncViewsAndDom();
      if (shopQuery.openGarden && this.state.gardenProgress.unlocked) {
        this.openGarden();
      }
    } else if (shopQuery.openGarden && this.state.gardenProgress.unlocked) {
      this.state = transitionRestaurantState(this.state, {
        type: 'FINISH_DAY_OPENING',
      });
      this.syncViewsAndDom();
      this.openGarden();
    } else {
      this.beginDayOpeningSequence();
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.time.paused = false;
      this.clearLifecycleTimers();
      getCharacterPortraitAssetManager(this).cancelNextCustomerPreload();
      this.counterView?.releaseActivePortraitPin();
      this.counterView?.destroy();
      this.dayOpeningOverlay?.destroy();
      this.dayEndReceiptOverlay?.destroy();
      this.afterHoursShopOverlay?.destroy();
      this.decorationOverlay?.destroy();
      this.pauseMenuOverlay?.destroy();
      this.settingsOverlay?.destroy();
      this.mypadOverlay?.destroy();
      this.recipeBookOverlay?.destroy();
      this.kitchenGardenOverlay?.destroy();
    });
  }

  public override update(_time: number, delta: number): void {
    this.counterView?.syncRendererViewport(this.cameras.main.scrollX);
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
    this.counterView?.prepareForDayOpening(
      this.state.activeOrder.customerId,
      getSeasonForDay(this.state.dayNumber),
    );
    this.prepView?.resetPlate();
    this.syncViewsAndDom();

    const modifiers = getActiveShopModifiers(this.state);
    const readyCount = getReadyHarvestCount(this.state.gardenProgress);
    let gardenNotice: string | undefined;
    if (
      this.state.dayNumber === GARDEN_UNLOCK_DAY &&
      this.state.gardenProgress.unlocked &&
      !this.state.gardenProgress.introSeen
    ) {
      gardenNotice = '🌿 New! Your optional Courtyard Kitchen Garden is now open!';
    } else if (readyCount > 0) {
      gardenNotice =
        readyCount === 1
          ? '🌿 1 Kitchen Garden crop is ready to harvest!'
          : `🌿 ${readyCount} Kitchen Garden crops are ready to harvest!`;
    }
    uiSound.playShopOpen();
    this.dayOpeningOverlay?.show({
      dayNumber: this.state.dayNumber,
      openingBalance: this.state.dailyStats.openingBalance,
      extraShiftMinutes: modifiers.extraShiftMinutes,
      gardenNotice,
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
    this.counterView?.playNextCustomerEntrance(
      this.state.activeOrder.customerId,
      getSeasonForDay(this.state.dayNumber),
    );
  }

  private handleIngredientUsed(
    ingredient: IngredientExpenseType,
    usageContext?: IngredientUsageContext,
    actionId?: string,
    quantity?: number,
  ): void {
    const nextState = transitionRestaurantState(this.state, {
      type: 'RECORD_INGREDIENT_COST',
      ingredient,
      usageContext,
      actionId,
      quantity,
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

    uiSound.playCustomerAcknowledge('curious');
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
      this.counterView?.playOrderAcceptedFeedback();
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
    const hasTip = (this.state.evaluation?.tipAmount ?? 0) > 0;
    if (tier === 'perfect') {
      uiSound.playServeComplete(true, hasTip);
    } else if (tier === 'good') {
      uiSound.playServeComplete(false, hasTip);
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
    this.counterView?.playNextCustomerEntrance(
      this.state.activeOrder.customerId,
      getSeasonForDay(this.state.dayNumber),
    );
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

  private handleShopPurchaseHelper(helperId: HelperId): void {
    const prevMoney = this.state.money;
    this.state = transitionRestaurantState(this.state, {
      type: 'PURCHASE_HELPER',
      helperId,
    });
    if (this.state.money < prevMoney) {
      uiSound.playEquipmentPurchase();
      this.persistCurrentProgress(true);
    } else {
      uiSound.playInvalidAction();
    }
    this.afterHoursShopOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private handleShopToggleHelper(helperId: HelperId): void {
    this.state = transitionRestaurantState(this.state, {
      type: 'TOGGLE_HELPER',
      helperId,
    });
    uiSound.playTap();
    this.persistCurrentProgress(true);
    this.afterHoursShopOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private handleShopPurchaseKitchenEquipment(
    equipmentId: KitchenEquipmentId,
  ): void {
    const prevMoney = this.state.money;
    this.state = transitionRestaurantState(this.state, {
      type: 'PURCHASE_KITCHEN_EQUIPMENT',
      equipmentId,
    });
    if (this.state.money < prevMoney) {
      uiSound.playEquipmentPurchase();
      this.persistCurrentProgress(true);
    } else {
      uiSound.playInvalidAction();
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
    this.recipeBookOverlay?.sync(this.state);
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
    this.recipeBookOverlay?.hide();
    this.kitchenGardenOverlay?.hide();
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

  private toggleMyPad(): void {
    if (this.state.dayPhase !== 'open') {
      return;
    }
    if (this.pauseMenuOverlay?.isVisible() || this.settingsOverlay?.isVisible()) {
      return;
    }
    if (this.mypadOverlay?.isVisible()) {
      this.closeMyPad();
    } else if (this.recipeBookOverlay?.isVisible()) {
      const inheritPause = this.pausedByRecipeBook;
      this.pausedByRecipeBook = false;
      this.recipeBookOverlay.hide();
      this.pausedByMyPad = inheritPause;
      uiSound.playTap();
      this.mypadOverlay?.show(this.state, 'home');
      this.syncViewsAndDom();
    } else {
      this.openMyPad();
    }
  }

  private openMyPad(): void {
    if (this.state.dayPhase !== 'open') {
      return;
    }
    // Reuse Task 008's centralized pause mechanism; track whether MyPad initiated the pause
    if (!this.state.isPaused) {
      this.pausedByMyPad = true;
      this.setPausedState(true, false);
    } else {
      this.pausedByMyPad = false;
    }
    uiSound.playTap();
    // Predictively preload seasonal portraits for recently met canonical FACE residents
    const season = getSeasonForDay(this.state.dayNumber);
    const metIllustrated = Object.keys(this.state.customerRecords)
      .map((id) => getCustomerOrNull(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
    if (metIllustrated.length > 0) {
      getCharacterPortraitAssetManager(this).preloadUpcomingCustomers(
        metIllustrated,
        season,
        6,
      );
    }
    this.mypadOverlay?.show(this.state, 'home');
    this.syncViewsAndDom();
  }

  private closeMyPad(): void {
    if (!this.mypadOverlay?.isVisible()) {
      return;
    }
    this.mypadOverlay.hide();
    // Only resume if MyPad itself paused the shift; never undo Pause Menu or tab-hide pause!
    if (this.pausedByMyPad) {
      this.pausedByMyPad = false;
      this.setPausedState(false, false);
    } else {
      this.syncViewsAndDom();
    }
  }

  private toggleRecipeBook(): void {
    if (this.pauseMenuOverlay?.isVisible() || this.settingsOverlay?.isVisible()) {
      return;
    }
    if (this.recipeBookOverlay?.isVisible()) {
      this.closeRecipeBook();
    } else {
      this.openRecipeBook();
    }
  }

  private openRecipeBook(): void {
    const canOpenInAfterHours =
      this.state.dayPhase === 'day_end' && this.state.isShopOpen;
    if (this.state.dayPhase !== 'open' && !canOpenInAfterHours) {
      return;
    }
    if (this.mypadOverlay?.isVisible()) {
      this.openRecipeBookFromMyPad();
      return;
    }
    if (this.state.dayPhase === 'open') {
      if (!this.state.isPaused) {
        this.pausedByRecipeBook = true;
        this.setPausedState(true, false);
      } else {
        this.pausedByRecipeBook = false;
      }
    } else {
      this.pausedByRecipeBook = false;
    }
    uiSound.playTap();
    const preferredDish =
      this.state.dayPhase === 'open'
        ? (this.state.activeOrder.spec.dish ?? 'classic_fuchka')
        : undefined;
    this.recipeBookOverlay?.show(this.state, preferredDish);
    this.syncViewsAndDom();
  }

  private openRecipeBookFromMyPad(): void {
    const inheritPause = this.pausedByMyPad;
    this.pausedByMyPad = false;
    this.mypadOverlay?.hide();
    this.pausedByRecipeBook = inheritPause;
    const preferredDish =
      this.state.dayPhase === 'open'
        ? (this.state.activeOrder.spec.dish ?? 'classic_fuchka')
        : undefined;
    this.recipeBookOverlay?.show(this.state, preferredDish);
    this.syncViewsAndDom();
  }

  private closeRecipeBook(): void {
    if (!this.recipeBookOverlay?.isVisible()) {
      return;
    }
    this.recipeBookOverlay.hide();
    if (this.pausedByRecipeBook) {
      this.pausedByRecipeBook = false;
      this.setPausedState(false, false);
    } else {
      this.syncViewsAndDom();
    }
  }

  private toggleGarden(): void {
    if (!this.state.gardenProgress.unlocked) {
      return;
    }
    if (this.pauseMenuOverlay?.isVisible() || this.settingsOverlay?.isVisible()) {
      return;
    }
    if (this.kitchenGardenOverlay?.isVisible()) {
      this.closeGarden();
    } else {
      this.openGarden();
    }
  }

  private openGarden(): void {
    if (!this.state.gardenProgress.unlocked) {
      return;
    }
    const canOpenInAfterHours =
      this.state.dayPhase === 'day_end' && this.state.isShopOpen;
    if (this.state.dayPhase !== 'open' && !canOpenInAfterHours) {
      return;
    }
    // Cleanly hand off pause ownership if switching from MyPad or Recipe Book
    let inheritedPause = false;
    if (this.mypadOverlay?.isVisible()) {
      inheritedPause = this.pausedByMyPad;
      this.pausedByMyPad = false;
      this.mypadOverlay.hide();
    }
    if (this.recipeBookOverlay?.isVisible()) {
      inheritedPause = inheritedPause || this.pausedByRecipeBook;
      this.pausedByRecipeBook = false;
      this.recipeBookOverlay.hide();
    }

    if (this.state.dayPhase === 'open') {
      if (inheritedPause) {
        this.pausedByGarden = true;
      } else if (!this.state.isPaused) {
        this.pausedByGarden = true;
        this.setPausedState(true, false);
      } else {
        this.pausedByGarden = false;
      }
    } else {
      this.pausedByGarden = false;
    }

    uiSound.playTap();
    this.kitchenGardenOverlay?.show(this.state);
    this.syncViewsAndDom();
  }

  private closeGarden(): void {
    if (!this.kitchenGardenOverlay?.isVisible()) {
      return;
    }
    this.kitchenGardenOverlay.hide();
    if (this.pausedByGarden) {
      this.pausedByGarden = false;
      this.setPausedState(false, false);
    } else {
      this.syncViewsAndDom();
    }
  }

  private openDecorationMode(source: 'counter' | 'shop'): void {
    if (this.decorationOverlay?.isVisible()) {
      return;
    }
    const canOpenInAfterHours =
      this.state.dayPhase === 'day_end' && this.state.isShopOpen;
    if (source === 'counter' && this.state.dayPhase !== 'open') {
      return;
    }
    if (source === 'shop' && !canOpenInAfterHours) {
      return;
    }
    if (
      this.pauseMenuOverlay?.isVisible() ||
      this.settingsOverlay?.isVisible() ||
      this.state.isTransitioning
    ) {
      return;
    }

    // Dismiss secondary modals cleanly and inherit pause ownership if active
    let inheritedPause = false;
    if (this.mypadOverlay?.isVisible()) {
      inheritedPause = this.pausedByMyPad;
      this.pausedByMyPad = false;
      this.mypadOverlay.hide();
    }
    if (this.recipeBookOverlay?.isVisible()) {
      inheritedPause = inheritedPause || this.pausedByRecipeBook;
      this.pausedByRecipeBook = false;
      this.recipeBookOverlay.hide();
    }
    if (this.kitchenGardenOverlay?.isVisible()) {
      inheritedPause = inheritedPause || this.pausedByGarden;
      this.pausedByGarden = false;
      this.kitchenGardenOverlay.hide();
    }

    this.decorationOpenedFromShop = source === 'shop';
    if (this.decorationOpenedFromShop) {
      this.afterHoursShopOverlay?.hide();
    }

    // Always center camera cleanly on the dining room / counter panel
    this.tweens.killTweensOf(this.cameras.main);
    this.cameras.main.setScroll(getCameraScrollXForView('counter'), 0);

    if (this.state.dayPhase === 'open') {
      if (inheritedPause) {
        this.pausedByDecoration = true;
      } else if (!this.state.isPaused) {
        this.pausedByDecoration = true;
        this.setPausedState(true, false);
      } else {
        this.pausedByDecoration = false;
      }
    } else {
      this.pausedByDecoration = false;
    }

    uiSound.playTap();
    this.counterView?.setDecorationMode(true, (target) => {
      this.decorationOverlay?.handleSceneTargetSelected(target);
    });
    this.decorationOverlay?.open();
    this.syncViewsAndDom();
  }

  private handleExitDecorationMode(): void {
    this.counterView?.setDecorationMode(false);
    this.counterView?.applyCustomizationLayout(
      this.state.restaurantCustomization.savedLayout,
      this.state.dayNumber,
      this.state.clockMinutes,
      this.state.dayPhase === 'day_end',
    );

    const reopenShop = this.decorationOpenedFromShop;
    this.decorationOpenedFromShop = false;

    if (reopenShop && this.state.dayPhase === 'day_end' && this.state.isShopOpen) {
      this.afterHoursShopOverlay?.show(this.state);
      this.syncViewsAndDom();
      return;
    }

    // Restore camera to active gameplay view
    this.cameras.main.setScroll(
      getCameraScrollXForView(this.state.activeView),
      0,
    );

    if (this.pausedByDecoration) {
      this.pausedByDecoration = false;
      this.setPausedState(false, false);
    } else {
      this.syncViewsAndDom();
    }
  }

  private handleDismissGardenIntro(): void {
    const next = transitionRestaurantState(this.state, {
      type: 'MARK_GARDEN_INTRO_SEEN',
    });
    if (next === this.state) return;
    this.state = next;
    this.persistCurrentProgress(
      this.state.dayPhase === 'day_end',
      this.state.dayPhase === 'open',
    );
    this.kitchenGardenOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private handleBuyGardenSeedPack(cropId: GardenCropId): void {
    const next = transitionRestaurantState(this.state, {
      type: 'BUY_GARDEN_SEED_PACK',
      cropId,
    });
    if (next === this.state) return;
    this.state = next;
    this.persistCurrentProgress(
      this.state.dayPhase === 'day_end',
      this.state.dayPhase === 'open',
    );
    this.kitchenGardenOverlay?.sync(this.state);
    this.afterHoursShopOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private handlePlantGardenCrop(bedIndex: number, cropId: GardenCropId): void {
    const next = transitionRestaurantState(this.state, {
      type: 'PLANT_GARDEN_CROP',
      bedIndex,
      cropId,
    });
    if (next === this.state) return;
    this.state = next;
    this.persistCurrentProgress(
      this.state.dayPhase === 'day_end',
      this.state.dayPhase === 'open',
    );
    this.kitchenGardenOverlay?.sync(this.state);
    this.afterHoursShopOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private handleHarvestGardenBed(bedIndex: number): void {
    const next = transitionRestaurantState(this.state, {
      type: 'HARVEST_GARDEN_BED',
      bedIndex,
    });
    if (next === this.state) return;
    this.state = next;
    this.persistCurrentProgress(
      this.state.dayPhase === 'day_end',
      this.state.dayPhase === 'open',
    );
    this.kitchenGardenOverlay?.sync(this.state);
    this.afterHoursShopOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private handleExpandGardenBed(): void {
    const next = transitionRestaurantState(this.state, {
      type: 'EXPAND_GARDEN_BED',
    });
    if (next === this.state) return;
    this.state = next;
    this.persistCurrentProgress(
      this.state.dayPhase === 'day_end',
      this.state.dayPhase === 'open',
    );
    this.kitchenGardenOverlay?.sync(this.state);
    this.afterHoursShopOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private handleClaimDailyGoal(goalId: string): void {
    const next = transitionRestaurantState(this.state, {
      type: 'CLAIM_DAILY_GOAL',
      goalId,
    });
    if (next === this.state) {
      return;
    }
    this.state = next;
    this.persistCurrentProgress(false, this.state.dayPhase === 'open');
    this.mypadOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private handleClaimAchievement(achievementId: string): void {
    const next = transitionRestaurantState(this.state, {
      type: 'CLAIM_ACHIEVEMENT',
      achievementId,
    });
    if (next === this.state) {
      return;
    }
    this.state = next;
    this.persistCurrentProgress(false, this.state.dayPhase === 'open');
    this.mypadOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private handleMarkMyPadAppSeen(app: MyPadAppId): void {
    const next = transitionRestaurantState(this.state, {
      type: 'MARK_MYPAD_APP_SEEN',
      app,
    });
    if (next === this.state) {
      return;
    }
    this.state = next;
    this.persistCurrentProgress(false, this.state.dayPhase === 'open');
    this.mypadOverlay?.sync(this.state);
    this.syncViewsAndDom();
  }

  private togglePause(): void {
    if (this.decorationOverlay?.isVisible()) {
      this.decorationOverlay.requestExit();
      return;
    }
    if (this.state.dayPhase !== 'open') {
      return;
    }
    if (this.kitchenGardenOverlay?.isVisible()) {
      this.closeGarden();
      return;
    }
    if (this.recipeBookOverlay?.isVisible()) {
      this.closeRecipeBook();
      return;
    }
    if (this.mypadOverlay?.isVisible()) {
      this.mypadOverlay.handleBackOrClose();
      return;
    }
    if (this.settingsOverlay?.isVisible()) {
      this.settingsOverlay.hide();
      this.returnToPauseFromSettings();
      return;
    }
    if (this.pauseMenuOverlay?.isShowingConfirm()) {
      this.pauseMenuOverlay.hideEarlyCloseConfirm();
      return;
    }
    this.pausedByVisibility = false;
    this.setPausedState(!this.state.isPaused, true);
  }

  private setPausedState(
    paused: boolean,
    showOverlay: boolean,
    autoPaused = false,
  ): void {
    const nextState = transitionRestaurantState(this.state, {
      type: 'SET_PAUSED',
      paused,
    });
    if (nextState === this.state && this.pauseMenuOverlay?.isVisible() === (paused && showOverlay)) {
      return;
    }
    this.state = nextState;
    this.time.paused = paused;
    if (paused && showOverlay) {
      this.pausedByMyPad = false;
      this.pausedByRecipeBook = false;
      this.pausedByGarden = false;
      this.mypadOverlay?.hide();
      this.recipeBookOverlay?.hide();
      this.kitchenGardenOverlay?.hide();
      this.pauseMenuOverlay?.show(this.state, autoPaused);
    } else {
      this.settingsOverlay?.hide();
      this.pauseMenuOverlay?.hide();
    }
    this.syncViewsAndDom();
  }

  private openSettingsFromPause(): void {
    if (!this.state.isPaused) {
      return;
    }
    this.pauseMenuOverlay?.setMainVisible(false);
    this.settingsOverlay?.show(this.userSettings);
  }

  private returnToPauseFromSettings(): void {
    // Returning from Settings always returns to the Paused menu, never auto-resumes gameplay
    this.pauseMenuOverlay?.setMainVisible(true);
  }

  private handleSettingsChanged(next: UserSettings): void {
    this.userSettings = next;
    uiSound.applySettings(next);
    this.counterView?.applyUserSettings(next);
    this.prepView?.applyUserSettings(next);
    this.kitchenGardenOverlay?.setReducedMotion(next.reducedMotion);
    this.state = {
      ...this.state,
      soundEnabled: next.soundEnabled,
    };
    this.persistCurrentProgress(false, this.state.dayPhase === 'open');
    this.syncViewsAndDom();
  }

  private handleSaveAndReturnHome(): void {
    if (this.state.dayPhase === 'open') {
      this.persistCurrentProgress(false, true);
    } else {
      this.persistCurrentProgress(this.state.dayPhase === 'day_end', false);
    }
    this.time.paused = false;
    this.pauseMenuOverlay?.hide();
    this.settingsOverlay?.hide();
    this.scene.start(SCENE_KEYS.MAIN_MENU);
  }

  private handleCloseRestaurantEarly(): void {
    if (!canCloseRestaurantEarly(this.state)) {
      return;
    }
    this.time.paused = false;
    this.clearLifecycleTimers();
    getCharacterPortraitAssetManager(this).cancelNextCustomerPreload();
    this.counterView?.releaseActivePortraitPin();
    this.pauseMenuOverlay?.hide();
    this.settingsOverlay?.hide();

    this.state = transitionRestaurantState(this.state, {
      type: 'CLOSE_RESTAURANT_EARLY',
    });

    // Clear active shift snapshot and persist settled day-end progress (pendingNextDay: true)
    this.persistCurrentProgress(true, false);
    this.cameras.main.setScroll(getCameraScrollXForView('counter'), 0);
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

  private handleSaveImported(): void {
    this.time.paused = false;
    this.pauseMenuOverlay?.hide();
    this.settingsOverlay?.hide();
    this.scene.restart();
  }

  private handleResetProgress(): void {
    clearSavedProgress();
    this.time.paused = false;
    this.pauseMenuOverlay?.hide();
    this.settingsOverlay?.hide();
    this.scene.start(SCENE_KEYS.MAIN_MENU);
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
        // Automatically pause AND safely persist active shift snapshot when leaving tab
        this.pausedByVisibility = true;
        this.setPausedState(true, true, true);
        this.persistCurrentProgress(false, true);
      } else if (this.pausedByVisibility) {
        // Stay paused when returning to the tab — never auto-resume!
        this.pausedByVisibility = false;
        this.setPausedState(true, true, true);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    });
  }

  private persistCurrentProgress(
    pendingNextDay: boolean,
    includeActiveShift = false,
  ): boolean {
    const livePlate = this.prepView?.getPlateState() ?? createEmptyPlateState();
    const activeShiftSnapshot =
      !pendingNextDay && includeActiveShift
        ? createActiveShiftSnapshot(this.state, livePlate)
        : null;

    return saveGameProgress({
      dayNumber: this.state.dayNumber,
      money: this.state.money,
      customerHappiness: this.state.customerHappiness,
      totalOrdersCompleted: this.state.totalOrdersCompleted,
      customerRecords: this.state.customerRecords,
      unlocks: this.state.unlocks,
      settings: this.userSettings,
      pendingNextDay,
      shopProgress: this.state.shopProgress,
      mypadProgress: this.state.mypadProgress,
      gardenProgress: this.state.gardenProgress,
      neighbourhoodState: this.state.neighbourhoodState,
      restaurantCustomization: this.state.restaurantCustomization,
      activeShiftSnapshot,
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
    const slideDelayMs =
      this.userSettings.reducedMotion
        ? 0
        : actionType === 'ACCEPT_ORDER'
          ? 420
          : 0;
    const slideDurationMs = this.userSettings.reducedMotion
      ? 60
      : VIEW_TRANSITION_DURATION_MS;

    this.tweens.killTweensOf(camera);
    this.tweens.add({
      targets: camera,
      scrollX: targetScrollX,
      delay: slideDelayMs,
      duration: slideDurationMs,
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
    this.syncNextCustomerPortraitPreload();

    const summary =
      this.state.lastCompletedDayReceipt ??
      getDayReceiptSummary(this.state.dailyStats, this.state.money);
    const upgradesInstalled = Object.values(
      this.state.shopProgress.upgradeLevels,
    ).reduce((sum, lvl) => sum + lvl, 0);
    const kitchenEquipmentInstalled = Object.values(
      getActiveKitchenEquipmentLevels(this.state),
    ).reduce((sum, lvl) => sum + lvl, 0);
    const helpersOwned = getActiveOwnedHelpers(this.state).length;
    const helpersEnabled = getActiveEnabledHelpers(this.state).length;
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
      activeDish: this.state.activeOrder.spec.dish ?? 'classic_fuchka',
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
      kitchenEquipmentInstalled,
      helpersOwned,
      helpersEnabled,
      unlockedIngredients: this.state.shopProgress.unlockedIngredients.join(','),
      equippedInterior: this.state.shopProgress.equippedDecorations.interior,
      equippedCounter: this.state.shopProgress.equippedDecorations.counter,
      repairsNeeded,
      gardenUnlocked: this.state.gardenProgress.unlocked,
      gardenOpen: Boolean(this.kitchenGardenOverlay?.isVisible()),
      gardenReadyCount: getReadyHarvestCount(this.state.gardenProgress),
      gardenCreditsTotal: getTotalGardenCredits(this.state.gardenProgress),
      dailyIngredientCosts: summary.ingredientCosts,
      dailyGardenSavings: summary.gardenSavings,
      decorating: Boolean(this.decorationOverlay?.isVisible()),
      savedWall: this.state.restaurantCustomization.savedLayout.surfaces.wall,
      savedFloor: this.state.restaurantCustomization.savedLayout.surfaces.floor,
      savedCounter: this.state.restaurantCustomization.savedLayout.surfaces.counter,
    });
  }

  /**
   * Predictively preloads ONLY the immediate next customer's seasonal `neutral`
   * portrait at low priority while the current customer is being served.
   * Cancels any stale speculative preload on closing time or non-open phases.
   */
  private syncNextCustomerPortraitPreload(): void {
    const manager = getCharacterPortraitAssetManager(this);
    if (this.state.dayPhase === 'closing' || this.state.dayPhase === 'day_end') {
      manager.cancelNextCustomerPreload();
      this.counterView?.releaseActivePortraitPin();
      return;
    }

    const prediction = predictNextCustomerForState(this.state);
    if (!prediction) {
      manager.cancelNextCustomerPreload();
      return;
    }

    void manager.preloadNextCustomer(prediction.faceId, prediction.season);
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
      if (this.decorationOverlay?.isVisible() || this.state.isPaused) {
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
      if (this.decorationOverlay?.isVisible()) {
        return;
      }
      if (this.kitchenGardenOverlay?.isVisible()) {
        this.closeGarden();
        return;
      }
      if (this.recipeBookOverlay?.isVisible()) {
        this.closeRecipeBook();
        return;
      }
      if (this.state.dayPhase === 'open') {
        this.togglePause();
      }
    };

    const onPause = (): void => {
      if (this.decorationOverlay?.isVisible()) return;
      this.togglePause();
    };

    const onMyPadKey = (): void => {
      if (this.decorationOverlay?.isVisible()) return;
      this.toggleMyPad();
    };

    const onRecipeBookKey = (): void => {
      if (this.decorationOverlay?.isVisible()) return;
      this.toggleRecipeBook();
    };

    const onGardenKey = (): void => {
      if (this.decorationOverlay?.isVisible()) return;
      this.toggleGarden();
    };

    this.input.keyboard?.on('keydown-ENTER', onConfirm);
    this.input.keyboard?.on('keydown-SPACE', onConfirm);
    this.input.keyboard?.on('keydown-ESC', onEscape);
    this.input.keyboard?.on('keydown-P', onPause);
    this.input.keyboard?.on('keydown-M', onMyPadKey);
    this.input.keyboard?.on('keydown-R', onRecipeBookKey);
    this.input.keyboard?.on('keydown-G', onGardenKey);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.off('keydown-ENTER', onConfirm);
      this.input.keyboard?.off('keydown-SPACE', onConfirm);
      this.input.keyboard?.off('keydown-ESC', onEscape);
      this.input.keyboard?.off('keydown-P', onPause);
      this.input.keyboard?.off('keydown-M', onMyPadKey);
      this.input.keyboard?.off('keydown-R', onRecipeBookKey);
      this.input.keyboard?.off('keydown-G', onGardenKey);
    });
  }
}
