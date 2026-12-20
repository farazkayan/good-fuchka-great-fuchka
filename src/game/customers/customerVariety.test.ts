import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOMER_ROSTER,
  getCustomerById,
} from './customerRoster';
import {
  CUSTOMER_PERSONALITIES,
  PERSONALITY_IDS,
  type OrderComplexityClass,
} from './customerPersonalities';
import {
  classifyOrderCategory,
  generateCustomerOrder,
  generateOrderSpecForCustomer,
  validateOrderSpec,
} from './orderGenerator';
import {
  recordCustomerVisit,
  spawnNextCustomerOrder,
} from './customerSpawner';
import type { CustomerVisitRecord } from './customerTypes';
import { calculateOrderPatienceBudgetSeconds } from '../patience/patienceEngine';
import {
  applyGarnishBatch,
  applyGarnishToSlot,
  applyPlatterTopping,
  applySweetDoi,
  applyTamarindChutney,
  applyTokAddition,
  crackMultipleShells,
  crackShellInSlot,
  createEmptyPlateState,
  dispenseSweetDoi,
  dispenseTamarindChutney,
  fillMultipleShells,
  fillShellInSlot,
  placeServingPlate,
  placeShellInNextEmptySlot,
  pourTamarindTok,
  stageMultipleShells,
} from '../prep/prepState';
import type { FuchkaOrderSpec } from '../prep/recipes';
import { evaluateFuchkaPlate } from '../prep/recipeEvaluator';
import { createCustomerReviewRecord } from '../mypad/reviews';
import {
  createInitialRestaurantState,
  transitionRestaurantState,
} from '../state/restaurantState';
import {
  SAVE_STORAGE_KEY,
  createDefaultSaveData,
  loadSavedProgress,
  saveGameProgress,
  type StorageAdapter,
} from '../state/saveStorage';
import type { PlayableIngredientId } from '../shop/shopTypes';
import type { RecentOrderHistoryEntry } from '../types';

const ALL_UNLOCKED: readonly PlayableIngredientId[] = [
  'bhaja_masala',
  'black_salt',
  'boiled_egg',
  'mustard_oil',
  'lime',
  'fresh_mint',
  'khejur_gur',
  'naga_chili',
  'sweet_yogurt',
  'tamarind_chutney',
  'sev_bhujia',
  'crisp_cucumber',
];

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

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

function buildPerfectPlateForSpec(spec: FuchkaOrderSpec) {
  if (spec.dish === 'doi_fuchka') {
    let plate = createEmptyPlateState('doi_fuchka');
    plate = placeServingPlate(plate, 'doi_fuchka').state;
    for (let i = 0; i < spec.pieceCount; i += 1) {
      plate = placeShellInNextEmptySlot(plate).state;
      plate = crackShellInSlot(plate, i).state;
      plate = fillShellInSlot(plate, i).state;
    }
    const doiPours = spec.doiLevel === 'extra' ? 2 : 1;
    for (let i = 0; i < doiPours; i += 1) plate = applySweetDoi(plate).state;
    const chutneyPours = spec.chutneyLevel === 'extra' ? 2 : 1;
    for (let i = 0; i < chutneyPours; i += 1) {
      plate = applyTamarindChutney(plate).state;
    }
    if (spec.includeOnion) plate = applyPlatterTopping(plate, 'onion').state;
    if (spec.includeCilantro) {
      plate = applyPlatterTopping(plate, 'cilantro').state;
    }
    const chiliHits =
      spec.spiceLevel === 'spicy' ? 2 : spec.spiceLevel === 'medium' ? 1 : 0;
    for (let i = 0; i < chiliHits; i += 1) {
      plate = applyPlatterTopping(plate, 'chili').state;
    }
    if (spec.includeSev) plate = applyPlatterTopping(plate, 'sev_bhujia').state;
    if (spec.includeCucumber) {
      plate = applyPlatterTopping(plate, 'crisp_cucumber').state;
    }
    if (spec.includeBhajaMasala) {
      plate = applyPlatterTopping(plate, 'bhaja_masala').state;
    }
    if (spec.includeBlackSalt) {
      plate = applyPlatterTopping(plate, 'black_salt').state;
    }
    return plate;
  }

  let plate = createEmptyPlateState('classic_fuchka');
  plate = placeServingPlate(plate, 'classic_fuchka').state;
  for (let i = 0; i < spec.pieceCount; i += 1) {
    plate = placeShellInNextEmptySlot(plate).state;
    plate = crackShellInSlot(plate, i).state;
    plate = fillShellInSlot(plate, i).state;
    if (spec.includeOnion) plate = applyGarnishToSlot(plate, i, 'onion').state;
    if (spec.includeCilantro) {
      plate = applyGarnishToSlot(plate, i, 'cilantro').state;
    }
    const chiliHits =
      spec.spiceLevel === 'spicy' ? 2 : spec.spiceLevel === 'medium' ? 1 : 0;
    for (let c = 0; c < chiliHits; c += 1) {
      plate = applyGarnishToSlot(plate, i, 'chili').state;
    }
    if (spec.includeBhajaMasala) {
      plate = applyGarnishToSlot(plate, i, 'bhaja_masala').state;
    }
    if (spec.includeBlackSalt) {
      plate = applyGarnishToSlot(plate, i, 'black_salt').state;
    }
    if (spec.includeEgg) {
      plate = applyGarnishToSlot(plate, i, 'boiled_egg').state;
    }
    if (spec.includeMustardOil) {
      plate = applyGarnishToSlot(plate, i, 'mustard_oil').state;
    }
    if (spec.includeNagaChili) {
      plate = applyGarnishToSlot(plate, i, 'naga_chili').state;
    }
  }
  const tokPours = spec.tokLevel === 'extra' ? 2 : 1;
  for (let i = 0; i < tokPours; i += 1) plate = pourTamarindTok(plate).state;
  if (spec.includeLime) plate = applyTokAddition(plate, 'lime').state;
  if (spec.includeMint) plate = applyTokAddition(plate, 'fresh_mint').state;
  if (spec.includeKhejurGur) {
    plate = applyTokAddition(plate, 'khejur_gur').state;
  }
  return plate;
}

test('all 180 canonical customers have distinct identities, decoupled behavior traits, preferredDish, neighbourhood notes, and distinct voices', () => {
  assert.equal(CUSTOMER_ROSTER.length, 180);

  const uniqueNotes = new Set<string>();
  const uniqueFirstOpeners = new Set<string>();
  const preferredDishes = new Set<string>();

  for (const customer of CUSTOMER_ROSTER) {
    assert.ok(customer.behaviorTraits, `${customer.id} must define behaviorTraits`);
    assert.ok(
      customer.behaviorTraits.accuracySensitivity >= 0.8 &&
        customer.behaviorTraits.accuracySensitivity <= 1.3,
    );
    assert.ok(
      customer.behaviorTraits.repeatVisitTendency >= 0.7 &&
        customer.behaviorTraits.repeatVisitTendency <= 1.5,
    );
    assert.ok(
      customer.neighborhoodNote && customer.neighborhoodNote.length >= 20,
      `${customer.id} must have a concise neighbourhoodNote`,
    );
    uniqueNotes.add(customer.neighborhoodNote);

    assert.ok(customer.preferences.preferredDish, `${customer.id} must have preferredDish`);
    preferredDishes.add(customer.preferences.preferredDish);

    assert.ok(customer.voiceLines, `${customer.id} must define voiceLines`);
    assert.ok(customer.voiceLines.firstVisitOpeners.length >= 1);
    assert.ok(customer.voiceLines.returningHappyOpeners.length >= 2);
    assert.ok(customer.voiceLines.returningUsualOpeners.length >= 1);
    assert.ok(customer.voiceLines.returningAfterMistakeOpeners.length >= 1);
    assert.ok(customer.voiceLines.tryingNewOpeners.length >= 1);
    uniqueFirstOpeners.add(customer.voiceLines.firstVisitOpeners[0]!);
  }

  assert.equal(uniqueNotes.size, 180);
  assert.ok(uniqueFirstOpeners.size >= 80, `Expected diverse individual openers, got ${uniqueFirstOpeners.size}`);
  assert.ok(preferredDishes.has('classic_fuchka'));
  assert.ok(preferredDishes.has('doi_fuchka'));
  assert.ok(preferredDishes.has('either'));

  const usedPersonalities = new Set(CUSTOMER_ROSTER.map((c) => c.personalityId));
  for (const pid of PERSONALITY_IDS) {
    assert.ok(usedPersonalities.has(pid), `Personality ${pid} must be represented`);
    assert.ok(CUSTOMER_PERSONALITIES[pid]);
  }
});

test('patience budgets scale fairly for Doi Fuchka and specialty Classic ingredients without breaking Classic baselines', () => {
  const simpleClassic: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount: 4,
    spiceLevel: 'mild',
    tokLevel: 'regular',
    includeOnion: true,
    includeCilantro: true,
  };
  const specialtyClassic: FuchkaOrderSpec = {
    ...simpleClassic,
    pieceCount: 6,
    spiceLevel: 'spicy',
    tokLevel: 'extra',
    includeEgg: true,
    includeLime: true,
    includeBhajaMasala: true,
  };
  const baseDoi: FuchkaOrderSpec = {
    dish: 'doi_fuchka',
    pieceCount: 4,
    spiceLevel: 'mild',
    tokLevel: 'regular',
    doiLevel: 'regular',
    chutneyLevel: 'regular',
    includeOnion: true,
    includeCilantro: true,
  };
  const loadedDoi: FuchkaOrderSpec = {
    ...baseDoi,
    pieceCount: 6,
    doiLevel: 'extra',
    chutneyLevel: 'extra',
    includeSev: true,
    includeCucumber: true,
    includeBhajaMasala: true,
  };

  const simpleSec = calculateOrderPatienceBudgetSeconds(simpleClassic);
  const specClassicSec = calculateOrderPatienceBudgetSeconds(specialtyClassic);
  const baseDoiSec = calculateOrderPatienceBudgetSeconds(baseDoi);
  const loadedDoiSec = calculateOrderPatienceBudgetSeconds(loadedDoi);

  assert.equal(simpleSec, 80);
  assert.ok(specClassicSec > simpleSec + 20);
  assert.ok(baseDoiSec > simpleSec, 'Doi Fuchka grants extra workflow time');
  assert.ok(loadedDoiSec > baseDoiSec + 20, 'Loaded Doi Fuchka grants fair extra time');
});

test('1,200+ generated orders across Days 1-30 pass validateOrderSpec, never leak locked items, include Sev+Cucumber Doi & Doi usuals, and preserve healthy variety', () => {
  const rng = createSeededRng(1652026);
  const unlockStages: readonly (readonly PlayableIngredientId[])[] = [
    [],
    ['bhaja_masala', 'black_salt'],
    ['bhaja_masala', 'boiled_egg', 'lime', 'sweet_yogurt', 'tamarind_chutney'],
    ALL_UNLOCKED,
  ];

  const categoryCounts: Record<OrderComplexityClass, number> = {
    simple: 0,
    customised: 0,
    complex: 0,
    specialty: 0,
  };
  let seenDoiUsual = false;
  let seenSevAndCucumber = false;
  let totalOrders = 0;

  for (const unlocked of unlockStages) {
    let recentCustomers: string[] = [];
    let recentHistory: RecentOrderHistoryEntry[] = [];
    let records: Record<string, CustomerVisitRecord> = {};

    for (let day = 1; day <= 30; day += 1) {
      for (let slot = 0; slot < 10; slot += 1) {
        totalOrders += 1;
        const order = spawnNextCustomerOrder({
          orderId: totalOrders,
          dayNumber: day,
          recentCustomerIds: recentCustomers,
          recentOrderHistory: recentHistory,
          visitRecords: records,
          unlockedIngredients: unlocked,
          random: rng,
        });

        const validation = validateOrderSpec(order.spec, unlocked);
        assert.equal(
          validation.valid,
          true,
          `Order #${totalOrders} failed validation: ${validation.errors.join('; ')}`,
        );

        if (slot === 0) {
          const perfectPlate = buildPerfectPlateForSpec(order.spec);
          const evalRes = evaluateFuchkaPlate(
            perfectPlate,
            order.spec,
            order.customerName,
            order.id,
            order.customerId,
            'happy',
          );
          assert.equal(
            evalRes.tier,
            'perfect',
            `Order #${totalOrders} (${order.summary}) should be fulfillable to perfect; issues: ${evalRes.issues.join(', ')}`,
          );
        }

        if (!order.spec.includeOnion) {
          assert.match(order.requestDialogue, /no onion/i);
        }
        if (!order.spec.includeCilantro) {
          assert.match(order.requestDialogue, /no cilantro/i);
        }
        if (order.spec.dish === 'doi_fuchka') {
          assert.match(order.requestDialogue, /doi/i);
          if (order.isUsualOrder) seenDoiUsual = true;
          if (order.spec.includeSev && order.spec.includeCucumber) {
            seenSevAndCucumber = true;
          }
        }

        const cat = order.orderCategory ?? classifyOrderCategory(order.spec);
        if (unlocked === ALL_UNLOCKED && day >= 7) {
          categoryCounts[cat] += 1;
        }

        records = recordCustomerVisit(
          records,
          order.customerId,
          'perfect',
          day,
          100,
          order.summary,
          order.spec,
        );
        recentCustomers = [...recentCustomers.slice(-4), order.customerId];
        recentHistory = [
          ...recentHistory.slice(-5),
          {
            dish: order.spec.dish,
            complexity: order.complexity ?? 'simple',
            orderCategory: cat,
            templateKey: order.templateKey,
          },
        ];
      }
    }
  }

  assert.ok(totalOrders >= 1200);
  assert.ok(seenDoiUsual, 'Returning Doi-loving guests should order Doi Fuchka as their usual');
  assert.ok(
    seenSevAndCucumber,
    'Unlocked Sev + Cucumber should appear together on complex/specialty Doi platters',
  );
  assert.ok(
    categoryCounts.simple >= 35,
    `Simple orders must stay common late-game (saw ${categoryCounts.simple})`,
  );
  assert.ok(categoryCounts.customised >= 25);
  assert.ok(categoryCounts.specialty >= 35);
});

test('validateOrderSpec catches locked ingredients, dish incompatibilities, and multiple tok infusions', () => {
  const lockedRes = validateOrderSpec(
    {
      dish: 'classic_fuchka',
      pieceCount: 4,
      spiceLevel: 'medium',
      tokLevel: 'regular',
      includeOnion: true,
      includeCilantro: true,
      includeEgg: true,
    },
    ['bhaja_masala'],
  );
  assert.equal(lockedRes.valid, false);

  const clashInfusions = validateOrderSpec(
    {
      dish: 'classic_fuchka',
      pieceCount: 4,
      spiceLevel: 'medium',
      tokLevel: 'regular',
      includeOnion: true,
      includeCilantro: true,
      includeLime: true,
      includeMint: true,
    },
    ALL_UNLOCKED,
  );
  assert.equal(clashInfusions.valid, false);

  const badDoiClassicMix = validateOrderSpec(
    {
      dish: 'doi_fuchka',
      pieceCount: 4,
      spiceLevel: 'mild',
      tokLevel: 'regular',
      doiLevel: 'regular',
      chutneyLevel: 'regular',
      includeOnion: true,
      includeCilantro: true,
      includeEgg: true,
    },
    ALL_UNLOCKED,
  );
  assert.equal(badDoiClassicMix.valid, false);
});

test('returning customer history is strictly honest, shapes dialogue/reactions/reviews, and persists across save/load', () => {
  const commuter = CUSTOMER_ROSTER.find((c) => c.personalityId === 'busy_commuter')!;
  const friendlyGuest = getCustomerById('FACE_006');
  const firstVisitOrder = generateCustomerOrder(commuter, {
    orderId: 2,
    dayNumber: 1,
    random: createSeededRng(11),
  });
  assert.equal(firstVisitOrder.isReturningCustomer, false);
  assert.doesNotMatch(
    firstVisitOrder.requestDialogue,
    /back again|last time|usual/i,
    'First-time customer must never fabricate a previous visit',
  );

  let records = recordCustomerVisit(
    {},
    commuter.id,
    'needs_work',
    1,
    40,
    firstVisitOrder.summary,
    firstVisitOrder.spec,
  );
  assert.equal(records[commuter.id]?.lastDish, 'classic_fuchka');
  assert.equal(records[commuter.id]?.classicVisitsCount, 1);
  assert.equal(records[commuter.id]?.lastTier, 'needs_work');

  const returnOrder = generateCustomerOrder(commuter, {
    orderId: 5,
    dayNumber: 2,
    visitRecord: records[commuter.id],
    random: createSeededRng(22),
  });
  assert.equal(returnOrder.isReturningCustomer, true);
  assert.match(returnOrder.requestDialogue, /back again|ticket|detail|last time|go/i);

  const perfectPlate = buildPerfectPlateForSpec(returnOrder.spec);
  const comebackEval = evaluateFuchkaPlate(
    perfectPlate,
    returnOrder.spec,
    commuter.name,
    returnOrder.id,
    commuter.id,
    'happy',
    undefined,
    records[commuter.id],
  );
  assert.match(comebackEval.reactionDialogue, /better than last time/i);

  const comebackReview = createCustomerReviewRecord({
    dayNumber: 2,
    order: returnOrder,
    evaluation: comebackEval,
    patienceTier: 'happy',
    priorVisitRecord: records[commuter.id],
  });
  assert.match(comebackReview.comment, /turnaround/i);

  const storage = createMemoryStorage();
  const baseSave = createDefaultSaveData();
  records = recordCustomerVisit(
    records,
    friendlyGuest.id,
    'perfect',
    3,
    100,
    'Doi Fuchka · 4pc Platter',
    {
      dish: 'doi_fuchka',
      pieceCount: 4,
      spiceLevel: 'mild',
      tokLevel: 'regular',
      doiLevel: 'extra',
      chutneyLevel: 'regular',
      includeOnion: true,
      includeCilantro: true,
    },
  );
  saveGameProgress(
    {
      ...baseSave,
      dayNumber: 3,
      customerRecords: records,
    },
    storage,
  );

  const loaded = loadSavedProgress(storage);
  assert.equal(loaded.customerRecords[friendlyGuest.id]?.lastDish, 'doi_fuchka');
  assert.equal(loaded.customerRecords[friendlyGuest.id]?.doiVisitsCount, 1);
  assert.equal(loaded.customerRecords[friendlyGuest.id]?.lastSpiceLevel, 'mild');
  assert.equal(loaded.customerRecords[commuter.id]?.classicVisitsCount, 1);

  storage.setItem(
    SAVE_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      dayNumber: 2,
      money: 45,
      customerHappiness: 92,
      totalOrdersCompleted: 3,
      customerRecords: {
        clara: {
          customerId: 'clara',
          visitCount: 2,
          perfectCount: 2,
          lastTier: 'perfect',
          lastVisitDay: 1,
        },
      },
      unlocks: ['classic_fuchka'],
      settings: { soundEnabled: true },
    }),
  );
  const legacyLoaded = loadSavedProgress(storage);
  assert.equal(legacyLoaded.customerRecords.clara, undefined);
  assert.equal(legacyLoaded.legacyCustomerRecords?.clara?.visitCount, 2);
  assert.equal(legacyLoaded.legacyCustomerRecords?.clara?.lastDish, undefined);
});

test('detail_foodie flags customization misses first, helpers fulfill Sev+Cucumber Doi orders cleanly, and restaurantState tracks history', () => {
  const detailFoodie = CUSTOMER_ROSTER.find((c) => c.personalityId === 'detail_foodie')!;
  const spec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount: 6,
    spiceLevel: 'medium',
    tokLevel: 'regular',
    includeOnion: true,
    includeCilantro: false,
  };
  const plateWithCilantro = buildPerfectPlateForSpec({
    ...spec,
    includeCilantro: true,
  });
  const evalFoodie = evaluateFuchkaPlate(
    plateWithCilantro,
    spec,
    detailFoodie.name,
    3,
    detailFoodie.id,
    'happy',
  );
  assert.equal(evalFoodie.tier, 'good');
  assert.match(evalFoodie.reactionDialogue, /cilantro|skip it/i);

  // Verify helper batch prep cleanly fulfills a complex Sev + Cucumber Doi Fuchka platter
  const comboDoiSpec: FuchkaOrderSpec = {
    dish: 'doi_fuchka',
    pieceCount: 5,
    spiceLevel: 'medium',
    tokLevel: 'regular',
    doiLevel: 'extra',
    chutneyLevel: 'extra',
    includeOnion: true,
    includeCilantro: true,
    includeSev: true,
    includeCucumber: true,
  };
  let helperPlate = placeServingPlate(
    createEmptyPlateState('doi_fuchka'),
    'doi_fuchka',
  ).state;
  helperPlate = stageMultipleShells(helperPlate, 5).state;
  helperPlate = crackMultipleShells(helperPlate, 5).state;
  helperPlate = fillMultipleShells(helperPlate, 5).state;
  helperPlate = dispenseSweetDoi(helperPlate, 2).state;
  helperPlate = dispenseTamarindChutney(helperPlate, 2).state;
  helperPlate = applyPlatterTopping(helperPlate, 'onion').state;
  helperPlate = applyPlatterTopping(helperPlate, 'cilantro').state;
  helperPlate = applyPlatterTopping(helperPlate, 'chili').state;
  helperPlate = applyPlatterTopping(helperPlate, 'sev_bhujia').state;
  helperPlate = applyPlatterTopping(helperPlate, 'crisp_cucumber').state;
  const comboEval = evaluateFuchkaPlate(
    helperPlate,
    comboDoiSpec,
    'Sofia',
    12,
    'sofia',
    'happy',
  );
  assert.equal(comboEval.tier, 'perfect');

  const classicHelperSpec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount: 6,
    spiceLevel: 'medium',
    tokLevel: 'regular',
    includeOnion: true,
    includeCilantro: true,
    includeEgg: true,
  };
  let classicHelper = placeServingPlate(
    createEmptyPlateState('classic_fuchka'),
    'classic_fuchka',
  ).state;
  classicHelper = stageMultipleShells(classicHelper, 6).state;
  classicHelper = crackMultipleShells(classicHelper, 6).state;
  classicHelper = fillMultipleShells(classicHelper, 6).state;
  classicHelper = applyGarnishBatch(classicHelper, 'onion', 6).state;
  classicHelper = applyGarnishBatch(classicHelper, 'cilantro', 6).state;
  classicHelper = applyGarnishBatch(classicHelper, 'chili', 6).state;
  classicHelper = applyGarnishBatch(classicHelper, 'boiled_egg', 6).state;
  classicHelper = pourTamarindTok(classicHelper).state;
  const classicHelperEval = evaluateFuchkaPlate(
    classicHelper,
    classicHelperSpec,
    'Theo',
    13,
    'theo',
    'happy',
  );
  assert.equal(classicHelperEval.tier, 'perfect');

  // End-to-end state test: serve returning FACE_001 and verify stats, MyPad, and recentOrderHistory
  let state = createInitialRestaurantState({
    savedData: {
      ...createDefaultSaveData(),
      dayNumber: 3,
      customerRecords: {
        FACE_001: {
          customerId: 'FACE_001',
          visitCount: 2,
          perfectCount: 2,
          lastTier: 'perfect',
          lastVisitDay: 2,
          lastDish: 'classic_fuchka',
          classicVisitsCount: 2,
        },
      },
    },
    initialOrder: generateCustomerOrder(getCustomerById('FACE_001'), {
      orderId: 10,
      dayNumber: 3,
      visitRecord: {
        customerId: 'FACE_001',
        visitCount: 2,
        perfectCount: 2,
        lastTier: 'perfect',
        lastVisitDay: 2,
        lastDish: 'classic_fuchka',
        classicVisitsCount: 2,
      },
      random: createSeededRng(77),
    }),
  });

  state = transitionRestaurantState(state, { type: 'ACCEPT_ORDER' });
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
  const plate = buildPerfectPlateForSpec(state.activeOrder.spec);
  state = transitionRestaurantState(state, {
    type: 'BRING_PLATE_TO_COUNTER',
    plate,
  });
  state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
  state = transitionRestaurantState(state, { type: 'HANDOFF_PLATE' });

  assert.equal(state.dailyStats.returningCustomersServed, 1);
  assert.equal(state.mypadProgress.lifetimeStats.totalReturningOrdersServed, 1);
  assert.equal(state.customerRecords.FACE_001?.visitCount, 3);
  assert.equal(state.customerRecords.FACE_001?.classicVisitsCount, 3);

  state = transitionRestaurantState(state, { type: 'BEGIN_CUSTOMER_LEAVE' });
  state = transitionRestaurantState(state, {
    type: 'SPAWN_NEXT_CUSTOMER',
    random: createSeededRng(88),
  });
  assert.equal(state.recentOrderHistory?.length, 1);
});

test('two distinct customers sharing a personality still speak with distinct individual voices', () => {
  const commuters = CUSTOMER_ROSTER.filter((c) => c.personalityId === 'busy_commuter');
  assert.ok(commuters.length >= 2);
  const first = commuters[0]!;
  const second = commuters[1]!;
  assert.equal(first.personalityId, second.personalityId);

  const firstOrder = generateOrderSpecForCustomer(first, {
    dayNumber: 2,
    visitCount: 0,
    random: createSeededRng(101),
  });
  const secondOrder = generateOrderSpecForCustomer(second, {
    dayNumber: 2,
    visitCount: 0,
    random: createSeededRng(101),
  });
  const mFull = generateCustomerOrder(first, {
    orderId: 4,
    dayNumber: 2,
    random: createSeededRng(101),
  });
  const kFull = generateCustomerOrder(second, {
    orderId: 4,
    dayNumber: 2,
    random: createSeededRng(101),
  });
  assert.ok(firstOrder.spec && secondOrder.spec);
  assert.notEqual(
    mFull.requestDialogue,
    kFull.requestDialogue,
    'Two distinct canonical customers must speak in distinct voices despite sharing busy_commuter personality',
  );
});
