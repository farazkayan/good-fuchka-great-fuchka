import test from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOMER_ROSTER, getCustomerById } from '../customers/customerRoster';
import {
  PATIENCE_CONFIG,
  PATIENCE_THRESHOLDS,
  PATIENCE_TIP_MULTIPLIERS,
} from './patienceConfig';
import {
  applyClarificationPatiencePenalty,
  calculateOrderPatienceBudgetSeconds,
  calculatePatienceAdjustedTip,
  createCustomerPatienceState,
  resolvePatienceTier,
  tickCustomerPatience,
} from './patienceEngine';
import {
  getAbandonmentDialogue,
  getPatienceAdjustedReactionDialogue,
  getPatienceAwareReadyDialogue,
  getPatienceAwareWaitingDialogue,
} from './patienceReactions';
import {
  canClarifyOrder,
  canHandoffPlate,
  createInitialRestaurantState,
  transitionRestaurantState,
} from '../state/restaurantState';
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
import { evaluateFuchkaPlate } from '../prep/recipeEvaluator';
import type { FuchkaOrderSpec } from '../prep/recipes';

function buildMatchingPlate(spec: FuchkaOrderSpec): PlateState {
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
    if (spec.spiceLevel === 'medium' || spec.spiceLevel === 'spicy') {
      plate = applyGarnishToSlot(plate, i, 'chili').state;
    }
    if (spec.spiceLevel === 'spicy') {
      plate = applyGarnishToSlot(plate, i, 'chili').state;
    }
  }
  const targetTok = spec.tokLevel === 'extra' ? 2 : 1;
  for (let t = 0; t < targetTok; t += 1) {
    plate = pourTamarindTok(plate).state;
  }
  return plate;
}

test('new customer initializes at 100% patience in happy state', () => {
  const state = createInitialRestaurantState({ initialDayPhase: 'open' });
  assert.equal(state.customerPatience.current, 100);
  assert.equal(state.customerPatience.displayPercent, 100);
  assert.equal(state.customerPatience.tier, 'happy');
  assert.equal(state.customerPatience.abandoned, false);
  assert.equal(state.customerPatience.clarificationPenaltyApplied, false);
});

test('patience thresholds map cleanly across all five behavioural bands', () => {
  assert.equal(resolvePatienceTier(100), 'happy');
  assert.equal(resolvePatienceTier(PATIENCE_THRESHOLDS.happyMin), 'happy');
  assert.equal(resolvePatienceTier(74.4), 'waiting');
  assert.equal(resolvePatienceTier(PATIENCE_THRESHOLDS.waitingMin), 'waiting');
  assert.equal(resolvePatienceTier(50.4), 'impatient');
  assert.equal(resolvePatienceTier(PATIENCE_THRESHOLDS.impatientMin), 'impatient');
  assert.equal(resolvePatienceTier(25.4), 'very_impatient');
  assert.equal(resolvePatienceTier(1), 'very_impatient');
  assert.equal(resolvePatienceTier(0.2), 'very_impatient');
  assert.equal(resolvePatienceTier(0), 'left');
});

test('delta-time decay decreases patience smoothly and clamps large frame jumps', () => {
  const face001 = getCustomerById('FACE_001');
  const spec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount: 4,
    includeOnion: false,
    includeCilantro: false,
    spiceLevel: 'mild',
    tokLevel: 'regular',
  };
  const initial = createCustomerPatienceState(spec, face001);

  // One small 100ms frame
  const afterSmallTick = tickCustomerPatience(initial, 100);
  assert.ok(afterSmallTick.current < 100);
  assert.ok(afterSmallTick.current > 99);

  // Huge 30-second tab-switch stall must be clamped to MAX_DELTA_SECONDS (0.1s)
  const afterHugeJump = tickCustomerPatience(initial, 30_000);
  assert.equal(afterHugeJump.current, afterSmallTick.current);
});

test('patience continues uninterrupted across counter -> kitchen -> counter transitions without resetting', () => {
  let state = createInitialRestaurantState({ initialDayPhase: 'open' });

  // Wait at counter for 5 seconds (50 × 100ms ticks)
  for (let i = 0; i < 50; i += 1) {
    state = transitionRestaurantState(state, { type: 'TICK_PATIENCE', deltaMs: 100 });
  }
  const patienceBeforeAccept = state.customerPatience.current;
  assert.ok(patienceBeforeAccept < 100);

  // Accept order -> camera slides to kitchen
  state = transitionRestaurantState(state, { type: 'ACCEPT_ORDER' });
  assert.equal(state.customerPatience.current, patienceBeforeAccept);

  // Tick while transitioning and in prep view
  for (let i = 0; i < 20; i += 1) {
    state = transitionRestaurantState(state, { type: 'TICK_PATIENCE', deltaMs: 100 });
  }
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
  assert.equal(state.activeView, 'prep');
  const patienceInKitchen = state.customerPatience.current;
  assert.ok(patienceInKitchen < patienceBeforeAccept);

  // Prepare plate & press Serve to bring back to counter
  for (let i = 0; i < 40; i += 1) {
    state = transitionRestaurantState(state, { type: 'TICK_PATIENCE', deltaMs: 100 });
  }
  const plate = buildMatchingPlate(state.activeOrder.spec);
  state = transitionRestaurantState(state, {
    type: 'BRING_PLATE_TO_COUNTER',
    plate,
  });
  const patienceReturning = state.customerPatience.current;
  assert.ok(patienceReturning < patienceInKitchen);

  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
  assert.equal(state.activeView, 'counter');
  assert.equal(state.orderStatus, 'ready_to_serve');
  assert.equal(state.customerPatience.current, patienceReturning);

  // Still ticks while waiting for player to physically drag plate to customer
  for (let i = 0; i < 15; i += 1) {
    state = transitionRestaurantState(state, { type: 'TICK_PATIENCE', deltaMs: 100 });
  }
  assert.ok(state.customerPatience.current < patienceReturning);
});

test('clarification ("What?") deducts patience once and never double-penalizes the same order', () => {
  let state = createInitialRestaurantState({ initialDayPhase: 'open' });
  assert.equal(canClarifyOrder(state), true);

  state = transitionRestaurantState(state, { type: 'CLARIFY_ORDER' });
  assert.equal(
    state.customerPatience.current,
    100 - PATIENCE_CONFIG.CLARIFICATION_PENALTY,
  );
  assert.equal(state.customerPatience.clarificationPenaltyApplied, true);
  assert.equal(canClarifyOrder(state), false);

  // Repeated dispatch is safely ignored
  const afterRepeat = transitionRestaurantState(state, { type: 'CLARIFY_ORDER' });
  assert.equal(afterRepeat.customerPatience.current, state.customerPatience.current);

  // Direct engine guard also refuses duplicate penalty
  const directRepeat = applyClarificationPatiencePenalty(state.customerPatience);
  assert.equal(directRepeat.applied, false);
  assert.equal(directRepeat.patience.current, state.customerPatience.current);
});

test('customer personality modifiers, order complexity, and upgrade hooks scale decay fairly', () => {
  const simpleSpec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount: 4,
    includeOnion: false,
    includeCilantro: false,
    spiceLevel: 'mild',
    tokLevel: 'regular',
  };
  const complexSpec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount: 6,
    includeOnion: true,
    includeCilantro: true,
    spiceLevel: 'spicy',
    tokLevel: 'extra',
  };

  const simpleBudget = calculateOrderPatienceBudgetSeconds(simpleSpec);
  const complexBudget = calculateOrderPatienceBudgetSeconds(complexSpec);
  assert.ok(complexBudget > simpleBudget);

  const commuter = CUSTOMER_ROSTER.find((c) => c.personalityId === 'busy_commuter')!;
  const friendly = CUSTOMER_ROSTER.find((c) => c.personalityId === 'friendly')!;
  const commuterPatience = createCustomerPatienceState(simpleSpec, commuter);
  const friendlyPatience = createCustomerPatienceState(simpleSpec, friendly);
  assert.ok(commuterPatience.decayPerSecond > friendlyPatience.decayPerSecond);

  // Future upgrade hook slows patience decay cleanly
  const upgradedCommuter = createCustomerPatienceState(simpleSpec, commuter, {
    upgradeDecayMultiplier: 0.8,
  });
  assert.ok(upgradedCommuter.decayPerSecond < commuterPatience.decayPerSecond);
});

test('patience modifies tips and reactions while keeping food accuracy independent', () => {
  const state = createInitialRestaurantState({ initialDayPhase: 'open' });
  const perfectPlate = buildMatchingPlate(state.activeOrder.spec);

  const fastEval = evaluateFuchkaPlate(
    perfectPlate,
    state.activeOrder.spec,
    state.activeOrder.customerName,
    state.activeOrder.id,
    state.activeOrder.customerId,
    'happy',
  );
  const impatientEval = evaluateFuchkaPlate(
    perfectPlate,
    state.activeOrder.spec,
    state.activeOrder.customerName,
    state.activeOrder.id,
    state.activeOrder.customerId,
    'impatient',
  );
  const veryImpatientEval = evaluateFuchkaPlate(
    perfectPlate,
    state.activeOrder.spec,
    state.activeOrder.customerName,
    state.activeOrder.id,
    state.activeOrder.customerId,
    'very_impatient',
  );

  // Food accuracy & base price remain identical!
  assert.equal(fastEval.tier, 'perfect');
  assert.equal(impatientEval.tier, 'perfect');
  assert.equal(veryImpatientEval.tier, 'perfect');
  assert.equal(impatientEval.basePayment, fastEval.basePayment);
  assert.equal(veryImpatientEval.basePayment, fastEval.basePayment);

  // Tips step down proportionally with patience tier
  assert.ok(fastEval.tipAmount > impatientEval.tipAmount);
  assert.ok(impatientEval.tipAmount > veryImpatientEval.tipAmount);
  assert.equal(
    calculatePatienceAdjustedTip(2.0, 'impatient'),
    2.0 * PATIENCE_TIP_MULTIPLIERS.impatient,
  );

  // Incorrect food still fails accuracy even at 100% happy patience
  const wrongPlate = placeShellInSlot(placeServingPlate(createEmptyPlateState()).state, 0).state;
  const wrongFastEval = evaluateFuchkaPlate(
    wrongPlate,
    state.activeOrder.spec,
    state.activeOrder.customerName,
    state.activeOrder.id,
    state.activeOrder.customerId,
    'happy',
  );
  assert.equal(wrongFastEval.tier, 'needs_work');
  assert.equal(wrongFastEval.tipAmount, 0);

  // Patience-aware counter lines adapt when <= 50%
  assert.notEqual(
    getPatienceAwareWaitingDialogue('Take your time!', 'impatient', 1),
    'Take your time!',
  );
  assert.notEqual(
    getPatienceAwareReadyDialogue('Looks great!', 'very_impatient', 1),
    'Looks great!',
  );
  assert.ok(
    getPatienceAdjustedReactionDialogue('perfect', 'very_impatient', 'Great!', 2).length > 0,
  );
});

test('reaching 0% patience mid-kitchen triggers atomic abandonment, blocks handoff, awards $0, and spawns next customer at 100%', () => {
  let state = createInitialRestaurantState({ initialDayPhase: 'open' });
  const initialOrderId = state.activeOrder.id;
  const startingMoney = state.money;

  // Accept order and enter kitchen
  state = transitionRestaurantState(state, { type: 'ACCEPT_ORDER' });
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
  assert.equal(state.activeView, 'prep');

  // Spend real ingredient cost before abandoning
  state = transitionRestaurantState(state, {
    type: 'RECORD_INGREDIENT_COST',
    ingredient: 'shell',
  });
  const moneyAfterIngredient = state.money;
  assert.ok(moneyAfterIngredient < startingMoney);

  // Drain patience completely to 0% using speed multiplier
  let guard = 0;
  while (state.orderStatus !== 'abandoned' && guard < 2000) {
    state = transitionRestaurantState(state, {
      type: 'TICK_PATIENCE',
      deltaMs: 100,
      speedMultiplier: 10,
    });
    guard += 1;
  }

  assert.equal(state.orderStatus, 'abandoned');
  assert.equal(state.customerPatience.current, 0);
  assert.equal(state.customerPatience.displayPercent, 0);
  assert.equal(state.customerPatience.tier, 'left');
  assert.equal(state.customerPatience.abandoned, true);
  assert.equal(state.lastPayout, 0);
  assert.equal(state.money, moneyAfterIngredient); // Zero sale/tip; spent ingredient costs stay
  assert.equal(state.preparedPlate, null);
  assert.equal(state.targetView, 'counter');
  assert.equal(state.isTransitioning, true);
  assert.equal(state.dailyStats.abandonedOrders, 1);
  assert.ok((state.abandonmentDialogue ?? '').length > 0);
  assert.equal(canHandoffPlate(state), false);

  // Duplicate abandonment or late ticks cannot double-trigger abandonment stats
  const afterExtraAbandon = transitionRestaurantState(state, { type: 'ABANDON_ORDER' });
  assert.equal(afterExtraAbandon.dailyStats.abandonedOrders, 1);
  assert.equal(afterExtraAbandon.customerHappiness, state.customerHappiness);

  // Complete camera return to counter -> customer leaves -> next customer arrives cleanly at 100%
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
  assert.equal(state.activeView, 'counter');

  state = transitionRestaurantState(state, { type: 'BEGIN_CUSTOMER_LEAVE' });
  assert.equal(state.orderStatus, 'leaving');

  state = transitionRestaurantState(state, { type: 'SPAWN_NEXT_CUSTOMER' });
  assert.equal(state.orderStatus, 'pending');
  assert.equal(state.activeOrder.id, initialOrderId + 1);
  assert.equal(state.customerPatience.current, 100);
  assert.equal(state.customerPatience.displayPercent, 100);
  assert.equal(state.customerPatience.tier, 'happy');
  assert.equal(state.customerPatience.abandoned, false);
  assert.equal(state.abandonmentDialogue, null);
  assert.equal(state.completedOrderCount, 0); // Abandoned order does NOT count as served
});

test('pausing stops both patience decay and day clock progression without penalizing the player', () => {
  let state = createInitialRestaurantState({ initialDayPhase: 'open' });
  state = transitionRestaurantState(state, { type: 'SET_PAUSED', paused: true });
  assert.equal(state.isPaused, true);

  const beforePatience = state.customerPatience.current;
  const beforeClock = state.clockMinutes;

  for (let i = 0; i < 40; i += 1) {
    state = transitionRestaurantState(state, { type: 'TICK_PATIENCE', deltaMs: 100 });
    state = transitionRestaurantState(state, { type: 'TICK_CLOCK', deltaMs: 100 });
  }

  assert.equal(state.customerPatience.current, beforePatience);
  assert.equal(state.clockMinutes, beforeClock);

  // Unpausing resumes decay cleanly
  state = transitionRestaurantState(state, { type: 'SET_PAUSED', paused: false });
  state = transitionRestaurantState(state, { type: 'TICK_PATIENCE', deltaMs: 100 });
  assert.ok(state.customerPatience.current < beforePatience);
});

test('abandonment dialogue uses character-specific voice where defined', () => {
  const spiceChar = CUSTOMER_ROSTER.find((c) => c.personalityId === 'spice_enthusiast')!;
  const commuterChar = CUSTOMER_ROSTER.find((c) => c.personalityId === 'busy_commuter')!;
  const lineA = getAbandonmentDialogue(spiceChar.id, 1);
  const lineB = getAbandonmentDialogue(commuterChar.id, 1);
  assert.notEqual(lineA, lineB);
  assert.ok(lineA.length > 10);
  assert.ok(lineB.length > 10);
});
