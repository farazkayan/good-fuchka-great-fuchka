import test from 'node:test';
import assert from 'node:assert/strict';
import { HELPER_UNLOCK_PRICES } from '../day/economyConfig';
import { getIngredientUnitCost, roundCurrency } from '../day/economy';
import {
  applyGarnishBatch,
  crackMultipleShells,
  createEmptyPlateState,
  dispenseSweetDoi,
  dispenseTamarindTok,
  fillMultipleShells,
  placeServingPlate,
  stageMultipleShells,
} from '../prep/prepState';
import {
  createInitialRestaurantState,
  getActiveEnabledHelpers,
  getActiveOwnedHelpers,
  getActiveShopModifiers,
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
  HELPER_CATALOG,
  getHelperIdForTool,
} from './helperCatalog';
import {
  createInitialShopProgress,
  isHelperEnabled,
  isHelperOwned,
  purchaseHelper,
  toggleHelper,
} from './shopManager';
import type { HelperId } from './shopTypes';
import { UPGRADE_CATALOG } from './upgradeCatalog';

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

test('Preparation Helper catalog defines individual, Taka-priced helpers for separate ingredients & tasks', () => {
  assert.equal(HELPER_CATALOG.length, 10);

  // Garnish helpers must be individual purchases (never one generic all-garnish helper)
  assert.equal(getHelperIdForTool('onion'), 'onion_helper');
  assert.equal(getHelperIdForTool('cilantro'), 'cilantro_helper');
  assert.equal(getHelperIdForTool('chili'), 'chili_helper');
  assert.equal(getHelperIdForTool('boiled_egg'), 'boiled_egg_helper');
  assert.equal(getHelperIdForTool('sev_bhujia'), 'sev_bhujia_helper');
  assert.equal(getHelperIdForTool('crisp_cucumber'), 'crisp_cucumber_helper');
  assert.equal(getHelperIdForTool('aloo_chola'), 'aloo_chola_helper');
  assert.equal(getHelperIdForTool('shells'), 'shell_prep_helper');
  assert.equal(getHelperIdForTool('tamarind_tok'), 'tok_pour_helper');
  assert.equal(getHelperIdForTool('sweet_yogurt'), 'doi_application_helper');

  for (const def of HELPER_CATALOG) {
    assert.ok(def.cost > 0);
    assert.ok(def.name.length > 0);
    assert.ok(def.effectLabel.length > 0);
    assert.ok(def.shortDescription.length > 0);
  }
});

test('Upgrade catalog cleanly separates Restaurant Improvements and Equipment & Tools with speed modifiers', () => {
  const restaurantUpgrades = UPGRADE_CATALOG.filter((u) => u.category === 'restaurant');
  const toolUpgrades = UPGRADE_CATALOG.filter((u) => u.category === 'tools');
  assert.equal(restaurantUpgrades.length, 4);
  assert.equal(toolUpgrades.length, 3);
  assert.equal(restaurantUpgrades.length + toolUpgrades.length, UPGRADE_CATALOG.length);

  let state = createInitialRestaurantState({ initialDayPhase: 'day_end' });
  state = { ...state, dayNumber: 4, money: 200 };
  const baseMods = getActiveShopModifiers(state);
  assert.equal(baseMods.prepSpeedMultiplier, 1.0);
  assert.equal(baseMods.prepSnapRadiusPx, 74);

  state = transitionRestaurantState(state, {
    type: 'PURCHASE_UPGRADE',
    upgradeId: 'prep_station',
  });
  const lv1Mods = getActiveShopModifiers(state);
  assert.ok(lv1Mods.prepSpeedMultiplier < baseMods.prepSpeedMultiplier);
  assert.ok(lv1Mods.prepSnapRadiusPx > baseMods.prepSnapRadiusPx);
});

test('Helper purchase enforces day, ingredient, dish gates, Taka deduction, and free ON/OFF toggling', () => {
  const base = createInitialShopProgress();

  // Day 2 gate blocks onion_helper on Day 1
  const lockedDay = purchaseHelper(100, base, 'onion_helper', 1);
  assert.equal(lockedDay.ok, false);
  assert.equal(lockedDay.reason, 'locked');
  assert.equal(lockedDay.money, 100);

  // Ingredient gate blocks boiled_egg_helper until boiled_egg is unlocked
  const lockedIng = purchaseHelper(100, base, 'boiled_egg_helper', 5);
  assert.equal(lockedIng.ok, false);
  assert.equal(lockedIng.reason, 'locked');

  // Dish gate blocks doi_application_helper until sweet_yogurt (Doi Fuchka) is unlocked
  const lockedDish = purchaseHelper(100, base, 'doi_application_helper', 6);
  assert.equal(lockedDish.ok, false);
  assert.equal(lockedDish.reason, 'locked');

  // Insufficient Taka rejected
  const poor = purchaseHelper(10, base, 'onion_helper', 2);
  assert.equal(poor.ok, false);
  assert.equal(poor.reason, 'insufficient_funds');
  assert.equal(poor.money, 10);

  // Valid purchase deducts exact Taka and enables helper ON by default
  const bought = purchaseHelper(100, base, 'onion_helper', 2);
  assert.equal(bought.ok, true);
  assert.equal(bought.money, roundCurrency(100 - HELPER_UNLOCK_PRICES.onion_helper));
  assert.equal(isHelperOwned(bought.shopProgress, 'onion_helper'), true);
  assert.equal(isHelperEnabled(bought.shopProgress, 'onion_helper'), true);
  // Buying onion_helper must NOT enable cilantro_helper
  assert.equal(isHelperOwned(bought.shopProgress, 'cilantro_helper'), false);
  assert.equal(isHelperEnabled(bought.shopProgress, 'cilantro_helper'), false);
  assert.equal(bought.shopProgress.transactions.at(-1)?.category, 'helper');

  // Duplicate purchase rejected without deducting Taka
  const dup = purchaseHelper(bought.money, bought.shopProgress, 'onion_helper', 2);
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, 'already_owned');
  assert.equal(dup.money, bought.money);

  // Toggle OFF is free (৳0) and keeps ownership
  const toggledOff = toggleHelper(bought.money, bought.shopProgress, 'onion_helper');
  assert.equal(toggledOff.ok, true);
  assert.equal(toggledOff.money, bought.money);
  assert.equal(isHelperOwned(toggledOff.shopProgress, 'onion_helper'), true);
  assert.equal(isHelperEnabled(toggledOff.shopProgress, 'onion_helper'), false);

  // Toggle ON again is free (৳0)
  const toggledOn = toggleHelper(toggledOff.money, toggledOff.shopProgress, 'onion_helper');
  assert.equal(toggledOn.ok, true);
  assert.equal(toggledOn.money, bought.money);
  assert.equal(isHelperEnabled(toggledOn.shopProgress, 'onion_helper'), true);

  // Cannot toggle an unowned helper
  const unownedToggle = toggleHelper(bought.money, bought.shopProgress, 'cilantro_helper');
  assert.equal(unownedToggle.ok, false);
  assert.equal(unownedToggle.reason, 'not_owned');

  // Unlocking boiled_egg allows purchasing boiled_egg_helper
  const withEgg = {
    ...bought.shopProgress,
    unlockedIngredients: [...bought.shopProgress.unlockedIngredients, 'boiled_egg' as const],
  };
  const boughtEgg = purchaseHelper(150, withEgg, 'boiled_egg_helper', 4);
  assert.equal(boughtEgg.ok, true);
  assert.equal(isHelperEnabled(boughtEgg.shopProgress, 'boiled_egg_helper'), true);
});

test('Helper ownership and ON/OFF states persist across save/load and migrate legacy Task 015 saves', () => {
  const storage = createMemoryStorage();

  // 1. Legacy Task 015 save with kitchenEquipmentLevels migrates cleanly to Helpers
  const legacyTask015Save = {
    version: SAVE_SCHEMA_VERSION,
    dayNumber: 6,
    money: 120,
    customerHappiness: 88,
    totalOrdersCompleted: 24,
    customerRecords: {},
    unlocks: ['classic_fuchka', 'doi_fuchka'],
    pendingNextDay: false,
    shopProgress: {
      upgradeLevels: {},
      kitchenEquipmentLevels: {
        shell_staging_rack: 2,
        filling_station: 1,
        tok_dispenser: 1,
        garnish_board: 1,
        doi_chiller: 1,
      },
      unlockedIngredients: ['shells', 'aloo_chola', 'sweet_yogurt'],
      ownedDecorations: [],
      equippedDecorations: {},
      equipment: {},
      transactions: [],
    },
  };
  storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(legacyTask015Save));

  const migrated = loadSavedProgress(storage);
  const migratedOwned = migrated.shopProgress?.ownedHelpers ?? [];
  const migratedEnabled = migrated.shopProgress?.enabledHelpers ?? [];
  assert.ok(migratedOwned.includes('shell_prep_helper'));
  assert.ok(migratedOwned.includes('aloo_chola_helper'));
  assert.ok(migratedOwned.includes('tok_pour_helper'));
  assert.ok(migratedOwned.includes('doi_application_helper'));
  assert.ok(migratedOwned.includes('onion_helper'));
  assert.ok(migratedOwned.includes('cilantro_helper'));
  assert.deepEqual(migratedEnabled, migratedOwned);

  // 2. Explicit purchase & toggle OFF persists accurately across save/reload
  let state: RestaurantState = {
    ...createInitialRestaurantState({ initialDayPhase: 'day_end' }),
    dayNumber: 5,
    money: 500,
    isShopOpen: true,
  };
  const toBuy: readonly HelperId[] = [
    'aloo_chola_helper',
    'onion_helper',
    'tok_pour_helper',
  ];
  for (const id of toBuy) {
    state = transitionRestaurantState(state, { type: 'PURCHASE_HELPER', helperId: id });
  }
  state = transitionRestaurantState(state, {
    type: 'TOGGLE_HELPER',
    helperId: 'onion_helper',
  });

  assert.equal(getActiveOwnedHelpers(state).length, 3);
  assert.equal(getActiveEnabledHelpers(state).length, 2);
  assert.equal(isHelperEnabled(state.shopProgress, 'onion_helper'), false);
  assert.equal(isHelperEnabled(state.shopProgress, 'aloo_chola_helper'), true);

  saveGameProgress(
    {
      dayNumber: state.dayNumber,
      money: state.money,
      customerHappiness: state.customerHappiness,
      totalOrdersCompleted: state.totalOrdersCompleted,
      customerRecords: state.customerRecords,
      unlocks: state.unlocks,
      settings: migrated.settings,
      pendingNextDay: true,
      shopProgress: state.shopProgress,
      mypadProgress: state.mypadProgress,
      gardenProgress: state.gardenProgress,
      activeShiftSnapshot: null,
    },
    storage,
  );

  const reloaded = loadSavedProgress(storage);
  assert.deepEqual(reloaded.shopProgress?.ownedHelpers, [
    'aloo_chola_helper',
    'onion_helper',
    'tok_pour_helper',
  ]);
  assert.deepEqual(reloaded.shopProgress?.enabledHelpers, [
    'aloo_chola_helper',
    'tok_pour_helper',
  ]);
});

test('Helper batch prep respects order shell counts, exact dish separation, and Garden credit billing', () => {
  // Order asks for 4 pieces — helper staging capped to 4 shells
  let classic = placeServingPlate(createEmptyPlateState('classic_fuchka')).state;
  const staged = stageMultipleShells(classic, 4);
  assert.equal(staged.appliedCount, 4);

  const cracked = crackMultipleShells(staged.state, 6);
  assert.equal(cracked.appliedCount, 4);

  const filled = fillMultipleShells(cracked.state, 4, 0);
  assert.equal(filled.appliedCount, 4);

  // Garnish helper applies only to filled shells (4), never empty slots
  const garnished = applyGarnishBatch(filled.state, 'onion', 6, 0);
  assert.equal(garnished.appliedCount, 4);

  // Classic Tok helper respects 1x vs 2x without affecting Doi mode
  const tok1 = dispenseTamarindTok(garnished.state, 1);
  assert.equal(tok1.tokPortionsAdded, 1);
  const tok2 = dispenseTamarindTok(tok1.state, 2);
  assert.equal(tok2.tokPortionsAdded, 1);

  // Doi helper refuses Classic plates
  const badDoi = dispenseSweetDoi(tok2.state, 1);
  assert.equal(badDoi.portionsAdded, 0);

  // Verify exact Task 014 billing + Garden credits for 4-shell helper batch
  let econState = createInitialRestaurantState({ initialDayPhase: 'open' });
  const startMoney = econState.money;
  econState = {
    ...econState,
    gardenProgress: {
      ...econState.gardenProgress,
      unlocked: true,
      credits: { ...econState.gardenProgress.credits, onion: 2 },
    },
  };
  const onionUnit = getIngredientUnitCost('onion', 1);
  econState = transitionRestaurantState(econState, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'onion',
    usageContext: 'shell',
    quantity: 4,
    actionId: 'helper_onion_batch_4',
  });
  assert.equal(econState.gardenProgress.credits.onion, 0);
  assert.equal(econState.dailyStats.gardenSavings, roundCurrency(onionUnit * 2));
  assert.equal(econState.dailyStats.ingredientCosts, roundCurrency(onionUnit * 2));
  assert.equal(econState.money, roundCurrency(startMoney - onionUnit * 2));
});
