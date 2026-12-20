import test from 'node:test';
import assert from 'node:assert/strict';
import { MENU_PRICING_CONFIG, TIP_ECONOMY_CONFIG } from '../day/economyConfig';
import {
  canAcceptOrder,
  canClarifyOrder,
  canOpenPrep,
  canReturnToCounter,
  createInitialRestaurantState,
  DEFAULT_CUSTOMER_ORDER,
  getCameraScrollXForView,
  transitionRestaurantState,
} from './restaurantState';
import { GAME_WIDTH } from '../constants';

test('initial state starts at counter with a pending customer order and Day 1 HUD', () => {
  const state = createInitialRestaurantState();

  assert.equal(state.activeView, 'counter');
  assert.equal(state.targetView, 'counter');
  assert.equal(state.orderStatus, 'pending');
  assert.equal(state.dialogueStage, 'initial');
  assert.equal(state.isTransitioning, false);
  assert.equal(state.dayNumber, 1);
  assert.equal(state.money, 25.0);
  assert.equal(state.customerHappiness, 100);
  assert.equal(state.activeOrder.id, DEFAULT_CUSTOMER_ORDER.id);
  assert.equal(canClarifyOrder(state), true);
  assert.equal(canAcceptOrder(state), true);
  assert.equal(canOpenPrep(state), false);
  assert.equal(canReturnToCounter(state), false);
});

test('clarifying an order advances dialogue without leaving counter and still permits accepting', () => {
  const initial = createInitialRestaurantState();
  const clarified = transitionRestaurantState(initial, { type: 'CLARIFY_ORDER' });

  assert.equal(clarified.dialogueStage, 'clarified');
  assert.equal(clarified.orderStatus, 'pending');
  assert.equal(clarified.activeView, 'counter');
  assert.equal(clarified.isTransitioning, false);
  assert.equal(canClarifyOrder(clarified), false);
  assert.equal(canAcceptOrder(clarified), true);

  // Duplicate clarification is a no-op
  const duplicate = transitionRestaurantState(clarified, { type: 'CLARIFY_ORDER' });
  assert.equal(duplicate, clarified);

  // Accepting after clarification transitions to prep
  const accepted = transitionRestaurantState(clarified, { type: 'ACCEPT_ORDER' });
  assert.equal(accepted.orderStatus, 'accepted');
  assert.equal(accepted.dialogueStage, 'accepted');
  assert.equal(accepted.targetView, 'prep');
  assert.equal(accepted.isTransitioning, true);
});

test('accepting an order marks it accepted and begins transitioning to prep', () => {
  const initial = createInitialRestaurantState();
  const transitioning = transitionRestaurantState(initial, { type: 'ACCEPT_ORDER' });

  assert.equal(transitioning.orderStatus, 'accepted');
  assert.equal(transitioning.dialogueStage, 'accepted');
  assert.equal(transitioning.targetView, 'prep');
  assert.equal(transitioning.activeView, 'counter');
  assert.equal(transitioning.isTransitioning, true);

  // Guard against duplicate or conflicting actions while camera is moving
  const ignoredReturn = transitionRestaurantState(transitioning, {
    type: 'RETURN_TO_COUNTER',
  });
  assert.equal(ignoredReturn, transitioning);

  const arrivedPrep = transitionRestaurantState(transitioning, {
    type: 'COMPLETE_TRANSITION',
  });
  assert.equal(arrivedPrep.activeView, 'prep');
  assert.equal(arrivedPrep.isTransitioning, false);
  assert.equal(canReturnToCounter(arrivedPrep), true);
  assert.equal(canAcceptOrder(arrivedPrep), false);
});

test('returning to counter preserves accepted order and allows reopening prep', () => {
  let state = createInitialRestaurantState();
  state = transitionRestaurantState(state, { type: 'ACCEPT_ORDER' });
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });

  // Return to counter
  state = transitionRestaurantState(state, { type: 'RETURN_TO_COUNTER' });
  assert.equal(state.isTransitioning, true);
  assert.equal(state.targetView, 'counter');

  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
  assert.equal(state.activeView, 'counter');
  assert.equal(state.orderStatus, 'accepted');
  assert.equal(state.dialogueStage, 'accepted');
  assert.equal(state.isTransitioning, false);
  assert.equal(canOpenPrep(state), true);

  // Reopen prep cleanly
  state = transitionRestaurantState(state, { type: 'OPEN_PREP' });
  assert.equal(state.isTransitioning, true);
  assert.equal(state.targetView, 'prep');

  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
  assert.equal(state.activeView, 'prep');
  assert.equal(state.isTransitioning, false);
});

test('camera scroll offsets align to logical 1280px view panels', () => {
  assert.equal(getCameraScrollXForView('counter'), 0);
  assert.equal(getCameraScrollXForView('prep'), GAME_WIDTH);
  assert.equal(GAME_WIDTH, 1280);
});

test('pressing Serve returns to counter with plate preserved without auto-evaluating or paying', () => {
  let state = createInitialRestaurantState();
  state = transitionRestaurantState(state, { type: 'ACCEPT_ORDER' });
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });

  const perfectPlate = {
    hasPlate: true,
    tokLevel: 2 as const,
    slots: Array.from({ length: 6 }, (_, index) => ({
      index,
      stage: 'filled' as const,
      hasOnion: true,
      hasCilantro: true,
      chiliLevel: 1 as const,
    })),
  };

  state = transitionRestaurantState(state, {
    type: 'BRING_PLATE_TO_COUNTER',
    plate: perfectPlate,
  });

  assert.equal(state.orderStatus, 'ready_to_serve');
  assert.equal(state.dialogueStage, 'ready_to_serve');
  assert.equal(state.targetView, 'counter');
  assert.equal(state.isTransitioning, true);
  assert.equal(state.preparedPlate, perfectPlate);
  assert.equal(state.evaluation, null);
  assert.equal(state.orderEvaluated, false);
  assert.equal(state.money, 25.0);

  // Finish camera return to counter
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
  assert.equal(state.activeView, 'counter');
  assert.equal(state.isTransitioning, false);
  assert.equal(state.orderStatus, 'ready_to_serve');

  // Cannot spawn next customer before handoff and exit
  const blockedEarlySpawn = transitionRestaurantState(state, {
    type: 'SPAWN_NEXT_CUSTOMER',
  });
  assert.equal(blockedEarlySpawn, state);

  // Physical handoff evaluates once and awards payment + tip once
  const reacted = transitionRestaurantState(state, { type: 'HANDOFF_PLATE' });
  assert.equal(reacted.orderStatus, 'reacting');
  assert.equal(reacted.orderEvaluated, true);
  assert.equal(reacted.evaluation?.tier, 'perfect');
  const expectedBase = Number(
    (
      MENU_PRICING_CONFIG.classicBaseByPieces[6] +
      MENU_PRICING_CONFIG.extraTokSurcharge
    ).toFixed(2),
  );
  assert.equal(reacted.evaluation?.basePayment, expectedBase);
  assert.ok((reacted.evaluation?.tipAmount ?? 0) >= TIP_ECONOMY_CONFIG.classicPerfectBaseTip[6]);
  const expectedPayout = reacted.evaluation!.totalPayout;
  const expectedWallet = Number((25.0 + expectedPayout).toFixed(2));
  assert.equal(reacted.money, expectedWallet);

  // Duplicate handoff is a strict no-op (no double payment!)
  const duplicateHandoff = transitionRestaurantState(reacted, {
    type: 'HANDOFF_PLATE',
  });
  assert.equal(duplicateHandoff, reacted);
  assert.equal(duplicateHandoff.money, expectedWallet);

  // Next customer cannot spawn while current customer is still reacting
  const blockedDuringReaction = transitionRestaurantState(reacted, {
    type: 'SPAWN_NEXT_CUSTOMER',
  });
  assert.equal(blockedDuringReaction, reacted);

  // Customer leaves, clearing prepared plate
  const leaving = transitionRestaurantState(reacted, {
    type: 'BEGIN_CUSTOMER_LEAVE',
  });
  assert.equal(leaving.orderStatus, 'leaving');
  assert.equal(leaving.preparedPlate, null);

  // Next customer spawns only after leaving begins/completes
  const nextCustomer = transitionRestaurantState(leaving, {
    type: 'SPAWN_NEXT_CUSTOMER',
  });
  assert.equal(nextCustomer.orderStatus, 'pending');
  assert.equal(nextCustomer.dialogueStage, 'initial');
  assert.equal(nextCustomer.activeOrder.id, 2);
  assert.notEqual(nextCustomer.activeOrder.customerId, 'FACE_001');
  assert.equal(nextCustomer.completedOrderCount, 1);
  assert.equal(nextCustomer.timeLabel, '12:00 PM');
  assert.equal(nextCustomer.money, expectedWallet);

  // Duplicate spawn is blocked once next customer is active
  const duplicateSpawn = transitionRestaurantState(nextCustomer, {
    type: 'SPAWN_NEXT_CUSTOMER',
  });
  assert.equal(duplicateSpawn, nextCustomer);
});

test('incomplete or incorrect orders lower satisfaction and skip perfect compliments', () => {
  let state = createInitialRestaurantState();
  state = transitionRestaurantState(state, { type: 'ACCEPT_ORDER' });
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });

  // Only 2 uncracked shells and no tok
  const badPlate = {
    hasPlate: true,
    tokLevel: 0 as const,
    slots: Array.from({ length: 6 }, (_, index) => ({
      index,
      stage: index < 2 ? ('whole' as const) : ('empty' as const),
      hasOnion: false,
      hasCilantro: false,
      chiliLevel: 0 as const,
    })),
  };

  state = transitionRestaurantState(state, {
    type: 'BRING_PLATE_TO_COUNTER',
    plate: badPlate,
  });
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
  state = transitionRestaurantState(state, { type: 'HANDOFF_PLATE' });

  assert.equal(state.evaluation?.tier, 'needs_work');
  assert.equal(state.evaluation?.customerExpression, 'neutral');
  assert.equal(state.evaluation?.tipAmount, 0);
  assert.equal(state.evaluation?.totalPayout, 0);
  assert.equal(state.money, 25.0);
  assert.ok(state.customerHappiness < 100);
});
