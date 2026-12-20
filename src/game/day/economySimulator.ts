import { recordCustomerVisit, spawnNextCustomerOrder } from '../customers/customerSpawner';
import type { CustomerVisitRecord } from '../customers/customerTypes';
import {
  advanceGardenGrowthForNewDay,
  consumeGardenCreditsForUsage,
  createInitialGardenState,
  getGardenBedStage,
  harvestGardenBed,
  isCropUnlockedInGarden,
  plantSeedInBed,
  purchaseGardenBedExpansion,
  purchaseSeedPack,
  syncGardenUnlockForDay,
} from '../garden/gardenManager';
import { GARDEN_BED_EXPANSIONS, getNextBedExpansion } from '../garden/gardenCatalog';
import type { GardenCropId, GardenProgressState } from '../garden/gardenTypes';
import {
  claimAchievementReward,
  claimDailyGoalReward,
  createInitialMyPadProgress,
  ensureDailyGoalsForDay,
  evaluateAchievementCompletions,
  recordCompletedOrderInMyPad,
  recordDaySettledInMyPad,
} from '../mypad/mypadManager';
import type { PatienceTier } from '../patience/patienceConfig';
import { createEmptyPlateState, type PlateState } from '../prep/prepState';
import { evaluateFuchkaPlate } from '../prep/recipeEvaluator';
import type { FuchkaOrderSpec } from '../prep/recipes';
import { DECORATION_CATALOG } from '../shop/decorationCatalog';
import {
  applyDailyEquipmentWear,
  getEquipmentNeedingRepair,
} from '../shop/equipmentManager';
import { HELPER_CATALOG } from '../shop/helperCatalog';
import { INGREDIENT_CATALOG } from '../shop/ingredientCatalog';
import {
  createInitialShopProgress,
  isHelperOwned,
  isUnlockRequirementMet,
  purchaseDecoration,
  purchaseHelper,
  purchaseIngredient,
  purchaseUpgrade,
  repairEquipment,
} from '../shop/shopManager';
import type {
  DecorationId,
  HelperId,
  PlayableIngredientId,
  ShopProgressState,
  UpgradeId,
} from '../shop/shopTypes';
import {
  UPGRADE_CATALOG,
  computeUpgradeModifiers,
  getNextUpgradeTier,
} from '../shop/upgradeCatalog';
import { DAY_CLOCK_CONFIG, getEffectiveCloseMinutes } from './dayClock';
import {
  createInitialDailyStats,
  getDayReceiptSummary,
  recordIngredientUsageBreakdown,
  recordOrderOutcome,
  recordRewardIncome,
  settleDayOperatingExpenses,
} from './dailyStats';
import {
  DAILY_OPERATING_RENT,
  STARTING_BALANCE,
  getIngredientUnitCost,
  getIngredientUsageUnits,
  roundCurrency,
  type IngredientExpenseType,
} from './economy';

export type EconomyScenarioId = 'casual' | 'average' | 'efficient' | 'optimised';

export interface EconomyScenarioProfile {
  readonly id: EconomyScenarioId;
  readonly label: string;
  /** Base real-world seconds to prepare a manual order (before helper & tool speedups). */
  readonly baseSecondsPerOrder: number;
  /** Extra base seconds for doorway/dialogue transition per customer. */
  readonly baseTurnaroundSeconds: number;
  /** Fraction of orders served perfectly [0..1]. */
  readonly perfectRate: number;
  /** Fraction of orders served as Good [0..1] (remainder are Needs Work). */
  readonly goodRate: number;
  /** Probability of finishing while customer is in happy vs waiting patience tier. */
  readonly happyPatienceRate: number;
  /** Whether the player actively tends the Kitchen Garden once unlocked on Day 10. */
  readonly usesGarden: boolean;
  /** Whether the player claims MyPad daily goals and achievements. */
  readonly claimsRewards: boolean;
  /** Fraction of eligible unlocked purchases the player actively pursues (casual skips decorations/some helpers). */
  readonly buyDecorations: boolean;
  /** Keeps a small Taka safety reserve before spending on optional shop items. */
  readonly safetyCashBuffer: number;
  /** Deterministic RNG seed. */
  readonly seed: number;
}

export const ECONOMY_SCENARIO_PROFILES: Readonly<
  Record<EconomyScenarioId, EconomyScenarioProfile>
> = {
  casual: {
    id: 'casual',
    label: 'Scenario A · Casual Player',
    baseSecondsPerOrder: 27,
    baseTurnaroundSeconds: 5.5,
    perfectRate: 0.65,
    goodRate: 0.25,
    happyPatienceRate: 0.55,
    usesGarden: false,
    claimsRewards: true,
    buyDecorations: false,
    safetyCashBuffer: 15,
    seed: 101,
  },
  average: {
    id: 'average',
    label: 'Scenario B · Average Player',
    baseSecondsPerOrder: 21,
    baseTurnaroundSeconds: 4.5,
    perfectRate: 0.82,
    goodRate: 0.14,
    happyPatienceRate: 0.72,
    usesGarden: true,
    claimsRewards: true,
    buyDecorations: true,
    safetyCashBuffer: 15,
    seed: 202,
  },
  efficient: {
    id: 'efficient',
    label: 'Scenario C · Efficient Player',
    baseSecondsPerOrder: 16.5,
    baseTurnaroundSeconds: 3.5,
    perfectRate: 0.92,
    goodRate: 0.06,
    happyPatienceRate: 0.88,
    usesGarden: true,
    claimsRewards: true,
    buyDecorations: true,
    safetyCashBuffer: 15,
    seed: 303,
  },
  optimised: {
    id: 'optimised',
    label: 'Scenario D · Highly Optimised Player',
    baseSecondsPerOrder: 13.5,
    baseTurnaroundSeconds: 2.8,
    perfectRate: 0.98,
    goodRate: 0.02,
    happyPatienceRate: 0.96,
    usesGarden: true,
    claimsRewards: true,
    buyDecorations: true,
    safetyCashBuffer: 15,
    seed: 404,
  },
};

export interface SimulatedDayLog {
  readonly dayNumber: number;
  readonly openingBalance: number;
  readonly salesTotal: number;
  readonly tipsTotal: number;
  readonly rewardsTotal: number;
  readonly refundsTotal: number;
  readonly grossIngredientCosts: number;
  readonly gardenSavings: number;
  readonly netIngredientCosts: number;
  readonly operatingExpenses: number;
  readonly netProfit: number;
  readonly shopSpend: number;
  readonly repairSpend: number;
  readonly gardenSpend: number;
  readonly purchasesMade: readonly string[];
  readonly closingBalance: number;
  readonly customersServed: number;
  readonly successfulOrders: number;
  readonly incorrectOrders: number;
  readonly ownedCatalogValue: number;
  readonly remainingCatalogCost: number;
  readonly catalogCompletionPercent: number;
}

export interface EconomySimulationReport {
  readonly scenario: EconomyScenarioProfile;
  readonly daysSimulated: number;
  readonly totalCatalogCost: number;
  readonly days: readonly SimulatedDayLog[];
  readonly summary: {
    readonly earlyAvgNetProfit: number; // Days 1–4
    readonly midAvgNetProfit: number; // Days 5–14
    readonly lateAvgNetProfit: number; // Days 15–30
    readonly day7ClosingBalance: number;
    readonly day7CatalogPercent: number;
    readonly day15ClosingBalance: number;
    readonly day15CatalogPercent: number;
    readonly day15CumulativeEarned: number;
    readonly day30ClosingBalance: number;
    readonly day30CatalogPercent: number;
    readonly finalClosingBalance: number;
    readonly finalCatalogPercent: number;
    readonly totalPurchasesCount: number;
    readonly totalGardenSavings: number;
    readonly totalGardenSpend: number;
    readonly totalRepairSpend: number;
    readonly everNegativeBalance: boolean;
    readonly minBalanceSeen: number;
    readonly firstPurchaseDay: number | null;
    readonly doiUnlockedDay: number | null;
  };
}

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Total Taka required to purchase EVERY permanent catalog item in the game
 * (Ingredients + Helpers + Upgrade Tiers + Decorations + Garden Bed Expansions).
 */
export function computeTotalPermanentCatalogCost(): number {
  const ingredients = INGREDIENT_CATALOG.filter(
    (item) => item.playable && !item.starterUnlocked,
  ).reduce((sum, item) => sum + item.unlockCost, 0);

  const helpers = HELPER_CATALOG.reduce((sum, item) => sum + item.cost, 0);

  const upgrades = UPGRADE_CATALOG.reduce(
    (sum, item) => sum + item.levels.reduce((s, t) => s + t.cost, 0),
    0,
  );

  const decorations = DECORATION_CATALOG.filter((item) => !item.isDefault).reduce(
    (sum, item) => sum + item.cost,
    0,
  );

  const gardenBeds = GARDEN_BED_EXPANSIONS.reduce((sum, item) => sum + item.cost, 0);

  return roundCurrency(ingredients + helpers + upgrades + decorations + gardenBeds);
}

function computeOwnedCatalogValue(
  shopProgress: ShopProgressState,
  gardenProgress: GardenProgressState,
): number {
  let owned = 0;

  for (const item of INGREDIENT_CATALOG) {
    if (
      item.playable &&
      !item.starterUnlocked &&
      shopProgress.unlockedIngredients.includes(item.id as PlayableIngredientId)
    ) {
      owned += item.unlockCost;
    }
  }
  for (const helper of HELPER_CATALOG) {
    if (isHelperOwned(shopProgress, helper.id)) {
      owned += helper.cost;
    }
  }
  for (const upg of UPGRADE_CATALOG) {
    const lvl = shopProgress.upgradeLevels[upg.id] ?? 0;
    for (const tier of upg.levels) {
      if (tier.level <= lvl) {
        owned += tier.cost;
      }
    }
  }
  for (const deco of DECORATION_CATALOG) {
    if (!deco.isDefault && shopProgress.ownedDecorations.includes(deco.id)) {
      owned += deco.cost;
    }
  }
  for (const bed of GARDEN_BED_EXPANSIONS) {
    if (gardenProgress.unlockedBedCount >= bed.targetBedCount) {
      owned += bed.cost;
    }
  }
  return roundCurrency(owned);
}

/**
 * Builds a real PlateState matching the order spec at the desired accuracy tier
 * and returns the exact real ingredient usage actions consumed while making it.
 */
function buildSimulatedPlateAndExpenses(
  spec: FuchkaOrderSpec,
  quality: 'perfect' | 'good' | 'needs_work',
): {
  readonly plate: PlateState;
  readonly expenses: readonly {
    readonly ingredient: IngredientExpenseType;
    readonly usageContext: 'shell' | 'platter' | 'pour' | 'infusion';
    readonly quantity?: number;
  }[];
} {
  const expenses: {
    ingredient: IngredientExpenseType;
    usageContext: 'shell' | 'platter' | 'pour' | 'infusion';
    quantity?: number;
  }[] = [];

  const isDoi = spec.dish === 'doi_fuchka';
  const basePlate = createEmptyPlateState(spec.dish);
  const chiliTarget =
    spec.spiceLevel === 'spicy' ? 2 : spec.spiceLevel === 'medium' ? 1 : 0;

  const pieceCount =
    quality === 'needs_work' ? Math.max(1, spec.pieceCount - 2) : spec.pieceCount;

  const slots = basePlate.slots.map((slot, idx) => {
    if (idx >= pieceCount) return slot;
    expenses.push({ ingredient: 'shell', usageContext: 'shell' });
    expenses.push({ ingredient: 'aloo_chola', usageContext: 'shell' });

    if (isDoi) {
      return {
        ...slot,
        stage: 'filled' as const,
      };
    }

    const includeOnion =
      quality === 'good' && spec.includeOnion ? false : spec.includeOnion;
    const includeCilantro =
      quality === 'good' && !spec.includeOnion && spec.includeCilantro
        ? false
        : spec.includeCilantro;
    const actualChili =
      quality === 'good' && !spec.includeOnion && !spec.includeCilantro
        ? chiliTarget === 0
          ? 1
          : chiliTarget - 1
        : quality === 'needs_work'
          ? 0
          : chiliTarget;

    if (includeOnion) expenses.push({ ingredient: 'onion', usageContext: 'shell' });
    if (includeCilantro) {
      expenses.push({ ingredient: 'cilantro', usageContext: 'shell' });
    }
    for (let c = 0; c < actualChili; c += 1) {
      expenses.push({ ingredient: 'chili', usageContext: 'shell' });
    }
    if (spec.includeBhajaMasala) {
      expenses.push({ ingredient: 'bhaja_masala', usageContext: 'shell' });
    }
    if (spec.includeBlackSalt) {
      expenses.push({ ingredient: 'black_salt', usageContext: 'shell' });
    }
    if (spec.includeEgg && quality !== 'needs_work') {
      expenses.push({ ingredient: 'boiled_egg', usageContext: 'shell' });
    }
    if (spec.includeMustardOil && quality !== 'needs_work') {
      expenses.push({ ingredient: 'mustard_oil', usageContext: 'shell' });
    }
    if (spec.includeNagaChili && quality !== 'needs_work') {
      expenses.push({ ingredient: 'naga_chili', usageContext: 'shell' });
    }

    return {
      ...slot,
      stage: 'filled' as const,
      hasOnion: includeOnion,
      hasCilantro: includeCilantro,
      chiliLevel: actualChili as 0 | 1 | 2,
      hasBhajaMasala: Boolean(spec.includeBhajaMasala),
      hasBlackSalt: Boolean(spec.includeBlackSalt),
      hasEgg: Boolean(spec.includeEgg) && quality !== 'needs_work',
      hasMustardOil: Boolean(spec.includeMustardOil) && quality !== 'needs_work',
      hasNagaChili: Boolean(spec.includeNagaChili) && quality !== 'needs_work',
    };
  });

  if (isDoi) {
    const doiLevel: 0 | 1 | 2 =
      quality === 'needs_work' ? 0 : spec.doiLevel === 'extra' ? 2 : 1;
    const chutneyLevel: 0 | 1 | 2 =
      quality === 'needs_work' ? 0 : spec.chutneyLevel === 'extra' ? 2 : 1;
    for (let d = 0; d < doiLevel; d += 1) {
      expenses.push({ ingredient: 'sweet_yogurt', usageContext: 'pour' });
    }
    for (let ch = 0; ch < chutneyLevel; ch += 1) {
      expenses.push({ ingredient: 'tamarind_chutney', usageContext: 'pour' });
    }

    const includeOnion =
      quality === 'good' && spec.includeOnion ? false : spec.includeOnion;
    const includeCilantro =
      quality === 'good' && !spec.includeOnion && spec.includeCilantro
        ? false
        : spec.includeCilantro;
    const actualChili =
      quality === 'good' && !spec.includeOnion && !spec.includeCilantro
        ? chiliTarget === 0
          ? 1
          : chiliTarget - 1
        : quality === 'needs_work'
          ? 0
          : chiliTarget;

    if (includeOnion) expenses.push({ ingredient: 'onion', usageContext: 'platter' });
    if (includeCilantro) {
      expenses.push({ ingredient: 'cilantro', usageContext: 'platter' });
    }
    for (let c = 0; c < actualChili; c += 1) {
      expenses.push({ ingredient: 'chili', usageContext: 'platter' });
    }
    if (spec.includeBhajaMasala) {
      expenses.push({ ingredient: 'bhaja_masala', usageContext: 'platter' });
    }
    if (spec.includeBlackSalt) {
      expenses.push({ ingredient: 'black_salt', usageContext: 'platter' });
    }
    if (spec.includeSev && quality !== 'needs_work') {
      expenses.push({ ingredient: 'sev_bhujia', usageContext: 'platter' });
    }
    if (spec.includeCucumber && quality !== 'needs_work') {
      expenses.push({ ingredient: 'crisp_cucumber', usageContext: 'platter' });
    }

    return {
      plate: {
        ...basePlate,
        hasPlate: true,
        slots,
        doiLevel,
        chutneyLevel,
        platterToppings: {
          hasOnion: includeOnion,
          hasCilantro: includeCilantro,
          chiliLevel: actualChili as 0 | 1 | 2,
          hasSev: Boolean(spec.includeSev) && quality !== 'needs_work',
          hasCucumber: Boolean(spec.includeCucumber) && quality !== 'needs_work',
          hasBhajaMasala: Boolean(spec.includeBhajaMasala),
          hasBlackSalt: Boolean(spec.includeBlackSalt),
        },
      },
      expenses,
    };
  }

  const tokLevel: 0 | 1 | 2 =
    quality === 'needs_work' ? 0 : spec.tokLevel === 'extra' ? 2 : 1;
  for (let t = 0; t < tokLevel; t += 1) {
    expenses.push({ ingredient: 'tok_pour', usageContext: 'pour' });
  }
  const hasLime = Boolean(spec.includeLime) && tokLevel >= 1 && quality !== 'needs_work';
  const hasMint = Boolean(spec.includeMint) && tokLevel >= 1 && quality !== 'needs_work';
  const hasKhejurGur =
    Boolean(spec.includeKhejurGur) && tokLevel >= 1 && quality !== 'needs_work';
  if (hasLime) expenses.push({ ingredient: 'lime', usageContext: 'infusion' });
  if (hasMint) expenses.push({ ingredient: 'fresh_mint', usageContext: 'infusion' });
  if (hasKhejurGur) {
    expenses.push({ ingredient: 'khejur_gur', usageContext: 'infusion' });
  }

  return {
    plate: {
      ...basePlate,
      hasPlate: true,
      slots,
      tokLevel,
      tokAdditions: {
        hasLime,
        hasMint,
        hasKhejurGur,
      },
    },
    expenses,
  };
}

/**
 * Runs a full multi-day simulation using the real Good Fuchka, Great Fuchka
 * order spawner, recipe evaluator, ingredient/garden cost ledger, shop purchase
 * engine, equipment wear/repairs, and MyPad goals/achievements.
 */
export function simulateEconomyRun(
  scenarioOrId: EconomyScenarioId | EconomyScenarioProfile,
  daysToSimulate = 60,
): EconomySimulationReport {
  const scenario =
    typeof scenarioOrId === 'string'
      ? ECONOMY_SCENARIO_PROFILES[scenarioOrId]
      : scenarioOrId;
  const rng = createSeededRandom(scenario.seed);
  const totalCatalogCost = computeTotalPermanentCatalogCost();

  let money = STARTING_BALANCE;
  let shopProgress = createInitialShopProgress();
  let gardenProgress = createInitialGardenState(1);
  let mypadProgress = createInitialMyPadProgress(1, 0);
  let customerRecords: Record<string, CustomerVisitRecord> = {};
  let recentCustomerIds: string[] = [];
  let orderIdCounter = 0;

  const dayLogs: SimulatedDayLog[] = [];
  let everNegativeBalance = false;
  let minBalanceSeen = money;
  let firstPurchaseDay: number | null = null;
  let doiUnlockedDay: number | null = null;
  let totalPurchasesCount = 0;
  let totalGardenSavings = 0;
  let totalGardenSpend = 0;
  let totalRepairSpend = 0;
  let cumulativeNetProfit = 0;

  // Strategic purchase order mimicking real players across casual → optimised play
  const purchasePriorities: readonly (
    | { kind: 'ingredient'; id: PlayableIngredientId }
    | { kind: 'upgrade'; id: UpgradeId; targetLevel: number }
    | { kind: 'helper'; id: HelperId }
    | { kind: 'garden_bed'; targetBedCount: 3 | 4 }
    | { kind: 'decoration'; id: DecorationId }
  )[] = [
    { kind: 'ingredient', id: 'bhaja_masala' },
    { kind: 'ingredient', id: 'black_salt' },
    { kind: 'upgrade', id: 'ingredient_storage', targetLevel: 1 },
    { kind: 'upgrade', id: 'customer_service', targetLevel: 1 },
    { kind: 'ingredient', id: 'boiled_egg' },
    { kind: 'upgrade', id: 'serving_counter', targetLevel: 1 },
    { kind: 'upgrade', id: 'extended_hours', targetLevel: 1 },
    { kind: 'ingredient', id: 'mustard_oil' },
    { kind: 'ingredient', id: 'lime' },
    { kind: 'upgrade', id: 'prep_station', targetLevel: 1 },
    { kind: 'decoration', id: 'counter_brass_tip_jar' },
    { kind: 'upgrade', id: 'filling_dispenser', targetLevel: 1 },
    { kind: 'helper', id: 'onion_helper' },
    { kind: 'ingredient', id: 'fresh_mint' },
    { kind: 'ingredient', id: 'sweet_yogurt' },
    { kind: 'upgrade', id: 'customer_capacity', targetLevel: 1 },
    { kind: 'helper', id: 'cilantro_helper' },
    { kind: 'ingredient', id: 'khejur_gur' },
    { kind: 'ingredient', id: 'sev_bhujia' },
    { kind: 'ingredient', id: 'crisp_cucumber' },
    { kind: 'garden_bed', targetBedCount: 3 },
    { kind: 'upgrade', id: 'ingredient_storage', targetLevel: 2 },
    { kind: 'helper', id: 'chili_helper' },
    { kind: 'ingredient', id: 'naga_chili' },
    { kind: 'upgrade', id: 'customer_service', targetLevel: 2 },
    { kind: 'decoration', id: 'interior_rickshaw_frame' },
    { kind: 'helper', id: 'tok_pour_helper' },
    { kind: 'upgrade', id: 'serving_counter', targetLevel: 2 },
    { kind: 'helper', id: 'shell_prep_helper' },
    { kind: 'upgrade', id: 'prep_station', targetLevel: 2 },
    { kind: 'helper', id: 'doi_application_helper' },
    { kind: 'upgrade', id: 'extended_hours', targetLevel: 2 },
    { kind: 'helper', id: 'aloo_chola_helper' },
    { kind: 'garden_bed', targetBedCount: 4 },
    { kind: 'upgrade', id: 'filling_dispenser', targetLevel: 2 },
    { kind: 'upgrade', id: 'customer_capacity', targetLevel: 2 },
    { kind: 'helper', id: 'boiled_egg_helper' },
    { kind: 'helper', id: 'sev_bhujia_helper' },
    { kind: 'helper', id: 'crisp_cucumber_helper' },
    { kind: 'upgrade', id: 'ingredient_storage', targetLevel: 3 },
    { kind: 'upgrade', id: 'customer_service', targetLevel: 3 },
    { kind: 'upgrade', id: 'extended_hours', targetLevel: 3 },
    // Remaining cosmetics
    ...DECORATION_CATALOG.filter(
      (d) =>
        !d.isDefault &&
        d.id !== 'counter_brass_tip_jar' &&
        d.id !== 'interior_rickshaw_frame',
    ).map((d) => ({ kind: 'decoration' as const, id: d.id })),
  ];

  for (let day = 1; day <= daysToSimulate; day += 1) {
    if (day > 1) {
      gardenProgress = advanceGardenGrowthForNewDay(gardenProgress, day);
    } else {
      gardenProgress = syncGardenUnlockForDay(gardenProgress, day);
    }
    mypadProgress = ensureDailyGoalsForDay(mypadProgress, day);

    let gardenSpendToday = 0;

    // Morning garden care (optional, Day 10+)
    if (scenario.usesGarden && gardenProgress.unlocked) {
      // Harvest all ready beds
      for (let i = 0; i < gardenProgress.unlockedBedCount; i += 1) {
        const bed = gardenProgress.beds[i];
        if (bed && getGardenBedStage(bed) === 'ready') {
          gardenProgress = harvestGardenBed(gardenProgress, i).garden;
        }
      }
      // Plant empty beds with highest-need unlocked crops (prioritizing low-stock staples)
      const preferredCrops: GardenCropId[] = [
        'cilantro',
        'onion',
        'chili',
        'fresh_mint',
        'crisp_cucumber',
        'lime',
      ];
      for (let i = 0; i < gardenProgress.unlockedBedCount; i += 1) {
        const bed = gardenProgress.beds[i];
        if (!bed || getGardenBedStage(bed) !== 'empty') continue;
        const unlockedCrops = preferredCrops.filter((cropId) =>
          isCropUnlockedInGarden(cropId, shopProgress.unlockedIngredients),
        );
        if (unlockedCrops.length === 0) continue;
        // Pick the crop with the fewest currently banked free portions (weighting daily staples)
        const chosenCrop = unlockedCrops.reduce((best, candidate) => {
          const score = (id: GardenCropId) => {
            const credits = gardenProgress.credits[id] ?? 0;
            const isStaple = id === 'cilantro' || id === 'onion' || id === 'chili';
            return isStaple ? credits / 30 : credits / 6;
          };
          return score(candidate) < score(best) ? candidate : best;
        }, unlockedCrops[0]!);
        if ((gardenProgress.seedInventory[chosenCrop] ?? 0) <= 0) {
          if (money - 5 < scenario.safetyCashBuffer) continue;
          const buyRes = purchaseSeedPack(
            money,
            gardenProgress,
            chosenCrop,
            shopProgress.unlockedIngredients,
          );
          if (buyRes.ok) {
            gardenSpendToday = roundCurrency(gardenSpendToday + (money - buyRes.money));
            money = buyRes.money;
            gardenProgress = buyRes.garden;
          }
        }
        if ((gardenProgress.seedInventory[chosenCrop] ?? 0) > 0) {
          gardenProgress = plantSeedInBed(
            gardenProgress,
            i,
            chosenCrop,
            shopProgress.unlockedIngredients,
            day,
          ).garden;
        }
      }
    }

    const openingBalance = money;
    let dailyStats = createInitialDailyStats(day, openingBalance);
    const modifiers = computeUpgradeModifiers(
      shopProgress.upgradeLevels,
      shopProgress.equipment,
    );

    // Compute realistic shift duration in real seconds from real dayClock config
    const closeMinutes = getEffectiveCloseMinutes(modifiers.extraShiftMinutes);
    const shiftGameMinutes = closeMinutes - DAY_CLOCK_CONFIG.OPEN_MINUTES;
    const totalRealSeconds = shiftGameMinutes / DAY_CLOCK_CONFIG.MINUTES_PER_REAL_SECOND;

    // Helpers & precision prep tools speed up real-world order completion realistically
    const ownedHelperCount = (shopProgress.ownedHelpers ?? []).length;
    const helperSpeedFactor = Math.max(0.62, 1 - ownedHelperCount * 0.045);
    const prepSecondsPerOrder = Math.max(
      6.5,
      scenario.baseSecondsPerOrder * modifiers.prepSpeedMultiplier * helperSpeedFactor,
    );
    const turnaroundSeconds =
      scenario.baseTurnaroundSeconds * modifiers.doorwayTurnaroundMultiplier;
    const cycleSeconds = prepSecondsPerOrder + turnaroundSeconds;

    let elapsedSeconds = 0;
    const todayCustomerIds: string[] = [];
    while (elapsedSeconds < totalRealSeconds) {
      orderIdCounter += 1;
      const order = spawnNextCustomerOrder({
        orderId: orderIdCounter,
        dayNumber: day,
        recentCustomerIds,
        todayCustomerIds,
        visitRecords: customerRecords,
        forceCustomerId: day === 1 && orderIdCounter === 1 ? 'FACE_001' : undefined,
        unlockedIngredients: shopProgress.unlockedIngredients,
        foodieSpawnBonus: modifiers.foodieSpawnBonus,
        random: rng,
      });
      todayCustomerIds.push(order.customerId);

      const rollQuality = rng();
      const quality: 'perfect' | 'good' | 'needs_work' =
        rollQuality < scenario.perfectRate
          ? 'perfect'
          : rollQuality < scenario.perfectRate + scenario.goodRate
            ? 'good'
            : 'needs_work';

      const patienceTier: PatienceTier =
        rng() < Math.min(0.98, scenario.happyPatienceRate / modifiers.patienceDecayMultiplier)
          ? 'happy'
          : 'waiting';

      const { plate, expenses } = buildSimulatedPlateAndExpenses(order.spec, quality);

      // Deduct real ingredient costs & apply real garden credits
      for (const exp of expenses) {
        const extraMult =
          exp.ingredient === 'aloo_chola' ? modifiers.fillingCostMultiplier : 1;
        const totalMult = modifiers.ingredientCostMultiplier * extraMult;
        const units = getIngredientUsageUnits(
          exp.ingredient,
          exp.usageContext,
          exp.quantity,
        );
        const unitCost = getIngredientUnitCost(exp.ingredient, totalMult);
        const consumption = consumeGardenCreditsForUsage(
          gardenProgress,
          exp.ingredient,
          units,
          unitCost,
        );
        gardenProgress = consumption.garden;
        money = roundCurrency(money - consumption.chargedCost);
        dailyStats = recordIngredientUsageBreakdown(dailyStats, {
          grossCost: consumption.grossCost,
          savedCost: consumption.savedCost,
          chargedCost: consumption.chargedCost,
          gardenUnitsUsed: consumption.gardenUnitsUsed,
        });
      }

      if (money < minBalanceSeen) minBalanceSeen = money;
      if (money < 0) everNegativeBalance = true;

      // Evaluate order with real recipeEvaluator
      const evaluation = evaluateFuchkaPlate(
        plate,
        order.spec,
        order.customerName,
        order.id,
        order.customerId,
        patienceTier,
        {
          fillingBonusPerPlate: modifiers.fillingBonusPerPlate,
          tipBonusRatio: modifiers.tipBonusRatio,
        },
      );

      money = roundCurrency(money + evaluation.totalPayout);
      dailyStats = recordOrderOutcome(dailyStats, evaluation);
      customerRecords = recordCustomerVisit(
        customerRecords,
        order.customerId,
        evaluation.tier,
        day,
        evaluation.accuracyPercent,
        order.summary,
      );
      recentCustomerIds = [...recentCustomerIds.slice(-13), order.customerId];
      mypadProgress = recordCompletedOrderInMyPad({
        mypad: mypadProgress,
        dayNumber: day,
        order,
        evaluation,
        patienceTier,
        dailyStats,
        customerRecords,
        shopProgress,
      });

      // Slight variation by dish complexity
      const complexityTime =
        order.spec.dish === 'doi_fuchka'
          ? 1.1
          : 0.92 + (order.spec.pieceCount - 3) * 0.05;
      elapsedSeconds += cycleSeconds * complexityTime;
    }

    // Claim completed Daily Goals during shift (reconciles into dailyStats.rewardsTotal)
    if (scenario.claimsRewards) {
      for (const goal of mypadProgress.dailyGoals) {
        if (goal.completed && !goal.claimed) {
          const claim = claimDailyGoalReward(money, mypadProgress, goal.id);
          if (claim.ok) {
            money = claim.money;
            mypadProgress = claim.mypad;
            dailyStats = recordRewardIncome(dailyStats, claim.rewardAmount);
          }
        }
      }
    }

    // Settle day-end operating rent
    const settled = settleDayOperatingExpenses(dailyStats, DAILY_OPERATING_RENT);
    dailyStats = settled.stats;
    money = roundCurrency(money - settled.rentDeducted);
    if (money < minBalanceSeen) minBalanceSeen = money;
    if (money < 0) everNegativeBalance = true;

    const receipt = getDayReceiptSummary(dailyStats, money);
    cumulativeNetProfit = roundCurrency(cumulativeNetProfit + receipt.netProfit);
    totalGardenSavings = roundCurrency(totalGardenSavings + receipt.gardenSavings);

    // Apply daily equipment wear & record day settled in MyPad
    shopProgress = {
      ...shopProgress,
      equipment: applyDailyEquipmentWear(shopProgress.equipment, dailyStats),
    };
    mypadProgress = recordDaySettledInMyPad({
      mypad: mypadProgress,
      dayNumber: day,
      dailyStats,
      customerRecords,
      shopProgress,
    });

    // Claim completed achievements after-hours
    if (scenario.claimsRewards) {
      for (const achId of Object.keys(mypadProgress.completedAchievementDays)) {
        if (!mypadProgress.claimedAchievementIds.includes(achId)) {
          const claim = claimAchievementReward(money, mypadProgress, achId);
          if (claim.ok) {
            money = claim.money;
            mypadProgress = claim.mypad;
          }
        }
      }
    }

    // After-hours repairs first so equipment penalties don't linger
    let repairSpendToday = 0;
    const brokenUnits = getEquipmentNeedingRepair(shopProgress.equipment);
    for (const unit of brokenUnits) {
      const rep = repairEquipment(money, shopProgress, unit.id, day);
      if (rep.ok) {
        repairSpendToday = roundCurrency(repairSpendToday + (money - rep.money));
        money = rep.money;
        shopProgress = rep.shopProgress;
      }
    }
    totalRepairSpend = roundCurrency(totalRepairSpend + repairSpendToday);

    // After-hours strategic purchases
    let shopSpendToday = 0;
    const purchasesMade: string[] = [];

    for (const candidate of purchasePriorities) {
      if (candidate.kind === 'decoration' && !scenario.buyDecorations) continue;
      if (candidate.kind === 'garden_bed' && !scenario.usesGarden) continue;

      if (candidate.kind === 'ingredient') {
        if (shopProgress.unlockedIngredients.includes(candidate.id)) continue;
        const def = INGREDIENT_CATALOG.find((i) => i.id === candidate.id);
        if (!def) continue;
        if (
          !isUnlockRequirementMet(
            def.unlockRequirement,
            day,
            shopProgress.unlockedIngredients,
          )
        ) {
          continue;
        }
        if (money - def.unlockCost < scenario.safetyCashBuffer) break;
        const res = purchaseIngredient(money, shopProgress, candidate.id, day);
        if (res.ok) {
          shopSpendToday = roundCurrency(shopSpendToday + (money - res.money));
          money = res.money;
          shopProgress = res.shopProgress;
          purchasesMade.push(`Ingredient:${def.name}`);
          if (candidate.id === 'sweet_yogurt' && doiUnlockedDay === null) {
            doiUnlockedDay = day;
          }
        }
      } else if (candidate.kind === 'upgrade') {
        const curLvl = shopProgress.upgradeLevels[candidate.id] ?? 0;
        if (curLvl >= candidate.targetLevel) continue;
        const def = UPGRADE_CATALOG.find((u) => u.id === candidate.id);
        const nextTier = getNextUpgradeTier(candidate.id, curLvl);
        if (!def || !nextTier) continue;
        if (
          !isUnlockRequirementMet(
            def.unlockRequirement,
            day,
            shopProgress.unlockedIngredients,
          )
        ) {
          continue;
        }
        if (money - nextTier.cost < scenario.safetyCashBuffer) break;
        const res = purchaseUpgrade(money, shopProgress, candidate.id, day);
        if (res.ok) {
          shopSpendToday = roundCurrency(shopSpendToday + (money - res.money));
          money = res.money;
          shopProgress = res.shopProgress;
          purchasesMade.push(`Upgrade:${def.name} Lv.${nextTier.level}`);
        }
      } else if (candidate.kind === 'helper') {
        if (isHelperOwned(shopProgress, candidate.id)) continue;
        const def = HELPER_CATALOG.find((h) => h.id === candidate.id);
        if (!def) continue;
        if (
          !isUnlockRequirementMet(
            def.unlockRequirement,
            day,
            shopProgress.unlockedIngredients,
          )
        ) {
          continue;
        }
        if (money - def.cost < scenario.safetyCashBuffer) break;
        const res = purchaseHelper(money, shopProgress, candidate.id, day);
        if (res.ok) {
          shopSpendToday = roundCurrency(shopSpendToday + (money - res.money));
          money = res.money;
          shopProgress = res.shopProgress;
          purchasesMade.push(`Helper:${def.name}`);
        }
      } else if (candidate.kind === 'garden_bed') {
        if (!gardenProgress.unlocked) continue;
        if (gardenProgress.unlockedBedCount >= candidate.targetBedCount) continue;
        const nextBed = getNextBedExpansion(gardenProgress.unlockedBedCount);
        if (!nextBed || nextBed.targetBedCount !== candidate.targetBedCount) continue;
        if (money - nextBed.cost < scenario.safetyCashBuffer) break;
        const res = purchaseGardenBedExpansion(money, gardenProgress);
        if (res.ok) {
          gardenSpendToday = roundCurrency(gardenSpendToday + (money - res.money));
          money = res.money;
          gardenProgress = res.garden;
          purchasesMade.push(`Garden:${nextBed.title}`);
        }
      } else if (candidate.kind === 'decoration') {
        if (shopProgress.ownedDecorations.includes(candidate.id)) continue;
        const def = DECORATION_CATALOG.find((d) => d.id === candidate.id);
        if (!def) continue;
        if (
          !isUnlockRequirementMet(
            def.unlockRequirement,
            day,
            shopProgress.unlockedIngredients,
          )
        ) {
          continue;
        }
        if (money - def.cost < scenario.safetyCashBuffer) break;
        const res = purchaseDecoration(money, shopProgress, candidate.id, day);
        if (res.ok) {
          shopSpendToday = roundCurrency(shopSpendToday + (money - res.money));
          money = res.money;
          shopProgress = res.shopProgress;
          purchasesMade.push(`Decor:${def.name}`);
        }
      }
    }

    totalGardenSpend = roundCurrency(totalGardenSpend + gardenSpendToday);
    if (purchasesMade.length > 0) {
      totalPurchasesCount += purchasesMade.length;
      if (firstPurchaseDay === null) firstPurchaseDay = day;
      mypadProgress = evaluateAchievementCompletions(
        mypadProgress,
        {
          lifetimeStats: mypadProgress.lifetimeStats,
          customerRecords,
          shopProgress,
        },
        day,
      );
    }

    const ownedCatalogValue = computeOwnedCatalogValue(shopProgress, gardenProgress);
    const remainingCatalogCost = roundCurrency(
      Math.max(0, totalCatalogCost - ownedCatalogValue),
    );
    const catalogCompletionPercent = Math.round(
      (ownedCatalogValue / Math.max(1, totalCatalogCost)) * 1000,
    ) / 10;

    dayLogs.push({
      dayNumber: day,
      openingBalance,
      salesTotal: receipt.salesTotal,
      tipsTotal: receipt.tipsTotal,
      rewardsTotal: receipt.rewardsTotal,
      refundsTotal: receipt.refundsTotal,
      grossIngredientCosts: receipt.grossIngredientCosts,
      gardenSavings: receipt.gardenSavings,
      netIngredientCosts: receipt.ingredientCosts,
      operatingExpenses: receipt.operatingExpenses,
      netProfit: receipt.netProfit,
      shopSpend: shopSpendToday,
      repairSpend: repairSpendToday,
      gardenSpend: gardenSpendToday,
      purchasesMade,
      closingBalance: money,
      customersServed: receipt.customersServed,
      successfulOrders: receipt.successfulOrders,
      incorrectOrders: receipt.completedOrders - receipt.successfulOrders,
      ownedCatalogValue,
      remainingCatalogCost,
      catalogCompletionPercent,
    });
  }

  const avgRange = (startDay: number, endDay: number): number => {
    const slice = dayLogs.filter(
      (d) => d.dayNumber >= startDay && d.dayNumber <= endDay,
    );
    if (slice.length === 0) return 0;
    return roundCurrency(
      slice.reduce((sum, d) => sum + d.netProfit, 0) / slice.length,
    );
  };

  const day7 = dayLogs[Math.min(6, dayLogs.length - 1)]!;
  const day15 = dayLogs[Math.min(14, dayLogs.length - 1)]!;
  const day30 = dayLogs[Math.min(29, dayLogs.length - 1)]!;
  const finalDay = dayLogs[dayLogs.length - 1]!;
  const day15Earned = roundCurrency(
    dayLogs.slice(0, 15).reduce((sum, d) => sum + d.netProfit, 0),
  );

  return {
    scenario,
    daysSimulated: daysToSimulate,
    totalCatalogCost,
    days: dayLogs,
    summary: {
      earlyAvgNetProfit: avgRange(1, 4),
      midAvgNetProfit: avgRange(5, 14),
      lateAvgNetProfit: avgRange(15, 30),
      day7ClosingBalance: day7.closingBalance,
      day7CatalogPercent: day7.catalogCompletionPercent,
      day15ClosingBalance: day15.closingBalance,
      day15CatalogPercent: day15.catalogCompletionPercent,
      day15CumulativeEarned: day15Earned,
      day30ClosingBalance: day30.closingBalance,
      day30CatalogPercent: day30.catalogCompletionPercent,
      finalClosingBalance: finalDay.closingBalance,
      finalCatalogPercent: finalDay.catalogCompletionPercent,
      totalPurchasesCount,
      totalGardenSavings,
      totalGardenSpend,
      totalRepairSpend,
      everNegativeBalance,
      minBalanceSeen,
      firstPurchaseDay,
      doiUnlockedDay,
    },
  };
}

export function runAllEconomyScenarios(
  daysToSimulate = 60,
): readonly EconomySimulationReport[] {
  return (
    ['casual', 'average', 'efficient', 'optimised'] as const
  ).map((id) => simulateEconomyRun(id, daysToSimulate));
}
