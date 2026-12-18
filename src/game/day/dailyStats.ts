import type { OrderComplexityClass } from '../customers/customerPersonalities';
import type { OrderEvaluationResult } from '../prep/recipeEvaluator';
import {
  DAILY_OPERATING_RENT,
  calculateNetProfit,
  getIngredientUnitCost,
  roundCurrency,
  type IngredientExpenseType,
} from './economy';

export interface DailyStats {
  readonly dayNumber: number;
  readonly openingBalance: number;
  readonly customersServed: number;
  readonly completedOrders: number;
  readonly perfectOrders: number;
  readonly goodOrders: number;
  readonly unsatisfiedOrders: number;
  readonly abandonedOrders: number;
  readonly salesTotal: number;
  readonly tipsTotal: number;
  /** Daily goal & achievement Taka rewards claimed during the open shift. */
  readonly rewardsTotal?: number;
  readonly refundsTotal: number;
  /** Net ingredient cost actually charged to cash after garden credits are applied. */
  readonly ingredientCosts: number;
  /** Full regular ingredient cost before garden free-use credits were applied. */
  readonly grossIngredientCosts: number;
  /** Total Taka saved today by harvested Kitchen Garden free-use portions. */
  readonly gardenSavings: number;
  /** Total individual ingredient portions covered by Kitchen Garden credits today. */
  readonly gardenPortionsUsed: number;
  readonly operatingExpenses: number;
  readonly satisfactionSum: number;
  /** Returning neighbourhood guests served during this shift. */
  readonly returningCustomersServed?: number;
  /** Specialty or layered craft orders completed (Good or Perfect) during this shift. */
  readonly specialtyOrdersCompleted?: number;
  /** Customised or complex orders completed (Good or Perfect) during this shift. */
  readonly customisedOrdersCompleted?: number;
  readonly settled: boolean;
}

export interface DayReceiptSummary {
  readonly dayNumber: number;
  readonly openingBalance: number;
  readonly closingBalance: number;
  readonly customersServed: number;
  readonly completedOrders: number;
  readonly successfulOrders: number;
  readonly perfectOrders: number;
  readonly abandonedOrders: number;
  readonly averageSatisfaction: number;
  readonly salesTotal: number;
  readonly tipsTotal: number;
  /** Total MyPad goal/achievement rewards claimed during this shift. */
  readonly rewardsTotal: number;
  readonly refundsTotal: number;
  /** Net ingredient expense actually deducted from profit and cash. */
  readonly ingredientCosts: number;
  /** Full regular ingredient value used during prep before garden savings. */
  readonly grossIngredientCosts: number;
  /** Total Taka saved by Kitchen Garden harvested portions. */
  readonly gardenSavings: number;
  readonly gardenPortionsUsed: number;
  readonly operatingExpenses: number;
  readonly netProfit: number;
}

export function createInitialDailyStats(
  dayNumber: number,
  openingBalance: number,
): DailyStats {
  return {
    dayNumber: Math.max(1, Math.floor(dayNumber)),
    openingBalance: roundCurrency(openingBalance),
    customersServed: 0,
    completedOrders: 0,
    perfectOrders: 0,
    goodOrders: 0,
    unsatisfiedOrders: 0,
    abandonedOrders: 0,
    salesTotal: 0,
    tipsTotal: 0,
    rewardsTotal: 0,
    refundsTotal: 0,
    ingredientCosts: 0,
    grossIngredientCosts: 0,
    gardenSavings: 0,
    gardenPortionsUsed: 0,
    operatingExpenses: 0,
    satisfactionSum: 0,
    returningCustomersServed: 0,
    specialtyOrdersCompleted: 0,
    customisedOrdersCompleted: 0,
    settled: false,
  };
}

export function normalizeDailyStats(raw: DailyStats): DailyStats {
  const ingredientCosts = roundCurrency(raw.ingredientCosts ?? 0);
  const gardenSavings = roundCurrency(Math.max(0, raw.gardenSavings ?? 0));
  const rewardsTotal = roundCurrency(Math.max(0, raw.rewardsTotal ?? 0));
  const grossIngredientCosts =
    typeof raw.grossIngredientCosts === 'number' &&
    Number.isFinite(raw.grossIngredientCosts)
      ? roundCurrency(Math.max(ingredientCosts, raw.grossIngredientCosts))
      : roundCurrency(ingredientCosts + gardenSavings);
  const gardenPortionsUsed =
    typeof raw.gardenPortionsUsed === 'number' &&
    Number.isFinite(raw.gardenPortionsUsed)
      ? Math.max(0, Math.floor(raw.gardenPortionsUsed))
      : 0;
  return {
    ...raw,
    rewardsTotal,
    ingredientCosts,
    grossIngredientCosts,
    gardenSavings,
    gardenPortionsUsed,
    returningCustomersServed: Math.max(
      0,
      Math.floor(raw.returningCustomersServed ?? 0),
    ),
    specialtyOrdersCompleted: Math.max(
      0,
      Math.floor(raw.specialtyOrdersCompleted ?? 0),
    ),
    customisedOrdersCompleted: Math.max(
      0,
      Math.floor(raw.customisedOrdersCompleted ?? 0),
    ),
  };
}

export function recordRewardIncome(
  stats: DailyStats,
  rewardAmount: number,
): DailyStats {
  const safeReward = roundCurrency(Math.max(0, rewardAmount));
  if (safeReward <= 0) {
    return stats;
  }
  const normalized = normalizeDailyStats(stats);
  return {
    ...normalized,
    rewardsTotal: roundCurrency((normalized.rewardsTotal ?? 0) + safeReward),
  };
}

export function recordIngredientExpense(
  stats: DailyStats,
  ingredient: IngredientExpenseType,
  costMultiplier = 1,
): { readonly stats: DailyStats; readonly cost: number } {
  const cost = getIngredientUnitCost(ingredient, costMultiplier);
  const normalized = normalizeDailyStats(stats);
  return {
    cost,
    stats: {
      ...normalized,
      ingredientCosts: roundCurrency(normalized.ingredientCosts + cost),
      grossIngredientCosts: roundCurrency(normalized.grossIngredientCosts + cost),
    },
  };
}

export interface IngredientUsageLedgerInput {
  readonly grossCost: number;
  readonly savedCost: number;
  readonly chargedCost: number;
  readonly gardenUnitsUsed: number;
}

export function recordIngredientUsageBreakdown(
  stats: DailyStats,
  usage: IngredientUsageLedgerInput,
): DailyStats {
  const normalized = normalizeDailyStats(stats);
  return {
    ...normalized,
    ingredientCosts: roundCurrency(normalized.ingredientCosts + usage.chargedCost),
    grossIngredientCosts: roundCurrency(
      normalized.grossIngredientCosts + usage.grossCost,
    ),
    gardenSavings: roundCurrency(normalized.gardenSavings + usage.savedCost),
    gardenPortionsUsed:
      normalized.gardenPortionsUsed + Math.max(0, Math.floor(usage.gardenUnitsUsed)),
  };
}

export interface OrderOutcomeContext {
  readonly isReturningCustomer?: boolean;
  readonly orderCategory?: OrderComplexityClass;
}

export function recordOrderOutcome(
  stats: DailyStats,
  evaluation: OrderEvaluationResult,
  context?: OrderOutcomeContext,
): DailyStats {
  const isPerfect = evaluation.tier === 'perfect';
  const isGood = evaluation.tier === 'good';
  const isUnsatisfied = evaluation.tier === 'needs_work';
  const isSuccessful = isPerfect || isGood;
  const isReturning = Boolean(context?.isReturningCustomer);
  const isSpecialty =
    isSuccessful && context?.orderCategory === 'specialty';
  const isCustomised =
    isSuccessful &&
    (context?.orderCategory === 'customised' ||
      context?.orderCategory === 'complex');

  return {
    ...stats,
    customersServed: stats.customersServed + 1,
    completedOrders: stats.completedOrders + 1,
    perfectOrders: stats.perfectOrders + (isPerfect ? 1 : 0),
    goodOrders: stats.goodOrders + (isGood ? 1 : 0),
    unsatisfiedOrders: stats.unsatisfiedOrders + (isUnsatisfied ? 1 : 0),
    salesTotal: roundCurrency(stats.salesTotal + evaluation.salesAmount),
    tipsTotal: roundCurrency(stats.tipsTotal + evaluation.tipAmount),
    refundsTotal: roundCurrency(stats.refundsTotal + evaluation.refundAmount),
    satisfactionSum: stats.satisfactionSum + evaluation.accuracyPercent,
    returningCustomersServed:
      (stats.returningCustomersServed ?? 0) + (isReturning ? 1 : 0),
    specialtyOrdersCompleted:
      (stats.specialtyOrdersCompleted ?? 0) + (isSpecialty ? 1 : 0),
    customisedOrdersCompleted:
      (stats.customisedOrdersCompleted ?? 0) + (isCustomised ? 1 : 0),
  };
}

/**
 * Records a zero-patience customer abandonment cleanly:
 * no sale or tip is awarded, ingredient costs already incurred remain accounted for,
 * and daily satisfaction reflects the missed customer.
 */
export function recordOrderAbandonment(stats: DailyStats): DailyStats {
  return {
    ...stats,
    unsatisfiedOrders: stats.unsatisfiedOrders + 1,
    abandonedOrders: stats.abandonedOrders + 1,
  };
}

/**
 * Settles fixed daily operating expenses (shop rent) exactly once per shift.
 * Guarded by `stats.settled` so repeated close calls never double-deduct rent.
 */
export function settleDayOperatingExpenses(
  stats: DailyStats,
  rentAmount: number = DAILY_OPERATING_RENT,
): { readonly stats: DailyStats; readonly rentDeducted: number } {
  if (stats.settled) {
    return { stats, rentDeducted: 0 };
  }
  const safeRent = roundCurrency(Math.max(0, rentAmount));
  return {
    rentDeducted: safeRent,
    stats: {
      ...stats,
      operatingExpenses: roundCurrency(stats.operatingExpenses + safeRent),
      settled: true,
    },
  };
}

export function getDayReceiptSummary(
  stats: DailyStats,
  currentBalance: number,
): DayReceiptSummary {
  const normalized = normalizeDailyStats(stats);
  const rewardsTotal = normalized.rewardsTotal ?? 0;
  const netProfit = calculateNetProfit({
    salesTotal: normalized.salesTotal,
    tipsTotal: normalized.tipsTotal,
    rewardsTotal,
    refundsTotal: normalized.refundsTotal,
    ingredientCosts: normalized.ingredientCosts,
    operatingExpenses: normalized.operatingExpenses,
  });
  const totalInteractions = normalized.completedOrders + normalized.abandonedOrders;
  const averageSatisfaction =
    totalInteractions > 0
      ? Math.round(normalized.satisfactionSum / totalInteractions)
      : 100;

  return {
    dayNumber: normalized.dayNumber,
    openingBalance: normalized.openingBalance,
    closingBalance: roundCurrency(currentBalance),
    customersServed: normalized.customersServed,
    completedOrders: normalized.completedOrders,
    successfulOrders: normalized.perfectOrders + normalized.goodOrders,
    perfectOrders: normalized.perfectOrders,
    abandonedOrders: normalized.abandonedOrders,
    averageSatisfaction,
    salesTotal: normalized.salesTotal,
    tipsTotal: normalized.tipsTotal,
    rewardsTotal,
    refundsTotal: normalized.refundsTotal,
    ingredientCosts: normalized.ingredientCosts,
    grossIngredientCosts: normalized.grossIngredientCosts,
    gardenSavings: normalized.gardenSavings,
    gardenPortionsUsed: normalized.gardenPortionsUsed,
    operatingExpenses: normalized.operatingExpenses,
    netProfit,
  };
}
