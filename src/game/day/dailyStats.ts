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
  readonly refundsTotal: number;
  readonly ingredientCosts: number;
  readonly operatingExpenses: number;
  readonly satisfactionSum: number;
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
  readonly refundsTotal: number;
  readonly ingredientCosts: number;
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
    refundsTotal: 0,
    ingredientCosts: 0,
    operatingExpenses: 0,
    satisfactionSum: 0,
    settled: false,
  };
}

export function recordIngredientExpense(
  stats: DailyStats,
  ingredient: IngredientExpenseType,
  costMultiplier = 1,
): { readonly stats: DailyStats; readonly cost: number } {
  const cost = getIngredientUnitCost(ingredient, costMultiplier);
  return {
    cost,
    stats: {
      ...stats,
      ingredientCosts: roundCurrency(stats.ingredientCosts + cost),
    },
  };
}

export function recordOrderOutcome(
  stats: DailyStats,
  evaluation: OrderEvaluationResult,
): DailyStats {
  const isPerfect = evaluation.tier === 'perfect';
  const isGood = evaluation.tier === 'good';
  const isUnsatisfied = evaluation.tier === 'needs_work';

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
  const netProfit = calculateNetProfit({
    salesTotal: stats.salesTotal,
    tipsTotal: stats.tipsTotal,
    refundsTotal: stats.refundsTotal,
    ingredientCosts: stats.ingredientCosts,
    operatingExpenses: stats.operatingExpenses,
  });
  const totalInteractions = stats.completedOrders + stats.abandonedOrders;
  const averageSatisfaction =
    totalInteractions > 0
      ? Math.round(stats.satisfactionSum / totalInteractions)
      : 100;

  return {
    dayNumber: stats.dayNumber,
    openingBalance: stats.openingBalance,
    closingBalance: roundCurrency(currentBalance),
    customersServed: stats.customersServed,
    completedOrders: stats.completedOrders,
    successfulOrders: stats.perfectOrders + stats.goodOrders,
    perfectOrders: stats.perfectOrders,
    abandonedOrders: stats.abandonedOrders,
    averageSatisfaction,
    salesTotal: stats.salesTotal,
    tipsTotal: stats.tipsTotal,
    refundsTotal: stats.refundsTotal,
    ingredientCosts: stats.ingredientCosts,
    operatingExpenses: stats.operatingExpenses,
    netProfit,
  };
}
