import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENT_REWARDS } from '../day/economyConfig';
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
  transitionRestaurantState,
} from '../state/restaurantState';
import {
  SAVE_SCHEMA_VERSION,
  loadSavedProgress,
  saveGameProgress,
  type StorageAdapter,
} from '../state/saveStorage';
import { createDefaultUserSettings } from '../state/userSettings';
import { getMyPadNotificationCounts } from './mypadManager';
import { calculateReviewSummary } from './reviews';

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

function buildMatchingPlate(state: ReturnType<typeof createInitialRestaurantState>) {
  const spec = state.activeOrder.spec;
  let plate = placeServingPlate(createEmptyPlateState()).state;
  const chiliCount =
    spec.spiceLevel === 'spicy' ? 2 : spec.spiceLevel === 'medium' ? 1 : 0;

  for (let i = 0; i < spec.pieceCount; i += 1) {
    plate = placeShellInSlot(plate, i).state;
    plate = crackShellInSlot(plate, i).state;
    plate = fillShellInSlot(plate, i).state;
    if (spec.includeOnion) plate = applyGarnishToSlot(plate, i, 'onion').state;
    if (spec.includeCilantro) plate = applyGarnishToSlot(plate, i, 'cilantro').state;
    for (let c = 0; c < chiliCount; c += 1) {
      plate = applyGarnishToSlot(plate, i, 'chili').state;
    }
  }
  plate = pourTamarindTok(plate).state;
  if (spec.tokLevel === 'extra') {
    plate = pourTamarindTok(plate).state;
  }
  return plate;
}

function completeCurrentOrder(state: ReturnType<typeof createInitialRestaurantState>) {
  let s = transitionRestaurantState(state, { type: 'ACCEPT_ORDER' });
  s = transitionRestaurantState(s, { type: 'COMPLETE_TRANSITION' });
  const plate = buildMatchingPlate(s);
  s = transitionRestaurantState(s, { type: 'BRING_PLATE_TO_COUNTER', plate });
  s = transitionRestaurantState(s, { type: 'COMPLETE_TRANSITION' });
  s = transitionRestaurantState(s, { type: 'HANDOFF_PLATE' });
  return s;
}

test('MyPad Daily Goals update live on completed orders, claim Taka once, and refresh on next business day', () => {
  let state = createInitialRestaurantState({ initialDayPhase: 'open' });
  assert.equal(state.mypadProgress.dailyGoals.length, 3);
  assert.equal(state.mypadProgress.goalsDayNumber, 1);

  // Serve 3 perfect orders on Day 1
  for (let i = 0; i < 3; i += 1) {
    state = completeCurrentOrder(state);
    if (i < 2) {
      state = transitionRestaurantState(state, { type: 'BEGIN_CUSTOMER_LEAVE' });
      state = transitionRestaurantState(state, { type: 'SPAWN_NEXT_CUSTOMER' });
    }
  }

  const completedGoals = state.mypadProgress.dailyGoals.filter((g) => g.completed);
  assert.ok(completedGoals.length >= 1, 'Expected at least 1 completed daily goal after 3 perfect orders');

  const targetGoal = completedGoals[0]!;
  const beforeMoney = state.money;
  state = transitionRestaurantState(state, {
    type: 'CLAIM_DAILY_GOAL',
    goalId: targetGoal.id,
  });
  assert.equal(state.money, Number((beforeMoney + targetGoal.rewardTaka).toFixed(2)));
  assert.equal(
    state.mypadProgress.dailyGoals.find((g) => g.id === targetGoal.id)?.claimed,
    true,
  );

  // Duplicate claim is rejected cleanly
  const afterDup = transitionRestaurantState(state, {
    type: 'CLAIM_DAILY_GOAL',
    goalId: targetGoal.id,
  });
  assert.equal(afterDup.money, state.money);

  // Close day early -> preserves valid goal progress & unlocks Opening Day achievement
  state = transitionRestaurantState(state, { type: 'CLOSE_RESTAURANT_EARLY' });
  assert.ok(state.mypadProgress.completedAchievementDays['ach_first_shift'] === 1);

  // Next business day generates fresh Day 2 goals
  const day2 = transitionRestaurantState(state, { type: 'START_NEXT_DAY' });
  assert.equal(day2.mypadProgress.goalsDayNumber, 2);
  assert.equal(day2.mypadProgress.dailyGoals.length, 3);
  assert.equal(day2.mypadProgress.dailyGoals.every((g) => !g.claimed && g.current === 0), true);
});

test('MyPad Reviews derive only from real completed orders, never from abandoned orders, and persist without duplicates', () => {
  const storage = createMemoryStorage();
  let state = createInitialRestaurantState({ initialDayPhase: 'open' });
  assert.equal(state.mypadProgress.reviews.length, 0);

  // Abandoning an order at 0% patience must NOT create a review
  const abandoned = transitionRestaurantState(state, { type: 'ABANDON_ORDER' });
  assert.equal(abandoned.mypadProgress.reviews.length, 0);

  // Complete a real order -> creates exactly 1 review + increments unread review & neighbourhood badges
  state = completeCurrentOrder(state);
  assert.equal(state.mypadProgress.reviews.length, 1);
  const rev = state.mypadProgress.reviews[0]!;
  assert.equal(rev.stars, 5);
  assert.equal(rev.customerId, state.activeOrder.customerId);

  const summary = calculateReviewSummary(state.mypadProgress.reviews);
  assert.equal(summary.totalReviews, 1);
  assert.equal(summary.averageRating, 5);

  const badgesBefore = getMyPadNotificationCounts(
    state.mypadProgress,
    state.customerRecords,
  );
  assert.equal(badgesBefore.reviews, 1);
  assert.equal(badgesBefore.neighbourhood, 1);

  // Marking apps seen clears their unread badges
  state = transitionRestaurantState(state, {
    type: 'MARK_MYPAD_APP_SEEN',
    app: 'reviews',
  });
  state = transitionRestaurantState(state, {
    type: 'MARK_MYPAD_APP_SEEN',
    app: 'neighbourhood',
  });
  const badgesAfter = getMyPadNotificationCounts(
    state.mypadProgress,
    state.customerRecords,
  );
  assert.equal(badgesAfter.reviews, 0);
  assert.equal(badgesAfter.neighbourhood, 0);

  // Save Schema v4 persists MyPad progress across reloads cleanly
  saveGameProgress(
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
      mypadProgress: state.mypadProgress,
    },
    storage,
  );

  const reloaded = loadSavedProgress(storage);
  assert.equal(reloaded.version, SAVE_SCHEMA_VERSION);
  assert.equal(reloaded.mypadProgress?.reviews.length, 1);
  assert.equal(reloaded.mypadProgress?.seenReviewCount, 1);
  assert.equal(reloaded.mypadProgress?.seenCustomerIds.length, 1);
});

test('MyPad Achievements claim Taka reward strictly once', () => {
  let state = createInitialRestaurantState({ initialDayPhase: 'open' });
  state = transitionRestaurantState(state, { type: 'CLOSE_RESTAURANT_EARLY' });
  assert.equal(state.mypadProgress.completedAchievementDays['ach_first_shift'], 1);

  const moneyBefore = state.money;
  state = transitionRestaurantState(state, {
    type: 'CLAIM_ACHIEVEMENT',
    achievementId: 'ach_first_shift',
  });
  assert.equal(
    state.money,
    Number((moneyBefore + (ACHIEVEMENT_REWARDS.ach_first_shift ?? 0)).toFixed(2)),
  );
  assert.equal(state.mypadProgress.claimedAchievementIds.includes('ach_first_shift'), true);

  // Second claim rejected cleanly
  const dup = transitionRestaurantState(state, {
    type: 'CLAIM_ACHIEVEMENT',
    achievementId: 'ach_first_shift',
  });
  assert.equal(dup.money, state.money);
});
