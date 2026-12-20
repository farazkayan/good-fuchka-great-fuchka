import test from 'node:test';
import assert from 'node:assert/strict';
import { MENU_PRICING_CONFIG } from '../day/economyConfig';
import {
  generateCustomerOrder,
  generateOrderSpecForCustomer,
} from '../customers/orderGenerator';
import { CUSTOMER_ROSTER } from '../customers/customerRoster';
import {
  createInitialMyPadProgress,
  recordCompletedOrderInMyPad,
} from '../mypad/mypadManager';
import { createInitialDailyStats } from '../day/dailyStats';
import {
  INGREDIENT_CATALOG_BY_ID,
  STARTER_UNLOCKED_INGREDIENTS,
} from '../shop/ingredientCatalog';
import {
  createInitialShopProgress,
  isDoiFuchkaUnlocked,
  purchaseIngredient,
} from '../shop/shopManager';
import type { PlayableIngredientId } from '../shop/shopTypes';
import {
  createActiveShiftSnapshot,
  createInitialRestaurantState,
  restoreRestaurantStateFromSnapshot,
  transitionRestaurantState,
} from '../state/restaurantState';
import {
  loadSavedProgress,
  saveGameProgress,
  type StorageAdapter,
} from '../state/saveStorage';
import {
  applyPlatterTopping,
  applySweetDoi,
  applyTamarindChutney,
  applyTokAddition,
  canServePlate,
  crackShellInSlot,
  createEmptyPlateState,
  fillShellInSlot,
  getPlateDishType,
  placeServingPlate,
  placeShellInSlot,
  pourTamarindTok,
  type PlateState,
} from './prepState';
import { getOrderTicketProgress, getValidPrepTargets } from './prepFeedbackLogic';
import {
  FUCHKA_RECIPE_CATALOG,
  computePlateFlavourProfile,
  getRecipesByDish,
  getUnlockedRecipes,
  resolveRecipeForOrderSpec,
} from './recipeCatalog';
import { evaluateFuchkaPlate } from './recipeEvaluator';
import { getOrderTicketLines, type FuchkaOrderSpec } from './recipes';

function makeSeededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createMemoryStorage(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

function buildDoiPlatterFromSpec(spec: FuchkaOrderSpec): PlateState {
  let plate = placeServingPlate(createEmptyPlateState(), 'doi_fuchka').state;
  for (let i = 0; i < spec.pieceCount; i += 1) {
    plate = placeShellInSlot(plate, i).state;
    plate = crackShellInSlot(plate, i).state;
    plate = fillShellInSlot(plate, i).state;
  }
  const doiClicks = spec.doiLevel === 'extra' ? 2 : 1;
  for (let i = 0; i < doiClicks; i += 1) {
    plate = applySweetDoi(plate).state;
  }
  const chutneyClicks = spec.chutneyLevel === 'extra' ? 2 : 1;
  for (let i = 0; i < chutneyClicks; i += 1) {
    plate = applyTamarindChutney(plate).state;
  }
  if (spec.includeOnion) plate = applyPlatterTopping(plate, 'onion').state;
  if (spec.includeCilantro) plate = applyPlatterTopping(plate, 'cilantro').state;
  if (spec.spiceLevel === 'medium') {
    plate = applyPlatterTopping(plate, 'chili').state;
  } else if (spec.spiceLevel === 'spicy') {
    plate = applyPlatterTopping(plate, 'chili').state;
    plate = applyPlatterTopping(plate, 'chili').state;
  }
  if (spec.includeBhajaMasala) {
    plate = applyPlatterTopping(plate, 'bhaja_masala').state;
  }
  if (spec.includeBlackSalt) {
    plate = applyPlatterTopping(plate, 'black_salt').state;
  }
  if (spec.includeSev) {
    plate = applyPlatterTopping(plate, 'sev_bhujia').state;
  }
  if (spec.includeCucumber) {
    plate = applyPlatterTopping(plate, 'crisp_cucumber').state;
  }
  return plate;
}

test('Doi Fuchka dish unlock gating, bundled Tamarind Chutney, and staged Day 6–7 progression', () => {
  const initial = createInitialShopProgress();
  assert.equal(isDoiFuchkaUnlocked(initial.unlockedIngredients), false);

  // Day 5: Sweet Doi (Doi Fuchka dish) is day-locked
  const day5Try = purchaseIngredient(100, initial, 'sweet_yogurt', 5);
  assert.equal(day5Try.ok, false);
  assert.equal(day5Try.reason, 'locked');

  // Day 6: Crunchy Sev cannot be bought before Doi Fuchka dish is unlocked
  const sevBeforeDoi = purchaseIngredient(100, initial, 'sev_bhujia', 6);
  assert.equal(sevBeforeDoi.ok, false);
  assert.equal(sevBeforeDoi.reason, 'locked');

  // Day 6: Insufficient funds rejected cleanly
  const tooPoor = purchaseIngredient(20, initial, 'sweet_yogurt', 6);
  assert.equal(tooPoor.ok, false);
  assert.equal(tooPoor.reason, 'insufficient_funds');

  // Day 6: Buying Sweet Doi unlocks Doi Fuchka AND auto-bundles tamarind_chutney!
  const unlockDoi = purchaseIngredient(150, initial, 'sweet_yogurt', 6);
  assert.equal(unlockDoi.ok, true);
  assert.equal(unlockDoi.money, 150 - INGREDIENT_CATALOG_BY_ID.sweet_yogurt.unlockCost);
  assert.equal(isDoiFuchkaUnlocked(unlockDoi.shopProgress.unlockedIngredients), true);
  assert.ok(unlockDoi.shopProgress.unlockedIngredients.includes('sweet_yogurt'));
  assert.ok(unlockDoi.shopProgress.unlockedIngredients.includes('tamarind_chutney'));

  // Day 6: Crunchy Sev now unlocks (৳22), while Crisp Cucumber stays locked until Day 7
  const buySev = purchaseIngredient(100, unlockDoi.shopProgress, 'sev_bhujia', 6);
  assert.equal(buySev.ok, true);
  assert.ok(buySev.shopProgress.unlockedIngredients.includes('sev_bhujia'));

  const earlyCucumber = purchaseIngredient(100, buySev.shopProgress, 'crisp_cucumber', 6);
  assert.equal(earlyCucumber.ok, false);
  assert.equal(earlyCucumber.reason, 'locked');

  // Day 7: Crisp Cucumber unlocks cleanly (৳20)
  const buyCucumber = purchaseIngredient(100, buySev.shopProgress, 'crisp_cucumber', 7);
  assert.equal(buyCucumber.ok, true);
  assert.ok(buyCucumber.shopProgress.unlockedIngredients.includes('crisp_cucumber'));

  // Monsoon Festival preview item remains cleanly locked
  const festivalTry = purchaseIngredient(500, buyCucumber.shopProgress, 'premium_tamarind', 12);
  assert.equal(festivalTry.ok, false);
  assert.equal(festivalTry.reason, 'not_purchasable');
});

test('Order generator strictly gates Doi Fuchka & Doi toppings by unlock state', () => {
  const doiLovers = CUSTOMER_ROSTER.filter(
    (c) => c.preferences.likesDoiFuchka && c.preferences.likesCucumber,
  );
  const clara = doiLovers[0] ?? CUSTOMER_ROSTER[0]!;
  const priya = doiLovers[1] ?? CUSTOMER_ROSTER[1]!;
  const rng = makeSeededRandom(2026);

  // Before Doi Fuchka unlock: 0 Doi Fuchka orders across 80 orders even on Day 8
  for (let i = 1; i <= 80; i += 1) {
    const generated = generateOrderSpecForCustomer(clara, {
      dayNumber: 8,
      visitCount: i,
      unlockedIngredients: STARTER_UNLOCKED_INGREDIENTS,
      random: rng,
    });
    assert.equal(generated.spec.dish, 'classic_fuchka');
    assert.equal(generated.spec.includeSev ?? false, false);
    assert.equal(generated.spec.includeCucumber ?? false, false);
  }

  // With Doi Fuchka unlocked (only sweet_yogurt + tamarind_chutney, no sev/cucumber yet)
  const doiBaseUnlocked: readonly PlayableIngredientId[] = [
    ...STARTER_UNLOCKED_INGREDIENTS,
    'sweet_yogurt',
    'tamarind_chutney',
  ];
  let sawDoi = 0;
  let sawClassic = 0;
  for (let i = 1; i <= 100; i += 1) {
    const customer = i % 2 === 0 ? clara : priya;
    const order = generateCustomerOrder(customer, {
      orderId: i,
      dayNumber: 6,
      unlockedIngredients: doiBaseUnlocked,
      random: rng,
    });
    if (order.spec.dish === 'doi_fuchka') {
      sawDoi += 1;
      assert.ok(order.spec.doiLevel === 'regular' || order.spec.doiLevel === 'extra');
      assert.ok(
        order.spec.chutneyLevel === 'regular' || order.spec.chutneyLevel === 'extra',
      );
      assert.equal(order.spec.includeSev ?? false, false);
      assert.equal(order.spec.includeCucumber ?? false, false);
      assert.match(order.requestDialogue, /doi fuchka/i);
      assert.match(order.clarificationDialogue, /doi fuchka/i);
    } else {
      sawClassic += 1;
    }
  }
  assert.ok(sawDoi > 15, `Expected plenty of Doi Fuchka orders, got ${sawDoi}`);
  assert.ok(sawClassic > 10, `Expected Classic Fuchka orders to remain active, got ${sawClassic}`);

  // With sev_bhujia + crisp_cucumber unlocked: both appear in Doi Fuchka orders
  const doiFullUnlocked: readonly PlayableIngredientId[] = [
    ...doiBaseUnlocked,
    'sev_bhujia',
    'crisp_cucumber',
    'bhaja_masala',
    'black_salt',
  ];
  let sawSev = 0;
  let sawCucumber = 0;
  for (let i = 1; i <= 160; i += 1) {
    const customer = i % 2 === 0 ? clara : priya;
    const generated = generateOrderSpecForCustomer(customer, {
      dayNumber: 8,
      visitCount: 4,
      unlockedIngredients: doiFullUnlocked,
      random: rng,
    });
    if (generated.spec.dish === 'doi_fuchka') {
      if (generated.spec.includeSev) sawSev += 1;
      if (generated.spec.includeCucumber) sawCucumber += 1;
    }
  }
  assert.ok(sawSev > 5, `Expected Crunchy Sev Doi orders, got ${sawSev}`);
  assert.ok(sawCucumber > 5, `Expected Crisp Cucumber Doi orders, got ${sawCucumber}`);
});

test('Doi Fuchka prep workflow enforces culinary step ordering, platter guards, and live target/ticket progress', () => {
  let platter = placeServingPlate(createEmptyPlateState(), 'doi_fuchka').state;
  assert.equal(getPlateDishType(platter), 'doi_fuchka');

  // Guard: cannot spoon Sweet Doi before filling at least one shell
  const earlyDoi = applySweetDoi(platter);
  assert.equal(earlyDoi.changed, false);
  assert.equal(getValidPrepTargets(platter, 'sweet_yogurt').platterValid, false);

  // Place, crack, and fill 4 shells
  for (let i = 0; i < 4; i += 1) {
    platter = placeShellInSlot(platter, i).state;
    platter = crackShellInSlot(platter, i).state;
    platter = fillShellInSlot(platter, i).state;
  }

  // Guard: cannot drizzle Chutney or sprinkle Sev before coating with Sweet Doi
  assert.equal(applyTamarindChutney(platter).changed, false);
  assert.equal(applyPlatterTopping(platter, 'sev_bhujia').changed, false);
  assert.equal(getValidPrepTargets(platter, 'tamarind_chutney').platterValid, false);
  assert.equal(getValidPrepTargets(platter, 'sweet_yogurt').platterValid, true);

  // Guard: liquid Tamarind Tok cannot be poured on a Doi Fuchka platter
  assert.equal(pourTamarindTok(platter).changed, false);
  assert.equal(applyTokAddition(platter, 'lime').changed, false);

  // Spoon Sweet Doi 1× then 2× (3rd click blocked)
  const doi1 = applySweetDoi(platter);
  assert.equal(doi1.changed, true);
  assert.equal(doi1.state.doiLevel, 1);
  platter = doi1.state;

  // Now Chutney & platter toppings are valid targets!
  assert.equal(getValidPrepTargets(platter, 'tamarind_chutney').platterValid, true);
  assert.equal(getValidPrepTargets(platter, 'sev_bhujia').platterValid, true);
  assert.equal(getValidPrepTargets(platter, 'crisp_cucumber').platterValid, true);

  const doi2 = applySweetDoi(platter);
  assert.equal(doi2.changed, true);
  assert.equal(doi2.state.doiLevel, 2);
  platter = doi2.state;
  assert.equal(applySweetDoi(platter).changed, false);

  // Drizzle Tamarind Chutney 1× then 2×
  platter = applyTamarindChutney(platter).state;
  assert.equal(platter.chutneyLevel, 1);
  platter = applyTamarindChutney(platter).state;
  assert.equal(platter.chutneyLevel, 2);
  assert.equal(applyTamarindChutney(platter).changed, false);

  // Sprinkle Sev, Cucumber, Cilantro, and 2× Chili
  platter = applyPlatterTopping(platter, 'sev_bhujia').state;
  platter = applyPlatterTopping(platter, 'crisp_cucumber').state;
  platter = applyPlatterTopping(platter, 'cilantro').state;
  platter = applyPlatterTopping(platter, 'chili').state;
  platter = applyPlatterTopping(platter, 'chili').state;
  assert.equal(platter.platterToppings?.hasSev, true);
  assert.equal(platter.platterToppings?.hasCucumber, true);
  assert.equal(platter.platterToppings?.hasCilantro, true);
  assert.equal(platter.platterToppings?.chiliLevel, 2);
  assert.equal(canServePlate(platter), true);

  const matchingSpec: FuchkaOrderSpec = {
    dish: 'doi_fuchka',
    pieceCount: 4,
    includeOnion: false,
    includeCilantro: true,
    spiceLevel: 'spicy',
    tokLevel: 'regular',
    doiLevel: 'extra',
    chutneyLevel: 'extra',
    includeSev: true,
    includeCucumber: true,
  };
  const ticketLines = getOrderTicketLines(matchingSpec);
  const ticketText = ticketLines.map((l) => `${l.label}: ${l.value}`).join(' | ');
  assert.match(ticketText, /Extra Doi/i);
  assert.match(ticketText, /Extra Chutney/i);
  assert.match(ticketText, /Crunchy Sev/i);
  assert.match(ticketText, /Crisp Cucumber/i);

  const progress = getOrderTicketProgress(platter, matchingSpec);
  assert.equal(progress.allRequirementsMet, true);
  assert.equal(progress.rowStatuses.every((s) => s === 'met'), true);
});

test('Doi Fuchka strict order evaluation scores perfect, partial, unrequested toppings, and dish mismatches accurately', () => {
  const crunchyDoiSpec: FuchkaOrderSpec = {
    dish: 'doi_fuchka',
    pieceCount: 5,
    includeOnion: true,
    includeCilantro: true,
    spiceLevel: 'mild',
    tokLevel: 'regular',
    doiLevel: 'regular',
    chutneyLevel: 'regular',
    includeSev: true,
    includeCucumber: false,
  };

  // 1. Perfect Doi Fuchka platter
  const perfectPlatter = buildDoiPlatterFromSpec(crunchyDoiSpec);
  const perfectEval = evaluateFuchkaPlate(
    perfectPlatter,
    crunchyDoiSpec,
    'Clara',
    10,
    'clara',
    'happy',
  );
  assert.equal(perfectEval.tier, 'perfect');
  assert.equal(perfectEval.accuracyPercent, 100);
  // Base 5pc Doi Fuchka + Crunchy Sev bonus from MENU_PRICING_CONFIG
  assert.equal(
    perfectEval.salesAmount,
    Number(
      (
        MENU_PRICING_CONFIG.doiBaseByPieces[5] +
        MENU_PRICING_CONFIG.specialtyAddonBonuses.sev_bhujia
      ).toFixed(2),
    ),
  );
  assert.ok(perfectEval.tipAmount > 0);
  assert.equal(resolveRecipeForOrderSpec(crunchyDoiSpec).id, 'crunchy_doi_fuchka');

  // 2. Partial/missing toppings (omit Chutney & Crunchy Sev)
  let missingChutneyPlatter = placeServingPlate(createEmptyPlateState(), 'doi_fuchka').state;
  for (let i = 0; i < 5; i += 1) {
    missingChutneyPlatter = placeShellInSlot(missingChutneyPlatter, i).state;
    missingChutneyPlatter = crackShellInSlot(missingChutneyPlatter, i).state;
    missingChutneyPlatter = fillShellInSlot(missingChutneyPlatter, i).state;
  }
  missingChutneyPlatter = applySweetDoi(missingChutneyPlatter).state;
  missingChutneyPlatter = applyPlatterTopping(missingChutneyPlatter, 'onion').state;
  missingChutneyPlatter = applyPlatterTopping(missingChutneyPlatter, 'cilantro').state;

  const partialEval = evaluateFuchkaPlate(
    missingChutneyPlatter,
    crunchyDoiSpec,
    'Clara',
    11,
    'clara',
    'happy',
  );
  assert.notEqual(partialEval.tier, 'perfect');
  assert.ok(partialEval.accuracyPercent < 90);
  assert.ok(partialEval.issues.some((m) => /chutney/i.test(m)));
  assert.ok(partialEval.issues.some((m) => /sev/i.test(m)));

  // 3. Dish mismatch: serving a Classic Fuchka plate for a Doi Fuchka order is rejected cleanly
  let classicPlate = placeServingPlate(createEmptyPlateState(), 'classic_fuchka').state;
  for (let i = 0; i < 5; i += 1) {
    classicPlate = placeShellInSlot(classicPlate, i).state;
    classicPlate = crackShellInSlot(classicPlate, i).state;
    classicPlate = fillShellInSlot(classicPlate, i).state;
  }
  classicPlate = pourTamarindTok(classicPlate).state;

  const wrongDishEval = evaluateFuchkaPlate(
    classicPlate,
    crunchyDoiSpec,
    'Clara',
    12,
    'clara',
    'happy',
  );
  assert.equal(wrongDishEval.tier, 'needs_work');
  assert.ok(wrongDishEval.accuracyPercent <= 25);
  assert.ok(wrongDishEval.issues.some((m) => /doi fuchka platter/i.test(m)));

  // 4. Reverse mismatch: serving a Doi Fuchka platter for a Classic Fuchka order
  const classicSpec: FuchkaOrderSpec = {
    dish: 'classic_fuchka',
    pieceCount: 5,
    includeOnion: true,
    includeCilantro: true,
    spiceLevel: 'mild',
    tokLevel: 'regular',
  };
  const reverseMismatch = evaluateFuchkaPlate(
    perfectPlatter,
    classicSpec,
    'Marcus',
    13,
    'marcus',
    'happy',
  );
  assert.equal(reverseMismatch.tier, 'needs_work');
  assert.ok(reverseMismatch.issues.some((m) => /classic fuchka/i.test(m)));

  // Flavour profile reads Doi Fuchka platter layers accurately
  const profile = computePlateFlavourProfile(perfectPlatter);
  assert.ok(profile.sweetness >= 3);
  assert.ok(profile.richness >= 3);
});

test('Recipe Book, MyPad achievements, customer reviews, and save/restore support Doi Fuchka seamlessly', () => {
  assert.equal(getRecipesByDish('classic_fuchka').length, 7);
  assert.equal(getRecipesByDish('doi_fuchka').length, 4);
  assert.equal(FUCHKA_RECIPE_CATALOG.length, 11);

  const doiUnlocked: readonly PlayableIngredientId[] = [
    ...STARTER_UNLOCKED_INGREDIENTS,
    'sweet_yogurt',
    'tamarind_chutney',
    'sev_bhujia',
    'crisp_cucumber',
  ];
  const unlockedRecipes = getUnlockedRecipes(doiUnlocked);
  assert.equal(
    unlockedRecipes.filter((r) => r.dish === 'doi_fuchka').length,
    4,
  );

  // Completing a Doi Fuchka order awards Doi Fuchka achievement & generates authentic Doi review
  const spec: FuchkaOrderSpec = {
    dish: 'doi_fuchka',
    pieceCount: 4,
    includeOnion: true,
    includeCilantro: true,
    spiceLevel: 'mild',
    tokLevel: 'regular',
    doiLevel: 'regular',
    chutneyLevel: 'regular',
    includeSev: true,
    includeCucumber: false,
  };
  const platter = buildDoiPlatterFromSpec(spec);
  const evaluation = evaluateFuchkaPlate(platter, spec, 'Clara', 42, 'clara', 'happy');
  const mypad = recordCompletedOrderInMyPad({
    mypad: createInitialMyPadProgress(6, 15),
    dayNumber: 6,
    order: {
      id: 42,
      customerId: 'clara',
      customerName: 'Clara',
      customerTag: 'Neighborhood Regular',
      personalityId: 'regular',
      isReturningCustomer: true,
      requestDialogue: 'One Crunchy Doi Fuchka platter please!',
      clarificationDialogue: '4 Doi Fuchka with Sweet Doi, Tamarind Chutney, and Crunchy Sev.',
      waitingDialogue: 'Taking my time—excited for Doi Fuchka!',
      readyDialogue: 'Ooh, that Doi Fuchka platter looks delicious!',
      summary: 'Doi Fuchka · 4pc · Sweet Doi · Chutney · Sev',
      spec,
    },
    evaluation,
    patienceTier: 'happy',
    dailyStats: createInitialDailyStats(6, 80),
    customerRecords: {},
    shopProgress: {
      ...createInitialShopProgress(),
      unlockedIngredients: [...doiUnlocked],
    },
  });
  assert.equal(mypad.lifetimeStats.totalDoiFuchkaServed, 1);
  assert.equal(mypad.lifetimeStats.totalDoiFuchkaPerfect, 1);
  assert.equal(mypad.completedAchievementDays.ach_doi_first, 6);
  assert.equal(mypad.reviews.length, 1);
  assert.match(mypad.reviews[0]!.comment, /sev|doi|chutney/i);

  // Mid-shift Doi Fuchka platter save/restore round-trip
  const storage = createMemoryStorage();
  const baseState = createInitialRestaurantState({
    initialDayPhase: 'open',
    shopProgress: {
      ...createInitialShopProgress(),
      unlockedIngredients: [...doiUnlocked],
    },
    initialOrder: {
      id: 99,
      customerId: 'FACE_005',
      customerName: 'The Energetic Regular',
      customerTag: 'Regular',
      isReturningCustomer: true,
      requestDialogue: 'Doi Fuchka please!',
      clarificationDialogue: '4 Doi Fuchka with Sweet Doi & Chutney.',
      waitingDialogue: 'Ready when you are!',
      readyDialogue: 'Looks wonderful!',
      summary: 'Doi Fuchka · 4pc',
      spec,
    },
  });
  const acceptedState = transitionRestaurantState(baseState, {
    type: 'ACCEPT_ORDER',
  });
  const prepState = transitionRestaurantState(acceptedState, {
    type: 'COMPLETE_TRANSITION',
  });
  const snapshot = createActiveShiftSnapshot(prepState, platter, [98]);
  assert.ok(snapshot);

  saveGameProgress(
    {
      dayNumber: 6,
      money: 95.5,
      customerHappiness: 94,
      totalOrdersCompleted: 20,
      customerRecords: {},
      unlocks: ['classic_fuchka'],
      settings: { soundEnabled: true },
      pendingNextDay: false,
      shopProgress: {
        ...createInitialShopProgress(),
        // Intentionally omit tamarind_chutney to verify sanitizer auto-bundles it when sweet_yogurt is unlocked
        unlockedIngredients: [...STARTER_UNLOCKED_INGREDIENTS, 'sweet_yogurt'],
      },
      mypadProgress: mypad,
      activeShiftSnapshot: snapshot,
    },
    storage,
  );

  const loaded = loadSavedProgress(storage);
  assert.ok(loaded.shopProgress?.unlockedIngredients.includes('sweet_yogurt'));
  assert.ok(loaded.shopProgress?.unlockedIngredients.includes('tamarind_chutney'));
  assert.ok(loaded.unlocks.includes('doi_fuchka'));
  assert.equal(loaded.activeShiftSnapshot?.livePrepPlate.dishType, 'doi_fuchka');
  assert.equal(loaded.activeShiftSnapshot?.livePrepPlate.doiLevel, 1);
  assert.equal(loaded.activeShiftSnapshot?.livePrepPlate.chutneyLevel, 1);
  assert.equal(loaded.activeShiftSnapshot?.livePrepPlate.platterToppings?.hasSev, true);

  const restored = restoreRestaurantStateFromSnapshot(loaded);
  assert.ok(restored);
  assert.equal(restored.activeOrder.spec.dish, 'doi_fuchka');
  assert.equal(restored.mypadProgress.lifetimeStats.totalDoiFuchkaServed, 1);
});
