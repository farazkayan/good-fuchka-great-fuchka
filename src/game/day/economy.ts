export type IngredientExpenseType =
  | 'shell'
  | 'aloo_chola'
  | 'onion'
  | 'cilantro'
  | 'chili'
  | 'tok_pour'
  | 'bhaja_masala'
  | 'black_salt'
  | 'boiled_egg'
  | 'mustard_oil'
  | 'lime'
  | 'fresh_mint'
  | 'khejur_gur'
  | 'naga_chili';

export const CURRENCY_SYMBOL = '৳';

/**
 * Real per-use ingredient supply costs deducted when preparing fuchka plates.
 * Keeps a classic 6-piece plate supply cost around ৳3.70–৳4.10 against a
 * ৳8.00 sale + ৳2.50 tip, creating a healthy, authentic cozy restaurant margin.
 */
export const INGREDIENT_UNIT_COSTS: Readonly<Record<IngredientExpenseType, number>> = {
  shell: 0.2,
  aloo_chola: 0.25,
  onion: 0.08,
  cilantro: 0.08,
  chili: 0.08,
  tok_pour: 0.25,
  bhaja_masala: 0.1,
  black_salt: 0.08,
  boiled_egg: 0.24,
  mustard_oil: 0.12,
  lime: 0.12,
  fresh_mint: 0.14,
  khejur_gur: 0.16,
  naga_chili: 0.2,
};

/** Fixed daily operating rent settled exactly once when closing the shop. */
export const DAILY_OPERATING_RENT = 5.0;

/** Starting cash balance for a fresh Day 1 restaurant save. */
export const STARTING_BALANCE = 25.0;

export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatTaka(value: number, showPositiveSign = false): string {
  const safe = roundCurrency(value);
  if (safe < 0) {
    return `-${CURRENCY_SYMBOL}${Math.abs(safe).toFixed(2)}`;
  }
  const prefix = showPositiveSign && safe > 0 ? '+' : '';
  return `${prefix}${CURRENCY_SYMBOL}${safe.toFixed(2)}`;
}

export function getIngredientUnitCost(
  ingredient: IngredientExpenseType,
  costMultiplier = 1,
): number {
  const safeMult =
    Number.isFinite(costMultiplier) && costMultiplier > 0 ? costMultiplier : 1;
  return roundCurrency(INGREDIENT_UNIT_COSTS[ingredient] * safeMult);
}

export interface NetProfitInputs {
  readonly salesTotal: number;
  readonly tipsTotal: number;
  readonly refundsTotal: number;
  readonly ingredientCosts: number;
  readonly operatingExpenses: number;
}

/**
 * Canonical day-end profit formula:
 * Net Profit = Sales + Tips - Refunds - Ingredient Costs - Operating Expenses
 */
export function calculateNetProfit(inputs: NetProfitInputs): number {
  return roundCurrency(
    inputs.salesTotal +
      inputs.tipsTotal -
      inputs.refundsTotal -
      inputs.ingredientCosts -
      inputs.operatingExpenses,
  );
}
