import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CharacterPortraitAssetManager,
  DEFAULT_PORTRAIT_GPU_BYTES,
  createDefaultPortraitManagerConfig,
  type TextureStoreAdapter,
} from './art/CharacterPortraitAssetManager';
import { getPortraitTextureKey } from './art/portraitTypes';
import { CUSTOMER_ROSTER } from './customerRoster';
import { predictNextCustomerForState } from './nextCustomerPredictor';
import { getSeasonForDay, type GameSeason } from '../day/seasonCalendar';
import {
  createInitialRestaurantState,
  transitionRestaurantState,
} from '../state/restaurantState';
import { createEmptyPlateState } from '../prep/prepState';

const COUNTER_PIN_SCOPE = 'counter_active_customer';

function createMockTextureStore(): TextureStoreAdapter & {
  readonly keys: Set<string>;
  addCalls: number;
  removeCalls: number;
} {
  const keys = new Set<string>();
  return {
    keys,
    addCalls: 0,
    removeCalls: 0,
    exists(key: string) {
      return keys.has(key);
    },
    addImage(key: string) {
      keys.add(key);
      this.addCalls += 1;
    },
    remove(key: string) {
      if (keys.delete(key)) {
        this.removeCalls += 1;
      }
    },
  };
}

function createDeferred<T>(): {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
  readonly reject: (err: unknown) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeFakeImage(width = 960, height = 960): {
  readonly source: HTMLImageElement;
  readonly width: number;
  readonly height: number;
} {
  return {
    source: {} as HTMLImageElement,
    width,
    height,
  };
}

function buildValidPlateForOrder(pieceCount: number) {
  const plate = createEmptyPlateState();
  const slots = plate.slots.map((s, idx) =>
    idx < pieceCount
      ? {
          ...s,
          stage: 'filled' as const,
          hasOnion: true,
          hasCilantro: true,
          chiliLevel: 1 as const,
        }
      : s,
  );
  return {
    ...plate,
    hasPlate: true,
    tokLevel: 1 as const,
    slots,
  };
}

test('predictNextCustomerForState deterministically matches SPAWN_NEXT_CUSTOMER on served and abandoned transitions without mutating state', () => {
  let state = createInitialRestaurantState({ initialDayPhase: 'open' });
  const initialSnapshot = JSON.stringify({
    orderId: state.activeOrder.id,
    customerId: state.activeOrder.customerId,
    records: state.customerRecords,
    todayIds: state.todayCustomerIds,
    recentIds: state.recentCustomerIds,
  });

  // Verify prediction is pure and does not mutate state
  const firstPrediction = predictNextCustomerForState(state);
  assert.ok(firstPrediction);
  assert.equal(firstPrediction.season, getSeasonForDay(state.dayNumber));
  assert.notEqual(firstPrediction.faceId, state.activeOrder.customerId);
  assert.equal(
    JSON.stringify({
      orderId: state.activeOrder.id,
      customerId: state.activeOrder.customerId,
      records: state.customerRecords,
      todayIds: state.todayCustomerIds,
      recentIds: state.recentCustomerIds,
    }),
    initialSnapshot,
  );

  // Run 12 consecutive transitions alternating between served orders and 0% patience walk-aways
  for (let i = 0; i < 12; i += 1) {
    const predicted = predictNextCustomerForState(state);
    assert.ok(predicted, `Expected next-customer prediction at transition ${i}`);

    if (i % 2 === 0) {
      // Serve order normally
      state = transitionRestaurantState(state, { type: 'ACCEPT_ORDER' });
      state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
      const plate = buildValidPlateForOrder(state.activeOrder.spec.pieceCount);
      state = transitionRestaurantState(state, {
        type: 'BRING_PLATE_TO_COUNTER',
        plate,
      });
      state = transitionRestaurantState(state, { type: 'COMPLETE_TRANSITION' });
      state = transitionRestaurantState(state, { type: 'HANDOFF_PLATE' });
      // Prediction should still match identically during reacting phase
      const duringReact = predictNextCustomerForState(state);
      assert.equal(duringReact?.faceId, predicted.faceId);
    } else {
      // Walk-away / abandonment
      state = transitionRestaurantState(state, { type: 'ABANDON_ORDER' });
      const duringAbandon = predictNextCustomerForState(state);
      assert.equal(duringAbandon?.faceId, predicted.faceId);
    }

    state = transitionRestaurantState(state, { type: 'BEGIN_CUSTOMER_LEAVE' });
    state = transitionRestaurantState(state, { type: 'SPAWN_NEXT_CUSTOMER' });
    assert.equal(
      state.activeOrder.customerId,
      predicted.faceId,
      `Actual spawned customer at step ${i} must exactly match preloaded prediction`,
    );
  }

  // When closing time is reached or shift is not open, predictor returns null
  const closingState = { ...state, isClosingTimeReached: true };
  assert.equal(predictNextCustomerForState(closingState), null);
  const openingState = createInitialRestaurantState({ initialDayPhase: 'opening' });
  assert.equal(predictNextCustomerForState(openingState), null);
});

test('priority queue ensures active customer required portraits preempt speculative next-customer preloads while loading concurrently', async () => {
  const store = createMockTextureStore();
  const startedUrls: string[] = [];
  const gates = new Map<string, ReturnType<typeof createDeferred<ReturnType<typeof makeFakeImage>>>>();

  const manager = new CharacterPortraitAssetManager(
    store,
    {
      maxEntries: 48,
      memoryBudgetBytes: 96 * 1024 * 1024,
      maxConcurrentLoads: 1, // Force strict serialization to verify exact priority ordering
    },
    (url: string) => {
      startedUrls.push(url);
      const deferred = createDeferred<ReturnType<typeof makeFakeImage>>();
      gates.set(url, deferred);
      return deferred.promise;
    },
  );

  // 1. Occupy the single active slot with Customer A's neutral load
  const pActiveNeutral = manager.loadPortrait('FACE_001', 'spring', 'neutral', {
    priority: 'high',
  });
  // 2. Enqueue speculative next customer (low priority) FIRST
  const pNextSpec = manager.preloadNextCustomer('FACE_002', 'spring');
  // 3. Enqueue active customer expression (normal priority) SECOND
  const pActiveHappy = manager.loadPortrait('FACE_001', 'spring', 'happy', {
    priority: 'normal',
  });
  // 4. Enqueue an urgent active customer expression (high priority) LAST
  const pActiveConfused = manager.loadPortrait('FACE_001', 'spring', 'confused', {
    priority: 'high',
  });

  assert.equal(startedUrls.length, 1);
  assert.ok(startedUrls[0]!.includes('FACE_001/spring/neutral.webp'));

  // Release #1 -> high-priority FACE_001/confused must jump ahead of normal & low!
  gates.get(startedUrls[0]!)!.resolve(makeFakeImage());
  await pActiveNeutral;
  assert.equal(startedUrls.length, 2);
  assert.ok(startedUrls[1]!.includes('FACE_001/spring/confused.webp'));

  // Release #2 -> normal-priority FACE_001/happy must jump ahead of low-priority FACE_002!
  gates.get(startedUrls[1]!)!.resolve(makeFakeImage());
  await pActiveConfused;
  assert.equal(startedUrls.length, 3);
  assert.ok(startedUrls[2]!.includes('FACE_001/spring/happy.webp'));

  // Release #3 -> now low-priority FACE_002/neutral runs
  gates.get(startedUrls[2]!)!.resolve(makeFakeImage());
  await pActiveHappy;
  assert.equal(startedUrls.length, 4);
  assert.ok(startedUrls[3]!.includes('FACE_002/spring/neutral.webp'));

  gates.get(startedUrls[3]!)!.resolve(makeFakeImage());
  const nextKey = await pNextSpec;
  assert.equal(nextKey, getPortraitTextureKey('FACE_002', 'spring', 'neutral'));

  // Only FACE_002's seasonal neutral was preloaded — not any other expression or season
  assert.equal(
    store.exists(getPortraitTextureKey('FACE_002', 'spring', 'happy')),
    false,
  );
  assert.equal(
    store.exists(getPortraitTextureKey('FACE_002', 'summer', 'neutral')),
    false,
  );

  manager.dispose();
});

test('seamless handoff: next customer ready before arrival, previous active pin released, arriving customer promoted and pinned immediately', async () => {
  const store = createMockTextureStore();
  let networkCalls = 0;

  const manager = new CharacterPortraitAssetManager(
    store,
    {
      maxEntries: 48,
      memoryBudgetBytes: 96 * 1024 * 1024,
      maxConcurrentLoads: 4,
    },
    async () => {
      networkCalls += 1;
      return makeFakeImage();
    },
  );

  // Customer A arrives & is pinned
  const keyA = await manager.loadPortrait('FACE_001', 'spring', 'neutral', {
    priority: 'high',
  });
  assert.ok(keyA);
  manager.setPinnedScope(COUNTER_PIN_SCOPE, [keyA]);
  assert.equal(manager.isPinned(keyA), true);

  // While Customer A is served, preload next customer B
  const keyB = await manager.preloadNextCustomer('FACE_002', 'spring');
  assert.equal(keyB, getPortraitTextureKey('FACE_002', 'spring', 'neutral'));
  assert.equal(store.exists(keyB!), true);
  // Waiting next customer MUST NOT be permanently pinned while in queue
  assert.equal(manager.isPinned(keyB!), false);
  assert.equal(manager.isPinned(keyA), true);

  // Customer A leaves -> release previous active pin
  manager.clearPinnedScope(COUNTER_PIN_SCOPE);
  assert.equal(manager.isPinned(keyA), false);

  // Customer B arrives -> promote from speculative preload immediately (0 extra network calls!)
  const callsBeforeArrival = networkCalls;
  const promo = manager.promoteCustomerArrival(
    'FACE_002',
    'spring',
    'neutral',
    COUNTER_PIN_SCOPE,
  );
  assert.equal(promo.wasPreloadHit, true);
  assert.equal(promo.wasInFlightPreload, false);
  assert.equal(promo.textureKey, keyB);
  assert.equal(networkCalls, callsBeforeArrival);
  assert.equal(manager.isPinned(keyB!), true);
  assert.equal(manager.isPinned(keyA), false);

  const diag = manager.getDiagnostics();
  assert.equal(diag.preloadHits, 1);
  assert.equal(diag.preloadMisses, 0);
  assert.equal(diag.preloadHitRate, 100);
  assert.equal(diag.pinnedCount, 1);

  manager.dispose();
});

test('changing next customer, changing season, or cancelling spawn discards stale preloads and never displays the wrong customer', async () => {
  const store = createMockTextureStore();
  const startedUrls: string[] = [];
  const gates = new Map<string, ReturnType<typeof createDeferred<ReturnType<typeof makeFakeImage>>>>();

  const manager = new CharacterPortraitAssetManager(
    store,
    {
      maxEntries: 48,
      memoryBudgetBytes: 96 * 1024 * 1024,
      maxConcurrentLoads: 1,
    },
    (url: string) => {
      startedUrls.push(url);
      const deferred = createDeferred<ReturnType<typeof makeFakeImage>>();
      gates.set(url, deferred);
      return deferred.promise;
    },
  );

  // Block the single load slot with Customer A
  const pA = manager.loadPortrait('FACE_001', 'spring', 'neutral', {
    priority: 'high',
  });
  // Queue speculative preload for FACE_002 (not yet started)
  const pB = manager.preloadNextCustomer('FACE_002', 'spring');
  // Before FACE_002 even starts, next customer changes to FACE_003 (or season changes to summer)
  const pC = manager.preloadNextCustomer('FACE_003', 'summer');

  // Queued FACE_002 task must be cancelled immediately without ever starting a network load
  assert.equal(await pB, null);
  assert.equal(
    startedUrls.some((u) => u.includes('FACE_002')),
    false,
    'Cancelled queued speculative preload must not hit network',
  );

  // Finish FACE_001 -> FACE_003/summer now starts in flight
  gates.get(startedUrls[0]!)!.resolve(makeFakeImage());
  await pA;
  assert.equal(startedUrls.length, 2);
  assert.ok(startedUrls[1]!.includes('FACE_003/summer/neutral.webp'));

  // While FACE_003/summer is in flight, season/spawn changes so FACE_004/autumn arrives instead!
  const promo = manager.promoteCustomerArrival(
    'FACE_004',
    'autumn',
    'neutral',
    COUNTER_PIN_SCOPE,
  );
  assert.equal(promo.wasPreloadHit, false);
  assert.equal(promo.textureKey, null);

  // Now the stale in-flight FACE_003/summer load finishes late
  gates.get(startedUrls[1]!)!.resolve(makeFakeImage());
  const lateResult = await pC;
  assert.equal(lateResult, null, 'Late stale preload completion must return null');
  assert.equal(
    manager.isPinned(getPortraitTextureKey('FACE_003', 'summer', 'neutral')),
    false,
    'Stale preload must never become pinned as active customer',
  );

  const diag = manager.getDiagnostics();
  assert.equal(diag.preloadMisses, 1);
  assert.ok(diag.stalePreloadsDiscarded >= 2);

  // Test explicit cancelNextCustomerPreload()
  const pBlock = manager.loadPortrait('FACE_004', 'autumn', 'neutral', {
    priority: 'high',
  });
  const pCancel = manager.preloadNextCustomer('FACE_005', 'autumn');
  manager.cancelNextCustomerPreload();
  assert.equal(await pCancel, null);
  assert.equal(manager.getDiagnostics().currentSpeculativeKey, null);
  gates.get(startedUrls[2]!)!.resolve(makeFakeImage());
  await pBlock;

  manager.dispose();
});

test('deduplication and priority elevation prevent duplicate requests when arriving customer is already queued or in flight', async () => {
  const store = createMockTextureStore();
  let networkCalls = 0;
  const startedUrls: string[] = [];
  const gates = new Map<string, ReturnType<typeof createDeferred<ReturnType<typeof makeFakeImage>>>>();

  const manager = new CharacterPortraitAssetManager(
    store,
    {
      maxEntries: 48,
      memoryBudgetBytes: 96 * 1024 * 1024,
      maxConcurrentLoads: 1,
    },
    (url: string) => {
      networkCalls += 1;
      startedUrls.push(url);
      const deferred = createDeferred<ReturnType<typeof makeFakeImage>>();
      gates.set(url, deferred);
      return deferred.promise;
    },
  );

  // Occupy slot 1
  const pSlot = manager.loadPortrait('FACE_001', 'spring', 'neutral', {
    priority: 'high',
  });
  // Queue speculative next customer FACE_002 (low priority) and normal load FACE_001/happy
  const pSpec = manager.preloadNextCustomer('FACE_002', 'spring');
  const pNorm = manager.loadPortrait('FACE_001', 'spring', 'happy', {
    priority: 'normal',
  });

  // Duplicate idempotent preloadNextCustomer call should not add a second request
  const pSpecDup = manager.preloadNextCustomer('FACE_002', 'spring');

  // Customer FACE_002 arrives EARLY before preload started!
  const promo = manager.promoteCustomerArrival(
    'FACE_002',
    'spring',
    'neutral',
    COUNTER_PIN_SCOPE,
  );
  assert.equal(promo.wasPreloadHit, false);
  assert.equal(promo.wasInFlightPreload, true);

  // Caller requests FACE_002 at high priority -> deduplicates with existing queued promise AND elevates it ahead of normal!
  const pUrgent = manager.loadPortrait('FACE_002', 'spring', 'neutral', {
    priority: 'high',
  });

  // Complete slot 1 -> FACE_002 (now promoted to high) must start BEFORE FACE_001/happy (normal)!
  gates.get(startedUrls[0]!)!.resolve(makeFakeImage());
  await pSlot;

  assert.equal(startedUrls.length, 2);
  assert.ok(startedUrls[1]!.includes('FACE_002/spring/neutral.webp'));

  gates.get(startedUrls[1]!)!.resolve(makeFakeImage());
  const urgentKey = await pUrgent;
  assert.equal(urgentKey, getPortraitTextureKey('FACE_002', 'spring', 'neutral'));

  // Finish remaining queued load
  gates.get(startedUrls[2]!)!.resolve(makeFakeImage());
  await Promise.all([pNorm, pSpec, pSpecDup]);

  // Exactly 3 distinct URLs -> 3 network calls (zero duplicates!)
  assert.equal(networkCalls, 3);
  manager.dispose();
});

test('cache limits preserve Desktop 48/96MB and Mobile 24/48MB budgets and waiting next customer is never permanently pinned', async () => {
  // Verify default desktop limits in Node.js (desktop fallback)
  const desktopCfg = createDefaultPortraitManagerConfig();
  assert.equal(desktopCfg.maxEntries, 48);
  assert.equal(desktopCfg.memoryBudgetBytes, 96 * 1024 * 1024);

  // Verify tight mobile-style budget enforcement where waiting next customer CAN be evicted if needed
  const store = createMockTextureStore();
  const budgetBytes = 4 * DEFAULT_PORTRAIT_GPU_BYTES;
  const manager = new CharacterPortraitAssetManager(
    store,
    {
      maxEntries: 4,
      memoryBudgetBytes: budgetBytes,
      maxConcurrentLoads: 4,
    },
    async () => makeFakeImage(),
  );

  // Active customer FACE_001 is pinned
  const activeKey = await manager.loadPortrait('FACE_001', 'spring', 'neutral', {
    priority: 'high',
  });
  assert.ok(activeKey);
  manager.setPinnedScope(COUNTER_PIN_SCOPE, [activeKey]);

  // Preload next customer FACE_002 (must NOT be pinned)
  const nextKey = await manager.preloadNextCustomer('FACE_002', 'spring');
  assert.ok(nextKey);
  assert.equal(manager.isPinned(nextKey), false);

  // Load 4 other portraits to exceed the 4-entry / 4-portrait budget
  for (const id of ['FACE_003', 'FACE_004', 'FACE_005', 'FACE_006']) {
    await manager.loadPortrait(id, 'spring', 'neutral');
  }

  // Active pinned portrait MUST survive; unpinned waiting FACE_002 WAS evicted to honor memory budget!
  assert.equal(store.exists(activeKey), true);
  assert.equal(store.exists(nextKey), false);
  const diag = manager.getDiagnostics();
  assert.ok(diag.cachedCount <= 4);
  assert.ok(diag.estimatedMemoryBytes <= budgetBytes);

  // When FACE_002 actually arrives after eviction, promotion detects miss and reloads cleanly
  const promo = manager.promoteCustomerArrival(
    'FACE_002',
    'spring',
    'neutral',
    COUNTER_PIN_SCOPE,
  );
  assert.equal(promo.wasPreloadHit, false);
  const reloaded = await manager.loadPortrait('FACE_002', 'spring', 'neutral', {
    priority: 'high',
  });
  assert.equal(reloaded, nextKey);

  manager.dispose();
});

test('failed next-customer preloads recover gracefully without blocking gameplay or leaving dangling requests', async () => {
  const store = createMockTextureStore();
  let shouldFailFace002 = true;

  const manager = new CharacterPortraitAssetManager(
    store,
    {
      maxEntries: 48,
      memoryBudgetBytes: 96 * 1024 * 1024,
      maxConcurrentLoads: 4,
    },
    async (url: string) => {
      if (shouldFailFace002 && url.includes('FACE_002')) {
        throw new Error('Simulated 404');
      }
      return makeFakeImage();
    },
  );

  const failedPreload = await manager.preloadNextCustomer('FACE_002', 'winter');
  assert.equal(failedPreload, null);
  assert.equal(manager.getDiagnostics().pendingRequests, 0);
  assert.equal(manager.getDiagnostics().failedLoads, 1);

  // Repeated idempotent tick while failed must not spam network or inflate preloadAttempts
  const attemptsBefore = manager.getDiagnostics().preloadAttempts;
  const repeatFailed = await manager.preloadNextCustomer('FACE_002', 'winter');
  assert.equal(repeatFailed, null);
  assert.equal(manager.getDiagnostics().preloadAttempts, attemptsBefore);

  // Arrival gracefully reports miss and subsequent customers continue working cleanly
  const promo = manager.promoteCustomerArrival(
    'FACE_002',
    'winter',
    'neutral',
    COUNTER_PIN_SCOPE,
  );
  assert.equal(promo.wasPreloadHit, false);
  assert.equal(promo.textureKey, null);

  // If network recovers and caller retries, load succeeds cleanly
  shouldFailFace002 = false;
  const retried = await manager.loadPortrait('FACE_002', 'winter', 'neutral', {
    priority: 'high',
    retryFailed: true,
  });
  assert.equal(retried, getPortraitTextureKey('FACE_002', 'winter', 'neutral'));

  manager.dispose();
});

test('repeated multi-season customer transitions sustain high preload hit rate with strictly bounded memory and zero leaks', async () => {
  const store = createMockTextureStore();
  const seasons: readonly GameSeason[] = ['spring', 'summer', 'autumn', 'winter'];
  const maxEntries = 24;
  const memoryBudgetBytes = 48 * 1024 * 1024; // Mobile budget (48 MB)

  const manager = new CharacterPortraitAssetManager(
    store,
    {
      maxEntries,
      memoryBudgetBytes,
      maxConcurrentLoads: 3,
    },
    async () => makeFakeImage(),
  );

  const totalCustomers = 60;
  // Opening customer #0 arrives
  const firstCustomer = CUSTOMER_ROSTER[0]!;
  const firstKey = await manager.loadPortrait(
    firstCustomer.faceId,
    seasons[0]!,
    'neutral',
    { priority: 'high' },
  );
  assert.ok(firstKey);
  manager.setPinnedScope(COUNTER_PIN_SCOPE, [firstKey]);

  for (let i = 0; i < totalCustomers - 1; i += 1) {
    const current = CUSTOMER_ROSTER[i]!;
    const next = CUSTOMER_ROSTER[i + 1]!;
    const currentSeason = seasons[Math.floor(i / 15) % seasons.length]!;
    const nextSeason = seasons[Math.floor((i + 1) / 15) % seasons.length]!;

    // While current customer is served, load a couple expressions + preload next customer for currentSeason
    await manager.loadPortrait(current.faceId, currentSeason, 'happy', {
      priority: 'normal',
    });
    await manager.preloadNextCustomer(next.faceId, currentSeason);

    // Current customer departs -> release active pin
    manager.clearPinnedScope(COUNTER_PIN_SCOPE);
    assert.equal(manager.getDiagnostics().pinnedCount, 0);

    // Next customer arrives in nextSeason (matches currentSeason on 56/59 transitions; season shifts on 3/59)
    const promo = manager.promoteCustomerArrival(
      next.faceId,
      nextSeason,
      'neutral',
      COUNTER_PIN_SCOPE,
    );
    if (currentSeason === nextSeason) {
      assert.equal(
        promo.wasPreloadHit,
        true,
        `Expected preload hit for same-season transition ${i} -> ${i + 1}`,
      );
      assert.ok(promo.textureKey);
      assert.equal(manager.isPinned(promo.textureKey), true);
    } else {
      // Season changed between preload and arrival -> safely treated as miss & loaded for new season
      assert.equal(promo.wasPreloadHit, false);
      const loadedNewSeason = await manager.loadPortrait(
        next.faceId,
        nextSeason,
        'neutral',
        { priority: 'high' },
      );
      assert.ok(loadedNewSeason);
      manager.setPinnedScope(COUNTER_PIN_SCOPE, [loadedNewSeason]);
    }

    const stepDiag = manager.getDiagnostics();
    assert.ok(stepDiag.cachedCount <= maxEntries);
    assert.ok(stepDiag.estimatedMemoryBytes <= memoryBudgetBytes);
    assert.equal(stepDiag.pinnedCount, 1);
  }

  const finalDiag = manager.getDiagnostics();
  // 56 same-season hits out of 59 transitions (~94.9%)
  assert.equal(finalDiag.preloadHits, 56);
  assert.equal(finalDiag.preloadMisses, 3);
  assert.ok(finalDiag.preloadHitRate >= 94);
  assert.equal(finalDiag.pendingRequests, 0);
  assert.ok(finalDiag.cachedCount <= maxEntries);
  assert.ok(finalDiag.estimatedMemoryBytes <= memoryBudgetBytes);
  assert.ok(finalDiag.evictions > 80);

  manager.dispose();
  assert.equal(store.keys.size, 0);
});
