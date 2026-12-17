import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getIngredientUnitCost,
  roundCurrency,
} from '../day/economy';
import {
  applyGarnishBatch,
  applyPlatterTopping,
  crackMultipleShells,
  createEmptyPlateState,
  dispenseSweetDoi,
  dispenseTamarindChutney,
  dispenseTamarindTok,
  dispenseTamarindTokWithInfusion,
  fillMultipleShells,
  placeServingPlate,
  stageMultipleShells,
} from '../prep/prepState';
import { evaluateFuchkaPlate } from '../prep/recipeEvaluator';
import type { FuchkaOrderSpec } from '../prep/recipes';
import {
  createInitialRestaurantState,
  getActiveKitchenEquipmentLevels,
  transitionRestaurantState,
} from '../state/restaurantState';
import {
  SAVE_SCHEMA_VERSION,
  SAVE_STORAGE_KEY,
  loadSavedProgress,
  saveGameProgress,
  type StorageAdapter,
} from '../state/saveStorage';
import type { RestaurantState } from '../types';
import {
  KITCHEN_EQUIPMENT_CATALOG,
  createInitialKitchenEquipmentLevels,
  getKitchenEquipmentCapabilities,
  getKitchenEquipmentMaxLevel,
  getNextKitchenEquipmentTier,
} from './kitchenEquipmentCatalog';
import {
  createInitialShopProgress,
  purchaseKitchenEquipment,
} from './shopManager';
import type { KitchenEquipmentId } from './shopTypes';

function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('Kitchen Equipment catalog defines 5 distinct categories with 3 meaningful Taka tiers each', () => {
  assert.equal(KITCHEN_EQUIPMENT_CATALOG.length, 5);

  const ids = KITCHEN_EQUIPMENT_CATALOG.map((item) => item.id);
  assert.deepEqual(ids, [
    'shell_staging_rack',
    'filling_station',
    'tok_dispenser',
    'garnish_board',
    'doi_chiller',
  ]);

  for (const def of KITCHEN_EQUIPMENT_CATALOG) {
    assert.equal(getKitchenEquipmentMaxLevel(def.id), 3);
    assert.equal(def.levels.length, 3);
    assert.ok(def.levels[0]!.cost > 0);
    assert.ok(def.levels[1]!.cost > def.levels[0]!.cost);
    assert.ok(def.levels[2]!.cost > def.levels[1]!.cost);
    assert.ok(def.levels.every((tier) => tier.effectLabel.length > 0));
    assert.ok(def.levels.every((tier) => tier.shortBadge.length > 0));
  }

  const doiChiller = KITCHEN_EQUIPMENT_CATALOG.find(
    (item) => item.id === 'doi_chiller',
  );
  assert.equal(doiChiller?.stationArea, 'doi');
  assert.equal(doiChiller?.unlockRequirement?.requiresDish, 'doi_fuchka');
});

test('Kitchen Equipment purchase enforces day gates, Doi Fuchka gate, Taka funds, and max level 3', () => {
  const baseProgress = createInitialShopProgress();

  // Locked on Day 1
  const day1Attempt = purchaseKitchenEquipment(
    100,
    baseProgress,
    'shell_staging_rack',
    1,
  );
  assert.equal(day1Attempt.ok, false);
  assert.equal(day1Attempt.money, 100);
  assert.equal(
    day1Attempt.shopProgress.kitchenEquipmentLevels?.shell_staging_rack,
    0,
  );

  // Doi Chiller locked even on Day 6 when Doi Fuchka is not yet unlocked
  const doiLocked = purchaseKitchenEquipment(200, baseProgress, 'doi_chiller', 6);
  assert.equal(doiLocked.ok, false);
  assert.equal(doiLocked.money, 200);

  // Insufficient funds on Day 2
  const poorAttempt = purchaseKitchenEquipment(
    10,
    baseProgress,
    'shell_staging_rack',
    2,
  );
  assert.equal(poorAttempt.ok, false);
  assert.equal(poorAttempt.money, 10);

  // Upgrade Lv 0 -> 1 -> 2 -> 3 with exact Taka deduction
  const lv1Cost = getNextKitchenEquipmentTier('shell_staging_rack', 0)!.cost;
  const lv2Cost = getNextKitchenEquipmentTier('shell_staging_rack', 1)!.cost;
  const lv3Cost = getNextKitchenEquipmentTier('shell_staging_rack', 2)!.cost;

  const r1 = purchaseKitchenEquipment(200, baseProgress, 'shell_staging_rack', 2);
  assert.equal(r1.ok, true);
  assert.equal(r1.money, roundCurrency(200 - lv1Cost));
  assert.equal(r1.shopProgress.kitchenEquipmentLevels?.shell_staging_rack, 1);
  assert.equal(r1.shopProgress.transactions.at(-1)?.category, 'kitchen_equipment');

  const r2 = purchaseKitchenEquipment(
    r1.money,
    r1.shopProgress,
    'shell_staging_rack',
    2,
  );
  assert.equal(r2.ok, true);
  assert.equal(r2.money, roundCurrency(200 - lv1Cost - lv2Cost));
  assert.equal(r2.shopProgress.kitchenEquipmentLevels?.shell_staging_rack, 2);

  const r3 = purchaseKitchenEquipment(
    r2.money,
    r2.shopProgress,
    'shell_staging_rack',
    2,
  );
  assert.equal(r3.ok, true);
  assert.equal(r3.money, roundCurrency(200 - lv1Cost - lv2Cost - lv3Cost));
  assert.equal(r3.shopProgress.kitchenEquipmentLevels?.shell_staging_rack, 3);

  // Duplicate / over-max purchase is rejected cleanly
  const r4 = purchaseKitchenEquipment(
    r3.money,
    r3.shopProgress,
    'shell_staging_rack',
    2,
  );
  assert.equal(r4.ok, false);
  assert.equal(r4.money, r3.money);
  assert.equal(r4.shopProgress.kitchenEquipmentLevels?.shell_staging_rack, 3);

  // Unlocking sweet_yogurt unlocks Doi Chiller on Day 5+
  const withDoi = {
    ...baseProgress,
    unlockedIngredients: [...baseProgress.unlockedIngredients, 'sweet_yogurt' as const],
  };
  const doiBuy = purchaseKitchenEquipment(100, withDoi, 'doi_chiller', 5);
  assert.equal(doiBuy.ok, true);
  assert.equal(doiBuy.shopProgress.kitchenEquipmentLevels?.doi_chiller, 1);
});

test('Kitchen Equipment capabilities scale meaningfully across Lv 0, 1, 2, and 3', () => {
  const lv0 = getKitchenEquipmentCapabilities(createInitialKitchenEquipmentLevels());
  assert.equal(lv0.shellStageBatchSize, 0);
  assert.equal(lv0.shellCrackBatchSize, 0);
  assert.equal(lv0.fillingStationBatchSize, 0);
  assert.equal(lv0.manualFillBatchSize, 1);
  assert.equal(lv0.tokQuick1x, false);
  assert.equal(lv0.tokQuick2x, false);
  assert.equal(lv0.tokInfusionAssist, false);
  assert.equal(lv0.garnishBoardBatchSize, 0);
  assert.equal(lv0.manualGarnishBatchSize, 1);
  assert.equal(lv0.doiQuick1x, false);
  assert.equal(lv0.doiQuick2x, false);
  assert.equal(lv0.doiChutneySpout, false);

  const lv2 = getKitchenEquipmentCapabilities({
    shell_staging_rack: 2,
    filling_station: 2,
    tok_dispenser: 2,
    garnish_board: 2,
    doi_chiller: 2,
  });
  assert.equal(lv2.shellStageBatchSize, 3);
  assert.equal(lv2.shellCrackBatchSize, 3);
  assert.equal(lv2.fillingStationBatchSize, 3);
  assert.equal(lv2.manualFillBatchSize, 2);
  assert.equal(lv2.tokQuick1x, true);
  assert.equal(lv2.tokQuick2x, true);
  assert.equal(lv2.tokInfusionAssist, false);
  assert.equal(lv2.garnishBoardBatchSize, 3);
  assert.equal(lv2.manualGarnishBatchSize, 2);
  assert.equal(lv2.doiQuick1x, true);
  assert.equal(lv2.doiQuick2x, true);
  assert.equal(lv2.doiChutneySpout, false);

  const lv3 = getKitchenEquipmentCapabilities({
    shell_staging_rack: 3,
    filling_station: 3,
    tok_dispenser: 3,
    garnish_board: 3,
    doi_chiller: 3,
  });
  assert.equal(lv3.shellStageBatchSize, 6);
  assert.equal(lv3.shellCrackBatchSize, 6);
  assert.equal(lv3.fillingStationBatchSize, 6);
  assert.equal(lv3.manualFillBatchSize, 3);
  assert.equal(lv3.tokInfusionAssist, true);
  assert.equal(lv3.garnishBoardBatchSize, 6);
  assert.equal(lv3.manualGarnishBatchSize, 3);
  assert.equal(lv3.doiChutneySpout, true);
});

test('Batch prep operations stage, crack, fill, garnish safely, and keep Classic vs Doi dispensers strictly separated', () => {
  // 1. Classic Fuchka full batch workflow
  const emptyClassic = createEmptyPlateState('classic_fuchka');
  // Without a plate on the mat, batch staging safely refuses (0 shells billed)
  const noPlate = stageMultipleShells(emptyClassic, 3);
  assert.equal(noPlate.appliedCount, 0);
  assert.equal(noPlate.changed, false);

  const classic = placeServingPlate(emptyClassic).state;

  // Stage 3 shells, then 3 more -> 6 total; staging again adds 0
  const s1 = stageMultipleShells(classic, 3);
  assert.equal(s1.appliedCount, 3);
  assert.equal(s1.state.hasPlate, true);
  const s2 = stageMultipleShells(s1.state, 6);
  assert.equal(s2.appliedCount, 3); // only 3 empty slots remained
  const s3 = stageMultipleShells(s2.state, 6);
  assert.equal(s3.appliedCount, 0);

  // Crack 3, then remaining 3
  const c1 = crackMultipleShells(s2.state, 3);
  assert.equal(c1.appliedCount, 3);
  const c2 = crackMultipleShells(c1.state, 6);
  assert.equal(c2.appliedCount, 3);
  const c3 = crackMultipleShells(c2.state, 6);
  assert.equal(c3.appliedCount, 0);

  // Fill 2 starting at slot 2, then remaining 4
  const f1 = fillMultipleShells(c2.state, 2, 2);
  assert.equal(f1.appliedCount, 2);
  assert.deepEqual(f1.affectedSlots, [2, 0]);
  const f2 = fillMultipleShells(f1.state, 6);
  assert.equal(f2.appliedCount, 4);

  // Garnish batch with Onion, Cilantro, and Green Chili (must advance 0->1 first, never 0->2 in one press!)
  const onionRes = applyGarnishBatch(f2.state, 'onion', 6);
  assert.equal(onionRes.appliedCount, 6);
  const cilantroRes = applyGarnishBatch(onionRes.state, 'cilantro', 6);
  assert.equal(cilantroRes.appliedCount, 6);

  const chiliMild = applyGarnishBatch(cilantroRes.state, 'chili', 6);
  assert.equal(chiliMild.appliedCount, 6);
  assert.ok(chiliMild.state.slots.every((s) => s.chiliLevel === 1));

  const chiliSpicy = applyGarnishBatch(chiliMild.state, 'chili', 6);
  assert.equal(chiliSpicy.appliedCount, 6);
  assert.ok(chiliSpicy.state.slots.every((s) => s.chiliLevel === 2));

  // Classic Tok Dispenser pours 1x, then infusion (+Lime) without duplicating Tok servings
  const tok1 = dispenseTamarindTok(chiliSpicy.state, 1);
  assert.equal(tok1.tokPortionsAdded, 1);
  assert.equal(tok1.state.tokLevel, 1);
  // Repeating 1x is a safe no-op with 0 portions added
  const tokRepeat = dispenseTamarindTok(tok1.state, 1);
  assert.equal(tokRepeat.tokPortionsAdded, 0);
  // Lv 3 infusion adds lime without charging extra Tok since Tok is already 1
  const tokInf = dispenseTamarindTokWithInfusion(tok1.state, 'lime');
  assert.equal(tokInf.tokPortionsAdded, 0);
  assert.equal(tokInf.infusionAdded, 'lime');
  assert.equal(tokInf.state.tokAdditions?.hasLime, true);

  // Doi Chiller MUST NOT work on Classic Fuchka
  const wrongDoi = dispenseSweetDoi(tokInf.state, 1);
  assert.equal(wrongDoi.portionsAdded, 0);
  const wrongChutney = dispenseTamarindChutney(tokInf.state, 1);
  assert.equal(wrongChutney.portionsAdded, 0);

  // Verify Classic plate prepared via equipment evaluates as PERFECT
  const classicSpec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount: 6,
    includeOnion: true,
    includeCilantro: true,
    spiceLevel: 'spicy',
    tokLevel: 'regular',
    includeLime: true,
  };
  const classicEval = evaluateFuchkaPlate(tokInf.state, classicSpec, 'Rafi');
  assert.equal(classicEval.tier, 'perfect');

  // 2. Doi Fuchka full batch workflow
  let doi = placeServingPlate(
    createEmptyPlateState('doi_fuchka'),
    'doi_fuchka',
  ).state;
  doi = stageMultipleShells(doi, 6).state;
  doi = crackMultipleShells(doi, 6).state;
  doi = fillMultipleShells(doi, 6).state;

  // Ordinary Tok Dispenser MUST NOT work on Doi Fuchka
  const wrongTok = dispenseTamarindTok(doi, 1);
  assert.equal(wrongTok.tokPortionsAdded, 0);
  const wrongInf = dispenseTamarindTokWithInfusion(doi, 'lime');
  assert.equal(wrongInf.tokPortionsAdded, 0);
  assert.equal(wrongInf.infusionAdded, undefined);

  // Doi Chiller 1x Sweet Doi + separate 1x Tamarind Chutney ribbon
  const doiPour = dispenseSweetDoi(doi, 1);
  assert.equal(doiPour.portionsAdded, 1);
  assert.equal(doiPour.state.doiLevel, 1);
  assert.equal(doiPour.state.chutneyLevel ?? 0, 0); // strictly separate!

  const chutneyPour = dispenseTamarindChutney(doiPour.state, 1);
  assert.equal(chutneyPour.portionsAdded, 1);
  assert.equal(chutneyPour.state.chutneyLevel, 1);

  // Platter toppings for Doi Fuchka
  const doiOnion = applyPlatterTopping(chutneyPour.state, 'onion');
  assert.equal(doiOnion.changed, true);
  const doiCilantro = applyPlatterTopping(doiOnion.state, 'cilantro');
  assert.equal(doiCilantro.changed, true);
  const doiSev = applyPlatterTopping(doiCilantro.state, 'sev_bhujia');
  assert.equal(doiSev.changed, true);

  const doiSpec: FuchkaOrderSpec = {
    dish: 'doi_fuchka',
    recipeId: 'crunchy_doi_fuchka',
    pieceCount: 6,
    includeOnion: true,
    includeCilantro: true,
    spiceLevel: 'mild',
    tokLevel: 'regular',
    doiLevel: 'regular',
    chutneyLevel: 'regular',
    includeSev: true,
  };
  const doiEval = evaluateFuchkaPlate(doiSev.state, doiSpec, 'Nadia');
  assert.equal(doiEval.tier, 'perfect');
});

test('Batch equipment actions charge exact Task 014 ingredient costs and consume Kitchen Garden credits accurately', () => {
  let state = createInitialRestaurantState({ initialDayPhase: 'open' });
  const startMoney = state.money;

  // Give the player 2 Garden free-use credits for onion
  state = {
    ...state,
    gardenProgress: {
      ...state.gardenProgress,
      unlocked: true,
      credits: {
        ...state.gardenProgress.credits,
        onion: 2,
      },
    },
  };

  // Batch garnish 3 shells with onion -> 2 covered by Garden credits, 1 billed in Taka
  const unitCost = getIngredientUnitCost('onion', 1);
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'onion',
    usageContext: 'shell',
    quantity: 3,
    actionId: 'equip_garnish_batch_1',
  });

  assert.equal(state.gardenProgress.credits.onion, 0);
  assert.equal(state.dailyStats.gardenSavings, roundCurrency(unitCost * 2));
  assert.equal(state.dailyStats.ingredientCosts, roundCurrency(unitCost * 1));
  assert.equal(state.money, roundCurrency(startMoney - unitCost * 1));

  // Duplicate actionId must never double-charge
  const afterDup = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'onion',
    usageContext: 'shell',
    quantity: 3,
    actionId: 'equip_garnish_batch_1',
  });
  assert.equal(afterDup.money, state.money);
  assert.equal(
    afterDup.dailyStats.ingredientCosts,
    state.dailyStats.ingredientCosts,
  );

  // Batch stage 6 shells with no garden credits -> charges exact 6 * shell cost
  const shellUnit = getIngredientUnitCost('shell', 1);
  const moneyBeforeShells = state.money;
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'shell',
    usageContext: 'shell',
    quantity: 6,
    actionId: 'equip_stage_batch_1',
  });
  assert.equal(state.money, roundCurrency(moneyBeforeShells - shellUnit * 6));
});

test('Kitchen Equipment state persists across save/load and defaults cleanly to 0 on legacy saves', () => {
  const storage = createMemoryStorage();

  // 1. Legacy save lacking kitchenEquipmentLevels
  const legacySave = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAt: '2026-01-01T00:00:00.000Z',
    dayNumber: 4,
    money: 95.5,
    customerHappiness: 82,
    totalOrdersCompleted: 18,
    customerRecords: {},
    unlocks: [],
    pendingNextDay: false,
    shopProgress: {
      upgradeLevels: {
        spacious_prep_table: 1,
      },
      unlockedIngredients: ['fuchka_shell', 'aloo_chola'],
      ownedDecorations: [],
      equippedDecorations: {},
      equipment: {},
      transactions: [],
    },
  };
  storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(legacySave));

  const loadedLegacy = loadSavedProgress(storage);
  assert.deepEqual(
    loadedLegacy.shopProgress?.kitchenEquipmentLevels,
    createInitialKitchenEquipmentLevels(),
  );

  // 2. Save with purchased kitchen equipment and verify roundtrip
  const initialState = createInitialRestaurantState({
    initialDayPhase: 'day_end',
  });
  let shopState: RestaurantState = {
    ...initialState,
    dayNumber: 6,
    money: 300,
    isShopOpen: true,
    shopProgress: {
      ...initialState.shopProgress,
      unlockedIngredients: [
        ...initialState.shopProgress.unlockedIngredients,
        'sweet_yogurt',
      ],
    },
  };

  const purchasePlan: readonly KitchenEquipmentId[] = [
    'shell_staging_rack',
    'shell_staging_rack',
    'filling_station',
    'tok_dispenser',
    'garnish_board',
    'doi_chiller',
  ];
  for (const equipmentId of purchasePlan) {
    shopState = transitionRestaurantState(shopState, {
      type: 'PURCHASE_KITCHEN_EQUIPMENT',
      equipmentId,
    });
  }

  const activeLevels = getActiveKitchenEquipmentLevels(shopState);
  assert.equal(activeLevels.shell_staging_rack, 2);
  assert.equal(activeLevels.filling_station, 1);
  assert.equal(activeLevels.tok_dispenser, 1);
  assert.equal(activeLevels.garnish_board, 1);
  assert.equal(activeLevels.doi_chiller, 1);

  const savedOk = saveGameProgress(
    {
      dayNumber: shopState.dayNumber,
      money: shopState.money,
      customerHappiness: shopState.customerHappiness,
      totalOrdersCompleted: shopState.totalOrdersCompleted,
      customerRecords: shopState.customerRecords,
      unlocks: shopState.unlocks,
      settings: loadedLegacy.settings,
      pendingNextDay: true,
      shopProgress: shopState.shopProgress,
      mypadProgress: shopState.mypadProgress,
      gardenProgress: shopState.gardenProgress,
      activeShiftSnapshot: null,
    },
    storage,
  );
  assert.equal(savedOk, true);

  const reloaded = loadSavedProgress(storage);
  assert.deepEqual(reloaded.shopProgress?.kitchenEquipmentLevels, activeLevels);
  assert.ok(
    reloaded.shopProgress?.transactions.some(
      (tx) => tx.category === 'kitchen_equipment',
    ),
  );
});
