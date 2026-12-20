import assert from 'node:assert/strict';
import test from 'node:test';
import { CUSTOMER_ROSTER, getCustomerById } from '../customers/customerRoster';
import {
  formatOrderSummary,
  generateCustomerOrder,
} from '../customers/orderGenerator';
import { createCustomerReviewRecord } from '../mypad/reviews';
import {
  INGREDIENT_CATALOG,
  INGREDIENT_CATALOG_BY_ID,
  STARTER_UNLOCKED_INGREDIENTS,
} from '../shop/ingredientCatalog';
import { createInitialShopProgress, purchaseIngredient } from '../shop/shopManager';
import type { PlayableIngredientId } from '../shop/shopTypes';
import {
  SAVE_STORAGE_KEY,
  loadSavedProgress,
  saveGameProgress,
  type StorageAdapter,
} from '../state/saveStorage';
import {
  applyGarnishToSlot,
  applyTokAddition,
  crackShellInSlot,
  createEmptyPlateState,
  fillShellInSlot,
  placeServingPlate,
  placeShellInSlot,
  pourTamarindTok,
  type PlateState,
} from './prepState';
import { getOrderTicketProgress, getValidPrepTargets } from './prepFeedbackLogic';
import {
  FUCHKA_RECIPE_CATALOG,
  computePlateFlavourProfile,
  getDominantFlavourTags,
  getUnlockedRecipes,
  isRecipeUnlocked,
  resolveRecipeForOrderSpec,
} from './recipeCatalog';
import { evaluateFuchkaPlate } from './recipeEvaluator';
import { getOrderTicketLines, type FuchkaOrderSpec } from './recipes';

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

function buildPlateMatchingSpec(spec: FuchkaOrderSpec): PlateState {
  let plate = placeServingPlate(createEmptyPlateState()).state;
  const targetChili =
    spec.spiceLevel === 'spicy' ? 2 : spec.spiceLevel === 'medium' ? 1 : 0;
  for (let i = 0; i < spec.pieceCount; i += 1) {
    plate = placeShellInSlot(plate, i).state;
    plate = crackShellInSlot(plate, i).state;
    plate = fillShellInSlot(plate, i).state;
    if (spec.includeOnion) plate = applyGarnishToSlot(plate, i, 'onion').state;
    if (spec.includeCilantro) plate = applyGarnishToSlot(plate, i, 'cilantro').state;
    for (let c = 0; c < targetChili; c += 1) {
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
  const targetTok = spec.tokLevel === 'extra' ? 2 : 1;
  for (let t = 0; t < targetTok; t += 1) {
    plate = pourTamarindTok(plate).state;
  }
  if (spec.includeLime) plate = applyTokAddition(plate, 'lime').state;
  if (spec.includeMint) plate = applyTokAddition(plate, 'fresh_mint').state;
  if (spec.includeKhejurGur) plate = applyTokAddition(plate, 'khejur_gur').state;
  return plate;
}

const ALL_PLAYABLE_UNLOCKED: readonly PlayableIngredientId[] = [
  ...STARTER_UNLOCKED_INGREDIENTS,
  'bhaja_masala',
  'black_salt',
  'boiled_egg',
  'mustard_oil',
  'lime',
  'fresh_mint',
  'khejur_gur',
  'naga_chili',
];

test('Ingredient catalog has 18 unique playable items, zero duplicates, and keeps Monsoon Festival preview locked', () => {
  const playable = INGREDIENT_CATALOG.filter((item) => item.playable);
  assert.equal(playable.length, 18);
  const uniqueIds = new Set(INGREDIENT_CATALOG.map((item) => item.id));
  assert.equal(uniqueIds.size, INGREDIENT_CATALOG.length);

  assert.equal(INGREDIENT_CATALOG_BY_ID.sweet_yogurt.playable, true);
  assert.equal(INGREDIENT_CATALOG_BY_ID.crisp_cucumber.playable, true);
  assert.equal(INGREDIENT_CATALOG_BY_ID.premium_tamarind.playable, false);
  const attempt = purchaseIngredient(500, createInitialShopProgress(), 'premium_tamarind', 10);
  assert.equal(attempt.ok, false);
  assert.equal(attempt.reason, 'not_purchasable');
});

test('Staged Day 1–5 unlock gating enforces day requirements before allowing purchase', () => {
  const initial = createInitialShopProgress();

  // Day 1: bhaja_masala & black_salt unlockable; Day 2+ specialty items locked
  assert.equal(purchaseIngredient(100, initial, 'bhaja_masala', 1).ok, true);
  assert.equal(purchaseIngredient(100, initial, 'black_salt', 1).ok, true);

  for (const lockedDay2 of ['boiled_egg', 'mustard_oil'] as const) {
    const res = purchaseIngredient(200, initial, lockedDay2, 1);
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'locked');
  }

  // Day 2: boiled_egg & mustard_oil unlockable; Day 3+ still locked
  assert.equal(purchaseIngredient(200, initial, 'boiled_egg', 2).ok, true);
  assert.equal(purchaseIngredient(200, initial, 'mustard_oil', 2).ok, true);
  assert.equal(purchaseIngredient(200, initial, 'lime', 2).reason, 'locked');
  assert.equal(purchaseIngredient(200, initial, 'fresh_mint', 2).reason, 'locked');

  // Day 3: lime & fresh_mint unlockable; Day 4+ locked
  assert.equal(purchaseIngredient(200, initial, 'lime', 3).ok, true);
  assert.equal(purchaseIngredient(200, initial, 'fresh_mint', 3).ok, true);
  assert.equal(purchaseIngredient(200, initial, 'khejur_gur', 3).reason, 'locked');

  // Day 4: khejur_gur unlockable; Day 5 naga_chili still locked
  assert.equal(purchaseIngredient(200, initial, 'khejur_gur', 4).ok, true);
  assert.equal(purchaseIngredient(200, initial, 'naga_chili', 4).reason, 'locked');

  // Day 5: naga_chili unlockable
  const nagaRes = purchaseIngredient(200, initial, 'naga_chili', 5);
  assert.equal(nagaRes.ok, true);
  assert.equal(nagaRes.money, 200 - INGREDIENT_CATALOG_BY_ID.naga_chili.unlockCost);
  assert.ok(nagaRes.shopProgress.unlockedIngredients.includes('naga_chili'));
});

test('Curated recipe book starts with Classic Fuchka and unlocks each specialty recipe with its key ingredient', () => {
  assert.equal(FUCHKA_RECIPE_CATALOG.length, 11);
  const starterRecipes = getUnlockedRecipes(STARTER_UNLOCKED_INGREDIENTS);
  assert.deepEqual(
    starterRecipes.map((r) => r.id),
    ['classic_fuchka'],
  );

  assert.equal(
    isRecipeUnlocked('aloo_egg_fuchka', [...STARTER_UNLOCKED_INGREDIENTS, 'boiled_egg']),
    true,
  );
  assert.equal(
    isRecipeUnlocked('shorisha_fuchka', [...STARTER_UNLOCKED_INGREDIENTS, 'mustard_oil']),
    true,
  );
  assert.equal(
    isRecipeUnlocked('lebu_tok_fuchka', [...STARTER_UNLOCKED_INGREDIENTS, 'lime']),
    true,
  );
  assert.equal(
    isRecipeUnlocked('pudina_tok_fuchka', [...STARTER_UNLOCKED_INGREDIENTS, 'fresh_mint']),
    true,
  );
  assert.equal(
    isRecipeUnlocked('mishti_tok_fuchka', [...STARTER_UNLOCKED_INGREDIENTS, 'khejur_gur']),
    true,
  );
  assert.equal(
    isRecipeUnlocked('naga_jhal_fuchka', [...STARTER_UNLOCKED_INGREDIENTS, 'naga_chili']),
    true,
  );
  assert.equal(getUnlockedRecipes(ALL_PLAYABLE_UNLOCKED).length, 7);
});

test('Prep interactions enforce tok-before-infusion, filled-shell-before-topping, and valid target highlights', () => {
  let plate = placeServingPlate(createEmptyPlateState()).state;
  plate = placeShellInSlot(plate, 0).state;
  plate = crackShellInSlot(plate, 0).state;

  // Cannot apply specialty toppings before filling shell
  assert.equal(applyGarnishToSlot(plate, 0, 'boiled_egg').changed, false);
  assert.equal(applyGarnishToSlot(plate, 0, 'mustard_oil').changed, false);
  assert.equal(applyGarnishToSlot(plate, 0, 'naga_chili').changed, false);

  // Cannot infuse tok before pouring tamarind tok
  const earlyLime = applyTokAddition(plate, 'lime');
  assert.equal(earlyLime.changed, false);
  assert.match(earlyLime.feedback ?? '', /pour tamarind tok/i);
  assert.equal(getValidPrepTargets(plate, 'lime').katoriValid, false);

  // Fill shell & apply all 3 shell toppings
  plate = fillShellInSlot(plate, 0).state;
  assert.deepEqual(getValidPrepTargets(plate, 'boiled_egg').validSlotIndices, [0]);
  plate = applyGarnishToSlot(plate, 0, 'boiled_egg').state;
  assert.equal(plate.slots[0]?.hasEgg, true);
  assert.equal(applyGarnishToSlot(plate, 0, 'boiled_egg').changed, false);

  plate = applyGarnishToSlot(plate, 0, 'mustard_oil').state;
  plate = applyGarnishToSlot(plate, 0, 'naga_chili').state;
  assert.equal(plate.slots[0]?.hasMustardOil, true);
  assert.equal(plate.slots[0]?.hasNagaChili, true);

  // Pour tok, then infuse lime -> katori highlights correctly before & clears after
  plate = pourTamarindTok(plate).state;
  assert.equal(getValidPrepTargets(plate, 'lime').katoriValid, true);
  const infused = applyTokAddition(plate, 'lime');
  assert.equal(infused.changed, true);
  assert.equal(infused.state.tokAdditions?.hasLime, true);
  assert.equal(getValidPrepTargets(infused.state, 'lime').katoriValid, false);
  assert.equal(applyTokAddition(infused.state, 'lime').changed, false);

  // Flavour profile reflects fiery + extra tangy + rich plate
  const profile = computePlateFlavourProfile(infused.state);
  assert.ok(profile.heat >= 4);
  assert.ok(profile.tang >= 4);
  assert.ok(profile.richness >= 4);
  const tags = getDominantFlavourTags(profile);
  assert.ok(tags.includes('Fiery'));
});

test('Order generator never requests locked ingredients and never mixes conflicting tok infusions', () => {
  // Starter ingredients only -> 0 specialty requests across 120 generated orders
  for (let i = 0; i < 120; i += 1) {
    const customer = CUSTOMER_ROSTER[i % CUSTOMER_ROSTER.length]!;
    const order = generateCustomerOrder(customer, {
      orderId: i + 1,
      dayNumber: 3,
      unlockedIngredients: STARTER_UNLOCKED_INGREDIENTS,
    });
    const spec = order.spec;
    assert.equal(Boolean(spec.includeBhajaMasala), false);
    assert.equal(Boolean(spec.includeBlackSalt), false);
    assert.equal(Boolean(spec.includeEgg), false);
    assert.equal(Boolean(spec.includeMustardOil), false);
    assert.equal(Boolean(spec.includeNagaChili), false);
    assert.equal(Boolean(spec.includeLime), false);
    assert.equal(Boolean(spec.includeMint), false);
    assert.equal(Boolean(spec.includeKhejurGur), false);
  }

  // All specialty ingredients unlocked on Day 6 -> every specialty appears and tok infusions never clash
  const seen = {
    egg: false,
    mustard: false,
    naga: false,
    lime: false,
    mint: false,
    gur: false,
  };

  for (let i = 0; i < 240; i += 1) {
    const customer = CUSTOMER_ROSTER[i % CUSTOMER_ROSTER.length]!;
    const order = generateCustomerOrder(customer, {
      orderId: i + 10,
      dayNumber: 6,
      unlockedIngredients: ALL_PLAYABLE_UNLOCKED,
    });
    const spec = order.spec;
    const tokInfusionCount =
      (spec.includeLime ? 1 : 0) +
      (spec.includeMint ? 1 : 0) +
      (spec.includeKhejurGur ? 1 : 0);
    assert.ok(
      tokInfusionCount <= 1,
      `Order #${i} mixed ${tokInfusionCount} conflicting tok infusions`,
    );

    if (spec.includeEgg) seen.egg = true;
    if (spec.includeMustardOil) seen.mustard = true;
    if (spec.includeNagaChili) seen.naga = true;
    if (spec.includeLime) seen.lime = true;
    if (spec.includeMint) seen.mint = true;
    if (spec.includeKhejurGur) seen.gur = true;

    const lines = getOrderTicketLines(spec);
    assert.ok(order.summary.length > 8);
    assert.ok(order.requestDialogue.length > 10);
    assert.ok(order.clarificationDialogue.length > 10);
    assert.ok(lines.length >= 6 && lines.length <= 10);
  }

  assert.deepEqual(seen, {
    egg: true,
    mustard: true,
    naga: true,
    lime: true,
    mint: true,
    gur: true,
  });
});

test('Recipe evaluator scores perfect specialty orders with menu bonuses and catches both missing and unrequested extras', () => {
  const nagaSpec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    recipeId: 'naga_jhal_fuchka',
    pieceCount: 6,
    includeOnion: true,
    includeCilantro: true,
    spiceLevel: 'medium',
    tokLevel: 'regular',
    includeBhajaMasala: true,
    includeBlackSalt: false,
    includeEgg: false,
    includeMustardOil: false,
    includeNagaChili: true,
    includeLime: true,
    includeMint: false,
    includeKhejurGur: false,
  };

  assert.equal(resolveRecipeForOrderSpec(nagaSpec).id, 'naga_jhal_fuchka');

  // 1. Exact match -> 100% perfect + menu bonuses for bhaja_masala + naga_chili + lime
  const perfectPlate = buildPlateMatchingSpec(nagaSpec);
  const perfectTicket = getOrderTicketProgress(perfectPlate, nagaSpec);
  assert.equal(perfectTicket.allRequirementsMet, true);

  const perfectEval = evaluateFuchkaPlate(
    perfectPlate,
    nagaSpec,
    'Tariq',
    42,
    'tariq',
    'happy',
  );
  assert.equal(perfectEval.tier, 'perfect');
  assert.equal(perfectEval.accuracyPercent, 100);
  const classicBaselineSpec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount: 6,
    includeOnion: true,
    includeCilantro: true,
    spiceLevel: 'medium',
    tokLevel: 'regular',
  };
  const classicBaselineEval = evaluateFuchkaPlate(
    buildPlateMatchingSpec(classicBaselineSpec),
    classicBaselineSpec,
    'Tariq',
    41,
    'tariq',
    'happy',
  );
  const expectedBonus =
    INGREDIENT_CATALOG_BY_ID.bhaja_masala.menuBonus +
    INGREDIENT_CATALOG_BY_ID.naga_chili.menuBonus +
    INGREDIENT_CATALOG_BY_ID.lime.menuBonus;
  assert.ok(
    Math.abs(
      perfectEval.salesAmount - (classicBaselineEval.salesAmount + expectedBonus),
    ) < 0.02,
    `Expected specialty salesAmount (${perfectEval.salesAmount}) to equal baseline (${classicBaselineEval.salesAmount}) + bonus (${expectedBonus})`,
  );

  // 2. Missing requested lime tok infusion -> penalized & explicitly reported
  const missingLimePlate = buildPlateMatchingSpec({ ...nagaSpec, includeLime: false });
  const missingEval = evaluateFuchkaPlate(
    missingLimePlate,
    nagaSpec,
    'Tariq',
    42,
    'tariq',
  );
  assert.ok(missingEval.accuracyPercent < 100);
  assert.ok(missingEval.issues.some((i: string) => /lebu lime/i.test(i)));

  // 3. Unrequested Khejur Gur added to a savory Naga plate -> caught by both ticket readiness and evaluator!
  const ruinedPlate = applyTokAddition(perfectPlate, 'khejur_gur').state;
  const ruinedTicket = getOrderTicketProgress(ruinedPlate, nagaSpec);
  assert.equal(ruinedTicket.allRequirementsMet, false);

  const ruinedEval = evaluateFuchkaPlate(
    ruinedPlate,
    nagaSpec,
    'Tariq',
    42,
    'tariq',
  );
  assert.ok(ruinedEval.accuracyPercent < 100);
  assert.ok(ruinedEval.issues.some((i: string) => /khejur gur/i.test(i)));

  // 4. Specialty perfect review mentions the specialty craft
  const guest = getCustomerById('FACE_005');
  const review = createCustomerReviewRecord({
    dayNumber: 5,
    order: {
      id: 42,
      customerId: guest.id,
      customerName: guest.name,
      customerTag: guest.titleTag,
      personalityId: 'spice_enthusiast',
      isReturningCustomer: false,
      requestDialogue: 'Naga Jhal Fuchka please!',
      clarificationDialogue: 'Six shells with Naga chili and fresh lime.',
      waitingDialogue: guest.waitingLines[0] ?? 'Waiting happily!',
      readyDialogue: guest.readyLines[0] ?? 'Ready to enjoy!',
      summary: formatOrderSummary(nagaSpec),
      spec: nagaSpec,
    },
    evaluation: perfectEval,
    patienceTier: 'happy',
  });
  assert.equal(review.stars, 5);
  assert.match(review.comment, /naga/i);
});

test('Save storage persists all unlocked specialty ingredients and migrates legacy pre-Task-012 plates safely', () => {
  const storage = createMemoryStorage();
  const initialShop = createInitialShopProgress();
  let shop = purchaseIngredient(200, initialShop, 'boiled_egg', 5).shopProgress;
  shop = purchaseIngredient(200, shop, 'khejur_gur', 5).shopProgress;
  shop = purchaseIngredient(200, shop, 'naga_chili', 5).shopProgress;

  saveGameProgress(
    {
      dayNumber: 5,
      money: 95.5,
      customerHappiness: 94,
      totalOrdersCompleted: 18,
      customerRecords: {},
      unlocks: ['classic_fuchka'],
      settings: { soundEnabled: true },
      pendingNextDay: false,
      shopProgress: shop,
      activeShiftSnapshot: null,
    },
    storage,
  );

  const loaded = loadSavedProgress(storage);
  assert.ok(loaded.shopProgress?.unlockedIngredients.includes('boiled_egg'));
  assert.ok(loaded.shopProgress?.unlockedIngredients.includes('khejur_gur'));
  assert.ok(loaded.shopProgress?.unlockedIngredients.includes('naga_chili'));

  // Simulate legacy v4 activeShiftSnapshot missing tokAdditions and hasEgg/hasMustardOil/hasNagaChili
  const rawSaved = JSON.parse(storage.getItem(SAVE_STORAGE_KEY)!);
  rawSaved.activeShiftSnapshot = {
    snapshotVersion: 1,
    savedAtIso: '2026-01-01T12:00:00.000Z',
    dayNumber: 5,
    clockMinutes: 640,
    isClosingTimeReached: false,
    activeView: 'prep',
    orderStatus: 'accepted',
    dialogueStage: 'accepted',
    activeOrder: { id: 1, customerId: 'FACE_001' },
    customerPatience: { current: 80, max: 100 },
    livePrepPlate: {
      hasPlate: true,
      tokLevel: 1,
      slots: [
        {
          index: 0,
          stage: 'filled',
          hasOnion: true,
          hasCilantro: false,
          chiliLevel: 1,
          hasBhajaMasala: false,
          hasBlackSalt: false,
        },
      ],
    },
    preparedPlate: null,
    evaluation: null,
    orderEvaluated: false,
    lastPayout: null,
    completedOrderCount: 0,
    completedOrderIds: [],
    recentCustomerIds: [],
    dailyStats: {},
  };
  storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(rawSaved));

  const migrated = loadSavedProgress(storage);
  const restoredPlate = migrated.activeShiftSnapshot?.livePrepPlate;
  assert.ok(restoredPlate);
  assert.equal(restoredPlate.slots.length, 6);
  assert.equal(restoredPlate.slots[0]?.hasEgg, false);
  assert.equal(restoredPlate.slots[0]?.hasMustardOil, false);
  assert.equal(restoredPlate.slots[0]?.hasNagaChili, false);
  assert.deepEqual(restoredPlate.tokAdditions, {
    hasLime: false,
    hasMint: false,
    hasKhejurGur: false,
  });
});
