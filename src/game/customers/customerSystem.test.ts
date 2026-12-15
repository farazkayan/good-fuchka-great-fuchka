import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOMER_PERSONALITIES,
  PERSONALITY_IDS,
  getPersonalityProfile,
} from './customerPersonalities';
import { CUSTOMER_ROSTER, getCustomerById } from './customerRoster';
import {
  buildOrderForCustomer,
  recordCustomerVisit,
  spawnNextCustomerOrder,
} from './customerSpawner';
import type { CustomerVisitRecord } from './customerTypes';
import { generateCustomerOrder } from './orderGenerator';
import { createCustomerPatienceState } from '../patience/patienceEngine';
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
import { createCustomerReviewRecord } from '../mypad/reviews';
import {
  createActiveShiftSnapshot,
  createInitialRestaurantState,
  restoreRestaurantStateFromSnapshot,
} from '../state/restaurantState';
import {
  loadSavedProgress,
  saveGameProgress,
  type StorageAdapter,
} from '../state/saveStorage';
import { createDefaultUserSettings } from '../state/userSettings';

test('customer roster defines 12 distinct multicultural illustrated characters with unique dialogue and preferences', () => {
  assert.ok(CUSTOMER_ROSTER.length >= 8 && CUSTOMER_ROSTER.length <= 12);
  assert.equal(CUSTOMER_ROSTER.length, 12);

  const ids = new Set<string>();
  const names = new Set<string>();
  const archetypes = new Set<string>();
  const neutralTextures = new Set<string>();

  for (const character of CUSTOMER_ROSTER) {
    assert.ok(!ids.has(character.id), `Duplicate id: ${character.id}`);
    assert.ok(!names.has(character.name), `Duplicate name: ${character.name}`);
    assert.ok(
      !archetypes.has(character.archetype),
      `Duplicate archetype: ${character.archetype}`,
    );
    assert.ok(
      !neutralTextures.has(character.visuals.neutralTexture),
      `Duplicate texture: ${character.visuals.neutralTexture}`,
    );

    ids.add(character.id);
    names.add(character.name);
    archetypes.add(character.archetype);
    neutralTextures.add(character.visuals.neutralTexture);

    assert.ok(character.orderVariants.length >= 1);
    assert.ok(character.waitingLines.length >= 2);
    assert.ok(character.readyLines.length >= 2);
    assert.ok(character.reactions.perfect.length >= 2);
    assert.ok(character.reactions.good.length >= 2);
    assert.ok(character.reactions.needsWork.length >= 2);

    for (const variant of character.orderVariants) {
      assert.ok(variant.spec.pieceCount === 4 || variant.spec.pieceCount === 6);
      assert.ok(variant.requestLines.length >= 1);
      assert.ok(variant.clarificationLine.length > 10);
    }
  }
});

test('weighted customer spawner never repeats customers back-to-back and delivers rich cast variety', () => {
  let recent: string[] = ['clara'];
  let records: Record<string, CustomerVisitRecord> = {};
  const seen = new Set<string>(['clara']);

  for (let i = 2; i <= 40; i += 1) {
    const prevId = recent[recent.length - 1];
    const order = spawnNextCustomerOrder({
      orderId: i,
      dayNumber: Math.ceil(i / 8),
      recentCustomerIds: recent,
      visitRecords: records,
    });

    assert.notEqual(
      order.customerId,
      prevId,
      `Customer ${order.customerId} repeated immediately on order #${i}`,
    );

    seen.add(order.customerId);
    records = recordCustomerVisit(records, order.customerId, 'perfect', 1);
    recent = [...recent.slice(-4), order.customerId];
  }

  assert.ok(
    seen.size >= 9,
    `Expected broad cast variety (>=9 unique characters), saw ${seen.size}`,
  );
});

test('returning visit records trigger personalized returning-customer dialogue', () => {
  const nabil = getCustomerById('nabil');
  const firstOrder = buildOrderForCustomer(nabil, {
    orderId: 1,
    random: () => 0,
  });
  assert.equal(firstOrder.isReturningCustomer, false);

  const records = recordCustomerVisit({}, 'nabil', 'perfect', 1);
  assert.equal(records.nabil?.visitCount, 1);
  assert.equal(records.nabil?.perfectCount, 1);

  const secondOrder = buildOrderForCustomer(nabil, {
    orderId: 2,
    visitRecord: records.nabil,
    random: () => 0,
  });
  assert.equal(secondOrder.isReturningCustomer, true);
  assert.notEqual(secondOrder.requestDialogue, firstOrder.requestDialogue);
});

function buildPlateForSpec(spec: FuchkaOrderSpec): PlateState {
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
    if (spec.includeBhajaMasala) {
      plate = applyGarnishToSlot(plate, i, 'bhaja_masala').state;
    }
    if (spec.includeBlackSalt) {
      plate = applyGarnishToSlot(plate, i, 'black_salt').state;
    }
  }
  plate = pourTamarindTok(plate).state;
  if (spec.tokLevel === 'extra') {
    plate = pourTamarindTok(plate).state;
  }
  return plate;
}

test('all 6 behavioral personality archetypes are covered and produce distinguishable gameplay behavior', () => {
  const represented = new Set(CUSTOMER_ROSTER.map((c) => c.personalityId));
  for (const id of PERSONALITY_IDS) {
    assert.ok(represented.has(id), `Expected personality archetype "${id}" in roster`);
    assert.ok(CUSTOMER_PERSONALITIES[id].label.length > 0);
  }

  const baseSpec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount: 6,
    spiceLevel: 'medium',
    tokLevel: 'regular',
    includeOnion: true,
    includeCilantro: true,
  };

  // Busy commuter drains patience faster than Friendly neighbor
  const marcus = getCustomerById('marcus');
  const eleanor = getCustomerById('eleanor');
  assert.equal(marcus.personalityId, 'busy_commuter');
  assert.equal(eleanor.personalityId, 'friendly');
  const marcusPatience = createCustomerPatienceState(baseSpec, marcus);
  const eleanorPatience = createCustomerPatienceState(baseSpec, eleanor);
  assert.ok(marcusPatience.decayPerSecond > eleanorPatience.decayPerSecond);

  // Busy commuter rewards fast accurate service with a higher tip than waiting service
  const perfectPlate = buildPlateForSpec(baseSpec);
  const fastCommuter = evaluateFuchkaPlate(
    perfectPlate,
    baseSpec,
    marcus.name,
    2,
    marcus.id,
    'happy',
  );
  const slowCommuter = evaluateFuchkaPlate(
    perfectPlate,
    baseSpec,
    marcus.name,
    2,
    marcus.id,
    'waiting',
  );
  assert.equal(fastCommuter.isFastService, true);
  assert.ok(fastCommuter.tipAmount > slowCommuter.tipAmount);
  assert.ok(
    getPersonalityProfile('busy_commuter').fastServiceTipBonus > 0,
  );

  // First-timer is more forgiving on minor mistakes than Detail-Oriented Foodie
  const minorMistakePlate = buildPlateForSpec({
    ...baseSpec,
    includeOnion: false,
  });
  const sofia = getCustomerById('sofia');
  const julian = getCustomerById('julian');
  assert.equal(sofia.personalityId, 'first_timer');
  assert.equal(julian.personalityId, 'detail_foodie');
  const firstTimerEval = evaluateFuchkaPlate(
    minorMistakePlate,
    baseSpec,
    sofia.name,
    3,
    sofia.id,
    'happy',
  );
  const foodieEval = evaluateFuchkaPlate(
    minorMistakePlate,
    baseSpec,
    julian.name,
    3,
    julian.id,
    'happy',
  );
  assert.equal(firstTimerEval.tier, 'good');
  assert.equal(foodieEval.tier, 'good');
  assert.ok(
    firstTimerEval.satisfactionDelta > foodieEval.satisfactionDelta,
    'First-timer should penalize a minor mistake less harshly than a detail-oriented foodie',
  );
});

test('order generator produces varied valid specs, scales with day progression, never requests locked seasonings, and keeps dialogue aligned with spec', () => {
  const day1Pieces = new Set<number>();
  const day5Pieces = new Set<number>();
  const day5Spices = new Set<string>();
  const day5Complexities = new Set<string>();
  let day1ParticularCount = 0;
  let day5ParticularCount = 0;

  for (let i = 1; i <= 40; i += 1) {
    const char = CUSTOMER_ROSTER[i % CUSTOMER_ROSTER.length]!;

    // Day 1 with NO unlocked seasonings
    const d1Order = generateCustomerOrder(char, {
      orderId: i,
      dayNumber: 1,
      unlockedIngredients: ['shells', 'aloo_chola', 'onion', 'cilantro', 'chili', 'tamarind_tok'],
    });
    assert.equal(d1Order.spec.dish, 'classic_fuchka');
    assert.equal(d1Order.spec.includeBhajaMasala ?? false, false);
    assert.equal(d1Order.spec.includeBlackSalt ?? false, false);
    assert.ok(d1Order.spec.pieceCount === 4 || d1Order.spec.pieceCount === 6);
    day1Pieces.add(d1Order.spec.pieceCount);
    if (d1Order.complexity === 'particular') day1ParticularCount += 1;

    // Verify dialogue & clarification agree with internal spec
    if (!d1Order.spec.includeOnion) {
      assert.match(d1Order.clarificationDialogue, /NO onions/i);
    }
    if (!d1Order.spec.includeCilantro) {
      assert.match(d1Order.clarificationDialogue, /NO cilantro/i);
    }
    if (d1Order.spec.tokLevel === 'extra') {
      assert.match(d1Order.clarificationDialogue, /extra \(2×\) tamarind tok/i);
    } else {
      assert.match(d1Order.clarificationDialogue, /regular \(1×\) tamarind tok/i);
    }

    // Day 5 with unlocked seasonings
    const d5Order = generateCustomerOrder(char, {
      orderId: 100 + i,
      dayNumber: 5,
      unlockedIngredients: [
        'shells',
        'aloo_chola',
        'onion',
        'cilantro',
        'chili',
        'tamarind_tok',
        'bhaja_masala',
        'black_salt',
      ],
    });
    assert.ok(d5Order.spec.pieceCount >= 3 && d5Order.spec.pieceCount <= 6);
    day5Pieces.add(d5Order.spec.pieceCount);
    day5Spices.add(d5Order.spec.spiceLevel);
    day5Complexities.add(d5Order.complexity ?? 'simple');
    if (d5Order.complexity === 'particular') day5ParticularCount += 1;

    // Every generated order must evaluate to 100% perfect when prepared to spec
    const matchingPlate = buildPlateForSpec(d5Order.spec);
    const evalRes = evaluateFuchkaPlate(
      matchingPlate,
      d5Order.spec,
      d5Order.customerName,
      d5Order.id,
      d5Order.customerId,
      'happy',
    );
    assert.equal(evalRes.tier, 'perfect');
    assert.equal(evalRes.accuracyPercent, 100);
  }

  assert.ok(day5Pieces.size >= 3, 'Expected serving size variety on Day 5+');
  assert.ok(day5Spices.size === 3, 'Expected mild, medium, and spicy orders');
  assert.ok(day5Complexities.has('simple'), 'Simple orders must remain in the mix on later days');
  assert.ok(
    day5ParticularCount >= day1ParticularCount,
    'Later days should introduce more particular orders than Day 1',
  );
});

test('returning customers preserve preferences, reviews reflect personality, and Task 008 save/restore preserves exact active order', () => {
  const clara = getCustomerById('clara');
  let records = recordCustomerVisit({}, 'clara', 'perfect', 1, 100, 'Classic Fuchka · 6 Pieces');
  assert.equal(records.clara?.totalAccuracySum, 100);
  assert.equal(records.clara?.lastOrderSummary, 'Classic Fuchka · 6 Pieces');

  // Returning regular with low RNG roll orders their stable favorite ("the usual")
  const usualOrder = generateCustomerOrder(clara, {
    orderId: 9,
    dayNumber: 3,
    visitRecord: records.clara,
    random: () => 0.1,
  });
  assert.equal(usualOrder.isReturningCustomer, true);
  assert.equal(usualOrder.isUsualOrder, true);
  assert.equal(usualOrder.spec.pieceCount, clara.preferences.preferredPieceCount);
  assert.equal(usualOrder.spec.spiceLevel, clara.preferences.preferredSpice);
  assert.equal(usualOrder.spec.tokLevel, clara.preferences.preferredTok);

  // MyPad review reflects personality & honest accuracy
  const perfectPlate = buildPlateForSpec(usualOrder.spec);
  const evalRes = evaluateFuchkaPlate(
    perfectPlate,
    usualOrder.spec,
    usualOrder.customerName,
    usualOrder.id,
    usualOrder.customerId,
    'happy',
  );
  const review = createCustomerReviewRecord({
    dayNumber: 3,
    order: usualOrder,
    evaluation: evalRes,
    patienceTier: 'happy',
  });
  assert.equal(review.stars, 5);
  assert.equal(review.customerId, 'clara');
  assert.ok(review.comment.length > 15);

  // Save/restore preserves active order personality, complexity, isUsualOrder, and visit history
  const map = new Map<string, string>();
  const storage: StorageAdapter = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };

  const state = createInitialRestaurantState({
    initialOrder: usualOrder,
    initialDayPhase: 'open',
  });
  const snap = createActiveShiftSnapshot(state, createEmptyPlateState());
  assert.ok(snap !== null);

  saveGameProgress(
    {
      dayNumber: 3,
      money: state.money,
      customerHappiness: state.customerHappiness,
      totalOrdersCompleted: 8,
      customerRecords: records,
      unlocks: state.unlocks,
      settings: createDefaultUserSettings(),
      pendingNextDay: false,
      shopProgress: state.shopProgress,
      mypadProgress: state.mypadProgress,
      activeShiftSnapshot: snap,
    },
    storage,
  );

  const loaded = loadSavedProgress(storage);
  assert.equal(loaded.customerRecords.clara?.totalAccuracySum, 100);
  const restored = restoreRestaurantStateFromSnapshot(loaded);
  assert.ok(restored !== null);
  assert.equal(restored.activeOrder.id, usualOrder.id);
  assert.equal(restored.activeOrder.personalityId, 'regular');
  assert.equal(restored.activeOrder.isUsualOrder, true);
  assert.equal(restored.activeOrder.requestDialogue, usualOrder.requestDialogue);
  assert.deepEqual(restored.activeOrder.spec, usualOrder.spec);
});
