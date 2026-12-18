import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnNextCustomerOrder } from '../customers/customerSpawner';
import { createInitialDailyStats, recordIngredientExpense } from '../day/dailyStats';
import { getEffectiveCloseMinutes, isClosingTime } from '../day/dayClock';
import { formatTaka } from '../day/economy';
import {
  DECORATION_PRICES,
  EQUIPMENT_REPAIR_PRICES,
  INGREDIENT_UNLOCK_PRICES,
  MENU_PRICING_CONFIG,
  UPGRADE_TIER_PRICES,
} from '../day/economyConfig';
import { evaluateFuchkaPlate } from '../prep/recipeEvaluator';
import {
  applyGarnishToSlot,
  crackShellInSlot,
  createEmptyPlateState,
  fillShellInSlot,
  placeServingPlate,
  placeShellInSlot,
  pourTamarindTok,
} from '../prep/prepState';
import {
  createInitialRestaurantState,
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
import {
  DECORATION_CATALOG,
  DECORATION_COLLECTIONS,
  getDecorationsByCollection,
} from './decorationCatalog';
import {
  EQUIPMENT_REPAIR_THRESHOLD,
  applyDailyEquipmentWear,
  hasAnyRepairNeeded,
} from './equipmentManager';
import { INGREDIENT_CATALOG } from './ingredientCatalog';
import {
  createInitialShopProgress,
  equipDecoration,
  purchaseDecoration,
  purchaseIngredient,
  purchaseUpgrade,
  repairEquipment,
} from './shopManager';
import { SHOP_TABS } from './shopTypes';
import { UPGRADE_CATALOG, computeUpgradeModifiers } from './upgradeCatalog';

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

function buildPerfectClassicPlate(options?: {
  includeBhajaMasala?: boolean;
  includeBlackSalt?: boolean;
}) {
  let plate = placeServingPlate(createEmptyPlateState()).state;
  for (let i = 0; i < 6; i += 1) {
    plate = placeShellInSlot(plate, i).state;
    plate = crackShellInSlot(plate, i).state;
    plate = fillShellInSlot(plate, i).state;
    plate = applyGarnishToSlot(plate, i, 'onion').state;
    plate = applyGarnishToSlot(plate, i, 'cilantro').state;
    plate = applyGarnishToSlot(plate, i, 'chili').state;
    if (options?.includeBhajaMasala) {
      plate = applyGarnishToSlot(plate, i, 'bhaja_masala').state;
    }
    if (options?.includeBlackSalt) {
      plate = applyGarnishToSlot(plate, i, 'black_salt').state;
    }
  }
  plate = pourTamarindTok(plate).state;
  return plate;
}

test('after-hours hub exposes exactly five sections and strictly excludes any Garden section', () => {
  const tabIds = SHOP_TABS.map((t) => t.id);
  assert.deepEqual(tabIds, [
    'results',
    'upgrades',
    'ingredients',
    'decorations',
    'repairs',
  ]);
  assert.equal(
    SHOP_TABS.some((t) => /garden|seed|plant|harvest/i.test(`${t.id} ${t.label}`)),
    false,
  );
  assert.equal(formatTaka(25.5), '৳25.50');
  assert.equal(formatTaka(-5), '-৳5.00');
  assert.equal(formatTaka(4.2, true), '+৳4.20');
});

test('purchasing upgrades deducts Taka, enforces max levels and funds, and applies real gameplay effects', () => {
  let progress = createInitialShopProgress();
  let money = 300;

  // Insufficient funds rejected cleanly
  const broke = purchaseUpgrade(10, progress, 'extended_hours', 1);
  assert.equal(broke.ok, false);
  assert.equal(broke.reason, 'insufficient_funds');
  assert.equal(broke.money, 10);
  assert.equal(broke.shopProgress.upgradeLevels.extended_hours, 0);

  // Purchase Extended Hours Lv.1 -> extends closing time by +60 min (to 10:00 PM)
  const lv1 = purchaseUpgrade(money, progress, 'extended_hours', 1);
  assert.equal(lv1.ok, true);
  assert.equal(lv1.money, money - UPGRADE_TIER_PRICES.extended_hours[0]!);
  assert.equal(lv1.shopProgress.upgradeLevels.extended_hours, 1);
  money = lv1.money;
  progress = lv1.shopProgress;

  // Purchase Warm Hospitality Lv.1 and Fresh Cooler Storage Lv.1
  const serviceLv1 = purchaseUpgrade(money, progress, 'customer_service', 1);
  assert.equal(serviceLv1.ok, true);
  money = serviceLv1.money;
  progress = serviceLv1.shopProgress;

  const storageLv1 = purchaseUpgrade(money, progress, 'ingredient_storage', 1);
  assert.equal(storageLv1.ok, true);
  money = storageLv1.money;
  progress = storageLv1.shopProgress;

  const mods = computeUpgradeModifiers(progress.upgradeLevels, progress.equipment);
  assert.equal(mods.extraShiftMinutes, 60);
  assert.equal(getEffectiveCloseMinutes(mods.extraShiftMinutes), 22 * 60);
  assert.equal(isClosingTime(21 * 60 + 30, mods.extraShiftMinutes), false);
  assert.equal(isClosingTime(22 * 60, mods.extraShiftMinutes), true);
  assert.ok(mods.patienceDecayMultiplier < 1.0);
  assert.ok(mods.ingredientCostMultiplier < 1.0);

  // Verify Fresh Cooler Storage actually reduces recorded ingredient expense
  const baseExpense = recordIngredientExpense(
    createInitialDailyStats(1, 50),
    'shell',
    1.0,
  );
  const upgradedExpense = recordIngredientExpense(
    createInitialDailyStats(1, 50),
    'shell',
    mods.ingredientCostMultiplier,
  );
  assert.ok(upgradedExpense.stats.ingredientCosts < baseExpense.stats.ingredientCosts);

  // Max out serving_counter (2 levels) and verify Lv.3 is rejected
  const sc1 = purchaseUpgrade(300, progress, 'serving_counter', 1);
  assert.equal(sc1.ok, true);
  const sc2 = purchaseUpgrade(sc1.money, sc1.shopProgress, 'serving_counter', 1);
  assert.equal(sc2.ok, true);
  assert.equal(sc2.shopProgress.upgradeLevels.serving_counter, 2);
  const sc3 = purchaseUpgrade(500, sc2.shopProgress, 'serving_counter', 1);
  assert.equal(sc3.ok, false);
  assert.equal(sc3.reason, 'max_level');
  assert.equal(UPGRADE_CATALOG.length, 7);
});

test('unlockable seasonings work in customer orders and plate evaluation, while story-locked items stay non-purchasable', () => {
  const initial = createInitialShopProgress();

  // Locked playable seasonings are never requested before unlock
  for (let orderNum = 1; orderNum <= 30; orderNum += 1) {
    const order = spawnNextCustomerOrder({
      orderId: orderNum,
      dayNumber: 2,
      recentCustomerIds: [],
      visitRecords: {},
      unlockedIngredients: initial.unlockedIngredients,
    });
    assert.equal(order.spec.includeBhajaMasala ?? false, false);
    assert.equal(order.spec.includeBlackSalt ?? false, false);
  }

  // Festival-locked future ingredients cannot be purchased; Day 6 Doi Fuchka dish is locked on Day 1
  const festivalAttempt = purchaseIngredient(500, initial, 'premium_tamarind', 1);
  assert.equal(festivalAttempt.ok, false);
  assert.equal(festivalAttempt.reason, 'not_purchasable');
  const earlyDoiAttempt = purchaseIngredient(500, initial, 'sweet_yogurt', 1);
  assert.equal(earlyDoiAttempt.ok, false);
  assert.equal(earlyDoiAttempt.reason, 'locked');

  // Unlock Bhaja Masala and Bit Lobon
  const unlockBhaja = purchaseIngredient(100, initial, 'bhaja_masala', 1);
  assert.equal(unlockBhaja.ok, true);
  assert.equal(unlockBhaja.money, 100 - (INGREDIENT_UNLOCK_PRICES.bhaja_masala ?? 0));
  assert.equal(unlockBhaja.shopProgress.unlockedIngredients.includes('bhaja_masala'), true);

  // Duplicate unlock rejected cleanly
  const dup = purchaseIngredient(100, unlockBhaja.shopProgress, 'bhaja_masala', 1);
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, 'already_owned');

  const unlockBlackSalt = purchaseIngredient(
    unlockBhaja.money,
    unlockBhaja.shopProgress,
    'black_salt',
    1,
  );
  assert.equal(unlockBlackSalt.ok, true);
  assert.equal(
    unlockBlackSalt.money,
    unlockBhaja.money - (INGREDIENT_UNLOCK_PRICES.black_salt ?? 0),
  );

  // Once unlocked, customers organically request the new seasonings
  let sawBhaja = false;
  let sawBlackSalt = false;
  for (let orderNum = 1; orderNum <= 40; orderNum += 1) {
    const order = spawnNextCustomerOrder({
      orderId: orderNum,
      dayNumber: 2,
      recentCustomerIds: [],
      visitRecords: {},
      unlockedIngredients: unlockBlackSalt.shopProgress.unlockedIngredients,
    });
    if (order.spec.includeBhajaMasala) sawBhaja = true;
    if (order.spec.includeBlackSalt) sawBlackSalt = true;
  }
  assert.equal(sawBhaja, true, 'Unlocked Bhaja Masala should appear in customer requests');
  assert.equal(sawBlackSalt, true, 'Unlocked Bit Lobon should appear in customer requests');

  // Evaluating a plate with requested Bhaja Masala earns its configured menu bonus
  const baseSpec = {
    dish: 'classic_fuchka' as const,
    pieceCount: 6,
    spiceLevel: 'medium' as const,
    tokLevel: 'regular' as const,
    includeOnion: true,
    includeCilantro: true,
  };
  const spicedSpec = { ...baseSpec, includeBhajaMasala: true };

  const baseEval = evaluateFuchkaPlate(buildPerfectClassicPlate(), baseSpec, 'Nabil', 1);
  const spicedEval = evaluateFuchkaPlate(
    buildPerfectClassicPlate({ includeBhajaMasala: true }),
    spicedSpec,
    'Nabil',
    1,
  );
  const missedSpiceEval = evaluateFuchkaPlate(
    buildPerfectClassicPlate(),
    spicedSpec,
    'Nabil',
    1,
  );

  assert.equal(spicedEval.tier, 'perfect');
  assert.equal(
    spicedEval.basePayment,
    baseEval.basePayment + MENU_PRICING_CONFIG.specialtyAddonBonuses.bhaja_masala,
  );
  assert.ok(missedSpiceEval.accuracyPercent < spicedEval.accuracyPercent);
  assert.ok(INGREDIENT_CATALOG.length >= 10);
});

test('decorations can be bought, auto-equipped, and switched freely between owned items without re-paying', () => {
  const initial = createInitialShopProgress();
  assert.ok(DECORATION_CATALOG.length >= 12);

  // Equipping an unowned decoration fails
  const unowned = equipDecoration(100, initial, 'interior_rickshaw_frame');
  assert.equal(unowned.ok, false);
  assert.equal(unowned.reason, 'not_owned');

  // Buying rickshaw art frame deducts its configured cost and auto-equips it in interior
  const bought = purchaseDecoration(60, initial, 'interior_rickshaw_frame', 1);
  assert.equal(bought.ok, true);
  assert.equal(bought.money, 60 - DECORATION_PRICES.interior_rickshaw_frame);
  assert.equal(bought.shopProgress.ownedDecorations.includes('interior_rickshaw_frame'), true);
  assert.equal(bought.shopProgress.equippedDecorations.interior, 'interior_rickshaw_frame');

  // Re-buying owned item is rejected
  const rebuy = purchaseDecoration(bought.money, bought.shopProgress, 'interior_rickshaw_frame', 1);
  assert.equal(rebuy.ok, false);
  assert.equal(rebuy.reason, 'already_owned');

  // Switching back to default interior costs ৳0 and keeps rickshaw frame owned
  const equipDefault = equipDecoration(bought.money, bought.shopProgress, 'interior_default');
  assert.equal(equipDefault.ok, true);
  assert.equal(equipDefault.money, bought.money);
  assert.equal(equipDefault.shopProgress.equippedDecorations.interior, 'interior_default');
  assert.equal(
    equipDefault.shopProgress.ownedDecorations.includes('interior_rickshaw_frame'),
    true,
  );
});

test('equipment degrades gradually with usage, applies real penalties below 50%, and restores to 100% when repaired', () => {
  const initial = createInitialShopProgress();
  assert.equal(hasAnyRepairNeeded(initial.equipment), false);

  // Healthy equipment cannot be pointlessly repaired
  const noRepairNeeded = repairEquipment(100, initial, 'ingredient_cooler', 1);
  assert.equal(noRepairNeeded.ok, false);
  assert.equal(noRepairNeeded.reason, 'not_needed');

  // Simulate several busy restaurant days of real usage wear (6 business days)
  const busyDayStats = {
    ...createInitialDailyStats(1, 50),
    completedOrders: 8,
    customersServed: 8,
    ingredientCosts: 28,
  };
  let equipment = initial.equipment;
  for (let day = 0; day < 6; day += 1) {
    equipment = applyDailyEquipmentWear(equipment, busyDayStats);
  }
  assert.ok(equipment.ingredient_cooler.condition < EQUIPMENT_REPAIR_THRESHOLD);
  assert.equal(hasAnyRepairNeeded(equipment), true);

  // Worn cooler increases ingredient cost multiplier by +15%
  const healthyMods = computeUpgradeModifiers(initial.upgradeLevels, initial.equipment);
  const wornMods = computeUpgradeModifiers(initial.upgradeLevels, equipment);
  assert.ok(wornMods.ingredientCostMultiplier > healthyMods.ingredientCostMultiplier);
  assert.ok(wornMods.tipBonusRatio < healthyMods.tipBonusRatio);

  // Repairing cooler deducts its configured repair cost, restores condition to 100%, increments totalRepairs
  const wornProgress = { ...initial, equipment };
  const repaired = repairEquipment(50, wornProgress, 'ingredient_cooler', 6);
  assert.equal(repaired.ok, true);
  assert.equal(repaired.money, 50 - EQUIPMENT_REPAIR_PRICES.ingredient_cooler);
  assert.equal(repaired.shopProgress.equipment.ingredient_cooler.condition, 100);
  assert.equal(repaired.shopProgress.equipment.ingredient_cooler.totalRepairs, 1);

  // Repairing again immediately is rejected
  const dupRepair = repairEquipment(repaired.money, repaired.shopProgress, 'ingredient_cooler', 6);
  assert.equal(dupRepair.ok, false);
  assert.equal(dupRepair.reason, 'not_needed');
});

test('frozen day-end receipt is untouched by after-hours purchases and next day starts with applied shop state', () => {
  let state = createInitialRestaurantState({ initialDayPhase: 'open' });
  state = { ...state, money: 200, dayPhase: 'closing', isClosingTimeReached: true };

  // Finalize Day 1 -> locks frozen receipt
  state = transitionRestaurantState(state, { type: 'FINALIZE_DAY_END' });
  assert.equal(state.dayPhase, 'day_end');
  assert.ok(state.lastCompletedDayReceipt !== null);
  const frozenClosingBalance = state.lastCompletedDayReceipt.closingBalance;
  const frozenNetProfit = state.lastCompletedDayReceipt.netProfit;

  // Enter After-Hours Management Hub
  state = transitionRestaurantState(state, { type: 'OPEN_AFTER_HOURS_SHOP' });
  assert.equal(state.isShopOpen, true);
  assert.equal(state.activeShopTab, 'results');

  // Purchase upgrade + unlock ingredient + buy decoration in shop
  state = transitionRestaurantState(state, {
    type: 'PURCHASE_UPGRADE',
    upgradeId: 'extended_hours',
  });
  state = transitionRestaurantState(state, {
    type: 'PURCHASE_INGREDIENT',
    ingredientId: 'bhaja_masala',
  });
  state = transitionRestaurantState(state, {
    type: 'PURCHASE_DECORATION',
    decorationId: 'interior_rickshaw_frame',
  });

  // Live wallet decreased, but frozen Day 1 receipt did NOT mutate
  assert.equal(
    state.money,
    frozenClosingBalance -
      UPGRADE_TIER_PRICES.extended_hours[0]! -
      (INGREDIENT_UNLOCK_PRICES.bhaja_masala ?? 0) -
      DECORATION_PRICES.interior_rickshaw_frame,
  );
  assert.equal(state.lastCompletedDayReceipt?.closingBalance, frozenClosingBalance);
  assert.equal(state.lastCompletedDayReceipt?.netProfit, frozenNetProfit);

  // Start Day 2 -> shop closes, balance & upgrades & decorations persist into Day 2
  const day2 = transitionRestaurantState(state, { type: 'START_NEXT_DAY' });
  assert.equal(day2.dayNumber, 2);
  assert.equal(day2.dayPhase, 'opening');
  assert.equal(day2.isShopOpen, false);
  assert.equal(day2.money, state.money);
  assert.equal(day2.shopProgress.upgradeLevels.extended_hours, 1);
  assert.equal(day2.shopProgress.unlockedIngredients.includes('bhaja_masala'), true);
  assert.equal(day2.shopProgress.equippedDecorations.interior, 'interior_rickshaw_frame');
  assert.equal(getActiveShopModifiers(day2).extraShiftMinutes, 60);
});

test('save storage migrates v1 saves cleanly and persists all v2 shop progress across reloads', () => {
  const storage = createMemoryStorage();

  // Simulate legacy v1 save (no shopProgress field)
  storage.setItem(
    SAVE_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      dayNumber: 3,
      money: 72.5,
      customerHappiness: 94,
      totalOrdersCompleted: 11,
      customerRecords: {},
      unlocks: ['classic_fuchka'],
      settings: { soundEnabled: true },
      pendingNextDay: false,
    }),
  );

  const migrated = loadSavedProgress(storage);
  assert.equal(migrated.version, SAVE_SCHEMA_VERSION);
  assert.equal(migrated.dayNumber, 3);
  assert.equal(migrated.money, 72.5);
  assert.ok(migrated.shopProgress);
  assert.equal(migrated.shopProgress.upgradeLevels.extended_hours, 0);
  assert.equal(migrated.shopProgress.unlockedIngredients.includes('shells'), true);

  // Save rich v2 shop progress (with pendingNextDay: true as if player refreshed while in After-Hours Shop)
  let shop = createInitialShopProgress();
  shop = purchaseUpgrade(100, shop, 'customer_service', 3).shopProgress;
  shop = purchaseIngredient(100, shop, 'bhaja_masala', 3).shopProgress;
  shop = purchaseDecoration(100, shop, 'counter_brass_tip_jar', 3).shopProgress;

  saveGameProgress(
    {
      dayNumber: 3,
      money: 41.25,
      customerHappiness: 95,
      totalOrdersCompleted: 14,
      customerRecords: {},
      unlocks: ['classic_fuchka'],
      settings: { soundEnabled: true },
      pendingNextDay: true,
      shopProgress: shop,
    },
    storage,
  );

  const reloaded = loadSavedProgress(storage);
  assert.equal(reloaded.dayNumber, 4); // Cleanly advances pending day without losing purchases
  assert.equal(reloaded.money, 41.25);
  assert.equal(reloaded.shopProgress?.upgradeLevels.customer_service, 1);
  assert.equal(reloaded.shopProgress?.unlockedIngredients.includes('bhaja_masala'), true);
  assert.equal(
    reloaded.shopProgress?.equippedDecorations.counter,
    'counter_brass_tip_jar',
  );
  assert.equal(reloaded.shopProgress?.transactions.length, 3);
});

test('day-progression locks and curated decoration collections enforce honest progression without fake bonuses', () => {
  const initial = createInitialShopProgress();

  // 24 total decorations: 5 free defaults + 19 purchasables across 3 curated collections
  const defaults = DECORATION_CATALOG.filter((d) => d.isDefault);
  const purchasables = DECORATION_CATALOG.filter((d) => !d.isDefault);
  assert.equal(DECORATION_CATALOG.length, 24);
  assert.equal(defaults.length, 5);
  assert.equal(purchasables.length, 19);
  assert.deepEqual(Object.keys(DECORATION_COLLECTIONS), [
    'maple_row_modern',
    'dhaka_heritage',
    'after_rain',
  ]);
  assert.ok(getDecorationsByCollection('maple_row_modern').length >= 5);
  assert.ok(getDecorationsByCollection('dhaka_heritage').length >= 5);
  assert.ok(getDecorationsByCollection('after_rain').length >= 5);

  // Mid/late-game upgrades enforce day-progression locks
  const capDay1 = purchaseUpgrade(100, initial, 'customer_capacity', 1);
  assert.equal(capDay1.ok, false);
  assert.equal(capDay1.reason, 'locked');

  const capDay2 = purchaseUpgrade(100, initial, 'customer_capacity', 2);
  assert.equal(capDay2.ok, true);
  assert.equal(capDay2.shopProgress.upgradeLevels.customer_capacity, 1);

  const scoopDay2 = purchaseUpgrade(100, capDay2.shopProgress, 'filling_dispenser', 2);
  assert.equal(scoopDay2.ok, false);
  assert.equal(scoopDay2.reason, 'locked');

  const scoopDay3 = purchaseUpgrade(100, capDay2.shopProgress, 'filling_dispenser', 3);
  assert.equal(scoopDay3.ok, true);
  assert.equal(scoopDay3.shopProgress.upgradeLevels.filling_dispenser, 1);

  // Collection decorations enforce day locks and never alter gameplay upgrade modifiers
  const lockedDeco = purchaseDecoration(100, initial, 'interior_forest_tile', 1);
  assert.equal(lockedDeco.ok, false);
  assert.equal(lockedDeco.reason, 'locked');

  const unlockedDeco = purchaseDecoration(100, initial, 'interior_forest_tile', 2);
  assert.equal(unlockedDeco.ok, true);
  assert.equal(unlockedDeco.shopProgress.equippedDecorations.interior, 'interior_forest_tile');

  const baseMods = computeUpgradeModifiers(initial.upgradeLevels, initial.equipment);
  const decoMods = computeUpgradeModifiers(
    unlockedDeco.shopProgress.upgradeLevels,
    unlockedDeco.shopProgress.equipment,
  );
  assert.deepEqual(decoMods, baseMods);
});
