import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_INGREDIENT_EXPENSE_TYPES,
  INGREDIENT_COST_CONFIG,
  INGREDIENT_UNIT_COSTS,
  getIngredientUsageUnits,
  prepToolToExpenseType,
  roundCurrency,
  type IngredientExpenseType,
} from '../day/economy';
import { getDayReceiptSummary } from '../day/dailyStats';
import { ALL_PREP_INGREDIENTS } from '../prep/ingredients';
import {
  createActiveShiftSnapshot,
  createInitialRestaurantState,
  restoreRestaurantStateFromSnapshot,
  transitionRestaurantState,
} from '../state/restaurantState';
import {
  createDefaultSaveData,
  loadSavedProgress,
  saveGameProgress,
  validateAndImportSaveJson,
  type StorageAdapter,
} from '../state/saveStorage';
import { createEmptyPlateState } from '../prep/prepState';
import {
  COURTYARD_BED_SLOTS,
  getBedPlantSpots,
  resolveVisualGrowthStage,
} from '../ui/gardenArtwork';
import {
  GARDEN_BED_EXPANSIONS,
  GARDEN_CROP_BY_ID,
  GARDEN_CROP_CATALOG,
  GARDEN_UNLOCK_DAY,
  INITIAL_GARDEN_BEDS,
  MAX_GARDEN_BEDS,
} from './gardenCatalog';
import {
  createInitialGardenState,
  getGardenBedStage,
  getReadyHarvestCount,
  isGardenBedReady,
} from './gardenManager';

function createMemoryStorage(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function advanceDay(
  state: ReturnType<typeof createInitialRestaurantState>,
): ReturnType<typeof createInitialRestaurantState> {
  const closed = transitionRestaurantState(state, {
    type: 'CLOSE_RESTAURANT_EARLY',
  });
  const nextMorning = transitionRestaurantState(closed, {
    type: 'START_NEXT_DAY',
    random: () => 0.2,
  });
  return transitionRestaurantState(nextMorning, {
    type: 'FINISH_DAY_OPENING',
  });
}

test('Central INGREDIENT_COST_CONFIG covers all 18 playable ingredients with strict garden eligibility rules', () => {
  assert.equal(ALL_PREP_INGREDIENTS.length, 18);
  assert.equal(ALL_INGREDIENT_EXPENSE_TYPES.length, 18);

  const gardenEligibleIds: IngredientExpenseType[] = [];
  for (const def of ALL_PREP_INGREDIENTS) {
    const expenseId = prepToolToExpenseType(def.id);
    const entry = INGREDIENT_COST_CONFIG[expenseId];
    assert.ok(entry, `Missing cost config for ${def.id} (${expenseId})`);
    assert.ok(entry.unitCost > 0, `Unit cost must be > 0 for ${expenseId}`);
    assert.equal(entry.unitCost, INGREDIENT_UNIT_COSTS[expenseId]);
    assert.ok(entry.unitLabel.length > 0);
    if (entry.gardenEligible) {
      gardenEligibleIds.push(expenseId);
    }
  }

  // Only the 6 genuine fresh produce ingredients may be grown in the Kitchen Garden
  assert.deepEqual(
    [...gardenEligibleIds].sort(),
    ['chili', 'cilantro', 'crisp_cucumber', 'fresh_mint', 'lime', 'onion'],
  );

  // Prepared items, dairy, shells, eggs, oils, spices, jaggery are strictly excluded
  const strictlyNonGarden: readonly IngredientExpenseType[] = [
    'shell',
    'aloo_chola',
    'tok_pour',
    'bhaja_masala',
    'black_salt',
    'boiled_egg',
    'mustard_oil',
    'khejur_gur',
    'naga_chili',
    'sweet_yogurt',
    'tamarind_chutney',
    'sev_bhujia',
  ];
  for (const id of strictlyNonGarden) {
    assert.equal(INGREDIENT_COST_CONFIG[id].gardenEligible, false);
  }
});

test('Ingredient usage scales accurately by quantity, platter context, deduplicates actionId, never refunds discards, and never blocks at low/negative cash', () => {
  let state = createInitialRestaurantState({ initialDayPhase: 'open' });
  const startMoney = state.money;

  // 1 shell vs 5 shells
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'shell',
    usageContext: 'shell',
    actionId: 'act-1',
  });
  const afterOneShell = state.dailyStats.ingredientCosts;
  assert.equal(afterOneShell, INGREDIENT_UNIT_COSTS.shell);

  // Duplicate actionId must NOT double-charge
  const dupAttempt = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'shell',
    usageContext: 'shell',
    actionId: 'act-1',
  });
  assert.equal(dupAttempt, state);

  // 4 more shells = 5 total shells
  for (let i = 2; i <= 5; i += 1) {
    state = transitionRestaurantState(state, {
      type: 'RECORD_INGREDIENT_COST',
      ingredient: 'shell',
      usageContext: 'shell',
      actionId: `act-${i}`,
    });
  }
  assert.equal(
    state.dailyStats.ingredientCosts,
    roundCurrency(INGREDIENT_UNIT_COSTS.shell * 5),
  );

  // 2x Tok pour costs exactly 2x single pour
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'tok_pour',
    usageContext: 'pour',
    actionId: 'tok-1',
  });
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'tok_pour',
    usageContext: 'pour',
    actionId: 'tok-2',
  });
  assert.equal(
    state.dailyStats.ingredientCosts,
    roundCurrency(INGREDIENT_UNIT_COSTS.shell * 5 + INGREDIENT_UNIT_COSTS.tok_pour * 2),
  );

  // Doi Fuchka platter garnish scales by platterUnits (3 portions for onion)
  assert.equal(getIngredientUsageUnits('onion', 'shell'), 1);
  assert.equal(getIngredientUsageUnits('onion', 'platter'), 3);
  const beforePlatterOnion = state.dailyStats.ingredientCosts;
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'onion',
    usageContext: 'platter',
    actionId: 'doi-onion-1',
  });
  assert.equal(
    roundCurrency(state.dailyStats.ingredientCosts - beforePlatterOnion),
    roundCurrency(INGREDIENT_UNIT_COSTS.onion * 3),
  );

  // Paused state never charges
  const paused = transitionRestaurantState(state, {
    type: 'SET_PAUSED',
    paused: true,
  });
  const whilePaused = transitionRestaurantState(paused, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'aloo_chola',
    actionId: 'paused-act',
  });
  assert.equal(whilePaused.dailyStats.ingredientCosts, state.dailyStats.ingredientCosts);

  // Abandonment / discard does NOT refund incurred ingredient costs
  const abandoned = transitionRestaurantState(state, { type: 'ABANDON_ORDER' });
  assert.equal(abandoned.dailyStats.ingredientCosts, state.dailyStats.ingredientCosts);
  assert.equal(
    abandoned.money,
    roundCurrency(startMoney - state.dailyStats.ingredientCosts),
  );

  // Low or negative balance NEVER blocks food preparation
  let brokeState: typeof state = {
    ...state,
    money: 0.05,
  };
  brokeState = transitionRestaurantState(brokeState, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'sweet_yogurt',
    usageContext: 'platter',
    actionId: 'broke-doi-1',
  });
  assert.equal(brokeState.money, roundCurrency(0.05 - INGREDIENT_UNIT_COSTS.sweet_yogurt));
  // Even while negative, next ingredient still works without blocking
  brokeState = transitionRestaurantState(brokeState, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'aloo_chola',
    usageContext: 'shell',
    actionId: 'broke-aloo-1',
  });
  assert.equal(
    brokeState.money,
    roundCurrency(0.05 - INGREDIENT_UNIT_COSTS.sweet_yogurt - INGREDIENT_UNIT_COSTS.aloo_chola),
  );
});

test('Kitchen Garden unlocks on Day 10, enforces ingredient unlocks, grows strictly per business day, harvests cleanly, and expands beds', () => {
  // Day 9: Garden locked
  const day9Save = { ...createDefaultSaveData(), dayNumber: 9, money: 320 };
  let state = createInitialRestaurantState({
    savedData: day9Save,
    initialDayPhase: 'open',
  });
  assert.equal(state.gardenProgress.unlocked, false);
  assert.equal(state.gardenProgress.unlockedBedCount, INITIAL_GARDEN_BEDS);

  // Cannot buy seeds while locked
  const lockedBuy = transitionRestaurantState(state, {
    type: 'BUY_GARDEN_SEED_PACK',
    cropId: 'cilantro',
  });
  assert.equal(lockedBuy.money, state.money);
  assert.equal(lockedBuy.gardenProgress.seedInventory.cilantro, 0);

  // Advance to Day 10 -> Garden permanently unlocks!
  state = advanceDay(state);
  assert.equal(state.dayNumber, GARDEN_UNLOCK_DAY);
  assert.equal(state.gardenProgress.unlocked, true);

  // Unlockable crop (fresh_mint) is blocked until kitchen ingredient is unlocked
  const lockedMint = transitionRestaurantState(state, {
    type: 'BUY_GARDEN_SEED_PACK',
    cropId: 'fresh_mint',
  });
  assert.equal(lockedMint.gardenProgress.seedInventory.fresh_mint, 0);

  // Buy starter Cilantro & Onion seed packs with Taka
  const cilantroDef = GARDEN_CROP_BY_ID.cilantro;
  const onionDef = GARDEN_CROP_BY_ID.onion;
  const beforeSeedsMoney = state.money;

  state = transitionRestaurantState(state, {
    type: 'BUY_GARDEN_SEED_PACK',
    cropId: 'cilantro',
  });
  state = transitionRestaurantState(state, {
    type: 'BUY_GARDEN_SEED_PACK',
    cropId: 'onion',
  });
  assert.equal(
    state.money,
    roundCurrency(beforeSeedsMoney - cilantroDef.seedPackPrice - onionDef.seedPackPrice),
  );
  assert.equal(state.gardenProgress.seedInventory.cilantro, cilantroDef.seedsPerPack);
  assert.equal(state.gardenProgress.seedInventory.onion, onionDef.seedsPerPack);

  // Plant cilantro (1-day crop) in Bed 0 and onion (2-day crop) in Bed 1
  state = transitionRestaurantState(state, {
    type: 'PLANT_GARDEN_CROP',
    bedIndex: 0,
    cropId: 'cilantro',
  });
  state = transitionRestaurantState(state, {
    type: 'PLANT_GARDEN_CROP',
    bedIndex: 1,
    cropId: 'onion',
  });
  assert.equal(state.gardenProgress.seedInventory.cilantro, cilantroDef.seedsPerPack - 1);
  assert.equal(getGardenBedStage(state.gardenProgress.beds[0]!), 'planted');
  assert.equal(getGardenBedStage(state.gardenProgress.beds[1]!), 'planted');
  assert.equal(getReadyHarvestCount(state.gardenProgress), 0);

  // Cannot harvest before mature
  const earlyHarvest = transitionRestaurantState(state, {
    type: 'HARVEST_GARDEN_BED',
    bedIndex: 0,
  });
  assert.equal(earlyHarvest.gardenProgress.credits.cilantro, 0);

  // Business-day transition to Day 11: Cilantro (1d) is READY, Onion (2d) is GROWING (1/2)
  state = advanceDay(state);
  assert.equal(state.dayNumber, 11);
  assert.equal(isGardenBedReady(state.gardenProgress.beds[0]!), true);
  assert.equal(getGardenBedStage(state.gardenProgress.beds[1]!), 'growing');
  assert.equal(getReadyHarvestCount(state.gardenProgress), 1);

  // Harvest Bed 0 -> adds cilantro free credits & clears bed atomically
  state = transitionRestaurantState(state, {
    type: 'HARVEST_GARDEN_BED',
    bedIndex: 0,
  });
  assert.equal(state.gardenProgress.credits.cilantro, cilantroDef.harvestYield);
  assert.equal(getGardenBedStage(state.gardenProgress.beds[0]!), 'empty');
  assert.equal(state.gardenProgress.totalHarvests, 1);

  // Harvesting the same bed again does nothing (no duplicate harvest!)
  const doubleHarvest = transitionRestaurantState(state, {
    type: 'HARVEST_GARDEN_BED',
    bedIndex: 0,
  });
  assert.equal(doubleHarvest.gardenProgress.credits.cilantro, cilantroDef.harvestYield);
  assert.equal(doubleHarvest.gardenProgress.totalHarvests, 1);

  // Business-day transition to Day 12: Onion (2d) reaches READY
  state = advanceDay(state);
  assert.equal(isGardenBedReady(state.gardenProgress.beds[1]!), true);
  state = transitionRestaurantState(state, {
    type: 'HARVEST_GARDEN_BED',
    bedIndex: 1,
  });
  assert.equal(state.gardenProgress.credits.onion, onionDef.harvestYield);

  // Expand to Bed 3 and Bed 4 using Taka
  const bed3Cost = GARDEN_BED_EXPANSIONS[0]!.cost;
  const bed4Cost = GARDEN_BED_EXPANSIONS[1]!.cost;
  const beforeExpand = state.money;
  state = transitionRestaurantState(state, { type: 'EXPAND_GARDEN_BED' });
  assert.equal(state.gardenProgress.unlockedBedCount, 3);
  assert.equal(state.money, roundCurrency(beforeExpand - bed3Cost));

  state = transitionRestaurantState(state, { type: 'EXPAND_GARDEN_BED' });
  assert.equal(state.gardenProgress.unlockedBedCount, MAX_GARDEN_BEDS);
  assert.equal(state.money, roundCurrency(beforeExpand - bed3Cost - bed4Cost));

  // Expanding past MAX_GARDEN_BEDS is a safe no-op
  const extraExpand = transitionRestaurantState(state, { type: 'EXPAND_GARDEN_BED' });
  assert.equal(extraExpand.gardenProgress.unlockedBedCount, MAX_GARDEN_BEDS);
  assert.equal(extraExpand.money, state.money);
});

test('Garden credits cover kitchen usage automatically, handle split quantities, never deplete availability at 0, and reconcile Day-End receipt math', () => {
  const gardenWithCredits = {
    ...createInitialGardenState(10),
    unlocked: true,
    credits: {
      cilantro: 2, // deliberately smaller than a 3-portion Doi platter garnish!
      chili: 1,
      onion: 0,
      fresh_mint: 0,
      lime: 0,
      crisp_cucumber: 0,
    },
  };
  let state = createInitialRestaurantState({
    savedData: {
      ...createDefaultSaveData(),
      dayNumber: 10,
      money: 50,
      gardenProgress: gardenWithCredits,
    },
    initialDayPhase: 'open',
  });

  // 1. Classic green chili (1 portion) covered 100% by 1 garden credit -> ৳0.00 cash deducted!
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'chili',
    usageContext: 'shell',
    actionId: 'free-chili-1',
  });
  assert.equal(state.gardenProgress.credits.chili, 0);
  assert.equal(state.money, 50);
  assert.equal(state.dailyStats.ingredientCosts, 0);
  assert.equal(state.dailyStats.grossIngredientCosts, INGREDIENT_UNIT_COSTS.chili);
  assert.equal(state.dailyStats.gardenSavings, INGREDIENT_UNIT_COSTS.chili);
  assert.equal(state.dailyStats.gardenPortionsUsed, 1);

  // 2. Chili is now at 0 garden credits -> STILL available indefinitely at regular cost!
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'chili',
    usageContext: 'shell',
    actionId: 'paid-chili-2',
  });
  assert.equal(state.gardenProgress.credits.chili, 0);
  assert.equal(state.money, roundCurrency(50 - INGREDIENT_UNIT_COSTS.chili));
  assert.equal(state.dailyStats.ingredientCosts, INGREDIENT_UNIT_COSTS.chili);

  // 3. Split-quantity consumption: Doi platter cilantro needs 3 portions, only 2 credits left
  //    -> 2 free + 1 paid, credits drop cleanly to 0 (never negative)
  const moneyBeforeSplit = state.money;
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'cilantro',
    usageContext: 'platter',
    actionId: 'split-cilantro-platter',
  });
  assert.equal(state.gardenProgress.credits.cilantro, 0);
  assert.equal(
    state.money,
    roundCurrency(moneyBeforeSplit - INGREDIENT_UNIT_COSTS.cilantro),
  );
  assert.equal(
    state.dailyStats.gardenSavings,
    roundCurrency(INGREDIENT_UNIT_COSTS.chili + INGREDIENT_UNIT_COSTS.cilantro * 2),
  );
  assert.equal(state.dailyStats.gardenPortionsUsed, 3);

  // 4. Non-garden & 0-credit ingredients remain indefinitely usable
  for (const ing of [
    'shell',
    'aloo_chola',
    'onion',
    'tok_pour',
    'sweet_yogurt',
    'tamarind_chutney',
    'sev_bhujia',
    'crisp_cucumber',
  ] as const) {
    const prev = state.money;
    state = transitionRestaurantState(state, {
      type: 'RECORD_INGREDIENT_COST',
      ingredient: ing,
      usageContext: 'shell',
      actionId: `unblocked-${ing}`,
    });
    assert.ok(state.money < prev, `${ing} must remain usable at regular cost`);
  }

  // 5. Finalize day and verify exact financial accounting identity
  const settled = transitionRestaurantState(state, {
    type: 'CLOSE_RESTAURANT_EARLY',
  });
  const receipt =
    settled.lastCompletedDayReceipt ??
    getDayReceiptSummary(settled.dailyStats, settled.money);

  assert.equal(
    roundCurrency(receipt.grossIngredientCosts - receipt.gardenSavings),
    receipt.ingredientCosts,
  );
  assert.equal(
    roundCurrency(receipt.openingBalance + receipt.netProfit),
    receipt.closingBalance,
  );
});

test('Kitchen Garden state, pendingNextDay crop growth, active shift snapshots, and legacy saves persist cleanly', () => {
  const storage = createMemoryStorage();
  const baseDay10 = {
    ...createDefaultSaveData(),
    dayNumber: 10,
    money: 150,
  };
  let state = createInitialRestaurantState({
    savedData: baseDay10,
    initialDayPhase: 'open',
  });

  // Buy cilantro seeds, plant in Bed 0, expand to 3 beds, dismiss intro
  state = transitionRestaurantState(state, { type: 'MARK_GARDEN_INTRO_SEEN' });
  state = transitionRestaurantState(state, {
    type: 'BUY_GARDEN_SEED_PACK',
    cropId: 'cilantro',
  });
  state = transitionRestaurantState(state, {
    type: 'PLANT_GARDEN_CROP',
    bedIndex: 0,
    cropId: 'cilantro',
  });
  state = transitionRestaurantState(state, { type: 'EXPAND_GARDEN_BED' });

  // 1. Save with active shift snapshot & restore cleanly
  const snapshot = createActiveShiftSnapshot(state, createEmptyPlateState());
  saveGameProgress(
    {
      dayNumber: state.dayNumber,
      money: state.money,
      customerHappiness: state.customerHappiness,
      totalOrdersCompleted: state.totalOrdersCompleted,
      customerRecords: state.customerRecords,
      unlocks: state.unlocks,
      settings: { soundEnabled: true },
      pendingNextDay: false,
      shopProgress: state.shopProgress,
      mypadProgress: state.mypadProgress,
      gardenProgress: state.gardenProgress,
      activeShiftSnapshot: snapshot,
    },
    storage,
  );

  const loadedMidShift = loadSavedProgress(storage);
  const restored = restoreRestaurantStateFromSnapshot(loadedMidShift);
  assert.ok(restored);
  assert.equal(restored.gardenProgress.unlocked, true);
  assert.equal(restored.gardenProgress.introSeen, true);
  assert.equal(restored.gardenProgress.unlockedBedCount, 3);
  assert.equal(restored.gardenProgress.beds[0]?.cropId, 'cilantro');
  assert.equal(restored.gardenProgress.beds[0]?.daysGrown, 0);

  // 2. Refresh while sitting on Day-End (pendingNextDay: true) advances crop growth cleanly once!
  saveGameProgress(
    {
      dayNumber: 10,
      money: state.money,
      customerHappiness: state.customerHappiness,
      totalOrdersCompleted: state.totalOrdersCompleted,
      customerRecords: state.customerRecords,
      unlocks: state.unlocks,
      settings: { soundEnabled: true },
      pendingNextDay: true,
      shopProgress: state.shopProgress,
      mypadProgress: state.mypadProgress,
      gardenProgress: state.gardenProgress,
      activeShiftSnapshot: null,
    },
    storage,
  );
  const loadedNextMorning = loadSavedProgress(storage);
  assert.equal(loadedNextMorning.dayNumber, 11);
  assert.equal(loadedNextMorning.gardenProgress?.beds[0]?.daysGrown, 1);
  assert.equal(isGardenBedReady(loadedNextMorning.gardenProgress!.beds[0]!), true);

  // 3. Legacy save without gardenProgress loads cleanly with safe defaults
  const legacyJson = JSON.stringify({
    version: 4,
    dayNumber: 10,
    money: 64.5,
    customerHappiness: 95,
    totalOrdersCompleted: 18,
    customerRecords: {},
    unlocks: ['classic_fuchka'],
    settings: { soundEnabled: true },
    pendingNextDay: false,
  });
  const imported = validateAndImportSaveJson(legacyJson, storage);
  assert.equal(imported.ok, true);
  assert.equal(imported.data?.gardenProgress?.unlocked, true);
  assert.equal(imported.data?.gardenProgress?.unlockedBedCount, INITIAL_GARDEN_BEDS);
  assert.equal(GARDEN_CROP_CATALOG.length, 6);
});

test('Courtyard botanical visual growth stages strictly match actual bed data and never show unready crops as mature', () => {
  assert.equal(
    resolveVisualGrowthStage({
      bedIndex: 0,
      cropId: null,
      daysGrown: 0,
      growthDays: 0,
      plantedDay: null,
    }),
    'empty',
  );

  // Day 0 freshly planted (3-day Lime) -> seeded
  assert.equal(
    resolveVisualGrowthStage({
      bedIndex: 0,
      cropId: 'lime',
      daysGrown: 0,
      growthDays: 3,
      plantedDay: 10,
    }),
    'seeded',
  );

  // Day 1 of 3-day Lime -> seedling (must NOT appear mature)
  assert.equal(
    resolveVisualGrowthStage({
      bedIndex: 0,
      cropId: 'lime',
      daysGrown: 1,
      growthDays: 3,
      plantedDay: 10,
    }),
    'seedling',
  );

  // Day 2 of 3-day Lime -> growing (must NOT appear mature)
  assert.equal(
    resolveVisualGrowthStage({
      bedIndex: 0,
      cropId: 'lime',
      daysGrown: 2,
      growthDays: 3,
      plantedDay: 10,
    }),
    'growing',
  );

  // Day 3 of 3-day Lime -> mature & ready
  assert.equal(
    resolveVisualGrowthStage({
      bedIndex: 0,
      cropId: 'lime',
      daysGrown: 3,
      growthDays: 3,
      plantedDay: 10,
    }),
    'mature',
  );

  // Every courtyard bed slot produces 6 organic, distinct planting spots within its physical bounds
  assert.equal(COURTYARD_BED_SLOTS.length, 4);
  for (const slot of COURTYARD_BED_SLOTS) {
    const spots = getBedPlantSpots(slot);
    assert.equal(spots.length, 6);
    const uniqueLean = new Set(spots.map((s) => s.leanDeg));
    assert.ok(uniqueLean.size >= 4, 'Plants should have natural variation in lean angle');
    for (const spot of spots) {
      assert.ok(spot.y >= slot.topY && spot.y <= slot.bottomY);
      assert.ok(
        spot.x >= slot.centerX - slot.bottomW / 2 &&
          spot.x <= slot.centerX + slot.bottomW / 2,
      );
    }
  }
});
