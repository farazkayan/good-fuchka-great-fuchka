import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOrderMenuPrice,
  calculateOrderTip,
  fromPaisa,
  GARDEN_ECONOMY_CONFIG,
  inspectDeliveredMenuAddons,
  MENU_PRICING_CONFIG,
  REBALANCED_INGREDIENT_COSTS,
  TIP_ECONOMY_CONFIG,
  toPaisa,
} from './economyConfig';
import {
  calculateNetProfit,
  DAILY_OPERATING_RENT,
  getIngredientUnitCost,
  INGREDIENT_COST_CONFIG,
  roundCurrency,
} from './economy';
import {
  createInitialDailyStats,
  getDayReceiptSummary,
  recordIngredientUsageBreakdown,
  recordOrderOutcome,
  recordRewardIncome,
  settleDayOperatingExpenses,
} from './dailyStats';
import {
  computeTotalPermanentCatalogCost,
  runAllEconomyScenarios,
} from './economySimulator';
import {
  applyGarnishToSlot,
  applyPlatterTopping,
  applySweetDoi,
  applyTamarindChutney,
  applyTokAddition,
  crackShellInSlot,
  createEmptyPlateState,
  fillShellInSlot,
  placeServingPlate,
  placeShellInSlot,
  pourTamarindTok,
} from '../prep/prepState';
import { evaluateFuchkaPlate } from '../prep/recipeEvaluator';
import type { FuchkaOrderSpec } from '../prep/recipes';
import {
  createInitialShopProgress,
  purchaseDecoration,
  purchaseHelper,
  purchaseIngredient,
  purchaseUpgrade,
} from '../shop/shopManager';
import {
  createInitialRestaurantState,
  transitionRestaurantState,
} from '../state/restaurantState';
import {
  loadSavedProgress,
  SAVE_STORAGE_KEY,
  type StorageAdapter,
} from '../state/saveStorage';
import {
  claimAchievementReward,
  claimDailyGoalReward,
  createInitialMyPadProgress,
} from '../mypad/mypadManager';

function createMemoryStorage(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
    removeItem(key: string): void {
      store.delete(key);
    },
  };
}

function buildClassicPlate(options: {
  pieces?: number;
  onion?: boolean;
  cilantro?: boolean;
  chili?: 0 | 1 | 2;
  tokLevel?: 0 | 1 | 2;
  bhajaMasala?: boolean;
  blackSalt?: boolean;
  egg?: boolean;
  mustardOil?: boolean;
  nagaChili?: boolean;
  lime?: boolean;
  mint?: boolean;
  khejurGur?: boolean;
}) {
  const pieces = options.pieces ?? 6;
  let plate = placeServingPlate(createEmptyPlateState('classic_fuchka')).state;
  for (let i = 0; i < pieces; i += 1) {
    plate = placeShellInSlot(plate, i).state;
    plate = crackShellInSlot(plate, i).state;
    plate = fillShellInSlot(plate, i).state;
    if (options.onion ?? true) plate = applyGarnishToSlot(plate, i, 'onion').state;
    if (options.cilantro ?? true) plate = applyGarnishToSlot(plate, i, 'cilantro').state;
    const chiliCount = options.chili ?? 1;
    for (let c = 0; c < chiliCount; c += 1) {
      plate = applyGarnishToSlot(plate, i, 'chili').state;
    }
    if (options.bhajaMasala) plate = applyGarnishToSlot(plate, i, 'bhaja_masala').state;
    if (options.blackSalt) plate = applyGarnishToSlot(plate, i, 'black_salt').state;
    if (options.egg) plate = applyGarnishToSlot(plate, i, 'boiled_egg').state;
    if (options.mustardOil) plate = applyGarnishToSlot(plate, i, 'mustard_oil').state;
    if (options.nagaChili) plate = applyGarnishToSlot(plate, i, 'naga_chili').state;
  }
  const tokLevel = options.tokLevel ?? 1;
  for (let t = 0; t < tokLevel; t += 1) {
    plate = pourTamarindTok(plate).state;
  }
  if (options.lime) plate = applyTokAddition(plate, 'lime').state;
  if (options.mint) plate = applyTokAddition(plate, 'fresh_mint').state;
  if (options.khejurGur) plate = applyTokAddition(plate, 'khejur_gur').state;
  return plate;
}

function buildDoiPlate(options: {
  pieces?: number;
  doiLevel?: 0 | 1 | 2;
  chutneyLevel?: 0 | 1 | 2;
  onion?: boolean;
  cilantro?: boolean;
  chili?: 0 | 1 | 2;
  sev?: boolean;
  cucumber?: boolean;
  bhajaMasala?: boolean;
  blackSalt?: boolean;
}) {
  const pieces = options.pieces ?? 6;
  let plate = placeServingPlate(createEmptyPlateState(), 'doi_fuchka').state;
  for (let i = 0; i < pieces; i += 1) {
    plate = placeShellInSlot(plate, i).state;
    plate = crackShellInSlot(plate, i).state;
    plate = fillShellInSlot(plate, i).state;
  }
  for (let d = 0; d < (options.doiLevel ?? 1); d += 1) {
    plate = applySweetDoi(plate).state;
  }
  for (let c = 0; c < (options.chutneyLevel ?? 1); c += 1) {
    plate = applyTamarindChutney(plate).state;
  }
  if (options.onion ?? true) plate = applyPlatterTopping(plate, 'onion').state;
  if (options.cilantro ?? true) plate = applyPlatterTopping(plate, 'cilantro').state;
  for (let ch = 0; ch < (options.chili ?? 1); ch += 1) {
    plate = applyPlatterTopping(plate, 'chili').state;
  }
  if (options.sev) plate = applyPlatterTopping(plate, 'sev_bhujia').state;
  if (options.cucumber) plate = applyPlatterTopping(plate, 'crisp_cucumber').state;
  if (options.bhajaMasala) plate = applyPlatterTopping(plate, 'bhaja_masala').state;
  if (options.blackSalt) plate = applyPlatterTopping(plate, 'black_salt').state;
  return plate;
}

test('fixed-point paisa arithmetic avoids floating point drift', () => {
  assert.equal(toPaisa(0.1) + toPaisa(0.2), 30);
  assert.equal(fromPaisa(toPaisa(0.1) + toPaisa(0.2)), 0.3);
  assert.equal(roundCurrency(19.995), 20);
  assert.equal(
    calculateNetProfit({
      salesTotal: 42.35,
      tipsTotal: 6.15,
      ingredientCosts: 18.4,
      operatingExpenses: 5.0,
      refundsTotal: 2.5,
      rewardsTotal: 3.0,
    }),
    25.6,
  );
});

test('menu pricing bills only delivered add-ons and never double-stacks bonuses', () => {
  const classicSpec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount: 6,
    spiceLevel: 'medium',
    tokLevel: 'extra',
    includeOnion: true,
    includeCilantro: true,
    includeEgg: true,
    includeLime: true,
    includeBhajaMasala: true,
  };

  // Plate with ALL requested extras delivered
  const completePlate = buildClassicPlate({
    pieces: 6,
    tokLevel: 2,
    egg: true,
    lime: true,
    bhajaMasala: true,
  });
  const fullDelivered = inspectDeliveredMenuAddons(completePlate, classicSpec);
  assert.equal(fullDelivered.extraTokDelivered, true);
  assert.equal(fullDelivered.boiledEggDelivered, true);
  assert.equal(fullDelivered.limeDelivered, true);
  assert.equal(fullDelivered.bhajaMasalaDelivered, true);

  const expectedFullPrice = roundCurrency(
    MENU_PRICING_CONFIG.classicBaseByPieces[6] +
      MENU_PRICING_CONFIG.extraTokSurcharge +
      MENU_PRICING_CONFIG.specialtyAddonBonuses.boiled_egg +
      MENU_PRICING_CONFIG.specialtyAddonBonuses.lime +
      MENU_PRICING_CONFIG.specialtyAddonBonuses.bhaja_masala,
  );
  assert.equal(
    calculateOrderMenuPrice({ spec: classicSpec, deliveredAddons: fullDelivered }),
    expectedFullPrice,
  );

  // Plate where Egg, Lime, Bhaja Masala, and Extra Tok were omitted
  const strippedPlate = buildClassicPlate({
    pieces: 6,
    tokLevel: 1,
    egg: false,
    lime: false,
    bhajaMasala: false,
  });
  const strippedDelivered = inspectDeliveredMenuAddons(strippedPlate, classicSpec);
  assert.equal(strippedDelivered.extraTokDelivered, false);
  assert.equal(strippedDelivered.boiledEggDelivered, false);
  assert.equal(strippedDelivered.limeDelivered, false);
  assert.equal(strippedDelivered.bhajaMasalaDelivered, false);
  assert.equal(
    calculateOrderMenuPrice({ spec: classicSpec, deliveredAddons: strippedDelivered }),
    MENU_PRICING_CONFIG.classicBaseByPieces[6],
  );

  // Doi Fuchka: omitted Sev & Cucumber & extra Doi are never billed
  const doiSpec: FuchkaOrderSpec = {
    dish: 'doi_fuchka',
    pieceCount: 6,
    spiceLevel: 'spicy',
    tokLevel: 'regular',
    doiLevel: 'extra',
    chutneyLevel: 'extra',
    includeOnion: true,
    includeCilantro: true,
    includeSev: true,
    includeCucumber: true,
  };
  const completeDoi = buildDoiPlate({
    pieces: 6,
    doiLevel: 2,
    chutneyLevel: 2,
    chili: 2,
    sev: true,
    cucumber: true,
  });
  const partialDoi = buildDoiPlate({
    pieces: 6,
    doiLevel: 1,
    chutneyLevel: 1,
    chili: 1,
    sev: false,
    cucumber: false,
  });
  const fullDoiEval = evaluateFuchkaPlate(completeDoi, doiSpec, 'Hannah', 1);
  const partialDoiEval = evaluateFuchkaPlate(partialDoi, doiSpec, 'Hannah', 2);

  assert.equal(fullDoiEval.tier, 'perfect');
  assert.ok(fullDoiEval.basePayment > partialDoiEval.basePayment);
  assert.equal(
    calculateOrderMenuPrice({
      spec: doiSpec,
      deliveredAddons: inspectDeliveredMenuAddons(partialDoi, doiSpec),
    }),
    MENU_PRICING_CONFIG.doiBaseByPieces[6],
  );
});

test('Classic Fuchka, Doi Fuchka, and every specialty add-on maintain healthy positive dish margins', () => {
  // Classic 6pc (medium, regular tok, onion + cilantro + 1x chili)
  const classic6Cost = roundCurrency(
    6 *
      (REBALANCED_INGREDIENT_COSTS.shell +
        REBALANCED_INGREDIENT_COSTS.aloo_chola +
        REBALANCED_INGREDIENT_COSTS.onion +
        REBALANCED_INGREDIENT_COSTS.cilantro +
        REBALANCED_INGREDIENT_COSTS.chili) +
      REBALANCED_INGREDIENT_COSTS.tok_pour,
  );
  const classic6Price = MENU_PRICING_CONFIG.classicBaseByPieces[6];
  const classic6MarginRatio = (classic6Price - classic6Cost) / classic6Price;
  assert.ok(
    classic6MarginRatio >= 0.35 && classic6MarginRatio <= 0.55,
    `Classic 6pc margin should be healthy 35-55%, got ${(classic6MarginRatio * 100).toFixed(1)}%`,
  );

  // Doi Fuchka 6pc (medium, regular doi & chutney, platter onion + cilantro + chili)
  const doi6Cost = roundCurrency(
    6 * (REBALANCED_INGREDIENT_COSTS.shell + REBALANCED_INGREDIENT_COSTS.aloo_chola) +
      REBALANCED_INGREDIENT_COSTS.sweet_yogurt +
      REBALANCED_INGREDIENT_COSTS.tamarind_chutney +
      3 * REBALANCED_INGREDIENT_COSTS.onion +
      3 * REBALANCED_INGREDIENT_COSTS.cilantro +
      3 * REBALANCED_INGREDIENT_COSTS.chili,
  );
  const doi6Price = MENU_PRICING_CONFIG.doiBaseByPieces[6];
  const doi6MarginRatio = (doi6Price - doi6Cost) / doi6Price;
  assert.ok(
    doi6MarginRatio >= 0.38 && doi6MarginRatio <= 0.58,
    `Doi 6pc margin should be healthy 38-58%, got ${(doi6MarginRatio * 100).toFixed(1)}%`,
  );

  // Every specialty add-on earns more menu bonus than its 6-piece ingredient cost
  const addonPairs: readonly [keyof typeof MENU_PRICING_CONFIG.specialtyAddonBonuses, number][] = [
    ['bhaja_masala', 6 * REBALANCED_INGREDIENT_COSTS.bhaja_masala],
    ['black_salt', 6 * REBALANCED_INGREDIENT_COSTS.black_salt],
    ['boiled_egg', 6 * REBALANCED_INGREDIENT_COSTS.boiled_egg],
    ['mustard_oil', 6 * REBALANCED_INGREDIENT_COSTS.mustard_oil],
    ['lime', REBALANCED_INGREDIENT_COSTS.lime],
    ['fresh_mint', REBALANCED_INGREDIENT_COSTS.fresh_mint],
    ['khejur_gur', REBALANCED_INGREDIENT_COSTS.khejur_gur],
    ['naga_chili', 6 * REBALANCED_INGREDIENT_COSTS.naga_chili],
    ['sev_bhujia', REBALANCED_INGREDIENT_COSTS.sev_bhujia],
    ['crisp_cucumber', REBALANCED_INGREDIENT_COSTS.crisp_cucumber],
  ];
  for (const [addonId, maxCost] of addonPairs) {
    const bonus = MENU_PRICING_CONFIG.specialtyAddonBonuses[addonId];
    assert.ok(
      bonus > maxCost,
      `Addon ${addonId} bonus (৳${bonus}) must exceed max cost (৳${maxCost.toFixed(2)})`,
    );
  }

  // Every INGREDIENT_COST_CONFIG entry syncs with REBALANCED_INGREDIENT_COSTS
  for (const [key, expected] of Object.entries(REBALANCED_INGREDIENT_COSTS)) {
    assert.equal(
      INGREDIENT_COST_CONFIG[key as keyof typeof REBALANCED_INGREDIENT_COSTS].unitCost,
      expected,
    );
    assert.equal(
      getIngredientUnitCost(key as keyof typeof REBALANCED_INGREDIENT_COSTS, 1.0),
      expected,
    );
  }
});

test('tips are strictly bounded by maxTipPercentOfMenuPrice and zero on needs_work', () => {
  const spec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount: 6,
    spiceLevel: 'medium',
    tokLevel: 'regular',
    includeOnion: true,
    includeCilantro: true,
  };
  const menuPrice = 8.5;

  const cappedTip = calculateOrderTip({
    tier: 'perfect',
    spec,
    menuPrice,
    customerTipMultiplier: 1.5,
    fastServiceTipBonus: 0.25,
    tipUpgradeRatio: 0.3,
    patienceTier: 'happy',
    patienceTipMultiplier: 1.2,
  });
  const maxAllowed = roundCurrency(menuPrice * TIP_ECONOMY_CONFIG.maxTipPercentOfMenuPrice);
  assert.ok(cappedTip <= maxAllowed, `Tip ৳${cappedTip} must not exceed cap ৳${maxAllowed}`);

  const zeroTip = calculateOrderTip({
    tier: 'needs_work',
    spec,
    menuPrice,
    customerTipMultiplier: 1.3,
    fastServiceTipBonus: 0.2,
    tipUpgradeRatio: 0.15,
    patienceTier: 'happy',
    patienceTipMultiplier: 1.0,
  });
  assert.equal(zeroTip, 0);
});

test('garden crop seed packs generate positive ROI (~2.4x-2.7x base) without eliminating ingredient costs', () => {
  for (const [cropId, cfg] of Object.entries(GARDEN_ECONOMY_CONFIG.crops)) {
    const unitCost =
      REBALANCED_INGREDIENT_COSTS[cropId as keyof typeof REBALANCED_INGREDIENT_COSTS];
    const totalPortionsPerPack = cfg.seedsPerPack * cfg.harvestYield;
    const basePackValue = roundCurrency(totalPortionsPerPack * unitCost);
    const roi = basePackValue / cfg.seedPackPrice;
    assert.ok(
      roi >= 2.1 && roi <= 3.0,
      `Garden crop ${cropId} ROI should be 2.1x–3.0x, got ${roi.toFixed(2)}x`,
    );
  }
});

test('day-end receipts reconcile openingBalance + netProfit === closingBalance including shift rewards and garden savings', () => {
  const opening = 45.25;
  let stats = createInitialDailyStats(4, opening);
  let wallet = opening;

  // Ingredient usage with garden savings
  stats = recordIngredientUsageBreakdown(stats, {
    grossCost: 4.92,
    savedCost: 1.08,
    chargedCost: 3.84,
    gardenUnitsUsed: 12,
  });
  wallet = roundCurrency(wallet - 3.84);

  // Serve one perfect classic plate
  const spec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount: 6,
    spiceLevel: 'medium',
    tokLevel: 'regular',
    includeOnion: true,
    includeCilantro: true,
  };
  const evaluation = evaluateFuchkaPlate(buildClassicPlate({}), spec, 'Nabil', 1);
  stats = recordOrderOutcome(stats, evaluation);
  wallet = roundCurrency(wallet + evaluation.totalPayout);

  // Claim a shift daily goal reward
  stats = recordRewardIncome(stats, 3.5);
  wallet = roundCurrency(wallet + 3.5);

  // Settle daily rent
  const settled = settleDayOperatingExpenses(stats, DAILY_OPERATING_RENT);
  stats = settled.stats;
  wallet = roundCurrency(wallet - settled.rentDeducted);

  const summary = getDayReceiptSummary(stats, wallet);
  assert.equal(summary.rewardsTotal, 3.5);
  assert.equal(summary.gardenSavings, 1.08);
  assert.equal(
    roundCurrency(summary.openingBalance + summary.netProfit),
    summary.closingBalance,
  );
});

test('exploit guards prevent duplicate purchases, duplicate reward claims, and duplicate ingredient charges', () => {
  let shop = createInitialShopProgress();
  const buy1 = purchaseIngredient(500, shop, 'bhaja_masala', 1);
  assert.equal(buy1.ok, true);
  shop = buy1.shopProgress;
  const buy2 = purchaseIngredient(buy1.money, shop, 'bhaja_masala', 1);
  assert.equal(buy2.ok, false);
  assert.equal(buy2.reason, 'already_owned');
  assert.equal(buy2.money, buy1.money);

  const help1 = purchaseHelper(500, shop, 'onion_helper', 3);
  assert.equal(help1.ok, true);
  const help2 = purchaseHelper(help1.money, help1.shopProgress, 'onion_helper', 3);
  assert.equal(help2.ok, false);
  assert.equal(help2.reason, 'already_owned');

  const deco1 = purchaseDecoration(500, shop, 'counter_brass_tip_jar', 1);
  assert.equal(deco1.ok, true);
  const deco2 = purchaseDecoration(deco1.money, deco1.shopProgress, 'counter_brass_tip_jar', 1);
  assert.equal(deco2.ok, false);
  assert.equal(deco2.reason, 'already_owned');

  // Duplicate reward claim guard
  let mypad = createInitialMyPadProgress(1, 0);
  const firstGoalId = mypad.dailyGoals[0]!.id;
  mypad = {
    ...mypad,
    dailyGoals: mypad.dailyGoals.map((g, idx) =>
      idx === 0 ? { ...g, completed: true, progress: g.target } : g,
    ),
    completedAchievementDays: { ach_first_shift: 1 },
  };
  const gClaim1 = claimDailyGoalReward(50, mypad, firstGoalId);
  assert.equal(gClaim1.ok, true);
  const gClaim2 = claimDailyGoalReward(gClaim1.money, gClaim1.mypad, firstGoalId);
  assert.equal(gClaim2.ok, false);
  assert.equal(gClaim2.money, gClaim1.money);

  const aClaim1 = claimAchievementReward(gClaim1.money, gClaim1.mypad, 'ach_first_shift');
  assert.equal(aClaim1.ok, true);
  const aClaim2 = claimAchievementReward(aClaim1.money, aClaim1.mypad, 'ach_first_shift');
  assert.equal(aClaim2.ok, false);
  assert.equal(aClaim2.money, aClaim1.money);

  // Duplicate ingredient actionId guard in restaurantState
  let state = createInitialRestaurantState({ initialDayPhase: 'open' });
  const beforeMoney = state.money;
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'shell',
    usageContext: 'shell',
    actionId: 'order-1-shell-slot-0',
  });
  const afterFirst = state.money;
  assert.ok(afterFirst < beforeMoney);
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'shell',
    usageContext: 'shell',
    actionId: 'order-1-shell-slot-0',
  });
  assert.equal(state.money, afterFirst);
});

test('legacy saves retain all owned items and exact Taka balance without re-charging', () => {
  const storage = createMemoryStorage();
  let ownedShop = createInitialShopProgress();
  ownedShop = purchaseUpgrade(1000, ownedShop, 'extended_hours', 10).shopProgress;
  ownedShop = purchaseIngredient(1000, ownedShop, 'sweet_yogurt', 10).shopProgress;
  ownedShop = purchaseHelper(1000, ownedShop, 'aloo_chola_helper', 10).shopProgress;

  storage.setItem(
    SAVE_STORAGE_KEY,
    JSON.stringify({
      version: 4,
      dayNumber: 15,
      money: 2557.48,
      customerHappiness: 92,
      totalOrdersCompleted: 90,
      customerRecords: {},
      unlocks: ['classic_fuchka', 'doi_fuchka'],
      settings: { soundEnabled: true },
      pendingNextDay: false,
      shopProgress: ownedShop,
    }),
  );

  const loaded = loadSavedProgress(storage);
  assert.equal(loaded.dayNumber, 15);
  assert.equal(loaded.money, 2557.48);
  assert.equal(loaded.shopProgress?.upgradeLevels.extended_hours, 1);
  assert.equal(loaded.shopProgress?.unlockedIngredients.includes('sweet_yogurt'), true);
  assert.equal(loaded.shopProgress?.ownedHelpers?.includes('aloo_chola_helper'), true);
});

test('60-day multi-scenario economy simulation validates long-term progression across all 4 player profiles', () => {
  const totalCatalog = computeTotalPermanentCatalogCost();
  assert.ok(
    totalCatalog >= 5000 && totalCatalog <= 6500,
    `Total permanent catalog cost should be ৳5,000–৳6,500 (was ৳1,537), got ৳${totalCatalog}`,
  );

  const reports = runAllEconomyScenarios(60);
  const byId = Object.fromEntries(reports.map((r) => [r.scenario.id, r]));

  for (const report of reports) {
    assert.equal(
      report.summary.everNegativeBalance,
      false,
      `${report.scenario.label} must never enter negative balance (min: ৳${report.summary.minBalanceSeen})`,
    );
    assert.ok(
      report.summary.day7CatalogPercent >= 3 && report.summary.day7CatalogPercent <= 20,
      `${report.scenario.label} Day 7 catalog should be 3–20%, got ${report.summary.day7CatalogPercent}%`,
    );
    assert.ok(
      report.summary.day15CatalogPercent <= 35,
      `${report.scenario.label} must not exhaust shop by Day 15 (got ${report.summary.day15CatalogPercent}%)`,
    );
    assert.ok(
      report.summary.day15ClosingBalance < 500,
      `${report.scenario.label} must not hoard ৳2,000+ cash by Day 15 (got ৳${report.summary.day15ClosingBalance})`,
    );
    assert.ok(
      report.summary.earlyAvgNetProfit > 15 && report.summary.lateAvgNetProfit > report.summary.earlyAvgNetProfit,
      `${report.scenario.label} profit must grow steadily from early to late game`,
    );
  }

  // Average & Efficient players see active garden savings and steady 30-60 day progression
  assert.ok(byId.average!.summary.totalGardenSavings >= 150);
  assert.ok(byId.average!.summary.finalCatalogPercent >= 55 && byId.average!.summary.finalCatalogPercent <= 90);
  assert.ok(byId.efficient!.summary.day30CatalogPercent >= 30 && byId.efficient!.summary.day30CatalogPercent <= 65);
  assert.ok(byId.optimised!.summary.finalCatalogPercent >= 95);
  assert.ok(byId.casual!.summary.finalCatalogPercent >= 35);
});
