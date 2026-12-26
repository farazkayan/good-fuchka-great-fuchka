import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyPlateState,
  placeServingPlate,
  placeShellInSlot,
  crackShellInSlot,
  fillShellInSlot,
} from '../prep/prepState';
import {
  createActiveShiftSnapshot,
  createInitialRestaurantState,
  restoreRestaurantStateFromSnapshot,
  transitionRestaurantState,
} from './restaurantState';
import {
  SAVE_SCHEMA_VERSION,
  exportSaveDataJson,
  loadSavedProgress,
  saveGameProgress,
  validateAndImportSaveJson,
  type StorageAdapter,
} from './saveStorage';
import {
  createDefaultUserSettings,
  getEffectiveMusicGain,
  getEffectiveSfxGain,
  sanitizeUserSettings,
} from './userSettings';

function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('audio settings multiply Master with Music & SFX channels independently without overwriting sliders', () => {
  const base = createDefaultUserSettings();
  const tuned = sanitizeUserSettings({
    ...base,
    masterVolume: 0.5,
    musicVolume: 0.8,
    sfxVolume: 0.4,
    muted: false,
  });

  assert.equal(tuned.masterVolume, 0.5);
  assert.equal(tuned.musicVolume, 0.8);
  assert.equal(tuned.sfxVolume, 0.4);
  assert.equal(getEffectiveMusicGain(tuned), 0.4);
  assert.equal(getEffectiveSfxGain(tuned), 0.2);

  const muted = sanitizeUserSettings({ ...tuned, muted: true });
  assert.equal(getEffectiveMusicGain(muted), 0);
  assert.equal(getEffectiveSfxGain(muted), 0);
  // Individual channel slider values stay preserved while muted
  assert.equal(muted.musicVolume, 0.8);
  assert.equal(muted.sfxVolume, 0.4);
});

test('Save & Return Home persists exact unfinished shift (customer, order, patience, partial plate, expenses) and restores cleanly', () => {
  const storage = createMemoryStorage();
  let state = createInitialRestaurantState({ initialDayPhase: 'open' });

  // Advance clock & patience, accept order, move to prep, and record real ingredient costs
  state = transitionRestaurantState(state, {
    type: 'TICK_CLOCK',
    deltaMs: 5000,
    speedMultiplier: 4,
  });
  state = transitionRestaurantState(state, {
    type: 'TICK_PATIENCE',
    deltaMs: 4000,
  });
  state = transitionRestaurantState(state, { type: 'ACCEPT_ORDER' });
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'shell',
  });
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'aloo_chola',
  });

  // Build partially prepared plate (2 shells placed, 1 cracked & filled)
  let partialPlate = placeServingPlate(createEmptyPlateState()).state;
  partialPlate = placeShellInSlot(partialPlate, 0).state;
  partialPlate = crackShellInSlot(partialPlate, 0).state;
  partialPlate = fillShellInSlot(partialPlate, 0).state;
  partialPlate = placeShellInSlot(partialPlate, 1).state;

  const snap = createActiveShiftSnapshot(state, partialPlate);
  assert.ok(snap !== null);

  const savedOk = saveGameProgress(
    {
      dayNumber: state.dayNumber,
      money: state.money,
      customerHappiness: state.customerHappiness,
      totalOrdersCompleted: state.totalOrdersCompleted,
      customerRecords: state.customerRecords,
      unlocks: state.unlocks,
      settings: createDefaultUserSettings(),
      pendingNextDay: false,
      shopProgress: state.shopProgress,
      activeShiftSnapshot: snap,
    },
    storage,
  );
  assert.equal(savedOk, true);

  const reloaded = loadSavedProgress(storage);
  assert.equal(reloaded.version, SAVE_SCHEMA_VERSION);
  assert.ok(reloaded.activeShiftSnapshot !== null);

  const restored = restoreRestaurantStateFromSnapshot(reloaded);
  assert.ok(restored !== null);
  assert.equal(restored.dayPhase, 'open');
  assert.equal(restored.activeView, 'prep');
  assert.equal(restored.activeOrder.id, state.activeOrder.id);
  assert.equal(restored.activeOrder.customerId, state.activeOrder.customerId);
  assert.equal(
    restored.customerPatience.displayPercent,
    state.customerPatience.displayPercent,
  );
  assert.equal(restored.clockMinutes, state.clockMinutes);
  assert.equal(
    restored.dailyStats.ingredientCosts,
    state.dailyStats.ingredientCosts,
  );
  assert.equal(reloaded.activeShiftSnapshot?.livePrepPlate.slots[0]?.stage, 'filled');
  assert.equal(reloaded.activeShiftSnapshot?.livePrepPlate.slots[1]?.stage, 'whole');
});

test('Close Restaurant Early cancels unfinished order without fake sales, preserves consumed ingredient expenses, settles regular receipt once, and is idempotent', () => {
  let state = createInitialRestaurantState({ initialDayPhase: 'open' });
  const startingMoney = state.money;

  // Player starts preparing an order and consumes 2 ingredients, then closes early before finishing
  state = transitionRestaurantState(state, { type: 'ACCEPT_ORDER' });
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'shell',
  });
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'aloo_chola',
  });
  const spentBeforeClose = state.dailyStats.ingredientCosts;
  assert.ok(spentBeforeClose > 0);

  // Close restaurant early
  const closed = transitionRestaurantState(state, {
    type: 'CLOSE_RESTAURANT_EARLY',
  });
  assert.equal(closed.dayPhase, 'day_end');
  assert.equal(closed.isPaused, false);
  assert.ok(closed.lastCompletedDayReceipt !== null);
  // Unfinished order did NOT produce a fake sale or refund
  assert.equal(closed.lastCompletedDayReceipt.salesTotal, 0);
  assert.equal(closed.lastCompletedDayReceipt.refundsTotal, 0);
  // Consumed ingredients & regular ৳5 rent are preserved honestly
  assert.equal(closed.lastCompletedDayReceipt.ingredientCosts, spentBeforeClose);
  assert.equal(closed.lastCompletedDayReceipt.operatingExpenses, 5);
  assert.equal(closed.money, Number((startingMoney - spentBeforeClose - 5).toFixed(2)));

  // Repeated CLOSE_RESTAURANT_EARLY call is an idempotent no-op (no double rent!)
  const closedAgain = transitionRestaurantState(closed, {
    type: 'CLOSE_RESTAURANT_EARLY',
  });
  assert.equal(closedAgain, closed);

  // Can proceed smoothly into After Hours
  const afterHours = transitionRestaurantState(closed, {
    type: 'OPEN_AFTER_HOURS_SHOP',
  });
  assert.equal(afterHours.isShopOpen, true);
});

test('Save export & import validates JSON strictly and never overwrites a valid save with corrupted data', () => {
  const storage = createMemoryStorage();
  saveGameProgress(
    {
      dayNumber: 4,
      money: 88.5,
      customerHappiness: 95,
      totalOrdersCompleted: 18,
      customerRecords: {},
      unlocks: ['classic_fuchka'],
      settings: {
        ...createDefaultUserSettings(),
        masterVolume: 0.7,
        reducedMotion: true,
      },
      pendingNextDay: false,
      activeShiftSnapshot: null,
    },
    storage,
  );

  const exported = exportSaveDataJson(storage);

  // Attempt invalid / malformed imports -> must fail and preserve existing Day 4 save
  const badJson = validateAndImportSaveJson('{not valid json', storage);
  assert.equal(badJson.ok, false);
  const badSchema = validateAndImportSaveJson(
    JSON.stringify({ version: 999, dayNumber: -5 }),
    storage,
  );
  assert.equal(badSchema.ok, false);

  const stillIntact = loadSavedProgress(storage);
  assert.equal(stillIntact.dayNumber, 4);
  assert.equal(stillIntact.money, 88.5);

  // Import valid exported JSON into a fresh storage -> succeeds with settings intact
  const freshStorage = createMemoryStorage();
  const imported = validateAndImportSaveJson(exported, freshStorage);
  assert.equal(imported.ok, true);
  const loadedFresh = loadSavedProgress(freshStorage);
  assert.equal(loadedFresh.dayNumber, 4);
  assert.equal(loadedFresh.money, 88.5);
  assert.equal(loadedFresh.settings.masterVolume, 0.7);
  assert.equal(loadedFresh.settings.reducedMotion, true);
});

test('a reload while a customer is being served, reacting or leaving resumes at the counter', () => {
  const open = createInitialRestaurantState({ initialDayPhase: 'open' });
  for (const orderStatus of [
    'ready_to_serve',
    'reacting',
    'abandoned',
    'leaving',
  ] as const) {
    const storage = createMemoryStorage();
    // The save can be written while the camera is still on the kitchen side
    const snap = createActiveShiftSnapshot(
      { ...open, activeView: 'prep', targetView: 'counter', orderStatus },
      createEmptyPlateState(),
    );
    assert.ok(snap !== null, `${orderStatus} is saved`);
    saveGameProgress(
      {
        dayNumber: open.dayNumber,
        money: open.money,
        customerHappiness: open.customerHappiness,
        totalOrdersCompleted: open.totalOrdersCompleted,
        customerRecords: open.customerRecords,
        unlocks: open.unlocks,
        settings: createDefaultUserSettings(),
        pendingNextDay: false,
        shopProgress: open.shopProgress,
        activeShiftSnapshot: snap,
      },
      storage,
    );

    const restored = restoreRestaurantStateFromSnapshot(loadSavedProgress(storage));
    assert.ok(restored !== null);
    assert.equal(restored.orderStatus, orderStatus);
    assert.equal(restored.activeView, 'counter');
    assert.equal(restored.targetView, 'counter');
    assert.equal(
      restored.abandonmentDialogue !== null,
      orderStatus === 'abandoned',
      `${orderStatus} dialogue`,
    );
  }
});

test('saves holding a decorated room from earlier versions still load', () => {
  const storage = createMemoryStorage();
  const state = createInitialRestaurantState({ initialDayPhase: 'open' });
  const exported = JSON.parse(exportSaveDataJson(storage));
  const legacySave = exported.data;
  legacySave.dayNumber = 9;
  legacySave.money = 87.5;
  legacySave.restaurantCustomization = { schemaVersion: 2, roomStyle: 'custom' };
  legacySave.shopProgress = {
    ...state.shopProgress,
    ownedDecorations: [...state.shopProgress.ownedDecorations, 'counter_brass_tip_jar'],
    equippedDecorations: {
      ...state.shopProgress.equippedDecorations,
      counter: 'counter_brass_tip_jar',
    },
  };
  const imported = validateAndImportSaveJson(JSON.stringify(exported), storage);
  assert.equal(imported.ok, true);

  const loaded = loadSavedProgress(storage);
  assert.equal(loaded.dayNumber, 9);
  assert.equal(loaded.money, 87.5);
  assert.equal(loaded.shopProgress?.equippedDecorations.counter, 'counter_brass_tip_jar');
});
