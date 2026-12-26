import type {
  CustomerOrder,
  DayPhase,
  RestaurantAction,
  RestaurantState,
  RestaurantViewMode,
} from '../types';
import { GAME_WIDTH } from '../constants';
import { getCustomerById } from '../customers/customerRoster';
import {
  advanceNeighbourhoodStateForCustomer,
  recordCustomerVisit,
  spawnNextCustomerOrder,
} from '../customers/customerSpawner';
import {
  DAY_CLOCK_CONFIG,
  advanceDayClock,
  clampShiftMinutes,
  formatClockMinutes,
  getEffectiveCloseMinutes,
  isClosingTime,
} from '../day/dayClock';
import {
  createInitialDailyStats,
  getDayReceiptSummary,
  normalizeDailyStats,
  recordIngredientUsageBreakdown,
  recordOrderAbandonment,
  recordOrderOutcome,
  recordRewardIncome,
  settleDayOperatingExpenses,
} from '../day/dailyStats';
import {
  STARTING_BALANCE,
  getIngredientUnitCost,
  getIngredientUsageUnits,
  roundCurrency,
} from '../day/economy';
import {
  advanceGardenGrowthForNewDay,
  consumeGardenCreditsForUsage,
  createInitialGardenState,
  harvestGardenBed,
  markGardenIntroSeen,
  plantSeedInBed,
  purchaseGardenBedExpansion,
  purchaseSeedPack,
  syncGardenUnlockForDay,
} from '../garden/gardenManager';
import type { GardenProgressState } from '../garden/gardenTypes';
import { PATIENCE_CONFIG } from '../patience/patienceConfig';
import {
  applyClarificationPatiencePenalty,
  createCustomerPatienceState,
  markPatienceAbandoned,
  markPatienceFrozen,
  tickCustomerPatience,
} from '../patience/patienceEngine';
import { getAbandonmentDialogue } from '../patience/patienceReactions';
import { canServePlate, type PlateState } from '../prep/prepState';
import { evaluateFuchkaPlate } from '../prep/recipeEvaluator';
import { applyDailyEquipmentWear } from '../shop/equipmentManager';
import { createInitialKitchenEquipmentLevels } from '../shop/kitchenEquipmentCatalog';
import {
  createInitialShopProgress,
  equipDecoration,
  isDoiFuchkaUnlocked,
  purchaseDecoration,
  purchaseHelper,
  purchaseIngredient,
  purchaseKitchenEquipment,
  purchaseUpgrade,
  repairEquipment,
  toggleHelper,
} from '../shop/shopManager';
import type {
  DerivedUpgradeModifiers,
  HelperId,
  KitchenEquipmentId,
  ShopProgressState,
} from '../shop/shopTypes';
import { computeUpgradeModifiers } from '../shop/upgradeCatalog';
import {
  claimAchievementReward,
  claimDailyGoalReward,
  createInitialMyPadProgress,
  ensureDailyGoalsForDay,
  evaluateAchievementCompletions,
  markMyPadAppSeen,
  recordCompletedOrderInMyPad,
  recordDaySettledInMyPad,
} from '../mypad/mypadManager';
import { DEFAULT_CUSTOMER_ORDER } from './customerOrders';
import {
  sanitizeNeighbourhoodState,
  type ActiveShiftSnapshot,
  type SaveGameData,
} from './saveStorage';

export { DEFAULT_CUSTOMER_ORDER };

export function getActiveShopModifiers(
  state: Pick<RestaurantState, 'shopProgress'>,
): DerivedUpgradeModifiers {
  return computeUpgradeModifiers(
    state.shopProgress.upgradeLevels,
    state.shopProgress.equipment,
  );
}

export function getActiveKitchenEquipmentLevels(
  state: Pick<RestaurantState, 'shopProgress'>,
): Readonly<Record<KitchenEquipmentId, number>> {
  return (
    state.shopProgress.kitchenEquipmentLevels ??
    createInitialKitchenEquipmentLevels()
  );
}

export function getActiveOwnedHelpers(
  state: Pick<RestaurantState, 'shopProgress'>,
): readonly HelperId[] {
  return state.shopProgress.ownedHelpers ?? [];
}

export function getActiveEnabledHelpers(
  state: Pick<RestaurantState, 'shopProgress'>,
): readonly HelperId[] {
  const owned = new Set(state.shopProgress.ownedHelpers ?? []);
  return (state.shopProgress.enabledHelpers ?? []).filter((id) => owned.has(id));
}

function clampHappiness(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function isOrderActivelyWaiting(state: RestaurantState): boolean {
  return (
    state.dayPhase === 'open' &&
    !state.isPaused &&
    !state.customerPatience.abandoned &&
    (state.orderStatus === 'pending' ||
      state.orderStatus === 'accepted' ||
      state.orderStatus === 'ready_to_serve')
  );
}

function buildAbandonmentTransition(state: RestaurantState): RestaurantState {
  if (
    state.customerPatience.abandoned ||
    state.orderStatus === 'abandoned' ||
    state.orderStatus === 'reacting' ||
    state.orderStatus === 'leaving'
  ) {
    return state;
  }

  const abandonedPatience = markPatienceAbandoned(state.customerPatience);
  const nextDailyStats = recordOrderAbandonment(state.dailyStats);
  const nextCustomerRecords = recordCustomerVisit(
    state.customerRecords,
    state.activeOrder.customerId,
    'needs_work',
    state.dayNumber,
    0,
    state.activeOrder.summary,
    state.activeOrder.spec,
  );
  const returningFromPrep =
    state.activeView === 'prep' || state.targetView === 'prep';

  return {
    ...state,
    orderStatus: 'abandoned',
    dialogueStage: 'abandoned',
    customerPatience: abandonedPatience,
    abandonmentDialogue: getAbandonmentDialogue(
      state.activeOrder.customerId,
      state.activeOrder.id,
    ),
    preparedPlate: null,
    evaluation: null,
    orderEvaluated: true,
    lastPayout: 0,
    customerHappiness: clampHappiness(
      state.customerHappiness + PATIENCE_CONFIG.ABANDONMENT_HAPPINESS_DELTA,
    ),
    dailyStats: nextDailyStats,
    customerRecords: nextCustomerRecords,
    targetView: 'counter',
    isTransitioning: returningFromPrep ? true : state.isTransitioning,
  };
}

export interface CreateStateOptions {
  readonly initialOrder?: CustomerOrder;
  readonly savedData?: SaveGameData;
  readonly initialDayPhase?: DayPhase;
  readonly upgradePatienceDecayMultiplier?: number;
  readonly shopProgress?: ShopProgressState;
  readonly gardenProgress?: GardenProgressState;
  readonly random?: () => number;
}

export function createInitialRestaurantState(
  orderOrOptions?: CustomerOrder | CreateStateOptions,
): RestaurantState {
  const isOrderArg =
    orderOrOptions !== undefined &&
    'spec' in orderOrOptions &&
    'customerName' in orderOrOptions;

  const opts: CreateStateOptions = isOrderArg
    ? { initialOrder: orderOrOptions }
    : (orderOrOptions ?? {});

  const saved = opts.savedData;
  const dayNumber = saved?.dayNumber ?? 1;
  const money = saved?.money ?? STARTING_BALANCE;
  const happiness = saved?.customerHappiness ?? 100;
  const totalOrdersCompleted = saved?.totalOrdersCompleted ?? 0;
  const customerRecords = saved?.customerRecords ?? {};
  const unlocks = saved?.unlocks ?? ['classic_fuchka'];
  const soundEnabled = saved?.settings.soundEnabled ?? true;
  const shopProgress =
    opts.shopProgress ?? saved?.shopProgress ?? createInitialShopProgress();
  const modifiers = computeUpgradeModifiers(
    shopProgress.upgradeLevels,
    shopProgress.equipment,
  );
  const upgradePatienceDecayMultiplier =
    opts.upgradePatienceDecayMultiplier ?? modifiers.patienceDecayMultiplier;

  const initialNeighbourhoodState = sanitizeNeighbourhoodState(
    saved?.neighbourhoodState,
    customerRecords,
  );

  const firstOrder =
    opts.initialOrder ??
    spawnNextCustomerOrder({
      orderId: totalOrdersCompleted + 1,
      dayNumber,
      recentCustomerIds: [],
      visitRecords: customerRecords,
      neighbourhoodState: initialNeighbourhoodState,
      forceCustomerId:
        dayNumber === 1 && totalOrdersCompleted === 0 ? 'FACE_001' : undefined,
      unlockedIngredients: shopProgress.unlockedIngredients,
      foodieSpawnBonus: modifiers.foodieSpawnBonus,
      random: opts.random,
    });

  const nextNeighbourhoodState = advanceNeighbourhoodStateForCustomer(
    initialNeighbourhoodState,
    firstOrder.customerId,
  );

  const firstCustomer = getCustomerById(firstOrder.customerId);
  const startMinutes = DAY_CLOCK_CONFIG.OPEN_MINUTES;

  return {
    dayPhase: opts.initialDayPhase ?? 'open',
    isPaused: false,
    activeView: 'counter',
    targetView: 'counter',
    orderStatus: 'pending',
    dialogueStage: 'initial',
    isTransitioning: false,
    dayNumber,
    clockMinutes: startMinutes,
    timeLabel: formatClockMinutes(startMinutes, undefined, modifiers.extraShiftMinutes),
    isClosingTimeReached: false,
    customerHappiness: happiness,
    customerPatience: createCustomerPatienceState(
      firstOrder.spec,
      firstCustomer,
      { upgradeDecayMultiplier: upgradePatienceDecayMultiplier },
    ),
    upgradePatienceDecayMultiplier,
    abandonmentDialogue: null,
    money: roundCurrency(money),
    completedOrderCount: 0,
    totalOrdersCompleted,
    activeOrder: firstOrder,
    preparedPlate: null,
    evaluation: null,
    orderEvaluated: false,
    lastPayout: null,
    dailyStats: createInitialDailyStats(dayNumber, money),
    customerRecords,
    neighbourhoodState: nextNeighbourhoodState,
    recentCustomerIds: [firstOrder.customerId],
    todayCustomerIds: [firstOrder.customerId],
    unlocks,
    soundEnabled,
    shopProgress,
    isShopOpen: false,
    activeShopTab: 'results',
    lastCompletedDayReceipt: null,
    lastShopFeedback: null,
    mypadProgress: ensureDailyGoalsForDay(
      saved?.mypadProgress ??
        createInitialMyPadProgress(dayNumber, totalOrdersCompleted),
      dayNumber,
    ),
    gardenProgress: syncGardenUnlockForDay(
      opts.gardenProgress ??
        saved?.gardenProgress ??
        createInitialGardenState(dayNumber),
      dayNumber,
    ),
    recentPrepActionIds: [],
  };
}

export function canCloseRestaurantEarly(state: RestaurantState): boolean {
  return state.dayPhase === 'open';
}

export function createActiveShiftSnapshot(
  state: RestaurantState,
  livePrepPlate: PlateState,
  completedOrderIds: readonly number[] = [],
): ActiveShiftSnapshot | null {
  if (state.dayPhase !== 'open') {
    return null;
  }
  return {
    snapshotVersion: 1,
    savedAtIso: new Date().toISOString(),
    dayNumber: state.dayNumber,
    clockMinutes: state.clockMinutes,
    isClosingTimeReached: state.isClosingTimeReached,
    activeView: state.activeView,
    orderStatus: state.orderStatus,
    dialogueStage: state.dialogueStage,
    activeOrder: state.activeOrder,
    customerPatience: state.customerPatience,
    livePrepPlate,
    preparedPlate: state.preparedPlate,
    evaluation: state.evaluation,
    orderEvaluated: state.orderEvaluated,
    lastPayout: state.lastPayout,
    completedOrderCount: state.completedOrderCount,
    completedOrderIds: [...completedOrderIds],
    recentCustomerIds: [...state.recentCustomerIds],
    todayCustomerIds: [
      ...(state.todayCustomerIds ?? [state.activeOrder.customerId]),
    ],
    dailyStats: state.dailyStats,
  };
}

export function restoreRestaurantStateFromSnapshot(
  savedData: SaveGameData,
): RestaurantState | null {
  const snap = savedData.activeShiftSnapshot;
  if (!snap) {
    return null;
  }
  const shopProgress = savedData.shopProgress ?? createInitialShopProgress();
  const modifiers = computeUpgradeModifiers(
    shopProgress.upgradeLevels,
    shopProgress.equipment,
  );
  const clampedClock = clampShiftMinutes(
    snap.clockMinutes,
    modifiers.extraShiftMinutes,
  );

  // From here on the customer's visit plays out at the counter, even if the save was
  // written while the camera was still sliding back from the kitchen.
  const isCounterOnlyStage =
    snap.orderStatus === 'ready_to_serve' ||
    snap.orderStatus === 'reacting' ||
    snap.orderStatus === 'abandoned' ||
    snap.orderStatus === 'leaving';
  const activeView = isCounterOnlyStage ? 'counter' : snap.activeView;

  return {
    dayPhase: 'open',
    isPaused: false,
    activeView,
    targetView: activeView,
    orderStatus: snap.orderStatus,
    dialogueStage: snap.dialogueStage,
    isTransitioning: false,
    dayNumber: snap.dayNumber,
    clockMinutes: clampedClock,
    timeLabel: formatClockMinutes(
      clampedClock,
      undefined,
      modifiers.extraShiftMinutes,
    ),
    isClosingTimeReached:
      snap.isClosingTimeReached ||
      isClosingTime(clampedClock, modifiers.extraShiftMinutes),
    customerHappiness: savedData.customerHappiness,
    customerPatience: snap.customerPatience,
    upgradePatienceDecayMultiplier: modifiers.patienceDecayMultiplier,
    abandonmentDialogue:
      snap.orderStatus === 'abandoned'
        ? getAbandonmentDialogue(snap.activeOrder.customerId, snap.activeOrder.id)
        : null,
    money: roundCurrency(savedData.money),
    completedOrderCount: snap.completedOrderCount,
    totalOrdersCompleted: savedData.totalOrdersCompleted,
    activeOrder: snap.activeOrder,
    preparedPlate: snap.preparedPlate,
    evaluation: snap.evaluation,
    orderEvaluated: snap.orderEvaluated,
    lastPayout: snap.lastPayout,
    dailyStats: normalizeDailyStats(snap.dailyStats),
    customerRecords: savedData.customerRecords,
    neighbourhoodState: sanitizeNeighbourhoodState(
      savedData.neighbourhoodState,
      savedData.customerRecords,
    ),
    recentCustomerIds: snap.recentCustomerIds,
    todayCustomerIds:
      snap.todayCustomerIds && snap.todayCustomerIds.length > 0
        ? snap.todayCustomerIds
        : [snap.activeOrder.customerId],
    unlocks: savedData.unlocks,
    soundEnabled: savedData.settings.soundEnabled,
    shopProgress,
    isShopOpen: false,
    activeShopTab: 'results',
    lastCompletedDayReceipt: null,
    lastShopFeedback: null,
    mypadProgress: ensureDailyGoalsForDay(
      savedData.mypadProgress ??
        createInitialMyPadProgress(snap.dayNumber, savedData.totalOrdersCompleted),
      snap.dayNumber,
    ),
    gardenProgress: syncGardenUnlockForDay(
      savedData.gardenProgress ?? createInitialGardenState(snap.dayNumber),
      snap.dayNumber,
    ),
    recentPrepActionIds: [],
  };
}

export function getCameraScrollXForView(view: RestaurantViewMode): number {
  return view === 'counter' ? 0 : GAME_WIDTH;
}

export function canClarifyOrder(state: RestaurantState): boolean {
  return (
    state.dayPhase === 'open' &&
    !state.isPaused &&
    !state.isTransitioning &&
    state.activeView === 'counter' &&
    state.orderStatus === 'pending' &&
    state.dialogueStage === 'initial' &&
    !state.customerPatience.clarificationPenaltyApplied &&
    !state.customerPatience.abandoned
  );
}

export function canAcceptOrder(state: RestaurantState): boolean {
  return (
    state.dayPhase === 'open' &&
    !state.isPaused &&
    !state.isTransitioning &&
    state.activeView === 'counter' &&
    state.orderStatus === 'pending' &&
    !state.customerPatience.abandoned
  );
}

export function canOpenPrep(state: RestaurantState): boolean {
  return (
    state.dayPhase === 'open' &&
    !state.isPaused &&
    !state.isTransitioning &&
    state.activeView === 'counter' &&
    state.orderStatus === 'accepted' &&
    !state.customerPatience.abandoned
  );
}

export function canReturnToCounter(state: RestaurantState): boolean {
  return (
    state.dayPhase === 'open' &&
    !state.isPaused &&
    !state.isTransitioning &&
    state.activeView === 'prep'
  );
}

export function canBringPlateToCounter(state: RestaurantState): boolean {
  return (
    state.dayPhase === 'open' &&
    !state.isPaused &&
    !state.isTransitioning &&
    state.activeView === 'prep' &&
    state.orderStatus === 'accepted' &&
    !state.customerPatience.abandoned
  );
}

export function canHandoffPlate(state: RestaurantState): boolean {
  return (
    state.dayPhase === 'open' &&
    !state.isPaused &&
    !state.isTransitioning &&
    state.activeView === 'counter' &&
    state.orderStatus === 'ready_to_serve' &&
    !state.orderEvaluated &&
    !state.customerPatience.abandoned &&
    state.preparedPlate !== null
  );
}

export function canBeginCustomerLeave(state: RestaurantState): boolean {
  return (
    state.dayPhase === 'open' &&
    !state.isTransitioning &&
    state.activeView === 'counter' &&
    (state.orderStatus === 'reacting' || state.orderStatus === 'abandoned')
  );
}

export function canSpawnNextCustomer(state: RestaurantState): boolean {
  return (
    state.dayPhase === 'open' &&
    !state.isTransitioning &&
    state.activeView === 'counter' &&
    state.orderStatus === 'leaving'
  );
}

export function canFinalizeDayEnd(state: RestaurantState): boolean {
  return state.dayPhase === 'closing' && !state.dailyStats.settled;
}

export function canStartNextDay(state: RestaurantState): boolean {
  return state.dayPhase === 'day_end' && state.dailyStats.settled;
}

export function transitionRestaurantState(
  state: RestaurantState,
  action: RestaurantAction,
): RestaurantState {
  switch (action.type) {
    case 'FINISH_DAY_OPENING': {
      if (state.dayPhase !== 'opening') {
        return state;
      }
      return {
        ...state,
        dayPhase: 'open',
      };
    }

    case 'SET_PAUSED': {
      if (state.isPaused === action.paused) {
        return state;
      }
      return {
        ...state,
        isPaused: action.paused,
      };
    }

    case 'TICK_CLOCK': {
      if (state.dayPhase !== 'open' || state.isPaused) {
        return state;
      }
      const modifiers = getActiveShopModifiers(state);
      const nextMinutes = advanceDayClock(
        state.clockMinutes,
        action.deltaMs,
        action.speedMultiplier ?? 1,
        modifiers.extraShiftMinutes,
      );
      if (nextMinutes === state.clockMinutes) {
        return state;
      }
      const closingReached = isClosingTime(
        nextMinutes,
        modifiers.extraShiftMinutes,
      );
      return {
        ...state,
        clockMinutes: nextMinutes,
        timeLabel: formatClockMinutes(
          nextMinutes,
          undefined,
          modifiers.extraShiftMinutes,
        ),
        isClosingTimeReached: closingReached,
      };
    }

    case 'TICK_PATIENCE': {
      if (!isOrderActivelyWaiting(state)) {
        return state;
      }
      const nextPatience = tickCustomerPatience(
        state.customerPatience,
        action.deltaMs,
        action.speedMultiplier ?? 1,
      );
      if (nextPatience === state.customerPatience) {
        return state;
      }
      if (nextPatience.current <= 0) {
        return buildAbandonmentTransition({
          ...state,
          customerPatience: nextPatience,
        });
      }
      return {
        ...state,
        customerPatience: nextPatience,
      };
    }

    case 'ABANDON_ORDER': {
      if (state.dayPhase !== 'open') {
        return state;
      }
      return buildAbandonmentTransition(state);
    }

    case 'RECORD_INGREDIENT_COST': {
      if (state.dayPhase !== 'open' || state.isPaused) {
        return state;
      }
      if (
        action.actionId &&
        state.recentPrepActionIds.includes(action.actionId)
      ) {
        return state;
      }
      const modifiers = getActiveShopModifiers(state);
      const extraMult =
        action.ingredient === 'aloo_chola' ? modifiers.fillingCostMultiplier : 1;
      const totalMultiplier = modifiers.ingredientCostMultiplier * extraMult;
      const units = getIngredientUsageUnits(
        action.ingredient,
        action.usageContext ?? 'shell',
        action.quantity,
      );
      const effectiveUnitCost = getIngredientUnitCost(
        action.ingredient,
        totalMultiplier,
      );
      const consumption = consumeGardenCreditsForUsage(
        state.gardenProgress,
        action.ingredient,
        units,
        effectiveUnitCost,
      );
      const nextDailyStats = recordIngredientUsageBreakdown(state.dailyStats, {
        grossCost: consumption.grossCost,
        savedCost: consumption.savedCost,
        chargedCost: consumption.chargedCost,
        gardenUnitsUsed: consumption.gardenUnitsUsed,
      });
      const nextRecentActionIds = action.actionId
        ? [...state.recentPrepActionIds.slice(-39), action.actionId]
        : state.recentPrepActionIds;

      return {
        ...state,
        money: roundCurrency(state.money - consumption.chargedCost),
        dailyStats: nextDailyStats,
        gardenProgress: consumption.garden,
        recentPrepActionIds: nextRecentActionIds,
      };
    }

    case 'CLARIFY_ORDER': {
      if (!canClarifyOrder(state)) {
        return state;
      }
      const { patience: penalizedPatience } = applyClarificationPatiencePenalty(
        state.customerPatience,
      );
      const nextState: RestaurantState = {
        ...state,
        dialogueStage: 'clarified',
        customerPatience: penalizedPatience,
      };
      if (penalizedPatience.current <= 0) {
        return buildAbandonmentTransition(nextState);
      }
      return nextState;
    }

    case 'ACCEPT_ORDER': {
      if (!canAcceptOrder(state)) {
        return state;
      }
      return {
        ...state,
        orderStatus: 'accepted',
        dialogueStage: 'accepted',
        targetView: 'prep',
        isTransitioning: true,
      };
    }

    case 'OPEN_PREP': {
      if (!canOpenPrep(state)) {
        return state;
      }
      return {
        ...state,
        targetView: 'prep',
        isTransitioning: true,
      };
    }

    case 'RETURN_TO_COUNTER': {
      if (!canReturnToCounter(state)) {
        return state;
      }
      return {
        ...state,
        targetView: 'counter',
        isTransitioning: true,
      };
    }

    case 'BRING_PLATE_TO_COUNTER': {
      if (!canBringPlateToCounter(state) || !canServePlate(action.plate)) {
        return state;
      }
      // Pressing Serve brings the finished plate back to the counter without resetting patience or paying yet
      return {
        ...state,
        orderStatus: 'ready_to_serve',
        dialogueStage: 'ready_to_serve',
        preparedPlate: action.plate,
        evaluation: null,
        orderEvaluated: false,
        lastPayout: null,
        targetView: 'counter',
        isTransitioning: true,
      };
    }

    case 'HANDOFF_PLATE': {
      if (!canHandoffPlate(state) || !state.preparedPlate) {
        return state;
      }
      const modifiers = getActiveShopModifiers(state);
      const priorVisitRecord =
        state.customerRecords[state.activeOrder.customerId];
      const evaluation = evaluateFuchkaPlate(
        state.preparedPlate,
        state.activeOrder.spec,
        state.activeOrder.customerName,
        state.activeOrder.id,
        state.activeOrder.customerId,
        state.customerPatience.tier,
        {
          fillingBonusPerPlate: modifiers.fillingBonusPerPlate,
          tipBonusRatio: modifiers.tipBonusRatio,
        },
        priorVisitRecord,
      );
      const nextDailyStats = recordOrderOutcome(state.dailyStats, evaluation, {
        isReturningCustomer: state.activeOrder.isReturningCustomer,
        orderCategory: state.activeOrder.orderCategory,
      });
      const nextCustomerRecords = recordCustomerVisit(
        state.customerRecords,
        state.activeOrder.customerId,
        evaluation.tier,
        state.dayNumber,
        evaluation.accuracyPercent,
        state.activeOrder.summary,
        state.activeOrder.spec,
      );
      const nextMyPad = recordCompletedOrderInMyPad({
        mypad: state.mypadProgress,
        dayNumber: state.dayNumber,
        order: state.activeOrder,
        evaluation,
        patienceTier: state.customerPatience.tier,
        dailyStats: nextDailyStats,
        customerRecords: nextCustomerRecords,
        priorVisitRecord,
        shopProgress: state.shopProgress,
      });

      return {
        ...state,
        orderStatus: 'reacting',
        dialogueStage: 'reacting',
        customerPatience: markPatienceFrozen(state.customerPatience, true),
        evaluation,
        orderEvaluated: true,
        lastPayout: evaluation.totalPayout,
        money: roundCurrency(state.money + evaluation.totalPayout),
        customerHappiness: clampHappiness(
          state.customerHappiness + evaluation.satisfactionDelta,
        ),
        dailyStats: nextDailyStats,
        customerRecords: nextCustomerRecords,
        mypadProgress: nextMyPad,
      };
    }

    case 'BEGIN_CUSTOMER_LEAVE': {
      if (!canBeginCustomerLeave(state)) {
        return state;
      }
      return {
        ...state,
        orderStatus: 'leaving',
        dialogueStage: 'leaving',
        preparedPlate: null,
      };
    }

    case 'SPAWN_NEXT_CUSTOMER': {
      if (!canSpawnNextCustomer(state)) {
        return state;
      }
      const modifiers = getActiveShopModifiers(state);
      const wasCompleted = !state.customerPatience.abandoned;
      const nextCompletedCount =
        state.completedOrderCount + (wasCompleted ? 1 : 0);
      const nextTotalOrders =
        state.totalOrdersCompleted + (wasCompleted ? 1 : 0);

      // Once closing time is reached, do NOT spawn new customers—close the shift cleanly!
      if (
        state.isClosingTimeReached ||
        isClosingTime(state.clockMinutes, modifiers.extraShiftMinutes)
      ) {
        return {
          ...state,
          dayPhase: 'closing',
          completedOrderCount: nextCompletedCount,
          totalOrdersCompleted: nextTotalOrders,
          abandonmentDialogue: null,
          preparedPlate: null,
          evaluation: null,
          orderEvaluated: false,
          lastPayout: null,
        };
      }

      const prevOrderHistory = [
        ...(state.recentOrderHistory ?? []).slice(-5),
        {
          dish: state.activeOrder.spec.dish,
          complexity: state.activeOrder.complexity ?? 'simple',
          orderCategory: state.activeOrder.orderCategory,
          templateKey: state.activeOrder.templateKey,
        },
      ];
      const currentTodayIds = Array.from(
        new Set([
          ...(state.todayCustomerIds ?? []),
          state.activeOrder.customerId,
        ]),
      );
      const nextOrder = spawnNextCustomerOrder({
        orderId: state.activeOrder.id + 1,
        dayNumber: state.dayNumber,
        recentCustomerIds: state.recentCustomerIds,
        todayCustomerIds: currentTodayIds,
        visitRecords: state.customerRecords,
        neighbourhoodState: state.neighbourhoodState,
        recentOrderHistory: prevOrderHistory,
        unlockedIngredients: state.shopProgress.unlockedIngredients,
        foodieSpawnBonus: modifiers.foodieSpawnBonus,
        random: action.random,
      });

      const nextCustomer = getCustomerById(nextOrder.customerId);
      const nextNeighbourhood = advanceNeighbourhoodStateForCustomer(
        state.neighbourhoodState,
        nextOrder.customerId,
      );
      const nextRecent = [
        ...state.recentCustomerIds.slice(-13),
        nextOrder.customerId,
      ];
      const nextTodayIds = [...currentTodayIds, nextOrder.customerId];

      return {
        ...state,
        neighbourhoodState: nextNeighbourhood,
        recentOrderHistory: prevOrderHistory,
        orderStatus: 'pending',
        dialogueStage: 'initial',
        completedOrderCount: nextCompletedCount,
        totalOrdersCompleted: nextTotalOrders,
        activeOrder: nextOrder,
        customerPatience: createCustomerPatienceState(
          nextOrder.spec,
          nextCustomer,
          { upgradeDecayMultiplier: state.upgradePatienceDecayMultiplier },
        ),
        abandonmentDialogue: null,
        recentCustomerIds: nextRecent,
        todayCustomerIds: nextTodayIds,
        preparedPlate: null,
        evaluation: null,
        orderEvaluated: false,
        lastPayout: null,
      };
    }

    case 'CLOSE_RESTAURANT_EARLY': {
      // Idempotent guard: only close early during an active open shift.
      // Preserves all completed transactions and already-consumed ingredient expenses,
      // cancels any unfinished order with zero fake sale or penalty, and settles the regular receipt.
      if (state.dayPhase !== 'open') {
        return state;
      }
      const modifiers = getActiveShopModifiers(state);
      const { stats: settledStats, rentDeducted } = settleDayOperatingExpenses(
        state.dailyStats,
      );
      const closingMoney = roundCurrency(state.money - rentDeducted);
      const frozenReceipt = getDayReceiptSummary(settledStats, closingMoney);
      const wornEquipment = applyDailyEquipmentWear(
        state.shopProgress.equipment,
        settledStats,
      );
      const closeMinutes = getEffectiveCloseMinutes(modifiers.extraShiftMinutes);
      const addCurrentCompleted =
        state.orderEvaluated && !state.customerPatience.abandoned ? 1 : 0;
      const nextShopProgress = {
        ...state.shopProgress,
        equipment: wornEquipment,
      };
      const nextMyPad = recordDaySettledInMyPad({
        mypad: state.mypadProgress,
        dayNumber: state.dayNumber,
        dailyStats: settledStats,
        customerRecords: state.customerRecords,
        shopProgress: nextShopProgress,
      });

      return {
        ...state,
        dayPhase: 'day_end',
        isPaused: false,
        activeView: 'counter',
        targetView: 'counter',
        isTransitioning: false,
        orderStatus: 'leaving',
        dialogueStage: 'leaving',
        completedOrderCount: state.completedOrderCount + addCurrentCompleted,
        totalOrdersCompleted: state.totalOrdersCompleted + addCurrentCompleted,
        preparedPlate: null,
        evaluation: null,
        orderEvaluated: false,
        lastPayout: null,
        abandonmentDialogue: null,
        money: closingMoney,
        dailyStats: settledStats,
        lastCompletedDayReceipt: frozenReceipt,
        isShopOpen: false,
        activeShopTab: 'results',
        lastShopFeedback: null,
        shopProgress: nextShopProgress,
        mypadProgress: nextMyPad,
        clockMinutes: closeMinutes,
        timeLabel: formatClockMinutes(
          closeMinutes,
          undefined,
          modifiers.extraShiftMinutes,
        ),
        isClosingTimeReached: true,
      };
    }

    case 'FINALIZE_DAY_END': {
      if (!canFinalizeDayEnd(state)) {
        return state;
      }
      const modifiers = getActiveShopModifiers(state);
      const { stats: settledStats, rentDeducted } = settleDayOperatingExpenses(
        state.dailyStats,
      );
      const closingMoney = roundCurrency(state.money - rentDeducted);
      const frozenReceipt = getDayReceiptSummary(settledStats, closingMoney);
      const wornEquipment = applyDailyEquipmentWear(
        state.shopProgress.equipment,
        settledStats,
      );
      const closeMinutes = getEffectiveCloseMinutes(modifiers.extraShiftMinutes);
      const nextShopProgress = {
        ...state.shopProgress,
        equipment: wornEquipment,
      };
      const nextMyPad = recordDaySettledInMyPad({
        mypad: state.mypadProgress,
        dayNumber: state.dayNumber,
        dailyStats: settledStats,
        customerRecords: state.customerRecords,
        shopProgress: nextShopProgress,
      });

      return {
        ...state,
        dayPhase: 'day_end',
        money: closingMoney,
        dailyStats: settledStats,
        lastCompletedDayReceipt: frozenReceipt,
        isShopOpen: false,
        activeShopTab: 'results',
        lastShopFeedback: null,
        shopProgress: nextShopProgress,
        mypadProgress: nextMyPad,
        clockMinutes: closeMinutes,
        timeLabel: formatClockMinutes(
          closeMinutes,
          undefined,
          modifiers.extraShiftMinutes,
        ),
        isClosingTimeReached: true,
      };
    }

    case 'OPEN_AFTER_HOURS_SHOP': {
      if (state.dayPhase !== 'day_end') {
        return state;
      }
      return {
        ...state,
        isShopOpen: true,
        activeShopTab: action.tab ?? 'results',
        lastShopFeedback: null,
      };
    }

    case 'SET_SHOP_TAB': {
      if (!state.isShopOpen) {
        return state;
      }
      return {
        ...state,
        activeShopTab: action.tab,
      };
    }

    case 'PURCHASE_UPGRADE': {
      if (state.dayPhase !== 'day_end') {
        return state;
      }
      const outcome = purchaseUpgrade(
        state.money,
        state.shopProgress,
        action.upgradeId,
        state.dayNumber,
      );
      const nextModifiers = computeUpgradeModifiers(
        outcome.shopProgress.upgradeLevels,
        outcome.shopProgress.equipment,
      );
      return {
        ...state,
        money: outcome.money,
        shopProgress: outcome.shopProgress,
        upgradePatienceDecayMultiplier: nextModifiers.patienceDecayMultiplier,
        lastShopFeedback: outcome.message,
        mypadProgress: evaluateAchievementCompletions(
          state.mypadProgress,
          {
            lifetimeStats: state.mypadProgress.lifetimeStats,
            customerRecords: state.customerRecords,
            shopProgress: outcome.shopProgress,
          },
          state.dayNumber,
        ),
      };
    }

    case 'PURCHASE_HELPER': {
      if (state.dayPhase !== 'day_end') {
        return state;
      }
      const outcome = purchaseHelper(
        state.money,
        state.shopProgress,
        action.helperId,
        state.dayNumber,
      );
      return {
        ...state,
        money: outcome.money,
        shopProgress: outcome.shopProgress,
        lastShopFeedback: outcome.message,
        mypadProgress: evaluateAchievementCompletions(
          state.mypadProgress,
          {
            lifetimeStats: state.mypadProgress.lifetimeStats,
            customerRecords: state.customerRecords,
            shopProgress: outcome.shopProgress,
          },
          state.dayNumber,
        ),
      };
    }

    case 'TOGGLE_HELPER': {
      if (state.dayPhase !== 'day_end') {
        return state;
      }
      const outcome = toggleHelper(
        state.money,
        state.shopProgress,
        action.helperId,
      );
      return {
        ...state,
        money: outcome.money,
        shopProgress: outcome.shopProgress,
        lastShopFeedback: outcome.message,
      };
    }

    case 'PURCHASE_KITCHEN_EQUIPMENT': {
      if (state.dayPhase !== 'day_end') {
        return state;
      }
      const outcome = purchaseKitchenEquipment(
        state.money,
        state.shopProgress,
        action.equipmentId,
        state.dayNumber,
      );
      return {
        ...state,
        money: outcome.money,
        shopProgress: outcome.shopProgress,
        lastShopFeedback: outcome.message,
        mypadProgress: evaluateAchievementCompletions(
          state.mypadProgress,
          {
            lifetimeStats: state.mypadProgress.lifetimeStats,
            customerRecords: state.customerRecords,
            shopProgress: outcome.shopProgress,
          },
          state.dayNumber,
        ),
      };
    }

    case 'PURCHASE_INGREDIENT': {
      if (state.dayPhase !== 'day_end') {
        return state;
      }
      const outcome = purchaseIngredient(
        state.money,
        state.shopProgress,
        action.ingredientId,
        state.dayNumber,
      );
      const nextUnlocks =
        isDoiFuchkaUnlocked(outcome.shopProgress.unlockedIngredients) &&
        !state.unlocks.includes('doi_fuchka')
          ? [...state.unlocks, 'doi_fuchka']
          : state.unlocks;
      return {
        ...state,
        money: outcome.money,
        shopProgress: outcome.shopProgress,
        unlocks: nextUnlocks,
        lastShopFeedback: outcome.message,
      };
    }

    case 'PURCHASE_DECORATION': {
      if (state.dayPhase !== 'day_end') {
        return state;
      }
      const outcome = purchaseDecoration(
        state.money,
        state.shopProgress,
        action.decorationId,
        state.dayNumber,
      );
      return {
        ...state,
        money: outcome.money,
        shopProgress: outcome.shopProgress,
        lastShopFeedback: outcome.message,
        mypadProgress: evaluateAchievementCompletions(
          state.mypadProgress,
          {
            lifetimeStats: state.mypadProgress.lifetimeStats,
            customerRecords: state.customerRecords,
            shopProgress: outcome.shopProgress,
          },
          state.dayNumber,
        ),
      };
    }

    case 'EQUIP_DECORATION': {
      if (state.dayPhase !== 'day_end') {
        return state;
      }
      const outcome = equipDecoration(
        state.money,
        state.shopProgress,
        action.decorationId,
      );
      return {
        ...state,
        shopProgress: outcome.shopProgress,
        lastShopFeedback: outcome.message,
      };
    }

    case 'REPAIR_EQUIPMENT': {
      if (state.dayPhase !== 'day_end') {
        return state;
      }
      const outcome = repairEquipment(
        state.money,
        state.shopProgress,
        action.equipmentId,
        state.dayNumber,
      );
      return {
        ...state,
        money: outcome.money,
        shopProgress: outcome.shopProgress,
        lastShopFeedback: outcome.message,
      };
    }

    case 'START_NEXT_DAY': {
      if (!canStartNextDay(state)) {
        return state;
      }
      const modifiers = getActiveShopModifiers(state);
      const nextDayNumber = state.dayNumber + 1;
      const startMinutes = DAY_CLOCK_CONFIG.OPEN_MINUTES;
      const nextOrder = spawnNextCustomerOrder({
        orderId: state.activeOrder.id + 1,
        dayNumber: nextDayNumber,
        recentCustomerIds: state.recentCustomerIds,
        visitRecords: state.customerRecords,
        neighbourhoodState: state.neighbourhoodState,
        recentOrderHistory: [],
        unlockedIngredients: state.shopProgress.unlockedIngredients,
        foodieSpawnBonus: modifiers.foodieSpawnBonus,
        random: action.random,
      });
      const nextCustomer = getCustomerById(nextOrder.customerId);
      const nextNeighbourhood = advanceNeighbourhoodStateForCustomer(
        state.neighbourhoodState,
        nextOrder.customerId,
      );

      return {
        ...state,
        neighbourhoodState: nextNeighbourhood,
        dayPhase: 'opening',
        isPaused: false,
        isShopOpen: false,
        lastShopFeedback: null,
        activeView: 'counter',
        targetView: 'counter',
        orderStatus: 'pending',
        dialogueStage: 'initial',
        isTransitioning: false,
        dayNumber: nextDayNumber,
        clockMinutes: startMinutes,
        timeLabel: formatClockMinutes(
          startMinutes,
          undefined,
          modifiers.extraShiftMinutes,
        ),
        isClosingTimeReached: false,
        completedOrderCount: 0,
        activeOrder: nextOrder,
        upgradePatienceDecayMultiplier: modifiers.patienceDecayMultiplier,
        customerPatience: createCustomerPatienceState(
          nextOrder.spec,
          nextCustomer,
          { upgradeDecayMultiplier: modifiers.patienceDecayMultiplier },
        ),
        abandonmentDialogue: null,
        recentCustomerIds: [
          ...state.recentCustomerIds.slice(-13),
          nextOrder.customerId,
        ],
        todayCustomerIds: [nextOrder.customerId],
        recentOrderHistory: [],
        preparedPlate: null,
        evaluation: null,
        orderEvaluated: false,
        lastPayout: null,
        dailyStats: createInitialDailyStats(nextDayNumber, state.money),
        mypadProgress: ensureDailyGoalsForDay(state.mypadProgress, nextDayNumber),
        gardenProgress: advanceGardenGrowthForNewDay(
          state.gardenProgress,
          nextDayNumber,
        ),
        recentPrepActionIds: [],
      };
    }

    case 'CLAIM_DAILY_GOAL': {
      const outcome = claimDailyGoalReward(
        state.money,
        state.mypadProgress,
        action.goalId,
      );
      if (!outcome.ok) {
        return state;
      }
      const nextDailyStats =
        state.dayPhase === 'open' && !state.dailyStats.settled
          ? recordRewardIncome(state.dailyStats, outcome.rewardAmount)
          : state.dailyStats;
      return {
        ...state,
        money: outcome.money,
        dailyStats: nextDailyStats,
        mypadProgress: outcome.mypad,
      };
    }

    case 'CLAIM_ACHIEVEMENT': {
      const outcome = claimAchievementReward(
        state.money,
        state.mypadProgress,
        action.achievementId,
      );
      if (!outcome.ok) {
        return state;
      }
      const nextDailyStats =
        state.dayPhase === 'open' && !state.dailyStats.settled
          ? recordRewardIncome(state.dailyStats, outcome.rewardAmount)
          : state.dailyStats;
      return {
        ...state,
        money: outcome.money,
        dailyStats: nextDailyStats,
        mypadProgress: outcome.mypad,
      };
    }

    case 'MARK_MYPAD_APP_SEEN': {
      const nextMyPad = markMyPadAppSeen(
        state.mypadProgress,
        action.app,
        state.customerRecords,
      );
      if (nextMyPad === state.mypadProgress) {
        return state;
      }
      return {
        ...state,
        mypadProgress: nextMyPad,
      };
    }

    case 'MARK_GARDEN_INTRO_SEEN': {
      const nextGarden = markGardenIntroSeen(state.gardenProgress);
      if (nextGarden === state.gardenProgress) {
        return state;
      }
      return {
        ...state,
        gardenProgress: nextGarden,
      };
    }

    case 'BUY_GARDEN_SEED_PACK': {
      const outcome = purchaseSeedPack(
        state.money,
        state.gardenProgress,
        action.cropId,
        state.shopProgress.unlockedIngredients,
      );
      return {
        ...state,
        money: outcome.money,
        gardenProgress: outcome.garden,
      };
    }

    case 'PLANT_GARDEN_CROP': {
      const outcome = plantSeedInBed(
        state.gardenProgress,
        action.bedIndex,
        action.cropId,
        state.shopProgress.unlockedIngredients,
        state.dayNumber,
      );
      return {
        ...state,
        gardenProgress: outcome.garden,
      };
    }

    case 'HARVEST_GARDEN_BED': {
      const outcome = harvestGardenBed(state.gardenProgress, action.bedIndex);
      return {
        ...state,
        gardenProgress: outcome.garden,
      };
    }

    case 'EXPAND_GARDEN_BED': {
      const outcome = purchaseGardenBedExpansion(
        state.money,
        state.gardenProgress,
      );
      return {
        ...state,
        money: outcome.money,
        gardenProgress: outcome.garden,
      };
    }

    case 'COMPLETE_TRANSITION': {
      if (!state.isTransitioning) {
        return state;
      }
      return {
        ...state,
        activeView: state.targetView,
        isTransitioning: false,
      };
    }
  }
}
