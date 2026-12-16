import type { PrepToolId } from '../prep/ingredients';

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
  | 'naga_chili'
  | 'sweet_yogurt'
  | 'tamarind_chutney'
  | 'sev_bhujia'
  | 'crisp_cucumber';

export type IngredientUsageContext = 'shell' | 'platter' | 'pour' | 'infusion';

export interface IngredientCostConfigEntry {
  readonly id: IngredientExpenseType;
  readonly prepToolId: PrepToolId;
  readonly label: string;
  readonly unitCost: number;
  readonly unitLabel: string;
  /** Number of base portions consumed when applied platter-wide (e.g., Doi Fuchka). */
  readonly platterUnits: number;
  /** True only for produce ingredients eligible to be grown in the Kitchen Garden. */
  readonly gardenEligible: boolean;
  readonly displayNote: string;
}

export const CURRENCY_SYMBOL = '৳';

/**
 * Central, data-driven ingredient usage cost configuration for all 18 playable ingredients.
 * Every permanently unlocked ingredient remains indefinitely available — costs are charged
 * strictly when preparation actions succeed, and garden credits offset eligible produce.
 */
export const INGREDIENT_COST_CONFIG: Readonly<
  Record<IngredientExpenseType, IngredientCostConfigEntry>
> = {
  shell: {
    id: 'shell',
    prepToolId: 'shells',
    label: 'Fuchka Shells',
    unitCost: 0.2,
    unitLabel: 'shell',
    platterUnits: 1,
    gardenEligible: false,
    displayNote: 'Per crispy puri shell placed on a plate',
  },
  aloo_chola: {
    id: 'aloo_chola',
    prepToolId: 'aloo_chola',
    label: 'Aloo & Chola',
    unitCost: 0.25,
    unitLabel: 'scoop',
    platterUnits: 1,
    gardenEligible: false,
    displayNote: 'Per spiced potato & chickpea scoop',
  },
  onion: {
    id: 'onion',
    prepToolId: 'onion',
    label: 'Red Onion',
    unitCost: 0.08,
    unitLabel: 'pinch',
    platterUnits: 3,
    gardenEligible: true,
    displayNote: 'Per shell garnish (3 portions per Doi platter)',
  },
  cilantro: {
    id: 'cilantro',
    prepToolId: 'cilantro',
    label: 'Fresh Cilantro',
    unitCost: 0.08,
    unitLabel: 'pinch',
    platterUnits: 3,
    gardenEligible: true,
    displayNote: 'Per shell garnish (3 portions per Doi platter)',
  },
  chili: {
    id: 'chili',
    prepToolId: 'chili',
    label: 'Green Chili',
    unitCost: 0.08,
    unitLabel: 'pinch',
    platterUnits: 3,
    gardenEligible: true,
    displayNote: 'Per chili layer per shell (3 portions per Doi platter)',
  },
  tok_pour: {
    id: 'tok_pour',
    prepToolId: 'tamarind_tok',
    label: 'Tamarind Tok',
    unitCost: 0.25,
    unitLabel: 'pour',
    platterUnits: 1,
    gardenEligible: false,
    displayNote: 'Per ladle pour (2x extra tok uses 2 pours)',
  },
  bhaja_masala: {
    id: 'bhaja_masala',
    prepToolId: 'bhaja_masala',
    label: 'Bhaja Masala',
    unitCost: 0.1,
    unitLabel: 'dusting',
    platterUnits: 3,
    gardenEligible: false,
    displayNote: 'Per shell spice dusting (3 portions per Doi platter)',
  },
  black_salt: {
    id: 'black_salt',
    prepToolId: 'black_salt',
    label: 'Black Salt',
    unitCost: 0.08,
    unitLabel: 'pinch',
    platterUnits: 3,
    gardenEligible: false,
    displayNote: 'Per bit lobon pinch (3 portions per Doi platter)',
  },
  boiled_egg: {
    id: 'boiled_egg',
    prepToolId: 'boiled_egg',
    label: 'Grated Boiled Egg',
    unitCost: 0.24,
    unitLabel: 'shred',
    platterUnits: 1,
    gardenEligible: false,
    displayNote: 'Per grated egg topping on a shell',
  },
  mustard_oil: {
    id: 'mustard_oil',
    prepToolId: 'mustard_oil',
    label: 'Mustard Oil',
    unitCost: 0.12,
    unitLabel: 'drizzle',
    platterUnits: 1,
    gardenEligible: false,
    displayNote: 'Per shorishar tel drizzle on a shell',
  },
  lime: {
    id: 'lime',
    prepToolId: 'lime',
    label: 'Fresh Lime',
    unitCost: 0.12,
    unitLabel: 'squeeze',
    platterUnits: 1,
    gardenEligible: true,
    displayNote: 'Per fresh kagzi lebu squeeze into tok',
  },
  fresh_mint: {
    id: 'fresh_mint',
    prepToolId: 'fresh_mint',
    label: 'Fresh Mint',
    unitCost: 0.14,
    unitLabel: 'infusion',
    platterUnits: 1,
    gardenEligible: true,
    displayNote: 'Per crushed pudina infusion into tok',
  },
  khejur_gur: {
    id: 'khejur_gur',
    prepToolId: 'khejur_gur',
    label: 'Khejur Gur',
    unitCost: 0.16,
    unitLabel: 'spoonful',
    platterUnits: 1,
    gardenEligible: false,
    displayNote: 'Per date-palm jaggery swirl into tok',
  },
  naga_chili: {
    id: 'naga_chili',
    prepToolId: 'naga_chili',
    label: 'Naga Chili',
    unitCost: 0.2,
    unitLabel: 'dab',
    platterUnits: 1,
    gardenEligible: false,
    displayNote: 'Per fiery naga chili paste dab on a shell',
  },
  sweet_yogurt: {
    id: 'sweet_yogurt',
    prepToolId: 'sweet_yogurt',
    label: 'Sweet Doi',
    unitCost: 0.45,
    unitLabel: 'ladle',
    platterUnits: 1,
    gardenEligible: false,
    displayNote: 'Per chilled sweet yogurt pour (2x uses 2 ladles)',
  },
  tamarind_chutney: {
    id: 'tamarind_chutney',
    prepToolId: 'tamarind_chutney',
    label: 'Tamarind Chutney',
    unitCost: 0.28,
    unitLabel: 'drizzle',
    platterUnits: 1,
    gardenEligible: false,
    displayNote: 'Per sweet-tangy chutney drizzle (2x uses 2 drizzles)',
  },
  sev_bhujia: {
    id: 'sev_bhujia',
    prepToolId: 'sev_bhujia',
    label: 'Crunchy Sev',
    unitCost: 0.16,
    unitLabel: 'shower',
    platterUnits: 1,
    gardenEligible: false,
    displayNote: 'Per crispy sev shower over a Doi Fuchka platter',
  },
  crisp_cucumber: {
    id: 'crisp_cucumber',
    prepToolId: 'crisp_cucumber',
    label: 'Crisp Cucumber',
    unitCost: 0.14,
    unitLabel: 'scatter',
    platterUnits: 1,
    gardenEligible: true,
    displayNote: 'Per diced cucumber scatter over a Doi Fuchka platter',
  },
};

export const ALL_INGREDIENT_EXPENSE_TYPES: readonly IngredientExpenseType[] = Object.keys(
  INGREDIENT_COST_CONFIG,
) as IngredientExpenseType[];

/**
 * Real per-use ingredient supply costs deducted when preparing fuchka plates
 * and Doi Fuchka platters.
 */
export const INGREDIENT_UNIT_COSTS: Readonly<Record<IngredientExpenseType, number>> = {
  shell: INGREDIENT_COST_CONFIG.shell.unitCost,
  aloo_chola: INGREDIENT_COST_CONFIG.aloo_chola.unitCost,
  onion: INGREDIENT_COST_CONFIG.onion.unitCost,
  cilantro: INGREDIENT_COST_CONFIG.cilantro.unitCost,
  chili: INGREDIENT_COST_CONFIG.chili.unitCost,
  tok_pour: INGREDIENT_COST_CONFIG.tok_pour.unitCost,
  bhaja_masala: INGREDIENT_COST_CONFIG.bhaja_masala.unitCost,
  black_salt: INGREDIENT_COST_CONFIG.black_salt.unitCost,
  boiled_egg: INGREDIENT_COST_CONFIG.boiled_egg.unitCost,
  mustard_oil: INGREDIENT_COST_CONFIG.mustard_oil.unitCost,
  lime: INGREDIENT_COST_CONFIG.lime.unitCost,
  fresh_mint: INGREDIENT_COST_CONFIG.fresh_mint.unitCost,
  khejur_gur: INGREDIENT_COST_CONFIG.khejur_gur.unitCost,
  naga_chili: INGREDIENT_COST_CONFIG.naga_chili.unitCost,
  sweet_yogurt: INGREDIENT_COST_CONFIG.sweet_yogurt.unitCost,
  tamarind_chutney: INGREDIENT_COST_CONFIG.tamarind_chutney.unitCost,
  sev_bhujia: INGREDIENT_COST_CONFIG.sev_bhujia.unitCost,
  crisp_cucumber: INGREDIENT_COST_CONFIG.crisp_cucumber.unitCost,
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

export function prepToolToExpenseType(toolId: PrepToolId): IngredientExpenseType {
  if (toolId === 'shells') return 'shell';
  if (toolId === 'tamarind_tok') return 'tok_pour';
  return toolId;
}

export function getIngredientCostConfig(
  ingredient: IngredientExpenseType,
): IngredientCostConfigEntry {
  return INGREDIENT_COST_CONFIG[ingredient];
}

export function getIngredientUsageUnits(
  ingredient: IngredientExpenseType,
  usageContext: IngredientUsageContext = 'shell',
  explicitQuantity?: number,
): number {
  if (
    typeof explicitQuantity === 'number' &&
    Number.isFinite(explicitQuantity) &&
    explicitQuantity > 0
  ) {
    return Math.max(1, Math.floor(explicitQuantity));
  }
  if (usageContext === 'platter') {
    return INGREDIENT_COST_CONFIG[ingredient].platterUnits;
  }
  return 1;
}

export function getIngredientUnitCost(
  ingredient: IngredientExpenseType,
  costMultiplier = 1,
): number {
  const safeMult =
    Number.isFinite(costMultiplier) && costMultiplier > 0 ? costMultiplier : 1;
  return roundCurrency(INGREDIENT_UNIT_COSTS[ingredient] * safeMult);
}

export function calculateIngredientUsageCost(
  ingredient: IngredientExpenseType,
  units: number,
  costMultiplier = 1,
): number {
  const safeUnits =
    Number.isFinite(units) && units > 0 ? Math.floor(units) : 0;
  if (safeUnits <= 0) {
    return 0;
  }
  return roundCurrency(getIngredientUnitCost(ingredient, costMultiplier) * safeUnits);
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
