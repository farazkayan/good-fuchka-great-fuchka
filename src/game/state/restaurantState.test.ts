import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAcceptOrder,
  canOpenPrep,
  canReturnToCounter,
  createInitialRestaurantState,
  DEFAULT_CUSTOMER_ORDER,
  getCameraScrollXForView,
  transitionRestaurantState,
} from './restaurantState';
import { GAME_WIDTH } from '../constants';

test('initial state starts at counter with a pending customer order', () => {
  const state = createInitialRestaurantState();

  assert.equal(state.activeView, 'counter');
  assert.equal(state.targetView, 'counter');
  assert.equal(state.orderStatus, 'pending');
  assert.equal(state.isTransitioning, false);
  assert.equal(state.activeOrder.id, DEFAULT_CUSTOMER_ORDER.id);
  assert.equal(canAcceptOrder(state), true);
  assert.equal(canOpenPrep(state), false);
  assert.equal(canReturnToCounter(state), false);
});

test('accepting an order marks it accepted and begins transitioning to prep', () => {
  const initial = createInitialRestaurantState();
  const transitioning = transitionRestaurantState(initial, { type: 'ACCEPT_ORDER' });

  assert.equal(transitioning.orderStatus, 'accepted');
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
