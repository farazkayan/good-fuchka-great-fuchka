import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_CLOCK_CONFIG,
  advanceDayClock,
  formatClockMinutes,
  isClosingTime,
} from './dayClock';
import { DAILY_OPERATING_RENT, calculateNetProfit, roundCurrency } from './economy';
import { getDayReceiptSummary } from './dailyStats';
import {
  createInitialRestaurantState,
  transitionRestaurantState,
} from '../state/restaurantState';
import {
  clearSavedProgress,
  loadSavedProgress,
  saveGameProgress,
  type StorageAdapter,
} from '../state/saveStorage';
import {
  applyGarnishToSlot,
  crackShellInSlot,
  createEmptyPlateState,
  fillShellInSlot,
  placeServingPlate,
  placeShellInSlot,
  pourTamarindTok,
  type PlateState,
} from '../prep/prepState';
import type { FuchkaOrderSpec } from '../prep/recipes';

function buildPlateForSpec(spec: FuchkaOrderSpec): PlateState {
  let plate = placeServingPlate(createEmptyPlateState()).state;
  for (let i = 0; i < spec.pieceCount; i += 1) {
    plate = placeShellInSlot(plate, i).state;
    plate = crackShellInSlot(plate, i).state;
    plate = fillShellInSlot(plate, i).state;
    if (spec.includeOnion) {
      plate = applyGarnishToSlot(plate, i, 'onion').state;
    }
    if (spec.includeCilantro) {
      plate = applyGarnishToSlot(plate, i, 'cilantro').state;
    }
    const chiliHits =
      spec.spiceLevel === 'spicy' ? 2 : spec.spiceLevel === 'medium' ? 1 : 0;
    for (let c = 0; c < chiliHits; c += 1) {
      plate = applyGarnishToSlot(plate, i, 'chili').state;
    }
  }
  const tokPours = spec.tokLevel === 'extra' ? 2 : 1;
  for (let t = 0; t < tokPours; t += 1) {
    plate = pourTamarindTok(plate).state;
  }
  return plate;
}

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

test('working-day clock advances smoothly from 12:00 PM and clamps at 9:00 PM closing time', () => {
  let mins: number = DAY_CLOCK_CONFIG.OPEN_MINUTES;
  assert.equal(formatClockMinutes(mins), '12:00 PM');
  assert.equal(isClosingTime(mins), false);

  // Advance 60 real seconds in 250ms ticks
  for (let i = 0; i < 240; i += 1) {
    mins = advanceDayClock(mins, 250, 1);
  }
  assert.ok(mins > DAY_CLOCK_CONFIG.OPEN_MINUTES);
  assert.equal(isClosingTime(mins), false);

  // Advance well past closing time -> clamps strictly to 9:00 PM
  for (let i = 0; i < 600; i += 1) {
    mins = advanceDayClock(mins, 250, 2);
  }
  assert.equal(mins, DAY_CLOCK_CONFIG.CLOSE_MINUTES);
  assert.equal(formatClockMinutes(mins), '9:00 PM');
  assert.equal(isClosingTime(mins), true);
});

test('full working day tracks real ingredient expenses, sales, tips, refunds, rent, and exact net profit', () => {
  let state = createInitialRestaurantState({ initialDayPhase: 'opening' });
  const openingBalance = state.money;
  assert.equal(state.dayPhase, 'opening');

  // Opening sequence completes
  state = transitionRestaurantState(state, { type: 'FINISH_DAY_OPENING' });
  assert.equal(state.dayPhase, 'open');

  // --- Customer #1: Perfect order ---
  const spec1 = state.activeOrder.spec;
  state = transitionRestaurantState(state, { type: 'ACCEPT_ORDER' });
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });

  // Record real ingredient costs for Customer #1's plate
  for (let i = 0; i < spec1.pieceCount; i += 1) {
    state = transitionRestaurantState(state, {
      type: 'RECORD_INGREDIENT_COST',
      ingredient: 'shell',
    });
    state = transitionRestaurantState(state, {
      type: 'RECORD_INGREDIENT_COST',
      ingredient: 'aloo_chola',
    });
  }
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'tok_pour',
  });

  state = transitionRestaurantState(state, {
    type: 'BRING_PLATE_TO_COUNTER',
    plate: buildPlateForSpec(spec1),
  });
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
  state = transitionRestaurantState(state, { type: 'HANDOFF_PLATE' });
  assert.equal(state.evaluation?.tier, 'perfect');

  state = transitionRestaurantState(state, { type: 'BEGIN_CUSTOMER_LEAVE' });
  state = transitionRestaurantState(state, { type: 'SPAWN_NEXT_CUSTOMER' });
  assert.equal(state.dayPhase, 'open');

  // --- Customer #2: Closing time hits WHILE active order is in progress! ---
  // Customer #2 MUST finish cleanly, and then NO customer #3 spawns.
  state = transitionRestaurantState(state, { type: 'ACCEPT_ORDER' });
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });

  // Fast-forward clock to 9:00 PM closing time mid-order
  for (let i = 0; i < 1000; i += 1) {
    state = transitionRestaurantState(state, {
      type: 'TICK_CLOCK',
      deltaMs: 250,
      speedMultiplier: 5,
    });
  }
  assert.equal(state.isClosingTimeReached, true);
  assert.equal(state.timeLabel, '9:00 PM');
  assert.equal(state.dayPhase, 'open'); // active customer finishes cleanly!

  // Serve an intentionally incomplete plate to verify real refund accounting
  let badPlate = placeServingPlate(createEmptyPlateState()).state;
  badPlate = placeShellInSlot(badPlate, 0).state;
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'shell',
  });
  state = transitionRestaurantState(state, {
    type: 'BRING_PLATE_TO_COUNTER',
    plate: badPlate,
  });
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
  state = transitionRestaurantState(state, { type: 'HANDOFF_PLATE' });
  assert.equal(state.evaluation?.tier, 'needs_work');
  assert.ok((state.evaluation?.refundAmount ?? 0) > 0);

  // Customer #2 leaves -> closing time reached -> transitions to 'closing' instead of spawning Customer #3
  state = transitionRestaurantState(state, { type: 'BEGIN_CUSTOMER_LEAVE' });
  state = transitionRestaurantState(state, { type: 'SPAWN_NEXT_CUSTOMER' });
  assert.equal(state.dayPhase, 'closing');

  // Finalize day end -> deducts daily rent exactly ONCE
  state = transitionRestaurantState(state, { type: 'FINALIZE_DAY_END' });
  assert.equal(state.dayPhase, 'day_end');
  assert.equal(state.dailyStats.settled, true);
  assert.equal(state.dailyStats.operatingExpenses, DAILY_OPERATING_RENT);

  // Repeated FINALIZE_DAY_END is a strict no-op (never double-deducts rent!)
  const moneyAfterFirstSettle = state.money;
  state = transitionRestaurantState(state, { type: 'FINALIZE_DAY_END' });
  assert.equal(state.money, moneyAfterFirstSettle);
  assert.equal(state.dailyStats.operatingExpenses, DAILY_OPERATING_RENT);

  // Verify canonical Net Profit identity to the exact cent!
  const receipt = getDayReceiptSummary(state.dailyStats, state.money);
  const expectedNetProfit = calculateNetProfit({
    salesTotal: receipt.salesTotal,
    tipsTotal: receipt.tipsTotal,
    refundsTotal: receipt.refundsTotal,
    ingredientCosts: receipt.ingredientCosts,
    operatingExpenses: receipt.operatingExpenses,
  });
  assert.equal(receipt.netProfit, expectedNetProfit);
  assert.equal(
    roundCurrency(openingBalance + receipt.netProfit),
    receipt.closingBalance,
  );
  assert.equal(receipt.customersServed, 2);
  assert.equal(receipt.perfectOrders, 1);

  // Start Next Day -> Day 2, preserves money & visit history, resets daily stats & clock
  const day1ClosingMoney = state.money;
  state = transitionRestaurantState(state, { type: 'START_NEXT_DAY' });
  assert.equal(state.dayNumber, 2);
  assert.equal(state.dayPhase, 'opening');
  assert.equal(state.timeLabel, '12:00 PM');
  assert.equal(state.money, day1ClosingMoney);
  assert.equal(state.dailyStats.openingBalance, day1ClosingMoney);
  assert.equal(state.dailyStats.customersServed, 0);
  assert.equal(state.dailyStats.salesTotal, 0);
  assert.equal(state.dailyStats.operatingExpenses, 0);
  assert.equal(state.dailyStats.settled, false);
  assert.ok(Object.keys(state.customerRecords).length >= 2);
});

test('localStorage persistence preserves day, balance, customer records, and prevents double-settling on receipt reload', () => {
  const storage = createMemoryStorage();

  // Corrupt data safely falls back to defaults
  storage.setItem('gfgf_restaurant_save_v1', '{broken-json');
  const fallback = loadSavedProgress(storage);
  assert.equal(fallback.dayNumber, 1);
  assert.equal(fallback.money, 25);

  // Save settled Day 1 while on Day-End Receipt (pendingNextDay: true)
  saveGameProgress(
    {
      dayNumber: 1,
      money: 41.75,
      customerHappiness: 96,
      totalOrdersCompleted: 4,
      customerRecords: {
        FACE_001: {
          customerId: 'FACE_001',
          visitCount: 2,
          perfectCount: 2,
          lastTier: 'perfect',
          lastVisitDay: 1,
        },
      },
      unlocks: ['classic_fuchka'],
      settings: { soundEnabled: true },
      pendingNextDay: true,
    },
    storage,
  );

  // Reloading advances cleanly to Day 2 with exact balance & customer memory intact
  const loaded = loadSavedProgress(storage);
  assert.equal(loaded.dayNumber, 2);
  assert.equal(loaded.money, 41.75);
  assert.equal(loaded.customerHappiness, 96);
  assert.equal(loaded.customerRecords.FACE_001?.visitCount, 2);
  assert.equal(loaded.pendingNextDay, false);

  clearSavedProgress(storage);
  assert.equal(loadSavedProgress(storage).dayNumber, 1);
});
