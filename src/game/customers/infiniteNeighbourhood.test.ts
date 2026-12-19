import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CANONICAL_PORTRAIT_HEIGHT,
  CANONICAL_PORTRAIT_WIDTH,
  PORTRAIT_INK_HEX,
  type ModularExpressionId,
} from './art/characterArtTypes';
import {
  MODULAR_COMPONENT_ASSETS,
  computeAppearanceSignature,
  computeVisualDistinctivenessKey,
  normalizeAppearanceConfig,
  validateAppearanceConfig,
} from './art/componentCatalog';
import {
  buildFaceAnatomyRender,
  buildFaceAnatomySvg,
} from './art/faceAnatomyRenderer';
import {
  ASYMMETRY_PRESET_IDS,
  FACE_FOUNDATIONS,
  computeFacialMajorFeaturesKey,
  computeFacialStructureKey,
  resolveFacialBlueprint,
} from './art/faceFoundations';
import { PortraitLruCache } from './art/ModularPortraitCache';
import {
  CANONICAL_ANCHOR_COLORS,
  parseHexRgb,
  recolorLayerPixelsInPlace,
} from './art/paletteRecolor';
import { PERSONALITY_IDS } from './customerPersonalities';
import {
  ALL_SIGNATURE_CUSTOMERS,
  INITIAL_NEIGHBOURHOOD_POPULATION,
  INITIAL_NEIGHBOURHOOD_RESIDENTS,
  isKnownCustomerId,
  resolveCustomerById,
} from './customerRegistry';
import { CUSTOMER_ROSTER, getCustomerById } from './customerRoster';
import {
  advanceNeighbourhoodStateForCustomer,
  recordCustomerVisit,
  spawnNextCustomerOrder,
} from './customerSpawner';
import {
  FIRST_DYNAMIC_RESIDENT_SEQ,
  createInitialNeighbourhoodState,
  type CustomerVisitRecord,
  type NeighbourhoodPopulationState,
} from './customerTypes';
import { validateOrderSpec } from './orderGenerator';
import {
  getOrCreateResidentBySequence,
  resolveProceduralResidentById,
} from './proceduralPopulation';
import { EXPANDED_SIGNATURE_CUSTOMERS } from './signatureCustomers';
import type { PlayableIngredientId } from '../shop/shopTypes';
import {
  createInitialRestaurantState,
  transitionRestaurantState,
} from '../state/restaurantState';
import {
  SAVE_STORAGE_KEY,
  loadSavedProgress,
  saveGameProgress,
  type StorageAdapter,
} from '../state/saveStorage';
import { createDefaultUserSettings } from '../state/userSettings';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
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

test('Infinite Neighbourhood establishes 48 signature regulars, 500 instantiated initial residents, and preserves original 12 roster', () => {
  assert.equal(CUSTOMER_ROSTER.length, 12);
  assert.equal(EXPANDED_SIGNATURE_CUSTOMERS.length, 36);
  assert.equal(ALL_SIGNATURE_CUSTOMERS.length, 48);
  assert.equal(INITIAL_NEIGHBOURHOOD_RESIDENTS.length, 500);
  assert.equal(INITIAL_NEIGHBOURHOOD_POPULATION.length, 548);

  const ids = new Set<string>();
  for (const person of INITIAL_NEIGHBOURHOOD_POPULATION) {
    assert.ok(!ids.has(person.id), `Duplicate customer id: ${person.id}`);
    ids.add(person.id);
    assert.ok(person.name.trim().length >= 3);
    assert.ok(person.orderVariants.length >= 1);
    assert.ok(person.waitingLines.length >= 2);
    assert.ok(person.readyLines.length >= 2);
    assert.ok(person.reactions.perfect.length >= 2);
    assert.ok(person.reactions.good.length >= 2);
    assert.ok(person.reactions.needsWork.length >= 2);
  }

  // All 6 behavioral personalities represented across both signatures and residents
  const sigPersonalities = new Set(ALL_SIGNATURE_CUSTOMERS.map((c) => c.personalityId));
  const resPersonalities = new Set(INITIAL_NEIGHBOURHOOD_RESIDENTS.map((c) => c.personalityId));
  for (const pid of PERSONALITY_IDS) {
    assert.ok(sigPersonalities.has(pid), `Signature cast missing personality ${pid}`);
    assert.ok(resPersonalities.has(pid), `Resident population missing personality ${pid}`);
  }
});

test('all 87 modular art PNG layers exist on disk as valid 450x490 PNGs and all 536 initial modular characters + 50 newcomers are valid and unique', () => {
  assert.equal(MODULAR_COMPONENT_ASSETS.length, 87);

  const publicRoot = path.resolve(process.cwd(), 'public');
  for (const asset of MODULAR_COMPONENT_ASSETS) {
    const filePath = path.join(publicRoot, asset.path.replace(/^\//, ''));
    assert.ok(fs.existsSync(filePath), `Missing modular layer PNG on disk: ${filePath}`);
    const buf = fs.readFileSync(filePath);
    // Check PNG magic header
    assert.equal(buf[0], 0x89);
    assert.equal(buf[1], 0x50);
    assert.equal(buf[2], 0x4e);
    assert.equal(buf[3], 0x47);
    // Check PNG IHDR width & height (bytes 16..23 big-endian)
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    assert.equal(
      width,
      CANONICAL_PORTRAIT_WIDTH,
      `${asset.id} width ${width} != ${CANONICAL_PORTRAIT_WIDTH}`,
    );
    assert.equal(
      height,
      CANONICAL_PORTRAIT_HEIGHT,
      `${asset.id} height ${height} != ${CANONICAL_PORTRAIT_HEIGHT}`,
    );
  }

  const allModular = [
    ...EXPANDED_SIGNATURE_CUSTOMERS,
    ...INITIAL_NEIGHBOURHOOD_RESIDENTS,
  ];
  assert.equal(allModular.length, 536);

  const visualKeys = new Set<string>();
  const signatures = new Set<string>();

  for (const char of allModular) {
    const app = char.visuals.modularAppearance;
    assert.ok(app, `Modular character ${char.id} missing modularAppearance`);
    const validation = validateAppearanceConfig(app);
    assert.equal(
      validation.valid,
      true,
      `Appearance invalid for ${char.id}: ${validation.issues.join('; ')}`,
    );

    const vk = computeVisualDistinctivenessKey(app);
    const sig = computeAppearanceSignature(app);
    assert.ok(!visualKeys.has(vk), `Visual distinctiveness collision for ${char.id}: ${vk}`);
    assert.ok(!signatures.has(sig), `Appearance hash collision for ${char.id}: ${sig}`);
    visualKeys.add(vk);
    signatures.add(sig);
  }

  // Verify 50 dynamic newcomers (res_0501..res_0550) are also valid and deterministic
  for (let seq = 501; seq <= 550; seq += 1) {
    const newcomer = getOrCreateResidentBySequence(seq);
    assert.equal(newcomer.populationTier, 'dynamic_arrival');
    assert.equal(newcomer.residentNumber, seq);
    const app = newcomer.visuals.modularAppearance;
    assert.ok(app);
    const validation = validateAppearanceConfig(app);
    assert.equal(validation.valid, true, `Dynamic newcomer ${newcomer.id} invalid`);
  }
});

test('deterministic regeneration and infinite expansion produce identical identities across lookups', () => {
  const res1a = getOrCreateResidentBySequence(1);
  const res1b = resolveProceduralResidentById('res_0001');
  const res1c = resolveCustomerById('res_0001');
  assert.ok(res1b);
  assert.ok(res1c);
  assert.equal(res1a.name, res1b.name);
  assert.equal(res1a.name, res1c.name);
  assert.equal(res1a.personalityId, res1b.personalityId);
  assert.deepEqual(res1a.visuals.modularAppearance, res1b.visuals.modularAppearance);

  const farA = getOrCreateResidentBySequence(1250);
  const farB = resolveCustomerById('res_1250');
  const farC = getCustomerById('res_1250');
  assert.ok(farB);
  assert.equal(farA.id, 'res_1250');
  assert.equal(farA.name, farB.name);
  assert.equal(farA.name, farC.name);
  assert.deepEqual(farA.visuals.modularAppearance, farC.visuals.modularAppearance);
  assert.equal(isKnownCustomerId('res_1250'), true);
  assert.equal(isKnownCustomerId('sig_ananya'), true);
  assert.equal(isKnownCustomerId('not_a_real_customer'), false);

  // Legacy fallback compatibility preserved (unknown id -> Clara)
  assert.equal(getCustomerById('tariq').id, 'clara');
  assert.equal(getCustomerById('sig_tariq').id, 'sig_tariq');
});

test('ink-preserving palette recolor preserves #43252A outlines while remapping fills', () => {
  const ink = parseHexRgb(PORTRAIT_INK_HEX);
  const skin = parseHexRgb(CANONICAL_ANCHOR_COLORS.skin.base);
  const buf = new Uint8ClampedArray([
    ink.r, ink.g, ink.b, 255, // pixel 0: pure outline ink
    skin.r, skin.g, skin.b, 255, // pixel 1: canonical skin anchor
    255, 255, 255, 255, // pixel 2: specular white
    0, 0, 0, 0, // pixel 3: transparent
  ]);

  const sampleAppearance = EXPANDED_SIGNATURE_CUSTOMERS[0]!.visuals.modularAppearance!;
  recolorLayerPixelsInPlace(buf, 'skin', {
    ...sampleAppearance,
    skinTone: 'deep_espresso',
  });

  // Outline ink pixel stays untouched
  assert.equal(buf[0], ink.r);
  assert.equal(buf[1], ink.g);
  assert.equal(buf[2], ink.b);
  assert.equal(buf[3], 255);

  // Skin pixel remapped significantly darker for deep_espresso
  assert.ok(buf[4]! < skin.r - 60, `Expected darker skin red, got ${buf[4]}`);

  // White specular pixel & transparent pixel untouched
  assert.equal(buf[8], 255);
  assert.equal(buf[9], 255);
  assert.equal(buf[10], 255);
  assert.equal(buf[15], 0);
});

test('PortraitLruCache enforces bounded memory cap and never evicts pinned active portraits', () => {
  const cache = new PortraitLruCache(4);
  const evictedLog: string[] = [];

  cache.insert('p1', (k) => evictedLog.push(k));
  cache.insert('p2', (k) => evictedLog.push(k));
  cache.insert('p3', (k) => evictedLog.push(k));
  cache.insert('p4', (k) => evictedLog.push(k));
  assert.equal(cache.size, 4);
  assert.equal(evictedLog.length, 0);

  // Pin oldest entry p1 (e.g., active customer at counter) and refresh p2
  cache.setPinnedScope('counter', ['p1']);
  assert.equal(cache.touch('p2'), true);

  // Inserting p5 should skip pinned p1 and recently-touched p2, evicting p3
  cache.insert('p5', (k) => evictedLog.push(k));
  assert.deepEqual(evictedLog, ['p3']);
  assert.equal(cache.has('p1'), true);
  assert.equal(cache.has('p2'), true);
  assert.equal(cache.has('p3'), false);
  assert.equal(cache.has('p5'), true);
  assert.equal(cache.size, 4);

  // Unpinning and inserting beyond cap cleanly evicts oldest entries
  cache.clearPinnedScope('counter');
  cache.insert('p6', (k) => evictedLog.push(k));
  assert.equal(cache.has('p1'), false);
  assert.equal(cache.size, 4);
  assert.equal(cache.getStats().evictions, 2);
});

test('100-day Living Neighbourhood simulation balances returning regulars, returning residents, fresh faces, and infinite newcomers with 100% valid orders', () => {
  const rng = createSeededRng(20260516);
  const unlockedAll: readonly PlayableIngredientId[] = [
    'shells',
    'aloo_chola',
    'onion',
    'cilantro',
    'chili',
    'tamarind_tok',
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

  let records: Record<string, CustomerVisitRecord> = {};
  let neighbourhoodState: NeighbourhoodPopulationState = createInitialNeighbourhoodState();
  let recentIds: string[] = [];
  let orderId = 0;

  let returningVisits = 0;
  let returningSignatureVisits = 0;
  let returningResidentVisits = 0;
  const metSignatures = new Set<string>();
  const metInitialResidents = new Set<string>();
  const metDynamicNewcomers = new Set<string>();

  for (let day = 1; day <= 100; day += 1) {
    const unlocked: readonly PlayableIngredientId[] =
      day < 6
        ? ['shells', 'aloo_chola', 'onion', 'cilantro', 'chili', 'tamarind_tok', 'bhaja_masala']
        : unlockedAll;

    for (let slot = 0; slot < 8; slot += 1) {
      orderId += 1;
      const prevId = recentIds[recentIds.length - 1] ?? null;

      const order = spawnNextCustomerOrder({
        orderId,
        dayNumber: day,
        recentCustomerIds: recentIds,
        visitRecords: records,
        neighbourhoodState,
        unlockedIngredients: unlocked,
        forceCustomerId: day === 1 && slot === 0 ? 'clara' : undefined,
        random: rng,
      });

      assert.notEqual(
        order.customerId,
        prevId,
        `Back-to-back repeat of ${order.customerId} on Day ${day} slot ${slot}`,
      );

      const validation = validateOrderSpec(order.spec, unlocked);
      assert.equal(
        validation.valid,
        true,
        `Order #${orderId} failed spec validation: ${validation.errors.join('; ')}`,
      );

      const customerDef = getCustomerById(order.customerId);
      const priorCount = records[order.customerId]?.visitCount ?? 0;
      assert.equal(order.isReturningCustomer, priorCount >= 1);

      if (priorCount >= 1) {
        returningVisits += 1;
        if (customerDef.populationTier === 'resident' || customerDef.populationTier === 'dynamic_arrival') {
          returningResidentVisits += 1;
        } else {
          returningSignatureVisits += 1;
        }
      }

      if (customerDef.populationTier === 'dynamic_arrival') {
        metDynamicNewcomers.add(order.customerId);
      } else if (customerDef.populationTier === 'resident') {
        metInitialResidents.add(order.customerId);
      } else {
        metSignatures.add(order.customerId);
      }

      neighbourhoodState = advanceNeighbourhoodStateForCustomer(
        neighbourhoodState,
        order.customerId,
      );
      records = recordCustomerVisit(
        records,
        order.customerId,
        slot % 5 === 0 ? 'good' : 'perfect',
        day,
        slot % 5 === 0 ? 85 : 100,
        order.summary,
        order.spec,
      );
      recentIds = [...recentIds.slice(-6), order.customerId];
    }
  }

  const totalUniqueMet = Object.keys(records).length;
  assert.ok(totalUniqueMet >= 200, `Expected >=200 unique neighbours across 100 days, met ${totalUniqueMet}`);
  assert.ok(metSignatures.size >= 35, `Expected >=35 signature regulars met, met ${metSignatures.size}`);
  assert.ok(metInitialResidents.size >= 150, `Expected >=150 initial residents met, met ${metInitialResidents.size}`);
  assert.ok(metDynamicNewcomers.size >= 15, `Expected >=15 dynamic newcomers (res_0501+), met ${metDynamicNewcomers.size}`);
  assert.ok(returningVisits >= 180, `Expected strong recurring visits, got ${returningVisits}`);
  assert.ok(returningSignatureVisits >= 40, `Expected recurring signature regulars, got ${returningSignatureVisits}`);
  assert.ok(returningResidentVisits >= 40, `Expected recurring neighbourhood residents, got ${returningResidentVisits}`);
  assert.ok(neighbourhoodState.nextDynamicResidentSeq > FIRST_DYNAMIC_RESIDENT_SEQ + 10);
});

test('save persistence migrates legacy v4 saves seamlessly and round-trips Infinite Neighbourhood residents & dynamic newcomers', () => {
  const storage = createMemoryStorage();

  // 1. Legacy save without neighbourhoodState
  const legacyPayload = {
    version: 4,
    dayNumber: 9,
    money: 184.5,
    customerHappiness: 92,
    totalOrdersCompleted: 42,
    customerRecords: {
      clara: {
        customerId: 'clara',
        visitCount: 5,
        perfectCount: 4,
        lastTier: 'perfect',
        lastVisitDay: 8,
      },
    },
    unlocks: ['classic_fuchka', 'doi_fuchka'],
    settings: createDefaultUserSettings(),
    pendingNextDay: false,
  };
  storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(legacyPayload));

  const migrated = loadSavedProgress(storage);
  assert.equal(migrated.dayNumber, 9);
  assert.equal(migrated.money, 184.5);
  assert.equal(migrated.customerRecords.clara?.visitCount, 5);
  assert.equal(migrated.neighbourhoodState?.nextDynamicResidentSeq, 501);
  assert.deepEqual(migrated.neighbourhoodState?.discoveredDynamicResidentIds, []);

  // 2. Save & reload with signature regulars, initial residents, and dynamic newcomers
  let records = recordCustomerVisit(migrated.customerRecords, 'sig_ananya', 'perfect', 9, 100);
  records = recordCustomerVisit(records, 'res_0184', 'perfect', 9, 100);
  records = recordCustomerVisit(records, 'res_0504', 'good', 9, 88);

  const savedOk = saveGameProgress(
    {
      dayNumber: 10,
      money: 215.25,
      customerHappiness: 95,
      totalOrdersCompleted: 45,
      customerRecords: records,
      unlocks: migrated.unlocks,
      settings: migrated.settings,
      pendingNextDay: false,
      shopProgress: migrated.shopProgress,
      mypadProgress: migrated.mypadProgress,
      gardenProgress: migrated.gardenProgress,
      neighbourhoodState: {
        worldSeed: 'maple-row-fuchka-v1',
        nextDynamicResidentSeq: 505,
        discoveredDynamicResidentIds: ['res_0504'],
      },
    },
    storage,
  );
  assert.equal(savedOk, true);

  const reloaded = loadSavedProgress(storage);
  assert.equal(reloaded.customerRecords['sig_ananya']?.visitCount, 1);
  assert.equal(reloaded.customerRecords['res_0184']?.visitCount, 1);
  assert.equal(reloaded.customerRecords['res_0504']?.visitCount, 1);
  assert.equal(reloaded.neighbourhoodState?.nextDynamicResidentSeq, 505);
  assert.ok(reloaded.neighbourhoodState?.discoveredDynamicResidentIds.includes('res_0504'));

  // 3. RestaurantState reducer initializes cleanly from reloaded Infinite Neighbourhood save
  let state = createInitialRestaurantState({
    savedData: reloaded,
    initialDayPhase: 'open',
    random: createSeededRng(99),
  });
  assert.equal(state.neighbourhoodState?.nextDynamicResidentSeq, 505);
  // Advance to leaving -> spawn next customer safely
  state = transitionRestaurantState(state, { type: 'ABANDON_ORDER' });
  state = transitionRestaurantState(state, { type: 'BEGIN_CUSTOMER_LEAVE' });
  state = transitionRestaurantState(state, {
    type: 'SPAWN_NEXT_CUSTOMER',
    random: createSeededRng(101),
  });
  assert.ok(isKnownCustomerId(state.activeOrder.customerId));
});

test('Task 016.7: 120 curated face foundations, 536/536 unique permanent faceDesignIds, structural blueprints & balanced spread', () => {
  assert.ok(
    FACE_FOUNDATIONS.length >= 120,
    `Expected >=120 curated face foundations, got ${FACE_FOUNDATIONS.length}`,
  );

  // All 36 modular signatures must have 36 distinct Face Foundations & permanent face_001..face_036 IDs
  const sigFoundations = new Set<string>();
  const designIds = new Set<string>();
  const asymmetryCounts = new Map<string, number>();

  for (let i = 0; i < EXPANDED_SIGNATURE_CUSTOMERS.length; i += 1) {
    const sig = EXPANDED_SIGNATURE_CUSTOMERS[i]!;
    const bp = sig.visuals.modularAppearance?.facialBlueprint;
    assert.ok(bp, `Signature ${sig.id} missing facialBlueprint`);
    assert.ok(
      !sigFoundations.has(bp.foundationId),
      `Duplicate signature face foundation on ${sig.id}: ${bp.foundationId}`,
    );
    sigFoundations.add(bp.foundationId);
    assert.equal(bp.faceDesignId, `face_${String(i + 1).padStart(3, '0')}`);
    assert.ok(
      bp.asymmetryPreset && ASYMMETRY_PRESET_IDS.includes(bp.asymmetryPreset),
      `Signature ${sig.id} missing valid asymmetryPreset`,
    );
  }
  assert.equal(sigFoundations.size, 36);

  // All 536 modular identities must have 100% unique permanent faceDesignIds, pure facial structure keys,
  // AND major-feature keys (completely ignoring hair, clothes, glasses, hats, accessories, and skin tone)
  const allModular = [
    ...EXPANDED_SIGNATURE_CUSTOMERS,
    ...INITIAL_NEIGHBOURHOOD_RESIDENTS,
  ];
  const structureKeys = new Set<string>();
  const majorKeys = new Set<string>();
  const foundationCounts = new Map<string, number>();

  for (const c of allModular) {
    const bp = c.visuals.modularAppearance?.facialBlueprint;
    assert.ok(bp, `${c.id} missing facialBlueprint`);
    assert.ok(bp.faceDesignId, `${c.id} missing permanent faceDesignId`);
    assert.ok(!designIds.has(bp.faceDesignId), `Duplicate faceDesignId on ${c.id}: ${bp.faceDesignId}`);
    designIds.add(bp.faceDesignId);

    assert.ok(
      bp.asymmetryPreset && ASYMMETRY_PRESET_IDS.includes(bp.asymmetryPreset),
      `${c.id} missing valid asymmetryPreset`,
    );
    asymmetryCounts.set(bp.asymmetryPreset, (asymmetryCounts.get(bp.asymmetryPreset) ?? 0) + 1);

    const sk = computeFacialStructureKey(bp);
    const mk = computeFacialMajorFeaturesKey(bp);
    assert.ok(!structureKeys.has(sk), `Facial structure collision on ${c.id}: ${sk}`);
    assert.ok(!majorKeys.has(mk), `Facial major-feature collision on ${c.id}: ${mk}`);
    structureKeys.add(sk);
    majorKeys.add(mk);
    foundationCounts.set(bp.foundationId, (foundationCounts.get(bp.foundationId) ?? 0) + 1);
  }

  assert.equal(designIds.size, 536);
  assert.equal(structureKeys.size, 536);
  assert.equal(majorKeys.size, 536);
  assert.equal(
    foundationCounts.size,
    FACE_FOUNDATIONS.length,
    'Every curated face foundation should be actively represented in the initial neighbourhood',
  );
  const maxPerFoundation = Math.max(...foundationCounts.values());
  assert.ok(
    maxPerFoundation <= 6,
    `No single face foundation should dominate; max observed = ${maxPerFoundation}`,
  );
  assert.equal(
    asymmetryCounts.size,
    ASYMMETRY_PRESET_IDS.length,
    'All organic asymmetry presets should be represented across the cast',
  );

  // Verify Sraboni C. (res_0247) retains her exact identity and permanent Task 016.7 faceDesignId
  const sraboni = INITIAL_NEIGHBOURHOOD_RESIDENTS.find((c) => c.id === 'res_0247');
  assert.ok(sraboni);
  assert.equal(sraboni.name, 'Sraboni C.');
  assert.equal(sraboni.visuals.modularAppearance?.facialBlueprint?.faceDesignId, 'face_283');

  // Dynamic newcomers res_0501..res_0550 deterministically get face_537..face_586 + valid asymmetryPreset
  for (let seq = 501; seq <= 550; seq += 1) {
    const newcomer = getOrCreateResidentBySequence(seq);
    const bp = newcomer.visuals.modularAppearance?.facialBlueprint;
    assert.ok(bp);
    assert.equal(bp.faceDesignId, `face_${String(36 + seq).padStart(3, '0')}`);
    assert.ok(bp.asymmetryPreset && ASYMMETRY_PRESET_IDS.includes(bp.asymmetryPreset));
  }
});

test('Task 016.7: all 7 expressions preserve character anatomical anchors, vary expressive SVG cleanly, and render fast', () => {
  const expressions: readonly ModularExpressionId[] = [
    'neutral',
    'happy',
    'explaining',
    'excited',
    'disappointed',
    'impatient',
    'surprised',
  ];
  const sraboni = INITIAL_NEIGHBOURHOOD_RESIDENTS.find((c) => c.id === 'res_0247')!;
  const sampleChars = [
    sraboni,
    EXPANDED_SIGNATURE_CUSTOMERS[0]!,
    EXPANDED_SIGNATURE_CUSTOMERS[1]!,
    EXPANDED_SIGNATURE_CUSTOMERS[6]!,
    INITIAL_NEIGHBOURHOOD_RESIDENTS[0]!,
    INITIAL_NEIGHBOURHOOD_RESIDENTS[120]!,
  ];

  const t0 = performance.now();
  let renderCount = 0;

  for (const c of sampleChars) {
    const app = c.visuals.modularAppearance!;
    const bp = resolveFacialBlueprint(app, c.id);
    const baseRender = buildFaceAnatomyRender(bp, 'neutral', app.skinTone, app.hairColor);
    const svgs = new Set<string>();

    for (const expr of expressions) {
      const r = buildFaceAnatomyRender(bp, expr, app.skinTone, app.hairColor);
      // Underlying cranial/eye/chin anatomy stays 100% stable across every expression!
      assert.equal(r.eyeY, baseRender.eyeY);
      assert.equal(r.chinY, baseRender.chinY);
      assert.equal(r.hairScaleX, baseRender.hairScaleX);
      const svg = buildFaceAnatomySvg(bp, expr, app.skinTone, app.hairColor);
      assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'));
      assert.ok(!svg.includes('NaN') && !svg.includes('undefined'), `Invalid SVG output for ${c.id}/${expr}`);
      svgs.add(svg);
      renderCount += 1;
    }
    assert.equal(
      svgs.size,
      expressions.length,
      `All 7 expressions should produce distinct SVG geometry for ${c.id}`,
    );
  }

  const elapsedMs = performance.now() - t0;
  const avgMs = elapsedMs / renderCount;
  assert.ok(
    avgMs < 5,
    `Face anatomy build + SVG serialization should remain fast (<5ms/face), got ${avgMs.toFixed(2)}ms`,
  );
});

test('Task 016.7: legacy ModularAppearanceConfig without facialBlueprint migrates deterministically with valid asymmetryPreset', () => {
  const sigApp = EXPANDED_SIGNATURE_CUSTOMERS[0]!.visuals.modularAppearance!;
  const legacyApp = { ...sigApp, facialBlueprint: undefined };
  const normA = normalizeAppearanceConfig(legacyApp);
  const normB = normalizeAppearanceConfig(legacyApp);

  assert.ok(normA.facialBlueprint, 'Normalized legacy appearance must resolve a facialBlueprint');
  assert.ok(
    normA.facialBlueprint.asymmetryPreset &&
      ASYMMETRY_PRESET_IDS.includes(normA.facialBlueprint.asymmetryPreset),
  );
  assert.deepEqual(normA.facialBlueprint, normB.facialBlueprint);
  assert.equal(validateAppearanceConfig(normA).valid, true);
});


